// kinds: ipad phone pc
// Same space as…: the other one is tapped in the Spaces list.
const { serve, ipad } = require('./lib'), { spaces } = require('./sets'), { build } = require('./sets');
(async () => {
  const s = await serve(), bad = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad.push(m); };
  const kind = process.argv[2] || 'ipad', o = { ipad: {}, phone: { viewport: { width: 390, height: 780 } }, pc: { hasTouch: false, userAgent: undefined, viewport: { width: 1400, height: 900 } } }[kind];
  const { b, p, errors } = await ipad(s.address().port, o), press = (l) => (kind === 'pc' ? l.click({ timeout: 4000 }) : l.tap({ timeout: 4000 }));
  const l = async () => spaces(p), get = async (id) => (await l()).find((x) => x.id === id), mates = async (id) => { const all = await l(), a = all.find((x) => x.id === id); return a && a.tie ? all.filter((x) => x.tie === a.tie && x.id !== id).map((x) => x.id).sort().join() : ''; };
  const st = () => p.evaluate(() => { const v = (q) => { const e = document.querySelector(q); return e && !e.hidden && e.getClientRects().length ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }; return { bar: v('#sp-pair'), best: v('[data-pair=best]'), own: v('[data-pair=own]'), dlg: document.querySelector('#dlg').open, list: !!v('[data-body="spaces"]'), props: !!v('[data-body="props"]'), toast: v('#toast'), sel: PE.app.state.sel }; });
  const begin = async (id) => { await p.evaluate((id) => { const A = PE.app, a = A.state.annots.find((x) => x.id === id); A.setTool('select'); A.goToPage(a.page); A.select(id); }, id); await p.waitForTimeout(350); await p.evaluate(() => document.querySelector('#work-bar [data-action="space-same"]').click()); await p.waitForTimeout(300); };
  // the row that stands for an outline
  const row = (id) => p.locator(`#sp-tree [data-sp-id="${id}"]`), only = async () => { await build(p, { bldg: 1 }); await p.evaluate(() => { const S = PE.app.state; S.annots = S.annots.filter((a) => !['e1r', 'e2r', 'ek', 'm1r'].includes(a.id)); for (const a of S.annots) if (a.space.tie && S.annots.filter((x) => x.space.tie === a.space.tie).length < 2) delete a.space.tie; sp('q', 2, 'Unit', 3, [60, 280, 120, 130]); PE.app.changed(); }); };

  await only(); await p.evaluate(() => PE.app.state.sel && PE.app.select(null));
  await begin('q'); let x = await st();
  ok(!x.dlg && x.list && /^Unit is the same space as…/.test(x.bar), 'Same space as… opens the Spaces list: ' + x.bar);
  ok(await row('q').getAttribute('aria-disabled') === 'true', 'itself can\'t be picked');
  const inView = await p.evaluate(() => { const r = document.querySelector('#sp-tree [data-sp-id="q"]').getBoundingClientRect(), t = document.querySelector('#sp-pair').getBoundingClientRect().bottom; return r.top >= t - 1 && r.bottom <= innerHeight; }); ok(inView, 'its own row is in sight, below the bar');
  const box = await row('b0').count() ? 'b0' : await p.evaluate(() => document.querySelector('#sp-tree [data-sp-id]').dataset.spId);
  await (kind === 'pc' ? row(box).click({ force: true }) : row(box).tap({ force: true })); await p.waitForTimeout(200); x = await st(); ok(x.bar && !(await mates('q')) && /what it’s in/.test(x.toast), 'the building it\'s in: not picked, and said why (' + x.toast + ')');
  await press(row('xl0')); await p.waitForTimeout(400); x = await st();
  ok((await mates('q')) === 'xl0' && (await get('q')).name === '1L', 'tapped 1L in the list: one space with it (' + (await get('q')).path + ')');
  ok(!x.bar && x.sel === 'q', 'done: the list is as it was'); console.log('     note: ' + x.toast);
  await press(p.locator('#toast .toast-btn', { hasText: 'Undo' })); await p.waitForTimeout(300); ok(!(await mates('q')) && (await get('q')).name === 'Unit', 'Undo puts it back');

  // connected to the wrong one: put right, and the other one left alone
  await p.evaluate(() => { const S = PE.app.state, f = (id) => S.annots.find((a) => a.id === id); f('q').space.name = '1L'; f('q').space.tie = 'yl0'; f('yl0').space.tie = 'yl0'; PE.app.changed(); });
  ok((await mates('q')) === 'yl0', '(1L on the elevation connected to 51 Oak\'s 1L, by mistake)');
  await begin('q'); x = await st(); ok(/connected to the one on A-101/.test(x.bar) && /None/.test(x.own), 'says what it\'s connected to: ' + x.bar);
  await press(row('xl0')); await p.waitForTimeout(400); x = await st();
  ok((await mates('q')) === 'xl0' && !(await mates('yl0')).includes('q') && !(await mates('yl0')).includes('xl0'), '45 Oak\'s 1L tapped: that one, and 51 Oak\'s 1L isn\'t pulled in (' + (await mates('q')) + ')'); console.log('     note: ' + x.toast);
  // its other outlines of the same place go along
  await only(); await p.evaluate(() => { sp('q2', 3, 'Unit', 3, [60, 280, 100, 100], { tie: 'q' }); PE.app.state.annots.find((a) => a.id === 'q').space.tie = 'q'; PE.app.changed(); });
  await begin('q'); await press(row('xl0')); await p.waitForTimeout(300); ok((await mates('q')) === 'q2,xl0', 'its outline on M-101, in 45 Oak too, goes along (' + (await mates('q')) + ')');

  // the button for the likeliest; None; Cancel; Esc; another one selected
  await only(); await p.evaluate(() => { const a = PE.app.state.annots.find((y) => y.id === 'q'); a.space.name = '1R'; a.space.own = 3; PE.app.changed(); });
  await begin('q'); x = await st(); ok(/45 Oak.*1R/.test(x.best), 'the likeliest is a button: ' + x.best);
  await press(p.locator('[data-pair=best]')); await p.waitForTimeout(300); ok((await mates('q')) === 'xr0', '... and connects it');
  await begin('q'); await press(p.locator('[data-pair=own]')); await p.waitForTimeout(300); ok(!(await mates('q')) && !(await st()).bar, 'None: a space of its own');
  await begin('q'); await press(p.locator('[data-pair=end]')); await p.waitForTimeout(200); ok(!(await st()).bar && !(await mates('q')), 'Cancel changes nothing');
  await begin('q'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); x = await st(); ok(!x.bar && x.sel === 'q', 'Esc: over, still selected');
  await begin('q'); await p.evaluate(() => PE.app.select('xe')); await p.waitForTimeout(200); ok(!(await st()).bar, 'another space selected: over');
  await p.evaluate(() => PE.app.activateTab('spaces')); await press(row('xl0')); await p.waitForTimeout(300); ok((await st()).sel === 'xl0' && !(await mates('xl0')), 'the list is the usual one again: a tap goes to the space');

  // from Properties, and back to it; folded rows; the keyboard
  await p.evaluate(() => { PE.app.activateTab('props'); PE.app.goToPage(2); PE.app.select('q'); }); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('[data-body="props"] [data-action="space-same"]').click()); await p.waitForTimeout(200); x = await st(); ok(x.list && x.bar, 'from Properties: the list opens');
  await row('yl0').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300); x = await st(); ok(x.props && (await mates('q')) === 'yl0', 'picked with Enter: connected, and Properties is back');
  // the first outline of a space taken out, and another connected to it: not the old space
  await only(); await p.evaluate(() => { const S = PE.app.state, f = (id) => S.annots.find((a) => a.id === id); sp('h', 3, 'Unit', 3, [60, 280, 100, 100], { tie: 'q' }); f('q').space.tie = 'q'; f('q').space.name = 'Unit'; PE.app.changed(); });
  await begin('q'); await press(p.locator('[data-pair=own]')); await p.waitForTimeout(200); await p.evaluate(() => { sp('z', 2, 'Den', 3, [200, 280, 100, 100]); PE.app.changed(); });
  await begin('z'); await press(row('q')); await p.waitForTimeout(300); ok((await mates('q')) === 'z', 'taken out, then another connected to it: those two only (' + (await mates('q')) + ')');
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  await b.close(); s.close(); console.log(bad.length ? `${bad.length} FAILED` : 'ALL OK'); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(2); });
