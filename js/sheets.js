/* Several sheets at once: ticked in the Pages and Sheets lists, then exported to a PDF of their own, copied to another PDF, or
 * deleted. And dragged: to another place in the Pages list, onto another PDF's tab, or a PDF (a file, a tab) into the list. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
  const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  PE.sheetPick = function (app) {
    const { state } = app, thumbs = $('#thumbs'), list = $('#sh-list'), body = thumbs.closest('.tab-body');
    let on = false, byKeys = false, last = null, doc = null; // byKeys: started with Ctrl or Shift and a click (a plain click ends it)
    const set = new Set();
    const pages = () => [...set].sort((a, b) => a - b);

    /* ---- ticking ---- */
    const bars = [body, list.closest('.tab-body')].map((b) => {
      const el = document.createElement('div');
      el.className = 'sp-pick pg-pick';
      el.setAttribute('role', 'toolbar');
      el.setAttribute('aria-label', 'Selected sheets');
      el.hidden = true;
      el.innerHTML = `<div class="sp-pick-top"><b aria-live="polite"></b><button type="button" class="btn" data-pick-do="all">All</button><button type="button" class="btn danger" data-pick-do="delete" title="Delete the selected sheets (Undo brings them back)">Delete</button></div>
        <div class="row gap"><button type="button" class="btn primary" data-pick-do="export" title="Save the selected sheets, with their markups, as a PDF of their own">Export<span class="small">a new PDF</span></button><button type="button" class="btn" data-pick-do="copy" title="Copy the selected sheets, to paste into another PDF (or elsewhere in this one)">Copy<span class="small">to another PDF</span></button></div>`;
      b.append(el);
      el.addEventListener('click', (e) => {
        const b2 = e.target.closest('[data-pick-do]');
        if (b2) act(b2.dataset.pickDo);
      });
      return el;
    });
    function act(what) {
      if (what === 'all') {
        const all = set.size < state.pages.length;
        set.clear();
        if (all) state.pages.forEach((_, i) => set.add(i));
        return light();
      }
      return set.size ? app[what](pages()) : app.toast('Tap the sheets first', 2500);
    }
    function start(keys) {
      if (!state.doc) return app.toast('Open a PDF first');
      on = true;
      byKeys = !!keys;
      doc = state.doc;
      set.clear();
      app.deselect(); // (what Delete and Copy are for now: the sheets)
      app.show();
      return light();
    }
    function end() {
      if (!on && !set.size) return;
      on = byKeys = false;
      last = null;
      set.clear();
      light();
    }
    /** The lists, as ticked. Drawn anew (another drawing, sheets moved): nothing's ticked. */
    function light() {
      if (on && doc !== state.doc) {
        on = byKeys = false;
        last = null;
        set.clear();
      }
      const n = set.size;
      for (const b of [body, list.closest('.tab-body')]) b.classList.toggle('picking', on);
      const tick = (el, is) => {
        el.classList.toggle('ticked', on && is);
        if (on) el.setAttribute('aria-selected', is);
        else el.removeAttribute('aria-selected');
        if (on && !el.querySelector('.sp-tick')) el.insertAdjacentHTML('beforeend', '<span class="sp-tick" aria-hidden="true"></span>');
      };
      for (const el of thumbs.querySelectorAll('.thumb')) tick(el, set.has(+el.dataset.page));
      for (const el of list.querySelectorAll('.sh-row')) tick(el, set.has(+el.dataset.shPage));
      for (const el of list.querySelectorAll('.sh-group')) { const g = app.group(el.dataset.shGrp); tick(el, g.length > 0 && g.every((p) => set.has(p))); }
      for (const el of bars) {
        el.hidden = !on;
        el.querySelector('b').textContent = n ? `${n} selected` : 'Tap the sheets';
        el.querySelector('[data-pick-do="all"]').textContent = n && n === state.pages.length ? 'None' : 'All';
        el.querySelectorAll('.btn:not([data-pick-do="all"])').forEach((b) => (b.disabled = !n));
      }
      $$('[data-action="pick-sheets"]').forEach((b) => { const s = b.querySelector('span'); if (s && b.closest('.panel')) s.textContent = on ? 'Cancel' : 'Select'; });
      $$('.panel [data-action="paste-sheets"]').forEach((b) => (b.hidden = !app.clip()));
    }
    /** A sheet clicked in a list. True: it was ticked (or unticked), so the drawing stays where it is. */
    function click(page, e) {
      const range = e.shiftKey, one = e.ctrlKey || e.metaKey;
      if (!range && !one) {
        if (!on) return false;
        if (byKeys) {
          end();
          return false;
        }
      }
      if (!on) start(true);
      if (range) {
        const from = last != null ? last : state.current;
        for (let i = Math.min(from, page); i <= Math.max(from, page); i++) set.add(i);
      } else if (!set.delete(page)) set.add(page);
      last = page;
      light();
      return true;
    }
    const caught = (e) => { e.stopPropagation(); e.preventDefault(); };
    thumbs.addEventListener('click', (e) => {
      const el = !e.defaultPrevented && e.target.closest('.thumb');
      if (el && click(+el.dataset.page, e)) caught(e);
    }, true);
    list.addEventListener('click', (e) => {
      if (e.defaultPrevented) return;
      const g = on && e.target.closest('.sh-group'), el = e.target.closest('.sh-row');
      if (g && e.target.closest('.sp-tick')) {
        // a whole discipline (or floor) at once
        const l = app.group(g.dataset.shGrp), all = l.every((p) => set.has(p));
        for (const p of l) all ? set.delete(p) : set.add(p);
        light();
        caught(e);
      } else if (el && click(+el.dataset.shPage, e)) caught(e);
    }, true);
    // (Shift and a click isn't selecting the words)
    for (const box of [thumbs, list]) box.addEventListener('mousedown', (e) => e.shiftKey && e.preventDefault());

    /** Keys, with sheets ticked. True: it was for them. */
    function key(e, mod, k) {
      if (mod && !e.shiftKey && !e.altKey && k === 'v' && app.clip() && !state.clipboard) return app.paste(), true;
      if (!on) return false;
      if (e.key === 'Escape') return end(), true;
      if (mod && k === 'a') return set.size === state.pages.length || act('all'), true;
      if (!set.size) return false;
      if (mod && k === 'c') return act('copy'), true;
      if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) return act('delete'), true;
      return false;
    }
    /** For a sheet's own menu (held with a finger, right-clicked). */
    function rows(page) {
      const l = on && set.has(page) ? pages() : [page], n = l.length > 1 ? ` ${l.length} sheets` : '';
      return [
        ...(on ? [] : [['Select', () => { start(); set.add((last = page)); light(); }]]),
        [`Copy${n}`, () => app.copy(l)],
        ...(app.clip() ? [['Paste after', () => app.paste(page + 1)]] : []),
        [`Export${n}…`, () => app.export(l)],
        ['Delete', () => app.delete(l)],
      ];
    }

    /* ---- dragging into the Pages list: where it goes is the line ---- */
    const line = document.createElement('div');
    line.className = 'th-line';
    let edge = 0, roll = 0, at = null;
    /** The place in the list by the pointer: before that sheet. */
    function spot(x, y) {
      const r = [...thumbs.querySelectorAll('.thumb')].map((el) => el.getBoundingClientRect());
      if (!r.length) return 0;
      const same = (a, b) => a && b && Math.abs(a.top - b.top) < 3, cols = r.some((q, i) => same(q, r[i - 1]));
      for (let i = 0; i < r.length; i++) {
        if (!cols) {
          if (y < (r[i].top + r[i].bottom) / 2) return i;
          continue;
        }
        let low = r[i].bottom;
        for (let k = i; same(r[k], r[i]); k++) low = Math.max(low, r[k].bottom);
        for (let k = i; same(r[k], r[i]); k--) low = Math.max(low, r[k].bottom);
        if (y > low + 5) continue;
        if (x < (r[i].left + r[i].right) / 2) return i;
        if (!same(r[i + 1], r[i])) return i + 1;
      }
      return r.length;
    }
    function draw(i) {
      const els = [...thumbs.querySelectorAll('.thumb')], r = els.map((el) => el.getBoundingClientRect()), box = thumbs.getBoundingClientRect();
      const cols = r.some((q, k) => k && Math.abs(q.top - r[k - 1].top) < 3), n = r[i], b = n || r[i - 1];
      if (line.parentNode !== thumbs) thumbs.append(line);
      if (!b) return Object.assign(line.style, { left: '8px', top: '4px', width: `${box.width - 16}px`, height: '4px' });
      const before = b === n;
      return Object.assign(line.style, cols
        ? { left: `${(before ? b.left - 7 : b.right + 3) - box.left}px`, top: `${b.top - box.top}px`, width: '4px', height: `${b.height}px` }
        : { left: `${b.left - box.left - 10}px`, top: `${(before ? b.top - 7 : b.bottom + 3) - box.top}px`, width: `${b.width + 20}px`, height: '4px' });
    }
    /** Over the list: the line follows, and the list rolls on near its ends. Gives the place, or null (not over it). */
    function hover(x, y) {
      const r = body.getBoundingClientRect();
      if (body.hidden || !state.doc || !r.width || x < r.left || x > r.right || y < r.top || y > r.bottom) return out(), null;
      edge = y < r.top + 44 ? -1 : y > r.bottom - 44 ? 1 : 0;
      if (edge && !roll) roll = setInterval(() => { if (!edge) return; body.scrollBy(0, edge * 14); draw((at = spot(x0, y0))); }, 30);
      [x0, y0] = [x, y];
      draw((at = spot(x, y)));
      return at;
    }
    let x0 = 0, y0 = 0;
    function out() {
      clearInterval(roll);
      roll = edge = 0;
      at = null;
      line.remove();
      $$('.doctab.drop').forEach((el) => el.classList.remove('drop'));
    }
    /** What's being pulled (js/split.js), over a place for it here: { say, drop }. */
    function over(e, w) {
      const el = document.elementFromPoint(e.clientX, e.clientY), tab = el && el.closest('.doctab'), t = tab && app.tabOf(tab);
      if (t && w.pages && w.tab !== t) {
        out();
        tab.classList.add('drop');
        return { say: `Copy to ${t.name}`, drop: () => app.toTab(t, w.pages) };
      }
      if (hover(e.clientX, e.clientY) == null || (w.tab === app.tabOn() && !w.pages)) return out(), null;
      return w.tab === app.tabOn() ? { say: 'Move here', drop: () => app.move(w.pages, at) } : { say: 'Add its pages here', drop: () => app.fromTab(w.tab, at) };
    }
    /** Let go: the place it was at. */
    const drop = (t) => { const go = t && t.drop, a = at; out(); at = a; if (go) go(); at = null; };

    /* ---- PDF files dragged in from a folder ---- */
    const isPdf = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf', hasFiles = (e) => [...((e.dataTransfer && e.dataTransfer.types) || [])].includes('Files');
    body.addEventListener('dragover', (e) => {
      if (!hasFiles(e) || !state.doc) return;
      e.preventDefault();
      hover(e.clientX, e.clientY);
    });
    body.addEventListener('dragleave', (e) => !body.contains(e.relatedTarget) && out());
    body.addEventListener('drop', (e) => {
      if (!hasFiles(e) || !state.doc) return;
      e.preventDefault();
      const i = at == null ? spot(e.clientX, e.clientY) : at, files = [...e.dataTransfer.files];
      out();
      give(files, i);
    });
    /** Files let go for this PDF: PDFs are added to it; the others (a drawing's .fdf, a .dwg) opened as always. */
    function give(files, i) {
      const pdfs = files.filter(isPdf);
      if (pdfs.length) app.add(pdfs, i);
      else app.open(files);
    }
    // over the drawing: opened in a tab of its own, or added to the PDF that's open
    const two = $('#drop-two');
    let hide = 0;
    /** The half of the drawing the files are over ('add' or 'open'); null with nothing to choose. */
    function half(e) {
      const kinds = [...((e.dataTransfer && e.dataTransfer.items) || [])].filter((i) => i.kind === 'file').map((i) => i.type);
      if (!state.doc || !app.drawing() || !hasFiles(e) || (kinds.length && !kinds.includes('application/pdf'))) return null;
      const r = two.parentNode.getBoundingClientRect(), side = r.width > r.height ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
      return side ? 'add' : 'open';
    }
    function offer(e) {
      const h = half(e);
      two.hidden = !h;
      clearTimeout(hide);
      if (!h) return h;
      hide = setTimeout(away, 900); // (some browsers don't say it when the files leave)
      two.querySelector('[data-two="add"] span').textContent = state.fileName;
      two.querySelectorAll('[data-two]').forEach((b) => b.classList.toggle('on', b.dataset.two === h));
      return h;
    }
    function away() {
      clearTimeout(hide);
      two.hidden = true;
    }

    return {
      get on() { return on; },
      start, end, light, click, key, rows, over, drop, out, offer, away, give,
      toggle: () => (on ? end() : start()),
      /** What a button means: the ticked sheets, else the one on screen. */
      meant: () => (on && set.size ? pages() : [state.current]),
      /** What dragging this one takes along. */
      withIt: (page) => (on && set.has(page) ? pages() : [page]),
      /** Ticked as they were, after the same sheets were drawn anew. */
      kept: () => (on ? { l: pages(), byKeys, last } : null),
      put(k) {
        [on, byKeys, last, doc] = [true, k.byKeys, k.last, state.doc];
        k.l.forEach((p) => set.add(p));
        light();
      },
      /** Sheets just put in: lit for a moment, and in view. */
      flash(from, n) {
        const els = [...thumbs.querySelectorAll('.thumb')].slice(from, from + n);
        if (els[0] && !body.hidden) els[0].scrollIntoView({ block: 'nearest' });
        els.forEach((el) => { el.classList.add('fresh'); setTimeout(() => el.classList.remove('fresh'), 2600); });
      },
      say: many,
    };
  };
})();
