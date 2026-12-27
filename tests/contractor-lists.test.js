// kinds: pc
// time: 80
// One list per contractor: a PDF each with boxes to tick; ticked and sent back, it says it's done, to check.
const { test } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  await third(t);
  for (const [at, desc, con] of [[[200, 330], 'Patch the wall', 'Ace Drywall'], [[220, 360], 'Sand the ceiling', 'Ace Drywall'], [[600, 330], 'Outlet is loose', 'Ace Electric']]) { await t.run(() => PE.app.setTool('punch')); await t.click(0, at); await t.dialog({ desc, con }); }
  await t.run(() => PE.app.conLists.open()); await t.p.waitForFunction(() => PE.app.conLists.rows().length === 2 && PE.app.conLists.rows().every((r) => r.name), null, { timeout: 25000 });
  t.is(await t.run(() => PE.app.conLists.rows().map((r) => [r.con, r.n])), [['Ace Drywall', 2], ['Ace Electric', 1]], 'a list each: what\'s theirs');
  const f = await t.download(() => t.p.locator('#cl-body .cl-row').first().locator('button').last().click()), w = await t.words(f.bytes); t.ok(/Patch the wall/.test(w) && /Sand the ceiling/.test(w) && !/Outlet/.test(w), 'Ace Drywall\'s PDF: its two, and nobody else\'s');
  // ticked, as they would on a phone
  const back = await t.run(async (b) => { const d = await PDFLib.PDFDocument.load(new Uint8Array(b)), form = d.getForm(), box = form.getFields().filter((x) => /^ps_done_/.test(x.getName())); form.getCheckBox(box[0].getName()).check(); return { n: box.length, bytes: [...(await d.save())] }; }, [...f.bytes]); t.is(back.n, 2, 'a box to tick for each');
  await t.run(async (b) => { const l = await PE.app.lists.read(new Uint8Array(b)); window.told = l && l.rows.map((r) => r.done); if (l) PE.app.lists.take(l); }, back.bytes); await t.wait(900); t.is((await t.run(() => told)).filter(Boolean).length, 1, 'sent back: one was ticked');
  t.is(await t.run(() => PE.app.state.annots.filter((a) => a.punch && (a.log || []).some((e) => /said|says|done/i.test(JSON.stringify(e)))).length), 1, 'it says it\'s done'); t.is(await t.run(() => PE.app.state.annots.filter((a) => a.punch && a.punch.status === 'Closed').length), 0, '... and isn\'t closed until it\'s checked');
});
