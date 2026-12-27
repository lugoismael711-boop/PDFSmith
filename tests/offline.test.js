// kinds: ipad
// With no internet: every file the app needs is on its list, and it opens again and works after the connection's gone.
const fs = require('fs'), path = require('path'), { test } = require('./lib'), ROOT = path.join(__dirname, '..');
test(async (t) => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), list = [...sw.slice(sw.indexOf('SHELL'), sw.indexOf('];')).matchAll(/'\.\/([^']*)'/g)].map((x) => x[1]).filter(Boolean);
  t.is(list.filter((f) => !fs.existsSync(path.join(ROOT, f))), [], `all ${list.length} files on the list are there`); t.is([...html.matchAll(/(?:src|href)="(?:\.\/)?((?:js|css|vendor)\/[^"?]+)/g)].map((x) => x[1]).filter((f) => !list.includes(f)), [], 'everything the page loads is on the list');
  const v = (fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8').match(/APP_VERSION = '([\d.]+)'/) || [])[1]; t.is(JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop/package.json'))).version, v, 'the Windows app has the same version, ' + v);
  await t.p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true)); await t.p.reload(); await t.p.waitForFunction(() => window.PE && PE.app && navigator.serviceWorker.controller, null, { timeout: 15000 }); await t.wait(500);
  await t.c.setOffline(true); await t.p.reload(); await t.p.waitForFunction(() => window.PE && PE.app, null, { timeout: 15000 }); t.ok(true, 'offline: the app opens'); await t.run(async () => { await T.open([{ no: 'A-101.00' }]); T.mark('a', 0, 'rect', [[10, 10], [90, 90]]); PE.app.changed(); }); t.is((await t.saved()).length, 1, '... and a PDF is marked up and made there');
}, { context: { serviceWorkers: 'allow' } });
