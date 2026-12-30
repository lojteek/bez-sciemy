import type { Couple } from '@/state/session';

export type Mood = { expression: string; message: string; need: string | null; set_at: string; expires_at: string; active: boolean };
export type Card = { id: string; q: string; o?: string[]; talk?: string; cat?: string; lvl?: number; lang?: string };
export type Daily = {
  id: string;
  day: string;
  kind: 'question' | 'challenge';
  card: Card;
  state: 'open' | 'waiting' | 'reveal';
  mine: { text?: string; done?: boolean } | null;
  partner_answered: boolean;
  partner?: { text?: string; done?: boolean };
};
export type Level = { level: number; xp: number; from: number; to: number; progress: number };
export type Event = { id: string; title: string; kind: string; date: string; in_days: number };
export type Today = {
  couple: Couple;
  moods: { me: Mood | null; partner: Mood | null };
  question: Daily | null;
  challenge: Daily | null;
  streak: { current: number; best: number; today_both?: boolean };
  level: Level;
  coins: number;
  pet: { name: string; level: number } | null;
  next_event: Event | null;
  active_games: { id: string; mode: string; status: string; current: number; length: number }[];
  premium: boolean;
  limits: { rounds_left: number; date_draws_left: number } | null;
};
export type CatalogMode = {
  id: string;
  kind: string;
  lengths: number[];
  minutes: number;
  live: boolean;
  async: boolean;
  adult: boolean;
  premium: boolean;
  topic: string;
  cover: string;
  needs_memories: number;
  cards: number;
  favorite?: boolean;
  locked?: boolean;
  lock_reason?: string | null;
  rounds_left?: number | null;
};
