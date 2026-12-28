// kinds: ipad phone pc
// time: 45
// Highlight all: every one of a keynote lit up, from its tag or the legend, sheet by sheet. The same legend drawn on another sheet isn't counted.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => {
    const rows = [['TAG', ['REPAIR DESCRIPTION'], 'DETAIL(S)'], ['5.1.2', ['METAL COPING REPLACEMENT'], '6/A-404'], ['7.1.3', ['STEP FLASHING REPLACEMENT'], '6/A-404'], ['7.1.4', ['FLASHING REPLACEMENT AT ROOF', 'PENETRATIONS'], '1/A-404'], ['7.1.5', ['GUTTER REPLACEMENT'], '2, 4/A-404']];
    const X = [520, 570, 720, 775], Y = [560, 532, 504, 476, 448, 420], lines = [...X.map((x) => [x, Y[5], x, Y[0]]), ...Y.map((y) => [X[0], y, X[3], y])];
    const leg = [['REPAIRS LEGEND', 520, 572, 14], ...rows.flatMap(([k, d, n], i) => [[k, X[0] + 12, Y[i + 1] + 10, 8], ...d.map((w, j) => [w, X[1] + 6, Y[i + 1] + (d.length > 1 ? 16 - j * 10 : 10), 8]), [n, X[2] + 6, Y[i + 1] + 10, 8]])];
    const tags = (l) => l.map(([w, x, y]) => [w, x, y, 9]);
    await T.open([
      { no: 'A-201', title: 'NORTH ELEVATION', text: [...leg, ...tags([['7.1.3', 100, 400], ['7.1.3', 200, 300], ['7.1.3', 300, 200], ['5.1.2', 100, 380]])], lines },
      { no: 'A-202', title: 'SOUTH ELEVATION', text: [...leg, ...tags([['7.1.3', 150, 300], ['5.1.2', 250, 300]])], lines }, // (the same legend again)
      { no: 'A-203', title: 'EAST ELEVATION', text: tags([['5.1.2', 100, 300], ['7.1.5', 100, 250], ['7.1.4', 100, 200]]) }, // (three over each other: tags, no legend)
      { no: 'A-204', title: 'WEST ELEVATION', text: tags([['7.1.3', 100, 300], ['7.1.3', 640, 90]]) },
      { no: 'A-404', title: 'DETAILS', text: tags([['SEE THE ELEVATIONS', 100, 300]]) },
    ], 'Lit.pdf');
    await PE.app.schedules.read(0, { x: 510, y: 20, w: 275, h: 180 });
  });
  await t.wait(400); if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog(); await t.wait(200);
  const H = 612, pc = t.kind === 'pc', up = (x, y) => [x + 8, H - y - 4], touch = async (page, q) => { await (pc ? t.click(page, q) : t.tap(page, q)); await t.wait(200); };
  const lit = (page) => t.run((page) => { const g = PE.app.state.pages[page].svg.querySelector('.l-hl'); return g ? [g.querySelectorAll('.hl-on').length, g.querySelectorAll('.hl-leg').length] : null; }, page), say = () => t.run(() => (document.querySelector('#hl-bar').hidden ? null : document.querySelector('#hl-say').innerText.replace(/\s+/g, ' ').trim()));
  const card = (k) => t.press(t.p.locator(`#tag-card [data-tc-hl]`)), bar = (k) => t.press(t.p.locator(`#hl-bar [data-hl="${k}"]`)), label = () => t.run(() => (document.querySelector('#tag-card').hidden ? null : document.querySelector('#tag-card [data-tc-hl]').textContent)), cur = () => t.run(() => PE.app.state.current);
  const shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  await t.press(t.p.locator('#scd-strip [data-scd="take"]')); await t.wait(200); if (!(await t.run(() => [...document.querySelectorAll('#tk-list [data-tk="on"]')].every((x) => x.checked)))) await t.press(t.p.locator('.tb-all')); await t.press(t.p.locator('#dlg-ok')); await t.p.waitForSelector('.scd-ctab'); await t.wait(400);
  t.is(await t.run(() => [...document.querySelectorAll('.scd-ctab tr')].map((r) => [...r.children].map((c) => c.textContent.trim()).join(' ')).slice(1)), ['5.1.2 1 1 1 — 3', '7.1.3 3 1 — 2 6', '7.1.4 — — 1 — 1', '7.1.5 — — 1 — 1', 'All 4 2 3 2 11'], 'the takeoff: the same legend on A-202 isn’t counted, three tags over each other on A-203 are');
  await t.press(t.p.locator('#schedules [data-scd="close"]')); await t.run(() => PE.app.goToPage(0, true)); await t.wait(300);
  if (pc) { const q = await t.at(0, up(200, 300)); await t.p.mouse.move(q.x || q[0], q.y || q[1]); await t.wait(600); t.is(await t.see('.tc-hint'), 'Click it to highlight all', 'the card of the mouse says how'); }
  // from a tag
  await touch(0, up(200, 300)); t.is(await label(), 'Highlight all', 'a keynote tapped: Highlight all on its card'); await shot('card'); await card(); await t.wait(500);
  t.is([await lit(0), await say(), await label()], [[3, 1], '7.1.3 3 on A-201, 6 on 3 sheets', null], 'every 7.1.3 on the sheet lit up, its row in the legend too'); await shot('lit');
  await bar('next'); await t.wait(400); t.is([await cur(), await lit(1), await say()], [1, [1, 1], '7.1.3 1 on A-202, 6 on 3 sheets'], '›: the next sheet with some, still lit up');
  await bar('next'); await t.wait(400); t.is([await cur(), await lit(3), await t.run(() => document.querySelector('#hl-bar [data-hl="next"]').disabled)], [3, [2, 0], true], '› again: past the sheets with none, and that’s the last');
  await t.run(() => PE.app.goToPage(2, true)); await t.wait(400); t.is([await lit(2), await say()], [[0, 0], '7.1.3 None on A-203, 6 on 3 sheets'], 'a sheet with none says so');
  // another one, from the legend of the second sheet
  await t.run(() => PE.app.goToPage(1, true)); await t.wait(400); await touch(1, up(532, 514)); t.is(await label(), 'Highlight all', 'a tag in the legend tapped: the same card'); await card(); await t.wait(500);
  t.is([await lit(1), await say()], [[1, 1], '5.1.2 1 on A-202, 3 on 3 sheets'], 'from the legend: all of that one instead');
  // one added by hand, and what's taken out
  await t.run(() => { const s = PE.app.schedules.list()[0]; PE.app.state.annots.push({ id: 'ad1', type: 'count', page: 1, points: [[300, 500]], style: { stroke: '#c00', width: 1, opacity: 1, size: 12 }, fromSched: { id: s.id, key: '5.1.2', add: true }, comment: '', status: '' }); PE.app.changed([1]); }); await t.wait(200); t.is([await lit(1), await say()], [[2, 1], '5.1.2 2 on A-202, 4 on 3 sheets'], 'one you added to the count lights up as well');
  // off: the card, Done, Esc
  await touch(1, up(250, 300)); t.is(await label(), 'Highlight off', 'tapped again: Highlight off'); await card(); await t.wait(200); t.is([await lit(1), await say()], [null, null], 'off');
  await touch(1, up(150, 300)); await card(); await t.wait(400); t.is(await lit(1), [1, 1], 'on'); await bar('done'); t.is([await lit(1), await say()], [null, null], 'Done: off');
  if (pc) { await touch(1, up(150, 300)); await card(); await t.wait(400); await t.p.keyboard.press('Escape'); t.is(await say(), null, 'Esc: off'); }
  // zoomed in on another sheet: › brings one into view; nothing's put in the drawing
  await t.run(() => PE.app.goToPage(1, true)); await t.wait(200); await touch(1, up(150, 300)); await card(); await t.wait(300); const n = await t.run(() => PE.app.state.annots.length); await t.run(() => PE.app.setZoom(4)); await t.wait(400); await bar('next'); await t.wait(500);
  t.ok(await t.run(() => { const v = document.querySelector('#viewer').getBoundingClientRect(); return [...PE.app.state.pages[3].svg.querySelectorAll('.hl-on')].some((r) => { const b = r.getBoundingClientRect(); return b.left >= v.left && b.right <= v.right && b.top >= v.top && b.bottom <= v.bottom; }); }), 'zoomed in: the first one is brought into view'); t.is(await t.run(() => PE.app.state.annots.length), n, 'no markups made');
  // its row deleted: nothing to light up
  await t.run(() => PE.app.schedules.open(PE.app.schedules.list()[0].id)); await t.wait(300); await t.press(t.p.locator('#scd-body [data-scd-delrow="1"]')); await t.wait(300); if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog(); await t.wait(200); t.is([await t.run(() => PE.app.schedules.list()[0].rows.map((r) => r[0])), await say()], [['5.1.2', '7.1.4', '7.1.5'], null], 'its row deleted from the schedule: off');
});
