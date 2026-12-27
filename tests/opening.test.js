// kinds: pc ipad
// Files opened one right after another, and zoomed as one is being read: the last one is there, drawn, and nothing fails.
const { test } = require('./lib');
test(async (t) => {
  const open = (i) => t.run(async (i) => PE.app.openBytes(await T.pdf([{ no: `A-${i}01.00` }, { no: `A-${i}02.00` }, { no: `A-${i}03.00` }]), `F${i}.pdf`), i);
  const drawn = () => t.run(() => { const c = PE.app.state.pages[0].canvas, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] < 90 && d[i + 3] > 200) return true; return false; });
  for (let i = 0; i < 6; i++) await open(i);
  await t.wait(700); t.is(await t.run(() => [PE.app.state.fileName, PE.app.state.pages.length]), ['F5.pdf', 3], 'six in a row: the last one is open'); t.ok(await drawn(), '... and its sheet is drawn');
  // a slow file: its sheets are known, and aren't on the screen yet; the zoom just before it draws the sheets that are
  await t.run(() => { const P = Object.getPrototypeOf(PE.app.state.doc), was = P.getMetadata; P.getMetadata = async function () { window.slow = (window.slow || 0) + 1; await new Promise((r) => setTimeout(r, 90)); return was.call(this); }; });
  // (zoomed until the moment it's known: the sheets on the screen are drawn a little after a zoom, which is then)
  const done = open(6); await t.run(async () => { const b = ['zoom-in', 'zoom-out'].map((x) => document.querySelector(`[data-action="${x}"]`)); for (let n = 0; PE.app.state.pages[0].canvas && n < 500; n++) { b[n % 2].click(); await new Promise((r) => setTimeout(r, 4)); } }); t.ok(await t.run(() => !PE.app.state.pages[0].canvas), 'a file being read: its sheets aren\'t on the screen yet'); 
  await t.act('zoom-in'); const v = await t.p.locator('#viewer').boundingBox(); await t.p.mouse.move(v.x + v.width / 2, v.y + v.height / 2); await t.p.mouse.wheel(0, 120); await t.p.keyboard.press('Control+ArrowRight'); await t.run(() => dispatchEvent(new Event('resize')));
  t.ok(await t.run(() => !PE.app.state.pages[0].canvas), '... still not, after a zoom, a scroll, a next page and a change of size');
  await done; await t.wait(700); t.is(await t.run(() => PE.app.state.fileName), 'F6.pdf', 'zoomed meanwhile: it opens'); t.ok(await drawn(), '... and its sheet is drawn');
});
