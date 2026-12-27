// Several at once: an apartment with its room, put down beside, dragged next door; copied the same way; on the next floor's sheet.
const { serve, ipad } = require('./lib'), { make, at, spaces } = require('./sets');
(async () => {
  const s = await serve(), bad = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad.push(m); };
  const { b, p, errors } = await ipad(s.address().port, { hasTouch: false, userAgent: undefined, viewport: { width: 1400, height: 900 } }); // a PC, with a mouse
  const click = async (page, q) => { const [x, y] = await at(p, page, q); await p.mouse.click(x, y); await p.waitForTimeout(700); };
  const drag = async (page, q, r) => { const [x, y] = await at(p, page, q), [X, Y] = await at(p, page, r); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move((x + X) / 2, (y + Y) / 2, { steps: 5 }); await p.mouse.move(X, Y, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(500); };
  const asked = () => p.evaluate(() => (document.querySelector('#dlg').open ? document.querySelector('#dlg-title').textContent : ''));
  const toast = () => p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
  const fresh = async () => {
    await make(p);
    await p.evaluate(() => {
      const S = PE.app.state, box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], st = S.annots.find((a) => a.id === 'st');
      S.annots.push({ ...JSON.parse(JSON.stringify(st)), id: 'ki', points: box(100, 280, 60, 60), space: { name: 'Kitchen', tier: 4 } });
      for (const [id, n, t, q] of [['b2', 'Building A', 0, box(60, 60, 640, 420)], ['f2', '4th Floor', 1, box(62, 62, 636, 416)], ['x2', '34 Oak', 2, box(70, 80, 300, 380)]]) S.annots.push({ ...JSON.parse(JSON.stringify(st)), id, page: 2, points: q, space: { name: n, tier: t } });
      PE.app.changed(); PE.app.selectMany(['ap', 'ki'], true);
    });
    await p.waitForTimeout(300);
  };
  const newer = async (had) => (await spaces(p)).filter((x) => !had.includes(x.id)), ids = async () => (await spaces(p)).map((x) => x.id);

  await fresh(); let had = await ids(), up0 = await p.evaluate(() => PE.app.state.undo.length);
  await p.keyboard.press('Control+d'); await p.waitForTimeout(300); await click(0, [260, 350]);
  let q = await asked(), n = await newer(had);
  ok(!q && n.length === 2, 'two duplicated beside: nothing asked ' + q); ok(n.map((x) => x.name).sort().join() === '3L,Kitchen', 'names kept: ' + n.map((x) => x.name)); console.log('     note: ' + (await toast()));
  await drag(0, [225, 330], [535, 330]); n = await newer(had);
  ok(n.every((x) => x.path.startsWith('Building A > 3rd Floor > 32 Oak > 3L')) && n.every((x) => !x.tie), 'dragged next door: ' + n.map((x) => x.path).join(' | '));
  const rows = await p.evaluate(() => new Set(PE.app.state.annots.filter((a) => a.type === 'space' && a.space.name === 'Kitchen').map((a) => PE.app.spacePath(a).map((x) => x.name).join('>'))).size); ok(rows === 2, 'two Kitchens, each in its own 3L');

  await fresh(); had = await ids();
  await p.keyboard.press('Control+c'); await p.waitForTimeout(300); { const [x, y] = await at(p, 0, [260, 350]); await p.mouse.move(x, y); await p.waitForTimeout(100); await p.keyboard.press('Control+v'); await p.waitForTimeout(900); } n = await newer(had);
  ok(!(await asked()) && n.length === 2 && n.every((x) => x.tie), 'two copied beside: the same spaces'); console.log('     note: ' + (await toast()));
  await drag(0, [225, 330], [535, 330]); n = await newer(had); console.log('     note: ' + (await toast()));
  ok(n.every((x) => x.path.startsWith('Building A > 3rd Floor > 32 Oak > 3L') && !x.tie), 'dragged next door: their own: ' + n.map((x) => x.path + (x.tie ? ' (tied)' : '')).join(' | '));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300); n = await newer(had); ok(n.length === 2 && n.every((x) => x.tie), 'Undo: connected again');

  // the next floor's sheet: its own names, as before
  await fresh(); had = await ids();
  await p.keyboard.press('Control+d'); await p.evaluate(() => PE.app.goToPage(2)); await p.waitForTimeout(500); await click(2, [200, 330]); n = await newer(had); q = await asked();
  ok(!q && n.length === 2 && n.every((x) => x.page === 2 && x.path.startsWith('Building A > 4th Floor > 34 Oak')) , 'on the 4th floor: ' + n.map((x) => x.path).join(' | ')); console.log('     note: ' + (await toast()));
  // the mechanical sheet of the same floor, same place: the same spaces
  await fresh(); had = await ids();
  await p.keyboard.press('Control+d'); await p.evaluate(() => PE.app.goToPage(1)); await p.waitForTimeout(500); await click(1, [145, 325]); n = await newer(had); q = await asked();
  ok(!q && n.length === 2 && n.every((x) => x.tie), 'on M-103, the same place: connected ' + n.map((x) => x.path).join(' | ')); console.log('     note: ' + (await toast()));
  // an outline moved long after it was copied stays connected (a detail of the room, moved about)
  await fresh(); had = await ids();
  await p.evaluate(() => PE.app.select('st')); await p.keyboard.press('Control+c'); await p.waitForTimeout(200); { const [x, y] = await at(p, 0, [250, 420]); await p.mouse.move(x, y); await p.waitForTimeout(100); await p.keyboard.press('Control+v'); await p.waitForTimeout(900); } n = await newer(had);
  await p.evaluate(() => PE.app.select(null)); await p.evaluate((id) => PE.app.select(id), n[0].id); await p.waitForTimeout(200); await drag(0, [250, 420], [600, 420]); n = await newer(had);
  ok(n[0].tie, 'picked up again later and moved: still connected');
  // saved and opened again
  await p.evaluate(async () => { const by = await PE.app.buildPdf(); await PE.app.openBytes(by.bytes || by, 'Again.pdf'); }).catch((e) => console.log('note ' + e.message.slice(0, 120))); await p.waitForTimeout(800);
  ok((await spaces(p)).filter((x) => x.name === '3rd Floor Stair').length === 2, 'saved and opened: both there');
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  await b.close(); s.close();
  console.log(bad.length ? `${bad.length} FAILED` : 'ALL OK'); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
