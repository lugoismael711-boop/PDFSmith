// kinds: pc ipad phone
// The Completion matrix's places: each named once, on a bar over its rooms; and the line between the spaces and the items, dragged.
const { test } = require('./lib');
test(async (t) => {
  const shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  await t.run(async () => {
    await T.open([{ no: 'A-100.00', title: 'CELLAR PLAN' }, { no: 'A-101.00', title: '1ST FLOOR PLAN' }], 'Places.pdf');
    PE.app.state.spaceTiers = ['Building', 'Floor', 'Address', 'Apartment', 'Room', 'Area'];
    const sp = (id, page, name, tier, x, y, w, h, work) => { T.space(id, page, name, tier, [x, y, w, h]); if (work) T.get(id).space.work = work; };
    for (const [p, fl] of [[0, 'Cellar'], [1, '1st Floor']]) {
      sp('b' + p, p, 'Building A', 0, 20, 20, 740, 520); sp('f' + p, p, fl, 1, 22, 22, 736, 516);
      sp('x' + p, p, '45 Oak', 2, 30, 30, 350, 500); sp('y' + p, p, '51 Oak', 2, 390, 30, 350, 500);
    }
    // the cellar: rooms, one of them on a demolition plan and a new one
    sp('br', 0, 'Boiler Room', 4, 40, 40, 100, 90, 'Demo'); sp('br2', 0, 'Boiler Room', 4, 160, 40, 100, 90, 'New'); T.get('br2').space.tie = 'br'; T.get('br').space.tie = 'br';
    sp('co', 0, 'Corridor', 4, 40, 150, 100, 90); sp('el', 0, 'Electrical / Phone Room', 4, 40, 260, 100, 90); sp('la', 0, 'Laundry', 4, 400, 40, 100, 90);
    // the 1st floor: 1L with rooms, 1R with none, the hall in no apartment
    sp('l1', 1, '1L', 3, 40, 40, 160, 300); sp('ki', 1, 'Kitchen', 4, 50, 50, 100, 90); sp('ba', 1, 'Bathroom', 4, 50, 150, 100, 90); sp('r1', 1, '1R', 3, 210, 40, 160, 300); sp('ha', 1, 'Hall', 4, 40, 400, 200, 80); sp('r2', 1, '1R', 3, 400, 40, 160, 300);
    const at = (id, page, subject, pts) => T.mark(id, page, 'count', pts, { subject });
    at('c1', 0, 'Electrical', [[60, 60], [180, 60], [200, 60], [60, 170], [60, 280], [420, 60]]); at('c2', 0, 'Light Type A', [[70, 80], [190, 80], [70, 190], [440, 80]]);
    at('c3', 1, 'Electrical', [[60, 60], [60, 160], [60, 300], [230, 60], [60, 420], [600, 500], [420, 60]]); at('c4', 1, 'Light Type A', [[80, 60], [250, 60], [90, 420]]); at('c5', 1, 'Light Type B', [[100, 60], [260, 60]]);
    for (const [i, s] of ['Cabinets', 'Grab Bars', 'Doors', 'Smoke Detectors', 'Outlets', 'Sinks'].entries()) at('m' + i, 1, s, [[60 + i * 12, 100], [230 + i * 12, 120]]);
    PE.app.changed();
    const done = PE.app.trackItems().filter((x) => x.subject === 'Electrical'); PE.app.setDone([done[0], done[7]], true);
    PE.app.openCompletion();
  });
  await t.wait(500); await shot('mp1');
  const lines = () => t.run(() => [...document.querySelectorAll('#cm-wrap tbody tr')].map((r) => { const g = r.querySelector('.cm-gname'); return g ? `${r.className === 'cm-grp' ? '=' : '-'} ${[...g.querySelectorAll('.cm-gb')].map((b) => (b.classList.contains('rep') ? `(${b.textContent})` : b.textContent)).join(' > ')} ${(g.querySelector('.cm-gsum') || { textContent: '' }).textContent}` : r.querySelector('.cm-tc') ? `${'  '.repeat(+getComputedStyle(r.querySelector('.cm-tc > div')).getPropertyValue('--d') || 0)}${[...r.querySelectorAll('.cm-tc > div > *')].map((x) => x.textContent.trim()).filter(Boolean).join(' | ')}` : r.textContent; }));
  t.is(await lines(), [
    '= Building A > Cellar > 45 Oak 1/8 done · 13%', 'Boiler Room | Demo', 'New', 'Corridor', 'Electrical / Phone Room',
    '= (Building A) > (Cellar) > 51 Oak 0/2 done · 0%', 'Laundry',
    '= (Building A) > 1st Floor > 45 Oak 1/22 done · 5%', '- 1L 1/11 done · 9%', '  Not in a room', '  Bathroom', '  Kitchen', '1R', 'Hall',
    '= (Building A) > (1st Floor) > 51 Oak 0/2 done · 0%', 'Not in a room', '1R'], 'each place on one bar, its rooms by their own names; an apartment\'s rooms under it');
  t.is(await t.run(() => [...document.querySelectorAll('#cm-wrap thead th')].map((x) => (x.querySelector('.cm-cn') || x).textContent.trim()).filter((x, i, l) => !i || i === l.length - 1 || x === 'Doors')), ['Space', 'Doors', 'Done'], 'one column of spaces, then the items');
  const at = (sel, i = 0) => t.run(([sel, i]) => { const q = document.querySelectorAll(sel)[i].getBoundingClientRect(); return { x: q.left, y: q.top, r: q.right, b: q.bottom, w: q.width }; }, [sel, i]);
  // what's tapped opens
  const title = () => t.run(() => (document.querySelector('#cm-drawer').hidden ? '' : document.querySelector('#cm-dtitle').textContent.trim())), opened = async (text, what) => { await t.wait(300); const x = await title(); t.ok(x.includes(text), `${what}: ${x}`); await t.run(() => document.querySelector('#cm-dclose').click()); await t.wait(200); t.ok(await t.run(() => !document.querySelector('#completion').hidden), '... and back to the matrix'); };
  const bar = (n, name) => t.p.locator('#cm-wrap .cm-grp').nth(n).getByRole('button', { name, exact: true }), row = (name) => t.p.locator('#cm-wrap tbody tr', { has: t.p.locator('.cm-tc > div > span', { hasText: name }) }).first();
  await t.press(bar(0, '45 Oak')); await opened('45 Oak', 'a building on a bar'); await t.press(bar(0, 'Building A')); await opened('Building A', 'the one it\'s in');
  { const w = await t.run(() => Math.round(document.querySelector('#cm-wrap tbody .cm-tc').getBoundingClientRect().width)); await t.run(() => document.querySelector('#cm-wrap td.cm-c.none').click()); await t.wait(300); t.is(await t.run(() => Math.round(document.querySelector('#cm-wrap tbody .cm-tc').getBoundingClientRect().width)), w, 'an item\'s list open at the side: the spaces as wide as before'); await t.run(() => document.querySelector('#cm-dclose').click()); await t.wait(200); }
  await t.press(row('Corridor').locator('.cm-tc span').first()); await opened('Corridor', 'a room');
  await t.press(row('Boiler Room').locator('.cm-wb')); await t.wait(300); t.is(await t.run(() => [...document.querySelectorAll('#cm-wrap tr.cur-row .cm-tc')].map((x) => x.textContent.trim())), ['Boiler RoomDemo'], 'its Demo: that line only'); await t.run(() => document.querySelector('#cm-dclose').click()); await t.wait(200);
  // the line, dragged
  const line = async () => Math.round((await at('#cm-line')).x + 11 - (await at('#cm-wrap')).x), wide = async () => Math.round((await at('#cm-wrap tbody .cm-tc')).w), was = await wide();
  t.ok(Math.abs((await line()) - was) <= 1, `the line's beside the spaces (${was})`);
  const cdp = t.kind === 'pc' ? null : await t.p.context().newCDPSession(t.p), finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const pull = async (dx, dy = 200) => { const q = await at('#cm-line'), x = q.x + 10, y = q.y + dy; if (cdp) { await finger('touchStart', x, y); for (let i = 1; i <= 5; i++) await finger('touchMove', x + (dx * i) / 5, y + i); await finger('touchEnd'); } else { await t.p.mouse.move(x, y); await t.p.mouse.down(); await t.p.mouse.move(x + dx, y + 4, { steps: 5 }); await t.p.mouse.up(); } await t.wait(200); };
  await pull(90); t.ok(Math.abs((await wide()) - was - 90) <= 2 && Math.abs((await line()) - was - 90) <= 2, `dragged right: ${await wide()} wide`); await shot('mp2');
  await t.run(() => { document.querySelector('#cm-wrap').scrollLeft = 0; }); await t.wait(100);
  t.ok(await t.run(() => { const n = document.querySelector('#cm-wrap tbody .cm-tc').getBoundingClientRect(), c = document.querySelector('#cm-wrap tbody td').getBoundingClientRect(); return Math.abs(c.left - n.right) < 2; }), 'the items start where it is');
  await pull(-(was + 90)); t.is(await wide(), 100, 'dragged left: as narrow as it goes, still there'); await shot('mp3');
  await pull(26); const kept = await wide(); t.ok(kept > 115 && kept < 130, 'and a little back: ' + kept);
  await t.run(() => { document.querySelector('#cm-close').click(); PE.app.openCompletion(); }); await t.wait(300); t.is(await wide(), kept, 'opened again: where it was left'); t.is(await t.run(() => +localStorage.getItem('cm-line')), kept, '... on this device');
  await t.run(() => { document.querySelector('#cm-wrap').scrollLeft = 200; }); await t.wait(150); t.ok(Math.abs((await at('#cm-wrap tbody .cm-tc')).r - (await at('#cm-line')).x - 11) <= 2, 'the items scrolled: the spaces and the line stay');
  // the place stays in sight while its rooms go by, and Total is the last thing at the bottom
  await t.run(() => { const w = document.querySelector('#cm-wrap'); w.scrollLeft = 0; w.scrollTop = 150; }); await t.wait(200);
  t.ok(await t.run(() => { const h = document.querySelector('#cm-wrap thead .cm-corner').getBoundingClientRect(), x = document.elementFromPoint(30, h.bottom + 12); return !!x.closest('.cm-grp'); }), 'scrolled down: the place is under the headings'); await shot('mp4');
  t.ok(await t.run(() => { const w = document.querySelector('#cm-wrap').getBoundingClientRect(), x = document.elementFromPoint(30, w.bottom - 4); return !!x.closest('tfoot'); }), 'no strip of a row under the total');
  await t.run(() => { document.querySelector('#cm-wrap').scrollTop = 0; }); await t.wait(150);
  // a place's name under the line can still be tapped; tapped twice elsewhere, the line goes back
  const hit = async (y) => { const q = await at('#cm-line'); if (cdp) { await t.p.touchscreen.tap(q.x + 10, y); } else await t.p.mouse.click(q.x + 10, y); };
  let g = await at('#cm-wrap .cm-grp .cm-gb', 1); await t.run((w) => { localStorage.setItem('cm-line', w); document.querySelector('#cm-close').click(); PE.app.openCompletion(); }, Math.max(100, Math.round(g.x + 12))); await t.wait(200); g = await at('#cm-wrap .cm-grp .cm-gb', 1); await hit((g.y + g.b) / 2); await opened('Cellar', 'a name under the line');
  const y = (await at('#cm-line')).y + 20; await hit(y); await hit(y); await t.wait(200); t.is(await wide(), was, 'tapped twice: back where it was'); t.ok(!(await t.run(() => document.querySelector('#dlg').open)), '... and nothing beside it was tapped');
  // two buildings: each with its name and how far along first
  await t.run(() => { document.querySelector('#cm-close').click(); for (const [id, name] of [['b0', 'Building A'], ['b1', 'Building B']]) T.get(id).space = { name, tier: 0 }; PE.app.changed(); PE.app.openCompletion(); }); await t.wait(300);
  const two = (await lines()).filter((x) => x[0] === '='); t.is(two.map((x) => x.replace(/ \d+\/.*$/, '')), ['= Building A', '= (Building A) > Cellar > 45 Oak', '= (Building A) > (Cellar) > 51 Oak', '= Building B', '= (Building B) > 1st Floor > 45 Oak', '= (Building B) > (1st Floor) > 51 Oak'], 'two buildings: each named, then its places'); await shot('mp5');
  // no items in a space: a line of its own at the end; and Find
  await t.run(() => { T.mark('out', 0, 'count', [[775, 590]], { subject: 'Doors' }); PE.app.changed(); document.querySelector('#cm-close').click(); PE.app.openCompletion(); }); await t.wait(300); t.is((await lines()).pop(), 'Not in a space', 'what\'s in no space is last');
  await t.p.locator('#cm-filter').fill('laundry'); await t.wait(400); t.is((await lines()).map((x) => x.trim()), ['= Building A > Cellar > 51 Oak 0/2 done · 0%', 'Laundry'], 'found: its place, and it');
});
