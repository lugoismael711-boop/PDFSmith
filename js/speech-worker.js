/* PDFSmith — speech to text, on this device: gets the model once (kept in the browser's database), then turns what was
 * said into words with nothing sent anywhere. Runs beside the app, so the drawing never waits for it.
 * Model: Moonshine base (English), MIT license; runtime: ONNX Runtime Web, MIT license (see speech/NOTICE.txt). */
import * as ort from '../vendor/ort.wasm.bundle.min.mjs';

const RATE = 16000, LAYERS = 8, HEADS = 8, DIM = 52, START = 1, END = 2;
let files = [], base = '', db = null, loading = null, model = null, getting = null;

/* ---------- the model's files, kept on the device ---------- */
const open = () => db || (db = new Promise((res, rej) => {
  const r = indexedDB.open('pdfsmith-speech', 1);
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
const parts = () => files.flatMap(([, , list]) => list);
const key = (p) => `${p[0]}@${p[2].slice(0, 12)}`; // (a newer model has other files)
async function missing() {
  const have = new Set(await ask('readonly', (s) => s.getAllKeys()));
  return parts().filter((p) => !have.has(key(p)));
}
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
/** What isn't here yet, a piece at a time: stopped or cut off, it goes on from there. */
async function get() {
  const stop = (getting = new AbortController());
  const todo = await missing(), all = parts().reduce((t, p) => t + p[1], 0);
  let done = all - todo.reduce((t, p) => t + p[1], 0);
  for (const p of todo) {
    const r = await fetch(base + p[0], { signal: stop.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(`${p[0]}: ${r.status}`);
    const buf = new Uint8Array(p[1]), rd = r.body.getReader();
    let n = 0;
    for (;;) {
      const { done: end, value } = await rd.read();
      if (end) break;
      if (n + value.length > buf.length) throw new Error(`${p[0]}: not what was expected`);
      buf.set(value, n);
      n += value.length;
      postMessage({ got: done + n, all });
    }
    if (n !== p[1] || hex(await crypto.subtle.digest('SHA-256', buf)) !== p[2]) throw new Error(`${p[0]}: not what was expected`);
    await ask('readwrite', (s) => s.put(buf.buffer, key(p)));
    done += n;
  }
  // an older model's files aren't needed any more
  const keep = new Set(parts().map(key));
  await ask('readwrite', (s) => { const q = s.getAllKeys(); q.onsuccess = () => q.result.forEach((k) => keep.has(k) || s.delete(k)); });
}
async function file(name) {
  const list = files.find((f) => f[0] === name)[2], bufs = [];
  for (const p of list) {
    const b = await ask('readonly', (s) => s.get(key(p)));
    if (!b) throw new Error('missing');
    bufs.push(b);
  }
  return new Uint8Array(await new Response(new Blob(bufs).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/* ---------- the model ---------- */
const load = () => loading || (loading = (async () => {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = (await file('wasm')).buffer;
  const words = JSON.parse(new TextDecoder().decode(await file('tok')));
  const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  const enc = await ort.InferenceSession.create(await file('enc'), opt);
  const dec = await ort.InferenceSession.create(await file('dec'), opt);
  model = { enc, dec, words };
})());
/** The sound at 16 kHz, whatever the microphone gives (a low-pass, so what's above 8 kHz doesn't fold into the speech). */
function resample(x, from) {
  if (from === RATE) return x;
  const step = from / RATE, cut = Math.min(1, RATE / from) * 0.94, half = Math.ceil(16 * Math.max(1, step)), out = new Float32Array(Math.floor(x.length / step));
  for (let i = 0; i < out.length; i++) {
    const c = i * step, a = Math.max(0, Math.ceil(c - half)), b = Math.min(x.length - 1, Math.floor(c + half));
    let sum = 0, w = 0;
    for (let j = a; j <= b; j++) {
      const t = j - c, s = t ? Math.sin(Math.PI * cut * t) / (Math.PI * t) : cut, h = s * (0.5 + 0.5 * Math.cos((Math.PI * t) / (half + 1)));
      sum += x[j] * h;
      w += h;
    }
    out[i] = sum / w;
  }
  return out;
}
const best = (l) => { let k = 0; for (let i = 1; i < l.length; i++) if (l[i] > l[k]) k = i; return k; };
async function hear(pcm, rate) {
  await load();
  const x = resample(pcm, rate);
  if (x.length < RATE * 0.2) return '';
  const { last_hidden_state: h } = await model.enc.run({ input_values: new ort.Tensor('float32', x, [1, x.length]) });
  const past = {};
  for (let i = 0; i < LAYERS; i++) for (const a of ['decoder', 'encoder']) for (const b of ['key', 'value']) past[`past_key_values.${i}.${a}.${b}`] = new ort.Tensor('float32', new Float32Array(0), [0, HEADS, 1, DIM]);
  const ids = [], most = Math.ceil((x.length / RATE) * 6.5) + 3;
  for (let i = 0, last = START; i < most; i++) {
    const r = await model.dec.run({ input_ids: new ort.Tensor('int64', BigInt64Array.of(BigInt(last)), [1, 1]), encoder_hidden_states: h, use_cache_branch: new ort.Tensor('bool', [i > 0], [1]), ...past });
    const l = r.logits.data;
    if (!i) {
      // for some lengths of sound it puts "nothing said" a hair before the first word: only believed when it's sure
      const none = l[END];
      l[END] = -1e9;
      if (none - l[best(l)] > 2.5) return '';
    }
    last = best(l);
    if (last === END) break;
    ids.push(last);
    // going round in circles (noise): what it said once
    const n = ids.length, times = (k) => (k < 3 ? 4 : 3), same = (k) => n >= times(k) * k && ids.slice(n - times(k) * k).every((v, j, a) => v === a[j % k]);
    const loop = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find(same);
    if (loop) { ids.length = n - (times(loop) - 1) * loop; break; }
    for (const k in past) if (!i || k.includes('.decoder.')) past[k] = r[k.replace('past_key_values', 'present')];
  }
  const bytes = [], utf = new TextEncoder();
  for (const id of ids) {
    const w = model.words[id] || '', m = /^<0x([0-9A-F]{2})>$/.exec(w);
    if (m) bytes.push(parseInt(m[1], 16));
    else for (const b of utf.encode(w.replace(/▁/g, ' '))) bytes.push(b);
  }
  return new TextDecoder().decode(new Uint8Array(bytes)).trim();
}

/* ---------- asked by the app, one thing after the other ---------- */
let line = Promise.resolve();
onmessage = ({ data: m }) => {
  if (m.do === 'stop') return void (getting && getting.abort());
  line = line.then(async () => {
    try {
      let r;
      if (m.do === 'start') { files = m.files; base = m.base; r = !(await missing()).length; }
      else if (m.do === 'get') r = await get();
      else if (m.do === 'load') r = await load();
      else if (m.do === 'hear') { const t = performance.now(); const text = await hear(m.pcm, m.rate); r = { text, ms: performance.now() - t }; }
      postMessage({ id: m.id, r });
    } catch (e) {
      if (m.do === 'load' || m.do === 'hear') loading = model ? loading : null; // tried again next time
      postMessage({ id: m.id, err: String((e && e.message) || e), stopped: !!(e && e.name === 'AbortError') });
    }
  });
};
