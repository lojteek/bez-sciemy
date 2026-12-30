// Żywy zwierzak na ekranie Pestki: oddycha, rozgląda się, przechyla w stronę palca (pseudo 3D),
// reaguje na głaskanie (przesuwanie palca), łaskotanie (szybkie stuknięcia) i szturchnięcie (jedno stuknięcie).
import * as Haptics from 'expo-haptics';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Platform, View } from 'react-native';

import { t } from '@/i18n';
import type { Expression } from './Eyes';
import { PetView } from './Pet';
import { HeartShape } from './ThoughtHeart';
import { C } from './theme';

export type PetCue = 'feed' | 'play' | 'pet';
export type PetLiveHandle = { cue: (k: PetCue) => void };
type Props = {
  size: number;
  mood: 'happy' | 'calm' | 'sleepy';
  outfit: Record<string, string>;
  heart?: boolean;
  onPetted?: () => void; // wywoływane raz na jedno dłuższe głaskanie (serwer sam limituje XP)
  ref?: Ref<PetLiveHandle>;
};

const ND = Platform.OS !== 'web';
const tick = (kind: 'light' | 'soft' | 'ok') => {
  if (Platform.OS === 'web') return;
  if (kind === 'ok') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else void Haptics.impactAsync(kind === 'soft' ? Haptics.ImpactFeedbackStyle.Soft : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

type FloatHeart = { id: number; x: number; v: Animated.Value };

export function PetLive({ size, mood, outfit, heart, onPetted, ref }: Props) {
  const H = size * 0.82;
  const [reduce, setReduce] = useState(false);
  const [expr, setExpr] = useState<Expression | undefined>(undefined);
  const [gaze, setGaze] = useState<[number, number] | undefined>(undefined);
  const [light, setLight] = useState<[number, number]>([-0.4, -0.5]);
  const [hearts, setHearts] = useState<FloatHeart[]>([]);
  const [breath] = useState(() => new Animated.Value(0));
  const [tiltX] = useState(() => new Animated.Value(0));
  const [tiltY] = useState(() => new Animated.Value(0));
  const [squash] = useState(() => new Animated.Value(0));
  const [wiggle] = useState(() => new Animated.Value(0));
  const g = useRef({ t0: 0, dist: 0, lastX: 0, lastY: 0, petMs: 0, petted: false, lastHeart: 0, lastTick: 0, taps: [] as number[] });
  const exprTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartId = useRef(0);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
  }, []);
  // oddech: powolne „pompowanie” bryły; przy ograniczeniu ruchu — bez pętli
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: mood === 'sleepy' ? 2200 : 1600, useNativeDriver: ND }),
        Animated.timing(breath, { toValue: 0, duration: mood === 'sleepy' ? 2200 : 1600, useNativeDriver: ND }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breath, mood, reduce]);
  // rozglądanie się, gdy nikt nie dotyka
  useEffect(() => {
    if (reduce || mood === 'sleepy') return;
    const iv = setInterval(() => {
      if (g.current.t0) return;
      const spots: [number, number][] = [
        [-0.7, 0.2],
        [0.7, 0.1],
        [0, 0.6],
        [-0.3, -0.4],
        [0.4, 0.5],
      ];
      setGaze(spots[Math.floor(Math.random() * spots.length)]);
    }, 2600);
    return () => clearInterval(iv);
  }, [mood, reduce]);
  useEffect(
    () => () => {
      if (exprTimer.current) clearTimeout(exprTimer.current);
    },
    [],
  );

  const showExpr = (e: Expression, ms: number) => {
    setExpr(e);
    if (exprTimer.current) clearTimeout(exprTimer.current);
    exprTimer.current = setTimeout(() => setExpr(undefined), ms);
  };
  const addHeart = () => {
    if (reduce) return;
    const v = new Animated.Value(0);
    const id = ++heartId.current;
    setHearts((h) => [...h.slice(-5), { id, x: size * (0.25 + Math.random() * 0.5), v }]);
    Animated.timing(v, { toValue: 1, duration: 1100, useNativeDriver: ND }).start(() => setHearts((h) => h.filter((x) => x.id !== id)));
  };
  const bounce = (amount = 1) => {
    if (reduce) return;
    squash.setValue(amount);
    Animated.spring(squash, { toValue: 0, friction: 3, tension: 140, useNativeDriver: ND }).start();
  };
  const shake = () => {
    if (reduce) return;
    Animated.sequence([-1, 1, -1, 1, -0.5, 0.5, 0].map((v) => Animated.timing(wiggle, { toValue: v, duration: 60, useNativeDriver: ND }))).start();
  };
  const tickle = () => {
    showExpr('laugh', 1400);
    shake();
    tick('ok');
    addHeart();
  };
  const poke = () => {
    showExpr('wide', 700);
    bounce(1);
    tick('light');
  };

  useImperativeHandle(ref, () => ({
    cue: (k) => {
      if (k === 'play') return tickle();
      showExpr(k === 'feed' ? 'happy' : 'love', 1500);
      tick('soft');
      if (k === 'feed') bounce(0.7);
      else {
        addHeart();
        addHeart();
      }
    },
  }));

  const rel = (x: number, y: number): [number, number] => [Math.max(-1, Math.min(1, (x / size) * 2 - 1)), Math.max(-1, Math.min(1, (y / H) * 2 - 1))];
  const lean = (x: number, y: number) => {
    const [rx, ry] = rel(x, y);
    tiltX.setValue(rx);
    tiltY.setValue(ry);
    setGaze([rx, ry]);
    setLight([-0.4 - rx * 0.5, -0.5 - ry * 0.4]);
  };
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { locationX: x, locationY: y } = e.nativeEvent;
        Object.assign(g.current, { t0: Date.now(), dist: 0, lastX: x, lastY: y, petMs: 0, petted: false });
        lean(x, y);
      },
      onPanResponderMove: (e) => {
        const s = g.current;
        const { locationX: x, locationY: y } = e.nativeEvent;
        const d = Math.hypot(x - s.lastX, y - s.lastY);
        s.dist += d;
        s.lastX = x;
        s.lastY = y;
        lean(x, y);
        const now = Date.now();
        if (s.dist > size * 0.35) {
          // głaskanie: miękkie wibracje, serduszka, zakochane oczy
          s.petMs = now - s.t0;
          setExpr('love');
          if (now - s.lastTick > 260 && d > 1) {
            tick('soft');
            s.lastTick = now;
          }
          if (now - s.lastHeart > 420) {
            addHeart();
            s.lastHeart = now;
          }
          if (!s.petted && s.petMs > 1200) {
            s.petted = true;
            onPetted?.();
          }
        }
      },
      onPanResponderRelease: () => {
        const s = g.current;
        const now = Date.now();
        const tap = now - s.t0 < 260 && s.dist < 12;
        s.t0 = 0;
        Animated.parallel([Animated.spring(tiltX, { toValue: 0, friction: 5, useNativeDriver: ND }), Animated.spring(tiltY, { toValue: 0, friction: 5, useNativeDriver: ND })]).start();
        setLight([-0.4, -0.5]);
        if (!tap) {
          if (s.dist > size * 0.35) showExpr('happy', 1200);
          else setExpr(undefined);
          return;
        }
        s.taps = [...s.taps.filter((x) => now - x < 900), now];
        if (s.taps.length >= 3) {
          s.taps = [];
          tickle();
        } else poke();
      },
      onPanResponderTerminate: () => {
        g.current.t0 = 0;
        tiltX.setValue(0);
        tiltY.setValue(0);
        setExpr(undefined);
      },
    }),
  );

  const breathY = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] });
  const breathX = breath.interpolate({ inputRange: [0, 1], outputRange: [1, 0.985] });
  const sqY = squash.interpolate({ inputRange: [0, 1], outputRange: [1, 0.82] });
  const sqX = squash.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  return (
    <View
      {...pan.panHandlers}
      style={{ width: size, height: H + size * 0.18, alignItems: 'center', justifyContent: 'flex-end' }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('pet.touch_a11y')}
      accessibilityHint={t('pet.touch_hint')}
      accessibilityActions={[{ name: 'activate', label: t('pet.pet') }]}
      onAccessibilityAction={() => (showExpr('love', 1500), addHeart(), onPetted?.())}
      testID="pet-live"
    >
      <Animated.View
        style={{
          transform: [
            { perspective: 700 },
            { translateY: squash.interpolate({ inputRange: [0, 1], outputRange: [0, H * 0.06] }) },
            { rotateY: tiltX.interpolate({ inputRange: [-1, 1], outputRange: ['-22deg', '22deg'] }) },
            { rotateX: tiltY.interpolate({ inputRange: [-1, 1], outputRange: ['14deg', '-14deg'] }) },
            { rotateZ: wiggle.interpolate({ inputRange: [-1, 1], outputRange: ['-7deg', '7deg'] }) },
            { scaleX: Animated.multiply(breathX, sqX) },
            { scaleY: Animated.multiply(breathY, sqY) },
          ],
        }}
        pointerEvents="none"
      >
        <PetView size={size} mood={mood} outfit={outfit} heart={heart} expression={expr} gaze={gaze} light={light} />
      </Animated.View>
      {hearts.map((h) => (
        <Animated.View
          key={h.id}
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: h.x - 14,
            top: H * 0.25,
            opacity: h.v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
            transform: [{ translateY: h.v.interpolate({ inputRange: [0, 1], outputRange: [0, -H * 0.45] }) }, { scale: h.v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.4, 1, 0.8] }) }],
          }}
        >
          <HeartShape size={28} fill={C.tomato} ink={C.ink} />
        </Animated.View>
      ))}
    </View>
  );
}
