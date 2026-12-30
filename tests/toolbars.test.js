// kinds: pc ipad phone
// The toolbars: a tool dragged along its bar or to another side, a full bar with another row or column, and View › Arrange toolbars.
const { test } = require('./lib');

test(async (t) => {
  const { p } = t, pc = t.kind === 'pc', phone = t.kind === 'phone';
  await t.run(() => T.open([{ no: 'A-001.00', text: [['ALL WORK SHALL CONFORM', 60, 540]] }, { no: 'A-002.00', text: [['SECOND', 60, 540]] }]));
  const cdp = pc ? null : await t.c.newCDPSession(p);
  const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const bar = (s) => p.locator(`[data-side="${s}"]`), on = (id, s) => p.locator(`${s ? `[data-side="${s}"]` : '[data-side]'} [data-bar="${id}"]`);
  const mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const now = () => t.run(() => PE.bars.now), side = async (id) => { const v = await now(); return ['t', 'l', 'r', 'b'].find((s) => v[s].includes(id)) || ''; };
  /** From a place to another, held first when it's a finger. `mid`: looked at on the way. */
  async function carry(from, to, { look, hold = 420, free } = {}) {
    if (pc) {
      await p.mouse.move(...from);
      await p.mouse.down();
      for (let i = 1; i <= 8; i++) await p.mouse.move(from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8);
    } else {
      await touch('touchStart', from);
      if (!free) await t.wait(hold);
      for (let i = 1; i <= 8; i++) { await touch('touchMove', [from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8]); await t.wait(16); }
    }
    await t.wait(60);
    const seen = look ? await look() : null;
    if (pc) await p.mouse.up();
    else await touch('touchEnd');
    await t.wait(260);
    return seen;
  }
  const box = (s) => t.run((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, s);
  /** Every tool of a bar inside it, and inside the window. */
  const allIn = (s) => t.run((q) => {
    const el = document.querySelector(`[data-side="${q}"]`), o = el.getBoundingClientRect();
    return [...el.querySelectorAll(':scope > [data-bar]')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < o.left - 0.5 || r.right > o.right + 0.5 || r.top < o.top - 0.5 || r.bottom > o.bottom + 0.5 || r.bottom > innerHeight || r.right > innerWidth; }).map((b) => b.dataset.bar);
  }, s);

  // as it comes: the panels on the left, the tools on the right, nothing at the top
  t.is(await t.run(() => localStorage.getItem('pe:bars')), null, 'nothing kept until something is moved');
  t.ok(!(await bar('t').isVisible()), 'no bar at the top yet');
  const wide0 = await box('#viewer');

  // a tool to the top: the place for it shows on the way, it goes there, and it isn't picked by being moved
  const pen = await mid(on('g:pen'));
  const seen = await carry(pen, [wide0.x + 60, wide0.y + 14], { look: () => t.run(() => ({ zone: document.querySelector('#bar-t').getBoundingClientRect().height, lit: document.querySelector('#bar-t').classList.contains('over'), says: document.querySelector('.bar-ghost').textContent, held: !document.querySelector('.bar-ghost').hidden })) });
  t.ok(seen.zone > 40 && seen.lit && seen.held, 'on the way: a place at the top to drop it, lit');
  t.is(seen.says, 'Pen, Write, Eraser', '... and what it is, beside the pointer');
  t.is(await side('g:pen'), 't', 'dropped at the top: there');
  t.is(await on('g:pen').count(), 1, '... and only there');
  t.ok(/at the top now/.test(await t.toast()), 'it says so');
  t.is(await t.run(() => PE.app.state.tool), 'select', 'moving it did not pick it');
  t.ok(await p.locator('.bar-ghost').isHidden(), 'nothing left over on the screen');
  const wide1 = await box('#viewer'), top = await box('#bar-t');
  t.near(wide1.y, top.b, 1.5, 'the drawing starts under the new bar');
  await p.locator('.toast-btn').first().click();
  await t.wait(200);
  t.is(await side('g:pen'), 'r', 'Undo: back on the right');
  t.is(await t.run(() => localStorage.getItem('pe:bars')), null, '... as it was, nothing kept');
  t.ok(!(await bar('t').isVisible()), '... and the top bar gone');

  // to the top again, and kept
  await carry(await mid(on('g:pen')), [wide0.x + 60, wide0.y + 14]);
  await T0();
  async function T0() {
    await p.reload();
    await t.wait(700);
  }
  t.is(await side('g:pen'), 't', 'opened again: still at the top');
  await t.run(() => T.open([{ no: 'A-001.00', text: [['ALL WORK SHALL CONFORM', 60, 540]] }, { no: 'A-002.00', text: [['SECOND', 60, 540]] }]));

  // it works from there, what's under it opens below it
  await t.press(on('g:pen'));
  await t.wait(200);
  t.is(await t.run(() => PE.app.state.tool), 'pen', 'tapped at the top: the pen');
  const fly = await box('#menu-fly'), tb = await box('#bar-t');
  t.ok(fly.h > 60 && fly.y >= tb.b - 8 && fly.x >= 0, 'the others of its kind under it, below the bar');

  // one of those pulled out: a button of its own
  await carry(await mid(p.locator('#menu-fly [data-tool="eraser"]')), [(await box('#bar-t')).r - 60, tb.y + tb.h / 2]);
  t.is(await side('eraser'), 't', 'Eraser pulled out of the pen\'s menu: a button of its own');
  t.is((await now()).t.join(), 'g:pen,eraser', '... after the pen');
  await t.press(on('eraser'));
  t.is(await t.run(() => PE.app.state.tool), 'eraser', 'it works');
  t.is(await t.run(() => document.querySelector('[data-bar="g:pen"]').dataset.tool), 'pen', 'the pen\'s button is still the pen');

  // along its own bar
  const a = await mid(on('eraser')), b0 = await box('[data-bar="g:pen"]');
  await carry(a, [b0.x + 4, a[1]]);
  t.is((await now()).t.join(), 'eraser,g:pen', 'dragged before the pen');

  // let go of over the drawing, or Esc: it stays where it was
  const v = await box('#viewer');
  await carry(await mid(on('eraser')), [v.x + v.w / 2, v.y + v.h / 2]);
  t.is((await now()).t.join(), 'eraser,g:pen', 'let go of over the drawing: nothing moved');
  if (pc) {
    await carry(await mid(on('eraser')), await mid(on('g:text')), { look: () => p.keyboard.press('Escape') });
    t.is(await side('eraser'), 't', 'Esc on the way: nothing moved');
  } else {
    // a finger: a swipe along the bar isn't a drag, a slow tap is still a tap
    await carry(await mid(on('eraser')), await mid(on('g:text')), { free: true });
    t.is(await side('eraser'), 't', 'a quick swipe moves nothing');
    await t.run(() => PE.app.setTool('select'));
    const q = await mid(on('g:text'));
    await touch('touchStart', q);
    await t.wait(500);
    await touch('touchEnd');
    await t.wait(300);
    t.is(await side('g:text'), 'r', 'held and let go: it stays');
    await t.press(p.locator('#menus [data-menu="edit"]'));
    await t.wait(150);
    await touch('touchStart', await mid(p.locator('#menu-edit [data-tool="selectbox"]')));
    await t.wait(500);
    t.ok(await p.locator('#menu-edit').isVisible(), 'one in a menu held: the menu is still there');
    await touch('touchEnd');
    await t.wait(250);
    if (await p.locator('#menu-edit').isVisible()) await p.keyboard.press('Escape');
  }

  // the zoom and the sheet number: the top or the bottom, not the narrow sides
  if (!phone) {
    const z = await box('[data-bar="w:page"]');
    await carry([z.x + 12, z.y + z.h / 2], await mid(on('g:text')));
    t.is(await side('w:page'), 'b', 'the sheet number does not go on a side');
    t.ok(/top or the bottom/.test(await t.toast()), '... and it says where it can');
    const tt = await box('#bar-t');
    await carry([z.x + 12, z.y + z.h / 2], [tt.r - 40, tt.y + tt.h / 2]);
    t.is(await side('w:page'), 't', 'it goes to the top');
    await t.press(p.locator('#bar-t [data-action="next-page"]'));
    await t.wait(300);
    t.is(await t.run(() => [PE.app.state.current, +document.querySelector('#page-input').value]), [1, 2], '... and works there');
  }

  // out of a menu, onto a side
  await t.press(p.locator('#menus [data-menu="edit"]'));
  await t.wait(150);
  await carry(await mid(p.locator('#menu-edit [data-action="find"]')), await mid(on('g:stamp')));
  t.is(await side('action:find'), 'r', 'Find dragged out of the Edit menu: on the right');
  t.ok(await p.locator('#menu-edit').isHidden(), 'the menu is closed');
  t.ok(await p.locator('#find-bar').isHidden(), '... and it did not run');
  await t.press(on('action:find'));
  await t.wait(200);
  t.ok(await p.locator('#find-bar').isVisible(), 'its button does');
  await t.run(() => document.querySelector('#find-bar [data-find="close"], #find-bar .fb-x') && document.querySelector('#find-bar [data-find="close"], #find-bar .fb-x').click());

  // a side that's full: another column, everything in reach, the drawing beside it
  await t.act('bars');
  await t.wait(250);
  t.ok(await p.locator('#bar-tray').isVisible(), 'View › Arrange toolbars: every tool and command');
  t.ok(await t.run(() => document.querySelectorAll('#bar-tray .bt-chip').length) > 60, '... all of them');
  const r0 = await box('#strip-r');
  const more = ['action:undo', 'action:redo', 'action:copy', 'action:paste', 'action:flatten', 'action:completion', 'action:studio', 'action:subs', 'action:schedules', 'action:takeoff'];
  for (const id of more.slice(0, 2)) {
    const c = p.locator(`#bar-tray [data-bar-add="${id}"]`);
    await c.scrollIntoViewIfNeeded();
    await carry(await mid(c), await mid(on('g:text')));
    t.is(await side(id), 'r', `${id} dragged out of the list: on the right`);
  }
  t.ok(await p.locator('#bar-tray [data-bar-add="action:undo"].on').count() === 1, 'ticked in the list');
  await t.run((ids) => { const v = PE.bars.now; v.r.push(...ids); localStorage.setItem('pe:bars', JSON.stringify(v)); window.dispatchEvent(new StorageEvent('storage', { key: 'pe:bars' })); }, more.slice(2));
  await t.wait(250);
  const r1 = await box('#strip-r'), v1 = await box('#viewer');
  if (pc) t.ok(r1.w >= r0.w, 'the right side holds them all');
  t.is(await allIn('r'), [], 'nothing cut off on the right');
  if (!pc) t.ok(r1.w > r0.w + 30, 'full: it grew another column');
  t.near(v1.r, r1.x, 1.5, 'the drawing is beside it, not under it');

  // while arranging, a tap on a bar picks nothing; one dragged back into the list is taken off
  await t.run(() => PE.app.setTool('select'));
  await t.press(on('g:text'));
  t.is(await t.run(() => PE.app.state.tool), 'select', 'arranging: a button does nothing but move');
  await carry(await mid(on('g:text')), await mid(p.locator('#bar-tray header b')), { hold: 0 });
  t.is([await side('g:text'), (await now()).off.join()], ['', 'g:text'], 'dragged back into the list: off the bars');
  t.is(await t.run(() => document.querySelector('#bar-tray h4').textContent), 'Taken off', '... first in the list, to put back');
  await t.press(p.locator('#bar-tray [data-bar-add="g:text"]').first());
  t.is(await side('g:text'), 'r', 'tapped there: back in its place');
  // the view button off the bars: the app goes on without it
  await t.run(() => document.querySelector('#bar-tray .bt-list').scrollTo(0, 0));
  await carry(await mid(on('action:view-mode')), await mid(p.locator('#bar-tray header b')), { hold: 0 });
  t.is(await side('action:view-mode'), '', 'One sheet / Continuous taken off');
  await t.act('view-continuous');
  t.is(await t.run(() => PE.app.state.viewMode), 'continuous', '... its menu still works');
  await t.act('view-single');

  // the usual ones back, and Undo
  await t.press(p.locator('#bar-tray [data-bars="usual"]'));
  await t.wait(200);
  t.is(await t.run(() => localStorage.getItem('pe:bars')), null, 'Usual toolbars: as it came');
  await p.locator('.toast-btn').first().click();
  await t.wait(200);
  t.ok((await now()).t.includes('eraser'), 'Undo: as they were arranged');
  await t.press(p.locator('#bar-tray [data-bars="done"]'));
  t.is(await p.locator('#bar-tray').count(), 0, 'Done');
  if (phone) t.ok(!(await bar('l').isVisible()), 'the panels\' bar put away again');

  // more tools than fit along the bottom and the top: another row (a phone: they slide)
  const lots = ['line', 'arrow', 'rect', 'ellipse', 'polyline', 'polygon', 'cloud', 'polycloud', 'callout', 'stamp', 'legend', 'length', 'polylength', 'dimension', 'perimeter', 'area', 'arearect', 'volume', 'count', 'diameter', 'angle', 'calibrate', 'viewport', 'image', 'punch', 'space', 'spacerect', 'link', 'action:open-report', 'action:complete-report', 'action:picture-report', 'action:week', 'action:sign-off', 'action:compare', 'action:auto-sheets'];
  const f0 = await box('#bar-b');
  await t.run((ids) => { const v = PE.bars.now; v.t.push(...ids); v.b.push('write', 'text', 'action:print-preview', 'action:share', 'action:save-as', 'action:open', 'action:room-page', 'action:punch-list', 'action:before-after', 'action:con-lists', 'action:room-lists', 'action:page-labels', 'action:typ-floors'); localStorage.setItem('pe:bars', JSON.stringify(v)); window.dispatchEvent(new StorageEvent('storage', { key: 'pe:bars' })); }, lots);
  await t.wait(300);
  const t1 = await box('#bar-t'), f1 = await box('#bar-b'), v2 = await box('#viewer');
  if (phone) {
    t.ok(t1.h < 60 && f1.h < 60, 'a phone: one row each');
    t.ok(await t.run(() => ['#bar-t', '#bar-b'].every((s) => { const e = document.querySelector(s); e.scrollLeft = 1e5; const l = [...e.querySelectorAll('[data-bar]')].pop().getBoundingClientRect(); return l.right <= innerWidth + 400 && e.scrollLeft > 100; })), '... that slides');
  } else {
    t.ok(t1.h > 80, 'the top bar: another row');
    t.ok(f1.h > f0.h + 30, 'the bottom bar: another row');
    t.is([await allIn('t'), await allIn('b')], [[], []], 'nothing cut off');
    t.ok(await p.locator('#st-scale').isVisible() && (await box('#st-scale')).b <= t.p.viewportSize().height, 'the scale is still there');
  }
  t.near(v2.y, t1.b, 1.5, 'the drawing under the top bar');
  t.ok(v2.b <= f1.y + 1.5 && v2.h > 200, '... and over the bottom one');

  // a highlighter on its own: its colors and thicknesses come with it, toward the drawing
  await t.run(() => { const v = PE.bars.now; v.l.unshift('highlight'); localStorage.setItem('pe:bars', JSON.stringify(v)); window.dispatchEvent(new StorageEvent('storage', { key: 'pe:bars' })); if (innerWidth < 600) document.querySelector('#app').classList.add('show-strip'); });
  await t.press(on('highlight'));
  await t.wait(200);
  const hl = await box('#menu-fly'), ls = await box('#strip-l');
  t.ok(hl.h > 100 && hl.x >= ls.r - 2 || phone, 'the highlighter on the left: its colors open beside it');
  t.is(await p.locator('#menu-fly [data-hl-size]').count(), 4, '... with its thicknesses');
  await t.press(p.locator('#menu-fly [data-hl-size="3"]'));
  await p.keyboard.press('Escape');

  // names under the tools: they grow with them
  if (!phone) {
    const n0 = (await box('#strip-r')).w;
    await t.act('labels');
    await t.wait(200);
    t.ok((await box('#strip-r')).w > n0, 'with names: wider');
    t.is([await allIn('l'), await allIn('r')], [[], []], '... and nothing cut off');
    await t.act('labels');
  }

  // everything off a side: the drawing takes its room, and the place shows again to drop on
  await t.run(() => { const v = PE.bars.now; v.l = v.l.concat(v.r); v.r = []; localStorage.setItem('pe:bars', JSON.stringify(v)); window.dispatchEvent(new StorageEvent('storage', { key: 'pe:bars' })); });
  await t.wait(250);
  const v3 = await box('#viewer');
  t.near(v3.r, t.p.viewportSize().width, 1.5, 'no tools on the right: the drawing goes to the edge');
  t.is(await allIn('l'), [], 'all of them on the left, in columns');
  await on('eraser').scrollIntoViewIfNeeded();
  await carry(await mid(on('eraser')), [v3.r - 12, v3.y + 120]);
  t.is(await side('eraser'), 'r', 'one dragged to the bare edge: a bar there again');

  // a tablet turned upright: the bottom bar in two rows, all of it on the screen
  if (t.kind === 'ipad') {
    await t.run(() => { localStorage.removeItem('pe:bars'); window.dispatchEvent(new StorageEvent('storage', { key: 'pe:bars' })); });
    await p.setViewportSize({ width: 744, height: 1133 });
    await t.wait(400);
    t.is(await allIn('b'), [], 'upright: every button of the bottom bar on the screen');
    const s = await box('#st-scale');
    t.ok(s.r <= 744 && s.b <= 1133 && s.w > 30, '... the scale too');
  }
});
