// Stan gry z serwera i wywołania czynności. Serwer jest źródłem prawdy (potrzeby, spiżarnia, monety);
// klient wysyła wyłącznie wyniki skończonych czynności, nigdy klatek animacji.
import { post, uuid } from '@/api/client';
import { setData } from '@/api/query';

import type { Look, Species, Stage } from './types';

export type Needs = { fullness: number; energy: number; hygiene: number; fun: number; closeness: number };
export type FoodMeta = { kind: string; price: number; full: number; energy: number; mood: number; level: number };
export type PetGame = {
  adopted: boolean;
  species: Species | null;
  personality: string;
  look: Look;
  adopted_at: string | null;
  needs: Needs;
  mood: string;
  asleep: boolean;
  pet_level: { level: number; xp: number; from: number; to: number; progress: number };
  stage: Stage;
  rewards: Record<string, string>;
  pantry: Record<string, number>;
  free_food: string[];
  foods: Record<string, FoodMeta>;
  recipes: Record<string, Record<string, number>>;
  cook_level: number;
  tricks: Record<string, number>;
  proposals: Record<string, { species: Species; name: string; personality: string; look: Look }>;
  name: string;
  coins: number;
  outfit: Record<string, string>;
  version: number;
  result?: string;
  reward?: { xp: number; coins: number; level_up?: number | null } | null;
};

export const PERSONALITIES = ['energetic', 'lazy', 'cuddly', 'shy', 'mischief', 'curious'] as const;

const put = (p: PetGame) => {
  setData<PetGame>('/pet', () => p);
  return p;
};
export const feed = async (food: string) => put(await post<PetGame>('/pet/feed', { food, idem: uuid() }));
export const care = async (kind: string, extra: Record<string, unknown> = {}) => put(await post<PetGame>('/pet/care', { kind, idem: uuid(), ...extra }));
export const buy = async (food: string, qty = 1) => put(await post<PetGame>('/pet/buy', { food, qty, idem: uuid() }));
export const cook = async (recipe: string) => put(await post<PetGame>('/pet/cook', { recipe, idem: uuid() }));
export const propose = async (b: { species: Species; name: string; personality: string; look: Look }) => put(await post<PetGame>('/pet/adopt', b));
export const accept = async (of: 'partner' | 'random') => put(await post<PetGame>('/pet/adopt/accept', { of }));
