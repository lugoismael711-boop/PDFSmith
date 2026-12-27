// kinds: pc
// The markups list to Excel and CSV: what, where, how much; stamps and a legend in the PDF.
const { test, unzip } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  await third(t);
  await t.run(() => { T.mark('w', 0, 'rect', [[100, 280], [160, 330]], { subject: 'Window W-1', comment: 'Glass is "cracked", twice' }); T.mark('d', 0, 'count', [[500, 180], [520, 180], [540, 180]], { subject: 'Door' }); PE.app.changed(); });
  const x = await t.download(async () => { await t.run(() => { PE.app.exportExcel(); }); await t.wait(500); if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog(); }), z = Object.values(unzip(x.bytes)).join(' ');
  t.ok(/\.xlsx$/.test(x.name), 'Excel: ' + x.name); for (const w of ['Window W-1', 'Glass is', '34 Oak', '3L', 'Door', '32 Oak']) t.ok(z.includes(w), `... has ${w}`);
  const c = await t.download(async () => { await t.run(() => { PE.app.exportCSV(); }); await t.wait(400); await t.dialog(); }), s = c.bytes.toString('utf8'), lines = s.trim().split(/\r\n/); t.is(lines.length, 3, 'CSV: a line of headings and one for each markup'); t.ok(s.includes('"Glass is ""cracked"", twice"'), '... quotes and commas kept right'); t.ok(/Door.*3rd Floor/.test(s), '... with where it is');
  // a stamp and a legend
  await t.run(() => { PE.app.stamps.use(PE.app.stamps.standard[0]); PE.app.setTool('stamp'); }); await t.click(0, [300, 200]); await t.wait(400); if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog();
  await t.run(() => PE.app.setTool('legend')); await t.click(0, [430, 300]); await t.wait(300); const types = await t.run(() => PE.app.state.annots.map((a) => a.type)); t.ok(types.includes('stamp') && types.includes('legend'), 'a stamp and a legend placed');
  t.is(await t.run(() => PE.app.state.annots.find((a) => a.type === 'legend').legend.rows.map((r) => r.name || r.subject || r.s || r[0])).then((l) => l.length >= 2), true, 'the legend lists what\'s on the sheet'); await t.run(() => T.again('Stamp.pdf')); const again = await t.run(() => PE.app.state.annots.map((a) => a.type)); t.ok(again.includes('stamp') && again.includes('legend'), 'saved and opened again: both there, and still markups');
});
