// kinds: pc ipad phone
// time: 60
// CAD drawings (.dwg, .dxf; js/cad.js): their layouts as sheets, with their names, layers and scales. The CAD file isn't changed.
const { test } = require('./lib'), fs = require('fs'), path = require('path');
const file = (n) => fs.readFileSync(path.join(__dirname, 'files', n));
test(async (t) => {
  const pick = (name, buffer, to = '#file-input') => t.p.locator(to).setInputFiles({ name, mimeType: '', buffer: Buffer.from(buffer) }), dlg = () => t.p.waitForFunction(() => document.querySelector('#dlg').open), shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/cad-${n}-${t.kind}.png` });
  const opened = async (name) => { await t.p.waitForFunction((n) => PE.app.state.fileName === n && PE.app.state.pages.length && /from/.test(document.querySelector('#toast').textContent), name); await t.wait(500); };
  t.ok(await t.run(() => ['.dwg', '.dxf'].every((x) => document.querySelector('#file-input').accept.includes(x))), 'Open offers .dwg and .dxf');
  // one plan: straight open
  await pick('One.dwg', file('One.dwg')); await opened('One.pdf');
  t.is(await t.run(() => [PE.app.state.pages.length, document.querySelector('#dlg').open, PE.app.state.fileHandle]), [1, false, null], 'a .dwg with one plan opens straight away, as a sheet');
  t.ok(/1 sheet from One\.dwg/.test(await t.toast()), `it says so: ${await t.toast()}`);
  // the same drawing again: the same sheet, with what was marked on it
  await t.run(() => T.mark({ type: 'rect', points: [[100, 100], [200, 200]] })); await t.wait(400);
  await pick('One.dwg', file('One.dwg')); await t.p.waitForFunction(() => /1 sheet/.test(document.querySelector('#toast').textContent)); await t.wait(500);
  t.is(await t.run(() => [PE.app.tabs.list().length, PE.app.state.annots.length]), [1, 1], 'opened again: the tab it has already, markups and all');
  // several sheets, and another drawing it uses
  await pick('Plan.dxf', file('Plan.dxf')); await dlg(); await t.wait(300); await shot('sheets');
  const box = await t.run(() => ({ t: document.querySelector('#dlg-title').textContent, l: [...document.querySelectorAll('#dlg-body .dlg-field')].map((x) => [x.textContent.trim(), x.querySelector('input').checked]), u: document.querySelector('#dlg-body .cad-uses').textContent }));
  t.is([box.t, box.l], ['Sheets in Plan.dxf', [['A-101', true], ['A-102', true], ['Model (everything, as drawn)', false]]], 'its layouts, ticked; the model only if you want it');
  t.ok(/X-BASE\.dwg/.test(box.u), `the drawing it uses is named: ${box.u}`);
  await pick('Wrong.dxf', file('Plan.dxf'), '#cad-refs'); await t.wait(700); t.ok(/isn’t among/.test(await t.toast()), 'another drawing: it says it’s not the one');
  await pick('X-BASE.dxf', file('X-BASE.dxf'), '#cad-refs'); await t.p.waitForFunction(() => /every drawing/.test(document.querySelector('#dlg-body .cad-uses').textContent)); t.ok(true, 'added: it has them all (.dxf in place of the .dwg too)');
  await t.press(t.p.locator('#dlg-ok')); await opened('Plan.pdf');
  t.ok(/2 sheets from Plan\.dxf/.test(await t.toast()) && !/Not drawn/.test(await t.toast()), `two sheets: ${await t.toast()}`);
  const s = await t.run(async () => ({ n: PE.app.state.pages.map((p, i) => [PE.app.state.pageLabels[i], p.vp.width, p.vp.height]), text: (await (await PE.app.state.pages[0].pdfPage.getTextContent()).items.map((i) => i.str).join('|')), sc: PE.app.state.pages.map((p, i) => PE.app.state.scales.pages[i].name), vp: PE.app.state.annots.filter((a) => a.type === 'viewport').map((a) => [a.page, a.vp.name, a.vp.scale.name]) }));
  t.is(s.n.map((x) => x.slice(1)), [[2592, 1728], [2592, 1728]], '36 × 24 sheets'); t.is(s.n.map((x) => x[0]), ['A-101', 'A-102'], 'named as in the drawing');
  t.ok(['KITCHEN 101', 'LIVING ROOM', 'FIRST FLOOR PLAN', '102'].every((x) => s.text.includes(x)), `real text, that Find and Auto Sheets read; the other drawing's too: ${s.text.slice(0, 120)}`);
  t.is([s.sc, s.vp], [['1/4" = 1\'-0"', '1/2" = 1\'-0"'], [[0, 'Detail', '1" = 1\'-0"']]], 'at its scales: ready to measure, the enlarged detail at its own');
  t.is(await t.run(async () => { const o = await PE.app.state.doc.getOptionalContentConfig(), l = {}; for (const g of Object.values(o.getGroups())) l[g.name] = g.visible; return [l['A-DOOR'], l['A-HIDE']]; }), [true, false], 'with its layers; the ones that are off are off');
  await shot('open');
  // without it: said so
  await pick('Alone.dxf', file('Plan.dxf')); await dlg(); await t.press(t.p.locator('#dlg-ok')); await opened('Alone.pdf'); t.ok(/Not drawn: X-BASE\.dwg \(not added\)/.test(await t.toast()), `left out: it says what's missing: ${await t.toast()}`);
  // Cancel; a file that isn't one
  await pick('Plan2.dxf', file('Plan.dxf')); await dlg(); await t.press(t.p.locator('#dlg-form [value=cancel]')); await t.wait(400); t.is(await t.run(() => PE.app.state.fileName), 'Alone.pdf', 'Cancel opens nothing');
  await pick('Bad.dwg', Buffer.from('hello, not a drawing')); await t.p.waitForFunction(() => /Could not open Bad\.dwg/.test(document.querySelector('#toast').textContent)); t.ok(true, `not a drawing: ${await t.toast()}`);
  await pick('Old.dwg', Buffer.from('AC1009' + '\0'.repeat(200))); await t.p.waitForFunction(() => /Old\.dwg/.test(document.querySelector('#toast').textContent) && /Could not/.test(document.querySelector('#toast').textContent)); t.ok(/2000 or newer/.test(await t.toast()), `too old: ${await t.toast()}`);
});
