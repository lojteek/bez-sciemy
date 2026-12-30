// Kuchnia: zwierzak siedzi przy stole. Jedzenie przeciąga się z półki palcem do pyszczka — zwierzak śledzi
// je wzrokiem, otwiera pyszczek, gryzie i przeżuwa (jedzenie znika kęsami, lecą okruszki), reaguje na smak,
// a najedzony odmawia. Upuszczone obok wraca na półkę; ze spiżarni znika dopiero po potwierdzeniu serwera.
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, ScrollView, View } from 'react-native';

import { ApiError } from '@/api/client';
import { t, type Key } from '@/i18n';
import { Txt, toast } from '@/ui/kit';
import { C } from '@/ui/theme';

import { feed, type PetGame } from '../api';
import type { PetBrain } from '../brain';
import { FoodArt } from '../FoodArt';
import { headBox } from '../geometry';
import { INK } from '../palette';
import { PetStage } from '../PetStage';
import type { Pose } from '../types';
import { Fridge } from './Fridge';
import { KITCHEN, KitchenArt, Table } from './KitchenArt';

const SHELF_H = 96;
const ND = Platform.OS !== 'web';
const hap = (s: 'light' | 'ok' | 'warn') => {
  if (Platform.OS === 'web') return;
  if (s === 'light') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  else void Haptics.notificationAsync(s === 'ok' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
};

type Drag = { food: string; from: { x: number; y: number } } | null;
type Crumb = { id: number; x: number; y: number; v: Animated.Value; dx: number };

export function Kitchen({ g, brain, pose, w, h, night, onPetted, onTapPet, busy }: {
  g: PetGame; brain: PetBrain; pose: Pose; w: number; h: number; night: boolean; onPetted: (z: string) => void; onTapPet: () => void; busy: boolean;
}) {
  const scene = useRef<React.ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const [drag, setDrag] = useState<Drag>(null);
  const [pos] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [scale] = useState(() => new Animated.Value(1));
  const [eating, setEating] = useState<string | null>(null);
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  const [fridge, setFridge] = useState<'pantry' | 'cook' | null>(null);
  const crumbId = useRef(0);

  const sceneH = h - SHELF_H;
  const size = Math.min(w * 0.96, sceneH * 0.82);
  const tableY = sceneH * KITCHEN.tableY;
  const petLeft = (w - size) / 2;
  const petTop = tableY + size * 0.14 - size * 0.95; // siedzi za stołem, blat na wysokości łap
  const mouthRig = headBox(g.species!, g.stage).mouth;
  const mouth = { x: petLeft + (mouthRig.x / 300) * size, y: petTop + (mouthRig.y / 300) * size };
  const full = g.needs.fullness >= 92;

  const items = [...g.free_food, ...Object.keys(g.pantry).filter((k) => g.pantry[k] > 0 && !g.free_food.includes(k))];

  const toScene = (pageX: number, pageY: number) => ({ x: pageX - origin.current.x, y: pageY - origin.current.y });
  const startDrag = (food: string, pageX: number, pageY: number) => {
    if (eating || busy) return;
    scene.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
      const p = toScene(pageX, pageY);
      pos.setValue({ x: p.x - 28, y: p.y - 56 });
      scale.setValue(1);
      setDrag({ food, from: { x: p.x - 28, y: sceneH + 10 } });
      hap('light');
    });
  };
  const moveDrag = (pageX: number, pageY: number) => {
    const p = toScene(pageX, pageY);
    pos.setValue({ x: p.x - 28, y: p.y - 56 });
    const fx = (p.x - mouth.x) / (size * 0.5);
    const fy = (p.y - 28 - mouth.y) / (size * 0.5);
    const near = Math.hypot(fx, fy) < 1.6;
    brain.set({ focus: { x: fx * 0.8, y: fy * 0.8 + 0.1 }, interaction: near ? 'food_near' : 'none' });
  };
  const back = () => {
    if (!drag) return;
    Animated.spring(pos, { toValue: drag.from, friction: 6, useNativeDriver: ND }).start(() => setDrag(null));
  };
  const endDrag = async (pageX: number, pageY: number) => {
    brain.set({ focus: null, interaction: 'none' });
    if (!drag) return;
    const p = toScene(pageX, pageY);
    const d = Math.hypot(p.x - mouth.x, p.y - 28 - mouth.y);
    if (d > size * 0.2) return back(); // obok pyszczka — wraca na półkę
    const food = drag.food;
    const drink = food === 'water';
    if (full && !drink) {
      brain.play('refuse_full');
      hap('warn');
      toast(t('pg.full', { name: g.name }));
      return back();
    }
    // przyciąganie do pyszczka i jedzenie kęsami
    setEating(food);
    Animated.timing(pos, { toValue: { x: mouth.x - 28, y: mouth.y - 8 }, duration: 140, useNativeDriver: ND }).start();
    try {
      const r = await feed(food);
      brain.play(drink ? 'drink' : 'eat');
      const bites = drink ? [0.5, 0] : [0.7, 0.42, 0.18, 0];
      bites.forEach((s, i) =>
        setTimeout(() => {
          Animated.timing(scale, { toValue: s, duration: 120, useNativeDriver: ND }).start();
          if (!drink) spawnCrumbs(3);
          hap('light');
        }, 350 + i * 520),
      );
      setTimeout(() => {
        setDrag(null);
        setEating(null);
        const taste = r.result;
        brain.play(taste === 'love' ? 'love_food' : taste === 'dislike' ? 'dislike_food' : taste === 'like' ? (g.species === 'dog' ? 'wag' : 'slow_blink') : 'sit_still');
        if (taste === 'love') hap('ok');
        if (r.reward?.level_up) toast(t('pg.level_up', { n: r.reward.level_up }));
      }, 350 + bites.length * 520);
    } catch (e) {
      setEating(null);
      const code = (e as ApiError).code;
      if (code === 'pet_full') brain.play('refuse_full');
      toast(code === 'pet_full' ? t('pg.full', { name: g.name }) : code === 'pet_asleep' ? t('pg.asleep', { name: g.name }) : (e as ApiError).offline ? t('pg.offline') : t('pg.no_food'));
      back();
    }
  };
  const spawnCrumbs = (n: number) => {
    const fresh: Crumb[] = Array.from({ length: n }, () => ({ id: ++crumbId.current, x: mouth.x + (Math.random() - 0.5) * 30, y: mouth.y + 10, v: new Animated.Value(0), dx: (Math.random() - 0.5) * 60 }));
    setCrumbs((c) => [...c.slice(-12), ...fresh]);
    fresh.forEach((c) => Animated.timing(c.v, { toValue: 1, duration: 700, useNativeDriver: ND }).start(() => setCrumbs((x) => x.filter((y) => y.id !== c.id))));
  };

  const F = KITCHEN.fridge;
  const S2 = KITCHEN.stove;
  return (
    <View style={{ width: w, height: h }}>
      <View ref={scene} style={{ width: w, height: sceneH }} collapsable={false}>
        <KitchenArt w={w} h={sceneH} night={night} fridgeOpen={!!fridge} />
        <Pressable
          onPress={() => setFridge('pantry')}
          accessibilityRole="button"
          accessibilityLabel={t('pg.fridge')}
          testID="kitchen-fridge"
          style={{ position: 'absolute', left: w * F.x, top: sceneH * F.y, width: w * F.w, height: sceneH * F.h }}
        />
        <Pressable
          onPress={() => setFridge('cook')}
          accessibilityRole="button"
          accessibilityLabel={t('pg.stove')}
          testID="kitchen-stove"
          style={{ position: 'absolute', left: w * S2.x, top: sceneH * S2.y - 30, width: w * S2.w, height: sceneH * 0.2 }}
        />
        <PetStage brain={brain} pose={pose} species={g.species!} look={g.look} stage={g.stage} outfit={g.outfit} size={size} left={petLeft} top={petTop} liftable={false} onPetted={onPetted} onTap={onTapPet} disabled={!!eating} />
        <Table w={w} y={tableY} />
        <View pointerEvents="none" testID="pet-mouth" style={{ position: 'absolute', left: mouth.x - 2, top: mouth.y - 2, width: 4, height: 4 }} />
        {crumbs.map((c) => (
          <Animated.View
            key={c.id}
            pointerEvents="none"
            style={{
              position: 'absolute', left: c.x, top: c.y, width: 6, height: 6, borderRadius: 3, backgroundColor: '#C98A4B', borderWidth: 1.5, borderColor: INK,
              opacity: c.v.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
              transform: [{ translateX: c.v.interpolate({ inputRange: [0, 1], outputRange: [0, c.dx] }) }, { translateY: c.v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, -10, tableY - c.y - 4] }) }],
            }}
          />
        ))}
      </View>
      {/* półka z jedzeniem */}
      <View style={{ height: SHELF_H, backgroundColor: '#C98A4B', borderTopWidth: 3.4, borderColor: INK }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, alignItems: 'center', gap: 6 }} scrollEnabled={!drag}>
          {items.map((id) => (
            <FoodSlot key={id} id={id} count={g.free_food.includes(id) ? null : g.pantry[id]} dragging={drag?.food === id} onStart={startDrag} onMove={moveDrag} onEnd={(x, y) => void endDrag(x, y)} />
          ))}
          <Pressable onPress={() => setFridge('pantry')} style={{ width: 70, height: 74, borderRadius: 16, borderWidth: 3, borderColor: INK, backgroundColor: C.butter, alignItems: 'center', justifyContent: 'center' }} testID="kitchen-more" accessibilityRole="button">
            <Txt v="title">+</Txt>
            <Txt v="small" center>{t('pg.shop_food')}</Txt>
          </Pressable>
        </ScrollView>
      </View>
      {drag ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, transform: [...pos.getTranslateTransform(), { scale }] }}>
          <FoodArt id={drag.food} size={56} />
        </Animated.View>
      ) : null}
      {fridge ? <Fridge g={g} tab={fridge} onTab={setFridge} onClose={() => setFridge(null)} brain={brain} /> : null}
    </View>
  );
}

function FoodSlot({ id, count, dragging, onStart, onMove, onEnd }: { id: string; count: number | null; dragging: boolean; onStart: (id: string, x: number, y: number) => void; onMove: (x: number, y: number) => void; onEnd: (x: number, y: number) => void }) {
  const cb = useRef({ onStart, onMove, onEnd });
  useEffect(() => {
    cb.current = { onStart, onMove, onEnd };
  });
  // Handlery gestów czytają ref wyłącznie w zdarzeniach, nie w renderze.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      // przeciąganie w górę = branie jedzenia; poziomo przewija się półka
      onMoveShouldSetPanResponder: (_, gs) => gs.dy < -6 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => cb.current.onStart(id, e.nativeEvent.pageX, e.nativeEvent.pageY),
      onPanResponderMove: (e) => cb.current.onMove(e.nativeEvent.pageX, e.nativeEvent.pageY),
      onPanResponderRelease: (e) => cb.current.onEnd(e.nativeEvent.pageX, e.nativeEvent.pageY),
      onPanResponderTerminate: (e) => cb.current.onEnd(e.nativeEvent.pageX, e.nativeEvent.pageY),
    }),
  );
  return (
    <View
      {...pan.panHandlers}
      testID={`food-${id}`}
      accessibilityLabel={t(`food.${id}` as Key)}
      style={{ width: 70, height: 74, borderRadius: 16, backgroundColor: '#FFF7E8', borderWidth: 3, borderColor: INK, alignItems: 'center', justifyContent: 'center', opacity: dragging ? 0.35 : 1 }}
    >
      <FoodArt id={id} size={48} />
      {count != null ? (
        <View style={{ position: 'absolute', right: -4, top: -6, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.tomato, borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Txt v="small" color={C.white} style={{ fontWeight: '700' }}>{count}</Txt>
        </View>
      ) : null}
    </View>
  );
}
