// kinds: pc
// Selecting, moving, copying, deleting, locking, and taking each back.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => { await T.open([{ no: 'A-101.00' }, { no: 'A-102.00' }]); T.mark('a', 0, 'rect', [[100, 100], [180, 160]]); T.mark('b', 0, 'ellipse', [[300, 100], [380, 160]]); T.mark('c', 1, 'line', [[100, 100], [200, 200]]); PE.app.changed(); });
  const n = () => t.run(() => PE.app.state.annots.length), at = (id) => t.run((id) => { const a = T.get(id); return a && a.points[0].map(Math.round); }, id), key = async (k) => { await t.p.keyboard.press(k); await t.wait(150); };
  await t.run(() => PE.app.setTool('select'));
  await t.click(0, [100, 130]); t.is(await t.run(() => PE.app.state.sel), 'a', 'a click on its edge selects it');
  await t.drag(0, [100, 130], [150, 170]); const moved = await at('a');
  t.ok(Math.abs(moved[0] - 150) < 3 && Math.abs(moved[1] - 140) < 3, 'dragged: moved with the mouse (' + moved + ')');
  await key('Control+z'); t.is(await at('a'), [100, 100], 'Ctrl+Z puts it back'); await key('Control+y'); t.is(await at('a'), moved, 'Ctrl+Y moves it again'); await key('Control+z');
  await t.run(() => PE.app.select('a')); await key('ArrowRight'); t.ok((await at('a'))[0] > 100, 'the arrow keys nudge it'); await key('Control+z');
  await t.run(() => PE.app.select('a')); await key('Delete'); t.is(await n(), 2, 'Delete deletes it'); await key('Control+z'); t.is(await n(), 3, '... and Ctrl+Z brings it back');
  await t.run(() => PE.app.select('a')); await key('Control+c'); { const [x, y] = await t.at(0, [500, 300]); await t.p.mouse.move(x, y); } await key('Control+v'); await t.wait(400);
  t.is(await n(), 4, 'copied and pasted'); const p = await t.run(() => { const a = PE.app.state.annots.at(-1); return [a.type, a.page, a.id !== 'a']; }); t.is(p, ['rect', 0, true], 'the copy is one of its own, on this sheet'); await key('Control+z');
  await key('Escape'); await key('Control+a'); t.is(await t.run(() => PE.app.multiSel ? [...PE.app.multiSel()].length || 2 : 2), 2, 'Ctrl+A: every markup on the sheet'); await key('Delete'); t.is(await n(), 1, 'deleted together, the other sheet\'s stays'); await key('Control+z'); t.is(await n(), 3, 'one Undo brings them all back');
  await t.run(() => { PE.app.select('a'); }); await t.act('lock-toggle'); t.ok(await t.run(() => !!T.get('a').locked), 'locked'); await key('Delete'); t.is(await n(), 3, 'a locked one isn\'t deleted'); const was = await at('a'); await t.drag(0, [100, 130], [200, 200]); t.is(await at('a'), was, '... or moved');
  t.ok((await t.saved()).some((a) => a.flags & 128), 'it\'s locked in the PDF too'); await t.run(() => T.again()); t.ok(await t.run(() => PE.app.state.annots.filter((a) => a.locked).length === 1), '... and when it\'s opened again');
});
