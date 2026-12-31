// Łazienka. Kąpiel wykonuje się palcem, przybory bierze się z tacki:
//  1) mydło — pocieranie zamienia brud w pianę dokładnie tam, gdzie przesuwa się palec,
//  2) prysznic — strumień spłukuje pianę (plama jest czysta dopiero po namydleniu i spłukaniu),
//  3) ręcznik — wyciera mokrą sierść, potem zwierzak się otrząsa,
//  4) szczotka — czesanie suchej sierści (osobna czynność, bliskość).
// Pokrycie = odsetek plam naprawdę umytych; serwer przyjmuje kąpiel od 85% pokrycia i 12 s.
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { t, type Key } from '@/i18n';
import { Txt, toast } from '@/ui/kit';
import { C } from '@/ui/theme';

import { care, type PetGame } from '../api';
import type { PetBrain } from '../brain';
import { CAT_DIRT } from '../CatRig';
import { DOG_DIRT } from '../DogRig';
import { dirtFromHygiene, spotToView } from '../geometry';
import { petLive } from '../together';
import { INK } from '../palette';
import { PetStage } from '../PetStage';
import { DecorLayer } from './DecorLayer';
import type { Pose } from '../types';
import { BATH, BATH_TOOLS, BathArt, ToolArt, TubFront, type BathTool } from './BathArt';
import { Tray, TraySlot, TRAY_H } from './Tray';

const MIN_COVER = 0.85;
const MIN_MS = 12000;
const hap = () => {
  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
};

type Spot = { x: number; y: number; r: number; hidden: boolean };
type Wash = { dirt: number[]; foam: number[]; wet: number[]; soaped: boolean[]; clean: boolean[]; targets: number[] };

export function Bath({ g, brain, pose, w, h, night, onPetted, onTapPet }: {
  g: PetGame; brain: PetBrain; pose: Pose; w: number; h: number; night: boolean; onPetted: (z: string) => void; onTapPet: () => void;
}) {
  const scene = useRef<React.ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const sceneH = h - TRAY_H;
  const size = Math.min(w * 0.9, sceneH * 0.8);
  const rimY = sceneH * BATH.tubTop;
  const petLeft = (w - size) / 2;
  const petTop = rimY + size * 0.04 - size * 0.95;
  const SPOTS = g.species === 'cat' ? CAT_DIRT : DOG_DIRT;
  const spots: Spot[] = SPOTS.map(([x, y, r]) => {
    const v = spotToView(g.stage, x, y);
    const sy = petTop + (v.y / 300) * size;
    return { x: petLeft + (v.x / 300) * size, y: sy, r: Math.max(12, (r * size) / 300) * 1.4, hidden: sy > rimY - 4 };
  });

  const [wash, setWash] = useState<Wash>(() => {
    const dirt = dirtFromHygiene(g.needs.hygiene);
    const visible = spots.map((s, i) => (s.hidden ? -1 : i)).filter((i) => i >= 0);
    const dirty = visible.filter((i) => dirt[i] > 0);
    return { dirt, foam: dirt.map(() => 0), wet: dirt.map(() => 0), soaped: dirt.map(() => false), clean: dirt.map(() => false), targets: dirty.length >= 3 ? dirty : visible };
  });
  const [tool, setTool] = useState<{ id: BathTool; x: number; y: number } | null>(null);
  const [tick, setTick] = useState(0);
  const st = useRef({ startedAt: 0, sent: false, brushed: 0, brushSent: false, lastHap: 0 });
  const [done, setDone] = useState(false);

  const cover = wash.targets.filter((i) => wash.clean[i]).length / Math.max(1, wash.targets.length);
  const wetAvg = wash.targets.reduce((a, i) => a + wash.wet[i], 0) / Math.max(1, wash.targets.length);
  const foamAvg = wash.targets.reduce((a, i) => a + wash.foam[i], 0) / Math.max(1, wash.targets.length);
  const soapedPart = wash.targets.filter((i) => wash.soaped[i]).length / Math.max(1, wash.targets.length);

  useEffect(() => {
    brain.set({ wet: Math.min(1, wetAvg * 1.2) });
  }, [brain, wetAvg]);
  // animacja kropli prysznica i piany tylko wtedy, gdy przybór jest w ręce
  useEffect(() => {
    if (!tool) return;
    let raf = 0;
    const loop = () => {
      setTick((x) => x + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [tool]);

  // zakończenie kąpieli: czysto i sucho → serwer (z odczekaniem do minimalnego czasu)
  useEffect(() => {
    if (st.current.sent || cover < MIN_COVER || wetAvg > 0.15 || !st.current.startedAt) return;
    const wait = Math.max(0, MIN_MS - (Date.now() - st.current.startedAt));
    const timer = setTimeout(async () => {
      if (st.current.sent) return;
      st.current.sent = true;
      try {
        await care('bath', { coverage: Math.round(cover * 100) / 100, ms: Date.now() - st.current.startedAt });
        setDone(true);
        brain.play(g.species === 'dog' ? 'hop' : 'slow_blink');
        toast(t('pg.bath_done', { name: g.name }));
      } catch (e) {
        st.current.sent = false;
        const code = (e as ApiError).code;
        toast(code === 'pet_asleep' ? t('pg.asleep', { name: g.name }) : code === 'bath_incomplete' ? t('pg.bath_more') : t('pg.offline'));
      }
    }, wait);
    return () => clearTimeout(timer);
  }, [cover, wetAvg, brain, g.species, g.name]);

  const toScene = (px: number, py: number) => ({ x: px - origin.current.x, y: py - origin.current.y });
  const start = (id: string, px: number, py: number) => {
    if (g.asleep) return toast(t('pg.asleep', { name: g.name }));
    scene.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
      const p = toScene(px, py);
      setTool({ id: id as BathTool, x: p.x, y: p.y - 40 });
    });
  };
  const apply = (id: BathTool, x: number, y: number) => {
    const R = id === 'shower' ? 46 : id === 'brush' ? 34 : 30;
    // strumień prysznica pada poniżej słuchawki
    const cy = id === 'shower' ? y + 50 : y;
    const hit = spots.map((s, i) => (!s.hidden && Math.hypot(s.x - x, s.y - cy) < R + s.r ? i : -1)).filter((i) => i >= 0);
    const onPet = x > petLeft + size * 0.15 && x < petLeft + size * 0.85 && cy > petTop + size * 0.2 && cy < rimY;
    if (onPet) petLive.act(id === 'brush' ? 'brush' : 'bath'); // druga osoba myjąca w tej samej chwili = wspólna kąpiel
    brain.set({ interaction: onPet ? (id === 'towel' ? 'towel' : id === 'brush' ? 'brush' : id) : 'none', focus: { x: (x - (petLeft + size / 2)) / (size / 2), y: (y - (petTop + size * 0.5)) / (size / 2) } });
    if (!hit.length) return;
    const now = Date.now();
    if (now - st.current.lastHap > 260) {
      hap();
      st.current.lastHap = now;
    }
    if (id === 'brush') {
      if (wetAvg > 0.2) return;
      st.current.brushed += 1;
      if (st.current.brushed > 70 && !st.current.brushSent) {
        st.current.brushSent = true;
        void care('brush').then(() => {
          brain.play(g.species === 'dog' ? 'wag' : 'slow_blink');
          toast(t('pg.brushed', { name: g.name }));
        }, () => toast(t('pg.offline')));
      }
      return;
    }
    if (!st.current.startedAt && id === 'soap') st.current.startedAt = now;
    setWash((w0) => {
      const n: Wash = { ...w0, dirt: [...w0.dirt], foam: [...w0.foam], wet: [...w0.wet], soaped: [...w0.soaped], clean: [...w0.clean] };
      for (const i of hit) {
        if (id === 'soap') {
          n.foam[i] = Math.min(1, n.foam[i] + 0.22);
          n.dirt[i] = Math.max(0, n.dirt[i] - 0.18);
          if (n.foam[i] >= 0.5) n.soaped[i] = true;
        } else if (id === 'shower') {
          n.wet[i] = 1;
          n.foam[i] = Math.max(0, n.foam[i] - 0.3);
          n.dirt[i] = Math.max(0, n.dirt[i] - (n.soaped[i] ? 0.3 : 0.03)); // sama woda prawie nie myje
          if (n.soaped[i] && n.foam[i] <= 0.02 && n.dirt[i] <= 0.02) n.clean[i] = true;
        } else if (id === 'towel' && n.foam[i] < 0.1) {
          n.wet[i] = Math.max(0, n.wet[i] - 0.12);
        }
      }
      return n;
    });
  };
  const move = (px: number, py: number) => {
    if (!tool) return;
    const p = toScene(px, py);
    const pos = { x: p.x, y: p.y - 40 }; // przybór nad palcem, żeby było go widać
    setTool((tl) => (tl ? { ...tl, ...pos } : tl));
    apply(tool.id, pos.x, pos.y);
  };
  const end = () => {
    if (tool?.id === 'shower' && wetAvg > 0.3 && cover >= MIN_COVER) brain.play('shake_off'); // otrząsanie po spłukaniu
    brain.set({ interaction: 'none', focus: null });
    setTool(null);
  };

  const phase = done ? 'pg.bath.done' : cover >= MIN_COVER && wetAvg > 0.15 ? 'pg.bath.dry' : soapedPart >= MIN_COVER || foamAvg > 0.4 ? 'pg.bath.rinse' : 'pg.bath.soap';
  const time = tick / 60;
  return (
    <View style={{ width: w, height: h }}>
      <View ref={scene} collapsable={false} style={{ width: w, height: sceneH }}>
        <BathArt w={w} h={sceneH} night={night} wall={g.decor?.bath?.wall} floor={g.decor?.bath?.floor} />
        <DecorLayer items={g.decor?.bath?.items} w={w} h={h} />
        <PetStage brain={brain} pose={pose} species={g.species!} look={g.look} stage={g.stage} outfit={g.outfit} dirt={wash.dirt} size={size} left={petLeft} top={petTop} liftable={false} onPetted={onPetted} onTap={onTapPet} disabled={!!tool} />
        {/* piana dokładnie na plamach */}
        <Svg width={w} height={sceneH} style={{ position: 'absolute' }} pointerEvents="none">
          {spots.map((s, i) =>
            wash.foam[i] > 0.04 && !s.hidden ? (
              <G key={i} opacity={Math.min(1, wash.foam[i] * 1.3)}>
                {[[0, 0, 1], [0.7, -0.5, 0.6], [-0.75, -0.35, 0.65], [0.3, 0.6, 0.5], [-0.4, 0.55, 0.45]].map(([dx, dy, k], j) => (
                  <Circle key={j} cx={s.x + dx * s.r} cy={s.y + dy * s.r + Math.sin(time * 2 + i + j) * 0.8} r={s.r * 0.55 * k * (0.6 + wash.foam[i] * 0.5)} fill="#FFFFFF" stroke="#B9DDF0" strokeWidth={1.6} />
                ))}
              </G>
            ) : null,
          )}
          {tool?.id === 'shower'
            ? Array.from({ length: 9 }, (_, i) => {
                const k = ((time * 2.4 + i / 9) % 1);
                const dx = (i - 4) * 5 + Math.sin(i) * 3;
                return <Path key={i} d={`M ${tool.x + dx * (1 + k)} ${tool.y + 10 + k * 70} q -3 6 0 8 q 3 -2 0 -8 Z`} fill="#4C8FD6" opacity={1 - k * 0.6} />;
              })
            : null}
        </Svg>
        <TubFront w={w} y={rimY} h={sceneH * BATH.tubH} water={Math.min(1, wetAvg * 2)} />
        {/* postęp kąpieli */}
        <View style={{ position: 'absolute', left: 12, right: 12, top: 10, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFFE6', borderRadius: 999, borderWidth: 2.6, borderColor: INK, paddingHorizontal: 12, paddingVertical: 6 }} testID="bath-progress" accessibilityLabel={`${t(phase as Key)} ${Math.round(cover * 100)}%`}>
          <Txt v="small" style={{ flex: 1 }} numberOfLines={1}>{t(phase as Key)}</Txt>
          <View style={{ width: 70, height: 8, borderRadius: 4, backgroundColor: '#E6DFCF', overflow: 'hidden' }}>
            <View style={{ width: `${cover * 100}%`, height: 8, backgroundColor: cover >= MIN_COVER ? '#5DAA4E' : C.tomato }} />
          </View>
          <Txt v="small" testID="bath-cover">{Math.round(cover * 100)}%</Txt>
        </View>
        {tool ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: tool.x - 30, top: tool.y - 30, transform: [{ rotate: tool.id === 'towel' || tool.id === 'brush' ? `${Math.sin(time * 9) * 12}deg` : '0deg' }] }}>
            <ToolArt id={tool.id} size={60} active />
          </View>
        ) : null}
      </View>
      <Tray color="#9ED3F2" scroll={false}>
        {BATH_TOOLS.map((id) => (
          <TraySlot key={id} id={id} testID={`tool-${id}`} label={t(`pg.tool.${id}` as Key)} dim={tool?.id === id} selected={phase === `pg.bath.${id === 'soap' ? 'soap' : id === 'shower' ? 'rinse' : id === 'towel' ? 'dry' : 'x'}`} onStart={start} onMove={move} onEnd={end}>
            <ToolArt id={id} size={46} />
          </TraySlot>
        ))}
      </Tray>
    </View>
  );
}
