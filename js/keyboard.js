/* PDFSmith's own on-screen keyboard. An iPad keeps its keyboard away from a box tapped with Apple Pencil (it shows a small
 * bar to write with instead), or while it thinks another keyboard is connected, and a web app can't make it come. This one
 * always does, as wide as the screen, laid out and working as Apple's: the same rows on an iPad (swipe a key down for its
 * gray character) and on an iPhone, letters / 123 / #+=, hold a key for accents (1: fractions), hold space to move the cursor,
 * space twice for a period, shift twice for capitals. Above the keys: undo, select, cut, copy, paste and delete.
 * It types where the cursor is, as if typed on a real one.
 * PE.keyboard: show(box), hide(), height() (0 when it's away), target(); 'pe:keyboard' on document when it comes or goes. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  // a key: a character, or a name; its width beside it when it isn't one key wide ('' is a gap)
  const row = (t) => t.split(' ').filter(Boolean);
  const PAD = {
    abc: [[...row('q w e r t y u i o p'), ['bksp', 1.2]], [['', 0.5], ...row('a s d f g h j k l'), ['enter', 1.7]], ['shift', ...row('z x c v b n m , .'), ['shift', 1.2]]],
    num: [[...row('1 2 3 4 5 6 7 8 9 0'), ['bksp', 1.2]], [['', 0.5], ...row('@ # $ & * ( ) \' "'), ['enter', 1.7]], ['sym', ...row('% - + = / ; : , .'), ['sym', 1.2]]],
    sym: [[...row('1 2 3 4 5 6 7 8 9 0'), ['bksp', 1.2]], [['', 0.5], ...row('€ £ ¥ _ ^ [ ] { }'), ['enter', 1.7]], ['num', ...row('§ | ~ … \\ < > ! ?'), ['num', 1.2]]],
  };
  const padEnd = (to) => [to, 'globe', 'mic', ['space', 5.8], [to, 1.2], ['hide', 1.2]];
  const FIVE = (l) => [['', 0.2], ...row(l).map((k) => [k, 1.4]), ['', 0.2]];
  const PHONE = {
    abc: [row('q w e r t y u i o p'), [['', 0.5], ...row('a s d f g h j k l'), ['', 0.5]], [['shift', 1.3], ['', 0.2], ...row('z x c v b n m'), ['', 0.2], ['bksp', 1.3]]],
    num: [row('1 2 3 4 5 6 7 8 9 0'), row('- / : ; ( ) $ & @ "'), [['sym', 1.3], ...FIVE(". , ? ! '"), ['bksp', 1.3]]],
    sym: [row('[ ] { } # % ^ * + ='), row('_ \\ | ~ < > € £ ¥ •'), [['num', 1.3], ...FIVE(". , ? ! '"), ['bksp', 1.3]]],
  };
  const phoneEnd = (to) => [[to, 1.25], ['globe', 1.25], ['mic', 1.25], ['space', 3.75], ['enter', 2.5]];
  for (const [L, end] of [[PAD, padEnd], [PHONE, phoneEnd]]) for (const k in L) L[k].push(end(k === 'abc' ? 'num' : 'abc'));
  /** iPad: the gray character on a key, typed by swiping down on it (a letter's is what 123 has in its place; there, #+='s). */
  const DOWN = {};
  for (const [a, b] of [['abc', 'num'], ['num', 'sym']]) {
    DOWN[a] = {};
    PAD[a].slice(0, 3).forEach((r, i) => r.forEach((k, j) => { const to = PAD[b][i][j]; if (typeof k === 'string' && k.length === 1 && to !== k) DOWN[a][k] = to; }));
  }
  Object.assign(DOWN.abc, { ',': '!', '.': '?' });
  /** Held: the characters like it. */
  const LIKE = {
    a: 'àáâäæãåā', c: 'çćč', e: 'èéêëēėę', i: 'ìíîïīį', l: 'ł', n: 'ñń', o: 'òóôöœøōõ', s: 'ßśš', u: 'ùúûüū', x: '×', y: 'ÿ', z: 'žźż',
    0: '°', 1: '½¼¾⅛', 2: '⅔', 3: '⅓⅜', 5: '⅝', 7: '⅞', '-': '–—•', '/': '\\', $: '¢€£¥', '&': '§', '"': '“”„″', "'": '‘’′', '.': '…', '?': '¿', '!': '¡', '%': '‰', '=': '≠≈±', '+': '±',
  };
  const svg = (d, fill) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const UP = '<path d="M12 4 4 12.2h4.2V18h7.6v-5.8H20z"/>';
  const ICON = {
    shift: svg(UP), shiftOn: svg(UP, true), lock: svg(UP + '<path d="M8.4 21h7.2" stroke-width="2.2"/>', true),
    bksp: svg('<path d="M8.6 5.5H20a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H8.6L2.5 12z"/><path d="m11.5 9.3 5.4 5.4m0-5.4-5.4 5.4"/>'),
    globe: svg('<circle cx="12" cy="12" r="8.8"/><path d="M3.2 12h17.6M12 3.2c5 5 5 12.6 0 17.6M12 3.2c-5 5-5 12.6 0 17.6"/>'),
    mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3M9 21h6"/>'),
    hide: svg('<rect x="2.500" y="4" width="19" height="11" rx="2"/><path d="M6 7.500h.01M9 7.500h.01M12 7.500h.01M15 7.500h.01M18 7.500h.01M8 11.500h8" /><path d="m9.500 18.500 2.500 2.200 2.500-2.200"/>'),
    undo: svg('<path d="M8.500 4.500 4 9l4.500 4.500"/><path d="M4 9h10a5.500 5.500 0 0 1 0 11h-3"/>'), redo: svg('<path d="M15.500 4.500 20 9l-4.500 4.500"/><path d="M20 9H10a5.500 5.500 0 0 0 0 11h3"/>'),
    left: svg('<path d="m14.500 6-6 6 6 6"/>'), right: svg('<path d="m9.500 6 6 6-6 6"/>'),
  };
  const NAMES = { shift: ICON.shift, bksp: ICON.bksp, num: '.?123', sym: '#+=', abc: 'ABC', space: '', enter: 'return', hide: ICON.hide, globe: ICON.globe, mic: ICON.mic, left: ICON.left, right: ICON.right };
  const SAY = { shift: 'Shift (twice: capitals stay on)', bksp: 'Delete', num: 'Numbers and signs', sym: 'More signs', abc: 'Letters', space: 'Space (hold: moves the cursor)', left: 'Cursor left', right: 'Cursor right', enter: 'Return', hide: 'Hide the keyboard', mic: 'Say it' };
  const TOOLS = [['all', 'Select all'], ['cut', 'Cut'], ['copy', 'Copy'], ['paste', 'Paste'], ['del', 'Delete']];
  const QUICK = [...'½¼¾°×']; // on every jobsite, on no Apple key
  let clip = ''; // what was cut or copied here (when the device's clipboard can't be read)
  let box = null, el = null, kind = '', layer = 'abc', shift = 0, shiftAt = 0, spaceAt = 0, mode = null, value0 = '', byHand = false, pressed = 0, moved = null, rep = 0, tool = null;
  const held = new Map(); // fingers on the keys: a character is typed as the finger lifts, or as the next one lands (as Apple's)
  let shiftHeld = null; // a finger holding shift: {id, typed}

  const isBox = (n) => !!n && (n.tagName === 'TEXTAREA' || n.tagName === 'INPUT');
  const height = () => (el && box && !box.hidden ? box.offsetHeight : 0);
  const tell = () => document.dispatchEvent(new CustomEvent('pe:keyboard'));

  function build() {
    box = document.createElement('div');
    box.className = 'osk';
    box.id = 'osk';
    box.hidden = true;
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Keyboard');
    if ('popover' in box) box.popover = 'manual'; // above a dialog too
    // the box keeps its cursor: a key never takes the focus
    box.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    for (const t of ['mousedown', 'click', 'contextmenu']) box.addEventListener(t, (e) => (e.preventDefault(), e.stopPropagation()));
    box.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      pressed = performance.now();
      tool = e.target.closest('[data-t]');
      if (tool) tool.classList.add('down');
      const b = e.target.closest('[data-k]');
      if (!b || !el) return;
      for (const id of [...held.keys()]) lift(id); // two thumbs: the first key is typed first
      if (!el) return;
      b.classList.add('down');
      const k = b.dataset.k;
      if (k === 'space' || k.length === 1) {
        const h = { k, b, x: e.clientX, y: e.clientY, ch: b.dataset.c || k, t: 0 };
        if (k === 'space') h.t = setTimeout(() => { h.track = true; box.classList.add('track'); }, 380);
        else if (LIKE[k]) h.t = setTimeout(() => likes(h), 480);
        held.set(e.pointerId, h);
        return;
      }
      if (k === 'shift') shiftHeld = { id: e.pointerId, typed: false };
      press(k);
      if (k === 'bksp' || k === 'left' || k === 'right') {
        clearTimeout(rep);
        const again = () => { if (!el) return; pressed = performance.now(); press(k); rep = setTimeout(again, 55); };
        rep = setTimeout(again, 420);
      }
    });
    window.addEventListener('pointermove', (e) => {
      const h = held.get(e.pointerId);
      if (!h || !el) return;
      const dx = e.clientX - h.x, dy = e.clientY - h.y;
      if (h.track) return slide(h, e);
      if (h.menu) return pick(h, e.clientX);
      const to = h.b.dataset.d;
      if (!to) return;
      const down = dy > 14 && dy > Math.abs(dx) * 0.8;
      if (down) clearTimeout(h.t);
      h.flick = down;
      h.b.classList.toggle('flick', down);
    }, true);
    // the row above the keys acts as the finger lifts (the clipboard is only open to a finished tap)
    box.addEventListener('pointerup', (e) => {
      const t = tool;
      tool = null;
      if (t && el && (e.target === t || t.contains(e.target))) { pressed = performance.now(); run(t.dataset.t); }
    });
    for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, (e) => {
      clearTimeout(rep);
      if (!box || box.hidden) return void held.clear();
      if (held.has(e.pointerId)) { pressed = performance.now(); lift(e.pointerId, t === 'pointercancel'); }
      if (shiftHeld && shiftHeld.id === e.pointerId) {
        const was = shiftHeld;
        shiftHeld = null;
        if (was.typed && shift === 1) { shift = 0; paint(); }
      }
      const keep = new Set([...held.values()].map((h) => h.b));
      box.querySelectorAll('.down').forEach((b) => keep.has(b) || b.classList.remove('down', 'flick'));
    }, true);
    document.addEventListener('pe:speech', () => el && paint());
  }
  /** The finger is off a character: it's typed (the gray one when swiped down, the one picked when held). */
  function lift(id, no) {
    const h = held.get(id);
    held.delete(id);
    clearTimeout(h.t);
    h.b.classList.remove('down', 'flick');
    if (h.menu) h.menu.remove();
    if (h.track) return box.classList.remove('track');
    if (no || !el) return;
    if (h.k === 'space') return press('space');
    type(h.menu ? h.pick : h.flick ? h.b.dataset.d : h.ch);
  }
  /** Held: the characters like it, above the key; slide to one and let go. */
  function likes(h) {
    if (!el || h.flick) return;
    const up = h.ch !== h.k && /[a-z]/.test(h.k), all = [h.ch, ...[...LIKE[h.k]].map((c) => (up && c !== 'ß' ? c.toUpperCase() : c))];
    const m = document.createElement('div'), k = h.b.getBoundingClientRect(), o = box.getBoundingClientRect(), w = Math.max(40, Math.min(58, k.width * 0.94));
    m.className = 'osk-like';
    m.innerHTML = all.map((c) => `<b style="width:${w}px">${safe(c)}</b>`).join('');
    box.append(m);
    // its first one is over the key, the others go where there's room
    const wide = m.offsetWidth, mid = k.left + k.width / 2 - o.left, over = w / 2 + 5, back = mid - over + wide > o.width - 4;
    const left = Math.max(4, Math.min(o.width - wide - 4, back ? mid + over - wide : mid - over));
    if (back) m.prepend(...[...m.children].reverse());
    m.style.left = `${left}px`;
    m.style.top = `${k.top - o.top - m.offsetHeight + 2}px`;
    h.menu = m;
    h.at = m.getBoundingClientRect().left;
    h.w = w;
    h.first = back ? all.length - 1 : 0;
    pick(h, h.x);
  }
  function pick(h, x) {
    const n = h.menu.children, near = Math.abs(x - h.x) < 6 ? h.first : Math.floor((x - h.at - (h.menu.offsetWidth - n.length * h.w) / 2) / h.w), i = Math.max(0, Math.min(n.length - 1, near));
    [...n].forEach((b, j) => b.classList.toggle('on', i === j));
    h.pick = n[i].textContent;
  }
  /** Space held: the keys are a trackpad, and the cursor goes where the finger goes. */
  function slide(h, e) {
    hold();
    const go = (n, step, way) => { for (; Math.abs(n) >= step; n -= Math.sign(n) * step) way(n > 0); return n; };
    h.dx = go((h.dx || 0) + e.clientX - (h.lx == null ? h.x : h.lx), 9, (on) => { const [a, b] = caret(), at = Math.max(0, Math.min(el.value.length, (on ? b : a) + (on ? 1 : -1))); if (a != null) el.setSelectionRange(at, at); });
    h.dy = go((h.dy || 0) + e.clientY - (h.ly == null ? h.y : h.ly), 24, (on) => { try { if (el.tagName === 'TEXTAREA') getSelection().modify('move', on ? 'forward' : 'backward', 'line'); } catch (x) { /* sideways only */ } });
    h.lx = e.clientX;
    h.ly = e.clientY;
    lit();
  }
  /** Which of the row's can be used now: cut, copy and delete with something selected. */
  function lit() {
    if (!el || !box) return;
    const [a, b] = caret(), some = a == null ? !!el.value : a !== b;
    box.querySelectorAll('[data-t]').forEach((t) => {
      if (/^(cut|copy|del)$/.test(t.dataset.t)) t.classList.toggle('off', !some);
      if (t.dataset.t === 'all') t.classList.toggle('off', !el.value);
    });
  }
  const safe = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  /** The keys, once for an iPad and for a phone: all three sets, one shown (a key under a finger is never taken off the page). */
  function draw() {
    const phone = Math.min(innerWidth, innerHeight) < 600, now = phone ? 'phone' : 'pad';
    if (kind !== now) {
      kind = now;
      held.clear();
      const keys = phone ? PHONE : PAD;
      const act = (t, s) => `<button type="button" tabindex="-1" class="osk-t osk-t-${t}" data-t="${t}" aria-label="${t === 'undo' ? 'Undo' : t === 'redo' ? 'Redo' : s}">${ICON[t] || s}</button>`;
      const key = (k, w, set) => {
        if (!k) return `<span class="osk-gap" style="flex-grow:${w}"></span>`;
        const named = NAMES[k] != null, d = !phone && !named && DOWN[set] && DOWN[set][k], other = k === 'globe' || k === 'mic';
        return `<button type="button" tabindex="-1" class="osk-k${named ? ' osk-' + k : ''}${k === 'globe' ? ' osk-t-other' : ''}" style="flex-grow:${w}" ${other ? `data-t="${k === 'globe' ? 'other' : k}"` : `data-k="${safe(k)}"`}${d ? ` data-d="${safe(d)}"` : ''} aria-label="${k === 'globe' ? PE.keyboard.other : named ? SAY[k] : safe(k)}">` +
          `<span class="osk-c">${d ? `<i>${safe(d)}</i>` : ''}<b>${named ? (phone && k === 'num' ? '123' : NAMES[k]) : safe(k)}</b></span></button>`;
      };
      box.classList.toggle('phone', phone);
      box.innerHTML = '<div class="osk-row osk-tools">' +
        (phone ? act('undo') : `<span>${act('undo')}${act('redo')}${['left', 'right'].map((k) => `<button type="button" tabindex="-1" class="osk-t" data-k="${k}" aria-label="${SAY[k]}">${ICON[k]}</button>`).join('')}</span>`) +
        `<span class="osk-edit">${TOOLS.map(([t, s]) => act(t, phone && t === 'all' ? 'All' : s)).join('')}</span>` +
        (phone ? `<button type="button" tabindex="-1" class="osk-t osk-hide" data-k="hide" aria-label="${SAY.hide}">${ICON.hide}</button>` : `<span>${QUICK.map((k) => `<button type="button" tabindex="-1" class="osk-t osk-q" data-k="${k}">${k}</button>`).join('')}</span>`) + '</div>' +
        Object.keys(keys).map((set) => `<div class="osk-set" data-set="${set}">${keys[set].map((r) => `<div class="osk-row">${r.map((k) => (Array.isArray(k) ? key(k[0], k[1], set) : key(k, 1, set))).join('')}</div>`).join('')}</div>`).join('');
    }
    paint();
  }
  /** What the keys say now: capitals, which set, Return or Next, the microphone. */
  function paint() {
    const up = shift > 0, talk = !!(PE.speech && PE.speech.has && PE.speech.has(el)), ent = nextBox() ? 'next' : el && el.type === 'search' ? 'search' : 'return';
    box.querySelectorAll('.osk-set').forEach((s) => (s.hidden = s.dataset.set !== layer));
    box.querySelectorAll('[data-set="abc"] [data-k]').forEach((b) => {
      const k = b.dataset.k;
      if (k.length > 1) return;
      const c = !up ? k : k === ',' ? '!' : k === '.' ? '?' : k.toUpperCase();
      if ((b.dataset.c || k) === c) return;
      b.dataset.c = c;
      b.classList.toggle('same', c === b.dataset.d);
      b.querySelector('b').textContent = c;
    });
    box.querySelectorAll('.osk-shift').forEach((b) => {
      const was = b.dataset.on || '0';
      b.classList.toggle('on', up);
      b.classList.toggle('lock', shift === 2);
      if (was !== String(shift)) b.querySelector('b').innerHTML = [ICON.shift, ICON.shiftOn, ICON.lock][shift];
      b.dataset.on = shift;
    });
    box.querySelectorAll('.osk-enter').forEach((b) => { b.querySelector('b').textContent = ent; b.classList.toggle('go', ent === 'search'); });
    box.querySelectorAll('.osk-mic').forEach((b) => { b.hidden = !talk; b.classList.toggle('rec', talk && PE.speech.on); });
    lit();
  }
  async function run(t) {
    if (t === 'other') return PE.keyboard.onOther(); // the device's own keyboard instead
    hold();
    if (t === 'mic') return PE.speech.tap(el);
    const [a, b] = caret(), v = el.value, some = a == null ? v : v.slice(a, b);
    if (t === 'undo' || t === 'redo') { try { document.execCommand(t); } catch (e) { /* nothing to undo */ } return lit(); }
    if (t === 'all') { el.select(); return lit(); }
    if (t === 'paste') {
      const to = el;
      let text = '';
      try { text = await navigator.clipboard.readText(); } catch (e) { /* not allowed: what was copied here */ }
      text = text || clip;
      if (el !== to) return;
      if (text) edit('insertText', to.tagName === 'INPUT' ? text.replace(/\s*[\r\n]+\s*/g, ' ').trim() : text.replace(/\r\n?/g, '\n'));
      return lit();
    }
    if (!some) return;
    if (t !== 'del') {
      clip = some;
      try { await navigator.clipboard.writeText(some); } catch (e) { try { document.execCommand('copy'); } catch (e2) { /* kept here */ } }
      if (!el) return;
    }
    if (t === 'copy') return;
    if (a == null) el.select();
    edit('delete');
    sentence();
    lit();
  }

  /* ---------- typing ---------- */
  function hold() {
    if (document.activeElement !== el) el.focus({ preventScroll: true });
  }
  const caret = () => { try { return [el.selectionStart, el.selectionEnd]; } catch (e) { return [null, null]; } };
  /** The browser's own editing (its undo, its input events, change when the box is left); by hand where it won't. */
  function edit(cmd, text) {
    hold();
    const v = el.value, [a, b] = caret();
    let ok = false;
    try { ok = document.execCommand(cmd, false, text); } catch (e) { /* by hand */ }
    const [c, d] = caret();
    if (a == null ? ok : ok && (el.value !== v || a !== c || b !== d)) return;
    if (a == null) el.value = cmd === 'delete' ? v.slice(0, -1) : v + text;
    else if (cmd === 'delete') {
      if (a === b && !a) return;
      el.setRangeText('', a === b ? a - 1 : a, b, 'end');
    } else el.setRangeText(text, a, b, 'end');
    byHand = true;
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: cmd === 'delete' ? 'deleteContentBackward' : 'insertText', data: text || null }));
  }
  /** A key the app may act on itself (Enter in a dialog, a list on the writing pad): true when it did. */
  const appKey = (key) => !el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  /** In a dialog (or the photo's boxes): the next box to write in. */
  function nextBox() {
    const home = el && el.tagName === 'INPUT' && el.closest('dialog, .pvw-list');
    if (!home) return null;
    const all = [...home.querySelectorAll('input, textarea')].filter((n) => PE.keyboard.takes(n) && n.offsetParent);
    return all[all.indexOf(el) + 1] || null;
  }
  function press(k) {
    if (k === 'hide') return hide('key');
    if (k === 'sym' || k === 'num' || k === 'abc') { layer = k; return paint(); }
    if (k === 'shift') {
      const now = performance.now();
      shift = shift === 2 ? 0 : shift && now - shiftAt < 380 ? 2 : shift ? 0 : 1;
      shiftAt = now;
      return paint();
    }
    shiftAt = 0; // (twice in a row, that is)
    hold();
    if (k === 'left' || k === 'right') {
      const [a, b] = caret();
      if (a == null) return;
      setTimeout(lit, 0);
      const at = a !== b ? (k === 'left' ? a : b) : Math.max(0, Math.min(el.value.length, a + (k === 'left' ? -1 : 1)));
      el.setSelectionRange(at, at);
      return el.dispatchEvent(new Event('select', { bubbles: true }));
    }
    if (k === 'enter') {
      const next = nextBox();
      if (next) { next.focus(); if (next.select && next.tagName === 'INPUT') next.select(); return; }
      if (!appKey('Enter') && el) {
        if (el.tagName === 'TEXTAREA') edit('insertText', '\n');
        else { pressed = 0; return el.blur(); } // done with it, as Enter does (and not given back)
      }
    } else if (k === 'bksp') {
      if (!appKey('Backspace')) edit('delete');
    } else if (k === 'space') {
      // twice after a word: a period; and from the numbers it's back to the letters
      const now = performance.now(), [a, b] = caret(), v = el.value;
      const dot = now - spaceAt < 700 && a != null && a === b && /[\p{L}\p{N})"”'’%°½¼¾] $/u.test(v.slice(0, a)) && !/^(email|url|password|number|tel)$/.test(el.type);
      if (dot) edit('delete');
      edit('insertText', dot ? '. ' : ' ');
      spaceAt = dot ? 0 : now;
      if (el && layer !== 'abc' && !digits()) { layer = 'abc'; paint(); }
    }
    if (k !== 'space') spaceAt = 0;
    if (el) { sentence(k); lit(); }
  }
  /** A character, as it is on the key. */
  function type(c) {
    shiftAt = spaceAt = 0;
    hold();
    edit('insertText', c);
    if (shiftHeld) shiftHeld.typed = true;
    if (el && c === "'" && layer !== 'abc' && !digits() && /\p{L}'$/u.test(el.value.slice(0, caret()[0] || 0))) { layer = 'abc'; paint(); } // (don't)
    if (el) { sentence(c); lit(); }
  }
  const digits = () => !!el && (/^(number|tel)$/.test(el.type) || /^(numeric|decimal|tel)$/.test(mode || ''));
  /** Shift goes off after a letter, and comes on by itself where a sentence starts. */
  function sentence(k) {
    if (shift === 2 || shiftHeld) return;
    const [a] = caret(), before = a == null ? 'x' : el.value.slice(0, a);
    const off = /^(off|none)$/i.test(el.getAttribute('autocapitalize') || '') || /^(search|email|url|password|number|tel)$/.test(el.type);
    const want = !off && (!before || /(^|\n)[\s•\d.)-]*$/.test(before) && !/\d$/.test(before) || /[.!?]\s+$/.test(before)) ? 1 : 0;
    if (want !== shift || k === 'enter') { shift = want; paint(); }
  }

  /* ---------- coming and going ---------- */
  /** What's being written in stays in sight above the keyboard. */
  function fit() {
    const h = height();
    document.documentElement.style.setProperty('--osk-h', h + 'px');
    document.body.classList.toggle('osk-on', !!h);
    if (moved) { moved.style.translate = ''; moved = null; }
    tell(); // the writing pad and the photo's boxes lift themselves
    if (!h || el.closest('#hw, #photo-viewer')) return;
    el.scrollIntoView({ block: 'nearest' });
    if (el.closest('dialog')) return;
    const over = el.getBoundingClientRect().bottom - (innerHeight - h - 12);
    if (over <= 0) return;
    let root = el;
    while (root.parentElement && root.parentElement !== document.body) root = root.parentElement;
    root.style.translate = `0 ${-Math.round(over)}px`;
    moved = root;
  }
  /** Done with the box: what it had for the device's own keyboard is given back (the function returned). Only once the
   *  cursor is out of it: given back with the cursor still there, the iPad's own keyboard comes up. */
  function leave() {
    if (!el) return () => {};
    const was = el, had = mode;
    el = null;
    if (byHand && was.value !== value0 && was.isConnected) was.dispatchEvent(new Event('change', { bubbles: true }));
    byHand = false;
    return () => (had == null ? was.removeAttribute('inputmode') : was.setAttribute('inputmode', had));
  }
  function show(n) {
    if (!isBox(n)) return;
    if (!box) build();
    let back = null;
    if (el !== n) {
      back = leave();
      el = n;
      mode = n.getAttribute('inputmode');
      value0 = n.value;
      layer = digits() ? 'num' : 'abc';
      shift = 0;
    }
    n.setAttribute('inputmode', 'none'); // one keyboard at a time
    const home = n.closest('dialog[open]') || document.body;
    if (box.parentNode !== home) home.append(box);
    // the iPad's own bar for Apple Pencil lies over the bottom of the screen: the keys stay above it
    box.classList.toggle('over-bar', PE.keyboard.bar());
    box.hidden = false;
    draw();
    try { if (box.showPopover && !box.matches(':popover-open')) box.showPopover(); } catch (e) { /* fixed at the bottom all the same */ }
    hold();
    if (back) back();
    sentence();
    fit();
  }
  /** Away. out: the box is let go of too, so no other keyboard comes in its place (⌄ does, as the iPad's own does). */
  function hide(out) {
    if (!box || box.hidden) return;
    clearTimeout(rep);
    const was = el;
    for (const h of held.values()) { clearTimeout(h.t); if (h.menu) h.menu.remove(); }
    held.clear();
    shiftHeld = null;
    box.classList.remove('track');
    if (out && was) was.blur();
    leave()();
    try { if (box.hidePopover && box.matches(':popover-open')) box.hidePopover(); } catch (e) { /* hidden below */ }
    box.hidden = true;
    if (box.parentNode !== document.body) document.body.append(box);
    fit();
    if (out === 'key') PE.keyboard.onHide(was);
  }
  // out of the box: to another (the keyboard goes along), or to none (it goes away)
  document.addEventListener('focusin', (e) => el && e.target !== el && PE.keyboard.takes(e.target) && show(e.target));
  document.addEventListener('focusout', () => {
    if (!el) return;
    const was = el;
    setTimeout(() => {
      if (el !== was || document.activeElement === was) return;
      if (performance.now() - pressed < 300 && was.isConnected && document.activeElement === document.body) return hold(); // a key took it: given back
      hide();
    }, 60);
  });
  document.addEventListener('pointerdown', (e) => { if (el && box && !box.contains(e.target)) pressed = 0; }, true); // tapped elsewhere: that's where to go
  window.addEventListener('resize', () => { if (el) { draw(); fit(); } });
  document.addEventListener('selectionchange', () => el && lit());

  // takes(box): is it one to type in; bar(): the iPad's Pencil bar may be there; onHide(box): put away with its own key;
  // other, onOther(): the key for the device's own keyboard
  PE.keyboard = { show, hide, height, target: () => el, takes: isBox, bar: () => false, onHide() {}, other: 'Device keyboard', onOther() {} };
})();
