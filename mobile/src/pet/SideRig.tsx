// Pies i kot z profilu — do chodu i biegu. Osobna anatomia dla każdego gatunku (pies: dłuższy pysk,
// cięższy tułów, uszy opadające/stojące; kot: okrągła głowa z krótkim noskiem, smuklejszy tułów, długi
// ogon w kształcie S, wąsy). Kończyny mają dwa odcinki (udo/ramię + podudzie) i stopę; cykl kroku:
//  - stęp: kolejność boczna (TL → PL → TP → PP), ciało lekko się buja,
//  - bieg/galop: pary łap prawie razem, ciało rozciąga się i ściska, unosi się nad ziemię.
// Bliższe łapy są przed tułowiem, dalsze za nim (w cieniu). Kierunek odwraca facing w transformacji.
import { memo, useId } from 'react';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path } from 'react-native-svg';

import { fur, FUR, INK, IRIS, MOUTH, NOSE, TONGUE } from './palette';
import { Blush, Brow, Dirt, Drops, Eye, rot, SW, Tuft } from './parts';
import { BUILD, type RigProps, type Species } from './types';
import { BodyTrim, Shoe, WearBehind, WearBody, WearBow, WearFace, WearHead, WearHeadBack, WearNeck, WearOver, type WearGeo } from './wear';

const GROUND = 284;
const TAU = Math.PI * 2;
const f1 = (n: number) => n.toFixed(1);

type Seg = { x: number; y: number };
const step = (o: Seg, len: number, deg: number): Seg => ({ x: o.x + len * Math.sin((deg * Math.PI) / 180), y: o.y + len * Math.cos((deg * Math.PI) / 180) });

/** Kończyna jako gruba „kapsuła” z konturem: biodro → kolano → stopa. */
function Limb({ pts, w, color, paw, pawColor, shoe }: { pts: Seg[]; w: number; color: string; paw: number; pawColor: string; shoe?: string }) {
  const d = 'M ' + pts.map((p) => `${f1(p.x)} ${f1(p.y)}`).join(' L ');
  const foot = pts[pts.length - 1];
  return (
    <G>
      <Path d={d} stroke={INK} strokeWidth={w + SW * 2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d={d} stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {shoe ? <Shoe id={shoe} x={foot.x} y={foot.y} w={paw} profile /> : <Ellipse cx={foot.x + paw * 0.35} cy={foot.y + 1} rx={paw} ry={paw * 0.58} fill={pawColor} stroke={INK} strokeWidth={SW - 0.6} />}
    </G>
  );
}

// plamy brudu w widoku z boku (te same indeksy co w widoku z przodu: 0–5 głowa, reszta ciało i łapy)
const SIDE_DIRT = (hx: number, hy: number, R: number, x1: number, x2: number, cy: number, h: number): [number, number, number][] => [
  [hx - R * 0.3, hy - R * 0.55, 8], [hx + R * 0.15, hy - R * 0.75, 7], [hx - R * 0.6, hy - R * 0.1, 7], [hx + R * 0.2, hy + R * 0.45, 6], [hx - R * 0.2, hy + R * 0.35, 6], [hx + R * 0.9, hy + R * 0.3, 5],
  [x2 - 14, cy - h * 0.4, 9], [x2 - 26, cy + h * 0.5, 8], [(x1 + x2) / 2, cy + h * 0.6, 10], [x1 + 18, cy + h * 0.3, 9], [x1 + 30, cy - h * 0.5, 9], [(x1 + x2) / 2 + 12, cy - h * 0.6, 8],
  [x1 + 6, GROUND - 14, 7], [x2 - 6, GROUND - 14, 7], [x1 + 22, GROUND - 26, 6], [x2 - 20, GROUND - 26, 6], [(x1 + x2) / 2 - 16, cy, 7], [(x1 + x2) / 2 + 24, cy + h * 0.2, 7],
];

function SideRigImpl({ species, pose: p, look, stage, dirt, outfit = {}, size, name }: RigProps & { species: Species }) {
  const id = 's' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const cat = species === 'cat';
  const b = BUILD[stage];
  const pat = look.pattern ?? 'solid';
  const calico = cat && pat === 'calico';
  const tux = cat && pat === 'tuxedo';
  const f = calico ? FUR.white : tux ? FUR.black : fur(look.fur ?? (cat ? 'ginger' : 'honey'));
  const patchA = calico ? fur(look.fur === 'white' ? 'ginger' : look.fur).fill : f.patch;
  const iris = IRIS[look.eyes ?? (cat ? 'green' : 'ink')] ?? INK;
  const nose = NOSE[look.nose ?? (cat ? 'pink' : 'ink')] ?? INK;
  const white = FUR.white.fill;
  const sockC = pat === 'socks' || tux ? white : f.fill;

  // --- cykl kroku ---
  const run = p.run > 0.5;
  const ph = p.gait;
  const s1 = Math.sin(TAU * ph);
  const bob = run ? -12 * Math.max(0, s1) * b.leg : -2.6 * Math.abs(Math.sin(TAU * ph * 2));
  const pitch = run ? 7 * s1 : 0;
  const stretch = run ? 1 + 0.07 * Math.cos(TAU * ph) : 1;
  const amp = run ? 40 : 24;
  const OFF = run ? { BL: 0, BR: 0.1, FL: 0.45, FR: 0.55 } : { BL: 0, FL: 0.25, BR: 0.5, FR: 0.75 };

  // --- wymiary ---
  const up = (cat ? 29 : 30) * b.leg + (cat ? 25 : 30) * b.body * 0.45;
  const lo = (cat ? 32 : 30) * b.leg;
  const lw = (cat ? 12 : 15) * Math.sqrt(b.body);
  const L = (cat ? 112 : 104) * b.body * stretch;
  const h = (cat ? 25 : 30) * b.body;
  const hipY = GROUND - 7 - (up + lo) * 0.97 + h * 0.45; // dolna krawędź tułowia (nasada nóg jest wyżej, pod tułowiem)
  const cy = hipY - h * 0.35;
  const x1 = 150 - L / 2 - 6;
  const x2 = 150 + L / 2 - 6;
  const R = (cat ? 39 : 38) * b.head;
  const hx = x2 + R * (cat ? 0.45 : 0.55);
  const hy = cy - h - R * (cat ? 0.55 : 0.5) - (run ? 4 : 0) - bob * 0.25;

  const leg = (k: 'FL' | 'FR' | 'BL' | 'BR') => {
    const ang = amp * Math.sin(TAU * (ph + OFF[k]));
    const lift = Math.max(0, Math.cos(TAU * (ph + OFF[k])));
    const front = k[0] === 'F';
    const near = k[1] === 'L';
    const hip: Seg = { x: front ? x2 - h * 0.7 + (near ? 0 : 6) : x1 + h * 0.85 - (near ? 0 : 6), y: hipY - h * 0.45 };
    let pts: Seg[];
    if (front) {
      const knee = step(hip, up, ang);
      pts = [hip, knee, step(knee, lo, ang - 55 * lift)];
    } else {
      const knee = step(hip, up, ang + 22);
      pts = [hip, knee, step(knee, lo, ang - 24 - 30 * lift)];
    }
    // stopa nie wchodzi pod podłogę
    const foot = pts[2];
    if (foot.y > GROUND - 6) pts[2] = { ...foot, y: GROUND - 6 };
    const color = near ? (tux ? white : f.fill) : f.shade;
    const limb = <Limb key={k} pts={pts} w={lw} color={color} paw={lw * 0.78 * b.paw} pawColor={near ? sockC : pat === 'socks' || tux ? '#E3DCCD' : f.shade} shoe={outfit.feet} />;
    return limb;
  };

  // linia uda / łopatki na tułowiu bliższej strony, kołysze się z nogą
  const crease = (k: 'FL' | 'BL') => {
    const ang = amp * Math.sin(TAU * (ph + OFF[k]));
    const front = k === 'FL';
    const cx0 = front ? x2 - h * 0.7 : x1 + h * 0.85;
    const r0 = front ? h * 0.55 : h * 0.85;
    const d = front
      ? `M ${cx0 + r0 * 0.6} ${cy - r0 * 0.1} Q ${cx0 + r0 * 0.7} ${cy + r0 * 0.9} ${cx0 + r0 * 0.2} ${hipY + 4}`
      : `M ${cx0 - r0 * 0.8} ${cy - r0 * 0.5} Q ${cx0 + r0 * 0.4} ${cy - r0 * 1.0} ${cx0 + r0 * 0.75} ${cy + r0 * 0.25} Q ${cx0 + r0 * 0.8} ${hipY - 2} ${cx0 + r0 * 0.4} ${hipY + 6}`;
    return <Path key={'c' + k} d={d} transform={rot(ang * 0.3, cx0, hipY)} stroke={f.shade} strokeWidth={4.5} fill="none" strokeLinecap="round" />;
  };

  // --- tułów ---
  const bodyD = cat
    ? `M ${x1 + h} ${cy - h} C ${x1 + L * 0.45} ${cy - h * 1.15} ${x2 - h} ${cy - h * 1.05} ${x2 - h * 0.4} ${cy - h * 0.85} C ${x2 + h * 0.55} ${cy - h * 0.5} ${x2 + h * 0.4} ${cy + h * 0.9} ${x2 - h * 0.6} ${cy + h * 0.8} C ${x1 + L * 0.55} ${cy + h * 1.15} ${x1 + L * 0.3} ${cy + h * 1.1} ${x1 + h * 0.8} ${cy + h * 0.85} C ${x1 - h * 0.5} ${cy + h * 0.6} ${x1 - h * 0.45} ${cy - h * 0.95} ${x1 + h} ${cy - h} Z`
    : `M ${x1 + h} ${cy - h} L ${x2 - h * 0.8} ${cy - h - 3} C ${x2 + h * 0.45} ${cy - h * 0.9} ${x2 + h * 0.5} ${cy + h * 0.95} ${x2 - h * 0.6} ${cy + h} C ${x1 + L * 0.6} ${cy + h * 0.75} ${x1 + L * 0.35} ${cy + h * 0.9} ${x1 + h} ${cy + h * 0.92} C ${x1 - h * 0.45} ${cy + h} ${x1 - h * 0.5} ${cy - h} ${x1 + h} ${cy - h} Z`;

  // --- głowa ---
  const headD = cat
    ? `M ${hx - R * 0.75} ${hy + R * 0.55} C ${hx - R * 1.1} ${hy + R * 0.1} ${hx - R * 1.0} ${hy - R * 0.95} ${hx} ${hy - R * 0.95} C ${hx + R * 0.75} ${hy - R * 0.95} ${hx + R * 1.05} ${hy - R * 0.45} ${hx + R * 1.02} ${hy - R * 0.12} C ${hx + R * 1.2} ${hy - R * 0.02} ${hx + R * 1.2} ${hy + R * 0.3} ${hx + R * 1.0} ${hy + R * 0.42} C ${hx + R * 0.8} ${hy + R * 0.72} ${hx + R * 0.2} ${hy + R * 0.85} ${hx - R * 0.2} ${hy + R * 0.8} C ${hx - R * 0.45} ${hy + R * 0.76} ${hx - R * 0.62} ${hy + R * 0.66} ${hx - R * 0.75} ${hy + R * 0.55} Z`
    : `M ${hx - R * 0.7} ${hy + R * 0.6} C ${hx - R * 1.1} ${hy + R * 0.1} ${hx - R * 0.9} ${hy - R} ${hx} ${hy - R} C ${hx + R * 0.7} ${hy - R} ${hx + R * 0.95} ${hy - R * 0.55} ${hx + R * 0.95} ${hy - R * 0.22} L ${hx + R * 1.62 * b.muzzle} ${hy - R * 0.1} C ${hx + R * 1.88 * b.muzzle} ${hy - R * 0.06} ${hx + R * 1.88 * b.muzzle} ${hy + R * 0.38} ${hx + R * 1.6 * b.muzzle} ${hy + R * 0.42} L ${hx + R * 0.95} ${hy + R * 0.62} C ${hx + R * 0.4} ${hy + R * 0.82} ${hx - R * 0.3} ${hy + R * 0.86} ${hx - R * 0.7} ${hy + R * 0.6} Z`;
  const tipX = cat ? hx + R * 1.14 : hx + R * 1.8 * b.muzzle;
  const eyeX = hx + R * (cat ? 0.5 : 0.42);
  const eyeY = hy - R * (cat ? 0.12 : 0.24);
  const erx = (cat ? 10 : 9.5) * b.eye;
  const ery = (cat ? 12 : 11) * b.eye;
  const mouthOpen = Math.max(p.mouth, p.chew * 0.55);

  // --- uszy ---
  const earKind = look.ears ?? (cat ? 'pointy' : 'floppy');
  const ear = (near: boolean) => {
    const tone = near ? (calico ? patchA : pat === 'mask' || (pat === 'patch_eye' && !near) ? f.patch : cat ? f.fill : f.shade) : f.shade;
    const a = (near ? p.earL : p.earR) + (run ? -18 : 0);
    if (cat) {
      const bx = near ? hx + R * 0.12 : hx - R * 0.42;
      const by = hy - R * 0.72;
      const tall = earKind === 'round' ? 0.62 : earKind === 'folded' ? 0.45 : 0.82;
      const d = earKind === 'round'
        ? `M ${-R * 0.34} 0 C ${-R * 0.34} ${-R * tall} ${R * 0.34} ${-R * tall} ${R * 0.34} 0 Z`
        : `M ${-R * 0.34} 0 L ${-R * 0.04} ${-R * tall} Q ${R * 0.02} ${-R * (tall + 0.06)} ${R * 0.08} ${-R * tall} L ${R * 0.34} 0 Z`;
      return (
        <G transform={`translate(${bx} ${by}) ${rot(a, 0, 0)}`}>
          <Path d={d} fill={tone} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          {near ? <Path d={`M ${-R * 0.18} -2 L ${-R * 0.02} ${-R * tall * 0.62} L ${R * 0.16} -2 Z`} fill="#F4A9A0" /> : null}
          {earKind === 'folded' ? <Path d={`M ${-R * 0.12} ${-R * tall} q ${R * 0.3} 0 ${R * 0.36} ${R * 0.24}`} stroke={INK} strokeWidth={SW - 1} fill="none" strokeLinecap="round" /> : null}
        </G>
      );
    }
    if (earKind === 'floppy') {
      if (!near) return null;
      const flap = run ? -24 * Math.max(0, s1) : 0;
      return (
        <G transform={`translate(${hx - R * 0.18} ${hy - R * 0.78}) ${rot(a * 0.6 + flap, 0, 0)}`}>
          <Path d={`M ${-R * 0.18} 0 C ${-R * 0.55} ${R * 0.05} ${-R * 0.62} ${R * 0.8} ${-R * 0.42} ${R * 1.12} C ${-R * 0.3} ${R * 1.3} ${-R * 0.02} ${R * 1.25} ${R * 0.04} ${R * 1.0} C ${R * 0.12} ${R * 0.6} ${R * 0.2} ${R * 0.15} ${R * 0.12} 0 Z`} fill={tone} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
        </G>
      );
    }
    const bx = near ? hx - R * 0.08 : hx - R * 0.42;
    const tall = earKind === 'half' ? 0.85 : 1.15;
    return (
      <G transform={`translate(${bx} ${hy - R * 0.74}) ${rot(a - 8, 0, 0)}`}>
        <Path d={`M ${-R * 0.3} 0 C ${-R * 0.32} ${-R * 0.5} ${-R * 0.2} ${-R * tall} ${-R * 0.02} ${-R * tall} C ${R * 0.14} ${-R * (tall - 0.2)} ${R * 0.28} ${-R * 0.4} ${R * 0.3} 0 Z`} fill={tone} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
        {near ? <Path d={`M ${-R * 0.15} -2 C ${-R * 0.15} ${-R * 0.4} ${-R * 0.08} ${-R * (tall - 0.3)} ${-R * 0.02} ${-R * (tall - 0.25)} C ${R * 0.08} ${-R * 0.5} ${R * 0.14} ${-R * 0.3} ${R * 0.15} -2 Z`} fill="#F4A9A0" /> : null}
        {earKind === 'half' ? <Path d={`M ${-R * 0.16} ${-R * 0.66} Q ${R * 0.05} ${-R * 0.92} ${R * 0.3} ${-R * 0.55} L ${R * 0.12} ${-R * 0.5} Z`} fill={tone} stroke={INK} strokeWidth={SW - 1} strokeLinejoin="round" /> : null}
      </G>
    );
  };

  // --- ogon ---
  const tailKind = look.tail ?? (cat ? 'long' : 'curl');
  const wag = p.tail;
  const tail = () => {
    const base = { x: x1 + h * 0.35, y: cy - h * 0.55 };
    const kt = b.tail;
    const color = calico ? FUR.black.fill : pat === 'saddle' ? f.patch : f.fill;
    let d: string;
    let w: number;
    if (cat) {
      const len = tailKind === 'short' ? 0.45 : 1;
      d = `M 0 0 C ${-24 * kt} ${-6 * kt} ${-40 * kt * len} ${-26 * kt * len} ${-36 * kt * len} ${-60 * kt * len} C ${-33 * kt * len} ${-80 * kt * len} ${-16 * kt * len} ${-90 * kt * len} ${-8 * kt * len} ${-98 * kt * len}`;
      w = (tailKind === 'fluffy' ? 17 : 10) * kt;
    } else if (tailKind === 'curl') {
      d = `M 0 0 C ${-16 * kt} ${-8 * kt} ${-26 * kt} ${-30 * kt} ${-14 * kt} ${-44 * kt} C ${-4 * kt} ${-54 * kt} ${10 * kt} ${-44 * kt} ${2 * kt} ${-34 * kt}`;
      w = 13 * kt;
    } else if (tailKind === 'short') {
      d = `M 0 0 C ${-8 * kt} ${-6 * kt} ${-14 * kt} ${-14 * kt} ${-16 * kt} ${-24 * kt}`;
      w = 13 * kt;
    } else {
      d = `M 0 0 C ${-22 * kt} ${-4 * kt} ${-38 * kt} ${-20 * kt} ${-46 * kt} ${-50 * kt}`;
      w = (tailKind === 'fluffy' ? 20 : 12) * kt;
    }
    const lift = run ? 16 : 0;
    return (
      <G transform={`translate(${base.x} ${base.y}) ${rot(-wag * 0.5 - lift, 0, 0)}`}>
        <Path d={d} stroke={INK} strokeWidth={w + SW * 2} strokeLinecap="round" fill="none" />
        <Path d={d} stroke={color} strokeWidth={w} strokeLinecap="round" fill="none" />
        {cat && pat === 'tabby' ? <Path d={d} stroke={f.patch} strokeWidth={w} strokeDasharray={`4 9`} fill="none" /> : null}
        {tux ? <Circle cx={(cat ? -8 : 0) * kt} cy={(cat ? -98 : 0) * kt} r={w * 0.48} fill={white} /> : null}
      </G>
    );
  };

  const sc = b.size;
  const neckA = { x: x2 - h * 0.55, y: cy - h * 0.35 };
  const neckB = { x: hx - R * 0.15, y: hy + R * 0.25 };
  const neckD = `M ${f1(neckA.x)} ${f1(neckA.y)} L ${f1(neckB.x)} ${f1(neckB.y)}`;
  const neckW = (cat ? 26 : 32) * b.body;
  const spots = SIDE_DIRT(hx, hy, R, x1, x2, cy, h);
  const wetDim = p.wet * 0.28;
  const nmx = (neckA.x + neckB.x) / 2;
  const nmy = (neckA.y + neckB.y) / 2;
  const wg: WearGeo = {
    profile: true,
    head: { cx: hx, cy: hy, top: hy - R * (cat ? 0.95 : 1), w: R },
    eyes: { pts: [[eyeX, eyeY]], r: erx },
    neck: { cx: nmx + 3, cy: nmy, w: neckW / 2 + 4 },
    body: { x1, x2, top: cy - h, bot: cy + h },
    back: { x: x1 + L * 0.48, y: cy - h, w: h },
    initial: name?.[0]?.toUpperCase(),
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 300 300">
      <G transform={`translate(${150 + p.x} ${GROUND + p.y}) scale(${sc * p.facing * p.squashX} ${sc * p.squashY}) translate(-150 ${-GROUND})`}>
        <Ellipse cx={150} cy={GROUND + 2} rx={(L * 0.62 + 30) * Math.max(0.55, 1 + bob / 60)} ry={9} fill={INK} opacity={0.12} />
        <G transform={`translate(0 ${bob}) ${rot(-pitch, 150, cy)}`}>
          {tail()}
          <WearBehind outfit={outfit} g={wg} />
          {leg('BR')}
          {leg('FR')}
          {leg('BL')}
          {leg('FL')}
          {/* szyja (kontur), tułów, szyja (wypełnienie zakrywa szew) */}
          <Path d={neckD} stroke={INK} strokeWidth={neckW + SW * 2} strokeLinecap="round" fill="none" />
          <Defs>
            <ClipPath id={`${id}b`}>
              <Path d={bodyD} />
            </ClipPath>
            <ClipPath id={`${id}h`}>
              <Path d={headD} />
            </ClipPath>
          </Defs>
          <Path d={bodyD} fill={f.fill} />
          <G clipPath={`url(#${id}b)`}>
            <Ellipse cx={(x1 + x2) / 2 + 8} cy={cy + h * 1.05} rx={L * 0.42} ry={h * 0.55} fill={tux ? white : f.light} />
            {pat === 'saddle' ? <Ellipse cx={(x1 + x2) / 2 - 6} cy={cy - h * 0.9} rx={L * 0.38} ry={h * 0.75} fill={f.patch} /> : null}
            {pat === 'spots' ? (
              <G fill={f.patch}>
                <Ellipse cx={x1 + L * 0.3} cy={cy - h * 0.2} rx={11} ry={8} />
                <Ellipse cx={x1 + L * 0.65} cy={cy + h * 0.1} rx={9} ry={7} />
              </G>
            ) : null}
            {calico ? (
              <G>
                <Ellipse cx={x1 + L * 0.28} cy={cy - h * 0.55} rx={L * 0.2} ry={h * 0.7} fill={patchA} />
                <Ellipse cx={x1 + L * 0.68} cy={cy - h * 0.7} rx={L * 0.16} ry={h * 0.55} fill={FUR.black.fill} />
              </G>
            ) : null}
            {pat === 'patches' ? <Ellipse cx={x1 + L * 0.5} cy={cy - h * 0.3} rx={L * 0.2} ry={h * 0.6} fill={white} /> : null}
            {cat && pat === 'tabby'
              ? [0.22, 0.38, 0.54, 0.7].map((k) => (
                  <Path key={k} d={`M ${x1 + L * k} ${cy - h * 1.1} q 6 ${h * 0.5} -2 ${h * 0.9}`} stroke={f.patch} strokeWidth={5} fill="none" strokeLinecap="round" />
                ))
              : null}
            {p.wet > 0.05 ? <Path d={bodyD} fill={INK} opacity={wetDim} /> : null}
          </G>
          <WearBody outfit={outfit} g={wg} clip={`${id}b`} />
          <Path d={bodyD} fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          {outfit.body && outfit.body.startsWith('costume') ? null : crease('BL')}
          {outfit.body && outfit.body.startsWith('costume') ? null : crease('FL')}
          <BodyTrim outfit={outfit} g={wg} />
          <Path d={neckD} stroke={tux ? FUR.black.fill : f.fill} strokeWidth={neckW} strokeLinecap="round" fill="none" />
          {tux ? <Path d={`M ${neckA.x + 6} ${neckA.y + 10} L ${neckB.x + 6} ${neckB.y + 4}`} stroke={white} strokeWidth={neckW * 0.4} strokeLinecap="round" /> : null}
          <Dirt spots={spots.slice(6)} dirt={dirt?.slice(6)} />
          <WearOver outfit={outfit} g={wg} />
          <G transform={rot(-38, nmx + 6, nmy + 6)}>
            <WearNeck outfit={outfit} g={wg} />
          </G>
          {/* głowa (lekko kontruje bujanie ciała) */}
          <G transform={`${rot(pitch * 0.6 + p.headRot * 0.3, hx, hy + R * 0.5)} translate(0 ${-bob * 0.2})`}>
            {ear(false)}
            <WearHeadBack outfit={outfit} g={wg} />
            <Path d={headD} fill={tux ? FUR.black.fill : f.fill} />
            <G clipPath={`url(#${id}h)`}>
              {cat ? (
                <G>
                  {calico ? <Ellipse cx={hx - R * 0.5} cy={hy - R * 0.5} rx={R * 0.7} ry={R * 0.6} fill={patchA} /> : null}
                  {tux ? <Ellipse cx={hx + R * 0.85} cy={hy + R * 0.4} rx={R * 0.55} ry={R * 0.4} fill={white} /> : null}
                  {pat === 'tabby' ? <Path d={`M ${hx - R * 0.1} ${hy - R} l 3 ${R * 0.35} M ${hx + R * 0.15} ${hy - R} l 1 ${R * 0.3}`} stroke={f.patch} strokeWidth={4} strokeLinecap="round" /> : null}
                  <Ellipse cx={hx + R * 0.85} cy={hy + R * 0.32} rx={R * 0.32} ry={R * 0.22} fill={tux ? white : f.light} />
                </G>
              ) : (
                <G>
                  {pat === 'patch_eye' ? <Ellipse cx={eyeX} cy={eyeY - 2} rx={R * 0.4} ry={R * 0.42} fill={f.patch} /> : null}
                  {pat === 'mask' ? <Path d={`M ${hx - R} ${eyeY - R * 0.45} L ${hx + R * 1.1} ${eyeY - R * 0.35} L ${hx + R * 1.1} ${eyeY + R * 0.25} L ${hx - R} ${eyeY + R * 0.25} Z`} fill={f.patch} /> : null}
                  <Ellipse cx={hx + R * 1.3 * b.muzzle} cy={hy + R * 0.26} rx={R * 0.55 * b.muzzle} ry={R * 0.32} fill={f.light} />
                  {b.grey > 0 ? <Ellipse cx={hx + R * 1.3} cy={hy + R * 0.32} rx={R * 0.42} ry={R * 0.22} fill="#FFFFFF" opacity={0.55} /> : null}
                </G>
              )}
              <Ellipse cx={hx - R * 0.2} cy={hy + R * 0.85} rx={R * 0.8} ry={R * 0.2} fill={f.shade} opacity={0.5} />
              {p.wet > 0.05 ? <Path d={headD} fill={INK} opacity={wetDim} /> : null}
            </G>
            <Path d={headD} fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
            {ear(true)}
            {!outfit.head ? <Tuft x={hx - R * 0.1} y={hy - R * 0.96} n={b.tuft} fill={calico ? patchA : tux ? FUR.black.fill : f.fill} s={0.9} /> : null}
            <Dirt spots={spots.slice(0, 6)} dirt={dirt?.slice(0, 6)} />
            <Eye id={`${id}e`} cx={eyeX} cy={eyeY} rx={erx} ry={ery} gazeX={Math.max(0.35, p.gazeX * p.facing)} gazeY={p.gazeY} lid={Math.max(p.lid, b.droop)} sparkle={b.sparkle} happy={p.lidHappy} pupil={p.pupil} iris={iris} lidColor={pat === 'patch_eye' ? f.patch : calico ? patchA : tux ? FUR.black.fill : f.fill} slit={cat} />
            <Brow cx={eyeX} cy={eyeY - ery - 8} w={8} brow={p.brow} side={1} grey={b.grey} />
            <Blush cx={hx + R * (cat ? 0.62 : 0.7)} cy={hy + R * 0.38} r={8} a={p.blush} />
            {/* pyszczek */}
            {mouthOpen > 0.08 ? (
              <Path d={`M ${tipX - R * 0.12} ${hy + R * (cat ? 0.3 : 0.4)} L ${hx + R * (cat ? 0.7 : 1.0)} ${hy + R * (cat ? 0.42 : 0.55)} L ${tipX - R * 0.2} ${hy + R * (cat ? 0.38 : 0.45) + 16 * mouthOpen} Z`} fill={MOUTH} stroke={INK} strokeWidth={SW - 1.2} strokeLinejoin="round" />
            ) : null}
            {p.tongue > 0.1 && !cat ? (
              <Path d={`M ${hx + R * 1.18} ${hy + R * 0.44} q -1 ${16 * p.tongue} 6 ${18 * p.tongue} q 8 0 6 ${-18 * p.tongue} Z`} fill={TONGUE} stroke={INK} strokeWidth={SW - 1.4} strokeLinejoin="round" />
            ) : null}
            <Path d={cat ? `M ${tipX - 2} ${hy + R * 0.12} q -2 ${R * 0.14} ${-R * 0.18} ${R * 0.2} q ${-R * 0.12} 0 ${-R * 0.2} ${-R * 0.1}` : `M ${tipX - R * 0.08} ${hy + R * 0.3} Q ${hx + R * 1.2} ${hy + R * (0.48 + p.smile * 0.06)} ${hx + R * 0.98} ${hy + R * (0.36 - p.smile * 0.08)}`} stroke={INK} strokeWidth={SW - 0.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            {/* nos */}
            {cat ? (
              <Path d={`M ${tipX - 6} ${hy - R * 0.04} L ${tipX + 2} ${hy - R * 0.06} L ${tipX - 1} ${hy + R * 0.1} Z`} fill={nose} stroke={INK} strokeWidth={SW - 1.6} strokeLinejoin="round" />
            ) : (
              <G>
                <Ellipse cx={tipX - 3} cy={hy + R * 0.02} rx={7 * b.muzzle} ry={6 * b.muzzle} fill={nose} stroke={INK} strokeWidth={SW - 1.4} />
                <Ellipse cx={tipX - 5} cy={hy - R * 0.04} rx={2.6} ry={1.6} fill="#FFFFFF" opacity={0.85} />
              </G>
            )}
            {cat && look.whiskers !== 'none' ? (
              <Path d={`M ${hx + R * 0.86} ${hy + R * 0.22} l ${R * 0.75} ${-R * 0.12} M ${hx + R * 0.86} ${hy + R * 0.3} l ${R * 0.78} ${R * 0.04} M ${hx + R * 0.84} ${hy + R * 0.38} l ${R * 0.7} ${R * 0.2}`} stroke={look.whiskers === 'ink' ? INK : '#FFFFFF'} strokeWidth={2} strokeLinecap="round" />
            ) : null}
            <WearFace outfit={outfit} g={wg} />
            <WearHead outfit={outfit} g={wg} />
            {outfit.bow ? <WearBow id={outfit.bow} x={hx + R * 0.1} y={hy - R * 0.92} s={0.9} /> : null}
            <Drops wet={p.wet} x={hx} y={hy + R * 0.9} w={R * 1.6} />
          </G>
        </G>
      </G>
    </Svg>
  );
}

export const SideRig = memo(SideRigImpl, (a, b) => a.pose === b.pose && a.look === b.look && a.stage === b.stage && a.dirt === b.dirt && a.outfit === b.outfit && a.size === b.size && a.species === b.species && a.name === b.name);
