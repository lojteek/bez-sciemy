// E2E etapu 7 (minigry), konto demo, lokalna baza dev. Każda z 10 gier: instrukcja → odliczanie → prawdziwe
// sterowanie (mysz jak palec) → koniec gry → ekran końca z wynikiem, monetami i „Jeszcze raz”. Do tego rekordy
// w salonie gier, rywalizacja z drugą osobą (rekord widoczny u drugiego konta), dzienny limit monet i dwie gry
// wspólne na dwóch telefonach (wieża i memory: zaproszenie, dołączenie, ruchy na zmianę, ten sam wynik).
// Wymaga adoptowanego zwierzaka (najpierw e2e/pet.cjs). Użycie: node e2e/petgames.cjs <katalog-zrzutów>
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
const text = async (p, id) => ((await has(p, id)) ? (await tid(p, id).innerText()).trim() : '');
const wait = (p, ms) => p.waitForTimeout(ms);
async function center(l) {
  const bb = await l.boundingBox();
  return bb ? { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, w: bb.width, h: bb.height } : null;
}
async function openPet(p) {
  await p.goto(BASE + '/us/pet', { waitUntil: 'networkidle' });
  await wait(p, 1400);
  if (await has(p, 'card-go')) {
    await tid(p, 'card-go').click();
    await wait(p, 800);
  }
  if (await has(p, 'grow-ok')) {
    await wait(p, 1800); // nowy etap rozwoju pokazuje się raz
    await tid(p, 'grow-ok').click();
    await wait(p, 600);
  }
  await tid(p, 'room-games').click();
  await wait(p, 1400);
}
async function begin(p, id, coop = false) {
  const btn = tid(p, coop ? `mg-coop-${id}` : `mg-play-${id}`);
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await p.locator('[data-testid="mg-start"], [data-testid="mg-wait"]').first().waitFor({ timeout: 8000 });
}
async function start(p, id) {
  ok((await text(p, 'mg-how')).length > 40, `${id}: instrukcja przed grą`);
  await tid(p, 'mg-start').click();
  await tid(p, 'mg-count').waitFor({ timeout: 3000 });
  await p.locator('[data-testid="mg-count"]').waitFor({ state: 'detached', timeout: 6000 });
}
const ended = async (p, ms) => {
  try {
    await tid(p, 'mg-final').waitFor({ timeout: ms });
    return true;
  } catch {
    return false;
  }
};
async function finishCheck(p, id, minScore = 0) {
  const isEnd = await ended(p, 4000);
  ok(isEnd, `${id}: ekran końca`);
  if (!isEnd) return 0;
  await wait(p, 500);
  const score = Number(await text(p, 'mg-final'));
  ok(score >= minScore, `${id}: wynik ${score} (min. ${minScore})`);
  ok(await has(p, 'mg-again'), `${id}: „Jeszcze raz”`);
  ok((await has(p, 'mg-coins')) || (await has(p, 'mg-err')), `${id}: nagroda albo komunikat`);
  await shot(p, `e7-${id}-end`);
  return score;
}
const sceneBox = async (p, id) => center(tid(p, `game-${id}`));

// --- sterowanie poszczególnych gier ---
// środek pierwszej widocznej bańki danego rodzaju (bańki rodzą się pod ekranem)
const bubbleAt = (p, kind) =>
  p.locator(`[data-testid="bubble-${kind}"]`).evaluateAll((els) => {
    const r = els.map((e) => e.getBoundingClientRect()).find((b) => b.y > 140 && b.y + b.height < window.innerHeight - 20);
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
const PLAY = {
  async snack(p) {
    const s = await sceneBox(p, 'snack');
    const y = s.y + s.h * 0.4;
    await p.mouse.move(s.x, y);
    await p.mouse.down();
    let shotDone = false;
    for (let i = 0; i < 70; i++) {
      // idź pod najniższą dobrą przekąskę
      const items = await p.locator('[data-testid^="snack-"]').evaluateAll((els) =>
        els.map((e) => ({ id: e.getAttribute('data-testid'), r: e.getBoundingClientRect() })).filter((x) => x.id !== 'snack-pet'),
      );
      const good = items.filter((x) => !/rock|burr/.test(x.id)).sort((a, b) => b.r.y - a.r.y)[0];
      if (good) await p.mouse.move(good.r.x + good.r.width / 2, y, { steps: 3 });
      if (i === 40 && !shotDone) {
        await shot(p, 'e7-snack-play');
        shotDone = true;
      }
      if (await has(p, 'mg-final')) break;
      await wait(p, 60);
    }
    await p.mouse.up(); // potem stoi w miejscu: upuszczone przekąski kończą grę
    await ended(p, 40000);
  },
  async jump(p) {
    const s = await sceneBox(p, 'jump');
    // trzymaj palec nad najbliższą deską powyżej zwierzaka
    for (let i = 0; i < 60 && !(await has(p, 'mg-final')); i++) {
      const pet = await center(tid(p, 'jump-pet'));
      const ledges = await p.locator('[data-testid^="ledge-"]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
      const t = ledges.filter((r) => pet && r.y < pet.y + 30 && r.y > pet.y - 260).sort((a, b) => b.y - a.y)[0];
      if (t) {
        await p.mouse.move(t.x + t.width / 2, s.y);
        await p.mouse.down();
      }
      if (i === 30) await shot(p, 'e7-jump-play');
      await wait(p, 90);
    }
    await p.mouse.up();
    // bez sterowania zwierzak skacze w miejscu, aż zabraknie desek pod nim
    if (!(await ended(p, 30000))) return 'close';
  },
  async runner(p) {
    const s = await sceneBox(p, 'runner');
    for (let i = 0; i < 400 && !(await has(p, 'mg-final')); i++) {
      if (i > 120) {
        await wait(p, 100); // przestaje skakać: przeszkody kończą bieg
        continue;
      }
      const pet = await center(tid(p, 'runner-pet'));
      const obs = await p.locator('[data-testid^="hurdle-"]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
      const near = pet && obs.find((r) => r.x > pet.x && r.x - pet.x < 120);
      if (near) await p.mouse.click(s.x, s.y);
      if (i === 25) await shot(p, 'e7-runner-play');
      await wait(p, 50);
    }
  },
  async bubbles(p) {
    let good = 0;
    for (let i = 0; i < 200 && good < 6; i++) {
      const want = (await text(p, 'bubbles-want')).includes('jedzenie') ? 'food' : 'toy';
      const c = await bubbleAt(p, want);
      if (c) {
        await p.mouse.click(c.x, c.y);
        good += 1;
      }
      await wait(p, 120);
    }
    await shot(p, 'e7-bubbles-play');
    // potem celowo złe bańki: każda zabiera serce
    for (let i = 0; i < 200 && !(await has(p, 'mg-final')); i++) {
      const want = (await text(p, 'bubbles-want')).includes('jedzenie') ? 'food' : 'toy';
      const c = await bubbleAt(p, want === 'food' ? 'toy' : 'food');
      if (c) await p.mouse.click(c.x, c.y);
      await wait(p, 150);
    }
  },
  async keepy(p) {
    const s = await sceneBox(p, 'keepy');
    for (let i = 0; i < 400 && !(await has(p, 'mg-final')); i++) {
      const c = await center(tid(p, 'keepy-ball'));
      if (c && c.y > s.y && i < 300) await p.mouse.click(c.x + 4, c.y);
      if (i === 60) await shot(p, 'e7-keepy-play');
      await wait(p, 40);
    }
  },
  async memory(p) {
    const seen = {};
    const label = async (i) => (await tid(p, `card-${i}`).getAttribute('aria-label')) || '';
    const flip = async (i) => {
      await tid(p, `card-${i}`).click();
      await wait(p, 120);
      return label(i);
    };
    const n = await p.locator('[data-testid^="card-"]').count();
    let pairs = 0;
    for (let i = 0; i < n && pairs < 4; i++) {
      if (/^Karta/.test(await label(i)) === false) continue; // już odkryta
      const a = await flip(i);
      const j = Object.keys(seen).find((k) => seen[k] === a && Number(k) !== i);
      if (j !== undefined) {
        await flip(Number(j));
        pairs += 1;
        delete seen[j];
        continue;
      }
      const k = i + 1 < n ? i + 1 : 0;
      const bb = await flip(k);
      if (a === bb) pairs += 1;
      else {
        seen[i] = a;
        seen[k] = bb;
        await wait(p, 950);
      }
      i = Math.max(i, k);
    }
    await shot(p, 'e7-memory-play');
    ok(pairs >= 2, `memory: znalezione pary (${pairs})`);
    await wait(p, 300);
    return 'close';
  },
  async hide(p) {
    for (let r = 0; r < 12 && !(await has(p, 'mg-final')); r++) {
      await p.waitForFunction(() => /Gdzie jest/.test(document.querySelector('[data-testid="hide-hint"]')?.textContent || '') || document.querySelector('[data-testid="mg-final"]'), null, { timeout: 15000 });
      if (await has(p, 'mg-final')) break;
      if (r === 0) await shot(p, 'e7-hide-play');
      await tid(p, 'basket-0').click();
      await wait(p, 1500);
    }
  },
  async cook(p) {
    let done = 0;
    for (let i = 0; i < 40 && done < 3; i++) {
      const order = await p.locator('[data-testid^="order-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid').split('-').slice(2).join('-')));
      if (!order.length) {
        await wait(p, 100);
        continue;
      }
      for (const ing of order) await tid(p, `ing-${ing}`).click();
      if (done === 1) await shot(p, 'e7-cook-play');
      done += 1;
      await wait(p, 250);
    }
    // złe składniki i czekanie: zamówienia przepadają, serca się kończą
    for (let i = 0; i < 80 && !(await has(p, 'mg-final')); i++) await wait(p, 500);
  },
  async course(p) {
    for (let i = 0; i < 6 && !(await has(p, 'mg-final')); i++) {
      const c = await center(tid(p, 'course-pet'));
      await p.mouse.move(c.x, c.y + 20);
      await p.mouse.down();
      // prosto w górę: na krętym torze w końcu zejdzie ze ścieżki
      for (let k = 1; k <= 30; k++) await p.mouse.move(c.x, c.y + 20 - k * 14, { steps: 2 });
      if (i === 0) await shot(p, 'e7-course-play');
      await p.mouse.up();
      await wait(p, 1000);
    }
  },
  async tower(p) {
    const s = await sceneBox(p, 'tower');
    for (let i = 0; i < 40 && !(await has(p, 'mg-final')); i++) {
      await p.mouse.click(s.x, s.y);
      if (i === 5) await shot(p, 'e7-tower-play');
      await wait(p, 420);
    }
  },
};

(async () => {
  const b = await chromium.launch();
  const w = await login(b, 'wojtek');
  const o = await login(b, 'ola');
  const cid = (await w.api('/couple')).body.id;
  ok(!!sql(`select id from pets where couple_id='${cid}' and species is not null`), 'zwierzak adoptowany');
  sql(`update pets set sleep_since=null where couple_id='${cid}'`);
  sql(`delete from pet_game_runs where couple_id='${cid}'`);
  sql(`delete from xp_ledger where couple_id='${cid}' and source='minigame'`);
  const coins0 = (await w.api('/pet')).body.coins;

  await openPet(w);
  ok(await has(w, 'room-games-view'), 'salon gier otwarty');
  ok((await text(w, 'mg-coins-left')).includes('80/80'), 'pełny dzienny limit monet z gier');
  ok((await w.locator('[data-testid^="mg-card-"]').count()) === 10, '10 minigier na liście');
  await shot(w, 'e7-arcade');

  const scores = {};
  for (const id of ['snack', 'jump', 'runner', 'bubbles', 'keepy', 'hide', 'cook', 'course', 'tower', 'memory']) {
    await begin(w, id);
    if (id === 'snack') await shot(w, 'e7-snack-intro');
    await start(w, id);
    const r = await PLAY[id](w);
    if (r === 'close') {
      const before = Number(await text(w, 'mg-score'));
      await tid(w, 'mg-close').click(); // wyjście w trakcie zapisuje wynik
      await wait(w, 1500);
      if (id === 'memory') ok(before >= 20, `memory: wynik w trakcie ${before}`);
      const best = (await w.api('/pet/games')).body.games.find((g) => g.id === id).best.me;
      ok(best === before, `${id}: wyjście w trakcie zapisało wynik (${best})`);
      scores[id] = before;
    } else {
      scores[id] = await finishCheck(w, id, ['bubbles', 'cook', 'keepy'].includes(id) ? 2 : 0);
      if (id === 'snack') {
        // „Jeszcze raz” zaczyna nową rozgrywkę od instrukcji
        await tid(w, 'mg-again').click();
        await tid(w, 'mg-start').waitFor({ timeout: 6000 });
        ok(await has(w, 'mg-how'), 'snack: „Jeszcze raz” → nowa gra');
      }
      await tid(w, 'mg-close').click();
      await wait(w, 900);
    }
    ok(!(await has(w, 'minigame')), `${id}: powrót do salonu gier`);
  }
  console.log('wyniki', JSON.stringify(scores));
  await wait(w, 1500);
  const best = await text(w, 'mg-best-snack');
  ok(best.includes('Twój rekord') || scores.snack === 0, `rekord w salonie gier (${best})`);
  const left = await text(w, 'mg-coins-left');
  const coins1 = (await w.api('/pet')).body.coins;
  ok(coins1 > coins0 || left.includes('80/80'), `monety z gier trafiły do wspólnego portfela (${coins0} → ${coins1}, ${left})`);
  await shot(w, 'e7-arcade-records');

  // rywalizacja: rekord jednej osoby widać u drugiej, z zachętą do pobicia
  await openPet(o);
  const ob = await text(o, 'mg-best-cook');
  ok(ob.includes('Wojtek'), `rekord Wojtka widoczny u Oli (${ob})`);
  await begin(o, 'cook');
  ok((await text(o, 'mg-beat')).includes('Wojtek'), 'zachęta „Rekord do pobicia” w instrukcji');
  await shot(o, 'e7-rival-intro');
  await tid(o, 'mg-close').click();
  await wait(o, 600);

  // gra wspólna: wieża na dwóch telefonach
  await begin(w, 'tower', true);
  ok(await has(w, 'mg-wait'), 'wieża razem: czekanie na drugą osobę');
  await shot(w, 'e7-coop-wait');
  await tid(o, 'mg-invite').waitFor({ timeout: 6000 });
  ok((await text(o, 'mg-invite')).includes('Wojtek'), 'zaproszenie do gry u Oli');
  await shot(o, 'e7-coop-invite');
  await tid(o, 'mg-invite-join').click();
  for (const p of [w, o]) await tid(p, 'game-tower').waitFor({ timeout: 12000 });
  for (const p of [w, o]) await p.locator('[data-testid="mg-count"]').waitFor({ state: 'detached', timeout: 12000 });
  ok((await text(w, 'tower-turn')).includes('Twój ruch') && (await text(o, 'tower-turn')).includes('Ruch: Wojtek'), 'ruchy na zmianę: zaczyna Wojtek');
  const sw = await sceneBox(w, 'tower');
  await w.mouse.click(sw.x, sw.y);
  await wait(w, 700);
  ok((await text(o, 'tower-turn')).includes('Twój ruch'), 'po klocku Wojtka ruch ma Ola');
  ok((await text(o, 'mg-score')) === (await text(w, 'mg-score')), `ten sam wynik na obu telefonach (${await text(w, 'mg-score')})`);
  await shot(o, 'e7-coop-tower-ola');
  const so = await sceneBox(o, 'tower');
  await o.mouse.click(so.x, so.y);
  await wait(o, 700);
  ok((await text(w, 'tower-turn')).includes('Twój ruch'), 'po klocku Oli ruch wraca do Wojtka');
  await shot(w, 'e7-coop-tower-wojtek');
  // dalej na zmianę aż do pudła
  for (let i = 0; i < 30 && !(await has(w, 'mg-final')) && !(await has(o, 'mg-final')); i++) {
    const p = (await text(w, 'tower-turn')).includes('Twój ruch') ? w : o;
    const s = await sceneBox(p, 'tower');
    if (s) await p.mouse.click(s.x, s.y);
    await wait(p, 650);
  }
  const fw = await ended(w, 8000);
  const fo = await ended(o, 8000);
  ok(fw && fo, 'koniec wspólnej gry na obu telefonach');
  if (fw && fo) {
    await wait(w, 800);
    ok((await text(w, 'mg-final')) === (await text(o, 'mg-final')), `wspólny wynik ten sam (${await text(w, 'mg-final')})`);
    await shot(w, 'e7-coop-end');
  }
  for (const p of [w, o]) {
    await tid(p, 'mg-close').click();
    await wait(p, 600);
  }
  const tb = (await w.api('/pet/games')).body.games.find((g) => g.id === 'tower').best;
  ok(tb.coop !== null, `wspólny rekord wieży zapisany (${tb.coop})`);

  // memory razem: ta sama plansza, pomyłka oddaje ruch
  await begin(w, 'memory', true);
  await tid(o, 'mg-invite').waitFor({ timeout: 6000 });
  await tid(o, 'mg-invite-join').click();
  for (const p of [w, o]) await tid(p, 'game-memory').waitFor({ timeout: 12000 });
  for (const p of [w, o]) await p.locator('[data-testid="mg-count"]').waitFor({ state: 'detached', timeout: 12000 });
  ok((await text(w, 'memory-turn')).includes('Twój ruch'), 'memory razem: zaczyna Wojtek');
  await tid(w, 'card-0').click();
  await wait(w, 500);
  const lw = await tid(w, 'card-0').getAttribute('aria-label');
  const lo = await tid(o, 'card-0').getAttribute('aria-label');
  ok(lw === lo && !/^Karta/.test(lo), `odkryta karta widoczna u Oli (${lo})`);
  // druga karta: szukamy innej niż para, żeby sprawdzić oddanie ruchu
  let miss = false;
  for (let i = 1; i < 12 && !miss; i++) {
    const before = await tid(w, `card-${i}`).getAttribute('aria-label');
    if (!/^Karta/.test(before)) continue;
    await tid(w, `card-${i}`).click();
    await wait(w, 400);
    miss = (await tid(w, `card-${i}`).getAttribute('aria-label')) !== lw;
    break;
  }
  await wait(w, 1400);
  if (miss) ok((await text(o, 'memory-turn')).includes('Twój ruch') && (await text(w, 'memory-turn')).includes('Ruch: Ola'), 'pomyłka oddaje ruch Oli');
  await shot(o, 'e7-coop-memory-ola');
  // Ola wychodzi: Wojtek gra dalej sam
  await tid(o, 'mg-close').click();
  await wait(w, 1200);
  ok(await has(w, 'mg-left'), 'wyjście drugiej osoby: komunikat i gra solo');
  ok((await text(w, 'memory-turn')).includes('Twój ruch'), 'po wyjściu ruch zostaje u Wojtka');
  await tid(w, 'mg-close').click();
  await wait(w, 800);

  // limit dzienny: zużyty limit nie daje monet, ale rekord dalej się liczy
  sql(`insert into xp_ledger (id, couple_id, source, source_id, amount, coins) values (gen_random_uuid(), '${cid}', 'minigame', 'e2e-fill', 0, 500)`);
  await openPet(w);
  ok((await text(w, 'mg-coins-left')).startsWith('Dziś do zdobycia: 0/'), 'licznik pokazuje wyczerpany limit');
  await begin(w, 'keepy');
  await start(w, 'keepy');
  await PLAY.keepy(w);
  await ended(w, 4000);
  ok((await text(w, 'mg-coins')).includes('już zebrane') || (await text(w, 'mg-coins')).includes('bez monet'), `po limicie bez monet (${await text(w, 'mg-coins')})`);
  await tid(w, 'mg-close').click();
  sql(`delete from xp_ledger where couple_id='${cid}' and source_id='e2e-fill'`);

  ok(w.errs.length === 0 && o.errs.length === 0, `brak błędów konsoli ${JSON.stringify([...w.errs, ...o.errs].slice(0, 3))}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} błędów` : '\nwszystko ok');
  process.exit(fails.length ? 1 : 0);
})();
