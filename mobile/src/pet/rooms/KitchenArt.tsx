// Kuchnia: tapeta w paski, kafelki, okno (dzień/noc), półka ze słoikami, lodówka (otwierana), kuchenka z garnkiem.
import { memo } from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { Wallpaper } from './DecorArt';
import { INK } from '../palette';
import { Floor, SW, Window } from './common';

export const KITCHEN = {
  floorY: 0.6, // ułamek wysokości sceny
  tableY: 0.8,
  fridge: { x: 0.03, y: 0.14, w: 0.26, h: 0.47 },
  stove: { x: 0.74, y: 0.42, w: 0.23, h: 0.18 },
};

function KitchenArtImpl({ w, h, night, fridgeOpen, wall, floor }: { w: number; h: number; night: boolean; fridgeOpen: boolean; wall?: string; floor?: string }) {
  const fy = h * KITCHEN.floorY;
  const F = KITCHEN.fridge;
  const fx = w * F.x;
  const fw = w * F.w;
  const ft = h * F.y;
  const fh = h * F.h;
  const S2 = KITCHEN.stove;
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Rect x={0} y={0} width={w} height={fy} fill={night ? '#E9DFC4' : '#FBF3DA'} />
      {Array.from({ length: Math.ceil(w / 36) }, (_, i) => (
        <Rect key={i} x={i * 36} y={0} width={14} height={fy} fill={night ? '#E2D6B6' : '#F6EBC9'} />
      ))}
      {wall ? <Wallpaper id={wall} w={w} h={fy} night={night} /> : null}
      {/* kafelki nad blatem */}
      <Rect x={0} y={h * 0.4} width={w} height={fy - h * 0.4} fill="#FFFFFF" />
      {Array.from({ length: Math.ceil(w / 28) + 1 }, (_, i) => (
        <Path key={'t' + i} d={`M ${i * 28} ${h * 0.4} V ${fy}`} stroke="#DCD3BD" strokeWidth={2} />
      ))}
      {Array.from({ length: 4 }, (_, i) => (
        <Path key={'r' + i} d={`M 0 ${h * 0.4 + ((fy - h * 0.4) / 4) * i} H ${w}`} stroke="#DCD3BD" strokeWidth={2} />
      ))}
      <Window x={w * 0.42} y={h * 0.08} w={w * 0.24} h={h * 0.2} night={night} />
      {/* półka ze słoikami */}
      <G>
        <Rect x={w * 0.7} y={h * 0.22} width={w * 0.26} height={8} rx={3} fill="#C98A4B" stroke={INK} strokeWidth={SW} />
        {[0, 1, 2].map((i) => (
          <G key={i}>
            <Rect x={w * 0.72 + i * w * 0.08} y={h * 0.22 - 30} width={w * 0.055} height={30} rx={5} fill={['#FCE699', '#FFD3D1', '#DCCDF2'][i]} stroke={INK} strokeWidth={SW - 0.8} />
            <Rect x={w * 0.715 + i * w * 0.08} y={h * 0.22 - 36} width={w * 0.065} height={8} rx={3} fill={['#FF402D', '#5DAA4E', '#4C8FD6'][i]} stroke={INK} strokeWidth={SW - 0.8} />
          </G>
        ))}
      </G>
      {/* kuchenka z garnkiem */}
      <G>
        <Rect x={w * S2.x} y={h * S2.y} width={w * S2.w} height={fy - h * S2.y} rx={6} fill="#FFFFFF" stroke={INK} strokeWidth={SW} />
        <Rect x={w * S2.x + 8} y={h * S2.y + 24} width={w * S2.w - 16} height={fy - h * S2.y - 32} rx={6} fill="#3A3633" stroke={INK} strokeWidth={SW - 1} />
        <Path d={`M ${w * (S2.x + 0.03)} ${h * S2.y} q 0 -22 ${w * 0.03} -22 h ${w * 0.13} q ${w * 0.03} 0 ${w * 0.03} 22`} fill="#FF402D" stroke={INK} strokeWidth={SW} />
        <Rect x={w * (S2.x + 0.07)} y={h * S2.y - 30} width={w * 0.11} height={7} rx={3} fill="#3A3633" stroke={INK} strokeWidth={SW - 1} />
      </G>
      {/* lodówka */}
      <G>
        <Rect x={fx} y={ft} width={fw} height={fh} rx={14} fill={fridgeOpen ? '#EAF4F8' : '#BFE3F7'} stroke={INK} strokeWidth={SW} />
        {fridgeOpen ? (
          <G>
            {[0.3, 0.55, 0.78].map((k) => <Rect key={k} x={fx + 8} y={ft + fh * k} width={fw - 16} height={5} rx={2} fill="#FFFFFF" stroke={INK} strokeWidth={2} />)}
            <Path d={`M ${fx} ${ft + 6} L ${fx - fw * 0.42} ${ft - 6} L ${fx - fw * 0.42} ${ft + fh + 4} L ${fx} ${ft + fh - 6} Z`} fill="#BFE3F7" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          </G>
        ) : (
          <G>
            <Path d={`M ${fx} ${ft + fh * 0.36} H ${fx + fw}`} stroke={INK} strokeWidth={SW} />
            <Rect x={fx + fw - 18} y={ft + fh * 0.14} width={7} height={fh * 0.14} rx={3} fill="#FFFFFF" stroke={INK} strokeWidth={SW - 1} />
            <Rect x={fx + fw - 18} y={ft + fh * 0.44} width={7} height={fh * 0.2} rx={3} fill="#FFFFFF" stroke={INK} strokeWidth={SW - 1} />
            <Circle cx={fx + fw * 0.34} cy={ft + fh * 0.18} r={9} fill="#FF402D" stroke={INK} strokeWidth={2.4} />
            <Rect x={fx + fw * 0.2} y={ft + fh * 0.5} width={fw * 0.34} height={fw * 0.26} rx={3} fill="#FFFFFF" stroke={INK} strokeWidth={2.4} transform={`rotate(-6 ${fx + fw * 0.37} ${ft + fh * 0.6})`} />
          </G>
        )}
      </G>
      <Floor w={w} y={fy} h={h - fy} color="#E8C48C" line="#D2AB70" skin={floor} />
    </Svg>
  );
}
export const KitchenArt = memo(KitchenArtImpl);

// blat stołu przed zwierzakiem (rysowany NAD nim, żeby siedział przy stole)
function TableImpl({ w, y }: { w: number; y: number }) {
  return (
    <Svg width={w} height={60} style={{ position: 'absolute', left: 0, top: y }} pointerEvents="none">
      <Rect x={w * 0.14} y={4} width={w * 0.72} height={20} rx={8} fill="#C98A4B" stroke={INK} strokeWidth={SW} />
      <Rect x={w * 0.2} y={22} width={14} height={38} fill="#A66F37" stroke={INK} strokeWidth={SW} />
      <Rect x={w * 0.8 - 14} y={22} width={14} height={38} fill="#A66F37" stroke={INK} strokeWidth={SW} />
      <Path d={`M ${w * 0.17} 12 H ${w * 0.83}`} stroke="#E8C48C" strokeWidth={3} strokeLinecap="round" />
    </Svg>
  );
}
export const Table = memo(TableImpl);
