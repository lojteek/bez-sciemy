// E2E gry zwierzaka na dwóch kontach demo: adopcja (propozycja → przyjęcie), karta adopcyjna,
// kuchnia: karmienie przeciągnięciem jedzenia do pyszczka, chybienie (jedzenie wraca), głaskanie, lodówka.
// Użycie: node e2e/pet.cjs <katalog-zrzutów>. Resetuje zwierzaka pary demo (tylko lokalna baza dev).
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

async function login(b, who) {
  const tk = await (await fetch(API + '/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) })).json();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'pl', hasTouch: false });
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
};
async function drag(p, from, to, steps = 18) {
  await p.mouse.move(from.x, from.y);
  await p.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await p.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
    await p.waitForTimeout(16);
  }
  await p.mouse.up();
}
const center = async (l) => {
  const bb = await l.boundingBox();
  return { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
};

(async () => {
  require('fs').mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch();
  const w = await login(b, 'wojtek');
  const o = await login(b, 'ola');
  const cid = (await w.api('/couple')).body.id;
  execSync(`psql postgresql://bez:bez@localhost:5432/bezsciemy -qc "update pets set species='chmurka', adopt='{}', adopted_at=null, pantry='{}', fullness=40, energy=80, hygiene=70, joy=60, closeness=50, needs_at=now() where couple_id='${cid}'"`);
  await w.api('/garden'); // portfel startowy

  // ---------- adopcja ----------
  await go(w, '/us/pet');
  ok(await tid(w, 'adopt-room').isVisible(), 'ekran adopcji z pokojem');
  await shot(w, 'pet-01-adopt');
  await tid(w, 'adopt-pick-dog').click();
  await tid(w, 'look-fur-chocolate').click();
  await tid(w, 'look-ears-up').click();
  await tid(w, 'pers-energetic').click();
  await tid(w, 'adopt-name').fill('Pestka');
  await tid(w, 'adopt-propose').click();
  await w.waitForTimeout(800);
  ok(await tid(w, 'adopt-waiting').isVisible(), 'propozycja czeka na drugą osobę');
  const prop = (await o.api('/pet')).body.proposals;
  ok(Object.values(prop).some((x) => x.name === 'Pestka' && x.look.fur === 'chocolate'), 'serwer zapisał propozycję z wyglądem');

  await go(o, '/us/pet');
  ok(await tid(o, 'adopt-partner-proposal').isVisible(), 'druga osoba widzi propozycję');
  await shot(o, 'pet-02-proposal');
  await tid(o, 'adopt-accept').click();
  await o.waitForTimeout(1200);
  ok(await tid(o, 'adoption-card').isVisible(), 'karta adopcyjna po przyjęciu');
  await shot(o, 'pet-03-card');
  const g0 = (await w.api('/pet')).body;
  ok(g0.adopted && g0.species === 'dog' && g0.personality === 'energetic', 'adoptowany pies, energiczny');

  // ---------- kuchnia ----------
  await go(w, '/us/pet');
  if (await tid(w, 'card-go').isVisible().catch(() => false)) await tid(w, 'card-go').click();
  await w.waitForTimeout(800);
  ok(await tid(w, 'pet-stage').isVisible(), 'kuchnia: zwierzak w scenie');
  await shot(w, 'pet-04-kitchen');

  const stage = await tid(w, 'pet-stage').boundingBox();
  const mouth = await center(tid(w, 'pet-mouth'));
  // chybienie: upuszczone obok pyszczka wraca i nic nie znika
  const before = (await w.api('/pet')).body;
  let kib = await center(tid(w, 'food-kibble'));
  await drag(w, kib, { x: 40, y: stage.y + 30 });
  await w.waitForTimeout(900);
  const afterMiss = (await w.api('/pet')).body;
  ok(afterMiss.needs.fullness === before.needs.fullness, 'chybienie nie karmi');
  ok(await tid(w, 'food-kibble').isVisible(), 'jedzenie wróciło na półkę');

  // trafienie: karma do pyszczka
  kib = await center(tid(w, 'food-kibble'));
  await w.mouse.move(kib.x, kib.y);
  await w.mouse.down();
  for (let i = 1; i <= 20; i++) {
    await w.mouse.move(kib.x + ((mouth.x - kib.x) * i) / 20, kib.y + ((mouth.y + 28 - kib.y) * i) / 20);
    await w.waitForTimeout(16);
  }
  await w.waitForTimeout(250);
  await shot(w, 'pet-05-food-near');
  await w.mouse.up();
  await w.waitForTimeout(700);
  await shot(w, 'pet-06-eating');
  await w.waitForTimeout(2200);
  const fed = (await w.api('/pet')).body;
  ok(fed.needs.fullness > before.needs.fullness, `karmienie gestem podniosło sytość (${before.needs.fullness} → ${fed.needs.fullness})`);
  await shot(w, 'pet-07-after-eat');

  // głaskanie po głowie (ruch palcem po zwierzaku)
  const head = { x: stage.x + stage.width / 2, y: stage.y + stage.height * 0.18 };
  await w.mouse.move(head.x - 30, head.y);
  await w.mouse.down();
  for (let i = 0; i < 40; i++) {
    await w.mouse.move(head.x + Math.sin(i / 3) * 40, head.y + Math.cos(i / 4) * 8);
    await w.waitForTimeout(40);
  }
  await shot(w, 'pet-08-petting');
  await w.mouse.up();
  await w.waitForTimeout(800);
  const petted = (await w.api('/pet')).body;
  ok(petted.needs.closeness >= fed.needs.closeness, 'głaskanie zapisane (bliskość)');

  // lodówka: zakup produktu i pojawienie się na półce
  await tid(w, 'kitchen-fridge').click();
  await w.waitForTimeout(600);
  await shot(w, 'pet-09-fridge');
  await tid(w, 'buy-chicken').click();
  await w.waitForTimeout(900);
  const bought = (await w.api('/pet')).body;
  ok((bought.pantry.chicken ?? 0) >= 1, 'zakup w lodówce trafił do spiżarni');
  await tid(w, 'fridge-tab-cook').click();
  await w.waitForTimeout(400);
  await shot(w, 'pet-10-cooking');
  await tid(w, 'fridge-close').click();
  await w.waitForTimeout(500);
  ok(await tid(w, 'food-chicken').isVisible(), 'kurczak na półce');

  // druga osoba widzi tego samego zwierzaka
  await go(o, '/us/pet');
  if (await tid(o, 'card-go').isVisible().catch(() => false)) await tid(o, 'card-go').click();
  await o.waitForTimeout(600);
  ok((await tid(o, 'pet-name').textContent()) === 'Pestka', 'ten sam zwierzak u drugiej osoby');

  for (const p of [w, o]) ok(p.errs.length === 0, 'brak błędów konsoli: ' + p.errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails.length ? `\n${fails.length} FAIL` : '\nALL OK');
  process.exit(fails.length ? 1 : 0);
})();
