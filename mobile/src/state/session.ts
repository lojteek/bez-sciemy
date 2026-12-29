import { useEffect, useSyncExternalStore } from 'react';

import { api, type ApiError, get, loadTokens, onAuth, post, setTokens, type Tokens, type User } from '@/api/client';
import { connect, disconnect, setMe } from '@/api/live';
import { clearAll, fetchKey, setData, useQuery } from '@/api/query';
import { setLang } from '@/i18n';
import { registerPush } from '@/lib/push';

export type Couple = {
  id: string;
  relationship_start: string | null;
  counter_mode: 'days' | 'ymd';
  tz: string;
  adult_enabled: boolean;
  together: { days: number; y: number; m: number; d: number } | null;
  me: User;
  partner: User | null;
  today: string;
};

type S = { status: 'boot' | 'out' | 'in'; error?: ApiError };
let state: S = { status: 'boot' };
const subs = new Set<() => void>();
const setState = (s: S) => {
  state = s;
  subs.forEach((f) => f());
};

export async function boot() {
  const has = await loadTokens();
  if (!has) return setState({ status: 'out' });
  setState({ status: 'in' });
  await afterLogin();
}

async function afterLogin() {
  try {
    const me = await get<{ user: User }>('/me');
    setMe(me.user.id);
    if (me.user.locale) setLang(me.user.locale);
  } catch {
    /* offline: zostajemy z cache */
  }
  void fetchKey('/couple');
  void connect();
  void registerPush();
}

onAuth((ok) => {
  if (!ok && state.status === 'in') {
    disconnect();
    clearAll();
    setState({ status: 'out' });
  }
});

export async function signedIn(t: Tokens) {
  await setTokens(t);
  setMe(t.user.id);
  if (t.user.locale) setLang(t.user.locale);
  setState({ status: 'in' });
  await afterLogin();
}

export async function logout() {
  try {
    await api('/auth/logout', { method: 'POST', body: {} });
  } catch {
    /* i tak czyścimy lokalnie */
  }
  disconnect();
  clearAll();
  await setTokens(null);
  setState({ status: 'out' });
}

export function useSession() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

export function useCouple() {
  const q = useQuery<Couple>(state.status === 'in' ? '/couple' : null);
  return q;
}

export const partnerName = (c?: Couple) => c?.partner?.name || '…';

export async function startSolo() {
  await post('/couple/start');
  await fetchKey('/couple', true);
}

export function patchCouple(fn: (c: Couple) => Couple) {
  setData<Couple>('/couple', (c) => (c ? fn(c) : c));
}

export function useBoot() {
  useEffect(() => {
    void boot();
  }, []);
}
