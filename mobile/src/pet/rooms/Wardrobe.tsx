// Garderoba: zwierzak przed lustrem. Ubranie bierze się z tacki i przeciąga na właściwą część ciała
// (czapka na głowę, okulary na oczy, buty na łapy...). Upuszczone obok wraca na tackę z podpowiedzią.
// Rzecz jeszcze nie kupiona zostaje przymierzona tylko na podglądzie — z paskiem „Kup” albo „Zdejmij”.
// Stylizacje: losowanie, zapis, propozycja dla drugiej osoby, ulubione.
import * as Haptics from 'expo-haptics';
import { sfx } from '../sfx';
import { useRef, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { ApiError } from '@/api/client';
import { t, type Key } from '@/i18n';
import { Txt, toast } from '@/ui/kit';
import { C } from '@/ui/theme';

import { buyItem, deleteLook, favLook, saveLook, wear, wearLook, WEAR_SLOTS, type PetGame, type ShopItem, type WearSlot } from '../api';
import type { PetBrain } from '../brain';
import { headBox } from '../geometry';
import { INK } from '../palette';
import { PetRig } from '../PetRig';
import { PetStage } from '../PetStage';
import { ShopIcon } from '../ShopIcon';
import type { Pose } from '../types';
import { Floor, SW } from './common';
import { FloorSkin, Wallpaper } from './DecorArt';
import { DecorLayer } from './DecorLayer';
import { Tray, TraySlot, TRAY_H } from './Tray';

const hap = (k: 'light' | 'ok' | 'warn') => {
  if (Platform.OS === 'web') return;
  if (k === 'light') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  else void Haptics.notificationAsync(k === 'ok' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
};

export const WEAR_TABS = ['head', 'face', 'body', 'costume', 'neck', 'bow', 'feet', 'back', 'aura'] as const;
type Tab = (typeof WEAR_TABS)[number];
const tabOf = (it: ShopItem): Tab => (it.id.startsWith('costume_') ? 'costume' : (it.slot as Tab));
const CHIPS_H = 40;
// losowanie stylizacji: każda część ciała z szansą 60%
const pickSome = (pool: ShopItem[]) => (pool.length && Math.random() < 0.6 ? pool[Math.floor(Math.random() * pool.length)].id : null);
const BAR_H = 44;

export function Wardrobe({ g, brain, pose, w, h, me, onPetted, onTapPet }: {
  g: PetGame; brain: PetBrain; pose: Pose; w: number; h: number; me: string; onPetted: (z: string) => void; onTapPet: () => void;
}) {
  const [tab, setTab] = useState<Tab>('head');
  const [preview, setPreview] = useState<Partial<Record<WearSlot, string | null>>>({});
  const [drag, setDrag] = useState<ShopItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [pos] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  // podpowiedź w dymku nad zwierzakiem (nie zasłania tacki jak toast)
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = (m: string) => {
    setHint(m);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(null), 2400);
  };
  const scene = useRef<React.ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });

  const sceneH = h - TRAY_H - CHIPS_H - BAR_H;
  const floorY = sceneH * 0.74;
  const size = Math.min(w * 0.7, sceneH * 0.9);
  const petLeft = w * 0.32 - size / 2;
  const petTop = sceneH * 0.97 - size * 0.95;
  const mirror = { x: w * 0.58, y: sceneH * 0.05, w: w * 0.38, h: floorY - sceneH * 0.05 + 2 }; // stoi na podłodze

  const items = g.catalog.filter((it) => WEAR_SLOTS.includes(it.slot as WearSlot) && tabOf(it) === tab);
  const byId = Object.fromEntries(g.catalog.map((it) => [it.id, it]));
  const outfit: Record<string, string> = { ...g.outfit };
  for (const [s, v] of Object.entries(preview)) {
    if (v) outfit[s] = v;
    else delete outfit[s];
  }
  const tryOn = Object.entries(preview).filter(([, v]) => v && !byId[v]?.owned) as [WearSlot, string][];

  // strefy ciała w układzie rigu (siedzący zwierzak przodem)
  const hb = headBox(g.species!, g.stage);
  const hd = hb.head;
  const zones: Record<WearSlot, { x: number; y: number }> = {
    head: { x: 150, y: hd.y1 + (hd.y2 - hd.y1) * 0.12 },
    face: { x: 150, y: hd.y1 + (hd.y2 - hd.y1) * 0.5 },
    bow: { x: hd.x2 - 22, y: hd.y1 + 12 },
    neck: { x: 150, y: hb.neckY + 4 },
    body: { x: 150, y: hb.neckY + (284 - hb.neckY) * 0.42 },
    back: { x: 150, y: hb.neckY + (284 - hb.neckY) * 0.3 },
    feet: { x: 150, y: 276 },
    aura: { x: 150, y: 170 }, // efekt: wystarczy upuścić na zwierzaka
  };
  const toRig = (x: number, y: number) => ({ x: ((x - petLeft) / size) * 300, y: ((y - petTop) / size) * 300 });
  const toScene = (px: number, py: number) => ({ x: px - origin.current.x, y: py - origin.current.y });

  const startDrag = (id: string, px: number, py: number) => {
    if (busy) return;
    scene.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
      const p = toScene(px, py);
      pos.setValue({ x: p.x - 32, y: p.y - 60 });
      setDrag(byId[id] ?? null);
      brain.set({ interaction: 'none' });
      hap('light');
    });
  };
  const moveDrag = (px: number, py: number) => {
    const p = toScene(px, py);
    pos.setValue({ x: p.x - 32, y: p.y - 60 });
    const r = toRig(p.x, p.y - 28);
    brain.set({ focus: { x: Math.max(-1, Math.min(1, (r.x - 150) / 150)), y: Math.max(-1, Math.min(1, (r.y - 150) / 150)) } });
  };
  const endDrag = (px: number, py: number) => {
    brain.set({ focus: null });
    const it = drag;
    setDrag(null);
    if (!it) return;
    const p = toScene(px, py);
    const r = toRig(p.x, p.y - 28);
    const slot = it.slot as WearSlot;
    const onPet = r.x > 20 && r.x < 280 && r.y > hd.y1 - 50 && r.y < 300;
    if (!onPet) return;
    // najbliższa strefa ciała; tułów i grzbiet to ta sama okolica
    const near = (Object.keys(zones) as WearSlot[]).reduce((a, k) => (Math.hypot(r.x - zones[k].x, r.y - zones[k].y) < Math.hypot(r.x - zones[a].x, r.y - zones[a].y) ? k : a), 'head' as WearSlot);
    const okZone = near === slot || slot === 'aura' || (['body', 'back'].includes(near) && ['body', 'back'].includes(slot)) || Math.hypot(r.x - zones[slot].x, r.y - zones[slot].y) < 46;
    if (!okZone) {
      brain.play('head_tilt');
      hap('warn');
      say(t(`pg.wear.where.${slot}` as Key, { name: g.name }));
      return;
    }
    void put(it);
  };

  const put = async (it: ShopItem) => {
    const slot = it.slot as WearSlot;
    hap('ok');
    sfx('ok');
    brain.play(g.species === 'dog' ? 'wag' : 'slow_blink');
    if (!it.owned) {
      setPreview((pr) => ({ ...pr, [slot]: it.id })); // przymiarka: tylko na podglądzie
      return;
    }
    setPreview((pr) => {
      const n = { ...pr };
      delete n[slot];
      return n;
    });
    await run(() => wear({ [slot]: it.id }));
  };
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await f();
      return true;
    } catch (e) {
      const c = (e as ApiError).code;
      toast(c === 'not_enough_coins' ? t('pg.no_coins') : c === 'premium_required' ? t('pg.shop.premium') : c === 'level_required' ? t('pg.shop.level') : c === 'looks_full' ? t('pg.look.full') : (e as ApiError).offline ? t('pg.offline') : t('common.error'));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const takeOff = (slot: WearSlot) => {
    if (preview[slot] && !byId[preview[slot]!]?.owned) {
      setPreview((pr) => {
        const n = { ...pr };
        delete n[slot];
        return n;
      });
      return;
    }
    void run(() => wear({ [slot]: null }));
  };
  const buyTryOn = async () => {
    for (const [slot, id] of tryOn) {
      const it = byId[id];
      if (it.premium && !g.premium) return toast(t('pg.shop.premium'));
      if (it.level > g.pet_level.level) return toast(t('pg.shop.level_n', { n: it.level }));
      const ok = await run(async () => {
        await buyItem(id);
        await wear({ [slot]: id });
      });
      if (!ok) return;
    }
    setPreview({});
    brain.play('dance');
    hap('ok');
    sfx('coin');
  };
  const random = () => {
    const owned = g.catalog.filter((it) => it.owned && WEAR_SLOTS.includes(it.slot as WearSlot));
    const o: Record<string, string | null> = {};
    for (const s of WEAR_SLOTS) {
      const pool = owned.filter((it) => it.slot === s);
      o[s] = pickSome(pool);
    }
    if (!owned.length) return toast(t('pg.wear.none_owned'));
    setPreview({});
    brain.play('dance');
    void run(() => wear(o, true));
  };
  const save = (propose: boolean) => {
    const real = Object.fromEntries(Object.entries(g.outfit).filter(([, v]) => v));
    if (!Object.keys(real).length) return toast(t('pg.look.empty'));
    void run(async () => {
      await saveLook(t('pg.look.default', { n: g.looks.length + 1 }), real, propose);
      toast(t(propose ? 'pg.look.proposed' : 'pg.look.saved'));
    });
  };

  const worn = WEAR_SLOTS.filter((s) => outfit[s]);
  const tryCost = tryOn.reduce((a, [, id]) => a + (byId[id]?.price ?? 0), 0);
  const proposals = g.looks.filter((l) => l.propose && l.by !== me).length;

  return (
    <View style={{ width: w, height: h }}>
      <View ref={scene} style={{ width: w, height: sceneH }}>
        <WardrobeArt w={w} h={sceneH} floorY={floorY} mirror={mirror} wall={g.decor?.wardrobe?.wall} floor={g.decor?.wardrobe?.floor} />
        {/* odbicie w lustrze: ta sama poza, odwrócona */}
        <View pointerEvents="none" style={{ position: 'absolute', left: mirror.x + 8, top: mirror.y + 8, width: mirror.w - 16, height: mirror.h - 16, borderRadius: (mirror.w - 16) / 2, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', left: (mirror.w - 16) / 2 - size * 0.36, top: mirror.h - 16 - size * 0.64, width: size * 0.72, height: size * 0.72, transform: [{ scaleX: -1 }], opacity: 0.75 }}>
            <PetRig species={g.species!} pose={pose} look={g.look} stage={g.stage} outfit={outfit} size={size * 0.72} name={g.name} />
          </View>
          <View style={{ position: 'absolute', inset: 0, backgroundColor: '#DDEFF7', opacity: 0.22 }} />
        </View>
        <DecorLayer items={g.decor?.wardrobe?.items} w={w} h={h} />
        <PetStage brain={brain} pose={pose} species={g.species!} look={g.look} stage={g.stage} outfit={outfit} hygiene={g.needs.hygiene} size={size} left={petLeft} top={petTop} liftable={false} onPetted={onPetted} onTap={onTapPet} />
        {/* punkty stref ciała (dla czytników ekranu i testów) */}
        {WEAR_SLOTS.map((s) => (
          <View key={s} pointerEvents="none" testID={`zone-${s}`} style={{ position: 'absolute', left: petLeft + (zones[s].x / 300) * size - 2, top: petTop + (zones[s].y / 300) * size - 2, width: 4, height: 4 }} />
        ))}
        {/* założone rzeczy: stuknięcie zdejmuje */}
        <View style={{ position: 'absolute', left: 8, top: 8, gap: 6 }}>
          {worn.map((s) => (
            <Pressable key={s} onPress={() => takeOff(s)} testID={`worn-${s}`} accessibilityRole="button" accessibilityLabel={t('pg.wear.take_off', { item: t(`pet.item.${outfit[s]}` as Key) })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingLeft: 2, paddingRight: 8, height: 34, borderRadius: 17, borderWidth: 2.4, borderColor: INK, backgroundColor: byId[outfit[s]]?.owned ? C.white : C.butter }}>
              <ShopIcon id={outfit[s]} slot={s} cat={byId[outfit[s]]?.cat ?? ''} size={30} />
              <Txt v="small">✕</Txt>
            </Pressable>
          ))}
        </View>
        {hint ? (
          <View pointerEvents="none" testID="wear-hint" style={{ position: 'absolute', left: Math.max(8, petLeft + size * 0.1), top: Math.max(8, petTop + (hd.y1 / 300) * size - 54), maxWidth: w * 0.6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 2.4, borderColor: INK, backgroundColor: C.white }}>
            <Txt v="small">{hint}</Txt>
          </View>
        ) : null}
        {drag ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', width: 64, height: 64, transform: pos.getTranslateTransform() }}>
            <ShopIcon id={drag.id} slot={drag.slot} cat={drag.cat} size={64} />
          </Animated.View>
        ) : null}
        {sheet ? <LooksSheet g={g} me={me} onClose={() => setSheet(false)} run={run} onWear={() => brain.play('dance')} /> : null}
      </View>
      {/* pasek akcji: przymiarka albo stylizacje */}
      <View style={{ height: BAR_H, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, backgroundColor: C.cream, borderTopWidth: 3, borderColor: INK }}>
        {tryOn.length ? (
          <>
            <Txt v="small" style={{ flex: 1 }} numberOfLines={2}>{t('pg.wear.trying', { item: tryOn.map(([, id]) => t(`pet.item.${id}` as Key)).join(', ') })}</Txt>
            <Btn label={t('pg.wear.buy', { n: tryCost })} onPress={() => void buyTryOn()} testID="wear-buy" primary disabled={busy} />
            <Btn label={t('pg.wear.cancel')} onPress={() => setPreview({})} testID="wear-cancel" />
          </>
        ) : (
          <>
            <Btn label={t('pg.wear.random')} onPress={random} testID="wear-random" disabled={busy} />
            <Btn label={t('pg.look.save')} onPress={() => save(false)} testID="look-save" disabled={busy} />
            <Btn label={t('pg.look.propose')} onPress={() => save(true)} testID="look-propose" disabled={busy} />
            <Btn label={`${t('pg.look.list')}${proposals ? ` · ${proposals}` : ''}`} onPress={() => setSheet((s) => !s)} testID="look-list" primary={proposals > 0} />
          </>
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: CHIPS_H, flexGrow: 0, backgroundColor: '#E9D8B8' }} contentContainerStyle={{ alignItems: 'center', gap: 6, paddingHorizontal: 8 }}>
        {WEAR_TABS.map((k) => (
          <Pressable key={k} onPress={() => setTab(k)} testID={`wtab-${k}`} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}
            style={{ paddingHorizontal: 11, height: 28, justifyContent: 'center', borderRadius: 14, borderWidth: 2.4, borderColor: INK, backgroundColor: tab === k ? C.ink : C.white }}>
            <Txt v="small" color={tab === k ? C.white : C.ink}>{t(`pg.wtab.${k}` as Key)}</Txt>
          </Pressable>
        ))}
      </ScrollView>
      <Tray locked={!!drag} color="#B98A5E">
        {items.map((it) => {
          const locked = (it.premium && !g.premium && !it.owned) || (it.level > g.pet_level.level && !it.owned);
          return (
            <TraySlot key={it.id} id={it.id} testID={`wear-${it.id}`} label={t(`pet.item.${it.id}` as Key)} dim={drag?.id === it.id} selected={outfit[it.slot] === it.id} onStart={startDrag} onMove={moveDrag} onEnd={endDrag}>
              <ShopIcon id={it.id} slot={it.slot} cat={it.cat} size={46} />
              <Txt v="small" style={{ fontSize: 10, lineHeight: 12 }} color={locked ? C.muted : C.ink}>
                {it.owned ? '✓' : it.premium && !g.premium ? 'Premium' : it.level > g.pet_level.level ? t('pg.level', { n: it.level }) : `${it.price}`}
              </Txt>
            </TraySlot>
          );
        })}
      </Tray>
    </View>
  );
}

function Btn({ label, onPress, testID, primary, disabled }: { label: string; onPress: () => void; testID: string; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} testID={testID} accessibilityRole="button"
      style={{ paddingHorizontal: 10, height: 32, justifyContent: 'center', borderRadius: 16, borderWidth: 2.4, borderColor: INK, backgroundColor: primary ? C.tomato : C.white, opacity: disabled ? 0.5 : 1 }}>
      <Txt v="small" color={primary ? C.white : C.ink} numberOfLines={1}>{label}</Txt>
    </Pressable>
  );
}

function LooksSheet({ g, me, onClose, run, onWear }: { g: PetGame; me: string; onClose: () => void; run: (f: () => Promise<unknown>) => Promise<boolean>; onWear: () => void }) {
  const looks = [...g.looks].sort((a, b) => Number(b.propose && b.by !== me) - Number(a.propose && a.by !== me) || Number(b.fav) - Number(a.fav));
  const byId = Object.fromEntries(g.catalog.map((it) => [it.id, it]));
  return (
    <View style={{ position: 'absolute', left: 8, right: 8, top: 8, bottom: 8, borderRadius: 20, borderWidth: 3, borderColor: INK, backgroundColor: C.cream, padding: 10, gap: 8 }} testID="looks-sheet">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt v="title" style={{ flex: 1 }}>{t('pg.look.list')}</Txt>
        <Pressable onPress={onClose} testID="looks-close" accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={10}><Txt v="title">✕</Txt></Pressable>
      </View>
      {!looks.length ? <Txt v="small" color={C.muted}>{t('pg.look.none')}</Txt> : null}
      <ScrollView contentContainerStyle={{ gap: 8 }}>
        {looks.map((l) => {
          const from = l.propose && l.by !== me;
          return (
            <View key={l.id} testID={`look-${l.id}`} style={{ borderRadius: 14, borderWidth: 2.4, borderColor: INK, backgroundColor: from ? C.butter : C.white, padding: 8, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Txt v="label" style={{ flex: 1 }} numberOfLines={1}>{l.name}{from ? ` · ${t('pg.look.from_other')}` : l.propose ? ` · ${t('pg.look.waiting')}` : ''}</Txt>
                <Pressable onPress={() => void run(() => favLook(l.id, !l.fav))} testID={`look-fav-${l.id}`} accessibilityRole="button" accessibilityLabel={t('pg.look.fav')} hitSlop={8}>
                  <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M 12 2 l 3 6.5 l 7 0.8 l -5.2 4.8 l 1.5 7 l -6.3 -3.6 l -6.3 3.6 l 1.5 -7 l -5.2 -4.8 l 7 -0.8 Z" fill={l.fav ? '#F6C945' : 'none'} stroke={INK} strokeWidth={2} strokeLinejoin="round" /></Svg>
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                {Object.entries(l.outfit).map(([s, id]) => <ShopIcon key={s} id={id} slot={s} cat={byId[id]?.cat ?? ''} size={34} />)}
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Btn label={from ? t('pg.look.accept') : t('pg.look.wear')} primary onPress={() => void run(async () => { await wearLook(l.id); onWear(); onClose(); })} testID={`look-wear-${l.id}`} />
                <Btn label={t('pg.look.delete')} onPress={() => void run(() => deleteLook(l.id))} testID={`look-del-${l.id}`} />
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function WardrobeArt({ w, h, floorY, mirror, wall, floor }: { w: number; h: number; floorY: number; mirror: { x: number; y: number; w: number; h: number }; wall?: string; floor?: string }) {
  const m = mirror;
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      <Rect x={0} y={0} width={w} height={floorY} fill="#F7E6EC" />
      {Array.from({ length: Math.ceil(w / 26) + 1 }, (_, i) => <Path key={i} d={`M ${i * 26} 0 V ${floorY}`} stroke="#F0D6DF" strokeWidth={8} />)}
      {wall ? <Wallpaper id={wall} w={w} h={floorY} /> : null}
      {/* drążek z wieszakami */}
      <Rect x={w * 0.03} y={h * 0.08} width={w * 0.48} height={7} rx={3} fill="#A9AFB8" stroke={INK} strokeWidth={2.4} />
      {[0.08, 0.2, 0.32, 0.44].map((k, i) => (
        <G key={k}>
          <Path d={`M ${w * k + 14} ${h * 0.08 + 6} v 8 l -16 12 h 32 l -16 -12`} stroke={INK} strokeWidth={2.2} fill="none" strokeLinejoin="round" />
          <Path d={`M ${w * k - 4} ${h * 0.08 + 26} h 36 l 4 ${h * 0.18} h -44 Z`} fill={['#9ED3F2', '#FFB3C1', '#F6C945', '#B5E3A8'][i]} stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
        </G>
      ))}
      {/* lustro w ramie */}
      <Ellipse cx={m.x + m.w / 2} cy={m.y + m.h / 2} rx={m.w / 2} ry={m.h / 2} fill="#F6C945" stroke={INK} strokeWidth={SW} />
      <Ellipse cx={m.x + m.w / 2} cy={m.y + m.h / 2} rx={m.w / 2 - 8} ry={m.h / 2 - 8} fill="#EAF6FB" stroke={INK} strokeWidth={2.4} />
      <Path d={`M ${m.x + m.w * 0.26} ${m.y + m.h * 0.2} l ${m.w * 0.16} ${-m.h * 0.06} M ${m.x + m.w * 0.24} ${m.y + m.h * 0.3} l ${m.w * 0.24} ${-m.h * 0.1}`} stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" />
      <Circle cx={m.x + m.w / 2} cy={m.y + 4} r={6} fill="#F6C945" stroke={INK} strokeWidth={2.4} />
      {floor ? <FloorSkin id={floor} w={w} y={floorY} h={h - floorY} /> : <Floor w={w} y={floorY} h={h - floorY} color="#E3C29A" line="#CDA678" />}
      <Ellipse cx={w * 0.3} cy={h * 0.95} rx={w * 0.24} ry={h * 0.04} fill="#FFD3D1" stroke={INK} strokeWidth={SW - 0.8} />
    </Svg>
  );
}
