// kinds: pc ipad phone
// Split screen: two sheets or more at once; the one you're in has the tools, the others follow what's drawn; moving together; other drawings.
const { test } = require('./lib');
test(async (t) => {
  const many = t.kind !== 'phone', put = async (name, nos) => { const buffer = Buffer.from(await t.run(async (l) => [...(await T.pdf(l.map((no) => ({ no }))))], nos)); await t.p.locator('#file-input').setInputFiles({ name, mimeType: 'application/pdf', buffer }); await t.p.waitForFunction((n) => PE.app.state.fileName === n && PE.app.state.pages.length, name); await t.wait(600); };
  await put('Set.pdf', ['A-103.00', 'M-103.00', 'A-104.00']);
  const panes = () => t.run(() => PE.app.split.panes.map((p) => ({ on: p.on, page: p.page, pick: p.pick, scale: p.scale, x: p.x, y: p.y })));
  const mid = (k) => t.run((i) => { const r = PE.app.split.panes[i].el.querySelector('.pane-body').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; }, k);
  const shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  if (t.kind === 'phone') await t.run(() => { const x = document.querySelector('[data-action="close-panel"]'); if (x && x.offsetWidth) x.click(); });
  await t.act('split'); await t.wait(200); await shot('s1');
  t.is((await panes()).map((p) => !!p.pick), [false, true], 'Split: a place beside it, with the sheets to choose from');
  t.is(await t.run(() => document.querySelectorAll('.pane-list [data-page]').length), 3, 'every sheet is in the list');
  await t.press(t.p.locator('.pane-list [data-page="1"]')); await t.wait(500); await shot('s2');
  let l = await panes(); t.is(l.map((p) => [p.page, p.on]), [[0, false], [1, true]], 'the sheet picked is beside the first, and has the tools');
  t.ok(await t.run(() => { const v = document.querySelector('#viewer').getBoundingClientRect(), w = document.querySelector('.viewer-wrap').getBoundingClientRect(); return v.width * v.height < w.width * w.height * 0.56 && v.width * v.height > w.width * w.height * 0.4; }), 'half the room each');
  // what's drawn on a sheet shows in the pane beside
  await t.run(() => { T.mark('m0', 0, 'rect', [[100, 280], [160, 330]], { subject: 'Window' }); PE.app.changed(); }); await t.wait(250);
  t.ok(await t.run(() => !!PE.app.split.panes[0].el.querySelector('.pane-sheet [data-id="m0"]')), 'a markup put on the first sheet shows there at once');
  t.ok(await t.run(() => { const c = PE.app.split.panes[0].el.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i] < 200) n++; return n > 20; }), 'and the drawing itself is drawn there');
  // a tap goes there, at the spot and zoom it was at
  const was = (await panes())[0], c = await mid(0); if (t.kind === 'pc') await t.p.mouse.click(c[0], c[1]); else await t.p.touchscreen.tap(c[0], c[1]); await t.wait(400);
  l = await panes(); t.is(l.map((p) => [p.page, p.on]), [[0, true], [1, false]], 'a tap on the other goes there'); t.ok(Math.abs(l[0].scale - was.scale) < 0.01 && Math.abs(l[0].x - was.x) < 3 && Math.abs(l[0].y - was.y) < 3, `as it was: ${JSON.stringify([was, l[0]])}`);
  await t.run(() => PE.app.setTool('rect')); await t.drag(0, [300, 280], [360, 330]); await t.wait(200); t.is(await t.run(() => PE.app.state.annots.filter((a) => a.type === 'rect').map((a) => a.page).sort()), [0, 0], 'a tool works in it');
  if (t.kind === 'pc') { // pressed in the other pane: it's drawn there, in one go
    const d = await mid(1); await t.run(() => PE.app.setTool('rect')); await t.p.mouse.move(d[0] - 40, d[1] - 40); await t.p.mouse.down(); await t.p.mouse.move(d[0], d[1], { steps: 5 }); await t.p.mouse.move(d[0] + 30, d[1] + 20, { steps: 5 }); await t.p.mouse.up(); await t.wait(300);
    t.is([await t.run(() => PE.app.state.annots.filter((a) => a.type === 'rect').map((a) => a.page).sort()), (await panes()).map((p) => p.on)], [[0, 0, 1], [false, true]], 'with the mouse, a line starts where you press, in either pane'); await t.run(() => PE.app.split.go(0)); await t.wait(200);
  }
  await t.run(() => PE.app.setTool('select'));
  // together
  await t.press(t.p.locator('.pane.on [data-pane="link"]')); await t.wait(200); await t.run(() => PE.app.setZoom(2)); await t.wait(300); l = await panes(); t.ok(Math.abs(l[0].scale - l[1].scale) < 0.02 && Math.abs(l[0].x - l[1].x) < 2 && Math.abs(l[0].y - l[1].y) < 2, `moved together: ${JSON.stringify(l)}`);
  await shot('s3'); await t.press(t.p.locator('.pane.on [data-pane="link"]'));
  // turning a page, its name
  await t.run(() => PE.app.goToPage(2)); await t.wait(250); t.is(await t.run(() => document.querySelector('.pane.on .pane-name b').textContent), 'Page 3', 'its name follows the page');
  t.is((await panes()).map((p) => p.page), [2, 1], 'the other stays where it is');
  // another drawing beside it
  if (many) {
    await put('Other.pdf', ['S-1.00', 'S-2.00']); l = await panes(); t.is([l.length, l[0].on], [2, true], 'another drawing opened goes in the pane you are in');
    await shot('s4'); t.ok(await t.run(() => !!PE.app.split.panes[1].el.querySelector('.pane-sheet:not([hidden]) canvas') && /Set/.test(PE.app.split.panes[1].el.querySelector('.pane-name').textContent)), 'the first drawing stays beside it, with its name');
    const d = await mid(1); if (t.kind === 'pc') await t.p.mouse.click(d[0], d[1]); else await t.p.touchscreen.tap(d[0], d[1]); await t.wait(1200); t.is([await t.run(() => PE.app.state.fileName), (await panes()).map((p) => [p.page, p.on])], ['Set.pdf', [[0, false], [1, true]]], 'a tap goes to that drawing, at its sheet');
    // three, four, no more
    for (let k = 3; k <= 4; k++) { await t.press(t.p.locator('.pane.on [data-pane="add"]')); await t.wait(150); await t.press(t.p.locator(`.pane-list [data-page="${k - 3}"]`).first()); await t.wait(400); }
    await shot('s5'); t.is([(await panes()).length, await t.run(() => document.querySelectorAll('.pane.on [data-pane="add"]').length)], [4, 0], 'up to four');
    await t.press(t.p.locator('.pane.on [data-pane="close"]')); await t.wait(400); t.is((await panes()).length, 3, 'one closed');
  }
  await t.act('split'); await t.wait(300); t.is(await t.run(() => [PE.app.split.n, document.querySelectorAll('.pane').length, document.querySelector('#viewer').style.cssText]), [1, 0, ''], 'Split again: one sheet, over the whole window');
  // from the Pages list: dragged onto the drawing (PC), held (iPad)
  if (many) {
    await t.run(() => { document.querySelector('.main'); PE.app.activateTab('pages'); }); await t.wait(400); const r = await t.p.locator('#thumbs .thumb').nth(2).boundingBox(), v = await t.p.locator('#viewer').boundingBox();
    if (t.kind === 'pc') { await t.p.mouse.move(r.x + 40, r.y + 40); await t.p.mouse.down(); await t.p.mouse.move(r.x + 200, r.y + 40, { steps: 4 }); await t.p.mouse.move(v.x + v.width * 0.7, v.y + 200, { steps: 6 }); await shot('s6'); await t.p.mouse.up(); }
    else { await t.run(([x, y]) => { const el = document.elementFromPoint(x, y); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 7, clientX: x, clientY: y })); }, [r.x + 40, r.y + 40]); await t.wait(700); await shot('s6'); await t.run(() => document.querySelector('#thumbs').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch' }))); await t.press(t.p.getByRole('button', { name: 'Open beside', exact: true })); }
    await t.wait(600); t.is((await panes()).map((p) => [p.page, p.on]).pop(), [2, true], t.kind === 'pc' ? 'a sheet dragged from the Pages list is beside it' : 'a sheet held in the Pages list: Open beside'); await t.act('split'); await t.wait(200);
  }
  await t.run(() => T.again('Split.pdf')); t.ok(await t.run(() => !!T.get('m0')), 'saved as ever');
});
