// Zrzuty ekranów wersji web (react-native-web) w rozmiarze telefonu.
// Użycie: node e2e/shot.cjs <url-ścieżka> <plik.png> [szerokość] [wysokość] [skala]
const { chromium } = require('playwright');
(async () => {
  const [, , route = '/', out = 'shot.png', w = '390', h = '844', scale = '1'] = process.argv;
  const base = process.env.BASE || 'http://localhost:8081';
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  if (process.env.SESSION) {
    await p.goto(base + '/');
    await p.evaluate((s) => { for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v); }, process.env.SESSION);
  }
  await p.goto(base + route, { waitUntil: 'networkidle' });
  await p.waitForTimeout(+(process.env.WAIT || 1200));
  await p.screenshot({ path: out });
  if (errs.length) console.log('ERRORS:\n' + errs.slice(0, 8).join('\n'));
  await b.close();
})();
