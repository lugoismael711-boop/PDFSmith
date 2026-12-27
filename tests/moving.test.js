// kinds: pc ipad
// Turning sheets, zooming, and moving past the sheet's edges.
const { test } = require('./lib');
test(async (t) => {
  await t.run(() => T.open([{ no: 'A-101.00' }, { no: 'A-102.00' }, { no: 'A-103.00' }])); await t.wait(400);
  const page = () => t.run(() => PE.app.state.current), scale = () => t.run(() => PE.app.state.scale), key = async (k) => { await t.p.keyboard.press(k); await t.wait(350); };
  t.is(await t.run(() => PE.app.state.viewMode), 'single', 'one sheet at a time to begin with');
  await key('Control+ArrowRight'); t.is(await page(), 1, 'Ctrl+→: the next sheet'); await key('Control+ArrowLeft'); t.is(await page(), 0, 'Ctrl+←: the one before'); await t.act('next-page'); t.is(await page(), 1, 'the › button'); await key('Home'); t.is(await page(), 0, 'Home'); await key('End'); t.is(await page(), 2, 'End');
  await t.act('fit-page'); const s0 = await scale(); await t.act('zoom-in'); t.ok((await scale()) > s0, 'zoom in'); await t.act('zoom-out'); await t.act('fit-width'); t.ok((await scale()) >= s0, 'fit width');
  await t.act('fit-page'); const c = await t.run(() => { const r = document.querySelector('#viewer').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await t.p.mouse.move(...c); await t.p.mouse.wheel(0, -300); await t.wait(300); t.ok((await scale()) > s0, 'the wheel zooms in this view'); t.is(await page(), 2, '... and doesn\'t turn the sheet');
  await t.run(() => PE.app.setTool('pan')); const was = await t.run(() => { const r = PE.app.state.pages[2].el.getBoundingClientRect(); return r.top; });
  await t.p.mouse.move(...c); await t.p.mouse.down(); await t.p.mouse.move(c[0], c[1] - 200, { steps: 8 }); await t.p.mouse.move(c[0], c[1] - 260, { steps: 4 }); await t.p.mouse.up(); await t.wait(500);
  const now = await t.run(() => PE.app.state.pages[2].el.getBoundingClientRect().top); t.near(now - was, -260, 12, 'dragged up: the sheet goes with the hand, past the edge too'); t.is(await page(), 2, '... still the same sheet');
  await t.act('view-mode'); await t.wait(300); t.is(await t.run(() => PE.app.state.viewMode), 'continuous', 'Continuous'); await t.run(() => PE.app.goToPage(0)); await t.wait(500); t.is(await page(), 0, 'goes to a sheet there too'); await t.act('view-mode'); t.is(await t.run(() => PE.app.state.viewMode), 'single', '... and back');
});
