// E2E dla dwóch osób: Wojtek i Ola (konta demo) grają w wybrany tryb w dwóch kontekstach przeglądarki.
// Użycie: node e2e/duo.cjs <mode> <katalog-zrzutów>
const { chromium } = require('playwright');
const API = process.env.API || 'http://localhost:8000';
const BASE = process.env.BASE || 'http://localhost:8081';
const [, , mode = 'who', outDir = '.'] = process.argv;

async function login(b, who) {
  const r = await fetch(API + '/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) });
  const tk = await r.json();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket/.test(m.text()) && p.errs.push(m.text()));
  await p.goto(BASE + '/');
  await p.evaluate((t) => { localStorage.setItem('bz.access', t.access); localStorage.setItem('bz.refresh', t.refresh); }, tk);
  p.token = tk.access;
  return p;
}
const shot = (p, n) => p.screenshot({ path: `${outDir}/${n}.png` });
const tid = (p, id) => p.locator(`[data-testid="${id}"]`).first();

(async () => {
  const b = await chromium.launch();
  const w = await login(b, 'wojtek');
  const o = await login(b, 'ola');
  // sandbox Premium dla pary demo (bez limitu rund) — tylko adapter deweloperski, bez prawdziwych płatności
  if (process.env.PREMIUM !== '0') {
    await fetch(API + '/premium/verify', { method: 'POST', headers: { authorization: 'Bearer ' + w.token, 'content-type': 'application/json' }, body: JSON.stringify({ platform: 'ios', receipt: 'sandbox:premium_year:e2e-demo' }) });
  }
  // porządek: anuluj stare gry demo
  const act = await (await fetch(API + '/games/active', { headers: { authorization: 'Bearer ' + w.token } })).json();
  for (const s of act.sessions) await fetch(API + `/games/${s.id}/cancel`, { method: 'POST', headers: { authorization: 'Bearer ' + w.token } });

  await w.goto(BASE + '/games', { waitUntil: 'networkidle' });
  await w.waitForTimeout(800);
  await shot(w, '10-games');
  await tid(w, 'mode-' + mode).click();
  await w.waitForTimeout(800);
  await shot(w, '11-setup');
  await tid(w, 'start-game').click();
  await w.waitForURL(/\/game\//, { timeout: 8000 });
  await w.waitForTimeout(1000);
  const gid = w.url().split('/game/')[1];
  await shot(w, '12-lobby-or-q');
  await o.goto(BASE + '/game/' + gid, { waitUntil: 'networkidle' });
  await o.waitForTimeout(1000);
  if (await tid(o, 'join-game').count()) {
    await tid(o, 'join-game').click();
    await o.waitForTimeout(1200);
  }
  await w.waitForTimeout(1500);
  await shot(w, '13-question-w');
  await shot(o, '13-question-o');
  for (let round = 0; round < 6; round++) {
    for (const [p, who] of [[w, 'w'], [o, 'o']]) {
      if (mode === 'who') await tid(p, who === 'w' ? 'pick-me' : 'pick-me').click().catch(() => {});
      else if (mode === 'wouldrather' || mode === 'compat') await tid(p, 'opt-0').click().catch(() => {});
      else if (mode === 'knowme') {
        await tid(p, 'own-0').click().catch(() => {});
        await tid(p, 'guess-1').click().catch(() => {});
        await tid(p, 'submit').click().catch(() => {});
      } else if (mode === 'food') await tid(p, 'swipe-yes').click().catch(() => {});
      await p.waitForTimeout(500);
      if (round === 0 && who === 'w') await shot(w, '14-waiting-w');
    }
    await w.waitForTimeout(1500);
    if (round === 0) {
      await shot(w, '15-reveal-w');
      await o.waitForTimeout(600);
      await shot(o, '15-reveal-o');
    }
    const nxt = tid(w, 'next-round');
    if (!(await nxt.count())) break;
    await nxt.click();
    await w.waitForTimeout(1200);
    await o.waitForTimeout(600);
    if (await tid(w, 'rematch').count()) break;
  }
  await w.waitForTimeout(1000);
  await shot(w, '16-summary-w');
  console.log('game', gid);
  console.log('errors W:', w.errs.slice(0, 6));
  console.log('errors O:', o.errs.slice(0, 6));
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
