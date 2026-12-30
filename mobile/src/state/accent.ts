// Motyw wybrany przez osobę (app/seasons.py THEMES): zmienia wyłącznie akcent — bez wpływu na gry i postępy.
import { useCouple } from '@/state/session';
import { C, type Tint } from '@/ui/theme';

export const THEME_ACCENT: Record<string, Tint> = {
  classic: 'tomato',
  lavender: 'lavender',
  night: 'ink',
  valentines: 'tomato',
  spring: 'butter',
  summer: 'butter',
  autumn: 'tomato',
  winter: 'lavender',
};

export function useAccent(): { tint: Tint; tab: string; onTint: string; theme: string } {
  const theme = useCouple().data?.me.theme ?? 'classic';
  const tint = THEME_ACCENT[theme] ?? 'tomato';
  // kolor aktywnej zakładki musi mieć kontrast na kremowym tle — jasne akcenty zostają przy czerwieni
  const tab = tint === 'ink' ? C.ink : C.tomato;
  return { tint, tab, onTint: tint === 'ink' ? C.cream : C.ink, theme };
}
