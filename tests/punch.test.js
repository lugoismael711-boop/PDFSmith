// kinds: pc
// Punch items: put down with a description, a trade and a contractor; listed, in Excel and as a PDF; kept in the PDF.
const { test, unzip } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  await third(t);
  await t.run(() => PE.app.setTool('punch')); await t.click(0, [200, 330]); await t.dialog({ desc: 'Patch the wall', trade: 'Drywall', con: 'Ace Drywall' });
  await t.run(() => PE.app.setTool('punch')); await t.click(0, [600, 330]); await t.dialog({ desc: 'Outlet is loose', trade: 'Electrical', con: 'Ace Electric' });
  const list = () => t.run(() => PE.app.state.annots.filter((a) => a.punch).map((a) => ({ no: a.punch.no, d: a.comment, tr: a.punch.trade, st: a.punch.status, at: PE.app.spacePath(a).map((x) => x.name).slice(2).join(' > ') })));
  let l = await list(); t.is(l, [{ no: 1, d: 'Patch the wall', tr: 'Drywall', st: 'Open', at: '34 Oak > 3L' }, { no: 2, d: 'Outlet is loose', tr: 'Electrical', st: 'Open', at: '32 Oak' }], 'two items, numbered, each in its space');
  await t.run(() => PE.app.activateTab('punch')); await t.wait(200); const tab = await t.see('[data-body="punch"]'); t.ok(/Patch the wall/.test(tab) && /Outlet is loose/.test(tab), 'both in the Punch list');
  const x = await t.download(() => t.act('export-punch')), z = Object.values(unzip(x.bytes)).join(' '); t.ok(/Patch the wall/.test(z) && /Ace Electric/.test(z), 'to Excel: the words and who');
  await t.run(() => PE.app.openPreview('punch')); await t.p.waitForFunction(() => !document.querySelector('#pp-save').disabled, null, { timeout: 20000 }); const pdf = await t.download(() => t.p.locator('#pp-save').click()); t.ok(pdf.bytes.subarray(0, 5).toString() === '%PDF-', 'the punch list as a PDF: ' + pdf.name);
  const words = await t.words(pdf.bytes); t.ok(/Patch the wall/.test(words) && /34 Oak/.test(words), '... with the items and where they are');
  await t.run(() => T.again()); l = await list(); t.is(l.map((q) => [q.no, q.d, q.tr]), [[1, 'Patch the wall', 'Drywall'], [2, 'Outlet is loose', 'Electrical']], 'saved and opened again: the same two');
});
