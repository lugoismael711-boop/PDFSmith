/* PDFSmith's own on-screen keyboard. An iPad keeps its keyboard away from a box tapped with Apple Pencil (it shows a small
 * bar to write with instead), or while it thinks another keyboard is connected, and a web app can't make it come. This one
 * always does: letters, numbers, signs, accents. It types where the cursor is, as if typed on a real one.
 * PE.keyboard: show(box), hide(), height() (0 when it's away), target(); 'pe:keyboard' on document when it comes or goes. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  // a row: its characters, and named keys
  const NUM = [...'1234567890'];
  const LAYERS = {
    abc: [NUM, [...'qwertyuiop'], [...'asdfghjkl', "'"], ['shift', ...'zxcvbnm', ',', '.', 'bksp'], ['sym', '-', '/', 'space', 'left', 'right', 'enter', 'hide']],
    sym: [NUM, [...'-/:;()$&@"'], [...'.,?!\'#%+=*'], ['shift', ...'ñáéíóú¿¡', 'bksp'], ['abc', '°', '½', '¼', '¾', '×', 'space', 'left', 'right', 'enter', 'hide']],
  };
  const NAMES = { shift: '⇧', bksp: '⌫', sym: '#+=', abc: 'ABC', space: 'space', left: '‹', right: '›', enter: '⏎', hide: '⌄' };
  const SAY = { shift: 'Shift (twice: capitals stay on)', bksp: 'Delete', sym: 'Signs and accents', abc: 'Letters', space: 'Space', left: 'Cursor left', right: 'Cursor right', enter: 'Enter', hide: 'Hide the keyboard' };
  let box = null, el = null, layer = 'abc', shift = 0, shiftAt = 0, mode = null, value0 = '', byHand = false, pressed = 0, moved = null, rep = 0;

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
      const b = e.target.closest('[data-k]');
      pressed = performance.now();
      if (!b || !el) return;
      b.classList.add('down');
      const k = b.dataset.k;
      press(k);
      if (k === 'bksp' || k === 'left' || k === 'right') {
        clearTimeout(rep);
        const again = () => { if (!el) return; pressed = performance.now(); press(k); rep = setTimeout(again, 55); };
        rep = setTimeout(again, 420);
      }
    });
    const lift = (e) => {
      clearTimeout(rep);
      if (e.type !== 'pointerdown') box.querySelectorAll('.down').forEach((b) => b.classList.remove('down'));
    };
    for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, lift, true);
  }
  function draw() {
    const up = shift > 0;
    box.innerHTML = LAYERS[layer].map((r) => '<div class="osk-row">' + r.map((k) => {
      const named = NAMES[k], t = named || (up ? k.toUpperCase() : k);
      const label = k === 'enter' && nextBox() ? 'Next' : t;
      const on = k === 'shift' && up ? (shift === 2 ? ' lock' : ' on') : '';
      return `<button type="button" tabindex="-1" class="osk-k${named ? ' osk-' + k : ''}${on}" data-k="${k.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" aria-label="${named ? SAY[k] : t.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${label.replace(/&/g, '&amp;')}</button>`;
    }).join('') + '</div>').join('');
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
    if (k === 'sym' || k === 'abc') { layer = k; return draw(); }
    if (k === 'shift') {
      const now = performance.now();
      shift = shift && now - shiftAt < 380 ? 2 : shift ? 0 : 1;
      shiftAt = now;
      return draw();
    }
    hold();
    if (k === 'left' || k === 'right') {
      const [a, b] = caret();
      if (a == null) return;
      const at = a !== b ? (k === 'left' ? a : b) : Math.max(0, Math.min(el.value.length, a + (k === 'left' ? -1 : 1)));
      el.setSelectionRange(at, at);
      return el.dispatchEvent(new Event('select', { bubbles: true }));
    }
    if (k === 'enter') {
      const next = nextBox();
      if (next) { next.focus(); if (next.select && next.tagName === 'INPUT') next.select(); return; }
      if (!appKey('Enter') && el) {
        if (el.tagName === 'TEXTAREA') edit('insertText', '\n');
        else return el.blur(); // done with it, as Enter does
      }
    } else if (k === 'bksp') {
      if (!appKey('Backspace')) edit('delete');
    } else edit('insertText', k === 'space' ? ' ' : shift ? k.toUpperCase() : k);
    if (el) sentence(k);
  }
  /** Shift goes off after a letter, and comes on by itself where a sentence starts. */
  function sentence(k) {
    if (shift === 2) return;
    const [a] = caret(), before = a == null ? 'x' : el.value.slice(0, a);
    const off = /^(off|none)$/i.test(el.getAttribute('autocapitalize') || '') || /^(search|email|url|password|number|tel)$/.test(el.type);
    const want = !off && (!before || /(^|\n)[\s•\d.)-]*$/.test(before) && !/\d$/.test(before) || /[.!?]\s+$/.test(before)) ? 1 : 0;
    if (want !== shift) { shift = want; draw(); }
    else if (k === 'enter') draw();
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
  function leave() {
    if (!el) return;
    const was = el;
    el = null;
    if (mode == null) was.removeAttribute('inputmode');
    else was.setAttribute('inputmode', mode);
    if (byHand && was.value !== value0 && was.isConnected) was.dispatchEvent(new Event('change', { bubbles: true }));
    byHand = false;
  }
  function show(n) {
    if (!isBox(n)) return;
    if (!box) build();
    if (el !== n) {
      leave();
      el = n;
      mode = n.getAttribute('inputmode');
      value0 = n.value;
      layer = /^(number|tel)$/.test(n.type) || /^(numeric|decimal|tel)$/.test(mode || '') ? 'sym' : 'abc';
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
    sentence();
    fit();
  }
  function hide(why) {
    if (!box || box.hidden) return;
    clearTimeout(rep);
    leave();
    try { if (box.hidePopover && box.matches(':popover-open')) box.hidePopover(); } catch (e) { /* hidden below */ }
    box.hidden = true;
    if (box.parentNode !== document.body) document.body.append(box);
    fit();
    if (why === 'key') PE.keyboard.onHide();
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
  window.addEventListener('resize', () => el && fit());

  // takes(box): is it one to type in; bar(): the iPad's Pencil bar may be there; onHide(): put away with its own key
  PE.keyboard = { show, hide, height, target: () => el, takes: isBox, bar: () => false, onHide() {} };
})();
