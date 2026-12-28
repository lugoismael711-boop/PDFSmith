// kinds: ipad pc
// time: 90
// Fix the takeoff: on the drawing, a wrong one is taken out and a missed one added; the count, its markups and the PDF follow. A note's letter is no tag.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => {
    const X = [60, 120, 300, 420, 520], Y = [560, 535, 510, 485, 460], rows = [['TYPE', 'DESCRIPTION', 'MANUFACTURER', 'QTY'], ['A', 'LED TROFFER', 'ACME', '12'], ['B', 'WALL SCONCE', 'ACME', '4'], ['G', 'STRIP LIGHT', 'ACME', '4']];
    const lines = [...X.map((x) => [x, Y[4], x, Y[0]]), ...Y.map((y) => [X[0], y, X[4], y])], text = [['LIGHTING FIXTURE SCHEDULE', 60, 572, 14], ...rows.flatMap((r, i) => r.map((w, k) => [w, X[k] + 6, Y[i + 1] + 8, 9]))];
    const note = (l, y, s) => [[l, 80, y, 10], [s, 104, y, 10]];
    await T.open([
      { no: 'E-600.00', title: 'SCHEDULES', text, lines },
      { no: 'E-100.00', title: 'CELLAR PLAN', text: [['A', 120, 500], ['A', 220, 500], ['G', 320, 500], ['B', 420, 500], ['A', 520, 500], ['G', 620, 500], ['A/B', 120, 420],
        ...note('A.', 250, 'ANY EXISTING MEP INFRASTRUCTURE TO REMAIN WILL BE AVOIDED'), ...note('B.', 230, 'COORDINATE ALL SHUTDOWNS'), ...note('C.', 210, 'FINAL LOCATION OF ALL EQUIPMENT'),
        ...note('A', 160, 'RUN ALL NEW CIRCUITS IN THE CEILING'), ...note('B', 140, 'TIGHT TO SLAB WITH ALL CONDUIT')] },
      { no: 'E-101.00', title: '1ST FLOOR PLAN', text: [['A', 200, 400], ['B', 300, 400]] },
    ], 'Fix.pdf');
    await PE.app.schedules.read(0, { x: 50, y: 20, w: 490, h: 145 });
  });
  await t.wait(400); if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog(); await t.wait(200);
  const H = 612, up = (x, y) => [x + 3, H - y - 4], touch = (page, q) => (t.kind === 'pc' ? t.click(page, q) : t.tap(page, q));
  const button = (name, on = '#schedules') => t.press(t.p.locator(on).getByRole('button', { name, exact: true }).first());
  const table = () => t.run(() => [...document.querySelectorAll('.scd-ctab tr')].map((r) => [...r.children].map((c) => c.textContent.trim()).join(' ')).slice(1));
  const lit = () => t.run(() => (PE.app.schedules.fixing() || []).sort().join(' ')), say = () => t.see('#fix-say'), marks = () => t.run(() => PE.app.state.annots.filter((a) => a.type === 'count').map((a) => `${a.page}${a.fromSched.key}`).sort().join(' '));
  const act = (a) => t.press(t.p.locator(`#fix-bar [data-fix="${a}"]`)), counted = async () => { await t.p.waitForSelector('.scd-ctab'); await t.wait(400); };
  await button('Takeoff'); await t.wait(200); if (!(await t.run(() => [...document.querySelectorAll('#tk-list [data-tk="on"]')].every((x) => x.checked)))) await t.press(t.p.locator('.tb-all')); await t.press(t.p.locator('#dlg-ok')); await counted();
  t.is(await table(), ['A 3 1 4', 'B 1 1 2', 'G 2 — 2', 'All 6 2 8'], 'the letters of the notes (A. ANY EXISTING…) aren\'t counted');
  await button('Make count markups'); await t.wait(200); await t.dialog(); await t.wait(400); t.is(await marks(), '1A 1A 1A 1B 1G 1G 2A 2B', 'a count markup at each');
  // on the drawing: a wrong one out
  await button('Fix on the drawing'); await t.wait(600);
  t.ok(await t.run(() => document.querySelector('#schedules').hidden && PE.app.state.current === 1), 'on the drawing, a sheet that has some'); t.is(await lit(), 'A A A B G G', 'all of them lit up');
  t.ok(/^E-100\.00: 6 counted\. (Tap|Click) a wrong one to take it out, a missed one to add it\.$/.test(await say()), await say());
  await touch(1, up(520, 500)); t.is(await lit(), '-A A A B G G', 'a tap: taken out'); t.is(await marks(), '1A 1A 1B 1G 1G 2A 2B', 'its count markup too'); t.ok(/5 counted, 1 taken out/.test(await say()), 'the bar says so');
  await touch(1, up(520, 500)); t.is([await lit(), await marks()], ['A A A B G G', '1A 1A 1A 1B 1G 1G 2A 2B'], 'tapped again: counted again, its markup back'); await touch(1, up(520, 500));
  // a missed one: which type, then the next ones by a tap
  await touch(1, [420, 330]); t.is(await t.run(() => [...document.querySelectorAll('#fix-pick [data-fix-key]')].map((b) => b.textContent)), ['A', 'B', 'G'], 'a tap where nothing is: which one?');
  await t.press(t.p.locator('#fix-pick [data-fix-key="G"]')); await t.wait(200); t.is(await lit(), '+G -A A A B G G', 'added'); await touch(1, [480, 330]); t.is(await lit(), '+G +G -A A A B G G', 'the next one by one tap'); t.is(await t.see('#fix-add'), 'Adding G ▾', 'the bar says which');
  await touch(1, up(120, 420)); t.is(await t.run(() => [...document.querySelectorAll('#fix-pick [data-fix-key]')].map((b) => b.textContent)), ['A', 'B'], 'a word it missed (A/B) tapped: which of its two?'); await t.press(t.p.locator('#fix-pick [data-fix-key="A"]')); await t.wait(200); t.is(await lit(), '+A +G +G -A A A B G G', 'that one added');
  await touch(1, up(80, 230)); t.is((await lit()).match(/\+B/g).length, 1, 'the letter of a note tapped: added as you say'); await touch(1, up(80, 230)); t.ok(!/\+B/.test(await lit()), 'and gone again'); await touch(1, [480, 330]); t.is((await lit()).match(/\+G/g).length, 1, 'an added one tapped: gone');
  await t.act('undo'); t.is((await lit()).match(/\+G/g).length, 2, 'Undo'); await t.act('redo');
  // several at once
  await act('box'); t.is(await say(), 'Drag a box around the wrong ones', 'Take out several: a box'); await t.drag(1, [90, 95], [240, 120]); await t.wait(200); t.is((await lit()).match(/-A/g).length, 3, 'all in it taken out');
  await act('done'); await counted(); t.is((await table()).slice(-1), ['All 5 2 7'], 'Done: the count as it is now'); t.ok(/3 taken out/.test(await t.see('.scd-cout')), 'it says how many are out');
  t.ok(!(await t.run(() => document.querySelector('.scd-diff'))), 'its markups are as counted');
  // one type, from its number; every one of it out
  await t.press(t.p.locator('.scd-cn[data-scd-cn="1|G"]')); await t.wait(400); t.is(await t.run(() => document.querySelectorAll('.scd-where [data-sw-g="1"] [data-sw-on]').length), 3, 'a number tapped: each one listed on the schedule\'s page'); await t.press(t.p.locator('.scd-where [data-sw="see"]').first()); await t.wait(500); t.is(await lit(), '+G G G', 'See on the drawing: only those'); t.ok(/^G on E-100\.00: 3 counted/.test(await say()), 'the bar: ' + (await say())); await t.press(t.p.locator('#fix-all')); await t.wait(200); t.is(await lit(), '-G -G', 'Take all 3 out'); await t.act('undo'); await act('done'); await counted();
  // in the PDF
  const now = await table(); await t.run(() => T.again('Fix2.pdf')); await t.wait(300); await t.run(() => PE.app.schedules.open(PE.app.schedules.list()[0].id)); await button('Pick sheets and count…'); await t.wait(200); await t.press(t.p.locator('#dlg-ok')); await counted(); t.is(await table(), now, 'saved, opened again and counted again: still fixed');
  // a count markup deleted: out of the takeoff
  await t.run(() => { document.querySelector('#schedules [data-scd="close"]').click(); const a = PE.app.state.annots.find((x) => x.page === 2 && x.fromSched && x.fromSched.key === 'B'); PE.app.select(a.id); }); await t.act('delete'); t.ok(/deleted, and out of the takeoff/.test(await t.toast()), 'its count markup deleted: ' + (await t.toast()));
  // the tag's card
  await t.run(() => PE.app.goToPage(2)); await t.wait(300); const a1 = await t.run(() => { const a = PE.app.state.annots.find((x) => x.page === 2 && x.fromSched && x.fromSched.key === 'A'); PE.app.state.annots = PE.app.state.annots.filter((x) => x !== a); PE.app.changed(); return !!a; });
  await touch(2, up(200, 400)); await t.press(t.p.locator('#tag-card [data-tc-out]')); await counted(); t.ok(a1 && (await t.run(() => document.querySelectorAll('.scd-where [data-sw-on]:checked').length)) === 1, 'a tag\'s card: Take out of the takeoff opens its schedule, that one ticked');
  await t.press(t.p.locator('[data-sw="out"]')); await t.wait(500); await t.press(t.p.locator('#schedules [data-scd="close"]')); await t.run(() => PE.app.goToPage(2)); await t.wait(200); await t.act('fix-takeoff'); await t.wait(200); t.is(await lit(), '-A -B', 'taken out there: Fix the takeoff, from the menu, has it so'); await act('done');
  // count markups of an earlier run on the letters of the notes: said, lit up in red, and off
  const old = () => t.run(() => { const l = PE.app.schedules.list()[0], H = 612; for (const [k, y] of [['A', 250], ['B', 230]]) T.mark('old' + k + PE.app.state.annots.length, 1, 'count', [[84, H - y - 4]], { subject: 'Type ' + k, fromSched: { id: l.id, key: k, auto: true } }); PE.app.changed(); PE.app.schedules.open(l.id); });
  const before = await marks(); await old(); await counted();
  t.ok(/don't match: 2 are where nothing is counted/.test(await t.see('.scd-diff')), 'markups of an earlier run on the notes: ' + (await t.see('.scd-diff'))); if (process.env.SHOT) await t.p.screenshot({ path: `${process.env.SHOT}/fix3-${t.kind}.png` });
  await button('Update them'); await t.wait(300); t.is([await marks(), await t.run(() => !!document.querySelector('.scd-diff'))], [before, false], 'Update them: off, the rest as they were');
  await old(); await t.wait(200); await button('Fix on the drawing'); await t.wait(400); t.is((await lit()).match(/\?/g).length, 2, 'or on the drawing: in red'); t.ok(/Red: 2 count markups at no tag\./.test(await say()), 'the bar says what they are'); if (process.env.SHOT) await t.p.screenshot({ path: `${process.env.SHOT}/fix4-${t.kind}.png` });
  // a box by a finger
  await t.run(() => { document.querySelector('#viewer').scrollTop += 260; }); await t.wait(200); await act('box'); const from = await t.at(1, [70, 345]), to = await t.at(1, [100, 395]);
  if (t.kind === 'pc') await t.drag(1, [70, 345], [100, 395]);
  else { const f = await t.c.newCDPSession(t.p), go = (type, q) => f.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q[0], y: q[1] }] : [] }); await go('touchStart', from); for (let k = 1; k <= 8; k++) { await go('touchMove', from.map((v, j) => v + ((to[j] - v) * k) / 8)); await t.wait(16); } await t.wait(120); await go('touchEnd'); await f.detach(); }
  await t.wait(300); t.is([/\?/.test(await lit()), await marks()], [false, before], 'a box around them: both off'); await act('done'); await t.wait(200); await t.press(t.p.locator('#schedules [data-scd="close"]'));
  // start over
  await t.run(() => PE.app.schedules.open(PE.app.schedules.list()[0].id)); await t.wait(200); await t.press(t.p.locator('#schedules .scd-morebtn').first()); await t.press(t.p.locator('[data-scd="startover"]')); await t.dialog(); await t.wait(200);
  t.is(await marks(), '', 'Start over: its count markups off'); await t.press(t.p.locator('#dlg-ok')); await counted(); t.is((await table()).slice(-1), ['All 6 2 8'], 'and counted afresh');
});
