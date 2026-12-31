// E2E etapu 4 zwierzaka (dwa konta demo, lokalna baza dev): garderoba (przeciągnięcie na właściwą część ciała,
// przymiarka → zakup, zły cel wraca z podpowiedzią, zdejmowanie, stylizacje i propozycja drugiej osoby),
// urządzanie pokoju (tapeta, mebel, zapis z zakupem), sklep z zabawkami, trening sztuczki gestem + smakołyk.
// Wymaga adoptowanego zwierzaka (najpierw e2e/pet.cjs). Użycie: node e2e/petshop.cjs <katalog-zrzutów>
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

(async () => {
  require('fs').mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch();
  const w = await login(b, 'wojtek');
  const o = await login(b, 'ola');
  const cid = (await w.api('/couple')).body.id;
  ok((await w.api('/pet')).body.adopted, 'zwierzak adoptowany');
  // czysty stan sklepu: bez zakupów ze sklepu, bez ubrań i wystroju, poziom 6, 900 monet
  sql(`delete from inventory where couple_id='${cid}' and source='shop'`);
  sql(`delete from coin_spends where couple_id='${cid}' and source='petshop'`);
  sql(`update pets set outfit='{}', looks='[]', decor='{}', decor_version=0, tricks='{}', care_xp=400, sleep_since=null, energy=90 where couple_id='${cid}'`);
  sql(`insert into xp_ledger (id, couple_id, source, source_id, amount, coins, created_at) values (gen_random_uuid(), '${cid}', 'e2e', 'shop-${Date.now()}', 0, 900, now())`);
  const g0 = (await w.api('/pet')).body;
  console.log('poziom', g0.pet_level.level, 'monety', g0.coins);

  // ---------------- garderoba
  await go(w, '/us/pet');
  await tid(w, 'room-wardrobe').click();
  await w.waitForTimeout(700);
  await shot(w, 'e4-01-wardrobe');
  const hatTile = tid(w, 'wear-hat_beret');
  const hc = await center(hatTile);
  // cel: nad oczami zwierzaka — szukamy obrysu postaci jako największego svg w scenie po lewej
  ok(await tid(w, 'zone-head').count(), 'postać w garderobie');
  const Z = async (s) => {
    const c = await center(tid(w, `zone-${s}`));
    return { x: c.x, y: c.y + 28 }; // przedmiot rysuje się nad palcem
  };
  // zły cel: czapka na łapy
  await drag(w, hc, await Z('feet'));
  ok(!(await tid(w, 'worn-head').count()), 'czapka upuszczona na łapy nie zostaje założona');
  ok(await tid(w, 'wear-hint').isVisible(), 'podpowiedź, gdzie założyć');
  await shot(w, 'e4-02-wrong-zone');
  // właściwy cel: głowa → przymiarka (nie kupiona)
  await drag(w, hc, await Z('head'));
  ok(await tid(w, 'worn-head').isVisible(), 'czapka przymierzona na głowie');
  ok(await tid(w, 'wear-buy').isVisible(), 'pasek „Kup” dla przymiarki');
  await shot(w, 'e4-03-try-on');
  const c1 = (await w.api('/pet')).body.coins;
  await tid(w, 'wear-buy').click();
  await w.waitForTimeout(1200);
  const g1 = (await w.api('/pet')).body;
  ok(g1.outfit.head === 'hat_beret', 'kupiona czapka założona (serwer)');
  ok(g1.coins === c1 - 40, `zapłacone 40 monet (${c1} → ${g1.coins})`);
  // okulary na oczy, buty na łapy (kupione przez API, zakładane gestem)
  for (const it of ['glasses_round', 'shoes_sneakers', 'tee_eye']) await w.api('/pet/shop/buy', { item: it, idem: 'e2e-' + it + Date.now() });
  await go(w, '/us/pet');
  await tid(w, 'room-wardrobe').click();
  await w.waitForTimeout(600);
  await tid(w, 'wtab-face').click();
  await drag(w, await tc(w, 'wear-glasses_round'), await Z('face'));
  await tid(w, 'wtab-feet').click();
  await drag(w, await tc(w, 'wear-shoes_sneakers'), await Z('feet'));
  await tid(w, 'wtab-body').click();
  await drag(w, await tc(w, 'wear-tee_eye'), await Z('body'));
  await w.waitForTimeout(800);
  const g2 = (await w.api('/pet')).body;
  ok(g2.outfit.face === 'glasses_round' && g2.outfit.feet === 'shoes_sneakers' && g2.outfit.body === 'tee_eye', `okulary, buty i koszulka założone gestem (${JSON.stringify(g2.outfit)})`);
  await shot(w, 'e4-04-dressed');
  // zapis stylizacji, zdejmowanie
  await tid(w, 'look-save').click();
  await w.waitForTimeout(800);
  ok((await w.api('/pet')).body.looks.length === 1, 'stylizacja zapisana');
  await tid(w, 'worn-feet').click();
  await w.waitForTimeout(800);
  ok(!(await w.api('/pet')).body.outfit.feet, 'stuknięcie w chip zdejmuje buty');
  // druga osoba proponuje stylizację, pierwsza ją przyjmuje
  const prop = await o.api('/pet/looks', { name: 'Na spacer', outfit: { head: 'hat_beret', face: 'glasses_round' }, propose: true });
  ok(prop.status === 200, 'propozycja stylizacji od drugiej osoby');
  await go(w, '/us/pet');
  await tid(w, 'room-wardrobe').click();
  await w.waitForTimeout(600);
  await tid(w, 'look-list').click();
  await w.waitForTimeout(500);
  await shot(w, 'e4-05-looks');
  const lid = prop.body.looks.find((l) => l.name === 'Na spacer').id;
  await tid(w, `look-wear-${lid}`).click();
  await w.waitForTimeout(1000);
  const g3 = (await w.api('/pet')).body;
  ok(g3.outfit.head === 'hat_beret' && !g3.outfit.body && !g3.looks.find((l) => l.id === lid).propose, 'propozycja przyjęta i założona');
  await shot(w, 'e4-06-look-worn');

  // ---------------- urządzanie salonu
  await tid(w, 'room-living').click();
  await w.waitForTimeout(800);
  await tid(w, 'pet-decorate').click();
  await w.waitForTimeout(500);
  ok(await tid(w, 'decorator').isVisible(), 'tryb urządzania');
  await tid(w, 'dtab-wallpaper').click();
  await drag(w, await tc(w, 'decor-wp_stars'), { x: 195, y: 260 });
  await tid(w, 'dtab-floor').click();
  await drag(w, await tc(w, 'decor-fl_oak'), { x: 195, y: 520 });
  await tid(w, 'dtab-furniture').click();
  await drag(w, await tc(w, 'decor-f_armchair'), { x: 300, y: 470 });
  await tid(w, 'dtab-decor').click();
  await drag(w, await tc(w, 'decor-d_clock'), { x: 90, y: 260 });
  await w.waitForTimeout(400);
  ok(await tid(w, 'handle-f_armchair').isVisible(), 'fotel stoi w pokoju (uchwyt)');
  // przesunięcie fotela palcem
  const a0 = await center(tid(w, 'handle-f_armchair'));
  await w.mouse.move(a0.x, a0.y);
  await w.mouse.down();
  await w.mouse.move(a0.x - 60, a0.y + 10, { steps: 12 });
  await w.mouse.up();
  await w.waitForTimeout(300);
  const a1 = await center(tid(w, 'handle-f_armchair'));
  ok(a1.x < a0.x - 30, 'fotel przesunięty');
  await shot(w, 'e4-07-decorating');
  const c2 = (await w.api('/pet')).body.coins;
  await tid(w, 'decor-save').click();
  await w.waitForTimeout(2000);
  const g4 = (await w.api('/pet')).body;
  const lv = g4.decor.living || {};
  ok(lv.wall === 'wp_stars' && lv.floor === 'fl_oak' && (lv.items || []).some((x) => x.id === 'f_armchair') && (lv.items || []).some((x) => x.id === 'd_clock'), `salon zapisany (${JSON.stringify(lv)})`);
  ok(g4.coins < c2, `rzeczy kupione przy zapisie (${c2} → ${g4.coins})`);
  ok(!(await tid(w, 'decorator').count()), 'tryb urządzania zamknięty');
  await w.waitForTimeout(600);
  await shot(w, 'e4-08-living-decorated');
  // druga osoba widzi nowy salon
  await go(o, '/us/pet');
  await tid(o, 'room-living').click();
  await o.waitForTimeout(900);
  ok(await tid(o, 'placed-f_armchair').isVisible(), 'druga osoba widzi fotel');
  await shot(o, 'e4-09-partner-sees');
  // sypialnia: łóżko
  await tid(w, 'room-bedroom').click();
  await w.waitForTimeout(800);
  await tid(w, 'pet-decorate').click();
  await tid(w, 'dtab-bed').click();
  await drag(w, await tc(w, 'decor-bed_basket'), { x: 250, y: 420 });
  await tid(w, 'decor-save').click();
  await w.waitForTimeout(1800);
  ok(((await w.api('/pet')).body.decor.bedroom || {}).bed === 'bed_basket', 'nowe łóżko w sypialni');
  await shot(w, 'e4-10-bedroom-bed');

  // ---------------- sklep z zabawkami
  await tid(w, 'room-living').click();
  await w.waitForTimeout(700);
  await tid(w, 'toy-shop').click();
  await tid(w, 'buy-toy_duck').click();
  await w.waitForTimeout(200);
  await shot(w, 'e4-11-toyshop');
  await tid(w, 'buy-toy_duck').click();
  await w.waitForTimeout(1000);
  ok((await w.api('/pet')).body.catalog.find((x) => x.id === 'toy_duck').owned, 'kaczka kupiona (drugie stuknięcie)');
  await tid(w, 'toyshop-close').click();
  await w.waitForTimeout(400);
  ok(await tid(w, 'toy-toy_duck').isVisible(), 'kaczka na tacce');
  await drag(w, await tc(w, 'toy-toy_duck'), { x: 150, y: 330 });
  await w.waitForTimeout(1200);
  await shot(w, 'e4-12-duck-thrown');

  // ---------------- sztuczki
  sql(`update pets set tricks='{\\"sit\\": 96}' where couple_id='${cid}'`);
  sql(`delete from usage_counters where couple_id='${cid}' and key like 'trick:%'`); // ponowne uruchomienie tego samego dnia: dzienny limit nagród sztuczki od zera
  await go(w, '/us/pet');
  await tid(w, 'room-play').click();
  await w.waitForTimeout(800);
  await shot(w, 'e4-13-play');
  await tid(w, 'trick-sit').click();
  await w.waitForTimeout(300);
  // zły gest
  await drag(w, { x: 120, y: 330 }, { x: 280, y: 330 });
  ok((await tid(w, 'trick-hint').innerText()).length > 0, 'podpowiedź gestu');
  let got = false;
  for (let i = 0; i < 5 && !got; i++) {
    await drag(w, { x: 195, y: 230 }, { x: 195, y: 420 }, 14); // przesunięcie w dół = siad
    await w.waitForTimeout(1300);
    got = await tid(w, 'trick-treat').isVisible().catch(() => false);
  }
  ok(got, 'gest w dół → udana próba → smakołyk');
  await shot(w, 'e4-14-trick-success');
  const mouth = await w.evaluate(() => null);
  void mouth;
  // smakołyk do pyszczka: pyszczek ~ środek głowy postaci
  const sc = await w.evaluate(() => {
    const svgs = [...document.querySelectorAll('svg')].map((s) => s.getBoundingClientRect()).filter((r) => r.width > 200 && r.width < 320);
    svgs.sort((a, b) => b.width - a.width);
    return svgs[0] ? { x: svgs[0].left, y: svgs[0].top, w: svgs[0].width } : null;
  });
  const t0 = await center(tid(w, 'trick-treat'));
  const before = (await w.api('/pet')).body.tricks.sit;
  for (const fy of [0.42, 0.38, 0.47]) {
    if (!(await tid(w, 'trick-treat').isVisible().catch(() => false))) break;
    await w.mouse.move(t0.x, t0.y);
    await w.mouse.down();
    await w.mouse.move(sc.x + sc.w * 0.5, sc.y + sc.w * fy, { steps: 14 });
    await w.mouse.up();
    await w.waitForTimeout(1400);
  }
  const after = (await w.api('/pet')).body.tricks.sit;
  ok(after > before, `smakołyk podnosi opanowanie (${before} → ${after})`);
  await shot(w, 'e4-15-trick-mastered');

  ok(!w.errs.length, `brak błędów konsoli (wojtek): ${w.errs.slice(0, 3).join(' | ')}`);
  ok(!o.errs.length, `brak błędów konsoli (ola): ${o.errs.slice(0, 3).join(' | ')}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FAIL` : '\nwszystko ok');
  process.exit(fails.length ? 1 : 0);
})();
