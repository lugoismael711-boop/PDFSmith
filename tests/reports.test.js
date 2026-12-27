// kinds: pc ipad
// time: 90
// The Completion report, the Picture report and the Open items report: made, with the rooms, the items and the words in them.
const { test } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  await third(t);
  await t.run(() => { T.mark('w1', 0, 'cloud', [[100, 280], [160, 330]], { subject: 'Window W-1', comment: 'Glass is cracked' }); T.mark('d1', 0, 'cloud', [[500, 180], [560, 230]], { subject: 'Door D-4', status: 'Completed' }); PE.app.changed(); PE.app.select('w1'); });
  await t.photos(() => t.act('add-photo'), ['#cc3333']); await t.run(() => PE.app.closeViewer());
  for (const [kind, name, has] of [['complete', 'Completion report', ['Window W-1', 'Door D-4', '34 Oak', '32 Oak']], ['pics', 'Picture report', ['Glass is cracked', '34 Oak']], ['open', 'Open items report', ['Glass is cracked', '3L']]]) {
    await t.run((k) => { PE.app.openPreview(k); }, kind); await t.p.waitForFunction(() => !document.querySelector('#pp-save').disabled && /page/.test(document.querySelector('#pp-info').textContent), null, { timeout: 25000 });
    t.is(await t.see('#pp-title'), name, `${name}: opens`);
    if (t.kind !== 'pc') { t.ok(/\d+ pages?/.test(await t.see('#pp-info')), '... ' + (await t.see('#pp-info'))); continue; } // (an iPad shares it instead)
    const w = await t.words((await t.download(() => t.p.locator('#pp-save').click())).bytes);
    for (const x of has) t.ok(w.includes(x), `... has ${x}`);
  }
});
