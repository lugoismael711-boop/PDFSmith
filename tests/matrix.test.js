// kinds: pc ipad
// The Completion matrix: a row a room, a column a subject; checked off, in Excel, and kept in the PDF.
const { test, unzip } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  await third(t);
  await t.run(() => { T.space('ki', 0, 'Kitchen', 4, [90, 300, 60, 60]); T.mark('cab', 0, 'cloud', [[95, 310], [140, 340]], { subject: 'Cabinets' }); T.mark('grab', 0, 'count', [[100, 270], [120, 270], [560, 200]], { subject: 'Grab Bars' }); PE.app.changed(); });
  const model = () => t.run(() => PE.app.trackItems().map((x) => ({ s: x.subject, at: x.path.map((y) => y.name).join(' > '), done: !!x.done })));
  let m = await model(); t.is(m.length, 4, 'a cloud and three points counted: four things to check off');
  t.is(m.find((x) => x.s === 'Cabinets').at, 'Building A > 3rd Floor > 34 Oak > 3L > Kitchen', 'the cabinets are in the kitchen of 3L'); t.is(m.filter((x) => x.s === 'Grab Bars').map((x) => x.at.split(' > ').pop()).sort(), ['32 Oak', '3L', '3L'], 'each point in the space it\'s in');
  await t.run(() => PE.app.openCompletion()); await t.wait(300); const text = await t.see('#completion'); for (const w of ['Cabinets', 'Grab Bars', '3L', 'Kitchen', '32 Oak']) t.ok(new RegExp(w, 'i').test(text), `the matrix has ${w}`);
  await t.run(() => PE.app.setDone(PE.app.trackItems().filter((x) => x.subject === 'Cabinets'), true)); await t.wait(200); m = await model(); t.is(m.filter((x) => x.done).map((x) => x.s), ['Cabinets'], 'checked off: only that'); t.is(await t.run(() => T.get('cab').status), 'Completed', '... and the markup is Completed on the drawing');
  const x = await t.download(() => t.run(() => PE.app.exportCompletionExcel())), z = unzip(x.bytes), all = Object.values(z).join(' '); t.ok(/\.xlsx$/.test(x.name) && z['xl/workbook.xml'], 'to Excel: ' + x.name.replace(/Set.*?-/, 'Set-')); for (const w of ['Cabinets', 'Grab Bars', 'Kitchen', '34 Oak', '3rd Floor']) t.ok(all.includes(w), `Excel has ${w}`);
  await t.run(() => T.again()); m = await model(); t.is(m.filter((q) => q.done).map((q) => q.s), ['Cabinets'], 'saved and opened again: still checked off, and the rest open'); t.is(m.length, 4, '... nothing lost');
  await t.run(() => PE.app.setDone(PE.app.trackItems().filter((q) => q.done), false)); await t.run(() => PE.app.undo()); t.is((await model()).filter((q) => q.done).length, 1, 'taken off, and Undo');
});
