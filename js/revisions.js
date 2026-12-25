/* New revisions: what changed between a sheet and its newer one, from how the two look (their ink), so it works on any
 * drawing: a scan and lettering drawn as lines too. Ink is a grey picture, one byte a pixel: 0 white … 255 black. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  // a hairline between two pixels is grey on both (about 128): that's ink (LINE); PAPER: nothing there
  const LINE = 90, PAPER = 45, SURE = 8; // SURE: so many changed pixels are a change

  /** A picture's ink (canvas image data, RGBA). */
  function inkOf(d) {
    const out = new Uint8Array(d.length >> 2);
    for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = 255 - ((d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8);
    return out;
  }
  /** Every pixel as dark as the darkest of it and the ones round it: a line half a pixel off isn't a change. */
  function spread(a, W, H) {
    const t = new Uint8Array(a.length), out = new Uint8Array(a.length);
    for (let y = 0; y < H; y++) {
      const r = y * W;
      for (let x = 0; x < W; x++) {
        let v = a[r + x];
        if (x && a[r + x - 1] > v) v = a[r + x - 1];
        if (x < W - 1 && a[r + x + 1] > v) v = a[r + x + 1];
        t[r + x] = v;
      }
    }
    for (let y = 0; y < H; y++) {
      const r = y * W, up = y ? r - W : r, dn = y < H - 1 ? r + W : r;
      for (let x = 0; x < W; x++) {
        let v = t[r + x];
        if (t[up + x] > v) v = t[up + x];
        if (t[dn + x] > v) v = t[dn + x];
        out[r + x] = v;
      }
    }
    return out;
  }
  const inside = (r, x, y) => !!r && x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

  /** A sheet's title block, from its lines: the strip to the right of the long line just left of the sheet number, or
   *  under the one just above it — else a box round the number and the sheet's name. num, name: their boxes, in px. */
  function titleStrip(a, W, H, num, name) {
    if (!num) return null;
    const x1 = Math.min(W - 1, Math.floor(num.x)), y1 = Math.min(H - 1, Math.floor(num.y));
    const down = (x) => {
      let n = 0;
      for (let y = Math.floor(H * 0.04); y < H * 0.96; y++) if (a[y * W + x] > 90 || a[y * W + x + 1] > 90) n++;
      return n / (H * 0.92);
    };
    for (let x = x1 - 2; x > W * 0.6; x--) {
      if (down(x) < 0.7) continue;
      while (x > 2 && down(x - 1) >= 0.7) x--; // (all of a thick line)
      return { x: x - 1, y: 0, w: W - x + 1, h: H };
    }
    const across = (y) => {
      let n = 0;
      for (let x = Math.floor(W * 0.04); x < W * 0.96; x++) if (a[y * W + x] > 90 || (y < H - 1 && a[(y + 1) * W + x] > 90)) n++;
      return n / (W * 0.92);
    };
    for (let y = y1 - 2; y > H * 0.6; y--) {
      if (across(y) < 0.5) continue;
      while (y > 2 && across(y - 1) >= 0.5) y--;
      return { x: 0, y: y - 1, w: W, h: H - y + 1 };
    }
    const b = name ? { x: Math.min(num.x, name.x), y: Math.min(num.y, name.y) } : num;
    const x = Math.max(0, b.x - W * 0.03), y = Math.max(0, b.y - H * 0.04);
    return { x, y, w: W - x, h: H - y };
  }

  /** How far the drawing moved on the sheet: { dx, dy } in px, from the old one (b) to the new one (a), 0, 0 when it
   *  didn't (or can't be told); fit: how much of it matches there (0 … 1). skip: the title block, which stays put. */
  function lineUp(a, b, W, H, skip) {
    const F = Math.max(2, Math.round(Math.max(W, H) / 520)), w = Math.ceil(W / F), h = Math.ceil(H / F);
    const mx = Math.ceil(w * 0.035), my = Math.ceil(h * 0.045);
    const small = (src) => {
      const m = new Uint8Array(w * h);
      for (let y = 0; y < H; y++) for (let x = 0, r = y * W, q = ((y / F) | 0) * w; x < W; x++) if (src[r + x] > LINE) m[q + ((x / F) | 0)] = 1;
      // the sheet's border and its title block are where they are, whatever the drawing does
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < mx || y < my || x >= w - mx || y >= h - my || inside(skip, x * F, y * F)) m[y * w + x] = 0;
      return m;
    };
    const A = small(a), B = small(b);
    const grow = (m) => {
      const o = new Uint8Array(m.length);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        if (!m[y * w + x]) continue;
        for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) o[(y + v) * w + x + u] = 1;
      }
      return o;
    };
    const Ag = grow(A), Bg = grow(B);
    const spots = (m) => {
      const l = [];
      for (let k = 0; k < m.length; k++) if (m[k]) l.push(k);
      const step = Math.max(1, Math.ceil(l.length / 9000));
      return l.filter((_, k) => k % step === 0);
    };
    const As = spots(A), Bs = spots(B);
    const few = Math.min(As.length, Bs.length); // (too little on the sheet to say it moved)
    // of each one's lines, how many the other has too, there
    const share = (list, m, dx, dy) => {
      let n = 0, all = 0;
      for (const k of list) {
        const x = (k % w) + dx, y = ((k / w) | 0) + dy;
        if (x < mx || y < my || x >= w - mx || y >= h - my || inside(skip, x * F, y * F)) continue; // off the drawing's part of the sheet
        all++;
        if (m[y * w + x]) n++;
      }
      return all > list.length * 0.45 ? n / all : 0;
    };
    const score = (dx, dy) => (share(Bs, Ag, dx, dy) + share(As, Bg, -dx, -dy)) / 2;
    const at0 = score(0, 0);
    if (at0 > 0.9 || few < 60) return { dx: 0, dy: 0, fit: at0 };
    // every shift up to a third of the sheet, with some of the old one's lines: the best few looked at closer
    const few2 = Bs.filter((_, k) => k % Math.max(1, Math.round(Bs.length / 1500)) === 0).map((k, i) => [k, (i * 7919) % 104729]).sort((p, q) => p[1] - q[1]).map((q) => q[0]), X = few2.map((k) => k % w), Y = few2.map((k) => (k / w) | 0);
    const n = few2.length, first = Math.min(240, n), Rx = Math.round(w * 0.3), Ry = Math.round(h * 0.3), tops = [];
    for (let dy = -Ry; dy <= Ry; dy++) for (let dx = -Rx; dx <= Rx; dx++) {
      let t = 0;
      const go = (from, to) => {
        for (let i = from; i < to; i++) {
          const x = X[i] + dx, y = Y[i] + dy;
          if (x >= 0 && y >= 0 && x < w && y < h) t += Ag[y * w + x];
        }
      };
      // (spread over the sheet: every so many of them first)
      go(0, first);
      if (t < first * 0.35) continue;
      go(first, n);
      const v = t / n;
      if (tops.length < 60 || v > tops[tops.length - 1].v) {
        const near = tops.findIndex((q) => Math.abs(q.x - dx) < 3 && Math.abs(q.y - dy) < 3);
        if (near >= 0 && tops[near].v >= v) continue;
        if (near >= 0) tops.splice(near, 1);
        tops.push({ x: dx, y: dy, v });
        tops.sort((p, q) => q.v - p.v);
        if (tops.length > 60) tops.pop();
      }
    }
    const good = tops.map((q) => ({ x: q.x, y: q.y, v: score(q.x, q.y) })).sort((p, q) => q.v - p.v), best = good[0];
    // (little on the sheet: only when it's sure)
    if (!best || best.v < (few < 260 ? 0.9 : 0.5) || best.v < at0 + (few < 260 ? 0.4 : 0.12)) return { dx: 0, dy: 0, fit: at0 };
    // to the pixel — and between a few alike (a grid of the same thing over and over), the one whose lines meet best
    const dots = [];
    for (let k = 0; k < b.length; k++) if (b[k] > LINE && !inside(skip, k % W, (k / W) | 0)) dots.push(k);
    const step = Math.max(1, Math.ceil(dots.length / 6000));
    const meet = (dx, dy) => {
      let t = 0;
      for (let i = 0; i < dots.length; i += step) {
        const u = (dots[i] % W) + dx, v = ((dots[i] / W) | 0) + dy;
        if (u >= 0 && v >= 0 && u < W && v < H) t += a[v * W + u];
      }
      return t;
    };
    let top = { x: 0, y: 0, v: -1, fit: 0 };
    for (const q of good.filter((g) => g.v > best.v - 0.2).slice(0, 7)) {
      for (let y = (q.y - 1) * F - 1; y <= (q.y + 1) * F + 1; y++) for (let x = (q.x - 1) * F - 1; x <= (q.x + 1) * F + 1; x++) {
        const v = meet(x, y);
        if (v > top.v) top = { x, y, v, fit: q.v };
      }
    }
    return { dx: top.x, dy: top.y, fit: top.fit };
  }

  /** What changed: { boxes: [[x0, y0, x1, y1]…] (in the new sheet's points, a little room round each), most: most of the
   *  sheet did, title: something in the title block (never one of the boxes) }. s: px a point; off: where the old one's
   *  drawing is on the new one, in px. words: the boxes (px) of words only on one of them (newWords), to look at closer:
   *  a 0 made a 6 hardly shows. */
  function changes(a, b, W, H, s, off, skip, words) {
    const dx = Math.round(off[0]), dy = Math.round(off[1]), moved = !!(dx || dy);
    const Aw = spread(a, W, H), Bw = spread(b, W, H);
    const C = Math.max(3, Math.round(3 * s)), cw = Math.ceil(W / C), ch = Math.ceil(H / C);
    const hits = new Uint16Array(cw * ch);
    let title = 0;
    const get = (m, x, y) => (x >= 0 && y >= 0 && x < W && y < H ? m[y * W + x] : 0);
    for (let y = 0; y < H; y++) {
      const cy = ((y / C) | 0) * cw;
      for (let x = 0; x < W; x++) {
        const i = y * W + x, tb = inside(skip, x, y);
        let hit = false;
        // only on the new one: nothing there on the old one (nor where it would be if that part didn't move: the border)
        if (a[i] > LINE) hit = (tb ? Bw[i] : get(Bw, x - dx, y - dy)) < PAPER && !(moved && Bw[i] >= PAPER);
        // only on the old one, drawn where it was
        if (!hit) {
          const ox = tb ? x : x - dx, oy = tb ? y : y - dy;
          if (get(b, ox, oy) > LINE && !(moved && !tb && inside(skip, ox, oy))) hit = Aw[i] < PAPER && !(moved && get(Aw, ox, oy) >= PAPER);
        }
        if (!hit) continue;
        if (tb) title++;
        else hits[cy + ((x / C) | 0)]++;
      }
    }
    const on = new Uint8Array(cw * ch);
    for (const q of words || []) {
      const x0 = Math.max(0, Math.floor(q.x)), y0 = Math.max(0, Math.floor(q.y)), x1 = Math.min(W - 1, Math.ceil(q.x + q.w)), y1 = Math.min(H - 1, Math.ceil(q.y + q.h)), off = [];
      const tb = inside(skip, (x0 + x1) / 2, (y0 + y1) / 2);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (Math.abs(a[y * W + x] - (tb ? b[y * W + x] : get(b, x - dx, y - dy))) > LINE) off.push([x, y]);
      if (off.length < 3) continue; // written the same, only stored another way
      if (tb) title += 20;
      else for (const [x, y] of off) hits[((y / C) | 0) * cw + ((x / C) | 0)] += SURE;
    }
    for (let k = 0; k < on.length; k++) if (hits[k] >= 2) on[k] = 1;
    // changes near each other are one place: about a hundredth of the sheet apart
    const R = Math.max(3, Math.round(Math.max(cw, ch) * 0.011)), t = new Uint8Array(on.length), big = new Uint8Array(on.length);
    for (let y = 0; y < ch; y++) for (let x = 0, last = -1e9; x < cw + R; x++) {
      if (x < cw && on[y * cw + x]) { for (let k = Math.max(0, x - R, last + 1); k <= x; k++) t[y * cw + k] = 1; last = x; }
      else if (x < cw && x - last <= R) t[y * cw + x] = 1;
    }
    for (let x = 0; x < cw; x++) for (let y = 0, last = -1e9; y < ch; y++) {
      if (t[y * cw + x]) { for (let k = Math.max(0, y - R, last + 1); k <= y; k++) big[k * cw + x] = 1; last = y; }
      else if (y - last <= R) big[y * cw + x] = 1;
    }
    const seen = new Uint8Array(on.length), boxes = [];
    const box = (l) => {
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (const k of l) { const x = k % cw, y = (k / cw) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      return [x0, y0, x1 + 1, y1 + 1];
    };
    /** A long thin change (a line across the sheet, an L of walls) in pieces, so its box isn't half the sheet. */
    const cut = (l, deep) => {
      const [x0, y0, x1, y1] = box(l), w = x1 - x0, h = y1 - y0;
      const thin = l.length / (w * h);
      if (deep > 5 || w * h < cw * ch * 0.05 || thin > 0.16) return boxes.push([x0, y0, x1, y1, l.length]);
      const wide = w >= h, mid = wide ? x0 + w / 2 : y0 + h / 2, one = [], two = [];
      for (const k of l) ((wide ? k % cw : (k / cw) | 0) < mid ? one : two).push(k);
      for (const p of [one, two]) if (p.length) cut(p, deep + 1);
      return undefined;
    };
    for (let k0 = 0; k0 < big.length; k0++) {
      if (!big[k0] || seen[k0]) continue;
      const stack = [k0], mine = [];
      seen[k0] = 1;
      while (stack.length) {
        const k = stack.pop(), x = k % cw, y = (k / cw) | 0;
        if (on[k]) mine.push(k);
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue;
          const nk = ny * cw + nx;
          if (big[nk] && !seen[nk]) { seen[nk] = 1; stack.push(nk); }
        }
      }
      if (mine.reduce((n, k) => n + hits[k], 0) >= SURE) cut(mine, 0); // (less: a speck)
    }
    const m = 5, W0 = W / s, H0 = H / s;
    const out = boxes.map(([x0, y0, x1, y1]) => [Math.max(0, (x0 * C) / s - m), Math.max(0, (y0 * C) / s - m), Math.min(W0, (x1 * C) / s + m), Math.min(H0, (y1 * C) / s + m)]);
    const area = out.reduce((n, q) => n + (q[2] - q[0]) * (q[3] - q[1]), 0);
    return { boxes: out, most: out.length > 60 || area > W0 * H0 * 0.55, title: title > 12 };
  }

  /** The words on one sheet and not the other, there: their boxes on the new one. a, b: [{ s, box }] of each, in px (b's
   *  as they are on the old one); [] when the two don't store their words alike (nothing to go by). */
  function newWords(a, b, dx, dy, near) {
    const spots = new Map(), left = new Set(b), out = [];
    for (const w of b) {
      if (!spots.has(w.s)) spots.set(w.s, []);
      spots.get(w.s).push(w);
    }
    const at = (p, w, x, y) => Math.abs(p.box.x + x - w.box.x) < near && Math.abs(p.box.y + y - w.box.y) < near;
    for (const w of a) {
      const same = (spots.get(w.s) || []).filter((p) => at(p, w, dx, dy) || at(p, w, 0, 0));
      if (same.length) same.forEach((p) => left.delete(p));
      else out.push(w.box);
    }
    if (out.length > a.length * 0.4 || left.size > b.length * 0.4) return [];
    for (const w of left) out.push({ x: w.box.x + dx, y: w.box.y + dy, w: w.box.w, h: w.box.h });
    return out;
  }

  PE.revs = { inkOf, titleStrip, lineUp, changes, newWords };
})();
