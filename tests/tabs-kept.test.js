// kinds: pc ipad
// Several drawings open, each with its own markups; the work kept on the device when the app closes without saving.
const { test } = require('./lib');
test(async (t) => {
  const pdf = async (name, no) => t.p.locator('#file-input').setInputFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(await t.run(async (no) => [...(await T.pdf([{ no }]))], no)) });
  const file = Buffer.from(await t.run(async () => [...(await T.pdf([{ no: 'A-1.00' }]))])), put = (name, buffer) => t.p.locator('#file-input').setInputFiles({ name, mimeType: 'application/pdf', buffer });
  await put('One.pdf', file); await t.p.waitForFunction(() => PE.app.state.fileName === 'One.pdf' && PE.app.state.pages.length); await t.wait(500); await t.run(() => { T.mark('one', 0, 'rect', [[100, 100], [150, 150]]); PE.app.changed(); });
  await pdf('Two.pdf', 'A-2.00'); await t.p.waitForFunction(() => PE.app.state.fileName === 'Two.pdf' && PE.app.state.pages.length); await t.wait(500); t.is(await t.run(() => PE.app.tabs.list().map((x) => x.name)), ['One.pdf', 'Two.pdf'], 'two tabs'); t.is(await t.run(() => PE.app.state.annots.length), 0, 'the second has nothing on it'); await t.run(() => { T.mark('two', 0, 'line', [[1, 1], [90, 90]]); PE.app.changed(); });
  await t.run(() => PE.app.tabs.show(0)); await t.p.waitForFunction(() => PE.app.state.fileName === 'One.pdf'); await t.wait(300); t.is(await t.run(() => PE.app.state.annots.map((a) => a.id)), ['one'], 'back to the first: its own markup');
  await t.run(() => { return PE.app.keepNow(); }); await t.wait(500);
  t.p.on('dialog', (d) => d.accept().catch(() => {})); await t.p.reload(); await t.p.waitForFunction(() => window.PE && PE.app); await t.wait(800);
  if (!(await t.run(() => PE.app.state.fileName === 'One.pdf' && PE.app.state.pages.length))) await put('One.pdf', file);
  await t.p.waitForFunction(() => PE.app.state.fileName === 'One.pdf' && PE.app.state.pages.length); await t.wait(700); t.is(await t.run(() => PE.app.state.annots.map((a) => a.type)), ['rect'], 'closed without saving, and opened again: the markup is still there');
});
