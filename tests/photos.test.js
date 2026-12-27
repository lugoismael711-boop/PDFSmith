// kinds: pc ipad
// Photos: several at once on a markup, and pinned to a spot; what they show; kept in the PDF.
const { test } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  await third(t);
  await t.run(() => { T.mark('r', 0, 'rect', [[100, 280], [160, 330]], { subject: 'Window' }); PE.app.changed(); PE.app.setTool('select'); PE.app.select('r'); });
  await t.photos(() => t.act('add-photo'), ['#cc3333', '#33cc33']); t.is(await t.run(() => (T.get('r').photos || []).length), 2, 'two photos attached in one go');
  await t.run(() => PE.app.closeViewer()); await t.run(() => PE.app.setTool('photopin')); await t.photos(() => t.click(0, [560, 200]), ['#cc3333', '#33cc33', '#3333cc']); const pin = await t.run(() => { const a = PE.app.state.annots.at(-1); return [a.type, (a.photos || []).length, a.id]; }); t.is(pin.slice(0, 2), ['photopin', 3], 'three pinned to a spot');
  const box = t.p.locator('#pvw-list textarea').first(); await box.fill('Glass is cracked'); await box.blur(); await t.wait(400); t.ok(await t.run(() => JSON.stringify(PE.app.state.annots).includes('Glass is cracked')), 'what the first one shows is asked for, and kept');
  await t.run(() => { PE.app.closeViewer(); PE.app.openMarkupPhotos(T.get('r'), 0); }); await t.wait(500); t.ok(await t.run(() => { const i = document.querySelector('#pv-img'); return !i.hidden && i.naturalWidth > 0; }), 'the viewer shows the picture');
await t.run(() => PE.app.closeViewer());
  await t.run(() => PE.app.setTool('select')); const p0 = await t.run((id) => T.get(id).points[0], pin[2]); await t.drag(0, p0, [p0[0] + 40, p0[1] + 30]); const p1 = await t.run((id) => T.get(id).points[0], pin[2]); t.ok(Math.abs(p1[0] - p0[0] - 40) < 4, 'the pin can be moved');
  await t.run(() => T.again('Photos.pdf')); await t.wait(500); const n = await t.run(() => PE.app.state.annots.map((a) => [a.type, (a.photos || []).length]).filter((x) => x[1]).sort()); t.is(n, [['photopin', 3], ['rect', 2]], 'saved and opened again: the photos are in the PDF'); t.ok(await t.run(() => JSON.stringify(PE.app.state.annots).includes('Glass is cracked')), '... with what they show');
});
