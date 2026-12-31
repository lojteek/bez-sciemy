// Punkty kontrolne rigu (w układzie viewBox 300×300) liczone tymi samymi wzorami co rysunek:
// pyszczek (karmienie), strefy dotyku (głowa, broda, grzbiet, brzuch).
import { BUILD, type Posture, type Species, type Stage } from './types';

const GROUND = 284;
const scaled = (y: number, s: number) => GROUND - (GROUND - y) * s;

export function headBox(species: Species, stage: Stage) {
  const b = BUILD[stage];
  const dog = species === 'dog';
  const neckY = dog ? 168 - (b.body - 1) * 26 + (1 - b.leg) * 20 : 176 - (b.body - 1) * 26 + (1 - b.leg) * 24;
  const hh = (dog ? 51 : 50) * b.head;
  const hw = (dog ? 60 : 64) * b.head;
  const hcy = neckY - hh * (dog ? 0.62 : 0.6);
  const mouthY = dog ? hcy + hh * 0.42 - 10 * b.muzzle + 16 : hcy + hh * 0.36 + 14;
  const s = b.size;
  const sx = (x: number) => 150 + (x - 150) * s;
  return {
    mouth: { x: 150, y: scaled(mouthY, s) },
    head: { x1: sx(150 - hw), x2: sx(150 + hw), y1: scaled(hcy - hh, s), y2: scaled(hcy + hh, s) },
    neckY: scaled(neckY, s),
    chinY: scaled(hcy + hh * 0.8, s),
  };
}

export type Zone = 'head' | 'chin' | 'back' | 'belly' | 'none';
/** x, y w układzie 0..300. */
export function zoneAt(species: Species, stage: Stage, posture: Posture, x: number, y: number): Zone {
  if (posture === 'belly') return y > 190 ? 'belly' : 'head';
  const h = headBox(species, stage);
  if (x < h.head.x1 - 30 || x > h.head.x2 + 30 || y < h.head.y1 - 20 || y > 292) return 'none';
  if (y < h.head.y2) return y > h.chinY && Math.abs(x - 150) < 30 ? 'chin' : 'head';
  return Math.abs(x - 150) < 40 ? 'belly' : 'back';
}

/** Brud widoczny na sierści z poziomu higieny: najpierw łapy i brzuch, potem tułów, na końcu głowa.
 * Wartości 0..1 na każdą z 18 plam rigu (indeksy 0–5 głowa, 6+ tułów). */
const DIRT_ORDER = [14, 15, 12, 13, 11, 9, 10, 17, 8, 6, 7, 16, 3, 4, 5, 0, 1, 2];
export function dirtFromHygiene(h: number): number[] {
  const n = Math.round(((100 - h) / 100) * 18 * 1.15);
  const d = new Array(18).fill(0);
  DIRT_ORDER.slice(0, Math.min(18, n)).forEach((i, k) => (d[i] = k < n - 1 ? 1 : 0.6));
  return h >= 95 ? new Array(18).fill(0) : d;
}
/** Środek plamy w układzie widoku 300×300 (po skali etapu), do pomiaru pokrycia przy myciu. */
export function spotToView(stage: Stage, x: number, y: number) {
  const s = BUILD[stage].size;
  return { x: 150 + (x - 150) * s, y: GROUND - (GROUND - y) * s };
}
