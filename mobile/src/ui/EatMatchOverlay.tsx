// Dopasowanie restauracji: oczy patrzą na siebie, między nimi rośnie serce, potem zdjęcie i „Mamy to!”.
// Super like obojga: większe serce, dwa obroty oczu i złota ramka.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, View } from 'react-native';

import type { Match } from '@/features/eat';
import { t } from '@/i18n';
import { Eyes } from './Eyes';
import { Txt } from './kit';
import { HeartShape } from './ThoughtHeart';
import { C, R, S } from './theme';

export function EatMatchBurst({ m, photo, children }: { m: Match; photo?: string | null; children: React.ReactNode }) {
  const [a] = useState(() => new Animated.Value(0));
  const [h] = useState(() => new Animated.Value(0));
  const native = Platform.OS !== 'web';
  useEffect(() => {
    a.setValue(0);
    h.setValue(0);
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      AccessibilityInfo.announceForAccessibility?.(`${t('eat.match_title')} ${m.place.name}`);
      if (reduce) {
        a.setValue(1);
        h.setValue(1);
        return;
      }
      Animated.sequence([Animated.spring(a, { toValue: 1, friction: 7, tension: 50, useNativeDriver: native }), Animated.spring(h, { toValue: 1, friction: m.super_both ? 3 : 5, useNativeDriver: native })]).start();
    });
  }, [m, a, h, native]);
  const left = a.interpolate({ inputRange: [0, 1], outputRange: [-80, -46] });
  const right = a.interpolate({ inputRange: [0, 1], outputRange: [80, 46] });
  const big = m.super_both ? 1.35 : 1;
  return (
    <View testID="eat-match" style={{ backgroundColor: m.super_both ? C.butter : C.tomato, borderRadius: R.card, padding: S.l, gap: S.m, alignItems: 'center', borderWidth: m.super_both ? 4 : 0, borderColor: C.ink }}>
      <View style={{ height: 110, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ position: 'absolute', transform: [{ translateX: left }] }}>
          <Eyes expression={m.super_both ? 'love' : 'happy'} width={84} gaze={[1, 0]} color={m.super_both ? C.ink : C.cream} seed={4} />
        </Animated.View>
        <Animated.View style={{ position: 'absolute', transform: [{ translateX: right }] }}>
          <Eyes expression={m.super_both ? 'love' : 'happy'} width={84} gaze={[-1, 0]} color={m.super_both ? C.ink : C.cream} seed={7} />
        </Animated.View>
        <Animated.View style={{ position: 'absolute', top: 0, opacity: h, transform: [{ scale: h.interpolate({ inputRange: [0, 1], outputRange: [0.2, big] }) }] }}>
          <HeartShape size={44} fill={m.super_both ? C.tomato : C.cream} ink={C.ink} />
        </Animated.View>
      </View>
      {photo ? <Animated.Image source={{ uri: photo }} style={{ width: '100%', height: 180, borderRadius: R.tile, opacity: h }} accessibilityIgnoresInvertColors /> : null}
      <Txt v="h2" center color={m.super_both ? C.ink : C.cream}>
        {m.super_both ? t('eat.super_match') : t('eat.match_title')}
      </Txt>
      <Txt v="h3" center color={m.super_both ? C.ink : C.cream}>
        {m.place.name}
      </Txt>
      {children}
    </View>
  );
}
