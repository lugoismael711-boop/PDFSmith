// kinds: ipad pc
// time: 90
// Old ones to demo first, everywhere else: several selected, a count of several points, copies, punch, notes, reports, Undo, two devices.
const { test } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  const shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  await third(t);
  await t.run(() => { const m = (id, x) => T.mark(id, 0, 'count', [[x, 330]], { subject: 'Type C' }); m('a', 100); m('b', 140); T.mark('n', 0, 'count', [[420, 200], [450, 200], [480, 200]], { subject: 'Type D' }); T.mark('w', 0, 'cloud', [[500, 300], [560, 340]], { subject: 'Storefront' }); PE.app.changed(); });
  const items = () => t.run(() => PE.app.trackItems().map((x) => `${x.old ? 'old ' : ''}${x.a.id}${x.k > 0 ? x.k + 1 : ''}${x.done ? ' done' : ''}`).sort()), get = (id, f) => t.run(([id, f]) => T.get(id)[f], [id, f]);
  t.is(await items(), ['a', 'b', 'n', 'n2', 'n3', 'w'], 'as ever: one check-off each'); t.is(await t.run(() => PE.app.spaceIdx ? !!PE.app.spaceIdx().works : false), false, 'nothing about Demo and New');
  // several selected: Properties
  await t.run(() => PE.app.selectMany(['a', 'b', 'n', 'w'])); await t.act('props'); await t.wait(250); await t.press(t.p.locator('#pm-demo-wrap')); await t.wait(200); await shot('dn1');
  t.is((await items()).length, 12, 'several at once: each has an old one'); await t.run(() => PE.app.undo()); t.is((await items()).length, 6, 'one Undo'); await t.act('redo'); t.is((await items()).length, 12, 'and Redo');
  // a count of several points
  await t.run(() => PE.app.select('n')); await t.wait(200); await t.press(t.p.locator('#p-demo-chips [data-demo-pt="1"]')); await t.press(t.p.locator('#p-done-chips .done-chip').nth(2)); await shot('dn2');
  t.is((await items()).filter((x) => /done/.test(x)), ['n3 done', 'old n2 done', 'old n3 done'], 'point by point: the 2nd one\'s old is out; the 3rd new one\'s in (its old one is out)'); t.ok(/Demo 2 of 3/.test(await t.see('#p-done')) && /New 1 of 3/.test(await t.see('#p-done')), 'said so in Properties');
  t.is(await t.run(() => document.querySelectorAll('.demo-badge').length), 1, '✓ Demo where the old one\'s out and the new one isn\'t in');
  // one that isn't a count
  await t.run(() => PE.app.select('w')); await t.wait(200); await t.press(t.p.locator('#p-demo-btn')); t.is([await get('w', 'status'), Object.keys(await get('w', 'demoPts'))], ['', ['0']], 'the storefront: the old one out, not Completed'); t.ok(/12\/|20\d\d|\d/.test(await t.see('#p-demo-info')), 'when: ' + (await t.see('#p-demo-info')));
  // a copy: its old one is there still
  await t.run(() => PE.app.select('w')); await t.act('copy'); await t.run(() => PE.app.pasteAt(0, [450, 300])); await t.wait(300); const c = await t.run(() => { const a = PE.app.state.annots.at(-1); return [a.subject, a.demo, a.demoPts || null, a.id !== 'w']; }); t.is(c, ['Storefront', 1, null, true], 'a copy: an old one to demo, not out yet'); await t.run(() => PE.app.undo());
  // a note on the old one, and a punch item of its own
  await t.run(() => { PE.app.openInMatrix([T.get('a')]); }); await t.wait(300); t.is(await t.run(() => document.querySelectorAll('#cm-items .cm-it.hit').length), 2, 'at the one asked for, of the two there');
  await t.run(() => document.querySelector('#cm-dpunch').click()); await t.wait(200); await t.dialog(); await t.wait(200); const pins = await t.run(() => PE.app.state.annots.filter((x) => x.type === 'punch').map((x) => [x.punchOf.id, !!x.punchOf.old, x.comment])); t.is(pins.map((x) => [x[0], x[1]]).sort(), [['a', false], ['a', true], ['b', false], ['b', true]], 'the old one and the new one: a punch item each'); t.ok(pins.filter((x) => x[1]).every((x) => /^Demo of old/.test(x[2])), 'it says which: ' + pins.find((x) => x[1])[2]);
  await t.run(() => document.querySelector('#cm-close').click()); await t.wait(200);
  // the reports
  const o = await t.run(() => { const l = PE.app.openItems(true); return [...l.list, ...l.bare].map((e) => `${e.work} ${e.name || e.desc}`); }); t.ok(o.includes('Demo Demo of old Type D') && o.includes('New Type D'), 'Open items: the old ones to demo are on it, apart from the new ones');
  await t.run(() => { PE.app.openPreview('complete'); }); await t.p.waitForFunction(() => !document.querySelector('#pp-save').disabled && /page/.test(document.querySelector('#pp-info').textContent), null, { timeout: 25000 }); if (t.kind === 'pc') { const w = await t.words((await t.download(() => t.p.locator('#pp-save').click())).bytes); t.ok(/Demo of old|Demo/.test(w) && w.includes('Type C'), 'the Completion report has them'); } await t.run(() => document.querySelector('#pp-close').click());
  // two devices: the 1st one's old out on the tablet, the 2nd's on the PC
  const m = await t.run(() => { const n = { id: 'n', type: 'count', page: 0, points: [[1, 1], [2, 2]], style: {}, subject: 'Type D', comment: '', status: '', demo: 1 }, b = { annots: [n] }, x = (o) => ({ annots: [{ ...JSON.parse(JSON.stringify(n)), ...o }] }), r = PE.merge.run(b, x({ demoPts: { 0: '2026-01-01' }, demoPtsBy: { 0: 'T' } }), x({ demoPts: { 1: '2026-01-02' }, donePts: { 1: '2026-01-03' } })), w = r.work || r.data || r.merged || r.out || r; return [w.annots[0].demoPts, w.annots[0].donePts, (r.clashes || []).length]; });
  t.is(m, [{ 0: '2026-01-01', 1: '2026-01-02' }, { 1: '2026-01-03' }, 0], 'two devices: what each one checked off, kept');
  // off: what was checked off as demoed goes, and Undo has it back
  await t.run(() => PE.app.selectMany(['a', 'b', 'n', 'w'])); await t.act('props'); await t.wait(250); await t.press(t.p.locator('#pm-demo-wrap')); await t.wait(200); t.is((await items()).filter((x) => /old/.test(x)), [], 'no old ones: as before'); await t.run(() => PE.app.undo()); t.is((await items()).filter((x) => /old .*done/.test(x)), ['old n2 done', 'old n3 done', 'old w done'], 'Undo has them back');
});
