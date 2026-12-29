import type { Card } from '@/api/types';

export type Round = {
  idx: number;
  status: 'pending' | 'active' | 'revealed' | 'skipped' | 'timed_out';
  m: string;
  public: {
    card?: Card & { custom?: boolean };
    custom?: string;
    options?: string[];
    q?: string;
    title?: string;
    roles?: Record<string, 'author' | 'guesser'>;
    stage?: 'author' | 'guess';
    shown?: { statements?: string[]; strokes?: Stroke[]; media_id?: string };
    level?: number;
    active?: string;
    state?: string;
    kind?: 'truth' | 'dare';
    swaps?: number;
    signal_ms?: number;
    m?: string;
  };
  private: { word?: string; word_card?: string };
  mine: Record<string, unknown> | null;
  partner_answered: boolean;
  deadline: string | null;
  result?: Record<string, any>;
  resolved?: Record<string, boolean>;
};

export type Session = {
  id: string;
  mode: string;
  status: 'lobby' | 'active' | 'finished' | 'cancelled';
  sync: 'live' | 'async';
  length: number;
  seq: number;
  current: number;
  joined: string[];
  created_by: string;
  summary: Record<string, any> | null;
  rematch_of: string | null;
  server_time: string;
  rounds: Round[];
  kind: string;
  score: string | null;
  summary_cards?: Record<string, Card>;
};

export type Stroke = { pts: number[]; c?: string; w?: number };

/** Typ odpowiedzi dla (pod)trybu — lustro backend/app/games/modes.py */
export const ANSWER: Record<string, string> = {
  who: 'person',
  knowme: 'own_guess',
  memorytest: 'own_guess',
  honest: 'text',
  finish: 'text',
  afterdark: 'text',
  telepathy: 'text',
  flags: 'flag',
  loyalty: 'choice',
  whoright: 'choice',
  wouldrather: 'choice',
  compat: 'choice',
  whatwould: 'choice',
  rapid: 'choice',
  ourstory: 'choice',
  ranking: 'rank',
  truthdare: 'turn',
  roulette: 'turn',
  desire: 'desire',
  draw: 'draw',
  twotruths: 'twotruths',
  guessphoto: 'photo',
  reflex: 'reflex',
  guessdate: 'date',
  auction: 'bid',
  food: 'like',
  movies: 'like',
  restaurants: 'like',
  dates: 'like',
};
