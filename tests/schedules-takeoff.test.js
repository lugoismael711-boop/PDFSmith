// kinds: ipad pc
// Takeoff…: the sheets a schedule's tags are counted on are ticked, by discipline; its count and count markups follow; in the PDF.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => {
    const X = [60, 120, 300, 420, 520], Y = [560, 535, 510, 485], rows = [['TAG', 'DESCRIPTION', 'MANUFACTURER', 'QTY'], ['W1', 'DOUBLE HUNG WINDOW', 'ACME', '12'], ['W2', 'FIXED WINDOW', 'ACME', '4']];
    const lines = [...X.map((x) => [x, Y[3], x, Y[0]]), ...Y.map((y) => [X[0], y, X[4], y])], text = [['WINDOW SCHEDULE', 60, 572, 14], ...rows.flatMap((r, i) => r.map((w, k) => [w, X[k] + 6, Y[i + 1] + 8, 9]))];
    const tags = (l) => l.map((w, k) => [w, 120 + 90 * k, 300, 10]);
    await T.open([
      { no: 'A-601.00', title: 'SCHEDULES', text, lines },
      { no: 'A-101.00', title: '1ST FLOOR PLAN', text: tags(['W1', 'W1', 'W2']) },
      { no: 'A-102.00', title: '2ND FLOOR PLAN', text: tags(['W1', 'W2']) },
      { no: 'A-401.00', title: 'ENLARGED PLANS', text: tags(['W1', 'W1']) },
      { no: 'S-101.00', title: 'FRAMING PLAN', text: tags(['W2']) },
    ], 'Take.pdf');
  });
  await t.run(async () => { await PE.app.schedules.read(0, { x: 50, y: 20, w: 490, h: 115 }); }); await t.wait(400);
  if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog();
  await t.wait(200);
  const button = (name, on = '#schedules') => t.press(t.p.locator(on).getByRole('button', { name, exact: true }).first());
  const list = () => t.run(() => ({ on: [...document.querySelectorAll('#tk-list [data-tk="on"]:checked')].map((x) => x.closest('.tb-row').querySelector('b').textContent), shut: [...document.querySelectorAll('.tk-disc.shut .tk-fold span')].map((x) => x.textContent), ok: document.querySelector('#dlg-ok').textContent, can: !document.querySelector('#dlg-ok').disabled }));
  const tick = async (what) => { await t.press(t.p.locator(what)); await t.wait(80); };
  const row = (no) => `#tk-list .tb-row:has(b:text-is("${no}")) .tb-it`;
  const table = () => t.run(() => [...document.querySelectorAll('.scd-ctab tr')].map((r) => [...r.children].map((c) => c.textContent.trim()).join(' ')));
  const go = async () => { await t.press(t.p.locator('#dlg-ok')); await t.p.waitForSelector('.scd-ctab, .scd-count p'); await t.wait(500); };
  await button('Takeoff…'); await t.wait(200);
  t.is(await list(), { on: ['A-601.00', 'A-101.00', 'A-102.00', 'A-401.00'], shut: ['Structural'], ok: 'Count on 4 sheets', can: true }, 'its discipline\'s sheets ticked, the others shut');
  // not the enlarged plan (the same windows again); the framing plan too
  await tick(row('A-401.00')); await tick(row('A-601.00')); await tick('.tk-fold:has-text("Structural")'); await tick(row('S-101.00'));
  t.is((await list()).ok, 'Count on 3 sheets', 'ticked and unticked: the button says how many');
  await go();
  t.is(await table(), ['Tag A-101.00 A-102.00 S-101.00 Total', 'W1 2 1 — 3', 'W2 1 1 1 3', 'All 3 2 1 6'], 'counted on those sheets only');
  t.ok(await t.run(() => { const r = document.querySelector('.scd-count').getBoundingClientRect(); return r.top > 40 && r.bottom <= innerHeight; }), 'the count is in view');
  // its count markups: on those sheets
  await button('Make count markups'); await t.wait(200);
  t.ok(!(await t.run(() => !!document.querySelector('#dlg [name="off"]'))), 'none made elsewhere: nothing to ask'); await t.dialog(); await t.wait(400);
  const marks = () => t.run(() => PE.app.state.annots.filter((a) => a.type === 'count').map((a) => a.page).sort().join(''));
  t.is(await marks(), '111224', 'a count markup at each tag on them');
  // kept in the PDF
  await t.run(() => T.again('Take2.pdf')); await t.wait(200);
  t.is(await t.run(() => PE.app.schedules.list()[0].take), [1, 2, 4], 'the sheets picked are kept in the PDF');
  // from the menu: the same sheets ticked; one taken out, its markups go when you say so
  await t.act('takeoff'); await t.wait(200);
  t.is((await list()).on.sort(), ['A-101.00', 'A-102.00', 'S-101.00'], 'Takeoff… again: ticked as you left them');
  await tick(row('S-101.00')); await go(); t.is(await marks(), '111224', 'its markups stay until you make them again');
  await button('Make count markups'); await t.wait(200); t.ok(/Take off the count markup made before on S-101\.00/.test(await t.run(() => document.querySelector('#dlg-body').innerText)), 'those on a sheet not in the takeoff: asked');
  await t.press(t.p.locator('#dlg label:has([name="off"])')); await t.press(t.p.locator('#dlg-ok')); await t.wait(400); t.is(await marks(), '11122', 'taken off');
  // none ticked: nothing to count; all of them; a page taken out
  await button('Sheets…'); await t.wait(200); await tick('.tb-all'); t.is((await list()).ok, 'Count on 5 sheets', 'every sheet'); await tick('.tb-all'); t.is(await list().then((l) => [l.on.length, l.can]), [0, false], 'none: no count');
  await t.press(t.p.locator('#dlg [value="cancel"]').first()); await t.wait(200); t.is(await t.run(() => PE.app.schedules.list()[0].take), [1, 2], 'cancelled: as it was');
  // a picked sheet of another discipline: its tags show their row there too
  await button('Sheets…'); await t.wait(200); await tick('.tk-fold:has-text("Structural")'); await tick(row('S-101.00')); await go();
  t.is(await t.run(() => !!PE.app.schedules.tagAt(4, [126, PE.app.state.pages[4].vp.height - 303], 4)), true, 'picked: its tags show their row there');
  // a sheet before them taken out: the same sheets still
  await t.run(() => { document.querySelector('#schedules [data-scd="close"]').click(); PE.app.goToPage && PE.app.goToPage(0); }); await t.wait(200);
  t.p.once('dialog', (d) => d.accept()); await t.act('delete-page'); await t.wait(800);
  t.is(await t.run(() => [PE.app.state.pages.length, ...PE.app.schedules.list()[0].take]), [4, 0, 1, 3], 'a sheet deleted: the ones picked are still the ones picked');
});
