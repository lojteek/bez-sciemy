import * as Sharing from 'expo-sharing';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { useQuery } from '@/api/query';
import { fmtDate, fmtNum, lang, t } from '@/i18n';
import { modeName } from '@/i18n/modes';
import { partnerName, useCouple } from '@/state/session';
import { Eyes } from '@/ui/Eyes';
import { isoDay } from '@/ui/forms';
import { Btn, ErrorView, Header, IconBtn, Loading, Logo, Screen, Segmented, Segments, Txt, toast } from '@/ui/kit';
import { C, R, S } from '@/ui/theme';
import type { Period } from './stats';

type Slide = { bg: string; fg: string; kicker: string; big: string; sub?: string; eyes: 'open' | 'side' | 'excited' | 'sleepy' };

function slides(p: Period, pn: string, label: string): Slide[] {
  const out: Slide[] = [{ bg: C.tomato, fg: C.cream, kicker: t('recap.kicker'), big: label, sub: t('recap.with', { name: pn }), eyes: 'excited' }];
  out.push({ bg: C.butter, fg: C.ink, kicker: t('stats.active_days'), big: t('stats.n_of', { n: fmtNum(p.active_days.n), of: fmtNum(p.active_days.of) }), eyes: 'open' });
  if (p.games.n) {
    const top = Object.keys(p.games.modes)[0];
    out.push({ bg: C.lavender, fg: C.ink, kicker: t('recap.games'), big: fmtNum(p.games.n), sub: t('recap.games_sub', { r: fmtNum(p.games.rounds), mode: top ? modeName(top) : '—' }), eyes: 'side' });
  }
  if (p.games.matches.of) out.push({ bg: C.powder, fg: C.ink, kicker: t('stats.matches'), big: t('stats.n_of', { n: fmtNum(p.games.matches.n), of: fmtNum(p.games.matches.of) }), eyes: 'excited' });
  if (p.daily_questions_both.n) out.push({ bg: C.ink, fg: C.cream, kicker: t('stats.daily_both'), big: fmtNum(p.daily_questions_both.n), sub: t('recap.of_days', { n: fmtNum(p.days) }), eyes: 'open' });
  if (p.memories) out.push({ bg: C.butter, fg: C.ink, kicker: t('feat.memories'), big: fmtNum(p.memories), sub: p.highlights?.[0] ? `„${p.highlights[0].title}”` : undefined, eyes: 'side' });
  out.push({ bg: C.tomato, fg: C.cream, kicker: t('recap.end_kicker'), big: t('recap.end'), eyes: 'excited' });
  return out;
}

export default function Recap() {
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const [today] = useState(() => isoDay());
  const at = period === 'month' ? today.slice(0, 7) : today.slice(0, 4);
  const q = useQuery<Period>(`/stats/summary?period=${period}&at=${at}`);
  const pn = partnerName(useCouple().data);
  const { width, height } = useWindowDimensions();
  const W = Math.min(width - S.page * 2, 420);
  const H = Math.min(W * (16 / 9), height - 260);
  const [i, setI] = useState(0);
  const [reduce, setReduce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
  }, []);
  const label = period === 'month' ? new Intl.DateTimeFormat(lang(), { month: 'long', year: 'numeric' }).format(new Date(today + 'T12:00:00')) : at;
  const list = q.data ? slides(q.data, pn, label) : [];
  const n = list.length;
  const go = (k: number) => {
    const next = Math.max(0, Math.min(n - 1, k));
    if (next === i) return;
    if (reduce) return setI(next);
    Animated.timing(fade, { toValue: 0, duration: 120, useNativeDriver: Platform.OS !== 'web' }).start(() => {
      setI(next);
      Animated.spring(fade, { toValue: 1, useNativeDriver: Platform.OS !== 'web' }).start();
    });
  };
  const exportSlide = async () => {
    setBusy(true);
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, width: 1080, height: 1920 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png' });
      else toast(t('recap.saved'));
    } catch {
      toast(t('recap.export_failed'));
    } finally {
      setBusy(false);
    }
  };
  const s = list[Math.min(i, n - 1)];
  return (
    <Screen header={<Header title={t('feat.recap')} />}>
      <Segmented
        value={period}
        onChange={(v) => (setPeriod(v), setI(0))}
        options={[
          { v: 'month', label: t('recap.month') },
          { v: 'year', label: t('recap.year') },
        ]}
      />
      {q.loading ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorView error={q.error} onRetry={q.refetch} />
      ) : s ? (
        <>
          <Segments n={n} at={i} />
          <Pressable accessibilityRole="button" accessibilityHint={t('recap.tap_hint')} onPress={() => go(i + 1)} style={{ alignSelf: 'center' }}>
            <Animated.View style={{ opacity: fade, transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }}>
              <View ref={ref} collapsable={false} style={{ width: W, height: H, backgroundColor: s.bg, borderRadius: R.card, padding: S.l, justifyContent: 'space-between' }}>
                <Logo color={s.fg} fill={s.bg === C.ink ? C.ink : '#FFFFFF'} dot={s.bg === C.tomato ? C.ink : C.tomato} />
                <View style={{ gap: S.s }}>
                  <Txt v="kicker" color={s.fg}>
                    {s.kicker}
                  </Txt>
                  <Txt v="h1" color={s.fg} style={{ fontSize: 52, lineHeight: 56 }} accessibilityLiveRegion="polite">
                    {s.big}
                  </Txt>
                  {s.sub ? (
                    <Txt v="title" color={s.fg}>
                      {s.sub}
                    </Txt>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                  <Txt v="small" color={s.fg}>
                    {fmtDate(q.data!.from, { day: 'numeric', month: 'short' })} – {fmtDate(q.data!.to, { day: 'numeric', month: 'short', year: 'numeric' })}
                  </Txt>
                  <Eyes expression={s.eyes} width={110} color={s.fg} />
                </View>
              </View>
            </Animated.View>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <IconBtn name="back" label={t('recap.prev')} onPress={() => go(i - 1)} />
            <Txt v="small">
              {i + 1} / {n}
            </Txt>
            <View style={{ transform: [{ scaleX: -1 }] }}>
              <IconBtn name="back" label={t('recap.next')} onPress={() => go(i + 1)} />
            </View>
          </View>
          <Btn icon="share" label={t('recap.export')} busy={busy} onPress={exportSlide} />
          <Txt v="small" color={C.muted}>
            {t('recap.private_note')}
          </Txt>
        </>
      ) : null}
    </Screen>
  );
}
