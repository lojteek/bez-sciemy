// Minimalny cache zapytań: stale-while-revalidate + zapis offline + unieważnianie po zdarzeniach WS.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { cache } from '@/lib/store';
import { ApiError, get } from './client';

type Entry<T> = { data?: T; error?: ApiError; loading: boolean; offline: boolean; at: number };
const entries = new Map<string, Entry<unknown>>();
const subs = new Map<string, Set<() => void>>();
const inflight = new Map<string, Promise<void>>();

function emit(k: string) {
  subs.get(k)?.forEach((f) => f());
}
function set<T>(k: string, e: Partial<Entry<T>>) {
  const prev = (entries.get(k) as Entry<T>) ?? { loading: false, offline: false, at: 0 };
  entries.set(k, { ...prev, ...e });
  emit(k);
}

export async function fetchKey<T>(k: string, force = false): Promise<void> {
  if (inflight.has(k) && !force) return inflight.get(k);
  const p = (async () => {
    set<T>(k, { loading: true });
    try {
      const data = await get<T>(k);
      set<T>(k, { data, error: undefined, loading: false, offline: false, at: Date.now() });
      void cache.set(k, data);
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, 'offline');
      if (err.offline) {
        const cached = entries.get(k)?.data ?? (await cache.get<T>(k));
        set<T>(k, { data: (cached ?? undefined) as T | undefined, error: cached ? undefined : err, loading: false, offline: true });
      } else set<T>(k, { error: err, loading: false });
    } finally {
      inflight.delete(k);
    }
  })();
  inflight.set(k, p);
  return p;
}

export function setData<T>(k: string, fn: (d: T | undefined) => T | undefined) {
  const e = entries.get(k) as Entry<T> | undefined;
  set<T>(k, { data: fn(e?.data) });
}

export function invalidate(prefix: string | string[]) {
  const ps = Array.isArray(prefix) ? prefix : [prefix];
  for (const k of entries.keys()) if (ps.some((p) => k.startsWith(p)) && subs.get(k)?.size) void fetchKey(k, true);
}

export function clearAll() {
  entries.clear();
  void cache.clear();
}

const EMPTY: Entry<unknown> = { loading: true, offline: false, at: 0 };

export function useQuery<T>(key: string | null, opts: { pollMs?: number } = {}) {
  const k = key ?? '';
  const subscribe = useCallback(
    (f: () => void) => {
      if (!k) return () => {};
      if (!subs.has(k)) subs.set(k, new Set());
      subs.get(k)!.add(f);
      return () => subs.get(k)!.delete(f);
    },
    [k],
  );
  const e = useSyncExternalStore(subscribe, () => (k ? (entries.get(k) ?? EMPTY) : EMPTY)) as Entry<T>;
  useEffect(() => {
    if (!k) return;
    const cur = entries.get(k);
    if (!cur?.data) {
      // natychmiast pokaż cache z dysku, potem odśwież
      void cache.get<T>(k).then((c) => {
        if (c && !entries.get(k)?.data) set<T>(k, { data: c });
      });
    }
    void fetchKey<T>(k);
    if (!opts.pollMs) return;
    const id = setInterval(() => fetchKey<T>(k), opts.pollMs);
    return () => clearInterval(id);
  }, [k, opts.pollMs]);
  const refetch = useCallback(() => fetchKey<T>(k, true), [k]);
  return { data: e.data, error: e.error, loading: e.loading && !e.data, refreshing: e.loading && !!e.data, offline: e.offline, refetch };
}

/** Mutacja z obsługą stanu, błędu i opcjonalnym optymistycznym zapisem. */
export function useMutation<A, R>(fn: (a: A) => Promise<R>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  const run = useCallback(
    async (a: A): Promise<R | undefined> => {
      setBusy(true);
      setError(null);
      try {
        return await fn(a);
      } catch (e) {
        const err = e instanceof ApiError ? e : new ApiError(0, 'offline');
        if (alive.current) setError(err);
        return undefined;
      } finally {
        if (alive.current) setBusy(false);
      }
    },
    [fn],
  );
  return { run, busy, error, reset: () => setError(null) };
}
