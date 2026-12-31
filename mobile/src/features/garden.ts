// Wspólny ogródek — typy odpowiedzi serwera i akcje (każda z kluczem idempotencji).
import { patch, post, uuid } from '@/api/client';
import { setData } from '@/api/query';
import type { Level } from '@/api/types';

export type PlantT = {
  id: string;
  species: string;
  rarity: string;
  name: string;
  area: number;
  x: number | null;
  y: number | null;
  pot: string;
  archived: boolean;
  memory_id: string | null;
  planted_at: string;
  water_given: number;
  water_total: number;
  claimed: boolean;
  progress: number;
  time: number;
  water: number;
  stage: number;
  stage_name: string;
  water_room: number;
  needs_water: boolean;
  ready_at: string;
  bloom: boolean;
};
export type ItemT = { id: string; item_id: string; kind: 'deco' | 'pot' | 'background'; area: number; x: number | null; y: number | null; w: number; h: number };
export type SeedShop = { id: string; rarity: string; price: number; level: number; hours: number; water: number; coins: number; xp: number; premium: boolean; locked: boolean };
export type ItemShop = { id: string; kind: 'deco' | 'pot' | 'background'; price: number; level: number; w: number; h: number; premium: boolean; seasonal: string | null; owned: boolean; locked: boolean };
export type Garden = {
  version: number;
  water: number;
  water_cap: number;
  coins: number;
  water_today: number;
  water_daily_max: number;
  pour: number;
  level: Level;
  slots: Record<string, number>;
  grid: { w: number; h: number };
  premium: boolean;
  background: string;
  local_hour: number;
  season: string | null;
  seeds: Record<string, number>;
  plants: PlantT[];
  items: ItemT[];
  shop: { seeds: SeedShop[]; items: ItemShop[] };
  tasks: { id: string; progress: number; target: number; coins: number; done: boolean }[];
  pet: null | { name: string; species: string; outfit: Record<string, string>; found_today: boolean; dig_spot: number; activity: string; x: number; y: number; area: number };
  seed_of_day: { species: string; claimed: boolean };
  visited_today: boolean;
};

const put = (g: Garden) => setData<Garden>('/garden', () => g);
export const gardenAct = async (path: string, body: Record<string, unknown> = {}) => {
  const g = await post<Garden>(`/garden/${path}`, { idem: uuid(), ...body });
  put(g);
  return g;
};
export const moveObjects = async (version: number, moves: { type: 'plant' | 'item'; id: string; area: number; x: number | null; y: number | null }[]) => {
  const g = await patch<Garden>('/garden/layout', { version, moves });
  put(g);
  return g;
};

const visitKeys: Record<string, string> = {};
/** Jedna wizyta dziennie na urządzenie (serwer i tak liczy wodę raz dziennie dla pary). */
export const visitKey = () => {
  const d = new Date().toDateString();
  return (visitKeys[d] ??= uuid());
};

export const RARITY_TINT: Record<string, string> = { basic: '#FFFFFF', rare: '#C8DCF2', epic: '#E3D6F5', legendary: '#FCEBB0' };
