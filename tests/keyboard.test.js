// The app's keyboard put away: no other comes in its place, the box is let go of, and a tap in it brings the app's back.
const { serve, ipad } = require('./lib'), { make } = require('./sets');
(async () => {
  const s = await serve(), bad = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad.push(m); };
  const { b, p, errors } = await ipad(s.address().port, { before: () => {
    localStorage.setItem('pe:osk', 'true');
    // the iPad's own keyboard comes up when a box that has the cursor stops saying "none"
    window.apple = [];
    const box = (n) => n && /^(INPUT|TEXTAREA)$/.test(n.tagName) && !/^(checkbox|radio|color|range|file|button)$/.test(n.type), see = (n, why) => { if (box(n) && document.activeElement === n && n.getAttribute('inputmode') !== 'none' && !n.readOnly) apple.push(`${why} ${n.id || n.name || n.className}`); };
    for (const k of ['setAttribute', 'removeAttribute']) { const was = Element.prototype[k]; Element.prototype[k] = function (n, ...r) { const v = was.call(this, n, ...r); if (n === 'inputmode') see(this, k); return v; }; }
    const f = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function (...r) { const v = f.apply(this, r); see(this, 'focus'); return v; };
  } });
  const osk = () => p.evaluate(() => { const k = document.getElementById('osk'); return !!k && !k.hidden; });
  const on = () => p.evaluate(() => { const n = document.activeElement; return n === document.body || n.tagName === 'DIALOG' ? '' : n.id || n.name || n.className || n.tagName; });
  const apple = () => p.evaluate(() => apple.splice(0));
  const key = async (k) => { const r = await p.locator(`#osk [data-k="${k}"]:visible`).last().boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(60); };
  const away = async (what) => { await apple(); await key('hide'); await p.waitForTimeout(1000); const a = await apple(); ok(!(await osk()), `${what}: the app's keyboard is away`); ok(!a.length, `${what}: Apple's doesn't come${a.length ? ' — ' + a.join(', ') : ''}`); };

  await make(p);
  await p.evaluate(() => { PE.app.select('st'); PE.app.activateTab('props'); });
  await p.waitForTimeout(400);
  const name = p.locator('#p-space-name');
  await name.scrollIntoViewIfNeeded();
  await name.tap();
  await p.waitForTimeout(300);
  ok(await osk(), 'Space name: the app\'s keyboard comes');
  await away('Space name');
  ok((await on()) === '', 'Space name: the box is let go of (' + (await on()) + ')');
  ok(await p.evaluate(() => document.querySelector('.kbd-chip').hidden || !document.querySelector('.kbd-chip').matches(':popover-open')), 'no Full keyboard button left over');
  await name.tap(); await p.waitForTimeout(300);
  ok(await osk(), 'tapped again: the app\'s keyboard is back');
  await p.evaluate(() => { const n = document.querySelector('#p-space-name'); n.setSelectionRange(n.value.length, n.value.length); });
  for (const k of ['num', '2']) await key(k);
  await away('typed in');
  ok((await p.evaluate(() => PE.app.state.annots.find((a) => a.id === 'st').space.name)) === '3rd Floor Stair2', 'what was typed is kept');
  ok((await p.evaluate(() => document.querySelector('#p-space-name').hasAttribute('inputmode'))) === false, 'the box is as it was');

  // from one box straight to another
  const two = p.locator('#p-font');
  await name.tap(); await p.waitForTimeout(300); await apple();
  await two.scrollIntoViewIfNeeded(); await two.tap(); await p.waitForTimeout(400);
  let a = await apple();
  ok((await osk()) && (await on()) === 'p-font' && !a.length, 'to the next box: the app\'s keyboard goes along, Apple\'s never comes' + (a.length ? ' — ' + a.join(', ') : ''));
  await away('Font size');

  // a dialog's box
  await p.evaluate(() => { window.dlgDone = 0; document.querySelector('#toast').hidden = true; });
  await p.evaluate(() => PE.app.goToPage(0));
  await p.keyboard.press('Control+f').catch(() => {});
  await p.waitForTimeout(500);
  if (await p.locator('#find-input').isVisible()) {
    await p.locator('#find-input').tap(); await p.waitForTimeout(900);
    if (await osk()) {
      for (const k of ['a']) await key(k);
      await apple(); await key('enter'); await p.waitForTimeout(900); a = await apple();
      ok(!(await osk()) && !a.length, 'Find: return puts it away, Apple\'s doesn\'t come' + (a.length ? ' — ' + a.join(', ') : ''));
    } else console.log('note  Find: no app keyboard (a real key was just used)');
  }
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  await b.close(); s.close();
  console.log(bad.length ? `${bad.length} FAILED` : 'ALL OK'); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
