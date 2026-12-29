// Geometria „ręcznie rysowanej” kreski: linia środkowa -> wielokąt o zmiennej grubości
// z deterministycznym drganiem (seed), żeby oczy wyglądały na rysowane markerem, ale stabilnie.

export type P = [number, number];

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Punkty łuku elipsy od kąta a0 do a1 (radiany). */
export function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 24): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return out;
}

/** Krzywa kwadratowa Béziera jako punkty. */
export function quad(p0: P, c: P, p1: P, n = 16): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]);
  }
  return out;
}

const f = (n: number) => (Math.round(n * 10) / 10).toString();

/**
 * Pociągnięcie pędzlem: grubość rośnie do środka i maleje na końcach (taper), z lekkim drganiem.
 * Zwraca atrybut `d` dla <Path fill=...>.
 */
export function brush(points: P[], width: number, seed = 1, taper = 0.55, wobble = 0.18): string {
  const n = points.length;
  if (n < 2) return '';
  const r = rng(seed);
  const jit = points.map(() => 1 + (r() - 0.5) * 2 * wobble);
  // wygładzenie drgań
  const sj = jit.map((_, i) => (jit[Math.max(0, i - 1)] + jit[i] + jit[Math.min(n - 1, i + 1)]) / 3);
  const left: P[] = [];
  const right: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const t = i / (n - 1);
    const w = (width / 2) * (1 - taper + taper * Math.sin(Math.PI * t)) * sj[i];
    left.push([points[i][0] - dy * w, points[i][1] + dx * w]);
    right.push([points[i][0] + dy * w, points[i][1] - dx * w]);
  }
  const all = [...left, ...right.reverse()];
  return 'M' + all.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L') + ' Z';
}

/** Zamknięty kontur (np. oko): pętla z lekkim zachodzeniem końców jak przy rysowaniu markerem. */
export function loop(cx: number, cy: number, rx: number, ry: number, width: number, seed: number, start = -2.6): string {
  const pts = arc(cx, cy, rx, ry, start, start + Math.PI * 2 + 0.35, 40);
  // spłaszczenie dołu (kształt migdała) + lekkie nierówności
  const r = rng(seed + 7);
  const shaped = pts.map(([x, y]) => {
    const k = y > cy ? 0.92 : 1.03;
    return [x + (r() - 0.5) * 0.8, cy + (y - cy) * k + (r() - 0.5) * 0.8] as P;
  });
  return brush(shaped, width, seed, 0.35, 0.22);
}

/** Wypełniony „krąg” z lekko nierównym brzegiem (źrenica). */
export function blob(cx: number, cy: number, r0: number, seed: number): string {
  const r = rng(seed);
  const n = 18;
  const pts: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r0 * (1 + (r() - 0.5) * 0.12);
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L') + ' Z';
}

export function heartPath(cx: number, cy: number, s: number): P[] {
  // kontur serca do pociągnięcia pędzlem (jak w logo i wzorach)
  const pts: P[] = [];
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([cx + (x * s) / 16, cy - (y * s) / 16]);
  }
  return pts;
}

/** Ograniczenie wektora spojrzenia do koła o promieniu 1. */
export function clampGaze(x: number, y: number): [number, number] {
  const l = Math.hypot(x, y);
  return l > 1 ? [x / l, y / l] : [x, y];
}
