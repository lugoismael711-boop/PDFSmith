/* PDFSmith — reads the text on a scanned sheet, on this device. A drawing isn't a page of a book: its words lie among walls,
 * hatching and dimension lines, so the picture is cleaned first (long lines out, only marks the size of letters kept) and
 * then read by Tesseract (see scan/NOTICE.txt). Runs beside the app; nothing is sent anywhere. */
'use strict';
let files = [], base = '', db = null, engine = null, getting = null;

/* ---------- its files, kept on the device ---------- */
const open = () => db || (db = new Promise((res, rej) => {
  const r = indexedDB.open('pdfsmith-scan', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('parts');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
const ask = async (mode, fn) => {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction('parts', mode), q = fn(t.objectStore('parts'));
    t.oncomplete = () => res(q && q.result);
    t.onerror = t.onabort = () => rej(t.error || new Error('storage'));
  });
};
const key = (f) => `${f[1]}@${f[3].slice(0, 12)}`;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
/** A file: this device's copy, else fetched (and kept, when there's room). */
async function file(name, got) {
  const f = files.find((x) => x[0] === name);
  let buf = await ask('readonly', (s) => s.get(key(f))).catch(() => null);
  if (!buf) {
    const r = await fetch(base + f[1], { signal: getting.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(`${f[1]}: ${r.status}`);
    const all = new Uint8Array(f[2]), rd = r.body.getReader();
    let n = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      if (n + value.length > all.length) throw new Error(`${f[1]}: not what was expected`);
      all.set(value, n);
      n += value.length;
      got(n);
    }
    if (n !== f[2] || hex(await crypto.subtle.digest('SHA-256', all)) !== f[3]) throw new Error(`${f[1]}: not what was expected`);
    buf = all.buffer;
    await ask('readwrite', (s) => s.put(buf, key(f))).catch(() => {});
  }
  return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
const start = () => engine || (engine = (async () => {
  getting = new AbortController();
  const all = files.reduce((t, f) => t + f[2], 0), at = {}, got = (n) => (k) => { at[n] = k; postMessage({ got: Object.values(at).reduce((t, x) => t + x, 0) / all }); };
  const [wasm, eng] = await Promise.all([file('core', got('core')), file('eng', got('eng'))]);
  if (!self.TesseractCore) importScripts('../vendor/tesseract-core.js');
  const M = await self.TesseractCore({ wasmBinary: wasm, print() {}, printErr() {}, TesseractProgress() {} });
  M.FS.writeFile('eng.traineddata', eng);
  const api = new M.TessBaseAPI();
  if (api.Init('.', 'eng', 1) !== 0) throw new Error('the reader did not start');
  api.SetVariable('tessedit_pageseg_mode', '11'); // words wherever they are
  return { M, api };
})().catch((e) => { engine = null; throw e; }));

/* ---------- the picture cleaned ---------- */
/** Gray, on white: paper that's gray, yellowed or blue comes out white, its lines and letters dark. */
function gray(px, w, h) {
  const n = w * h, g = new Uint8Array(n), hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
  for (let i = 0; i < n; i += 7) hist[g[i]]++;
  let half = 0, mid = 0;
  for (const need = n / 14; mid < 255 && (half += hist[mid]) < need; mid++);
  if (mid < 110) for (let i = 0; i < n; i++) g[i] = 255 - g[i]; // white on dark (a blueprint)
  // the paper's own shade, in squares
  const B = 64, bw = Math.ceil(w / B), bh = Math.ceil(h / B), paper = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    hist.fill(0);
    let k = 0;
    for (let yy = y * B, ye = Math.min(h, yy + B); yy < ye; yy += 3) for (let i = yy * w + x * B, e = yy * w + Math.min(w, x * B + B); i < e; i += 3) { hist[g[i]]++; k++; }
    let v = 255;
    for (let t = 0; v > 0 && (t += hist[v]) < k * 0.3; v--);
    paper[y * bw + x] = v;
  }
  const most = (x, y) => { let v = 0; for (let a = Math.max(0, y - 1); a <= Math.min(bh - 1, y + 1); a++) for (let b = Math.max(0, x - 1); b <= Math.min(bw - 1, x + 1); b++) v = Math.max(v, paper[a * bw + b]); return v; };
  const lut = new Uint8Array(256);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const p = Math.max(70, most(x, y));
    if (p >= 250) continue;
    for (let v = 0; v < 256; v++) lut[v] = Math.min(255, Math.round((v * 255) / p));
    for (let yy = y * B, ye = Math.min(h, yy + B); yy < ye; yy++) for (let i = yy * w + x * B, e = yy * w + Math.min(w, x * B + B); i < e; i++) g[i] = lut[g[i]];
  }
  return g;
}
const DARK = 158;
/** Where there's ink, without the long lines (walls, borders, table lines, dimension lines). */
function ink(g, w, h, long) {
  const b = new Uint8Array(w * h), cut = new Uint8Array(w * h), up = new Uint16Array(w);
  for (let i = 0; i < b.length; i++) b[i] = g[i] < DARK ? 1 : 0;
  for (let y = 0; y <= h; y++) {
    let run = 0;
    for (let x = 0; x <= w; x++) {
      const on = y < h && x < w && b[y * w + x];
      if (on) run++;
      else {
        if (run >= long) cut.fill(1, y * w + x - run, y * w + x);
        run = 0;
      }
      if (x === w) continue;
      if (on) up[x]++;
      else {
        if (up[x] >= long) for (let k = y - up[x]; k < y; k++) cut[k * w + x] = 1;
        up[x] = 0;
      }
    }
  }
  // (and the gray along their edges)
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) {
    if (!b[i]) continue;
    if (cut[i] || (x && cut[i - 1]) || (x < w - 1 && cut[i + 1]) || (y && cut[i - w]) || (y < h - 1 && cut[i + w])) b[i] = 0;
  }
  return b;
}
/** Every mark on its own: { box: x0, y0, x1, y1 (inclusive) of each, and its stretches of ink }. */
function marks(b, w, h) {
  let runs = new Int32Array(1 << 16), n = 0; // y, x0, x1, parent
  const root = (i) => { while (runs[i * 4 + 3] !== i) i = runs[i * 4 + 3] = runs[runs[i * 4 + 3] * 4 + 3]; return i; };
  let from = 0, to = 0;
  for (let y = 0; y < h; y++) {
    const first = n;
    let k = from;
    for (let x = 0, r = y * w; x < w; x++) {
      if (!b[r + x]) continue;
      const x0 = x;
      while (x < w && b[r + x]) x++;
      if ((n + 1) * 4 > runs.length) { const more = new Int32Array(runs.length * 2); more.set(runs); runs = more; }
      runs[n * 4] = y; runs[n * 4 + 1] = x0; runs[n * 4 + 2] = x - 1; runs[n * 4 + 3] = n;
      while (k < to && runs[k * 4 + 2] < x0 - 1) k++;
      for (let j = k; j < to && runs[j * 4 + 1] <= x; j++) { const a = root(j), c = root(n); if (a !== c) runs[Math.max(a, c) * 4 + 3] = Math.min(a, c); }
      n++;
    }
    from = first;
    to = n;
  }
  const at = new Int32Array(n).fill(-1), box = [], of = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const r = root(i), y = runs[i * 4], x0 = runs[i * 4 + 1], x1 = runs[i * 4 + 2];
    if (at[r] < 0) { at[r] = box.length; box.push([x0, y, x1, y]); }
    const c = box[(of[i] = at[r])];
    if (x0 < c[0]) c[0] = x0;
    if (x1 > c[2]) c[2] = x1;
    c[3] = y;
  }
  return { box, of, runs, n };
}
/** The gray picture with only these marks on it (and a hair around them), the rest white. */
function only(g, w, h, m, keep) {
  const near = new Uint8Array(w * h), out = new Uint8Array(w * h).fill(255);
  for (let i = 0; i < m.n; i++) {
    if (!keep[m.of[i]]) continue;
    const y = m.runs[i * 4], a = Math.max(0, m.runs[i * 4 + 1] - 2), z = Math.min(w, m.runs[i * 4 + 2] + 3);
    for (let yy = Math.max(0, y - 2); yy <= Math.min(h - 1, y + 2); yy++) near.fill(1, yy * w + a, yy * w + z);
  }
  for (let i = 0; i < out.length; i++) if (near[i]) out[i] = g[i];
  return out;
}

/* ---------- read ---------- */
function recognize({ M, api }, g, w, h, dpi) {
  const head = new TextEncoder().encode(`P5\n${w} ${h}\n255\n`), pgm = new Uint8Array(head.length + g.length);
  pgm.set(head);
  pgm.set(g, head.length);
  M.FS.writeFile('/input', pgm);
  if (api.SetImageFile(1, 0) === 1) throw new Error('the picture was not read');
  api.SetVariable('user_defined_dpi', String(dpi));
  api.Recognize(null);
  const out = [];
  for (const b of JSON.parse(api.GetJSONText()).blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    out.push({ base: l.baseline, words: (l.words || []).map((x) => ({ t: x.text, c: x.confidence, b: [x.bbox.x0, x.bbox.y0, x.bbox.x1, x.bbox.y1] })) });
  }
  return out;
}
/** How it's written on drawings: straight quotes for feet and inches, 1 1/2" and not 11/2". */
function tidy(t) {
  t = t.replace(/[“”„″]|''/g, '"').replace(/[‘’`´′]/g, "'").replace(/[—–]/g, '-').replace(/^([A-Z]{1,3})[-=]{1,2}(\d)/, '$1-$2').replace(/^[|_~\s]+|[|_~\s]+$/g, '').replace(/^(?:172|[vV]2|i\/2|l\/2)"$/, '1/2"').replace(/^(?:174|[vV]4)"$/, '1/4"').replace(/^374"$/, '3/4"').replace(/(\d'-\d{1,2})([13])7([248])"$/, '$1 $2/$3"').replace(/^(\d{1,3})'?-(\d{1,2})([1357])\/([248]|16)"$/, '$1\'-$2 $3/$4"').replace(/^=1-0"?$/, '=1\'-0"');
  return t.replace(/^(\d)(\d{1,2})\/(2|4|8|16)"$/, (all, a, b, c) => (+b < +c && +(a + b) > +c ? `${a} ${b}/${c}"` : all));
}
/** A dimension whose feet mark was too small to see: 11-7 1/2" is 11'-7 1/2". */
function feet(ws) {
  ws.forEach((w, i) => {
    const next = ws[i + 1];
    if (/^\d{1,3}-\d{1,2}"$/.test(w.t) || (/^\d{1,3}-\d{1,2}$/.test(w.t) && next && /^\d{1,2}\/\d{1,2}"$/.test(next.t))) w.t = w.t.replace(/^(\d\d)\d-/, '$1-').replace('-', "'-"); // (122-10: the mark was read as a number)
    if (/^\d{1,3}'-\d{0,2}[gqOoIl]"?$/.test(w.t)) w.t = w.t.replace(/[gqOoIl]("?)$/, (a, q) => ({ g: 9, q: 9, O: 0, o: 0, I: 1, l: 1 })[a[0]] + q);
  });
  return ws;
}
const real = (t) => (t.match(/[A-Za-z0-9]/g) || []).length;
const TAG = /^([A-Z]{1,3}-?\d{1,3}[A-Z]?|\d*\s?\d\/\d{1,2}"|\d+'(-\d+( \d\/\d+)?"?)?|\d+"|\d+\/[A-Z]{1,2}-?\d+(\.\d+)?)$/;
/** What a small word on its own is, on a drawing: a size, a tag, a number, an abbreviation. */
const SMALL = /^(\d{1,2}( \d\/\d{1,2})?"|\d\/\d{1,2}"|\d+'(-\d+( \d\/\d+)?")?|[A-Z]{1,3}-?\d{1,3}[A-Z]?|\d{2,4}[A-Z]?|[A-Z]{2,5}\.?)$/;
/** Worth keeping: what the reader is sure of, more so the shorter it is. */
function good(w) {
  const n = real(w.t);
  if (!n || (n < w.t.replace(/[\s"'.,\-/()#:]/g, '').length * 0.6)) return false;
  // (a tag, a size or a dimension reads like one: L5, P-3, 1/2", 12'-6")
  if (n > 1 && TAG.test(w.t)) return w.c >= 25;
  if (/^\d["']$/.test(w.t)) return w.c >= 40;
  return w.c >= (n === 1 ? 72 : n === 2 ? 55 : n < 5 ? 42 : 30);
}
/** Lines as read, in the picture's own dots: [{ t, c, x, y (where it starts, on its line), w, h (its letters' size), up }]. */
function words(lines, H, up, any) {
  const out = [];
  for (const l of lines) {
    const ok = feet(l.words.map((w) => ({ ...w, t: tidy(w.t) }))).filter((w) => (any ? real(w.t) : good(w)));
    if (!ok.length) continue;
    // how tall its capitals are: the middle one of its words with letters or numbers
    const tall = ok.map((w) => w.b[3] - w.b[1]).sort((a, b) => a - b), cap = tall[tall.length >> 1], bs = l.base, at = (x) => (bs && bs.x1 > bs.x0 ? bs.y0 + ((x - bs.x0) * (bs.y1 - bs.y0)) / (bs.x1 - bs.x0) : NaN);
    // one line, one size: level along it (a crooked scan's long lines a little lower or higher bit by bit), as if it had been typed
    let part = [];
    const level = () => { const y = part.reduce((t, w) => t + w.y, 0) / part.length; part.forEach((w) => (w.y = y)); part = []; };
    for (const w of ok) {
      const foot = /[gjpqyQ,;()[\]/]/.test(w.t) ? NaN : w.b[3], line = at((w.b[0] + w.b[2]) / 2);
      const y = Math.abs(line - w.b[3]) < cap * 0.4 ? line : Number.isNaN(foot) ? w.b[3] - cap * 0.15 : foot;
      if (part.length && Math.abs(y - part[0].y) > cap * 0.25) level();
      w.y = y;
      part.push(w);
    }
    level();
    for (const w of ok) {
      out.push(up ? { t: w.t, c: w.c, x: w.y, y: H - 1 - w.b[0], w: w.b[2] - w.b[0], h: cap / 0.72, up: 1, b: [w.b[1], H - 1 - w.b[2], w.b[3], H - 1 - w.b[0]] }
        : { t: w.t, c: w.c, x: w.b[0], y: w.y, w: w.b[2] - w.b[0], h: cap / 0.72, up: 0, b: w.b });
    }
  }
  return out;
}
/** The picture larger: what wasn't read surely the first time is looked at again this way. */
function larger(g, w, h, k) {
  const W = Math.round(w * k), H = Math.round(h * k), out = new Uint8Array(W * H).fill(255), xs = new Int32Array(W), fx = new Int32Array(W);
  for (let x = 0; x < W; x++) { const s = Math.max(0, Math.min(w - 1.001, (x + 0.5) / k - 0.5)); xs[x] = s; fx[x] = (s - (s | 0)) * 256; }
  const row = (y) => { for (let i = y * w, e = i + w; i < e; i++) if (g[i] < 255) return true; return false; };
  for (let y = 0, y0 = -1, some = false; y < H; y++) {
    const s = Math.max(0, Math.min(h - 1.001, (y + 0.5) / k - 0.5)), a = s | 0, fy = ((s - a) * 256) | 0;
    if (a !== y0) { y0 = a; some = row(a) || row(a + 1); }
    if (!some) continue;
    for (let x = 0, i = a * w, o = y * W; x < W; x++, o++) {
      const p = i + xs[x], u = g[p] * (256 - fx[x]) + g[p + 1] * fx[x], v = g[p + w] * (256 - fx[x]) + g[p + w + 1] * fx[x];
      out[o] = (u * (256 - fy) + v * fy) >> 16;
    }
  }
  return { g: out, w: W, h: H };
}
const shrink = (lines, k) => lines.map((l) => ({ base: l.base && { x0: l.base.x0 / k, y0: l.base.y0 / k, x1: l.base.x1 / k, y1: l.base.y1 / k }, words: l.words.map((x) => ({ ...x, b: x.b.map((v) => v / k) })) }));
/** Large letters, a line of them at a time: few and far between, they're lost on a whole sheet. So are small words on their
 *  own (few: how many at most): 2" in a table, P-3 in a circle. */
function rows(E, g, w, h, boxes, lo, dpi, few) {
  const groups = [];
  for (const c of boxes.sort((a, b) => a[0] - b[0])) {
    const tall = c[3] - c[1], fits = groups.filter((r) => { const H = Math.max(r[3] - r[1], tall), over = Math.min(c[3], r[3]) - Math.max(c[1], r[1]); return over > Math.min(tall, r[3] - r[1]) * 0.6 && c[0] - r[2] < H * (few ? 0.7 : 1.1) && (tall < lo || tall < (r[3] - r[1]) * 1.7); });
    const r = fits[0];
    if (!r) { groups.push([...c, 1]); continue; }
    r[0] = Math.min(r[0], c[0]); r[1] = Math.min(r[1], c[1]); r[2] = Math.max(r[2], c[2]); r[3] = Math.max(r[3], c[3]); r[4]++;
  }
  const out = [];
  E.api.SetVariable('tessedit_pageseg_mode', '7'); // one line
  try {
    for (const r of groups.filter((x) => x[4] > 1 && x[3] - x[1] >= lo && (few ? x[4] < 12 : x[2] - x[0] > x[3] - x[1])).sort((a, b) => b[4] - a[4]).slice(0, few || 60)) {
      const e = Math.round((r[3] - r[1]) * 0.4) + 4, W = r[2] - r[0] + 1 + 2 * e, H = r[3] - r[1] + 1 + 2 * e, o = new Uint8Array(W * H).fill(255);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = r[0] - e + x, Y = r[1] - e + y; if (X >= 0 && Y >= 0 && X < w && Y < h) o[y * W + x] = g[Y * w + X]; }
      // sure, or the same twice at different sizes
      const got = [];
      let sure = null;
      for (const k of few ? [3, 2] : [1, 0.8, 1.5]) {
        const l = k === 1 ? { g: o, w: W, h: H } : larger(o, W, H, k), ws = words(shrink(recognize(E, l.g, l.w, l.h, Math.max(70, Math.round(dpi * k))), k), H, 0, true).filter((x) => real(x.t) > 1 || (few && /["'/]/.test(x.t))), says = ws.map((x) => x.t).join(' ');
        if (!says) continue;
        if (few && !SMALL.test(says)) continue;
        if (few && /^\d[1357]?[248]"$/.test(says) && k === 3) { got.push(says); continue; } // (12": or is it 1/2"?)
        if (ws.every((x) => x.c >= 60) || got.includes(says)) { sure = ws; break; }
        got.push(says);
      }
      for (const x of sure || []) {
        if (x.c < 50 && !TAG.test(x.t) && !SMALL.test(x.t)) continue;
        out.push({ ...x, x: x.x + r[0] - e, y: x.y + r[1] - e, b: [x.b[0] + r[0] - e, x.b[1] + r[1] - e, x.b[2] + r[0] - e, x.b[3] + r[1] - e] });
      }
    }
  } finally {
    E.api.SetVariable('tessedit_pageseg_mode', '11');
  }
  return out;
}
/** A piece of a sheet. big: the whole sheet, small, for its large letters (titles, the sheet's number). */
async function read({ px, w, h, dpi, big }) {
  const E = await start(), g = gray(new Uint8Array(px), w, h), hi = Math.round(dpi * 0.35 * (big ? 3 : 1)), lo = big ? Math.round(dpi * 0.24) : 0;
  const m = marks(ink(g, w, h, hi + 10), w, h), size = m.box.map((c) => [c[2] - c[0] + 1, c[3] - c[1] + 1]);
  let keep = size.map(([a, b]) => b <= hi && a <= hi * 1.6 && Math.max(a, b) >= 3);
  if (big) {
    // the large ones, and what belongs to them (the dash of A-101, a dot)
    const tall = m.box.filter((c, i) => keep[i] && size[i][1] >= lo);
    keep = m.box.map((c, i) => keep[i] && (size[i][1] >= lo || (Math.max(...size[i]) >= 4 && tall.some((t) => c[3] >= t[1] && c[1] <= t[3] && c[0] - t[2] < (t[3] - t[1]) * 0.7 && t[0] - c[2] < (t[3] - t[1]) * 0.7))));
  }
  const some = () => keep.reduce((n, k) => n + (k ? 1 : 0), 0);
  if (some() < 2) return [];
  if (big) return rows(E, only(g, w, h, m, keep), w, h, m.box.filter((c, i) => keep[i]), lo, dpi);
  const out = words(recognize(E, only(g, w, h, m, keep), w, h, dpi), h, 0);
  const left = (c0, all) => {
    const sure = out.filter((x) => x.c >= c0 && (real(x.t) > 1 || (all && /["']/.test(x.t)))).map((x) => x.b);
    return keep.map((k, i) => k && !sure.some((s) => { const c = m.box[i], x = (c[0] + c[2]) / 2, y = (c[1] + c[3]) / 2; return x >= s[0] - 2 && x <= s[2] + 2 && y >= s[1] - 2 && y <= s[3] + 2; }));
  };
  // what wasn't sure, larger
  keep = left(82);
  if (!big && some() > 1) {
    const k = 1.5, l = larger(only(g, w, h, m, keep), w, h, k);
    out.push(...words(shrink(recognize(E, l.g, l.w, l.h, Math.round(dpi * k)), k), h, 0));
  }
  // small words on their own that still weren't: each by itself (and 112", which is 1 1/2" more often than not)
  if (!big && out.length > 2) {
    const caps = out.map((x) => x.h * 0.72).sort((a, b) => a - b), cap = caps[caps.length >> 1], odd = out.filter((x) => /^(\d[1357]|1|3)[248]"$/.test(x.t)), was = out.slice();
    out.length = 0;
    out.push(...was.filter((x) => !odd.includes(x)));
    const free = left(0, true), one = (i) => size[i][1] >= cap * 0.7 && size[i][1] <= cap * 1.4 && size[i][0] <= cap * 1.4, tall = m.box.filter((c, i) => free[i] && one(i));
    if (tall.length < 1500) {
      const near = m.box.filter((c, i) => free[i] && (one(i) || (size[i][1] <= cap * 0.7 && size[i][0] <= cap * 0.9 && tall.some((t) => c[3] >= t[1] - 2 && c[1] <= t[3] && c[0] - t[2] < cap * 0.7 && t[0] - c[2] < cap * 0.7))));
      out.push(...rows(E, only(g, w, h, m, free), w, h, near, cap * 0.7, dpi, 60));
    }
    out.push(...odd.filter((o) => !out.some((x) => x.b[0] < o.b[2] && x.b[2] > o.b[0] && x.b[1] < o.b[3] && x.b[3] > o.b[1])));
  }
  // what's written up the side: what's left, turned
  keep = left(70);
  if (some() > 2) {
    const flat = only(g, w, h, m, keep), side = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) side[x * h + (h - 1 - y)] = flat[i];
    out.push(...words(recognize(E, side, h, w, dpi), h, 1).filter((x) => real(x.t) > 1 && (x.c >= 50 || (x.c >= 25 && /^\d+'-\d/.test(x.t)))));
  }
  return out;
}

/* ---------- asked by the app, one thing after the other ---------- */
let line = Promise.resolve();
self.onmessage = ({ data: m }) => {
  if (m.do === 'stop') return void (getting && getting.abort());
  line = line.then(async () => {
    try {
      let r = null;
      if (m.do === 'start') { files = m.files; base = m.base; await start(); }
      else if (m.do === 'read') r = await read(m);
      postMessage({ id: m.id, r });
    } catch (e) {
      postMessage({ id: m.id, err: String((e && e.message) || e), stopped: !!(e && e.name === 'AbortError') });
    }
  });
};
