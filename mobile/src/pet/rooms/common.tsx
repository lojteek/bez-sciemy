// Elementy wspólne pomieszczeń: okno z porą dnia, listwa, podłoga z deskami, ramka na zdjęcie.
import { memo } from 'react';
import { Circle, G, Path, Rect } from 'react-native-svg';

import { INK } from '../palette';
import { FloorSkin } from './DecorArt';

export const SW = 3.4;
export const isNight = (d = new Date()) => d.getHours() >= 21 || d.getHours() < 6;

function WindowDraw({ x, y, w, h, night }: { x: number; y: number; w: number; h: number; night: boolean }) {
  return (
    <G>
      <Rect x={x} y={y} width={w} height={h} rx={10} fill={night ? '#2B3566' : '#BFE3F7'} stroke={INK} strokeWidth={SW} />
      {night ? (
        <G>
          <Circle cx={x + w * 0.72} cy={y + h * 0.3} r={w * 0.1} fill="#FCE699" stroke={INK} strokeWidth={2.4} />
          <Circle cx={x + w * 0.78} cy={y + h * 0.26} r={w * 0.08} fill="#2B3566" />
          {[[0.2, 0.25], [0.35, 0.6], [0.55, 0.45], [0.15, 0.7]].map(([a, b2], i) => <Circle key={i} cx={x + w * a} cy={y + h * b2} r={2} fill="#FFFFFF" />)}
        </G>
      ) : (
        <G>
          <Circle cx={x + w * 0.74} cy={y + h * 0.3} r={w * 0.1} fill="#FCE699" stroke={INK} strokeWidth={2.4} />
          <Path d={`M ${x + w * 0.12} ${y + h * 0.55} q ${w * 0.08} ${-h * 0.14} ${w * 0.18} ${-h * 0.04} q ${w * 0.1} ${-h * 0.08} ${w * 0.16} ${h * 0.06} Z`} fill="#FFFFFF" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
        </G>
      )}
      <Path d={`M ${x + w / 2} ${y} V ${y + h} M ${x} ${y + h / 2} H ${x + w}`} stroke={INK} strokeWidth={SW} />
      <Rect x={x - 6} y={y + h - 2} width={w + 12} height={9} rx={4} fill="#FFFFFF" stroke={INK} strokeWidth={SW} />
    </G>
  );
}

function FloorDraw({ w, y, h, color, line, skin }: { w: number; y: number; h: number; color: string; line: string; skin?: string }) {
  const rows = 4;
  if (skin) {
    return (
      <G>
        <FloorSkin id={skin} w={w} y={y} h={h} />
        <Rect x={0} y={y - 6} width={w} height={10} fill="#FFFFFF" stroke={INK} strokeWidth={SW} />
      </G>
    );
  }
  return (
    <G>
      <Rect x={0} y={y} width={w} height={h} fill={color} />
      {Array.from({ length: rows }, (_, i) => (
        <Path key={i} d={`M 0 ${y + (h / rows) * (i + 1) * 0.92} H ${w}`} stroke={line} strokeWidth={2} />
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <Path key={'v' + i} d={`M ${(w / 6) * i + ((i % 2) * w) / 12} ${y + (h / rows) * ((i % 3) + 0.2)} v ${h / rows / 1.4}`} stroke={line} strokeWidth={2} />
      ))}
      <Rect x={0} y={y - 6} width={w} height={10} fill="#FFFFFF" stroke={INK} strokeWidth={SW} />
    </G>
  );
}

// rysunki zależą tylko od prostych propsów — nie przerysowują się przy każdym kroku fizyki pokoju
export const Window = memo(WindowDraw);
export const Floor = memo(FloorDraw);
