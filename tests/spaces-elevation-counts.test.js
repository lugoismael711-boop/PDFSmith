// kinds: ipad
// A markup in 1R on the elevation is in 1R of the floor plan.
const { test } = require('./lib'), { build } = require('./sets');
test(async (t) => {
  await build(t.p, { bldg: 1 });
  await t.run(() => { for (const [id, page, x, y] of [['w1', 0, 130, 200], ['w2', 2, 130, 350], ['w3', 2, 130, 150]]) T.mark(id, page, 'rect', [[x, y], [x + 20, y + 20]], { subject: 'Window' }); PE.app.changed(); });
  const at = (id) => t.run((id) => T.path(id), id);
  t.is(await at('w1'), 'Building A > 1st Floor > 45 Oak > 1R', 'on the floor plan: in 1R'); t.is(await at('w2'), 'Building A > 1st Floor > 45 Oak > 1R', 'on the elevation: in the same 1R'); t.is(await at('w3'), 'Building A > 2nd Floor > 45 Oak > 2R', 'above it on the elevation: in 2R');
  const rows = await t.run(() => PE.app.trackItems().map((x) => x.path.map((y) => y.name).join(' > '))); t.is([rows.filter((x) => / 1R$/.test(x)).length, rows.filter((x) => / 2R$/.test(x)).length], [2, 1], 'the completion list counts two in 1R and one in 2R');
});
