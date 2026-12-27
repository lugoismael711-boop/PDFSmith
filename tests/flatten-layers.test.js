// kinds: pc
// Flattened into the drawing, and back; a layer hidden and shown; stamps.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => { await T.open([{ no: 'A-101.00' }, { no: 'A-102.00' }], 'Flat.pdf'); T.mark('a', 0, 'rect', [[100, 100], [200, 160]]); T.mark('b', 0, 'cloud', [[300, 100], [400, 160]]); T.mark('k', 0, 'ellipse', [[100, 300], [200, 360]], { locked: true }); PE.app.changed(); });
  t.is((await t.saved()).length, 3, 'three markups in the PDF'); await t.run(() => PE.app.flattenMarkups([T.get('a'), T.get('b'), T.get('k')], true)); await t.p.waitForFunction(() => PE.app.state.annots.length === 1, null, { timeout: 15000 }); await t.wait(400);
  t.is(await t.run(() => PE.app.state.annots.map((a) => a.type)), ['ellipse'], 'flattened: part of the drawing now; the locked one isn\'t'); t.is((await t.saved()).map((a) => a.type), ['Circle'], '... and in the PDF');
  await t.run(() => T.again('Flat2.pdf')); await t.run(() => { return PE.app.unflattenOps(PE.app.state.flattened || []); }); await t.wait(900); t.is(await t.run(() => PE.app.state.annots.map((a) => a.type).sort()), ['cloud', 'ellipse', 'rect'], 'unflattened after it was saved and opened: markups again');
  await t.run(() => { PE.app.state.layers.push({ name: 'Notes', visible: true }); const a = PE.app.state.annots.find((x) => x.type === 'cloud'); a.layer = 'Notes'; PE.app.changed(); }); t.ok((await t.saved()).length === 3, 'on a layer, still in the PDF'); await t.run(() => T.again('Lay.pdf')); t.ok(await t.run(() => PE.app.state.layers.some((l) => l.name === 'Notes') && PE.app.state.annots.some((a) => a.layer === 'Notes')), 'the layer, and what\'s on it, when it\'s opened again');
});
