// Zrzuty prawdziwej aplikacji (wersja web, react-native-web) do audytu designu.
// Te same ujęcia przed i po zmianach: node design-audit/capture.cjs design-audit/before
// Wymaga: API na :8000 (BZ_ENV=dev, konta demo) i statycznego eksportu web na :8081 (mobile/e2e/serve.cjs).
const fs = require('fs');
const path = require('path');
let pw;
try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const API = process.env.API || 'http://localhost:8000';
const BASE = process.env.BASE || 'http://localhost:8081';
const OUT = path.resolve(process.argv[2] || 'design-audit/before');
const VIEW = { width: 390, height: 844 };

const LOGGED_OUT = [['01-welcome', '/welcome'], ['02-onboarding-lang', '/onboarding/lang'], ['03-onboarding-auth', '/onboarding/auth'], ['04-onboarding-email', '/onboarding/email']];
const MAIN = [
  ['10-today', '/today'], ['11-games', '/games'], ['12-us', '/us'], ['13-widgets', '/widgets'],
  ['20-game-setup-who', '/games/setup/who'], ['21-game-setup-truthdare', '/games/setup/truthdare'],
  ['30-daily-question', '/daily/question'], ['31-daily-challenge', '/daily/challenge'], ['32-mood', '/mood'], ['33-react', '/react'], ['34-love-touch', '/love-touch'],
  ['40-premium', '/premium'], ['41-settings', '/settings'], ['42-settings-couple', '/settings/couple'], ['43-settings-privacy', '/settings/privacy'], ['44-settings-theme', '/settings/theme'],
  ['50-us-timeline', '/us/timeline'], ['51-us-calendar', '/us/calendar'], ['52-us-stats', '/us/stats'], ['53-us-recap', '/us/recap'], ['54-us-pet', '/us/pet'],
  ['55-us-dates', '/us/dates'], ['56-us-manual', '/us/manual'], ['57-us-letters', '/us/letters'], ['58-us-list-dream', '/us/lists/dream'], ['59-us-piggy', '/us/piggy'],
  ['60-us-map', '/us/map'], ['61-us-distance', '/us/distance'], ['62-us-makeup', '/us/makeup'], ['63-us-challenge30', '/us/challenge30'], ['64-us-mission', '/us/mission'],
  ['65-us-eyes', '/us/eyes'], ['66-us-canvas', '/us/canvas'], ['67-us-duet', '/us/duet'], ['68-us-secret', '/us/secret'], ['69-us-forbidden', '/us/forbidden'],
];
const SOLO = [['80-solo-today', '/today'], ['81-onboarding-pair', '/onboarding/pair'], ['82-onboarding-code', '/onboarding/code']];
const SMALL = [['90-small-today', '/today'], ['91-small-games', '/games'], ['92-small-premium', '/premium']];

const api = (p, tok, body) => fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const login = (who) => api('/auth/demo', null, { who });
const report = [];

async function page(b, tk, view = VIEW) {
  const ctx = await b.newContext({ viewport: view, deviceScaleFactor: 2, locale: 'pl', reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket/.test(m.text()) && p.errs.push(m.text()));
  await p.goto(BASE + '/');
  if (tk) await p.evaluate((t) => { localStorage.setItem('bz.access', t.access); localStorage.setItem('bz.refresh', t.refresh); }, tk);
  return p;
}
async function shot(p, name, route) {
  p.errs = [];
  if (route) await p.goto(BASE + route, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1300);
  await p.screenshot({ path: path.join(OUT, name + '.png') });
  const txt = await p.evaluate(() => document.body.innerText);
  const broken = /Unmatched Route|This screen doesn't exist/i.test(txt);
  report.push({ name, route: route || '(gra)', errors: p.errs.slice(0, 3), broken });
  console.log(`${p.errs.length || broken ? 'FAIL' : 'ok  '} ${name} ${route || ''}${p.errs.length ? '\n   ' + p.errs.slice(0, 2).join('\n   ') : ''}`);
}
const tid = (p, id) => p.locator(`[data-testid="${id}"]`).first();

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await pw.chromium.launch();
  const out = await page(b, null);
  for (const [n, r] of LOGGED_OUT) await shot(out, n, r);

  const wt = await login('wojtek');
  const ot = await login('ola');
  // stan wyjściowy: bez aktywnych gier, Premium dla pary demo (sandbox, bez płatności)
  const act = await api('/games/active', wt.access);
  for (const s of act.sessions || []) await api(`/games/${s.id}/cancel`, wt.access, {});
  await api('/premium/verify', wt.access, { platform: 'ios', receipt: 'sandbox:premium_year:design-audit' });
  const w = await page(b, wt);
  for (const [n, r] of MAIN) await shot(w, n, r);

  // rozgrywka „Kto z nas?” we dwoje
  const o = await page(b, ot);
  await w.goto(BASE + '/games/setup/who', { waitUntil: 'networkidle' });
  await w.waitForTimeout(800);
  await tid(w, 'start-game').click();
  await w.waitForURL(/\/game\//, { timeout: 8000 });
  const gid = w.url().split('/game/')[1];
  await shot(w, '70-game-lobby');
  await o.goto(BASE + '/game/' + gid, { waitUntil: 'networkidle' });
  await o.waitForTimeout(900);
  if (await tid(o, 'join-game').count()) await tid(o, 'join-game').click();
  await w.waitForTimeout(1500);
  await shot(w, '71-game-question');
  await tid(w, 'pick-me').click().catch(() => {});
  await shot(w, '72-game-waiting');
  await tid(o, 'pick-me').click().catch(() => {});
  await w.waitForTimeout(1200);
  await shot(w, '73-game-reveal');
  for (let i = 0; i < 6; i++) {
    const nxt = tid(w, 'next-round');
    if (!(await nxt.count())) break;
    await nxt.click();
    await w.waitForTimeout(900);
    if (await tid(w, 'rematch').count()) break;
    await tid(w, 'pick-me').click().catch(() => {});
    await tid(o, 'pick-me').click().catch(() => {});
    await w.waitForTimeout(900);
  }
  await shot(w, '74-game-summary');

  const st = await login('tester');
  const s = await page(b, st);
  for (const [n, r] of SOLO) await shot(s, n, r);
  const sm = await page(b, wt, { width: 320, height: 568 });
  for (const [n, r] of SMALL) await shot(sm, n, r);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
