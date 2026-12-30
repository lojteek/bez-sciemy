import { router } from 'expo-router';
import { useState } from 'react';

import { type ApiError, post } from '@/api/client';
import { lang, t } from '@/i18n';
import { Btn, errText, Field } from '@/ui/kit';
import { Shell } from '@/ui/Shell';

export default function Email() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const ok = /^\S+@\S+\.\S+$/.test(email.trim());
  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await post<{ sent: boolean; dev_code?: string }>('/auth/email/start', { email: email.trim(), locale: lang() });
      router.push({ pathname: '/onboarding/code', params: { email: email.trim(), dev: r.dev_code ?? '' } });
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={t('ob.email.title')} eyes="side" footer={<Btn label={t('ob.email.send')} arrow busy={busy} disabled={!ok} onPress={send} testID="email-send" />}>
      <Field
        testID="email-input"
        value={email}
        onChangeText={setEmail}
        placeholder={t('ob.email.placeholder')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={() => ok && send()}
        error={err ? errText(err) : undefined}
        autoFocus
      />
    </Shell>
  );
}
