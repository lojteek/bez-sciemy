import { View } from 'react-native';

import { post } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import { t } from '@/i18n';
import { act, confirmAsk } from '@/ui/forms';
import { Btn, Card, Header, Progress, QueryView, Screen, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

type Ch = { status: 'active' | 'paused' | 'done'; day: number; done_days: number[]; task: { q: string } | null; started_on: string };

export default function Challenge30() {
  const q = useQuery<{ challenge: Ch | null }>('/challenge30');
  const run = async (a: string) => {
    const r = await act(() => post<{ challenge: Ch | null }>(`/challenge30/${a}`), { refresh: '/today' });
    if (r) setData('/challenge30', () => r);
  };
  return (
    <Screen header={<Header title={t('feat.challenge30')} />}>
      <QueryView q={q}>
        {(d) => {
          const c = d.challenge;
          if (!c)
            return (
              <>
                <Txt>{t('ch30.intro')}</Txt>
                <Btn label={t('ch30.start')} onPress={() => void run('start')} testID="ch30-start" />
              </>
            );
          const doneToday = c.done_days.includes(c.day);
          return (
            <>
              <Card tint="butter" style={{ gap: S.s }}>
                <Txt v="kicker">{t('ch30.day', { n: Math.min(c.day, 30) })}</Txt>
                <Txt v="h3">{c.task?.q ?? ''}</Txt>
                <Progress value={c.done_days.length / 30} color={C.tomato} h={10} />
                <Txt v="small">{t('ch30.progress', { n: c.done_days.length })}</Txt>
              </Card>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} accessibilityLabel={t('ch30.progress', { n: c.done_days.length })}>
                {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
                  <View key={n} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.done_days.includes(n) ? C.tomato : n === c.day ? C.ink : C.white }}>
                    <Txt v="small" color={c.done_days.includes(n) || n === c.day ? C.cream : C.ink}>
                      {n}
                    </Txt>
                  </View>
                ))}
              </View>
              {c.status === 'done' ? <Txt v="title">{t('ch30.finished')}</Txt> : null}
              {c.status === 'active' && !doneToday && c.day <= 30 ? <Btn label={t('ch30.did_it')} onPress={() => void run('done')} testID="ch30-done" /> : null}
              {c.status === 'active' && doneToday ? <Txt color={C.muted}>{t('ch30.tomorrow')}</Txt> : null}
              {c.status === 'active' ? <Btn kind="outline" label={t('ch30.pause')} onPress={() => void run('pause')} /> : null}
              {c.status === 'paused' ? (
                <>
                  <Txt color={C.muted}>{t('ch30.paused')}</Txt>
                  <Btn label={t('ch30.resume')} onPress={() => void run('resume')} />
                </>
              ) : null}
              {c.status !== 'done' ? <Btn kind="ghost" label={t('ch30.stop')} onPress={async () => (await confirmAsk(t('ch30.stop'), t('ch30.stop_body'), t('ch30.stop'))) && run('stop')} /> : null}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
