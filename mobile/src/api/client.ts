import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { secure } from '@/lib/store';

const fromConfig = (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl;
export const API_URL: string =
  (process.env.EXPO_PUBLIC_API_URL as string | undefined) ?? (Platform.OS === 'android' && fromConfig?.includes('localhost') ? fromConfig.replace('localhost', '10.0.2.2') : fromConfig) ?? 'http://localhost:8000';

export type User = {
  id: string;
  name: string;
  photo: string | null;
  eyes: Record<string, string>;
  birthday: string | null;
  email?: string | null;
  locale?: string;
  tz?: string;
  notif?: { quiet_from?: number; quiet_to?: number; muted?: string[]; hide_lock?: boolean };
  is_demo?: boolean;
  adult?: boolean;
  theme?: string;
};

export type Tokens = { access: string; refresh: string; user: User; new_user: boolean };

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(code);
  }
  get offline() {
    return this.status === 0;
  }
}

let access: string | null = null;
let refresh: string | null = null;
let refreshing: Promise<boolean> | null = null;
const authSubs = new Set<(loggedIn: boolean) => void>();

export const onAuth = (f: (loggedIn: boolean) => void) => {
  authSubs.add(f);
  return () => authSubs.delete(f);
};

export async function loadTokens(): Promise<boolean> {
  access = await secure.get('bz.access');
  refresh = await secure.get('bz.refresh');
  return !!refresh;
}

export async function setTokens(t: Pick<Tokens, 'access' | 'refresh'> | null) {
  access = t?.access ?? null;
  refresh = t?.refresh ?? null;
  await secure.set('bz.access', access);
  await secure.set('bz.refresh', refresh);
  authSubs.forEach((f) => f(!!t));
}

export const hasSession = () => !!refresh;

async function doRefresh(): Promise<boolean> {
  if (!refresh) return false;
  refreshing ??= (async () => {
    try {
      const r = await fetch(API_URL + '/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      });
      if (r.status === 401) {
        await setTokens(null);
        return false;
      }
      if (!r.ok) return false;
      const t = (await r.json()) as Tokens;
      await setTokens(t);
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

type Opts = { method?: string; body?: unknown; form?: FormData; auth?: boolean; timeoutMs?: number };

export async function api<T = unknown>(path: string, o: Opts = {}): Promise<T> {
  const run = async (): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (o.body !== undefined) headers['Content-Type'] = 'application/json';
    if (o.auth !== false && access) headers.Authorization = 'Bearer ' + access;
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), o.timeoutMs ?? 15000);
    try {
      return await fetch(API_URL + path, {
        method: o.method ?? (o.body !== undefined || o.form ? 'POST' : 'GET'),
        headers,
        body: o.form ?? (o.body !== undefined ? JSON.stringify(o.body) : undefined),
        signal: ctl.signal,
      });
    } finally {
      clearTimeout(to);
    }
  };
  let r: Response;
  try {
    r = await run();
    if (r.status === 401 && o.auth !== false && (await doRefresh())) r = await run();
  } catch {
    throw new ApiError(0, 'offline');
  }
  if (r.status === 204) return undefined as T;
  let data: unknown = null;
  try {
    data = await r.json();
  } catch {
    data = null;
  }
  if (!r.ok) {
    const d = (data as { detail?: unknown } | null)?.detail;
    const code = typeof d === 'string' ? d : typeof d === 'object' && d && 'code' in d ? String((d as { code: string }).code) : r.status === 422 ? 'validation' : 'default';
    if (r.status === 401) await setTokens(null);
    throw new ApiError(r.status, code, typeof d === 'object' && d ? (d as Record<string, unknown>) : {});
  }
  return data as T;
}

export const get = <T>(p: string) => api<T>(p);
export const post = <T>(p: string, body: unknown = {}) => api<T>(p, { method: 'POST', body });
export const patch = <T>(p: string, body: unknown) => api<T>(p, { method: 'PATCH', body });
export const put = <T>(p: string, body: unknown) => api<T>(p, { method: 'PUT', body });
export const del = <T>(p: string) => api<T>(p, { method: 'DELETE' });

export const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

export async function upload(uri: string, kind: 'photo' | 'avatar' | 'audio', name = 'file.jpg', type = 'image/jpeg') {
  const fd = new FormData();
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    fd.append('file', blob, name);
  } else {
    fd.append('file', { uri, name, type } as unknown as Blob);
  }
  fd.append('kind', kind);
  return api<{ id: string; url: string }>('/media', { form: fd, timeoutMs: 60000 });
}

export function wsUrl(ticket: string) {
  return API_URL.replace(/^http/, 'ws') + '/ws?ticket=' + encodeURIComponent(ticket);
}
