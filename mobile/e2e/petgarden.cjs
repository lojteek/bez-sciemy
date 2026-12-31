// E2E etapu 8: ogródek w świecie zwierzaka (kopanie pocieraniem, konewka przeciągnięta na roślinę, motyl,
// drzewo, znalezisko → powiadomienie u drugiej osoby), niespodzianka w salonie (podniesienie wieczka gestem),
// efekty kosmetyczne (zakładka „Efekty”, wybuch przy głaskaniu) i widżety zwierzaka zgodne ze stanem z gry.
// Wymaga adoptowanego zwierzaka (e2e/pet.cjs) i API uruchomionego z BZ_DEV_PET_SURPRISE=1 (tylko dev).
// Użycie: node e2e/petgarden.cjs <katalog-zrzutów>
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
  p.api = (path, body) =>
    fetch(API + path, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + tk.access, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
  return p;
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
  const ola = await login(b, 'ola');
  const cid = (await p.api('/couple')).body.id;
  const olaId = (await ola.api('/me')).body.user.id;
  // dzisiejsze znalezisko jeszcze nie wykopane, niespodzianka nieotwarta
  sql(`delete from garden_actions where couple_id='${cid}' and action='pet_find' and created_at::date = current_date`);
  sql(`delete from xp_ledger where couple_id='${cid}' and source='pet_surprise'`);
  sql(`delete from notifications where title_key in ('pet_found','pet_surprise')`);
  sql(`update pets set adopted_at = now() - interval '5 days', sleep_since = null where couple_id='${cid}'`);

  // ---------------- ogródek ----------------
  await openRoom(p, 'garden');
  ok(await has(p, 'garden-scene'), 'ogródek: pokój otwiera się z linku ?room=garden');
  ok(await has(p, 'butterfly-0'), 'ogródek: motyle');
  await shot(p, 'e8-01-garden');
  const sc = await bbox(p, 'garden-scene');
  const g0 = (await p.api('/garden')).body;
  // kopczyk: w = szerokość sceny, kopczyk na dig_spot * w, na wysokości 0.84 sceny
  const mx = sc.x + g0.pet.dig_spot * sc.width;
  const my = sc.y + sc.height * 0.84;
  await p.mouse.move(mx, my);
  await p.mouse.down();
  for (let i = 0; i < 16; i++) {
    await p.mouse.move(mx + (i % 2 ? 26 : -26), my, { steps: 3 });
    await wait(p, 70);
  }
  await p.mouse.up();
  await tid(p, 'garden-found').waitFor({ timeout: 6000 }).catch(() => {});
  ok(await has(p, 'garden-found'), 'ogródek: pocieranie kopczyka → znalezisko');
  await shot(p, 'e8-02-found');
  const g1 = (await p.api('/garden')).body;
  ok(g1.pet.found_today === true, 'ogródek: serwer zapisał znalezisko (raz dziennie)');
  const nf = sql(`select count(*) from notifications where user_id='${olaId}' and title_key='pet_found'`);
  ok(nf === '1', 'ogródek: druga osoba dostaje powiadomienie o znalezisku');
  if (await has(p, 'garden-found')) await tid(p, 'garden-found').click();
  await wait(p, 400);

  // konewka z tacki na roślinę (jeśli któraś może dziś pić)
  const can = await bbox(p, 'garden-can');
  const plants = g1.plants.filter((x) => !x.archived && x.x != null);
  if (plants.length && can) {
    const w0 = g1.water;
    const bedY = sc.y + sc.height * 0.7;
    const n = Math.min(plants.length, 5);
    const x0 = sc.width * 0.34;
    const x1 = sc.width * (g1.items.some((i) => i.item_id === 'pet_house') ? 0.72 : 0.92);
    let watered = false;
    for (let i = 0; i < n && !watered; i++) {
      const px = sc.x + (n === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (n - 1));
      await p.mouse.move(can.x + can.width / 2, can.y + can.height / 2);
      await p.mouse.down();
      await p.mouse.move(px, bedY - 40, { steps: 12 });
      await shot(p, 'e8-03-can');
      await p.mouse.up();
      await wait(p, 1200);
      watered = (await p.api('/garden')).body.water < w0;
    }
    const any = (await p.api('/garden')).body;
    ok(watered || any.plants.every((x) => !x.needs_water), 'ogródek: konewka przeciągnięta na roślinę podlewa (albo wszystkie już napojone)');
  }
  // motyl: stuknięcie → pies goni
  const bf = await bbox(p, 'butterfly-0');
  if (bf) await p.mouse.click(bf.x + bf.width / 2, bf.y + bf.height / 2);
  await wait(p, 900);
  await shot(p, 'e8-04-butterfly');
  // drzewo związku: odpoczynek w cieniu
  await p.mouse.click(sc.x + sc.width * 0.14, sc.y + sc.height * 0.4);
  await wait(p, 2600);
  await shot(p, 'e8-05-tree');
  ok(p.errs.length === 0, `ogródek: bez błędów konsoli ${p.errs.slice(0, 2).join(' | ')}`);

  // ---------------- niespodzianka ----------------
  await openRoom(p, 'living');
  ok(await has(p, 'surprise-gift'), 'niespodzianka: prezent w salonie');
  await shot(p, 'e8-06-gift');
  const gb = await bbox(p, 'surprise-gift');
  if (gb) {
    const c0 = (await p.api('/pet')).body;
    await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height * 0.3);
    await p.mouse.down();
    await p.mouse.move(gb.x + gb.width / 2, gb.y - 40, { steps: 6 });
    await p.mouse.up(); // za mało — wieczko wraca
    await wait(p, 600);
    ok(!(await has(p, 'surprise-result')), 'niespodzianka: krótkie pociągnięcie nie otwiera');
    await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height * 0.3);
    await p.mouse.down();
    await p.mouse.move(gb.x + gb.width / 2, gb.y - 140, { steps: 14 });
    await p.mouse.up();
    await tid(p, 'surprise-result').waitFor({ timeout: 5000 }).catch(() => {});
    ok(await has(p, 'surprise-result'), 'niespodzianka: podniesienie wieczka otwiera prezent');
    await shot(p, 'e8-07-gift-open');
    const c1 = (await p.api('/pet')).body;
    ok(c1.surprise?.opened === true && (c1.coins > c0.coins || JSON.stringify(c1.pantry) !== JSON.stringify(c0.pantry)), 'niespodzianka: nagroda z serwera (monety albo przysmak)');
    const again = await ola.api('/pet/surprise/open', { idem: idem() });
    ok(again.status === 200 && again.body.gift === null, 'niespodzianka: druga osoba nie dostaje nagrody drugi raz');
  }

  // ---------------- efekty ----------------
  await p.api('/pet/shop/buy', { item: 'fx_hearts', idem: idem() });
  await p.api('/pet/shop/buy', { item: 'fx_sparkles', idem: idem() });
  await openRoom(p, 'wardrobe');
  await tid(p, 'wtab-aura').click();
  await wait(p, 700);
  await shot(p, 'e8-08-effects-tab');
  const wr = await p.api('/pet/wear', { outfit: { aura: 'fx_hearts' } });
  ok(wr.status === 200 && wr.body.outfit.aura === 'fx_hearts', 'efekty: zakładanie efektu (slot aura)');
  await openRoom(p, 'living');
  ok(await has(p, 'aura-fx_hearts'), 'efekty: efekt widoczny przy zwierzaku');
  const st = await bbox(p, 'pet-stage');
  if (st) {
    await p.mouse.click(st.x + st.width / 2, st.y + st.height * 0.3);
    await wait(p, 450);
    await shot(p, 'e8-09-effect-burst');
  }
  const xp0 = sql(`select care_xp from pets where couple_id='${cid}'`);
  sql(`update pets set care_xp=greatest(care_xp, 20000) where couple_id='${cid}'`); // konfetti wymaga poziomu 10 — sprawdzamy tu tylko blokadę Premium
  sql(`delete from inventory where couple_id='${cid}' and item_id='fx_confetti'`);
  const prem = (await p.api('/pet')).body.premium;
  const conf = await p.api('/pet/shop/buy', { item: 'fx_confetti', idem: idem() });
  sql(`update pets set care_xp=${xp0} where couple_id='${cid}'`);
  ok(prem ? conf.status === 200 : conf.status === 403, `efekty: konfetti tylko w Premium (premium=${prem}, status=${conf.status})`);
  await p.api('/pet/wear', { outfit: { aura: null } });
  ok(p.errs.length === 0, `salon i garderoba: bez błędów konsoli ${p.errs.slice(0, 2).join(' | ')}`);

  // ---------------- widżety ----------------
  await p.goto(BASE + '/widgets', { waitUntil: 'networkidle' });
  await wait(p, 1500);
  const snap = (await p.api('/widgets/snapshot')).body.pet;
  for (const k of ['pet', 'pet_mood', 'pet_room', 'pet_names', 'garden_pet']) {
    const tab = p.getByRole('tab', { name: new RegExp('^' + { pet: 'Zwierzak', pet_mood: 'Humor zwierzaka', pet_room: 'Zwierzak w pokoju', pet_names: 'Zwierzak i Wy', garden_pet: 'Zwierzak w ogródku' }[k] + '$') });
    await tab.first().scrollIntoViewIfNeeded();
    await tab.first().click();
    await wait(p, 900);
    ok(await has(p, `wpet-${k}`), `widżety: podgląd „${k}”`);
    await shot(p, `e8-10-widget-${k}`);
  }
  const wt = await tid(p, 'wpet-garden_pet').innerText().catch(() => '');
  ok(wt.includes(snap.name), 'widżety: imię zwierzaka z prawdziwego stanu');
  // stan z gry: śpi → widżet pokazuje sen
  sql(`update pets set sleep_since = now() where couple_id='${cid}'`);
  const s2 = (await p.api('/widgets/snapshot')).body.pet;
  ok(s2.asleep === true && s2.mood === 'sleeping', 'widżety: śpiący zwierzak = śpiący widżet');
  await p.reload({ waitUntil: 'networkidle' });
  await wait(p, 1500);
  const tab = p.getByRole('tab', { name: /^Humor zwierzaka/ });
  await tab.first().scrollIntoViewIfNeeded();
  await tab.first().click();
  await wait(p, 900);
  ok((await tid(p, 'wpet-pet_mood').innerText().catch(() => '')).includes('słodki sen'), 'widżety: podgląd pokazuje sen');
  await shot(p, 'e8-11-widget-asleep');
  sql(`update pets set sleep_since = null where couple_id='${cid}'`);
  ok(p.errs.length === 0, `widżety: bez błędów konsoli ${p.errs.slice(0, 2).join(' | ')}`);

  await b.close();
  console.log(fails.length ? `\n${fails.length} FAIL` : '\nwszystko ok');
  process.exit(fails.length ? 1 : 0);
})();
