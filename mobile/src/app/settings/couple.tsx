import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { patch, post } from '@/api/client';
import { clearAll, fetchKey } from '@/api/query';
import { fmtDate, t } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { act, confirmAsk, DateField, validDay } from '@/ui/forms';
import { Avatar, Btn, Card, Chip, Field, Header, Screen, Segmented, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

export default function CoupleSettings() {
  const c = useCouple().data;
  const pn = partnerName(c);
  const [start, setStart] = useState<string | null>(null);
  const [blockOpen, setBlockOpen] = useState(false);
  const [reason, setReason] = useState<'abuse' | 'harassment' | 'spam' | 'other'>('other');
  const [note, setNote] = useState('');
  const refresh = ['/couple', '/today', '/me'];
  const after = async () => {
    clearAll();
    await fetchKey('/couple', true);
    router.replace('/');
  };
  if (!c) return <Screen header={<Header title={t('settings.couple')} />}>{null}</Screen>;
  return (
    <Screen header={<Header title={t('settings.couple')} />}>
      <Card tint="powder" style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }}>
        <Avatar name={c.me.name} photo={c.me.photo} size={56} tint={C.butter} />
        {c.partner ? <Avatar name={c.partner.name} photo={c.partner.photo} size={56} tint={C.lavender} /> : null}
        <View style={{ flex: 1 }}>
          <Txt v="title">{c.partner ? `${c.me.name} & ${c.partner.name}` : c.me.name}</Txt>
          {c.relationship_start ? <Txt v="small">{t('settings.since', { date: fmtDate(c.relationship_start, { day: 'numeric', month: 'long', year: 'numeric' }) })}</Txt> : null}
        </View>
      </Card>
      {!c.partner ? <Btn label={t('settings.invite')} icon="qr" onPress={() => router.push('/onboarding/pair')} /> : null}
      <DateField label={t('settings.relationship_date')} value={start ?? c.relationship_start ?? ''} onChange={setStart} />
      {start !== null && validDay(start) && start !== c.relationship_start ? (
        <Btn small label={t('common.save')} onPress={async () => (await act(() => patch('/couple', { relationship_start: start }), { refresh, ok: t('common.saved') })) && setStart(null)} />
      ) : null}
      <Txt v="small">{t('settings.counter_mode')}</Txt>
      <Segmented
        value={c.counter_mode}
        onChange={(v) => void act(() => patch('/couple', { counter_mode: v }), { refresh })}
        options={[
          { v: 'days', label: t('settings.counter_days') },
          { v: 'ymd', label: t('settings.counter_ymd') },
        ]}
      />

      {c.partner ? (
        <>
          <Card tint="cream" border style={{ gap: S.s, marginTop: S.l }}>
            <Txt v="title">{t('settings.disconnect')}</Txt>
            <Txt v="small" color={C.muted}>
              {t('settings.disconnect_body')}
            </Txt>
            <Btn
              kind="outline"
              label={t('settings.disconnect')}
              onPress={async () => {
                if (!(await confirmAsk(t('settings.disconnect'), t('settings.disconnect_body'), t('settings.disconnect')))) return;
                if (await act(() => post('/couple/disconnect'))) await after();
              }}
              testID="disconnect"
            />
          </Card>
          <Card tint="cream" border style={{ gap: S.s }}>
            <Txt v="title">{t('settings.block')}</Txt>
            <Txt v="small" color={C.muted}>
              {t('settings.block_body', { name: pn })}
            </Txt>
            {blockOpen ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
                  {(['abuse', 'harassment', 'spam', 'other'] as const).map((r) => (
                    <Chip key={r} label={t(`settings.reason.${r}`)} on={reason === r} onPress={() => setReason(r)} />
                  ))}
                </View>
                <Field label={t('settings.report_note')} value={note} onChangeText={setNote} multiline maxLength={500} />
                <Btn
                  kind="tomato"
                  label={t('settings.block_report')}
                  onPress={async () =>
                    (await confirmAsk(t('settings.block'), t('settings.block_body', { name: pn }), t('settings.block'))) && (await act(() => post('/couple/block', { report: true, reason, note }))) && after()
                  }
                />
                <Btn
                  kind="outline"
                  label={t('settings.block_only')}
                  onPress={async () => (await confirmAsk(t('settings.block'), t('settings.block_body', { name: pn }), t('settings.block'))) && (await act(() => post('/couple/block', { report: false }))) && after()}
                />
              </>
            ) : (
              <Btn kind="ghost" label={t('settings.block')} onPress={() => setBlockOpen(true)} />
            )}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
