import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet } from 'react-native';

import { Logo } from '@/ui/Logo';
import { C } from '@/ui/theme';

/** Ekran startowy po splashu: logo, oko mruga, potem znika. Dotknięcie pomija. */
export function LaunchIntro() {
  const [shown, setShown] = useState(true);
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const hide = (fast: boolean) =>
      Animated.timing(opacity, { toValue: 0, duration: fast ? 120 : 280, useNativeDriver: Platform.OS !== 'web' }).start(() => alive && setShown(false));
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return;
      timer = setTimeout(() => hide(reduce), reduce ? 500 : 1400);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [opacity]);
  if (!shown) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: C.cream, alignItems: 'center', justifyContent: 'center', opacity, zIndex: 10 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Bez Ściemy"
        onPress={() => setShown(false)}
        style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}
        testID="launch-intro"
      >
        <Logo size={52} blink="intro" />
      </Pressable>
    </Animated.View>
  );
}
