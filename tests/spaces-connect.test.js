// A space put in one that has a space of that name already (on a floor plan, for an elevation) is that space.
const { serve, ipad } = require('./lib'), { at, spaces } = require('./sets'), { build } = require('./sets');
(async () => {
  const s = await serve(), bad = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad.push(m); };
  const { b, p, errors } = await ipad(s.address().port, { hasTouch: false, userAgent: undefined, viewport: { width: 1400, height: 900 } });
  const go = async (i) => { await p.evaluate((n) => PE.app.goToPage(n), i); await p.waitForTimeout(350); };
  const drag = async (page, q, r) => { const [x, y] = await at(p, page, q), [X, Y] = await at(p, page, r); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move((x + X) / 2, (y + Y) / 2, { steps: 4 }); await p.mouse.move(X, Y, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(400); };
  const click = async (page, q) => { const [x, y] = await at(p, page, q); await p.mouse.click(x, y); await p.waitForTimeout(700); };
  const get = async (id) => (await spaces(p)).find((x) => x.id === id), mates = async (id) => { const l = await spaces(p), a = l.find((x) => x.id === id); return a && a.tie ? l.filter((x) => x.tie === a.tie && x.id !== id).map((x) => x.id).sort().join() : ''; };
  const toast = () => p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; }), sel = () => p.evaluate(() => PE.app.state.sel);
  const only = async (o, keep) => { await build(p, o); await p.evaluate((keep) => { const S = PE.app.state, no = ['e1r', 'e2r', 'ek', 'm1r'].filter((x) => !keep.includes(x)); S.annots = S.annots.filter((a) => !no.includes(a.id)); for (const a of S.annots) if (a.space.tie && S.annots.filter((x) => x.space.tie === a.space.tie).length < 2) delete a.space.tie; PE.app.changed(); }, keep); };
  const draw = async (page, q, r, name, pick) => {
    await p.evaluate(() => PE.app.setTool('spacerect')); await p.waitForTimeout(100); await drag(page, q, r);
    if (!(await p.evaluate(() => document.querySelector('#dlg').open))) return 'no box';
    await p.locator('#dlg-body [name="name"]').fill(name); await p.waitForTimeout(100);
    const same = await p.evaluate(() => { const x = document.querySelector('#dlg-body [data-same]'); return x && !x.closest('label').hidden ? x.selectedOptions[0].textContent : ''; });
    if (pick) await p.locator('#dlg-body [data-same]').selectOption('');
    await p.locator('#dlg button.primary, #dlg [type=submit]').last().click(); await p.waitForTimeout(400);
    await p.keyboard.press('Escape'); await p.evaluate(() => PE.app.setTool('select'));
    return same;
  };
  const last = () => p.evaluate(() => PE.app.state.annots[PE.app.state.annots.length - 1].id);

  // drawn on the elevation, in 45 Oak
  await only({ bldg: 1 }, []); await go(2);
  let same = await draw(2, [70, 290], [170, 400], '1R'), id = await last();
  ok(/1R/.test(same), `drawn in 45 Oak and named 1R: the box says it's the same (${same})`);
  ok((await mates(id)) === 'xr0' && (await get(id)).path === 'Building A > 1st Floor > 45 Oak > 1R', 'one space with the 1R of the floor plan: ' + (await get(id)).path);
  same = await draw(2, [200, 290], [300, 400], '1R'); let id2 = await last();
  ok(id2 !== id && (await mates(id2)).split(',').length === 2, `a second part of 1R beside it: the same too (${same})`);
  same = await draw(2, [400, 290], [500, 400], '1R'); id2 = await last();
  ok((await mates(id2)) === 'yr0', 'in 51 Oak: 51 Oak\'s 1R, not 45 Oak\'s (' + (await mates(id2)) + ')');
  same = await draw(2, [70, 90], [170, 200], '2L', true); id2 = await last();
  ok(!(await mates(id2)), 'said to be a space of its own: it stays one'); await p.evaluate(() => PE.app.changed()); ok(!(await mates(id2)), '... after the next change too');

  // two floors have a Lobby: it can't be told which
  await only({ bldg: 1 }, []);
  await p.evaluate(() => { sp('l1', 0, 'Lobby', 4, [80, 300, 40, 40]); sp('l2', 1, 'Lobby', 4, [80, 300, 40, 40]); sp('le', 2, 'Lobby', 4, [80, 300, 40, 40]); PE.app.changed(); });
  ok(!(await mates('le')) && !(await mates('l1')), 'a Lobby on two floors: the elevation\'s is left for you');
  // the plans drawn after the elevation
  await only({}, []); await p.evaluate(() => { sp('q', 2, '3R', 3, [60, 90, 80, 80]); PE.app.changed(); }); const lone = await mates('q'); await p.evaluate(() => { sp('q2', 1, '3R', 3, [60, 300, 80, 80]); PE.app.changed(); });
  ok(!lone && (await mates('q')) === 'q2', 'the elevation first, the plan after: connected then');

  // Duplicate from the plan onto the elevation
  await only({ bldg: 1 }, []); await go(0); await p.evaluate(() => PE.app.select('xr0')); await p.keyboard.press('Control+d'); await go(2); await click(2, [130, 340]); id = await sel();
  ok((await mates(id)) === 'xr0', 'Duplicate 45 Oak\'s 1R onto the elevation\'s 45 Oak: the same'); console.log('     note: ' + (await toast()));
  await go(0); await p.evaluate(() => PE.app.select('xr0')); await p.keyboard.press('Control+d'); await go(2); await click(2, [450, 340]); id = await sel();
  ok((await mates(id)) === 'yr0', 'Duplicated into 51 Oak there: 51 Oak\'s 1R (' + (await mates(id)) + ')');
  // on one plan: beside the first one it isn't tied; dragged into the address that has one on another sheet, it's that one
  await only({ bldg: 1 }, []); await p.evaluate(() => { const S = PE.app.state; S.annots = S.annots.filter((a) => a.id !== 'yr0'); sp('y3', 3, '51 Oak', 2, [360, 60, 300, 380]); sp('ym', 3, '1R', 3, [370, 80, 120, 160]); PE.app.changed(); });
  await go(0); await p.evaluate(() => PE.app.select('xr0')); await p.keyboard.press('Control+d'); await click(0, [200, 350]); id = await sel();
  ok(!(await mates(id)), 'Duplicate beside the first one: on its own'); console.log('     note: ' + (await toast()));
  await drag(0, [200, 350], [430, 350]); ok((await mates(id)) === 'ym', 'dragged into 51 Oak, which has a 1R on M-101: that one (' + (await mates(id)) + ')');

  // made separate, for good; kept in the file
  await only({ bldg: 1 }, ['e1r']); await p.evaluate(() => { const S = PE.app.state; S.annots.find((a) => a.id === 'e1r').space.own = 3; delete S.annots.find((a) => a.id === 'e1r').space.tie; for (const a of S.annots) if (a.id === 'xr0') delete a.space.tie; PE.app.changed(); });
  ok(!(await mates('e1r')), 'made a separate space: it stays separate');
  await p.evaluate(async () => { const by = await PE.app.buildPdf(); await PE.app.openBytes(by.bytes || by, 'Again.pdf'); }); await p.waitForTimeout(900); await p.evaluate(() => PE.app.changed());
  let l = await spaces(p), e = l.find((x) => x.page === 2 && x.name === '1R'); ok(e && !e.tie && e.own === 3, 'saved and opened: still separate');
  // a file from before: a copy never connected, and one left as its own by itself
  for (const own of [2, 1, undefined]) {
    await only({ bldg: 1 }, []); await p.evaluate(async (own) => { sp('o', 2, '1R', 3, [60, 280, 120, 130], own ? { own } : {}); const by = await PE.app.buildPdf(); await PE.app.openBytes(by.bytes || by, 'Old.pdf'); }, own); await p.waitForTimeout(900);
    l = await spaces(p); e = l.find((x) => x.page === 2 && x.name === '1R'); ok(e.tie && l.some((x) => x !== e && x.page === 0 && x.tie === e.tie), `a file from before opened (${own || 'no'} mark): connected${e.tie ? '' : ' NOT'}`);
  }
  // a name typed letter by letter
  await only({ bldg: 1 }, []); await p.evaluate(() => { sp('mb', 3, 'Bedroom', 4, [200, 90, 40, 40]); sp('ml', 3, '1L', 3, [190, 80, 120, 160]); sp('nw', 0, 'Room', 4, [200, 90, 40, 40]); PE.app.changed(); PE.app.activateTab('props'); PE.app.select('nw'); });
  const type = async (t) => { await p.locator('#p-space-name').click(); await p.keyboard.press('Control+a'); await p.keyboard.type(t, { delay: 10 }); };
  await type('Bedroom 2'); await p.evaluate(() => PE.app.select(null)); await p.waitForTimeout(200);
  ok((await get('mb')).name === 'Bedroom' && (await get('nw')).name === 'Bedroom 2' && !(await mates('nw')), 'typed Bedroom 2: the other sheet\'s Bedroom isn\'t renamed');
  await p.evaluate(() => PE.app.select('nw')); await type('Bedroom'); await p.keyboard.press('Tab'); await p.waitForTimeout(200); ok((await mates('nw')) === 'mb', 'typed Bedroom and left the box: connected');
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  await b.close(); s.close(); console.log(bad.length ? `${bad.length} FAILED` : 'ALL OK'); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
