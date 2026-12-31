// E2E etapu 5 zwierzaka: wspólna opieka na dwóch telefonach (dwa konta demo, lokalna baza dev).
// Obecność w pokojach, podgląd palca drugiej osoby, wspólne głaskanie (bonus od serwera), blokada zabawki,
// rzut piłki na drugi telefon, zmiana pokoju, opieka bez internetu (kolejka) i historia.
// Wymaga adoptowanego zwierzaka (najpierw e2e/pet.cjs). Użycie: node e2e/petlive.cjs <katalog-zrzutów>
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
const sql = (q) => execSync(`psql postgresql://bez:bez@localhost:5432/bezsciemy -qtAc "${q}"`).toString().trim();

async function login(b, who) {
  const tk = await (await fetch(API + '/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) })).json();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pl' });
  const p = await ctx.newPage();
  p.ctx = ctx;
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket|40[0-9]|429|ERR_INTERNET_DISCONNECTED|Failed to fetch|net::/.test(m.text()) && p.errs.push(m.text()));
  await p.goto(BASE + '/');
  await p.evaluate((t) => {
    localStorage.setItem('bz.access', t.access);
    localStorage.setItem('bz.refresh', t.refresh);
  }, tk);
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
  await p.waitForTimeout(1400);
  if (await p.locator('[data-testid="card-go"]').count()) {
    await p.locator('[data-testid="card-go"]').first().click();
    await p.waitForTimeout(900);
  }
};
const center = async (l) => {
  const bb = await l.boundingBox();
  return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
};
const until = async (fn, ms = 4000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
};
async function pet(p, n = 36) {
  const st = await tid(p, 'pet-stage').boundingBox();
  const head = { x: st.x + st.width / 2, y: st.y + st.height * 0.18 };
  await p.mouse.move(head.x - 30, head.y);
  await p.mouse.down();
  for (let i = 0; i < n; i++) {
    await p.mouse.move(head.x + Math.sin(i / 3) * 40, head.y + Math.cos(i / 4) * 8);
    await p.waitForTimeout(40);
  }
  await p.mouse.up();
}
const chipText = (p) => tid(p, 'partner-chip-text').innerText().catch(() => '');

(async () => {
  require('fs').mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch();
  const w = await login(b, 'wojtek');
  const o = await login(b, 'ola');
  const cid = (await w.api('/couple')).body.id;
  ok((await w.api('/pet')).body.adopted, 'zwierzak adoptowany');
  sql(`update pets set sleep_since=null, energy=90, closeness=40, joy=60 where couple_id='${cid}'`);
  sql(`delete from xp_ledger where couple_id='${cid}' and source='pet_together'`);
  sql(`delete from pet_events where couple_id='${cid}' and kind='together'`);

  // ---------------- obecność w pokojach
  await go(w, '/us/pet');
  await tid(w, 'room-living').click();
  await go(o, '/us/pet'); // Ola zostaje w kuchni
  ok(await until(async () => /w kuchni/.test(await chipText(w))), `Wojtek widzi, że Ola jest w kuchni („${await chipText(w)}”)`);
  ok(await until(async () => /w salonie/.test(await chipText(o))), `Ola widzi, że Wojtek jest w salonie („${await chipText(o)}”)`);
  await shot(w, 'e5-01-partner-elsewhere');
  await tid(o, 'room-living').click();
  ok(await until(async () => /jest tutaj/.test(await chipText(w))), 'Ola wchodzi do salonu: „Ola jest tutaj”');
  await w.waitForTimeout(400);
  await shot(w, 'e5-02-partner-joined');

  // ---------------- palec drugiej osoby
  await o.mouse.move(120, 300);
  await o.mouse.down();
  await o.mouse.move(220, 340, { steps: 8 });
  ok(await until(() => tid(w, 'partner-hand').isVisible()), 'Wojtek widzi palec Oli w salonie');
  const hb = await tid(w, 'partner-hand').boundingBox();
  ok(hb && Math.abs(hb.x + 22 - 220) < 40, `palec w tym samym miejscu sceny (x ≈ ${hb && Math.round(hb.x + 22)})`);
  await shot(w, 'e5-03-partner-hand');
  await o.mouse.up();

  // ---------------- wspólne głaskanie → bonus od serwera, serduszka
  const p0 = (await w.api('/pet')).body;
  await Promise.all([pet(w), pet(o)]);
  const t0pet = Date.now(); // nagroda za głaskanie najwyżej co 15 s
  ok(await until(() => tid(w, 'together-burst').isVisible(), 3000), 'wspólne głaskanie: serduszka u Wojtka');
  await shot(w, 'e5-04-together');
  await w.waitForTimeout(800);
  const p1 = (await w.api('/pet')).body;
  ok(p1.coins === p0.coins + 3 || p1.coins > p0.coins, `bonus za wspólną chwilę (${p0.coins} → ${p1.coins} monet)`);
  const tg = sql(`select count(*) from xp_ledger where couple_id='${cid}' and source='pet_together'`);
  ok(tg === '1', `jeden bonus na wspólną chwilę (${tg})`);

  // ---------------- blokada zabawki: Ola trzyma piłkę, Wojtek nie może jej wziąć
  const oBall = await center(tid(o, 'toy-ball'));
  await o.mouse.move(oBall.x, oBall.y);
  await o.mouse.down();
  await o.mouse.move(oBall.x, oBall.y - 14, { steps: 3 });
  await o.mouse.move(200, 380, { steps: 10 });
  await w.waitForTimeout(600);
  const wBall = await center(tid(w, 'toy-ball'));
  const before = await w.locator('[data-testid="body-ball"]').count();
  await w.mouse.move(wBall.x, wBall.y);
  await w.mouse.down();
  await w.mouse.move(wBall.x, wBall.y - 14, { steps: 3 });
  await w.mouse.move(150, 380, { steps: 8 });
  await w.mouse.up();
  await w.waitForTimeout(400);
  ok((await w.locator('[data-testid="body-ball"]').count()) === before, 'piłka trzymana przez Olę: Wojtek jej nie bierze');
  ok(await w.getByText('Ola trzyma tę zabawkę').first().isVisible().catch(() => false), 'komunikat „Ola trzyma tę zabawkę”');
  await shot(w, 'e5-05-locked');
  // rzut w górę przez sufit → piłka spada z góry u Wojtka
  for (let i = 1; i <= 5; i++) await o.mouse.move(200, 380 - i * 70); // szybki ruch w górę = rzut przez sufit
  await o.mouse.up();
  const seenToast = until(() => w.getByText('Zabawka leci od: Ola!').first().isVisible(), 6000);
  ok(await until(async () => (await w.locator('[data-testid="body-ball"]').count()) > before, 5000), 'piłka rzucona przez Olę przylatuje na telefon Wojtka');
  ok(await seenToast, 'komunikat o zabawce od Oli');
  await shot(w, 'e5-06-ball-arrived');

  // ---------------- zmiana pokoju przez jedną osobę
  await tid(o, 'room-bath').click();
  ok(await until(async () => /w łazience/.test(await chipText(w))), 'Ola przechodzi do łazienki — Wojtek to widzi');
  ok(!(await tid(w, 'partner-hand').isVisible().catch(() => false)), 'palec Oli znika z salonu');

  // ---------------- bez internetu: głaskanie trafia do kolejki i wysyła się po połączeniu
  await tid(w, 'room-wardrobe').click(); // zwierzak stoi w miejscu (w salonie goni piłkę)
  await w.waitForTimeout(600);
  sql(`update pets set closeness=30 where couple_id='${cid}'`);
  await w.ctx.setOffline(true);
  await w.waitForTimeout(500);
  await w.waitForTimeout(Math.max(0, 16000 - (Date.now() - t0pet)));
  await pet(w, 40);
  ok(await until(async () => /do wysłania: 1/.test(await tid(w, 'pet-offline').innerText())), 'głaskanie bez internetu czeka w kolejce');
  await shot(w, 'e5-07-offline');
  await w.ctx.setOffline(false);
  ok(await until(async () => !(await tid(w, 'pet-offline').isVisible().catch(() => false)), 40000), 'kolejka wysłana po powrocie sieci (znacznik znika)');
  ok(await until(async () => (await w.api('/pet')).body.needs.closeness > 30, 8000), 'głaskanie z kolejki zapisane po połączeniu');

  // ---------------- historia
  await tid(w, 'pet-history-btn').click();
  ok(await until(() => tid(w, 'pet-history').isVisible()), 'historia opieki otwarta');
  ok(await until(() => tid(w, 'hist-together').isVisible()), 'w historii: wspólna chwila');
  await w.waitForTimeout(300);
  await shot(w, 'e5-08-history');
  await tid(w, 'history-close').click();

  // ---------------- wyjście z gry
  await o.goto(BASE + '/us');
  ok(await until(async () => !(await tid(w, 'partner-chip').isVisible().catch(() => false)), 5000), 'Ola wychodzi z gry — znacznik obecności znika');

  ok(!w.errs.length, `brak błędów konsoli (wojtek): ${w.errs.slice(0, 3).join(' | ')}`);
  ok(!o.errs.length, `brak błędów konsoli (ola): ${o.errs.slice(0, 3).join(' | ')}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FAIL` : '\nwszystko ok');
  process.exit(fails.length ? 1 : 0);
})();
