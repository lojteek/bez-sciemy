// Ilustracje zabawek salonu (ta sama kreska co postacie).
import { memo } from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';

import { INK } from '../palette';
import { FloorSkin, Wallpaper } from './DecorArt';

export type ToyId = 'ball' | 'frisbee' | 'plush' | 'yarn' | 'balloon' | 'box' | 'bubbles' | 'laser' | 'feather';
export const TOYS: ToyId[] = ['ball', 'frisbee', 'plush', 'laser', 'feather', 'yarn', 'bubbles', 'balloon', 'box'];
const S = 3;

function ToyArtDraw({ id, size = 48 }: { id: ToyId | 'bubble'; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {id === 'ball' ? (
        <G>
          <Circle cx={32} cy={32} r={24} fill="#FF402D" stroke={INK} strokeWidth={S} />
          <Path d="M 10 26 Q 32 40 54 26 M 12 42 Q 32 52 52 42" stroke="#FFFFFF" strokeWidth={4} fill="none" />
          <Ellipse cx={22} cy={20} rx={5} ry={3} fill="#FFFFFF" opacity={0.6} />
        </G>
      ) : id === 'frisbee' ? (
        <G>
          <Ellipse cx={32} cy={34} rx={28} ry={12} fill="#4C8FD6" stroke={INK} strokeWidth={S} />
          <Ellipse cx={32} cy={31} rx={16} ry={6} fill="#9ED3F2" stroke={INK} strokeWidth={2.4} />
        </G>
      ) : id === 'plush' ? (
        <G>
          <Circle cx={18} cy={16} r={7} fill="#F6C945" stroke={INK} strokeWidth={2.6} />
          <Circle cx={46} cy={16} r={7} fill="#F6C945" stroke={INK} strokeWidth={2.6} />
          <Circle cx={32} cy={34} r={20} fill="#F6C945" stroke={INK} strokeWidth={S} />
          <Circle cx={25} cy={30} r={2.6} fill={INK} />
          <Circle cx={39} cy={30} r={2.6} fill={INK} />
          <Path d="M 28 40 q 4 4 8 0" stroke={INK} strokeWidth={2.4} fill="none" strokeLinecap="round" />
          <Path d="M 22 50 l 4 -4 l 4 4 l 4 -4 l 4 4 l 4 -4" stroke="#FF402D" strokeWidth={2.6} fill="none" strokeLinejoin="round" />
        </G>
      ) : id === 'yarn' ? (
        <G>
          <Circle cx={32} cy={32} r={22} fill="#C77DFF" stroke={INK} strokeWidth={S} />
          <Path d="M 14 24 Q 32 34 50 22 M 12 34 Q 32 46 52 32 M 18 46 Q 32 54 46 46 M 24 12 Q 20 32 30 54" stroke="#9D4EDD" strokeWidth={2.6} fill="none" />
        </G>
      ) : id === 'balloon' ? (
        <G>
          <Path d="M 32 6 C 48 6 54 20 50 32 C 46 42 38 46 32 46 C 26 46 18 42 14 32 C 10 20 16 6 32 6 Z" fill="#FF8C7A" stroke={INK} strokeWidth={S} />
          <Path d="M 30 46 L 34 46 L 32 50 Z" fill="#FF8C7A" stroke={INK} strokeWidth={2} />
          <Path d="M 32 50 Q 28 56 33 62" stroke={INK} strokeWidth={2} fill="none" />
          <Ellipse cx={24} cy={18} rx={4} ry={7} fill="#FFFFFF" opacity={0.6} />
        </G>
      ) : id === 'box' ? (
        <G>
          <Path d="M 6 24 L 32 30 L 58 24 L 58 54 L 32 60 L 6 54 Z" fill="#D9A066" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          <Path d="M 32 30 V 60" stroke={INK} strokeWidth={2.4} />
          <Path d="M 6 24 L 0 14 L 26 18 L 32 30 M 58 24 L 64 14 L 38 18 L 32 30" fill="#E8B57C" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
        </G>
      ) : id === 'bubble' ? (
        <G>
          <Circle cx={32} cy={32} r={26} fill="#DDF0F7" fillOpacity={0.35} stroke="#4C8FD6" strokeWidth={3} />
          <Path d="M 18 22 Q 22 14 32 13" stroke="#FFFFFF" strokeWidth={4} fill="none" strokeLinecap="round" />
        </G>
      ) : id === 'bubbles' ? (
        <G>
          <Rect x={24} y={30} width={16} height={28} rx={5} fill="#9ED38A" stroke={INK} strokeWidth={S} />
          <Line x1={32} y1={30} x2={32} y2={14} stroke={INK} strokeWidth={2.6} />
          <Circle cx={32} cy={10} r={7} fill="none" stroke={INK} strokeWidth={2.6} />
          <Circle cx={48} cy={14} r={6} fill="#DDF0F7" stroke="#4C8FD6" strokeWidth={2} />
          <Circle cx={14} cy={20} r={4} fill="#DDF0F7" stroke="#4C8FD6" strokeWidth={2} />
        </G>
      ) : id === 'laser' ? (
        <G>
          <Rect x={10} y={26} width={36} height={14} rx={7} fill="#3A3633" stroke={INK} strokeWidth={S} transform="rotate(-25 28 33)" />
          <Circle cx={47} cy={22} r={5} fill="#FF402D" stroke={INK} strokeWidth={2} />
          <Circle cx={47} cy={22} r={10} fill="#FF402D" opacity={0.25} />
        </G>
      ) : (
        <G>
          <Line x1={10} y1={58} x2={40} y2={20} stroke="#C98A4B" strokeWidth={4} strokeLinecap="round" />
          <Path d="M 38 22 C 40 8 54 4 58 6 C 56 14 50 26 38 24 Z" fill="#FF8C7A" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
          <Path d="M 40 22 L 54 9" stroke={INK} strokeWidth={1.8} />
        </G>
      )}
    </Svg>
  );
}

function LivingArtDraw({ w, h, floorY, night, wall, floor }: { w: number; h: number; floorY: number; night: boolean; wall?: string; floor?: string }) {
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Rect x={0} y={0} width={w} height={floorY} fill={night ? '#E3D9C2' : '#F6EEDB'} />
      {Array.from({ length: Math.ceil(w / 56) + 1 }, (_, i) => (
        <Path key={i} d={`M ${i * 56 + 14} 0 v ${floorY} M ${i * 56 + 42} 0 v ${floorY}`} stroke={night ? '#D6CBB0' : '#EDE2C8'} strokeWidth={6} />
      ))}
      {wall ? <Wallpaper id={wall} w={w} h={floorY} night={night} /> : null}
      {/* okno */}
      <G>
        <Rect x={w * 0.08} y={h * 0.08} width={w * 0.3} height={h * 0.24} rx={10} fill={night ? '#2B3566' : '#BFE3F7'} stroke={INK} strokeWidth={3.4} />
        <Path d={`M ${w * 0.23} ${h * 0.08} V ${h * 0.32} M ${w * 0.08} ${h * 0.2} H ${w * 0.38}`} stroke={INK} strokeWidth={3.4} />
        <Circle cx={w * 0.31} cy={h * 0.13} r={9} fill="#FCE699" stroke={INK} strokeWidth={2.4} />
      </G>
      {/* półka z książkami */}
      <Rect x={w * 0.56} y={h * 0.16} width={w * 0.36} height={8} rx={3} fill="#C98A4B" stroke={INK} strokeWidth={2.8} />
      {[['#FF402D', 30], ['#4C8FD6', 38], ['#F6C945', 26], ['#5DAA4E', 34], ['#DCCDF2', 30]].map(([c, hh], i) => (
        <Rect key={i} x={w * 0.58 + i * 15} y={h * 0.16 - (hh as number)} width={12} height={hh as number} rx={2} fill={c as string} stroke={INK} strokeWidth={2.2} />
      ))}
      <Path d={`M ${w * 0.86} ${h * 0.16} q -4 -26 8 -30 q 6 14 -8 30`} fill="#5DAA4E" stroke={INK} strokeWidth={2.2} />
      {/* kanapa */}
      <G>
        <Rect x={w * 0.5} y={floorY - h * 0.2} width={w * 0.47} height={h * 0.14} rx={18} fill="#FF8C7A" stroke={INK} strokeWidth={3.4} />
        <Rect x={w * 0.47} y={floorY - h * 0.1} width={w * 0.53} height={h * 0.1} rx={14} fill="#FFA597" stroke={INK} strokeWidth={3.4} />
        <Rect x={w * 0.6} y={floorY - h * 0.17} width={w * 0.13} height={h * 0.08} rx={12} fill="#FCE699" stroke={INK} strokeWidth={2.8} transform={`rotate(-8 ${w * 0.66} ${floorY - h * 0.13})`} />
        <Rect x={w * 0.5} y={floorY - 2} width={10} height={12} fill="#A66F37" stroke={INK} strokeWidth={2.2} />
        <Rect x={w * 0.95} y={floorY - 2} width={10} height={12} fill="#A66F37" stroke={INK} strokeWidth={2.2} />
      </G>
      {/* roślina */}
      <G>
        <Path d={`M ${w * 0.04} ${floorY} l 6 -38 h 36 l 6 38 Z`} fill="#C2563A" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
        {[[-16, -70, -30], [8, -86, 10], [28, -66, 40]].map(([dx, dy, r], i) => (
          <Path key={i} d={`M ${w * 0.04 + 24} ${floorY - 38} q ${dx} ${dy / 2} ${dx * 1.2} ${dy}`} stroke="#3F8A36" strokeWidth={3} fill="none" transform={`rotate(${r / 6} ${w * 0.04 + 24} ${floorY - 38})`} />
        ))}
        {[[-20, -60], [12, -82], [30, -58], [-6, -48]].map(([dx, dy], i) => (
          <Ellipse key={'l' + i} cx={w * 0.04 + 24 + dx} cy={floorY - 38 + dy} rx={12} ry={7} fill="#5DAA4E" stroke={INK} strokeWidth={2.4} transform={`rotate(${dx} ${w * 0.04 + 24 + dx} ${floorY - 38 + dy})`} />
        ))}
      </G>
      {floor ? <FloorSkin id={floor} w={w} y={floorY} h={h - floorY} /> : <Rect x={0} y={floorY} width={w} height={h - floorY} fill="#C98A4B" />}
      {floor ? null : Array.from({ length: 5 }, (_, i) => (
        <Path key={'f' + i} d={`M 0 ${floorY + ((h - floorY) / 5) * (i + 0.6)} H ${w}`} stroke="#B07436" strokeWidth={2} />
      ))}
      <Rect x={0} y={floorY - 6} width={w} height={10} fill="#FFFFFF" stroke={INK} strokeWidth={3.4} />
      {/* dywan */}
      <Ellipse cx={w * 0.45} cy={floorY + (h - floorY) * 0.55} rx={w * 0.38} ry={(h - floorY) * 0.3} fill="#9ED3F2" stroke={INK} strokeWidth={3} />
      <Ellipse cx={w * 0.45} cy={floorY + (h - floorY) * 0.55} rx={w * 0.28} ry={(h - floorY) * 0.2} fill="none" stroke="#FFFFFF" strokeWidth={4} strokeDasharray="10 8" />
    </Svg>
  );
}

// rysunki zależą tylko od prostych propsów — nie przerysowują się przy każdym kroku fizyki pokoju
export const ToyArt = memo(ToyArtDraw);
export const LivingArt = memo(LivingArtDraw);
