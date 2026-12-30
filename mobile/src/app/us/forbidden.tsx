import { View } from 'react-native';

import { post } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import { t } from '@/i18n';
import { useCouple } from '@/state/session';
import { act } from '@/ui/forms';
import { Card, Header, IconBtn, QueryView, Screen, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

type F = { word: { q: string }; tally: Record<string, number>; day: string };

export default function Forbidden() {
  const q = useQuery<F>('/forbidden');
  const c = useCouple().data;
  const people = c ? [c.me, ...(c.partner ? [c.partner] : [])] : [];
  const tally = async (who: string, delta: 1 | -1) => {
    const prev = q.data;
    setData<F>('/forbidden', (d) => d && { ...d, tally: { ...d.tally, [who]: Math.max(0, (d.tally[who] ?? 0) + delta) } });
    const r = await act(() => post<{ tally: Record<string, number> }>('/forbidden/tally', { who, delta }));
    setData<F>('/forbidden', (d) => (r ? d && { ...d, tally: r.tally } : prev));
  };
  return (
    <Screen header={<Header title={t('feat.forbidden')} />}>
      <QueryView q={q}>
        {(d) => (
          <>
            <Card tint="tomato" style={{ alignItems: 'center', gap: S.s }}>
              <Txt v="kicker" color={C.cream}>
                {t('forbidden.today')}
              </Txt>
              <Txt v="h1" color={C.cream} center>
                {d.word.q}
              </Txt>
            </Card>
            <Txt color={C.muted}>{t('forbidden.hint')}</Txt>
            {people.map((p) => (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.m, backgroundColor: C.white, borderRadius: 20, padding: S.m }}>
                <Txt v="title" style={{ flex: 1 }}>
                  {p.id === c?.me.id ? t('common.you') : p.name}
                </Txt>
                <IconBtn name="x" label={t('forbidden.minus', { name: p.name })} onPress={() => void tally(p.id, -1)} />
                <Txt v="h2" accessibilityLiveRegion="polite">
                  {d.tally[p.id] ?? 0}
                </Txt>
                <IconBtn name="plus" bg={C.ink} color={C.cream} label={t('forbidden.plus', { name: p.name })} onPress={() => void tally(p.id, 1)} />
              </View>
            ))}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
