// kinds: ipad pc
// An item in the matrix's list: only its box checks it off; a tap on the item opens its own notes and action items, to add to.
const { test, unzip } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  const shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  await third(t);
  await t.run(() => { const m = (id, x, y, s, o) => T.mark(id, 0, 'count', [[x, y]], { subject: s, forTrade: 'Window Installer', ...o }); m('a1', 230, 200, 'Type A'); m('a2', 260, 200, 'Type A'); m('tb', 230, 240, 'Type B'); m('c1', 420, 200, 'Type A'); T.mark('g', 0, 'count', [[430, 300], [460, 300]], { subject: 'Grab Bars' }); PE.app.changed(); });
  const done = () => t.run(() => PE.app.trackItems().filter((x) => x.done).map((x) => x.a.id)), log = (id) => t.run((id) => (T.get(id).log || []).map((e) => [e.kind, e.text]), id), names = () => t.run(() => [...document.querySelectorAll('#cm-items .cm-it-main b')].map((b) => b.textContent)), open = () => t.run(() => [...document.querySelectorAll('#cm-items [data-it]')].map((b) => b.getAttribute('aria-expanded') === 'true')), item = (n) => t.p.locator('#cm-items [data-it]').nth(n), card = t.p.locator('#cm-items .cm-lgs.open');
  await t.run(() => PE.app.openInMatrix([T.get('a1'), T.get('a2')])); await t.wait(300);
  t.is(await names(), ['Type A 1', 'Type A 2'], 'two windows of a type in one place: told apart'); t.is(await open(), [false, false], 'none open'); t.is(await t.run(() => document.querySelectorAll('#cm-items .cm-lg-b').length), 0, 'no extra button: the item itself');
  // a tap on the item: open, not checked off
  await t.press(item(1)); await t.wait(200); t.is([await open(), await done()], [[false, true], []], 'a tap on the 2nd: open, and nothing checked off'); t.ok(/on this one only/.test(await t.see('#cm-items .cm-lgs.open')), 'it says it\'s for this one'); await shot('in1');
  await t.press(card.getByRole('button', { name: '＋ Note' })); await t.wait(200); t.is(await t.see('#dlg-title'), 'Type A 2', 'its name on the note'); await t.dialog({ text: 'Sash is cracked' }); await t.wait(200);
  await t.press(card.getByRole('button', { name: '＋ Action item' })); await t.wait(200); await t.dialog({ text: 'Order a new sash', who: 'Ace Windows' }); await t.wait(200); await shot('in2'); t.ok(await t.run(() => { const r = [...document.querySelectorAll('#cm-items .cm-lgs.open .btn')].pop().getBoundingClientRect(), q = document.querySelector('#cm-items').getBoundingClientRect(); return r.bottom <= q.bottom + 1; }), 'the buttons to add are in sight still');
  t.is([await log('a1'), await log('a2')], [[], [['note', 'Sash is cracked'], ['act', 'Order a new sash']]], 'on that window only'); t.is(await open(), [false, true], 'still open, to add another'); t.ok(/Sash is cracked/.test(await t.see('#cm-items .cm-lgs.open')) && /Ace Windows/.test(await t.see('#cm-items .cm-lgs.open')), 'and there to read');
  // the other one: its own
  await t.press(item(0)); await t.wait(200); t.is(await open(), [true, false], 'the 1st: open, the 2nd shut'); t.ok(!/Sash/.test(await t.see('#cm-items .cm-lgs.open')), 'nothing on it yet'); t.ok(/Sash is cracked/.test(await t.see('#cm-items')), 'what\'s on the 2nd is still in the list');
  await t.press(card.getByRole('button', { name: '＋ Note' })); await t.wait(200); await t.dialog({ text: 'Lead paint tested' }); await t.wait(200); t.is([(await log('a1')).length, (await log('a2')).length], [1, 2], 'each its own'); await t.press(item(0)); await t.wait(150); t.is(await open(), [false, false], 'another tap shuts it');
  // the box: checks it off, and only that one
  await t.press(t.p.locator('#cm-items .cm-chk[data-chk="0"]')); await t.wait(200); t.is([await done(), await open()], [['a1'], [false, false]], 'the box checks it off'); await t.press(item(0)); await t.wait(150); t.is(await done(), ['a1'], 'a tap on it after: still done'); await t.press(t.p.locator('#cm-items .cm-chk[data-chk="0"]')); await t.wait(150); t.is(await done(), [], 'the box again: not done');
  // from the drawing: one selected, its notes open; and a list of one
  await t.run(() => { document.querySelector('#cm-close').click(); PE.app.openInMatrix([T.get('a2')]); }); await t.wait(300); t.is(await open(), [false, true], 'from the drawing: the one selected is open'); t.ok(await t.run(() => { const r = document.querySelector('#cm-items .cm-lgs.open').getBoundingClientRect(), q = document.querySelector('#cm-items').getBoundingClientRect(); return r.top >= q.top - 1 && r.top < q.bottom; }), '... in sight');
  await t.run(() => { document.querySelector('#cm-close').click(); PE.app.openInMatrix([T.get('tb')]); }); await t.wait(300); t.is([await names(), await open()], [['Type B 1'], [true]], 'the only one there: open');
  // the points of one count, and the room's own page
  await t.run(() => { document.querySelector('#cm-close').click(); PE.app.openInMatrix([T.get('g')]); }); await t.wait(300); t.is([await names(), await open()], [['Grab Bars 1', 'Grab Bars 2'], [false, false]], 'a count of two: its own numbers'); await t.press(item(1)); await t.wait(150); await t.press(card.getByRole('button', { name: '＋ Note' })); await t.wait(150); await t.dialog({ text: 'Blocking missing' }); await t.wait(150); t.is(await t.run(() => T.get('g').log.map((e) => e.k)), [1], 'on its 2nd point');
  await t.run(() => document.querySelector('#cm-close').click()); await t.wait(150);
  // Excel, and kept in the PDF
  const x = await t.download(() => t.run(() => PE.app.exportCompletionExcel())), all = Object.values(unzip(x.bytes)).join(' '); for (const w of ['Type A 2', 'Sash is cracked', 'Order a new sash', 'Lead paint tested']) t.ok(all.includes(w), `Excel has ${w}`);
  await t.run(() => T.again()); t.is([(await log('a1')).length, (await log('a2')).length], [1, 2], 'opened again: each window has its own');
});
