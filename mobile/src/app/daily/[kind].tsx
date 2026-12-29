import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { post } from '@/api/client';
import { invalidate, setData, useQuery } from '@/api/query';
import type { Daily } from '@/api/types';
import { t } from '@/i18n';
import { partnerName, useCouple } from '@/state/session';
import { Eyes } from '@/ui/Eyes';
import { Btn, Card, errText, Field, Header, QueryView, Screen, Txt, toast } from '@/ui/kit';
import { C, S } from '@/ui/theme';

export default function DailyScreen() {
  const { kind } = useLocalSearchParams<{ kind: 'question' | 'challenge' }>();
  const key = `/daily/${kind === 'challenge' ? 'challenge' : 'question'}`;
  const q = useQuery<Daily>(key);
  const c = useCouple();
  const pn = partnerName(c.data);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const isQ = kind !== 'challenge';
  const submit = async () => {
    setBusy(true);
    try {
      const r = await post<Daily>(key, isQ ? { text } : { done: true, text });
      setData<Daily>(key, () => r);
      invalidate('/today');
      setText('');
    } catch (e) {
      toast(errText(e as never));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen header={<Header title={isQ ? t('today.question_kicker') : t('today.shortcut.challenge')} />}>
      <QueryView q={q}>
        {(d) => (
          <>
            <Card tint={isQ ? 'tomato' : 'butter'} style={{ gap: S.m }}>
              <Txt v="kicker">{isQ ? t('today.question_kicker') : t('today.shortcut.challenge')}</Txt>
              <Txt v="h2">{d.card.q}</Txt>
              <Eyes expression={d.state === 'reveal' ? 'excited' : 'open'} width={110} style={{ alignSelf: 'flex-end' }} />
            </Card>
            {d.state === 'open' ? (
              <View style={{ gap: S.m }}>
                <Field testID="daily-input" value={text} onChangeText={setText} placeholder={t('today.answer_placeholder')} multiline maxLength={1000} />
                <Txt v="small" color={C.muted}>
                  {t('play.secret', { name: pn })}
                </Txt>
                <Btn label={isQ ? t('today.send') : t('play.did_it')} busy={busy} disabled={isQ && !text.trim()} onPress={submit} testID="daily-send" />
              </View>
            ) : null}
            {d.mine ? (
              <Card tint="cream" border style={{ gap: S.s }}>
                <Txt v="kicker" color={C.muted}>
                  {t('today.your_answer')}
                </Txt>
                <Txt>{d.mine.text || (d.mine.done ? '✓' : '')}</Txt>
              </Card>
            ) : null}
            {d.state === 'waiting' ? (
              <Card tint="lavender" style={{ flexDirection: 'row', alignItems: 'center', gap: S.m }}>
                <Eyes expression="side" width={80} />
                <Txt style={{ flex: 1 }}>{t('today.waiting', { name: pn })}</Txt>
              </Card>
            ) : null}
            {d.state === 'reveal' && d.partner ? (
              <Card tint="powder" style={{ gap: S.s }} testID="daily-partner">
                <Txt v="kicker">{t('today.partner_answer', { name: pn })}</Txt>
                <Txt v="title">{d.partner.text || (d.partner.done ? '✓' : '')}</Txt>
              </Card>
            ) : null}
            {d.state === 'reveal' && d.card.talk ? (
              <Txt color={C.muted}>
                {t('play.talk')}: {d.card.talk}
              </Txt>
            ) : null}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
