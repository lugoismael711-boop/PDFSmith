// kinds: pc
// time: 80
// Typical floors: a page for each floor of "4TH-6TH FLOOR PLAN", numbered, with its spaces named for the floor.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => { await T.open([['A-103.00', '3RD FLOOR PLAN'], ['A-104.00', '4TH-6TH FLOOR PLAN'], ['A-107.00', 'ROOF PLAN']].map(([no, title]) => ({ no, title })), 'Typ.pdf'); PE.app.state.spaceTiers = ['Building', 'Floor', 'Address', 'Apartment', 'Room', 'Area']; T.space('b', 1, 'Building A', 0, [40, 40, 500, 420]); T.space('f', 1, '4th Floor', 1, [50, 50, 480, 400]); T.space('r', 1, '4A', 3, [60, 60, 200, 200]); PE.app.changed(); });
  await t.run(() => PE.app.openTypical()); await t.wait(400); const said = await t.see('#ty-body'); t.ok(/A-104/.test(said) && /2 new pages/.test(said), 'offers two pages, for 5 and 6: ' + said.slice(0, 120));
  await t.p.locator('#ty-go').click(); await t.p.waitForFunction(() => PE.app.state.pages.length === 5, null, { timeout: 25000 }); await t.wait(600);
  t.is(await t.run(() => PE.app.sheetGroups().map((g) => g.no)), ['A-103.00', 'A-104.00', 'A-104.00-5F', 'A-104.00-6F', 'A-107.00'], 'each after its sheet, numbered by floor'); const w = await t.run(async () => (await PE.app.pageWords(2)).phrases.map((x) => x.text).join(' ')); t.ok(/ADDED PAGE/.test(w) && /5TH FLOOR PLAN/.test(w), 'the new page says its floor, and that it\'s added'); t.ok(!/ADDED PAGE/.test(await t.run(async () => (await PE.app.pageWords(1)).phrases.map((x) => x.text).join(' '))), 'the original isn\'t marked');
  t.is(await t.run(() => PE.app.state.annots.filter((a) => a.type === 'space').map((a) => `${a.page} ${a.space.name}`).sort()), ['1 4A', '1 4th Floor', '1 Building A', '2 5A', '2 5th Floor', '2 Building A', '3 6A', '3 6th Floor', '3 Building A'], 'the spaces came along, named for the floor');
  await t.run(() => PE.app.undo()); await t.p.waitForFunction(() => PE.app.state.pages.length === 3, null, { timeout: 20000 }); t.ok(true, 'one Undo takes them back');
});
