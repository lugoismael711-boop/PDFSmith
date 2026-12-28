/* PDFSmith — sheets with no text of their own (a scan, lettering drawn as lines) read on this device: each sheet is drawn in
 * pieces, and js/scan-worker.js reads them. What it gives: the sheet's words and where they are, in page points. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  /** The reader's files (gzip): [what, file, bytes, SHA-256]. */
  const FILES = [
    ['core', 'core.0.bin', 1058113, 'bad86ecb17527e1725a505a34f7ad44fbe0ccec9013080532997d189d7849f79'],
    ['eng', 'eng.0.bin', 2952873, '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91'],
  ];
  let base = new URL('scan/', location.href).href, worker = null, ready = null, calls = new Map(), nextId = 1, onGot = null;

  function call(what, data = {}, move = []) {
    if (!worker) {
      worker = new Worker(new URL('js/scan-worker.js', location.href));
      worker.onmessage = ({ data: m }) => {
        if (m.got != null) return onGot && onGot(m.got);
        const c = calls.get(m.id);
        calls.delete(m.id);
        if (c) m.err ? c[1](Object.assign(new Error(m.err), { stopped: m.stopped })) : c[0](m.r);
      };
      worker.onerror = (e) => {
        if (e.preventDefault) e.preventDefault();
        const all = [...calls.values()];
        rest();
        all.forEach((c) => c[1](new Error(e.message || 'the reader stopped')));
      };
    }
    const id = nextId++;
    return new Promise((res, rej) => {
      calls.set(id, [res, rej]);
      worker.postMessage({ do: what, id, ...data }, move);
    });
  }
  /** Done for now: its memory goes back to the drawing. */
  function rest() {
    if (worker) worker.terminate();
    const all = [...calls.values()];
    worker = ready = null;
    calls = new Map();
    all.forEach((c) => c[1](Object.assign(new Error('stopped'), { stopped: true })));
  }

  const TILE = 2700, OVER = 400; // pieces of the sheet, in dots: a word on the edge of one is whole in the next
  const steps = (len) => {
    if (len <= TILE) return [0];
    const n = Math.ceil((len - OVER) / (TILE - OVER)), by = (len - TILE) / (n - 1);
    return Array.from({ length: n }, (_, i) => Math.round(i * by));
  };
  async function piece(page, scale, x, y, w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { alpha: false, willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale, offsetX: -x, offsetY: -y }), annotationMode: 0 }).promise;
    const px = ctx.getImageData(0, 0, w, h).data.buffer;
    c.width = c.height = 0; // (an iPad has little room for pictures)
    return px;
  }
  /** Read twice (two pieces have it, or both ways): the surer one stays. */
  function once(list) {
    const cells = new Map(), out = [], S = 60, area = (b) => Math.max(0.01, (b[2] - b[0]) * (b[3] - b[1]));
    const near = (b, f) => { for (let y = Math.floor(b[1] / S); y <= Math.floor(b[3] / S); y++) for (let x = Math.floor(b[0] / S); x <= Math.floor(b[2] / S); x++) f(`${x},${y}`); };
    const worth = (w) => w.c + Math.min(8, w.t.length) * 4 + (/\d\/\d/.test(w.t) ? 25 : 0); // (a / is easily missed, never made up)
    for (const w of list.sort((a, b) => worth(b) - worth(a))) {
      let twice = false;
      near(w.b, (k) => (cells.get(k) || []).forEach((o) => {
        const x = Math.min(w.b[2], o.b[2]) - Math.max(w.b[0], o.b[0]), y = Math.min(w.b[3], o.b[3]) - Math.max(w.b[1], o.b[1]);
        if (x > 0 && y > 0 && x * y > 0.45 * Math.min(area(w.b), area(o.b))) twice = true;
      }));
      if (twice) continue;
      out.push(w);
      near(w.b, (k) => (cells.has(k) ? cells.get(k).push(w) : cells.set(k, [w])));
    }
    return out;
  }

  /** Line by line, each word after the one before it on its line: FIRST FLOOR PLAN stays one name. */
  function inLines(list) {
    const lines = [], at = (w) => (w.up ? w.x : w.y);
    for (const w of [...list].sort((a, b) => (a.up ? 1 : 0) - (b.up ? 1 : 0) || at(a) - at(b))) {
      const l = lines[lines.length - 1];
      if (l && !l.up === !w.up && Math.abs(at(w) - l.at) < Math.min(w.h, l.h) * 0.3) l.words.push(w);
      else lines.push({ at: at(w), h: w.h, up: w.up, words: [w] });
    }
    return lines.flatMap((l) => l.words.sort((a, b) => (l.up ? b.y - a.y : a.x - b.x)));
  }

  /** On a drawing lettered in capitals, a small letter in a tag is a number: Ls is L5. */
  const NUM = { l: 1, i: 1, z: 2, a: 4, s: 5, e: 6, b: 6, g: 9, o: 0 };
  const big = (t) => t.replace(/^[ckopsuvwxz]{1,2}(?=-?(\d{1,3}|[li])$)/, (m) => m.toUpperCase()); // (w1 and wi are W1; not we, us: words)
  const tag = (t0, t = big(t0)) => (/^[A-Z]{1,2}-?[lizasebgo]$/.test(t) ? t.slice(0, -1) + NUM[t.slice(-1)] : /^[ckopsuvwxz]+$/.test(t) ? t.toUpperCase() : t); // (letters that look the same small)
  /** LS among L1, L2, L3… is L5 too. */
  function family(list) {
    const of = new Map(), pre = (t) => t.replace(/.$/, '');
    for (const o of list) if (/^[A-Z]{1,2}-?\d$/.test(o.t)) of.set(pre(o.t), (of.get(pre(o.t)) || new Set()).add(o.t));
    for (const o of list) if (/^[A-Z]{1,2}-?[SOIZB]$/.test(o.t) && (of.get(pre(o.t)) || new Set()).size > 2) o.t = pre(o.t) + { S: 5, O: 0, I: 1, Z: 2, B: 8 }[o.t.slice(-1)];
    return list;
  }

  /* What's been read of a set not finished yet, kept on the device: closed halfway, it goes on from there. */
  const db = (mode, fn) => new Promise((res) => {
    const r = indexedDB.open('pdfsmith-scan', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('parts');
    r.onerror = () => res(null);
    r.onsuccess = () => {
      const d = r.result, done = (v) => { d.close(); res(v); };
      try {
        const t = d.transaction('parts', mode), q = fn(t.objectStore('parts'));
        t.oncomplete = () => done(q && q.result);
        t.onerror = t.onabort = () => done(null);
      } catch (e) { done(null); }
    };
  });

  /** The straight lines on a piece of a sheet that's a picture (a table's): { hs, vs }: [{ at, a0, a1 }], in page points. */
  async function lines(page, box) {
    const k = Math.min(2, 2600 / Math.max(box.w, box.h)), w = Math.ceil(box.w * k), h = Math.ceil(box.h * k);
    if (w < 20 || h < 20) return { hs: [], vs: [] };
    const px = new Uint8Array(await piece(page, k, Math.round(box.x * k), Math.round(box.y * k), w, h)), hist = new Uint32Array(256), g = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) hist[g[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8]++;
    let paper = 255;
    for (let t = 0; paper > 0 && (t += hist[paper]) < g.length * 0.4; paper--);
    const dark = paper * 0.74, least = Math.round(7 * k);
    const along = (n, m, at) => { // n rows of m dots: stretches of line, joined to the ones beside them on the row before (a scan is never quite straight)
      const out = [];
      let before = [];
      for (let y = 0; y < n; y++) {
        const now = [];
        for (let x = 0, from = -1, gap = 0; x <= m; x++) {
          if (x < m && g[at(y, x)] < dark) { if (from < 0) from = x; gap = 0; continue; }
          if (from < 0 || (x < m && ++gap <= 2)) continue;
          const to = x - gap;
          if (to - from >= least) {
            let L = null;
            for (const p of before) {
              if (p.b < from - 2 || p.a > to + 2) continue;
              const q = p.L;
              if (!L) L = q;
              else if (L !== q) { L.a0 = Math.min(L.a0, q.a0); L.a1 = Math.max(L.a1, q.a1); L.sum += q.sum; L.n += q.n; q.into = L; for (const o of [...before, ...now]) if (o.L === q) o.L = L; }
            }
            if (!L) out.push((L = { a0: from, a1: to, sum: 0, n: 0 }));
            L.a0 = Math.min(L.a0, from); L.a1 = Math.max(L.a1, to); L.sum += y * (to - from); L.n += to - from;
            now.push({ a: from, b: to, L });
          }
          from = -1; gap = 0;
        }
        before = now;
      }
      return out.filter((l) => !l.into && l.a1 - l.a0 >= 11 * k && l.n < (l.a1 - l.a0) * 6 * k).map((l) => [l.sum / l.n, l.a0, l.a1]);
    };
    return {
      hs: along(h, w, (y, x) => y * w + x).map(([y, a, b]) => ({ at: box.y + y / k, a0: box.x + a / k, a1: box.x + b / k })),
      vs: along(w, h, (x, y) => y * w + x).map(([x, a, b]) => ({ at: box.x + x / k, a0: box.y + a / k, a1: box.y + b / k })),
    };
  }

  PE.scan = {
    can: !!(window.Worker && window.WebAssembly && window.DecompressionStream && window.indexedDB),
    MB: Math.round(FILES.reduce((t, f) => t + f[2], 0) / 1e6),
    /** The reader started (its files fetched the first time: got(0…1)). */
    start(got) {
      onGot = got || null;
      return ready || (ready = call('start', { files: FILES, base }).catch((e) => { ready = null; throw e; }));
    },
    /** A page's words: [{ t, x, y (where it starts, on its line), w, h, up }], in page points as it's shown. on(): false to stop. */
    async read(page, on) {
      const v = page.getViewport({ scale: 1 }), dpi = Math.max(v.width, v.height) > 1300 ? 200 : 300, scale = dpi / 72, W = Math.round(v.width * scale), H = Math.round(v.height * scale), all = [];
      let nth = 0; // (in the order they're read)
      const take = (list, x, y, s, w, h) => {
        for (const o of list) {
          // cut by the edge of its piece: the next one has all of it
          if ((x > 0 && o.b[0] < 4) || (y > 0 && o.b[1] < 4) || (x + w < W * (s / scale) - 1 && o.b[2] > w - 5) || (y + h < H * (s / scale) - 1 && o.b[3] > h - 5)) continue;
          all.push({ n: nth++, t: o.t, c: o.c, up: o.up, x: (x + o.x) / s, y: (y + o.y) / s, w: o.w / s, h: o.h / s, b: [(x + o.b[0]) / s, (y + o.b[1]) / s, (x + o.b[2]) / s, (y + o.b[3]) / s] });
        }
      };
      for (const y of steps(H)) for (const x of steps(W)) {
        if (on && !on()) return null;
        const w = Math.min(TILE, W - x), h = Math.min(TILE, H - y), px = await piece(page, scale, x, y, w, h);
        take(await call('read', { px, w, h, dpi }, [px]), x, y, scale, w, h);
      }
      if (on && !on()) return null;
      const s = scale / 3, w = Math.round(W / 3), h = Math.round(H / 3), px = await piece(page, s, 0, 0, w, h);
      take(await call('read', { px, w, h, dpi: Math.round(dpi / 3), big: true }, [px]), 0, 0, s, w, h);
      const out = inLines(once(all).sort((a, b) => a.n - b.n)), text = out.map((o) => o.t).join(''), caps = (text.match(/[A-Z]/g) || []).length, small = (text.match(/[a-z]/g) || []).length;
      return family(out.map(({ t, x, y, w: ww, h: hh, up }) => ({ t: caps > small * 4 ? tag(t) : t, x, y, w: ww, h: hh, up })));
    },
    lines,
    kept: (k) => db('readonly', (s) => s.get(`read:${k}`)).then((r) => (r && r.words) || null),
    keep: (k, words) => db('readwrite', (s) => s.put({ t: Date.now(), words }, `read:${k}`)),
    /** This drawing's words are in its PDF now; and what was left halfway long ago goes. */
    forget: (k) => db('readwrite', (s) => {
      const q = s.openCursor(IDBKeyRange.bound('read:', 'read:\uffff'));
      q.onsuccess = () => { const c = q.result; if (!c) return; if (c.key.startsWith(`read:${k}|`) || c.value.t < Date.now() - 14 * 864e5) c.delete(); c.continue(); };
    }),
    stop: () => worker && worker.postMessage({ do: 'stop' }),
    rest,
    /** Where its files come from (the Windows app: the website). */
    from: (url) => { base = new URL('scan/', url).href; },
  };
})();
