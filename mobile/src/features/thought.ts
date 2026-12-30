// Myślę o Tobie — typy, wysyłka z kolejką offline (age_ms) i formatowanie różnicy czasu.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { post, uuid } from '@/api/client';
import { invalidate, setData } from '@/api/query';
import { t, type Key } from '@/i18n';

export type ThoughtMatch = { id: string; delta_ms: number; tier: Tier; at: string; saved: boolean };
export type Tier = 'mind' | 'sync' | 'telepathy' | 'waves' | 'thought';
export type ThoughtState = {
  state: 'idle' | 'waiting' | 'cooldown';
  until?: string;
  server_now: string;
  last_match: ThoughtMatch | null;
  style: Style;
  partner: { name: string } | null;
  premium: boolean;
};
export type Style = 'classic' | 'blush' | 'night' | 'sketch' | 'gold';
export const STYLES: Style[] = ['classic', 'blush', 'night', 'sketch', 'gold'];
export type TapResult = { state: 'waiting' | 'matched' | 'cooldown' | 'limit' | 'stale'; match?: ThoughtMatch; until?: string; water?: number; duplicate?: boolean };

export const tierTitle = (tier: Tier) => t(`thought.tier.${tier}` as Key);

/** „4 s”, „1 min 12 s” — dokładna różnica czasu bez zaokrąglania w górę. */
export function fmtDelta(ms: number) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return t('thought.delta_s', { s });
  return t('thought.delta_ms', { m: Math.floor(s / 60), s: s % 60 });
}

const haptic = (kind: 'tap' | 'match') => {
  if (Platform.OS === 'web') return;
  if (kind === 'tap') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  else void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
};

/** Jedno kliknięcie = jeden klucz idempotencji. Przy braku sieci ponawiamy z rosnącym age_ms;
 *  serwer odrzuci gest starszy niż 20 s, więc nie powstanie dopasowanie „z przeszłości”. */
export async function sendThought(): Promise<TapResult> {
  const idem = uuid();
  const t0 = Date.now();
  haptic('tap');
  for (let i = 0; ; i++) {
    try {
      const r = await post<TapResult>('/thought', { idem, age_ms: Date.now() - t0 });
      if (r.state === 'matched') haptic('match');
      invalidate(['/thought', '/today']);
      return r;
    } catch (e) {
      const offline = (e as { status?: number }).status === 0 || (e as { code?: string }).code === 'offline';
      if (!offline || i >= 3 || Date.now() - t0 > 18_000) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
}

export const markSaved = (m: ThoughtMatch) => setData<ThoughtState>('/thought', (d) => (d && d.last_match?.id === m.id ? { ...d, last_match: { ...m, saved: true } } : d));
