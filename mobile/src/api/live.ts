// Połączenie WebSocket z auto-ponawianiem; zdarzenia unieważniają cache i trafiają do słuchaczy.
import { AppState } from 'react-native';
import { useEffect, useRef, useSyncExternalStore } from 'react';

import { get, hasSession, wsUrl } from './client';
import { invalidate } from './query';

export type LiveEvent = { type: string; data: Record<string, unknown> };
type L = (e: LiveEvent) => void;

let ws: WebSocket | null = null;
let status: 'off' | 'connecting' | 'on' = 'off';
let retry = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let ping: ReturnType<typeof setInterval> | null = null;
let partnerOnline = false;
let myId: string | null = null;
let clockSkew = 0;
/** Czas serwera (ms) — do odliczania rund i Refleksu. */
export const serverNow = () => Date.now() + clockSkew;
export const setMe = (id: string | null) => (myId = id);
const listeners = new Set<L>();
const statusSubs = new Set<() => void>();

const setStatus = (s: typeof status) => {
  status = s;
  statusSubs.forEach((f) => f());
};

// Mapowanie zdarzeń -> klucze cache do odświeżenia
const INVALIDATE: Record<string, string[]> = {
  mood: ['/mood', '/today'],
  reaction: ['/reactions', '/today'],
  daily: ['/daily', '/today'],
  game: ['/games', '/today'],
  couple: ['/couple', '/today', '/me'],
  couple_ended: ['/'],
  paired: ['/couple', '/today', '/me'],
  profile: ['/couple', '/today'],
  forbidden: ['/forbidden'],
  notification: ['/notifications'],
  pet: ['/pet', '/today'],
  space: ['/space'],
  widget: ['/widgets'],
  premium: ['/premium', '/today', '/games/catalog'],
  challenge30: ['/challenge30'],
  mission: ['/mission'],
  duet: ['/duet'],
  makeup: ['/makeup'],
  distance: ['/distance'],
  thought: ['/thought', '/today'],
  garden: ['/garden', '/pet'],
  eat: ['/eat'],
};

export function onLive(f: L) {
  listeners.add(f);
  return () => void listeners.delete(f);
}

export function send(msg: Record<string, unknown>) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(msg));
    return true;
  }
  return false;
}

export async function connect() {
  if (!hasSession() || status !== 'off') return;
  setStatus('connecting');
  try {
    const { ticket } = await get<{ ticket: string }>('/ws/ticket');
    const s = new WebSocket(wsUrl(ticket));
    ws = s;
    s.onopen = () => {
      retry = 0;
      setStatus('on');
      ping = setInterval(() => send({ t: 'ping' }), 25000);
    };
    s.onmessage = (m) => {
      let e: LiveEvent;
      try {
        e = JSON.parse(String(m.data));
      } catch {
        return;
      }
      if (e.type === 'hello') {
        const present = (e.data?.present as string[] | undefined) ?? [];
        partnerOnline = present.some((u) => u !== myId);
        clockSkew = Number(e.data?.server_time ?? 0) * 1000 - Date.now();
        // po (ponownym) połączeniu stan mógł się zmienić bez nas: świeże dane wspólnych funkcji
        invalidate(['/pet', '/today', '/garden']);
        statusSubs.forEach((f) => f());
      }
      if (e.type === 'presence' && e.data?.user_id !== myId) {
        partnerOnline = !!e.data?.here;
        statusSubs.forEach((f) => f());
      }
      const root = e.type.split('.')[0];
      const inv = INVALIDATE[root];
      if (inv) invalidate(inv);
      listeners.forEach((f) => f(e));
    };
    s.onclose = () => {
      cleanup();
      schedule();
    };
    s.onerror = () => s.close();
  } catch {
    setStatus('off');
    schedule();
  }
}

function cleanup() {
  if (ping) clearInterval(ping);
  ping = null;
  ws = null;
  partnerOnline = false;
  setStatus('off');
}

function schedule() {
  if (timer || !hasSession()) return;
  const d = Math.min(30000, 1000 * 2 ** retry++) + Math.random() * 500;
  timer = setTimeout(() => {
    timer = null;
    void connect();
  }, d);
}

export function disconnect() {
  if (timer) clearTimeout(timer);
  timer = null;
  ws?.close();
  cleanup();
}

AppState.addEventListener('change', (s) => {
  if (s === 'active') {
    void connect();
    invalidate(['/today', '/games/active']);
  }
});

export function useLive(f: L) {
  const ref = useRef(f);
  useEffect(() => {
    ref.current = f;
  });
  useEffect(() => {
    const off = onLive((e) => ref.current(e));
    return () => void off();
  }, []);
}

export function useLiveStatus() {
  return useSyncExternalStore(
    (f) => {
      statusSubs.add(f);
      return () => statusSubs.delete(f);
    },
    () => (status === 'on' ? (partnerOnline ? 'partner' : 'on') : status),
  );
}
