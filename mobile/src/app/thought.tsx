import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { post } from '@/api/client';
import { invalidate, useQuery } from '@/api/query';
import { fmtDelta, sendThought, STYLES, tierTitle, type Style, type ThoughtMatch, type ThoughtState } from '@/features/thought';
import { ago, fmtDate, t, type Key } from '@/i18n';
import { Icon } from '@/ui/icons';
import { Card, errText, Header, QueryView, Screen, Txt, toast } from '@/ui/kit';
import { STYLE_COLORS, ThoughtHeart } from '@/ui/ThoughtHeart';
import { presentThoughtMatch } from '@/ui/ThoughtMatchOverlay';
import { C, R, S } from '@/ui/theme';

type Stats = {
  total: number;
  best_ms: number | null;
  week: number;
  premium: boolean;
  recent: ThoughtMatch[];
  saved: ThoughtMatch[];
  extended: { month: number; top_daypart: string | null; best_streak_days: number; history: ThoughtMatch[] } | null;
};

export default function ThoughtScreen() {
  const q = useQuery<ThoughtState>('/thought', { pollMs: 15000 });
  return (
    <Screen header={<Header title={t('thought.title')} />}>
      <QueryView q={q}>{(d) => <Body d={d} />}</QueryView>
    </Screen>
  );
}

function Body({ d }: { d: ThoughtState }) {
  const [busy, setBusy] = useState(false);
  const [justTapped, setJustTapped] = useState(false);
  const name = d.partner?.name ?? '';
  const tapIt = async () => {
    if (busy) return;
    setBusy(true);
    setJustTapped(true);
    try {
      const r = await sendThought();
      if (r.state === 'matched' && r.match) presentThoughtMatch(r.match);
      else if (r.state === 'waiting') toast(t('thought.sent'));
      else if (r.state === 'limit') toast(t('thought.limit'));
      else if (r.state === 'stale') toast(t('thought.stale'));
    } catch (e) {
      toast(errText(e as never));
    } finally {
      setBusy(false);
      setTimeout(() => setJustTapped(false), 900);
    }
  };
  // widżet otwiera /thought?tap=1 — gest wykonujemy raz, tylko jeśli nie czekamy już na drugą osobę
  const { tap } = useLocalSearchParams<{ tap?: string }>();
  const fromWidget = useRef(false);
  useEffect(() => {
    if (tap !== '1' || fromWidget.current) return;
    fromWidget.current = true;
    router.setParams({ tap: undefined });
    if (d.state === 'idle') void Promise.resolve().then(tapIt);
  });
  const waiting = d.state === 'waiting';
  const cooldown = d.state === 'cooldown';
  return (
    <>
      <Txt color={C.muted}>{t('thought.how', { name })}</Txt>
      <View style={{ paddingVertical: S.l, alignItems: 'center', gap: S.m }}>
        <ThoughtHeart
          testID="thought-heart"
          style={d.style}
          expression={justTapped ? 'closed' : waiting ? 'sleepy' : cooldown ? 'love' : 'open'}
          pulsing={waiting}
          onPress={tapIt}
          disabled={busy}
          label={t('thought.tap_a11y', { name })}
        />
        <Txt v="h3" center accessibilityLiveRegion="polite">
          {waiting ? t('thought.waiting') : cooldown ? t('thought.cooldown') : t('thought.tap', { name })}
        </Txt>
        {waiting ? (
          <Txt v="small" color={C.muted} center>
            {t('thought.waiting_sub')}
          </Txt>
        ) : null}
      </View>
      {d.last_match ? (
        <Card tint="powder" style={{ gap: 4 }} onPress={() => presentThoughtMatch({ ...d.last_match! })} a11y={tierTitle(d.last_match.tier)}>
          <Txt v="kicker">{t('thought.last')}</Txt>
          <Txt v="title">{tierTitle(d.last_match.tier)}</Txt>
          <Txt v="small">
            {t('thought.delta', { d: fmtDelta(d.last_match.delta_ms) })} · {ago(d.last_match.at)}
          </Txt>
        </Card>
      ) : null}
      <StatsBlock />
      <StylePicker current={d.style} premium={d.premium} />
      <Txt v="small" color={C.muted}>
        {t('thought.privacy')}
      </Txt>
    </>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, minWidth: 140, backgroundColor: C.white, borderRadius: 20, padding: S.m, gap: 2 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <Txt v="small" color={C.muted}>
        {label}
      </Txt>
      <Txt v="h3">{value}</Txt>
    </View>
  );
}

function StatsBlock() {
  const q = useQuery<Stats>('/thought/stats');
  const s = q.data;
  if (!s) return null;
  return (
    <View style={{ gap: S.s }}>
      <Txt v="h3">{t('thought.stats')}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.s }}>
        <Tile label={t('thought.st.total')} value={String(s.total)} />
        <Tile label={t('thought.st.week')} value={String(s.week)} />
        <Tile label={t('thought.st.best')} value={s.best_ms !== null ? fmtDelta(s.best_ms) : '—'} />
        {s.extended ? (
          <>
            <Tile label={t('thought.st.month')} value={String(s.extended.month)} />
            <Tile label={t('thought.st.daypart')} value={s.extended.top_daypart ? t(`thought.daypart.${s.extended.top_daypart}` as Key) : '—'} />
            <Tile label={t('thought.st.streak')} value={String(s.extended.best_streak_days)} />
          </>
        ) : null}
      </View>
      {!s.premium ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/premium')} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt v="label" style={{ textDecorationLine: 'underline' }}>
            {t('thought.more_stats')}
          </Txt>
        </Pressable>
      ) : null}
      {s.saved.length ? (
        <>
          <Txt v="title" style={{ marginTop: S.s }}>
            {t('thought.saved_cards')}
          </Txt>
          {s.saved.map((m) => (
            <Card key={m.id} tint="white" onPress={() => presentThoughtMatch({ ...m })} a11y={tierTitle(m.tier)} style={{ gap: 2 }}>
              <Txt v="title">{tierTitle(m.tier)}</Txt>
              <Txt v="small" color={C.muted}>
                {fmtDate(m.at)} · {fmtDelta(m.delta_ms)}
              </Txt>
            </Card>
          ))}
        </>
      ) : null}
    </View>
  );
}

function StylePicker({ current, premium }: { current: Style; premium: boolean }) {
  const pick = async (s: Style) => {
    if (s !== 'classic' && !premium) return router.push('/premium');
    try {
      await post('/thought/style', { style: s });
      invalidate('/thought');
    } catch (e) {
      toast(errText(e as never));
    }
  };
  return (
    <View style={{ gap: S.s }}>
      <Txt v="title">{t('thought.style')}</Txt>
      <View style={{ flexDirection: 'row', gap: S.s, flexWrap: 'wrap' }}>
        {STYLES.map((s) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityState={{ selected: current === s }}
            accessibilityLabel={`${t(`thought.style.${s}` as Key)}${s !== 'classic' && !premium ? ', ' + t('common.premium') : ''}`}
            onPress={() => pick(s)}
            style={{ alignItems: 'center', gap: 4, padding: 6, borderRadius: R.tile, borderWidth: 2, borderColor: current === s ? C.ink : 'transparent' }}
          >
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: STYLE_COLORS[s].fill, borderWidth: 2, borderColor: C.ink }} />
            {s !== 'classic' && !premium ? <Icon name="lock" size={16} /> : <Txt v="small">{t(`thought.style.${s}` as Key)}</Txt>}
          </Pressable>
        ))}
      </View>
    </View>
  );
}
