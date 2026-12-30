import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { type ApiError, post, type Tokens } from '@/api/client';
import { useFlags } from '@/api/flags';
import { lang, t } from '@/i18n';
import { signedIn } from '@/state/session';
import { Btn, Chip, errText, Txt } from '@/ui/kit';
import { Shell } from '@/ui/Shell';
import { C, S } from '@/ui/theme';

// Dev/demo: konta demonstracyjne są wyłącznie poza produkcją (backend odrzuca je w prod i zwraca flagę demo=false).
const DEMO_BUILD = __DEV__ || process.env.EXPO_PUBLIC_DEMO === '1';

export default function Auth() {
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [appleDevice, setApple] = useState(false);
  const flags = useFlags();
  const apple = appleDevice && flags.sign_in_apple;
  const DEMO = DEMO_BUILD && flags.demo;
  useEffect(() => {
    if (Platform.OS === 'ios') void AppleAuthentication.isAvailableAsync().then(setApple).catch(() => {});
  }, []);

  const go = async (key: string, fn: () => Promise<Tokens>) => {
    setBusy(key);
    setErr(null);
    try {
      const tk = await fn();
      await signedIn(tk);
      router.replace(tk.user.name ? '/' : '/onboarding/profile');
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(null);
    }
  };

  const signApple = () =>
    go('apple', async () => {
      const r = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL] });
      return post<Tokens>('/auth/apple', { id_token: r.identityToken, name: r.fullName?.givenName ?? undefined, locale: lang() });
    });

  return (
    <Shell
      title={t('ob.auth.title')}
      body={t('ob.auth.body')}
      eyes="happy"
      footer={
        <>
          {err ? (
            <Txt color={C.tomatoDark} center accessibilityLiveRegion="assertive">
              {errText(err)}
            </Txt>
          ) : null}
          {apple ? <Btn label={t('ob.auth.apple')} icon="lock" busy={busy === 'apple'} onPress={signApple} /> : null}
          {flags.sign_in_google ? <Btn label={t('ob.auth.google')} kind="outline" busy={busy === 'google'} onPress={() => router.push('/onboarding/google')} /> : null}
          {flags.sign_in_email ? (
            <Btn label={t('ob.auth.email')} kind={apple ? 'outline' : 'ink'} icon="mail" onPress={() => router.push('/onboarding/email')} testID="auth-email" />
          ) : null}
          {!apple && !flags.sign_in_google && !flags.sign_in_email && flags.loaded ? (
            <Txt color={C.muted} center testID="auth-none">
              {t('ob.auth.none')}
            </Txt>
          ) : null}
        </>
      }
    >
      {DEMO ? (
        <View style={{ gap: S.s }}>
          <Txt v="kicker" color={C.muted}>
            {t('ob.auth.demo')}
          </Txt>
          <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
            {(['wojtek', 'ola', 'tester'] as const).map((who) => (
              <Chip key={who} label={who === 'tester' ? 'Tester (solo)' : who[0].toUpperCase() + who.slice(1)} tint="butter" onPress={() => go(who, () => post<Tokens>('/auth/demo', { who }))} />
            ))}
          </View>
        </View>
      ) : null}
    </Shell>
  );
}
