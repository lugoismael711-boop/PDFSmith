// kinds: pc ipad phone
// The left panel and the Markups list, made wider and taller by their edge; kept; the usual size with a double tap.
const { test } = require('./lib');
test(async (t) => {
  const touch = t.kind !== 'pc', cdp = touch && (await t.c.newCDPSession(t.p)), shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  await t.run(() => T.open(Array.from({ length: 9 }, (_, i) => ({ no: 'A-' + (i + 1) })))); await t.run(() => PE.app.activateTab('pages')); await t.wait(300);
  const size = () => t.run(() => [document.querySelector('#dock').offsetWidth, document.querySelector('#markups').offsetHeight]);
  const grip = (k) => t.run((k) => { const r = document.querySelector(`.pane-grip.${k}`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, k);
  const drag = async (k, dx, dy) => {
    const [x, y] = await grip(k), send = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q[0], y: q[1] }] : [] });
    if (!touch) { await t.p.mouse.move(x, y); await t.p.mouse.down(); await t.p.mouse.move(x + dx, y + dy, { steps: 6 }); await t.p.mouse.up(); }
    else { await send('touchStart', [x, y]); for (let i = 1; i <= 6; i++) { await send('touchMove', [x + (dx * i) / 6, y + (dy * i) / 6]); await t.wait(16); } await send('touchEnd'); }
    await t.wait(300);
  };
  const was = await size(), cols = () => t.run(() => new Set([...document.querySelectorAll('.thumb')].map((e) => Math.round(e.getBoundingClientRect().left))).size), far = t.kind === 'phone' ? 40 : 220;
  t.is(await cols(), 1, 'the usual width: one column of sheets');
  await drag('x', far, 0); await shot('w1');
  const wide = await size(); t.near(wide[0], was[0] + far, 4, 'dragged wider');
  if (t.kind !== 'phone') t.ok((await cols()) >= 2, `... sheets side by side (${await cols()})`);
  t.ok(await t.run(() => { const v = document.querySelector('#viewer').getBoundingClientRect(); return v.width > 200 || innerWidth < 500; }), '... with room left for the drawing');
  await drag('x', 3000, 0); t.ok(await t.run(() => document.querySelector('#dock').getBoundingClientRect().right < innerWidth - 20), 'not past the window');
  await drag('x', -3000, 0); t.ok((await size())[0] >= 200, 'nor too narrow'); await drag('x', wide[0] - (await size())[0], 0);
  await t.p.reload(); await t.p.waitForFunction(() => window.PE && PE.app); await t.wait(500);
  await t.run(() => T.open([{ no: 'A-1' }])); await t.run(() => PE.app.activateTab('spaces')); await t.wait(300);
  t.near((await size())[0], wide[0], 4, 'kept, and the same for every panel');
  const [x, y] = await grip('x'); for (let i = 0; i < 2; i++) { if (touch) await t.p.touchscreen.tap(x, y); else await t.p.mouse.click(x, y); await t.wait(80); }
  await t.wait(200); t.is((await size())[0], was[0], 'tapped twice: the usual width');
  if (await t.run(() => !document.querySelector('#markups').offsetHeight)) { await t.act('toggle-markups').catch(() => {}); await t.wait(300); }
  const h = (await size())[1]; t.ok(h > 100, 'the Markups list is open'); await drag('y', 0, -120); await shot('w2'); t.near((await size())[1], h + 120, 4, 'dragged taller');
  await t.run(() => document.querySelector('.pane-grip.y').focus()); await t.p.keyboard.press('ArrowDown'); await t.wait(100); t.near((await size())[1], h + 100, 4, 'or with the arrow keys');
});
