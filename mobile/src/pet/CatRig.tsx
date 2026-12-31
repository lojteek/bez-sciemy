// Kot — osobna anatomia: smukła klatka i szerokie biodra, szeroka buzia z policzkami, trójkątne uszy,
// migdałowe oczy ze źrenicą-szparką, wąsy, długi ogon w kształcie S, „chlebek” i kłębek do spania.
import { memo, useId } from 'react';
import Svg, { ClipPath, Defs, Ellipse, G, Path } from 'react-native-svg';

import { fur, FUR, INK, IRIS, MOUTH, NOSE, TONGUE } from './palette';
import { Blush, Brow, Dirt, Drops, Eye, rot, SW, Zz, Ruff, Tuft } from './parts';
import { BUILD, type RigProps } from './types';
import { BodyTrim, Shoe, WearBehind, WearBody, WearBow, WearFace, WearHead, WearHeadBack, WearNeck, type WearGeo } from './wear';

const GROUND = 284;

export const CAT_DIRT: [number, number, number][] = [
  [122, 104, 8], [178, 104, 8], [150, 82, 8], [108, 132, 7], [192, 134, 7], [150, 152, 6],
  [136, 186, 8], [164, 192, 8], [150, 222, 9], [118, 240, 9], [182, 242, 9], [146, 258, 8],
  [100, 262, 8], [200, 264, 8], [128, 274, 7], [172, 274, 7], [150, 200, 7], [160, 250, 7],
];

function earPath(kind: string, s: number) {
  if (kind === 'round') return `M ${-16 * s} 6 C ${-18 * s} ${-14 * s} ${-12 * s} ${-30 * s} ${-2 * s} ${-34 * s} C ${8 * s} ${-32 * s} ${16 * s} ${-16 * s} ${16 * s} 6 Z`;
  if (kind === 'folded') return `M ${-17 * s} 6 C ${-17 * s} ${-8 * s} ${-12 * s} ${-18 * s} ${0} ${-20 * s} C ${10 * s} ${-18 * s} ${17 * s} ${-8 * s} ${17 * s} 6 Z`;
  return `M ${-17 * s} 6 L ${-9 * s} ${-40 * s} Q ${-6 * s} ${-48 * s} ${-1 * s} ${-42 * s} L ${17 * s} 4 Z`; // spiczaste
}

function tailPath(kind: string, s: number) {
  const L = kind === 'short' ? 0.5 : 1;
  const w = kind === 'fluffy' ? 1.6 : 1;
  return `M 0 0 C ${24 * s} ${-6 * s} ${40 * s * L} ${-30 * s * L} ${26 * s * L} ${-60 * s * L} C ${16 * s * L} ${-82 * s * L} ${34 * s * L} ${-100 * s * L} ${48 * s * L} ${-96 * s * L} C ${54 * s * L} ${-94 * s * L} ${54 * s * L} ${-84 * s * L} ${46 * s * L} ${-84 * s * L} C ${34 * s * L} ${-84 * s * L} ${28 * s * L} ${-72 * s * L} ${38 * s * L} ${-56 * s * L} C ${50 * s * L * w} ${-30 * s * L} ${30 * s} ${-6 * s} ${-2 * s} ${-12 * s} Z`;
}

function CatRigImpl({ pose: p, look, stage, dirt, outfit = {}, size, name }: RigProps) {
  const id = 'c' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const b = BUILD[stage];
  const pat = look.pattern ?? 'solid';
  const calico = pat === 'calico';
  const tux = pat === 'tuxedo';
  const f = calico ? FUR.white : tux ? FUR.black : fur(look.fur);
  const patchA = calico ? fur(look.fur === 'white' ? 'ginger' : look.fur).fill : f.patch;
  const patchB = FUR.black.fill;
  const light = tux ? FUR.white.fill : f.light;
  const iris = IRIS[look.eyes ?? 'green'] ?? IRIS.green;
  const iris2 = look.eyes === 'odd' ? IRIS.amber : iris;
  const nose = NOSE[look.nose ?? 'pink'] ?? NOSE.pink;
  const whisk = look.whiskers === 'none' ? null : look.whiskers === 'ink' ? INK : '#FFFFFF';
  const loaf = p.posture === 'lie';
  const curl = p.posture === 'curl';
  const belly = p.posture === 'belly';
  const stand = p.posture === 'stand';
  const hind = p.posture === 'hind';

  const bw = 50 * b.body;
  const breathY = p.breath * 2.6 * (p.zz > 0.5 ? 1.5 : 1) + Math.sin(p.purr * 40) * p.purr * 0.8;
  const neckY = curl ? 236 : loaf || belly ? 212 : stand ? 156 : hind ? 126 : 176 - (b.body - 1) * 26 + (1 - b.leg) * 24;
  const bodyBot = curl ? 278 : loaf ? 272 : belly ? 262 : stand ? 226 : hind ? 254 : 272;
  const hw = 64 * b.head;
  const hh = 50 * b.head;
  const hcx = curl ? 132 : 150;
  const hcy = curl ? 246 : belly ? 214 : loaf ? 200 - hh * 0.1 : neckY - hh * 0.6;

  // tułów: siedzący kot to wąska pierś i szerokie biodra (kształt gruszki), chlebek i kłębek osobno
  const bodyD = curl
    ? `M ${150 - 92} ${bodyBot} C ${150 - 104} ${bodyBot - 66} ${150 + 104} ${bodyBot - 70} ${150 + 92} ${bodyBot} Z`
    : loaf || belly
      ? `M ${150 - bw * 1.7} ${bodyBot} C ${150 - bw * 1.8} ${bodyBot - 50} ${150 - bw} ${neckY - 16} ${150} ${neckY - 14} C ${150 + bw} ${neckY - 16} ${150 + bw * 1.8} ${bodyBot - 50} ${150 + bw * 1.7} ${bodyBot} Z`
      : `M ${150 - bw * 0.5} ${neckY - 4} C ${150 - bw * 0.82} ${neckY + 34} ${150 - bw * 1.34} ${bodyBot - 46} ${150 - bw * 1.12} ${bodyBot} L ${150 + bw * 1.12} ${bodyBot} C ${150 + bw * 1.34} ${bodyBot - 46} ${150 + bw * 0.82} ${neckY + 34} ${150 + bw * 0.5} ${neckY - 4} Z`;

  // buzia kota: szeroka, z policzkami (lekkie „kępki” po bokach)
  const headD = `M ${hcx - hw * 0.92} ${hcy + hh * 0.1} C ${hcx - hw * 0.98} ${hcy - hh * 0.8} ${hcx - hw * 0.45} ${hcy - hh * 1.02} ${hcx} ${hcy - hh * 1.0} C ${hcx + hw * 0.45} ${hcy - hh * 1.02} ${hcx + hw * 0.98} ${hcy - hh * 0.8} ${hcx + hw * 0.92} ${hcy + hh * 0.1} L ${hcx + hw * 1.02} ${hcy + hh * 0.42} L ${hcx + hw * 0.84} ${hcy + hh * 0.5} C ${hcx + hw * 0.6} ${hcy + hh * 0.96} ${hcx - hw * 0.6} ${hcy + hh * 0.96} ${hcx - hw * 0.84} ${hcy + hh * 0.5} L ${hcx - hw * 1.02} ${hcy + hh * 0.42} Z`;

  const eyeRx = 14.5 * b.eye;
  const eyeRy = 13.5 * b.eye;
  const eyeY = hcy - hh * 0.08;
  const eyeDX = hw * 0.4;
  const noseY = hcy + hh * 0.36;
  const sc = b.size;
  const wetDim = p.wet * 0.28;
  const mouthOpen = Math.max(p.mouth, p.chew * 0.5);
  const tailBase: [number, number] = curl ? [150 + 80, bodyBot - 10] : loaf || belly ? [150 + bw * 1.55, bodyBot - 12] : stand ? [150 + bw * 0.9, neckY + 24] : [150 + bw * 1.05, bodyBot - 8];
  const tailRot = (curl ? 120 : loaf ? 50 : belly ? 60 : stand ? -10 : 0) + p.tail;

  const paw = (x: number, y: number, w: number, c?: string) => outfit.feet ? <Shoe id={outfit.feet} x={x} y={y} w={w} /> : (
    <G>
      <Ellipse cx={x} cy={y} rx={w} ry={w * 0.6} fill={c ?? (pat === 'socks' || tux ? FUR.white.fill : f.fill)} stroke={INK} strokeWidth={SW} />
      <Path d={`M ${x - w * 0.28} ${y - w * 0.05} v ${w * 0.38} M ${x + w * 0.28} ${y - w * 0.05} v ${w * 0.38}`} stroke={INK} strokeWidth={SW - 1.8} strokeLinecap="round" />
    </G>
  );

  const frontLeg = (side: -1 | 1, angle: number, lift: number) => {
    const sx = 150 + side * bw * 0.28;
    if (curl) return null;
    if (loaf) return null; // łapki schowane pod chlebkiem
    if (belly) {
      return (
        <G transform={rot(angle + side * 26, sx, neckY + 26)}>
          <Path d={`M ${sx - 9} ${neckY + 26} L ${sx - 9} ${neckY - 16} L ${sx + 9} ${neckY - 16} L ${sx + 9} ${neckY + 26} Z`} fill={f.fill} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          {paw(sx, neckY - 18, 11 * b.paw)}
        </G>
      );
    }
    const top = hind ? neckY + 24 : neckY + 16;
    const endY = (hind ? top + 40 * b.leg : stand ? GROUND - 4 : bodyBot) - lift;
    return (
      <G transform={rot(angle, sx, top)}>
        <Path d={`M ${sx - 10} ${top} C ${sx - 11} ${(top + endY) / 2} ${sx - 9} ${endY - 16} ${sx - 9} ${endY - 4} L ${sx + 9} ${endY - 4} C ${sx + 9} ${endY - 16} ${sx + 11} ${(top + endY) / 2} ${sx + 10} ${top} Z`} fill={tux ? FUR.white.fill : f.fill} />
        <Path d={`M ${sx - 10} ${top + 6} C ${sx - 11} ${(top + endY) / 2} ${sx - 9} ${endY - 16} ${sx - 9} ${endY - 4} M ${sx + 9} ${endY - 4} C ${sx + 9} ${endY - 16} ${sx + 11} ${(top + endY) / 2} ${sx + 10} ${top + 6}`} fill="none" stroke={INK} strokeWidth={SW} strokeLinecap="round" />
        {pat === 'tabby' ? <Path d={`M ${sx - 9} ${top + 24} h 8 M ${sx + 9} ${top + 36} h -8`} stroke={f.patch} strokeWidth={4} strokeLinecap="round" /> : null}
        {paw(sx, endY, 12.5 * b.paw)}
      </G>
    );
  };

  const hips = () => {
    if (curl) return <Ellipse cx={150 + 40} cy={bodyBot - 10} rx={18} ry={11} fill={pat === 'socks' ? FUR.white.fill : f.fill} stroke={INK} strokeWidth={SW} />;
    if (loaf) return null;
    if (belly) {
      return [-1, 1].map((side) => (
        <G key={side} transform={rot((side === -1 ? p.legBL : p.legBR) - side * 30, 150 + side * bw * 1.2, bodyBot - 10)}>
          <Path d={`M ${150 + side * bw * 1.2 - 10} ${bodyBot - 10} L ${150 + side * bw * 1.25 - 10} ${bodyBot - 50} L ${150 + side * bw * 1.25 + 10} ${bodyBot - 50} L ${150 + side * bw * 1.2 + 10} ${bodyBot - 10} Z`} fill={f.fill} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          {paw(150 + side * bw * 1.25, bodyBot - 52, 12 * b.paw)}
        </G>
      ));
    }
    if (stand) {
      return [-1, 1].map((side) => {
        const x = 150 + side * bw * 0.8;
        return (
          <G key={side} transform={rot(side === -1 ? p.legBL : p.legBR, x, bodyBot - 8)}>
            <Path d={`M ${x - 10} ${bodyBot - 10} L ${x - 9} ${GROUND - 6} L ${x + 9} ${GROUND - 6} L ${x + 10} ${bodyBot - 10} Z`} fill={f.shade} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
            {paw(x, GROUND - 4, 12 * b.paw, f.shade)}
          </G>
        );
      });
    }
    return [-1, 1].map((side) => (
      <G key={side}>
        <Path d={`M ${150 + side * bw * 0.6} ${bodyBot - 6} C ${150 + side * bw * 0.7} ${bodyBot - 58} ${150 + side * bw * 1.5} ${bodyBot - 54} ${150 + side * bw * 1.42} ${bodyBot - 4} Z`} fill={f.fill} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
        {paw(150 + side * bw * 1.05, bodyBot - 1, 14 * b.paw)}
      </G>
    ));
  };

  const wg: WearGeo = {
    profile: false,
    head: { cx: hcx, cy: hcy, top: hcy - hh * 0.98, w: hw * 0.92 },
    eyes: { pts: [[hcx - eyeDX, eyeY], [hcx + eyeDX, eyeY]], r: eyeRx },
    neck: { cx: 150, cy: neckY + 4 - breathY, w: bw * 0.6 },
    body: curl || loaf || belly ? { x1: 150 - bw * 1.7, x2: 150 + bw * 1.7, top: neckY - 16, bot: bodyBot } : { x1: 150 - bw * 1.2, x2: 150 + bw * 1.2, top: neckY - 6, bot: bodyBot },
    back: { x: 150, y: neckY + 2, w: bw * 0.85 },
    initial: name?.[0]?.toUpperCase(),
  };

  const ear = (side: -1 | 1, angle: number) => {
    const ax = hcx + side * hw * 0.56;
    const ay = hcy - hh * 0.78;
    const s = b.ear;
    const kind = look.ears ?? 'pointy';
    const tone = calico ? (side === 1 ? patchA : patchB) : f.fill;
    return (
      <G transform={`translate(${ax} ${ay}) ${rot(angle + side * (kind === 'folded' ? 34 : 16), 0, 0)} scale(${side} 1)`}>
        <Path d={earPath(kind, s)} fill={tone} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
        {kind !== 'folded' ? <Path d={earPath(kind, s * 0.55)} transform="translate(1 1)" fill="#F4A9A0" /> : null}
      </G>
    );
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 300 300">
      <G transform={`translate(${150 + p.x} ${GROUND + p.y}) scale(${sc * p.facing * p.squashX} ${sc * p.squashY}) translate(-150 ${-GROUND}) ${rot(p.tilt, 150, GROUND)}`}>
        <Ellipse cx={150} cy={GROUND + 2 - p.y / sc} rx={(loaf || belly || curl ? 116 : 88) * b.body * Math.max(0.5, 1 + p.y / 200)} ry={10} fill={INK} opacity={0.12} />
        {!curl ? (
          <G transform={`translate(${tailBase[0]} ${tailBase[1]}) ${rot(tailRot, 0, 0)}`}>
            <Path d={tailPath(look.tail ?? 'long', b.tail)} fill={calico ? patchB : f.fill} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
            {pat === 'tabby' ? <Path d={`M ${26 * b.tail} ${-58 * b.tail} l 10 -4 M ${30 * b.tail} ${-36 * b.tail} l 12 -2`} stroke={f.patch} strokeWidth={4} strokeLinecap="round" /> : null}
          </G>
        ) : null}
        {hips()}
        <WearBehind outfit={outfit} g={wg} />
        <G transform={`translate(0 ${-breathY}) scale(1 ${1 + p.breath * 0.014})`}>
          <Defs>
            <ClipPath id={`${id}b`}>
              <Path d={bodyD} />
            </ClipPath>
          </Defs>
          <Path d={bodyD} fill={f.fill} />
          <G clipPath={`url(#${id}b)`}>
            {calico ? (
              <G>
                <Ellipse cx={118} cy={neckY + 40} rx={24} ry={20} fill={patchA} />
                <Ellipse cx={186} cy={bodyBot - 34} rx={26} ry={22} fill={patchB} />
              </G>
            ) : null}
            {pat === 'patches' ? <Ellipse cx={178} cy={neckY + 50} rx={22} ry={18} fill={FUR.white.fill} /> : null}
            {pat === 'tabby' ? (
              <G stroke={f.patch} strokeWidth={5} strokeLinecap="round" fill="none">
                <Path d={`M ${150 - bw * 1.2} ${neckY + 48} q 14 6 22 -2`} />
                <Path d={`M ${150 + bw * 1.2} ${neckY + 48} q -14 6 -22 -2`} />
                <Path d={`M ${150 - bw * 1.4} ${bodyBot - 40} q 16 6 26 -4`} />
                <Path d={`M ${150 + bw * 1.4} ${bodyBot - 40} q -16 6 -26 -4`} />
              </G>
            ) : null}
            {!curl ? <Ellipse cx={150} cy={(neckY + bodyBot) / 2 + 4} rx={bw * (tux ? 0.5 : 0.36)} ry={(bodyBot - neckY) * 0.4} fill={light} /> : null}
            <Ellipse cx={150} cy={neckY - 2} rx={bw * 0.8} ry={16} fill={f.shade} opacity={0.9} />
            {p.wet > 0.05 ? <Path d={bodyD} fill={INK} opacity={wetDim} /> : null}
          </G>
          <WearBody outfit={outfit} g={wg} clip={`${id}b`} />
          <Path d={bodyD} fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <BodyTrim outfit={outfit} g={wg} />
          {curl ? (
            <G transform={`translate(${tailBase[0] - 4} ${bodyBot - 6}) ${rot(p.tail * 0.2, 0, 0)}`}>
              <Path d={`M 0 0 C -30 10 -110 14 -150 -4 C -158 -8 -150 -18 -140 -14 C -100 0 -40 -4 -4 -14 Z`} fill={calico ? patchB : f.fill} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
            </G>
          ) : null}
          {p.fluff > 0.2 ? <Path d={`M ${150 - bw * 1.1} ${neckY + 60} l -9 0 l 6 -7 M ${150 + bw * 1.1} ${neckY + 60} l 9 0 l -6 -7`} stroke={INK} strokeWidth={SW - 1} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
          <Dirt spots={CAT_DIRT.slice(6)} dirt={dirt?.slice(6)} />
        </G>
        {frontLeg(-1, p.legFL, p.pawFLy)}
        {frontLeg(1, -p.legFR, p.pawFRy)}
        {b.ruff && !loaf && !curl && !belly && !outfit.body && !outfit.neck ? <Ruff cx={150} y={neckY + 18 - breathY} w={bw * 0.5} fill={light} /> : null}
        {loaf ? (
          <G>
            {paw(150 - 18, bodyBot - 2, 12 * b.paw)}
            {paw(150 + 18, bodyBot - 2, 12 * b.paw)}
          </G>
        ) : null}
        <WearNeck outfit={outfit} g={wg} />
        <G transform={`translate(${p.headX} ${p.headY + breathY * 0.5}) ${rot(p.headRot, hcx, curl ? hcy + 20 : neckY)}`}>
          {ear(-1, p.earL)}
          {ear(1, -p.earR)}
          <Defs>
            <ClipPath id={`${id}h`}>
              <Path d={headD} />
            </ClipPath>
          </Defs>
          <WearHeadBack outfit={outfit} g={wg} />
          <Path d={headD} fill={f.fill} />
          <G clipPath={`url(#${id}h)`}>
            {calico ? (
              <G>
                <Ellipse cx={hcx - hw * 0.55} cy={hcy - hh * 0.5} rx={hw * 0.5} ry={hh * 0.55} fill={patchA} />
                <Ellipse cx={hcx + hw * 0.62} cy={hcy - hh * 0.6} rx={hw * 0.42} ry={hh * 0.45} fill={patchB} />
              </G>
            ) : null}
            {tux ? <Path d={`M ${hcx - 20} ${hcy + hh} L ${hcx - 10} ${eyeY + 8} Q ${hcx} ${eyeY - 4} ${hcx + 10} ${eyeY + 8} L ${hcx + 20} ${hcy + hh} Z`} fill={FUR.white.fill} /> : null}
            {pat === 'tabby' ? (
              <G stroke={f.patch} strokeWidth={4.5} strokeLinecap="round" fill="none">
                <Path d={`M ${hcx - 10} ${hcy - hh * 0.98} l 3 14 M ${hcx} ${hcy - hh * 1.0} l 0 16 M ${hcx + 10} ${hcy - hh * 0.98} l -3 14`} />
                <Path d={`M ${hcx - hw * 0.95} ${hcy + 4} l 14 2 M ${hcx - hw * 0.95} ${hcy + 14} l 12 -1 M ${hcx + hw * 0.95} ${hcy + 4} l -14 2 M ${hcx + hw * 0.95} ${hcy + 14} l -12 -1`} />
              </G>
            ) : null}
            {/* pyszczek: dwie poduszeczki wąsików */}
            <Ellipse cx={hcx - 10} cy={noseY + 9} rx={13} ry={10} fill={light} />
            <Ellipse cx={hcx + 10} cy={noseY + 9} rx={13} ry={10} fill={light} />
            {b.grey > 0 ? <Ellipse cx={hcx} cy={noseY + 12} rx={20} ry={9} fill="#FFFFFF" opacity={0.5} /> : null}
            {p.wet > 0.05 ? <Path d={headD} fill={INK} opacity={wetDim} /> : null}
          </G>
          <Path d={headD} fill="none" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          {!outfit.head ? <Tuft x={hcx} y={hcy - hh * 0.96} n={b.tuft} fill={calico ? patchA : f.fill} s={0.9} /> : null}
          <Dirt spots={CAT_DIRT.slice(0, 6)} dirt={dirt?.slice(0, 6)} />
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
              iris={side === 1 ? iris2 : iris}
              lidColor={calico ? (side === -1 ? patchA : patchB) : f.fill}
              slit
              mirror={side === -1}
            />
          ))}
          <Brow cx={hcx - eyeDX} cy={eyeY - eyeRy - 8} w={8} brow={p.brow} side={-1} grey={b.grey} />
          <Brow cx={hcx + eyeDX} cy={eyeY - eyeRy - 8} w={8} brow={p.brow} side={1} grey={b.grey} />
          <Blush cx={hcx - hw * 0.62} cy={noseY + 2} r={9} a={p.blush} />
          <Blush cx={hcx + hw * 0.62} cy={noseY + 2} r={9} a={p.blush} />
          {mouthOpen > 0.08 ? (
            <G>
              <Path d={`M ${hcx - 9} ${noseY + 12} Q ${hcx} ${noseY + 12 + 22 * mouthOpen} ${hcx + 9} ${noseY + 12} Z`} fill={MOUTH} stroke={INK} strokeWidth={SW - 1.2} strokeLinejoin="round" />
              <Ellipse cx={hcx} cy={noseY + 13 + 13 * mouthOpen} rx={5.5} ry={3.5 * mouthOpen} fill={TONGUE} />
            </G>
          ) : null}
          {p.tongue > 0.1 ? <Path d={`M ${hcx - 4.5} ${noseY + 13} v ${8 * p.tongue} q 4.5 6 9 0 v ${-8 * p.tongue} Z`} fill={TONGUE} stroke={INK} strokeWidth={SW - 1.8} /> : null}
          <Path d={`M ${hcx} ${noseY + 4} L ${hcx} ${noseY + 10} M ${hcx - 11} ${noseY + 10 - p.smile * 2} Q ${hcx - 5} ${noseY + 16 + p.smile * 3} ${hcx} ${noseY + 10} Q ${hcx + 5} ${noseY + 16 + p.smile * 3} ${hcx + 11} ${noseY + 10 - p.smile * 2}`} stroke={INK} strokeWidth={SW - 1} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Path d={`M ${hcx - 7} ${noseY - 3} L ${hcx + 7} ${noseY - 3} L ${hcx} ${noseY + 5} Z`} fill={nose} stroke={INK} strokeWidth={SW - 1.6} strokeLinejoin="round" />
          {whisk ? (
            <G stroke={whisk === '#FFFFFF' ? INK : whisk} strokeWidth={2.2} strokeLinecap="round" opacity={0.9}>
              <Path d={`M ${hcx - 22} ${noseY + 6} L ${hcx - 56} ${noseY - 2 + p.purr * 2} M ${hcx - 22} ${noseY + 11} L ${hcx - 56} ${noseY + 13}`} />
              <Path d={`M ${hcx + 22} ${noseY + 6} L ${hcx + 56} ${noseY - 2 + p.purr * 2} M ${hcx + 22} ${noseY + 11} L ${hcx + 56} ${noseY + 13}`} />
            </G>
          ) : null}
          <WearFace outfit={outfit} g={wg} />
          <WearHead outfit={outfit} g={wg} />
          {outfit.bow ? <WearBow id={outfit.bow} x={hcx + hw * 0.32} y={hcy - hh * 0.88} s={0.9} /> : null}
          <Drops wet={p.wet} x={hcx} y={hcy + hh * 0.8} w={hw * 1.6} />
        </G>
        <Zz a={p.zz} x={hcx + hw * 0.85} y={hcy - hh * 1.25} />
      </G>
    </Svg>
  );
}

export const CatRig = memo(CatRigImpl, (a, b) => a.pose === b.pose && a.look === b.look && a.stage === b.stage && a.dirt === b.dirt && a.outfit === b.outfit && a.size === b.size && a.name === b.name);
