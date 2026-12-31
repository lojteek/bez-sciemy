// Pokój zabaw: nauka sztuczek gestem. Wybierasz sztuczkę, rysujesz palcem jej gest nad zwierzakiem,
// zwierzak próbuje (szansa rośnie z opanowaniem i zależy od charakteru), a po udanej próbie podajesz
// smakołyk do pyszczka — dopiero to liczy się jako nagroda. Opanowanie (0–100%) jest wspólne dla pary.
import * as Haptics from 'expo-haptics';
import { sfx } from '../sfx';
import { useEffect, useRef, useState, memo } from 'react';
import { Animated, PanResponder, Platform, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Polyline, Rect } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { t, type Key } from '@/i18n';
import { Txt, toast } from '@/ui/kit';
import { C } from '@/ui/theme';

import { trickTreat, trickTry, type PetGame } from '../api';
import type { PetBrain } from '../brain';
import { headBox } from '../geometry';
import { INK } from '../palette';
import { stageName } from '../Growth';
import { PetStage } from '../PetStage';
import { stageOf, type Pose, type Species } from '../types';
import { Floor, SW, Window } from './common';
import { DecorLayer } from './DecorLayer';
import { FloorSkin, Wallpaper } from './DecorArt';
import { FoodArt } from '../FoodArt';

const ND = Platform.OS !== 'web';
export type Gesture = 'down' | 'up' | 'left' | 'right' | 'circle' | 'hold' | 'tap2' | 'zigzag';
export const TRICK_GESTURE: Record<Species, Record<string, Gesture>> = {
  dog: { sit: 'down', down: 'hold', paw: 'tap2', spin: 'circle', fetch: 'right', stay: 'left', jump: 'up', high_five: 'zigzag' },
  cat: { sit: 'down', spin: 'circle', jump: 'up', high_five: 'tap2', perch: 'right', tunnel: 'left', target: 'hold', stand: 'zigzag' },
};
export const TRICK_ANIM: Record<string, string> = {
  sit: 'trick_sit', down: 'trick_down', paw: 'give_paw', spin: 'trick_spin', fetch: 'bring_toy', stay: 'trick_stay', jump: 'trick_jump',
  high_five: 'trick_high_five', perch: 'trick_perch', tunnel: 'trick_tunnel', target: 'trick_target', stand: 'trick_stand',
};

type Pt = { x: number; y: number; t: number };
/** Rozpoznawanie gestu z toru palca (piksele ekranu, czas w ms). */
export function recognize(pts: Pt[], taps: number): Gesture | null {
  if (taps >= 2) return 'tap2';
  if (pts.length < 2) return null;
  const a = pts[0];
  const b = pts[pts.length - 1];
  let len = 0;
  let turns = 0;
  let lastSx = 0;
  let minX = a.x, maxX = a.x, minY = a.y, maxY = a.y;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x;
    len += Math.hypot(dx, pts[i].y - pts[i - 1].y);
    minX = Math.min(minX, pts[i].x); maxX = Math.max(maxX, pts[i].x);
    minY = Math.min(minY, pts[i].y); maxY = Math.max(maxY, pts[i].y);
    if (Math.abs(dx) > 3) {
      const sx = Math.sign(dx);
      if (lastSx && sx !== lastSx) turns++;
      lastSx = sx;
    }
  }
  const bw = maxX - minX;
  const bh = maxY - minY;
  const dur = b.t - a.t;
  if (len < 14) return dur > 650 ? 'hold' : null;
  if (bw > 50 && bh > 50 && Math.hypot(b.x - a.x, b.y - a.y) < Math.max(bw, bh) * 0.6 && len > 2.2 * Math.max(bw, bh)) return 'circle';
  if (turns >= 3 && bw > 50) return 'zigzag';
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 44) return null;
  if (Math.abs(dy) > Math.abs(dx)) return dy > 0 ? 'down' : 'up';
  return dx > 0 ? 'right' : 'left';
}

export function Play({ g, brain, pose, w, h, night, onPetted, onTapPet }: {
  g: PetGame; brain: PetBrain; pose: Pose; w: number; h: number; night: boolean; onPetted: (z: string) => void; onTapPet: () => void;
}) {
  const sp = g.species!;
  const list = Object.entries(g.trick_list ?? {}).sort((a, b) => a[1] - b[1]);
  const [sel, setSel] = useState<string | null>(null);
  const [phase, setPhase] = useState<'gesture' | 'trying' | 'treat'>('gesture');
  const [trail, setTrail] = useState<Pt[]>([]);
  const [treatPos] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const LIST_H = 86;
  const sceneH = h - LIST_H;
  const floorY = sceneH * 0.64;
  const size = Math.min(w * 0.7, sceneH * 0.78);
  const petLeft = (w - size) / 2;
  const petTop = sceneH * 0.98 - size * 0.95;
  const mouthRig = headBox(sp, g.stage).mouth;
  const mouth = { x: petLeft + (mouthRig.x / 300) * size, y: petTop + (mouthRig.y / 300) * size };
  const treatHome = { x: w - 76, y: sceneH - 80 };
  const gest = sel ? TRICK_GESTURE[sp][sel] : null;

  // rysowanie gestu: warstwa nad zwierzakiem
  const live = useRef({ sel, phase, gest });
  useEffect(() => {
    live.current = { sel, phase, gest };
  });
  const attempt = async (trick: string) => {
    setPhase('trying');
    brain.play(TRICK_ANIM[trick] ?? 'hop');
    try {
      const r = await trickTry(trick);
      if (r.trick.ok) {
        if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        sfx('happy');
        treatPos.setValue(treatHome);
        setTimeout(() => setPhase('treat'), 900);
      } else {
        setTimeout(() => brain.play('trick_fail'), 700);
        toast(t('pg.trick.missed', { name: g.name }));
        setTimeout(() => setPhase('gesture'), 900);
      }
    } catch (e) {
      const c = (e as ApiError).code;
      toast(c === 'pet_asleep' ? t('pg.asleep', { name: g.name }) : c === 'level_required' ? t('pg.shop.level') : (e as ApiError).offline ? t('pg.offline') : t('common.error'));
      setPhase('gesture');
    }
  };

  const st = useRef({ pts: [] as Pt[], taps: 0, lastTap: 0, timer: null as ReturnType<typeof setTimeout> | null });
  const finish = (gst: Gesture | null) => {
    const { sel: s, phase: ph, gest: want } = live.current;
    setTrail([]);
    if (!s || ph !== 'gesture' || !gst) return;
    if (gst !== want) {
      brain.play('trick_fail');
      toast(t('pg.trick.wrong', { g: t(`pg.gesture.${want}` as Key) }));
      return;
    }
    void attempt(s);
  };
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => live.current.phase === 'gesture' && !!live.current.sel,
      onMoveShouldSetPanResponder: () => live.current.phase === 'gesture' && !!live.current.sel,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const s = st.current;
        if (s.timer) clearTimeout(s.timer);
        s.pts = [{ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, t: Date.now() }];
      },
      onPanResponderMove: (e) => {
        const s = st.current;
        s.pts.push({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, t: Date.now() });
        if (s.pts.length % 2 === 0) setTrail([...s.pts]);
      },
      onPanResponderRelease: (e) => {
        const s = st.current;
        s.pts.push({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, t: Date.now() });
        const pts = s.pts;
        let len = 0;
        for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        const dur = pts[pts.length - 1].t - pts[0].t;
        if (len < 14 && dur < 400) {
          // stuknięcie: czekamy chwilę na drugie (podwójne stuknięcie)
          const now = Date.now();
          s.taps = now - s.lastTap < 380 ? s.taps + 1 : 1;
          s.lastTap = now;
          if (s.taps >= 2) {
            s.taps = 0;
            finish('tap2');
            return;
          }
          s.timer = setTimeout(() => {
            s.taps = 0;
            setTrail([]);
          }, 400);
          return;
        }
        s.taps = 0;
        finish(recognize(pts, 0));
      },
    }),
  );

  // smakołyk: przeciągnięcie do pyszczka = nagroda za udaną próbę
  const tr = useRef({ x0: 0, y0: 0 });
  const giveTreat = async () => {
    const s = sel;
    if (!s) return;
    brain.play('eat');
    try {
      const r = await trickTreat(s);
      setTimeout(() => brain.play('trick_proud'), 900);
      const m = r.trick.mastery;
      if (m >= 100 && (r.trick.gain ?? 0) > 0) toast(t('pg.trick.mastered', { name: g.name, trick: t(`pg.trick.${s}` as Key) }));
      else if ((r.trick.gain ?? 0) > 0) toast(t('pg.trick.gain', { n: r.trick.gain ?? 0, m }));
      else toast(t('pg.trick.enough'));
    } catch (e) {
      toast((e as ApiError).code === 'no_success' ? t('pg.trick.too_late') : t('pg.offline'));
    }
    setPhase('gesture');
  };
  const latestTreat = useRef({ giveTreat, mouth, treatHome });
  useEffect(() => {
    latestTreat.current = { giveTreat, mouth, treatHome };
  });
  // eslint-disable-next-line react-hooks/refs
  const [treatPan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const home = latestTreat.current.treatHome;
        tr.current = { x0: home.x, y0: home.y };
        brain.set({ interaction: 'food_near' });
      },
      onPanResponderMove: (_, gs) => treatPos.setValue({ x: tr.current.x0 + gs.dx, y: tr.current.y0 + gs.dy }),
      onPanResponderRelease: (_, gs) => {
        brain.set({ interaction: 'none' });
        const { mouth: m, treatHome: home } = latestTreat.current;
        const x = tr.current.x0 + gs.dx + 28;
        const y = tr.current.y0 + gs.dy + 28;
        if (Math.hypot(x - m.x, y - m.y) < size * 0.22) {
          Animated.timing(treatPos, { toValue: { x: m.x - 28, y: m.y - 20 }, duration: 120, useNativeDriver: ND }).start();
          void latestTreat.current.giveTreat();
        } else {
          Animated.spring(treatPos, { toValue: home, friction: 6, useNativeDriver: ND }).start();
        }
      },
    }),
  );

  return (
    <View style={{ width: w, height: h }}>
      <View style={{ width: w, height: sceneH }}>
        <PlayArt w={w} h={sceneH} floorY={floorY} night={night} wall={g.decor?.play?.wall} floor={g.decor?.play?.floor} />
        <DecorLayer items={g.decor?.play?.items} w={w} h={h} />
        <PetStage brain={brain} pose={pose} species={sp} look={g.look} stage={g.stage} outfit={g.outfit} hygiene={g.needs.hygiene} size={size} left={petLeft} top={petTop} liftable={false} onPetted={onPetted} onTap={onTapPet} disabled={!!sel} />
        {/* warstwa gestu nad zwierzakiem, gdy wybrano sztuczkę */}
        {sel ? (
          <View {...pan.panHandlers} testID="trick-pad" style={{ position: 'absolute', left: 0, top: 0, width: w, height: sceneH }}>
            <Svg width={w} height={sceneH} style={{ position: 'absolute' }} pointerEvents="none">
              {trail.length > 1 ? <Polyline points={trail.map((p) => `${p.x},${p.y}`).join(' ')} stroke={C.tomato} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.75} /> : null}
            </Svg>
          </View>
        ) : null}
        <View pointerEvents="none" style={{ position: 'absolute', left: 10, right: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 16, borderWidth: 2.4, borderColor: INK, backgroundColor: C.white }}>
          {gest && phase === 'gesture' ? <GestureIcon g={gest} /> : null}
          <Txt v="small" style={{ flex: 1 }} testID="trick-hint">
            {!sel ? t('pg.trick.pick') : phase === 'treat' ? t('pg.trick.treat', { name: g.name }) : phase === 'trying' ? t('pg.trick.trying', { name: g.name }) : t('pg.trick.draw', { g: t(`pg.gesture.${gest}` as Key) })}
          </Txt>
        </View>
        {phase === 'treat' ? (
          <Animated.View {...treatPan.panHandlers} testID="trick-treat" style={{ position: 'absolute', width: 56, height: 56, transform: treatPos.getTranslateTransform() }}>
            <FoodArt id={sp === 'dog' ? 'bone_biscuit' : 'cat_treat'} size={56} />
          </Animated.View>
        ) : null}
      </View>
      {/* lista sztuczek z opanowaniem */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: LIST_H, flexGrow: 0, backgroundColor: '#B98A5E', borderTopWidth: 3.4, borderColor: INK }} contentContainerStyle={{ alignItems: 'center', gap: 6, paddingHorizontal: 8 }}>
        {list.map(([id, lvl]) => {
          const m = g.tricks?.[id] ?? 0;
          const locked = lvl > g.pet_level.level;
          const on = sel === id;
          return (
            <Pressable key={id} onPress={() => (locked ? toast(t('pg.trick.locked', { stage: stageName(g, stageOf(lvl)), n: lvl })) : (setSel(on ? null : id), setPhase('gesture')))} testID={`trick-${id}`} accessibilityRole="button" accessibilityState={{ selected: on, disabled: locked }}
              accessibilityLabel={`${t(`pg.trick.${id}` as Key)} ${m}%`}
              style={{ width: 92, height: 68, borderRadius: 16, borderWidth: 3, borderColor: INK, backgroundColor: on ? C.butter : '#FFF7E8', padding: 6, justifyContent: 'space-between', opacity: locked ? 0.5 : 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <GestureIcon g={TRICK_GESTURE[sp][id]} small />
                <Txt v="small" numberOfLines={1} style={{ flex: 1, fontSize: 12 }}>{t(`pg.trick.${id}` as Key)}</Txt>
              </View>
              {locked ? <Txt v="small" style={{ fontSize: 10 }} color={C.muted}>{t('pg.level', { n: lvl })}</Txt> : (
                <View>
                  <View style={{ height: 7, borderRadius: 4, backgroundColor: '#E6DFCF', overflow: 'hidden' }}>
                    <View style={{ width: `${m}%`, height: 7, backgroundColor: m >= 100 ? '#5DAA4E' : C.tomato }} />
                  </View>
                  <Txt v="small" style={{ fontSize: 10, lineHeight: 12 }} testID={`trick-m-${id}`}>{m}%</Txt>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function GestureIcon({ g, small }: { g: Gesture; small?: boolean }) {
  const s = small ? 20 : 34;
  const st = { stroke: INK, strokeWidth: 2.6, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={s} height={s} viewBox="0 0 32 32">
      <Circle cx={16} cy={16} r={15} fill={C.butter} stroke={INK} strokeWidth={2} />
      {g === 'down' ? <Path d="M 16 7 V 24 M 10 18 L 16 24 L 22 18" {...st} /> : null}
      {g === 'up' ? <Path d="M 16 25 V 8 M 10 14 L 16 8 L 22 14" {...st} /> : null}
      {g === 'left' ? <Path d="M 25 16 H 8 M 14 10 L 8 16 L 14 22" {...st} /> : null}
      {g === 'right' ? <Path d="M 7 16 H 24 M 18 10 L 24 16 L 18 22" {...st} /> : null}
      {g === 'circle' ? <Path d="M 22 9 A 8 8 0 1 0 24 16 M 24 10 L 22 9 L 21 12" {...st} /> : null}
      {g === 'zigzag' ? <Path d="M 6 20 L 11 12 L 16 20 L 21 12 L 26 20" {...st} /> : null}
      {g === 'hold' ? <><Circle cx={16} cy={16} r={4} fill={INK} /><Circle cx={16} cy={16} r={9} {...st} strokeDasharray="3 3" /></> : null}
      {g === 'tap2' ? <><Circle cx={12} cy={16} r={3.4} fill={INK} /><Circle cx={21} cy={16} r={3.4} fill={INK} /></> : null}
    </Svg>
  );
}

function PlayArtDraw({ w, h, floorY, night, wall, floor }: { w: number; h: number; floorY: number; night: boolean; wall?: string; floor?: string }) {
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Rect x={0} y={0} width={w} height={floorY} fill={night ? '#DCE8D2' : '#E9F5DF'} />
      {Array.from({ length: Math.ceil(w / 60) + 1 }, (_, i) => <Path key={i} d={`M ${i * 60 - 20} ${floorY} L ${i * 60 + 10} 0`} stroke="#D6EBC8" strokeWidth={14} />)}
      {wall ? <Wallpaper id={wall} w={w} h={floorY} night={night} /> : null}
      <Window x={w * 0.06} y={h * 0.08} w={w * 0.26} h={h * 0.22} night={night} />
      {/* tablica z gwiazdkami za sztuczki */}
      <Rect x={w * 0.62} y={h * 0.1} width={w * 0.32} height={h * 0.22} rx={8} fill="#2F5A3C" stroke={INK} strokeWidth={SW} />
      {/* łapka i trzy gwiazdki kredą */}
      <Ellipse cx={w * 0.7} cy={h * 0.23} rx={w * 0.026} ry={w * 0.022} fill="none" stroke="#FFFFFF" strokeWidth={2.6} />
      {[-1.4, -0.5, 0.5, 1.4].map((k) => <Circle key={k} cx={w * 0.7 + k * w * 0.016} cy={h * 0.23 - w * 0.04 + Math.abs(k) * w * 0.008} r={w * 0.009} fill="none" stroke="#FFFFFF" strokeWidth={2.2} />)}
      {[0, 1, 2].map((i) => {
        const cx = w * 0.79 + i * w * 0.045;
        const cy = h * 0.2;
        const r = w * 0.018;
        const d = Array.from({ length: 10 }, (_, j) => {
          const a2 = -Math.PI / 2 + (j * Math.PI) / 5;
          const rr = j % 2 ? r * 0.45 : r;
          return `${j ? 'L' : 'M'} ${(cx + Math.cos(a2) * rr).toFixed(1)} ${(cy + Math.sin(a2) * rr).toFixed(1)}`;
        }).join(' ') + ' Z';
        return <Path key={i} d={d} fill="none" stroke="#F6D86B" strokeWidth={2.2} strokeLinejoin="round" />;
      })}
      {floor ? <FloorSkin id={floor} w={w} y={floorY} h={h - floorY} /> : <Floor w={w} y={floorY} h={h - floorY} color="#9ED38A" line="#86BF73" />}
      {/* przeszkody treningowe */}
      <Path d={`M ${w * 0.06} ${h * 0.95} v -40 M ${w * 0.2} ${h * 0.95} v -40`} stroke={INK} strokeWidth={4} />
      <Rect x={w * 0.04} y={h * 0.95 - 46} width={w * 0.18} height={9} rx={4} fill="#E0463A" stroke={INK} strokeWidth={2.4} />
      <Ellipse cx={w * 0.86} cy={h * 0.94} rx={w * 0.1} ry={h * 0.03} fill="#F6C945" stroke={INK} strokeWidth={2.4} />
    </Svg>
  );
}

// rysunki zależą tylko od prostych propsów — nie przerysowują się przy każdym kroku fizyki pokoju
const PlayArt = memo(PlayArtDraw);
