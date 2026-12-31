// Subtelne oznaczenia obecności drugiej osoby w grze zwierzaka:
//  - PartnerHand: miękki ślad palca drugiej osoby w tym samym pokoju (z tym, co trzyma), znika po puszczeniu,
//  - PresenceChip: „Ola jest tutaj” / „Ola: Kuchnia” (bez rankingów i liczników „kto więcej”),
//  - TogetherBurst: serduszka nad zwierzakiem przy wspólnej czynności,
//  - History: krótka historia wspólnej opieki.
import { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { get } from '@/api/client';
import { t, type Key } from '@/i18n';
import { Txt } from '@/ui/kit';
import { C } from '@/ui/theme';

import { INK } from './palette';
import { ShopToyArt } from './rooms/DecorArt';
import { ToyArt, TOYS, type ToyId } from './rooms/ToyArt';
import { ShopIcon } from './ShopIcon';
import type { PartnerHand } from './together';
import type { PetGame } from './api';

const ND = Platform.OS !== 'web';

function Held({ id, g }: { id: string; g: PetGame }) {
  if ((TOYS as string[]).includes(id)) return <ToyArt id={id as ToyId} size={34} />;
  if (id.startsWith('toy_')) return <ShopToyArt id={id} size={34} />;
  const it = g.catalog.find((x) => x.id === id);
  if (it) return <ShopIcon id={it.id} slot={it.slot} cat={it.cat} size={34} />;
  return null;
}

export function PartnerHandView({ hand, w, h, name, g }: { hand: PartnerHand | null; w: number; h: number; name: string; g: PetGame }) {
  const [op] = useState(() => new Animated.Value(0));
  const on = !!hand?.on;
  useEffect(() => {
    Animated.timing(op, { toValue: on ? 1 : 0, duration: on ? 120 : 520, useNativeDriver: ND }).start();
  }, [on, op]);
  if (!hand) return null;
  const x = hand.x * w;
  const y = hand.y * h;
  return (
    <Animated.View pointerEvents="none" testID="partner-hand" style={{ position: 'absolute', left: x - 22, top: y - 22, opacity: op, alignItems: 'center' }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#C9B6FF88', borderWidth: 2.4, borderColor: '#7A5CD6', alignItems: 'center', justifyContent: 'center' }}>
        {hand.hold ? <Held id={hand.hold} g={g} /> : <Txt v="label" color="#4B2FA8">{name.slice(0, 1).toUpperCase()}</Txt>}
      </View>
      <View style={{ marginTop: 2, paddingHorizontal: 6, borderRadius: 8, backgroundColor: '#FFFFFFCC' }}>
        <Txt v="small" style={{ fontSize: 10 }} color="#4B2FA8">{name}</Txt>
      </View>
    </Animated.View>
  );
}

export function PresenceChip({ name, room, here, doing, pet, onPress }: { name: string; room: string; here: boolean; doing: string; pet: string; onPress: () => void }) {
  const text = doing === 'decor' ? t('pg.live.decor', { name }) : here ? t('pg.live.here', { name }) : t(`pg.live.at.${room}` as Key, { name, pet });
  return (
    <Pressable onPress={onPress} testID="partner-chip" accessibilityRole="button" accessibilityLabel={text}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 2.2, borderColor: INK, backgroundColor: here ? '#E7DEFF' : C.white }}>
      <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#C9B6FF', borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center' }}>
        <Txt v="small" style={{ fontSize: 10, lineHeight: 12 }}>{name.slice(0, 1).toUpperCase()}</Txt>
      </View>
      <Txt v="small" numberOfLines={1} style={{ fontSize: 12, maxWidth: 220 }} testID="partner-chip-text">{text}</Txt>
    </Pressable>
  );
}

/** Serduszka wylatujące znad zwierzaka przy wspólnej czynności. */
export function TogetherBurst({ x, y, k }: { x: number; y: number; k: number }) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!k) return;
    a.setValue(0);
    Animated.timing(a, { toValue: 1, duration: 1600, useNativeDriver: ND }).start();
  }, [k, a]);
  if (!k) return null;
  return (
    <Animated.View pointerEvents="none" testID="together-burst" style={{ position: 'absolute', left: x - 60, top: y - 80, width: 120, height: 120, opacity: a.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }), transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [20, -30] }) }] }}>
      <Svg width={120} height={120} viewBox="0 0 120 120">
        {[[30, 70, 1], [60, 46, 1.4], [90, 72, 1], [46, 96, 0.7], [78, 100, 0.8]].map(([cx, cy, s], i) => (
          <Path key={i} d={`M ${cx} ${cy + 9 * s} C ${cx - 14 * s} ${cy - 2 * s} ${cx - 8 * s} ${cy - 14 * s} ${cx} ${cy - 6 * s} C ${cx + 8 * s} ${cy - 14 * s} ${cx + 14 * s} ${cy - 2 * s} ${cx} ${cy + 9 * s} Z`} fill={i % 2 ? '#FF7A8A' : '#FF402D'} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        ))}
      </Svg>
    </Animated.View>
  );
}

type Ev = { kind: string; data: Record<string, unknown>; user_id: string | null; at: string };
const KNOWN = new Set(['fed', 'bought', 'cooked', 'sleep', 'wake', 'bath', 'play', 'buy', 'look_propose', 'look_accept', 'trick_mastered', 'adopted', 'level', 'decor', 'together', 'grow']);

function when(at: string) {
  const d = new Date(at);
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 1) return t('pg.hist.now');
  if (min < 60) return t('pg.hist.min', { n: min });
  if (min < 60 * 24) return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toLocaleDateString();
}

function detail(e: Ev, species: string) {
  const d = e.data ?? {};
  if (e.kind === 'grow' && d.stage) return t(`pg.stage.${species}.${d.stage}` as Key);
  if (e.kind === 'fed' && d.food) return t(`food.${d.food}` as Key);
  if (e.kind === 'cooked' && d.recipe) return t(`food.${d.recipe}` as Key);
  if (e.kind === 'bought' && d.food) return t(`food.${d.food}` as Key);
  if (e.kind === 'buy' && d.item) return t(`pet.item.${d.item}` as Key);
  if (e.kind === 'trick_mastered' && d.trick) return t(`pg.trick.${d.trick}` as Key);
  if (e.kind === 'decor' && d.room) return t(`pg.room.${d.room}` as Key);
  if (e.kind === 'level' && d.level) return t('pg.level', { n: Number(d.level) });
  if (e.kind === 'together' && d.kind) return t(`pg.hist.tg.${d.kind}` as Key);
  if ((e.kind === 'look_propose' || e.kind === 'look_accept') && d.name) return String(d.name);
  if (e.kind === 'wake' && d.min) return t('pg.hist.slept', { n: Number(d.min) });
  return '';
}

export function History({ me, partnerName, petName, species, onClose }: { me: string; partnerName?: string; petName: string; species: string; onClose: () => void }) {
  const [rows, setRows] = useState<Ev[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    get<{ events: Ev[] }>('/pet/events').then((r) => setRows(r.events.filter((e) => KNOWN.has(e.kind))), () => setFailed(true));
  }, []);
  return (
    <View testID="pet-history" style={{ position: 'absolute', left: 10, right: 10, top: 8, bottom: 8, borderRadius: 22, borderWidth: 3, borderColor: INK, backgroundColor: C.cream, padding: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt v="title" style={{ flex: 1 }}>{t('pg.hist.title')}</Txt>
        <Pressable onPress={onClose} testID="history-close" accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={12}>
          <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M 5 5 L 19 19 M 19 5 L 5 19" stroke={INK} strokeWidth={3} strokeLinecap="round" /></Svg>
        </Pressable>
      </View>
      {failed ? <Txt v="small" color={C.muted}>{t('pg.offline')}</Txt> : null}
      {rows && !rows.length ? <Txt v="small" color={C.muted}>{t('pg.hist.empty', { pet: petName })}</Txt> : null}
      <ScrollView contentContainerStyle={{ gap: 6, paddingBottom: 10 }}>
        {(rows ?? []).map((e, i) => {
          const who = e.user_id == null ? petName : e.user_id === me ? t('pg.hist.you') : partnerName ?? t('pg.hist.other');
          const extra = detail(e, species);
          return (
            <View key={i} testID={`hist-${e.kind}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14, borderWidth: 2, borderColor: '#E3D9C2', backgroundColor: C.white }}>
              <Svg width={22} height={22} viewBox="0 0 24 24">
                <Circle cx={12} cy={12} r={9} fill={e.kind === 'together' ? '#FF7A8A' : e.kind === 'grow' ? '#FFB547' : e.user_id === me ? C.butter : e.user_id ? '#C9B6FF' : '#BFE3C5'} stroke={INK} strokeWidth={2} />
              </Svg>
              <View style={{ flex: 1 }}>
                <Txt v="small" numberOfLines={2}>
                  <Txt v="label" style={{ fontSize: 13 }}>{who}</Txt>
                  {' · '}
                  {t(`pg.hist.k.${e.kind}` as Key, { pet: petName })}
                  {extra ? `: ${extra}` : ''}
                </Txt>
              </View>
              <Txt v="small" color={C.muted} style={{ fontSize: 11 }}>{when(e.at)}</Txt>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
