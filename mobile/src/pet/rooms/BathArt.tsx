// Łazienka: kafelki, lustro, wieszak z ręcznikiem, półka z kosmetykami, okienko (dzień/noc), wanna na nóżkach
// (przód wanny rysowany NAD zwierzakiem), kaczka na brzegu, dywanik. Do tego ilustracje przyborów.
import { memo } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { Wallpaper } from './DecorArt';
import { INK } from '../palette';
import { Floor, SW, Window } from './common';

export const BATH = { floorY: 0.64, tubTop: 0.66, tubH: 0.24 };

function BathArtImpl({ w, h, night, wall, floor }: { w: number; h: number; night: boolean; wall?: string; floor?: string }) {
  const fy = h * BATH.floorY;
  const T = 30;
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Rect x={0} y={0} width={w} height={fy} fill={night ? '#CFE3EC' : '#DDF0F7'} />
      {Array.from({ length: Math.ceil(w / T) + 1 }, (_, i) => (
        <Path key={'v' + i} d={`M ${i * T} 0 V ${fy}`} stroke="#BFDCE8" strokeWidth={2} />
      ))}
      {Array.from({ length: Math.ceil(fy / T) + 1 }, (_, i) => (
        <Path key={'h' + i} d={`M 0 ${i * T} H ${w}`} stroke="#BFDCE8" strokeWidth={2} />
      ))}
      {wall ? <Wallpaper id={wall} w={w} h={fy} night={night} /> : null}
      {/* pas ozdobny */}
      <Rect x={0} y={h * 0.34} width={w} height={12} fill="#9ED3F2" stroke={INK} strokeWidth={2.4} />
      <Window x={w * 0.66} y={h * 0.06} w={w * 0.22} h={h * 0.17} night={night} />
      {/* lustro */}
      <G>
        <Ellipse cx={w * 0.25} cy={h * 0.16} rx={w * 0.12} ry={h * 0.1} fill="#EAF6FB" stroke={INK} strokeWidth={SW} />
        <Path d={`M ${w * 0.19} ${h * 0.12} l ${w * 0.05} ${-h * 0.03} M ${w * 0.2} ${h * 0.17} l ${w * 0.08} ${-h * 0.05}`} stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" />
      </G>
      {/* półka z kosmetykami */}
      <Rect x={w * 0.13} y={h * 0.3} width={w * 0.24} height={7} rx={3} fill="#FFFFFF" stroke={INK} strokeWidth={SW - 0.8} />
      <Rect x={w * 0.15} y={h * 0.3 - 26} width={14} height={26} rx={4} fill="#FFD3D1" stroke={INK} strokeWidth={2.4} />
      <Rect x={w * 0.15 + 20} y={h * 0.3 - 34} width={14} height={34} rx={4} fill="#DCCDF2" stroke={INK} strokeWidth={2.4} />
      <Rect x={w * 0.15 + 3} y={h * 0.3 - 32} width={8} height={6} rx={2} fill={INK} />
      <Circle cx={w * 0.15 + 52} cy={h * 0.3 - 10} r={10} fill="#FCE699" stroke={INK} strokeWidth={2.4} />
      {/* wieszak z ręcznikiem */}
      <Rect x={w * 0.05} y={h * 0.42} width={w * 0.2} height={7} rx={3} fill="#C9C9C9" stroke={INK} strokeWidth={2.4} />
      <Path d={`M ${w * 0.07} ${h * 0.43} h ${w * 0.16} v ${h * 0.13} q ${-w * 0.08} ${h * 0.025} ${-w * 0.16} 0 Z`} fill="#FF8C7A" stroke={INK} strokeWidth={SW - 0.6} strokeLinejoin="round" />
      <Path d={`M ${w * 0.07} ${h * 0.5} h ${w * 0.16}`} stroke="#FFFFFF" strokeWidth={4} />
      {/* bateria i słuchawka na ścianie */}
      <Path d={`M ${w * 0.5} ${h * BATH.tubTop} V ${h * 0.47} Q ${w * 0.5} ${h * 0.43} ${w * 0.54} ${h * 0.43} H ${w * 0.58}`} stroke="#A8A8A8" strokeWidth={6} fill="none" strokeLinecap="round" />
      <Rect x={w * 0.57} y={h * 0.42} width={16} height={9} rx={3} fill="#C9C9C9" stroke={INK} strokeWidth={2.4} />
      <Floor w={w} y={fy} h={h - fy} color="#EADCC6" line="#D9C6A8" skin={floor} />
      {/* dywanik */}
      <Ellipse cx={w * 0.5} cy={h * 0.95} rx={w * 0.3} ry={h * 0.035} fill="#9ED3F2" stroke={INK} strokeWidth={SW - 0.8} />
    </Svg>
  );
}
export const BathArt = memo(BathArtImpl);

/** Przód wanny + kaczka, nad zwierzakiem. Woda w wannie, gdy prysznic był użyty. */
function TubFrontImpl({ w, y, h, water }: { w: number; y: number; h: number; water: number }) {
  const x1 = w * 0.1;
  const x2 = w * 0.9;
  return (
    <Svg width={w} height={h + 26} style={{ position: 'absolute', left: 0, top: y - 10 }} pointerEvents="none">
      {water > 0 ? <Rect x={x1 + 8} y={4} width={x2 - x1 - 16} height={14} rx={6} fill="#9ED3F2" opacity={0.6 * water} /> : null}
      <Path d={`M ${x1} 10 H ${x2} V ${h * 0.6} Q ${x2} ${h} ${x2 - 50} ${h} H ${x1 + 50} Q ${x1} ${h} ${x1} ${h * 0.6} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      <Rect x={x1 - 8} y={4} width={x2 - x1 + 16} height={14} rx={7} fill="#FFFFFF" stroke={INK} strokeWidth={SW} />
      <Path d={`M ${x1 + 26} ${h * 0.45} Q ${(x1 + x2) / 2} ${h * 0.55} ${x2 - 26} ${h * 0.45}`} stroke="#DDF0F7" strokeWidth={5} fill="none" strokeLinecap="round" />
      {[x1 + 40, x2 - 40].map((x) => <Path key={x} d={`M ${x - 9} ${h - 2} L ${x - 4} ${h + 18} L ${x + 6} ${h + 18} L ${x + 9} ${h - 2} Z`} fill="#F6C945" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />)}
      {/* kaczka */}
      <G transform={`translate(${x2 - 52} -18)`}>
        <Path d="M 4 22 Q 0 10 12 12 Q 14 0 24 4 Q 30 8 26 14 L 34 14 Q 36 26 20 28 Q 6 28 4 22 Z" fill="#F6D945" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
        <Path d="M 27 9 L 35 10 L 28 13 Z" fill="#FF8A2B" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
        <Circle cx={21} cy={8} r={1.8} fill={INK} />
      </G>
    </Svg>
  );
}
export const TubFront = memo(TubFrontImpl);

export type BathTool = 'soap' | 'shower' | 'towel' | 'brush';
export const BATH_TOOLS: BathTool[] = ['soap', 'shower', 'towel', 'brush'];

function ToolArtDraw({ id, size = 50, active }: { id: BathTool; size?: number; active?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {id === 'soap' ? (
        <G>
          <Rect x={8} y={22} width={48} height={28} rx={12} fill="#FFB3C1" stroke={INK} strokeWidth={3} />
          <Path d="M 16 30 Q 30 26 44 30" stroke="#FFFFFF" strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.7} />
          {[[18, 16, 6], [30, 12, 4], [40, 17, 5]].map(([x, y, r], i) => <Circle key={i} cx={x} cy={y} r={r} fill="#FFFFFF" stroke={INK} strokeWidth={2} />)}
        </G>
      ) : id === 'shower' ? (
        <G>
          <Path d="M 40 58 L 30 34" stroke="#A8A8A8" strokeWidth={8} strokeLinecap="round" />
          <Path d="M 40 58 L 30 34" stroke={INK} strokeWidth={2} strokeLinecap="round" opacity={0.4} />
          <Path d="M 10 22 Q 10 8 26 8 Q 42 8 42 22 Q 42 36 26 36 Q 10 36 10 22 Z" fill="#D8D8D8" stroke={INK} strokeWidth={3} transform="rotate(-20 26 22)" />
          {[[20, 18], [27, 15], [34, 19], [22, 26], [30, 25]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={2} fill={INK} />)}
          {active ? [[12, 42], [20, 48], [6, 52]].map(([x, y], i) => <Path key={'d' + i} d={`M ${x} ${y} q -3 5 0 7 q 3 -2 0 -7 Z`} fill="#4C8FD6" />) : null}
        </G>
      ) : id === 'towel' ? (
        <G>
          <Rect x={8} y={14} width={48} height={38} rx={8} fill="#FF8C7A" stroke={INK} strokeWidth={3} />
          <Path d="M 8 26 H 56 M 8 40 H 56" stroke="#FFFFFF" strokeWidth={4} />
          <Path d="M 8 26 H 56 M 8 40 H 56" stroke={INK} strokeWidth={1.2} opacity={0.3} />
        </G>
      ) : (
        <G>
          <Rect x={30} y={36} width={26} height={10} rx={5} fill="#C98A4B" stroke={INK} strokeWidth={3} transform="rotate(-30 30 36)" />
          <Rect x={6} y={18} width={34} height={22} rx={8} fill="#E8C48C" stroke={INK} strokeWidth={3} />
          {[11, 17, 23, 29, 35].map((x) => <Path key={x} d={`M ${x} 40 v 9`} stroke={INK} strokeWidth={2.6} strokeLinecap="round" />)}
        </G>
      )}
    </Svg>
  );
}

// rysunki zależą tylko od prostych propsów — nie przerysowują się przy każdym kroku fizyki pokoju
export const ToolArt = memo(ToolArtDraw);
