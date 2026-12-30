/* Writes markups into a PDF with pdf-lib, and does page-level edits
 * (turned, moved, taken out, brought in from another PDF). */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const { PDFDocument, StandardFonts, rgb, degrees, BlendMode, LineCapStyle, pushGraphicsState, popGraphicsState, setGraphicsState, concatTransformationMatrix, drawObject } = PDFLib;
  const isPng = (b) => b && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  async function embedPicture(doc, bytes) {
    try {
      return isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    } catch (e) {
      return null;
    }
  }

  /** A stamp's logo (a data: URL), embedded once per file however often it's used. */
  async function dataPicture(doc, src, cache) {
    if (!cache.has(src)) {
      let img = null;
      try {
        const bin = atob(String(src).slice(String(src).indexOf(',') + 1)), u8 = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        img = await embedPicture(doc, u8);
      } catch (e) { img = null; }
      cache.set(src, img);
    }
    return cache.get(src);
  }

  function hexToRgb(hex) {
    const h = String(hex || '#000000').replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }

  // Standard fonts only support WinAnsi; swap anything else for a safe char.
  function sanitize(str, font) {
    let out = '';
    for (const ch of String(str)) {
      try {
        font.encodeText(ch);
        out += ch;
      } catch (e) {
        out += ch === '’' || ch === '‘' ? "'" : '?';
      }
    }
    return out;
  }

  /** Isolate existing page content in q/Q so its graphics state can't leak into ours. */
  function isolate(doc, page) {
    page.node.normalize();
    const ctx = doc.context;
    const start = ctx.register(ctx.contentStream([pushGraphicsState()]));
    const end = ctx.register(ctx.contentStream([popGraphicsState()]));
    page.node.wrapContentStreams(start, end);
  }

  /**
   * @param {Uint8Array} bytes  source PDF
   * @param {Array} annots      markups
   * @param {Array} viewports   pdf.js viewports at scale 1 (one per page)
   * @param {Function} scaleFor (pageIndex) => scale object
   */
  async function flatten(bytes, annots, viewports, scaleFor, opts) {
    opts = opts || {};
    const media = opts.media || new Map();
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    doc.getInfoDict().delete(PDFName.of('IshStudio')); // (the access schedule has tenants' phone numbers: not in a copy to send)
    doc.getInfoDict().delete(PDFName.of('IshTeam')); // (nor the subs' contracts and payments)
    try {
      // (nor which team it's in)
      const k = PDFName.of('IshItems'), v = doc.getInfoDict().get(k), { subs, ...o } = v ? JSON.parse(v.decodeText()) : {};
      if (subs) doc.getInfoDict().set(k, PDFHexString.fromText(JSON.stringify(o)));
    } catch (e) {
      doc.getInfoDict().delete(PDFName.of('IshItems'));
    }
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const faces = await embedFaces(doc, annots, font, bold);
    const pages = doc.getPages();
    const touched = new Set();
    // photos lie underneath the other markups, as on screen
    const ordered = [...annots.filter((a) => a.type === 'image'), ...annots.filter((a) => a.type !== 'image' && a.type !== 'space' && a.type !== 'viewport' && a.type !== 'link')];

    const drawnFrom = new Map(); // page -> where this flatten's drawing starts in its content
    const logos = new Map(); // stamps' logos, once each
    for (const a of ordered) {
      const page = pages[a.page];
      const vp = viewports[a.page];
      if (!page || !vp) continue;
      if (!touched.has(a.page)) {
        isolate(doc, page);
        touched.add(a.page);
        drawnFrom.set(a.page, page.node.Contents().size()); // what's drawn from here on is this flatten's
      }
      const toPdf = (x, y) => vp.convertToPdfPoint(x, y);
      const tf = (x, y) => {
        const q = toPdf(x, y);
        return [q[0], -q[1]]; // drawSvgPath flips y
      };
      const rot = ((vp.rotation % 360) + 360) % 360;
      const ops = PE.geo.shapeOps(a, { scale: scaleFor(a.page, a) });

      if (a.type === 'image') {
        const m = a.media && media.get(a.media);
        const img = m && m.bytes ? await embedPicture(doc, m.bytes) : null;
        if (img) {
          const r = PE.geo.rectFrom(a.points[0], a.points[1] || a.points[0]);
          const BL = toPdf(r.x, r.y + r.h), BR = toPdf(r.x + r.w, r.y + r.h), TL = toPdf(r.x, r.y);
          const op = a.style && a.style.opacity != null ? +a.style.opacity : 1;
          const im = page.node.newXObject('Im', img.ref);
          const gs = page.node.newExtGState('GS', doc.context.obj({ Type: 'ExtGState', ca: op, CA: op }));
          page.pushOperators(pushGraphicsState(), setGraphicsState(gs),
            concatTransformationMatrix(BR[0] - BL[0], BR[1] - BL[1], TL[0] - BL[0], TL[1] - BL[1], BL[0], BL[1]), drawObject(im), popGraphicsState());
        }
      }

      for (const p of ops.paths) {
        if (!p.cmds.length) continue;
        const opt = { x: 0, y: 0 };
        if (p.stroke && p.width > 0) {
          opt.borderColor = hexToRgb(p.stroke);
          opt.borderWidth = p.width;
          opt.borderOpacity = p.opacity;
          opt.borderLineCap = p.cap === 'butt' ? LineCapStyle.Butt : LineCapStyle.Round;
          if (p.dash) opt.borderDashArray = p.dash;
        }
        if (p.fill) {
          opt.color = hexToRgb(p.fill);
          opt.opacity = p.fillOpacity;
        }
        if (!opt.borderColor && !opt.color) continue;
        if (p.blend === 'multiply') opt.blendMode = BlendMode.Multiply;
        page.drawSvgPath(PE.geo.cmdsToD(p.cmds, tf), opt);
      }
      for (const im of ops.images || []) {
        const img = await dataPicture(doc, im.src, logos);
        if (!img) continue;
        const BL = toPdf(im.x, im.y + im.h), BR = toPdf(im.x + im.w, im.y + im.h), TL = toPdf(im.x, im.y);
        const op = im.opacity == null ? 1 : +im.opacity;
        const xo = page.node.newXObject('Im', img.ref);
        const gs = page.node.newExtGState('GS', doc.context.obj({ Type: 'ExtGState', ca: op, CA: op }));
        page.pushOperators(pushGraphicsState(), setGraphicsState(gs),
          concatTransformationMatrix(BR[0] - BL[0], BR[1] - BL[1], TL[0] - BL[0], TL[1] - BL[1], BL[0], BL[1]), drawObject(xo), popGraphicsState());
      }

      for (const t of ops.texts) {
        const f = faceFont(faces, t, font, bold);
        const txt = sanitize(t.text, f);
        if (!txt.trim()) continue;
        const w = f.widthOfTextAtSize(txt, t.size);
        const x = t.align === 'center' ? t.x - w / 2 : t.align === 'right' ? t.x - w : t.x;
        const q = toPdf(x, t.y);
        page.drawText(txt, {
          x: q[0], y: q[1], size: t.size, font: f,
          color: hexToRgb(t.color), opacity: t.opacity == null ? 1 : t.opacity,
          rotate: degrees(rot),
        });
      }
    }
    // photos and files on markups can't be seen on a flattened page: keep them as attachments of the PDF
    const files = [];
    for (const a of annots) {
      const what = [a.subject || PE.geo.TYPE_NAMES[a.type], a.label].filter(Boolean).join(' - ');
      (a.photos || []).forEach((ph, i) => {
        const m = media.get(ph.id);
        const where = `Photo ${i + 1} of ${a.photos.length} - ${what}, page ${a.page + 1}`;
        if (m && m.bytes) files.push({ bytes: m.bytes, type: m.type, name: ph.name || `Photo ${i + 1}.jpg`, desc: ph.desc ? `${ph.desc} (${where})` : where, date: ph.added });
      });
      if (a.type === 'attachment' && a.media) {
        const m = media.get(a.media);
        if (m && m.bytes) files.push({ bytes: m.bytes, type: a.mime || m.type, name: a.fileName || m.name, desc: a.comment || `Page ${a.page + 1}` });
      }
    }
    // links to other sheets aren't drawn: they stay links, to follow in Bluebeam or Acrobat
    for (const a of annots) if (a.type === 'link') addLink(doc, a, viewports, opts);
    const df = opts.docFiles || {};
    updateEmbeddedFiles(doc, [...files, ...(df.add || [])], df.remove || [], df.edits);
    // flattened in the drawing: the markups they were (as Bluebeam drew them) leave its page
    if (opts.drop) dropAnnots(doc, opts.drop.refs, opts.drop.ids);
    // kept to unflatten: this flatten's drawing tagged on each page, and the markups it was in the file
    if (opts.keep) {
      for (const [pi, n0] of drawnFrom) {
        const arr = pages[pi].node.Contents();
        for (let k = n0; arr instanceof PDFArray && k < arr.size(); k++) {
          const st = doc.context.lookup(arr.get(k));
          if (st && st.dict) st.dict.set(PDFName.of(FLAT_KEY), PDFString.of(opts.keep.id));
        }
      }
      const kept = flattenedIn(doc);
      kept.push({ id: opts.keep.id, at: opts.keep.at, by: opts.keep.by || '', markups: opts.keep.markups });
      doc.getInfoDict().set(PDFName.of(FLAT_LIST), txt(JSON.stringify(kept)));
    }
    if (opts.layers) layerRefs(doc, opts.layers);
    if (opts.pageLabels !== undefined) setPageLabels(doc, opts.pageLabels);
    if (opts.bookmarks !== undefined) setOutlines(doc, opts.bookmarks);
    doc.setModificationDate(new Date());
    doc.setProducer('PDFSmith');
    return doc.save();
  }

  async function rotatePages(bytes, list, delta) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    for (const index of list) {
      const page = doc.getPage(index), cur = page.getRotation().angle || 0;
      page.setRotation(degrees((((cur + delta) % 360) + 360) % 360));
      turnRevs(doc, index, delta);
    }
    return doc.save();
  }

  /** The words read on scanned sheets, put on their pages unseen, each where it is on the sheet: Find, copying and other
   *  programs have them as they have any text. list: [{ page, words: [{ t, from: [x, y], to: [x, y], size }] }], PDF points. */
  async function addText(bytes, list) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true }), font = await doc.embedFont(StandardFonts.Helvetica), n = (v) => +v.toFixed(3);
    for (const { page: i, words } of list) {
      const page = doc.getPage(i);
      page.node.set(PDFName.of('PDFSmithRead'), PDFBool.True); // (read, even with nothing on it: not again, on any device)
      if (!words.length) continue;
      isolate(doc, page);
      const f = page.node.newFontDictionary('Read', font.ref).toString();
      let cs = 'q BT 3 Tr\n';
      for (const w of words) {
        const t = sanitize(w.t, font), dx = w.to[0] - w.from[0], dy = w.to[1] - w.from[1], len = Math.hypot(dx, dy), wide = font.widthOfTextAtSize(t, w.size);
        if (!t || !(len > 0) || !(wide > 0)) continue;
        const c = dx / len, s = dy / len;
        cs += `${f} ${n(w.size)} Tf ${n((len / wide) * 100)} Tz ${n(c)} ${n(s)} ${n(-s)} ${n(c)} ${n(w.from[0])} ${n(w.from[1])} Tm ${font.encodeText(t).toString()} Tj\n`;
      }
      page.node.addContentStream(doc.context.register(doc.context.flateStream(cs + 'ET Q\n')));
    }
    return doc.save();
  }

  /** Of these sheets ([{ page, none: hardly any text }]), the ones to read: no text, or a picture of a sheet (a scan) with only a
   *  stamp's or a title's words over it. Not the ones read already, nor one with next to nothing drawn on it (a blank sheet). */
  async function toRead(bytes, list) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }), N = (k) => PDFName.of(k);
    let drawn = 0; // bytes of drawing on it (its lines, lettering drawn as lines)
    const long = (o) => (o && o.contents ? o.contents.length : o && o.asArray ? o.asArray().reduce((t, x) => t + long(doc.context.lookup(x)), 0) : 0);
    const dots = (res, deep) => { // in the pictures on it
      const xs = res && doc.context.lookup(res.get(N('XObject')));
      let n = 0;
      if (xs && xs.entries) for (const [, v] of xs.entries()) {
        const o = doc.context.lookup(v), d = o && o.dict, kind = d && doc.context.lookup(d.get(N('Subtype'))), num = (k) => { const x = doc.context.lookup(d.get(N(k))); return x && x.asNumber ? x.asNumber() : 0; };
        if (kind === N('Image')) n += num('Width') * num('Height');
        else if (kind === N('Form') && deep < 3) drawn += long(o), n += dots(doc.context.lookup(d.get(N('Resources'))), deep + 1);
      }
      return n;
    };
    return list.filter(({ page: i, none }) => {
      try {
        const g = doc.getPage(i), res = g.node.Resources(), fonts = res && doc.context.lookup(res.get(N('Font')));
        if (g.node.get(N('PDFSmithRead')) || (fonts && fonts.keys && fonts.keys().some((k) => k.asString().startsWith('/Read-')))) return false; // (its words in it already)
        const { width, height } = g.getSize();
        drawn = long(doc.context.lookup(g.node.get(N('Contents'))));
        const pics = dots(res, 0);
        return none ? pics > 0 || drawn > 2000 : pics >= (width / 72) * (height / 72) * 60 * 60;
      } catch (e) { return none; }
    }).map((x) => x.page);
  }

  /** Pages with the same drawing as a sheet's (a typical floor's plan, once for each of its floors): the drawing is in the file
   *  once. list: [{ src, at, tag }] in the order they go in — src: the sheet's page as it is now, at: the new page's place then,
   *  tag: the floor, written on it (writeFloor). files: { bytes, orig }, changed alike. */
  async function floorPages(files, list) {
    const out = [];
    for (const b of [files.bytes, files.orig]) {
      if (!b) {
        out.push(null);
        continue;
      }
      const doc = await PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false });
      const font = await doc.embedFont(StandardFonts.HelveticaBold), pages = doc.getPages().slice();
      for (const x of list) {
        const page = twinPage(doc, pages[x.src].node, (d) => subOf(d) === 'Link' && !d.has(N(APP_KEY)));
        if (x.tag) writeFloor(doc, page, x.tag, font);
        doc.insertPage(x.at, page);
        shiftRevs(doc, x.at, 1);
        shiftFlat(doc, x.at, 1);
      }
      out.push(await doc.save());
    }
    return { bytes: out[0], orig: out[1] };
  }
  /** Another page with a page's drawing: the drawing itself is shared, the rest is its own (what's written on one isn't on the
   *  other). Markups flattened into the page stay on that one. keep(d): the annotations it gets a copy of. */
  function twinPage(doc, node, keep) {
    const ctx = doc.context, map = new Map(), not = new Set(['Parent', 'Annots', 'B', 'AA', 'StructParents', 'Thumb', 'PresSteps']);
    for (const [k, v] of node.entries()) if (!not.has(k.decodeText())) map.set(k, v);
    for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) {
      const v = node.getInheritableAttribute(N(k)); // (the page tree's, where the page has none of its own)
      if (v) map.set(N(k), v);
    }
    const c = node.lookup(N('Contents')), raws = c instanceof PDFArray ? c.asArray() : node.get(N('Contents')) ? [node.get(N('Contents'))] : [];
    map.set(N('Contents'), ctx.obj(raws.filter((raw) => { const st = ctx.lookup(raw); return !(st && st.dict && st.dict.has(N(FLAT_KEY))); })));
    const r = ctx.lookup(map.get(N('Resources')));
    if (r instanceof PDFDict) {
      const own = r.clone(ctx);
      for (const k of ['Font', 'XObject', 'ExtGState', 'Properties']) if (own.lookup(N(k)) instanceof PDFDict) own.set(N(k), own.lookup(N(k)).clone(ctx));
      map.set(N('Resources'), own);
    }
    if (map.get(N('VP')) && ctx.lookup(map.get(N('VP'))) instanceof PDFArray) map.set(N('VP'), ctx.lookup(map.get(N('VP'))).clone(ctx));
    const leaf = PDFPageLeaf.fromMapWithContext(map, ctx), ref = ctx.register(leaf), page = PDFPage.of(leaf, ref, doc), arr = node.Annots(), mine = [];
    for (const raw of arr ? arr.asArray() : []) {
      const d = ctx.lookup(raw);
      if (!(d instanceof PDFDict) || !keep(d)) continue;
      const own = d.clone(ctx);
      own.set(N('P'), ref);
      own.delete(N('StructParent'));
      mine.push(ctx.register(own));
    }
    if (mine.length) leaf.set(N('Annots'), ctx.obj(mine));
    return page;
  }
  /** The floor on a typical sheet's page: "-5F" by the title block's number (or A-104.00-5F, where that has no room after it), its own
   *  title over the sheet's, and a bar saying the page was added. tag: [{ quad (its corners), bar, text: [{ t, from, to (its line, in the
   *  page's points), size }] }]. */
  function writeFloor(doc, page, tag, font) {
    const n = (v) => +v.toFixed(3), light = '0.859 0.918 0.996 rg', dark = '0.071 0.29 0.612 rg';
    isolate(doc, page);
    const f = page.node.newFontDictionary('Floor', font.ref).toString(), out = [];
    for (const b of tag) {
      out.push(`q ${b.bar ? dark : light} ${b.quad.map((p, k) => `${n(p[0])} ${n(p[1])} ${k ? 'l' : 'm'}`).join(' ')} h f ${b.bar ? '1 g' : dark}`);
      for (const x of b.text) {
        const t = sanitize(x.t, font), dx = x.to[0] - x.from[0], dy = x.to[1] - x.from[1], len = Math.hypot(dx, dy), wide = font.widthOfTextAtSize(t, x.size), c = dx / len, s = dy / len;
        if (t && len > 0 && wide > 0) out.push(`BT ${f} ${n(x.size)} Tf ${n((len / wide) * 100)} Tz ${n(c)} ${n(s)} ${n(-s)} ${n(c)} ${n(x.from[0])} ${n(x.from[1])} Tm ${font.encodeText(t).toString()} Tj ET`);
      }
      out.push('Q');
    }
    page.node.addContentStream(doc.context.register(doc.context.flateStream(out.join(' ') + '\n')));
  }

  async function newDocument() {
    const doc = await PDFDocument.create();
    doc.addPage([1224, 792]); // 17x11 tabloid landscape
    return doc.save();
  }

  /* ------------------------------------------------------------------
   * Editable markups: write each markup as a standard PDF annotation
   * (Square, Circle, Line, PolyLine, Polygon, Ink, FreeText, Stamp) with
   * author, subject, comment and date, plus measurement dictionaries
   * (/Measure + /IT LineDimension, PolygonDimension…). Bluebeam Revu and
   * Acrobat list these in their markups panels and can edit them. Each
   * annotation carries an appearance stream drawn from the same shape ops
   * as the screen, so it looks identical in every viewer.
   * ------------------------------------------------------------------ */
  const { PDFName, PDFString, PDFHexString, PDFArray, PDFDict, PDFNumber, PDFBool, PDFRef, PDFPage, PDFPageLeaf } = PDFLib;
  const APP_KEY = 'IshMarkup';
  const r1 = (v) => Math.round(v * 10) / 10;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  /** Fingerprint of the fields other programs change when a markup is edited. */
  function sigOf(rect, contents, color, subj, author, ca) {
    return JSON.stringify([(rect || []).map(r1), contents || '', (color || []).map(r3), subj || '', author || '', r3(ca == null ? 1 : ca)]);
  }
  const num = (n) => {
    const r = Math.round(n * 1000) / 1000;
    return Object.is(r, -0) ? '0' : String(r);
  };
  const rgbArr = (hex) => {
    const c = hexToRgb(hex);
    return [c.red, c.green, c.blue];
  };
  const txt = (s) => PDFHexString.fromText(String(s == null ? '' : s));
  /* text faces: Helvetica, Times and Courier — plain, bold, italic or both (the PDF's standard fonts: nothing embedded) */
  const FACES = {
    helv: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'],
    times: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'],
    cour: ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'],
  };
  const FACE_RES = { helv: ['Helv', 'HelvB', 'HelvI', 'HelvBI'], times: ['TiRo', 'TiBo', 'TiIt', 'TiBI'], cour: ['Cour', 'CoBo', 'CoOb', 'CoBO'] };
  const FACE_FAMILY = { helv: 'Helvetica', times: 'Times New Roman', cour: 'Courier New' };
  const faceKey = (f) => (FACES[f] ? f : 'helv');
  const faceIdx = (t) => (t && t.bold ? 1 : 0) + (t && t.italic ? 2 : 0);
  const faceRes = (t) => FACE_RES[faceKey(t && t.font)][faceIdx(t)];
  const styled = (s) => !!(s && (s.bold || s.italic || (s.font && s.font !== 'helv')));
  /** The fonts the text boxes use, ready by name (Helvetica and its bold are always there). */
  async function embedFaces(doc, annots, font, bold) {
    const out = { Helvetica: font, 'Helvetica-Bold': bold };
    for (const a of annots || []) {
      const s = a && a.style;
      if (!a || (a.type !== 'text' && a.type !== 'callout') || !styled(s)) continue;
      const nm = FACES[faceKey(s.font)][faceIdx(s)];
      if (!out[nm]) out[nm] = await doc.embedFont(nm);
    }
    return out;
  }
  const faceFont = (faces, t, font, bold) => faces[FACES[faceKey(t.font)][faceIdx(t)]] || (t.bold ? bold : font);
  const xmlEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  /** A styled text box as Bluebeam and Acrobat keep it: its default style (DS) and rich text (RC). */
  function richText(text, s, fs, color) {
    const fam = FACE_FAMILY[faceKey(s.font)];
    const al = s.align === 'center' || s.align === 'right' ? s.align : 'left';
    const css = `font-size:${fs}pt;text-align:${al};color:${color};font-weight:${s.bold ? 'bold' : 'normal'};font-style:${s.italic ? 'italic' : 'normal'};font-family:${fam};font-stretch:normal`;
    const paras = String(text || '').split('\n').map((l) => `<p dir="ltr">${l ? xmlEsc(l) : '&#160;'}</p>`).join('');
    return {
      ds: `font: ${s.italic ? 'italic ' : ''}${s.bold ? 'bold ' : ''}${fs}pt ${fam}; text-align:${al}; color:${color}`,
      rc: `<?xml version="1.0"?><body xmlns="http://www.w3.org/1999/xhtml" xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/" xfa:APIVersion="Acrobat:11.0.23" xfa:spec="2.0.2" style="${css}">${paras}</body>`,
    };
  }
  /** A line's ends as the PDF's line endings (/LE): Bluebeam's start and end styles (a dot: a circle filled with its color). */
  const LE_NAMES = { none: 'None', open: 'OpenArrow', closed: 'ClosedArrow', circle: 'Circle', dot: 'Circle', square: 'Square', diamond: 'Diamond', slash: 'Slash', bar: 'Butt' };
  function setEnds(d, a) {
    const hs = PE.geo.headsOf(a);
    d.LE = hs.map((h) => PDFName.of(LE_NAMES[h] || 'None'));
    if (hs.includes('dot')) d.IC = rgbArr((a.style && a.style.stroke) || '#000000');
  }
  /** Plain ASCII as a literal string (what Bluebeam writes), anything else as Unicode. */
  const ptxt = (s) => (/^[\x20-\x7e]*$/.test(String(s)) ? PDFString.of(String(s).replace(/[\\()]/g, '\\$&')) : txt(s));

  /* ---------------- page labels (/PageLabels, Bluebeam's Page Labels) ---------------- */
  const ROMAN = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  function roman(n) {
    let s = '';
    for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; }
    return s;
  }
  const letters = (n) => String.fromCharCode(97 + ((n - 1) % 26)).repeat(Math.floor((n - 1) / 26) + 1);
  /** A page number in a label style: D 1 2 3, r i ii iii, R I II III, a a b c, A A B C ('' = none). */
  function labelNumber(style, n) {
    n = Math.max(1, Math.floor(+n) || 1);
    if (style === 'D') return String(n);
    if (style === 'r') return roman(n);
    if (style === 'R') return roman(n).toUpperCase();
    if (style === 'a') return letters(n);
    if (style === 'A') return letters(n).toUpperCase();
    return '';
  }
  const rangeLabel = (r, page) => (r.prefix || '') + (r.style ? labelNumber(r.style, r.start + page - r.page) : '');
  /** The number a whole label is in a style ("iv" → 4, "C" → 3), or 0. */
  function styledNumber(L, style) {
    if (style === 'r' || style === 'R') {
      if (!(style === 'r' ? /^[ivxlcdm]+$/ : /^[IVXLCDM]+$/).test(L)) return 0;
      const vals = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
      const s = L.toLowerCase();
      let n = 0;
      for (let k = 0; k < s.length; k++) n += vals[s[k]] < (vals[s[k + 1]] || 0) ? -vals[s[k]] : vals[s[k]];
      return n > 0 && roman(n) === s ? n : 0;
    }
    if (style === 'a' || style === 'A') {
      if (!(style === 'a' ? /^([a-z])\1*$/ : /^([A-Z])\1*$/).test(L)) return 0;
      return (L.length - 1) * 26 + (L.toLowerCase().charCodeAt(0) - 96);
    }
    return 0;
  }
  /** Labels page by page → as few ranges as PDF page labels need ("A-101, A-102, A-103" is one: "A-" from 101). */
  function labelRanges(labels) {
    const out = [];
    let cur = null;
    labels.forEach((L, i) => {
      L = String(L == null ? '' : L);
      if (cur && cur.style && rangeLabel(cur, i) === L) return; // carries on
      const next = labels[i + 1] != null ? String(labels[i + 1]) : null;
      const cands = [];
      const m = /^(.*?)([1-9]\d*)$/.exec(L);
      if (m) cands.push({ style: 'D', prefix: m[1], start: +m[2] });
      for (const st of ['r', 'R', 'a', 'A']) {
        const n = styledNumber(L, st);
        if (n) cands.push({ style: st, prefix: '', start: n });
      }
      // the style the next page's label follows on in (C, D → letters; C, CI → roman)
      const fit = next != null && cands.find((c) => rangeLabel({ ...c, page: 0 }, 1) === next);
      cur = { page: i, ...(fit || (m ? cands[0] : { style: '', prefix: L, start: 1 })) };
      out.push(cur);
    });
    return out;
  }
  /** Write the page labels (null: none, back to 1, 2, 3). */
  function setPageLabels(doc, labels) {
    const N = PDFName.of;
    const n = doc.getPageCount();
    if (!labels || !labels.length || labels.every((l, i) => String(l) === String(i + 1))) {
      doc.catalog.delete(N('PageLabels'));
      return;
    }
    const list = Array.from({ length: n }, (_, i) => (labels[i] != null && String(labels[i]) !== '' ? String(labels[i]) : String(i + 1)));
    const nums = [];
    for (const r of labelRanges(list)) {
      const d = doc.context.obj({ Type: 'PageLabel' });
      if (r.style) d.set(N('S'), N(r.style));
      if (r.prefix) d.set(N('P'), ptxt(r.prefix));
      if (r.style && r.start !== 1) d.set(N('St'), PDFNumber.of(r.start));
      nums.push(PDFNumber.of(r.page), d);
    }
    doc.catalog.set(N('PageLabels'), doc.context.register(doc.context.obj({ Nums: nums })));
  }

  /* ---------------- bookmarks (/Outlines, Bluebeam's Bookmarks panel) ---------------- */
  /** How many items show: the open ones' children count too. */
  const shownCount = (items) => (items || []).reduce((t, b) => t + 1 + (b.open !== false && b.items && b.items.length ? shownCount(b.items) : 0), 0);
  /** Bookmarks [{title, page, left, top, url, open, items}] → the PDF's outline (null: none). */
  function setOutlines(doc, list) {
    const N = PDFName.of, ctx = doc.context;
    if (!list || !list.length) {
      doc.catalog.delete(N('Outlines'));
      return;
    }
    const pages = doc.getPages();
    const rootRef = ctx.nextRef();
    const build = (items, parentRef) => {
      const refs = items.map(() => ctx.nextRef());
      items.forEach((b, k) => {
        const d = ctx.obj({});
        d.set(N('Title'), ptxt(b.title || 'Untitled'));
        d.set(N('Parent'), parentRef);
        if (k > 0) d.set(N('Prev'), refs[k - 1]);
        if (k < items.length - 1) d.set(N('Next'), refs[k + 1]);
        if (b.url) d.set(N('A'), ctx.obj({ S: 'URI', URI: PDFString.of(String(b.url)) }));
        else if (b.page != null && pages.length) {
          const pg = pages[Math.max(0, Math.min(pages.length - 1, b.page | 0))];
          // the spot it was made at (PDF points, from the bottom-left), zoom unchanged; else the whole page
          const at = b.top != null || b.left != null;
          d.set(N('Dest'), ctx.obj(at ? [pg.ref, N('XYZ'), b.left != null ? PDFNumber.of(+b.left) : PDFLib.PDFNull, b.top != null ? PDFNumber.of(+b.top) : PDFLib.PDFNull, PDFLib.PDFNull] : [pg.ref, N('Fit')]));
        }
        if (b.items && b.items.length) {
          const kids = build(b.items, refs[k]);
          d.set(N('First'), kids[0]);
          d.set(N('Last'), kids[kids.length - 1]);
          const c = shownCount(b.items);
          d.set(N('Count'), PDFNumber.of(b.open === false ? -c : c));
        }
        ctx.assign(refs[k], d);
      });
      return refs;
    };
    const top = build(list, rootRef);
    ctx.assign(rootRef, ctx.obj({ Type: 'Outlines', First: top[0], Last: top[top.length - 1], Count: PDFNumber.of(shownCount(list)) }));
    doc.catalog.set(N('Outlines'), rootRef);
  }

  const ANNOT_TYPE = {
    pen: 'Ink', highlight: 'Ink', texthl: 'Highlight', line: 'Line', arrow: 'Line', length: 'Line', rect: 'Square', ellipse: 'Circle',
    cloud: 'Polygon', polycloud: 'Polygon', polygon: 'Polygon', area: 'Polygon', polyline: 'PolyLine',
    polylength: 'PolyLine', perimeter: 'PolyLine', text: 'FreeText', callout: 'FreeText', stamp: 'Stamp', count: 'Circle',
    volume: 'Polygon', diameter: 'Circle', angle: 'PolyLine', dimension: 'Line', image: 'Stamp', attachment: 'FileAttachment',
    punch: 'Stamp', // a stamp keeps the numbered pin exactly as drawn in Bluebeam
    photopin: 'Stamp', // the pin as drawn; its photos beside it, each a camera icon Bluebeam opens
    legend: 'Stamp', // the table as drawn; it comes back here as a legend that keeps up
  };
  /** A description's trade and contractor, before its words: "[Electrical · A&R Elec.]", "[Electrical]" or "[Contractor: A&R Elec.]". */
  const obsTag = (trade, con) => (trade || con ? `[${con ? (trade ? `${trade} · ${con}` : `Contractor: ${con}`) : trade}]` : '');
  /** First line of a punch item's comment in Bluebeam: "Punch #12 · Open · Trade: Drywall · Contractor: Tindel · Location: Room 401 Bedroom Closet · Floor: 4th floor". */
  function punchLine(p, where) {
    const w = where || { loc: p.loc || '', above: '' };
    return [`Punch #${p.no}`, p.status || 'Open', p.trade ? `Trade: ${p.trade}` : '', p.con ? `Contractor: ${p.con}` : '', w.loc ? `Location: ${w.loc}` : '', w.above || ''].filter(Boolean).join(' · ');
  }

  /* ---------- embedded files (photos and attachments travel inside the PDF) ---------- */
  const safeAscii = (n) => String(n).replace(/[^\x20-\x7e]/g, '_').replace(/[()\\]/g, '_');
  /** File specification with the file embedded: what a file attachment or the Attachments panel opens. */
  function fileSpec(ctx, f) {
    const when = PDFString.fromDate(f.date ? new Date(f.date) : new Date());
    const ef = ctx.register(ctx.stream(f.bytes, {
      Type: 'EmbeddedFile', Subtype: f.type || 'application/octet-stream',
      Params: ctx.obj({ Size: f.bytes.length, CreationDate: when, ModDate: when }),
    }));
    const name = String(f.name || 'attachment');
    const spec = { Type: 'Filespec', F: PDFString.of(safeAscii(name)), UF: txt(name), EF: ctx.obj({ F: ef, UF: ef }) };
    if (f.desc) spec.Desc = txt(f.desc);
    return ctx.obj(spec);
  }
  const strText = (v) => (v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : '');
  function nameTree(node, out, depth) {
    if (!(node instanceof PDFDict) || depth > 32) return out;
    const arr = node.lookup(PDFName.of('Names'));
    if (arr instanceof PDFArray) for (let i = 0; i + 1 < arr.size(); i += 2) out.push({ key: arr.get(i), text: strText(arr.lookup(i)), value: arr.get(i + 1) });
    const kids = node.lookup(PDFName.of('Kids'));
    if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) nameTree(kids.lookup(i), out, depth + 1);
    return out;
  }
  /** Add files to, or remove them from, the PDF's own attachments (Bluebeam's / Acrobat's Attachments panel). */
  function updateEmbeddedFiles(doc, add, remove, edits) {
    add = add || [];
    const gone = new Set(remove || []);
    const descs = Object.entries(edits || {});
    if (!add.length && !gone.size && !descs.length) return;
    const ctx = doc.context, N = (k) => PDFName.of(k);
    let names = doc.catalog.lookup(N('Names'));
    if (!(names instanceof PDFDict)) {
      if (!add.length) return;
      names = ctx.obj({});
      doc.catalog.set(N('Names'), names);
    }
    let root = names.lookup(N('EmbeddedFiles'));
    if (!(root instanceof PDFDict)) {
      if (!add.length) return;
      root = ctx.obj({});
      names.set(N('EmbeddedFiles'), ctx.register(root));
    }
    const entries = nameTree(root, [], 0).filter((e) => !gone.has(e.text));
    for (const e of entries) {
      if (!descs.length || !Object.prototype.hasOwnProperty.call(edits, e.text)) continue;
      const fs = ctx.lookup(e.value);
      if (!(fs instanceof PDFDict)) continue;
      const v = String(edits[e.text] || '').trim();
      if (v) fs.set(N('Desc'), txt(v));
      else fs.delete(N('Desc'));
    }
    if (!add.length && !gone.size) return; // descriptions only: the list itself stays as it is
    const used = new Set(entries.map((e) => e.text));
    for (const f of add) {
      const base = String(f.name || 'attachment');
      let key = base;
      for (let n = 2; used.has(key); n++) key = base.replace(/(\.[^.]*)?$/, (ext) => ` (${n})${ext || ''}`);
      used.add(key);
      entries.push({ key: txt(key), text: key, value: ctx.register(fileSpec(ctx, { ...f, name: key })) });
    }
    entries.sort((x, y) => (x.text < y.text ? -1 : x.text > y.text ? 1 : 0));
    root.delete(N('Kids'));
    root.delete(N('Limits'));
    root.set(N('Names'), ctx.obj(entries.flatMap((e) => [e.key, e.value])));
  }

  /** Descriptions of the files attached to the PDF itself, by name. */
  async function attachmentDescriptions(bytes) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const names = doc.catalog.lookup(PDFName.of('Names'));
    const root = names instanceof PDFDict ? names.lookup(PDFName.of('EmbeddedFiles')) : null;
    const out = {};
    for (const e of nameTree(root, [], 0)) {
      const fs = doc.context.lookup(e.value);
      if (fs instanceof PDFDict) out[e.text] = strText(fs.lookup(PDFName.of('Desc')));
    }
    return out;
  }

  /** Photos on a markup are saved as file attachments (camera icons) right beside it. */
  function photoItems(a, vp, scale, media, space) {
    const b = PE.geo.markupBBox(a, { scale });
    const W = 18, H = 15, gap = 3;
    let x = b.x + b.w + gap;
    if (x + W > vp.width) x = Math.max(0, b.x - gap - W);
    let what = [a.subject || PE.geo.TYPE_NAMES[a.type], a.label].filter(Boolean).join(' – ');
    if (a.punch) what = `Punch #${a.punch.no}` + (a.type === 'punch' ? '' : ` (${what})`);
    if (space) what += ` · ${space}`; // which floor / apartment / room the photo is from
    return a.photos.map((ph, i) => {
      const y = Math.max(0, Math.min(vp.height - H, b.y + i * (H + gap)));
      const m = media.get(ph.id);
      const label = `Photo ${i + 1} of ${a.photos.length}${ph.after ? ' (after the work)' : ''}`;
      const several = Array.isArray(ph.obs) && ph.obs.length > 1;      // several observations: the description has them all, a line each with its trade
      const desc = String(ph.desc || '').trim(), trade = String(ph.trade || '').trim(), con = String(ph.con || '').trim(), say = several ? desc : [obsTag(trade, con), desc].filter(Boolean).join(' ');
      return {
        type: 'attachment', id: `${a.id}-photo${i + 1}`, page: a.page, points: [[x, y], [x + W, y + H]],
        style: { stroke: '#1f6feb', width: 1, opacity: 1 }, mime: (m && m.type) || 'image/jpeg', media: ph.id,
        fileName: ph.name || `Photo ${i + 1}.jpg`, subject: 'Photo', author: a.author || '', created: ph.added || a.created,
        // Bluebeam shows this as the comment (markups list) and the file's description (File Attachments)
        comment: say ? `${say}\n— ${label}, ${what}` : `${label} — ${what}`, fileDesc: say || `${label} — ${what}`,
        photo: { of: a, n: i + 1, desc, trade, con, ...(ph.after ? { after: String(ph.after) } : {}), ...(Array.isArray(ph.obs) && ph.obs.length ? { obs: ph.obs } : {}), orig: ph.orig, marks: ph.marks },
      };
    });
  }

  /** A length or dimension pulled out from what it measures: its leader lines (/LL from the measured points, which
   *  stay in /L; /LLE past the line; no gap, /LLO 0). Positive pulls to the side clockwise from the line's direction. */
  function leaders(d, a) {
    // its text moved along the line: the caption's offset from the middle (/CO), as PDF and Bluebeam keep it
    const q0 = a.points[0], q1 = a.points[1] || a.points[0];
    if (a.labelAt != null && q0 && q1) d.CO = [Math.round((+a.labelAt - 0.5) * Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) * 1000) / 1000, 0];
    const off = +a.offset || 0;
    if (!off) return;
    d.LL = Math.round(off * 1000) / 1000;
    d.LLE = Math.round(PE.geo.leaderExt(a) * 1000) / 1000;
    d.LLO = 0;
  }
  function measureDict(ctx, scale) {
    const fmt = (u, c) => ctx.obj({ Type: 'NumberFormat', U: PDFString.of(u), C: c, D: 100, F: 'D', RT: PDFString.of(''), RD: PDFString.of('.') });
    const area = PE.geo.UNITS[scale.unit].area;
    return ctx.obj({
      Type: 'Measure',
      Subtype: 'RL',
      R: PDFString.of(scale.name || ''),
      X: [fmt(scale.unit, scale.unitsPerPt)],
      D: [fmt(scale.unit, 1)],
      A: [fmt(area, 1)],
    });
  }

  /**
   * opts.base  — the PDF as it was opened, still containing other programs' markups (e.g. Bluebeam)
   * opts.keep  — Set of their object refs ("12 0 R") left exactly as they were (untouched in PDFSmith)
   * opts.patch — Map markup id -> ref: edited markups, updated inside the original object so the
   *              other program's own data (Bluebeam's dimension settings etc.) survives
   * Any other markup of a kind PDFSmith reads is replaced by PDFSmith's version (or removed if deleted).
   * opts.media    — Map media id -> {bytes, name, type}: photos and attached files
   * opts.docFiles — {add: [{bytes, name, type, desc}], remove: [names]} for the PDF's own attachments
   * opts.report   — filled with {missing: [...]} photos/files that could not be found
   */
  async function annotate(bytes, annots, viewports, scaleFor, opts) {
    opts = opts || {};
    const keep = opts.keep || new Set();
    const patch = opts.patch || new Map();
    const media = opts.media || new Map();
    const report = opts.report || {};
    report.missing = [];
    const doc = await PDFDocument.load(opts.base || bytes, { ignoreEncryption: true });
    const ctx = doc.context;
    if (opts.base) pruneManaged(doc, keep, new Set(patch.values()));
    const layerMap = opts.layers ? layerRefs(doc, opts.layers) : new Map(); // layer name -> its OCG
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const faces = await embedFaces(doc, annots, font, bold);
    const pages = doc.getPages();
    const pictures = new Map(); // media id -> embedded image (once per file, however often it's used)
    const logos = new Map(); // stamps' logos (data: URLs) -> embedded image
    const pictureFor = async (id) => {
      if (!pictures.has(id)) {
        const m = media.get(id);
        pictures.set(id, m && m.bytes ? await embedPicture(doc, m.bytes) : null);
      }
      return pictures.get(id);
    };
    const list = [];
    const front = new Map(); // page -> photos put first in its markup list
    for (const a of annots) {
      if (a.type === 'space' || a.type === 'viewport') continue; // spaces are kept in the document info, viewports in the page's /VP
      list.push(a);
      if (a.photos && a.photos.length && viewports[a.page]) list.push(...photoItems(a, viewports[a.page], scaleFor(a.page, a), media, opts.spaceOf ? opts.spaceOf(a) : ''));
    }

    for (const a of list) {
      // another program's markup that wasn't touched: its original object stays in the file as is
      if (opts.base && a.origin && keep.has(a.origin.ref)) continue;
      if (a.type === 'link') {
        addLink(doc, a, viewports, opts);
        continue;
      }
      const page = pages[a.page];
      const vp = viewports[a.page];
      if (!page || !vp) continue;
      const P = (pt) => vp.convertToPdfPoint(pt[0], pt[1]);
      const flat = (pts) => pts.flatMap((pt) => P(pt));
      const rot = ((vp.rotation % 360) + 360) % 360;
      const scale = scaleFor(a.page, a);
      const ops = PE.geo.shapeOps(a, { scale });
      const s = a.style || {};
      const patchRef = patch.get(a.id) && parseRef(patch.get(a.id));
      const orig = patchRef && ctx.lookup(patchRef);
      // a file attachment carries its file (an edited original keeps the one it had)
      let spec = null;
      if (a.type === 'attachment' && !(orig instanceof PDFDict && orig.has(PDFName.of('FS')))) {
        const m = a.media && media.get(a.media);
        if (!m || !m.bytes) {
          report.missing.push(a.fileName || 'attachment');
          continue;
        }
        spec = fileSpec(ctx, { bytes: m.bytes, name: a.fileName || m.name, type: a.mime || m.type, desc: a.fileDesc || a.comment, date: a.created });
      }

      // Split counts into one marker annotation per item.
      const parts = a.type === 'count'
        ? a.points.map((q, i) => ({ pts: [q], ops: { paths: [ops.paths[i]], texts: [ops.texts[i]] }, n: i + 1 }))
        : [{ pts: a.points, ops }];

      for (const part of parts) {
        // ---- appearance stream (page coordinates, BBox == Rect) ----
        const gs = {};
        let gsN = 0;
        const gsFor = (CA, ca, blend) => {
          const key = `${CA}|${ca}|${blend || ''}`;
          if (!gs[key]) {
            const d = { Type: 'ExtGState', CA: CA, ca: ca };
            if (blend) d.BM = 'Multiply';
            gs[key] = { name: 'GS' + gsN++, dict: ctx.obj(d) };
          }
          return gs[key].name;
        };
        let cs = '';
        const usedFonts = {};
        const xs = [], ys = [];
        const ext = (pt, pad) => { xs.push(pt[0] - pad, pt[0] + pad); ys.push(pt[1] - pad, pt[1] + pad); };
        const xobjects = {};
        if (a.type === 'image') {
          // the photo itself, mapped onto its box (upright as shown, on rotated pages too)
          const r = PE.geo.rectFrom(part.pts[0], part.pts[1] || part.pts[0]);
          const BL = P([r.x, r.y + r.h]), BR = P([r.x + r.w, r.y + r.h]), TL = P([r.x, r.y]), TR = P([r.x + r.w, r.y]);
          [BL, BR, TL, TR].forEach((q) => ext(q, 0));
          const img = a.media ? await pictureFor(a.media) : null;
          const op = s.opacity == null ? 1 : +s.opacity;
          const xy = (q) => `${num(q[0])} ${num(q[1])}`;
          if (img) {
            xobjects.Im0 = img.ref;
            cs += `q /${gsFor(op, op)} gs ${num(BR[0] - BL[0])} ${num(BR[1] - BL[1])} ${num(TL[0] - BL[0])} ${num(TL[1] - BL[1])} ${xy(BL)} cm /Im0 Do Q\n`;
          } else {
            report.missing.push(a.fileName || 'photo');
            cs += `q 0.88 0.88 0.88 rg ${xy(BL)} m ${xy(BR)} l ${xy(TR)} l ${xy(TL)} l h f 0.55 0.55 0.55 RG 1 w ${xy(BL)} m ${xy(TR)} l ${xy(BR)} m ${xy(TL)} l S Q\n`;
          }
        }
        for (const p of part.ops.paths) {
          if (!p || !p.cmds.length) continue;
          const stroke = p.stroke && p.width > 0, fill = !!p.fill;
          if (!stroke && !fill) continue;
          const g = gsFor(stroke ? p.opacity : 1, fill ? p.fillOpacity : 1, p.blend === 'multiply');
          cs += `q /${g} gs `;
          if (stroke) {
            cs += `${rgbArr(p.stroke).map(num).join(' ')} RG ${num(p.width)} w ${p.cap === 'butt' ? 0 : 1} J 1 j `;
            if (p.dash) cs += `[${p.dash.map(num).join(' ')}] 0 d `;
          }
          if (fill) cs += `${rgbArr(p.fill).map(num).join(' ')} rg `;
          const pad = stroke ? p.width / 2 + 1 : 1;
          for (const c of p.cmds) {
            if (c[0] === 'Z') { cs += 'h '; continue; }
            const pts = c[0] === 'C' ? [[c[1], c[2]], [c[3], c[4]], [c[5], c[6]]] : [[c[1], c[2]]];
            const conv = pts.map(P);
            conv.forEach((q) => ext(q, pad));
            cs += conv.map((q) => `${num(q[0])} ${num(q[1])}`).join(' ') + ` ${c[0] === 'M' ? 'm' : c[0] === 'L' ? 'l' : 'c'} `;
          }
          cs += `${stroke && fill ? 'B' : stroke ? 'S' : 'f'} Q\n`;
        }
        for (const im of part.ops.images || []) {
          // a stamp's logo, mapped onto its place (upright as shown, on rotated pages too)
          const img = await dataPicture(doc, im.src, logos);
          if (!img) continue;
          const nm = 'Im' + Object.keys(xobjects).length;
          xobjects[nm] = img.ref;
          const BL = P([im.x, im.y + im.h]), BR = P([im.x + im.w, im.y + im.h]), TL = P([im.x, im.y]), TR = P([im.x + im.w, im.y]);
          [BL, BR, TL, TR].forEach((q) => ext(q, 0));
          const op = im.opacity == null ? 1 : +im.opacity;
          cs += `q /${gsFor(op, op)} gs ${num(BR[0] - BL[0])} ${num(BR[1] - BL[1])} ${num(TL[0] - BL[0])} ${num(TL[1] - BL[1])} ${num(BL[0])} ${num(BL[1])} cm /${nm} Do Q\n`;
        }
        for (const t of part.ops.texts) {
          if (!t) continue;
          const f = faceFont(faces, t, font, bold);
          usedFonts[faceRes(t)] = f.ref;
          const str = sanitize(t.text, f);
          if (!str.trim()) continue;
          const w = f.widthOfTextAtSize(str, t.size);
          const x = t.align === 'center' ? t.x - w / 2 : t.align === 'right' ? t.x - w : t.x;
          const o = P([x, t.y]);
          const cos = Math.cos((rot * Math.PI) / 180), sin = Math.sin((rot * Math.PI) / 180);
          const g = gsFor(t.opacity == null ? 1 : t.opacity, t.opacity == null ? 1 : t.opacity);
          cs += `q /${g} gs BT /${faceRes(t)} ${num(t.size)} Tf ${rgbArr(t.color).map(num).join(' ')} rg ` +
            `${num(cos)} ${num(sin)} ${num(-sin)} ${num(cos)} ${num(o[0])} ${num(o[1])} Tm ${f.encodeText(str).toString()} Tj ET Q\n`;
          ext(P([x, t.y - t.size]), 2); ext(P([x + w, t.y + t.size * 0.3]), 2);
        }
        if (!xs.length) continue;
        const rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        const extG = {};
        Object.values(gs).forEach((v) => (extG[v.name] = v.dict));
        const res = { ExtGState: ctx.obj(extG), Font: ctx.obj({ Helv: font.ref, HelvB: bold.ref, ...usedFonts }) };
        if (Object.keys(xobjects).length) res.XObject = ctx.obj(xobjects);
        const ap = ctx.register(ctx.stream(cs, {
          Type: 'XObject', Subtype: 'Form', BBox: rect,
          Resources: ctx.obj(res),
        }));

        // ---- annotation dictionary ----
        const subtype = ANNOT_TYPE[a.type];
        const m = PE.geo.measure(a, scale);
        const created = a.created ? new Date(a.created) : new Date();
        const d = {
          Type: 'Annot', Subtype: subtype, Rect: rect, F: a.locked ? 4 | 128 : 4, P: page.ref, // 128: Locked (Bluebeam's Lock)
          NM: txt(a.id + (part.n ? '-' + part.n : '')),
          T: txt(a.author || ''),
          Subj: txt(a.subject || PE.geo.TYPE_NAMES[a.type]),
          CreationDate: PDFString.fromDate(created),
          M: PDFString.fromDate(new Date()),
          C: rgbArr(s.stroke || '#000000'),
          CA: s.opacity == null ? 1 : +s.opacity,
          AP: ctx.obj({ N: ap }),
        };
        // on a layer: the PDF's optional content group (Bluebeam's and Acrobat's layers)
        const lay = a.layer || (a.photo && a.photo.of && a.photo.of.layer);
        if (lay && layerMap.has(lay)) d.OC = layerMap.get(lay);
        const w = s.width == null ? 1 : +s.width;
        d.BS = ctx.obj(s.dash ? { Type: 'Border', W: w, S: 'D', D: [w * 4 + 2, w * 3 + 2] } : { Type: 'Border', W: w, S: 'S' });
        if (s.fill && ['Square', 'Circle', 'Polygon', 'FreeText'].includes(subtype)) d.IC = rgbArr(s.fill);
        let contents = a.comment || '';
        if (m) contents = a.type === 'count' ? `Count ${part.n} of ${a.points.length}` : m.text + (contents ? `\n${contents}` : '');

        const pts = part.pts;
        switch (a.type) {
          case 'pen':
          case 'highlight':
            d.InkList = PE.geo.strokesOf({ points: pts, breaks: a.breaks }).map(flat);
            break;
          case 'texthl':
            // (its corners in the order Acrobat and Bluebeam write them: top left, top right, bottom left, bottom right)
            d.QuadPoints = PE.geo.quadsOf({ points: pts }).flatMap((q) => flat([q[0], q[1], q[3], q[2]]));
            delete d.BS;
            if (!contents) contents = a.text || ''; // the words, where there's no note
            break;
          case 'dimension': {
            // a line whose caption is the typed value (shown by Bluebeam and Acrobat)
            d.L = flat(pts.slice(0, 2));
            setEnds(d, a);
            leaders(d, a);
            const v = String(a.text || '').trim();
            if (v) {
              d.Cap = true;
              d.CP = 'Inline';
              contents = v;
            }
            break;
          }
          case 'line':
          case 'arrow':
          case 'length':
            d.L = flat(pts.slice(0, 2));
            if (a.type !== 'length') setEnds(d, a);
            if (a.type === 'length') {
              d.IT = 'LineDimension';
              d.Measure = measureDict(ctx, scale);
              d.LE = [PDFName.of('Butt'), PDFName.of('Butt')];
              d.Cap = true;
              leaders(d, a);
            }
            break;
          case 'rect':
          case 'ellipse':
            break;
          case 'count': {
            const r = Math.max(4, (+s.fontSize || 12) * 0.5);
            const c = P(pts[0]);
            d.Rect = [c[0] - r - 1, c[1] - r - 1, c[0] + r + 1, c[1] + r + 1];
            d.Rect = [Math.min(d.Rect[0], rect[0]), Math.min(d.Rect[1], rect[1]), Math.max(d.Rect[2], rect[2]), Math.max(d.Rect[3], rect[3])];
            break;
          }
          case 'cloud': {
            const r = PE.geo.rectFrom(pts[0], pts[1]);
            d.Vertices = flat([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]);
            d.IT = 'PolygonCloud';
            d.BE = ctx.obj({ S: 'C', I: 1 });
            break;
          }
          case 'polycloud':
            d.Vertices = flat(pts);
            d.IT = 'PolygonCloud';
            d.BE = ctx.obj({ S: 'C', I: 1 });
            break;
          case 'polygon':
            d.Vertices = flat(pts);
            break;
          case 'area':
          case 'volume':
            d.Vertices = flat(pts);
            d.IT = 'PolygonDimension';
            d.Measure = measureDict(ctx, scale);
            break;
          case 'diameter':
            d.Measure = measureDict(ctx, scale);
            break;
          case 'angle':
            d.Vertices = flat(pts.slice(0, 3));
            break;
          case 'polyline':
            d.Vertices = flat(pts);
            setEnds(d, a);
            break;
          case 'polylength':
          case 'perimeter':
            d.Vertices = flat(a.type === 'perimeter' ? [...pts, pts[0]] : pts);
            d.IT = 'PolyLineDimension';
            d.Measure = measureDict(ctx, scale);
            break;
          case 'text':
          case 'callout': {
            contents = a.text || '';
            const fs = +s.fontSize || 12;
            d.DA = PDFString.of(`/${faceRes(s)} ${num(fs)} Tf ${rgbArr(s.textColor || s.stroke || '#000000').map(num).join(' ')} rg`);
            d.Q = s.align === 'center' ? 1 : s.align === 'right' ? 2 : 0;
            // bold, italic, Times or Courier: kept the way Bluebeam keeps them, so they stay when it's edited there
            if (styled(s)) {
              const rt = richText(a.text, s, num(fs), s.textColor || s.stroke || '#000000');
              d.DS = txt(rt.ds);
              d.RC = txt(rt.rc);
            }
            if (a.type === 'callout') {
              d.IT = 'FreeTextCallout';
              const box = [P(pts[1]), P(pts[2])];
              const bx0 = Math.min(box[0][0], box[1][0]), by0 = Math.min(box[0][1], box[1][1]);
              const bx1 = Math.max(box[0][0], box[1][0]), by1 = Math.max(box[0][1], box[1][1]);
              const tip = P(pts[0]);
              const anchor = tip[0] < bx0 || tip[0] > bx1 ? [tip[0] < bx0 ? bx0 : bx1, (by0 + by1) / 2] : [(bx0 + bx1) / 2, tip[1] < by0 ? by0 : by1];
              d.CL = [tip[0], tip[1], anchor[0], anchor[1], anchor[0], anchor[1]];
              d.LE = 'ClosedArrow';
              d.RD = [bx0 - rect[0], by0 - rect[1], rect[2] - bx1, rect[3] - by1].map((v) => Math.max(0, v));
            }
            break;
          }
          case 'legend': {
            // what it lists, as text too (Bluebeam's markups list, Acrobat's comments)
            d.Name = 'Legend';
            const lg = a.legend || {};
            contents = [lg.title == null ? 'Legend' : lg.title, ...(lg.rows || []).map((r) => `${r.name}: ${r.n}${r.q ? `, ${r.q}` : ''}`)].join('\n');
            break;
          }
          case 'stamp':
            d.Name = String(a.text || 'Stamp').replace(/[^A-Za-z0-9]+/g, '') || 'Stamp';
            // all it says (its checkboxes as [X] or [ ]): what Bluebeam's markups list shows
            contents = [a.stamp ? a.stamp.lines.map((l) => (l.kind === 'check' ? `${l.checked ? '[X]' : '[ ]'} ${l.text || ''}` : l.text)).filter((t) => String(t || '').trim()).join('\n') : a.text, a.comment].filter(Boolean).join('\n');
            break;
          case 'image': {
            d.Name = 'Image';
            // (several observations: the comment has them all, each with its trade)
            contents = [!a.punch && !(Array.isArray(a.obs) && a.obs.length > 1) ? obsTag(a.trade, a.con) : '', a.comment || ''].filter(Boolean).join(' ');
            const sp = opts.spaceOf ? opts.spaceOf(a) : '';
            if (sp) contents += (contents ? '\n' : '') + `Space: ${sp}`; // shown in Bluebeam with the photo
            break;
          }
          case 'punch':
            d.Name = 'Punch';
            d.C = rgbArr((PE.geo.PUNCH_COLORS || {})[(a.punch && a.punch.status) || 'Open'] || s.stroke || '#d32f2f');
            contents = a.comment || '';
            break;
          case 'photopin': {
            d.Name = 'PhotoPin';
            const n = (a.photos || []).length;
            contents = [a.comment, `${n} photo${n === 1 ? '' : 's'} here`].filter(Boolean).join('\n');
            break;
          }
          case 'attachment':
            // Bluebeam / Acrobat open the file on double-click and list it in their Attachments panel
            d.Name = 'Paperclip';
            if (spec) d.FS = spec;
            contents = a.comment || a.fileName || '';
            break;
        }
        // punch items: number, status, trade and location lead the comment Bluebeam shows
        const where = a.punch && !a.photo && opts.punchWhere ? opts.punchWhere(a) : null;
        if (a.punch && !a.photo) contents = punchLine(a.punch, where) + (contents ? `\n${contents}` : '');
        // item details (specification, submittal, approval, RFI, delivery) as the comment's last line
        const detLine = !a.photo && opts.detailsLineOf ? opts.detailsLineOf(a) : '';
        if (detLine) contents = (contents ? contents + '\n' : '') + detLine;
        d.Contents = txt(contents);
        // App data so this app can restore the markup exactly when the file comes back.
        // `sig` lets the importer detect edits made in another program.
        const data = { v: 1, sig: sigOf(d.Rect, contents, d.C, a.subject || PE.geo.TYPE_NAMES[a.type], a.author || '', d.CA), scale };
        if (a.photo) {
          // a photo on a markup: which markup it belongs to, so PDFSmith puts it back there
          const par = a.photo.of;
          Object.assign(data, { photoOf: par.id, mediaId: a.media, name: a.fileName, n: a.photo.n, added: a.created, desc: a.photo.desc, ...(a.photo.trade ? { trade: a.photo.trade } : {}), ...(a.photo.con ? { con: a.photo.con } : {}), ...(a.photo.obs ? { obs: a.photo.obs } : {}), ...(a.photo.after ? { after: a.photo.after } : {}) });
          if (a.photo.orig) Object.assign(data, { orig: a.photo.orig, marks: a.photo.marks });
          if (par.origin) Object.assign(data, { ofRef: par.origin.ref, ofPart: par.origin.part || 0 });
          delete data.scale;
        } else if (a.type === 'count') Object.assign(data, { group: a.id, part: part.n, of: a.points.length, markup: { ...a, points: [] } });
        else data.markup = a;
        if (where) data.loc = where.loc; // the location as written, to tell a later change in Bluebeam from the spaces' own
        d[APP_KEY] = txt(JSON.stringify(data));
        let ref;
        if (orig instanceof PDFDict) {
          // edited markup from another program: update it in place, keep everything else it stores
          ref = patchRef;
          const skip = new Set(['Type', 'P', 'NM', 'CreationDate', 'T', 'F']);
          for (const [k, v] of Object.entries(d)) if (!skip.has(k) && v !== undefined) orig.set(PDFName.of(k), ctx.obj(v));
          // its flags as they were, but locked or not as it is now
          const f0 = orig.lookup(PDFName.of('F'));
          const fv = f0 instanceof PDFNumber ? f0.asNumber() : 4;
          orig.set(PDFName.of('F'), PDFNumber.of(a.locked ? fv | 128 : fv & ~128));
          if (!d.OC) orig.delete(PDFName.of('OC')); // taken off its layer
          orig.delete(PDFName.of('AS'));
          if (orig.has(PDFName.of('RC'))) orig.delete(PDFName.of('RC')); // stale rich text would hide the new text
          // a length or dimension put back onto what it measures: no leader lines left over
          if ((a.type === 'length' || a.type === 'dimension') && !(+a.offset)) for (const k of ['LL', 'LLE', 'LLO']) orig.delete(PDFName.of(k));
          if ((a.type === 'length' || a.type === 'dimension') && a.labelAt == null) orig.delete(PDFName.of('CO'));
        } else {
          ref = ctx.register(ctx.obj(d));
          page.node.addAnnot(ref);
          if (a.type === 'image') {
            // first in the page's list = drawn underneath the other markups (as PDFSmith shows it)
            const arr = page.node.Annots();
            const at = front.get(a.page) || 0;
            arr.remove(arr.size() - 1);
            arr.insert(at, ref);
            front.set(a.page, at + 1);
          }
        }
        // Review status as a standard state reply (what Acrobat and Revu use for status).
        // A count's points each get their own: "Completed" once that one is checked off.
        const k0 = part.n ? part.n - 1 : -1;
        const ptDone = k0 >= 0 && (a.status === 'Completed' || !!(a.donePts && a.donePts[k0]));
        const status = k0 < 0 ? a.status : ptDone ? 'Completed' : k0 === 0 && a.status !== 'Completed' ? a.status : '';
        if (status) {
          const r = d.Rect;
          let when = status === 'Completed' ? new Date((ptDone && a.donePts && a.donePts[k0]) || a.doneAt || Date.now()) : new Date();
          if (isNaN(when)) when = new Date();
          const who = (status === 'Completed' && ((k0 >= 0 && a.donePtsBy && a.donePtsBy[k0]) || a.doneBy)) || a.author || '';
          const st = ctx.obj({
            Type: 'Annot', Subtype: 'Text', Rect: [r[0], r[3] - 20, r[0] + 20, r[3]], F: 30, P: page.ref,
            IRT: ref, T: txt(who), NM: txt(a.id + '-status' + (k0 > 0 ? '-' + part.n : '')), M: PDFString.fromDate(when),
            Contents: txt(`${who} set status to ${status}`.trim()),
            State: PDFString.of(status), StateModel: PDFString.of('Review'), Name: 'Comment',
          });
          page.node.addAnnot(ctx.register(st));
        }
      }
    }
    const df = opts.docFiles || {};
    updateEmbeddedFiles(doc, df.add, df.remove, df.edits);
    // PDFSmith's spaces (floor › apartment › room…) travel in the document info
    if (opts.spacesJson) doc.getInfoDict().set(PDFName.of('IshSpaces'), txt(opts.spacesJson));
    // and the items' details
    if (opts.itemsJson) doc.getInfoDict().set(PDFName.of('IshItems'), txt(opts.itemsJson));
    else if (opts.itemsJson === null) doc.getInfoDict().delete(PDFName.of('IshItems'));
    // and the record of the sheets Auto Sheets indexed (View › Sheets › Index Report)
    if (opts.sheetIndexJson) doc.getInfoDict().set(PDFName.of('IshSheetIndex'), txt(opts.sheetIndexJson));
    // and the schedules and keynotes (View › Schedules): what the tags on the plans name
    if (opts.tradesJson) doc.getInfoDict().set(PDFName.of('IshTrades'), txt(opts.tradesJson));
    else if (opts.tradesJson === null) doc.getInfoDict().delete(PDFName.of('IshTrades'));
    if (opts.consJson) doc.getInfoDict().set(PDFName.of('IshContractors'), txt(opts.consJson));
    else if (opts.consJson === null) doc.getInfoDict().delete(PDFName.of('IshContractors'));
    if (opts.schedulesJson) doc.getInfoDict().set(PDFName.of('IshSchedules'), txt(opts.schedulesJson));
    else if (opts.schedulesJson === null) doc.getInfoDict().delete(PDFName.of('IshSchedules'));
    if (opts.studioJson) doc.getInfoDict().set(PDFName.of('IshStudio'), txt(opts.studioJson));
    else if (opts.studioJson === null) doc.getInfoDict().delete(PDFName.of('IshStudio'));
    if (opts.teamJson) doc.getInfoDict().set(PDFName.of('IshTeam'), txt(opts.teamJson));
    else if (opts.teamJson === null) doc.getInfoDict().delete(PDFName.of('IshTeam'));
    // page labels and bookmarks, when they were changed in PDFSmith (else the file's own stay as they are)
    if (opts.pageLabels !== undefined) setPageLabels(doc, opts.pageLabels);
    if (opts.bookmarks !== undefined) setOutlines(doc, opts.bookmarks);
    if (opts.scaleViewports) setViewports(doc, opts.scaleViewports);
    doc.setModificationDate(new Date());
    doc.setProducer('PDFSmith');
    return doc.save();
  }

  /* ---------------- links to other sheets: Link annotations that go to the page (Bluebeam's hyperlinks) ---------------- */
  /** A link markup as the PDF's own Link annotation: a box with no border that goes to its sheet, fitted. */
  function addLink(doc, a, viewports, opts) {
    const pages = doc.getPages(), ctx = doc.context;
    const page = pages[a.page], vp = viewports[a.page];
    const t = a.link && a.link.page;
    if (!page || !vp || t == null || !pages[t] || !a.points || a.points.length < 2) return null;
    const c0 = vp.convertToPdfPoint(a.points[0][0], a.points[0][1]), c1 = vp.convertToPdfPoint(a.points[1][0], a.points[1][1]);
    const rect = [Math.min(c0[0], c1[0]), Math.min(c0[1], c1[1]), Math.max(c0[0], c1[0]), Math.max(c0[1], c1[1])].map((v) => Math.round(v * 100) / 100);
    const label = (opts && opts.labelOf ? opts.labelOf(t) : '') || (a.link && a.link.label) || `page ${t + 1}`;
    // "Link to A-501": also how PDFSmith knows its own links when the file comes back
    const contents = `Link to ${label}`;
    const markup = { ...a, link: { ...a.link, label } };
    const d = {
      Type: 'Annot', Subtype: 'Link', Rect: rect, F: 4, P: page.ref, NM: txt(a.id),
      Border: [0, 0, 0], H: 'I', Dest: [pages[t].ref, PDFName.of('Fit')],
      Contents: txt(contents),
      [APP_KEY]: txt(JSON.stringify({ v: 1, sig: sigOf(rect, contents, null, '', '', 1), markup })),
    };
    const ref = ctx.register(ctx.obj(d));
    page.node.addAnnot(ref);
    return ref;
  }

  /* ---------------- viewports (/VP): a detail on a sheet with its own scale, as Bluebeam and Acrobat keep it ---------------- */
  const vpArea = (b) => Math.abs((b[2] - b[0]) * (b[3] - b[1]));
  /** A viewport's box, lower-left and upper-right. */
  function vpBox(d) {
    const v = d.lookup(PDFName.of('BBox'));
    if (!(v instanceof PDFArray) || v.size() < 4) return null;
    const n = v.asArray().slice(0, 4).map((x) => (x instanceof PDFNumber ? x.asNumber() : NaN));
    if (n.some((x) => !isFinite(x))) return null;
    return [Math.min(n[0], n[2]), Math.min(n[1], n[3]), Math.max(n[0], n[2]), Math.max(n[1], n[3])];
  }
  /** The scale a measure dictionary gives: units per point and the unit (as the markups' are read). */
  function measureFrom(meas, ctx) {
    const N = (k) => PDFName.of(k);
    const fmts = (k) => {
      const v = meas.lookup(N(k));
      return (v instanceof PDFArray ? v.asArray().map((x) => ctx.lookup(x)) : []).filter((x) => x instanceof PDFDict).map((x) => {
        const c = x.lookup(N('C')), u = x.lookup(N('U'));
        return { C: c instanceof PDFNumber ? c.asNumber() : 0, U: u instanceof PDFString || u instanceof PDFHexString ? u.decodeText() : '' };
      });
    };
    const X = fmts('X'), D = fmts('D');
    if (!X[0] || !(X[0].C > 0)) return null;
    const dC = D[0] && D[0].C > 0 ? D[0].C : 1;
    const r = meas.lookup(N('R'));
    return { unitsPerPt: X[0].C * dC, unit: (D[0] && D[0].U) || X[0].U, name: r instanceof PDFString || r instanceof PDFHexString ? r.decodeText() : '' };
  }
  const isRL = (meas) => {
    const st = meas.lookup(PDFName.of('Subtype'));
    return !(st instanceof PDFName) || st.decodeText() === 'RL';
  };
  const pageArea = (page) => {
    const b = page.getCropBox();
    return Math.max(1, b.width * b.height);
  };
  /** Each page's viewports with a scale (a box over the whole page is the page's scale). */
  function readViewports(doc) {
    const ctx = doc.context, N = (k) => PDFName.of(k);
    const out = [];
    doc.getPages().forEach((page, pi) => {
      const arr = page.node.lookup(N('VP'));
      if (!(arr instanceof PDFArray)) return;
      arr.asArray().forEach((raw, k) => {
        const d = ctx.lookup(raw);
        if (!(d instanceof PDFDict)) return;
        const meas = d.lookup(N('Measure'));
        const bbox = vpBox(d);
        if (!bbox || !(meas instanceof PDFDict) || !isRL(meas)) return;
        const measure = measureFrom(meas, ctx);
        if (!measure) return;
        const nm = d.lookup(N('Name'));
        out.push({ page: pi, k, bbox, measure, name: nm instanceof PDFString || nm instanceof PDFHexString ? nm.decodeText() : '', full: vpArea(bbox) >= 0.9 * pageArea(page) });
      });
    });
    return out;
  }
  async function extractViewports(bytes) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    return doc.isEncrypted ? [] : readViewports(doc);
  }
  /** Every page's viewports into its /VP, for Bluebeam and Acrobat. What PDFSmith doesn't manage stays as it was
   *  (map viewports, and a box over the whole page — its scale brought up to date); a viewport unchanged since the
   *  file was opened keeps its own entry (and whatever else the other program keeps in it). Readers take the last
   *  viewport that holds a point, so the bigger ones go first and a detail inside another wins. */
  function setViewports(doc, sv) {
    const ctx = doc.context, N = (k) => PDFName.of(k);
    const near = (a, b) => Math.abs(a - b) <= 0.5;
    doc.getPages().forEach((page, i) => {
      const mine = ((sv.pages && sv.pages[i]) || []).map((v) => ({ ...v, raw: null }));
      const orig = page.node.lookup(N('VP'));
      if (!(orig instanceof PDFArray) && !mine.length) return;
      const keep = [];
      if (orig instanceof PDFArray) {
        for (const raw of orig.asArray()) {
          const d = ctx.lookup(raw);
          if (!(d instanceof PDFDict)) continue;
          const meas = d.lookup(N('Measure'));
          const bbox = vpBox(d);
          if (!(meas instanceof PDFDict) || !isRL(meas) || !bbox) {
            keep.push(raw);
            continue;
          }
          const m = measureFrom(meas, ctx);
          if (vpArea(bbox) >= 0.9 * pageArea(page)) {
            const ps = sv.pageScales && sv.pageScales[i];
            if (ps && (!m || Math.abs(m.unitsPerPt - ps.unitsPerPt) / ps.unitsPerPt > 1e-6)) d.set(N('Measure'), measureDict(ctx, ps));
            keep.push(raw);
            continue;
          }
          // a detail: kept as it is when PDFSmith still has it unchanged
          const nm = d.lookup(N('Name'));
          const name = nm instanceof PDFString || nm instanceof PDFHexString ? nm.decodeText() : '';
          const same = mine.find((v) => !v.raw && v.name === name && m && Math.abs(m.unitsPerPt - v.scale.unitsPerPt) / v.scale.unitsPerPt < 1e-6 && v.bbox.every((x, j) => near(x, bbox[j])));
          if (same) same.raw = raw;
        }
      }
      const ours = mine.sort((a, b) => vpArea(b.bbox) - vpArea(a.bbox)).map((v) => v.raw || ctx.register(ctx.obj({
        Type: 'Viewport',
        BBox: v.bbox.map((x) => Math.round(x * 1000) / 1000),
        Name: ptxt(v.name || 'Viewport'),
        Measure: measureDict(ctx, v.scale),
      })));
      const all = [...keep, ...ours];
      if (all.length) page.node.set(N('VP'), ctx.obj(all));
      else page.node.delete(N('VP'));
    });
  }

  function parseRef(str) {
    const m = /^(\d+) (\d+) R$/.exec(String(str));
    return m ? PDFRef.of(+m[1], +m[2]) : null;
  }

  /** Remove the markups PDFSmith rewrites (all it reads, except kept/patched ones) with their popups and replies. */
  function pruneManaged(doc, keep, patched) {
    const ctx = doc.context;
    const N = (k) => PDFName.of(k);
    const subtypeOf = (d) => {
      const v = d.lookup(N('Subtype'));
      return v instanceof PDFName ? v.decodeText() : '';
    };
    for (const page of doc.getPages()) {
      const arr = page.node.Annots();
      if (!arr) continue;
      const entries = arr.asArray().map((raw) => {
        const d = ctx.lookup(raw);
        return { raw, d: d instanceof PDFDict ? d : null, key: raw instanceof PDFRef ? raw.toString() : null };
      });
      const gone = new Set(); // refs removed: their popups and replies go too
      const repliesGone = new Set(); // refs whose replies go (patched: replies were merged into the comment)
      const remove = new Set();
      for (const e of entries) {
        if (!e.d || e.d.has(N('IRT'))) continue;
        const st = subtypeOf(e.d);
        if (!IMPORTABLE.has(st) || ((st === 'Stamp' || st === 'Link') && !e.d.has(N(APP_KEY))) || (st === 'Highlight' && !quadsIn(e.d))) continue;
        if (e.key && keep.has(e.key)) continue;
        if (e.key && patched.has(e.key)) {
          repliesGone.add(e.key);
          continue;
        }
        remove.add(e);
        if (e.key) gone.add(e.key);
      }
      for (let pass = 0; pass < 2; pass++) {
        for (const e of entries) {
          if (!e.d || remove.has(e)) continue;
          const irt = e.d.get(N('IRT'));
          const parent = e.d.get(N('Parent'));
          const reply = irt && subtypeOf(e.d) === 'Text'; // other annotations linked to a markup (grouped ones) stay
          if ((reply && (gone.has(String(irt)) || repliesGone.has(String(irt)))) || (subtypeOf(e.d) === 'Popup' && parent && gone.has(String(parent)))) {
            remove.add(e);
            if (e.key) gone.add(e.key);
          }
        }
      }
      if (remove.size) page.node.set(N('Annots'), ctx.obj(entries.filter((e) => !remove.has(e)).map((e) => e.raw)));
    }
  }

  /* Unflatten: a flatten kept for it tags its drawing (each page's content stream it added, /IshFlatten id) and
   * keeps the markups it was in the document info (IshFlattened) — so it can come off the page and be markups again. */
  const FLAT_KEY = 'IshFlatten', FLAT_LIST = 'IshFlattened';
  function flattenedIn(doc) {
    const v = doc.getInfoDict().lookup(PDFName.of(FLAT_LIST));
    if (!(v instanceof PDFString || v instanceof PDFHexString)) return [];
    try {
      const list = JSON.parse(v.decodeText());
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }
  /** Take these flattens' drawing off the pages, and off the list of what can come back. {bytes, found}. */
  async function unflatten(bytes, ids) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const want = new Set(ids), N = (k) => PDFName.of(k);
    let found = 0;
    for (const page of doc.getPages()) {
      const arr = page.node.Contents();
      if (!(arr instanceof PDFArray)) continue; // ours are always in a list (the page's content was wrapped first)
      const keep = arr.asArray().filter((raw) => {
        const st = doc.context.lookup(raw);
        const tag = st && st.dict ? st.dict.lookup(N(FLAT_KEY)) : null;
        const v = tag instanceof PDFString || tag instanceof PDFHexString ? tag.decodeText() : '';
        if (v && want.has(v)) {
          found++;
          return false;
        }
        return true;
      });
      if (keep.length !== arr.size()) page.node.set(N('Contents'), doc.context.obj(keep));
    }
    setFlat(doc, flattenedIn(doc).filter((f) => !want.has(f.id)));
    return { bytes: await doc.save(), found };
  }
  function setFlat(doc, list) {
    if (list.length) doc.getInfoDict().set(PDFName.of(FLAT_LIST), txt(JSON.stringify(list)));
    else doc.getInfoDict().delete(PDFName.of(FLAT_LIST));
  }
  /** Pages inserted (+1 at `at`) or deleted (-1): the flattened markups that can come back go with their sheets. */
  function shiftFlat(doc, at, delta) {
    const list = flattenedIn(doc);
    if (!list.length) return;
    for (const f of list) {
      f.markups = (f.markups || []).filter((m) => delta > 0 || m.page !== at);
      for (const m of f.markups) if (m.page >= at) m.page += delta;
    }
    setFlat(doc, list.filter((f) => f.markups.length));
  }
  /** These flattens' drawing taken off some pages only: the markups that were on them. */
  function unflattenPages(doc, at, ids) {
    const list = flattenedIn(doc), back = [], off = new Map(); // page → the flattens to take off it
    for (const f of list) {
      if (!ids.includes(f.id)) continue;
      for (const m of f.markups || []) if (at.has(m.page)) (off.get(m.page) || off.set(m.page, new Set()).get(m.page)).add(f.id);
    }
    if (!off.size) return back;
    for (const [i, want] of off) {
      const page = doc.getPage(i), arr = page.node.Contents();
      if (!(arr instanceof PDFArray)) continue;
      const done = new Set();
      const keep = arr.asArray().filter((raw) => {
        const st = doc.context.lookup(raw), v = st && st.dict ? strText(st.dict.lookup(PDFName.of(FLAT_KEY))) : '';
        if (!v || !want.has(v)) return true;
        done.add(v);
        return false;
      });
      page.node.set(PDFName.of('Contents'), doc.context.obj(keep));
      for (const f of list) {
        if (!done.has(f.id)) continue; // (its drawing can't be told from the sheet's: it's part of the old sheet)
        back.push(...f.markups.filter((m) => m.page === i));
        f.markups = f.markups.filter((m) => m.page !== i);
      }
    }
    setFlat(doc, list.filter((f) => (f.markups || []).length));
    return back;
  }

  /* ------------------------------------------------------------------
   * New revisions: sheets swapped for the architect's newer ones, each in its place (the same page of the file, so
   * bookmarks and links still go to it), with the markups on them left alone. The sheets they replace are kept in the
   * PDF itself, as an attached PDF ("Old sheets - Addendum 2.pdf": it opens in Bluebeam and Acrobat too), and the
   * record of what was swapped in the document info (IshRevisions).
   * ------------------------------------------------------------------ */
  const REV_LIST = 'IshRevisions', REV_TAG = 'IshRev', REV_TO = 'IshTo', FROM_KEY = 'IshFrom';
  const N = (k) => PDFName.of(k);
  function revsIn(doc) {
    const v = doc.getInfoDict().lookup(N(REV_LIST));
    if (!(v instanceof PDFString || v instanceof PDFHexString)) return [];
    try {
      const o = JSON.parse(v.decodeText());
      return (o && Array.isArray(o.list) && o.list) || [];
    } catch (e) {
      return [];
    }
  }
  function setRevs(doc, list) {
    if (list.length) doc.getInfoDict().set(N(REV_LIST), txt(JSON.stringify({ v: 1, list })));
    else doc.getInfoDict().delete(N(REV_LIST));
  }
  /** The revisions left when their last sheet is gone: off the list, and their old sheets off the file. */
  function tidyRevs(doc, list) {
    const left = list.filter((r) => r.sheets.length);
    updateEmbeddedFiles(doc, [], list.filter((r) => !r.sheets.length).map((r) => r.old), {});
    setRevs(doc, left);
  }
  /** Pages inserted (+1 at `at`) or deleted (-1): the record goes with its sheets. */
  function shiftRevs(doc, at, delta) {
    const list = revsIn(doc);
    if (!list.length) return;
    for (const r of list) {
      if (delta < 0) r.sheets = r.sheets.filter((x) => x.page !== at);
      for (const x of r.sheets) if (x.page >= at) x.page += delta;
    }
    tidyRevs(doc, list);
  }
  /** A sheet turned: its old ones are shown turned as well. */
  function turnRevs(doc, page, delta) {
    const list = revsIn(doc);
    if (!list.length) return;
    for (const r of list) {
      for (const x of r.sheets) {
        if (x.page !== page) continue;
        x.turn = ((((x.turn || 0) + delta) % 360) + 360) % 360;
        if (x.move) x.move = delta > 0 ? [-x.move[1], x.move[0]] : [x.move[1], -x.move[0]];
        delete x.strip; // (where its title block was, before it turned)
      }
    }
    setRevs(doc, list);
  }
  const subOf = (d) => {
    const v = d.lookup(N('Subtype'));
    return v instanceof PDFName ? v.decodeText() : '';
  };
  /** The page a link goes to in its own PDF (by name too): its number, -1 when it can't be told, null for no such link. */
  function goesTo(doc, d, cache) {
    let dest = d.lookup(N('Dest'));
    const act = d.lookup(N('A'));
    if (!dest && act instanceof PDFDict) {
      const k = act.lookup(N('S'));
      if (k instanceof PDFName && k.decodeText() === 'GoTo') dest = act.lookup(N('D'));
    }
    if (!dest) return null;
    if (!cache.names) {
      cache.names = new Map();
      const put = (k, v) => cache.names.set(k, doc.context.lookup(v));
      const old = doc.catalog.lookup(N('Dests')), tree = doc.catalog.lookup(N('Names'));
      if (old instanceof PDFDict) for (const [k, v] of old.entries()) put(k.decodeText(), v);
      if (tree instanceof PDFDict) for (const e of nameTree(tree.lookup(N('Dests')), [], 0)) put(e.text, e.value);
      cache.pages = new Map(doc.getPages().map((p, i) => [String(p.ref), i]));
    }
    if (dest instanceof PDFName) dest = cache.names.get(dest.decodeText());
    else if (dest instanceof PDFString || dest instanceof PDFHexString) dest = cache.names.get(dest.decodeText());
    if (dest instanceof PDFDict) dest = dest.lookup(N('D'));
    if (!(dest instanceof PDFArray) || !dest.size()) return -1;
    const p0 = dest.get(0);
    if (p0 instanceof PDFRef) return cache.pages.has(String(p0)) ? cache.pages.get(String(p0)) : -1;
    return p0 instanceof PDFNumber ? p0.asNumber() : -1;
  }
  const annotsOf = (doc, page) => {
    const arr = page.node.Annots();
    return arr ? arr.asArray().map((raw) => ({ raw, d: doc.context.lookup(raw) })).filter((e) => e.d instanceof PDFDict) : [];
  };
  const setAnnots = (doc, page, raws) => (raws.length ? page.node.set(N('Annots'), doc.context.obj(raws)) : page.node.delete(N('Annots')));
  /** A page about to be copied into another PDF: nothing on it leads to the rest of its own (or that would all be copied
   *  too). Its links to other sheets keep a note of the page they go to: `to(page)`, null for none. */
  function readyToCopy(doc, page, to, cache) {
    for (const k of ['B', 'AA', 'StructParents', 'Thumb', 'PresSteps']) page.node.delete(N(k));
    const keep = [];
    for (const { raw, d } of annotsOf(doc, page)) {
      const at = goesTo(doc, d, cache);
      if (at != null) {
        const t = at >= 0 ? to(at) : null;
        if (subOf(d) === 'Link' && t == null) continue; // its sheet isn't in the set
        d.delete(N('Dest'));
        d.delete(N('A'));
        if (t != null) d.set(N(REV_TO), PDFNumber.of(t));
      }
      for (const k of ['P', 'AA', 'StructParent']) d.delete(N(k));
      if (subOf(d) === 'Widget') d.delete(N('Parent'));
      keep.push(raw);
    }
    setAnnots(doc, page, keep);
  }
  /** Its links go to those pages again, here. */
  function linkCopied(doc, pageRef, raws) {
    const pages = doc.getPages();
    return raws.filter((raw) => {
      const d = doc.context.lookup(raw);
      if (!(d instanceof PDFDict)) return false;
      const t = d.lookup(N(REV_TO));
      d.set(N('P'), pageRef);
      if (!(t instanceof PDFNumber)) return true;
      d.delete(N(REV_TO));
      const p = pages[t.asNumber()];
      if (!p) return subOf(d) !== 'Link';
      d.set(N('Dest'), doc.context.obj([p.ref, 'Fit']));
      return true;
    });
  }
  /** The layers copied pages brought along: listed in this PDF, shown or hidden as they were in theirs — a layer this
   *  PDF has by that name is as it is here. */
  function carryLayers(doc, src, from) {
    const ctx = doc.context, fresh = [];
    for (const [ref, o] of ctx.enumerateIndirectObjects()) {
      if (ref.objectNumber <= from || !(o instanceof PDFDict)) continue;
      const t = o.lookup(N('Type'));
      if (t instanceof PDFName && t.decodeText() === 'OCG') fresh.push([ref, strText(o.lookup(N('Name')))]);
    }
    if (!fresh.length) return;
    const states = (d) => {
      const out = new Map(), ocp = d.catalog.lookup(N('OCProperties'));
      if (!(ocp instanceof PDFDict)) return out;
      const D = ocp.lookup(N('D')), arr = (o, k) => (o instanceof PDFDict && o.lookup(N(k)) instanceof PDFArray ? o.lookup(N(k)).asArray() : []);
      const base = D instanceof PDFDict ? D.lookup(N('BaseState')) : null, hidden = base instanceof PDFName && base.decodeText() === 'OFF';
      const nm = (r) => { const g = d.context.lookup(r); return g instanceof PDFDict ? strText(g.lookup(N('Name'))) : ''; };
      for (const r of arr(ocp, 'OCGs')) if (!out.has(nm(r))) out.set(nm(r), !hidden);
      for (const r of arr(D, 'ON')) out.set(nm(r), true);
      for (const r of arr(D, 'OFF')) out.set(nm(r), false);
      return out;
    };
    const here = states(doc), there = states(src);
    let ocp = doc.catalog.lookup(N('OCProperties'));
    if (!(ocp instanceof PDFDict)) doc.catalog.set(N('OCProperties'), (ocp = ctx.obj({})));
    const listIn = (o, k) => {
      let a = o.lookup(N(k));
      if (!(a instanceof PDFArray)) o.set(N(k), (a = ctx.obj([])));
      return a;
    };
    let D = ocp.lookup(N('D'));
    if (!(D instanceof PDFDict)) ocp.set(N('D'), (D = ctx.obj({})));
    const named = new Set(here.keys());
    for (const [ref, nm] of fresh) {
      listIn(ocp, 'OCGs').push(ref);
      const on = here.has(nm) ? here.get(nm) : there.get(nm) !== false;
      listIn(D, on ? 'ON' : 'OFF').push(ref);
      if (!named.has(nm)) listIn(D, 'Order').push(ref);
      named.add(nm);
    }
  }
  /** A copied sheet drawn at another size (a half-size set) or turned another way: made as the one it replaces is. */
  function fitCopied(doc, page, fit) {
    const n = page.node, ctx = doc.context, s = (fit && fit.s) || 1, turn = (fit && fit.turn) || 0;
    const nums = (a) => (a instanceof PDFArray ? a.asArray().map((v) => ctx.lookup(v)).map((v) => (v instanceof PDFNumber ? v.asNumber() : 0)) : null);
    if (s !== 1) {
      for (const k of ['MediaBox', 'CropBox', 'BleedBox', 'TrimBox', 'ArtBox']) {
        const b = nums(n.lookup(N(k)));
        if (b) n.set(N(k), ctx.obj(b.map((v) => v * s)));
      }
      const c = n.lookup(N('Contents'));
      const list = c instanceof PDFArray ? c.asArray() : n.get(N('Contents')) ? [n.get(N('Contents'))] : [];
      n.set(N('Contents'), ctx.obj([ctx.register(ctx.stream(`q ${s} 0 0 ${s} 0 0 cm\n`)), ...list, ctx.register(ctx.stream('\nQ\n'))]));
      for (const { d } of annotsOf(doc, page)) for (const k of ['Rect', 'QuadPoints', 'Vertices', 'L', 'CL']) {
        const b = nums(d.lookup(N(k)));
        if (b) d.set(N(k), ctx.obj(b.map((v) => v * s)));
      }
    }
    if (turn) n.set(N('Rotate'), PDFNumber.of((((page.getRotation().angle || 0) + turn) % 360 + 360) % 360));
  }
  /** Everything the file no longer uses goes (a replaced sheet's drawing, now in the old sheets' own PDF). */
  function sweep(doc) {
    const ctx = doc.context, seen = new Set(), t = ctx.trailerInfo, todo = [t.Root, t.Info, t.Encrypt, t.ID];
    while (todo.length) {
      const o = todo.pop();
      if (o instanceof PDFRef) {
        if (seen.has(o)) continue;
        seen.add(o);
        todo.push(ctx.lookup(o));
      } else if (o instanceof PDFDict) for (const [, v] of o.entries()) todo.push(v);
      else if (o instanceof PDFArray) todo.push(...o.asArray());
      else if (o && o.dict instanceof PDFDict) todo.push(o.dict);
    }
    for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref)) ctx.delete(ref);
  }
  /** Which of a sheet's own annotations go with its drawing (its CAD links, form boxes), and which are markups that stay. */
  const ofDrawing = (d) => (subOf(d) === 'Link' && !d.has(N(APP_KEY))) || subOf(d) === 'Widget';
  /** The copied page's drawing put on a page of this file: the page itself, its markups and its /VP (scales) stay. */
  function putDrawing(doc, page, copied, stay, tag) {
    const n = page.node, c = copied.node, mine = new Set(['Type', 'Parent', 'VP', 'Annots']);
    const brought = annotsOf(doc, copied).map((e) => e.raw);
    for (const k of n.keys()) if (!mine.has(k.decodeText())) n.delete(k);
    for (const [k, v] of c.entries()) if (!mine.has(k.decodeText())) n.set(k, v);
    if (!c.has(N('Rotate'))) n.set(N('Rotate'), PDFNumber.of(0)); // (not the one the set's page tree says)
    if (!c.has(N('CropBox')) && c.get(N('MediaBox'))) n.set(N('CropBox'), c.get(N('MediaBox')));
    if (tag) for (const raw of brought) doc.context.lookup(raw).set(N(REV_TAG), txt(tag));
    setAnnots(doc, page, [...stay, ...brought]);
  }
  const relink = (doc, page) => {
    const raws = annotsOf(doc, page).map((e) => e.raw);
    if (raws.length) setAnnots(doc, page, linkCopied(doc, page.ref, raws));
  };
  /* ---------------- the file's sheets put in another order, taken out, or brought in from other PDFs ---------------- */
  /** Bookmarked places (named destinations), form boxes and the reading order of pages that are gone: off the file, or
   *  their drawings would stay in it. */
  function forgetPages(doc, gone) {
    const ctx = doc.context, cat = doc.catalog, refs = new Set(gone.map((p) => String(p.ref)));
    const on = (v) => { // is it a place on one of them?
      let d = ctx.lookup(v);
      if (d instanceof PDFDict) d = d.lookup(N('D'));
      return d instanceof PDFArray && d.size() > 0 && refs.has(String(d.get(0)));
    };
    const old = cat.lookup(N('Dests')), names = cat.lookup(N('Names'));
    if (old instanceof PDFDict) for (const [k, v] of old.entries()) if (on(v)) old.delete(k);
    const prune = (n, depth) => {
      if (!(n instanceof PDFDict) || depth > 32) return;
      const l = n.lookup(N('Names')), kids = n.lookup(N('Kids'));
      if (l instanceof PDFArray) {
        const keep = [];
        for (let i = 0; i + 1 < l.size(); i += 2) if (!on(l.get(i + 1))) keep.push(l.get(i), l.get(i + 1));
        n.set(N('Names'), ctx.obj(keep));
      }
      if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) prune(kids.lookup(i), depth + 1);
    };
    if (names instanceof PDFDict) prune(names.lookup(N('Dests')), 0);
    const boxes = new Set(gone.flatMap((p) => annotsOf(doc, p)).filter((e) => subOf(e.d) === 'Widget').map((e) => String(e.raw)));
    const form = cat.lookup(N('AcroForm'));
    if (boxes.size && form instanceof PDFDict && form.lookup(N('Fields')) instanceof PDFArray) {
      const left = (raw, depth) => {
        if (boxes.has(String(raw))) return false;
        const d = ctx.lookup(raw), kids = d instanceof PDFDict && depth < 32 ? d.lookup(N('Kids')) : null;
        if (!(kids instanceof PDFArray) || !kids.size()) return true;
        const keep = kids.asArray().filter((k) => left(k, depth + 1));
        d.set(N('Kids'), ctx.obj(keep));
        return keep.length > 0;
      };
      form.set(N('Fields'), ctx.obj(form.lookup(N('Fields')).asArray().filter((r) => left(r, 0))));
    }
    if (cat.get(N('OpenAction')) && on(cat.get(N('OpenAction')))) cat.delete(N('OpenAction'));
    for (const k of ['StructTreeRoot', 'MarkInfo', 'Threads', 'Outlines']) cat.delete(N(k)); // (the bookmarks are written again from the app's list)
  }
  /** The pages in this order, in a page tree of their own: each keeps the size, turn and fonts it had from the old one. */
  function setPages(doc, pages) {
    const ctx = doc.context, root = ctx.nextRef();
    for (const p of pages) {
      for (const k of ['Resources', 'MediaBox', 'CropBox', 'Rotate']) {
        const v = p.node.get(N(k)) || p.node.getInheritableAttribute(N(k));
        if (v) p.node.set(N(k), v);
      }
    }
    for (const p of pages) p.node.set(N('Parent'), root);
    ctx.assign(root, PDFLib.PDFPageTree.withContext(ctx));
    const tree = ctx.lookup(root);
    tree.set(N('Kids'), ctx.obj(pages.map((p) => p.ref)));
    tree.set(N('Count'), PDFNumber.of(pages.length));
    doc.catalog.set(N('Pages'), root);
    for (const p of pages) doc.pageMap.set(p.node, p);
    doc.pageCount = pages.length;
    doc.pageCache.invalidate();
  }
  /** The sheets are `order` now: a page there is (its number), a blank one ({ blank: [w, h] }), or one of another PDF ({ src, from }:
   *  page `from` of others[src]).
   *  files: { bytes, orig } (the drawing, and the file as it was opened, with other programs' own markups), changed alike.
   *  others: [{ bytes, bare, mine }] — bare: without the markups that are read in (null: it has none); mine: the ones of those that
   *  are this app's own (they're written again from the app's list; the other programs' go in `orig` as they are).
   *  opts: { info: { IshSpaces: (its record) => as it should be, null: off the file }, labels, bookmarks, noFiles } — for a PDF of a few sheets.
   *  Returns { bytes, orig, refs }: refs[src], a Map of each of those markups' place in its own PDF → { ref, nm } in `orig`. */
  async function arrange(files, order, others, opts) {
    const open = (b) => PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false });
    others = others || [];
    opts = opts || {};
    const theirs = others.some((o) => o.bare && o.theirs), refs = others.map(() => new Map()), out = [];
    const to = new Map(order.map((x, i) => [x, i]).filter(([x]) => typeof x === 'number'));
    for (const [which, b] of [files.bytes, files.orig || (theirs ? files.bytes : null)].entries()) {
      if (!b) {
        out.push(null);
        continue;
      }
      const doc = await open(b), ctx = doc.context, was = doc.getPages().slice(), gone = was.filter((_, i) => !to.has(i)), pages = [];
      // a link to a sheet that's gone goes with it
      if (gone.length) {
        const cache = {};
        for (const [i, page] of was.entries()) {
          if (!to.has(i)) continue;
          const l = annotsOf(doc, page), keep = l.filter(({ d }) => {
            const at = goesTo(doc, d, cache);
            if (at == null || at < 0 || to.has(at)) return true;
            if (subOf(d) === 'Link') return false;
            d.delete(N('Dest'));
            d.delete(N('A'));
            return true;
          });
          if (keep.length < l.length) setAnnots(doc, page, keep.map((e) => e.raw));
        }
        forgetPages(doc, gone);
      }
      const got = new Map(), used = new Set();
      if (which && others.length) for (const p of was) for (const { d } of annotsOf(doc, p)) used.add(strText(d.lookup(N('NM'))));
      for (const [src, o] of others.entries()) {
        const want = order.filter((x) => x && x.src === src).map((x) => x.from), cache = {};
        if (!want.length) continue;
        const sd = await open(which || !o.bare ? o.bytes : o.bare), spot = (p) => { const i = order.findIndex((x) => x && x.src === src && x.from === p); return i < 0 ? null : i; };
        if (which && o.mine && o.mine.length) dropAnnots(sd, o.mine);
        for (const i of new Set(want)) {
          const page = sd.getPage(i);
          if (which) for (const { raw, d } of annotsOf(sd, page)) if (raw instanceof PDFRef) d.set(N(FROM_KEY), txt(String(raw)));
          readyToCopy(sd, page, spot, cache);
        }
        const from = ctx.largestObjectNumber, idx = [...new Set(want)], copied = await doc.copyPages(sd, idx);
        carryLayers(doc, sd, from);
        idx.forEach((i, k) => {
          const page = copied[k], c = page.node.lookup(N('Contents'));
          page.node.delete(N('VP')); // (its scales are written from the app's own)
          for (const raw of c instanceof PDFArray ? c.asArray() : [page.node.get(N('Contents'))]) { const st = ctx.lookup(raw); if (st && st.dict) st.dict.delete(N(FLAT_KEY)); }
          for (const { raw, d } of annotsOf(doc, page)) {
            const f = strText(d.lookup(N(FROM_KEY))), nm = strText(d.lookup(N('NM')));
            d.delete(N(FROM_KEY));
            if (!f) continue;
            let own = nm;
            for (let n = 2; own && used.has(own); n++) own = `${nm}-${n}`; // (a copy in the same PDF: each markup's name is its own)
            if (own !== nm) d.set(N('NM'), txt(own));
            if (own) used.add(own);
            refs[src].set(f, { ref: String(raw), nm: own });
          }
          got.set(`${src}|${i}`, page);
        });
      }
      for (const x of order) {
        if (typeof x === 'number') pages.push(was[x]);
        else if (x.blank) {
          const page = PDFPage.create(doc);
          page.setSize(...x.blank);
          pages.push(page);
        } else {
          const page = got.get(`${x.src}|${x.from}`);
          pages.push(pages.includes(page) ? twinPage(doc, page.node, () => true) : page);
        }
      }
      setPages(doc, pages);
      order.forEach((x, i) => x && x.src != null && relink(doc, pages[i]));
      doc.catalog.delete(N('PageLabels')); // (written from the app's own when it's saved)
      // the records kept by page
      const revs = revsIn(doc), flats = flattenedIn(doc), at = (l) => l.filter((x) => to.has(x.page)).map((x) => ({ ...x, page: to.get(x.page) }));
      if (revs.length) tidyRevs(doc, revs.map((r) => ({ ...r, sheets: at(r.sheets) })));
      if (flats.length) setFlat(doc, flats.map((f) => ({ ...f, markups: at(f.markups || []) })).filter((f) => f.markups.length));
      if (opts.info) {
        const info = doc.getInfoDict();
        for (const [k, fn] of Object.entries(opts.info)) {
          const v = info.lookup(N(k));
          let o = null;
          try { o = v instanceof PDFString || v instanceof PDFHexString ? fn(JSON.parse(v.decodeText())) : null; } catch (e) { o = null; }
          if (o) info.set(N(k), txt(JSON.stringify(o)));
          else info.delete(N(k));
        }
      }
      if (opts.noFiles) {
        const names = doc.catalog.lookup(N('Names')), stay = new Set(revsIn(doc).map((r) => r.old));
        const l = names instanceof PDFDict ? nameTree(names.lookup(N('EmbeddedFiles')), [], 0) : [];
        updateEmbeddedFiles(doc, [], l.map((e) => e.text).filter((t) => !stay.has(t)), {});
      }
      if (opts.labels !== undefined) setPageLabels(doc, opts.labels);
      if (opts.bookmarks !== undefined) setOutlines(doc, opts.bookmarks);
      if (gone.length) sweep(doc);
      out.push(await doc.save());
    }
    return { bytes: out[0], orig: out[1], refs };
  }

  /** Swap sheets for newer ones, and add the ones the set doesn't have.
   *  files: { bytes, orig } — the drawing, and the file as it was opened (with other programs' own markups), changed alike.
   *  others: the new PDFs, [{ bytes, bare }] (bare: without its markups; those come in as markups of `bytes` only).
   *  plan: { rev: {id, name, file, when, by}, swap: [{page, src, from, fit, map, move, no, was, tag}], add: [{after, src, from, fit}],
   *  flat: the flattens whose markups on the replaced sheets come back as markups, goes: [src][page] → the page of the set (as it is now; "+k" for the k-th added) its links to that sheet go to }.
   *  Returns { bytes, orig, key, back }: key, the old sheets' file name in the PDF; back: those markups. */
  async function swapSheets(files, others, plan) {
    const open = (b) => PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false });
    const docs = [await open(files.bytes), files.orig ? await open(files.orig) : null];
    // where the pages are afterwards: each added sheet goes in after a page of the set (-1: first)
    const add = plan.add.map((a, k) => ({ ...a, k })).sort((a, b) => a.after - b.after || a.k - b.k);
    add.forEach((a, k) => (a.at = a.after + 1 + k));
    const now = (p) => p + add.filter((a) => a.after < p).length;
    const spot = (g) => (g == null ? null : typeof g === 'string' ? add.find((a) => a.k === +g.slice(1)).at : now(g));
    const count = docs[0].getPageCount() + add.length, swapped = new Set(plan.swap.map((w) => w.page));
    const back = docs.map((d) => (d ? unflattenPages(d, swapped, plan.flat || []) : []))[0];

    // the old sheets, in a PDF of their own
    let key = '', old = null;
    if (plan.swap.length) {
      const arch = await PDFDocument.create(), main = docs[0], cache = {}, stays = [];
      for (const w of plan.swap) {
        const page = main.getPage(w.page), all = annotsOf(main, page);
        stays.push(all.filter((e) => !ofDrawing(e.d)).map((e) => e.raw));
        setAnnots(main, page, all.filter((e) => ofDrawing(e.d)).map((e) => e.raw));
        readyToCopy(main, page, now, cache);
      }
      const from = arch.context.largestObjectNumber;
      for (const p of await arch.copyPages(main, plan.swap.map((w) => w.page))) arch.addPage(p);
      carryLayers(arch, main, from);
      arch.setTitle(`Sheets replaced by ${plan.rev.name}`);
      old = await arch.save();
      plan.swap.forEach((w, k) => setAnnots(main, main.getPage(w.page), stays[k]));
      const used = new Set(docs.filter(Boolean).flatMap((d) => {
        const names = d.catalog.lookup(N('Names'));
        return (names instanceof PDFDict ? nameTree(names.lookup(N('EmbeddedFiles')), [], 0) : []).map((e) => e.text);
      }));
      const base = `Old sheets - ${String(plan.rev.name).replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'revision'}`;
      key = `${base}.pdf`;
      for (let n = 2; used.has(key); n++) key = `${base} (${n}).pdf`;
    }

    const out = [];
    for (const [which, doc] of docs.entries()) {
      if (!doc) {
        out.push(null);
        continue;
      }
      // the new sheets, copied in (each file's together: what they share is there once)
      const got = new Map();
      for (const [src, o] of others.entries()) {
        const want = [...plan.swap, ...add].filter((x) => x.src === src).map((x) => x.from);
        if (!want.length) continue;
        const sd = await open(which && o.bare ? o.bare : o.bytes), cache = {};
        for (const i of new Set(want)) readyToCopy(sd, sd.getPage(i), (p) => spot((plan.goes[src] || [])[p]), cache);
        const from = doc.context.largestObjectNumber, idx = [...new Set(want)];
        const pages = await doc.copyPages(sd, idx);
        carryLayers(doc, sd, from);
        idx.forEach((i, k) => got.set(`${src}|${i}`, pages[k]));
      }
      const pages = doc.getPages().slice(); // (as they are before any is added)
      const fitted = new Set(), font = plan.swap.some((w) => w.tag) ? await doc.embedFont(StandardFonts.HelveticaBold) : null;
      for (const w of plan.swap) {
        const page = pages[w.page], key = `${w.src}|${w.from}`, sheet = got.get(key);
        if (!fitted.has(key)) fitCopied(doc, sheet, w.fit);
        fitted.add(key);
        // (a typical sheet: on each of its floors' pages too, the drawing there once)
        const copied = plan.swap.some((x) => x !== w && x.src === w.src && x.from === w.from) ? twinPage(doc, sheet.node, () => true) : sheet;
        const stay = annotsOf(doc, page).filter((e) => !ofDrawing(e.d));
        // markups this app can't change (another program's sticky notes, stamps) follow the drawing when it moved
        if (w.map) for (const { d } of stay) if (!IMPORTABLE.has(subOf(d)) || (subOf(d) === 'Stamp' && !d.has(N(APP_KEY))) || (subOf(d) === 'Highlight' && !quadsIn(d))) moveRect(doc.context, d, w.map);
        putDrawing(doc, page, copied, stay.map((e) => e.raw), plan.rev.id);
        if (w.tag) writeFloor(doc, page, w.tag, font);
      }
      for (const a of add) {
        const copied = got.get(`${a.src}|${a.from}`);
        fitCopied(doc, copied, a.fit);
        copied.node.delete(N('VP'));
        doc.insertPage(a.at, copied);
      }
      for (const w of plan.swap) relink(doc, pages[w.page]);
      for (const a of add) relink(doc, doc.getPages()[a.at]);
      const list = revsIn(doc);
      for (const a of add) {
        for (const r of list) for (const x of r.sheets) if (x.page >= a.at) x.page++;
        shiftFlat(doc, a.at, 1);
      }
      if (old) {
        updateEmbeddedFiles(doc, [{ bytes: old, name: key, type: 'application/pdf', desc: `Sheets replaced by ${plan.rev.name}`, date: plan.rev.when }], [], {});
        list.push({ ...plan.rev, old: key, n: count, sheets: plan.swap.map((w, k) => ({ page: now(w.page), k, no: w.no || '', was: w.was || '', ...(w.move ? { move: w.move } : {}), ...(w.strip ? { strip: w.strip } : {}), ...(w.places ? { places: w.places } : {}) })) });
        setRevs(doc, list);
      }
      sweep(doc);
      out.push(await doc.save());
    }
    return { bytes: out[0], orig: out[1], key, back };
  }
  /** An annotation's box moved with the drawing: map [a b c d e f], from the old page's points to the new one's. */
  function moveRect(ctx, d, m) {
    for (const k of ['Rect', 'QuadPoints']) {
      const a = d.lookup(N(k));
      if (!(a instanceof PDFArray)) continue;
      const v = a.asArray().map((x) => ctx.lookup(x)).map((x) => (x instanceof PDFNumber ? x.asNumber() : 0));
      const q = [];
      for (let i = 0; i + 1 < v.length; i += 2) q.push(m[0] * v[i] + m[2] * v[i + 1] + m[4], m[1] * v[i] + m[3] * v[i + 1] + m[5]);
      d.set(N(k), ctx.obj(k === 'Rect' ? [Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3])] : q));
    }
  }
  /** Is this PDF protected (encrypted)? Its pages can't be copied into another. */
  async function locked(bytes) {
    const w = [...'/Encrypt'].map((c) => c.charCodeAt(0));
    let maybe = false;
    for (let i = bytes.indexOf(w[0]); i >= 0 && !maybe; i = bytes.indexOf(w[0], i + 1)) maybe = w.every((c, k) => bytes[i + k] === c);
    return maybe && (await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })).isEncrypted;
  }
  /** The old sheet back on its page (old: its revision's old sheets, that PDF's bytes). { bytes, orig } as given. */
  async function putBackSheet(files, page, revId, old) {
    const out = [];
    for (const b of [files.bytes, files.orig]) {
      if (!b) {
        out.push(null);
        continue;
      }
      const doc = await PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false });
      const list = revsIn(doc), r = list.find((x) => x.id === revId), x = r && r.sheets.find((q) => q.page === page);
      if (!x) throw new Error("the old sheet isn't in this file");
      const arch = await PDFDocument.load(old, { updateMetadata: false }), from = doc.context.largestObjectNumber;
      const [copied] = await doc.copyPages(arch, [x.k]);
      carryLayers(doc, arch, from);
      // (sheets added or taken out since: where its links went can't be told)
      if (r.n !== doc.getPageCount()) setAnnots(doc, copied, annotsOf(doc, copied).filter((e) => !e.d.has(N(REV_TO))).map((e) => e.raw));
      fitCopied(doc, copied, { turn: x.turn || 0 });
      const pg = doc.getPage(page);
      const stay = annotsOf(doc, pg).filter((e) => !ofDrawing(e.d) && strText(e.d.lookup(N(REV_TAG))) !== revId).map((e) => e.raw);
      putDrawing(doc, pg, copied, stay, '');
      relink(doc, pg);
      r.sheets = r.sheets.filter((q) => q !== x);
      tidyRevs(doc, list);
      sweep(doc);
      out.push(await doc.save());
    }
    return { bytes: out[0], orig: out[1] };
  }

  /** The PDF's layers (optional content groups) by name — made for the ones it doesn't have yet, renamed where
   *  renamed here, gone where deleted here — each shown or hidden in the file's default view (/D ON and OFF), the
   *  way Bluebeam and Acrobat open it. lay: {list: [{name, visible, was}], dropped: [names]}. Returns name -> OCG. */
  function layerRefs(doc, lay) {
    const ctx = doc.context, N = (k) => PDFName.of(k), cat = doc.catalog;
    const list = (lay && lay.list) || [], dropped = (lay && lay.dropped) || [];
    const byName = new Map();
    let ocp = cat.lookup(N('OCProperties'));
    if (!(ocp instanceof PDFDict)) {
      if (!list.length) return byName;
      ocp = ctx.obj({});
      cat.set(N('OCProperties'), ocp);
    }
    let ocgs = ocp.lookup(N('OCGs'));
    if (!(ocgs instanceof PDFArray)) {
      ocgs = ctx.obj([]);
      ocp.set(N('OCGs'), ocgs);
    }
    let D = ocp.lookup(N('D'));
    if (!(D instanceof PDFDict)) {
      D = ctx.obj({});
      ocp.set(N('D'), D);
    }
    const nameOf = (g) => {
      const v = g.lookup(N('Name'));
      return v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : '';
    };
    for (const raw of ocgs.asArray()) {
      const g = ctx.lookup(raw);
      if (!(g instanceof PDFDict) || !(raw instanceof PDFRef)) continue;
      const nm = nameOf(g);
      if (!byName.has(nm)) byName.set(nm, []);
      byName.get(nm).push(raw);
    }
    // deleted here: off the lists (only layers no drawing uses can be deleted)
    const gone = new Set(dropped.filter((n) => byName.has(n)).flatMap((n) => byName.get(n).map(String)));
    if (gone.size) {
      const strip = (arr) => {
        if (!(arr instanceof PDFArray)) return arr;
        const out = [];
        for (const raw of arr.asArray()) {
          if (gone.has(String(raw))) continue;
          const v = ctx.lookup(raw);
          out.push(v instanceof PDFArray && !(raw instanceof PDFRef) ? strip(v) : raw);
        }
        return ctx.obj(out);
      };
      ocp.set(N('OCGs'), strip(ocgs));
      ocgs = ocp.lookup(N('OCGs'));
      for (const k of ['Order', 'ON', 'OFF']) if (D.lookup(N(k)) instanceof PDFArray) D.set(N(k), strip(D.lookup(N(k))));
      for (const n of dropped) byName.delete(n);
    }
    // renamed here
    for (const l of list) {
      if (!l.was || l.was === l.name || !byName.has(l.was) || byName.has(l.name)) continue;
      for (const raw of byName.get(l.was)) ctx.lookup(raw).set(N('Name'), txt(l.name));
      byName.set(l.name, byName.get(l.was));
      byName.delete(l.was);
    }
    // made here
    for (const l of list) {
      if (!l.name || byName.has(l.name)) continue;
      const ref = ctx.register(ctx.obj({ Type: 'OCG', Name: txt(l.name) }));
      ocgs.push(ref);
      let order = D.lookup(N('Order'));
      if (!(order instanceof PDFArray)) {
        order = ctx.obj([]);
        D.set(N('Order'), order);
      }
      order.push(ref);
      byName.set(l.name, [ref]);
    }
    // shown or hidden
    const vis = new Map(list.filter((l) => byName.has(l.name)).map((l) => [l.name, l.visible !== false]));
    if (vis.size) {
      const arrOf = (k) => (D.lookup(N(k)) instanceof PDFArray ? D.lookup(N(k)).asArray() : []);
      const managed = new Set([...vis.keys()].flatMap((n) => byName.get(n).map(String)));
      const on = arrOf('ON').filter((r) => !managed.has(String(r)));
      const off = arrOf('OFF').filter((r) => !managed.has(String(r)));
      for (const [n, v] of vis) (v ? on : off).push(...byName.get(n));
      D.set(N('ON'), ctx.obj(on));
      D.set(N('OFF'), ctx.obj(off));
    }
    return new Map([...byName].map(([n, refs]) => [n, refs[0]]));
  }

  /** The names of the layers the drawing itself (its pages' content) has something on. */
  async function layerUse(bytes) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const ctx = doc.context, N = (k) => PDFName.of(k);
    const used = new Set();
    const nameOfOC = (v) => {
      const g = ctx.lookup(v);
      if (!(g instanceof PDFDict)) return;
      const nm = g.lookup(N('Name'));
      if (nm instanceof PDFString || nm instanceof PDFHexString) used.add(nm.decodeText());
      const gs = g.lookup(N('OCGs'));
      if (gs instanceof PDFDict) nameOfOC(gs);
      else if (gs instanceof PDFArray) gs.asArray().forEach(nameOfOC);
    };
    const seen = new Set();
    const resources = (res, depth) => {
      if (!(res instanceof PDFDict) || depth > 4) return;
      const props = res.lookup(N('Properties'));
      if (props instanceof PDFDict) for (const [, v] of props.entries()) nameOfOC(v);
      const xo = res.lookup(N('XObject'));
      if (!(xo instanceof PDFDict)) return;
      for (const [, v] of xo.entries()) {
        const key = String(v);
        if (seen.has(key)) continue;
        seen.add(key);
        const x = ctx.lookup(v);
        const dict = x && x.dict;
        if (!(dict instanceof PDFDict)) continue;
        if (dict.has(N('OC'))) nameOfOC(dict.get(N('OC')));
        resources(dict.lookup(N('Resources')), depth + 1);
      }
    };
    for (const page of doc.getPages()) resources(page.node.Resources(), 0);
    return used;
  }

  /** Take these markups (refs like "12 0 R") off their pages, with their pop-ups and replies, and the photos
   *  PDFSmith attached to them (or to the markups with these ids). Used when they are flattened. */
  function dropAnnots(doc, refs, ids) {
    const gone = new Set(refs || []), of = new Set(ids || []);
    if (!gone.size && !of.size) return;
    const ctx = doc.context;
    const N = (k) => PDFName.of(k);
    const subtypeOf = (d) => {
      const v = d.lookup(N('Subtype'));
      return v instanceof PDFName ? v.decodeText() : '';
    };
    const dataOf = (d) => {
      const v = d.lookup(N(APP_KEY));
      if (!(v instanceof PDFString || v instanceof PDFHexString)) return null;
      try {
        return JSON.parse(v.decodeText());
      } catch (e) {
        return null;
      }
    };
    for (const page of doc.getPages()) {
      const arr = page.node.Annots();
      if (!arr) continue;
      const entries = arr.asArray().map((raw) => {
        const d = ctx.lookup(raw);
        return { raw, d: d instanceof PDFDict ? d : null, key: raw instanceof PDFRef ? raw.toString() : null };
      });
      const remove = new Set();
      for (const e of entries) {
        if (!e.d) continue;
        let out = !!(e.key && gone.has(e.key));
        if (!out && subtypeOf(e.d) === 'FileAttachment') {
          const j = dataOf(e.d);
          out = !!(j && ((j.photoOf && of.has(j.photoOf)) || (j.ofRef && gone.has(j.ofRef))));
        }
        if (!out) continue;
        remove.add(e);
        if (e.key) gone.add(e.key);
      }
      // their pop-ups and replies (other annotations grouped with them stay)
      for (let pass = 0; pass < 2; pass++) {
        for (const e of entries) {
          if (!e.d || remove.has(e)) continue;
          const st = subtypeOf(e.d), irt = e.d.get(N('IRT')), parent = e.d.get(N('Parent'));
          if ((st === 'Text' && irt && gone.has(String(irt))) || (st === 'Popup' && parent && gone.has(String(parent)))) {
            remove.add(e);
            if (e.key) gone.add(e.key);
          }
        }
      }
      if (remove.size) page.node.set(N('Annots'), ctx.obj(entries.filter((e) => !remove.has(e)).map((e) => e.raw)));
    }
  }

  /* ------------------------------------------------------------------
   * Import: pull markup annotations (from this app, Bluebeam, Acrobat…)
   * out of a PDF so they become editable here. Returns the raw annotation
   * data in PDF coordinates plus the PDF bytes with those annotations
   * (and their popups / replies) removed, so they are not drawn twice.
   * Other programs' links, form fields and unsupported markups are left untouched (PDFSmith's own links come back).
   * ------------------------------------------------------------------ */
  const IMPORTABLE = new Set(['Square', 'Circle', 'Line', 'PolyLine', 'Polygon', 'Ink', 'Highlight', 'FreeText', 'Stamp', 'FileAttachment', 'Link']);

  /** A text highlight's lines, four corners each, or null when it doesn't say (one like that stays in the PDF as it is). */
  function quadsIn(d) {
    const q = d.lookup(PDFName.of('QuadPoints'));
    const l = q instanceof PDFArray ? q.asArray().map((x) => (x instanceof PDFNumber ? x : d.context.lookup(x))) : [];
    return l.length >= 8 && l.length % 8 === 0 && l.every((x) => x instanceof PDFNumber) ? l.map((x) => x.asNumber()) : null;
  }

  async function extractMarkups(bytes) {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    if (doc.isEncrypted) return { items: [], bytes: null, viewports: [] };
    const viewports = readViewports(doc);
    const ctx = doc.context;
    const N = (k) => PDFName.of(k);
    const look = (d, k) => (d ? d.lookup(N(k)) : undefined);
    const pageOfRef = new Map(doc.getPages().map((p, i) => [p.ref.toString(), i]));
    /** The page a link goes to: its /Dest, or its GoTo action's /D (an explicit [page /Fit…]). */
    const linkPage = (d) => {
      let dest = look(d, 'Dest');
      const act = look(d, 'A');
      if (!(dest instanceof PDFArray) && act instanceof PDFDict && nameOf(look(act, 'S')) === 'GoTo') dest = look(act, 'D');
      if (!(dest instanceof PDFArray) || !dest.size()) return null;
      const p0 = dest.get(0);
      if (p0 instanceof PDFRef) return pageOfRef.has(p0.toString()) ? pageOfRef.get(p0.toString()) : null;
      return p0 instanceof PDFNumber ? p0.asNumber() : null;
    };
    const numOf = (v) => (v instanceof PDFNumber ? v.asNumber() : undefined);
    const strOf = (v) => (v instanceof PDFString || v instanceof PDFHexString ? v.decodeText() : '');
    const nameOf = (v) => (v instanceof PDFName ? v.decodeText() : '');
    const arrOf = (v) => (v instanceof PDFArray ? v.asArray().map((x) => ctx.lookup(x)) : null);
    const nums = (v) => { const a = arrOf(v); return a ? a.map((x) => numOf(x) || 0) : null; };
    const keyOf = (raw) => (raw instanceof PDFRef ? raw.toString() : null);
    const streamBytes = (st) => {
      try {
        return st.dict.has(N('Filter')) ? PDFLib.decodePDFRawStream(st).decode() : st.contents.slice();
      } catch (e) {
        return null;
      }
    };
    /** The file inside a file attachment annotation. */
    function attachedFile(d) {
      const fs = look(d, 'FS');
      if (!(fs instanceof PDFDict)) return { name: strOf(fs) || 'Attachment', desc: '', type: '', bytes: null };
      const ef = look(fs, 'EF');
      const st = ef instanceof PDFDict ? ef.lookup(N('F')) || ef.lookup(N('UF')) : null;
      const ok = st instanceof PDFLib.PDFRawStream;
      return {
        name: strOf(look(fs, 'UF')) || strOf(look(fs, 'F')) || 'Attachment',
        desc: strOf(look(fs, 'Desc')),
        type: ok ? nameOf(st.dict.lookup(N('Subtype'))) : '',
        bytes: ok ? streamBytes(st) : null,
      };
    }
    /** The JPEG drawn by a PDFSmith photo stamp. */
    function stampPicture(d) {
      const ap = look(d, 'AP');
      const n = ap instanceof PDFDict ? ap.lookup(N('N')) : null;
      const res = n && n.dict ? n.dict.lookup(N('Resources')) : null;
      const xo = res instanceof PDFDict ? res.lookup(N('XObject')) : null;
      if (!(xo instanceof PDFDict)) return null;
      for (const [, v] of xo.entries()) {
        const im = ctx.lookup(v);
        if (!(im instanceof PDFLib.PDFRawStream) || nameOf(im.dict.lookup(N('Subtype'))) !== 'Image') continue;
        const f = im.dict.lookup(N('Filter'));
        const filters = f instanceof PDFName ? [nameOf(f)] : (arrOf(f) || []).map(nameOf);
        if (filters.length === 1 && filters[0] === 'DCTDecode') return { name: 'Photo.jpg', type: 'image/jpeg', bytes: im.contents.slice() };
      }
      return null;
    }

    /** The layer an annotation is on: its optional content group's name (or the first of a membership's). */
    function layerName(oc) {
      if (!(oc instanceof PDFDict)) return '';
      if (nameOf(look(oc, 'Type')) === 'OCMD') {
        const g = look(oc, 'OCGs');
        const g1 = g instanceof PDFDict ? g : (arrOf(g) || [])[0];
        return g1 instanceof PDFDict ? strOf(look(g1, 'Name')) : '';
      }
      return strOf(look(oc, 'Name'));
    }
    function read(d, st, page) {
      let json = null;
      const js = strOf(look(d, APP_KEY));
      if (js) { try { json = JSON.parse(js); } catch (e) { json = null; } }
      if (st === 'Stamp' && !json) return null; // keep other programs' image stamps as they are
      if (st === 'Link' && !(json && json.markup && json.markup.type === 'link')) return null; // and their links
      const quads = st === 'Highlight' ? quadsIn(d) : null;
      if (st === 'Highlight' && !quads) return null; // (it doesn't say where it is: left as it is)
      const bs = look(d, 'BS');
      const border = nums(look(d, 'Border'));
      let width = bs instanceof PDFDict ? numOf(look(bs, 'W')) : border ? border[2] : undefined;
      const dash = bs instanceof PDFDict && nameOf(look(bs, 'S')) === 'D';
      const be = look(d, 'BE');
      const leRaw = look(d, 'LE');
      const le = leRaw instanceof PDFName ? [nameOf(leRaw)] : (arrOf(leRaw) || []).map(nameOf);
      const ink = arrOf(look(d, 'InkList'));
      const meas = look(d, 'Measure');
      let measure = null;
      if (meas instanceof PDFDict) {
        const fmts = (k) => (arrOf(look(meas, k)) || []).filter((x) => x instanceof PDFDict).map((x) => ({ C: numOf(look(x, 'C')), U: strOf(look(x, 'U')) }));
        const X = fmts('X'), D = fmts('D');
        if (X[0] && X[0].C > 0) {
          const dC = D[0] && D[0].C > 0 ? D[0].C : 1;
          measure = { unitsPerPt: X[0].C * dC, unit: (D[0] && D[0].U) || X[0].U, name: strOf(look(meas, 'R')) };
        }
      }
      const item = {
        page, st, json,
        it: nameOf(look(d, 'IT')),
        rect: nums(look(d, 'Rect')) || [0, 0, 0, 0],
        rd: nums(look(d, 'RD')),
        vertices: nums(look(d, 'Vertices')),
        l: nums(look(d, 'L')),
        cl: nums(look(d, 'CL')),
        ink: ink ? ink.map((s) => nums(s) || []) : null,
        quads,
        le,
        cloud: be instanceof PDFDict && nameOf(look(be, 'S')) === 'C',
        color: nums(look(d, 'C')),
        ic: nums(look(d, 'IC')),
        ca: numOf(look(d, 'CA')),
        width, dash,
        da: strOf(look(d, 'DA')),
        ds: strOf(look(d, 'DS')),
        q: numOf(look(d, 'Q')),
        contents: strOf(look(d, 'Contents')),
        rc: strOf(look(d, 'RC')),
        author: strOf(look(d, 'T')),
        subj: strOf(look(d, 'Subj')),
        nm: strOf(look(d, 'NM')),
        flags: numOf(look(d, 'F')) || 0,
        layer: layerName(look(d, 'OC')),
        created: strOf(look(d, 'CreationDate')) || strOf(look(d, 'M')),
        measure,
        ll: numOf(look(d, 'LL')), llo: numOf(look(d, 'LLO')), co: nums(look(d, 'CO')),
        cap: (() => { const c = look(d, 'Cap'); return c instanceof PDFBool ? c.asBoolean() : false; })(),
        replies: [],
      };
      item.sigOk = !!(json && json.sig === sigOf(item.rect, item.contents, item.color, item.subj, item.author, item.ca));
      if (st === 'Link') item.linkPage = linkPage(d);
      if (st === 'FileAttachment') item.file = attachedFile(d);
      else if (st === 'Stamp' && json && json.markup && json.markup.type === 'image') item.file = stampPicture(d);
      return item;
    }

    const items = [];
    let changed = false;
    doc.getPages().forEach((page, pi) => {
      const arr = page.node.Annots();
      if (!arr) return;
      const entries = arr.asArray().map((raw) => {
        const d = ctx.lookup(raw);
        return { raw, d: d instanceof PDFDict ? d : null };
      });
      const removed = new Set();
      const byKey = new Map();
      const popups = new Set();
      for (const e of entries) {
        if (!e.d || look(e.d, 'IRT')) continue;
        const st = nameOf(look(e.d, 'Subtype'));
        if (!IMPORTABLE.has(st)) continue;
        const item = read(e.d, st, pi);
        if (!item) continue;
        item.ref = keyOf(e.raw);
        items.push(item);
        removed.add(e);
        const k = keyOf(e.raw);
        if (k) byKey.set(k, item);
        const pp = e.d.get(N('Popup'));
        if (pp) popups.add(String(pp));
      }
      // replies & review-status annotations attached to imported markups
      for (const e of entries) {
        if (!e.d || removed.has(e)) continue;
        const irt = e.d.get(N('IRT'));
        const parent = irt && byKey.get(String(irt));
        if (!parent || nameOf(look(e.d, 'Subtype')) !== 'Text') continue; // grouped markups aren't replies
        parent.replies.push({
          author: strOf(look(e.d, 'T')),
          contents: strOf(look(e.d, 'Contents')),
          state: strOf(look(e.d, 'State')),
          model: strOf(look(e.d, 'StateModel')),
          date: strOf(look(e.d, 'M')) || strOf(look(e.d, 'CreationDate')),
        });
        removed.add(e);
        const pp = e.d.get(N('Popup'));
        if (pp) popups.add(String(pp));
      }
      const removedKeys = new Set([...removed].map((e) => keyOf(e.raw)).filter(Boolean));
      for (const e of entries) {
        if (!e.d || removed.has(e) || nameOf(look(e.d, 'Subtype')) !== 'Popup') continue;
        const parent = e.d.get(N('Parent'));
        if (popups.has(keyOf(e.raw)) || (parent && removedKeys.has(String(parent)))) removed.add(e);
      }
      if (removed.size) {
        page.node.set(N('Annots'), ctx.obj(entries.filter((e) => !removed.has(e)).map((e) => e.raw)));
        changed = true;
      }
    });
    return { items, bytes: changed ? await doc.save() : null, viewports };
  }

  /* ------------------------------------------------------------------
   * Punch list report: a header, the counts, then one block per item
   * (number, status, trade, location, sheet, description, dates) with its
   * photos and a view of where it is on the drawing.
   * ------------------------------------------------------------------ */
  async function punchReport(data) {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const W = 612, H = 792, M = 36, CW = W - 2 * M;
    const ink = rgb(0.11, 0.14, 0.19), mid = rgb(0.42, 0.46, 0.53), rule = rgb(0.84, 0.86, 0.9), white = rgb(1, 1, 1);
    const T = (t, f) => sanitize(String(t == null ? '' : t), f || font);
    const stColor = (st) => hexToRgb((data.colors || {})[st] || '#777777');
    const pages = [];
    let page, y;
    const newPage = () => {
      page = doc.addPage([W, H]);
      pages.push(page);
      page.drawText(T(data.title, bold), { x: M, y: H - M - 14, size: 16, font: bold, color: ink });
      page.drawText(T(data.subtitle), { x: M, y: H - M - 30, size: 9.5, font, color: mid });
      page.drawLine({ start: { x: M, y: H - M - 38 }, end: { x: W - M, y: H - M - 38 }, thickness: 0.8, color: rule });
      y = H - M - 52;
    };
    const wrap = (text, f, size, maxW, maxLines) => {
      const out = [];
      for (const para of T(text, f).split('\n')) {
        let line = '';
        for (const word of para.split(/\s+/).filter(Boolean)) {
          const t = line ? line + ' ' + word : word;
          if (f.widthOfTextAtSize(t, size) <= maxW) line = t;
          else {
            if (line) out.push(line);
            line = word;
            while (f.widthOfTextAtSize(line, size) > maxW && line.length > 1) {
              let k = line.length - 1;
              while (k > 1 && f.widthOfTextAtSize(line.slice(0, k), size) > maxW) k--;
              out.push(line.slice(0, k));
              line = line.slice(k);
            }
          }
        }
        out.push(line);
      }
      if (out.length > maxLines) {
        out.length = maxLines;
        out[maxLines - 1] = out[maxLines - 1].replace(/\s*\S{0,3}$/, '') + '…';
      }
      return out;
    };
    const chip = (x, yy, label, color, size) => {
      const w = bold.widthOfTextAtSize(label, size) + 10;
      page.drawRectangle({ x, y: yy - 3, width: w, height: size + 6, color });
      page.drawText(label, { x: x + 5, y: yy, size, font: bold, color: white });
      return w;
    };

    newPage();
    // counts by status
    let x = M;
    const total = Object.values(data.counts).reduce((s2, v) => s2 + v, 0);
    page.drawText(T(`${total} item${total === 1 ? '' : 's'}`, bold), { x, y, size: 11, font: bold, color: ink });
    x += bold.widthOfTextAtSize(`${total} items`, 11) + 14;
    for (const [st, n] of Object.entries(data.counts)) {
      x += chip(x, y, T(`${st}: ${n}`, bold), stColor(st), 9) + 6;
    }
    y -= 22;
    // by trade, when there's more than one
    if (data.byTrade.length > 1) {
      const cols = [[M, 'Trade'], [M + 220, 'Open'], [M + 280, 'Ready'], [M + 340, 'Closed'], [M + 400, 'Total']];
      cols.forEach(([cx, h]) => page.drawText(h, { x: cx, y, size: 8.5, font: bold, color: mid }));
      y -= 12;
      for (const [t, o, r, c] of data.byTrade) {
        [T(t), String(o), String(r), String(c), String(o + r + c)].forEach((v, k) => page.drawText(v, { x: cols[k][0], y, size: 9, font: k === 4 ? bold : font, color: ink }));
        y -= 12;
        if (y < M + 60) {
          newPage();
        }
      }
      y -= 6;
    }
    page.drawLine({ start: { x: M, y: y + 4 }, end: { x: W - M, y: y + 4 }, thickness: 0.8, color: rule });
    y -= 10;

    // items
    const PH = 120, PW = 160, PLAN = 120, GAP = 8;
    for (const it of data.items) {
      const descLines = wrap(it.desc || 'No description', it.desc ? font : font, 10, CW, 6);
      const hasPics = it.photos.length || it.plan;
      const h = 18 + descLines.length * 12.5 + 14 + (hasPics ? PH + 8 : 0) + 14;
      if (y - h < M + 6) newPage();
      let top = y;
      // heading: number, status, trade, location, sheet
      page.drawText(T(`#${it.no}`, bold), { x: M, y: top - 12, size: 13, font: bold, color: ink });
      let hx = M + bold.widthOfTextAtSize(`#${it.no}`, 13) + 8;
      hx += chip(hx, top - 11, T(it.status, bold), stColor(it.status), 9) + 8;
      const meta = [it.trade, it.con ? `Contractor: ${it.con}` : '', it.loc || it.work ? `Location: ${[it.loc, it.work && `(${it.work})`].filter(Boolean).join(' ')}` : '', it.space || '', `Sheet ${it.sheet}${String(it.sheet) !== String(it.page) ? ` (page ${it.page})` : ''}`].filter(Boolean).join('  ·  ');
      const metaLines = wrap(meta, font, 9.5, W - M - hx, 2);
      metaLines.forEach((ln, k) => page.drawText(ln, { x: hx, y: top - 11 - k * 11, size: 9.5, font, color: ink }));
      if (metaLines.length > 1) top -= 11;
      top -= 30;
      descLines.forEach((ln) => {
        page.drawText(ln, { x: M, y: top, size: 10, font, color: it.desc ? ink : mid });
        top -= 12.5;
      });
      const dates = [`Created ${it.created}${it.author ? ' by ' + it.author : ''}`, it.closed ? `Closed ${it.closed}` : '', it.nPhotos ? `${it.nPhotos} photo${it.nPhotos > 1 ? 's' : ''}` : ''].filter(Boolean).join('  ·  ');
      page.drawText(T(dates), { x: M, y: top, size: 8.5, font, color: mid });
      top -= 10;
      if (hasPics) {
        let px = M;
        const boxTop = top - 2;
        for (const ph of it.photos) {
          let img = null;
          try { img = await doc.embedJpg(ph.bytes); } catch (e) { img = null; }
          if (!img) continue;
          const f = Math.min(PW / ph.w, PH / ph.h);
          const w = ph.w * f, hh = ph.h * f;
          page.drawImage(img, { x: px, y: boxTop - hh, width: w, height: hh });
          page.drawRectangle({ x: px, y: boxTop - hh, width: w, height: hh, borderColor: rule, borderWidth: 0.6 });
          px += w + GAP;
        }
        if (it.plan) {
          let img = null;
          try { img = await doc.embedJpg(it.plan.bytes); } catch (e) { img = null; }
          if (img) {
            page.drawImage(img, { x: W - M - PLAN, y: boxTop - PLAN, width: PLAN, height: PLAN });
            page.drawText('Location on the drawing', { x: W - M - PLAN, y: boxTop - PLAN - 9, size: 7, font, color: mid });
          }
        }
        top = boxTop - PH - 8;
      }
      y = top - 6;
      page.drawLine({ start: { x: M, y: y + 2 }, end: { x: W - M, y: y + 2 }, thickness: 0.5, color: rule });
      y -= 8;
    }
    if (!data.items.length) page.drawText('No punch items with the chosen status.', { x: M, y, size: 11, font, color: mid });
    pages.forEach((pg, i) => {
      const t = `Page ${i + 1} of ${pages.length}`;
      pg.drawText(t, { x: W - M - font.widthOfTextAtSize(t, 8.5), y: M - 18, size: 8.5, font, color: mid });
      pg.drawText(T(`${data.file || ''} · punch list made with PDFSmith`), { x: M, y: M - 18, size: 8.5, font, color: mid });
    });
    doc.setTitle(`${data.title} — ${data.file || ''}`);
    doc.setProducer('PDFSmith');
    doc.setCreator('PDFSmith');
    return doc.save();
  }

  /* ------------------------------------------------------------------
   * Open items report (the Completion list's open items, with their photos).
   * 'log': a summary by trade and floor, then three items to a page: a large
   * photo, what to do, and its spot on the plan. 'trade': a sheet for each
   * trade, to check off, date, initial and sign. Photos are never cropped.
   * data.show: what's left off it ({ sheet: false… }).
   * ------------------------------------------------------------------ */
  async function openItemsReport(data) {
    if (data.noteMore) data = { ...data, note: data.note + data.noteMore };
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const W = 612, H = 792, M = 42, CW = W - 2 * M, TOP = H - 36, BOTTOM = 47;
    const ink = hexToRgb('#1d2126'), mid = hexToRgb('#5d666f'), rule = hexToRgb('#d5d9dd'), pale = hexToRgb('#f1f3f5'), red = hexToRgb('#ad2230'), white = rgb(1, 1, 1);
    const on = (k) => !data.show || data.show[k] !== false;
    const T = (t, f) => sanitize(String(t == null ? '' : t).replace(/[\t\u00a0]/g, ' '), f || font);
    const wide = (t, f, size) => f.widthOfTextAtSize(t, size);
    /** Text in lines no wider than maxW: none of it left out (a word too long for a line is broken). */
    const wrap = (text, f, size, maxW) => {
      const out = [];
      for (const para of String(text == null ? '' : text).replace(/\r\n?/g, '\n').trim().split('\n').map((x) => T(x, f))) {
        let line = '';
        for (const word of para.split(/\s+/).filter(Boolean)) {
          const t = line ? `${line} ${word}` : word;
          if (wide(t, f, size) <= maxW) {
            line = t;
            continue;
          }
          if (line) out.push(line);
          line = word;
          while (wide(line, f, size) > maxW && line.length > 1) {
            let k = line.length - 1;
            while (k > 1 && wide(line.slice(0, k), f, size) > maxW) k--;
            out.push(line.slice(0, k));
            line = line.slice(k);
          }
        }
        out.push(line);
      }
      return out;
    };
    const fit = (t, f, size, maxW) => {
      let s = T(t, f);
      if (wide(s, f, size) <= maxW) return s;
      while (s.length > 1 && wide(s + '…', f, size) > maxW) s = s.slice(0, -1);
      return s.trimEnd() + '…';
    };
    const pages = []; // [{ page, left }]: its footer's own words; run: the pages counted together
    let page, y;
    const add = (run) => {
      page = doc.addPage([W, H]);
      pages.push({ page, run });
      y = TOP;
    };
    // (x, y: the top left of the line)
    const text = (t, x, yy, size, f, color) => page.drawText(t, { x, y: yy - size * 0.76, size, font: f || font, color: color || ink });
    const right = (t, x, yy, size, f, color) => text(t, x - wide(t, f || font, size), yy, size, f, color);
    const lines = (list, x, yy, size, lead, f, color) => { list.forEach((ln, k) => ln && text(ln, x, yy - k * lead, size, f, color)); return yy - list.length * lead; };
    const line = (x0, x1, yy, w, color) => page.drawLine({ start: { x: x0, y: yy }, end: { x: x1, y: yy }, thickness: w || 0.75, color: color || rule });
    /** The item's number in a red pill, its top at yy. Its width. */
    const pill = (no, x, yy) => {
      const t = String(no), r = 9.75, w = Math.max(2 * r, wide(t, bold, 10) + 11);
      const k = 0.5523 * r, d = `M ${r} 0 H ${w - r} C ${w - r + k} 0 ${w} ${r - k} ${w} ${r} C ${w} ${r + k} ${w - r + k} ${2 * r} ${w - r} ${2 * r} H ${r} C ${r - k} ${2 * r} 0 ${r + k} 0 ${r} C 0 ${r - k} ${r - k} 0 ${r} 0 Z`;
      page.drawSvgPath(d, { x, y: yy, color: red });
      text(t, x + (w - wide(t, bold, 10)) / 2, yy - 6, 10, bold, white);
      return w;
    };
    /** Demo or New, in its color, its top at yy. Its width: with one, the location goes beside it. */
    const mark = (it) => (it.work ? Math.min(wide(T(it.work, bold), bold, 9) + 12, 130) : 0);
    const drawMark = (it, x, yy) => {
      const w = mark(it), t = fit(it.work, bold, 9, w - 11);
      page.drawRectangle({ x, y: yy - 14, width: w, height: 14, color: hexToRgb(it.workColor || '#55606b') });
      text(t, x + (w - wide(t, bold, 9)) / 2, yy - 3.7, 9, bold, white);
    };
    const cache = new Map();
    const picture = async (ph) => {
      if (!cache.has(ph.id)) cache.set(ph.id, ph.bytes ? await embedPicture(doc, ph.bytes) : null);
      return cache.get(ph.id);
    };
    /** Its photos in a box, whole: one fills it; more share it, as large as they go. Its top left at (x, yy). */
    const photos = async (list, x, yy, w, h) => {
      page.drawRectangle({ x, y: yy - h, width: w, height: h, color: pale, borderColor: rule, borderWidth: 0.6 });
      const shown = list.slice(0, 6), gap = 4;
      let best = { a: -1 };
      for (let cols = 1; cols <= shown.length; cols++) {
        const rows = Math.ceil(shown.length / cols), cw = (w - gap * (cols - 1)) / cols, ch = (h - gap * (rows - 1)) / rows;
        const a = shown.reduce((t, p) => { const k = Math.min(cw / (p.w || 4), ch / (p.h || 3)); return t + k * k * (p.w || 4) * (p.h || 3); }, 0);
        if (a > best.a) best = { a, cols, cw, ch };
      }
      for (const [i, p] of shown.entries()) {
        const bx = x + (i % best.cols) * (best.cw + gap), by = yy - Math.floor(i / best.cols) * (best.ch + gap), img = await picture(p);
        if (!img) {
          const t = fit("This photo isn't on this device", font, 9, best.cw - 8);
          text(t, bx + (best.cw - wide(t, font, 9)) / 2, by - best.ch / 2 + 4, 9, font, mid);
          continue;
        }
        const k = Math.min(best.cw / img.width, best.ch / img.height), pw = img.width * k, phh = img.height * k;
        page.drawImage(img, { x: bx + (best.cw - pw) / 2, y: by - best.ch + (best.ch - phh) / 2, width: pw, height: phh });
      }
      if (list.length > shown.length) {
        const t = `+${list.length - shown.length} more`, tw = wide(t, bold, 9) + 10;
        page.drawRectangle({ x: x + w - tw - 4, y: yy - h + 4, width: tw, height: 15, color: ink });
        text(t, x + w - tw + 1, yy - h + 15, 9, bold, white);
      }
    };
    const logo = data.logo ? await dataPicture(doc, data.logo, cache) : null;
    const serif = data.tagline ? await doc.embedFont(StandardFonts.TimesRomanItalic) : null;
    /** The company's logo, with its line of words under it, about as wide. */
    const letterhead = (w) => {
      if (!logo && !serif) return;
      let lw = w;
      if (logo) {
        const k = Math.min(w / logo.width, (w * 0.42) / logo.height), lh = logo.height * k;
        lw = logo.width * k;
        page.drawImage(logo, { x: (W - lw) / 2, y: y - lh, width: lw, height: lh });
        y -= lh + 3;
      }
      if (serif) {
        const t = T(data.tagline, serif), size = Math.max(8, Math.min(w / 14, (Math.max(lw, w * 0.7) / wide(t, serif, 10)) * 10, (CW / wide(t, serif, 10)) * 10));
        text(t, (W - wide(t, serif, size)) / 2, y - 1, size, serif, red);
        y -= size + 2;
      }
      y -= 20;
    };

    /* A contractor's list (data.back): its boxes can be ticked on the PDF, with a note beside each, and the PDF sent back. What
     * each box is for goes with it (ps_list), so the app can read it into the drawing: { i, refs, p: page, b: the box, y: from
     * where to where on the page is that item's }. Printed, it's a box and a line to write on. */
    const form = data.back ? doc.getForm() : null, backRows = [];
    const field = (name, x, yLow, w, h, most) => {
      const f = form.createTextField(name);
      f.addToPage(page, { x, y: yLow, width: w, height: h, borderWidth: 0, font, textColor: ink });
      f.setFontSize(10);
      f.setMaxLength(most || 400);
    };
    /** The box to tick, its top left at (x, yy). top: where its item starts on the page. */
    const box = (x, yy, size, w, it, top) => {
      if (!form || !it.refs) {
        page.drawRectangle({ x, y: yy - size, width: size, height: size, borderColor: ink, borderWidth: w });
        return null;
      }
      const row = { i: backRows.length + 1, refs: it.refs, t: String(it.said || '').replace(/\s+/g, ' ').slice(0, 90), p: pages.length - 1, b: [x, yy - size, size, size].map((v) => Math.round(v * 10) / 10), y: [Math.round(top == null ? yy : top), Math.round(yy - size)] };
      form.createCheckBox(`ps_done_${row.i}`).addToPage(page, { x, y: yy - size, width: size, height: size, borderWidth: w, borderColor: ink, backgroundColor: white, textColor: ink });
      backRows.push(row);
      return row;
    };
    /** "Note" and a line to write it on, from x to x1; yy: the line. */
    const noteLine = (row, x, x1, yy) => {
      if (!row) return;
      text('Note', x, yy + 11, 9.6, font, mid);
      const nx = x + wide('Note', font, 9.6) + 6;
      line(nx, x1, yy, 0.75, mid);
      field(`ps_note_${row.i}`, nx, yy + 0.8, x1 - nx, 15);
      row.y[1] = Math.min(row.y[1], Math.round(yy));
    };

    /** The action items still to do: a box to tick, what, where, who and by when. more(): on to the next page. */
    const actionList = (list, low, more) => {
      const head = () => {
        text('Action items', M, y, 12.75, bold);
        y -= 20;
        line(M, W - M, y, 1.1, ink);
        y -= 9;
      };
      if (y - 80 < low) more();
      head();
      for (const a of list) {
        const dw = a.due ? 104 : 0, tw = CW - 22 - dw, what = wrap(a.text, bold, 10.8, tw).slice(0, 40), sub = wrap([a.where, a.item, a.who && `For ${a.who}`].filter(Boolean).join(' · '), font, 9.6, tw).slice(0, 4), h = (form ? 19 : 0) + what.length * 14 + sub.length * 12.5 + 12;
        if (y - h < low) {
          more();
          head();
        }
        noteLine(box(M, y, 12.5, 1.2, a), M + 22, W - M, y - h + 13);
        lines(what, M + 22, y - 1, 10.8, 14, bold);
        lines(sub, M + 22, y - 1 - what.length * 14, 9.6, 12.5, font, mid);
        if (a.due) right(T(`${a.late ? 'Overdue: ' : 'Due '}${a.due}`), W - M, y - 1, 10, bold, a.late ? red : ink);
        y -= h;
        line(M, W - M, y + 5);
      }
      y -= 14;
    };

    /** The open items without a photo (a contractor's list): by room, a box to tick for each. more(): on to the next page. */
    const NW = 190;
    const bareList = (list, title, low, more) => {
      const head = (t) => {
        text(t, M, y, 12.75, bold);
        y -= 20;
        line(M, W - M, y, 1.1, ink);
        y -= 9;
      };
      const room = (it, on2) => {
        if (!it.where) return;
        text(fit(it.where + (on2 ? ', continued' : ''), bold, 11, CW), M, y - 1, 11, bold);
        y -= 18;
      };
      const size = (it) => {
        // (to send back: the line for a note where the facts would be, those under the words)
        if (form) {
          const what = wrap(it.text, font, 10.8, CW - 22 - NW - 14).slice(0, 40), meta = it.meta ? wrap(it.meta, font, 9.2, CW - 22 - NW - 14).slice(0, 2) : [];
          return { mw: 0, what, meta, h: Math.max(what.length * 14 + meta.length * 12, 17) + 7 };
        }
        const mw = it.meta ? Math.min(CW * 0.42, wide(T(it.meta), font, 9.6)) : 0, what = wrap(it.text, font, 10.8, CW - 22 - (mw ? mw + 14 : 0)).slice(0, 40);
        return { mw, what, meta: [], h: Math.max(what.length * 14, 13) + 6 };
      };
      if (y - 90 < low) more();
      head(title);
      list.forEach((it, i) => {
        const fresh = !i || list[i - 1].where !== it.where, { mw, what, meta, h } = size(it);
        if (y - h - (fresh && it.where ? 18 : 0) < low) {
          more();
          head(`${title}, continued`);
          room(it, !fresh);
        } else if (fresh) {
          if (i && it.where) y -= 5;
          room(it);
        }
        noteLine(box(M, y, 11.5, 1.1, it), W - M - NW, W - M, y - 14);
        lines(meta, M + 22, lines(what, M + 22, y - 0.6, 10.8, 14, font) + 0.6, 9.2, 12, font, mid);
        if (mw) right(fit(it.meta, font, 9.6, mw + 0.5), W - M, y - 1.4, 9.6, font, mid);
        y -= h;
        if (list[i + 1] && list[i + 1].where !== it.where) line(M, W - M, y + 1);
      });
      y -= 14;
    };
    const bareTitle = (items) => (items.length ? 'Also open, without a photo' : 'Open items');

    /* ---------- the photo log ---------- */
    const HOWTO = 'Tick each one when it’s done, add a note if you need to, then save this PDF and send it back.';
    const logCover = () => {
      add('');
      letterhead(162);
      const big = wrap(data.title, bold, 22.5, CW).slice(0, 3);
      y = lines(big, M, y, 22.5, 26, bold);
      if (data.by2) text(T(`Please complete by ${data.by2}`, bold), M, y, 13, bold, red);
      else if (data.layout === 'done') text(T('Before and after photos of the finished work'), M, y, 12, font, mid);
      else text(T(data.con ? 'What’s still open on the completion list' : 'Items still open on the completion list, with photos'), M, y, 12, font, mid);
      if (form) {
        y -= 17;
        text(T(HOWTO), M, y, 11, font);
      }
      y -= 28;
      line(M, W - M, y, 1.5, red);
      y -= 12;
      const cells = [['Project', data.project], ['Trade', data.only], ['Drawing set', on('file') && data.file], ['Date', data.date], ['Prepared by', on('by') && data.by]].filter((c) => c[1]), cw = (CW - 12 * (cells.length - 1)) / cells.length;
      let low = y;
      cells.forEach(([k, v], i) => {
        const x = M + i * (cw + 12);
        text(k, x, y, 8.6, font, mid);
        low = Math.min(low, lines(wrap(v, bold, 10.5, cw), x, y - 13, 10.5, 13, bold));
      });
      y = low - 8;
      line(M, W - M, y);
      y -= 22;
      if (!data.tables.length && data.actions.length) {
        actionList(data.actions, BOTTOM, () => add(''));
        if (!data.items.length && !data.bare.length) lines(wrap(data.note, font, 10.5, CW * 0.88), M, y, 10.5, 14.5, font, mid);
      }
      if (!data.tables.length) return; // (no summary: the items start right here)
      const pad = data.tables.length > 1 ? 7 : 13; // (two tables: closer rows, to keep them on one page)
      for (const t of data.tables) {
        const nc = t.head.length - 1, colW = Math.min(78, (CW - 130) / nc), nameW = CW - colW * nc - 8;
        const head = () => {
          text(T(t.title, bold), M, y, 12.75, bold);
          y -= 24;
          const h = t.head.map((v, i) => (i ? wrap(v, bold, 9, colW - 8) : wrap(v, bold, 9, nameW)).slice(0, 2)), n = Math.max(...h.map((x) => x.length));
          h.forEach((ls, i) => ls.forEach((ln, k) => (i ? right : text)(ln, i ? M + nameW + 8 + i * colW - 4 : M, y - (n - ls.length + k) * 11, 9, bold, mid)));
          y -= n * 11 + 4;
          line(M, W - M, y);
        };
        if (y - 90 < BOTTOM) add('');
        head();
        const row = (cells2, f) => {
          const name = wrap(cells2[0], f, 10.5, nameW), rh = pad + name.length * 13;
          if (y - rh < BOTTOM) {
            add('');
            head();
          }
          lines(name, M, y - pad / 2 - 1.5, 10.5, 13, f);
          cells2.slice(1).forEach((v, i) => right(String(v), M + nameW + 8 + (i + 1) * colW - 4, y - pad / 2 - 1.5, 10.5, f === bold || i === t.boldCol ? bold : font));
          y -= rh;
        };
        t.rows.forEach((r) => { row(r, font); line(M, W - M, y); });
        line(M, W - M, y, 1.5, ink);
        row(t.total, bold);
        y -= 16;
      }
      if (data.actions.length) actionList(data.actions, BOTTOM, () => add(''));
      const note = wrap(data.note, font, 10.5, CW * 0.88);
      if (y - note.length * 14.5 < BOTTOM) add('');
      lines(note, M, y, 10.5, 14.5, font, mid);
    };
    // in sections (each apartment its own, say), the photos are a touch smaller: three still fit where new ones start on the page
    const parts = data.items.some((it) => it.group != null), BAR = form ? 26 : 0, PW = parts ? (form ? 221 : 244) : form ? 250 : 261, PH = parts ? (form ? 166 : 183) : form ? 188 : 196,  TX = M + PW + 15, TW = W - M - TX, PLW = 126, PLH = 84;
    const logItem = async (it, more) => {
      const name = on('trade') ? it.trade : on('con') ? it.con : '', head = on('no') || on('tag') || name ? 26 : 1;
      const con = on('trade') && on('con') && it.con && !form ? wrap(`Contractor: ${it.con}`, font, 10.5, TW) : [], mk = mark(it) && mark(it) + 7, loc = on('loc') && it.loc ? wrap(it.loc, bold, 11.25, TW - mk) : [], locH = Math.max(loc.length * 14, mk ? 16 : 0), desc = on('desc') ? wrap(it.desc || 'No description', font, 11.25, TW) : [];
      const facts = [['Sheet', on('sheet') && it.sheet], ['Added', on('added') && it.added], ['Open', on('days') && it.open], ['Punch list', on('punch') && it.punch && `#${it.punch}`]].filter((f) => f[1]);
      const low = it.plan ? PLH : facts.length ? 26 : 0, above = head + (con.length ? con.length * 13 + 5 : 0), fixed = above + locH + 5 + 9 + low;
      // (a very long description goes on, on the next page, rather than being cut)
      const room = TOP - BOTTOM - 40, most = Math.max(3, Math.floor((room - fixed) / 15)), rest = desc.splice(most);
      const h = Math.max(PH, fixed + desc.length * 15);
      if (more.need(h + BAR)) more.start();
      else more.gap();
      const top = y;
      await photos(it.photos, M, top, PW, PH);
      const pw = on('no') ? pill(it.no, TX, top) + 6 : 0, said = it.tag || 'Open', tag = on('tag') ? wide(said, bold, 9) + 12 : 0;
      if (name) text(fit(name, bold, 10.5, TW - pw - tag - 8), TX + pw, top - 5.6, 10.5, bold);
      if (tag) {
        page.drawRectangle({ x: W - M - tag, y: top - 17, width: tag, height: 14.5, borderColor: red, borderWidth: 1.1 });
        text(said, W - M - tag + 6, top - 6.4, 9, bold, red);
      }
      lines(con, TX, top - head + 1, 10.5, 13);
      if (mk) drawMark(it, TX, top - above + 2);
      lines(loc, TX + mk, top - above, 11.25, 14, bold);
      const y1 = top - above - locH;
      lines(desc, TX, y1 - 5, 11.25, 15, font, it.desc ? ink : mid);
      const base = top - h;
      if (it.plan) {
        const img = await embedPicture(doc, it.plan.bytes);
        if (img) {
          page.drawImage(img, { x: TX, y: base, width: PLW, height: PLH });
          const cx = TX + it.plan.fx * PLW, cy = base + PLH - it.plan.fy * PLH, n = String(it.no), ns = n.length > 2 ? 6 : 7.5;
          page.drawCircle({ x: cx, y: cy, size: 11.5, color: red, opacity: 0.16 });
          page.drawCircle({ x: cx, y: cy, size: 6.6, color: red });
          if (on('no')) page.drawText(n, { x: cx - wide(n, bold, ns) / 2, y: cy - ns * 0.36, size: ns, font: bold, color: white });
        }
        page.drawRectangle({ x: TX, y: base, width: PLW, height: PLH, borderColor: rule, borderWidth: 0.75 });
        const fh = Math.min(27, PLH / facts.length), fx = TX + PLW + 10;
        facts.forEach(([k, v], i) => {
          const fy = base + (facts.length - i) * fh;
          if (fh < 25) { // four of them: each on one line
            text(k, fx, fy - 4, 8.2, font, mid);
            text(fit(v, bold, 9.5, W - M - fx - wide(`${k} `, font, 8.2) - 2), fx + wide(`${k} `, font, 8.2) + 2, fy - 3.2, 9.5, bold);
          } else {
            text(k, fx, fy, 8.2, font, mid);
            text(fit(v, bold, 10.5, W - M - fx), fx, fy - 10.5, 10.5, bold);
          }
        });
      } else {
        const fw = TW / facts.length;
        facts.forEach(([k, v], i) => {
          text(k, TX + i * fw, base + 24, 8.2, font, mid);
          text(fit(v, bold, 10.5, fw - 6), TX + i * fw, base + 13.5, 10.5, bold);
        });
      }
      y = base;
      if (form) {
        const row = box(M, base - 8, 14.5, 1.3, it, top);
        text('Done', M + 21, base - 11, 11, bold);
        noteLine(row, M + 62, W - M, base - 22.5);
        y -= BAR;
      }
      while (rest.length) {
        more.start(` (item ${it.no})`);
        y = lines(rest.splice(0, Math.floor((y - BOTTOM) / 15)), M, y, 11.25, 15);
      }
    };
    /* ---------- finished work: before and after, side by side ---------- */
    const GREEN = hexToRgb('#2e7d32'), BW = (CW - 12) / 2, BH = 160;
    const doneItem = async (it, more) => {
      const name = [it.trade, it.con && `Contractor: ${it.con}`].filter(Boolean).join(' · '), when = it.done ? T(`Completed ${it.done}`, bold) : 'Completed', tag = wide(when, bold, 9) + 12;
      const loc = it.loc ? wrap(it.loc, bold, 11.25, CW) : [], desc = it.desc ? wrap(it.desc, font, 11, CW).slice(0, 12) : [], h = 25 + loc.length * 14 + desc.length * 14 + 21 + BH;
      if (more.need(h)) more.start();
      else more.gap();
      const pw = pill(it.no, M, y) + 7;
      text(fit(name, bold, 11, CW - pw - tag - 10), M + pw, y - 5.4, 11, bold);
      page.drawRectangle({ x: W - M - tag, y: y - 17, width: tag, height: 14.5, color: GREEN });
      text(when, W - M - tag + 6, y - 6.4, 9, bold, white);
      y = lines(desc, M, lines(loc, M, y - 25, 11.25, 14, bold), 11, 14) - 5;
      for (const [k, list] of [it.before, it.after].entries()) {
        const x = M + k * (BW + 12), t = k ? 'After' : 'Before';
        text(t, x, y, 9.6, bold, k ? GREEN : ink);
        const d = [...new Set(list.map((p) => p.day).filter(Boolean))].slice(-1)[0];
        if (d) text(T(`· ${d}`), x + wide(`${t} `, bold, 9.6), y, 9.6, font, mid);
        await photos(list, x, y - 14, BW, BH);
        if (!list.length) {
          const no = 'No photo from before';
          text(no, x + (BW - wide(no, font, 9.6)) / 2, y - 14 - BH / 2 + 4, 9.6, font, mid);
        }
        if (k) page.drawRectangle({ x, y: y - 14 - BH, width: BW, height: BH, borderColor: GREEN, borderWidth: 1.1 });
      }
      y -= 14 + BH;
    };
    const log = async (drawItem = logItem, noun = 'open') => {
      logCover();
      // (bare: right under the names at the top, when there's no summary)
      let first = !!data.tables.length, bare = !first, group = null;
      for (const it of data.items) {
        const fresh = it.group !== group;
        // its own bar: dark where a section starts, an outline where it goes on, on the next page
        const heading = (extra) => {
          if (it.group == null) return;
          const n = data.items.filter((x) => x.group === it.group).length, count = `${n} ${noun} item${n > 1 ? 's' : ''}`, on2 = fresh && !extra, color = on2 ? white : ink;
          const said = on2 ? '' : T(`continued${extra || ''}`), room = CW - 18 - 14 - wide(count, font, 10.5) - (said ? wide(said, font, 10.5) + 8 : 0) - 11;
          page.drawRectangle({ x: M, y: y - 28, width: CW, height: 28, ...(on2 ? { color: ink } : { borderColor: ink, borderWidth: 0.8 }) });
          page.drawRectangle({ x: M, y: y - 28 - (on2 ? 0 : 0.4), width: 7, height: on2 ? 28 : 28.8, color: red });
          let x = M + 18;
          fit(it.group || '', bold, 15, room).split(' › ').forEach((t, i) => {
            if (i) {
              text('›', x + 6, y - 8.2, 15, font, on2 ? rule : mid);
              x += 12 + wide('›', font, 15);
            }
            text(t, x, y - 8.4, 15, bold, color);
            x += wide(t, bold, 15);
          });
          if (said) text(said, x + 8, y - 11.8, 10.5, font, mid);
          right(count, W - M - 11, y - 10.2, 10.5, font, on2 ? white : mid);
          y -= 38;
        };
        const hh = it.group == null ? 0 : 38, apart = !parts ? 24 : fresh ? 20 : 18; // (a new section stands well clear of the one before)
        await drawItem(it, {
          need: (h) => first || y - (bare ? 0 : apart) - (fresh ? hh : 0) - h < BOTTOM,
          start: (extra) => {
            add('');
            heading(extra);
          },
          gap: () => {
            if (!bare) {
              y -= apart / 2;
              if (!parts || !fresh) line(M, W - M, y);
              y -= apart / 2;
            }
            if (fresh) heading();
          },
        });
        first = bare = false;
        group = it.group;
      }
      if (data.bare.length) {
        // (after the photos, on the same page if there's room for some of it; without any, right where they'd start)
        if (data.items.length && y - 150 < BOTTOM) add('');
        else y -= data.items.length || data.tables.length ? 22 : 0;
        bareList(data.bare, bareTitle(data.items), BOTTOM, () => add(''));
      }
    };

    /* ---------- a sheet for each trade ---------- */
    const SIGN = on('sign') ? 56 : 0, TPW = 180, TPH = 135, WX = M + TPW + 12, DW = on('done') ? 84 : 0, WW = W - M - DW - (DW ? 14 : 0) - WX;
    const tradeSheet = async (name, items, acts, bare) => {
      // the same contractor for all of it: at the top, else on each
      const cons = on('con') ? [...new Set(items.map((it) => it.con))] : [], all = data.con && on('con') ? data.con : cons.length === 1 ? cons[0] : '', n = items.length + bare.reduce((t, b) => t + b.n, 0);
      const head = () => {
        [['Photo', M], ['Work to complete', WX], ...(DW ? [['Done', W - M - DW]] : [])].forEach(([t, x]) => text(t, x, y, 9, bold, mid));
        y -= 14;
        line(M, W - M, y, 1.1, ink);
        y -= 9;
      };
      add(name);
      letterhead(135);
      const rt = [`Open items to complete`, `${data.project} · ${data.date}`], big = wrap(name, bold, 22.5, CW * 0.52);
      const h = Math.max(big.length * 25, 30), rl = rt.map((t) => fit(t, font, 10.5, CW * 0.46));
      lines(big, M, y, 22.5, 25, bold);
      rl.forEach((t, k) => right(t, W - M, y - h + 26 - k * 14, 10.5, font, mid));
      y -= h + 4;
      if (all) y = lines(wrap(`Contractor: ${all}`, bold, 12, CW), M, y + 1, 12, 15, bold) - 5;
      if (data.by2) y = lines(wrap(`Please complete by ${data.by2}`, bold, 12, CW), M, y + 1, 12, 15, bold, red) - 5;
      line(M, W - M, y, 1.5, red);
      y -= 12;
      const todo = form ? ` ${HOWTO}` : DW ? ' Check off, date and initial each one when the work is done, then return this sheet.' : SIGN ? ' Sign and return this sheet when the work is done.' : '';
      y = lines(wrap(!n ? 'Action items still to do.' : `${n} open item${n > 1 ? 's' : ''} ${name === data.noTrade ? 'with no trade given yet' : 'for this trade'}.${todo}`, font, 10.5, CW * 0.86), M, y, 10.5, 14.5) - 10;
      if (items.length) head();
      const low = BOTTOM + SIGN;
      for (const [i, it] of items.entries()) {
        const no = on('no'), nx = no ? Math.max(19.5, wide(String(it.no), bold, 10) + 11) + 6 : 0, mk = mark(it), px = nx + (mk && mk + 7), loc = on('loc') ? wrap(it.loc, bold, 11, WW - px) : [], desc = on('desc') ? wrap(it.desc || 'No description', font, 11.25, WW) : [];
        const con = on('con') && it.con && !all ? wrap(`Contractor: ${it.con}`, font, 10.5, WW) : [];
        const said = [on('sheet') && it.sheet && `Sheet ${it.sheet}`, on('added') && it.added && `added ${it.added}`, on('days') && it.open && `open ${it.open}`, on('punch') && it.punch && `punch #${it.punch}`].filter(Boolean).join(' · ');
        const meta = said ? wrap(said[0].toUpperCase() + said.slice(1), font, 9.4, WW) : [];
        const over = 8 + Math.max(no ? 19.5 : mk ? 16 : 0, loc.length * 14) + (con.length ? con.length * 14 + 3 : 0) + meta.length * 12 + 8, most = Math.max(3, Math.floor((TOP - 40 - low - over) / 15)), rest = desc.splice(most);
        const rh = Math.max(TPH, over + desc.length * 15 + (form ? 19 : 0));
        const next = () => {
          add(name);
          text(`${fit(name, bold, 12, CW - 80)}, continued`, M, y, 12, bold);
          y -= 17;
          head();
        };
        if (y - rh < low) next();
        const top = y;
        await photos(it.photos, M, top, TPW, TPH);
        if (no) pill(it.no, WX, top);
        if (mk) drawMark(it, WX + nx, no ? top - 2.8 : top + 1);
        let ty = no || mk || loc.length ? Math.min(lines(loc, WX + px, no ? top - 5.4 : top - 1, 11, 14, bold) + 5.4, no ? top - 19.5 : mk ? top - 14 : top) - 6 : top - 1;
        ty = lines(con, WX, ty, 10.5, 14) - (con.length ? 3 : 0);
        ty = lines(desc, WX, ty, 11.25, 15, font, it.desc ? ink : mid) - 3;
        if (!rest.length) lines(meta, WX, ty, 9.4, 12, font, mid);
        const dx = W - M - DW;
        const row = DW ? box(dx, top, 19.5, 1.4, it, top) : form ? box(WX, top - rh + 13.5, 12.5, 1.2, it, top) : null;
        if (DW) {
          ['Date', 'Initials'].forEach((t, k) => {
            text(t, dx, top - 31 - k * 38, 8.6, font, mid);
            line(dx, W - M, top - 60 - k * 38, 0.75, ink);
            if (row) field(`${k ? 'ps_by' : 'ps_day'}_${row.i}`, dx, top - 59.2 - k * 38, DW, 16, 40);
          });
        }
        noteLine(row, DW ? WX : WX + 20, WX + WW, top - rh + 2);
        y = top - rh;
        while (rest.length) {
          next();
          y = lines(rest.splice(0, Math.floor((y - low - meta.length * 12) / 15)), WX, y, 11.25, 15);
          if (!rest.length) y = lines(meta, WX, y - 3, 9.4, 12, font, mid);
        }
        if (i < items.length - 1 && y - 9 > low) line(M, W - M, y - 9);
        y -= 18;
      }
      const on2 = () => {
        add(name);
        text(`${fit(name, bold, 12, CW - 80)}, continued`, M, y, 12, bold);
        y -= 24;
      };
      if (bare.length) bareList(bare, bareTitle(items), low, on2);
      if (acts.length) actionList(acts, low, on2);
      const sy = BOTTOM + 22;
      if (SIGN) [['Contractor signature', 0, 0.38], ['Print name and company', 0.415, 0.795], ['Date', 0.83, 1]].forEach(([t, a, b]) => {
        line(M + CW * a, M + CW * b, sy, 0.75, ink);
        text(t, M + CW * a, sy - 5, 8.6, font, mid);
      });
    };

    /* ---------- weekly progress: a page or two ---------- */
    const week = () => {
      const BEFORE = hexToRgb('#9ec5f4'), NOW = hexToRgb('#1c5cab'), pc = (v) => (v == null ? '–' : `${v}%`);
      add('');
      letterhead(150);
      text('Weekly Progress', M, y, 22.5, bold);
      y -= 26;
      text(T(data.week), M, y, 12, font, mid);
      y -= 24;
      line(M, W - M, y, 1.5, red);
      y -= 12;
      const cells = [['Project', data.project], ['Drawing set', data.file], ['Date', data.date], ['Prepared by', data.by]].filter((c) => c[1]), cw = (CW - 12 * (cells.length - 1)) / cells.length;
      let low = y;
      cells.forEach(([k, v], i) => {
        text(k, M + i * (cw + 12), y, 8.6, font, mid);
        low = Math.min(low, lines(wrap(v, bold, 10.5, cw), M + i * (cw + 12), y - 13, 10.5, 13, bold));
      });
      y = low - 8;
      line(M, W - M, y);
      y -= 20;
      // the number, and what it's made of
      const big = pc(data.now.pct), bw = wide(big, bold, 44);
      text(big, M, y, 44, bold);
      const say = data.said.map((s) => wrap(s, font, 12, CW - bw - 18)).flat();
      lines(say, M + bw + 18, y - Math.max(0, (34 - say.length * 16) / 2), 12, 16, font);
      y -= Math.max(38, say.length * 16) + 18;
      // week by week: one line
      if (data.weeks.length > 1) {
        text('Complete at the end of each week', M, y, 12.75, bold);
        y -= 26;
        const ph = 92, x0 = M + 30, x1 = W - M - 34, y0 = y - ph, n = data.weeks.length, X = (i) => x0 + 8 + (i * (x1 - x0 - 16)) / (n - 1), Y = (v) => y0 + (v / 100) * ph;
        for (const v of [0, 50, 100]) {
          line(x0, x1, Y(v), 0.6);
          right(`${v}%`, x0 - 6, Y(v) + 3.2, 8.6, font, mid);
        }
        data.weeks.forEach((w, i) => i && page.drawLine({ start: { x: X(i - 1), y: Y(data.weeks[i - 1].pct) }, end: { x: X(i), y: Y(w.pct) }, thickness: 2, color: NOW }));
        data.weeks.forEach((w, i) => {
          const last = i === n - 1;
          page.drawCircle({ x: X(i), y: Y(w.pct), size: last ? 5.6 : 4.4, color: white });
          page.drawCircle({ x: X(i), y: Y(w.pct), size: last ? 4.2 : 3, color: NOW });
          text(w.label, X(i) - wide(w.label, last ? bold : font, 8.6) / 2, y0 - 7, 8.6, last ? bold : font, last ? ink : mid);
        });
        const a = data.weeks[0], z = data.weeks[n - 1];
        text(pc(z.pct), X(n - 1) + 9, Y(z.pct) + 4, 11, bold);
        if (a.pct !== z.pct && n > 2) text(pc(a.pct), X(0) - wide(pc(a.pct), font, 9) / 2, Y(a.pct) + 15, 9, font, mid);
        y = y0 - 38;
      }
      const cols = [data.past ? 'Before' : 'Last week', data.past ? 'After' : 'Now', 'Change', 'Finished', 'Open'], colW = 46, x2 = W - M - colW * cols.length, nameW = 148, bx = M + nameW + 10, bw2 = x2 - bx - 12;
      const head = (title, on2) => {
        text(T(title + (on2 ? ', continued' : ''), bold), M, y, 12.75, bold);
        // (what the bars' two blues are)
        let kx = W - M;
        for (const [c, t] of [[NOW, data.past ? 'Finished that week' : 'Finished this week'], [BEFORE, 'Finished before']]) {
          kx -= wide(t, font, 8.6);
          text(t, kx, y - 2, 8.6, font, mid);
          kx -= 12;
          page.drawRectangle({ x: kx, y: y - 9.5, width: 8, height: 8, color: c });
          kx -= 12;
        }
        y -= 24;
        cols.forEach((c, i) => right(c, x2 + (i + 1) * colW, y, 8.6, bold, mid));
        y -= 14;
        line(M, W - M, y);
      };
      const bar = (r, h) => {
        const top = y - 6.5, w = (k) => (r.n ? (bw2 * k) / r.n : 0), a = w(r.before), b = w(r.done);
        page.drawRectangle({ x: bx, y: top - h, width: bw2, height: h, color: hexToRgb('#e9ecef') });
        if (a > 0) page.drawRectangle({ x: bx, y: top - h, width: a, height: h, color: BEFORE });
        if (b > a) page.drawRectangle({ x: bx + a + (a > 0 && b - a > 3 ? 1.2 : 0), y: top - h, width: b - a - (a > 0 && b - a > 3 ? 1.2 : 0), height: h, color: NOW });
      };
      for (const t of data.tables) {
        if (y - 96 < BOTTOM) add('');
        head(t.title);
        const row = (r, f) => {
          const name = wrap(r.name, f, 10.5, nameW).slice(0, 3), h = 8 + Math.max(1, name.length) * 13;
          if (y - h < BOTTOM) {
            add('');
            head(t.title, true);
          }
          lines(name, M, y - 5.5, 10.5, 13, f);
          bar(r, 9);
          [pc(r.last), pc(r.pct), r.change == null ? '–' : r.change > 0 ? `+${r.change}` : r.change < 0 ? `-${-r.change}` : '0', r.week ? String(r.week) : '–', r.n - r.done ? String(r.n - r.done) : '–'].forEach((v, i) => right(v, x2 + (i + 1) * colW, y - 5.5, 10.5, f === bold || i === 1 ? bold : font, i === 0 || v === '–' || v === '0' ? mid : ink));
          y -= h;
        };
        t.rows.forEach((r) => { row(r, font); line(M, W - M, y); });
        if (t.total) {
          line(M, W - M, y, 1.5, ink);
          row(t.total, bold);
        }
        y -= 22;
      }
      if (data.stuck.length) {
        const sh = (on2) => {
          text(T(`Nothing finished in two weeks or more${on2 ? ', continued' : ''}`), M, y, 12.75, bold);
          y -= 20;
          line(M, W - M, y, 1.1, ink);
          y -= 2;
        };
        if (y - 64 < BOTTOM) add('');
        sh();
        for (const r of data.stuck) {
          const t = T(r.said), name = wrap(r.name, font, 10.5, CW - wide(t, font, 10) - 16), h = 7 + name.length * 13;
          if (y - h < BOTTOM) {
            add('');
            sh(true);
          }
          lines(name, M, y - 5, 10.5, 13);
          right(t, W - M, y - 5, 10, font, mid);
          y -= h;
          line(M, W - M, y);
        }
        y -= 16;
      }
      // how it's counted: when there's room (never a page of its own)
      const note = wrap(data.note, font, 9.4, CW * 0.92);
      if (y - note.length * 12.5 >= BOTTOM - 6) lines(note, M, y, 9.4, 12.5, font, mid);
    };

    /* ---------- the Completion Report, the Picture Report and the signed pages ----------
     * Everything on the completion list, done or not, space by space, under a dark bar each. The two reports have the same
     * items with the same numbers. A signed page has what was on the list when it was signed, and the signature. */
    const FULL = { complete: 1, pics: 1, sign: 1 }[data.layout], RED = hexToRgb('#c00000'), GOOD = hexToRgb('#00863d'), AMBER = hexToRgb('#ffc000'), GRAY = hexToRgb('#8b949c'), STATE = { late: 'Overdue', said: 'Ready to check', open: 'Open', done: 'Complete' };
    const headed = (t) => `${data.project ? `${data.project} - ` : ''}${t}`;
    /** Words of several looks, one after the other, in lines no wider than maxW. runs: [{ t, b: bold, c: color }]. */
    const flow = (runs, size, maxW) => {
      const out = [[]];
      let w = 0;
      for (const r of runs) {
        const f = r.b ? bold : font, sp = wide(' ', f, size);
        String(r.t == null ? '' : r.t).replace(/\r\n?/g, '\n').trim().split('\n').forEach((para, n) => {
          if (n) { out.push([]); w = 0; }
          for (let word of T(para, f).split(/\s+/).filter(Boolean)) {
            for (;;) {
              const line0 = out[out.length - 1], gap = w ? sp : 0, ww = wide(word, f, size), last = line0[line0.length - 1];
              if (w + gap + ww <= maxW || (!w && word.length < 2)) {
                if (last && last.r === r) last.t += ' ' + word;
                else line0.push({ r, t: word, f, c: r.c, x: w + gap });
                w += gap + ww;
                break;
              }
              if (w) { out.push([]); w = 0; continue; }
              let k = word.length - 1; // (a word too long for a line is broken)
              while (k > 1 && wide(word.slice(0, k), f, size) > maxW) k--;
              line0.push({ r, t: word.slice(0, k), f, c: r.c, x: 0 });
              word = word.slice(k);
              out.push([]);
            }
          }
        });
      }
      return out.filter((l, i) => l.length || i < out.length - 1);
    };
    /** …as lines of a table's cell: { p: its pieces, size, h: how tall, g: the space over it }. */
    const cell = (runs, w, o) => { const { size = 9, h = 11.8, g = 0 } = o || {}; return flow((Array.isArray(runs) ? runs : [{ t: runs }]).filter((r) => r && r.t !== '' && r.t != null), size, w).map((p, i) => ({ p, size, h, g: i ? 0 : g })); };
    const tall = (l) => l.reduce((t, x, i) => t + x.h + (i ? x.g || 0 : 0), 0);
    /** Where something stands: a dot, and always the word beside it. */
    const mark2 = (st, x, yy) => {
      page.drawCircle({ x: x + 3, y: yy - 4.2, size: st === 'open' ? 2.5 : 3.1, ...(st === 'open' ? { color: white, borderColor: GRAY, borderWidth: 1.3 } : { color: { late: RED, said: AMBER, done: GOOD }[st], ...(st === 'said' ? { borderColor: hexToRgb('#c98f00'), borderWidth: 0.8 } : {}) }) });
    };
    const stateCell = (st, w) => cell([{ t: STATE[st], b: st === 'late', c: st === 'late' ? RED : ink }], w - 10).map((l, i) => ({ ...l, dot: i ? '' : st, in: 10 }));
    const put = (l, x, yy) => {
      if (l.dot) mark2(l.dot, x, yy);
      for (const p of l.p) text(p.t, (l.right ? x - l.p.reduce((m, q) => Math.max(m, q.x + wide(q.t, q.f, l.size)), 0) : x + (l.in || 0)) + p.x, yy, l.size, p.f, p.c);
    };
    /** A row: cells [{ x, l: lines }]. A line longer than what's left of the page goes on, on the next. more(): the next page, with its heads. */
    const tableRow = (cells, more, o) => {
      const { pad = 5.5, rule: under = true } = o || {};
      let left = cells.map((c) => c.l.slice());
      const need = () => Math.max(...left.map(tall)) + 2 * pad;
      if (y - need() < BOTTOM && (need() < 560 || y - BOTTOM < 70)) more();
      for (;;) {
        const y0 = y - pad;
        let low = y0;
        left = left.map((l, i) => {
          let yy = y0, k = 0;
          for (; k < l.length; k++) {
            const g = k ? l[k].g || 0 : 0;
            if (k && yy - g - l[k].h < BOTTOM) break;
            put(l[k], cells[i].x, yy - g);
            yy -= g + l[k].h;
          }
          low = Math.min(low, yy);
          return l.slice(k);
        });
        y = low - pad;
        if (under) line(M, W - M, y);
        if (!left.some((l) => l.length)) return;
        more();
      }
    };
    const heads = (list, o) => {
      const { from = M, to = W - M } = o || {};
      y -= 6;
      for (const [t, x, r] of list) (r ? right : text)(T(t, bold), x, y, 8.4, bold, mid);
      y -= 13.5;
      line(from, to, y, 0.9, GRAY);
    };
    /** A space's dark bar: where it is, and how far along. */
    const barOf = (name, said) => { const l = flow(name.split(' › ').flatMap((t, i) => [...(i ? [{ t: '›', c: hexToRgb('#9aa3ab') }] : []), { t, b: true, c: white }]), 10, CW - wide(T(said), font, 9) - 34); return { l, h: 19 + (l.length - 1) * 13 }; };
    const spaceBar = (name, said) => {
      const { l, h } = barOf(name, said);
      page.drawRectangle({ x: M, y: y - h, width: CW, height: h, color: ink });
      page.drawRectangle({ x: M, y: y - h, width: 5, height: h, color: red });
      l.forEach((p, i) => put({ p, size: 10 }, M + 12, y - 5.8 - i * 13));
      right(T(said), W - M - 8, y - 6.2, 9, font, white);
      y -= h;
    };
    /** The top of the first page: the logo, the report's name, the day, who it's from and what's in it. */
    const topOf = (title, sub) => {
      add('');
      letterhead(162);
      for (const l of wrap(title, bold, 17, CW)) { text(l, (W - wide(l, bold, 17)) / 2, y, 17, bold); y -= 21; }
      y -= 1;
      for (const l of wrap(sub, font, 9.6, CW)) { text(l, (W - wide(l, font, 9.6)) / 2, y, 9.6, font, mid); y -= 13; }
      y -= 8;
      line(M, W - M, y, 1.6, ink);
      y -= 12;
    };
    const said2 = (runs, size, lead) => { for (const p of flow(runs, size, CW)) { put({ p, size }, M, y); y -= lead; } };
    const heading = (t, need) => { if (y - need < BOTTOM) add(''); text(T(t, bold), M, y, 11.5, bold); y -= 14; };
    /** What's written on an item: the action items first, in bold, then the notes, each with its day. */
    const noteRuns = (n) => [{ t: n.t, b: n.b }, { t: n.r, b: true, c: RED }, { t: n.p }, { t: n.d, c: mid }].filter((r) => r.t);
    const noteLines = (notes, w) => notes.flatMap((n) => cell(noteRuns(n), w, { g: 4 }));
    const nameRuns = (it) => [it.where && { t: `${it.where}:` }, { t: it.name, b: true }].filter(Boolean);

    const complete = () => {
      topOf(headed('Completion Report'), data.sub);
      said2([{ t: data.said[0], b: true }], 11, 15);
      if (data.said.length > 1 || data.late) said2([data.late && { t: data.late, b: true, c: RED }, ...data.said.slice(1).map((t) => ({ t }))].filter(Boolean), 9.8, 13.5);
      y -= 4;
      line(M, W - M, y);
      y -= 20;
      if (data.actions.length) {
        const X = [M + 4, M + 82, M + 274, M + 366, W - M - 4], top = () => heads([['Due', X[0]], ['Action', X[1]], ['Contractor', X[2]], ['Location', X[3]], ['No.', X[4], true]]);
        heading('Action items', 60);
        top();
        for (const a of data.actions) {
          tableRow([
            { x: X[0], l: cell([{ t: a.due ? `${a.due}${a.late ? ' overdue' : ''}` : '–', b: a.late, c: a.late ? RED : ink }], 74) }, { x: X[1], l: cell([{ t: a.text, b: true }], 184) },
            { x: X[2], l: cell(a.con, 86) }, { x: X[3], l: cell(a.where, W - M - 30 - X[3]) }, { x: X[4], l: cell(a.no ? String(a.no) : '', 26).map((l) => ({ ...l, right: true })) },
          ], () => { add(''); heading('Action items, continued', 0); top(); });
        }
        y -= 20;
      }
      // how far along: by trade and by building, beside each other
      if (data.tables.length) {
        const gap = 26, w = data.tables.length > 1 ? (CW - gap) / 2 : CW * 0.6, at = (i) => M + i * (w + gap), most = Math.max(...data.tables.map((t) => t.rows.length)), nw = w - 8 - 3 * 38;
        const top = () => {
          const y0 = y;
          data.tables.forEach((t, i) => {
            y = y0;
            text(T(t.title, bold), at(i), y, 11.5, bold);
            y -= 14;
            heads([[t.head, at(i) + 4], ...['Items', 'Open', 'Done'].map((h, k) => [h, at(i) + w - 4 - (2 - k) * 38, true])], { from: at(i), to: at(i) + w });
          });
        };
        if (y - 34 - Math.min(most, 6) * 18 < BOTTOM) add('');
        top();
        for (let k = 0; k < most; k++) {
          const row = data.tables.map((t) => t.rows[k]), ls = row.map((r) => (r ? wrap(r.name, font, 9.2, nw).slice(0, 3) : [])), h = 6.5 + Math.max(1, ...ls.map((l) => l.length)) * 11.8;
          if (y - h < BOTTOM) { add(''); top(); }
          row.forEach((r, i) => {
            if (!r) return;
            lines(ls[i], at(i) + 4, y - 5, 9.2, 11.8);
            [String(r.n), String(r.n - r.done), r.pct].forEach((v, j) => right(v, at(i) + w - 4 - (2 - j) * 38, y - 5, 9.2, j === 2 ? bold : font));
            line(at(i), at(i) + w, y - h);
          });
          y -= h;
        }
        y -= 20;
      }
      if (data.every.length) {
        heading('Notes that apply everywhere', 34);
        y -= 3;
        for (const n of data.every) tableRow([{ x: M, l: cell([{ t: `${n.of}:`, b: true }, ...noteRuns(n.note)], CW) }], () => add(''), { pad: 2.5, rule: false });
      }
      if (!data.sections.length) return;
      const X = [M + 4, M + 30, M + 168, M + 258, M + 304, M + 386], XW = [22, 132, 84, 42, 78, W - M - 4 - (M + 386)];
      add('');
      text('Items by space', M, y, 11.5, bold);
      y -= 15;
      data.sections.forEach((s, n) => {
        const top = (on2) => {
          spaceBar(s.name, s.said + (on2 ? ', continued' : ''));
          if (s.items.length) heads([['No.', X[0]], ['Item', X[1]], ['Contractor', X[2]], ['Done', X[3]], ['Status', X[4]], ['Notes', X[5]]]);
        }, more = () => { add(''); top(true); };
        if (y - (n ? 12 : 0) - barOf(s.name, s.said).h - 59 < BOTTOM) add('');
        else if (n) y -= 12;
        top();
        for (const r of s.notes) {
          const l = cell([{ t: `${r.of}:`, b: true }, ...noteRuns(r.note)], CW - 12), h = tall(l) + 10;
          if (y - h < BOTTOM && h < 500) more();
          if (y - h >= BOTTOM) page.drawRectangle({ x: M, y: y - h, width: CW, height: h, color: hexToRgb('#f4f4f4') });
          tableRow([{ x: M + 6, l }], more, { pad: 5 });
        }
        for (const it of s.items) {
          tableRow([
            { x: X[0], l: cell(String(it.no), XW[0]) }, { x: X[1], l: [...cell(nameRuns(it), XW[1]), ...cell([{ t: it.sub, c: mid }], XW[1], { size: 8, h: 10.6 })] },
            { x: X[2], l: cell(it.con, XW[2]) }, { x: X[3], l: cell(`${it.done} of ${it.n}`, XW[3]) }, { x: X[4], l: stateCell(it.st, XW[4]) }, { x: X[5], l: noteLines(it.notes, XW[5]) },
          ], more);
        }
      });
    };

    /* the pictures: two across; an item with one shares its line, one with more has the line to itself */
    const pictures = async () => {
      const GAP = 18, PW = (CW - GAP) / 2;
      topOf(headed('Picture Report'), data.sub);
      said2([{ t: data.said[0], b: true }], 11, 15);
      for (const t of data.said.slice(1)) said2([{ t, c: mid }], 9.8, 13.5);
      y -= 4;
      line(M, W - M, y);
      y -= 14;
      const sized = async (p) => { const img = await picture(p), w = img ? img.width : 4, h = img ? img.height : 3, k = Math.min(PW / w, (h > w ? 190 : 146) / h); return { p, img, w: w * k, h: h * k }; };
      const capOf = (p, w) => cell([p.tag && { t: `${p.tag}:`, b: true }, { t: p.text }, { t: p.day, c: mid }].filter(Boolean), w, { h: 12 });
      const drawPic = (s, x) => {
        if (s.img) page.drawImage(s.img, { x, y: y - s.h, width: s.w, height: s.h });
        else {
          page.drawRectangle({ x, y: y - s.h, width: s.w, height: s.h, color: pale, borderColor: rule, borderWidth: 0.6 });
          text(fit("This photo isn't on this device", font, 9, s.w - 8), x + 6, y - s.h / 2 + 4, 9, font, mid);
        }
      };
      const headOf = (it, w) => { const l = cell([it.no && { t: `${it.no}.` }, ...nameRuns(it)].filter(Boolean), w - 84, { size: 9.6, h: 12.6 }); return { l, draw: (x) => { l.forEach((q, i) => put(q, x, y - i * 12.6)); if (it.st) { const e = l.length === 1 ? l[0].p.reduce((m, q) => Math.max(m, q.x + wide(q.t, q.f, 9.6)), 0) : w - 80, sx = x + e + 12; mark2(it.st, sx, y - 0.5); text(STATE[it.st], sx + 10, y - 0.3, 9, it.st === 'late' ? bold : font, it.st === 'late' ? RED : ink); } } }; };
      const wordsOf = (it, w) => [...noteLines(it.notes, w), ...cell([{ t: it.facts, c: mid }], w, { size: 8.2, h: 11, g: 3 })];
      for (const [n, s] of data.sections.entries()) {
        const top = (on2) => { spaceBar(s.name, s.said + (on2 ? ', continued' : '')); y -= 11; }, more = () => { add(''); top(true); };
        // the lines of the section: two with a picture each, or one with several
        const rows = [];
        for (const it of s.items) {
          const last = rows[rows.length - 1];
          if (it.pics.length === 1 && last && last.length === 1 && last[0].pics.length === 1) last.push(it);
          else rows.push([it]);
        }
        for (const [k, row] of rows.entries()) {
          const one = row[0].pics.length === 1, ps = await Promise.all((one ? row.map((it) => it.pics[0]) : row[0].pics).map(sized)), hs = row.map((it) => headOf(it, one ? PW : CW)), hh = Math.max(...hs.map((h) => h.l.length)) * 12.6 + 3;
          const caps = ps.map((q) => capOf(q.p, PW)), first = ps.slice(0, 2), words = row.map((it) => wordsOf(it, one ? PW : CW)), need = hh + Math.max(...first.map((q) => q.h)) + 6 + Math.max(...first.map((q, i) => tall(caps[i]))) + Math.min(60, Math.max(...words.map(tall)));
          const bar = k ? 11 : (n ? 14 : 0) + barOf(s.name, s.said).h + 11;
          if (y - bar - need < BOTTOM && y < TOP - 40) { add(''); top(!!k); }
          else if (!k) { if (n) y -= 14; top(); }
          else { line(M, W - M, y); y -= 11; }
          hs.forEach((h, i) => h.draw(M + i * (PW + GAP)));
          y -= hh;
          for (let i = 0; i < ps.length; i += 2) {
            const two = ps.slice(i, i + 2), h = Math.max(...two.map((q) => q.h)), ch = Math.max(...two.map((q, j) => tall(caps[i + j])));
            if (i && y - h - 6 - ch < BOTTOM) more();
            two.forEach((q, j) => drawPic(q, M + j * (PW + GAP)));
            y -= h;
            tableRow(two.map((q, j) => ({ x: M + j * (PW + GAP), l: caps[i + j] })), more, { pad: 3, rule: false });
            if (i + 2 < ps.length) y -= 5;
          }
          if (words.some((l) => l.length)) tableRow(words.map((l, i) => ({ x: M + i * (PW + GAP), l })), more, { pad: 1, rule: false });
          y -= 6;
        }
      }
    };

    /** What was signed for a space, as it was then, and who signed. */
    const signed = (g) => {
      const run = `Sign-off: ${g.name}`, X = [M + 4, M + 306, M + 430], more = (t) => () => { add(run); y -= 2; text(T(`${run}, continued`, bold), M, y, 11.5, bold); y -= 18; if (t) list(t); };
      add(run);
      letterhead(140);
      for (const l of wrap(run, bold, 17, CW)) { text(l, (W - wide(l, bold, 17)) / 2, y, 17, bold); y -= 21; }
      const sub = [g.path !== g.name && g.path, data.project].filter(Boolean).join(' · ');
      for (const l of sub ? wrap(sub, font, 9.6, CW) : []) { text(l, (W - wide(l, font, 9.6)) / 2, y, 9.6, font, mid); y -= 13; }
      y -= 8;
      line(M, W - M, y, 1.6, ink);
      y -= 12;
      said2([{ t: g.said, b: true }], 11, 15);
      said2([{ t: g.words }], 9.8, 13.5);
      y -= 8;
      const list = (title) => {
        text(T(title, bold), M, y, 11.5, bold);
        y -= 14;
        heads([['Item', X[0]], ['Contractor', X[1]], ['Done', X[2]]]);
      };
      for (const [title, l] of [['Still open', g.open], ['Complete', g.done]]) {
        if (!l.length) continue;
        if (y - 60 < BOTTOM) more()();
        list(title);
        for (const r of l) tableRow([{ x: X[0], l: [...cell([r.w && { t: `${r.w}:` }, { t: r.t, b: true }].filter(Boolean), 292), ...cell([{ t: r.o, c: mid }], 292, { size: 8.4, h: 11 })] }, { x: X[1], l: cell(r.c, 118) }, { x: X[2], l: cell(r.n ? `${r.d} of ${r.n}` : 'Open', 90) }], more(title), { pad: 4 });
        y -= 16;
      }
      // the signatures: each in one piece, two across
      const SW = (CW - 40) / 2, SH = 62;
      for (let i = 0; i < g.by.length; i += 2) {
        if (y - SH - 62 < BOTTOM) { more()(); said2([{ t: g.said, b: true }, { t: g.words }], 9.8, 13.5); y -= 6; } // (what they sign for is on the page they sign)
        const two = g.by.slice(i, i + 2);
        y -= 8;
        two.forEach((s, j) => {
          const x = M + j * (SW + 40), k = Math.min((SW - 10) / s.ink.w, SH / s.ink.h), y1 = y - SH;
          for (const st of s.ink.s) {
            const q = [];
            for (let m = 0; m + 1 < st.length; m += 2) q.push([st[m] * k, st[m + 1] * k]);
            if (q.length < 2) { if (q[0]) page.drawCircle({ x: x + 5 + q[0][0], y: y - q[0][1], size: 1, color: ink }); continue; }
            let d = `M ${q[0][0].toFixed(2)} ${q[0][1].toFixed(2)}`;
            for (let m = 1; m < q.length - 1; m++) d += ` Q ${q[m][0].toFixed(2)} ${q[m][1].toFixed(2)} ${((q[m][0] + q[m + 1][0]) / 2).toFixed(2)} ${((q[m][1] + q[m + 1][1]) / 2).toFixed(2)}`;
            d += ` L ${q[q.length - 1][0].toFixed(2)} ${q[q.length - 1][1].toFixed(2)}`;
            page.drawSvgPath(d, { x: x + 5, y, borderColor: hexToRgb('#1a237e'), borderWidth: 1.35, borderLineCap: LineCapStyle.Round });
          }
          line(x, x + SW, y1, 0.9, ink);
          let yy = y1 - 6;
          yy = lines(wrap(s.name, bold, 10.5, SW), x, yy, 10.5, 13, bold);
          yy = lines(wrap(s.role, font, 9.6, SW), x, yy, 9.6, 12.5);
          text(T(`Signed ${s.when}`), x, yy, 9.2, font, mid);
        });
        y -= SH + 54;
      }
    };

    if (data.layout === 'week') week();
    else if (data.layout === 'complete') {
      complete();
      for (const g of data.signs) signed(g);
    } else if (data.layout === 'pics') await pictures();
    else if (data.layout === 'sign') for (const g of data.signs) signed(g);
    else if (data.layout === 'trade') for (const t of data.trades) await tradeSheet(t, data.items.filter((it) => it.trade === t), data.actions.filter((a) => a.trade === t), data.bare.filter((b) => b.trade === t));
    else if (data.layout === 'done') await log(doneItem, 'completed');
    else await log();
    for (const p of pages) {
      page = p.page;
      if (FULL) {
        text(fit(`${headed(p.run || data.title)}, ${data.date}`, font, 8.3, CW - 90), M, 31.5, 8.3, font, mid);
        right(`Page ${pages.indexOf(p) + 1} of ${pages.length}`, W - M, 31.5, 8.3, font, mid);
        continue;
      }
      const run = pages.filter((x) => x.run === p.run), a = fit([p.run || data.title, data.project].filter(Boolean).join(' · '), font, 8.3, CW * 0.36);
      line(M, W - M, 38);
      text(a, M, 31.5, 8.3, font, mid);
      const c = T(`${data.layout === 'week' ? 'From the completion list' : data.layout === 'done' ? 'Completed items' : 'Open items only'}, as of ${data.date}`), n = `Page ${run.indexOf(p) + 1} of ${run.length}`;
      text(c, (W - wide(c, font, 8.3)) / 2, 31.5, 8.3, font, mid);
      right(n, W - M, 31.5, 8.3, font, mid);
    }
    doc.setTitle(`${data.title} — ${data.project || data.file || ''}`);
    doc.setProducer('PDFSmith');
    doc.setCreator('PDFSmith');
    if (form && backRows.length) {
      // what each box is for: in a field nobody sees (it stays wherever the boxes do), and with the PDF's own facts
      const json = JSON.stringify({ v: 1, ...data.back, rows: backRows }).replace(/[^ -~]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`), f = form.createTextField('ps_list');
      f.addToPage(pages[0].page, { x: 1, y: 1, width: 2, height: 2, borderWidth: 0, font, hidden: true });
      f.setFontSize(4);
      f.setText(json);
      f.enableReadOnly();
      doc.getInfoDict().set(PDFName.of('PSList'), PDFHexString.fromText(json));
    }
    return doc.save();
  }

  /* ------------------------------------------------------------------
   * Sheet index report (Auto Sheets' record): a title, what it says, then
   * each table (the sheets, the hyperlinks, what's not linked, the history)
   * across landscape pages, the column heads again on each page.
   * ------------------------------------------------------------------ */
  async function indexReport(data) {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const W = 792, H = 612, M = 36;
    const ink = rgb(0.11, 0.14, 0.19), mid = rgb(0.42, 0.46, 0.53), rule = rgb(0.84, 0.86, 0.9), band = rgb(0.955, 0.962, 0.975), head = rgb(0.12, 0.31, 0.47);
    const T = (t, f) => sanitize(String(t == null ? '' : t), f || font);
    const fit = (t, f, size, maxW) => {
      let s = T(t, f);
      if (f.widthOfTextAtSize(s, size) <= maxW) return s;
      while (s.length > 1 && f.widthOfTextAtSize(s + '…', size) > maxW) s = s.slice(0, -1);
      return s + '…';
    };
    const pages = [];
    let page, y;
    const newPage = () => {
      page = doc.addPage([W, H]);
      pages.push(page);
      page.drawText(T(data.title, bold), { x: M, y: H - M - 14, size: 16, font: bold, color: ink });
      page.drawText(fit(data.subtitle, font, 9.5, W - 2 * M), { x: M, y: H - M - 30, size: 9.5, font, color: mid });
      page.drawLine({ start: { x: M, y: H - M - 38 }, end: { x: W - M, y: H - M - 38 }, thickness: 0.8, color: rule });
      y = H - M - 56;
    };
    newPage();
    page.drawText(T(data.summary, bold), { x: M, y, size: 11, font: bold, color: ink });
    y -= 26;
    const rowH = 15, lineH = 10.5;
    // a cell's text in lines that fit its column (two at most: the record keeps it all)
    const cellLines = (v, f, w) => {
      const words = T(v, f).split(/\s+/).filter(Boolean), out = [];
      let line = '';
      for (const word of words) {
        const t2 = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(t2, 8.5) <= w || !line) line = t2;
        else {
          out.push(line);
          line = word;
        }
      }
      if (line) out.push(line);
      if (out.length > 2) out.splice(1, out.length - 1, out.slice(1).join(' '));
      return out.length ? out.map((l) => fit(l, f, 8.5, w)) : [''];
    };
    for (const t of data.tables) {
      const heads = () => {
        page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: rowH, color: head });
        let x = M + 4;
        for (const [h, w] of t.cols) {
          page.drawText(fit(h, bold, 8.5, w - 6), { x, y, size: 8.5, font: bold, color: rgb(1, 1, 1) });
          x += w;
        }
        y -= rowH;
      };
      if (y < M + 60) newPage();
      page.drawText(T(t.title, bold), { x: M, y, size: 11.5, font: bold, color: ink });
      y -= 18;
      heads();
      t.rows.forEach((r, k) => {
        const cells = r.map((v, c) => cellLines(v, c === 1 ? bold : font, t.cols[c][1] - 6));
        const n = Math.max(1, ...cells.map((l) => l.length));
        const hh = rowH + (n - 1) * lineH;
        if (y - (n - 1) * lineH < M + 24) {
          newPage();
          page.drawText(T(`${t.title} (continued)`, bold), { x: M, y, size: 10, font: bold, color: mid });
          y -= 16;
          heads();
        }
        if (k % 2) page.drawRectangle({ x: M, y: y - 4 - (n - 1) * lineH, width: W - 2 * M, height: hh, color: band });
        let x = M + 4;
        cells.forEach((lines, c) => {
          lines.forEach((ln, li) => page.drawText(ln, { x, y: y - li * lineH, size: 8.5, font: c === 1 ? bold : font, color: ink }));
          x += t.cols[c][1];
        });
        y -= hh;
      });
      if (!t.rows.length) {
        page.drawText(T('None', font), { x: M + 4, y, size: 8.5, font, color: mid });
        y -= rowH;
      }
      y -= 16;
    }
    pages.forEach((pg, i) => {
      const t = `Page ${i + 1} of ${pages.length}`;
      pg.drawText(t, { x: W - M - font.widthOfTextAtSize(t, 8), y: M - 18, size: 8, font, color: mid });
      pg.drawText(T('PDFSmith · Auto Sheets record'), { x: M, y: M - 18, size: 8, font, color: mid });
    });
    return doc.save();
  }

  PE.pdfio = { sanitize, addText, toRead, obsTag, indexReport, punchReport, openItemsReport, flatten, unflatten, annotate, extractMarkups, layerUse, extractViewports, rotatePages, floorPages, arrange, swapSheets, putBackSheet, locked, newDocument, updateEmbeddedFiles, attachmentDescriptions, labelNumber, labelRanges, rangeLabel, setPageLabels, setOutlines };
})();
