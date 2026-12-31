// Wspólne części minigier: pętla klatek (wstrzymana w tle), losowanie z ziarna od serwera (ten sam poziom na obu
// telefonach w grach wspólnych), dotyk w układzie sceny, zapis wyniku i stan gry. Każda gra to model w stanie
// Reacta: krok `step(m, dt)` zmienia kopię modelu, rysuje go zwykły komponent SVG.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, View, type ViewStyle } from 'react-native';

import { get, post } from '@/api/client';
import { send } from '@/api/live';
import { invalidate } from '@/api/query';

export type GameId = 'snack' | 'jump' | 'runner' | 'memory' | 'bubbles' | 'hide' | 'cook' | 'course' | 'keepy' | 'tower';
export const GAME_IDS: GameId[] = ['snack', 'jump', 'runner', 'bubbles', 'keepy', 'memory', 'hide', 'cook', 'course', 'tower'];
export type Best = { me: number | null; partner: number | null; coop: number | null };
export type GamesInfo = { games: { id: GameId; coop: boolean; best: Best }[]; coins_left: number; daily_coins: number; partner: boolean };
export type Run = { run: string; seed: number; game: GameId; coop: boolean; starter: string };
export type Finish = { score: number; status: string; coins: number; best: number | null; record: boolean; partner_best: number | null; coins_left: number };

export const gamesInfo = () => get<GamesInfo>('/pet/games');
export const startRun = (game: GameId, coop = false) => post<Run>('/pet/games/start', { game, coop });
export const joinRun = (run: string) => post<Run>('/pet/games/join', { run });
export async function finishRun(run: string, score: number) {
  const r = await post<Finish>('/pet/games/finish', { run, score: Math.max(0, Math.round(score)) });
  invalidate(['/pet']);
  return r;
}

/** Ruch w grze wspólnej: tylko do drugiej osoby w salonie gier. */
export const sendMove = (run: string, act: string, data: Record<string, unknown> = {}, n?: number) =>
  send({ t: 'pet_game', run, act, data, n });

/** Deterministyczny generator (mulberry32): obie strony z tym samym ziarnem dostają ten sam poziom. */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo: number, hi: number) => lo + next() * (hi - lo),
    int: (lo: number, hi: number) => Math.floor(lo + next() * (hi - lo + 1)),
    pick: <T,>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)],
    shuffle: <T,>(xs: T[]) => {
      const out = [...xs];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}
export type Rng = ReturnType<typeof rng>;

/** Pętla klatek: `f(dt)` w sekundach (maks. 1/20 s, żeby po zacięciu nic nie „przeskoczyło”). Stoi w tle. */
export function useLoop(f: (dt: number) => void, on: boolean) {
  const ref = useRef(f);
  useEffect(() => {
    ref.current = f;
  });
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    let last = 0;
    let active = AppState.currentState !== 'background';
    const tick = (t: number) => {
      if (active) {
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
        if (dt > 0) ref.current(dt);
      }
      last = t;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const sub = AppState.addEventListener('change', (s) => {
      active = s === 'active';
      last = 0;
    });
    return () => {
      cancelAnimationFrame(raf);
      sub.remove();
    };
  }, [on]);
}

/** Symulacja gry: model żyje w refie i zmienia się w pętli (`step`), a do rysowania idzie jego migawka
 * (`snap`) — tak jak fizyka w salonie. `model()` daje model obsłudze dotyku. `make` musi być deterministyczne
 * (losowanie z ziarna), bo pierwsza migawka powstaje z osobnej kopii. */
export function useSim<M, V>(make: () => M, step: (m: M, dt: number) => void, snap: (m: M) => V, on: boolean) {
  const ref = useRef<M | null>(null);
  const [view, setView] = useState<V>(() => snap(make()));
  const model = () => {
    if (!ref.current) ref.current = make();
    return ref.current;
  };
  useLoop((dt) => {
    const m = model();
    step(m, dt);
    setView(snap(m));
  }, on);
  return [view, model] as const;
}

type Pointer = { pageX: number; pageY: number; buttons?: number };
export type TouchH = { onDown?: (x: number, y: number) => void; onMove?: (x: number, y: number) => void; onUp?: (x: number, y: number) => void };

/** Obszar gry z dotykiem/myszą: `onDown/onMove/onUp` dostają x,y względem lewego górnego rogu obszaru. */
export function TouchArea({ onDown, onMove, onUp, style, testID, label, children }: TouchH & { style: ViewStyle; testID: string; label?: string; children: ReactNode }) {
  const view = useRef<React.ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const hs = useRef<TouchH>({});
  useEffect(() => {
    hs.current = { onDown, onMove, onUp };
  });
  const measure = () => view.current?.measureInWindow((x: number, y: number) => (origin.current = { x, y }));
  const fire = (k: keyof TouchH, e: { nativeEvent: Pointer }) => hs.current[k]?.(e.nativeEvent.pageX - origin.current.x, e.nativeEvent.pageY - origin.current.y);
  const down = (e: { nativeEvent: Pointer }) => {
    measure();
    fire('onDown', e);
  };
  return Platform.OS === 'web' ? (
    <View ref={view} onLayout={measure} style={style} testID={testID} accessibilityLabel={label}
      onPointerDown={down} onPointerMove={(e: { nativeEvent: Pointer }) => e.nativeEvent.buttons && fire('onMove', e)} onPointerUp={(e: { nativeEvent: Pointer }) => fire('onUp', e)}>
      {children}
    </View>
  ) : (
    <View ref={view} onLayout={measure} style={style} testID={testID} accessibilityLabel={label} onTouchStart={down} onTouchMove={(e) => fire('onMove', e)} onTouchEnd={(e) => fire('onUp', e)}>
      {children}
    </View>
  );
}

/** Wspólne propsy każdej gry. `onScore` aktualizuje licznik, `onLevel` poziom trudności, `onEnd` kończy grę. */
export type GameProps = {
  w: number;
  h: number;
  seed: number;
  species: 'dog' | 'cat';
  pet: import('../api').PetGame;
  onScore: (n: number) => void;
  onLevel: (n: number) => void;
  onLives?: (n: number) => void;
  on: boolean;
  onEnd: (score: number) => void;
  coop?: Coop;
};
export type Coop = { run: string; me: string; mineFirst: boolean; partner: string; send: (act: string, data?: Record<string, unknown>, n?: number) => void; on: (f: (act: string, data: Record<string, unknown>, n: number | null) => void) => () => void };

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const hit = (ax: number, ay: number, bx: number, by: number, r: number) => (ax - bx) ** 2 + (ay - by) ** 2 < r * r;
