import { router } from 'expo-router';
import { View } from 'react-native';

import { useQuery } from '@/api/query';
import { fmtNum, t, type Key } from '@/i18n';
import { modeName } from '@/i18n/modes';
import { partnerName, useCouple } from '@/state/session';
import { Btn, Card, Header, Progress, QueryView, Screen, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

export type Period = {
  from: string;
  to: string;
  days: number;
  active_days: { n: number; of: number };
  games: { n: number; rounds: number; modes: Record<string, number>; matches: { n: number; of: number } };
  daily_questions_both: { n: number; of: number };
  reactions: Record<string, Record<string, number>>;
  moods: Record<string, number>;
  memories: number;
  coupons_redeemed: number;
  highlights?: { title: string; day: string; milestone: boolean }[];
};
type O = { days_together: number | null; streak: { current: number; best: number } | number; level: { level: number; xp: number; progress: number }; coins: number; badges: string[]; all_time: Period };
const BADGES = ['first_round', 'rounds_50', 'xp_1000', 'challenge30'];

/** „n z m” — zawsze z mianownikiem; brak danych nie udaje zera procent. */
export function Ratio({ label, n, of }: { label: string; n: number; of: number }) {
  return (
    <View style={{ gap: S.x }}>
      <Txt v="small">{label}</Txt>
      <Txt v="title">{of ? t('stats.n_of', { n: fmtNum(n), of: fmtNum(of) }) : t('stats.no_data')}</Txt>
      {of ? <Progress value={n / of} color={C.tomato} /> : null}
    </View>
  );
}

export default function Stats() {
  const q = useQuery<O>('/stats');
  const c = useCouple().data;
  const pn = partnerName(c);
  return (
    <Screen header={<Header title={t('feat.stats')} />}>
      <QueryView q={q}>
        {(d) => {
          const a = d.all_time;
          const streak = typeof d.streak === 'number' ? d.streak : d.streak.current;
          const sum = (uid?: string) => Object.values(a.reactions[uid ?? ''] ?? {}).reduce((x, y) => x + y, 0);
          return (
            <>
              <View style={{ flexDirection: 'row', gap: S.s }}>
                <Card tint="tomato" style={{ flex: 1, gap: S.x }}>
                  <Txt v="h2" color={C.cream}>
                    {d.days_together !== null ? fmtNum(d.days_together) : '—'}
                  </Txt>
                  <Txt v="small" color={C.cream}>
                    {t('stats.days_together')}
                  </Txt>
                </Card>
                <Card tint="butter" style={{ flex: 1, gap: S.x }}>
                  <Txt v="h2">{fmtNum(streak)}</Txt>
                  <Txt v="small">{t('stats.streak')}</Txt>
                </Card>
              </View>
              <Card tint="lavender" style={{ gap: S.s }}>
                <Txt v="title">{t('us.level', { n: d.level.level })}</Txt>
                <Progress value={d.level.progress} color={C.ink} />
                <Txt v="small">{t('stats.xp', { n: fmtNum(d.level.xp), coins: fmtNum(d.coins) })}</Txt>
              </Card>
              <Card tint="cream" border style={{ gap: S.m }}>
                <Txt v="kicker" color={C.muted}>
                  {t('stats.all_time')}
                </Txt>
                <Ratio label={t('stats.active_days')} n={a.active_days.n} of={a.active_days.of} />
                <Ratio label={t('stats.daily_both')} n={a.daily_questions_both.n} of={a.daily_questions_both.of} />
                <Ratio label={t('stats.matches')} n={a.games.matches.n} of={a.games.matches.of} />
                <Txt>{t('stats.games', { n: fmtNum(a.games.n), r: fmtNum(a.games.rounds) })}</Txt>
                {Object.keys(a.games.modes).length ? (
                  <Txt v="small">
                    {t('stats.top_modes', {
                      list: Object.entries(a.games.modes)
                        .slice(0, 3)
                        .map(([m, n]) => `${modeName(m)} (${n})`)
                        .join(', '),
                    })}
                  </Txt>
                ) : null}
                <Txt>{t('stats.reactions', { me: fmtNum(sum(c?.me.id)), name: pn, partner: fmtNum(sum(c?.partner?.id)) })}</Txt>
                <Txt>{t('stats.memories', { n: fmtNum(a.memories) })}</Txt>
              </Card>
              <Txt v="h3">{t('feat.badges')}</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
                {BADGES.map((b) => {
                  const on = d.badges.includes(b);
                  return (
                    <View
                      key={b}
                      accessibilityLabel={`${t(`badge.${b}` as Key)}${on ? '' : ', ' + t('common.locked')}`}
                      style={{ width: '48%', padding: S.m, borderRadius: 20, backgroundColor: on ? C.butter : C.white, opacity: on ? 1 : 0.55, gap: S.x }}
                    >
                      <Txt v="title">{t(`badge.${b}` as Key)}</Txt>
                      <Txt v="small">{t(`badge.${b}.how` as Key)}</Txt>
                    </View>
                  );
                })}
              </View>
              <Txt v="small" color={C.muted}>
                {t('stats.no_judging')}
              </Txt>
              <Btn label={t('feat.recap')} icon="sparkle" onPress={() => router.push('/us/recap')} />
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
