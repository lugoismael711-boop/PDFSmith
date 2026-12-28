// kinds: pc ipad phone
// time: 60
// SketchUp models (.skp; js/skp.js, js/model.js): seen in 3D, cut, measured, and what's on screen put on a sheet at a scale.
const { test } = require('./lib'), fs = require('fs'), path = require('path');
const file = (n) => fs.readFileSync(path.join(__dirname, 'files', n));
test(async (t) => {
  const { p } = t, box = () => p.locator('#mdl-canvas').boundingBox(), B = (k) => t.press(p.locator(`[data-mdl="${k}"]`)), still = () => p.waitForFunction(() => !PE.model.view.way && !PE.model.view.raf), says = (re) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('#toast').textContent) && !document.querySelector('#toast').hidden, re.source);
  const pick = (name, buffer) => p.locator('#file-input').setInputFiles({ name, mimeType: '', buffer: Buffer.from(buffer) }), shot = async (n) => process.env.SHOT && (await still(), await t.wait(250), await p.screenshot({ path: `${process.env.SHOT}/skp-${t.kind}-${n}.png` }));
  const to = async (k) => { await p.selectOption('#mdl-view', k); await still(); }, cam = () => t.run(() => ({ ...PE.model.view.cam, on: PE.model.view.on.slice() }));
  t.ok(await t.run(() => document.querySelector('#file-input').accept.includes('.skp')), 'Open offers .skp');
  const pull = async (from, to) => { await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(...to, { steps: 8 }); await p.mouse.up(); await t.wait(60); };
  const say = (q) => p.locator(q).first().textContent();
  // with nothing else open
  await pick('House.skp', file('House.skp')); await p.waitForFunction(() => !document.querySelector('#model').hidden && PE.model.view); await still();
  t.is(await t.run(() => [document.querySelector('#mdl-name').textContent, [...document.querySelectorAll('#mdl-view option')].filter((o) => !o.hidden).map((o) => o.textContent)]), ['House.skp', ['Street', 'Plan, no roof', 'Plan (from above)', 'Front', 'Right side', 'Back', 'Left side', 'From a corner']], 'its name, its scenes and the straight-on views');
  t.ok(await t.run(() => { const v = PE.model.view, g = v.gl, c = v.canvas, px = new Uint8Array(4 * 400); v.paint(performance.now()); g.readPixels(c.width >> 1, c.height >> 1, 20, 20, g.RGBA, g.UNSIGNED_BYTE, px); return [...px].filter((x, i) => i % 4 === 0 && Math.abs(x - 236) > 8).length > 200; }), 'the house is on screen'); await shot('open');
  // turned, moved, zoomed
  let a = await cam(), b = await box(); const mid = [b.x + b.width / 2, b.y + b.height / 2];
  await pull(mid, [mid[0] + 90, mid[1] + 30]); let z = await cam(); t.ok(Math.abs(z.a - a.a) > 0.4 && Math.abs(z.p - a.p) > 0.1 && Math.abs(z.d - a.d) < 1, 'pulled: it turns');
  await B('pan'); await pull(mid, [mid[0] + 60, mid[1]]); a = z; z = await cam(); t.ok(Math.abs(z.a - a.a) < 1e-6 && Math.hypot(...z.t.map((v, i) => v - a.t[i])) > 5, 'Move: it moves and doesn’t turn'); await B('orbit');
  a = z; if (t.kind === 'pc') { await p.mouse.move(...mid); await p.mouse.wheel(0, -300); } else await t.run(([x, y]) => { const el = document.querySelector('#mdl-canvas'), go = (n, id, X) => el.dispatchEvent(new PointerEvent(n, { pointerId: id, pointerType: 'touch', clientX: X, clientY: y, bubbles: true, cancelable: true, isPrimary: id === 31 })); go('pointerdown', 31, x - 40); go('pointerdown', 32, x + 40); for (let i = 1; i <= 8; i++) { go('pointermove', 31, x - 40 - i * 5); go('pointermove', 32, x + 40 + i * 5); } go('pointerup', 31, x - 80); go('pointerup', 32, x + 80); }, mid);
  await t.wait(300); z = await cam(); t.ok(z.d < a.d * 0.85 && Math.abs(z.a - a.a) < 1e-6, `${t.kind === 'pc' ? 'the wheel' : 'two fingers'}: closer (${Math.round(a.d)} to ${Math.round(z.d)})`);
  await p.mouse.move(5, 5); await B('fit'); await still(); const fits = await t.run(() => { const v = PE.model.view, b = v.box, [W, H] = v.size, l = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => v.spot([b[k & 1 ? 3 : 0], b[k & 2 ? 4 : 1], b[k & 4 ? 5 : 2]])), X = l.map((q) => q[0]), Y = l.map((q) => q[1]); return { in: Math.min(...X) >= -1 && Math.max(...X) <= W + 1 && Math.min(...Y) >= -1 && Math.max(...Y) <= H + 1, full: Math.max((Math.max(...X) - Math.min(...X)) / W, (Math.max(...Y) - Math.min(...Y)) / H) }; }); t.ok(fits.in && fits.full > 0.6, `Fit: all of it in view, and no smaller than it needs to be (${Math.round(fits.full * 100)}% across)`);
  // its scenes and tags
  await to('s1'); z = await cam(); t.is([z.par, z.on, await t.run(() => document.querySelector('#mdl-view').previousElementSibling.textContent)], [true, [true, false, true], 'Plan, no roof'], 'a scene: its view, with its tags'); await shot('scene');
  await B('tags'); t.is(await t.run(() => [...document.querySelectorAll('#mdl-tags label')].map((l) => [l.textContent.trim(), l.querySelector('input').checked])), [['Untagged', true], ['Roof', false], ['Furniture', true]], 'its tags, ticked as they are');
  await t.press(p.locator('#mdl-tags label', { hasText: 'Furniture' })); t.is((await cam()).on, [true, false, false], 'one taken off'); await shot('tags'); await B('alltags'); t.is((await cam()).on, [true, true, true], 'All: every one on'); await B('tags'); t.ok(await t.run(() => document.querySelector('#mdl-tags').hidden), 'the list put away');
  // cut open, and measured
  await to('top'); z = await cam(); t.is([z.par, Math.round((z.p * 180) / Math.PI)], [true, -90], 'Plan: from straight above, parallel');
  await B('cut'); t.ok(/up$/.test(await say('#mdl-cut output')), `Cut: a plan, ${await say('#mdl-cut output')}`); const h0 = await say('#mdl-cut output');
  await t.run(() => { const s = document.querySelector('#mdl-at'); s.value = 800; s.dispatchEvent(new Event('input', { bubbles: true })); }); t.ok((await say('#mdl-cut output')) !== h0, `the slider moves it: ${await say('#mdl-cut output')}`); await shot('cut');
  await t.press(p.locator('[data-mdl-cut="up"]')); t.is(await t.run(() => PE.model.view.cut.how), 'up', 'Upright: a section'); await t.press(p.locator('[data-mdl-cut="off"]')); t.is(await t.run(() => [PE.model.view.cut, document.querySelector('#mdl-cut').hidden]), [null, true], 'No cut');
  await to('front'); await B('measure'); t.ok(/measure from/.test(await say('#mdl-tip')), 'Measure says what to tap');
  const ends = await t.run(() => { const v = PE.model.view, bx = v.box, r = v.canvas.getBoundingClientRect(), q = []; for (const x of [-180, 180]) { let s = null; for (const y of [-120, -121]) for (const Z of [0]) { const c = v.spot([x, y, Z]); s = s || c; } q.push([s[0] + r.left, s[1] + r.top]); } return q; });
  for (const [x, y] of ends) { await (t.kind === 'pc' ? p.mouse.click(x + 2, y - 3) : p.touchscreen.tap(x + 2, y - 3)); await t.wait(250); }
  const got = await t.run(() => { const v = PE.model.view; return v.marks.map((m) => v.long(Math.hypot(...m.a.map((q, i) => q - m.b[i])))); }); t.is(got.length, 1, `two taps: ${got}`); t.ok(/^(29|30)'-/.test(got[0] || ''), `the front is about 30 feet: ${got}`); await shot('measure');
  await B('clear'); t.is(await t.run(() => [PE.model.view.marks.length, document.querySelector('[data-mdl="clear"]').hidden]), [0, true], 'Clear takes it off'); await B('orbit');
  // a sheet of it, at a scale, in a PDF of its own
  await B('sheet'); await p.waitForFunction(() => document.querySelector('#dlg').open); const d = await t.run(() => ({ t: document.querySelector('#dlg-title').textContent, f: [...document.querySelectorAll('#dlg-body .dlg-field')].map((f) => f.textContent.slice(0, 5)), n: document.querySelector('#dlg-body input').value, s: document.querySelector('#dlg-body select').value }));
  t.is([d.t, d.n], ['Add as a sheet', 'Front'], 'Add as a sheet: named for the view'); t.is(d.s, '1" = 1\'-0"', 'the largest usual scale that fits a 36 × 24'); await shot('dialog');
  await t.press(p.locator('#dlg-ok')); await says(/Sheet 3D-1 added/); await p.waitForFunction(() => PE.app.state.fileName === 'House views.pdf' && PE.app.state.pages.length === 1);
  const s = await t.run(async () => ({ l: PE.app.state.pageLabels, w: [PE.app.state.pages[0].vp.width, PE.app.state.pages[0].vp.height], sc: (PE.app.state.scales.pages[0] || PE.app.state.scales.all).name, hid: document.querySelector('#model').hidden, txt: (await PE.app.state.pages[0].pdfPage.getTextContent()).items.map((i) => i.str).join(' ') }));
  t.is([s.l, s.w, s.sc, s.hid], [['3D-1 Front'], [2592, 1728], '1" = 1\'-0"', true], 'a sheet 3D-1, with its scale'); t.ok(/FRONT/.test(s.txt) && /House\.skp/.test(s.txt) && /SCALE: 1"/.test(s.txt), `its title: ${s.txt}`); await t.wait(900); await shot('sheet');
  // the front is 30' long: 30" on the paper, so 2160 points between its corners
  const wide = await t.run(async () => { const pg = PE.app.state.pages[0].pdfPage, vp = pg.getViewport({ scale: 0.5 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; const g = c.getContext('2d'); let best = 0; for (let y = 300; y < 780; y += 4) { const r = g.getImageData(40, y, c.width - 80, 1).data; let a = -1, z = -1; for (let x = 0; x < c.width - 80; x++) if (r[x * 4] + r[x * 4 + 1] + r[x * 4 + 2] < 690) { if (a < 0) a = x; z = x; } if (z - a > best) best = z - a; } return best * 2; });
  t.ok(Math.abs(wide - 2160) < 12, `drawn to its scale: ${wide} points across`);
  // back to the model by its tab; a second view goes in this drawing
  t.is(await say('#doctabs [data-model] .dt-go'), 'House.skp', 'the model keeps a tab'); await t.press(p.locator('#doctabs [data-model] .dt-go')); t.ok(await t.run(() => !document.querySelector('#model').hidden), 'and opens again from it');
  await to('iso'); if ((await cam()).par) await B('parallel'); await still(); await B('sheet'); await p.waitForFunction(() => document.querySelector('#dlg').open); t.ok(/perspective/.test(await say('#dlg-body')), 'in perspective: it says it can’t be measured'); await p.fill('#dlg-body input', 'Street corner'); await t.press(p.locator('#dlg-ok')); await says(/Sheet 3D-2 added/);
  await p.waitForFunction(() => PE.app.state.pages.length === 2); t.is(await t.run(() => [PE.app.state.pageLabels, PE.app.state.current, PE.app.tabs.list().length]), [['3D-1 Front', '3D-2 Street corner'], 1, 1], 'in the same drawing, after its sheets, and on screen'); await t.wait(700); await shot('sheet2');
  // keys, and closing it
  await t.press(p.locator('#doctabs [data-model] .dt-go')); if (t.kind === 'pc') { a = await cam(); await p.keyboard.press('ArrowLeft'); t.ok((await cam()).a !== a.a, 'the arrow keys turn it'); }
  await p.keyboard.press('Escape'); t.ok(await t.run(() => document.querySelector('#model').hidden), 'Esc: back to the sheets');
  await t.press(p.locator('#doctabs [data-model] .dt-x')); t.is(await t.run(() => [PE.model.tab(), document.querySelectorAll('#doctabs [data-model]').length]), [null, 0], '✕ on its tab closes it');
  // from an older SketchUp; and one that isn't a model
  await pick('House-2017.skp', file('House-2017.skp')); await p.waitForFunction(() => PE.model.tab() && PE.model.tab().name === 'House-2017.skp'); t.is(await t.run(() => PE.model.view.m.scenes.map((x) => x.name)), ['Street', 'Plan, no roof'], 'a model from SketchUp 2017 opens too'); await B('close');
  await pick('Bad.skp', Buffer.from('not a model at all')); await says(/Could not open Bad\.skp: it isn’t a SketchUp model/); t.is(await t.run(() => PE.model.tab().name), 'House-2017.skp', `not a model: ${await t.toast()}; the one open stays`);
});
