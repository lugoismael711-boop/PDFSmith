/* PDFSmith — SketchUp models (.skp): read by js/skp-worker.js beside the app, and shown in 3D here, on this device.
 * PE.skp.View draws one (WebGL): turn it, move, zoom, its scenes and tags, cut it open, measure between two points, and
 * make a picture of any size of what's on screen, for a sheet. The window round it is in js/app.js. Inches, Z up. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const RAD = Math.PI / 180, { min, max, abs, sin, cos, tan, hypot, PI } = Math;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const put = (m, i, x, y, z) => [m[i] * x + m[i + 1] * y + m[i + 2] * z + m[i + 3], m[i + 4] * x + m[i + 5] * y + m[i + 6] * z + m[i + 7], m[i + 8] * x + m[i + 9] * y + m[i + 10] * z + m[i + 11]];

  const isSkp = (name, bytes) => /\.skp$/i.test(name || '') || (!!bytes && /S\0?k\0?e\0?t\0?c\0?h\0?U\0?p/.test(String.fromCharCode(...bytes.slice(0, 40))));
  /** What's in the file, ready to draw. */
  function read(bytes) {
    return new Promise((res, rej) => {
      const w = new Worker(new URL('js/skp-worker.js', location.href)), end = (f, v) => { w.terminate(); f(v); };
      w.onmessage = ({ data: m }) => (m.err ? end(rej, new Error(m.err)) : end(res, m.r));
      w.onerror = (e) => {
        if (e.preventDefault) e.preventDefault();
        end(rej, new Error(e.message || 'the SketchUp reader stopped'));
      };
      const b = bytes.slice().buffer;
      w.postMessage({ bytes: b }, [b]);
    });
  }

  const VS = `#version 300 es
    layout(location=0) in vec3 pos; layout(location=1) in vec4 nor; layout(location=2) in vec2 uv;
    layout(location=3) in vec4 m0; layout(location=4) in vec4 m1; layout(location=5) in vec4 m2;
    uniform mat4 clip; uniform vec3 push; uniform float seg;
    out vec3 vN; out vec2 vT; out vec3 vP; out float vA; flat out float vS;
    void main() {
      vec4 p = vec4(pos, 1.0);
      vP = vec3(dot(m0, p), dot(m1, p), dot(m2, p));
      vec3 a = m0.xyz, b = m1.xyz, c = m2.xyz, n = nor.xyz;
      vS = dot(a, cross(b, c)) < 0.0 ? -1.0 : 1.0;
      vN = vS * vec3(dot(cross(b, c), n), dot(cross(c, a), n), dot(cross(a, b), n));
      vT = uv;
      gl_Position = clip * vec4(vP, 1.0);
      vA = seg > 0.0 ? clamp((seg * pow(abs(dot(a, cross(b, c))), 0.3333) / max(1e-4, gl_Position.w) - 1.5) / 7.0, 0.0, 1.0) : 1.0;
      gl_Position.xy += push.xy * gl_Position.w;
      gl_Position.z -= push.z * gl_Position.w;
    }`;
  const FS = `#version 300 es
    precision highp float;
    in vec3 vN; in vec2 vT; in vec3 vP; in float vA; flat in float vS;
    uniform vec4 front, back, cut; uniform vec3 wayF, wayB, sun; uniform sampler2D picF, picB; uniform float flat_;
    out vec4 o;
    vec4 paint(vec4 c, vec3 way, sampler2D pic) {
      if (way.z < 0.5) return c;
      vec4 t = texture(pic, vT * way.xy);
      if (t.a < 0.5) discard;
      if (way.z > 1.5) {
        vec3 mean = textureLod(pic, vec2(0.5), 20.0).rgb;
        t.rgb = way.z > 2.5 ? c.rgb * dot(t.rgb, vec3(0.34, 0.5, 0.16)) / max(0.02, dot(mean, vec3(0.34, 0.5, 0.16))) : t.rgb + c.rgb - mean;
      }
      return vec4(clamp(t.rgb, 0.0, 1.0), c.a);
    }
    void main() {
      if (dot(vP, cut.xyz) > cut.w) discard;
      if (flat_ > 0.5) { if (vA < 0.03) discard; o = front * vA; return; }
      bool f = gl_FrontFacing == (vS > 0.0);
      vec4 c = f ? paint(front, wayF, picF) : paint(back, wayB, picB);
      float l = dot(normalize(f ? vN : -vN), sun);
      c.rgb *= 0.66 + 0.34 * clamp(l * 0.5 + 0.5, 0.0, 1.0) * 1.12;
      o = vec4(min(c.rgb, vec3(1.0)) * c.a, c.a);
    }`;

  /** How long this run's edges usually are, in inches (from up to 300 of them). */
  function usual(L, start, count) {
    const l = [], step = max(1, Math.floor(count / 600)) * 2;
    for (let j = start; j < start + count; j += step) l.push(hypot(L[j * 3] - L[j * 3 + 3], L[j * 3 + 1] - L[j * 3 + 4], L[j * 3 + 2] - L[j * 3 + 5]));
    return l.sort((a, b) => a - b)[l.length >> 1] || 1;
  }

  class View {
    /** canvas: the model; over: names and sizes on top of it. */
    constructor(canvas, over, m) {
      Object.assign(this, { canvas, over, m, on: m.tags.map((t) => t.on), hide: null, tool: 'orbit', marks: [], from: null, cut: null, turned: null, raf: 0, resting: 0 });
      this.cam = { a: 135 * RAD, p: -28 * RAD, t: [0, 0, 0], d: 1000, fov: 35, par: false, h: 600 };
      this.pack();
      this.start();
      this.look = { lost: (e) => { e.preventDefault(); this.gl = null; }, back: () => { this.start(); this.draw(); } };
      canvas.addEventListener('webglcontextlost', this.look.lost);
      canvas.addEventListener('webglcontextrestored', this.look.back);
      this.hands();
      this.sized = new ResizeObserver(() => this.draw());
      this.sized.observe(canvas);
      this.choose();
      const c = m.camera && this.camOf(m.camera);
      if (c) this.cam = c;
      if (!c || !this.seesModel(c)) this.fit(true); // (left close up, or looking away: all of it, from the same side)
      this.draw();
    }
    /** Everything in one block each for the graphics chip: one for the faces, one for the lines, one for where things go. */
    pack() {
      const { meshes, things } = this.m;
      let v = 0, i = 0, l = 0, n = 0;
      for (const g of meshes) { v += g.pos.length / 3; i += g.idx.length; l += g.line.length / 3; }
      for (const t of things) n += t.M.length / 12;
      const P = (this.P = { pos: new Float32Array(v * 3), nor: new Int8Array(v * 4), uv: new Float32Array(v * 2), idx: new Uint32Array(i), line: new Float32Array(l * 3), M: new Float32Array(n * 12) });
      v = i = l = n = 0;
      for (const g of meshes) {
        P.pos.set(g.pos, v * 3);
        P.nor.set(g.nor, v * 4);
        P.uv.set(g.uv, v * 2);
        for (let k = 0; k < g.idx.length; k++) P.idx[i + k] = g.idx[k] + v;
        P.line.set(g.line, l * 3);
        Object.assign(g, { i0: i, l0: l, idx: P.idx.subarray(i, i + g.idx.length), line: P.line.subarray(l * 3, l * 3 + g.line.length) });
        v += g.pos.length / 3;
        i += g.idx.length;
        l += g.line.length / 3;
        g.pos = g.nor = g.uv = null;
        for (const run of g.lines) run.push(usual(g.line, run[1], run[2]));
      }
      for (const t of things) {
        P.M.set(t.M, n * 12);
        t.n0 = n;
        t.n = t.M.length / 12;
        if (t.turn >= 0) t.was = t.M;
        t.M = P.M.subarray(n * 12, (n + t.n) * 12);
        n += t.n;
      }
    }
    start() {
      const gl = (this.gl = this.canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }));
      if (!gl) throw new Error('this device can’t show 3D');
      const pr = gl.createProgram();
      for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
        const s = gl.createShader(k);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(pr, s);
      }
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`this device can’t show 3D (${gl.getProgramInfoLog(pr)})`);
      gl.useProgram(pr);
      const U = (this.U = {});
      for (const n of ['clip', 'push', 'front', 'back', 'cut', 'wayF', 'wayB', 'sun', 'picF', 'picB', 'flat_', 'seg']) U[n] = gl.getUniformLocation(pr, n);
      gl.uniform1i(U.picB, 1);
      const buf = (data, kind = gl.ARRAY_BUFFER, how = gl.STATIC_DRAW) => {
        const b = gl.createBuffer();
        gl.bindBuffer(kind, b);
        gl.bufferData(kind, data, how);
        return b;
      };
      const P = this.P;
      this.places = buf(P.M);
      this.faces = gl.createVertexArray();
      gl.bindVertexArray(this.faces);
      const attr = (at, n, kind, norm) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, kind, norm, 0, 0); };
      buf(P.pos); attr(0, 3, gl.FLOAT, false);
      buf(P.nor); attr(1, 4, gl.BYTE, true);
      buf(P.uv); attr(2, 2, gl.FLOAT, false);
      buf(P.idx, gl.ELEMENT_ARRAY_BUFFER);
      this.edges = gl.createVertexArray();
      gl.bindVertexArray(this.edges);
      buf(P.line); attr(0, 3, gl.FLOAT, false);
      for (const vao of [this.faces, this.edges]) {
        gl.bindVertexArray(vao);
        for (const k of [3, 4, 5]) { gl.enableVertexAttribArray(k); gl.vertexAttribDivisor(k, 1); }
      }
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      // the materials' pictures: each shows once it's decoded, its color until then
      this.pics = this.m.pics.map(() => null);
      this.ready = Promise.all(this.m.pics.map(async (p, i) => {
        try {
          let img = await createImageBitmap(new Blob([p.data], { type: p.mime }));
          const k = min(1, 2048 / max(img.width, img.height));
          if (k < 1) img = await createImageBitmap(img, { resizeWidth: max(1, Math.round(img.width * k)), resizeHeight: max(1, Math.round(img.height * k)), resizeQuality: 'high' });
          const c = document.createElement('canvas'), g = c.getContext('2d');
          // (upside down: the picture's bottom is where a texture starts)
          c.width = img.width;
          c.height = img.height;
          g.scale(1, -1);
          g.drawImage(img, 0, -img.height);
          img.close();
          if (this.gl !== gl || this.over_) return;
          const t = gl.createTexture();
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          const far = gl.getExtension('EXT_texture_filter_anisotropic');
          if (far) gl.texParameterf(gl.TEXTURE_2D, far.TEXTURE_MAX_ANISOTROPY_EXT, 8);
          this.pics[i] = t;
          c.width = c.height = 0;
          this.draw();
        } catch (e) { /* (a kind of picture this browser can't read: its color stays) */ }
      }));
    }
    close() {
      this.over_ = true;
      cancelAnimationFrame(this.raf);
      clearTimeout(this.resting);
      this.sized.disconnect();
      this.off.forEach((f) => f());
      this.canvas.removeEventListener('webglcontextlost', this.look.lost);
      this.canvas.removeEventListener('webglcontextrestored', this.look.back);
      const x = this.gl && this.gl.getExtension('WEBGL_lose_context');
      if (x) x.loseContext(); // (its memory goes back at once)
      this.gl = this.P = this.m = null;
    }

    /* ---------- what's shown ---------- */
    shows(t) { return !t.hid && t.on.every((k) => this.on[k]) && !t.ids.some(([id, was]) => (this.hide ? this.hide.has(id) : was)); }
    /** What gets drawn: faces you can't see through first, then the ones you can. */
    choose() {
      const { meshes, mats, front, back } = this.m, solid = [], clear = [], lines = [], box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      this.live = this.m.things.filter((t) => this.shows(t));
      const paint = (k, t, plain) => {
        const m = mats[k >= 0 ? k : t.mat];
        return m ? { c: m.c, pic: m.pic, way: [1 / m.w, 1 / m.h, 1 + m.tint] } : { c: [...plain, 1], pic: -1, way: [1, 1, 0] };
      };
      for (const t of this.live) {
        const g = meshes[t.g];
        for (const [f, b, tag, start, count] of g.parts) {
          if (!this.on[tag]) continue;
          const F = paint(f, t, front), B = paint(b, t, back);
          (F.c[3] < 0.995 || B.c[3] < 0.995 ? clear : solid).push({ t, F, B, start: g.i0 + start, count });
        }
        for (const [tag, start, count, seg] of g.lines) if (this.on[tag]) lines.push({ t, start: g.l0 + start, count, seg });
        for (let i = 0; i < t.n; i++) for (let k = 0; k < 8; k++) {
          const p = put(t.M, i * 12, g.box[k & 1 ? 3 : 0], g.box[k & 2 ? 4 : 1], g.box[k & 4 ? 5 : 2]);
          for (let c = 0; c < 3; c++) { box[c] = min(box[c], p[c]); box[c + 3] = max(box[c + 3], p[c]); }
        }
      }
      solid.sort((a, b) => a.F.pic - b.F.pic || a.B.pic - b.B.pic);
      this.box = box[0] <= box[3] ? box : this.m.box.slice();
      this.runs = { solid, clear, lines, many: lines.reduce((n, l) => n + l.count * l.t.n, 0) };
      this.names = [this.m.notes, this.m.dims].map((l) => l.filter((q) => this.shows(q)));
      this.seen = null;
    }
    setTag(i, on) { this.on[i] = on; this.choose(); this.draw(); }

    /* ---------- where it's seen from ---------- */
    basis(c = this.cam) {
      const f = [cos(c.p) * cos(c.a), cos(c.p) * sin(c.a), sin(c.p)], r = [sin(c.a), -cos(c.a), 0], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      return { f, r, u, eye: add(c.t, f, -c.d) };
    }
    camOf(c) {
      const v = add(c.target, c.eye, -1), d = hypot(...v) || 1, f = v.map((x) => x / d), up = abs(f[2]) > 0.9999, q = up ? c.up : f;
      return { a: up ? Math.atan2(q[1], q[0]) + (f[2] > 0 ? PI : 0) : Math.atan2(f[1], f[0]), p: Math.asin(max(-1, min(1, f[2]))), t: c.target.slice(), d, fov: max(5, min(110, c.fov)), par: c.parallel, h: c.height > 0 ? c.height : 2 * d * tan((c.fov / 2) * RAD) };
    }
    /** Is a good part of the model in the picture from there? */
    seesModel(c) {
      const { f, r, u, eye } = this.basis(c), b = this.box, m = [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2), R = hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2, v = add(m, eye, -1), z = dot(v, f);
      const half = c.par ? c.h / 2 : max(0, z) * tan((c.fov / 2) * RAD);
      return (c.par || z + R > 0) && abs(dot(v, r)) - R < half * 1.6 && abs(dot(v, u)) - R < half && R * 40 > half && half > R * 0.35;
    }
    get size() { return [max(1, this.canvas.clientWidth), max(1, this.canvas.clientHeight)]; }
    /** What the picture takes in: left, bottom, right, top (inches across when it's parallel, else per inch away). */
    frame([W, H] = this.size, c = this.cam) {
      const y = c.par ? c.h / 2 : tan((c.fov / 2) * RAD), x = (y * W) / H;
      return [-x, -y, x, y];
    }
    /** The view and what's in it, as one matrix. */
    clip([l, b, r, t]) {
      const c = this.cam, { f, r: R, u, eye } = this.basis(), q = this.box;
      let z0 = Infinity, z1 = -Infinity;
      for (let k = 0; k < 8; k++) {
        const z = dot(add([q[k & 1 ? 3 : 0], q[k & 2 ? 4 : 1], q[k & 4 ? 5 : 2]], eye, -1), f);
        z0 = min(z0, z);
        z1 = max(z1, z);
      }
      const pad = (z1 - z0) * 0.01 + 1, F = c.par ? z1 + pad : max(1, z1 + pad), N = c.par ? z0 - pad : max(z0 - pad, F / 6000), W = r - l, H = t - b;
      const row = (v, k, w, s) => { const e = v.map((x, i) => x * k + f[i] * w); return [...e, s - dot(e, eye)]; };
      const rows = c.par
        ? [row(R, 2 / W, 0, -(r + l) / W), row(u, 2 / H, 0, -(t + b) / H), row([0, 0, 0], 0, 2 / (F - N), -(F + N) / (F - N)), [0, 0, 0, 1]]
        : [row(R, 2 / W, -(r + l) / W, 0), row(u, 2 / H, -(t + b) / H, 0), row([0, 0, 0], 0, (F + N) / (F - N), (-2 * F * N) / (F - N)), row([0, 0, 0], 0, 1, 0)];
      const m = new Float32Array(16);
      rows.forEach((w, i) => w.forEach((v, j) => (m[j * 4 + i] = v)));
      return m;
    }
    /** Where a point of the model is in a picture W by H (null: behind you). */
    spot(p, [W, H] = this.size, fr = this.frame([W, H]), B = this.basis()) {
      const v = add(p, B.eye, -1), z = dot(v, B.f);
      if (!this.cam.par && z <= 0.01) return null;
      const k = this.cam.par ? 1 : 1 / z;
      return [((dot(v, B.r) * k - fr[0]) / (fr[2] - fr[0])) * W, ((fr[3] - dot(v, B.u) * k) / (fr[3] - fr[1])) * H, z];
    }
    /** The line of sight through a place on the screen. */
    ray(x, y) {
      const [W, H] = this.size, fr = this.frame(), B = this.basis(), X = fr[0] + (x / W) * (fr[2] - fr[0]), Y = fr[3] - (y / H) * (fr[3] - fr[1]);
      return this.cam.par ? { o: add(add(add(B.eye, B.r, X), B.u, Y), B.f, -1e5), d: B.f, k: 1e5 } : { o: B.eye, d: add(add(B.f, B.r, X), B.u, Y), k: 0 };
    }
    /** How many inches a pixel is, z inches away. */
    px(z) { const fr = this.frame(); return ((fr[3] - fr[1]) / this.size[1]) * (this.cam.par ? 1 : z); }
    fit(now) {
      const c = { ...this.cam }, b = this.box, { f, r, u } = this.basis(), [W, H] = this.size, y = tan((c.fov / 2) * RAD), x = (y * W) / H;
      c.t = [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2);
      let d = 1, h = 1;
      for (let k = 0; k < 8; k++) {
        const v = add([b[k & 1 ? 3 : 0], b[k & 2 ? 4 : 1], b[k & 4 ? 5 : 2]], c.t, -1), X = abs(dot(v, r)), Y = abs(dot(v, u)), Z = dot(v, f);
        d = max(d, X / x - Z, Y / y - Z);
        h = max(h, 2 * Y, (2 * X * H) / W);
      }
      c.d = d * 1.06;
      c.h = h * 1.08;
      this.go(c, now);
    }
    /** Top, front, right, back, left, or from a corner; all of it in view (par: parallel, as on a drawing). */
    from_(name, par = this.cam.par) {
      const [a, p] = { top: [90, -90], front: [90, 0], right: [180, 0], back: [270, 0], left: [0, 0], iso: [135, -30] }[name], was = this.cam;
      this.cam = { ...was, a: a * RAD, p: p * RAD, par };
      this.fit(true);
      const to = this.cam;
      this.cam = was;
      this.go(to);
    }
    scene(s) {
      if (s.off) this.on = this.on.map((v, i) => !s.off.includes(i));
      this.hide = s.hide ? new Set(s.hide) : null;
      this.choose();
      if (s.cam) this.go(this.camOf(s.cam));
      else this.draw();
    }
    parallel(on) {
      const c = this.cam, k = 2 * tan((c.fov / 2) * RAD);
      if (on === c.par) return;
      if (on) c.h = c.d * k;
      else c.d = c.h / k;
      c.par = on;
      this.draw();
    }
    /** Over there, smoothly. */
    go(to, now) {
      const c = this.cam, t0 = performance.now(), ms = now || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260, from = { ...c, t: c.t.slice() };
      to.a = from.a + (((to.a - from.a) % (2 * PI)) + 3 * PI) % (2 * PI) - PI;
      if (from.par !== to.par) this.parallel(to.par);
      if (from.par !== to.par) Object.assign(from, { d: this.cam.d, h: this.cam.h });
      this.way = (t) => {
        const k = ms ? min(1, (t - t0) / ms) : 1, e = k * k * (3 - 2 * k), at = (n) => from[n] + (to[n] - from[n]) * e;
        this.cam = k === 1 ? { ...to } : { a: at('a'), p: at('p'), fov: at('fov'), t: from.t.map((v, i) => v + (to.t[i] - v) * e), d: from.d * (to.d / from.d) ** e, h: from.h * (to.h / from.h) ** e, par: to.par };
        if (k === 1) this.way = null;
      };
      if (!ms) this.way(t0);
      this.draw();
    }

    /* ---------- drawing it ---------- */
    draw() { if (!this.raf && !this.over_) this.raf = requestAnimationFrame((t) => { this.raf = 0; this.paint(t); }); }
    paint(t) {
      const gl = this.gl, c = this.canvas;
      if (!gl || !c.clientWidth) return;
      if (this.way) this.way(max(t, performance.now()));
      const k = min(2, window.devicePixelRatio || 1), W = Math.round(c.clientWidth * k), H = Math.round(c.clientHeight * k);
      for (const q of [c, this.over]) if (q.width !== W || q.height !== H) { q.width = W; q.height = H; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      const moving = !!(this.way || this.hold);
      this.pass(this.frame(), W, H, [0.925, 0.94, 0.955], moving ? (this.runs.many > 3e6 ? 0 : 1) : k > 1.4 ? 2 : 1, k);
      const g = this.over.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      g.setTransform(k, 0, 0, k, 0, 0);
      this.words(g, this.size, this.frame(), 1);
      clearTimeout(this.resting);
      if (this.way) this.draw();
      else if (!this.seen && this.names[0].length + this.names[1].length) this.resting = setTimeout(() => this.behind(), moving ? 300 : 60);
      if (this.onview) this.onview();
    }
    /** thick: how many dots wide the edges are (0: left out); dot_: how many dots are one of the screen's. */
    pass(fr, W, H, sky, thick, dot_ = 1) {
      const gl = this.gl, U = this.U, B = this.basis(), { solid, clear, lines } = this.runs;
      this.turnAll();
      gl.clearColor(...sky, 1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(U.clip, false, this.clip(fr));
      gl.uniform4fv(U.cut, this.plane());
      const s = add(add(B.f.map((v) => -v * 0.62), B.u, 0.66), B.r, -0.42), l = hypot(...s);
      gl.uniform3fv(U.sun, s.map((v) => v / l));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.places);
      let F = 0, K = 0;
      const place = (t) => { for (let k = 0; k < 3; k++) gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, 48, t.n0 * 48 + k * 16); };
      const use = (P, at, color, way) => {
        const t = P.pic >= 0 ? this.pics[P.pic] : null;
        gl.uniform4fv(color, P.c);
        gl.uniform3f(way, P.way[0], P.way[1], t ? P.way[2] : 0);
        if (!t) return;
        gl.activeTexture(gl.TEXTURE0 + at);
        gl.bindTexture(gl.TEXTURE_2D, t);
      };
      const faces = (list) => {
        gl.bindVertexArray(this.faces);
        gl.uniform1f(U.flat_, 0);
        gl.uniform3f(U.push, 0, 0, 0);
        F = K = 0;
        for (const r of list) {
          if (r.F !== F) use((F = r.F), 0, U.front, U.wayF);
          if (r.B !== K) use((K = r.B), 1, U.back, U.wayB);
          place(r.t);
          gl.drawElementsInstanced(gl.TRIANGLES, r.count, gl.UNSIGNED_INT, r.start * 4, r.t.n);
        }
      };
      gl.disable(gl.BLEND);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1, 1);
      faces(solid);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      if (thick) {
        gl.bindVertexArray(this.edges);
        gl.uniform1f(U.flat_, 1);
        gl.uniform4f(U.front, 0.13, 0.15, 0.18, 1);
        gl.enable(gl.BLEND);
        const near = H / dot_ / (fr[3] - fr[1]);
        let was = -1;
        for (let j = 0; j < thick * thick; j++) {
          if (thick === 2 && j === 3) break; // (three passes make it two dots wide)
          gl.uniform3f(U.push, ((j % thick) * 2) / W, (Math.floor(j / thick) * 2) / H, 1.5e-5);
          for (const r of lines) {
            place(r.t);
            if (r.seg !== was) gl.uniform1f(U.seg, (was = r.seg) * near);
            gl.drawArraysInstanced(gl.LINES, r.start, r.count, r.t.n);
          }
        }
        gl.uniform1f(U.seg, 0);
        gl.disable(gl.BLEND);
      }
      if (clear.length) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        const far = (r) => { const M = r.t.M, b = this.m.meshes[r.t.g].box; return dot(add(put(M, 0, (b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2), B.eye, -1), B.f); };
        faces(clear.length < 4000 ? clear.map((r) => [far(r), r]).sort((a, b) => b[0] - a[0]).map((q) => q[1]) : clear);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }
    /** The ones that always face you (trees, people): turned to where you are now. */
    turnAll() {
      const T = this.m.turning, c = this.cam;
      if (!T.length) return;
      const e = this.basis().eye, sig = c.par ? `p${c.a.toFixed(5)}` : e.map((v) => v.toFixed(2)).join();
      if (this.turned === sig) return;
      this.turned = sig;
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.places);
      for (const t of this.m.things) {
        if (t.turn < 0) continue;
        const [x, y, , a] = T[t.turn], to = c.par ? c.a : Math.atan2(y - e[1], x - e[0]), q = to - PI / 2 - a, C = cos(q), S = sin(q);
        for (let i = 0; i < t.was.length; i += 12) for (let k = 0; k < 4; k++) {
          const w = k === 3 ? 1 : 0, X = t.was[i + k] - x * w, Y = t.was[i + 4 + k] - y * w;
          t.M[i + k] = X * C - Y * S + x * w;
          t.M[i + 4 + k] = X * S + Y * C + y * w;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, t.n0 * 48, t.M);
      }
    }

    /* ---------- cut open ---------- */
    /** how: 'plan' (what's above it is taken off) or 'up' (what's between you and it); at: 0 to 1 through the model. */
    setCut(how, at = 0.5) {
      if (!how) this.cut = null;
      else if (how === 'plan') this.cut = { how, n: [0, 0, 1], at };
      else {
        const { f } = this.basis({ ...this.cam, p: 0 }), k = abs(f[0]) > abs(f[1]) ? 0 : 1, n = [0, 0, 0];
        n[k] = f[k] > 0 ? -1 : 1;
        this.cut = { how, n, at };
      }
      this.seen = null;
      this.draw();
    }
    /** How far it goes through the model, in inches from the side it starts at, and the whole of it. */
    cutAt() {
      const { n, at } = this.cut, k = n.findIndex((v) => v), b = this.box, all = b[k + 3] - b[k];
      return { k, s: n[k], all, d: at * all, v: b[k] + (n[k] > 0 ? at : 1 - at) * all };
    }
    plane() {
      if (!this.cut) return [0, 0, 0, 1];
      const c = this.cutAt();
      return [...this.cut.n, c.s * c.v + 1e-3];
    }

    /* ---------- what's under your finger ---------- */
    /** The nearest of the model along a line of sight, and (near) the corner or edge close by. */
    hit(x, y, near) {
      const { o, d, k } = this.ray(x, y), C = this.plane(), out = (p) => dot(p, C) > C[3], meshes = this.m.meshes, { M } = this.P;
      let best = Infinity;
      const tried = [], wide = near ? 14 : 0;
      for (const t of this.live) {
        const g = meshes[t.g];
        for (let i = t.n0 * 12, e = i + t.n * 12; i < e; i += 12) {
          // the line of sight in the thing's own numbers
          const a = M[i], b = M[i + 1], c = M[i + 2], p = M[i + 4], q = M[i + 5], r = M[i + 6], u = M[i + 8], v = M[i + 9], w = M[i + 10], A = q * w - r * v, B = r * u - p * w, D = p * v - q * u, det = a * A + b * B + c * D;
          if (abs(det) < 1e-14) continue;
          const I = [A, c * v - b * w, b * r - c * q, B, a * w - c * u, c * p - a * r, D, b * u - a * v, a * q - b * p], X = o[0] - M[i + 3], Y = o[1] - M[i + 7], Z = o[2] - M[i + 11];
          const O = [0, 3, 6].map((j) => (I[j] * X + I[j + 1] * Y + I[j + 2] * Z) / det), R = [0, 3, 6].map((j) => (I[j] * d[0] + I[j + 1] * d[1] + I[j + 2] * d[2]) / det);
          let t0 = 0, t1 = Infinity;
          const G = g.box, size = Math.cbrt(abs(det)) || 1;
          const m = wide ? (wide * this.px(max(1, dot(add([M[i + 3], M[i + 7], M[i + 11]], o, -1), d) / dot(d, d) - k + hypot(G[3] - G[0], G[4] - G[1], G[5] - G[2]) * size))) / size : 1e-3;
          for (let j = 0; j < 3; j++) {
            if (abs(R[j]) < 1e-15) { if (O[j] < G[j] - m || O[j] > G[j + 3] + m) t1 = -1; continue; }
            const s = (G[j] - m - O[j]) / R[j], z = (G[j + 3] + m - O[j]) / R[j];
            t0 = max(t0, min(s, z));
            t1 = min(t1, max(s, z));
          }
          if (t1 < t0) continue;
          if (near) tried.push([g, i]);
          if (t0 > best) continue;
          for (const [, , tag, start, count] of g.parts) if (this.on[tag]) best = this.through(g, start, count, O, R, best, C, o, d, out);
        }
      }
      let p = best < Infinity ? add(o, d, best) : null, kind = p ? 'face' : '';
      if (near) {
        const size = this.size, fr = this.frame(), Q = this.basis(), z = p ? this.spot(p, size, fr, Q)[2] : Infinity, slack = p ? this.px(z) * 10 + z * 1e-3 : 0;
        let end = 14, side = 9, atEnd = null, atSide = null;
        for (const [g, i] of tried) for (const [tag, start, count] of g.lines) {
          if (!this.on[tag]) continue;
          for (let j = start * 3, e = j + count * 3; j < e; j += 6) {
            const L = g.line, a = put(M, i, L[j], L[j + 1], L[j + 2]), b = put(M, i, L[j + 3], L[j + 4], L[j + 5]), sa = this.spot(a, size, fr, Q), sb = this.spot(b, size, fr, Q);
            for (const [q, s] of [[a, sa], [b, sb]]) {
              const far = s && hypot(s[0] - x, s[1] - y);
              if (s && far < end && s[2] < z + slack && !out(q)) { end = far; atEnd = q; }
            }
            if (atEnd || !sa || !sb) continue;
            const vx = sb[0] - sa[0], vy = sb[1] - sa[1], l = vx * vx + vy * vy;
            if (l < 1) continue;
            let f = ((x - sa[0]) * vx + (y - sa[1]) * vy) / l;
            if (f < 0 || f > 1) continue;
            const far = hypot(sa[0] + f * vx - x, sa[1] + f * vy - y);
            if (far >= side) continue;
            if (!this.cam.par) f = (f * sa[2]) / (sb[2] + f * (sa[2] - sb[2])); // (halfway on the screen isn't halfway along it)
            const q = add(a, add(b, a, -1), f);
            if (this.spot(q, size, fr, Q)[2] < z + slack && !out(q)) { side = far; atSide = q; }
          }
        }
        if (atEnd) [p, kind] = [atEnd, 'end'];
        else if (atSide) [p, kind] = [atSide, 'edge'];
      }
      return p && { p, kind };
    }
    through(g, start, count, O, R, best, C, o, d, out) {
      const V = this.P.pos, I = g.idx;
      for (let j = start, e = start + count; j < e; j += 3) {
        const a = I[j] * 3, b = I[j + 1] * 3, c = I[j + 2] * 3, ax = V[a], ay = V[a + 1], az = V[a + 2], ux = V[b] - ax, uy = V[b + 1] - ay, uz = V[b + 2] - az, vx = V[c] - ax, vy = V[c + 1] - ay, vz = V[c + 2] - az;
        const px = R[1] * vz - R[2] * vy, py = R[2] * vx - R[0] * vz, pz = R[0] * vy - R[1] * vx, det = ux * px + uy * py + uz * pz;
        if (det > -1e-14 && det < 1e-14) continue;
        const tx = O[0] - ax, ty = O[1] - ay, tz = O[2] - az, u = (tx * px + ty * py + tz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (R[0] * qx + R[1] * qy + R[2] * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const t = (vx * qx + vy * qy + vz * qz) / det;
        if (t > 1e-6 && t < best && !(this.cut && out(add(o, d, t)))) best = t;
      }
      return best;
    }
    /** Which of the model's own notes are behind something from here (they aren't written). */
    behind() {
      if (this.over_ || !this.gl) return;
      const t0 = performance.now(), B = this.basis(), size = this.size, fr = this.frame(), seen = new Map();
      for (const q of [...this.names[0], ...this.names[1]]) {
        const p = q.p || q.c.map((v, i) => (v + q.e[i]) / 2), s = this.spot(p, size, fr, B);
        if (!s || s[0] < 0 || s[1] < 0 || s[0] > size[0] || s[1] > size[1]) { seen.set(q, false); continue; }
        if (performance.now() - t0 > 250) { seen.set(q, true); continue; }
        const h = this.hit(s[0], s[1]);
        seen.set(q, !h || this.spot(h.p, size, fr, B)[2] > s[2] - max(3, s[2] * 0.004));
      }
      this.seen = seen;
      this.draw();
    }

    /* ---------- the words on it: the model's notes and dimensions, and what you measured ---------- */
    long(v) {
      const u = String(this.m.units).toLowerCase();
      return /^mm|milli/.test(u) ? `${Math.round(v * 25.4).toLocaleString()} mm` : /^cm|centi/.test(u) ? `${(v * 2.54).toFixed(1)} cm` : /^m$|^met/.test(u) ? `${(v * 0.0254).toFixed(3)} m` : PE.geo.fmtFtIn(v / 12);
    }
    get metric() { return /^mm|milli|^cm|centi|^m$|^met/i.test(this.m.units); }
    /** k: how big a dot is there (a sheet's are smaller than the screen's). */
    words(g, size, fr, k) {
      const B = this.basis(), C = this.plane(), spot = (p) => (dot(p, C) > C[3] ? null : this.spot(p, size, fr, B)), font = (px, w = '') => (g.font = `${w} ${px * k}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`);
      const line = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
      const shown = (q) => !this.seen || this.seen.get(q) !== false;
      g.lineJoin = 'round';
      g.textBaseline = 'middle';
      const tag = (text, x, y, ink, paper) => {
        const w = g.measureText(text).width / 2 + 6 * k, h = 10 * k;
        g.fillStyle = paper;
        g.beginPath();
        if (g.roundRect) g.roundRect(x - w, y - h, w * 2, h * 2, 5 * k);
        else g.rect(x - w, y - h, w * 2, h * 2);
        g.fill();
        g.fillStyle = ink;
        g.textAlign = 'center';
        g.fillText(text, x, y + 0.5 * k);
      };
      font(12.5);
      g.lineWidth = k;
      for (const q of this.names[1]) {
        if (!shown(q)) continue;
        const [a, b, c, e] = [q.a, q.b, q.c, q.e].map(spot);
        if (!a || !b || !c || !e) continue;
        g.strokeStyle = '#33404d';
        if (hypot(a[0] - c[0], a[1] - c[1]) > 2) { line([a, c]); line([b, e]); }
        line([c, e]);
        const text = !q.t || q.t === '<>' ? this.long(q.d) : q.t.replace('<>', this.long(q.d));
        if (hypot(c[0] - e[0], c[1] - e[1]) > g.measureText(text).width * 0.8) tag(text, (c[0] + e[0]) / 2, (c[1] + e[1]) / 2, '#1d2731', 'rgba(255,255,255,0.86)');
      }
      for (const q of this.names[0]) {
        const p = shown(q) && spot(q.p);
        if (!p) continue;
        const l = q.l ? this.spot(q.l, size, fr, B) : q.s ? this.spot(add(add(q.p, B.r, q.s[0]), B.u, q.s[1]), size, fr, B) : [p[0] + 26 * k, p[1] - 26 * k];
        if (!l) continue;
        g.strokeStyle = '#33404d';
        line([p, l]);
        g.fillStyle = '#33404d';
        g.beginPath();
        g.arc(p[0], p[1], 2.2 * k, 0, 7);
        g.fill();
        const rows = q.t.split(/\r?\n/), left = l[0] < p[0] - 1;
        g.textAlign = left ? 'right' : 'left';
        rows.forEach((r, i) => {
          const y = l[1] + (i - (rows.length - 1) / 2) * 15 * k, x = l[0] + (left ? -4 : 4) * k;
          g.lineWidth = 3 * k;
          g.strokeStyle = 'rgba(255,255,255,0.85)';
          g.strokeText(r, x, y);
          g.fillStyle = '#1d2731';
          g.fillText(r, x, y);
          g.lineWidth = k;
        });
      }
      font(14, '600');
      for (const { a, b } of [...this.marks, ...(this.from && this.to ? [{ a: this.from, b: this.to.p }] : [])]) {
        const p = this.spot(a, size, fr, B), q = this.spot(b, size, fr, B);
        if (!p || !q) continue;
        g.lineWidth = 2.5 * k;
        g.strokeStyle = '#d6225a';
        line([p, q]);
        for (const s of [p, q]) { g.fillStyle = '#d6225a'; g.beginPath(); g.arc(s[0], s[1], 4 * k, 0, 7); g.fill(); }
        tag(this.long(hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, '#fff', '#d6225a');
      }
      const at = this.to || (this.from && { p: this.from, kind: 'end' }), s = at && this.tool === 'measure' && k === 1 && this.spot(at.p, size, fr, B);
      if (s) {
        g.lineWidth = 2;
        g.strokeStyle = at.kind === 'end' ? '#12a150' : at.kind === 'edge' ? '#d6225a' : '#2f6fed';
        g.beginPath();
        if (at.kind === 'end') g.rect(s[0] - 6, s[1] - 6, 12, 12);
        else g.arc(s[0], s[1], 6, 0, 7);
        g.stroke();
      }
    }

    /* ---------- a sheet of it ---------- */
    /** What's worth showing of what's on screen: the part of the picture with the model in it, in the frame's own units. */
    part() {
      const fr = this.frame(), B = this.basis(), b = this.box, got = [Infinity, Infinity, -Infinity, -Infinity];
      for (let k = 0; k < 8; k++) {
        const v = add([b[k & 1 ? 3 : 0], b[k & 2 ? 4 : 1], b[k & 4 ? 5 : 2]], B.eye, -1), z = this.cam.par ? 1 : dot(v, B.f);
        if (z <= 0.01) return fr;
        const x = dot(v, B.r) / z, y = dot(v, B.u) / z;
        got[0] = min(got[0], x); got[1] = min(got[1], y); got[2] = max(got[2], x); got[3] = max(got[3], y);
      }
      const r = [max(fr[0], got[0]), max(fr[1], got[1]), min(fr[2], got[2]), min(fr[3], got[3])];
      return r[2] - r[0] > 1e-6 && r[3] - r[1] > 1e-6 ? r : fr;
    }
    /** What this frame takes in, as a picture W by H dots: a canvas for each piece, given to each(canvas, x, y, w, h). dot: how many
     *  dots the edges are wide. */
    async shot(fr, W, H, k, each) {
      const S = 1024, gl = this.gl, side = 2048;
      if (!gl) throw new Error('the 3D view stopped: open the model again');
      await this.ready;
      if (!this.seen) this.behind();
      const make = () => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); return f; }, smooth = min(4, gl.getParameter(gl.MAX_SAMPLES));
      const rich = make(), store = (kind, at) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, at === gl.DEPTH_ATTACHMENT || kind === gl.RGBA8 ? smooth : 0, kind, S, S); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); return r; };
      const bits = [store(gl.RGBA8, gl.COLOR_ATTACHMENT0), store(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT)], plain = make(), r = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, S, S);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, r);
      const X = (x) => fr[0] + (x / W) * (fr[2] - fr[0]), Y = (y) => fr[3] - (y / H) * (fr[3] - fr[1]), px = new Uint8Array(S * S * 4), thick = max(1, Math.round(k * 0.6)), step = side - 2;
      try {
        for (let y0 = 0; y0 === 0 || y0 + 2 < H; y0 += step) for (let x0 = 0; x0 === 0 || x0 + 2 < W; x0 += step) {
          const c = document.createElement('canvas'), g = c.getContext('2d');
          c.width = min(side, W - x0);
          c.height = min(side, H - y0);
          for (let y = 0; y < c.height; y += S) for (let x = 0; x < c.width; x += S) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, rich);
            gl.viewport(0, 0, S, S);
            this.pass([X(x0 + x), Y(y0 + y + S), X(x0 + x + S), Y(y0 + y)], S, S, [1, 1, 1], thick, k);
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rich);
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, plain);
            gl.blitFramebuffer(0, 0, S, S, 0, 0, S, S, gl.COLOR_BUFFER_BIT, gl.NEAREST);
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, plain);
            gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, px);
            const img = g.createImageData(S, S), row = S * 4;
            for (let j = 0; j < S; j++) img.data.set(px.subarray((S - 1 - j) * row, (S - j) * row), j * row);
            g.putImageData(img, x, y);
            await new Promise((ok) => setTimeout(ok));
          }
          g.setTransform(1, 0, 0, 1, -x0, -y0);
          this.words(g, [W, H], fr, k);
          await each(c, x0, y0, c.width, c.height);
          c.width = c.height = 0;
        }
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        for (const f of [rich, plain]) gl.deleteFramebuffer(f);
        for (const b of [...bits, r]) gl.deleteRenderbuffer(b);
        this.draw();
      }
    }

    /* ---------- hands: one finger, the Pencil or the mouse turns it (or moves it), two fingers move and zoom, a tap measures ---------- */
    hands() {
      const el = this.canvas, down = new Map();
      this.off = [];
      const on = (n, f, o) => { el.addEventListener(n, f, o); this.off.push(() => el.removeEventListener(n, f, o)); };
      const at = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      const middle = () => { const l = [...down.values()].slice(0, 2); return { x: (l[0].at[0] + l[1].at[0]) / 2, y: (l[0].at[1] + l[1].at[1]) / 2, d: hypot(l[0].at[0] - l[1].at[0], l[0].at[1] - l[1].at[1]) }; };
      let two = null, moved = 0;
      const grab = (x, y) => {
        const h = this.hit(x, y), mid = this.hit(this.size[0] / 2, this.size[1] / 2);
        this.pin = h ? h.p : this.free(x, y);
        this.hub = mid ? mid.p : h ? h.p : this.cam.t;
      };
      on('pointerdown', (e) => {
        if (down.size >= 2) return;
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch (x) { /* (let go already) */ }
        this.way = null;
        down.set(e.pointerId, { at: at(e), from: at(e), how: e.pointerType === 'mouse' && (e.button === 2 || e.shiftKey) ? 'pan' : e.button === 1 ? 'orbit' : '' });
        if (down.size === 1) moved = 0;
        if (down.size === 2) {
          two = middle();
          moved = 99;
          grab(two.x, two.y);
        }
      });
      on('pointermove', (e) => {
        const q = down.get(e.pointerId), p = at(e);
        if (!q) {
          if (this.tool === 'measure' && e.pointerType === 'mouse') this.aim(...p);
          return;
        }
        const was = q.at;
        q.at = p;
        if (down.size === 2) {
          const now = middle();
          if (two.d > 8 && now.d > 8) this.zoomBy(now.d / two.d, two.x, two.y, true);
          this.pan(now.x - two.x, now.y - two.y);
          two = now;
          this.hold = true;
          return;
        }
        if (moved < 5) {
          moved = max(moved, hypot(p[0] - q.from[0], p[1] - q.from[1]));
          if (moved < 5) return;
          grab(...q.from);
          this.hold = true;
        }
        if ((q.how || this.tool) === 'pan') this.pan(p[0] - was[0], p[1] - was[1]);
        else this.orbit(p[0] - was[0], p[1] - was[1]);
      });
      const up = (e) => {
        const q = down.get(e.pointerId);
        if (!q) return;
        down.delete(e.pointerId);
        if (e.type === 'pointerup' && moved < 5 && this.tool === 'measure' && !q.how) this.tap(...q.at);
        if (down.size) { moved = 99; const l = [...down.values()][0]; l.from = l.at.slice(); if (two) grab(...l.at); two = null; return; }
        two = null;
        if (this.hold) { this.hold = false; this.seen = null; this.draw(); }
      };
      on('pointerup', up);
      on('pointercancel', up);
      on('pointerleave', () => { if (this.to && !down.size) { this.to = null; this.draw(); } });
      on('contextmenu', (e) => e.preventDefault());
      on('wheel', (e) => {
        e.preventDefault();
        const [x, y] = at(e), now = performance.now();
        if (!(now - this.wheeled < 260)) grab(x, y);
        this.wheeled = now;
        this.way = null;
        this.zoomBy(Math.exp(-max(-120, min(120, e.deltaY * (e.deltaMode === 1 ? 30 : 1))) * (e.ctrlKey ? 0.01 : 0.0022)), x, y, true);
        this.hold = true;
        clearTimeout(this.wheels);
        this.wheels = setTimeout(() => { this.hold = false; this.seen = null; this.draw(); }, 200);
      }, { passive: false });
    }
    /** A place in the air under a spot on the screen: as far as what you're looking at. */
    free(x, y) { const { o, d, k } = this.ray(x, y); return add(o, d, this.cam.par ? k + this.cam.d : this.cam.d); }
    orbit(dx, dy) {
      const c = this.cam, h = this.hub || c.t, B = this.basis(), v = add(c.t, h, -1), l = [dot(v, B.r), dot(v, B.u), dot(v, B.f)];
      c.a -= dx * 0.0075;
      c.p = max(-PI / 2, min(PI / 2, c.p - dy * 0.0075));
      if (this.onturn) this.onturn();
      const N = this.basis();
      c.t = add(add(add(h, N.r, l[0]), N.u, l[1]), N.f, l[2]); // (what's in the middle of the screen stays there)
      this.draw();
    }
    pan(dx, dy) {
      const B = this.basis(), z = dot(add(this.pin || this.cam.t, B.eye, -1), B.f), k = this.px(max(1, z));
      this.cam.t = add(add(this.cam.t, B.r, -dx * k), B.u, dy * k);
      this.draw();
    }
    /** Closer (more than 1) or further, round what's under that spot. */
    zoomBy(k, x = this.size[0] / 2, y = this.size[1] / 2, held) {
      const c = this.cam;
      if (!held) { const h = this.hit(x, y); this.pin = h ? h.p : this.free(x, y); }
      const s = 1 / max(0.2, min(5, k)), R = hypot(this.box[3] - this.box[0], this.box[4] - this.box[1], this.box[5] - this.box[2]) + 1;
      if ((s > 1 && (c.par ? c.h : c.d) > R * 30) || (s < 1 && (c.par ? c.h : c.d) < 0.2)) return;
      c.t = add(this.pin, add(c.t, this.pin, -1), s);
      c.d *= s;
      c.h *= s;
      this.draw();
    }
    aim(x, y) {
      if (this.aiming) return;
      this.aiming = requestAnimationFrame(() => { this.aiming = 0; if (!this.over_) { this.to = this.hit(x, y, true); this.draw(); } });
    }
    tap(x, y) {
      const h = this.hit(x, y, true);
      this.to = null;
      if (h && this.from) {
        if (hypot(...add(h.p, this.from, -1)) > 1e-3) this.marks.push({ a: this.from, b: h.p });
        this.from = null;
      } else if (h) this.from = h.p;
      this.draw();
      if (this.ontap) this.ontap(!!h);
    }
  }

  PE.skp = { isSkp, read, View };
})();
