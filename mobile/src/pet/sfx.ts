// Dźwięki interakcji ze zwierzakiem: krótkie, autorskie efekty (assets/sfx, syntezowane), bez muzyki w tle.
// Domyślnie włączone, wyciszenie zapamiętywane na urządzeniu. Szanuje przełącznik wyciszenia telefonu
// (iOS: playsInSilentMode=false) i nie przerywa muzyki z innych aplikacji (mix).
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { cache } from '@/lib/store';

const SRC = {
  tap: require('../../assets/sfx/tap.wav'),
  ok: require('../../assets/sfx/ok.wav'),
  eat: require('../../assets/sfx/eat.wav'),
  splash: require('../../assets/sfx/splash.wav'),
  squeak: require('../../assets/sfx/squeak.wav'),
  coin: require('../../assets/sfx/coin.wav'),
  dig: require('../../assets/sfx/dig.wav'),
  happy: require('../../assets/sfx/happy.wav'),
  bounce: require('../../assets/sfx/bounce.wav'),
  surprise: require('../../assets/sfx/surprise.wav'),
} as const;
export type Sfx = keyof typeof SRC;

let muted = false;
const subs = new Set<() => void>();
void cache.get<boolean>('pet:muted').then((m) => {
  if (m) {
    muted = true;
    subs.forEach((f) => f());
  }
});

const players = new Map<Sfx, AudioPlayer>();
const lastAt = new Map<Sfx, number>();
let modeSet = false;

/** Odtwarza efekt; ten sam dźwięk najwyżej co 70 ms (szybkie gesty nie robią „karabinu”). */
export function sfx(name: Sfx) {
  if (muted) return;
  const now = Date.now();
  if (now - (lastAt.get(name) ?? 0) < 70) return;
  lastAt.set(name, now);
  try {
    if (!modeSet) {
      modeSet = true;
      void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    }
    let p = players.get(name);
    if (!p) {
      p = createAudioPlayer(SRC[name]);
      p.volume = 0.7;
      players.set(name, p);
    }
    if (p.currentTime > 0) void p.seekTo(0).catch(() => {}); // od początku, gdy poprzednie odtworzenie jeszcze trwa
    p.play();
  } catch {
    // brak audio (np. przeglądarka bez gestu użytkownika) nie może psuć gry
  }
}

export function setMuted(m: boolean) {
  muted = m;
  void cache.set('pet:muted', m);
  subs.forEach((f) => f());
}

export function useMuted(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => muted,
  );
}

/** Zwalnia odtwarzacze przy wyjściu ze świata zwierzaka (pamięć). */
export function releaseSfx() {
  players.forEach((p) => {
    try {
      p.remove();
    } catch {
      /* już zwolniony */
    }
  });
  players.clear();
}
