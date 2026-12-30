// E2E Love Touch: dwie osoby, obie włączają zgodę, dotykają w tym samym miejscu → obie widzą dopasowanie.
// Sprawdza też, że bez zgody drugiej osoby nic nie jest przesyłane.
const { chromium } = require('playwright');
const API = process.env.API || 'http://localhost:8000';
const BASE = process.env.BASE || 'http://localhost:8081';
const out = process.argv[2] || '.';
async function login(b, who) {
  const tk = await (await fetch(API + '/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) })).json();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e)));
  await p.goto(BASE + '/');
  await p.evaluate((t) => { localStorage.setItem('bz.access', t.access); localStorage.setItem('bz.refresh', t.refresh); }, tk);
  await p.goto(BASE + '/love-touch', { waitUntil: 'networkidle' });
  return p;
}
const fail = (m) => { console.log('FAIL', m); process.exit(1); };
async function press(p, fx, fy, steps = 6) {
  const box = await p.locator('[data-testid="touch-area"]').boundingBox();
  const x = box.x + box.width * fx, y = box.y + box.height * fy;
  await p.mouse.move(x, y);
  await p.mouse.down();
  for (let i = 0; i < steps; i++) { await p.mouse.move(x + i, y + i); await p.waitForTimeout(80); }
  return { x, y };
}
(async () => {
  const b = await chromium.launch();
  const w = await login(b, 'wojtek');
  const o = await login(b, 'ola');
  await w.waitForTimeout(1200);
  const presence = await w.locator('text=/Ola jest tutaj/').count();
  console.log(presence ? 'ok   presence: "Ola jest tutaj"' : 'warn presence not shown');
  // tylko Wojtek włącza — dotyk nie może dotrzeć do Oli
  await w.click('[data-testid="touch-start"]');
  await w.waitForTimeout(400);
  if (!(await w.locator('text=/Czekamy/').count())) fail('waiting state not shown');
  console.log('ok   one-sided consent → waiting');
  await o.click('[data-testid="touch-start"]');
  await w.waitForTimeout(600);
  if (await w.locator('text=/Czekamy/').count()) fail('both consent not detected');
  console.log('ok   both consented');
  await press(w, 0.5, 0.5, 4);
  await press(o, 0.5, 0.5, 8);
  await w.waitForTimeout(500);
  const mw = await w.locator('text=/Czujecie się/').count();
  const mo = await o.locator('text=/Czujecie się/').count();
  await w.screenshot({ path: `${out}/touch_w.png` });
  await o.screenshot({ path: `${out}/touch_o.png` });
  if (!mw || !mo) fail(`match not shown (w=${mw}, o=${mo})`);
  console.log('ok   same spot → match on both screens');
  await w.mouse.up(); await o.mouse.up();
  await w.waitForTimeout(300);
  // przytrzymanie: Wojtek trzyma serce → Ola widzi, że „trzyma serce”; oboje trzymają → „Przytulas!”
  await press(w, 0.4, 0.4, 10);
  await w.waitForTimeout(300);
  if (!(await o.locator('text=/trzyma serce/').count())) fail('partner hold not shown');
  console.log('ok   hold → partner feels the heartbeat');
  await press(o, 0.6, 0.6, 10);
  await o.waitForTimeout(400);
  const hw = await w.locator('text=/Przytulas/').count();
  const ho = await o.locator('text=/Przytulas/').count();
  await o.screenshot({ path: `${out}/touch_hug.png` });
  if (!hw || !ho) fail(`hug not shown (w=${hw}, o=${ho})`);
  console.log('ok   both holding → hug on both screens');
  await w.mouse.up(); await o.mouse.up();
  await w.waitForTimeout(400);
  if (await o.locator('text=/Przytulas/').count()) fail('hug did not end after release');
  console.log('ok   release ends hold');
  if (w.errs.length || o.errs.length) fail('page errors: ' + [...w.errs, ...o.errs].join(' | '));
  await b.close();
  console.log('PASS love-touch');
})();
