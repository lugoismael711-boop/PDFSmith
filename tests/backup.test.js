// kinds: pc
// Everything backed up to one file, and put back on a device that has nothing.
const { test } = require('./lib');
test(async (t) => {
  const file = Buffer.from(await t.run(async () => [...(await T.pdf([{ no: 'A-1.00' }]))])), put = (b) => t.p.locator('#file-input').setInputFiles({ name: 'One.pdf', mimeType: 'application/pdf', buffer: b });
  await put(file); await t.p.waitForFunction(() => PE.app.state.fileName === 'One.pdf' && PE.app.state.pages.length); await t.wait(500); await t.run(() => { T.mark('one', 0, 'rect', [[100, 100], [150, 150]], { comment: 'Keep me' }); PE.app.changed(); return PE.app.keepNow(); });
  const b = await t.download(() => t.act('backup-all')); t.ok(b.bytes.length > 100, 'the backup: ' + b.name);
  const c = await t.b.newContext({ serviceWorkers: 'block' }), p = await c.newPage(); p.on('dialog', (d) => d.accept()); await p.goto(`http://localhost:${t.port}/index.html`); await p.waitForFunction(() => window.PE && PE.app);
  await p.locator('#backup-input').setInputFiles({ name: b.name, mimeType: 'application/octet-stream', buffer: b.bytes }); await p.waitForTimeout(1200); if (await p.evaluate(() => document.querySelector('#dlg').open)) { await p.locator('#dlg button.primary, #dlg [type=submit]').last().click(); await p.waitForTimeout(1500); }
  await p.waitForFunction(() => window.PE && PE.app); await p.locator('#file-input').setInputFiles({ name: 'One.pdf', mimeType: 'application/pdf', buffer: file }); await p.waitForFunction(() => PE.app.state.fileName === 'One.pdf' && PE.app.state.pages.length); await p.waitForTimeout(700);
  t.is(await p.evaluate(() => PE.app.state.annots.map((a) => a.comment)), ['Keep me'], 'on another device, restored: the markup is there when the PDF is opened');
});
