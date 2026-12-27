// Several spaces moved together: what's highlighted is dragged, or Move and a tap, on this sheet or another; undone in one step.
// kinds: pc ipad phone
const { test } = require('./lib');
test(async (t) => {
  const touch = t.kind !== 'pc', box = (id) => t.run((x) => { const a = T.get(x), b = PE.geo.bbox(a.points); return [Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h), a.page].join(); }, id);
  const all = async (...l) => (await Promise.all(l.map(box))).join(' '), ticked = () => t.run(() => document.querySelector('#sp-pick-n').textContent), bar = () => t.run(() => { const b = document.querySelector('#paste-bar'); return b.hidden ? '' : b.textContent.replace(/\s+/g, ' '); });
  const go = async (from, to) => (touch ? finger(from, to) : t.drag(0, from, to)), finger = async (from, to, hold) => {
    const c = await t.p.context().newCDPSession(t.p), [x, y] = await t.at(0, from), [X, Y] = await t.at(0, to), at = (type, a, b) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: a, y: b, id: 1 }] });
    await at('touchStart', x, y); for (let k = 1; k <= 8; k++) { await at('touchMove', x + ((X - x) * k) / 8, y + ((Y - y) * k) / 8); await t.wait(16); } await at('touchEnd'); await t.wait(400); await c.detach();
  };
  const hit = (page, q) => (touch ? t.tap(page, q) : t.click(page, q)), doIt = (what) => t.run((w) => [...document.querySelectorAll(`[data-sp-do="${w}"]`)].find((b) => b.offsetParent).click(), what).then(() => t.wait(300));
  const shut = () => t.run(() => { document.querySelector('#toast').hidden = true; });
  const fresh = async (names = ['a', 'b', 'c']) => {
    await t.run(() => {
      PE.app.state.annots = [];
      T.space('bl', 0, 'Building A', 0, [40, 60, 700, 480]); T.space('fl', 0, '1st Floor', 1, [50, 70, 680, 460]);
      T.space('a', 0, '1L', 3, [100, 140, 90, 80]); T.space('b', 0, '1R', 3, [200, 140, 90, 80]); T.space('c', 0, '1M', 3, [100, 240, 90, 80]); T.space('d', 0, 'Lobby', 3, [420, 300, 120, 80]);
      T.mark('m', 0, 'rect', [[120, 160], [140, 180]], { subject: 'Window' });
      PE.app.state.showSpaces = true; PE.app.changed(); PE.app.goToPage(0); PE.app.select(null);
    });
    await t.run(() => document.querySelector('[data-action="fit-page"]').click()); await t.wait(500);
    await t.run((l) => { PE.app.select('a'); document.querySelector('[data-action="space-more"]').click(); document.activeElement.blur(); return l; }, names); await t.wait(300);
    for (const n of names.filter((x) => x !== 'a')) await hit(0, { b: [245, 185], c: [145, 285], d: [480, 345] }[n]);
    await shut();
  };
  await t.run(() => T.open([{ no: 'A-101.00', title: 'FIRST FLOOR PLAN' }, { no: 'A-201.00', title: 'ELEVATION' }]));

  // dragged: all that's highlighted, and only that
  await fresh();
  t.is(await ticked(), '3 selected', 'three ticked');
  const undo0 = await t.run(() => PE.app.state.undo.length), still = await all('bl', 'fl', 'd', 'm');
  await go([245, 190], [285, 230]);
  t.is(await all('a', 'b', 'c'), '140,180,90,80,0 240,180,90,80,0 140,280,90,80,0', 'dragged by one of them: all three went');
  t.is(await all('bl', 'fl', 'd', 'm'), still, 'the others, and the markup inside, stayed');
  t.is(await ticked(), '3 selected', 'still selected');
  t.ok(/^Moved 3 spaces/.test(await t.toast()), 'said: ' + (await t.toast()));
  t.is(await t.run(() => PE.app.state.undo.length), undo0 + 1, 'one step');
  await t.run(() => PE.app.undo()); t.is(await all('a', 'b', 'c'), '100,140,90,80,0 200,140,90,80,0 100,240,90,80,0', 'Undo: all back'); t.is(await ticked(), '3 selected', 'and selected');
  await hit(0, [245, 185]); t.is(await ticked(), '2 selected', 'a tap still takes one out'); await hit(0, [245, 185]);
  if (touch) {
    const was = await all('a', 'b', 'c'), s0 = await t.run(() => { const v = document.querySelector('#viewer'); return [v.scrollLeft, v.scrollTop].join(); });
    await finger([360, 420], [330, 380]); t.is(await all('a', 'b', 'c'), was, 'a finger beside them: they stay'); t.ok((await t.run(() => { const v = document.querySelector('#viewer'); return [v.scrollLeft, v.scrollTop].join(); })) !== s0, 'the sheet moves');
  } else {
    await t.drag(0, [400, 280], [560, 400]); t.is(await ticked(), '4 selected', 'a box beside them still ticks');
  }

  // a locked one stays, and it says so
  await fresh(); await t.run(() => { T.get('b').locked = true; });
  await go([145, 190], [165, 210]); t.is(await all('a', 'b', 'c'), '120,160,90,80,0 200,140,90,80,0 120,260,90,80,0', 'the locked one stayed'); t.ok(/Moved 2 spaces/.test(await t.toast()), 'said: ' + (await t.toast()));

  // Move: a tap where they go
  await fresh(); await t.run(() => { PE.app.state.clipboard = [JSON.parse(JSON.stringify(T.get('m')))]; });
  await doIt('move'); t.ok(/^Move 3 spaces\. Drag them, or (tap|click) where they go/.test(await bar()), 'Move: ' + (await bar()).slice(0, 60)); if (process.env.SHOT) await t.p.screenshot({ path: process.env.SHOT + t.kind + '-move.png' });
  await hit(0, [560, 200]); t.is(await all('a', 'b', 'c'), '465,110,90,80,0 565,110,90,80,0 465,210,90,80,0', 'tapped: they went there, as they sit'); t.is(await bar(), '', 'the bar went'); t.is(await ticked(), '3 selected', 'still selected');
  t.is(await t.run(() => PE.app.state.clipboard.map((x) => x.id).join()), 'm', 'what was copied before is still there to paste');
  await doIt('move'); await go([510, 150], [480, 170]); t.is(await box('a'), '435,130,90,80,0', 'Move, then dragged: that too'); t.is(await bar(), '', 'and the bar went');
  await doIt('move'); await t.run(() => document.querySelector('#paste-bar .pb-x').click()); await t.wait(200); t.is(await box('a'), '435,130,90,80,0', '✕: nothing moves'); t.is(await ticked(), '3 selected', 'and they stay selected');

  // to another sheet: the same outlines there, with what's on them
  await fresh(); await t.run(() => { T.get('a').status = 'Completed'; T.get('a').comment = 'Painted'; });
  await doIt('move'); await t.run(() => { const s = document.querySelector('#pb-sheet'); s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await t.wait(600); await hit(1, [400, 300]);
  t.is(await all('a', 'b', 'c'), '305,210,90,80,1 405,210,90,80,1 305,310,90,80,1', 'on the other sheet'); t.is(await t.run(() => [T.get('a').status, T.get('a').comment, PE.app.state.annots.length].join()), 'Completed,Painted,7', 'as they were, and no copies');
  t.ok(/Moved 3 spaces to A-201/.test(await t.toast()), 'said: ' + (await t.toast())); t.is(await ticked(), '3 selected', 'still selected');
  await t.run(() => PE.app.undo()); t.is(await all('a', 'b', 'c'), '100,140,90,80,0 200,140,90,80,0 100,240,90,80,0', 'Undo: back on the first');
  await t.run(() => PE.app.goToPage(1)); await t.wait(400); await doIt('move'); await t.run(() => document.querySelector('#pb-same').click()); await t.wait(500); t.is(await all('a', 'b', 'c'), '100,140,90,80,1 200,140,90,80,1 100,240,90,80,1', 'Same place, on the other sheet');

  if (t.kind === 'pc') {
    await fresh(); await t.p.keyboard.press('ArrowRight'); await t.wait(250); await t.p.keyboard.press('Shift+ArrowDown'); await t.wait(250); t.is(await all('a', 'b', 'c'), '101,150,90,80,0 201,150,90,80,0 101,250,90,80,0', 'the arrow keys');
    await t.p.keyboard.press('Control+x'); await t.wait(250); t.ok(/^Move 3 spaces/.test(await bar()), 'Ctrl+X is Move'); await t.p.keyboard.press('Escape'); await t.wait(250); t.is(await bar(), '', 'Esc: not moved'); t.is(await ticked(), '3 selected', 'still selected'); await t.p.keyboard.press('Escape'); await t.wait(250); t.ok(await t.run(() => document.querySelector('#sp-pick').hidden), 'Esc again: done selecting');
    // the building fills the screen: inside it a box is still drawn; by its outline it moves
    await fresh(); await t.click(0, [60, 65]); const n = await ticked(); t.is(n, '4 selected', 'the building, by its outline'); await t.drag(0, [400, 280], [560, 400]); t.is(await ticked(), '5 selected', 'a box inside the building, highlighted'); t.is(await box('bl'), '40,60,700,480,0', 'it stayed');
  }
  if (process.env.SHOT) { await fresh(); await t.p.screenshot({ path: process.env.SHOT + t.kind + '-sel.png' }); }
});
