// Efekty kosmetyczne (slot „aura”): cząstki wokół zwierzaka. Spokojnie unoszą się co kilka sekund,
// a przy głaskaniu, stuknięciu i nagrodzie wybuchają mocniej. Przy „ogranicz ruch” zostaje jeden delikatny błysk.
import { memo, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { INK } from './palette';

export const AURAS = ['fx_hearts', 'fx_bubbles', 'fx_sparkles', 'fx_snow', 'fx_stars', 'fx_petals', 'fx_confetti', 'fx_rainbow'] as const;
const CONFETTI = ['#FF402D', '#FCE699', '#8FD0F2', '#B7E4A0', '#DCCDF2'];
const RAINBOW = ['#FF6B5B', '#FFB25B', '#FCE699', '#9BD07D', '#8FD0F2', '#B79CF0'];

/** Jedna cząstka w układzie 0..24 (środek 12,12). */
export function AuraShape({ id, i = 0 }: { id: string; i?: number }) {
  switch (id) {
    case 'fx_hearts':
      return <Path d="M12 20 C4 14 3 9 6 6.5 C8.6 4.4 11 5.6 12 8 C13 5.6 15.4 4.4 18 6.5 C21 9 20 14 12 20 Z" fill="#FF6B7D" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />;
    case 'fx_bubbles':
      return (
        <G>
          <Circle cx={12} cy={12} r={8} fill="#DFF3FF" fillOpacity={0.75} stroke={INK} strokeWidth={1.4} />
          <Path d="M8 9.5 Q9.5 7 12 6.8" stroke="#FFFFFF" strokeWidth={1.8} strokeLinecap="round" fill="none" />
        </G>
      );
    case 'fx_sparkles':
      return <Path d="M12 3 Q13.2 10.8 21 12 Q13.2 13.2 12 21 Q10.8 13.2 3 12 Q10.8 10.8 12 3 Z" fill="#FCE699" stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />;
    case 'fx_snow':
      return (
        <G stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round">
          <Path d="M12 4 V20 M5 8 L19 16 M19 8 L5 16" />
          <Path d="M12 4 V20 M5 8 L19 16 M19 8 L5 16" stroke="#7FB3D6" strokeWidth={0.8} />
        </G>
      );
    case 'fx_stars':
      return <Path d="M12 3.5 L14.5 9 L20.5 9.6 L16 13.6 L17.4 19.6 L12 16.5 L6.6 19.6 L8 13.6 L3.5 9.6 L9.5 9 Z" fill="#FFD15B" stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />;
    case 'fx_petals':
      return <Path d="M12 4 C17 7 18 14 12 20 C6 14 7 7 12 4 Z" fill={i % 2 ? '#FFC2D6' : '#FFE0EA'} stroke={INK} strokeWidth={1.3} transform={`rotate(${(i * 47) % 360} 12 12)`} />;
    case 'fx_confetti':
      return <Rect x={8} y={5} width={8} height={14} rx={1.5} fill={CONFETTI[i % CONFETTI.length]} stroke={INK} strokeWidth={1.2} transform={`rotate(${(i * 61) % 180} 12 12)`} />;
    case 'fx_rainbow':
      return (
        <G fill="none" strokeLinecap="round">
          {RAINBOW.slice(0, 4).map((c, k) => <Path key={k} d={`M ${4 + k * 1.6} 18 A ${8 - k * 1.6} ${8 - k * 1.6} 0 0 1 ${20 - k * 1.6} 18`} stroke={RAINBOW[(k + i) % RAINBOW.length] ?? c} strokeWidth={1.8} />)}
        </G>
      );
    default:
      return null;
  }
}

const N = 9;
const CALM = [0, 1, 2]; // trzy cząstki: lewy bok, prawy bok, środek
// wybuch: cząstki rozlatują się wachlarzem z okolic głowy; spokojne unoszenie: kilka cząstek z boków
const spots = Array.from({ length: N }, (_, i) => {
  const a = -Math.PI / 2 + ((i - (N - 1) / 2) / N) * Math.PI * 1.2;
  return { dx: Math.cos(a), dy: Math.sin(a), delay: (i % 3) * 90, scale: 0.75 + ((i * 37) % 5) / 10 };
});

/** `burst` — licznik: każda zmiana to wybuch. Pozycja w układzie sceny zwierzaka (size × size). */
export const Aura = memo(function Aura({ id, size, burst = 0 }: { id?: string; size: number; burst?: number }) {
  const [vals] = useState(() => spots.map(() => new Animated.Value(0))); // wybuch
  const [calmV] = useState(() => CALM.map(() => new Animated.Value(0))); // spokojne unoszenie
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    let on = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((r) => on && setReduce(r));
    return () => {
      on = false;
    };
  }, []);

  // spokojne unoszenie co ~7 s (3 cząstki)
  useEffect(() => {
    if (!id || reduce) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const loop = () => {
      if (!alive) return;
      Animated.stagger(500, calmV.map((v) => Animated.timing(v, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver: true }))).start(() => {
        calmV.forEach((v) => v.setValue(0));
        timer = setTimeout(loop, 5200);
      });
    };
    timer = setTimeout(loop, 1500);
    return () => {
      alive = false;
      clearTimeout(timer);
      calmV.forEach((v) => v.stopAnimation());
    };
  }, [id, reduce, calmV]);

  // wybuch na głaskanie / nagrodę
  useEffect(() => {
    if (!id || !burst) return;
    vals.forEach((v) => {
      v.stopAnimation();
      v.setValue(0);
    });
    const anims = (reduce ? [vals[4]] : vals).map((v, k) =>
      Animated.timing(v, { toValue: 1, duration: reduce ? 700 : 1200, delay: reduce ? 0 : spots[k].delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    );
    Animated.parallel(anims).start(() => vals.forEach((v) => v.setValue(0)));
  }, [burst, id, reduce, vals]);

  if (!id) return null;
  const p = Math.max(16, size * 0.085);
  const cx = size / 2;
  const cy = size * 0.42;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }} testID={`aura-${id}`}>
      {CALM.map((k) => {
        const v = calmV[k];
        const sx = cx + (k === 0 ? -1 : k === 1 ? 1 : 0.3) * size * 0.26;
        const tx = v.interpolate({ inputRange: [0, 1], outputRange: [0, k % 2 ? 8 : -8] });
        const ty = v.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.42] });
        return <Particle key={`c${k}`} id={id} i={k} p={p} x={sx} y={size * 0.7} v={v} tx={tx} ty={ty} scale={0.85} spin={25} />;
      })}
      {spots.map((sp, k) => {
        const v = vals[k];
        const tx = v.interpolate({ inputRange: [0, 1], outputRange: [0, sp.dx * size * 0.42] });
        const ty = v.interpolate({ inputRange: [0, 1], outputRange: [0, sp.dy * size * 0.38 - size * 0.08] });
        return <Particle key={k} id={id} i={k} p={p} x={cx} y={cy} v={v} tx={tx} ty={ty} scale={sp.scale} spin={id === 'fx_confetti' || id === 'fx_petals' ? 220 : 25} />;
      })}
    </View>
  );
});

function Particle({ id, i, p, x, y, v, tx, ty, scale, spin }: {
  id: string; i: number; p: number; x: number; y: number; v: Animated.Value; tx: Animated.AnimatedInterpolation<number>; ty: Animated.AnimatedInterpolation<number>; scale: number; spin: number;
}) {
  const op = v.interpolate({ inputRange: [0, 0.12, 0.7, 1], outputRange: [0, 1, 0.9, 0] });
  const sc = v.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.3, scale, scale * 0.8] });
  const rot = v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(i % 2 ? 1 : -1) * spin}deg`] });
  return (
    <Animated.View style={{ position: 'absolute', left: x - p / 2, top: y - p / 2, width: p, height: p, opacity: op, transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }, { rotate: rot }] }}>
      <Svg width={p} height={p} viewBox="0 0 24 24">
        <AuraShape id={id} i={i} />
      </Svg>
    </Animated.View>
  );
}
