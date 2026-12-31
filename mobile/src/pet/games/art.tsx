// Drobne ilustracje minigier w stylu gry (gruby kontur, płaskie kolory). Bez emoji.
import { memo } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { C } from '@/ui/theme';

import { INK } from '../palette';

const S = 3;

export const Heart = memo(function Heart({ size = 22, empty }: { size?: number; empty?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M 12 21 C 4 15 2 11 2 8 A 5 5 0 0 1 12 6 A 5 5 0 0 1 22 8 C 22 11 20 15 12 21 Z" fill={empty ? '#EDE6D6' : C.tomato} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
    </Svg>
  );
});

export const Coin = memo(function Coin({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Circle cx={16} cy={16} r={13} fill="#FFC93C" stroke={INK} strokeWidth={S} />
      <Circle cx={16} cy={16} r={7.5} fill="none" stroke="#E0A21A" strokeWidth={2.4} />
      <Path d="M 10 10 Q 12 7 16 7" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" fill="none" opacity={0.8} />
    </Svg>
  );
});

export const Star = memo(function Star({ size = 30, color = '#FFC93C' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Path d="M 16 3 L 20 12 L 29 12.5 L 22 18.5 L 24.5 28 L 16 22.5 L 7.5 28 L 10 18.5 L 3 12.5 L 12 12 Z" fill={color} stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
    </Svg>
  );
});

/** Rzeczy, których zwierzak nie je: kamyk i kolczasty kasztan. */
export const Bad = memo(function Bad({ kind, size = 40 }: { kind: 'rock' | 'burr'; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      {kind === 'rock' ? (
        <G>
          <Path d="M 6 28 Q 4 16 14 10 Q 24 4 32 12 Q 38 20 33 29 Q 26 35 15 34 Q 8 33 6 28 Z" fill="#A9A49A" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          <Path d="M 13 16 Q 17 13 21 14 M 24 24 l 4 2" stroke="#7D786E" strokeWidth={2.4} strokeLinecap="round" fill="none" />
        </G>
      ) : (
        <G>
          <Path
            d="M 20 3 L 23 10 L 30 6 L 29 14 L 37 15 L 31 21 L 37 27 L 29 28 L 30 35 L 23 31 L 20 38 L 17 31 L 10 35 L 11 28 L 3 27 L 9 21 L 3 15 L 11 14 L 10 6 L 17 10 Z"
            fill="#7FA34A"
            stroke={INK}
            strokeWidth={2.4}
            strokeLinejoin="round"
          />
          <Circle cx={20} cy={21} r={7} fill="#8A5A2B" stroke={INK} strokeWidth={2.4} />
        </G>
      )}
    </Svg>
  );
});

export const Cloud = memo(function Cloud({ w = 90, opacity = 1 }: { w?: number; opacity?: number }) {
  return (
    <Svg width={w} height={w * 0.5} viewBox="0 0 90 45" opacity={opacity}>
      <Path d="M 12 38 Q 2 38 4 28 Q 6 20 16 22 Q 18 8 34 10 Q 44 2 56 10 Q 70 6 74 20 Q 88 20 86 32 Q 84 38 76 38 Z" fill="#FFFFFF" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
    </Svg>
  );
});

/** Platforma do skakania: zwykła (deska), ruchoma (lawenda), krucha (pęknięta) i sprężyna. */
export const Ledge = memo(function Ledge({ w, kind }: { w: number; kind: 'plank' | 'move' | 'crumb' | 'spring' }) {
  const fill = kind === 'move' ? C.lavender : kind === 'crumb' ? '#E2C9A0' : '#C98B52';
  return (
    <Svg width={w} height={kind === 'spring' ? 34 : 20} viewBox={`0 0 ${w} ${kind === 'spring' ? 34 : 20}`}>
      <G y={kind === 'spring' ? 14 : 0}>
        <Rect x={1.5} y={1.5} width={w - 3} height={16} rx={8} fill={fill} stroke={INK} strokeWidth={S} />
        {kind === 'plank' ? <Path d={`M ${w * 0.3} 5 v 8 M ${w * 0.66} 5 v 8`} stroke="#8F5A2E" strokeWidth={2} strokeLinecap="round" /> : null}
        {kind === 'crumb' ? <Path d={`M ${w * 0.45} 2 l 4 6 l -5 4 l 4 6`} stroke={INK} strokeWidth={2} fill="none" strokeLinejoin="round" /> : null}
      </G>
      {kind === 'spring' ? <Path d={`M ${w / 2 - 8} 16 l 16 -3 l -16 -3 l 16 -3 l -16 -3`} stroke={INK} strokeWidth={2.6} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
    </Svg>
  );
});

/** Przeszkody biegu: karton, kałuża, płotek. */
export const Hurdle = memo(function Hurdle({ kind, w, h }: { kind: 'box' | 'puddle' | 'fence'; w: number; h: number }) {
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      {kind === 'box' ? (
        <G>
          <Rect x={1.5} y={1.5} width={w - 3} height={h - 3} rx={4} fill="#D9A86C" stroke={INK} strokeWidth={S} />
          <Path d={`M ${w / 2} 2 V ${h * 0.4} M 2 ${h * 0.25} H ${w - 2}`} stroke="#A87A44" strokeWidth={2.4} />
        </G>
      ) : kind === 'puddle' ? (
        <Ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 2} ry={h / 2 - 2} fill="#8CC8EE" stroke={INK} strokeWidth={S} />
      ) : (
        <G>
          <Path d={`M 6 ${h} V 4 M ${w - 6} ${h} V 4`} stroke={INK} strokeWidth={S + 1} strokeLinecap="round" />
          <Rect x={2} y={h * 0.18} width={w - 4} height={h * 0.2} rx={3} fill={C.white} stroke={INK} strokeWidth={S} />
          <Rect x={2} y={h * 0.55} width={w - 4} height={h * 0.2} rx={3} fill={C.tomato} stroke={INK} strokeWidth={S} />
        </G>
      )}
    </Svg>
  );
});
