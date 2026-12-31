// Pełnoekranowa gra zwierzaka: HUD (imię, poziom, monety, potrzeby), pokoje przewijane palcem
// lub z małej nawigacji, płynne przejście między pokojami. Bez dolnej nawigacji aplikacji.
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useLive } from '@/api/live';
import { t, type Key } from '@/i18n';
import { Txt, toast } from '@/ui/kit';
import { C } from '@/ui/theme';

import { care, type DecorRoom, type PetGame, type RoomDecor } from './api';
import { Decorator } from './Decorator';
import type { Room } from './behaviors';
import { PetBrain, usePetPose } from './brain';
import { NeedIcon } from './icons';
import { INK } from './palette';
import { isNight } from './rooms/common';
import { Bath } from './rooms/Bath';
import { Bedroom } from './rooms/Bedroom';
import { Kitchen } from './rooms/Kitchen';
import { Living } from './rooms/Living';
import { Play, TRICK_ANIM } from './rooms/Play';
import { Wardrobe } from './rooms/Wardrobe';

export const ROOMS: Room[] = ['kitchen', 'living', 'bath', 'bedroom', 'wardrobe', 'play'];
// w przeglądarce przeciąganie palcem/myszą nie może zaznaczać tekstu (zaznaczenie przewija i przerywa gest)
const NO_SELECT = (Platform.OS === 'web' ? { userSelect: 'none' } : {}) as object;
const NEEDS = ['fullness', 'energy', 'hygiene', 'fun', 'closeness'] as const;

export function Game({ g, me, partnerName }: { g: PetGame; me: string; partnerName?: string }) {
  const ins = useSafeAreaInsets();
  const [box, setBox] = useState({ w: 360, h: 640 });
  const [room, setRoom] = useState<Room>('kitchen');
  const [slide] = useState(() => new Animated.Value(0));
  const brain = useMemo(() => new PetBrain(g.species!, g.personality, 'kitchen'), [g.species, g.personality]);
  const pose = usePetPose(brain);
  const lastPet = useRef(0);
  const night = isNight();
  const [draft, setDraft] = useState<RoomDecor | null>(null); // tryb urządzania bieżącego pokoju
  const [dragDecor, setDragDecor] = useState<string | null>(null);
  const editRoom = room as DecorRoom;
  const startDecor = () => {
    const d = g.decor?.[editRoom] ?? {};
    setDraft({ wall: d.wall, floor: d.floor, bed: d.bed, items: [...(d.items ?? [])] });
  };
  // podgląd szkicu wystroju w pokoju (przeciągany przedmiot rysuje nakładka)
  const gv: PetGame = draft
    ? { ...g, decor: { ...g.decor, [editRoom]: { ...draft, items: (draft.items ?? []).filter((x) => x.id !== dragDecor) } } }
    : g;

  // opanowane sztuczki zwierzak pokazuje też sam, od czasu do czasu, w salonie i pokoju zabaw
  useEffect(() => {
    const mastered = Object.entries(g.tricks ?? {}).filter(([k, v]) => !k.startsWith('_') && v >= 100).map(([k]) => k);
    if (!mastered.length || g.asleep || !['living', 'play'].includes(room)) return;
    const id = setInterval(() => {
      if (Math.random() < 0.3) brain.play(TRICK_ANIM[mastered[Math.floor(Math.random() * mastered.length)]] ?? 'hop');
    }, 20000);
    return () => clearInterval(id);
  }, [brain, g.tricks, g.asleep, room]);

  useEffect(() => {
    brain.set({ mood: g.mood, room });
    brain.setSleeping(g.asleep);
  }, [brain, g.mood, g.asleep, room]);
  // obecność i czynności drugiej osoby
  useLive((e) => {
    if (e.type === 'presence' && e.data.here && e.data.user_id !== me) brain.play('partner_arrive');
    if (e.type === 'pet' && e.data.by && e.data.by !== me && e.data.act && partnerName && !['pet', 'wake'].includes(String(e.data.act))) {
      const k = `pg.ev.${e.data.act}` as Key;
      toast(t(k, { name: partnerName, pet: g.name }));
    }
  });

  const go = (r: Room, dir: 1 | -1) => {
    if (r === room || draft) return;
    Animated.timing(slide, { toValue: -dir, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start(() => {
      setRoom(r);
      slide.setValue(dir);
      Animated.timing(slide, { toValue: 0, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start();
    });
  };
  const idx = ROOMS.indexOf(room);
  const nav = useRef({ room, w: box.w, go, editing: false });
  useEffect(() => {
    nav.current = { room, w: box.w, go, editing: !!draft };
  });
  // Własny punkt startu gestu: gestureState rodzica, który nie został responderem, nie zeruje się między
  // gestami (x0 = 0, dx narasta), więc nie wolno na nim polegać przy przechwytywaniu.
  const swipeStart = useRef<{ x: number; y: number; edge: boolean } | null>(null);
  // eslint-disable-next-line react-hooks/refs
  const [swipe] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponderCapture: (e) => {
        const x = e.nativeEvent.pageX;
        swipeStart.current = { x, y: e.nativeEvent.pageY, edge: x < 36 || x > nav.current.w - 36 };
        return false;
      },
      // przesunięcie palcem od brzegu sceny zmienia pokój (środek należy do zwierzaka i przedmiotów)
      onMoveShouldSetPanResponderCapture: (e) => {
        const st = swipeStart.current;
        if (!st?.edge || nav.current.editing) return false;
        return Math.abs(e.nativeEvent.pageX - st.x) > 40 && Math.abs(e.nativeEvent.pageY - st.y) < 24;
      },
      onPanResponderRelease: (e) => {
        const st = swipeStart.current;
        swipeStart.current = null;
        if (!st) return;
        const dx = e.nativeEvent.pageX - st.x;
        const i = ROOMS.indexOf(nav.current.room);
        if (dx < -60 && i < ROOMS.length - 1) nav.current.go(ROOMS[i + 1], 1);
        if (dx > 60 && i > 0) nav.current.go(ROOMS[i - 1], -1);
      },
    }),
  );

  const onPetted = async (zone: string) => {
    const now = Date.now();
    if (now - lastPet.current < 15000) return; // nagroda za głaskanie co jakiś czas, nie za każdy ruch
    lastPet.current = now;
    try {
      await care('pet', { zone });
    } catch {
      // głaskanie działa lokalnie także offline
    }
  };
  const onTapPet = async () => {
    if (g.asleep) {
      brain.setSleeping(false);
      brain.play('wake');
      try {
        await care('wake');
      } catch {
        toast(t('pg.offline'));
      }
      return;
    }
    brain.play('name_react');
  };

  const HUD = 92;
  const NAV = 46;
  const sceneH = box.h - HUD - NAV;
  return (
    <View style={[{ flex: 1, backgroundColor: C.cream, paddingTop: ins.top, paddingBottom: ins.bottom }, NO_SELECT]} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height - ins.top - ins.bottom })}>
      {/* HUD */}
      <View style={{ height: HUD, paddingHorizontal: 12, gap: 8, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} testID="pet-back" hitSlop={10}
            style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 3, borderColor: INK, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M 15 4 L 7 12 L 15 20" stroke={INK} strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
          </Pressable>
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Txt v="title" numberOfLines={1} testID="pet-name" style={{ flexShrink: 1 }}>{g.name}</Txt>
              <Txt v="small" color={C.muted} numberOfLines={1}>{t('pg.level', { n: g.pet_level.level })} · {t(`pg.stage.${g.stage}` as Key)}</Txt>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: '#E6DFCF', overflow: 'hidden', maxWidth: 180 }} accessibilityLabel={`${Math.round(g.pet_level.progress * 100)}%`}>
              <View style={{ width: `${g.pet_level.progress * 100}%`, height: 6, backgroundColor: C.tomato }} />
            </View>
          </View>
          <Pressable onPress={() => (draft ? setDraft(null) : startDecor())} testID="pet-decorate" accessibilityRole="button" accessibilityLabel={t('pg.decor.open')} hitSlop={6}
            style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 3, borderColor: INK, backgroundColor: draft ? C.butter : C.white, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path d="M 4 20 L 4 14 L 10 14 L 10 20 Z M 7 14 V 9 M 3 9 H 21 L 19 4 H 5 Z" fill="none" stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
              <Path d="M 15 20 V 12 M 13 12 h 4 M 14 20 h 2" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
            </Svg>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 2.6, borderColor: INK, backgroundColor: C.white }}>
            <NeedIcon k="coin" size={18} />
            <Txt v="label" testID="pet-coins">{g.coins}</Txt>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }} accessible accessibilityLabel={NEEDS.map((k) => `${t(`pg.need.${k}` as Key)} ${g.needs[k]}%`).join(', ')}>
          {NEEDS.map((k) => (
            <View key={k} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }} testID={`need-${k}`}>
              <NeedIcon k={k} size={16} />
              <View style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: '#E6DFCF', overflow: 'hidden' }}>
                <View style={{ width: `${g.needs[k]}%`, height: 7, backgroundColor: g.needs[k] < 30 ? C.tomato : INK }} />
              </View>
            </View>
          ))}
        </View>
      </View>
      {/* scena */}
      <View style={{ height: sceneH + NAV, overflow: 'hidden' }} {...swipe.panHandlers}>
        <Animated.View style={{ flex: 1, transform: [{ translateX: slide.interpolate({ inputRange: [-1, 1], outputRange: [-box.w, box.w] }) }] }}>
          {room === 'kitchen' ? <Kitchen g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} busy={false} /> : null}
          {room === 'living' ? <Living g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} /> : null}
          {room === 'bath' ? <Bath g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} /> : null}
          {room === 'bedroom' ? <Bedroom g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} /> : null}
          {room === 'wardrobe' ? <Wardrobe g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} me={me} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} /> : null}
          {room === 'play' ? <Play g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} /> : null}
          {draft ? <Decorator g={g} room={editRoom} w={box.w} h={sceneH} draft={draft} setDraft={setDraft} onClose={() => { setDraft(null); setDragDecor(null); }} onDragging={setDragDecor} /> : null}
        </Animated.View>
        {/* mała nawigacja pokoi */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: NAV, flexGrow: 0, backgroundColor: C.cream, borderTopWidth: 3, borderColor: INK }} contentContainerStyle={{ alignItems: 'center', gap: 8, paddingHorizontal: 10, flexGrow: 1, justifyContent: 'center' }}>
          {ROOMS.map((r, i) => (
            <Pressable key={r} onPress={() => go(r, i > idx ? 1 : -1)} testID={`room-${r}`} accessibilityRole="tab" accessibilityState={{ selected: r === room }}
              style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, borderWidth: 2.6, borderColor: INK, backgroundColor: r === room ? C.ink : C.white }}>
              <Txt v="small" color={r === room ? C.white : C.ink}>{t(`pg.room.${r}` as Key)}</Txt>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}
