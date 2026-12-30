// Ilustracje jedzenia (64×64, kontur jak postacie). Każdy produkt ma własny rysunek złożony z autorskich
// kształtów bazowych (miska, owoc, kość, ryba, plaster…) i indywidualnych kolorów/detali.
import { memo } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { INK } from './palette';

const S = 3;
type Art = (c: string[]) => React.ReactNode;

const bowl = (food: string, top: React.ReactNode, rim = '#FF402D') => (
  <G>
    {top}
    <Path d="M 8 34 L 56 34 Q 54 54 32 55 Q 10 54 8 34 Z" fill={rim} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 14 42 Q 32 48 50 42" stroke="#FFFFFF" strokeWidth={2.4} fill="none" opacity={0.5} strokeLinecap="round" />
    <Ellipse cx={32} cy={34} rx={24} ry={5} fill={food} stroke={INK} strokeWidth={S} />
  </G>
);
const round = ([c, leaf = '#5DAA4E', hl = '#FFFFFF']: string[]) => (
  <G>
    <Path d="M 32 18 C 18 12 8 24 10 38 C 12 52 24 58 32 54 C 40 58 52 52 54 38 C 56 24 46 12 32 18 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 32 18 Q 33 10 37 7" stroke={INK} strokeWidth={S} strokeLinecap="round" fill="none" />
    <Path d="M 36 12 Q 46 6 50 14 Q 42 18 36 12 Z" fill={leaf} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
    <Ellipse cx={20} cy={30} rx={4} ry={6} fill={hl} opacity={0.6} />
  </G>
);
const berries = ([c, hl = '#FFFFFF']: string[]) => (
  <G>
    {[[22, 36], [40, 36], [31, 22], [31, 46]].map(([x, y], i) => (
      <G key={i}>
        <Circle cx={x} cy={y} r={10} fill={c} stroke={INK} strokeWidth={S} />
        <Path d={`M ${x - 3} ${y - 6} l 3 3 l 3 -3`} stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" />
        <Circle cx={x - 4} cy={y - 1} r={2} fill={hl} opacity={0.7} />
      </G>
    ))}
  </G>
);
const longVeg = ([c, top = '#5DAA4E', line = '#00000033']: string[]) => (
  <G transform="rotate(-35 32 32)">
    <Path d="M 22 14 Q 32 10 42 14 L 34 58 Q 32 61 30 58 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 26 24 h 6 M 30 34 h 7 M 28 44 h 5" stroke={line} strokeWidth={2.4} strokeLinecap="round" />
    <Path d="M 28 13 Q 24 2 30 4 Q 32 8 32 12 Q 34 2 40 4 Q 38 10 36 13 Z" fill={top} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
  </G>
);
const pod = ([c, seed = '#9BD26B']: string[]) => (
  <G transform="rotate(-20 32 32)">
    <Path d="M 6 34 Q 32 14 58 30 Q 34 48 6 34 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    {[18, 28, 38, 48].map((x) => <Circle key={x} cx={x} cy={31} r={4.2} fill={seed} stroke={INK} strokeWidth={2} />)}
  </G>
);
const slice = ([rind, flesh, seed = INK]: string[]) => (
  <G>
    <Path d="M 6 26 Q 32 64 58 26 Z" fill={rind} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 11 28 Q 32 58 53 28 Z" fill={flesh} />
    {[[24, 34], [32, 40], [40, 34], [32, 31]].map(([x, y], i) => <Ellipse key={i} cx={x} cy={y} rx={1.6} ry={2.6} fill={seed} />)}
  </G>
);
const bone = ([c]: string[]) => (
  <G transform="rotate(-25 32 32)">
    <Path d="M 16 26 C 8 18 4 30 10 32 C 4 34 8 46 16 38 L 48 38 C 56 46 60 34 54 32 C 60 30 56 18 48 26 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 20 30 h 22" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" opacity={0.6} />
  </G>
);
const stick = ([c, band = '#5DAA4E']: string[]) => (
  <G transform="rotate(-35 32 32)">
    <Rect x={10} y={26} width={44} height={12} rx={6} fill={c} stroke={INK} strokeWidth={S} />
    {[18, 28, 38, 48].map((x) => <Path key={x} d={`M ${x} 27 v 10`} stroke={band} strokeWidth={3} />)}
  </G>
);
const fish = ([c, belly = '#FFFFFF', fin]: string[]) => (
  <G>
    <Path d="M 6 32 Q 22 14 42 26 L 58 16 L 54 32 L 58 48 L 42 38 Q 22 50 6 32 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 12 34 Q 26 44 40 36" stroke={belly} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.7} />
    <Circle cx={17} cy={29} r={2.6} fill={INK} />
    <Path d="M 28 24 Q 32 30 28 36" stroke={fin ?? INK} strokeWidth={2.2} fill="none" />
  </G>
);
const fillet = ([c, line = '#FFFFFF']: string[]) => (
  <G>
    <Path d="M 8 36 Q 10 18 32 18 Q 56 18 56 34 Q 50 48 30 48 Q 10 48 8 36 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    {[20, 28, 36, 44].map((x) => <Path key={x} d={`M ${x} 22 q 4 12 0 22`} stroke={line} strokeWidth={2.4} fill="none" opacity={0.75} />)}
  </G>
);
const steak = ([c, fat = '#FFF3E6']: string[]) => (
  <G>
    <Path d="M 10 30 C 8 16 30 10 44 16 C 58 22 58 40 46 48 C 34 56 12 48 10 30 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 16 30 C 18 22 34 18 42 22" stroke={fat} strokeWidth={3.4} fill="none" strokeLinecap="round" />
    <Circle cx={36} cy={36} r={5} fill={fat} stroke={INK} strokeWidth={2} />
  </G>
);
const drum = ([c, b = '#FFF3E6']: string[]) => (
  <G transform="rotate(30 32 32)">
    <Path d="M 18 14 C 6 18 6 38 20 42 C 28 44 34 38 34 30 C 36 18 28 10 18 14 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Rect x={30} y={30} width={18} height={7} rx={3} fill={b} stroke={INK} strokeWidth={S} transform="rotate(40 30 30)" />
    <Circle cx={42} cy={50} r={4} fill={b} stroke={INK} strokeWidth={2.4} />
    <Circle cx={48} cy={46} r={4} fill={b} stroke={INK} strokeWidth={2.4} />
  </G>
);
const cube = ([c, h = '#00000022']: string[]) => (
  <G>
    <Path d="M 14 26 L 32 16 L 52 26 L 52 46 L 32 56 L 14 46 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 14 26 L 32 36 L 52 26 M 32 36 L 32 56" stroke={INK} strokeWidth={2.4} fill="none" strokeLinejoin="round" />
    <Circle cx={24} cy={42} r={3} fill={h} />
    <Circle cx={42} cy={44} r={2.4} fill={h} />
  </G>
);
const egg = ([c]: string[]) => (
  <G>
    <Path d="M 32 8 C 46 8 52 30 50 40 C 48 52 40 58 32 58 C 24 58 16 52 14 40 C 12 30 18 8 32 8 Z" fill={c} stroke={INK} strokeWidth={S} />
    <Ellipse cx={24} cy={26} rx={4} ry={7} fill="#FFFFFF" opacity={0.8} />
  </G>
);
const cookie = ([c, chip = '#6B3A22']: string[]) => (
  <G>
    <Circle cx={32} cy={33} r={20} fill={c} stroke={INK} strokeWidth={S} />
    {[[24, 26], [38, 28], [30, 40], [42, 40], [22, 38]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={2.8} fill={chip} />)}
  </G>
);
const jar = ([c, lid = '#FF402D', label = '#FFFFFF']: string[]) => (
  <G>
    <Rect x={16} y={20} width={32} height={36} rx={8} fill={c} stroke={INK} strokeWidth={S} />
    <Rect x={14} y={12} width={36} height={10} rx={4} fill={lid} stroke={INK} strokeWidth={S} />
    <Rect x={20} y={32} width={24} height={12} rx={3} fill={label} stroke={INK} strokeWidth={2} />
  </G>
);
const can = ([c, label]: string[]) => (
  <G>
    <Rect x={14} y={22} width={36} height={30} rx={4} fill={label} stroke={INK} strokeWidth={S} />
    <Ellipse cx={32} cy={22} rx={18} ry={5} fill="#D9D9D9" stroke={INK} strokeWidth={S} />
    <Path d="M 22 36 Q 32 30 42 36 Q 32 42 22 36 Z" fill={c} stroke={INK} strokeWidth={2} />
  </G>
);
const shrimp = ([c]: string[]) => (
  <G>
    <Path d="M 14 22 C 30 6 56 18 50 38 C 46 50 30 54 24 46 L 30 40 C 36 44 44 40 42 32 C 40 24 26 22 20 30 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 34 16 q 4 6 0 12 M 44 22 q 2 6 -2 10" stroke="#FFFFFF" strokeWidth={2.4} fill="none" opacity={0.7} />
    <Path d="M 24 46 L 14 54 L 20 44 Z" fill={c} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
  </G>
);
const flakes = ([c]: string[]) => (
  <G>
    {[[20, 24, -20], [38, 22, 15], [28, 38, 5], [44, 40, -10], [16, 42, 25]].map(([x, y, r], i) => (
      <Path key={i} d={`M ${x - 8} ${y} L ${x} ${y - 6} L ${x + 8} ${y + 1} L ${x} ${y + 6} Z`} fill={c} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" transform={`rotate(${r} ${x} ${y})`} />
    ))}
  </G>
);
const cake = ([c, cream = '#FFFFFF', top = '#FF402D']: string[]) => (
  <G>
    <Rect x={12} y={30} width={40} height={22} rx={5} fill={c} stroke={INK} strokeWidth={S} />
    <Path d="M 12 34 Q 18 40 22 34 Q 28 40 32 34 Q 38 40 42 34 Q 48 40 52 34 L 52 30 L 12 30 Z" fill={cream} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
    <Circle cx={32} cy={24} r={6} fill={top} stroke={INK} strokeWidth={S} />
  </G>
);
const roll = ([c, inner = '#FF9F68']: string[]) => (
  <G>
    {[18, 46].map((x) => (
      <G key={x}>
        <Circle cx={x} cy={34} r={13} fill="#2C3A2E" stroke={INK} strokeWidth={S} />
        <Circle cx={x} cy={34} r={9} fill={c} />
        <Circle cx={x} cy={34} r={4} fill={inner} />
      </G>
    ))}
  </G>
);
const water = ([c]: string[]) => bowl(c, <Path d="M 30 14 Q 24 24 30 28 Q 36 24 30 14 Z" fill="#9ED3F2" stroke={INK} strokeWidth={2.4} />, '#4C8FD6');
const kibble = ([c]: string[]) =>
  bowl(c, <G>{[[22, 30], [30, 28], [38, 30], [26, 26], [36, 26]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={4} fill={c} stroke={INK} strokeWidth={2} />)}</G>);
const mash = ([c, top]: string[]) => bowl(c, <Path d="M 14 33 Q 22 18 32 24 Q 40 16 50 33 Z" fill={top ?? c} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />, '#4C8FD6');
const pumpkin = ([c]: string[]) => (
  <G>
    <Path d="M 32 18 C 14 14 6 30 10 42 C 14 54 26 54 32 50 C 38 54 50 54 54 42 C 58 30 50 14 32 18 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 24 20 Q 18 36 24 52 M 40 20 Q 46 36 40 52" stroke={INK} strokeWidth={2.4} fill="none" />
    <Rect x={29} y={8} width={6} height={12} rx={2} fill="#5DAA4E" stroke={INK} strokeWidth={2.4} />
  </G>
);
const broccoli = ([c]: string[]) => (
  <G>
    <Path d="M 28 36 L 26 56 L 38 56 L 36 36 Z" fill="#9BD26B" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    {[[22, 28], [32, 20], [42, 28], [32, 34]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={10} fill={c} stroke={INK} strokeWidth={S} />)}
  </G>
);
const banana = ([c]: string[]) => (
  <G>
    <Path d="M 10 22 Q 16 54 52 46 Q 56 44 54 40 Q 26 44 18 18 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 10 22 l -2 -6 l 6 2 Z" fill="#6B3A22" stroke={INK} strokeWidth={2} />
  </G>
);
const pear = ([c]: string[]) => (
  <G>
    <Path d="M 32 10 C 26 10 26 22 22 28 C 12 38 16 56 32 56 C 48 56 52 38 42 28 C 38 22 38 10 32 10 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 32 10 l 2 -6" stroke={INK} strokeWidth={S} strokeLinecap="round" />
    <Ellipse cx={24} cy={38} rx={3} ry={6} fill="#FFFFFF" opacity={0.6} />
  </G>
);
const rice = ([c]: string[]) => bowl(c, <Path d="M 12 33 Q 20 20 32 22 Q 44 20 52 33 Z" fill="#FFFFFF" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />, '#DCCDF2');
const stew = ([c, a, b2]: string[]) =>
  bowl(c, <G><Circle cx={24} cy={30} r={5} fill={a} stroke={INK} strokeWidth={2} /><Circle cx={38} cy={30} r={4} fill={b2} stroke={INK} strokeWidth={2} /><Path d="M 26 18 q -3 -5 0 -8 M 36 18 q -3 -5 0 -8" stroke={INK} strokeWidth={2} fill="none" opacity={0.5} /></G>, '#FCE699');
const omelette = ([c]: string[]) => (
  <G>
    <Ellipse cx={32} cy={40} rx={26} ry={12} fill="#FFFFFF" stroke={INK} strokeWidth={S} />
    <Path d="M 12 38 Q 32 18 52 38 Q 32 48 12 38 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
    <Path d="M 24 34 h 4 M 36 32 h 4" stroke="#5DAA4E" strokeWidth={3} strokeLinecap="round" />
  </G>
);
const meatballs = ([c]: string[]) => (
  <G>
    <Ellipse cx={32} cy={44} rx={26} ry={10} fill="#FFFFFF" stroke={INK} strokeWidth={S} />
    {[[22, 38], [40, 38], [31, 30]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={9} fill={c} stroke={INK} strokeWidth={S} />)}
  </G>
);

const ART: Record<string, [Art, string[]]> = {
  kibble: [kibble, ['#C98A4B']], wet_food: [can, ['#A55A3C', '#FCE699']], water: [water, ['#9ED3F2']],
  chicken: [drum, ['#E9A15B']], turkey: [drum, ['#C9783F']], beef: [steak, ['#C2413A']], lamb: [steak, ['#D9706A', '#FFFFFF']],
  duck: [drum, ['#B5532B']], liver: [steak, ['#7A2630', '#A84452']], meatball: [meatballs, ['#9A5A36']], jerky: [stick, ['#8A4A2A', '#5B2E1A']],
  salmon: [fillet, ['#FF9F68']], tuna: [fillet, ['#D9535F', '#F2A0A6']], sardine: [fish, ['#A6B4C2', '#FFFFFF']], cod: [fish, ['#D9D3C2', '#FFFFFF']],
  shrimp: [shrimp, ['#FF8C66']], fish_flakes: [flakes, ['#F6C945']],
  bone_biscuit: [bone, ['#E8C48C']], dental_stick: [stick, ['#9ED38A', '#5DAA4E']], chew_bone: [bone, ['#FFF3E6']],
  cat_treat: [fish, ['#E8A65A', '#FBE3BD', '#C9853D']], catnip_cookie: [cookie, ['#E8C48C', '#5DAA4E']], peanut_butter: [jar, ['#C98A4B', '#FF402D']],
  cheese_cube: [cube, ['#F6C945']], yogurt: [jar, ['#FFFFFF', '#4C8FD6', '#FFD3D1']], cottage_cheese: [jar, ['#FFF7E8', '#5DAA4E', '#FFFFFF']],
  apple: [round, ['#FF402D']], blueberries: [berries, ['#4C6FD6']], banana: [banana, ['#F6D945']], watermelon: [slice, ['#5DAA4E', '#FF6F6F']],
  strawberry: [round, ['#FF4F58', '#5DAA4E', '#FFE2E2']], pear: [pear, ['#BFD94C']], melon: [slice, ['#C9D96B', '#FFC27A', '#E8A65A']], mango: [round, ['#FFB13D', '#5DAA4E']],
  carrot: [longVeg, ['#FF8A2B']], pumpkin: [pumpkin, ['#FF9A3C']], cucumber: [longVeg, ['#5DAA4E', '#3F8A36', '#FFFFFF66']],
  green_beans: [pod, ['#5DAA4E', '#9BD26B']], peas: [pod, ['#7CC46A', '#C6EFA0']], sweet_potato: [longVeg, ['#C2563A', '#7A3A2A', '#FFFFFF44']],
  broccoli: [broccoli, ['#3F8A36']], zucchini: [longVeg, ['#3F7A36', '#5DAA4E', '#FFFFFF55']],
  rice: [rice, ['#FFFFFF']], oatmeal: [mash, ['#E8D3A8', '#F3E2C2']], egg: [egg, ['#FFF7E8']],
  chicken_rice: [stew, ['#FFFFFF', '#E9A15B', '#5DAA4E']], fish_stew: [stew, ['#FBE3BD', '#FF9F68', '#FF8A2B']],
  puppy_cake: [cake, ['#E8A65A', '#FFFFFF', '#FF402D']], omelette: [omelette, ['#F6D945']], salmon_roll: [roll, ['#FFFFFF', '#FF9F68']],
  veggie_bowl: [stew, ['#FCE699', '#7CC46A', '#FF8A2B']], turkey_pumpkin: [stew, ['#FFC27A', '#C9783F', '#FF9A3C']],
  tuna_pate: [can, ['#D9535F', '#DCCDF2']], beef_stew: [stew, ['#C9853D', '#C2413A', '#FF8A2B']],
};

function FoodArtImpl({ id, size = 56 }: { id: string; size?: number }) {
  const a = ART[id];
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {a ? a[0](a[1]) : <Circle cx={32} cy={32} r={18} fill="#DDD" stroke={INK} strokeWidth={S} />}
    </Svg>
  );
}
export const FoodArt = memo(FoodArtImpl);
export const hasArt = (id: string) => id in ART;
