/* The toolbars, one on each side of the drawing: any tool dragged to where it's wanted, along its bar or onto another; a bar
 * that's full gets another row or column. View › Arrange toolbars has every tool and command, to add one or take one off.
 * Kept on this device (pe:bars). */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {}), F = PE.frame, { T, GROUPS, PANELS } = F.parts;
  const $ = (id) => document.getElementById(id), KEY = 'pe:bars', SIDES = ['t', 'l', 'r', 'b'];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const root = $('app'), main = document.querySelector('.main'), wrap = document.querySelector('.viewer-wrap');
  const bars = { t: $('bar-t'), l: $('strip-l'), r: $('strip-r'), b: $('bar-b') };
  const WHERE = { t: 'at the top', l: 'on the left', r: 'on the right', b: 'at the bottom' };
  const WIDE = { 'w:zoom': 'Zoom', 'w:page': 'Sheet number' }; // (they need the width: along the top or the bottom)
  const flat = (s) => s === 't' || s === 'b';

  /* ---- what's on each bar: panel:<panel>, g:<a group's first tool>, a tool, action:<command>, w:<zoom, page>; '|': a line ---- */
  const USUAL = {
    t: [],
    l: PANELS.map((p) => `panel:${p[0]}`),
    r: GROUPS.map((g) => (g ? `g:${g[0]}` : '|')),
    b: ['action:toggle-markups', '|', 'action:view-mode', 'action:split', 'action:fit-page', 'action:fit-width', '|', 'pan', 'select', 'selectbox', 'seltext', '|', 'action:snap-drawing', '|', 'w:zoom', '|', 'w:page'],
  };
  const usualIds = new Set(SIDES.flatMap((s) => USUAL[s]).filter((x) => x !== '|'));
  const COMMANDS = F.commands(); // [[heading, [{ id, icon, name, tip }]]]: everything in the menus that has a picture
  const byId = new Map(COMMANDS.flatMap(([, list]) => list).map((c) => [c.id, c]));
  for (const id of usualIds) if (T[id] && !byId.has(id)) byId.set(id, { id, icon: T[id][0], name: T[id][1], tip: T[id][2] });
  const known = (id) => usualIds.has(id) || byId.has(id);
  const groupOf = (id) => (id.startsWith('g:') ? GROUPS.findIndex((g) => g && g[0] === id.slice(2)) : -1);

  const nodes = new Map(); // id -> its button (those of the usual bars from the start, the others when they're first used)
  document.querySelectorAll('[data-bar]').forEach((el) => nodes.set(el.dataset.bar, el));
  const store = document.createElement('div'); // the ones taken off: the app still finds them
  store.hidden = true;
  store.id = 'bars-off';
  root.append(store);

  function node(id) {
    if (nodes.has(id)) return nodes.get(id);
    const c = byId.get(id), act = id.startsWith('action:'), b = document.createElement('button');
    b.type = 'button';
    b.className = `tb${act ? '' : ' tool'}`;
    b.dataset.bar = id;
    b.dataset[act ? 'action' : 'tool'] = act ? id.slice(7) : id;
    if (F.hasMore(id)) {
      b.classList.add('more');
      b.dataset.solo = id;
    }
    b.title = c.tip;
    b.setAttribute('aria-label', c.name);
    b.innerHTML = `<i data-icon="${c.icon}"></i><span class="nm">${esc(c.name)}</span>`;
    PE.icons.hydrate(b);
    nodes.set(id, b);
    return b;
  }
  function nameOf(id) {
    if (id.startsWith('panel:')) return F.panelName(id.slice(6));
    if (WIDE[id]) return WIDE[id];
    const g = groupOf(id);
    if (g >= 0 && GROUPS[g].length > 4) return `${GROUPS[g].slice(0, 2).map((t) => T[t][1]).join(', ')} +${GROUPS[g].length - 2}`;
    return g >= 0 ? GROUPS[g].map((t) => T[t][1]).join(', ') : (byId.get(id) || { name: id }).name;
  }
  function iconOf(id) {
    if (id === 'w:zoom') return 'zoomin';
    if (id === 'w:page') return 'file';
    if (id.startsWith('panel:')) return PANELS.find((p) => p[0] === id.slice(6))[1];
    return groupOf(id) >= 0 ? T[id.slice(2)][0] : byId.get(id).icon;
  }

  /* ---- the arrangement ---- */
  let lay = null; // { t, l, r, b: [ids], off: [ids of the usual ones taken off] }
  const copy = (v) => Object.fromEntries([...SIDES, 'off'].map((s) => [s, (v[s] || []).slice()]));
  const same = (a, b) => [...SIDES, 'off'].every((s) => (a[s] || []).join() === (b[s] || []).join());
  /** No line first, last or next to another. */
  const tidy = (v) => {
    for (const s of SIDES) v[s] = v[s].filter((x, i, a) => x !== '|' || (i && a[i - 1] !== '|' && a.slice(i).some((y) => y !== '|')));
    return v;
  };
  function read() {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* the usual ones */ }
    if (!v || typeof v !== 'object') return copy(USUAL);
    const seen = new Set(), out = { off: [] };
    for (const s of SIDES) {
      out[s] = (Array.isArray(v[s]) ? v[s] : []).filter((id) => {
        if (id === '|') return true;
        if (typeof id !== 'string' || !known(id) || seen.has(id) || (WIDE[id] && !flat(s))) return false;
        return seen.add(id);
      });
    }
    for (const id of Array.isArray(v.off) ? v.off : []) if (usualIds.has(id) && !seen.has(id)) { seen.add(id); out.off.push(id); }
    // one that came with a newer PDFSmith: after the one it's usually after
    for (const s of SIDES) {
      USUAL[s].forEach((id, k) => {
        if (id === '|' || seen.has(id)) return;
        seen.add(id);
        putBack(out, s, k);
      });
    }
    return tidy(out);
  }
  function putBack(v, s, k) {
    const before = USUAL[s].slice(0, k).reverse().find((x) => x !== '|' && SIDES.some((q) => v[q].includes(x) && (flat(q) || !WIDE[USUAL[s][k]])));
    const at = before ? SIDES.find((q) => v[q].includes(before)) : s;
    v[at].splice(before ? v[at].indexOf(before) + 1 : 0, 0, USUAL[s][k]);
  }
  function keep() {
    try {
      if (same(lay, copy(USUAL))) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify(lay));
    } catch (e) { /* until PDFSmith is closed */ }
  }

  let at = new Map(); // a bar's child -> its place in lay[side]
  function show() {
    at = new Map();
    for (const s of SIDES) {
      const bar = bars[s], end = s === 'b' ? bar.querySelector('.st-info') : null;
      [...bar.children].forEach((c) => { if (c.dataset.bar) store.append(c); else if (c.matches('hr, .sep')) c.remove(); });
      lay[s].forEach((id, k) => {
        const el = id === '|' ? document.createElement(flat(s) ? 'span' : 'hr') : node(id);
        if (id === '|' && flat(s)) el.className = 'sep';
        at.set(el, k);
        bar.insertBefore(el, end);
      });
      bar.classList.toggle('none', !lay[s].length);
    }
    fit();
    app.lit();
  }
  /** The strips at the sides: as many columns as their tools need (the rows of the other two come by themselves). */
  function fit() {
    const H = main.clientHeight - 6, names = root.classList.contains('names'), W = main.clientWidth;
    if (H <= 0) return;
    for (const s of ['l', 'r']) {
      const bar = bars[s], kids = [...bar.children].map((c) => !!c.dataset.bar && getComputedStyle(c).display !== 'none' ? 1 : c.matches('hr') ? 0 : -1).filter((x) => x >= 0);
      const lines = (tool) => {
        let cols = 1, y = 0;
        for (const k of kids) {
          const h = k ? tool : 5;
          if (y && y + 1 + h > H) { cols++; y = 0; }
          y += (y ? 1 : 0) + h;
        }
        return cols;
      };
      let cols = lines(names ? 46 : 34);
      if (cols > 1) cols = Math.max(2, lines(names ? 48 : 38));
      const cell = names ? 70 : 46, most = Math.max(1, Math.floor((W * 0.4) / cell)), now = Math.min(cols, most);
      bar.classList.toggle('wide', cols > 1);
      bar.style.setProperty('--cols', cols);
      root.style.setProperty(s === 'l' ? '--wl' : '--wr', kids.some(Boolean) ? `${now * cell + (names ? 2 : 4)}px` : '0px');
    }
    root.style.setProperty('--foot', `${bars.b.offsetHeight}px`);
    if (root.classList.contains('bars-drag') || arranging) zones();
  }
  /** The empty sides, while a tool is on its way: a place over the drawing's edge to drop it. */
  function zones() {
    const r = main.getBoundingClientRect(), full = (s) => (bars[s].classList.contains('none') ? 0 : bars[s].offsetWidth), l = r.left + full('l'); // (the top one's: between the sides)
    for (const s of SIDES) {
      const z = bars[s];
      if (!z.classList.contains('none') || s === 'b') {
        z.removeAttribute('data-zone');
        ['left', 'top', 'width', 'height'].forEach((k) => z.style.removeProperty(k));
        continue;
      }
      z.dataset.zone = s === 't' ? 'Drop here for a bar at the top' : '';
      z.style.left = `${s === 'r' ? r.right - 50 : s === 't' ? l : r.left}px`;
      z.style.top = `${r.top}px`;
      z.style.width = `${s === 't' ? r.right - full('r') - l : 50}px`;
      z.style.height = `${s === 't' ? 46 : r.height}px`;
    }
  }

  /** A tool to a side (k: its place there), or off the bars (side ''). What it was before, for Undo; null when nothing changed. */
  function move(id, side, k) {
    const was = copy(lay), v = copy(lay);
    for (const s of SIDES) {
      const i = v[s].indexOf(id);
      if (i < 0) continue;
      v[s].splice(i, 1);
      if (s === side && k > i) k--;
    }
    v.off = v.off.filter((x) => x !== id);
    if (side) v[side].splice(k == null ? v[side].length : k, 0, id);
    else if (usualIds.has(id)) v.off.push(id);
    tidy(v);
    if (same(was, v)) return null;
    set(v);
    return was;
  }
  function set(v) {
    lay = v;
    keep();
    show();
    if (arranging) tray();
  }
  const has = (id) => !!lay && SIDES.some((s) => lay[s].includes(id));

  /* ---- dragging: a mouse at once; a finger or the Pencil once it's held a moment (at once while arranging) ---- */
  let d = null, noClick = 0;
  const ghost = document.createElement('div'), mark = document.createElement('div');
  ghost.className = 'bar-ghost';
  mark.className = 'bar-mark';
  ghost.hidden = mark.hidden = true;
  document.body.append(ghost, mark);
  const inBar = (x, y) => SIDES.find((s) => {
    const r = bars[s].getBoundingClientRect();
    return r.width && r.height && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
  /** What a press is on: { id, from: 'bar' | 'menu' | 'tray' }. */
  function source(e) {
    const chip = e.target.closest('[data-bar-add]');
    if (chip) return { id: chip.dataset.barAdd, from: 'tray' };
    const row = e.target.closest('.bar-menu [data-tool], .bar-menu [data-action]');
    if (row) {
      const id = row.dataset.tool || `action:${row.dataset.action}`;
      return byId.has(id) ? { id, from: 'menu' } : null;
    }
    const bar = e.target.closest('[data-side]');
    if (!bar || (!arranging && e.target.closest('input, select'))) return null;
    // (by where it is: one that's grayed out doesn't answer for itself)
    const el = [...bar.children].find((c) => {
      const r = c.dataset.bar && c.getBoundingClientRect();
      return r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    });
    return el ? { id: el.dataset.bar, from: 'bar', el } : null;
  }
  document.addEventListener('pointerdown', (e) => {
    noClick = 0;
    if (d || e.button || !e.isPrimary) return;
    const src = source(e);
    if (!src) return;
    if (arranging && src.from === 'bar' && e.target.closest('input, select')) e.preventDefault();
    const now = e.pointerType === 'mouse' || (arranging && src.from === 'bar');
    d = { ...src, now, pid: e.pointerId, touch: e.pointerType !== 'mouse', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, up: false, moved: false, at: null };
    if (!now) d.timer = setTimeout(() => d && lift(), 320);
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.pid) return;
    d.x = e.clientX;
    d.y = e.clientY;
    const far = Math.hypot(d.x - d.x0, d.y - d.y0);
    if (!d.up) {
      if (d.now ? far > 6 : far <= 12) { if (d.now) lift(); } else if (!d.now) return stop(); // (a finger scrolling)
      if (!d || !d.up) return;
    }
    if (far > 6 && !d.moved) {
      d.moved = true;
      if (d.from === 'menu') app.shut(); // (held and let go: that's still picking it)
    }
    over();
  }, true);
  document.addEventListener('pointerup', (e) => {
    if (!d || e.pointerId !== d.pid) return;
    const was = d;
    if (was.up && was.moved) {
      noClick = Date.now();
      over();
      drop();
    }
    stop();
  }, true);
  document.addEventListener('pointercancel', (e) => d && e.pointerId === d.pid && stop(), true);
  // (let go of over a button: that isn't a press of it)
  document.addEventListener('click', (e) => {
    const dragged = e.isTrusted && noClick && Date.now() - noClick < 500;
    noClick = 0;
    if (!dragged && !(arranging && e.target.closest('[data-side]'))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  const still = (e) => { if (d && d.up) e.cancelable && e.preventDefault(); };
  for (const el of [...SIDES.map((s) => bars[s]), $('menu-box')]) el.addEventListener('touchmove', still, { passive: false });
  document.addEventListener('contextmenu', (e) => { if (d && d.touch) e.preventDefault(); }, true);

  let slide = 0;
  function lift() {
    clearTimeout(d.timer);
    d.up = true;
    ghost.innerHTML = `<i data-icon="${iconOf(d.id)}"></i><span>${esc(nameOf(d.id))}</span>`;
    PE.icons.hydrate(ghost);
    ghost.classList.toggle('touch', d.touch);
    ghost.hidden = false;
    if (d.el) d.el.classList.add('lifted');
    root.classList.add('bars-drag');
    document.documentElement.classList.add('bars-moving');
    zones();
    // a bar that slides (on a phone) goes along when the tool is at its end
    slide = setInterval(() => {
      const s = d && inBar(d.x, d.y), bar = s && bars[s];
      if (!bar || bar.scrollWidth <= bar.clientWidth + 1) return;
      const r = bar.getBoundingClientRect(), by = d.x < r.left + 36 ? -9 : d.x > r.right - 36 ? 9 : 0;
      if (by) { bar.scrollLeft += by; over(); }
    }, 30);
    over();
  }
  /** Where it would go, shown by a line. */
  function over() {
    ghost.style.transform = `translate(${Math.round(Math.max(4, Math.min(innerWidth - ghost.offsetWidth - 4, d.x - (d.touch ? ghost.offsetWidth / 2 : -14))))}px, ${Math.round(Math.max(4, Math.min(innerHeight - ghost.offsetHeight - 4, d.y + (d.touch ? -58 : 12))))}px)`;
    const s = inBar(d.x, d.y), tr = $('bar-tray');
    d.at = null;
    SIDES.forEach((q) => bars[q].classList.toggle('over', q === s && !(WIDE[d.id] && !flat(s))));
    if (tr) tr.classList.toggle('over', !s && arranging && d.from === 'bar' && within(tr));
    if (!s || (WIDE[d.id] && !flat(s))) {
      d.no = !!s;
      if (!s && arranging && d.from === 'bar' && within(tr)) d.at = { side: '' };
      mark.hidden = true;
      return;
    }
    d.no = false;
    let best = null;
    for (const c of bars[s].children) {
      if (!c.dataset.bar) continue;
      const r = c.getBoundingClientRect();
      if (!r.width) continue;
      const far = Math.hypot(Math.max(r.left - d.x, 0, d.x - r.right), Math.max(r.top - d.y, 0, d.y - r.bottom)) + 0.01 * Math.hypot(d.x - (r.left + r.right) / 2, d.y - (r.top + r.bottom) / 2);
      if (!best || far < best.far) best = { far, r, c };
    }
    if (!best) {
      d.at = { side: s, k: 0 };
      mark.hidden = true;
      return;
    }
    const { r, c } = best, after = flat(s) ? d.x > (r.left + r.right) / 2 : d.y > (r.top + r.bottom) / 2;
    d.at = { side: s, k: at.get(c) + (after ? 1 : 0) };
    const box = flat(s) ? [after ? r.right : r.left - 2, r.top + 2, 3, r.height - 4] : [r.left + 2, after ? r.bottom - 1 : r.top - 2, r.width - 4, 3];
    ['left', 'top', 'width', 'height'].forEach((k, i) => (mark.style[k] = `${Math.round(box[i])}px`));
    mark.hidden = false;
  }
  const within = (el) => {
    const r = el.getBoundingClientRect();
    return d.x >= r.left && d.x <= r.right && d.y >= r.top && d.y <= r.bottom;
  };
  function drop() {
    if (d.no) return app.toast(`${nameOf(d.id)}: along the top or the bottom, where there's room for it`, 3500);
    if (!d.at) return;
    const { id } = d, { side, k } = d.at, was = move(id, side, k);
    if (was && !arranging) app.toastAction(`${nameOf(id)}: ${WHERE[side]} now`, 'Undo', () => set(was), 5000);
  }
  function stop() {
    if (!d) return;
    clearTimeout(d.timer);
    clearInterval(slide);
    if (d.el) d.el.classList.remove('lifted');
    d = null;
    ghost.hidden = mark.hidden = true;
    root.classList.remove('bars-drag');
    document.documentElement.classList.remove('bars-moving');
    SIDES.forEach((s) => bars[s].classList.remove('over'));
    if ($('bar-tray')) $('bar-tray').classList.remove('over');
  }

  /* ---- View › Arrange toolbars: every tool and command, to drag onto a side; what's on a bar dragged here is taken off ---- */
  let arranging = false;
  function tray() {
    let el = $('bar-tray');
    if (!el) {
      el = document.createElement('section');
      el.id = 'bar-tray';
      el.className = 'bar-tray';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Arrange the toolbars');
      el.innerHTML = '<header><b>Toolbars</b><span class="grow"></span><button type="button" class="btn small" data-bars="usual">Usual toolbars</button><button type="button" class="btn small primary" data-bars="done">Done</button></header>' +
        `<p class="muted small">${matchMedia('(pointer: coarse)').matches ? 'Hold a tool here, then drag it to any side.' : 'Drag a tool to any side.'} Drag one from a bar back here to take it off.</p><div class="bt-list"></div>`;
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-bars]'), c = e.target.closest('[data-bar-add]');
        if (b && b.dataset.bars === 'done') return arrange(false);
        if (b) return usual();
        if (c) tap(c.dataset.barAdd);
      });
      el.addEventListener('touchmove', still, { passive: false });
      wrap.append(el);
    }
    const chip = (id) => `<button type="button" class="bt-chip${has(id) ? ' on' : ''}" data-bar-add="${esc(id)}" aria-pressed="${has(id)}" title="${esc(nameOf(id))}"><i data-icon="${iconOf(id)}"></i><span>${esc(nameOf(id))}</span></button>`;
    const there = (c) => { const m = document.querySelector(`#menu-box [data-action="${c.id.slice(7)}"]`); return !c.id.startsWith('action:') || !m || !m.hidden; };
    const list = el.querySelector('.bt-list'), y = list.scrollTop;
    list.innerHTML = [...(lay.off.length ? [['Taken off', lay.off]] : []), ...COMMANDS.map(([h, cs]) => [h, cs.filter(there).map((c) => c.id)])]
      .map(([h, ids]) => `<h4>${esc(h)}</h4><div class="bt-row">${ids.map(chip).join('')}</div>`).join('');
    PE.icons.hydrate(list);
    list.scrollTop = y;
    el.querySelector('[data-bars="usual"]').disabled = same(lay, copy(USUAL));
  }
  /** A tap on one there: onto the top bar (one of the usual ones: back to its place), or off the bars. */
  function tap(id) {
    if (has(id)) return move(id, '');
    const s = SIDES.find((q) => USUAL[q].includes(id));
    if (!s) return move(id, 't');
    const v = copy(lay);
    v.off = v.off.filter((x) => x !== id);
    putBack(v, s, USUAL[s].indexOf(id));
    set(tidy(v));
  }
  function usual() {
    const was = copy(lay);
    set(copy(USUAL));
    app.toastAction('The usual toolbars are back', 'Undo', () => set(was), 6000);
  }
  function arrange(on = !arranging) {
    arranging = on;
    root.classList.toggle('bars-arrange', on);
    if (on) {
      tray();
      zones();
    } else if ($('bar-tray')) $('bar-tray').remove();
    app.arranging(on);
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !(d && d.up) && !arranging) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (d) stop();
    else arrange(false);
  }, true);

  /** app: { toast, toastAction, shut() the menus, lit() what's on, arranging(on) } */
  let app = null;
  PE.bars = {
    start(a) {
      app = a;
      lay = read();
      show();
      new ResizeObserver(fit).observe(main);
      new ResizeObserver(() => root.style.setProperty('--foot', `${bars.b.offsetHeight}px`)).observe(bars.b);
      window.addEventListener('storage', (e) => { // (another window of PDFSmith)
        if (e.key !== KEY) return;
        lay = read();
        show();
      });
    },
    fit, has, arrange, get arranging() { return arranging; }, get now() { return copy(lay); },
  };
})();
