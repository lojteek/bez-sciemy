/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import de from './dict/de';
import en from './dict/en';
import es from './dict/es';
import fr from './dict/fr';
import pl from './dict/pl';
import pt from './dict/pt';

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
