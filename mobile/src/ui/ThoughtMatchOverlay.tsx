// Dopasowanie „Myślę o Tobie”: dwie pary oczu zbliżają się do siebie, rysowane serduszka, dokładna różnica czasu.
// Bez konfetti. Każdy poziom ma własny ruch; przy „ogranicz ruch” — bez animacji.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, View } from 'react-native';

import { post, uuid } from '@/api/client';
import { useLive } from '@/api/live';
import { invalidate } from '@/api/query';
import { fmtDelta, markSaved, tierTitle, type ThoughtMatch, type Tier } from '@/features/thought';
import { t } from '@/i18n';
import { Eyes, type Expression } from './Eyes';
import { Btn, Txt, toast } from './kit';
import { HeartShape } from './ThoughtHeart';
import { C, R, S } from './theme';

const TIER: Record<Tier, { ex: Expression; hearts: number; meet: number; bg: string }> = {
  mind: { ex: 'love', hearts: 7, meet: 58, bg: C.tomato },
  sync: { ex: 'excited', hearts: 5, meet: 64, bg: C.powder },
  telepathy: { ex: 'happy', hearts: 4, meet: 70, bg: C.butter },
  waves: { ex: 'side', hearts: 3, meet: 78, bg: C.lavender },
  thought: { ex: 'open', hearts: 2, meet: 86, bg: C.white },
};

let showMatch: ((m: ThoughtMatch) => void) | null = null;
const shown = new Set<string>();
export const presentThoughtMatch = (m: ThoughtMatch) => {
  if (shown.has(m.id)) return;
  shown.add(m.id);
  showMatch?.(m);
};

export function ThoughtMatchOverlay() {
  const [m, setM] = useState<ThoughtMatch | null>(null);
  const [saved, setSaved] = useState(false);
  const [kissed, setKissed] = useState(false);
  const [approach] = useState(() => new Animated.Value(0));
  const [rise] = useState(() => new Animated.Value(0));
  const native = Platform.OS !== 'web';
  useEffect(() => {
    showMatch = (x) => {
      setSaved(x.saved);
      setKissed(false);
      setM(x);
    };
    return () => {
      showMatch = null;
    };
  }, []);
  useLive((e) => {
    const x = e.type === 'thought' ? (e.data?.match as ThoughtMatch | undefined) : undefined;
    if (x?.id) {
      invalidate(['/thought', '/today']);
      presentThoughtMatch(x);
    }
  });
  useEffect(() => {
    if (!m) return;
    approach.setValue(0);
    rise.setValue(0);
    AccessibilityInfo.announceForAccessibility?.(`${tierTitle(m.tier)} ${fmtDelta(m.delta_ms)}`);
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) {
        approach.setValue(1);
        rise.setValue(1);
        return;
      }
      Animated.parallel([Animated.spring(approach, { toValue: 1, friction: 6, tension: 40, useNativeDriver: native }), Animated.timing(rise, { toValue: 1, duration: 2200, delay: 400, useNativeDriver: native })]).start();
    });
  }, [m, approach, rise, native]);
  if (!m) return null;
  const cfg = TIER[m.tier];
  const dx = approach.interpolate({ inputRange: [0, 1], outputRange: [150, cfg.meet] });
  const ndx = approach.interpolate({ inputRange: [0, 1], outputRange: [-150, -cfg.meet] });
  const kiss = async () => {
    setKissed(true);
    try {
      await post(`/thought/matches/${m.id}/kiss`, { idem: uuid() });
      toast(t('today.kiss_sent'));
    } catch {
      setKissed(false);
    }
  };
  const save = async () => {
    setSaved(true);
    try {
      await post(`/thought/matches/${m.id}/save`);
      markSaved(m);
      invalidate('/thought');
      toast(t('thought.saved'));
    } catch {
      setSaved(false);
    }
  };
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,20,20,0.45)', alignItems: 'center', justifyContent: 'center', padding: S.page }} accessibilityViewIsModal>
      <View testID="thought-match" style={{ width: '100%', maxWidth: 420, backgroundColor: cfg.bg, borderRadius: R.card, padding: S.l, gap: S.m, alignItems: 'center', overflow: 'hidden' }}>
        <View style={{ height: 120, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
          {Array.from({ length: cfg.hearts }, (_, i) => (
            <Animated.View
              key={i}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: `${12 + ((i * 73) % 76)}%`,
                bottom: 0,
                opacity: rise.interpolate({ inputRange: [0, 0.2, 0.85, 1], outputRange: [0, 1, 1, 0] }),
                transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [10, -70 - (i % 3) * 18] }) }],
              }}
            >
              <HeartShape size={18 + (i % 3) * 6} fill={C.tomato} ink={C.ink} seed={i + 2} />
            </Animated.View>
          ))}
          <Animated.View style={{ position: 'absolute', transform: [{ translateX: ndx }] }}>
            <Eyes expression={cfg.ex} width={110} gaze={[1, 0]} seed={5} blink={m.tier !== 'mind'} />
          </Animated.View>
          <Animated.View style={{ position: 'absolute', transform: [{ translateX: dx }] }}>
            <Eyes expression={cfg.ex} width={110} gaze={[-1, 0]} seed={9} blink={m.tier !== 'mind'} />
          </Animated.View>
        </View>
        <Txt v="h2" center>
          {tierTitle(m.tier)}
        </Txt>
        <Txt center>{t('thought.match_body')}</Txt>
        <View style={{ backgroundColor: C.ink, borderRadius: R.pill, paddingHorizontal: S.m, paddingVertical: 6 }}>
          <Txt v="title" color={C.cream}>
            {t('thought.delta', { d: fmtDelta(m.delta_ms) })}
          </Txt>
        </View>
        <Btn label={kissed ? t('today.kiss_sent') : t('thought.kiss')} icon="kiss" onPress={kiss} disabled={kissed} style={{ alignSelf: 'stretch' }} testID="thought-kiss" />
        <Btn label={saved ? t('thought.saved') : t('thought.save')} kind="outline" icon="star" onPress={save} disabled={saved} style={{ alignSelf: 'stretch' }} />
        <Pressable accessibilityRole="button" onPress={() => setM(null)} style={{ minHeight: 44, justifyContent: 'center' }} testID="thought-close">
          <Txt v="label" style={{ textDecorationLine: 'underline' }}>
            {t('common.close')}
          </Txt>
        </Pressable>
      </View>
    </View>
  );
}
