// kinds: pc
// The scale set, and lengths, areas and counts right by it; a detail at a scale of its own; kept in the PDF.
const { test } = require('./lib');
test(async (t) => {
  // 1/4" = 1'-0": 18 points of the sheet are a foot
  await t.run(async () => { await T.open([{ no: 'A-101.00' }, { no: 'A-102.00' }]); PE.app.state.scales = { all: { ...PE.geo.SCALE_PRESETS.find((p) => p.name.startsWith('1/4"')) }, pages: {} }; PE.app.changed(); });
  const val = () => t.run(() => { const a = PE.app.state.annots.at(-1); PE.app.select(a.id); return { type: a.type, id: a.id }; });
  const draw = async (tool, f) => { await t.run((x) => { PE.app.select(null); PE.app.setTool(x); }, tool); await f(); await t.wait(200); return val(); };
  const text = (id) => t.run((id) => { const e = document.querySelector(`[data-id="${id}"]`); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, id);
  let a = await draw('length', () => t.drag(0, [100, 100], [280, 100])); t.is(a.type, 'length', 'a length'); t.ok(/10'/.test(await text(a.id)), `180 points at 1/4" are 10' (${await text(a.id)})`);
  a = await draw('arearect', () => t.drag(0, [100, 200], [280, 380])); t.is(a.type, 'area', 'an area, by its corners'); t.ok(/\b100\b/.test(await text(a.id)), `10' by 10' is 100 sf (${await text(a.id)})`);
  a = await draw('perimeter', async () => { for (const q of [[400, 200], [490, 200], [490, 290], [400, 290]]) await t.click(0, q); await t.p.keyboard.press('Enter'); }); t.ok(/20'/.test(await text(a.id)), `5' by 5' is 20' around (${await text(a.id)})`);
  a = await draw('count', async () => { for (const q of [[400, 400], [440, 400], [480, 400]]) await t.click(0, q); await t.p.keyboard.press('Enter'); }); t.is(await t.run(() => PE.app.state.annots.at(-1).points.length), 3, 'three counted');
  t.ok((await t.saved()).filter((x) => x.type !== 'Popup').length >= 4, 'all in the PDF');
  await t.run(() => T.again()); const s = await t.run(() => { const S = PE.app.state.scales; return JSON.stringify(S).includes('1/4'); }); t.ok(s, 'opened again: the scale is still there');
  const kinds = await t.run(() => PE.app.state.annots.map((x) => x.type).sort()); t.is(kinds, ['area', 'count', 'length', 'perimeter'], '... and the measurements');
  const again = await t.run(() => PE.app.state.annots.find((x) => x.type === 'length').id); t.ok(/10'/.test(await text(again)), 'still 10\' (' + (await text(again)) + ')');
  // measured with no scale: it's asked for
  await t.run(async () => { await T.open([{ no: 'A-201.00' }]); PE.app.state.scales = { all: null, pages: {} }; PE.app.changed(); PE.app.setTool('length'); }); await t.drag(0, [100, 100], [280, 100]); await t.wait(300);
  t.ok(await t.run(() => document.querySelector('#dlg').open || /scale/i.test(document.querySelector('#toast').textContent)), 'no scale set: it asks for it');
});
