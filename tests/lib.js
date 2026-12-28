// What every test uses: the app's files on a small server, a browser as an iPad, a phone or a PC, sheets to work on, and the checks.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { chromium, devices } = require('playwright');
const ROOT = process.env.APP || path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm' };
/** The app's files on a port of their own. */
const serve = () => new Promise((ok) => {
  const s = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  });
  s.listen(0, () => ok(s));
});
const KINDS = {
  ipad: { viewport: { width: 1133, height: 744 }, hasTouch: true, userAgent: devices['iPad Mini'].userAgent },
  phone: { viewport: { width: 390, height: 780 }, hasTouch: true, userAgent: devices['iPad Mini'].userAgent },
  pc: { viewport: { width: 1400, height: 900 } },
};
/** In the page, before the app: helpers the tests call there. */
const inPage = () => {
  window.print = () => {};
  window.T = {
    /** A PDF of sheets: [{ no, title, w, h, draw(page, font, PDFLib) as text }] */
    async pdf(sheets) {
      const d = await PDFLib.PDFDocument.create(), f = await d.embedFont('Helvetica');
      for (const x of sheets) {
        const g = d.addPage([x.w || 792, x.h || 612]);
        if (x.scan) { g.drawImage(await d.embedPng(await T.scan(x)), { x: 0, y: 0, width: x.w || 792, height: x.h || 612 }); for (const [t, tx, ty, size] of x.stamp || []) g.drawText(t, { x: tx, y: ty, size: size || 10, font: f }); continue; }
        if (x.title) g.drawText(x.title, { x: (x.w || 792) - 232, y: 60, size: 12, font: f });
        if (x.no) g.drawText(x.no, { x: (x.w || 792) - 92, y: 20, size: 16, font: f });
        for (const [t, tx, ty, size] of x.text || []) g.drawText(t, { x: tx, y: ty, size: size || 10, font: f });
        for (const [x1, y1, x2, y2] of x.lines || []) g.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.8 });
        for (const [d, px, py] of x.paths || []) g.drawSvgPath(d, { x: px, y: py, borderWidth: 0.6, borderColor: PDFLib.rgb(0, 0, 0) }); // (an outline, its y down the page from there)
      }
      return d.save();
    },
    /** A sheet as a scanner has it: a picture, no text (scan: true; stamp: real text put over it). */
    async scan(x) {
      const W = x.w || 792, H = x.h || 612, k = 200 / 72, c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = g.strokeStyle = '#111'; g.lineWidth = 2;
      const put = (t, tx, ty, size) => { g.font = `${size * k}px Helvetica, Arial, sans-serif`; g.fillText(t, tx * k, (H - ty) * k); };
      if (x.title) put(x.title, W - 232, 60, 12);
      if (x.no) put(x.no, W - 92, 20, 16);
      for (const [t, tx, ty, size] of x.text || []) put(t, tx, ty, size || 10);
      for (const [x1, y1, x2, y2] of x.lines || []) { g.beginPath(); g.moveTo(x1 * k, (H - y1) * k); g.lineTo(x2 * k, (H - y2) * k); g.stroke(); }
      const b = await new Promise((r) => c.toBlob(r, 'image/png'));
      return new Uint8Array(await b.arrayBuffer());
    },
    async open(sheets, name = 'Set' + Math.random() + '.pdf') {
      await PE.app.openBytes(await T.pdf(sheets), name);
      const S = PE.app.state;
      if (sheets.some((x) => x.no)) { S.labelsEdited = true; S.pageLabels = sheets.map((x) => [x.no, x.title].filter(Boolean).join(' ')); }
      PE.app.changed();
    },
    /** Saved, and opened again as another file. */
    async again(name = 'Again.pdf') { const b = await PE.app.buildPdf(); await PE.app.openBytes(b.bytes || b, name); await new Promise((r) => setTimeout(r, 500)); PE.app.changed(); },
    box: (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]],
    /** A markup put in as it would be drawn. */
    mark(id, page, type, points, more = {}) {
      const { style, ...rest } = more;
      PE.app.state.annots.push({ id, type, page, points, style: { stroke: '#e53935', fill: '', width: 2, opacity: 1, fontSize: 12, ...style }, subject: type, label: '', author: 'T', created: new Date(2026, 0, 1, 0, 0, PE.app.state.annots.length).toISOString(), comment: '', status: '', ...rest });
    },
    space(id, page, name, tier, q, more) { T.mark(id, page, 'space', T.box(...q), { subject: 'Space', style: { stroke: '#6a1b9a', fill: '#6a1b9a', width: 1.5, opacity: 0.9, fillOpacity: 0.05, fontSize: 11, dash: true }, space: { name, tier, ...more } }); },
    get: (id) => PE.app.state.annots.find((a) => a.id === id),
    path: (id) => PE.app.spacePath(T.get(id)).map((x) => x.name).join(' > '),
    /** The ones tied to it. */
    mates: (id) => { const a = T.get(id); return a && a.space.tie ? PE.app.state.annots.filter((x) => x.space && x.space.tie === a.space.tie && x !== a).map((x) => x.id).sort().join() : ''; },
    /** Is it on the screen, and what it says. */
    see: (q) => { const e = [...document.querySelectorAll(q)].find((x) => x.getClientRects().length); return e ? (e.innerText || e.value || '').replace(/\s+/g, ' ').trim() || ' ' : ''; },
    /** A picture, of one color. */
    async png(color = '#4a90d9', w = 320, h = 240) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, w, h); return [...new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer())]; },
  };
};
/** A test: run(t) with the page and its helpers; ends the program with 0 when every check is right. */
exports.test = (run, o = {}) => (async () => {
  const kind = process.argv[2] || o.kind || 'ipad', s = await serve(), errors = [], bad = [];
  const b = await chromium.launch(), c = await b.newContext({ serviceWorkers: 'block', acceptDownloads: true, ...KINDS[kind], ...o.context }), p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.stack.split('\n').slice(0, 4).join(' <- ')));
  p.setDefaultTimeout(6000);
  await p.addInitScript(inPage);
  if (o.before) await p.addInitScript(o.before);
  await p.goto(`http://localhost:${s.address().port}/index.html`);
  await p.waitForFunction(() => window.PE && PE.app);
  const wait = (ms) => p.waitForTimeout(ms);
  const t = {
    p, c, b, kind, errors, wait, port: s.address().port,
    ok: (yes, what) => { console.log((yes ? 'ok   ' : 'FAIL ') + what); if (!yes) bad.push(what); return !!yes; },
    is: (a, b, what) => t.ok(JSON.stringify(a) === JSON.stringify(b), `${what}${JSON.stringify(a) === JSON.stringify(b) ? '' : `: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`}`),
    near: (a, b, tol, what) => t.ok(Math.abs(a - b) <= tol, `${what} (${a})`),
    run: (f, a) => p.evaluate(f, a),
    see: (q) => p.evaluate((q) => T.see(q), q),
    /** A point of a sheet, on the screen. */
    at: (page, q) => p.evaluate(([page, q]) => { const pg = PE.app.state.pages[page], r = pg.el.getBoundingClientRect(), s = PE.app.state.scale; return [r.left + q[0] * s, r.top + q[1] * s]; }, [page, q]),
    async drag(page, from, to, steps = 6) { const [x, y] = await t.at(page, from), [X, Y] = await t.at(page, to); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move((x + X) / 2, (y + Y) / 2, { steps }); await p.mouse.move(X, Y, { steps }); await p.mouse.up(); await wait(150); },
    async click(page, q, how) { const [x, y] = await t.at(page, q); await p.mouse.click(x, y, how); await wait(120); },
    async tap(page, q) { const [x, y] = await t.at(page, q); await p.touchscreen.tap(x, y); await wait(200); },
    press: (l) => (KINDS[kind].hasTouch ? l.tap() : l.click()),
    /** A button of the app, wherever it is. */
    act: async (name) => { await p.evaluate((n) => document.querySelector(`[data-action="${n}"]`).click(), name); await wait(200); },
    toast: () => p.evaluate(() => { const x = document.querySelector('#toast'); return x.hidden ? '' : x.textContent; }),
    /** The window that's open: its fields filled in, and OK. */
    async dialog(fill = {}) {
      await p.waitForFunction(() => document.querySelector('#dlg').open);
      for (const [k, v] of Object.entries(fill)) { const e = p.locator(`#dlg [name="${k}"]`); if (await e.evaluate((x) => x.tagName === 'SELECT')) await e.selectOption(v); else await e.fill(v); }
      await p.locator('#dlg button.primary, #dlg [type=submit]').last().click();
      await wait(250);
    },
    /** Pictures chosen, after what asks for them: from the camera's Library, or the computer's files. */
    async photos(ask, colors) {
      const files = []; for (const c of colors) files.push({ name: `photo${files.length + 1}.png`, mimeType: 'image/png', buffer: Buffer.from(await p.evaluate((c) => T.png(c), c)) });
      const chosen = p.waitForEvent('filechooser', { timeout: 1500 }).catch(() => null);
      await ask(); await wait(300);
      if (await p.evaluate(() => !document.querySelector('#cam').hidden)) { await p.locator('#cam-file').setInputFiles(files); await p.waitForFunction((n) => document.querySelectorAll('#cam-strip img').length >= n, files.length); await p.locator('#cam-done').click(); } else await (await chosen).setFiles(files);
      await wait(900);
    },
    /** A PDF's words. */
    words: (bytes) => p.evaluate(async (b) => { const d = await pdfjsLib.getDocument({ data: new Uint8Array(b) }).promise; let s = ''; for (let i = 1; i <= d.numPages; i++) s += ' ' + (await (await d.getPage(i)).getTextContent()).items.map((q) => q.str).join(' '); return s.replace(/\s+/g, ' '); }, [...bytes]),
    /** What a download holds. */
    async download(f) { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), f()]), to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pdfsmith-')), 'f'); await d.saveAs(to); return { name: d.suggestedFilename(), bytes: fs.readFileSync(to) }; },
    /** The PDF the app would save, read by pdf-lib: each sheet's markups. */
    saved: () => p.evaluate(async () => { const b = await PE.app.buildPdf(), d = await PDFLib.PDFDocument.load(b.bytes || b), N = PDFLib.PDFName, out = []; d.getPages().forEach((g, page) => { const l = g.node.Annots(); for (let i = 0; l && i < l.size(); i++) { const a = l.lookup(i), say = (k) => { const v = a.lookup(N.of(k)); return v == null ? '' : v.decodeText ? v.decodeText() : String(v); }; out.push({ page, type: say('Subtype').replace('/', ''), subj: say('Subj'), text: say('Contents'), name: say('NM'), rect: a.lookup(N.of('Rect')).asArray().map(Number), flags: +say('F') || 0, look: !!a.lookup(N.of('AP')) }); } }); return out; }),
  };
  await run(t);
  t.ok(!errors.length, 'no errors' + (errors.length ? ': ' + [...new Set(errors)].join(' | ') : ''));
  await b.close(); s.close();
  console.log(bad.length ? `${bad.length} FAILED` : 'ALL OK');
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + String(e.stack || e).split('\n').slice(0, 12).join('\n     ')); process.exit(2); });
/** For the tests that do it all themselves: the server, and an iPad (or what `more` says) with the app open. */
exports.serve = serve;
exports.ipad = async (port, more = {}) => {
  const b = await chromium.launch(), c = await b.newContext({ ...KINDS.ipad, serviceWorkers: 'block', ...more }), p = await c.newPage(), errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  if (more.before) await p.addInitScript(more.before);
  await p.goto(`http://localhost:${port}/index.html`);
  await p.waitForFunction(() => window.PE && PE.app);
  return { b, c, p, errors };
};
/** A zip's files (an .xlsx is one): { name: text }. */
exports.unzip = (buf) => {
  const zlib = require('zlib'), out = {};
  let i = buf.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')), n = buf.readUInt16LE(i + 10), at = buf.readUInt32LE(i + 16);
  while (n--) {
    const how = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20), nl = buf.readUInt16LE(at + 28), xl = buf.readUInt16LE(at + 30), cl = buf.readUInt16LE(at + 32), off = buf.readUInt32LE(at + 42), name = buf.toString('utf8', at + 46, at + 46 + nl);
    const from = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28), raw = buf.subarray(from, from + size);
    out[name] = (how ? zlib.inflateRawSync(raw) : raw).toString('utf8');
    at += 46 + nl + xl + cl;
  }
  return out;
};
