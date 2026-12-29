// kinds: pc
// Sheets by keyboard and mouse: Ctrl and Shift with a click, Ctrl+C and V, Delete, Escape; the Sheets list; a schedule that comes along; a set merged by order.
const { test } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  t.p.on('dialog', (d) => d.accept().catch(() => {}));
  await t.run(() => T.open(['A-101', 'A-102', 'A-103', 'M-101', 'M-102'].map((no) => ({ no, title: 'PLAN' })), 'Set.pdf')); await t.run(() => PE.app.activateTab('pages')); await t.wait(400);
  const th = (i) => t.p.locator(`.thumb[data-page="${i}"]`), picked = () => t.run(() => [...document.querySelectorAll('.thumb.ticked')].map((e) => +e.dataset.page)), n = (k) => t.p.waitForFunction((k) => PE.app.state.pages.length === k, k);
  await th(1).click({ modifiers: ['Control'] }); await th(3).click({ modifiers: ['Shift'] }); t.is(await picked(), [1, 2, 3], 'Ctrl+click, then Shift+click: from one to the other');
  await th(2).click({ modifiers: ['Control'] }); t.is(await picked(), [1, 3], 'Ctrl+click again: not that one');
  await th(4).click(); await t.wait(200); t.is([await picked(), await t.run(() => PE.app.state.current)], [[], 4], 'a plain click: goes there, none picked');
  await th(0).click({ modifiers: ['Control'] }); await t.p.keyboard.press('Escape'); t.is(await picked(), [], 'Escape: none');
  await th(0).click({ modifiers: ['Control'] }); await t.p.keyboard.press('Control+a'); t.is((await picked()).length, 5, 'Ctrl+A: all'); await t.p.keyboard.press('Delete'); await t.wait(300); t.is(await t.run(() => PE.app.state.pages.length), 5, 'every sheet can\'t be deleted');
  await t.p.keyboard.press('Escape'); await th(0).click({ modifiers: ['Control'] }); await t.p.keyboard.press('Control+c'); await t.p.waitForFunction(() => /copied/.test(document.querySelector('#toast').textContent)); await t.wait(200);
  await th(4).click(); await t.wait(200); await t.p.keyboard.press('Control+v'); await n(6); await t.wait(400); t.is(await t.run(() => PE.app.state.pageLabels[5]), 'A-101 PLAN', 'Ctrl+C, Ctrl+V: after the sheet on screen');
  // a markup copied after that: Ctrl+V pastes the markup
  await t.run(() => { T.mark('r', 5, 'rect', [[100, 100], [150, 150]]); PE.app.changed(); PE.app.select('r'); }); await t.p.keyboard.press('Control+c'); await t.p.keyboard.press('Control+v'); await t.wait(300); t.is(await t.run(() => [PE.app.state.pages.length, PE.app.state.annots.length]), [6, 2], 'a markup copied since: that one is pasted');
  await t.run(() => PE.app.select(null)); await th(5).click({ modifiers: ['Control'] }); await t.p.keyboard.press('Delete'); await n(5); await t.wait(300); t.is(await t.run(() => PE.app.state.annots.length), 0, 'Delete: the picked sheet, with its markups');
  await t.p.keyboard.press('Control+z'); await n(6); await t.wait(300); t.is(await t.run(() => PE.app.state.annots.length), 2, 'Ctrl+Z brings both back'); await t.p.keyboard.press('Control+y'); await n(5); await t.wait(400);
  // the Sheets list
  await t.run(() => PE.app.activateTab('sheets')); await t.wait(300); await t.p.locator('.sh-head [data-action="pick-sheets"]').click(); await t.wait(200);
  await t.p.locator('.sh-group .sp-tick').last().click(); await t.wait(150); t.is(await t.run(() => [...document.querySelectorAll('.sh-row.ticked')].map((e) => +e.dataset.shPage)), [3, 4], 'the Sheets list: a heading\'s circle takes its whole discipline');
  if (process.env.SHOT) await t.p.screenshot({ path: `${process.env.SHOT}/k1.png` });
  t.is(await t.run(() => { const r = [...document.querySelectorAll('[data-body="sheets"] .pg-pick button')].map((b) => b.textContent); return r.length; }), 4, '... the same four buttons there');
  await t.p.locator('.thumb, .sh-row').first().waitFor({ state: 'attached' }); await t.p.locator('.sh-row[data-sh-page="3"]').click({ button: 'right' }); await t.wait(200);
  t.is(await t.run(() => [...document.querySelectorAll('.sheet-menu button')].map((b) => b.textContent)), ['Open beside', 'Open in a new window', 'Copy 2 sheets', 'Paste after', 'Export 2 sheets…', 'Delete'], 'right-clicked: what can be done with them'); await t.p.keyboard.press('Escape');

  // a schedule goes with the sheet it's on; spaces fall in with the levels here
  await third(t); await t.wait(300);
  await t.run(() => { PE.app.state.schedules = [{ id: 'sw', name: 'Window Schedule', kind: 'window', scope: 'all', cols: ['MARK', 'SIZE'], rows: [['A', '3x5'], ['B', '4x5']], parts: [{ page: 0, box: [100, 100, 200, 100] }], pages: [], created: new Date().toISOString() }]; PE.app.changed(); });
  const before = await t.run(() => ({ s: PE.app.schedules.list().length, sp: PE.app.state.annots.filter((a) => a.type === 'space' && a.page === 0).map((a) => PE.app.spacePath(a).map((x) => x.name).join('>')).sort() }));
  await t.run(() => PE.app.sheets.copy([0])); await t.run(() => T.open([{ no: 'X-1' }], 'Fresh.pdf')); await t.wait(400);
  await t.run(() => { T.space('q', 0, 'Building A', 0, [20, 20, 700, 500]); PE.app.state.spaceTiers = ['Building', 'Apartment', 'Room']; T.space('q2', 0, '3L', 1, [40, 40, 200, 200]); PE.app.changed(); });
  await t.run(() => PE.app.sheets.paste(1)); await n(2); await t.wait(600);
  const after = await t.run(() => ({ s: (PE.app.schedules.list() || []).map((x) => [x.name, x.rows.length, x.parts[0].page]), tiers: PE.app.state.spaceTiers, sp: PE.app.state.annots.filter((a) => a.type === 'space' && a.page === 1).map((a) => PE.app.spacePath(a).map((x) => x.name).join('>')).sort(), own: PE.app.state.annots.filter((a) => a.id === 'q2').map((a) => PE.app.spacePath(a).map((x) => x.name).join('>')) }));
  t.is(after.s, [['Window Schedule', 2, 1]], 'the schedule came with its sheet'); t.is(after.sp, before.sp, 'its spaces, each inside the same ones'); t.is(after.own, ['Building A>3L'], 'the spaces here as they were'); t.is(after.tiers, ['Building', 'Floor', 'Address', 'Apartment', 'Room'], 'the levels they need, in order');
});
