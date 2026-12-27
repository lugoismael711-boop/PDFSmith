// kinds: pc ipad
// Notes and action items on a room; the room signed off, and the signed page; all kept in the PDF.
const { test } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  await third(t); await t.run(() => { T.mark('c', 0, 'cloud', [[100, 280], [160, 330]], { subject: 'Cabinets', status: 'Completed' }); PE.app.changed(); PE.app.openRoom(T.get('ap')); }); await t.wait(400);
  const text = await t.see('#completion'); t.ok(/3L/.test(text) && /Cabinets/i.test(text), 'the page of 3L, with its cabinets');
  await t.press(t.p.locator('#completion button:visible', { hasText: 'Sign off' }).first()); await t.wait(400); t.ok(await t.see('#signoff'), 'Sign off… opens'); await t.press(t.p.locator('[data-sg-role="Owner"]')); await t.p.locator('#sg-name').fill('Pat Owner');
  const r = await t.p.locator('#sg-canvas').boundingBox(); await t.p.mouse.move(r.x + 20, r.y + 40); await t.p.mouse.down(); for (let i = 0; i < 14; i++) await t.p.mouse.move(r.x + 20 + i * 10, r.y + 40 + (i % 2) * 24); await t.p.mouse.up(); await t.wait(150); await t.press(t.p.locator('[data-sg="sign"]')); await t.wait(500);
  const signs = () => t.run(() => PE.app.state.annots.flatMap((a) => a.signs || []).map((s) => s.name)); t.is(await signs(), ['Pat Owner'], 'signed'); await t.run(() => T.again('Sign.pdf')); t.is(await signs(), ['Pat Owner'], 'saved and opened again: the signature is in the PDF');
  await t.run(() => { document.querySelector('#completion').hidden = true; PE.app.openPreview('complete'); }); await t.p.waitForFunction(() => /page/.test(document.querySelector('#pp-info').textContent), null, { timeout: 25000 }); t.ok(/page/.test(await t.see('#pp-info')), 'and in the Completion report');
});
