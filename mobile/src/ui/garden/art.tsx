// Rysunki ogródka: lekko izometryczne, grube kontury, naturalne kolory, oczy jak w całej aplikacji.
// Wszystko rysowane wektorowo (bez obrazków i emoji) — wyraźne na każdym ekranie.
import { G, Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { brush, rng, type P } from '@/lib/brush';
import { C } from '../theme';

export const INK = C.ink;
const LEAF = '#5E9E5A';
const LEAF2 = '#7DB96B';
const SOIL = '#8A5A3C';

type Form = 'flower' | 'cup' | 'sun' | 'column' | 'spikes' | 'leafy' | 'stalks' | 'tree' | 'blossom' | 'float' | 'heart' | 'crystal' | 'fern' | 'hang';
type Spec = { form: Form; petal: string; petal2?: string; center?: string; n?: number; leaf?: string; glow?: string };

export const SPECIES_ART: Record<string, Spec> = {
  daisy: { form: 'flower', petal: '#FFFFFF', center: '#F2C230', n: 10 },
  tulip: { form: 'cup', petal: '#E5533D' },
  sunflower: { form: 'sun', petal: '#F6C33B', center: '#6B4226', n: 14 },
  cactus: { form: 'column', petal: '#F08FB0', leaf: '#4E8C5A' },
  lavender: { form: 'spikes', petal: '#9C7CC8' },
  rose: { form: 'cup', petal: '#C8323C' },
  peony: { form: 'flower', petal: '#F3A6BC', center: '#F7D3DC', n: 16 },
  monstera: { form: 'leafy', petal: LEAF, leaf: '#3F7D4C' },
  orchid: { form: 'flower', petal: '#C45AB3', center: '#FCE6F4', n: 5 },
  bamboo: { form: 'stalks', petal: '#8DBF5B', leaf: '#6CA64B' },
  bonsai: { form: 'tree', petal: '#5E9E5A', leaf: '#3F7D4C' },
  palm: { form: 'fern', petal: '#4F9A55', leaf: '#3F7D4C' },
  magnolia: { form: 'blossom', petal: '#F7E3EC', center: '#E5A3BF' },
  sakura: { form: 'blossom', petal: '#F6B9CF', center: '#E07FA4' },
  waterlily: { form: 'float', petal: '#F8C5D8', center: '#F2C230' },
  golden_rose: { form: 'cup', petal: '#E9B93B', glow: '#FFF1B8' },
  crystal_tree: { form: 'crystal', petal: '#8FD3E8', glow: '#E3F6FC' },
  love_tree: { form: 'heart', petal: '#E5533D', glow: '#FFD6CF' },
  moon_flower: { form: 'flower', petal: '#DCE4FF', center: '#9FB2F2', n: 8, glow: '#EEF1FF' },
  rainbow_sunflower: { form: 'sun', petal: '#F6C33B', petal2: '#E5533D', center: '#6B4226', n: 14, glow: '#FFF3C4' },
  royal_fern: { form: 'fern', petal: '#3F8F5A', leaf: '#2F6E45' },
  wisteria: { form: 'hang', petal: '#A98BD8', leaf: LEAF },
  lotus: { form: 'float', petal: '#F3A6BC', center: '#FCE6F4' },
  phoenix_flower: { form: 'flower', petal: '#F0712C', center: '#F6C33B', n: 9, glow: '#FFE0C7' },
};

export const POT_COLORS: Record<string, string> = { pot_clay: '#C9774E', pot_blue: '#7FA7D9', pot_striped: '#F3D36B', pot_gold: '#E9B93B', pot_moon: '#2F3550' };

const ln = (pts: P[]) => 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');

/** Doniczka z małymi oczami (charakter aplikacji). (cx, by) = środek podstawy. */
export function Pot({ cx, by, w, color, sleepy }: { cx: number; by: number; w: number; color: string; sleepy?: boolean }) {
  const h = w * 0.62;
  const top = by - h;
  const body: P[] = [
    [cx - w / 2, top + h * 0.18],
    [cx - w * 0.38, by],
    [cx + w * 0.38, by],
    [cx + w / 2, top + h * 0.18],
  ];
  const ey = top + h * 0.55;
  return (
    <G>
      <Path d={ln(body) + ' Z'} fill={color} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
      <Rect x={cx - w * 0.56} y={top} width={w * 1.12} height={h * 0.22} rx={3} fill={color} stroke={INK} strokeWidth={2.2} />
      {sleepy ? (
        <>
          <Path d={`M${cx - w * 0.2} ${ey} q${w * 0.06} ${w * 0.05} ${w * 0.12} 0`} stroke={INK} strokeWidth={1.8} fill="none" strokeLinecap="round" />
          <Path d={`M${cx + w * 0.08} ${ey} q${w * 0.06} ${w * 0.05} ${w * 0.12} 0`} stroke={INK} strokeWidth={1.8} fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <Ellipse cx={cx - w * 0.14} cy={ey} rx={w * 0.09} ry={w * 0.07} fill={C.white} stroke={INK} strokeWidth={1.6} />
          <Ellipse cx={cx + w * 0.14} cy={ey} rx={w * 0.09} ry={w * 0.07} fill={C.white} stroke={INK} strokeWidth={1.6} />
          <Circle cx={cx - w * 0.12} cy={ey + 1} r={w * 0.035} fill={INK} />
          <Circle cx={cx + w * 0.16} cy={ey + 1} r={w * 0.035} fill={INK} />
        </>
      )}
    </G>
  );
}

function Leaf({ x, y, len, ang, color = LEAF }: { x: number; y: number; len: number; ang: number; color?: string }) {
  const a = (ang * Math.PI) / 180;
  const tx = x + Math.cos(a) * len;
  const ty = y + Math.sin(a) * len;
  const nx = -Math.sin(a) * len * 0.32;
  const ny = Math.cos(a) * len * 0.32;
  const mx = (x + tx) / 2;
  const my = (y + ty) / 2;
  return <Path d={`M${x} ${y} Q${mx + nx} ${my + ny} ${tx} ${ty} Q${mx - nx} ${my - ny} ${x} ${y} Z`} fill={color} stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />;
}

function Petals({ cx, cy, r, n, color, color2 }: { cx: number; cy: number; r: number; n: number; color: string; color2?: string }) {
  return (
    <G>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return (
          <Ellipse
            key={i}
            cx={cx + Math.cos(a) * r * 0.62}
            cy={cy + Math.sin(a) * r * 0.62}
            rx={r * 0.42}
            ry={r * 0.2}
            rotation={(a * 180) / Math.PI}
            origin={`${cx + Math.cos(a) * r * 0.62}, ${cy + Math.sin(a) * r * 0.62}`}
            fill={color2 && i % 2 ? color2 : color}
            stroke={INK}
            strokeWidth={1.6}
          />
        );
      })}
    </G>
  );
}

/** Roślina w doniczce. stage 0–4 (Nasiono, Kiełek, Mała roślina, Rozwinięta, Kwitnienie). (cx, by) = środek podstawy doniczki. */
export function PlantArt({ species, stage, pot = 'pot_clay', cx, by, s, thirsty }: { species: string; stage: number; pot?: string; cx: number; by: number; s: number; thirsty?: boolean }) {
  const sp = SPECIES_ART[species] ?? SPECIES_ART.daisy;
  const potW = s * 0.46;
  const soil = by - potW * 0.62;
  const H = s * [0.06, 0.22, 0.42, 0.62, 0.74][stage];
  const top = soil - H;
  const leaf = sp.leaf ?? LEAF;
  const parts: React.ReactNode[] = [];
  if (sp.glow && stage === 4) parts.push(<Circle key="glow" cx={cx} cy={top} r={s * 0.3} fill={sp.glow} opacity={0.8} />);
  if (stage === 0) {
    parts.push(<Ellipse key="seed" cx={cx} cy={soil - 2} rx={s * 0.07} ry={s * 0.045} fill={SOIL} stroke={INK} strokeWidth={1.6} />);
  } else if (sp.form === 'column') {
    const w = s * (0.1 + stage * 0.03);
    parts.push(<Rect key="col" x={cx - w / 2} y={top} width={w} height={H} rx={w / 2} fill={leaf} stroke={INK} strokeWidth={2} />);
    if (stage >= 3) parts.push(<Rect key="arm" x={cx + w / 2 - 2} y={top + H * 0.35} width={w * 0.7} height={w * 0.45} rx={w * 0.2} fill={leaf} stroke={INK} strokeWidth={2} />);
    if (stage === 4) parts.push(<Circle key="fl" cx={cx} cy={top} r={s * 0.06} fill={sp.petal} stroke={INK} strokeWidth={1.6} />);
  } else if (sp.form === 'stalks') {
    [-1, 0, 1].slice(0, Math.min(3, stage)).forEach((k, i) => {
      const x = cx + k * s * 0.07;
      const h = H * (1 - i * 0.12);
      parts.push(<Rect key={'st' + i} x={x - s * 0.025} y={soil - h} width={s * 0.05} height={h} rx={3} fill={sp.petal} stroke={INK} strokeWidth={1.8} />);
      parts.push(<Leaf key={'lf' + i} x={x} y={soil - h * 0.7} len={s * 0.14} ang={k >= 0 ? -25 : -155} color={leaf} />);
    });
  } else if (sp.form === 'leafy' || sp.form === 'fern') {
    parts.push(<Path key="stem" d={`M${cx} ${soil} L${cx} ${top + H * 0.3}`} stroke={INK} strokeWidth={2.2} />);
    const n = Math.min(6, stage * 2);
    for (let i = 0; i < n; i++) {
      const ang = -90 + (i % 2 ? 1 : -1) * (25 + Math.floor(i / 2) * 22);
      parts.push(<Leaf key={'l' + i} x={cx} y={top + H * (0.3 + i * 0.08)} len={s * (sp.form === 'fern' ? 0.28 : 0.22) * (1 - i * 0.06)} ang={ang} color={i % 2 ? leaf : sp.petal} />);
    }
  } else if (sp.form === 'tree' || sp.form === 'blossom' || sp.form === 'heart' || sp.form === 'crystal' || sp.form === 'hang') {
    parts.push(
      <Path key="trunk" d={`M${cx} ${soil} C${cx - s * 0.04} ${soil - H * 0.4} ${cx + s * 0.05} ${soil - H * 0.6} ${cx} ${top + H * 0.25}`} stroke={SOIL} strokeWidth={s * 0.05} strokeLinecap="round" fill="none" />,
    );
    parts.push(<Path key="trunkline" d={`M${cx} ${soil} C${cx - s * 0.04} ${soil - H * 0.4} ${cx + s * 0.05} ${soil - H * 0.6} ${cx} ${top + H * 0.25}`} stroke={INK} strokeWidth={1.4} fill="none" />);
    if (stage >= 2) {
      const r = s * (0.1 + stage * 0.04);
      const crown = sp.form === 'crystal' ? sp.petal : sp.form === 'heart' ? LEAF2 : leaf;
      [
        [-0.6, 0.2],
        [0.6, 0.2],
        [0, -0.35],
      ].forEach(([dx, dy], i) => parts.push(<Circle key={'c' + i} cx={cx + dx * r} cy={top + H * 0.25 + dy * r} r={r * 0.8} fill={crown} stroke={INK} strokeWidth={2} />));
      if (stage === 4) {
        const rr = rng(species.length);
        for (let i = 0; i < 7; i++) {
          const x = cx + (rr() - 0.5) * r * 2;
          const y = top + H * 0.15 + (rr() - 0.5) * r * 1.4;
          if (sp.form === 'heart') parts.push(<Path key={'h' + i} d={heart(x, y, s * 0.045)} fill={sp.petal} stroke={INK} strokeWidth={1.2} />);
          else if (sp.form === 'hang') parts.push(<Ellipse key={'w' + i} cx={x} cy={y + r * 0.6} rx={s * 0.03} ry={s * 0.07} fill={sp.petal} stroke={INK} strokeWidth={1.2} />);
          else parts.push(<Circle key={'b' + i} cx={x} cy={y} r={s * 0.035} fill={sp.form === 'crystal' ? C.white : sp.petal} stroke={INK} strokeWidth={1.2} />);
        }
      }
    }
  } else if (sp.form === 'float') {
    parts.push(<Ellipse key="pad" cx={cx} cy={soil - 3} rx={s * (0.1 + stage * 0.04)} ry={s * 0.05} fill={LEAF} stroke={INK} strokeWidth={1.8} />);
    if (stage >= 3) parts.push(<Petals key="p" cx={cx} cy={soil - s * 0.12} r={s * (stage === 4 ? 0.16 : 0.08)} n={8} color={sp.petal} />);
    if (stage === 4) parts.push(<Circle key="c" cx={cx} cy={soil - s * 0.12} r={s * 0.04} fill={sp.center} stroke={INK} strokeWidth={1.4} />);
  } else {
    // flower / cup / sun / spikes
    parts.push(<Path key="stem" d={`M${cx} ${soil} Q${cx + s * 0.04} ${soil - H * 0.5} ${cx} ${top}`} stroke={INK} strokeWidth={2.2} fill="none" />);
    if (stage >= 1) parts.push(<Leaf key="l1" x={cx} y={soil - H * 0.25} len={s * 0.15} ang={-30} color={leaf} />);
    if (stage >= 2) parts.push(<Leaf key="l2" x={cx} y={soil - H * 0.45} len={s * 0.15} ang={-150} color={leaf} />);
    if (stage === 3) parts.push(<Ellipse key="bud" cx={cx} cy={top} rx={s * 0.05} ry={s * 0.07} fill={sp.petal} stroke={INK} strokeWidth={1.6} />);
    if (stage === 4) {
      if (sp.form === 'cup') {
        parts.push(
          <Path
            key="cup"
            d={`M${cx - s * 0.11} ${top - s * 0.08} Q${cx - s * 0.12} ${top + s * 0.08} ${cx} ${top + s * 0.07} Q${cx + s * 0.12} ${top + s * 0.08} ${cx + s * 0.11} ${top - s * 0.08} L${cx + s * 0.05} ${top - s * 0.02} L${cx} ${top - s * 0.1} L${cx - s * 0.05} ${top - s * 0.02} Z`}
            fill={sp.petal}
            stroke={INK}
            strokeWidth={1.8}
            strokeLinejoin="round"
          />,
        );
      } else if (sp.form === 'spikes') {
        [-1, 0, 1].forEach((k) => parts.push(<Ellipse key={'sp' + k} cx={cx + k * s * 0.06} cy={top + Math.abs(k) * s * 0.04} rx={s * 0.03} ry={s * 0.1} fill={sp.petal} stroke={INK} strokeWidth={1.4} />));
      } else {
        const r = s * (sp.form === 'sun' ? 0.2 : 0.15);
        parts.push(<Petals key="pt" cx={cx} cy={top} r={r} n={sp.n ?? 8} color={sp.petal} color2={sp.petal2} />);
        parts.push(<Circle key="ce" cx={cx} cy={top} r={r * 0.36} fill={sp.center ?? '#F2C230'} stroke={INK} strokeWidth={1.6} />);
      }
    }
  }
  return (
    <G>
      {parts}
      <Pot cx={cx} by={by} w={potW} color={POT_COLORS[pot] ?? POT_COLORS.pot_clay} sleepy={thirsty} />
    </G>
  );
}

function heart(x: number, y: number, r: number) {
  return `M${x} ${y + r * 0.9} C${x - r * 1.6} ${y - r * 0.2} ${x - r * 0.6} ${y - r * 1.4} ${x} ${y - r * 0.4} C${x + r * 0.6} ${y - r * 1.4} ${x + r * 1.6} ${y - r * 0.2} ${x} ${y + r * 0.9} Z`;
}

/** Dekoracje. (cx, by) = środek podstawy zajmowanego obszaru, w/h = liczba pól. */
export function DecoArt({ id, cx, by, tile, w = 1, h = 1 }: { id: string; cx: number; by: number; tile: number; w?: number; h?: number }) {
  const t = tile;
  const k = (w + h) / 2;
  switch (id) {
    case 'path':
      return (
        <G>
          {[-0.18, 0.12].map((d, i) => (
            <Ellipse key={i} cx={cx + d * t} cy={by - t * 0.22 + i * 4} rx={t * 0.16} ry={t * 0.08} fill="#D9CBB4" stroke={INK} strokeWidth={1.6} />
          ))}
        </G>
      );
    case 'stones':
      return (
        <G>
          {[
            [-0.15, 0],
            [0.12, -0.04],
            [0, -0.14],
          ].map(([dx, dy], i) => (
            <Ellipse key={i} cx={cx + dx * t} cy={by - t * 0.25 + dy * t} rx={t * (0.12 - i * 0.02)} ry={t * 0.08} fill="#B9B5AE" stroke={INK} strokeWidth={1.6} />
          ))}
        </G>
      );
    case 'fence':
      return (
        <G>
          {[-0.25, 0, 0.25].map((d, i) => (
            <Rect key={i} x={cx + d * t - 3} y={by - t * 0.75} width={6} height={t * 0.55} fill="#E8D2A6" stroke={INK} strokeWidth={1.6} />
          ))}
          <Rect x={cx - t * 0.34} y={by - t * 0.6} width={t * 0.68} height={5} fill="#E8D2A6" stroke={INK} strokeWidth={1.4} />
        </G>
      );
    case 'bench':
      return (
        <G>
          <Rect x={cx - t * 0.6} y={by - t * 0.6} width={t * 1.2} height={t * 0.12} rx={3} fill="#C9774E" stroke={INK} strokeWidth={2} />
          <Rect x={cx - t * 0.6} y={by - t * 0.82} width={t * 1.2} height={t * 0.12} rx={3} fill="#C9774E" stroke={INK} strokeWidth={2} />
          <Path d={`M${cx - t * 0.5} ${by - t * 0.48} v${t * 0.3} M${cx + t * 0.5} ${by - t * 0.48} v${t * 0.3}`} stroke={INK} strokeWidth={3} strokeLinecap="round" />
        </G>
      );
    case 'lights':
    case 'lanterns':
    case 'star_lamps':
      return (
        <G>
          <Path d={`M${cx} ${by - t * 0.2} V${by - t * 1.1}`} stroke={INK} strokeWidth={3} strokeLinecap="round" />
          <Circle cx={cx} cy={by - t * 1.15} r={t * 0.22} fill={id === 'star_lamps' ? '#E3F6FC' : '#FFE79A'} opacity={0.7} />
          <Rect x={cx - t * 0.1} y={by - t * 1.28} width={t * 0.2} height={t * 0.24} rx={id === 'lanterns' ? t * 0.1 : 3} fill={id === 'lanterns' ? C.tomato : '#FFE79A'} stroke={INK} strokeWidth={1.8} />
        </G>
      );
    case 'pet_house':
      return (
        <G>
          <Rect x={cx - t * 0.6} y={by - t * 1.1} width={t * 1.2} height={t * 0.8} fill={C.butter} stroke={INK} strokeWidth={2.2} />
          <Path d={`M${cx - t * 0.75} ${by - t * 1.05} L${cx} ${by - t * 1.6} L${cx + t * 0.75} ${by - t * 1.05} Z`} fill={C.tomato} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
          <Path d={`M${cx - t * 0.2} ${by - t * 0.3} v${-t * 0.35} a${t * 0.2} ${t * 0.2} 0 0 1 ${t * 0.4} 0 v${t * 0.35} Z`} fill={INK} />
        </G>
      );
    case 'butterflies':
      return (
        <G>
          {[
            [-0.2, -0.9],
            [0.2, -1.2],
          ].map(([dx, dy], i) => (
            <G key={i}>
              <Ellipse cx={cx + dx * t - 5} cy={by + dy * t} rx={6} ry={8} fill={i ? C.powder : C.butter} stroke={INK} strokeWidth={1.4} />
              <Ellipse cx={cx + dx * t + 5} cy={by + dy * t} rx={6} ry={8} fill={i ? C.powder : C.butter} stroke={INK} strokeWidth={1.4} />
              <Path d={`M${cx + dx * t} ${by + dy * t - 7} v14`} stroke={INK} strokeWidth={2} strokeLinecap="round" />
            </G>
          ))}
        </G>
      );
    case 'fountain':
      return (
        <G>
          <Ellipse cx={cx} cy={by - t * 0.35} rx={t * 0.8 * k * 0.6} ry={t * 0.3} fill="#9FC9E6" stroke={INK} strokeWidth={2.2} />
          <Rect x={cx - t * 0.1} y={by - t * 1.0} width={t * 0.2} height={t * 0.6} fill="#D9CBB4" stroke={INK} strokeWidth={2} />
          <Path
            d={`M${cx} ${by - t * 1.05} q${-t * 0.3} ${-t * 0.2} ${-t * 0.45} ${t * 0.3} M${cx} ${by - t * 1.05} q${t * 0.3} ${-t * 0.2} ${t * 0.45} ${t * 0.3}`}
            stroke="#5FA4D6"
            strokeWidth={2.4}
            fill="none"
            strokeLinecap="round"
          />
        </G>
      );
    case 'pond':
    case 'koi_pond':
      return (
        <G>
          <Ellipse cx={cx} cy={by - t * 0.5} rx={t * 0.5 * w} ry={t * 0.3 * h} fill="#9FC9E6" stroke={INK} strokeWidth={2.2} />
          <Ellipse cx={cx - t * 0.4} cy={by - t * 0.55} rx={t * 0.18} ry={t * 0.07} fill={LEAF} stroke={INK} strokeWidth={1.4} />
          {id === 'koi_pond' ? <Ellipse cx={cx + t * 0.3} cy={by - t * 0.45} rx={t * 0.12} ry={t * 0.05} fill="#F0712C" stroke={INK} strokeWidth={1.2} /> : null}
        </G>
      );
    case 'hammock':
      return (
        <G>
          <Path d={`M${cx - t * 0.9} ${by - t * 1.2} V${by - t * 0.1} M${cx + t * 0.9} ${by - t * 1.2} V${by - t * 0.1}`} stroke={SOIL} strokeWidth={5} strokeLinecap="round" />
          <Path d={`M${cx - t * 0.9} ${by - t * 0.95} Q${cx} ${by - t * 0.2} ${cx + t * 0.9} ${by - t * 0.95}`} stroke={INK} strokeWidth={2} fill={C.powder} />
        </G>
      );
    case 'gazebo':
      return (
        <G>
          <Path d={`M${cx - t * 1.1} ${by - t * 0.4} V${by - t * 1.5} M${cx + t * 1.1} ${by - t * 0.4} V${by - t * 1.5}`} stroke={INK} strokeWidth={3} />
          <Path d={`M${cx - t * 1.4} ${by - t * 1.5} L${cx} ${by - t * 2.3} L${cx + t * 1.4} ${by - t * 1.5} Z`} fill={C.lavender} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
          <Ellipse cx={cx} cy={by - t * 0.4} rx={t * 1.2} ry={t * 0.35} fill="#E8D2A6" stroke={INK} strokeWidth={2} />
        </G>
      );
    case 'rose_arch':
      return (
        <G>
          <Path d={`M${cx - t * 0.6} ${by - t * 0.2} V${by - t * 1.1} a${t * 0.6} ${t * 0.6} 0 0 1 ${t * 1.2} 0 V${by - t * 0.2}`} stroke={LEAF} strokeWidth={6} fill="none" />
          {[0, 1, 2, 3, 4].map((i) => (
            <Circle key={i} cx={cx - t * 0.6 + i * t * 0.3} cy={by - t * 1.2 - Math.sin((i / 4) * Math.PI) * t * 0.5} r={5} fill="#C8323C" stroke={INK} strokeWidth={1.2} />
          ))}
        </G>
      );
    case 'xmas_tree':
      return <Path d={`M${cx} ${by - t * 1.3} L${cx + t * 0.4} ${by - t * 0.3} L${cx - t * 0.4} ${by - t * 0.3} Z`} fill={LEAF} stroke={INK} strokeWidth={2} strokeLinejoin="round" />;
    case 'pumpkins':
      return <Ellipse cx={cx} cy={by - t * 0.3} rx={t * 0.28} ry={t * 0.2} fill="#F0712C" stroke={INK} strokeWidth={2} />;
    case 'heart_balloons':
      return (
        <G>
          <Path d={`M${cx} ${by - t * 0.2} V${by - t * 0.9}`} stroke={INK} strokeWidth={1.4} />
          <Path d={heart(cx, by - t * 1.05, t * 0.18)} fill={C.tomato} stroke={INK} strokeWidth={1.6} />
        </G>
      );
    default:
      return <Circle cx={cx} cy={by - t * 0.3} r={t * 0.2} fill={C.butter} stroke={INK} strokeWidth={2} />;
  }
}

/** Drzewo związku — wygląd zależy od etapu (0–9). Zawieszki w miejscach `slots`. */
export function TreeArt({ stage, cx, by, s }: { stage: number; cx: number; by: number; s: number }) {
  const g = Math.min(1, 0.25 + stage * 0.085);
  const H = s * g;
  const parts: React.ReactNode[] = [];
  parts.push(<Ellipse key="mound" cx={cx} cy={by} rx={s * 0.28} ry={s * 0.06} fill="#8BBF6A" stroke={INK} strokeWidth={2} />);
  if (stage === 0) {
    parts.push(<Ellipse key="seed" cx={cx} cy={by - 6} rx={s * 0.05} ry={s * 0.035} fill={SOIL} stroke={INK} strokeWidth={1.6} />);
    return <G>{parts}</G>;
  }
  if (stage === 1) {
    parts.push(<Path key="sp" d={`M${cx} ${by} V${by - s * 0.12}`} stroke={INK} strokeWidth={2.2} />);
    parts.push(<Leaf key="a" x={cx} y={by - s * 0.12} len={s * 0.08} ang={-30} />);
    parts.push(<Leaf key="b" x={cx} y={by - s * 0.12} len={s * 0.08} ang={-150} />);
    return <G>{parts}</G>;
  }
  const tw = s * (0.022 + stage * 0.005);
  const trunk = `M${cx - tw} ${by} C${cx - tw} ${by - H * 0.4} ${cx - tw * 0.5} ${by - H * 0.6} ${cx - tw * 0.3} ${by - H * 0.7} L${cx + tw * 0.3} ${by - H * 0.7} C${cx + tw * 0.5} ${by - H * 0.6} ${cx + tw} ${by - H * 0.4} ${cx + tw} ${by} Z`;
  parts.push(<Path key="trunk" d={trunk} fill={SOIL} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />);
  if (stage >= 2) {
    const r = H * 0.4;
    const crown = stage >= 9 ? '#E9C24A' : stage >= 5 ? '#6FAF5E' : LEAF2;
    const blobs: [number, number, number][] =
      stage <= 2
        ? [[0, -0.85, 0.7]]
        : [
            [-0.55, -0.7, 0.75],
            [0.55, -0.7, 0.75],
            [0, -1.05, 0.85],
            ...(stage >= 6
              ? ([
                  [-0.9, -0.45, 0.6],
                  [0.9, -0.45, 0.6],
                ] as [number, number, number][])
              : []),
          ];
    blobs.forEach(([dx, dy, k], i) => parts.push(<Path key={'cr' + i} d={brushBlob(cx + dx * r, by - H * 0.7 + dy * r, r * k, i + stage)} fill={crown} stroke={INK} strokeWidth={2.2} />));
    if (stage >= 5) {
      const rr = rng(11);
      for (let i = 0; i < 6 + stage; i++)
        parts.push(<Circle key={'bl' + i} cx={cx + (rr() - 0.5) * r * 2.4} cy={by - H * 0.7 - r * 0.9 + (rr() - 0.5) * r * 1.2} r={s * 0.014} fill={stage >= 9 ? C.white : '#F6B9CF'} stroke={INK} strokeWidth={1} />);
    }
    if (stage >= 7) {
      // girlanda świateł (3 lata+)
      parts.push(<Path key="garland" d={`M${cx - r * 1.1} ${by - H * 0.75} Q${cx} ${by - H * 0.55} ${cx + r * 1.1} ${by - H * 0.75}`} stroke={INK} strokeWidth={1.2} fill="none" />);
      for (let i = 0; i < 7; i++) parts.push(<Circle key={'g' + i} cx={cx - r * 1.1 + i * ((r * 2.2) / 6)} cy={by - H * 0.75 + Math.sin((i / 6) * Math.PI) * H * 0.1} r={3} fill="#FFE79A" stroke={INK} strokeWidth={1} />);
    }
  }
  return <G>{parts}</G>;
}

function brushBlob(cx: number, cy: number, r: number, seed: number) {
  const rr = rng(seed);
  const pts: P[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const k = 1 + (rr() - 0.5) * 0.12;
    pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * 0.86 * k]);
  }
  return ln(pts) + ' Z';
}

/** Pozycje zawieszek na koronie drzewa (w jednostkach względnych). */
export function ornamentSpots(n: number): [number, number][] {
  const rr = rng(23);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / Math.max(1, n)) * Math.PI * 2 + rr() * 0.4;
    const d = 0.35 + (i % 3) * 0.22;
    return [Math.cos(a) * d, -0.8 + Math.sin(a) * d * 0.7];
  });
}

export { brush };
