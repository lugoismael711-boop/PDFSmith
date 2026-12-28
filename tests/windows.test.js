// kinds: pc
// A sheet in a window of its own: marked up in either, both have it; undo takes back only what was done there; saved from the main one.
const { test } = require('./lib');
test(async (t) => {
  const put = async (name, nos) => { const buffer = Buffer.from(await t.run(async (l) => [...(await T.pdf(l.map((no) => ({ no }))))], nos)); await t.p.locator('#file-input').setInputFiles({ name, mimeType: 'application/pdf', buffer }); await t.p.waitForFunction((n) => PE.app.state.fileName === n && PE.app.state.pages.length, name); await t.wait(500); };
  const errors = [], shot = (p, n) => process.env.SHOT && p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  const taken = async (f) => { const [w] = await Promise.all([t.p.context().waitForEvent('page'), f()]); w.on('pageerror', (e) => errors.push(e.stack.split('\n').slice(0, 4).join(' <- '))); await w.waitForFunction(() => window.PE && PE.app && PE.app.state.pages.length && PE.app.state.pages[PE.app.state.current].el, null, { timeout: 15000 }); await w.waitForTimeout(500); return w; };
  const ids = (p) => p.evaluate(() => PE.app.state.annots.map((a) => a.id).sort()), get = (p, id, f) => p.evaluate(([id, f]) => { const a = PE.app.state.annots.find((x) => x.id === id); return a ? (f ? a[f] : a) : null; }, [id, f]);
  const both = (p, f, a) => p.waitForFunction(f, a, { timeout: 5000 }).then(() => true, () => false);
  await put('Set.pdf', ['A-103.00', 'M-103.00', 'A-104.00']);
  const photo = await t.run(async () => { const S = PE.app.state; T.mark('m0', 0, 'rect', [[100, 280], [160, 330]], { subject: 'Window' }); T.mark('m1', 1, 'rect', [[100, 280], [160, 330]], { subject: 'Door' }); T.space('b0', 1, 'Building A', 0, [60, 60, 640, 420]); PE.app.changed(); return S.annots.length; });
  await t.run(() => PE.app.goToPage(1)); await t.wait(200);
  const w = await taken(() => t.act('new-window')); await shot(w, 'w1');
  t.is(await w.evaluate(() => [PE.app.state.fileName, PE.app.state.current, PE.app.state.annots.length]), ['Set.pdf', 1, 3], 'the sheet is in a window of its own, with its markups');
  t.is(await w.evaluate(() => ['#doc-x', '#drop-hint', '[data-menu="file"]', '#put-back', '[data-tool="select"]'].map((q) => !!document.querySelector(q) && document.querySelector(q).getClientRects().length > 0)), [false, false, false, true, true], 'the drawing and the tools; nothing about files');
  // drawn there: here too, and the other way
  const at = await w.evaluate(() => { const r = PE.app.state.pages[1].el.getBoundingClientRect(), s = PE.app.state.scale; PE.app.setTool('rect'); return [r.left + 300 * s, r.top + 200 * s, s]; });
  await w.mouse.move(at[0], at[1]); await w.mouse.down(); await w.mouse.move(at[0] + 60, at[1] + 40, { steps: 5 }); await w.mouse.up();
  t.ok(await both(t.p, () => PE.app.state.annots.length === 4), 'drawn in the window: on the main one a moment later'); const drawn = (await t.run(() => PE.app.state.annots.map((a) => a.id))).find((x) => !['m0', 'm1', 'b0'].includes(x));
  t.ok(await t.run((id) => !!document.querySelector(`#pages [data-id="${id}"]`), drawn), 'and you see it there'); t.ok(await t.run(() => PE.app.state.dirty), 'the main one has it to save');
  await t.run(() => { PE.app.pushUndo && PE.app.pushUndo(); T.get('m1').comment = 'Check the frame'; T.mark('m2', 1, 'rect', [[400, 100], [450, 150]], { subject: 'Window' }); PE.app.changed(); });
  t.ok(await both(w, () => PE.app.state.annots.length === 5 && PE.app.state.annots.find((a) => a.id === 'm1').comment === 'Check the frame'), 'marked up on the main one: in the window');
  // undo in the window: its own rectangle, not what was done on the main one since
  await w.keyboard.press('Control+z'); await w.waitForTimeout(400); t.is(await ids(w), ['b0', 'm0', 'm1', 'm2'], 'undo there takes back what was drawn there'); t.is(await get(w, 'm1', 'comment'), 'Check the frame', 'and leaves what was done on the main one');
  t.ok(await both(t.p, () => PE.app.state.annots.length === 4), 'undone on the main one too'); await w.keyboard.press('Control+y'); t.ok(await both(t.p, () => PE.app.state.annots.length === 5), 'and put back');
  // the same markup changed on both at once: both changes
  await Promise.all([w.evaluate(() => { PE.app.state.annots.find((a) => a.id === 'm1').status = 'Open'; PE.app.changed(); }), t.run(() => { T.get('m1').label = 'D1'; PE.app.changed(); })]); await t.wait(1200);
  t.is([await t.run(() => [T.get('m1').status, T.get('m1').label]), await w.evaluate(() => { const a = PE.app.state.annots.find((x) => x.id === 'm1'); return [a.status, a.label]; })], [['Open', 'D1'], ['Open', 'D1']], 'the same one changed in both at once: both changes, in both');
  // deleted there; the last schedule, too
  await t.run(() => { PE.app.state.schedules = [PE.app.normSchedule ? PE.app.normSchedule({ id: 's1', name: 'DOORS', kind: 'door', cols: ['MARK', 'TYPE'], rows: [['1', 'A']] }) : { id: 's1', name: 'DOORS', kind: 'door', cols: ['MARK', 'TYPE'], rows: [['1', 'A']] }]; PE.app.changed(); });
  t.ok(await both(w, () => (PE.app.state.schedules || []).length === 1), 'a schedule made on the main one is in the window'); await w.evaluate(() => { PE.app.state.schedules = []; PE.app.state.annots = PE.app.state.annots.filter((a) => a.id !== 'm2'); PE.app.changed(); });
  t.ok(await both(t.p, () => !PE.app.state.schedules.length && !PE.app.state.annots.some((a) => a.id === 'm2')), 'taken out in the window: gone from the main one');
  // a photo taken in either is in both
  const png = await t.run(async () => [...(await T.png('#cc3300'))]);
  await t.run(async (b) => { const A = PE.app; await A.mediaStore.put({ id: 'ph1', blob: new Blob([new Uint8Array(b)], { type: 'image/png' }), name: 'p.png', type: 'image/png', size: b.length }); A.mediaStore.mem.get('ph1').local = false; T.get('m1').photos = [{ id: 'ph1', desc: 'Frame' }]; A.changed(); }, png).catch((e) => t.ok(false, `photo: ${e.message}`));
  t.ok(await both(w, () => (PE.app.state.annots.find((a) => a.id === 'm1').photos || []).length === 1), 'its photo is on it in the window'); t.ok(await w.evaluate(async () => { const r = await PE.app.mediaStore.load('ph1'); return !!(r && r.blob && r.blob.size); }), 'and can be looked at there');
  // the main one on another drawing meanwhile: still kept
  await put('Other.pdf', ['S-1.00']); await w.evaluate(() => { PE.app.state.annots.find((a) => a.id === 'm0').comment = 'From the other screen'; PE.app.changed(); }); await t.wait(900);
  t.is(await t.run(() => [PE.app.state.fileName, PE.app.state.annots.length]), ['Other.pdf', 0], 'the drawing on the main one is left alone'); await t.run(() => PE.app.tabs.show(0)); await t.p.waitForFunction(() => PE.app.state.fileName === 'Set.pdf'); await t.wait(400); t.is(await t.run(() => T.get('m0').comment), 'From the other screen', 'what was marked up meanwhile is there when you go back to it');
  // a sheet turned on the main one: the window has it so
  await t.run(() => PE.app.goToPage(1)); const wide = await t.run(() => PE.app.state.pages[1].vp.width);
  await t.act('rotate-cw'); t.ok(await both(w, (v) => PE.app.state.pages[1].vp.width !== v, wide), 'a sheet turned on the main one is turned in the window'); await t.wait(500);
  // Save there saves the main one's; put back
  const dl = t.p.waitForEvent('download', { timeout: 8000 }).catch(() => null); await t.run(() => { window.showSaveFilePicker = undefined; }); await w.keyboard.press('Control+s'); t.ok(await dl || await t.run(() => !PE.app.state.dirty || document.querySelector('#dlg').open), 'Save in the window: the main one saves the file');
  await t.run(() => { const d = document.querySelector('#dlg'); if (d.open) d.close(); });
  await w.evaluate(() => PE.app.goToPage(2)); await w.waitForTimeout(200); await Promise.all([w.waitForEvent('close'), w.locator('#put-back').click()]); await t.wait(300);
  t.is(await t.run(() => [PE.app.state.current, PE.app.wins.count()]), [2, 0], 'Put it back: the window closes, and the main one is at that sheet');
  // pulled out: the tab dragged past the edge of the window
  const tab = await t.p.locator('#tab-on').boundingBox(), pulled = await taken(async () => { await t.p.mouse.move(tab.x + 30, tab.y + 12); await t.p.mouse.down(); await t.p.mouse.move(tab.x + 120, tab.y + 60, { steps: 4 }); await t.p.mouse.move(400, -40, { steps: 5 }); await shot(t.p, 'w2'); await t.p.mouse.up(); });
  t.is(await pulled.evaluate(() => PE.app.state.current), 2, 'the tab pulled out of the window: its sheet in a window of its own'); await Promise.all([pulled.waitForEvent('close'), pulled.locator('#put-back').click()]);
  // the main one not answering: kept on this device; answering again: together again
  // the drawing closed on the main one: its window goes too, and nothing's lost
  const v = await taken(() => t.act('new-window')); await v.evaluate(() => { PE.app.state.annots.find((a) => a.id === 'm0').label = 'W9'; PE.app.changed(); }); t.p.on('dialog', (d) => d.accept().catch(() => {}));
  const gone = v.waitForEvent('close', { timeout: 6000 }).then(() => true, () => false); await t.wait(700); await t.run(() => PE.app.tabs.close(0)); t.ok(await gone, 'the drawing closed: its window closes');
  t.ok(!errors.length, `no errors in the windows${errors.length ? `: ${[...new Set(errors)].join(' | ')}` : ''}`);
});
