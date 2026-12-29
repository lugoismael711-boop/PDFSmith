/* The panel on the left (Pages, Sheets, Spaces, Properties…) and the Markups list, made wider or taller by their edge: dragged with
 * the mouse, a finger or the Pencil; kept on this device; tapped twice, back to the usual size. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  /** app: { read(k), keep(k, v), moved() } — moved: the drawing has another size now. */
  PE.panes = function (app) {
    const main = document.querySelector('.main'), panel = document.getElementById('dock'), list = document.getElementById('markups'), root = document.getElementById('app');
    const PANES = [
      // side: what's dragged is its right edge; else its top one
      { el: panel, side: true, prop: '--dock-w', key: 'pe:dockW', least: 200, most: () => Math.max(240, main.clientWidth - (getComputedStyle(panel).position === 'absolute' ? panel.offsetLeft + 40 : 330)), name: 'Panel width' },
      { el: list, side: false, prop: '--list-h', key: 'pe:listH', least: 96, most: () => Math.max(140, main.clientHeight + list.offsetHeight - 190), name: 'Markups list height' },
    ];
    for (const p of PANES) {
      const bar = document.createElement('div');
      bar.className = `pane-grip ${p.side ? 'x' : 'y'}`;
      bar.tabIndex = 0;
      bar.title = `Drag to make it ${p.side ? 'wider or narrower' : 'taller or shorter'}. Double-click: the usual size`;
      for (const [k, v] of Object.entries({ role: 'separator', 'aria-orientation': p.side ? 'vertical' : 'horizontal', 'aria-label': p.name })) bar.setAttribute(k, v);
      bar.innerHTML = '<i></i>';
      p.el.append(bar);
      const size = () => (p.side ? p.el.offsetWidth : p.el.offsetHeight), fit = (n) => Math.round(Math.max(p.least, Math.min(p.most(), n)));
      const put = (n) => { if (n) root.style.setProperty(p.prop, `${fit(n)}px`); else root.style.removeProperty(p.prop); };
      const keep = (n) => { put(n); app.keep(p.key, n ? fit(n) : 0); app.moved(); };
      p.again = () => { const n = +app.read(p.key) || 0; if (n) put(n); };
      let from = null, tapped = 0;
      bar.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        e.preventDefault();
        e.stopPropagation();
        try { bar.setPointerCapture(e.pointerId); } catch (err) { /* let go already */ }
        from = { id: e.pointerId, at: p.side ? e.clientX : e.clientY, n: size(), now: 0 };
        bar.classList.add('on');
      });
      bar.addEventListener('pointermove', (e) => {
        if (!from || e.pointerId !== from.id) return;
        const d = p.side ? e.clientX - from.at : from.at - e.clientY;
        if (!from.now && Math.abs(d) < 3) return;
        put((from.now = fit(from.n + d)));
      });
      const up = (e) => {
        if (!from || e.pointerId !== from.id) return;
        const f = from, now = Date.now();
        from = null;
        bar.classList.remove('on');
        if (f.now) return keep(f.now);
        if (e.type !== 'pointerup') return;
        if (now - tapped < 400) keep(0);
        tapped = now;
      };
      for (const k of ['pointerup', 'pointercancel']) bar.addEventListener(k, up);
      // (a finger on it isn't a tap on what's under it, nor the page scrolling)
      for (const k of ['touchstart', 'touchmove', 'touchend']) bar.addEventListener(k, (e) => e.cancelable && e.preventDefault(), { passive: false });
      bar.addEventListener('keydown', (e) => {
        const d = (p.side ? { ArrowLeft: -20, ArrowRight: 20 } : { ArrowDown: -20, ArrowUp: 20 })[e.key];
        if (!d) return;
        e.preventDefault();
        e.stopPropagation();
        keep(size() + d);
      });
      p.again();
    }
    // a smaller window (the iPad turned): each still fits
    let t = 0;
    addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => PANES.forEach((p) => p.again()), 120); });
  };
})();
