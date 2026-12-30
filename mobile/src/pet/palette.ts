// Palety sierści: płaskie kolory + jeden odcień cienia i jasny podbrzusz/pyszczek (bez gradientów).
import { C } from '@/ui/theme';

export const INK = C.ink;
export type Fur = { fill: string; shade: string; light: string; patch: string };
export const FUR: Record<string, Fur> = {
  honey: { fill: '#E8A65A', shade: '#C9853D', light: '#FBE3BD', patch: '#9A5A26' },
  cream: { fill: '#F3E2C2', shade: '#DCC39A', light: '#FFF7E8', patch: '#C79B62' },
  chocolate: { fill: '#8A5636', shade: '#6C3F25', light: '#D9A77F', patch: '#4A2A18' },
  black: { fill: '#3A3633', shade: '#26231F', light: '#8C8580', patch: '#191715' },
  white: { fill: '#FBF8F1', shade: '#E3DCCD', light: '#FFFFFF', patch: '#BDB3A2' },
  grey: { fill: '#A8A39C', shade: '#87827B', light: '#E2DED7', patch: '#5F5B55' },
  ginger: { fill: '#EE8A3C', shade: '#CC6B22', light: '#FCD7AE', patch: '#A44E14' },
  sand: { fill: '#D9BF8F', shade: '#BEA170', light: '#F5E8CC', patch: '#8E7346' },
  rust: { fill: '#B5532B', shade: '#923D1B', light: '#EBB491', patch: '#6B2A11' },
  silver: { fill: '#C9CCD1', shade: '#A6AAB1', light: '#F1F2F4', patch: '#7D828A' },
  lilac: { fill: '#BFAFB8', shade: '#9F8F99', light: '#EDE4E9', patch: '#77666F' },
  smoke: { fill: '#6E6C70', shade: '#545256', light: '#B9B7BB', patch: '#3B393D' },
};
export const IRIS: Record<string, string> = {
  ink: INK, brown: '#5B3518', amber: '#D98B1F', blue: '#4C8FD6', green: '#5DAA4E', copper: '#C0622A', odd: '#4C8FD6',
};
export const NOSE: Record<string, string> = { ink: INK, brown: '#6B3A22', pink: '#E98A8A' };
export const TONGUE = '#F27C86';
export const MOUTH = '#7A2630';
export const DIRT = '#8A6A48';
export const fur = (k?: string): Fur => FUR[k ?? ''] ?? FUR.honey;
