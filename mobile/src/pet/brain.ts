// Maszyna stanów zachowania: sama wybiera naturalne zachowania (potrzeby, charakter, pokój),
// unika powtórek, a dotyk/przedmioty przejmują sterowanie na czas interakcji. Warstwy stałe:
// oddech, mruganie i śledzenie palca. Liczone lokalnie — do serwera trafiają tylko wyniki czynności.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';

import { BEHAVIORS, BY_ID, STAGE_MOTION, stageWeight, type Behavior, type Ctx, type Interaction, type Room } from './behaviors';
import { BASE_POSE, type Pose, type Species, type Stage } from './types';

const INTERACTION_TO_BEHAVIOR: Partial<Record<Interaction, string>> = {
  pet_head: 'petted_head', pet_back: 'petted_back', pet_belly: 'petted_belly', chin: 'chin', tickle: 'tickle',
  lifted: 'lifted', food_near: 'food_near', brush: 'petted_back', soap: 'petted_back', shower: 'petted_back', towel: 'petted_head',
};

export class PetBrain {
  ctx: Ctx;
  cur: Behavior = BY_ID.sit_still;
  started = 0;
  dur = 2;
  history: string[] = [];
  queued: string[] = [];
  nextBlink = 2;
  blinkAt = -1;
  lastMove = { t: -9, dir: 1, fast: false }; // krótkie przytrzymanie chodu przy zatrzymaniu (bez migania widoków)
  sleeping = false;
  private rnd: () => number;

  constructor(species: Species, personality: string, room: Room, seed = Date.now(), stage: Stage = 'adult') {
    this.ctx = { species, personality, mood: 'calm', room, time: 0, focus: null, interaction: 'none', wet: 0, reduce: false, stage };
    let s = seed % 2147483647 || 1;
    this.rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  }

  setSleeping(v: boolean) {
    this.sleeping = v;
  }

  set(p: Partial<Ctx>) {
    Object.assign(this.ctx, p);
  }

  /** Wymuszenie zachowania (np. „daj łapę”, reakcja na smak, przyjście partnera). */
  play(id: string) {
    if (!BY_ID[id]) return;
    const b = BY_ID[id];
    if (b.species && b.species !== this.ctx.species) return;
    this.queued.push(id);
  }

  private start(b: Behavior, t: number) {
    this.cur = b;
    this.started = t;
    this.dur = (b.dur[0] + (b.dur[1] - b.dur[0]) * this.rnd()) * (b.idle ? STAGE_MOTION[this.ctx.stage ?? 'adult'].speed : 1);
    this.history = [b.id, ...this.history].slice(0, 4);
  }

  private pickIdle(): Behavior {
    const c = this.ctx;
    const st = c.stage ?? 'adult';
    const pool = BEHAVIORS.filter((b) => b.idle && (!b.species || b.species === c.species) && (!b.stages || b.stages.includes(st)) && !this.history.slice(0, 2).includes(b.id));
    const w = pool.map((b) => Math.max(0, (b.weight ? b.weight(c) : 1) * stageWeight(st, b.id)));
    let r = this.rnd() * w.reduce((a, x) => a + x, 0);
    for (let i = 0; i < pool.length; i++) {
      r -= w[i];
      if (r <= 0) return pool[i];
    }
    return BY_ID.sit_still;
  }

  tick(t: number): Pose {
    const c = this.ctx;
    c.time = t;
    const p: Pose = { ...BASE_POSE };
    // interakcja ma pierwszeństwo, ale wymuszone (kolejka) reakcje mogą ją przerwać
    if (this.queued.length) {
      this.start(BY_ID[this.queued.shift()!], t);
    } else if (this.sleeping && !['wake', 'sleep', 'sleep_side'].includes(this.cur.id)) {
      this.start(BY_ID[c.species === 'cat' ? 'sleep_side' : 'sleep'], t);
    } else if (c.interaction !== 'none' && !this.sleeping) {
      const id = INTERACTION_TO_BEHAVIOR[c.interaction];
      if (id && this.cur.id !== id && !['eat', 'love_food', 'dislike_food', 'refuse_full', 'tickle'].includes(this.cur.id)) this.start(BY_ID[id], t);
    }
    let k = (t - this.started) / this.dur;
    if (k >= 1) {
      if (this.sleeping) this.start(this.cur, t);
      else if (c.interaction !== 'none' && INTERACTION_TO_BEHAVIOR[c.interaction]) this.start(BY_ID[INTERACTION_TO_BEHAVIOR[c.interaction]!], t);
      else this.start(c.reduce ? BY_ID.sit_still : this.pickIdle(), t);
      k = 0;
    }
    if (this.cur.posture) p.posture = this.cur.posture;
    if (c.species === 'cat' && this.cur.id === 'lie_down') p.posture = 'lie';
    // warstwy stałe
    p.breath = (Math.sin(t * Math.PI * 2 * (this.sleeping ? 0.22 : 0.42)) + 1) / 2;
    if (c.mood === 'happy') p.smile = 0.7;
    if (c.mood === 'tired') p.lid = 0.3;
    if (c.mood === 'hungry' || c.mood === 'lonely') p.brow = -0.3;
    if (c.focus && c.interaction === 'none') {
      p.gazeX = Math.max(-1, Math.min(1, c.focus.x * 1.3));
      p.gazeY = Math.max(-1, Math.min(1, c.focus.y * 1.3));
      p.headRot = c.focus.x * 8;
    }
    this.cur.apply(p, Math.min(1, k), t, c);
    if (p.y < 0) p.y *= STAGE_MOTION[c.stage ?? 'adult'].jump; // maluch skacze nisko, młody najwyżej
    if (c.stage === 'baby' && p.posture === 'stand' && !this.sleeping) p.tilt += Math.sin(t * 5.3) * 1.6; // chwiejne łapki
    if (c.wet > 0) p.wet = Math.max(p.wet, c.wet);
    // w wannie siedzi (plamy brudu są w układzie pozy siedzącej); wyjątek: otrząsanie
    if (c.room === 'bath' && this.cur.id !== 'shake_off') p.posture = 'sit';
    // w łóżku leży (śpiący ma własne pozy snu)
    if (c.bed && !this.sleeping && !['yawn', 'wake'].includes(this.cur.id)) p.posture = 'lie';
    // ruch po pokoju: chód/bieg nakładany na każde zachowanie (front, przechył w stronę ruchu)
    let mv = c.move ?? 0;
    if (Math.abs(mv) > 0.05) this.lastMove = { t, dir: mv > 0 ? 1 : -1, fast: Math.abs(mv) > 0.6 };
    else if (t - this.lastMove.t < 0.22) mv = this.lastMove.dir * 0.3;
    if (Math.abs(mv) > 0.05 && !this.sleeping) {
      const fast = Math.abs(mv) > 0.6;
      // chód z profilu (SideRig): faza kroku płynie z czasem, bieg ma szybszy cykl
      p.posture = 'walk';
      p.facing = mv > 0 ? 1 : -1;
      p.run = fast ? 1 : 0;
      p.gait = (t * (fast ? 2.6 : 1.7)) % 1;
      p.y = 0;
      p.tilt = 0;
      p.headRot = 0;
      p.gazeX = p.facing * 0.8;
      p.gazeY = 0;
      p.earL = p.earR = fast ? -10 : 0;
      p.tail = Math.sin(t * Math.PI * 2 * (c.species === 'dog' ? 3 : 1.2)) * (c.species === 'dog' ? 22 : 8);
      if (fast && c.species === 'dog') p.tongue = Math.max(p.tongue, 0.6);
    }
    // mruganie (nie podczas snu i zamkniętych oczu)
    if (!this.sleeping && p.lid < 0.6 && p.lidHappy < 0.5) {
      if (t > this.nextBlink) {
        this.blinkAt = t;
        this.nextBlink = t + 2 + this.rnd() * 3.5 + (this.rnd() < 0.2 ? -1.6 : 0); // czasem podwójne
      }
      const bk = (t - this.blinkAt) / 0.16;
      if (bk >= 0 && bk <= 1) p.lid = Math.max(p.lid, Math.sin(bk * Math.PI));
    }
    if (c.reduce) {
      p.y = Math.max(-4, p.y);
      p.tilt *= 0.3;
    }
    return p;
  }
}

/** Pętla animacji: ok. 30 kl./s (wystarczy przy rysunku wektorowym), pauza w tle i przy ograniczeniu ruchu wolniej. */
export function usePetPose(brain: PetBrain | null, fps = 30): Pose {
  const [pose, setPose] = useState<Pose>(BASE_POSE);
  const t0 = useRef(0);
  useEffect(() => {
    if (!brain) return;
    let raf = 0;
    let last = 0;
    let active = AppState.currentState === 'active';
    void AccessibilityInfo.isReduceMotionEnabled().then((r) => brain.set({ reduce: r }));
    const sub = AppState.addEventListener('change', (s) => {
      active = s === 'active';
      if (active) raf = requestAnimationFrame(loop);
    });
    t0.current = performance.now();
    const loop = (now: number) => {
      if (!active) return;
      const step = 1000 / (brain.ctx.reduce ? 12 : fps);
      if (now - last >= step) {
        last = now;
        setPose(brain.tick((now - t0.current) / 1000));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      sub.remove();
    };
  }, [brain, fps]);
  return pose;
}
