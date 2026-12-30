// kinds: pc ipad phone
// Select Text: words picked off the sheet with a drag, copied, and pasted anywhere (a sheet too: as a text box).
const { test } = require('./lib');
test(async (t) => {
  await t.c.grantPermissions(['clipboard-read', 'clipboard-write']);
  const H = 612, y = (n) => 520 - n * 14, at = (x, yUp) => [x, H - yUp - 3];
  const text = [['GENERAL NOTES', 60, y(0), 13], ['1.', 60, y(1)], ['ALL WORK SHALL CONFORM TO THE', 78, y(1)], ['CITY CODE AND THE OWNER RULES.', 78, y(2)], ['2.', 60, y(3)], ['PATCH ALL WALLS.', 78, y(3)], ['DEMO NOTES', 330, y(1)]];
  [['MARK', 'SIZE', 'TYPE'], ['A', '36 x 60', 'DOUBLE HUNG'], ['B', '30 x 48', 'CASEMENT']].forEach((row, r) => row.forEach((s, c) => text.push([s, 60 + c * 110, 320 - r * 20])));
  await t.run((text) => T.open([{ no: 'A-101.00', title: 'PLAN', text }, { no: 'A-102.00' }, { no: 'A-103.00', scan: true, text: [['SCANNED NOTE HERE', 100, 400]] }]), text);
  const bar = t.p.locator('.word-bar'), clip = () => t.run(() => navigator.clipboard.readText()), n = () => t.run(() => PE.app.state.annots.length);
  const drag = async (a, b, page = 0) => { await t.drag(page, a, b, 8); await t.wait(200); };
  const copied = async (a, b) => { await drag(a, b); await t.press(bar.locator('[data-word="copy"]')); await t.wait(200); return clip(); };

  // on the bar at the bottom, after Select Multiple
  const b = t.p.locator('.statusbar [data-tool="seltext"]');
  t.is(await b.evaluate((x) => x.previousElementSibling.dataset.tool), 'selectbox', 'on the bar at the bottom, after Select Multiple');
  t.is(await t.p.locator('.statusbar [data-tool="texthl"]').count(), 0, '... where Highlight Text was: that one\'s on the right');
  await b.scrollIntoViewIfNeeded(); await t.press(b); await t.wait(100);
  t.is(await t.run(() => PE.app.state.tool), 'seltext', 'a tap picks it');
  await t.run(() => PE.app.setTool('select')); await t.p.keyboard.press('Shift+T');
  t.is(await t.run(() => PE.app.state.tool), 'seltext', '... or Shift+T');

  // words picked: nothing's put on the sheet; Copy beside them
  await drag(at(110, y(1)), at(150, y(2)));
  t.ok(await bar.isVisible() && await t.run(() => !!document.querySelector('.word-sel path')), 'words picked: lit up, with Copy beside them');
  t.is(await n(), 0, '... nothing\'s drawn on the sheet');
  const r = await bar.boundingBox(), v = await t.run(() => { const x = document.querySelector('#viewer').getBoundingClientRect(); return [x.left, x.top, x.right, x.bottom]; });
  t.ok(r.x >= v[0] && r.y >= v[1] && r.x + r.width <= v[2] && r.y + r.height <= v[3], '... inside the window');
  await t.press(bar.locator('[data-word="copy"]')); await t.wait(200);
  t.is(await clip(), 'WORK SHALL CONFORM TO THE CITY CODE AND', 'Copy: the words, a note\'s lines run on');
  t.ok(/Copied/.test(await t.toast()) && !(await bar.isVisible()) && await t.run(() => !!document.querySelector('.word-sel')), '... it says so, and the bar\'s out of the way');
  t.is(await copied(at(62, y(0)), at(180, y(3))), 'GENERAL NOTES\n1. ALL WORK SHALL CONFORM TO THE CITY CODE AND THE OWNER RULES.\n2. PATCH ALL WALLS.', 'a heading and two notes: a line each; the next column isn\'t in it');
  t.is(await copied(at(62, 300), at(345, 300)), 'A\t36 x 60\tDOUBLE HUNG', 'a table\'s row: a tab between its cells, for Excel');
  t.is(await copied(at(172, 320), at(200, 280)), 'SIZE\n36 x 60\n30 x 48', 'a table\'s column: a line each');
  await t.click(0, at(100, y(3))); await t.wait(200);
  await t.p.keyboard.press('Control+c'); await t.wait(200);
  t.is(await clip(), 'PATCH', 'a tap picks one word; Ctrl+C copies it');
  await t.click(0, [600, 420]); await t.wait(200);
  t.ok(await t.run(() => !document.querySelector('.word-sel')), 'a tap beside the words: none picked');

  // in a note, and on the sheet
  await copied(at(80, y(3)), at(180, y(3)));
  await t.run(() => { const f = document.createElement('textarea'); f.id = 'my-note'; f.style.cssText = 'position:fixed;left:0;top:0;z-index:9999'; document.body.append(f); f.focus(); });
  await t.p.keyboard.press('Control+v'); await t.wait(100);
  t.is(await t.p.locator('#my-note').inputValue(), 'PATCH ALL WALLS.', 'pasted in a note: the words');
  await t.run(() => document.querySelector('#my-note').remove());
  await copied(at(80, y(3)), at(180, y(3)));
  await t.press(t.p.locator('#toast button').first()); await t.wait(200);
  await t.click(0, [420, 300]); await t.wait(300);
  const box = await t.run(() => PE.app.state.annots.map((a) => ({ type: a.type, text: a.text, b: PE.geo.bbox(a.points) })));
  t.is(box.map((x) => [x.type, x.text]), [['text', 'PATCH ALL WALLS.']], 'Put it on the drawing, then a tap: a text box that says it');
  t.ok(box[0].b.x < 420 && box[0].b.x + box[0].b.w > 420 && box[0].b.w < 200 && box[0].b.h < 40, '... there, as big as its words');
  t.ok(await t.run(() => !document.querySelector('.word-sel')), '... and the words aren\'t picked any more');

  // Highlight, beside Copy; Esc; another tool; the sheet turned
  await t.run(() => PE.app.setTool('seltext')); await drag(at(80, y(1)), at(150, y(1)));
  await t.press(bar.locator('[data-word="mark"]')); await t.wait(200);
  t.is(await t.run(() => PE.app.state.annots.filter((a) => a.type === 'texthl').map((a) => a.text)), ['ALL WORK SHALL'], 'Highlight: the words picked, highlighted');
  await drag(at(80, y(1)), at(150, y(1))); await t.p.keyboard.press('Escape'); await t.wait(100);
  t.ok(!(await bar.isVisible()) && await t.run(() => PE.app.state.tool === 'seltext'), 'Esc: none picked, the tool still on');
  await drag(at(80, y(1)), at(150, y(1))); await t.act('rotate-cw'); await t.wait(500);
  t.ok(!(await bar.isVisible()) && await t.run(() => !document.querySelector('.word-sel')), 'the sheet turned: nothing left lit where the words were');
  await t.act('rotate-ccw'); await t.wait(500);
  await drag(at(80, y(1)), at(150, y(1))); await t.run(() => PE.app.setTool('pan')); await t.wait(100);
  t.ok(!(await bar.isVisible()), 'another tool: none picked');

  // a scan
  await t.run(() => { PE.app.goToPage(2); PE.app.setTool('seltext'); }); await t.wait(500);
  await drag([100, 206], [200, 206], 2);
  t.ok(/picture/.test(await t.toast()), 'a scan: its words have to be read first');
});
