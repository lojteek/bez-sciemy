// E2E etapu 6 zwierzaka (konto demo, lokalna baza dev): wygląd psa i kota na każdym etapie rozwoju w pokoju,
// ekran „Rozwój” (pięć etapów, bieżący zaznaczony, postęp), uroczyste wejście w nowy etap po zmianie etapu
// na serwerze (raz na urządzenie) i sztuczka zablokowana do etapu. Przywraca stan zwierzaka na koniec.
// Wymaga adoptowanego zwierzaka (najpierw e2e/pet.cjs). Użycie: node e2e/petstage.cjs <katalog-zrzutów>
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

async function login(b, who) {
  const tk = await (await fetch(API + '/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) })).json();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pl' });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket|40[0-9]|429/.test(m.text()) && p.errs.push(m.text()));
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
  // karta adopcyjna pokazuje się raz na urządzeniu
  if (await p.locator('[data-testid="card-go"]').count()) {
    await p.locator('[data-testid="card-go"]').first().click();
    await p.waitForTimeout(900);
  }
};
async function drag(p, from, to, steps = 18) {
  await p.mouse.move(from.x, from.y);
  await p.mouse.down();
  // najpierw w górę (tacka bierze przedmiot ruchem w górę), potem do celu
  await p.mouse.move(from.x, from.y - 12, { steps: 3 });
  for (let i = 1; i <= steps; i++) {
    await p.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y - 12 + ((to.y - from.y + 12) * i) / steps);
    await p.waitForTimeout(16);
  }
  await p.mouse.up();
  await p.waitForTimeout(500);
}
const center = async (l) => {
  const bb = await l.boundingBox();
  return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
};
const box = async (l) => l.boundingBox();
const tc = async (p, id) => {
  const l = tid(p, id);
  await l.scrollIntoViewIfNeeded();
  await p.waitForTimeout(250);
  return center(l);
};

const XP = (lvl) => (lvl <= 1 ? 0 : Math.round(12 * (lvl - 1) ** 1.55)); // jak LEVEL_XP w backend/app/petgame/catalog.py
const STAGES = [['baby', 1], ['toddler', 5], ['young', 12], ['adult', 25], ['mature', 40]];
const NAMES = { dog: ['Szczeniak', 'Mały piesek', 'Młody pies', 'Dorosły pies', 'Dojrzały pies'], cat: ['Kociątko', 'Mały kotek', 'Młody kot', 'Dorosły kot', 'Dojrzały kot'] };

(async () => {
  const b = await chromium.launch();
  const w = await login(b, 'wojtek');
  const cid = (await w.api('/couple')).body.id;
  const orig = sql(`select species||'|'||care_xp||'|'||look::text from pets where couple_id='${cid}'`).split('|');
  ok(orig[0] === 'dog' || orig[0] === 'cat', `zwierzak adoptowany (${orig[0]})`);
  const setPet = (species, lvl, look) => sql(`update pets set species='${species}', care_xp=${XP(lvl)}, sleep_since=null${look ? `, look='${look}'::jsonb` : ''} where couple_id='${cid}'`);
  // test zmienia etap (i gatunek) w bazie wstecz, czego w grze nie ma — czyści więc też zapamiętany stan /pet
  const seen = (s) =>
    w.evaluate((v) => {
      localStorage.removeItem('c:/pet');
      localStorage.setItem('c:pet.stage.seen', JSON.stringify(v));
    }, s);

  // ---------------- każdy etap w salonie (pies, potem kot)
  for (const [sp, look] of [['dog', '{"fur":"honey","ears":"floppy","pattern":"patch_eye"}'], ['cat', '{"fur":"ginger","pattern":"tabby"}']]) {
    for (let i = 0; i < STAGES.length; i++) {
      const [st, lvl] = STAGES[i];
      setPet(sp, lvl, look);
      await seen(st);
      await go(w, '/us/pet');
      await tid(w, 'room-living').click();
      await w.waitForTimeout(900);
      const head = await tid(w, 'pet-level').innerText();
      ok(head.includes(NAMES[sp][i]), `${sp} ${st}: nagłówek „${head}”`);
      ok(!(await tid(w, 'grow-up').isVisible().catch(() => false)), `${sp} ${st}: bez animacji, gdy etap już widziany`);
      await shot(w, `e6-${sp}-${i + 1}-${st}`);
    }
  }

  // ---------------- ekran „Rozwój”
  setPet('dog', 14, '{"fur":"honey","ears":"floppy","pattern":"patch_eye"}');
  await seen('young');
  await go(w, '/us/pet');
  await tid(w, 'pet-level').click();
  ok(await tid(w, 'pet-growth').isVisible(), 'ekran rozwoju otwarty');
  ok((await w.locator('[data-testid^="growth-stage-"]').count()) === 5, 'pięć etapów');
  ok(/Teraz/.test(await tid(w, 'growth-stage-young').innerText()) && !/Teraz/.test(await tid(w, 'growth-stage-toddler').innerText()), 'bieżący etap zaznaczony');
  ok(/11 poz/.test(await tid(w, 'growth-next').innerText()), `postęp do następnego etapu („${await tid(w, 'growth-next').innerText()}”)`);
  ok(/Siad/.test(await tid(w, 'growth-stage-baby').innerText()), 'maluch: pierwsze sztuczki na liście');
  await shot(w, 'e6-growth-sheet');
  await tid(w, 'growth-stage-mature').scrollIntoViewIfNeeded();
  await shot(w, 'e6-growth-sheet-end');
  await tid(w, 'growth-close').click();
  ok(!(await tid(w, 'pet-growth').isVisible().catch(() => false)), 'ekran rozwoju zamknięty');

  // ---------------- sztuczka zablokowana do etapu
  await tid(w, 'room-play').click();
  await w.waitForTimeout(800);
  const lockId = 'trick-high_five';
  await (await tid(w, lockId)).scrollIntoViewIfNeeded();
  await tid(w, lockId).click();
  ok(await w.getByText(/przyjdzie z etapem „Dorosły pies” \(poziom 25\)/).first().isVisible().catch(() => false), 'zablokowana sztuczka mówi, od którego etapu');
  await shot(w, 'e6-trick-locked');

  // ---------------- wejście w nowy etap (etap na serwerze wyższy niż widziany na urządzeniu)
  await seen('young');
  setPet('dog', 25);
  await go(w, '/us/pet');
  ok(await tid(w, 'grow-up').isVisible(), 'animacja nowego etapu');
  await w.waitForTimeout(350);
  await shot(w, 'e6-growup-1-start');
  await w.waitForTimeout(2000);
  ok((await tid(w, 'grow-stage').innerText()) === 'Dorosły pies', 'nazwa nowego etapu');
  ok(/Przybij piątkę/.test(await tid(w, 'grow-up').innerText()), 'lista nowych sztuczek');
  await shot(w, 'e6-growup-2-end');
  await tid(w, 'grow-ok').click();
  ok(!(await tid(w, 'grow-up').isVisible().catch(() => false)), 'zamknięcie animacji');
  ok((await w.evaluate(() => localStorage.getItem('c:pet.stage.seen'))) === '"adult"', 'etap zapamiętany na urządzeniu');
  await go(w, '/us/pet');
  ok(!(await tid(w, 'grow-up').isVisible().catch(() => false)), 'po ponownym wejściu bez animacji');
  // kot: z kociątka prosto do dojrzałego (np. po długiej przerwie) — animacja pokazuje skok etapów
  setPet('cat', 40, '{"fur":"ginger","pattern":"tabby"}');
  await seen('baby');
  await go(w, '/us/pet');
  await w.waitForTimeout(2200);
  ok((await tid(w, 'grow-stage').innerText()) === 'Dojrzały kot', 'kot: nowy etap „Dojrzały kot”');
  await shot(w, 'e6-growup-cat');
  await tid(w, 'grow-ok').click();

  // ---------------- przywrócenie stanu
  sql(`update pets set species='${orig[0]}', care_xp=${orig[1]}, look='${orig.slice(2).join('|')}'::jsonb where couple_id='${cid}'`);
  ok(sql(`select species||care_xp from pets where couple_id='${cid}'`) === orig[0] + orig[1], 'stan zwierzaka przywrócony');
  ok(!w.errs.length, `brak błędów konsoli: ${w.errs.join(' | ')}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FAIL` : '\nwszystko ok');
  process.exit(fails.length ? 1 : 0);
})();
