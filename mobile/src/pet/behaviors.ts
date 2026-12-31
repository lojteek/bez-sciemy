// Biblioteka zachowań. Każde zachowanie modyfikuje pozę w funkcji postępu (0..1) i czasu,
// ma własną długość, wagę wyboru (potrzeby, charakter, pokój) i dotyczy psa, kota lub obu.
import type { Pose, Posture, Species, Stage } from './types';

export type Room = 'kitchen' | 'bath' | 'bedroom' | 'living' | 'wardrobe' | 'garden' | 'play' | 'games' | 'adopt';
export type Interaction = 'none' | 'pet_head' | 'pet_back' | 'pet_belly' | 'chin' | 'tickle' | 'lifted' | 'food_near' | 'brush' | 'soap' | 'shower' | 'towel';
export type Ctx = {
  species: Species;
  personality: string;
  mood: string; // hungry | tired | dirty | bored | lonely | happy | calm | sleeping
  room: Room;
  time: number; // s
  focus: { x: number; y: number } | null; // -1..1 względem rigu (palec, jedzenie, zabawka)
  interaction: Interaction;
  wet: number;
  reduce: boolean;
  bed?: boolean; // leży w łóżku (sypialnia)
  move?: number; // -1..1: zwierzak przemieszcza się po pokoju (bieg w stronę zabawki)
  stage?: Stage; // etap rozwoju: inne zachowania, tempo i wysokość skoków
};
export type Behavior = {
  id: string;
  species?: Species;
  dur: [number, number];
  posture?: Posture;
  idle?: boolean; // może zostać wybrane samo, bez interakcji
  stages?: Stage[]; // tylko na tych etapach rozwoju (brak = na każdym)
  weight?: (c: Ctx) => number;
  apply: (p: Pose, t: number, time: number, c: Ctx) => void;
};

export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const bell = (t: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
const osc = (time: number, hz: number, a = 1) => Math.sin(time * Math.PI * 2 * hz) * a;
const ramp = (t: number, a = 0.15) => Math.min(1, t / a, (1 - t) / a);
const pers = (c: Ctx, k: string, w: number) => (c.personality === k ? w : 1);
const roomy = (c: Ctx) => (c.room === 'bath' || c.bed ? 0 : 1); // nie w wannie ani w łóżku

export const BEHAVIORS: Behavior[] = [
  // ---------------- wspólne: bezczynność ----------------
  { id: 'look_around', dur: [2.4, 4], idle: true, weight: (c) => 3 * pers(c, 'curious', 1.8), apply: (p, t) => {
    const k = ramp(t, 0.2);
    p.gazeX = Math.sin(t * Math.PI * 2) * 0.9 * k;
    p.headRot = Math.sin(t * Math.PI * 2) * 9 * k;
    p.earL = p.earR = -4 * k;
  } },
  { id: 'yawn', dur: [1.6, 2.2], idle: true, weight: (c) => (c.mood === 'tired' ? 6 : 1) * pers(c, 'lazy', 2.5), apply: (p, t) => {
    const k = bell(t);
    p.mouth = k * 1;
    p.lid = Math.max(p.lid, k * 0.85);
    p.headRot = -k * 6;
    p.headY = -k * 4;
    p.brow = -k * 0.3;
    p.earL = p.earR = k * 10;
  } },
  { id: 'stretch', dur: [2, 2.6], idle: true, posture: 'stand', weight: (c) => (c.mood === 'tired' ? 2 : 1) * pers(c, 'lazy', 1.6), apply: (p, t) => {
    const k = bell(t);
    p.tilt = k * 10;
    p.squashX = 1 + k * 0.08;
    p.squashY = 1 - k * 0.05;
    p.lid = k * 0.9;
    p.mouth = k * 0.5;
    p.tail = k * 25;
  } },
  { id: 'scratch', dur: [1.4, 2], idle: true, weight: (c) => (c.mood === 'dirty' ? 6 : 0.8), apply: (p, t, time) => {
    const k = ramp(t, 0.15);
    p.headRot = -12 * k;
    p.legFR = (40 + osc(time, 6, 12)) * k;
    p.pawFRy = 24 * k;
    p.lid = 0.6 * k;
    p.lidHappy = k > 0.5 ? 0.6 : 0;
  } },
  { id: 'sniff', dur: [1.6, 2.6], idle: true, weight: (c) => 2 * pers(c, 'curious', 2), apply: (p, t, time) => {
    const k = ramp(t, 0.2);
    p.headY = 10 * k;
    p.headRot = osc(time, 0.6, 10) * k;
    p.gazeY = 0.8 * k;
    p.mouth = Math.max(0, osc(time, 7, 0.15)) * k;
    p.squashY = 1 - 0.02 * k;
  } },
  { id: 'head_tilt', dur: [1.4, 2], idle: true, weight: (c) => 2 * pers(c, 'curious', 2), apply: (p, t) => {
    const k = ease(Math.min(1, t * 3)) * (t > 0.8 ? (1 - t) * 5 : 1);
    p.headRot = 16 * k;
    p.earL = -10 * k;
    p.earR = 8 * k;
    p.brow = 0.4 * k;
    p.gazeY = -0.2 * k;
  } },
  { id: 'lie_down', dur: [5, 9], idle: true, posture: 'lie', weight: (c) => (c.mood === 'tired' ? 5 : 1.4) * pers(c, 'lazy', 2.2), apply: (p, t, time) => {
    p.lid = t > 0.3 && t < 0.85 ? 0.55 + osc(time, 0.2, 0.15) : 0.1;
    p.tail = osc(time, 0.3, 8);
  } },
  { id: 'roll', dur: [1.8, 2.4], idle: true, posture: 'belly', weight: (c) => 1 * pers(c, 'mischief', 2) * pers(c, 'energetic', 1.5), apply: (p, t, time) => {
    p.tilt = osc(time, 1.4, 14);
    p.lidHappy = 1;
    p.tongue = 0.5;
    p.legBL = osc(time, 3, 14);
    p.legBR = -osc(time, 3, 14);
  } },
  { id: 'walk', dur: [2.2, 3.4], idle: true, posture: 'stand', weight: (c) => 2.2 * pers(c, 'energetic', 1.6), apply: (p, t, time) => {
    const step = osc(time, 2.2, 1);
    p.legFL = step * 12;
    p.legFR = -step * 12;
    p.legBL = -step * 12;
    p.legBR = step * 12;
    p.y = -Math.abs(step) * 3;
    p.headRot = step * 2;
    p.tail = osc(time, 2.2, 14);
  } },
  { id: 'run', dur: [1.2, 1.8], idle: true, posture: 'stand', weight: (c) => 1 * pers(c, 'energetic', 2.6), apply: (p, t, time) => {
    const step = osc(time, 4.5, 1);
    p.legFL = p.legFR = step * 22;
    p.legBL = p.legBR = -step * 22;
    p.y = -Math.abs(step) * 9;
    p.earL = p.earR = -14;
    p.tongue = 0.6;
    p.tilt = -4;
  } },
  { id: 'hop', dur: [1.2, 1.6], idle: true, weight: (c) => (c.mood === 'happy' ? 2.5 : 0.6) * pers(c, 'energetic', 2), apply: (p, t) => {
    const j = Math.abs(Math.sin(t * Math.PI * 2));
    p.y = -j * 30;
    p.squashY = 1 + (j - 0.5) * 0.08;
    p.squashX = 1 - (j - 0.5) * 0.06;
    p.lidHappy = 1;
    p.mouth = 0.5;
    p.earL = p.earR = -16 * j;
    p.tail = 28;
  } },
  { id: 'sit_still', dur: [2, 4], idle: true, weight: () => 2.5, apply: (p, t, time) => {
    p.gazeX = osc(time, 0.15, 0.3);
  } },
  { id: 'bored', dur: [2, 3], idle: true, weight: (c) => (c.mood === 'bored' ? 6 : 0.4), apply: (p, t, time) => {
    const k = ramp(t);
    p.lid = 0.45 * k;
    p.brow = -0.5 * k;
    p.smile = -0.3 * k;
    p.headY = 6 * k;
    p.earL = p.earR = 12 * k;
    p.y = Math.max(0, osc(time, 0.4, 2));
  } },
  { id: 'sulk', dur: [1.8, 2.6], idle: true, weight: (c) => (c.mood === 'lonely' ? 3 : 0.3) * pers(c, 'mischief', 1.4), apply: (p, t) => {
    const k = ramp(t, 0.2);
    p.headRot = -18 * k;
    p.gazeX = -0.9 * k;
    p.brow = -0.9 * k;
    p.smile = -0.6 * k;
    p.lid = 0.35 * k;
    p.tail = -10 * k;
  } },
  { id: 'beg_play', dur: [1.8, 2.4], idle: true, posture: 'stand', weight: (c) => (c.mood === 'bored' ? 5 : 0.7) * pers(c, 'energetic', 1.5), apply: (p, t, time) => {
    p.tilt = -8;
    p.squashY = 0.96;
    p.legFL = p.legFR = 18;
    p.tail = osc(time, 3, 26);
    p.mouth = 0.4;
    p.brow = 0.5;
    p.y = -Math.max(0, osc(time, 1.6, 8));
  } },
  { id: 'hide', dur: [2, 2.8], idle: true, weight: (c) => 1.2 * pers(c, 'shy', 3.5), apply: (p, t) => {
    const k = ramp(t, 0.2);
    p.squashY = 1 - 0.08 * k;
    p.headY = 10 * k;
    p.legFL = p.legFR = 0;
    p.pawFLy = p.pawFRy = 50 * k; // łapki zasłaniają oczy
    p.lid = 0.9 * k;
    p.blush = 0.35 + 0.5 * k;
    p.sweat = k;
    p.earL = p.earR = 18 * k;
  } },
  { id: 'dance', dur: [2.2, 3], idle: true, posture: 'hind', weight: (c) => (c.mood === 'happy' ? 1.6 : 0.2) * pers(c, 'energetic', 1.5), apply: (p, t, time) => {
    p.tilt = osc(time, 1.6, 10);
    p.x = osc(time, 0.8, 6);
    p.legFL = 30 + osc(time, 1.6, 20);
    p.legFR = 30 - osc(time, 1.6, 20);
    p.lidHappy = 1;
    p.mouth = 0.6;
    p.tail = osc(time, 3, 20);
  } },
  { id: 'shake_off', dur: [1, 1.3], weight: (c) => (c.wet > 0.3 ? 40 : 0), idle: true, posture: 'stand', apply: (p, t, time) => {
    const k = bell(t);
    p.tilt = osc(time, 7, 10) * k;
    p.headRot = osc(time, 7, -14) * k;
    p.earL = osc(time, 7, 30) * k;
    p.earR = -osc(time, 7, 30) * k;
    p.lid = 0.9 * k;
    p.fluff = Math.min(1, t * 1.4);
  } },
  { id: 'surprised', dur: [0.8, 1.1], apply: (p, t) => {
    const k = bell(Math.min(1, t * 1.6));
    p.y = -k * 14;
    p.brow = 1;
    p.pupil = 0.7;
    p.mouth = 0.45;
    p.earL = p.earR = -22 * k;
  } },
  { id: 'name_react', dur: [1.2, 1.5], apply: (p, t) => {
    const k = bell(t);
    p.headRot = 12 * k;
    p.earL = p.earR = -22 * k;
    p.brow = 0.8 * k;
    p.gazeX = 0;
    p.gazeY = -0.1;
    p.tail = 30 * k;
    p.y = -8 * k;
  } },
  { id: 'partner_arrive', dur: [1.8, 2.2], apply: (p, t, time) => {
    p.y = -Math.abs(Math.sin(t * Math.PI * 3)) * 22;
    p.lidHappy = 1;
    p.mouth = 0.6;
    p.tail = osc(time, 4, 30);
    p.earL = p.earR = -18;
    p.hearts = bell(t);
  } },
  { id: 'hug', dur: [1.6, 2], posture: 'hind', apply: (p, t) => {
    const k = ramp(t, 0.2);
    p.legFL = p.legFR = 60 * k;
    p.pawFLy = p.pawFRy = 30 * k;
    p.lidHappy = 1;
    p.blush = 0.8;
    p.hearts = k;
  } },
  // ---------------- interakcje dotykiem ----------------
  { id: 'petted_head', dur: [0.6, 0.6], apply: (p, t, time, c) => {
    p.lidHappy = c.personality === 'shy' && t < 0.3 ? 0 : 1;
    p.earL = p.earR = 22;
    p.headY = 5;
    p.smile = 1;
    p.blush = 0.7;
    p.tail = osc(time, c.species === 'dog' ? 4 : 1, c.species === 'dog' ? 26 : 12);
    p.purr = c.species === 'cat' ? 1 : 0;
  } },
  { id: 'petted_belly', dur: [0.6, 0.6], posture: 'belly', apply: (p, t, time, c) => {
    p.lidHappy = 1;
    p.tongue = c.species === 'dog' ? 0.8 : 0;
    p.legBL = osc(time, c.species === 'dog' ? 5 : 2, 18);
    p.legFL = osc(time, 2, 10);
    p.purr = c.species === 'cat' ? 1 : 0;
    p.mouth = c.species === 'dog' ? 0.3 : 0;
  } },
  { id: 'petted_back', dur: [0.6, 0.6], apply: (p, t, time, c) => {
    p.lid = 0.7;
    p.tilt = osc(time, 0.6, 3);
    p.tail = c.species === 'cat' ? 20 + osc(time, 0.8, 12) : osc(time, 4, 26);
    p.purr = c.species === 'cat' ? 1 : 0;
    p.squashY = 0.98;
  } },
  { id: 'chin', dur: [0.6, 0.6], apply: (p, t, time, c) => {
    p.headRot = -6;
    p.headY = -6;
    p.lidHappy = 1;
    p.gazeY = -0.6;
    p.purr = c.species === 'cat' ? 1 : 0;
    p.smile = 1;
  } },
  { id: 'tickle', dur: [1.2, 1.4], apply: (p, t, time) => {
    p.tilt = osc(time, 6, 9) * bell(t);
    p.lidHappy = 1;
    p.mouth = 0.7;
    p.legFL = osc(time, 8, 20);
    p.legFR = -osc(time, 8, 20);
    p.blush = 0.9;
    p.y = -Math.abs(osc(time, 4, 6));
  } },
  { id: 'lifted', dur: [0.6, 0.6], posture: 'stand', apply: (p, t, time, c) => {
    p.legBL = 14 + osc(time, 1.2, 8);
    p.legBR = -14 - osc(time, 1.2, 8);
    p.legFL = 12;
    p.legFR = 12;
    p.brow = c.personality === 'shy' ? -0.4 : 0.6;
    p.mouth = 0.3;
    p.pupil = 1.1;
    p.tail = osc(time, 1.5, 18);
    p.sweat = c.personality === 'shy' ? 0.8 : 0;
  } },
  { id: 'food_near', dur: [0.4, 0.4], apply: (p, t, time, c) => {
    // śledzi jedzenie wzrokiem i otwiera pyszczek, gdy jest blisko (focus.y > 0 = przy pyszczku)
    const f = c.focus ?? { x: 0, y: 0 };
    const near = Math.max(0, 1 - Math.hypot(f.x, f.y - 0.1) * 1.6);
    p.gazeX = Math.max(-1, Math.min(1, f.x * 1.4));
    p.gazeY = Math.max(-1, Math.min(1, f.y * 1.4));
    p.headRot = f.x * 14;
    p.mouth = near * 0.9;
    p.tongue = c.species === 'dog' ? near * 0.4 : 0;
    p.brow = 0.4;
    p.pupil = 1.2;
    p.tail = osc(time, 3, 22);
  } },
  { id: 'eat', dur: [2.2, 2.6], apply: (p, t, time) => {
    p.headY = 8;
    p.gazeY = 0.9;
    p.chew = Math.max(0, osc(time, 3.2, 1));
    p.lid = t > 0.4 ? 0.5 : 0.2;
    p.earL = p.earR = 8 + osc(time, 3.2, 4);
  } },
  { id: 'drink', dur: [1.8, 2.2], apply: (p, t, time) => {
    p.headY = 14;
    p.gazeY = 1;
    p.tongue = Math.max(0, osc(time, 4, 0.8));
    p.lid = 0.4;
  } },
  { id: 'love_food', dur: [1.4, 1.6], apply: (p, t, time) => {
    p.y = -Math.abs(Math.sin(t * Math.PI * 2)) * 16;
    p.lidHappy = 1;
    p.mouth = 0.5;
    p.hearts = bell(t);
    p.tail = osc(time, 4, 28);
    p.blush = 0.9;
  } },
  { id: 'dislike_food', dur: [1.4, 1.6], apply: (p, t, time) => {
    const k = bell(t);
    p.headRot = -20 * k;
    p.gazeX = -0.8 * k;
    p.brow = -0.9 * k;
    p.tongue = 0.6 * k;
    p.smile = -0.8 * k;
    p.tilt = osc(time, 3, 3) * k;
  } },
  { id: 'refuse_full', dur: [1.2, 1.4], apply: (p, t, time) => {
    const k = bell(t);
    p.headRot = osc(time, 2.6, 14) * k;
    p.lid = 0.4;
    p.smile = 0.2;
    p.squashX = 1.04;
  } },
  { id: 'wake', dur: [1.6, 2], posture: 'sit', apply: (p, t) => {
    const k = bell(t);
    p.lid = 1 - Math.min(1, t * 2) * 0.9;
    p.mouth = k * 0.8;
    p.tilt = k * 4;
    p.earL = p.earR = -10 * k;
  } },
  { id: 'sleep', dur: [4, 4], posture: 'lie', apply: (p, t, time) => {
    p.lid = 1;
    p.zz = 1;
    p.earL = osc(time, 0.11, 4) + (Math.sin(time * 0.7) > 0.97 ? 8 : 0); // drgnięcie ucha
    p.legFL = Math.sin(time * 0.5) > 0.98 ? 6 : 0;
    p.tail = osc(time, 0.1, 6);
  } },
  { id: 'sleep_side', dur: [4, 4], posture: 'curl', apply: (p, t, time) => {
    p.lid = 1;
    p.zz = 1;
    p.earR = osc(time, 0.13, 4);
    p.tail = osc(time, 0.08, 6);
  } },
  // ---------------- zabawa w salonie ----------------
  { id: 'swat', dur: [0.55, 0.7], apply: (p, t, time, c) => {
    const k = bell(t);
    p.pawFLy = -26 * k;
    p.legFL = -30 * k;
    p.pupil = 1.35;
    p.brow = 0.5 * k;
    p.mouth = 0.4 * k;
    p.headRot = -6 * k;
    p.earL = p.earR = c.species === 'cat' ? 8 * k : -10 * k;
  } },
  { id: 'catch_jump', dur: [0.7, 0.8], posture: 'stand', apply: (p, t) => {
    const k = bell(t);
    p.y = -70 * k;
    p.squashY = 1 + 0.08 * k;
    p.squashX = 1 - 0.05 * k;
    p.mouth = 0.9 * k;
    p.pupil = 1.3;
    p.legFL = p.legFR = -24 * k;
    p.legBL = p.legBR = 18 * k;
    p.earL = p.earR = -20 * k;
  } },
  { id: 'carry', dur: [0.6, 0.6], posture: 'stand', apply: (p, t, time) => {
    p.mouth = 0.45;
    p.lidHappy = 0.6;
    p.tail = osc(time, 3, 22);
    p.earL = p.earR = -8;
  } },
  // ---------------- sztuczki (trening gestem; po opanowaniu także spontanicznie) ----------------
  { id: 'trick_sit', dur: [1.6, 1.9], weight: () => 0, apply: (p, t) => {
    const k = ramp(t, 0.2);
    p.y = 6 * bell(Math.min(1, t * 3)) ;
    p.squashY = 1 - 0.05 * bell(Math.min(1, t * 3));
    p.headY = -4 * k;
    p.gazeY = -0.3 * k;
    p.smile = 0.8;
    p.earL = p.earR = -6 * k;
  } },
  { id: 'trick_down', dur: [2, 2.4], posture: 'lie', weight: () => 0, apply: (p, t) => {
    const k = ramp(t, 0.2);
    p.headY = 4 * k;
    p.gazeY = -0.5 * k;
    p.lidHappy = 0.4 * k;
    p.tail = 10;
  } },
  { id: 'trick_spin', dur: [1.6, 1.8], posture: 'stand', weight: () => 0, apply: (p, t) => {
    // obrót wokół własnej osi: szerokość ciała i strona zwrotu zmieniają się jak przy okrążeniu
    const a = t * Math.PI * 2;
    p.squashX = 0.55 + 0.45 * Math.abs(Math.cos(a));
    p.facing = Math.cos(a) >= 0 ? 1 : -1;
    p.x = Math.sin(a) * 18;
    p.tilt = Math.sin(a) * 6;
    p.mouth = 0.4;
    p.lidHappy = 0.8;
    p.tail = Math.sin(a * 2) * 30;
  } },
  { id: 'trick_stay', dur: [2.6, 3], weight: () => 0, apply: (p, t, time) => {
    // siedzi bez ruchu, tylko oczy i ogon zdradzają, jak bardzo chce wstać
    p.gazeX = osc(time, 0.6, 0.25);
    p.gazeY = -0.2;
    p.tail = t > 0.6 ? osc(time, 5, 14) : 0;
    p.brow = 0.3;
    p.mouth = 0;
    p.smile = 0.3;
  } },
  { id: 'trick_jump', dur: [1, 1.1], posture: 'stand', weight: () => 0, apply: (p, t) => {
    const crouch = t < 0.25 ? bell(t / 0.5) : 0;
    const air = t >= 0.25 ? bell((t - 0.25) / 0.75) : 0;
    p.y = 10 * crouch - 96 * air;
    p.squashY = 1 - 0.12 * crouch + 0.1 * air;
    p.squashX = 1 + 0.1 * crouch - 0.06 * air;
    p.legFL = p.legFR = -30 * air;
    p.legBL = p.legBR = 26 * air;
    p.earL = p.earR = -24 * air;
    p.mouth = 0.6 * air;
    p.lidHappy = air;
  } },
  { id: 'trick_high_five', dur: [1.4, 1.6], posture: 'hind', weight: () => 0, apply: (p, t) => {
    const up = ramp(t, 0.3);
    const hit = t > 0.45 && t < 0.6 ? 1 : 0;
    p.legFR = 110 * up;
    p.pawFRy = 46 * up + hit * 6;
    p.legFL = 20 * up;
    p.headRot = -10 * up;
    p.lidHappy = up;
    p.mouth = 0.5 * up;
    p.hearts = hit;
    p.tail = 24 * up;
  } },
  { id: 'trick_stand', dur: [2, 2.3], posture: 'hind', weight: () => 0, apply: (p, t, time) => {
    const k = ramp(t, 0.2);
    p.legFL = p.legFR = 40 * k;
    p.pawFLy = p.pawFRy = 20 * k;
    p.tilt = osc(time, 1.2, 4) * k; // balansuje
    p.y = -8 * k;
    p.gazeY = -0.4 * k;
    p.smile = 0.9;
  } },
  { id: 'trick_perch', species: 'cat', dur: [1.4, 1.6], posture: 'stand', weight: () => 0, apply: (p, t) => {
    // skok na podwyższenie i lądowanie na czterech łapach
    const air = bell(Math.min(1, t / 0.6));
    const land = t > 0.6 ? 1 : 0;
    p.y = -70 * air - 52 * land;
    p.x = 40 * Math.min(1, t / 0.6);
    p.squashY = land ? 1 - 0.08 * bell((t - 0.6) / 0.4) : 1 + 0.08 * air;
    p.legFL = p.legFR = -26 * air;
    p.tail = 40 * air;
    p.lidHappy = land * 0.6;
  } },
  { id: 'trick_tunnel', species: 'cat', dur: [2, 2.2], posture: 'stand', weight: () => 0, apply: (p, t) => {
    // nisko przy ziemi, znika na chwilę i wyskakuje z drugiej strony
    const low = ramp(t, 0.15);
    p.squashY = 1 - 0.28 * low;
    p.squashX = 1 + 0.12 * low;
    p.y = 18 * low;
    p.x = -90 + 180 * t;
    p.earL = p.earR = 22 * low;
    p.pupil = 1.35;
    p.tail = -20 * low;
  } },
  { id: 'trick_target', species: 'cat', dur: [1.3, 1.5], weight: () => 0, apply: (p, t) => {
    const reach = bell(Math.min(1, t / 0.7));
    p.headX = 10 * reach;
    p.headY = -6 * reach;
    p.gazeX = 0.8;
    p.gazeY = -0.4;
    p.pupil = 1.3;
    p.legFR = -40 * reach;
    p.pawFRy = 30 * reach;
    p.smile = t > 0.7 ? 1 : 0.4;
  } },
  { id: 'trick_fail', dur: [1.2, 1.4], weight: () => 0, apply: (p, t) => {
    const k = bell(t);
    p.headRot = 16 * k;
    p.brow = 0.8 * k;
    p.gazeX = 0.4 * k;
    p.mouth = 0.15;
    p.earL = 18 * k;
    p.earR = -6 * k;
    p.sweat = 0.6 * k;
  } },
  { id: 'trick_proud', dur: [1.4, 1.6], weight: () => 0, apply: (p, t, time) => {
    const k = ramp(t, 0.15);
    p.lidHappy = k;
    p.mouth = 0.5 * k;
    p.tail = osc(time, 4, 28);
    p.blush = 0.8;
    p.hearts = 0.6 * k;
    p.chew = (time * 3) % 1;
  } },
  // ---------------- pies ----------------
  { id: 'wag', species: 'dog', dur: [1.6, 2.4], idle: true, weight: (c) => (c.mood === 'happy' ? 4 : 1.6), apply: (p, t, time) => {
    p.tail = osc(time, 4.5, 30);
    p.smile = 0.9;
    p.tilt = osc(time, 4.5, 1.5);
    p.mouth = 0.25;
  } },
  { id: 'pant', species: 'dog', dur: [1.8, 2.6], idle: true, weight: (c) => (c.room === 'garden' || c.room === 'living' ? 2.4 : 1.4), apply: (p, t, time) => {
    p.mouth = 0.55 + osc(time, 3, 0.1);
    p.tongue = 0.9;
    p.breath = (osc(time, 3, 1) + 1) / 2;
    p.lid = 0.15;
  } },
  { id: 'bark', species: 'dog', dur: [1.1, 1.4], idle: true, weight: (c) => 0.9 * pers(c, 'energetic', 1.8) * pers(c, 'shy', 0.3), apply: (p, t) => {
    const b = t < 0.25 || (t > 0.45 && t < 0.7) ? 1 : 0;
    p.mouth = b * 0.8;
    p.headY = -b * 4;
    p.squashY = 1 + b * 0.03;
    p.earL = p.earR = -b * 14;
    p.brow = 0.6;
  } },
  { id: 'give_paw', species: 'dog', dur: [1.6, 2], weight: () => 0, apply: (p, t) => {
    const k = ramp(t, 0.25);
    p.legFR = 64 * k;
    p.pawFRy = 16 * k;
    p.headRot = -8 * k;
    p.smile = 1;
    p.tail = 20;
  } },
  { id: 'chase_tail', species: 'dog', dur: [2.2, 2.8], idle: true, posture: 'stand', weight: (c) => 0.8 * pers(c, 'mischief', 2.5) * pers(c, 'energetic', 1.6), apply: (p, t, time) => {
    const ph = time * 2.6;
    p.facing = Math.sin(ph * Math.PI) >= 0 ? 1 : -1;
    p.squashX = Math.abs(Math.cos(ph * Math.PI)) * 0.7 + 0.3;
    p.headRot = 20;
    p.gazeX = 1;
    p.mouth = 0.4;
    p.tail = 40;
  } },
  { id: 'beg_food', species: 'dog', dur: [1.8, 2.4], idle: true, posture: 'hind', weight: (c) => (c.mood === 'hungry' ? 6 : 0.3) * (c.room === 'kitchen' ? 2 : 1), apply: (p, t, time) => {
    p.legFL = p.legFR = 36;
    p.pawFLy = p.pawFRy = 10 + osc(time, 1.4, 4);
    p.brow = 0.8;
    p.pupil = 1.3;
    p.tongue = 0.4;
    p.tail = osc(time, 3, 20);
  } },
  { id: 'dig', species: 'dog', dur: [1.8, 2.4], idle: true, posture: 'stand', weight: (c) => (c.room === 'garden' ? 4 : 0) * pers(c, 'mischief', 2), apply: (p, t, time) => {
    p.tilt = -10;
    p.headY = 10;
    p.legFL = osc(time, 5, 26);
    p.legFR = -osc(time, 5, 26);
    p.tail = osc(time, 3, 22);
    p.gazeY = 0.9;
  } },
  { id: 'belly_up', species: 'dog', dur: [2.4, 3.2], idle: true, posture: 'belly', weight: (c) => 0.8 * pers(c, 'cuddly', 3), apply: (p, t, time) => {
    p.lidHappy = 0.7;
    p.tongue = 0.6;
    p.legFL = osc(time, 0.8, 8);
    p.legBR = osc(time, 0.6, 8);
    p.brow = 0.4;
  } },
  { id: 'bring_toy', species: 'dog', dur: [2, 2.4], idle: true, weight: (c) => (c.mood === 'bored' ? 4 : 0.4) * (c.room === 'living' ? 2 : 1), apply: (p, t, time) => {
    p.y = -Math.max(0, osc(time, 2, 6));
    p.mouth = 0.3;
    p.tail = osc(time, 4, 26);
    p.brow = 0.6;
    p.gazeY = -0.3;
  } },
  // ---------------- kot ----------------
  { id: 'knead', species: 'cat', dur: [2.2, 3], idle: true, weight: (c) => (c.room === 'bedroom' ? 3 : 1) * pers(c, 'cuddly', 2.4), apply: (p, t, time) => {
    p.pawFLy = Math.max(0, osc(time, 1.6, 10));
    p.pawFRy = Math.max(0, -osc(time, 1.6, 10));
    p.lid = 0.75;
    p.purr = 1;
    p.smile = 0.8;
  } },
  { id: 'groom_paw', species: 'cat', dur: [2.2, 3], idle: true, weight: (c) => (c.mood === 'dirty' ? 4 : 2), apply: (p, t, time) => {
    const k = ramp(t, 0.15);
    p.legFR = 40 * k;
    p.pawFRy = 46 * k;
    p.headRot = -10 * k;
    p.lid = 0.8 * k;
    p.tongue = Math.max(0, osc(time, 3, 0.9)) * k;
    p.mouth = 0.2 * k;
  } },
  { id: 'lick_fur', species: 'cat', dur: [1.8, 2.4], idle: true, weight: () => 1.5, apply: (p, t, time) => {
    const k = ramp(t, 0.2);
    p.headRot = 34 * k;
    p.headY = 16 * k;
    p.lid = 0.9 * k;
    p.tongue = Math.max(0, osc(time, 2.6, 0.9)) * k;
  } },
  { id: 'slow_blink', species: 'cat', dur: [1.8, 2.2], idle: true, weight: (c) => (c.mood === 'happy' || c.mood === 'calm' ? 2.6 : 1) * pers(c, 'cuddly', 1.6), apply: (p, t) => {
    p.lid = bell(t) * 0.98;
    p.smile = 0.6;
    p.blush = 0.5;
  } },
  { id: 'ear_twitch', species: 'cat', dur: [0.8, 1.2], idle: true, weight: () => 2, apply: (p, t) => {
    p.earR = t < 0.2 || (t > 0.4 && t < 0.55) ? -18 : 0;
    p.gazeX = 0.5;
  } },
  { id: 'tail_swish', species: 'cat', dur: [1.8, 2.6], idle: true, weight: (c) => 2 * pers(c, 'curious', 1.4), apply: (p, t, time) => {
    p.tail = osc(time, 0.9, 22);
    p.gazeX = osc(time, 0.45, 0.6);
  } },
  { id: 'cat_stretch', species: 'cat', dur: [2.2, 2.8], idle: true, posture: 'stand', weight: (c) => (c.mood === 'tired' ? 3 : 1.2), apply: (p, t) => {
    const k = bell(t);
    p.tilt = -k * 12; // przód w dół, kuperek w górę
    p.legFL = p.legFR = -k * 22;
    p.squashX = 1 + k * 0.1;
    p.lid = k;
    p.mouth = k * 0.6;
    p.tail = 30 * k;
  } },
  { id: 'loaf', species: 'cat', dur: [5, 8], idle: true, posture: 'lie', weight: (c) => 2.2 * pers(c, 'lazy', 2), apply: (p, t, time) => {
    p.lid = 0.55 + osc(time, 0.15, 0.2);
    p.tail = osc(time, 0.3, 6);
    p.purr = 0.4;
  } },
  { id: 'rub', species: 'cat', dur: [2, 2.6], idle: true, weight: (c) => (c.mood === 'lonely' ? 4 : 1) * pers(c, 'cuddly', 2.5), apply: (p, t, time) => {
    p.tilt = osc(time, 0.8, 10);
    p.headRot = osc(time, 0.8, 18);
    p.lid = 0.85;
    p.tail = 30;
    p.purr = 1;
  } },
  { id: 'hunt_crouch', species: 'cat', dur: [1.8, 2.2], idle: true, posture: 'stand', weight: (c) => 1 * pers(c, 'mischief', 2.2) * pers(c, 'curious', 1.6), apply: (p, t, time) => {
    const pounce = t > 0.78;
    p.squashY = pounce ? 1.05 : 0.9;
    p.squashX = pounce ? 0.96 : 1.06;
    p.y = pounce ? -26 * bell((t - 0.78) / 0.22) : 0;
    p.tail = pounce ? 40 : osc(time, 5, 8);
    p.pupil = 1.4;
    p.x = Math.sin(time * 18) * (pounce ? 0 : 1.2); // kręcenie kuperkiem
    p.earL = p.earR = -6;
  } },
  { id: 'knock_item', species: 'cat', dur: [1.8, 2.2], idle: true, weight: (c) => (c.room === 'kitchen' || c.room === 'living' ? 1.4 : 0) * pers(c, 'mischief', 3), apply: (p, t) => {
    const k = ramp(t, 0.2);
    p.legFR = (t > 0.5 && t < 0.7 ? 70 : 30) * k;
    p.pawFRy = 30 * k;
    p.gazeX = 0.8;
    p.gazeY = 0.3;
    p.brow = -0.2;
    p.smile = 0.6;
  } },
  { id: 'meow', species: 'cat', dur: [1, 1.3], idle: true, weight: (c) => (c.mood === 'hungry' || c.mood === 'lonely' ? 3 : 0.8) * pers(c, 'shy', 0.4), apply: (p, t) => {
    const k = bell(t);
    p.mouth = k * 0.7;
    p.headRot = 6 * k;
    p.brow = 0.6 * k;
    p.gazeY = -0.3;
  } },

  // ---------------- etapy rozwoju: maluch ----------------
  { id: 'tumble', stages: ['baby', 'toddler'], dur: [1.8, 2.2], idle: true, weight: (c) => roomy(c) * (c.stage === 'baby' ? 2.4 : 1.2) * pers(c, 'energetic', 1.5), apply: (p, t) => {
    // niezdarny maluch: chwieje się, przewraca na bok i z trudem siada z powrotem
    const fall = t < 0.35 ? ease(t / 0.35) : t < 0.6 ? 1 : 1 - ease((t - 0.6) / 0.4);
    p.tilt = Math.sin(t * 30) * 4 * (1 - fall) + fall * 62;
    p.y = fall * 10;
    p.squashY = 1 - fall * 0.06;
    p.brow = fall * 0.8;
    p.mouth = t > 0.3 && t < 0.62 ? 0.6 : 0;
    p.gazeX = -fall * 0.6;
    p.legFL = p.legFR = fall * 26;
    p.earL = p.earR = fall * 18;
    p.sweat = t > 0.6 ? 0.5 * bell((t - 0.6) / 0.4) : 0;
    p.smile = t > 0.75 ? 0.8 : 0.2;
  } },
  { id: 'hiccup', stages: ['baby', 'toddler'], dur: [2, 2.6], idle: true, weight: (c) => (c.stage === 'baby' ? 1.6 : 0.8), apply: (p, t) => {
    // czkawka: trzy podskoki z zaskoczoną miną
    const h = [0.15, 0.45, 0.75].reduce((a, at) => Math.max(a, bell((t - at) / 0.1)), 0);
    p.y = -h * 9;
    p.squashY = 1 + h * 0.06;
    p.lid = 0;
    p.pupil = 1 + h * 0.25;
    p.brow = 0.4 + h * 0.6;
    p.mouth = h * 0.35;
    p.earL = p.earR = -h * 16;
    p.smile = 0.1;
  } },
  { id: 'nod_off', stages: ['baby', 'toddler'], dur: [3.2, 4], idle: true, weight: (c) => (c.mood === 'tired' ? 5 : 1.3) * (c.stage === 'baby' ? 1.6 : 1) * pers(c, 'lazy', 2), apply: (p, t) => {
    // zasypia na siedząco: głowa opada, oczy się kleją, nagłe przebudzenie
    const drop = t < 0.8 ? ease(t / 0.8) : 0;
    const jolt = t >= 0.8 ? bell((t - 0.8) / 0.2) : 0;
    p.lid = Math.max(p.lid, drop * 0.96);
    p.headY = drop * 9 - jolt * 4;
    p.headRot = drop * 10 * Math.sin(t * 6);
    p.earL = p.earR = drop * 14;
    p.zz = drop > 0.85 ? (drop - 0.85) * 6 : 0;
    p.pupil = 1 + jolt * 0.3;
    p.brow = jolt * 0.9;
    p.smile = 0.3;
  } },
  { id: 'squeak', stages: ['baby'], dur: [1, 1.3], idle: true, weight: (c) => 1.1 * pers(c, 'curious', 1.4), apply: (p, t) => {
    // pierwsze „hau” / „miau”: wielka buzia, mały dźwięk, sam siebie zaskakuje
    const k = bell(t / 0.45);
    p.mouth = k;
    p.headRot = -k * 6;
    p.y = -bell((t - 0.4) / 0.25) * 7;
    p.pupil = t > 0.45 ? 1.3 : 1;
    p.brow = t > 0.45 ? 0.8 : 0;
    p.earL = p.earR = -k * 12;
  } },
  // ---------------- etapy rozwoju: młody (nastolatek pełen energii) ----------------
  { id: 'zoomies', stages: ['toddler', 'young'], dur: [2.2, 2.8], idle: true, posture: 'walk', weight: (c) => roomy(c) * (c.mood === 'happy' ? 2.2 : 1) * (c.stage === 'young' ? 1.8 : 1) * pers(c, 'energetic', 2.4) * pers(c, 'lazy', 0.3), apply: (p, t, time) => {
    // szaleńcze bieganie tam i z powrotem po pokoju
    const leg = Math.floor(t * 3);
    p.facing = leg % 2 ? -1 : 1;
    p.x = Math.sin(t * Math.PI * 3) * 28;
    p.run = 1;
    p.gait = (time * 2.8) % 1;
    p.earL = p.earR = -14;
    p.tongue = 0.6;
    p.gazeX = p.facing * 0.8;
    p.tail = Math.sin(time * 18) * 20;
  } },
  { id: 'pounce', stages: ['toddler', 'young'], dur: [1.6, 2], idle: true, weight: (c) => roomy(c) * 1.3 * pers(c, 'mischief', 2) * pers(c, 'curious', 1.4), apply: (p, t) => {
    // czai się na niewidzialną muchę i skacze; maluch ląduje na nosie
    const crouch = t < 0.5 ? ease(t / 0.5) : 0;
    const jump = t >= 0.5 && t < 0.8 ? bell((t - 0.5) / 0.3) : 0;
    p.squashY = 1 - crouch * 0.1;
    p.squashX = 1 + crouch * 0.06;
    p.headY = crouch * 8;
    p.gazeY = -0.4 + crouch * 0.3;
    p.gazeX = Math.sin(t * 9) * 0.5 * crouch;
    p.pupil = 1 + crouch * 0.4;
    p.tail = crouch * Math.sin(t * 40) * 14;
    p.y = -jump * 34;
    p.legFL = p.legFR = -jump * 40;
    p.mouth = jump * 0.5;
    p.tilt = t > 0.8 ? bell((t - 0.8) / 0.2) * -10 : 0;
    p.smile = t > 0.85 ? 0.9 : 0.3;
  } },
  { id: 'show_off', stages: ['young'], dur: [1.8, 2.2], idle: true, posture: 'stand', weight: (c) => roomy(c) * (c.mood === 'happy' ? 2 : 0.8) * pers(c, 'energetic', 1.6), apply: (p, t) => {
    // pokazuje, co już potrafi: obrót w miejscu i dumna poza
    const spin = t < 0.55 ? ease(t / 0.55) : 1;
    p.facing = Math.cos(spin * Math.PI * 2) >= 0 ? 1 : -1;
    p.squashX = Math.max(0.35, Math.abs(Math.cos(spin * Math.PI * 2)));
    p.y = -bell(t / 0.55) * 10;
    p.headRot = t > 0.6 ? -8 : 0;
    p.lidHappy = t > 0.6 ? 1 : 0;
    p.tail = 30;
    p.smile = 1;
  } },
  // ---------------- etapy rozwoju: dojrzały (spokojny, mądry) ----------------
  { id: 'doze', stages: ['mature'], dur: [4, 6], idle: true, weight: (c) => 2.6 * pers(c, 'lazy', 1.6), apply: (p, t, time) => {
    // błoga drzemka na siedząco z uśmiechem; co jakiś czas uchyla oko
    const peek = bell((t - 0.6) / 0.12);
    p.lid = Math.max(0.15, 0.9 - peek * 0.6);
    p.smile = 0.9;
    p.headY = 4 + osc(time, 0.25, 1.5);
    p.breath = (Math.sin(time * Math.PI * 2 * 0.25) + 1) / 2;
    p.earL = p.earR = 8;
  } },
  { id: 'sigh', stages: ['adult', 'mature'], dur: [1.8, 2.2], idle: true, weight: (c) => (c.stage === 'mature' ? 1.8 : 0.6), apply: (p, t) => {
    // zadowolone westchnienie: wdech, wypuszczenie powietrza, oklapnięte uszy
    const inh = t < 0.4 ? ease(t / 0.4) : 1 - ease((t - 0.4) / 0.6);
    p.squashY = 1 + inh * 0.05;
    p.squashX = 1 + inh * 0.03;
    p.headY = -inh * 4;
    p.lid = 0.25 + (1 - inh) * 0.3 * (t > 0.4 ? 1 : 0);
    p.mouth = t > 0.4 && t < 0.7 ? 0.2 : 0;
    p.earL = p.earR = t > 0.45 ? 12 : 0;
    p.smile = 0.7;
  } },
  { id: 'wise_watch', stages: ['adult', 'mature'], dur: [3, 4], idle: true, weight: (c) => (c.stage === 'mature' ? 1.8 : 0.5) * pers(c, 'shy', 1.4), apply: (p, t) => {
    // powolne, uważne rozglądanie i porozumiewawcze skinięcie
    p.gazeX = Math.sin(t * Math.PI) * 0.6;
    p.headRot = Math.sin(t * Math.PI) * 5;
    p.lid = 0.2;
    const nod = bell((t - 0.78) / 0.2);
    p.headY = nod * 6;
    p.lidHappy = nod > 0.4 ? 1 : 0;
    p.smile = 0.6;
  } },
  { id: 'careful_lie', stages: ['mature'], dur: [5, 8], idle: true, posture: 'lie', weight: (c) => 1.6 * pers(c, 'lazy', 1.5), apply: (p, t, time) => {
    // dojrzały kładzie się powoli (squash przy kładzeniu) i spokojnie obserwuje
    const down = Math.min(1, t / 0.12);
    p.squashY = 0.94 + down * 0.06;
    p.lid = 0.35;
    p.gazeX = osc(time, 0.1, 0.4);
    p.smile = 0.6;
    p.tail = osc(time, 0.4, 6);
  } },
];

export const BY_ID: Record<string, Behavior> = Object.fromEntries(BEHAVIORS.map((b) => [b.id, b]));
export const countFor = (s: Species) => BEHAVIORS.filter((b) => !b.species || b.species === s).length;

// Etap rozwoju zmienia, jak często zwierzak wybiera dane zachowanie (maluch więcej śpi i się przewraca,
// młody ciągle biega, dojrzały jest spokojniejszy). Mnożnik do wagi zachowania bezczynności.
const STAGE_W: Record<Stage, Record<string, number>> = {
  baby: { yawn: 1.8, lie_down: 1.6, loaf: 1.6, run: 0.4, dance: 0.2, chase_tail: 0.3, dig: 0.3, knock_item: 0.4, hunt_crouch: 0.5, beg_play: 0.6 },
  toddler: { yawn: 1.3, run: 0.7, dance: 0.5, chase_tail: 1.3, hop: 1.3 },
  young: { run: 1.8, hop: 1.6, dance: 1.5, beg_play: 1.8, chase_tail: 1.6, walk: 1.4, lie_down: 0.6, loaf: 0.6, bored: 1.4 },
  adult: {},
  mature: { run: 0.3, hop: 0.35, dance: 0.25, chase_tail: 0.3, beg_play: 0.6, lie_down: 1.6, loaf: 1.8, slow_blink: 1.6, look_around: 1.3, bored: 0.6 },
};
export const stageWeight = (stage: Stage | undefined, id: string) => (stage ? STAGE_W[stage][id] ?? 1 : 1);
/** Wysokość skoków i tempo zależne od etapu: maluch skacze nisko, młody najwyżej, dojrzały ostrożnie. */
export const STAGE_MOTION: Record<Stage, { jump: number; speed: number }> = {
  baby: { jump: 0.55, speed: 0.92 },
  toddler: { jump: 0.8, speed: 0.96 },
  young: { jump: 1.15, speed: 0.9 },
  adult: { jump: 1, speed: 1 },
  mature: { jump: 0.7, speed: 1.25 },
};
