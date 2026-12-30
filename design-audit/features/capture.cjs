// Zrzuty prawdziwej aplikacji (web) przed i po dodaniu: Gdzie jemy?, Myślę o Tobie, Wspólny ogródek.
// Użycie: node design-audit/features/capture.cjs design-audit/features/before
// Wymaga: API na :8000 (BZ_ENV=dev, konta demo) i eksportu web na :8081 (mobile/e2e/serve.cjs).
const fs = require('fs');
const path = require('path');
const pw = require('playwright');
const API = process.env.API || 'http://localhost:8000';
const BASE = process.env.BASE || 'http://localhost:8081';
const OUT = path.resolve(process.argv[2] || 'design-audit/features/before');
const SHOTS = [
  ['01-today', '/today'], ['02-games', '/games'], ['03-us', '/us'], ['04-widgets', '/widgets'], ['05-games-food', '/games/setup/food'],
  ['06-us-stats', '/us/stats'], ['07-us-pet', '/us/pet'],
  // nowe ekrany (przed zmianą nie istnieją — zrzut pokazuje stan „brak ekranu”)
  ['10-eat', '/eat'], ['11-thought', '/thought'], ['12-garden', '/us/garden'], ['13-eat-history', '/eat/history'], ['14-tree', '/us/tree'], ['15-eat-new', '/eat/new'],
];
const api = (p, tok, body) => fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await pw.chromium.launch();
  const tk = await api('/auth/demo', null, { who: 'wojtek' });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pl', reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket|409|402/.test(m.text()) && errs.push(m.text()));
  await p.goto(BASE + '/');
  await p.evaluate((t) => { localStorage.setItem('bz.access', t.access); localStorage.setItem('bz.refresh', t.refresh); }, tk);
  for (const [n, r] of SHOTS) {
    errs.length = 0;
    await p.goto(BASE + r, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1600);
    await p.screenshot({ path: path.join(OUT, n + '.png') });
    const txt = await p.evaluate(() => document.body.innerText);
    console.log(`${errs.length ? 'ERR ' : 'ok  '} ${n} ${r}${/Unmatched Route|doesn't exist/i.test(txt) ? ' (brak ekranu)' : ''}${errs.length ? ' ' + errs.slice(0, 2).join(' | ') : ''}`);
  }
  await b.close();
})();
