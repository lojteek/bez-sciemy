// Zwierzak „Pestka” — chmurka rysowana nierówną kreską, z oczami z komponentu Eyes i prostymi akcesoriami.
import { View, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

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

export function PetView({ size = 160, mood = 'happy', outfit = {}, style, heart }: { size?: number; mood?: 'happy' | 'calm' | 'sleepy'; outfit?: Record<string, string>; style?: ViewStyle; heart?: boolean }) {
  const w = size;
  const h = size * 0.82;
  const r = rng(7);
  const ex: Expression = mood === 'sleepy' ? 'sleepy' : mood === 'calm' ? 'side' : 'side';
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
        <Path d={CLOUD(w, h)} fill={C.cream} stroke={C.ink} strokeWidth={w * 0.025} strokeLinejoin="round" />
        <Path d={base} fill={C.ink} />
        {/* rumieńce */}
        <Circle cx={w * 0.3} cy={h * 0.68} r={w * 0.035} fill={C.powder} />
        <Circle cx={w * 0.72} cy={h * 0.68} r={w * 0.035} fill={C.powder} />
        {outfit.neck === 'scarf_red' ? <Path d={`M ${w * 0.26} ${h * 0.8} Q ${w * 0.5} ${h * 0.88} ${w * 0.76} ${h * 0.8} L ${w * 0.74} ${h * 0.86} Q ${w * 0.5} ${h * 0.94} ${w * 0.28} ${h * 0.86} Z`} fill={C.tomato} stroke={C.ink} strokeWidth={2} /> : null}
        {outfit.hat === 'hat_beret' ? <Path d={`M ${w * 0.42} ${h * 0.24} Q ${w * 0.6} ${h * 0.02} ${w * 0.8} ${h * 0.22} Z`} fill={C.lavender} stroke={C.ink} strokeWidth={2.5} /> : null}
        {outfit.hat === 'hat_crown' ? <Path d={`M ${w * 0.5} ${h * 0.24} L ${w * 0.52} ${h * 0.06} L ${w * 0.6} ${h * 0.16} L ${w * 0.66} ${h * 0.03} L ${w * 0.72} ${h * 0.16} L ${w * 0.8} ${h * 0.06} L ${w * 0.8} ${h * 0.25} Z`} fill={C.butter} stroke={C.ink} strokeWidth={2.5} strokeLinejoin="round" /> : null}
        {outfit.hat === 'bow_pink' ? <Path d={`M ${w * 0.62} ${h * 0.2} L ${w * 0.52} ${h * 0.12} L ${w * 0.52} ${h * 0.28} Z M ${w * 0.62} ${h * 0.2} L ${w * 0.72} ${h * 0.12} L ${w * 0.72} ${h * 0.28} Z`} fill={C.powder} stroke={C.ink} strokeWidth={2.5} strokeLinejoin="round" /> : null}
        {outfit.hat === 'hat_party' ? <Path d={`M ${w * 0.56} ${h * 0.26} L ${w * 0.66} ${h * 0.0} L ${w * 0.76} ${h * 0.26} Z`} fill={C.tomato} stroke={C.ink} strokeWidth={2.5} strokeLinejoin="round" /> : null}
        {outfit.hat === 'hat_tophat' ? <Rect x={w * 0.54} y={h * 0.02} width={w * 0.22} height={h * 0.22} fill={C.ink} /> : null}
        {heart ? <Path d={heartD} fill={C.tomato} /> : null}
      </Svg>
      <Eyes expression={ex} width={w * 0.44} config={outfit.face === 'glasses_round' ? { glasses: 'round' } : undefined} blink style={{ position: 'absolute', left: w * 0.3, top: h * 0.42 }} />
    </View>
  );
}
