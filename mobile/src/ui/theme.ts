// Tokeny z wzorców 01–03. Płasko: bez gradientów i cieni. Siatka 8 pt, margines 20 pt.
export const C = {
  cream: '#FAF7ED',
  ink: '#141414',
  tomato: '#FF402D',
  powder: '#FFD3D1',
  butter: '#FCE699',
  lavender: '#DCCDF2',
  white: '#FFFFFF',
  line: '#E6E0CF',
  muted: '#5E5A52', // kontrast 6.6:1 na kremie
  dim: '#8A8478', // tylko duże/pomocnicze
  online: '#3FBF5A',
  tomatoDark: '#D92D1B',
} as const;

export type Tint = 'tomato' | 'powder' | 'butter' | 'lavender' | 'ink' | 'cream' | 'white';
export const TINT_BG: Record<Tint, string> = {
  tomato: C.tomato,
  powder: C.powder,
  butter: C.butter,
  lavender: C.lavender,
  ink: C.ink,
  cream: C.cream,
  white: C.white,
};
export const TINT_FG: Record<Tint, string> = {
  tomato: C.ink,
  powder: C.ink,
  butter: C.ink,
  lavender: C.ink,
  ink: C.cream,
  cream: C.ink,
  white: C.ink,
};

export const S = { x: 4, s: 8, m: 16, l: 24, xl: 32, xxl: 48, page: 20 } as const;
export const R = { card: 24, pill: 999, tile: 22, input: 16 } as const;
export const HIT = 48; // ≥44 pt iOS, ≥48 dp Android

export const F = {
  display: 'BricolageGrotesque_800ExtraBold',
  heavy: 'BricolageGrotesque_700Bold',
  semi: 'BricolageGrotesque_600SemiBold',
  body: 'Inter_400Regular',
  bodyMed: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
} as const;

export const T = {
  logo: { fontFamily: F.display, fontSize: 32, letterSpacing: -1, lineHeight: 36 },
  h1: { fontFamily: F.display, fontSize: 40, letterSpacing: -1.2, lineHeight: 44 },
  h2: { fontFamily: F.display, fontSize: 28, letterSpacing: -0.6, lineHeight: 32 },
  h3: { fontFamily: F.heavy, fontSize: 22, letterSpacing: -0.3, lineHeight: 27 },
  title: { fontFamily: F.heavy, fontSize: 18, letterSpacing: -0.2, lineHeight: 23 },
  body: { fontFamily: F.body, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: F.bodyMed, fontSize: 15, lineHeight: 20 },
  small: { fontFamily: F.body, fontSize: 13, lineHeight: 18 },
  kicker: { fontFamily: F.bodySemi, fontSize: 12, letterSpacing: 1.2, lineHeight: 16, textTransform: 'uppercase' as const },
  game: { fontFamily: F.display, fontSize: 44, letterSpacing: -1.4, lineHeight: 46 },
} as const;
