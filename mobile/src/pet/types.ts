// Wspólne typy rigu zwierzaka. Każdy gatunek ma własny rig (anatomia, sylwetka), ale ten sam opis pozy,
// dzięki czemu maszyna stanów (brain.ts) steruje psem i kotem bez znajomości ich rysunku.
export type Species = 'dog' | 'cat';
export type Stage = 'baby' | 'toddler' | 'young' | 'adult' | 'mature';
export type Posture = 'sit' | 'stand' | 'lie' | 'belly' | 'curl' | 'hind' | 'walk'; // walk = profil (SideRig)
export type Look = Record<string, string>;

export type Pose = {
  posture: Posture;
  x: number; // przesunięcie w pikselach rigu (300×300)
  y: number;
  facing: 1 | -1;
  tilt: number; // pochylenie całego ciała (deg)
  squashX: number;
  squashY: number;
  breath: number; // 0..1
  headRot: number; // deg
  headX: number;
  headY: number;
  gazeX: number; // -1..1
  gazeY: number;
  lid: number; // 0 = otwarte, 1 = zamknięte
  lidHappy: number; // 0..1 oczy „uśmiechnięte” (łuki)
  pupil: number; // rozmiar źrenic 0.6..1.4 (kot: szparki < 0.8)
  brow: number; // -1 smutne/obrażone .. 0 .. 1 zdziwione
  mouth: number; // 0..1 otwarcie pyszczka
  smile: number; // -1..1
  tongue: number; // 0..1
  chew: number; // faza żucia 0..1
  earL: number; // deg
  earR: number;
  tail: number; // deg
  legFL: number; // deg, przednia lewa (od strony widza)
  legFR: number;
  legBL: number;
  legBR: number;
  pawFLy: number; // uniesienie łapy (px)
  pawFRy: number;
  blush: number; // 0..1
  wet: number; // 0..1 mokra sierść
  fluff: number; // 0..1 nastroszenie po wysuszeniu
  purr: number; // 0..1 drgania przy mruczeniu
  zz: number; // 0..1 sen (oddech wolniejszy, „z” nad głową)
  hearts: number; // 0..1
  sweat: number; // 0..1 zmieszanie/nieśmiałość
  gait: number; // faza cyklu kroku 0..1 (tylko walk)
  run: number; // 0 stęp, 1 bieg/galop
};

export const BASE_POSE: Pose = {
  posture: 'sit', x: 0, y: 0, facing: 1, tilt: 0, squashX: 1, squashY: 1, breath: 0, headRot: 0, headX: 0, headY: 0,
  gazeX: 0, gazeY: 0.1, lid: 0, lidHappy: 0, pupil: 1, brow: 0, mouth: 0, smile: 0.4, tongue: 0, chew: 0,
  earL: 0, earR: 0, tail: 0, legFL: 0, legFR: 0, legBL: 0, legBR: 0, pawFLy: 0, pawFRy: 0, blush: 0.35,
  wet: 0, fluff: 0, purr: 0, zz: 0, hearts: 0, sweat: 0, gait: 0, run: 0,
};

// Etapy rozwoju zmieniają budowę i detale, nie tylko skalę:
// paw — wielkość łapek (maluch „dorasta do łap”), tuft — czubek włosów na głowie (0 brak, 1 lok, 2 trzy loki),
// sparkle — drugi błysk w oku, droop — lekko opadające powieki, ruff — jaśniejsza kryza na piersi,
// grey — siwy pyszczek i brwi, lanky — smukłość nastolatka (węższy tułów, dłuższe łapy).
export type Build = {
  head: number; body: number; leg: number; ear: number; eye: number; muzzle: number; tail: number; size: number;
  grey: number; paw: number; tuft: 0 | 1 | 2; sparkle: boolean; droop: number; ruff: number;
};

export const BUILD: Record<Stage, Build> = {
  baby: { head: 1.24, body: 0.74, leg: 0.62, ear: 0.8, eye: 1.34, muzzle: 0.7, tail: 0.5, size: 0.68, grey: 0, paw: 1.28, tuft: 2, sparkle: true, droop: 0, ruff: 0 },
  toddler: { head: 1.12, body: 0.82, leg: 0.8, ear: 0.96, eye: 1.18, muzzle: 0.84, tail: 0.74, size: 0.8, grey: 0, paw: 1.2, tuft: 1, sparkle: true, droop: 0, ruff: 0 },
  young: { head: 1, body: 0.88, leg: 1.1, ear: 1.1, eye: 1.04, muzzle: 0.98, tail: 1, size: 0.92, grey: 0, paw: 1.04, tuft: 0, sparkle: false, droop: 0, ruff: 0 },
  adult: { head: 1, body: 1, leg: 1, ear: 1.04, eye: 1, muzzle: 1, tail: 1, size: 1, grey: 0, paw: 1, tuft: 0, sparkle: false, droop: 0, ruff: 0 },
  mature: { head: 1, body: 1.06, leg: 0.98, ear: 1.04, eye: 0.95, muzzle: 1.05, tail: 1.02, size: 1.02, grey: 1, paw: 1, tuft: 0, sparkle: false, droop: 0.16, ruff: 1 },
};
export const STAGES: Stage[] = ['baby', 'toddler', 'young', 'adult', 'mature'];
export const STAGE_LEVEL: Record<Stage, number> = { baby: 1, toddler: 5, young: 12, adult: 25, mature: 40 }; // jak STAGES w backend/app/petgame/catalog.py
export const stageOf = (level: number): Stage => [...STAGES].reverse().find((s) => level >= STAGE_LEVEL[s]) ?? 'baby';

export type RigProps = { pose: Pose; look: Look; stage: Stage; dirt?: number[]; outfit?: Record<string, string>; size: number; name?: string };
