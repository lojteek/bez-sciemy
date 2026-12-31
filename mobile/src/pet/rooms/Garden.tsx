// Ogródek zwierzaka: ten sam wspólny ogródek pary (rośliny, drzewo związku, domek), oglądany z poziomu trawy.
// Zwierzak spaceruje między roślinami i je wącha, goni motyle, pomaga w podlewaniu (konewkę przeciąga się palcem
// na roślinę — woda idzie z tej samej puli co w ogródku), kopie w dzisiejszym miejscu (kopczyk pociera się palcem,
// znalezisko przyznaje serwer raz dziennie), odpoczywa pod drzewem i chowa się w swoim domku.
import * as Haptics from 'expo-haptics';
import { sfx } from '../sfx';
import { router } from 'expo-router';
import { useEffect, useRef, useState, memo } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { useQuery } from '@/api/query';
import { gardenAct, type Garden as GardenT, type PlantT } from '@/features/garden';
import { t, type Key } from '@/i18n';
import { DecoArt as DecoArtDraw, PlantArt as PlantArtDraw, TreeArt as TreeArtDraw } from '@/ui/garden/art';
import { Txt, toast } from '@/ui/kit';
import { C } from '@/ui/theme';

import { care, type PetGame } from '../api';
import type { PetBrain } from '../brain';
import { INK } from '../palette';
import { PetStage } from '../PetStage';
import type { Pose } from '../types';
import { TouchArea } from '../games/kit';
import { startLoop } from '../loop';
import { Tray, TraySlot, TRAY_H } from './Tray';

const ND = Platform.OS !== 'web';
const hap = (k: 'light' | 'ok' = 'light') => {
  if (!ND) return;
  if (k === 'ok') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};
const SPEED: Record<string, number> = { energetic: 1.35, lazy: 0.7, curious: 1.1, shy: 0.85, mischief: 1.2, cuddly: 1 };
const RUB_STEP = 0.14; // tyle kopczyka ubywa za każdą zmianę kierunku palca

type Goal = { kind: 'plant'; id: string; x: number } | { kind: 'fly'; i: number } | { kind: 'tree' | 'house' | 'dig' | 'wander'; x: number };
type Fly = { x: number; y: number; vx: number; vy: number; flee: number; hue: string };
type Sim = { x: number; goal: Goal | null; arrived: boolean; catches: number; inHouse: boolean; rest: boolean; lastAct: number; idleAt: number; rub: number; rubDir: number; rubX: number; digging: boolean };

type Found = { water?: number; coins?: number; seed?: string };

/** Rozmieszczenie roślin na rabacie: posadzone w ogródku pary, od lewej do prawej (maks. 5). */
function bed(plants: PlantT[], w: number, house: boolean) {
  const list = plants.filter((p) => !p.archived && p.x != null).sort((a, b) => a.area - b.area || (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0)).slice(0, 5);
  const x0 = w * 0.34;
  const x1 = w * (house ? 0.72 : 0.92);
  return list.map((p, i) => ({ p, x: list.length === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (list.length - 1) }));
}

export function Garden({ g, brain, pose, w, h, night, onPetted, onTapPet }: {
  g: PetGame; brain: PetBrain; pose: Pose; w: number; h: number; night: boolean; onPetted: (z: string) => void; onTapPet: () => void;
}) {
  const gq = useQuery<GardenT>('/garden');
  const tree = useQuery<{ stage_idx: number }>('/garden/tree');
  const gd = gq.data;
  const species = g.species!;
  const sceneH = h - TRAY_H;
  const groundY = sceneH * 0.56;
  const bedY = sceneH * 0.7; // podstawa doniczek
  const petFloor = sceneH * 0.97;
  const size = Math.min(w * 0.44, sceneH * 0.4);
  const plantS = Math.min(96, w * 0.22);
  const hasHouse = !!gd?.items.some((i) => i.item_id === 'pet_house');
  const spots = gd ? bed(gd.plants, w, hasHouse) : [];
  const houseX = w * 0.86;
  const treeX = w * 0.14;
  const digX = (gd?.pet?.dig_spot ?? 0.5) * w;
  const dug = !!gd?.pet?.found_today;

  const scene = useRef<React.ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const sim = useRef<Sim>({ x: w * 0.5, goal: null, arrived: false, catches: 0, inHouse: false, rest: false, lastAct: 0, idleAt: 0, rub: 0, rubDir: 0, rubX: 0, digging: false });
  const flies = useRef<Fly[]>([
    { x: w * 0.3, y: sceneH * 0.3, vx: 40, vy: 10, flee: 0, hue: C.butter },
    { x: w * 0.7, y: sceneH * 0.22, vx: -30, vy: 14, flee: 0, hue: C.lavender },
  ]);
  const can = useRef<{ x: number; y: number } | null>(null);
  type V = { x: number; flies: Fly[]; can: { x: number; y: number } | null; inHouse: boolean; rub: number; time: number };
  const [view, setView] = useState<V>(() => ({ x: w * 0.5, flies: [], can: null, inHouse: false, rub: 0, time: 0 }));
  const [pour, setPour] = useState<{ x: number; until: number } | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const env = useRef({ size, petFloor, w, sceneH, personality: g.personality, species, asleep: g.asleep, spots, houseX, treeX, digX, dug, hasHouse });
  useEffect(() => {
    env.current = { size, petFloor, w, sceneH, personality: g.personality, species, asleep: g.asleep, spots, houseX, treeX, digX, dug, hasHouse };
  });
  const lastReward = useRef(0);
  const rewardFlies = async () => {
    const now = Date.now();
    if (now - lastReward.current < 8000) return;
    lastReward.current = now;
    try {
      await care('play', { toy: 'butterfly' });
      hap('ok');
      sfx('happy');
    } catch (e) {
      const c = (e as ApiError).code;
      if (c === 'pet_tired') toast(t('pg.tired', { name: g.name }));
      else if (c === 'pet_asleep') toast(t('pg.asleep', { name: g.name }));
    }
  };
  const digDone = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = (await gardenAct('pet-find')) as GardenT & { found?: Found };
      setFound(r.found && Object.keys(r.found).length ? r.found : null);
      brain.play(species === 'dog' ? 'wag' : 'slow_blink');
      hap('ok');
      sfx('surprise');
    } catch (e) {
      toast((e as ApiError).offline ? t('pg.offline') : t('common.error'));
    } finally {
      setBusy(false);
      sim.current.digging = false;
    }
  };
  const fns = useRef({ rewardFlies, digDone });
  useEffect(() => {
    fns.current = { rewardFlies, digDone };
  });

  // pętla: ruch zwierzaka do celu, motyle, cel po dotarciu
  useEffect(() => {
    const stop = startLoop((now, dt, draw) => {
      const E = env.current;
      const P = sim.current;
      const sec = now / 1000;
      // motyle: łagodne fale; spłoszony motyl ucieka w górę
      for (const f of flies.current) {
        f.flee = Math.max(0, f.flee - dt);
        const wob = Math.sin(sec * 2.3 + f.x * 0.02);
        f.vx += (Math.random() - 0.5) * 60 * dt;
        f.vy += wob * 30 * dt - (f.flee > 0 ? 160 * dt : 0);
        f.vx = Math.max(-70, Math.min(70, f.vx));
        f.vy = Math.max(-90, Math.min(50, f.vy));
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.x < 20 || f.x > E.w - 20) f.vx = -f.vx;
        if (f.y < E.sceneH * 0.1) f.vy = Math.abs(f.vy);
        if (f.y > E.sceneH * 0.62) f.vy = -Math.abs(f.vy) - 20;
        f.x = Math.max(16, Math.min(E.w - 16, f.x));
      }
      const tired = E.asleep;
      // spokojny spacer, gdy nikt nic nie robi
      if (!P.goal && !tired && !P.inHouse && !P.rest && !P.digging && now > P.idleAt) {
        const opts = E.spots.length ? E.spots : [{ p: null, x: E.w * (0.3 + Math.random() * 0.5) }];
        const pick = opts[Math.floor(Math.random() * opts.length)];
        P.goal = pick.p ? { kind: 'plant', id: pick.p.id, x: pick.x } : { kind: 'wander', x: pick.x };
        P.arrived = false;
        P.idleAt = now + 9000 + Math.random() * 6000;
      }
      let target: number | null = null;
      let focus: { x: number; y: number } | null = null;
      const G = P.goal;
      if (G) {
        if (G.kind === 'fly') {
          const f = flies.current[G.i];
          target = f.x;
          focus = { x: (f.x - P.x) / (E.size / 2), y: (f.y - (E.petFloor - E.size)) / (E.size / 2) };
          if (Math.abs(f.x - P.x) < E.size * 0.3 && now - P.lastAct > 900) {
            P.lastAct = now;
            brain.play(E.species === 'dog' ? 'catch_jump' : 'swat');
            f.flee = 1.2;
            f.vx = (f.x > P.x ? 1 : -1) * 70;
            P.catches += 1;
            hap();
            sfx('tap');
            if (P.catches >= 3) {
              P.catches = 0;
              P.goal = null;
              void fns.current.rewardFlies();
            }
          }
          if (f.flee <= 0 && now - P.lastAct > 5000) P.goal = null; // znudzony
        } else {
          target = G.x;
        }
      }
      let move = 0;
      if (target != null && !tired && !P.inHouse) {
        const dx = target - P.x;
        const sp = (G?.kind === 'fly' ? 320 : 170) * (SPEED[E.personality] ?? 1);
        if (Math.abs(dx) > 12) {
          P.x += Math.sign(dx) * Math.min(Math.abs(dx), sp * dt);
          move = Math.sign(dx) * (G?.kind === 'fly' || Math.abs(dx) > 160 ? 1 : 0.45);
          P.rest = false;
        } else if (G && G.kind !== 'fly' && !P.arrived) {
          P.arrived = true;
          if (G.kind === 'plant') {
            brain.play('sniff');
            P.goal = null;
          } else if (G.kind === 'tree') {
            P.rest = true;
            brain.play(E.species === 'cat' ? 'loaf' : 'lie_down');
            P.goal = null;
          } else if (G.kind === 'house') {
            P.inHouse = true;
            P.goal = null;
          } else if (G.kind === 'dig') {
            brain.play(E.species === 'dog' ? 'dig' : 'sniff');
          } else P.goal = null;
        }
      }
      P.x = Math.max(E.size * 0.3, Math.min(E.w - E.size * 0.3, P.x));
      brain.set({ move, ...(brain.ctx.interaction === 'none' ? { focus } : {}) });
      if (draw) setView({ x: P.x, flies: flies.current.map((f) => ({ ...f })), can: can.current ? { ...can.current } : null, inHouse: P.inHouse, rub: P.rub, time: sec });
    });
    return () => {
      stop();
      brain.set({ move: 0, focus: null });
    };
  }, [brain]);

  const go = (goal: Goal) => {
    const P = sim.current;
    if (g.asleep) return toast(t('pg.asleep', { name: g.name }));
    if (P.inHouse && goal.kind !== 'house') {
      P.inHouse = false;
      brain.play(species === 'cat' ? 'cat_stretch' : 'shake_off');
    }
    P.goal = goal;
    P.arrived = false;
    P.rest = false;
    P.idleAt = Date.now() + 12000;
  };
  // dotyk sceny: motyl, kopczyk (pocieranie), roślina, drzewo, domek
  const onDown = (x: number, y: number) => {
    const P = sim.current;
    const fi = flies.current.findIndex((f) => Math.hypot(f.x - x, f.y - y) < 40);
    if (fi >= 0) {
      flies.current[fi].flee = 0.6;
      return go({ kind: 'fly', i: fi });
    }
    if (!dug && Math.abs(x - digX) < 56 && Math.abs(y - (sceneH * 0.84)) < 44) {
      P.rubDir = 0;
      P.rubX = x;
      P.digging = true;
      return go({ kind: 'dig', x: digX });
    }
    const s = spots.find((o) => Math.abs(o.x - x) < plantS * 0.45 && y > bedY - plantS * 1.1 && y < bedY + 10);
    if (s) {
      if (!s.p.bloom) toast(t('pg.gd.notyet', { plant: t(`plant.${s.p.species}` as Key) }));
      return go({ kind: 'plant', id: s.p.id, x: s.x });
    }
    if (Math.abs(x - treeX) < w * 0.14 && y < groundY + 30) return go({ kind: 'tree', x: treeX + w * 0.08 });
    if (hasHouse && Math.abs(x - houseX) < w * 0.12 && y > groundY - 40 && y < bedY + 10) {
      if (P.inHouse) {
        P.inHouse = false;
        brain.play(species === 'cat' ? 'cat_stretch' : 'shake_off');
        return;
      }
      return go({ kind: 'house', x: houseX });
    }
  };
  const onMove = (x: number) => {
    const P = sim.current;
    if (!P.digging || dug || busy) return;
    const d = x - P.rubX;
    if (Math.abs(d) < 14) return;
    const dir = Math.sign(d);
    if (P.rubDir && dir !== P.rubDir) {
      P.rub = Math.min(1, P.rub + RUB_STEP);
      hap();
      sfx('dig');
      if (Math.abs(P.x - digX) < 40) brain.play(species === 'dog' ? 'dig' : 'swat');
      if (P.rub >= 1) void fns.current.digDone();
    }
    P.rubDir = dir;
    P.rubX = x;
  };
  const onUp = () => {
    if (!busy) sim.current.digging = false;
  };

  // konewka z tacki: przeciągnięta nad roślinę i puszczona podlewa ją wodą z ogródka
  const measure = () =>
    scene.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
    });
  const canStart = (_id: string, px: number, py: number) => {
    measure();
    can.current = { x: px - origin.current.x, y: py - origin.current.y };
  };
  const canMove = (px: number, py: number) => {
    can.current = { x: px - origin.current.x, y: py - origin.current.y };
  };
  const canEnd = async (px: number, py: number) => {
    const at = { x: px - origin.current.x, y: py - origin.current.y };
    can.current = null;
    const s = spots.find((o) => Math.abs(o.x - at.x) < plantS * 0.55 && at.y > bedY - plantS * 1.6 && at.y < bedY + 20);
    if (!s || !gd) return;
    if (gd.water <= 0) return toast(t('pg.gd.nowater'));
    setPour({ x: s.x, until: performance.now() / 1000 + 1.1 });
    go({ kind: 'plant', id: s.p.id, x: s.x });
    try {
      await gardenAct('water', { plant_id: s.p.id });
      hap('ok');
      sfx('splash');
      brain.play(species === 'dog' ? 'wag' : 'slow_blink');
    } catch (e) {
      const c = (e as ApiError).code;
      toast(c === 'plant_full' ? t('pg.gd.full') : c === 'too_early' ? t('pg.gd.early') : c === 'no_water' ? t('pg.gd.nowater') : (e as ApiError).offline ? t('pg.offline') : t('common.error'));
    }
  };

  const petLeft = view.x - size / 2;
  const petTop = petFloor - size * 0.95;
  const pouring = pour && pour.until > view.time ? pour : null;
  const hint = !gd ? null : !spots.length ? 'pg.gd.empty' : !dug ? 'pg.gd.hintDig' : 'pg.gd.hint';
  return (
    <View style={{ width: w, height: h }}>
      <View ref={scene} collapsable={false} onLayout={measure} style={{ width: w, height: sceneH, overflow: 'hidden' }}>
        <TouchArea onDown={onDown} onMove={onMove} onUp={onUp} style={{ width: w, height: sceneH }} testID="garden-scene">
          <Svg width={w} height={sceneH} style={{ position: 'absolute' }}>
            <GardenBackdrop w={w} h={sceneH} groundY={groundY} night={night} />
            <TreeArt stage={tree.data?.stage_idx ?? 1} cx={treeX} by={groundY + 26} s={sceneH * 0.5} />
            {hasHouse ? <DecoArt id="pet_house" cx={houseX} by={bedY + 6} tile={w * 0.15} /> : null}
            {spots.map((o) => (
              <G key={o.p.id}>
                <PlantArt species={o.p.species} stage={o.p.stage} pot={o.p.pot} cx={o.x} by={bedY} s={plantS} thirsty={o.p.needs_water && o.p.stage < 4} />
              </G>
            ))}
            {/* dzisiejsze miejsce kopania: kopczyk albo już rozkopany dołek */}
            {dug ? (
              <Ellipse cx={digX} cy={sceneH * 0.86} rx={26} ry={8} fill="#7A5A3A" stroke={INK} strokeWidth={2} />
            ) : (
              <G>
                <Path d={`M ${digX - 34 + view.rub * 14} ${sceneH * 0.87} Q ${digX} ${sceneH * 0.87 - 30 * (1 - view.rub * 0.8)} ${digX + 34 - view.rub * 14} ${sceneH * 0.87} Z`} fill="#9C7149" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
                {[-12, 4, 16].map((d, i) => <Circle key={i} cx={digX + d} cy={sceneH * 0.86 - 8 - (i % 2) * 6} r={2.4} fill="#6B4B2E" />)}
                <Path d={`M ${digX + 22} ${sceneH * 0.79} l 4 -8 l 4 8 l -8 -4 h 8 Z`} fill={C.butter} stroke={INK} strokeWidth={1.4} opacity={0.6 + 0.4 * Math.sin(view.time * 3)} />
              </G>
            )}
            {pouring ? (
              <G>
                {[0, 1, 2, 3].map((i) => (
                  <Ellipse key={i} cx={pouring.x - 10 + i * 7} cy={bedY - plantS * 0.9 + ((view.time * 220 + i * 18) % (plantS * 0.6))} rx={2.4} ry={4} fill="#7CC4EF" stroke={INK} strokeWidth={1} />
                ))}
              </G>
            ) : null}
          </Svg>
          {view.inHouse ? null : (
            <PetStage brain={brain} pose={pose} species={species} look={g.look} stage={g.stage} outfit={g.outfit} hygiene={g.needs.hygiene} size={size} left={petLeft} top={petTop} liftable={false} onPetted={onPetted} onTap={onTapPet} />
          )}
          {view.inHouse ? (
            <Svg pointerEvents="none" width={40} height={20} style={{ position: 'absolute', left: houseX - 20, top: bedY - w * 0.15 * 0.55 }} testID="garden-in-house">
              <Circle cx={12} cy={10} r={4.5} fill="#FFFFFF" />
              <Circle cx={28} cy={10} r={4.5} fill="#FFFFFF" />
              <Circle cx={12 + Math.sin(view.time) * 1.5} cy={10} r={2.2} fill={INK} />
              <Circle cx={28 + Math.sin(view.time) * 1.5} cy={10} r={2.2} fill={INK} />
            </Svg>
          ) : null}
          {view.flies.map((f, i) => (
            <Svg key={i} pointerEvents="none" width={36} height={30} style={{ position: 'absolute', left: f.x - 18, top: f.y - 15 }} testID={`butterfly-${i}`}>
              {night ? (
                <Circle cx={18} cy={15} r={5} fill="#FFF3A6" opacity={0.6 + 0.4 * Math.sin(view.time * 5 + i)} />
              ) : (
                <G>
                  <Ellipse cx={11} cy={12} rx={8 * (0.55 + 0.45 * Math.abs(Math.sin(view.time * 9 + i)))} ry={8} fill={f.hue} stroke={INK} strokeWidth={1.8} />
                  <Ellipse cx={25} cy={12} rx={8 * (0.55 + 0.45 * Math.abs(Math.sin(view.time * 9 + i)))} ry={8} fill={f.hue} stroke={INK} strokeWidth={1.8} />
                  <Rect x={16.5} y={6} width={3} height={18} rx={1.5} fill={INK} />
                </G>
              )}
            </Svg>
          ))}
          {view.can ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: view.can.x - 30, top: view.can.y - 46, transform: [{ rotate: '-24deg' }] }}>
              <CanArt size={60} />
            </View>
          ) : null}
        </TouchArea>
        {hint ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 12, right: 12, top: 10, alignItems: 'center' }}>
            <View style={{ backgroundColor: '#FFFFFFE6', borderRadius: 999, borderWidth: 2.6, borderColor: INK, paddingHorizontal: 12, paddingVertical: 6 }} testID="garden-hint">
              <Txt v="small" center>{t(hint as Key, { name: g.name })}</Txt>
            </View>
          </View>
        ) : null}
        {found ? (
          <Pressable onPress={() => setFound(null)} testID="garden-found" accessibilityRole="button" style={{ position: 'absolute', left: 24, right: 24, top: sceneH * 0.26, alignItems: 'center' }}>
            <View style={{ backgroundColor: C.white, borderRadius: 22, borderWidth: 3, borderColor: INK, padding: 14, alignItems: 'center', gap: 4 }}>
              <Txt v="title">{t('pg.gd.found', { name: g.name })}</Txt>
              <Txt v="body">
                {found.water ? t('pg.gd.foundWater', { n: found.water }) : found.coins ? t('pg.gd.foundCoins', { n: found.coins }) : found.seed ? t('pg.gd.foundSeed', { plant: t(`plant.${found.seed}` as Key) }) : ''}
              </Txt>
              <Txt v="small" color={C.muted}>{t('pg.gd.tomorrow')}</Txt>
            </View>
          </Pressable>
        ) : null}
      </View>
      <Tray scroll={false} color="#8FBF6C">
        <TraySlot id="can" testID="garden-can" label={t('pg.gd.can')} badge={gd?.water ?? null} dim={!gd || gd.water <= 0} onStart={canStart} onMove={canMove} onEnd={(x, y) => void canEnd(x, y)}>
          <CanArt size={52} />
        </TraySlot>
        <Pressable onPress={() => router.push('/us/garden')} testID="garden-open" accessibilityRole="button" style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, borderWidth: 2.6, borderColor: INK, backgroundColor: C.white }}>
          <Txt v="label">{t('pg.gd.open')}</Txt>
        </Pressable>
      </Tray>
    </View>
  );
}

function CanArtDraw({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 60 60">
      <Path d="M 14 24 H 40 V 48 a 4 4 0 0 1 -4 4 H 18 a 4 4 0 0 1 -4 -4 Z" fill="#7CC4EF" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M 40 30 L 54 18 L 57 22 L 42 40" fill="#7CC4EF" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M 20 24 Q 27 10 34 24" fill="none" stroke={INK} strokeWidth={3} />
      <Rect x={18} y={33} width={18} height={5} rx={2.5} fill="#FFFFFF" />
    </Svg>
  );
}

// rysunki zależą tylko od prostych propsów — nie przerysowują się przy każdym kroku fizyki pokoju
const CanArt = memo(CanArtDraw);

/** Niebo, wzgórza, płotek i ścieżka — zależą tylko od rozmiaru i pory dnia. */
function GardenBackdropDraw({ w, h, groundY, night }: { w: number; h: number; groundY: number; night: boolean }) {
  return (
    <G>
      <Rect x={0} y={0} width={w} height={h} fill={night ? '#2B3566' : '#CDEBF8'} />
      {night ? (
        <G>
          <Circle cx={w * 0.8} cy={h * 0.12} r={16} fill="#FCE699" stroke={INK} strokeWidth={2.4} />
          {[[0.2, 0.1], [0.4, 0.18], [0.62, 0.08], [0.9, 0.24]].map(([a, b], i) => <Circle key={i} cx={w * a} cy={h * b} r={2} fill="#FFFFFF" />)}
        </G>
      ) : (
        <G>
          <Circle cx={w * 0.82} cy={h * 0.12} r={18} fill="#FCE699" stroke={INK} strokeWidth={2.4} />
          <Path d={`M ${w * 0.32} ${h * 0.14} q 14 -16 30 -4 q 12 -10 24 4 Z`} fill="#FFFFFF" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
        </G>
      )}
      {/* wzgórza, płotek i trawa */}
      <Path d={`M 0 ${groundY} Q ${w * 0.25} ${groundY - h * 0.12} ${w * 0.5} ${groundY - 6} T ${w} ${groundY - 10} V ${h} H 0 Z`} fill={night ? '#3F6B48' : '#A8D88B'} stroke={INK} strokeWidth={2.6} />
      {Array.from({ length: Math.ceil(w / 34) + 1 }, (_, i) => (
        <Rect key={i} x={i * 34 + 6} y={groundY - 30} width={12} height={36} rx={3} fill="#FFFFFF" stroke={INK} strokeWidth={2} />
      ))}
      <Rect x={0} y={groundY - 20} width={w} height={8} fill="#FFFFFF" stroke={INK} strokeWidth={2} />
      <Rect x={0} y={groundY + 4} width={w} height={h - groundY} fill={night ? '#4C7D52' : '#9BD07D'} />
      {/* ścieżka, po której chodzi zwierzak */}
      <Path d={`M 0 ${h * 0.8} Q ${w * 0.5} ${h * 0.76} ${w} ${h * 0.8} V ${h} H 0 Z`} fill={night ? '#8C7A5E' : '#E8D2A6'} stroke={INK} strokeWidth={2.4} />
    </G>
  );
}
const GardenBackdrop = memo(GardenBackdropDraw);
const TreeArt = memo(TreeArtDraw);
const DecoArt = memo(DecoArtDraw);
const PlantArt = memo(PlantArtDraw);
