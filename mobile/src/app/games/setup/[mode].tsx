import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type ApiError, post } from '@/api/client';
import { invalidate, useQuery } from '@/api/query';
import type { CatalogMode } from '@/api/types';
import { t } from '@/i18n';
import { modeName, modeRules } from '@/i18n/modes';
import { useCouple } from '@/state/session';
import { COVER_EYES } from '@/ui/covers';
import { Eyes } from '@/ui/Eyes';
import { Btn, errText, Header, Row, Segmented, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

type Cat = { modes: CatalogMode[]; premium: boolean; adult: boolean; rounds_left: number | null };

export default function Setup() {
  const { mode } = useLocalSearchParams<{ mode: string }>();
  const ins = useSafeAreaInsets();
  const q = useQuery<Cat>('/games/catalog');
  const couple = useCouple();
  const m = q.data?.modes.find((x) => x.id === mode);
  const [len, setLen] = useState<string | null>(null);
  const [sync, setSync] = useState<'live' | 'async' | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const e = COVER_EYES[mode ?? ''] ?? { ex: 'open' as const };
  const solo = couple.data && !couple.data.partner;
  const length = len ?? String(m?.lengths[0] ?? 5);
  const how = sync ?? (m && !m.live ? 'async' : 'live');

  const start = async () => {
    if (!m) return;
    setBusy(true);
    setErr(null);
    try {
      const s = await post<{ id: string }>('/games', { mode: m.id, length: +length, sync: m.async && m.live ? how : m.live ? 'live' : 'async' });
      invalidate(['/today', '/games']);
      router.replace(`/game/${s.id}`);
    } catch (x) {
      setErr(x as ApiError);
    } finally {
      setBusy(false);
    }
  };

  const others = (q.data?.modes ?? []).filter((x) => x.id !== mode && !x.locked && x.id !== 'quick').slice(0, 4);
  return (
    <View style={{ flex: 1, backgroundColor: C.cream, paddingTop: ins.top }}>
      <Header />
      <ScrollView contentContainerStyle={{ padding: S.page, gap: S.l, paddingBottom: ins.bottom + 120 }}>
        <View style={{ gap: S.s }}>
          <Txt v="h1" style={{ fontSize: 48, lineHeight: 52 }} accessibilityRole="header">
            {modeName(mode ?? '')}
          </Txt>
          {m ? (
            <Txt v="label" color={C.muted}>
              {t('common.min', { n: m.minutes })}
              {m.live && !m.async ? ` · ${t('setup.live')}` : ''}
            </Txt>
          ) : null}
        </View>
        <Eyes expression={e.ex} heart={e.heart ?? true} rays={e.rays} width={220} track style={{ alignSelf: 'center' }} />
        {m ? (
          <>
            <View style={{ gap: S.s }}>
              <Txt v="title">{t('setup.rules')}</Txt>
              <Txt color={C.muted}>{modeRules(m.id)}</Txt>
            </View>
            {m.lengths.length > 1 ? (
              <View style={{ gap: S.s }}>
                <Txt v="title">{t('setup.length')}</Txt>
                <Segmented value={length} onChange={setLen} options={m.lengths.map((n) => ({ v: String(n), label: t('games.rounds', { n }) }))} />
              </View>
            ) : null}
            {m.live && m.async ? (
              <View style={{ gap: S.s }}>
                <Txt v="title">{t('setup.sync')}</Txt>
                <Segmented value={how} onChange={setSync} options={[{ v: 'live', label: t('setup.live') }, { v: 'async', label: t('setup.async') }]} />
                <Txt v="small" color={C.muted}>
                  {how === 'live' ? t('setup.live_sub') : t('setup.async_sub')}
                </Txt>
              </View>
            ) : null}
            {q.data?.rounds_left !== null && q.data?.rounds_left !== undefined ? (
              <Txt v="small" color={C.muted}>
                {t('games.rounds_left', { n: q.data.rounds_left })}
              </Txt>
            ) : null}
          </>
        ) : null}
        {others.length ? (
          <View>
            <Txt v="title">{t('setup.more')}</Txt>
            {others.map((o) => (
              <Row key={o.id} label={modeName(o.id)} sub={t('common.min', { n: o.minutes })} onPress={() => router.replace(`/games/setup/${o.id}`)} />
            ))}
          </View>
        ) : null}
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: S.page, paddingBottom: ins.bottom + S.m, gap: S.s, backgroundColor: C.cream, borderTopWidth: 1, borderTopColor: C.line }}>
        {q.data?.rounds_left === 0 && !err ? (
          <Txt color={C.ink} center>
            {t('play.limit')}
          </Txt>
        ) : null}
        {err ? (
          <Txt color={C.tomatoDark} center accessibilityLiveRegion="assertive">
            {errText(err)}
          </Txt>
        ) : null}
        {solo ? (
          <Btn label={t('today.solo_cta')} onPress={() => router.push('/onboarding/pair')} />
        ) : m?.locked ? (
          m.lock_reason === 'adult' ? (
            <Btn label={t('setup.locked_adult')} kind="outline" onPress={() => router.push('/settings/privacy')} />
          ) : (
            <Btn label={t('setup.locked_premium')} kind="tomato" onPress={() => router.push('/premium')} />
          )
        ) : err?.code === 'daily_limit' || q.data?.rounds_left === 0 ? (
          <Btn label={t('play.limit_cta')} kind="tomato" onPress={() => router.push('/premium')} />
        ) : (
          <Btn label={t('setup.start')} kind="tomato" arrow busy={busy} disabled={!m} onPress={start} testID="start-game" />
        )}
      </View>
    </View>
  );
}
