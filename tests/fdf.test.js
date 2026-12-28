// kinds: pc ipad
// Markups without their drawing (.fdf from Acrobat or Bluebeam, .xfdf): onto the drawing they were made on, or on blank sheets.
const { test } = require('./lib');
const FDF = (file, page = 0) => Buffer.from(`%FDF-1.2
%\xe2\xe3\xcf\xd3
1 0 obj
<</Type/Catalog/FDF<<${file ? `/F(${file})` : ''}/Annots[2 0 R 3 0 R 4 0 R 5 0 R 6 0 R 8 0 R]/ID[<AA><BB>]>>>>
endobj
2 0 obj
<</Type/Annot/Subtype/Square/Rect[100 400 200 460]/C[1 0 0]/BS<</W 3>>/NM(rev-1)/T(Reviewer)/Subj(Rectangle)/Contents(Move this door)/Page ${page}/F 4/Popup 3 0 R>>
endobj
3 0 obj
<</Type/Annot/Subtype/Popup/Rect[600 400 700 460]/Parent 2 0 R/Page ${page}>>
endobj
4 0 obj
<</Type/Annot/Subtype/Text/Rect[100 400 120 420]/NM(rev-1r)/T(Architect)/Contents(Agreed)/IRT 2 0 R/Page ${page}>>
endobj
5 0 obj
<</Type/Annot/Subtype/Polygon/Rect[300 300 420 380]/Vertices[300 300 420 300 420 380 300 380]/BE<</S/C/I 1>>/C[0 0 1]/BS<</W 2>>/NM(rev-2)/T(Reviewer)/Subj(Cloud)/Page 1/F 4>>
endobj
6 0 obj
<</Type/Annot/Subtype/Stamp/Rect[500 100 620 140]/NM(rev-3)/T(Reviewer)/Page 0/F 4/AP<</N 7 0 R>>>>
endobj
7 0 obj
<</Type/XObject/Subtype/Form/BBox[0 0 120 40]/Length 32>>stream
0 0.6 0 rg 0 0 120 40 re f      
endstream
endobj
8 0 obj
<</Type/Annot/Subtype/Line/L[50 50 150 50]/Rect[45 45 155 55]/LE[/None/OpenArrow]/C[1 0 0]/NM(rev-9)/Page 9/F 4>>
endobj
trailer
<</Root 1 0 R>>
%%EOF
`, 'latin1');
const XFDF = `<?xml version="1.0" encoding="UTF-8"?>
<xfdf xmlns="http://ns.adobe.com/xfdf/" xml:space="preserve"><f href="C:\\Jobs\\Set.pdf"/><annots>
<circle page="1" rect="200,200,260,240" color="#00AA00" width="2" name="x-1" title="Reviewer" subject="Ellipse" flags="print"><contents>Wrong fixture</contents></circle>
<ink page="1" rect="10,10,60,60" color="#0000FF" width="2" name="x-2" title="Reviewer" flags="print,locked"><inklist><gesture>12,12;30,40;58,58</gesture></inklist></ink>
<freetext page="1" rect="300,500,420,540" name="x-3" title="Reviewer" color="#FFFFFF"><contents>See RFI 12</contents><defaultappearance>1 0 0 RG 1 0 0 rg /Helv 14 Tf</defaultappearance></freetext>
<text page="1" rect="200,200,218,218" name="x-4" title="Super" inreplyto="x-1"><contents>Ordered</contents></text>
</annots></xfdf>`;
test(async (t) => {
  const pdf = async (nos) => Buffer.from(await t.run(async (l) => [...(await T.pdf(l.map((no) => ({ no }))))], nos)), pick = (name, buffer, mimeType = '') => t.p.locator('#file-input').setInputFiles({ name, mimeType, buffer });
  const open = async (name, nos) => { await pick(name, await pdf(nos), 'application/pdf'); await t.p.waitForFunction((n) => PE.app.state.fileName === n && PE.app.state.pages.length, name); await t.wait(500); };
  const marks = () => t.run(() => PE.app.state.annots.map((a) => [a.id, a.type, a.page, a.comment || a.text || '', a.author]).sort());
  await open('Set.pdf', ['A-103.00', 'M-103.00']);
  // of the drawing that's open: straight onto it
  await pick('Comments.fdf', FDF('/C/Jobs/Set.pdf')); await t.wait(900);
  t.is(await marks(), [['rev-1', 'rect', 0, 'Move this door\nArchitect: Agreed', 'Reviewer'], ['rev-2', 'polycloud', 1, '', 'Reviewer']], 'the markups in the .fdf are on the drawing it was made on, on their sheets, to edit');
  t.ok(/3 markups from Comments\.fdf/.test(await t.toast()) && /1 for sheets/.test(await t.toast()), `it says how many: ${await t.toast()}`);
  const p0 = await t.run(() => { const a = T.get('rev-1'), v = PE.app.state.pages[0].vp; return [a.points, v.height, a.style.stroke, a.style.width]; }); t.ok(Math.abs(p0[0][0][0] - 100) < 2 && Math.abs(p0[0][0][1] - (p0[1] - 460)) < 2 && /e?f?f0000|ff0000/i.test(p0[2]) && p0[3] === 3, `where it was, as it was: ${JSON.stringify(p0)}`);
  t.ok(await t.run(() => JSON.stringify(T.get('rev-1')).includes('Agreed')), 'with its reply'); t.ok(await t.run(async () => (await PE.app.state.pages[0].pdfPage.getAnnotations()).some((a) => a.subtype === 'Stamp')), "another program's stamp is on it too, as it is");
  await t.act('undo'); await t.wait(900); t.is(await marks(), [], 'undo takes them off'); await t.act('redo'); await t.wait(900); t.is((await marks()).length, 2, 'and redo puts them back');
  await pick('Comments.fdf', FDF('Set.pdf')); await t.wait(900); t.is([(await marks()).length, await t.run(async () => (await PE.app.state.pages[0].pdfPage.getAnnotations()).filter((a) => a.subtype === 'Stamp').length)], [2, 1], 'the same file again: not twice');
  await pick('More.xfdf', Buffer.from(XFDF)); await t.wait(900); t.is((await marks()).slice(2), [['x-1', 'ellipse', 1, 'Wrong fixture\nSuper: Ordered', 'Reviewer'], ['x-2', 'pen', 1, '', 'Reviewer'], ['x-3', 'text', 1, 'See RFI 12', 'Reviewer']], '.xfdf too'); t.ok(await t.run(() => T.get('x-2').locked === true && /Ordered/.test(JSON.stringify(T.get('x-1')))), 'locked stays locked; replies come with it');
  const s = await t.saved(); t.ok(JSON.stringify(s).includes('rev-1') && JSON.stringify(s).includes('x-3'), 'saved in the PDF');
  // not open: it asks which drawing
  await pick('Other.fdf', FDF('Plans.pdf')); await t.p.waitForFunction(() => document.querySelector('#dlg').open); if (process.env.SHOT) await t.p.screenshot({ path: `${process.env.SHOT}/fdf-${t.kind}.png` });
  t.ok(await t.run(() => /4 markups/.test(document.querySelector('#dlg').innerText) && /Plans\.pdf/.test(document.querySelector('#dlg').innerText)), `what's in it, and the drawing it's for: ${await t.run(() => document.querySelector('#dlg').innerText.replace(/\s+/g, ' '))}`);
  await t.dialog({ on: 'pick' }); await open('Plans.pdf', ['A-1.00', 'A-2.00']); await t.wait(700); t.is(await t.run(() => [PE.app.state.fileName, PE.app.state.annots.map((a) => a.id).sort()]), ['Plans.pdf', ['rev-1', 'rev-2']], 'that drawing chosen: opened, with the markups on it');
  await pick('Other.fdf', FDF('Unknown.pdf')); await t.dialog({ on: 'blank' }); await t.p.waitForFunction(() => PE.app.state.fileName === 'Other.pdf', null, { timeout: 8000 }); await t.wait(700);
  t.is(await t.run(() => [PE.app.state.pages.length, PE.app.state.pages.map((x) => [x.vp.width, x.vp.height])[0], PE.app.state.annots.map((a) => a.id).sort()]), [10, [792, 612], ['rev-1', 'rev-2', 'rev-9']], 'on blank sheets, when there is no drawing: big enough for them');
  // a form's answers
  const form = Buffer.from(await t.run(async () => { const d = await PDFLib.PDFDocument.create(), g = d.addPage([612, 792]), f = d.getForm(); f.createTextField('job.name').addToPage(g, { x: 50, y: 600, width: 200, height: 24 }); f.createCheckBox('done').addToPage(g, { x: 50, y: 500, width: 16, height: 16 }); return [...(await d.save())]; }));
  await pick('Form.pdf', form, 'application/pdf'); await t.p.waitForFunction(() => PE.app.state.fileName === 'Form.pdf'); await t.wait(500); await pick('Answers.fdf', Buffer.from('%FDF-1.2\n1 0 obj\n<</FDF<</F(Form.pdf)/Fields[<</T(job)/Kids[<</T(name)/V(34 Oak)>>]>><</T(done)/V/Yes>>]>>>>\nendobj\ntrailer\n<</Root 1 0 R>>\n%%EOF')); await t.wait(1000);
  t.is(await t.run(async () => { const f = (await PDFLib.PDFDocument.load(PE.app.state.bytes)).getForm(); return [f.getTextField('job.name').getText(), f.getCheckBox('done').isChecked()]; }), ['34 Oak', true], "a form's answers are filled in its PDF");
  await pick('Bad.fdf', Buffer.from('hello')); await t.wait(400); t.ok(/Could not open Bad\.fdf/.test(await t.toast()), 'a file with nothing in it says so');
});
