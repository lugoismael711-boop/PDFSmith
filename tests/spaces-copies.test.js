// A copy keeps its name: tapped down beside the first one and dragged to the next address, nothing asked. And the name in Properties is the selected space's.
const { serve, ipad } = require('./lib'), { make, at, spaces } = require('./sets');
(async () => {
  const s = await serve(), bad = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad.push(m); };
  const { b, p, errors } = await ipad(s.address().port, {});
  const cdp = await p.context().newCDPSession(p);
  const tap = async (page, q) => { const [x, y] = await at(p, page, q); await p.touchscreen.tap(x, y); await p.waitForTimeout(700); };
  const drag = async (page, q, r) => {
    const [x, y] = await at(p, page, q), [X, Y] = await at(p, page, r), t = (type, a, c) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: a, y: c }] });
    await t('touchStart', x, y);
    for (let i = 1; i <= 12; i++) { await t('touchMove', x + ((X - x) * i) / 12, y + ((Y - y) * i) / 12); await p.waitForTimeout(16); }
    await t('touchEnd'); await p.waitForTimeout(600);
  };
  const act = async (a) => { await p.locator(`.sel-bar [data-action="${a}"]:visible`).first().tap(); await p.waitForTimeout(300); };
  const asked = async () => p.evaluate(() => { const d = document.querySelector('#dlg'); return d.open ? document.querySelector('#dlg-title').textContent : ''; });
  const toast = () => p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
  const box = () => p.evaluate(() => document.querySelector('#p-space-name').value), sel = () => p.evaluate(() => { const S = PE.app.state, a = S.annots.find((x) => x.id === S.sel); return a ? { id: a.id, name: a.space.name } : null; });
  const fresh = async () => { await make(p); await p.waitForTimeout(300); await p.evaluate(() => { PE.app.activateTab('props'); PE.app.select('st'); }); await p.waitForTimeout(400); };

  // the box still has the cursor (as on the iPad), and Duplicate is tapped
  await fresh();
  await p.locator('#p-space-name').scrollIntoViewIfNeeded(); await p.locator('#p-space-name').tap(); await p.waitForTimeout(200);
  await act('duplicate');
  await tap(0, [250, 260]);
  let q = await asked();
  ok(!q, 'beside the first one: no name asked' + (q ? ` (${q})` : ''));
  if (q) { await p.locator('#dlg button.primary, #dlg [type=submit]').first().click(); await p.waitForTimeout(400); }
  let n = await sel();
  ok(n && n.id !== 'st' && n.name === '3rd Floor Stair', `it keeps its name (${n && n.name})`);
  ok((await box()) === (n && n.name), `Properties says so (box: ${await box()})`);
  console.log('     note: ' + (await toast()));
  await drag(0, [250, 260], [600, 260]);
  let l = await spaces(p), c = l.find((x) => x.id === n.id), st = l.find((x) => x.id === 'st');
  ok(c.path === 'Building A > 3rd Floor > 32 Oak > 3rd Floor Stair', 'dragged next door: ' + c.path);
  ok(st.path === 'Building A > 3rd Floor > 34 Oak > 3rd Floor Stair' && !c.tie && !st.tie, 'the first one is where it was, and they are two: ' + st.path);

  // tapped straight into the next address
  await fresh();
  await act('duplicate'); await tap(0, [600, 260]); q = await asked(); n = await sel();
  ok(!q && n.name === '3rd Floor Stair', 'straight next door: same name, nothing asked'); console.log('     note: ' + (await toast()));

  // two in one address: renamed only if you like, the next name filled in
  await fresh();
  await act('duplicate'); await tap(0, [250, 260]);
  const rn = p.locator('#toast .toast-btn', { hasText: 'Rename' });
  if (await rn.count()) { await rn.click(); await p.waitForTimeout(300); ok((await p.locator('#dlg-body [name="n"]').inputValue()) === '3rd Floor Stair 2', 'Rename… has the next name filled in'); await p.locator('#dlg-body [name="n"]').fill('Back Stair'); await p.keyboard.press('Enter'); await p.waitForTimeout(400); n = await sel(); ok(n.name === 'Back Stair' && (await box()) === 'Back Stair', 'renamed'); }

  // another space selected with the cursor still in the name: its own name shows; the first one isn't changed
  await fresh();
  await p.locator('#p-space-name').tap(); await p.keyboard.type('X'); await p.waitForTimeout(100);
  const typed = (await sel()).name;
  await p.evaluate(() => PE.app.select('ap')); await p.waitForTimeout(200);
  ok((await box()) === '3L', `another one selected: its name in the box (${await box()})`);
  await p.keyboard.type('Z'); await p.waitForTimeout(100);
  l = await spaces(p);
  ok(l.find((x) => x.id === 'ap').name === '3L' && l.find((x) => x.id === 'st').name === typed, 'both named right: ' + l.filter((x) => /st|ap/.test(x.id)).map((x) => x.name).join(', '));

  // onto the mechanical sheet of the same floor, the same place: the same space there; and Copy as before
  await fresh();
  await act('duplicate'); await p.evaluate(() => PE.app.goToPage(1)); await p.waitForTimeout(500); await tap(1, [325, 145]); q = await asked(); n = await sel(); l = await spaces(p); c = l.find((x) => x.id === n.id);
  ok(!q && c.page === 1 && c.name === '3rd Floor Stair' && c.tie && c.tie === l.find((x) => x.id === 'st').tie, 'on M-103, same place: connected to the one on A-103'); console.log('     note: ' + (await toast()));
  await fresh();
  await act('copy'); await tap(0, [600, 260]); n = await sel(); l = await spaces(p); c = l.find((x) => x.id === n.id);
  ok(!(await asked()) && c.name === '3rd Floor Stair' && !c.tie, 'Copy into the next address: same name, its own space'); console.log('     note: ' + (await toast()));
  await fresh();
  await act('copy'); await tap(0, [250, 260]); n = await sel(); console.log('     note: ' + (await toast())); await drag(0, [250, 260], [600, 260]); l = await spaces(p); c = l.find((x) => x.id === n.id);
  ok(c.path === 'Building A > 3rd Floor > 32 Oak > 3rd Floor Stair' && !c.tie, `Copy, then dragged next door: ${c.path}${c.tie ? ' (tied)' : ''}`); console.log('     note: ' + (await toast()));
  await p.evaluate(() => PE.app.undo()); await p.waitForTimeout(200); l = await spaces(p); c = l.find((x) => x.id === n.id); ok(c && c.tie, 'one Undo: back beside the first one, connected');
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  await b.close(); s.close();
  console.log(bad.length ? `${bad.length} FAILED` : 'ALL OK'); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
