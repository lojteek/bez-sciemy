// E2E etapu 9: dźwięki interakcji (odtwarzanie, wyciszenie zapamiętane), płynność i liczba przerysowań sceny,
// zatrzymanie pętli animacji w tle, premia „wypoczęty” w arkuszu rozwoju, ograniczenie ruchu (rzadsze klatki).
// Wymaga adoptowanego zwierzaka (e2e/pet.cjs). Użycie: node e2e/petpolish.cjs <katalog-zrzutów>
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const API = process.env.API || 'http://localhost:8000';
const BASE = process.env.BASE || 'http://localhost:8081';
const outDir = process.argv[2] || '.';
const fails = [];
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) fails.push(msg);
};
const sql = (q) => execSync(`psql postgresql://bez:bez@localhost:5432/bezsciemy -qtAc "${q.replace(/"/g, '\\"')}"`).toString().trim();

async function login(b, who, extra = {}) {
  const tk = await (await fetch(API + '/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) })).json();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pl', ...extra });
  await ctx.addInitScript(INSTRUMENT);
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket|40[0-9]|429/.test(m.text()) && p.errs.push(m.text()));
  await p.goto(BASE + '/');
  await p.evaluate((t) => {
    localStorage.setItem('bz.access', t.access);
    localStorage.setItem('bz.refresh', t.refresh);
  }, tk);
  p.api = (path, body) =>
    fetch(API + path, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + tk.access, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
  return p;
}

// licznik odtworzeń dźwięków (expo-audio w web gra przez HTMLAudioElement) i pętli animacji
const INSTRUMENT = () => {
  window.__plays = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    window.__plays.push(this.currentSrc || this.src || '');
    return play.call(this).catch(() => {});
  };
  window.__raf = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    window.__raf += 1;
    return raf(cb);
  };
};

// ile razy na sekundę React przerysowuje scenę zwierzaka (porcje zmian DOM) i jak równe są klatki
async function probe(p, ms = 3000) {
  return p.evaluate(async (ms) => {
    const el = document.querySelector('[data-testid="pet-stage"]')?.parentElement; // warstwa dotyku jest pusta — rysunek obok niej
    let commits = 0;
    const mo = new MutationObserver(() => (commits += 1));
    if (el) mo.observe(el, { subtree: true, attributes: true, childList: true });
    const frames = [];
    let long = 0;
    let po = null;
    try {
      po = new PerformanceObserver((l) => (long += l.getEntries().length));
      po.observe({ type: 'longtask', buffered: false });
    } catch {}
    const r0 = window.__raf;
    await new Promise((res) => {
      const t0 = performance.now();
      const f = (t) => {
        frames.push(t);
        if (t - t0 < ms) requestAnimationFrame(f);
        else res();
      };
      requestAnimationFrame(f);
    });
    mo.disconnect();
    po?.disconnect();
    const d = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
    const sec = ms / 1000;
    return { fps: Math.round(frames.length / sec), p95: Math.round(d[Math.floor(d.length * 0.95)] || 0), commits: Math.round(commits / sec), long, raf: Math.round((window.__raf - r0) / sec) };
  }, ms);
}
const ariaChecked = async (p) => (await tid(p, 'pet-sound').getAttribute('aria-checked')) === 'true';
async function tripleTap(p) {
  const st = await bbox(p, 'pet-stage');
  for (let i = 0; i < 3; i++) {
    await p.mouse.click(st.x + st.width / 2, st.y + st.height * 0.45);
    await wait(p, 90);
  }
  await wait(p, 500);
}
const shot = (p, n) => p.screenshot({ path: `${outDir}/${n}.png` });
const tid = (p, id) => p.locator(`[data-testid="${id}"]`).first();
const has = async (p, id) => (await p.locator(`[data-testid="${id}"]`).count()) > 0;
const wait = (p, ms) => p.waitForTimeout(ms);
const idem = () => 'e2e' + Math.random().toString(36).slice(2, 12);
async function bbox(p, id) {
  return tid(p, id).boundingBox();
}
async function openRoom(p, room) {
  await p.goto(BASE + '/us/pet' + (room ? `?room=${room}` : ''), { waitUntil: 'networkidle' });
  await wait(p, 1400);
  for (const k of ['card-go', 'grow-ok']) {
    if (await has(p, k)) {
      await wait(p, k === 'grow-ok' ? 1800 : 0);
      await tid(p, k).click();
      await wait(p, 700);
    }
  }
}


(async () => {
  const b = await chromium.launch();
  const p = await login(b, 'wojtek');
  const cid = (await p.api('/couple')).body.id;
  sql(`update pets set sleep_since=null, energy=90, rested=0 where couple_id='${cid}'`);

  // ---------------- dźwięki i wyciszenie ----------------
  await openRoom(p, 'living');
  ok(await has(p, 'pet-sound'), 'dźwięk: przełącznik w górnym pasku');
  if (!(await ariaChecked(p))) await tid(p, 'pet-sound').click();
  ok(await ariaChecked(p), 'dźwięk: domyślnie włączony');
  const n0 = await p.evaluate(() => window.__plays.length);
  await tripleTap(p);
  const plays = await p.evaluate(() => window.__plays.slice());
  ok(plays.length > n0 && plays.some((s) => /happy/.test(s)), `dźwięk: łaskotki grają „happy” (${plays.slice(n0).map((s) => s.split('/').pop().split('.')[0]).join(',')})`);
  await tid(p, 'pet-sound').click();
  await wait(p, 300);
  ok(!(await ariaChecked(p)), 'dźwięk: wyciszenie jednym dotknięciem');
  const n1 = await p.evaluate(() => window.__plays.length);
  await wait(p, 900);
  await tripleTap(p);
  ok((await p.evaluate(() => window.__plays.length)) === n1, 'dźwięk: po wyciszeniu nic nie gra');
  await shot(p, 'e9-01-muted');
  await p.reload({ waitUntil: 'networkidle' });
  await openRoom(p, 'living');
  ok(!(await ariaChecked(p)), 'dźwięk: wyciszenie zapamiętane po ponownym uruchomieniu');
  await tid(p, 'pet-sound').click();
  await wait(p, 300);
  ok(await ariaChecked(p), 'dźwięk: ponowne włączenie');

  // ---------------- płynność i liczba przerysowań ----------------
  await wait(p, 800);
  const live = await probe(p);
  console.log('     salon:', JSON.stringify(live));
  ok(live.fps >= 45, `płynność: salon ${live.fps} kl./s (p95 klatki ${live.p95} ms)`);
  ok(live.commits <= 40, `przerysowania sceny ograniczone do ~30/s (${live.commits}/s)`);
  for (const room of ['bath', 'garden']) {
    await openRoom(p, room);
    await wait(p, 600);
    const r = await probe(p, 2000);
    console.log(`     ${room}:`, JSON.stringify(r));
    ok(r.fps >= 45 && r.commits <= 40, `płynność: ${room} ${r.fps} kl./s, ${r.commits} przerysowań/s`);
  }

  // ---------------- aplikacja w tle: pętle stoją ----------------
  await openRoom(p, 'living');
  await wait(p, 600);
  const fg = await p.evaluate(async () => {
    const r0 = window.__raf;
    await new Promise((r) => setTimeout(r, 1000));
    return window.__raf - r0;
  });
  const bg = await p.evaluate(async () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 300));
    const r0 = window.__raf;
    await new Promise((r) => setTimeout(r, 1000));
    return window.__raf - r0;
  });
  ok(bg <= Math.max(3, fg * 0.1), `tło: pętle animacji zatrzymane (${fg}/s → ${bg}/s)`);
  const back = await p.evaluate(async () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 300));
    const r0 = window.__raf;
    await new Promise((r) => setTimeout(r, 1000));
    return window.__raf - r0;
  });
  ok(back >= fg * 0.6, `tło: po powrocie animacje ruszają (${back}/s)`);

  // ---------------- premia „wypoczęty” ----------------
  sql(`update pets set rested=120 where couple_id='${cid}'`);
  await openRoom(p, 'living');
  await tid(p, 'pet-level').click();
  await wait(p, 500);
  const rt = await tid(p, 'growth-rested').innerText().catch(() => '');
  ok(rt.includes('120') && rt.includes('podwójnie'), `rozwój: informacja o premii po przerwie („${rt}”)`);
  await shot(p, 'e9-02-rested');
  sql(`update pets set rested=0 where couple_id='${cid}'`);
  ok(p.errs.length === 0, `bez błędów konsoli ${p.errs.slice(0, 2).join(' | ')}`);

  // ---------------- różne ekrany: górny pasek i dolna nawigacja mieszczą się ----------------
  for (const [vw, vh] of [[320, 568], [430, 932]]) {
    const s2 = await login(b, 'wojtek', { viewport: { width: vw, height: vh } });
    await openRoom(s2, 'living');
    const lv = await bbox(s2, 'pet-level');
    const coins = await bbox(s2, 'pet-coins');
    const snd = await bbox(s2, 'pet-sound');
    ok(lv && coins && lv.x + lv.width <= coins.x && snd && snd.x + snd.width <= vw, `ekran ${vw}×${vh}: poziom, monety i dźwięk mieszczą się bez nakładania`);
    await shot(s2, `e9-03-screen-${vw}`);
    await s2.context().close();
  }

  // ---------------- ograniczenie ruchu ----------------
  const q = await login(b, 'wojtek', { reducedMotion: 'reduce' });
  await openRoom(q, 'living');
  await wait(q, 800);
  const red = await probe(q);
  console.log('     reduce:', JSON.stringify(red));
  ok(red.commits <= 18 && red.commits < live.commits, `ograniczenie ruchu: rzadsze przerysowania (${live.commits}/s → ${red.commits}/s)`);
  ok(q.errs.length === 0, `ograniczenie ruchu: bez błędów konsoli ${q.errs.slice(0, 2).join(' | ')}`);

  await b.close();
  console.log(fails.length ? `\n${fails.length} FAIL` : '\nwszystko ok');
  process.exit(fails.length ? 1 : 0);
})();
