import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { type ApiError, post, type Tokens } from '@/api/client';
import { lang, t } from '@/i18n';
import { signedIn } from '@/state/session';
import { Btn, errText, Field, Txt } from '@/ui/kit';
import { Shell } from '@/ui/Shell';
import { C } from '@/ui/theme';

export default function Code() {
  const { email, dev } = useLocalSearchParams<{ email: string; dev?: string }>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const verify = async (c = code) => {
    setBusy(true);
    setErr(null);
    try {
      const tk = await post<Tokens>('/auth/email/verify', { email, code: c, locale: lang() });
      await signedIn(tk);
      router.replace(tk.user.name ? '/' : '/onboarding/profile');
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={t('ob.code.title')} body={email ? t('ob.code.body', { email }) : t('ob.code.body_noemail')} eyes="wide" footer={<Btn label={t('common.continue')} busy={busy} disabled={code.length !== 6} onPress={() => verify()} testID="code-ok" />}>
      <Field
        testID="code-input"
        value={code}
        onChangeText={(v) => {
          const d = v.replace(/\D/g, '').slice(0, 6);
          setCode(d);
          if (d.length === 6) void verify(d);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        placeholder="••••••"
        style={{ fontSize: 28, letterSpacing: 8, textAlign: 'center' }}
        error={err ? errText(err) : undefined}
        autoFocus
      />
      {dev ? (
        <Txt v="small" color={C.muted} center>
          {t('ob.code.dev', { code: dev })}
        </Txt>
      ) : null}
    </Shell>
  );
}
