// Sheets with spaces on them, made up. (p: the page; t: a test's helpers)
// two sheets (A-103 and M-103), Building A > 3rd Floor > 34 Oak and 32 Oak, a stair in 34 Oak
exports.make = (p) => p.evaluate(async () => {
  const A = PE.app, d = await PDFLib.PDFDocument.create(), f = await d.embedFont('Helvetica');
  for (const t of ['A-103.00', 'M-103.00', 'A-104.00']) { const g = d.addPage([792, 612]); g.drawText(t, { x: 700, y: 20, size: 14, font: f }); }
  await A.openBytes(await d.save(), 'Set.pdf');
  const S = A.state;
  S.spaceTiers = ['Building', 'Floor', 'Address', 'Apartment', 'Room', 'Area'];
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const sp = (id, page, name, tier, pts, more) => S.annots.push({ id, type: 'space', page, points: pts, style: { stroke: '#6a1b9a', fill: '#6a1b9a', width: 1.5, opacity: 0.9, fillOpacity: 0.05, fontSize: 11, dash: true }, subject: 'Space', label: '', author: 'T', created: new Date().toISOString(), comment: '', space: { name, tier, ...more } });
  for (const i of [0, 1]) {
    sp('b' + i, i, 'Building A', 0, box(60, 60, 640, 420));
    sp('f' + i, i, '3rd Floor', 1, box(62, 62, 636, 416));
    sp('x' + i, i, '34 Oak', 2, box(70, 80, 300, 380));
    sp('y' + i, i, '32 Oak', 2, box(380, 80, 300, 380));
  }
  sp('st', 0, '3rd Floor Stair', 4, box(300, 100, 50, 90));
  sp('ap', 0, '3L', 3, box(80, 250, 130, 150));
  S.showSpaces = true;
  A.changed();
  A.goToPage(0);
});
// a point of the sheet, on the screen
exports.at = (p, page, q) => p.evaluate(([page, q]) => { const pg = PE.app.state.pages[page], r = pg.el.getBoundingClientRect(), s = PE.app.state.scale; return [r.left + q[0] * s, r.top + q[1] * s]; }, [page, q]);
exports.spaces = (p) => p.evaluate(() => PE.app.state.annots.filter((a) => a.type === 'space').map((a) => ({ id: a.id, page: a.page, name: a.space.name, tie: a.space.tie, own: a.space.own, path: PE.app.spacePath(a).map((x) => x.name).join(' > ') })));
// Plans of the 1st and 2nd floors (A-101, A-102), an elevation (A-203) and the 1st floor's mechanical (M-101): 45 Oak and 51 Oak on each.
// o.bldg: Building A on the elevation; o.bands: its floors; o.own: a 2R and a 1R said to be copies
exports.build = (p, o) => p.evaluate(async (o) => {
  const A = PE.app, d = await PDFLib.PDFDocument.create(), f = await d.embedFont('Helvetica');
  for (const [no, t] of [['A-101.00', '1ST FLOOR PLAN'], ['A-102.00', '2ND FLOOR PLAN'], ['A-203.00', 'NORTH ELEVATION'], ['M-101.00', '1ST FLOOR MECHANICAL PLAN']]) { const g = d.addPage([792, 612]); g.drawText(t, { x: 560, y: 60, size: 12, font: f }); g.drawText(no, { x: 700, y: 20, size: 16, font: f }); }
  await A.openBytes(await d.save(), 'Set' + Math.random() + '.pdf');
  const S = A.state; S.annots = []; S.spaceTiers = ['Building', 'Floor', 'Address', 'Apartment', 'Room', 'Area'];
  S.labelsEdited = true; S.pageLabels = ['A-101.00 1ST FLOOR PLAN', 'A-102.00 2ND FLOOR PLAN', 'A-203.00 NORTH ELEVATION', 'M-101.00 1ST FLOOR MECHANICAL PLAN'];
  const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  window.sp = (id, page, name, tier, q, more) => S.annots.push({ id, type: 'space', page, points: box(...q), style: { stroke: '#6a1b9a', fill: '#6a1b9a', width: 1.5, opacity: 0.9, fillOpacity: 0.05, fontSize: 11, dash: true }, subject: 'Space', label: '', author: 'T', created: new Date(2026, 0, 1, 0, 0, S.annots.length).toISOString(), comment: '', space: { name, tier, ...more } });
  for (const [i, fl] of [[0, '1st Floor'], [1, '2nd Floor'], [3, '1st Floor']]) {
    sp('b' + i, i, 'Building A', 0, [40, 40, 640, 420]); sp('f' + i, i, fl, 1, [42, 42, 636, 416]);
    sp('x' + i, i, '45 Oak', 2, [50, 60, 300, 380]); sp('y' + i, i, '51 Oak', 2, [360, 60, 300, 380]);
  }
  for (const [i, n] of [[0, 1], [1, 2]]) for (const [k, x] of [['x', 60], ['y', 370]]) { sp(`${k}r${i}`, i, n + 'R', 3, [x, 80, 120, 160]); sp(`${k}l${i}`, i, n + 'L', 3, [x + 130, 80, 120, 160]); sp(`${k}k${i}`, i, 'Kitchen', 4, [x + 10, 100, 50, 50]); }
  sp('xe', 2, '45 Oak', 2, [50, 60, 300, 380]); sp('ye', 2, '51 Oak', 2, [360, 60, 300, 380]);
  if (o.bldg) sp('be', 2, 'Building A', 0, [40, 40, 640, 420]);
  if (o.bands) { sp('fe1', 2, '1st Floor', 1, [50, 260, 300, 170]); sp('fe2', 2, '2nd Floor', 1, [50, 70, 300, 170]); }
  A.changed();
  sp('e1r', 2, '1R', 3, [60, 280, 120, 130]); A.changed();
  sp('e2r', 2, '2R', 3, [60, 90, 120, 130], o.own ? { own: 2 } : {}); A.changed();
  sp('ek', 2, 'Kitchen', 4, [70, 300, 40, 40]); A.changed();
  sp('m1r', 3, '1R', 3, [60, 80, 120, 160], o.own ? { own: 2 } : {}); A.changed();
}, o);
exports.third = (t) => exports.make(t.p);
exports.elevation = (t, o = {}) => exports.build(t.p, o);
