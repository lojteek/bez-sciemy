// Prosta fizyka 2D zabawek: grawitacja, opór powietrza, odbicia od podłogi/ścian/sufitu ze współczynnikiem
// sprężystości, tarcie toczenia, obrót od toczenia. Krok stały (pół-jawny Euler), niezależny od klatek.
export type ToyKind = 'ball' | 'frisbee' | 'plush' | 'yarn' | 'balloon' | 'box' | 'bubble';
export type Body = {
  id: number;
  kind: ToyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  held: 'user' | 'pet' | null;
  art?: string; // zabawka ze sklepu (własny rysunek, fizyka rodzaju `kind`)
  flying?: boolean; // wyrzucona przez sufit na drugi telefon (bez odbić)
  rest: number; // sprężystość odbicia 0..1
  drag: number; // opór powietrza (1/s)
  friction: number; // tarcie na podłodze (1/s)
  g: number; // grawitacja (px/s²); ujemna = unosi się
  age: number;
  trail?: { x: number; y: number }[];
};

export const PROPS: Record<ToyKind, Pick<Body, 'r' | 'rest' | 'drag' | 'friction' | 'g'>> = {
  ball: { r: 18, rest: 0.62, drag: 0.15, friction: 1.4, g: 1500 },
  frisbee: { r: 22, rest: 0.25, drag: 0.35, friction: 4, g: 520 },
  plush: { r: 22, rest: 0.18, drag: 0.9, friction: 6, g: 1300 },
  yarn: { r: 17, rest: 0.35, drag: 0.25, friction: 2.2, g: 1500 },
  balloon: { r: 26, rest: 0.7, drag: 1.6, friction: 1, g: -45 },
  box: { r: 34, rest: 0.05, drag: 0.4, friction: 12, g: 1700 },
  bubble: { r: 13, rest: 0.4, drag: 1.2, friction: 0, g: -38 },
};

export type World = { w: number; floor: number; ceil: number };

export function makeBody(id: number, kind: ToyKind, x: number, y: number, vx = 0, vy = 0): Body {
  return { id, kind, x, y, vx, vy, rot: 0, held: null, age: 0, ...PROPS[kind], trail: kind === 'yarn' ? [] : undefined };
}

export const onFloor = (b: Body, wd: World) => b.y >= wd.floor - b.r - 0.5 && Math.abs(b.vy) < 1;
export const resting = (b: Body, wd: World) => onFloor(b, wd) && Math.abs(b.vx) < 12;

/** Krok symulacji (dt w sekundach, dzielony na pod-kroki ≤ 1/120 s). */
export function step(b: Body, dt: number, wd: World): Body {
  if (b.held) return b;
  const n = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / n;
  let { x, y, vx, vy, rot } = b;
  for (let i = 0; i < n; i++) {
    // frisbee „szybuje”: przy dużej prędkości poziomej słabsza grawitacja (siła nośna)
    const g = b.kind === 'frisbee' && Math.abs(vx) > 220 ? b.g * 0.35 : b.g;
    vy += g * h;
    vx -= vx * b.drag * h;
    vy -= vy * b.drag * h;
    // bańki i balon lekko falują
    if (b.kind === 'bubble' || b.kind === 'balloon') vx += Math.sin((b.age + i * h) * 3 + b.id) * 20 * h;
    x += vx * h;
    y += vy * h;
    const fl = wd.floor - b.r;
    if (y > fl) {
      y = fl;
      vy = Math.abs(vy) * b.rest > 60 ? -Math.abs(vy) * b.rest : 0;
      vx -= vx * Math.min(1, b.friction * h * 6);
    }
    if (y >= fl - 0.5 && vy === 0) vx -= vx * Math.min(1, b.friction * h);
    if (y < wd.ceil + b.r) {
      y = wd.ceil + b.r;
      vy = Math.abs(vy) * b.rest;
    }
    if (x < b.r) {
      x = b.r;
      vx = Math.abs(vx) * b.rest;
    }
    if (x > wd.w - b.r) {
      x = wd.w - b.r;
      vx = -Math.abs(vx) * b.rest;
    }
    if (b.kind !== 'balloon' && b.kind !== 'bubble' && b.kind !== 'box') rot += (vx * h) / b.r * (180 / Math.PI);
  }
  if (Math.abs(vx) < 4 && y >= wd.floor - b.r - 0.5) vx = 0;
  const trail = b.trail ? [...b.trail.slice(-40), { x, y }] : undefined;
  return { ...b, x, y, vx, vy, rot, age: b.age + dt, trail };
}

/** Prędkość rzutu z gestu (PanResponder: px/ms) → px/s, z ograniczeniem. */
export function flingVelocity(vx: number, vy: number, max = 2400) {
  const sx = vx * 1000;
  const sy = vy * 1000;
  const m = Math.hypot(sx, sy);
  const k = m > max ? max / m : 1;
  return { vx: sx * k, vy: sy * k };
}

/** Lot bez ścian i sufitu (zabawka wylatuje górą ekranu na drugi telefon). */
export function flyStep(b: Body, dt: number): Body {
  const vy = b.vy + b.g * 0.4 * dt;
  return { ...b, x: b.x + b.vx * dt, y: b.y + vy * dt, vy, rot: b.rot + b.vx * dt * 2, age: b.age + dt };
}
