/* PDFSmith — say it instead of typing it: a 🎤 in a description box. The words come after each pause, worked out on this
 * device (js/speech-worker.js): no account, no cost, nothing sent anywhere, and no connection needed after the first time. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  /** The model's files (gzip, in pieces): [what, size unpacked, [[file, bytes, SHA-256]…]]. */
  const FILES = [
    ['enc', 20513063, [['enc.0.bin', 8388608, 'dcdc3ec9f60b116a0adc48d6320b53c1cec73288971f1c1369f57dcb0594a3a7'], ['enc.1.bin', 6277256, 'a926ced918ecc5b912cb2c9e6d02f1e09af81d94b21e42ed3f6fb74cad2c5e19']]],
    ['dec', 42498870, [['dec.0.bin', 8388608, '40269dc4e63ea231dc7636c6adfd35ad21a69f393a470021d68888d28157ec3d'], ['dec.1.bin', 8388608, 'c40c3378edac44dea669bee5a6b5d8fae754759303e6f957304215f6514f2b5f'], ['dec.2.bin', 8388608, '5819da848e814b215beebe8ab366238932aa67899de55672d483040327667d31'], ['dec.3.bin', 6469815, '91f67ecf2a5a7c59022343fdc9b886c60d6456968489f3768a1c992423581ad1']]],
    ['wasm', 14848852, [['wasm.0.bin', 3792479, '88c54205b36d2539db355fda334085465e837b71b777a2049c7973a69a17be1c']]],
    ['tok', 309552, [['tok.0.bin', 121210, '4c6cc8c806e0c2b80635b8920ef564b87c35efd2242bc71219ffe811d6e5ed04']]],
  ];
  const SIZE = FILES.reduce((t, f) => t + f[2].reduce((n, p) => n + p[1], 0), 0), MB = Math.round(SIZE / 1e6);
  const VERSION = FILES.map((f) => f[2].map((p) => p[2].slice(0, 6)).join('')).join('');
  const can = !!(window.Worker && window.AudioWorkletNode && window.DecompressionStream && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const windows = /Windows/.test(navigator.userAgent), apple = /iPad|iPhone|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;

  let base = new URL('speech/', location.href).href;
  let worker = null, ready = null, calls = new Map(), nextId = 1, idle = 0;
  // on: the microphone; box: where the words go; mic: its sound; seg: what's being said; waiting: pieces being worked out
  const S = { on: false, busy: '', box: null, mic: null, seg: null, pre: [], floor: 0.004, waiting: new Set(), hearing: 0, slow: false };

  /* ---------- the worker ---------- */
  const flag = (v) => { try { return v === undefined ? localStorage.getItem('pe:speech') === VERSION : v ? localStorage.setItem('pe:speech', VERSION) : localStorage.removeItem('pe:speech'); } catch (e) { return false; } };
  function call(what, data = {}, move = []) {
    clearTimeout(idle);
    if (!worker) {
      worker = new Worker(new URL('js/speech-worker.js', location.href), { type: 'module' });
      worker.onmessage = ({ data: m }) => {
        if (m.got != null) return progress(m.got / m.all);
        const c = calls.get(m.id);
        calls.delete(m.id);
        if (c) m.err ? c[1](Object.assign(new Error(m.err), { stopped: m.stopped })) : c[0](m.r);
      };
      worker.onerror = (e) => {
        if (e.preventDefault) e.preventDefault();
        const all = [...calls.values()];
        drop();
        all.forEach((c) => c[1](new Error(e.message || 'worker')));
      };
    }
    const id = nextId++;
    return new Promise((res, rej) => {
      calls.set(id, [res, rej]);
      worker.postMessage({ do: what, id, ...data }, move);
    });
  }
  function drop() {
    if (worker) worker.terminate();
    worker = ready = null;
    calls = new Map();
  }
  /** Whether the model is on this device. */
  const start = () => ready || (ready = call('start', { files: FILES, base }).catch((e) => { ready = null; throw e; }));
  /** No box to talk in for a while: its memory goes back to the drawing. */
  function rest() {
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (S.on || calls.size) return;
      if (open()) return rest();
      drop();
      if (engine) engine.ctx.close().catch(() => {});
      engine = null;
    }, 90000);
  }
  /** A box with a microphone is on the screen. */
  const boxes = new Set();
  function open() {
    for (const b of boxes) if (!b.ta.isConnected) boxes.delete(b);
    return [...boxes].some((b) => b.ta.getClientRects().length);
  }
  /** What takes time is done before the tap, as soon as there's a box to talk in: the model read in, the sound's way in made.
   *  (Only where it's used: the model is on this device, and someone talked in the last two weeks. The microphone itself
   *  stays off until it's tapped.) */
  let warming = 0;
  function warm() {
    clearTimeout(warming);
    warming = setTimeout(() => {
      let said = 0;
      try { said = +localStorage.getItem('pe:said'); } catch (e) { /* as if just now */ }
      if (S.on || S.busy || !flag() || (said && Date.now() - said > 14 * 864e5) || !open()) return;
      if (!engine) {
        engine = makeEngine();
        engine.ctx.suspend().catch(() => {}); // (a computer would start it here and now)
      }
      start().then((here) => here && call('load')).then(rest, rest);
    }, 150);
  }

  /* ---------- a box with its microphone ---------- */
  const el = (tag, cls, html) => { const n = document.createElement(tag); n.className = cls; if (html) n.innerHTML = html; return n; };
  const boxOf = new WeakMap();
  function mic(ta) {
    if (!can || !ta || boxOf.has(ta)) return;
    const wrap = el('div', 'say'), btn = el('button', 'say-btn', '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11.5" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4M8.5 21.5h7"/></svg>'), bar = el('div', 'say-bar');
    btn.type = 'button';
    bar.hidden = true;
    bar.setAttribute('role', 'status');
    ta.replaceWith(wrap);
    wrap.append(ta, btn, bar);
    const box = { ta, btn, bar, wrap };
    boxOf.set(ta, box);
    boxes.add(box);
    warm();
    for (const n of [btn, bar]) n.addEventListener('pointerdown', (e) => e.preventDefault()); // the keyboard stays as it is
    btn.addEventListener('click', (e) => { e.preventDefault(); tap(box); });
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-say]');
      if (!b) return;
      e.preventDefault();
      if (b.dataset.say === 'get') getModel(box);
      else if (b.dataset.say === 'stop') worker && worker.postMessage({ do: 'stop' });
      else show(box, '');
    });
    label(box);
  }
  function label(box) {
    const on = S.on && S.box === box;
    box.btn.classList.toggle('on', on);
    box.btn.setAttribute('aria-pressed', on);
    box.btn.setAttribute('aria-label', on ? 'Stop listening' : 'Say it: the words are typed for you');
    box.btn.title = on ? 'Stop' : 'Say it: the words are typed for you';
    box.wrap.classList.toggle('on', on);
    document.dispatchEvent(new CustomEvent('pe:speech')); // (the full keyboard's own microphone key)
  }
  function show(box, html, cls = '') {
    if (!box) return;
    box.bar.className = `say-bar ${cls}`;
    box.bar.innerHTML = html;
    box.bar.hidden = !html;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  function tap(box) {
    if (S.busy === 'get') return; // still coming: its bar says how far
    if (S.on) return S.box === box ? void finish() : move(box.ta);
    if (!flag()) return offer(box);
    listen(box);
  }
  function offer(box, why) {
    show(box, `<p>${why ? esc(why) + ' ' : ''}Say it instead of typing it. The first time, this device gets its speech model: <b>${MB} MB</b>, best on Wi-Fi. After that it works with no connection, and what you say never leaves this device.</p>` +
      '<div><button type="button" class="say-go" data-say="get">Download</button><button type="button" data-say="no">Not now</button></div>');
  }
  let getBox = null;
  function progress(p) {
    const b = getBox && getBox.bar.querySelector('.say-pct');
    if (!b) return;
    b.textContent = `${Math.floor(p * 100)}%`;
    getBox.bar.querySelector('.say-line i').style.width = `${p * 100}%`;
  }
  async function getModel(box) {
    if (S.busy) return;
    S.busy = 'get';
    getBox = box;
    show(box, `<p>Getting the speech model (${MB} MB, this one time)… <b class="say-pct">0%</b></p><div class="say-line"><i></i></div><div><button type="button" data-say="stop">Stop</button></div>`);
    try {
      if (!(await start())) await call('get');
      ready = Promise.resolve(true);
      flag(true);
      S.busy = '';
      show(box, '<p><b>Ready.</b> Tap the microphone and talk.</p>', 'ok');
      call('load').then(rest, () => {}); // (so the first words come sooner)
    } catch (e) {
      S.busy = '';
      if (e.stopped) show(box, '');
      else offer(box, /storage|quota/i.test(e.message) ? "This device's storage is full." : navigator.onLine === false ? 'No connection.' : "The download didn't finish; it goes on from where it was.");
    }
    getBox = null;
  }

  /* ---------- the microphone ---------- */
  const TAP = `registerProcessor('pe-mic', class extends AudioWorkletProcessor {
    constructor() { super(); this.b = new Float32Array(1024); this.n = 0; }
    process(inputs) {
      const x = inputs[0] && inputs[0][0];
      if (x) for (let i = 0; i < x.length; i++) { this.b[this.n++] = x[i]; if (this.n === 1024) { this.port.postMessage(this.b); this.b = new Float32Array(1024); this.n = 0; } }
      return true;
    }
  });`;
  /** The sound's way in, but for the microphone: made ahead, it starts at the tap. */
  let engine = null;
  function makeEngine() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(), url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
    const tapIn = ctx.audioWorklet.addModule(url).then(() => URL.revokeObjectURL(url));
    tapIn.catch(() => {});
    return { ctx, tapIn };
  }
  async function listen(box) {
    if (S.busy) return;
    S.busy = 'mic';
    S.box = box;
    show(box, '<p>Starting the microphone…</p>');
    const m = { ctx: null, stream: null };
    clearTimeout(warming);
    try {
      // said first, so the iPad sets its sound up once: for talking
      try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) { /* as it is */ }
      const { ctx, tapIn } = engine && engine.ctx.state !== 'closed' ? engine : makeEngine();
      engine = null;
      m.ctx = ctx;
      m.ctx.resume().catch(() => {}); // right from the tap: iPad lets it run then
      const here = start(); // the model loads while you're already talking
      here.catch(() => {});
      m.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      await tapIn;
      m.node = new AudioWorkletNode(m.ctx, 'pe-mic', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      m.src = m.ctx.createMediaStreamSource(m.stream);
      m.src.connect(m.node).connect(m.ctx.destination); // (silent: Safari only runs what's connected)
      m.node.port.onmessage = (e) => S.mic === m && sound(e.data);
      // unplugged, or taken by a call: what was said so far is written
      m.stream.getAudioTracks()[0].addEventListener('ended', () => S.mic === m && finish());
      m.ctx.addEventListener('statechange', () => S.mic === m && m.ctx.state !== 'running' && m.ctx.state !== 'closed' && m.ctx.resume().catch(() => {}));
      // from the very first word, whatever the model is still doing
      Object.assign(S, { mic: m, on: true, busy: '', seg: null, pre: [], floor: 0.004 });
      try { localStorage.setItem('pe:said', Date.now()); } catch (e) { /* not kept */ }
      label(box);
      listening('');
      if (!(await here)) {
        flag(false);
        S.seg = null;
        const at = S.on ? stop() : box;
        return offer(at, 'The speech model is no longer on this device.');
      }
      call('load').catch(() => {}); // (if it can't, the first words say so)
    } catch (e) {
      close(m);
      Object.assign(S, { busy: '', box: null, on: false, mic: null, seg: null });
      label(box);
      const no = /NotAllowed|Security/.test(e.name || ''), none = /NotFound|Overconstrained|NotReadable/.test(e.name || '');
      show(box, `<p>${no ? `The microphone is blocked. Allow it ${windows ? 'in Windows: <b>Settings › Privacy &amp; security › Microphone</b> (also “Let desktop apps access your microphone”)' : apple ? 'when PDFSmith asks, or in <b>Settings › Apps › Safari › Microphone</b>' : 'for this page in the browser'}, then tap the microphone again.`
        : none ? 'No microphone found, or another program is using it.' : `Couldn't start listening (${esc(e.message || e.name || e)}).`}</p><div><button type="button" data-say="no">OK</button></div>`, 'bad');
    }
  }
  function close(m) {
    if (!m) return;
    if (m.stream) m.stream.getTracks().forEach((t) => t.stop());
    if (m.ctx && m.ctx.state !== 'closed') m.ctx.close().catch(() => {});
    try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) { /* as it is */ }
  }
  function listening(words) {
    const b = S.box;
    if (!S.on || !b) return;
    if (!b.bar.querySelector('.say-lvl')) show(b, '<p><i class="say-lvl"></i><span class="say-now"></span></p>', 'live');
    const n = b.bar.querySelector('.say-now');
    n.textContent = words || (S.waiting.size ? 'Writing…' : S.seg ? '…' : 'Listening. Tap ■ when you’re done.');
    n.classList.toggle('words', !!words);
  }

  /* ---------- pauses: each stretch of talking is written on its own ---------- */
  const PAUSE = 0.65, LONGEST = 14; // seconds
  function sound(x) {
    let e = 0;
    for (let i = 0; i < x.length; i++) e += x[i] * x[i];
    const v = Math.sqrt(e / x.length), sec = x.length / S.mic.ctx.sampleRate, s = S.seg;
    const lvl = S.box && S.box.bar.querySelector('.say-lvl');
    if (lvl) lvl.style.setProperty('--v', Math.min(1, v * 9).toFixed(2));
    const loud = v > (s ? Math.max(0.005, S.floor * 1.9) : Math.max(0.008, S.floor * 2.8));
    S.floor += (v - S.floor) * (v < S.floor ? 0.3 : s ? 0.0005 : 0.004);
    if (!s) {
      S.pre.push({ x, v, loud });
      if (S.pre.length * sec > 0.4) S.pre.shift();
      if (loud && S.pre.length > 1 && S.pre[S.pre.length - 2].loud) {
        S.seg = { list: S.pre, voiced: 2 * sec, quiet: 0, len: S.pre.length * sec, box: S.box, shown: 0, no: ++S.hearing };
        S.pre = [];
        listening('');
      }
      return;
    }
    s.list.push({ x, v });
    s.len += sec;
    if (loud) { s.voiced += sec; s.quiet = 0; } else s.quiet += sec;
    if (s.quiet >= PAUSE) return end();
    if (s.len >= LONGEST) {
      // no pause (or a noisy room): cut where it's quietest near the end, and what's always there is the room's own noise
      let at = s.list.length - 1;
      for (let k = at; k > s.list.length - Math.round(4 / sec); k--) if (s.list[k].v < s.list[at].v) at = k;
      const more = s.list.splice(at + 1), low = s.list.map((q) => q.v).sort((a, b) => a - b)[Math.floor(s.list.length * 0.1)];
      S.floor = Math.max(S.floor, low);
      end();
      S.pre = more.slice(-Math.round(0.4 / sec));
      if (more.length > S.pre.length) S.seg = { list: more, voiced: more.length * sec, quiet: 0, len: more.length * sec, box: S.box, shown: 0, no: ++S.hearing };
      return;
    }
    // the words so far, while there's time to spare
    if (s.len > 1.2 && s.len - s.shown > 1.3 && !S.waiting.size && !S.guess && !S.slow) {
      s.shown = s.len;
      S.guess = work(s.list).then((r) => { S.slow = r.ms > 1600; if (S.seg === s) listening(tidy(r.text)); }, () => {}).then(() => (S.guess = null));
    }
  }
  function work(list) {
    const n = list.reduce((t, q) => t + q.x.length, 0), pcm = new Float32Array(n);
    let at = 0, top = 0;
    for (const q of list) { pcm.set(q.x, at); at += q.x.length; }
    for (const v of pcm) if (Math.abs(v) > top) top = Math.abs(v);
    if (top > 0 && top < 0.25) for (let i = 0; i < n; i++) pcm[i] *= Math.min(8, 0.25 / top); // far from the microphone
    return call('hear', { pcm, rate: S.mic ? S.mic.ctx.sampleRate : S.rate }, [pcm.buffer]);
  }
  /** What was being said is done: worked out and written in its box. */
  function end() {
    const s = S.seg;
    S.seg = null;
    S.pre = [];
    if (!s || s.voiced < 0.2) return listening('');
    const job = work(s.list).then((r) => write(s.box, tidy(r.text)), (e) => {
      flag(false); // checked again next time
      if (S.on) stop();
      show(s.box, `<p>Couldn't turn speech into words on this device (${esc(e.message)}). ${apple ? 'The microphone on the iPad keyboard types what you say too.' : windows ? 'Windows key + H types what you say too.' : ''}</p><div><button type="button" data-say="no">OK</button></div>`, 'bad');
      s.box.failed = true;
    }).then(() => { S.waiting.delete(job); listening(''); });
    S.waiting.add(job);
    listening('');
  }
  function stop() {
    const box = S.box;
    if (S.mic) S.rate = S.mic.ctx.sampleRate;
    if (S.seg) end();
    S.on = false;
    close(S.mic);
    S.mic = null;
    if (box) label(box);
    return box;
  }
  let ending = null;
  /** Done talking: resolves once the last words are written (or after a while, whatever happens). */
  function finish() {
    if (!S.on) return ending || Promise.resolve();
    const box = stop();
    box.failed = false;
    if (S.waiting.size) show(box, '<p><span class="say-now">Writing…</span></p>');
    ending = Promise.race([Promise.all([...S.waiting]), new Promise((r) => setTimeout(r, 15000))]).then(() => {
      ending = null;
      if (!box.failed && !(S.on && S.box === box)) show(box, '');
      rest();
      warm(); // ready for the next tap
    });
    return ending;
  }
  /** Goes on listening for another box (what was being said goes in the one before). */
  function move(ta) {
    const box = boxOf.get(ta), was = S.box;
    if (!S.on || !box || box === was) return;
    if (S.seg) end();
    S.box = box;
    show(was, '');
    label(was);
    label(box);
    listening('');
  }

  /* ---------- the words ---------- */
  const DIGIT = { oh: 0, o: 0, a: 0, zero: 0, one: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
  /** What a jobsite means by it: caulking (not cocking), GFI, HVAC, apartment 401. */
  const JOB = [
    [/\b(fire)[- ](?:co(?:py|k|ok|ugh|rk|gg)ing|calling|talking|caulking)\b/gi, '$1 caulking'],
    [/\bcock(ing|ed)\b/gi, (m, e) => (m[0] === 'C' ? 'C' : 'c') + 'aulk' + e.toLowerCase()],
    [/\bG\.? ?F\.? ?C\.? ?I\b\.?/gi, 'GFCI'], [/\bG\.? ?F\.? ?I\b\.?/gi, 'GFI'], [/\bH[-. ]?vac\b/gi, 'HVAC'], [/\bH\. ?V\. ?A\. ?C\b\.?/gi, 'HVAC'],
    [/\bR\.? F\.? I\b\.?|\bR\.F\.I\b\.?/g, 'RFI'], [/\bC\.? M\.? U\b\.?|\bC\.M\.U\b\.?/g, 'CMU'], [/\bP\.? T\.? A\.? C\b\.?/g, 'PTAC'],
    [/\bdry wall/g, 'drywall'], [/\bDry wall/g, 'Drywall'], [/\bduct work/g, 'ductwork'], [/\bDuct work/g, 'Ductwork'],
    [/\bsheet rock\b/gi, 'Sheetrock'], [/\bwains? (?:coating|scoating|coting)\b/gi, 'wainscoting'],
    [/\be?s[ck]u[td]?ch(?:eo|i|io|ia|e)ns?\b/gi, 'escutcheon'],
    [/\b(apartment|apt|unit|room|suite|floor|door)((?: (?:oh|o|a|zero|one|two|to|too|three|four|for|five|six|seven|eight|nine)){3,4})\b/gi,
      (m, what, n) => { const d = n.trim().toLowerCase().split(' '); return DIGIT[d[0]] ? `${what} ${d.map((w) => DIGIT[w]).join('')}` : m; }],
    [/(^|[\s,])(?:um+|uh+|erm)\b[,.]?(?=\s|$)/gi, '$1'],
  ];
  const tidy = (t) => JOB.reduce((s, [a, b]) => s.replace(a, b), String(t || '')).replace(/\s+/g, ' ').replace(/^[\s,.]+/, '').trim();
  function write(box, text) {
    const ta = box.ta;
    if (!text) return;
    if (!ta.isConnected) return PE.speech.lost && PE.speech.lost(text, ta); // its box is gone
    const here = document.activeElement === ta, a = here ? ta.selectionStart : ta.value.length, b = here ? ta.selectionEnd : a;
    const before = ta.value.slice(0, a), after = ta.value.slice(b), first = !before.trim() || /[.!?:\n]\s*$/.test(before);
    let t = text;
    if (first) t = t[0].toUpperCase() + t.slice(1);
    else if (/^[A-Z][a-z]/.test(t) && !/^(Sheetrock|I)\b/.test(t)) t = t[0].toLowerCase() + t.slice(1);
    if (before && !/\s$/.test(before)) t = ' ' + t;
    if (after && !/^[\s.,;:!?]/.test(after)) t += ' ';
    ta.setRangeText(t, a, b, 'end');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    if (!here) ta.scrollTop = ta.scrollHeight;
  }

  // another app in front: the microphone is let go
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && S.on && finish());
  window.addEventListener('pagehide', () => S.on && stop());

  PE.speech = {
    can, mic, move, finish, tidy,
    /** This box has a microphone; and a tap on it, from elsewhere. */
    has: (ta) => !!ta && boxOf.has(ta),
    tap: (ta) => boxOf.has(ta) && tap(boxOf.get(ta)),
    /** Listen for this box (as a tap on its 🎤 would). */
    listen: (ta) => boxOf.has(ta) && !S.on && !S.busy && flag() && listen(boxOf.get(ta)),
    /** Listening now (or still writing the last words). */
    get on() { return S.on; },
    get busy() { return S.on || !!ending; },
    /** Where the model comes from (the Windows app: the website). */
    from: (url) => { base = new URL('speech/', url).href; ready = null; if (worker && !S.on) drop(); },
    lost: null,
  };
})();
