import { router } from 'expo-router';
import { useState } from 'react';

import { type ApiError, patch } from '@/api/client';
import { fetchKey } from '@/api/query';
import { t } from '@/i18n';
import { useCouple } from '@/state/session';
import { DateField } from '@/ui/DateField';
import { Btn, errText, Txt } from '@/ui/kit';
import { Shell } from '@/ui/Shell';
import { C } from '@/ui/theme';

export default function RelDate() {
  const c = useCouple();
  const [iso, setIso] = useState<string | null>(c.data?.relationship_start ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const next = () => router.replace(c.data?.partner ? '/today' : '/onboarding/pair');
  const save = async () => {
    setBusy(true);
    try {
      await patch('/couple', { relationship_start: iso });
      await fetchKey('/couple', true);
      next();
    } catch (e) {
      setErr(e as ApiError);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell
      title={t('ob.date.title')}
      body={t('ob.date.body')}
      eyes="open"
      step={[2, 3]}
      footer={
        <>
          <Btn label={t('common.next')} arrow busy={busy} disabled={!iso} onPress={save} testID="date-next" />
          <Btn kind="ghost" label={t('ob.date.unknown')} onPress={next} />
        </>
      }
    >
      <DateField value={iso} onChange={setIso} max={today} />
      {err ? <Txt color={C.tomatoDark}>{errText(err)}</Txt> : null}
    </Shell>
  );
}
