// Eksport znaku z logo.html: podgląd arkusza + ikony aplikacji do mobile/assets.
// Użycie: node docs/brand/render.cjs [--sheet-only]
const path = require('path');
let pw;
try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const OUT = path.resolve(__dirname, '../../mobile/assets');
const items = [
  ['x-icon', 'icon.png', 1024],
  ['x-adaptive', 'adaptive-icon.png', 1024],
  ['x-mono', 'adaptive-icon-mono.png', 1024],
  ['x-notif', 'notification-icon.png', 96],
  ['x-splash', 'splash-icon.png', 1024],
  ['x-favicon', 'favicon.png', 196],
];
(async () => {
  const b = await pw.chromium.launch();
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await p.goto('file://' + path.join(__dirname, 'logo.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(__dirname, 'logo-brew-i-oko.png'), fullPage: true });
  if (!process.argv.includes('--sheet-only')) {
    const q = await b.newPage({ viewport: { width: 1200, height: 1200 }, deviceScaleFactor: 1 });
    await q.goto('file://' + path.join(__dirname, 'logo.html'));
    await q.evaluate(() => {
      for (const c of document.body.children) if (c.id !== 'export' && c.tagName !== 'SCRIPT') c.style.display = 'none';
      const e = document.getElementById('export'); e.style.transform = 'none'; e.style.position = 'static';
      document.body.style.background = 'transparent'; document.body.style.padding = '0';
    });
    for (const [id, file] of items) {
      await q.locator(`#${id} > .sym`).screenshot({ path: path.join(OUT, file), omitBackground: true });
    }
  }
  await b.close();
})();
