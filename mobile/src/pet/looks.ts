// Opcje wyglądu (lustro backend/app/petgame/catalog.py LOOK — serwer i tak waliduje).
import type { Look, Species } from './types';

export const LOOK_OPTIONS: Record<Species, Record<string, string[]>> = {
  dog: {
    fur: ['honey', 'cream', 'chocolate', 'black', 'white', 'grey', 'ginger', 'sand', 'rust', 'silver'],
    pattern: ['solid', 'patch_eye', 'spots', 'saddle', 'socks', 'mask'],
    ears: ['floppy', 'up', 'half'],
    tail: ['curl', 'long', 'short', 'fluffy'],
    eyes: ['ink', 'brown', 'amber', 'blue', 'green'],
    nose: ['ink', 'brown', 'pink'],
  },
  cat: {
    fur: ['ginger', 'cream', 'black', 'white', 'grey', 'silver', 'chocolate', 'lilac', 'sand', 'smoke'],
    pattern: ['solid', 'tabby', 'calico', 'tuxedo', 'socks', 'patches'],
    ears: ['pointy', 'round', 'folded'],
    tail: ['long', 'short', 'fluffy'],
    eyes: ['green', 'amber', 'blue', 'copper', 'odd'],
    nose: ['pink', 'ink', 'brown'],
    whiskers: ['white', 'ink', 'none'],
  },
};
export const DEFAULT_LOOK: Record<Species, Look> = {
  dog: { fur: 'honey', pattern: 'patch_eye', ears: 'floppy', tail: 'curl', eyes: 'ink', nose: 'ink' },
  cat: { fur: 'ginger', pattern: 'tabby', ears: 'pointy', tail: 'long', eyes: 'green', nose: 'pink', whiskers: 'white' },
};
