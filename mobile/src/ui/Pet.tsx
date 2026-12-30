// Zwierzak „Pestka” — chmurka rysowana nierówną kreską, z oczami z komponentu Eyes i prostymi akcesoriami.
// Pseudo 3D: cieniowanie bryły (gradient zależny od kierunku światła), odblask, miękki cień na ziemi.
import { useId } from 'react';
import { View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { brush, heartPath, rng } from '@/lib/brush';
import { Eyes, type Expression } from './Eyes';
import { C } from './theme';

const CLOUD = (w: number, h: number) => {
  // obrys chmurki: kilka łuków nad płaską podstawą
  const b = h * 0.86;
  return `M ${w * 0.12} ${b}
    C ${w * 0.0} ${b} ${w * -0.01} ${h * 0.6} ${w * 0.14} ${h * 0.56}
    C ${w * 0.12} ${h * 0.36} ${w * 0.32} ${h * 0.26} ${w * 0.44} ${h * 0.34}
    C ${w * 0.5} ${h * 0.14} ${w * 0.8} ${h * 0.14} ${w * 0.8} ${h * 0.4}
    C ${w * 0.98} ${h * 0.38} ${w * 1.02} ${h * 0.62} ${w * 0.9} ${h * 0.7}
    C ${w * 0.98} ${h * 0.8} ${w * 0.92} ${b} ${w * 0.82} ${b} Z`;
};

type PetProps = {
  size?: number;
  mood?: 'happy' | 'calm' | 'sleepy';
  outfit?: Record<string, string>;
  style?: ViewStyle;
  heart?: boolean;
  expression?: Expression; // nadpisuje minę wynikającą z nastroju (reakcje na dotyk)
  gaze?: [number, number];
  light?: [number, number]; // kierunek światła -1..1 (przechylenie przesuwa odblask i cień)
};

export function PetView({ size = 160, mood = 'happy', outfit = {}, style, heart, expression, gaze, light = [-0.4, -0.5] }: PetProps) {
  const w = size;
  const h = size * 0.82;
  const r = rng(7);
  const ex: Expression = expression ?? (mood === 'sleepy' ? 'sleepy' : 'side');
  const id = 'p' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [lx, ly] = light;
  // nierówna linia podstawy (podwójna kreska jak na wzorze 03)
  const base = brush(
    Array.from({ length: 12 }, (_, i) => [w * (0.1 + (0.8 * i) / 11), h * 0.92 + (r() - 0.5) * 2] as [number, number]),
    w * 0.02,
    3,
    0.4,
    0.2,
  );
  const hp = heartPath(w * 0.88, h * 0.16, w * 0.1);
  const heartD = 'M' + hp.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + ' Z';
  return (
    <View style={[{ width: w, height: h }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={w} height={h}>
        <Defs>
          <RadialGradient id={`${id}b`} cx={0.42 + lx * 0.16} cy={0.36 + ly * 0.16} r={0.75} fx={0.38 + lx * 0.2} fy={0.3 + ly * 0.2}>
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="0.45" stopColor={C.cream} />
            <Stop offset="0.85" stopColor="#E8DDC3" />
            <Stop offset="1" stopColor="#D9CBAA" />
          </RadialGradient>
          <RadialGradient id={`${id}s`} cx={0.5} cy={0.5} r={0.5}>
            <Stop offset="0" stopColor={C.ink} stopOpacity={0.28} />
            <Stop offset="1" stopColor={C.ink} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}h`} cx={0.5} cy={0.5} r={0.5}>
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.95} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}c`} cx={0.5} cy={0.5} r={0.5}>
            <Stop offset="0" stopColor={C.tomato} stopOpacity={0.55} />
            <Stop offset="0.6" stopColor={C.powder} stopOpacity={0.7} />
            <Stop offset="1" stopColor={C.powder} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {/* miękki cień na ziemi — przesuwa się przeciwnie do światła */}
        <Ellipse cx={w * (0.5 - lx * 0.06)} cy={h * 0.9} rx={w * 0.42} ry={h * 0.07} fill={`url(#${id}s)`} />
        <Path d={CLOUD(w, h)} fill={`url(#${id}b)`} stroke={C.ink} strokeWidth={w * 0.025} strokeLinejoin="round" />
        {/* odblask na górze bryły */}
        <Ellipse cx={w * (0.4 + lx * 0.08)} cy={h * (0.36 + ly * 0.06)} rx={w * 0.14} ry={h * 0.08} fill={`url(#${id}h)`} />
        <Ellipse cx={w * (0.64 + lx * 0.06)} cy={h * (0.3 + ly * 0.05)} rx={w * 0.06} ry={h * 0.04} fill={`url(#${id}h)`} />
        <Path d={base} fill={C.ink} />
        {/* rumieńce */}
        <Circle cx={w * 0.3} cy={h * 0.68} r={w * 0.06} fill={`url(#${id}c)`} />
        <Circle cx={w * 0.72} cy={h * 0.68} r={w * 0.06} fill={`url(#${id}c)`} />
        {outfit.neck === 'scarf_red' ? (
          <Path
            d={`M ${w * 0.26} ${h * 0.8} Q ${w * 0.5} ${h * 0.88} ${w * 0.76} ${h * 0.8} L ${w * 0.74} ${h * 0.86} Q ${w * 0.5} ${h * 0.94} ${w * 0.28} ${h * 0.86} Z`}
            fill={C.tomato}
            stroke={C.ink}
            strokeWidth={2}
          />
        ) : null}
        {outfit.hat === 'hat_beret' ? <Path d={`M ${w * 0.42} ${h * 0.24} Q ${w * 0.6} ${h * 0.02} ${w * 0.8} ${h * 0.22} Z`} fill={C.lavender} stroke={C.ink} strokeWidth={2.5} /> : null}
        {outfit.hat === 'hat_crown' ? (
          <Path
            d={`M ${w * 0.5} ${h * 0.24} L ${w * 0.52} ${h * 0.06} L ${w * 0.6} ${h * 0.16} L ${w * 0.66} ${h * 0.03} L ${w * 0.72} ${h * 0.16} L ${w * 0.8} ${h * 0.06} L ${w * 0.8} ${h * 0.25} Z`}
            fill={C.butter}
            stroke={C.ink}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        ) : null}
        {outfit.hat === 'bow_pink' ? (
          <Path
            d={`M ${w * 0.62} ${h * 0.2} L ${w * 0.52} ${h * 0.12} L ${w * 0.52} ${h * 0.28} Z M ${w * 0.62} ${h * 0.2} L ${w * 0.72} ${h * 0.12} L ${w * 0.72} ${h * 0.28} Z`}
            fill={C.powder}
            stroke={C.ink}
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        ) : null}
        {outfit.hat === 'hat_party' ? <Path d={`M ${w * 0.56} ${h * 0.26} L ${w * 0.66} ${h * 0.0} L ${w * 0.76} ${h * 0.26} Z`} fill={C.tomato} stroke={C.ink} strokeWidth={2.5} strokeLinejoin="round" /> : null}
        {outfit.hat === 'hat_tophat' ? <Rect x={w * 0.54} y={h * 0.02} width={w * 0.22} height={h * 0.22} fill={C.ink} /> : null}
        {heart ? <Path d={heartD} fill={C.tomato} /> : null}
      </Svg>
      <Eyes expression={ex} gaze={gaze} width={w * 0.44} config={outfit.face === 'glasses_round' ? { glasses: 'round' } : undefined} blink style={{ position: 'absolute', left: w * 0.3, top: h * 0.42 }} />
    </View>
  );
}
