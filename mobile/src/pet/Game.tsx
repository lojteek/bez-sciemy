// Pełnoekranowa gra zwierzaka: HUD (imię, poziom, monety, potrzeby), pokoje przewijane palcem
// lub z małej nawigacji, płynne przejście między pokojami. Bez dolnej nawigacji aplikacji.
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { useLive, useLiveStatus } from '@/api/live';
import { invalidate, useQuery } from '@/api/query';
import { t, type Key } from '@/i18n';
import { cache } from '@/lib/store';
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
import { GrowthSheet, GrowUp, stageName } from './Growth';
import { History, PartnerHandView, PresenceChip, TogetherBurst } from './PartnerLayer';
import { petLive, usePetLive, type Doing } from './together';
import { STAGES, type Stage } from './types';
import { Arcade } from './games/Arcade';
import { joinRun, startRun, type GameId, type GamesInfo, type Run } from './games/kit';
import { GamePlay } from './games/Play';
import { Garden } from './rooms/Garden';
import { releaseSfx, setMuted, useMuted } from './sfx';

export const ROOMS: Room[] = ['kitchen', 'living', 'bath', 'bedroom', 'wardrobe', 'garden', 'play', 'games'];
// w przeglądarce przeciąganie palcem/myszą nie może zaznaczać tekstu (zaznaczenie przewija i przerywa gest)
const NO_SELECT = (Platform.OS === 'web' ? { userSelect: 'none' } : {}) as object;
const NEEDS = ['fullness', 'energy', 'hygiene', 'fun', 'closeness'] as const;
// co zwykle robi się w danym pokoju (podpis obecności dla drugiej osoby)
const DOING: Partial<Record<Room, Doing>> = { kitchen: 'feed', living: 'play', bath: 'bath', bedroom: 'sleep', wardrobe: 'dress', play: 'train', games: 'game', garden: 'garden' };

export function Game({ g, me, partnerName, initialRoom }: { g: PetGame; me: string; partnerName?: string; initialRoom?: string }) {
  const ins = useSafeAreaInsets();
  const [box, setBox] = useState({ w: 360, h: 640 });
  const [room, setRoom] = useState<Room>(() => (ROOMS.includes(initialRoom as Room) ? (initialRoom as Room) : 'kitchen'));
  const [slide] = useState(() => new Animated.Value(0));
  const brain = useMemo(() => new PetBrain(g.species!, g.personality, 'kitchen'), [g.species, g.personality]);
  const pose = usePetPose(brain);
  const lastPet = useRef(0);
  const night = isNight();
  const [draft, setDraft] = useState<RoomDecor | null>(null); // tryb urządzania bieżącego pokoju
  const [dragDecor, setDragDecor] = useState<string | null>(null);
  const editRoom = room as DecorRoom;
  const live = usePetLive(me, room, draft ? 'decor' : DOING[room] ?? '');
  const status = useLiveStatus();
  const [hist, setHist] = useState(false);
  const [growth, setGrowth] = useState(false);
  const [grewFrom, setGrewFrom] = useState<Stage | null>(null);
  const [burst, setBurst] = useState(0);
  const [playing, setPlaying] = useState<Run | null>(null); // trwająca minigra (pełny ekran)
  const [invite, setInvite] = useState<{ run: string; game: GameId } | null>(null);
  const [mgBusy, setMgBusy] = useState<GameId | null>(null);
  const mgInfo = useQuery<GamesInfo>(playing ? '/pet/games' : null).data;
  // wspólna czynność na dwóch telefonach: zwierzak cieszy się podwójnie
  useEffect(
    () =>
      petLive.onTogether((kind) => {
        brain.play('partner_arrive');
        setBurst((k) => k + 1);
        toast(t(`pg.together.${kind}` as Key, { pet: g.name }));
      }),
    [brain, g.name],
  );
  // druga osoba wchodzi do tego samego pokoju
  const partnerRoom = live.partner?.room ?? null;
  const prevPartnerRoom = useRef<string | null>(null);
  const muted = useMuted();
  useEffect(() => releaseSfx, []);
  useEffect(() => {
    if (partnerRoom === room && prevPartnerRoom.current !== room && partnerName) {
      brain.play('partner_arrive');
      toast(t('pg.live.joined', { name: partnerName, room: t(`pg.room.${room}` as Key) }));
    }
    prevPartnerRoom.current = partnerRoom;
  }, [partnerRoom, room, partnerName, brain]);
  // mój palec na scenie → podgląd dla drugiej osoby (tylko gdy jest w tym samym pokoju)
  const sceneRef = useRef<React.ComponentRef<typeof View>>(null);
  const sceneOrigin = useRef({ x: 0, y: 0 });
  const sharing = useRef(false);
  useEffect(() => {
    sharing.current = partnerRoom === room;
  });
  const measureScene = () => sceneRef.current?.measureInWindow((x, y) => (sceneOrigin.current = { x, y }));
  const handAt = (px: number, py: number, on: boolean) => {
    if (!sharing.current) return;
    petLive.hand((px - sceneOrigin.current.x) / Math.max(1, box.w), (py - sceneOrigin.current.y) / Math.max(1, sceneHRef.current), on);
  };
  const sceneHRef = useRef(400);
  const handProps =
    Platform.OS === 'web'
      ? {
          onPointerDown: (e: { nativeEvent: { pageX: number; pageY: number } }) => {
            measureScene();
            handAt(e.nativeEvent.pageX, e.nativeEvent.pageY, true);
          },
          onPointerMove: (e: { nativeEvent: { pageX: number; pageY: number; buttons?: number } }) => {
            if (e.nativeEvent.buttons) handAt(e.nativeEvent.pageX, e.nativeEvent.pageY, true);
          },
          onPointerUp: (e: { nativeEvent: { pageX: number; pageY: number } }) => handAt(e.nativeEvent.pageX, e.nativeEvent.pageY, false),
        }
      : {
          onTouchStart: (e: { nativeEvent: { pageX: number; pageY: number } }) => {
            measureScene();
            handAt(e.nativeEvent.pageX, e.nativeEvent.pageY, true);
          },
          onTouchMove: (e: { nativeEvent: { pageX: number; pageY: number } }) => handAt(e.nativeEvent.pageX, e.nativeEvent.pageY, true),
          onTouchEnd: (e: { nativeEvent: { pageX: number; pageY: number } }) => handAt(e.nativeEvent.pageX, e.nativeEvent.pageY, false),
        };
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
    brain.set({ mood: g.mood, room, stage: g.stage });
    brain.setSleeping(g.asleep);
  }, [brain, g.mood, g.asleep, room, g.stage]);
  // nowy etap rozwoju: uroczyste wejście raz na urządzenie (także gdy urósł przy opiece drugiej osoby)
  useEffect(() => {
    let off = false;
    void cache.get<Stage>('pet.stage.seen').then((seen) => {
      if (off) return;
      const was = seen ? STAGES.indexOf(seen) : -1;
      if (was >= STAGES.indexOf(g.stage)) return; // zapamiętany etap nigdy się nie cofa (np. stary stan z pamięci podręcznej)
      if (was >= 0) setGrewFrom(seen);
      void cache.set('pet.stage.seen', g.stage);
    });
    return () => {
      off = true;
    };
  }, [g.stage]);
  // obecność i czynności drugiej osoby
  useLive((e) => {
    if (e.type === 'pet.game.invite' && e.data.from !== me && !playing) setInvite({ run: String(e.data.run), game: e.data.game as GameId });
    if (e.type === 'presence' && e.data.here && e.data.user_id !== me) brain.play('partner_arrive');
    if (e.type === 'pet' && e.data.by && e.data.by !== me && e.data.act && partnerName && !['pet', 'wake'].includes(String(e.data.act))) {
      const k = `pg.ev.${e.data.act}` as Key;
      toast(t(k, { name: partnerName, pet: g.name }));
    }
  });

  const mgError = (e: unknown) => {
    const code = e instanceof ApiError ? e.code : '';
    toast(t(code === 'run_closed' ? 'pg.mg.inviteGone' : code === 'pet_asleep' ? 'pg.mg.asleep' : 'pg.mg.saveErr', { name: g.name }));
  };
  const playGame = async (id: GameId, coop: boolean) => {
    setMgBusy(id);
    try {
      setPlaying(await startRun(id, coop));
    } catch (e) {
      mgError(e);
    } finally {
      setMgBusy(null);
    }
  };
  const joinGame = async () => {
    if (!invite) return;
    const run = invite.run;
    setInvite(null);
    try {
      const r = await joinRun(run);
      if (room !== 'games') setRoom('games'); // ruchy gry wspólnej idą tylko między osobami w salonie gier
      setPlaying(r);
    } catch (e) {
      mgError(e);
    }
  };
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
    petLive.act('pet');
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
  useEffect(() => {
    sceneHRef.current = sceneH;
  });
  return (
    <View style={[{ flex: 1, backgroundColor: C.cream, paddingTop: ins.top, paddingBottom: ins.bottom }, NO_SELECT]} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height - ins.top - ins.bottom })}>
      {/* HUD */}
      <View style={{ height: HUD, paddingHorizontal: 12, gap: 8, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('common.back')} testID="pet-back" hitSlop={10}
            style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 3, borderColor: INK, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M 15 4 L 7 12 L 15 20" stroke={INK} strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
          </Pressable>
          <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
            <Txt v="title" numberOfLines={1} testID="pet-name">{g.name}</Txt>
            <Pressable onPress={() => setGrowth(true)} testID="pet-level" accessibilityRole="button" accessibilityLabel={t('pg.grow.open')} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: box.w < 360 ? 34 : 56, height: 6, borderRadius: 3, backgroundColor: '#E6DFCF', overflow: 'hidden' }} accessibilityLabel={`${Math.round(g.pet_level.progress * 100)}%`}>
                <View style={{ width: `${g.pet_level.progress * 100}%`, height: 6, backgroundColor: C.tomato }} />
              </View>
              <Txt v="small" color={C.muted} numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, textDecorationLine: 'underline', textDecorationStyle: 'dotted' }}>{t('pg.level', { n: g.pet_level.level })}{box.w < 360 ? '' : ` · ${stageName(g, g.stage)}`}</Txt>
            </Pressable>
          </View>
          {room === 'games' || room === 'garden' ? null : <Pressable onPress={() => (draft ? setDraft(null) : startDecor())} testID="pet-decorate" accessibilityRole="button" accessibilityLabel={t('pg.decor.open')} hitSlop={6}
            style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 3, borderColor: INK, backgroundColor: draft ? C.butter : C.white, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path d="M 4 20 L 4 14 L 10 14 L 10 20 Z M 7 14 V 9 M 3 9 H 21 L 19 4 H 5 Z" fill="none" stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
              <Path d="M 15 20 V 12 M 13 12 h 4 M 14 20 h 2" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
            </Svg>
          </Pressable>}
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
        <Animated.View ref={sceneRef} collapsable={false} onLayout={measureScene} {...handProps} style={{ flex: 1, transform: [{ translateX: slide.interpolate({ inputRange: [-1, 1], outputRange: [-box.w, box.w] }) }] }}>
          {room === 'kitchen' ? <Kitchen g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} busy={false} /> : null}
          {room === 'living' ? <Living g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} partner={partnerRoom === 'living' ? partnerName : null} /> : null}
          {room === 'bath' ? <Bath g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} /> : null}
          {room === 'bedroom' ? <Bedroom g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} /> : null}
          {room === 'wardrobe' ? <Wardrobe g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} me={me} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} /> : null}
          {room === 'games' ? <Arcade g={g} w={box.w} h={sceneH} partnerName={partnerName} busy={mgBusy} onPlay={(id, coop) => void playGame(id, coop)} /> : null}
          {room === 'garden' ? <Garden g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} /> : null}
          {room === 'play' ? <Play g={gv} brain={brain} pose={pose} w={box.w} h={sceneH} night={night} onPetted={(z) => void onPetted(z)} onTapPet={() => void onTapPet()} /> : null}
          <TogetherBurst x={box.w / 2} y={sceneH * 0.5} k={burst} />
          {partnerName ? <PartnerHandView hand={live.hand} w={box.w} h={sceneH} name={partnerName} g={g} /> : null}
          {status === 'off' || live.queued ? (
            <View pointerEvents="none" testID="pet-offline" style={{ position: 'absolute', right: 10, top: 52, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 2, borderColor: INK, backgroundColor: '#FFF3D6' }}>
              <Txt v="small" style={{ fontSize: 11 }}>{live.queued ? t('pg.live.queued', { n: live.queued }) : t('pg.live.offline')}</Txt>
            </View>
          ) : null}
          {hist ? <History me={me} partnerName={partnerName} petName={g.name} species={g.species!} onClose={() => setHist(false)} /> : null}
          {growth ? <GrowthSheet g={g} onClose={() => setGrowth(false)} /> : null}
          {draft ? <Decorator g={g} room={editRoom} w={box.w} h={sceneH} draft={draft} setDraft={setDraft} onClose={() => { setDraft(null); setDragDecor(null); }} onDragging={setDragDecor} /> : null}
        </Animated.View>
        {/* mała nawigacja pokoi */}
        <View style={{ height: NAV, flexDirection: 'row', alignItems: 'center', backgroundColor: C.cream, borderTopWidth: 3, borderColor: INK }}>
        {partnerName && live.partner?.room ? (
          <View style={{ paddingLeft: 8, maxWidth: box.w * 0.42 }}>
            <PresenceChip name={partnerName} room={live.partner.room} here={live.partner.room === room} doing={live.partner.doing} pet={g.name} onPress={() => go(live.partner!.room as Room, ROOMS.indexOf(live.partner!.room as Room) > idx ? 1 : -1)} />
          </View>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: NAV, flex: 1 }} contentContainerStyle={{ alignItems: 'center', gap: 8, paddingHorizontal: 10, flexGrow: 1, justifyContent: 'center' }}>
          {ROOMS.map((r, i) => (
            <Pressable key={r} onPress={() => go(r, i > idx ? 1 : -1)} testID={`room-${r}`} accessibilityRole="tab" accessibilityState={{ selected: r === room }}
              style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, borderWidth: 2.6, borderColor: INK, backgroundColor: r === room ? C.ink : C.white }}>
              <Txt v="small" color={r === room ? C.white : C.ink}>{t(`pg.room.${r}` as Key)}</Txt>
            </Pressable>
          ))}
        </ScrollView>
        <Pressable onPress={() => setMuted(!muted)} testID="pet-sound" accessibilityRole="switch" accessibilityState={{ checked: !muted }} aria-checked={!muted} accessibilityLabel={t('pg.sound')} hitSlop={6}
          style={{ width: 34, height: 34, marginRight: 6, borderRadius: 17, borderWidth: 2.6, borderColor: INK, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={18} height={18} viewBox="0 0 24 24">
            <Path d="M 4 9 H 8 L 13 5 V 19 L 8 15 H 4 Z" fill={INK} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
            {muted ? <Path d="M 16 9 L 21 15 M 21 9 L 16 15" stroke={C.tomato} strokeWidth={2.6} strokeLinecap="round" /> : <Path d="M 16 9 Q 18.5 12 16 15 M 18.5 6.5 Q 23 12 18.5 17.5" stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />}
          </Svg>
        </Pressable>
        <Pressable onPress={() => setHist((v) => !v)} testID="pet-history-btn" accessibilityRole="button" accessibilityLabel={t('pg.hist.title')} hitSlop={6}
          style={{ width: 34, height: 34, marginRight: 8, borderRadius: 17, borderWidth: 2.6, borderColor: INK, backgroundColor: hist ? C.butter : C.white, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={18} height={18} viewBox="0 0 24 24">
            <Path d="M 12 3 A 9 9 0 1 1 3.6 8.6 M 3 3 V 9 H 9 M 12 7 V 12 L 15.5 14.5" fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Pressable>
        </View>
      </View>
      {invite && !playing ? (
        <View style={{ position: 'absolute', left: 12, right: 12, top: ins.top + 76, zIndex: 40, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, borderWidth: 3, borderColor: INK, backgroundColor: C.butter }} testID="mg-invite">
          <Txt v="label" style={{ flex: 1 }}>{t('pg.mg.invite', { name: partnerName ?? '', game: t(`pg.mg.${invite.game}.name` as Key, { name: g.name }) })}</Txt>
          <Pressable onPress={() => setInvite(null)} testID="mg-invite-later" accessibilityRole="button" hitSlop={6} style={{ paddingHorizontal: 10, paddingVertical: 6 }}>
            <Txt v="small">{t('pg.mg.later')}</Txt>
          </Pressable>
          <Pressable onPress={() => void joinGame()} testID="mg-invite-join" accessibilityRole="button" style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 2.6, borderColor: INK, backgroundColor: C.tomato }}>
            <Txt v="small" color={C.white}>{t('pg.mg.join')}</Txt>
          </Pressable>
        </View>
      ) : null}
      {playing ? (
        <GamePlay
          key={playing.run}
          g={g}
          me={me}
          partnerName={partnerName}
          first={playing}
          best={mgInfo?.games.find((x) => x.id === playing.game)?.best}
          onClose={() => {
            setPlaying(null);
            invalidate(['/pet/games', '/pet']);
          }}
        />
      ) : null}
      {grewFrom ? <GrowUp g={g} from={grewFrom} onDone={() => { setGrewFrom(null); brain.play('hop'); }} /> : null}
    </View>
  );
}
