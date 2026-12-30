// Ikony potrzeb i HUD-u rysowane tą samą kreską (bez emoji).
import Svg, { Circle, Path } from 'react-native-svg';

import { INK } from './palette';

const W = 2.6;
export function NeedIcon({ k, size = 18 }: { k: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {k === 'fullness' ? (
        <>
          <Path d="M 3 11 L 21 11 Q 20 20 12 20 Q 4 20 3 11 Z" fill="#FF402D" stroke={INK} strokeWidth={W} strokeLinejoin="round" />
          <Path d="M 8 9 q 4 -5 8 0" stroke={INK} strokeWidth={W} fill="none" strokeLinecap="round" />
        </>
      ) : k === 'energy' ? (
        <Path d="M 13 2 L 5 14 L 11 14 L 9 22 L 19 9 L 13 9 Z" fill="#FCE699" stroke={INK} strokeWidth={W} strokeLinejoin="round" />
      ) : k === 'hygiene' ? (
        <Path d="M 12 3 Q 5 12 6 16 Q 7 21 12 21 Q 17 21 18 16 Q 19 12 12 3 Z" fill="#9ED3F2" stroke={INK} strokeWidth={W} strokeLinejoin="round" />
      ) : k === 'fun' ? (
        <>
          <Circle cx={12} cy={12} r={9} fill="#DCCDF2" stroke={INK} strokeWidth={W} />
          <Path d="M 4 10 Q 12 15 20 10 M 12 3 Q 9 12 12 21" stroke={INK} strokeWidth={W - 0.6} fill="none" />
        </>
      ) : k === 'coin' ? (
        <>
          <Circle cx={12} cy={12} r={9} fill="#F6C945" stroke={INK} strokeWidth={W} />
          <Path d="M 12 7 v 10" stroke={INK} strokeWidth={W} strokeLinecap="round" />
        </>
      ) : (
        <Path d="M 12 20 C 4 14 2 10 4 7 C 6 4 10 4 12 8 C 14 4 18 4 20 7 C 22 10 20 14 12 20 Z" fill="#FFD3D1" stroke={INK} strokeWidth={W} strokeLinejoin="round" />
      )}
    </Svg>
  );
}
