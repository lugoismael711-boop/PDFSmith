// kinds: pc ipad
// Every drawing tool: drawn on the sheet, saved in the PDF as a markup others can read, and the same when it's opened again.
const { test } = require('./lib');
test(async (t) => {
  await t.run(() => T.open([{ no: 'A-101.00', title: 'PLAN' }, { no: 'A-102.00' }]));
  const last = () => t.run(() => { const a = PE.app.state.annots.at(-1); return a ? { id: a.id, type: a.type, n: a.points.length, page: a.page, text: a.text || '' } : null; }), n = () => t.run(() => PE.app.state.annots.length);
  const key = (k) => t.p.keyboard.press(k), made = [];
  const drawn = async (tool, type, f) => {
    const was = await n();
    await t.run((x) => { PE.app.select(null); PE.app.setTool(x); }, tool);
    await f(); await t.wait(150);
    const a = await last();
    if (t.ok(a && (await n()) === was + 1 && a.type === type && a.page === 0, `${tool}: drawn (${a && a.type}, ${a && a.n} points)`)) made.push(a);
    await key('Escape');
    return a;
  };
  let x = 40;
  const next = () => (x += 70) - 70;
  for (const [tool, type] of [['pen', 'pen'], ['highlight', 'highlight'], ['line', 'line'], ['arrow', 'arrow'], ['rect', 'rect'], ['ellipse', 'ellipse'], ['cloud', 'cloud']]) { const at = next(); await drawn(tool, type, () => t.drag(0, [at, 60], [at + 50, 110])); }
  x = 40;
  for (const [tool, type] of [['polyline', 'polyline'], ['polygon', 'polygon'], ['polycloud', 'polycloud']]) { const at = next() + 10; await drawn(tool, type, async () => { for (const q of [[at, 200], [at + 40, 200], [at + 40, 250]]) await t.click(0, q); await key('Enter'); }); }
  const said = await drawn('text', 'text', async () => { await t.drag(0, [260, 190], [400, 230]); await t.dialog({ t: 'Check the slope' }); });
  t.is(said && said.text, 'Check the slope', 'text: what was typed');
  await drawn('callout', 'callout', async () => { await t.drag(0, [430, 250], [520, 190]); await t.dialog({ t: 'See RFI 12' }); });
  await drawn('stamp', 'stamp', async () => { await t.click(0, [620, 220]); await t.wait(200); });

  const was = await t.run(() => PE.app.state.annots.map((a) => ({ type: a.type, text: a.text || '', box: PE.geo.bbox(a.points).x })));
  const saved = await t.saved(), kinds = saved.map((a) => a.type);
  for (const k of ['Ink', 'Line', 'Square', 'Circle', 'PolyLine', 'Polygon', 'FreeText', 'Stamp']) t.ok(kinds.includes(k), `in the PDF: ${k}`);
  t.ok(saved.filter((a) => a.type !== 'Link' && a.type !== 'Popup').every((a) => a.look), 'each has a picture of itself, for programs that don\'t draw them');
  t.ok(saved.some((a) => /Check the slope/.test(a.text)), 'the text is its contents');
  await t.run(() => T.again());
  const now = await t.run(() => PE.app.state.annots.map((a) => ({ type: a.type, text: a.text || '', box: PE.geo.bbox(a.points).x })));
  t.is(now.map((a) => a.type).sort(), was.map((a) => a.type).sort(), 'opened again: all there, as what they were');
  t.ok(was.every((a) => now.some((b) => b.type === a.type && b.text === a.text && Math.abs(b.box - a.box) < 1.5)), '... with their words, where they were');
});
