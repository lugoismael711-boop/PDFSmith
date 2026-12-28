// kinds: ipad phone pc
// time: 45
// Schedules › Add to count: the ones a count missed, tapped on the drawing; back on the schedule, counted with the others.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => {
    const text = (l) => l.map(([w, x, y]) => [w, x, y, 10]);
    await T.open([
      { no: 'A-201', title: 'NORTH ELEVATION', text: text([['A', 120, 500], ['A', 260, 500], ['B', 400, 500], ['A/B', 540, 500]]) },
      { no: 'A-202', title: 'SOUTH ELEVATION', text: text([['B', 200, 400]]) },
      { no: 'A-203', title: 'EAST ELEVATION', text: text([['A', 200, 400], ['A', 300, 400]]) },
    ], 'Add.pdf');
    PE.app.state.schedules = [{ id: 'w1', kind: 'window', name: 'Window Schedule', cols: ['Type', 'Description'], key: 0, rows: [['A', 'DOUBLE HUNG'], ['B', 'FIXED']], notes: [], scope: 'sheet', disc: '', pages: [0, 1], parts: [] }];
    PE.app.changed(); PE.app.schedules.open('w1');
  }); await t.wait(300);
  const H = 612, up = (x, y) => [x + 3, H - y - 4], touch = async (page, q) => { await (t.kind === 'pc' ? t.click(page, q) : t.tap(page, q)); await t.wait(250); };
  const table = () => t.run(() => [...document.querySelectorAll('.scd-ctab tr')].map((r) => [...r.children].map((c) => c.textContent.trim()).join(' ')).slice(1)), counted = async () => { await t.p.waitForSelector('.scd-ctab'); await t.wait(400); };
  const say = () => t.see('#fix-say'), lit = () => t.run(() => (PE.app.schedules.fixing() || []).sort().join(' ')), done = () => t.press(t.p.locator('#fix-bar [data-fix="done"]')), keys = () => t.run(() => [...document.querySelectorAll('#fix-pick:not([hidden]) [data-fix-key]')].map((b) => b.textContent));
  const add = () => t.press(t.p.locator('#scd-strip [data-scd="addcount"]')), shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  t.is(await t.run(() => [...document.querySelectorAll('#scd-strip .tbtn:not([hidden])')].slice(0, 3).map((b) => b.textContent.trim())), ['Takeoff', 'Add to count', 'Toolbox'], 'Add to count is in the toolbar, by Takeoff'); await shot('strip');
  await t.press(t.p.locator('#scd-strip [data-scd="take"]')); await t.wait(200); await t.press(t.p.locator('#dlg-ok')); await counted(); t.is(await table(), ['A 2 — 2', 'B 1 1 2', 'All 3 1 4'], 'the first count');
  // on the drawing: what's counted is lit; a missed one tapped is added
  await add(); await t.wait(500); t.is([await lit(), await t.run(() => [...document.querySelectorAll('#fix-bar button')].filter((b) => !b.hidden).map((b) => b.textContent))], ['A A B', ['Done']], 'on the drawing, all that’s counted lit up; just Done'); t.ok(/^(Tap|Click) each one that was missed\. Those lit up are counted\.$/.test(await say()), await say());
  await touch(0, up(540, 500)); t.is(await keys(), ['A', 'B'], 'A/B tapped: which one?'); await t.press(t.p.locator('#fix-pick [data-fix-key="B"]')); await t.wait(200); await touch(0, [300, 300]); t.is(await lit(), '+B +B A A B', 'the next spot tapped: one more of the same'); t.is(await t.see('#fix-add'), 'Adding B ▾', 'the bar says which'); t.ok(/2 added by you/.test(await say()), await say()); await shot('add');
  await t.press(t.p.locator('#fix-add')); await t.press(t.p.locator('#fix-pick [data-fix-key="A"]')); await touch(0, [420, 300]); t.is(await lit(), '+A +B +B A A B', 'another type picked in the bar');
  await touch(0, up(120, 500)); t.is(await lit(), '+A +B +B A A B', 'one that’s counted, tapped: nothing taken out on the sheet'); t.ok(/counted already/.test(await t.toast()), await t.toast());
  await touch(0, [420, 300]); t.is(await lit(), '+B +B A A B', 'a slip: one you added, tapped again, is gone'); await t.act('undo'); t.is(await lit(), '+A +B +B A A B', 'Undo puts it back');
  await done(); await counted(); t.is(await table(), ['A 3 — 3', 'B 3 1 4', 'All 6 1 7'], 'Done: back on the schedule, counted with the others'); t.ok(/3 added to the count/.test(await t.toast()), await t.toast());
  // a sheet that isn't in the takeoff
  await add(); await t.wait(300); await t.run(() => PE.app.goToPage(2)); await t.wait(300); t.ok(/A-203 isn't in this takeoff/.test(await say()), await say()); await touch(2, [400, 300]); await t.press(t.p.locator('#toast button', { hasText: 'Add the sheet' })); await t.wait(500); t.is(await lit(), 'A A', 'Add the sheet: its tags are counted'); await done(); await counted(); await t.wait(300); t.is(await table(), ['A 3 — 2 5', 'B 3 1 — 4', 'All 6 1 2 9'], 'and in the table');
  // from a type's list: that type is the one added; what was taken out is counted again by a tap
  await t.press(t.p.locator('.scd-cn[data-scd-cn="0|A"]')); await t.wait(300); await t.press(t.p.locator('.sw-g[data-sw-g="0"] [data-sw-on]').first()); await t.press(t.p.locator('[data-sw="out"]')); await t.wait(500); t.is((await table())[0], 'A 2−1 — 2 4', 'one taken out on the schedule’s page');
  await t.run(() => PE.app.goToPage(0)); await add(); await t.wait(400); t.is(await t.see('#fix-add'), 'Adding A ▾', 'Add to count with A’s list open: adds A'); await touch(0, up(120, 500)); t.ok(!/-A/.test(await lit()), 'the one taken out, tapped: counted again'); await done(); await counted(); t.is((await table())[0], 'A 3 — 2 5', 'back in the count');
  // kept in the PDF; and before any count
  await t.press(t.p.locator('#schedules [data-scd="close"]')); await t.run(() => T.again('Add2.pdf')); await t.wait(300); await t.run(() => PE.app.schedules.open('w1')); await t.wait(200); await add(); await t.wait(500); t.ok(/\+A/.test(await lit()), 'opened again: the ones added are there'); await done(); await counted(); await t.wait(300); t.is((await table()).slice(-1), ['All 6 1 2 9'], 'not counted yet this time: Done counts');
});
