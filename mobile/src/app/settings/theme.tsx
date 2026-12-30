// Motywy i wydarzenia sezonowe. Wyłącznie wygląd — nie dają punktów ani monet.
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { post } from '@/api/client';
import { setData, useQuery } from '@/api/query';
import { fmtDate, t, type Key } from '@/i18n';
import { THEME_ACCENT } from '@/state/accent';
import { act } from '@/ui/forms';
import { Icon } from '@/ui/icons';
import { Btn, Card, Header, QueryView, Screen, Txt } from '@/ui/kit';
import { C, R, S, TINT_BG } from '@/ui/theme';

type Seasons = {
  active: { id: string; ends: string; claimed: boolean }[];
  upcoming: { id: string; starts: string } | null;
  themes: { id: string; available: boolean; requires: string | null }[];
  theme: string;
};

export default function ThemeScreen() {
  const q = useQuery<Seasons>('/seasons');
  const refresh = ['/seasons', '/couple', '/me', '/pet'];
  return (
    <Screen header={<Header title={t('season.title')} />}>
      <Txt v="small" color={C.muted}>
        {t('season.cosmetic_note')}
      </Txt>
      <QueryView q={q}>
        {(d) => (
          <>
            {d.active.map((ev) => (
              <Card key={ev.id} tint="powder" style={{ gap: S.s }}>
                <Txt v="h3">{t(`season.${ev.id}` as Key)}</Txt>
                <Txt v="small">{t('season.until', { date: fmtDate(ev.ends, { day: 'numeric', month: 'long' }) })}</Txt>
                {ev.claimed ? (
                  <Txt v="title">{t('season.claimed')}</Txt>
                ) : (
                  <Btn
                    small
                    label={t('season.claim')}
                    onPress={async () => {
                      const r = await act(() => post<Seasons>(`/seasons/${ev.id}/claim`), { refresh });
                      if (r) setData('/seasons', () => r);
                    }}
                    testID={`claim-${ev.id}`}
                  />
                )}
                <Btn small kind="ghost" label={t('season.shop')} onPress={() => router.push('/us/pet')} />
              </Card>
            ))}
            {!d.active.length && d.upcoming ? (
              <Card tint="cream" border>
                <Txt>{t('season.next', { name: t(`season.${d.upcoming.id}` as Key), date: fmtDate(d.upcoming.starts, { day: 'numeric', month: 'long' }) })}</Txt>
              </Card>
            ) : null}
            <Txt v="kicker" color={C.muted}>
              {t('season.themes')}
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.m }}>
              {d.themes.map((th) => {
                const on = d.theme === th.id;
                return (
                  <Pressable
                    key={th.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on, disabled: !th.available }}
                    accessibilityLabel={t(`theme.${th.id}` as Key) + (th.available ? '' : ', ' + t('season.locked'))}
                    onPress={() => (th.available ? void act(() => post('/seasons/theme', { theme: th.id }), { refresh }) : th.requires === 'premium' ? router.push('/premium') : undefined)}
                    style={{ width: '47%', borderRadius: R.card, borderWidth: on ? 3 : 1.5, borderColor: on ? C.ink : C.line, backgroundColor: C.white, padding: S.m, gap: S.s, opacity: th.available ? 1 : 0.6 }}
                    testID={`theme-${th.id}`}
                  >
                    <View style={{ height: 48, borderRadius: 14, backgroundColor: TINT_BG[THEME_ACCENT[th.id] ?? 'tomato'] }} />
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.x }}>
                      <Txt v="title" style={{ flex: 1 }}>
                        {t(`theme.${th.id}` as Key)}
                      </Txt>
                      {on ? <Icon name="check" size={18} /> : !th.available ? <Icon name="lock" size={16} color={C.muted} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
