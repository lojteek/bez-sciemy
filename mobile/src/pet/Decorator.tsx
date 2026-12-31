// Tryb urządzania pokoju: nakładka nad pokojem. Mebel, dekorację, tapetę, podłogę albo łóżko bierze się z tacki
// i przeciąga do pokoju; ustawiony przedmiot przesuwa się palcem, stuknięcie go odwraca, a zrzucenie na tackę
// zabiera z pokoju. Nie kupione rzeczy są tylko przymiarką — „Kup i zapisz” kupuje je i zapisuje pokój.
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, ScrollView, View } from 'react-native';

import { ApiError, get } from '@/api/client';
import { setData } from '@/api/query';
import { t, type Key } from '@/i18n';
import { Txt, toast } from '@/ui/kit';
import { C } from '@/ui/theme';

import { buyItem, saveDecor, type DecorRoom, type PetGame, type RoomDecor, type ShopItem } from './api';
import { INK } from './palette';
import { ITEM_META } from './rooms/DecorArt';
import { itemBox } from './rooms/DecorLayer';
import { Tray, TraySlot, TRAY_H } from './rooms/Tray';
import { ShopIcon } from './ShopIcon';

const CHIPS_H = 40;
export const DECOR_PANEL_H = TRAY_H + CHIPS_H;
type Tab = 'furniture' | 'decor' | 'wallpaper' | 'floor' | 'bed';
const MAX = 12;

export function Decorator({ g, room, w, h, draft, setDraft, onClose, onDragging }: {
  g: PetGame; room: DecorRoom; w: number; h: number; draft: RoomDecor; setDraft: (d: RoomDecor) => void; onClose: () => void; onDragging: (id: string | null) => void;
}) {
  const [tab, setTab] = useState<Tab>('furniture');
  const [drag, setDragS] = useState<{ id: string; fromRoom: boolean } | null>(null);
  const setDrag = (d: { id: string; fromRoom: boolean } | null) => {
    setDragS(d);
    onDragging(d?.fromRoom ? d.id : null);
  };
  const [busy, setBusy] = useState(false);
  const [pos] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const sceneH = h - DECOR_PANEL_H; // gdzie wolno stawiać
  const byId = Object.fromEntries(g.catalog.map((it) => [it.id, it]));
  const tabs: Tab[] = room === 'bedroom' ? ['furniture', 'decor', 'wallpaper', 'floor', 'bed'] : ['furniture', 'decor', 'wallpaper', 'floor'];
  const items = g.catalog.filter((it) => it.cat === tab);
  const placed = draft.items ?? [];
  const used = [draft.wall, draft.floor, draft.bed, ...placed.map((p) => p.id)].filter(Boolean) as string[];
  const unowned = used.filter((id) => !byId[id]?.owned);
  const cost = unowned.reduce((a, id) => a + (byId[id]?.price ?? 0), 0);

  const toScene = (px: number, py: number) => ({ x: px - origin.current.x, y: py - origin.current.y });
  const ghostSize = (id: string) => (ITEM_META[id] ? Math.max(40, ITEM_META[id].sz * h) : 64);
  const begin = (id: string, fromRoom: boolean, px: number, py: number) => {
    if (busy) return;
    root.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
      const p = toScene(px, py);
      const s = ghostSize(id);
      pos.setValue({ x: p.x - s / 2, y: p.y - s * 0.8 });
      setDrag({ id, fromRoom });
      if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    });
  };
  const move = (px: number, py: number) => {
    if (!drag) return;
    const p = toScene(px, py);
    const s = ghostSize(drag.id);
    pos.setValue({ x: p.x - s / 2, y: p.y - s * 0.8 });
  };
  const end = (px: number, py: number) => {
    const d = drag;
    setDrag(null);
    if (!d) return;
    const p = toScene(px, py);
    const it: ShopItem | undefined = byId[d.id];
    const inRoom = p.y < sceneH;
    if (!it) return;
    if (it.cat === 'wallpaper' || it.cat === 'floor' || it.cat === 'bed') {
      if (!inRoom) return;
      const f = it.cat === 'wallpaper' ? 'wall' : it.cat;
      return setDraft({ ...draft, [f]: it.id });
    }
    const rest = placed.filter((x) => x.id !== d.id);
    if (!inRoom) return setDraft({ ...draft, items: rest }); // zrzucone na tackę: zabrane z pokoju
    if (!d.fromRoom && rest.length >= MAX) return toast(t('pg.decor.full', { n: MAX }));
    const m = ITEM_META[d.id] ?? { place: 'floor', sz: 0.2 };
    const s = Math.max(40, m.sz * h);
    const fy = room === 'bath' ? 0.64 : room === 'living' ? 0.62 : room === 'wardrobe' ? 0.5 : 0.6;
    // podłoga: podstawa w pasie podłogi; ściana: ponad podłogą
    const baseY = m.place === 'floor' ? Math.min(sceneH - 4, Math.max(fy * h + 6, p.y + s * 0.2)) : Math.min(fy * h - s / 2 - 4, Math.max(s / 2 + 4, p.y - s * 0.3));
    const x = Math.min(1, Math.max(0, p.x / w));
    const old = placed.find((q) => q.id === d.id);
    setDraft({ ...draft, items: [...rest, { id: d.id, x: Math.min(0.97, Math.max(0.03, x)), y: Math.min(1, Math.max(0, baseY / h)), flip: old?.flip ?? false }] });
  };
  const flip = (id: string) => setDraft({ ...draft, items: placed.map((q) => (q.id === id ? { ...q, flip: !q.flip } : q)) });

  const save = async () => {
    for (const id of unowned) {
      const it = byId[id];
      if (it.premium && !g.premium) return toast(t('pg.shop.premium'));
      if (it.level > g.pet_level.level) return toast(t('pg.shop.level_n', { n: it.level }));
    }
    setBusy(true);
    try {
      for (const id of unowned) await buyItem(id);
      const fresh = await get<PetGame>('/pet');
      const reset = (['wall', 'floor', 'bed'] as const).filter((f) => !draft[f]);
      await saveDecor(room, fresh.decor_version, { wall: draft.wall, floor: draft.floor, bed: draft.bed, items: placed, reset: [...reset] });
      toast(t('pg.decor.saved'));
      onClose();
    } catch (e) {
      const c = (e as ApiError).code;
      if (c === 'version_conflict') {
        const fresh = await get<PetGame>('/pet').catch(() => null);
        if (fresh) setData<PetGame>('/pet', () => fresh);
      }
      toast(c === 'not_enough_coins' ? t('pg.no_coins') : c === 'version_conflict' ? t('pg.decor.conflict') : c === 'premium_required' ? t('pg.shop.premium') : (e as ApiError).offline ? t('pg.offline') : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View ref={root} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} testID="decorator">
      {/* uchwyty ustawionych przedmiotów */}
      {placed.map((q) => {
        const b = itemBox(q, w, h);
        return <Handle hidden={q.id === drag?.id} key={q.id} id={q.id} box={b} onStart={(px, py) => begin(q.id, true, px, py)} onMove={move} onEnd={end} onTap={() => flip(q.id)} />;
      })}
      <View style={{ position: 'absolute', left: 8, right: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ flex: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, borderWidth: 2.4, borderColor: INK, backgroundColor: C.white }}>
          <Txt v="small" numberOfLines={3} style={{ fontSize: 12, lineHeight: 15 }}>{t('pg.decor.hint')}</Txt>
        </View>
        <Pressable onPress={onClose} testID="decor-cancel" accessibilityRole="button" style={btn(false)}><Txt v="small">{t('pg.wear.cancel')}</Txt></Pressable>
        <Pressable onPress={() => void save()} disabled={busy} testID="decor-save" accessibilityRole="button" style={[btn(true), { opacity: busy ? 0.5 : 1 }]}>
          <Txt v="small" color={C.white}>{cost ? t('pg.decor.buy_save', { n: cost }) : t('pg.decor.save')}</Txt>
        </Pressable>
      </View>
      {drag ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', width: ghostSize(drag.id), height: ghostSize(drag.id), transform: pos.getTranslateTransform(), opacity: 0.9 }}>
          <ShopIcon id={drag.id} slot={byId[drag.id]?.slot ?? ''} cat={byId[drag.id]?.cat ?? ''} size={ghostSize(drag.id)} />
        </Animated.View>
      ) : null}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: CHIPS_H, flexGrow: 0, backgroundColor: '#E9D8B8', borderTopWidth: 3, borderColor: INK }} contentContainerStyle={{ alignItems: 'center', gap: 6, paddingHorizontal: 8 }}>
          {tabs.map((k) => (
            <Pressable key={k} onPress={() => setTab(k)} testID={`dtab-${k}`} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}
              style={{ paddingHorizontal: 11, height: 28, justifyContent: 'center', borderRadius: 14, borderWidth: 2.4, borderColor: INK, backgroundColor: tab === k ? C.ink : C.white }}>
              <Txt v="small" color={tab === k ? C.white : C.ink}>{t(`pg.dtab.${k}` as Key)}</Txt>
            </Pressable>
          ))}
          {tab === 'wallpaper' || tab === 'floor' || tab === 'bed' ? (
            <Pressable onPress={() => setDraft({ ...draft, [tab === 'wallpaper' ? 'wall' : tab]: undefined })} testID="decor-default" accessibilityRole="button"
              style={{ paddingHorizontal: 11, height: 28, justifyContent: 'center', borderRadius: 14, borderWidth: 2.4, borderColor: INK, backgroundColor: C.butter }}>
              <Txt v="small">{t('pg.decor.default')}</Txt>
            </Pressable>
          ) : null}
        </ScrollView>
        <Tray locked={!!drag} color="#B98A5E">
          {items.map((it) => {
            const here = used.includes(it.id);
            return (
              <TraySlot key={it.id} id={it.id} testID={`decor-${it.id}`} label={t(`pet.item.${it.id}` as Key)} selected={here} dim={drag?.id === it.id}
                onStart={(id, px, py) => begin(id, false, px, py)} onMove={move} onEnd={end}>
                <ShopIcon id={it.id} slot={it.slot} cat={it.cat} size={46} />
                <Txt v="small" style={{ fontSize: 10, lineHeight: 12 }} color={!it.owned && ((it.premium && !g.premium) || it.level > g.pet_level.level) ? C.muted : C.ink}>
                  {it.owned ? '✓' : it.premium && !g.premium ? 'Premium' : it.level > g.pet_level.level ? t('pg.level', { n: it.level }) : `${it.price}`}
                </Txt>
              </TraySlot>
            );
          })}
        </Tray>
      </View>
    </View>
  );
}

const btn = (primary: boolean) => ({ paddingHorizontal: 10, height: 32, justifyContent: 'center' as const, borderRadius: 16, borderWidth: 2.4, borderColor: INK, backgroundColor: primary ? C.tomato : C.white });

function Handle({ id, hidden, box, onStart, onMove, onEnd, onTap }: { id: string; hidden?: boolean; box: { x: number; y: number; s: number }; onStart: (x: number, y: number) => void; onMove: (x: number, y: number) => void; onEnd: (x: number, y: number) => void; onTap: () => void }) {
  const cb = useRef({ onStart, onMove, onEnd, onTap });
  useEffect(() => {
    cb.current = { onStart, onMove, onEnd, onTap };
  });
  const st = useRef({ x: 0, y: 0, moved: false });
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        st.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, moved: false };
      },
      onPanResponderMove: (e) => {
        const s = st.current;
        if (!s.moved && Math.hypot(e.nativeEvent.pageX - s.x, e.nativeEvent.pageY - s.y) > 8) {
          s.moved = true;
          cb.current.onStart(s.x, s.y);
        }
        if (s.moved) cb.current.onMove(e.nativeEvent.pageX, e.nativeEvent.pageY);
      },
      onPanResponderRelease: (e) => (st.current.moved ? cb.current.onEnd(e.nativeEvent.pageX, e.nativeEvent.pageY) : cb.current.onTap()),
      onPanResponderTerminate: (e) => st.current.moved && cb.current.onEnd(e.nativeEvent.pageX, e.nativeEvent.pageY),
    }),
  );
  return (
    <View {...pan.panHandlers} testID={`handle-${id}`} accessibilityLabel={t(`pet.item.${id}` as Key)}
      style={{ position: 'absolute', left: box.x, top: box.y, width: box.s, height: box.s, borderRadius: 12, borderWidth: 2, borderColor: C.tomato, borderStyle: 'dashed', opacity: hidden ? 0 : 1 }} />
  );
}
