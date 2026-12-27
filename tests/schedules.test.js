// kinds: pc
// A schedule read from its sheet by its lines and words; its rows by the tags on the plan; in the PDF.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => {
    const X = [60, 120, 300, 420, 520], Y = [560, 535, 510, 485, 460], rows = [['TAG', 'DESCRIPTION', 'MANUFACTURER', 'QTY'], ['W1', 'DOUBLE HUNG WINDOW', 'ACME', '12'], ['W2', 'FIXED WINDOW', 'ACME', '4'], ['W3', 'AWNING WINDOW', 'BETTER GLASS', '2']];
    const lines = [...X.map((x) => [x, Y[4], x, Y[0]]), ...Y.map((y) => [X[0], y, X[4], y])], text = [['WINDOW SCHEDULE', 60, 572, 14], ...rows.flatMap((r, i) => r.map((w, k) => [w, X[k] + 6, Y[i + 1] + 8, 9]))];
    await T.open([{ no: 'A-601.00', title: 'SCHEDULES', text, lines }, { no: 'A-101.00', title: 'PLAN', text: [['W2', 300, 300, 10]] }], 'Sch.pdf');
  });
  await t.run(async () => { window.got = await PE.app.schedules.read(0, { x: 50, y: 20, w: 490, h: 145 }); }); await t.wait(500);
  if (await t.run(() => document.querySelector('#dlg').open)) await t.dialog();
  await t.wait(300);
  const read = () => t.run(() => (PE.app.schedules.list() || []).map((s) => ({ name: s.name, cols: (s.cols || s.columns || []).map((c) => c.name || c.title || c), rows: s.rows.length, all: JSON.stringify(s.rows) })));
  let l = await read(); t.is(l.length, 1, 'one schedule read'); const s = l[0] || { all: '', cols: [] };
  t.is(s.rows, 3, 'three rows, the headings not one of them'); t.ok(/window schedule/i.test(s.name), 'named by its title: ' + s.name); for (const w of ['W1', 'DOUBLE HUNG WINDOW', 'BETTER GLASS']) t.ok(s.all.toUpperCase().includes(w), `... has ${w}`);
  await t.run(() => PE.app.schedules.open()); await t.wait(300); t.ok(await t.run(() => /Window Schedule/i.test(document.body.innerText)), 'it\'s in the Schedules window');
  await t.run(() => T.again('Sch2.pdf')); l = await read(); t.is(l.map((q) => q.rows), [3], 'saved and opened again: still there');
});
