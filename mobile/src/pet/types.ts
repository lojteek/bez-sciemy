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

// proporcje etapów rozwoju — zmieniają budowę, nie tylko skalę
export type Build = { head: number; body: number; leg: number; ear: number; eye: number; muzzle: number; tail: number; size: number; grey: number };
export const BUILD: Record<Stage, Build> = {
  baby: { head: 1.18, body: 0.72, leg: 0.68, ear: 0.82, eye: 1.3, muzzle: 0.75, tail: 0.6, size: 0.7, grey: 0 },
  toddler: { head: 1.1, body: 0.82, leg: 0.8, ear: 0.9, eye: 1.18, muzzle: 0.85, tail: 0.78, size: 0.8, grey: 0 },
  young: { head: 1.02, body: 0.93, leg: 0.95, ear: 1, eye: 1.06, muzzle: 0.95, tail: 0.92, size: 0.9, grey: 0 },
  adult: { head: 1, body: 1, leg: 1, ear: 1.04, eye: 1, muzzle: 1, tail: 1, size: 1, grey: 0 },
  mature: { head: 1, body: 1.04, leg: 1, ear: 1.06, eye: 0.96, muzzle: 1.04, tail: 1.04, size: 1.02, grey: 1 },
};

export type RigProps = { pose: Pose; look: Look; stage: Stage; dirt?: number[]; outfit?: Record<string, string>; size: number; name?: string };
