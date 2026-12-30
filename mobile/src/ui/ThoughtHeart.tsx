// Serce „Myślę o Tobie”: rysowany kontur pędzlem i oczy z komponentu Eyes. Pulsuje podczas oczekiwania.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { brush, heartPath } from '@/lib/brush';
import type { Style } from '@/features/thought';
import { Eyes, type Expression } from './Eyes';
import { C } from './theme';

export const STYLE_COLORS: Record<Style, { fill: string; ink: string }> = {
  classic: { fill: C.tomato, ink: C.ink },
  blush: { fill: C.powder, ink: C.ink },
  night: { fill: C.ink, ink: C.cream },
  sketch: { fill: C.white, ink: C.ink },
  gold: { fill: C.butter, ink: C.ink },
};

export function HeartShape({ size, fill, ink, seed = 3 }: { size: number; fill: string; ink: string; seed?: number }) {
  const pts = heartPath(size / 2, size * 0.47, size * 0.42);
  const d = 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + ' Z';
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Path d={d} fill={fill} />
      <Path d={brush(pts, size * 0.035, seed, 0.3)} fill={ink} />
    </Svg>
  );
}

export function ThoughtHeart({
  size = 220,
  style = 'classic',
  expression = 'open',
  pulsing = false,
  onPress,
  label,
  disabled,
  testID,
}: {
  size?: number;
  style?: Style;
  expression?: Expression;
  pulsing?: boolean;
  onPress?: () => void;
  label: string;
  disabled?: boolean;
  testID?: string;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const native = Platform.OS !== 'web';
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled || reduce || !pulsing) return;
      loop = Animated.loop(Animated.sequence([Animated.timing(scale, { toValue: 1.06, duration: 520, useNativeDriver: native }), Animated.timing(scale, { toValue: 1, duration: 680, useNativeDriver: native })]));
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
      scale.setValue(1);
    };
  }, [pulsing, scale, native]);
  const col = STYLE_COLORS[style];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        Animated.sequence([Animated.timing(scale, { toValue: 0.9, duration: 90, useNativeDriver: native }), Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: native })]).start();
        onPress?.();
      }}
      style={{ alignSelf: 'center' }}
    >
      <Animated.View style={{ width: size, height: size, transform: [{ scale }] }}>
        <HeartShape size={size} fill={col.fill} ink={style === 'night' ? C.cream : C.ink} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: size * 0.3, alignItems: 'center' }}>
          <Eyes expression={expression} width={size * 0.5} color={col.ink} blink={expression !== 'closed'} seed={8} />
        </View>
      </Animated.View>
    </Pressable>
  );
}
