/* PDFSmith — markups that come without their drawing: .fdf (as Acrobat and Bluebeam export them) and .xfdf (PE.fdf).
 *
 * read(bytes): { file: the PDF they were made on, marks: how many, pages: sheets they go up to, fields: a form's answers }
 * paper(got, sheets): those markups on blank sheets of these sizes, as a PDF: read like the markups of any PDF from there.
 * onto(bytes, extra): the ones PDFSmith can't edit (another program's stamps…), put in the PDF as they are. */
(() => {
  const PE = (window.PE = window.PE || {});
  const { PDFDocument, PDFName, PDFDict, PDFArray, PDFString, PDFHexString, PDFNumber, PDFRef, PDFStream, PDFParser, PDFObjectCopier, PDFContext } = PDFLib;
  const N = (k) => PDFName.of(k);
  const text = (v) => (v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : '');
  const num = (v) => (v instanceof PDFNumber ? v.asNumber() : null);
  const latin = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };
  const base = (p) => String(p || '').split(/[\\/:]/).pop();

  /** What kind it is, from what's in it (a file from a mail can have any name). */
  function kindOf(bytes) {
    const s = latin(bytes.subarray(0, 1024));
    return /%FDF-/.test(s) ? 'fdf' : /<xfdf[\s>]/i.test(s) ? 'xfdf' : null;
  }
  async function read(bytes) {
    const k = kindOf(bytes);
    if (!k) throw new Error('there are no markups in it that PDFSmith can read');
    const got = k === 'fdf' ? await fromFdf(bytes) : fromXfdf(new TextDecoder().decode(bytes));
    got.marks = got.list.filter((x) => !x.with).length;
    got.pages = got.list.reduce((n, x) => Math.max(n, x.page + 1), 0);
    return got;
  }

  /* ---------------- .fdf: a PDF's objects, without its pages ---------------- */
  async function fromFdf(bytes) {
    const at = latin(bytes.subarray(0, 1024)).indexOf('%FDF-'), b = bytes.slice(at);
    b.set([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34], 0); // "%PDF-1.4": it's written the same
    const ctx = await PDFParser.forBytesWithOptions(b, 100).parseDocument();
    let root = ctx.lookup(ctx.trailerInfo.Root), fdf = root instanceof PDFDict ? root.lookup(N('FDF')) : null;
    if (!(fdf instanceof PDFDict)) for (const [, o] of ctx.enumerateIndirectObjects()) if (o instanceof PDFDict && o.lookup(N('FDF')) instanceof PDFDict) fdf = o.lookup(N('FDF'));
    if (!(fdf instanceof PDFDict)) throw new Error('it has nothing PDFSmith can read');
    const f = fdf.lookup(N('F')), file = base(f instanceof PDFDict ? text(f.lookup(N('UF'))) || text(f.lookup(N('F'))) : text(f));
    const l = fdf.lookup(N('Annots')), list = [];
    for (const raw of l instanceof PDFArray ? l.asArray() : []) {
      const d = ctx.lookup(raw);
      if (!(d instanceof PDFDict)) continue;
      const st = d.lookup(N('Subtype')), popup = st === N('Popup');
      list.push({ page: Math.max(0, num(d.lookup(N('Page'))) || 0), ref: raw instanceof PDFRef ? raw : ctx.register(d), d, with: popup || !!d.get(N('IRT')) });
    }
    // (a pop-up or a reply can say no page: it's on the sheet of the one it's for)
    const of = new Map(list.map((x) => [String(x.ref), x]));
    for (const x of list) if (x.with && !x.d.has(N('Page'))) { const p = of.get(String(x.d.get(N('IRT')) || x.d.get(N('Parent')))); if (p) x.page = p.page; }
    const fields = [], walk = (a, up) => {
      for (const raw of a instanceof PDFArray ? a.asArray() : []) {
        const d = ctx.lookup(raw);
        if (!(d instanceof PDFDict)) continue;
        const name = [up, text(d.lookup(N('T')))].filter(Boolean).join('.'), v = d.lookup(N('V'));
        if (v !== undefined) fields.push({ name, value: v instanceof PDFName ? v.decodeText() : text(v) || (num(v) != null ? String(num(v)) : '') });
        walk(d.lookup(N('Kids')), name);
      }
    };
    walk(fdf.lookup(N('Fields')), '');
    return { file, list, fields, ctx };
  }

  /* ---------------- .xfdf: the same, written as XML ---------------- */
  const TYPES = { text: 'Text', line: 'Line', circle: 'Circle', square: 'Square', polygon: 'Polygon', polyline: 'PolyLine', highlight: 'Highlight', underline: 'Underline', squiggly: 'Squiggly', strikeout: 'StrikeOut', ink: 'Ink', stamp: 'Stamp', freetext: 'FreeText', caret: 'Caret', fileattachment: 'FileAttachment' };
  function fromXfdf(src) {
    const xml = new DOMParser().parseFromString(src, 'text/xml');
    if (xml.getElementsByTagName('parsererror').length) throw new Error('the file is damaged');
    const kids = (e, name) => [...(e ? e.children : [])].filter((x) => !name || x.localName === name), one = (e, name) => kids(e, name)[0] || null;
    const root = xml.documentElement, f = one(root, 'f'), ctx = PDFContext.create(), list = [], byName = new Map();
    const nums = (s) => String(s || '').split(/[\s,;]+/).filter(Boolean).map(Number).filter((v) => isFinite(v)), str = (s) => PDFHexString.fromText(String(s));
    const color = (s) => { const m = /^#?([0-9a-f]{6})$/i.exec(s || ''); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255) : null; };
    for (const e of kids(one(root, 'annots'))) {
      const st = TYPES[e.localName];
      if (!st) continue;
      const a = (k) => e.getAttribute(k), o = { Type: 'Annot', Subtype: st, Rect: nums(a('rect')).slice(0, 4) }, d = ctx.obj(o);
      if (o.Rect.length < 4) continue;
      const put = (k, v) => v != null && v !== '' && !(Array.isArray(v) && !v.length) && d.set(N(k), typeof v === 'string' ? str(v) : v instanceof PDFName ? v : ctx.obj(v));
      put('T', a('title')); put('Subj', a('subject')); put('NM', a('name')); put('M', a('date')); put('CreationDate', a('creationdate'));
      put('C', color(a('color'))); put('IC', color(a('interior-color'))); if (a('opacity')) put('CA', +a('opacity'));
      const con = one(e, 'contents'), rich = one(e, 'contents-richtext');
      put('Contents', con ? con.textContent : rich ? rich.textContent.trim() : '');
      const flags = { invisible: 1, hidden: 2, print: 4, nozoom: 8, norotate: 16, noview: 32, readonly: 64, locked: 128 };
      put('F', String(a('flags') || 'print').split(',').reduce((n, k) => n | (flags[k.trim().toLowerCase()] || 0), 0));
      const w = a('width'), dash = nums(a('dashes'));
      if (w || a('style')) put('BS', { W: w ? +w : 1, S: a('style') === 'dash' ? 'D' : 'S', ...(dash.length ? { D: dash } : {}) });
      if (a('style') === 'cloudy') put('BE', { S: 'C', I: +(a('intensity') || 1) });
      if (st === 'Line') {
        put('L', [...nums(a('start')), ...nums(a('end'))]);
        if (a('leaderLength')) put('LL', +a('leaderLength'));
        if (a('caption') === 'yes') put('Cap', true);
      }
      if (a('head') || a('tail')) put('LE', [N(a('head') || 'None'), N(a('tail') || 'None')]);
      const vs = one(e, 'vertices');
      if (vs) put('Vertices', nums(vs.textContent));
      if (a('coords')) put('QuadPoints', nums(a('coords')));
      const ink = one(e, 'inklist');
      if (ink) put('InkList', kids(ink, 'gesture').map((g) => nums(g.textContent)).filter((g) => g.length > 1));
      if (a('IT')) put('IT', N(a('IT')));
      if (a('icon')) put('Name', N(a('icon')));
      if (st === 'FreeText') {
        const da = one(e, 'defaultappearance'), ds = one(e, 'defaultstyle');
        put('DA', da ? da.textContent : '0 g /Helv 12 Tf');
        put('DS', ds ? ds.textContent : '');
        put('Q', { left: 0, centered: 1, center: 1, right: 2 }[a('justification')] || 0);
        put('CL', nums(a('callout')));
        put('RD', nums(a('fringe')));
      }
      if (st === 'FileAttachment') {
        const data = one(e, 'data'), raw = data ? data.textContent.replace(/\s+/g, '') : '';
        if (raw) {
          const hex = /^hex$/i.test(data.getAttribute('encoding') || ''), body = hex ? Uint8Array.from(raw.match(/../g) || [], (h) => parseInt(h, 16)) : Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
          const s = PDFLib.PDFRawStream.of(ctx.obj({ Type: 'EmbeddedFile', ...(/flate/i.test(data.getAttribute('filter') || '') ? { Filter: 'FlateDecode' } : {}) }), body);
          put('FS', { Type: 'Filespec', F: str(a('file') || 'Attachment'), UF: str(a('file') || 'Attachment'), EF: { F: ctx.register(s) } });
        }
      }
      const ref = ctx.register(d), x = { page: Math.max(0, parseInt(a('page'), 10) || 0), ref, d, with: false, to: a('inreplyto'), type: a('replyType') };
      if (a('name')) byName.set(a('name'), x);
      if (a('state')) { put('State', a('state')); put('StateModel', a('statemodel')); }
      list.push(x);
    }
    for (const x of list) {
      const p = x.to && byName.get(x.to);
      if (!p) continue;
      x.d.set(N('IRT'), p.ref);
      x.with = true;
      x.page = p.page;
    }
    const fields = [], walk = (e, up) => kids(e, 'field').forEach((x) => {
      const name = [up, x.getAttribute('name')].filter(Boolean).join('.'), v = kids(x, 'value');
      if (v.length) fields.push({ name, value: v.map((y) => y.textContent).join(', ') });
      walk(x, name);
    });
    walk(one(root, 'fields'), '');
    return { file: base(f && f.getAttribute('href')), list, fields, ctx };
  }

  /* ---------------- on sheets ---------------- */
  /** Every part of a markup but the way back to its page. */
  function copied(got, doc, list) {
    const c = PDFObjectCopier.for(got.ctx, doc.context), refs = [];
    for (const x of list) {
      for (const k of ['P', 'Page', 'StructParent']) x.d.delete(N(k));
      const r = c.copy(x.ref);
      refs.push(r);
    }
    return refs;
  }
  const SHEETS = [[612, 792], [612, 1008], [792, 1224], [1296, 1728], [1728, 2592], [2160, 3024], [2592, 3456]];
  /** Blank sheets big enough for them: the usual sizes. */
  function blanks(got) {
    const out = [];
    for (let i = 0; i < Math.max(1, got.pages); i++) {
      let w = 1, h = 1;
      for (const x of got.list) {
        const r = x.page === i && !x.with ? x.d.lookup(N('Rect')) : null;
        if (!(r instanceof PDFArray)) continue;
        const v = r.asArray().map((y) => num(got.ctx.lookup(y)) || 0);
        w = Math.max(w, v[0], v[2]);
        h = Math.max(h, v[1], v[3]);
      }
      const fit = SHEETS.flatMap(([a, b]) => [[a, b], [b, a]]).find(([a, b]) => w <= a && h <= b) || [Math.ceil(w + 36), Math.ceil(h + 36)];
      out.push({ box: [0, 0, ...fit], turn: 0 });
    }
    // (one set is all one size: the biggest)
    const top = out.reduce((a, b) => (b.box[2] * b.box[3] > a.box[2] * a.box[3] ? b : a));
    return out.map(() => top);
  }
  /** sheets: [{ box: [x0, y0, x1, y1], turn }] as they are in the drawing. */
  async function paper(got, sheets) {
    const doc = await PDFDocument.create();
    sheets.forEach((s, i) => {
      const [x0, y0, x1, y1] = s.box, p = doc.addPage([x1 - x0, y1 - y0]);
      p.setMediaBox(x0, y0, x1 - x0, y1 - y0);
      if (s.turn) p.setRotation(PDFLib.degrees(s.turn));
      const list = got.list.filter((x) => x.page === i);
      if (list.length) p.node.set(N('Annots'), doc.context.obj(copied(got, doc, list)));
    });
    return doc.save({ useObjectStreams: false });
  }
  /** What's on those sheets still (from: that PDF, the ones that can be edited taken off), put on a PDF's own: { bytes, n }. */
  async function onto(bytes, from) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }), src = await PDFDocument.load(from), pages = doc.getPages();
    if (doc.isEncrypted) return { bytes, n: 0 };
    let n = 0;
    src.getPages().forEach((p, i) => {
      const l = p.node.Annots();
      if (!l || !l.size() || !pages[i]) return;
      const c = PDFObjectCopier.for(src.context, doc.context), node = pages[i].node, have = node.Annots(), all = have ? have.asArray().slice() : [];
      const names = new Set(all.map((r) => doc.context.lookup(r)).filter((d) => d instanceof PDFDict).map((d) => text(d.lookup(N('NM')))).filter(Boolean));
      for (const raw of l.asArray()) {
        const d = src.context.lookup(raw);
        if (!(d instanceof PDFDict) || names.has(text(d.lookup(N('NM'))))) continue; // (there already)
        d.delete(N('P'));
        const st = d.lookup(N('Subtype'));
        if (st !== N('Popup') && !(d.lookup(N('AP')) instanceof PDFDict)) continue; // (nothing to see)
        const r = c.copy(raw instanceof PDFRef ? raw : src.context.register(d));
        const e = doc.context.lookup(r);
        if (e instanceof PDFDict) e.set(N('P'), pages[i].ref);
        all.push(r);
        if (st !== N('Popup')) n++;
      }
      node.set(N('Annots'), doc.context.obj(all));
    });
    return { bytes: n ? await doc.save() : bytes, n };
  }
  /** A form's answers, put in the PDF's own form: { bytes, n }. */
  async function fill(bytes, fields) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const form = doc.getForm(), have = new Map(form.getFields().map((f) => [f.getName(), f]));
    let n = 0;
    for (const { name, value } of fields) {
      const f = have.get(name);
      if (!f) continue;
      try {
        if (f instanceof PDFLib.PDFTextField) f.setText(value);
        else if (f instanceof PDFLib.PDFCheckBox) (value && !/^(off|no|false|0)$/i.test(value) ? f.check() : f.uncheck());
        else if (f instanceof PDFLib.PDFRadioGroup || f instanceof PDFLib.PDFDropdown || f instanceof PDFLib.PDFOptionList) f.select(value);
        else continue;
        n++;
      } catch (e) {
        console.warn(`Could not fill in ${name}`, e);
      }
    }
    return { bytes: n ? await doc.save() : bytes, n };
  }
  PE.fdf = { kindOf, read, paper, blanks, onto, fill };
})();
