// „Gdzie jemy?” — typy API i drobne pomocniki. Klucze dostawcy nigdy nie trafiają do aplikacji.
import { Linking, Platform } from 'react-native';

import { t, type Key } from '@/i18n';

export type Photo = { ref: string; authors: { name: string; uri?: string }[] };
export type Card = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  cuisine: string;
  address: string;
  rating: number | null;
  reviews: number;
  price_level: number | null;
  price_range: { from?: number; to?: number; currency?: string } | null;
  open_now: boolean | null;
  hours: string[];
  website: string | null;
  phone: string | null;
  maps_url: string | null;
  reservation_url: string | null;
  photos: Photo[];
  photo_count: number;
  distance_m?: number;
  demo: boolean;
  reservable?: boolean | null;
  outdoor?: boolean | null;
  delivery?: boolean | null;
  takeout?: boolean | null;
  vegetarian?: boolean | null;
  wheelchair?: boolean | null;
  attribution?: string;
};
export type Match = { place: Card; super_both: boolean; at?: string };
export type Session = {
  id: string;
  status: 'invited' | 'active' | 'done' | 'cancelled' | 'expired';
  mine: boolean;
  size: number;
  total: number;
  complete_pool: boolean;
  center: { label: string; source: string };
  filters: Record<string, unknown>;
  provider: string;
  demo: boolean;
  my_done: boolean;
  partner_done: boolean;
  my_count: number;
  matches: Match[];
  winner: string | null;
  final: { mode: string; place_id: string } | null;
  duel: { a: string; b: string; voted: boolean; winner: string | null } | null;
  suggest_radius: number | null;
  last_error: string | null;
  expires_at: string;
};
export type Config = {
  available: boolean;
  provider: string | null;
  demo: boolean;
  attribution: string;
  premium: boolean;
  currency: string;
  budgets: number[];
  radii: number[];
  min_ratings: number[];
  min_reviews: number[];
  cuisines: string[];
  sizes: number[];
  advanced: string[];
  advanced_locked: boolean;
  left: number;
  period: 'month' | 'week';
  locations: { partner: boolean; midpoint: boolean; mine_shared: boolean };
};
export type Visit = {
  id: string;
  place_id: string;
  name: string;
  city: string;
  cuisine: string;
  status: 'planned' | 'saved' | 'visited' | 'skipped';
  planned_for: string | null;
  visited_on: string | null;
  demo: boolean;
  memory_id: string | null;
  partner_reviewed: boolean;
  rating_avg: number | null;
  my_review: { rating: number; comment: string; dish: string; cost_minor: number | null; currency: string; want_back: boolean | null } | null;
};

export const cuisineName = (c: string) => (c ? t(`eat.c.${c}` as Key) : '');
export const km = (m?: number) => (m === undefined || m === null ? '' : m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);
/** Poziom cenowy dostawcy (1–4) zamiast wymyślonych kwot; dokładny zakres tylko, gdy dostawca go podaje. */
export const priceLabel = (c: Card) => {
  const r = c.price_range;
  if (r && (r.from || r.to)) return `${r.from ?? ''}–${r.to ?? ''} ${r.currency ?? ''}`.trim();
  return c.price_level ? '¤'.repeat(c.price_level).replace(/¤/g, '$') : '';
};
export const ratingLabel = (c: Card) => (c.rating ? `${c.rating.toFixed(1)} · ${t('eat.reviews', { n: c.reviews })}` : t('eat.no_rating'));

export function openMaps(c: Card) {
  const q = encodeURIComponent(`${c.name} ${c.address}`.trim());
  const url = c.maps_url ?? (Platform.OS === 'ios' ? `http://maps.apple.com/?q=${q}&ll=${c.lat},${c.lng}` : `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`);
  return Linking.openURL(url);
}
export function navigate(c: Card) {
  const url = Platform.OS === 'ios' ? `http://maps.apple.com/?daddr=${c.lat},${c.lng}` : `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`;
  return Linking.openURL(url);
}
export const call = (c: Card) => c.phone && Linking.openURL(`tel:${c.phone.replace(/\s/g, '')}`);
export const site = (u?: string | null) => u && Linking.openURL(u);
