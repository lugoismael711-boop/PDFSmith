// kinds: ipad phone pc
// time: 60
// Keynotes in a pill (drawn whole, or in pieces as CAD plots it): only the ones in a pill are counted. A tag's card goes to its details; taken out on the schedule's page.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => {
    // a pill round a word at (x, y): whole, or two lines and two arcs, each a stroke of its own
    const W = 38, H = 17, r = H / 2, at = (x, y) => [x - 8, y + 12], whole = (x, y) => [[`M ${r} 0 L ${W - r} 0 A ${r} ${r} 0 0 1 ${W - r} ${H} L ${r} ${H} A ${r} ${r} 0 0 1 ${r} 0 Z`, ...at(x, y)]];
    const pieces = (x, y) => [`M ${r} 0 L ${W - r} 0`, `M ${W - r} 0 A ${r} ${r} 0 0 1 ${W - r} ${H}`, `M ${W - r} ${H} L ${r} ${H}`, `M ${r} ${H} A ${r} ${r} 0 0 1 ${r} 0`].map((d) => [d, ...at(x, y)]);
    const X = [60, 130, 330, 430], Y = [560, 532, 504, 476, 448, 420], rows = [['TAG', 'REPAIR DESCRIPTION', 'DETAIL(S)'], ['4.1.1', 'BRICK REPLACEMENT', '2/A-402'], ['4.1.2', 'BRICK REPOINTING', '1/A-402'], ['9.1.1', 'FIRE BLOCKING REPLACEMENT', 'A-403,A-803'], ['10.1.1', 'SILL RESETTING', '6/A-402']];
    const lines = [...X.map((x) => [x, Y[5], x, Y[0]]), ...Y.map((y) => [X[0], y, X[3], y])], text = [['REPAIRS LEGEND', 60, 572, 14], ...rows.flatMap((q, i) => q.map((w, k) => [w, X[k] + (k ? 6 : 16), Y[i + 1] + 9, 9]))];
    const tags = (l) => ({ text: l.map(([w, x, y]) => [w, x, y, 9]), paths: l.filter((q) => q[3]).flatMap(([, x, y, how]) => (how === 'whole' ? whole : pieces)(x, y)) });
    await T.open([
      { no: 'A-001', title: 'LEGEND', text, lines, paths: rows.slice(1).flatMap((q, i) => pieces(X[0] + 16, Y[i + 2] + 9)) },
      // two over each other, one with a leader, one whole, and 4.1.1 in a note (no pill)
      { no: 'A-201', title: 'NORTH ELEVATION', ...(() => { const p = tags([['9.1.1', 200, 400, 1], ['4.1.1', 200, 383, 1], ['9.1.1', 400, 400, 1], ['9.1.1', 560, 400, 'whole'], ['4.1.1', 300, 200]]); p.text.push(['SEE', 270, 200, 9]); return p; })(), lines: [[430, 403.5, 452, 340], [380, 406, 640, 406], [545, 380, 580, 430]] },
      { no: 'A-202', title: 'SOUTH ELEVATION', ...tags([['9.1.1', 300, 300, 1], ['10.1.1', 500, 300, 1]]) },
      ...['A-402', 'A-403', 'A-803'].map((no) => ({ no, title: 'DETAILS' })),
    ], 'Keys.pdf');
    await PE.app.schedules.read(0, { x: 50, y: 20, w: 400, h: 180 });
  });
  await t.wait(400); if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog(); await t.wait(200);
  const H = 612, up = (x, y) => [x + 8, H - y - 4], touch = (page, q) => (t.kind === 'pc' ? t.click(page, q) : t.tap(page, q)), sched = () => t.run(() => PE.app.schedules.list()[0]);
  const table = () => t.run(() => [...document.querySelectorAll('.scd-ctab tr')].map((r) => [...r.children].map((c) => c.textContent.trim()).join(' ')).slice(1)), counted = async () => { await t.p.waitForSelector('.scd-ctab'); await t.wait(400); };
  const shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  const s = await sched(); t.is([s.rows.map((r) => r[0]), (s.shapes || [])[0]], [['4.1.1', '4.1.2', '9.1.1', '10.1.1'], 'pill'], 'the legend read, its tags drawn in a pill');
  t.is(await t.run(() => { const x = document.querySelector('#scd-body .scd-shape'); return [x.selectedOptions[0].textContent, [...x.options].length]; }), ['A pill (round ends)', 9], 'Tags drawn in: A pill, in the list');
  await t.press(t.p.locator('#schedules').getByRole('button', { name: 'Takeoff', exact: true }).first()); await t.wait(200); if (!(await t.run(() => [...document.querySelectorAll('#tk-list [data-tk="on"]')].every((x) => x.checked)))) await t.press(t.p.locator('.tb-all')); await t.press(t.p.locator('#dlg-ok')); await counted();
  t.is(await table(), ['4.1.1 1 — 1', '4.1.2 — — —', '9.1.1 3 1 4', '10.1.1 — 1 1', 'All 4 2 6'], 'the ones in a pill counted: whole, in pieces, one over the other, with a leader, with lines of the drawing running through');
  t.ok(/^1 more isn’t drawn in a pill, so it isn’t counted\./.test(await t.see('.scd-loose')), 'the 4.1.1 in a note: ' + (await t.see('.scd-loose')));
  await t.press(t.p.locator('.scd-loose [data-scd="anyshape"]')); await t.wait(400); t.is([(await table())[0], await t.run(() => !!document.querySelector('.scd-loose'))], ['4.1.1 2 — 2', false], 'Count it too: any shape'); await t.run(() => PE.app.undo()); await t.wait(400); t.is((await table())[0], '4.1.1 1 — 1', 'Undo');
  await t.press(t.p.locator('#schedules [data-scd="countmk"]')); await t.wait(200); await t.dialog(); await t.wait(400); const marks = () => t.run(() => PE.app.state.annots.filter((a) => a.type === 'count').map((a) => `${a.page}:${a.fromSched.key}`).sort().join(' ')); const all = await marks(); t.is(all, '1:4.1.1 1:9.1.1 1:9.1.1 1:9.1.1 2:10.1.1 2:9.1.1', 'count markups');
  await t.press(t.p.locator('#schedules [data-scd="close"]'));
  // the card on the drawing: its details are links
  await t.run(() => { PE.app.state.annots = PE.app.state.annots.filter((a) => a.type !== 'count'); PE.app.changed(); PE.app.goToPage(1); }); await t.wait(400); await touch(1, up(400, 400)); await t.wait(500);
  t.is(await t.run(() => [...document.querySelectorAll('#tag-card [data-tc-go]')].map((b) => b.textContent)), ['A-403', 'A-803'], 'a tag tapped: each detail sheet to tap'); await shot('card');
  await t.press(t.p.locator('#tag-card [data-tc-go]').nth(1)); await t.wait(300); t.is(await t.run(() => [PE.app.state.current, document.querySelector('#link-back').hidden, document.querySelector('#tag-card').hidden]), [5, false, true], 'it goes there, with Back');
  await t.press(t.p.locator('#link-back')); await t.wait(400); t.is(await t.run(() => PE.app.state.current), 1, 'and back');
  // Take out of the takeoff: its schedule's page, the one tapped is ticked; nothing out yet
  await touch(1, up(400, 400)); await t.press(t.p.locator('#tag-card [data-tc-out]')); await t.wait(200); await counted();
  const where = () => t.run(() => [...document.querySelectorAll('.scd-where .sw-g')].map((g) => `${g.dataset.swG}: ${[...g.querySelectorAll('[data-sw-on]')].map((c) => (c.dataset.off != null ? '-' : '') + (c.checked ? 'x' : 'o')).join(' ')}`));
  const say = () => t.see('.sw-p'), foot = () => t.run(() => [...document.querySelectorAll('.sw-f button')].filter((b) => !b.hidden).map((b) => b.textContent + (b.disabled ? ' (off)' : '')));
  t.is([await t.run(() => document.querySelector('#schedules').hidden), await where(), await foot()], [false, ['1: o x o', '2: o'], ['Take out 1']], 'Take out of the takeoff: the schedule opens, the one tapped ticked, nothing out yet'); t.ok(/^4 counted\. Tick the ones that don’t belong/.test(await say()), await say());
  t.ok(await t.run(() => { const b = document.querySelector('.sw-t input:checked').closest('.sw-t').getBoundingClientRect(), v = document.querySelector('#scd-body').getBoundingClientRect(); return b.top >= v.top && b.bottom <= v.bottom; }), 'it’s in view'); await t.wait(1200); t.ok(await t.run(() => [...document.querySelectorAll('.sw-t canvas')].slice(0, 3).every((c) => c.classList.contains('done') && c.width > 100)), 'each has its picture'); await shot('where');
  await t.press(t.p.locator('[data-sw="out"]')); await t.wait(500); t.is([await where(), await foot(), (await table())[2]], [['1: o -o o', '2: o'], ['Take out (off)'], '9.1.1 2−1 1 3'], 'Take out: out of the count, still listed'); t.ok(/1 of 9\.1\.1 taken out/.test(await t.toast()), await t.toast()); t.ok(/^3 counted, 1 taken out/.test(await say()), await say());
  // several, sheet by sheet; one undo step
  await t.press(t.p.locator('[data-sw-all]')); t.is([await where(), await foot()], [['1: x -o x', '2: x'], ['Take out 3']], 'All 3: ticked'); await t.press(t.p.locator('[data-sw-sheet="1"]')); t.is([await where(), await foot()], [['1: o -o o', '2: x'], ['Take out 1']], 'a sheet unticked'); await t.press(t.p.locator('[data-sw-all]')); await t.press(t.p.locator('[data-sw="out"]')); await t.wait(500); t.is((await table())[2], '9.1.1 0−3 0−1 —', 'all of them out');
  await t.press(t.p.locator('#toast button', { hasText: 'Undo' })); await t.wait(500); t.is([(await table())[2], await where()], ['9.1.1 2−1 1 3', ['1: o -o o', '2: o']], 'one Undo puts the three back');
  await t.press(t.p.locator('.sw-t.out')); t.is(await foot(), ['Take out (off)', 'Count 1 again'], 'one that’s out, ticked'); await t.press(t.p.locator('[data-sw="in"]')); await t.wait(500); t.is((await table())[2], '9.1.1 3 1 4', 'counted again');
  // another tag by its number; on the drawing and back; the list shut
  await t.press(t.p.locator('.scd-cn[data-scd-cn="2|10.1.1"]')); await t.wait(400); t.is([await where(), await t.see('.sw-h .tc-key')], [['2: o'], '10.1.1'], 'a number tapped in the table: its list');
  await t.press(t.p.locator('[data-sw="see"]')); await t.wait(500); t.is(await t.run(() => [PE.app.state.current, PE.app.schedules.fixing()]), [2, ['10.1.1']], 'See on the drawing'); await t.press(t.p.locator('#fix-bar [data-fix="done"]')); await counted(); t.is(await t.see('.sw-h .tc-key'), '10.1.1', 'Done: back on its list'); await t.press(t.p.locator('[data-sw="close"]')); t.ok(await t.run(() => !document.querySelector('.scd-where')), 'closed');
  // Auto Sheets: every sheet of a list is a link
  await t.press(t.p.locator('#schedules [data-scd="close"]')); t.run(() => { PE.app.autoSheets(); }).catch(() => {}); await t.p.waitForSelector('#as-review:not([hidden])', { timeout: 20000 }); await t.press(t.p.locator('#as-review .btn.primary').first()); await t.wait(800);
  const refs = await t.run(() => PE.app.state.annots.filter((a) => a.type === 'link' && a.page === 0).map((a) => a.link.page).sort());
  t.is(refs, [3, 3, 3, 4, 5], 'the details in the legend: a link each, A-403,A-803 two');
});
