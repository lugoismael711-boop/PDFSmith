// The writing pad: Keyboard shows the app's, again (or its own key) hides it; the cursor stays; Apple's never comes in between.
const { serve, ipad } = require('./lib'), { make, at } = require('./sets');
(async () => {
  const s = await serve(), bad = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad.push(m); };
  const { b, p, errors } = await ipad(s.address().port, { before: () => {
    localStorage.setItem('pe:osk', 'true'); window.apple = [];
    for (const k of ['setAttribute', 'removeAttribute']) { const was = Element.prototype[k]; Element.prototype[k] = function (n, ...r) { const v = was.call(this, n, ...r); if (n === 'inputmode' && document.activeElement === this && this.getAttribute('inputmode') !== 'none') apple.push(k + ' ' + this.id); return v; }; }
  } });
  await make(p);
  await p.evaluate(() => PE.app.setTool('write')); await p.waitForTimeout(200);
  const [x, y] = await at(p, 0, [560, 300]); await p.touchscreen.tap(x, y); await p.waitForTimeout(900);
  const open = await p.evaluate(() => { const n = document.querySelector('#hw'); return !!n && !n.hidden; });
  if (!open) ok(false, 'the pad opens');
  else {
    const osk = () => p.evaluate(() => { const k = document.getElementById('osk'); return !!k && !k.hidden; }), cur = () => p.evaluate(() => document.activeElement.id);
    await p.evaluate(() => { if (document.querySelector('#hw-text').hidden) [...document.querySelectorAll('#hw-mode button')].find((x) => /text/i.test(x.textContent + x.outerHTML)).click(); }); await p.waitForTimeout(500);
    if (await osk()) { await p.locator('#hw-kbd').tap(); await p.waitForTimeout(900); }
    ok(!(await osk()), 'pad: no keyboard'); await p.evaluate(() => apple.splice(0));
    await p.locator('#hw-kbd').tap(); await p.waitForTimeout(1200); ok(await osk(), 'pad: Keyboard shows the app\'s');
    await p.evaluate(() => apple.splice(0));
    const r = await p.locator('#osk [data-k="hide"]:visible').last().boundingBox(); await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p.waitForTimeout(1200);
    const a = await p.evaluate(() => apple.splice(0));
    ok(!(await osk()) && !a.length, 'pad: put away with its own key, Apple\'s doesn\'t come ' + a.join(', ')); ok((await cur()) === 'hw-text', 'pad: the cursor stays (' + (await cur()) + ')');
    ok((await p.locator('#hw-kbd').getAttribute('aria-pressed')) === 'false', 'pad: its Keyboard button is off');
  }
  ok(!errors.length, 'no errors ' + errors.join(' | '));
  await b.close(); s.close(); console.log(bad.length ? `${bad.length} FAILED` : 'ALL OK'); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
