// Przegląd ekranów: loguje konto demo, odwiedza trasy, robi zrzuty i zbiera błędy konsoli.
// Użycie: node e2e/tour.cjs <katalog> <trasa> [trasa...]   (WHO=wojtek|ola)
const { chromium } = require('playwright');
const API = process.env.API || 'http://localhost:8000';
const BASE = process.env.BASE || 'http://localhost:8081';
(async () => {
  const [, , dir, ...routes] = process.argv;
  const tk = await (await fetch(API + '/auth/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who: process.env.WHO || 'wojtek' }) })).json();
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +(process.env.W || 390), height: +(process.env.H || 844) } });
  let errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && !/favicon|WebSocket/.test(m.text()) && errs.push(m.text()));
  await p.goto(BASE + '/');
  await p.evaluate((t) => { localStorage.setItem('bz.access', t.access); localStorage.setItem('bz.refresh', t.refresh); }, tk);
  let bad = 0;
  for (const r of routes) {
    errs = [];
    await p.goto(BASE + r, { waitUntil: 'networkidle' });
    await p.waitForTimeout(+(process.env.WAIT || 900));
    const name = r.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'root';
    await p.screenshot({ path: `${dir}/${name}.png`, fullPage: !!process.env.FULL });
    const txt = await p.evaluate(() => document.body.innerText);
    const broken = /Coś poszło nie tak|Something went wrong|Unmatched Route|This screen doesn't exist/i.test(txt);
    if (errs.length || broken) bad++;
    console.log(`${broken || errs.length ? 'FAIL' : 'ok  '} ${r}${errs.length ? '\n   ' + errs.slice(0, 3).join('\n   ') : ''}${broken ? '\n   (error text on screen)' : ''}`);
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
