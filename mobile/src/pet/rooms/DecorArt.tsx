// Wystrój pokoi: tapety, podłogi, meble i dekoracje, łóżka, zabawki ze sklepu. Ta sama kreska co postacie
// (płaskie kolory, jeden kontur). Id = backend/app/petgame/shop.py.
import { memo } from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';

import { INK } from '../palette';

const S = 3.4;
const W = '#FFFFFF';

// ------------------------------------------------------------------ tapety (obszar ściany 0..w × 0..h)
function WallpaperDraw({ id, w, h, night }: { id: string; w: number; h: number; night?: boolean }) {
  const dim = night ? 0.12 : 0;
  const cols = Math.ceil(w / 40) + 1;
  const rows = Math.ceil(h / 40) + 1;
  const grid = (fn: (x: number, y: number, i: number, j: number) => React.ReactNode) =>
    Array.from({ length: cols }, (_, i) => Array.from({ length: rows }, (_, j) => fn(i * 40, j * 40, i, j)));
  const body = (() => {
    switch (id) {
      case 'wp_stripes':
        return <G><Rect width={w} height={h} fill="#FFF1E6" />{Array.from({ length: cols * 2 }, (_, i) => <Rect key={i} x={i * 30} y={0} width={14} height={h} fill="#FFD6C2" />)}</G>;
      case 'wp_dots':
        return <G><Rect width={w} height={h} fill="#EAF4FF" />{grid((x, y, i, j) => <Circle key={`${i}-${j}`} cx={x + (j % 2) * 20} cy={y + 14} r={5} fill="#B9D7F5" />)}</G>;
      case 'wp_hearts':
        return <G><Rect width={w} height={h} fill="#FFEFF3" />{grid((x, y, i, j) => <Path key={`${i}-${j}`} d={`M ${x + (j % 2) * 20 + 10} ${y + 22} c -10 -6 -8 -14 0 -10 c 8 -4 10 4 0 10 Z`} fill="#FFB3C6" />)}</G>;
      case 'wp_stars':
        return <G><Rect width={w} height={h} fill="#2E3A6B" />{grid((x, y, i, j) => <Path key={`${i}-${j}`} d={`M ${x + (j % 2) * 20 + 10} ${y + 6} l 3 7 l 7 1 l -5 5 l 1 7 l -6 -3 l -6 3 l 1 -7 l -5 -5 l 7 -1 Z`} fill="#F6D86B" />)}</G>;
      case 'wp_leaves':
        return <G><Rect width={w} height={h} fill="#EEF7E8" />{grid((x, y, i, j) => <Path key={`${i}-${j}`} d={`M ${x + (j % 2) * 20 + 6} ${y + 26} q 4 -18 18 -20 q -2 16 -18 20 Z M ${x + (j % 2) * 20 + 6} ${y + 26} l 12 -12`} fill="#A8D69A" stroke="#7FB46F" strokeWidth={1.6} />)}</G>;
      case 'wp_checks':
        return <G><Rect width={w} height={h} fill="#FFF6DC" />{grid((x, y, i, j) => ((i + j) % 2 ? <Rect key={`${i}-${j}`} x={x} y={y} width={40} height={40} fill="#FCE3A6" /> : null))}</G>;
      case 'wp_waves':
        return <G><Rect width={w} height={h} fill="#E4F6F4" />{Array.from({ length: rows * 2 }, (_, j) => <Path key={j} d={`M 0 ${j * 22 + 10} ${Array.from({ length: cols * 2 }, (_, i) => `q 10 -8 20 0 q 10 8 20 0`).join(' ')}`.replace(/^M 0 (\S+) /, (_m, y) => `M ${(j % 2) * -20} ${y} `)} stroke="#9AD9D0" strokeWidth={4} fill="none" />)}</G>;
      case 'wp_bricks':
        return <G><Rect width={w} height={h} fill="#E9A88A" />{Array.from({ length: Math.ceil(h / 22) + 1 }, (_, j) => <G key={j}><Path d={`M 0 ${j * 22} H ${w}`} stroke="#F6E3D6" strokeWidth={3} />{Array.from({ length: cols * 2 }, (_, i) => <Path key={i} d={`M ${i * 44 + (j % 2) * 22} ${j * 22} v 22`} stroke="#F6E3D6" strokeWidth={3} />)}</G>)}</G>;
      case 'wp_clouds':
        return <G><Rect width={w} height={h} fill="#CFE9FA" />{grid((x, y, i, j) => ((i + j) % 2 ? <Path key={`${i}-${j}`} d={`M ${x} ${y + 30} q 0 -12 12 -10 q 4 -10 14 -4 q 10 -2 10 8 q 6 4 0 6 Z`} fill={W} /> : null))}</G>;
      case 'wp_galaxy':
        return (
          <G>
            <Rect width={w} height={h} fill="#2A1F55" />
            <Ellipse cx={w * 0.3} cy={h * 0.4} rx={w * 0.4} ry={h * 0.18} fill="#4A3A8C" transform={`rotate(-14 ${w * 0.3} ${h * 0.4})`} />
            <Ellipse cx={w * 0.75} cy={h * 0.25} rx={w * 0.2} ry={h * 0.1} fill="#6A3E8C" />
            {grid((x, y, i, j) => <Circle key={`${i}-${j}`} cx={x + ((i * 17 + j * 11) % 30)} cy={y + ((i * 7 + j * 13) % 30)} r={(i + j) % 3 ? 1.6 : 2.8} fill={W} />)}
            <Circle cx={w * 0.82} cy={h * 0.62} r={16} fill="#F28C28" stroke={INK} strokeWidth={2.4} />
            <Ellipse cx={w * 0.82} cy={h * 0.62} rx={26} ry={6} fill="none" stroke="#F6D86B" strokeWidth={3} />
          </G>
        );
      default:
        return null;
    }
  })();
  return (
    <G>
      {body}
      {dim ? <Rect width={w} height={h} fill="#1D1B3A" opacity={dim} /> : null}
    </G>
  );
}

// ------------------------------------------------------------------ podłogi (obszar y..y+h)
function FloorSkinDraw({ id, w, y, h }: { id: string; w: number; y: number; h: number }) {
  const tile = (size: number, a: string, b: string) =>
    Array.from({ length: Math.ceil(w / size) + 1 }, (_, i) =>
      Array.from({ length: Math.ceil(h / size) + 1 }, (_, j) => <Rect key={`${i}-${j}`} x={i * size} y={y + j * size} width={size} height={size} fill={(i + j) % 2 ? a : b} />));
  const planks = (base: string, line: string, n = 5) => (
    <G>
      <Rect x={0} y={y} width={w} height={h} fill={base} />
      {Array.from({ length: n }, (_, j) => (
        <G key={j}>
          <Path d={`M 0 ${y + (h / n) * (j + 1)} H ${w}`} stroke={line} strokeWidth={2} />
          {Array.from({ length: 4 }, (_, i) => <Path key={i} d={`M ${(w / 4) * i + ((j % 2) * w) / 8} ${y + (h / n) * j} v ${h / n}`} stroke={line} strokeWidth={2} />)}
        </G>
      ))}
    </G>
  );
  const body = (() => {
    switch (id) {
      case 'fl_oak':
        return planks('#E2B77E', '#C9975A');
      case 'fl_walnut':
        return planks('#8E5A36', '#6E4224');
      case 'fl_tiles_bw':
        return <G>{tile(32, '#2B2B33', '#F4F1EA')}</G>;
      case 'fl_tiles_mint':
        return <G>{tile(28, '#BFE8DA', '#EAF8F2')}</G>;
      case 'fl_carpet_pink':
        return <G><Rect x={0} y={y} width={w} height={h} fill="#F7B7C5" />{Array.from({ length: 40 }, (_, i) => <Path key={i} d={`M ${(i * 37) % w} ${y + ((i * 23) % h)} l 2 -5`} stroke="#E895A8" strokeWidth={2} strokeLinecap="round" />)}</G>;
      case 'fl_carpet_blue':
        return <G><Rect x={0} y={y} width={w} height={h} fill="#9FC3EA" />{Array.from({ length: 40 }, (_, i) => <Path key={i} d={`M ${(i * 41) % w} ${y + ((i * 19) % h)} l 2 -5`} stroke="#7FA6D3" strokeWidth={2} strokeLinecap="round" />)}</G>;
      case 'fl_herringbone':
        return (
          <G>
            <Rect x={0} y={y} width={w} height={h} fill="#D9A866" />
            {Array.from({ length: Math.ceil(w / 24) + 2 }, (_, i) => Array.from({ length: Math.ceil(h / 24) + 1 }, (_, j) => (
              <Path key={`${i}-${j}`} d={`M ${i * 24} ${y + j * 24} l 12 12 l 12 -12`} stroke="#B98546" strokeWidth={2} fill="none" />
            )))}
          </G>
        );
      case 'fl_stone':
        return (
          <G>
            <Rect x={0} y={y} width={w} height={h} fill="#C9C4BA" />
            {Array.from({ length: Math.ceil(w / 46) + 1 }, (_, i) => Array.from({ length: Math.ceil(h / 30) + 1 }, (_, j) => (
              <Rect key={`${i}-${j}`} x={i * 46 + (j % 2) * 23 + 3} y={y + j * 30 + 3} width={40} height={24} rx={8} fill="#D9D4CA" stroke="#B3ADA2" strokeWidth={2} />
            )))}
          </G>
        );
      case 'fl_grass':
        return <G><Rect x={0} y={y} width={w} height={h} fill="#8CCB6E" />{Array.from({ length: 60 }, (_, i) => <Path key={i} d={`M ${(i * 29) % w} ${y + 8 + ((i * 17) % (h - 8))} l -3 -8 m 3 8 l 2 -9 m -2 9 l 5 -6`} stroke="#5FA24A" strokeWidth={2} strokeLinecap="round" fill="none" />)}</G>;
      case 'fl_marble':
        return (
          <G>
            <Rect x={0} y={y} width={w} height={h} fill="#F4F1EC" />
            {Array.from({ length: 6 }, (_, i) => <Path key={i} d={`M ${i * w / 5 - 20} ${y} q 30 ${h * 0.3} 10 ${h * 0.6} t 20 ${h * 0.4}`} stroke="#D8D1C4" strokeWidth={2} fill="none" />)}
            {Array.from({ length: Math.ceil(w / 60) + 1 }, (_, i) => <Path key={'g' + i} d={`M ${i * 60} ${y} v ${h}`} stroke="#E0C98A" strokeWidth={1.6} />)}
          </G>
        );
      default:
        return null;
    }
  })();
  return <G>{body}</G>;
}

// ------------------------------------------------------------------ meble i dekoracje (viewBox 100×100)
// place: floor = stoi na podłodze (kotwica: środek dołu), wall = wisi (kotwica: środek). sz = wysokość jako ułamek sceny.
export const ITEM_META: Record<string, { place: 'floor' | 'wall'; sz: number }> = {};
const reg = (place: 'floor' | 'wall', sz: number, ids: string[]) => ids.forEach((id) => (ITEM_META[id] = { place, sz }));
reg('floor', 0.26, ['f_armchair', 'f_armchair_blue', 'f_rocking', 'f_dresser', 'f_bench']);
reg('floor', 0.4, ['f_bookshelf', 'f_lamp_arc', 'f_cat_tree', 'f_ladder_shelf', 'lamp_butter', 'f_piano', 'f_fireplace']);
reg('floor', 0.3, ['plant_monstera', 'f_dog_house', 'f_aquarium', 'f_plant_hanging', 'f_scratch_post', 'f_globe']);
reg('floor', 0.17, ['f_side_table', 'f_cactus', 'f_pouf', 'f_pouf_pink', 'f_beanbag', 'f_beanbag_green', 'f_coffee_table', 'f_toy_box', 'f_chair', 'f_chair_red', 'f_nightstand', 'f_basket', 'd_vase', 'd_candles', 'd_balloons']);
reg('floor', 0.07, ['rug_lavender', 'd_rug_round', 'd_rug_stripe']);
reg('wall', 0.14, ['frame_heart', 'd_frame_cat', 'd_frame_dog', 'd_poster_eye', 'd_clock', 'd_mirror', 'd_shelf_wall', 'd_moon', 'd_rainbow', 'd_plate_wall']);
reg('wall', 0.1, ['d_garland', 'd_lights', 'd_lights_gold', 'd_pennants']);

const leg = (x: number, y: number, h = 12) => <Rect x={x} y={y} width={6} height={h} fill="#A66F37" stroke={INK} strokeWidth={2.4} />;
const pot = (c = '#C2563A') => <Path d="M 34 100 L 30 74 L 70 74 L 66 100 Z" fill={c} stroke={INK} strokeWidth={S} strokeLinejoin="round" />;

function itemBody(id: string) {
  switch (id) {
    case 'f_armchair':
    case 'f_armchair_blue': {
      const c = id === 'f_armchair' ? '#E8893A' : '#4C8FD6';
      return (
        <G>
          <Rect x={18} y={30} width={64} height={44} rx={14} fill={c} stroke={INK} strokeWidth={S} />
          <Rect x={8} y={48} width={20} height={38} rx={9} fill={c} stroke={INK} strokeWidth={S} />
          <Rect x={72} y={48} width={20} height={38} rx={9} fill={c} stroke={INK} strokeWidth={S} />
          <Rect x={24} y={62} width={52} height={22} rx={8} fill={W} opacity={0.35} stroke={INK} strokeWidth={2.4} />
          {leg(14, 86)}{leg(80, 86)}
        </G>
      );
    }
    case 'f_rocking':
      return (
        <G>
          <Path d="M 26 18 L 30 70 L 72 70 L 74 18 Z" fill="#B87A4B" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          {[36, 48, 60].map((x) => <Line key={x} x1={x} y1={22} x2={x + 1} y2={66} stroke={INK} strokeWidth={2.4} />)}
          <Rect x={22} y={62} width={58} height={12} rx={5} fill="#FFB3C1" stroke={INK} strokeWidth={S} />
          <Path d="M 28 74 L 30 92 M 72 74 L 70 92" stroke={INK} strokeWidth={S} />
          <Path d="M 10 90 Q 50 104 90 90" stroke="#8E5A36" strokeWidth={7} fill="none" strokeLinecap="round" />
          <Path d="M 10 90 Q 50 104 90 90" stroke={INK} strokeWidth={1.6} fill="none" />
        </G>
      );
    case 'f_dresser':
    case 'f_nightstand': {
      const tall = id === 'f_dresser';
      return (
        <G>
          <Rect x={tall ? 8 : 22} y={tall ? 22 : 34} width={tall ? 84 : 56} height={tall ? 66 : 54} rx={6} fill="#F2DFB3" stroke={INK} strokeWidth={S} />
          {(tall ? [26, 46, 66] : [40, 62]).map((y) => (
            <G key={y}>
              <Rect x={tall ? 14 : 28} y={y} width={tall ? 72 : 44} height={16} rx={3} fill="#E8CB8E" stroke={INK} strokeWidth={2} />
              <Circle cx={50} cy={y + 8} r={2.6} fill="#8E5A36" />
            </G>
          ))}
          {leg(tall ? 12 : 26, 88)}{leg(tall ? 82 : 68, 88)}
        </G>
      );
    }
    case 'f_bench':
      return (
        <G>
          <Rect x={4} y={56} width={92} height={14} rx={5} fill="#B87A4B" stroke={INK} strokeWidth={S} />
          <Rect x={8} y={30} width={84} height={10} rx={4} fill="#B87A4B" stroke={INK} strokeWidth={S} />
          <Path d="M 14 40 V 56 M 86 40 V 56" stroke={INK} strokeWidth={S} />
          {leg(10, 70, 28)}{leg(84, 70, 28)}
        </G>
      );
    case 'f_bookshelf':
    case 'f_ladder_shelf': {
      const ladder = id === 'f_ladder_shelf';
      return (
        <G>
          {ladder ? <Path d="M 22 100 L 40 4 M 78 100 L 60 4" stroke="#A66F37" strokeWidth={7} strokeLinecap="round" /> : <Rect x={14} y={4} width={72} height={96} rx={5} fill="#C98A4B" stroke={INK} strokeWidth={S} />}
          {[26, 52, 78].map((y, k) => (
            <G key={y}>
              <Rect x={ladder ? 22 + (4 - k) * 2 : 18} y={y} width={ladder ? 56 - (4 - k) * 4 : 64} height={5} fill="#A66F37" stroke={INK} strokeWidth={2} />
              {Array.from({ length: 5 }, (_, i) => (
                <Rect key={i} x={(ladder ? 32 : 22) + i * 9} y={y - 18 + (i % 2) * 4} width={7} height={18 - (i % 2) * 4} fill={['#E0463A', '#4C8FD6', '#F6C945', '#5DAA4E', '#C77DFF'][(i + k) % 5]} stroke={INK} strokeWidth={1.6} />
              ))}
            </G>
          ))}
        </G>
      );
    }
    case 'lamp_butter':
    case 'f_lamp_arc':
      return id === 'lamp_butter' ? (
        <G>
          <Path d="M 30 32 L 38 6 L 62 6 L 70 32 Z" fill="#FCE699" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          <Line x1={50} y1={32} x2={50} y2={94} stroke={INK} strokeWidth={4} />
          <Ellipse cx={50} cy={96} rx={18} ry={4} fill="#5A5F6A" stroke={INK} strokeWidth={2.4} />
        </G>
      ) : (
        <G>
          <Path d="M 22 96 V 30 Q 22 8 52 8 Q 72 8 76 22" stroke="#5A5F6A" strokeWidth={5} fill="none" strokeLinecap="round" />
          <Path d="M 64 22 Q 76 12 88 22 L 92 34 L 60 34 Z" fill="#F6C945" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          <Ellipse cx={22} cy={97} rx={16} ry={4} fill="#5A5F6A" stroke={INK} strokeWidth={2.4} />
        </G>
      );
    case 'plant_monstera':
    case 'f_plant_hanging':
      return id === 'plant_monstera' ? (
        <G>
          {[[-30, 30], [0, 22], [26, 34], [-14, 48], [16, 50]].map(([dx, dy], i) => (
            <G key={i}>
              <Path d={`M 50 76 Q ${50 + dx * 0.4} ${dy + 20} ${50 + dx} ${dy}`} stroke="#3F8A36" strokeWidth={3} fill="none" />
              <Path d={`M ${50 + dx} ${dy} c -16 -4 -22 12 -12 20 c 6 4 18 2 22 -6 c 4 -8 -2 -12 -10 -14 Z`} fill="#5DAA4E" stroke={INK} strokeWidth={2.4} />
              <Path d={`M ${50 + dx - 6} ${dy + 6} l 6 4`} stroke="#3F8A36" strokeWidth={2} />
            </G>
          ))}
          {pot()}
        </G>
      ) : (
        <G>
          <Line x1={50} y1={0} x2={50} y2={30} stroke={INK} strokeWidth={2} />
          <Path d="M 30 30 L 70 30 L 64 50 L 36 50 Z" fill="#F4ECDC" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          {[-16, -6, 6, 16].map((dx, i) => <Path key={i} d={`M ${50 + dx} 48 q ${dx} 20 ${dx * 0.6} ${30 + i * 4}`} stroke="#5DAA4E" strokeWidth={4} fill="none" strokeLinecap="round" />)}
          {[-14, 10, -4, 18].map((dx, i) => <Ellipse key={'l' + i} cx={50 + dx * 1.4} cy={62 + i * 7} rx={5} ry={3} fill="#7FC36B" stroke={INK} strokeWidth={1.4} />)}
        </G>
      );
    case 'f_cactus':
      return (
        <G>
          <Path d="M 42 74 V 30 Q 42 18 50 18 Q 58 18 58 30 V 74 Z" fill="#7FC36B" stroke={INK} strokeWidth={S} />
          <Path d="M 42 52 H 32 Q 26 52 26 44 V 36 Q 26 32 30 32 Q 34 32 34 36 V 44 H 42 M 58 46 H 66 Q 72 46 72 38 V 32" fill="none" stroke={INK} strokeWidth={S} />
          <Path d="M 66 46 Q 72 46 72 38 V 32 Q 72 28 68 28 Q 64 28 64 32 V 40 H 58" fill="#7FC36B" />
          <Circle cx={50} cy={16} r={5} fill="#FF8CB0" stroke={INK} strokeWidth={2} />
          {pot('#F28C28')}
        </G>
      );
    case 'f_cat_tree':
      return (
        <G>
          <Rect x={44} y={16} width={12} height={80} fill="#E8D3A2" stroke={INK} strokeWidth={S} />
          {[24, 44, 64, 84].map((y) => <Path key={y} d={`M 44 ${y} h 12`} stroke="#CDB37E" strokeWidth={3} />)}
          <Ellipse cx={50} cy={14} rx={30} ry={8} fill="#B87A4B" stroke={INK} strokeWidth={S} />
          <Rect x={10} y={48} width={36} height={10} rx={4} fill="#B87A4B" stroke={INK} strokeWidth={S} />
          <Rect x={56} y={64} width={36} height={10} rx={4} fill="#B87A4B" stroke={INK} strokeWidth={S} />
          <Rect x={14} y={92} width={72} height={8} rx={3} fill="#B87A4B" stroke={INK} strokeWidth={S} />
          <Line x1={22} y1={58} x2={22} y2={74} stroke={INK} strokeWidth={1.6} />
          <Circle cx={22} cy={77} r={4} fill="#E0463A" stroke={INK} strokeWidth={1.6} />
        </G>
      );
    case 'f_scratch_post':
      return (
        <G>
          <Rect x={40} y={12} width={20} height={80} fill="#E8D3A2" stroke={INK} strokeWidth={S} />
          {Array.from({ length: 9 }, (_, i) => <Path key={i} d={`M 40 ${18 + i * 8} l 20 4`} stroke="#CDB37E" strokeWidth={2.4} />)}
          <Rect x={30} y={6} width={40} height={8} rx={3} fill="#C77DFF" stroke={INK} strokeWidth={S} />
          <Rect x={18} y={90} width={64} height={10} rx={4} fill="#C77DFF" stroke={INK} strokeWidth={S} />
        </G>
      );
    case 'f_dog_house':
      return (
        <G>
          <Rect x={16} y={42} width={68} height={56} fill="#E0463A" stroke={INK} strokeWidth={S} />
          <Path d="M 8 46 L 50 10 L 92 46 Z" fill="#8E5A36" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          <Path d="M 36 98 V 70 Q 36 56 50 56 Q 64 56 64 70 V 98 Z" fill="#5A3A24" stroke={INK} strokeWidth={S} />
          <Rect x={38} y={30} width={24} height={10} rx={3} fill={W} stroke={INK} strokeWidth={2} />
          {[0, 1, 2].map((i) => <Path key={i} d={`M 16 ${56 + i * 14} H 30 M 70 ${56 + i * 14} H 84`} stroke="#B8322F" strokeWidth={2.4} />)}
        </G>
      );
    case 'f_aquarium':
      return (
        <G>
          <Rect x={8} y={20} width={84} height={56} rx={6} fill="#9ED3F2" fillOpacity={0.8} stroke={INK} strokeWidth={S} />
          <Rect x={8} y={20} width={84} height={8} fill="#5A5F6A" stroke={INK} strokeWidth={2} />
          <Path d="M 12 74 q 8 -10 16 0 q 8 -8 16 0 q 8 -10 16 0 q 8 -8 16 0 q 8 -8 12 0" fill="#E8D3A2" stroke={INK} strokeWidth={2} />
          <Path d="M 30 50 q 10 -10 20 0 q -10 10 -20 0 Z M 50 50 l 6 -5 v 10 Z" fill="#F28C28" stroke={INK} strokeWidth={2} />
          <Path d="M 64 38 q 7 -7 14 0 q -7 7 -14 0 Z M 78 38 l 4 -4 v 8 Z" fill="#FFD43B" stroke={INK} strokeWidth={1.8} />
          <Path d="M 20 72 q -4 -14 2 -24 M 26 72 q 4 -12 -2 -20" stroke="#3F8A36" strokeWidth={3} fill="none" />
          <Circle cx={40} cy={34} r={2.4} fill={W} /><Circle cx={44} cy={28} r={1.8} fill={W} />
          <Rect x={14} y={76} width={72} height={22} fill="#8E5A36" stroke={INK} strokeWidth={S} />
        </G>
      );
    case 'f_piano':
      return (
        <G>
          <Rect x={6} y={14} width={88} height={58} rx={4} fill="#2B2B33" stroke={INK} strokeWidth={S} />
          <Rect x={6} y={56} width={88} height={14} fill={W} stroke={INK} strokeWidth={2} />
          {Array.from({ length: 10 }, (_, i) => <Line key={i} x1={14 + i * 8} y1={56} x2={14 + i * 8} y2={70} stroke={INK} strokeWidth={1.4} />)}
          {[1, 2, 4, 5, 6, 8, 9].map((i) => <Rect key={'b' + i} x={12 + i * 8} y={56} width={5} height={8} fill={INK} />)}
          <Path d="M 40 24 v 14 a 4 3 0 1 1 -3 -3 M 56 22 v 14 a 4 3 0 1 1 -3 -3 l 0 -14 l 8 2" stroke="#F6C945" strokeWidth={2} fill="none" />
          {leg(10, 72, 26)}{leg(84, 72, 26)}
        </G>
      );
    case 'f_fireplace':
      return (
        <G>
          <Rect x={6} y={24} width={88} height={76} fill="#E9A88A" stroke={INK} strokeWidth={S} />
          <Rect x={2} y={16} width={96} height={12} rx={3} fill="#F4ECDC" stroke={INK} strokeWidth={S} />
          <Path d="M 26 100 V 62 Q 26 46 50 46 Q 74 46 74 62 V 100 Z" fill="#2B2B33" stroke={INK} strokeWidth={S} />
          <Path d="M 36 96 q -4 -16 8 -26 q -2 12 6 14 q 2 -12 10 -16 q 4 14 -2 28 Z" fill="#FF8C2D" stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <Path d="M 44 96 q 0 -10 6 -14 q 4 8 2 14 Z" fill="#FFD43B" />
          <Rect x={34} y={94} width={32} height={6} rx={3} fill="#8E5A36" stroke={INK} strokeWidth={1.6} />
        </G>
      );
    case 'f_globe':
      return (
        <G>
          <Circle cx={50} cy={40} r={30} fill="#4C8FD6" stroke={INK} strokeWidth={S} />
          <Path d="M 30 30 q 10 -8 18 0 q 6 10 -4 16 q -10 0 -14 -16 Z M 56 44 q 10 -6 14 4 q -2 12 -12 8 Z M 52 18 q 6 -2 10 2" fill="#7FC36B" stroke={INK} strokeWidth={1.8} />
          <Path d="M 18 40 A 32 32 0 0 0 82 40" stroke="#D9B44A" strokeWidth={4} fill="none" />
          <Line x1={50} y1={72} x2={50} y2={94} stroke="#D9B44A" strokeWidth={4} />
          <Ellipse cx={50} cy={96} rx={18} ry={4} fill="#8E5A36" stroke={INK} strokeWidth={2.4} />
        </G>
      );
    case 'f_side_table':
    case 'f_coffee_table':
      return (
        <G>
          <Rect x={id === 'f_side_table' ? 24 : 4} y={40} width={id === 'f_side_table' ? 52 : 92} height={10} rx={4} fill="#C98A4B" stroke={INK} strokeWidth={S} />
          {id === 'f_side_table' ? <G>{leg(30, 50, 48)}{leg(64, 50, 48)}<Path d="M 44 40 v -14 h 12 v 14" fill="#9ED3F2" stroke={INK} strokeWidth={2} /></G> : (
            <G>{leg(10, 50, 48)}{leg(84, 50, 48)}<Rect x={14} y={66} width={72} height={6} fill="#A66F37" stroke={INK} strokeWidth={2} /><Path d="M 30 40 v -8 h 16 v 8 M 60 40 q 0 -12 8 -12 q 8 0 8 12" fill="#FF9EB5" stroke={INK} strokeWidth={2} /></G>
          )}
        </G>
      );
    case 'f_pouf':
    case 'f_pouf_pink':
      return (
        <G>
          <Path d="M 14 50 Q 14 34 50 34 Q 86 34 86 50 V 86 Q 86 98 50 98 Q 14 98 14 86 Z" fill={id === 'f_pouf' ? '#E8D3A2' : '#FF9EB5'} stroke={INK} strokeWidth={S} />
          <Ellipse cx={50} cy={48} rx={36} ry={12} fill="none" stroke={INK} strokeWidth={2.2} />
          {[30, 50, 70].map((x) => <Path key={x} d={`M ${x} 62 V 92`} stroke={INK} strokeWidth={1.6} opacity={0.4} />)}
        </G>
      );
    case 'f_beanbag':
    case 'f_beanbag_green':
      return (
        <G>
          <Path d="M 8 92 C 0 60 30 24 56 30 C 84 36 100 70 92 92 Q 50 102 8 92 Z" fill={id === 'f_beanbag' ? '#C77DFF' : '#7FC36B'} stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          <Path d="M 30 66 Q 50 78 74 64" stroke={INK} strokeWidth={2.4} fill="none" opacity={0.5} />
          <Path d="M 40 36 q 8 -4 16 0" stroke={W} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.6} />
        </G>
      );
    case 'f_toy_box':
      return (
        <G>
          <Rect x={10} y={40} width={80} height={58} rx={6} fill="#4C8FD6" stroke={INK} strokeWidth={S} />
          <Circle cx={30} cy={36} r={10} fill="#E0463A" stroke={INK} strokeWidth={2.4} />
          <Rect x={52} y={22} width={14} height={20} fill="#F6C945" stroke={INK} strokeWidth={2.4} transform="rotate(14 59 32)" />
          <Rect x={6} y={36} width={88} height={12} rx={4} fill="#3A74B8" stroke={INK} strokeWidth={S} />
          <Path d="M 40 70 l 6 -10 l 6 10 l 6 -10 l 6 10" stroke={W} strokeWidth={3} fill="none" />
        </G>
      );
    case 'f_chair':
    case 'f_chair_red': {
      const c = id === 'f_chair' ? '#F2DFB3' : '#E0463A';
      return (
        <G>
          <Rect x={26} y={6} width={48} height={44} rx={8} fill={c} stroke={INK} strokeWidth={S} />
          <Rect x={20} y={50} width={60} height={12} rx={4} fill={c} stroke={INK} strokeWidth={S} />
          {leg(24, 62, 36)}{leg(70, 62, 36)}
          <Path d="M 36 18 H 64 M 36 30 H 64" stroke={INK} strokeWidth={2} opacity={0.4} />
        </G>
      );
    }
    case 'f_basket':
      return (
        <G>
          <Path d="M 10 50 L 18 98 L 82 98 L 90 50 Z" fill="#D9A866" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          {[60, 72, 84].map((y) => <Path key={y} d={`M 14 ${y} H 86`} stroke="#B98546" strokeWidth={3} />)}
          <Path d="M 22 50 Q 50 12 78 50" stroke="#B98546" strokeWidth={5} fill="none" />
          <Path d="M 26 50 q 10 -14 22 -2 q 10 -10 24 2" fill="#FF9EB5" stroke={INK} strokeWidth={2} />
        </G>
      );
    case 'd_vase':
      return (
        <G>
          {[-14, 0, 14].map((dx, i) => <G key={i}><Line x1={50} y1={50} x2={50 + dx} y2={14 + i * 4} stroke="#3F8A36" strokeWidth={2.6} /><Circle cx={50 + dx} cy={12 + i * 4} r={7} fill={['#FF9EB5', '#F6C945', '#C77DFF'][i]} stroke={INK} strokeWidth={2} /></G>)}
          <Path d="M 36 98 Q 26 74 40 56 L 40 48 L 60 48 L 60 56 Q 74 74 64 98 Z" fill="#4C8FD6" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
        </G>
      );
    case 'd_candles':
      return (
        <G>
          {[[28, 50], [50, 34], [72, 58]].map(([x, y]) => (
            <G key={x}>
              <Rect x={x - 8} y={y} width={16} height={98 - y} rx={3} fill="#FFF6DC" stroke={INK} strokeWidth={S} />
              <Path d={`M ${x} ${y - 4} q -6 -8 0 -16 q 6 8 0 16 Z`} fill="#FFB02E" stroke={INK} strokeWidth={1.6} />
            </G>
          ))}
        </G>
      );
    case 'd_balloons':
      return (
        <G>
          {[[30, 22, '#E0463A'], [52, 12, '#F6C945'], [72, 26, '#4C8FD6']].map(([x, y, c]) => (
            <G key={String(x)}>
              <Path d={`M ${x} ${Number(y) + 18} Q ${Number(x) + 8} 70 50 98`} stroke={INK} strokeWidth={1.6} fill="none" />
              <Ellipse cx={Number(x)} cy={Number(y)} rx={13} ry={16} fill={String(c)} stroke={INK} strokeWidth={S} />
              <Ellipse cx={Number(x) - 4} cy={Number(y) - 6} rx={3} ry={5} fill={W} opacity={0.6} />
            </G>
          ))}
          <Rect x={42} y={92} width={16} height={8} rx={2} fill="#C77DFF" stroke={INK} strokeWidth={2} />
        </G>
      );
    case 'rug_lavender':
    case 'd_rug_round':
    case 'd_rug_stripe': {
      const c = id === 'rug_lavender' ? '#C9B9E3' : id === 'd_rug_round' ? '#FFB3A1' : '#9AD9D0';
      return (
        <G>
          <Ellipse cx={50} cy={80} rx={48} ry={18} fill={c} stroke={INK} strokeWidth={S} />
          {id === 'd_rug_stripe' ? [-24, 0, 24].map((d) => <Path key={d} d={`M ${50 + d - 6} 64 Q ${50 + d} 80 ${50 + d - 6} 96`} stroke={W} strokeWidth={5} fill="none" />) : <Ellipse cx={50} cy={80} rx={34} ry={11} fill="none" stroke={W} strokeWidth={4} strokeDasharray={id === 'd_rug_round' ? '0' : '8 6'} />}
        </G>
      );
    }
    // --- na ścianie
    case 'frame_heart':
    case 'd_frame_cat':
    case 'd_frame_dog':
      return (
        <G>
          <Rect x={14} y={10} width={72} height={80} rx={6} fill={id === 'frame_heart' ? '#FFC2D1' : '#F2DFB3'} stroke={INK} strokeWidth={S} />
          <Rect x={22} y={18} width={56} height={64} fill={W} stroke={INK} strokeWidth={2} />
          {id === 'frame_heart' ? <Path d="M 50 70 C 30 56 32 36 50 46 C 68 36 70 56 50 70 Z" fill="#FF6B8B" stroke={INK} strokeWidth={2.4} /> : id === 'd_frame_cat' ? (
            <G>
              <Path d="M 34 44 L 36 26 L 46 36 L 54 36 L 64 26 L 66 44 Q 66 66 50 66 Q 34 66 34 44 Z" fill="#E8893A" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
              <Circle cx={43} cy={48} r={3} fill={INK} /><Circle cx={57} cy={48} r={3} fill={INK} />
              <Path d="M 48 56 l 2 2 l 2 -2" stroke={INK} strokeWidth={1.8} fill="none" />
            </G>
          ) : (
            <G>
              <Ellipse cx={50} cy={50} rx={16} ry={15} fill="#C98A4B" stroke={INK} strokeWidth={2.4} />
              <Path d="M 34 42 q -8 4 -6 18 q 6 -2 8 -10 M 66 42 q 8 4 6 18 q -6 -2 -8 -10" fill="#8E5A36" stroke={INK} strokeWidth={2} />
              <Circle cx={44} cy={48} r={2.6} fill={INK} /><Circle cx={56} cy={48} r={2.6} fill={INK} />
              <Ellipse cx={50} cy={56} rx={4} ry={3} fill={INK} />
            </G>
          )}
        </G>
      );
    case 'd_poster_eye':
      return (
        <G>
          <Rect x={18} y={4} width={64} height={92} rx={3} fill="#FF402D" stroke={INK} strokeWidth={S} />
          <Ellipse cx={50} cy={50} rx={22} ry={16} fill={W} stroke={INK} strokeWidth={S} />
          <Circle cx={54} cy={52} r={9} fill={INK} /><Circle cx={57} cy={48} r={3} fill={W} />
          <Path d="M 26 26 Q 50 14 74 28" stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />
          <Circle cx={26} cy={10} r={2.4} fill="#C9CFD8" /><Circle cx={74} cy={10} r={2.4} fill="#C9CFD8" />
        </G>
      );
    case 'd_clock':
      return (
        <G>
          <Circle cx={50} cy={50} r={40} fill={W} stroke={INK} strokeWidth={S} />
          <Circle cx={50} cy={50} r={33} fill="none" stroke="#F6C945" strokeWidth={5} />
          {Array.from({ length: 12 }, (_, i) => <Line key={i} x1={50} y1={20} x2={50} y2={i % 3 ? 24 : 28} stroke={INK} strokeWidth={2.4} transform={`rotate(${i * 30} 50 50)`} />)}
          <Path d="M 50 50 L 50 30 M 50 50 L 64 56" stroke={INK} strokeWidth={4} strokeLinecap="round" />
          <Circle cx={50} cy={50} r={4} fill="#E0463A" stroke={INK} strokeWidth={1.6} />
        </G>
      );
    case 'd_mirror':
      return (
        <G>
          <Ellipse cx={50} cy={50} rx={32} ry={44} fill="#F6C945" stroke={INK} strokeWidth={S} />
          <Ellipse cx={50} cy={50} rx={24} ry={36} fill="#EAF6FB" stroke={INK} strokeWidth={2.4} />
          <Path d="M 38 32 l 12 -10 M 38 44 l 20 -16" stroke={W} strokeWidth={4} strokeLinecap="round" />
        </G>
      );
    case 'd_shelf_wall':
      return (
        <G>
          <Rect x={6} y={70} width={88} height={8} rx={3} fill="#C98A4B" stroke={INK} strokeWidth={S} />
          <Path d="M 18 78 l 6 10 M 82 78 l -6 10" stroke={INK} strokeWidth={S} />
          <Path d="M 16 70 V 50 h 14 v 20" fill="#9ED3F2" stroke={INK} strokeWidth={2.4} />
          <Circle cx={50} cy={58} r={12} fill="#7FC36B" stroke={INK} strokeWidth={2.4} />
          <Path d="M 42 70 h 16 l -2 -8 h -12 Z" fill="#C2563A" stroke={INK} strokeWidth={2} />
          <Rect x={66} y={46} width={8} height={24} fill="#E0463A" stroke={INK} strokeWidth={1.8} />
          <Rect x={75} y={50} width={8} height={20} fill="#4C8FD6" stroke={INK} strokeWidth={1.8} />
        </G>
      );
    case 'd_garland':
    case 'd_pennants':
      return (
        <G>
          <Path d="M 2 20 Q 50 46 98 20" stroke={INK} strokeWidth={2} fill="none" />
          {[10, 26, 42, 58, 74, 90].map((x, i) => {
            const y = 20 + Math.sin((x / 100) * Math.PI) * 24;
            const c = ['#E0463A', '#F6C945', '#4C8FD6', '#5DAA4E', '#C77DFF', '#FF9EB5'][i];
            return id === 'd_pennants'
              ? <Path key={x} d={`M ${x - 7} ${y - 2} L ${x + 7} ${y - 2} L ${x} ${y + 18} Z`} fill={c} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
              : <Circle key={x} cx={x} cy={y + 6} r={7} fill={c} stroke={INK} strokeWidth={2} />;
          })}
        </G>
      );
    case 'd_lights':
    case 'd_lights_gold':
      return (
        <G>
          <Path d="M 2 16 Q 26 40 50 18 Q 74 40 98 16" stroke={INK} strokeWidth={2} fill="none" />
          {[8, 20, 32, 44, 56, 68, 80, 92].map((x, i) => {
            const y = 16 + Math.abs(Math.sin((x / 50) * Math.PI)) * 18;
            const c = id === 'd_lights_gold' ? '#FFD43B' : ['#E0463A', '#F6C945', '#4C8FD6', '#5DAA4E'][i % 4];
            return (
              <G key={x}>
                <Circle cx={x} cy={y + 9} r={9} fill={c} opacity={0.25} />
                <Ellipse cx={x} cy={y + 8} rx={4} ry={6} fill={c} stroke={INK} strokeWidth={1.6} />
              </G>
            );
          })}
        </G>
      );
    case 'd_moon':
      return (
        <G>
          <Path d="M 60 8 A 42 42 0 1 0 92 66 A 34 34 0 1 1 60 8 Z" fill="#FCE699" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          <Circle cx={40} cy={50} r={4} fill="#F2D06B" /><Circle cx={52} cy={70} r={3} fill="#F2D06B" />
          <Path d="M 78 20 l 2 5 l 5 1 l -4 3 l 1 5 l -4 -3 l -4 3 l 1 -5 l -4 -3 l 5 -1 Z" fill="#FCE699" stroke={INK} strokeWidth={1.4} />
        </G>
      );
    case 'd_rainbow':
      return (
        <G>
          {['#E0463A', '#F28C28', '#F6C945', '#5DAA4E', '#4C8FD6'].map((c, i) => (
            <Path key={c} d={`M ${10 + i * 7} 80 A ${40 - i * 7} ${40 - i * 7} 0 0 1 ${90 - i * 7} 80`} stroke={c} strokeWidth={7} fill="none" />
          ))}
          <Path d="M 4 84 q 4 -10 14 -6 q 6 -6 12 2 q 4 6 -4 8 H 6 Z M 70 84 q 4 -10 14 -6 q 6 -6 12 2 q 4 6 -4 8 H 72 Z" fill={W} stroke={INK} strokeWidth={2.4} />
        </G>
      );
    case 'd_plate_wall':
      return (
        <G>
          <Circle cx={50} cy={50} r={40} fill={W} stroke={INK} strokeWidth={S} />
          <Circle cx={50} cy={50} r={30} fill="none" stroke="#4C8FD6" strokeWidth={3} strokeDasharray="6 5" />
          <Path d="M 50 34 c -8 0 -12 10 -6 16 c -6 6 -2 16 6 16 c 8 0 12 -10 6 -16 c 6 -6 2 -16 -6 -16 Z" fill="#4C8FD6" stroke={INK} strokeWidth={2} />
        </G>
      );
    default:
      return null;
  }
}

function ItemArtDraw({ id, size = 64 }: { id: string; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 100 100">{itemBody(id)}</Svg>;
}

// ------------------------------------------------------------------ łóżka (prostokąt łóżka w sypialni)
export function BedVariant({ id, x1, x2, y, h }: { id: string; x1: number; x2: number; y: number; h: number }) {
  const bw = x2 - x1;
  const cx = (x1 + x2) / 2;
  const legs = (c = '#A66F37') => <G><Rect x={x1 + 8} y={y + 50} width={14} height={22} fill={c} stroke={INK} strokeWidth={2.4} /><Rect x={x2 - 22} y={y + 50} width={14} height={22} fill={c} stroke={INK} strokeWidth={2.4} /></G>;
  const mattress = (c = W) => <Rect x={x1} y={y} width={bw} height={50} rx={12} fill={c} stroke={INK} strokeWidth={S} />;
  const pillow = (c = '#FFF7E8') => <Rect x={x1 + bw * 0.1} y={y - 34} width={bw * 0.42} height={40} rx={16} fill={c} stroke={INK} strokeWidth={S} />;
  switch (id) {
    case 'bed_cloud':
      return (
        <G>
          <Path d={`M ${x1} ${y + 10} q -10 -40 30 -50 q 20 -40 60 -16 q 40 -24 60 16 q 30 6 ${bw - 150} 50 Z`} fill="#EAF4FF" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          {mattress('#F4FAFF')}{pillow(W)}
          <Path d={`M ${x1 + 10} ${y + 56} q 20 18 40 0 q 20 18 40 0 q 20 18 40 0`} stroke={INK} strokeWidth={2} fill="#DDEBFA" />
        </G>
      );
    case 'bed_basket':
      return (
        <G>
          <Path d={`M ${x1 - 6} ${y - 10} L ${x1 + 10} ${y + 70} L ${x2 - 10} ${y + 70} L ${x2 + 6} ${y - 10} Z`} fill="#D9A866" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          {[10, 30, 50].map((d) => <Path key={d} d={`M ${x1 + 2} ${y + d} H ${x2 - 2}`} stroke="#B98546" strokeWidth={3} />)}
          {mattress('#FFE3E8')}{pillow()}
        </G>
      );
    case 'bed_cushion':
      return <G><Ellipse cx={cx} cy={y + 40} rx={bw * 0.56} ry={34} fill="#C77DFF" stroke={INK} strokeWidth={S} /><Ellipse cx={cx} cy={y + 30} rx={bw * 0.44} ry={22} fill="#E3C7FF" stroke={INK} strokeWidth={S - 0.6} />{pillow('#FFF7E8')}</G>;
    case 'bed_canopy':
      return (
        <G>
          <Path d={`M ${x1 + 6} ${y + 60} V ${y - h * 0.34} M ${x2 - 6} ${y + 60} V ${y - h * 0.34}`} stroke="#A66F37" strokeWidth={8} />
          <Path d={`M ${x1 - 6} ${y - h * 0.34} H ${x2 + 6} L ${x2 - 6} ${y - h * 0.24} Q ${cx} ${y - h * 0.2} ${x1 + 6} ${y - h * 0.24} Z`} fill="#FFB3C1" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          <Path d={`M ${x1 + 2} ${y - h * 0.26} q 18 ${h * 0.12} 4 ${h * 0.3} M ${x2 - 2} ${y - h * 0.26} q -18 ${h * 0.12} -4 ${h * 0.3}`} stroke="#FFB3C1" strokeWidth={10} fill="none" strokeLinecap="round" />
          {mattress()}{pillow()}{legs()}
        </G>
      );
    case 'bed_bunk':
      return (
        <G>
          <Rect x={x1} y={y - h * 0.3} width={bw} height={26} rx={8} fill="#9ED3F2" stroke={INK} strokeWidth={S} />
          <Path d={`M ${x1 + 6} ${y + 70} V ${y - h * 0.36} M ${x2 - 6} ${y + 70} V ${y - h * 0.36}`} stroke="#4C8FD6" strokeWidth={8} />
          <Path d={`M ${x2 - 30} ${y - h * 0.3 + 26} V ${y} M ${x2 - 14} ${y - h * 0.3 + 26} V ${y} M ${x2 - 30} ${y - h * 0.14} h 16 M ${x2 - 30} ${y - h * 0.06} h 16`} stroke="#3A74B8" strokeWidth={3} />
          {mattress()}{pillow()}
        </G>
      );
    case 'bed_hammock':
      return (
        <G>
          <Path d={`M ${x1 - 10} ${y + 72} V ${y - h * 0.2} M ${x2 + 10} ${y + 72} V ${y - h * 0.2}`} stroke="#8E5A36" strokeWidth={8} />
          <Path d={`M ${x1 - 10} ${y - h * 0.16} Q ${cx} ${y + 80} ${x2 + 10} ${y - h * 0.16}`} fill="#F28C28" stroke={INK} strokeWidth={S} />
          {[0.25, 0.5, 0.75].map((k) => <Path key={k} d={`M ${x1 + bw * k} ${y - 4} v 40`} stroke="#FFD43B" strokeWidth={4} />)}
          {pillow('#FFF7E8')}
        </G>
      );
    case 'bed_box':
      return (
        <G>
          <Path d={`M ${x1} ${y - 10} L ${x1} ${y + 70} L ${x2} ${y + 70} L ${x2} ${y - 10} Z`} fill="#D9A066" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          <Path d={`M ${x1} ${y - 10} l -14 -18 l ${bw * 0.4} 4 l 14 14 M ${x2} ${y - 10} l 14 -18 l ${-bw * 0.4} 4 l -14 14`} fill="#E8B57C" stroke={INK} strokeWidth={S - 0.6} strokeLinejoin="round" />
          <Path d={`M ${cx - 20} ${y + 40} l 12 -8 l 12 8`} stroke="#8E5A36" strokeWidth={3} fill="none" />
          {pillow('#F4ECDC')}
        </G>
      );
    case 'bed_heart':
      return (
        <G>
          <Path d={`M ${cx} ${y - h * 0.06} C ${cx - bw * 0.12} ${y - h * 0.32} ${x1 - 16} ${y - h * 0.3} ${x1 + 6} ${y + 4} L ${x2 - 6} ${y + 4} C ${x2 + 16} ${y - h * 0.3} ${cx + bw * 0.12} ${y - h * 0.32} ${cx} ${y - h * 0.06} Z`} fill="#FF6B8B" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          {mattress('#FFE3E8')}{pillow()}{legs('#D6335A')}
        </G>
      );
    case 'bed_tent':
      return (
        <G>
          <Path d={`M ${x1 - 6} ${y + 52} L ${cx} ${y - h * 0.36} L ${x2 + 6} ${y + 52} Z`} fill="#7FC36B" stroke={INK} strokeWidth={S} strokeLinejoin="round" />
          <Path d={`M ${cx} ${y - h * 0.36} L ${cx - bw * 0.18} ${y + 52} M ${cx} ${y - h * 0.36} L ${cx + bw * 0.18} ${y + 52}`} stroke="#5DAA4E" strokeWidth={3} />
          <Path d={`M ${cx - bw * 0.18} ${y + 52} Q ${cx} ${y - h * 0.08} ${cx + bw * 0.18} ${y + 52} Z`} fill="#3F6E33" />
          {mattress('#FFF6DC')}{pillow()}
          <Path d={`M ${cx - 6} ${y - h * 0.36} l 0 -16 l 18 6 l -18 6`} fill="#E0463A" stroke={INK} strokeWidth={2} />
        </G>
      );
    case 'bed_castle':
      return (
        <G>
          {[x1 - 6, x2 - 26].map((x) => (
            <G key={x}>
              <Rect x={x} y={y - h * 0.3} width={32} height={h * 0.3 + 70} fill="#C9B9E3" stroke={INK} strokeWidth={S} />
              <Path d={`M ${x} ${y - h * 0.3} v -10 h 8 v 6 h 8 v -6 h 8 v 6 h 8 v -6 h 0 v 10`} fill="#C9B9E3" stroke={INK} strokeWidth={S - 0.6} />
              <Path d={`M ${x + 16} ${y - h * 0.3 - 10} v -22 l 14 6 l -14 6`} fill="#F6C945" stroke={INK} strokeWidth={2} />
            </G>
          ))}
          <Path d={`M ${x1 + 26} ${y} V ${y - h * 0.16} H ${x2 - 26} V ${y}`} fill="#E3D8F5" stroke={INK} strokeWidth={S} />
          {mattress()}{pillow('#FFF7E8')}
        </G>
      );
    default:
      return null;
  }
}

// ------------------------------------------------------------------ zabawki ze sklepu (viewBox 64)
function ShopToyArtDraw({ id, size = 48 }: { id: string; size?: number }) {
  const ball = (c: string, deco: React.ReactNode) => <G><Circle cx={32} cy={32} r={24} fill={c} stroke={INK} strokeWidth={3} />{deco}<Ellipse cx={22} cy={20} rx={5} ry={3} fill={W} opacity={0.6} /></G>;
  const body = (() => {
    switch (id) {
      case 'toy_tennis': return ball('#D7F24A', <Path d="M 12 20 Q 32 32 12 46 M 52 18 Q 32 32 52 46" stroke={W} strokeWidth={3.4} fill="none" />);
      case 'toy_beach': return ball(W, <G><Path d="M 32 8 Q 20 32 32 56 Q 8 32 32 8 Z" fill="#E0463A" /><Path d="M 32 8 Q 44 32 32 56 Q 56 32 32 8 Z" fill="#4C8FD6" /><Circle cx={32} cy={32} r={24} fill="none" stroke={INK} strokeWidth={3} /></G>);
      case 'toy_football': return ball(W, <G><Path d="M 32 22 l 9 7 l -3 10 h -12 l -3 -10 Z" fill={INK} /><Path d="M 32 22 V 10 M 41 29 l 12 -4 M 38 39 l 7 10 M 26 39 l -7 10 M 23 29 l -12 -4" stroke={INK} strokeWidth={2} /></G>);
      case 'toy_bell': return ball('#F6C945', <G><Path d="M 14 34 h 36" stroke="#E0A82E" strokeWidth={3} /><Circle cx={32} cy={44} r={4} fill={INK} /><Path d="M 32 48 v 6" stroke={INK} strokeWidth={2} /></G>);
      case 'toy_spiky': return <G>{Array.from({ length: 12 }, (_, i) => <Path key={i} d="M 28 10 L 32 2 L 36 10 Z" fill="#C77DFF" stroke={INK} strokeWidth={1.6} transform={`rotate(${i * 30} 32 32)`} />)}<Circle cx={32} cy={32} r={21} fill="#C77DFF" stroke={INK} strokeWidth={3} /></G>;
      case 'toy_kong': return <G><Path d="M 22 56 Q 12 46 20 38 Q 14 28 24 20 Q 22 8 32 8 Q 42 8 40 20 Q 50 28 44 38 Q 52 46 42 56 Z" fill="#E0463A" stroke={INK} strokeWidth={3} strokeLinejoin="round" /><Ellipse cx={32} cy={10} rx={5} ry={2.4} fill={INK} /></G>;
      case 'toy_bone': return <Path d="M 14 22 a 7 7 0 1 1 8 -8 l 20 20 a 7 7 0 1 1 8 8 a 7 7 0 1 1 -8 8 l -20 -20 a 7 7 0 1 1 -8 -8 Z" fill="#F4ECDC" stroke={INK} strokeWidth={3} strokeLinejoin="round" />;
      case 'toy_rope': return <G><Path d="M 10 32 C 20 20 44 44 54 32" stroke="#E0463A" strokeWidth={10} fill="none" strokeLinecap="round" /><Path d="M 10 32 C 20 20 44 44 54 32" stroke={W} strokeWidth={10} fill="none" strokeDasharray="5 5" /><Circle cx={8} cy={32} r={6} fill="#4C8FD6" stroke={INK} strokeWidth={2.4} /><Circle cx={56} cy={32} r={6} fill="#4C8FD6" stroke={INK} strokeWidth={2.4} /></G>;
      case 'toy_mouse': return <G><Path d="M 54 38 Q 62 50 50 54" stroke={INK} strokeWidth={2.4} fill="none" /><Path d="M 8 40 Q 20 14 50 34 Q 56 42 46 46 L 14 46 Q 6 46 8 40 Z" fill="#A9AFB8" stroke={INK} strokeWidth={3} strokeLinejoin="round" /><Circle cx={20} cy={24} r={7} fill="#FFC2D1" stroke={INK} strokeWidth={2.4} /><Circle cx={14} cy={38} r={2} fill={INK} /></G>;
      case 'toy_fish': return <G><Path d="M 8 32 Q 24 12 46 32 Q 24 52 8 32 Z M 46 32 L 58 22 L 58 42 Z" fill="#4C8FD6" stroke={INK} strokeWidth={3} strokeLinejoin="round" /><Circle cx={18} cy={30} r={2.6} fill={INK} /><Path d="M 26 26 v 12 M 34 24 v 16" stroke="#9ED3F2" strokeWidth={3} /></G>;
      case 'toy_duck': return <G><Ellipse cx={34} cy={42} rx={22} ry={14} fill="#F6C945" stroke={INK} strokeWidth={3} /><Circle cx={22} cy={24} r={12} fill="#F6C945" stroke={INK} strokeWidth={3} /><Path d="M 10 26 l -8 2 l 8 4 Z" fill="#F28C28" stroke={INK} strokeWidth={2} /><Circle cx={18} cy={22} r={2.4} fill={INK} /></G>;
      case 'toy_carrot': return <G><Path d="M 14 50 L 46 16 Q 54 22 48 30 Z" fill="#F28C28" stroke={INK} strokeWidth={3} strokeLinejoin="round" /><Path d="M 46 16 l 8 -10 M 48 18 l 12 -4 M 44 14 l 2 -12" stroke="#5DAA4E" strokeWidth={4} strokeLinecap="round" /><Path d="M 28 36 l 6 4 M 36 28 l 6 4" stroke="#C9661A" strokeWidth={2} /></G>;
      case 'toy_dino': return <G><Path d="M 10 50 Q 10 28 30 26 Q 34 10 46 12 Q 56 14 54 26 Q 50 32 44 30 L 46 50 Z" fill="#7FC36B" stroke={INK} strokeWidth={3} strokeLinejoin="round" /><Path d="M 18 28 l 4 -8 l 4 7 M 26 26 l 4 -8 l 4 7" fill="#5DAA4E" stroke={INK} strokeWidth={2} /><Circle cx={48} cy={20} r={2.4} fill={INK} /><Path d="M 6 46 l -4 6 l 10 0" fill="#7FC36B" stroke={INK} strokeWidth={2} /></G>;
      case 'toy_ring': return <G><Circle cx={32} cy={32} r={24} fill="#FF8C2D" stroke={INK} strokeWidth={3} /><Circle cx={32} cy={32} r={12} fill="#FFF8EE" stroke={INK} strokeWidth={3} /></G>;
      case 'toy_boomerang': return <Path d="M 8 54 L 30 10 Q 34 4 38 10 L 58 46 Q 60 54 52 52 L 34 22 L 16 56 Q 10 60 8 54 Z" fill="#5DAA4E" stroke={INK} strokeWidth={3} strokeLinejoin="round" />;
      case 'toy_yarn_blue':
      case 'toy_yarn_rainbow': {
        const rb = id === 'toy_yarn_rainbow';
        return <G><Circle cx={32} cy={32} r={22} fill={rb ? '#F6C945' : '#4C8FD6'} stroke={INK} strokeWidth={3} />{[['#E0463A', 'M 14 24 Q 32 34 50 22'], ['#5DAA4E', 'M 12 34 Q 32 46 52 32'], ['#C77DFF', 'M 18 46 Q 32 54 46 46']].map(([c, d]) => <Path key={d} d={d} stroke={rb ? c : '#2F6FB0'} strokeWidth={3} fill="none" />)}</G>;
      }
      case 'toy_balloon_heart': return <G><Path d="M 32 46 C 6 30 14 6 32 18 C 50 6 58 30 32 46 Z" fill="#FF6B8B" stroke={INK} strokeWidth={3} /><Path d="M 32 46 Q 28 56 33 62" stroke={INK} strokeWidth={2} fill="none" /></G>;
      case 'toy_balloon_star': return <G><Path d="M 32 4 l 7 14 l 15 2 l -11 11 l 3 15 l -14 -7 l -14 7 l 3 -15 l -11 -11 l 15 -2 Z" fill="#F6C945" stroke={INK} strokeWidth={3} strokeLinejoin="round" /><Path d="M 32 46 Q 28 56 33 62" stroke={INK} strokeWidth={2} fill="none" /></G>;
      case 'toy_box_big': return <G><Path d="M 4 22 L 32 28 L 60 22 L 60 56 L 32 62 L 4 56 Z" fill="#9ED3F2" stroke={INK} strokeWidth={3} strokeLinejoin="round" /><Path d="M 32 28 V 62" stroke={INK} strokeWidth={2.4} /><Path d="M 10 40 l 10 2 M 44 42 l 10 -2" stroke={W} strokeWidth={3} /></G>;
      default: return null;
    }
  })();
  return <Svg width={size} height={size} viewBox="0 0 64 64">{body}</Svg>;
}

// rysunki zależą tylko od prostych propsów — nie przerysowują się przy każdym kroku fizyki pokoju
export const Wallpaper = memo(WallpaperDraw);
export const FloorSkin = memo(FloorSkinDraw);
export const ItemArt = memo(ItemArtDraw);
export const ShopToyArt = memo(ShopToyArtDraw);
