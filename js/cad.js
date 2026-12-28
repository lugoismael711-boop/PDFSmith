/* PDFSmith — CAD drawings (.dwg, .dxf): read and drawn as PDF sheets by js/cad-worker.js, beside the app, on this device. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  let worker = null, calls = new Map(), nextId = 1, onGot = null;

  function call(what, data = {}, move = []) {
    if (!worker) {
      worker = new Worker(new URL('js/cad-worker.js', location.href));
      worker.onmessage = ({ data: m }) => {
        if (m.got != null) return void (onGot && onGot(m.got, m.of));
        const c = calls.get(m.id);
        calls.delete(m.id);
        if (c) m.err ? c[1](new Error(m.err)) : c[0](m.r);
      };
      worker.onerror = (e) => {
        if (e.preventDefault) e.preventDefault();
        const all = [...calls.values()];
        end();
        all.forEach((c) => c[1](new Error(e.message || 'the CAD reader stopped')));
      };
    }
    const id = nextId++;
    return new Promise((res, rej) => {
      calls.set(id, [res, rej]);
      worker.postMessage({ do: what, id, ...data }, move);
    });
  }
  /** Done with it: its memory goes back to the drawings. */
  function end() {
    if (worker) worker.terminate();
    worker = null;
    onGot = null;
    calls = new Map();
  }
  const isCad = (name, bytes) => /\.(dwg|dxf)$/i.test(name || '') || (!!bytes && /^AC10\d\d|^AutoCAD Binary DXF/.test(String.fromCharCode(...bytes.slice(0, 18))));
  const base = (n) => String(n || '').split(/[\\/]/).pop().replace(/\.(dwg|dxf)$/i, '').trim().toLowerCase();

  PE.cad = {
    isCad, base, end,
    /** { sheets: [{ key, name, views, model, on }], refs: [the drawings it shows that aren't in it] } */
    open: (name, bytes) => { end(); return call('open', { name, bytes: bytes.slice().buffer }); },
    refs: (files) => call('refs', { files }),
    /** { pdf, missing }: these sheets as a PDF. got(i, of): the one being drawn. */
    make(keys, got) {
      onGot = got;
      return call('make', { keys, known: PE.geo.SCALE_PRESETS });
    },
  };
})();
