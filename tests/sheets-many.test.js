// kinds: pc ipad phone
// time: 90
// Several sheets at once: ticked in the Pages list, then deleted (and back with Undo), moved, copied to another PDF, exported to one of their own.
const { test } = require('./lib');
test(async (t) => {
  t.p.on('dialog', (d) => d.accept().catch(() => {}));
  const put = async (name, nos) => { const buffer = Buffer.from(await t.run(async (l) => [...(await T.pdf(l.map((no) => ({ no }))))], nos)); await t.p.locator('#file-input').setInputFiles({ name, mimeType: 'application/pdf', buffer }); await t.p.waitForFunction((n) => PE.app.state.fileName === n && PE.app.state.pages.length, name); await t.wait(500); };
  const shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  const now = () => t.run(() => ({ n: PE.app.state.pages.length, labels: (PE.app.state.pageLabels || []).map((x) => String(x).split(' ')[0]), marks: PE.app.state.annots.filter((a) => a.type !== 'space').map((a) => `${a.page}:${a.text || a.type}`).sort(), spaces: PE.app.state.annots.filter((a) => a.type === 'space').map((a) => `${a.page}:${a.space.name}`).sort() }));
  const press = (sel) => t.press(t.p.locator(sel).first());
  const pages = (n) => t.p.waitForFunction((n) => PE.app.state.pages.length === n, n);

  await put('Set.pdf', ['A-101.00', 'A-102.00', 'A-103.00', 'A-104.00', 'A-105.00']);
  await t.run(() => {
    const S = PE.app.state;
    S.pageLabels = ['A-101 FIRST', 'A-102 SECOND', 'A-103 THIRD', 'A-104 FOURTH', 'A-105 FIFTH']; S.labelsEdited = true;
    for (let i = 0; i < 5; i++) T.mark('m' + i, i, 'rect', [[100, 100], [150, 150]], { text: 'on ' + (i + 1) });
    T.space('s1', 1, '34 Oak', 1, [60, 60, 300, 300]); T.space('s3', 3, '34 Oak', 1, [60, 60, 300, 300]);
    S.scales.pages[3] = { ...PE.geo.SCALE_PRESETS[3] };
    PE.app.changed(); PE.app.activateTab('pages');
  });
  const was = await now();
  await t.wait(300);
  await press('.panel .tstrip [data-action="pick-sheets"]'); await t.wait(200);
  t.ok(await t.run(() => !document.querySelector('.pg-pick').hidden), 'Select: the bar with what can be done');
  await press('.thumb[data-page="1"]'); await press('.thumb[data-page="2"]'); await t.wait(150);
  t.is(await t.run(() => [document.querySelector('.pg-pick b').textContent, document.querySelectorAll('.thumb.ticked').length, PE.app.state.current]), ['2 selected', 2, 0], 'two ticked, and the drawing stays where it is');
  await shot('p1');

  // deleted, and back
  await press('.pg-pick [data-pick-do="delete"]'); await pages(3); await t.wait(400);
  t.is(await now(), { n: 3, labels: ['A-101', 'A-104', 'A-105'], marks: ['0:on 1', '1:on 4', '2:on 5'], spaces: ['1:34 Oak'] }, 'deleted: the others keep their markups, spaces and names');
  t.is(await t.run(() => Object.entries(PE.app.state.scales.pages).map(([p]) => p)), ['1'], '... and their scale');
  t.ok(/A-102 and A-103 deleted/.test(await t.toast()), `it says which (${await t.toast()})`);
  await t.run(() => PE.app.undo()); await pages(5); await t.wait(400);
  t.is(await now(), was, 'Undo: all of it back');

  // exported to a PDF of its own
  await t.run(() => { window.showSaveFilePicker = async () => ({ name: 'Two.pdf', createWritable: async () => ({ write: async (b) => { window.outPdf = new Uint8Array(await b.arrayBuffer()); }, close: async () => {} }), getFile: async () => new File([window.outPdf], 'Two.pdf'), queryPermission: async () => 'granted' }); });
  await press('.panel .tstrip [data-action="pick-sheets"]'); await press('.thumb[data-page="1"]'); await press('.thumb[data-page="3"]');
  await press('.pg-pick [data-pick-do="export"]'); await t.p.waitForFunction(() => window.outPdf); await t.wait(400);
  const out = await t.run(async () => { const d = await PDFLib.PDFDocument.load(window.outPdf); return { n: d.getPageCount(), size: window.outPdf.length }; });
  t.is(out.n, 2, 'Export: a PDF of the two sheets');
  t.ok(await t.run(() => document.querySelector('.pg-pick').hidden), '... and the picking is done');
  t.is((await now()).n, 5, '... this one is as it was');
  const file = Buffer.from(await t.run(() => [...window.outPdf]));
  await t.p.locator('#file-input').setInputFiles({ name: 'Two.pdf', mimeType: 'application/pdf', buffer: file }); await t.p.waitForFunction(() => PE.app.state.fileName === 'Two.pdf' && PE.app.state.pages.length === 2); await t.wait(700);
  t.is(await now(), { n: 2, labels: ['A-102', 'A-104'], marks: ['0:on 2', '1:on 4'], spaces: ['0:34 Oak', '1:34 Oak'] }, 'opened: its markups, spaces and names');
  t.is(await t.run(() => [PE.app.state.annots.filter((a) => a.type === 'rect').length, PE.app.state.scales.pages[1].name]), [2, '1/8" = 1\'-0"'], '... each once, with the scale');

  // no window to ask where to (an iPad, Firefox): handed over as a file
  await t.run(() => { delete window.showSaveFilePicker; window.showSaveFilePicker = undefined; navigator.canShare = undefined; });
  const dl = await t.download(() => t.run(() => { PE.app.sheets.export([0]); })); t.is([dl.name, dl.bytes.subarray(0, 5).toString()], ['Two - A-102.pdf', '%PDF-'], 'without a save window: a file, named after its sheet'); await t.wait(400);

  // copied from the one, pasted into the other
  await put('Other.pdf', ['M-101.00', 'M-102.00']);
  await t.run(() => { T.mark('m1', 0, 'rect', [[10, 10], [50, 50]], { text: 'its own' }); PE.app.changed(); PE.app.tabs.show(0); });
  await t.p.waitForFunction(() => PE.app.state.fileName === 'Set.pdf' && PE.app.state.pages.length === 5); await t.wait(500);
  await t.run(() => PE.app.activateTab('pages')); await t.wait(200);
  await press('.panel .tstrip [data-action="pick-sheets"]'); await press('.thumb[data-page="1"]'); await press('.thumb[data-page="3"]');
  await press('.pg-pick [data-pick-do="copy"]'); await t.p.waitForFunction(() => /copied/.test(document.querySelector('#toast').textContent)); await t.wait(200);
  await t.run(() => PE.app.tabs.show(2)); await t.p.waitForFunction(() => PE.app.state.fileName === 'Other.pdf' && PE.app.state.pages.length); await t.wait(500);
  await t.run(() => PE.app.activateTab('pages')); await t.wait(200); await shot('p2');
  await press('.panel [data-action="paste-sheets"]'); await pages(4); await t.wait(500); await shot('p3');
  const pasted = await now();
  t.is([pasted.n, pasted.marks, pasted.spaces], [4, ['0:its own', '1:on 2', '2:on 4'], ['1:34 Oak', '2:34 Oak']], 'pasted after the sheet on screen, with their markups and spaces');
  t.is(pasted.labels.slice(1, 3), ['A-102', 'A-104'], '... and their names');
  t.is(await t.run(() => Object.keys(PE.app.state.scales.pages)), ['2'], '... and the one with a scale has it');
  t.ok(await t.run(() => new Set(PE.app.state.annots.map((a) => a.id)).size === PE.app.state.annots.length), '... no two with one id');
  // saved and opened again: each once, still
  const saved = Buffer.from(await t.run(async () => { const b = await PE.app.buildPdf(); return [...(b.bytes || b)]; }));
  await t.p.locator('#file-input').setInputFiles({ name: 'Again.pdf', mimeType: 'application/pdf', buffer: saved }); await t.p.waitForFunction(() => PE.app.state.fileName === 'Again.pdf' && PE.app.state.pages.length === 4); await t.wait(700);
  t.is([(await now()).marks, (await now()).spaces], [pasted.marks, pasted.spaces], 'saved and opened: each markup once');
  await t.run(() => PE.app.tabs.show(2)); await t.p.waitForFunction(() => PE.app.state.fileName === 'Other.pdf' && PE.app.state.pages.length); await t.wait(400);
  await t.run(() => PE.app.undo()); await pages(2); await t.wait(300);
  t.is((await now()).marks, ['0:its own'], 'Undo takes the pasted ones out again');

  // PDFs added from files
  const files = []; for (const no of ['E-1', 'E-2']) files.push({ name: no + '.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await t.run(async (no) => [...(await T.pdf([{ no }]))], no)) });
  await t.p.locator('#append-input').setInputFiles(t.kind === 'pc' ? files : files.slice(0, 1)); await pages(t.kind === 'pc' ? 4 : 3); await t.wait(300);
  t.ok(true, 'Add PDF: its pages after the last one');
});
