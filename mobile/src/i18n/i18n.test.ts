/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import de from './dict/de';
import en from './dict/en';
import es from './dict/es';
import fr from './dict/fr';
import pl from './dict/pl';
import pt from './dict/pt';
import { pluralCat } from './plural';

const base = Object.keys(pl).sort();
const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

for (const [name, d] of Object.entries({ en, de, es, pt, fr })) {
  test(`${name}: same keys as pl`, () => {
    assert.deepEqual(Object.keys(d).sort(), base);
  });
  test(`${name}: same placeholders`, () => {
    for (const k of base) assert.equal(vars((d as Record<string, string>)[k]), vars((pl as Record<string, string>)[k]), `${name}:${k}`);
  });
}

test('pl: no slash/parenthesis gender forms', () => {
  for (const [k, v] of Object.entries(pl)) assert.ok(!/\w\((a|ła|em|am)\)|\w+y\/a\b|\/gotowa|sam\/sama/.test(v), k);
});

// Neutralne formy PL: bez „partnera”, męskoosobowych form 1./2. os. l.mn. i „oboje/obojga”
// (nie pasują do par dwóch kobiet). Ta sama reguła działa w content/tools/build.py.
const PL_GENDERED =
  /(^|[^\p{L}])(partner(a|owi|em|ze)?|oboje|obojga|obojgu|\p{L}+(liśmy|liście|łyśmy|łyście)|\p{L}+li(byśmy|byście))(?![\p{L}])/iu;

test('pl: neutral forms in UI strings', () => {
  for (const [k, v] of Object.entries(pl as Record<string, string>)) assert.ok(!PL_GENDERED.test(v.replace(/\{\w+\}/g, "")), `pl:${k}: ${v}`);
});

test('pl: neutral forms in mode descriptions', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('./modes.ts', import.meta.url), 'utf8');
  for (const line of src.split('\n')) assert.ok(!PL_GENDERED.test(line), line.trim());
});

test('pluralCat zgadza się z Intl.PluralRules (Hermes na iOS nie ma PluralRules)', () => {
  for (const l of ['pl', 'en', 'de', 'es', 'pt', 'fr'] as const) {
    const ref = new Intl.PluralRules(l === 'pt' ? 'pt-PT' : l);
    for (let n = 0; n <= 200; n++) {
      const want = ref.select(n);
      assert.equal(pluralCat(l, n), want === 'many' && l !== 'pl' ? 'other' : want, `${l} ${n}`);
    }
  }
});
