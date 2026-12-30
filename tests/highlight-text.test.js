// kinds: pc ipad phone
// Highlight Text: a drag over words highlights them, whole ones, line by line, in their own column; saved in the PDF as a text highlight.
const { test } = require('./lib');
test(async (t) => {
  // two columns of notes side by side, a table under them, and one line of its own; what's in the PDF from another program too
  const W = 792, H = 612, y = (n) => 520 - n * 14;
  const left = ['GENERAL NOTES', 'ALL WORK SHALL CONFORM TO THE', 'CITY CODE AND THE OWNER RULES.', 'PATCH AND PAINT ALL WALLS TO', 'MATCH EXISTING FINISHES.'];
  const right = ['DEMO NOTES', 'REMOVE OLD WINDOWS AND TRIM AT', 'EVERY OPENING SHOWN DASHED.', 'CAP ALL ABANDONED PIPES.'];
  const text = [...left.map((s, k) => [s, 60, y(k)]), ...right.map((s, k) => [s, 320, y(k)])];
  text.push(['1.', 60, 400], ['PROVIDE NEW SASHES.', 84, 400], ['2.', 60, 386], ['VERIFY SIZES IN FIELD.', 84, 386]);
  [['MARK', 'SIZE', 'TYPE'], ['A', '36 x 60', 'DOUBLE HUNG'], ['B', '30 x 48', 'CASEMENT']].forEach((row, r) => row.forEach((s, c) => text.push([s, 60 + c * 110, 320 - r * 18])));
  await t.run((text) => T.open([{ no: 'A-101.00', title: 'PLAN', text }, { no: 'A-102.00' }, { no: 'A-103.00', scan: true, text: [['SCANNED NOTE HERE', 100, 400]] }]), text);
  const at = (x, yUp) => [x, H - yUp - 3];
  const use = () => t.run(() => { PE.app.select(null); PE.app.setTool('texthl'); });
  const marks = () => t.run(() => PE.app.state.annots.filter((a) => a.type === 'texthl').map((a) => ({ id: a.id, text: a.text, page: a.page, lines: a.points.length / 4, color: a.style.stroke, box: PE.geo.bbox(a.points), comment: a.comment })));
  const drag = async (a, b, page = 0) => { await use(); const was = (await marks()).length; await t.drag(page, a, b, 8); await t.wait(150); const l = await marks(); return l.length > was ? l.at(-1) : null; };
  const clear = () => t.run(() => { PE.app.state.annots = PE.app.state.annots.filter((a) => a.type !== 'texthl'); PE.app.changed(); });

  // it's a tool: on the strip at the right, in the Tools menu, and with its key
  t.ok(await t.run(() => !!document.querySelector('#strip-r [data-tool="texthl"]')), 'on the tools\' strip');
  t.ok(await t.run(() => !!document.querySelector('#menu-tools [data-tool="texthl"]') && !!document.querySelector('#menu-tools [data-tool="highlight"]')), 'in the Tools menu, with the freehand Highlighter by it');
  await t.run(() => PE.app.setTool('select')); await t.p.keyboard.press('Shift+H');
  t.is(await t.run(() => PE.app.state.tool), 'texthl', 'Shift+H picks it');

  let a = await drag(at(95, y(1)), at(145, y(1)));
  t.is([a && a.text, a && a.lines], ['WORK SHALL', 1], 'part of a line: its words, whole');
  t.ok(a && Math.abs(a.box.y - (H - y(1) - 8.6)) < 1.5 && a.box.h < 13, 'as high as the letters');
  t.is(await t.run(() => PE.app.state.tool), 'texthl', 'the tool stays on for the next');
  await clear();
  a = await drag(at(130, y(1)), at(140, y(3)));
  t.is([a && a.text, a && a.lines], ['SHALL CONFORM TO THE CITY CODE AND THE OWNER RULES. PATCH AND PAINT', 3], 'down three lines: from the first word to the last, as they read; the next column isn\'t in it');
  await clear();
  a = await drag(at(140, y(3)), at(130, y(1)));
  t.is(a && a.text, 'SHALL CONFORM TO THE CITY CODE AND THE OWNER RULES. PATCH AND PAINT', 'dragged up: the same words');
  await clear();
  a = await drag([40, H - y(1) - 3], at(340, y(4)));
  t.is(a && a.text, left.slice(1).join(' '), 'started in the margin, ended past the lines\' ends: all of them');
  await clear();
  a = await drag(at(62, 400), at(200, 386));
  t.is(a && a.text, '1. PROVIDE NEW SASHES. 2. VERIFY SIZES IN FIELD.', 'numbered notes: with their numbers');
  await clear();
  a = await drag(at(100, 400), at(200, 386));
  t.is(a && a.text, 'PROVIDE NEW SASHES. 2. VERIFY SIZES IN FIELD.', 'from the words of the first: the next one\'s number too');
  await clear();
  a = await drag(at(62, 302), at(340, 302));
  t.is(a && a.text, 'A 36 x 60 DOUBLE HUNG', 'along a table\'s row: the row');
  await clear();
  a = await drag(at(172, 320), at(200, 284));
  t.is(a && a.text, 'SIZE 36 x 60 30 x 48', 'down a table\'s column: the column');
  await clear();
  await use(); await t.click(0, at(100, y(1))); await t.wait(200);
  t.is((await marks()).map((x) => x.text), ['WORK'], 'a tap on a word: that word');

  // again over the same words: said, not done twice; longer: one highlight; undo
  await use(); await t.click(0, at(100, y(1))); await t.wait(200);
  t.ok((await marks()).length === 1 && /Highlighted already/.test(await t.toast()), 'the same word again: "Highlighted already"');
  await drag(at(70, y(1)), at(145, y(1)));
  t.is((await marks()).map((x) => x.text), ['ALL WORK SHALL'], 'more of the line over it: one highlight in its place');
  await t.p.keyboard.press('Control+z'); await t.wait(150);
  t.is((await marks()).map((x) => x.text), ['WORK'], 'Undo: as it was');
  await use(); await t.click(0, at(100, y(1))); await t.wait(200);
  await t.press(t.p.locator('#toast button').first()); await t.wait(200);
  t.is((await marks()).length, 0, 'Take it off');

  // where there are no words
  a = await drag([600, 200], [660, 230]);
  t.ok(!a && /No words there/.test(await t.toast()), 'nothing there to highlight: said');
  await t.press(t.p.locator('#toast button').first()); await t.wait(100);
  t.is(await t.run(() => PE.app.state.tool), 'highlight', '... and the freehand one is a tap away');
  await t.run(() => PE.app.goToPage ? PE.app.goToPage(2) : PE.app.setCurrent(2)); await t.wait(500);
  a = await drag([100, 206], [200, 206], 2);
  t.ok(!a && /picture/.test(await t.toast()), 'a scan: its words have to be read first, and a button does it');
  await t.run(() => PE.app.goToPage ? PE.app.goToPage(0) : PE.app.setCurrent(0)); await t.wait(400);

  // its colors and thicknesses; its words in the list and in Properties
  await use();
  // under its button: colors and thicknesses, for both highlighters; the menu stays while they're picked
  const fly = t.p.locator('#menu-fly'), but = t.p.locator('#strip-r [data-tool="texthl"]');
  const showFly = async () => { if (!(await fly.isVisible())) { await but.scrollIntoViewIfNeeded(); await t.press(but); await t.wait(150); } };
  if (t.kind === 'phone') await t.run(() => document.querySelector('#app').classList.add('show-strip'));
  await showFly();
  t.is([await fly.locator('[data-hl-color]').count(), await fly.locator('[data-hl-size]').count(), await fly.locator('[data-hl-other]').count()], [11, 4, 1], 'its button: eleven colors and any other, four thicknesses');
  await t.press(fly.locator('[data-hl-color="#3ddc47"]')); await t.press(fly.locator('[data-hl-size="0"]')); await t.wait(100);
  t.ok(await fly.isVisible() && await fly.locator('[data-hl-color="#3ddc47"].on').count() && await fly.locator('[data-hl-size="0"].on').count(), 'picked: they\'re marked, and the menu stays');
  t.is(await t.run(() => { const s = PE.app.state.toolStyles; return [s.texthl.stroke, s.texthl.band, s.highlight.stroke, s.highlight.width]; }), ['#3ddc47', 0, '#3ddc47', 6], '... for the words and for the freehand one');
  a = await drag(at(70, y(1)), at(145, y(1)));
  t.is(a && a.color, '#3ddc47', 'green');
  t.ok(a && a.box.h > 4 && a.box.h < 7 && a.box.y > H - y(1) - 4, 'thin: along the letters\' foot');
  t.ok(!(await fly.isVisible()), 'the drawing touched: the menu\'s gone');
  // the one there, picked: the same in Properties
  await t.run((id) => { PE.app.setTool('select'); PE.app.select(id); }, a.id);
  await t.run(() => document.querySelector('#p-hl [data-hl-size="3"]').click()); await t.wait(100);
  let m = (await marks()).at(-1); t.ok(m.box.h > 17 && m.box.h < 19, 'Properties: extra thick');
  await t.run(() => document.querySelector('#p-hl [data-hl-size="1"]').click()); await t.wait(100);
  m = (await marks()).at(-1); t.ok(Math.abs(m.box.y - (H - y(1) - 8.6)) < 1.5 && Math.abs(m.box.h - 11.2) < 0.2, '... medium: as high as the letters');
  await t.run(() => document.querySelector('#p-hl [data-hl-color="#ff4fa3"]').click()); await t.wait(100);
  t.is((await marks()).at(-1).color, '#ff4fa3', '... pink');
  t.ok(await t.run(() => document.querySelector('#p-stroke').closest('label').hidden), '... one place for its color');
  t.is(await t.run(() => PE.app.state.toolStyles.texthl.stroke), '#3ddc47', '... the next ones stay green');
  await t.p.keyboard.press('Control+z'); await t.wait(100);
  await clear();
  // over the same words in another thickness: in its place
  await t.run(() => { Object.assign(PE.app.state.toolStyles.texthl, { band: 1 }); }); await drag(at(70, y(1)), at(145, y(1)));
  await t.run(() => { Object.assign(PE.app.state.toolStyles.texthl, { band: 2 }); }); await drag(at(70, y(1)), at(145, y(1)));
  t.is((await marks()).map((x) => Math.round(x.box.h)), [14], 'the same words, thicker: one highlight, thicker');
  await clear();
  // freehand: as wide as its thickness
  await t.run(() => PE.app.setTool('highlight')); await t.wait(50);
  await t.run(() => document.querySelector('#p-hl [data-hl-size="3"]').click());
  await t.drag(0, [420, 300], [520, 300], 6); await t.wait(150);
  t.is(await t.run(() => PE.app.state.annots.filter((x) => x.type === 'highlight').map((x) => [x.style.stroke, x.style.width])), [['#3ddc47', 40]], 'freehand: extra thick, the same green');
  await t.run(() => { PE.app.state.annots = PE.app.state.annots.filter((x) => x.type !== 'highlight'); PE.app.changed(); });
  // any other color
  await use();
  await t.run(() => { const c = document.querySelector('#p-hl [data-hl-other]'); c.value = '#76ff03'; c.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#p-hl [data-hl-size="1"]').click(); });
  a = await drag(at(70, y(1)), at(145, y(1)));
  t.is(a && a.color, '#76ff03', 'any other color');
  t.ok(await t.run(() => document.querySelector('#p-width').closest('label').hidden), 'no line width to set: it\'s as high as its line');
  await t.run((id) => { PE.app.setTool('select'); PE.app.select(id); }, a.id); await t.wait(100);
  t.is(await t.run(() => document.querySelector('#p-text').value), 'ALL WORK SHALL', 'picked: its words are in Properties');
  t.ok(await t.run(() => /ALL WORK SHALL/.test(document.querySelector('#markup-table').textContent)), '... and in the Markups list');

  // in the PDF
  const b = await drag(at(330, y(1)), at(400, y(3)));
  const pdf = await t.run(async () => {
    const f = await PE.app.buildPdf(), d = await PDFLib.PDFDocument.load(f.bytes || f), N = PDFLib.PDFName, out = [];
    const l = d.getPages()[0].node.Annots();
    for (let k = 0; k < l.size(); k++) { const x = l.lookup(k), v = (n) => x.lookup(N.of(n)); if (String(v('Subtype')) === '/Highlight') out.push({ quads: v('QuadPoints').asArray().map((q) => q.asNumber()), says: v('Contents').decodeText(), look: !!v('AP') }); }
    return out;
  });
  t.is(pdf.map((x) => [x.quads.length, x.look]), [[8, true], [24, true]], 'in the PDF: text highlights, four corners for each line');
  t.is(pdf[0].says, 'ALL WORK SHALL', '... saying the words');
  t.ok(pdf[0].quads[0] < pdf[0].quads[2] && pdf[0].quads[1] > pdf[0].quads[5] && Math.abs(pdf[0].quads[1] - pdf[0].quads[3]) < 0.1, '... top left, top right, bottom left, bottom right');
  const was = await marks();
  await t.run(() => T.again()); await t.wait(300);
  const now = await marks();
  t.is(now.map((x) => [x.text, x.lines, x.color, x.comment]), was.map((x) => [x.text, x.lines, x.color, x.comment]), 'opened again: the same');
  t.ok(now.every((x, k) => Math.abs(x.box.x - was[k].box.x) < 0.1 && Math.abs(x.box.y - was[k].box.y) < 0.1), '... where they were');

  // another program's: comes in as one of these, and goes back as it was; one that doesn't say where stays as it is
  await t.run(async () => {
    const d = await PDFLib.PDFDocument.load(await T.pdf([{ no: 'A-101.00', text: [['HELLO THERE', 60, 500]] }])), g = d.getPages()[0], c = d.context;
    const put = (o) => g.node.addAnnot(c.register(c.obj({ Type: 'Annot', Rect: [60, 497, 130, 510], C: [1, 1, 0], CA: 0.5, F: 4, ...o })));
    put({ Subtype: 'Highlight', QuadPoints: [60, 510, 130, 510, 60, 497, 130, 497], Contents: PDFLib.PDFString.of('see this'), NM: PDFLib.PDFString.of('other-1') });
    put({ Subtype: 'Highlight', NM: PDFLib.PDFString.of('other-2') });
    await PE.app.openBytes(await d.save(), 'Other.pdf');
  });
  await t.wait(500);
  t.is((await marks()).map((x) => [x.id, x.lines, x.color, x.comment]), [['other-1', 1, '#ffff00', 'see this']], 'another program\'s highlight: one of these');
  const back = await t.run(async () => { const f = await PE.app.buildPdf(), d = await PDFLib.PDFDocument.load(f.bytes || f), N = PDFLib.PDFName, l = d.getPages()[0].node.Annots(), o = []; for (let k = 0; k < l.size(); k++) { const q = l.lookup(k).lookup(N.of('QuadPoints')); o.push(q ? q.size() : 0); } return o.sort(); });
  t.is(back, [0, 8], '... saved: both still there');

  // turned lettering, and a sheet turned
  await t.run(async () => {
    const d = await PDFLib.PDFDocument.create(), f = await d.embedFont('Helvetica');
    const g = d.addPage([792, 612]);
    ['RISER DIAGRAM SHOWN', 'FOR REFERENCE ONLY'].forEach((s, k) => g.drawText(s, { x: 300 + k * 14, y: 200, size: 10, font: f, rotate: PDFLib.degrees(90) }));
    const h = d.addPage([612, 792]); h.setRotation(PDFLib.degrees(90));
    h.drawText('PLAN NORTH IS UP', { x: 200, y: 300, size: 10, font: f, rotate: PDFLib.degrees(90) });
    await PE.app.openBytes(await d.save(), 'Turned.pdf');
  });
  await t.wait(400);
  a = await drag([297, 612 - 235], [311, 612 - 240]);
  t.is(a && a.text, 'DIAGRAM SHOWN FOR REFERENCE', 'lettering up the sheet: line by line as it reads');
  t.ok(a && a.box.h > a.box.w, '... the highlight along it');

  // like any markup: turned with its sheet, moved, erased, flattened and brought back
  await t.run(() => T.open([{ no: 'A-101.00', text: [['NOTE ONE IS HERE', 60, 500], ['AND IT GOES ON', 60, 487]] }, { no: 'A-102.00' }]));
  if (t.kind === 'pc') a = await drag([62, 109], [150, 122]);
  else {
    // (a finger, on a tablet with no Pencil about)
    await use();
    const cdp = await t.c.newCDPSession(t.p), touch = async (type, q) => { const [x, y] = q ? await t.at(0, q) : []; await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x, y }] : [] }); await t.wait(30); };
    await touch('touchStart', [62, 109]); for (let k = 1; k < 7; k++) await touch('touchMove', [62 + k * 14, 109 + k * 2.2]); await touch('touchEnd'); await t.wait(200);
    a = (await marks()).at(-1);
  }
  t.is(a && a.text, 'NOTE ONE IS HERE AND IT GOES ON', t.kind === 'pc' ? 'two lines' : 'with a finger: two lines');
  await t.act('rotate-cw'); await t.wait(500);
  let c = (await marks())[0]; t.ok(c.box.h > 90 && c.box.w < 30, 'the sheet turned: it turns with it');
  await t.act('rotate-ccw'); await t.wait(500);
  c = (await marks())[0]; t.ok(Math.abs(c.box.x - a.box.x) < 0.1 && Math.abs(c.box.y - a.box.y) < 0.1, 'turned back: where it was');
  await t.run(() => { PE.app.setTool('select'); PE.app.select(null); }); await t.drag(0, [80, 109], [90, 159], 6); await t.wait(150);
  t.near((await marks())[0].box.y - a.box.y, 50, 2, 'dragged: it moves'); await t.p.keyboard.press('Control+z'); await t.wait(150);
  await t.run(() => PE.app.setTool('eraser')); await t.click(0, [80, 109]); await t.wait(150);
  t.is((await marks()).length, 0, 'the eraser takes it off'); await t.p.keyboard.press('Control+z'); await t.wait(150);
  await t.run(() => PE.app.flattenMarkups([PE.app.state.annots[0]], true)); await t.p.waitForFunction(() => !PE.app.state.annots.length); await t.wait(900);
  t.is((await t.saved()).length, 0, 'flattened: part of the drawing');
  await t.run(() => PE.app.unflattenOps(PE.app.state.flattened || [])); await t.wait(900);
  t.is((await marks()).map((x) => x.text), ['NOTE ONE IS HERE AND IT GOES ON'], 'unflattened: back, with its words');
});
