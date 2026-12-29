// Logowanie Google: natywny SDK wymaga identyfikatorów klienta (docs/STORE.md).
// Bez nich – w buildzie deweloperskim – adapter lokalny wysyła token „dev:<sub>:<email>”, który backend akceptuje tylko poza produkcją.
import { router } from 'expo-router';
import { useState } from 'react';

import { type ApiError, post, type Tokens } from '@/api/client';
import { lang, t } from '@/i18n';
import { signedIn } from '@/state/session';
import { Btn, errText, Field, Txt } from '@/ui/kit';
import { Shell } from '@/ui/Shell';
import { C } from '@/ui/theme';

const CLIENT = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

export default function Google() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const dev = !CLIENT && __DEV__;
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      const sub = 'g' + email.toLowerCase().replace(/[^a-z0-9]/g, '');
      const tk = await post<Tokens>('/auth/google', { id_token: `dev:${sub}:${email.trim().toLowerCase()}`, locale: lang() });
      await signedIn(tk);
      router.replace(tk.user.name ? '/' : '/onboarding/profile');
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={t('ob.auth.google')} eyes="side" footer={dev ? <Btn label={t('common.continue')} busy={busy} disabled={!email.includes('@')} onPress={go} /> : null}>
      {dev ? (
        <>
          <Txt v="small" color={C.muted}>
            DEV: Google Sign-In (adapter lokalny)
          </Txt>
          <Field value={email} onChangeText={setEmail} placeholder={t('ob.email.placeholder')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
          {err ? <Txt color={C.tomatoDark}>{errText(err)}</Txt> : null}
        </>
      ) : (
        <Txt color={C.muted}>{t('common.soon')}</Txt>
      )}
    </Shell>
  );
}
