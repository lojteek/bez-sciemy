// Pies — autorska postać w widoku z przodu (3/4 przy obrocie głowy). Każda część jest osobną warstwą
// sterowaną pozą: głowa, uszy, oczy, powieki, brwi, pyszczek, język, cztery łapy, ogon, akcesoria.
// Kolejność warstw: ogon → tylne łapy → tułów → przednie łapy → obroża → głowa.
import { memo, useId } from 'react';
import Svg, { ClipPath, Defs, Ellipse, G, Path } from 'react-native-svg';

import { fur, INK, IRIS, MOUTH, NOSE, TONGUE } from './palette';
import { Blush, Brow, Dirt, Drops, Eye, rot, SW, Zz, Ruff, Tuft } from './parts';
import { BUILD, type Pose, type RigProps } from './types';
import { BodyTrim, Shoe, WearBehind, WearBody, WearBow, WearFace, WearHead, WearHeadBack, WearNeck, type WearGeo } from './wear';

const GROUND = 284;

// plamy brudu na sylwetce siedzącego psa (x, y, r) — wspólne z łazienką (pomiar pokrycia)
export const DOG_DIRT: [number, number, number][] = [
  [118, 92, 9], [182, 96, 8], [150, 72, 8], [104, 128, 7], [198, 130, 7], [150, 150, 6],
  [126, 186, 9], [174, 190, 9], [150, 220, 10], [112, 232, 9], [188, 236, 9], [140, 254, 8],
  [96, 258, 9], [204, 260, 9], [124, 272, 7], [176, 272, 7], [150, 194, 7], [162, 246, 7],
];

function earPath(kind: string, s: number) {
  if (kind === 'up') return `M ${-15 * s} 6 C ${-16 * s} ${-18 * s} ${-12 * s} ${-40 * s} ${-2 * s} ${-50 * s} C ${8 * s} ${-42 * s} ${15 * s} ${-18 * s} ${15 * s} 6 Z`;
  if (kind === 'half') return `M ${-15 * s} 6 C ${-16 * s} ${-14 * s} ${-10 * s} ${-32 * s} ${0} ${-36 * s} C ${10 * s} ${-34 * s} ${15 * s} ${-14 * s} ${15 * s} 6 Z`;
  // opadające: miękki płat z zaokrągloną nasadą, zwisający wzdłuż policzka
  return `M ${2 * s} ${-12 * s} C ${-12 * s} ${-14 * s} ${-26 * s} ${-4 * s} ${-31 * s} ${16 * s} C ${-38 * s} ${42 * s} ${-32 * s} ${66 * s} ${-19 * s} ${71 * s} C ${-7 * s} ${75 * s} ${3 * s} ${65 * s} ${7 * s} ${48 * s} C ${12 * s} ${26 * s} ${14 * s} ${-6 * s} ${2 * s} ${-12 * s} Z`;
}

function tailPath(kind: string, s: number) {
  switch (kind) {
    case 'long':
      return `M 0 0 C ${18 * s} ${-6 * s} ${36 * s} ${-26 * s} ${40 * s} ${-56 * s} C ${42 * s} ${-66 * s} ${32 * s} ${-68 * s} ${30 * s} ${-58 * s} C ${26 * s} ${-34 * s} ${14 * s} ${-20 * s} ${-2 * s} ${-12 * s} Z`;
    case 'short':
      return `M 0 0 C ${10 * s} ${-4 * s} ${18 * s} ${-14 * s} ${18 * s} ${-24 * s} C ${18 * s} ${-32 * s} ${6 * s} ${-32 * s} ${6 * s} ${-22 * s} C ${6 * s} ${-14 * s} ${2 * s} ${-12 * s} ${-2 * s} ${-12 * s} Z`;
    case 'fluffy':
      return `M 0 0 C ${16 * s} ${-2 * s} ${42 * s} ${-18 * s} ${46 * s} ${-50 * s} C ${48 * s} ${-70 * s} ${30 * s} ${-78 * s} ${22 * s} ${-62 * s} C ${30 * s} ${-60 * s} ${20 * s} ${-44 * s} ${16 * s} ${-40 * s} C ${12 * s} ${-28 * s} ${4 * s} ${-18 * s} ${-4 * s} ${-14 * s} Z`;
    default: // curl
      return `M 0 0 C ${20 * s} ${-4 * s} ${36 * s} ${-24 * s} ${30 * s} ${-44 * s} C ${24 * s} ${-60 * s} ${4 * s} ${-56 * s} ${6 * s} ${-42 * s} C ${8 * s} ${-34 * s} ${18 * s} ${-36 * s} ${18 * s} ${-28 * s} C ${16 * s} ${-18 * s} ${6 * s} ${-14 * s} ${-2 * s} ${-12 * s} Z`;
  }
}

function Paw({ x, y, w, color, socks, shoe }: { x: number; y: number; w: number; color: string; socks?: string; shoe?: string }) {
  if (shoe) return <Shoe id={shoe} x={x} y={y} w={w} />;
  return (
    <G>
      <Ellipse cx={x} cy={y} rx={w} ry={w * 0.55} fill={socks ?? color} stroke={INK} strokeWidth={SW} />
      <Path d={`M ${x - w * 0.3} ${y - w * 0.1} v ${w * 0.42} M ${x + w * 0.3} ${y - w * 0.1} v ${w * 0.42}`} stroke={INK} strokeWidth={SW - 1.6} strokeLinecap="round" />
    </G>
  );
}

function DogRigImpl({ pose: p, look, stage, dirt, outfit = {}, size, name }: RigProps) {
  const id = 'd' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const b = BUILD[stage];
  const f = fur(look.fur);
  const pat = look.pattern ?? 'solid';
  const socks = pat === 'socks' ? f.light : undefined;
  const iris = IRIS[look.eyes ?? 'ink'] ?? INK;
  const nose = NOSE[look.nose ?? 'ink'] ?? INK;
  const lying = p.posture === 'lie' || p.posture === 'curl';
  const belly = p.posture === 'belly';
  const stand = p.posture === 'stand';
  const hind = p.posture === 'hind';
  const floppy = !look.ears || look.ears === 'floppy';

  // --- układ ciała zależny od postawy i etapu ---
  const bw = 58 * b.body; // pół szerokości dołu tułowia
  const neckY = belly ? 214 : lying ? 214 : stand ? 150 : hind ? 128 : 168 - (b.body - 1) * 26 + (1 - b.leg) * 20;
  const bodyBot = belly ? 262 : lying ? 270 : stand ? 228 : hind ? 252 : 270;
  const legLen = 52 * b.leg;
  const breathY = p.breath * 3.2 * (p.zz > 0.5 ? 1.4 : 1);
  const hw = 60 * b.head;
  const hh = 51 * b.head;
  const hcx = 150 + (lying ? 0 : 0);
  const hcy = belly ? 216 : lying ? 196 - hh * 0.2 : neckY - hh * 0.62;

  const bodyD = lying || belly
    ? `M ${150 - bw * 1.55} ${bodyBot} C ${150 - bw * 1.7} ${bodyBot - 46} ${150 - bw * 0.9} ${neckY - 18} ${150} ${neckY - 16} C ${150 + bw * 0.9} ${neckY - 18} ${150 + bw * 1.7} ${bodyBot - 46} ${150 + bw * 1.55} ${bodyBot} Z`
    : `M ${150 - bw * 0.62} ${neckY - 6} C ${150 - bw * 1.02} ${neckY + 30} ${150 - bw * 1.16} ${bodyBot - 34} ${150 - bw * 0.9} ${bodyBot} L ${150 + bw * 0.9} ${bodyBot} C ${150 + bw * 1.16} ${bodyBot - 34} ${150 + bw * 1.02} ${neckY + 30} ${150 + bw * 0.62} ${neckY - 6} Z`;

  const headD = `M ${hcx - hw} ${hcy + 4} C ${hcx - hw} ${hcy - hh * 0.9} ${hcx - hw * 0.5} ${hcy - hh * 1.05} ${hcx} ${hcy - hh * 1.04} C ${hcx + hw * 0.5} ${hcy - hh * 1.05} ${hcx + hw} ${hcy - hh * 0.9} ${hcx + hw} ${hcy + 4} C ${hcx + hw} ${hcy + hh * 0.82} ${hcx + hw * 0.55} ${hcy + hh} ${hcx} ${hcy + hh} C ${hcx - hw * 0.55} ${hcy + hh} ${hcx - hw} ${hcy + hh * 0.82} ${hcx - hw} ${hcy + 4} Z`;

  const eyeRx = 13 * b.eye;
  const eyeRy = 15 * b.eye;
  const eyeY = hcy - hh * 0.12;
  const eyeDX = hw * 0.4;
  const mz = b.muzzle;
  const mzY = hcy + hh * 0.42;
  const noseY = mzY - 10 * mz;
  const tailBase: [number, number] = lying || belly ? [150 + bw * 1.4, bodyBot - 14] : stand ? [150 + bw * 0.95, neckY + 26] : [150 + bw * 0.88, bodyBot - 10];
  const tailRot = (lying || belly ? 40 : stand ? -20 : 0) + p.tail;

  const sc = b.size; // viewBox skaluje do size
  const wetDim = p.wet * 0.28;
  const tufts = p.fluff > 0.2;

  // łapy przednie: z barku w dół; obrót do „daj łapę”, piątki, kopania
  const shoulderY = neckY + 20;
  const frontLeg = (side: -1 | 1, angle: number, lift: number) => {
    const sx = 150 + side * bw * 0.42;
    if (belly) {
      const ex = sx + side * 8;
      return (
        <G transform={rot(angle + side * 20, sx, neckY + 30)}>
          <Path d={`M ${sx - 11} ${neckY + 30} L ${ex - 11} ${neckY - 14} L ${ex + 11} ${neckY - 14} L ${sx + 11} ${neckY + 30} Z`} fill={f.fill} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Paw x={ex} y={neckY - 16} w={13 * b.paw} color={f.fill} socks={socks} shoe={outfit.feet} />
        </G>
      );
    }
    if (lying) {
      return <Paw x={150 + side * bw * 0.55} y={bodyBot - 4} w={17 * b.paw} color={f.fill} socks={socks} shoe={outfit.feet} />;
    }
    const endY = (hind ? shoulderY + legLen * 0.6 : stand ? GROUND - 4 : bodyBot) - lift;
    const top = hind ? shoulderY + 6 : shoulderY;
    return (
      <G transform={rot(angle, sx, top)}>
        <Path d={`M ${sx - 15} ${top} C ${sx - 17} ${top + (endY - top) * 0.45} ${sx - 12} ${endY - 22} ${sx - 11} ${endY - 4} L ${sx + 11} ${endY - 4} C ${sx + 12} ${endY - 22} ${sx + 17} ${top + (endY - top) * 0.45} ${sx + 15} ${top} Z`} fill={f.fill} />
        <Path d={`M ${sx - 15} ${top + 6} C ${sx - 17} ${top + (endY - top) * 0.45} ${sx - 12} ${endY - 22} ${sx - 11} ${endY - 4} M ${sx + 11} ${endY - 4} C ${sx + 12} ${endY - 22} ${sx + 17} ${top + (endY - top) * 0.45} ${sx + 15} ${top + 6}`} fill="none" stroke={INK} strokeWidth={SW} strokeLinecap="round" />
        <Path d={`M ${sx + side * 7} ${top + 14} Q ${sx + side * 9} ${(top + endY) / 2} ${sx + side * 6} ${endY - 14}`} stroke={f.shade} strokeWidth={4} fill="none" strokeLinecap="round" />
        {pat === 'socks' ? <Path d={`M ${sx - 10} ${endY - 18} L ${sx + 10} ${endY - 18} L ${sx + 10} ${endY - 4} L ${sx - 10} ${endY - 4} Z`} fill={f.light} /> : null}
        <Paw x={sx} y={endY} w={15 * b.paw} color={f.fill} socks={socks} shoe={outfit.feet} />
      </G>
    );
  };

  const backLegs = () => {
    if (lying) return null;
    if (belly) {
      return [-1, 1].map((side) => (
        <G key={side} transform={rot((side === -1 ? p.legBL : p.legBR) - side * 24, 150 + side * bw * 1.1, bodyBot - 10)}>
          <Path d={`M ${150 + side * bw * 1.1 - 12} ${bodyBot - 10} L ${150 + side * bw * 1.2 - 12} ${bodyBot - 54} L ${150 + side * bw * 1.2 + 12} ${bodyBot - 54} L ${150 + side * bw * 1.1 + 12} ${bodyBot - 10} Z`} fill={f.fill} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <Paw x={150 + side * bw * 1.2} y={bodyBot - 56} w={14 * b.paw} color={f.fill} socks={socks} shoe={outfit.feet} />
        </G>
      ));
    }
    if (stand) {
      return [-1, 1].map((side) => {
        const x = 150 + side * bw * 0.82;
        return (
          <G key={side} transform={rot(side === -1 ? p.legBL : p.legBR, x, bodyBot - 8)}>
            <Path d={`M ${x - 11} ${bodyBot - 10} L ${x - 11} ${GROUND - 6} L ${x + 11} ${GROUND - 6} L ${x + 11} ${bodyBot - 10} Z`} fill={f.shade} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
            <Paw x={x} y={GROUND - 4} w={14 * b.paw} color={f.shade} socks={socks} shoe={outfit.feet} />
          </G>
        );
      });
    }
    // siedzi / na tylnych łapach: uda po bokach i stópki z przodu
    return [-1, 1].map((side) => {
      const x = 150 + side * bw * 0.92;
      return (
        <G key={side}>
          <Ellipse cx={x} cy={bodyBot - 26} rx={36 * b.body} ry={30 * b.leg} fill={f.fill} stroke={INK} strokeWidth={SW} />
          <Path d={`M ${x - side * 18} ${bodyBot - 44} Q ${x + side * 6} ${bodyBot - 50} ${x + side * 22} ${bodyBot - 32}`} stroke={f.shade} strokeWidth={6} fill="none" strokeLinecap="round" />
          <Paw x={x - side * 10} y={bodyBot - 2} w={19 * b.paw} color={f.fill} socks={socks} shoe={outfit.feet} />
        </G>
      );
    });
  };

  const ear = (side: -1 | 1, angle: number) => {
    const ax = hcx + side * hw * (floppy ? 0.97 : 0.58);
    const ay = hcy - hh * (floppy ? 0.7 : 0.78);
    const sw = b.ear;
    const d = earPath(look.ears ?? 'floppy', sw);
    const tone = pat === 'patch_eye' && side === 1 ? f.patch : pat === 'mask' ? f.patch : f.shade;
    return (
      <G transform={`translate(${ax} ${ay}) ${rot(angle + side * (floppy ? 16 : 12), 0, 0)} scale(${side} 1)`}>
        <Path d={d} fill={tone} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
        {look.ears === 'up' || look.ears === 'half' ? <Path d={earPath(look.ears, sw * 0.55)} transform="translate(0 2)" fill="#F4A9A0" /> : null}
        {look.ears === 'half' ? <Path d={`M ${-9 * sw} ${-30 * sw} Q 0 ${-24 * sw} ${9 * sw} ${-30 * sw} L 0 ${-14 * sw} Z`} fill={tone} stroke={INK} strokeWidth={SW - 1} strokeLinejoin="round" /> : null}
      </G>
    );
  };

  const mouthOpen = Math.max(p.mouth, p.chew * 0.55);
  const wg: WearGeo = {
    profile: false,
    head: { cx: hcx, cy: hcy, top: hcy - hh * 1.04, w: hw },
    eyes: { pts: [[hcx - eyeDX, eyeY], [hcx + eyeDX, eyeY]], r: eyeRx },
    neck: { cx: 150, cy: neckY + 6 - breathY, w: bw * 0.7 },
    body: lying || belly ? { x1: 150 - bw * 1.7, x2: 150 + bw * 1.7, top: neckY - 18, bot: bodyBot } : { x1: 150 - bw * 1.16, x2: 150 + bw * 1.16, top: neckY - 6, bot: bodyBot },
    back: { x: 150, y: neckY + 2, w: bw * 0.9 },
    initial: name?.[0]?.toUpperCase(),
  };
  const headT = `translate(${p.headX} ${p.headY + breathY * 0.5}) ${rot(p.headRot, hcx, neckY)}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 300 300">
      <G transform={`translate(${150 + p.x} ${GROUND + p.y}) scale(${sc * p.facing * p.squashX} ${sc * p.squashY}) translate(-150 ${-GROUND}) ${rot(p.tilt, 150, GROUND)}`}>
        {/* cień kontaktowy — płaski, bez rozmycia */}
        <Ellipse cx={150 - p.x * 0.1} cy={GROUND + 2 - p.y / sc} rx={(lying || belly ? 120 : 96) * b.body * Math.max(0.5, 1 + p.y / 200)} ry={10} fill={INK} opacity={0.12} />
        {/* ogon */}
        <G transform={`translate(${tailBase[0]} ${tailBase[1]}) ${rot(tailRot, 0, 0)}`}>
          <Path d={tailPath(look.tail ?? 'curl', b.tail)} fill={pat === 'saddle' ? f.patch : f.fill} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
        </G>
        {backLegs()}
        <WearBehind outfit={outfit} g={wg} />
        {/* tułów */}
        <G transform={`translate(0 ${-breathY}) scale(1 ${1 + p.breath * 0.012})`}>
          <Defs>
            <ClipPath id={`${id}b`}>
              <Path d={bodyD} />
            </ClipPath>
          </Defs>
          <Path d={bodyD} fill={f.fill} />
          <G clipPath={`url(#${id}b)`}>
            {pat === 'saddle' ? <Ellipse cx={150} cy={neckY + 10} rx={bw * 1.4} ry={36} fill={f.patch} /> : null}
            {pat === 'spots' ? (
              <G fill={f.patch}>
                <Ellipse cx={128} cy={neckY + 46} rx={11} ry={9} />
                <Ellipse cx={180} cy={neckY + 70} rx={14} ry={10} />
                <Ellipse cx={140} cy={bodyBot - 22} rx={9} ry={7} />
              </G>
            ) : null}
            {/* jasna pierś i cień pod głową */}
            <Ellipse cx={150} cy={(neckY + bodyBot) / 2 + 8} rx={bw * 0.5} ry={(bodyBot - neckY) * 0.42} fill={f.light} />
            <Ellipse cx={150} cy={neckY - 2} rx={bw * 0.9} ry={20} fill={f.shade} opacity={0.9} />
            {belly ? <Ellipse cx={150} cy={bodyBot - 26} rx={bw * 0.9} ry={24} fill={f.light} /> : null}
            {p.wet > 0.05 ? <Path d={bodyD} fill={INK} opacity={wetDim} /> : null}
          </G>
          <WearBody outfit={outfit} g={wg} clip={`${id}b`} />
          <Path d={bodyD} fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <BodyTrim outfit={outfit} g={wg} />
          {tufts ? <Path d={`M ${150 - bw * 0.95} ${neckY + 40} l -9 -2 l 7 -7 M ${150 + bw * 0.95} ${neckY + 40} l 9 -2 l -7 -7`} stroke={INK} strokeWidth={SW - 1} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
          <Dirt spots={DOG_DIRT.slice(6)} dirt={dirt?.slice(6)} />
        </G>
        {frontLeg(-1, p.legFL, p.pawFLy)}
        {frontLeg(1, -p.legFR, p.pawFRy)}
        {b.ruff && !lying && !belly && !outfit.body && !outfit.neck ? <Ruff cx={150} y={neckY + 18 - breathY} w={bw * 0.6} fill={f.light} /> : null}
        <WearNeck outfit={outfit} g={wg} />
        {/* głowa */}
        <G transform={headT}>
          {floppy ? null : ear(-1, p.earL)}
          {floppy ? null : ear(1, -p.earR)}
          <Defs>
            <ClipPath id={`${id}h`}>
              <Path d={headD} />
            </ClipPath>
          </Defs>
          <WearHeadBack outfit={outfit} g={wg} />
          <Path d={headD} fill={f.fill} />
          <G clipPath={`url(#${id}h)`}>
            {pat === 'patch_eye' ? <Ellipse cx={hcx + eyeDX + 4} cy={eyeY - 4} rx={hw * 0.42} ry={hh * 0.48} fill={f.patch} /> : null}
            {pat === 'mask' ? <Path d={`M ${hcx - hw} ${eyeY - hh * 0.5} L ${hcx + hw} ${eyeY - hh * 0.5} L ${hcx + hw} ${eyeY + hh * 0.3} Q ${hcx} ${eyeY + hh * 0.05} ${hcx - hw} ${eyeY + hh * 0.3} Z`} fill={f.patch} /> : null}
            {/* łysinka/strzałka na czole */}
            <Path d={`M ${hcx - 8} ${hcy - hh * 1.05} Q ${hcx} ${hcy - hh * 0.4} ${hcx + 8} ${hcy - hh * 1.05} Z`} fill={f.light} />
            {/* pyszczek */}
            <Ellipse cx={hcx} cy={mzY} rx={hw * 0.5 * mz} ry={hh * 0.42 * mz} fill={f.light} />
            {b.grey > 0 ? <Ellipse cx={hcx} cy={mzY + 4} rx={hw * 0.42} ry={hh * 0.3} fill="#FFFFFF" opacity={0.55} /> : null}
            <Ellipse cx={hcx} cy={hcy + hh * 0.98} rx={hw * 0.75} ry={hh * 0.22} fill={f.shade} opacity={0.6} />
            {p.wet > 0.05 ? <Path d={headD} fill={INK} opacity={wetDim} /> : null}
          </G>
          <Path d={headD} fill="none" stroke={INK} strokeWidth={SW} />
          {floppy ? ear(-1, p.earL) : null}
          {floppy ? ear(1, -p.earR) : null}
          {tufts ? <Path d={`M ${hcx - 10} ${hcy - hh * 1.02} l 4 -10 l 5 8 l 5 -9 l 3 10`} stroke={INK} strokeWidth={SW - 1} fill={f.fill} strokeLinejoin="round" /> : null}
          {!outfit.head ? <Tuft x={hcx} y={hcy - hh * 0.98} n={b.tuft} fill={f.fill} /> : null}
          <Dirt spots={DOG_DIRT.slice(0, 6)} dirt={dirt?.slice(0, 6)} />
          {/* oczy, brwi */}
          {([-1, 1] as const).map((side) => (
            <Eye
              key={side}
              id={`${id}e${side}`}
              cx={hcx + side * eyeDX}
              cy={eyeY}
              rx={eyeRx}
              ry={eyeRy}
              gazeX={p.gazeX}
              gazeY={p.gazeY}
              lid={Math.max(p.lid, b.droop)}
              sparkle={b.sparkle}
              happy={p.lidHappy}
              pupil={p.pupil}
              iris={iris}
              lidColor={pat === 'patch_eye' && side === 1 ? f.patch : pat === 'mask' ? f.patch : f.fill}
              mirror={side === -1}
            />
          ))}
          <Brow cx={hcx - eyeDX} cy={eyeY - eyeRy - 9} w={9} brow={p.brow} side={-1} grey={b.grey} />
          <Brow cx={hcx + eyeDX} cy={eyeY - eyeRy - 9} w={9} brow={p.brow} side={1} grey={b.grey} />
          <Blush cx={hcx - hw * 0.62} cy={mzY - 2} r={10} a={p.blush} />
          <Blush cx={hcx + hw * 0.62} cy={mzY - 2} r={10} a={p.blush} />
          {/* pyszczek: otwarty / język / uśmiech */}
          {mouthOpen > 0.08 ? (
            <G>
              <Path d={`M ${hcx - 13 * mz} ${noseY + 14} Q ${hcx} ${noseY + 14 + 26 * mouthOpen * mz} ${hcx + 13 * mz} ${noseY + 14} Z`} fill={MOUTH} stroke={INK} strokeWidth={SW - 1} strokeLinejoin="round" />
              <Ellipse cx={hcx} cy={noseY + 15 + 16 * mouthOpen * mz} rx={8 * mz} ry={5 * mouthOpen * mz} fill={TONGUE} />
            </G>
          ) : null}
          {p.tongue > 0.1 ? (
            <Path d={`M ${hcx - 7} ${noseY + 16} L ${hcx - 7} ${noseY + 16 + 16 * p.tongue} Q ${hcx} ${noseY + 26 + 16 * p.tongue} ${hcx + 7} ${noseY + 16 + 16 * p.tongue} L ${hcx + 7} ${noseY + 16} Z`} fill={TONGUE} stroke={INK} strokeWidth={SW - 1.4} strokeLinejoin="round" />
          ) : null}
          <Path d={`M ${hcx} ${noseY + 6} L ${hcx} ${noseY + 13} M ${hcx - 15 * mz} ${noseY + 10 - p.smile * 3} Q ${hcx - 8 * mz} ${noseY + 18 + p.smile * 4} ${hcx} ${noseY + 13} Q ${hcx + 8 * mz} ${noseY + 18 + p.smile * 4} ${hcx + 15 * mz} ${noseY + 10 - p.smile * 3}`} stroke={INK} strokeWidth={SW - 0.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* nos z odblaskiem */}
          <Path d={`M ${hcx - 12 * mz} ${noseY - 4} Q ${hcx} ${noseY - 9} ${hcx + 12 * mz} ${noseY - 4} Q ${hcx + 10 * mz} ${noseY + 7} ${hcx} ${noseY + 8} Q ${hcx - 10 * mz} ${noseY + 7} ${hcx - 12 * mz} ${noseY - 4} Z`} fill={nose} stroke={INK} strokeWidth={SW - 1.4} strokeLinejoin="round" />
          <Ellipse cx={hcx - 4} cy={noseY - 3} rx={3.4} ry={2} fill="#FFFFFF" opacity={0.85} />
          <WearFace outfit={outfit} g={wg} />
          <WearHead outfit={outfit} g={wg} />
          {outfit.bow ? <WearBow id={outfit.bow} x={hcx + hw * 0.45} y={hcy - hh * 0.9} s={1} /> : null}
          <Drops wet={p.wet} x={hcx} y={hcy + hh * 0.9} w={hw * 1.6} />
        </G>
        <Zz a={p.zz} x={hcx + hw * 0.9} y={hcy - hh * 1.2} />
      </G>
    </Svg>
  );
}

export const DogRig = memo(DogRigImpl, (a, b) => a.pose === b.pose && a.look === b.look && a.stage === b.stage && a.dirt === b.dirt && a.outfit === b.outfit && a.size === b.size && a.name === b.name);
export type { Pose };
