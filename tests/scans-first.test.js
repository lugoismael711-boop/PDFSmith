// kinds: ipad pc
// time: 240
// Scanned sheets (pictures, no text) are read first, then it goes on by itself: Auto Sheets, a schedule, a takeoff. Skip; not read twice.
const { test } = require('./lib');
test(async (t) => {
  const bar = () => t.run(() => (document.querySelector('#scan-bar').hidden ? '' : `${document.querySelector('#scan-msg').textContent} [${document.querySelector('#scan-bar [data-scan]').textContent}]`));
  const set = (name) => t.run(async (name) => {
    const walls = [[60, 100, 60, 560], [60, 560, 520, 560], [520, 560, 520, 100], [520, 100, 60, 100]], X = [60, 120, 330, 480], Y = [560, 530, 500, 470], rows = [['TAG', 'DESCRIPTION', 'MAKER'], ['W1', 'DOUBLE HUNG WINDOW', 'ACME'], ['W2', 'FIXED WINDOW', 'ACME']];
    await PE.app.openBytes(await T.pdf([
      { no: 'A-101.00', title: 'FIRST FLOOR PLAN', scan: true, lines: walls, text: [['BEDROOM', 100, 400, 12], ['W1', 200, 300, 12], ['W1', 300, 300, 12], ['W2', 400, 300, 12]] },
      { no: 'A-102.00', title: 'SECOND FLOOR PLAN', scan: true, lines: walls, text: [['BEDROOM', 100, 400, 12], ['W1', 200, 300, 12]], stamp: [['APPROVED BY THE DEPARTMENT OF BUILDINGS UNDER DIRECTIVE 14 ON 03/04/2026', 70, 80, 8]] },
      { no: 'A-103.00', title: 'THIRD FLOOR PLAN', text: [['BEDROOM', 100, 400, 12], ['W2', 200, 300, 12], ['GENERAL NOTE: ALL WORK TO COMPLY WITH THE BUILDING CODE', 100, 200, 9]] },
      { no: 'A-601.00', title: 'WINDOW SCHEDULE', scan: true, lines: [...X.map((x) => [x, Y[3], x, Y[0]]), ...Y.map((y) => [X[0], y, X[3], y])], text: [['WINDOW SCHEDULE', 60, 572, 14], ...rows.flatMap((r, i) => r.map((w, k) => [w, X[k] + 8, Y[i + 1] + 10, 11]))] },
    ]), name);
  }, name);
  const reading = () => t.p.waitForFunction(() => !document.querySelector('#scan-bar').hidden && /Reading/.test(document.querySelector('#scan-msg').textContent), null, { timeout: 30000 });
  const over = () => t.p.waitForFunction(() => document.querySelector('#scan-bar').hidden, null, { timeout: 180000 });
  const review = () => t.p.waitForFunction(() => !document.querySelector('#as-review').hidden, null, { timeout: 20000 });
  const close = async () => { await t.run(() => { const b = [...document.querySelectorAll('#as-review button')].find((x) => x.textContent.trim() === 'Cancel'); b.click(); }); await t.wait(300); if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog(); };
  const read = () => t.run(() => [...document.querySelectorAll('#as-review input')].filter((x) => x.type === 'text' && x.getClientRects().length).map((x) => x.value).join(' | '));
  // Auto Sheets: the scans first, then its review by itself
  await set('Scanned.pdf'); await t.wait(400); await t.act('auto-sheets'); await reading();
  t.ok(/^Reading scanned page 1 \(1 of 3\)… Next: Auto Sheets\. \[Skip\]$/.test(await bar()), 'the scanned ones first, one with an approval stamp too: ' + (await bar())); t.ok(await t.run(() => document.querySelector('#as-review').hidden), 'the review waits');
  await over(); await review(); await t.wait(300);
  t.is(await read(), 'A-101.00 | First Floor Plan | A-102.00 | Second Floor Plan | A-103.00 | Third Floor Plan | A-601.00 | Window Schedule', 'then the review by itself: every sheet\'s number and name');
  t.ok(await t.run(async () => (await PE.app.pageWords(0)).phrases.map((p) => p.text).join(' ') === 'BEDROOM W1 W1 W2 FIRST FLOOR PLAN A-101.00'), 'its words are text now');
  await close();
  // saved, opened again (another device): read already
  await t.run(() => T.again('Scanned2.pdf')); await t.wait(400); await t.act('auto-sheets'); await review(); t.is(await bar(), '', 'opened again: not read twice'); await close();
  // Skip: on with what there is
  await set('Skipped.pdf'); await t.wait(400); await t.run(() => indexedDB.deleteDatabase('pdfsmith-scan')); await t.act('auto-sheets'); await reading(); await t.press(t.p.locator('#scan-bar [data-scan]')); await review(); await t.wait(200);
  t.ok((await bar()) === '' && !/A-601/.test(await read()), 'Skip: the review now, with what there is'); await close();
  // a schedule on a scan: its sheet read, then the schedule
  await t.run(() => { PE.app.schedules.read(3, { x: 50, y: 20, w: 445, h: 130 }); }); await reading(); t.ok(/Next: the schedule\./.test(await bar()), 'a schedule on a scanned sheet: the sheet read first');
  await over(); await t.p.waitForFunction(() => document.querySelector('#dlg').open || !document.querySelector('#schedules').hidden, null, { timeout: 20000 }); if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog(); await t.wait(300);
  t.is(await t.run(() => PE.app.schedules.list().map((s) => s.rows.map((r) => r.join(', ')).join(' / '))), ['W1, DOUBLE HUNG WINDOW, ACME / W2, FIXED WINDOW, ACME'], 'then the schedule, by itself');
  // a takeoff on scanned plans: read, then counted
  await t.press(t.p.locator('#schedules').getByRole('button', { name: 'Takeoff…', exact: true })); await t.wait(200);
  if (!(await t.run(() => [...document.querySelectorAll('#tk-list [data-tk="on"]')].every((x) => x.checked)))) await t.press(t.p.locator('.tb-all'));
  await t.press(t.p.locator('#dlg-ok')); await reading(); t.ok(/\(1 of 2\)… Next: the count\./.test(await bar()), 'a takeoff on scanned plans: those read first');
  await over(); await t.p.waitForSelector('.scd-ctab', { timeout: 20000 }); await t.wait(400);
  t.is(await t.run(() => [...document.querySelectorAll('.scd-ctab tr')].map((r) => [...r.children].map((c) => c.textContent.trim()).join(' ')).slice(1)), ['W1 2 1 — 3', 'W2 1 — 1 2', 'All 3 1 1 5'], 'then counted, by itself');
});
