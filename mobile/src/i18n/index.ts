import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';

import de from './dict/de';
import en from './dict/en';
import es from './dict/es';
import fr from './dict/fr';
import pl, { type Dict } from './dict/pl';
import pt from './dict/pt';
import { pluralCat } from './plural';

export const LANGS = ['pl', 'en', 'de', 'es', 'pt', 'fr'] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAMES: Record<Lang, string> = { pl: 'Polski', en: 'English', de: 'Deutsch', es: 'Español', pt: 'Português', fr: 'Français' };

const DICTS: Record<Lang, Partial<Dict>> = { pl, en, de, es, pt, fr };

function deviceLang(): Lang {
  try {
    const code = getLocales()[0]?.languageCode ?? 'en';
    return (LANGS as readonly string[]).includes(code) ? (code as Lang) : 'en';
  } catch {
    return 'en';
  }
}

let current: Lang = deviceLang();
const subs = new Set<() => void>();

export function setLang(l: string) {
  if ((LANGS as readonly string[]).includes(l) && l !== current) {
    current = l as Lang;
    subs.forEach((f) => f());
  }
}
export const lang = () => current;

export type Key = keyof Dict;

export function t(key: Key, p?: Record<string, string | number>): string {
  const s = (DICTS[current][key] ?? en[key] ?? pl[key] ?? key) as string;
  return p ? s.replace(/\{(\w+)\}/g, (_, k) => String(p[k] ?? '')) : s;
}

/** Liczba mnoga: klucze key_one / key_few / key_many (pl), key_one / key_other (pozostałe). */
export { pluralCat };

export function tn(key: string, n: number, p?: Record<string, string | number>): string {
  const cat = pluralCat(current, n);
  const order = [cat, 'other', 'many', 'few', 'one'];
  for (const c of order) {
    const k = `${key}_${c}` as Key;
    if (DICTS[current][k] ?? en[k]) return t(k, { n: fmtNum(n), ...p });
  }
  return t(key as Key, { n: fmtNum(n), ...p });
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => current,
  );
}

export const fmtNum = (n: number) => new Intl.NumberFormat(current).format(n);
export const fmtDate = (d: string | Date, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) =>
  new Intl.DateTimeFormat(current, opts).format(typeof d === 'string' ? new Date(d.length === 10 ? d + 'T12:00:00' : d) : d);
export const fmtMoney = (minor: number, cur = 'PLN') =>
  new Intl.NumberFormat(current, { style: 'currency', currency: cur }).format(minor / 100);

/** „5 min temu” itp. — bez polegania na Intl.RelativeTimeFormat (różne wsparcie silników). */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return t('time.now');
  const m = Math.round(s / 60);
  if (m < 60) return tn('time.min', m);
  const h = Math.round(m / 60);
  if (h < 24) return tn('time.h', h);
  return tn('time.d', Math.round(h / 24));
}
