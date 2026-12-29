/* PDFSmith — split screen: up to four sheets at once, of the same drawing or of others open in tabs (PE.split).
 *
 * The drawing you work on is app.js's one viewer, as ever. It sits in the pane you're in; the other panes show their sheet
 * as it is (its markups change there as you draw them), to move about and zoom. Touch one and the viewer goes there, with
 * its page, spot and zoom, and the one you left stays as you left it. So every tool works in every pane.
 *
 * PE.split(app): app has what it needs of app.js (see `split = PE.split(…)` there). */
(() => {
  const PE = (window.PE = window.PE || {});
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const IC = (n) => PE.icons.html(n);
  const HEAD = 34, PAD = 20;

  PE.split = (app) => {
    const { state, viewer } = app, wrap = viewer.parentElement;
    let panes = [], on = null, dir = 'cols', fx = 0.5, fy = 0.5, together = false, busy = false;
    const small = () => wrap.clientWidth < 620;
    const most = () => (small() ? 2 : 4);
    const live = (p) => !p.pick && p.tab === app.tabOn(); // (of the drawing on screen)

    /* ---- the view, as told from one pane to another: a page, how big, and the spot of it in the middle ---- */
    function viewNow() {
      const pg = state.pages[state.current];
      if (!pg || !pg.el) return null;
      const s = state.scale;
      return { page: state.current, scale: s, fit: state.zoomMode, x: (viewer.scrollLeft + viewer.clientWidth / 2 - pg.el.offsetLeft) / s, y: (viewer.scrollTop + viewer.clientHeight / 2 - pg.el.offsetTop) / s };
    }
    function viewTo(v) {
      const pg = state.pages[Math.min(v.page, state.pages.length - 1)];
      if (!pg || !pg.el) return;
      app.setRoom();
      state.zoomMode = v.fit || null;
      app.goToPage(pg.index, true);
      app.setZoom(v.fit || v.scale, null, true);
      if (v.x == null || (v.fit && !v.keep)) return;
      viewer.scrollLeft = pg.el.offsetLeft + v.x * state.scale - viewer.clientWidth / 2;
      viewer.scrollTop = pg.el.offsetTop + v.y * state.scale - viewer.clientHeight / 2;
    }

    /* ---- where each pane is ---- */
    function cells() {
      const n = panes.length, d = small() ? 'rows' : dir, x = fx, y = fy;
      if (n < 2) return [[0, 0, 1, 1]];
      if (n === 2) return d === 'cols' ? [[0, 0, x, 1], [x, 0, 1 - x, 1]] : [[0, 0, 1, y], [0, y, 1, 1 - y]];
      if (n === 3) return d === 'cols' ? [[0, 0, x, 1], [x, 0, 1 - x, y], [x, y, 1 - x, 1 - y]] : [[0, 0, 1, y], [0, y, x, 1 - y], [x, y, 1 - x, 1 - y]];
      return [[0, 0, x, y], [x, 0, 1 - x, y], [0, y, x, 1 - y], [x, y, 1 - x, 1 - y]];
    }
    const bars = { x: document.createElement('div'), y: document.createElement('div') };
    for (const k of ['x', 'y']) {
      const b = bars[k];
      b.className = `pane-bar ${k}`;
      b.hidden = true;
      b.innerHTML = '<i></i>';
      b.title = 'Drag to make one side bigger; double-click for halves';
      wrap.append(b);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        const move = (m) => {
          const r = wrap.getBoundingClientRect(), v = clamp(k === 'x' ? (m.clientX - r.left) / r.width : (m.clientY - r.top) / r.height, 0.18, 0.82);
          if (k === 'x') fx = v;
          else fy = v;
          place();
        };
        const up = () => ['pointermove', 'pointerup', 'pointercancel'].forEach((t) => b.removeEventListener(t, t === 'pointermove' ? move : up));
        b.addEventListener('pointermove', move);
        b.addEventListener('pointerup', up);
        b.addEventListener('pointercancel', up);
      });
      b.addEventListener('dblclick', () => {
        if (k === 'x') fx = 0.5;
        else fy = 0.5;
        place();
      });
    }
    function place() {
      const many = panes.length > 1, c = cells(), pc = (v) => `${(v * 100).toFixed(3)}%`;
      wrap.classList.toggle('split', many);
      if (!many) {
        viewer.style.cssText = '';
        bars.x.hidden = bars.y.hidden = true;
        return;
      }
      panes.forEach((p, i) => {
        const [x, y, w, h] = c[i];
        Object.assign(p.el.style, { left: pc(x), top: pc(y), width: pc(w), height: pc(h) });
        if (p === on) Object.assign(viewer.style, { left: `calc(${pc(x)} + ${x ? 3 : 0}px)`, top: `calc(${pc(y)} + ${HEAD}px)`, width: `calc(${pc(w)} - ${x ? 3 : 0}px)`, height: `calc(${pc(h)} - ${HEAD}px)`, right: 'auto', bottom: 'auto' });
        else if (!p.pick) fitPane(p);
      });
      const n = panes.length, d = small() ? 'rows' : dir;
      bars.x.hidden = !(n === 4 || n === 3 || d === 'cols');
      bars.y.hidden = !(n === 4 || n === 3 || d === 'rows');
      const half = n === 3 ? (d === 'cols' ? { x: [0, 1], y: [fx, 1] } : { x: [fy, 1], y: [0, 1] }) : { x: [0, 1], y: [0, 1] };
      Object.assign(bars.x.style, { left: pc(fx), top: pc(half.x[0]), height: pc(half.x[1] - half.x[0]) });
      Object.assign(bars.y.style, { top: pc(fy), left: pc(half.y[0]), width: pc(half.y[1] - half.y[0]) });
    }

    /* ---- a pane ---- */
    function newPane(o) {
      const el = document.createElement('div');
      el.className = 'pane';
      el.innerHTML = '<div class="pane-head"></div><div class="pane-body"><div class="pane-sheet" hidden><canvas></canvas><svg class="overlay hl" preserveAspectRatio="none" style="mix-blend-mode:multiply"></svg><svg class="overlay" preserveAspectRatio="none"></svg></div></div>';
      const p = { el, head: el.firstChild, body: el.lastChild, sheet: el.querySelector('.pane-sheet'), tab: null, v: null, still: null, ...o };
      [p.hl, p.svg] = el.querySelectorAll('svg');
      wrap.insertBefore(el, viewer);
      p.head.addEventListener('click', (e) => headClick(p, e));
      p.head.addEventListener('pointerdown', (e) => pull(e, () => ({ tab: p.pick ? null : p.tab, page: p === on ? state.current : p.v && p.v.page }), e.target.closest('[data-pane="go"]') || (e.target === p.head ? p.head : null)));
      hands(p);
      return p;
    }
    const nameOf = (p) => (p.pick ? { no: 'Choose a sheet', name: '' } : p === on || live(p) ? app.sheetName(p === on ? state.current : p.v.page) : p.still ? p.still.name : { no: '', name: p.tab ? p.tab.name : '' });
    function heads() {
      if (panes.length < 2) return;
      for (const p of panes) {
        const n = nameOf(p), a = p === on, other = !p.pick && !a && p.tab !== app.tabOn();
        const b = (k, icon, say, lit) => `<button type="button" class="pane-b${lit ? ' on' : ''}" data-pane="${k}" title="${say}" aria-label="${say}"${lit != null ? ` aria-pressed="${!!lit}"` : ''}>${IC(icon)}</button>`;
        const h = `<button type="button" class="pane-name" data-pane="${p.pick ? 'none' : 'go'}" title="${p.pick ? '' : 'Another sheet here'}"><b>${esc(n.no)}</b> <span>${esc(n.name)}${other && p.tab ? ` · ${esc(p.tab.name)}` : ''}</span></button>` +
          `${a ? b('link', 'link', 'Move and zoom them together', together) : ''}${a && !small() && panes.length < 4 ? b('turn', dir === 'cols' ? 'splitrows' : 'split', dir === 'cols' ? 'One over the other' : 'Side by side') : ''}${a && panes.length < most() ? b('add', 'plus', 'One more sheet') : ''}${a && app.canWindow() ? b('window', 'newwindow', 'Into a window of its own') : ''}${b('close', 'close', 'Close this one')}`;
        if (p.sig === h) continue;
        p.head.innerHTML = p.sig = h;
        p.el.classList.toggle('on', a);
      }
    }
    async function headClick(p, e) {
      const b = e.target.closest('[data-pane]'), k = b && b.dataset.pane;
      if (!k || p.pulled) return;
      if (k === 'close') return close(p);
      if (k === 'none') return;
      if (p !== on && k === 'go') {
        await wake(p);
        return;
      }
      if (k === 'go') pickFor(p);
      if (k === 'add') add();
      if (k === 'turn') {
        dir = dir === 'cols' ? 'rows' : 'cols';
        place();
        heads();
      }
      if (k === 'link') {
        together = !together;
        if (together) follow(true);
        heads();
        app.toast(together ? 'They move and zoom together' : 'Each moves by itself', 1800);
      }
      if (k === 'window') app.toWindow({ page: state.current, tab: app.tabOn() });
    }

    /* ---- what a pane you're not in shows ---- */
    const pageOf = (p) => (live(p) ? state.pages[p.v.page] : p.still);
    const sizeOf = (pg) => (pg ? (pg.vp ? [pg.vp.width, pg.vp.height] : pg.size) : [1, 1]);
    /** Fitted (it was, when you left it): fitted to the size it has now, as the viewer does it. */
    function fitPane(p) {
      const pg = pageOf(p);
      if (!pg) return;
      const [w, h] = sizeOf(pg), W = p.body.clientWidth, H = p.body.clientHeight, v = p.v;
      if (v.fit && W && H) {
        v.scale = Math.max(0.05, v.fit === 'fit-width' ? (W - 48) / w : Math.min((W - 48) / w, (H - 48) / h));
        v.x = w / 2;
        v.y = (H / 2 - PAD) / v.scale;
      }
      lay(p);
    }
    function lay(p) {
      const pg = pageOf(p);
      p.sheet.hidden = !pg;
      if (!pg) return;
      const [w, h] = sizeOf(pg), v = p.v, W = p.body.clientWidth, H = p.body.clientHeight;
      // a bit of the sheet always stays in view
      v.x = clamp(v.x, -W / 2 / v.scale + 40 / v.scale, w + W / 2 / v.scale - 40 / v.scale);
      v.y = clamp(v.y, -H / 2 / v.scale + 40 / v.scale, h + H / 2 / v.scale - 40 / v.scale);
      Object.assign(p.sheet.style, { width: `${w * v.scale}px`, height: `${h * v.scale}px`, transform: `translate(${W / 2 - v.x * v.scale}px, ${H / 2 - v.y * v.scale}px)` });
      clearTimeout(p.t);
      p.t = setTimeout(() => paint(p), p.canvasScale ? 140 : 0);
    }
    /** Its sheet, drawn at the size it's shown. */
    async function paint(p) {
      const pg = pageOf(p);
      if (!pg || !pg.pdfPage || !panes.includes(p) || p === on) return;
      const key = `${p.v.page}|${p.v.scale.toFixed(4)}|${p.tab && p.tab.n}`;
      if (p.canvasScale === key) return;
      if (p.task) p.task.cancel();
      const { canvas, task } = app.drawPage(pg, p.v.scale, p.still && !live(p) ? p.still.oc : undefined);
      p.task = task;
      try {
        await task.promise;
      } catch (e) {
        return;
      }
      if (p.task !== task) return;
      p.task = null;
      p.canvasScale = key;
      p.sheet.querySelector('canvas').replaceWith(canvas);
    }
    /** Its markups, as they're drawn on the sheet itself. */
    function marks(p) {
      const pg = pageOf(p);
      if (!pg) return;
      const m = live(p) ? app.pageMarks(p.v.page, p.v.scale) : pg.marks, [w, h] = sizeOf(pg);
      for (const s of [p.hl, p.svg]) s.setAttribute('viewBox', `0 0 ${w} ${h}`);
      if (p.said !== m.hl + m.main) {
        p.said = m.hl + m.main;
        p.hl.innerHTML = m.hl;
        p.svg.innerHTML = m.main;
      }
    }
    const show = (p) => {
      p.sheet.hidden = false;
      fitPane(p);
      marks(p);
    };
    let marksT = 0;
    /** Something on a sheet changed (page: which; none: any). */
    function changed(page) {
      if (panes.length < 2) return;
      if (page != null && !panes.some((p) => p !== on && live(p) && p.v.page === page)) return;
      clearTimeout(marksT);
      marksT = setTimeout(() => panes.forEach((p) => p !== on && live(p) && marks(p)), 60);
    }
    /** The sheets are in another order: each pane stays with its own (to(page): where it is now, null: gone). */
    function moved(to) {
      for (const p of panes) if (p !== on && live(p)) p.v.page = Math.max(0, to(p.v.page) != null ? to(p.v.page) : p.v.page - 1);
    }
    /** The sheets drawn anew (a layer shown or hidden, a page turned, pages put in): the ones shown beside follow. */
    function again() {
      if (panes.length < 2 || busy) return;
      for (const p of [...panes]) {
        if (p === on || !live(p)) continue;
        if (!state.pages.length) continue;
        p.v.page = Math.min(p.v.page, state.pages.length - 1);
        p.canvasScale = null;
        show(p);
      }
      heads();
    }
    /** The drawing on screen is about to be put away: the panes with a sheet of it keep it as it looks now. */
    function keep() {
      for (const p of panes) if (!p.pick && p.v && p !== on && live(p)) still(p);
    }
    function still(p) {
      const pg = state.pages[p.v.page];
      if (pg) p.still = { size: [pg.vp.width, pg.vp.height], pdfPage: pg.pdfPage, oc: state.ocConfig, marks: app.pageMarks(p.v.page, p.v.scale), name: app.sheetName(p.v.page), page: pg };
    }

    /* ---- moving about in a pane you're not in: a finger moves it, two zoom, the wheel zooms; a tap (a click, the Pencil) goes there ---- */
    function zoomPane(p, f, at) {
      const v = p.v, r = p.body.getBoundingClientRect(), dx = at.x - r.left - r.width / 2, dy = at.y - r.top - r.height / 2, s = clamp(v.scale * f, 0.05, 16), g = 1 / v.scale - 1 / s;
      v.x += dx * g;
      v.y += dy * g;
      v.scale = s;
      v.fit = null;
      lay(p);
      if (together) lead(p);
    }
    function hands(p) {
      const down = new Map();
      let moved = 0, was = null;
      const mid = () => {
        const l = [...down.values()];
        return l.length > 1 ? { x: (l[0].x + l[1].x) / 2, y: (l[0].y + l[1].y) / 2, d: Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) || 1 } : { ...l[0], d: 0 };
      };
      p.body.addEventListener('pointerdown', (e) => {
        if (p.pick || p === on) return;
        e.preventDefault();
        if (e.pointerType !== 'touch' && e.button === 0 && live(p) && !busy) {
          // with the mouse or the Pencil: there, and it's the same press (a line starts where you put it down)
          wake(p);
          const t = document.elementFromPoint(e.clientX, e.clientY);
          if (t && viewer.contains(t)) t.dispatchEvent(new PointerEvent('pointerdown', e));
          return;
        }
        p.body.setPointerCapture(e.pointerId);
        if (!down.size) moved = 0;
        down.set(e.pointerId, { x: e.clientX, y: e.clientY });
        was = mid();
      });
      p.body.addEventListener('pointermove', (e) => {
        if (!down.has(e.pointerId)) return;
        down.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const m = mid(), dx = m.x - was.x, dy = m.y - was.y;
        moved = Math.max(moved, Math.hypot(dx, dy), down.size > 1 ? 99 : 0);
        if (moved < 6) return;
        p.v.x -= dx / p.v.scale;
        p.v.y -= dy / p.v.scale;
        p.v.fit = null;
        if (m.d && was.d) zoomPane(p, m.d / was.d, m);
        else {
          lay(p);
          if (together) lead(p);
        }
        was = m;
      });
      const up = (e) => {
        if (!down.delete(e.pointerId)) return;
        if (down.size) return void (was = mid());
        if (e.type === 'pointerup' && moved < 6) wake(p);
      };
      p.body.addEventListener('pointerup', up);
      p.body.addEventListener('pointercancel', up);
      p.body.addEventListener('wheel', (e) => {
        if (p.pick || p === on) return;
        e.preventDefault();
        const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) return zoomPane(p, clamp(Math.exp(-e.deltaY * k * (e.ctrlKey ? 0.01 : 0.0022)), 0.5, 2), { x: e.clientX, y: e.clientY });
        p.v.x += (e.deltaX * k) / p.v.scale;
        p.v.fit = null;
        lay(p);
        if (together) lead(p);
      }, { passive: false });
    }

    /* ---- moving together ---- */
    let raf = 0, leading = false;
    /** The others to where the viewer is. */
    function follow(now) {
      if (!together || panes.length < 2 || busy || leading) return;
      cancelAnimationFrame(raf);
      const go = () => {
        const v = viewNow();
        if (v) toAll(v, on);
      };
      if (now) go();
      else raf = requestAnimationFrame(go);
    }
    /** The same spot, at the same size, on sheets of another size too. */
    function toAll(v, but) {
      const a = sizeOf(but === on ? state.pages[v.page] : pageOf(but));
      for (const p of panes) {
        if (p === but || p.pick) continue;
        const b = sizeOf(p === on ? state.pages[state.current] : pageOf(p)), k = a[0] / b[0], to = { scale: v.scale * k, fit: null, x: (v.x * b[0]) / a[0], y: (v.y * b[1]) / a[1] };
        if (p !== on) {
          Object.assign(p.v, to);
          lay(p);
        } else {
          leading = true;
          viewTo({ page: state.current, ...to });
          requestAnimationFrame(() => (leading = false));
        }
      }
    }
    const lead = (p) => toAll(p.v, p);

    /* ---- going into a pane ---- */
    function leave(p) {
      p.v = { ...viewNow(), keep: true };
      p.tab = app.tabOn();
      const pg = state.pages[p.v.page];
      if (pg && pg.canvas && pg.renderedScale) {
        // what's on the screen now, till it's drawn again
        const c = document.createElement('canvas');
        c.width = pg.canvas.width;
        c.height = pg.canvas.height;
        c.getContext('2d').drawImage(pg.canvas, 0, 0);
        p.sheet.querySelector('canvas').replaceWith(c);
        p.canvasScale = `${p.v.page}|${pg.renderedScale.toFixed(4)}|${p.tab && p.tab.n}`;
      }
      p.said = null;
    }
    /** The viewer into this pane, at its sheet. Of another drawing: that one is shown first. */
    async function wake(p, to) {
      if (p === on || busy || !panes.includes(p)) return false;
      const was = on, tab = p.tab, v = to || p.v;
      if (!app.settle()) return false; // (something half drawn, or asked)
      leave(was);
      const enter = () => {
        on = p;
        p.pick = null;
        p.body.querySelectorAll('.pane-pick').forEach((x) => x.remove());
        p.sheet.hidden = true;
        place();
        viewTo(v);
        p.still = null;
        p.canvasScale = p.said = null;
        show(was);
        heads();
      };
      if (!tab || tab === app.tabOn()) {
        enter();
        app.arrived();
        return true;
      }
      busy = true;
      try {
        still(was);
        if (!(await app.showTab(tab))) return false;
        p.tab = app.tabOn();
        enter();
        return true;
      } finally {
        busy = false;
        heads();
      }
    }
    /** The drawing on screen is another now (a tab was tapped, a file opened, one closed): it's in the pane you're in. */
    function shown() {
      if (!panes.length || busy) return;
      const tab = app.tabOn(), open = app.tabs();
      if (!state.doc) return end(true);
      on.tab = tab;
      for (const p of [...panes]) if (p !== on && !p.pick && !open.includes(p.tab)) drop(p);
      if (panes.length < 2) return end();
      for (const p of panes) {
        if (p === on || p.pick) continue;
        if (live(p)) {
          p.v.page = Math.min(p.v.page, state.pages.length - 1);
          p.still = null;
        } else if (!p.still) continue;
        show(p);
      }
      heads();
    }

    /* ---- one more, one less ---- */
    function start() {
      if (panes.length) return;
      on = newPane({ tab: app.tabOn() });
      panes = [on];
      if (wrap.clientWidth < wrap.clientHeight) dir = 'rows';
    }
    /** One more pane, to choose a sheet for (or with this one: { tab, page }). */
    function add(what) {
      if (!state.doc || busy) return false;
      start();
      if (panes.length >= most()) {
        app.toast(small() ? 'Two sheets fit on this screen' : 'Up to four sheets at once', 2500);
        return false;
      }
      const v = viewNow(), p = newPane({ pick: true });
      panes.splice(panes.indexOf(on) + 1, 0, p);
      place();
      app.setRoom();
      if (v) viewTo({ ...v, fit: v.fit, keep: false });
      heads();
      lit();
      if (what) go(p, what);
      else list(p);
      return true;
    }
    function go(p, { tab, page }) {
      p.tab = tab || app.tabOn();
      p.pick = null;
      p.v = { page: page || 0, scale: state.scale, fit: 'fit-page', x: null };
      return wake(p, p.v);
    }
    function drop(p) {
      if (p.task) p.task.cancel();
      clearTimeout(p.t);
      p.el.remove();
      panes = panes.filter((x) => x !== p);
    }
    async function close(p) {
      if (busy) return;
      if (p === on && panes.length > 1) {
        // the one beside it is the one you're in, first
        const i = panes.indexOf(p), to = [...panes.slice(i + 1), ...panes.slice(0, i).reverse()].find((x) => !x.pick);
        if (to && !(await wake(to))) return;
        if (!to) return end();
      }
      drop(p);
      if (panes.length < 2) return end();
      const v = viewNow();
      place();
      app.setRoom();
      if (v) viewTo({ ...v, keep: !v.fit });
      heads();
    }
    /** One sheet again: the one you're in. */
    function end(quiet) {
      const v = quiet ? null : viewNow();
      for (const p of [...panes]) drop(p);
      on = null;
      together = false;
      place();
      if (v) {
        app.setRoom();
        viewTo({ ...v, keep: !v.fit });
      }
      lit();
    }
    const lit = () => app.lit(panes.length > 1);

    /* ---- choosing a sheet ---- */
    function list(p) {
      p.body.querySelectorAll('.pane-pick').forEach((x) => x.remove());
      const box = document.createElement('div');
      box.className = 'pane-pick';
      box.innerHTML = '<input type="search" placeholder="Find a sheet…" aria-label="Find a sheet" autocomplete="off" spellcheck="false"><div class="pane-list"></div>';
      const q = box.firstChild, out = box.lastChild, sets = app.sheets();
      const draw = () => {
        const w = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        out.innerHTML = sets.map((s, k) => {
          const l = s.list.filter((x) => w.every((y) => `${x.no} ${x.name}`.toLowerCase().includes(y)));
          if (!l.length) return '';
          return `${sets.length > 1 ? `<h4>${esc(s.name)}</h4>` : ''}${l.map((x) => `<button type="button" data-k="${k}" data-page="${x.page}"${s.tab === app.tabOn() && x.page === state.current ? ' class="cur"' : ''}><b>${esc(x.no)}</b> <span>${esc(x.name)}</span></button>`).join('')}`;
        }).join('') || '<p class="muted small">No sheet with that in its name.</p>';
      };
      q.addEventListener('input', draw);
      draw();
      out.addEventListener('click', (e) => {
        const b = e.target.closest('[data-page]');
        if (!b) return;
        const what = { tab: sets[+b.dataset.k].tab, page: +b.dataset.page };
        if (p === on) {
          box.remove();
          viewer.style.visibility = '';
          return void here(what);
        }
        go(p, what);
      });
      p.body.append(box);
      const cur = out.querySelector('.cur');
      if (cur) out.scrollTop = cur.offsetTop - 60;
      if (matchMedia('(hover: hover)').matches) q.focus();
      return box;
    }
    /** Another sheet in the pane you're in. */
    function pickFor(p) {
      const open = p.body.querySelector('.pane-pick');
      viewer.style.visibility = open ? '' : 'hidden';
      if (open) return open.remove();
      list(p);
    }
    async function here({ tab, page }) {
      if (tab && tab !== app.tabOn() && !(await app.showTab(tab))) return;
      viewTo({ page, fit: 'fit-page', scale: state.scale });
      heads();
    }

    /* ---- pulled: a sheet or a tab dragged onto the drawing opens beside it, past the edge of the window in one of its own ---- */
    const ghost = document.createElement('div');
    ghost.className = 'pull-ghost';
    ghost.hidden = true;
    const zone = document.createElement('div');
    zone.className = 'pull-zone';
    zone.hidden = true;
    document.body.append(ghost);
    wrap.append(zone);
    /** held: a finger that waited (one that didn't is scrolling the list). */
    function pull(e, what, from, held) {
      if (!from || e.button !== 0 || (e.pointerType === 'touch' && !held && !from.closest('.pane-head'))) return;
      const x0 = e.clientX, y0 = e.clientY, id = e.pointerId, pane = panes.find((p) => p.head.contains(from));
      let w = null, at = null;
      const out = (m) => m.clientX < -4 || m.clientY < -4 || m.clientX > innerWidth + 4 || m.clientY > innerHeight + 4;
      const move = (m) => {
        if (m.pointerId !== id) return;
        if (!w) {
          if (Math.hypot(m.clientX - x0, m.clientY - y0) < 14) return;
          w = what();
          if (!w || !w.tab) return stop();
          try { from.setPointerCapture(id); } catch (x) { /* gone */ }
          const n = app.nameIn(w.tab, w.page);
          ghost.innerHTML = `${IC('newwindow')}${w.pages && w.pages.length > 1 ? `<b>${w.pages.length} sheets</b>` : `<b>${esc(n.no)}</b> ${esc(n.name)}`}<em></em>`;
          document.documentElement.classList.add('pulling');
        }
        m.preventDefault();
        ghost.hidden = false;
        ghost.style.transform = `translate(${clamp(m.clientX + 12, 0, innerWidth - 120)}px, ${clamp(m.clientY + 12, 0, innerHeight - 40)}px)`;
        const r = wrap.getBoundingClientRect(), over = m.clientX > r.left && m.clientX < r.right && m.clientY > r.top && m.clientY < r.bottom;
        // (onto the Pages list, or another PDF's tab: js/sheets.js has those)
        const to = !out(m) && !pane ? app.over(m, w) : null, says = ghost.querySelector('em');
        at = out(m) && app.canWindow() ? 'window' : to || (over && !pane && panes.length < most() ? 'beside' : null);
        says.textContent = to ? to.say : '';
        ghost.classList.toggle('out', at === 'window' || !!to);
        zone.hidden = at !== 'beside';
      };
      const stop = (m) => {
        for (const [t, f] of evs) document.removeEventListener(t, f, true);
        ghost.hidden = zone.hidden = true;
        document.documentElement.classList.remove('pulling');
        if (!m || m.type !== 'pointerup' || !w) return app.dropped(null);
        // (the click that ends a drag isn't one)
        const eat = (c) => { c.stopPropagation(); c.preventDefault(); };
        window.addEventListener('click', eat, true);
        setTimeout(() => window.removeEventListener('click', eat, true), 60);
        app.dropped(at);
        if (at === 'window') app.toWindow({ ...w, x: m.screenX, y: m.screenY });
        if (at === 'beside') add(w);
      };
      const evs = [['pointermove', move], ['pointerup', stop], ['pointercancel', stop]];
      for (const [t, f] of evs) document.addEventListener(t, f, true);
    }

    viewer.addEventListener('scroll', () => follow(), { passive: true });
    new ResizeObserver(() => panes.length > 1 && (place(), heads())).observe(wrap);
    return {
      add, pull, changed, again, moved, keep, shown, heads, end, follow: () => follow(),
      /** The button: another sheet beside this one; with several, back to this one alone. */
      toggle: () => (panes.length > 1 ? end() : add()),
      get n() { return panes.length > 1 ? panes.length : 1; },
      get panes() { return panes.map((p) => ({ on: p === on, pick: !!p.pick, tab: p.tab, page: p === on ? state.current : p.v && p.v.page, scale: p === on ? state.scale : p.v && p.v.scale, x: p === on ? viewNow().x : p.v && p.v.x, y: p === on ? viewNow().y : p.v && p.v.y, el: p.el })); },
      go: (i) => wake(panes[i]),
      inUse: (t) => panes.length > 1 && panes.some((p) => p.tab === t),
    };
  };
})();
