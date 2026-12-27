// kinds: pc ipad
// A space's shape: four corners resized as a box, its sides going onto the walls; points tapped and deleted, drawn or being drawn.
const { test } = require('./lib');
test(async (t) => {
  const { is, ok, near, run } = t, touch = t.kind === 'ipad', tap = (q) => (touch ? t.tap(0, q) : t.click(0, q));
  // a room 100–300 by 100–250, its right wall in two pieces (a door); a stair's scraps of lines about its corner
  const up = (l) => l.map(([a, b, c, d]) => [a, 612 - b, c, 612 - d]);
  await run((lines) => T.open([{ no: 'A-101.00', title: 'PLAN', lines }]), up([[100, 100, 300, 100], [100, 250, 300, 250], [100, 100, 100, 250], [300, 100, 300, 150], [300, 180, 300, 250], [292, 243, 295, 246], [450, 100, 640, 100], [450, 400, 640, 400]]));
  await t.p.locator('.zoom-select').first().selectOption('fit-page'); await t.wait(300);
  const pts = (id) => run((id) => T.get(id).points.map((q) => q.map((v) => Math.round(v * 10) / 10)), id), pick = async (id) => { await run((id) => { PE.app.setTool('select'); PE.app.select(null); PE.app.select(id); document.querySelector('#toast').hidden = true; }, id); await t.wait(250); };
  const bar = () => run(() => [...document.querySelectorAll('.pt-bar:not([hidden]) button:not([hidden])')].map((b) => b.textContent)), press = async (w) => { await t.press(t.p.locator('.pt-bar button:visible', { hasText: w })); await t.wait(200); };
  const finger = async (from, to) => { // a finger's drag
    const c = await t.c.newCDPSession(t.p), a = await t.at(0, from), b = await t.at(0, to), say = (type, q) => c.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q[0], y: q[1], id: 1 }] : [] });
    await say('touchStart', a); for (let n = 1; n <= 8; n++) { await say('touchMove', [a[0] + ((b[0] - a[0]) * n) / 8, a[1] + ((b[1] - a[1]) * n) / 8]); await t.wait(16); } await say('touchEnd'); await t.wait(200);
  };

  // resized: across from it stays, the two beside follow
  await run(() => { T.space('s', 0, '34 Oak', 0, [340, 300, 60, 50]); PE.app.changed(); }); await pick('s');
  await t.drag(0, [400, 350], [430, 390]); is(await pts('s'), [[340, 300], [430, 300], [430, 390], [340, 390]], 'a corner dragged: the whole space is resized, and stays a rectangle');
  await t.drag(0, [430, 390], [410, 390]); is(await pts('s'), [[340, 300], [410, 300], [410, 390], [340, 390]], 'dragged sideways only: only its width');
  await t.drag(0, [340, 300], [355, 280]); is(await pts('s'), [[355, 280], [410, 280], [410, 390], [355, 390]], 'by the corner across from it: that way too');
  await run(() => PE.app.undo()); is((await pts('s'))[0], [340, 300], '... one Undo each'); await pick('s');
  await t.drag(0, [410, 390], [300, 250]); const small = await pts('s'); ok(small[2][0] > small[0][0] && small[2][1] > small[0][1], 'dragged past the other side: it isn\'t turned inside out'); await run(() => PE.app.undo());
  // turned, as a building may be; tapped by hand, a little off; not a rectangle at all
  await run(() => { const c = Math.cos(0.5), s = Math.sin(0.5), at = (u, v) => [500 + u * c - v * s, 200 + u * s + v * c]; window.at = at; T.mark('t', 0, 'space', [at(0, 0), at(60, 0), at(60, 40), at(0, 40)], { space: { name: 'T', tier: 0 } }); T.mark('h', 0, 'space', [[500, 450], [561, 452], [559, 500], [499, 499]], { space: { name: 'H', tier: 0 } }); T.mark('z', 0, 'space', [[600, 300], [640, 300], [670, 360], [600, 360]], { space: { name: 'Z', tier: 0 } }); PE.app.changed(); });
  await pick('t'); await t.drag(0, await run(() => at(60, 40)), await run(() => at(80, 70))); const T0 = await pts('t'), T1 = await run(() => [at(0, 0), at(80, 0), at(80, 70), at(0, 70)]); ok(T0.every((q, n) => Math.hypot(q[0] - T1[n][0], q[1] - T1[n][1]) < 0.2), 'one that lies at an angle: resized along its own sides');
  await pick('h'); await t.drag(0, [559, 500], [580, 530]); const H = await pts('h'); is([H[0], H[1][1] === H[0][1], H[3][0] === H[0][0], H[1][0] === H[2][0], H[3][1] === H[2][1]], [[500, 450], true, true, true, true], 'tapped by hand, a little off: squared');
  await pick('z'); await t.drag(0, [600, 360], [600, 380]); is(await pts('z'), [[600, 300], [640, 300], [670, 380], [600, 380]], 'not a rectangle: resized, and it keeps its shape');

  // onto the walls: each side by itself, the corner needn't be hit
  await run(() => { T.space('r', 0, 'Kitchen', 0, [100, 100, 150, 100]); PE.app.changed(); }); await pick('r'); await t.wait(400);
  await t.drag(0, [250, 200], [306, 245]); is((await pts('r'))[2], [300, 250], 'let go near the room\'s corner: both sides are on its walls (a wall with a door in it, and not the scraps nearer)'); is(await pts('r'), [[100, 100], [300, 100], [300, 250], [100, 250]], '... it\'s the room');
  await t.drag(0, [300, 250], [295, 205]); is(await pts('r'), [[100, 100], [300, 100], [300, 205], [100, 205]], 'one side on a wall, the other wherever it\'s put'); 
  await run(() => { T.space('n', 0, 'Bath', 0, [320, 480, 40, 40]); T.space('m', 0, 'Hall', 0, [150, 400, 100, 60]); PE.app.state.showSpaces = true; PE.app.changed(); }); await pick('n'); await t.drag(0, [320, 480], [256, 455]); is((await pts('n'))[0], [250, 460], 'onto the sides of the space beside it');
  await run(() => { PE.app.undo(); }); await pick('n'); await t.p.keyboard.down('Alt'); await t.drag(0, [320, 480], [256, 455]); await t.p.keyboard.up('Alt'); is((await pts('n'))[0], [256, 455], 'Alt held: it goes just where it\'s put');

  // a point tapped: what can be done with it, beside it
  await pick('s'); is(await bar(), [], 'nothing beside the points till one is tapped'); await tap([410, 390]); is([await bar(), await pts('s')], [['Move only this corner', 'Delete point'], [[340, 300], [410, 300], [410, 390], [340, 390]]], 'a corner tapped: Move only this corner and Delete point, and nothing has moved');
  await t.wait(350); ok(await run(() => { const b = document.querySelector('.sel-bar:not(.pt-bar)'); return b.hidden; }), '... the only buttons there');
  await press('Move only'); await t.drag(0, [410, 390], [440, 420]); is(await pts('s'), [[340, 300], [410, 300], [440, 420], [340, 390]], 'only that corner moved');
  await press('Delete point'); is(await pts('s'), [[340, 300], [410, 300], [340, 390]], 'deleted'); is(await bar(), [], '... and the buttons go'); await run(() => PE.app.undo()); is((await pts('s')).length, 4, '... Undo puts it back');
  await pick('s'); await tap([340, 300]); await t.wait(450); await tap([340, 300]); is(await bar(), [], 'tapped again: put away');
  await run(() => { T.mark('l', 0, 'polyline', [[60, 520], [120, 560], [180, 520], [240, 560]], { subject: 'Polyline' }); PE.app.changed(); }); await pick('l'); await tap([120, 560]); is(await bar(), ['Delete point'], 'a polyline\'s point: Delete point'); await press('Delete point'); is(await pts('l'), [[60, 520], [180, 520], [240, 560]], '... and it\'s out of the line');
  await t.wait(500); await tap([180, 520]); if (touch) await t.tap(0, [180, 520]); else await t.click(0, [180, 520]); is((await pts('l')).length, 2, 'tapped twice: deleted at once'); await tap([60, 520]); await press('Delete point'); is((await pts('l')).length, 2, 'a line keeps two points');
  if (touch) { await run(() => { T.space('f', 0, 'F', 0, [560, 540, 50, 40]); PE.app.changed(); }); await pick('f'); await finger([615, 585], [635, 600]); near((await pts('f'))[2][0], 630, 1, 'a finger beside a corner drags it as far as the finger goes, and no jump'); }

  // while it's being drawn
  await run(() => { PE.app.select(null); PE.app.state.annots = []; PE.app.changed(); PE.app.setTool('polyline'); }); for (const q of [[60, 300], [120, 340], [180, 300], [240, 340]]) { await tap(q); await t.wait(420); }
  const line = () => run(() => PE.app.state.draft && PE.app.state.draft.points.slice(0, -1).map((q) => q.map(Math.round))); is((await line()).length, 4, 'a polyline being drawn: four points'); await tap([120, 340]); is(await bar(), ['Delete point'], 'a point of it tapped: Delete point'); await press('Delete point'); is(await line(), [[60, 300], [180, 300], [240, 340]], '... out of it, and the rest is still being drawn');
  await tap([300, 300]); is((await line()).length, 4, 'and on it goes'); await t.wait(420); await tap([300, 300]); await press('Delete point'); is(await line(), [[60, 300], [180, 300], [240, 340]], 'the last one, the same way'); await t.p.keyboard.press('Escape');
  // drawn by its corners: square ones are easy
  await run(() => { PE.app.setTool('space'); }); for (const q of [[460, 440], [540, 444], [544, 490], [463, 493]]) { await tap(q); await t.wait(420); } is(await line(), [[460, 440], [540, 440], [540, 490], [460, 490]], 'a space tapped a little off square: its corners line up'); await t.p.keyboard.press('Escape');
  await run(() => PE.app.setTool('spacerect')); await t.drag(0, [452, 104], [632, 393]); await t.wait(300); if (await run(() => document.querySelector('#dlg').open)) await t.dialog({ name: 'Box' }); const B = await run(() => PE.app.state.annots.at(-1).points.map((q) => q.map(Math.round))); is([B[0][1], B[2][1]], [100, 400], 'drawn by a box: its top and bottom on the lines there');
  await run(() => T.again('Shape.pdf')); is(await run(() => PE.app.state.annots.map((a) => a.points.map((q) => q.map(Math.round)))), [B], 'saved and opened again: the same shape');
});
