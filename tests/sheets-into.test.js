// kinds: pc ipad
// time: 90
// Sheets with everything on them, brought into another PDF: links between them, another program's markups, bookmarks, a schedule, photos; and sheets moved.
const { test } = require('./lib');
test(async (t) => {
  t.p.on('dialog', (d) => d.accept().catch(() => {}));
  const open = async (name, bytes, n) => { await t.p.locator('#file-input').setInputFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) }); await t.p.waitForFunction(([x, n]) => PE.app.state.fileName === x && PE.app.state.pages.length === n, [name, n]); await t.wait(700); };
  /** The PDF's own links, in the file the app would save: from sheet > to sheet. */
  const inFile = () => t.run(async () => { const b = await PE.app.buildPdf(), d = await PDFLib.PDFDocument.load(b.bytes || b), N = PDFLib.PDFName, at = new Map(d.getPages().map((p, i) => [p.ref.toString(), i])), out = []; d.getPages().forEach((p, i) => { const l = p.node.Annots(); for (let k = 0; l && k < l.size(); k++) { const a = l.lookup(k), t = a.get(N.of('Subtype')).toString() === '/Link' && Math.round(a.lookup(N.of('Rect')).lookup(0).asNumber()) === 300; if (t) out.push(`${i}>${at.get(a.lookup(N.of('Dest')).get(0).toString())}`); } }); return out.sort(); });
  // a PDF as another program leaves it: a square and a note's reply, a link from the first sheet to the third, one to the second, bookmarks
  const bytes = await t.run(async () => {
    const d = await PDFLib.PDFDocument.load(await T.pdf(['A-101.00', 'A-102.00', 'A-103.00'].map((no) => ({ no })))), { PDFName: N, PDFString: S } = PDFLib, pg = d.getPages(), x = d.context;
    const sq = x.register(x.obj({ Type: 'Annot', Subtype: 'Square', Rect: [100, 100, 200, 200], C: [1, 0, 0], T: S.of('Someone'), Contents: S.of('theirs'), NM: S.of('AAA'), F: 4 }));
    const link = (to) => x.register(x.obj({ Type: 'Annot', Subtype: 'Link', Rect: [300, 300, 400, 340], Border: [0, 0, 0], Dest: [pg[to].ref, N.of('Fit')] }));
    pg[0].node.set(N.of('Annots'), x.obj([sq, link(2), link(1)]));
    const root = x.nextRef(), a = x.nextRef(), b = x.nextRef();
    x.assign(a, x.obj({ Title: S.of('First'), Parent: root, Next: b, Dest: [pg[0].ref, N.of('Fit')] })); x.assign(b, x.obj({ Title: S.of('Third'), Parent: root, Prev: a, Dest: [pg[2].ref, N.of('Fit')] }));
    x.assign(root, x.obj({ Type: 'Outlines', First: a, Last: b, Count: 2 })); d.catalog.set(N.of('Outlines'), root);
    return [...(await d.save())];
  });
  await open('Theirs.pdf', bytes, 3);
  const look = () => t.run(() => ({ marks: PE.app.state.annots.map((a) => `${a.page}:${a.type}${a.link && a.link.page != null ? '>' + a.link.page : ''}`).sort(), bm: (PE.app.state.bookmarks || []).map((b) => `${b.title}>${b.page}`) }));
  await t.run(() => { for (const [i, to] of [[0, 2], [1, 1]]) T.mark('l' + i, 0, 'link', [[500, 100 + 50 * i], [560, 130 + 50 * i]], { link: { page: to } }); PE.app.changed(); });
  const src = await look();
  t.is(src, { marks: ['0:link>1', '0:link>2', '0:rect'], bm: ['First>0', 'Third>2'] }, 'the PDF to take from, as it is');
  await t.run(async () => {
    const S = PE.app.state, png = new Uint8Array(await T.png('#3a7'));
    const id = 'photo-x'; const rec = { id, name: 'x.png', type: 'image/png', size: png.length, w: 320, h: 240, blob: new Blob([png], { type: 'image/png' }), added: new Date().toISOString(), local: true }; PE.app.mediaStore.mem.set(id, rec); await PE.app.mediaStore.put(rec);
    T.mark('ph', 0, 'photopin', [[300, 200]], { photos: [{ id, name: 'x.png', type: 'image/png', caption: 'a crack' }] });
    T.mark('pu', 2, 'punch', [[50, 50]], { punch: { no: 1, status: 'Open', trade: 'Drywall X' }, comment: 'patch' });
    S.trades = [...(S.trades || []), 'Drywall X']; PE.app.changed();
  });

  t.is(await inFile(), ['0>1', '0>2'], '... and the links it came with');

  // moved: the third first
  await t.run(() => PE.app.activateTab('pages')); await t.wait(200);
  await t.run(() => PE.app.sheets.move([2], 0)); await t.wait(900);
  t.is(await look(), { marks: ['0:punch', '1:link>0', '1:link>2', '1:photopin', '1:rect'], bm: ['First>1', 'Third>0'].sort((a, b) => a.split('>')[1] - b.split('>')[1]) }, 'moved: links, markups and bookmarks go with their sheets');
  t.is(await inFile(), ['1>0', '1>2'], '... its own links too');
  await t.run(() => PE.app.undo()); await t.wait(900);
  t.is((await look()).bm, src.bm, 'Undo: as it was');

  // the first and third copied: the link between them stays, the one to the second goes
  await t.run(() => PE.app.sheets.copy([0, 2])); await t.wait(300);
  await open('Mine.pdf', await t.run(async () => [...(await T.pdf(['M-1', 'M-2'].map((no) => ({ no }))))]), 2);
  await t.run(() => { T.mark('mp', 0, 'punch', [[60, 60]], { punch: { no: 1, status: 'Open', trade: '' }, comment: 'mine' }); PE.app.changed(); });
  await t.run(() => PE.app.mediaStore.mem.delete('photo-x')); // (only in the copied sheets now)
  const mine = await look(), undos = await t.run(() => PE.app.state.undo.length);
  await t.run(() => { const m = PE.app.mediaStore; m.wasPut = m.put; m.put = () => { throw new Error('no room left'); }; return PE.app.sheets.paste(1); }); await t.wait(500);
  t.is([await t.run(() => PE.app.state.pages.length), await look(), await t.run(() => [PE.app.state.undo.length, PE.app.state.redo.length])], [2, mine, [undos, 0]], 'it fails halfway (no room for a photo): all as it was');
  t.ok(/as they were: no room left/.test(await t.toast()), `... and it says so (${await t.toast()})`);
  await t.run(() => { const m = PE.app.mediaStore; m.put = m.wasPut; m.mem.delete('photo-x'); });
  await t.run(() => PE.app.sheets.paste(1)); await t.p.waitForFunction(() => PE.app.state.pages.length === 4); await t.wait(700);
  t.is(await look(), { marks: ['0:punch', '1:link>2', '1:photopin', '1:rect', '2:punch'], bm: ['First>1', 'Third>2'] }, 'pasted between: the link between the two, the other markups and the bookmarks');
  t.is(await inFile(), ['1>2'], '... and its own link to a sheet that came along');
  t.is(await t.run(() => PE.app.state.annots.filter((a) => a.punch).map((a) => a.punch.no)), [1, 2], 'a punch number that was taken: the next one');
  t.ok(await t.run(() => (PE.app.state.trades || []).includes('Drywall X')), 'the trade is on the list here');
  t.ok(await t.run(async () => { const a = PE.app.state.annots.find((x) => x.type === 'photopin'), m = PE.app.mediaStore.rec(a.photos[0].id); return !!m && !!m.local; }), 'the photo is kept on this device');
  const again = async (name) => { await open(name, await t.run(async () => { const b = await PE.app.buildPdf(); return [...(b.bytes || b)]; }), 4); };
  await again('Back.pdf');
  t.is(await look(), { marks: ['0:punch', '1:link>2', '1:photopin', '1:rect', '2:punch'], bm: ['First>1', 'Third>2'] }, 'saved, opened: all of it, once');
  await again('Back2.pdf');
  t.is((await look()).marks.length, 5, '... and again');

  // the same sheet pasted into its own PDF: a second one with its own markups
  await t.run(() => PE.app.sheets.copy([1])); await t.wait(200);
  await t.run(() => PE.app.sheets.paste(4)); await t.p.waitForFunction(() => PE.app.state.pages.length === 5); await t.wait(600);
  t.is((await look()).marks, ['0:punch', '1:link>2', '1:photopin', '1:rect', '2:punch', '4:photopin', '4:rect'], 'a sheet pasted into its own PDF: a copy with its markups');
  t.ok(await t.run(() => new Set(PE.app.state.annots.map((a) => a.id)).size === PE.app.state.annots.length), '... no two with one id');
  // blank page and turning, undone
  await t.run(() => PE.app.goToPage(0)); await t.act('insert-blank'); await t.p.waitForFunction(() => PE.app.state.pages.length === 6); await t.wait(500);
  t.is((await look()).marks[1], '2:link>3', 'a blank page: the rest move on');
  await t.run(() => PE.app.undo()); await t.p.waitForFunction(() => PE.app.state.pages.length === 5); await t.wait(500);
  const at = () => t.run(() => { const S = PE.app.state, a = S.annots.find((x) => x.type === 'rect' && x.page === 1); return [Math.round(S.pages[1].vp.width), Math.round(a.points[0][0])]; }), w0 = await at();
  await t.run(() => PE.app.goToPage(1)); await t.act('rotate-cw'); await t.wait(900); const w1 = await at();
  t.ok(w0[0] !== w1[0], `turned (${w0} to ${w1})`);
  await t.run(() => PE.app.undo()); await t.wait(900);
  t.is(await at(), w0, 'Undo turns it back');
});
