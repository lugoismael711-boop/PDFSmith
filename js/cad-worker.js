/* PDFSmith — opens CAD drawings (.dwg, .dxf) on this device: each layout (or the model) drawn on a PDF sheet of its own, as lines
 * and text, with the CAD layers and the scale of what's on it. Runs beside the app; nothing is sent anywhere.
 * The files are read by acad-ts (vendor/acad-ts.js); what's drawn from them is worked out here. */
'use strict';
importScripts('../vendor/acad-ts.js', '../vendor/pdf-lib.min.js');
const { PDFDocument, PDFName, PDFHexString, PDFString } = PDFLib;
const A = ACAD, TAU = Math.PI * 2;
let main = null, refs = new Map(), missing = new Set(), plain = ''; // the drawing; the others it uses (by name); what couldn't be drawn

/* ---------- numbers ---------- */
const P3 = (p) => [p ? +p.x || 0 : 0, p ? +p.y || 0 : 0, p ? +p.z || 0 : 0];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return l > 1e-12 ? a.map((x) => x / l) : null; };
/** The axes a flat object is drawn on, from the way it faces (CAD's "arbitrary axis"). null: the usual ones. */
function axes(n) {
  const z = unit(P3(n)) || [0, 0, 1];
  if (Math.abs(z[0]) < 1e-9 && Math.abs(z[1]) < 1e-9 && z[2] > 0) return null;
  const x = unit(cross(Math.abs(z[0]) < 1 / 64 && Math.abs(z[1]) < 1 / 64 ? [0, 1, 0] : [0, 0, 1], z));
  return [x, cross(z, x), z];
}
// A: a 3-D move, 12 numbers (rows); M: onto the page, 8 numbers (its two rows)
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mul = (a, b) => {
  const out = [];
  for (let r = 0; r < a.length / 4; r++) for (let c = 0; c < 4; c++) out.push(a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0));
  return out;
};
const basis = (b) => (b ? [b[0][0], b[1][0], b[2][0], 0, b[0][1], b[1][1], b[2][1], 0, b[0][2], b[1][2], b[2][2], 0] : ONE);
const move = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
const turn = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
const size = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
const on = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3], M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7]];
const scaleOf = (M) => Math.sqrt(Math.abs(M[0] * M[5] - M[1] * M[4])) || Math.hypot(M[0], M[4]) || Math.hypot(M[1], M[5]) || 1e-9;
const flat = (M, n) => { const b = axes(n); return b ? mul(M, basis(b)) : M; };
const CENTS = Array.from({ length: 100 }, (_, i) => (i ? `.${i % 10 ? String(i).padStart(2, '0') : i / 10}` : ''));
/** For the page: a hundredth of a point is finer than any printer. */
const num = (n) => { const r = Math.round(n * 100); if (!(Math.abs(r) < 1e9)) return r > 0 ? '9999999' : '-9999999'; const a = r < 0 ? -r : r; return (r < 0 ? '-' : '') + Math.floor(a / 100) + CENTS[a % 100]; };
const fine = (n) => String(Math.round(n * 1000) / 1000);

/* ---------- a sheet: what's drawn on it, as PDF ---------- */
class Sheet {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.out = [];
    this.st = {};
    this.layer = null;
    this.layers = new Map(); // name -> on
    this.box = [0, 0, w, h];
    this.clips = [];
    this.fonts = new Set();
    this.n = 0;
    this.bounds = null; // (measuring only: nothing is kept)
  }
  /** The CAD layer what follows is on. */
  on(name, shown) {
    if (this.layer === name) return;
    if (this.layer != null) this.out.push('EMC');
    if (name != null) {
      if (!this.layers.has(name)) this.layers.set(name, shown);
      this.out.push(`/OC /L${[...this.layers.keys()].indexOf(name)} BDC`);
    }
    this.layer = name;
  }
  set(k, v, op) {
    if (this.st[k] === v) return;
    this.st[k] = v;
    this.out.push(op);
  }
  stroke(c) { const s = c.map(fine).join(' '); this.set('s', s, `${s} RG`); }
  fill(c) { const s = c.map(fine).join(' '); this.set('f', s, `${s} rg`); }
  width(w) { this.set('w', num(w), `${num(w)} w`); }
  dash(d) { const s = d ? `[${d.map(num).join(' ')}] 0 d` : '[] 0 d'; this.set('d', s, s); }
  ends(j) { this.set('j', j, j ? '0 J 0 j' : '1 J 1 j'); }
  /** Only inside these outlines, until `free`. evenodd for hatches. */
  clip(paths, box) {
    this.on(null);
    this.clips.push([this.box, this.st]);
    this.box = [Math.max(this.box[0], box[0]), Math.max(this.box[1], box[1]), Math.min(this.box[2], box[2]), Math.min(this.box[3], box[3])];
    this.st = {};
    this.out.push(`q ${paths} W* n`);
  }
  free() {
    this.on(null);
    [this.box, this.st] = this.clips.pop();
    this.out.push('Q');
  }
  seen(b) { return b[0] <= this.box[2] && b[2] >= this.box[0] && b[1] <= this.box[3] && b[3] >= this.box[1]; }
}
/** An outline being put together: its points on the page, and the box they're in. */
class Path {
  constructor(M) { this.M = M; this.s = []; this.b = [Infinity, Infinity, -Infinity, -Infinity]; this.p = null; }
  at(p) {
    const [x, y] = on(this.M, p);
    if (x < this.b[0]) this.b[0] = x;
    if (x > this.b[2]) this.b[2] = x;
    if (y < this.b[1]) this.b[1] = y;
    if (y > this.b[3]) this.b[3] = y;
    return `${num(x)} ${num(y)}`;
  }
  m(p) { this.s.push(`${this.at(p)} m`); this.p = p; return this; }
  l(p) { this.s.push(`${this.at(p)} l`); this.p = p; return this; }
  c(a, b, p) { this.s.push(`${this.at(a)} ${this.at(b)} ${this.at(p)} c`); this.p = p; return this; }
  z() { this.s.push('h'); return this; }
  /** Round: from a0 to a1 about c, along u (cos) and v (sin). */
  arc(c, u, v, a0, a1, join) {
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-9)), d = (a1 - a0) / n, k = (4 / 3) * Math.tan(d / 4);
    const pt = (t) => { const x = Math.cos(t), y = Math.sin(t); return [0, 1, 2].map((i) => c[i] + u[i] * x + v[i] * y); };
    const tg = (t) => { const x = -Math.sin(t), y = Math.cos(t); return [0, 1, 2].map((i) => u[i] * x + v[i] * y); };
    let p = pt(a0);
    if (join) this.l(p); else this.m(p);
    for (let i = 0; i < n; i++) {
      const t0 = a0 + d * i, t1 = t0 + d, q = pt(t1), g0 = tg(t0), g1 = tg(t1);
      this.c([0, 1, 2].map((j) => p[j] + g0[j] * k), [0, 1, 2].map((j) => q[j] - g1[j] * k), q);
      p = q;
    }
    return this;
  }
  /** From where it is to p, bulging (CAD: a quarter of the arc's angle, as a tangent). */
  bulge(p, b) {
    if (!b || Math.abs(b) < 1e-9 || !this.p) return this.l(p);
    const a = this.p, dx = p[0] - a[0], dy = p[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1e-12) return this;
    const th = 4 * Math.atan(b), r = len / 2 / Math.sin(th / 2), h = r * Math.cos(th / 2); // (signed)
    const c = [(a[0] + p[0]) / 2 - (dy / len) * h, (a[1] + p[1]) / 2 + (dx / len) * h, a[2]], R = Math.abs(r), a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
    const s = this.s.length;
    this.arc(c, [R, 0, 0], [0, R, 0], a0, a0 + th);
    this.s.splice(s, 1); // (it's there already)
    this.p = p;
    return this;
  }
  get empty() { return !this.s.length || !isFinite(this.b[0] + this.b[1] + this.b[2] + this.b[3]); }
}

/* ---------- how it looks on paper ---------- */
/** Colours as a plot has them: what's white on a dark screen is black; an office's plot styles print the plain colours black. */
function inks(style) {
  const s = String(style || '').toLowerCase(), any = !s || /^(acad|none|screening)/.test(s), grey = /gr[ae]y/.test(s);
  return (c) => {
    let [r, g, b] = c.rgb.map((x) => x / 255);
    if (c.i === 7) return [0, 0, 0];
    if (c.i >= 0 && c.i < 250 && c.i !== 8 && c.i !== 9 && !any && !grey) return [0, 0, 0];
    if (grey) r = g = b = Math.min(0.75, 0.3 * r + 0.59 * g + 0.11 * b);
    const lum = 0.3 * r + 0.59 * g + 0.11 * b;
    if (c.i >= 0 && c.i < 250 && lum > 0.42) { const k = 0.42 / lum; r *= k; g *= k; b *= k; } // yellow lines are for a black screen
    return [r, g, b];
  };
}
const colorOf = (c, up, layer) => {
  if (typeof c === 'number') { // (as a leader keeps it: what kind of colour, then the colour)
    const k = c >>> 24, n = c & 255;
    c = k === 0xc2 ? new A.Color((c >> 16) & 255, (c >> 8) & 255, n) : k === 0xc3 && n ? new A.Color(n) : k === 0xc1 ? A.Color.byBlock : null;
  }
  if (!c || c.isByLayer) return { rgb: layer.rgb, i: layer.i };
  if (c.isByBlock) return up || { rgb: [255, 255, 255], i: 7 };
  if (c.index > 256) return { rgb: layer.rgb, i: layer.i };
  return { rgb: c.getRgb() || [255, 255, 255], i: c.isTrueColor ? -1 : c.index };
};

const bareName = (f) => String(f || '').split(/[\\/]/).pop().replace(/\.(dwg|dxf)$/i, '').trim().toLowerCase();
class Drawing {
  constructor(doc, name, prefix = '') {
    this.doc = doc;
    this.name = name;
    this.prefix = prefix;
    this.layers = new Map();
    const h = doc.header || {};
    this.lts = +h.lineTypeScale || 1;
    this.psl = +h.paperSpaceLineTypeScaling === 1;
  }
  layer(l) {
    let o = this.layers.get(l);
    if (!o) {
      const c = l && l.color, name = (l && l.name) || '0';
      o = {
        name: this.prefix + name, own: name, zero: name === '0', off: !!l && l.isOn === false, hid: !!l && ((l.layerFlags & 1) !== 0 || l.plotFlag === false || /^defpoints$/i.test(name)),
        rgb: (c && c.getRgb && c.getRgb()) || [255, 255, 255], i: c ? (c.isTrueColor ? -1 : c.index) : 7, lw: l && l.lineWeight, lt: l && l.lineType,
      };
      this.layers.set(l, o);
    }
    return o;
  }
}

/* ---------- text ---------- */
const WIN = { '€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, '‡': 135, 'ˆ': 136, '‰': 137, 'Š': 138, '‹': 139, 'Œ': 140, 'Ž': 142, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '˜': 152, '™': 153, 'š': 154, '›': 155, 'œ': 156, 'ž': 158, 'Ÿ': 159 };
const LIKE = { '⌀': 'Ø', '∅': 'Ø', '≤': '<=', '≥': '>=', '≠': '=/=', '≈': '~', '∆': 'Delta', 'Δ': 'Delta', 'Ω': 'ohm', 'Ω': 'ohm', '″': '"', '′': "'", '℄': 'CL', '⅊': 'PL', '−': '-', '‐': '-', '‑': '-', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅓': '1/3', '⅔': '2/3', '∠': '<', '■': '•', '▪': '•', '●': '•', '\t': '    ' };
/** Only letters the PDF's own fonts have. */
const plainText = (t) => [...String(t)].map((c) => {
  if (LIKE[c]) return LIKE[c];
  const n = c.codePointAt(0);
  if (n < 32 || (n > 126 && n < 160)) return '';
  if (n < 256 || WIN[c]) return n === 160 ? ' ' : c;
  const d = c.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  if (d !== c && [...d].every((x) => x.codePointAt(0) < 256)) return d;
  missing.add('letters');
  return '?';
}).join('');
const pdfText = (t) => '(' + [...t].map((c) => {
  const n = WIN[c] || c.codePointAt(0);
  return c === '(' || c === ')' || c === '\\' ? `\\${c}` : n > 126 ? `\\${n.toString(8).padStart(3, '0')}` : c;
}).join('') + ')';
const codes = (t) => String(t).replace(/%%(\d{3})/g, (_, n) => String.fromCharCode(+n)).replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoOkK]/g, '').replace(/%%%/g, '%').replace(/\\U\+([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const CAP = 0.718; // of the letters' size, for the fonts used here: CAD gives the height of a capital
const FONT = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique', 'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic', 'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'];
let WIDTHS = null;
const wide = (f, t) => WIDTHS[f].widthOfTextAtSize(t, 1);
/** Which of the PDF's fonts is nearest: [font, how much narrower]. */
function fontFor(name, bold, italic) {
  const s = String(name || '').toLowerCase();
  const b = bold || /bold|bd\.ttf|(arial|times|cour)bd|black|heavy/.test(s), it = italic || /italic|oblique|(arial|times|cour)i\.ttf|bi\.ttf/.test(s);
  const base = /times|roman(?!s|d|c)|garamond|serif(?!.*sans)|georgia|cambria|romant|book antiqua/.test(s) && !/sans/.test(s) ? 4 : /cour|mono|consol|lucon/.test(s) ? 8 : 0;
  return [base + (b ? 1 : 0) + (it ? 2 : 0), /narrow|arialn|condensed|cond\b/.test(s) ? 0.82 : 1];
}
const styleFont = (st) => {
  if (!st) return ['', 1, 0];
  const f = String(st.filename || st.name || ''), t = +st.trueType || 0; // (its flags: 1 << 24 italic, 1 << 25 bold)
  return [f, +st.width || 1, +st.obliqueAngle || 0, (t & 0x2000000) !== 0, (t & 0x1000000) !== 0];
};

/** CAD's formatted text, as paragraphs of pieces with their own size, font, colour. */
function readMText(value, st0) {
  const paras = [], s = String(value || '').replace(/\r\n?|\n/g, '\\P');
  let st = { ...st0 }, stack = [], par = { runs: [], align: null, ind: 0, left: 0 }, buf = '', i = 0;
  const put = () => { if (buf) par.runs.push({ t: codes(buf), ...st }); buf = ''; };
  const next = () => { put(); paras.push(par); par = { runs: [], align: par.align, ind: par.ind, left: par.left }; };
  const arg = () => { const e = s.indexOf(';', i); const v = e < 0 ? s.slice(i) : s.slice(i, e); i = e < 0 ? s.length : e + 1; return v; };
  while (i < s.length) {
    const c = s[i++];
    if (c === '{') { put(); stack.push(st); st = { ...st }; } else if (c === '}') { put(); st = stack.pop() || st; } else if (c === '^' && i < s.length) {
      const d = s[i++];
      if (d === 'I') buf += '    '; else if (d === 'J' || d === 'M') next(); else if (d === ' ') buf += '^'; else buf += '';
    } else if (c === '\\' && i < s.length) {
      const k = s[i++];
      if (k === '\\' || k === '{' || k === '}') buf += k;
      else if (k === 'P') next();
      else if (k === 'N') next();
      else if (k === 'X') next();
      else if (k === '~') buf += ' ';
      else if (k === 'U' && s[i] === '+') { buf += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16) || 32); i += 5; } else if (k === 'M' && s[i] === '+') i += 6;
      else if (k === 'S') {
        const v = arg().replace(/\\([#^/])/g, '$1'), m = /^([\s\S]*?)([#/^])([\s\S]*)$/.exec(v);
        put();
        if (!m) par.runs.push({ ...st, t: codes(v) });
        else if (m[2] === '^') { // one over the other: a tolerance
          const a = codes(m[1]).trim(), b = codes(m[3]).trim();
          if (a && b) par.runs.push({ ...st, h: st.h * 0.7, over: a, t: b });
          else par.runs.push({ ...st, h: st.h * 0.7, t: a || b, up: a ? 0.45 : -0.15 });
        } else { // a fraction, on the line so it can be read and found: 3'-6 1/2"
          const last = par.runs[par.runs.length - 1];
          par.runs.push({ ...st, h: st.h * 0.8, t: `${last && /\d$/.test(last.t) ? ' ' : ''}${codes(m[1]).trim()}/${codes(m[3]).trim()}` });
        }
      } else if (/[HWQTACcfFp]/.test(k)) {
        put();
        const v = arg();
        if (k === 'H') { const n = parseFloat(v); if (n > 0) st = { ...st, h: /x\s*$/i.test(v) ? st.h * n : n * (st0.k || 1) }; } else if (k === 'W') { const n = parseFloat(v); if (n > 0) st = { ...st, w: n }; } else if (k === 'Q') st = { ...st, ob: ((parseFloat(v) || 0) * Math.PI) / 180 };
        else if (k === 'C') { const n = parseInt(v, 10); st = { ...st, c: n === 256 || n === 0 || !(n >= 0) ? st0.c : { rgb: A.Color.getIndexRGB(n) || [255, 255, 255], i: n } }; } else if (k === 'c') { const n = parseInt(v, 10) || 0; st = { ...st, c: { rgb: [n & 255, (n >> 8) & 255, (n >> 16) & 255], i: -1 } }; } else if (k === 'f' || k === 'F') { const [n, ...o] = v.split('|'); const [f, x] = fontFor(n, o.includes('b1'), o.includes('i1')); st = { ...st, f, x }; } else if (k === 'p') {
          for (const o of v.split(',')) {
            const a = /^x?q([lcrjd])/.exec(o), n = /^x?([il])(-?[\d.]+)/.exec(o);
            if (a) par.align = { l: 0, c: 1, r: 2 }[a[1]] || 0;
            if (n) par[n[1] === 'i' ? 'ind' : 'left'] = parseFloat(n[2]) || 0;
          }
        }
      } else if (k === 'L') { put(); st = { ...st, u: true }; } else if (k === 'l') { put(); st = { ...st, u: false }; } else if (k === 'O' || k === 'o') { put(); } else if (k === 'K' || k === 'k') { put(); st = { ...st, k9: k === 'K' }; } else buf += '';
    } else buf += c;
  }
  put();
  paras.push(par);
  return paras;
}

/* ---------- drawing what's in the file ---------- */
class Artist {
  constructor(sheet, ink, tick) {
    this.s = sheet;
    this.ink = ink;
    this.tick = tick || (() => {});
    this.deep = 0;
    this.measure = null; // a box to grow instead of drawing
    this.steps = 0;
  }
  /** Everything in a block (or on a layout). c: how it's placed and what it takes from the block it's in. */
  all(rec, c) {
    if (!rec || this.deep > 24) return;
    this.deep++;
    let list;
    try { list = rec.getSortedEntities(); } catch { list = [...rec.entities]; }
    for (const e of list) this.one(e, c);
    this.deep--;
  }
  one(e, c) {
    if (e.isInvisible) return;
    if (++this.steps % 4000 === 0) this.tick();
    const own = c.d.layer(e.layer), lay = own.zero && c.lay ? c.lay : own;
    if (own.hid || lay.hid || (c.frozen && c.frozen.has(own.name))) {
      if (!(e instanceof A.Viewport)) return;
    }
    const col = colorOf(e.color, c.col, lay);
    const lt = !e.lineType || /^bylayer$/i.test(e.lineType.name) ? lay.lt : /^byblock$/i.test(e.lineType.name) ? c.lt : e.lineType;
    const lw = e.lineWeight == null || e.lineWeight === -1 ? lay.lw : e.lineWeight === -2 ? c.lw : e.lineWeight;
    const o = { ...c, lay, col, lt, lw, lts: +e.lineTypeScale || 1 };
    try {
      this.draw(e, o);
    } catch (x) {
      missing.add('odd');
      if (self.DEBUG) console.warn(e.objectName, x);
    }
  }
  pen(c, w) {
    const s = this.s;
    s.on(c.lay.name, !c.lay.off);
    s.stroke(this.ink(c.col));
    const mm = c.lw != null && c.lw >= 0 ? c.lw : 25;
    s.width(w != null ? w : Math.max(0.12, (mm / 100) * (72 / 25.4)));
    s.ends(w != null && w > 1.5);
    s.dash(this.dashes(c));
  }
  dashes(c) {
    const l = c.lt, seg = l && l.segments;
    if (!seg || !seg.length) return null;
    const k = c.lts * c.d.lts * (c.paperK && c.d.psl ? c.paperK : scaleOf(c.M) * (c.dashK || 1)), out = [];
    let sum = 0;
    for (const x of seg) {
      const v = x.length * k, a = Math.abs(v);
      sum += a;
      const dash = v >= 0 ? 0 : 1, n = v === 0 ? 0.35 : a;
      if (!out.length && dash) out.push(0.01);
      if ((out.length - 1) % 2 === dash) out[out.length - 1] += n; else out.push(n);
    }
    if (sum < 0.9 || out.length < 2) return null; // (too fine to see: a whole line)
    if (out.length % 2) out.push(0.01);
    return out.length > 24 ? null : out;
  }
  line(p, c, w) {
    if (p.empty) return;
    if (this.measure) return grow(this.measure, p.b);
    if (!this.s.seen(p.b)) return;
    this.pen(c, w);
    this.s.out.push(p.s.join('\n'), 'S');
    this.s.n++;
  }
  area(p, c, color, rule = 'f*') {
    if (p.empty) return;
    if (this.measure) return grow(this.measure, p.b);
    if (!this.s.seen(p.b)) return;
    this.s.on(c.lay.name, !c.lay.off);
    this.s.fill(color || this.ink(c.col));
    this.s.out.push(p.s.join('\n'), rule);
    this.s.n++;
  }
  /** Points one after another, with bulges and widths. */
  poly(pts, closed, c, M, width) {
    if (pts.length < 2) return pts.length && this.line(new Path(M).m(pts[0].p).l(pts[0].p), c);
    const n = closed ? pts.length : pts.length - 1, ws = pts.slice(0, n).map((q) => [q.w0 || width || 0, q.w1 || width || 0]), first = ws[0][0];
    if (ws.every(([a, b]) => Math.abs(a - first) < 1e-9 && Math.abs(b - first) < 1e-9)) {
      const p = new Path(M).m(pts[0].p);
      for (let i = 1; i < pts.length; i++) p.bulge(pts[i].p, pts[i - 1].b);
      if (closed) { if (pts[pts.length - 1].b) p.bulge(pts[0].p, pts[pts.length - 1].b); p.z(); }
      return this.line(p, c, first > 0 ? Math.max(first * scaleOf(M), 0.12) : undefined);
    }
    // each piece its own width: an arrow, a taper
    for (let i = 0; i < n; i++) {
      const a = pts[i].p, b = pts[(i + 1) % pts.length].p, [w0, w1] = ws[i];
      if (!w0 && !w1) { this.line(new Path(M).m(a).bulge(b, pts[i].b), c); continue; }
      const u = unit([b[0] - a[0], b[1] - a[1], 0]);
      if (!u) continue;
      if (pts[i].b && Math.abs(w0 - w1) < 1e-9) { this.line(new Path(M).m(a).bulge(b, pts[i].b), c, Math.max(w0 * scaleOf(M), 0.12)); continue; }
      const q = (p, w) => [p[0] - (u[1] * w) / 2, p[1] + (u[0] * w) / 2, p[2]];
      this.area(new Path(M).m(q(a, w0)).l(q(b, w1)).l(q(b, -w1)).l(q(a, -w0)).z(), c);
    }
  }
  arrow(tip, from, len, c, M = c.M) {
    const u = unit([from[0] - tip[0], from[1] - tip[1], from[2] - tip[2]]);
    if (!u || !(len > 0)) return;
    const w = len / 6, b = [0, 1, 2].map((i) => tip[i] + u[i] * len);
    this.area(new Path(M).m(tip).l([b[0] - u[1] * w, b[1] + u[0] * w, b[2]]).l([b[0] + u[1] * w, b[1] - u[0] * w, b[2]]).z(), c);
  }

  draw(e, c) {
    const M = c.M, c3 = P3;
    if (e instanceof A.Line) return this.line(new Path(M).m(c3(e.startPoint)).l(c3(e.endPoint)), c);
    if (e instanceof A.Arc) {
      let a1 = e.endAngle;
      while (a1 <= e.startAngle) a1 += TAU;
      return this.line(new Path(flat(M, e.normal)).arc(c3(e.center), [e.radius, 0, 0], [0, e.radius, 0], e.startAngle, a1), c);
    }
    if (e instanceof A.Circle) return this.line(new Path(flat(M, e.normal)).arc(c3(e.center), [e.radius, 0, 0], [0, e.radius, 0], 0, TAU).z(), c);
    if (e instanceof A.Ellipse) {
      const u = c3(e.majorAxisEndPoint), z = unit(c3(e.normal)) || [0, 0, 1], v = cross(z, u).map((x) => x * e.radiusRatio);
      let a0 = +e.startParameter || 0, a1 = +e.endParameter || TAU;
      while (a1 <= a0) a1 += TAU;
      const p = new Path(M).arc(c3(e.center), u, v, a0, a1);
      return this.line(a1 - a0 > TAU - 1e-6 ? p.z() : p, c);
    }
    if (e instanceof A.LwPolyline) return this.poly(e.vertices.map((v) => ({ p: [v.location.x, v.location.y, e.elevation || 0], b: v.bulge, w0: v.startWidth, w1: v.endWidth })), e.isClosed, c, flat(M, e.normal), e.constantWidth);
    if (e instanceof A.PolyfaceMesh) return this.faces(e, c);
    if (e instanceof A.PolygonMesh) return this.grid(e, c);
    if (e instanceof A.Polyline) {
      const v = [...e.vertices].filter((x) => !(x.flags & 16)), three = e instanceof A.Polyline3D; // (16: the frame a curve was fitted to)
      return this.poly(v.map((x) => ({ p: three ? c3(x.location) : [x.location.x, x.location.y, e.elevation || x.location.z || 0], b: three ? 0 : x.bulge, w0: three ? 0 : x.startWidth || e.startWidth, w1: three ? 0 : x.endWidth || e.endWidth })), e.isClosed, c, three ? M : flat(M, e.normal));
    }
    if (e instanceof A.Spline) return this.spline(e, c);
    if (e instanceof A.MText) return this.mtext(e, c);
    if (e instanceof A.AttributeDefinition) return this.deep > 1 ? ((+e.flags & 3) === 2 ? this.text(e, c) : undefined) : this.text(e, c, e.tag);
    if (e instanceof A.TextEntity) return this.text(e, c);
    if (e instanceof A.Hatch) return this.hatch(e, c);
    if (e instanceof A.Solid) {
      const T = flat(M, e.normal), [a, b, d, f] = [e.firstCorner, e.secondCorner, e.fourthCorner, e.thirdCorner].map(c3);
      return this.area(new Path(T).m(a).l(b).l(d).l(f).z(), c);
    }
    if (e instanceof A.Face3D) {
      const q = [e.firstCorner, e.secondCorner, e.thirdCorner, e.fourthCorner].map(c3), f = +e.flags || 0;
      for (let i = 0; i < 4; i++) if (!(f & (1 << i)) && Math.hypot(...q[i].map((x, j) => x - q[(i + 1) % 4][j])) > 1e-9) this.line(new Path(M).m(q[i]).l(q[(i + 1) % 4]), c);
      return;
    }
    if (e instanceof A.Insert) return this.insert(e, c);
    if (e instanceof A.Dimension) {
      let b = e.block;
      if (!b || ![...b.entities].length) { e.updateBlock(); b = e.block; }
      return this.all(b, { ...c, lay: c.lay });
    }
    if (e instanceof A.Leader) {
      const v = [...e.vertices].map(c3);
      if (v.length < 2) return;
      this.poly(v.map((p) => ({ p })), false, c, M);
      if (e.arrowHeadEnabled !== false) this.arrow(v[0], v[1], this.dimSize(e, c), c);
      return;
    }
    if (e instanceof A.MultiLeader) return this.mleader(e, c);
    if (e instanceof A.MLine) return this.mline(e, c);
    if (e instanceof A.Point) return this.measure ? grow(this.measure, new Path(M).m(c3(e.location)).b) : undefined; // (a plot has a dot too small to see)
    if (e instanceof A.Viewport) return;
    if (e instanceof A.Wipeout) {
      const p = this.frame(e, c);
      return p && !this.measure ? this.area(p, c, [1, 1, 1]) : undefined;
    }
    if (e instanceof A.RasterImage || e instanceof A.PdfUnderlay) {
      missing.add('pictures');
      const p = e.insertPoint && e.uVector && this.frame(e, c, true);
      return p ? this.line(p, { ...c, lt: null }) : undefined;
    }
    if (e instanceof A.Mesh) {
      const v = e.vertices || [];
      for (const [a, b] of (e.edges || []).map((x) => (Array.isArray(x) ? x : [x.start, x.end]))) if (v[a] && v[b]) this.line(new Path(M).m(c3(v[a])).l(c3(v[b])), c);
      return;
    }
    if (e instanceof A.Ray || e instanceof A.XLine) return;
    if (e instanceof A.Tolerance) return this.write([[plainText(codes(e.text || '').replace(/\{\\F\w+;|\}|\\F\w+;/gi, '').replace(/%%v/gi, ' | '))]], c, M, c3(e.insertionPoint || e.insertPoint), this.dimSize(e, c));
    if (e.proxyGeometries && e.proxyGeometries.length) return this.proxy(e.proxyGeometries, c);
    missing.add(/SOLID|BODY|REGION|SURFACE/i.test(e.objectName) ? 'solids' : /OLE/i.test(e.objectName) ? 'pictures' : 'odd');
    if (self.DEBUG) console.warn('not drawn', e.objectName, e.constructor && e.constructor.name);
  }
  dimSize(e, c) {
    let s = null;
    try { s = e.getActiveDimensionStyle ? e.getActiveDimensionStyle() : e.style; } catch { /* its style isn't there */ }
    // (what this one has its own way: kept with it, as pairs of a number and its value)
    const own = {};
    try { for (const [, d] of e.extendedData || []) { const v = [...(d.records || [])].map((x) => x._value != null ? x._value : x.value), i = v.indexOf('DSTYLE'); if (i >= 0) for (let j = i + 2; j < v.length - 1 && v[j] !== '}'; j += 2) own[v[j]] = +v[j + 1]; } } catch { /* as its style */ }
    const h = c.d.doc.header || {}, z = own[41] != null ? own[41] : s ? +s.arrowSize : +h.dimensionArrowSize, k = own[40] != null ? own[40] : s ? +s.scaleFactor : +h.dimensionScaleFactor;
    return (z >= 0 ? z : 0.18) * (k || 1);
  }
  frame(e, c, whole) {
    const o = P3(e.insertPoint), u = P3(e.uVector), v = P3(e.vVector), W = e.size.x || 1, H = e.size.y || 1;
    let pts = [...(e.clipBoundaryVertices || [])].map((p) => [p.x, p.y]);
    if (whole || pts.length < 2) pts = [[-0.5, -0.5], [W - 0.5, H - 0.5]];
    if (pts.length === 2) pts = [[pts[0][0], pts[0][1]], [pts[1][0], pts[0][1]], [pts[1][0], pts[1][1]], [pts[0][0], pts[1][1]]];
    const p = new Path(c.M), at = ([x, y]) => [0, 1, 2].map((i) => o[i] + u[i] * (x + 0.5) + v[i] * (H - (y + 0.5)));
    pts.forEach((q, i) => (i ? p.l(at(q)) : p.m(at(q))));
    return p.z();
  }
  spline(e, c) {
    let pts = null;
    const n = Math.min(600, Math.max(16, ((e.controlPoints || []).length || (e.fitPoints || []).length) * 8));
    if ((e.controlPoints || []).length > 1) { const r = e.tryPolygonalVertexes(n); if (r && r.success) pts = r.points; }
    if (!pts && (e.fitPoints || []).length > 1) {
      const f = e.fitPoints.map(P3); // through its points, smoothly
      const p = new Path(c.M).m(f[0]);
      for (let i = 0; i < f.length - 1; i++) {
        const a = f[i - 1] || f[i], b = f[i], d = f[i + 1], g = f[i + 2] || d;
        p.c(b.map((x, j) => x + (d[j] - a[j]) / 6), d.map((x, j) => x - (g[j] - b[j]) / 6), d);
      }
      return this.line(p, c);
    }
    if (!pts || pts.length < 2) return;
    const p = new Path(c.M).m(P3(pts[0]));
    for (let i = 1; i < pts.length; i++) p.l(P3(pts[i]));
    this.line(e.isClosed ? p.z() : p, c);
  }
  faces(e, c) {
    const v = [], f = [];
    for (const x of e.vertices) (x.location && !(x.index1 || x.index2) ? v : f).push(x);
    const list = [...(e.faces || f)];
    for (const x of list) {
      const id = [x.index1, x.index2, x.index3, x.index4].filter((k) => k);
      id.forEach((k, i) => {
        const a = v[Math.abs(k) - 1], b = v[Math.abs(id[(i + 1) % id.length]) - 1];
        if (k > 0 && a && b) this.line(new Path(c.M).m(P3(a.location)).l(P3(b.location)), c);
      });
    }
  }
  grid(e, c) {
    const v = [...e.vertices].map((x) => P3(x.location)), m = e.mVertexCount || e.mCount, n = e.nVertexCount || e.nCount;
    if (!m || !n || v.length < m * n) return;
    for (let i = 0; i < m; i++) this.poly(v.slice(i * n, i * n + n).map((p) => ({ p })), !!(e.flags & 32), c, c.M);
    for (let j = 0; j < n; j++) this.poly(Array.from({ length: m }, (_, i) => ({ p: v[i * n + j] })), !!(e.flags & 1), c, c.M);
  }
  mline(e, c) {
    const v = [...e.vertices], els = e.style ? [...e.style.elements] : [];
    if (v.length < 2) return;
    const n = Math.max(...v.map((x) => (x.segments || []).length), 0), closed = !!(e.flags & 2);
    for (let j = 0; j < n; j++) {
      const p = v.map((x) => { const k = x.segments[j] && x.segments[j].parameters[0]; return { p: P3(x.position).map((q, i) => q + P3(x.miter)[i] * (k || 0)) }; });
      const l = els[j];
      this.poly(p, closed, l && l.color && !l.color.isByLayer && !l.color.isByBlock ? { ...c, col: colorOf(l.color, c.col, c.lay) } : c, c.M);
    }
  }
  insert(e, c) {
    let b = e.block, d = c.d;
    if (!b) return;
    const blk = b.blockEntity || {}, fl = +b.blockFlags || +blk.flags || 0, path = blk.xRefPath;
    const at = [P3(e.insertPoint), [e.xScale || 1, e.yScale || 1, e.zScale || 1]], base = P3(blk.basePoint);
    let M = mul(flat(c.M, e.normal), mul(move(...at[0]), turn(+e.rotation || 0)));
    const put = mul(size(...at[1]), move(-base[0], -base[1], -base[2]));
    if (path || fl & 12) { // another drawing, shown in this one
      const r = refs.get(bareName(path)) || refs.get(bareName(b.name));
      if (r) { d = r; b = r.doc.modelSpace; } else if (![...b.entities].length) {
        if (!(fl & 8) || !this.inRef) missing.add(`ref:${String(path || b.name).split(/[\\/]/).pop()}`);
        return;
      }
    }
    const sub = { ...c, d, lay: d === c.d ? c.lay : null, dashK: c.dashK };
    let box = null;
    try { box = this.clipOf(e); } catch { /* shown whole */ }
    const rows = Math.max(1, Math.min(500, e.rowCount || 1)), cols = Math.max(1, Math.min(500, e.columnCount || 1));
    const was = this.inRef;
    if (d !== c.d) this.inRef = true;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const T = mul(mul(M, move(j * (e.columnSpacing || 0), i * (e.rowSpacing || 0), 0)), put);
      let cut = false;
      if (box && !this.measure) {
        const p = new Path(T);
        box.forEach((q, k) => (k ? p.l(q) : p.m(q)));
        if (this.s.seen(p.b)) { this.s.clip(p.z().s.join('\n'), p.b); cut = true; } else continue;
      }
      this.all(b, { ...sub, M: T });
      if (cut) this.s.free();
    }
    this.inRef = was;
    for (const a of e.attributes || []) {
      if (a.isInvisible || (+a.flags & 1)) continue;
      this.one(a, c);
    }
  }
  /** What a block is cut to (XCLIP), in the block's own points. */
  clipOf(e) {
    const x = e.xDictionary, dict = x && [...x].find((o) => o && o.name === 'ACAD_FILTER'), s = dict && [...dict].find((o) => o && o.boundaryPoints);
    if (!s || s.boundaryPoints.length < 2) return null;
    let p = [...s.boundaryPoints].map((q) => [q.x, q.y, 0]);
    if (p.length === 2) p = [p[0], [p[1][0], p[0][1], 0], p[1], [p[0][0], p[1][1], 0]];
    const m = s.inverseInsertTransform, k = (r, q) => (m[`m${r}${q}`] != null ? m[`m${r}${q}`] : 0);
    const rows = [0, 1, 2].map((r) => [k(r, 0), k(r, 1), k(r, 2), k(r, 3)]);
    return p.map((q) => rows.map((r) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2] + r[3]));
  }
  mleader(e, c) {
    const x = e.contextData;
    if (!x) return;
    const lc = { ...c, col: colorOf(e.lineColor, c.col, c.lay) }, len = +x.arrowheadSize || +e.arrowheadSize * (+e.scaleFactor || 1) || 0.18;
    for (const r of x.leaderRoots || []) {
      let end = P3(r.connectionPoint);
      if (!end[0] && !end[1] && x.textLocation) end = P3(x.textLocation);
      const dir = P3(r.direction), k = e.enableDogleg === false ? 0 : +r.landingDistance || 0;
      for (const l of r.lines || []) {
        const v = [...l.points].map(P3);
        if (!v.length) continue;
        const all = [...v, end];
        if (e.pathType !== 0) this.poly(all.map((p) => ({ p })), false, lc, c.M);
        const h = l.arrowhead || e.arrowhead;
        if (!h || /_?closed ?filled|^$/i.test(h.name || '')) this.arrow(all[0], all[1], len, lc);
        else if (!/none/i.test(h.name)) {
          const u = Math.atan2(all[0][1] - all[1][1], all[0][0] - all[1][0]);
          this.all(h, { ...lc, M: mul(c.M, mul(move(...all[0]), mul(turn(u), size(len, len, len)))) });
        }
      }
      if (k && (r.lines || []).length) this.line(new Path(c.M).m(end).l(end.map((q, i) => q + dir[i] * k)), lc);
    }
    if (x.hasTextContents && x.textLabel) {
      const t = { value: x.textLabel, h: +x.textHeight || +e.textHeight || 0.18, style: x.textStyle || e.textStyle, attach: [1, 2, 3][(+x.textAttachmentPoint || 1) - 1] || 1, width: +x.boundaryWidth || 0, spacing: +x.lineSpacingFactor || 1 };
      const dir = P3(x.direction), a = Math.hypot(...dir) > 1e-9 ? Math.atan2(dir[1], dir[0]) : +x.textRotation || 0;
      this.para(t, { ...c, col: colorOf(x.textColor, c.col, c.lay) }, mul(c.M, mul(move(...P3(x.textLocation)), turn(a))), { frame: !!e.textFrame, mask: x.backgroundFillEnabled ? 1.5 : 0 });
    }
    if (x.hasContentsBlock && (x.blockContent || e.blockContentId)) {
      const b = x.blockContent || e.blockContentId, s = P3(x.blockContentScale), at = P3(x.blockContentLocation);
      const M = mul(flat(c.M, x.blockContentNormal), mul(mul(move(...at), turn(+x.blockContentRotation || 0)), size(s[0] || 1, s[1] || 1, s[2] || 1)));
      const cc = { ...c, M, col: colorOf(x.blockContentColor || e.blockContentColor, c.col, c.lay) };
      this.all(b, cc);
      for (const a of e.blockAttributes || []) if (a.attributeDefinition && a.text) this.text(a.attributeDefinition, { ...cc, col: colorOf(a.attributeDefinition.color, cc.col, c.d.layer(a.attributeDefinition.layer)) }, a.text);
    }
  }

  /* ---- hatches ---- */
  outline(e, T, z) {
    const p = new Path(T);
    for (const path of e.paths) {
      let start = null;
      const go = (a) => {
        if (!start) { start = a; p.m(a); } else if (Math.hypot(a[0] - p.p[0], a[1] - p.p[1]) > 1e-9) p.l(a);
      };
      for (const g of path.edges) {
        if (g instanceof A.HatchBoundaryPathPolyline) {
          const v = [...g.vertices];
          if (v.length < 2) continue;
          p.m([v[0].x, v[0].y, z]);
          for (let i = 1; i < v.length; i++) p.bulge([v[i].x, v[i].y, z], v[i - 1].z);
          if (v[v.length - 1].z) p.bulge([v[0].x, v[0].y, z], v[v.length - 1].z);
          p.z();
        } else if (g instanceof A.HatchBoundaryPathLine) { go([g.start.x, g.start.y, z]); p.l([g.end.x, g.end.y, z]); } else if (g instanceof A.HatchBoundaryPathArc || g instanceof A.HatchBoundaryPathEllipse) {
          const el = g instanceof A.HatchBoundaryPathEllipse, u = el ? [g.majorAxisEndPoint.x, g.majorAxisEndPoint.y, 0] : [g.radius, 0, 0], k = el ? g.minorToMajorRatio : 1;
          let a0 = g.startAngle, a1 = g.endAngle;
          while (a1 <= a0 + 1e-9) a1 += TAU;
          const cw = g.counterClockWise === false, v = [-u[1] * k, u[0] * k, 0].map((q) => (cw ? -q : q)), cc = [g.center.x, g.center.y, z];
          go([0, 1, 2].map((i) => cc[i] + u[i] * Math.cos(a0) + v[i] * Math.sin(a0)));
          p.arc(cc, u, v, a0, a1, true);
        } else {
          let v = [];
          try { v = g.polygonalVertexes ? g.polygonalVertexes(64) : g.toEntity().polygonalVertexes(64); } catch { v = [...(g.controlPoints || [])]; }
          v.forEach((q, i) => (i ? p.l([q.x, q.y, z]) : go([q.x, q.y, z])));
        }
      }
      if (start) p.z();
    }
    return p;
  }
  hatch(e, c) {
    const T = flat(c.M, e.normal), z = +e.elevation || 0, p = this.outline(e, T, z), s = this.s;
    if (p.empty) return;
    if (this.measure) return grow(this.measure, p.b);
    if (!s.seen(p.b)) return;
    const g = e.gradientColor;
    if (g && g.enabled && (g.colors || []).length) {
      const cs = g.colors.map((x) => this.ink({ rgb: x.color.getRgb(), i: -1 }));
      return this.area(p, c, [0, 1, 2].map((i) => cs.reduce((a, x) => a + x[i], 0) / cs.length));
    }
    const fams = e.pattern && !e.isSolid ? e.pattern.lines : [];
    if (e.isSolid || /^solid$/i.test((e.pattern && e.pattern.name) || '')) return this.area(p, c);
    if (!fams.length) return;
    const k = scaleOf(T), out = [];
    // the corners of what's seen, in the hatch's own points
    const det = T[0] * T[5] - T[1] * T[4];
    if (Math.abs(det) < 1e-12) return;
    const b = [Math.max(p.b[0], s.box[0]), Math.max(p.b[1], s.box[1]), Math.min(p.b[2], s.box[2]), Math.min(p.b[3], s.box[3])];
    const back = (x, y) => { const X = x - T[3] - T[2] * z, Y = y - T[7] - T[6] * z; return [(X * T[5] - Y * T[1]) / det, (Y * T[0] - X * T[4]) / det]; };
    const cs = [back(b[0], b[1]), back(b[2], b[1]), back(b[2], b[3]), back(b[0], b[3])];
    let total = 0;
    const lines = e.isDouble ? [...fams, ...fams.map((f) => ({ angle: f.angle + Math.PI / 2, basePoint: f.basePoint, offset: { x: -f.offset.y, y: f.offset.x }, dashLengths: f.dashLengths }))] : fams;
    for (const f of lines) {
      const dx = Math.cos(f.angle), dy = Math.sin(f.angle), off = f.offset.x * -dy + f.offset.y * dx, sh = f.offset.x * dx + f.offset.y * dy;
      if (Math.abs(off) < 1e-9) continue;
      const bx = f.basePoint.x, by = f.basePoint.y;
      const across = cs.map(([x, y]) => ((x - bx) * -dy + (y - by) * dx) / off), along = cs.map(([x, y]) => (x - bx) * dx + (y - by) * dy);
      const i0 = Math.ceil(Math.min(...across)), i1 = Math.floor(Math.max(...across)), t0 = Math.min(...along), t1 = Math.max(...along);
      const step = Math.max(1, Math.ceil(0.7 / (Math.abs(off) * k)), Math.ceil((i1 - i0) / 3000)), dash = f.dashLengths, L = dash.reduce((a, x) => a + Math.abs(x), 0);
      const d = dash.length && L * k > 0.6 ? this.dashes({ lt: { segments: dash.map((length) => ({ length })) }, lts: 1, d: { lts: 1 }, M: T }) : null;
      const list = [];
      for (let i = i0; i <= i1; i += step) {
        const ox = bx + f.offset.x * i, oy = by + f.offset.y * i, s0 = sh * i; // where this line starts
        const a = L ? Math.floor((t0 - s0) / L) * L : t0 - s0, z1 = t1 - s0;
        const q0 = on(T, [ox + dx * a, oy + dy * a, z]), q1 = on(T, [ox + dx * z1, oy + dy * z1, z]);
        list.push(`${num(q0[0])} ${num(q0[1])} m ${num(q1[0])} ${num(q1[1])} l`);
      }
      total += list.length;
      if (list.length) out.push([d, list]);
      if (total > 12000) break;
    }
    if (!out.length) return;
    s.clip(p.s.join('\n'), p.b);
    this.pen({ ...c, lt: null });
    for (const [d, list] of out) { s.dash(d); s.out.push(list.join('\n'), 'S'); }
    s.n++;
    s.free();
  }

  /* ---- words ---- */
  /** Lines of text at a point: T is where, x along the line; every piece [text, x, y, height, font, narrower, slant, colour]. */
  letters(list, c, T) {
    const s = this.s;
    for (const [t, x, y, h, f, w, ob, col] of list) {
      if (!t || !t.trim() || !(h > 0)) continue;
      const len = wide(f, t) * (h / CAP) * w, sl = Math.tan(ob || 0), k = h / CAP, q = [[x, y - h * 0.3, 0], [x + len, y - h * 0.3, 0], [x + len, y + h * 1.1, 0], [x, y + h * 1.1, 0]].map((p) => on(T, p));
      const b = [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))];
      if (!isFinite(b[0] + b[1] + b[2] + b[3])) continue;
      if (this.measure) { grow(this.measure, b); continue; }
      if (!s.seen(b)) continue;
      const up = Math.hypot(T[1], T[5]) * k; // its size on the sheet
      if (up < 0.05) continue;
      const m = [(T[0] * w * k) / up, (T[4] * w * k) / up, ((T[1] + T[0] * sl) * k) / up, ((T[5] + T[4] * sl) * k) / up], [px, py] = on(T, [x, y, 0]);
      s.on(c.lay.name, !c.lay.off);
      s.fill(this.ink(col || c.col));
      s.fonts.add(f);
      s.out.push(`BT /F${f} ${num(up)} Tf ${m.map((v) => String(Math.round(v * 1e5) / 1e5)).join(' ')} ${num(px)} ${num(py)} Tm ${pdfText(t)} Tj ET`);
      s.n++;
    }
  }
  text(e, c, say) {
    const value = plainText(codes(say != null ? say : e.value));
    if (!value.trim() || !(e.height > 0)) return;
    const [file, , , sb, si] = styleFont(e.style), [f, x] = fontFor(file, sb, si), h = e.height, ha = +e.horizontalAlignment || 0, va = +e.verticalAlignment || 0;
    const T0 = flat(c.M, e.normal), ins = P3(e.insertPoint), al = P3(e.alignmentPoint), set = (ha || va) && (al[0] || al[1]);
    let w = (+e.widthFactor || 1) * x, rot = +e.rotation || 0, at = set ? al : ins, len = wide(f, value) * (h / CAP) * w, dx = 0, dy = 0, H = h;
    if ((ha === 3 || ha === 5) && set) { // between two points
      const d = Math.hypot(al[0] - ins[0], al[1] - ins[1]);
      at = ins;
      if (d > 1e-9 && len > 0) { rot = Math.atan2(al[1] - ins[1], al[0] - ins[0]); if (ha === 5) w *= d / len; else H = (h * d) / len; }
    } else if (set) {
      dx = ha === 1 || ha === 4 ? -len / 2 : ha === 2 ? -len : 0;
      dy = ha === 4 || va === 2 ? -h / 2 : va === 3 ? -h : va === 1 ? h * 0.25 : 0;
    }
    const mi = +e.mirror || 0;
    const T = mul(T0, mul(mul(move(...at), turn(rot)), size(mi & 2 ? -1 : 1, mi & 4 ? -1 : 1, 1)));
    this.letters([[value, dx, dy, H, f, w, +e.obliqueAngle || 0]], c, T);
  }
  write(rows, c, M, at, h) { this.letters(rows.map(([t], i) => [t, 0, -h * 1.6 * i, h, 0, 1, 0]), c, mul(M, move(...at))); }
  mtext(e, c) {
    const dir = P3(e.alignmentPoint), n = P3(e.normal), z = unit(n) || [0, 0, 1], x = unit(dir) || (axes(n) || [[1, 0, 0]])[0], y = cross(z, x);
    const T = mul(c.M, [x[0], y[0], z[0], e.insertPoint.x, x[1], y[1], z[1], e.insertPoint.y, x[2], y[2], z[2], e.insertPoint.z || 0]);
    const fl = +e.backgroundFillFlags || 0, cd = e.hasColumns ? e.columnData : null;
    this.para({ value: e.value, h: e.height, style: e.style, attach: +e.attachmentPoint || 1, width: +e.rectangleWidth || 0, spacing: +e.lineSpacing || 1, exact: +e.lineSpacingStyle === 2, cols: cd && cd.width > 0 ? cd : null }, c, T, {
      frame: !!(fl & 16), mask: fl & 3 ? +e.backgroundScale || 1.5 : 0, maskCol: (fl & 3) === 1 && e.backgroundColor ? colorOf(e.backgroundColor, null, c.lay) : null,
    });
  }
  /** Formatted text in its box: wrapped, lined up. T: its corner, x along the lines. */
  para(t, c, T, { frame, mask, maskCol } = {}) {
    if (!(t.h > 0)) return;
    const [file, sw, so, sb, si] = styleFont(t.style), [f, x] = fontFor(file, sb, si), W = t.cols ? t.cols.width : t.width, al0 = (t.attach - 1) % 3;
    const paras = readMText(t.value, { h: t.h, f, x, w: sw || 1, ob: so || 0, c: null, u: false }), lines = [];
    const len = (r, s = r.t) => wide(r.f, plainText(s)) * (r.h / CAP) * r.w * r.x;
    for (const p of paras) {
      let row = [], used = Math.max(0, p.left + p.ind) * t.h * 0, any = false; // (indents are in the text's own units: small)
      const end = () => { lines.push({ row, w: used, h: Math.max(0, ...row.map((r) => r.h)) || t.h, al: p.align == null ? al0 : p.align }); row = []; used = 0; any = false; };
      for (const r of p.runs) {
        if (r.over) { const w = Math.max(len(r), len(r, r.over)); if (W > 0 && any && used + w > W * 1.02) end(); row.push({ ...r, at: used }); used += w; any = true; continue; }
        for (const word of r.t.match(/\s*\S+|\s+$/g) || []) {
          const w = len(r, word), bare = word.replace(/^\s+/, '');
          if (W > 0 && any && used + w > W * 1.02 && bare) { // the next line
            end();
            row.push({ ...r, t: bare, at: 0 });
            used = len(r, bare);
          } else {
            const last = row[row.length - 1];
            if (last && last.of === r) last.t += word; else row.push({ ...r, t: word, at: used, of: r });
            used += w;
          }
          any = true;
        }
      }
      end();
    }
    while (lines.length > 1 && !lines[lines.length - 1].row.length) lines.pop();
    const gap = (l) => (t.exact ? t.h : l.h) * (5 / 3) * t.spacing;
    // down the box (or the columns), then where it hangs from
    const heights = t.cols && t.cols.heights && t.cols.heights.length ? t.cols.heights : null;
    let y = 0, col = 0, low = 0, wide1 = 0;
    lines.forEach((l, i) => {
      y = i ? y - gap(l) : -l.h;
      if (heights && heights[col] > 0 && -y > heights[col] * 1.02 && col < heights.length - 1 && i) { col++; y = -l.h; }
      l.y = y;
      l.x = col * (W + (t.cols ? t.cols.gutter || 0 : 0));
      if (!i || l.y < low) low = Math.min(low, l.y);
      wide1 = Math.max(wide1, l.x + l.w);
    });
    const box = heights ? wide1 : W > 0 && W >= wide1 * 0.98 ? W : wide1, tall = -low, va = Math.floor((t.attach - 1) / 3);
    const ox = al0 === 1 ? -box / 2 : al0 === 2 ? -box : 0, oy = va === 1 ? tall / 2 : va === 2 ? tall : 0, list = [];
    const inkOf = (r) => (r.c ? r.c : null);
    if ((mask || frame) && lines.some((l) => l.row.length)) {
      const pad = Math.max(0, (mask || 1.5) - 1) * t.h, bx = ox;
      const q = new Path(T).m([bx - pad, oy + pad, 0]).l([bx + box + pad, oy + pad, 0]).l([bx + box + pad, oy - tall - pad, 0]).l([bx - pad, oy - tall - pad, 0]).z();
      if (mask && !this.measure) this.area(q, c, maskCol ? this.ink({ ...maskCol, i: -1 }) : [1, 1, 1]);
      if (frame) this.line(q, { ...c, lt: null });
    }
    for (const l of lines) {
      const room = heights ? W : box, x0 = ox + l.x + (l.al === 1 ? (room - l.w) / 2 : l.al === 2 ? room - l.w : 0);
      for (const r of l.row) {
        const y0 = oy + l.y;
        if (r.over) { list.push([plainText(r.over), x0 + r.at, y0 + r.h * 0.9, r.h, r.f, r.w * r.x, r.ob, inkOf(r)], [plainText(r.t), x0 + r.at, y0 - r.h * 0.35, r.h, r.f, r.w * r.x, r.ob, inkOf(r)]); continue; }
        list.push([plainText(r.t), x0 + r.at, y0 + (r.up || 0) * t.h, r.h, r.f, r.w * r.x, r.ob, inkOf(r)]);
        if (r.u && r.t.trim()) this.line(new Path(T).m([x0 + r.at, y0 - r.h * 0.2, 0]).l([x0 + r.at + len(r), y0 - r.h * 0.2, 0]), { ...c, lt: null, col: inkOf(r) || c.col });
      }
    }
    this.letters(list, c, T);
  }

  /** Objects from other programs (walls, doors): the picture of themselves they carry. */
  proxy(list, c) {
    const Ms = [c.M];
    let cc = { ...c };
    for (const g of list) {
      const M = Ms[Ms.length - 1], pts = g.points && g.points.map(P3);
      switch (+g.graphicsType) {
        case 2: this.line(new Path(flat(mul(M, move(...P3(g.center))), g.normal)).arc([0, 0, 0], [g.radius, 0, 0], [0, g.radius, 0], 0, TAU).z(), cc); break;
        case 4: { const u = (unit(P3(g.startVectorDirection)) || [1, 0, 0]).map((x) => x * g.radius), v = cross(unit(P3(g.normal)) || [0, 0, 1], u); this.line(new Path(M).arc(P3(g.center), u, v, 0, g.sweepAngle), cc); break; }
        case 3: case 5: { const a = through(P3(g.point1), P3(g.point2), P3(g.point3)); if (a) this.line(new Path(M).arc(a.c, [a.r, 0, 0], [0, a.r, 0], +g.graphicsType === 3 ? 0 : a.a0, +g.graphicsType === 3 ? TAU : a.a1), cc); break; }
        case 6: case 32: if (pts && pts.length > 1) this.poly(pts.map((p) => ({ p })), false, cc, M); break;
        case 7: if (pts && pts.length > 1) { const p = new Path(M); pts.forEach((q, i) => (i ? p.l(q) : p.m(q))); if (cc.fill) this.area(p.z(), cc); else this.line(p.z(), cc); } break;
        case 33: if (g.polyline || g.entity) this.one(g.polyline || g.entity, { ...cc, M }); break;
        case 8: { const v = g.vertices.map(P3), m = g.rowCount, n = g.columnCount; for (let i = 0; i < m; i++) this.poly(v.slice(i * n, i * n + n).map((p) => ({ p })), false, cc, M); for (let j = 0; j < n; j++) this.poly(Array.from({ length: m }, (_, i) => ({ p: v[i * n + j] })).filter((x) => x.p), false, cc, M); break; }
        case 9: { const v = g.vertices.map(P3); for (const f of g.faces || []) { const q = f.map((i) => v[Math.abs(i)]).filter(Boolean); if (q.length > 1) this.poly(q.map((p) => ({ p })), true, cc, M); } break; }
        case 10: case 11: case 36: case 38: {
          const at = P3(g.startPoint || g.position || g.insertPoint || g.point), h = +g.height || 0, d = unit(P3(g.textDirection || g.direction)) || [1, 0, 0], t = plainText(codes(g.text || g.value || ''));
          if (t && h) this.letters([[t, 0, 0, h, 0, +g.widthFactor || 1, +g.obliqueAngle || 0]], cc, mul(M, mul(move(...at), turn(Math.atan2(d[1], d[0])))));
          break;
        }
        case 14: { const n = +g.value; cc = { ...cc, col: n === 256 ? { rgb: c.lay.rgb, i: c.lay.i } : n === 0 ? c.col : { rgb: A.Color.getIndexRGB(n) || [255, 255, 255], i: n } }; break; }
        case 22: { const n = +g.value; if (n >>> 24 === 0xc2) cc = { ...cc, col: { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255], i: -1 } }; break; }
        case 20: cc = { ...cc, fill: +g.value === 1 }; break;
        case 23: cc = { ...cc, lw: +g.value }; break;
        case 29: case 30: { const m = g.matrix, k = (r, q) => +m[`m${r}${q}`] || 0; Ms.push(mul(M, [0, 1, 2].flatMap((r) => [k(r, 0), k(r, 1), k(r, 2), k(r, 3)]))); break; }
        case 31: if (Ms.length > 1) Ms.pop(); break;
        default:
      }
    }
  }
}
function through(a, b, c) {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const q = (p) => p[0] * p[0] + p[1] * p[1], o = [(q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / d, (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / d, a[2]];
  const an = (p) => Math.atan2(p[1] - o[1], p[0] - o[0]), a0 = an(a), up = (x) => ((x - a0) % TAU + TAU) % TAU, m = up(an(b)), e = up(an(c));
  return { c: o, r: Math.hypot(a[0] - o[0], a[1] - o[1]), a0, a1: m <= e ? a0 + e : a0 + e - TAU };
}
function grow(m, b) {
  if (!isFinite(b[0] + b[1] + b[2] + b[3])) return;
  m.push(b);
}
/** The box around it all; something lost far away doesn't count. */
function around(list) {
  if (!list.length) return null;
  const box = (l) => l.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const all = box(list);
  if (list.length < 40) return all;
  const at = (i, q) => { const v = list.map((b) => (b[i] + b[i + 2]) / 2).sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(v.length * q))]; };
  const lo = [at(0, 0.02), at(1, 0.02)], hi = [at(0, 0.98), at(1, 0.98)], w = Math.max(hi[0] - lo[0], hi[1] - lo[1]) || 1;
  const near = list.filter((b) => b[0] > lo[0] - w * 1.5 && b[2] < hi[0] + w * 1.5 && b[1] > lo[1] - w * 1.5 && b[3] < hi[1] + w * 1.5), cut = near.length ? box(near) : all;
  return (cut[2] - cut[0]) * 4 < all[2] - all[0] || (cut[3] - cut[1]) * 4 < all[3] - all[1] ? cut : all;
}

/* ---------- the sheets in it ---------- */
const FEET = { 1: 1 / 12, 2: 1, 3: 5280, 4: 1 / 304.8, 5: 1 / 30.48, 6: 1 / 0.3048, 7: 1000 / 0.3048, 8: 1 / 12e6, 9: 1 / 12000, 10: 3, 14: 1 / 3.048, 21: 1 };
/** What one unit of the drawing is, in feet; and if it's metric. */
function unitOf(doc) {
  const h = doc.header || {}, u = +h.insUnits || 0, lin = +h.linearUnitFormat || 2, metric = +h.measurementUnits === 1;
  if (FEET[u] && !(u === 4 && (lin === 3 || lin === 4))) return { ft: FEET[u], metric: [4, 5, 6, 7, 14].includes(u) };
  return lin === 3 || lin === 4 || !metric ? { ft: 1 / 12, metric: false } : { ft: FEET[4], metric: true };
}
const fmt = (n) => String(Math.round(n * 1000) / 1000);
/** The scale of what's drawn, k points for each unit of the drawing: PDFSmith's own name for it, if it's one it knows. */
function scaleName(k, u, known) {
  const ft = u.ft / k, m = ft * 0.3048; // for a point
  if (u.metric) {
    const r = m / (0.0254 / 72), n = Math.round(r), whole = Math.abs(r - n) / r < 0.002 ? n : r;
    const p = known.find((x) => x.unit === 'm' && Math.abs(x.unitsPerPt - m) / m < 0.002);
    return p || { name: `1:${fmt(whole)} (m)`, unitsPerPt: whole === n ? (n * 0.0254) / 72 : m, unit: 'm' };
  }
  const p = known.find((x) => x.unit === 'ft' && Math.abs(x.unitsPerPt - ft) / ft < 0.002);
  if (p) return p;
  if (Math.abs(ft * 72 * 12 - 1) < 0.002) return { name: '1:1 (actual size, ft)', unitsPerPt: 1 / 864, unit: 'ft' };
  const per = 1 / (ft * 72);
  return { name: per >= 1 ? `${fmt(per)}" = 1'-0"` : `1" = ${fmt(1 / per)}'`, unitsPerPt: ft, unit: 'ft' };
}
const views = (l) => { const b = l.associatedBlock; return b ? [...b.entities].filter((e) => e instanceof A.Viewport && !e.representsPaper && e.id !== 1 && e.width > 0 && e.height > 0 && !(+e.status & 131072)) : []; };
function sheetsOf(doc) {
  const out = [], model = doc.modelSpace, has = (b) => !!b && [...b.entities].some((e) => !(e instanceof A.Viewport));
  let any = false;
  for (const l of [...(doc.layouts || [])].sort((a, b) => (a.tabOrder || 0) - (b.tabOrder || 0))) {
    if (!l.isPaperSpace || !l.associatedBlock || l.associatedBlock === model) continue;
    const v = views(l);
    if (!v.length && !has(l.associatedBlock)) continue; // an empty one
    const used = v.length > 0 && has(l.associatedBlock); // (with a frame or words round the view: a sheet that's been set up)
    if (used) any = true;
    out.push({ key: `l:${l.name}`, name: l.name, views: v.length, on: used || !v.length });
  }
  if (has(model)) out.push({ key: 'model', name: 'Model', model: true, on: !any });
  if (!has(model) && !out.some((x) => x.on)) out.forEach((x) => { x.on = true; });
  return out;
}

function drawLayout(d, l, known, tick) {
  const mm = +l.paperUnits !== 0, pt = mm ? 72 / 25.4 : 72, side = +l.paperRotation === 1 || +l.paperRotation === 3, mg = l.unprintableMargin || {};
  const k = pt * (l.printScale > 0 && l.printScale < 1000 ? l.printScale : 1); // points for a unit of the layout
  let W = ((side ? l.paperHeight : l.paperWidth) || 0) * (72 / 25.4), H = ((side ? l.paperWidth : l.paperHeight) || 0) * (72 / 25.4);
  const M0 = (x, y) => [k, 0, 0, x, 0, k, 0, y], art0 = new Artist(new Sheet(1, 1), (c) => c.rgb, tick), vs = views(l);
  art0.measure = [];
  const ctx = (M) => ({ d, M, lay: null, col: null, lt: null, lw: null, lts: 1 });
  art0.all(l.associatedBlock, ctx(M0(0, 0)));
  for (const v of vs) art0.measure.push([(v.center.x - v.width / 2) * k, (v.center.y - v.height / 2) * k, (v.center.x + v.width / 2) * k, (v.center.y + v.height / 2) * k]);
  const b = around(art0.measure) || [0, 0, W || 792, H || 612], at = (o, w) => (+o || 0) * (72 / 25.4) + (+w || 0) * (72 / 25.4);
  // where the paper lies: its corner is outside (0, 0) by the printer's margins
  let ox = at(mg.left, l.plotOriginX), oy = at(mg.bottom, l.plotOriginY);
  const bw = b[2] - b[0], bh = b[3] - b[1], fits = W > 72 && H > 72 && b[0] >= -ox - W * 0.02 && b[1] >= -oy - H * 0.02 && b[2] <= W - ox + W * 0.02 && b[3] <= H - oy + H * 0.02;
  if (!fits) {
    if (W > 72 && H > 72 && bw <= W * 1.02 && bh <= H * 1.02) { ox = (W - bw) / 2 - b[0]; oy = (H - bh) / 2 - b[1]; } // on that paper, in the middle
    else { W = Math.max(72, bw + 18); H = Math.max(72, bh + 18); ox = 9 - b[0]; oy = 9 - b[1]; } // its own size
  }
  // (drawn full size on the layout: at a usual scale, on a sheet that can be handled)
  const big = Math.max(W, H) / 4400, shrink = big <= 1 ? 1 : 1 / ([2, 5, 10, 12, 16, 20, 24, 25, 48, 50, 96, 100, 192, 200, 250, 500, 1000, 2000].find((x) => x >= big) || big);
  W *= shrink; H *= shrink;
  const K = k * shrink, s = new Sheet(W, H), art = new Artist(s, inks(l.styleSheet), tick), M = [K, 0, 0, ox * shrink, 0, K, 0, oy * shrink], u = unitOf(d.doc), vps = [];
  for (const v of vs) {
    const z = unit(P3(v.viewDirection)) || [0, 0, 1], top = Math.abs(z[0]) < 1e-6 && Math.abs(z[1]) < 1e-6 && z[2] > 0, ax = axes(v.viewDirection) || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    if (!(v.viewHeight > 0)) continue;
    const f = v.height / v.viewHeight, t = P3(v.viewTarget), look = [...ax[0], 0, ...ax[1], 0, ...ax[2], 0]; // from the model to how it's looked at
    const V = mul(M, mul(move(v.center.x, v.center.y, 0), mul(size(f, f, f), mul(move(-v.viewCenter.x, -v.viewCenter.y, 0), mul(turn(+v.twistAngle || 0), mul(look, move(-t[0], -t[1], -t[2])))))));
    const p = new Path(M), e = v.boundary;
    let cut = false;
    if (e) {
      const a = new Artist(s, (c) => c.rgb), got = [];
      a.line = (q) => got.push(q);
      try { a.draw(e, { ...ctx(M), lay: d.layer(e.layer), col: { rgb: [0, 0, 0], i: 7 } }); } catch { /* the whole box, then */ }
      if (got.length === 1) { p.s = got[0].s; p.b = got[0].b; cut = true; }
    }
    if (!cut) p.m([v.center.x - v.width / 2, v.center.y - v.height / 2, 0]).l([v.center.x + v.width / 2, v.center.y - v.height / 2, 0]).l([v.center.x + v.width / 2, v.center.y + v.height / 2, 0]).l([v.center.x - v.width / 2, v.center.y + v.height / 2, 0]).z();
    if (!s.seen(p.b)) continue;
    s.clip(p.s.join('\n'), p.b);
    const n = s.n;
    art.all(d.doc.modelSpace, { ...ctx(V), frozen: new Set((v.frozenLayers || []).filter(Boolean).map((x) => d.prefix + x.name)), paperK: K });
    s.free();
    const o = d.layer(v.layer);
    if (!o.hid && !o.off) art.line(p, { ...ctx(M), lay: o, col: colorOf(v.color, null, o), lt: null, lw: o.lw });
    if (top && s.n > n) vps.push({ box: p.b, scale: scaleName(f * K, u, known), area: (p.b[2] - p.b[0]) * (p.b[3] - p.b[1]) });
  }
  art.all(l.associatedBlock, ctx(M));
  return { s, name: l.name, vps };
}

const PAPER = [[792, 612], [1224, 792], [1728, 1296], [2592, 1728], [3024, 2160], [3456, 2592]], METRIC = [[842, 595], [1191, 842], [1684, 1191], [2384, 1684], [3370, 2384]];
/** The model by itself: at the largest usual scale it fits a sheet at. */
function drawModel(d, known, tick) {
  const doc = d.doc, u = unitOf(doc), art0 = new Artist(new Sheet(1, 1), (c) => c.rgb, tick), ctx = (M) => ({ d, M, lay: null, col: null, lt: null, lw: null, lts: 1 });
  art0.measure = [];
  art0.all(doc.modelSpace, ctx([1, 0, 0, 0, 0, 1, 0, 0]));
  const b = around(art0.measure) || [0, 0, 1, 1], w = Math.max(b[2] - b[0], 1e-6), h = Math.max(b[3] - b[1], 1e-6);
  const mPt = 0.0254 / 72 / 0.3048, ft = u.metric ? [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 200, 250, 500, 1000, 1250, 2000, 2500, 5000, 1e4, 2e4, 5e4].map((r) => r * mPt)
    : [1 / 12, 1 / 6, 1 / 3, 2 / 3, 1, 4 / 3, 2, 8 / 3, 4, 16 / 3, 8, 32 / 3, 16, 20, 30, 32, 40, 50, 60, 100, 200, 300, 400, 500, 1000, 2000, 5000].map((x) => x / 72);
  const sizes = u.metric ? METRIC : PAPER, room = (x, y, P) => x <= P[0] - 72 && y <= P[1] - 72;
  let paper = null, k = 0;
  const big = sizes[sizes.length - (u.metric ? 1 : 3)]; // 36 × 24, or A0
  for (const f of ft) {
    const s = u.ft / f, tall = h > w, P = sizes.find((x) => room(w * s, h * s, tall ? [x[1], x[0]] : x));
    if (P && P[0] <= big[0]) { paper = tall ? [P[1], P[0]] : P; k = s; break; }
  }
  if (!paper) { k = Math.min((big[0] - 72) / Math.max(w, h), 14000 / Math.max(w, h)); paper = [Math.max(200, w * k + 72), Math.max(200, h * k + 72)]; }
  const lay = [...(doc.layouts || [])], own = lay.find((l) => !l.isPaperSpace), pen = (own && own.styleSheet) || (lay.find((l) => l.isPaperSpace && l.styleSheet) || {}).styleSheet;
  const s = new Sheet(...paper), art = new Artist(s, inks(pen), tick);
  art.all(doc.modelSpace, { ...ctx([k, 0, 0, (paper[0] - w * k) / 2 - b[0] * k, 0, k, 0, (paper[1] - h * k) / 2 - b[1] * k]), dashK: 1 });
  return { s, name: 'Model', vps: [{ whole: true, scale: scaleName(k, u, known) }] };
}

/* ---------- the PDF ---------- */
const AREA = { ft: 'sf', in: 'sq in', m: 'm²', cm: 'cm²', mm: 'mm²' };
function measure(ctx, sc) {
  const f = (u, c) => ctx.obj({ Type: 'NumberFormat', U: PDFHexString.fromText(u), C: c, D: 100, F: 'D', RT: PDFString.of(''), RD: PDFString.of('.') });
  return ctx.obj({ Type: 'Measure', Subtype: 'RL', R: PDFHexString.fromText(sc.name), X: [f(sc.unit, sc.unitsPerPt)], D: [f(sc.unit, 1)], A: [f(AREA[sc.unit], 1)] });
}
/** Compressed by the browser itself where it can: a dense sheet in a moment. */
async function packed(ctx, text) {
  if (typeof CompressionStream === 'undefined') return ctx.flateStream(text);
  const b = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return PDFLib.PDFRawStream.of(ctx.obj({ Filter: 'FlateDecode', Length: b.length }), b);
}
async function toPdf(sheets, title) {
  const pdf = await PDFDocument.create({ updateMetadata: false }), ctx = pdf.context, // (no dates: the same drawing makes the same PDF, so its markups are found again)
    N = (k) => PDFName.of(k), fonts = {}, ocg = new Map(), off = new Set(), T = (t) => PDFHexString.fromText(t);
  pdf.setTitle(title);
  pdf.setProducer('PDFSmith');
  pdf.setCreator('PDFSmith');
  for (const { s, vps } of sheets) {
    const page = pdf.addPage([s.w, s.h]), props = {}, F = {};
    s.on(null);
    [...s.layers].forEach(([name, shown], i) => {
      if (!ocg.has(name)) ocg.set(name, ctx.register(ctx.obj({ Type: 'OCG', Name: T(name) })));
      if (!shown) off.add(name);
      props[`L${i}`] = ocg.get(name);
    });
    for (const f of s.fonts) {
      if (!fonts[f]) fonts[f] = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: FONT[f], Encoding: 'WinAnsiEncoding' }));
      F[`F${f}`] = fonts[f];
    }
    page.node.set(N('Resources'), ctx.obj({ Font: F, Properties: props }));
    page.node.set(N('Contents'), ctx.register(await packed(ctx, `1 J 1 j\n${s.out.join('\n')}\n`)));
    s.out = null;
    const one = vps.length && vps.every((v) => Math.abs(v.scale.unitsPerPt - vps[0].scale.unitsPerPt) / vps[0].scale.unitsPerPt < 1e-3), main1 = one ? vps[0] : [...vps].sort((a, b) => b.area - a.area)[0];
    const list = [];
    if (main1) list.push({ BBox: [0, 0, s.w, s.h], scale: main1.scale, name: 'Sheet' });
    if (!one) for (const v of [...vps].sort((a, b) => b.area - a.area)) if (Math.abs(v.scale.unitsPerPt / main1.scale.unitsPerPt - 1) > 1e-3) list.push({ BBox: v.box.map((x) => Math.round(x * 100) / 100), scale: v.scale, name: 'Detail' });
    if (list.length) page.node.set(N('VP'), ctx.obj(list.map((v) => ({ Type: 'Viewport', BBox: v.BBox, Name: T(v.name), Measure: measure(ctx, v.scale) }))));
  }
  if (ocg.size) {
    const by = (a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }), all = [...ocg].sort(by);
    pdf.catalog.set(N('OCProperties'), ctx.obj({ OCGs: all.map(([, r]) => r), D: { Name: T('Layers'), Order: all.map(([, r]) => r), OFF: all.filter(([n]) => off.has(n)).map(([, r]) => r) } }));
  }
  pdf.catalog.set(N('PageLabels'), ctx.obj({ Nums: sheets.flatMap((x, i) => [i, ctx.obj({ P: T(x.name) })]) }));
  return pdf.save({ useObjectStreams: true });
}

/* ---------- asked by js/cad.js ---------- */
const kindOf = (b) => { const s = String.fromCharCode(...b.slice(0, 24)); return /^AC10\d\d|^AC1\.|^AC2\.|^MC0/.test(s) ? 'dwg' : /^AutoCAD Binary DXF/.test(s) ? 'dxf' : ''; };
function readCad(bytes, name) {
  const dwg = kindOf(bytes) === 'dwg' || (!kindOf(bytes) && /\.dwg$/i.test(name)), v = dwg ? String.fromCharCode(...bytes.slice(0, 6)) : '';
  if (dwg && !/^AC1\d\d\d/.test(v)) throw new Error('it isn’t a CAD drawing');
  if (dwg && v < 'AC1012') throw new Error('it was saved by a very old CAD program. Save it there as AutoCAD 2000 or newer, or as .dxf, and open that');
  return dwg ? A.DwgReader.readFromStream(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), () => {}) : A.DxfReader.readFromStream(bytes, () => {});
}
/** The drawings it shows that aren't in it. */
function needs() {
  const out = new Set(), look = (doc) => { for (const b of doc.blockRecords || []) { const e = b.blockEntity, p = e && e.xRefPath; if (p && ![...b.entities].length && !refs.has(bareName(p)) && !refs.has(bareName(b.name))) out.add(String(p).split(/[\\/]/).pop()); } };
  if (main) look(main.doc);
  for (const r of new Set(refs.values())) look(r.doc);
  return [...out];
}
const DO = {
  open({ bytes, name }) {
    main = new Drawing(readCad(new Uint8Array(bytes), name), name);
    return { sheets: sheetsOf(main.doc), refs: needs() };
  },
  refs({ files }) {
    for (const f of files) {
      const n = bareName(f.name);
      refs.set(n, new Drawing(readCad(new Uint8Array(f.bytes), f.name), f.name, `${f.name.replace(/\.\w+$/, '')}|`));
    }
    return { refs: needs() };
  },
  async make({ keys, known }) {
    if (!WIDTHS) { const p = await PDFDocument.create(); WIDTHS = []; for (const f of FONT) WIDTHS.push(await p.embedFont(f)); }
    missing = new Set();
    const out = [];
    for (const [i, k] of keys.entries()) {
      const say = () => postMessage({ got: i, of: keys.length });
      say();
      const l = k === 'model' ? null : [...main.doc.layouts].find((x) => `l:${x.name}` === k);
      out.push(l ? drawLayout(main, l, known, say) : drawModel(main, known, say));
    }
    if (keys.length === 1 && keys[0] === 'model') out[0].name = main.name.replace(/\.\w+$/, ''); // (one drawing in the file: the sheet is called what the file is)
    const pdf = await toPdf(out, main.name.replace(/\.\w+$/, ''));
    return { pdf, drew: out.map((x) => x.s.n), missing: [...missing], move: [pdf.buffer] };
  },
};
onmessage = async ({ data: m }) => {
  try {
    const r = await DO[m.do](m), t = (r && r.move) || [];
    if (r) delete r.move;
    postMessage({ id: m.id, r }, t);
  } catch (e) {
    postMessage({ id: m.id, err: String((e && e.message) || e) });
  }
};
