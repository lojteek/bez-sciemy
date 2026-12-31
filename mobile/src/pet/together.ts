// Wspólna opieka na żywo (dwa telefony): w którym pokoju jest druga osoba, podgląd jej palca i tego, co trzyma,
// blokady używanych zabawek, rzut zabawki na drugi telefon, wspólne czynności oraz kolejka opieki bez internetu.
// Stan gry trzyma serwer (REST); tu są tylko lekkie sygnały WS — palec max ~12/s, rzut jako jedno zdarzenie.
import { useEffect, useSyncExternalStore } from 'react';

import { post } from '@/api/client';
import { onLive, send } from '@/api/live';
import { invalidate } from '@/api/query';
import { cache } from '@/lib/store';

import type { Room } from './behaviors';

export type Doing = '' | 'feed' | 'cook' | 'bath' | 'brush' | 'play' | 'decor' | 'dress' | 'train' | 'sleep' | 'pet' | 'game' | 'garden';
export type PartnerHand = { x: number; y: number; on: boolean; hold: string | null; t: number };
export type ThrowMsg = { from: string; toy: string; x: number; y: number; vx: number; vy: number; to_partner: boolean };
type State = { rooms: Record<string, { room: Room | null; doing: string }>; hand: PartnerHand | null; locks: Record<string, string>; queued: number };

let me: string | null = null;
let mine: { room: Room | null; doing: Doing } = { room: null, doing: '' };
let hold: string | null = null;
let state: State = { rooms: {}, hand: null, locks: {}, queued: 0 };
const subs = new Set<() => void>();
const throwSubs = new Set<(m: ThrowMsg) => void>();
const togetherSubs = new Set<(kind: string) => void>();
const lockDenied = new Set<(item: string, by: string) => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};

// ---------- zdarzenia z serwera
onLive((e) => {
  const d = e.data as Record<string, unknown>;
  if (e.type === 'hello') {
    const pet = (d.pet ?? {}) as { rooms?: State['rooms']; locks?: State['locks'] };
    set({ rooms: pet.rooms ?? {}, locks: pet.locks ?? {}, hand: null });
    // ponowne połączenie: przypomnij serwerowi swój pokój i wyślij opiekę zebraną bez internetu
    if (mine.room) send({ t: 'pet_room', room: mine.room, doing: mine.doing });
    void flushQueue();
  } else if (e.type === 'pet.room') {
    const u = String(d.user_id);
    const rooms = { ...state.rooms };
    if (d.room) rooms[u] = { room: d.room as Room, doing: String(d.doing ?? '') };
    else delete rooms[u];
    set({ rooms, hand: u !== me && (!d.room || d.room !== mine.room) ? null : state.hand });
  } else if (e.type === 'pet.hand' && d.from !== me) {
    set({ hand: { x: Number(d.x), y: Number(d.y), on: !!d.on, hold: (d.hold as string) ?? null, t: Date.now() } });
  } else if (e.type === 'pet.lock') {
    const item = String(d.item);
    if (d.denied) {
      lockDenied.forEach((f) => f(item, String(d.by)));
      set({ locks: { ...state.locks, [item]: String(d.by) } });
      return;
    }
    const locks = { ...state.locks };
    if (d.on) locks[item] = String(d.by);
    else delete locks[item];
    set({ locks });
  } else if (e.type === 'pet.throw' && d.from !== me) {
    throwSubs.forEach((f) => f(d as unknown as ThrowMsg));
  } else if (e.type === 'pet.together') {
    togetherSubs.forEach((f) => f(String(d.kind)));
  } else if (e.type === 'presence' && d.user_id !== me && !d.here) {
    const rooms = { ...state.rooms };
    delete rooms[String(d.user_id)];
    set({ rooms, hand: null });
  }
});

let lastHand = 0;
const lastAct: Record<string, number> = {};
export const petLive = {
  /** Pozycja palca znormalizowana do sceny (0..1). Puszczenie wysyła się zawsze, ruch najwyżej ~12/s. */
  hand(x: number, y: number, on: boolean) {
    const now = Date.now();
    if (on && now - lastHand < 85) return;
    lastHand = now;
    send({ t: 'pet_hand', x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, on, hold: on ? hold : null });
  },
  /** Co trzyma palec (przedmiot z tacki, zabawka) — widać to na drugim telefonie. */
  setHold(id: string | null) {
    hold = id;
  },
  /** Kto (poza mną) trzyma ten przedmiot; null = wolny. */
  heldBy(item: string) {
    const by = state.locks[item];
    return by && by !== me ? by : null;
  },
  lock(item: string, on: boolean) {
    send({ t: 'pet_lock', item, on });
  },
  throw(m: Omit<ThrowMsg, 'from'>) {
    send({ t: 'pet_throw', ...m });
  },
  /** Głaskanie / kąpiel / czesanie / gotowanie / zabawa: serwer szuka tej samej czynności drugiej osoby. */
  act(kind: 'pet' | 'bath' | 'brush' | 'cook' | 'play') {
    const now = Date.now();
    if (now - (lastAct[kind] ?? 0) < 900) return;
    lastAct[kind] = now;
    send({ t: 'pet_act', kind });
  },
  onThrow(f: (m: ThrowMsg) => void) {
    throwSubs.add(f);
    return () => void throwSubs.delete(f);
  },
  onTogether(f: (kind: string) => void) {
    togetherSubs.add(f);
    return () => void togetherSubs.delete(f);
  },
  onLockDenied(f: (item: string, by: string) => void) {
    lockDenied.add(f);
    return () => void lockDenied.delete(f);
  },
};

/** Zgłasza mój pokój i czynność; zwraca stan drugiej osoby (pokój, palec, blokady). */
export function usePetLive(myId: string, room: Room, doing: Doing) {
  useEffect(() => {
    me = myId;
  }, [myId]);
  useEffect(() => {
    mine = { room, doing };
    send({ t: 'pet_room', room, doing });
  }, [room, doing]);
  useEffect(
    () => () => {
      mine = { room: null, doing: '' };
      send({ t: 'pet_room', room: null });
      set({ hand: null });
    },
    [],
  );
  const s = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => state,
  );
  const partnerId = Object.keys(s.rooms).find((k) => k !== myId) ?? null;
  const partner = partnerId ? s.rooms[partnerId] : null;
  return { partner, hand: partner && partner.room === room ? s.hand : null, locks: s.locks, queued: s.queued };
}

// ---------- opieka bez internetu: kolejka z kluczami idempotencji (powtórzenie nie liczy się podwójnie)
type Queued = { kind: string; idem: string; [k: string]: unknown };
const QKEY = 'pet.queue';
let flushing = false;
export async function enqueueCare(body: Queued) {
  const q = ((await cache.get<Queued[]>(QKEY)) ?? []).slice(-40);
  q.push(body);
  await cache.set(QKEY, q);
  set({ queued: q.length });
}
export async function flushQueue() {
  if (flushing) return;
  flushing = true;
  try {
    let q = (await cache.get<Queued[]>(QKEY)) ?? [];
    while (q.length) {
      try {
        await post('/pet/care', q[0]);
      } catch (e) {
        if ((e as { offline?: boolean }).offline) break; // nadal bez sieci — spróbujemy po kolejnym połączeniu
        // odrzucone przez serwer (np. zwierzak śpi) — nie ponawiamy w nieskończoność
      }
      q = q.slice(1);
      await cache.set(QKEY, q);
    }
    set({ queued: q.length });
    invalidate(['/pet']);
  } finally {
    flushing = false;
  }
}
void cache.get<Queued[]>(QKEY).then((q) => q?.length && set({ queued: q.length }));
// sieć mogła wrócić bez zerwania WebSocketu (krótki zanik): ponawiamy kolejkę co kilkanaście sekund
setInterval(() => {
  if (state.queued) void flushQueue();
}, 12000);
