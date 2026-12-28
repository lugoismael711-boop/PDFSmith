// kinds: ipad pc
// time: 90
// Old ones to demo first: a window counted from its schedule is checked off as Demo (the old one out), then New. And the matrix opens at the markup selected.
const { test, unzip } = require('./lib');
test(async (t) => {
  await t.run(async () => {
    const X = [60, 120, 300, 420], Y = [560, 535, 510, 485], rows = [['TYPE', 'DESCRIPTION', 'MANUFACTURER'], ['B', 'SINGLE WINDOW', 'ACME'], ['C', 'DOUBLE WINDOW', 'ACME']];
    const lines = [...X.map((x) => [x, Y[3], x, Y[0]]), ...Y.map((y) => [X[0], y, X[3], y])], text = [['WINDOW SCHEDULE', 60, 572, 14], ...rows.flatMap((r, i) => r.map((w, k) => [w, X[k] + 6, Y[i + 1] + 8, 9]))];
    await T.open([{ no: 'A-600.00', title: 'WINDOW SCHEDULES', text, lines }, { no: 'A-201.00', title: 'EXTERIOR ELEVATIONS', text: [['C', 150, 400], ['B', 350, 400], ['C', 150, 250], ['B', 350, 250], ['C', 600, 400]] }], 'Win.pdf');
    PE.app.state.spaceTiers = ['Building', 'Floor', 'Address', 'Apartment', 'Room', 'Area'];
    T.space('f3', 1, '3rd Floor', 1, [60, 160, 440, 120]); T.space('f2', 1, '2nd Floor', 1, [60, 310, 440, 120]); T.space('r3', 1, '3R', 3, [70, 170, 190, 100]); T.space('l3', 1, '3L', 3, [280, 170, 190, 100]); T.space('r2', 1, '2R', 3, [70, 320, 190, 100]); T.space('l2', 1, '2L', 3, [280, 320, 190, 100]);
    PE.app.changed();
    await PE.app.schedules.read(0, { x: 50, y: 20, w: 380, h: 120 });
  });
  await t.wait(400); if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog(); await t.wait(200);
  const button = (name, on = '#schedules') => t.press(t.p.locator(on).getByRole('button', { name, exact: true }).first()), shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  const items = () => t.run(() => PE.app.trackItems().map((x) => `${x.work || '-'} ${x.subject.slice(-1)} ${x.path.map((y) => y.name).pop() || '-'}${x.done ? ' done' : ''}`).sort()), demo = async () => (await items()).filter((x) => /^Demo/.test(x)), done = async () => (await items()).filter((x) => /done/.test(x));
  // the takeoff, with old ones to demo
  await button('Takeoff…'); await t.wait(200); await t.press(t.p.locator('.tb-all')); if (!(await t.run(() => [...document.querySelectorAll('#tk-list [data-tk="on"]')].every((x) => x.checked)))) await t.press(t.p.locator('.tb-all'));
  await shot('dm1'); await t.press(t.p.locator('.tk-demo')); await t.press(t.p.locator('#dlg-ok')); await t.p.waitForSelector('.scd-ctab'); await t.wait(300);
  t.ok(await t.run(() => document.querySelector('[data-scd-demo]').checked), 'ticked in the Takeoff box: on with the count'); await button('Make count markups'); await t.wait(200); await t.dialog(); await t.wait(400);
  t.is(await items(), ['Demo B 2L', 'Demo B 3L', 'Demo C -', 'Demo C 2R', 'Demo C 3R', 'New B 2L', 'New B 3L', 'New C -', 'New C 2R', 'New C 3R'], 'each window: its Demo and its New, one marker'); t.is(await t.run(() => PE.app.state.annots.filter((a) => a.type === 'count').length), 5, 'five markers for five windows');
  t.is((await t.see('.scd-dn')).replace(/\s+/g, ' '), 'Demo 0 of 5 New 0 of 5', 'how far along, with the takeoff'); await shot('dm2');
  // off, and on again, with the ones marked up already
  await t.press(t.p.locator('[data-scd-demo]')); await t.wait(300); t.is([(await items()).length, await t.see('.scd-dn')], [5, '0 of 5 done'], 'the switch off: one check-off each'); await t.press(t.p.locator('[data-scd-demo]')); await t.wait(300); t.is((await items()).length, 10, 'and on: the ones made before too');
  // the matrix at what's selected
  await t.press(t.p.locator('#schedules [data-scd="close"]')); await t.run(() => PE.app.goToPage(1)); await t.wait(400);
  const at = [153, 612 - 404]; if (t.kind === 'pc') { const [x, y] = await t.at(1, at); await t.p.mouse.click(x, y, { button: 'right' }); await t.wait(200); await shot('dm3'); await t.press(t.p.locator('.sheet-menu').getByRole('button', { name: 'Completion matrix' })); }
  else { await t.tap(1, at); await t.wait(500); await shot('dm3'); await t.press(t.p.locator('#sel-matrix')); }
  await t.wait(400); await shot('dm4');
  const open = await t.run(() => ({ on: !document.querySelector('#completion').hidden, title: document.querySelector('#cm-dtitle').textContent, hit: [...document.querySelectorAll('#cm-items .cm-it.hit b')].map((b) => b.textContent), heads: [...document.querySelectorAll('#cm-items .cm-wh')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()), tab: (document.querySelector('#cm-ttabs .active, #cm-ttabs [aria-selected="true"], #cm-ttabs .on') || { textContent: '' }).textContent.trim() }));
  t.ok(open.on && /^3R · .*C$/.test(open.title), 'Completion matrix on the markup: open at its room and type: ' + open.title); t.is(open.hit, ['Demo of old Type C 1', 'Type C 1'], 'its lines lit up'); t.is(open.heads, ['Demo 0 of 1 done', 'New 0 of 1 done'], 'Demo first, then New'); t.ok(/Windows/.test(open.tab), 'on its trade\'s tab: ' + open.tab);
  // the old one out
  await t.press(t.p.locator('#cm-items .cm-it.hit .cm-chk').first()); await t.wait(200); t.is(await done(), ['Demo C 3R done'], 'Demo checked off: only that'); t.ok(/Demo\s*1\/5/.test(await t.see('#cm-sum')) && /New\s*0\/5/.test(await t.see('#cm-sum')), 'the matrix counts them apart: ' + (await t.see('#cm-sum')));
  const xl = await t.download(() => t.run(() => PE.app.exportCompletionExcel())), all = Object.values(unzip(xl.bytes)).join(' '); t.ok(all.includes('Demo of old Type C 1') && all.includes('Demo / New'), 'in Excel');
  await t.run(() => document.querySelector('#cm-close').click()); await t.wait(400); t.is(await t.run(() => document.querySelectorAll('.demo-badge').length), 1, '✓ Demo on the drawing'); await shot('dm5');
  t.is(await t.run(() => PE.app.markupRows ? 1 : [...document.querySelectorAll('.demo-badge')].length), 1, 'only there');
  // Properties
  const c2 = await t.run(() => { const a = PE.app.state.annots.find((x) => x.demoPts); PE.app.select(a.id); return a.id; }); await t.act('props'); await t.wait(200); t.ok(/Demo: the old one is out/.test(await t.see('#p-done')) && /New: the new one is in/.test(await t.see('#p-done')), 'Properties: both, a box each'); await shot('dm6');
  await t.press(t.p.locator('#p-done-btn')); t.is(await done(), ['Demo C 3R done', 'New C 3R done'], 'New checked off'); t.is(await t.run((id) => T.get(id).status, c2), 'Completed', 'Completed is the new one in'); await t.press(t.p.locator('#p-done-btn')); t.is(await done(), ['Demo C 3R done'], 'and back: the old one is out still');
  // the new one in: the old one's out, without saying
  await t.run(() => PE.app.setDone(PE.app.trackItems().filter((x) => !x.old && x.path.map((y) => y.name).pop() === '2L'), true)); t.is(await done(), ['Demo B 2L done', 'Demo C 3R done', 'New B 2L done'], 'the new one in: its old one is out'); await t.run(() => PE.app.setDone(PE.app.trackItems().filter((x) => x.old && x.path.map((y) => y.name).pop() === '2L'), false)); t.is(await done(), ['Demo C 3R done'], 'the old one there still: the new one isn\'t in'); 
  // one with no old one there
  await t.run(() => { const a = PE.app.state.annots.find((x) => x.type === 'count' && !PE.app.spacePath(x).length); PE.app.select(a.id); }); await t.wait(200); await t.press(t.p.locator('.p-demo-l', { hasText: 'Old one to demo first' }).first()); t.is((await demo()).length, 4, 'a new opening: unticked, only its New');
  // saved
  await t.run(() => PE.app.setDone(PE.app.trackItems().filter((x) => x.old && x.path.map((y) => y.name).pop() === '2R'), true));
  const was = await items(); await t.run(() => T.again('Win2.pdf')); await t.wait(200); t.is(await items(), was, 'saved in the PDF and opened again: the same'); t.ok(await t.run(() => PE.app.schedules.list()[0].demo === 1), 'the takeoff too');
  // the file opened again, not counted since: the switch is there for the ones marked up before
  await t.run(() => PE.app.schedules.open(PE.app.schedules.list()[0].id)); await t.wait(300); const sw = t.p.locator('[data-scd-demo]'); t.ok((await sw.count()) === 1 && (await t.run(() => !!document.querySelector('.scd-demo [data-scd="matrix"]'))), 'opened again: the switch and the matrix are with the takeoff'); await sw.scrollIntoViewIfNeeded(); await shot('dm7');
  t.p.once('dialog', (d) => d.accept()); await t.press(sw); await t.wait(300); t.is((await demo()).length, 0, 'off, without counting'); await t.press(t.p.locator('[data-scd-demo]')); await t.wait(300); t.is([(await items()).length, (await t.see('.scd-dn')).replace(/\s+/g, ' ')], [10, 'Demo 0 of 5 New 0 of 5'], 'on: all of them, the new opening too');
  await button('Completion matrix'); await t.wait(300); t.ok(await t.run(() => !document.querySelector('#completion').hidden && document.querySelector('#schedules').hidden), 'its Completion matrix button: the matrix');
});
