// Części wspólne rigów: oko w stylu Bez Ściemy (gruby kontur, kropka źrenicy), powieki, brwi, akcesoria, brud i krople.
import { ClipPath, Circle, Defs, Ellipse, G, Path } from 'react-native-svg';

import { INK } from './palette';

export const rot = (deg: number, cx: number, cy: number) => `rotate(${deg.toFixed(2)} ${cx.toFixed(1)} ${cy.toFixed(1)})`;
export const SW = 4.2; // jedna grubość konturu w całej postaci

type EyeP = {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  gazeX: number;
  gazeY: number;
  lid: number;
  happy: number;
  pupil: number;
  iris: string;
  lidColor: string;
  slit?: boolean; // kot: pionowa źrenica, gdy się zwęża
  mirror?: boolean;
};

export function Eye({ id, cx, cy, rx, ry, gazeX, gazeY, lid, happy, pupil, iris, lidColor, slit, mirror }: EyeP) {
  if (happy > 0.5 || lid > 0.92) {
    // zamknięte: łuk w górę (szczęśliwe) albo spokojna kreska w dół (sen, mruganie)
    const up = happy > 0.5;
    const d = up
      ? `M ${cx - rx} ${cy + ry * 0.15} Q ${cx} ${cy - ry * 0.95} ${cx + rx} ${cy + ry * 0.15}`
      : `M ${cx - rx} ${cy + ry * 0.05} Q ${cx} ${cy + ry * 0.62} ${cx + rx} ${cy + ry * 0.05}`;
    return <Path d={d} stroke={INK} strokeWidth={SW + 0.6} strokeLinecap="round" fill="none" />;
  }
  const px = cx + gazeX * (rx - rx * 0.42);
  const py = cy + gazeY * (ry - ry * 0.45);
  const pr = rx * 0.48 * pupil;
  const iw = rx * 0.78;
  return (
    <G>
      <Defs>
        <ClipPath id={id}>
          <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} />
        </ClipPath>
      </Defs>
      <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#FFFFFF" />
      <G clipPath={`url(#${id})`}>
        {iris !== INK ? <Circle cx={px} cy={py} r={iw} fill={iris} /> : null}
        {slit ? <Ellipse cx={px} cy={py} rx={Math.max(1.6, pr * (pupil < 0.9 ? 0.32 : 0.75))} ry={pr * 1.35} fill={INK} /> : <Circle cx={px} cy={py} r={pr} fill={INK} />}
        <Circle cx={px + (mirror ? -1 : 1) * pr * 0.42} cy={py - pr * 0.45} r={Math.max(1.8, pr * 0.34)} fill="#FFFFFF" />
        {lid > 0.02 ? (
          <Path d={`M ${cx - rx - 2} ${cy - ry - 2} L ${cx + rx + 2} ${cy - ry - 2} L ${cx + rx + 2} ${cy - ry + ry * 2 * lid} Q ${cx} ${cy - ry + ry * 2 * lid + ry * 0.35} ${cx - rx - 2} ${cy - ry + ry * 2 * lid} Z`} fill={lidColor} />
        ) : null}
        {lid > 0.02 ? <Path d={`M ${cx - rx} ${cy - ry + ry * 2 * lid} Q ${cx} ${cy - ry + ry * 2 * lid + ry * 0.35} ${cx + rx} ${cy - ry + ry * 2 * lid}`} stroke={INK} strokeWidth={SW - 1} fill="none" /> : null}
      </G>
      <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={INK} strokeWidth={SW} />
    </G>
  );
}

export function Brow({ cx, cy, w, brow, side }: { cx: number; cy: number; w: number; brow: number; side: -1 | 1 }) {
  // brow < 0: smutne/obrażone (wewnętrzny koniec w górę), > 0: zdziwione (cała brew wyżej i wygięta)
  const lift = Math.max(0, brow) * 7;
  const inner = -brow * 6 * (brow < 0 ? 1 : 0.3);
  const x1 = cx - w * side;
  const x2 = cx + w * side * 0.6;
  return (
    <Path
      d={`M ${x1} ${cy - lift} Q ${(x1 + x2) / 2} ${cy - lift - 4 - Math.max(0, brow) * 3} ${x2} ${cy - lift - inner}`}
      stroke={INK}
      strokeWidth={SW}
      strokeLinecap="round"
      fill="none"
    />
  );
}

export function Blush({ cx, cy, r, a }: { cx: number; cy: number; r: number; a: number }) {
  if (a <= 0.02) return null;
  return <Ellipse cx={cx} cy={cy} rx={r} ry={r * 0.6} fill="#FF8C86" opacity={0.55 * a} />;
}

// plamy brudu: stałe punkty na sylwetce (w układzie rigu) — łazienka zmywa je dokładnie tam, gdzie był palec
export function Dirt({ spots, dirt }: { spots: [number, number, number][]; dirt?: number[] }) {
  if (!dirt) return null;
  return (
    <G>
      {spots.map(([x, y, r], i) =>
        (dirt[i] ?? 0) > 0.03 ? (
          <G key={i} opacity={Math.min(1, dirt[i]) * 0.85}>
            <Ellipse cx={x} cy={y} rx={r} ry={r * 0.72} fill="#8A6A48" />
            <Circle cx={x + r * 0.7} cy={y - r * 0.5} r={r * 0.28} fill="#8A6A48" />
            <Circle cx={x - r * 0.8} cy={y + r * 0.35} r={r * 0.2} fill="#8A6A48" />
          </G>
        ) : null,
      )}
    </G>
  );
}

export function Drops({ wet, x, y, w }: { wet: number; x: number; y: number; w: number }) {
  if (wet < 0.1) return null;
  const n = Math.round(wet * 5);
  return (
    <G opacity={Math.min(1, wet)}>
      {Array.from({ length: n }, (_, i) => {
        const dx = x - w / 2 + (w / Math.max(1, n - 1)) * i;
        const dy = y + ((i * 37) % 23);
        return <Path key={i} d={`M ${dx} ${dy} Q ${dx - 4} ${dy + 7} ${dx} ${dy + 10} Q ${dx + 4} ${dy + 7} ${dx} ${dy} Z`} fill="#9ED3F2" stroke={INK} strokeWidth={1.6} />;
      })}
    </G>
  );
}

export function Zz({ a, x, y }: { a: number; x: number; y: number }) {
  if (a < 0.2) return null;
  const z = (s: number, dx: number, dy: number) => `M ${x + dx} ${y + dy} h ${s} l ${-s} ${s} h ${s}`;
  return (
    <G opacity={a}>
      <Path d={z(9, 0, 0)} stroke={INK} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Path d={z(13, 14, -22)} stroke={INK} strokeWidth={3.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </G>
  );
}

// obroża + zawieszka (zakładana na szyję, porusza się z głową/ciałem)
export function Collar({ cx, cy, w, color, tag }: { cx: number; cy: number; w: number; color: string; tag?: string }) {
  return (
    <G>
      <Path d={`M ${cx - w} ${cy - 4} Q ${cx} ${cy + 10} ${cx + w} ${cy - 4} L ${cx + w} ${cy + 6} Q ${cx} ${cy + 20} ${cx - w} ${cy + 6} Z`} fill={color} stroke={INK} strokeWidth={SW - 0.6} strokeLinejoin="round" />
      {tag ? (
        <G>
          <Circle cx={cx} cy={cy + 22} r={8.5} fill="#F6C945" stroke={INK} strokeWidth={SW - 1.2} />
          <Circle cx={cx} cy={cy + 13} r={2.4} fill="none" stroke={INK} strokeWidth={2} />
        </G>
      ) : null}
    </G>
  );
}

export function Bow({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  return (
    <G>
      <Path d={`M ${x} ${y} L ${x - 16 * s} ${y - 10 * s} Q ${x - 20 * s} ${y} ${x - 16 * s} ${y + 10 * s} Z M ${x} ${y} L ${x + 16 * s} ${y - 10 * s} Q ${x + 20 * s} ${y} ${x + 16 * s} ${y + 10 * s} Z`} fill={color} stroke={INK} strokeWidth={SW - 1} strokeLinejoin="round" />
      <Circle cx={x} cy={y} r={4.5 * s} fill={color} stroke={INK} strokeWidth={SW - 1.2} />
    </G>
  );
}
