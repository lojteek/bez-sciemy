import { router } from 'expo-router';
import { View } from 'react-native';

import { useQuery } from '@/api/query';
import { cuisineName, type Visit } from '@/features/eat';
import { fmtDate, t, type Key } from '@/i18n';
import { Btn, Card, Empty, Header, QueryView, Screen, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

type Stats = {
  visited: number;
  favorite_cuisine: string | null;
  best: { name: string; rating: number } | null;
  matches: number;
  cities: number;
  premium: boolean;
  detailed?: { sessions: number; cuisines: Record<string, number>; want_back: string[]; my_avg_cost_minor: number | null; by_month: Record<string, number> };
};

export default function EatHistory() {
  const q = useQuery<{ items: Visit[]; more_locked: boolean; premium: boolean }>('/eat/visits');
  const st = useQuery<Stats>('/eat/stats');
  return (
    <Screen header={<Header title={t('feat.eat_history')} />}>
      {st.data ? <StatsBlock s={st.data} /> : null}
      <QueryView q={q}>
        {(d) =>
          d.items.length ? (
            <View style={{ gap: S.s }}>
              {d.items.map((v) => (
                <Card key={v.id} tint={v.status === 'visited' ? 'white' : v.status === 'planned' ? 'butter' : 'cream'} onPress={() => router.push(`/eat/visit/${v.id}`)} a11y={v.name} style={{ gap: 2 }}>
                  <Txt v="title">{v.name}</Txt>
                  <Txt v="small" color={C.muted}>
                    {[
                      t(`eat.vs.${v.status}` as Key),
                      cuisineName(v.cuisine),
                      v.visited_on ? fmtDate(v.visited_on) : v.planned_for ? fmtDate(v.planned_for) : '',
                      v.rating_avg ? `★ ${v.rating_avg}` : v.my_review ? t('eat.rated_me') : '',
                      v.demo ? t('eat.demo_badge') : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Txt>
                </Card>
              ))}
              {d.more_locked ? <Btn kind="outline" label={t('eat.history_more')} onPress={() => router.push('/premium')} /> : null}
            </View>
          ) : (
            <Empty text={t('eat.history_empty')} />
          )
        }
      </QueryView>
      <Btn icon="fork" label={t('eat.where')} onPress={() => router.push('/eat')} />
    </Screen>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, minWidth: 140, backgroundColor: C.white, borderRadius: 20, padding: S.m }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Txt v="small" color={C.muted}>
        {label}
      </Txt>
      <Txt v="h3" numberOfLines={1}>
        {value}
      </Txt>
    </View>
  );
}

function StatsBlock({ s }: { s: Stats }) {
  return (
    <View style={{ gap: S.s }}>
      <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
        <Tile label={t('eat.st.visited')} value={String(s.visited)} />
        <Tile label={t('eat.st.matches')} value={String(s.matches)} />
        <Tile label={t('eat.st.cuisine')} value={s.favorite_cuisine ? cuisineName(s.favorite_cuisine) : '—'} />
        <Tile label={t('eat.st.best')} value={s.best ? `${s.best.name} ★${s.best.rating}` : '—'} />
        {s.detailed ? (
          <>
            <Tile label={t('eat.st.sessions')} value={String(s.detailed.sessions)} />
            <Tile label={t('eat.st.cities')} value={String(s.cities)} />
            <Tile label={t('eat.st.want_back')} value={s.detailed.want_back.length ? s.detailed.want_back.slice(0, 2).join(', ') : '—'} />
            <Tile label={t('eat.st.my_cost')} value={s.detailed.my_avg_cost_minor ? (s.detailed.my_avg_cost_minor / 100).toFixed(0) : '—'} />
          </>
        ) : null}
      </View>
      {!s.premium ? <Btn small kind="ghost" label={t('eat.stats_more')} onPress={() => router.push('/premium')} /> : null}
    </View>
  );
}
