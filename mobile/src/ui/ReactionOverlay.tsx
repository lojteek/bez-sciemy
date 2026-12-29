// Gdy partner wyśle gest, pokazujemy krótką animację oczu (z poszanowaniem „ogranicz ruch”).
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable } from 'react-native';

import { useLive } from '@/api/live';
import { t } from '@/i18n';
import { Eyes } from './Eyes';
import { Txt } from './kit';
import { C, S } from './theme';

type R = { kind: string; from_name?: string; id: number };

export function ReactionOverlay() {
  const [r, setR] = useState<R | null>(null);
  const [a] = useState(() => new Animated.Value(0));
  useLive((e) => {
    if (e.type === 'reaction' && e.data?.incoming) {
      setR({ kind: String(e.data.kind), from_name: String(e.data.from_name ?? ''), id: Date.now() });
      if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  });
  useEffect(() => {
    if (!r) return;
    let reduce = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduce = v));
    AccessibilityInfo.announceForAccessibility?.(t('react.received', { name: r.from_name ?? '', kind: t(`react.${r.kind}` as 'react.kiss') }));
    Animated.sequence([
      Animated.spring(a, { toValue: 1, useNativeDriver: Platform.OS !== 'web', friction: reduce ? 20 : 5 }),
      Animated.delay(1600),
      Animated.timing(a, { toValue: 0, duration: 250, useNativeDriver: Platform.OS !== 'web' }),
    ]).start(() => setR(null));
  }, [r, a]);
  if (!r) return null;
  const bg = r.kind === 'kiss' || r.kind === 'heart' ? C.tomato : r.kind === 'hug' ? C.butter : C.lavender;
  return (
    <Pressable onPress={() => setR(null)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="alert">
      <Animated.View style={{ backgroundColor: bg, borderRadius: 32, padding: S.xl, alignItems: 'center', gap: S.m, opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
        <Eyes expression={r.kind === 'miss' ? 'worried' : r.kind === 'hug' ? 'happy' : 'love'} heart={r.kind !== 'hug'} width={180} blink={false} />
        <Txt v="h3" center>
          {t('react.received', { name: r.from_name ?? '', kind: t(`react.${r.kind}` as 'react.kiss') })}
        </Txt>
      </Animated.View>
    </Pressable>
  );
}
