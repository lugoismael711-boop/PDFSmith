// kinds: pc
// time: 80
// Auto Sheets: numbers and names read from the title blocks, bookmarks and links made; kept in the PDF; the sheets by discipline and floor.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => {
    const S = [['A-101.00', '1ST FLOOR PLAN'], ['A-102.00', '2ND FLOOR PLAN'], ['P-101.00', '1ST FLOOR PLUMBING PLAN'], ['E-101.00', '1ST FLOOR POWER PLAN']];
    await PE.app.openBytes(await T.pdf(S.map(([no, title], i) => ({ no, title, text: [['DRAWING NO.', 700, 40, 6], ...(i === 0 ? [['SEE P-101.00 FOR PLUMBING', 200, 400, 10]] : [])] }))), 'Auto.pdf');
  }); await t.wait(400);
  t.run(() => { PE.app.autoSheets(); }).catch(() => {});
  const apply = t.p.locator('button:visible', { hasText: '✓ Apply' }); await apply.waitFor({ timeout: 20000 }); t.ok(true, 'read, and shown to check first');
  await apply.click(); await t.p.waitForFunction(() => PE.app.state.pageLabels && PE.app.state.pageLabels.length === 4, null, { timeout: 15000 }); await t.wait(800);
  const g = await t.run(() => PE.app.sheetGroups().map((x) => [x.no, x.disc, x.fkey]));
  t.is(g.map((x) => x[0]), ['A-101.00', 'A-102.00', 'P-101.00', 'E-101.00'], 'the sheets numbered'); t.is(g.map((x) => x[1]), ['Architectural', 'Architectural', 'Plumbing', 'Electrical'], '... their disciplines'); t.is(g.map((x) => x[2]), ['F1', 'F2', 'F1', 'F1'], '... and floors');
  t.ok(await t.run(() => (PE.app.state.bookmarks || []).length > 0), 'bookmarks made');
  const links = await t.run(async () => { const b = await PE.app.buildPdf(), d = await PDFLib.PDFDocument.load(b.bytes || b), N = PDFLib.PDFName, l = d.getPages()[0].node.Annots(); let n = 0; for (let i = 0; l && i < l.size(); i++) if (String(l.lookup(i).lookup(N.of('Subtype'))) === '/Link') n++; return { n, labels: !!d.catalog.get(N.of('PageLabels')), outlines: !!d.catalog.get(N.of('Outlines')) }; });
  t.is(links, { n: 1, labels: true, outlines: true }, 'in the PDF: the link to P-101, the labels and the bookmarks');
  await t.run(() => { PE.app.goToPage(0); PE.app.setTool('select'); }); await t.wait(400); await t.click(0, [230, 208]); await t.wait(500); t.is(await t.run(() => PE.app.state.current), 2, 'a click on “SEE P-101.00” goes there');
  await t.run(() => T.again('Auto2.pdf')); t.is(await t.run(() => PE.app.sheetGroups().map((x) => x.no)), ['A-101.00', 'A-102.00', 'P-101.00', 'E-101.00'], 'saved and opened again: numbered');
});
