// Salon: zabawa z fizyką. Zabawkę wyciąga się z tacki i rzuca (prędkość = prędkość palca); leżącą zabawkę
// można złapać i rzucić znowu. Zwierzak sam goni zabawki:
//  - pies aportuje piłkę, frisbee i pluszaka (łapie frisbee w locie), kot trąca piłkę i kłębek łapą,
//  - laser: zwierzak goni czerwoną kropkę (kot czai się i skacze), piórko: macha łapą, gdy jest blisko,
//  - bańki: zwierzak podskakuje i je łapie, palec też je przebija; balon podbija nosem,
//  - karton: kot do niego wchodzi, pies go obwąchuje.
// Każda ukończona zabawa to jedno wywołanie /pet/care play (serwer liczy energię, radość i nagrody).
import * as Haptics from 'expo-haptics';
import { sfx } from '../sfx';
import { useEffect, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { t, type Key } from '@/i18n';
import { Txt, toast } from '@/ui/kit';

import { buyItem, care, type PetGame, type ShopItem } from '../api';
import { INK } from '../palette';
import { C } from '@/ui/theme';
import type { PetBrain } from '../brain';
import { headBox } from '../geometry';
import { PetStage } from '../PetStage';
import { DecorLayer } from './DecorLayer';
import { flingVelocity, flyStep, makeBody, PROPS, resting, step, type Body, type ToyKind, type World } from '../physics';
import type { Pose } from '../types';
import { ShopToyArt } from './DecorArt';
import { LivingArt, ToyArt, TOYS, type ToyId } from './ToyArt';
import { Surprise } from './Surprise';
import { startLoop } from '../loop';
import { Tray, TraySlot, TRAY_H } from './Tray';
import { petLive, type ThrowMsg } from '../together';

const PROPS_KINDS = Object.keys(PROPS) as ToyKind[];
const hap = (k: 'light' | 'ok' = 'light') => {
  if (Platform.OS === 'web') return;
  if (k === 'ok') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};
const SPEED: Record<string, number> = { energetic: 1.35, lazy: 0.7, curious: 1.1, shy: 0.85, mischief: 1.2, cuddly: 1 };

type PetSim = { x: number; carrying: number | null; swats: number; chase: number; pops: number; lastAct: number; tired: boolean; boxed: boolean; feather: number };

export function Living({ g, brain, pose, w, h, night, onPetted, onTapPet, partner }: {
  g: PetGame; brain: PetBrain; pose: Pose; w: number; h: number; night: boolean; onPetted: (z: string) => void; onTapPet: () => void;
  /** imię drugiej osoby, gdy jest teraz w salonie (rzut piłki na jej telefon) */
  partner?: string | null;
}) {
  const scene = useRef<React.ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const sceneH = h - TRAY_H;
  const floorY = sceneH * 0.62;
  const petFloor = sceneH * 0.92;
  const size = Math.min(w * 0.58, sceneH * 0.5);
  const world: World = { w, floor: petFloor, ceil: 8 };
  const species = g.species!;

  const bodies = useRef<Body[]>([]);
  const sim = useRef<PetSim>({ x: w * 0.5, carrying: null, swats: 0, chase: 0, pops: 0, lastAct: 0, tired: g.needs.energy < 15, boxed: false, feather: 0 });
  const pointer = useRef<{ kind: 'laser' | 'feather'; x: number; y: number } | null>(null);
  const drag = useRef<{ id: number; last: { x: number; y: number; t: number } } | null>(null);
  const lastReward = useRef<Record<string, number>>({});
  const nextId = useRef(1);
  type View_ = { bodies: Body[]; x: number; boxed: boolean; tired: boolean; ptr: { kind: 'laser' | 'feather'; x: number; y: number } | null; time: number };
  const [view, setView] = useState<View_>(() => ({ bodies: [], x: w * 0.5, boxed: false, tired: g.needs.energy < 15, ptr: null, time: 0 }));
  const env = useRef({ species, stage: g.stage, personality: g.personality, size, petFloor, w, asleep: g.asleep, partner: partner ?? null });
  useEffect(() => {
    env.current = { species, stage: g.stage, personality: g.personality, size, petFloor, w, asleep: g.asleep, partner: partner ?? null };
  });
  const itemKey = (b: Body) => `toy:${b.art ?? b.kind}`;
  // dwie osoby złapały tę samą zabawkę w tej samej chwili: serwer przyznał ją tej drugiej — puszczamy swoją
  useEffect(
    () =>
      petLive.onLockDenied((item) => {
        const d = drag.current;
        const b = d ? bodies.current.find((x) => x.id === d.id) : undefined;
        if (!b || itemKey(b) !== item) return;
        drag.current = null;
        petLive.setHold(null);
        bodies.current = bodies.current.filter((x) => x.id !== b.id);
        toast(t('pg.live.held', { name: env.current.partner ?? '' }));
      }),
    [],
  );
  // zabawka od drugiej osoby: ten sam rzut (pozycja i prędkość względem sceny) liczony tutaj;
  // „do Ciebie” = wyleciała górą jej ekranu i spada z góry na tym telefonie
  useEffect(
    () =>
      petLive.onThrow((m: ThrowMsg) => {
        const E = env.current;
        const shop = m.toy.startsWith('toy_') ? g.catalog.find((it) => it.id === m.toy) : undefined;
        const kind = (shop?.kind ?? m.toy) as ToyKind;
        if (!PROPS_KINDS.includes(kind)) return;
        const keep = bodies.current.filter((b) => (b.art ?? b.kind) !== m.toy && b.kind !== 'bubble').slice(-2);
        const b = m.to_partner ? makeBody(nextId.current++, kind, m.x * E.w, 30, m.vx * E.w * 0.6, 260) : makeBody(nextId.current++, kind, m.x * E.w, m.y * sceneH, m.vx * E.w, m.vy * sceneH);
        if (shop) b.art = m.toy;
        bodies.current = [...keep, ...bodies.current.filter((x) => x.kind === 'bubble'), b];
        if (m.to_partner) {
          brain.play(E.species === 'dog' ? 'catch_jump' : 'surprised');
          if (E.partner) toast(t('pg.live.incoming', { name: E.partner }));
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [brain, sceneH],
  );

  const reward = async (toy: string) => {
    const now = Date.now();
    if (now - (lastReward.current[toy] ?? 0) < 8000) return;
    lastReward.current[toy] = now;
    petLive.act('play');
    try {
      await care('play', { toy });
      hap('ok');
      sfx('happy');
    } catch (e) {
      if ((e as ApiError).code === 'pet_tired') {
        sim.current.tired = true;
        brain.play('lie_down');
        toast(t('pg.tired', { name: g.name }));
      } else if ((e as ApiError).code === 'pet_asleep') toast(t('pg.asleep', { name: g.name }));
    }
  };
  const [shopOpen, setShop] = useState(false);
  const [buying, setBuying] = useState<string | null>(null);
  const ownedToys = g.catalog.filter((it) => it.cat === 'toy' && it.owned);
  const shopToys = g.catalog.filter((it) => it.cat === 'toy' && !it.owned);
  const buyToy = async (it: ShopItem) => {
    if (it.premium && !g.premium) return toast(t('pg.shop.premium'));
    if (it.level > g.pet_level.level) return toast(t('pg.shop.level_n', { n: it.level }));
    if (buying !== it.id) return setBuying(it.id); // pierwsze stuknięcie pokazuje cenę, drugie kupuje
    setBuying(null);
    try {
      await buyItem(it.id);
      hap('ok');
      sfx('coin');
      brain.play(species === 'dog' ? 'wag' : 'slow_blink');
      toast(t('pg.toyshop.bought', { item: t(`pet.item.${it.id}` as Key) }));
    } catch (e) {
      toast((e as ApiError).code === 'not_enough_coins' ? t('pg.no_coins') : (e as ApiError).offline ? t('pg.offline') : t('common.error'));
    }
  };
  const rewardRef = useRef(reward);
  useEffect(() => {
    rewardRef.current = reward;
  });

  // pętla fizyki i „rozumu” zabawy
  useEffect(() => {
    const stop = startLoop((now, dt, draw) => {
      const E = env.current;
      const P = sim.current;
      const head = headBox(E.species, E.stage);
      const mouthY = E.petFloor - E.size * 0.95 + (head.mouth.y / 300) * E.size;
      bodies.current = bodies.current
        .map((b) => (b.flying ? flyStep(b, dt) : step(b, dt, world)))
        .filter((b) => !(b.kind === 'bubble' && (b.age > 7 || b.y < 20)));
      // zabawka wyrzucona mocno w górę przy obecności drugiej osoby leci na jej telefon
      for (const b of bodies.current.filter((q) => q.flying && q.y < -q.r * 2)) {
        petLive.throw({ toy: b.art ?? b.kind, x: b.x / E.w, y: 0, vx: b.vx / E.w, vy: 0, to_partner: true });
      }
      bodies.current = bodies.current.filter((q) => !(q.flying && q.y < -q.r * 2));
      let target: number | null = null;
      let focus: { x: number; y: number } | null = null;
      const tired = P.tired || E.asleep;
      const ptr = pointer.current;
      const carried = P.carrying != null ? bodies.current.find((b) => b.id === P.carrying) : undefined;
      if (carried) {
        carried.x = P.x + E.size * 0.04;
        carried.y = mouthY + 8;
        target = E.w * 0.5;
        if (Math.abs(P.x - target) < 16) {
          carried.held = null;
          carried.vx = 40;
          carried.vy = -60;
          P.carrying = null;
          brain.play(E.species === 'dog' ? 'wag' : 'slow_blink');
          void rewardRef.current(carried.kind);
        }
      } else if (ptr && !tired) {
        target = ptr.x;
        focus = { x: (ptr.x - P.x) / (E.size / 2), y: (ptr.y - mouthY) / (E.size / 2) };
        const near = Math.abs(ptr.x - P.x) < E.size * 0.22;
        if (ptr.kind === 'laser') {
          if (!near) P.chase += dt;
          if (near && now - P.lastAct > 1300) {
            P.lastAct = now;
            brain.play(E.species === 'cat' ? 'hunt_crouch' : 'swat');
          }
          if (P.chase > 5) {
            P.chase = 0;
            void rewardRef.current('laser');
          }
        } else if (Math.hypot(ptr.x - P.x, ptr.y - mouthY) < E.size * 0.45 && now - P.lastAct > 700) {
          P.lastAct = now;
          brain.play(E.species === 'dog' && Math.random() < 0.4 ? 'catch_jump' : 'swat');
          hap();
          sfx('squeak');
          P.feather += 1;
          if (P.feather >= 5) {
            P.feather = 0;
            void rewardRef.current('feather');
          }
        }
      } else if (!tired) {
        // najbliższa ciekawa zabawka
        const cand = bodies.current.filter((b) => !b.held).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x))[0];
        if (cand) {
          target = cand.x;
          focus = { x: (cand.x - P.x) / (E.size / 2), y: (cand.y - mouthY) / (E.size / 2) };
          const dx = Math.abs(cand.x - P.x);
          const reach = E.size * 0.16 + cand.r;
          const low = cand.y > E.petFloor - E.size * 0.35;
          if (cand.kind === 'box') {
            if (dx < reach && !P.boxed && now - P.lastAct > 2500) {
              P.lastAct = now;
              P.boxed = E.species === 'cat';
              brain.play(E.species === 'cat' ? 'hide' : 'sniff');
              void rewardRef.current('box');
            }
          } else if (cand.kind === 'bubble') {
            if (Math.hypot(cand.x - P.x, cand.y - mouthY) < E.size * 0.35 && now - P.lastAct > 450) {
              P.lastAct = now;
              brain.play(E.species === 'dog' ? 'catch_jump' : 'swat');
              bodies.current = bodies.current.filter((b) => b.id !== cand.id);
              P.pops += 1;
              hap();
              sfx('tap');
            }
          } else if (cand.kind === 'balloon') {
            if (dx < reach && cand.y > E.petFloor - E.size * 0.7 && now - P.lastAct > 600) {
              P.lastAct = now;
              cand.vy = -380;
              cand.vx += (cand.x > P.x ? 1 : -1) * 120;
              brain.play('catch_jump');
              P.swats += 1;
            }
          } else if (E.species === 'dog' && cand.kind === 'frisbee' && dx < reach * 1.4 && cand.y < E.petFloor - 40 && cand.y > E.petFloor - E.size * 0.9) {
            P.carrying = cand.id;
            cand.held = 'pet';
            brain.play('catch_jump');
            hap('ok');
            sfx('happy');
          } else if (dx < reach && low) {
            if (E.species === 'dog' && cand.kind !== 'yarn' && resting(cand, world)) {
              P.carrying = cand.id;
              cand.held = 'pet';
              brain.play('carry');
            } else if (now - P.lastAct > 650) {
              P.lastAct = now;
              const dir = cand.x >= P.x ? 1 : -1;
              cand.vx = dir * (240 + Math.random() * 160);
              cand.vy = -220 - Math.random() * 120;
              brain.play('swat');
              hap();
              sfx('bounce');
              P.swats += 1;
            }
          }
          if (P.swats >= 3) {
            P.swats = 0;
            void rewardRef.current(cand.kind);
          }
          if (P.pops >= 6) {
            P.pops = 0;
            void rewardRef.current('bubbles');
          }
        }
      }
      // ruch po podłodze
      let move = 0;
      if (target != null && !tired) {
        const dx = target - P.x;
        const sp = 300 * (SPEED[E.personality] ?? 1);
        if (Math.abs(dx) > 14) {
          P.x += Math.sign(dx) * Math.min(Math.abs(dx), sp * dt);
          move = Math.sign(dx) * (Math.abs(dx) > 110 ? 1 : 0.45);
          P.boxed = false;
        }
      }
      P.x = Math.max(E.size * 0.32, Math.min(E.w - E.size * 0.32, P.x));
      brain.set({ move, ...(brain.ctx.interaction === 'none' ? { focus } : {}) });
      if (draw) setView({ bodies: bodies.current.map((b) => ({ ...b })), x: P.x, boxed: P.boxed, tired: P.tired, ptr: pointer.current ? { ...pointer.current } : null, time: now / 1000 });
    });
    return () => {
      stop();
      brain.set({ move: 0, focus: null });
    };
    // świat zależy tylko od rozmiaru sceny
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, sceneH, brain]);

  const toScene = (px: number, py: number) => ({ x: px - origin.current.x, y: py - origin.current.y });
  const startToy = (id: string, px: number, py: number) => {
    if (g.asleep) return toast(t('pg.asleep', { name: g.name }));
    scene.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
      const p = toScene(px, py);
      const toy = id as ToyId;
      if (toy === 'laser' || toy === 'feather') {
        pointer.current = { kind: toy, x: p.x, y: toy === 'laser' ? Math.max(p.y, floorY) : p.y - 40 };
        return;
      }
      if (toy === 'bubbles') {
        pointer.current = null;
        drag.current = { id: -1, last: { x: p.x, y: p.y, t: Date.now() } };
        return;
      }
      const shop = id.startsWith('toy_') ? g.catalog.find((it) => it.id === id) : undefined;
      const kind = (shop?.kind ?? toy) as ToyKind;
      if (petLive.heldBy(`toy:${id}`)) {
        toast(t('pg.live.held', { name: env.current.partner ?? '' }));
        return;
      }
      petLive.lock(`toy:${id}`, true);
      const keep = bodies.current.filter((b) => (b.art ?? b.kind) !== id && b.kind !== 'bubble').slice(-2);
      const b = makeBody(nextId.current++, kind, p.x, p.y - 40);
      if (shop) b.art = id;
      b.held = 'user';
      bodies.current = [...keep, ...bodies.current.filter((x) => x.kind === 'bubble'), b];
      if (sim.current.carrying != null && !bodies.current.some((x) => x.id === sim.current.carrying)) sim.current.carrying = null;
      drag.current = { id: b.id, last: { x: p.x, y: p.y, t: Date.now() } };
    });
  };
  const moveToy = (px: number, py: number) => {
    const p = toScene(px, py);
    if (pointer.current) {
      pointer.current = { ...pointer.current, x: p.x, y: pointer.current.kind === 'laser' ? Math.max(p.y, floorY) : p.y - 40 };
      return;
    }
    const d = drag.current;
    if (!d) return;
    d.last = { x: p.x, y: p.y, t: Date.now() };
    const b = bodies.current.find((x) => x.id === d.id);
    if (b) {
      b.x = p.x;
      b.y = Math.min(p.y - 40, petFloor - b.r);
    }
  };
  const endToy = (px: number, py: number, gs: { vx: number; vy: number }) => {
    if (pointer.current) {
      pointer.current = null;
      return;
    }
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const p = toScene(px, py);
    if (d.id === -1) {
      // dmuchnięcie: kilka baniek z miejsca puszczenia
      const fresh = Array.from({ length: 7 }, (_, i) => {
        const b = makeBody(nextId.current++, 'bubble', p.x + (i - 3) * 10, Math.min(p.y - 50, petFloor - 80));
        b.vx = (Math.random() - 0.5) * 140;
        b.vy = -40 - Math.random() * 80;
        b.r = 9 + Math.random() * 8;
        return b;
      });
      bodies.current = [...bodies.current.filter((b) => b.kind !== 'bubble').slice(-3), ...fresh];
      return;
    }
    const b = bodies.current.find((x) => x.id === d.id);
    if (!b) return;
    const v = flingVelocity(gs.vx, gs.vy);
    b.held = null;
    b.vx = v.vx;
    b.vy = v.vy;
    petLive.lock(itemKey(b), false);
    const E = env.current;
    if (E.partner && b.kind !== 'box' && v.vy < -1300 && Math.abs(v.vy) > Math.abs(v.vx)) {
      b.flying = true; // poleci przez sufit na drugi telefon
      hap('ok');
      sfx('squeak');
    } else if (E.partner) {
      petLive.throw({ toy: b.art ?? b.kind, x: b.x / w, y: b.y / sceneH, vx: v.vx / w, vy: v.vy / sceneH, to_partner: false });
    }
    if (Math.hypot(v.vx, v.vy) > 600) brain.play('surprised');
  };
  // ponowne złapanie zabawki leżącej w pokoju / przebicie bańki palcem
  const grab = (id: number, px: number, py: number) => {
    scene.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
      const b = bodies.current.find((q) => q.id === id);
      if (!b) return;
      if (b.kind === 'bubble') {
        bodies.current = bodies.current.filter((q) => q.id !== id);
        sim.current.pops += 1;
        hap();
        sfx('tap');
        return;
      }
      const by = petLive.heldBy(itemKey(b));
      if (by) {
        toast(t('pg.live.held', { name: env.current.partner ?? '' }));
        return;
      }
      petLive.lock(itemKey(b), true);
      if (sim.current.carrying === id) sim.current.carrying = null;
      b.held = 'user';
      drag.current = { id, last: { x: px - x, y: py - y, t: Date.now() } };
    });
  };

  const P = view;
  const petLeft = P.x - size / 2;
  const petTop = petFloor - size * 0.95;
  const ptr = view.ptr;
  const hint = P.tired ? 'pg.liv.tired' : g.surprise && !g.surprise.opened ? 'pg.sur.hint' : view.bodies.length || ptr ? null : 'pg.liv.hint';
  return (
    <View style={{ width: w, height: h }}>
      <View ref={scene} collapsable={false} style={{ width: w, height: sceneH, overflow: 'hidden' }}>
        <LivingArt w={w} h={sceneH} floorY={floorY} night={night} wall={g.decor?.living?.wall} floor={g.decor?.living?.floor} />
        {/* karton za zwierzakiem (kot wchodzi do środka) */}
        {view.bodies.filter((b) => b.kind === 'box').map((b) => (
          <BodyView key={b.id} b={b} onGrab={grab} onMove={moveToy} onEnd={endToy} />
        ))}
        <DecorLayer items={g.decor?.living?.items} w={w} h={h} />
        <PetStage brain={brain} pose={pose} species={species} look={g.look} stage={g.stage} outfit={g.outfit} hygiene={g.needs.hygiene} size={size} left={petLeft} top={petTop} liftable={false} onPetted={onPetted} onTap={onTapPet} />
        {P.boxed ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: P.x - 46, top: petFloor - 66 }}>
            <ToyArt id="box" size={92} />
          </View>
        ) : null}
        {view.bodies.filter((b) => b.kind !== 'box').map((b) => (
          <BodyView key={b.id} b={b} onGrab={grab} onMove={moveToy} onEnd={endToy} />
        ))}
        {ptr?.kind === 'laser' ? (
          <Svg pointerEvents="none" width={40} height={40} style={{ position: 'absolute', left: ptr.x - 20, top: ptr.y - 20 }}>
            <Circle cx={20} cy={20} r={14} fill="#FF402D" opacity={0.25} />
            <Circle cx={20} cy={20} r={6} fill="#FF402D" />
          </Svg>
        ) : null}
        {ptr?.kind === 'feather' ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: ptr.x - 30, top: ptr.y - 30, transform: [{ rotate: `${Math.sin(view.time * 6) * 14}deg` }] }}>
            <ToyArt id="feather" size={64} />
          </View>
        ) : null}
        {g.surprise ? <Surprise g={g} brain={brain} x={w * 0.8} y={petFloor} /> : null}
        {hint ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 12, right: 12, top: 10, alignItems: 'center' }}>
            <View style={{ backgroundColor: '#FFFFFFE6', borderRadius: 999, borderWidth: 2.6, borderColor: '#141414', paddingHorizontal: 12, paddingVertical: 6 }} testID="living-hint">
              <Txt v="small">{t(hint as Key, { name: g.name })}</Txt>
            </View>
          </View>
        ) : null}
      </View>
      {shopOpen ? (
        <View testID="toyshop" style={{ position: 'absolute', left: 8, right: 8, bottom: TRAY_H + 8, borderRadius: 18, borderWidth: 3, borderColor: INK, backgroundColor: C.cream, padding: 8, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt v="label" style={{ flex: 1 }}>{t('pg.toyshop.title')}</Txt>
            <Pressable onPress={() => setShop(false)} testID="toyshop-close" accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={10}><Txt v="label">✕</Txt></Pressable>
          </View>
          {!shopToys.length ? <Txt v="small" color={C.muted}>{t('pg.toyshop.all')}</Txt> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {shopToys.map((it) => {
              const locked = (it.premium && !g.premium) || it.level > g.pet_level.level;
              return (
                <Pressable key={it.id} onPress={() => void buyToy(it)} testID={`buy-${it.id}`} accessibilityRole="button" accessibilityLabel={`${t(`pet.item.${it.id}` as Key)} ${it.price}`}
                  style={{ width: 84, borderRadius: 14, borderWidth: 2.4, borderColor: INK, backgroundColor: buying === it.id ? C.butter : C.white, alignItems: 'center', padding: 4, opacity: locked ? 0.5 : 1 }}>
                  <ShopToyArt id={it.id} size={44} />
                  <Txt v="small" numberOfLines={1} style={{ fontSize: 10 }}>{t(`pet.item.${it.id}` as Key)}</Txt>
                  <Txt v="small" style={{ fontSize: 11 }} color={buying === it.id ? C.tomato : C.ink}>
                    {it.premium && !g.premium ? 'Premium' : it.level > g.pet_level.level ? t('pg.level', { n: it.level }) : buying === it.id ? t('pg.buy_for', { n: it.price }) : `${it.price}`}
                  </Txt>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
      <Tray color="#FFA597">
        {TOYS.map((id) => (
          <TraySlot key={id} id={id} testID={`toy-${id}`} label={t(`pg.toy.${id}` as Key)} onStart={startToy} onMove={moveToy} onEnd={endToy}>
            <ToyArt id={id} size={46} />
          </TraySlot>
        ))}
        {ownedToys.map((it) => (
          <TraySlot key={it.id} id={it.id} testID={`toy-${it.id}`} label={t(`pet.item.${it.id}` as Key)} onStart={startToy} onMove={moveToy} onEnd={endToy}>
            <ShopToyArt id={it.id} size={46} />
          </TraySlot>
        ))}
        <Pressable onPress={() => setShop((v) => !v)} testID="toy-shop" accessibilityRole="button" accessibilityLabel={t('pg.toyshop.title')}
          style={{ width: 70, height: 74, borderRadius: 16, borderWidth: 3, borderColor: INK, backgroundColor: C.butter, alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="title">+</Txt>
          <Txt v="small" center>{t('pg.toyshop.short')}</Txt>
        </Pressable>
      </Tray>
    </View>
  );
}

function BodyView({ b, onGrab, onMove, onEnd }: { b: Body; onGrab: (id: number, px: number, py: number) => void; onMove: (px: number, py: number) => void; onEnd: (px: number, py: number, gs: { vx: number; vy: number }) => void }) {
  const cb = useRef({ onGrab, onMove, onEnd });
  useEffect(() => {
    cb.current = { onGrab, onMove, onEnd };
  });
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => cb.current.onGrab(b.id, e.nativeEvent.pageX, e.nativeEvent.pageY),
      onPanResponderMove: (e) => cb.current.onMove(e.nativeEvent.pageX, e.nativeEvent.pageY),
      onPanResponderRelease: (e, gs) => cb.current.onEnd(e.nativeEvent.pageX, e.nativeEvent.pageY, gs),
      onPanResponderTerminate: (e, gs) => cb.current.onEnd(e.nativeEvent.pageX, e.nativeEvent.pageY, gs),
    }),
  );
  const d = b.r * 2.4;
  return (
    <>
      {b.trail && b.trail.length > 2 ? (
        <Svg pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }} width={2000} height={2000}>
          <Path d={'M ' + b.trail.map((p) => `${p.x.toFixed(1)} ${(p.y + b.r * 0.6).toFixed(1)}`).join(' L ')} stroke="#9D4EDD" strokeWidth={2.4} fill="none" strokeLinecap="round" />
        </Svg>
      ) : null}
      <View {...pan.panHandlers} testID={`body-${b.kind}`} style={{ position: 'absolute', left: b.x - d / 2, top: b.y - d / 2, width: d, height: d, transform: [{ rotate: `${b.rot % 360}deg` }] }}>
        {b.art ? <ShopToyArt id={b.art} size={d} /> : <ToyArt id={b.kind} size={d} />}
      </View>
    </>
  );
}
