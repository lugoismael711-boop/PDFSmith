// kinds: pc ipad
// time: 60
// How the Subcontractor Studio's work is kept: a PDF of its own beside the drawing, the drawing's counts put in it as they change, saved and opened again, never in the drawing's PDF, and put together from two devices.
const { test } = require('./lib');
test(async (t) => {
  const { p } = t, $ = (q) => p.locator(q), press = async (q) => { await t.press($(q).first()); await t.wait(90); }, sb = (k, i, j) => press(`#subs [data-sb="${k}"]${i != null ? `[data-i="${i}"]` : ''}${j != null ? `[data-j="${j}"]` : ''}`), ok = async () => { await press('#dlg-ok'); await t.wait(300); };
  const team = () => t.run(() => PE.app.state.team && JSON.parse(JSON.stringify(PE.app.state.team))), here = () => t.run(() => [PE.app.state.fileName, document.querySelector('#subs').hidden]), count = async (id) => { const x = ((await team()).src[0] || { items: [] }).items.find((q) => q.id === id); return x && [x.done, x.n]; };
  const show = async (q) => { await t.run((q) => { const l = PE.app.tabs.list(); return PE.app.tabs.show(l.findIndex((x) => x.name.includes(q))); }, q); await t.wait(600); };
  await p.clock.setFixedTime(new Date(2027, 0, 12, 10));
  await t.run(async () => {
    window.DRAWING = await T.pdf([{ no: 'A-101.00', title: 'First Floor' }]); await PE.app.openFile(new File([DRAWING], '34 Oak.pdf', { type: 'application/pdf' })); const S = PE.app.state; S.author = 'Sam'; S.spaceTiers = ['Building', 'Floor', 'Apartment', 'Room']; S.trades = ['Windows', 'Electrical'];
    T.space('b', 0, 'Building A', 0, [10, 10, 700, 560]); T.space('f', 0, '1st Floor', 1, [15, 15, 680, 540]); T.space('a1', 0, '1A', 2, [30, 30, 300, 240]); T.space('a2', 0, '1B', 2, [360, 30, 300, 240]);
    for (let i = 0; i < 4; i++) { T.mark('w' + i, 0, 'count', [[60 + (i >> 1) * 330 + (i % 2) * 50, 100]], { subject: 'Type A', forTrade: 'Windows' }); T.mark('l' + i, 0, 'count', [[60 + (i >> 1) * 330 + (i % 2) * 50, 160]], { subject: 'Light', forTrade: 'Electrical' }); } T.mark('loose', 0, 'count', [[720, 590]], { subject: 'Type A', forTrade: 'Windows' }); PE.app.changed();
  });
  await t.act('subs'); await p.waitForSelector('.sb-cards'); t.is([await here(), await t.run(() => PE.app.tabs.list().map((x) => x.name))], [['34 Oak - Subcontractors.pdf', false], ['34 Oak.pdf', '34 Oak - Subcontractors.pdf']], 'in a PDF of its own, in a tab beside the drawing');
  t.is([(await team()).src[0].items.map((x) => [x.id, x.at.map((q) => q.slice(0, 3))]), await t.run(() => !!PE.app.state.docKey)], [[['windows¦type a', [['1A', 0, 2], ['1B', 0, 2], ['Not in a space', 0, 1]]], ['electrical¦light', [['1A', 0, 2], ['1B', 0, 2]]]], true], 'what the drawing shows, apartment by apartment; what’s in no space, too');
  await sb('add', 'Windows'); await $('#dlg-body [name="name"]').fill('Ace Windows'); await $('#dlg-body [name="phone"]').fill('212-555-0101'); await $('#dlg-body [name="signed"]').fill('10000'); await ok(); const W = (await team()).subs[0].id;
  t.is(await t.see('.sb-save'), 'Save', 'not in a file yet: Save, right there');
  await sb('page', 'sov'); await sb('addsov'); let l = (await team()).subs[0].lines[0].id; await $(`[data-sb-in="sovt"][data-i="${l}"]`).fill('Type A windows, install'); await $(`[data-sb-in="sovv"][data-i="${l}"]`).fill('10000'); await $(`[data-sb-in="sovv"][data-i="${l}"]`).blur(); await t.wait(100); await sb('tie', l); t.ok(/Type A/.test(await t.see('#dlg')), 'a line of your own: what it’s checked against, picked from the tracker'); await press('#dlg .sb-pick label:has-text("Type A") input'); await ok(); t.is((await team()).subs[0].lines[0].tie, ['windows¦type a'], '... kept');

  // back to the drawing: its own work only; what's done there is in the team's file
  await sb('close'); await t.wait(500); t.is([await here(), await team()], [['34 Oak.pdf', true], null], '✕ goes back to the drawing it came from, with nothing of the subs in it');
  await t.run(() => PE.app.setDone(PE.app.trackItems().filter((i) => /^w[01]$/.test(i.a.id)), true)); await show('Subcontractors'); t.is([await here(), await count('windows¦type a')], [['34 Oak - Subcontractors.pdf', false], [2, 5]], 'two windows done on the drawing: they’re done in the studio, as its tab opens');
  await sb('close'); await t.wait(500); await t.run(() => PE.app.setDone(PE.app.trackItems().filter((i) => i.a.id === 'w2'), true)); await t.act('subs'); await p.waitForFunction(() => !document.querySelector('#subs').hidden && PE.app.state.team); await t.wait(300); t.is([await here(), await count('windows¦type a'), (await team()).src.length], [['34 Oak - Subcontractors.pdf', false], [3, 5], 1], 'and from the menu: the same team, with the third one done');
  // the tracker, from a sub: the drawing at that trade
  await sb('page', 'req'); await sb('came'); await sb('count', l); t.is(await t.run(() => [...document.querySelectorAll('.where div button')].map((b) => b.textContent)), ['Apt 1A2 of 2', 'Apt 1B1 of 2', 'Not in a space0 of 1'], 'where it stands'); await sb('tracker'); await t.wait(600); t.is([await here(), await t.run(() => document.querySelector('#completion').hidden), await t.see('#completion .cm-trades .on, #completion [aria-pressed="true"]')].slice(0, 2), [['34 Oak.pdf', true], false], 'Open the tracker: the drawing’s matrix, at that trade');
  await p.keyboard.press('Escape'); await t.wait(200);

  // never in the drawing's PDF; in its own, saved and opened again
  const inPdf = (b) => t.run(async (b) => { const d = await PDFLib.PDFDocument.load(new Uint8Array(b)), v = d.getInfoDict().get(PDFLib.PDFName.of('IshTeam')); return v ? v.decodeText() : ''; }, b);
  await t.run(async () => { const b = await PE.app.buildPdf(); window.D2 = [...(b.bytes || b)]; }); t.is(await inPdf(await t.run(() => D2)), '', 'the drawing’s PDF has nothing of the subs in it');
  await show('Subcontractors'); await t.run(async () => { const b = await PE.app.buildPdf(); window.T2 = new Uint8Array(b.bytes || b); const c = await PE.app.buildPdf({ flat: true }); window.T3 = [...(c.bytes || c)]; }); const was = await team(); t.ok(/Ace Windows/.test(await inPdf(await t.run(() => [...T2]))), 'its own has it all'); 
  await t.run(() => PE.app.openFile(new File([T2], 'On the PC.pdf', { type: 'application/pdf' }))); await p.waitForFunction(() => PE.app.state.fileName === 'On the PC.pdf' && !document.querySelector('#subs').hidden); t.ok(await t.run((was) => PE.merge.same(was, PE.app.state.team), was), 'opened on another device: the studio comes up, with all of it');
  await t.run(() => PE.app.tabs.close(2)); await t.wait(500);
  // closed and opened from Recent: the drawing knows its team
  await show('34 Oak.pdf'); await t.run(() => PE.app.keepNow()); let asked = ''; p.on('dialog', (d) => { asked = d.message(); d.accept(); }); await t.run(() => { const l = PE.app.tabs.list(); return PE.app.tabs.close(l.findIndex((x) => /Subcontractors/.test(x.name))); }); await t.wait(400); t.ok(/unsaved changes in 34 Oak - Subcontractors/.test(asked), 'not saved to a file yet: asked before its tab closes');
  t.is(await t.run(() => PE.app.tabs.list().map((x) => x.name)), ['34 Oak.pdf'], 'its tab closed'); await t.act('subs'); await p.waitForFunction(() => !document.querySelector('#subs').hidden, null, { timeout: 8000 }); await t.wait(400); t.is([await here(), (await team() || { subs: [] }).subs.map((s) => s.name)], [['34 Oak - Subcontractors.pdf', false], ['Ace Windows']], '... and opened again from the drawing: the same one, from Recent projects');

  if (t.kind === 'pc') { await t.run(() => { delete window.showSaveFilePicker; }); const f = await t.download(() => sb('savefile')); await t.wait(400); t.is([f.name, await t.see('.sb-save'), /Ace Windows/.test(await inPdf([...f.bytes]))], ['34 Oak - Subcontractors.pdf', '', true], 'saved from the studio itself'); }

  // changed on two devices
  const both = await t.run(() => {
    const base = { annots: [], jobs: [], tiers: [], scales: { pages: {} }, team: JSON.parse(JSON.stringify(PE.app.state.team)) }, of = (f) => { const w = JSON.parse(JSON.stringify(base)); f(w.team); return w; }, L = (x) => x.subs[0].lines[0], R = (x) => x.subs[0].reqs[0];
    const r = PE.merge.run(base, of((x) => { L(x).v = 11000; R(x).amts[L(x).id] = { a: 5000 }; x.subs.push({ id: 'e', name: 'Ace Electric', trade: 'Electrical', ret: 10, scope: [], lines: [], reqs: [] }); }), of((x) => { L(x).v = 12000; R(x).papers = { lien: 1 }; x.subs.push({ id: 'd', name: 'Ace Drywall', trade: 'Drywall', ret: 10, scope: [], lines: [], reqs: [] }); x.src[0].at = '2027-02-01T00:00:00Z'; x.src[0].items[0].done = 4; }), { live: false }), s = r.team.subs[0];
    return { subs: r.team.subs.map((x) => x.name).sort(), v: s.lines[0].v, req: [s.reqs[0].amts, s.reqs[0].papers], src: [r.team.src.length, r.team.src[0].items[0].done], n: r.clashes.length, says: Object.values(PE.app.clashSays(r.clashes[0])).slice(0, 4) };
  });
  t.is(both, { subs: ['Ace Drywall', 'Ace Electric', 'Ace Windows'], v: 11000, req: [{ [l]: { a: 5000 } }, { lien: 1 }], src: [1, 4], n: 1, says: ['Ace Windows, Type A windows, install', 'Value', '$11,000', '$12,000'] }, 'changed on the tablet and the PC: both kept, the newest counts; the one amount both changed is asked about');
  // keys
  if (t.kind === 'pc') { await sb('page', 'sov'); await $(`[data-sb-in="sovv"][data-i="${l}"]`).fill('9000'); await p.keyboard.press('Escape'); t.is((await team()).subs[0].lines[0].v, 9000, 'Esc in a box: out of it, kept'); await p.keyboard.press('Control+z'); t.is((await team()).subs[0].lines[0].v, 10000, 'Ctrl+Z takes it back'); await $(`[data-sb-in="sovv"][data-i="${l}"]`).fill('9500'); await sb('page', 'scope'); t.is([(await team()).subs[0].lines[0].v, !!(await t.see('.sb-owns'))], [9500, true], 'typed, then straight to a button: kept, and the button works'); await p.keyboard.press('Escape'); t.ok(await t.see('.sb-cards'), 'Esc: back to the team'); await p.keyboard.press('Escape'); await t.wait(400); t.is((await here())[1], true, '... and out'); }
});
