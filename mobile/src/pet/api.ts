// Stan gry z serwera i wywołania czynności. Serwer jest źródłem prawdy (potrzeby, spiżarnia, monety);
// klient wysyła wyłącznie wyniki skończonych czynności, nigdy klatek animacji.
import { ApiError, del, patch, post, uuid } from '@/api/client';
import { setData } from '@/api/query';

import { enqueueCare } from './together';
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
  /** pula „wypoczęty”: tyle XP opieki zostanie jeszcze podwojone po przerwie */
  rested?: number;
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
  inventory: { id: string; source: string }[];
  catalog: ShopItem[];
  premium: boolean;
  decor: Partial<Record<DecorRoom, RoomDecor>>;
  decor_version: number;
  looks: SavedLook[];
  trick_list: Record<string, number>;
  /** niespodzianka w salonie (co kilka dni), null = dziś brak */
  surprise: { day: string; opened: boolean } | null;
  result?: string;
  reward?: { xp: number; coins: number; level_up?: number | null } | null;
};

export type ShopItem = { id: string; cat: string; slot: string; price: number; level: number; premium: boolean; kind?: string; place?: 'floor' | 'wall'; owned: boolean };
export type DecorRoom = 'kitchen' | 'living' | 'bath' | 'bedroom' | 'wardrobe' | 'play';
export type Placed = { id: string; x: number; y: number; flip?: boolean };
export type RoomDecor = { wall?: string; floor?: string; bed?: string; items?: Placed[] };
export type SavedLook = { id: string; name: string; outfit: Record<string, string>; fav: boolean; by: string; propose: boolean };
export const WEAR_SLOTS = ['head', 'face', 'bow', 'neck', 'body', 'feet', 'back', 'aura'] as const;
export type WearSlot = (typeof WEAR_SLOTS)[number];

export const PERSONALITIES = ['energetic', 'lazy', 'cuddly', 'shy', 'mischief', 'curious'] as const;

const put = (p: PetGame) => {
  setData<PetGame>('/pet', () => p);
  return p;
};
export const feed = async (food: string) => put(await post<PetGame>('/pet/feed', { food, idem: uuid() }));
/** Opieka. Bez internetu trafia do kolejki (zwraca null) i wysyła się po ponownym połączeniu. */
export const care = async (kind: string, extra: Record<string, unknown> = {}): Promise<PetGame | null> => {
  const body = { kind, idem: uuid(), ...extra };
  try {
    return put(await post<PetGame>('/pet/care', body));
  } catch (e) {
    if (!(e as ApiError).offline) throw e;
    await enqueueCare(body);
    return null;
  }
};
export const buy = async (food: string, qty = 1) => put(await post<PetGame>('/pet/buy', { food, qty, idem: uuid() }));
export const cook = async (recipe: string) => put(await post<PetGame>('/pet/cook', { recipe, idem: uuid() }));
export const propose = async (b: { species: Species; name: string; personality: string; look: Look }) => put(await post<PetGame>('/pet/adopt', b));
export const accept = async (of: 'partner' | 'random') => put(await post<PetGame>('/pet/adopt/accept', { of }));

// --- sklep, garderoba, wystrój, sztuczki (E4)
export const buyItem = async (item: string) => put(await post<PetGame & { bought: string | null }>('/pet/shop/buy', { item, idem: uuid() }));
export const wear = async (outfit: Partial<Record<WearSlot, string | null>>, replace = false) => put(await post<PetGame>('/pet/wear', { outfit, replace }));
export const saveLook = async (name: string, outfit: Record<string, string>, propose = false) => put(await post<PetGame>('/pet/looks', { name, outfit, propose }));
export const favLook = async (id: string, fav: boolean) => put(await patch<PetGame>(`/pet/looks/${id}`, { fav }));
export const wearLook = async (id: string) => put(await post<PetGame>(`/pet/looks/${id}/wear`, {}));
export const deleteLook = async (id: string) => put(await del<PetGame>(`/pet/looks/${id}`));
export const saveDecor = async (room: DecorRoom, version: number, d: RoomDecor & { reset?: string[] }) => put(await post<PetGame>('/pet/decor', { room, version, ...d }));
export type TrickRes = PetGame & { trick: { id: string; ok?: boolean; gain?: number; mastery: number } };
export type Gift = { coins?: number; food?: string; n?: number };
export const openSurprise = async () => put(await post<PetGame & { gift: Gift | null }>('/pet/surprise/open', { idem: uuid() })) as PetGame & { gift: Gift | null };
export const trickTry = async (trick: string) => put(await post<TrickRes>('/pet/trick/try', { trick, idem: uuid() })) as TrickRes;
export const trickTreat = async (trick: string) => put(await post<TrickRes>('/pet/trick/treat', { trick, idem: uuid() })) as TrickRes;
