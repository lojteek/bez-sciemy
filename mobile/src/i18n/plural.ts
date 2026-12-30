type L = 'pl' | 'en' | 'de' | 'es' | 'pt' | 'fr';

/** Kategoria liczby mnogiej (CLDR, liczby całkowite). Własna, bo Hermes na iOS nie ma Intl.PluralRules. */
export function pluralCat(l: L, n: number): 'one' | 'few' | 'many' | 'other' {
  if (!Number.isInteger(n)) return 'other';
  const a = Math.abs(n);
  if (l === 'pl') {
    if (a === 1) return 'one';
    const d = a % 10, h = a % 100;
    return d >= 2 && d <= 4 && (h < 12 || h > 14) ? 'few' : 'many';
  }
  if (l === 'fr') return a <= 1 ? 'one' : 'other';
  return a === 1 ? 'one' : 'other';
}
