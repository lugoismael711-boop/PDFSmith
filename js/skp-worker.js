/* PDFSmith — opens SketchUp models (.skp) on this device: what's in the file, as triangles and lines ready to draw (js/skp.js).
 * Runs beside the app; nothing is sent anywhere. The files are read by openskp (vendor/openskp.js). */
'use strict';
importScripts('../vendor/openskp.js');

const MOST = 600000; // placed groups and components: past this the rest are left out (and it says so)

/* ---------- where things go: 12 numbers, three rows of four (inches, Z up) ---------- */
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mul = (a, b) => {
  const o = new Array(12);
  for (let r = 0; r < 12; r += 4) for (let c = 0; c < 4; c++) o[r + c] = a[r] * b[c] + a[r + 1] * b[4 + c] + a[r + 2] * b[8 + c] + (c === 3 ? a[r + 3] : 0);
  return o;
};
/** As it's in the file: nine numbers in rows, then where it goes, then a scale on them. (Or 16, in columns.) */
const placeOf = (m) => {
  if (!m || m.length < 12) return ONE;
  if (m.length === 16) return [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]];
  const k = m.length > 12 && m[12] ? m[12] : 1;
  return [m[0], m[1], m[2], m[9], m[3], m[4], m[5], m[10], m[6], m[7], m[8], m[11]].map((v) => v * k);
};
const at = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
const NONE = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
const grow = (b, x, y, z) => {
  if (x < b[0]) b[0] = x;
  if (y < b[1]) b[1] = y;
  if (z < b[2]) b[2] = z;
  if (x > b[3]) b[3] = x;
  if (y > b[4]) b[4] = y;
  if (z > b[5]) b[5] = z;
};
const inverse3 = (m) => {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  return Math.abs(D) < 1e-30 ? null : [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / D);
};

/* ---------- a component's (or group's) own geometry ---------- */
function meshOf(def, matOf, tagOf) {
  const V = new Map(), E = new Map(), smooth = new Map(), box = NONE();
  for (const v of def.vertices) V.set(v.id, v);
  for (const e of def.edges) E.set(e.id, e);
  const faces = def.faces.filter((f) => !f.hidden && f.loops.length && f.loops[0].length > 2);
  faces.forEach((f, i) => {
    for (const l of f.loops) for (const c of l) {
      const e = E.get(c.edgeId);
      if (!e || !e.smooth) continue;
      if (!smooth.has(e.id)) smooth.set(e.id, []);
      smooth.get(e.id).push(i);
    }
  });
  // one run for each paint and tag
  const runs = new Map();
  faces.forEach((f, i) => {
    const k = `${matOf(f.materialId)},${matOf(f.backMaterialId)},${tagOf(f.layer)}`;
    if (!runs.has(k)) runs.set(k, []);
    runs.get(k).push(i);
  });
  const pos = [], nor = [], uv = [], idx = [], parts = [];
  for (const [k, list] of runs) {
    const start = idx.length;
    for (const i of list) {
      const f = faces[i], n = f.normal, b = SKP.faceUvBasis(n), T = f.materialId != null || f.backMaterialId == null ? f.uvTransform : f.uvTransformBack, inv = T && inverse3(T);
      const x = Math.abs(n[0]), y = Math.abs(n[1]), z = Math.abs(n[2]), [a1, a2] = z >= x && z >= y ? ['x', 'y'] : x >= y ? ['y', 'z'] : ['x', 'z'];
      const loops = f.loops.map((l) => l.map((c) => {
        const e = E.get(c.edgeId);
        return e && [V.get(c.orientation >= 0 ? e.v1Id : e.v2Id), e];
      }).filter((q) => q && q[0]));
      if (loops[0].length < 3) continue;
      const flat = [], holes = [], corners = [];
      loops.forEach((l, j) => {
        if (l.length < 3) return;
        if (j) holes.push(corners.length);
        l.forEach(([v, e], q) => {
          flat.push(v[a1], v[a2]);
          corners.push([v, e, l[(q + l.length - 1) % l.length][1]]);
        });
      });
      const tri = corners.length === 3 ? [0, 1, 2] : SKP.earcut(flat, holes), base = pos.length / 3;
      for (const [v, e1, e2] of corners) {
        pos.push(v.x, v.y, v.z);
        grow(box, v.x, v.y, v.z);
        let nx = n[0], ny = n[1], nz = n[2];
        if (smooth.size) for (const e of [e1, e2]) if (e.smooth) for (const o of smooth.get(e.id) || []) if (o !== i) {
          const q = faces[o].normal;
          nx += q[0];
          ny += q[1];
          nz += q[2];
        }
        const l = Math.hypot(nx, ny, nz) || 1;
        nor.push(Math.round((nx / l) * 127), Math.round((ny / l) * 127), Math.round((nz / l) * 127), 0);
        // (in inches: the picture's own size comes in when it's drawn)
        const px = v.x * b.xr[0] + v.y * b.xr[1] + v.z * b.xr[2], py = v.x * b.yr[0] + v.y * b.yr[1] + v.z * b.yr[2];
        if (inv) {
          const w = px * inv[2] + py * inv[5] + inv[8] || 1;
          uv.push((px * inv[0] + py * inv[3] + inv[6]) / w, (px * inv[1] + py * inv[4] + inv[7]) / w);
        } else uv.push(px, py);
      }
      // each triangle the way the face looks
      for (let q = 0; q < tri.length; q += 3) {
        const A = corners[tri[q]][0], B = corners[tri[q + 1]][0], C = corners[tri[q + 2]][0];
        const ux = B.x - A.x, uy = B.y - A.y, uz = B.z - A.z, wx = C.x - A.x, wy = C.y - A.y, wz = C.z - A.z;
        const d = (uy * wz - uz * wy) * n[0] + (uz * wx - ux * wz) * n[1] + (ux * wy - uy * wx) * n[2];
        idx.push(base + tri[q], base + tri[q + (d < 0 ? 2 : 1)], base + tri[q + (d < 0 ? 1 : 2)]);
      }
    }
    if (idx.length > start) parts.push([...k.split(',').map(Number), start, idx.length - start]);
  }
  const byTag = new Map(), line = [], lines = [];
  for (const e of def.edges) {
    if (e.hidden || e.soft || e.smooth) continue;
    const t = tagOf(e.layer);
    if (!byTag.has(t)) byTag.set(t, []);
    byTag.get(t).push(e);
  }
  for (const [t, list] of byTag) {
    const start = line.length / 3;
    for (const e of list) {
      const a = V.get(e.v1Id), b = V.get(e.v2Id);
      if (!a || !b) continue;
      line.push(a.x, a.y, a.z, b.x, b.y, b.z);
      grow(box, a.x, a.y, a.z);
      grow(box, b.x, b.y, b.z);
    }
    if (line.length / 3 > start) lines.push([t, start, line.length / 3 - start]);
  }
  return { pos: new Float32Array(pos), nor: new Int8Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx), parts, line: new Float32Array(line), lines, box };
}

/** How far a dimension's line sits off what it measures, and which way. */
function offsetOf(d) {
  if (d.offsetVector) return d.offsetVector;
  const u = d.b.map((x, i) => x - d.a[i]), l = Math.hypot(...u) || 1;
  const n = [d.planeX, d.normal].find((q) => q && Math.abs(q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) < 1e-3 * l);
  if (!n) return [0, 0, 0];
  return [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]].map((x) => (x / l) * d.offset);
}

function open(bytes) {
  const model = SKP.parseSkp(bytes);
  const tags = [], tagNo = new Map(), tag = (n) => {
    const k = !n || n === 'Layer0' ? '' : n;
    if (!tagNo.has(k)) {
      tagNo.set(k, tags.length);
      tags.push({ name: k || 'Untagged', on: true, n: 0 });
    }
    return tagNo.get(k);
  };
  tag('');
  for (const l of model.layers) tags[tag(l.name)].on = !l.hidden;
  const mats = [], matNo = new Map(), pics = [], picNo = new Map();
  const matOf = (id) => {
    if (id == null) return -1;
    if (matNo.has(id)) return matNo.get(id);
    const m = model.materialsById.get(id);
    let k = -1;
    if (m) {
      const c = m.color, t = m.texture;
      let pic = -1;
      if (t && t.data && t.data.length && t.width > 0 && t.height > 0) {
        const mime = SKP.sniffImageMime(t.data);
        if (mime && !picNo.has(t.data)) {
          picNo.set(t.data, pics.length);
          pics.push({ data: t.data.slice(), mime });
        }
        if (mime) pic = picNo.get(t.data);
      }
      k = mats.length;
      mats.push({ c: [c.r / 255, c.g / 255, c.b / 255, Math.max(0, Math.min(1, (c.a == null ? 1 : c.a / 255) * (m.transparency == null ? 1 : m.transparency)))], pic, w: t ? t.width : 1, h: t ? t.height : 1, tint: m.colorized ? 1 + (m.colorizeType ? 1 : 0) : 0 });
    }
    matNo.set(id, k);
    return k;
  };
  const meshes = [], meshNo = new Map(), mesh = (def) => {
    if (!meshNo.has(def)) {
      meshNo.set(def, meshes.length);
      meshes.push(meshOf(def, matOf, tag));
    }
    return meshNo.get(def);
  };
  // what the scenes hide by itself: only those are followed one by one
  const pages = model.pages || [], known = new Set(pages.flatMap((p) => p.hiddenEntityIds || []));
  const things = new Map(), notes = [], dims = [], turning = [], busy = new Set();
  let n = 0, too = false;
  /** Everything placed in the model: which geometry, where, painted with what (mat: for what has no paint of its own), on which tags. */
  const walk = (def, M, mat, on, hid, ids, turn) => {
    if (busy.has(def)) return;
    if (n >= MOST) return void (too = true);
    busy.add(def);
    if (def.faces.length || def.edges.length) {
      const g = mesh(def);
      if (meshes[g].idx.length || meshes[g].line.length) {
        const k = JSON.stringify([g, mat, on, hid, ids, turn]);
        if (!things.has(k)) things.set(k, { g, mat, on, hid, ids, turn, M: [] });
        things.get(k).M.push(M);
        n++;
      }
    }
    for (const t of def.texts || []) if (!t.hidden && t.text && t.point && t.leaderType !== 0) notes.push({ t: t.text, p: at(M, t.point), l: t.leader && t.leaderType === 2 ? at(M, t.leader.map((x, i) => x + t.point[i])) : null, s: t.leader && t.leaderType !== 2 ? t.leader.slice(0, 2) : null, on: [...on, tag(t.layer)], hid, ids });
    for (const d of def.dimensions || []) {
      if (d.hidden || !d.a || !d.b) continue;
      const v = offsetOf(d), a = at(M, d.a), b = at(M, d.b);
      dims.push({ t: d.text, d: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), a, b, c: at(M, d.a.map((x, i) => x + v[i])), e: at(M, d.b.map((x, i) => x + v[i])), on: [...on, tag(d.layer)], hid, ids });
    }
    for (const i of def.instances) {
      const d = model.definitions.get(i.refIdx);
      if (!d) continue;
      const N = mul(M, placeOf(i.matrix)), tg = tag(i.layer), m = matOf(i.materialId), scenes = known.has(i.id);
      let tn = turn;
      if (d.alwaysFacesCamera && turn < 0 && turning.length < 5000) {
        tn = turning.length;
        turning.push([N[3], N[7], N[11], Math.atan2(N[4], N[0])]);
      }
      walk(d, N, m >= 0 ? m : mat, on.includes(tg) ? on : [...on, tg].sort((p, q) => p - q), hid || (i.hidden && !scenes), scenes ? [...ids, [i.id, !!i.hidden]] : ids, tn);
    }
    busy.delete(def);
  };
  walk(model.root, ONE, -1, [0], false, [], -1);
  if (!n) throw new Error(model.unreadRootEntities ? 'what’s in it couldn’t be read' : 'there’s nothing in it to show');

  // a model far from its origin (placed on a map) is drawn round its own middle: the numbers stay fine
  const box = NONE(), rows = [...things.values()];
  for (const shown of [true, false]) {
    if (box[0] <= box[3]) break;
    for (const t of rows) {
      if (shown && (t.hid || t.ids.some((i) => i[1]) || t.on.some((k) => !tags[k].on))) continue;
      const b = meshes[t.g].box;
      for (const M of t.M) for (let k = 0; k < 8; k++) grow(box, ...at(M, [b[k & 1 ? 3 : 0], b[k & 2 ? 4 : 1], b[k & 4 ? 5 : 2]]));
    }
  }
  const mid = [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2], near = (p) => p && p.map((v, i) => v - mid[i]);
  const move = [];
  const out = rows.map((t) => {
    const M = new Float32Array(t.M.length * 12);
    t.M.forEach((m, i) => { for (let c = 0; c < 12; c++) M[i * 12 + c] = c % 4 === 3 ? m[c] - mid[(c - 3) / 4] : m[c]; });
    move.push(M.buffer);
    return { ...t, M };
  });
  for (const t of rows) for (const k of new Set([...t.on, ...meshes[t.g].parts.map((p) => p[2]), ...meshes[t.g].lines.map((p) => p[0])])) tags[k].n += t.M.length;
  for (const t of [...notes, ...dims]) for (const k of new Set(t.on)) tags[k].n++;
  for (const q of notes) [q.p, q.l] = [near(q.p), near(q.l)];
  for (const q of dims) for (const k of 'abce') q[k] = near(q[k]);
  const cam = (c) => (c && c.eye && c.target ? { eye: near(c.eye), target: near(c.target), up: c.up || [0, 0, 1], fov: c.fov || 35, parallel: !!c.parallel, height: c.orthoHeight || 0 } : null);
  const rgb = (c, d) => (c && c.length > 2 ? c.slice(0, 3).map((x) => x / 255) : d);
  for (const m of meshes) move.push(m.pos.buffer, m.nor.buffer, m.uv.buffer, m.idx.buffer, m.line.buffer);
  for (const p of pics) move.push(p.data.buffer);
  return {
    move,
    r: {
      meshes, things: out, notes, dims, turning: turning.map((t) => [...near(t.slice(0, 3)), t[3]]), mats, pics, tags,
      box: [...near(box.slice(0, 3)), ...near(box.slice(3))], camera: cam(model.camera), units: model.units || '',
      scenes: pages.map((p) => ({ name: p.name, cam: p.useCamera === false ? null : cam(p), off: p.useHiddenLayers === false ? null : p.hiddenLayers.map(tag), hide: p.hiddenEntityIds || null })),
      front: rgb(model.faceFrontColor, [1, 1, 1]), back: rgb(model.faceBackColor, [0.65, 0.71, 0.74]),
      lost: model.unreadRootEntities || 0, too, count: n, faces: rows.reduce((q, t) => q + (meshes[t.g].idx.length / 3) * t.M.length, 0),
    },
  };
}

onmessage = ({ data: m }) => {
  try {
    const { r, move } = open(new Uint8Array(m.bytes));
    postMessage({ r }, [...new Set(move)]);
  } catch (e) {
    postMessage({ err: String((e && e.message) || e) });
  }
};
