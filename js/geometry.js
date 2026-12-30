/* Geometry, measurement and shape generation shared by the on-screen
 * renderer (SVG) and the PDF exporter (pdf-lib). Every markup is turned
 * into a list of path/text "ops" in page space (PDF points at 100% zoom,
 * origin top-left), so what you see is exactly what gets flattened. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const KAPPA = 0.5522847498;

  /* ---------- basic helpers ---------- */
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

  function bbox(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) {
      if (p[0] < x0) x0 = p[0];
      if (p[1] < y0) y0 = p[1];
      if (p[0] > x1) x1 = p[0];
      if (p[1] > y1) y1 = p[1];
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  function rectFrom(p, q) {
    return {
      x: Math.min(p[0], q[0]),
      y: Math.min(p[1], q[1]),
      w: Math.abs(q[0] - p[0]),
      h: Math.abs(q[1] - p[1]),
    };
  }

  function polyLength(pts, closed) {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
    if (closed && pts.length > 2) L += dist(pts[pts.length - 1], pts[0]);
    return L;
  }

  function polyArea(pts) {
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2; // signed, positive = clockwise on screen (y down)
  }

  function centroid(pts) {
    const A = polyArea(pts);
    if (Math.abs(A) < 1e-6) {
      const b = bbox(pts);
      return [b.x + b.w / 2, b.y + b.h / 2];
    }
    let cx = 0, cy = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const f = a[0] * b[1] - b[0] * a[1];
      cx += (a[0] + b[0]) * f;
      cy += (a[1] + b[1]) * f;
    }
    return [cx / (6 * A), cy / (6 * A)];
  }

  function distToSeg(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy;
    let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  }

  function pointInPoly(p, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  /* ---------- text metrics ---------- */
  let mctx = null;
  /** Text faces on screen; in the PDF they're the standard Helvetica, Times and Courier. */
  const FONT_CSS = { helv: 'Helvetica, Arial, sans-serif', times: "'Times New Roman', Times, serif", cour: "'Courier New', Courier, monospace" };
  const fontCss = (face) => FONT_CSS[face] || FONT_CSS.helv;
  /** A text box's look: its face, bold, italic (as each line of its text carries it). */
  const faceOf = (s) => ({ bold: !!(s && s.bold), italic: !!(s && s.italic), font: s && FONT_CSS[s.font] && s.font !== 'helv' ? s.font : undefined });
  function textWidth(str, size, bold, italic, face) {
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    mctx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px ${fontCss(face)}`;
    return mctx.measureText(str).width;
  }

  function wrapText(text, size, maxW, bold, italic, face) {
    const out = [];
    for (const para of String(text || '').split('\n')) {
      const words = para.split(' ');
      let line = '';
      for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (!line || textWidth(test, size, bold, italic, face) <= maxW) line = test;
        else {
          out.push(line);
          line = w;
        }
      }
      out.push(line);
    }
    return out;
  }

  /* ---------- path builders (commands: M L C Z) ---------- */
  /** Smooth freehand line: quadratic curves through segment midpoints (as cubics). */
  function smoothCmds(pts) {
    if (pts.length < 3) return polyCmds(pts, false);
    const c = [['M', pts[0][0], pts[0][1]]];
    let cur = pts[0];
    for (let i = 1; i < pts.length - 1; i++) {
      const q = pts[i], m = [(q[0] + pts[i + 1][0]) / 2, (q[1] + pts[i + 1][1]) / 2];
      c.push(['C', cur[0] + (2 / 3) * (q[0] - cur[0]), cur[1] + (2 / 3) * (q[1] - cur[1]), m[0] + (2 / 3) * (q[0] - m[0]), m[1] + (2 / 3) * (q[1] - m[1]), m[0], m[1]]);
      cur = m;
    }
    const last = pts[pts.length - 1];
    c.push(['L', last[0], last[1]]);
    return c;
  }

  /**
   * Pressure-sensitive ink: the outline of a stroke whose width follows pen
   * pressure (3rd value of each point, 0–1). Returned as a closed polygon to fill.
   */
  function inkOutline(pts, width) {
    let P = pts.map((q) => [q[0], q[1], q.length > 2 ? q[2] : 0.5]);
    if (P.length > 2) {
      const S = [P[0]];
      for (let i = 1; i < P.length - 1; i++) {
        const a = P[i - 1], b = P[i], c = P[i + 1];
        S.push([(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4, (a[2] + 2 * b[2] + c[2]) / 4]);
      }
      S.push(P[P.length - 1]);
      P = S;
    }
    const n = P.length;
    const half = P.map((q) => Math.max(0.12, (width * (0.25 + 1.5 * Math.max(0, Math.min(1, q[2]))))) / 2);
    if (n === 1 || polyLength(P) < 0.5) {
      const r = half[0];
      return { dot: [P[0][0], P[0][1], r] };
    }
    const L = [], R = [], dirs = [];
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      dirs.push([dx, dy]);
      L.push([P[i][0] - dy * half[i], P[i][1] + dx * half[i]]);
      R.push([P[i][0] + dy * half[i], P[i][1] - dx * half[i]]);
    }
    // round caps: half circles from one side to the other, through the stroke direction
    const cap = (c, r, from, dir) => {
      const a0 = Math.atan2(from[1] - c[1], from[0] - c[0]);
      const fwd = Math.atan2(dir[1], dir[0]);
      let diff = fwd - (a0 + Math.PI / 2);
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const sgn = Math.abs(diff) < Math.PI / 2 ? 1 : -1;
      const out = [];
      for (let k = 1; k < 8; k++) out.push([c[0] + r * Math.cos(a0 + (sgn * Math.PI * k) / 8), c[1] + r * Math.sin(a0 + (sgn * Math.PI * k) / 8)]);
      return out;
    };
    const end = cap(P[n - 1], half[n - 1], L[n - 1], dirs[n - 1]);
    const start = cap(P[0], half[0], R[0], [-dirs[0][0], -dirs[0][1]]);
    return { outline: [...L, ...end, ...R.reverse(), ...start] };
  }

  /** Ramer–Douglas–Peucker simplification (keeps extra values such as pressure). */
  function simplify(pts, tol) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length);
    keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      let best = -1, bi = -1;
      for (let i = a + 1; i < b; i++) {
        const d = distToSeg(pts[i], pts[a], pts[b]);
        if (d > best) { best = d; bi = i; }
      }
      if (best > tol) {
        keep[bi] = 1;
        stack.push([a, bi], [bi, b]);
      }
    }
    return pts.filter((_, i) => keep[i]);
  }

  function polyCmds(pts, closed) {
    const c = pts.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]);
    if (closed) c.push(['Z']);
    return c;
  }
  const rectPts = (r) => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
  const rectCmds = (r) => polyCmds(rectPts(r), true);

  function ellipseCmds(r) {
    const rx = r.w / 2, ry = r.h / 2, cx = r.x + rx, cy = r.y + ry, ox = rx * KAPPA, oy = ry * KAPPA;
    return [
      ['M', cx - rx, cy],
      ['C', cx - rx, cy - oy, cx - ox, cy - ry, cx, cy - ry],
      ['C', cx + ox, cy - ry, cx + rx, cy - oy, cx + rx, cy],
      ['C', cx + rx, cy + oy, cx + ox, cy + ry, cx, cy + ry],
      ['C', cx - ox, cy + ry, cx - rx, cy + oy, cx - rx, cy],
      ['Z'],
    ];
  }

  function circleCmds(c, rad) {
    return ellipseCmds({ x: c[0] - rad, y: c[1] - rad, w: rad * 2, h: rad * 2 });
  }

  function roundRectCmds(r, rad) {
    const k = Math.max(0, Math.min(rad, r.w / 2, r.h / 2)), o = k * (1 - KAPPA);
    const x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h;
    return [
      ['M', x0 + k, y0], ['L', x1 - k, y0], ['C', x1 - o, y0, x1, y0 + o, x1, y0 + k],
      ['L', x1, y1 - k], ['C', x1, y1 - o, x1 - o, y1, x1 - k, y1],
      ['L', x0 + k, y1], ['C', x0 + o, y1, x0, y1 - o, x0, y1 - k],
      ['L', x0, y0 + k], ['C', x0, y0 + o, x0 + o, y0, x0 + k, y0], ['Z'],
    ];
  }

  /* ---------- stamps: a design's lines (text or checkboxes), logo, shape and border ---------- */
  /** Line sizes, against the stamp's font size. */
  const STAMP_SIZES = { xl: 1.35, l: 1, m: 0.7, s: 0.5, xs: 0.42 };
  const stampLineSize = (l) => STAMP_SIZES[l && l.size] || (+(l && l.size) > 0 ? +l.size : 1);
  /** A stamp laid out at font size fs, from its top-left corner: its size, each line (with its checkbox), the logo. */
  function stampLayout(st, fs, face) {
    const lines = (st.lines || []).filter((l) => l && (l.kind === 'check' || String(l.text || '').trim()));
    const rows = lines.map((l) => {
      const size = fs * stampLineSize(l), check = l.kind === 'check';
      const box = check ? size * 0.9 : 0, gap = check ? size * 0.45 : 0, txt = String(l.text || '');
      return { l, size, check, box, gap, txt, w: box + gap + (txt ? textWidth(txt, size, !!l.bold, !!l.italic, face) : 0), h: size * (check ? 1.45 : 1.22) };
    });
    const checkW = Math.max(0, ...rows.filter((r) => r.check).map((r) => r.w));
    const textW = Math.max(fs * 2, checkW, ...rows.map((r) => r.w));
    const textH = rows.reduce((t, r) => t + r.h, 0) || fs * 1.2;
    const lg = st.logo && st.logo.src && st.logo.w > 0 && st.logo.h > 0 ? st.logo : null;
    const gapL = fs * 0.5;
    let logo = null;
    if (lg) {
      const ar = lg.w / lg.h;
      const h = lg.at === 'top' ? Math.max(fs * 1.4, Math.min(fs * 3.2, textH)) : Math.max(fs * 1.2, textH);
      logo = { w: h * ar, h, at: lg.at === 'top' ? 'top' : 'left' };
    }
    const cw = logo && logo.at === 'left' ? logo.w + gapL + textW : Math.max(textW, logo ? logo.w : 0);
    const ch = logo && logo.at === 'top' ? logo.h + gapL * 0.6 + textH : Math.max(textH, logo ? logo.h : 0);
    const padX = fs * 0.6, padY = fs * 0.38;
    let w = cw + padX * 2, h = ch + padY * 2;
    if (st.shape === 'oval') {
      w *= 1.22;
      h *= 1.34;
    }
    return { w, h, cw, ch, rows, textW, textH, checkW, logo, gapL };
  }
  /** A designed stamp in its box (it scales with the box): paths, text lines and the logo. */
  function stampOps(a, r, s, paths, texts, images) {
    const st = a.stamp, fs = +s.fontSize || 20;
    const col = s.stroke || st.color || '#2e7d32', opacity = s.opacity == null ? 1 : +s.opacity;
    const face = s.font || (st.font && st.font !== 'helv' ? st.font : undefined);
    const L = stampLayout(st, fs, face);
    const k = Math.min(r.w / L.w, r.h / L.h) || 1;
    const W = L.w * k, H = L.h * k, x0 = r.x + (r.w - W) / 2, y0 = r.y + (r.h - H) / 2;
    const bw = Math.max(0.3, (s.width == null ? 2 : +s.width) * k);
    const outline = (b) => (st.shape === 'oval' ? ellipseCmds(b) : st.shape === 'round' ? roundRectCmds(b, Math.min(b.w, b.h) * 0.24) : rectCmds(b));
    const border = st.border || 'double', fill = s.fill || null;
    const lw = border === 'bold' ? bw * 2.2 : bw;
    if (fill || border !== 'none') {
      paths.push({ stroke: border === 'none' ? null : col, width: border === 'none' ? 0 : lw, opacity, fill, fillOpacity: fill ? (s.fillOpacity == null ? 1 : +s.fillOpacity) : 1, dash: null, cap: 'butt', cmds: outline({ x: x0 + lw / 2, y: y0 + lw / 2, w: W - lw, h: H - lw }) });
    }
    if (border === 'double') {
      const ins = Math.max(2.2 * k, bw * 1.8);
      paths.push({ stroke: col, width: Math.max(0.4 * k, bw / 2), opacity, fill: null, dash: null, cap: 'butt', cmds: outline({ x: x0 + ins, y: y0 + ins, w: W - ins * 2, h: H - ins * 2 }) });
    }
    // what's inside, centered: the logo beside the lines (or over them)
    const cx = x0 + (W - L.cw * k) / 2, cy = y0 + (H - L.ch * k) / 2;
    let tx = cx, ty = cy;
    if (L.logo) {
      const lg = L.logo;
      const ix = lg.at === 'left' ? cx : cx + (L.cw - lg.w) / 2 * k, iy = lg.at === 'left' ? cy + (L.ch - lg.h) / 2 * k : cy;
      images.push({ x: ix, y: iy, w: lg.w * k, h: lg.h * k, src: st.logo.src, opacity });
      if (lg.at === 'left') tx = cx + (lg.w + L.gapL) * k;
      else ty = cy + (lg.h + L.gapL * 0.6) * k;
    }
    if (L.logo && L.logo.at === 'left') ty = cy + (L.ch - L.textH) / 2 * k;
    const midX = tx + (L.textW * k) / 2, checkX = tx + ((L.textW - L.checkW) / 2) * k;
    let y = ty;
    for (const row of L.rows) {
      const size = row.size * k, h = row.h * k, base = y + h / 2 + size * 0.34;
      if (row.check) {
        const b = row.box * k, bx = checkX, by = y + (h - b) / 2;
        paths.push({ stroke: col, width: Math.max(0.4 * k, size * 0.07), opacity, fill: null, dash: null, cap: 'butt', cmds: rectCmds({ x: bx, y: by, w: b, h: b }) });
        if (row.l.checked) paths.push({ stroke: col, width: Math.max(0.6 * k, size * 0.13), opacity, fill: null, dash: null, cap: 'round', cmds: [['M', bx + b * 0.18, by + b * 0.52], ['L', bx + b * 0.42, by + b * 0.78], ['L', bx + b * 0.86, by + b * 0.2]] });
        if (row.txt) texts.push({ x: bx + b + row.gap * k, y: base, text: row.txt, size, color: col, bold: !!row.l.bold, italic: !!row.l.italic, font: face, opacity });
      } else texts.push({ x: midX, y: base, text: row.txt, size, color: col, bold: !!row.l.bold, italic: !!row.l.italic, font: face, align: 'center', opacity });
      y += h;
    }
  }

  /** Circular arc from angle a0 to a1 (radians, y down) as cubic segments, continuing the current path. */
  function arcCmds(c, rad, a0, a1) {
    const out = [];
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-9));
    const d = (a1 - a0) / n, k = (4 / 3) * Math.tan(d / 4);
    for (let i = 0; i < n; i++) {
      const t0 = a0 + d * i, t1 = t0 + d;
      const p0 = [c[0] + rad * Math.cos(t0), c[1] + rad * Math.sin(t0)];
      const p3 = [c[0] + rad * Math.cos(t1), c[1] + rad * Math.sin(t1)];
      out.push(['C', p0[0] - k * rad * Math.sin(t0), p0[1] + k * rad * Math.cos(t0), p3[0] + k * rad * Math.sin(t1), p3[1] - k * rad * Math.cos(t1), p3[0], p3[1]]);
    }
    return out;
  }

  /** File attachment icon in box r: a camera for photos, a paper clip for other files. */
  function attachmentIcon(r, color, opacity, photo) {
    const paths = [];
    const m = Math.min(r.w, r.h);
    paths.push({ stroke: color, width: Math.max(0.6, m * 0.06), opacity, fill: photo ? color : '#ffffff', fillOpacity: opacity, dash: null, cap: 'round', cmds: roundRectCmds(r, m * 0.22) });
    if (photo) {
      const u = (fx, fy) => [r.x + r.w * fx, r.y + r.h * fy];
      paths.push({ stroke: null, width: 0, opacity, fill: '#ffffff', fillOpacity: opacity, cmds: polyCmds([u(0.17, 0.36), u(0.36, 0.36), u(0.42, 0.24), u(0.58, 0.24), u(0.64, 0.36), u(0.83, 0.36), u(0.83, 0.8), u(0.17, 0.8)], true) });
      paths.push({ stroke: null, width: 0, opacity, fill: color, fillOpacity: opacity, cmds: circleCmds(u(0.5, 0.58), m * 0.15) });
    } else {
      const ox = r.x + (r.w - m) / 2, oy = r.y + (r.h - m) / 2;
      const u = (fx, fy) => [ox + m * fx, oy + m * fy];
      const cmds = [['M', ...u(0.58, 0.3)], ['L', ...u(0.58, 0.66)]];
      cmds.push(...arcCmds(u(0.5, 0.66), m * 0.08, 0, Math.PI), ['L', ...u(0.42, 0.24)]);
      cmds.push(...arcCmds(u(0.56, 0.24), m * 0.14, Math.PI, Math.PI * 2), ['L', ...u(0.7, 0.72)]);
      cmds.push(...arcCmds(u(0.5, 0.72), m * 0.2, 0, Math.PI), ['L', ...u(0.3, 0.36)]);
      paths.push({ stroke: color, width: m * 0.075, opacity, fill: null, dash: null, cap: 'round', cmds });
    }
    return paths;
  }

  /** Revision cloud: scalloped arcs bulging outward along a polygon. */
  function cloudCmds(pts, arc) {
    const n = pts.length;
    const cw = polyArea(pts) >= 0;
    const c = [];
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const len = dist(a, b);
      if (len < 1e-6) continue;
      const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
      const nx = cw ? uy : -uy, ny = cw ? -ux : ux;
      const segs = Math.max(1, Math.round(len / arc));
      const L = len / segs, k = L * 0.62;
      for (let j = 0; j < segs; j++) {
        const s = [a[0] + ux * L * j, a[1] + uy * L * j];
        const e = [a[0] + ux * L * (j + 1), a[1] + uy * L * (j + 1)];
        if (!c.length) c.push(['M', s[0], s[1]]);
        c.push(['C', s[0] + nx * k, s[1] + ny * k, e[0] + nx * k, e[1] + ny * k, e[0], e[1]]);
      }
    }
    if (c.length) c.push(['Z']);
    return c;
  }

  function arrowCmds(tip, from, size) {
    const ang = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
    const s = 0.42;
    const p1 = [tip[0] - size * Math.cos(ang - s), tip[1] - size * Math.sin(ang - s)];
    const p2 = [tip[0] - size * Math.cos(ang + s), tip[1] - size * Math.sin(ang + s)];
    return polyCmds([p1, tip, p2], true);
  }

  /* ---------- line ends (Bluebeam's line endings): a line's start and end ---------- */
  const END_TYPES = new Set(['line', 'arrow', 'polyline', 'dimension']);
  const HEAD_DEFAULTS = { line: ['none', 'none'], arrow: ['none', 'closed'], polyline: ['none', 'none'], dimension: ['closed', 'closed'] };
  const HEADS = ['none', 'open', 'closed', 'circle', 'dot', 'square', 'diamond', 'slash', 'bar'];
  /** A markup's start and end: as set (Properties › Ends), else its kind's own (an arrow's closed arrowhead…). */
  function headsOf(a) {
    const d = HEAD_DEFAULTS[a.type] || ['none', 'none'], s = a.style || {};
    return [HEADS.includes(s.head0) ? s.head0 : d[0], HEADS.includes(s.head1) ? s.head1 : d[1]];
  }
  /** A line end at `tip`, its line coming from `from`. */
  function lineEnd(kind, tip, from, size, base, paths) {
    if (!kind || kind === 'none' || dist(tip, from) < 0.5) return;
    const ang = Math.atan2(tip[1] - from[1], tip[0] - from[0]), ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux;
    const at = (u, v) => [tip[0] + ux * u + nx * v, tip[1] + uy * u + ny * v];
    const solid = { ...base, dash: null, fill: base.stroke || '#000000', fillOpacity: base.opacity };
    const open = { ...base, dash: null, fill: null };
    if (kind === 'closed') paths.push({ ...solid, cmds: arrowCmds(tip, from, size) });
    else if (kind === 'open') {
      const s = 0.42;
      paths.push({ ...open, cmds: polyCmds([[tip[0] - size * Math.cos(ang - s), tip[1] - size * Math.sin(ang - s)], tip, [tip[0] - size * Math.cos(ang + s), tip[1] - size * Math.sin(ang + s)]], false) });
    } else if (kind === 'circle') paths.push({ ...open, cmds: circleCmds(tip, size * 0.42) });
    else if (kind === 'dot') paths.push({ ...solid, stroke: null, width: 0, cmds: circleCmds(tip, size * 0.4) });
    else if (kind === 'square') {
      const h = size * 0.38;
      paths.push({ ...open, cmds: polyCmds([at(-h, -h), at(h, -h), at(h, h), at(-h, h)], true) });
    } else if (kind === 'diamond') {
      const h = size * 0.5;
      paths.push({ ...open, cmds: polyCmds([at(-h, 0), at(0, -h), at(h, 0), at(0, h)], true) });
    } else if (kind === 'slash') {
      // a tick, 30° from square across the line (architectural dimensions)
      const h = size * 0.62, c = Math.cos(Math.PI / 6), sn = Math.sin(Math.PI / 6);
      paths.push({ ...open, cmds: polyCmds([at(-h * sn, -h * c), at(h * sn, h * c)], false) });
    } else if (kind === 'bar') {
      const h = size * 0.6;
      paths.push({ ...open, cmds: polyCmds([at(0, -h), at(0, h)], false) });
    }
  }
  /* ---------- a markup's number (Properties › Number them): a tag off its start, or at its top-left corner ---------- */
  const NO_SEQ = new Set(['punch', 'photopin', 'count', 'space', 'spacerect', 'viewport', 'link', 'legend', 'calibrate', 'image', 'attachment', 'region', 'cutout']);
  const LINE_SEQ = new Set(['line', 'arrow', 'polyline', 'dimension', 'length', 'polylength', 'angle']);
  function seqTag(a, s, paths, texts) {
    const txt = String((a.seq && a.seq.text) || '').trim(), p = a.points;
    if (!txt || NO_SEQ.has(a.type) || !p || !p.length) return;
    const fs = Math.max(6, +s.fontSize || 12), size = fs * 0.85, tw = textWidth(txt, size, true);
    const col = s.stroke || '#e53935', opacity = s.opacity == null ? 1 : +s.opacity, lw = Math.max(0.75, fs * 0.08);
    const tag = ['delta', 'hexagon', 'box'].includes(a.seq.tag) ? a.seq.tag : 'circle';
    let w, h;
    if (tag === 'delta') {
      w = Math.max(fs * 2.2, tw * 1.45 + fs * 1.2);
      h = w * 0.866;
    } else {
      h = fs * 1.6;
      w = tag === 'hexagon' ? Math.max(h * 1.15, tw + fs * 1.3) : tag === 'circle' ? Math.max(h, tw + fs * 0.8) : tw + fs * 0.9;
    }
    let cx, cy;
    if (LINE_SEQ.has(a.type) && p.length > 1 && dist(p[0], p[1]) > 0.5) {
      const L = dist(p[0], p[1]), ux = (p[0][0] - p[1][0]) / L, uy = (p[0][1] - p[1][1]) / L, k = Math.max(w, h) / 2 + lw * 2 + 2;
      cx = p[0][0] + ux * k;
      cy = p[0][1] + uy * k;
    } else {
      const b = bbox(a.type === 'callout' && p.length > 2 ? p.slice(1) : p);
      cx = b.x - w * 0.32;
      cy = b.y - h * 0.32;
    }
    const x0 = cx - w / 2, y0 = cy - h / 2;
    const P = { stroke: col, width: lw, opacity, fill: '#ffffff', fillOpacity: 1, dash: null, cap: 'butt' };
    let ty = cy + size * 0.35;
    if (tag === 'delta') {
      paths.push({ ...P, cmds: polyCmds([[cx, y0], [x0 + w, y0 + h], [x0, y0 + h]], true) });
      ty = y0 + h * 0.8;
    } else if (tag === 'hexagon') {
      const k = h * 0.29;
      paths.push({ ...P, cmds: polyCmds([[x0, cy], [x0 + k, y0], [x0 + w - k, y0], [x0 + w, cy], [x0 + w - k, y0 + h], [x0 + k, y0 + h]], true) });
    } else if (tag === 'box') paths.push({ ...P, cmds: rectCmds({ x: x0, y: y0, w, h }) });
    else paths.push({ ...P, cmds: w > h + 0.5 ? roundRectCmds({ x: x0, y: y0, w, h }, h / 2) : circleCmds([cx, cy], h / 2) });
    texts.push({ x: cx, y: ty, text: txt, size, color: col, bold: true, align: 'center', opacity });
  }

  /** Flatten commands into polylines (for hit testing). */
  function flatten(cmds) {
    const lines = [];
    let cur = null, last = null, start = null;
    for (const c of cmds) {
      if (c[0] === 'M') {
        cur = [[c[1], c[2]]];
        lines.push(cur);
        last = start = [c[1], c[2]];
      } else if (c[0] === 'L') {
        last = [c[1], c[2]];
        cur.push(last);
      } else if (c[0] === 'C') {
        const p0 = last;
        for (let t = 0.125; t <= 1.0001; t += 0.125) {
          const u = 1 - t;
          cur.push([
            u * u * u * p0[0] + 3 * u * u * t * c[1] + 3 * u * t * t * c[3] + t * t * t * c[5],
            u * u * u * p0[1] + 3 * u * u * t * c[2] + 3 * u * t * t * c[4] + t * t * t * c[6],
          ]);
        }
        last = [c[5], c[6]];
      } else if (c[0] === 'Z' && cur && start) {
        cur.push(start);
        cur.closed = true;
      }
    }
    return lines;
  }

  /* ---------- scales & measurement formatting ---------- */
  // vol/volK: volume label and factor from cubic base units (ft³ → yd³ for imperial takeoffs)
  const UNITS = {
    ft: { label: 'ft', area: 'sf', vol: 'cy', volK: 1 / 27 },
    in: { label: 'in', area: 'sq in', vol: 'cu in', volK: 1 },
    m: { label: 'm', area: 'm²', vol: 'm³', volK: 1 },
    cm: { label: 'cm', area: 'cm²', vol: 'cm³', volK: 1 },
    mm: { label: 'mm', area: 'mm²', vol: 'mm³', volK: 1 },
  };

  // unitsPerPt: real-world units represented by one PDF point (1/72 in) of paper.
  const SCALE_PRESETS = [
    { name: '1:1 (actual size, in)', unitsPerPt: 1 / 72, unit: 'in' },
    ...[
      ['1/16" = 1\'-0"', 1 / 16], ['3/32" = 1\'-0"', 3 / 32], ['1/8" = 1\'-0"', 1 / 8],
      ['3/16" = 1\'-0"', 3 / 16], ['1/4" = 1\'-0"', 1 / 4], ['3/8" = 1\'-0"', 3 / 8],
      ['1/2" = 1\'-0"', 1 / 2], ['3/4" = 1\'-0"', 3 / 4], ['1" = 1\'-0"', 1],
      ['1 1/2" = 1\'-0"', 1.5], ['3" = 1\'-0"', 3],
    ].map(([name, inPerFt]) => ({ name, unitsPerPt: 1 / (72 * inPerFt), unit: 'ft' })),
    ...[10, 20, 30, 40, 50, 60, 100].map((ft) => ({ name: `1" = ${ft}'`, unitsPerPt: ft / 72, unit: 'ft' })),
    ...[10, 20, 50, 100, 200, 500].map((r) => ({ name: `1:${r} (m)`, unitsPerPt: (25.4 / 72) * r / 1000, unit: 'm' })),
  ];
  const DEFAULT_SCALE = SCALE_PRESETS[0];

  function fmtFtIn(ft, denom) {
    denom = denom || 16;
    let totalIn = Math.round(Math.abs(ft) * 12 * denom) / denom;
    let feet = Math.floor(totalIn / 12);
    let inch = totalIn - feet * 12;
    let whole = Math.floor(inch + 1e-9);
    let frac = Math.round((inch - whole) * denom);
    if (frac === denom) { whole += 1; frac = 0; }
    if (whole === 12) { feet += 1; whole = 0; }
    let fs = '';
    if (frac) {
      let n = frac, d = denom;
      while (n % 2 === 0 && d % 2 === 0) { n /= 2; d /= 2; }
      fs = ` ${n}/${d}`;
    }
    return `${feet}'-${whole}${fs}"`;
  }

  function fmtLength(v, scale) {
    if (scale.unit === 'ft') return fmtFtIn(v);
    const dp = scale.unit === 'mm' ? 0 : 2;
    return `${v.toFixed(dp)} ${UNITS[scale.unit].label}`;
  }
  function fmtVolume(v, scale) {
    return `${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${UNITS[scale.unit].vol}`;
  }

  /** Parse a typed length such as 6", 0'-6 1/2", 4', 1.5 into the given unit. */
  function parseLength(str, unit) {
    const s = String(str == null ? '' : str).trim().replace(/[\u2032\u2019]/g, "'").replace(/[\u2033\u201d]/g, '"');
    if (!s) return NaN;
    if (!/['"]/.test(s)) {
      const v = parseFloat(s);
      return isFinite(v) ? v : NaN;
    }
    let ft = 0, inch = 0;
    const fm = /(-?\d+(?:\.\d+)?)\s*'/.exec(s);
    if (fm) ft = +fm[1];
    const rest = (fm ? s.slice(fm.index + fm[0].length) : s).replace(/^[\s-]+/, '');
    const im = /^(\d+(?:\.\d+)?)?(?:[\s-]*(\d+)\/(\d+))?\s*"/.exec(rest);
    if (im) inch = (im[1] ? +im[1] : 0) + (im[2] ? im[2] / im[3] : 0);
    const totalFt = ft + inch / 12;
    return { ft: totalFt, in: totalFt * 12, m: totalFt * 0.3048, cm: totalFt * 30.48, mm: totalFt * 304.8 }[unit || 'ft'];
  }

  function angleAt(p0, v, p2) {
    const a1 = Math.atan2(p0[1] - v[1], p0[0] - v[0]), a2 = Math.atan2(p2[1] - v[1], p2[0] - v[0]);
    let d = Math.abs(a1 - a2) * 180 / Math.PI;
    if (d > 180) d = 360 - d;
    return d;
  }

  /** Net plan area of a polygon with cutouts (page units²). */
  function netArea(a) {
    let A = Math.abs(polyArea(a.points));
    for (const h of a.holes || []) if (h.length > 2) A -= Math.abs(polyArea(h));
    return Math.max(0, A);
  }

  function fmtArea(v, scale) {
    const dp = scale.unit === 'mm' ? 0 : 2;
    return `${v.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp })} ${UNITS[scale.unit].area}`;
  }

  const MEASURE_TYPES = new Set(['length', 'polylength', 'area', 'count', 'perimeter', 'volume', 'diameter', 'angle']);

  /** Returns {value, text, raw:{length, area, count}} or null. */
  function measure(a, scale) {
    const m = measureRaw(a, scale);
    // value exactly as Bluebeam (or another program) labeled it, until the markup is reshaped
    if (m && a.importedText) m.text = a.importedText;
    return m;
  }

  function measureRaw(a, scale) {
    scale = scale || DEFAULT_SCALE;
    const k = scale.unitsPerPt;
    const p = a.points;
    switch (a.type) {
      case 'length':
      case 'polylength': {
        const L = polyLength(p) * k;
        return { text: fmtLength(L, scale), raw: { length: L }, unit: scale.unit };
      }
      case 'perimeter': {
        const L = polyLength(p, true) * k;
        return { text: fmtLength(L, scale), raw: { length: L }, unit: scale.unit };
      }
      case 'area': {
        const A = netArea(a) * k * k;
        const P = polyLength(p, true) * k;
        return { text: fmtArea(A, scale), raw: { area: A, length: P }, unit: scale.unit, perimeter: fmtLength(P, scale) };
      }
      case 'volume': {
        const A = netArea(a) * k * k;
        const P = polyLength(p, true) * k;
        const depth = +((a.style && a.style.depth) || 0);
        const V = A * depth * UNITS[scale.unit].volK;
        return {
          text: fmtVolume(V, scale), raw: { volume: V, area: A, length: P, depth }, unit: scale.unit,
          perimeter: fmtLength(P, scale), areaText: fmtArea(A, scale), depthText: fmtLength(depth, scale),
        };
      }
      case 'diameter': {
        const D = (p.length > 1 ? dist(p[0], p[1]) : 0) * k;
        const A = Math.PI * (D / 2) * (D / 2);
        return { text: `Ø ${fmtLength(D, scale)}`, raw: { length: D, area: A }, unit: scale.unit, areaText: fmtArea(A, scale) };
      }
      case 'angle': {
        const deg = p.length > 2 ? angleAt(p[0], p[1], p[2]) : 0;
        return { text: `${deg.toFixed(1)}°`, raw: { angle: deg }, unit: '°' };
      }
      case 'count':
        return { text: `${p.length}`, raw: { count: p.length }, unit: 'ea' };
      default:
        return null;
    }
  }

  /* ---------- shape ops ---------- */
  /** How far extension lines run past a pulled dimension line (PDF: the leader line extension, /LLE). */
  const leaderExt = (a) => Math.max(2, (+((a.style || {}).fontSize) || 12) * 0.3);
  /** A length's or dimension's line, pulled out by a.offset (page units) at right angles: positive is the side
   *  clockwise from its direction (PDF's leader length, /LL). Its extension lines, from the measured points (which
   *  stay where they are) to just past the pulled line, go into paths. Returns the line's two ends. */
  function pulledLine(a, paths, base, width, fs) {
    const p = a.points, q0 = p[0], q1 = p[1] || p[0];
    const L = dist(q0, q1), off = L > 0.5 ? +a.offset || 0 : 0;
    if (!off) return [q0, q1];
    const nx = -(q1[1] - q0[1]) / L, ny = (q1[0] - q0[0]) / L;
    const b0 = [q0[0] + nx * off, q0[1] + ny * off], b1 = [q1[0] + nx * off, q1[1] + ny * off];
    const e = Math.sign(off) * leaderExt(a);
    const ext = { ...base, dash: null, fill: null, width: Math.max(0.5, width * 0.6) };
    for (const [q, b] of [[q0, b0], [q1, b1]]) paths.push({ ...ext, cmds: polyCmds([q, [b[0] + nx * e, b[1] + ny * e]], false) });
    return [b0, b1];
  }
  /** How far a length's or dimension's text may slide past either end of its line (as a share of the line). */
  const labelReach = (L, str, fs) => (L > 0 ? ((textWidth(str, fs) + 8) / 2 + 6) / L : 0);
  /** Where a length's or dimension's text sits on its line: a.labelAt, from 0 (its start) to 1 (its end) — the middle
   *  unless it's been dragged — and up to just past either end, where the line runs on to it. */
  function dimLabelAt(a, b0, b1, str, fs, paths, base) {
    const L = dist(b0, b1), lim = labelReach(L, str, fs);
    const t = a.labelAt == null ? 0.5 : Math.max(-lim, Math.min(1 + lim, +a.labelAt));
    const c = [b0[0] + (b1[0] - b0[0]) * t, b0[1] + (b1[1] - b0[1]) * t];
    if (t < 0) paths.push({ ...base, fill: null, cmds: polyCmds([b0, c], false) });
    if (t > 1) paths.push({ ...base, fill: null, cmds: polyCmds([b1, c], false) });
    return c;
  }
  function label(texts, paths, cx, cy, str, size, color) {
    const w = textWidth(str, size) + 8, h = size + 5;
    paths.push({ cmds: rectCmds({ x: cx - w / 2, y: cy - h / 2, w, h }), fill: '#ffffff', fillOpacity: 0.9, stroke: color, width: 0.6, opacity: 1 });
    texts.push({ x: cx, y: cy + size * 0.35, text: str, size, color, align: 'center' });
  }

  /** Build drawing ops for a markup. ctx: {scale, preview, author} */
  /** A pen markup's strokes: its points split where each new stroke starts (a.breaks — handwriting has several). */
  function strokesOf(a) {
    const p = a.points || [];
    const b = Array.isArray(a.breaks) ? a.breaks.filter((i) => i > 0 && i < p.length).sort((x, y) => x - y) : [];
    if (!b.length) return [p];
    const out = [];
    let s = 0;
    for (const i of b) {
      if (i > s) out.push(p.slice(s, i));
      s = i;
    }
    out.push(p.slice(s));
    return out.filter((x) => x.length);
  }

  /** Highlighted words: a box of four corners for each line of them (its start's top, its end's top, its end's foot, its start's). */
  function quadsOf(a) {
    const p = a.points || [], out = [];
    for (let k = 0; k + 3 < p.length; k += 4) out.push(p.slice(k, k + 4));
    return out;
  }
  /** A markup's look, small, in the box x, y, w, h: a legend's symbol for it. */
  function symbolOps(sm, x, y, w, h, paths, opacity) {
    const st = (sm && sm.style) || {}, t = sm && sm.type;
    const stroke = st.stroke || '#e53935', wid = Math.min(3, Math.max(0.75, +st.width || 1));
    const o = (st.opacity == null ? 1 : +st.opacity) * opacity;
    const fill = st.fill || null, fo = fill ? (st.fillOpacity == null ? 0.3 : +st.fillOpacity) : 1;
    const base = { stroke, width: wid, opacity: o, fill: null, fillOpacity: 1, dash: st.dash ? [wid * 3 + 1, wid * 2 + 1] : null, cap: 'round' };
    const r = { x, y, w, h }, mid = y + h / 2;
    const LINES = new Set(['line', 'arrow', 'length', 'polylength', 'polyline', 'dimension', 'pen', 'angle', 'perimeter', 'calibrate']);
    if (t === 'highlight' || t === 'texthl') paths.push({ ...base, width: h * 0.7, opacity: Math.min(o, 0.5), dash: null, cap: 'butt', cmds: [['M', x, mid], ['L', x + w, mid]], blend: 'multiply' });
    else if (LINES.has(t)) {
      paths.push({ ...base, cmds: [['M', x, mid], ['L', x + w, mid]] });
      if (t === 'arrow' || t === 'dimension') paths.push({ ...base, dash: null, fill: stroke, fillOpacity: o, cmds: arrowCmds([x + w, mid], [x, mid], Math.max(3, h * 0.5)) });
    } else if (t === 'count' || t === 'punch' || t === 'photopin') {
      paths.push({ ...base, dash: null, fill: fill || (t === 'count' ? null : stroke), fillOpacity: fill ? fo : o, cmds: circleCmds([x + w / 2, mid], Math.min(w, h) / 2) });
    } else if (t === 'ellipse' || t === 'diameter') paths.push({ ...base, fill, fillOpacity: fo, cmds: ellipseCmds(r) });
    else if (t === 'cloud' || t === 'polycloud') paths.push({ ...base, fill, fillOpacity: fo, cmds: cloudCmds(rectPts(r), Math.max(2, h / 3)) });
    else paths.push({ ...base, fill, fillOpacity: fo, cmds: rectCmds(r) });
  }

  /** A space's name on the drawing, and what it's marked: "Boiler Room (Demo)". */
  const spaceLabel = (a) => (a.space && a.space.name ? a.space.name + (a.space.work ? ` (${a.space.work})` : '') : '');

  /* Where a space's name goes: on a tag wholly inside its outline (an L-shaped room's corner can be in the next one), as far
   * up and to the left as it fits; smaller, or on two lines, in a space too small for it. */
  /** The stretches of a level band (y0 to y1) that a polygon covers from top to bottom — or, with `any`, touches at all. */
  function bandOf(P, y0, y1, any) {
    const cuts = [];
    for (let k = 0; k < P.length; k++) {
      let a = P[k], b = P[(k + 1) % P.length];
      if (a[1] > b[1]) [a, b] = [b, a];
      if (b[1] <= y0 || a[1] >= y1) continue; // (one along the band's edge doesn't cross it)
      const at = (y) => (b[1] - a[1] < 1e-9 ? null : a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])), p = a[1] < y0 ? at(y0) : a[0], q = b[1] > y1 ? at(y1) : b[0];
      cuts.push([Math.min(p, q), Math.max(p, q)]);
    }
    cuts.sort((x, y) => x[0] - y[0]);
    const m = [];
    for (const c of cuts) {
      if (m.length && c[0] <= m[m.length - 1][1]) m[m.length - 1][1] = Math.max(m[m.length - 1][1], c[1]);
      else m.push(c.slice());
    }
    const out = any ? m.map((c) => c.slice()) : [], mid = (y0 + y1) / 2;
    for (let k = 1; k < m.length; k++) if (pointInPoly([(m[k - 1][1] + m[k][0]) / 2, mid], P)) out.push([m[k - 1][1], m[k][0]]);
    return out.sort((x, y) => x[0] - y[0]);
  }
  /** The spot for a tag w × h in an outline, clear of the others (polygons) and boxes: [x, y], or null. */
  function tagSpot(P, w, h, gap, others, boxes) {
    const b = bbox(P), H = h + gap * 2, W = w + gap * 2;
    if (b.w < W || b.h < H) return null;
    const ys = [];
    for (const q of [P, ...others]) for (const p of q) ys.push(p[1]);
    for (const r of boxes) ys.push(r.y + r.h);
    for (let k = 0, step = Math.max(h / 3, (b.h - H) / 50); b.y + k * step <= b.y + b.h - H; k++) ys.push(b.y + k * step);
    let last = NaN;
    for (const y of ys.sort((x, z) => x - z)) {
      if (y < b.y - 1e-6 || y > b.y + b.h - H + 1e-6 || y - last < 0.05) continue;
      last = y;
      let free = bandOf(P, y, y + H);
      const taken = others.flatMap((q) => bandOf(q, y, y + H, true));
      for (const r of boxes) if (r.y < y + H && r.y + r.h > y) taken.push([r.x, r.x + r.w]);
      for (const t of taken) free = free.flatMap((f) => (t[1] <= f[0] || t[0] >= f[1] ? [f] : [[f[0], t[0]], [t[1], f[1]]].filter((g) => g[1] - g[0] >= W)));
      const at = free.find((f) => f[1] - f[0] >= W - 1e-6);
      if (at) return [at[0] + gap, y + gap];
    }
    return null;
  }
  /** Its name on one line, and on two when it has more words: { lines, w } at size 1. */
  function tagLines(name) {
    const wide = (l) => Math.max(...l.map((t) => textWidth(t, 100, true))) / 100, one = { lines: [name], w: wide([name]) }, words = name.split(' ');
    let two = null;
    for (let k = 1; k < words.length; k++) {
      const lines = [words.slice(0, k).join(' '), words.slice(k).join(' ')], w = wide(lines);
      if (!two || w < two.w) two = { lines, w };
    }
    return two ? [one, two] : [one];
  }
  /** The tag of one space: { x, y, w, h, size, lines }. `others`: the spaces inside it (its name keeps out of them when there's
   *  room, or it'd read as theirs); `boxes`: the tags there already. */
  function spaceTag(a, others, boxes) {
    const name = spaceLabel(a), P = a.points;
    if (!name || !P || P.length < 3) return null;
    const full = +((a.style && a.style.fontSize) || 11), ways = tagLines(name), dim = (l, s) => ({ w: l.w * s + s * 0.7, h: s * (0.35 + 1.1 * l.lines.length) });
    const tries = [];
    if (others && others.length) tries.push([[1, 0.8], others, boxes || []]);
    if (boxes && boxes.length) tries.push([[1, 0.85, 0.7, 0.55], [], boxes]);
    tries.push([[1, 0.85, 0.7, 0.55, 0.42, 0.32, 0.24], [], []]);
    for (const [sizes, polys, taken] of tries) {
      for (const k of sizes) {
        for (const l of ways) {
          const size = full * k, d = dim(l, size), at = tagSpot(P, d.w, d.h, size * 0.3, polys, taken);
          if (at) return { x: at[0], y: at[1], ...d, size, lines: l.lines };
        }
      }
    }
    // a sliver: as small as it gets, over its middle
    const size = full * 0.24, l = ways[0], d = dim(l, size), c = centroid(P);
    return { x: c[0] - d.w / 2, y: c[1] - d.h / 2, ...d, size, lines: l.lines };
  }
  /** The tags of a sheet's spaces, none over another: id → tag. The smallest first: they've the least room to choose from. */
  function spaceTags(list) {
    const all = list.filter((a) => a.points && a.points.length > 2 && spaceLabel(a)).map((a) => ({ a, area: Math.abs(polyArea(a.points)), b: bbox(a.points) }));
    all.sort((x, y) => x.area - y.area || ((y.a.space.tier || 0) - (x.a.space.tier || 0)));
    const out = new Map(), done = [];
    for (const e of all) {
      const near = done.filter((d) => d.b.x < e.b.x + e.b.w && d.b.x + d.b.w > e.b.x && d.b.y < e.b.y + e.b.h && d.b.y + d.b.h > e.b.y);
      const tag = spaceTag(e.a, near.filter((d) => d.area < e.area * 0.98).map((d) => d.a.points), near.map((d) => d.tag));
      out.set(e.a.id, tag);
      done.push({ ...e, tag });
    }
    return out;
  }
  /** Black or white: what reads on a color. */
  function inkOn(color) {
    const m = /^#?([0-9a-f]{6})$/i.exec(color || ''), n = m ? parseInt(m[1], 16) : 0, lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255) > 0.36 ? '#1b1f24' : '#ffffff';
  }
  function shapeOps(a, ctx) {
    ctx = ctx || {};
    const s = a.style || {};
    const stroke = s.stroke || '#e53935';
    const width = s.width == null ? 2 : +s.width;
    const opacity = s.opacity == null ? 1 : +s.opacity;
    const fill = s.fill || null;
    const fillOpacity = s.fillOpacity == null ? 1 : +s.fillOpacity;
    const dash = s.dash ? [width * 4 + 2, width * 3 + 2] : null;
    const fs = +s.fontSize || 12;
    const base = { stroke: width > 0 ? stroke : null, width, opacity, fill, fillOpacity, dash, cap: 'round' };
    const paths = [], texts = [], images = [];
    const p = a.points;
    if (!p || !p.length) return { paths, texts };

    switch (a.type) {
      case 'pen':
      case 'highlight': {
        const pressure = a.type === 'pen' && s.pressure !== false && p.some((q) => q.length > 2);
        for (const sp of strokesOf(a)) {
          if (pressure) {
            const ink = inkOutline(sp, width || 1);
            if (ink.dot) paths.push({ ...base, stroke: null, width: 0, dash: null, fill: stroke, fillOpacity: opacity, cmds: ellipseCmds({ x: ink.dot[0] - ink.dot[2], y: ink.dot[1] - ink.dot[2], w: ink.dot[2] * 2, h: ink.dot[2] * 2 }) });
            else paths.push({ ...base, stroke: null, width: 0, dash: null, fill: stroke, fillOpacity: opacity, cmds: polyCmds(ink.outline, true) });
          } else if (sp.length === 1) paths.push({ ...base, fill: null, cmds: [['M', sp[0][0], sp[0][1]], ['L', sp[0][0] + 0.01, sp[0][1]]] });
          else paths.push({ ...base, fill: null, cmds: smoothCmds(sp), blend: a.type === 'highlight' ? 'multiply' : null });
        }
        break;
      }
      case 'texthl': {
        // one shape of all its lines, all drawn the same way round: where two meet it's no darker
        const cmds = [];
        for (const q of quadsOf(a)) {
          const turn = q.reduce((n, c, k) => n + c[0] * q[(k + 1) % 4][1] - q[(k + 1) % 4][0] * c[1], 0);
          cmds.push(...polyCmds(turn < 0 ? q.slice().reverse() : q, true));
        }
        paths.push({ ...base, stroke: null, width: 0, dash: null, fill: stroke, fillOpacity: opacity, cmds, blend: 'multiply' });
        break;
      }
      case 'line':
      case 'arrow': {
        paths.push({ ...base, fill: null, cmds: polyCmds(p.slice(0, 2), false) });
        if (p.length > 1 && dist(p[0], p[1]) > 1) {
          const size = Math.max(8, width * 4), [h0, h1] = headsOf(a);
          lineEnd(h1, p[1], p[0], size, base, paths);
          lineEnd(h0, p[0], p[1], size, base, paths);
        }
        break;
      }
      case 'rect':
        paths.push({ ...base, cap: 'butt', cmds: rectCmds(rectFrom(p[0], p[1] || p[0])) });
        break;
      case 'ellipse':
        paths.push({ ...base, cmds: ellipseCmds(rectFrom(p[0], p[1] || p[0])) });
        break;
      case 'cloud': {
        const r = rectFrom(p[0], p[1] || p[0]);
        const arc = s.arc || Math.max(10, 9 + width * 2.5);
        if (r.w > 1 && r.h > 1) paths.push({ ...base, cmds: cloudCmds(rectPts(r), arc) });
        break;
      }
      case 'polycloud': {
        const arc = s.arc || Math.max(10, 9 + width * 2.5);
        if (p.length > 2 && !ctx.preview) paths.push({ ...base, cmds: cloudCmds(p, arc) });
        else paths.push({ ...base, fill: null, cmds: polyCmds(p, false) });
        break;
      }
      case 'polyline':
        paths.push({ ...base, fill: null, cmds: polyCmds(p, false) });
        if (p.length > 1) {
          const size = Math.max(8, width * 4), [h0, h1] = headsOf(a), n = p.length;
          lineEnd(h0, p[0], p[1], size, base, paths);
          lineEnd(h1, p[n - 1], p[n - 2], size, base, paths);
        }
        break;
      case 'polygon':
        paths.push({ ...base, cmds: polyCmds(p, !ctx.preview) });
        break;
      case 'text': {
        const r = rectFrom(p[0], p[1] || p[0]);
        if (fill || width > 0) paths.push({ ...base, cap: 'butt', cmds: rectCmds(r) });
        const lines = wrapText(a.text, fs, Math.max(10, r.w - 8), s.bold, s.italic, s.font), al = alignOf(s);
        lines.forEach((ln, i) => texts.push({ x: alignX(r, al), y: r.y + 4 + fs * 0.9 + i * fs * 1.2, text: ln, size: fs, color: s.textColor || stroke, opacity, ...faceOf(s), ...(al ? { align: al } : {}) }));
        break;
      }
      case 'callout': {
        const tip = p[0], r = rectFrom(p[1], p[2] || p[1]);
        const anchors = [[r.x, r.y + r.h / 2], [r.x + r.w, r.y + r.h / 2], [r.x + r.w / 2, r.y], [r.x + r.w / 2, r.y + r.h]];
        let best = anchors[0];
        for (const an of anchors) if (dist(an, tip) < dist(best, tip)) best = an;
        const lw = Math.max(width, 0.75);
        paths.push({ ...base, width: lw, stroke, fill: null, cmds: polyCmds([best, tip], false) });
        paths.push({ ...base, width: lw, stroke, dash: null, fill: stroke, fillOpacity: opacity, cmds: arrowCmds(tip, best, Math.max(7, lw * 4)) });
        paths.push({ ...base, width: lw, stroke, fill: fill || '#ffffff', cap: 'butt', cmds: rectCmds(r) });
        const lines = wrapText(a.text, fs, Math.max(10, r.w - 8), s.bold, s.italic, s.font), al = alignOf(s);
        lines.forEach((ln, i) => texts.push({ x: alignX(r, al), y: r.y + 4 + fs * 0.9 + i * fs * 1.2, text: ln, size: fs, color: s.textColor || stroke, opacity, ...faceOf(s), ...(al ? { align: al } : {}) }));
        break;
      }
      case 'stamp': {
        const r = rectFrom(p[0], p[1] || p[0]);
        if (a.stamp) {
          stampOps(a, r, s, paths, texts, images); // a designed one (the Stamps list, the Stamp Studio)
          break;
        }
        paths.push({ ...base, dash: null, cap: 'butt', fill: fill, cmds: rectCmds(r) });
        const ins = Math.max(2, width * 1.5);
        paths.push({ ...base, dash: null, cap: 'butt', fill: null, width: Math.max(0.5, width / 2), cmds: rectCmds({ x: r.x + ins, y: r.y + ins, w: r.w - ins * 2, h: r.h - ins * 2 }) });
        const sub = a.subtext;
        const main = String(a.text || 'STAMP').toUpperCase();
        const mainY = sub ? r.y + r.h * 0.55 : r.y + r.h / 2 + fs * 0.35;
        texts.push({ x: r.x + r.w / 2, y: mainY, text: main, size: fs, color: stroke, bold: true, align: 'center', opacity });
        if (sub) texts.push({ x: r.x + r.w / 2, y: r.y + r.h * 0.55 + fs * 0.6, text: sub, size: Math.max(6, fs * 0.42), color: stroke, align: 'center', opacity });
        break;
      }
      case 'legend': {
        // Bluebeam's legend: the markups on the sheet (or in the set) by kind — each with its symbol, how many
        // and how much — in a box whose top-left corner is the markup's point
        const lg = a.legend || {}, rows = lg.rows || [];
        const showN = lg.count !== false, showQ = lg.qty !== false && rows.some((r) => r.q);
        const title = lg.title == null ? 'Legend' : String(lg.title);
        const ink = '#212121', fsH = fs * 0.85;
        const pad = fs * 0.7, rowH = fs * 1.75, symW = fs * 1.8, symH = fs * 1.05, gap = fs * 0.9;
        const nameW = Math.max(fs * 6, textWidth(title, fs * 1.2, true), ...rows.map((r) => textWidth(r.name, fs)));
        const nW = showN ? Math.max(textWidth('Count', fsH, true), ...rows.map((r) => textWidth(String(r.n), fs))) : 0;
        const qW = showQ ? Math.max(textWidth('Quantity', fsH, true), ...rows.map((r) => (r.q ? textWidth(r.q, fs) : 0))) : 0;
        const x0 = p[0][0], y0 = p[0][1];
        const w = pad + symW + gap + nameW + (nW ? gap + nW : 0) + (qW ? gap * 1.5 + qW : 0) + pad;
        const headH = fs * 2.2, colH = nW || qW ? fs * 1.45 : 0;
        const h = headH + colH + Math.max(1, rows.length) * rowH + pad * 0.5;
        paths.push({ ...base, dash: null, cap: 'butt', fill: fill || '#ffffff', fillOpacity: fill ? fillOpacity : 0.94, cmds: rectCmds({ x: x0, y: y0, w, h }) });
        texts.push({ x: x0 + pad, y: y0 + fs * 1.5, text: title, size: fs * 1.2, color: stroke, bold: true, opacity });
        paths.push({ ...base, dash: null, fill: null, width: Math.max(0.5, width * 0.75), cmds: [['M', x0, y0 + headH], ['L', x0 + w, y0 + headH]] });
        const xN = x0 + pad + symW + gap + nameW + gap, xQ = xN + (nW ? nW : -gap) + gap * 1.5;
        const right = (str, size, x1, y, bold) => texts.push({ x: x1 - textWidth(str, size, bold), y, text: str, size, color: ink, bold, opacity });
        let y = y0 + headH;
        if (colH) {
          if (nW) right('Count', fsH, xN + nW, y + fs * 1.05, true);
          if (qW) right('Quantity', fsH, xQ + qW, y + fs * 1.05, true);
          y += colH;
        }
        if (!rows.length) texts.push({ x: x0 + pad, y: y + rowH * 0.62, text: 'No markups yet', size: fs, color: ink, italic: true, opacity: opacity * 0.6 });
        for (const r of rows) {
          symbolOps(r.sample, x0 + pad, y + (rowH - symH) / 2, symW, symH, paths, opacity);
          const ty = y + rowH / 2 + fs * 0.35;
          texts.push({ x: x0 + pad + symW + gap, y: ty, text: r.name, size: fs, color: ink, opacity });
          if (nW) right(String(r.n), fs, xN + nW, ty);
          if (qW && r.q) right(r.q, fs, xQ + qW, ty);
          y += rowH;
        }
        break;
      }
      case 'space': {
        // a named space (floor, unit, room…): light fill, dashed outline, its name on a tag inside it
        if (p.length < 3) {
          if (p.length === 2) paths.push({ ...base, fill: null, cmds: polyCmds(p, false) }); // still drawing
          break;
        }
        paths.push({ ...base, cap: 'butt', fill: fill, fillOpacity, cmds: polyCmds(p, true) });
        const t = ctx.tag || spaceTag(a);
        if (t) {
          paths.push({ tag: true, stroke: '#ffffff', width: t.size * 0.09, opacity: 0.9, fill: stroke, fillOpacity: 1, dash: null, cap: 'butt', cmds: roundRectCmds({ x: t.x, y: t.y, w: t.w, h: t.h }, t.size * 0.25) });
          t.lines.forEach((text, k) => texts.push({ x: t.x + t.size * 0.35, y: t.y + t.size * (1.03 + 1.1 * k), text, size: t.size, color: inkOn(stroke), bold: true, opacity: 1 }));
        }
        break;
      }
      case 'link': {
        // a link to another sheet (Auto Sheets, or drawn with the Link tool): a faint box over the callout
        const r = rectFrom(p[0], p[1] || p[0]);
        paths.push({ stroke: s.stroke || '#1565c0', width: s.width == null ? 0.6 : +s.width, opacity: s.opacity == null ? 0.85 : opacity, fill: s.fill || '#2196f3', fillOpacity: s.fillOpacity == null ? 0.12 : fillOpacity, dash: null, cap: 'butt', cmds: rectCmds(r) });
        break;
      }
      case 'viewport': {
        // a detail drawn at its own scale (Bluebeam's viewport): a dashed frame, its name and scale on a tab
        const r = rectFrom(p[0], p[1] || p[0]);
        paths.push({ ...base, fill: null, cap: 'butt', cmds: rectCmds(r) });
        if (ctx.preview || r.w < 2 || r.h < 2) break;
        const v = a.vp || {};
        const label = [v.name || 'Viewport', (v.scale && v.scale.name) || ''].filter(Boolean).join(' · ');
        const tw = textWidth(label, fs, true) + fs * 0.9, th = fs * 1.5;
        paths.push({ stroke: null, width: 0, opacity, fill: stroke, fillOpacity: 0.92 * opacity, dash: null, cap: 'butt', cmds: rectCmds({ x: r.x, y: r.y, w: tw, h: th }) });
        texts.push({ x: r.x + fs * 0.45, y: r.y + fs * 1.06, text: label, size: fs, color: '#ffffff', bold: true, opacity: 1 });
        break;
      }
      case 'punch': {
        // punch list pin: a disc in the item's status colour with its number
        const c = p[0];
        const r = Math.max(4, fs * 0.8);
        const col = PUNCH_COLORS[(a.punch && a.punch.status) || 'Open'] || stroke;
        paths.push({ stroke: col, width: Math.max(0.75, r * 0.08), opacity, fill: '#ffffff', fillOpacity: opacity, dash: null, cap: 'round', cmds: circleCmds(c, r * 1.18) });
        paths.push({ stroke: null, width: 0, opacity, fill: col, fillOpacity: opacity, cmds: circleCmds(c, r) });
        const no = String((a.punch && a.punch.no) || '?');
        texts.push({ x: c[0], y: c[1] + r * 0.36, text: no, size: r * (no.length > 2 ? 0.78 : 1), color: '#ffffff', bold: true, align: 'center', opacity });
        break;
      }
      case 'photopin': {
        // photos taken at a spot: a pin (its point on the spot) with a camera, and how many there are
        const c = p[0], R = Math.max(4, fs * 0.8), hc = [c[0], c[1] - R * 2];
        const n = (a.photos || []).length;
        // the pin: its head, and its sides down to the point (tangent to the head)
        const head = [];
        for (let k = 0; k <= 16; k++) {
          const t = ((30 - (240 * k) / 16) * Math.PI) / 180;
          head.push([hc[0] + R * Math.cos(t), hc[1] + R * Math.sin(t)]);
        }
        paths.push({ stroke: '#ffffff', width: R * 0.16, opacity, fill: stroke, fillOpacity: opacity, dash: null, cap: 'round', cmds: polyCmds([c, ...head], true) });
        // a camera on it
        const wb = R * 1.16, hb = R * 0.74, bx = hc[0] - wb / 2, by = hc[1] - hb / 2 + R * 0.1;
        paths.push({ stroke: null, width: 0, opacity, fill: '#ffffff', fillOpacity: opacity, cmds: rectCmds({ x: bx, y: by, w: wb, h: hb }) });
        paths.push({ stroke: null, width: 0, opacity, fill: '#ffffff', fillOpacity: opacity, cmds: rectCmds({ x: hc[0] - R * 0.26, y: by - R * 0.18, w: R * 0.44, h: R * 0.2 }) });
        paths.push({ stroke: null, width: 0, opacity, fill: stroke, fillOpacity: opacity, cmds: circleCmds([hc[0], by + hb / 2], R * 0.25) });
        // how many photos (when more than one)
        if (n > 1) {
          const br = R * 0.56, bc = [hc[0] + R * 0.86, hc[1] - R * 0.86], t = String(n), ts = br * (t.length > 1 ? 1.05 : 1.3);
          paths.push({ stroke, width: R * 0.1, opacity, fill: '#ffffff', fillOpacity: opacity, dash: null, cap: 'round', cmds: circleCmds(bc, br) });
          texts.push({ x: bc[0], y: bc[1] + ts * 0.36, text: t, size: ts, color: stroke, bold: true, align: 'center', opacity });
        }
        break;
      }
      case 'image': {
        // a photo placed on the drawing; the picture itself is drawn by the viewer/exporter
        const r = rectFrom(p[0], p[1] || p[0]);
        paths.push({ ...base, fill: null, cap: 'butt', cmds: rectCmds(r) });
        break;
      }
      case 'attachment': {
        const r = rectFrom(p[0], p[1] || p[0]);
        paths.push(...attachmentIcon(r, stroke, opacity, /^image\//.test(a.mime || '')));
        break;
      }
      case 'dimension': {
        // Dimension line with arrows at both ends and a value you type (not measured); pulled out, extension
        // lines lead back to the points it's pinned to.
        const [a0, a1] = pulledLine(a, paths, base, width, fs);
        paths.push({ ...base, fill: null, cmds: polyCmds([a0, a1], false) });
        if (dist(a0, a1) > 1) {
          const size = Math.max(7, width * 4), [h0, h1] = headsOf(a);
          lineEnd(h1, a1, a0, size, base, paths);
          lineEnd(h0, a0, a1, size, base, paths);
        }
        const txt = String(a.text || '').trim();
        if (txt) {
          const c = dimLabelAt(a, a0, a1, txt, fs, paths, base);
          label(texts, paths, c[0], c[1], txt, fs, stroke);
        }
        break;
      }
      case 'length': {
        // what was measured stays pinned (p[0], p[1]); the dimension line may be pulled out from it
        const [a0, a1] = pulledLine(a, paths, base, width, fs);
        paths.push({ ...base, fill: null, cmds: polyCmds([a0, a1], false) });
        const L = dist(a0, a1);
        if (L > 0.5) {
          const ux = (a1[0] - a0[0]) / L, uy = (a1[1] - a0[1]) / L, t = Math.max(5, width * 3);
          for (const q of [a0, a1]) paths.push({ ...base, dash: null, fill: null, cmds: polyCmds([[q[0] - uy * t, q[1] + ux * t], [q[0] + uy * t, q[1] - ux * t]], false) });
          const m = measure(a, ctx.scale);
          const c = dimLabelAt(a, a0, a1, m.text, fs, paths, base);
          label(texts, paths, c[0], c[1], m.text, fs, stroke);
        }
        break;
      }
      case 'polylength': {
        paths.push({ ...base, fill: null, cmds: polyCmds(p, false) });
        for (const q of p) paths.push({ ...base, dash: null, fill: stroke, fillOpacity: 1, cmds: circleCmds(q, Math.max(1.5, width)) });
        if (p.length > 1) {
          const m = measure(a, ctx.scale);
          const q = p[p.length - 1];
          label(texts, paths, q[0], q[1] - fs * 1.4, m.text, fs, stroke);
        }
        break;
      }
      case 'perimeter':
      case 'volume':
      case 'area': {
        const closed = !ctx.preview;
        const cmds = polyCmds(p, closed);
        if (closed && a.type !== 'perimeter') {
          // cutouts: wind opposite to the outline so non-zero fill leaves holes
          const outer = Math.sign(polyArea(p));
          for (const h of a.holes || []) {
            if (h.length < 3) continue;
            cmds.push(...polyCmds(Math.sign(polyArea(h)) === outer ? h.slice().reverse() : h, true));
          }
        }
        paths.push({ ...base, fill: a.type === 'perimeter' ? null : fill, cmds });
        if (p.length > 2) {
          const m = measure(a, ctx.scale);
          const c = centroid(p);
          label(texts, paths, c[0], c[1], m.text, fs, stroke);
        }
        break;
      }
      case 'diameter': {
        const a0 = p[0], a1 = p[1] || p[0];
        const c = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2], r = dist(a0, a1) / 2;
        if (r > 0.5) {
          paths.push({ ...base, cmds: ellipseCmds({ x: c[0] - r, y: c[1] - r, w: r * 2, h: r * 2 }) });
          paths.push({ ...base, fill: null, dash: [4, 3], width: Math.max(0.5, width * 0.6), cmds: polyCmds([a0, a1], false) });
          const m = measure(a, ctx.scale);
          label(texts, paths, c[0], c[1], m.text, fs, stroke);
        }
        break;
      }
      case 'angle': {
        paths.push({ ...base, fill: null, cmds: polyCmds(p.slice(0, 3), false) });
        if (p.length > 2 && dist(p[0], p[1]) > 1 && dist(p[2], p[1]) > 1) {
          const v = p[1];
          const rad = Math.min(24, dist(p[0], v) * 0.4, dist(p[2], v) * 0.4);
          let a1 = Math.atan2(p[0][1] - v[1], p[0][0] - v[0]), a2 = Math.atan2(p[2][1] - v[1], p[2][0] - v[0]);
          let d = a2 - a1;
          while (d > Math.PI) d -= 2 * Math.PI;
          while (d < -Math.PI) d += 2 * Math.PI;
          const arc = [];
          for (let i = 0; i <= 16; i++) arc.push([v[0] + rad * Math.cos(a1 + (d * i) / 16), v[1] + rad * Math.sin(a1 + (d * i) / 16)]);
          paths.push({ ...base, fill: null, dash: null, width: Math.max(0.5, width * 0.75), cmds: polyCmds(arc, false) });
          const mid = a1 + d / 2;
          const m = measure(a, ctx.scale);
          label(texts, paths, v[0] + (rad + fs * 1.6) * Math.cos(mid), v[1] + (rad + fs * 1.6) * Math.sin(mid), m.text, fs, stroke);
        }
        break;
      }
      case 'count': {
        const rad = Math.max(4, fs * 0.5);
        p.forEach((q, i) => {
          paths.push({ ...base, dash: null, fill: fill || stroke, fillOpacity: fill ? fillOpacity : 0.25, cmds: circleCmds(q, rad) });
          texts.push({ x: q[0], y: q[1] + rad * 0.35, text: String(i + 1), size: rad * 0.95, color: stroke, bold: true, align: 'center', opacity });
        });
        break;
      }
      case 'calibrate': {
        paths.push({ stroke: '#ff6d00', width: 1.5, opacity: 1, dash: [6, 4], cmds: polyCmds(p.slice(0, 2), false) });
        break;
      }
    }
    if (a.seq) seqTag(a, s, paths, texts);
    return images.length ? { paths, texts, images } : { paths, texts };
  }
  /** A text box's alignment ('' left, 'center', 'right') and where its lines start (or end, or center). */
  const alignOf = (s) => (s && (s.align === 'center' || s.align === 'right') ? s.align : '');
  const alignX = (r, al) => (al === 'center' ? r.x + r.w / 2 : al === 'right' ? r.x + r.w - 4 : r.x + 4);
  /** Where a text op starts, for its alignment. */
  const textX0 = (t, w) => (t.align === 'center' ? t.x - w / 2 : t.align === 'right' ? t.x - w : t.x);

  /** Bounding box of a markup in page space (includes stroke). */
  function markupBBox(a, ctx) {
    const ops = shapeOps(a, ctx);
    const pts = [];
    for (const pth of ops.paths) for (const line of flatten(pth.cmds)) pts.push(...line);
    for (const t of ops.texts) {
      const w = textWidth(t.text, t.size, t.bold, t.italic, t.font);
      const x0 = textX0(t, w);
      pts.push([x0, t.y - t.size], [x0 + w, t.y + t.size * 0.3]);
    }
    if (!pts.length) pts.push(...a.points);
    const b = bbox(pts);
    const pad = ((a.style && +a.style.width) || 1) / 2;
    return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
  }

  const BOX_TYPES = new Set(['text', 'callout', 'stamp', 'count', 'image', 'attachment', 'punch', 'legend', 'link']);
  /** Punch item status colours (pins, list, Excel). */
  const PUNCH_COLORS = { Open: '#d32f2f', 'Ready for review': '#ef6c00', Closed: '#2e7d32' };

  /** Hit test in page space; tol in page units. */
  function hitTest(a, pt, tol, ctx, ops, bb) {
    ops = ops || shapeOps(a, ctx);
    bb = bb || markupBBox(a, ctx);
    if (pt[0] < bb.x - tol || pt[0] > bb.x + bb.w + tol || pt[1] < bb.y - tol || pt[1] > bb.y + bb.h + tol) return false;
    if (BOX_TYPES.has(a.type)) {
      if (a.type !== 'callout') return true;
    }
    for (const pth of ops.paths) {
      const lines = flatten(pth.cmds);
      for (const line of lines) {
        const extra = (pth.width || 0) / 2;
        for (let i = 1; i < line.length; i++) if (distToSeg(pt, line[i - 1], line[i]) <= tol + extra) return true;
        if (pth.fill && line.length > 2 && pointInPoly(pt, line)) return true;
      }
    }
    for (const t of ops.texts) {
      const w = textWidth(t.text, t.size, t.bold, t.italic, t.font);
      const x0 = textX0(t, w);
      if (pt[0] >= x0 && pt[0] <= x0 + w && pt[1] >= t.y - t.size && pt[1] <= t.y + t.size * 0.3) return true;
    }
    return false;
  }

  function cmdsToD(cmds, tf) {
    const f = (n) => (Math.round(n * 1000) / 1000).toString();
    const T = tf || ((x, y) => [x, y]);
    let d = '';
    for (const c of cmds) {
      if (c[0] === 'Z') d += 'Z';
      else if (c[0] === 'C') {
        const a = T(c[1], c[2]), b = T(c[3], c[4]), e = T(c[5], c[6]);
        d += `C${f(a[0])} ${f(a[1])} ${f(b[0])} ${f(b[1])} ${f(e[0])} ${f(e[1])}`;
      } else {
        const a = T(c[1], c[2]);
        d += `${c[0]}${f(a[0])} ${f(a[1])}`;
      }
    }
    return d;
  }

  const median = (a) => {
    const v = a.slice().sort((x, y) => x - y);
    return v.length ? v[Math.floor((v.length - 1) / 2)] : 0;
  };

  /** Handwriting tidied, in its own hand: each word set on the line it's written on and straightened, its size evened a
   *  little with the others', the gaps between words evened, and the lines started at one margin. Its letters' shapes
   *  are its own. Strokes: arrays of [x, y] (or [x, y, pressure]); the same strokes come back, moved.
   *  On the pad the lines are ruled, L apart (y down): a line's words go on its rule. Written freehand (opts.lines: the
   *  line of each stroke, from inkLines; L its size as a pad's pitch), the first line stays where its first word stands
   *  and the lines after it are evened apart. */
  function tidyInk(strokes, L, opts) {
    const free = !!(opts && opts.lines);
    const out = strokes.map((s) => s.slice());
    if (!(L > 0)) return out;
    const items = strokes.map((s, k) => ({ k, s, b: bbox(s) })).filter((it) => it.s.length);
    if (!items.length) return out;
    const med = median;
    // its lines: the ruled line under each stroke's upper part (a descender's lower); its words: strokes close together
    const lines = new Map();
    for (const it of items) {
      if (free && opts.lines[it.k] < 0) continue; // not writing (a circle round something, an arrow): as drawn
      const n = free ? opts.lines[it.k] || 0 : Math.max(0, Math.floor((it.b.y + it.b.h * 0.35) / L));
      if (!lines.has(n)) lines.set(n, []);
      lines.get(n).push(it);
    }
    const byLine = [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([n, its]) => {
      its.sort((a, b) => a.b.x - b.b.x);
      const ws = [];
      for (const it of its) {
        const w = ws[ws.length - 1];
        if (w && it.b.x <= w.x1 + L * 0.28) {
          w.items.push(it);
          w.x1 = Math.max(w.x1, it.b.x + it.b.w);
        } else ws.push({ items: [it], x0: it.b.x, x1: it.b.x + it.b.w });
      }
      return { n, ws };
    });
    if (!byLine.length) return out;
    // each word: where it stands — the lowest point of each slice across it; where its letters touch the line, the
    // slices lower than those beside them (a round letter's sides aren't; a descender's is lower: not counted) —, the
    // slope those run at, and its height over them
    const sw = L * 0.18;
    for (const { ws } of byLine) {
      for (const w of ws) {
        const sl = new Map();
        for (const it of w.items) {
          for (const [x, y] of it.s) {
            const k = Math.floor((x - w.x0) / sw), v = sl.get(k);
            if (!v) sl.set(k, { k, x, lo: y, top: y });
            else {
              if (y > v.lo) {
                v.lo = y;
                v.x = x;
              }
              if (y < v.top) v.top = y;
            }
          }
        }
        const P = [...sl.values()].sort((a, b) => a.k - b.k);
        // the slope points run at (the median of the slopes between them), if there are enough of them, spread out
        const fit = (Q, n) => {
          if (Q.length < n || Q[Q.length - 1].x - Q[0].x < L * 0.8) return null;
          const ss = [];
          for (let a = 0; a < Q.length; a++) for (let b = a + 1; b < Q.length; b++) if (Math.abs(Q[b].x - Q[a].x) >= sw) ss.push((Q[b].lo - Q[a].lo) / (Q[b].x - Q[a].x));
          return ss.length ? Math.max(-0.27, Math.min(0.27, med(ss))) : null;
        };
        // where its letters touch the line, along a slope: the slices lower than those beside them
        const touch = (m) => P.filter((q, i) => {
          const r = (v) => v.lo - m * (v.x - w.x0), rq = r(q);
          return !((i && P[i - 1].k === q.k - 1 && r(P[i - 1]) > rq) || (i < P.length - 1 && P[i + 1].k === q.k + 1 && r(P[i + 1]) > rq));
        });
        // the slope of all its lowest points first, then (twice) of where its letters touch the line along it
        let slope = fit(P, 4) || 0, sure = null;
        for (let n = 0; n < 2; n++) {
          sure = fit(touch(slope), 3);
          slope = sure || 0;
        }
        Object.assign(w, { P, touch, slope: sure });
      }
      // a word too short to tell (too few places its letters touch the line): tilted as its line's longer words are
      const known = ws.filter((w) => w.slope != null).map((w) => w.slope), ls = known.length ? med(known) : 0;
      for (const w of ws) {
        if (w.slope == null) w.slope = ls;
        const { P } = w, slope = w.slope, C = w.touch(slope);
        const res = (C.length ? C : P).map((q) => q.lo - slope * (q.x - w.x0)).sort((a, b) => a - b);
        w.base = res[Math.floor((res.length - 1) * 0.4)];
        w.h = med(P.map((q) => w.base + slope * (q.x - w.x0) - q.top).filter((h) => h > L * 0.05));
        w.big = P.length >= 5 && w.x1 - w.x0 >= L * 0.9 && w.h > 0;
      }
    }
    // the size most words are written at (each a little nearer it); the gap between words, evened (a wide one — a column
    // — kept); the margin the first line starts at (a line started near it starts there too)
    const T = med(byLine.flatMap((l) => l.ws).filter((w) => w.big).map((w) => w.h));
    const gaps = byLine.flatMap(({ ws }) => ws.slice(1).map((w, k) => w.x0 - ws[k].x1));
    const gap = Math.max(L * 0.3, Math.min(L * 0.55, gaps.length ? med(gaps) : L * 0.4));
    const margin = Math.min(...byLine.map((l) => l.ws[0].x0));
    // where each line's words go: its ruled line; freehand, the first line where it was written, the others evened
    // apart (a much wider space — a new paragraph — kept)
    const at = byLine.map((l) => (l.n + 1) * L);
    if (free) {
      const firsts = byLine.map((l) => l.ws[0].base), ds = firsts.slice(1).map((y, k) => y - firsts[k]), P = med(ds);
      at[0] = firsts[0];
      ds.forEach((d, k) => (at[k + 1] = at[k] + (d > P * 1.8 || d < P * 0.5 ? d : P)));
    }
    byLine.forEach(({ ws }, li) => {
      let x = ws[0].x0 - margin <= L * 0.6 ? margin : ws[0].x0, right = x;
      ws.forEach((w, k) => {
        if (k) {
          const gk = w.x0 - ws[k - 1].x1;
          x = right + (gk > L * 1.2 ? gk : gap);
        }
        const f = w.big && T ? Math.max(0.82, Math.min(1.22, T / w.h)) : 1;
        const th = -Math.atan(w.slope), c = Math.cos(th), s = Math.sin(th), ax = w.x0, ay = w.base, by = at[li];
        right = x;
        for (const it of w.items) {
          out[it.k] = it.s.map((p) => {
            const dx = p[0] - ax, dy = p[1] - ay, q = [x + (dx * c - dy * s) * f, by + (dx * s + dy * c) * f];
            if (p.length > 2) q.push(p[2]); // its pressure
            if (q[0] > right) right = q[0];
            return q;
          });
        }
      });
    });
    return out;
  }

  /** Handwriting written freehand (no ruled lines under it): the line each stroke is on — each stroke chained to the one
   *  before it along its line at about the same height, so a sloping line is followed; a dot, a bar or a speck goes with
   *  the letter it's over, under or beside; a shape that isn't writing (a circle round something, an arrow, a long line)
   *  on none (-1) — and the size it's written at, as a pad's line pitch L (for tidyInk). */
  function inkLines(strokes) {
    const lines = strokes.map(() => 0);
    const its = strokes.map((s, k) => ({ k, b: bbox(s) })).filter((it) => strokes[it.k].length);
    if (!its.length) return { lines, L: 0 };
    const H = its.map((it) => it.b.h).sort((x, y) => x - y), hMax = H[Math.floor((H.length - 1) * 0.9)];
    let main = its.filter((it) => it.b.h > 0 && it.b.h >= hMax * 0.3).sort((a, b) => a.b.x - b.b.x);
    const s = main.length ? median(main.map((it) => it.b.h)) : Math.max(hMax, its.reduce((m, it) => Math.max(m, it.b.w), 0), 1);
    const run = (st) => st.reduce((m, q, i) => m + (i ? Math.hypot(q[0] - st[i - 1][0], q[1] - st[i - 1][1]) : 0), 0);
    const shape = new Set(its.filter((it) => it.b.h > s * 3.5 || run(strokes[it.k]) > s * 25).map((it) => it.k));
    shape.forEach((k) => (lines[k] = -1));
    main = main.filter((it) => !shape.has(it.k));
    const cy = (it) => it.b.y + it.b.h / 2;
    const up = new Map(main.map((it) => [it, it]));
    const root = (it) => {
      while (up.get(it) !== it) it = up.get(it);
      return it;
    };
    // along each line: the nearest stroke before it at about its height, not too far back
    main.forEach((A, i) => {
      let best = null, bc = Infinity;
      for (let j = i - 1; j >= 0; j--) {
        const B = main[j], gap = A.b.x - (B.b.x + B.b.w), dy = Math.abs(cy(A) - cy(B));
        const ov = Math.min(A.b.y + A.b.h, B.b.y + B.b.h) - Math.max(A.b.y, B.b.y);
        if (gap > s * 2.5 || dy > s * 0.75 || ov < Math.min(A.b.h, B.b.h) * 0.25) continue;
        const c = dy + Math.max(0, gap) * 0.3;
        if (c < bc) {
          bc = c;
          best = B;
        }
      }
      if (best) {
        const ra = root(A), rb = root(best);
        if (ra !== rb) up.set(ra, rb);
      }
    });
    // the parts of one line further apart (a wide gap): one line, if at its height
    const groups = new Map();
    for (const it of main) {
      const r = root(it);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(it);
    }
    let G = [...groups.values()].map((g) => ({ its: g, x0: g[0].b.x, x1: Math.max(...g.map((it) => it.b.x + it.b.w)), first: g[0], last: g.reduce((m, it) => (it.b.x + it.b.w > m.b.x + m.b.w ? it : m), g[0]) }));
    for (let joined = true; joined; ) {
      joined = false;
      G.sort((a, b) => a.x0 - b.x0);
      for (let i = 0; i < G.length && !joined; i++) {
        for (let j = i + 1; j < G.length && !joined; j++) {
          const A = G[i], B = G[j];
          if (B.x0 < A.x1 - s * 0.5 || Math.abs(cy(B.first) - cy(A.last)) > s * 0.6) continue;
          A.its.push(...B.its);
          A.x1 = Math.max(A.x1, B.x1);
          if (B.x1 >= A.x1) A.last = B.last;
          G.splice(j, 1);
          joined = true;
        }
      }
    }
    // top to bottom
    G.sort((a, b) => median(a.its.map(cy)) - median(b.its.map(cy)));
    G.forEach((g, n) => g.its.forEach((it) => (lines[it.k] = n)));
    // the rest (dots, bars, specks): with the letter they're over (an i's dot) — rather than the one they're under —,
    // or beside (a full stop)
    const inMain = new Set(main.map((it) => it.k));
    for (const t of its) {
      if (inMain.has(t.k) || shape.has(t.k) || !main.length) continue;
      const tx = t.b.x + t.b.w / 2, ty = cy(t);
      let best = null, bc = Infinity;
      for (const m of main) {
        const dx = Math.max(0, m.b.x - tx, tx - (m.b.x + m.b.w));
        const dy = ty < m.b.y ? (m.b.y - ty) * 0.7 : ty > m.b.y + m.b.h ? (ty - m.b.y - m.b.h) * 1.3 : 0;
        const c = dy + dx * 0.5;
        if (c < bc) {
          bc = c;
          best = m;
        }
      }
      lines[t.k] = lines[best.k];
    }
    return { lines, L: s / 0.55 };
  }

  const TYPE_NAMES = {
    pen: 'Pen', highlight: 'Highlight', texthl: 'Highlight Text', line: 'Line', arrow: 'Arrow', rect: 'Rectangle', ellipse: 'Ellipse',
    cloud: 'Cloud', polycloud: 'Cloud+', polyline: 'Polyline', polygon: 'Polygon', text: 'Text Box',
    callout: 'Callout', stamp: 'Stamp', length: 'Length', polylength: 'Polylength', perimeter: 'Perimeter',
    area: 'Area', count: 'Count', volume: 'Volume', diameter: 'Diameter', angle: 'Angle', dimension: 'Dimension',
    image: 'Photo', attachment: 'Attachment', punch: 'Punch', photopin: 'Photo Pin', space: 'Space', viewport: 'Viewport', legend: 'Legend', link: 'Link',
  };

  PE.geo = {
    dist, bbox, rectFrom, polyLength, polyArea, centroid, distToSeg, pointInPoly, textWidth, wrapText, simplify, strokesOf, quadsOf, fontCss, faceOf, tidyInk, inkLines,
    shapeOps, spaceLabel, spaceTag, spaceTags, markupBBox, hitTest, cmdsToD, flatten, measure, attachmentIcon, leaderExt, labelReach, PUNCH_COLORS, fmtLength, fmtArea, fmtVolume, fmtFtIn, parseLength, netArea,
    UNITS, SCALE_PRESETS, DEFAULT_SCALE, MEASURE_TYPES, TYPE_NAMES, stampLayout, STAMP_SIZES, headsOf, END_TYPES, HEADS, NO_SEQ, textX0,
  };
})();
