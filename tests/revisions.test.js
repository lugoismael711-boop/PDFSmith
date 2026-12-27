// kinds: pc
// time: 80
// New revisions: a newer sheet swapped in by its number, a new one added, the markups kept; Undo, and the old sheet still there.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => { await T.open([['A-101.00', '1ST FLOOR PLAN'], ['A-102.00', '2ND FLOOR PLAN']].map(([no, title]) => ({ no, title, text: [['OLD NOTE', 100, 400, 14]] })), 'Set.pdf'); T.mark('m', 0, 'rect', [[300, 100], [360, 150]], { subject: 'Window' }); T.space('s', 0, '34 Oak', 0, [60, 60, 500, 400]); PE.app.changed(); });
  await t.run(async () => { const b = await T.pdf([{ no: 'A-101.00', title: '1ST FLOOR PLAN', text: [['NEW NOTE', 100, 400, 14]] }, { no: 'A-103.00', title: '3RD FLOOR PLAN' }]); await PE.app.revisions.open([new File([b], 'Addendum 2.pdf', { type: 'application/pdf' })]); });
  await t.wait(800); const rows = await t.run(() => PE.app.revisions.rows().map((r) => [r.no, r.page, !!r.add, !!r.on])); t.is(rows, [['A-101.00', 0, false, true], ['A-103.00', null, true, true]], 'matched by number: one replaces, one is new');
  await t.run(() => PE.app.revisions.put()); await t.p.waitForFunction(() => PE.app.state.pages.length === 3, null, { timeout: 25000 }); await t.wait(600);
  const words = (i) => t.run(async (i) => (await PE.app.pageWords(i)).phrases.map((x) => x.text).join(' '), i);
  t.ok(/NEW NOTE/.test(await words(0)) && !/OLD NOTE/.test(await words(0)), 'the new sheet is in'); t.ok(/OLD NOTE/.test(await words(1)), 'the other sheet is as it was'); t.is(await t.run(() => [T.get('m').page, T.get('s').space.name]), [0, '34 Oak'], 'the markup and the space stayed');
  t.ok(await t.run(() => !!PE.app.revisions.of(0)), 'the old sheet is kept, to look at or put back');
  await t.run(() => T.again('Rev.pdf')); await t.wait(400); t.ok(await t.run(() => !!PE.app.revisions.of(0) && PE.app.state.pages.length === 3), 'saved and opened again: still kept');
});
