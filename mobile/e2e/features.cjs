// E2E nowych funkcji na dwóch kontach demo (Wojtek i Ola): Myślę o Tobie, Wspólny ogródek, Gdzie jemy?
// Użycie: node e2e/features.cjs <katalog-zrzutów>. Wymaga API (BZ_ENV=dev, dostawca fixture) i eksportu web.
const { chromium } = require('playwright');
const API = process.env.API || 'http://localhost:8000';
const BASE = process.env.BASE || 'http://localhost:8081';
const outDir = process.argv[2] || '.';
const fails = [];
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!cond) fails.push(msg);
};

async function login(b, who) {
  const tk = await (await fetch(API + '/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) })).json();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pl', reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket|40[0-9]|429/.test(m.text()) && p.errs.push(m.text()));
  await p.goto(BASE + '/');
  await p.evaluate((t) => {
    localStorage.setItem('bz.access', t.access);
    localStorage.setItem('bz.refresh', t.refresh);
  }, tk);
  p.token = tk.access;
  p.api = (path, body, method) =>
    fetch(API + path, { method: method || (body ? 'POST' : 'GET'), headers: { authorization: 'Bearer ' + tk.access, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(
      async (r) => ({ status: r.status, body: await r.json().catch(() => null) }),
    );
  return p;
}
const shot = (p, n) => p.screenshot({ path: `${outDir}/${n}.png` });
const tid = (p, id) => p.locator(`[data-testid="${id}"]`).first();
const go = async (p, r) => {
  await p.goto(BASE + r, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
};

(async () => {
  require('fs').mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch();
  const w = await login(b, 'wojtek');
  const o = await login(b, 'ola');

  // ---------- Myślę o Tobie ----------
  // po dopasowaniu obowiązuje 10 min przerwy (zasada produktu) — przy szybkim powtórzeniu testu pomijamy tę część
  const thoughtReady = (await w.api('/thought')).body.state === 'idle' && (await o.api('/thought')).body.state === 'idle';
  if (!thoughtReady) console.log('info: Myślę o Tobie w 10-minutowej przerwie po dopasowaniu — pomijam');
  if (thoughtReady) {
    await go(w, '/today');
    ok(await tid(w, 'today-thought').isVisible(), 'Dziś: serce „Myślę o Tobie” widoczne');
    await shot(w, '20-today-thought');
    await tid(w, 'today-thought').click();
    await w.waitForTimeout(900);
    const wst = (await w.api('/thought')).body;
    ok(wst.state === 'waiting' || wst.state === 'cooldown', `po dotknięciu stan nadawcy: ${wst.state}`);
    const ost = (await o.api('/thought')).body;
    ok(JSON.stringify(ost).indexOf('waiting') === -1 || ost.state !== 'waiting', 'druga osoba nie widzi oczekującego gestu');
    await go(o, '/thought');
    await shot(o, '21-thought-before');
    await tid(o, 'thought-heart').click();
    await o.waitForTimeout(1500);
    ok(
      await tid(o, 'thought-match')
        .isVisible()
        .catch(() => false),
      'Ola: animacja dopasowania widoczna',
    );
    await shot(o, '22-thought-match');
    await w.waitForTimeout(1500);
    ok(
      await tid(w, 'thought-match')
        .isVisible()
        .catch(() => false),
      'Wojtek: dopasowanie dotarło na żywo (WebSocket)',
    );
    await shot(w, '23-thought-match-live');
    await tid(o, 'thought-close')
      .click()
      .catch(() => {});
    await tid(w, 'thought-close')
      .click()
      .catch(() => {});
  }

  // ---------- Ogródek ----------
  await go(w, '/us/garden');
  await shot(w, '30-garden');
  let g = (await w.api('/garden')).body;
  ok(g && g.coins >= 0 && g.water >= 0, `ogródek: monety ${g.coins}, woda ${g.water}, nasiona ${JSON.stringify(g.seeds)}`);
  const scene = tid(w, 'garden-scene');
  const box = await scene.boundingBox();
  const free = (() => {
    const taken = new Set(
      g.plants
        .filter((p) => !p.archived && p.area === 1)
        .map((p) => `${p.x},${p.y}`)
        .concat(g.items.filter((i) => i.x !== null).map((i) => `${i.x},${i.y}`)),
    );
    for (let y = 1; y < g.grid.h; y++) for (let x = 1; x < g.grid.w; x++) if (!taken.has(`${x},${y}`)) return [x, y];
    return null;
  })();
  const used = g.plants.filter((p) => !p.archived && p.area === 1).length;
  if (free && Object.keys(g.seeds).length && used < g.slots['1']) {
    const GW = g.grid.w,
      GH = g.grid.h,
      W = box.width,
      TW = (W * 2) / (GW + GH),
      ox = (GH * TW) / 2,
      top = TW * 1.6;
    const sx = ox + ((free[0] + 0.5 - (free[1] + 0.5)) * TW) / 2,
      sy = top + ((free[0] + 0.5 + free[1] + 0.5) * TW) / 4;
    await w.mouse.click(box.x + sx, box.y + sy);
    await w.waitForTimeout(600);
    await shot(w, '31-garden-plant-picker');
    const chip = w.getByText(/× \d+$/).first();
    if (await chip.isVisible().catch(() => false)) {
      await chip.click();
      await w.waitForTimeout(1200);
      const g2 = (await w.api('/garden')).body;
      ok(g2.plants.filter((p) => !p.archived).length === g.plants.filter((p) => !p.archived).length + 1, 'posadzono roślinę z poziomu sceny');
      g = g2;
    } else ok(false, 'lista nasion po dotknięciu pola');
  } else console.log('info: brak wolnego miejsca lub nasion — pomijam sadzenie przez UI');
  const plant = g.plants.find((p) => !p.archived && !p.bloom);
  if (plant) {
    const before = plant.water_given;
    const r1 = await w.api('/garden/water', { plant_id: plant.id, idem: 'e2e-' + Date.now() });
    const after = r1.body?.plants?.find((p) => p.id === plant.id)?.water_given;
    ok(r1.status === 200 || r1.body?.detail?.code, `podlewanie przez API: ${r1.status} ${before}→${after ?? r1.body?.detail?.code}`);
    // drugie podlewanie z tym samym kluczem nie odejmuje wody drugi raz
    const idem = 'e2e-same-' + Date.now();
    const a = await w.api('/garden/water', { plant_id: plant.id, idem });
    const bb = await o.api('/garden/water', { plant_id: plant.id, idem });
    ok(a.status !== 200 || bb.status !== 200 || a.body.water === bb.body.water, 'ten sam klucz idempotencji nie zużywa wody dwa razy');
  }
  await go(w, '/us/garden');
  await w.locator('text=Sklepik ogrodnika').scrollIntoViewIfNeeded();
  await shot(w, '32-garden-shop');
  await go(w, '/us/tree');
  await shot(w, '33-tree');
  ok(!(await w.locator('text=Unmatched Route').count()), 'drzewo związku: ekran działa');

  // ---------- Gdzie jemy? ----------
  const cur = (await w.api('/eat/sessions/current')).body;
  if (cur.session) await w.api(`/eat/sessions/${cur.session.id}/decline`, {});
  await w.api('/premium/verify', { platform: 'ios', receipt: 'sandbox:premium_year:e2e-features' });
  await go(w, '/games');
  ok(await tid(w, 'eat-card').isVisible(), 'Gry: karta „Gdzie jemy?”');
  const cfg = (await w.api('/eat/config')).body;
  if (cfg.left <= 0) {
    console.log('info: dzienny limit sesji „Gdzie jemy?” wykorzystany — pomijam (limit przeciw nadużyciom)');
    await b.close();
    process.exit(fails.length ? 1 : 0);
  }
  await go(w, '/eat');
  await shot(w, '40-eat-home');
  await tid(w, 'eat-where').click();
  await w.waitForTimeout(1200);
  ok(
    await tid(w, 'eat-demo')
      .isVisible()
      .catch(() => false),
    'tryb demo jest wyraźnie oznaczony',
  );
  await w.getByText('Miasto', { exact: true }).first().click();
  await tid(w, 'eat-query').fill('Warszawa');
  await tid(w, 'eat-geocode').click();
  await w.waitForTimeout(1200);
  await shot(w, '41-eat-new');
  await tid(w, 'eat-start').click();
  await w.waitForTimeout(2500);
  ok(/\/eat\/[0-9a-f-]{36}/.test(w.url()), 'sesja utworzona, ekran kart: ' + w.url());
  const sid = w.url().split('/eat/')[1];
  await shot(w, '42-eat-deck');
  // Wojtek: tak na pierwszych 3, nie na reszcie (przyciski)
  for (let i = 0; i < 10; i++) {
    const btn = tid(w, i < 3 ? 'eat-yes' : 'eat-no');
    if (!(await btn.isVisible().catch(() => false))) break;
    await btn.click();
    await w.waitForTimeout(450);
  }
  const st1 = (await o.api(`/eat/sessions/${sid}`)).body;
  ok(st1.matches.length === 0, 'Ola nie widzi wyborów Wojtka przed swoimi (brak jednostronnych danych)');
  ok(!JSON.stringify(st1).includes('"choice"'), 'stan sesji nie zawiera cudzych wyborów');
  // Ola: dołącza przez UI, gest przesunięcia w prawo na pierwszej karcie
  await go(o, '/eat');
  await tid(o, 'eat-open').click();
  await o.waitForTimeout(1500);
  const card = tid(o, 'eat-card-top');
  const cb = await card.boundingBox();
  await o.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2);
  await o.mouse.down();
  await o.mouse.move(cb.x + cb.width / 2 + 90, cb.y + cb.height / 2, { steps: 6 });
  await o.mouse.move(cb.x + cb.width / 2 + 200, cb.y + cb.height / 2, { steps: 6 });
  await o.mouse.up();
  await o.waitForTimeout(1500);
  let matched = await tid(o, 'eat-match')
    .isVisible()
    .catch(() => false);
  if (!matched) {
    for (let i = 0; i < 3 && !matched; i++) {
      await tid(o, 'eat-yes')
        .click()
        .catch(() => {});
      await o.waitForTimeout(900);
      matched = await tid(o, 'eat-match')
        .isVisible()
        .catch(() => false);
    }
  }
  ok(matched, 'Ola: ekran „Mamy to!” po wspólnym tak');
  await shot(o, '43-eat-match');
  await w.waitForTimeout(1500);
  ok(
    await tid(w, 'eat-match')
      .isVisible()
      .catch(() => false),
    'Wojtek: dopasowanie na żywo',
  );
  await tid(o, 'eat-keep')
    .click()
    .catch(() => {});
  const st2 = (await o.api(`/eat/sessions/${sid}`)).body;
  ok(st2.matches.length >= 1, `wspólne wybory: ${st2.matches.length}`);
  const undo = await o.api(`/eat/sessions/${sid}/undo`, {});
  ok(undo.status === 409, `cofnięcie po dopasowaniu zablokowane (${undo.status})`);
  const goR = await o.api(`/eat/sessions/${sid}/go`, { place_id: st2.matches[0].place.id });
  ok(goR.status === 200 && goR.body.visit?.status === 'planned', 'Jedziemy tutaj → plan wizyty');
  await go(o, `/eat/visit/${goR.body.visit.id}`);
  await tid(o, 'rate-5').click();
  await shot(o, '44-eat-review');
  await tid(o, 'review-save').click();
  await o.waitForTimeout(1500);
  const vis = (await w.api('/eat/visits')).body.items.find((v) => v.id === goR.body.visit.id);
  ok(vis.status === 'visited' && vis.rating_avg === null && !vis.my_review, 'ocena Oli prywatna (Wojtek nie widzi oceny, brak średniej)');
  await go(w, '/eat/history');
  await shot(w, '45-eat-history');

  for (const [n, p] of [
    ['wojtek', w],
    ['ola', o],
  ])
    ok(!p.errs.length, `${n}: brak błędów w konsoli ${p.errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FAIL` : '\nALL OK');
  process.exit(fails.length ? 1 : 0);
})();
