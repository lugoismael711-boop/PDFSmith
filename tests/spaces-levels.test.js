// kinds: pc
// Building › Floor › Address › Apartment › Room: one of each however many sheets it's on; an elevation's floors; the order of the floors.
const { test } = require('./lib'), { elevation } = require('./sets');
test(async (t) => {
  await elevation(t, { bands: 1, bldg: 1 });
  const path = (id) => t.run((id) => T.path(id), id), mates = (id) => t.run((id) => T.mates(id), id);
  t.is(await path('e1r'), 'Building A > 1st Floor > 45 Oak > 1R', '1R on the elevation is on the floor drawn there'); t.ok((await mates('e1r')).split(',').includes('xr0'), '... and is the 1R of the floor plan');
  t.is(await path('e2r'), 'Building A > 2nd Floor > 45 Oak > 2R', '2R is on the 2nd floor'); t.ok((await mates('b0')).includes('be'), 'Building A is one building on all its sheets');
  await t.run(() => { T.mark('w', 2, 'cloud', [[100, 330], [140, 360]], { subject: 'Window' }); PE.app.changed(); }); t.is(await path('w'), 'Building A > 1st Floor > 45 Oak > 1R', 'a window marked on the elevation is in 1R');
  await t.run(() => PE.app.activateTab('spaces')); await t.wait(200); const rows = await t.run(() => [...document.querySelectorAll('#sp-tree .sp-name > b')].map((x) => x.textContent)); t.is(rows.filter((x) => x === 'Building A').length, 1, 'the list has Building A once'); t.ok(rows.indexOf('1st Floor') < rows.indexOf('2nd Floor'), 'the 1st floor before the 2nd'); t.is(rows.filter((x) => x === '1R').length, 2, '1R once in 45 Oak and once in 51 Oak: ' + rows.length + ' rows');
  // a mezzanine goes where its sheet is
  await t.run(async () => { await T.open([['A-103.00', '3RD FLOOR PLAN'], ['A-104.00', '4TH FLOOR PLAN'], ['A-105.00', 'MEZZANINE PLAN'], ['A-106.00', 'ROOF PLAN']].map(([no, title]) => ({ no, title }))); PE.app.state.annots = []; PE.app.state.spaceTiers = ['Building', 'Floor', 'Address', 'Apartment', 'Room', 'Area']; ['3rd Floor', '4th Floor', 'Mezzanine', 'Roof'].forEach((f, i) => { T.space('b' + i, i, 'Building A', 0, [40, 40, 640, 420]); T.space('f' + i, i, f, 1, [50, 50, 600, 400]); }); PE.app.changed(); }); await t.wait(200);
  t.is(await t.run(() => [...document.querySelectorAll('#sp-tree .sp-name > b')].map((x) => x.textContent)), ['Building A', '3rd Floor', '4th Floor', 'Mezzanine', 'Roof'], 'floors in order, the Mezzanine after the 4th');
  // hide what's in it; delete from the list
  await t.p.locator('#sp-tree [data-sp-fold]').first().click(); await t.wait(150); t.is(await t.run(() => document.querySelectorAll('#sp-tree .sp-row').length), 1, 'what\'s in the building hidden'); await t.p.locator('#sp-tree [data-sp-fold]').first().click(); await t.p.locator('#sp-select').click(); await t.p.locator('#sp-tree .sp-row', { hasText: 'Roof' }).click(); await t.p.locator('#sp-pick [data-sp-do="del"]').click(); await t.wait(200); t.ok(!(await t.run(() => T.get('f3'))), 'ticked and deleted: Roof'); await t.run(() => PE.app.undo()); t.ok(await t.run(() => T.get('f3')), '... and Undo');
});
