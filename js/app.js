/* PDFSmith — main application. */
(function () {
  'use strict';
  const PE = window.PE;
  const G = PE.geo;
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const SVGNS = 'http://www.w3.org/2000/svg';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
        return true;
      } catch (e) {
        return false;
      }
    },
    del(k) {
      try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
    },
  };

  /** Each drawing's work as you go (its markups, scales, schedules…), kept on this device, offline or not: in its
   *  database — room for big sets (localStorage holds about 5 MB, for everything) — else in localStorage. */
  const docStore = {
    ls: (k) => 'pe:doc:' + k,
    async get(k) {
      let db = null;
      try {
        const rec = await projectsDB.run(['docs'], 'readonly', (t) => t.objectStore('docs').get(k));
        db = rec && rec.json ? JSON.parse(rec.json) : null;
      } catch (e) {
        db = null;
      }
      const ls = store.get(this.ls(k), null);
      // the newer of the two (an older PDFSmith kept it in localStorage: it moves over with the next change)
      return db && (!ls || (db.t || 0) >= (ls.t || 0)) ? db : ls || db;
    },
    /** Kept: 'db' (the database), 'ls' (localStorage, the database couldn't), '' (neither could). */
    async set(k, data) {
      let json;
      try {
        json = JSON.stringify(data);
      } catch (e) {
        return '';
      }
      const ok = await projectsDB.run(['docs'], 'readwrite', (t) => t.objectStore('docs').put({ id: k, json, t: data.t || Date.now() }));
      if (ok) {
        store.del(this.ls(k)); // in the database now: localStorage's room left for the rest
        return 'db';
      }
      try {
        localStorage.setItem(this.ls(k), json);
        return 'ls';
      } catch (e) {
        return '';
      }
    },
    async del(k) {
      store.del(this.ls(k));
      await projectsDB.run(['docs'], 'readwrite', (t) => t.objectStore('docs').delete(k));
    },
    /** Every drawing's work kept here (for which photos are still used) — null when it can't be read. */
    async all() {
      const recs = await projectsDB.run(['docs'], 'readonly', (t) => t.objectStore('docs').getAll());
      if (!Array.isArray(recs)) return null;
      const out = [];
      for (const r of recs) {
        try {
          out.push(JSON.parse(r.json));
        } catch (e) { /* a broken one: skipped */ }
      }
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith('pe:doc:')) out.push(store.get(key, null));
        }
      } catch (e) {
        return null;
      }
      return out.filter(Boolean);
    },
  };

  /* ---------------- tools & defaults ---------------- */
  const DEFAULT_STYLES = {
    pen: { stroke: '#e53935', width: 2, opacity: 1, pressure: true },
    highlight: { stroke: '#ffd600', width: 14, opacity: 0.5 },
    line: { stroke: '#e53935', width: 2, opacity: 1 },
    arrow: { stroke: '#e53935', width: 2, opacity: 1 },
    rect: { stroke: '#e53935', width: 2, opacity: 1, fill: null, fillOpacity: 0.3 },
    ellipse: { stroke: '#e53935', width: 2, opacity: 1, fill: null, fillOpacity: 0.3 },
    cloud: { stroke: '#e53935', width: 2, opacity: 1, fill: null, fillOpacity: 0.2 },
    polycloud: { stroke: '#e53935', width: 2, opacity: 1, fill: null, fillOpacity: 0.2 },
    polyline: { stroke: '#1e88e5', width: 2, opacity: 1 },
    polygon: { stroke: '#1e88e5', width: 2, opacity: 1, fill: null, fillOpacity: 0.3 },
    text: { stroke: '#111111', width: 0, opacity: 1, fill: null, fillOpacity: 1, fontSize: 12 },
    callout: { stroke: '#e53935', width: 1, opacity: 1, fill: '#ffffff', fillOpacity: 1, fontSize: 11 },
    stamp: { stroke: '#2e7d32', width: 2, opacity: 0.9, fill: null, fillOpacity: 0.1, fontSize: 20 },
    calibrate: { stroke: '#ff6d00', width: 1.5, opacity: 1 },
    region: { stroke: '#e65100', width: 1.5, opacity: 1, dash: true, fill: '#ff9800', fillOpacity: 0.12 },
    dimension: { stroke: '#e53935', width: 1.5, opacity: 1, fontSize: 12 },
    length: { stroke: '#1e88e5', width: 1.5, opacity: 1, fontSize: 10 },
    polylength: { stroke: '#1e88e5', width: 1.5, opacity: 1, fontSize: 10 },
    perimeter: { stroke: '#00897b', width: 1.5, opacity: 1, fontSize: 10 },
    area: { stroke: '#8e24aa', width: 1.5, opacity: 1, fill: '#ce93d8', fillOpacity: 0.35, fontSize: 10 },
    count: { stroke: '#e53935', width: 1.5, opacity: 1, fill: null, fillOpacity: 0.3, fontSize: 12 },
    arearect: { stroke: '#8e24aa', width: 1.5, opacity: 1, fill: '#ce93d8', fillOpacity: 0.35, fontSize: 10 },
    volume: { stroke: '#6d4c41', width: 1.5, opacity: 1, fill: '#bcaaa4', fillOpacity: 0.4, fontSize: 10, depth: 0.5 },
    diameter: { stroke: '#1e88e5', width: 1.5, opacity: 1, fill: null, fillOpacity: 0.25, fontSize: 10 },
    angle: { stroke: '#f4511e', width: 1.5, opacity: 1, fontSize: 10 },
    cutout: { stroke: '#d32f2f', width: 1, opacity: 1, dash: true },
    image: { stroke: '#1f6feb', width: 0, opacity: 1 },
    punch: { stroke: '#d32f2f', width: 1, opacity: 1, fontSize: 14 },
    space: { stroke: '#1565c0', width: 1.5, opacity: 0.9, fill: '#1565c0', fillOpacity: 0.07, dash: true, fontSize: 11 },
    spacerect: { stroke: '#1565c0', width: 1.5, opacity: 0.9, fill: '#1565c0', fillOpacity: 0.07, dash: true, fontSize: 11 },
    viewport: { stroke: '#00838f', width: 1.25, opacity: 0.95, dash: true, fontSize: 10 },
    legend: { stroke: '#37474f', width: 1, opacity: 1, fill: null, fillOpacity: 0.94, fontSize: 10 },
    link: { stroke: '#1565c0', width: 0.6, opacity: 0.85, fill: '#2196f3', fillOpacity: 0.12 },
  };
  const TOOL_LABELS = { select: 'Select', selectbox: 'Select Multiple', pan: 'Pan', calibrate: 'Calibrate', region: 'Page region', ...G.TYPE_NAMES, arearect: 'Area (rectangle)', cutout: 'Cutout', eraser: 'Eraser', spacerect: 'Space (rectangle)', write: 'Write' };
  const DRAG_TOOLS = new Set(['pen', 'highlight', 'line', 'arrow', 'rect', 'ellipse', 'cloud', 'text', 'callout', 'length', 'calibrate', 'arearect', 'diameter', 'dimension', 'spacerect', 'region', 'viewport', 'link']);
  const MULTI_TOOLS = new Set(['polycloud', 'polyline', 'polygon', 'polylength', 'perimeter', 'area', 'count', 'volume', 'angle', 'cutout', 'space']);
  const LINE_TOOLS = new Set(['line', 'arrow', 'length', 'calibrate', 'diameter', 'dimension']);
  const BOX_TOOLS = new Set(['rect', 'ellipse', 'cloud', 'text', 'arearect', 'spacerect', 'viewport', 'link']);
  const FILL_TYPES = new Set(['rect', 'ellipse', 'cloud', 'polycloud', 'polygon', 'text', 'callout', 'stamp', 'area', 'count', 'arearect', 'volume', 'diameter', 'space', 'spacerect', 'legend']);
  const FONT_TYPES = new Set(['dimension', 'text', 'callout', 'stamp', 'length', 'polylength', 'perimeter', 'area', 'count', 'arearect', 'volume', 'diameter', 'angle', 'punch', 'space', 'spacerect', 'viewport', 'legend']);
  /** Not markups in the lists and exports: spaces (rooms…), viewports (a detail's scale) and links to other sheets. */
  const listed = (a) => a.type !== 'space' && a.type !== 'viewport' && a.type !== 'link';
  /** How many markups a project has, for its card (links to sheets aren't counted). */
  const nMarkups = () => state.annots.filter((a) => a.type !== 'link').length;
  /** Measuring tools that need the sheet's scale (Count and Angle don't). */
  const SCALE_TOOLS = new Set(['length', 'polylength', 'perimeter', 'area', 'arearect', 'volume', 'diameter']);
  // tools that create a markup of a different type
  const TOOL_TYPE = { arearect: 'area', spacerect: 'space' };
  const toolType = (t) => TOOL_TYPE[t] || t;
  const TEXT_TYPES = new Set(['text', 'callout', 'stamp']);
  const MIN_POINTS = { polycloud: 3, polyline: 2, polygon: 3, polylength: 2, perimeter: 3, area: 3, count: 1, volume: 3, angle: 3, cutout: 3, space: 3 };
  const HINTS = {
    select: 'Click a markup to select · Shift-click adds more · drag to move · drag handles to reshape · drag empty space to pan',
    selectbox: 'Select Multiple: drag a box around markups, or tap each one (again to take it out) · drag one of them to move them all · tap empty paper to start over',
    pan: 'Drag to pan · Ctrl+wheel or pinch to zoom',
    calibrate: 'Drag (or click two points) along a known dimension',
    multi: 'Tap to add points · double-tap, ✓ Done or Enter to finish · Backspace removes the last · Esc cancels',
    count: 'Click each item · Enter or double-click to finish',
    drag: 'Drag to draw (or click start and end) · hold Shift to constrain',
    pen: 'Drag to draw freehand · for notes, ✍ Write gives you a pad to write on, big and neat — or turns it into text',
    write: 'Write: tap where the note goes — write big on the pad, and it\'s placed small and neat (or as text)',
    stamp: 'Stamp: tap the drawing where it goes — tap Stamp again for the Stamps list',
    dimension: 'Draw the dimension line, then type its value — or press Done to leave it blank',
    eraser: 'Drag over markups to erase them · the eraser end of a pen works with any tool',
    image: 'Tap where the photo goes, then take a photo or choose one · to attach photos to a markup, select it and tap Add photo',
    punch: 'Punch: tap the spot that needs fixing, then take a photo and describe it',
    space: 'Space: tap each corner like a polyline · tap the first corner, double-tap or ✓ Done to finish · it snaps to the walls',
    spacerect: 'Space: drag a rectangle over the room or area',
    viewport: 'Viewport: drag a box around a detail drawn at its own scale — measurements you start inside it use that scale',
    legend: 'Legend: tap where it goes — it lists the markups on this sheet (or every sheet) with their symbol, count and quantity, and keeps up',
    link: 'Link: drag a box over a callout or a note, then pick the sheet it goes to · tap a link to select it: drag it to move it, a corner to resize it · with Select or Pan, a tap on a link goes to its sheet',
  };

  const T = (name, tool, style, extra) => ({ name, tool, style: { ...DEFAULT_STYLES[tool], ...style }, ...(extra || {}) });
  const DEFAULT_SETS = [
    {
      name: 'Markup', items: [
        T('Revision Cloud', 'cloud', { stroke: '#e53935', width: 2 }, { subject: 'Revision Cloud' }),
        T('Cloud+ (polygon)', 'polycloud', { stroke: '#e53935', width: 2 }, { subject: 'Revision Cloud' }),
        T('Callout', 'callout', { stroke: '#e53935', fontSize: 11 }, { subject: 'Callout' }),
        T('Note', 'text', { stroke: '#1565c0', fontSize: 12, width: 1, fill: '#fff9c4' }, { subject: 'Note' }),
        T('Arrow', 'arrow', { stroke: '#e53935', width: 2 }, { subject: 'Arrow' }),
        T('Highlighter (yellow)', 'highlight', { stroke: '#ffd600', width: 14, opacity: 0.5 }, { subject: 'Highlight' }),
        T('Highlighter (green)', 'highlight', { stroke: '#76ff03', width: 14, opacity: 0.45 }, { subject: 'Highlight' }),
      ],
    },
    {
      name: 'Review Stamps', items: [
        T('Approved', 'stamp', { stroke: '#2e7d32', fontSize: 20 }, { text: 'APPROVED', subject: 'Approved' }),
        T('Approved as Noted', 'stamp', { stroke: '#1565c0', fontSize: 18 }, { text: 'APPROVED AS NOTED', subject: 'Approved as Noted' }),
        T('Revise & Resubmit', 'stamp', { stroke: '#ef6c00', fontSize: 18 }, { text: 'REVISE & RESUBMIT', subject: 'Revise & Resubmit' }),
        T('Rejected', 'stamp', { stroke: '#c62828', fontSize: 20 }, { text: 'REJECTED', subject: 'Rejected' }),
        T('Reviewed', 'stamp', { stroke: '#37474f', fontSize: 20 }, { text: 'REVIEWED', subject: 'Reviewed' }),
      ],
    },
    {
      name: 'Takeoff – Areas & Volumes', items: [
        T('Flooring – Carpet', 'area', { stroke: '#1565c0', fill: '#90caf9', fillOpacity: 0.35 }, { subject: 'Flooring', label: 'Carpet' }),
        T('Flooring – LVT', 'area', { stroke: '#00838f', fill: '#80deea', fillOpacity: 0.35 }, { subject: 'Flooring', label: 'LVT' }),
        T('Ceiling – ACT', 'area', { stroke: '#6a1b9a', fill: '#ce93d8', fillOpacity: 0.3 }, { subject: 'Ceiling', label: 'ACT' }),
        T('Demolition area', 'area', { stroke: '#c62828', fill: '#ef9a9a', fillOpacity: 0.4 }, { subject: 'Demolition' }),
        T('Concrete slab 4"', 'volume', { stroke: '#5d4037', fill: '#bcaaa4', fillOpacity: 0.4, depth: 4 / 12 }, { subject: 'Concrete', label: 'Slab on grade 4"' }),
        T('Concrete footing 12"', 'volume', { stroke: '#4e342e', fill: '#a1887f', fillOpacity: 0.45, depth: 1 }, { subject: 'Concrete', label: 'Footing 12"' }),
      ],
    },
    {
      name: 'Takeoff – Linear', items: [
        T('Partition walls', 'polylength', { stroke: '#00897b', width: 2 }, { subject: 'Partitions' }),
        T('Wall base', 'polylength', { stroke: '#6d4c41', width: 2 }, { subject: 'Base' }),
        T('Room perimeter', 'perimeter', { stroke: '#3949ab', width: 1.5 }, { subject: 'Perimeter' }),
        T('Pipe / conduit run', 'polylength', { stroke: '#f57c00', width: 2, dash: true }, { subject: 'Piping' }),
      ],
    },
    {
      name: 'Takeoff – Counts', items: [
        T('Light fixtures', 'count', { stroke: '#6a1b9a', fill: '#ce93d8', fillOpacity: 0.4 }, { subject: 'Light Fixtures' }),
        T('Receptacles', 'count', { stroke: '#ef6c00', fill: '#ffcc80', fillOpacity: 0.4 }, { subject: 'Receptacles' }),
        T('Doors', 'count', { stroke: '#1565c0', fill: '#90caf9', fillOpacity: 0.4 }, { subject: 'Doors' }),
        T('Plumbing fixtures', 'count', { stroke: '#00838f', fill: '#80deea', fillOpacity: 0.4 }, { subject: 'Plumbing Fixtures' }),
      ],
    },
  ];

  /** Tool sets saved in this browser; migrates the older flat list. */
  function loadChest() {
    const sets = store.get('pe:chestSets', null);
    if (Array.isArray(sets)) return sets;
    const old = store.get('pe:chest', null);
    const out = clone(DEFAULT_SETS);
    if (Array.isArray(old) && old.length) {
      const defaults = new Set(out.flatMap((s) => s.items.map((i) => i.name)));
      const mine = old.filter((i) => i && i.tool && !defaults.has(i.name));
      if (mine.length) out.push({ name: 'My Tools', items: mine });
    }
    return out;
  }

  const APP_VERSION = '1.95';

  /* ---------------- state ---------------- */
  const savedStyles = store.get('pe:toolStyles', {});
  const state = {
    doc: null,
    bytes: null,
    fileName: '',
    docKey: '',
    pages: [],
    scale: 1,
    zoomMode: 'fit-width',
    tool: 'select',
    toolStyles: Object.fromEntries(Object.keys(DEFAULT_STYLES).map((k) => [k, { ...DEFAULT_STYLES[k], ...(savedStyles[k] || {}) }])),
    annots: [],
    schedules: [], // the drawing's schedules and keynotes (View › Schedules): [{id, kind, name, cols, key, rows, scope…}]
    schedulesWhen: null,
    sel: null,
    multi: null, // ids of the markups selected together (two or more); then sel is null
    layers: [], // [{name, visible, inPdf, own, was}]: the PDF's layers (optional content) and ones made here
    layersDropped: [], // the PDF's layers deleted here (gone from the file when it's saved)
    activeLayer: '', // new markups go on this layer
    ocConfig: null, // pdf.js: which of the drawing's layers show
    scales: { all: G.DEFAULT_SCALE, pages: {} },
    undo: [],
    redo: [],
    author: store.get('pe:author', 'User'),
    current: 0,
    stampText: store.get('pe:stampText', 'APPROVED'),
    draft: null,
    drag: null,
    textCache: {},
    clipboard: null,
    dirty: false,
    spaceDown: false,
    chest: null,
    preset: null,
    pageLabels: null,
    labelsEdited: false, // page labels changed here: written into the PDF on save
    bookmarks: null, // [{title, page, left, top, url, open, items}]
    bookmarksEdited: false,
    bmSel: null,
    sort: { key: 'idx', dir: 1 },
  };

  state.chest = loadChest();

  const viewer = $('#viewer');
  const pagesEl = $('#pages');
  const viewHistory = []; // where you were before following a link (← Back)

  /* ---------------- small UI helpers ---------------- */
  let toastTimer = null;
  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), ms || 2600);
  }
  /** A note with one button on it (Undo…). */
  function toastAction(msg, label, fn, ms) {
    toast(msg, ms || 5000);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-btn';
    b.textContent = label;
    b.addEventListener('click', () => {
      $('#toast').hidden = true;
      fn();
    });
    $('#toast').append(' ', b);
  }

  /** Modal form. fields: [{name,label,type,value,options,attrs}] → values | null */
  function dialog({ title, fields = [], html = '', ok = 'OK', cancel = true, focus = true }) {
    return new Promise((resolve) => {
      const dlg = $('#dlg');
      $('#dlg-title').textContent = title;
      const body = $('#dlg-body');
      body.innerHTML = html;
      for (const f of fields) {
        const lab = document.createElement('label');
        lab.className = 'dlg-field' + (f.type === 'checkbox' ? ' check' : '');
        let input;
        if (f.type === 'select') {
          input = document.createElement('select');
          for (const o of f.options) {
            const op = document.createElement('option');
            op.value = o.value;
            op.textContent = o.label;
            input.append(op);
          }
          input.value = f.value;
        } else if (f.type === 'textarea') {
          input = document.createElement('textarea');
          input.rows = f.rows || 4;
          input.value = f.value || '';
        } else {
          input = document.createElement('input');
          input.type = f.type || 'text';
          if (f.type === 'checkbox') input.checked = !!f.value;
          else input.value = f.value == null ? '' : f.value;
        }
        input.name = f.name;
        Object.entries(f.attrs || {}).forEach(([k, v]) => input.setAttribute(k, v));
        if (f.type === 'checkbox') lab.append(input, document.createTextNode(f.label));
        else lab.append(document.createTextNode(f.label), input);
        body.append(lab);
      }
      $('#dlg-ok').textContent = ok;
      const cb = $('#dlg-form [value=cancel]');
      cb.hidden = !cancel;
      cb.textContent = typeof cancel === 'string' ? cancel : 'Cancel';
      const onClose = () => {
        dlg.removeEventListener('close', onClose);
        if (dlg.returnValue !== 'ok') return resolve(null);
        const out = {};
        for (const f of fields) {
          const el = body.querySelector(`[name="${f.name}"]`);
          out[f.name] = f.type === 'checkbox' ? el.checked : el.value;
        }
        resolve(out);
      };
      dlg.returnValue = '';
      dlg.addEventListener('close', onClose);
      dlg.showModal();
      const first = body.querySelector('input,textarea,select');
      // the first box, ready to type over — unless you're already typing in another one
      if (first && focus) setTimeout(() => {
        const at = document.activeElement;
        if (at !== first && body.contains(at) && /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName)) return;
        first.focus();
        if (first.select) first.select();
      }, 30);
    });
  }
  // Enter in a dialog's box saves it, as OK does (the form's first button is Cancel) — the iPad keyboard's return key too
  $('#dlg-form').addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.key !== 'Enter' || e.isComposing || e.shiftKey || t.tagName !== 'INPUT' || /^(checkbox|radio|button|submit|reset|file|color|range)$/i.test(t.type)) return;
    e.preventDefault();
    if (!$('#dlg-ok').disabled) $('#dlg-ok').click();
  });

  function download(data, name, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function baseName() {
    return (state.fileName || 'document').replace(/\.pdf$/i, '');
  }

  function hashBytes(bytes) {
    let h = 0x811c9dc5;
    const step = bytes.length > 8e6 ? 7 : 1; // sample very large files
    for (let i = 0; i < bytes.length; i += step) {
      h ^= bytes[i];
      h = Math.imul(h, 0x01000193);
    }
    return `${bytes.length}-${(h >>> 0).toString(16)}`;
  }

  /* ---------------- scale helpers ---------------- */
  /** A page's own scale (Calibrate, or the scale list), whatever viewports it has. */
  function pageScale(i) {
    return state.scales.pages[i] || state.scales.all || G.DEFAULT_SCALE;
  }
  /** The scale a markup measures in: a viewport's own; else that of the viewport it starts in (like Bluebeam);
   *  else its page's. Without a markup: the page's. */
  function scaleFor(i, a) {
    if (a && a.type === 'viewport') return (a.vp && a.vp.scale) || pageScale(i);
    const p0 = a && a.points && a.points[0];
    const v = p0 ? viewportAt(i, p0) : null;
    return v ? v.vp.scale : pageScale(i);
  }
  /** The scale at a spot on a page. */
  function scaleAt(i, p) {
    const v = p ? viewportAt(i, p) : null;
    return v ? v.vp.scale : pageScale(i);
  }
  /* ---------------- viewports: a detail on a sheet drawn at its own scale (Bluebeam's viewports) ---------------- */
  let vpIndex = null;
  function viewportsOn(i) {
    const ann = state.annots, v = state.editVersion || 0;
    if (!vpIndex || vpIndex.ann !== ann || vpIndex.n !== ann.length || vpIndex.v !== v) {
      const m = new Map();
      for (const a of ann) {
        if (a.type !== 'viewport' || !a.vp || !a.vp.scale || !a.points || a.points.length < 2) continue;
        if (!m.has(a.page)) m.set(a.page, []);
        m.get(a.page).push(a);
      }
      vpIndex = { ann, n: ann.length, v, m };
    }
    return vpIndex.m.get(i) || [];
  }
  /** The viewport a spot is in — the smallest, where they overlap — or null. */
  function viewportAt(i, p) {
    let best = null, area = Infinity;
    for (const v of viewportsOn(i)) {
      const r = G.rectFrom(v.points[0], v.points[1]);
      if (p[0] < r.x || p[0] > r.x + r.w || p[1] < r.y || p[1] > r.y + r.h) continue;
      if (r.w * r.h < area) {
        best = v;
        area = r.w * r.h;
      }
    }
    return best;
  }
  function scaleName(s) {
    const preset = G.SCALE_PRESETS.find((p) => p.unit === s.unit && Math.abs(p.unitsPerPt - s.unitsPerPt) / p.unitsPerPt < 1e-6);
    if (preset) return preset.name;
    const perInch = s.unitsPerPt * 72;
    if (s.unit === 'ft') return `1" = ${G.fmtFtIn(perInch)} (calibrated)`;
    if (s.unit === 'in') return `1" = ${perInch.toFixed(2)} in (calibrated)`;
    const metersPerPt = s.unitsPerPt / { m: 1, cm: 100, mm: 1000 }[s.unit];
    return `1:${Math.round(metersPerPt / (0.0254 / 72))} (${s.unit}, calibrated)`;
  }

  /* ---------------- geometry cache ---------------- */
  const geoCache = new WeakMap();
  function geo(a) {
    const sc = scaleFor(a.page, a);
    // everything the drawing depends on (a pin's colour and number come from its punch status)
    const sig = JSON.stringify([a.type, a.points, a.breaks || 0, a.holes, a.style, a.text, a.subtext, a.importedText, sc.unitsPerPt, sc.unit, a.type === 'punch' && a.punch ? [a.punch.no, a.punch.status] : 0, a.mime || 0, a.space ? [a.space.name, a.space.tier] : 0, a.vp ? [a.vp.name, sc.name] : 0, a.offset || 0, a.labelAt == null ? 0 : a.labelAt, a.legend || 0, a.seq || 0]);
    let c = geoCache.get(a);
    if (!c || c.sig !== sig) {
      const ctx = { scale: sc };
      c = { sig, ops: G.shapeOps(a, ctx), bbox: G.markupBBox(a, ctx), ctx };
      geoCache.set(a, c);
    }
    return c;
  }

  /* ---------------- document loading ---------------- */
  function loadPdfJs(bytes) {
    const task = pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false });
    task.onPassword = async (update, reason) => {
      const r = await dialog({
        title: reason === 2 ? 'Incorrect password — try again' : 'This PDF is password protected',
        fields: [{ name: 'pw', label: 'Password', type: 'password' }],
      });
      if (r) update(r.pw);
      else task.destroy();
    };
    return task.promise;
  }

  const IMPORT_SUBTYPES = new Set(['Square', 'Circle', 'Line', 'PolyLine', 'Polygon', 'Ink', 'FreeText', 'Stamp', 'FileAttachment']);
  async function hasMarkups(doc) {
    for (let i = 1; i <= doc.numPages; i++) {
      const anns = await (await doc.getPage(i)).getAnnotations();
      // PDFSmith's own links ("Link to A-501") come back as links to edit; other programs' links stay theirs
      if (anns.some((a) => IMPORT_SUBTYPES.has(a.subtype) || (a.subtype === 'Link' && /^Link to /.test((a.contentsObj && a.contentsObj.str) || '')))) return true;
    }
    return false;
  }

  /** Could the file have viewports (/VP)? A quick look first, so a file without any opens as fast as before. */
  function mayHaveViewports(u8) {
    const has = (s) => {
      const c0 = s.charCodeAt(0);
      for (let i = u8.indexOf(c0); i >= 0 && i < u8.length - s.length; i = u8.indexOf(c0, i + 1)) {
        let k = 1;
        while (k < s.length && u8[i + k] === s.charCodeAt(k)) k++;
        if (k === s.length) return true;
      }
      return false;
    };
    // its pages may sit in compressed object streams, where a look can't find it: read those that aren't huge
    return has('/VP') || (u8.length < 30e6 && has('/ObjStm'));
  }
  let importVps = null; // the file's viewports, while its markups are read
  async function openBytes(bytes, name, opts) {
    opts = opts || {};
    if (saveTimer) await persistNow(); // the drawing open now: its last changes kept first
    let doc, work = bytes, imported = null, fileVps = null;
    try {
      doc = await loadPdfJs(bytes);
    } catch (e) {
      console.error(e);
      toast('Could not open this PDF: ' + (e.message || e));
      return false;
    }
    // Markups already in the file (from this app, Bluebeam, Acrobat…) become editable.
    if (!opts.keepAnnots) {
      try {
        if (await hasMarkups(doc)) {
          const ex = await PE.pdfio.extractMarkups(bytes);
          fileVps = ex.viewports || null;
          if (ex.items.length) {
            imported = ex.items;
            if (ex.bytes) {
              const d2 = await loadPdfJs(ex.bytes);
              doc.destroy();
              doc = d2;
              work = ex.bytes;
            }
          }
        }
      } catch (e) {
        console.warn('Could not import markups from this PDF', e);
        imported = null;
      }
      if (!fileVps && mayHaveViewports(bytes)) {
        try {
          fileVps = await PE.pdfio.extractViewports(bytes);
        } catch (e) {
          console.warn('Could not read the viewports of this PDF', e);
        }
      }
    }
    const keepPage = opts.keepPage != null ? opts.keepPage : 0;
    if (state.doc) state.doc.destroy();
    state.doc = doc;
    // the PDF's layers (CAD layers, Bluebeam's markup layers): pdf.js shows what's on the visible ones
    try {
      state.ocConfig = await doc.getOptionalContentConfig();
    } catch (e) {
      state.ocConfig = null;
    }
    if (!opts.keepAnnots) {
      mediaStore.dropImported();
      viewHistory.length = 0; // another drawing: nothing to go back to
    }
    state.bytes = work;
    if (!opts.keepAnnots) state.origBytes = work !== bytes ? bytes : null;
    state.fileName = name || state.fileName;
    state.textCache = {};
    contentIndex.clear();
    state.draft = null;
    state.drag = null;

    // page labels: the ones changed here are kept through page edits; otherwise the file's
    if (!(opts.keepAnnots && state.labelsEdited)) {
      try {
        state.pageLabels = await doc.getPageLabels();
      } catch (e) {
        state.pageLabels = null;
      }
      state.labelsEdited = false;
    }
    if (!(opts.keepAnnots && state.bookmarksEdited)) {
      state.bookmarks = await readOutline(doc);
      state.bookmarksEdited = false;
      state.bmSel = null;
    }
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      pages.push({ index: i - 1, pdfPage: p, vp: p.getViewport({ scale: 1 }), renderedScale: null, task: null });
    }
    state.pages = pages;

    // spaces saved in the PDF by PDFSmith
    let fileSpaces = null, fileItems = null;
    try {
      const meta = await doc.getMetadata();
      const js = meta && meta.info && meta.info.Custom && meta.info.Custom.IshItems;
      if (js) fileItems = JSON.parse(js);
    } catch (e) {
      fileItems = null;
    }
    try {
      const meta = await doc.getMetadata();
      const js = meta && meta.info && meta.info.Custom && meta.info.Custom.IshSpaces;
      if (js) fileSpaces = JSON.parse(js);
    } catch (e) {
      fileSpaces = null;
    }
    // the schedules and keynotes read or typed here (kept in the file itself)
    let fileSchedules = null;
    try {
      const meta = await doc.getMetadata();
      const js = meta && meta.info && meta.info.Custom && meta.info.Custom.IshSchedules;
      if (js) fileSchedules = JSON.parse(js);
    } catch (e) {
      fileSchedules = null;
    }
    // the record of the sheets Auto Sheets indexed (kept in the file itself)
    let fileIndex = null;
    try {
      const meta = await doc.getMetadata();
      const js = meta && meta.info && meta.info.Custom && meta.info.Custom.IshSheetIndex;
      if (js) fileIndex = JSON.parse(js);
    } catch (e) {
      fileIndex = null;
    }
    // flattens kept so they can be unflattened (in the file itself)
    try {
      const meta = await doc.getMetadata();
      const js = meta && meta.info && meta.info.Custom && meta.info.Custom.IshFlattened;
      state.flattened = js ? JSON.parse(js) : [];
      if (!Array.isArray(state.flattened)) state.flattened = [];
    } catch (e) {
      state.flattened = [];
    }
    // files attached to the PDF itself (Bluebeam's and Acrobat's Attachments panel)
    state.docFilesFromPdf = [];
    try {
      const atts = await doc.getAttachments();
      for (const [key, f] of Object.entries(atts || {})) {
        if (!f || !f.content) continue;
        const name = f.filename || key;
        const type = guessMime(name);
        const id = 'd' + hashBytes(f.content);
        mediaStore.adopt(id, { bytes: f.content, name, type });
        state.docFilesFromPdf.push({ key, name, type, size: f.content.length, media: id, fromFile: true, desc: '' });
      }
      if (state.docFilesFromPdf.length) {
        const descs = await PE.pdfio.attachmentDescriptions(work).catch(() => ({}));
        state.docFilesFromPdf.forEach((f) => (f.desc = descs[f.key] || ''));
      }
    } catch (e) {
      console.warn('Could not read the attachments of this PDF', e);
    }

    if (!opts.keepAnnots) {
      state.docKey = hashBytes(bytes);
      state.scaleAsked = new Set(); // a new drawing: its sheets haven't been asked about their scale
      docLoading = true;
      const saved = await docStore.get(state.docKey).catch(() => null);
      docLoading = false;
      state.annots = (saved && saved.annots) || [];
      state.scales = (saved && saved.scales) || { all: G.DEFAULT_SCALE, pages: {} };
      state.importedIds = (saved && saved.imported) || [];
      state.docFilesAdded = (saved && saved.docFiles && saved.docFiles.added) || [];
      state.docFilesRemoved = (saved && saved.docFiles && saved.docFiles.removed) || [];
      state.docFilesEdits = (saved && saved.docFiles && saved.docFiles.edits) || {};
      // page labels and bookmarks changed on this device, not saved into the PDF yet
      if (saved && Array.isArray(saved.labels) && saved.labels.length === doc.numPages) {
        state.pageLabels = saved.labels;
        state.labelsEdited = true;
      } else if (saved && saved.labels === false) {
        state.pageLabels = null;
        state.labelsEdited = true;
      }
      if (saved && Array.isArray(saved.bookmarks)) {
        state.bookmarks = saved.bookmarks;
        state.bookmarksEdited = true;
      }
      // the sheet index record: this device's, or the PDF's — whichever is newer
      const mine = saved && saved.sheetIndex, theirs = fileIndex && fileIndex.last;
      const useFile = !!theirs && (!mine || String(theirs.when || '') > String(mine.when || ''));
      state.sheetIndex = (useFile ? theirs : mine) || null;
      state.sheetRuns = (useFile ? fileIndex.runs : saved && saved.sheetRuns) || [];
      // the schedules: this device's, or the PDF's — whichever was changed last
      const myS = saved && Array.isArray(saved.schedules) ? { when: saved.schedulesWhen || '', list: saved.schedules } : null;
      const fileS = fileSchedules && Array.isArray(fileSchedules.list) ? fileSchedules : null;
      const useFS = !!fileS && (!myS || String(fileS.when || '') > String(myS.when || ''));
      state.schedules = ((useFS ? fileS.list : myS && myS.list) || []).map(normSchedule).filter(Boolean);
      state.schedulesWhen = (useFS ? fileS.when : myS && myS.when) || null;
      schedVer++;
      state.spaceTiers = (saved && saved.spaceTiers) || null;
      state.spaceLocFrom = saved && saved.spaceLocFrom != null ? saved.spaceLocFrom : null;
      // item details (specification, submittals, delivery): this device's, else the ones saved in the PDF
      state.matVis = (saved && saved.matVis) || {};
      state.showIn = (saved && saved.showIn) || {};
      // layers: the PDF's own (shown or hidden as you left them here) and the ones made here
      state.layers = mergeLayers(layersFromPdf(state.ocConfig), saved && saved.layers);
      state.layersDropped = (saved && Array.isArray(saved.layersDropped) && saved.layersDropped) || [];
      state.layers = state.layers.filter((l) => !state.layersDropped.includes(l.name));
      state.activeLayer = saved && saved.activeLayer && state.layers.some((l) => l.name === saved.activeLayer) ? saved.activeLayer : '';
      // a new drawing: no room picking left over from the last one
      if (state.pickRoom) {
        state.pickRoom = false;
        viewer.classList.remove('picking-room');
        $('#here-bar').hidden = true;
        updateItemBar();
      }
      const savedTypes = saved && saved.itemTypes;
      state.itemTypes = savedTypes && Object.keys(savedTypes).length ? savedTypes : fileItems && fileItems.types && typeof fileItems.types === 'object' ? fileItems.types : {};
      // a finish (LVT-1) and a markup subject (LVT-1) are one product: older "fin:" entries join it
      for (const k of Object.keys(state.itemTypes)) {
        if (!k.startsWith('fin:')) continue;
        if (!state.itemTypes[k.slice(4)]) state.itemTypes[k.slice(4)] = state.itemTypes[k];
        delete state.itemTypes[k];
      }
      // the phases (Rough-in, Finishes…) and each item's: this device's, else the ones saved in the PDF
      state.phases = normPhases(saved && saved.phases) || normPhases(fileItems && fileItems.phases) || { list: [], of: {} };
      refreshPhaseNames();
      state.undo = [];
      state.redo = [];
      state.sel = null;
      state.multi = null;
      state.colFilter = {};
      closeColFilter();
      state.dirty = false;
      let restored = state.annots.length;
      let added = 0, reread = 0;
      if (imported) {
        if (saved && (saved.importVersion || 1) < IMPORT_VERSION) {
          // an older PDFSmith read this file's markups; read them again the improved way
          const old = new Set(state.importedIds);
          const before = state.annots.length;
          state.annots = state.annots.filter((a) => !old.has(a.id));
          reread = before - state.annots.length;
          restored -= reread;
          state.importedIds = [];
        }
        const sc = state.scales;
        const defaultScale = !Object.keys(sc.pages || {}).length && sc.all && sc.all.unit === G.DEFAULT_SCALE.unit && Math.abs(sc.all.unitsPerPt - G.DEFAULT_SCALE.unitsPerPt) < 1e-9;
        // Add markups from the file that this session hasn't seen (or deleted) yet.
        importVps = fileVps;
        const fromFile = importMarkups(imported, !restored || defaultScale);
        importVps = null;
        // "Phase: …" typed in Bluebeam for an item that has no phase yet
        for (const [k, ph] of linePhases) if (!phaseOf(k) && cleanPhase(ph)) assignPhase(k, ph);
        const have = new Set(state.annots.map((a) => a.id));
        const seen = new Set(state.importedIds);
        for (const a of fromFile) {
          if (have.has(a.id) || seen.has(a.id)) continue;
          state.annots.push(a);
          added++;
          // a fixture marked from a schedule: shown here too, as where it was marked (unless hidden here)
          const mk = a.fromSched ? markupTypeKey(a) : null;
          if (mk && state.matVis[mk] == null) state.matVis = { ...state.matVis, [mk]: true };
        }
        state.importedIds = [...seen, ...fromFile.map((a) => a.id)].filter((v, i, arr) => arr.indexOf(v) === i);
        persist();
      }
      // fixtures from a schedule joined by type (before 1.88): one markup each
      const split = splitSchedCounts();
      if (split) {
        persist();
        setTimeout(() => toast(`${split} fixtures marked from a schedule are one markup each now (they were joined by type) — tap one for its row`, 6000), 1200);
      }
      // the file's viewports (a detail with its own scale, as Bluebeam and Acrobat keep them); one over the
      // whole page is that page's scale
      if (fileVps && fileVps.length) {
        const have = new Set(state.annots.map((a) => a.id)), seen = new Set(state.importedIds || []);
        const r2 = (n) => Math.round(n * 100) / 100;
        for (const v of fileVps) {
          const pg = pages[v.page], unit = unitFrom(v.measure.unit);
          if (!pg || !unit || !(v.measure.unitsPerPt > 0)) continue;
          const sc = { unitsPerPt: v.measure.unitsPerPt, unit };
          const pre = G.SCALE_PRESETS.find((p) => p.unit === unit && Math.abs(p.unitsPerPt - sc.unitsPerPt) / p.unitsPerPt < 1e-6);
          sc.name = pre ? pre.name : v.measure.name || scaleName(sc);
          if (v.full) {
            // a box over the whole page: the page's scale (a drawing reopened here keeps the scales set on it)
            if (!restored) state.scales.pages[v.page] = sc;
            continue;
          }
          const id = `vp${v.page}-${v.k}`;
          if (have.has(id) || seen.has(id)) continue;
          const c0 = pg.vp.convertToViewportPoint(v.bbox[0], v.bbox[1]), c1 = pg.vp.convertToViewportPoint(v.bbox[2], v.bbox[3]);
          state.annots.push({
            id, type: 'viewport', page: v.page, points: [[r2(Math.min(c0[0], c1[0])), r2(Math.min(c0[1], c1[1]))], [r2(Math.max(c0[0], c1[0])), r2(Math.max(c0[1], c1[1]))]],
            style: { ...DEFAULT_STYLES.viewport }, subject: 'Viewport', label: '', author: '', created: new Date().toISOString(), comment: '', status: '',
            vp: { name: v.name || 'Viewport', scale: sc },
          });
          (state.importedIds = state.importedIds || []).push(id);
        }
      }
      if (fileSpaces && Array.isArray(fileSpaces.spaces)) {
        if (!state.spaceTiers && Array.isArray(fileSpaces.tiers) && fileSpaces.tiers.length) state.spaceTiers = fileSpaces.tiers;
        if (state.spaceLocFrom == null && fileSpaces.locFrom != null) state.spaceLocFrom = +fileSpaces.locFrom || 0;
        const have = new Set(state.annots.map((a) => a.id));
        const seen = new Set(state.importedIds || []);
        for (const sp of fileSpaces.spaces) {
          if (!sp || !sp.id || !Array.isArray(sp.points) || have.has(sp.id) || seen.has(sp.id) || sp.page >= pages.length) continue;
          state.annots.push({
            id: sp.id, type: 'space', page: sp.page, points: sp.points, style: { ...DEFAULT_STYLES.space, ...(sp.style || {}) },
            space: { name: sp.name || 'Space', tier: +sp.tier || 0, ...(sp.fin && typeof sp.fin === 'object' ? { fin: sp.fin } : {}) },
            subject: 'Space', label: '', author: sp.author || '', created: sp.created || new Date().toISOString(), comment: '', status: '',
          });
          (state.importedIds = state.importedIds || []).push(sp.id);
        }
        persist();
      }
      if (reread) toast(`Re-read ${added} markup${added === 1 ? '' : 's'} from the PDF as they were drawn in Bluebeam`, 5000);
      else if (added && restored) toast(`Restored ${restored} markups and opened ${added} more from the PDF`);
      else if (added) toast(`Opened ${added} markup${added > 1 ? 's' : ''} from this PDF — click any to edit`);
      else if (restored) toast(`Restored ${restored} markup${restored > 1 ? 's' : ''} from your last session`);
    } else {
      state.docKey = hashBytes(bytes);
      persist();
      // the same drawing, rebuilt (a flatten, a page edit): its layers as they were
      state.layers = mergeLayers(layersFromPdf(state.ocConfig), state.layers).filter((l) => !state.layersDropped.includes(l.name));
    }
    state.annots = state.annots.filter((a) => a.page < pages.length);
    // a layer a markup is on is on the list (from Bluebeam: even one the file doesn't list)
    for (const a of state.annots) if (a.layer && !layerOf(a.layer)) state.layers.push({ name: a.layer, visible: true, inPdf: true });
    applyLayerVis();
    if (!$('[data-body="layers"]').hidden) renderLayers();

    $('#drop-hint').hidden = true;

    $('#page-count').textContent = pages.length;
    $('#page-input').max = pages.length;
    if (!opts.keepAnnots) {
      state.fileHandle = null;
      state.projectId = null;
      state.cloud = null;
    }
    updateTitle();
    buildPages();
    buildThumbs();
    updatePageLab();
    renderBookmarks();
    renderSheetsPanel();
    updateToggleButtons();
    setZoom(state.zoomMode || state.scale, null, true);
    state.prebuilt = null;
    schedulePrebuild();
    state.current = -1; // force the page indicator and thumbnail highlight to refresh
    goToPage(Math.min(keepPage, pages.length - 1), true);
    refreshAll();
    return true;
  }

  /* ---------------- PDF annotations → editable markups ---------------- */
  const r2 = (v) => Math.round(v * 100) / 100;
  function pdfColor(c) {
    if (!c || !c.length) return null;
    let r, g, b;
    if (c.length === 1) r = g = b = c[0];
    else if (c.length === 3) [r, g, b] = c;
    else if (c.length === 4) {
      const [C, M, Y, K] = c;
      r = (1 - C) * (1 - K); g = (1 - M) * (1 - K); b = (1 - Y) * (1 - K);
    } else return null;
    return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
  }
  function pdfDate(s) {
    const m = /D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?([Z+-])?(\d{2})?'?(\d{2})?/.exec(s || '');
    if (!m) return new Date().toISOString();
    let t = Date.UTC(+m[1], (+m[2] || 1) - 1, +m[3] || 1, +m[4] || 0, +m[5] || 0, +m[6] || 0);
    if (m[7] === '+' || m[7] === '-') t -= (m[7] === '+' ? 1 : -1) * ((+m[8] || 0) * 60 + (+m[9] || 0)) * 60000;
    return new Date(t).toISOString();
  }
  function unitFrom(u) {
    u = String(u || '').trim().toLowerCase();
    if (u === "'" || /^f(ee)?t|^foot/.test(u)) return 'ft';
    if (u === '"' || /^in/.test(u)) return 'in';
    if (u === 'mm') return 'mm';
    if (u === 'cm') return 'cm';
    if (u === 'm' || /^met/.test(u)) return 'm';
    return null;
  }
  const MEASURE_SET = new Set(['length', 'polylength', 'perimeter', 'area', 'volume', 'diameter']);
  const IMPORT_VERSION = 3; // bump when the way markups are read from PDFs improves

  /** Convert one raw PDF annotation into app markups (generic, any program). */
  function convertAnnot(it, vp) {
    const V = (x, y) => vp.convertToViewportPoint(x, y).map(r2);
    const pairs = (a) => {
      const p = [];
      for (let i = 0; i + 1 < (a || []).length; i += 2) p.push(V(a[i], a[i + 1]));
      return p;
    };
    const box = (insetBorder) => {
      const r = it.rect, rd = it.rd || [0, 0, 0, 0];
      const inset = !it.rd && insetBorder ? (it.width || 0) / 2 : 0;
      const a = V(Math.min(r[0], r[2]) + rd[0] + inset, Math.min(r[1], r[3]) + rd[1] + inset);
      const b = V(Math.max(r[0], r[2]) - rd[2] - inset, Math.max(r[1], r[3]) - rd[3] - inset);
      return [[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])]];
    };
    const op = it.ca == null ? 1 : it.ca;
    const fsHit = /([\d.]+)\s+Tf/.exec(it.da || '') || /font-size:\s*([\d.]+)/.exec(it.ds || '') || /([\d.]+)pt/.exec(it.ds || '');
    const fontSize = fsHit ? +fsHit[1] : 0;
    const style = { stroke: pdfColor(it.color) || '#e53935', width: it.width == null ? 1 : it.width, opacity: op, fill: pdfColor(it.ic), fillOpacity: op, dash: !!it.dash, fontSize: 10 };
    const base = { author: it.author || 'Unknown', created: pdfDate(it.created), comment: it.contents || '', status: '' };
    const one = (type, points, extra) => [{ ...base, type, points, style, subject: it.subj || G.TYPE_NAMES[type], ...(extra || {}) }];
    const le = it.le || [];
    switch (it.st) {
      case 'Square':
        return one(it.cloud ? 'cloud' : 'rect', box(true));
      case 'Circle':
        return one('ellipse', box(true));
      case 'Line': {
        let pts = pairs(it.l).slice(0, 2);
        if (pts.length < 2) return [];
        // its leader lines: the line pulled out from the points it's pinned to (LLO, then LL), as Bluebeam draws it
        const pull = isFinite(it.ll) && it.ll ? Math.sign(it.ll) * (Math.abs(it.ll) + (isFinite(it.llo) ? Math.abs(it.llo) : 0)) : 0;
        const pulled = pull ? { offset: Math.round(pull * 100) / 100 } : {};
        // its text moved along the line from the middle (/CO)
        const Lp = G.dist(pts[0], pts[1]);
        if (it.co && isFinite(it.co[0]) && Math.abs(it.co[0]) > 0.01 && Lp > 0.5) pulled.labelAt = Math.round((0.5 + it.co[0] / Lp) * 10000) / 10000;
        const bothArrows = /Arrow/.test(le[0] || '') && /Arrow/.test(le[1] || '');
        if (/dimension/i.test(it.subj || '') || (it.cap && !it.measure && it.it !== 'LineDimension') || (bothArrows && !it.measure && it.it !== 'LineDimension')) {
          // shown exactly as the other program labeled it: its text (typed or measured), or blank
          const lines = String(it.contents || '').split('\n');
          const shown = it.cap || it.measure || it.it === 'LineDimension' || /dimension/i.test(it.subj || '');
          return one('dimension', pts, { text: shown ? lines[0].trim() : '', comment: shown ? lines.slice(1).join('\n') : it.contents || '', ...pulled, style: { ...style, fontSize: fontSize || 12, ...((headsFrom(le, 'dimension', style).style) || {}) } });
        }
        if (it.it === 'LineDimension' || it.measure) return one('length', pts, pulled);
        if (/Arrow/.test(le[1] || '')) return one('arrow', pts, headsFrom(le, 'arrow', style));
        if (/Arrow/.test(le[0] || '')) return one('arrow', [pts[1], pts[0]], headsFrom([le[1], le[0]], 'arrow', style));
        return one('line', pts, headsFrom(le, 'line', style));
      }
      case 'PolyLine': {
        let pts = pairs(it.vertices);
        if (pts.length < 2) return [];
        if (it.it === 'PolyLineDimension' || it.measure) {
          const closed = pts.length > 3 && G.dist(pts[0], pts[pts.length - 1]) < 0.5;
          return closed ? one('perimeter', pts.slice(0, -1)) : one('polylength', pts);
        }
        return one('polyline', pts, headsFrom(le, 'polyline', style));
      }
      case 'Polygon': {
        const pts = pairs(it.vertices);
        if (pts.length < 3) return [];
        if (it.it === 'PolygonDimension') return one('area', pts);
        if (it.it === 'PolyLineDimension') return one('perimeter', pts);
        if (it.cloud || it.it === 'PolygonCloud') return one('polycloud', pts);
        return one('polygon', pts);
      }
      case 'Ink': {
        const hl = /highlight/i.test(it.subj) || (op < 0.75 && style.width >= 6);
        return (it.ink || []).map((s) => pairs(s)).filter((p) => p.length).map((pts) => ({ ...base, type: hl ? 'highlight' : 'pen', points: pts, style: { ...style }, subject: it.subj || (hl ? 'Highlight' : 'Pen') }));
      }
      case 'Stamp':
        return one('stamp', box(false));
      case 'FileAttachment': {
        const f = it.file || {};
        const pdfIcon = { ...style, stroke: pdfColor(it.color) || '#1f6feb', width: 1, fill: null, dash: false };
        return one('attachment', box(false), { fileName: f.name || 'Attachment', mime: f.type || guessMime(f.name), media: f.id || null, style: pdfIcon });
      }
      case 'FreeText': {
        const fsM = /([\d.]+)\s+Tf/.exec(it.da || '') || /font-size:\s*([\d.]+)/.exec(it.ds || '') || /([\d.]+)pt/.exec(it.ds || '');
        const colM = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/.exec(it.da || '');
        const dsCol = /color:\s*(#[0-9a-f]{6})/i.exec(it.ds || '');
        const textColor = colM ? pdfColor([+colM[1], +colM[2], +colM[3]]) : dsCol ? dsCol[1] : pdfColor(it.color) || '#000000';
        const text = it.contents || (it.rc || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
        const st = { ...style, stroke: textColor, fontSize: fsM ? +fsM[1] : 12, width: it.width == null ? 0 : it.width, ...faceFromPdf(it) };
        // its alignment (/Q, or the rich text's text-align)
        const qa = it.q === 1 ? 'center' : it.q === 2 ? 'right' : (/text-align\s*:\s*(center|right)/i.exec((it.ds || '') + ';' + String(it.rc || '').slice(0, 2000)) || [])[1];
        if (qa) st.align = qa.toLowerCase();
        const b = box(false);
        const ex = { text, comment: '', style: st };
        if (it.it === 'FreeTextCallout' && it.cl && it.cl.length >= 4) return one('callout', [V(it.cl[0], it.cl[1]), ...b], ex);
        return one('text', b, ex);
      }
      default:
        return [];
    }
  }

  /** A line's ends from the PDF's line endings (/LE), as its style (only when they're not its kind's own). */
  const LE_HEADS = { None: 'none', OpenArrow: 'open', ClosedArrow: 'closed', ROpenArrow: 'open', RClosedArrow: 'closed', Circle: 'circle', Square: 'square', Diamond: 'diamond', Slash: 'slash', Butt: 'bar' };
  function headsFrom(le, type, style) {
    const hs = [0, 1].map((k) => LE_HEADS[(le || [])[k]] || 'none');
    // a circle filled with the line's inside color: a dot
    if (style && style.fill) for (let k = 0; k < 2; k++) if (hs[k] === 'circle') hs[k] = 'dot';
    const def = G.headsOf({ type, style: {} });
    if (hs[0] === def[0] && hs[1] === def[1]) return {};
    return { style: { ...style, fill: null, head0: hs[0], head1: hs[1] } };
  }
  /** Bold, italic and Times / Courier from a text box's default style, rich text or font (as Bluebeam and Acrobat write them). */
  function faceFromPdf(it) {
    const ds = it.ds || '', rc = String(it.rc || '').slice(0, 4000), da = it.da || '';
    const daFont = (/\/([A-Za-z0-9+-]+)\s+[\d.]+\s+Tf/.exec(da) || [])[1] || '';
    const fam = (/font-family\s*:\s*['"]?([^;'"]+)/i.exec(ds + ';' + rc) || /font\s*:[^;]*?[\d.]+pt\s+['"]?([^;'"]+)/i.exec(ds) ||
      /font\s*:\s*(?:(?:bold|italic|oblique|normal)\s+)*['"]?([A-Za-z][^;\d'"]*?)['"]?\s+[\d.]+pt/i.exec(ds) || [])[1] || daFont;
    const out = {};
    if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(ds + rc) || /font\s*:[^;]*\bbold\b/i.test(ds) || /^(HeBo|HeBI|TiBo|TiBI|CoBo|CoBO|HelvB)|Bold/.test(daFont)) out.bold = true;
    if (/font-style\s*:\s*(italic|oblique)/i.test(ds + rc) || /font\s*:[^;]*\b(italic|oblique)\b/i.test(ds) || /^(TiIt|TiBI|CoOb|CoBO|HelvI|HelvBI)|Italic|Oblique/.test(daFont)) out.italic = true;
    if (/courier|mono|consolas|^Co(ur|Bo|Ob|BO)$/i.test(fam)) out.font = 'cour';
    else if (/times|georgia|garamond|^Ti(Ro|Bo|It|BI)$/i.test(fam) || (/serif/i.test(fam) && !/sans/i.test(fam))) out.font = 'times';
    return out;
  }

  /** Turn extracted PDF annotations into markups; restores this app's own data exactly when unedited. */
  function importMarkups(items, applyScales) {
    const out = [];
    linePhases.clear();
    const groups = new Map();
    const pageScales = {};
    const ids = new Set();
    const photos = []; // PDFSmith photos on markups, re-attached below
    for (const it of items) {
      const pg = state.pages[it.page];
      if (!pg) continue;
      const j = it.json && it.json.v === 1 ? it.json : null;
      // the file inside a file attachment (or a photo stamp) is kept for this session
      if (it.file && it.file.bytes) {
        const mid = (j && (j.mediaId || (j.markup && j.markup.media))) || 'f' + hashBytes(it.file.bytes);
        mediaStore.adopt(mid, it.file);
        it.file.id = mid;
      }
      if (j && j.photoOf) {
        photos.push({ it, j });
        continue;
      }
      // "Punch #12 · Open · Trade: …" leads the comment of punch items saved by PDFSmith
      const pl = parsePunchLine(it.contents);
      if (pl) it.contents = pl.rest;
      // "Spec: … · Submittal: … · Approval: …" ends the comment of a markup with item details
      const det = it.st === 'FreeText' ? null : parseDetailsLine(it.contents);
      if (det) it.contents = det.rest;
      // (one measured inside a viewport has the viewport's scale, not the page's)
      const r = it.rect, mid = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
      const inVp = importVps && importVps.some((v) => v.page === it.page && !v.full && mid[0] >= v.bbox[0] && mid[0] <= v.bbox[2] && mid[1] >= v.bbox[1] && mid[1] <= v.bbox[3]);
      if (!inVp && it.measure && it.measure.unitsPerPt > 0 && unitFrom(it.measure.unit)) {
        const sc = { unitsPerPt: it.measure.unitsPerPt, unit: unitFrom(it.measure.unit) };
        sc.name = scaleName(sc);
        pageScales[it.page] = pageScales[it.page] || sc;
      }
      if (!inVp && j && j.scale && j.scale.unitsPerPt) pageScales[it.page] = j.scale;
      // count markers from this app: regroup into one count
      if (j && j.group) {
        const r = it.rect;
        const c = pg.vp.convertToViewportPoint((r[0] + r[2]) / 2, (r[1] + r[3]) / 2).map(r2);
        if (!groups.has(j.group)) groups.set(j.group, { page: it.page, markup: j.markup, parts: [] });
        groups.get(j.group).parts.push({ n: j.part, c, replies: it.replies });
        continue;
      }
      let res;
      if (it.st === 'Link') {
        // a link made here: its box and the sheet it goes to, as the PDF has them now (moved or aimed elsewhere too)
        const m = j && j.markup;
        const tp = it.linkPage != null ? it.linkPage : m && m.link ? m.link.page : null;
        if (!m || tp == null || !state.pages[tp]) continue;
        const c0 = pg.vp.convertToViewportPoint(it.rect[0], it.rect[1]), c1 = pg.vp.convertToViewportPoint(it.rect[2], it.rect[3]);
        res = [{ ...m, type: 'link', points: [[Math.min(c0[0], c1[0]), Math.min(c0[1], c1[1])], [Math.max(c0[0], c1[0]), Math.max(c0[1], c1[1])]].map((q) => q.map(r2)), link: { ...(m.link || {}), page: tp } }];
      } else if (j && it.sigOk) res = [{ ...j.markup }];
      else {
        res = convertAnnot(it, pg.vp);
        if (j && j.markup && res.length) {
          // edited elsewhere: keep this app's details, take geometry/colour/text from the PDF
          const g = res[0], m = j.markup;
          let points = g.points;
          if ((m.type === 'cloud' || m.type === 'stamp' || m.type === 'rect' || m.type === 'ellipse') && points.length !== 2) {
            const b = G.bbox(points);
            points = [[b.x, b.y], [b.x + b.w, b.y + b.h]];
          }
          if (m.type === 'diameter') {
            const b = G.bbox(points);
            points = [[b.x, b.y + b.h / 2], [b.x + b.w, b.y + b.h / 2]];
          }
          const holes = m.holes && m.points && m.points.length === points.length
            ? m.holes.map((h) => h.map((q) => [q[0] + points[0][0] - m.points[0][0], q[1] + points[0][1] - m.points[0][1]]))
            : m.holes;
          if (m.type === 'punch') points = (() => { const r = it.rect; const c = pg.vp.convertToViewportPoint((r[0] + r[2]) / 2, (r[1] + r[3]) / 2); return [c.map(r2)]; })();
          if (m.type === 'legend') points = (() => { const r = it.rect; const a = pg.vp.convertToViewportPoint(r[0], r[1]), b = pg.vp.convertToViewportPoint(r[2], r[3]); return [[Math.min(a[0], b[0]), Math.min(a[1], b[1])].map(r2)]; })();
          if (m.type === 'stamp' || m.type === 'image' || m.type === 'attachment') points = (() => { const r = it.rect; const a = pg.vp.convertToViewportPoint(r[0], r[1]), b = pg.vp.convertToViewportPoint(r[2], r[3]); return [[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])]].map((p) => p.map(r2)); })();
          const comment = MEASURE_SET.has(m.type) ? (it.contents || '').split('\n').slice(1).join('\n') : m.type === 'text' || m.type === 'callout' || m.type === 'stamp' ? m.comment
            : m.type === 'image' ? String(it.contents || '').replace(/\r\n?/g, '\n').replace(/\n?Space: [^\n]*$/, '') : it.contents;
          res = [{
            ...m, points, holes, subject: it.subj || m.subject, author: it.author || m.author, comment: comment == null ? m.comment : comment,
            text: m.type === 'text' || m.type === 'callout' ? g.text : m.text,
            style: { ...m.style, stroke: g.style.stroke, opacity: g.style.opacity, ...(it.ic ? { fill: g.style.fill } : {}) },
          }];
        } else if (!j) {
          res.forEach((a) => {
            if (!MEASURE_SET.has(a.type)) return;
            // keep the value the other program displayed (it knows its own scale)
            const lines = (a.comment || '').split('\n');
            if (/\d/.test(lines[0] || '')) a.importedText = lines[0].trim();
            a.comment = lines.slice(1).join('\n');
          });
        }
      }
      if (pl && res.length) {
        // edited in Bluebeam: take status/trade/location from the punch line; or the item lost PDFSmith's data there
        const base = res[0].punch || (j && j.markup && j.markup.punch) || null;
        // a location that was the spaces' own when saved (and wasn't changed) keeps following the spaces
        const locSame = base && !base.loc && j && typeof j.loc === 'string' && j.loc === pl.loc;
        const pp = { ...(base || {}), no: (base && base.no) || pl.no, status: pl.status || (base && base.status) || 'Open', trade: pl.trade, loc: locSame ? '' : pl.loc };
        if (!(j && it.sigOk)) {
          res[0].punch = pp;
          if (pp.status !== 'Closed') delete pp.closed;
          else pp.closed = pp.closed || new Date().toISOString();
        }
      }
      res.forEach((a, k) => {
        a.page = it.page;
        // a markup without an id of its own gets one from its place in the file, the same every time it's opened
        const at = it.ref ? `r${it.page}-${it.ref.replace(/ 0 R$/, '').replace(/\D+/g, '_')}` : '';
        a.id = (j && j.markup && j.markup.id) || (it.nm ? it.nm + (res.length > 1 ? '-' + k : '') : '') || (at ? at + (res.length > 1 ? '-' + k : '') : '') || uid();
        applyReplies(a, it.replies);
        if (det && !(j && it.sigOk)) {
          if (holdsDetails(a)) {
            detailsFromLine(a, det.fields);
            if (det.fields.phase && !linePhases.has(markupTypeKey(a))) linePhases.set(markupTypeKey(a), det.fields.phase);
          }
          else a.comment = (a.comment ? a.comment + '\n' : '') + det.line; // not an item: the line stays in its comment
        }
        // locked in Bluebeam or Acrobat (the annotation's Locked flag): locked here
        if (it.flags & 128) a.locked = true;
        else delete a.locked;
        // on a layer in the PDF (Bluebeam's markup layers): on it here
        if (it.layer) a.layer = it.layer;
        else delete a.layer;
        if (!j && it.ref) a.origin = { ref: it.ref, parts: res.length, part: k, sig: originSig(a), det: det ? det.line : '', ...(a.locked ? { locked: true } : {}), ...(a.layer ? { layer: a.layer } : {}) };
        out.push(a);
      });
    }
    // photos go back on the markup they were taken for, in order; one whose markup is gone stays as an attachment
    const byMarkup = new Map();
    for (const { it, j } of photos) {
      const parent = out.find((a) => a.id === j.photoOf) ||
        (j.ofRef ? out.find((a) => a.origin && a.origin.ref === j.ofRef && (a.origin.part || 0) === (j.ofPart || 0)) : null);
      const id = it.file && it.file.id;
      if (!id) continue;
      if (parent) {
        if (!byMarkup.has(parent)) byMarkup.set(parent, []);
        const desc = it.sigOk ? j.desc || '' : photoDescFrom(it.contents);
        const ph = { id, name: j.name || (it.file && it.file.name) || 'Photo.jpg', added: j.added || pdfDate(it.created) };
        if (desc) ph.desc = desc;
        if (j.orig && Array.isArray(j.marks)) Object.assign(ph, { orig: j.orig, marks: j.marks }); // re-editable where the original is
        byMarkup.get(parent).push({ n: j.n || 0, ph });
      } else {
        const r = it.rect, pg = state.pages[it.page];
        const c0 = pg.vp.convertToViewportPoint(r[0], r[1]), c1 = pg.vp.convertToViewportPoint(r[2], r[3]);
        out.push({
          id: it.nm || uid(), type: 'attachment', page: it.page,
          points: [[Math.min(c0[0], c1[0]), Math.min(c0[1], c1[1])], [Math.max(c0[0], c1[0]), Math.max(c0[1], c1[1])]].map((q) => q.map(r2)),
          style: { stroke: '#1f6feb', width: 1, opacity: 1 }, subject: 'Photo', label: '', author: it.author || '', created: pdfDate(it.created),
          comment: it.sigOk ? j.desc || '' : photoDescFrom(it.contents), status: '', media: id, fileName: j.name || 'Photo.jpg', mime: it.file.type || 'image/jpeg',
        });
      }
    }
    for (const a of out) {
      const list = byMarkup.get(a);
      if (list) a.photos = list.sort((x, y) => x.n - y.n).map((x) => x.ph);
      else delete a.photos; // only the photos really in the PDF
    }
    for (const [gid, g] of groups) {
      const base = g.markup || { type: 'count', style: { ...DEFAULT_STYLES.count }, subject: 'Count', author: state.author, created: new Date().toISOString(), comment: '', status: '' };
      const parts = g.parts.sort((a, b) => a.n - b.n);
      const m = { ...base, id: gid, type: 'count', page: g.page, points: parts.map((p) => p.c) };
      countDoneFrom(m, parts);
      out.push(m);
    }
    out.forEach((a) => {
      if (ids.has(a.id)) a.id = uid();
      ids.add(a.id);
      a.style = { ...(DEFAULT_STYLES[a.type] || {}), ...(a.style || {}) };
      if (a.origin) a.origin.sig = originSig(a); // snapshot as finally shown, so "untouched" is exact
    });
    if (applyScales) {
      const entries = Object.entries(pageScales);
      if (entries.length) {
        const same = entries.every(([, s]) => s.unit === entries[0][1].unit && Math.abs(s.unitsPerPt - entries[0][1].unitsPerPt) < 1e-9);
        state.scales = same ? { all: entries[0][1], pages: {} } : { all: state.scales.all || G.DEFAULT_SCALE, pages: Object.fromEntries(entries) };
      }
    }
    return out;
  }

  /** "Punch #12 · Open · Trade: Drywall · Location: Level 2" (first line of a punch item's comment). */
  function parsePunchLine(contents) {
    const c = String(contents || '').replace(/\r\n?/g, '\n');
    const m = /^Punch #(\d+)([^\n]*)(?:\n|$)/.exec(c);
    if (!m) return null;
    const out = { no: +m[1], status: '', trade: '', loc: '', rest: c.slice(m[0].length) };
    for (const part of m[2].split(' · ').map((x) => x.trim()).filter(Boolean)) {
      const st = PUNCH_STATUS.find((v) => v.toLowerCase() === part.toLowerCase());
      if (st) out.status = st;
      else if (/^trade:/i.test(part)) out.trade = part.replace(/^trade:\s*/i, '');
      else if (/^location:/i.test(part)) out.loc = part.replace(/^location:\s*/i, '');
    }
    return out;
  }

  /** A photo's description from its comment, without the "— Photo 1 of 2, Cloud" PDFSmith adds. */
  function photoDescFrom(contents) {
    const c = String(contents || '').replace(/\r\n?/g, '\n').trim();
    if (/^Photo \d+ of \d+ — [^\n]*$/.test(c)) return '';
    return c.replace(/\n+— Photo \d+ of \d+, [^\n]*$/, '').trim();
  }

  function guessMime(name) {
    const ext = (/\.([a-z0-9]+)$/i.exec(name || '') || [])[1];
    return {
      jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', heic: 'image/heic', webp: 'image/webp', pdf: 'application/pdf',
      txt: 'text/plain', csv: 'text/csv', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', mp4: 'video/mp4', mov: 'video/quicktime', zip: 'application/zip',
    }[(ext || '').toLowerCase()] || 'application/octet-stream';
  }

  /** Everything about a markup that, if changed in PDFSmith, means the original has to be updated. */
  function originSig(a) {
    const sig = [a.type, a.page, a.points, a.holes || null, a.style, a.text || '', a.subtext || '', a.subject || '', a.comment || '', a.status || '', a.label || '', a.importedText || ''];
    if (a.punch) sig.push(a.punch); // only when there is one, so other markups' fingerprints stay as they were
    return JSON.stringify(sig);
  }

  /** Which original markups (e.g. Bluebeam's) to keep untouched or update in place when saving. */
  function preserveOpts() {
    if (!state.origBytes) return {};
    const groups = new Map();
    for (const a of state.annots) {
      if (!a.origin) continue;
      if (!groups.has(a.origin.ref)) groups.set(a.origin.ref, []);
      groups.get(a.origin.ref).push(a);
    }
    const keep = new Set(), patch = new Map();
    for (const [ref, list] of groups) {
      const parts = list[0].origin.parts || 1;
      if (list.length === parts && list.every((a) => originSig(a) === a.origin.sig && markupDetailsLine(a) === (a.origin.det || '') && !!a.locked === !!a.origin.locked && (a.layer || '') === (a.origin.layer || ''))) keep.add(ref);
      else if (list.length === 1 && parts === 1) patch.set(list[0].id, ref);
    }
    return { base: state.origBytes, keep, patch };
  }

  function applyReplies(a, replies) {
    for (const r of replies || []) {
      if (r.model === 'Review' && r.state) {
        const st = r.state.charAt(0).toUpperCase() + r.state.slice(1).toLowerCase();
        a.status = st === 'None' ? '' : st;
        if (a.status === 'Completed') {
          // checked off in Bluebeam: when and by whom
          if (!a.doneAt) a.doneAt = pdfDate(r.date);
          if (!a.doneBy && r.author) a.doneBy = r.author;
        }
      } else if (r.contents && !r.state) {
        a.comment = (a.comment ? a.comment + '\n' : '') + `${r.author || 'Reply'}: ${r.contents}`;
      }
    }
    if (a.status !== 'Completed') {
      delete a.doneAt;
      delete a.doneBy;
    }
  }
  /** A count's points each carry their own status in the PDF: Completed ones are checked off. */
  function countDoneFrom(m, parts) {
    const last = parts.map((p) => {
      const rv = (p.replies || []).filter((r) => r.model === 'Review' && r.state);
      return rv.length ? rv[rv.length - 1] : null;
    });
    if (!last.some(Boolean)) return; // no statuses in the file: keep what PDFSmith saved
    const done = {}, by = {};
    last.forEach((r, k) => {
      if (!r || !/^completed$/i.test(r.state)) return;
      done[k] = (m.donePts && m.donePts[k]) || pdfDate(r.date);
      const w = (m.donePts && m.donePts[k] && m.donePtsBy && m.donePtsBy[k]) || r.author;
      if (w) by[k] = w;
    });
    const n = Object.keys(done).length;
    if (n) m.donePts = done;
    else delete m.donePts;
    if (Object.keys(by).length) m.donePtsBy = by;
    else delete m.donePtsBy;
    const first = last[0] && !/^completed$/i.test(last[0].state) ? last[0].state.charAt(0).toUpperCase() + last[0].state.slice(1).toLowerCase() : '';
    if (n === parts.length) {
      if (m.status !== 'Completed') {
        m.status = 'Completed';
        m.doneAt = m.doneAt || Object.values(done).sort().pop();
      }
    } else {
      if (m.status === 'Completed') m.status = '';
      if (first) m.status = first === 'None' ? '' : first;
      delete m.doneAt;
      delete m.doneBy;
    }
  }

  /* ---------------- page DOM & rendering ---------------- */
  let pageObserver = null;
  const visible = new Set();

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVGNS, tag);
    for (const k in attrs || {}) el.setAttribute(k, attrs[k]);
    return el;
  }

  function buildPages() {
    if (pageObserver) pageObserver.disconnect();
    visible.clear();
    pagesEl.innerHTML = '';
    pageObserver = new IntersectionObserver(onPageIntersect, { root: viewer, rootMargin: '600px 200px' });
    state.pages.forEach((pg, i) => {
      const el = document.createElement('div');
      el.className = 'page';
      el.dataset.page = i;
      const canvas = document.createElement('canvas');
      const vb = `0 0 ${pg.vp.width} ${pg.vp.height}`;
      const hl = svgEl('svg', { class: 'overlay hl', viewBox: vb, preserveAspectRatio: 'none', style: 'mix-blend-mode:multiply;pointer-events:none' });
      const svg = svgEl('svg', { class: 'overlay', viewBox: vb, preserveAspectRatio: 'none' });
      const layers = {
        spaces: svgEl('g', { class: 'l-spaces' }),
        images: svgEl('g', { class: 'l-images' }),
        search: svgEl('g', { class: 'l-search' }),
        annots: svgEl('g', { class: 'l-annots' }),
        badges: svgEl('g', { class: 'l-badges' }),
        sel: svgEl('g', { class: 'l-sel' }),
        draft: svgEl('g', { class: 'l-draft' }),
        snap: svgEl('g', { class: 'l-snap snap-mark' }),
        hl: svgEl('g'),
        hlDraft: svgEl('g'),
      };
      svg.append(layers.spaces, layers.images, layers.search, layers.annots, layers.badges, layers.sel, layers.draft, layers.snap);
      hl.append(layers.hl, layers.hlDraft);
      const lab = document.createElement('div');
      lab.className = 'page-label';
      lab.textContent = pageLabel(i) !== String(i + 1) ? `${pageLabel(i)}  (page ${i + 1})` : `Page ${i + 1}`;
      el.append(canvas, hl, svg, lab);
      pagesEl.append(el);
      Object.assign(pg, { el, canvas, svg, layers, renderedScale: null, imgEls: new Map() });
      // (a page of a drawing being rebuilt — a flatten, a page edit — takes no input)
      svg.addEventListener('pointerdown', (e) => state.pages[i] && state.pages[i].svg === svg && onPointerDown(e, i));
      svg.addEventListener('dblclick', (e) => state.pages[i] && state.pages[i].svg === svg && onDblClick(e, i));
      svg.addEventListener('contextmenu', (e) => e.preventDefault());
      pageObserver.observe(el);
      renderAnnots(i);
    });
  }

  function onPageIntersect(entries) {
    for (const en of entries) {
      const i = +en.target.dataset.page;
      const pg = state.pages[i];
      if (!pg) continue;
      if (en.isIntersecting) {
        visible.add(i);
        renderPage(i);
        if (state.schedules.length) tagsInView(i);
      } else {
        visible.delete(i);
        releasePage(i);
      }
    }
  }

  function releasePage(i) {
    const pg = state.pages[i];
    if (pg.task) pg.task.cancel();
    pg.task = null;
    if (pg.renderedScale != null) {
      const c = document.createElement('canvas');
      pg.canvas.replaceWith(c);
      pg.canvas = c;
      pg.renderedScale = null;
    }
  }

  async function renderPage(i) {
    const pg = state.pages[i];
    const want = state.scale;
    if (!pg || pg.renderedScale === want || pg.renderingScale === want) return;
    if (pg.task) pg.task.cancel();
    const dpr = window.devicePixelRatio || 1;
    let s = want * dpr;
    const maxPx = 14e6;
    if (pg.vp.width * pg.vp.height * s * s > maxPx) s = Math.sqrt(maxPx / (pg.vp.width * pg.vp.height));
    const vp = pg.pdfPage.getViewport({ scale: s });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    const task = pg.pdfPage.render(renderParams(canvas.getContext('2d'), vp));
    pg.task = task;
    pg.renderingScale = want;
    try {
      await task.promise;
    } catch (e) {
      if (pg.task === task) { pg.task = null; pg.renderingScale = null; }
      if (!(e && e.name === 'RenderingCancelledException')) console.error(e);
      return;
    }
    if (pg.task !== task) return;
    pg.task = null;
    pg.renderingScale = null;
    if (!pg.extLinksP) extLinksOf(i).then((l) => l.length && pg === state.pages[i] && renderAnnots(i));
    pg.canvas.replaceWith(canvas);
    pg.canvas = canvas;
    pg.renderedScale = want;
  }

  function applyScale() {
    closeInlineEditor(true);
    if (tagCard.hit) hideTagCard();
    for (const pg of state.pages) {
      pg.el.style.width = pg.vp.width * state.scale + 'px';
      pg.el.style.height = pg.vp.height * state.scale + 'px';
    }
    clearTimeout(applyScale.t);
    applyScale.t = setTimeout(() => visible.forEach(renderPage), 120);
    renderSel();
    renderDraft();
    renderAllBadges();
  }

  /* ---------------- thumbnails ---------------- */
  let thumbObserver = null;
  function buildThumbs() {
    const wrap = $('#thumbs');
    wrap.innerHTML = '';
    if (thumbObserver) thumbObserver.disconnect();
    thumbObserver = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          const i = +en.target.dataset.page;
          thumbObserver.unobserve(en.target);
          renderThumb(i, en.target.querySelector('canvas'));
        }
      },
      { root: wrap.closest('.tab-body'), rootMargin: '300px' },
    );
    state.pages.forEach((pg, i) => {
      const d = document.createElement('div');
      d.className = 'thumb';
      d.dataset.page = i;
      const c = document.createElement('canvas');
      const w = 150, h = Math.round((150 * pg.vp.height) / pg.vp.width);
      c.style.width = w + 'px';
      c.style.height = h + 'px';
      const cap = document.createElement('span');
      cap.className = 'thumb-cap';
      cap.textContent = cap.title = thumbCaption(i);
      d.append(c, cap);
      d.addEventListener('click', () => goToPage(i));
      wrap.append(d);
      thumbObserver.observe(d);
    });
  }

  async function renderThumb(i, canvas) {
    const pg = state.pages[i];
    if (!pg) return;
    const s = (150 / pg.vp.width) * (window.devicePixelRatio || 1);
    const vp = pg.pdfPage.getViewport({ scale: s });
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    try {
      await pg.pdfPage.render(renderParams(canvas.getContext('2d'), vp)).promise;
    } catch (e) { /* page went away */ }
  }

  /* ---------------- zoom & navigation ---------------- */
  function maxPageWidth() {
    if (state.viewMode === 'single' && state.pages[state.current]) return state.pages[state.current].vp.width;
    return Math.max(...state.pages.map((p) => p.vp.width), 1);
  }

  function pointAtClient(cx, cy) {
    for (const pg of state.pages) {
      if (!pg.el.offsetParent) continue; // hidden in single page view
      const r = pg.el.getBoundingClientRect();
      if (cy >= r.top - 8 && cy <= r.bottom + 8) {
        return { page: pg.index, pt: [(cx - r.left) / state.scale, (cy - r.top) / state.scale] };
      }
    }
    return null;
  }

  function setZoom(mode, focal, noAnchor) {
    if (!state.pages.length) return;
    let s;
    const availW = viewer.clientWidth - 48, availH = viewer.clientHeight - 48;
    if (mode === 'fit-width') s = availW / maxPageWidth();
    else if (mode === 'fit-page') {
      const pg = state.pages[state.current] || state.pages[0];
      s = Math.min(availW / pg.vp.width, availH / pg.vp.height);
    } else s = +mode;
    s = Math.max(0.05, Math.min(16, s || 1));
    state.zoomMode = typeof mode === 'string' && mode.startsWith('fit') ? mode : null;
    const vr = viewer.getBoundingClientRect();
    const fx = focal ? focal.x : viewer.clientWidth / 2;
    const fy = focal ? focal.y : viewer.clientHeight / 2;
    const anchor = noAnchor ? null : pointAtClient(vr.left + fx, vr.top + fy);
    state.scale = s;
    applyScale();
    if (anchor) {
      const el = state.pages[anchor.page].el;
      viewer.scrollLeft = el.offsetLeft + anchor.pt[0] * s - fx;
      viewer.scrollTop = el.offsetTop + anchor.pt[1] * s - fy;
    }
    updateZoomUI();
  }

  function updateZoomUI() {
    const s = state.scale;
    for (const sel of $$('.zoom-select')) {
      if (state.zoomMode) sel.value = state.zoomMode;
      else {
        const match = [...sel.options].find((o) => Math.abs(+o.value - s) < 1e-3);
        const custom = sel.querySelector('[value=custom]');
        if (match) sel.value = match.value;
        else {
          custom.textContent = Math.round(s * 100) + '%';
          sel.value = 'custom';
        }
      }
    }
    $('#st-zoom').textContent = Math.round(s * 100) + '%';
  }

  function zoomBy(f, focal) {
    setZoom(state.scale * f, focal);
  }

  function goToPage(i, instant) {
    const pg = state.pages[i];
    if (!pg) return;
    if (state.viewMode === 'single') {
      const changedPage = i !== state.current || !pg.el.classList.contains('current');
      setCurrent(i);
      if (changedPage && state.zoomMode) setZoom(state.zoomMode, null, true); // pages can differ in size
      viewer.scrollTop = 0;
      return;
    }
    viewer.scrollTo({ top: pg.el.offsetTop - 18, behavior: instant ? 'auto' : 'smooth' });
    setCurrent(i);
  }

  /** Single page view shows only the current page. */
  function showOnly(i) {
    for (const pg of state.pages) pg.el.classList.toggle('current', pg.index === i);
  }

  function setViewMode(mode, quiet) {
    state.viewMode = mode === 'single' ? 'single' : 'continuous';
    store.set('pe:viewMode', state.viewMode);
    pagesEl.classList.toggle('single', state.viewMode === 'single');
    updateViewModeButtons();
    if (!state.pages.length) return;
    showOnly(state.current);
    if (state.zoomMode) setZoom(state.zoomMode, null, true);
    goToPage(state.current, true);
    if (!quiet) toast(state.viewMode === 'single' ? 'Single page view — the mouse wheel zooms; ‹ ›, Ctrl+← → or Page Up/Down change pages' : 'Continuous scrolling');
  }

  function updateViewModeButtons() {
    const single = state.viewMode === 'single';
    for (const b of $$('[data-action=view-mode]')) {
      const lbl = b.querySelector('.lbl');
      b.innerHTML = `<i data-icon="${single ? 'continuous' : 'singlepage'}"></i>` + (lbl ? `<span class="lbl">${single ? 'Continuous' : 'Single Page'}</span>` : '');
      b.title = single ? 'Switch to continuous scrolling' : 'Switch to single page view';
      PE.icons.hydrate(b);
    }
  }

  // single page view: scrolling past the end of a page turns the page
  let wheelAcc = 0, wheelLock = 0;
  function wheelPage(e) {
    const now = Date.now();
    if (now < wheelLock) return;
    const atBottom = viewer.scrollTop + viewer.clientHeight >= viewer.scrollHeight - 2;
    const atTop = viewer.scrollTop <= 1;
    if ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop)) {
      wheelAcc = 0;
      return;
    }
    wheelAcc += e.deltaY;
    if (wheelAcc > 160 && state.current < state.pages.length - 1) {
      wheelAcc = 0;
      wheelLock = now + 450;
      goToPage(state.current + 1, true);
    } else if (wheelAcc < -160 && state.current > 0) {
      wheelAcc = 0;
      wheelLock = now + 450;
      goToPage(state.current - 1, true);
      viewer.scrollTop = viewer.scrollHeight;
    }
  }

  /* ---------------- side panels ---------------- */
  const narrow = () => matchMedia('(max-width: 820px)').matches;
  const panelPrefs = store.get('pe:panels', { left: true, right: true });
  function setPanel(side, open, remember) {
    $('#app').classList.toggle('hide-' + side, !open);
    if (open && narrow()) {
      const other = side === 'left' ? 'right' : 'left';
      $('#app').classList.add('hide-' + other);
    }
    updateToggleButtons();
    if (remember && !narrow()) {
      panelPrefs[side] = open;
      store.set('pe:panels', panelPrefs);
    }
  }
  const panelOpen = (side) => !$('#app').classList.contains('hide-' + side);

  function setCurrent(i) {
    if (state.viewMode === 'single') showOnly(i);
    if (state.current === i && $('#page-input').value == i + 1) return;
    state.current = i;
    $('#page-input').value = i + 1;
    updatePageLab();
    updateFloorTabs();
    $$('#sh-list .sh-row').forEach((r) => r.classList.toggle('cur', +r.dataset.shPage === i));
    $$('.thumb').forEach((t) => t.classList.toggle('active', +t.dataset.page === i));
    const t = $(`.thumb[data-page="${i}"]`);
    if (t) {
      const wrap = t.closest('.tab-body');
      const tr = t.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
      if (tr.top < wr.top || tr.bottom > wr.bottom) wrap.scrollTop += tr.top - wr.top - 40;
    }
    refreshScaleUI();
    if ($('#markup-page-only').checked) refreshList();
  }

  let scrollRaf = 0;
  viewer.addEventListener('scroll', () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      if (state.viewMode === 'single') return;
      const mid = viewer.scrollTop + viewer.clientHeight / 2;
      let cur = 0;
      for (const pg of state.pages) {
        if (pg.el.offsetTop <= mid) cur = pg.index;
        else break;
      }
      if (state.pages.length) setCurrent(cur);
    });
  });

  /* ---------------- markup rendering ---------------- */
  function opsToSVG(ops, id) {
    let s = id ? `<g data-id="${id}">` : '<g>';
    for (const p of ops.paths) {
      if (!p.cmds.length) continue;
      s += `<path d="${G.cmdsToD(p.cmds)}" fill="${p.fill || 'none'}" fill-opacity="${p.fillOpacity == null ? 1 : p.fillOpacity}"` +
        ` stroke="${p.stroke && p.width > 0 ? p.stroke : 'none'}" stroke-width="${p.width || 0}" stroke-opacity="${p.opacity == null ? 1 : p.opacity}"` +
        ` stroke-linecap="${p.cap || 'round'}" stroke-linejoin="round"${p.dash ? ` stroke-dasharray="${p.dash.join(' ')}"` : ''}/>`;
    }
    for (const im of ops.images || []) {
      s += `<image href="${esc(im.src)}" x="${im.x}" y="${im.y}" width="${im.w}" height="${im.h}" preserveAspectRatio="none" opacity="${im.opacity == null ? 1 : im.opacity}"/>`;
    }
    for (const t of ops.texts) {
      s += `<text x="${t.x}" y="${t.y}" font-size="${t.size}" font-family="${G.fontCss(t.font)}"${t.bold ? ' font-weight="bold"' : ''}${t.italic ? ' font-style="italic"' : ''}` +
        ` fill="${t.color}" fill-opacity="${t.opacity == null ? 1 : t.opacity}" text-anchor="${t.align === 'center' ? 'middle' : t.align === 'right' ? 'end' : 'start'}" xml:space="preserve">${esc(t.text)}</text>`;
    }
    return s + '</g>';
  }

  function renderAnnots(i) {
    const pg = state.pages[i];
    if (!pg || !pg.layers) return;
    let main = '', hl = '', spaces = '', links = '';
    const withPhotos = [];
    for (const a of state.annots) {
      if (a.page !== i || !markupShown(a)) continue;
      if (a.type === 'link') {
        links += linkSVG(a);
        continue;
      }
      if (a.type === 'space') {
        spaces += opsToSVG(geo(a).ops, a.id);
        continue;
      }
      const g = geo(a);
      const svg = a.type === 'image' ? photoFrameSVG(a, g) : opsToSVG(g.ops, a.id);
      if (a.type === 'highlight') hl += svg;
      else main += svg;
      if (hasBadge(a)) withPhotos.push(a);
    }
    const fk = state.preset && state.preset.room, shownIn = state.pickRoom === 'show' ? state.showIn || {} : null;
    if (fk || shownIn) {
      for (const { a } of spacesOnPage(i)) {
        const k = spaceKeyOf(a);
        if (k !== fk && !(shownIn && shownIn[k])) continue;
        spaces += `<path class="room-focus" d="M${a.points.map((q) => `${q[0]} ${q[1]}`).join(' L')} Z" fill="#ffb300" fill-opacity="0.1" stroke="#ff8f00" stroke-width="4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
      }
    }
    // the links already in the PDF to a sheet (Bluebeam's hyperlinks): they work here too — its web links aren't outlined
    if (linksShown()) for (const x of sheetLinksOf(pg)) links += extLinkSVG(x);
    pg.layers.annots.innerHTML = links + main;
    pg.layers.hl.innerHTML = hl;
    pg.layers.spaces.innerHTML = spaces;
    pg.layers.badges.innerHTML = withPhotos.length ? badgesSVG(withPhotos) : '';
    renderImages(i);
  }

  /* Photos on the drawing: kept as live <image> elements (moving one doesn't reload the picture). */
  const XLINK = 'http://www.w3.org/1999/xlink';
  function renderImages(i) {
    const pg = state.pages[i];
    const els = pg.imgEls;
    const want = [];
    for (const a of state.annots) {
      if (a.page !== i || a.type !== 'image') continue;
      const url = mediaStore.url(a.media);
      if (!url) continue;
      let el = els.get(a.id);
      if (!el) {
        el = svgEl('image', { preserveAspectRatio: 'none' });
        els.set(a.id, el);
      }
      if (el.getAttribute('href') !== url) {
        el.setAttribute('href', url);
        el.setAttributeNS(XLINK, 'xlink:href', url);
      }
      const r = G.rectFrom(a.points[0], a.points[1] || a.points[0]);
      el.setAttribute('x', r.x);
      el.setAttribute('y', r.y);
      el.setAttribute('width', Math.max(0.1, r.w));
      el.setAttribute('height', Math.max(0.1, r.h));
      el.setAttribute('opacity', a.style && a.style.opacity != null ? a.style.opacity : 1);
      want.push(el);
    }
    const keep = new Set(want);
    for (const [id, el] of els) {
      if (keep.has(el)) continue;
      el.remove();
      els.delete(id);
    }
    const kids = pg.layers.images.children;
    if (kids.length !== want.length || want.some((el, k) => kids[k] !== el)) want.forEach((el) => pg.layers.images.append(el));
  }

  /** A photo's frame (and a placeholder until the picture is loaded). */
  function photoFrameSVG(a, g) {
    let s = `<g data-id="${a.id}">`;
    if (!mediaStore.url(a.media)) {
      const gone = !a.media || mediaStore.missing.has(a.media);
      if (!gone) mediaStore.load(a.media).then((m) => m && renderAnnots(a.page));
      const r = G.rectFrom(a.points[0], a.points[1] || a.points[0]);
      const fs = Math.max(3, Math.min(r.w / 11, r.h / 4, 14));
      s += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#e3e6ea" stroke="#9aa3ad" stroke-width="${Math.max(0.4, fs / 12)}"/>` +
        `<text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + fs * 0.35}" font-size="${fs}" text-anchor="middle" fill="#5f6b77" font-family="Helvetica, Arial, sans-serif">${gone ? 'Photo not on this device' : 'Loading photo…'}</text>`;
    }
    return s + opsToSVG(g.ops) + '</g>';
  }

  /* Camera badge on markups that have photos (same size on screen at any zoom; tap to view). */
  const BADGE_PX = 11;
  function badgeCenter(a) {
    const b = geo(a).bbox;
    // on a punch pin the camera sits just outside, so the number stays readable
    if (a.type === 'punch') return [b.x + b.w + (BADGE_PX * 0.6) / state.scale, b.y + (BADGE_PX * 0.1) / state.scale];
    return [b.x + b.w, b.y];
  }
  function badgesSVG(list) {
    const k = 1 / state.scale, r0 = BADGE_PX * k;
    let s = '';
    for (const a of list) {
      if (a.punch && a.type !== 'punch') {
        // punch number on the markup's top-left corner
        const b = geo(a).bbox, pr = 10 * k, col = G.PUNCH_COLORS[a.punch.status || 'Open'] || '#777';
        const t = String(a.punch.no);
        const w = Math.max(pr * 2, pr * (0.9 + t.length * 0.62));
        s += `<g class="pn-badge"><rect x="${b.x - w / 2}" y="${b.y - pr}" width="${w}" height="${pr * 2}" rx="${pr}" fill="${col}" stroke="#fff" stroke-width="${1.5 * k}"/>` +
          `<text x="${b.x}" y="${b.y + pr * 0.36}" font-size="${pr}" text-anchor="middle" fill="#fff" font-weight="bold" font-family="Helvetica, Arial, sans-serif">${esc(t)}</text></g>`;
      }
      // ✓ done (completion list): on the markup's lower right corner, or on each checked point of a count
      if (a.type === 'count' && isTracked(a)) {
        const rad = Math.max(4, (+a.style.fontSize || 12) * 0.5), rr = Math.max(rad * 0.62, 5 * k);
        a.points.forEach((q, n) => {
          if (pointDone(a, n)) s += doneMarkSVG(q[0] + rad * 0.78, q[1] - rad * 0.78, rr, k);
        });
      } else if (isTracked(a) && a.status === 'Completed') {
        const b = geo(a).bbox;
        s += doneMarkSVG(b.x + b.w, b.y + b.h, 8 * k, k);
      }
      if (!a.photos || !a.photos.length) continue;
      const [cx, cy] = badgeCenter(a);
      const n = a.photos.length;
      const r = a.type === 'punch' ? r0 * 0.75 : r0;
      s += `<g class="ph-badge"><circle cx="${cx}" cy="${cy}" r="${r}" fill="#1f6feb" stroke="#fff" stroke-width="${1.5 * k}"/>` +
        `<path transform="translate(${cx - r * 0.62} ${cy - r * 0.62}) scale(${(r * 1.24) / 24})" d="M3 8h4l2-3h6l2 3h4v11H3z" fill="#fff"/>` +
        `<circle cx="${cx}" cy="${cy + r * 0.08}" r="${r * 0.26}" fill="#1f6feb"/>`;
      if (n > 1) {
        s += `<circle cx="${cx + r * 0.85}" cy="${cy - r * 0.85}" r="${r * 0.58}" fill="#e53935" stroke="#fff" stroke-width="${k}"/>` +
          `<text x="${cx + r * 0.85}" y="${cy - r * 0.85 + r * 0.25}" font-size="${r * 0.72}" text-anchor="middle" fill="#fff" font-weight="bold" font-family="Helvetica, Arial, sans-serif">${n}</text>`;
      }
      s += '</g>';
    }
    return s;
  }
  /** Photos, a punch number, or ✓ done: something drawn over the markup. */
  function hasBadge(a) {
    if ((a.photos && a.photos.length) || (a.punch && a.type !== 'punch')) return true;
    if (!isTracked(a)) return false;
    return a.status === 'Completed' || (a.type === 'count' && !!a.donePts && Object.keys(a.donePts).length > 0);
  }
  function doneMarkSVG(cx, cy, r, k) {
    return `<g class="done-badge"><circle cx="${cx}" cy="${cy}" r="${r}" fill="#2e7d32" stroke="#fff" stroke-width="${Math.min(1.4 * k, r * 0.25)}"/>` +
      `<path d="M${cx - r * 0.45} ${cy + r * 0.02}L${cx - r * 0.12} ${cy + r * 0.36}L${cx + r * 0.48} ${cy - r * 0.34}" fill="none" stroke="#fff" stroke-width="${r * 0.3}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }
  function renderAllBadges() {
    const by = new Map();
    for (const a of state.annots) {
      if (!hasBadge(a) || !markupShown(a)) continue;
      if (!by.has(a.page)) by.set(a.page, []);
      by.get(a.page).push(a);
    }
    for (const pg of state.pages) {
      if (!pg.layers) continue;
      const list = by.get(pg.index);
      if (list) pg.layers.badges.innerHTML = badgesSVG(list);
      else if (pg.layers.badges.firstChild) pg.layers.badges.innerHTML = '';
    }
  }
  function badgeHit(i, p, e) {
    for (let k = state.annots.length - 1; k >= 0; k--) {
      const a = state.annots[k];
      if (a.page !== i || !a.photos || !a.photos.length || !markupShown(a)) continue;
      const pin = a.type === 'punch';
      if (pin) {
        // a tap on the pin itself is for the pin; its camera badge is just outside
        const b = geo(a).bbox;
        if (G.dist(p, [b.x + b.w / 2, b.y + b.h / 2]) <= b.w / 2) continue;
      }
      const r = ((pin ? BADGE_PX * 0.75 : BADGE_PX) + reach(e, pin ? 1 : 3)) / state.scale;
      if (G.dist(badgeCenter(a), p) <= r) return a;
    }
    return null;
  }

  function renderAllAnnots() {
    refreshLegends();
    state.pages.forEach((_, i) => renderAnnots(i));
  }

  const selected = () => state.annots.find((a) => a.id === state.sel) || null;
  /** Several markups selected together (Select Multiple, Shift-click, a box, Ctrl+A) — [] unless two or more. */
  function multiSel() {
    if (!state.multi || state.multi.length < 2) return [];
    const ids = new Set(state.multi);
    const list = state.annots.filter((a) => ids.has(a.id));
    return list.length > 1 ? list : [];
  }
  const hasMulti = () => multiSel().length > 1;
  /** Can be picked with others: markups on the drawing (not spaces or viewports) that are shown. */
  const multiOk = (a) => !!a && listed(a) && markupShown(a);
  /** What's selected: the group, or the one markup. */
  function selection() {
    const many = multiSel();
    if (many.length) return many;
    const a = selected();
    return a ? [a] : [];
  }
  /** Hidden markups show while they're selected: draw again the pages where that changes. */
  function revealChanged(ids) {
    const pages = new Set();
    for (const id of ids || []) {
      const a = state.annots.find((m) => m.id === id);
      if (a && !markupShown(a, true)) pages.add(a.page);
    }
    pages.forEach(renderAnnots);
  }
  /** Select these markups together (just one of them: an ordinary selection; none: nothing). */
  function selectMany(ids) {
    const ok = new Set(state.annots.filter(listed).map((a) => a.id));
    const list = [...new Set(ids || [])].filter((id) => ok.has(id));
    if (list.length < 2) return select(list[0] || null);
    const before = [...(state.multi || []), state.sel].filter(Boolean);
    state.multi = list;
    state.sel = null;
    state.activeVertex = null;
    showProperties();
    revealChanged([...before, ...list]);
    setHint(state.tool === 'selectbox' ? HINTS.selectbox : `${list.length} selected: drag one of them to move them all · Shift-click adds or takes one out · Delete removes them · Esc clears`);
    renderSel();
    refreshProps();
    refreshScaleUI();
    refreshList();
  }
  /** Add a markup to the selection, or take it out (Shift-click, Select Multiple). */
  function toggleSel(id) {
    const cur = selection().map((a) => a.id);
    const k = cur.indexOf(id);
    if (k >= 0) cur.splice(k, 1);
    else cur.push(id);
    selectMany(cur);
  }
  /* Locked markups (Bluebeam's Lock, the PDF's Locked flag): they can be selected, but not moved, reshaped,
   * restyled, erased, deleted or flattened until they're unlocked. Comment and status can still change. */
  const isLocked = (a) => !!(a && a.locked);
  function lockedNote(n) {
    toast(n > 1 ? `${n} of them are locked — unlock them first (🔓 Unlock in Properties)` : 'It\'s locked — unlock it first (🔓 Unlock in Properties)', 3000);
  }
  /** Lock or unlock these markups (one undo step). */
  function setLocked(list, on) {
    list = list.filter((a) => !!a.locked !== on);
    if (!list.length) return;
    pushUndo();
    for (const a of list) {
      if (on) a.locked = true;
      else delete a.locked;
    }
    if (on && state.activeVertex && list.some((a) => a.id === state.activeVertex.id)) state.activeVertex = null;
    changed([...new Set(list.map((a) => a.page))]);
    toast(`${on ? '🔒 Locked' : '🔓 Unlocked'}${list.length > 1 ? ` ${list.length} markups` : ''}`, 1800);
  }
  /** A small padlock, the same size on screen at any zoom: on a locked markup's selection. */
  const lockBadge = (x, y, k) => `<g class="lock-badge" transform="translate(${x} ${y}) scale(${k})"><circle r="9" fill="#fff" stroke="#57606a" stroke-width="1.2"/>` +
    '<path d="M-3.4 -1.2v-2a3.4 3.4 0 0 1 6.8 0v2" fill="none" stroke="#57606a" stroke-width="1.6"/><rect x="-4.8" y="-1.4" width="9.6" height="6.8" rx="1.3" fill="#57606a"/></g>';

  /* ---------------- layers (the PDF's optional content, like Bluebeam's Layers panel) ---------------- */
  const layerOf = (n) => (n && state.layers.find((l) => l.name === n)) || null;
  const layerHidden = (n) => {
    const l = layerOf(n);
    return !!(l && !l.visible);
  };
  /** pdf.js render options: with the layers as shown here. */
  const renderParams = (ctx, vp) => (state.ocConfig ? { canvasContext: ctx, viewport: vp, optionalContentConfigPromise: Promise.resolve(state.ocConfig) } : { canvasContext: ctx, viewport: vp });
  /** The PDF's layers, by name, shown or hidden as the file has them. */
  function layersFromPdf(cfg) {
    const out = [], seen = new Set();
    const groups = cfg && cfg.getGroups();
    for (const g of Object.values(groups || {})) {
      if (!g || !g.name || seen.has(g.name)) continue;
      seen.add(g.name);
      out.push({ name: g.name, visible: !!g.visible, inPdf: true });
    }
    return out;
  }
  /** The file's layers, with what this device remembers (shown or hidden, renamed, made here). */
  function mergeLayers(fromPdf, saved) {
    const out = fromPdf.map((l) => ({ ...l }));
    for (const s of saved || []) {
      if (!s || !s.name) continue;
      const l = out.find((x) => x.name === s.name) || (s.was && out.find((x) => x.name === s.was));
      if (l) Object.assign(l, { name: s.name, visible: s.visible !== false, ...(s.was ? { was: s.was } : {}) });
      else if (s.own || s.was) out.push({ name: s.name, visible: s.visible !== false, own: !!s.own, ...(s.was ? { was: s.was } : {}) });
    }
    return out;
  }
  /** Tell pdf.js which of the drawing's layers show. True if that changed anything. */
  function applyLayerVis() {
    const cfg = state.ocConfig, groups = cfg && cfg.getGroups();
    if (!groups) return false;
    let changedAny = false;
    for (const [id, g] of Object.entries(groups)) {
      const l = state.layers.find((x) => x.name === g.name || x.was === g.name);
      if (l && !!g.visible !== !!l.visible) {
        cfg.setVisibility(id, !!l.visible);
        changedAny = true;
      }
    }
    return changedAny;
  }
  /** Draw the pages and thumbnails again (a drawing layer was shown or hidden). */
  function redrawPages() {
    for (const pg of state.pages) {
      if (!pg.el) continue;
      if (pg.task) pg.task.cancel();
      pg.task = null;
      pg.renderingScale = null;
      pg.renderedScale = null;
    }
    for (const i of visible) renderPage(i);
    buildThumbs();
  }
  /** Show or hide layers (by name): their markups, and what the drawing has on them. */
  function setLayerVisible(names, on) {
    for (const n of names) {
      const l = layerOf(n);
      if (l) l.visible = on;
      if (!on && state.activeLayer === n) state.activeLayer = ''; // new markups don't go where they can't be seen
    }
    if (applyLayerVis()) redrawPages();
    const sa = selected();
    if (sa && sa.layer && layerHidden(sa.layer)) select(null); // hidden with its layer
    renderAllAnnots();
    renderSel();
    refreshList();
    renderLayers();
    persist();
    schedulePrebuild();
  }
  const markupsOn = (n) => state.annots.filter((a) => a.layer === n);
  /** The Layers panel: every layer with its eye, its markups, and where new markups go. */
  function renderLayers() {
    const box = $('#ly-list');
    if (!box) return;
    if (!state.doc) {
      box.innerHTML = '<p class="muted small">Open a PDF first.</p>';
      return;
    }
    const { mine, drawing } = layerGroups();
    $('.ly-head .ly-alls').hidden = !mine.length;
    const row = ({ l, k, n }) => {
      return `<div class="ly-row${l.visible ? '' : ' off'}" data-ly-k="${k}">` +
        `<button type="button" class="ly-eye" data-ly="eye" aria-pressed="${l.visible ? 'true' : 'false'}" title="${l.visible ? 'Hide' : 'Show'} this layer" aria-label="${l.visible ? 'Hide' : 'Show'} ${esc(l.name)}"><i data-icon="${l.visible ? 'eye' : 'eyeoff'}"></i></button>` +
        `<span class="ly-main" data-ly="menu" title="${esc(l.name)} — rename, select its markups, delete"><span class="ly-name">${esc(l.name)}</span>` +
        `<span class="ly-n">${n ? `${n} markup${n > 1 ? 's' : ''}` : 'no markups'}${l.inPdf && !l.own ? '<span class="ly-tag" title="A layer of the PDF itself">PDF</span>' : ''}</span></span>` +
        `<button type="button" class="ly-act${state.activeLayer === l.name ? ' on' : ''}" data-ly="active" aria-pressed="${state.activeLayer === l.name ? 'true' : 'false'}" title="${state.activeLayer === l.name ? 'New markups go on this layer — tap to stop' : 'Put new markups on this layer'}">✎</button>` +
        `<button type="button" class="mini ly-more" data-ly="menu" title="Rename, select its markups, delete" aria-label="More for ${esc(l.name)}">⋯</button></div>`;
    };
    let h = mine.length ? mine.map(row).join('') : `<p class="muted small ly-empty">No layers of your own yet. ＋ New layer makes one: put markups on it (Properties › Layer) and show or hide them together.</p>`;
    if (drawing.length) {
      // the drawing's own layers (its CAD layers, in the file): out of the way unless asked for
      const off = drawing.filter((r) => !r.l.visible).length;
      h += `<div class="ly-dgroup"><button type="button" class="ly-dhead" data-ly-dopen aria-expanded="${lyDrawingOpen}"><span class="bm-tw">${lyDrawingOpen ? '▾' : '▸'}</span><span class="ly-dtitle">Layers in the drawing</span><span class="ly-dn">${drawing.length}${off ? ` · ${off} hidden` : ''}</span></button>`;
      if (lyDrawingOpen) {
        h += `<p class="muted small ly-dnote">The drawing's own layers, from the file (the CAD layers it was drawn on). Hide one to hide its linework. <span class="ly-alls"><button class="linkish small" data-ly-dall="on">Show all</button> · <button class="linkish small" data-ly-dall="off">Hide all</button></span></p>` + drawing.map(row).join('');
      }
      h += '</div>';
    }
    box.innerHTML = h;
    PE.icons.hydrate(box);
    $('#ly-active').textContent = state.activeLayer ? `New markups go on ${state.activeLayer}` : 'New markups go on no layer';
  }
  /** The layers: yours (made here, with markups on them, or the one new markups go on) and the drawing's own (the file's
   *  CAD layers, with nothing of yours on them) — each with its place in state.layers and how many markups are on it. */
  let lyDrawingOpen = store.get('pe:lyDrawingOpen', false);
  function layerGroups() {
    const mine = [], drawing = [];
    state.layers.forEach((l, k) => {
      const n = markupsOn(l.name).length;
      (l.inPdf && !l.own && !n && l.name !== state.activeLayer ? drawing : mine).push({ l, k, n });
    });
    return { mine, drawing };
  }
  /** A new layer (asked for a name); returns its name. */
  async function newLayer(on) {
    if (!state.doc) return toast('Open a PDF first');
    const r = await dialog({ title: 'New layer', fields: [{ name: 'n', label: 'Name (e.g. Electrical, Field notes)', value: '' }, ...(on ? [] : [{ name: 'act', label: 'Put new markups on it', type: 'checkbox', value: true }])], ok: 'Create' });
    const name = r && r.n.trim();
    if (!name) return null;
    if (layerOf(name)) {
      toast(`There's already a layer called ${name}`);
      return name;
    }
    state.layers.push({ name, visible: true, own: true });
    state.layersDropped = state.layersDropped.filter((x) => x !== name);
    if (r.act) state.activeLayer = name;
    state.dirty = true;
    updateTitle();
    persist();
    renderLayers();
    return name;
  }
  /** Put these markups on layer n ('' = no layer), one undo step; locked ones stay. */
  function setMarkupLayer(list, n) {
    const free = list.filter((a) => !a.locked && (a.layer || '') !== n);
    if (!free.length) return list.some((a) => a.locked) ? lockedNote(list.length) : undefined;
    pushUndo();
    for (const a of free) {
      if (n) a.layer = n;
      else delete a.layer;
    }
    changed([...new Set(free.map((a) => a.page))]);
    renderLayers();
    if (n && layerHidden(n)) toast(`${n} is hidden: ${free.length > 1 ? 'they' : 'it'} show${free.length > 1 ? '' : 's'} while selected`, 3000);
  }
  /** A layer's ⋯: rename it, select its markups, or delete it (its markups stay, on no layer). */
  async function layerMenu(l) {
    const n = markupsOn(l.name).length;
    const used = l.inPdf && !l.own ? await PE.pdfio.layerUse(state.origBytes || state.bytes).catch(() => new Set()) : new Set();
    const drawing = used.has(l.was || l.name);
    const r = await dialog({
      title: `Layer: ${l.name}`,
      html: drawing ? '<p class="muted small">The drawing itself has linework on this layer, so it stays (you can rename it, or show and hide it).</p>' : '',
      fields: [
        { name: 'n', label: 'Name', value: l.name },
        { name: 'act', label: 'And', type: 'select', value: '', options: [{ value: '', label: '—' }, ...(n ? [{ value: 'select', label: `Select its ${n} markup${n > 1 ? 's' : ''}` }] : []), ...(drawing ? [] : [{ value: 'delete', label: `Delete the layer${n ? ` (its ${n} markup${n > 1 ? 's stay' : ' stays'}, on no layer)` : ''}` }])] },
      ],
      ok: 'OK',
    });
    if (!r) return;
    if (r.act === 'delete') {
      if (n) {
        pushUndo();
        markupsOn(l.name).forEach((a) => delete a.layer);
      }
      state.layers = state.layers.filter((x) => x !== l);
      if (l.inPdf) state.layersDropped = [...state.layersDropped, l.was || l.name];
      if (state.activeLayer === l.name) state.activeLayer = '';
      if (n) changed();
      else {
        state.dirty = true;
        updateTitle();
        persist();
      }
      renderLayers();
      return toast(`Deleted layer ${l.name}`);
    }
    const name = r.n.trim();
    if (name && name !== l.name) {
      if (layerOf(name)) return toast(`There's already a layer called ${name}`);
      const old = l.name;
      if (l.inPdf && !l.was) l.was = old;
      l.name = name;
      for (const a of markupsOn(old)) a.layer = name;
      if (state.activeLayer === old) state.activeLayer = name;
      state.dirty = true;
      updateTitle();
      changed();
      renderLayers();
    }
    if (r.act === 'select') {
      const ids = markupsOn(l.name).filter(listed).map((a) => a.id);
      if (!ids.length) return;
      if (!l.visible) setLayerVisible([l.name], true);
      if (state.tool !== 'select' && state.tool !== 'selectbox') setTool('select');
      selectMany(ids);
      const pages = new Set(markupsOn(l.name).map((a) => a.page));
      if (!pages.has(state.current)) goToPage(Math.min(...pages));
    }
  }
  $('#ly-list').addEventListener('click', (e) => {
    if (e.target.closest('[data-ly-dopen]')) {
      lyDrawingOpen = !lyDrawingOpen;
      store.set('pe:lyDrawingOpen', lyDrawingOpen);
      return renderLayers();
    }
    const da = e.target.closest('[data-ly-dall]');
    if (da) return setLayerVisible(layerGroups().drawing.map((r) => r.l.name), da.dataset.lyDall === 'on');
    const b = e.target.closest('[data-ly]'), row = e.target.closest('[data-ly-k]');
    const l = row && state.layers[+row.dataset.lyK];
    if (!b || !l) return;
    if (b.dataset.ly === 'eye') return setLayerVisible([l.name], !l.visible);
    if (b.dataset.ly === 'active') {
      state.activeLayer = state.activeLayer === l.name ? '' : l.name;
      if (state.activeLayer && !l.visible) return setLayerVisible([l.name], true);
      persist();
      return renderLayers();
    }
    if (b.dataset.ly === 'menu') layerMenu(l);
  });
  $('[data-body="layers"]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ly-all]');
    if (b) setLayerVisible(layerGroups().mine.map((r) => r.l.name), b.dataset.lyAll === 'on');
    if (e.target.closest('[data-ly-new]')) newLayer();
  });
  /** Properties: the layers to choose from (and New layer…). */
  function layerOptions(sel, value, mixed) {
    // your layers (one of the drawing's own only when the markup is on it already)
    const mine = layerGroups().mine.map((r) => r.l), list = mine.concat(state.layers.filter((l) => l.name === value && !mine.includes(l)));
    sel.innerHTML = (mixed ? '<option value="__mixed" disabled>Different</option>' : '') + '<option value="">(none)</option>' +
      list.map((l) => `<option value="${esc(l.name)}">${esc(l.name)}${l.visible ? '' : ' (hidden)'}</option>`).join('') + '<option value="__new">＋ New layer…</option>';
    sel.value = mixed ? '__mixed' : value || '';
  }
  async function pickLayer(sel, list) {
    let v = sel.value;
    if (v === '__mixed') return;
    if (v === '__new') {
      v = await newLayer(true);
      if (!v) return refreshProps();
    }
    setMarkupLayer(list(), v);
  }
  $('#p-lg-title').addEventListener('input', (e) => applyLegend((lg) => (lg.title = e.target.value)));
  $('#p-lg-scope').addEventListener('change', (e) => applyLegend((lg) => (lg.scope = e.target.value)));
  $('#p-lg-count').addEventListener('change', (e) => applyLegend((lg) => (lg.count = e.target.checked)));
  $('#p-lg-qty').addEventListener('change', (e) => applyLegend((lg) => (lg.qty = e.target.checked)));
  $('#p-layer').addEventListener('change', (e) => pickLayer(e.target, () => (selected() ? [selected()] : [])));
  $('#pm-layer').addEventListener('change', (e) => pickLayer(e.target, multiSel));

  /** Ctrl+A: every markup on the page (that's shown). */
  function selectAllOnPage(i) {
    const ids = state.annots.filter((a) => a.page === i && multiOk(a)).map((a) => a.id);
    if (!ids.length) return toast('There are no markups on this page');
    if (state.tool !== 'select' && state.tool !== 'selectbox') setTool('select');
    selectMany(ids);
  }

  function handlePoints(a) {
    if (a.type === 'pen' || a.type === 'highlight' || a.type === 'legend') return [];
    if (a.type === 'image' || a.type === 'viewport' || a.type === 'link') return photoCorners(a);
    if (a.type === 'punch') return [];
    return a.points;
  }
  /** A photo's corners: top-left, top-right, bottom-right, bottom-left. */
  function photoCorners(a) {
    const r = G.rectFrom(a.points[0], a.points[1] || a.points[0]);
    return [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
  }

  function renderSel() {
    for (const pg of state.pages) if (pg.layers && pg.layers.sel.firstChild) pg.layers.sel.innerHTML = '';
    const k = 1 / state.scale;
    const out = new Map(); // page -> what's drawn on it
    const add = (i, s) => out.set(i, (out.get(i) || '') + s);
    const many = multiSel();
    if (many.length) {
      // several selected: a box round each, and a line round all of them
      const pad = 3 * k, all = new Map();
      for (const a of many) {
        const b = geo(a).bbox;
        add(a.page, `<rect x="${b.x - pad}" y="${b.y - pad}" width="${b.w + pad * 2}" height="${b.h + pad * 2}" fill="#1f6feb" fill-opacity="0.07" stroke="#1f6feb" stroke-width="${1.25 * k}" stroke-dasharray="${4 * k} ${3 * k}"/>`);
        if (a.locked) add(a.page, lockBadge(b.x + b.w + pad, b.y - pad, k));
        const u = all.get(a.page);
        all.set(a.page, u ? { x0: Math.min(u.x0, b.x), y0: Math.min(u.y0, b.y), x1: Math.max(u.x1, b.x + b.w), y1: Math.max(u.y1, b.y + b.h), n: u.n + 1 } : { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h, n: 1 });
      }
      const g = 8 * k;
      for (const [i, u] of all) if (u.n > 1) add(i, `<rect x="${u.x0 - g}" y="${u.y0 - g}" width="${u.x1 - u.x0 + g * 2}" height="${u.y1 - u.y0 + g * 2}" fill="none" stroke="#1f6feb" stroke-opacity="0.55" stroke-width="${k}"/>`);
    } else {
      const a = selected();
      if (a && state.pages[a.page]) add(a.page, selSVG(a, k));
    }
    // the box being drawn round markups to select them
    const mq = state.drag && state.drag.kind === 'marquee' && state.drag.end ? state.drag : null;
    if (mq) {
      const r = G.rectFrom(mq.start, mq.end);
      add(mq.page, `<rect class="marquee" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#1f6feb" fill-opacity="0.1" stroke="#1f6feb" stroke-width="${1.25 * k}" stroke-dasharray="${5 * k} ${3 * k}"/>`);
    }
    // the box round a schedule being read
    const sb = state.drag && state.drag.kind === 'schedbox' && state.drag.end ? state.drag : null;
    if (sb) {
      const r = G.rectFrom(sb.start, sb.end);
      add(sb.page, `<rect class="schedbox" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#00897b" fill-opacity="0.08" stroke="#00897b" stroke-width="${1.5 * k}" stroke-dasharray="${6 * k} ${3 * k}"/>`);
    }
    for (const [i, s] of out) {
      const pg = state.pages[i];
      if (pg && pg.layers) pg.layers.sel.innerHTML = s;
    }
  }
  /** The selected markup's box and its handles. */
  function selSVG(a, k) {
    const b = geo(a).bbox;
    const pad = 3 * k;
    let s = `<rect x="${b.x - pad}" y="${b.y - pad}" width="${b.w + pad * 2}" height="${b.h + pad * 2}" fill="none" stroke="${a.locked ? '#57606a' : '#1f6feb'}" stroke-width="${k}" stroke-dasharray="${4 * k} ${3 * k}"/>`;
    if (a.locked) return s + lockBadge(b.x + b.w + pad, b.y - pad, k); // no handles: it can't be reshaped
    if (a.type === 'image' || a.type === 'viewport' || a.type === 'link') {
      // big square corner handles: drag any corner to resize the photo (or the viewport, or the link)
      const h = 7 * k;
      for (const p of handlePoints(a)) s += `<rect x="${p[0] - h}" y="${p[1] - h}" width="${h * 2}" height="${h * 2}" rx="${2 * k}" fill="#fff" stroke="#1f6feb" stroke-width="${2 * k}"/>`;
    } else {
      const av = state.activeVertex && state.activeVertex.id === a.id ? state.activeVertex.k : -1;
      handlePoints(a).forEach((p, n) => {
        s += `<circle cx="${p[0]}" cy="${p[1]}" r="${(n === av ? 6 : 4.5) * k}" fill="${n === av ? '#1f6feb' : '#fff'}" stroke="#1f6feb" stroke-width="${1.5 * k}"/>`;
      });
      // + on each edge: tap or drag it to add a corner
      for (const m of edgeMidpoints(a)) {
        const [x, y] = m.p, r = 6 * k;
        s += `<g class="mid-h"><circle cx="${x}" cy="${y}" r="${r}" fill="#fff" fill-opacity="0.9" stroke="#1f6feb" stroke-width="${k}" stroke-dasharray="${2 * k} ${1.5 * k}"/>` +
          `<path d="M${x - r * 0.5} ${y}H${x + r * 0.5}M${x} ${y - r * 0.5}V${y + r * 0.5}" stroke="#1f6feb" stroke-width="${1.4 * k}"/></g>`;
      }
    }
    return s;
  }

  function renderDraft() {
    updateDraftBar();
    for (const pg of state.pages) {
      if (!pg.layers) continue;
      if (pg.layers.draft.firstChild) pg.layers.draft.innerHTML = '';
      if (pg.layers.hlDraft.firstChild) pg.layers.hlDraft.innerHTML = '';
    }
    if (HW.open) showPadTarget();
    const d = state.draft;
    if (!d) return;
    const pg = state.pages[d.page];
    if (!pg) return;
    const ops = G.shapeOps(expandDraft(d), { scale: scaleFor(d.page, d), preview: true });
    const svg = opsToSVG(ops);
    if (d.type === 'highlight') pg.layers.hlDraft.innerHTML = svg;
    else pg.layers.draft.innerHTML = svg;
    if (MULTI_TOOLS.has(d.type) || d.clickMode) {
      const k = 1 / state.scale;
      let s = '';
      const pts = d.type === 'count' ? [] : d.points.slice(0, -1);
      pts.forEach((p, n) => {
        // the first point of a closed shape is bigger: tap it to close
        const big = n === 0 && CLOSED_TOOLS.has(d.type) && pts.length >= 3;
        s += `<circle cx="${p[0]}" cy="${p[1]}" r="${(big ? 7 : 3.5) * k}" fill="${big ? esc(d.style.stroke) : '#fff'}" fill-opacity="${big ? 0.35 : 1}" stroke="${esc(d.style.stroke)}" stroke-width="${(big ? 2 : 1) * k}"/>`;
      });
      // live measurement readout for in-progress measurement
      const m = G.measure(expandDraft(d), scaleFor(d.page, d));
      if (m && d.type !== 'count' && d.points.length > 1) setHint(`${TOOL_LABELS[d.type]}: ${m.text}`);
      pg.layers.draft.insertAdjacentHTML('beforeend', s);
    }
  }

  /* ---------------- history & persistence ---------------- */
  function snapshot() {
    return JSON.stringify({ annots: state.annots, scales: state.scales, itemTypes: state.itemTypes || {}, phases: state.phases || null, labels: state.pageLabels || null, labelsEdited: !!state.labelsEdited, bookmarks: state.bookmarks || null, bookmarksEdited: !!state.bookmarksEdited, sheetIndex: state.sheetIndex || null, sheetRuns: state.sheetRuns || [], schedules: state.schedules || [] });
  }
  function pushUndo() {
    state.undo.push(snapshot());
    if (state.undo.length > 300) state.undo.shift();
    state.redo = [];
    updateUndoButtons();
  }
  function restore(snap, quiet) {
    const o = JSON.parse(snap);
    state.annots = o.annots;
    state.scales = o.scales;
    state.itemTypes = o.itemTypes || {};
    if ('phases' in o) {
      state.phases = o.phases || { list: [], of: {} };
      refreshPhaseNames();
    }
    if ('labels' in o) {
      const was = JSON.stringify(state.pageLabels || null);
      state.pageLabels = o.labels;
      state.labelsEdited = !!o.labelsEdited;
      if (JSON.stringify(state.pageLabels || null) !== was) refreshPageLabels();
      else sheetsChanged(); // the record's disciplines and floors may be back as they were
    }
    if ('bookmarks' in o) {
      state.bookmarks = o.bookmarks;
      state.bookmarksEdited = !!o.bookmarksEdited;
      renderBookmarks();
    }
    if ('sheetIndex' in o) {
      state.sheetIndex = o.sheetIndex || null; // the record of what Auto Sheets indexed goes back with it
      state.sheetRuns = o.sheetRuns || [];
    }
    if ('schedules' in o && JSON.stringify(o.schedules || []) !== JSON.stringify(state.schedules || [])) {
      state.schedules = o.schedules || [];
      state.schedulesWhen = new Date().toISOString();
      schedVer++;
      schedulesShown();
      reviewed();
    }
    if (!selected()) state.sel = null;
    if (state.multi) {
      const have = new Set(state.annots.map((a) => a.id));
      state.multi = state.multi.filter((id) => have.has(id));
      if (state.multi.length < 2) state.multi = null;
    }
    if (!quiet) changed();
  }
  let docBusy = false; // a flatten (or its undo) is rebuilding the drawing
  function undo() {
    if (state.draft) return cancelDraft();
    if (!state.undo.length || docBusy) return;
    if (typeof state.undo[state.undo.length - 1] !== 'string') return swapDoc(state.undo, state.redo);
    state.redo.push(snapshot());
    restore(state.undo.pop());
  }
  function redo() {
    if (!state.redo.length || docBusy) return;
    if (typeof state.redo[state.redo.length - 1] !== 'string') return swapDoc(state.redo, state.undo);
    state.undo.push(snapshot());
    restore(state.redo.pop());
  }
  /** An undo step for a change to the PDF itself (Flatten): the file as it was, and its markups. */
  const docState = () => ({ doc: { bytes: state.bytes, orig: state.origBytes || null }, snap: snapshot() });
  function pushDocUndo() {
    state.undo.push(docState());
    // each keeps a copy of the PDF: only the last few (what came before the oldest goes with it)
    const docs = state.undo.filter((u) => typeof u !== 'string');
    if (docs.length > 5) state.undo.splice(0, state.undo.indexOf(docs[0]) + 1);
    if (state.undo.length > 300) state.undo.shift();
    state.redo = [];
    updateUndoButtons();
  }
  /** Undo (or redo) a flatten: back to that file, with its markups, where you were looking. */
  async function swapDoc(from, to) {
    docBusy = true;
    state.editVersion = (state.editVersion || 0) + 1; // a PDF built before this is out of date
    const u = from.pop();
    to.push(docState());
    const sl = viewer.scrollLeft, st = viewer.scrollTop;
    try {
      // the file and its markups change together (a save meanwhile waits for the drawing)
      restore(u.snap, true);
      state.sel = null;
      state.multi = null;
      state.dirty = true;
      state.bytes = u.doc.bytes;
      state.origBytes = u.doc.orig;
      await openBytes(u.doc.bytes, state.fileName, { keepAnnots: true, keepPage: state.current });
      viewer.scrollLeft = sl;
      viewer.scrollTop = st;
      state.docKey = hashBytes(u.doc.orig || u.doc.bytes);
      persist();
      rememberProject(state.origBytes || state.bytes, state.fileHandle);
    } catch (e) {
      console.error(e);
      toast('Undo failed: ' + (e.message || e));
    } finally {
      docBusy = false;
      state.editVersion = (state.editVersion || 0) + 1;
      updateUndoButtons();
      schedulePrebuild();
    }
  }
  function updateUndoButtons() {
    $$('[data-action=undo]').forEach((b) => (b.disabled = !state.undo.length));
    $$('[data-action=redo]').forEach((b) => (b.disabled = !state.redo.length));
    $$('[data-action=paste]').forEach((b) => (b.disabled = !state.clipboard || !state.doc));
  }
  /** Copy the selected markups (a stamp…), to paste on this sheet or any other. */
  function copySelection() {
    const list = selection();
    if (!list.length) return toast('Select a markup first (a stamp, a cloud…), then Copy');
    state.clipboard = clone(list);
    updateUndoButtons();
    const one = list.length === 1 && list[0];
    toast(`${one ? one.subject || G.TYPE_NAMES[one.type] : `${list.length} markups`} copied — Paste puts ${one ? 'it' : 'them'} on this sheet or any other`, 3500);
  }
  function pasteClipboard() {
    if (!state.clipboard) return toast('Copy a markup first: select it, then Copy');
    if (!state.doc) return toast('Open a PDF first');
    pasteMarkups(Array.isArray(state.clipboard) ? state.clipboard : [state.clipboard]);
    const n = Array.isArray(state.clipboard) ? state.clipboard.length : 1;
    toast(n > 1 ? `Pasted ${n} markups — drag them where they go` : 'Pasted — drag it where it goes', 2500);
  }

  /** Light up on/off buttons (every copy in the ribbon). */
  function updateToggleButtons() {
    const root = document.documentElement;
    const on = {
      'toggle-left': !$('#app').classList.contains('hide-left'),
      'toggle-right': !$('#app').classList.contains('hide-right'),
      'toggle-markups': !$('#markups').classList.contains('collapsed'),
      'snap-markup': !!(state.snap && state.snap.markup),
      'snap-drawing': !!(state.snap && state.snap.drawing),
      'repeat-tool': state.repeatTool !== false,
      'show-spaces': state.showSpaces !== false,
      'show-materials': !!state.showMaterials,
      'show-links': state.showLinks !== false,
      'show-tags': !!state.showTags,
      'floor-tabs': state.floorTabs !== false,
      'show-here': state.pickRoom === 'show' || Object.values(state.showIn || {}).some(Boolean),
      labels: !!(PE.ribbon && PE.ribbon.labels),
      theme: root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches),
    };
    for (const [k, v] of Object.entries(on)) {
      $$(`[data-action="${k}"]`).forEach((b) => {
        if (b.closest('.menu')) return;
        b.classList.toggle('active', v);
        b.setAttribute('aria-pressed', v ? 'true' : 'false');
      });
    }
  }

  let saveTimer = null;
  let persisting = Promise.resolve(), persistFailed = false, docLoading = false;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 400);
  }
  /** This drawing's work kept on this device (offline or not): a moment after each change, and at once when the app is
   *  left. Never lost quietly: when the device can't keep it, it says so and tries again with the next change. */
  function persistNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!state.docKey || docLoading) return persisting;
    if (state.projectId) projectsDB.patch(state.projectId, state.cloud && state.dirty ? { markups: nMarkups(), unsynced: true } : { markups: nMarkups() });
    const docFiles = { added: state.docFilesAdded || [], removed: state.docFilesRemoved || [], edits: state.docFilesEdits || {} };
    const key = state.docKey, data = { annots: state.annots, scales: state.scales, imported: state.importedIds || [], importVersion: IMPORT_VERSION, docFiles, spaceTiers: state.spaceTiers || null, spaceLocFrom: state.spaceLocFrom != null ? state.spaceLocFrom : null, itemTypes: state.itemTypes || {}, phases: normPhases(state.phases), matVis: state.matVis || {}, showIn: state.showIn || {}, layers: state.layers, layersDropped: state.layersDropped, activeLayer: state.activeLayer, labels: state.labelsEdited ? state.pageLabels || false : null, bookmarks: state.bookmarksEdited ? state.bookmarks || [] : null, sheetIndex: state.sheetIndex || null, sheetRuns: state.sheetRuns || [], schedules: state.schedules || [], schedulesWhen: state.schedulesWhen || null, name: state.fileName, t: Date.now() };
    persisting = persisting.then(() => docStore.set(key, data)).then((where) => {
      if (where) {
        if (persistFailed) toast('Your changes are kept on this device again', 4000);
        persistFailed = false;
        return;
      }
      persistFailed = true;
      toast("Couldn't keep your latest changes on this device — its storage is full. Save the PDF now (or Save a copy); PDFSmith tries again with each change.", 10000);
    }).catch(() => {});
    return persisting;
  }

  /** Call after any markup/scale mutation. */
  function changed(pages) {
    // legends keep up: the pages of any whose list changed are drawn again too
    const lp = refreshLegends();
    if (pages && lp.size) pages = [...new Set([...pages, ...lp])];
    state.dirty = true;
    state.editVersion = (state.editVersion || 0) + 1;
    schedulePrebuild();
    updateTitle();
    if (pages) pages.forEach(renderAnnots);
    else renderAllAnnots();
    renderSel();
    refreshList();
    refreshProps();
    refreshScaleUI();
    updateUndoButtons();
    persist();
  }

  function refreshAll() {
    renderAllAnnots();
    renderSel();
    refreshList();
    refreshProps();
    refreshScaleUI();
    updateUndoButtons();
    setTool(state.tool);
  }

  /* ---------------- tools ---------------- */
  function setHint(t) {
    $('#st-hint').textContent = t || '';
  }

  function toolHint(t) {
    if (t === 'dimension') return HINTS.dimension;
    if (t === 'count') return HINTS.count;
    if (MULTI_TOOLS.has(t)) return HINTS.multi;
    if (t === 'pen' || t === 'highlight') return HINTS.pen;
    if (t === 'viewport') return HINTS.viewport;
    if (t === 'link') return HINTS.link;
    if (DRAG_TOOLS.has(t)) return t === 'calibrate' ? HINTS.calibrate : HINTS.drag;
    return HINTS[t] || '';
  }

  function setTool(t) {
    const wasTool = state.tool, wasItem = state.preset && state.preset.item;
    if (state.draft && state.draft.type !== t) finishDraft();
    if (t !== 'dimension') closeInlineEditor(true);
    renderSnap(null);
    state.tool = t;
    state.preset = null;
    const wasPicking = state.pickRoom;
    state.pickRoom = false;
    viewer.classList.remove('picking-room');
    if (wasPicking === 'show') updateHereBar();
    if (document.querySelector('#chest .chest-item.active')) highlightChest();
    $$('.tool').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
    viewer.classList.toggle('tool-pan', t === 'pan');
    viewer.classList.toggle('tool-select', t === 'select');
    viewer.classList.toggle('tool-draw', t !== 'pan' && t !== 'select' && t !== 'eraser');
    viewer.classList.toggle('tool-eraser', t === 'eraser');
    if (t !== 'cutout') state.cutoutTarget = null;
    // Select and Select Multiple keep what's selected (one markup, or the group)
    if (t !== 'select' && t !== 'selectbox' && t !== 'cutout' && (state.sel || state.multi)) {
      const was = state.multi;
      state.sel = null;
      state.multi = null;
      if (was) revealChanged(was);
      renderSel();
      refreshList();
    }
    setHint(toolHint(t));
    refreshProps();
    if (t !== 'calibrate') {
      state.afterCalibrate = null;
      state.calibrateIn = null;
    }
    if (t !== 'viewport') state.afterViewport = null;
    if (t !== 'region') state.afterRegion = null;
    if (SCALE_TOOLS.has(t) && t !== wasTool && state.pages.length) Promise.resolve().then(() => state.tool === t && needsScaleAt(state.current, null) && askMeasureScale(state.current, t));
    Promise.resolve().then(updateItemBar); // leaving an item's mark-up ends its bar
    const spaceTool = (x) => x === 'space' || x === 'spacerect';
    // the Link tool shows the links even while they're hidden
    if (wasItem || spaceTool(wasTool) !== spaceTool(t) || (state.showLinks === false && (wasTool === 'link') !== (t === 'link'))) renderAllAnnots();
  }

  function keepAspect(o, p, ar) {
    const dx = p[0] - o[0], dy = p[1] - o[1];
    let w = Math.abs(dx), h = Math.abs(dy);
    if (w / Math.max(h, 1e-6) > ar) h = w / ar;
    else w = h * ar;
    return [o[0] + Math.sign(dx || 1) * w, o[1] + Math.sign(dy || 1) * h];
  }

  function constrain(from, to, box) {
    const dx = to[0] - from[0], dy = to[1] - from[1];
    if (box) {
      const m = Math.max(Math.abs(dx), Math.abs(dy));
      return [from[0] + Math.sign(dx || 1) * m, from[1] + Math.sign(dy || 1) * m];
    }
    const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    const L = Math.hypot(dx, dy);
    return [from[0] + L * Math.cos(ang), from[1] + L * Math.sin(ang)];
  }

  function pagePoint(e, i) {
    const r = state.pages[i].svg.getBoundingClientRect();
    return [(e.clientX - r.left) / state.scale, (e.clientY - r.top) / state.scale];
  }

  /** Drafts of helper tools rendered/committed as a real markup type. */
  function expandDraft(d) {
    if (d.type === 'arearect') {
      const r = G.rectFrom(d.points[0], d.points[1] || d.points[0]);
      return { ...d, type: 'area', points: [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]] };
    }
    if (d.type === 'cutout') return { ...d, type: 'polygon' };
    if (d.type === 'region') return { ...d, type: 'rect' };
    if (d.type === 'spacerect') {
      const r = G.rectFrom(d.points[0], d.points[1] || d.points[0]);
      return { ...d, type: 'space', points: [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]] };
    }
    return d;
  }

  /* ---------------- numbering: markups numbered as they're made (1, 2, 3…, RFI-001…) ---------------- */
  // Per tool (Properties › Number them): its format (# is the number, ### keeps 3 digits), where it starts and its
  // tag. The next number is worked out from the set, so an undo or a delete never leaves a gap or a twin.
  const SEQ_NO = new Set([...G.NO_SEQ, 'eraser', 'select', 'selectbox', 'pan', 'write', 'calibrate']);
  const seqOk = (t) => !!t && !SEQ_NO.has(t);
  const SEQ_TAGS = [['circle', '○ Circle'], ['delta', '△ Delta'], ['hexagon', '⬡ Hexagon'], ['box', '▭ Box']];
  state.seqs = store.get('pe:seqs', {}) || {};
  const seqFor = (tool) => ({ on: false, fmt: '#', start: 1, tag: 'circle', ...(state.seqs[tool] || {}) });
  /** The number in its format: "#" → 7, "RFI-###" → RFI-007 (no # in it: the number after it). */
  function fmtSeq(fmt, n) {
    const f = String(fmt || '#');
    return /#/.test(f) ? f.replace(/#+/, (h) => String(n).padStart(h.length, '0')) : f + n;
  }
  /** The number a text has in a format (RFI-007 in RFI-### → 7), else NaN. */
  function seqNumIn(text, fmt) {
    const f = String(fmt || '#'), esc2 = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = /#+/.exec(f);
    const re = m ? new RegExp('^' + esc2(f.slice(0, m.index)) + '(\\d+)' + esc2(f.slice(m.index + m[0].length)) + '$') : new RegExp('^' + esc2(f) + '(\\d+)$');
    const r = re.exec(String(text || '').trim());
    return r ? +r[1] : NaN;
  }
  /** The next number of a format: one after the highest of it in the set (or where it starts). */
  function nextSeq(fmt, start) {
    let max = -Infinity;
    for (const a of state.annots) if (a.seq && a.seq.fmt === fmt && isFinite(a.seq.n)) max = Math.max(max, a.seq.n);
    return Math.max(isFinite(+start) ? +start : 1, max + 1);
  }
  function makeSeq(sq) {
    const fmt = String(sq.fmt || '#'), n = nextSeq(fmt, sq.start);
    return { fmt, n, text: fmtSeq(fmt, n), tag: sq.tag || 'circle' };
  }
  const saveSeqs = () => store.set('pe:seqs', state.seqs);
  /** Properties: numbering for the tool (Number them, its format, start, tag) or the selected markup's number. */
  function renderSeqProps() {
    const box = $('#p-seq');
    if (!box) return;
    const tgt = propTarget(), a = tgt && tgt.a, many = tgt && tgt.many;
    const toolMode = !!tgt && !a && !many && !tgt.item && seqOk(state.tool) && seqOk(tgt.type);
    const one = !!a && !many && seqOk(a.type);
    box.hidden = !(toolMode || one);
    if (box.hidden) return;
    $('#pq-tool').hidden = !toolMode;
    $('#pq-one').hidden = !one;
    if (toolMode) {
      const sq = seqFor(state.tool);
      $('#pq-on').checked = !!sq.on;
      $('#pq-opts').hidden = !sq.on;
      if (document.activeElement !== $('#pq-fmt')) $('#pq-fmt').value = sq.fmt;
      if (document.activeElement !== $('#pq-start')) $('#pq-start').value = sq.start;
      $$('#pq-tag [data-pq-tag]').forEach((b) => setPressed(b, sq.tag === b.dataset.pqTag));
      $('#pq-next').textContent = sq.on ? `— next ${fmtSeq(sq.fmt, nextSeq(sq.fmt, sq.start))}` : '';
    }
    if (one) {
      if (document.activeElement !== $('#pq-text')) $('#pq-text').value = a.seq ? a.seq.text : '';
      $('#pq-clear').hidden = !a.seq;
      $('#pq-give').hidden = !!a.seq;
      $('#pq-text').disabled = $('#pq-clear').disabled = $('#pq-give').disabled = !!a.locked;
    }
  }
  function setToolSeq(patch) {
    if (!seqOk(state.tool)) return;
    state.seqs[state.tool] = { ...seqFor(state.tool), ...patch };
    saveSeqs();
    renderSeqProps();
  }
  $('#pq-on').addEventListener('change', (e) => setToolSeq({ on: e.target.checked }));
  $('#pq-fmt').addEventListener('input', (e) => setToolSeq({ fmt: e.target.value.trim() || '#' }));
  $('#pq-start').addEventListener('input', (e) => setToolSeq({ start: e.target.value === '' ? 1 : Math.max(0, Math.round(+e.target.value || 0)) }));
  $('#pq-tag').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pq-tag]');
    if (b) setToolSeq({ tag: b.dataset.pqTag });
  });
  const seqEditable = () => {
    const a = selected();
    return a && !a.locked && seqOk(a.type) ? a : null;
  };
  // the selected markup's number: type over it, take it off, or give it the next one
  $('#pq-text').addEventListener('input', (e) => {
    const a = seqEditable();
    if (!a) return;
    if (propUndoArmed) {
      pushUndo();
      propUndoArmed = false;
    }
    const v = e.target.value.trim();
    if (!v) delete a.seq;
    else {
      const fmt = a.seq ? a.seq.fmt : seqFor(a.type).fmt;
      a.seq = { fmt, n: seqNumIn(v, fmt), text: v, tag: a.seq ? a.seq.tag : seqFor(a.type).tag };
    }
    changed([a.page]);
  });
  $('#pq-clear').addEventListener('click', () => {
    const a = seqEditable();
    if (!a || !a.seq) return;
    pushUndo();
    delete a.seq;
    changed([a.page]);
    refreshProps();
  });
  $('#pq-give').addEventListener('click', () => {
    const a = seqEditable();
    if (!a || a.seq) return;
    pushUndo();
    a.seq = makeSeq(seqFor(a.type));
    changed([a.page]);
    refreshProps();
  });
  /** Several selected: numbered in turn, across each sheet from the top (or as they were made). */
  async function numberThem() {
    const list = multiSel().filter((a) => seqOk(a.type) && !a.locked);
    if (!list.length) return toast('Select the markups to number first');
    const s0 = seqFor(list[0].type);
    const r = await dialog({
      title: `Number ${list.length} markup${list.length > 1 ? 's' : ''}`,
      fields: [
        { name: 'fmt', label: 'Format (# is the number: #, RFI-###, C-##)', value: s0.fmt },
        { name: 'start', label: 'Start at', type: 'number', value: nextSeq(s0.fmt, s0.start), attrs: { min: '0', step: '1' } },
        { name: 'order', label: 'In what order', type: 'select', value: 'read', options: [{ value: 'read', label: 'Across the sheet, from the top' }, { value: 'made', label: 'As they were made' }] },
        { name: 'tag', label: 'Tag', type: 'select', value: s0.tag, options: SEQ_TAGS.map(([v, l]) => ({ value: v, label: l })) },
      ],
      ok: 'Number them',
    });
    if (!r) return;
    const fmt = r.fmt.trim() || '#', start = r.start === '' ? 1 : Math.max(0, Math.round(+r.start || 0));
    let order;
    if (r.order === 'made') order = [...list].sort((x, y) => String(x.created || '').localeCompare(String(y.created || '')) || state.annots.indexOf(x) - state.annots.indexOf(y));
    else {
      // rows from the top of each sheet, then left to right in a row
      const boxes = new Map(list.map((a) => [a, geo(a).bbox]));
      const byY = [...list].sort((x, y) => x.page - y.page || boxes.get(x).y - boxes.get(y).y);
      order = [];
      let row = [], top = null, page = null;
      const flush = () => order.push(...row.sort((x, y) => boxes.get(x).x - boxes.get(y).x));
      for (const a of byY) {
        const b = boxes.get(a), tol = Math.max(12, Math.min(b.h, 80) * 0.6);
        if (page !== a.page || top == null || b.y - top > tol) {
          flush();
          row = [];
          top = b.y;
          page = a.page;
        }
        row.push(a);
      }
      flush();
    }
    pushUndo();
    order.forEach((a, k) => (a.seq = { fmt, n: start + k, text: fmtSeq(fmt, start + k), tag: r.tag }));
    changed([...new Set(order.map((a) => a.page))]);
    refreshProps();
    toast(`Numbered ${order.length}: ${order[0].seq.text} to ${order[order.length - 1].seq.text}`);
  }

  function newMarkup(d0) {
    const d = expandDraft(d0);
    const preset = state.preset && state.preset.tool === d0.type ? state.preset : null;
    const a = {
      id: uid(),
      type: d.type,
      page: d.page,
      points: (d.type === 'pen' || d.type === 'highlight' ? G.simplify(d.points, 0.2 / state.scale) : d.points).map((p) =>
        p.length > 2 ? [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100, p[2]] : [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]),
      style: clone(d.style),
      subject: (preset && preset.subject) || G.TYPE_NAMES[d.type] || d.type,
      label: (preset && preset.label) || '',
      author: state.author,
      created: new Date().toISOString(),
      comment: '',
      status: '',
    };
    if (d.text != null) a.text = d.text;
    if (d.subtext != null) a.subtext = d.subtext;
    if (d.stamp != null) a.stamp = d.stamp;
    // made with a schedule's tool (Type A): linked to its row
    if (preset && preset.sched) {
      a.fromSched = { id: preset.sched.id, key: preset.sched.key, tool: true }; // marked by hand: Make count markups leaves it
      const sl = leadOf(schedById(preset.sched.id));
      if (sl && sl.layer && layerOf(sl.layer)) a.layer = sl.layer; // on its schedule's layer
      state.matVis = { ...(state.matVis || {}), [markupTypeKey(a)]: true }; // a type of its own: shown
    }
    // numbered as it's made (Properties › Number them): the next number of its format in the set
    const sq = seqOk(state.tool) && seqOk(d.type) ? state.seqs[state.tool] : null;
    if (sq && sq.on) a.seq = makeSeq(sq);
    return a;
  }

  function commit(a) {
    if (!a.layer && state.activeLayer && layerOf(state.activeLayer) && listed(a)) a.layer = state.activeLayer;
    pushUndo();
    state.annots.push(a);
    changed([a.page]);
    noteSpace(a);
    noteItemQty(a);
  }
  /** The style a new markup starts with: the tool's, or the item's being marked up from the matrix. */
  function draftStyle(t) {
    const pr = state.preset;
    if (pr && pr.item && pr.tool === t && pr.style) return clone(pr.style);
    return clone(state.toolStyles[t] || DEFAULT_STYLES[t]);
  }
  let spaceNoteTimer = 0;
  /** "Cloud — in 4th floor › 401 › Bedroom 2" in the status bar for a moment. */
  function noteSpace(a) {
    if (!a || a.type === 'space' || a.type === 'viewport' || a.type === 'link') return;
    const sp = spaceOf(a);
    if (!sp) return;
    setHint(`${a.subject || G.TYPE_NAMES[a.type]} — in ${sp}`);
    clearTimeout(spaceNoteTimer);
    spaceNoteTimer = setTimeout(() => setHint(toolHint(state.tool)), 5000);
  }

  /** A markup just drawn with a tool: with Repeat Tool off, go back to Select (like Bluebeam). */
  function place(a) {
    commit(a);
    afterPlace(a);
    return a;
  }
  function afterPlace(a) {
    if (state.repeatTool !== false || !a) return;
    if (state.preset && state.preset.item) return; // marking up an item from the matrix: until ✓ Done
    if (state.inlineEditor && state.inlineEditor.a === a) {
      state.revertAfterEdit = a.id; // wait until the dimension value is typed
      return;
    }
    setTool('select');
    select(a.id);
  }

  function cancelDraft() {
    state.draft = null;
    renderDraft();
    setHint(toolHint(state.tool));
  }

  async function finishDraft() {
    const d = state.draft;
    if (!d) return;
    state.draft = null;
    renderDraft();
    setHint(toolHint(state.tool));
    if (MULTI_TOOLS.has(d.type)) {
      let pts = d.type === 'count' ? d.points : d.points.slice(0, -1);
      const tol = 0.75 / state.scale;
      pts = pts.filter((p, i) => i === 0 || G.dist(p, pts[i - 1]) > tol);
      if (!['count', 'polyline', 'polylength', 'angle'].includes(d.type) && pts.length > 2 && G.dist(pts[0], pts[pts.length - 1]) < 6 / state.scale) pts.pop();
      if (pts.length < MIN_POINTS[d.type]) return;
      d.points = pts;
      if (d.type === 'cutout') return addCutout(d);
      if (d.type === 'space') return createSpace(d);
      place(newMarkup(d));
    }
  }

  async function finishDrag(d, p) {
    const tiny = G.dist(d.points[0], p) < 3 / state.scale;
    if (d.type === 'pen' || d.type === 'highlight') {
      place(newMarkup(d));
      return;
    }
    if (d.type === 'text') {
      if (tiny) d.points = [d.points[0], [d.points[0][0] + 180, d.points[0][1] + 44]];
      const r = await dialog({ title: 'Text box', fields: [{ name: 't', label: 'Text', type: 'textarea', value: '' }] });
      if (!r || !r.t.trim()) return;
      d.text = r.t;
      fitTextBox(d);
      place(newMarkup(d));
      return;
    }
    if (d.type === 'callout') {
      const tip = d.points[0];
      let end = tiny ? [tip[0] + 40, tip[1] - 40] : p;
      const w = 150, h = 40;
      const x0 = end[0] >= tip[0] ? end[0] : end[0] - w;
      const y0 = end[1] - h / 2;
      d.points = [tip, [x0, y0], [x0 + w, y0 + h]];
      const r = await dialog({ title: 'Callout', fields: [{ name: 't', label: 'Text', type: 'textarea', value: '' }] });
      if (!r || !r.t.trim()) return;
      d.text = r.t;
      fitTextBox(d);
      place(newMarkup(d));
      return;
    }
    if (tiny && !d.clickMode) {
      // click-click mode: wait for the second click
      d.clickMode = true;
      state.draft = d;
      renderDraft();
      setHint('Click the end point · Esc to cancel');
      return;
    }
    if (G.dist(d.points[0], d.points[1]) < 1 / state.scale) return;
    if (d.type === 'calibrate') return calibrate(d);
    if (d.type === 'region') return regionDone(d);
    if (d.type === 'spacerect') return createSpace(expandDraft(d));
    if (d.type === 'viewport') return createViewport(d);
    if (d.type === 'link') return createLink(d);
    const a = newMarkup(d);
    commit(a);
    if (a.type === 'dimension') openInlineEditor(a, true);
    afterPlace(a);
  }

  /** Grow a text/callout box so its text fits. */
  function fitTextBox(d) {
    const s = d.style;
    const fs = +s.fontSize || 12;
    const i0 = d.type === 'callout' ? 1 : 0;
    const p0 = d.points[i0], p1 = d.points[i0 + 1];
    const r = G.rectFrom(p0, p1);
    const longest = Math.max(...String(d.text).split('\n').map((l) => G.textWidth(l, fs, s.bold, s.italic, s.font)));
    if (longest + 10 < r.w && d.type === 'callout') r.w = Math.max(40, longest + 10);
    const lines = G.wrapText(d.text, fs, Math.max(10, r.w - 8), s.bold, s.italic, s.font);
    const needH = 8 + lines.length * fs * 1.2;
    r.h = Math.max(r.h, needH);
    if (d.type === 'callout') r.h = needH;
    d.points[i0] = [r.x, r.y];
    d.points[i0 + 1] = [r.x + r.w, r.y + r.h];
  }

  /* ---------------- legends (Bluebeam's Legend): a table of the markups, kept up to date ---------------- */
  /** A legend's rows: the markups it covers (on its page, or every page; the ones shown), by subject, label and look —
   *  each with a sample of its look, how many, and the total measured. */
  function legendRows(a) {
    const lg = a.legend || {};
    const groups = new Map();
    for (const m of state.annots) {
      if (m === a || m.type === 'legend' || !listed(m) || (lg.scope !== 'all' && m.page !== a.page) || !markupShown(m, true)) continue;
      const name = [m.subject || G.TYPE_NAMES[m.type] || m.type, m.label].filter(Boolean).join(' – ');
      const st = m.style || {};
      const key = `${name}\u0000${m.type === 'count' ? 'count' : ''}\u0000${String(st.stroke || '').toLowerCase()}\u0000${st.fill || ''}`;
      let g = groups.get(key);
      if (!g) {
        g = { name, n: 0, q: null, sample: { type: m.type, style: { stroke: st.stroke, width: st.width, fill: st.fill || null, fillOpacity: st.fillOpacity, dash: !!st.dash, opacity: st.opacity } } };
        groups.set(key, g);
      }
      const q = qty(m, G.measure(m, scaleFor(m.page, m)));
      g.n += m.type === 'count' ? (q ? q.value : m.points.length) : 1;
      if (q && q.kind !== 'Count' && q.kind !== 'Angle' && isFinite(q.value)) {
        if (!g.q) g.q = { kind: q.kind, unit: q.unit, value: 0 };
        if (g.q.kind === q.kind && g.q.unit === q.unit) g.q.value += q.value;
      }
    }
    return [...groups.values()].sort((x, y) => x.name.localeCompare(y.name)).map((g) => ({ name: g.name, n: g.n, q: g.q ? fmtQty(g.q.kind, g.q.value, g.q.unit) : '', sample: g.sample }));
  }
  /** Bring every legend up to date; the pages whose legend changed. */
  function refreshLegends() {
    const pages = new Set();
    for (const a of state.annots) {
      if (a.type !== 'legend') continue;
      a.legend = a.legend || {};
      const rows = legendRows(a);
      if (JSON.stringify(rows) !== JSON.stringify(a.legend.rows || [])) {
        a.legend.rows = rows;
        pages.add(a.page);
      }
    }
    return pages;
  }
  /** Legend tool: one goes where you tap (its top-left corner), listing this sheet's markups. */
  function placeLegend(i, p) {
    const a = {
      id: uid(), type: 'legend', page: i, points: [[Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]], style: clone(state.toolStyles.legend || DEFAULT_STYLES.legend),
      subject: 'Legend', label: '', author: state.author, created: new Date().toISOString(), comment: '', status: '',
      legend: { title: 'Legend', scope: 'page', count: true, qty: true, rows: [] },
    };
    commit(a);
    setTool('select');
    select(a.id);
    toast('Legend: it lists this sheet\'s markups and keeps up — Properties sets its title, and this sheet or every sheet', 4000);
  }
  /** Change a legend's title, what it lists, or its columns (one undo step while you type). */
  function applyLegend(fn) {
    const a = selected();
    if (!a || a.type !== 'legend') return;
    if (a.locked) {
      refreshProps();
      return lockedNote();
    }
    if (propUndoArmed) {
      pushUndo();
      propUndoArmed = false;
    }
    a.legend = a.legend || {};
    fn(a.legend);
    changed([a.page]);
  }

  /* ---------------- stamps: the standard ones, yours, the Stamp Studio ---------------- */
  // A stamp's design: its lines (text, or a checkbox ticked when it's placed), sizes, color, fill, shape, border,
  // font and logo. {date} {time} {name} {sheet} {page} {file} fill in as it's placed; {ask:Label} is asked for then.
  const STAMP_SUB = { text: '{name} · {date} {time}', size: 'xs' };
  const SD = (id, name, color, title, extra) => ({ id: `std-${id}`, name, color, shape: 'rect', border: 'double', font: 'helv', fill: '', lines: [{ text: title, size: 'l', bold: true }, { ...STAMP_SUB }], ...(extra || {}) });
  const STD_STAMPS = [
    SD('approved', 'Approved', '#2e7d32', 'APPROVED'),
    SD('approved-noted', 'Approved as Noted', '#1565c0', 'APPROVED AS NOTED'),
    SD('revise', 'Revise and Resubmit', '#ef6c00', 'REVISE AND RESUBMIT'),
    SD('rejected', 'Rejected', '#c62828', 'REJECTED'),
    SD('not-approved', 'Not Approved', '#c62828', 'NOT APPROVED'),
    SD('reviewed', 'Reviewed', '#37474f', 'REVIEWED'),
    SD('submittal', 'Submittal Review', '#1a237e', 'SUBMITTAL REVIEW', { border: 'single', lines: [
      { text: 'SUBMITTAL REVIEW', size: 'l', bold: true },
      { kind: 'check', text: 'No Exceptions Taken', size: 's' },
      { kind: 'check', text: 'Make Corrections Noted', size: 's' },
      { kind: 'check', text: 'Revise and Resubmit', size: 's' },
      { kind: 'check', text: 'Rejected', size: 's' },
      { text: 'By {name}   Date {date}', size: 'xs' },
    ] }),
    SD('for-construction', 'For Construction', '#2e7d32', 'FOR CONSTRUCTION', { border: 'bold' }),
    SD('not-for-construction', 'Not for Construction', '#c62828', 'NOT FOR CONSTRUCTION', { border: 'bold' }),
    SD('info-only', 'For Information Only', '#1565c0', 'FOR INFORMATION ONLY', { shape: 'round', border: 'single' }),
    SD('field-verify', 'Field Verify', '#e65100', 'FIELD VERIFY', { shape: 'round' }),
    SD('as-built', 'As Built', '#0d47a1', 'AS BUILT'),
    SD('received', 'Received', '#6a1b9a', 'RECEIVED', { shape: 'round', border: 'single', lines: [{ text: 'RECEIVED', size: 'l', bold: true }, { text: '{date} {time}', size: 's' }, { text: 'By {name}', size: 'xs' }] }),
    SD('checked', 'Checked', '#2e7d32', 'CHECKED', { shape: 'round' }),
    SD('completed', 'Completed', '#2e7d32', 'COMPLETED', { shape: 'round' }),
    SD('preliminary', 'Preliminary', '#ef6c00', 'PRELIMINARY', { border: 'bold' }),
    SD('draft', 'Draft', '#546e7a', 'DRAFT', { border: 'bold' }),
    SD('void', 'Void', '#c62828', 'VOID', { border: 'bold' }),
    SD('superseded', 'Superseded', '#616161', 'SUPERSEDED', { border: 'bold' }),
    SD('confidential', 'Confidential', '#c62828', 'CONFIDENTIAL', { border: 'bold' }),
  ];
  const STAMP_COLORS = ['#2e7d32', '#1565c0', '#0d47a1', '#1a237e', '#6a1b9a', '#c62828', '#ef6c00', '#37474f', '#000000'];
  const STAMP_FIELDS = [['date', 'Date'], ['time', 'Time'], ['name', 'Name'], ['sheet', 'Sheet'], ['page', 'Page'], ['file', 'File']];
  const validStamp = (d) => d && typeof d === 'object' && Array.isArray(d.lines) && d.lines.length > 0;
  let myStamps = (store.get('pe:myStamps', []) || []).filter(validStamp);
  const saveMyStamps = () => store.set('pe:myStamps', myStamps);
  const allStamps = () => [...myStamps, ...STD_STAMPS];
  const stampById = (id) => allStamps().find((d) => d.id === id) || null;
  const isStdStamp = (d) => !!d && STD_STAMPS.some((x) => x.id === d.id);
  const newStampId = () => 'my-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  // the one the Stamp tool puts down (an older pick of just a text: its standard stamp)
  state.stampDesign = validStamp(store.get('pe:stampDesign', null)) ? store.get('pe:stampDesign', null) : null;
  state.stampId = store.get('pe:stampId', '') || (STD_STAMPS.find((d) => d.lines[0].text === String(state.stampText || '').toUpperCase()) || STD_STAMPS[0]).id;
  function currentStamp() {
    return stampById(state.stampId) || (state.stampDesign && state.stampDesign.id === state.stampId ? state.stampDesign : null) || STD_STAMPS[0];
  }
  /** Its first line of text: what lists and Bluebeam call it. */
  const stampTitle = (st) => String((st.lines.find((l) => l.kind !== 'check' && String(l.text || '').trim()) || {}).text || st.name || 'Stamp').trim();
  /** Put this one down from now on (its color for the tool too). */
  function useStamp(d) {
    state.stampId = d.id;
    state.stampDesign = stampById(d.id) ? null : clone(d);
    store.set('pe:stampId', d.id);
    store.set('pe:stampDesign', state.stampDesign);
    state.stampText = stampTitle(d);
    store.set('pe:stampText', state.stampText);
    state.toolStyles.stamp = { ...DEFAULT_STYLES.stamp, ...state.toolStyles.stamp, stroke: d.color || state.toolStyles.stamp.stroke };
    store.set('pe:toolStyles', state.toolStyles);
  }
  /** A stamp for an older Tool Chest item that has only its text: the standard one, else one like it. */
  function stampForText(text, style) {
    const t = String(text || 'APPROVED').toUpperCase();
    const std = STD_STAMPS.find((d) => d.lines[0].text === t || d.name.toUpperCase() === t);
    if (std) return std;
    return { id: 'txt-' + t.replace(/[^A-Z0-9]+/g, '-').toLowerCase(), name: titleCase(t), color: (style && style.stroke) || '#2e7d32', shape: 'rect', border: 'double', font: 'helv', fill: '', lines: [{ text: t, size: 'l', bold: true }, { ...STAMP_SUB }] };
  }
  /** What its fields say, placed on page i now. */
  function stampValues(i) {
    const now = new Date(), lab = i != null && state.pages[i] ? pageLabel(i) : '';
    return {
      date: now.toLocaleDateString(), time: now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), name: state.author || '',
      sheet: lab ? sheetNoOf(lab) || lab : '', page: i != null && state.pages[i] ? String(i + 1) : '', file: state.doc ? baseName() : '',
    };
  }
  const askLabel = (s) => String(s || '').trim() || 'Value';
  const askFieldsOf = (d) => [...new Set(d.lines.flatMap((l) => [...String(l.text || '').matchAll(/\{ask:([^}]*)\}/gi)].map((m) => askLabel(m[1]))))];
  function fillStamp(text, vals, answers) {
    return String(text || '').replace(/\{(ask:)?([^}]*)\}/gi, (all, ask, key) => {
      if (ask) return answers && answers[askLabel(key)] != null ? answers[askLabel(key)] : '';
      const k = key.trim().toLowerCase();
      return k in vals ? vals[k] : all;
    }).trim();
  }
  /** A design as placed on page i: its fields filled in (and what you answered), its checkboxes as ticked. */
  function placedStamp(d, i, answers, ticks) {
    const vals = stampValues(i);
    let c = 0;
    return {
      id: d.id, name: d.name, shape: d.shape || 'rect', border: d.border || 'double', fill: d.fill || '', font: d.font || 'helv', ...(d.logo ? { logo: { ...d.logo } } : {}),
      lines: d.lines.map((l) => {
        const o = { ...l, text: fillStamp(l.text, vals, answers) };
        if (l.kind === 'check') o.checked = !!(ticks && ticks[c++]);
        return o;
      }),
      tpl: d.lines.map((l) => String(l.text || '')),
    };
  }
  /** A placed stamp as a design again (its fields as they were), to keep in My stamps. */
  function designFromPlaced(a) {
    const st = a.stamp, tpl = st.tpl || [];
    return { id: newStampId(), name: st.name || a.text || 'My stamp', color: a.style.stroke || '#2e7d32', shape: st.shape, border: st.border, fill: a.style.fill || '', font: st.font || 'helv', ...(st.logo ? { logo: { ...st.logo } } : {}),
      lines: st.lines.map((l, k) => { const o = { ...l, text: tpl[k] != null ? tpl[k] : l.text }; delete o.checked; return o; }) };
  }
  const stampFace = (a) => (a.style && a.style.font) || (a.stamp.font && a.stamp.font !== 'helv' ? a.stamp.font : undefined);
  /** How much a placed stamp is scaled in its box (it scales with the box). */
  function stampScale(a) {
    const L = G.stampLayout(a.stamp, +a.style.fontSize || 20, stampFace(a)), r = G.rectFrom(a.points[0], a.points[1] || a.points[0]);
    const k = Math.min(r.w / L.w, r.h / L.h);
    return k > 0 && isFinite(k) ? k : 1;
  }
  /** Its box: its size at its font size times k, around its middle (or `at`). */
  function fitStampBox(a, k, at) {
    const L = G.stampLayout(a.stamp, +a.style.fontSize || 20, stampFace(a)), r = G.rectFrom(a.points[0], a.points[1] || a.points[0]);
    const c = at || [r.x + r.w / 2, r.y + r.h / 2], w = L.w * (k || 1), h = L.h * (k || 1);
    a.points = [[c[0] - w / 2, c[1] - h / 2], [c[0] + w / 2, c[1] + h / 2]].map((q) => q.map(r2));
  }
  /** Change a placed stamp: it keeps its size and its middle. */
  function editStamp(a, fn) {
    const k = stampScale(a);
    fn(a);
    a.text = stampTitle(a.stamp);
    fitStampBox(a, k);
  }
  /** A stamp drawn small (the Stamps list, the Studio, Properties). */
  function stampSVG(st, style, cls) {
    const s = { width: 2, ...style, fontSize: 20, opacity: 1 };
    const L = G.stampLayout(st, 20, s.font || (st.font && st.font !== 'helv' ? st.font : undefined)), m = 3;
    const ops = G.shapeOps({ type: 'stamp', page: 0, points: [[0, 0], [L.w, L.h]], style: s, stamp: st }, {});
    return `<svg class="${cls || ''}" viewBox="${-m} ${-m} ${r2(L.w + m * 2)} ${r2(L.h + m * 2)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${opsToSVG(ops)}</svg>`;
  }
  /** A design as it'd look placed now: your name, today; what's asked for, by its name. */
  const designSVG = (d, cls) => stampSVG(placedStamp(d, state.doc ? state.current : null, Object.fromEntries(askFieldsOf(d).map((k) => [k, `[${k}]`]))), { stroke: d.color || '#2e7d32', fill: d.fill || null, fillOpacity: 1 }, cls);
  /** Asked as it's placed: its {ask:…} fields (your last answers filled in) and its checkboxes. Null: cancelled. */
  async function askStamp(d) {
    const asks = askFieldsOf(d), checks = d.lines.filter((l) => l.kind === 'check');
    if (!asks.length && !checks.length) return { answers: {}, ticks: [] };
    const last = store.get('pe:stampAnswers', {}) || {};
    const r = await dialog({
      title: d.name,
      html: checks.length ? '<p class="muted small">Tick what applies:</p>' : '',
      fields: [...asks.map((k, n) => ({ name: 'a' + n, label: k, value: last[k] || '' })), ...checks.map((l, n) => ({ name: 'c' + n, label: l.text || `Checkbox ${n + 1}`, type: 'checkbox', value: false }))],
      ok: 'Place stamp',
    });
    if (!r) return null;
    const answers = {};
    asks.forEach((k, n) => (answers[k] = String(r['a' + n] || '').trim()));
    if (asks.length) store.set('pe:stampAnswers', { ...last, ...answers });
    return { answers, ticks: checks.map((_, n) => !!r['c' + n]) };
  }
  let stampAsking = false;
  async function placeStamp(i, p) {
    if (stampAsking) return;
    const d = currentStamp();
    stampAsking = true;
    const ans = await askStamp(d).finally(() => (stampAsking = false));
    if (!ans || !state.pages[i]) return;
    const s = clone(state.toolStyles.stamp);
    delete s.font;
    delete s.bold;
    delete s.italic;
    if (d.fill) Object.assign(s, { fill: d.fill, fillOpacity: 1 }); // its own fill (else the tool's: Properties › Fill)
    const a = newMarkup({ type: 'stamp', page: i, points: [p, p], style: s, text: '', stamp: placedStamp(d, i, ans.answers, ans.ticks) });
    a.text = stampTitle(a.stamp);
    if (!(state.preset && state.preset.tool === 'stamp' && state.preset.subject)) a.subject = d.name;
    fitStampBox(a, 1, p);
    keepOnPage(a);
    place(a);
  }
  /** A stamp placed near an edge: moved in so all of it is on the page (when it fits). */
  function keepOnPage(a) {
    const pg = state.pages[a.page], vp = pg && pg.vp;
    if (!vp) return;
    const r = G.rectFrom(a.points[0], a.points[1]), W = vp.width / (vp.scale || 1), H = vp.height / (vp.scale || 1), m = 4;
    const dx = r.w + m * 2 > W ? 0 : r.x < m ? m - r.x : r.x + r.w > W - m ? W - m - r.x - r.w : 0;
    const dy = r.h + m * 2 > H ? 0 : r.y < m ? m - r.y : r.y + r.h > H - m ? H - m - r.y - r.h : 0;
    if (dx || dy) a.points = a.points.map((q) => [r2(q[0] + dx), r2(q[1] + dy)]);
  }
  /** The selected stamp becomes another one: where it is, at its size. */
  async function replaceStamp(a, d) {
    if (a.locked) return lockedNote();
    const ans = await askStamp(d);
    if (!ans) return;
    pushUndo();
    const k = a.stamp ? stampScale(a) : 1;
    const r = G.rectFrom(a.points[0], a.points[1] || a.points[0]);
    if (a.subject === (a.stamp ? a.stamp.name : titleCase(a.text || '')) || a.subject === 'Stamp') a.subject = d.name;
    a.stamp = placedStamp(d, a.page, ans.answers, ans.ticks);
    delete a.subtext;
    a.style.stroke = d.color || a.style.stroke;
    a.style.fill = d.fill || null;
    if (d.fill) a.style.fillOpacity = 1;
    a.text = stampTitle(a.stamp);
    fitStampBox(a, k, [r.x + r.w / 2, r.y + r.h / 2]);
    changed([a.page]);
    refreshProps();
  }

  /* the Stamps list: tap one to put it down (or to change the selected one to it); ✎ opens it in the Studio */
  let stpMode = 'tool';
  function openStampPicker(mode) {
    stpMode = mode === 'replace' ? 'replace' : 'tool';
    renderStampPicker();
    $('#stamps').hidden = false;
    const on = $('#stamps .stp-tile.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  const closeStampPicker = () => ($('#stamps').hidden = true);
  function renderStampPicker() {
    const a = selected(), cur = stpMode === 'replace' && a && a.type === 'stamp' && a.stamp ? a.stamp.id : currentStamp().id;
    const tile = (d) => `<div class="stp-tile${d.id === cur ? ' on' : ''}" data-stp-id="${esc(d.id)}" role="button" tabindex="0" aria-label="${esc(d.name)}"><div class="stp-prev">${designSVG(d)}</div>` +
      `<div class="stp-name">${esc(d.name)}</div><button type="button" class="stp-edit" data-stp-edit="${esc(d.id)}" title="${isStdStamp(d) ? 'Customize: make your own from it in the Stamp Studio' : 'Edit it in the Stamp Studio'}" aria-label="${isStdStamp(d) ? 'Customize' : 'Edit'} ${esc(d.name)}">✎</button></div>`;
    $('#stp-body').innerHTML =
      `<div class="stp-sec"><div class="stp-h">My stamps${myStamps.length ? ` <span class="muted">${myStamps.length}</span>` : ''}</div><div class="stp-grid">${myStamps.map(tile).join('')}` +
      `<button type="button" class="stp-tile stp-new" data-stp="new"><span class="stp-plus">＋</span><span class="stp-name">Create stamp</span><span class="muted small">in the Stamp Studio</span></button></div></div>` +
      `<div class="stp-sec"><div class="stp-h">Standard</div><div class="stp-grid">${STD_STAMPS.map(tile).join('')}</div></div>`;
    $('#stp-title').textContent = stpMode === 'replace' ? 'Change the stamp' : 'Stamps';
    $('#stp-hint').textContent = stpMode === 'replace'
      ? 'Tap the stamp it should be: it stays where it is, at its size.'
      : 'Tap a stamp, then tap the drawing where it goes: your name, the date and the time fill in as you place it. ✎ makes your own from one.';
    $('#stamps [data-stp="export"]').disabled = !myStamps.length;
  }
  function pickStamp(d) {
    if (!d) return;
    closeStampPicker();
    const a = selected();
    if (stpMode === 'replace' && a && a.type === 'stamp') return replaceStamp(a, d);
    useStamp(d);
    if (state.tool !== 'stamp') setTool('stamp');
    setHint(`Stamp: tap the drawing where ${d.name} goes — tap Stamp again for another`);
    refreshProps();
  }
  $('#stamps').addEventListener('click', (e) => {
    if (e.target.id === 'stamps') return closeStampPicker(); // around it
    const ed = e.target.closest('[data-stp-edit]');
    if (ed) {
      const d = stampById(ed.dataset.stpEdit);
      closeStampPicker();
      return d && openStampStudio(d);
    }
    const b = e.target.closest('[data-stp]');
    if (b) {
      const k = b.dataset.stp;
      if (k === 'close') return closeStampPicker();
      if (k === 'new') {
        closeStampPicker();
        return openStampStudio(null);
      }
      if (k === 'export') return exportStamps();
      if (k === 'import') return $('#stp-import').click();
      return;
    }
    const t = e.target.closest('[data-stp-id]');
    if (t) pickStamp(stampById(t.dataset.stpId));
  });
  $('#stamps').addEventListener('keydown', (e) => {
    const t = e.target.closest('[data-stp-id]');
    if (t && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      pickStamp(stampById(t.dataset.stpId));
    }
  });
  /** My stamps as a file, for another device or a coworker. */
  function exportStamps() {
    if (!myStamps.length) return toast('No stamps of your own yet');
    download(JSON.stringify({ app: 'PDFSmith', kind: 'stamps', v: 1, stamps: myStamps }, null, 1), 'My stamps.json', 'application/json');
  }
  $('#stp-import').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let list;
    try {
      const j = JSON.parse(await f.text());
      list = (Array.isArray(j) ? j : j.stamps || (j.lines ? [j] : [])).filter(validStamp);
    } catch (err) {
      list = null;
    }
    if (!list || !list.length) return toast('No stamps in that file');
    const sig = (d) => JSON.stringify({ ...d, id: 0 });
    const have = new Set(myStamps.map(sig));
    let n = 0;
    for (const d of list) {
      if (have.has(sig(d))) continue;
      myStamps.push({ ...clone(d), id: myStamps.some((x) => x.id === d.id) || !String(d.id || '').startsWith('my-') ? newStampId() : d.id, name: String(d.name || stampTitle(d)) });
      n++;
    }
    saveMyStamps();
    if (!$('#stamps').hidden) renderStampPicker();
    toast(n ? `Added ${n} stamp${n > 1 ? 's' : ''} to My stamps` : 'You have those stamps already');
  });

  /* the Stamp Studio: make your own (or your own of a standard one), with what it says, its look and a logo */
  let sts = null; // { d: the design being made, editing: the id of yours it changes, focus: the line being typed in }
  const tintOf = (hex, k) => {
    const n = parseInt(String(hex || '#000000').slice(1), 16) || 0, c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * k));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  function openStampStudio(d) {
    const mine = !!d && myStamps.some((x) => x.id === d.id);
    const base = d ? clone(d) : { name: 'My stamp', color: '#1565c0', shape: 'rect', border: 'double', font: 'helv', fill: '', lines: [{ text: 'MY STAMP', size: 'l', bold: true }, { ...STAMP_SUB }] };
    if (!mine) {
      base.id = newStampId();
      if (d) base.name = `My ${d.name}`;
    }
    base.fillMode = base.fillMode || (!base.fill ? 'none' : base.fill.toLowerCase() === '#ffffff' ? 'white' : 'tint');
    sts = { d: base, editing: mine ? d.id : null, focus: 0, caret: null };
    $('#stamp-studio').hidden = false;
    renderStudio();
    // a new one: its name ready to type over (with a mouse; on an iPad the keyboard would cover the Studio)
    if (!d && matchMedia('(hover: hover) and (pointer: fine)').matches) setTimeout(() => { const n = $('#sts-name'); if (n) { n.focus(); n.select(); } }, 30);
  }
  function closeStudio() {
    $('#stamp-studio').hidden = true;
    sts = null;
  }
  const stsSeg = (key, val, opts) => `<span class="cmp-seg sts-seg">${opts.map(([v, lab]) => `<button type="button" data-sts-${key}="${v}" class="${val === v ? 'on' : ''}" aria-pressed="${val === v}">${lab}</button>`).join('')}</span>`;
  function renderStudio() {
    const d = sts.d;
    $('#sts-sub').textContent = sts.editing ? 'Editing one of your stamps' : 'A new stamp of your own';
    $('#stamp-studio [data-sts="delete"]').hidden = !sts.editing;
    $('#stamp-studio [data-sts="copy"]').hidden = !sts.editing;
    const sizeSel = (l, k) => `<select data-sts-size="${k}" aria-label="Size of line ${k + 1}">${[['xl', 'XL'], ['l', 'L'], ['m', 'M'], ['s', 'S'], ['xs', 'XS']].map(([v, lab]) => `<option value="${v}"${(l.size || 'l') === v ? ' selected' : ''}>${lab}</option>`).join('')}</select>`;
    const lines = d.lines.map((l, k) => `<div class="sts-line${l.kind === 'check' ? ' check' : ''}" data-k="${k}">` +
      (l.kind === 'check' ? '<span class="sts-ck" title="A checkbox: you tick it when you place the stamp">☐</span>' : '') +
      `<input class="sts-txt" data-sts-txt="${k}" value="${esc(l.text || '')}" placeholder="${l.kind === 'check' ? 'Checkbox text' : 'Text'}" aria-label="Line ${k + 1}" />` +
      sizeSel(l, k) +
      `<button type="button" class="sts-tg${l.bold ? ' on' : ''}" data-sts-b="${k}" aria-pressed="${!!l.bold}" title="Bold"><b>B</b></button>` +
      `<button type="button" class="sts-tg${l.italic ? ' on' : ''}" data-sts-i="${k}" aria-pressed="${!!l.italic}" title="Italic"><i>I</i></button>` +
      `<button type="button" class="sts-mini" data-sts-up="${k}" title="Move up"${k ? '' : ' disabled'}>↑</button>` +
      `<button type="button" class="sts-mini" data-sts-down="${k}" title="Move down"${k < d.lines.length - 1 ? '' : ' disabled'}>↓</button>` +
      `<button type="button" class="sts-mini" data-sts-del="${k}" title="Remove this line"${d.lines.length > 1 ? '' : ' disabled'}>✕</button></div>`).join('');
    const sw = STAMP_COLORS.map((c) => `<button type="button" class="sts-sw${(d.color || '').toLowerCase() === c ? ' on' : ''}" data-sts-color="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('');
    const lg = d.logo;
    $('#sts-ctl').innerHTML =
      `<label class="sts-f"><span>Name</span><input id="sts-name" value="${esc(d.name || '')}" placeholder="What it's called in the Stamps list" /></label>` +
      `<div class="sts-sec"><div class="sts-h">What it says</div><div class="sts-lines">${lines}</div>` +
      `<div class="sts-add"><button type="button" class="btn small" data-sts-add="text">＋ Line</button><button type="button" class="btn small" data-sts-add="check">＋ Checkbox</button></div>` +
      `<div class="sts-fields"><span class="muted small">Add to the line:</span>${STAMP_FIELDS.map(([k, lab]) => `<button type="button" class="chip" data-sts-field="${k}" title="{${k}}: filled in as it's placed">${lab}</button>`).join('')}<button type="button" class="chip" data-sts-field="ask" title="A field you type in each time you place it (a submittal number…)">Ask when placing…</button></div></div>` +
      `<div class="sts-sec"><div class="sts-h">Look</div>` +
      `<div class="sts-row"><span class="sts-lab">Color</span><span class="sts-sws">${sw}<input type="color" class="sts-cc" id="sts-cc" value="${esc(d.color || '#1565c0')}" title="Any color" aria-label="Any color" /></span></div>` +
      `<div class="sts-row"><span class="sts-lab">Fill</span>${stsSeg('fill', d.fillMode || 'none', [['none', 'None'], ['tint', 'Tint'], ['white', 'White']])}</div>` +
      `<div class="sts-row"><span class="sts-lab">Shape</span>${stsSeg('shape', d.shape || 'rect', [['rect', 'Rectangle'], ['round', 'Rounded'], ['oval', 'Oval']])}</div>` +
      `<div class="sts-row"><span class="sts-lab">Border</span>${stsSeg('border', d.border || 'double', [['double', 'Double'], ['single', 'Single'], ['bold', 'Bold'], ['none', 'None']])}</div>` +
      `<div class="sts-row"><span class="sts-lab">Font</span>${stsSeg('font', d.font || 'helv', [['helv', 'Helvetica'], ['times', 'Times'], ['cour', 'Courier']])}</div></div>` +
      `<div class="sts-sec"><div class="sts-h">Logo or picture</div>` +
      (lg ? `<div class="sts-row"><img class="sts-lthumb" src="${esc(lg.src)}" alt="" />${stsSeg('logo', lg.at === 'top' ? 'top' : 'left', [['left', 'Beside'], ['top', 'Above']])}<button type="button" class="btn small" data-sts="logo">Replace…</button><button type="button" class="btn small" data-sts="nologo">Remove</button></div>`
        : `<div class="sts-row"><button type="button" class="btn small" data-sts="logo">Add a logo…</button><span class="muted small">Your company's logo or a signature, beside the words or above them.</span></div>`) +
      '</div>';
    renderStudioPreview();
  }
  function renderStudioPreview() {
    const d = sts.d;
    $('#sts-preview').innerHTML = designSVG(d, 'sts-svg');
    const asks = askFieldsOf(d);
    $('#sts-sample').textContent = `Shown as it'd be placed now (${state.author ? `as ${state.author}` : 'your name from ⋯ › Author name'}).` + (asks.length ? ` ${asks.join(', ')}: asked for each time you place it.` : '') + (d.lines.some((l) => l.kind === 'check') ? ' Checkboxes: ticked as you place it.' : '');
  }
  const stsLine = (e, key) => (e.target.closest(`[data-sts-${key}]`) ? +e.target.closest(`[data-sts-${key}]`).dataset[`sts${key[0].toUpperCase()}${key.slice(1)}`] : null);
  $('#stamp-studio').addEventListener('input', (e) => {
    if (!sts) return;
    const d = sts.d;
    if (e.target.id === 'sts-name') {
      d.name = e.target.value;
      return;
    }
    if (e.target.id === 'sts-cc') {
      d.color = e.target.value;
      if (d.fillMode === 'tint') d.fill = tintOf(d.color, 0.88);
      $$('#sts-ctl .sts-sw').forEach((b) => b.classList.remove('on'));
      return renderStudioPreview();
    }
    const k = e.target.dataset.stsTxt;
    if (k != null) {
      d.lines[+k].text = e.target.value;
      sts.focus = +k;
      renderStudioPreview();
    }
  });
  $('#stamp-studio').addEventListener('focusin', (e) => {
    if (sts && e.target.dataset.stsTxt != null) sts.focus = +e.target.dataset.stsTxt;
  });
  $('#stamp-studio').addEventListener('change', (e) => {
    if (!sts) return;
    const k = e.target.dataset.stsSize;
    if (k != null) {
      sts.d.lines[+k].size = e.target.value;
      renderStudioPreview();
    }
  });
  /** Put a field ({date}…) into the line being typed in, where its cursor is. */
  async function studioField(key) {
    const d = sts.d;
    let tok = `{${key}}`;
    if (key === 'ask') {
      const r = await dialog({ title: 'Ask when placing', fields: [{ name: 'n', label: 'What to ask for (e.g. Submittal No., Reviewer, Spec section)', value: '' }], ok: 'Add' });
      if (!r || !r.n.trim()) return;
      tok = `{ask:${r.n.trim().replace(/[{}]/g, '')}}`;
    }
    let k = Math.min(sts.focus || 0, d.lines.length - 1);
    if (d.lines[k].kind === 'check') k = d.lines.findIndex((l) => l.kind !== 'check');
    if (k < 0) {
      d.lines.push({ text: '', size: 'xs' });
      k = d.lines.length - 1;
    }
    const inp = $(`#sts-ctl [data-sts-txt="${k}"]`), t = d.lines[k].text || '';
    const at = inp && inp.selectionStart != null && sts.focus === k ? inp.selectionStart : t.length;
    const pre = t.slice(0, at), post = t.slice(at);
    d.lines[k].text = pre + (pre && !/\s$/.test(pre) ? ' ' : '') + tok + (post && !/^\s/.test(post) ? ' ' : '') + post;
    sts.focus = k;
    renderStudio();
    const again = $(`#sts-ctl [data-sts-txt="${k}"]`);
    if (again) {
      again.focus();
      const end = (pre + (pre && !/\s$/.test(pre) ? ' ' : '') + tok).length;
      again.setSelectionRange(end, end);
    }
  }
  $('#stamp-studio').addEventListener('click', async (e) => {
    if (!sts) return;
    const d = sts.d, t = e.target;
    const b = t.closest('[data-sts]');
    if (b) {
      const k = b.dataset.sts;
      if (k === 'cancel') return closeStudio();
      if (k === 'save') return saveStudio();
      if (k === 'logo') return $('#sts-logo-in').click();
      if (k === 'nologo') {
        delete d.logo;
        return renderStudio();
      }
      if (k === 'copy') {
        saveStudio(true);
        const copy = { ...clone(sts.d), id: newStampId(), name: `Copy of ${sts.d.name}` };
        myStamps.unshift(copy);
        saveMyStamps();
        sts = { d: { ...clone(copy), fillMode: sts.d.fillMode }, editing: copy.id, focus: 0 };
        toast('Duplicated: you\'re editing the copy');
        return renderStudio();
      }
      if (k === 'delete') {
        const r = await dialog({ title: 'Delete this stamp?', html: `<p>${esc(d.name)} goes from My stamps. Stamps already on drawings stay.</p>`, ok: 'Delete' });
        if (!r) return;
        myStamps = myStamps.filter((x) => x.id !== sts.editing);
        saveMyStamps();
        if (state.stampId === sts.editing) useStamp(STD_STAMPS[0]);
        closeStudio();
        refreshProps();
        return toast(`Deleted ${d.name}`);
      }
      return;
    }
    const f = t.closest('[data-sts-field]');
    if (f) return studioField(f.dataset.stsField);
    const add = t.closest('[data-sts-add]');
    if (add) {
      d.lines.push(add.dataset.stsAdd === 'check' ? { kind: 'check', text: '', size: 's' } : { text: '', size: 's' });
      sts.focus = d.lines.length - 1;
      renderStudio();
      const inp = $(`#sts-ctl [data-sts-txt="${d.lines.length - 1}"]`);
      if (inp) inp.focus();
      return;
    }
    let k = stsLine(e, 'b');
    if (k != null) {
      d.lines[k].bold = !d.lines[k].bold;
      return renderStudio();
    }
    if ((k = stsLine(e, 'i')) != null) {
      d.lines[k].italic = !d.lines[k].italic;
      return renderStudio();
    }
    if ((k = stsLine(e, 'up')) != null && k > 0) {
      d.lines.splice(k - 1, 0, d.lines.splice(k, 1)[0]);
      return renderStudio();
    }
    if ((k = stsLine(e, 'down')) != null && k < d.lines.length - 1) {
      d.lines.splice(k + 1, 0, d.lines.splice(k, 1)[0]);
      return renderStudio();
    }
    if ((k = stsLine(e, 'del')) != null && d.lines.length > 1) {
      d.lines.splice(k, 1);
      sts.focus = Math.max(0, k - 1);
      return renderStudio();
    }
    const c = t.closest('[data-sts-color]');
    if (c) {
      d.color = c.dataset.stsColor;
      if (d.fillMode === 'tint') d.fill = tintOf(d.color, 0.88);
      return renderStudio();
    }
    const fl = t.closest('[data-sts-fill]');
    if (fl) {
      d.fillMode = fl.dataset.stsFill;
      d.fill = d.fillMode === 'tint' ? tintOf(d.color, 0.88) : d.fillMode === 'white' ? '#ffffff' : '';
      return renderStudio();
    }
    for (const key of ['shape', 'border', 'font']) {
      const o = t.closest(`[data-sts-${key}]`);
      if (o) {
        d[key] = o.dataset[`sts${key[0].toUpperCase()}${key.slice(1)}`];
        return renderStudio();
      }
    }
    const lo = t.closest('[data-sts-logo]');
    if (lo && d.logo) {
      d.logo.at = lo.dataset.stsLogo;
      return renderStudio();
    }
  });
  // a logo: made small (it goes into every PDF the stamp is on), a PNG keeping its see-through background
  $('#sts-logo-in').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f || !sts) return;
    try {
      const img = await decodeImage(f);
      const k = Math.min(1, 360 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      const png = /png|gif|webp|svg/i.test(f.type || f.name || '');
      if (!png) {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, w, h);
      }
      g.drawImage(img, 0, 0, w, h);
      sts.d.logo = { src: png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9), w, h, at: (sts.d.logo && sts.d.logo.at) || 'left' };
      renderStudio();
    } catch (err) {
      toast("That picture couldn't be read");
    }
  });
  /** Keep it in My stamps — and put it down next. `stay`: keep the Studio open (Duplicate). */
  function saveStudio(stay) {
    const d = clone(sts.d);
    d.lines = d.lines.filter((l) => l.kind === 'check' || String(l.text || '').trim());
    if (!d.lines.length) return toast('Give the stamp some words first');
    d.name = String(d.name || '').trim() || titleCase(stampTitle(d));
    delete d.fillMode;
    if (d.fill === '' || d.fill == null) d.fill = '';
    const k = myStamps.findIndex((x) => x.id === d.id);
    if (k >= 0) myStamps[k] = d;
    else myStamps.unshift(d);
    saveMyStamps();
    sts.editing = d.id;
    if (stay) return;
    useStamp(d);
    closeStudio();
    if (state.doc) {
      if (state.tool !== 'stamp') setTool('stamp');
      setHint(`Stamp: tap the drawing where ${d.name} goes — tap Stamp again for another`);
    }
    refreshProps();
    toast(`Saved ${d.name} in My stamps${state.doc ? ': tap the drawing to place it' : ''}`);
  }

  /* Properties: the stamp you put down (choose, customize) or the selected one (its lines, its checkboxes) */
  function renderStampProps(a) {
    const st = a && a.stamp;
    const d = a ? null : currentStamp();
    $('#stb-cap').textContent = a ? 'This stamp' : 'The stamp you put down';
    $('#stb-cur').innerHTML = st ? stampSVG(st, a.style, 'stb-svg') + `<span class="stb-name">${esc(st.name || a.text)}</span>`
      : a ? `<span class="stb-name">${esc(a.text || 'Stamp')}</span>` : designSVG(d, 'stb-svg') + `<span class="stb-name">${esc(d.name)}</span>`;
    $('#stamp-box .stb-acts [data-stb="pick"]').textContent = a ? 'Change stamp…' : 'Choose stamp…';
    $('#stamp-box .stb-acts [data-stb="studio"]').textContent = a ? 'Save to My stamps…' : myStamps.some((x) => x.id === d.id) ? 'Edit…' : 'Customize…';
    $('#stamp-box .stb-acts [data-stb="studio"]').hidden = !!a && !st;
    $$('#stamp-box [data-stb="pick"]').forEach((b) => (b.disabled = !!(a && a.locked)));
    const box = $('#stb-lines');
    if (!(st && !a.locked)) {
      box.innerHTML = '';
      box.hidden = true;
      return;
    }
    // while you type in one of its lines, it stays as it is
    if (box.dataset.id === a.id && box.contains(document.activeElement)) return;
    box.dataset.id = a.id;
    box.hidden = false;
    box.innerHTML = st.lines.map((l, k) => (l.kind === 'check'
      ? `<label class="check small stb-ck"><input type="checkbox" data-stb-check="${k}"${l.checked ? ' checked' : ''} /> ${esc(l.text)}</label>`
      : `<input class="stb-line" data-stb-line="${k}" value="${esc(l.text)}" aria-label="Line ${k + 1}" />`)).join('');
  }
  const stampEditable = () => {
    const a = selected();
    return a && a.type === 'stamp' && a.stamp && !a.locked ? a : null;
  };
  $('#stamp-box').addEventListener('input', (e) => {
    const k = e.target.dataset.stbLine, a = k != null && stampEditable();
    if (!a) return;
    if (propUndoArmed) {
      pushUndo();
      propUndoArmed = false;
    }
    editStamp(a, () => (a.stamp.lines[+k].text = e.target.value));
    changed([a.page]);
  });
  $('#stamp-box').addEventListener('change', (e) => {
    const k = e.target.dataset.stbCheck, a = k != null && stampEditable();
    if (!a) return;
    pushUndo();
    editStamp(a, () => (a.stamp.lines[+k].checked = e.target.checked));
    changed([a.page]);
  });
  $('#stamp-box').addEventListener('click', (e) => {
    const b = e.target.closest('[data-stb]');
    if (!b) return;
    const a = selected(), on = a && a.type === 'stamp' ? a : null;
    if (b.dataset.stb === 'pick') return openStampPicker(on ? 'replace' : 'tool');
    if (b.dataset.stb === 'studio') return openStampStudio(on ? designFromPlaced(on) : currentStamp());
  });

  /* ---------------- photos: take or choose, put on the drawing or on a markup ---------------- */
  let photoTarget = null;
  /** Opens the camera / photo library (iPad only allows this straight from a tap). */
  function pickPhotos(target) {
    if (!state.doc) return toast('Open a PDF first');
    photoTarget = target;
    const inp = $('#photo-input');
    inp.value = '';
    inp.click();
  }
  function pickFiles(target) {
    if (!state.doc) return toast('Open a PDF first');
    photoTarget = target;
    const inp = $('#attach-input');
    inp.value = '';
    inp.click();
  }
  async function addPicked(files, target, asPhotos) {
    if (!files.length || !target) return;
    const noun = asPhotos ? 'photo' : 'file';
    toast(files.length > 1 ? `Adding ${files.length} ${noun}s…` : `Adding ${noun}…`, 30000);
    const recs = [];
    let failed = 0;
    for (const f of files) {
      try {
        recs.push(asPhotos ? await photoFromFile(f) : await fileFromFile(f));
      } catch (e) {
        console.warn(e);
        failed++;
      }
    }
    if (!recs.length) return toast(asPhotos ? "Couldn't read that photo — try a JPEG or PNG" : "Couldn't read that file", 5000);
    let item = null; // the one new photo/file, to describe right away
    if (target.kind === 'place') {
      const made = placePhotos(target.page, target.p, recs);
      if (made && made.length === 1) item = photoList(made[0])[0];
    } else if (target.kind === 'markup') {
      const a = attachPhotos(target.id, recs);
      if (a && recs.length === 1) item = photoList(a).find((x) => x.media === recs[0].id);
    } else if (target.kind === 'doc') {
      const f = addDocFiles(recs);
      if (f && recs.length === 1) item = docFileItems().find((x) => x.media === recs[0].id);
    }
    if (failed) setTimeout(() => toast(`${failed} ${noun}${failed > 1 ? 's' : ''} could not be read`, 4000), 2700);
    if (item && asPhotos) await askDescription(recs[0], item);
    else if (recs.length > 1 && asPhotos) setTimeout(() => toast('Tap a photo to add its description', 4000), 2700);
  }

  /** Photo tool: the picture goes on the drawing, centred where you tapped. */
  function placePhotos(page, p, recs) {
    const pg = state.pages[page];
    if (!pg) return;
    pushUndo();
    const W = pg.vp.width, H = pg.vp.height;
    const long = Math.max(36, Math.min(Math.min(W, H) * 0.5, 240 / state.scale));
    const off = 18 / state.scale;
    const made = recs.map((r, i) => {
      const k = long / Math.max(r.w || 4, r.h || 3);
      const w = (r.w || 4) * k, h = (r.h || 3) * k;
      const x0 = Math.max(0, Math.min(W - w, p[0] - w / 2 + i * off));
      const y0 = Math.max(0, Math.min(H - h, p[1] - h / 2 + i * off));
      const a = newMarkup({ type: 'image', page, points: [[x0, y0], [x0 + w, y0 + h]], style: clone(state.toolStyles.image) });
      a.media = r.id;
      a.fileName = r.name;
      state.annots.push(a);
      return a;
    });
    changed([page]);
    // ready to adjust: drag a corner to resize, drag the photo to move it
    setTool('select');
    select(made[made.length - 1].id);
    noteSpace(made[made.length - 1]);
    toast(made.length > 1 ? `Placed ${made.length} photos — drag a corner to resize` : 'Photo placed — drag a corner to resize it, or drag the photo to move it', 4500);
    return made;
  }

  /** Properties − / +: resize the selected photo around its centre. */
  function resizePhoto(f) {
    const a = selected();
    if (!a || a.type !== 'image') return;
    const pg = state.pages[a.page];
    const r = G.rectFrom(a.points[0], a.points[1] || a.points[0]);
    let w = r.w * f, h = r.h * f;
    const fit = Math.min(1, pg.vp.width / w, pg.vp.height / h);
    w *= fit;
    h *= fit;
    if (Math.min(w, h) < 12 / state.scale && f < 1) return toast('That is as small as it goes');
    const x0 = Math.max(0, Math.min(pg.vp.width - w, r.x + r.w / 2 - w / 2));
    const y0 = Math.max(0, Math.min(pg.vp.height - h, r.y + r.h / 2 - h / 2));
    pushUndo();
    a.points = [[x0, y0], [x0 + w, y0 + h]].map((q) => q.map((v) => Math.round(v * 100) / 100));
    changed([a.page]);
  }

  function attachPhotos(id, recs) {
    const a = state.annots.find((x) => x.id === id);
    if (!a) return toast('That markup is gone');
    pushUndo();
    a.photos = [...(a.photos || []), ...recs.map((r) => ({ id: r.id, name: r.name, added: r.added }))];
    changed([a.page]);
    toast(`${recs.length > 1 ? recs.length + ' photos' : 'Photo'} attached to ${a.subject || G.TYPE_NAMES[a.type]} — saved with the PDF for Bluebeam`, 4000);
    refreshViewerFor(a.id, 'last');
    return a;
  }

  /** A photo on the drawing (or a file pinned there) deleted from the viewer: the markup goes (one undo step). */
  function deleteOwnPhoto(markupId) {
    const a = state.annots.find((x) => x.id === markupId);
    if (!a) return;
    pushUndo();
    state.annots = state.annots.filter((x) => x !== a);
    if (state.sel === a.id) state.sel = null;
    changed([a.page]);
    renderSel();
  }
  function removePhoto(markupId, mediaId) {
    const a = state.annots.find((x) => x.id === markupId);
    if (!a || !a.photos) return;
    pushUndo();
    a.photos = a.photos.filter((ph) => ph.id !== mediaId);
    if (!a.photos.length) delete a.photos;
    changed([a.page]);
    setTimeout(() => refreshViewerFor(a.id), 0);
  }

  /** Everything to show in the photo viewer for a markup: its own photo/file, then attached photos. */
  function photoList(a) {
    const what = a.punch ? `punch item #${a.punch.no}` : a.subject || G.TYPE_NAMES[a.type];
    const sp = spaceOf(a);
    const where = (sp ? sp + ' · ' : '') + `page ${pageLabel(a.page)}`;
    const items = [];
    if ((a.type === 'image' || a.type === 'attachment') && a.media) {
      // a photo on the drawing (or a file attachment): its description is the markup's comment
      const img = a.type === 'image';
      items.push({
        media: a.media, name: a.fileName || (img ? 'Photo' : 'Attachment'), caption: `${img ? 'On the drawing' : what} · ${where}`,
        desc: a.comment || '', setDesc: (v) => setMarkupDesc(a.id, v), markupId: a.id, own: true, remove: () => deleteOwnPhoto(a.id),
        extra: (a.photos || []).length,
        orig: img ? a.mediaOrig : undefined, marks: img ? a.marks : undefined, setMarkup: img ? (m) => setImageMarkup(a.id, m) : null,
      });
    }
    (a.photos || []).forEach((ph, k) => items.push({
      media: ph.id, name: ph.name || `Photo ${k + 1}`, caption: `On ${what}${a.label ? ' – ' + a.label : ''} · ${where}`,
      desc: ph.desc || '', setDesc: (v) => setPhotoDesc(a.id, ph.id, v), remove: () => removePhoto(a.id, ph.id), markupId: a.id,
      orig: ph.orig, marks: ph.marks, setMarkup: (m) => setPhotoMarkup(a.id, ph.id, m),
    }));
    return items;
  }

  /* ---------- marked-up photos: the drawn version replaces the photo; the original is kept to re-edit ---------- */
  function setPhotoMarkup(markupId, mediaId, m) {
    const a = state.annots.find((x) => x.id === markupId);
    const ph = a && (a.photos || []).find((x) => x.id === mediaId);
    if (!ph) return;
    pushUndo();
    if (m) Object.assign(ph, { id: m.media, orig: m.orig, marks: m.marks });
    else {
      ph.id = ph.orig || ph.id;
      delete ph.orig;
      delete ph.marks;
    }
    changed([a.page]);
  }
  function setImageMarkup(markupId, m) {
    const a = state.annots.find((x) => x.id === markupId);
    if (!a) return;
    pushUndo();
    if (m) Object.assign(a, { media: m.media, mediaOrig: m.orig, marks: m.marks });
    else {
      a.media = a.mediaOrig || a.media;
      delete a.mediaOrig;
      delete a.marks;
    }
    changed([a.page]);
  }

  /* ---------- photo descriptions ---------- */
  function setPhotoDesc(markupId, mediaId, v) {
    const a = state.annots.find((x) => x.id === markupId);
    const ph = a && (a.photos || []).find((x) => x.id === mediaId);
    if (!ph || (ph.desc || '') === v) return;
    pushUndo();
    if (v) ph.desc = v;
    else delete ph.desc;
    changed([a.page]);
  }
  function setMarkupDesc(markupId, v) {
    const a = state.annots.find((x) => x.id === markupId);
    if (!a || (a.comment || '') === v) return;
    pushUndo();
    a.comment = v;
    changed([a.page]);
  }
  /** Edit the description of a photo or file shown in the viewer, Properties or Attachments. */
  async function editDescription(it, after) {
    if (!it || !it.setDesc) return;
    const thumb = await mediaStore.thumbUrl(it.media);
    const r = await dialog({
      title: 'Photo description',
      html: (thumb ? `<img class="dlg-photo" src="${thumb}" alt="">` : '') + `<p class="muted small">${esc(it.name || '')}</p>`,
      fields: [{ name: 'd', label: 'Description', type: 'textarea', rows: 4, value: it.desc || '', attrs: { placeholder: 'e.g. Rebar at grid B-3 before the pour' } }],
      ok: 'Save',
    });
    if (!r) return;
    it.desc = r.d.trim();
    it.setDesc(it.desc);
    if (after) after();
  }
  /** Right after adding one photo: ask for its description (can be turned off). */
  async function askDescription(rec, it) {
    if (!store.get('pe:askPhotoDesc', true)) return;
    const thumb = /^image\//.test(rec.type || '') ? await mediaStore.thumbUrl(rec.id) : null;
    const r = await dialog({
      title: 'Describe this photo',
      html: (thumb ? `<img class="dlg-photo" src="${thumb}" alt="">` : '') + (() => {
        const a = it.markupId && state.annots.find((x) => x.id === it.markupId);
        const sp = a ? spaceOf(a) : '';
        return sp ? `<p class="punch-space"><span class="muted small">Space</span> <b>${esc(sp)}</b></p>` : '';
      })() +
        '<p class="muted small">Optional. It shows with the photo here, and as its comment in Bluebeam. You can change it any time by tapping the photo.</p>',
      fields: [
        { name: 'd', label: 'Description', type: 'textarea', rows: 3, value: '', attrs: { placeholder: 'e.g. Rebar at grid B-3 before the pour' } },
        { name: 'stop', label: "Don't ask when I add photos", type: 'checkbox', value: false },
      ],
      ok: 'Done',
      cancel: false,
    });
    if (!r) return;
    if (r.stop) {
      store.set('pe:askPhotoDesc', false);
      toast('OK — add descriptions by tapping a photo. To be asked again: ⋯ menu → Ask for photo descriptions', 6000);
    }
    const d = r.d.trim();
    if (d) {
      it.desc = d;
      it.setDesc(d);
    }
  }
  function openMarkupPhotos(a, index, opts) {
    let items = photoList(a);
    if (!items.length) {
      if (!(opts && opts.allowEmpty)) return toast('No photos on this markup yet — tap Add photo in Properties');
      const what = a.punch ? `Punch item #${a.punch.no}` : a.subject || G.TYPE_NAMES[a.type];
      items = [{ media: null, empty: true, name: 'No photo yet', caption: `${what} · page ${pageLabel(a.page)}`, markupId: a.id }];
    }
    openViewer(items, index == null ? 0 : index, { markupId: a.id });
  }
  /** After a markup's photos change while it is open in the viewer: show the new set. */
  function refreshViewerFor(markupId, which) {
    if ($('#photo-viewer').hidden || pv.markupId !== markupId) return;
    const a = state.annots.find((x) => x.id === markupId);
    if (!a) return closeViewer();
    const items = photoList(a);
    if (!items.length) return openMarkupPhotos(a, 0, { allowEmpty: true });
    const cur = pv.items[pv.i];
    pv.items = items;
    pv.i = which === 'last' ? items.length - 1 : Math.max(0, Math.min(items.length - 1, typeof which === 'number' ? which : pv.i));
    if (cur && which == null) {
      const same = items.findIndex((x) => x.media === cur.media);
      if (same >= 0) pv.i = same;
    }
    showViewerItem();
  }
  /** First attached photo (after the markup's own picture, if it is one). */
  const firstPhotoIndex = (a) => ((a.type === 'image' || a.type === 'attachment') && a.media ? 1 : 0);

  /* ---------------- spaces (floor › apartment › room › closet…, like Bluebeam) ---------------- */
  const DEFAULT_TIERS = ['Floor', 'Apartment', 'Room', 'Area'];
  const TIER_COLORS = ['#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a', '#00838f', '#5d4037', '#ad1457'];
  state.showSpaces = store.get('pe:showSpaces', false); // hidden until shown (or while drawing / selected)
  const spaceTiers = () => (state.spaceTiers && state.spaceTiers.length ? state.spaceTiers : store.get('pe:spaceTiers', DEFAULT_TIERS));
  const tierName = (t) => spaceTiers()[t] || `Level ${t + 1}`;
  const spaceText = (path) => path.map((x) => x.name).join(' › ');
  let spaceIndex = { arr: null, v: -1, map: new Map() };
  function spacesOnPage(page) {
    if (spaceIndex.arr !== state.annots || spaceIndex.v !== state.editVersion) {
      const map = new Map();
      for (const a of state.annots) {
        if (a.type !== 'space' || !a.space || a.points.length < 3) continue;
        if (!map.has(a.page)) map.set(a.page, []);
        map.get(a.page).push({ a, area: Math.abs(G.polyArea(a.points)) });
      }
      spaceIndex = { arr: state.annots, v: state.editVersion, map };
    }
    return spaceIndex.map.get(page) || [];
  }
  /** The point that decides which space a markup is in. */
  function anchorOf(a) {
    if (a.type === 'punch' || a.type === 'count') return a.points[0];
    if (a.points && a.points.length > 2 && ['area', 'polygon', 'volume', 'polycloud', 'space', 'perimeter'].includes(a.type)) {
      const c = G.centroid(a.points);
      if (G.pointInPoly(c, a.points)) return c;
    }
    const b = geo(a).bbox;
    return [b.x + b.w / 2, b.y + b.h / 2];
  }
  /** The spaces at a point, one per level (the smallest one of each), top level first. */
  function spacePathAt(page, pt, exclude) {
    const best = new Map();
    for (const { a, area } of spacesOnPage(page)) {
      if (a === exclude || !G.pointInPoly(pt, a.points)) continue;
      const t = a.space.tier || 0;
      const cur = best.get(t);
      if (!cur || area < cur.area) best.set(t, { a, area });
    }
    return [...best.entries()].sort((x, y) => x[0] - y[0]).map(([t, v]) => ({ tier: t, name: v.a.space.name, id: v.a.id }));
  }
  /** "4th floor › 401 › Bedroom 2 › Closet right" for a markup (a space: its parents and itself). */
  function spacePath(a) {
    if (!a || !a.points || !a.points.length) return [];
    if (a.type === 'space') {
      if (!a.space) return [];
      return [...spacePathAt(a.page, anchorOf(a), a).filter((x) => x.tier < a.space.tier), { tier: a.space.tier, name: a.space.name, id: a.id }];
    }
    return spacePathAt(a.page, anchorOf(a));
  }
  const spaceOf = (a) => spaceText(spacePath(a));
  /** The level a location starts at: the second one by default, so 4th floor › Room 401 › Bedroom › Closet reads "Room 401 Bedroom Closet". */
  const locFrom = () => Math.max(0, +(state.spaceLocFrom != null ? state.spaceLocFrom : store.get('pe:spaceLocFrom', 1)) || 0);
  /** A path as a location ("Room 401 Bedroom Closet") and the levels above it (the floor). */
  function locParts(path) {
    path = path || [];
    const from = locFrom();
    const below = path.filter((x) => x.tier >= from);
    if (!below.length) return { above: [], loc: path.map((x) => x.name).join(' ') };
    return { above: path.filter((x) => x.tier < from), loc: below.map((x) => x.name).join(' ') };
  }
  const spaceLocation = (path) => locParts(path).loc;
  /** "Floor: 4th floor" — the levels above a location, for one-line text. */
  const aboveText = (path) => locParts(path).above.map((x) => `${tierName(x.tier)}: ${x.name}`).join(' · ');
  /** Every level's name, through the deepest level in use, so each space lands in its own level's column. */
  let tierListCache = { arr: null, v: -1, names: '', list: [] };
  function tierList() {
    const names = spaceTiers().join('\n');
    if (tierListCache.arr === state.annots && tierListCache.v === state.editVersion && tierListCache.names === names) return tierListCache.list;
    let n = spaceTiers().length;
    for (const a of state.annots) if (a.type === 'space' && a.space) n = Math.max(n, (+a.space.tier || 0) + 1);
    const list = Array.from({ length: n }, (_, t) => tierName(t));
    tierListCache = { arr: state.annots, v: state.editVersion, names, list };
    return list;
  }
  /** Name per level, for Excel columns (blank where the path has no space at that level). */
  function spaceColumns(path) {
    const out = tierList().map(() => '');
    for (const x of path) if (x.tier < out.length) out[x.tier] = x.name;
    return out;
  }

  async function spaceDialog(title, init) {
    const tiers = spaceTiers();
    const options = tiers.map((n, i) => ({ value: String(i), label: `${i + 1}. ${n}` }));
    if (init.tier >= tiers.length) options.push({ value: String(init.tier), label: `${init.tier + 1}. Level ${init.tier + 1}` });
    const fields = [
      { name: 'name', label: 'Name', value: init.name || '', attrs: { placeholder: `e.g. ${['4th floor', '401', 'Bedroom 2', 'Closet right'][Math.min(init.tier, 3)]}`, autocomplete: 'off' } },
      { name: 'tier', label: 'Level', type: 'select', value: String(init.tier), options },
    ];
    if (init.pages != null) fields.push({ name: 'pages', label: 'On these pages (numbers or sheet names, e.g. 4, 12-13)', value: init.pages });
    const r = await dialog({ title, html: init.html || '', fields, ok: init.ok || 'Add space' });
    if (!r || !r.name.trim()) return null;
    return { name: r.name.trim(), tier: +r.tier, pages: r.pages };
  }
  function newSpace(page, pts, name, tier) {
    const col = TIER_COLORS[tier % TIER_COLORS.length];
    const a = newMarkup({ type: 'space', page, points: pts, style: { ...clone(state.toolStyles.space || DEFAULT_STYLES.space), stroke: col, fill: col } });
    a.space = { name, tier };
    a.subject = 'Space';
    return a;
  }
  /** After drawing a space's outline: name it and pick its level (the next one down from the space it's in). */
  async function createSpace(d) {
    const pts = d.points;
    const tmp = { type: 'space', page: d.page, points: pts, space: { tier: 99, name: '' } };
    const parents = spacePathAt(d.page, anchorOf(tmp));
    const tier = parents.length ? parents[parents.length - 1].tier + 1 : 0;
    const r = await spaceDialog('New space', { tier, html: parents.length ? `<p class="muted small">Inside: <b>${esc(spaceText(parents))}</b></p>` : '' });
    if (!r) return;
    const a = newSpace(d.page, pts, r.name, r.tier);
    place(a);
    toast(`Space added: ${spaceText(spacePath(a))} — anything drawn in it shows this`, 4500);
  }
  function parsePages(text) {
    const out = new Set();
    for (const tok of String(text || '').split(',').map((x) => x.trim()).filter(Boolean)) {
      const byLabel = state.pages.findIndex((_, i) => pageLabel(i).toLowerCase() === tok.toLowerCase());
      if (byLabel >= 0) { out.add(byLabel); continue; }
      const m = /^(\d+)\s*-\s*(\d+)$/.exec(tok);
      if (m) for (let k = Math.min(+m[1], +m[2]); k <= Math.max(+m[1], +m[2]); k++) out.add(k - 1);
      else if (/^\d+$/.test(tok)) out.add(+tok - 1);
    }
    return [...out].filter((i) => i >= 0 && i < state.pages.length).sort((x, y) => x - y);
  }
  /** A floor (or building) that is the whole sheet — on one or several sheets. */
  async function spaceWholeSheet() {
    if (!state.doc) return toast('Open a PDF first');
    const r = await spaceDialog('Whole sheet as a space', {
      tier: 0, pages: String(state.current + 1), ok: 'Add',
      html: '<p class="muted small">For a floor (or building) that fills the sheet. List more pages to give them the same space — for example the architectural, electrical and plumbing plans of the same floor.</p>',
    });
    if (!r) return;
    const pages = parsePages(r.pages);
    if (!pages.length) return toast('No such page');
    pushUndo();
    for (const pi of pages) {
      const v = state.pages[pi].vp, m = 3;
      state.annots.push(newSpace(pi, [[m, m], [v.width - m, m], [v.width - m, v.height - m], [m, v.height - m]], r.name, r.tier));
    }
    changed();
    toast(`"${r.name}" covers ${pages.length > 1 ? pages.length + ' sheets' : 'the sheet'}`);
  }
  /** Use the outline of a rectangle, polygon, area or cloud as a space. */
  function spaceFromMarkup() {
    const a = selected();
    if (!a) return toast('Select the shape first (a rectangle, polygon, area, cloud, polyline or pen outline), then tap From Markup', 4500);
    let pts = null;
    if (['rect', 'cloud', 'ellipse'].includes(a.type) && a.points[1]) {
      const r = G.rectFrom(a.points[0], a.points[1]);
      pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
    } else if (['polygon', 'area', 'volume', 'polycloud', 'perimeter', 'polyline', 'polylength'].includes(a.type) && a.points.length > 2) {
      pts = a.points.map((q) => [q[0], q[1]]);
      // a polyline drawn back to where it started: don't repeat the corner
      if (pts.length > 3 && G.dist(pts[0], pts[pts.length - 1]) < 8 / state.scale) pts.pop();
    } else if ((a.type === 'pen' || a.type === 'highlight') && a.points.length > 4 && !a.breaks) {
      pts = G.simplify(a.points.map((q) => [q[0], q[1]]), 2 / state.scale);
    }
    if (!pts || pts.length < 3) return toast('Select a polyline, rectangle, polygon, area, cloud or pen outline to make a space from');
    createSpace({ page: a.page, points: pts });
  }
  async function editSpaceLevels() {
    const cur = spaceTiers();
    const r = await dialog({
      title: 'Space levels',
      html: '<p class="muted small">One level per line, top level first — for example Floor, Apartment, Room, Closet. A space drawn inside another one gets the next level down; you can change it.</p>' +
        '<p class="muted small"><b>Location</b> reads the spaces from the level you pick down: <i>Room 401 › Bedroom › Closet</i> reads <b>Room 401 Bedroom Closet</b>. It fills in the location of punch items and the Location column in Excel.</p>',
      fields: [
        { name: 'l', label: 'Levels', type: 'textarea', rows: 6, value: cur.join('\n') },
        { name: 'loc', label: 'Location starts at', type: 'select', value: String(Math.min(locFrom(), cur.length - 1)), options: cur.map((n, i) => ({ value: String(i), label: `${i + 1}. ${n}` })) },
      ],
      ok: 'Save',
    });
    if (!r) return;
    const tiers = r.l.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12);
    if (!tiers.length) return;
    state.spaceTiers = tiers;
    store.set('pe:spaceTiers', tiers);
    state.spaceLocFrom = Math.min(+r.loc || 0, tiers.length - 1);
    store.set('pe:spaceLocFrom', state.spaceLocFrom);
    changed();
  }
  const onSpaceEdge = (a, pt, tol) => {
    const P = a.points, w = ((a.style && +a.style.width) || 1) / 2;
    for (let k = 0; k < P.length; k++) if (G.distToSeg(pt, P[k], P[(k + 1) % P.length]) <= tol + w) return true;
    // or its name
    const fs = (a.style && +a.style.fontSize) || 11, b = G.bbox(P);
    const tw = G.textWidth((a.space && a.space.name) || '', fs, true);
    return pt[0] >= b.x && pt[0] <= b.x + fs * 0.4 + tw + tol && pt[1] >= b.y && pt[1] <= b.y + fs * 1.5 + tol;
  };

  /* Spaces tab: the tree (floor › apartment › room…), how many markups are in each */
  let spacesStale = true;
  function renderSpaces() {
    const body = $('[data-body="spaces"]');
    if (!body || body.hidden) {
      spacesStale = true;
      return;
    }
    spacesStale = false;
    $('#sp-levels').textContent = spaceTiers().join(' › ');
    $('#sp-show').checked = state.showSpaces !== false;
    const spaces = state.annots.filter((a) => a.type === 'space' && a.space);
    if (!spaces.length) {
      $('#sp-tree').innerHTML = '<p class="muted small">No spaces yet. Draw the floor (or use <b>Whole sheet</b>), then the apartments, rooms and closets inside it. Everything drawn inside a space shows its name — like <i>4th floor › 401 › Bedroom 2 › Closet right</i>.</p>';
      return;
    }
    const counts = new Map(), punches = new Map();
    for (const a of state.annots) {
      if (a.type === 'space') continue;
      for (const x of spacePath(a)) {
        counts.set(x.id, (counts.get(x.id) || 0) + 1);
        if (a.punch) punches.set(x.id, (punches.get(x.id) || 0) + 1);
      }
    }
    const kids = new Map();
    const roots = [];
    for (const sp of spaces) {
      const parents = spacePathAt(sp.page, anchorOf(sp), sp).filter((x) => x.tier < sp.space.tier);
      const parent = parents.length ? parents[parents.length - 1].id : null;
      if (parent) {
        if (!kids.has(parent)) kids.set(parent, []);
        kids.get(parent).push(sp);
      } else roots.push(sp);
    }
    const byName = (x, y) => x.page - y.page || x.space.tier - y.space.tier || x.space.name.localeCompare(y.space.name, undefined, { numeric: true });
    const pagesUsed = new Set(spaces.map((x) => x.page));
    let html = '';
    const row = (sp, depth) => {
      const n = counts.get(sp.id) || 0, pn = punches.get(sp.id) || 0;
      html += `<div class="sp-row${sp.id === state.sel ? ' sel' : ''}" data-sp="${esc(sp.id)}" style="--d:${depth}">` +
        `<button type="button" class="sp-del" data-sp-del="${esc(sp.id)}" tabindex="-1" title="Delete this space (the markups inside stay)">Delete</button><div class="sp-slide">` +
        `<span class="sp-dot" style="background:${esc(sp.style.stroke)}"></span><span class="sp-name"><b>${esc(sp.space.name)}</b><span class="muted small">${esc(tierName(sp.space.tier))}${pagesUsed.size > 1 && !depth ? ' · ' + esc(pageLabel(sp.page)) : ''}</span></span>` +
        `<span class="sp-n muted small">${n ? n + ' markup' + (n > 1 ? 's' : '') : ''}${pn ? ` · 📍${pn}` : ''}</span></div></div>`;
      for (const c of (kids.get(sp.id) || []).sort(byName)) row(c, depth + 1);
    };
    roots.sort(byName).forEach((sp) => row(sp, 0));
    $('#sp-tree').innerHTML = html;
  }

  /* ---------------- swipe a space to the left to delete it (like Mail on the iPad) ----------------
   * A short swipe shows Delete; a long one deletes at once. One row open at a time; a tap anywhere closes it. */
  const SP_DEL_W = 84;
  const spSwipe = { cur: null, open: null, until: 0 };
  function spSlide(row, x, anim) {
    const s = row && row.querySelector('.sp-slide');
    if (!s) return;
    row.classList.toggle('swiping', !anim);
    row.classList.toggle('open', x < 0);
    s.style.transform = x ? `translateX(${x}px)` : '';
  }
  function spCloseOpen() {
    const o = spSwipe.open, was = !!(o && o.isConnected);
    spSwipe.open = null;
    if (was) spSlide(o, 0, true);
    return was;
  }
  $('#sp-tree').addEventListener('pointerdown', (e) => {
    const row = e.target.closest('.sp-row');
    if (!row || e.target.closest('.sp-del') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (spSwipe.open && spSwipe.open !== row) spCloseOpen();
    spSwipe.cur = { row, id: e.pointerId, x0: e.clientX, y0: e.clientY, base: spSwipe.open === row ? -SP_DEL_W : 0, dx: 0, on: false };
  });
  $('#sp-tree').addEventListener('pointermove', (e) => {
    const s = spSwipe.cur;
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x0, dy = e.clientY - s.y0;
    if (!s.on) {
      // sideways: a swipe; up or down: the list scrolls
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) spSwipe.cur = null;
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      s.on = true;
      try { s.row.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    e.preventDefault();
    s.dx = dx;
    const x = Math.min(0, s.base + dx);
    spSlide(s.row, x, false);
    s.row.classList.toggle('far', x < -s.row.clientWidth * 0.6);
  });
  const spEnd = (e) => {
    const s = spSwipe.cur;
    if (!s || e.pointerId !== s.id) return;
    spSwipe.cur = null;
    if (!s.on) return;
    spSwipe.until = performance.now() + 450; // not a tap on the row
    s.row.classList.remove('far');
    const x = Math.min(0, s.base + s.dx);
    if (e.type === 'pointerup' && x < -s.row.clientWidth * 0.6) return deleteSpace(s.row.dataset.sp);
    if (x < -SP_DEL_W / 2) {
      spSlide(s.row, -SP_DEL_W, true);
      spSwipe.open = s.row;
    } else {
      spSlide(s.row, 0, true);
      if (spSwipe.open === s.row) spSwipe.open = null;
    }
  };
  $('#sp-tree').addEventListener('pointerup', spEnd);
  $('#sp-tree').addEventListener('pointercancel', spEnd);
  /** Delete a space (one undo step); the markups inside it stay. */
  function deleteSpace(id) {
    const a = state.annots.find((x) => x.id === id && x.type === 'space');
    if (!a) return;
    pushUndo();
    state.annots = state.annots.filter((x) => x !== a);
    if (state.sel === id) state.sel = null;
    spSwipe.open = null;
    changed([a.page]);
    renderSel();
    toastAction(`Deleted ${a.space.name || 'the space'} — the markups inside stay`, 'Undo', () => undo(), 5000);
  }
  $('[data-body="spaces"]').addEventListener('click', (e) => {
    const del = e.target.closest('[data-sp-del]');
    if (del) return deleteSpace(del.dataset.spDel);
    // right after a swipe, or with a row open: just close it
    if (performance.now() < spSwipe.until) return;
    if (spSwipe.open && spCloseOpen()) return;
    const r = e.target.closest('[data-sp]');
    const a = r && state.annots.find((x) => x.id === r.dataset.sp);
    if (!a) return;
    if (state.tool !== 'select') setTool('select');
    if (state.viewMode === 'single' && a.page !== state.current) goToPage(a.page, true);
    select(a.id);
    zoomToMarkup(a);
  });
  function setShowSpaces(on) {
    state.showSpaces = on;
    store.set('pe:showSpaces', on);
    renderAllAnnots();
    renderSpaces();
    updateToggleButtons();
    renderCompletion();
  }
  $('#sp-show').addEventListener('change', (e) => setShowSpaces(e.target.checked));

  /* ---------------- completion matrix: every space × what's in it (grab bars, cabinets…) ----------------
   * One row per space, each of its levels in its own column (Floor | Unit | Room…), then its finishes
   * (floor, wall, base, ceiling) and one column per subject of the markups in it. The same space on several sheets
   * is one row. Done = Bluebeam's own "Completed" review status; a count is one item per point (a point
   * per grab bar…); finishes are checked off on the space itself. */
  const CM_SKIP_TYPES = new Set(['space', 'calibrate', 'punch', 'image', 'attachment', 'viewport', 'legend', 'link']);
  // markups still named after their tool (Pen, Text Box, Length…) are notes and measurements: their columns start hidden
  const CM_QUIET_TYPES = ['pen', 'highlight', 'text', 'callout', 'dimension', 'length', 'polylength', 'perimeter', 'area', 'volume', 'diameter', 'angle', 'line', 'arrow', 'polyline'];
  /** What every room (a space with no spaces inside it) is expected to have. */
  const FINISHES = [['floor', 'Floor finish'], ['wall', 'Wall finish'], ['base', 'Base'], ['ceiling', 'Ceiling']];
  /** A typical code for each, as a hint where you type it. */
  const FIN_EXAMPLE = { floor: 'LVT-1', wall: 'PT-1', base: 'RB-1', ceiling: 'ACT-1' };
  const FIN_NAME = Object.fromEntries(FINISHES);
  const isNA = (v) => /^\s*(n\/?a|none|not applicable)\s*$/i.test(v || '');
  const cm = { filter: '', show: 'all', phase: '', drawer: null, model: null, list: [] };
  const cmSubject = (a) => String(a.subject || G.TYPE_NAMES[a.type] || a.type).trim() || G.TYPE_NAMES[a.type] || a.type;
  const isTracked = (a) => !!a && !CM_SKIP_TYPES.has(a.type) && !!a.points && a.points.length > 0;
  const pointDone = (a, k) => a.status === 'Completed' || !!(a.donePts && a.donePts[k]);
  const cmPct = (d, n) => (!n ? 0 : d >= n ? 100 : Math.min(99, Math.round((d / n) * 100)));
  const cmCmp = (x, y) => String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
  const cmDay = (iso) => {
    const d = iso ? new Date(iso) : null;
    return d && !isNaN(d) ? d.toLocaleDateString() : '';
  };
  /* ---------------- phases: the order the work goes in (Rough-in, Drywall, Finishes…), each item in one ----------------
   * state.phases = { list: [names in order], of: { columnKey: name } } — a column is a subject (grab bars) or a
   * finish column (fin:floor). Saved with the session, with undo, and in the PDF with the item details. */
  state.phases = { list: [], of: {} };
  const NO_PHASE = '~none';
  const phaseList = () => (state.phases && state.phases.list) || [];
  const phaseOf = (key) => (key && state.phases && state.phases.of && state.phases.of[key]) || '';
  const phaseRank = (key) => {
    const i = phaseList().indexOf(phaseOf(key));
    return i < 0 ? 1e9 : i;
  };
  const anyPhase = () => Object.values((state.phases && state.phases.of) || {}).some(Boolean);
  const cleanPhase = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').replace(/^~+/, '').trim().slice(0, 60);
  const phaseMatch = (ph) => !cm.phase || (cm.phase === NO_PHASE ? !ph : ph === cm.phase);
  /** How the matrix orders its item columns: your choice, else by phase once items have phases. */
  const cmSortMode = () => store.get('pe:cmSort', '') || (anyPhase() ? 'phase' : 'name');
  /** Phases as saved (a phase in use that isn't listed goes at the end); null when there are none. */
  function normPhases(p) {
    if (!p || typeof p !== 'object') return null;
    const list = [...new Set((Array.isArray(p.list) ? p.list : []).map(cleanPhase).filter(Boolean))];
    const of = {};
    for (const [k, v] of Object.entries(p.of && typeof p.of === 'object' ? p.of : {})) {
      const name = cleanPhase(v);
      if (!name) continue;
      of[k] = name;
      if (!list.includes(name)) list.push(name);
    }
    return list.length || Object.keys(of).length ? { list, of } : null;
  }
  /** The phase names offered where you type one. */
  function refreshPhaseNames() {
    const dl = $('#phase-names');
    if (dl) dl.innerHTML = phaseList().map((p) => `<option value="${esc(p)}"></option>`).join('');
  }
  /** Put an item in a phase ('' = none), without undo or redrawing. A new name joins the list at the end. */
  function assignPhase(key, name) {
    name = cleanPhase(name);
    const list = phaseList().slice(), of = { ...((state.phases && state.phases.of) || {}) };
    if (name) {
      of[key] = name;
      if (!list.includes(name)) list.push(name);
    } else delete of[key];
    state.phases = { list, of };
    refreshPhaseNames();
  }
  /** Put an item (a column: Grab Bars, Floor finish…) in a phase — one undo step. */
  function setPhase(key, name, label) {
    name = cleanPhase(name);
    if (phaseOf(key) === name) return;
    pushUndo();
    assignPhase(key, name);
    // showing one phase: keep the item in view
    if (cm.phase && !phaseMatch(name)) cm.phase = '';
    changed();
    toast(name ? `${label || key}: ${name}` : `${label || key}: no phase`, 2500);
  }
  /** The list of phases, in order: add, rename (type over it in its place), reorder or remove. */
  async function editPhases() {
    const cur = phaseList();
    const r = await dialog({
      title: 'Phases',
      html: '<p class="muted small">One phase per line, in the order the work happens — for example <i>Rough-in, Drywall, Finishes, Trim-out</i>, or <i>Phase 1, Phase 2</i>. ' +
        'Put each item in a phase from its card: tap the item\'s column heading in the matrix. <b>Sort: by phase</b> groups the columns phase by phase.</p>' +
        '<p class="muted small">Typing over a phase in its place renames it for every item in it. A phase taken off the list leaves its items with no phase.</p>',
      fields: [{ name: 'l', label: 'Phases', type: 'textarea', rows: 7, value: cur.join('\n'), attrs: { placeholder: 'Rough-in\nDrywall\nFinishes\nTrim-out' } }],
      ok: 'Save',
    });
    if (!r) return;
    const next = [...new Set(r.l.split('\n').map(cleanPhase).filter(Boolean))].slice(0, 40);
    const oldSet = new Set(cur), newSet = new Set(next), ren = new Map();
    for (let i = 0; i < Math.min(cur.length, next.length); i++) if (!newSet.has(cur[i]) && !oldSet.has(next[i])) ren.set(cur[i], next[i]);
    const of = {};
    let dropped = 0;
    for (const [k, v] of Object.entries((state.phases && state.phases.of) || {})) {
      const nv = ren.get(v) || v;
      if (newSet.has(nv)) of[k] = nv;
      else dropped++;
    }
    if (JSON.stringify({ list: next, of }) === JSON.stringify({ list: cur, of: (state.phases && state.phases.of) || {} })) return;
    pushUndo();
    state.phases = { list: next, of };
    if (cm.phase && cm.phase !== NO_PHASE && !newSet.has(cm.phase)) cm.phase = ren.get(cm.phase) || '';
    refreshPhaseNames();
    changed();
    toast(`${next.length} phase${next.length === 1 ? '' : 's'}${dropped ? ` — ${dropped} item${dropped > 1 ? 's' : ''} no longer in a phase` : ''}`, 3500);
  }
  /** Consecutive columns of the same phase: { phase, from, span, n, done } */
  function phaseRuns(cols) {
    const runs = [];
    cols.forEach((c, j) => {
      const last = runs[runs.length - 1], ph = c.phase || '';
      if (last && last.phase === ph) {
        last.span++;
        last.n += c.n;
        last.done += c.done;
      } else runs.push({ phase: ph, from: j, span: 1, n: c.n, done: c.done });
    });
    return runs;
  }
  /** The phase picker on an item's card in the matrix. */
  function cmPhasePickHTML(col) {
    const cur = phaseOf(col.key), list = phaseList();
    return `<label class="cm-phpick"><span>Phase</span><select data-phase-of="${esc(col.key)}" data-phase-name="${esc(col.name)}" title="The phase ${esc(col.name)} is in">` +
      `<option value=""${cur ? '' : ' selected'}>No phase</option>` +
      list.map((p) => `<option value="${esc(p)}"${p === cur ? ' selected' : ''}>${esc(p)}</option>`).join('') +
      `<option value="~new">＋ New phase…</option><option value="~edit">${list.length ? 'Edit phases…' : 'Set up phases…'}</option></select></label>`;
  }
  async function pickPhase(sel) {
    const key = sel.dataset.phaseOf, name = sel.dataset.phaseName;
    let v = sel.value;
    if (v === '~edit' || v === '~new') sel.value = phaseOf(key);
    if (v === '~edit') return editPhases();
    if (v === '~new') {
      const r = await dialog({
        title: `${name} — new phase`,
        html: '<p class="muted small">It joins the end of the list of phases (<b>Edit phases…</b> puts them in order).</p>',
        fields: [{ name: 'p', label: 'Phase', value: '', attrs: { placeholder: 'e.g. Rough-in, Phase 2, Trim-out', autocomplete: 'off' } }],
        ok: 'Add',
      });
      if (!r || !cleanPhase(r.p)) return;
      v = r.p;
    }
    setPhase(key, v, name);
  }
  /** The Phase and Sort controls on the matrix's bar. */
  function renderPhaseControls() {
    const list = phaseList(), has = list.length > 0, sel = $('#cm-phase');
    if (cm.phase && cm.phase !== NO_PHASE && !list.includes(cm.phase)) cm.phase = '';
    const opts = [['', has ? 'All phases' : 'Phases']];
    if (has) opts.push(...list.map((p) => [p, p]), [NO_PHASE, 'No phase']);
    opts.push(['~edit', has ? 'Edit phases…' : 'Set up phases…']);
    // rebuilt only when the phases change (an open menu on the iPad isn't reset by a redraw)
    const sig = JSON.stringify(opts);
    if (sel.dataset.sig !== sig) {
      sel.innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
      sel.dataset.sig = sig;
    }
    if (sel.value !== cm.phase) sel.value = cm.phase;
    sel.classList.toggle('on', !!cm.phase);
    const so = $('#cm-sort');
    so.hidden = !has;
    so.value = cmSortMode();
  }
  /** "Phase: Finishes" on an item's line where Bluebeam shows it (typed there, it fills in a missing phase). */
  const linePhases = new Map();

  /** Every markup that can be checked off: each markup, or each point of a count. */
  function trackItems() {
    const out = [];
    for (const a of state.annots) {
      if (!isTracked(a)) continue;
      const subject = cmSubject(a);
      if (a.type === 'count') a.points.forEach((pt, k) => out.push({ a, k, subject, page: a.page, pt, path: spacePathAt(a.page, pt), done: pointDone(a, k) }));
      else out.push({ a, k: -1, subject, page: a.page, pt: anchorOf(a), path: spacePath(a), done: a.status === 'Completed' });
    }
    return out;
  }
  /** When and by whom an item was checked off. */
  function doneInfo(it) {
    if (!it.done) return { when: '', by: '' };
    if (it.fin) return { when: it.at || '', by: it.by || '' };
    const a = it.a;
    if (it.k >= 0 && a.donePts && a.donePts[it.k]) return { when: a.donePts[it.k], by: (a.donePtsBy && a.donePtsBy[it.k]) || '' };
    return { when: a.doneAt || '', by: a.doneBy || '' };
  }
  /** "Sheet A-401" / "Page 3" */
  const sheetText = (i) => {
    const l = pageLabel(i);
    return /^\d+$/.test(l) ? `Page ${l}` : l;
  };
  const cmItemName = (it) => (it.fin ? [FIN_NAME[it.fin], it.value].filter(Boolean).join(' – ') : it.k >= 0 ? `${it.subject} ${it.k + 1}` : [it.subject, it.a.label].filter(Boolean).join(' – '));
  function cmColumns(items) {
    const cols = new Map();
    for (const it of items) {
      const key = it.subject.toLowerCase();
      if (!cols.has(key)) cols.set(key, { key, name: it.subject, n: 0, done: 0 });
      const c = cols.get(key);
      c.n++;
      if (it.done) c.done++;
    }
    // products added in the matrix, before anything is drawn
    for (const [key, t] of Object.entries(state.itemTypes || {})) if (t && t.added && !cols.has(key)) cols.set(key, { key, name: t.name || key, n: 0, done: 0 });
    return [...cols.values()].sort((x, y) => cmCmp(x.name, y.name));
  }
  function cmShown(col, finCodes) {
    const pref = store.get('pe:cmCols', {})[col.key];
    if (pref != null) return !!pref;
    if (col.fin) return true;
    // markups named after a finish (LVT-1 areas) count in that finish's cells, not a column of their own
    if (finCodes && finCodes.has(col.key)) return false;
    return !CM_QUIET_TYPES.some((t) => (G.TYPE_NAMES[t] || '').toLowerCase() === col.key);
  }

  /* spaces by their names: the same room drawn on several sheets is one */
  const spKey = (path) => (path.length ? JSON.stringify(path.map((x) => [x.tier, x.name.trim().toLowerCase()])) : '|none');
  function spaceGroups() {
    const byKey = new Map(), parents = new Set();
    for (const sp of state.annots) {
      if (sp.type !== 'space' || !sp.space || !sp.points || sp.points.length < 3) continue;
      const path = spacePath(sp), k = spKey(path);
      if (!byKey.has(k)) byKey.set(k, { key: k, path, spaces: [] });
      byKey.get(k).spaces.push(sp);
      if (path.length > 1) parents.add(spKey(path.slice(0, -1)));
    }
    return { byKey, parents };
  }
  const finOwn = (spaces, key) => {
    for (const sp of spaces) {
      const f = sp.space && sp.space.fin && sp.space.fin[key];
      if (f && f.v) return f.v;
    }
    return '';
  };
  const finDone = (spaces, key) => {
    for (const sp of spaces) {
      const f = sp.space && sp.space.fin && sp.space.fin[key];
      if (f && f.at) return f;
    }
    return null;
  };
  /** A finish: the space's own, else the nearest space above it that has one (set it once on the apartment). */
  function finValue(sg, path, key) {
    for (let n = path.length; n > 0; n--) {
      const e = sg.byKey.get(spKey(path.slice(0, n)));
      const v = e ? finOwn(e.spaces, key) : '';
      if (v) return { v, from: n === path.length ? '' : path[n - 1].name };
    }
    return { v: '', from: '' };
  }
  /** A space with its copies on other sheets, and whether it's a room (no spaces inside it). */
  function spaceRowOf(a) {
    const sg = spaceGroups();
    const path = spacePath(a), k = spKey(path);
    const e = sg.byKey.get(k) || { path, spaces: [a] };
    return { sg, key: k, path: e.path, spaces: e.spaces, leaf: !sg.parents.has(k) };
  }
  function setFinishValue(spaces, key, v) {
    v = String(v || '').trim();
    if (finOwn(spaces, key) === v) return;
    pushUndo();
    for (const sp of spaces) {
      const f = { ...(sp.space.fin || {}) };
      const c = { ...(f[key] || {}) };
      if (v) c.v = v;
      else delete c.v;
      if (Object.keys(c).length) f[key] = c;
      else delete f[key];
      if (Object.keys(f).length) sp.space.fin = f;
      else delete sp.space.fin;
    }
    changed([...new Set(spaces.map((x) => x.page))]);
  }
  /** Punch pins made from the matrix: for a point of a count ("id:k") or a space's finish ("fin:space:floor"). */
  function cmPins() {
    const m = new Map();
    for (const x of state.annots) {
      if (x.type !== 'punch' || !x.punchOf || !x.punch) continue;
      m.set(x.punchOf.fin ? `fin:${x.punchOf.space}:${x.punchOf.fin}` : x.punchOf.id + ':' + x.punchOf.k, x);
    }
    return m;
  }
  function cmPinOf(it, pins) {
    if (it.fin) {
      for (const sp of it.spaces) {
        const pin = pins.get(`fin:${sp.id}:${it.fin}`);
        if (pin) return pin;
      }
      return null;
    }
    return it.k < 0 ? (it.a.punch ? it.a : null) : pins.get(it.a.id + ':' + it.k) || null;
  }

  /** The rows: every room, plus any space or "not in a space" holding markups directly. */
  function cmModel() {
    const all = trackItems();
    const sg = spaceGroups();
    const finCols = FINISHES.map(([fin, name]) => ({ key: 'fin:' + fin, fin, name, n: 0, done: 0 }));
    const allCols = [...finCols, ...cmColumns(all)];
    // each item's phase; by phase, the columns follow the list of phases (no phase last), A–Z inside each
    for (const c of allCols) c.phase = phaseOf(c.key);
    if (cmSortMode() === 'phase') allCols.sort((x, y) => phaseRank(x.key) - phaseRank(y.key));
    const finCodes = finishCodesInUse();
    const cols = allCols.filter((c) => cmShown(c, finCodes) && phaseMatch(c.phase));
    const shown = new Set(cols.map((c) => c.key));
    // quantities from the drawing, per room and per product (everything drawn, shown or not)
    const roomQty = new Map(), subjQty = new Map(), votes = new Map();
    for (const it of all) {
      const q = markupQty(it.a, it.k);
      it.qty = q;
      if (!q) continue;
      const sk = it.subject.toLowerCase(), rk = spKey(it.path);
      if (!roomQty.has(rk)) roomQty.set(rk, new Map());
      const rq = roomQty.get(rk);
      if (!rq.has(sk)) rq.set(sk, new Map());
      addQ(rq.get(sk), q.unit, q.v);
      if (!subjQty.has(sk)) subjQty.set(sk, { total: new Map(), done: new Map() });
      addQ(subjQty.get(sk).total, q.unit, q.v);
      if (it.done) addQ(subjQty.get(sk).done, q.unit, q.v);
      const v = votes.get(sk) || {};
      v[q.kind] = (v[q.kind] || 0) + 1;
      votes.set(sk, v);
    }
    const kindBySubject = new Map([...votes].map(([k, v]) => [k, Object.entries(v).sort((x, y) => y[1] - x[1])[0][0]]));
    const finKind = new Map(), finInstalled = new Map();
    const rows = new Map();
    const rowFor = (path) => {
      const key = spKey(path);
      let r = rows.get(key);
      if (!r) rows.set(key, (r = { key, path, spaces: [], items: [], cells: new Map(), fin: {}, n: 0, done: 0, page: Infinity, leaf: false }));
      return r;
    };
    const add = (r, it, ck) => {
      it.row = r;
      r.items.push(it);
      r.n++;
      if (it.done) r.done++;
      if (!r.cells.has(ck)) r.cells.set(ck, { n: 0, done: 0, items: [] });
      const c = r.cells.get(ck);
      c.n++;
      if (it.done) c.done++;
      c.items.push(it);
    };
    for (const e of sg.byKey.values()) {
      const r = rowFor(e.path);
      r.spaces = e.spaces;
      r.leaf = !sg.parents.has(e.key);
      for (const sp of e.spaces) r.page = Math.min(r.page, sp.page);
      // finishes: expected in every room; "N/A" means it has none
      for (const [fin] of FINISHES) {
        const { v, from } = finValue(sg, e.path, fin);
        // what's drawn for that finish in this room (LVT-1 areas → its square feet)
        const code = finTypeKey(v), fq = code && roomQty.get(e.key) ? roomQty.get(e.key).get(code) : null;
        r.fin[fin] = { v, from, na: isNA(v), qty: fq || null };
        if (code && !finKind.has(code)) finKind.set(code, fin === 'floor' || fin === 'ceiling' ? 'area' : 'length');
        if (code && fq && r.leaf && finDone(e.spaces, fin)) {
          if (!finInstalled.has(code)) finInstalled.set(code, new Map());
          for (const [u, x] of fq) addQ(finInstalled.get(code), u, x);
        }
        if (!r.leaf || isNA(v) || !shown.has('fin:' + fin)) continue;
        const d = finDone(e.spaces, fin), sp0 = e.spaces[0];
        add(r, { fin, a: sp0, spaces: e.spaces, k: -1, subject: FIN_NAME[fin], value: v, from, page: sp0.page, pt: anchorOf(sp0), path: e.path, done: !!d, at: (d && d.at) || '', by: (d && d.by) || '', qtyMap: fq || null }, 'fin:' + fin);
      }
    }
    for (const it of all) {
      const ck = it.subject.toLowerCase();
      if (!shown.has(ck)) continue;
      const r = rowFor(it.path);
      r.page = Math.min(r.page, it.page);
      add(r, it, ck);
    }
    const allRows = [...rows.values()].filter((r) => (r.spaces.length && r.leaf) || r.items.length);
    const tierCols = [...new Set(allRows.flatMap((r) => r.path.map((x) => x.tier)))].sort((x, y) => x - y);
    if (!tierCols.length) tierCols.push(0);
    const nameAt = (r, t) => {
      const e = r.path.find((x) => x.tier === t);
      return e ? e.name : '';
    };
    const q = cm.filter.trim().toLowerCase();
    const vis = allRows.filter((r) => {
      if (q && !(r.path.length ? r.path.map((x) => x.name).join(' ') : 'not in a space').toLowerCase().includes(q)) return false;
      if (cm.show === 'open') return r.n > r.done;
      if (cm.show === 'done') return r.n > 0 && r.done === r.n;
      return true;
    });
    // grouped by the top level (the floor), each with its own progress
    const gmap = new Map();
    for (const r of vis) {
      const g0 = r.path[0];
      const gk = g0 ? spKey([g0]) : '';
      if (!gmap.has(gk)) gmap.set(gk, { key: gk, name: g0 ? g0.name : '', page: Infinity, rows: [], n: 0, done: 0 });
      const g = gmap.get(gk);
      g.rows.push(r);
      g.page = Math.min(g.page, r.page);
      g.n += r.n;
      g.done += r.done;
    }
    const groups = [...gmap.values()].sort((x, y) => (!x.key) - (!y.key) || x.page - y.page || cmCmp(x.name, y.name));
    const ordered = [];
    for (const g of groups) {
      g.rows.sort((x, y) => {
        for (const t of tierCols) {
          const c = cmCmp(nameAt(x, t), nameAt(y, t));
          if (c) return c;
        }
        return 0;
      });
      for (const r of g.rows) {
        r.i = ordered.length;
        ordered.push(r);
      }
    }
    const colTot = cols.map((c) => {
      let n = 0, done = 0;
      const qTot = new Map(), qDone = new Map();
      for (const r of ordered) {
        const cell = r.cells.get(c.key);
        if (cell) {
          n += cell.n;
          done += cell.done;
          if (!c.fin) {
            for (const it of cell.items) {
              if (!it.qty) continue;
              addQ(qTot, it.qty.unit, it.qty.v);
              if (it.done) addQ(qDone, it.qty.unit, it.qty.v);
            }
          }
        }
      }
      return { ...c, n, done, qTot, qDone };
    });
    const total = colTot.reduce((t, c) => t + c.n, 0), done = colTot.reduce((t, c) => t + c.done, 0);
    const M = { cols: colTot, allCols, rows: ordered, allRows, groups, tierCols, nameAt, total, done, items: all, hasSpaces: sg.byKey.size > 0, finCodes, kindBySubject, finKind, finInstalled, subjQty, roomQty };
    for (const c of colTot) c.kind = c.fin ? '' : measureOf(c.key, M);
    return M;
  }

  /* ---------------- item details: specification, submittal, approval, RFI, delivery ----------------
   * Kept per item (a subject such as Cabinets, or a finish such as LVT-1) for every one of them, and on a
   * single markup where it differs (say, one apartment's cabinets arriving later). In the PDF they're the
   * last line of the markup's comment, so Bluebeam shows them, and changes made there come back. */
  const DETAIL_FIELDS = [
    ['spec', 'Specification', 'Spec'], ['sub', 'Submittal #', 'Submittal'], ['appr', 'Approval', 'Approval'], ['rfi', 'RFI #', 'RFI'],
    ['ordered', 'Ordered', 'Ordered'], ['onsite', 'Arrived on site', 'On site'], ['notes', 'Notes', 'Notes'],
  ];
  const DATE_FIELDS = new Set(['ordered', 'onsite']);
  const APPROVALS = ['Not submitted', 'Submitted', 'Approved', 'Approved as noted', 'Revise & resubmit', 'Rejected'];
  const APPR_COLOR = { 'Not submitted': '#78838f', Submitted: '#1f6feb', Approved: '#2e7d32', 'Approved as noted': '#558b2f', 'Revise & resubmit': '#e65100', Rejected: '#c62828' };
  const APPR_SHORT = { 'Approved as noted': 'As noted', 'Revise & resubmit': 'Revise' };
  const markupTypeKey = (a) => cmSubject(a).toLowerCase();
  const finTypeKey = (v) => (v && !isNA(v) ? String(v).trim().toLowerCase() : null);
  const typeKeyOf = (it) => (it.fin ? finTypeKey(it.value) : it.subject.toLowerCase());
  const typeDetails = (key) => (key && state.itemTypes && state.itemTypes[key]) || {};
  /** Markups that can hold details (not text boxes: in the PDF their comment is the text you see). */
  const holdsDetails = (a) => isTracked(a) && a.type !== 'text' && a.type !== 'callout';
  /** What applies to a markup: its item's details, with anything set on the markup itself on top. */
  function detailsOf(a) {
    const d = { ...typeDetails(markupTypeKey(a)) };
    if (a.item) for (const [f] of DETAIL_FIELDS) if (a.item[f]) d[f] = a.item[f];
    return d;
  }
  const itemDetails = (it) => (it.fin ? typeDetails(typeKeyOf(it)) : detailsOf(it.a));
  const hasDetails = (d) => !!d && DETAIL_FIELDS.some(([f]) => d[f]);
  const ymdDate = (ymd) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  };
  const dayOf = (ymd) => {
    const d = ymdDate(ymd);
    return d ? d.toLocaleDateString() : ymd || '';
  };
  const shortDay = (ymd) => {
    const d = ymdDate(ymd);
    return d ? d.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }) : ymd || '';
  };
  const todayYMD = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  /** "Spec: … · Submittal: 10 28 00-001 · Approval: Approved · RFI: 45 · On site: 2026-12-03" — what Bluebeam shows. */
  /** A value as it reads on that one line (line breaks and " · " flattened). */
  const lineValue = (v) => String(v == null ? '' : v).replace(/\s*\r?\n\s*/g, '; ').replace(/\s+·\s+/g, ', ').trim();
  function detailsLine(d) {
    return DETAIL_FIELDS.filter(([f]) => d && d[f]).map(([f, , short]) => `${short}: ${lineValue(d[f])}`).join(' · ');
  }
  const markupDetailsLine = (a) => {
    if (!holdsDetails(a)) return '';
    const ph = phaseOf(markupTypeKey(a));
    return [ph ? `Phase: ${lineValue(ph)}` : '', detailsLine(detailsOf(a))].filter(Boolean).join(' · ');
  };
  /** The same line read back from a comment (as PDFSmith writes it, or typed in Bluebeam). */
  function parseDetailsLine(contents) {
    const lines = String(contents || '').replace(/\r\n?/g, '\n').split('\n');
    const last = lines[lines.length - 1].trim();
    if (!last) return null;
    const names = new Map(DETAIL_FIELDS.map(([f, , short]) => [short.toLowerCase(), f]));
    [['specification', 'spec'], ['submittal #', 'sub'], ['rfi #', 'rfi'], ['arrived on site', 'onsite'], ['arrived', 'onsite'], ['phase', 'phase']].forEach(([k, f]) => names.set(k, f));
    const fields = {};
    for (const part of last.split(' · ')) {
      const m = /^([A-Za-z #]+?):\s*(.*)$/.exec(part.trim());
      const f = m && names.get(m[1].trim().toLowerCase());
      if (!f) return null;
      let v = m[2].trim();
      if (f === 'appr') v = APPROVALS.find((x) => x.toLowerCase() === v.toLowerCase()) || v;
      if (DATE_FIELDS.has(f)) {
        const us = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(v);
        if (us) v = `${us[3].length === 2 ? '20' + us[3] : us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
      }
      if (v) fields[f] = v;
    }
    return Object.keys(fields).length ? { fields, line: last, rest: lines.slice(0, -1).join('\n') } : null;
  }
  /** Details read from a markup's comment: whatever differs from its item's becomes the markup's own. */
  function detailsFromLine(a, fields) {
    const t = typeDetails(markupTypeKey(a)), own = {};
    for (const [f] of DETAIL_FIELDS) if (fields[f] && lineValue(fields[f]) !== lineValue(t[f])) own[f] = fields[f];
    if (Object.keys(own).length) a.item = own;
    else delete a.item;
  }
  const META_FIELDS = ['name', 'measure', 'color', 'added', 'style'];
  const metaOf = (o) => {
    const out = {};
    for (const f of META_FIELDS) if (o && o[f] != null && o[f] !== '') out[f] = o[f];
    return out;
  };
  const cleanDetails = (r) => {
    const out = {};
    for (const [f] of DETAIL_FIELDS) {
      const v = String(r && r[f] != null ? r[f] : '').trim();
      if (v) out[f] = v;
    }
    return out;
  };
  /** An item's details (and name, measure, color, style). undo: false when the caller made the undo step. Changed? */
  function setTypeDetails(key, d, undo) {
    const cur = typeDetails(key);
    const next = { ...metaOf(cur), ...metaOf(d), ...cleanDetails(d) };
    if (JSON.stringify(next) === JSON.stringify({ ...metaOf(cur), ...cleanDetails(cur) })) return false;
    if (undo !== false) pushUndo();
    const all = { ...(state.itemTypes || {}) };
    if (Object.keys(next).length) all[key] = next;
    else delete all[key];
    state.itemTypes = all;
    changed();
    return true;
  }
  /** The Phase box in an item's dialogs: pick one of the phases or type a new one. */
  const phaseField = (v) => ({
    name: 'phase', label: 'Phase', value: v || '',
    attrs: { list: 'phase-names', autocomplete: 'off', placeholder: phaseList().length ? `e.g. ${phaseList().slice(0, 3).join(', ')}` : 'e.g. Rough-in, Drywall, Finishes (optional)' },
  });
  /** Details and phase from a dialog: one undo step. */
  function setTypeAndPhase(key, d, phase) {
    const ph = cleanPhase(phase);
    if (ph === phaseOf(key)) return setTypeDetails(key, d);
    pushUndo();
    assignPhase(key, ph);
    if (cm.phase && !phaseMatch(ph)) cm.phase = '';
    if (!setTypeDetails(key, d, false)) changed();
    return true;
  }
  function setOwnDetails(a, d) {
    const next = cleanDetails(d);
    if (JSON.stringify(next) === JSON.stringify(cleanDetails(a.item))) return;
    pushUndo();
    if (Object.keys(next).length) a.item = next;
    else delete a.item;
    changed([a.page]);
  }
  function detailFields(cur, base, finish) {
    const ph = (f, ex) => (base && base[f] ? `${base[f]} (for all)` : ex);
    return [
      { name: 'spec', label: 'Specification / description', type: 'textarea', rows: 3, value: cur.spec || '', attrs: { placeholder: ph('spec', finish ? 'e.g. Shaw Floorte Pro 5, Weathered Oak, 7" x 48" planks' : 'e.g. Bobrick B-6806, 36" stainless, peened grip') } },
      { name: 'sub', label: 'Submittal #', value: cur.sub || '', attrs: { placeholder: ph('sub', 'e.g. 10 28 00-001'), autocomplete: 'off' } },
      { name: 'appr', label: 'Approval', type: 'select', value: cur.appr || '', options: [{ value: '', label: base && base.appr ? `Same as all (${base.appr})` : '—' }, ...APPROVALS.map((v) => ({ value: v, label: v }))] },
      { name: 'rfi', label: 'RFI #', value: cur.rfi || '', attrs: { placeholder: ph('rfi', 'e.g. 045'), autocomplete: 'off' } },
      { name: 'ordered', label: 'Ordered', type: 'date', value: cur.ordered || '' },
      { name: 'onsite', label: 'Arrived on site', type: 'date', value: cur.onsite || '' },
      { name: 'notes', label: 'Notes', type: 'textarea', rows: 2, value: cur.notes || '', attrs: { placeholder: ph('notes', 'Supplier, lead time, delivery ticket…') } },
    ];
  }
  /** Details for every one of an item (Cabinets, LVT-1…). */
  async function editTypeDetails(key, name) {
    const fin = key.startsWith('fin:') || !!(cm.model && cm.model.finCodes.has(key));
    const r = await dialog({
      title: `${name} — details`,
      html: key.startsWith('fin:') || (cm.model && cm.model.finCodes.has(key))
        ? (() => {
          // a finish: where it's used, and how many of those rooms are done
          const rooms = (cm.model ? cm.model.allRows : []).filter((r) => Object.values(r.fin || {}).some((f) => finTypeKey(f.v) === key));
          const where = rooms.map((r) => pathText(r.path.slice(1)) || pathText(r.path)).slice(0, 6).join(', ');
          return `<p class="muted small">The finish <b>${esc(name)}</b> wherever it's used${rooms.length ? ` — ${rooms.length} room${rooms.length > 1 ? 's' : ''}: ${esc(where)}${rooms.length > 6 ? '…' : ''}` : ''}. Each room's ${esc(name)} is still checked off in that room.</p>`;
        })()
        : `<p class="muted small">For every ${esc(name)}. One that differs (say, arriving later) can have its own: select it on the drawing and use <b>Just this one…</b> in Properties.</p>`,
      fields: [
        { name: 'measure', label: 'Quantity from the drawing', type: 'select', value: typeDetails(key).measure || measureOf(key, cm.model) || '', options: [{ value: '', label: '—' }, ...Object.entries(MEASURES).map(([k, m]) => ({ value: k, label: m.label })), { value: 'none', label: 'None — just check it off' }] },
        // a finish code (LVT-1) is in its finish column's phase
        ...(fin ? [] : [phaseField(phaseOf(key))]),
        ...detailFields(typeDetails(key), null, fin),
      ],
      ok: 'Save',
      focus: false,
    });
    if (!r) return;
    if (fin) setTypeDetails(key, r);
    else setTypeAndPhase(key, r, r.phase);
  }
  /** Details for one markup, only where it differs from its item's. */
  async function editOwnDetails(a) {
    const name = cmSubject(a), base = typeDetails(markupTypeKey(a));
    const r = await dialog({
      title: `This ${name} — details`,
      html: `<p class="muted small">Only where this one differs from every ${esc(name)}${hasDetails(base) ? ` (${esc(factsText(base) || base.spec || '')})` : ''}. Leave a box empty to use the item's.</p>`,
      fields: detailFields(a.item || {}, base),
      ok: 'Save',
      focus: false,
    });
    if (r) setOwnDetails(a, r);
  }
  /** "Submittal 10 28 00-001 · Approved · RFI 45 · On site 12/3/2026" */
  function factsText(d) {
    return [d.sub ? `Submittal ${d.sub}` : '', d.appr || '', d.rfi ? `RFI ${d.rfi}` : '', d.ordered ? `Ordered ${dayOf(d.ordered)}` : '', d.onsite ? `On site ${dayOf(d.onsite)}` : ''].filter(Boolean).join(' · ');
  }
  /** Approval and delivery at a glance. */
  function typeChips(d, long) {
    const out = [];
    if (d.appr) out.push(`<span class="appr" style="--ap:${APPR_COLOR[d.appr] || '#78838f'}" title="${esc(['Submittal', d.sub, '—', d.appr].filter(Boolean).join(' '))}">${esc(long ? d.appr : APPR_SHORT[d.appr] || d.appr)}</span>`);
    if (d.onsite) out.push(`<span class="dchip onsite" title="Arrived on site ${esc(dayOf(d.onsite))}">📦 ${esc(long ? dayOf(d.onsite) : shortDay(d.onsite))}</span>`);
    else if (d.ordered) out.push(`<span class="dchip" title="Ordered ${esc(dayOf(d.ordered))}">Ordered ${esc(long ? dayOf(d.ordered) : shortDay(d.ordered))}</span>`);
    return out.length ? `<span class="cm-tchips">${out.join('')}</span>` : '';
  }
  function detailsBody(d) {
    const rows = [];
    if (d.spec) rows.push(`<div class="dt-spec">${esc(d.spec)}</div>`);
    const facts = [d.sub ? `Submittal <b>${esc(d.sub)}</b>` : '', d.rfi ? `RFI <b>${esc(d.rfi)}</b>` : '', d.ordered ? `Ordered ${esc(dayOf(d.ordered))}` : '', d.onsite ? `On site <b>${esc(dayOf(d.onsite))}</b>` : ''].filter(Boolean);
    if (facts.length) rows.push(`<div class="dt-facts">${facts.join(' · ')}</div>`);
    if (d.notes) rows.push(`<div class="dt-notes">${esc(d.notes)}</div>`);
    return rows.join('');
  }
  /** The card at the top of the matrix list: an item's details and quantity; Edit, Arrived today, Mark up. */
  function detailsCard(key, name, d, roomKey) {
    const empty = !hasDetails(d), M = cm.model;
    const kind = measureOf(key, M);
    const sq = M && M.subjQty.get(key);
    const inst = M && (M.finCodes.has(key) ? M.finInstalled.get(key) : sq && sq.done);
    const qty = sq && sq.total.size
      ? `<div class="dt-qty">📐 <b>${esc(fmtQ(sq.total))}</b> drawn${inst && inst.size ? ` · ${esc(fmtQ(inst))} installed` : ''}</div>`
      : kind ? `<div class="dt-qty muted">📐 ${esc(MEASURES[kind].label)} — nothing drawn yet</div>` : '';
    const room = roomKey ? ` data-mk-room="${esc(roomKey)}"` : '';
    const mk = kind
      ? MEASURES[kind].tools.map(([tool, label]) => `<button type="button" class="btn small mk" data-mk="${tool}" data-mk-key="${esc(key)}" data-mk-name="${esc(name)}"${room} title="Mark up ${esc(name)} on the plan: what you draw is its quantity">${label}</button>`).join('')
      : `<button type="button" class="btn small mk" data-mk="?" data-mk-key="${esc(key)}" data-mk-name="${esc(name)}"${room}>📐 Mark up…</button>`;
    return '<div class="cm-det">' +
      `<div class="cm-det-head">${styleSwatch(key)}<b>${esc(name)}</b>${typeChips(d, true)}</div>` +
      (empty ? '<div class="muted small">No details yet: specification, submittal and approval, RFI, ordered, arrived on site.</div>' : detailsBody(d)) + qty +
      `<div class="row gap cm-det-acts">${mk}<button type="button" class="btn small" data-det-edit="${esc(key)}" data-det-name="${esc(name)}">${empty ? 'Add details…' : 'Edit details…'}</button>` +
      `<button type="button" class="btn small" data-style-edit="${esc(key)}" data-det-name="${esc(name)}" title="Color, fill, line weight and style for every ${esc(name)}">${styleSwatch(key) || '🎨'} Style…</button>` +
      (kind ? `<button type="button" class="btn small" data-vis="${esc(key)}">${materialShown(key) ? '👁 Shown' : '🚫 Hidden'}</button>` : '') +
      (d.onsite ? '' : `<button type="button" class="btn small" data-det-today="${esc(key)}" title="Every ${esc(name)} arrived on site today">📦 Arrived today</button>`) + '</div></div>';
  }
  const DETAIL_COLS = (S) => [
    { header: 'Specification', width: 34, style: S.wrap }, { header: 'Submittal #', width: 14, style: S.top }, { header: 'Approval', width: 17, style: S.top },
    { header: 'RFI #', width: 10, style: S.top }, { header: 'Ordered', width: 11, style: S.dateTop }, { header: 'Arrived on site', width: 13, style: S.dateTop },
    { header: 'Notes', width: 30, style: S.wrap },
  ];
  const apprStyle = (v) => {
    const S = PE.xlsx.ST;
    return v === 'Approved' || v === 'Approved as noted' ? S.stClosed : v === 'Submitted' || v === 'Revise & resubmit' ? S.stReady : v === 'Rejected' ? S.stOpen : null;
  };
  /* ---------------- quantities from the drawing: counts (EA), areas (SF), lengths (LF) ---------------- */
  const MEASURES = {
    count: { label: 'Count (EA)', tools: [['count', '✚ Count']] },
    area: { label: 'Area (SF)', tools: [['area', '⬠ Area'], ['arearect', '▭ Rectangle']] },
    length: { label: 'Length (LF)', tools: [['polylength', '〰 Polylength'], ['length', '⟋ Length']] },
  };
  const TOOL_MEASURE = { count: 'count', area: 'area', arearect: 'area', volume: 'area', length: 'length', polylength: 'length', perimeter: 'length' };
  const ITEM_COLORS = ['#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a', '#00838f', '#c62828', '#5d4037', '#ad1457', '#558b2f', '#283593', '#f9a825', '#00695c'];
  const colorFor = (key) => {
    let h = 0;
    for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return ITEM_COLORS[h % ITEM_COLORS.length];
  };
  const unitLabel = (kind, unit) => (kind === 'count' ? 'EA' : unit === 'ft' ? (kind === 'area' ? 'SF' : 'LF') : kind === 'area' ? (G.UNITS[unit] || {}).area || 'sq' : (G.UNITS[unit] || {}).label || unit);
  /** A markup's quantity at its sheet's scale — a count's points, an area's square feet, a length's feet. k: one point of a count. */
  function markupQty(a, k) {
    if (a.type === 'count') return { kind: 'count', v: k >= 0 ? 1 : a.points.length, unit: 'EA' };
    const kind = TOOL_MEASURE[a.type];
    if (kind !== 'area' && kind !== 'length') return null;
    const m = G.measure(a, scaleFor(a.page, a));
    if (!m) return null;
    const v = kind === 'area' ? m.raw.area : m.raw.length;
    return isFinite(v) ? { kind, v, unit: unitLabel(kind, m.unit) } : null;
  }
  const addQ = (map, unit, v) => map.set(unit, (map.get(unit) || 0) + v);
  const fmtNum = (v, unit) => v.toLocaleString(undefined, { maximumFractionDigits: unit === 'EA' || unit === 'SF' || /²|sq/.test(unit) ? 0 : 1 });
  /** "1,250 SF" (several units: "1,250 SF + 12 m²") */
  const fmtQ = (map) => (map ? [...map].filter(([, v]) => v > 0).map(([u, v]) => `${fmtNum(v, u)} ${u}`).join(' + ') : '');
  const firstQ = (map) => (map && map.size ? [...map].sort((x, y) => y[1] - x[1])[0] : null);
  /** Everything drawn for a product, wherever it is. */
  function productTotal(key) {
    const tot = new Map();
    for (const x of state.annots) {
      if (!isTracked(x) || cmSubject(x).toLowerCase() !== key) continue;
      const q = markupQty(x, -1);
      if (q) addQ(tot, q.unit, q.v);
    }
    return tot;
  }
  /** How a product is measured: as set on it, else from what's drawn, else from the finish it is. */
  function measureOf(key, M) {
    const t = typeDetails(key);
    if (t.measure) return t.measure === 'none' ? '' : t.measure;
    return (M && (M.kindBySubject.get(key) || M.finKind.get(key))) || '';
  }
  /** Finish codes in use in the rooms (LVT-1, PT-1…). */
  function finishCodesInUse() {
    const set = new Set();
    for (const a of state.annots) {
      if (a.type !== 'space' || !a.space || !a.space.fin) continue;
      for (const [fin] of FINISHES) {
        const k = finTypeKey(a.space.fin[fin] && a.space.fin[fin].v);
        if (k) set.add(k);
      }
    }
    return set;
  }

  /** For Excel: specification … notes. */
  const detailCells = (d) => [d.spec || '', d.sub || '', d.appr || '', d.rfi || '', ymdDate(d.ordered) || d.ordered || null, ymdDate(d.onsite) || d.onsite || null, d.notes || ''];

  /** The scale of a sheet is set (not the 1:1 it starts at). */
  const scaleSet = (page) => {
    const sc = scaleFor(page);
    return !(sc.unit === G.DEFAULT_SCALE.unit && Math.abs(sc.unitsPerPt - G.DEFAULT_SCALE.unitsPerPt) < 1e-12);
  };
  /** Square and linear feet need the sheet's scale: pick it, or calibrate on a known dimension. */
  async function askScale(page, name) {
    const presets = G.SCALE_PRESETS;
    const quarter = Math.max(1, presets.findIndex((x) => x.name === '1/4" = 1\'-0"'));
    const r = await dialog({
      title: 'Set the scale first',
      html: `<p class="muted small"><b>${esc(name)}</b> is measured in square or linear feet, so this sheet needs its drawing scale — it's at actual size (1:1) now. Pick the scale printed on the sheet, or calibrate on a dimension you know.</p>`,
      fields: [
        { name: 'sc', label: 'Scale', type: 'select', value: String(quarter), options: [...presets.map((x, i) => ({ value: String(i), label: x.name })).slice(1), { value: 'cal', label: 'Calibrate on the drawing…' }] },
        { name: 'all', label: 'All pages', type: 'checkbox', value: true },
      ],
      ok: 'Continue',
    });
    if (!r) return false;
    if (r.sc === 'cal') return 'calibrate';
    const x = presets[+r.sc];
    const sc = { name: x.name, unitsPerPt: x.unitsPerPt, unit: x.unit };
    pushUndo();
    if (r.all) state.scales = { all: sc, pages: {} };
    else state.scales.pages[page] = sc;
    state.annots.forEach((a) => (r.all || a.page === page) && delete a.importedText);
    changed();
    toast(`Scale: ${sc.name}${r.all ? ' (all pages)' : ''}`);
    return true;
  }
  const presetScale = (k) => {
    const x = G.SCALE_PRESETS[k] || G.SCALE_PRESETS[0];
    return { name: x.name, unitsPerPt: x.unitsPerPt, unit: x.unit };
  };
  const QUARTER = Math.max(1, G.SCALE_PRESETS.findIndex((x) => x.name === '1/4" = 1\'-0"'));
  /** A viewport drawn: its name and scale (one from the list, or calibrate on a dimension inside it). */
  async function createViewport(d) {
    const r0 = G.rectFrom(d.points[0], d.points[1] || d.points[0]);
    if (r0.w * state.scale < 12 || r0.h * state.scale < 12) return toast('Drag a box around the detail');
    const n = state.annots.filter((x) => x.type === 'viewport').length + 1;
    const ps = pageScale(d.page);
    const k = scaleSet(d.page) ? G.SCALE_PRESETS.findIndex((p) => p.unit === ps.unit && Math.abs(p.unitsPerPt - ps.unitsPerPt) / p.unitsPerPt < 1e-6) : QUARTER;
    const r = await dialog({
      title: 'New viewport',
      html: '<p class="muted small">A detail drawn at its own scale. Measurements you start inside this box use its scale; the rest of the sheet keeps the sheet\'s scale.</p>',
      fields: [
        { name: 'name', label: 'Name', value: `Viewport ${n}`, attrs: { autocomplete: 'off', placeholder: 'e.g. Detail 3, Enlarged plan' } },
        { name: 'sc', label: 'Scale', type: 'select', value: String(k >= 0 ? k : QUARTER), options: [...G.SCALE_PRESETS.map((x, j) => ({ value: String(j), label: x.name })), { value: 'cal', label: 'Calibrate on a dimension inside it…' }] },
      ],
      ok: 'Add viewport',
    });
    if (!r) return;
    const name = String(r.name || '').trim() || `Viewport ${n}`;
    const a = newMarkup({ ...d, type: 'viewport', points: [[r0.x, r0.y], [r0.x + r0.w, r0.y + r0.h]] });
    a.subject = 'Viewport';
    a.vp = { name, scale: r.sc === 'cal' ? { ...ps, name: ps.name || scaleName(ps) } : presetScale(+r.sc) };
    commit(a);
    const next = state.afterViewport;
    state.afterViewport = null;
    if (r.sc === 'cal') {
      setTool('calibrate');
      state.calibrateIn = a.id;
      if (next) state.afterCalibrate = next;
      setHint(`Calibrate ${name}: drag along a dimension you know inside it`);
      return;
    }
    toast(`${name}: ${a.vp.scale.name} — measurements you start inside it use this scale`, 4000);
    if (next) return next();
    afterPlace(a);
  }
  /** About to measure where there's no scale: a sheet that isn't scaled, outside its viewports — not asked yet. */
  function needsScaleAt(i, p) {
    if (!store.get('pe:askScale', true) || state.scaleAsking || $('#dlg').open) return false;
    if (!state.scaleAsked) state.scaleAsked = new Set();
    if (state.scaleAsked.has(i) || scaleSet(i)) return false;
    // inside a viewport, its scale; on a sheet with viewports, only measuring outside them asks
    return !(p ? viewportAt(i, p) : viewportsOn(i).length);
  }
  /** Like Bluebeam: measuring on a sheet with no scale asks for one — from the list, calibrate, or viewports. */
  async function askMeasureScale(page, tool) {
    state.scaleAsking = true;
    if (!state.scaleAsked) state.scaleAsked = new Set();
    state.scaleAsked.add(page);
    try {
      const anyScaled = state.pages.some((_, k) => scaleSet(k));
      const r = await dialog({
        title: 'Set the scale',
        html: `<p class="muted small">Page <b>${esc(pageLabel(page))}</b> isn't scaled yet, so measurements would come out at their size on paper. Pick the scale printed on the sheet, or calibrate on a dimension you know.</p>` +
          '<p class="muted small">Details drawn at other scales on this sheet? Choose <b>Viewports</b> and draw a box around each one — what you measure inside it uses its scale.</p>',
        fields: [
          { name: 'sc', label: 'Scale', type: 'select', value: String(QUARTER), options: [
            ...G.SCALE_PRESETS.map((x, k) => ({ value: String(k), label: k ? x.name : 'Actual size (1:1) — measure on paper' })),
            { value: 'cal', label: 'Calibrate on the drawing…' },
            { value: 'vp', label: 'Viewports: a box around each detail…' },
          ] },
          { name: 'all', label: 'All pages', type: 'checkbox', value: !anyScaled },
          { name: 'stop', label: "Don't ask again", type: 'checkbox', value: false },
        ],
        ok: 'Continue',
        cancel: 'Not now',
      });
      if (!r) return;
      if (r.stop) {
        store.set('pe:askScale', false);
        toast('OK — to be asked again: ⋯ menu → Ask for the scale when measuring', 5000);
      }
      if (r.sc === 'cal') {
        setTool('calibrate');
        state.afterCalibrate = () => setTool(tool);
        setHint('Calibrate: drag along a dimension you know — then measure');
        return;
      }
      if (r.sc === 'vp') {
        setTool('viewport');
        state.afterViewport = () => setTool(tool);
        return;
      }
      const sc = presetScale(+r.sc);
      pushUndo();
      if (r.all) state.scales = { all: sc, pages: {} };
      else state.scales.pages[page] = sc;
      state.annots.forEach((a) => (r.all || a.page === page) && delete a.importedText);
      changed();
      toast(`Scale: ${sc.name}${r.all ? ' (all pages)' : ` (page ${pageLabel(page)})`} — go ahead and measure`, 3500);
    } finally {
      state.scaleAsking = false;
    }
  }
  /** Mark up an item on the plan: its measuring tool, its name and color on what you draw; from a room, there. */
  async function markupItem(key, name, tool, roomKey) {
    const t0 = typeDetails(key);
    if (tool === '?') {
      const r = await dialog({
        title: `Mark up ${name}`,
        fields: [{ name: 'm', label: 'Quantity from the drawing', type: 'select', value: 'area', options: Object.entries(MEASURES).map(([k, m]) => ({ value: k, label: m.label })) }],
        ok: 'Continue',
      });
      if (!r) return;
      tool = MEASURES[r.m].tools[0][0];
    }
    const row = roomKey && cm.model ? cm.model.allRows.find((r) => r.key === roomKey) : null;
    const sp = row && row.spaces[0];
    const page = sp ? sp.page : state.current;
    if (tool !== 'count' && !scaleSet(page) && !(sp && viewportAt(page, G.centroid(sp.points)))) {
      const ok = await askScale(page, name);
      if (!ok) return;
      if (ok === 'calibrate') {
        closeCompletion(true);
        // the whole sheet, to find a dimension you know
        if (sp && state.viewMode === 'single' && sp.page !== state.current) goToPage(sp.page, true);
        setZoom('fit-width');
        if (sp) zoomToMarkup(sp);
        setTool('calibrate');
        state.afterCalibrate = () => markupItem(key, name, tool, roomKey);
        setHint(`Calibrate: drag along a dimension you know — then you'll mark up ${name}`);
        return;
      }
    }
    // how it's measured, and its own color, are kept with the item
    const meta = { name: t0.name || name, measure: t0.measure || TOOL_MEASURE[tool], color: t0.color || colorFor(key) };
    if (meta.name !== t0.name || meta.measure !== t0.measure || meta.color !== t0.color) setTypeDetails(key, { ...t0, ...meta });
    closeCompletion(true);
    if (sp) fitToMarkup(sp);
    // its own style when it has one (set in the matrix), else the tool's in its color
    const style = { ...clone(state.toolStyles[tool] || DEFAULT_STYLES[tool]), stroke: meta.color };
    if (tool !== 'length' && tool !== 'polylength') Object.assign(style, { fill: meta.color, fillOpacity: tool === 'count' ? 0.35 : 0.2 });
    if (t0.style) Object.assign(style, t0.style);
    setTool(tool);
    state.preset = { name: meta.name, tool, subject: meta.name, label: '', style, item: key };
    if (row && row.path.length) Object.assign(state.preset, { room: row.key, roomPath: row.path });
    setHint(`${meta.name}${row && row.path.length ? ' in ' + roomLabel(row.path) : ''}: ${toolHint(tool)}`);
    updateItemBar();
    renderAllAnnots(); // its markups show while you draw it
  }
  /** While marking up an item: its name, how much is drawn, the scale — and Back to Completion. */
  function updateItemBar() {
    const el = $('#cm-back-item');
    if (!el) return;
    const p = state.preset && state.preset.item ? state.preset : null;
    el.hidden = !p;
    if (!p) return;
    const tot = productTotal(p.item);
    const sc = scaleFor(state.current);
    let room;
    if (state.pickRoom === true) room = '<button type="button" class="btn small cbi-pick picking" data-action="item-pick-room" title="Tap a room on the plan (tap here to stop)">📍 Tap a room…</button>';
    else if (p.room) {
      const q = roomQty(p.item, p.room), on = !!(state.showIn && state.showIn[p.room]);
      room = `<button type="button" class="btn small cbi-pick" data-action="item-pick-room" title="${esc(spaceText(p.roomPath))} — tap to pick another room">📍 <span class="cbi-rn">${esc(roomLabel(p.roomPath))}</span>${q.size ? ` · ${esc(fmtQ(q))}` : ''}</button>` +
        `<button type="button" class="btn small cbi-show${on ? ' on' : ''}" data-action="item-show-here" aria-pressed="${on}" title="${on ? 'Everything marked up in this room is shown — tap to hide what\'s hidden elsewhere' : 'Show everything already marked up in this room'}">👁 What's here</button>`;
    } else room = `<button type="button" class="btn small cbi-pick" data-action="item-pick-room" title="Tap the room you'll mark up in">📍 Pick room</button>`;
    el.innerHTML = `<i class="cm-sw" style="background:${esc(p.style.stroke)}"></i><span class="cbi-text"><b>${esc(p.subject)}</b>${tot.size ? ` · ${esc(fmtQ(tot))}` : ''}` +
      (p.tool !== 'count' ? ` · <span class="muted">${esc(sc.name || scaleName(sc))}</span>` : '') + '</span>' +
      `<span class="cbi-room">${room}</span>` +
      '<button type="button" class="btn small" data-action="item-mark-done" title="Stop marking up this item">✓ Done</button>';
    $('#cm-back').hidden = false;
  }
  /** After each markup of the item: what it added, and the total. */
  function noteItemQty(a) {
    const p = state.preset;
    if (!p || !p.item || !a || cmSubject(a).toLowerCase() !== p.item) return;
    const q = markupQty(a, -1);
    // where it counts: its room (a count's points: their room, or how many rooms)
    const rooms = new Set((a.type === 'count' ? a.points.map((pt) => spacePathAt(a.page, pt)) : [spacePath(a)]).map(roomLabel).filter(Boolean));
    const where = rooms.size === 1 ? ` in ${[...rooms][0]}` : rooms.size > 1 ? ` in ${rooms.size} rooms` : '';
    if (q) toast(`${p.subject}: +${fmtNum(q.v, q.unit)} ${q.unit}${where} — ${fmtQ(productTotal(p.item))} in all`, 3500);
    updateItemBar();
  }
  /** A new item in the matrix: a product to track, how it's measured, its details. */
  async function addItemDialog() {
    const r = await dialog({
      title: 'New item',
      html: '<p class="muted small">A product to track in every space — cabinets, grab bars, LVT-1, wall tile… Choose how it\'s measured; then tap <b>📐</b> on its card to mark it up on the plan, and what you draw becomes its quantity.</p>',
      fields: [
        { name: 'name', label: 'Name', value: '', attrs: { placeholder: 'e.g. Cabinets, Grab Bars, Wall tile WT-2', autocomplete: 'off' } },
        { name: 'measure', label: 'Quantity from the drawing', type: 'select', value: 'count', options: [...Object.entries(MEASURES).map(([k, m]) => ({ value: k, label: m.label })), { value: 'none', label: 'None — just check it off' }] },
        { name: 'color', label: 'Color on the drawing (more style: 🎨 on its card)', type: 'color', value: ITEM_COLORS[Object.keys(state.itemTypes || {}).length % ITEM_COLORS.length] },
        phaseField(cm.phase && cm.phase !== NO_PHASE ? cm.phase : ''),
        ...detailFields({}, null),
      ],
      ok: 'Add item',
    });
    if (!r || !r.name.trim()) return;
    const name = r.name.trim(), key = name.toLowerCase();
    const pref = store.get('pe:cmCols', {});
    pref[key] = true;
    store.set('pe:cmCols', pref);
    setTypeAndPhase(key, { ...typeDetails(key), ...r, name, added: true, color: r.color || typeDetails(key).color || colorFor(key) }, r.phase);
    cm.drawer = { row: null, col: key };
    renderCompletion();
  }

  /* ---------------- a material's look: color, fill, line weight, line style — on all its markups ---------------- */
  const STYLE_KEYS = ['stroke', 'fill', 'fillOpacity', 'width', 'dash', 'opacity'];
  const pickStyle = (st) => {
    const o = {};
    for (const k of STYLE_KEYS) if (st && st[k] !== undefined) o[k] = st[k];
    return o;
  };
  const itemMarkups = (key) => state.annots.filter((x) => isTracked(x) && markupTypeKey(x) === key);
  /** An item's style, on every markup of it — and the next ones drawn. */
  function setItemStyle(key, style, undo, name) {
    const st = pickStyle(style);
    if (undo !== false) pushUndo();
    const t = typeDetails(key);
    const nm = t.name || name || (itemMarkups(key)[0] && cmSubject(itemMarkups(key)[0])) || key;
    state.itemTypes = { ...(state.itemTypes || {}), [key]: { ...t, name: nm, style: st, color: st.stroke || t.color } };
    for (const a of itemMarkups(key)) a.style = { ...a.style, ...st };
    if (state.preset && state.preset.item === key) state.preset.style = { ...state.preset.style, ...st };
    changed();
  }
  const nearest = (v, list) => list.reduce((b, x) => (Math.abs(x - v) < Math.abs(b - v) ? x : b), list[0]);
  /** Color, fill, line weight, line style and opacity for every one of an item. */
  async function editItemStyle(key, name) {
    const t = typeDetails(key);
    const sample = itemMarkups(key)[0];
    const kind = measureOf(key, cm.model);
    const base = { ...DEFAULT_STYLES[kind === 'count' ? 'count' : kind === 'length' ? 'polylength' : 'area'], ...(sample ? pickStyle(sample.style) : {}), ...(t.style || {}) };
    if (!base.stroke) base.stroke = t.color || colorFor(key);
    const FO = [0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1], W = [0.5, 1, 1.5, 2, 3, 4, 6, 8], OP = [0.25, 0.5, 0.75, 1];
    const pct = (v) => `${Math.round(v * 100)}%`;
    const r = await dialog({
      title: `${name} — style`,
      html: `<p class="muted small">How every ${esc(name)} looks on the drawing — the ones already drawn and the next ones.</p>`,
      fields: [
        { name: 'stroke', label: 'Color', type: 'color', value: base.stroke },
        { name: 'fillOn', label: 'Fill', type: 'checkbox', value: !!base.fill },
        { name: 'fill', label: 'Fill color', type: 'color', value: base.fill || base.stroke },
        { name: 'fillOpacity', label: 'Fill opacity', type: 'select', value: String(nearest(base.fillOpacity == null ? 0.2 : +base.fillOpacity, FO)), options: FO.map((v) => ({ value: String(v), label: pct(v) })) },
        { name: 'width', label: 'Line weight', type: 'select', value: String(nearest(base.width == null ? 1.5 : +base.width, W)), options: W.map((v) => ({ value: String(v), label: `${v} pt` })) },
        { name: 'dash', label: 'Line style', type: 'select', value: base.dash ? 'dash' : 'solid', options: [{ value: 'solid', label: 'Solid' }, { value: 'dash', label: 'Dashed' }] },
        { name: 'opacity', label: 'Opacity', type: 'select', value: String(nearest(base.opacity == null ? 1 : +base.opacity, OP)), options: OP.map((v) => ({ value: String(v), label: pct(v) })) },
      ],
      ok: 'Apply to all',
      focus: false,
    });
    if (!r) return;
    setItemStyle(key, { stroke: r.stroke, fill: r.fillOn ? r.fill : null, fillOpacity: +r.fillOpacity, width: +r.width, dash: r.dash === 'dash', opacity: +r.opacity }, true, name);
  }
  /** A small sample of an item's look. */
  function styleSwatch(key) {
    const t = typeDetails(key), st = t.style || {}, col = st.stroke || t.color;
    if (!col) return '';
    const fill = st.fill ? `background:${st.fill};` : '';
    return `<i class="st-sw" style="border-color:${esc(col)};${esc(fill)}${st.dash ? 'border-style:dashed;' : ''}"></i>`;
  }

  /* ---------------- what's drawn: materials and spaces stay hidden until shown ---------------- */
  state.showMaterials = store.get('pe:showMaterials', false);
  /** A markup drawn for a material: a count, area or length named after an item (not just "Area"). */
  function isMaterial(a) {
    if (!a || !TOOL_MEASURE[a.type] || !isTracked(a)) return false;
    return cmSubject(a).toLowerCase() !== String(G.TYPE_NAMES[a.type] || '').toLowerCase();
  }
  function materialShown(key) {
    const v = state.matVis && state.matVis[key];
    return v != null ? !!v : !!state.showMaterials;
  }
  /** On the drawing? Spaces and materials hide until shown — and show while you draw them or have one selected. */
  function markupShown(a, ignoreSel) {
    if (HW.edit && a === HW.edit && HW.open) return false;
    if (!ignoreSel && (a.id === state.sel || (state.multi && state.multi.includes(a.id)))) return true;
    if (a.layer && layerHidden(a.layer)) return false;
    if (a.type === 'viewport') return true;
    if (a.type === 'link') return linksShown();
    // spaces show while you draw them, and while you mark up an item (to see which room you're in)
    if (a.type === 'space') return state.showSpaces !== false || state.tool === 'space' || state.tool === 'spacerect' || !!(state.preset && state.preset.item) || !!state.pickRoom;
    if (a.hidden) return false;
    if (!isMaterial(a)) return true;
    const key = markupTypeKey(a);
    if (state.preset && state.preset.item === key) return true;
    return materialShown(key) || inShownRoom(a);
  }
  /** Selecting a hidden markup shows it (and it hides again when you move on). */
  function revealOnSelect(prevId, id) {
    const pages = new Set();
    for (const x of [prevId, id]) {
      const a = x && state.annots.find((m) => m.id === x);
      if (a && !markupShown(a, true)) pages.add(a.page);
    }
    pages.forEach(renderAnnots);
  }
  function setShowMaterials(on) {
    state.showMaterials = !!on;
    state.matVis = {};
    state.showIn = {};
    store.set('pe:showMaterials', state.showMaterials);
    renderAllAnnots();
    updateToggleButtons();
    renderCompletion();
    persist();
    toast(on ? 'Materials shown — every count, area and length drawn for an item' : 'Materials hidden — one tap on Materials shows them');
  }
  /** One material on or off the drawing (from the matrix). */
  function toggleMaterial(key) {
    state.matVis = { ...(state.matVis || {}), [key]: !materialShown(key) };
    renderAllAnnots();
    renderCompletion();
    persist();
  }
  /** One markup on or off the drawing. */
  function toggleMarkupHidden(a) {
    pushUndo();
    if (a.hidden) delete a.hidden;
    else a.hidden = true;
    changed([a.page]);
  }

  /* ---------------- mark up room by room: the room you're in, and what's already marked up there ---------------- */
  state.showIn = {}; // rooms whose markups all show ("Show what's here"): { spaceKey: true }
  let spKeyCache = { arr: null, v: -1, map: new Map() };
  /** A space's key (its path of names), the same for its copies on other sheets. */
  function spaceKeyOf(a) {
    if (spKeyCache.arr !== state.annots || spKeyCache.v !== state.editVersion) spKeyCache = { arr: state.annots, v: state.editVersion, map: new Map() };
    let k = spKeyCache.map.get(a.id);
    if (k == null) spKeyCache.map.set(a.id, (k = spKey(spacePath(a))));
    return k;
  }
  /** The spaces drawn for a room (and its copies on other sheets). */
  const roomSpaces = (key) => state.annots.filter((a) => a.type === 'space' && a.space && a.points.length > 2 && spaceKeyOf(a) === key);
  /** "Room 401 Kitchen" */
  const roomLabel = (path) => (path && path.length ? spaceLocation(path) || path[path.length - 1].name : '');
  /** In this room, or a space inside it? */
  const pathIn = (path, key) => path.some((_, n) => spKey(path.slice(0, n + 1)) === key);
  let showInCache = { arr: null, v: -1, sig: '', map: new Map() };
  /** In a room whose markups are shown? A count: any of its points. */
  function inShownRoom(a) {
    const keys = Object.keys(state.showIn || {}).filter((k) => state.showIn[k]);
    if (!keys.length) return false;
    const sig = JSON.stringify(keys);
    if (showInCache.arr !== state.annots || showInCache.v !== state.editVersion || showInCache.sig !== sig) showInCache = { arr: state.annots, v: state.editVersion, sig, map: new Map() };
    const c = showInCache.map.get(a.id);
    if (c != null) return c;
    const paths = a.type === 'count' && a.points.length > 1 ? a.points.map((pt) => spacePathAt(a.page, pt)) : [spacePath(a)];
    const hit = paths.some((path) => keys.some((k) => pathIn(path, k)));
    showInCache.map.set(a.id, hit);
    return hit;
  }
  /** Everything already marked up in a room on the drawing (or back to what's shown everywhere). */
  function toggleShowIn(key, name) {
    const on = !(state.showIn && state.showIn[key]);
    const next = { ...(state.showIn || {}) };
    if (on) next[key] = true;
    else delete next[key];
    state.showIn = next;
    renderAllAnnots();
    updateItemBar();
    renderCompletion();
    refreshProps();
    updateHereBar();
    updateToggleButtons();
    persist();
    if (name) toast(on ? `${name}: everything marked up here is shown` : `${name}: showing only what's shown everywhere`, 3000);
  }
  /** How much of an item is drawn in a room (and the spaces inside it); a count by each of its points. */
  function roomQty(itemKey, roomKey) {
    const tot = new Map();
    for (const x of state.annots) {
      if (!isTracked(x) || cmSubject(x).toLowerCase() !== itemKey) continue;
      if (x.type === 'count') {
        const n = x.points.filter((pt) => pathIn(spacePathAt(x.page, pt), roomKey)).length;
        if (n) addQ(tot, 'EA', n);
        continue;
      }
      if (!pathIn(spacePath(x), roomKey)) continue;
      const q = markupQty(x, -1);
      if (q) addQ(tot, q.unit, q.v);
    }
    return tot;
  }
  /** Zoom so a room fills the screen. */
  function fitToMarkup(a) {
    const pg = state.pages[a.page];
    if (!pg) return;
    if (state.viewMode === 'single' && a.page !== state.current) goToPage(a.page, true);
    const b = geo(a).bbox;
    // clear of the item bar on top and the drawing bar (Undo point · Done) at the bottom
    const top = 72, bottom = 84, side = 24;
    const availW = Math.max(120, viewer.clientWidth - 2 * side), availH = Math.max(120, viewer.clientHeight - top - bottom);
    const s = Math.max(0.1, Math.min(4, Math.min(availW / Math.max(b.w, 1), availH / Math.max(b.h, 1)) * 0.94));
    setZoom(s, null, true);
    viewer.scrollLeft = pg.el.offsetLeft + (b.x + b.w / 2) * state.scale - viewer.clientWidth / 2;
    viewer.scrollTop = pg.el.offsetTop + (b.y + b.h / 2) * state.scale - (top + availH / 2);
  }
  /** While marking up an item: the room you're marking up in (from the matrix, or tapped on the plan). */
  function focusRoom(key, path, page) {
    const p = state.preset;
    if (!p || !p.item) return;
    state.pickRoom = false;
    viewer.classList.remove('picking-room');
    p.room = key;
    p.roomPath = path;
    const sps = roomSpaces(key);
    const sp = sps.find((x) => x.page === (page != null ? page : state.current)) || sps[0];
    if (sp) fitToMarkup(sp);
    renderAllAnnots();
    updateItemBar();
    setHint(`${p.subject} in ${roomLabel(path)}: ${toolHint(p.tool)}`);
  }
  function startPickRoom() {
    const p = state.preset;
    if (!p || !p.item) return;
    if (state.pickRoom === true) return cancelPickRoom();
    if (!hasRooms()) return toast('No rooms yet — draw them in the Spaces tab first', 4000);
    if (state.pickRoom === 'show') endShowPick();
    state.pickRoom = true;
    viewer.classList.add('picking-room');
    setHint(`Tap the room you'll mark up ${p.subject} in`);
    updateItemBar();
  }
  function cancelPickRoom() {
    if (state.pickRoom === 'show') return endShowPick();
    state.pickRoom = false;
    viewer.classList.remove('picking-room');
    const p = state.preset;
    if (p && p.item) setHint(`${p.subject}${p.room ? ' in ' + roomLabel(p.roomPath) : ''}: ${toolHint(p.tool)}`);
    updateItemBar();
  }
  /** "📍 Pick room", then a tap on the plan: the room there (the smallest space at that spot). */
  function pickRoomAt(i, pt) {
    const path = spacePathAt(i, pt);
    if (!path.length) return toast('No room there — tap inside a room (rooms are drawn in the Spaces tab)', 3500);
    if (state.pickRoom === 'show') return toggleShowIn(spKey(path), roomLabel(path));
    focusRoom(spKey(path), path, i);
    toast(`${roomLabel(path)} — mark up ${state.preset.subject} here`, 2500);
  }

  const hasRooms = () => state.annots.some((a) => a.type === 'space' && a.space && a.points.length > 2);
  /** What's here (Spaces tab): the selected space, the room you're marking up in, or tap rooms on the plan. */
  function showHere() {
    if (!state.doc) return toast('Open a PDF first');
    if (state.pickRoom === 'show') return endShowPick();
    const a = selected(), p = state.preset;
    if (a && a.type === 'space' && a.space) return toggleShowIn(spaceKeyOf(a), roomLabel(spacePath(a)));
    if (p && p.item && p.room && !state.pickRoom) return toggleShowIn(p.room, roomLabel(p.roomPath));
    if (!hasRooms()) return toast('No rooms yet — draw them first: Space, Space Rect or Sheet Space', 4000);
    if (state.draft) finishDraft();
    if (state.pickRoom) cancelPickRoom();
    state.pickRoom = 'show';
    viewer.classList.add('picking-room');
    setHint("Tap a room: everything marked up in it shows — tap it again to hide · Esc when done");
    renderAllAnnots();
    updateHereBar();
    updateToggleButtons();
  }
  function endShowPick() {
    state.pickRoom = false;
    viewer.classList.remove('picking-room');
    const p = state.preset;
    setHint(p && p.item ? `${p.subject}${p.room ? ' in ' + roomLabel(p.roomPath) : ''}: ${toolHint(p.tool)}` : toolHint(state.tool));
    renderAllAnnots();
    updateHereBar();
    updateToggleButtons();
  }
  /** Back to showing only what's shown everywhere. */
  function clearShowIn() {
    state.showIn = {};
    renderAllAnnots();
    updateItemBar();
    renderCompletion();
    refreshProps();
    updateHereBar();
    updateToggleButtons();
    persist();
    toast("Rooms: showing only what's shown everywhere", 2500);
  }
  function updateHereBar() {
    const bar = $('#here-bar');
    const on = state.pickRoom === 'show';
    bar.hidden = !on;
    if (!on) return;
    const n = new Set(Object.keys(state.showIn || {}).filter((k) => state.showIn[k])).size;
    $('#here-info').textContent = `👁 Tap a room to see what's marked up in it${n ? ` · ${n} room${n > 1 ? 's' : ''} shown` : ''}`;
    $('#here-clear').hidden = !n;
  }
  $('#here-bar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-here]');
    if (!b) return;
    if (b.dataset.here === 'clear') clearShowIn();
    else endShowPick();
  });

  /* ---------------- ✍ Write: a pad to write on — big, on ruled lines — placed small and neat on the drawing ----------------
   * Handwriting: the strokes become one pen markup (several strokes), scaled so a ruled line is the size picked, with an
   * even line. Text: handwriting in the box becomes typed text (iPad Scribble), or type / dictate; placed as a text box.
   * Convert to text: the same, for a pen markup already on the drawing (it's replaced by the text). */
  const HW = { open: false, mode: 'ink', page: 0, p: [0, 0], strokes: [], cur: null, ref: null, L: 64, N: 4, raf: 0, lines: 4, kbd: false, scrollT: 0 };
  /** Font sizes (points). Handwriting goes on the drawing as if written in that size: a ruled line = size / 0.72. */
  const HW_FONTS = [...$('#hw-size').options].map((o) => +o.value);
  const nearestFont = (v) => HW_FONTS.reduce((best, s) => (Math.abs(s - v) < Math.abs(best - v) ? s : best), 10);
  const padFont = () => +$('#hw-size').value || 10;
  const setPadFont = (v) => ($('#hw-size').value = String(nearestFont(+v || 10)));
  /** A Tab on the pad: an indent of non-breaking spaces (it shows on the drawing and in Bluebeam as it does here). */
  const HW_INDENT = '\u00a0\u00a0\u00a0\u00a0';
  /** The pad's font, bold and italic for text (remembered). */
  HW.face = (() => {
    const f = store.get('pe:hwFace', null) || {};
    return { font: f.font === 'times' || f.font === 'cour' ? f.font : 'helv', bold: !!f.bold, italic: !!f.italic };
  })();
  function applyPadFace() {
    const f = HW.face;
    $('#hw-font').value = f.font;
    $$('#hw-face [data-hw-face]').forEach((b) => setPressed(b, !!f[b.dataset.hwFace]));
    // the box shows the look
    const ta = $('#hw-text');
    ta.style.fontFamily = G.fontCss(f.font);
    ta.style.fontWeight = f.bold ? 'bold' : '';
    ta.style.fontStyle = f.italic ? 'italic' : '';
    if (HW.open && HW.mode === 'text') padTextMetrics();
  }
  function setPadFace(change) {
    Object.assign(HW.face, change);
    if (!HW.edit) store.set('pe:hwFace', HW.face);
    applyPadFace();
    showPadTarget();
  }
  const hwCanvas = $('#hw-canvas');
  const r2c = (v) => Math.round(v * 100) / 100;
  /** The pen on the pad: a little bolder than a fine liner, in proportion to the lines. */
  const hwWidth = () => Math.max(2.4, HW.L * 0.055);
  const hwColor = () => $('#hw-color').value || '#1a237e';
  /** Write, tapping the drawing: on a text box or callout, edit it on the pad; anywhere else, a new note there.
   *  (With a note being written, the tap just moves where it goes.) */
  function writeTap(i, p, tol) {
    const busy = HW.open && (HW.strokes.length || $('#hw-text').value.trim());
    const hit = !busy && hitAt(i, p, tol);
    if (hit && (hit.type === 'text' || hit.type === 'callout')) return openPad({ edit: hit });
    return openPad({ page: i, p });
  }
  function openPad(o) {
    // from one note (empty) straight to editing a text box
    if (HW.open && o.edit) closePad();
    // already open: a tap on the drawing moves where it goes
    if (HW.open && !o.ref) {
      HW.page = o.page;
      HW.p = o.p;
      showPadTarget(true);
      return padCaret();
    }
    HW.ref = o.ref || null;
    HW.edit = o.edit || null;
    if (HW.edit) {
      const a = HW.edit, i0 = a.type === 'callout' ? 1 : 0, r = G.rectFrom(a.points[i0], a.points[i0 + 1] || a.points[i0]);
      HW.page = a.page;
      HW.p = [r.x, r.y];
    } else if (HW.ref) {
      const b = geo(HW.ref).bbox;
      HW.page = HW.ref.page;
      HW.p = [r2c(b.x), r2c(b.y)];
    } else {
      HW.page = o.page;
      HW.p = o.p;
    }
    HW.strokes = [];
    HW.cur = null;
    HW.L = Math.round(Math.min(72, Math.max(48, innerHeight * 0.08)));
    HW.N = innerHeight > innerWidth ? 5 : 4;
    HW.lines = HW.N;
    const el = $('#hw');
    el.style.setProperty('--hw-l', HW.L + 'px');
    el.style.setProperty('--hw-n', HW.N);
    el.style.setProperty('--hw-lines', HW.lines);
    $('#hw-pad').scrollTop = 0;
    $('#hw-text').scrollTop = 0;
    setPadKeyboard(false, true);
    // the size: as picked last time, or for a note being turned into text, about its own
    let font = +store.get('pe:hwFont', 0) || (+store.get('pe:hwSize', 14) * 0.72);
    if (HW.ref) {
      const h = HW.ref.hw || {};
      font = h.font || (h.size ? h.size * 0.72 : Math.max(8, Math.min(36, geo(HW.ref).bbox.h * 0.8)));
    }
    setPadFont(font);
    if (HW.edit) {
      // the text box as it is: its text, exact size, color and look (the pad's own are kept for later)
      const s = HW.edit.style || {}, fsz = +s.fontSize || 12, sel = $('#hw-size');
      if (![...sel.options].some((op) => +op.value === fsz)) {
        const op = new Option(`${fsz} pt`, String(fsz));
        op.dataset.custom = '1';
        sel.insertBefore(op, [...sel.options].find((x) => +x.value > fsz) || null);
      }
      sel.value = String(fsz);
      HW.faceKept = HW.face;
      HW.face = { font: s.font === 'times' || s.font === 'cour' ? s.font : 'helv', bold: !!s.bold, italic: !!s.italic };
    }
    $('#hw-color').value = HW.edit ? HW.edit.style.textColor || HW.edit.style.stroke || '#111111' : HW.ref ? HW.ref.style.stroke || '#1a237e' : store.get('pe:hwColor', '#1a237e');
    $('#hw-text').value = HW.edit ? HW.edit.text || '' : '';
    // editing or turning a note into text: text only
    $('#hw-mode [data-hwm="ink"]').hidden = !!(HW.edit || HW.ref);
    $('#hw-place').textContent = HW.edit ? '✓ Done' : '✓ Place';
    renderPadRef();
    el.hidden = false;
    HW.open = true;
    setPadMode(HW.ref || HW.edit ? 'text' : store.get('pe:hwMode', 'ink'), true);
    if (HW.edit) {
      const n = hwTa.value.length;
      hwTa.setSelectionRange(n, n);
      padCaretInView();
      renderAnnots(HW.edit.page);
    }
    sizePad();
    showPadTarget(true);
  }
  function closePad() {
    if (!HW.open) return;
    HW.open = false;
    HW.cur = null;
    if (HW.edit) {
      const a = HW.edit;
      HW.edit = null;
      if (HW.faceKept) HW.face = HW.faceKept;
      HW.faceKept = null;
      $$('#hw-size option[data-custom]').forEach((op) => op.remove());
      renderAnnots(a.page);
    }
    $('#hw').hidden = true;
    $('#hw').style.bottom = '';
    if (document.activeElement === $('#hw-text')) $('#hw-text').blur();
    const pg = state.pages[HW.page];
    if (pg && pg.layers) pg.layers.draft.innerHTML = '';
    renderDraft();
  }
  function setPadMode(m, opening) {
    HW.mode = m === 'text' ? 'text' : 'ink';
    if (!opening || !(HW.ref || HW.edit)) store.set('pe:hwMode', HW.mode);
    $$('#hw-mode [data-hwm]').forEach((b) => b.classList.toggle('active', b.dataset.hwm === HW.mode));
    $('#hw-pad').hidden = HW.mode !== 'ink';
    $('#hw-text').hidden = HW.mode !== 'text';
    $('#hw-textwrap').hidden = HW.mode !== 'text';
    if (HW.mode === 'text') padTextMetrics();
    else $('#hw-caret').hidden = true;
    $('#hw-undo').hidden = HW.mode !== 'ink';
    // text: its own row (font, lists, keys); handwriting: Next line
    $('#hw-tbar').hidden = HW.mode !== 'text';
    $('#hw-next').hidden = HW.mode !== 'ink';
    applyPadFace();
    const text = HW.mode === 'text';
    $('#hw-hint').innerHTML = text
      ? 'Write in the box with <b>Apple Pencil</b> — iPad turns it into text as you write (Scribble: Settings › Apple Pencil). The blue cursor shows where you are; tap the box to move it. <b>Bullets</b> and <b>Numbering</b> make a list: <b>Enter</b> gives the next item, <b>Tab</b> makes it a child, ⇤ (Shift+Tab) backs out, Enter on an empty item ends the list. ⌫ deletes (hold it). <b>Keyboard</b> brings up the keyboard.'
      : `Write big, on the lines${fingersScroll() ? ' — with <b>Apple Pencil</b> (a finger scrolls the page)' : ''}; the page gives you new lines as you go, or tap <b>Enter</b>. <b>✓ Place</b> puts it on the drawing, small and neat, at the size you pick. <b>Undo</b> takes back a stroke.`;
    if (text) padCaret();
    else sizePad();
    showPadTarget();
  }
  function sizePad() {
    if ($('#hw-pad').hidden) return;
    const pad = $('#hw-pad'), dpr = window.devicePixelRatio || 1;
    pad.style.setProperty('--hw-lines', HW.lines);
    hwCanvas.width = Math.max(1, Math.round(pad.clientWidth * dpr));
    hwCanvas.height = Math.max(1, Math.round(HW.lines * HW.L * dpr));
    hwCanvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPad();
  }
  /** The page has a blank line under the lowest one written on; it grows (and scrolls) as you go. */
  function padGrow() {
    const ys = HW.strokes.flat().map((q) => q[1]);
    const used = ys.length ? Math.floor(Math.max(...ys) / HW.L) + 1 : 0;
    const want = Math.max(HW.N, used + 1);
    if (want !== HW.lines && want > HW.lines) {
      HW.lines = want;
      sizePad();
    }
    return used;
  }
  /** Scroll the handwriting page so the line after the lowest one written on is in view. */
  function padScrollTo(line, smooth) {
    const pad = $('#hw-pad');
    const top = Math.max(0, Math.min((line + 1) * HW.L - pad.clientHeight, HW.lines * HW.L - pad.clientHeight));
    if (Math.abs(pad.scrollTop - top) > 1) pad.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  }
  /** Enter on the handwriting page: a new line under what's written, in view. */
  function padNextLine() {
    const used = padGrow();
    const pad = $('#hw-pad');
    const next = Math.max(used, Math.floor((pad.scrollTop + pad.clientHeight) / HW.L));
    if (next + 1 > HW.lines) {
      HW.lines = next + 1;
      sizePad();
    }
    padScrollTo(next, true);
  }
  function strokeOnPad(g, pts) {
    if (pts.length === 1) {
      g.beginPath();
      g.arc(pts[0][0], pts[0][1], hwWidth() / 2, 0, Math.PI * 2);
      g.fill();
      return;
    }
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    g.stroke();
  }
  function drawPad() {
    HW.raf = 0;
    const g = hwCanvas.getContext('2d');
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, hwCanvas.width, hwCanvas.height);
    g.restore();
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = hwWidth();
    g.strokeStyle = g.fillStyle = hwColor();
    for (const s of HW.strokes) strokeOnPad(g, s);
    if (HW.cur) strokeOnPad(g, HW.cur.pts);
    $('#hw-undo').disabled = !HW.strokes.length;
  }
  const padDraw = () => HW.raf || (HW.raf = requestAnimationFrame(drawPad));
  const padPt = (e) => {
    const r = hwCanvas.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10];
  };
  hwCanvas.addEventListener('pointerdown', (e) => {
    if (!HW.open || HW.mode !== 'ink' || HW.cur) return;
    // with a pen around, a resting hand doesn't write: its touch is swallowed whole
    if (e.pointerType === 'touch' && fingersScroll()) {
      e.preventDefault();
      HW.fscroll = { id: e.pointerId, y: e.clientY, top: $('#hw-pad').scrollTop };
      return;
    }
    if (e.pointerType === 'pen') notePen();
    clearTimeout(HW.scrollT);
    e.preventDefault();
    try { hwCanvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    HW.cur = { id: e.pointerId, pts: [padPt(e)] };
    padDraw();
  });
  hwCanvas.addEventListener('pointermove', (e) => {
    const fs = HW.fscroll;
    if (fs && e.pointerId === fs.id) {
      $('#hw-pad').scrollTop = fs.top - (e.clientY - fs.y);
      return;
    }
    if (!HW.cur || e.pointerId !== HW.cur.id) return;
    e.preventDefault();
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    for (const ev of evs.length ? evs : [e]) HW.cur.pts.push(padPt(ev));
    padDraw();
  });
  const padUp = (e) => {
    if (!HW.cur || e.pointerId !== HW.cur.id) return;
    const pts = HW.cur.pts;
    HW.cur = null;
    if (e.type !== 'pointercancel' || pts.length > 2) HW.strokes.push(G.simplify(pts, 0.35));
    // the page grows under what's written; after a pause on the last line in view, it scrolls on
    const used = padGrow();
    const pad = $('#hw-pad');
    clearTimeout(HW.scrollT);
    if (used && used * HW.L > pad.scrollTop + pad.clientHeight - HW.L) HW.scrollT = setTimeout(() => HW.open && !HW.cur && padScrollTo(used, true), 1100);
    padDraw();
    showPadTarget();
  };
  hwCanvas.addEventListener('pointerup', padUp);
  hwCanvas.addEventListener('pointercancel', padUp);
  for (const t of ['pointerup', 'pointercancel']) hwCanvas.addEventListener(t, (e) => HW.fscroll && e.pointerId === HW.fscroll.id && (HW.fscroll = null));
  // Safari: a Pencil (or finger) on the pad draws — no text selection, Copy / Look Up menu, loupe or zoom
  for (const t of ['touchstart', 'touchmove']) hwCanvas.addEventListener(t, (e) => HW.open && HW.mode === 'ink' && e.preventDefault(), { passive: false });
  // the rest of the sheet too (its buttons and boxes still work), and no press-and-hold menu on it
  $('#hw').addEventListener('touchstart', (e) => {
    if (e.target.closest('[data-hw-key], [data-hw-step], [data-hw-face]') || !e.target.closest('button, select, input, textarea, label')) e.preventDefault();
  }, { passive: false });
  $('#hw').addEventListener('contextmenu', (e) => {
    if (!e.target.closest('textarea')) e.preventDefault();
  });
  // and whatever the iPad selects while you write is let go at once — but never the cursor in a text box:
  // on iPad that cursor is the page's selection, and letting it go means nothing can be typed or written there
  const editableNode = (n) => {
    const el = n && (n.nodeType === 1 ? n : n.parentElement);
    return !!(el && el.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
  };
  const padUnselect = () => {
    const ae = document.activeElement;
    if (ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable)) return;
    const s = window.getSelection && window.getSelection();
    if (s && s.rangeCount && !editableNode(s.anchorNode)) s.removeAllRanges();
  };
  /** The pad is what's in front: no full-screen view (Completion, a photo, the print preview…) or dialog over it. */
  const padInFront = () => HW.open && $('#completion').hidden && $('#photo-viewer').hidden && $('#photo-editor').hidden && $('#print-preview').hidden && !$('#dlg').open;
  hwCanvas.addEventListener('pointerdown', padUnselect, true);
  document.addEventListener('selectionchange', () => HW.mode === 'ink' && padInFront() && padUnselect());
  function padUndo() {
    if (!HW.strokes.length) return;
    HW.strokes.pop();
    padDraw();
    showPadTarget();
  }
  /** The handwriting as a pen markup: a ruled line of the pad becomes the size picked (in points on the sheet). */
  function padInkMarkup() {
    const strokes = HW.strokes.filter((s) => s.length);
    if (!strokes.length) return null;
    const F = padFont(), H = F / 0.72, k = H / HW.L, w = hwWidth();
    const b = G.bbox(strokes.flat());
    const x0 = b.x - w / 2, y0 = b.y - w / 2;
    const points = [], breaks = [];
    for (const s of strokes) {
      if (points.length) breaks.push(points.length);
      const src = s.length === 1 ? [s[0], [s[0][0] + 0.2, s[0][1] + 0.2]] : s; // a dot (the i, a period)
      for (const q of src) points.push([r2c(HW.p[0] + (q[0] - x0) * k), r2c(HW.p[1] + (q[1] - y0) * k)]);
    }
    const a = {
      id: uid(), type: 'pen', page: HW.page, points, style: { ...draftStyle('pen'), stroke: hwColor(), width: r2c(Math.max(0.3, w * k)), opacity: 1, pressure: false },
      subject: G.TYPE_NAMES.pen, label: '', author: state.author, created: new Date().toISOString(), comment: '', status: '', hw: { size: r2c(H), font: F },
    };
    if (breaks.length) a.breaks = breaks;
    return a;
  }
  /** The text as a text box sized to it. */
  function padTextMarkup() {
    const text = $('#hw-text').value.replace(/\s+$/, '').replace(/^\s*\n/, '');
    if (!text.trim()) return null;
    const fs = padFont();
    const st = HW.edit ? { ...HW.edit.style, fontSize: fs } : { ...draftStyle('text'), stroke: hwColor(), fontSize: fs };
    if (HW.edit) {
      if (HW.edit.type === 'callout' && st.textColor) st.textColor = hwColor();
      else st.stroke = hwColor();
    }
    delete st.font;
    delete st.bold;
    delete st.italic;
    if (HW.face.font !== 'helv') st.font = HW.face.font;
    if (HW.face.bold) st.bold = true;
    if (HW.face.italic) st.italic = true;
    if (HW.edit) {
      const b = clone(HW.edit);
      b.text = text;
      b.style = st;
      fitTextBox(b);
      return b;
    }
    const lines = text.split('\n');
    const w = Math.ceil(Math.max(...lines.map((l) => G.textWidth(l, fs, st.bold, st.italic, st.font))) + 14), h = Math.ceil(8 + fs * 1.2 * lines.length + 2);
    const [x, y] = HW.p;
    return {
      id: uid(), type: 'text', page: HW.page, points: [[r2c(x), r2c(y)], [r2c(x + w), r2c(y + h)]], text, style: st,
      subject: G.TYPE_NAMES.text, label: '', author: state.author, created: new Date().toISOString(), comment: HW.ref ? HW.ref.comment || '' : '', status: '',
    };
  }
  /** Where it goes, on the drawing: a mark, and what it will look like there. */
  function showPadTarget(reveal) {
    const pg = state.pages[HW.page];
    if (!HW.open || !pg || !pg.layers) return;
    const a = HW.mode === 'ink' ? padInkMarkup() : padTextMarkup();
    const r = 5 / state.scale, [x, y] = HW.p;
    let s = `<g class="hw-target"><path d="M${x - r * 2} ${y}H${x + r * 2}M${x} ${y - r * 2}V${y + r * 2}" stroke="#1f6feb" stroke-width="${1.5 / state.scale}" fill="none"/>`;
    if (a) {
      const b = geo(a).bbox, m = 3 / state.scale;
      s += `<rect x="${b.x - m}" y="${b.y - m}" width="${b.w + m * 2}" height="${b.h + m * 2}" fill="#1f6feb" fill-opacity="0.06" stroke="#1f6feb" stroke-width="${1 / state.scale}" stroke-dasharray="${4 / state.scale} ${3 / state.scale}"/>`;
      s += opsToSVG(G.shapeOps(a, { scale: scaleFor(a.page, a) }));
    }
    pg.layers.draft.innerHTML = s + '</g>';
    if (reveal) revealPadTarget();
  }
  /** Scroll so the spot is in view above the pad. */
  function revealPadTarget() {
    const pg = state.pages[HW.page];
    if (!pg) return;
    if (state.viewMode === 'single' && HW.page !== state.current) goToPage(HW.page, true);
    const vr = viewer.getBoundingClientRect(), top = $('#hw').getBoundingClientRect().top;
    const sy = vr.top + pg.el.offsetTop - viewer.scrollTop + HW.p[1] * state.scale;
    const sx = vr.left + pg.el.offsetLeft - viewer.scrollLeft + HW.p[0] * state.scale;
    const room = Math.min(vr.bottom, top) - vr.top;
    if (sy < vr.top + 30 || sy > vr.top + room - 40) viewer.scrollTop += sy - (vr.top + Math.max(40, room * 0.3));
    if (sx < vr.left + 20 || sx > vr.right - 60) viewer.scrollLeft += sx - (vr.left + vr.width * 0.3);
  }
  /** The note being turned into text, above the box. */
  function renderPadRef() {
    const box = $('#hw-ref'), a = HW.ref;
    box.hidden = !a;
    if (!a) {
      box.innerHTML = '';
      return;
    }
    const b = geo(a).bbox, m = 4;
    box.innerHTML = '<span class="hw-ref-cap">Turn this into text — write it or type it below:</span>' +
      `<svg viewBox="${b.x - m} ${b.y - m} ${b.w + m * 2} ${b.h + m * 2}" preserveAspectRatio="xMinYMid meet">${opsToSVG(geo(a).ops)}</svg>`;
  }
  function placePad() {
    if (!HW.open) return;
    if (HW.mode === 'ink') {
      const a = padInkMarkup();
      if (!a) return toast('Write something on the pad first');
      store.set('pe:hwFont', padFont());
      closePad();
      commit(a);
      afterPlace(a);
      return toast('Placed — tap the drawing for the next note', 2500);
    }
    const a = padTextMarkup();
    if (!a) return toast('Nothing written in the box yet');
    const ed = HW.edit;
    if (ed) {
      // the text box itself gets the new text and look (one undo step)
      closePad();
      if (!state.annots.includes(ed)) return;
      pushUndo();
      ed.text = a.text;
      ed.style = a.style;
      ed.points = a.points;
      changed([ed.page]);
      select(ed.id);
      return toast('Text updated', 2000);
    }
    store.set('pe:hwFont', padFont());
    const ref = HW.ref;
    closePad();
    if (ref && state.annots.includes(ref)) {
      // the handwriting becomes the text, in its place (one undo step)
      pushUndo();
      state.annots[state.annots.indexOf(ref)] = a;
      if (state.sel === ref.id) state.sel = a.id;
      changed([a.page]);
      select(a.id);
      return toast('Turned into text — ↶ Undo brings the handwriting back', 3500);
    }
    commit(a);
    afterPlace(a);
  }
  $('#hw-mode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-hwm]');
    if (b) setPadMode(b.dataset.hwm);
  });
  $('#hw-undo').addEventListener('click', padUndo);
  $('#hw-clear').addEventListener('click', () => {
    if (HW.mode === 'ink') {
      HW.strokes = [];
      HW.lines = HW.N;
      $('#hw-pad').scrollTop = 0;
      sizePad();
    } else {
      $('#hw-text').value = '';
      padCaret();
    }
    showPadTarget();
  });
  $('#hw-cancel').addEventListener('click', closePad);
  $('#hw-place').addEventListener('click', placePad);
  $('#hw-font').addEventListener('change', () => setPadFace({ font: $('#hw-font').value }));
  $('#hw-size').addEventListener('change', () => {
    if (!HW.edit) store.set('pe:hwFont', padFont());
    showPadTarget();
  });
  // A− / A+ step through the sizes
  const padStep = (d) => {
    const i = HW_FONTS.indexOf(padFont());
    setPadFont(HW_FONTS[Math.max(0, Math.min(HW_FONTS.length - 1, (i < 0 ? HW_FONTS.indexOf(10) : i) + d))]);
    if (!HW.edit) store.set('pe:hwFont', padFont());
    showPadTarget();
  };
  /* the keys for the text box (with the Pencil there's no keyboard): delete, Tab, new line — where the cursor is */
  const hwTa = $('#hw-text');
  function taEdit(fn) {
    const v = hwTa.value;
    const s = hwTa.selectionStart == null ? v.length : hwTa.selectionStart, e = hwTa.selectionEnd == null ? v.length : hwTa.selectionEnd;
    const r = fn(v, s, e);
    if (!r) return false;
    // the cursor goes after what's typed — or, for a change elsewhere on the line, stays where it was
    hwTa.setRangeText(r[0], r[1], r[2], r[3] || 'end');
    listTidy();
    showPadTarget();
    padCaretInView();
    return true;
  }
  /** The cursor in the text box: there, blinking, with no keyboard unless it's been asked for. */
  function padCaret() {
    if (!HW.open || HW.mode !== 'text') return;
    if (document.activeElement !== hwTa) hwTa.focus({ preventScroll: true });
    padCaretInView();
  }
  /** Where the cursor is, down the box (its line's top), measured on a copy of the box. */
  /** Where text up to `upto` ends in the box: x, and y at the letters' baseline (measured on a copy of the box). */
  function caretPos(upto) {
    let m = HW.mirror;
    if (!m) {
      m = HW.mirror = document.createElement('div');
      m.setAttribute('aria-hidden', 'true');
      document.body.append(m);
    }
    const cs = getComputedStyle(hwTa);
    for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'paddingLeft', 'paddingRight', 'paddingTop', 'tabSize']) m.style[k] = cs[k];
    Object.assign(m.style, { position: 'absolute', left: '-9999px', top: '0', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', boxSizing: 'border-box', width: `${hwTa.clientWidth}px`, border: '0' });
    m.textContent = upto != null ? upto : hwTa.value.slice(0, hwTa.selectionEnd == null ? hwTa.value.length : hwTa.selectionEnd);
    // a box of no size sitting on the baseline: where the letters sit, and where the next one goes
    const mark = document.createElement('span');
    mark.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    m.append(mark);
    return { x: mark.offsetLeft, y: mark.offsetTop };
  }
  /** The text box's lines: letters about half a handwriting line tall, lines a little taller than them,
   *  each ruled line drawn where the letters sit (measured for the font in use). */
  function padTextMetrics() {
    const fs = Math.round(HW.L * 0.5), lt = Math.round(fs * 1.4), el = $('#hw');
    el.style.setProperty('--hw-fs', fs + 'px');
    el.style.setProperty('--hw-lt', lt + 'px');
    HW.FS = fs;
    HW.LT = lt;
    HW.B0 = caretPos('').y;
    el.style.setProperty('--hw-b0', Math.round(HW.B0) + 'px');
    drawPadCaret();
  }
  /** Our cursor: the height of the letters, sitting on the line, blinking (steady while you write) — always shown. */
  function drawPadCaret(typing) {
    const c = $('#hw-caret');
    if (!HW.open || HW.mode !== 'text' || hwTa.hidden) return (c.hidden = true);
    if (hwTa.selectionStart !== hwTa.selectionEnd) return (c.hidden = true); // a selection shows itself
    const p = caretPos(), h = Math.round((HW.FS || 32) * 0.95);
    const y = p.y - hwTa.scrollTop;
    c.style.height = `${h}px`;
    c.style.left = `${hwTa.offsetLeft + hwTa.clientLeft + p.x - hwTa.scrollLeft - 1}px`;
    c.style.top = `${hwTa.offsetTop + hwTa.clientTop + y - h + 2}px`;
    c.hidden = y < h * 0.6 || y > hwTa.clientHeight + 2;
    if (typing) {
      c.classList.add('typing');
      clearTimeout(HW.blinkT);
      HW.blinkT = setTimeout(() => c.classList.remove('typing'), 600);
    }
  }
  /** Keep the cursor's line in view with a blank line under it — the lined page scrolls on as you go down. */
  function padCaretInView() {
    if (!HW.open || HW.mode !== 'text') return;
    requestAnimationFrame(() => {
      const lt = HW.LT || 46, top = caretPos().y - (HW.B0 || lt * 0.75), h = hwTa.clientHeight;
      if (top + 2 * lt > hwTa.scrollTop + h) hwTa.scrollTop = top + 2 * lt - h;
      else if (top < hwTa.scrollTop) hwTa.scrollTop = Math.max(0, top - lt);
      drawPadCaret(true);
    });
  }
  /** The on-screen keyboard, only when asked for: Keyboard shows it, again hides it (the cursor stays). */
  function setPadKeyboard(on, quiet) {
    HW.kbd = !!on;
    hwTa.setAttribute('inputmode', HW.kbd ? 'text' : 'none');
    setPressed($('#hw-kbd'), HW.kbd);
    if (quiet || !HW.open || HW.mode !== 'text') return;
    // the keyboard follows a fresh focus
    hwTa.blur();
    hwTa.focus({ preventScroll: true });
    padCaretInView();
  }
  $('#hw-kbd').addEventListener('click', () => setPadKeyboard(!HW.kbd));
  for (const t of ['input', 'click', 'keyup', 'focus']) hwTa.addEventListener(t, padCaretInView);
  for (const t of ['scroll', 'select', 'blur', 'selectionchange']) hwTa.addEventListener(t, () => drawPadCaret());
  document.addEventListener('selectionchange', () => HW.open && HW.mode === 'text' && drawPadCaret(true));
  // back to the box after picking a size, color or font
  for (const id of ['#hw-size', '#hw-color', '#hw-font']) $(id).addEventListener('change', () => padCaret());
  /** Delete what's selected, or the character before the cursor (a whole indent, or an emoji, at once). */
  const padBackspace = () => taEdit((v, s, e) => {
    if (s !== e) return ['', s, e];
    if (s <= 0) return null;
    if (v.slice(Math.max(0, s - HW_INDENT.length), s) === HW_INDENT) return ['', s - HW_INDENT.length, s];
    const lo = v.charCodeAt(s - 1), hi = s > 1 ? v.charCodeAt(s - 2) : 0;
    return ['', s - (lo >= 0xdc00 && lo <= 0xdfff && hi >= 0xd800 && hi <= 0xdbff ? 2 : 1), s];
  });
  const padTab = () => taEdit((v, s, e) => [HW_INDENT, s, e]);
  const padOutdent = () => taEdit((v, s) => {
    const ls = v.lastIndexOf('\n', s - 1) + 1;
    return v.slice(ls, ls + HW_INDENT.length) === HW_INDENT ? ['', ls, ls + HW_INDENT.length, 'preserve'] : null;
  });
  const padEnter = () => taEdit((v, s, e) => ['\n', s, e]);
  /* ---------------- lists in the text box, like Word: bullets and numbering, with children ----------------
   * An item is a line: an indent for each level, its marker and a non-breaking space, then its text. Bullets by level
   * • – › and numbers 1. a. i. (then again); numbers count up within each list and each level, and follow every change.
   * The markers are characters of the text, so the list looks the same on the drawing, in the PDF and in Bluebeam. */
  const LIST_BUL = ['•', '–', '›'];
  const alpha = (n) => {
    let s = '';
    for (n = Math.max(1, n); n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + ((n - 1) % 26)) + s;
    return s;
  };
  const roman = (n) => {
    let s = '', v = Math.max(1, Math.min(3999, n));
    for (const [k, r] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) {
      while (v >= k) {
        s += r;
        v -= k;
      }
    }
    return s;
  };
  const numTok = (n, lvl) => (lvl % 3 === 0 ? String(n) : lvl % 3 === 1 ? alpha(n) : roman(n)) + '.';
  /** A line: its level (indents), a bullet or numbered item or neither, where its text starts. */
  function listLine(line) {
    let lvl = 0, i = 0;
    while (line.startsWith(HW_INDENT, i)) {
      lvl++;
      i += HW_INDENT.length;
    }
    const rest = line.slice(i);
    let m = /^[•–›]\u00a0/.exec(rest);
    if (m) return { lvl, kind: 'bullet', prefix: i + m[0].length, content: rest.slice(m[0].length) };
    m = /^(\d+|[a-z]+)\.\u00a0/.exec(rest);
    if (m) return { lvl, kind: 'number', prefix: i + m[0].length, content: rest.slice(m[0].length) };
    return { lvl, kind: null, prefix: i, content: rest };
  }
  const listItem = (lvl, kind, n, content) => HW_INDENT.repeat(lvl) + (kind === 'bullet' ? LIST_BUL[lvl % 3] + '\u00a0' : kind === 'number' ? numTok(n || 1, lvl) + '\u00a0' : '') + content;
  /** Every item with its level's marker; numbers counted within each list (a plain line ends one) and each level. */
  function listNormalize(v) {
    const cnt = [];
    return v.split('\n').map((ln) => {
      const p = listLine(ln);
      if (!p.kind) {
        if (!p.lvl) cnt.length = 0;
        return ln;
      }
      cnt.length = p.lvl + 1;
      cnt[p.lvl] = p.kind === 'number' ? (cnt[p.lvl] || 0) + 1 : 0;
      return listItem(p.lvl, p.kind, cnt[p.lvl], p.content);
    }).join('\n');
  }
  /** Where a place in the text is: its line, and how far into that line's text (after any marker). */
  function caretAt(v, pos) {
    const ls = v.lastIndexOf('\n', pos - 1) + 1, le = v.indexOf('\n', ls);
    return { li: v.slice(0, ls).split('\n').length - 1, co: pos - ls - listLine(v.slice(ls, le < 0 ? v.length : le)).prefix };
  }
  /** The box gets the text (tidied), the cursor a line and a place in its text. */
  function listSet(v, li, co) {
    const nv = listNormalize(v);
    if (nv !== hwTa.value) hwTa.value = nv;
    const lines = nv.split('\n'), k = Math.max(0, Math.min(li, lines.length - 1));
    let pos = 0;
    for (let i = 0; i < k; i++) pos += lines[i].length + 1;
    const p = listLine(lines[k]);
    pos += p.prefix + Math.max(0, Math.min(co, p.content.length));
    hwTa.setSelectionRange(pos, pos);
    showPadTarget();
    padCaretInView();
    return true;
  }
  /** After any change: markers and numbers right again (the cursor stays in its place). */
  function listTidy() {
    const v = hwTa.value;
    if (listNormalize(v) === v) return;
    const at = caretAt(v, hwTa.selectionEnd);
    listSet(v, at.li, at.co);
  }
  /** fn on the lines the cursor or the selection is on (null: not for these lines). */
  function listLines(fn) {
    const v = hwTa.value, s = hwTa.selectionStart, e = hwTa.selectionEnd;
    const ls = v.lastIndexOf('\n', s - 1) + 1, le0 = v.indexOf('\n', e), le = le0 < 0 ? v.length : le0;
    const at = caretAt(v, e);
    const out = fn(v.slice(ls, le).split('\n').map(listLine));
    if (!out) return false;
    return listSet(v.slice(0, ls) + out.map((p) => listItem(p.lvl, p.kind, 1, p.content)).join('\n') + v.slice(le), at.li, at.co);
  }
  /** Bullets / Numbering: the lines become items of that kind — or, already all of it, plain text again. */
  const listToggle = (kind) => listLines((ps) => {
    const all = ps.every((p) => p.kind === kind);
    return ps.map((p) => ({ ...p, kind: all ? null : kind }));
  });
  /** Tab on an item: a child of the one above; ⇤ / Shift+Tab: back out a level. Not in a list: null. */
  const listShift = (d) => listLines((ps) => (ps.some((p) => p.kind) ? ps.map((p) => (p.kind ? { ...p, lvl: Math.max(0, Math.min(8, p.lvl + d)) } : p)) : null));
  /** Enter in a list: the next item (the rest of the line goes with it); on an empty item, out a level or out of the list. */
  function listEnter() {
    const v = hwTa.value, s = hwTa.selectionStart, e = hwTa.selectionEnd;
    const ls = v.lastIndexOf('\n', s - 1) + 1, le0 = v.indexOf('\n', ls), le = le0 < 0 ? v.length : le0;
    if (e > le) return false;
    const p = listLine(v.slice(ls, le));
    if (!p.kind) return false;
    const at = caretAt(v, e);
    if (!p.content.trim()) {
      const q = p.lvl ? { ...p, lvl: p.lvl - 1 } : { ...p, kind: null };
      return listSet(v.slice(0, ls) + listItem(q.lvl, q.kind, 1, '') + v.slice(le), at.li, 0);
    }
    const cut = Math.max(ls + p.prefix, s);
    return listSet(v.slice(0, cut) + '\n' + listItem(p.lvl, p.kind, 1, v.slice(Math.max(cut, e), le)) + v.slice(le), at.li + 1, 0);
  }
  /** ⌫ right after an item's marker: the marker goes (the text stays, at its level). */
  function listBackspace() {
    const v = hwTa.value, s = hwTa.selectionStart;
    if (s !== hwTa.selectionEnd) return false;
    const ls = v.lastIndexOf('\n', s - 1) + 1, le0 = v.indexOf('\n', ls), le = le0 < 0 ? v.length : le0;
    const p = listLine(v.slice(ls, le));
    if (!p.kind || s !== ls + p.prefix) return false;
    return listSet(v.slice(0, ls) + listItem(p.lvl, null, 1, p.content) + v.slice(le), caretAt(v, s).li, 0);
  }
  const padBksp = () => listBackspace() || padBackspace();
  const HW_KEYS = {
    bksp: padBksp,
    tab: () => listShift(1) || padTab(),
    outdent: () => listShift(-1) || padOutdent(),
    enter: () => listEnter() || padEnter(),
    bullets: () => listToggle('bullet'),
    numbers: () => listToggle('number'),
    next: () => (padNextLine(), true),
  };
  let hwRepeat = 0, hwPressed = null;
  const stopRepeat = () => {
    clearTimeout(hwRepeat);
    clearInterval(hwRepeat);
    hwRepeat = 0;
    hwPressed = null;
  };
  // keys act as they're pressed and keep the cursor (and the keyboard, if it's up) in the box; ⌫ held keeps deleting
  $('#hw').addEventListener('pointerdown', (e) => {
    const k = e.target.closest('[data-hw-key]'), st = e.target.closest('[data-hw-step]'), fc = e.target.closest('[data-hw-face]');
    if (!k && !st && !fc) return;
    e.preventDefault();
    if (fc) return setPadFace({ [fc.dataset.hwFace]: !HW.face[fc.dataset.hwFace] });
    if (st) return padStep(+st.dataset.hwStep);
    stopRepeat();
    if (!HW_KEYS[k.dataset.hwKey]() || k.dataset.hwKey !== 'bksp') return;
    hwPressed = k;
    hwRepeat = setTimeout(() => (hwRepeat = setInterval(() => padBksp() || stopRepeat(), 70)), 420);
  });
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => hwPressed && stopRepeat());
  // sliding off the key stops it too
  $('#hw').addEventListener('pointerout', (e) => hwPressed && !(e.relatedTarget && hwPressed.contains(e.relatedTarget)) && stopRepeat());
  // a key used from a keyboard (Space / Enter on the button)
  $('#hw').addEventListener('click', (e) => {
    const k = e.target.closest('[data-hw-key]'), st = e.target.closest('[data-hw-step]'), fc = e.target.closest('[data-hw-face]');
    if (e.detail !== 0) return;
    if (k) HW_KEYS[k.dataset.hwKey]();
    else if (st) padStep(+st.dataset.hwStep);
    else if (fc) setPadFace({ [fc.dataset.hwFace]: !HW.face[fc.dataset.hwFace] });
  });
  // a keyboard's Tab indents in the box (Shift+Tab takes it back)
  hwTa.addEventListener('keydown', (e) => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) listShift(-1) || padOutdent();
      else listShift(1) || padTab();
    } else if (e.key === 'Enter' && !e.shiftKey) {
      if (listEnter()) e.preventDefault();
    } else if (e.key === 'Backspace') {
      if (listBackspace()) e.preventDefault();
    }
  });
  // writing (Scribble), typing or pasting: the markers and numbers follow
  hwTa.addEventListener('input', (e) => !e.isComposing && listTidy());
  $('#hw-color').addEventListener('input', () => {
    if (!HW.edit) store.set('pe:hwColor', hwColor());
    padDraw();
    showPadTarget();
  });
  $('#hw-text').addEventListener('input', () => showPadTarget());
  window.addEventListener('resize', () => {
    if (!HW.open) return;
    sizePad();
    drawPadCaret();
  });
  // the on-screen keyboard: keep the pad above it
  if (window.visualViewport) {
    const lift = () => {
      if (!HW.open) return;
      const vv = window.visualViewport;
      $('#hw').style.bottom = `${Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop))}px`;
    };
    window.visualViewport.addEventListener('resize', lift);
    window.visualViewport.addEventListener('scroll', lift);
  }

  /** Check items off (or back on): one undo step. */
  function setDone(items, on) {
    const list = items.filter((it) => !!it.done !== on);
    if (!list.length) return 0;
    pushUndo();
    const now = new Date().toISOString(), pages = new Set(), who = state.author || '';
    for (const it of list) {
      if (it.fin) {
        // a space's finish: on the space (and its copies on other sheets)
        for (const sp of it.spaces) {
          const f = { ...(sp.space.fin || {}) };
          const c = { ...(f[it.fin] || {}) };
          if (on) Object.assign(c, { at: now, by: who });
          else {
            delete c.at;
            delete c.by;
          }
          if (Object.keys(c).length) f[it.fin] = c;
          else delete f[it.fin];
          if (Object.keys(f).length) sp.space.fin = f;
          else delete sp.space.fin;
          pages.add(sp.page);
        }
        it.done = on;
        continue;
      }
      const a = it.a;
      pages.add(a.page);
      if (a.type === 'count') {
        // one date per point; "Completed" on the whole count once every point is
        const n = a.points.length, d = {}, by = {};
        for (let k = 0; k < n; k++) {
          const v = (a.donePts && a.donePts[k]) || (a.status === 'Completed' ? a.doneAt || now : null);
          if (!v) continue;
          d[k] = v;
          const w = (a.donePtsBy && a.donePtsBy[k]) || (a.status === 'Completed' ? a.doneBy : '');
          if (w) by[k] = w;
        }
        delete by[it.k];
        if (on) {
          d[it.k] = now;
          if (who) by[it.k] = who;
        } else delete d[it.k];
        const nd = Object.keys(d).length;
        if (nd) a.donePts = d;
        else delete a.donePts;
        if (Object.keys(by).length) a.donePtsBy = by;
        else delete a.donePtsBy;
        if (nd === n) {
          if (a.status !== 'Completed') {
            a.status = 'Completed';
            a.doneAt = now;
            a.doneBy = who;
          }
        } else if (a.status === 'Completed') {
          a.status = '';
          delete a.doneAt;
          delete a.doneBy;
        }
      } else if (on) {
        a.status = 'Completed';
        a.doneAt = now;
        a.doneBy = who;
      } else {
        a.status = '';
        delete a.doneAt;
        delete a.doneBy;
      }
      it.done = on;
    }
    changed([...pages]);
    return list.length;
  }

  /* the full-screen matrix */
  function openCompletion() {
    if (!state.doc) return toast('Open a PDF first');
    // a writing pad left open with nothing on it would only sit hidden behind the matrix
    if (HW.open && !HW.strokes.length && !$('#hw-text').value.trim()) closePad();
    $('#cm-back').hidden = true;
    $('#completion').hidden = false;
    renderCompletion();
  }
  function closeCompletion(keepBack) {
    $('#completion').hidden = true;
    $('#cm-back').hidden = !keepBack;
    if (!keepBack) cm.drawer = null; // ✕ starts fresh next time; "Back to Completion" returns to the same list
  }
  /** "2/3" — or for products measured in SF / LF: "45 / 120 SF" (installed / drawn). */
  function cellText(c, cell, cls) {
    const plain = `${cls === 'all' ? '✓ ' : ''}${cell.done}/${cell.n}`;
    if (c.kind !== 'area' && c.kind !== 'length') return plain;
    const qt = new Map(), qd = new Map();
    for (const it of cell.items) {
      if (!it.qty) continue;
      addQ(qt, it.qty.unit, it.qty.v);
      if (it.done) addQ(qd, it.qty.unit, it.qty.v);
    }
    if (!qt.size) return plain;
    if (cls === 'all') return `✓ ${fmtQ(qt)}`;
    if (cls === 'none') return fmtQ(qt);
    const [u, t] = firstQ(qt);
    return qt.size === 1 ? `${fmtNum(qd.get(u) || 0, u)} / ${fmtNum(t, u)} ${u}` : `${fmtQ(qd)} / ${fmtQ(qt)}`;
  }
  const cmBar = (d, n) => `<i class="cm-prog"><i style="width:${cmPct(d, n)}%"></i></i>`;
  const rowTitle = (r) => (r.path.length ? r.path[r.path.length - 1].name : 'Not in a space');
  const pathText = (path) => path.map((x) => x.name).join(' › ');
  function renderCompletion() {
    if ($('#completion').hidden) return;
    const M = (cm.model = cmModel());
    if (document.activeElement !== $('#cm-filter')) $('#cm-filter').value = cm.filter;
    $$('#cm-show [data-cms]').forEach((b) => b.classList.toggle('active', b.dataset.cms === cm.show));
    $('#cm-sum').textContent = M.total ? `${M.done} of ${M.total} done · ${cmPct(M.done, M.total)}%` : '';
    $('#cm-undo').disabled = !state.undo.length;
    $('#cm-vis-mat').classList.toggle('active', !!state.showMaterials);
    $('#cm-vis-sp').classList.toggle('active', state.showSpaces !== false);
    renderPhaseControls();
    const wrap = $('#cm-wrap');
    const st = wrap.scrollTop, sl = wrap.scrollLeft;
    const T = M.tierCols, nT = T.length;
    // the level columns stay on the left while the rest scrolls
    const tw = Math.max(84, Math.min(124, Math.floor((wrap.clientWidth || window.innerWidth) * 0.13)));
    const pin = (k) => `left:${k * tw}px;width:${tw}px;min-width:${tw}px;max-width:${tw}px`;
    let h = '';
    if (!M.hasSpaces) h += '<div class="cm-note">No spaces yet. Draw the floors, apartments and rooms in the <button class="linkish" data-cm-spaces>Spaces</button> tab — each one gets a row, with each of its levels in a column.</div>';
    if (!M.allRows.length) {
      h += '<div class="cm-empty"><b>Nothing to check off yet</b><p>Every room gets its floor, wall, base and ceiling finishes. Mark up what else you track: for example a <b>Count</b> with the subject <i>Grab Bars</i> and a point on each one, or a cloud with the subject <i>Cabinets</i> in each kitchen. Every subject becomes a column.</p></div>';
    } else if (!M.cols.length && cm.phase) {
      h += `<div class="cm-empty"><b>Nothing in ${cm.phase === NO_PHASE ? 'no phase' : esc(cm.phase)}</b><p>Put items in this phase from their cards (tap a column heading), or <button class="linkish" data-ph-all>show all phases</button>.</p></div>`;
    } else if (!M.cols.length) {
      h += '<div class="cm-empty"><b>All columns are hidden</b><p>Tap <button class="linkish" data-cm-cols>Columns…</button> to choose what to track.</p></div>';
    } else {
      const cur = cm.drawer || {};
      // by phase: a row of phases above the item columns, each phase's progress, a line between phases
      const phased = cmSortMode() === 'phase' && M.cols.some((c) => c.phase);
      const runs = phased ? phaseRuns(M.cols) : [];
      const phStart = new Set(runs.slice(1).map((g) => g.from));
      const pc = (j) => (phStart.has(j) ? ' ph0' : '');
      h += `<table class="cm-table${phased ? ' phased' : ''}"><thead>`;
      if (phased) {
        h += `<tr class="cm-phrow"><th class="cm-tc cm-corner last cm-phc" colspan="${nT}" style="left:0;width:${nT * tw}px;min-width:${nT * tw}px;max-width:${nT * tw}px">Phase</th>`;
        for (const g of runs) {
          const tip = g.phase ? `${g.phase}: ${g.done} of ${g.n} done — tap to show only this phase` : 'Items with no phase — tap to show only them';
          h += `<th class="cm-ph${g.phase ? '' : ' none'}${pc(g.from)}${cm.phase ? ' on' : ''}" colspan="${g.span}" data-ph="${esc(g.phase || NO_PHASE)}" title="${esc(tip)}"><span class="cm-phn">${esc(g.phase || 'No phase')}</span>${g.n ? `<span class="cm-phs">${g.done}/${g.n} · ${cmPct(g.done, g.n)}%</span>` : ''}</th>`;
        }
        h += '<th class="cm-pcol cm-phc"></th></tr>';
      }
      h += '<tr>';
      T.forEach((t, k) => (h += `<th class="cm-tc cm-corner${k === nT - 1 ? ' last' : ''}" style="${pin(k)}">${esc(tierName(t))}</th>`));
      M.cols.forEach((c, j) => {
        h += `<th class="cm-col${c.fin ? ' fin' : ''}${cur.col === c.key && cur.row == null ? ' cur' : ''}${pc(j)}" data-c="${j}" title="${esc(c.name)} in every space${c.phase ? ` · ${esc(c.phase)}` : ''}">${!phased && c.phase ? `<span class="cm-cph">${esc(c.phase)}</span>` : ''}<span class="cm-cn">${c.fin ? '' : styleSwatch(c.key)}${esc(c.name)}</span><span class="cm-cc">${c.done}/${c.n}</span>${(c.kind === 'area' || c.kind === 'length') && c.qTot.size ? `<span class="cm-cq">${esc(fmtQ(c.qTot))}</span>` : ''}${cmBar(c.done, c.n)}${c.fin ? '' : typeChips(typeDetails(c.key))}` +
          (!c.fin && c.kind ? `<button type="button" class="cm-eye${materialShown(c.key) ? ' on' : ''}" data-vis="${esc(c.key)}" title="${materialShown(c.key) ? 'Shown on the drawing — tap to hide' : 'Hidden on the drawing — tap to show'}">${materialShown(c.key) ? '👁' : '🚫'}</button>` : '') + '</th>';
      });
      h += '<th class="cm-pcol">Done</th></tr></thead><tbody>';
      if (!M.rows.length) h += `<tr><td class="cm-none-row" colspan="${nT + M.cols.length + 1}">No spaces match.</td></tr>`;
      let prev = null;
      for (const g of M.groups) {
        if (g.key) h += `<tr class="cm-grp"><th colspan="${nT + M.cols.length + 1}"><span class="cm-gname"><b>${esc(g.name)}</b>${g.n ? `<span class="cm-gsum">${g.done}/${g.n} done · ${cmPct(g.done, g.n)}%</span>` : ''}</span></th></tr>`;
        for (const r of g.rows) {
          const isCur = cur.row === r.key && cur.col == null;
          h += `<tr${isCur ? ' class="cur-row"' : ''}>`;
          if (!r.path.length) h += `<th class="cm-tc other last" colspan="${nT}" data-r="${r.i}" style="left:0">Not in a space</th>`;
          else {
            // a level repeated from the row above is shown lighter, so each new floor / apartment stands out
            let same = !!prev && prev.path.length > 0;
            T.forEach((t, k) => {
              const name = M.nameAt(r, t);
              same = same && M.nameAt(prev, t) === name;
              h += `<th class="cm-tc${same && name ? ' rep' : ''}${k === nT - 1 ? ' last' : ''}" data-r="${r.i}" style="${pin(k)}" title="${esc(pathText(r.path))}">${esc(name)}</th>`;
            });
          }
          prev = r;
          M.cols.forEach((c, j) => {
            const cell = r.cells.get(c.key);
            const here = (cur.row === r.key && cur.col === c.key ? ' cur' : '') + pc(j);
            if (c.fin) {
              const it = cell && cell.items[0], f = r.fin[c.fin];
              if (it) {
                const txt = it.value ? (it.from ? `<i>${esc(it.value)}</i>` : esc(it.value)) : it.done ? '' : '—';
                const tip = `${c.name}: ${it.value || 'not filled in'}${it.from ? ` (from ${it.from})` : ''}${it.done ? ' — done' : ''}`;
                h += `<td class="cm-c fin${pc(j)} ${it.done ? 'all' : 'none'}" data-r="${r.i}" data-c="${j}" title="${esc(tip)}"><span>${it.done ? (it.value ? '✓ ' : '✓') : ''}${txt}${f.qty ? `<small>${esc(fmtQ(f.qty))}</small>` : ''}</span></td>`;
              } else if (f && f.v) {
                h += `<td class="cm-c fin spec${pc(j)}" data-r="${r.i}" data-c="${j}" title="${esc(f.na ? 'Not applicable' : 'The rooms inside use this unless they have their own')}"><span>${esc(f.v)}</span></td>`;
              } else h += `<td class="cm-c empty${pc(j)}"></td>`;
              return;
            }
            if (!cell) {
              h += r.path.length && r.spaces.length
                ? `<td class="cm-c empty mk${here}" data-r="${r.i}" data-c="${j}" title="${esc(`No ${c.name} in ${rowTitle(r)} yet — tap to mark it up here`)}"><span>＋</span></td>`
                : `<td class="cm-c empty${pc(j)}"></td>`;
            } else {
              const cls = cell.done === cell.n ? 'all' : cell.done ? 'part' : 'none';
              h += `<td class="cm-c ${cls}${here}" data-r="${r.i}" data-c="${j}"><span>${esc(cellText(c, cell, cls))}</span></td>`;
            }
          });
          h += `<td class="cm-p" data-r="${r.i}">${r.n ? `<span>${cmPct(r.done, r.n)}%</span>${cmBar(r.done, r.n)}<em>${r.done}/${r.n}</em>` : ''}</td></tr>`;
        }
      }
      h += `</tbody><tfoot><tr><th class="cm-tc last" colspan="${nT}" style="left:0">Total</th>${M.cols.map((c, j) => `<td${pc(j) ? ' class="ph0"' : ''}>${c.done}/${c.n}${(c.kind === 'area' || c.kind === 'length') && c.qTot.size ? `<small>${esc(fmtQ(c.qTot))}</small>` : ''}</td>`).join('')}` +
        `<td class="cm-p">${M.total ? `<span>${cmPct(M.done, M.total)}%</span>${cmBar(M.done, M.total)}` : ''}</td></tr></tfoot></table>`;
    }
    wrap.innerHTML = h;
    // the item headings stay under the row of phases while the matrix scrolls
    const phr = wrap.querySelector('tr.cm-phrow');
    if (phr) wrap.querySelector('.cm-table').style.setProperty('--phh', `${phr.getBoundingClientRect().height}px`);
    wrap.scrollTop = st;
    wrap.scrollLeft = sl;
    renderCmDrawer();
    if (cm.reveal) {
      cm.reveal = false;
      const el = wrap.querySelector('tr.cur-row, td.cur');
      const sheet = $('#cm-drawer');
      if (el && !sheet.hidden) {
        const rr = el.getBoundingClientRect(), top = sheet.getBoundingClientRect().top;
        // the list slides up from the bottom on narrow screens: scroll the row above it
        if (top > wrap.getBoundingClientRect().top + 40 && rr.bottom > top - 8) wrap.scrollTop += rr.bottom - top + 16;
      }
    }
  }

  /* the side drawer: a space's finishes and items (or a cell's, or a column's), with a check box each */
  function cmDrawerItems() {
    const d = cm.drawer, M = cm.model;
    if (!d || !M) return null;
    const row = d.row != null ? M.allRows.find((r) => r.key === d.row) : null;
    const col = d.col != null ? M.cols.find((c) => c.key === d.col) : null;
    if ((d.row != null && !row) || (d.col != null && !col)) return null;
    const pick = (r) => (r.cells.get(col.key) || { items: [] }).items;
    let items;
    if (row && col) items = pick(row).slice();
    else if (row) items = row.items.slice();
    else items = M.rows.flatMap(pick);
    const order = new Map(M.cols.map((c, j) => [c.key, j]));
    const ck = (it) => (it.fin ? 'fin:' + it.fin : it.subject.toLowerCase());
    items.sort((x, y) => (row ? 0 : (x.row.i || 0) - (y.row.i || 0)) || (col ? 0 : (order.get(ck(x)) || 0) - (order.get(ck(y)) || 0)) ||
      (x.a.id === y.a.id ? x.k - y.k : cmCmp(cmItemName(x), cmItemName(y))));
    return { row, col, items };
  }
  function cmItemHTML(it, i, pins) {
    const a = it.a, pin = cmPinOf(it, pins), info = doneInfo(it);
    return `<div class="cm-it${it.done ? ' done' : ''}">` +
      `<button type="button" class="cm-chk" data-chk="${i}" aria-pressed="${it.done ? 'true' : 'false'}" aria-label="${it.done ? 'Done — tap to undo' : 'Check off'}"></button>` +
      `<div class="cm-it-main" data-chk="${i}"><b>${esc(cmItemName(it))}</b><span class="muted small">${esc(sheetText(it.page))}</span>` +
      (!it.fin && a.comment && it.k < 0 && !a.punch ? `<span class="cm-it-note">${esc(a.comment.slice(0, 160))}</span>` : '') +
      (!it.fin && a.item ? `<span class="cm-it-own">This one: ${esc(factsText(a.item) || (a.item.spec ? 'its own specification' : 'its own notes'))}</span>` : '') +
      (it.done ? `<span class="cm-it-when">✓ Completed${info.when ? ' ' + esc(cmDay(info.when)) : ''}${info.by ? ' · ' + esc(info.by) : ''}</span>` : '') +
      '</div>' +
      (pin ? `<button type="button" class="cm-pin" data-pin="${esc(pin.id)}" style="--st:${G.PUNCH_COLORS[pin.punch.status || 'Open'] || '#777'}" title="Show punch item #${pin.punch.no}">#${pin.punch.no}</button>` : '') +
      (!it.fin && (isMaterial(a) || a.hidden) ? (() => {
        // dimmed while its whole material is hidden
        const byMat = !a.hidden && isMaterial(a) && !materialShown(markupTypeKey(a));
        const tip = a.hidden ? 'Hidden — tap to show it' : byMat ? `Hidden with every ${it.subject} — tap to hide just this one` : 'Tap to hide just this one';
        return `<button type="button" class="cm-eye-sm${a.hidden ? '' : ' on'}${byMat ? ' dim' : ''}" data-hide="${esc(a.id)}" title="${esc(tip)}${a.type === 'count' ? ' (the whole count)' : ''}">${a.hidden ? '🚫' : '👁'}</button>`;
      })() : '') +
      `<button type="button" class="btn small" data-go="${i}">Show</button></div>`;
  }
  /** A space's floor, wall, base and ceiling: what they are (typed here), and a check box when done. */
  function cmFinHTML(row, items, pins) {
    const fins = FINISHES.filter(([fin]) => cm.model.cols.some((c) => c.fin === fin));
    if (!row.spaces.length || !fins.length) return '';
    let h = `<div class="cm-ih">Finishes${row.leaf ? '' : '<span class="cm-ih-note"> — the rooms inside use these unless they have their own</span>'}</div>`;
    for (const [fin, label] of fins) {
      const f = row.fin[fin] || {}, own = finOwn(row.spaces, fin);
      const i = items.findIndex((x) => x.fin === fin), it = items[i];
      const pin = it && cmPinOf(it, pins);
      const ph = !own && f.v ? `${f.v}${f.from ? ` (from ${f.from})` : ''}` : `e.g. ${FIN_EXAMPLE[fin]} — or N/A`;
      h += `<div class="cm-it cm-fin${it && it.done ? ' done' : ''}">` +
        (it ? `<button type="button" class="cm-chk" data-chk="${i}" aria-pressed="${it.done ? 'true' : 'false'}" aria-label="${it.done ? 'Done — tap to undo' : 'Check off'}"></button>` : '<span class="cm-chk off" aria-hidden="true"></span>') +
        `<label class="cm-it-main"><b>${esc(label)}</b><input type="text" class="cm-fin-v" data-fin-v="${fin}" value="${esc(own)}" placeholder="${esc(ph)}" autocomplete="off" enterkeyhint="done" />` +
        (it && it.done ? `<span class="cm-it-when">✓ Completed ${esc(cmDay(it.at))}${it.by ? ' · ' + esc(it.by) : ''}</span>` : '') +
        (f.v && !f.na ? (() => {
          const dk = finTypeKey(f.v), dd = typeDetails(dk);
          const kind = measureOf(dk, cm.model) || (fin === 'floor' || fin === 'ceiling' ? 'area' : 'length');
          const [tool, tl] = MEASURES[kind].tools[0];
          return `<span class="cm-fin-det">${typeChips(dd)}${f.qty ? `<span class="dchip qty">📐 ${esc(fmtQ(f.qty))}</span>` : ''}` +
            `<button type="button" class="btn small mk" data-mk="${tool}" data-mk-key="${esc(dk)}" data-mk-name="${esc(String(f.v).trim())}" data-mk-room="${esc(row.key)}" title="${esc(tl)}: draw ${esc(f.v)} in this room">📐 ${f.qty ? 'Measure more' : 'Measure'}</button>` +
            `<button type="button" class="linkish small" data-det-edit="${esc(dk)}" data-det-name="${esc(f.v)}">${hasDetails(dd) ? 'Details' : 'Add details'} for ${esc(f.v)}…</button></span>`;
        })() : '') + '</label>' +
        (pin ? `<button type="button" class="cm-pin" data-pin="${esc(pin.id)}" style="--st:${G.PUNCH_COLORS[pin.punch.status || 'Open'] || '#777'}" title="Show punch item #${pin.punch.no}">#${pin.punch.no}</button>` : '') +
        '</div>';
    }
    return h;
  }
  /** A room's list: each item you track, how much is here, and its tools to mark it up in this room. */
  function cmMarkupHereHTML(row) {
    const cols = cm.model.cols.filter((c) => !c.fin);
    if (!row.spaces.length || !cols.length) return '';
    let h = '<div class="cm-ih">Mark up in this room</div><div class="cm-mkhere">';
    const byPh = cmSortMode() === 'phase' && cols.some((c) => c.phase);
    let lastPh = null;
    for (const c of cols) {
      if (byPh && (c.phase || '') !== lastPh) {
        lastPh = c.phase || '';
        h += `<div class="cm-mkph">${esc(lastPh || 'No phase')}</div>`;
      }
      const cell = row.cells.get(c.key);
      const have = cell ? cellText(c, cell, cell.done === cell.n ? 'all' : cell.done ? 'part' : 'none') : '';
      const tools = c.kind ? MEASURES[c.kind].tools : [['?', '📐 Mark up…']];
      h += `<div class="cm-mkrow"><span class="cm-mkn">${styleSwatch(c.key)}<b>${esc(c.name)}</b><span class="muted small">${have ? esc(have) + ' here' : 'nothing here yet'}</span></span><span class="cm-mkb">` +
        tools.map(([tool, label]) => `<button type="button" class="btn small mk" data-mk="${tool}" data-mk-key="${esc(c.key)}" data-mk-name="${esc(c.name)}" data-mk-room="${esc(row.key)}" title="Mark up ${esc(c.name)} in ${esc(rowTitle(row))}">${label}</button>`).join('') + '</span></div>';
    }
    return h + '</div>';
  }
  function renderCmDrawer() {
    const box = $('#cm-drawer');
    const r = cmDrawerItems();
    $('#completion').classList.toggle('with-drawer', !!r);
    if (!r) {
      cm.drawer = null;
      cm.list = [];
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const { row, col, items } = r;
    cm.list = items;
    const pins = cmPins();
    const nDone = items.filter((it) => it.done).length;
    $('#cm-dtitle').textContent = row && col ? `${rowTitle(row)} · ${col.name}` : row ? rowTitle(row) : `${col.name} — all spaces`;
    $('#cm-dsub').textContent = [row && row.path.length > 1 ? pathText(row.path.slice(0, -1)) : '', row && row.path.length ? `Location: ${spaceLocation(row.path)}` : '',
      items.length ? `${nDone} of ${items.length} done` : ''].filter(Boolean).join(' · ');
    $('#cm-all').disabled = nDone === items.length;
    $('#cm-none').disabled = !nDone;
    const open = items.filter((it) => !it.done && !cmPinOf(it, pins)).length;
    $('#cm-dpunch').textContent = `📍 Punch open (${open})`;
    $('#cm-dpunch').disabled = !open;
    const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.finV : null;
    let h = '';
    if (col) h += cmPhasePickHTML(col);
    if (col && !col.fin) h += detailsCard(col.key, col.name, typeDetails(col.key), row ? row.key : null);
    else if (col && col.fin) {
      // each finish in the column (LVT-1, CPT-1…) with its details
      const codes = new Map();
      for (const it of items) {
        const k = typeKeyOf(it);
        if (k && !codes.has(k)) codes.set(k, it.value.trim());
      }
      for (const [k, v] of codes) h += detailsCard(k, v, typeDetails(k));
    }
    if (row && !col && row.spaces.length) {
      const on = !!(state.showIn && state.showIn[row.key]);
      h += '<div class="cm-room-acts"><button type="button" class="btn small" data-room-go title="This room on the drawing">🗺 Show on plan</button>' +
        `<button type="button" class="btn small cm-showin${on ? ' on' : ''}" data-showin="${esc(row.key)}" aria-pressed="${on}" title="Every markup in this room on the drawing — even what's hidden elsewhere">👁 ${on ? "Showing what's marked up here" : "Show what's marked up here"}</button></div>`;
    }
    if (row && !col) h += cmFinHTML(row, items, pins);
    if (row && !col) h += cmMarkupHereHTML(row);
    if (row && col && !col.fin && !items.length) h += `<p class="muted small cm-nothing">No ${esc(col.name)} in ${esc(rowTitle(row))} yet — tap a tool above to mark it up here.</p>`;
    let last = null;
    items.forEach((it, i) => {
      if (it.fin && row && !col) return; // listed with the finishes above
      const head = !col ? it.subject : !row ? (it.row.path.length ? pathText(it.row.path) : 'Not in a space') : null;
      if (head != null && head !== last) {
        h += `<div class="cm-ih">${esc(head)}${!col && !it.fin ? typeChips(typeDetails(it.subject.toLowerCase())) : ''}</div>`;
        last = head;
      }
      h += cmItemHTML(it, i, pins);
    });
    // the box being written in stays put (same room): on iPad, replacing it closes the keyboard / Scribble
    const list = $('#cm-items'), roomKey = row && !col ? row.key : '';
    const keep = focused && list.dataset.room === roomKey ? `[data-fin-v="${focused}"]` : null;
    setKeepingField(list, h || '<p class="muted small">Nothing here.</p>', keep);
    list.dataset.room = roomKey;
  }
  /** New content for a box — except the text box being written in (and what holds it), which stays where it is,
   *  focused, with what's been written so far: on iPad, taking it out of the page closes the keyboard or Scribble,
   *  and a box focused again by the app doesn't bring the keyboard back. */
  function setKeepingField(box, html, sel) {
    const live = sel ? box.querySelector(sel) : null;
    if (!live || document.activeElement !== live) {
      box.innerHTML = html;
      return;
    }
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const fresh = tpl.content.querySelector(sel);
    const chain = (el, top) => {
      const c = [];
      for (let n = el; n && n !== top; n = n.parentNode) c.unshift(n);
      return c;
    };
    const a = chain(live, box), b = fresh ? chain(fresh, tpl.content) : [];
    if (!fresh || a.length !== b.length || a.some((n, k) => n.tagName !== b[k].tagName)) {
      // laid out differently now: the new box gets what's being written (focused again by the app)
      const v = live.value, s = live.selectionStart, e = live.selectionEnd;
      box.innerHTML = html;
      const el = box.querySelector(sel);
      if (el) {
        el.value = v;
        el.focus();
        try { el.setSelectionRange(s, e); } catch (err) { /* ignore */ }
      }
      return;
    }
    // level by level down to the text box: what's around it is the new content, it and its holders stay
    let oldP = box, newP = tpl.content;
    a.forEach((keepEl, k) => {
      const from = b[k];
      for (const n of [...oldP.childNodes]) if (n !== keepEl) n.remove();
      for (const n of [...newP.childNodes]) {
        if (n === from) break;
        oldP.insertBefore(n, keepEl);
      }
      for (let n = from.nextSibling; n;) {
        const next = n.nextSibling;
        oldP.append(n);
        n = next;
      }
      // the new attributes (class, placeholder…); the text box keeps what's written in it
      for (const at of [...keepEl.attributes]) if (!from.hasAttribute(at.name)) keepEl.removeAttribute(at.name);
      for (const at of [...from.attributes]) if (keepEl.getAttribute(at.name) !== at.value && !(keepEl === live && at.name === 'value')) keepEl.setAttribute(at.name, at.value);
      oldP = keepEl;
      newP = from;
    });
  }
  function zoomToPoint(page, pt) {
    const pg = state.pages[page];
    if (!pg) return;
    if (state.viewMode === 'single' && page !== state.current) goToPage(page, true);
    viewer.scrollTo({ left: pg.el.offsetLeft + pt[0] * state.scale - viewer.clientWidth / 2, top: pg.el.offsetTop + pt[1] * state.scale - viewer.clientHeight / 2, behavior: 'smooth' });
  }
  /** A ring that pulses where the item is, so it's easy to spot on a busy sheet. */
  function pulseAt(page, pt) {
    const pg = state.pages[page];
    if (!pg || !pg.layers) return;
    const r = 22 / state.scale;
    const el = svgEl('circle', { cx: pt[0], cy: pt[1], r, fill: 'none', stroke: '#2e7d32', 'stroke-width': 4 / state.scale, class: 'cm-pulse' });
    pg.layers.sel.append(el);
    setTimeout(() => el.remove(), 2200);
  }
  /** Show an item (or a space) on the drawing; "Back to Completion" brings the matrix back. */
  function cmShow(it) {
    closeCompletion(true);
    if (state.tool !== 'select') setTool('select');
    if (state.viewMode === 'single' && it.page !== state.current) goToPage(it.page, true);
    select(it.a.id);
    const pt = it.k >= 0 ? it.pt : anchorOf(it.a);
    if (it.k >= 0) zoomToPoint(it.page, pt);
    else zoomToMarkup(it.a);
    pulseAt(it.page, pt);
  }

  /** Columns: the finishes and which subjects are tracked. */
  async function cmColumnsDialog() {
    const cols = [...FINISHES.map(([fin, name]) => ({ key: 'fin:' + fin, fin, name })), ...cmColumns(trackItems())];
    const r = await dialog({
      title: 'Columns',
      html: '<p class="muted small">Floor, wall, base and ceiling are on every room. Each markup subject is a column too — tick the ones you track (grab bars, cabinets, appliances…). Notes and measurements start unticked.</p>' +
        `<div class="cm-colpick">${cols.map((c, j) => `<label class="check"><input type="checkbox" data-cmcol="${j}"${cmShown(c, finishCodesInUse()) ? ' checked' : ''} /> <span>${esc(c.name)}</span>${c.fin ? '' : ` <span class="muted small">${c.n}</span>`}${phaseOf(c.key) ? ` <span class="cm-cph inline">${esc(phaseOf(c.key))}</span>` : ''}</label>`).join('')}</div>`,
      ok: 'Save',
    });
    if (!r) return;
    const pref = store.get('pe:cmCols', {});
    $$('#dlg-body [data-cmcol]').forEach((el) => (pref[cols[+el.dataset.cmcol].key] = el.checked));
    store.set('pe:cmCols', pref);
    if (cm.drawer && cm.drawer.col && pref[cm.drawer.col] === false) cm.drawer = null;
    renderCompletion();
  }

  /** What isn't done yet → punch items (each at its spot, with its space). Already punched ones are skipped. */
  async function cmPunchOpen(items) {
    const pins = cmPins();
    const open = items.filter((it) => !it.done && !cmPinOf(it, pins));
    if (!open.length) return toast(items.some((it) => !it.done) ? 'The open items are on the punch list already' : 'Everything here is done — nothing to punch', 4000);
    refreshTradeList();
    const r = await dialog({
      title: `Punch ${open.length} open item${open.length > 1 ? 's' : ''}`,
      html: '<p class="muted small">Each one becomes a numbered punch item at its spot on the drawing, with its location — the start of the punch list. A room\'s floor, wall, base or ceiling gets a pin in the middle of the room. Items already on the punch list are skipped.</p>',
      fields: [
        { name: 'desc', label: 'Description', value: 'Not complete', attrs: { placeholder: 'e.g. Not installed', autocomplete: 'off' } },
        { name: 'trade', label: 'Trade / responsible (optional)', value: '', attrs: { list: 'punch-trades', autocomplete: 'off', placeholder: 'e.g. Carpentry' } },
      ],
      ok: 'Add to punch list',
    });
    if (!r) return;
    pushUndo();
    const trade = r.trade.trim(), what = r.desc.trim(), now = new Date().toISOString(), pages = new Set();
    const r2c = (q) => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100];
    let no = nextPunchNo();
    const first = no;
    const pinAt = (page, pt, desc, of) => {
      const pg = state.pages[page];
      const style = clone(state.toolStyles.punch || DEFAULT_STYLES.punch);
      if (pg && +style.fontSize === DEFAULT_STYLES.punch.fontSize) style.fontSize = Math.max(14, Math.min(40, Math.round(Math.min(pg.vp.width, pg.vp.height) * 0.018)));
      state.annots.push({
        id: uid(), type: 'punch', page, points: [r2c(pt)], style, subject: 'Punch', label: '', author: state.author, created: now,
        comment: desc, status: '', punch: { no: no++, status: 'Open', trade, loc: '' }, punchOf: of,
      });
    };
    for (const it of open) {
      const desc = what ? `${cmItemName(it)} – ${what}` : cmItemName(it);
      pages.add(it.page);
      if (it.fin) pinAt(it.page, anchorOf(it.a), desc, { space: it.a.id, fin: it.fin }); // a room's finish: a pin in the room
      else if (it.k >= 0) pinAt(it.page, it.pt, desc, { id: it.a.id, k: it.k }); // a point of a count: a pin on that point
      else {
        it.a.punch = { no: no++, status: 'Open', trade, loc: '' };
        if (!it.a.comment) it.a.comment = desc;
      }
    }
    if (trade) rememberTrade(trade);
    changed([...pages]);
    toast(`${open.length} punch item${open.length > 1 ? 's' : ''} added (#${first}${open.length > 1 ? '–' + (no - 1) : ''}) — they're in the Punch tab`, 5000);
  }

  /** The matrix as Excel: the Completion sheet (a column per level, finishes, items, % done) and every item on an Items sheet. */
  async function exportCompletionExcel() {
    const M = $('#completion').hidden ? cmModel() : cm.model || cmModel();
    if (!M.cols.length || !M.rows.length) return toast('Nothing to export yet');
    const S = PE.xlsx.ST;
    const T = M.tierCols;
    const cellOf = (r, c) => {
      const cell = r.cells.get(c.key);
      if (c.fin) {
        const it = cell && cell.items[0], f = r.fin[c.fin] || {};
        const qq = f.qty ? ` · ${fmtQ(f.qty)}` : '';
        if (it) return [(it.done ? `✓ ${it.value || 'Done'}` : it.value || '') + qq, it.done ? S.cDone : S.cNone];
        return [f.v || '', S.center];
      }
      if (!cell) return ['', S.center];
      const cls = cell.done === cell.n ? 'all' : cell.done ? 'part' : 'none';
      return [cellText(c, cell, cls).replace(/^✓ /, cls === 'all' && (c.kind === 'area' || c.kind === 'length') ? '✓ ' : ''), cls === 'all' ? S.cDone : cls === 'part' ? S.cPart : S.cNone];
    };
    const rows = [], styles = [];
    for (const r of M.rows) {
      const cells = M.cols.map((c) => cellOf(r, c));
      rows.push([...T.map((t) => M.nameAt(r, t)), r.path.length ? spaceLocation(r.path) : 'Not in a space', ...cells.map((x) => x[0]), r.done, r.n, r.n ? r.done / r.n : null]);
      styles.push([...T.map(() => null), null, ...cells.map((x) => x[1]), null, null, null]);
    }
    const withPh = M.cols.some((c) => c.phase);
    const shownPh = cm.phase ? ` · ${cm.phase === NO_PHASE ? 'no phase' : cm.phase}` : '';
    const matrix = {
      name: 'Completion', title: `${state.fileName} — Completion${shownPh} (${new Date().toLocaleDateString()})`,
      band: withPh ? [{ col: T.length, span: 1, text: 'Phase' }, ...phaseRuns(M.cols).filter((g) => g.phase).map((g) => ({ col: T.length + 1 + g.from, span: g.span, text: g.phase }))] : null,
      columns: [
        ...T.map((t) => ({ header: tierName(t), width: 16, style: S.top })),
        { header: 'Location', width: 26, style: S.top },
        ...M.cols.map((c) => ({ header: c.name, width: Math.max(10, Math.min(18, c.name.length + 3)), style: S.center })),
        { header: 'Done', width: 8, style: S.int }, { header: 'Items', width: 8, style: S.int }, { header: '% Complete', width: 11, style: S.pct },
      ],
      rows, styles,
      footer: [{
        values: ['TOTAL', ...T.slice(1).map(() => ''), '', ...M.cols.map((c) => `${c.done}/${c.n}${(c.kind === 'area' || c.kind === 'length') && c.qTot.size ? ` · ${fmtQ(c.qTot)}` : ''}`), M.done, M.total, M.total ? M.done / M.total : null],
        styles: [...T.map(() => S.totalText), S.totalText, ...M.cols.map(() => S.totalCenter), S.totalInt, S.totalInt, S.totalPct],
      }],
    };
    // every item, in the same order, with every level in its own column
    const tiers = tierList();
    const pins = cmPins();
    const iRows = [], iStyles = [];
    for (const r of M.rows) {
      for (const c of M.cols) {
        for (const it of (r.cells.get(c.key) || { items: [] }).items) {
          const a = it.a, pin = cmPinOf(it, pins), info = doneInfo(it);
          iRows.push([...spaceColumns(it.path), it.path.length ? spaceLocation(it.path) : '', cmItemName(it), it.fin ? FIN_NAME[it.fin] : it.subject,
            ...(withPh ? [phaseOf(it.fin ? 'fin:' + it.fin : it.subject.toLowerCase())] : []),
            it.fin ? it.value || '' : it.k < 0 ? a.label || '' : '', it.k >= 0 ? it.k + 1 : null, it.done ? 'Completed' : 'Open', info.when ? new Date(info.when) : null,
            info.by, pageLabel(it.page), it.page + 1, pin ? pin.punch.no : null, it.fin || it.k >= 0 ? '' : a.comment || '']);
          iRows[iRows.length - 1].push(...detailCells(itemDetails(it)));
          // its quantity from the drawing (a finish: what's drawn for it in that room)
          const iq = it.fin ? firstQ(it.qtyMap) : it.qty ? [it.qty.unit, it.qty.v] : null;
          iRows[iRows.length - 1].push(iq ? Math.round(iq[1] * 100) / 100 : null, iq ? iq[0] : '');
          const st = [...tiers.map(() => null), null, null, null, ...(withPh ? [null] : []), null, null, it.done ? S.stClosed : S.stOpen];
          st[tiers.length + (withPh ? 15 : 14)] = apprStyle(itemDetails(it).appr);
          iStyles.push(st);
        }
      }
    }
    const list = {
      name: 'Items', title: `${state.fileName} — Completion items`,
      columns: [
        ...tiers.map((t) => ({ header: t, width: 15, style: S.top })),
        { header: 'Location', width: 24, style: S.top }, { header: 'Item', width: 24, style: S.top }, { header: 'Type', width: 16, style: S.top },
        ...(withPh ? [{ header: 'Phase', width: 14, style: S.top }] : []),
        { header: 'Finish / Label', width: 18, style: S.wrap }, { header: 'Point', width: 7, style: S.intTop },
        { header: 'Status', width: 12, style: S.top }, { header: 'Completed', width: 12, style: S.dateTop }, { header: 'By', width: 14, style: S.top },
        { header: 'Sheet', width: 11, style: S.top }, { header: 'Page', width: 6, style: S.intTop }, { header: 'Punch #', width: 8, style: S.intTop },
        { header: 'Comment', width: 40, style: S.wrap },
        ...DETAIL_COLS(S),
        { header: 'Quantity', width: 11, style: S.num }, { header: 'Unit', width: 6, style: S.top },
      ],
      rows: iRows, styles: iStyles,
    };
    // one row per item: its details, and how far along it is
    const dRows = [], dStyles = [];
    const seen = new Set();
    const addType = (name, d, n, done, key, ph) => {
      if (seen.has(key)) return;
      seen.add(key);
      // what's drawn for it, and how much of that is installed
      const sq = M.subjQty.get(key), tq = firstQ(sq && sq.total);
      const inst = M.finCodes.has(key) ? M.finInstalled.get(key) : sq && sq.done;
      dRows.push([name, ...(withPh ? [ph || ''] : []), ...detailCells(d), tq ? Math.round(tq[1] * 100) / 100 : null, tq ? tq[0] : '', tq && inst ? Math.round((inst.get(tq[0]) || 0) * 100) / 100 : null, n, done, n ? done / n : null]);
      const st = [];
      st[withPh ? 4 : 3] = apprStyle(d.appr);
      dStyles.push(st);
    };
    for (const c of M.cols) if (!c.fin) addType(c.name, typeDetails(c.key), c.n, c.done, c.key, c.phase);
    const fins = new Map();
    for (const r of M.rows) {
      for (const c of M.cols) {
        if (!c.fin) continue;
        for (const it of (r.cells.get(c.key) || { items: [] }).items) {
          const k = typeKeyOf(it);
          if (!k) continue;
          if (!fins.has(k)) fins.set(k, { name: `${it.value.trim()} (${FIN_NAME[it.fin].toLowerCase()})`, k, n: 0, done: 0, ph: phaseOf('fin:' + it.fin) });
          const e = fins.get(k);
          e.n++;
          if (it.done) e.done++;
        }
      }
    }
    for (const e of fins.values()) addType(e.name, typeDetails(e.k), e.n, e.done, e.k, e.ph);
    const details = {
      name: 'Item Details', title: `${state.fileName} — Items: specification, submittals, delivery`,
      columns: [{ header: 'Item', width: 24, style: S.top }, ...(withPh ? [{ header: 'Phase', width: 14, style: S.top }] : []), ...DETAIL_COLS(S), { header: 'Quantity', width: 11, style: S.int }, { header: 'Unit', width: 6, style: S.top }, { header: 'Installed', width: 11, style: S.int },
        { header: 'Items', width: 8, style: S.int }, { header: 'Done', width: 8, style: S.int }, { header: '% Complete', width: 11, style: S.pct }],
      rows: dRows, styles: dStyles,
    };
    const blob = PE.xlsx.workbook([matrix, details, list]);
    const name = `${baseName().replace(/-(markup|flattened)$/i, '')}-completion.xlsx`;
    toast(`Completion: ${M.rows.length} space${M.rows.length > 1 ? 's' : ''}, ${M.total} item${M.total === 1 ? '' : 's'}`);
    await deliverFile(blob, name, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Completion list ready');
  }

  $('#cm-close').addEventListener('click', () => closeCompletion(false));
  $('#cm-filter').addEventListener('input', (e) => {
    cm.filter = e.target.value;
    renderCompletion();
  });
  $('#cm-show').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cms]');
    if (!b) return;
    cm.show = b.dataset.cms;
    renderCompletion();
  });
  $('#cm-undo').addEventListener('click', () => undo());
  $('#cm-phase').addEventListener('change', (e) => {
    const v = e.target.value;
    if (v === '~edit') {
      e.target.value = cm.phase;
      return editPhases();
    }
    cm.phase = v;
    renderCompletion();
  });
  $('#cm-sort').addEventListener('change', (e) => {
    store.set('pe:cmSort', e.target.value);
    renderCompletion();
  });
  $('#cm-cols').addEventListener('click', cmColumnsDialog);
  $('#cm-add').addEventListener('click', addItemDialog);
  $('#cm-vis-mat').addEventListener('click', () => setShowMaterials(!state.showMaterials));
  $('#cm-vis-sp').addEventListener('click', () => setShowSpaces(state.showSpaces === false));
  $('#cm-punch').addEventListener('click', () => {
    const M = cm.model || cmModel();
    cmPunchOpen(M.rows.flatMap((r) => r.items));
  });
  $('#cm-excel').addEventListener('click', exportCompletionExcel);
  $('#cm-wrap').addEventListener('click', (e) => {
    const vb = e.target.closest('[data-vis]');
    if (vb) {
      e.stopPropagation();
      return toggleMaterial(vb.dataset.vis);
    }
    if (e.target.closest('[data-cm-spaces]')) {
      closeCompletion(false);
      return activateTab('spaces');
    }
    if (e.target.closest('[data-cm-cols]')) return cmColumnsDialog();
    const phh = e.target.closest('th[data-ph]');
    if (phh || e.target.closest('[data-ph-all]')) {
      cm.phase = phh && cm.phase !== phh.dataset.ph ? phh.dataset.ph : '';
      return renderCompletion();
    }
    const M = cm.model;
    if (!M) return;
    const cell = e.target.closest('[data-r][data-c]');
    const rh = !cell && e.target.closest('[data-r]');
    const ch = !cell && !rh && e.target.closest('th[data-c]');
    let d = null;
    if (cell) {
      const c = M.cols[+cell.dataset.c];
      // a finish cell opens the space (its floor, wall, base and ceiling together)
      d = { row: M.rows[+cell.dataset.r].key, col: c.fin ? null : c.key };
    } else if (rh) d = { row: M.rows[+rh.dataset.r].key, col: null };
    else if (ch) d = { row: null, col: M.cols[+ch.dataset.c].key };
    if (!d) return;
    const same = cm.drawer && cm.drawer.row === d.row && cm.drawer.col === d.col;
    cm.drawer = same ? null : d;
    cm.reveal = !same;
    renderCompletion();
  });
  $('#cm-dclose').addEventListener('click', () => {
    cm.drawer = null;
    renderCompletion();
  });
  $('#cm-all').addEventListener('click', () => setDone(cm.list, true));
  $('#cm-none').addEventListener('click', () => setDone(cm.list, false));
  $('#cm-dpunch').addEventListener('click', () => cmPunchOpen(cm.list));
  $('#cm-items').addEventListener('click', (e) => {
    const de = e.target.closest('[data-det-edit]');
    if (de) {
      e.preventDefault();
      return editTypeDetails(de.dataset.detEdit, de.dataset.detName);
    }
    const dt = e.target.closest('[data-det-today]');
    if (dt) return setTypeDetails(dt.dataset.detToday, { ...typeDetails(dt.dataset.detToday), onsite: todayYMD() });
    const se = e.target.closest('[data-style-edit]');
    if (se) return editItemStyle(se.dataset.styleEdit, se.dataset.detName);
    const vb = e.target.closest('[data-vis]');
    if (vb) return toggleMaterial(vb.dataset.vis);
    const hb = e.target.closest('[data-hide]');
    if (hb) {
      const a = state.annots.find((x) => x.id === hb.dataset.hide);
      if (a) toggleMarkupHidden(a);
      return;
    }
    const si = e.target.closest('[data-showin]');
    if (si) {
      const r = cmDrawerItems();
      return toggleShowIn(si.dataset.showin, r && r.row ? roomLabel(r.row.path) : '');
    }
    if (e.target.closest('[data-room-go]')) {
      const r = cmDrawerItems(), sps = r && r.row ? r.row.spaces : [];
      const sp = sps.find((x) => x.page === state.current) || sps[0];
      if (sp) cmShow({ a: sp, k: -1, page: sp.page });
      return;
    }
    const mk = e.target.closest('[data-mk]');
    if (mk) {
      e.preventDefault();
      return markupItem(mk.dataset.mkKey, mk.dataset.mkName, mk.dataset.mk, mk.dataset.mkRoom || null);
    }
    const go = e.target.closest('[data-go]');
    if (go) return cm.list[+go.dataset.go] && cmShow(cm.list[+go.dataset.go]);
    const pb = e.target.closest('[data-pin]');
    if (pb) {
      const pin = state.annots.find((x) => x.id === pb.dataset.pin);
      if (pin) cmShow({ a: pin, k: -1, page: pin.page });
      return;
    }
    const c = e.target.closest('[data-chk]');
    const it = c && cm.list[+c.dataset.chk];
    if (it) setDone([it], !it.done);
  });
  // a finish typed in: saved when you leave the box (or press Return)
  $('#cm-items').addEventListener('change', (e) => {
    const ps = e.target.closest('[data-phase-of]');
    if (ps) return pickPhase(ps);
    const inp = e.target.closest('[data-fin-v]');
    const r = inp && cmDrawerItems();
    if (!r || !r.row || !r.row.spaces.length) return;
    const key = inp.dataset.finV, v = inp.value, spaces = r.row.spaces;
    setTimeout(() => setFinishValue(spaces, key, v), 0);
  });
  $('#cm-items').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('[data-fin-v]')) {
      e.preventDefault();
      e.target.blur();
    }
  });

  /* Properties: ✓ Completed (a count: each point by its number) */
  function renderDoneProps(a) {
    const box = $('#p-done');
    box.hidden = !isTracked(a);
    if (box.hidden) return;
    const isCount = a.type === 'count';
    $('#p-done-one').hidden = isCount;
    $('#p-done-count').hidden = !isCount;
    if (!isCount) {
      const done = a.status === 'Completed';
      const b = $('#p-done-btn');
      b.classList.toggle('on', done);
      b.setAttribute('aria-pressed', done ? 'true' : 'false');
      $('#p-done-info').textContent = done ? [cmDay(a.doneAt), a.doneBy].filter(Boolean).join(' · ') || 'Status: Completed' : 'Tap once it is installed / done';
      return;
    }
    const n = a.points.length, d = a.points.filter((_, k) => pointDone(a, k)).length;
    $('#p-done-n').textContent = `Completed ${d} of ${n}`;
    const chips = a.points.map((_, k) => `<button type="button" class="done-chip${pointDone(a, k) ? ' on' : ''}" data-done-pt="${k}" title="${esc(cmSubject(a))} ${k + 1}">${k + 1}</button>`).join('');
    if ($('#p-done-chips').innerHTML !== chips) $('#p-done-chips').innerHTML = chips;
  }
  $('#p-done-btn').addEventListener('click', () => {
    const a = selected();
    if (isTracked(a) && a.type !== 'count') setDone([{ a, k: -1, done: a.status === 'Completed' }], a.status !== 'Completed');
  });
  $('#p-done-chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-done-pt]');
    const a = selected();
    if (!b || !a || a.type !== 'count') return;
    const k = +b.dataset.donePt;
    setDone([{ a, k, done: pointDone(a, k) }], !pointDone(a, k));
  });
  /* Properties: the item's details (and this one's own) */
  function renderItemProps(a) {
    const box = $('#p-item');
    box.hidden = !(a && holdsDetails(a));
    if (box.hidden) return;
    const name = cmSubject(a), d = detailsOf(a);
    $('#p-item-type').textContent = name;
    const q = markupQty(a, -1), tot = q ? productTotal(markupTypeKey(a)) : null;
    const qline = q ? `<div class="dt-qty">📐 This one: <b>${esc(fmtNum(q.v, q.unit))} ${esc(q.unit)}</b>${tot && tot.size ? ` · ${esc(name)} in all: ${esc(fmtQ(tot))}` : ''}</div>` : '';
    $('#p-item-body').innerHTML = qline + (hasDetails(d)
      ? typeChips(d, true) + detailsBody(d) + (a.item ? `<div class="muted small p-item-own">This one: ${esc(factsText(a.item) || (a.item.spec ? 'its own specification' : 'its own notes'))}</div>` : '')
      : `<div class="muted small">No details for ${esc(name)} yet: specification, submittal and approval, RFI, ordered, arrived on site.</div>`);
    $('#p-item [data-action="item-edit-type"]').textContent = `Every ${name}…`;
    $('#p-item [data-action="item-arrived"]').hidden = !!d.onsite;
    $('#p-item [data-action="item-style-from"]').textContent = `🎨 Use this style for every ${name}`;
    $('#p-item [data-action="item-hide-one"]').textContent = a.hidden ? '👁 Show this one' : '🚫 Hide this one';
    $('#p-item [data-action="item-hide-one"]').hidden = !a.hidden && !isMaterial(a);
  }
  const countItems = (a) => (a && a.type === 'count' ? a.points.map((_, k) => ({ a, k, done: pointDone(a, k) })) : []);

  /* ---------------- punch list ---------------- */
  const PUNCH_STATUS = ['Open', 'Ready for review', 'Closed'];
  const DEFAULT_TRADES = ['General', 'Demolition', 'Concrete', 'Masonry', 'Steel', 'Carpentry', 'Millwork', 'Roofing', 'Waterproofing', 'Doors & Hardware',
    'Glazing', 'Drywall', 'Ceilings', 'Flooring', 'Tile', 'Paint', 'Specialties', 'Fire Protection', 'Plumbing', 'HVAC', 'Electrical', 'Low Voltage', 'Elevator', 'Sitework', 'Landscaping'];
  const punchItems = () => state.annots.filter((a) => a.punch).sort((x, y) => (x.punch.no || 0) - (y.punch.no || 0));
  const nextPunchNo = () => 1 + state.annots.reduce((m, a) => Math.max(m, (a.punch && +a.punch.no) || 0), 0);
  function renumberPunch(b) {
    if (!b.punch) return;
    b.punch = { ...b.punch, no: nextPunchNo(), status: 'Open' };
    delete b.punch.closed;
  }
  /** The photo that represents a punch item (lists, Excel). */
  function punchPhotoId(a) {
    if (a.type === 'image' && a.media) return a.media;
    if (a.type === 'attachment' && a.media && /^image\//.test(a.mime || '')) return a.media;
    return a.photos && a.photos.length ? a.photos[0].id : null;
  }
  function refreshTradeList() {
    const used = state.annots.map((a) => a.punch && a.punch.trade).filter(Boolean);
    const all = [...new Set([...used, ...store.get('pe:trades', []), ...DEFAULT_TRADES])];
    $('#punch-trades').innerHTML = all.map((t) => `<option value="${esc(t)}"></option>`).join('');
  }
  function rememberTrade(t) {
    if (!t) return;
    store.set('pe:lastTrade', t);
    const list = store.get('pe:trades', []);
    if (!list.includes(t)) store.set('pe:trades', [t, ...list].slice(0, 40));
  }
  /** Where a punch item is: what was typed, else its spaces ("Room 401 Bedroom Closet"). */
  const punchLoc = (a) => (a.punch && a.punch.loc) || spaceLocation(spacePath(a));
  /** Typing the spaces' own location back in keeps it following the spaces. */
  const typedLoc = (a, v) => (String(v || '').trim() === spaceLocation(spacePath(a)) ? '' : String(v || '').trim());
  function setPunchStatus(p, st) {
    p.status = st;
    if (st === 'Closed') p.closed = p.closed || new Date().toISOString();
    else delete p.closed;
  }

  /** Punch tool: tap a spot → photo, description, trade → a numbered pin with the photo. */
  let dlgFileTarget = null;
  async function newPunchAt(page, p) {
    if (!state.doc || !state.pages[page]) return;
    refreshTradeList();
    const no = nextPunchNo();
    const recs = [];
    const here = spaceText(spacePathAt(page, p));
    const autoLoc = spaceLocation(spacePathAt(page, p));
    const pr = dialog({
      title: `New punch item #${no}`,
      html: (here ? `<p class="punch-space"><span class="muted small">Space</span> <b>${esc(here)}</b></p>` : '') +
        '<div class="punch-photos"><button type="button" class="btn" id="punch-photo-btn">📷 Take or choose a photo</button><div id="punch-photo-list" class="punch-thumbs"></div></div>',
      fields: [
        { name: 'desc', label: 'Description', type: 'textarea', rows: 3, value: '', attrs: { placeholder: 'What needs to be fixed?' } },
        { name: 'trade', label: 'Trade / responsible', value: store.get('pe:lastTrade', ''), attrs: { list: 'punch-trades', placeholder: 'e.g. Drywall', autocomplete: 'off' } },
        { name: 'loc', label: autoLoc ? 'Location (from the spaces — change it if you like)' : 'Location (optional)', value: autoLoc, attrs: { placeholder: 'e.g. Level 2 – Stair B' } },
        { name: 'status', label: 'Status', type: 'select', value: 'Open', options: PUNCH_STATUS.map((v) => ({ value: v, label: v })) },
      ],
      ok: 'Add punch item',
      focus: false,
    });
    // the photo button: the picker lives inside the dialog, so iPad lets it open
    const list = $('#punch-photo-list');
    $('#punch-photo-btn').addEventListener('click', () => {
      dlgFileTarget = async (files) => {
        list.insertAdjacentHTML('beforeend', '<span class="muted small punch-wait">Adding…</span>');
        for (const f of files) {
          try {
            recs.push(await photoFromFile(f));
          } catch (e) {
            toast("Couldn't read that photo — try a JPEG or PNG", 4000);
          }
        }
        const thumbs = await Promise.all(recs.map((r) => mediaStore.thumbUrl(r.id)));
        list.innerHTML = thumbs.map((u) => (u ? `<img src="${u}" alt="">` : '')).join('') + (recs.length ? `<span class="muted small">${recs.length} photo${recs.length > 1 ? 's' : ''}</span>` : '');
        $('#punch-photo-btn').textContent = recs.length ? '📷 Add another photo' : '📷 Take or choose a photo';
      };
      const inp = $('#dlg-file');
      inp.value = '';
      inp.click();
    });
    const r = await pr;
    dlgFileTarget = null;
    if (!r) return;
    const pg = state.pages[page];
    const style = clone(state.toolStyles.punch);
    // pins big enough to spot on the whole sheet (unless the tool's size was changed)
    if (+state.toolStyles.punch.fontSize === DEFAULT_STYLES.punch.fontSize) style.fontSize = Math.max(14, Math.min(40, Math.round(Math.min(pg.vp.width, pg.vp.height) * 0.018)));
    const a = newMarkup({ type: 'punch', page, points: [p], style });
    a.subject = (state.preset && state.preset.tool === 'punch' && state.preset.subject) || 'Punch';
    a.comment = r.desc.trim();
    a.punch = { no, status: 'Open', trade: r.trade.trim(), loc: r.loc.trim() === autoLoc ? '' : r.loc.trim() };
    setPunchStatus(a.punch, r.status);
    if (recs.length) a.photos = recs.map((x) => ({ id: x.id, name: x.name, added: x.added }));
    rememberTrade(a.punch.trade);
    place(a);
    toast(`Punch item #${no} added${recs.length ? ' with ' + (recs.length > 1 ? recs.length + ' photos' : 'a photo') : ''}`);
  }
  $('#dlg-file').addEventListener('change', (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length && dlgFileTarget) dlgFileTarget(files);
  });

  function addToPunch(target) {
    const a = target && target.id ? target : selected();
    if (!a || a.punch) return;
    pushUndo();
    a.punch = { no: nextPunchNo(), status: 'Open', trade: store.get('pe:lastTrade', ''), loc: '' };
    changed([a.page]);
    toast(`Added to the punch list as #${a.punch.no} — set its trade and status in Properties`, 4000);
  }
  function removeFromPunch() {
    const a = selected();
    if (!a || !a.punch || a.type === 'punch') return;
    pushUndo();
    delete a.punch;
    changed([a.page]);
  }

  /* Punch tab: every item with its photo, number, status and trade */
  let punchStale = true;
  function renderPunch() {
    const body = $('[data-body="punch"]');
    if (!body || body.hidden) {
      punchStale = true;
      return;
    }
    punchStale = false;
    const items = punchItems();
    const f = state.punchFilter || 'all';
    const count = (st) => items.filter((a) => (a.punch.status || 'Open') === st).length;
    $$('#punch-filter [data-pf]').forEach((b) => {
      const k = b.dataset.pf;
      b.classList.toggle('active', k === f);
      b.querySelector('b').textContent = k === 'all' ? items.length : count(k);
    });
    const shown = f === 'all' ? items : items.filter((a) => (a.punch.status || 'Open') === f);
    $('#punch-list').innerHTML = shown.length
      ? shown.map((a) => punchRowHTML(a, state.sel)).join('')
      : `<p class="muted small">${items.length ? 'No items with this status.' : 'No punch items yet. Tap <b>New item</b>, then tap the spot on the drawing — or select any markup and tap <b>Add to punch list</b> in Properties.'}</p>`;
    body.querySelectorAll('[data-thumb]').forEach(async (el) => {
      const id = el.dataset.thumb;
      const url = id ? await mediaStore.thumbUrl(id) : null;
      if (url && el.isConnected) el.innerHTML = `<img src="${url}" alt="">`;
    });
  }
  $('[data-body="punch"]').addEventListener('click', (e) => {
    const fb = e.target.closest('[data-pf]');
    if (fb) {
      state.punchFilter = fb.dataset.pf;
      return renderPunch();
    }
    const row = e.target.closest('[data-pl]');
    if (!row) return;
    const a = state.annots.find((x) => x.id === row.dataset.pl);
    if (!a) return;
    if (e.target.closest('.pl-ic') && punchPhotoId(a)) return openMarkupPhotos(a, 0);
    if (state.tool !== 'select') setTool('select');
    if (state.viewMode === 'single' && a.page !== state.current) goToPage(a.page, true);
    select(a.id);
    zoomToMarkup(a);
  });

  function punchRowHTML(a, selId) {
    const p = a.punch, st = p.status || 'Open';
    const pid = punchPhotoId(a);
    const n = (a.photos || []).length + (a.type === 'image' ? 1 : 0);
    return `<div class="pl-row${a.id === selId ? ' sel' : ''}" data-pl="${esc(a.id)}">` +
      `<span class="att-ic pl-ic" data-thumb="${esc(pid || '')}">${pid ? '' : '—'}</span>` +
      `<span class="pl-main"><span class="pl-top"><b>#${p.no}</b><span class="pl-st" style="--st:${G.PUNCH_COLORS[st] || '#777'}">${esc(st)}</span>${p.trade ? `<span class="pl-trade">${esc(p.trade)}</span>` : ''}</span>` +
      `<span class="pl-desc">${a.comment ? esc(a.comment) : '<i class="muted">No description</i>'}</span>` +
      `<span class="muted small">${esc([pageLabel(a.page), locParts(spacePath(a)).above.map((x) => x.name).join(' › '), punchLoc(a)].filter(Boolean).join(' · '))}${n ? ` · 📷 ${n}` : ''}</span></span></div>`;
  }

  /** A small JPEG's pixel size (for placing photos in Excel). */
  function jpegSize(b) {
    if (!b || b[0] !== 0xff || b[1] !== 0xd8) return null;
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
    return null;
  }

  /** Hand a finished file over: the iPad share sheet (Files, OneDrive, Mail…), else a download. */
  async function deliverFile(blob, name, type, title) {
    const file = new File([blob], name, { type });
    if (isIOS && navigator.canShare && navigator.canShare({ files: [file] })) {
      const r = await shareFile(file, { title, html: `<p><b>${esc(name)}</b> is ready. Save it to Files or OneDrive, or send it by Mail or Teams.</p>`, button: 'Save / Share…' });
      if (r !== 'unsupported') return;
    }
    download(blob, name);
  }

  /** Punch list as an Excel workbook: one row per item with its photo, plus a count by trade. */
  async function exportPunchExcel() {
    const items = punchItems();
    if (!items.length) return toast('No punch items yet — use the Punch tool, or select a markup and tap Add to punch list', 5000);
    toast('Building the punch list…', 30000);
    const S = PE.xlsx.ST;
    const tiers = state.annots.some((a) => a.type === 'space') ? tierList() : [];
    const cols = [
      ['#', 6, S.intTop], ['Status', 16], ['Description', 46, S.wrap], ['Trade', 16, S.top], ...tiers.map((t) => [t, 14, S.top]), ['Location', 22, S.wrap], ['Sheet', 11, S.top], ['Page', 6, S.intTop],
      ['Photo', 19, S.top], ['Photos', 8, S.intTop], ['Created', 11, S.dateTop], ['Created By', 14, S.top], ['Closed', 11, S.dateTop], ['Photo Files', 28, S.wrap], ['Photo Descriptions', 40, S.wrap],
    ].map(([header, width, style]) => ({ header, width, style }));
    const stStyle = { Open: S.stOpen, 'Ready for review': S.stReady, Closed: S.stClosed };
    const rows = [], styles = [], heights = [], images = [];
    for (const [k, a] of items.entries()) {
      const p = a.punch, st = p.status || 'Open';
      const list = photoList(a);
      const photos = list.filter((x) => x.media);
      rows.push([
        p.no, st, a.comment || '', p.trade || '', ...(tiers.length ? spaceColumns(spacePath(a)) : []), punchLoc(a), pageLabel(a.page), a.page + 1, '', photos.length || null,
        a.created ? new Date(a.created) : null, a.author || '', p.closed ? new Date(p.closed) : null,
        photos.map((x) => x.name).join('\n'), (a.photos || []).filter((x) => x.desc).map((x) => `${x.name}: ${x.desc}`).join('\n'),
      ]);
      styles.push([null, stStyle[st] != null ? stStyle[st] : S.top]);
      const pid = punchPhotoId(a);
      let t = null;
      if (pid) {
        await mediaStore.thumbUrl(pid);
        const rec = mediaStore.rec(pid);
        if (rec && rec.thumb) {
          const bytes = new Uint8Array(await rec.thumb.arrayBuffer());
          const size = jpegSize(bytes);
          if (size) t = { bytes, ...size };
        }
      }
      if (t) {
        const f = Math.min(128 / t.w, 96 / t.h);
        images.push({ row: k, col: 7 + tiers.length, bytes: t.bytes, w: Math.round(t.w * f), h: Math.round(t.h * f) });
        heights.push(78);
      } else heights.push(null);
    }
    // count by trade and status
    const byTrade = new Map();
    for (const a of items) {
      const t = a.punch.trade || '(no trade)';
      if (!byTrade.has(t)) byTrade.set(t, { Open: 0, 'Ready for review': 0, Closed: 0 });
      byTrade.get(t)[a.punch.status || 'Open']++;
    }
    const tRows = [...byTrade].sort((x, y) => x[0].localeCompare(y[0])).map(([t, c]) => [t, c.Open, c['Ready for review'], c.Closed, c.Open + c['Ready for review'] + c.Closed]);
    const tot = (i) => tRows.reduce((s2, r) => s2 + r[i], 0);
    const title = `${state.fileName} — Punch List (${new Date().toLocaleDateString()})`;
    const blob = PE.xlsx.workbook([
      { name: 'Punch List', title, columns: cols, rows, styles, rowHeights: heights, images },
      {
        name: 'By Trade', title,
        columns: [['Trade', 26], ['Open', 10, S.int], ['Ready for review', 16, S.int], ['Closed', 10, S.int], ['Total', 10, S.int]].map(([header, width, style]) => ({ header, width, style })),
        rows: tRows,
        footer: [{ values: ['TOTAL', tot(1), tot(2), tot(3), tot(4)], styles: [S.totalText, S.totalInt, S.totalInt, S.totalInt, S.totalInt] }],
      },
    ]);
    const name = `${baseName().replace(/-(markup|flattened)$/i, '')}-punch-list.xlsx`;
    toast(`Punch list: ${items.length} item${items.length > 1 ? 's' : ''}`);
    await deliverFile(blob, name, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Punch list ready');
  }

  /* ---------------- photo viewer (full screen) ---------------- */
  const pv = { items: [], i: 0, file: null, markupId: null };
  function openViewer(items, index, ctx) {
    if (!items.length) return;
    pv.items = items;
    pv.i = Math.max(0, Math.min(items.length - 1, index || 0));
    pv.markupId = (ctx && ctx.markupId) || (items[0] && items[0].markupId) || null;
    $('#photo-viewer').hidden = false;
    showViewerItem();
    renderViewerDrawer();
  }
  async function showViewerItem() {
    const it = pv.items[pv.i];
    if (!it) return closeViewer();
    const many = pv.items.length > 1;
    $('#pv-name').textContent = it.name || 'Photo';
    $('#pv-sub').textContent = [it.caption, many ? `${pv.i + 1} of ${pv.items.length}` : ''].filter(Boolean).join(' · ');
    $('#pv-prev').hidden = $('#pv-next').hidden = !many;
    $('#pv-del').hidden = !it.remove;
    $('#pv-add').hidden = !it.markupId;
    $('#pv-list').hidden = !it.markupId && !punchItems().length;
    $('#pv-markup').hidden = true;
    showViewerDesc(it);
    showViewerPunch(it);
    const img = $('#pv-img'), card = $('#pv-file');
    pvReset();
    img.hidden = true;
    card.hidden = true;
    pv.file = null;
    $('#pv-save').disabled = true;
    if (it.empty) {
      card.hidden = false;
      card.innerHTML = '<p><b>No photo yet</b></p><p class="muted small">Take or choose one for this item.</p><button class="btn primary" data-pv-addphoto>📷 Add photo</button>';
      return;
    }
    const m = await mediaStore.load(it.media);
    if (pv.items[pv.i] !== it || $('#photo-viewer').hidden) return;
    if (m) pv.file = new File([m.blob], it.name || m.name || 'attachment', { type: m.type || 'application/octet-stream' });
    $('#pv-save').disabled = !pv.file;
    if (m && /^image\/(jpeg|png|gif|webp|bmp)/.test(m.type || '')) {
      img.src = mediaStore.url(it.media);
      img.hidden = false;
      $('#pv-markup').hidden = !it.setMarkup;
    } else {
      card.hidden = false;
      card.innerHTML = m
        ? `<div class="pv-file-ext">${esc(fileExt(it.name || m.name))}</div><div><b>${esc(it.name || m.name)}</b></div><div class="muted small">${esc(fmtSize(m.size || m.blob.size))}</div>` +
          `<p class="muted small">Tap <b>Save / Share</b> to open it in another app or save it to Files.</p>`
        : `<p>This ${it.name ? esc(it.name) : 'file'} isn't on this device.</p><p class="muted small">Open the PDF it was added to (it travels inside the PDF once saved).</p>`;
    }
  }
  function showViewerDesc(it) {
    const box = $('#pv-desc');
    const a = it.markupId && state.annots.find((x) => x.id === it.markupId);
    // a punch item's own photo: its description is the item's, shown in the punch panel
    box.hidden = (!it.setDesc && !it.desc) || !!(a && a.punch && it.own) || !!it.empty;
    $('#pv-desc-text').textContent = it.desc || '';
    $('#pv-desc-text').hidden = !it.desc;
    const b = $('#pv-desc-edit');
    b.hidden = !it.setDesc;
    // on a punch item the item has the description; this one is the photo's own caption
    const cap = !!(a && a.punch);
    b.textContent = it.desc ? (cap ? '✎ Edit photo caption' : '✎ Edit description') : cap ? '✎ Add a photo caption' : '✎ Add a description';
  }
  $('#pv-desc-edit').addEventListener('click', () => {
    const it = pv.items[pv.i];
    editDescription(it, () => pv.items[pv.i] === it && showViewerDesc(it));
  });
  function closeViewer() {
    $('#photo-viewer').hidden = true;
    $('#pv-img').removeAttribute('src');
    $('#pv-drawer').hidden = true;
    pv.items = [];
    pv.file = null;
    pv.markupId = null;
  }

  /* the punch item of the photo being viewed: number, status, trade, location, description */
  const viewerMarkup = () => {
    const it = pv.items[pv.i];
    return (it && it.markupId && state.annots.find((x) => x.id === it.markupId)) || null;
  };
  function showViewerPunch(it) {
    const box = $('#pv-punch');
    const a = it && it.markupId ? state.annots.find((x) => x.id === it.markupId) : null;
    box.hidden = !a;
    if (!a) return;
    const p = a.punch;
    $('#pv-punch-on').hidden = !p;
    $('#pv-punch-off').hidden = !!p;
    if (!p) return;
    $('#pv-pno').textContent = '#' + p.no;
    $('#pv-pno').style.background = G.PUNCH_COLORS[p.status || 'Open'] || '#777';
    $$('#pv-pstatus [data-st]').forEach((b) => b.classList.toggle('active', b.dataset.st === (p.status || 'Open')));
    if (document.activeElement !== $('#pv-ptrade')) $('#pv-ptrade').value = p.trade || '';
    if (document.activeElement !== $('#pv-ploc')) $('#pv-ploc').value = punchLoc(a);
    $('#pv-pdesc').textContent = a.comment || 'What needs fixing? Tap to describe it…';
    $('#pv-pdesc').classList.toggle('none', !a.comment);
  }
  function viewerPunchEdit(fn) {
    const a = viewerMarkup();
    if (!a || !a.punch) return;
    pushUndo();
    fn(a.punch);
    changed([a.page]);
    showViewerPunch(pv.items[pv.i]);
    renderViewerDrawer();
  }
  $('#pv-pstatus').addEventListener('click', (e) => {
    const b = e.target.closest('[data-st]');
    if (b) viewerPunchEdit((p2) => setPunchStatus(p2, b.dataset.st));
  });
  $('#pv-ptrade').addEventListener('focus', refreshTradeList);
  $('#pv-ptrade').addEventListener('change', (e) => {
    const v = e.target.value.trim();
    viewerPunchEdit((p2) => (p2.trade = v));
    rememberTrade(v);
  });
  $('#pv-ploc').addEventListener('change', (e) => {
    const a = viewerMarkup();
    const v = a ? typedLoc(a, e.target.value) : e.target.value.trim();
    viewerPunchEdit((p2) => (p2.loc = v));
  });
  $('#pv-pdesc').addEventListener('click', async () => {
    const a = viewerMarkup();
    if (!a) return;
    const r = await dialog({ title: `Punch item #${a.punch ? a.punch.no : ''}`, fields: [{ name: 'd', label: 'Description', type: 'textarea', rows: 4, value: a.comment || '', attrs: { placeholder: 'What needs to be fixed?' } }], ok: 'Save' });
    if (!r) return;
    setMarkupDesc(a.id, r.d.trim());
    showViewerPunch(pv.items[pv.i]);
    renderViewerDrawer();
  });
  $('#pv-padd').addEventListener('click', () => {
    const a = viewerMarkup();
    if (!a) return;
    addToPunch(a);
    showViewerPunch(pv.items[pv.i]);
    showViewerDesc(pv.items[pv.i]);
    renderViewerDrawer();
  });
  // more photos for this item, right from the viewer (the picker opens straight from the tap)
  const viewerAddPhoto = () => {
    const a = viewerMarkup();
    if (a) pickPhotos({ kind: 'markup', id: a.id });
  };
  $('#pv-add').addEventListener('click', viewerAddPhoto);
  $('#pv-file').addEventListener('click', (e) => e.target.closest('[data-pv-addphoto]') && viewerAddPhoto());
  $('#pv-markup').addEventListener('click', () => openPhotoEditor(pv.items[pv.i]));

  /* punch list next to the photo: tap an item to see its photos */
  $('#pv-list').addEventListener('click', () => {
    $('#pv-drawer').hidden = !$('#pv-drawer').hidden;
    renderViewerDrawer();
  });
  $('#pv-dclose').addEventListener('click', () => ($('#pv-drawer').hidden = true));
  function renderViewerDrawer() {
    if ($('#pv-drawer').hidden) return;
    const items = punchItems();
    const f = state.punchFilter || 'all';
    const count = (st) => items.filter((a) => (a.punch.status || 'Open') === st).length;
    $$('#pv-dfilter [data-pf]').forEach((b) => {
      const k = b.dataset.pf;
      b.classList.toggle('active', k === f);
      b.querySelector('b').textContent = k === 'all' ? items.length : count(k);
    });
    const shown = f === 'all' ? items : items.filter((a) => (a.punch.status || 'Open') === f);
    const cur = viewerMarkup();
    const list = $('#pv-dlist');
    list.innerHTML = shown.length ? shown.map((a) => punchRowHTML(a, cur && cur.id)).join('')
      : `<p class="small pv-dempty">${items.length ? 'No items with this status.' : 'No punch items yet. Use 📍 Add to punch list below the photo, or the Punch tool on the drawing.'}</p>`;
    list.querySelectorAll('[data-thumb]').forEach(async (el) => {
      const id = el.dataset.thumb;
      const url = id ? await mediaStore.thumbUrl(id) : null;
      if (url && el.isConnected) el.innerHTML = `<img src="${url}" alt="">`;
    });
  }
  $('#pv-drawer').addEventListener('click', (e) => {
    const fb = e.target.closest('[data-pf]');
    if (fb) {
      state.punchFilter = fb.dataset.pf;
      renderViewerDrawer();
      return renderPunch();
    }
    const row = e.target.closest('[data-pl]');
    const a = row && state.annots.find((x) => x.id === row.dataset.pl);
    if (!a) return;
    openMarkupPhotos(a, 0, { allowEmpty: true });
    if (matchMedia('(max-width: 760px)').matches) $('#pv-drawer').hidden = true;
  });
  function viewerStep(d) {
    if (pv.items.length < 2) return;
    pv.i = (pv.i + d + pv.items.length) % pv.items.length;
    showViewerItem();
  }
  $('#pv-close').addEventListener('click', closeViewer);
  $('#pv-prev').addEventListener('click', () => viewerStep(-1));
  $('#pv-next').addEventListener('click', () => viewerStep(1));
  $('#pv-save').addEventListener('click', () => {
    const f = pv.file;
    if (!f) return;
    // iPad: the share sheet (Save Image, Save to Files, AirDrop, Mail…) — it must open straight from the tap
    if ((isIOS || navigator.maxTouchPoints > 1) && navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f] }).catch((e) => e && e.name !== 'AbortError' && download(f, f.name));
    } else download(f, f.name);
  });
  $('#pv-del').addEventListener('click', async () => {
    const it = pv.items[pv.i];
    if (!it || !it.remove) return;
    const doc = !it.markupId, file = it.own && it.caption && !/^On the drawing/.test(it.caption);
    const what = doc ? `${it.name} from this PDF` : file ? 'this file from the drawing' : it.own ? 'this photo from the drawing' : 'this photo';
    const r = await dialog({
      title: doc ? 'Remove the file?' : file ? 'Delete the file?' : 'Delete the photo?',
      html: `<p>Delete ${esc(what)}?${it.own && it.extra ? ` The ${it.extra} photo${it.extra > 1 ? 's' : ''} attached to it go${it.extra > 1 ? '' : 'es'} too.` : ''}</p><p class="muted small">Undo brings it back.</p>`,
      ok: doc ? 'Remove' : 'Delete',
    });
    if (!r) return;
    it.remove();
    toastAction(doc ? `Removed ${it.name}` : file ? 'File deleted' : 'Photo deleted', 'Undo', () => undo(), 5000);
    // the photo on the drawing itself: nothing of it left to show
    if (it.own) return closeViewer();
    pv.items.splice(pv.i, 1);
    if (!pv.items.length) return closeViewer();
    pv.i = Math.min(pv.i, pv.items.length - 1);
    showViewerItem();
  });
  // pinch / double-tap / wheel to zoom into a photo, drag to look around, swipe for the next one
  const pvz = { s: 1, x: 0, y: 0, pts: new Map(), g: null, lastTap: 0 };
  const pvStage = $('#pv-stage'), pvImg = $('#pv-img');
  function pvApply() {
    pvImg.style.transform = pvz.s === 1 && !pvz.x && !pvz.y ? '' : `translate(${pvz.x}px, ${pvz.y}px) scale(${pvz.s})`;
  }
  function pvReset() {
    pvz.s = 1;
    pvz.x = pvz.y = 0;
    pvApply();
  }
  /** Zoom to s keeping the photo point under `at` (screen) where it is. */
  function pvZoomAt(s, at, from) {
    const f = from || { s: pvz.s, x: pvz.x, y: pvz.y, at };
    const r = pvImg.getBoundingClientRect();
    const cx = r.left + r.width / 2 - pvz.x, cy = r.top + r.height / 2 - pvz.y; // centre without the pan
    s = Math.max(1, Math.min(8, s));
    pvz.x = s === 1 ? 0 : at[0] - cx - (s / f.s) * (f.at[0] - cx - f.x);
    pvz.y = s === 1 ? 0 : at[1] - cy - (s / f.s) * (f.at[1] - cy - f.y);
    pvz.s = s;
    pvApply();
  }
  pvStage.addEventListener('pointerdown', (e) => {
    if (pvImg.hidden) return;
    try { pvStage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    pvz.pts.set(e.pointerId, [e.clientX, e.clientY]);
    const pts = [...pvz.pts.values()];
    pvz.g = pts.length === 2
      ? { kind: 'pinch', d0: Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) || 1, from: { s: pvz.s, x: pvz.x, y: pvz.y, at: [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2] } }
      : { kind: 'pan', p0: [e.clientX, e.clientY], x0: pvz.x, y0: pvz.y, t0: performance.now() };
  });
  pvStage.addEventListener('pointermove', (e) => {
    if (!pvz.pts.has(e.pointerId) || !pvz.g) return;
    pvz.pts.set(e.pointerId, [e.clientX, e.clientY]);
    const pts = [...pvz.pts.values()];
    if (pvz.g.kind === 'pinch' && pts.length >= 2) {
      const d = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) || 1;
      pvZoomAt((pvz.g.from.s * d) / pvz.g.d0, [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], pvz.g.from);
    } else if (pvz.g.kind === 'pan' && pvz.s > 1) {
      pvz.x = pvz.g.x0 + e.clientX - pvz.g.p0[0];
      pvz.y = pvz.g.y0 + e.clientY - pvz.g.p0[1];
      pvApply();
    }
  });
  const pvEnd = (e) => {
    if (!pvz.pts.has(e.pointerId)) return;
    pvz.pts.delete(e.pointerId);
    const g = pvz.g;
    if (pvz.pts.size) {
      const [q] = [...pvz.pts.values()];
      pvz.g = { kind: 'pan', p0: q, x0: pvz.x, y0: pvz.y, t0: 0 }; // one finger left after a pinch: keep panning
      return;
    }
    pvz.g = null;
    if (!g || g.kind !== 'pan' || e.type !== 'pointerup') return;
    const dx = e.clientX - g.p0[0], dy = e.clientY - g.p0[1];
    if (pvz.s === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) return viewerStep(dx < 0 ? 1 : -1);
    if (Math.hypot(dx, dy) < 8 && g.t0) {
      // double tap: zoom in there, or back out
      const now = performance.now();
      if (now - pvz.lastTap < 350) {
        pvz.lastTap = 0;
        if (pvz.s > 1) pvReset();
        else pvZoomAt(2.5, [e.clientX, e.clientY]);
      } else pvz.lastTap = now;
    }
  };
  pvStage.addEventListener('pointerup', pvEnd);
  pvStage.addEventListener('pointercancel', pvEnd);
  pvStage.addEventListener('wheel', (e) => {
    if (pvImg.hidden) return;
    e.preventDefault();
    pvZoomAt(pvz.s * Math.exp(-e.deltaY * 0.0022), [e.clientX, e.clientY]);
  }, { passive: false });

  /* ---------------- marking up a photo (pen, arrow, circle, box, text) ---------------- */
  const pe = { it: null, img: null, baseId: null, marks: [], initial: '[]', tool: 'pen', color: '#e53935', width: 'm', draft: null, pid: null, k: 1, css: 1, raf: 0 };
  const peCanvas = $('#pe-canvas');
  const peLong = () => Math.max(pe.img.naturalWidth, pe.img.naturalHeight);
  const peWidth = () => peLong() * ({ s: 0.004, m: 0.008, l: 0.015 }[pe.width] || 0.008);
  const contrastOf = (hex) => {
    const n = parseInt(String(hex).replace('#', ''), 16) || 0;
    return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150 ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.92)';
  };
  /** Draw photo markups (image pixel coordinates) scaled by k onto a canvas. */
  function drawMarks(g, marks, k) {
    for (const m of marks) {
      if (!m) continue;
      g.save();
      g.strokeStyle = g.fillStyle = m.color;
      g.lineWidth = Math.max(1, (m.w || 1) * k);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      const P = (m.pts || []).map((q) => [q[0] * k, q[1] * k]);
      if (m.type === 'pen' && P.length) {
        g.beginPath();
        g.moveTo(P[0][0], P[0][1]);
        if (P.length === 1) {
          g.arc(P[0][0], P[0][1], g.lineWidth / 2, 0, Math.PI * 2);
          g.fill();
        } else {
          for (let i = 1; i < P.length - 1; i++) g.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
          g.lineTo(P[P.length - 1][0], P[P.length - 1][1]);
          g.stroke();
        }
      } else if (m.type === 'arrow' && P.length > 1) {
        const [a, b] = P;
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const hs = g.lineWidth * 3.6 + 4;
        g.beginPath();
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0] - hs * 0.7 * Math.cos(ang), b[1] - hs * 0.7 * Math.sin(ang));
        g.stroke();
        g.beginPath();
        g.moveTo(b[0], b[1]);
        g.lineTo(b[0] - hs * Math.cos(ang - 0.42), b[1] - hs * Math.sin(ang - 0.42));
        g.lineTo(b[0] - hs * Math.cos(ang + 0.42), b[1] - hs * Math.sin(ang + 0.42));
        g.closePath();
        g.fill();
      } else if ((m.type === 'rect' || m.type === 'ellipse') && P.length > 1) {
        const x = Math.min(P[0][0], P[1][0]), y = Math.min(P[0][1], P[1][1]), w = Math.abs(P[1][0] - P[0][0]), h = Math.abs(P[1][1] - P[0][1]);
        g.beginPath();
        if (m.type === 'rect') g.rect(x, y, w, h);
        else g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (m.type === 'text' && P.length) {
        const size = m.size * k;
        g.font = `bold ${size}px -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif`;
        g.textBaseline = 'top';
        g.lineWidth = size * 0.18;
        g.strokeStyle = contrastOf(m.color);
        String(m.text).split('\n').forEach((ln, i) => {
          const y = P[0][1] + i * size * 1.2;
          g.strokeText(ln, P[0][0], y);
          g.fillText(ln, P[0][0], y);
        });
      }
      g.restore();
    }
  }

  async function openPhotoEditor(it) {
    if (!it || !it.setMarkup) return;
    let baseId = it.media;
    if (it.orig && (await mediaStore.load(it.orig))) baseId = it.orig; // draw on the original, so earlier markups stay editable
    const rec = await mediaStore.load(baseId);
    if (!rec) return toast("This photo isn't on this device");
    try {
      pe.img = await decodeImage(rec.blob);
    } catch (e) {
      return toast("Couldn't open this photo");
    }
    pe.it = it;
    pe.baseId = baseId;
    pe.marks = baseId === it.orig && Array.isArray(it.marks) ? clone(it.marks) : [];
    pe.initial = JSON.stringify(pe.marks);
    pe.draft = null;
    $('#photo-editor').hidden = false;
    layoutPhotoEditor();
  }
  function layoutPhotoEditor() {
    if (!pe.img) return;
    const st = $('#pe-stage').getBoundingClientRect();
    const iw = pe.img.naturalWidth, ih = pe.img.naturalHeight;
    const f = Math.min(st.width / iw, st.height / ih);
    const cw = Math.max(1, Math.floor(iw * f)), ch = Math.max(1, Math.floor(ih * f));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    peCanvas.style.width = cw + 'px';
    peCanvas.style.height = ch + 'px';
    peCanvas.width = Math.round(cw * dpr);
    peCanvas.height = Math.round(ch * dpr);
    pe.k = peCanvas.width / iw;
    pe.css = cw / iw;
    drawPhotoEditor();
  }
  function drawPhotoEditor() {
    if (!pe.img) return;
    const g = peCanvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(pe.img, 0, 0, peCanvas.width, peCanvas.height);
    drawMarks(g, pe.draft ? [...pe.marks, pe.draft] : pe.marks, pe.k);
    $('#pe-undo').disabled = !pe.marks.length;
  }
  const peToImg = (e) => {
    const r = peCanvas.getBoundingClientRect();
    return [(e.clientX - r.left) / pe.css, (e.clientY - r.top) / pe.css];
  };
  const peTouch = new Map();
  let peTap = null;
  peCanvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !pe.img) return;
    e.preventDefault();
    if (e.pointerType === 'touch') {
      peTouch.set(e.pointerId, [e.clientX, e.clientY]);
      if (peTouch.size === 1) peTap = { t0: performance.now(), n: 1, moved: 0, start: new Map([[e.pointerId, [e.clientX, e.clientY]]]) };
      else {
        // a second finger: not a stroke (a two-finger tap undoes)
        if (peTap) {
          peTap.n = Math.max(peTap.n, peTouch.size);
          peTap.start.set(e.pointerId, [e.clientX, e.clientY]);
        }
        pe.draft = null;
        pe.pid = null;
        pe.textAt = null;
        drawPhotoEditor();
        return;
      }
    }
    if (pe.draft) return;
    const p = peToImg(e);
    try { peCanvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (pe.tool === 'text') {
      pe.textAt = { p, pid: e.pointerId, x: e.clientX, y: e.clientY }; // the text box opens when the tap ends
      return;
    }
    pe.pid = e.pointerId;
    pe.draft = { type: pe.tool, color: pe.color, w: peWidth(), pts: pe.tool === 'pen' ? [p] : [p, p] };
    drawPhotoEditor();
  });
  peCanvas.addEventListener('pointermove', (e) => {
    const st0 = peTap && peTap.start.get(e.pointerId);
    if (st0) peTap.moved = Math.max(peTap.moved, Math.hypot(e.clientX - st0[0], e.clientY - st0[1]));
    if (!pe.draft || e.pointerId !== pe.pid) return;
    if (pe.draft.type === 'pen') {
      for (const ev of coalesced(e)) {
        const q = peToImg(ev);
        const last = pe.draft.pts[pe.draft.pts.length - 1];
        if (Math.hypot(q[0] - last[0], q[1] - last[1]) * pe.css > 1.2) pe.draft.pts.push(q);
      }
    } else pe.draft.pts[1] = peToImg(e);
    if (!pe.raf) pe.raf = requestAnimationFrame(() => { pe.raf = 0; drawPhotoEditor(); });
  });
  const peEnd = (e) => {
    if (e.pointerType === 'touch') {
      peTouch.delete(e.pointerId);
      if (!peTouch.size && peTap) {
        const t = peTap;
        peTap = null;
        if (t.n >= 2) {
          if (e.type === 'pointerup' && performance.now() - t.t0 < 450 && t.moved < 14) photoEditorUndo();
          return;
        }
      }
    }
    if (pe.textAt && e.pointerId === pe.textAt.pid) {
      const at = pe.textAt;
      pe.textAt = null;
      if (e.type === 'pointerup' && Math.hypot(e.clientX - at.x, e.clientY - at.y) < 12) addPhotoText(at.p);
      return;
    }
    if (!pe.draft || e.pointerId !== pe.pid) return;
    const d = pe.draft;
    pe.draft = null;
    pe.pid = null;
    const tiny = d.type !== 'pen' && Math.hypot(d.pts[1][0] - d.pts[0][0], d.pts[1][1] - d.pts[0][1]) * pe.css < 6;
    if (e.type === 'pointerup' && !tiny) {
      if (d.type === 'pen' && d.pts.length > 2) d.pts = G.simplify(d.pts, 0.8 / pe.css);
      d.pts = d.pts.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]);
      d.w = Math.round(d.w * 10) / 10;
      pe.marks.push(d);
    }
    drawPhotoEditor();
  };
  peCanvas.addEventListener('pointerup', peEnd);
  peCanvas.addEventListener('pointercancel', peEnd);
  $('#pe-tools').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pet]');
    if (!b) return;
    pe.tool = b.dataset.pet;
    $$('#pe-tools [data-pet]').forEach((x) => x.classList.toggle('active', x === b));
  });
  $('#pe-colors').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pec]');
    if (!b) return;
    pe.color = b.dataset.pec;
    $$('#pe-colors [data-pec]').forEach((x) => x.classList.toggle('active', x === b));
  });
  $('#pe-widths').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pew]');
    if (!b) return;
    pe.width = b.dataset.pew;
    $$('#pe-widths [data-pew]').forEach((x) => x.classList.toggle('active', x === b));
  });
  async function addPhotoText(p) {
    const r = await dialog({ title: 'Text on the photo', fields: [{ name: 't', label: 'Text', type: 'textarea', rows: 2, value: '' }], ok: 'Add' });
    if (r && r.t.trim()) {
      pe.marks.push({ type: 'text', pts: [p], text: r.t.trim(), color: pe.color, size: peLong() * ({ s: 0.025, m: 0.035, l: 0.05 }[pe.width] || 0.035) });
      drawPhotoEditor();
    }
  }
  function photoEditorUndo() {
    if (!pe.marks.length) return;
    pe.marks.pop();
    drawPhotoEditor();
  }
  function closePhotoEditor(force) {
    if (force !== true && pe.img && JSON.stringify(pe.marks) !== pe.initial && !confirm('Leave without saving the markups on this photo?')) return;
    $('#photo-editor').hidden = true;
    pe.img = null;
    pe.it = null;
    pe.draft = null;
  }
  $('#pe-undo').addEventListener('click', photoEditorUndo);
  $('#pe-clear').addEventListener('click', () => {
    if (pe.marks.length && confirm('Remove all the markups from this photo?')) {
      pe.marks = [];
      drawPhotoEditor();
    }
  });
  $('#pe-cancel').addEventListener('click', () => closePhotoEditor());
  $('#pe-save').addEventListener('click', () => savePhotoEditor());
  window.addEventListener('resize', () => !$('#photo-editor').hidden && layoutPhotoEditor());
  const canvasBlob = (c, q) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not save the photo'))), 'image/jpeg', q));

  /** Save: the photo with its markups becomes the photo (PDF, Bluebeam, Excel); the original is kept to edit them again. */
  async function savePhotoEditor() {
    const it = pe.it;
    if (!it || !pe.img) return closePhotoEditor(true);
    if (JSON.stringify(pe.marks) === pe.initial) return closePhotoEditor(true);
    const btn = $('#pe-save');
    btn.disabled = true;
    try {
      if (!pe.marks.length) {
        if (pe.baseId === it.orig) it.setMarkup(null); // every markup removed: back to the original photo
      } else {
        const iw = pe.img.naturalWidth, ih = pe.img.naturalHeight;
        const f = Math.min(1, PHOTO_MAX / Math.max(iw, ih));
        const c = document.createElement('canvas');
        c.width = Math.round(iw * f);
        c.height = Math.round(ih * f);
        const g = c.getContext('2d');
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(pe.img, 0, 0, c.width, c.height);
        drawMarks(g, pe.marks, f);
        const blob = await canvasBlob(c, 0.9);
        const t = document.createElement('canvas');
        const tf = Math.min(1, THUMB_MAX / Math.max(c.width, c.height));
        t.width = Math.max(1, Math.round(c.width * tf));
        t.height = Math.max(1, Math.round(c.height * tf));
        t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
        const thumb = await canvasBlob(t, 0.8);
        // keep the original on this device too (to edit the markups later), even if it came from a PDF
        const base = mediaStore.rec(pe.baseId);
        if (base && !base.local) await mediaStore.put({ ...base, id: pe.baseId, url: undefined, thumbUrl: undefined });
        const rec = { id: 'p' + uid(), blob, thumb, name: it.name || 'Photo.jpg', type: 'image/jpeg', w: c.width, h: c.height, size: blob.size, added: new Date().toISOString() };
        await mediaStore.put(rec);
        it.setMarkup({ media: rec.id, orig: pe.baseId, marks: pe.marks });
      }
    } catch (e) {
      console.error(e);
      toast("Couldn't save the markups: " + (e.message || e), 5000);
      btn.disabled = false;
      return;
    }
    btn.disabled = false;
    const id = it.markupId;
    closePhotoEditor(true);
    refreshViewerFor(id);
    toast(pe.marks && pe.marks.length === 0 ? 'Markups removed — the original photo is back' : 'Markups saved on the photo — they go into the PDF, Bluebeam and the punch list', 4000);
  }

  /* ---------------- print preview: punch list report and the marked-up drawing ---------------- */
  const pp = { kind: null, file: null, doc: null, seq: 0, io: null, timer: 0 };
  const reportImgCache = new Map();
  async function reportJpeg(id) {
    if (reportImgCache.has(id)) return reportImgCache.get(id);
    const r = await mediaStore.load(id);
    let out = null;
    if (r && /^image\//.test(r.type || '')) {
      try {
        const j = await toJpeg(await decodeImage(r.blob), 1000, 0.82);
        out = { bytes: new Uint8Array(await j.blob.arrayBuffer()), w: j.w, h: j.h };
      } catch (e) { out = null; }
    }
    reportImgCache.set(id, out);
    return out;
  }
  /** Draw markup shapes (page units) onto a canvas already scaled to page units. */
  function drawOpsCanvas(g, ops) {
    for (const p2 of ops.paths) {
      if (!p2 || !p2.cmds.length) continue;
      const path = new Path2D(G.cmdsToD(p2.cmds));
      g.save();
      if (p2.blend === 'multiply') g.globalCompositeOperation = 'multiply';
      if (p2.fill) {
        g.globalAlpha = p2.fillOpacity == null ? 1 : p2.fillOpacity;
        g.fillStyle = p2.fill;
        g.fill(path);
      }
      if (p2.stroke && p2.width > 0) {
        g.globalAlpha = p2.opacity == null ? 1 : p2.opacity;
        g.strokeStyle = p2.stroke;
        g.lineWidth = p2.width;
        g.lineCap = p2.cap || 'round';
        g.lineJoin = 'round';
        if (p2.dash) g.setLineDash(p2.dash);
        g.stroke(path);
      }
      g.restore();
    }
    for (const t of ops.texts) {
      g.save();
      g.globalAlpha = t.opacity == null ? 1 : t.opacity;
      g.fillStyle = t.color;
      g.font = `${t.bold ? 'bold ' : ''}${t.size}px Helvetica, Arial, sans-serif`;
      g.textAlign = t.align === 'center' ? 'center' : t.align === 'right' ? 'right' : 'left';
      g.fillText(t.text, t.x, t.y);
      g.restore();
    }
  }
  /** Where each item is: a square of the drawing around it, with the markups, per item. */
  async function planCrops(items) {
    const out = new Map();
    const byPage = new Map();
    for (const a of items) {
      if (!byPage.has(a.page)) byPage.set(a.page, []);
      byPage.get(a.page).push(a);
    }
    for (const [pi, list] of byPage) {
      const pg = state.pages[pi];
      if (!pg) continue;
      const v1 = pg.vp;
      const sc = Math.min(2400 / v1.width, Math.sqrt(9e6 / (v1.width * v1.height)));
      const vp = pg.pdfPage.getViewport({ scale: sc });
      const c = document.createElement('canvas');
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
      try {
        await pg.pdfPage.render(renderParams(g, vp)).promise;
      } catch (e) {
        continue;
      }
      g.save();
      g.scale(sc, sc);
      for (const a of state.annots) {
        if (a.page !== pi || a.type === 'link') continue;
        if (a.type === 'image') {
          const r = mediaStore.rec(a.media) || (await mediaStore.load(a.media));
          if (r) {
            try {
              const img = await decodeImage(r.blob);
              const b = G.rectFrom(a.points[0], a.points[1] || a.points[0]);
              g.drawImage(img, b.x, b.y, b.w, b.h);
            } catch (e) { /* skip */ }
          }
        }
        drawOpsCanvas(g, geo(a).ops);
      }
      g.restore();
      for (const a of list) {
        const b = geo(a).bbox;
        const size = Math.min(Math.max(160, Math.max(b.w, b.h) * 1.8), v1.width, v1.height);
        const x0 = Math.max(0, Math.min(v1.width - size, b.x + b.w / 2 - size / 2));
        const y0 = Math.max(0, Math.min(v1.height - size, b.y + b.h / 2 - size / 2));
        const N = 420, f = N / size;
        const oc = document.createElement('canvas');
        oc.width = oc.height = N;
        const og = oc.getContext('2d');
        og.fillStyle = '#ffffff';
        og.fillRect(0, 0, N, N);
        og.drawImage(c, x0 * sc, y0 * sc, size * sc, size * sc, 0, 0, N, N);
        if (a.type !== 'punch') {
          // the item's number on the markup, as on screen
          const col = G.PUNCH_COLORS[a.punch.status || 'Open'] || '#777';
          const cx = (b.x - x0) * f, cy = (b.y - y0) * f, r = 15;
          og.fillStyle = col;
          og.strokeStyle = '#ffffff';
          og.lineWidth = 3;
          og.beginPath();
          og.arc(cx, cy, r, 0, Math.PI * 2);
          og.fill();
          og.stroke();
          og.fillStyle = '#ffffff';
          og.font = 'bold 15px Helvetica, Arial, sans-serif';
          og.textAlign = 'center';
          og.textBaseline = 'middle';
          og.fillText(String(a.punch.no), cx, cy + 1);
        }
        og.strokeStyle = 'rgba(0,0,0,0.25)';
        og.lineWidth = 2;
        og.strokeRect(1, 1, N - 2, N - 2);
        const blob = await canvasBlob(oc, 0.82);
        out.set(a.id, { bytes: new Uint8Array(await blob.arrayBuffer()), w: N, h: N });
      }
      c.width = c.height = 0;
    }
    return out;
  }
  function previewOpts() {
    return {
      statuses: $$('#pp-opts [data-ppst]').filter((x) => x.checked).map((x) => x.dataset.ppst),
      allPhotos: $('#pp-allphotos').checked,
      plan: $('#pp-plan').checked,
    };
  }
  async function punchReportBytes(o) {
    const all = punchItems();
    const items = all.filter((a) => o.statuses.includes(a.punch.status || 'Open'));
    const crops = o.plan ? await planCrops(items) : new Map();
    const day = (iso) => (iso ? new Date(iso).toLocaleDateString() : '');
    const counts = Object.fromEntries(PUNCH_STATUS.map((st) => [st, items.filter((a) => (a.punch.status || 'Open') === st).length]));
    const byTrade = new Map();
    for (const a of items) {
      const t = a.punch.trade || '(no trade)';
      if (!byTrade.has(t)) byTrade.set(t, { Open: 0, 'Ready for review': 0, Closed: 0 });
      byTrade.get(t)[a.punch.status || 'Open']++;
    }
    const data = {
      title: 'Punch List', file: state.fileName,
      subtitle: `${state.fileName} · ${new Date().toLocaleDateString()}${o.statuses.length < 3 ? ' · showing ' + o.statuses.join(', ') : ''}`,
      counts, colors: G.PUNCH_COLORS,
      byTrade: [...byTrade].sort((x, y) => x[0].localeCompare(y[0])).map(([t, c]) => [t, c.Open, c['Ready for review'], c.Closed]),
      items: [],
    };
    for (const a of items) {
      const p2 = a.punch, st = p2.status || 'Open';
      const ids = photoList(a).filter((x) => x.media && /^image\//.test((mediaStore.rec(x.media) || { type: 'image/' }).type || 'image/')).map((x) => x.media);
      const want = o.allPhotos ? ids.slice(0, o.plan ? 2 : 3) : ids.slice(0, 1);
      const photos = [];
      for (const id of want) {
        const j = await reportJpeg(id);
        if (j) photos.push(j);
      }
      data.items.push({
        no: p2.no, status: st, trade: p2.trade || '', loc: punchLoc(a), space: aboveText(spacePath(a)), sheet: pageLabel(a.page), page: a.page + 1, desc: a.comment || '',
        created: day(a.created), author: a.author || '', closed: day(p2.closed), nPhotos: ids.length, photos, plan: crops.get(a.id) || null,
      });
    }
    return PE.pdfio.punchReport(data);
  }
  async function drawingPrintBytes() {
    if (state.draft) await finishDraft();
    const o = await saveOpts();
    // print what's shown on the drawing
    return PE.pdfio.flatten(state.bytes, state.annots.filter((a) => markupShown(a, true)), state.pages.map((x) => x.vp), scaleFor, { media: o.media, docFiles: o.docFiles, layers: layersForSave(), labelOf: pageLabel });
  }
  async function openPreview(kind) {
    if (!state.doc) return toast('Open a PDF first');
    if (kind === 'punch' && !punchItems().length) return toast('No punch items yet — use the Punch tool, or select a markup and tap Add to punch list', 5000);
    pp.kind = kind;
    $('#print-preview').hidden = false;
    $('#pp-title').textContent = kind === 'punch' ? 'Punch list — print preview' : kind === 'index' ? 'Sheet index — print preview' : 'Drawing with markups — print preview';
    $('#pp-opts').hidden = kind !== 'punch';
    $('#pp-print').textContent = isIOS ? 'Share / Print…' : 'Print…';
    await buildPreview();
  }
  async function buildPreview() {
    const seq = ++pp.seq;
    $('#pp-info').textContent = '';
    $('#pp-save').disabled = $('#pp-print').disabled = true;
    pp.file = null;
    if (pp.io) pp.io.disconnect();
    $('#pp-pages').innerHTML = '<div class="pp-wait">Preparing the PDF…</div>';
    let bytes;
    try {
      bytes = pp.kind === 'punch' ? await punchReportBytes(previewOpts()) : pp.kind === 'index' ? await PE.pdfio.indexReport(sheetIndexPdfData()) : await drawingPrintBytes();
    } catch (e) {
      console.error(e);
      if (seq === pp.seq) $('#pp-pages').innerHTML = `<div class="pp-wait">Couldn't make the PDF: ${esc(e.message || e)}</div>`;
      return;
    }
    if (seq !== pp.seq || $('#print-preview').hidden) return;
    const base2 = baseName().replace(/-(markup|flattened)$/i, '');
    pp.file = new File([bytes], pp.kind === 'punch' ? `${base2}-punch-list.pdf` : pp.kind === 'index' ? `${base2}-sheet-index.pdf` : `${base2}-print.pdf`, { type: 'application/pdf' });
    $('#pp-save').disabled = $('#pp-print').disabled = false;
    if (pp.doc) pp.doc.destroy();
    pp.doc = null;
    const doc = await pdfjsLib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    if (seq !== pp.seq) return doc.destroy();
    pp.doc = doc;
    const wrap = $('#pp-pages');
    wrap.innerHTML = '';
    $('#pp-info').textContent = `${doc.numPages} page${doc.numPages > 1 ? 's' : ''} · ${fmtSize(bytes.length)}`;
    const maxW = Math.max(240, Math.min(900, wrap.clientWidth - 32));
    pp.io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting || en.target.dataset.done) continue;
        en.target.dataset.done = '1';
        renderPreviewPage(doc, +en.target.dataset.n, en.target, seq);
      }
    }, { root: wrap, rootMargin: '400px' });
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      if (seq !== pp.seq) return;
      const v = page.getViewport({ scale: 1 });
      const f = Math.min(maxW / v.width, (maxW * 1.3) / v.height);
      const holder = document.createElement('div');
      holder.className = 'pp-page';
      holder.dataset.n = i;
      holder.style.width = Math.round(v.width * f) + 'px';
      holder.style.height = Math.round(v.height * f) + 'px';
      wrap.append(holder);
      pp.io.observe(holder);
    }
  }
  async function renderPreviewPage(doc, n, holder, seq) {
    try {
      const page = await doc.getPage(n);
      const v = page.getViewport({ scale: 1 });
      const f = (parseFloat(holder.style.width) / v.width) * Math.min(2, window.devicePixelRatio || 1);
      const vp = page.getViewport({ scale: f });
      const c = document.createElement('canvas');
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      if (seq === pp.seq) holder.append(c);
    } catch (e) { /* preview closed */ }
  }
  function closePreview() {
    $('#print-preview').hidden = true;
    pp.seq++;
    if (pp.io) pp.io.disconnect();
    if (pp.doc) pp.doc.destroy();
    pp.doc = null;
    pp.file = null;
    $('#pp-pages').innerHTML = '';
    reportImgCache.clear();
  }
  $('#pp-close').addEventListener('click', closePreview);
  $('#pp-opts').addEventListener('change', () => {
    clearTimeout(pp.timer);
    pp.timer = setTimeout(buildPreview, 250);
  });
  const shareOrDownload = (f) => {
    if (isIOS && navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f] }).catch((e) => e && e.name !== 'AbortError' && download(f, f.name));
      return true;
    }
    return false;
  };
  $('#pp-save').addEventListener('click', () => {
    const f = pp.file;
    if (f && !shareOrDownload(f)) download(f, f.name);
  });
  $('#pp-print').addEventListener('click', () => {
    const f = pp.file;
    if (!f || shareOrDownload(f)) return; // iPad: the share sheet has Print
    const url = URL.createObjectURL(f);
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    fr.onload = () => {
      try {
        fr.contentWindow.focus();
        fr.contentWindow.print();
      } catch (e) {
        window.open(url, '_blank');
      }
      setTimeout(() => {
        fr.remove();
        URL.revokeObjectURL(url);
      }, 60000);
    };
    fr.src = url;
    document.body.append(fr);
  });

  /* ---------------- dimension value: type it right on the line ---------------- */
  function closeInlineEditor(save) {
    if (state.inlineEditor) state.inlineEditor.finish(save);
  }

  function openInlineEditor(a, fresh) {
    if (a && a.locked) return lockedNote();
    closeInlineEditor(true);
    const pg = state.pages[a.page];
    if (!pg || !a.points[1]) return;
    const q0 = a.points[0], q1 = a.points[1], L = G.dist(q0, q1), off = L > 0.5 ? +a.offset || 0 : 0;
    // on its text (where it was moved to); else on the line as drawn, pulled out from the points it's pinned to
    const lb = dimLabelBox(a);
    const mid = lb ? [lb.x + lb.w / 2, lb.y + lb.h / 2] : [(q0[0] + q1[0]) / 2 - (off * (q1[1] - q0[1])) / (L || 1), (q0[1] + q1[1]) / 2 + (off * (q1[0] - q0[0])) / (L || 1)];
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'inline-edit';
    inp.value = a.text || '';
    inp.placeholder = 'Type value — or leave blank';
    inp.setAttribute('enterkeyhint', 'done');
    inp.setAttribute('autocomplete', 'off');
    inp.setAttribute('autocapitalize', 'off');
    inp.spellcheck = false;
    inp.style.left = mid[0] * state.scale + 'px';
    inp.style.top = mid[1] * state.scale + 'px';
    inp.style.color = a.style.stroke || '#e53935';
    const before = a.text || '';
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      const v = save ? inp.value.trim() : before;
      inp.remove();
      state.inlineEditor = null;
      if (v !== before) {
        if (!fresh) pushUndo();
        a.text = v;
        changed([a.page]);
      }
      if (state.revertAfterEdit === a.id) {
        state.revertAfterEdit = null;
        setTool('select');
        select(a.id);
      }
    };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        finish(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finish(false);
      }
    });
    inp.addEventListener('blur', () => finish(true));
    ['pointerdown', 'pointerup', 'dblclick'].forEach((t) => inp.addEventListener(t, (e) => e.stopPropagation()));
    pg.el.append(inp);
    state.inlineEditor = { a, finish };
    inp.focus({ preventScroll: true });
    inp.select();
  }

  function toDimension(a) {
    a.type = 'dimension';
    if (/^length( measurement)?$/i.test(a.subject || '')) a.subject = 'Dimension';
    a.text = '';
    a.style = { ...DEFAULT_STYLES.dimension, stroke: a.style.stroke, width: a.style.width, opacity: a.style.opacity, fontSize: a.style.fontSize || 12 };
  }

  async function calibrate(d) {
    const distPt = G.dist(d.points[0], d.points[1]);
    // in a viewport (the one being calibrated, or the one the line starts in): that viewport's scale
    const asked = state.calibrateIn && state.annots.find((x) => x.id === state.calibrateIn && x.type === 'viewport');
    const inVp = asked && asked.page === d.page ? asked : viewportAt(d.page, d.points[0]);
    state.calibrateIn = null;
    const cur = inVp ? inVp.vp.scale : pageScale(d.page);
    const unset = cur.unit === G.DEFAULT_SCALE.unit && Math.abs(cur.unitsPerPt - G.DEFAULT_SCALE.unitsPerPt) < 1e-12;
    const r = await dialog({
      title: inVp ? `Calibrate ${inVp.vp.name}` : 'Calibrate scale',
      html: `<p class="muted small">Measured ${(distPt / 72).toFixed(3)}" on paper. Enter the real-world length of the line you drew.</p>`,
      fields: [
        { name: 'len', label: 'Known length', type: 'number', value: '', attrs: { step: 'any', min: '0', required: 'required' } },
        { name: 'unit', label: 'Units', type: 'select', value: unset ? 'ft' : cur.unit, options: Object.keys(G.UNITS).map((u) => ({ value: u, label: G.UNITS[u].label })) },
        inVp
          ? { name: 'to', label: 'Apply to', type: 'select', value: 'vp', options: [{ value: 'vp', label: `Viewport: ${inVp.vp.name}` }, { value: 'page', label: `Page ${pageLabel(d.page)}, outside its viewports` }, { value: 'all', label: 'All pages, outside viewports' }] }
          : { name: 'all', label: 'Apply to all pages', type: 'checkbox', value: $('#scale-all').checked },
      ],
    });
    if (!r) return;
    const len = parseFloat(r.len);
    if (!(len > 0)) return toast('Enter a length greater than zero');
    const sc = { unitsPerPt: len / distPt, unit: r.unit };
    sc.name = scaleName(sc);
    pushUndo();
    if (inVp && r.to === 'vp') {
      setViewportScale(inVp, sc);
      toast(`${inVp.vp.name}: ${sc.name}`);
    } else {
      const all = inVp ? r.to === 'all' : r.all;
      if (all) state.scales = { all: sc, pages: {} };
      else state.scales.pages[d.page] = sc;
      state.annots.forEach((a) => (all || a.page === d.page) && delete a.importedText);
      changed();
      toast(`Scale set: ${sc.name}`);
    }
    if (state.afterCalibrate) {
      const next = state.afterCalibrate;
      state.afterCalibrate = null;
      next();
    } else setTool('length');
  }

  /* ---------------- pointer interaction ---------------- */
  function startPan(e) {
    state.drag = { kind: 'pan', x: e.clientX, y: e.clientY, sl: viewer.scrollLeft, st: viewer.scrollTop, pointerId: e.pointerId, t0: performance.now() };
    viewer.classList.add('panning');
  }

  function capture(el, id) {
    try {
      el.setPointerCapture(id);
    } catch (err) { /* synthetic or already-released pointer */ }
  }

  /** Pen pressure (0–1) is kept as a 3rd value on freehand pen points. */
  function withPressure(p, ev, type) {
    if (type !== 'pen' || ev.pointerType !== 'pen') return p;
    return [p[0], p[1], Math.round((ev.pressure > 0 ? ev.pressure : 0.5) * 100) / 100];
  }

  function eraseAt(i, p, dg, pointerType) {
    const hit = hitAt(i, p, (pointerType === 'pen' ? 7 : 6) / state.scale, { noSpaces: true, noViewports: true });
    if (!hit) return;
    if (hit.locked) {
      if (!dg.noted) lockedNote();
      dg.noted = true;
      return;
    }
    if (!dg.undone) {
      pushUndo();
      dg.undone = true;
    }
    state.annots = state.annots.filter((a) => a !== hit);
    if (state.sel === hit.id) {
      state.sel = null;
      renderSel();
    }
    renderAnnots(i);
  }

  /** Pointer reach in screen pixels: fingers and pens are less precise than a mouse. */
  function reach(e, px) {
    return e.pointerType === 'touch' ? px * 2.4 : e.pointerType === 'pen' ? px * 1.5 : px;
  }

  function fingerTap(e) {
    const i = pageUnder(e);
    if (i == null) return;
    const p = pagePoint(e, i);
    if (state.pickRoom) return pickRoomAt(i, p);
    if (tagReview && reviewTapAt(i, p, reach(e, 4) / state.scale)) return; // a count being checked: a tag left out, or back
    if (state.tool === 'link') {
      // the Link tool: a tap picks a link (or lets go of one)
      const lk = linkAt(i, p, reach(e, 4) / state.scale, true);
      if (lk) return select(lk.id);
      if (state.sel) select(null);
      return;
    }
    if (state.tool === 'image') return pickPhotos({ kind: 'place', page: i, p });
    if (state.tool === 'punch') return newPunchAt(i, p);
    if (state.tool === 'write') return writeTap(i, p, reach(e, 5) / state.scale);
    if (state.tool === 'stamp') return placeStamp(i, p);
    if (state.tool === 'legend') return placeLegend(i, p);
    if (MULTI_TOOLS.has(state.tool)) {
      const sp = snapAt(i, p, e);
      return multiPointTap(i, sp || p, e, !!sp);
    }
    if (state.tool === 'selectbox') {
      // Select Multiple: a tap adds the markup there or takes it out; a tap on empty paper starts over
      const h = hitAt(i, p, reach(e, 5) / state.scale, { noSpaces: true, noViewports: true });
      return h ? toggleSel(h.id) : selectMany([]);
    }
    const bh = badgeHit(i, p, e);
    if (bh) return openMarkupPhotos(bh, firstPhotoIndex(bh));
    const hit = keepPhoto(i, p, hitAt(i, p, reach(e, 5) / state.scale));
    if (!hit) {
      const tol = reach(e, 3) / state.scale;
      // a link there (a detail callout, a sheet in the drawing index): go to its sheet
      if (followLink(linkAt(i, p, tol, false, true))) return;
      // a tag (a fixture's type, a keynote): its row
      if (pinTagAt(i, p, tol)) return;
      if (state.sel || state.multi) return select(null);
      // a web link in the drawing (a fixture linked to its maker's page): offered
      followLink(linkAt(i, p, tol));
      return;
    }
    if (e.shiftKey && multiOk(hit)) return toggleSel(hit.id);
    if (state.sel === hit.id) {
      // tap a selected markup again to edit its text (or see its photo)
      if (hit.type === 'dimension') return openInlineEditor(hit, false);
      if (TEXT_TYPES.has(hit.type)) return editText(hit);
      if (hit.type === 'image' || hit.type === 'attachment' || (hit.type === 'punch' && hit.photos)) return openMarkupPhotos(hit, 0);
    }
    if (state.tool !== 'select') setTool('select');
    select(hit.id);
  }

  /** A tap inside the selected photo stays with it: a fixture's marker (or any markup) drawn over it doesn't take it —
   *  so resizing or moving the photo isn't cut short by picking what's on it. */
  function keepPhoto(i, p, hit) {
    const a = selected();
    if (!a || a.type !== 'image' || a.page !== i || (hit && hit.id === a.id)) return hit;
    const r = G.rectFrom(a.points[0], a.points[1] || a.points[0]), t = 2 / state.scale;
    return p[0] >= r.x - t && p[0] <= r.x + r.w + t && p[1] >= r.y - t && p[1] <= r.y + r.h + t ? a : hit;
  }

  function hitAt(i, p, tolerance, opts) {
    const tol = tolerance || 5 / state.scale;
    for (const photos of [false, true]) { // photos are drawn underneath the other markups
      for (let k = state.annots.length - 1; k >= 0; k--) {
        const a = state.annots[k];
        if (a.page !== i || a.type === 'space' || a.type === 'link' || (a.type === 'image') !== photos || (opts && opts.noViewports && a.type === 'viewport') || !markupShown(a)) continue;
        const g = geo(a);
        if (G.hitTest(a, p, tol, g.ctx, g.ops, g.bbox)) return a;
      }
    }
    // spaces last, and only by their outline or name (tapping inside a room isn't picking the room)
    if (!(opts && opts.noSpaces)) {
      for (let k = state.annots.length - 1; k >= 0; k--) {
        const a = state.annots[k];
        if (a.page === i && a.type === 'space' && a.points.length > 2 && markupShown(a) && onSpaceEdge(a, p, tol)) return a;
      }
    }
    return null;
  }

  function onPointerDown(e, i) {
    if (!state.pages.length) return;
    viewer.focus({ preventScroll: true });
    // no emulated mouse events afterwards: on iPad they would steal focus from the value box
    e.preventDefault();
    const svg = state.pages[i].svg;
    // a count being checked: a tap (a click, the Pencil, a finger) on a tag lit up leaves it out, or counts it again —
    // when it's let go (a drag from it scrolls)
    if (tagReview && e.button === 0) {
      const p0 = pagePoint(e, i), tol0 = reach(e, 3) / state.scale;
      if (reviewSpotAt(i, p0, tol0)) {
        startPan(e);
        state.drag.review = { i, p: p0, tol: tol0 };
        capture(svg, e.pointerId);
        return;
      }
    }
    const isPen = e.pointerType === 'pen';
    const penEraser = isPen && (e.button === 5 || (e.buttons & 32) !== 0);
    const barrel = isPen && e.button === 2;
    if (e.button === 1 || barrel || state.spaceDown || state.tool === 'pan') {
      e.preventDefault();
      startPan(e);
      // a tap on a link (not a drag) goes to its sheet
      if (state.tool === 'pan' && e.button === 0 && !state.spaceDown) clickTargets(i, pagePoint(e, i), reach(e, 2) / state.scale, false);
      capture(svg, e.pointerId);
      return;
    }
    if (penEraser || (state.tool === 'eraser' && e.button === 0)) {
      e.preventDefault();
      capture(svg, e.pointerId);
      state.drag = { kind: 'erase', page: i, pointerId: e.pointerId, pointerType: e.pointerType, undone: false };
      eraseAt(i, pagePoint(e, i), state.drag, e.pointerType);
      return;
    }
    if (e.button !== 0) return;
    let p = pagePoint(e, i);
    if (state.pickRoom) {
      capture(svg, e.pointerId);
      state.drag = { kind: 'pickroom', page: i, p, pointerId: e.pointerId, pointerType: e.pointerType, x: e.clientX, y: e.clientY };
      return;
    }
    if (state.pickSchedule) {
      // Read from the drawing: the box round the schedule
      capture(svg, e.pointerId);
      state.drag = { kind: 'schedbox', start: p, end: null, page: i, pointerId: e.pointerId, pointerType: e.pointerType, x: e.clientX, y: e.clientY };
      return;
    }
    const t = state.tool;
    capture(svg, e.pointerId);
    const sp = snapAt(i, p, e);
    const snapped = !!sp;
    if (sp) p = sp;

    if (t === 'link') {
      // the Link tool: a tap on a link picks it (drag it to move it, a corner to resize it); elsewhere, drag a new one
      const a = selected();
      if (a && a.type === 'link' && a.page === i && !a.locked) {
        const hp = handlePoints(a);
        for (let k = 0; k < hp.length; k++) {
          if (G.dist(hp[k], p) > reach(e, 7) / state.scale) continue;
          state.drag = { kind: 'handle', a, k, undone: false, page: i, pointerId: e.pointerId, pointerType: e.pointerType, orig: clone(a.points), aspect: null, anchor: hp[(k + 2) % 4] };
          return;
        }
      }
      const lk = linkAt(i, p, reach(e, 3) / state.scale, true);
      if (lk) {
        const wasSelected = state.sel === lk.id;
        select(lk.id);
        state.drag = { kind: 'move', wasSelected, locked: !!lk.locked, a: lk, start: p, orig: clone(lk.points), origHoles: null, undone: false, page: i, pointerId: e.pointerId, pointerType: e.pointerType, pull: null };
        return;
      }
      if (state.sel) select(null);
    }
    if (t === 'select' || t === 'selectbox') {
      // several selected (or one, with Select Multiple): drag any of them to move them all
      const addKey = e.shiftKey || e.ctrlKey || e.metaKey;
      const tol = reach(e, 5) / state.scale;
      const group = (t === 'selectbox' ? selection().filter(multiOk) : multiSel()).filter((a) => a.page === i);
      const onGroup = group.slice().reverse().find((a) => {
        const g = geo(a);
        return G.hitTest(a, p, tol, g.ctx, g.ops, g.bbox);
      });
      if (onGroup && !addKey) {
        const list = group.filter((a) => !a.locked); // locked ones stay put
        state.drag = {
          kind: 'movemany', list, held: group.length - list.length, tap: onGroup, start: p, undone: false, page: i, pointerId: e.pointerId, pointerType: e.pointerType,
          orig: new Map(list.map((a) => [a.id, { points: clone(a.points), holes: a.holes ? clone(a.holes) : null }])),
        };
        return;
      }
      // Select Multiple (or Shift with Select on empty paper): drag a box round the markups to pick;
      // a tap picks the one there, or takes it out
      const hit = hitAt(i, p, tol, { noSpaces: true, noViewports: true });
      const pick = hit && multiOk(hit) ? hit : null;
      if (t === 'selectbox' || (addKey && !pick)) {
        state.drag = { kind: 'marquee', start: p, end: null, tap: pick, add: addKey, page: i, pointerId: e.pointerId, pointerType: e.pointerType, x: e.clientX, y: e.clientY };
        return;
      }
      if (addKey) return toggleSel(pick.id);
    }
    if (t === 'select') {
      const a = selected();
      if (a && a.page === i && !a.locked) {
        const hp = handlePoints(a);
        for (let k = 0; k < hp.length; k++) {
          if (G.dist(hp[k], p) <= reach(e, 7) / state.scale) {
            // double-tap a corner of a space / polygon / area / polyline: remove it
            const now = performance.now();
            if (VERTEX_TYPES.has(a.type) && lastVertexTap && lastVertexTap.id === a.id && lastVertexTap.k === k && now - lastVertexTap.t < 400) {
              lastVertexTap = null;
              removeVertex(a, k);
              return;
            }
            lastVertexTap = { id: a.id, k, t: now };
            const r = a.type === 'image' || a.type === 'viewport' ? G.rectFrom(a.points[0], a.points[1]) : null;
            state.drag = {
              kind: 'handle', a, k, undone: false, page: i, pointerId: e.pointerId, pointerType: e.pointerType, orig: clone(a.points),
              aspect: r && r.h > 0 && a.type === 'image' ? r.w / r.h : null, anchor: r ? hp[(k + 2) % 4] : null,
            };
            return;
          }
        }
        // a + on an edge: a new corner there, ready to drag
        const mk = midpointHit(a, p, e);
        if (mk >= 0) {
          const before = clone(a.points);
          pushUndo();
          const q = edgeMidpoints(a).find((x) => x.k === mk).p;
          a.points.splice(mk + 1, 0, [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]);
          delete a.importedText;
          state.activeVertex = { id: a.id, k: mk + 1 };
          lastVertexTap = null;
          state.drag = { kind: 'handle', a, k: mk + 1, undone: true, added: true, page: i, pointerId: e.pointerId, pointerType: e.pointerType, orig: before };
          renderAnnots(a.page);
          renderSel();
          return;
        }
      }
      const bh = badgeHit(i, p, e);
      if (bh) {
        state.drag = { kind: 'badge', a: bh, page: i, pointerId: e.pointerId, pointerType: e.pointerType, x: e.clientX, y: e.clientY };
        return;
      }
      const hit = keepPhoto(i, p, hitAt(i, p, reach(e, 5) / state.scale));
      if (hit) {
        const wasSelected = state.sel === hit.id;
        select(hit.id);
        state.drag = {
          kind: 'move', wasSelected, locked: !!hit.locked, a: hit, start: p, orig: clone(hit.points), origHoles: hit.holes ? clone(hit.holes) : null, undone: false, page: i, pointerId: e.pointerId, pointerType: e.pointerType,
          // a length or dimension: dragging pulls its line out (its ends stay pinned to what was measured);
          // grabbed by its text, dragging along the line slides the text instead
          pull: PULL_TYPES.has(hit.type) && hit.points.length > 1 ? { off0: +hit.offset || 0, lab0: hit.labelAt, onLabel: onDimLabel(hit, p, reach(e, 3) / state.scale) } : null,
        };
      } else {
        const had = !!(state.sel || state.multi);
        select(null);
        startPan(e);
        clickTargets(i, p, reach(e, 2) / state.scale, had);
      }
      return;
    }

    const d = state.draft;
    if (d && d.page !== i) finishDraft();

    if (t === 'stamp') {
      placeStamp(i, p);
      return;
    }
    if (t === 'legend') {
      placeLegend(i, p);
      return;
    }
    if (t === 'image' || t === 'punch' || t === 'write') {
      // acts when the tap ends (the iPad photo picker only opens then)
      state.drag = { kind: 'photo', tool: t, page: i, p, pointerId: e.pointerId, pointerType: e.pointerType, x: e.clientX, y: e.clientY };
      return;
    }
    if (!(d && d.page === i) && SCALE_TOOLS.has(t) && needsScaleAt(i, p)) {
      askMeasureScale(i, t);
      return;
    }
    if (MULTI_TOOLS.has(t)) return multiPointTap(i, p, e, snapped);
    if (DRAG_TOOLS.has(t)) {
      if (d && d.clickMode && d.page === i) {
        const end = e.shiftKey && !snapped ? constrain(d.points[0], p, BOX_TOOLS.has(d.type)) : p;
        d.points[1] = end;
        state.draft = null;
        renderDraft();
        setHint(toolHint(t));
        if (d.type === 'calibrate') calibrate(d);
        else if (d.type === 'region') regionDone(d);
        else if (d.type === 'spacerect' && G.dist(d.points[0], d.points[1]) > 1 / state.scale) createSpace(expandDraft(d));
        else if (d.type === 'viewport') createViewport(d);
        else if (d.type === 'link') createLink(d);
        else if (G.dist(d.points[0], d.points[1]) > 1 / state.scale) {
          const a = newMarkup(d);
          commit(a);
          if (a.type === 'dimension') state.pendingEditor = { id: a.id, pointerId: e.pointerId };
          afterPlace(a);
        }
        return;
      }
      const pts = t === 'pen' || t === 'highlight' ? [withPressure(p, e, t)] : [p, p.slice()];
      state.draft = { type: t, page: i, points: pts, style: draftStyle(t) };
      state.drag = { kind: 'draw', page: i, pointerId: e.pointerId, pointerType: e.pointerType };
      renderDraft();
    }
  }

  /* Pulling a length's or dimension's line out (its ends stay where they were measured) */
  const PULL_TYPES = new Set(['length', 'dimension']);
  /** Pull a's line to off0 + the drag (dx, dy) across it; close to the measured line, it goes back onto it. */
  function pullTo(a, off0, dx, dy) {
    const q0 = a.points[0], q1 = a.points[1], L = G.dist(q0, q1);
    if (!(L > 0.01)) return;
    let off = off0 + (dx * -(q1[1] - q0[1]) + dy * (q1[0] - q0[0])) / L;
    if (Math.abs(off) * state.scale < 4) off = 0;
    off = Math.round(off * 100) / 100;
    if (off) a.offset = off;
    else delete a.offset;
  }
  /** A length's or dimension's text: its box on the drawing (page units), or null. */
  function dimLabelBox(a) {
    const t = PULL_TYPES.has(a.type) && geo(a).ops.texts[0];
    if (!t) return null;
    const w = G.textWidth(t.text, t.size) + 8, h = t.size + 5, cy = t.y - t.size * 0.35;
    return { x: t.x - w / 2, y: cy - h / 2, w, h, text: t.text, size: t.size };
  }
  const onDimLabel = (a, p, tol) => {
    const b = dimLabelBox(a);
    return !!b && p[0] >= b.x - tol && p[0] <= b.x + b.w + tol && p[1] >= b.y - tol && p[1] <= b.y + b.h + tol;
  };
  /** Slide a's text along its line by dt (a share of the line) from where it was (lab0; the middle if unset):
   *  to just past either end at most; close to the middle, back to the middle. */
  function slideTo(a, lab0, dt) {
    const b = dimLabelBox(a), L = G.dist(a.points[0], a.points[1]);
    if (!b || !(L > 0.01)) return;
    const lim = G.labelReach(L, b.text, b.size);
    let t = Math.max(-lim, Math.min(1 + lim, (lab0 == null ? 0.5 : +lab0) + dt));
    if (Math.abs(t - 0.5) * L * state.scale < 4) t = 0.5;
    t = Math.round(t * 10000) / 10000;
    if (t === 0.5) delete a.labelAt;
    else a.labelAt = t;
  }
  /* Reshaping spaces, polygons, areas and polylines after they're drawn */
  const VERTEX_TYPES = new Set(['space', 'polygon', 'polycloud', 'area', 'volume', 'perimeter', 'polyline', 'polylength']);
  const OPEN_VERTEX_TYPES = new Set(['polyline', 'polylength']);
  let lastVertexTap = null;
  /** The middle of each edge long enough to grab (where a + adds a corner). */
  function edgeMidpoints(a) {
    if (!VERTEX_TYPES.has(a.type) || !a.points || a.points.length < 2) return [];
    const P = a.points, n = P.length, out = [];
    const edges = OPEN_VERTEX_TYPES.has(a.type) ? n - 1 : n;
    for (let k = 0; k < edges; k++) {
      const q0 = P[k], q1 = P[(k + 1) % n];
      if (G.dist(q0, q1) * state.scale < 30) continue; // too short to show a +
      out.push({ k, p: [(q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2] });
    }
    return out;
  }
  function midpointHit(a, p, e) {
    const r = reach(e, 8) / state.scale;
    let best = -1, bd = Infinity;
    for (const m of edgeMidpoints(a)) {
      const d = G.dist(m.p, p);
      if (d <= r && d < bd) { bd = d; best = m.k; }
    }
    return best;
  }
  function removeVertex(a, k) {
    if (a.locked) return lockedNote();
    const min = OPEN_VERTEX_TYPES.has(a.type) ? 2 : 3;
    if (a.points.length <= min) return toast(`${a.type === 'space' ? 'A space' : 'This shape'} needs at least ${min} corners`);
    pushUndo();
    a.points.splice(k, 1);
    delete a.importedText;
    state.activeVertex = null;
    changed([a.page]);
    toast('Corner removed', 1200);
  }

  /* Point-by-point tools (space, polyline, area, polygon, count…): each tap adds a point.
   * Finish with ✓ Done, a double tap, a tap on the first point (closed shapes), or Enter. */
  const CLOSED_TOOLS = new Set(['space', 'polygon', 'polycloud', 'area', 'volume', 'perimeter', 'cutout']);
  let lastPointTap = null;
  function multiPointTap(i, p, e, snapped) {
    const t = state.tool;
    const now = performance.now();
    const dd = state.draft && state.draft.type === t && state.draft.page === i ? state.draft : null;
    if (dd) {
      const prev = lastPointTap;
      // a double tap finishes (instead of adding the same point twice)
      if (prev && now - prev.t < 380 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 18) {
        lastPointTap = null;
        return finishDraft();
      }
      // a tap on the first point closes the shape
      const placed = t === 'count' ? dd.points.length : dd.points.length - 1;
      if (CLOSED_TOOLS.has(t) && placed >= 3 && G.dist(p, dd.points[0]) * state.scale <= reach(e, 12)) {
        lastPointTap = null;
        return finishDraft();
      }
      if (t === 'count') dd.points.push(p);
      else {
        const last = e.shiftKey && !snapped ? constrain(dd.points[dd.points.length - 2], p) : p;
        dd.points[dd.points.length - 1] = last;
        dd.points.push(last.slice());
      }
      lastPointTap = { t: now, x: e.clientX, y: e.clientY };
      if (t === 'angle' && dd.points.length >= 4) return finishDraft();
    } else {
      if (state.draft) finishDraft();
      if (t === 'cutout') {
        const target = state.annots.find((x) => x.id === state.cutoutTarget);
        if (!target || target.page !== i) return toast('Tap inside the selected area to draw its cutout');
      }
      state.draft = { type: t, page: i, points: t === 'count' ? [p] : [p, p.slice()], style: draftStyle(t) };
      lastPointTap = { t: now, x: e.clientX, y: e.clientY };
      // a schedule's tool (Type A): one fixture a tap, each its own markup
      if (t === 'count' && state.preset && state.preset.single && state.preset.tool === 'count') {
        lastPointTap = null;
        return finishDraft();
      }
    }
    renderDraft();
  }
  function undoDraftPoint() {
    const d = state.draft;
    if (!d || !MULTI_TOOLS.has(d.type)) return;
    const keep = d.type === 'count' ? 1 : 2;
    if (d.points.length > keep) {
      d.points.splice(d.points.length - (d.type === 'count' ? 1 : 2), 1);
      renderDraft();
    } else cancelDraft();
  }
  /** ✓ Done / Undo point / Cancel while a point-by-point shape is being drawn (there's no Enter key on an iPad). */
  function updateDraftBar() {
    const d = state.draft, bar = $('#draft-bar');
    const on = !!(d && MULTI_TOOLS.has(d.type));
    bar.hidden = !on;
    if (!on) return;
    const n = d.type === 'count' ? d.points.length : d.points.length - 1;
    const need = MIN_POINTS[d.type] || 2;
    const name = d.type === 'space' ? 'Space' : TOOL_LABELS[d.type] || d.type;
    $('#draft-info').textContent = n < need
      ? `${name}: tap ${need - n} more point${need - n > 1 ? 's' : ''}`
      : `${name}: ${n} point${n > 1 ? 's' : ''}${CLOSED_TOOLS.has(d.type) ? ' — tap the first point or Done' : ' — Done to finish'}`;
    $('#draft-done').disabled = n < need;
  }
  $('#draft-bar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-draft]');
    if (!b) return;
    if (b.dataset.draft === 'done') finishDraft();
    else if (b.dataset.draft === 'undo') undoDraftPoint();
    else cancelDraft();
  });

  function onPointerMove(e) {
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      const st0 = multiTap && multiTap.start.get(e.pointerId);
      if (st0) multiTap.moved = Math.max(multiTap.moved, Math.hypot(e.clientX - st0[0], e.clientY - st0[1]));
      if (state.gesture) return pinchMove();
    }
    const dg = state.drag;
    if (dg && dg.pointerId != null && e.pointerId !== dg.pointerId) return;
    if (!dg && e.pointerType === 'mouse' && !e.buttons && state.schedules.length) {
      // a mouse on a tag (a fixture's type, a keynote…): a moment there shows its row
      const hi = pageUnder(e);
      hoverTag(hi, hi == null ? null : pagePoint(e, hi));
    }
    if (dg && dg.kind === 'pan') {
      viewer.scrollLeft = dg.sl - (e.clientX - dg.x);
      viewer.scrollTop = dg.st - (e.clientY - dg.y);
      return;
    }
    // locate page under cursor for status / rubber band
    const pgI = dg && dg.page != null ? dg.page : state.draft ? state.draft.page : pageUnder(e);
    if (pgI == null) return;
    const p = pagePoint(e, pgI);
    updateCursorStatus(p, pgI);

    if (dg && dg.kind === 'erase') {
      for (const ev of coalesced(e)) eraseAt(dg.page, pagePoint(ev, dg.page), dg, dg.pointerType);
      return;
    }
    if (dg && dg.kind === 'schedbox') {
      dg.end = p;
      renderSel();
      return;
    }
    if (dg && dg.kind === 'marquee') {
      if (!dg.end && Math.hypot(e.clientX - dg.x, e.clientY - dg.y) < reach(e, 4)) return;
      dg.end = p;
      renderSel();
      return;
    }
    if (dg && dg.kind === 'movemany') {
      const dx = p[0] - dg.start[0], dy = p[1] - dg.start[1];
      if (!dg.undone) {
        if (Math.hypot(dx, dy) * state.scale < 3) return;
        if (dg.held && !dg.noted) {
          dg.noted = true;
          if (dg.list.length) toast(`${dg.held} locked one${dg.held > 1 ? 's stay' : ' stays'} where ${dg.held > 1 ? 'they are' : 'it is'}`, 2500);
          else lockedNote(dg.held);
        }
        if (!dg.list.length) return;
        pushUndo();
        dg.undone = true;
      }
      for (const a of dg.list) {
        const o = dg.orig.get(a.id);
        a.points = o.points.map((q) => [q[0] + dx, q[1] + dy, ...q.slice(2)]);
        if (o.holes) a.holes = o.holes.map((h) => h.map((q) => [q[0] + dx, q[1] + dy]));
      }
      renderAnnots(dg.page);
      renderSel();
      return;
    }
    if (dg && dg.kind === 'move') {
      const dx = p[0] - dg.start[0], dy = p[1] - dg.start[1];
      if (dg.locked) {
        // it stays put; once it's clearly being dragged, say why
        if (!dg.noted && Math.hypot(dx, dy) * state.scale > 8) {
          dg.noted = true;
          lockedNote();
        }
        return;
      }
      if (!dg.undone) {
        // grabbed by its text: which way it goes decides (along the line or across), so a few pixels first
        if (Math.hypot(dx, dy) * state.scale < (dg.pull && dg.pull.onLabel ? 6 : 2)) return;
        pushUndo();
        dg.undone = true;
      }
      if (dg.pull) {
        const a = dg.a, q0 = a.points[0], q1 = a.points[1], L = G.dist(q0, q1) || 1;
        const along = (dx * (q1[0] - q0[0]) + dy * (q1[1] - q0[1])) / L;
        if (dg.pull.onLabel && !dg.pull.axis) dg.pull.axis = Math.abs(along) >= Math.abs((dy * (q1[0] - q0[0]) - dx * (q1[1] - q0[1])) / L) ? 'along' : 'across';
        if (dg.pull.axis === 'along') slideTo(a, dg.pull.lab0, along / L);
        else pullTo(a, dg.pull.off0, dx, dy);
        renderAnnots(a.page);
        renderSel();
        return;
      }
      let mx = dx, my = dy;
      if (dg.a.type === 'image') {
        // a photo stays on its sheet (beyond its edge, its corners couldn't be grabbed); one hanging off it moves freely
        const pg = state.pages[dg.a.page], xs = dg.orig.map((q) => q[0]), ys = dg.orig.map((q) => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        if (pg && pg.vp && x0 >= 0 && x1 <= pg.vp.width) mx = Math.max(-x0, Math.min(pg.vp.width - x1, dx));
        if (pg && pg.vp && y0 >= 0 && y1 <= pg.vp.height) my = Math.max(-y0, Math.min(pg.vp.height - y1, dy));
      }
      dg.a.points = dg.orig.map((q) => [q[0] + mx, q[1] + my, ...q.slice(2)]);
      if (dg.origHoles) dg.a.holes = dg.origHoles.map((h) => h.map((q) => [q[0] + mx, q[1] + my]));
      renderAnnots(dg.a.page);
      renderSel();
      return;
    }
    if (dg && dg.kind === 'handle') {
      if (!dg.undone) {
        pushUndo();
        dg.undone = true;
      }
      const a = dg.a;
      if ((a.type === 'image' || a.type === 'viewport' || a.type === 'link') && dg.anchor) {
        const o = dg.anchor;
        let q = dg.aspect && !e.shiftKey ? keepAspect(o, p, dg.aspect) : p;
        const min = 12 / state.scale; // never smaller than a fingertip
        if (Math.abs(q[0] - o[0]) < min || Math.abs(q[1] - o[1]) < min) {
          const sx = Math.sign(q[0] - o[0]) || 1, sy = Math.sign(q[1] - o[1]) || 1;
          const ar = dg.aspect && !e.shiftKey ? dg.aspect : 1;
          q = ar >= 1 ? [o[0] + sx * min * ar, o[1] + sy * min] : [o[0] + sx * min, o[1] + sy * (min / ar)];
        }
        // its corner kept on its sheet (beyond the edge it couldn't be grabbed again): as big as fits there, its shape kept
        const pg = state.pages[a.page], W = pg && pg.vp ? pg.vp.width : 0, H = pg && pg.vp ? pg.vp.height : 0;
        if (W && o[0] >= 0 && o[0] <= W && o[1] >= 0 && o[1] <= H && (q[0] < 0 || q[0] > W || q[1] < 0 || q[1] > H)) {
          if (dg.aspect && !e.shiftKey) {
            const fx = q[0] < 0 ? o[0] / (o[0] - q[0]) : q[0] > W ? (W - o[0]) / (q[0] - o[0]) : 1;
            const fy = q[1] < 0 ? o[1] / (o[1] - q[1]) : q[1] > H ? (H - o[1]) / (q[1] - o[1]) : 1;
            const f = Math.max(0, Math.min(1, fx, fy));
            q = [o[0] + (q[0] - o[0]) * f, o[1] + (q[1] - o[1]) * f];
          } else q = [Math.max(0, Math.min(W, q[0])), Math.max(0, Math.min(H, q[1]))];
        }
        a.points = [[Math.min(o[0], q[0]), Math.min(o[1], q[1])], [Math.max(o[0], q[0]), Math.max(o[1], q[1])]];
        renderAnnots(a.page);
        renderSel();
        return;
      }
      let q = p;
      const sq = a.type === 'pen' || a.type === 'highlight' ? null : snapAt(dg.page, p, e, a.id);
      if (sq) q = sq;
      else if (e.shiftKey && a.points.length === 2) q = constrain(a.points[1 - dg.k], p, BOX_TOOLS.has(a.type) || a.type === 'stamp');
      a.points[dg.k] = q;
      renderAnnots(a.page);
      renderSel();
      return;
    }
    const d = state.draft;
    if (d) {
      if (d.type === 'pen' || d.type === 'highlight') {
        if (dg && dg.kind === 'draw') {
          // every sample the pen/mouse produced since the last frame, for smooth fast strokes
          const minD = e.pointerType === 'pen' ? 0.6 : 1.2;
          for (const ev of coalesced(e)) {
            const q = withPressure(pagePoint(ev, pgI), ev, d.type);
            const last = d.points[d.points.length - 1];
            if (G.dist(last, q) * state.scale > minD) d.points.push(q);
            else if (q.length > 2 && last.length > 2) last[2] = Math.max(last[2], q[2]);
          }
        }
      } else if (d.type === 'count') {
        return;
      } else if (MULTI_TOOLS.has(d.type)) {
        d.points[d.points.length - 1] = snapAt(pgI, p, e) || (e.shiftKey ? constrain(d.points[d.points.length - 2], p) : p);
      } else {
        d.points[1] = snapAt(pgI, p, e) || (e.shiftKey ? constrain(d.points[0], p, BOX_TOOLS.has(d.type)) : p);
      }
      renderDraft();
      return;
    }
    if (!dg && !NO_SNAP_TOOLS.has(state.tool)) snapAt(pgI, p, e);
    if (state.tool === 'select' && !dg) {
      const sa = selected();
      const corner = sa && sa.type === 'image' && sa.page === pgI ? photoCorners(sa).findIndex((c) => G.dist(c, p) <= 8 / state.scale) : -1;
      const onMid = sa && sa.page === pgI && corner < 0 && midpointHit(sa, p, e) >= 0;
      const onVertex = sa && sa.page === pgI && VERTEX_TYPES.has(sa.type) && handlePoints(sa).some((h) => G.dist(h, p) <= 7 / state.scale);
      const hit = corner < 0 && !onMid && !onVertex && hitAt(pgI, p);
      state.pages[pgI].svg.style.cursor = corner >= 0 ? (corner % 2 ? 'nesw-resize' : 'nwse-resize') : onMid ? 'copy' : onVertex ? 'grab' : hit ? 'move' : '';
    }
    if (state.tool === 'selectbox' && !dg) {
      const on = selection().some((a) => {
        if (a.page !== pgI) return false;
        const g = geo(a);
        return G.hitTest(a, p, 5 / state.scale, g.ctx, g.ops, g.bbox);
      });
      state.pages[pgI].svg.style.cursor = on ? 'move' : '';
    }
  }

  function onPointerUp(e) {
    if (state.pendingEditor && state.pendingEditor.pointerId === e.pointerId) {
      const a = state.annots.find((x) => x.id === state.pendingEditor.id);
      state.pendingEditor = null;
      if (a) openInlineEditor(a, true);
    }
    if (e.pointerType === 'pen') penDown.delete(e.pointerId);
    if (e.pointerType === 'touch') {
      touches.delete(e.pointerId);
      if (state.gesture && touches.size < 2) state.gesture = null;
      if (!touches.size && multiTap) {
        const t = multiTap;
        multiTap = null;
        if (t.n >= 2 && e.type === 'pointerup' && performance.now() - t.t0 < 450 && t.moved < 14) return multiFingerTap(t);
      }
    }
    const dg = state.drag;
    if (dg && dg.pointerId != null && e.pointerId !== dg.pointerId) return;
    state.drag = null;
    viewer.classList.remove('panning');
    if (refitPending) {
      refitPending = false;
      if (state.zoomMode && state.pages.length) requestAnimationFrame(() => setZoom(state.zoomMode, null, true));
    }
    if (dg && (dg.kind === 'handle' || dg.kind === 'draw')) renderSnap(null);
    if (!dg) return;
    // a count being checked: a quick tap on a tag lit up — left out, or counted again
    if (dg.kind === 'pan' && dg.review && e.type === 'pointerup' && Math.hypot(e.clientX - dg.x, e.clientY - dg.y) < reach(e, 6) && performance.now() - dg.t0 < 700) {
      reviewTapAt(dg.review.i, dg.review.p, dg.review.tol);
      return;
    }
    // a quick finger tap that didn't scroll selects the markup under it
    if (dg.kind === 'pan' && dg.pointerType === 'touch' && e.type === 'pointerup' && Math.hypot(e.clientX - dg.x, e.clientY - dg.y) < 10 && performance.now() - dg.t0 < 600) {
      return fingerTap(e);
    }
    // a quick tap on a link with Select or Pan (a mouse, a pen): go to its sheet
    if (dg.kind === 'pan' && dg.link && e.type === 'pointerup' && Math.hypot(e.clientX - dg.x, e.clientY - dg.y) < reach(e, 6) && performance.now() - dg.t0 < 700) {
      followLink(dg.link);
      return;
    }
    // a quick click on a tag (a fixture's type, a keynote): its row, kept till you click elsewhere
    if (dg.kind === 'pan' && dg.tag && e.type === 'pointerup' && Math.hypot(e.clientX - dg.x, e.clientY - dg.y) < reach(e, 6) && performance.now() - dg.t0 < 700) {
      pinTagCard(dg.tag);
      return;
    }
    if (dg.kind === 'schedbox') {
      renderSel(); // the box goes
      if (e.type !== 'pointerup' || !dg.end) return;
      const r = G.rectFrom(dg.start, dg.end);
      if (r.w * state.scale < 16 || r.h * state.scale < 16) return toast('Drag a box around the whole schedule — its table, with its headings', 3000);
      readScheduleIn(dg.page, r);
      return;
    }
    if (dg.kind === 'pickroom') {
      if (e.type === 'pointerup' && Math.hypot(e.clientX - dg.x, e.clientY - dg.y) <= reach(e, 10)) pickRoomAt(dg.page, dg.p);
      return;
    }
    if (dg.kind === 'photo' || dg.kind === 'badge') {
      if (e.type !== 'pointerup' || Math.hypot(e.clientX - dg.x, e.clientY - dg.y) > reach(e, 10)) return;
      if (dg.kind === 'photo') return dg.tool === 'write' ? writeTap(dg.page, dg.p, reach(e, 5) / state.scale) : dg.tool === 'punch' ? newPunchAt(dg.page, dg.p) : pickPhotos({ kind: 'place', page: dg.page, p: dg.p });
      return openMarkupPhotos(dg.a, firstPhotoIndex(dg.a));
    }
    if (dg.kind === 'erase') {
      if (dg.undone) changed([dg.page]);
      return;
    }
    if (dg.kind === 'marquee') {
      renderSel(); // the box goes
      if (e.type !== 'pointerup') return;
      if (!dg.end) {
        // a tap: the markup there in or out; on empty paper, Select Multiple starts over
        if (dg.tap) return toggleSel(dg.tap.id);
        if (!dg.add) selectMany([]);
        return;
      }
      const r = G.rectFrom(dg.start, dg.end), m = 0.5;
      const inside = state.annots.filter((a) => {
        if (a.page !== dg.page || !multiOk(a)) return false;
        const b = geo(a).bbox;
        return b.x >= r.x - m && b.y >= r.y - m && b.x + b.w <= r.x + r.w + m && b.y + b.h <= r.y + r.h + m;
      });
      if (!inside.length) return toast('Nothing is wholly inside that box — draw it all the way round the markups', 3000);
      return selectMany([...selection().map((a) => a.id), ...inside.map((a) => a.id)]);
    }
    if (dg.kind === 'movemany') {
      if (dg.undone) {
        for (const a of dg.list) a.points = a.points.map((q) => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100, ...q.slice(2)]);
        changed([dg.page]);
      } else if (e.type === 'pointerup') {
        // a tap on one of them: Select Multiple takes it out, Select picks just that one
        if (state.tool === 'selectbox') toggleSel(dg.tap.id);
        else select(dg.tap.id);
      }
      return;
    }
    if (dg.kind === 'move' && !dg.undone && dg.wasSelected && e.type === 'pointerup') {
      // tap a selected markup again to edit its text (or see its photo)
      if (dg.a.type === 'dimension') return openInlineEditor(dg.a, false);
      if (TEXT_TYPES.has(dg.a.type)) return editText(dg.a);
      if (dg.a.type === 'image' || dg.a.type === 'attachment' || (dg.a.type === 'punch' && dg.a.photos)) return openMarkupPhotos(dg.a, 0);
    }
    if (dg.kind === 'handle' && VERTEX_TYPES.has(dg.a.type)) {
      state.activeVertex = { id: dg.a.id, k: dg.k };
      if (!dg.undone) {
        renderSel();
        refreshProps();
      }
    }
    if (dg.kind === 'handle' && dg.undone) delete dg.a.importedText;
    if (dg.kind === 'move' || dg.kind === 'handle') {
      if (dg.undone) {
        dg.a.points = dg.a.points.map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100, ...p.slice(2)]);
        if (dg.a.type === 'link') delete dg.a.auto; // put where you want it: Auto Sheets leaves it there
        changed([dg.a.page]);
      }
      return;
    }
    if (dg.kind === 'draw') {
      const d = state.draft;
      if (!d || d.clickMode) return;
      state.draft = null;
      renderDraft();
      const p = d.points[d.points.length - 1];
      finishDrag(d, p);
    }
  }

  /* ---------------- snapping (to markups and to the drawing's own lines) ---------------- */
  state.snap = store.get('pe:snap', { markup: true, drawing: true });
  state.repeatTool = store.get('pe:repeat', true);
  const SNAP_PX = 10;
  const NO_SNAP_TOOLS = new Set(['pen', 'highlight', 'eraser', 'count', 'stamp', 'text', 'select', 'selectbox', 'pan', 'image', 'punch']);
  const CELL = 16;
  const cellKey = (gx, gy) => (gx + 4096) * 8192 + (gy + 4096);
  const contentIndex = new Map(); // page -> line segments of the PDF drawing, bucketed in a grid
  let altDown = false;
  window.addEventListener('keydown', (e) => e.key === 'Alt' && (altDown = true));
  window.addEventListener('keyup', (e) => e.key === 'Alt' && (altDown = false));
  window.addEventListener('blur', () => (altDown = false));

  function toggleSnap(kind) {
    state.snap = { ...state.snap, [kind]: !state.snap[kind] };
    store.set('pe:snap', state.snap);
    updateToggleButtons();
    const name = kind === 'markup' ? 'Snap to markups' : 'Snap to drawing';
    toast(`${name} ${state.snap[kind] ? 'on' : 'off'}${state.snap[kind] ? ' — hold Alt to pause' : ''}`);
  }

  /** Read the page's vector linework (walls, grid lines, dimensions…) once, for snapping. */
  async function buildContentIndex(i) {
    const entry = { ready: false, n: 0 };
    contentIndex.set(i, entry);
    try {
      const pg = state.pages[i];
      const ops = await pg.pdfPage.getOperatorList();
      const O = pdfjsLib.OPS, U = pdfjsLib.Util;
      let m = pg.vp.transform.slice();
      const stack = [];
      const segs = [];
      const LIMIT = 4 * 500000;
      let cx = 0, cy = 0, sx = 0, sy = 0;
      const tp = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
      const seg = (a, b) => {
        if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 0.05) segs.push(a[0], a[1], b[0], b[1]);
      };
      const bez = (p0, p1, p2, p3) => {
        let prev = p0;
        for (let t = 0.25; t <= 1.0001; t += 0.25) {
          const u = 1 - t;
          const q = [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
            u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
          seg(prev, q);
          prev = q;
        }
      };
      for (let k = 0; k < ops.fnArray.length && segs.length < LIMIT; k++) {
        const fn = ops.fnArray[k], args = ops.argsArray[k];
        if (fn === O.save) stack.push(m);
        else if (fn === O.restore) m = stack.pop() || m;
        else if (fn === O.transform) m = U.transform(m, args);
        else if (fn === O.paintFormXObjectBegin) {
          stack.push(m);
          if (args && args[0]) m = U.transform(m, args[0]);
        } else if (fn === O.paintFormXObjectEnd) m = stack.pop() || m;
        else if (fn === O.constructPath) {
          const pops = args[0], c = args[1];
          let j = 0;
          for (const op of pops) {
            if (op === O.moveTo) {
              [cx, cy] = tp(c[j], c[j + 1]);
              sx = cx; sy = cy; j += 2;
            } else if (op === O.lineTo) {
              const q = tp(c[j], c[j + 1]);
              j += 2;
              seg([cx, cy], q);
              [cx, cy] = q;
            } else if (op === O.curveTo) {
              const p1 = tp(c[j], c[j + 1]), p2 = tp(c[j + 2], c[j + 3]), p3 = tp(c[j + 4], c[j + 5]);
              j += 6;
              bez([cx, cy], p1, p2, p3);
              [cx, cy] = p3;
            } else if (op === O.curveTo2) {
              const p2 = tp(c[j], c[j + 1]), p3 = tp(c[j + 2], c[j + 3]);
              j += 4;
              bez([cx, cy], [cx, cy], p2, p3);
              [cx, cy] = p3;
            } else if (op === O.curveTo3) {
              const p1 = tp(c[j], c[j + 1]), p3 = tp(c[j + 2], c[j + 3]);
              j += 4;
              bez([cx, cy], p1, p3, p3);
              [cx, cy] = p3;
            } else if (op === O.closePath) {
              seg([cx, cy], [sx, sy]);
              cx = sx; cy = sy;
            } else if (op === O.rectangle) {
              const x = c[j], y = c[j + 1], w = c[j + 2], h = c[j + 3];
              j += 4;
              const a = tp(x, y), b = tp(x + w, y), d = tp(x + w, y + h), e2 = tp(x, y + h);
              seg(a, b); seg(b, d); seg(d, e2); seg(e2, a);
              [cx, cy] = a;
              sx = a[0]; sy = a[1];
            }
          }
        }
      }
      const S = new Float32Array(segs);
      const n = S.length / 4;
      const grid = new Map();
      const add = (key, k) => {
        let a = grid.get(key);
        if (!a) grid.set(key, (a = []));
        if (a[a.length - 1] !== k) a.push(k);
      };
      for (let k = 0; k < n; k++) {
        const x1 = S[4 * k], y1 = S[4 * k + 1], x2 = S[4 * k + 2], y2 = S[4 * k + 3];
        const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (CELL / 2)));
        let last = -1;
        for (let t = 0; t <= steps; t++) {
          const key = cellKey(Math.floor((x1 + ((x2 - x1) * t) / steps) / CELL), Math.floor((y1 + ((y2 - y1) * t) / steps) / CELL));
          if (key !== last) add(key, k);
          last = key;
        }
      }
      Object.assign(entry, { ready: true, S, grid, n });
    } catch (e) {
      console.warn('Snap to drawing is not available on this page', e);
      entry.ready = true;
    }
    return entry;
  }

  /** Line segments (and points, as zero-length segments) other points can snap to on a markup. */
  function markupSnapSegs(a) {
    const P = a.points || [];
    const out = [];
    const chain = (pts, closed) => {
      for (let k = 1; k < pts.length; k++) out.push([pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]]);
      if (closed && pts.length > 2) out.push([pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]]);
    };
    const box = (p0, p1) => {
      const r = G.rectFrom(p0, p1);
      chain([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]], true);
      return r;
    };
    const pt = (q) => out.push([q[0], q[1], q[0], q[1]]);
    switch (a.type) {
      case 'pen':
      case 'highlight':
        if (P.length) { pt(P[0]); pt(P[P.length - 1]); }
        break;
      case 'count':
      case 'punch':
        P.forEach(pt);
        break;
      case 'rect': case 'cloud': case 'text': case 'stamp': case 'image': case 'attachment':
        if (P[1]) box(P[0], P[1]);
        break;
      case 'ellipse':
        if (P[1]) {
          const r = G.rectFrom(P[0], P[1]);
          [[r.x + r.w / 2, r.y], [r.x + r.w, r.y + r.h / 2], [r.x + r.w / 2, r.y + r.h], [r.x, r.y + r.h / 2], [r.x + r.w / 2, r.y + r.h / 2]].forEach(pt);
        }
        break;
      case 'callout':
        pt(P[0]);
        if (P[2]) box(P[1], P[2]);
        break;
      case 'diameter':
        if (P[1]) { chain(P.slice(0, 2)); pt([(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2]); }
        break;
      case 'polygon': case 'polycloud': case 'area': case 'volume': case 'perimeter': case 'space':
        chain(P, true);
        (a.holes || []).forEach((h) => chain(h, true));
        break;
      default:
        chain(P, false);
    }
    return out;
  }

  /** Nearest end point within reach (preferred), else nearest point on a line. */
  function findSnap(i, p, tol, excludeId) {
    let end = null, edge = null;
    const test = (x1, y1, x2, y2, src) => {
      const d1 = Math.hypot(p[0] - x1, p[1] - y1);
      if (d1 <= tol && (!end || d1 < end.d)) end = { pt: [x1, y1], d: d1, kind: 'end', src };
      const d2 = Math.hypot(p[0] - x2, p[1] - y2);
      if (d2 <= tol && (!end || d2 < end.d)) end = { pt: [x2, y2], d: d2, kind: 'end', src };
      const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
      if (L2 < 1e-6) return;
      const t = ((p[0] - x1) * dx + (p[1] - y1) * dy) / L2;
      if (t <= 0 || t >= 1) return;
      const q = [x1 + t * dx, y1 + t * dy];
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d <= tol && (!edge || d < edge.d)) edge = { pt: q, d, kind: 'edge', src };
    };
    if (state.snap.markup) {
      for (const a of state.annots) {
        if (a.page !== i || a.id === excludeId || a.type === 'viewport' || a.type === 'link' || !markupShown(a)) continue; // not to what you can't see, nor a viewport's frame or a link
        const b = geo(a).bbox;
        if (p[0] < b.x - tol || p[0] > b.x + b.w + tol || p[1] < b.y - tol || p[1] > b.y + b.h + tol) continue;
        for (const sg of markupSnapSegs(a)) test(sg[0], sg[1], sg[2], sg[3], 'markup');
      }
    }
    if (state.snap.drawing) {
      const ci = contentIndex.get(i);
      if (!ci) buildContentIndex(i);
      else if (ci.ready && ci.n) {
        const seen = new Set();
        const gx0 = Math.floor((p[0] - tol) / CELL), gx1 = Math.floor((p[0] + tol) / CELL);
        const gy0 = Math.floor((p[1] - tol) / CELL), gy1 = Math.floor((p[1] + tol) / CELL);
        for (let gx = gx0; gx <= gx1; gx++) {
          for (let gy = gy0; gy <= gy1; gy++) {
            const list = ci.grid.get(cellKey(gx, gy));
            if (!list) continue;
            for (const k of list) {
              if (seen.has(k)) continue;
              seen.add(k);
              test(ci.S[4 * k], ci.S[4 * k + 1], ci.S[4 * k + 2], ci.S[4 * k + 3], 'drawing');
            }
          }
        }
      }
    }
    return end || edge;
  }

  let snapShownOn = null;
  function renderSnap(s) {
    if (snapShownOn != null && state.pages[snapShownOn] && state.pages[snapShownOn].layers) state.pages[snapShownOn].layers.snap.innerHTML = '';
    snapShownOn = null;
    if (!s) return;
    const pg = state.pages[s.page];
    if (!pg || !pg.layers) return;
    const k = 1 / state.scale, r = 5 * k, c = s.src === 'markup' ? '#c51162' : '#00a152', [x, y] = s.pt;
    pg.layers.snap.innerHTML = s.kind === 'end'
      ? `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="none" stroke="${c}" stroke-width="${2 * k}"/>`
      : `<path d="M${x - r} ${y - r}L${x + r} ${y + r}M${x - r} ${y + r}L${x + r} ${y - r}" stroke="${c}" stroke-width="${2 * k}"/>`;
    snapShownOn = s.page;
  }

  /** Snapped point for the current tool, or null (and show/hide the snap marker). */
  function snapAt(i, p, e, excludeId) {
    const handleDrag = state.drag && state.drag.kind === 'handle';
    if (altDown || (e && e.altKey) || (NO_SNAP_TOOLS.has(state.tool) && !handleDrag) || !(state.snap.markup || state.snap.drawing)) {
      renderSnap(null);
      return null;
    }
    const s = findSnap(i, p, SNAP_PX / state.scale, excludeId);
    renderSnap(s ? { ...s, page: i } : null);
    return s ? s.pt.slice() : null;
  }

  function coalesced(e) {
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    return list && list.length ? list : [e];
  }

  /* ---------------- pen & touch ---------------- */
  // Fingers: 'auto' = draw until a pen is used, then scroll; 'scroll' = always scroll; 'draw' = always draw.
  const touches = new Map();
  const penDown = new Set();
  state.fingerMode = store.get('pe:fingers', 'auto');
  state.penSeen = store.get('pe:penSeen', false);
  const fingersScroll = () => state.fingerMode === 'scroll' || (state.fingerMode === 'auto' && state.penSeen);
  const FINGER_LABELS = {
    auto: 'Fingers: draw until a pen is used (auto)',
    scroll: 'Fingers: scroll & zoom only (pen draws)',
    draw: 'Fingers: draw like a pen',
  };
  function updateFingerMenu() {
    const b = $('[data-action=fingers]');
    if (b) b.textContent = FINGER_LABELS[state.fingerMode] + (state.fingerMode === 'auto' && state.penSeen ? ' — pen found, fingers scroll' : '');
  }
  function notePen() {
    if (state.penSeen) return;
    state.penSeen = true;
    store.set('pe:penSeen', true);
    updateFingerMenu();
    if (state.fingerMode === 'auto') toast('Pen detected — draw with the pen; use fingers to scroll and pinch to zoom', 5000);
  }

  let multiTap = null;
  /** Two-finger tap: undo; three-finger tap: redo (like other iPad drawing apps). */
  function multiFingerTap(t) {
    // the first finger may already have started something: take that back first
    state.drag = null;
    viewer.classList.remove('panning');
    while (state.undo.length > t.undoLen) {
      const u = state.undo.pop();
      if (typeof u === 'string') restore(u);
    }
    state.draft = t.draft;
    renderDraft();
    if (Math.abs(state.scale - t.scale) > 1e-6) {
      if (t.zoomMode) setZoom(t.zoomMode, null, true);
      else setZoom(t.scale, null, true);
    }
    viewer.scrollLeft = t.sl;
    viewer.scrollTop = t.st;
    if (t.n >= 3) {
      if (!state.redo.length) return toast('Nothing to redo', 1200);
      redo();
      return toast('Redo', 1000);
    }
    const d = state.draft;
    if (d && MULTI_TOOLS.has(d.type)) {
      // drawing a polyline/area: take back the last point
      const keep = d.type === 'count' ? 1 : 2;
      if (d.points.length > keep) {
        d.points.splice(d.points.length - (d.type === 'count' ? 1 : 2), 1);
        renderDraft();
      } else cancelDraft();
      return toast('Undo', 1000);
    }
    if (d) {
      cancelDraft();
      return toast('Undo', 1000);
    }
    if (!state.undo.length) return toast('Nothing to undo', 1200);
    undo();
    toast('Undo', 1000);
  }

  function startPinch() {
    const [a, b] = [...touches.values()];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    state.gesture = { d0: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s0: state.scale, anchor: pointAtClient(mid[0], mid[1]), mid0: mid, sl: viewer.scrollLeft, st: viewer.scrollTop };
  }
  let pinchRaf = 0;
  function pinchMove() {
    if (pinchRaf) return;
    pinchRaf = requestAnimationFrame(() => {
      pinchRaf = 0;
      const g = state.gesture;
      if (!g || touches.size < 2) return;
      const [a, b] = [...touches.values()];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const s = Math.max(0.05, Math.min(16, (g.s0 * d) / g.d0));
      if (state.pages.length && Math.abs(s - state.scale) > 1e-4) setZoom(s, null, true);
      const vr = viewer.getBoundingClientRect();
      if (g.anchor && state.pages[g.anchor.page]) {
        const el = state.pages[g.anchor.page].el;
        viewer.scrollLeft = el.offsetLeft + g.anchor.pt[0] * state.scale - (mid[0] - vr.left);
        viewer.scrollTop = el.offsetTop + g.anchor.pt[1] * state.scale - (mid[1] - vr.top);
      } else {
        viewer.scrollLeft = g.sl - (mid[0] - g.mid0[0]);
        viewer.scrollTop = g.st - (mid[1] - g.mid0[1]);
      }
    });
  }

  /** Abandon a touch drag (e.g. when a second finger lands to zoom). */
  function abortTouchDrag() {
    const dg = state.drag;
    if (!dg || dg.pointerType !== 'touch') return;
    if (dg.kind === 'draw') {
      state.draft = null;
      renderDraft();
    } else if ((dg.kind === 'move' || dg.kind === 'handle') && dg.undone) {
      state.undo.pop();
      dg.a.points = dg.orig;
      if (dg.pull) {
        if (dg.pull.off0) dg.a.offset = dg.pull.off0;
        else delete dg.a.offset;
        if (dg.pull.lab0 != null) dg.a.labelAt = dg.pull.lab0;
        else delete dg.a.labelAt;
      }
      if (dg.origHoles) dg.a.holes = dg.origHoles;
      renderAnnots(dg.a.page);
      renderSel();
      updateUndoButtons();
    } else if (dg.kind === 'movemany' && dg.undone) {
      state.undo.pop();
      for (const a of dg.list) {
        const o = dg.orig.get(a.id);
        a.points = o.points;
        if (o.holes) a.holes = o.holes;
      }
      renderAnnots(dg.page);
      renderSel();
      updateUndoButtons();
    } else if (dg.kind === 'erase' && dg.undone) {
      changed([dg.page]);
    }
    state.drag = null;
    viewer.classList.remove('panning');
    if (dg.kind === 'marquee') renderSel();
  }

  /** A handle of the selected markup beyond its sheet's edge (a photo hanging off it), under the pointer: its sheet. */
  function offPageHandle(e) {
    const a = selected();
    if (!a || a.locked || state.tool !== 'select' || (e.pointerType === 'mouse' && e.button !== 0)) return null;
    if (e.target && e.target.closest && e.target.closest('svg.overlay')) return null; // on a sheet: its own handler
    const pg = state.pages[a.page];
    if (!pg || !pg.el || !pg.svg) return null;
    const p = pagePoint(e, a.page);
    return handlePoints(a).some((h) => G.dist(h, p) <= reach(e, 7) / state.scale) ? a.page : null;
  }

  // Runs before the page handlers: palm rejection, finger scrolling and two-finger pinch zoom.
  viewer.addEventListener(
    'pointerdown',
    (e) => {
      if (tagCard.hit) hideTagCard();
      // the selected markup's handle beyond its sheet's edge: grabbed (a mouse, the Pencil, one finger) as on the sheet
      const off = e.pointerType === 'touch' && touches.size ? null : offPageHandle(e);
      if (off != null) {
        if (e.pointerType === 'pen') {
          penDown.add(e.pointerId);
          notePen();
        }
        if (e.pointerType === 'touch') touches.set(e.pointerId, [e.clientX, e.clientY]);
        e.stopPropagation();
        onPointerDown(e, off);
        return;
      }
      if (e.pointerType === 'pen') {
        penDown.add(e.pointerId);
        notePen();
        return;
      }
      if (e.pointerType === 'mouse' && e.button === 1 && state.pages.length) {
        // the wheel pressed drags the drawing about, on a page or beside it, whatever the tool
        e.preventDefault();
        e.stopPropagation();
        viewer.focus({ preventScroll: true });
        capture(viewer, e.pointerId);
        startPan(e);
        return;
      }
      if (e.pointerType !== 'touch') return;
      if (penDown.size) {
        // a hand resting on the screen while the pen is down
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      touches.set(e.pointerId, [e.clientX, e.clientY]);
      // a quick tap with two fingers undoes, three fingers redoes (remember how things were before it)
      const now = performance.now();
      if (touches.size === 1) {
        multiTap = { t0: now, n: 1, start: new Map([[e.pointerId, [e.clientX, e.clientY]]]), moved: 0, undoLen: state.undo.length,
          draft: state.draft ? clone(state.draft) : null, scale: state.scale, zoomMode: state.zoomMode, sl: viewer.scrollLeft, st: viewer.scrollTop };
      } else if (multiTap && now - multiTap.t0 < 300) {
        multiTap.n = Math.max(multiTap.n, touches.size);
        multiTap.start.set(e.pointerId, [e.clientX, e.clientY]);
      } else multiTap = null;
      if (touches.size >= 2) {
        e.stopPropagation();
        if (state.drag && state.drag.kind === 'pan') {
          state.drag = null;
          viewer.classList.remove('panning');
        } else abortTouchDrag();
        if (touches.size === 2) startPinch();
        return;
      }
      const onPage = e.target.closest && e.target.closest('svg.overlay');
      // with a pen around, one finger scrolls — except on the selected markup's handles or a selected photo
      if (onPage && fingersScroll() && state.pages.length && fingerOnSelection(e)) return;
      if (onPage && state.pickSchedule && state.pages.length) return; // reading a schedule: one finger draws its box
      if (!onPage || fingersScroll() || !state.pages.length) {
        e.stopPropagation();
        capture(viewer, e.pointerId);
        startPan(e);
        state.drag.pointerType = 'touch';
      }
    },
    { capture: true },
  );

  /** Is this finger on a handle of the selected markup, or on a selected photo (to move it)? */
  function fingerOnSelection(e) {
    const a = selected();
    if (!a || a.locked || (state.tool !== 'select' && !(state.tool === 'link' && a.type === 'link')) || touches.size > 1) return false;
    // its own sheet's point (not the sheet under the finger: a handle beyond the sheet's edge — a photo hanging off it — counts)
    const i = a.page;
    if (!state.pages[i] || !state.pages[i].svg) return false;
    const p = pagePoint(e, i);
    if (handlePoints(a).some((h) => G.dist(h, p) <= reach(e, 7) / state.scale)) return true;
    if (pageUnder(e) !== i) return false; // its body (moving a photo): on its sheet
    if (midpointHit(a, p, e) >= 0) return true;
    if (a.type !== 'image' && a.type !== 'attachment' && a.type !== 'link') return false;
    const g = geo(a);
    return G.hitTest(a, p, reach(e, 3) / state.scale, g.ctx, g.ops, g.bbox);
  }

  function pageUnder(e) {
    for (const i of visible) {
      const pg = state.pages[i];
      if (!pg || !pg.el) continue; // the drawing is being rebuilt (a flatten, a page edit)
      const r = pg.el.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return i;
    }
    return null;
  }

  function updateCursorStatus(p, i) {
    const v = viewportAt(i, p);
    const sc = v ? v.vp.scale : pageScale(i);
    const o = v ? G.rectFrom(v.points[0], v.points[1]) : { x: 0, y: 0 };
    const x = (p[0] - o.x) * sc.unitsPerPt, y = (p[1] - o.y) * sc.unitsPerPt;
    const sp = spacesOnPage(i).length ? spaceText(spacePathAt(i, p)) : '';
    $('#st-cursor').textContent = `${v ? v.vp.name + ' (' + (sc.name || scaleName(sc)) + ')   ' : ''}${sp ? sp + '   ' : ''}X ${G.fmtLength(x, sc)}  Y ${G.fmtLength(y, sc)}`;
  }

  async function onDblClick(e, i) {
    if (state.draft && MULTI_TOOLS.has(state.draft.type)) {
      e.preventDefault();
      finishDraft();
      return;
    }
    if (state.tool !== 'select') return;
    const hit = hitAt(i, pagePoint(e, i));
    if (hit && hit.type === 'dimension') openInlineEditor(hit, false);
    else if (hit && TEXT_TYPES.has(hit.type)) editText(hit);
    else if (hit && (hit.type === 'image' || hit.type === 'attachment' || (hit.type === 'punch' && hit.photos))) openMarkupPhotos(hit, 0);
  }

  async function editText(a) {
    if (a.locked) return lockedNote();
    if (a.type === 'text' || a.type === 'callout') return openPad({ edit: a });
    const r = await dialog({ title: `Edit ${G.TYPE_NAMES[a.type]}`, fields: [{ name: 't', label: 'Text', type: 'textarea', value: a.text || '' }] });
    if (!r) return;
    pushUndo();
    a.text = r.t;
    if (a.type !== 'stamp') fitTextBox(a);
    changed([a.page]);
  }

  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  /* The wheel and the trackpad:
   *  - a pinch on a trackpad zooms with the fingers (browsers send it as Ctrl + wheel, e^(−Δ/100) the spread; Safari
   *    as gesture events), and Ctrl + the mouse wheel zooms a step a notch — about the pointer, in either view;
   *  - in single page view the mouse wheel zooms too (like Bluebeam), while two fingers on a trackpad still scroll the
   *    page (and, past its end, turn it): Ctrl+← / → turns pages, and the wheel pressed drags the drawing about;
   *  - in continuous view the wheel scrolls. */
  const APPLE = /Mac|iPad|iPhone|iPod/.test(navigator.platform || '') || /Macintosh/.test(navigator.userAgent);
  let padUntil = 0, wheelZ = null, gest = null;
  /** The wheel's step in pixels (deltaMode read first: Firefox gives a mouse wheel in lines then). */
  function wheelSteps(e) {
    const mode = e.deltaMode, k = mode === 1 ? 100 / 3 : mode === 2 ? viewer.clientHeight || 800 : 1;
    return { mode, dx: e.deltaX * k, dy: e.deltaY * k };
  }
  /** A mouse wheel turns in notches — 120 each to the browser (wheelDelta), or lines — straight up or down; a trackpad
   *  sends a stream of small, uneven steps (on a Mac or an iPad exactly 3× its pixels), and a moment of them keeps
   *  counting as the trackpad, as its stream can hit a round number. */
  function fromMouseWheel(e, w) {
    const now = performance.now();
    if (w.mode !== 0) return true;
    const t = e.wheelDeltaY;
    const notch = typeof t === 'number' && t !== 0 && t % 120 === 0 && !w.dx && !(APPLE && Math.abs(t) === Math.round(Math.abs(3 * w.dy)));
    if (notch && now > padUntil) return true;
    padUntil = now + 400;
    return false;
  }
  /** Zoom by f about a point of the viewer — once a frame, as a pinch sends many. The spot of the drawing under it is
   *  kept for the stream (the scroll is in whole pixels: worked out again each step, it would creep). */
  let wheelAnchor = null;
  function wheelZoom(f, at) {
    if (!wheelZ) {
      wheelZ = { f: 1, at };
      requestAnimationFrame(() => {
        const z = wheelZ, now = performance.now();
        wheelZ = null;
        if (!state.pages.length || Math.abs(z.f - 1) < 1e-4) return;
        if (!z.at) return zoomBy(z.f);
        const w = wheelAnchor, vr = viewer.getBoundingClientRect();
        // the same stream: soon after, at the same spot, nothing else zoomed or scrolled since
        const keep = w && now - w.t < 300 && Math.abs(w.x - z.at.x) < 4 && Math.abs(w.y - z.at.y) < 4 && state.pages[w.a.page] && Math.abs(w.s - state.scale) < 1e-9 && Math.abs(w.sl - viewer.scrollLeft) < 1.5 && Math.abs(w.st - viewer.scrollTop) < 1.5;
        const an = keep ? w.a : pointAtClient(vr.left + z.at.x, vr.top + z.at.y);
        if (!an) return zoomBy(z.f, z.at);
        setZoom(state.scale * z.f, null, true);
        const el = state.pages[an.page].el;
        viewer.scrollLeft = el.offsetLeft + an.pt[0] * state.scale - z.at.x;
        viewer.scrollTop = el.offsetTop + an.pt[1] * state.scale - z.at.y;
        wheelAnchor = { t: now, x: z.at.x, y: z.at.y, a: an, s: state.scale, sl: viewer.scrollLeft, st: viewer.scrollTop };
      });
    }
    wheelZ.f *= f;
    wheelZ.at = at;
  }
  const viewerAt = (e) => {
    const r = viewer.getBoundingClientRect();
    return Number.isFinite(e.clientX) && Number.isFinite(e.clientY) ? { x: e.clientX - r.left, y: e.clientY - r.top } : null;
  };
  viewer.addEventListener(
    'wheel',
    (e) => {
      if (!state.pages.length) return;
      const w = wheelSteps(e);
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (gest) return; // Safari's gesture events have it
        return wheelZoom(Math.min(1.25, Math.max(0.8, Math.exp(-w.dy / 100))), viewerAt(e));
      }
      if (state.viewMode !== 'single') return; // continuous: the wheel scrolls
      if (e.shiftKey || Math.abs(w.dx) > Math.abs(w.dy) || (e.target.closest && e.target.closest('input, textarea, select'))) return;
      if (fromMouseWheel(e, w)) {
        e.preventDefault();
        return wheelZoom(Math.min(2, Math.max(0.5, Math.exp(-w.dy * 0.0022))), viewerAt(e));
      }
      if (state.pages.length > 1) wheelPage(e);
    },
    { passive: false },
  );
  // Safari: a pinch on a trackpad (a Mac's, or an iPad's keyboard case) comes as gesture events; fingers on the screen
  // are the pointers above
  viewer.addEventListener('gesturestart', (e) => {
    e.preventDefault();
    gest = touches.size || !state.pages.length ? null : { s: 1 };
  });
  viewer.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    if (!gest || touches.size || !(e.scale > 0)) return;
    const f = e.scale / gest.s;
    gest.s = e.scale;
    wheelZoom(f, viewerAt(e));
  });
  viewer.addEventListener('gestureend', (e) => {
    e.preventDefault();
    gest = null;
  });
  // the wheel pressed: no autoscroll (the drag pans)
  viewer.addEventListener('mousedown', (e) => {
    if (e.button === 1) e.preventDefault();
  });

  /* ---------------- selection & editing ---------------- */
  function select(id) {
    if (id) showProperties();
    const prevMulti = state.multi;
    state.multi = null;
    if (state.sel === id && !prevMulti) return;
    const prevSel = state.sel;
    state.sel = id;
    revealOnSelect(prevSel, id);
    if (prevMulti) revealChanged(prevMulti);
    state.activeVertex = null;
    const sa = selected();
    setHint(sa && sa.type === 'image' ? 'Photo: drag a corner to resize (Shift stretches it), drag it to move, tap it again to view it full size'
      : sa && VERTEX_TYPES.has(sa.type) ? 'Reshape: drag a corner to move it · tap or drag a + on an edge to add a corner · double-tap a corner to remove it'
        : sa && PULL_TYPES.has(sa.type) ? 'Drag it to pull the dimension line out — its ends stay pinned to what you measured · drag its text along the line · drag an end to measure again'
          : toolHint(state.tool));
    renderSel();
    refreshProps();
    refreshScaleUI(); // a viewport (or a markup in one) selected: the scale box is its scale
    refreshList();
    const a = selected();
    if (a) {
      const row = $(`#markup-table tr[data-id="${a.id}"]`);
      if (row) row.scrollIntoView({ block: 'nearest' });
    }
  }

  function deleteSelected() {
    const many = multiSel();
    if (many.length) {
      const del = many.filter((x) => !x.locked), held = many.length - del.length;
      if (!del.length) return lockedNote(held);
      pushUndo();
      const gone = new Set(del.map((x) => x.id));
      state.annots = state.annots.filter((x) => !gone.has(x.id));
      state.multi = held > 1 ? many.filter((x) => x.locked).map((x) => x.id) : null;
      if (held === 1) state.sel = many.find((x) => x.locked).id;
      setHint(toolHint(state.tool));
      changed([...new Set(many.map((x) => x.page))]);
      return toastAction(`Deleted ${del.length} markup${del.length > 1 ? 's' : ''}${held ? ` — ${held} locked one${held > 1 ? 's' : ''} stayed` : ''}`, 'Undo', undo, 5000);
    }
    const a = selected();
    if (!a) return;
    if (a.locked) return lockedNote();
    pushUndo();
    state.annots = state.annots.filter((x) => x !== a);
    state.sel = null;
    changed([a.page]);
  }

  /** A copy of a markup, off by `off` (on `page` if given): a new markup, the current author's unless keepAuthor. */
  function copyOf(a, off, page, keepAuthor) {
    const b = clone(a);
    b.id = uid();
    if (page != null) b.page = page;
    mapGeom(b, (p) => [p[0] + off, p[1] + off]);
    b.created = new Date().toISOString();
    delete b.origin;
    delete b.locked; // a copy is free to move
    if (b.seq && isFinite(b.seq.n)) {
      const n = nextSeq(b.seq.fmt, 1);
      b.seq = { ...b.seq, n, text: fmtSeq(b.seq.fmt, n) };
    }
    if (!keepAuthor) b.author = state.author;
    renumberPunch(b);
    return b;
  }
  function duplicateSelected(offset) {
    const off = offset == null ? 12 : offset;
    const many = multiSel();
    if (many.length) {
      pushUndo();
      const copies = [];
      for (const a of many) {
        const b = copyOf(a, off);
        state.annots.push(b); // one at a time: each punch item gets its own number
        copies.push(b);
      }
      changed([...new Set(copies.map((b) => b.page))]);
      return selectMany(copies.map((b) => b.id));
    }
    const a = selected();
    if (!a) return;
    const b = copyOf(a, off);
    commit(b);
    select(b.id);
  }
  /** Paste copied markups on the page you're on (a little off, when they're from this page). */
  function pasteMarkups(items) {
    if (!items.length || !state.pages.length) return;
    const off = items.every((b) => b.page === state.current) ? 16 : 0;
    if (state.tool !== 'select' && state.tool !== 'selectbox') setTool('select');
    if (items.length === 1) {
      const b = copyOf(items[0], off, state.current, true);
      commit(b);
      return select(b.id);
    }
    pushUndo();
    const copies = [];
    for (const src of items) {
      const b = copyOf(src, off, state.current, true);
      state.annots.push(b);
      copies.push(b);
    }
    changed([state.current]);
    selectMany(copies.map((b) => b.id));
  }

  function mapGeom(a, fn) {
    const f = (p) => {
      const q = fn(p);
      return p.length > 2 ? [q[0], q[1], ...p.slice(2)] : q;
    };
    a.points = a.points.map(f);
    if (a.holes) a.holes = a.holes.map((h) => h.map(f));
  }

  function startCutout() {
    const a = selected();
    if (!a || (a.type !== 'area' && a.type !== 'volume')) return toast('Select an area or volume first');
    state.cutoutTarget = a.id;
    setTool('cutout');
    state.sel = a.id;
    renderSel();
    setHint('Click the corners of the cutout inside the area · double-click or Enter to finish');
  }

  function addCutout(d) {
    const a = state.annots.find((x) => x.id === state.cutoutTarget);
    if (!a || a.page !== d.page) return;
    pushUndo();
    a.holes = [...(a.holes || []), d.points.map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100])];
    state.cutoutTarget = null;
    setTool('select');
    state.sel = a.id;
    changed([a.page]);
    toast(`Cutout added — net ${G.measure(a, scaleFor(a.page, a)).text}`);
  }

  function nudge(dx, dy) {
    const all = selection(), list = all.filter((a) => !a.locked);
    if (!list.length) return all.length && lockedNote(all.length);
    pushUndo();
    for (const a of list) mapGeom(a, (p) => [p[0] + dx, p[1] + dy]);
    changed([...new Set(list.map((a) => a.page))]);
  }

  function zoomToMarkup(a) {
    const pg = state.pages[a.page];
    if (!pg) return;
    if (state.viewMode === 'single' && a.page !== state.current) goToPage(a.page, true);
    const b = geo(a).bbox;
    const cx = pg.el.offsetLeft + (b.x + b.w / 2) * state.scale;
    const cy = pg.el.offsetTop + (b.y + b.h / 2) * state.scale;
    viewer.scrollTo({ left: cx - viewer.clientWidth / 2, top: cy - viewer.clientHeight / 2, behavior: 'smooth' });
  }

  /* ---------------- properties panel ---------------- */
  const P = {
    stroke: $('#p-stroke'), fillOn: $('#p-fill-on'), fill: $('#p-fill'), width: $('#p-width'), opacity: $('#p-opacity'),
    fillOpacity: $('#p-fill-opacity'), font: $('#p-font'), dash: $('#p-dash'),
    subject: $('#p-subject'), text: $('#p-text'), comment: $('#p-comment'), status: $('#p-status'),
    label: $('#p-label'), depth: $('#p-depth'), pressure: $('#p-pressure'),
  };

  // which markups each style setting is for (with several selected, it changes the ones it's for)
  const STYLE_FOR = {
    stroke: (t) => t !== 'punch', // a pin's colour is its status
    fill: (t) => FILL_TYPES.has(t),
    width: (t) => t !== 'calibrate' && t !== 'punch',
    font: (t) => FONT_TYPES.has(t),
    face: (t) => t === 'text' || t === 'callout',
    align: (t) => t === 'text' || t === 'callout',
    ends: (t) => G.END_TYPES.has(t),
    dash: (t) => !['text', 'stamp', 'count', 'highlight', 'punch'].includes(t),
    pressure: (t) => t === 'pen',
    depth: (t) => t === 'volume',
  };
  const SETTING_KEYS = { stroke: ['stroke'], fill: ['fill', 'fillOpacity'], width: ['width'], font: ['fontSize'], face: ['font', 'bold', 'italic'], align: ['align'], ends: ['head0', 'head1'], dash: ['dash'], pressure: ['pressure'], depth: ['depth'] };
  /** What the style controls show with several selected: each setting from the first markup it's for. */
  function groupStyle(many) {
    const s = { ...many[0].style };
    for (const [k, keys] of Object.entries(SETTING_KEYS)) {
      const src = (many.find((a) => STYLE_FOR[k](a.type)) || many[0]).style;
      for (const key of keys) {
        if (key in src) s[key] = src[key];
        else delete s[key];
      }
    }
    return s;
  }
  /** The scale a volume's depth is typed in: the selected one's (with several, the first volume's), else the page's. */
  function depthScale(tgt) {
    const v = tgt && (tgt.a || (tgt.many && tgt.many.find((x) => x.type === 'volume')));
    return v ? scaleFor(v.page, v) : scaleFor(state.current);
  }

  function propTarget() {
    const many = multiSel();
    if (many.length) return { type: many[0].type, style: groupStyle(many), a: null, many };
    const a = selected();
    if (a) return { type: a.type, style: a.style, a };
    const t = state.tool;
    // marking up an item from the matrix: its own style (what the next markup will look like)
    const pr = state.preset;
    if (pr && pr.item && pr.tool === t && pr.style) return { type: t, style: pr.style, a: null, item: pr };
    if (t === 'region') return null; // the box read on every page: nothing to style
    if (state.toolStyles[t]) return { type: t, style: state.toolStyles[t], a: null };
    return null;
  }

  function showField(input, on) {
    input.closest('label').hidden = !on;
  }

  function refreshProps() {
    const tgt = propTarget();
    const grid = $('#props');
    grid.hidden = !tgt || tgt.type === 'link'; // a link has nothing to style
    const a = tgt && tgt.a;
    const many = (tgt && tgt.many) || null;
    $('#props-title').textContent = many ? `${many.length} markups selected` : a && a.type === 'viewport' ? `${(a.vp && a.vp.name) || 'Viewport'} — viewport` : a && a.type === 'link' ? `Link to ${a.link && state.pages[a.link.page] ? pageLabel(a.link.page) : '?'}` : a ? `${a.subject || G.TYPE_NAMES[a.type]} — selected` : tgt && tgt.item ? `${tgt.item.subject} — ${TOOL_LABELS[tgt.type]}` : tgt && state.preset && state.preset.sched && state.preset.tool === tgt.type ? `${state.preset.name} — ${TOOL_LABELS[tgt.type]} tool` : tgt ? `${TOOL_LABELS[tgt.type]} tool` : state.tool === 'select' ? 'Nothing selected' : TOOL_LABELS[state.tool];
    renderMultiProps(many);
    if (tgt) {
      const s = tgt.style;
      // the settings these markups have (with several selected: any of them)
      const types = many ? [...new Set(many.map((x) => x.type))] : [tgt.type];
      const any = (k) => types.some(STYLE_FOR[k]);
      P.stroke.value = s.stroke || '#000000';
      P.fillOn.checked = !!s.fill;
      P.fill.value = s.fill || '#ffffff';
      P.fill.disabled = !s.fill;
      P.width.value = s.width == null ? 2 : s.width;
      $('#p-width-out').textContent = (+P.width.value).toFixed(1);
      P.opacity.value = s.opacity == null ? 1 : s.opacity;
      $('#p-opacity-out').textContent = Math.round(P.opacity.value * 100) + '%';
      P.fillOpacity.value = s.fillOpacity == null ? 1 : s.fillOpacity;
      $('#p-fill-opacity-out').textContent = Math.round(P.fillOpacity.value * 100) + '%';
      P.font.value = s.fontSize || 12;
      P.dash.checked = !!s.dash;
      const faceOn = any('face');
      $('#p-face-wrap').hidden = !faceOn;
      if (faceOn) {
        $('#p-face').value = s.font === 'times' || s.font === 'cour' ? s.font : 'helv';
        setPressed($('#p-bold'), !!s.bold);
        setPressed($('#p-italic'), !!s.italic);
      }
      // a text box's alignment; a line's ends
      const alOn = any('align');
      $('#p-align-wrap').hidden = !alOn;
      if (alOn) $$('#p-align-wrap [data-p-align]').forEach((b) => setPressed(b, (s.align === 'center' || s.align === 'right' ? s.align : 'left') === b.dataset.pAlign));
      const endsOn = any('ends');
      $('#p-ends-wrap').hidden = !endsOn;
      if (endsOn) {
        const hs = G.headsOf({ type: many ? (many.find((x) => G.END_TYPES.has(x.type)) || {}).type : tgt.type, style: s });
        $('#p-head0').value = hs[0];
        $('#p-head1').value = hs[1];
      }
      const hasFill = any('fill');
      showField(P.fill, hasFill);
      showField(P.fillOpacity, hasFill && !!s.fill);
      showField(P.font, any('font'));
      showField(P.dash, any('dash'));
      showField(P.width, any('width'));
      showField(P.stroke, any('stroke'));
      $('#p-pressure-wrap').hidden = !any('pressure');
      P.pressure.checked = s.pressure !== false;
      const isVol = any('depth');
      $('#p-depth-wrap').hidden = !isVol;
      if (isVol && document.activeElement !== P.depth) P.depth.value = G.fmtLength(+s.depth || 0, depthScale(tgt));
    }
    // locked: the look and the shape can't change (the controls show it)
    const lockedAll = !!(a && a.locked) || !!(many && many.every((x) => x.locked));
    $$('#props input, #props select, #props button').forEach((el) => {
      if (lockedAll) el.disabled = true;
      else if (el !== P.fill) el.disabled = false;
    });
    if (tgt && !lockedAll) P.fill.disabled = !tgt.style.fill;
    $('#props').classList.toggle('is-locked', lockedAll);
    $('#sel-props').hidden = !a;
    if (a) {
      $('#p-locked').hidden = !a.locked;
      const lgOn = a.type === 'legend';
      $('#p-legend').hidden = !lgOn;
      if (lgOn) {
        const lg = a.legend || {};
        if (document.activeElement !== $('#p-lg-title')) $('#p-lg-title').value = lg.title == null ? 'Legend' : lg.title;
        $('#p-lg-scope').value = lg.scope === 'all' ? 'all' : 'page';
        $('#p-lg-count').checked = lg.count !== false;
        $('#p-lg-qty').checked = lg.qty !== false;
        ['#p-lg-title', '#p-lg-scope', '#p-lg-count', '#p-lg-qty'].forEach((q) => ($(q).disabled = !!a.locked));
      }
      layerOptions($('#p-layer'), a.layer || '');
      $('#p-layer').disabled = !!a.locked;
      $('#p-lock').textContent = a.locked ? '🔓 Unlock' : '🔒 Lock';
      $('#p-lock').setAttribute('aria-pressed', a.locked ? 'true' : 'false');
      P.subject.disabled = P.label.disabled = P.text.disabled = !!a.locked;
      if (document.activeElement !== P.subject) P.subject.value = a.subject || '';
      if (document.activeElement !== P.label) P.label.value = a.label || '';
      $('#cutout-row').hidden = !(a.type === 'area' || a.type === 'volume');
      $('[data-action=clear-cutouts]').hidden = !(a.holes && a.holes.length);
      if (document.activeElement !== P.comment) P.comment.value = a.comment || '';
      const described = a.type === 'image' || a.type === 'attachment' || !!a.punch;
      $('#p-comment-label').textContent = described ? 'Description' : 'Comment';
      P.comment.placeholder = a.punch ? 'What needs to be fixed?' : described ? 'Describe this photo…' : 'Add a note…';
      if (document.activeElement !== P.text) P.text.value = a.text || '';
      P.status.value = a.status || '';
      $('#p-text-wrap').hidden = !(TEXT_TYPES.has(a.type) || a.type === 'dimension');
      $('#to-dimension-row').hidden = a.type !== 'length';
      const m = G.measure(a, scaleFor(a.page, a));
      const mb = $('#p-measure');
      mb.hidden = !m;
      if (m) {
        const holes = a.holes && a.holes.length ? ` · ${a.holes.length} cutout${a.holes.length > 1 ? 's' : ''}` : '';
        mb.innerHTML = a.type === 'area'
          ? `Area: ${esc(m.text)}<br><span class="small">Perimeter: ${esc(m.perimeter)}${holes}</span>`
          : a.type === 'volume'
            ? `Volume: ${esc(m.text)}<br><span class="small">Area ${esc(m.areaText)} × depth ${esc(m.depthText)}${holes}<br>Perimeter: ${esc(m.perimeter)}</span>`
            : a.type === 'diameter'
              ? `Diameter: ${esc(m.text)}<br><span class="small">Area: ${esc(m.areaText)}</span>`
              : a.type === 'count' ? `Count: ${m.text}` : `${G.TYPE_NAMES[a.type]}: ${esc(m.text)}`;
      }
      const pr = $('#p-pull');
      pr.hidden = !PULL_TYPES.has(a.type);
      if (!pr.hidden) {
        $('#p-pull-note').textContent = (a.offset ? 'Pulled out — its ends stay where you measured. Drag it to move the line; drag an end to measure again.' : 'Drag it to pull the dimension line out; its ends stay pinned to what you measured.') + ' Drag its text along the line to move the text.';
        $('#p-pull-reset').hidden = !a.offset;
        $('#p-label-reset').hidden = a.labelAt == null;
      }
    }
    const isSpace = !!(a && a.type === 'space');
    $('#sel-props').classList.toggle('is-space', isSpace);
    $('#sel-props').classList.toggle('is-viewport', !!(a && a.type === 'viewport'));
    $('#sel-props').classList.toggle('is-link', !!(a && a.type === 'link'));
    renderVpProps(a);
    renderLinkProps(a);
    renderPhotoStrip(isSpace ? null : a);
    $('#photo-size-row').hidden = !(a && a.type === 'image');
    renderPunchProps(isSpace ? null : a);
    renderDoneProps(isSpace ? null : a);
    renderItemProps(isSpace ? null : a);
    renderSpaceProps(a);
    const av = a && state.activeVertex && state.activeVertex.id === a.id && VERTEX_TYPES.has(a.type) && a.points[state.activeVertex.k] ? state.activeVertex.k : -1;
    $('#p-vertex-row').hidden = av < 0;
    if (av >= 0) $('#p-vertex-info').textContent = `Corner ${av + 1} of ${a.points.length}`;
    $('#p-reshape').hidden = !(a && VERTEX_TYPES.has(a.type) && !a.locked);
    renderSeqProps();
    renderSchedProps(many ? null : a || (state.preset && state.preset.sched && state.tool === state.preset.tool ? { fromSched: state.preset.sched } : null));
    const stampOn = state.tool === 'stamp' || (a && a.type === 'stamp');
    $('#stamp-box').hidden = !stampOn;
    if (stampOn) renderStampProps(a && a.type === 'stamp' ? a : null);
  }

  /** Properties: the sheet a link goes to. */
  function renderLinkProps(a) {
    const box = $('#p-link');
    box.hidden = !(a && a.type === 'link');
    if (box.hidden) return;
    const sel = $('#p-link-to'), t = a.link ? a.link.page : null;
    const opts = state.pages.map((_, i) => `<option value="${i}">${esc(sheetName(i))}${pageLabel(i) !== String(i + 1) ? ` (page ${i + 1})` : ''}</option>`).join('');
    if (sel.dataset.opts !== opts) {
      sel.innerHTML = opts;
      sel.dataset.opts = opts;
    }
    sel.value = t != null && state.pages[t] ? String(t) : '';
    sel.disabled = !!a.locked;
    $('#p-link-info').textContent = (a.auto ? `Made by Auto Sheets${a.from ? ` from "${a.from}"` : ''}. ` : '') +
      'With Select or Pan, a tap on it goes to that sheet (← Back comes back). Drag it to move it, a corner to resize it.';
  }
  $('#p-link-to').addEventListener('change', (e) => applyProp((s, a) => {
    if (!a || a.type !== 'link') return;
    a.link = { ...a.link, page: +e.target.value };
    delete a.auto; // aimed by you: Auto Sheets leaves it as it is
  }));

  /** Properties: a viewport's name, and what measures in its scale. */
  function renderVpProps(a) {
    const box = $('#p-viewport');
    box.hidden = !(a && a.type === 'viewport' && a.vp);
    if (box.hidden) return;
    if (document.activeElement !== $('#p-vp-name')) $('#p-vp-name').value = a.vp.name || '';
    const n = state.annots.filter((x) => x.page === a.page && x !== a && G.MEASURE_TYPES.has(x.type) && x.type !== 'count' && x.type !== 'angle' && x.points && x.points[0] && viewportAt(x.page, x.points[0]) === a).length;
    $('#p-vp-info').textContent = `Scale ${a.vp.scale.name || scaleName(a.vp.scale)} — set it below. ${n ? `${n} measurement${n > 1 ? 's' : ''} inside use${n > 1 ? '' : 's'} it` : 'Measurements you start inside it use it'}; everything else on the sheet uses the sheet's scale.`;
  }
  $('#p-vp-name').addEventListener('input', (e) => applyProp((s, a) => a && a.type === 'viewport' && (a.vp = { ...a.vp, name: e.target.value })));
  $('#p-vp-name').addEventListener('change', (e) => {
    const a = selected();
    if (a && a.type === 'viewport' && !e.target.value.trim()) applyProp((s, x) => x && x.type === 'viewport' && (x.vp = { ...x.vp, name: 'Viewport' }));
  });

  /** Properties: a space's name and level; for other markups, the spaces they're in. */
  function renderSpaceProps(a) {
    const box = $('#p-space'), of = $('#p-spaceof');
    box.hidden = !(a && a.type === 'space');
    const path = a ? spacePath(a) : [];
    of.hidden = !a || a.type === 'space' || !path.length;
    if (a && a.type !== 'space' && path.length) of.innerHTML = `<span class="muted small">Space</span> ${path.map((x) => `<b>${esc(x.name)}</b>`).join(' › ')}`;
    if (!a || a.type !== 'space') return;
    if (document.activeElement !== $('#p-space-name')) $('#p-space-name').value = a.space.name || '';
    const sel = $('#p-space-tier');
    const tiers = spaceTiers();
    sel.innerHTML = [...tiers.map((n, i) => `<option value="${i}">${i + 1}. ${esc(n)}</option>`), ...(a.space.tier >= tiers.length ? [`<option value="${a.space.tier}">${a.space.tier + 1}. Level ${a.space.tier + 1}</option>`] : [])].join('');
    sel.value = String(a.space.tier);
    const inside = state.annots.filter((x) => listed(x) && spacePath(x).some((y) => y.id === a.id));
    const m = G.measure({ type: 'area', points: a.points }, scaleFor(a.page, a));
    const on = !!(state.showIn && state.showIn[spaceKeyOf(a)]), sb = $('#p-space-showin');
    sb.classList.toggle('on', on);
    sb.setAttribute('aria-pressed', on ? 'true' : 'false');
    sb.textContent = on ? "👁 Showing what's marked up here" : "👁 Show what's marked up here";
    $('#p-space-info').innerHTML = `${path.length > 1 ? `In <b>${esc(spaceText(path.slice(0, -1)))}</b><br>` : ''}Location <b>${esc(spaceLocation(path))}</b><br>${inside.length} markup${inside.length === 1 ? '' : 's'} inside${inside.some((x) => x.punch) ? ` · ${inside.filter((x) => x.punch).length} punch` : ''}${m ? ` · ${esc(m.text)}` : ''}`;
    renderSpaceFin(a);
  }
  /** A space's floor, wall, base and ceiling: typed here (rooms inside an apartment use the apartment's unless they have their own). */
  function renderSpaceFin(a) {
    const row = spaceRowOf(a);
    $('#p-fin-note').textContent = row.leaf ? 'check each one off when it\'s done' : 'the rooms inside use these unless they have their own';
    for (const [fin] of FINISHES) {
      const own = finOwn(row.spaces, fin), inh = finValue(row.sg, row.path, fin), d = finDone(row.spaces, fin);
      const inp = $(`#p-space-fin [data-fin-in="${fin}"]`);
      if (document.activeElement !== inp) inp.value = own;
      inp.placeholder = !own && inh.v ? `${inh.v}${inh.from ? ` (from ${inh.from})` : ''}` : `e.g. ${FIN_EXAMPLE[fin]}, or N/A`;
      const b = $(`#p-space-fin [data-fin-chk="${fin}"]`);
      b.hidden = !row.leaf || isNA(own || inh.v);
      b.setAttribute('aria-pressed', d ? 'true' : 'false');
      b.title = d ? `Done ${cmDay(d.at)}${d.by ? ' · ' + d.by : ''} — tap to undo` : 'Tap when it\'s done';
    }
  }
  $('#p-space-fin').addEventListener('change', (e) => {
    const inp = e.target.closest('[data-fin-in]');
    const a = selected();
    if (!inp || !a || a.type !== 'space') return;
    const spaces = spaceRowOf(a).spaces, key = inp.dataset.finIn, v = inp.value;
    setTimeout(() => setFinishValue(spaces, key, v), 0);
  });
  $('#p-space-fin').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('[data-fin-in]')) {
      e.preventDefault();
      e.target.blur();
    }
  });
  $('#p-space-fin').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fin-chk]');
    const a = selected();
    if (!b || !a || a.type !== 'space') return;
    const row = spaceRowOf(a), fin = b.dataset.finChk, d = finDone(row.spaces, fin);
    setDone([{ fin, spaces: row.spaces, a, k: -1, done: !!d }], !d);
  });
  $('#p-space-name').addEventListener('input', (e) => applyProp((s2, a) => a && a.space && (a.space.name = e.target.value)));
  $('#p-space-tier').addEventListener('change', (e) => applyProp((s2, a) => {
    if (!a || !a.space) return;
    const old = TIER_COLORS[a.space.tier % TIER_COLORS.length];
    a.space.tier = +e.target.value;
    if (a.style.stroke === old) a.style.stroke = a.style.fill = TIER_COLORS[a.space.tier % TIER_COLORS.length]; // keep tier colours unless changed by hand
  }));

  /** Punch section of Properties. */
  function renderPunchProps(a) {
    const box = $('#p-punch');
    $('#p-punch-add-row').hidden = !a || !!a.punch;
    $('#p-space-from').hidden = !a || !['rect', 'cloud', 'ellipse', 'polygon', 'area', 'volume', 'polycloud', 'perimeter', 'polyline', 'polylength', 'pen'].includes(a.type) || !!a.breaks;
    $('#p-ink-text').hidden = !a || a.type !== 'pen';
    box.hidden = !(a && a.punch);
    if (!a || !a.punch) return;
    const p = a.punch;
    $('#p-punch-no').textContent = '#' + p.no;
    $('#p-punch-no').style.background = G.PUNCH_COLORS[p.status || 'Open'] || '#777';
    if (document.activeElement !== $('#p-punch-status')) $('#p-punch-status').value = p.status || 'Open';
    if (document.activeElement !== $('#p-punch-trade')) $('#p-punch-trade').value = p.trade || '';
    if (document.activeElement !== $('#p-punch-loc')) $('#p-punch-loc').value = punchLoc(a);
    $('#p-punch-loc-src').hidden = !!p.loc || !spaceLocation(spacePath(a));
    $('#p-punch-closed').textContent = p.closed ? `Closed ${new Date(p.closed).toLocaleDateString()}` : '';
    $('[data-action="punch-remove"]').hidden = a.type === 'punch';
  }
  $('#p-punch-status').addEventListener('change', (e) => applyProp((s2, a) => a && a.punch && setPunchStatus(a.punch, e.target.value)));
  $('#p-punch-trade').addEventListener('focus', refreshTradeList);
  $('#p-punch-trade').addEventListener('input', (e) => applyProp((s2, a) => a && a.punch && (a.punch.trade = e.target.value)));
  $('#p-punch-trade').addEventListener('change', (e) => rememberTrade(e.target.value.trim()));
  $('#p-punch-loc').addEventListener('input', (e) => applyProp((s2, a) => a && a.punch && (a.punch.loc = typedLoc(a, e.target.value))));

  /** Photos section of Properties: thumbnails (tap to view) and Add photo. */
  function renderPhotoStrip(a) {
    const box = $('#p-photos');
    if (!a) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const items = photoList(a);
    const n = (a.photos || []).length;
    $('#p-photo-count').textContent = n ? String(n) : '';
    $('#p-photo-count').hidden = !n;
    const strip = $('#p-photo-strip');
    const key = a.id + '|' + items.map((x) => x.media + ':' + (x.desc || '')).join('|');
    if (strip.dataset.key === key) return;
    strip.dataset.key = key;
    strip.hidden = !items.length;
    strip.innerHTML = items.map((it, k) => `<div class="ph-row"><button type="button" class="ph-thumb" data-pv="${k}" title="View ${esc(it.name)}"><span class="ph-wait">${esc(fileExt(it.name))}</span></button>` +
      `<button type="button" class="ph-desc" data-pdesc="${k}" title="Edit the description">${it.desc ? `<span class="ph-d">${esc(it.desc)}</span>` : '<span class="ph-d ph-none">Add a description…</span>'}` +
      `<span class="ph-n">${esc(it.name)}</span></button></div>`).join('');
    items.forEach(async (it, k) => {
      const url = await mediaStore.thumbUrl(it.media);
      const b = strip.querySelector(`[data-pv="${k}"]`);
      if (!b || strip.dataset.key !== key) return;
      if (url) b.innerHTML = `<img src="${url}" alt="">`;
      else if (!mediaStore.rec(it.media)) b.classList.add('missing');
    });
  }
  const fileExt = (name) => ((/\.([a-z0-9]{1,5})$/i.exec(name || '') || [])[1] || 'file').toUpperCase();
  $('#p-photo-strip').addEventListener('click', (e) => {
    const a = selected();
    if (!a) return;
    const b = e.target.closest('[data-pv]');
    if (b) return openMarkupPhotos(a, +b.dataset.pv);
    const d = e.target.closest('[data-pdesc]');
    if (d) editDescription(photoList(a)[+d.dataset.pdesc]);
  });

  let propUndoArmed = true;
  /** Change a style setting (kind: which markups it's for, with several selected). */
  function applyProp(fn, kind) {
    const tgt = propTarget();
    if (!tgt) return;
    if (tgt.many) {
      const free = tgt.many.filter((x) => !x.locked);
      if (!free.length) {
        refreshProps();
        return lockedNote(tgt.many.length);
      }
      if (propUndoArmed) {
        pushUndo();
        propUndoArmed = false;
      }
      for (const x of free) if (!kind || STYLE_FOR[kind](x.type)) fn(x.style, x);
      changed([...new Set(tgt.many.map((x) => x.page))]);
      return;
    }
    if (tgt.a) {
      if (tgt.a.locked) {
        refreshProps();
        return lockedNote();
      }
      if (propUndoArmed) {
        pushUndo();
        propUndoArmed = false;
      }
      fn(tgt.style, tgt.a);
      changed([tgt.a.page]);
    } else {
      if (tgt.item) {
        // marking up an item: its style, on every one of it (one undo step per change)
        if (propUndoArmed) {
          pushUndo();
          propUndoArmed = false;
        }
        fn(tgt.style, null);
        setItemStyle(tgt.item.item, tgt.style, false, tgt.item.subject);
        updateItemBar();
      } else {
        fn(tgt.style, null);
        store.set('pe:toolStyles', state.toolStyles);
      }
      refreshProps();
    }
  }
  // re-arm undo grouping whenever the user starts a new interaction with a control
  $('#right-panel').addEventListener('pointerdown', () => (propUndoArmed = true));
  $('#right-panel').addEventListener('focusin', () => (propUndoArmed = true));

  P.stroke.addEventListener('input', () => applyProp((s) => (s.stroke = P.stroke.value), 'stroke'));
  P.fillOn.addEventListener('change', () => applyProp((s) => (s.fill = P.fillOn.checked ? P.fill.value : null), 'fill'));
  P.fill.addEventListener('input', () => applyProp((s) => (s.fill = P.fill.value), 'fill'));
  P.width.addEventListener('input', () => applyProp((s) => (s.width = +P.width.value), 'width'));
  P.opacity.addEventListener('input', () => applyProp((s) => (s.opacity = +P.opacity.value)));
  P.fillOpacity.addEventListener('input', () => applyProp((s) => (s.fillOpacity = +P.fillOpacity.value), 'fill'));
  P.font.addEventListener('input', () => applyProp((s, a) => {
    const k = a && a.type === 'stamp' && a.stamp ? stampScale(a) : 0;
    s.fontSize = Math.max(4, +P.font.value || 12);
    if (k) fitStampBox(a, k);
    if (a && (a.type === 'text' || a.type === 'callout')) fitTextBox(a);
  }, 'font'));
  P.dash.addEventListener('change', () => applyProp((s) => (s.dash = P.dash.checked), 'dash'));
  /** A toggle button's look (B, I). */
  function setPressed(b, on) {
    b.classList.toggle('active', !!on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  // the font, bold and italic of a text box or callout (or of the next ones)
  const refit = (a) => a && (a.type === 'text' || a.type === 'callout') && fitTextBox(a);
  $('#p-face').addEventListener('change', () => applyProp((s, a) => {
    const v = $('#p-face').value;
    if (v === 'times' || v === 'cour') s.font = v;
    else delete s.font;
    refit(a);
  }, 'face'));
  for (const [id, key] of [['#p-bold', 'bold'], ['#p-italic', 'italic']]) {
    $(id).addEventListener('click', () => {
      const on = !$(id).classList.contains('active'); // with several selected: the same for all of them
      applyProp((s, a) => {
        if (on) s[key] = true;
        else delete s[key];
        refit(a);
      }, 'face');
    });
  }
  P.pressure.addEventListener('change', () => applyProp((s) => (s.pressure = P.pressure.checked), 'pressure'));
  // a text box's alignment: left, center, right
  $('#p-align-wrap').addEventListener('click', (e) => {
    const b = e.target.closest('[data-p-align]');
    if (!b || b.disabled) return;
    const v = b.dataset.pAlign;
    applyProp((s) => {
      if (v === 'left') delete s.align;
      else s.align = v;
    }, 'align');
  });
  // a line's start and end (an arrowhead, a dot, a tick…), and swap them
  const setEnds = (fn) => applyProp((s, a) => {
    const hs = G.headsOf({ type: a ? a.type : (propTarget() || {}).type, style: s });
    [s.head0, s.head1] = fn(hs);
  }, 'ends');
  $('#p-head0').addEventListener('change', (e) => setEnds((hs) => [e.target.value, hs[1]]));
  $('#p-head1').addEventListener('change', (e) => setEnds((hs) => [hs[0], e.target.value]));
  $('#p-ends-swap').addEventListener('click', () => setEnds((hs) => [hs[1], hs[0]]));
  P.subject.addEventListener('input', () => applyProp((s, a) => a && (a.subject = P.subject.value)));
  P.label.addEventListener('input', () => applyProp((s, a) => a && (a.label = P.label.value)));
  /** Comment and status: they change on a locked markup too (the review goes on). */
  function applyReview(fn) {
    const a = selected();
    if (!a) return;
    if (propUndoArmed) {
      pushUndo();
      propUndoArmed = false;
    }
    fn(a);
    changed([a.page]);
  }
  P.depth.addEventListener('change', () => {
    const sc = depthScale(propTarget());
    const v = G.parseLength(P.depth.value, sc.unit);
    if (!(v >= 0)) return toast(`Enter a depth such as 0'-4" or 0.33 (${sc.unit})`);
    applyProp((st) => (st.depth = v), 'depth');
  });
  P.comment.addEventListener('input', () => applyReview((a) => (a.comment = P.comment.value)));
  /** A markup's status. "Completed" is the completion list's check: it keeps its date (and a count's points with it). */
  function setStatus(a, v) {
    const was = a.status;
    a.status = v;
    if (a.status === 'Completed' && was !== 'Completed') {
      a.doneAt = new Date().toISOString();
      a.doneBy = state.author || '';
    }
    if (a.status !== 'Completed') {
      delete a.doneAt;
      delete a.doneBy;
      if (was === 'Completed') {
        delete a.donePts;
        delete a.donePtsBy;
      }
    }
  }
  P.status.addEventListener('change', () => applyReview((a) => setStatus(a, P.status.value)));

  /** Properties with several selected: what they are, their subject and status, and what to do with all of them. */
  function renderMultiProps(many) {
    const box = $('#p-multi');
    const empty = !many && state.tool === 'selectbox' && !selected();
    box.hidden = !many && !empty;
    if (box.hidden) return;
    $('#pm-group').hidden = !many;
    $('#pm-empty').hidden = !empty;
    if (!many) return;
    const kinds = new Map();
    for (const a of many) {
      const n = a.subject || G.TYPE_NAMES[a.type] || a.type;
      kinds.set(n, (kinds.get(n) || 0) + 1);
    }
    const pages = new Set(many.map((a) => a.page));
    $('#pm-kinds').textContent = [...kinds].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(' · ') + (pages.size > 1 ? ` — on ${pages.size} pages` : '');
    const subs = new Set(many.map((a) => a.subject || ''));
    const sub = $('#pm-subject');
    if (document.activeElement !== sub) {
      sub.value = subs.size === 1 ? [...subs][0] : '';
      sub.placeholder = subs.size === 1 ? '' : 'Different — type one for all';
    }
    const sts = new Set(many.map((a) => a.status || ''));
    $('#pm-status').value = sts.size === 1 ? [...sts][0] : '__mixed';
    const lays = new Set(many.map((a) => a.layer || ''));
    layerOptions($('#pm-layer'), [...lays][0], lays.size > 1);
    const nLocked = many.filter((a) => a.locked).length;
    $('#pm-lock').textContent = nLocked === many.length ? '🔓 Unlock all' : '🔒 Lock all';
    $('#pm-locked').hidden = !nLocked;
    $('#pm-locked').textContent = nLocked === many.length ? '🔒 All locked: they can\'t be moved, changed or deleted' : `🔒 ${nLocked} of them locked: those stay as they are`;
    $('#pm-subject').disabled = nLocked === many.length;
  }
  /** Change every selected markup (one undo step while you edit a box). */
  function applyMany(fn) {
    const many = multiSel();
    if (!many.length) return;
    if (propUndoArmed) {
      pushUndo();
      propUndoArmed = false;
    }
    many.forEach(fn);
    changed([...new Set(many.map((a) => a.page))]);
  }
  $('#pm-subject').addEventListener('input', () => applyMany((a) => !a.locked && (a.subject = $('#pm-subject').value)));
  $('#pm-status').addEventListener('change', () => {
    const v = $('#pm-status').value;
    if (v !== '__mixed') applyMany((a) => setStatus(a, v));
  });
  P.text.addEventListener('input', () => applyProp((s, a) => {
    if (!a) return;
    a.text = P.text.value;
    if (a.type === 'text' || a.type === 'callout') fitTextBox(a);
  }));

  /* ---------------- scale UI ---------------- */
  /** What the scale list shows and sets: the selected viewport (or the one the selected markup starts in), else the page. */
  function scaleTarget() {
    const a = selected();
    const i = a ? a.page : state.current;
    const v = !a ? null : a.type === 'viewport' ? a : a.points && a.points[0] ? viewportAt(a.page, a.points[0]) : null;
    return { i, v };
  }
  function refreshScaleUI() {
    const { i, v } = scaleTarget();
    const sc = v ? v.vp.scale : pageScale(i);
    const sel = $('#scale-preset');
    sel.innerHTML = '';
    let found = false;
    G.SCALE_PRESETS.forEach((p, k) => {
      const op = document.createElement('option');
      op.value = k;
      op.textContent = p.name;
      if (p.unit === sc.unit && Math.abs(p.unitsPerPt - sc.unitsPerPt) / p.unitsPerPt < 1e-6) {
        op.selected = true;
        found = true;
      }
      sel.append(op);
    });
    if (!found) {
      const op = document.createElement('option');
      op.value = 'custom';
      op.textContent = sc.name || scaleName(sc);
      op.selected = true;
      sel.prepend(op);
    }
    $('#scale-page').textContent = v ? `(viewport: ${v.vp.name})` : state.pages.length ? `(page ${i + 1})` : '';
    $('#scale-all').closest('label').hidden = !!v;
    $('#st-scale').textContent = `Scale: ${v ? v.vp.name + ': ' : ''}${sc.name || scaleName(sc)}`;
    renderVpList(i, v);
  }
  /** The scale box: this page's viewports (tap one to go to it) and ＋ Viewport. */
  function renderVpList(i, cur) {
    const vps = state.pages.length ? viewportsOn(i) : [];
    $('#vp-count').textContent = vps.length ? `Viewports on this page (${vps.length})` : 'Details at another scale? Draw a viewport around each.';
    const h = vps.map((v) => `<button type="button" class="vp-item${v === cur ? ' on' : ''}" data-vp-go="${esc(v.id)}" title="Go to ${esc(v.vp.name)}"><b>${esc(v.vp.name)}</b><span>${esc(v.vp.scale.name || scaleName(v.vp.scale))}</span></button>`).join('');
    if ($('#vp-list').innerHTML !== h) $('#vp-list').innerHTML = h;
  }
  $('#vp-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-vp-go]');
    const a = b && state.annots.find((x) => x.id === b.dataset.vpGo);
    if (!a) return;
    if (state.tool !== 'select') setTool('select');
    select(a.id);
    fitToMarkup(a);
  });
  /** A viewport's new scale; what's measured inside it follows. */
  function setViewportScale(v, sc) {
    const inside = state.annots.filter((a) => a.page === v.page && a !== v && a.points && a.points[0] && viewportAt(a.page, a.points[0]) === v);
    v.vp = { ...v.vp, scale: sc };
    inside.forEach((a) => delete a.importedText);
    changed([v.page]);
  }

  $('#scale-preset').addEventListener('change', (e) => {
    const v = e.target.value;
    if (v === 'custom') return;
    const p = G.SCALE_PRESETS[+v];
    const sc = { name: p.name, unitsPerPt: p.unitsPerPt, unit: p.unit };
    pushUndo();
    const tg = scaleTarget();
    if (tg.v) {
      setViewportScale(tg.v, sc);
      return toast(`${tg.v.vp.name}: ${sc.name}`);
    }
    const i = tg.i;
    if ($('#scale-all').checked) state.scales = { all: sc, pages: {} };
    else state.scales.pages[i] = sc;
    state.annots.forEach((a) => ($('#scale-all').checked || a.page === i) && delete a.importedText);
    changed();
    toast(`Scale: ${sc.name}${$('#scale-all').checked ? ' (all pages)' : ` (page ${i + 1})`}`);
  });
  $('#st-scale').addEventListener('click', () => {
    activateTab('props');
    $('#scale-preset').focus();
  });

  /* ---------------- files attached to the whole PDF (Bluebeam's Attachments panel) ---------------- */
  function docFiles() {
    const gone = new Set(state.docFilesRemoved || []);
    const edits = state.docFilesEdits || {};
    const fromPdf = (state.docFilesFromPdf || []).filter((f) => !gone.has(f.key))
      .map((f) => (Object.prototype.hasOwnProperty.call(edits, f.key) ? { ...f, desc: edits[f.key] } : f));
    return [...fromPdf, ...(state.docFilesAdded || [])];
  }
  function setDocFileDesc(f, v) {
    if (f.fromFile) state.docFilesEdits = { ...(state.docFilesEdits || {}), [f.key]: v };
    else {
      const x = (state.docFilesAdded || []).find((y) => y.media === f.media);
      if (x) x.desc = v;
    }
    docFilesChanged();
  }
  function docFilesChanged() {
    state.dirty = true;
    state.editVersion = (state.editVersion || 0) + 1;
    schedulePrebuild();
    updateTitle();
    persist();
    renderAttachments();
  }
  function addDocFiles(recs) {
    const added = recs.map((r) => ({ media: r.id, name: r.name, type: r.type, size: r.size, added: r.added }));
    state.docFilesAdded = [...(state.docFilesAdded || []), ...added];
    docFilesChanged();
    activateTab('attach');
    toast(`${recs.length > 1 ? recs.length + ' files' : recs[0].name} attached to this PDF — Bluebeam shows it under Attachments`, 4500);
    return added;
  }
  function removeDocFile(f) {
    if (f.fromFile) state.docFilesRemoved = [...(state.docFilesRemoved || []), f.key];
    else state.docFilesAdded = (state.docFilesAdded || []).filter((x) => x !== f);
    docFilesChanged();
  }
  function docFileItems() {
    return docFiles().map((f) => ({ media: f.media, name: f.name, caption: 'Attached to this PDF', desc: f.desc || '', setDesc: (v) => setDocFileDesc(f, v), remove: () => removeDocFile(f) }));
  }

  let attachStale = true;
  function renderAttachments() {
    const body = $('[data-body="attach"]');
    if (!body || body.hidden) {
      attachStale = true;
      return;
    }
    attachStale = false;
    const files = docFiles();
    $('#att-doc').innerHTML = files.length
      ? files.map((f, k) => `<div class="att-row" data-att-doc="${k}"><span class="att-ic" data-thumb="${esc(f.media)}">${esc(fileExt(f.name))}</span>` +
        `<span class="att-name"><b>${esc(f.name)}</b>${f.desc ? `<span class="att-desc">${esc(f.desc)}</span>` : ''}<span class="muted small">${esc(fmtSize(f.size))}${f.fromFile ? '' : ' · new'}</span></span>` +
        `<button class="mini" data-att-del="${k}" title="Remove from this PDF"><i data-icon="trash"></i></button></div>`).join('')
      : '<p class="muted small">No files attached to this PDF yet.</p>';
    const list = state.annots.filter((a) => (a.photos && a.photos.length) || a.type === 'image' || a.type === 'attachment');
    $('#att-markups').innerHTML = list.length
      ? list.map((a) => {
        const n = (a.photos || []).length;
        const first = a.media || (a.photos && a.photos[0] && a.photos[0].id) || '';
        const what = a.type === 'image' ? 'On the drawing' : a.type === 'attachment' ? esc(a.fileName || 'File') : `${n} photo${n > 1 ? 's' : ''}`;
        const desc = a.type === 'image' || a.type === 'attachment' ? a.comment : (a.photos || []).map((ph) => ph.desc).filter(Boolean).join(' · ');
        return `<div class="att-row" data-att-mk="${esc(a.id)}"><button class="att-ic" data-thumb="${esc(first)}" data-att-view="${esc(a.id)}" title="View">${a.type === 'attachment' ? esc(fileExt(a.fileName)) : 'IMG'}</button>` +
          `<span class="att-name"><b>${esc(a.subject || G.TYPE_NAMES[a.type])}${a.label ? ' – ' + esc(a.label) : ''}</b>${desc ? `<span class="att-desc">${esc(desc)}</span>` : ''}<span class="muted small">${esc([pageLabel(a.page), spaceOf(a)].filter(Boolean).join(' · '))} · ${what}</span></span></div>`;
      }).join('')
      : '<p class="muted small">To attach photos to a markup, select it and tap <b>Add photo</b> in Properties. The Photo tool puts a photo on the drawing.</p>';
    PE.icons.hydrate(body);
    body.querySelectorAll('[data-thumb]').forEach(async (el) => {
      const id = el.dataset.thumb;
      const url = id ? await mediaStore.thumbUrl(id) : null;
      if (url && el.isConnected) el.innerHTML = `<img src="${url}" alt="">`;
    });
  }
  $('[data-body="attach"]').addEventListener('click', (e) => {
    const del = e.target.closest('[data-att-del]');
    if (del) {
      const f = docFiles()[+del.dataset.attDel];
      if (f && confirm(`Remove ${f.name} from this PDF?`)) removeDocFile(f);
      return;
    }
    const view = e.target.closest('[data-att-view]');
    if (view) {
      const a = state.annots.find((x) => x.id === view.dataset.attView);
      if (a) openMarkupPhotos(a, 0);
      return;
    }
    const doc = e.target.closest('[data-att-doc]');
    if (doc) return openViewer(docFileItems(), +doc.dataset.attDoc);
    const mk = e.target.closest('[data-att-mk]');
    if (mk) {
      const a = state.annots.find((x) => x.id === mk.dataset.attMk);
      if (!a) return;
      if (state.tool !== 'select') setTool('select');
      select(a.id);
      zoomToMarkup(a);
    }
  });

  /* ---------------- markups list ---------------- */
  /** Quantity of a markup for lists, totals and exports. */
  function qty(a, m) {
    if (!m) return null;
    const U = G.UNITS[m.unit];
    switch (a.type) {
      case 'area': return { kind: 'Area', value: m.raw.area, unit: U.area };
      case 'volume': return { kind: 'Volume', value: m.raw.volume, unit: U.vol };
      case 'count': return { kind: 'Count', value: m.raw.count, unit: 'ea' };
      case 'angle': return { kind: 'Angle', value: m.raw.angle, unit: '°' };
      default: return { kind: 'Length', value: m.raw.length, unit: U ? U.label : m.unit };
    }
  }
  function fmtQty(kind, v, unit) {
    if (kind === 'Length') return G.fmtLength(v, { unit });
    if (kind === 'Count') return `${v} ea`;
    return `${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${unit}`;
  }
  /* ---------------- page labels, like Bluebeam's (sheet numbers: A-101, A-102…) ---------------- */
  const LABEL_STYLES = [
    { value: '', label: 'None — just the prefix' },
    { value: 'D', label: '1, 2, 3' },
    { value: 'r', label: 'i, ii, iii' },
    { value: 'R', label: 'I, II, III' },
    { value: 'a', label: 'a, b, c' },
    { value: 'A', label: 'A, B, C' },
  ];
  /** Every page's label (its number where it has none). */
  const allLabels = () => state.pages.map((_, i) => pageLabel(i));
  const thumbCaption = (i) => (pageLabel(i) !== String(i + 1) ? `${pageLabel(i)} · ${i + 1}` : String(i + 1));
  /** The PDF itself changed (labels, bookmarks): unsaved, saved with the drawing's session. */
  function docMetaChanged() {
    state.dirty = true;
    state.editVersion = (state.editVersion || 0) + 1;
    schedulePrebuild();
    updateTitle();
    persist();
  }
  function updatePageLab() {
    const el = $('#page-lab');
    if (!el) return;
    const i = state.current, l = state.pages.length ? pageLabel(i) : '';
    el.hidden = !l || l === String(i + 1);
    el.textContent = el.title = l;
  }
  /** Labels everywhere they show: on the pages, the thumbnails, the page box, lists, bookmarks. */
  function refreshPageLabels() {
    setTimeout(sheetsChanged, 0); // the Sheets panel and the floor tabs follow the labels
    state.pages.forEach((pg, i) => {
      const lab = pg.el && pg.el.querySelector('.page-label');
      if (lab) lab.textContent = pageLabel(i) !== String(i + 1) ? `${pageLabel(i)}  (page ${i + 1})` : `Page ${i + 1}`;
    });
    $$('#thumbs .thumb').forEach((d) => {
      const cap = d.querySelector('.thumb-cap');
      if (cap) cap.textContent = cap.title = thumbCaption(+d.dataset.page);
    });
    updatePageLab();
    refreshList();
    renderBookmarks();
  }
  /** New labels, page by page: kept here and written into the PDF on save (Bluebeam shows them). */
  function setLabels(labels, msg) {
    const cur = allLabels();
    labels = labels.map((l, i) => (String(l == null ? '' : l).trim() || String(i + 1)));
    if (labels.every((l, i) => l === cur[i])) return toast('The page labels are the same');
    pushUndo();
    state.pageLabels = labels.every((l, i) => l === String(i + 1)) ? null : labels;
    state.labelsEdited = true;
    docMetaChanged();
    refreshPageLabels();
    toast(msg || 'Page labels changed', 3500);
  }
  /** Bluebeam's Page Labels: a range of pages numbered with a style, a prefix and a first number. */
  async function pageLabelsDialog() {
    if (!state.doc) return toast('Open a PDF first');
    const n = state.pages.length, cur = state.current;
    let action = null;
    const pr = dialog({
      title: 'Page labels',
      html: '<p class="muted small">Sheet numbers (A-101, A-102…) instead of 1, 2, 3: on the thumbnails, the page box, the lists and the exports. They\'re saved in the PDF, where Bluebeam shows them too.</p>' +
        '<div class="pl-acts"><button type="button" class="btn small" data-pl="region" title="Read each page\'s sheet number from a box you draw on the title block">📐 From the title block…</button>' +
        '<button type="button" class="btn small" data-pl="pages" title="Type or fix each page\'s label">✎ Page by page…</button>' +
        '<button type="button" class="btn small" data-pl="reset" title="Back to 1, 2, 3">Reset to 1, 2, 3</button></div>',
      fields: [
        { name: 'which', label: 'Pages', type: 'select', value: n > 1 ? 'all' : 'this', options: [{ value: 'this', label: `This page (${cur + 1}: ${pageLabel(cur)})` }, { value: 'all', label: `All pages (1–${n})` }, { value: 'range', label: 'From … to …' }] },
        { name: 'from', label: 'From page', type: 'number', value: String(cur + 1), attrs: { min: 1, max: n, inputmode: 'numeric' } },
        { name: 'to', label: 'To page', type: 'number', value: String(n), attrs: { min: 1, max: n, inputmode: 'numeric' } },
        { name: 'style', label: 'Numbering', type: 'select', value: 'D', options: LABEL_STYLES },
        { name: 'prefix', label: 'Prefix (in front of the number)', value: '', attrs: { placeholder: 'e.g. A- (for A-101, A-102…)', autocomplete: 'off', autocapitalize: 'characters' } },
        { name: 'start', label: 'First number', type: 'number', value: '1', attrs: { min: 1, inputmode: 'numeric' } },
      ],
      ok: 'Apply',
    });
    const body = $('#dlg-body');
    const prev = document.createElement('div');
    prev.className = 'pl-preview';
    body.append(prev);
    const val = (k) => body.querySelector(`[name="${k}"]`);
    const range = () => {
      const w = val('which').value;
      if (w === 'this') return [cur, cur];
      if (w === 'all') return [0, n - 1];
      let a = Math.max(1, Math.min(n, Math.floor(+val('from').value) || 1)) - 1, b = Math.max(1, Math.min(n, Math.floor(+val('to').value) || n)) - 1;
      return a <= b ? [a, b] : [b, a];
    };
    const make = (k, a) => val('prefix').value + (val('style').value ? PE.pdfio.labelNumber(val('style').value, (Math.floor(+val('start').value) || 1) + k - a) : '');
    const update = () => {
      const w = val('which').value;
      val('from').closest('label').hidden = val('to').closest('label').hidden = w !== 'range';
      val('start').closest('label').hidden = !val('style').value;
      const [a, b] = range();
      const ex = [];
      for (let k = a; k <= Math.min(b, a + 2); k++) ex.push(make(k, a));
      if (b > a + 2) ex.push('…', make(b, a));
      prev.innerHTML = !val('style').value && !val('prefix').value.trim() ? '<span class="muted small">Type a prefix, or pick a numbering</span>'
        : `<span class="muted small">${b > a ? `Pages ${a + 1}–${b + 1}` : `Page ${a + 1}`}:</span> <b>${esc(ex.join(', ').replace(', …,', ' …'))}</b>`;
    };
    const onClick = (e) => {
      const b = e.target.closest('[data-pl]');
      if (!b) return;
      action = b.dataset.pl;
      $('#dlg').close('x');
    };
    body.addEventListener('input', update);
    body.addEventListener('change', update);
    body.addEventListener('click', onClick);
    update();
    const r = await pr;
    body.removeEventListener('input', update);
    body.removeEventListener('change', update);
    body.removeEventListener('click', onClick);
    if (action === 'region') return labelsFromRegion();
    if (action === 'pages') return labelsByPage();
    if (action === 'reset') return setLabels(state.pages.map((_, i) => String(i + 1)), 'Page labels back to 1, 2, 3');
    if (!r) return;
    if (!r.style && !r.prefix.trim()) return toast('Type a prefix, or pick a numbering');
    const labels = allLabels();
    const w = r.which, a = w === 'this' ? cur : w === 'all' ? 0 : Math.max(1, Math.min(n, Math.floor(+r.from) || 1)) - 1;
    const b = w === 'this' ? cur : w === 'all' ? n - 1 : Math.max(1, Math.min(n, Math.floor(+r.to) || n)) - 1;
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    const start = Math.max(1, Math.floor(+r.start) || 1);
    for (let k = lo; k <= hi; k++) labels[k] = r.prefix + (r.style ? PE.pdfio.labelNumber(r.style, start + k - lo) : '');
    setLabels(labels, `Page labels: ${labels[lo]}${hi > lo ? ' … ' + labels[hi] : ''}`);
  }
  /** Every page's label in a list to type or fix (or labels read from the title block, to check). */
  async function labelsByPage(proposed, note) {
    const cur = allLabels();
    const list = proposed || cur;
    const r = await dialog({
      title: proposed ? 'Page labels from the title block' : 'Page labels, page by page',
      html: `<p class="muted small">${note || 'Type each page\'s label (A-101, COVER…). An empty box goes back to its page number.'}</p>` +
        `<div class="pl-list">${list.map((l, i) => `<label class="pl-row${proposed && l !== cur[i] ? ' new' : ''}"><span class="pl-no">${i + 1}</span><input type="text" data-pl-i="${i}" value="${esc(l)}" placeholder="${i + 1}" autocomplete="off" />${proposed && l !== cur[i] ? `<span class="pl-was">was ${esc(cur[i])}</span>` : ''}</label>`).join('')}</div>`,
      ok: 'Apply',
      focus: !proposed,
    });
    if (!r) return;
    const labels = $$('#dlg-body [data-pl-i]').map((el) => el.value);
    setLabels(labels, 'Page labels saved — they go into the PDF when you save');
  }

  /* ---------------- reading text in a box on every page (the title block) ---------------- */
  /** A box drawn on the page; then cb(page, rect in page points). Esc cancels. */
  function startRegion(hint, cb) {
    if (!state.doc) return;
    setTool('region');
    state.afterRegion = cb;
    setHint(`${hint} · Esc to cancel`);
    toast(hint, 5000);
  }
  function regionDone(d) {
    const cb = state.afterRegion;
    state.afterRegion = null;
    setTool('select');
    const r = G.rectFrom(d.points[0], d.points[1]);
    if (cb && r.w > 1 && r.h > 1) cb(d.page, r);
  }
  /** The text inside a box on a page, in reading order (also for title blocks turned sideways). */
  async function regionText(i, r) {
    const pg = state.pages[i];
    if (!pg) return '';
    let tc;
    try {
      tc = await pg.pdfPage.getTextContent();
    } catch (e) {
      return '';
    }
    const vp = pg.vp, items = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim() || !it.transform) continue;
      const [a, b, c, d, e, f] = it.transform;
      const la = Math.hypot(a, b) || 1, lc = Math.hypot(c, d) || 1;
      const p0 = vp.convertToViewportPoint(e, f);
      const q = vp.convertToViewportPoint(e + a / la, f + b / la);
      const up = vp.convertToViewportPoint(e + c, f + d);
      const dl = Math.hypot(q[0] - p0[0], q[1] - p0[1]) || 1;
      const dir = [(q[0] - p0[0]) / dl, (q[1] - p0[1]) / dl];
      const w = it.width || 0, h = Math.hypot(up[0] - p0[0], up[1] - p0[1]) || lc;
      const mid = [p0[0] + dir[0] * w / 2 + (up[0] - p0[0]) * 0.35, p0[1] + dir[1] * w / 2 + (up[1] - p0[1]) * 0.35];
      if (mid[0] < r.x || mid[0] > r.x + r.w || mid[1] < r.y || mid[1] > r.y + r.h) continue;
      items.push({ s: it.str, p0, dir, w, h });
    }
    if (!items.length) return '';
    // lines across the text's direction (top to bottom), words along it
    const dir = items[0].dir, perp = [-dir[1], dir[0]];
    for (const t of items) {
      t.along = t.p0[0] * dir[0] + t.p0[1] * dir[1];
      t.across = t.p0[0] * perp[0] + t.p0[1] * perp[1];
    }
    items.sort((x, y) => x.across - y.across);
    const lines = [];
    for (const t of items) {
      const L = lines[lines.length - 1];
      if (L && Math.abs(t.across - L.across) < Math.max(t.h, L.h) * 0.5) L.items.push(t);
      else lines.push({ across: t.across, h: t.h, items: [t] });
    }
    return lines.map((L) => {
      L.items.sort((x, y) => x.along - y.along);
      let out = '', end = null;
      for (const t of L.items) {
        if (end != null && t.along - end > t.h * 0.2) out += ' ';
        out += t.s;
        end = t.along + t.w;
      }
      return out;
    }).join(' ').replace(/\s+/g, ' ').trim();
  }
  async function regionTexts(r, what) {
    const out = [];
    for (let i = 0; i < state.pages.length; i++) {
      if (i % 10 === 0 && state.pages.length > 10) toast(`${what} ${i + 1} of ${state.pages.length}…`, 4000);
      out.push(await regionText(i, r));
    }
    return out;
  }
  /** Labels from the title block: a box around the sheet number, read on every page. */
  function labelsFromRegion() {
    startRegion('Drag a box around the sheet number in the title block', async (page, r) => {
      const texts = await regionTexts(r, 'Reading sheet numbers:');
      const found = texts.filter(Boolean).length;
      if (!found) return toast('No text in that box. Scanned sheets have no text to read — type the labels in Labels… › Page by page', 7000);
      const cur = allLabels();
      const proposed = texts.map((t, i) => t.slice(0, 60) || cur[i]);
      labelsByPage(proposed, `Found on ${found} of ${texts.length} page${texts.length > 1 ? 's' : ''}. Check them and fix any, then Apply. Pages where nothing was found keep their label.`);
    });
  }

  /* ---------------- bookmarks, like Bluebeam's Bookmarks panel ---------------- */
  /** The PDF's outline: titles, the page (and spot) each goes to, nested. */
  async function readOutline(doc) {
    let outline;
    try {
      outline = await doc.getOutline();
    } catch (e) {
      return null;
    }
    if (!outline || !outline.length) return null;
    const conv = async (items, depth) => {
      const out = [];
      for (const it of items) {
        const b = { title: String(it.title || '').trim(), page: null };
        try {
          let dest = it.dest;
          if (typeof dest === 'string') dest = await doc.getDestination(dest);
          if (Array.isArray(dest) && dest[0] != null) {
            b.page = typeof dest[0] === 'number' ? dest[0] : await doc.getPageIndex(dest[0]);
            const kind = dest[1] && dest[1].name;
            if (kind === 'XYZ') {
              if (dest[2] != null) b.left = dest[2];
              if (dest[3] != null) b.top = dest[3];
            } else if ((kind === 'FitH' || kind === 'FitBH') && dest[2] != null) b.top = dest[2];
          }
        } catch (e) {
          b.page = null;
        }
        if (b.page == null && it.url) b.url = it.url;
        if (it.count != null && it.count < 0) b.open = false;
        if (it.items && it.items.length && depth < 16) b.items = await conv(it.items, depth + 1);
        out.push(b);
      }
      return out;
    };
    try {
      return await conv(outline, 0);
    } catch (e) {
      console.warn('Could not read the bookmarks of this PDF', e);
      return null;
    }
  }
  const bmKeyPath = (key) => (key == null || key === '' ? [] : String(key).split('.').map(Number));
  /** A bookmark by its place ("0.2.1"): its list, its index, its parent. */
  function bmAt(key, root) {
    const p = bmKeyPath(key);
    let list = root || state.bookmarks || [], parent = null;
    if (!p.length) return null;
    for (let d = 0; d < p.length - 1; d++) {
      parent = list[p[d]];
      if (!parent || !parent.items) return null;
      list = parent.items;
    }
    const k = p[p.length - 1];
    return list[k] ? { list, k, b: list[k], parent, path: p } : null;
  }
  function setBookmarks(list, sel, msg) {
    pushUndo();
    state.bookmarks = list;
    state.bookmarksEdited = true;
    if (sel !== undefined) state.bmSel = sel;
    docMetaChanged();
    renderBookmarks();
    if (msg) toast(msg, 3000);
  }
  /** Where a new bookmark goes: the page, at the spot at the top of the screen (in PDF points). */
  function viewDest(i) {
    const pg = state.pages[i];
    const vr = viewer.getBoundingClientRect();
    const at = pointAtClient(vr.left + 12, vr.top + 12);
    if (!pg || !at || at.page !== i) return {};
    const [x, y] = pg.vp.convertToPdfPoint(Math.max(0, at.pt[0]), Math.max(0, at.pt[1]));
    return { left: Math.round(x), top: Math.round(y) };
  }
  function goToBookmark(b) {
    if (!b) return;
    if (b.url) return toast(`A link: ${b.url}`, 4000);
    if (b.page == null || !state.pages[b.page]) return toast('This bookmark doesn\'t go to a page');
    const pg = state.pages[b.page];
    if (b.top == null && b.left == null) return goToPage(b.page);
    if (state.viewMode === 'single' && b.page !== state.current) goToPage(b.page, true);
    const [x, y] = pg.vp.convertToViewportPoint(b.left || 0, b.top != null ? b.top : pg.pdfPage.view[3]);
    viewer.scrollTo({ left: b.left != null ? pg.el.offsetLeft + x * state.scale - 12 : viewer.scrollLeft, top: pg.el.offsetTop + Math.max(0, y) * state.scale - 12 });
    setCurrent(b.page);
  }
  /** A bookmark's name already says its page: it starts with the page label ("A-101", "A-101 First floor plan"). */
  function bmNameHasLabel(title, lab) {
    const n = (s) => String(s).trim().replace(/\s+/g, ' ').toLowerCase();
    const t = n(title), l = n(lab);
    return !!l && t.startsWith(l) && !/[a-z0-9]/i.test(t.charAt(l.length));
  }
  function renderBookmarks() {
    const box = $('#bm-list');
    if (!box) return;
    const list = state.bookmarks || [];
    if (state.bmSel != null && !bmAt(state.bmSel)) state.bmSel = null;
    let h = '';
    const walk = (items, path, depth) => items.forEach((b, k) => {
      const key = path.concat(k).join('.'), kids = !!(b.items && b.items.length);
      const title = b.title || 'Untitled', lab = b.page != null ? pageLabel(b.page) : '';
      // the page: a short label (A-101, 3) at the right; a long one on its own line under the name;
      // none when the name already starts with it (bookmarks made from the page labels)
      const show = lab && !bmNameHasLabel(title, lab);
      const long = show && lab.length > 10;
      h += `<div class="bm-row${key === state.bmSel ? ' sel' : ''}" data-bm="${key}" style="padding-left:${4 + depth * 16}px" title="${esc(title)}${lab ? ` — page ${esc(lab)}` : ''}">` +
        (kids ? `<button type="button" class="bm-tw" data-bm-tw="${key}" aria-label="${b.open === false ? 'Open' : 'Close'}">${b.open === false ? '▸' : '▾'}</button>` : '<span class="bm-tw"></span>') +
        `<span class="bm-main"><span class="bm-title">${esc(title)}</span>${long ? `<span class="bm-sub">${esc(lab)}</span>` : ''}</span>` +
        (show && !long ? `<span class="bm-pg">${esc(lab)}</span>` : !lab && b.url ? '<span class="bm-pg">🔗</span>' : '') + '</div>';
      if (kids && b.open !== false) walk(b.items, path.concat(k), depth + 1);
    });
    walk(list, [], 0);
    box.innerHTML = h || '<div class="bm-empty"><b>No bookmarks yet</b><p class="muted small"><b>＋</b> adds one for the page you\'re on. <b>Create…</b> makes one for every sheet, from its page label or from the title block. They\'re saved in the PDF for Bluebeam.</p></div>';
    const sel = bmAt(state.bmSel);
    const can = { edit: !!sel, del: !!sel, up: !!sel && sel.k > 0, down: !!sel && sel.k < sel.list.length - 1, in: !!sel && sel.k > 0, out: !!sel && sel.path.length > 1 };
    $$('#pg-bookmarks [data-bm-act]').forEach((b) => {
      if (b.dataset.bmAct in can) b.disabled = !can[b.dataset.bmAct];
    });
  }
  async function addBookmark() {
    if (!state.doc) return toast('Open a PDF first');
    const i = state.current;
    const r = await dialog({
      title: 'Add bookmark',
      html: `<p class="muted small">Goes to page ${esc(pageLabel(i))}${pageLabel(i) !== String(i + 1) ? ` (${i + 1})` : ''}, at the spot you're looking at.</p>`,
      fields: [{ name: 'title', label: 'Title', value: pageLabel(i) !== String(i + 1) ? pageLabel(i) : `Page ${i + 1}`, attrs: { autocomplete: 'off' } }],
      ok: 'Add',
    });
    if (!r) return;
    const b = { title: r.title.trim() || pageLabel(i), page: i, ...viewDest(i) };
    const root = clone(state.bookmarks || []);
    const at = bmAt(state.bmSel, root);
    let sel;
    if (at) {
      at.list.splice(at.k + 1, 0, b);
      sel = at.path.slice(0, -1).concat(at.k + 1).join('.');
    } else {
      root.push(b);
      sel = String(root.length - 1);
    }
    setBookmarks(root, sel, `Bookmark added: ${b.title}`);
  }
  async function editBookmark(key) {
    const at = bmAt(key);
    if (!at) return;
    const b = at.b, cur = state.current;
    const r = await dialog({
      title: 'Bookmark',
      fields: [
        { name: 'title', label: 'Title', value: b.title, attrs: { autocomplete: 'off' } },
        { name: 'page', label: 'Goes to', type: 'select', value: b.url ? 'url' : b.page != null ? String(b.page) : 'view',
          options: [...(b.url ? [{ value: 'url', label: `The link (${b.url.slice(0, 40)})` }] : []), { value: 'view', label: `The spot you're looking at (page ${pageLabel(cur)})` }, ...state.pages.map((_, i) => ({ value: String(i), label: `Page ${i + 1}${pageLabel(i) !== String(i + 1) ? ': ' + pageLabel(i) : ''}` }))] },
      ],
      ok: 'Save',
    });
    if (!r) return;
    const root = clone(state.bookmarks || []);
    const x = bmAt(key, root).b;
    x.title = r.title.trim() || x.title;
    if (r.page === 'view') {
      delete x.url;
      Object.assign(x, { page: cur, left: undefined, top: undefined }, viewDest(cur));
    } else if (r.page !== 'url' && +r.page !== b.page) {
      delete x.url;
      x.page = +r.page;
      delete x.left;
      delete x.top;
    }
    for (const k of ['left', 'top']) if (x[k] === undefined) delete x[k];
    setBookmarks(root, key);
  }
  async function bookmarkAction(act) {
    if (!state.doc) return toast('Open a PDF first');
    if (act === 'add') return addBookmark();
    if (act === 'create') return createBookmarks();
    const at = bmAt(state.bmSel);
    if (!at) return toast('Pick a bookmark first');
    if (act === 'edit') return editBookmark(state.bmSel);
    const root = clone(state.bookmarks || []);
    const x = bmAt(state.bmSel, root), p = x.path;
    if (act === 'del') {
      const n = (function cnt(items) { return (items || []).reduce((t, c) => t + 1 + cnt(c.items), 0); })(x.b.items);
      if (n) {
        const ok = await dialog({ title: 'Delete bookmark', html: `<p>Delete <b>${esc(x.b.title)}</b> and the ${n} bookmark${n > 1 ? 's' : ''} inside it?</p>`, ok: 'Delete' });
        if (!ok) return;
      }
      x.list.splice(x.k, 1);
      if (x.parent && !x.parent.items.length) delete x.parent.items;
      const next = x.list.length ? p.slice(0, -1).concat(Math.min(x.k, x.list.length - 1)).join('.') : p.length > 1 ? p.slice(0, -1).join('.') : null;
      return setBookmarks(root, next, `Deleted: ${x.b.title}`);
    }
    if (act === 'up' || act === 'down') {
      const j = x.k + (act === 'up' ? -1 : 1);
      if (j < 0 || j >= x.list.length) return;
      [x.list[x.k], x.list[j]] = [x.list[j], x.list[x.k]];
      return setBookmarks(root, p.slice(0, -1).concat(j).join('.'));
    }
    if (act === 'in') {
      // inside the one above it
      if (x.k < 1) return;
      const above = x.list[x.k - 1];
      x.list.splice(x.k, 1);
      above.items = [...(above.items || []), x.b];
      delete above.open;
      return setBookmarks(root, p.slice(0, -1).concat(x.k - 1, above.items.length - 1).join('.'));
    }
    if (act === 'out') {
      // out of its parent, just after it
      if (p.length < 2) return;
      const par = bmAt(p.slice(0, -1).join('.'), root);
      x.list.splice(x.k, 1);
      if (!x.list.length) delete par.b.items;
      par.list.splice(par.k + 1, 0, x.b);
      return setBookmarks(root, par.path.slice(0, -1).concat(par.k + 1).join('.'));
    }
  }
  /** One bookmark per sheet: titled with its page label, or with the text in a box on the title block. */
  async function createBookmarks() {
    const r = await dialog({
      title: 'Create bookmarks',
      html: '<p class="muted small">One bookmark for every page, like Bluebeam\'s Create Bookmarks. They replace the bookmarks there are now (Undo brings them back).</p>',
      fields: [
        { name: 'from', label: 'Titles from', type: 'select', value: 'labels', options: [{ value: 'labels', label: 'The page labels (A-101, A-102…)' }, { value: 'region', label: 'The title block: sheet titles (draw a box)…' }] },
        { name: 'withLabel', label: 'Start each title with its page label (A-101 - First Floor Plan)', type: 'checkbox', value: true },
      ],
      ok: 'Create',
    });
    if (!r) return;
    const title = (i, t) => {
      const l = pageLabel(i) !== String(i + 1) ? pageLabel(i) : `Page ${i + 1}`;
      return t ? (r.withLabel ? withTitle(l, t) : t) : l;
    };
    if (r.from === 'labels') return setBookmarks(state.pages.map((_, i) => ({ title: title(i, ''), page: i })), '0', `${state.pages.length} bookmark${state.pages.length > 1 ? 's' : ''} from the page labels`);
    startRegion('Drag a box around the sheet title in the title block', async (page, rr) => {
      const texts = await regionTexts(rr, 'Reading sheet titles:');
      const found = texts.filter(Boolean).length;
      if (!found) return toast('No text in that box. Scanned sheets have no text to read', 6000);
      const res = await dialog({
        title: 'Bookmarks from the title block',
        html: `<p class="muted small">Found on ${found} of ${texts.length} page${texts.length > 1 ? 's' : ''}. Check the titles and fix any, then Create.</p>` +
          `<div class="pl-list">${texts.map((t, i) => `<label class="pl-row"><span class="pl-no">${esc(pageLabel(i))}</span><input type="text" data-bm-i="${i}" value="${esc(title(i, t.slice(0, 120)))}" autocomplete="off" /></label>`).join('')}</div>`,
        ok: 'Create',
        focus: false,
      });
      if (!res) return;
      const list = $$('#dlg-body [data-bm-i]').map((el) => ({ title: el.value.trim() || title(+el.dataset.bmI, ''), page: +el.dataset.bmI }));
      setBookmarks(list, '0', `${list.length} bookmark${list.length > 1 ? 's' : ''} from the title block`);
    });
  }
  $('#pg-bookmarks').addEventListener('click', (e) => {
    const act = e.target.closest('[data-bm-act]');
    if (act) return bookmarkAction(act.dataset.bmAct);
    const tw = e.target.closest('[data-bm-tw]');
    if (tw) {
      // open or close (how it shows, saved with the bookmarks)
      const at = bmAt(tw.dataset.bmTw);
      if (at) {
        if (at.b.open === false) delete at.b.open;
        else at.b.open = false;
        if (state.bookmarksEdited) persist();
        renderBookmarks();
      }
      return;
    }
    const row = e.target.closest('[data-bm]');
    if (!row) return;
    state.bmSel = row.dataset.bm;
    renderBookmarks();
    goToBookmark(bmAt(state.bmSel) && bmAt(state.bmSel).b);
  });
  $('#pg-bookmarks').addEventListener('dblclick', (e) => {
    const row = e.target.closest('[data-bm]');
    if (row && !e.target.closest('[data-bm-tw]')) editBookmark(row.dataset.bm);
  });

  /* ---------------- links to other sheets: tap to go there, ← Back to come back ---------------- */
  state.showLinks = store.get('pe:showLinks', true);
  state.floorTabs = store.get('pe:floorTabs', true);
  const linksShown = () => state.showLinks !== false || state.tool === 'link';
  /** "A-501 Details" — a page's label, with its title from the bookmarks when there's one. */
  function sheetName(i) {
    const lab = pageLabel(i) !== String(i + 1) ? pageLabel(i) : `Page ${i + 1}`;
    let own = '', leaf = '';
    const walk = (items) => (items || []).forEach((b) => {
      if (b.page === i && b.title) {
        if (!own && bmNameHasLabel(b.title, lab)) own = b.title;
        if (!leaf && !(b.items && b.items.length)) leaf = b.title;
      }
      walk(b.items);
    });
    walk(state.bookmarks);
    const t = own || leaf;
    return !t ? lab : bmNameHasLabel(t, lab) ? t : `${lab} ${t}`;
  }
  function linkSVG(a) {
    const r = G.rectFrom(a.points[0], a.points[1] || a.points[0]), s = a.style || {};
    const to = a.link && state.pages[a.link.page] ? pageLabel(a.link.page) : '?';
    return `<g data-id="${a.id}" class="sheet-link"><title>${esc(`Go to ${to}`)}</title><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${s.fill || '#2196f3'}" fill-opacity="${s.fillOpacity == null ? 0.12 : s.fillOpacity}" stroke="${s.stroke || '#1565c0'}" stroke-width="${s.width == null ? 0.6 : s.width}" stroke-opacity="${s.opacity == null ? 0.85 : s.opacity}"/></g>`;
  }
  function extLinkSVG(x) {
    const to = x.page != null && state.pages[x.page] ? `Go to ${pageLabel(x.page)}` : x.url || 'Link';
    return `<g class="sheet-link ext"><title>${esc(to)}</title><rect x="${x.x}" y="${x.y}" width="${x.w}" height="${x.h}" fill="#2196f3" fill-opacity="0.08" stroke="#1565c0" stroke-width="0.6" stroke-opacity="0.6" stroke-dasharray="2 1.5"/></g>`;
  }
  /** The links already in the PDF on a page (Bluebeam's hyperlinks, a set's index): where they are and where they go. */
  function extLinksOf(i) {
    const pg = state.pages[i];
    if (!pg) return Promise.resolve([]);
    if (!pg.extLinksP) {
      pg.extLinksP = (async () => {
        const out = [];
        let anns = [];
        try {
          anns = await pg.pdfPage.getAnnotations();
        } catch (e) {
          anns = [];
        }
        for (const an of anns) {
          if (an.subtype !== 'Link' || !an.rect) continue;
          let page = null;
          try {
            let dest = an.dest;
            if (typeof dest === 'string') dest = await state.doc.getDestination(dest);
            if (Array.isArray(dest) && dest[0] != null) page = typeof dest[0] === 'number' ? dest[0] : await state.doc.getPageIndex(dest[0]);
          } catch (e) {
            page = null;
          }
          const url = an.url || '';
          if (page == null && !url) continue;
          const c0 = pg.vp.convertToViewportPoint(an.rect[0], an.rect[1]), c1 = pg.vp.convertToViewportPoint(an.rect[2], an.rect[3]);
          out.push({ x: Math.min(c0[0], c1[0]), y: Math.min(c0[1], c1[1]), w: Math.abs(c1[0] - c0[0]), h: Math.abs(c1[1] - c0[1]), page, url });
        }
        pg.extLinks = out;
        return out;
      })();
    }
    return pg.extLinksP;
  }
  /** What a click on the paper goes to (when it isn't a drag): a link to a sheet; else a tag (its row); else a web link
   *  in the drawing (a fixture linked to its maker's page) — but not when the click let go of a markup. */
  function clickTargets(i, p, tol, had) {
    const lk = linkAt(i, p, tol, false, true);
    state.drag.tag = lk ? null : tagAt(i, p, tol);
    state.drag.link = lk || (state.drag.tag || had ? null : linkAt(i, p, tol));
  }
  /** The PDF's own links on a page that go to a sheet (a set's index, Bluebeam's callouts) — not its web links: a CAD
   *  drawing's fixtures linked to their maker's page, a link on every part of each (its washer, range, sink). Those
   *  aren't outlined, they don't count as links for Auto Sheets or the Index Report, and a tag under one comes first. */
  function sheetLinksOf(pg) {
    return ((pg && pg.extLinks) || []).filter((x) => x.page != null);
  }
  /** The link at a point: PDFSmith's own (Auto Sheets, the Link tool) — or one already in the PDF (one to a sheet only,
   *  with sheetsOnly). The smallest wins. */
  function linkAt(i, p, tol, ownOnly, sheetsOnly) {
    tol = tol || 0;
    const inBox = (r) => p[0] >= r.x - tol && p[0] <= r.x + r.w + tol && p[1] >= r.y - tol && p[1] <= r.y + r.h + tol;
    let best = null, area = Infinity;
    for (const a of state.annots) {
      if (a.page !== i || a.type !== 'link' || !a.points || a.points.length < 2) continue;
      const r = G.rectFrom(a.points[0], a.points[1]);
      if (inBox(r) && r.w * r.h < area) {
        best = a;
        area = r.w * r.h;
      }
    }
    if (best || ownOnly) return best;
    const pg = state.pages[i];
    for (const x of (pg && pg.extLinks) || []) {
      if (sheetsOnly && x.page == null) continue;
      if (inBox(x) && x.w * x.h < area) {
        best = { ext: true, link: { page: x.page }, url: x.url };
        area = x.w * x.h;
      }
    }
    return best;
  }
  /** Go where a link goes: its sheet, whole (as Bluebeam's links do) — ← Back comes back here. */
  function followLink(a) {
    if (!a || !a.link) return false;
    const t = a.link.page;
    if (t == null) {
      if (!a.url) return false;
      toastAction(`A web link: ${a.url}`, 'Open', () => window.open(a.url, '_blank', 'noopener'), 7000);
      return true;
    }
    if (!state.pages[t]) {
      toast("The sheet it goes to isn't in this file");
      return true;
    }
    viewHistory.push({ page: state.current, scale: state.scale, zoomMode: state.zoomMode, sl: viewer.scrollLeft, st: viewer.scrollTop });
    if (viewHistory.length > 50) viewHistory.shift();
    showWholePage(t);
    updateLinkBack();
    return true;
  }
  /** A sheet, the whole of it on screen. */
  function showWholePage(t) {
    if (state.viewMode === 'single') goToPage(t, true);
    else setCurrent(t);
    setZoom('fit-page', null, true);
    const pg = state.pages[t];
    viewer.scrollLeft = Math.max(0, pg.el.offsetLeft - Math.max(0, (viewer.clientWidth - pg.el.offsetWidth) / 2));
    viewer.scrollTop = Math.max(0, pg.el.offsetTop - Math.max(0, (viewer.clientHeight - pg.el.offsetHeight) / 2));
    setCurrent(t);
  }
  /** Back to where you were before following the link (the sheet, the zoom, the spot). */
  function goBack() {
    const v = viewHistory.pop();
    if (v && state.pages[v.page]) {
      if (state.viewMode === 'single') goToPage(v.page, true);
      else setCurrent(v.page);
      setZoom(v.zoomMode || v.scale, null, true);
      viewer.scrollLeft = v.sl;
      viewer.scrollTop = v.st;
      setCurrent(v.page);
    }
    updateLinkBack();
  }
  function updateLinkBack() {
    const v = viewHistory[viewHistory.length - 1];
    const el = $('#link-back');
    el.hidden = !v || !state.pages[v.page];
    if (!el.hidden) $('#link-back-to').textContent = shortLabel(v.page);
  }
  function setShowLinks(on) {
    state.showLinks = !!on;
    store.set('pe:showLinks', state.showLinks);
    renderAllAnnots();
    updateToggleButtons();
    const n = state.annots.filter((a) => a.type === 'link').length + state.pages.reduce((k, pg) => k + sheetLinksOf(pg).length, 0);
    toast(on ? `Links shown${n ? '' : ' (there are none yet: Auto Sheets makes them)'} — a tap on one goes to its sheet` : 'Links hidden — they still work: a tap on a callout goes to its sheet', 4000);
  }
  /** Pick a sheet (for a link drawn with the Link tool). */
  async function pickSheet(title, value, note) {
    const r = await dialog({
      title,
      html: note ? `<p class="muted small">${note}</p>` : '',
      fields: [{ name: 'to', label: 'Goes to', type: 'select', value: String(value), options: state.pages.map((_, i) => ({ value: String(i), label: `${sheetName(i)}${pageLabel(i) !== String(i + 1) ? ` (page ${i + 1})` : ''}` })) }],
      ok: 'Make the link',
    });
    return r ? +r.to : null;
  }
  /** A link drawn with the Link tool: the sheet it goes to (the one its text names, when it names one). */
  async function createLink(d) {
    const r = G.rectFrom(d.points[0], d.points[1]);
    if (r.w * state.scale < 4 || r.h * state.scale < 4) return;
    const words = await pageWords(d.page);
    const inside = words.phrases.flatMap((ph) => ph.tokens).filter((tk) => {
      const c = [tk.box.x + tk.box.w / 2, tk.box.y + tk.box.h / 2];
      return c[0] >= r.x && c[0] <= r.x + r.w && c[1] >= r.y && c[1] <= r.y + r.h;
    });
    const idx = sheetIndex();
    const named = inside.map((tk) => targetOf(tk.t, idx)).find((t) => t != null && t !== d.page);
    const guess = named != null ? named : Math.min(state.pages.length - 1, d.page + 1);
    const t = await pickSheet('Link to which sheet?', guess, named != null ? `It names ${esc(pageLabel(named))}.` : 'With Select or Pan, a tap on it will go to that sheet.');
    if (t == null) return;
    const a = linkMarkup(d.page, r, t, inside.map((tk) => tk.t).join(' ').slice(0, 40));
    delete a.auto; // yours: Auto Sheets leaves it as it is
    commit(a);
    select(a.id);
    toast(`Link to ${pageLabel(t)} — with Select or Pan, a tap on it goes there`, 3500);
  }
  function linkMarkup(page, box, target, text) {
    return {
      id: uid(), type: 'link', page, points: [[r2(box.x), r2(box.y)], [r2(box.x + box.w), r2(box.y + box.h)]],
      style: { ...DEFAULT_STYLES.link, ...(state.toolStyles.link || {}) }, subject: 'Link', label: '', author: state.author, created: new Date().toISOString(),
      comment: '', status: '', link: { page: target }, auto: true, ...(text ? { from: text } : {}),
    };
  }

  /* ---------------- Auto Sheets: page labels, bookmarks and links from the drawings' own text, in one click ---------------- */
  // a sheet number as drawings write it: A-101, A101, A1.01, A-501A, FP-101, S2.1, G-001…
  const SHEET_NO_RE = /^[A-Z]{1,3}[-.]?\d{1,4}(?:[.-]\d{1,3})?[A-Z]{0,2}$/;
  const isSheetNo = (s) => SHEET_NO_RE.test(String(s || '').toUpperCase());
  const sheetKey = (s) => String(s || '').toUpperCase().replace(/[‐-―−]/g, '-').replace(/\s+/g, '');
  const looseKey = (s) => sheetKey(s).replace(/[-._]/g, '');
  /** Without a .00 at the end: A-200.00 and A-200 are the same sheet. */
  const baseKey = (s) => sheetKey(s).replace(/\.0+$/, '');
  /** A word without what's around it: "(A-501)," → "A-501". */
  const bareWord = (s) => String(s || '').replace(/[‐-―−]/g, '-').replace(/^[\s([{"'“‘<]+|[\s)\]}"'”’>,;:.!?]+$/g, '');
  const normText = (s) => String(s || '').toUpperCase().replace(/\s+/g, ' ').trim();
  /** The sheet number a label starts with: "A-200.00 - North Elevation" → "A-200.00" (the label itself when it's just one). */
  function sheetNoOf(l) {
    const s = String(l || '').trim();
    if (isSheetNo(s)) return s;
    const m = /^([A-Z]{1,3}[-.]?\d{1,4}(?:[.-]\d{1,3})?[A-Z]{0,2})(?:\s*[-–—:|]\s*|\s+)\S/i.exec(s);
    return m && isSheetNo(m[1]) ? m[1] : '';
  }
  /** "A-200.00 - North Elevation": the sheet number, then its name (just the one when it already says the other). */
  function withTitle(no, title) {
    const n = String(no || '').trim(), t = String(title || '').trim();
    if (!t || !n) return n || t;
    const N = normText(n), T = normText(t);
    if (N.includes(T)) return n;
    if (T.startsWith(N)) return t;
    return `${n} - ${t}`;
  }
  /** A page's label, short: its sheet number (A-200.00), else its label, else "page 3". */
  const shortLabel = (i) => sheetNoOf(pageLabel(i)) || (pageLabel(i) !== String(i + 1) ? pageLabel(i) : `page ${i + 1}`);
  // names as people write them — "North Elevation" for NORTH ELEVATION: short words small; acronyms, numbers and letters kept
  const TC_SMALL = new Set('A AN AND AS AT BUT BY FOR FROM IN INTO NOR OF ON OR PER THE TO VIA VS WITH'.split(' '));
  const TC_KEEP = new Set('ADA AHU AV BMS CCTV CMU DOAS EIFS ERV FCU FFE GWB HVAC IBC ICC IDF IT LED MDF MEP MEPF NFPA NTS OSHA PV RCP RTU TYP UL VAV VRF'.split(' '));
  const TC_ROMAN = /^(II|III|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV)$/;
  function titleCase(s) {
    s = String(s || '');
    if (/[a-z]/.test(s)) return s; // written in its own case: kept as it is
    let start = true;
    return s.split(/(\s+|[-–—(),:;/&+])/).map((w) => {
      if (!w) return w;
      if (/^(\s+|[-–—(),:;/&+])$/.test(w)) {
        if (/[-–—(:;/]/.test(w)) start = true;
        return w;
      }
      const first = start;
      start = false;
      const core = w.replace(/[.'’]+$/, '');
      if (TC_KEEP.has(core) || TC_ROMAN.test(core)) return w;
      const ord = /^(\d+)(ST|ND|RD|TH)(\W*)$/.exec(w);
      if (ord) return ord[1] + ord[2].toLowerCase() + ord[3];
      if (/\d/.test(w) || core.length === 1) return w; // B1, #2, A-501, a letter (BUILDING A)
      if (!/[AEIOUY]/.test(core) && core.length <= 4) return w; // RCP, MDF, BLDG
      if (!first && TC_SMALL.has(core)) return w.toLowerCase();
      return w.charAt(0) + w.slice(1).toLowerCase();
    }).join('');
  }
  /** How Auto Sheets names things, as last chosen in Review…: labels with the name or the number alone, Title Case, groups. */
  const autoPrefs = () => ({ format: 'both', titleCase: true, group: false, ...(store.get('pe:autoSheets', null) || {}) });
  /** A sheet's label, as Auto Sheets makes it: "A-101 - First Floor Plan" (or "A-101"). */
  const sheetLabelOf = (s, format) => (format === 'number' ? s.label : withTitle(s.label, s.title));
  const median = (v) => {
    const s = v.slice().sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)] : 0;
  };
  const boxGap = (a, b) => Math.hypot(Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)), Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)));
  const padBox = (b, d) => ({ x: b.x - d, y: b.y - d, w: b.w + d * 2, h: b.h + d * 2 });
  const unionBox = (a, b) => {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  };
  const overlapOf = (a, b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? (w * h) / Math.max(1e-6, Math.min(a.w * a.h, b.w * b.h)) : 0;
  };
  /** The page box of a stretch of a line of text (along it from a0 to a1), upright or turned. */
  function spanBox(ph, a0, a1) {
    const [dx, dy] = ph.dir, [nx, ny] = ph.n;
    const pt = (al, off) => [dx * al + nx * (ph.base + off), dy * al + ny * (ph.base + off)];
    const cs = [pt(a0, ph.h * 0.22), pt(a1, ph.h * 0.22), pt(a0, -ph.h * 0.82), pt(a1, -ph.h * 0.82)];
    const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  /** Where along its line a character of a phrase is. */
  function charAlong(ph, k) {
    let seg = ph.segs[0];
    for (const sg of ph.segs) {
      if (sg.k <= k) seg = sg;
      else break;
    }
    const off = Math.max(0, k - seg.k);
    if (off >= seg.s.length) return seg.a + seg.w;
    const full = G.textWidth(seg.s, 10) || 1;
    return seg.a + seg.w * (G.textWidth(seg.s.slice(0, off), 10) / full);
  }
  /** A page's words in lines ("phrases"), each word with its box (page points, as markups) — turned text too. */
  async function pageWords(i) {
    const pg = state.pages[i];
    if (!pg) return { W: 1, H: 1, phrases: [] };
    if (pg.words) return pg.words;
    let tc;
    try {
      tc = await pageText(i);
    } catch (e) {
      tc = { items: [] };
    }
    const vp = pg.vp, buckets = new Map();
    for (const it of tc.items) {
      if (!it.str || !it.str.trim() || !it.transform) continue;
      const [a, b, c, d, e, f] = it.transform;
      const la = Math.hypot(a, b) || 1;
      const p0 = vp.convertToViewportPoint(e, f);
      const q = vp.convertToViewportPoint(e + a / la, f + b / la);
      const up = vp.convertToViewportPoint(e + c, f + d);
      const dl = Math.hypot(q[0] - p0[0], q[1] - p0[1]) || 1;
      const dir = [(q[0] - p0[0]) / dl, (q[1] - p0[1]) / dl];
      const h = Math.hypot(up[0] - p0[0], up[1] - p0[1]) || 1;
      const n = [-dir[1], dir[0]]; // across the text, towards the foot of its letters
      const ang = Math.round(Math.atan2(dir[1], dir[0]) * 36 / Math.PI); // in 5° steps
      if (!buckets.has(ang)) buckets.set(ang, []);
      buckets.get(ang).push({ s: it.str, along: p0[0] * dir[0] + p0[1] * dir[1], base: p0[0] * n[0] + p0[1] * n[1], w: Math.max(0, it.width || 0), h, dir, n });
    }
    const phrases = [];
    for (const list of buckets.values()) {
      list.sort((x, y) => x.base - y.base || x.along - y.along);
      const lines = [];
      for (const t of list) {
        const L = lines[lines.length - 1];
        if (L && Math.abs(t.base - L.base) < Math.max(t.h, L.h) * 0.3) L.items.push(t);
        else lines.push({ base: t.base, items: [t] });
      }
      for (const L of lines) {
        L.items.sort((x, y) => x.along - y.along);
        let ph = null, end = null;
        for (const t of L.items) {
          const hh = Math.max(t.h, ph ? ph.h : 0), gap = end == null ? 0 : t.along - end;
          // a gap wider than a letter or two (or text drawn twice over itself) starts another phrase
          if (!ph || gap > hh * 1.1 || gap < -hh * 0.5) {
            ph = { text: '', segs: [], base: t.base, h: t.h, dir: t.dir, n: t.n, a0: t.along, a1: t.along + t.w };
            phrases.push(ph);
            end = null;
          } else if (gap > hh * 0.12 && !/\s$/.test(ph.text) && !/^\s/.test(t.s)) ph.text += ' ';
          ph.segs.push({ k: ph.text.length, s: t.s, a: t.along, w: t.w });
          ph.text += t.s;
          ph.h = Math.max(ph.h, t.h);
          ph.a1 = Math.max(ph.a1, t.along + t.w);
          end = Math.max(end == null ? -Infinity : end, t.along + t.w);
        }
      }
    }
    for (const ph of phrases) {
      ph.text = ph.text.replace(/\s+$/, '');
      ph.box = spanBox(ph, ph.a0, ph.a1);
      ph.tokens = [];
      const re = /\S+/g;
      let m;
      while ((m = re.exec(ph.text))) {
        const a0 = charAlong(ph, m.index), a1 = charAlong(ph, m.index + m[0].length);
        ph.tokens.push({ t: m[0], box: spanBox(ph, a0, Math.max(a1, a0 + ph.h * 0.3)), ph });
      }
    }
    return (pg.words = { W: vp.width, H: vp.height, phrases });
  }
  /** The words on a page that could be its sheet number, best first: big, alone, in the title block corner, by "SHEET NO.". */
  function numberCandidates(pw) {
    const medH = median(pw.phrases.map((ph) => ph.h)) || 10;
    const labels = pw.phrases.filter((ph) => /\b(SHEET|SHT|DRAWING|DWG)\.?\s*(NO\b|NUMBER|NUM\b|#)|^SHEET\s*:?$/i.test(ph.text.trim()));
    const out = [];
    for (const ph of pw.phrases) {
      for (const tk of ph.tokens) {
        const t = bareWord(tk.t).toUpperCase();
        if (t.length > 10 || !isSheetNo(t)) continue;
        const b = tk.box, cx = (b.x + b.w / 2) / pw.W, cy = (b.y + b.h / 2) / pw.H;
        const alone = ph.tokens.length === 1;
        const kw = labels.some((L) => boxGap(L.box, b) < Math.max(ph.h, L.h) * 6);
        const score = ph.h * (0.35 + 0.65 * (0.55 * cx + 0.45 * cy)) * (alone ? 1.25 : 0.8) * (kw ? 1.8 : 1);
        out.push({ t, tk, ph, cx, cy, h: ph.h, score, strong: kw || ph.h >= medH * 1.6 });
      }
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 8);
  }
  // words that name a field in a title block, not a sheet's title
  const FIELD_WORDS = new Set('PROJECT PROJ JOB CLIENT OWNER ARCHITECT ENGINEER CONSULTANT CONSULTANTS DRAWN CHECKED APPROVED DESIGNED REVIEWED DATE DATES SCALE ISSUE ISSUED REV REVISION REVISIONS SEAL STAMP SHEET SHT DRAWING DWG TITLE NAME NO NUMBER NUM BY DESCRIPTION MARK COPYRIGHT KEY PLAN NORTH FOR OF'.split(' '));
  const TITLE_LABEL = /^(SHEET|DRAWING|DWG\.?)\s*(TITLE|NAME)\s*:?\s*/i;
  function titleOk(s, pick, common) {
    if ((s.match(/[A-Za-z]/g) || []).length < 3) return false;
    const words = s.toUpperCase().replace(/[.:#()]/g, ' ').split(/\s+/).filter(Boolean);
    if (words.every((w) => FIELD_WORDS.has(w))) return false; // a field's name: SHEET TITLE, DRAWN BY, DATE…
    if (common(s)) return false; // on most sheets: the firm, the project, the address
    if (sheetKey(s) === sheetKey(pick.t) || isSheetNo(bareWord(s))) return false;
    if (/\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}/.test(s) || /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.?\s+\d{1,2},?\s+\d{4}\b/i.test(s)) return false; // a date
    if (/=\s*1'|\bN\.?T\.?S\b|\bAS NOTED\b/i.test(s)) return false; // a scale
    if (/@|www\.|https?:|\(\d{3}\)|\d{3}[-.\s]\d{3}[-.\s]\d{4}/i.test(s)) return false; // contact details
    if (/\bSHEET\s+\d+\s+OF\s+\d+/i.test(s)) return false;
    return (s.match(/\d/g) || []).length <= (s.match(/[A-Za-z]/g) || []).length;
  }
  /** A sheet's title: the biggest text close to its number in the title block (on two or three lines too). */
  function sheetTitle(pw, pick, common) {
    const B = pick.tk.box, hN = pick.h;
    const reach = Math.max(hN * 12, Math.min(pw.W, pw.H) * 0.12);
    const named = pw.phrases.filter((ph) => /^(SHEET|DRAWING|DWG\.?)?\s*TITLE\s*:?$/i.test(ph.text.trim()) && boxGap(ph.box, B) < reach);
    const list = [];
    for (const ph of pw.phrases) {
      if (ph === pick.ph) continue;
      const text = ph.text.replace(TITLE_LABEL, '').trim();
      if (!text || !titleOk(text, pick, common)) continue;
      const d = boxGap(ph.box, B);
      if (d > reach) continue;
      let score = ph.h / (1 + d / (hN * 3));
      if (ph.h > hN * 1.15) score *= 0.5; // bigger than the sheet number: more likely the project's name
      if (named.some((L) => L !== ph && boxGap(L.box, ph.box) < L.h * 4)) score *= 2; // next to "SHEET TITLE"
      if (text !== ph.text.trim()) score *= 2; // "SHEET TITLE: …"
      list.push({ ph, text, score });
    }
    if (!list.length) return null;
    list.sort((a, b) => b.score - a.score);
    const top = list[0], lines = [top];
    const same = (x, cur) => Math.abs(x.ph.dir[0] - cur.ph.dir[0]) < 0.05 && Math.abs(x.ph.dir[1] - cur.ph.dir[1]) < 0.05 && Math.abs(x.ph.h - cur.ph.h) <= cur.ph.h * 0.2;
    for (const way of [-1, 1]) {
      let cur = top;
      for (let k = 0; k < 2; k++) {
        const nx = list.find((x) => !lines.includes(x) && same(x, cur) && (x.ph.base - cur.ph.base) * way > 0 && Math.abs(x.ph.base - cur.ph.base) <= cur.ph.h * 1.9 &&
          Math.min(x.ph.a1, cur.ph.a1) - Math.max(x.ph.a0, cur.ph.a0) > -cur.ph.h);
        if (!nx) break;
        lines.push(nx);
        cur = nx;
      }
    }
    lines.sort((a, b) => a.ph.base - b.ph.base);
    return { text: lines.map((x) => x.text).join(' ').replace(/\s+/g, ' ').trim().slice(0, 120), box: lines.map((x) => x.ph.box).reduce(unionBox) };
  }
  /** Every page's sheet number and title, read where the title block keeps them (the same place on every sheet). */
  async function findSheets(progress) {
    const n = state.pages.length, words = [];
    for (let i = 0; i < n; i++) {
      if (progress && n > 6 && i % 4 === 0) progress(i, n);
      words.push(await pageWords(i));
      if (i % 8 === 7) await new Promise((r) => setTimeout(r, 0)); // let the screen keep up
    }
    // text on most sheets (the firm, the project, the field names): not one sheet's title
    const seen = new Map();
    for (const pw of words) new Set(pw.phrases.map((ph) => normText(ph.text))).forEach((k) => seen.set(k, (seen.get(k) || 0) + 1));
    const common = (t) => n >= 3 && (seen.get(normText(t)) || 0) >= Math.max(3, n * 0.6);
    let cands = words.map(numberCandidates);
    // a sheet's number is on that sheet only: one in the same place on most sheets (the project's, a revision's) isn't
    if (n >= 3) {
      const at = new Map();
      for (const list of cands) for (const c of list) (at.get(sheetKey(c.t)) || at.set(sheetKey(c.t), []).get(sheetKey(c.t))).push(c);
      const repeated = (c) => at.get(sheetKey(c.t)).filter((o) => Math.abs(o.cx - c.cx) < 0.03 && Math.abs(o.cy - c.cy) < 0.03).length >= Math.max(3, n * 0.5);
      cands = cands.map((list) => list.filter((c) => !repeated(c)));
    }
    const best = cands.map((c) => c[0]).filter(Boolean);
    // where most sheets have their number: that's the title block's
    const slot = best.length >= 3 ? [median(best.map((c) => c.cx)), median(best.map((c) => c.cy))] : null;
    const inSlot = (c) => slot && Math.abs(c.cx - slot[0]) < 0.07 && Math.abs(c.cy - slot[1]) < 0.07;
    const picks = cands.map((list) => {
      const c = slot && list.find(inSlot);
      if (c) return { ...c, slot: true };
      // no title block's place to go by (one or two sheets): big, or alone in the bottom right
      const c0 = list[0];
      return c0 && (c0.strong || (n < 3 && c0.ph.tokens.length === 1 && c0.cx > 0.5 && c0.cy > 0.5)) ? { ...c0, slot: false } : null;
    });
    // the same number on two sheets: the one away from the title block's place (a drawing list, a note) isn't one
    const inPlace = new Set(picks.filter((p) => p && p.slot).map((p) => baseKey(p.t)));
    picks.forEach((p, i) => {
      if (p && !p.slot && inPlace.has(baseKey(p.t))) picks[i] = null;
    });
    const sheets = picks.map((p, i) => {
      const tt = p ? sheetTitle(words[i], p, common) : null;
      const raw = tt ? tt.text : '';
      return { page: i, label: p ? p.t : '', raw, title: raw, numBox: p ? p.tk.box : null, titleBox: tt ? tt.box : null };
    });
    const completed = sameDecimals(sheets);
    return { sheets, words, numbered: sheets.filter((s) => s.label).length, completed };
  }
  /** A set's own way of numbering: when most sheets end in .00 (A-200.00), one whose title block says A-200 gets its
   *  .00 too (A-200.00) — the same for .0 or .000. Returns the sheets it completed (`read`: as written on the drawing). */
  function sameDecimals(sheets) {
    const shapeOf = numShape;
    const groups = new Map(); // the numbers of the same kind (A-200, S-101, G-001…: a dash and three digits)
    for (const s of sheets) {
      const sh = s.label && shapeOf(s.label);
      if (!sh) continue;
      const k = `${sh.sep}|${sh.digits}`;
      (groups.get(k) || groups.set(k, []).get(k)).push({ s, sh });
    }
    const done = [];
    for (const list of groups.values()) {
      const withDec = list.filter((x) => x.sh.dec > 0);
      if (withDec.length < 2 || withDec.length * 2 < list.length) continue; // most of them don't have one
      const widths = new Map();
      withDec.forEach((x) => widths.set(x.sh.dec, (widths.get(x.sh.dec) || 0) + 1));
      const w = [...widths.entries()].sort((a, b) => b[1] - a[1])[0][0];
      for (const x of list) {
        if (x.sh.dec || x.sh.tail || x.sh.sep === '.') continue;
        x.s.read = x.s.label;
        x.s.label = `${x.s.label}.${'0'.repeat(w)}`;
        done.push(x.s);
      }
    }
    return done;
  }
  /** A sheet number's make-up: A-200.00 → A, -, three digits, two decimals. */
  function numShape(no) {
    const m = /^([A-Z]{1,3})([-.]?)(\d{1,4})(?:\.(\d{1,3}))?([A-Z]{0,2})$/i.exec(no || '');
    return m && { pre: m[1].toUpperCase(), sep: m[2], digits: m[3].length, dec: m[4] ? m[4].length : 0, tail: m[5] };
  }
  /** The sheet-number part of a word: "3/A-501" → "A-501". */
  const refPart = (word) => {
    const w = bareWord(word);
    return [w, ...w.split(/[/\\]/)].map(bareWord).find((s) => s && isSheetNo(s)) || '';
  };
  /** The labels to link to: sheet number → page — also without its .00, its dashes or its dots, while that's still one sheet. */
  function sheetIndex(labels) {
    const exact = new Map(), base = new Map(), loose = new Map(), looseBase = new Map();
    // two different numbers that read the same without their dashes, dots or .00 (A-101 and A101): neither; the same
    // number on two sheets: the first, as for the number written in full
    const put = (m, k, i, ek) => {
      const cur = m.get(k);
      if (!cur) m.set(k, { i, ek });
      else if (cur.i !== i && cur.ek !== ek) m.set(k, { i: -1, ek: cur.ek });
    };
    (labels || allLabels()).forEach((lab, i) => {
      const l = sheetNoOf(lab); // "A-200.00 - North Elevation" links as A-200.00
      if (!l) return;
      const ek = sheetKey(l);
      if (!exact.has(ek)) exact.set(ek, i);
      put(base, baseKey(l), i, ek);
      put(loose, looseKey(l), i, ek);
      put(looseBase, looseKey(baseKey(l)), i, ek);
    });
    return {
      size: exact.size,
      // "A-200.00" for A-200.00; "A-200" too (a callout without its .00); "A200", "A200.00"…
      find: (s) => {
        if (exact.has(sheetKey(s))) return exact.get(sheetKey(s));
        for (const [m, k] of [[base, baseKey(s)], [loose, looseKey(s)], [looseBase, looseKey(baseKey(s))]]) {
          const v = m.get(k);
          if (v && v.i >= 0) return v.i;
        }
        return null;
      },
    };
  }
  /** The sheet a word names: "A-501", "3/A-501", "A501", "(A-501)" — "A-501" for A-501.00 too. */
  function targetOf(word, idx) {
    const w = bareWord(word);
    for (const s of [w, ...w.split(/[/\\]/)].map(bareWord)) {
      if (!s || !isSheetNo(s)) continue;
      const t = idx.find(s);
      if (t != null) return t;
    }
    return null;
  }
  /** A callout bubble: the detail number written just above the sheet number goes in the link too. */
  function withBubble(pw, ph, box) {
    if (Math.abs(ph.dir[1]) > 0.1) return box;
    const cx = box.x + box.w / 2;
    for (const q of pw.phrases) {
      if (q === ph || q.tokens.length !== 1 || !/^[A-Z0-9]{1,3}$/i.test(q.text.trim())) continue;
      const b = q.box;
      if (Math.abs(b.x + b.w / 2 - cx) > Math.max(box.w / 2, ph.h)) continue;
      const gap = box.y - (b.y + b.h);
      if (gap < -ph.h * 0.3 || gap > ph.h * 1.2) continue;
      return unionBox(box, padBox(b, ph.h * 0.15));
    }
    return box;
  }
  /** Every reference to another sheet on the drawings — details, sections, callouts, notes, the drawing index — as links
   *  (by the sheet numbers in `labels`, page by page); and the sheet numbers they name that no page has (M-101). */
  function scanRefs(words, labels, opts) {
    const all = !!(opts && opts.all); // every link that's there stays (Auto Sheets' own too)
    const idx = sheetIndex(labels);
    const links = [], missing = [];
    if (!idx.size) return { links, missing };
    // the set's kind of number (a dash and three digits…) and its disciplines' letters: a word like them names a sheet
    const shapes = new Set(), prefixes = new Set();
    for (const l of labels) {
      const sh = numShape(sheetNoOf(l));
      if (!sh) continue;
      shapes.add(`${sh.sep}|${sh.digits}`);
      prefixes.add(sh.pre);
    }
    const kept = state.annots.filter((a) => a.type === 'link' && (all || !a.auto)); // yours stay; Auto Sheets' own are made again
    words.forEach((pw, i) => {
      const taken = [...kept.filter((a) => a.page === i).map((a) => G.rectFrom(a.points[0], a.points[1])), ...sheetLinksOf(state.pages[i])];
      const own = sheetNoOf(labels[i]);
      const mine = [], miss = [];
      for (const ph of pw.phrases) {
        for (const tk of ph.tokens) {
          const t = targetOf(tk.t, idx);
          if (t === i) continue;
          const part = t == null ? refPart(tk.t) : '';
          const sh = part && numShape(part);
          if (t == null && (!sh || !shapes.has(`${sh.sep}|${sh.digits}`) || !(DISCIPLINES[sh.pre] || prefixes.has(sh.pre)) || (own && baseKey(part) === baseKey(own)))) continue;
          const box = withBubble(pw, ph, padBox(tk.box, ph.h * 0.18));
          const c = [box.x + box.w / 2, box.y + box.h / 2];
          if (taken.some((r) => c[0] >= r.x && c[0] <= r.x + r.w && c[1] >= r.y && c[1] <= r.y + r.h)) continue; // a link's already there
          if (t != null) {
            if (mine.some((m) => m.target === t && overlapOf(m.box, box) > 0.5)) continue;
            mine.push({ page: i, box, target: t, text: tk.t });
          } else if (!miss.some((m) => baseKey(m.part) === baseKey(part))) miss.push({ page: i, box, target: null, text: tk.t, part });
        }
      }
      links.push(...mine);
      missing.push(...miss);
    });
    return { links, missing };
  }
  // the disciplines' letters (US National CAD Standard), to group bookmarks
  const DISCIPLINES = {
    G: 'General', H: 'Hazardous Materials', V: 'Survey', B: 'Geotechnical', C: 'Civil', L: 'Landscape', S: 'Structural', A: 'Architectural', I: 'Interiors',
    Q: 'Equipment', F: 'Fire Protection', P: 'Plumbing', D: 'Process', M: 'Mechanical', E: 'Electrical', T: 'Telecommunications', R: 'Resource', X: 'Other Disciplines',
    Z: 'Contractor / Shop Drawings', O: 'Operations', W: 'Distributed Energy', CS: 'General', FP: 'Fire Protection', FA: 'Fire Alarm', AD: 'Architectural Demolition', ID: 'Interiors', LS: 'Life Safety',
    SP: 'Fire Protection', // sprinklers
  };
  /* ---------------- disciplines and floors: the Sheets view, the floor tabs ---------------- */
  // the disciplines in the order sets put them (US National CAD Standard): General, …, Architectural, …, Electrical
  const DISC_ORDER = [...new Set(Object.values(DISCIPLINES))];
  const discRank = (d) => (!d ? 1e4 : DISC_ORDER.includes(d) ? DISC_ORDER.indexOf(d) : 1e3);
  /** A sheet's discipline: a title sheet, cover or drawing list is General; else from its number (A Architectural,
   *  E Electrical, FP Fire Protection, SP sprinklers…). */
  function disciplineOf(no, name) {
    if (/\b(title sheet|cover sheet|drawing (list|index)|sheet (list|index)|(index|list) of drawings)\b/i.test(name || '')) return 'General';
    const m = /^([A-Z]{1,3})[-.]?\d/i.exec(String(no || '').trim());
    if (!m) return '';
    const pre = m[1].toUpperCase();
    return DISCIPLINES[pre] || DISCIPLINES[pre.slice(0, 2)] || DISCIPLINES[pre[0]] || pre;
  }
  const ORDINALS = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
  const nth = (n) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
  /** The floor a sheet shows, from its name: {key, name} — "1st Floor Plans", "FIRST FLOOR ELECTRICAL PLAN" → 1st
   *  Floor; "Level 2" → Level 2 (the same floor as 2nd Floor); Cellar, Mezzanine, Roof, Site…; null when it names none. */
  function floorOf(text) {
    const s = String(text || '').toLowerCase().replace(/[‐-―−]/g, '-').replace(/\s+/g, ' ');
    const fl = '(?:floor|flr|fl\\.?|level|lvl|story|storey)';
    let m;
    if ((m = new RegExp(`\\b(\\d{1,3})(?:st|nd|rd|th)? ?(?:-|–|to|thru|through) ?(\\d{1,3})(?:st|nd|rd|th) ${fl}s?\\b`).exec(s)) && +m[2] > +m[1]) return { key: `F${+m[1]}-${+m[2]}`, name: `${nth(+m[1])}–${nth(+m[2])} Floor` };
    if ((m = new RegExp(`\\b(\\d{1,3})(?:st|nd|rd|th) ${fl}\\b`).exec(s))) return { key: `F${+m[1]}`, name: `${nth(+m[1])} Floor` };
    if ((m = new RegExp(`\\b(${ORDINALS.slice(1).join('|')}) ${fl}\\b`).exec(s))) return { key: `F${ORDINALS.indexOf(m[1])}`, name: `${nth(ORDINALS.indexOf(m[1]))} Floor` };
    if ((m = /\b(?:level|lvl) ?(\d{1,3})\b/.exec(s))) return { key: `F${+m[1]}`, name: `Level ${+m[1]}` };
    if ((m = /\b(?:floor|flr) ?(\d{1,3})\b/.exec(s))) return { key: `F${+m[1]}`, name: `${nth(+m[1])} Floor` };
    if (/\bsub[- ]?cellar\b/.test(s)) return { key: 'SUBCELLAR', name: 'Sub-Cellar' };
    if (/\bcellar\b/.test(s)) return { key: 'CELLAR', name: 'Cellar' };
    if ((m = /\bbasement(?: level)? ?(\d)?\b/.exec(s))) return m[1] ? { key: `B${m[1]}`, name: `Basement ${m[1]}` } : { key: 'B1', name: 'Basement' };
    if (/\b(ground|grade|street) (floor|level)\b/.test(s)) return { key: 'GROUND', name: 'Ground Floor' };
    if (/\bmezz(anine)?\b/.test(s)) return { key: 'MEZZ', name: 'Mezzanine' };
    if (/\bpenthouse\b/.test(s)) return { key: 'PH', name: 'Penthouse' };
    if (/\b(bulkhead|roof)\b/.test(s)) return { key: 'ROOF', name: 'Roof' };
    if (/\battic\b/.test(s)) return { key: 'ATTIC', name: 'Attic' };
    if (/\btypical (floor|level)s?\b/.test(s)) return { key: 'TYP', name: 'Typical Floor' };
    if (/\bsite\b/.test(s)) return { key: 'SITE', name: 'Site' };
    return null;
  }
  /** A floor as you typed it: "1st", "3", "ground", "Cellar" — or your own name for it. */
  function floorFromInput(v) {
    const t = String(v || '').trim();
    if (!t) return null;
    if (/^\d{1,3}$/.test(t)) return { key: `F${+t}`, name: `${nth(+t)} Floor` };
    return floorOf(t) || floorOf(`${t} floor`) || { key: `X:${t.toLowerCase().replace(/\s+/g, ' ')}`, name: t };
  }
  /** Do two floors meet (the same, or one of a range of floors: 2nd–4th has the 3rd)? */
  function floorsMeet(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    const ra = /^F(\d+)(?:-(\d+))?$/.exec(a), rb = /^F(\d+)(?:-(\d+))?$/.exec(b);
    if (!ra || !rb) return false;
    const [a0, a1] = [+ra[1], +(ra[2] || ra[1])], [b0, b1] = [+rb[1], +(rb[2] || rb[1])];
    return a0 <= b1 && b0 <= a1;
  }
  const numCore = (no) => (/^[A-Z]{1,3}[-.]?(\d{1,4})/i.exec(String(no || '')) || [])[1] || '';
  /** Disciplines and floors for sheets ({page, no, name, disc?, floor?}: given ones as they are, the rest worked out).
   *  A sheet whose name says no floor takes the floor of the same number in another discipline (P-101 as A-101). */
  function groupRows(rows) {
    const out = rows.map((r) => {
      const disc = r.disc != null ? r.disc : disciplineOf(r.no, r.name);
      const set = r.floor != null, fl = set ? floorFromInput(r.floor) : floorOf(r.name);
      return { ...r, disc, fl, from: set ? 'set' : fl ? 'name' : '' };
    });
    for (const o of out) {
      if (o.from || !o.no) continue;
      const core = numCore(o.no);
      const pref = (d) => (d === 'Architectural' ? -1 : discRank(d)); // said as the architectural sheet's, first
      const same = out.filter((x) => x !== o && x.from === 'name' && x.disc !== o.disc && core && numCore(x.no) === core).sort((a, b) => pref(a.disc) - pref(b.disc));
      if (same.length && new Set(same.map((x) => x.fl.key)).size === 1) {
        o.fl = same[0].fl;
        o.from = `as ${same[0].no}`;
      }
    }
    return out.map((o) => ({ ...o, floor: o.fl ? o.fl.name : '', fkey: o.fl ? o.fl.key : '' }));
  }
  /** Every sheet's discipline and floor now: as Auto Sheets' record has them (as reviewed), else from its label. */
  let sgCache = null;
  function sheetGroups() {
    const rec = state.sheetIndex, labels = allLabels();
    const key = `${labels.join('\n')}|${rec ? rec.when : ''}|${state.editVersion || 0}`;
    if (sgCache && sgCache.doc === state.doc && sgCache.key === key) return sgCache.list;
    const byPage = new Map(((rec && rec.sheets) || []).map((x) => [x.page, x]));
    const list = groupRows(labels.map((lab, i) => {
      const no = sheetNoOf(lab), r = byPage.get(i);
      const name = no ? lab.slice(no.length).replace(/^\s*[-–—:|]\s*/, '').trim() : lab !== String(i + 1) ? lab : '';
      return { page: i, no, name, disc: r && r.disc != null ? r.disc : null, floor: r && r.floor != null ? r.floor : null };
    }));
    sgCache = { doc: state.doc, key, list };
    return list;
  }
  /** The sheets by discipline (in the set's order of disciplines), or by floor (in the set's own order: its first
   *  sheet of each; none last). */
  function groupByDisc(g) {
    const m = new Map();
    for (const x of g) (m.get(x.disc || '') || m.set(x.disc || '', []).get(x.disc || '')).push(x);
    return [...m.entries()].sort((a, b) => discRank(a[0]) - discRank(b[0]) || a[0].localeCompare(b[0])).map(([k, rows]) => ({ key: k || '-', title: k || 'No discipline', rows }));
  }
  function groupByFloor(g) {
    const m = new Map();
    for (const x of g) (m.get(x.fkey) || m.set(x.fkey, { title: x.floor, rows: [] }).get(x.fkey)).rows.push(x);
    const first = (v) => Math.min(...v.rows.map((r) => r.page));
    return [...m.entries()].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || first(a[1]) - first(b[1])).map(([k, v]) => ({
      key: k || '-', title: k ? v.title : 'No floor', rows: v.rows.sort((p, q) => discRank(p.disc) - discRank(q.disc) || p.page - q.page),
    }));
  }
  /** The sheets of the same floor as a page (the other disciplines' too), for its tabs. */
  function floorMates(i) {
    const g = sheetGroups(), me = g[i];
    if (!me || !me.fkey) return null;
    const list = g.filter((x) => floorsMeet(x.fkey, me.fkey)).sort((a, b) => discRank(a.disc) - discRank(b.disc) || (a.disc || '').localeCompare(b.disc || '') || a.page - b.page);
    return list.length > 1 ? { floor: me.floor, list } : null;
  }
  /** The tabs at the top of a floor plan: the sheets of its floor, one tap to go to another discipline's. */
  function updateFloorTabs() {
    const el = $('#floor-tabs');
    if (!el) return;
    const m = state.floorTabs !== false && state.doc && state.pages.length ? floorMates(state.current) : null;
    if (!m) {
      el.hidden = true;
      el.dataset.sig = '';
      return;
    }
    const sig = `${state.current}|${m.floor}|${m.list.map((x) => `${x.page}:${x.no}:${x.disc}`).join(',')}`;
    el.hidden = false;
    if (el.dataset.sig === sig) return;
    el.dataset.sig = sig;
    el.innerHTML = `<span class="ft-floor" title="The sheets of this floor">${esc(m.floor)}</span><div class="ft-tabs" role="tablist">` +
      m.list.map((x) => `<button type="button" class="ft-tab${x.page === state.current ? ' on' : ''}" role="tab" aria-selected="${x.page === state.current}" data-ft-page="${x.page}" title="${esc(pageLabel(x.page))}"><b>${esc(x.disc || 'Other')}</b><span>${esc(x.no || `Page ${x.page + 1}`)}</span></button>`).join('') +
      '</div><button type="button" class="mini ft-x" data-ft-hide title="Hide the floor tabs (View › Sheets › Floor Tabs shows them)" aria-label="Hide the floor tabs">✕</button>';
    const tabs = el.querySelector('.ft-tabs'), on = el.querySelector('.ft-tab.on');
    if (tabs && on) tabs.scrollLeft = on.offsetLeft - tabs.clientWidth / 2 + on.offsetWidth / 2;
  }
  function setFloorTabs(on) {
    state.floorTabs = !!on;
    store.set('pe:floorTabs', state.floorTabs);
    updateFloorTabs();
    updateToggleButtons();
    toast(on ? 'Floor tabs: on a floor plan, the other disciplines\' sheets of the same floor — one tap goes there, at the same spot' : 'Floor tabs hidden — View › Sheets › Floor Tabs shows them again', 4000);
  }
  /** Another sheet at the same zoom, showing the same part of it: the same spot of the same floor, in another
   *  discipline. */
  function switchSheetKeepView(t) {
    const a = state.pages[state.current], b = state.pages[t];
    if (!a || !b || t === state.current) return;
    const s = state.scale, clamp = (v) => Math.max(0, Math.min(1, v));
    const fx = clamp((viewer.scrollLeft + viewer.clientWidth / 2 - a.el.offsetLeft) / (a.vp.width * s));
    const fy = clamp((viewer.scrollTop + viewer.clientHeight / 2 - a.el.offsetTop) / (a.vp.height * s));
    setCurrent(t); // single page view: this one shows
    if (state.zoomMode && (b.vp.width !== a.vp.width || b.vp.height !== a.vp.height)) setZoom(state.zoomMode, null, true);
    viewer.scrollLeft = b.el.offsetLeft + fx * b.vp.width * state.scale - viewer.clientWidth / 2;
    viewer.scrollTop = b.el.offsetTop + fy * b.vp.height * state.scale - viewer.clientHeight / 2;
    setCurrent(t);
  }
  /** The Sheets panel: the sheets by discipline (or by floor); one tap goes to a sheet. */
  let shBy = store.get('pe:sheetsBy', 'disc') === 'floor' ? 'floor' : 'disc';
  const shOpen = new Map();
  function renderSheetsPanel() {
    const box = $('#sh-list');
    if (!box) return;
    $$('[data-sh-by]').forEach((b) => b.classList.toggle('on', b.dataset.shBy === shBy));
    if (box.closest('.tab-body').hidden) return;
    if (!state.doc) return (box.innerHTML = '<p class="muted small sh-empty">Open a drawing set: its sheets show here by discipline.</p>');
    const g = sheetGroups();
    if (!g.some((x) => x.no)) {
      box.innerHTML = '<div class="sh-empty"><b>No sheet numbers yet</b><p class="muted small"><b>Auto Sheets</b> reads each sheet\'s number and name from its title block. Then the sheets show here by discipline (A Architectural, E Electrical…) and by floor.</p><button type="button" class="btn small" data-action="auto-sheets">Auto Sheets…</button></div>';
      return;
    }
    let h = '';
    for (const grp of shBy === 'floor' ? groupByFloor(g) : groupByDisc(g)) {
      const k = `${shBy}:${grp.key}`, closed = shOpen.get(k) === false;
      h += `<div class="sh-group" data-sh-grp="${esc(grp.key)}" role="button" aria-expanded="${!closed}"><span class="bm-tw">${closed ? '▸' : '▾'}</span><b>${esc(grp.title)}</b><span class="muted">${grp.rows.length}</span></div>`;
      if (closed) continue;
      for (const x of grp.rows) {
        const tag = shBy === 'floor' ? x.disc : x.floor;
        // its whole number and name (the name on as many lines as it takes), its floor or discipline after it
        h += `<div class="sh-row${x.page === state.current ? ' cur' : ''}" data-sh-page="${x.page}" title="${esc(pageLabel(x.page))}"><span class="sh-no">${esc(x.no || `Page ${x.page + 1}`)}</span><span class="sh-txt"><span class="sh-name">${esc(x.name)}</span>${tag ? ` <span class="sh-tag">${esc(tag)}</span>` : ''}</span></div>`;
      }
    }
    box.innerHTML = h;
  }
  /** The sheets' disciplines or floors changed (labels, the record): the panel and the tabs follow. */
  function sheetsChanged() {
    schedVer++;
    renderSheetsPanel();
    updateFloorTabs();
  }
  /** One bookmark per sheet named like its label, "A-101 - First Floor Plan" (or grouped by discipline). */
  function sheetBookmarks(sheets, group) {
    const noOf = (s) => s.label || sheetNoOf(pageLabel(s.page)) || (pageLabel(s.page) !== String(s.page + 1) ? pageLabel(s.page) : '');
    const mark = (s) => ({ title: withTitle(noOf(s), s.title) || `Page ${s.page + 1}`, page: s.page });
    if (!group) return sheets.map(mark);
    const out = [], groups = new Map();
    for (const s of sheets) {
      const no = sheetNoOf(noOf(s));
      const pre = no ? (/^[A-Z]+/i.exec(no) || [''])[0].toUpperCase() : '';
      // its discipline as reviewed (else from its number)
      const name = s.disc != null ? s.disc : pre ? DISCIPLINES[pre] || DISCIPLINES[pre[0]] || pre : '';
      if (!name) {
        out.push(mark(s));
        continue;
      }
      let g = groups.get(name);
      if (!g) {
        g = { title: name, page: s.page, items: [] };
        groups.set(name, g);
        out.push(g);
      }
      g.items.push(mark(s));
    }
    return out;
  }
  let autoBusy = false;
  /** The page labels, bookmarks and links as confirmed in the review — one undo step. `links`: the ones to make. */
  function applySheets(sheets, opts, links) {
    pushUndo();
    const res = { labels: 0, bookmarks: 0, links: 0 };
    if (opts.labels) {
      const labels = allLabels();
      for (const s of sheets) {
        labels[s.page] = sheetLabelOf(s, opts.format) || String(s.page + 1); // A-101 - First Floor Plan
        if (s.label) res.labels++;
      }
      state.pageLabels = labels.every((l, i) => l === String(i + 1)) ? null : labels;
      state.labelsEdited = true;
    }
    if (opts.bookmarks) {
      state.bookmarks = sheetBookmarks(sheets, opts.group);
      state.bookmarksEdited = true;
      state.bmSel = null;
      res.bookmarks = sheets.length;
    }
    // links: Auto Sheets' own made again as confirmed (the ones you drew, moved or aimed stay)
    const pages = new Set();
    if (opts.links) {
      for (const a of state.annots) if (a.type === 'link' && a.auto) pages.add(a.page);
      state.annots = state.annots.filter((a) => !(a.type === 'link' && a.auto));
      for (const l of links) {
        const a = linkMarkup(l.page, l.box, l.target, l.text);
        if (l.mine) delete a.auto; // aimed (or linked) by you in the review: yours
        state.annots.push(a);
        pages.add(l.page);
        res.links++;
      }
    }
    if (state.sel && !selected()) state.sel = null;
    docMetaChanged();
    refreshPageLabels();
    changed([...pages]);
    updateLinkBack();
    return res;
  }
  /** One click: every title block and every reference read — then the review, to check and fix it all before anything changes. */
  async function autoSheets() {
    if (!state.doc) return toast('Open a PDF first');
    if (asr.open && asr.doc === state.doc) return showReview(); // still being reviewed
    if (autoBusy) return;
    autoBusy = true;
    try {
      toast('Auto Sheets: reading the title blocks…', 8000);
      const found = await findSheets((k, n) => toast(`Auto Sheets: reading sheet ${k + 1} of ${n}…`, 8000));
      if (!found.words.some((pw) => pw.phrases.length)) {
        toast('Auto Sheets: these sheets have no text to read (scans, or lettering drawn as lines) — set the labels in Labels… › Page by page', 9000);
        return;
      }
      await Promise.all(state.pages.map((_, i) => extLinksOf(i))); // links already in the PDF stay: none made on top of them
      $('#toast').hidden = true;
      openReview(found);
    } finally {
      autoBusy = false;
    }
  }
  const reviewSheets = () => autoSheets();

  /* ---------------- Auto Sheets' review: the index and the links, checked and fixed before they're applied ---------------- */
  const asr = { open: false, rows: [], links: [], missing: [], keep: new Map(), aim: new Map() };
  const rowName = (r) => withTitle(r.no, r.name) || `Page ${r.page + 1}`;
  const linkKey = (l) => `${l.page}:${Math.round(l.box.x)}:${Math.round(l.box.y)}:${l.text}`;
  function openReview(found) {
    const pr = autoPrefs();
    const tc = pr.titleCase !== false;
    const prevByPage = new Map(((state.sheetIndex && state.sheetIndex.sheets) || []).map((x) => [x.page, x]));
    const rows = found.sheets.map((s) => {
      const was = pageLabel(s.page), wasNo = sheetNoOf(was);
      // no number read on it: it keeps what its label has (the number and the name)
      const no = s.label || wasNo || (was !== String(s.page + 1) && !wasNo ? was : '');
      const name = s.label ? (tc ? titleCase(s.raw) : s.raw) : wasNo ? was.slice(wasNo.length).replace(/^\s*[-–—:|]\s*/, '').trim() : '';
      const noText = !(found.words[s.page] && found.words[s.page].phrases.length); // a scan, or lettering drawn as lines
      // the discipline or floor you set last time (the same sheet: its page and number) stays yours
      const prev = prevByPage.get(s.page), same = !!(prev && prev.no && no && baseKey(prev.no) === baseKey(no));
      const mine = (f) => same && (prev.flags || []).includes(f);
      return {
        page: s.page, no, det: s.label, name, raw: s.raw, read: s.read || '', found: !!s.label, noText, was, numBox: s.numBox, titleBox: s.titleBox, edited: false,
        ...(mine('disc') ? { disc: prev.disc || '', discEdited: true } : {}), ...(mine('floor') ? { floor: prev.floor || '', floorEdited: true } : {}),
      };
    });
    Object.assign(asr, {
      open: true, doc: state.doc, found, rows, tab: 'index', dirty: false, stale: false,
      opts: { labels: true, bookmarks: true, links: true, group: !!pr.group, format: pr.format === 'number' ? 'number' : 'both', titleCase: tc },
      keep: new Map(), aim: new Map(), // links taken out, and links aimed elsewhere (by where they are)
    });
    refreshReviewLinks();
    renderReview();
    $('#as-review').hidden = false;
    $('#asr-back').hidden = true;
  }
  /** The links, from the sheet numbers as they are in the review now. */
  function refreshReviewLinks() {
    const r = scanRefs(asr.found.words, asr.rows.map((x) => x.no));
    asr.links = r.links.map((l) => ({ ...l, key: linkKey(l) }));
    asr.missing = r.missing.map((l) => ({ ...l, key: linkKey(l) }));
    // what you left out last time stays left out (tick it to make it after all)
    for (const l of asr.links) if (!asr.keep.has(l.key) && leftBefore(l)) asr.keep.set(l.key, false);
    asr.stale = false;
  }
  const linkOn = (l) => asr.keep.get(l.key) !== false;
  const linkTo = (l) => (asr.aim.has(l.key) ? asr.aim.get(l.key) : l.target);
  /** The review's sheets with their disciplines and floors: as you set them, else worked out from the numbers and names. */
  const reviewDiscRows = () => groupRows(asr.rows.map((r) => ({ page: r.page, no: r.no, name: r.name, disc: r.discEdited ? r.disc : null, floor: r.floorEdited ? r.floor : null })));
  function reviewCounts() {
    const n = asr.rows.length;
    const nd = $('#asr-n-disc');
    if (nd) nd.textContent = new Set(reviewDiscRows().map((x) => x.disc).filter(Boolean)).size;
    const links = asr.links.filter(linkOn).length + asr.missing.filter((l) => linkTo(l) != null).length;
    $('#asr-n-index').textContent = n;
    $('#asr-n-links').textContent = asr.opts.links ? links : '–';
    $('#asr-sum').textContent = `${n} sheet${n > 1 ? 's' : ''} · ${asr.rows.filter((r) => r.no).length} numbered · ${asr.opts.links ? `${links} link${links === 1 ? '' : 's'}` : 'links as they are'}`;
  }
  function renderReview() {
    if (asr.tab === 'links' && asr.stale) refreshReviewLinks();
    $$('#as-review [data-asr-tab]').forEach((b) => b.classList.toggle('on', b.dataset.asrTab === asr.tab));
    const body = $('#asr-body');
    body.innerHTML = asr.tab === 'index' ? reviewIndexHTML() : asr.tab === 'disc' ? reviewDiscHTML() : reviewLinksHTML();
    if (asr.tab === 'index') updateIndexOut();
    reviewCounts();
    hookCrops(body);
  }
  function reviewDiscHTML() {
    const g = reviewDiscRows(), by = asr.dsort || 'disc';
    const discs = new Set(g.map((x) => x.disc).filter(Boolean)), floors = new Set(g.map((x) => x.fkey).filter(Boolean));
    const seg = (v, t) => `<button type="button" data-asr-dsort="${v}" class="${by === v ? 'on' : ''}">${t}</button>`;
    let h = '<div class="asr-intro"><p>Each sheet\'s <b>discipline</b>, from its number (A Architectural, E Electrical, P Plumbing…), and the <b>floor</b> it shows, from its name. ' +
      'On the drawing, the sheets of the same floor get tabs at the top, to go from one discipline to another at the same spot. Fix any that aren\'t right: type a discipline or a floor, or pick one. Bookmarks grouped by discipline go by these too.</p>' +
      `<div class="asr-opts"><span class="muted small">Sort</span><span class="cmp-seg asr-dseg">${seg('disc', 'By discipline')}${seg('floor', 'By floor')}${seg('page', 'Page order')}</span><span class="muted small">${discs.size} discipline${discs.size === 1 ? '' : 's'} · ${floors.size} floor${floors.size === 1 ? '' : 's'}</span></div></div>`;
    h += `<datalist id="asr-dl-disc">${[...new Set([...discs, ...DISC_ORDER])].map((d) => `<option value="${esc(d)}"></option>`).join('')}</datalist>`;
    h += `<datalist id="asr-dl-floor">${[...new Set([...g.filter((x) => x.floor).map((x) => x.floor), 'Cellar', 'Basement', 'Ground Floor', '1st Floor', '2nd Floor', '3rd Floor', 'Mezzanine', 'Roof', 'Site'])].map((f) => `<option value="${esc(f)}"></option>`).join('')}</datalist>`;
    const groups = by === 'floor' ? groupByFloor(g) : by === 'disc' ? groupByDisc(g) : [{ key: 'all', title: '', rows: g }];
    h += '<div class="asr-rows">';
    for (const grp of groups) {
      if (grp.title) h += `<div class="asr-group" data-asr-dgrp="${esc(grp.key)}">${esc(grp.title)} <span class="muted">· ${grp.rows.length} sheet${grp.rows.length === 1 ? '' : 's'}</span></div>`;
      for (const x of grp.rows) {
        const note = x.from.startsWith('as ') ? `Floor as ${esc(x.from.slice(3))}: its name says none, the same number in another discipline does` : '';
        h += `<div class="asr-drow" data-asr-drow="${x.page}"><div class="asr-pg">Page ${x.page + 1}</div><div class="asr-dsheet"><b>${esc(x.no || '—')}</b> ${esc(x.name)}</div>` +
          `<label class="asr-dfield disc"><span>Discipline</span><input type="text" list="asr-dl-disc" data-asr-disc="${x.page}" value="${esc(x.disc)}" placeholder="none" autocomplete="off" autocapitalize="words" aria-label="Page ${x.page + 1}: discipline" /></label>` +
          `<label class="asr-dfield floor"><span>Floor</span><input type="text" list="asr-dl-floor" data-asr-floor="${x.page}" value="${esc(x.floor)}" placeholder="none" autocomplete="off" autocapitalize="words" aria-label="Page ${x.page + 1}: floor" /></label>` +
          `<div class="asr-dnote muted small">${note}</div></div>`;
      }
    }
    return h + '</div>';
  }
  /** The review drawn again where you are in it (a discipline or floor fixed: it's sorted again). */
  function renderReviewKeep() {
    const body = $('#asr-body'), st = body.scrollTop;
    renderReview();
    body.scrollTop = st;
  }
  const chkHTML = (k, on, text) => `<label class="check"><input type="checkbox" data-asr-o="${k}"${on ? ' checked' : ''} /> ${text}</label>`;
  function reviewIndexHTML() {
    const o = asr.opts;
    const fixed = asr.rows.filter((r) => r.read && r.no !== r.read && r.no.startsWith(r.read));
    let h = `<div class="asr-intro"><p>Read from each sheet's title block: <b>${asr.found.numbered} of ${asr.rows.length}</b> sheet${asr.rows.length > 1 ? 's' : ''} had a number. ` +
      'Check each number and name against the picture of what was read, and fix anything. Nothing changes until you <b>Apply</b>: then the page labels and bookmarks are made from them, and the links go by these numbers.</p>' +
      (fixed.length ? `<p class="as-fixed small">${fixed.map((r) => `<b>${esc(r.read)}</b> → <b>${esc(r.no)}</b>`).join(', ')}: written without ${esc(fixed[0].no.slice(fixed[0].read.length))} on the drawing — given it to match the other sheets.</p>` : '') +
      `<div class="asr-opts">${chkHTML('labels', o.labels, 'Page labels:')}<select data-asr-o="format" aria-label="How the page labels read"><option value="both"${o.format !== 'number' ? ' selected' : ''}>number - name</option><option value="number"${o.format === 'number' ? ' selected' : ''}>number only</option></select>` +
      `${chkHTML('bookmarks', o.bookmarks, 'Bookmarks: number - name (in place of the ones there are)')}${chkHTML('group', o.group, 'grouped by discipline')}${chkHTML('tc', o.titleCase, 'Names in Title Case')}</div></div>`;
    h += '<div class="asr-head"><span>Page</span><span>Sheet number — as read, and yours</span><span>Name — as read, and yours</span></div><div class="asr-rows">';
    for (const r of asr.rows) {
      h += `<div class="asr-row${r.found ? '' : ' none'}" data-asr-row="${r.page}"><div class="asr-pg">Page ${r.page + 1}</div>` +
        `<div class="asr-cell no">${cropHTML(r.page, r.numBox, 'no')}<input type="text" data-asr-no="${r.page}" value="${esc(r.no)}" placeholder="none" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Page ${r.page + 1}: sheet number"${r.read && r.no !== r.read ? ` class="fixed" title="${esc(`${r.read} on the drawing`)}"` : ''} /></div>` +
        `<div class="asr-cell name">${cropHTML(r.page, r.titleBox, 'name')}<input type="text" data-asr-name="${r.page}" value="${esc(r.name)}" placeholder="none" autocomplete="off" aria-label="Page ${r.page + 1}: name" /></div>` +
        `<div class="asr-out" data-asr-out="${r.page}"></div></div>`;
    }
    return h + '</div>';
  }
  /** Each sheet: how its label and bookmark will read — and what doesn't look right. */
  function updateIndexOut() {
    const o = asr.opts;
    const same = new Map();
    for (const r of asr.rows) if (r.no) (same.get(baseKey(r.no)) || same.set(baseKey(r.no), []).get(baseKey(r.no))).push(r.page + 1);
    for (const r of asr.rows) {
      const el = $(`#asr-body [data-asr-out="${r.page}"]`);
      if (!el) continue;
      const lab = sheetLabelOf({ label: r.no, title: r.name }, o.format) || String(r.page + 1);
      const bm = withTitle(r.no || sheetNoOf(r.was) || (r.was !== String(r.page + 1) ? r.was : ''), r.name) || `Page ${r.page + 1}`;
      const parts = [];
      if (o.labels && o.bookmarks && lab === bm) parts.push(`<span class="muted">Label and bookmark:</span> <b>${esc(lab)}</b>`);
      else {
        if (o.labels) parts.push(`<span class="muted">Label:</span> <b>${esc(lab)}</b>`);
        if (o.bookmarks) parts.push(`<span class="muted">Bookmark:</span> <b>${esc(bm)}</b>`);
      }
      if (o.labels && r.was !== lab) parts.push(`<span class="asr-was">now labeled ${esc(r.was)}</span>`);
      const flags = [];
      if (!r.no) flags.push('<span class="asr-flag">No number read on its title block: type it, or leave it empty for the page number</span>');
      const dup = r.no ? (same.get(baseKey(r.no)) || []).filter((p) => p !== r.page + 1) : [];
      if (dup.length) flags.push(`<span class="asr-flag bad">The same number as page ${dup.join(', ')}</span>`);
      if (r.found && !r.name) flags.push('<span class="asr-flag">No name read: type it if it has one</span>');
      el.innerHTML = parts.join(' · ') + (flags.length ? `<div class="asr-flags">${flags.join(' ')}</div>` : '');
    }
  }
  function reviewLinksHTML() {
    const o = asr.opts;
    const sheetOpts = (sel, none) => (none ? `<option value=""${sel == null ? ' selected' : ''}>— not linked —</option>` : '') +
      asr.rows.map((r) => `<option value="${r.page}"${sel === r.page ? ' selected' : ''}>${esc(rowName(r))}</option>`).join('');
    const nWas = asr.links.filter((l) => leftBefore(l)).length;
    let h = '<div class="asr-intro"><p>Every place the drawings name another sheet of this set. Check each goes to the right sheet: the picture is the spot on the drawing (<b>👁 Show</b> takes you there). ' +
      'Untick one to leave it out, or pick another sheet. They go by the sheet numbers on the Index tab.</p>' +
      `<div class="asr-opts">${chkHTML('links', o.links, 'Make the links')}<span class="muted small">${asr.links.length} found${nWas ? ` · ${nWas} left out last time, unticked` : ''}${asr.missing.length ? ` · ${asr.missing.length} sheet number${asr.missing.length > 1 ? 's' : ''} not in this set` : ''}</span>` +
      (asr.links.length ? '<button type="button" class="btn small" data-asr="all-on">Tick all</button><button type="button" class="btn small" data-asr="all-off">Untick all</button>' : '') + '</div></div>';
    if (!o.links) return h + '<p class="muted asr-off">The links are left as they are.</p>';
    const by = new Map();
    for (const l of asr.links) (by.get(l.page) || by.set(l.page, []).get(l.page)).push(l);
    const row = (l, miss) => {
      const to = linkTo(l), on = miss ? to != null : linkOn(l);
      // left out last time (checked in the Index Report as not a link, or not): it says so
      const lo = miss ? null : leftBefore(l), txt = `<span class="asr-txt">${esc(l.text)}</span>`;
      return `<div class="asr-link${on ? '' : ' off'}${miss ? ' miss' : ''}" data-asr-link="${esc(l.key)}">` +
        (miss ? `<span class="asr-pgtag">${esc(rowName(asr.rows[l.page]))}${checkOf(state.sheetIndex, l.part) ? '<span class="asr-ck" title="Checked in the Index Report: not in this set">✓ Checked</span>' : ''}</span>` : `<input type="checkbox" data-asr-keep="${esc(l.key)}"${on ? ' checked' : ''} aria-label="Make this link" />`) +
        cropHTML(l.page, l.box, 'link') +
        (lo ? `<span class="asr-txtc">${txt}<span class="asr-ck${lo.checked ? '' : ' was'}" title="${lo.checked ? 'Checked in the Index Report: not a link' : 'Unticked the last time Auto Sheets ran'}">${lo.checked ? '✓ Checked: left out' : 'Left out last time'}</span></span>` : txt) + '<span class="asr-arrow">→</span>' +
        `<select data-asr-to="${esc(l.key)}" aria-label="Goes to">${sheetOpts(to, miss)}</select>` +
        `<button type="button" class="btn small" data-asr-show="${esc(l.key)}" title="See it on the drawing">👁 Show</button></div>`;
    };
    h += '<div class="asr-links">';
    for (const [pg, list] of [...by.entries()].sort((a, b) => a[0] - b[0])) {
      h += `<div class="asr-group">On <b>${esc(rowName(asr.rows[pg]))}</b> <span class="muted">· page ${pg + 1} · ${list.length} link${list.length > 1 ? 's' : ''}</span></div>`;
      h += list.map((l) => row(l, false)).join('');
    }
    if (!asr.links.length) h += '<p class="muted">No references to other sheets of this set were found.</p>';
    if (asr.missing.length) {
      h += `<div class="asr-group">Not in this set <span class="muted">· sheet numbers the drawings name that no page has — pick a sheet to link one anyway</span></div>`;
      h += asr.missing.map((l) => row(l, true)).join('');
    }
    return h + '</div>';
  }

  /* pictures of what was read: a title block's number and name, a callout — drawn as they scroll into view */
  function cropHTML(page, box, kind) {
    if (!box) return `<span class="asr-crop none ${kind}" title="Nothing was read here"></span>`;
    return `<canvas class="asr-crop ${kind}" data-crop="${page}|${box.x}|${box.y}|${box.w}|${box.h}|${kind}" aria-hidden="true"></canvas>`;
  }
  const snapCache = new Map(); // page → the sheet drawn once (the last two kept)
  let cropIO = null, cropQueue = Promise.resolve();
  function hookCrops(root) {
    if (cropIO) cropIO.disconnect();
    if (!('IntersectionObserver' in window)) {
      root.querySelectorAll('canvas[data-crop]').forEach((c) => (cropQueue = cropQueue.then(() => drawCrop(c)).catch(() => {})));
      return;
    }
    cropIO = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        cropIO.unobserve(en.target);
        cropQueue = cropQueue.then(() => drawCrop(en.target)).catch(() => {});
      }
    }, { root: $('#asr-body'), rootMargin: '300px' });
    root.querySelectorAll('canvas[data-crop]').forEach((c) => cropIO.observe(c));
  }
  async function pageSnap(i) {
    if (snapCache.has(i)) return snapCache.get(i);
    const pg = state.pages[i];
    const s = Math.min(2, Math.sqrt(12e6 / (pg.vp.width * pg.vp.height)));
    const vp = pg.pdfPage.getViewport({ scale: s });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width);
    c.height = Math.floor(vp.height);
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    await pg.pdfPage.render(renderParams(g, vp)).promise;
    const snap = { c, s };
    snapCache.set(i, snap);
    while (snapCache.size > 2) {
      const k = snapCache.keys().next().value;
      snapCache.get(k).c.width = 0; // let the memory go (iPad)
      snapCache.delete(k);
    }
    return snap;
  }
  async function drawCrop(el) {
    if (!el.isConnected) return;
    const [page, x, y, w, h, kind, ...mk] = el.dataset.crop.split('|');
    const i = +page, box = { x: +x, y: +y, w: +w, h: +h }, pg = state.pages[i];
    if (!pg) return;
    const pad = kind === 'block' || kind === 'ref' ? 0 : kind === 'link' ? Math.max(10, Math.max(box.w, box.h) * 0.4) : Math.max(3, box.h * 0.2);
    const r = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad) };
    r.w = Math.max(1, Math.min(pg.vp.width, box.x + box.w + pad) - r.x);
    r.h = Math.max(1, Math.min(pg.vp.height, box.y + box.h + pad) - r.y);
    // the same size for each kind (the rows line up); the spot fitted in it
    const cssW = el.clientWidth || (kind === 'link' ? 130 : kind === 'no' ? 100 : kind === 'block' || kind === 'ref' ? 420 : 170), cssH = el.clientHeight || (kind === 'link' ? 60 : kind === 'block' ? 180 : kind === 'ref' ? 120 : 34);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = Math.round(cssW * dpr);
    el.height = Math.round(cssH * dpr);
    const snap = await pageSnap(i);
    if (!el.isConnected) return;
    const g = el.getContext('2d');
    const k = Math.min(el.width / r.w, el.height / r.h);
    const dw = r.w * k, dh = r.h * k, dx = (el.width - dw) / 2, dy = (el.height - dh) / 2;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, el.width, el.height);
    g.drawImage(snap.c, r.x * snap.s, r.y * snap.s, r.w * snap.s, r.h * snap.s, dx, dy, dw, dh);
    // the spot: the link's box — or, in a wider picture (the note it's in), the reference
    const mark = kind === 'link' ? box : mk.length === 4 ? { x: +mk[0], y: +mk[1], w: +mk[2], h: +mk[3] } : null;
    if (mark) {
      g.strokeStyle = kind === 'ref' ? '#ff6d00' : '#1565c0';
      g.lineWidth = (kind === 'ref' ? 2 : 1.5) * dpr;
      g.strokeRect(dx + (mark.x - r.x) * k, dy + (mark.y - r.y) * k, mark.w * k, mark.h * k);
    }
    el.classList.add('done');
  }

  /* see a link's spot on the drawing, then come back to the review */
  function flashSpot(i, box) {
    $$('.l-flash').forEach((g) => (g.innerHTML = ''));
    const pg = state.pages[i];
    const boxes = (Array.isArray(box) ? box : [box]).filter(Boolean);
    if (!pg || !pg.svg || !boxes.length) return;
    let g = pg.svg.querySelector('.l-flash');
    if (!g) {
      g = svgEl('g', { class: 'l-flash' });
      pg.svg.append(g);
    }
    const p = 4;
    g.innerHTML = boxes.map((b) => `<rect class="asr-spot" x="${b.x - p}" y="${b.y - p}" width="${b.w + p * 2}" height="${b.h + p * 2}" rx="3" fill="#ff9800" fill-opacity="0.2" stroke="#ff6d00" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`).join('');
  }
  function showOnDrawing(key) {
    const l = asr.links.find((x) => x.key === key) || asr.missing.find((x) => x.key === key);
    const pg = l && state.pages[l.page];
    if (!pg) return;
    $('#as-review').hidden = true;
    $('#asr-back').hidden = false;
    if (state.viewMode === 'single') goToPage(l.page, true);
    else setCurrent(l.page);
    // big enough to read the callout
    setZoom(Math.min(4, Math.max(state.scale, Math.min(viewer.clientWidth / (l.box.w * 10), viewer.clientHeight / (l.box.h * 10)))), null, true);
    viewer.scrollLeft = pg.el.offsetLeft + (l.box.x + l.box.w / 2) * state.scale - viewer.clientWidth / 2;
    viewer.scrollTop = pg.el.offsetTop + (l.box.y + l.box.h / 2) * state.scale - viewer.clientHeight / 2;
    setCurrent(l.page);
    flashSpot(l.page, l.box);
  }
  function showReview() {
    if (!asr.open) return;
    if (asr.doc !== state.doc) return closeReview(); // another drawing now
    $$('.l-flash').forEach((g) => (g.innerHTML = ''));
    $('#asr-back').hidden = true;
    $('#as-review').hidden = false;
  }
  function closeReview() {
    asr.open = false;
    $('#as-review').hidden = true;
    $('#asr-back').hidden = true;
    $$('.l-flash').forEach((g) => (g.innerHTML = ''));
    if (cropIO) cropIO.disconnect();
    for (const v of snapCache.values()) v.c.width = 0;
    snapCache.clear();
    $('#asr-body').innerHTML = '';
  }
  function cancelReview() {
    if (asr.dirty && !confirm('Leave the review? Nothing has been changed yet, and what you fixed here goes.')) return;
    closeReview();
    toast('Auto Sheets: nothing changed', 2500);
  }
  function applySheetsReview() {
    if (asr.doc !== state.doc) {
      closeReview();
      return toast('The drawing changed since — run Auto Sheets again');
    }
    if (asr.stale) refreshReviewLinks();
    const o = asr.opts;
    const dg = reviewDiscRows();
    const sheets = asr.rows.map((r, k) => ({ page: r.page, label: r.no.trim().slice(0, 60), title: r.name.trim().slice(0, 120), disc: dg[k].disc }));
    const links = [];
    for (const l of asr.links) {
      const t = linkTo(l);
      if (linkOn(l) && t != null && t !== l.page && state.pages[t]) links.push({ ...l, target: t, mine: asr.aim.has(l.key) && t !== l.target });
    }
    for (const l of asr.missing) {
      const t = linkTo(l);
      if (t != null && t !== l.page && state.pages[t]) links.push({ ...l, target: t, mine: true });
    }
    const res = applySheets(sheets, o, links);
    recordSheetIndex(links); // the record (in the same undo step)
    sheetsChanged(); // the Sheets panel and the floor tabs: the disciplines and floors as reviewed
    store.set('pe:autoSheets', { format: o.format, titleCase: o.titleCase, group: o.group }); // the next one names them the same way
    closeReview();
    const pl = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
    toastAction(`Auto Sheets applied: ${o.labels ? pl(res.labels, 'page label') : 'labels as they were'} · ${o.bookmarks ? pl(res.bookmarks, 'bookmark') : 'bookmarks as they were'} · ${o.links ? `${pl(res.links, 'link')} to sheets` : 'links as they were'} — Undo puts it all back`, 'Index Report', () => openSheetReport(), 9000);
  }
  /** What Auto Sheets indexed, as applied: kept with the drawing and in the PDF (View › Sheets › Index Report). */
  function recordSheetIndex(links) {
    const o = asr.opts;
    const was = state.sheetIndex, idxNow = sheetIndex(allLabels());
    const rb = (b) => (b ? { x: r2(b.x), y: r2(b.y), w: r2(b.w), h: r2(b.h) } : undefined);
    const same = new Map(); // a number → the pages that have it
    for (const r of asr.rows) if (r.no) (same.get(baseKey(r.no)) || same.set(baseKey(r.no), []).get(baseKey(r.no))).push(r.page);
    const dg = reviewDiscRows();
    const sheets = asr.rows.map((r, k) => {
      const flags = [];
      if (!r.found) flags.push('none');
      if (!r.found && r.noText) flags.push('notext'); // nothing to read: a scan, or lettering drawn as lines
      if (!r.found && r.no) flags.push('typed'); // numbered by hand in the review
      if (r.found && !r.raw) flags.push('noname');
      if (r.read && r.no !== r.read && r.no.startsWith(r.read)) flags.push('decimals');
      else if (r.found && r.no !== r.det) flags.push('number');
      if (r.found && r.edited) flags.push('name');
      if (r.discEdited) flags.push('disc');
      if (r.floorEdited) flags.push('floor');
      const dup = r.no ? (same.get(baseKey(r.no)) || []).filter((p) => p !== r.page) : [];
      if (dup.length) flags.push('same');
      return {
        page: r.page, no: r.no, name: r.name, label: o.labels ? sheetLabelOf({ label: r.no, title: r.name }, o.format) || String(r.page + 1) : pageLabel(r.page),
        read: r.found ? r.read || r.det : '', readName: r.raw || '', flags, disc: dg[k].disc, floor: dg[k].floor, ...(dup.length ? { same: dup } : {}),
        ...(r.numBox ? { box: rb(r.numBox) } : {}), ...(r.titleBox ? { tbox: rb(r.titleBox) } : {}),
      };
    });
    if (state.sheetIndex) {
      const p = state.sheetIndex;
      state.sheetRuns = [...(state.sheetRuns || []), { when: p.when, by: p.by, sheets: p.sheets.length, numbered: p.sheets.filter((x) => x.no).length, links: p.links.length }].slice(-30);
    }
    state.sheetIndex = {
      v: 1, when: new Date().toISOString(), by: state.author || '', file: state.fileName || '',
      opts: { labels: o.labels, format: o.format, bookmarks: o.bookmarks, group: o.group, titleCase: o.titleCase, links: o.links },
      sheets,
      links: o.links ? links.map((l) => ({ page: l.page, text: l.text, to: l.target, by: l.mine ? 'you' : 'auto' })) : [],
      left: o.links ? asr.links.filter((l) => !linkOn(l)).map((l) => {
        const w = ((was && was.left) || []).find((x) => sameSpot(x, l)); // checked as not a link: still
        return { page: l.page, text: l.text, to: l.target, box: rb(l.box), ...(w && w.checked ? { checked: w.checked } : {}) };
      }) : [],
      unlinked: o.links ? asr.missing.filter((l) => linkTo(l) == null).map((l) => ({ page: l.page, text: l.text, part: l.part, box: rb(l.box) })) : [],
      // the numbers checked in the report as not in this set stay checked — until a sheet has that number
      notInSet: ((was && was.notInSet) || []).filter((c) => idxNow.find(c.no) == null),
    };
    persist();
  }
  /** Where the title block keeps its number and name on this page: where the other sheets have theirs (else bottom right). */
  function titleBlockArea(page) {
    const rec = state.sheetIndex, pg = state.pages[page];
    const W = pg.vp.width, H = pg.vp.height;
    const rel = [];
    for (const x of (rec && rec.sheets) || []) {
      const p2 = state.pages[x.page];
      if (!x.box || !p2) continue;
      const b = x.tbox ? unionBox(x.box, x.tbox) : x.box;
      rel.push([b.x / p2.vp.width, b.y / p2.vp.height, (b.x + b.w) / p2.vp.width, (b.y + b.h) / p2.vp.height]);
    }
    if (!rel.length) return { x: W * 0.6, y: H * 0.6, w: W * 0.4, h: H * 0.4 };
    const m = [0, 1, 2, 3].map((k) => median(rel.map((v) => v[k])));
    const padX = W * 0.04, padY = H * 0.05;
    const x0 = Math.max(0, m[0] * W - padX), y0 = Math.max(0, m[1] * H - padY), x1 = Math.min(W, m[2] * W + padX), y1 = Math.min(H, m[3] * H + padY);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  /** Fix a sheet Auto Sheets couldn't index: its number and name → its label, its bookmark, and the links to it. */
  async function fixSheet(page) {
    const rec = state.sheetIndex, pg = state.pages[page];
    if (!rec || !pg) return;
    const r = rec.sheets.find((x) => x.page === page);
    const lab = pageLabel(page), curNo = sheetNoOf(lab);
    const no0 = (r && r.no) || curNo || '';
    const name0 = (r && r.name) || (curNo ? lab.slice(curNo.length).replace(/^\s*[-–—:|]\s*/, '').trim() : '');
    const d = sheetReportData(), row = d.notIndexed.find((x) => x.page === page);
    const area = titleBlockArea(page);
    const fmt = rec.opts && rec.opts.format === 'number' ? 'number' : 'both';
    const pr = dialog({
      title: `Fix page ${page + 1}${lab !== String(page + 1) ? ` — ${lab}` : ''}`,
      html: `<p class="muted small">${row ? esc(row.reasons.join('. ')) + '. ' : ''}Type its sheet number and name: its label and bookmark are made from them, and the links to it from the other sheets.</p>` +
        `<canvas class="asr-crop block" id="fx-crop" data-crop="${page}|${area.x}|${area.y}|${area.w}|${area.h}|block" aria-label="Where the title block is on the other sheets"></canvas>` +
        '<div class="muted small fx-cap">Where the other sheets have their title block</div>' +
        `<label class="block">Sheet number <input type="text" id="fx-no" value="${esc(no0)}" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="e.g. A-201.00" /></label>` +
        `<label class="block">Name <input type="text" id="fx-name" value="${esc(name0)}" autocomplete="off" placeholder="e.g. North Elevation" /></label>` +
        '<div class="fx-eg small" id="fx-eg"></div><div class="asr-flag bad" id="fx-warn" hidden></div>' +
        '<label class="dlg-field check"><input type="checkbox" id="fx-links" checked /> Link the references to it on the other sheets</label>',
      ok: 'Save the fix',
      focus: true,
    });
    const body = $('#dlg-body');
    const upd = () => {
      const no = $('#fx-no').value.trim(), name = $('#fx-name').value.trim();
      const lb = sheetLabelOf({ label: no, title: name }, fmt) || String(page + 1), bm = withTitle(no, name) || `Page ${page + 1}`;
      $('#fx-eg').innerHTML = lb === bm ? `Label and bookmark: <b>${esc(lb)}</b>` : `Label: <b>${esc(lb)}</b> · Bookmark: <b>${esc(bm)}</b>`;
      const dup = no ? state.pages.map((_, i) => i).filter((i) => i !== page && baseKey(sheetNoOf(pageLabel(i)) || '') === baseKey(no)) : [];
      $('#fx-warn').hidden = !dup.length;
      if (dup.length) $('#fx-warn').textContent = `The same number as ${dup.map((i) => `page ${i + 1}`).join(', ')}: links to it would go to the first of them`;
    };
    body.addEventListener('input', upd);
    upd();
    setTimeout(() => drawCrop($('#fx-crop')).catch(() => {}), 30);
    const res = await pr;
    body.removeEventListener('input', upd);
    if (!res) return;
    await applySheetFix(page, $('#fx-no').value.trim().slice(0, 60), $('#fx-name').value.trim().slice(0, 120), $('#fx-links').checked);
  }
  async function applySheetFix(page, no, name, linkRefs) {
    const rec = state.sheetIndex;
    if (!rec) return;
    const fmt = rec.opts && rec.opts.format === 'number' ? 'number' : 'both';
    const label = sheetLabelOf({ label: no, title: name }, fmt) || String(page + 1);
    // the words of every sheet (to find the references to it), read before anything changes
    const words = [];
    if (linkRefs && no) for (let i = 0; i < state.pages.length; i++) words.push(await pageWords(i));
    pushUndo();
    const labels = allLabels();
    labels[page] = label;
    state.pageLabels = labels.every((l, i) => l === String(i + 1)) ? null : labels;
    state.labelsEdited = true;
    if (rec.opts.bookmarks) fixBookmark(page, withTitle(no, name) || `Page ${page + 1}`);
    // the links to it: what the other sheets say that names it now (not over a link that's there, nor one left out)
    const made = [];
    if (words.length) {
      const all = scanRefs(words, allLabels()).links;
      const rects = (i) => [...state.annots.filter((a) => a.type === 'link' && a.page === i).map((a) => G.rectFrom(a.points[0], a.points[1])), ...sheetLinksOf(state.pages[i])];
      const covered = (l) => {
        const c = [l.box.x + l.box.w / 2, l.box.y + l.box.h / 2];
        return rects(l.page).some((q) => c[0] >= q.x && c[0] <= q.x + q.w && c[1] >= q.y && c[1] <= q.y + q.h);
      };
      for (const l of all) {
        if (l.target !== page || l.page === page || covered(l) || (rec.left || []).some((x) => x.page === l.page && x.text === l.text)) continue;
        state.annots.push(linkMarkup(l.page, l.box, page, l.text));
        made.push(l);
      }
      rec.links = [...rec.links, ...made.map((l) => ({ page: l.page, text: l.text, to: page, by: 'auto' }))];
      rec.unlinked = (rec.unlinked || []).filter((x) => !made.some((m) => m.page === x.page && m.text === x.text));
    }
    // the record: fixed here, and which sheets now share a number
    let ent = rec.sheets.find((x) => x.page === page);
    if (!ent) {
      ent = { page, read: '', readName: '', flags: ['added'] };
      rec.sheets.push(ent);
      rec.sheets.sort((a, b) => a.page - b.page);
    }
    Object.assign(ent, { no, name, label, fixed: { when: new Date().toISOString(), by: state.author || '' } });
    if (!ent.flags.includes('disc')) delete ent.disc;
    if (!ent.flags.includes('floor')) delete ent.floor;
    ent.flags = [...ent.flags.filter((f) => f !== 'fixed'), 'fixed'];
    const byNo = new Map();
    for (const x of rec.sheets) if (x.no) (byNo.get(baseKey(x.no)) || byNo.set(baseKey(x.no), []).get(baseKey(x.no))).push(x.page);
    for (const x of rec.sheets) {
      const dup = x.no ? (byNo.get(baseKey(x.no)) || []).filter((p) => p !== x.page) : [];
      x.flags = x.flags.filter((f) => f !== 'same');
      if (dup.length) {
        x.flags.push('same');
        x.same = dup;
      } else delete x.same;
    }
    docMetaChanged();
    refreshPageLabels();
    changed([...new Set(made.map((l) => l.page))]);
    persist();
    sheetsChanged();
    renderSheetReport();
    toast(`Page ${page + 1} is ${label} now${made.length ? ` · ${made.length} link${made.length > 1 ? 's' : ''} to it made` : ''} — Undo puts it back`, 5000);
  }
  /** A sheet's bookmark named again (or one made, in page order, if it has none). */
  function fixBookmark(page, title) {
    const list = state.bookmarks ? clone(state.bookmarks) : [];
    let done = false;
    const walk = (items) => items.forEach((b) => {
      if (b.items && b.items.length) walk(b.items);
      else if (!done && b.page === page) {
        b.title = title;
        done = true;
      }
    });
    walk(list);
    if (!done) {
      const at = list.findIndex((b) => b.page != null && b.page > page);
      list.splice(at < 0 ? list.length : at, 0, { title, page });
    }
    state.bookmarks = list;
    state.bookmarksEdited = true;
    renderBookmarks();
  }
  /* a sheet number the drawings name that no page has (M-101): link it to a sheet, number a page with it, or check it */
  const refNo = (x) => x.part || refPart(x.text) || x.text;
  const checkOf = (rec, no) => ((rec && rec.notInSet) || []).find((c) => baseKey(c.no) === baseKey(no)) || null;
  /** The boxes of the links on a page: yours, Auto Sheets' and the PDF's own. */
  const linkRectsOn = (i) => [...state.annots.filter((a) => a.type === 'link' && a.page === i).map((a) => G.rectFrom(a.points[0], a.points[1])), ...sheetLinksOf(state.pages[i])];
  /** Every place a page names a sheet number, as Auto Sheets reads them — and the ones a link is on already. */
  async function refSpots(page, key) {
    const pw = await pageWords(page), rects = linkRectsOn(page);
    const spots = [], covered = [];
    for (const ph of pw.phrases) {
      for (const tk of ph.tokens) {
        const part = refPart(tk.t);
        if (!part || baseKey(part) !== key) continue;
        const box = withBubble(pw, ph, padBox(tk.box, ph.h * 0.18));
        const c = [box.x + box.w / 2, box.y + box.h / 2];
        const on = rects.some((q) => c[0] >= q.x && c[0] <= q.x + q.w && c[1] >= q.y && c[1] <= q.y + q.h);
        (on ? covered : spots).push({ page, box, text: tk.t, part, phrase: ph.text, h: ph.h });
      }
    }
    return { spots, covered };
  }
  /** The same spot on the drawing: the same words on the same page, in the same place (when the record has it). */
  const sameSpot = (a, b) => {
    if (a.page !== b.page || a.text !== b.text) return false;
    if (!a.box || !b.box) return true;
    const d = Math.hypot(a.box.x + a.box.w / 2 - (b.box.x + b.box.w / 2), a.box.y + a.box.h / 2 - (b.box.y + b.box.h / 2));
    return d <= Math.max(6, Math.min(a.box.h, b.box.h));
  };
  /** What the last record says was left out in the review at a link's spot. */
  const leftBefore = (l) => ((state.sheetIndex && state.sheetIndex.left) || []).find((x) => sameSpot(x, l)) || null;
  /** A page in a list: its label (A-101.00 - First Floor Plan), or "Page 6". */
  const pageName = (i) => (pageLabel(i) === String(i + 1) ? `Page ${i + 1}` : pageLabel(i));
  /** A note as written — a long one, around the words that matter. */
  const quoteAround = (ph, t) => {
    if (ph.length <= 70) return ph;
    const at0 = Math.max(0, ph.indexOf(t)), a = Math.max(0, at0 - 30), b = Math.min(ph.length, at0 + t.length + 30);
    return `${a ? '…' : ''}${ph.slice(a, b).trim()}${b < ph.length ? '…' : ''}`;
  };
  /** Where a recorded reference is on its page now: the same words, nearest where they were (a link on it or not). */
  async function spotOf(row) {
    const { spots, covered } = await refSpots(row.page, baseKey(refNo(row)));
    const far = (q) => (row.box ? Math.hypot(q.box.x - row.box.x, q.box.y - row.box.y) : 0);
    const all = [...spots.map((q) => ({ ...q, linked: false })), ...covered.map((q) => ({ ...q, linked: true }))];
    return all.sort((a, b) => (a.text === row.text ? 0 : 1) - (b.text === row.text ? 0 : 1) || far(a) - far(b) || (a.linked ? 1 : 0) - (b.linked ? 1 : 0))[0] || null;
  }
  /** The picture of the note a reference is in, the reference marked. */
  function refPicHTML(page, spot, no) {
    if (!spot) return '<span class="asr-crop none ref" title="Not found on the drawing"></span>';
    const b = spot.box, c = [b.x + b.w / 2, b.y + b.h / 2], half = Math.max(b.w * 1.6, b.h * 1.6, spot.h * 14);
    return `<canvas class="asr-crop ref" id="rx-crop" data-crop="${page}|${c[0] - half}|${c[1] - half / 3.4}|${half * 2}|${(half * 2) / 3.4}|ref|${b.x}|${b.y}|${b.w}|${b.h}" aria-label="Where the drawing says ${esc(no)}"></canvas>`;
  }
  /** One of the answers in a fix. */
  const rxOpt = (v, html, on, off) => `<label class="rx-opt${on ? ' on' : ''}${off ? ' off' : ''}"><input type="radio" name="rx" value="${v}"${on ? ' checked' : ''}${off ? ' disabled' : ''} /><span>${html}</span></label>`;
  /** How far apart two short words are: one letter changed, added or dropped, or two swapped, is 1. */
  function editDist(a, b) {
    const d = [];
    for (let i = 0; i <= a.length; i++) d.push([i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }
  /** The sheet a number that isn't in this set may mean: one that has it now, or the one sheet of its discipline with
   *  almost the same number (A-102 → A-101.00). */
  function nearSheet(no, notPage) {
    const labels = allLabels();
    const t = sheetIndex(labels).find(no);
    if (t != null && t !== notPage) return { page: t, why: 'it has this number now' };
    const sh = numShape(no), want = looseKey(baseKey(no));
    if (!sh) return null;
    const hits = [];
    labels.forEach((l, i) => {
      const n2 = sheetNoOf(l), s2 = numShape(n2);
      if (i !== notPage && s2 && s2.pre === sh.pre && editDist(looseKey(baseKey(n2)), want) === 1) hits.push(i);
    });
    return hits.length === 1 ? { page: hits[0], why: `almost the same number (${sheetNoOf(labels[hits[0]])})` } : null;
  }
  /** A number as this set writes its numbers: M-101 → M-101.00 when the sheets have their .00. */
  function setForm(no) {
    const me = { label: no };
    sameDecimals([...allLabels().map((l) => ({ label: sheetNoOf(l) })).filter((x) => x.label), me]);
    return me.label;
  }
  /** Fix a sheet number the drawings name that no page has: it's a sheet of this set numbered another way (link it), a
   *  page with no number yet (number it), or not in this set (check it). */
  let rxBusy = false;
  async function fixReference(k) {
    if (rxBusy || $('#dlg').open) return; // one at a time (a quick second tap)
    rxBusy = true;
    try {
      return await askReference(k);
    } finally {
      rxBusy = false;
    }
  }
  async function askReference(rk) {
    const rec = state.sheetIndex, row = srpUnlinked.find((x) => x.key === rk);
    if (!rec || !row || !state.pages[row.page]) return;
    const no = refNo(row), key = baseKey(no), ck = checkOf(rec, no);
    const d = sheetReportData(), at = d.sheetOf(row.page);
    const others = d.unlinked.filter((x) => x.page !== row.page && baseKey(x.part) === key);
    // where it's written: the picture of the note it's in, the reference marked
    const spot = await spotOf(row);
    const pic = refPicHTML(row.page, spot, no), nameOf = pageName, quote = quoteAround;
    // 1. a sheet of this set: the one it may mean first, else one of its discipline
    const near = nearSheet(no, row.page), msh = numShape(no);
    const sheetsTo = state.pages.map((_, i) => i).filter((i) => i !== row.page);
    const disc = sheetsTo.find((i) => { const s2 = numShape(sheetNoOf(pageLabel(i))); return s2 && msh && s2.pre === msh.pre; });
    const pre = near ? near.page : disc != null ? disc : sheetsTo[0];
    // 2. a page with no number yet: numbered as the set's are (M-101.00)
    const bare = state.pages.map((_, i) => i).filter((i) => !sheetNoOf(pageLabel(i)));
    const no2 = setForm(no), fmt = rec.opts && rec.opts.format === 'number' ? 'number' : 'both';
    const nameFor = (i) => { const r = rec.sheets.find((x) => x.page === i); return (r && r.name) || (pageLabel(i) !== String(i + 1) ? pageLabel(i) : ''); };
    const area = bare.length ? titleBlockArea(bare[0]) : null;
    const opt = rxOpt;
    const pr = dialog({
      title: `Fix ${no} — on ${at}`,
      html: `<p class="muted small">No page of this set is numbered ${esc(no)}, so ${spot && spot.phrase.trim() !== spot.text ? `“${esc(quote(spot.phrase.trim(), spot.text))}”` : 'it'} isn't linked. What is ${esc(no)}?</p>` + pic +
        `<div class="muted small fx-cap">On ${esc(at)}${others.length ? ` — and on ${esc(others.map((x) => d.sheetOf(x.page)).join(', '))}` : ''}</div>` +
        '<div class="rx-opts">' +
        opt('link', '<b>A sheet of this set</b>, numbered another way — link it there') +
        `<div class="rx-sub" data-rx-sub="link" hidden><select id="rx-to" aria-label="The sheet it goes to">${sheetsTo.map((i) => `<option value="${i}"${i === pre ? ' selected' : ''}>${esc(nameOf(i))}</option>`).join('')}</select>` +
        (near ? `<div class="small rx-hint">Maybe <b>${esc(nameOf(near.page))}</b>: ${esc(near.why)}</div>` : '') +
        (others.length ? `<label class="dlg-field check"><input type="checkbox" id="rx-all" checked /> Every ${esc(no)} on the drawings (on ${others.length + 1} sheets)</label>` : '') + '</div>' +
        opt('page', `<b>A page with no number yet</b> — number it ${esc(no2)}${bare.length ? '' : ' <span class="muted">(every page has a number)</span>'}`, false, !bare.length) +
        (bare.length ? `<div class="rx-sub" data-rx-sub="page" hidden><select id="rx-page" aria-label="The page">${bare.map((i) => `<option value="${i}">${esc(`Page ${i + 1}${pageLabel(i) !== String(i + 1) ? ` — ${pageLabel(i)}` : ''}`)}</option>`).join('')}</select>` +
          `<canvas class="asr-crop block sm" id="rx-pcrop" data-crop="${bare[0]}|${area.x}|${area.y}|${area.w}|${area.h}|block" aria-label="Where the title block is on the other sheets"></canvas>` +
          `<label class="block">Its name <input type="text" id="rx-name" value="${esc(nameFor(bare[0]))}" autocomplete="off" placeholder="e.g. Mechanical Plan" /></label><div class="fx-eg small" id="rx-eg"></div></div>` : '') +
        opt('none', "<b>Not in this set</b> (another set's sheet) — leave it unlinked, as checked", !!ck) +
        `<div class="rx-sub" data-rx-sub="none"${ck ? '' : ' hidden'}><div class="small muted">${others.length ? `Every ${esc(no)} (on ${others.length + 1} sheets) is` : 'It is'} checked, and stays checked when Auto Sheets runs again.${ck ? ` Checked${ck.by ? ` by ${esc(ck.by)}` : ''} on ${esc(whenText(ck.when))}.` : ''}</div></div>` +
        (ck ? opt('open', '<b>Not checked yet</b> — back to Not linked') : '') +
        '</div>',
      ok: 'Save the fix',
      focus: false,
    });
    const body = $('#dlg-body'), okBtn = $('#dlg-ok');
    let typed = false;
    const how = () => (body.querySelector('[name="rx"]:checked') || {}).value || '';
    const upd = () => {
      const v = how();
      body.querySelectorAll('.rx-opt').forEach((o) => o.classList.toggle('on', o.querySelector('input').checked));
      body.querySelectorAll('[data-rx-sub]').forEach((x) => (x.hidden = x.dataset.rxSub !== v));
      okBtn.disabled = !v; // what it is, picked first
      const cv = $('#rx-pcrop');
      if (cv && v === 'page' && cv.dataset.drawn !== cv.dataset.crop) {
        cv.dataset.drawn = cv.dataset.crop; // drawn once it shows (its size is known then)
        drawCrop(cv).catch(() => {});
      }
      if ($('#rx-eg')) {
        const nm = $('#rx-name').value.trim();
        const lb = sheetLabelOf({ label: no2, title: nm }, fmt), bm = withTitle(no2, nm);
        $('#rx-eg').innerHTML = lb === bm ? `Label and bookmark: <b>${esc(lb)}</b>` : `Label: <b>${esc(lb)}</b> · Bookmark: <b>${esc(bm)}</b>`;
      }
    };
    const onChange = (e) => {
      if (e.target.id === 'rx-page') {
        const i = +e.target.value, a = titleBlockArea(i), cv = $('#rx-pcrop');
        cv.dataset.crop = `${i}|${a.x}|${a.y}|${a.w}|${a.h}|block`;
        cv.classList.remove('done');
        if (!typed) $('#rx-name').value = nameFor(i);
      }
      upd();
    };
    const onInput = (e) => {
      if (e.target.id === 'rx-name') typed = true;
      upd();
    };
    body.addEventListener('change', onChange);
    body.addEventListener('input', onInput);
    upd();
    setTimeout(() => $('#rx-crop') && drawCrop($('#rx-crop')).catch(() => {}), 30);
    const res = await pr;
    const v = how();
    body.removeEventListener('change', onChange);
    body.removeEventListener('input', onInput);
    okBtn.disabled = false;
    if (!res || !v || state.sheetIndex !== rec) return;
    if (v === 'link') return linkReference(row, +$('#rx-to').value, !!($('#rx-all') && $('#rx-all').checked));
    if (v === 'page') {
      const pg = +$('#rx-page').value;
      await applySheetFix(pg, no2, $('#rx-name').value.trim().slice(0, 120), true);
      // it's in the set now: not checked as not in it, nor "not in this set" on the page itself
      const r3 = state.sheetIndex;
      if (r3) {
        r3.notInSet = (r3.notInSet || []).filter((c) => baseKey(c.no) !== key);
        r3.unlinked = (r3.unlinked || []).filter((x) => !(x.page === pg && baseKey(refNo(x)) === key));
        persist();
        renderSheetReport();
      }
      return;
    }
    if (v === 'none' && ck) return; // checked already
    return checkReference(no, v === 'none');
  }
  /** Link a number that no page has to a sheet of this set: where this sheet names it, or everywhere the drawings do. */
  async function linkReference(row, target, all) {
    const rec = state.sheetIndex;
    if (!rec || !state.pages[target]) return;
    const no = refNo(row), key = baseKey(no);
    // this sheet's, or every sheet's that names it (as the drawings are now)
    const rows = sheetReportData().unlinked.filter((x) => (x.page === row.page || all) && baseKey(x.part) === key && x.page !== target);
    const found = [];
    for (const r of rows) found.push({ r, ...(await refSpots(r.page, key)) });
    if (state.sheetIndex !== rec) return;
    const live = scanFresh(); // the drawings as read just now: kept up to date below (else read again)
    if (!found.some((f) => f.spots.length || f.covered.length)) return toast(`${no} isn't on the drawing any more: nothing to link`, 4000);
    pushUndo();
    const made = [];
    for (const f of found) {
      for (const q of f.spots) {
        const a = linkMarkup(q.page, q.box, target, q.text);
        delete a.auto; // yours: Auto Sheets leaves it as it is
        state.annots.push(a);
        made.push(q);
      }
    }
    const done = found.filter((f) => f.spots.length || f.covered.length).map((f) => f.r);
    const gone = (x) => done.some((r) => r.page === x.page) && baseKey(refNo(x)) === key;
    rec.links = [...rec.links, ...made.map((q) => ({ page: q.page, text: q.text, to: target, by: 'you' }))];
    rec.unlinked = (rec.unlinked || []).filter((x) => !gone(x));
    // the reading of the drawings, as they are now: those are linked
    if (live) live.missing = live.missing.filter((x) => !gone(x));
    if (!(live ? live.missing : rec.unlinked).some((x) => baseKey(refNo(x)) === key)) rec.notInSet = (rec.notInSet || []).filter((c) => baseKey(c.no) !== key);
    docMetaChanged();
    changed([...new Set(made.map((q) => q.page))]);
    if (live) live.key = scanKey();
    renderSheetReport();
    const nS = new Set(made.map((q) => q.page)).size, lost = found.length - done.length;
    toast(made.length ? `${no} links to ${pageLabel(target)} now — ${made.length} link${made.length === 1 ? '' : 's'}${nS > 1 ? ` on ${nS} sheets` : ''}${lost ? ` · not found on ${lost} sheet${lost > 1 ? 's' : ''}` : ''} · Undo puts it back` : `${no}: a link is on it already — Undo puts it back`, 5000);
  }
  /** Fix a link left out in the review: make it after all (to the sheet it would have gone to, or another), or check
   *  it isn't a link — it stays left out when Auto Sheets runs again. */
  async function fixLeftOut(k) {
    if (rxBusy || $('#dlg').open) return; // one at a time (a quick second tap)
    rxBusy = true;
    try {
      return await askLeftOut(k);
    } finally {
      rxBusy = false;
    }
  }
  async function askLeftOut(k) {
    const rec = state.sheetIndex, row = rec && (rec.left || [])[k];
    if (!row || !state.pages[row.page]) return;
    const no = refNo(row), ck = row.checked || null, at = pageName(row.page);
    const spot = await spotOf(row);
    const to0 = state.pages[row.to] && row.to !== row.page ? row.to : null;
    const sheetsTo = state.pages.map((_, i) => i).filter((i) => i !== row.page);
    const pre = to0 != null ? to0 : sheetsTo[0];
    const said = spot && spot.phrase.trim() !== spot.text ? `“${esc(quoteAround(spot.phrase.trim(), spot.text))}”` : `<b>${esc(row.text)}</b>`;
    const pr = dialog({
      title: `Fix ${row.text} — on ${at}`,
      html: `<p class="muted small">Left out in the review: ${said} would have gone to ${to0 != null ? esc(pageName(to0)) : 'another sheet'}. Is it a link?</p>` + refPicHTML(row.page, spot, no) +
        `<div class="muted small fx-cap">On ${esc(at)}${spot && spot.linked ? ' — a link is on it now' : ''}</div>` +
        '<div class="rx-opts">' +
        rxOpt('link', '<b>A link</b> — make it after all') +
        `<div class="rx-sub" data-rx-sub="link" hidden><select id="rx-to" aria-label="The sheet it goes to">${sheetsTo.map((i) => `<option value="${i}"${i === pre ? ' selected' : ''}>${esc(pageName(i))}</option>`).join('')}</select></div>` +
        rxOpt('none', '<b>Not a link</b> — leave it out, as checked', !!ck) +
        `<div class="rx-sub" data-rx-sub="none"${ck ? '' : ' hidden'}><div class="small muted">It stays left out when Auto Sheets runs again.${ck ? ` Checked${ck.by ? ` by ${esc(ck.by)}` : ''} on ${esc(whenText(ck.when))}.` : ''}</div></div>` +
        (ck ? rxOpt('open', '<b>Not checked yet</b> — back to Left out') : '') +
        '</div>',
      ok: 'Save the fix',
      focus: false,
    });
    const body = $('#dlg-body'), okBtn = $('#dlg-ok');
    const how = () => (body.querySelector('[name="rx"]:checked') || {}).value || '';
    const upd = () => {
      const v = how();
      body.querySelectorAll('.rx-opt').forEach((o) => o.classList.toggle('on', o.querySelector('input').checked));
      body.querySelectorAll('[data-rx-sub]').forEach((x) => (x.hidden = x.dataset.rxSub !== v));
      okBtn.disabled = !v; // what it is, picked first
    };
    body.addEventListener('change', upd);
    upd();
    setTimeout(() => $('#rx-crop') && drawCrop($('#rx-crop')).catch(() => {}), 30);
    const res = await pr;
    const v = how();
    body.removeEventListener('change', upd);
    okBtn.disabled = false;
    if (!res || !v || state.sheetIndex !== rec || !(rec.left || []).includes(row)) return;
    if (v === 'link') return linkLeftOut(row, +$('#rx-to').value);
    if (v === 'none' && ck) return; // checked already
    return checkLeftOut(row, v === 'none');
  }
  /** A link left out in the review, made after all: yours, so Auto Sheets leaves it as it is. */
  async function linkLeftOut(row, target) {
    const rec = state.sheetIndex;
    if (!rec || !(rec.left || []).includes(row) || !state.pages[target] || target === row.page) return;
    const spot = await spotOf(row);
    if (state.sheetIndex !== rec) return;
    if (!spot) return toast(`${row.text} isn't on the drawing any more: nothing to link`, 4000);
    pushUndo();
    if (!spot.linked) {
      const a = linkMarkup(row.page, spot.box, target, spot.text);
      delete a.auto; // yours: Auto Sheets leaves it as it is
      state.annots.push(a);
      rec.links = [...rec.links, { page: row.page, text: spot.text, to: target, by: 'you' }];
    }
    rec.left = rec.left.filter((x) => x !== row);
    docMetaChanged();
    changed([row.page]);
    renderSheetReport();
    toast(spot.linked ? `${row.text}: a link is on it already — Undo puts it back` : `${row.text} links to ${pageLabel(target)} now · Undo puts it back`, 5000);
  }
  /** A link left out in the review, checked as not a link (or the check taken back). */
  function checkLeftOut(row, on) {
    const rec = state.sheetIndex;
    if (!rec || !(rec.left || []).includes(row)) return;
    pushUndo();
    if (on) row.checked = { when: new Date().toISOString(), by: state.author || '' };
    else delete row.checked;
    docMetaChanged();
    renderSheetReport();
    toast(on ? `${row.text}: checked — not a link, it stays left out · Undo puts it back` : `${row.text}: not checked — back to Left out`, 4500);
  }
  /** Check a number as not in this set, every place the drawings name it (or take the check back). */
  function checkReference(no, on) {
    const rec = state.sheetIndex;
    if (!rec) return;
    const key = baseKey(no);
    pushUndo();
    rec.notInSet = (rec.notInSet || []).filter((c) => baseKey(c.no) !== key);
    if (on) rec.notInSet.push({ no, when: new Date().toISOString(), by: state.author || '' });
    const fresh = scanFresh();
    docMetaChanged();
    if (fresh) fresh.key = scanKey(); // the drawings are as they were: no need to read them again
    renderSheetReport();
    const n = new Set((rec.unlinked || []).filter((x) => baseKey(refNo(x)) === key).map((x) => x.page)).size;
    toast(on ? `${no}: checked — not in this set${n > 1 ? ` (on ${n} sheets)` : ''} · Undo puts it back` : `${no}: not checked — back to Not linked`, 4500);
  }
  /** Pages deleted or inserted: the record's sheets and links still go with their pages. */
  function shiftSheetIndex(at, delta) {
    const rec = state.sheetIndex;
    if (!rec) return;
    const gone = (p) => delta < 0 && p === at;
    const mv = (p) => (p >= at ? p + delta : p);
    rec.sheets = rec.sheets.filter((x) => !gone(x.page)).map((x) => ({ ...x, page: mv(x.page), ...(x.same ? { same: x.same.filter((p) => !gone(p)).map(mv) } : {}) }));
    rec.links = rec.links.filter((x) => !gone(x.page) && !gone(x.to)).map((x) => ({ ...x, page: mv(x.page), to: mv(x.to) }));
    rec.left = (rec.left || []).filter((x) => !gone(x.page) && !gone(x.to)).map((x) => ({ ...x, page: mv(x.page), to: mv(x.to) }));
    rec.unlinked = (rec.unlinked || []).filter((x) => !gone(x.page)).map((x) => ({ ...x, page: mv(x.page) }));
  }

  /* ---------------- the Index Report: the sheets and the hyperlinks, as indexed and as they are now ---------------- */
  const SRP_FLAGS = {
    disc: 'Discipline set in the review', floor: 'Floor set in the review',
    none: 'No sheet number found on its title block', notext: 'No text on the page to read', typed: 'Numbered by hand in the review', noname: 'No name read on its title block',
    decimals: 'Given its .00 to match the set', number: 'Number fixed in the review', name: 'Name fixed in the review', same: 'The same number as another sheet',
  };
  const whenText = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  };
  /** Everything the report shows (and exports): the sheets and links as they are now, with what the record says. */
  function sheetReportData() {
    const rec = state.sheetIndex;
    const n = state.pages.length;
    const own = state.annots.filter((a) => a.type === 'link' && a.link && state.pages[a.link.page]);
    const ext = [];
    state.pages.forEach((pg, i) => (pg.extLinks || []).forEach((x) => x.page != null && state.pages[x.page] && ext.push({ page: i, to: x.page, text: textUnder(i, x), box: x })));
    const out = new Array(n).fill(0), into = new Array(n).fill(0);
    for (const a of own) {
      out[a.page]++;
      into[a.link.page]++;
    }
    for (const x of ext) {
      out[x.page]++;
      into[x.to]++;
    }
    const byPage = new Map((rec ? rec.sheets : []).map((x) => [x.page, x]));
    const sg = sheetGroups();
    const sheets = state.pages.map((_, i) => {
      const lab = pageLabel(i), no = sheetNoOf(lab);
      const r = byPage.get(i);
      const notes = r ? r.flags.filter((f) => !(f === 'none' && r.flags.includes('notext'))).map((f) => SRP_FLAGS[f]).filter(Boolean) : [];
      if (r && r.label !== lab) notes.push(`Label changed since it was indexed (was ${r.label})`);
      return {
        page: i, no: no || (lab !== String(i + 1) ? lab : ''), name: no ? lab.slice(no.length).replace(/^\s*[-–—:|]\s*/, '').trim() : '', label: lab, disc: sg[i] ? sg[i].disc : '', floor: sg[i] ? sg[i].floor : '',
        read: r ? [r.read, r.readName].filter(Boolean).join(' · ') : '', out: out[i], into: into[i], notes, flagged: !!(r && r.flags.some((f) => f === 'none' || f === 'same' || f === 'noname')) || (!!rec && !r),
      };
    });
    // the sheets Auto Sheets couldn't index — one row each, with every reason, and as its status the one that most
    // needs doing (what's still to fix first, then what was numbered by hand or fixed)
    const notIndexed = [];
    const pgs = (list) => list.map((p) => `page ${p + 1}`).join(', ');
    const RANK = ['Not indexed', 'Partly indexed', 'Check', 'Indexed by hand', 'Fixed'];
    if (rec) {
      for (let i = 0; i < n; i++) {
        const r = byPage.get(i), sheet = pageLabel(i), why = [];
        if (!r) why.push(['Not indexed', 'Added after the set was indexed: Fix it here, or run Auto Sheets again']);
        else {
          const f = new Set(r.flags);
          const fixed = f.has('fixed') ? ` — fixed in the report (${withTitle(r.no, r.name) || 'no number'})` : '';
          const hand = !fixed && f.has('typed') ? ` — numbered by hand in the review (${r.no})` : '';
          const done = !!r.no && (fixed || hand) ? (fixed ? 'Fixed' : 'Indexed by hand') : '';
          if (f.has('added')) why.push([done || 'Not indexed', `Added after the set was indexed${fixed}`]);
          else if (f.has('notext')) why.push([done || 'Not indexed', `No text on the page to read (a scan, or lettering drawn as lines)${fixed || hand}`]);
          else if (f.has('none')) why.push([done || 'Not indexed', `No sheet number found on its title block${fixed || hand}`]);
          else if (f.has('noname')) why.push([r.name ? (fixed ? 'Fixed' : 'Indexed by hand') : 'Partly indexed', !r.name ? 'Its number was read, but no name on its title block' : fixed ? `No name read on its title block${fixed}` : `No name read on its title block — named by hand in the review (${r.name})`]);
          else if (fixed) why.push(['Fixed', `Fixed in the report (${withTitle(r.no, r.name)})`]);
          if (f.has('same') && r.same && r.same.length) why.push(['Check', `The same number as ${pgs(r.same)}: links to ${r.no} go to the first of them`]);
        }
        if (!why.length) continue;
        const status = why.map((w) => w[0]).sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b))[0];
        notIndexed.push({ page: i, sheet, status, toFix: RANK.indexOf(status) < 3, reasons: why.map((w) => w[1]), reason: why.map((w) => w[1]).join('. ') });
      }
    }
    const sheetOf = (i) => (state.pages[i] ? pageLabel(i) : `page ${i + 1}`);
    const links = [
      ...own.map((a) => ({ page: a.page, text: a.from || '', to: a.link.page, by: a.auto ? 'Auto Sheets' : 'You', id: a.id })),
      ...ext.map((x) => ({ page: x.page, text: x.text, to: x.to, by: 'In the PDF', box: x.box })),
    ].sort((a, b) => a.page - b.page || a.to - b.to);
    const runs = [...(state.sheetRuns || [])];
    if (rec) runs.push({ when: rec.when, by: rec.by, sheets: rec.sheets.length, numbered: rec.sheets.filter((x) => x.no).length, links: rec.links.length });
    // what isn't linked: read from the drawings (the last reading while a new one's made), less what was left out
    const sc = scanFresh() || (refScan && refScan.doc === state.doc ? refScan : null);
    const notLinked = sc ? sc.links.filter((l) => state.pages[l.page] && state.pages[l.target] && !onLink(l.page, l.box) && !(rec && (rec.left || []).some((x) => sameSpot(x, l)))) : null;
    return {
      file: state.fileName || 'Drawing', rec, sheets, links, sheetOf, notIndexed, notLinked, scan: sc, scanning: !scanFresh(),
      // what's not in this set: read from the drawings as they are (the record's list until they're read), whatever the
      // review made — with what you checked
      unlinked: (sc && sc.missing ? sc.missing : rec ? rec.unlinked || [] : []).filter((x) => state.pages[x.page]).map((x) => {
        const part = refNo(x), ck = checkOf(rec, part);
        const by = ck ? [ck.by, whenText(ck.when)].filter(Boolean).join(' · ') : '';
        return { ...x, part, key: `${x.page}|${baseKey(part)}`, checked: ck, by, status: ck ? 'Checked' : 'Not linked', statusLong: ck ? `Checked: not in this set${by ? ` (${by})` : ''}` : 'Not linked' };
      }),
      left: rec ? (rec.left || []).map((x, k) => ({ ...x, k })).filter((x) => state.pages[x.page]).map((x) => {
        const ck = x.checked || null, by = ck ? [ck.by, whenText(ck.when)].filter(Boolean).join(' · ') : '';
        return { ...x, by, status: ck ? 'Checked' : 'Left out', statusLong: ck ? `Checked: not a link${by ? ` (${by})` : ''}` : 'Left out' };
      }) : [],
      runs: runs.reverse(),
    };
  }
  /* the references with no hyperlink on them, read from the drawings as they are now (for the Index Report) */
  let refScan = null, refScanP = null;
  const scanKey = () => `${state.editVersion || 0}|${state.annots.filter((a) => a.type === 'link').length}|${allLabels().join('\n')}`;
  const scanFresh = () => (refScan && refScan.doc === state.doc && refScan.key === scanKey() ? refScan : null);
  /** Every place the drawings name a sheet of this set with no hyperlink on it (yours, Auto Sheets' and the PDF's own
   *  all count), page by page. */
  function scanUnlinked(progress) {
    if (scanFresh()) return Promise.resolve(refScan);
    if (refScanP) return refScanP;
    const doc = state.doc;
    refScanP = (async () => {
      const words = [];
      for (let i = 0; i < state.pages.length; i++) {
        words.push(await pageWords(i));
        if (state.doc !== doc) return null; // another drawing now
        if (progress) progress(i + 1, state.pages.length);
      }
      await Promise.all(state.pages.map((_, i) => extLinksOf(i)));
      if (state.doc !== doc) return null;
      const labels = allLabels(), r = scanRefs(words, labels, { all: true });
      return (refScan = { doc, key: scanKey(), numbered: labels.some((l) => sheetNoOf(l)), links: r.links, missing: r.missing });
    })().finally(() => (refScanP = null));
    return refScanP;
  }
  function startUnlinkedScan() {
    scanUnlinked((k, n) => {
      const el = $('#srp-scan');
      if (el) el.textContent = `Reading the drawings for references with no hyperlink… sheet ${k} of ${n}`;
    }).then((sc) => sc && !$('#sheet-report').hidden && renderSheetReport()).catch(() => {});
  }
  /** Is a spot under a link already? */
  const onLink = (page, box) => {
    const c = [box.x + box.w / 2, box.y + box.h / 2];
    return linkRectsOn(page).some((q) => c[0] >= q.x && c[0] <= q.x + q.w && c[1] >= q.y && c[1] <= q.y + q.h);
  };
  /** The words under a box on a page, once the page's words are read (what a link already in the PDF is on). */
  function textUnder(i, r) {
    const pw = state.pages[i] && state.pages[i].words;
    if (!pw) return '';
    const out = [];
    for (const ph of pw.phrases) {
      for (const tk of ph.tokens) {
        const cx = tk.box.x + tk.box.w / 2, cy = tk.box.y + tk.box.h / 2;
        if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) out.push(tk.t);
      }
    }
    return out.join(' ').slice(0, 60);
  }
  /** Hyperlinks where the drawings name a sheet with none: yours, so Auto Sheets leaves them as they are. One undo step. */
  function linkSpots(list) {
    const todo = list.filter((l) => state.pages[l.page] && state.pages[l.target] && l.target !== l.page && !onLink(l.page, l.box));
    if (!todo.length) return renderSheetReport();
    pushUndo();
    for (const l of todo) {
      const a = linkMarkup(l.page, l.box, l.target, l.text);
      delete a.auto; // yours: Auto Sheets leaves it as it is
      state.annots.push(a);
    }
    const rec = state.sheetIndex;
    if (rec) rec.links = [...rec.links, ...todo.map((l) => ({ page: l.page, text: l.text, to: l.target, by: 'you' }))];
    changed([...new Set(todo.map((l) => l.page))]);
    if (refScan && refScan.doc === state.doc) {
      refScan.links = refScan.links.filter((l) => !todo.includes(l)); // linked now — the rest as read
      refScan.key = scanKey();
    }
    renderSheetReport();
    const n = todo.length;
    toast(`${n} hyperlink${n > 1 ? 's' : ''} made${n === 1 ? `: ${todo[0].text} → ${pageLabel(todo[0].target)}` : ''} · Undo puts ${n > 1 ? 'them' : 'it'} back`, 5000);
  }
  /** A spot on the drawing, zoomed to and lit up — "↩ Back to the Index Report" comes back. */
  function showReportSpot(i, r) {
    const pg = state.pages[i];
    if (!pg) return;
    $('#sheet-report').hidden = true;
    $('#srp-back').hidden = false;
    if (state.viewMode === 'single') goToPage(i, true);
    else setCurrent(i);
    setZoom(Math.min(4, Math.max(state.scale, Math.min(viewer.clientWidth / (r.w * 10), viewer.clientHeight / (r.h * 10)))), null, true);
    viewer.scrollLeft = pg.el.offsetLeft + (r.x + r.w / 2) * state.scale - viewer.clientWidth / 2;
    viewer.scrollTop = pg.el.offsetTop + (r.y + r.h / 2) * state.scale - viewer.clientHeight / 2;
    setCurrent(i);
    flashSpot(i, r);
  }
  const spotAttr = (i, b) => `${i}|${r2(b.x)}|${r2(b.y)}|${r2(b.w)}|${r2(b.h)}`;
  let srpNotLinked = [], srpUnlinked = [];
  /* No repeats (the box in each list's Written there): every sheet named once, the places it's written gathered on
   * its row — how many, and the sheets they're on. One setting for the lists and the exports, remembered. */
  let srpOnce = !!store.get('pe:srpOnce', false);
  let srpGroups = { notlinked: [], unlinked: [], left: [], links: [] };
  const natural = (a, b) => String(a || '').localeCompare(String(b || ''), undefined, { numeric: true, sensitivity: 'base' });
  function onceEach(list, keyOf, order) {
    const m = new Map();
    for (const l of list) {
      const k = keyOf(l);
      if (m.has(k)) m.get(k).all.push(l);
      else m.set(k, { ...l, all: [l] });
    }
    return [...m.values()].sort(order);
  }
  /** The lists once each: by the sheet each names (where it goes, or would), else by its number. */
  function srpOnceLists(d) {
    const pg = (i) => (state.pages[i] ? i : 1e9);
    const leftTo = (l) => (state.pages[l.to] && l.to !== l.page ? l.to : null);
    return {
      notlinked: onceEach(d.notLinked || [], (l) => `p${l.target}`, (a, b) => pg(a.target) - pg(b.target)),
      unlinked: onceEach(d.unlinked, (l) => baseKey(l.part || refNo(l)), (a, b) => natural(a.part || a.text, b.part || b.text)),
      left: onceEach(d.left, (l) => (leftTo(l) != null ? `p${l.to}` : `n${baseKey(refNo(l))}`), (a, b) => pg(leftTo(a)) - pg(leftTo(b)) || natural(a.text, b.text)),
      links: onceEach(d.links, (l) => `p${l.to}`, (a, b) => pg(a.to) - pg(b.to)),
    };
  }
  const onceCount = (groups, places, what) => `${groups} sheet${groups === 1 ? '' : 's'} · ${places} ${what || 'place'}${places === 1 ? '' : 's'}`;
  const sheetsIn = (g) => [...new Set(g.all.map((l) => l.page))];
  const textsIn = (g) => [...new Set(g.all.map((l) => l.text).filter(Boolean))];
  /** The sheets a row is written on: its name for one; their numbers for several, and how many. */
  function onSheetsCell(d, g) {
    const pages = sheetsIn(g);
    if (pages.length === 1) return esc(d.sheetOf(pages[0]));
    const names = pages.map((i) => sheetNoOf(pageLabel(i)) || d.sheetOf(i)), shown = names.slice(0, 12);
    return `<span class="srp-on" title="${esc(pages.map((i) => d.sheetOf(i)).join('\n'))}">${esc(shown.join(', '))}${names.length > shown.length ? ` <span class="muted">+${names.length - shown.length} more</span>` : ''}</span><div class="srp-by">${pages.length} sheets</div>`;
  }
  /** What's written there once each — its shortest form (the sheet's number, more often than not: the others are in
   *  its tip) — and how many places (×3). */
  const shortestIn = (g) => textsIn(g).reduce((a, t) => (!a || t.length < a.length ? t : a), '');
  function writtenCell(g, blank) {
    const t = textsIn(g), n = g.all.length, s1 = shortestIn(g);
    return `${t.length ? `<span${t.length > 1 ? ` title="Written as ${esc(t.join(' · '))}"` : ''}>${esc(s1)}</span>` : blank || ''}${n > 1 ? ` <span class="srp-x" title="Written in ${n} places">×${n}</span>` : ''}`;
  }
  /** A row of Left out once each: checked when all its places are. */
  function leftStatus(g) {
    const all = g.all || [g], ck = all.filter((x) => x.checked).length;
    if (all.length === 1) return { text: g.status, long: g.statusLong, by: g.by, done: !!g.checked, first: g };
    const done = ck === all.length;
    return { text: done ? 'Checked' : ck ? `${ck} of ${all.length} checked` : 'Left out', long: done ? 'Checked: not a link' : ck ? `${ck} of ${all.length} checked: not a link` : 'Left out', by: '', done, first: all.find((x) => !x.checked) || g };
  }
  /** The report's tabs: one list at a time (or all of it). */
  let srpTab = 'all';
  function applySrpTab() {
    $$('#srp-body .srp-tab').forEach((b) => {
      const on = b.dataset.srpTab === srpTab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('#srp-body .srp-sec').forEach((x) => (x.hidden = srpTab !== 'all' && x.dataset.sec !== srpTab));
    $$('#srp-body .srp-only').forEach((x) => (x.hidden = srpTab === 'all'));
  }
  let srpBack = false;
  function openSheetReport() {
    if (!state.doc) return toast('Open a PDF first');
    if (asr.open) closeReview();
    $('#toast').hidden = true;
    Promise.all(state.pages.map((_, i) => extLinksOf(i))).then(() => {
      renderSheetReport();
      $('#sheet-report').hidden = false;
      $('#srp-back').hidden = true;
    });
  }
  function closeSheetReport() {
    $('#sheet-report').hidden = true;
    $('#srp-back').hidden = true;
    $$('.l-flash').forEach((g) => (g.innerHTML = ''));
  }
  function renderSheetReport() {
    const d = sheetReportData(), rec = d.rec;
    const numbered = d.sheets.filter((x) => x.no).length;
    const once = srpOnce;
    srpGroups = srpOnceLists(d);
    const wt = `<th class="srp-wt">Written there<label class="srp-once" title="Each sheet once, with how many places it's written and the sheets they're on"><input type="checkbox" data-srp-once${once ? ' checked' : ''} /> No repeats</label></th>`;
    $('#srp-sub').textContent = d.file;
    const td = (v, cls) => `<td${cls ? ` class="${cls}"` : ''}>${v}</td>`;
    let h = '<div class="srp-head">';
    h += rec
      ? `<p><b>Indexed by Auto Sheets</b> on ${esc(whenText(rec.when))}${rec.by ? ` by <b>${esc(rec.by)}</b>` : ''} · labels ${rec.opts.labels ? (rec.opts.format === 'number' ? 'number only' : 'number - name') : 'as they were'} · bookmarks ${rec.opts.bookmarks ? (rec.opts.group ? 'grouped by discipline' : 'one per sheet') : 'as they were'}</p>`
      : '<p class="srp-none">Not indexed with Auto Sheets yet — this is the index as the page labels and the links are now. <button type="button" class="btn small" data-srp="auto">Auto Sheets…</button></p>';
    h += `<div class="srp-chips"><span data-srp-tab="sheets"><b>${d.sheets.length}</b> sheets</span><span data-srp-tab="sheets"><b>${numbered}</b> numbered</span><span data-srp-tab="links"><b>${d.links.length}</b> hyperlink${d.links.length === 1 ? '' : 's'}</span>${d.notLinked && d.notLinked.length ? `<span class="warn" data-srp-tab="notlinked"><b>${d.notLinked.length}</b> not linked</span>` : ''}${d.notIndexed.length ? `<span class="warn" data-srp-tab="notidx"><b>${d.notIndexed.length}</b> could not be indexed</span>` : ''}${d.notIndexed.some((x) => x.toFix) ? `<span class="warn" data-srp-tab="notidx"><b>${d.notIndexed.filter((x) => x.toFix).length}</b> to fix</span>` : ''}${d.unlinked.length ? `<span${d.unlinked.some((l) => !l.checked) ? ' class="warn"' : ''} data-srp-tab="unlinked"><b>${d.unlinked.length}</b> not in this set${d.unlinked.some((l) => l.checked) ? ` · ${d.unlinked.filter((l) => l.checked).length} checked` : ''}</span>` : ''}${d.left.length ? `<span${d.left.some((l) => !l.checked) ? ' class="warn"' : ''} data-srp-tab="left"><b>${d.left.length}</b> left out${d.left.some((l) => l.checked) ? ` · ${d.left.filter((l) => l.checked).length} checked` : ''}</span>` : ''}</div></div>`;
    const tabs = [
      ['all', 'All', ''],
      ...(rec ? [['notidx', 'Could not be indexed', d.notIndexed.length]] : []),
      ['notlinked', 'Not linked', d.notLinked ? d.notLinked.length : '…'],
      ['unlinked', 'Not in this set', d.scan || rec ? d.unlinked.length : '…'],
      ...(d.left.length ? [['left', 'Left out', d.left.length]] : []),
      ['sheets', 'Sheets', d.sheets.length],
      ['links', 'Hyperlinks', d.links.length],
      ...(d.runs.length ? [['runs', 'History', d.runs.length]] : []),
    ];
    if (!tabs.some((t) => t[0] === srpTab)) srpTab = 'all';
    h += `<div class="srp-tabs" role="tablist" aria-label="Show">${tabs.map(([k, t, n]) => `<button type="button" class="srp-tab${k === srpTab ? ' on' : ''}" role="tab" aria-selected="${k === srpTab}" data-srp-tab="${k}">${esc(t)}${n !== '' ? ` <span class="badge">${n}</span>` : ''}</button>`).join('')}</div>`;
    h += '<div class="srp-sec" data-sec="notidx">';
    if (d.notIndexed.length) {
      h += `<h3 class="srp-warn">Could not be indexed <span class="muted">(${d.notIndexed.length}) — what Auto Sheets couldn't read, and why</span></h3><div class="srp-scroll"><table class="srp-table" id="srp-notidx"><thead><tr><th>Page</th><th>Sheet</th><th>Status</th><th>Why</th><th></th></tr></thead><tbody>`;
      for (const x of d.notIndexed) {
        h += `<tr data-srp-page="${x.page}" class="${x.toFix ? 'flag' : 'fixed'}">${td(x.page + 1, 'num')}${td(esc(x.sheet), 'b')}${td(esc(x.status), `nw st-${x.toFix ? 'open' : 'done'}`)}${td(x.reasons.map(esc).join('<br>'))}` +
          `${td(`<button type="button" class="btn small${x.toFix ? ' primary' : ''}" data-srp-fix="${x.page}" title="${x.toFix ? 'Type its sheet number and name: its label, bookmark and the links to it are made' : 'Change its sheet number or name'}">${x.toFix ? 'Fix…' : 'Edit…'}</button>`, 'nw')}</tr>`;
      }
      h += '</tbody></table></div>';
    } else if (rec) h += '<p class="srp-ok">✓ Every sheet was indexed: a number and a name read on each title block.</p>';
    h += '</div>';
    // what isn't linked: every place the drawings name a sheet of this set with no hyperlink on it
    srpNotLinked = d.notLinked || [];
    h += '<div class="srp-sec" data-sec="notlinked" id="srp-nl">';
    if (!d.notLinked) h += `<h3>Not linked <span class="muted">(reading the drawings…)</span></h3><p class="muted small srp-scan" id="srp-scan">Reading the drawings for references with no hyperlink…</p>`;
    else if (!d.scan.numbered) h += '<h3>Not linked</h3><p class="muted small">The pages have no sheet numbers in their labels yet, so the references on the drawings can\'t be matched to sheets. <button type="button" class="btn small" data-srp="auto">Auto Sheets…</button> numbers them.</p>';
    else if (!d.notLinked.length) h += '<h3>Not linked <span class="muted">(0)</span></h3><p class="srp-ok">✓ Every place the drawings name a sheet of this set has a hyperlink on it.</p>';
    else {
      const gl = srpGroups.notlinked;
      h += `<h3 class="srp-warn">Not linked <span class="muted">(${once ? onceCount(gl.length, d.notLinked.length) : d.notLinked.length}) — places the drawings name a sheet of this set, with no hyperlink on them</span></h3>` +
        `<div class="srp-acts"><button type="button" class="btn small primary" data-srp="link-all">Link them all (${d.notLinked.length})</button><span class="muted small">Tap one to see it on the drawing. The PDF's own hyperlinks (made in Bluebeam) count.</span></div>` +
        `<div class="srp-scroll"><table class="srp-table" id="srp-notlinked"><thead><tr><th>On sheet</th>${wt}<th>Would go to</th><th></th></tr></thead><tbody>`;
      if (once) {
        gl.forEach((g, k) => {
          const n = g.all.length;
          h += `<tr data-srp-spot="${spotAttr(g.page, g.box)}" class="flag">${td(onSheetsCell(d, g))}${td(writtenCell(g), 'b')}${td(esc(d.sheetOf(g.target)))}` +
            `${td(`<button type="button" class="btn small primary" data-srp-mkg="${k}" title="${n > 1 ? `Make these ${n} hyperlinks` : 'Make this hyperlink'}">Link${n > 1 ? ` (${n})` : ''}</button>`, 'nw')}</tr>`;
        });
      } else {
        d.notLinked.forEach((l, k) => {
          h += `<tr data-srp-spot="${spotAttr(l.page, l.box)}" class="flag">${td(esc(d.sheetOf(l.page)))}${td(esc(l.text), 'b')}${td(esc(d.sheetOf(l.target)))}` +
            `${td(`<button type="button" class="btn small primary" data-srp-mk="${k}" title="Make this hyperlink">Link</button>`, 'nw')}</tr>`;
        });
      }
      h += '</tbody></table></div>';
    }
    h += '</div>';
    srpUnlinked = d.unlinked;
    h += '<div class="srp-sec" data-sec="unlinked">';
    if (d.unlinked.length) {
      h += `<h3>Not in this set <span class="muted">(${once ? onceCount(srpGroups.unlinked.length, d.unlinked.length) : d.unlinked.length}) — sheet numbers the drawings name that no page has${rec ? '' : ': Auto Sheets keeps a record, then each has a Fix…'}</span></h3><div class="srp-scroll"><table class="srp-table" id="srp-unlinked"><thead><tr><th>On sheet</th>${wt}<th>Status</th><th></th></tr></thead><tbody>`;
      // once each: its Fix… does every place it's written (Every M-101 on the drawings), as a check is of the number
      for (const l of once ? srpGroups.unlinked : d.unlinked) {
        h += `<tr ${l.box ? `data-srp-spot="${spotAttr(l.page, l.box)}"` : `data-srp-page="${l.page}"`} class="${l.checked ? 'fixed' : 'flag'}">${td(once ? onSheetsCell(d, l) : esc(d.sheetOf(l.page)))}${td(once ? writtenCell(l) : esc(l.text), 'b')}${td(`${esc(l.status)}${l.by ? `<div class="srp-by">${esc(l.by)}</div>` : ''}`, `nw st-${l.checked ? 'done' : 'open'}`)}` +
          `${td(rec ? `<button type="button" class="btn small${l.checked ? '' : ' primary'}" data-srp-ufix="${esc(l.key)}" title="${l.checked ? 'Checked as not in this set: change it' : 'Link it to a sheet, number a page with it, or check it isn\'t in this set'}">${l.checked ? 'Edit…' : 'Fix…'}</button>` : '', 'nw')}</tr>`;
      }
      h += '</tbody></table></div>';
    } else h += `<div class="srp-only">${d.scan || rec ? '<h3>Not in this set <span class="muted">(0)</span></h3><p class="srp-ok">✓ Every sheet number the drawings name is a sheet of this set.</p>' : '<p class="muted small">Reading the drawings…</p>'}</div>`;
    h += '</div><div class="srp-sec" data-sec="left">';
    if (d.left.length) {
      h += `<h3>Left out in the review <span class="muted">(${once ? onceCount(srpGroups.left.length, d.left.length) : d.left.length}) — links unticked there, so not made</span></h3><div class="srp-scroll"><table class="srp-table" id="srp-left"><thead><tr><th>On sheet</th>${wt}<th>Would have gone to</th><th>Status</th><th></th></tr></thead><tbody>`;
      // once each: the row and its Fix… go to the first place not checked yet
      for (const l of once ? srpGroups.left : d.left) {
        const st = leftStatus(l), f = st.first;
        h += `<tr ${f.box ? `data-srp-spot="${spotAttr(f.page, f.box)}"` : `data-srp-page="${f.page}"`} class="${st.done ? 'fixed' : 'flag'}">${td(once ? onSheetsCell(d, l) : esc(d.sheetOf(l.page)))}${td(once ? writtenCell(l) : esc(l.text), 'b')}${td(esc(d.sheetOf(l.to)))}${td(`${esc(st.text)}${st.by ? `<div class="srp-by">${esc(st.by)}</div>` : ''}`, `nw st-${st.done ? 'done' : 'open'}`)}` +
          `${td(`<button type="button" class="btn small${st.done ? '' : ' primary'}" data-srp-lfix="${f.k}" title="${st.done ? 'Checked as not a link: change it' : 'Make the link after all, or check it isn\'t one'}">${st.done ? 'Edit…' : 'Fix…'}</button>`, 'nw')}</tr>`;
      }
      h += '</tbody></table></div>';
    }
    h += '</div><div class="srp-sec" data-sec="sheets">';
    h += `<h3>Sheets <span class="muted">(${d.sheets.length})</span></h3><div class="srp-scroll"><table class="srp-table" id="srp-sheets"><thead><tr><th>Page</th><th>Sheet no.</th><th>Name</th><th>Discipline</th><th>Floor</th><th>Read on its title block</th><th title="Links on this sheet that go to other sheets">Links from it</th><th title="Links on other sheets that come here">Links to it</th><th>Notes</th></tr></thead><tbody>`;
    for (const s of d.sheets) {
      h += `<tr data-srp-page="${s.page}"${s.flagged ? ' class="flag"' : ''}>${td(s.page + 1, 'num')}${td(esc(s.no) || '<span class="muted">—</span>', 'b')}${td(esc(s.name))}${td(esc(s.disc), 'nw')}${td(esc(s.floor), 'nw')}${td(esc(s.read), 'muted')}${td(s.out, 'num')}${td(s.into, 'num')}${td(s.notes.map((x) => `<span class="srp-note">${esc(x)}</span>`).join(' '))}</tr>`;
    }
    h += '</tbody></table></div>';
    h += '</div><div class="srp-sec" data-sec="links">';
    h += `<h3>Hyperlinks <span class="muted">(${once && d.links.length ? onceCount(srpGroups.links.length, d.links.length, 'link') : d.links.length})</span></h3>`;
    if (d.links.length) {
      h += `<div class="srp-scroll"><table class="srp-table" id="srp-links"><thead><tr><th>On sheet</th>${wt}<th>Goes to</th><th>Made by</th></tr></thead><tbody>`;
      for (const l of once ? srpGroups.links : d.links) {
        const by = once ? [...new Set(l.all.map((x) => x.by))].join(', ') : l.by;
        h += `<tr${l.id ? ` data-srp-link="${esc(l.id)}"` : l.box ? ` data-srp-spot="${spotAttr(l.page, l.box)}"` : ` data-srp-page="${l.page}"`}>${td(once ? onSheetsCell(d, l) : esc(d.sheetOf(l.page)))}${td(once ? writtenCell(l, '<span class="muted">—</span>') : esc(l.text) || '<span class="muted">—</span>', 'b')}${td(esc(d.sheetOf(l.to)))}${td(esc(by), 'muted nw')}</tr>`;
      }
      h += '</tbody></table></div>';
    } else h += '<p class="muted">No hyperlinks yet.</p>';
    h += '</div><div class="srp-sec" data-sec="runs">';
    if (d.runs.length) {
      h += `<h3>Indexing history <span class="muted">(${d.runs.length})</span></h3><div class="srp-scroll"><table class="srp-table" id="srp-runs"><thead><tr><th>When</th><th>By</th><th>Sheets</th><th>Numbered</th><th>Hyperlinks</th></tr></thead><tbody>`;
      for (const r of d.runs) h += `<tr>${td(esc(whenText(r.when)))}${td(esc(r.by || ''))}${td(r.sheets, 'num')}${td(r.numbered, 'num')}${td(r.links, 'num')}</tr>`;
      h += '</tbody></table></div>';
    }
    h += '</div>';
    // drawn again: you stay on what you were reading when what's above it grew (what isn't linked, once read)
    const body = $('#srp-body'), st = body.scrollTop, nl0 = $('#srp-nl');
    const top0 = nl0 ? nl0.getBoundingClientRect().top - body.getBoundingClientRect().top + st : 0, h0 = nl0 ? nl0.offsetHeight : 0;
    body.innerHTML = h;
    applySrpTab();
    const nl1 = $('#srp-nl');
    if (nl0 && nl1 && st > top0 + h0) body.scrollTop = st + nl1.offsetHeight - h0;
    if (d.scanning) startUnlinkedScan(); // read again (the words are kept: quick)
  }
  /** The report as an Excel workbook: the sheets, the hyperlinks, what's not linked, the history. */
  async function exportSheetIndexExcel() {
    await scanUnlinked().catch(() => {});
    const d = sheetReportData(), rec = d.rec, S = PE.xlsx.ST;
    const nl = d.notLinked || [];
    const once = srpOnce, gr = srpOnceLists(d);
    const onSheets = (g) => sheetsIn(g).map((i) => d.sheetOf(i)).join('\n'), written = (g) => textsIn(g).join(' / ');
    const cols = (list) => list.map(([header, width, style]) => ({ header, width, style }));
    const title = `${d.file} — Sheet index${rec ? ` (indexed ${whenText(rec.when)}${rec.by ? ` by ${rec.by}` : ''})` : ''}`;
    const sheets = [
      {
        name: 'Sheet Index', title,
        columns: cols([['Page', 7, S.intTop], ['Sheet No.', 14, S.top], ['Name', 40, S.wrap], ['Discipline', 22, S.top], ['Floor', 14, S.top], ['Label', 46, S.wrap], ['Read on Title Block', 36, S.wrap], ['Links From', 11, S.intTop], ['Links To', 10, S.intTop], ['Notes', 44, S.wrap]]),
        rows: d.sheets.map((s) => [s.page + 1, s.no, s.name, s.disc, s.floor, s.label, s.read, s.out, s.into, s.notes.join('; ')]),
      },
      ...(d.rec ? [{
        name: 'Not Indexed', title,
        columns: cols([['Page', 7, S.intTop], ['Sheet', 40, S.wrap], ['Status', 16, S.top], ['Why', 70, S.wrap]]),
        rows: d.notIndexed.length ? d.notIndexed.map((x) => [x.page + 1, x.sheet, x.status, x.reasons.join('\n')]) : [[null, 'Every sheet was indexed', '', '']],
      }] : []),
      once ? {
        name: 'Hyperlinks', title,
        columns: cols([['On Sheets', 40, S.wrap], ['Places', 8, S.intTop], ['Written There', 18, S.top], ['Goes To', 40, S.wrap], ['To Page', 9, S.intTop], ['Made By', 14, S.top]]),
        rows: gr.links.map((g) => [onSheets(g), g.all.length, written(g), d.sheetOf(g.to), g.to + 1, [...new Set(g.all.map((x) => x.by))].join(', ')]),
      } : {
        name: 'Hyperlinks', title,
        columns: cols([['On Sheet', 40, S.wrap], ['On Page', 9, S.intTop], ['Written There', 18, S.top], ['Goes To', 40, S.wrap], ['To Page', 9, S.intTop], ['Made By', 14, S.top]]),
        rows: d.links.map((l) => [d.sheetOf(l.page), l.page + 1, l.text, d.sheetOf(l.to), l.to + 1, l.by]),
      },
    ];
    if (nl.length || d.unlinked.length || d.left.length) {
      sheets.push(once ? {
        name: 'Not Linked', title,
        columns: cols([['On Sheets', 40, S.wrap], ['Places', 8, S.intTop], ['Written There', 18, S.top], ['Why', 40, S.wrap], ['Status', 40, S.wrap]]),
        rows: [...gr.notlinked.map((g) => [onSheets(g), g.all.length, written(g), `No hyperlink on it (it names ${d.sheetOf(g.target)})`, 'Not linked']), ...gr.unlinked.map((g) => [onSheets(g), g.all.length, written(g), 'Not in this set', g.statusLong]), ...gr.left.map((g) => [onSheets(g), g.all.length, written(g), `Left out in the review (to ${d.sheetOf(g.to)})`, leftStatus(g).long])],
      } : {
        name: 'Not Linked', title,
        columns: cols([['On Sheet', 40, S.wrap], ['On Page', 9, S.intTop], ['Written There', 18, S.top], ['Why', 40, S.wrap], ['Status', 40, S.wrap]]),
        rows: [...nl.map((l) => [d.sheetOf(l.page), l.page + 1, l.text, `No hyperlink on it (it names ${d.sheetOf(l.target)})`, 'Not linked']), ...d.unlinked.map((l) => [d.sheetOf(l.page), l.page + 1, l.text, 'Not in this set', l.statusLong]), ...d.left.map((l) => [d.sheetOf(l.page), l.page + 1, l.text, `Left out in the review (to ${d.sheetOf(l.to)})`, l.statusLong])],
      });
    }
    if (d.runs.length) {
      sheets.push({
        name: 'History', title,
        columns: cols([['When', 18, S.date], ['By', 18], ['Sheets', 9, S.int], ['Numbered', 11, S.int], ['Hyperlinks', 12, S.int]]),
        rows: d.runs.map((r) => [new Date(r.when), r.by || '', r.sheets, r.numbered, r.links]),
      });
    }
    const blob = PE.xlsx.workbook(sheets);
    const name = `${baseName().replace(/-(markup|flattened)$/i, '')}-sheet-index.xlsx`;
    await deliverFile(blob, name, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Sheet index ready');
  }
  /** The report for the PDF: the same tables. */
  function sheetIndexPdfData() {
    const d = sheetReportData(), rec = d.rec;
    const once = srpOnce, gr = srpOnceLists(d);
    const onSheets = (g) => sheetsIn(g).map((i) => sheetNoOf(pageLabel(i)) || d.sheetOf(i)).join(', ');
    const written = (g, blank) => `${shortestIn(g) || blank || ''}${g.all.length > 1 ? `  ×${g.all.length}` : ''}`;
    const nlT = once ? gr.notlinked.map((g) => [sheetsIn(g).length === 1 ? d.sheetOf(g.page) : onSheets(g), written(g), d.sheetOf(g.target)]) : (d.notLinked || []).map((l) => [d.sheetOf(l.page), l.text, d.sheetOf(l.target)]);
    const lkT = once ? gr.links.map((g) => [sheetsIn(g).length === 1 ? d.sheetOf(g.page) : onSheets(g), written(g, '—'), d.sheetOf(g.to), [...new Set(g.all.map((x) => x.by))].join(', ')]) : d.links.map((l) => [d.sheetOf(l.page), l.text || '—', d.sheetOf(l.to), l.by]);
    const unT = once ? gr.unlinked.map((g) => [sheetsIn(g).length === 1 ? d.sheetOf(g.page) : onSheets(g), written(g), g.statusLong]) : d.unlinked.map((l) => [d.sheetOf(l.page), l.text, l.statusLong]);
    const lfT = once ? gr.left.map((g) => [sheetsIn(g).length === 1 ? d.sheetOf(g.page) : onSheets(g), written(g), d.sheetOf(g.to), leftStatus(g).long]) : d.left.map((l) => [d.sheetOf(l.page), l.text, d.sheetOf(l.to), l.statusLong]);
    const cnt = (g, n, what) => (once ? onceCount(g.length, n, what) : String(n));
    return {
      title: 'Sheet Index',
      subtitle: `${d.file} · ${rec ? `indexed by Auto Sheets on ${whenText(rec.when)}${rec.by ? ` by ${rec.by}` : ''}` : 'not indexed with Auto Sheets yet'} · printed ${whenText(new Date().toISOString())}`,
      summary: `${d.sheets.length} sheets · ${d.sheets.filter((x) => x.no).length} numbered · ${d.links.length} hyperlinks${d.notLinked ? ` · ${d.notLinked.length} not linked` : ''}${rec ? ` · ${d.notIndexed.length} could not be indexed` : ''}${d.unlinked.length ? ` · ${d.unlinked.length} not in this set${d.unlinked.some((l) => l.checked) ? ` (${d.unlinked.filter((l) => l.checked).length} checked)` : ''}` : ''}${d.left.length ? ` · ${d.left.length} left out${d.left.some((l) => l.checked) ? ` (${d.left.filter((l) => l.checked).length} checked)` : ''}` : ''}`,
      tables: [
        ...(rec ? [{ title: `Could not be indexed (${d.notIndexed.length})`, cols: [['Page', 40], ['Sheet', 210], ['Status', 100], ['Why', 370]], rows: d.notIndexed.map((x) => [String(x.page + 1), x.sheet, x.status, x.reason]) }] : []),
        ...(d.notLinked && d.notLinked.length ? [{ title: `Not linked (${cnt(gr.notlinked, d.notLinked.length)})`, cols: [['On sheet', 280], ['Written there', 130], ['Would go to', 310]], rows: nlT }] : []),
        { title: `Sheets (${d.sheets.length})`, cols: [['Page', 30], ['Sheet no.', 70], ['Name', 150], ['Discipline', 84], ['Floor', 62], ['Read on its title block', 130], ['Links from', 40], ['Links to', 38], ['Notes', 116]], rows: d.sheets.map((s) => [String(s.page + 1), s.no || '—', s.name, s.disc, s.floor, s.read, String(s.out), String(s.into), s.notes.join('; ')]) },
        { title: `Hyperlinks (${d.links.length ? cnt(gr.links, d.links.length, 'link') : 0})`, cols: [['On sheet', 240], ['Written there', 90], ['Goes to', 240], ['Made by', 150]], rows: lkT },
        ...(d.unlinked.length ? [{ title: `Not in this set (${cnt(gr.unlinked, d.unlinked.length)})`, cols: [['On sheet', 270], ['Written there', 130], ['Status', 320]], rows: unT }] : []),
        ...(d.left.length ? [{ title: `Left out in the review (${cnt(gr.left, d.left.length)})`, cols: [['On sheet', 210], ['Written there', 100], ['Would have gone to', 210], ['Status', 200]], rows: lfT }] : []),
        ...(d.runs.length ? [{ title: `Indexing history (${d.runs.length})`, cols: [['When', 200], ['By', 200], ['Sheets', 100], ['Numbered', 110], ['Hyperlinks', 110]], rows: d.runs.map((r) => [whenText(r.when), r.by || '', String(r.sheets), String(r.numbered), String(r.links)]) }] : []),
      ],
    };
  }
  /* ---------------- schedules and keynotes: what the tags on the plans name ---------------- */
  state.showTags = store.get('pe:showTags', false);
  // the kinds, each with the headings its schedules start with (one read from the drawing keeps its own)
  const SCHED_KINDS = [
    { k: 'lighting', name: 'Lighting Fixture Schedule', cols: ['Type', 'Manufacturer / Catalog No.', 'Description', 'Location', 'Lamp', 'Dimming', 'Input Wattage', 'Voltage', 'Mounting', 'Notes'], re: /\b(LIGHT(ING)?|LUMINAIRES?)\b/i },
    { k: 'keynotes', name: 'Keynotes', cols: ['Key', 'Note'], re: /\bKEY\s*(ED\s*)?NOTES?\b|\bSHEET\s+NOTES\b/i, sheet: true },
    { k: 'plumbing', name: 'Plumbing Fixture Schedule', cols: ['Mark', 'Fixture', 'Manufacturer / Model', 'Mounting', 'CW', 'HW', 'Waste', 'Vent', 'Remarks'], re: /\bPLUMBING\b/i },
    { k: 'door', name: 'Door Schedule', cols: ['Mark', 'Width', 'Height', 'Thickness', 'Door Type', 'Material', 'Finish', 'Frame', 'Hardware Set', 'Fire Rating', 'Remarks'], re: /\bDOORS?\b/i },
    { k: 'window', name: 'Window Schedule', cols: ['Mark', 'Width', 'Height', 'Type', 'Material', 'Glazing', 'Remarks'], re: /\bWINDOWS?\b/i },
    { k: 'finish', name: 'Finish Schedule', cols: ['Code', 'Material', 'Manufacturer', 'Product / Color', 'Size', 'Location', 'Remarks'], re: /\bFINISH(ES)?\b/i },
    { k: 'electrical', name: 'Electrical Equipment Schedule', cols: ['Tag', 'Description', 'Voltage', 'Amps', 'Phase', 'Mounting', 'Fed From', 'Remarks'], re: /\b(PANEL(BOARD)?S?|ELECTRICAL\s+EQUIPMENT|SWITCHBOARDS?)\b/i },
    { k: 'mechanical', name: 'Mechanical Equipment Schedule', cols: ['Tag', 'Equipment', 'Manufacturer / Model', 'Capacity', 'Airflow (CFM)', 'Electrical (V/Ph/Hz)', 'Weight', 'Remarks'], re: /\b(MECHANICAL|HVAC|EQUIPMENT|FANS?|AIR\s+HANDL\w*|UNITS?|DIFFUSERS?|GRILLES?|REGISTERS?)\b/i },
    { k: 'custom', name: 'Schedule', cols: ['Key', 'Description'] },
  ];
  const kindOf = (k) => SCHED_KINDS.find((x) => x.k === k) || SCHED_KINDS[SCHED_KINDS.length - 1];
  const kindLabel = (x) => (x.k === 'custom' ? 'Other (your own headings)' : x.name);
  /** What kind a schedule is, from its title (else its headings). */
  function kindFrom(title, cols) {
    const hit = SCHED_KINDS.find((x) => x.re && x.re.test(title || ''));
    if (hit) return hit.k;
    const h = (cols || []).join(' ');
    if (/\b(LAMP|LUMENS?|WATTAGE)\b/i.test(h)) return 'lighting';
    if (/\b(HARDWARE|FRAME)\b/i.test(h)) return 'door';
    return 'custom';
  }
  let schedVer = 0; // the schedules (or the sheets' disciplines) changed: the tags found again
  const schedId = () => 'sc' + Math.random().toString(36).slice(2, 9);
  /** A schedule as kept: its rows as wide as its headings, its tags in one of its columns. */
  function normSchedule(s) {
    if (!s || !Array.isArray(s.cols) || !Array.isArray(s.rows) || !s.cols.length) return null;
    const cols = s.cols.map((c) => String(c == null ? '' : c));
    const rows = s.rows.filter(Array.isArray).map((r) => cols.map((_, c) => String(r[c] == null ? '' : r[c])));
    const kd = kindOf(s.kind);
    const o = {
      ...s, id: s.id || schedId(), kind: kd.k, name: String(s.name || kd.name), cols, rows, key: Math.max(0, Math.min(cols.length - 1, +s.key || 0)),
      scope: ['all', 'disc', 'sheet'].includes(s.scope) ? s.scope : 'all', disc: s.disc || '', pages: Array.isArray(s.pages) ? s.pages.filter((i) => Number.isInteger(i)) : [],
      parts: Array.isArray(s.parts) ? s.parts.filter((p) => p && Number.isInteger(p.page) && p.box) : [],
      notes: Array.isArray(s.notes) ? s.notes.map((n) => String(n || '').trim()).filter(Boolean) : [],
    };
    if (!(typeof o.group === 'string' && o.group && o.group !== o.id)) delete o.group; // the schedule it's a table of
    if (typeof o.folder === 'string' && o.folder.trim()) o.folder = o.folder.trim(); // the folder you filed it in
    else delete o.folder;
    // the words on the plans you said aren't its tags (left out of its count): page|x|y of each
    if (Array.isArray(o.skip) && o.skip.length) o.skip = [...new Set(o.skip.filter((x) => typeof x === 'string'))];
    else delete o.skip;
    return o;
  }
  /** A name no other schedule has: Lighting Fixture Schedule (2)… */
  function freeName(name, except) {
    const taken = new Set((state.schedules || []).filter((x) => x !== except).map((x) => String(x.name || '').toLowerCase()));
    if (!taken.has(String(name).toLowerCase())) return name;
    let k = 2;
    while (taken.has(`${name} (${k})`.toLowerCase())) k++;
    return `${name} (${k})`;
  }
  const discOfPage = (i) => {
    const sg = sheetGroups();
    return (sg[i] && sg[i].disc) || '';
  };
  /** Where a schedule's tags are looked for: its sheet, its discipline's sheets, or every sheet. */
  const schedOn = (s, i, disc) => s.scope === 'all' || (s.scope === 'sheet' && s.pages.includes(i)) || (s.scope === 'disc' && !!s.disc && disc(i) === s.disc);
  function scopeFor(kd, i) {
    const d = discOfPage(i);
    return kd.sheet ? { scope: 'sheet', pages: [i], disc: d } : d ? { scope: 'disc', disc: d, pages: [i] } : { scope: 'all', disc: '', pages: [i] };
  }
  /** Pages deleted or inserted: each schedule stays with its sheets. */
  function shiftSchedules(at, delta) {
    const fix = (p) => (delta < 0 && p === at ? null : p >= at ? p + delta : p);
    for (const s of state.schedules || []) {
      s.pages = s.pages.map(fix).filter((p) => p != null);
      s.parts = s.parts.map((p) => ({ ...p, page: fix(p.page) })).filter((p) => p.page != null);
      if (s.skip) {
        // the words left out of its count: with their sheets (gone with a sheet taken out)
        s.skip = s.skip.map((k) => { const [pg, ...xy] = k.split('|'), q = fix(+pg); return q == null ? null : [q, ...xy].join('|'); }).filter(Boolean);
        if (!s.skip.length) delete s.skip;
      }
    }
    schedVer++;
  }
  /** After the schedules changed: kept with the drawing (and saved into the PDF), the tags as they are now. */
  function schedChanged(opts) {
    state.schedulesWhen = new Date().toISOString();
    schedVer++;
    state.dirty = true;
    state.editVersion = (state.editVersion || 0) + 1;
    schedulePrebuild();
    updateTitle();
    updateUndoButtons();
    persist();
    schedulesShown(opts);
  }
  function schedulesShown(opts) {
    hideTagCard();
    for (const i of visible) tagsInView(i);
    if (!(opts && opts.keepWindow) && !$('#schedules').hidden) renderSchedules();
  }

  /* ---- reading a schedule from the drawing: its ruled lines (when it has them) and its words ---- */
  const mergeSpans = (spans) => {
    const out = [];
    for (const p of spans.slice().sort((a, b) => a[0] - b[0])) {
      const l = out[out.length - 1];
      if (l && p[0] <= l[1] + 1) l[1] = Math.max(l[1], p[1]);
      else out.push([p[0], p[1]]);
    }
    return out;
  };
  /** Lines at (about) one place as one — a thick one drawn as a thin box, or in strokes — with the stretches it covers. */
  function lineGroups(list) {
    list.sort((p, q) => p.at - q.at);
    const out = [];
    for (const l of list) {
      const c = out[out.length - 1];
      if (c && l.at - c.last <= 1.5) {
        c.parts.push([l.a0, l.a1]);
        c.last = l.at;
        c.sum += l.at;
        c.n++;
      } else out.push({ parts: [[l.a0, l.a1]], last: l.at, sum: l.at, n: 1 });
    }
    return out.map((c) => {
      const parts = mergeSpans(c.parts);
      return { at: c.sum / c.n, parts, len: parts.reduce((t, p) => t + p[1] - p[0], 0) };
    });
  }
  const coverOf = (ln, a, b) => ln.parts.reduce((t, p) => t + Math.max(0, Math.min(b, p[1]) - Math.max(a, p[0])), 0);
  /** The ruled lines of a page inside a box: across (rows) and up and down (columns). */
  async function ruledLinesIn(i, box) {
    let ci = contentIndex.get(i);
    if (!ci || !ci.ready) ci = await buildContentIndex(i);
    const H = [], V = [];
    if (ci && ci.S && ci.grid) {
      const S = ci.S, seen = new Set();
      const gx0 = Math.floor(box.x / CELL), gx1 = Math.floor((box.x + box.w) / CELL), gy0 = Math.floor(box.y / CELL), gy1 = Math.floor((box.y + box.h) / CELL);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gy = gy0; gy <= gy1; gy++) {
          const list = ci.grid.get(cellKey(gx, gy));
          if (!list) continue;
          for (const k of list) {
            if (seen.has(k)) continue;
            seen.add(k);
            const x1 = S[4 * k], y1 = S[4 * k + 1], x2 = S[4 * k + 2], y2 = S[4 * k + 3];
            if (Math.abs(y1 - y2) <= 0.6 && Math.abs(x1 - x2) > 2) {
              const y = (y1 + y2) / 2, a0 = Math.max(box.x, Math.min(x1, x2)), a1 = Math.min(box.x + box.w, Math.max(x1, x2));
              if (y >= box.y - 0.5 && y <= box.y + box.h + 0.5 && a1 - a0 > 1) H.push({ at: y, a0, a1 });
            } else if (Math.abs(x1 - x2) <= 0.6 && Math.abs(y1 - y2) > 2) {
              const x = (x1 + x2) / 2, a0 = Math.max(box.y, Math.min(y1, y2)), a1 = Math.min(box.y + box.h, Math.max(y1, y2));
              if (x >= box.x - 0.5 && x <= box.x + box.w + 0.5 && a1 - a0 > 1) V.push({ at: x, a0, a1 });
            }
          }
        }
      }
    }
    return { hs: lineGroups(H), vs: lineGroups(V) };
  }
  /** The words inside a box, upright (as a schedule's are). */
  function wordsIn(pw, box) {
    const out = [];
    for (const ph of pw.phrases) {
      if (Math.abs(ph.dir[1]) > 0.17 || ph.dir[0] < 0) continue;
      for (const tk of ph.tokens) {
        const b = tk.box, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        if (cx < box.x || cx > box.x + box.w || cy < box.y || cy > box.y + box.h) continue;
        out.push({ t: tk.t, x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h, cx, cy, h: ph.h, ph });
      }
    }
    return out;
  }
  /** Words as lines, top to bottom (each line's words left to right). */
  function wordLines(ws) {
    const lines = [];
    for (const w of ws.slice().sort((a, b) => a.cy - b.cy || a.x0 - b.x0)) {
      const L = lines.find((l) => Math.abs(l.cy - w.cy) < Math.max(l.h, w.h) * 0.45);
      if (L) {
        L.ws.push(w);
        L.x0 = Math.min(L.x0, w.x0);
        L.x1 = Math.max(L.x1, w.x1);
      } else lines.push({ cy: w.cy, h: w.h, ws: [w], x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1 });
    }
    for (const L of lines) {
      L.ws.sort((a, b) => a.x0 - b.x0);
      L.y0 = Math.min(...L.ws.map((w) => w.y0));
      L.y1 = Math.max(...L.ws.map((w) => w.y1));
      L.text = L.ws.map((w) => w.t).join(' ');
    }
    return lines.sort((a, b) => a.cy - b.cy);
  }
  /** A cell's lines as one text: a word the cell's edge cut in two, or one broken at a / or before a ), joined up again;
   *  the others with a space. A word was cut when its line, one word, fills the cell — as wide as the column's widest
   *  line, to less than a letter (a word that wrapped leaves more room than that), and most of the cell's width. */
  function linesText(lines, inner, cellW) {
    let out = '', prev = null;
    for (const L of lines) {
      if (!prev) out = L.text;
      else {
        const pw = prev.x1 - prev.x0, nx = L.ws[0], letter = nx ? (nx.x1 - nx.x0) / Math.max(1, nx.t.length) : prev.h * 0.5;
        const cut = prev.ws.length === 1 && inner > 0 && inner - pw < letter * 0.75 && (!cellW || pw >= cellW * 0.75) && /[A-Za-z0-9]$/.test(out) && /^[A-Za-z0-9]/.test(L.text);
        const glue = cut || /^[)\]},.;:%/]/.test(L.text) || /\S[/(]$/.test(out);
        out += (glue ? '' : ' ') + L.text;
      }
      prev = L;
    }
    return out.replace(/\s+/g, ' ').trim();
  }
  const HEADER_WORD = /\b(TYPE|MARK|TAG|KEY|NO\.?|SYMBOL|DESCRIPTION|MANUFACTURER|MODEL|CATALOG(UE)?|REMARKS|NOTES?|LOCATION|LAMPS?|VOLT(AGE|S)?|WATT(AGE|S)?|MOUNTING|FINISH|MATERIAL|WIDTH|HEIGHT|SIZE|QTY|QUANTITY|CAPACITY|HARDWARE|FRAME|RATING|COLOR|ITEM|DIMMING|FIXTURE|EQUIPMENT|PRODUCT)\b/i;
  /** A row of headings: short ones, each naming its column (TYPE, MANUFACTURER/CATALOGUE NUMBER) — not a line item's
   *  values, with their numbers (catalog numbers, sizes, wattages) and sentences ("Wall pack LED fixture. Fixture to
   *  be listed for wet location…" names words schedules head columns with, but it's a description). */
  function looksLikeHeader(vals) {
    const f = vals.map((v) => String(v || '').trim()).filter(Boolean);
    if (f.length < 2) return false;
    const heading = (v) => v.length <= 40 && v.split(/\s+/).length <= 5 && !/\d/.test(v) && (HEADER_WORD.test(v) || !/[a-z]/.test(v));
    // (a sentence ends in a word and a stop — not an abbreviation: DOOR No., MODEL No.)
    const value = (v) => /\d/.test(v) || v.length > 40 || /[a-z]{3,}\.(\s|$)/.test(v);
    return f.filter(heading).length >= f.length * 0.6 && f.filter(value).length <= f.length * 0.25;
  }
  /** Rows of a table to its title, headings and rows: a band across the top is its title, its first row of headings
   *  (two of them, as one) its columns; bands across further down (a part's heading, its notes) aren't rows. */
  function tableParts(bands, nCols) {
    let k = 0, title = '', header = null;
    while (k < bands.length && bands[k].wide) {
      if (!title) title = bands[k].text;
      k++;
    }
    if (k < bands.length && looksLikeHeader(bands[k].vals)) {
      header = bands[k].vals.slice();
      k++;
      if (k < bands.length && !bands[k].wide && looksLikeHeader(bands[k].vals) && !bands[k].vals.some((v) => /\d/.test(v))) {
        header = header.map((h, c) => [h, bands[k].vals[c]].filter(Boolean).join(' '));
        k++;
      }
    }
    // its rows — and, at its foot, its notes (NOTES:, 1. All lamps to be 3000 K…): a cell or two where its rows have
    // many, kept as its notes, not rows
    const rest = bands.slice(k).filter((b) => b.wide || b.vals.some(Boolean));
    const filled = (b) => b.vals.filter((v) => String(v || '').trim()).length;
    const med = median(rest.filter((b) => !b.wide).map(filled));
    let end = rest.length;
    while (end > 0 && (rest[end - 1].wide || (med >= 4 && filled(rest[end - 1]) <= Math.max(2, med * 0.4)))) end--;
    const data = rest.slice(0, end).filter((b) => !b.wide).map((b) => b.vals.slice(0, nCols));
    const notes = rest.slice(end).map((b) => (b.wide ? b.text : b.vals.filter(Boolean).join(' '))).map((t) => String(t || '').trim()).filter((t) => t && !/^notes?\s*:?$/i.test(t));
    return { title, header, data, nCols, notes };
  }
  /** A table read from its ruled lines: its rows between the lines across, its cells between the lines up and down
   *  that are there in that row (a title's row has none inside). */
  function latticeRead(words, hs, vs) {
    const xsW = words.map((w) => [w.x0, w.x1]), wx0 = Math.min(...xsW.map((x) => x[0])), wx1 = Math.max(...xsW.map((x) => x[1]));
    const wy0 = Math.min(...words.map((w) => w.y0)), wy1 = Math.max(...words.map((w) => w.y1));
    const vx = vs.map((v) => v.at), W = Math.max(wx1, ...vx) - Math.min(wx0, ...vx);
    const rowLines = hs.filter((h) => h.len >= W * 0.5).map((h) => h.at);
    if (rowLines.length < 2) return null;
    const top = Math.min(rowLines[0], wy0 - 0.5), bot = Math.max(rowLines[rowLines.length - 1], wy1 + 0.5);
    const colLines = vs.filter((v) => v.len >= (bot - top) * 0.25);
    if (colLines.length < 3) return null;
    const gx = colLines.map((v) => v.at);
    const lineAt = new Map(colLines.map((v) => [v.at, v]));
    if (wx0 < gx[0] - 0.5) gx.unshift(wx0 - 0.5);
    if (wx1 > gx[gx.length - 1] + 0.5) gx.push(wx1 + 0.5);
    const nCols = gx.length - 1;
    const ys = [top, ...rowLines, bot].sort((a, b) => a - b);
    const raw = [];
    for (let r = 0; r + 1 < ys.length; r++) {
      const y0 = ys[r], y1 = ys[r + 1];
      if (y1 - y0 < 2) continue;
      const ws = words.filter((w) => w.cy > y0 && w.cy < y1);
      if (!ws.length) continue;
      const present = gx.map((x, k) => k === 0 || k === gx.length - 1 || !lineAt.has(x) || coverOf(lineAt.get(x), y0, y1) >= (y1 - y0) * 0.6);
      const cells = [];
      let c0 = 0;
      for (let k = 1; k < gx.length; k++) {
        if (!present[k]) continue;
        cells.push({ c0, c1: k, lines: wordLines(ws.filter((w) => w.cx > gx[c0] && w.cx < gx[k])) });
        c0 = k;
      }
      raw.push(cells);
    }
    // each column's widest line (a word cut by its edge is as wide), not counting one that runs out of its cell
    const cellW = (c) => gx[c.c1] - gx[c.c0];
    const full = new Array(nCols).fill(0);
    for (const cells of raw) for (const c of cells) if (c.c1 - c.c0 === 1) for (const L of c.lines) if (L.x1 - L.x0 <= cellW(c) - 1) full[c.c0] = Math.max(full[c.c0], L.x1 - L.x0);
    const bands = raw.map((cells) => {
      const filled = cells.filter((c) => c.lines.length);
      const vals = new Array(nCols).fill('');
      for (const c of filled) vals[c.c0] = linesText(c.lines, c.c1 - c.c0 === 1 ? full[c.c0] : Math.max(...c.lines.map((L) => L.x1 - L.x0)), cellW(c));
      const wide = filled.length === 1 && filled[0].c1 - filled[0].c0 >= Math.max(2, nCols * 0.6);
      return { wide, vals, text: wide ? vals[filled[0].c0] : '' };
    });
    return tableParts(bands, nCols);
  }
  // a keynote's number at the start of its line: 1, 12, 3E, (4), 5.
  const KEY_START = /^\(?(\d{1,3}[A-Z]?|[A-Z]\d{0,2})[.):]?$/;
  /** A list of keynotes (1. PROVIDE…, 2. …): each from its number to the next. */
  function listRead(words) {
    const lines = wordLines(words);
    // a note's text starts just after its number, on its line (in a table, the next column's is far off)
    const starts = lines.filter((L) => KEY_START.test(L.ws[0].t) && L.ws.length > 1 && L.ws[1].x0 - L.ws[0].x1 <= L.h * 3.5);
    if (starts.length < 2 || starts.length < lines.filter((L) => KEY_START.test(L.ws[0].t)).length * 0.6) return null;
    const x0 = Math.min(...starts.map((L) => L.ws[0].x0));
    const keys = starts.filter((L) => L.ws[0].x0 <= x0 + Math.max(4, L.h * 1.5));
    if (keys.length < 2) return null;
    const data = [];
    let title = '', cur = null;
    for (const L of lines) {
      if (keys.includes(L)) {
        cur = [L.ws[0].t.replace(/^\(|[.):]+$/g, ''), [{ ...L, ws: L.ws.slice(1), text: L.ws.slice(1).map((w) => w.t).join(' '), x0: L.ws[1] ? L.ws[1].x0 : L.x1 }]];
        data.push(cur);
      } else if (cur) cur[1].push(L);
      else title = title ? title : L.text;
    }
    const widest = Math.max(...data.flatMap((d) => d[1].map((L) => L.x1 - L.x0)), 0);
    return { title, header: ['Key', 'Note'], data: data.map(([k, ls]) => [k, linesText(ls.filter((L) => L.text), widest)]), nCols: 2, list: true };
  }
  /** A table with no ruled lines: its columns where the text stands (the gaps no line crosses), its rows by the
   *  first column's tags — each other column's lines, as a block, to the row it stands by. */
  function streamRead(words) {
    const lines = wordLines(words);
    if (lines.length < 2) return null;
    // phrases (text with a gap between, apart) as the pieces of a line in each column
    const pieces = [];
    for (const L of lines) {
      let cur = null;
      for (const w of L.ws) {
        if (cur && w.x0 - cur.x1 <= w.h * 1.1) {
          cur.ws.push(w);
          cur.x1 = w.x1;
        } else pieces.push((cur = { ws: [w], x0: w.x0, x1: w.x1, cy: L.cy, h: L.h, y0: L.y0, y1: L.y1 }));
      }
    }
    const tableW = Math.max(...pieces.map((p) => p.x1)) - Math.min(...pieces.map((p) => p.x0));
    const narrow = pieces.filter((p) => p.x1 - p.x0 < tableW * 0.5);
    const cols = mergeSpans(narrow.map((p) => [p.x0 - p.h * 0.3, p.x1 + p.h * 0.3]));
    if (cols.length < 2) return null;
    const colOf = (p) => cols.findIndex((c) => (p.x0 + p.x1) / 2 >= c[0] && (p.x0 + p.x1) / 2 <= c[1]);
    const anchors = pieces.filter((p) => colOf(p) === 0 && p.x1 - p.x0 < tableW * 0.5).sort((a, b) => a.cy - b.cy);
    if (anchors.length < 2) return null;
    const rows = anchors.map(() => cols.map(() => []));
    for (let c = 1; c < cols.length; c++) {
      // the column's lines as blocks (lines close together), a block cut where it stands by two rows
      const ps = pieces.filter((p) => colOf(p) === c).sort((a, b) => a.cy - b.cy);
      const blocks = [];
      for (const p of ps) {
        const b = blocks[blocks.length - 1];
        if (b && p.y0 - b.y1 < p.h * 0.8) {
          b.ps.push(p);
          b.y1 = p.y1;
        } else blocks.push({ ps: [p], y0: p.y0, y1: p.y1 });
      }
      for (const b of blocks) {
        const inside = anchors.map((a, k) => (a.cy >= b.y0 - a.h * 0.2 && a.cy <= b.y1 + a.h * 0.2 ? k : -1)).filter((k) => k >= 0);
        for (const p of b.ps) {
          let k;
          if (inside.length > 1) {
            k = inside.reduce((best, j) => (Math.abs(anchors[j].cy - p.cy) < Math.abs(anchors[best].cy - p.cy) ? j : best), inside[0]);
          } else if (inside.length === 1) k = inside[0];
          else {
            const mid = (b.y0 + b.y1) / 2;
            k = anchors.reduce((best, a, j) => (Math.abs(a.cy - mid) < Math.abs(anchors[best].cy - mid) ? j : best), 0);
          }
          rows[k][c].push(p);
        }
      }
    }
    const asLine = (p) => ({ ws: p.ws, x0: p.x0, x1: p.x1, h: p.h, cy: p.cy, text: p.ws.map((w) => w.t).join(' ') });
    const full = cols.map((_, c) => Math.max(0, ...pieces.filter((p) => colOf(p) === c).map((p) => p.x1 - p.x0)));
    const bands = anchors.map((a, k) => {
      const vals = cols.map((_, c) => (c === 0 ? a.ws.map((w) => w.t).join(' ') : linesText(rows[k][c].map(asLine), full[c])));
      return { wide: false, vals, text: '' };
    });
    // above the first row: the title (a line across the top)
    const firstY = anchors[0].y0, titleP = pieces.filter((p) => p.y1 < firstY && p.x1 - p.x0 >= tableW * 0.3);
    if (titleP.length) bands.unshift({ wide: true, vals: [], text: titleP.map((p) => p.ws.map((w) => w.t).join(' ')).join(' ') });
    return tableParts(bands, cols.length);
  }
  /** The ruled tables inside a box: the lines that meet one another, each set a table of its own — two side by side
   *  (a schedule and its next part), or one under another. Each with how many lines across and up and down it has. */
  function tableRegions(hs, vs) {
    const parts = [];
    for (const h of hs) for (const [a0, a1] of h.parts) if (a1 - a0 >= 6) parts.push({ x0: a0, x1: a1, y0: h.at, y1: h.at, h: true });
    for (const v of vs) for (const [a0, a1] of v.parts) if (a1 - a0 >= 6) parts.push({ x0: v.at, x1: v.at, y0: a0, y1: a1, h: false });
    if (parts.length > 4000) return []; // a box round a whole drawing's linework: not a table
    const up = parts.map((_, k) => k);
    const root = (k) => (up[k] === k ? k : (up[k] = root(up[k])));
    const tol = 2;
    for (let a = 0; a < parts.length; a++) {
      const p = parts[a];
      for (let b = a + 1; b < parts.length; b++) {
        const q = parts[b];
        if (p.h === q.h || p.x0 - tol > q.x1 || q.x0 - tol > p.x1 || p.y0 - tol > q.y1 || q.y0 - tol > p.y1) continue;
        const ra = root(a), rb = root(b);
        if (ra !== rb) up[ra] = rb;
      }
    }
    const sets = new Map();
    parts.forEach((p, k) => {
      const r = root(k), t = sets.get(r) || { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, nh: 0, nv: 0 };
      t.x0 = Math.min(t.x0, p.x0);
      t.y0 = Math.min(t.y0, p.y0);
      t.x1 = Math.max(t.x1, p.x1);
      t.y1 = Math.max(t.y1, p.y1);
      if (p.h) t.nh++;
      else t.nv++;
      sets.set(r, t);
    });
    return [...sets.values()].filter((t) => t.nh >= 2 && t.nv >= 2 && t.x1 - t.x0 > 20 && t.y1 - t.y0 > 10).map((t) => ({ x: t.x0, y: t.y0, w: t.x1 - t.x0, h: t.y1 - t.y0, nh: t.nh, nv: t.nv }));
  }
  /** The ruled lines inside a stretch: those at between b0 and b1, their parts cut to a0–a1. */
  function clipLines(groups, a0, a1, b0, b1) {
    const out = [];
    for (const g of groups) {
      if (g.at < b0 || g.at > b1) continue;
      const parts = g.parts.map(([p, q]) => [Math.max(p, a0), Math.min(q, a1)]).filter(([p, q]) => q - p > 1);
      if (parts.length) out.push({ at: g.at, parts, len: parts.reduce((t, p) => t + p[1] - p[0], 0) });
    }
    return out;
  }
  /** Several tables in the box: each read on its own, in reading order. The next ones with no headings of their own
   *  (or the same headings) and as many columns go on as more rows of the first; any other is a schedule of its own. */
  function readRegions(words, hs, vs, regions) {
    const order = regions.slice().sort((a, b) => (a.y < b.y + b.h && b.y < a.y + a.h ? a.x - b.x : a.y - b.y));
    const tables = [];
    for (const r of order) {
      const x0 = r.x - 1.5, x1 = r.x + r.w + 1.5, y0 = r.y - 1.5, y1 = r.y + r.h + 1.5;
      const ws = words.filter((w) => w.cx >= x0 && w.cx <= x1 && w.cy >= y0 && w.cy <= y1);
      if (!ws.length) continue;
      const t = latticeRead(ws, clipLines(hs, x0, x1, y0, y1), clipLines(vs, y0, y1, x0, x1));
      if (t && t.data.length) tables.push({ ...t, box: { x: r.x, y: r.y, w: r.w, h: r.h } });
    }
    if (!tables.length) return null;
    const base = { ...tables[0], data: tables[0].data.slice(), notes: (tables[0].notes || []).slice(), joined: 1, extra: [], boxes: [tables[0].box] };
    const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
    for (let t of tables.slice(1)) {
      // as many columns as the first, but other headings: its first row is a line item (its next part has no
      // headings of its own: the first's go on)
      if (t.nCols === base.nCols && t.header && base.header && !t.header.every((h, k) => same(h, base.header[k]))) t = { ...t, data: [t.header, ...t.data], header: null };
      if (t.nCols === base.nCols && (!t.header || !base.header || t.header.every((h, k) => same(h, base.header[k])))) {
        base.data.push(...t.data);
        base.notes.push(...(t.notes || []));
        base.boxes.push(t.box);
        base.joined++;
      } else base.extra.push(t);
    }
    return base;
  }
  /** Read the schedule inside a box of a page (its table): its title, headings and rows. */
  async function readTableAt(i, box) {
    const pw = await pageWords(i);
    const words = wordsIn(pw, box);
    if (!words.length) return { error: 'notext' };
    const { hs, vs } = await ruledLinesIn(i, box);
    const regions = tableRegions(hs, vs);
    let t = regions.length > 1 ? readRegions(words, hs, vs, regions) : null;
    if (!t) t = latticeRead(words, hs, vs);
    // a list of notes (1. …, 2. …) — not in a ruled table of columns (a box round it is fine)
    if (!t && !regions.some((r) => r.nv >= 3)) t = listRead(words);
    if (!t) t = streamRead(words);
    if (!t || !t.data.length) return { error: 'norows' };
    return t;
  }

  /* ---- Read from the drawing: drag a box around the schedule ---- */
  function startReadSchedule(into) {
    if (!state.doc) return toast('Open a PDF first');
    const lead = typeof into === 'string' ? leadOf(schedById(into)) : null;
    if (!$('#schedules').hidden) closeSchedules();
    hideTagCard();
    if (state.draft) cancelDraft();
    state.pickSchedule = true;
    state.readInto = lead ? lead.id : null; // + A table from the drawing: read as a table of that schedule
    viewer.classList.add('picking-box');
    const tip = lead ? `Drag a box around the table to put in ${lead.name} — its headings too (on any sheet)` : 'Drag a box around the schedule — its whole table, with its headings';
    $('#sched-bar span').textContent = tip;
    $('#sched-bar').hidden = false;
    setHint(tip);
  }
  function cancelReadSchedule() {
    state.pickSchedule = false;
    state.readInto = null;
    viewer.classList.remove('picking-box');
    $('#sched-bar').hidden = true;
    setHint(toolHint(state.tool));
  }
  async function readScheduleIn(i, box) {
    const into = state.readInto ? schedById(state.readInto) : null; // read into a schedule: a table of it
    cancelReadSchedule();
    toast('Reading the schedule…', 6000);
    let t;
    try {
      t = await readTableAt(i, box);
    } catch (e) {
      console.error(e);
      t = { error: 'fail' };
    }
    $('#toast').hidden = true;
    if (t.error) {
      const why = t.error === 'notext'
        ? 'No text in that box: its lettering may be drawn as lines (a scan, or SHX fonts), so it can\'t be read — make the schedule and type it in instead (New schedule…)'
        : t.error === 'norows' ? 'No rows found in that box — draw it round the whole table, its headings too' : 'Couldn\'t read that box';
      toast(why, 6000);
      return null;
    }
    const heads = (x) => (x.header ? x.header.map((h) => titleCase(String(h || '').replace(/[:\s]+$/, '').trim())) : null);
    const named = (x) => titleCase(String(x.title || '').replace(/[:\s]+$/, '').trim());
    const n = t.nCols, cols = heads(t), title = named(t);
    const where = state.pages[i] ? pageLabel(i) : `page ${i + 1}`;
    const bx = { x: r2(box.x), y: r2(box.y), w: r2(box.w), h: r2(box.h) };
    // each table read where it is on the sheet (its lines, and its title over it — inside the box); else the box
    const partOf = (b) => {
      const x0 = b ? Math.max(bx.x, b.x - 6) : 0, y0 = b ? Math.max(bx.y, b.y - 30) : 0;
      const x1 = b ? Math.min(bx.x + bx.w, b.x + b.w + 6) : 0, y1 = b ? Math.min(bx.y + bx.h, b.y + b.h + 6) : 0;
      return { page: i, box: b && x1 - x0 > 4 && y1 - y0 > 4 ? { x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0) } : { ...bx } };
    };
    const parts = t.boxes && t.boxes.length ? t.boxes.map(partOf) : [partOf(null)];
    const lead = into ? leadOf(into) : null;
    // the box's other tables: tables of the schedule they're read with, each its own headings
    const addExtras = (home) => {
      const more = (t.extra || []).map((x) => Object.assign(scheduleOf(x, i, [partOf(x.box)], heads(x), named(x)), { group: home.id }));
      state.schedules.push(...more);
      return more;
    };
    const tablesNote = (more, home) => (more.length ? ` ${more.length} more table${more.length === 1 ? '' : 's'} in the box, in ${home.name} as table${more.length === 1 ? '' : 's'} of ${more.length === 1 ? 'its' : 'their'} own (${more.length === 1 ? 'its' : 'each its'} own headings): ${more.map((x) => x.name).join(', ')}.` : '');
    // more of a schedule that's here: no headings of its own and as many columns, or its headings again (read into a
    // schedule: more of one of its tables — not asked)
    const pool = lead ? tablesOf(lead) : state.schedules || [];
    const same = pool.filter((s) => s.cols.length === n && (!cols || s.cols.every((c, k) => c.toLowerCase() === (cols[k] || '').toLowerCase())));
    if (same.length && (lead || !cols || !title || same.some((s) => s.name.toLowerCase() === title.toLowerCase()))) {
      const s = same.find((x) => x.parts.some((p) => p.page === i)) || same[0];
      const add = lead || await dialog({
        title: 'More of a schedule?',
        html: `<p>${t.data.length} row${t.data.length === 1 ? '' : 's'} read on ${esc(where)}${cols ? '' : ', with no headings of their own'} — as many columns as <b>${esc(s.name)}</b>.</p><p class="muted small">Add them to it (the next part of the same schedule), or make a schedule of their own.</p>`,
        ok: `Add to ${s.name}`,
        cancel: 'A new schedule',
      });
      if (add) {
        pushUndo();
        const fresh = t.data.filter((r) => !s.rows.some((x) => tagKey(x[s.key]) && tagKey(x[s.key]) === tagKey(r[s.key])));
        s.rows.push(...fresh.map((r) => s.cols.map((_, c) => r[c] || '')));
        s.notes = [...new Set([...s.notes, ...(t.notes || [])])];
        s.parts.push(...parts);
        const home = leadOf(s), more = addExtras(home);
        syncGroup(home);
        syncTools(home);
        schedChanged();
        scdJump = tablesOf(home).length > 1 ? s.id : null;
        openSchedules(s.id, { fresh: [s.id, ...more.map((x) => x.id)], note: `${fresh.length} row${fresh.length === 1 ? '' : 's'} read on ${where} added to ${s.name}${fresh.length < t.data.length ? ` (${t.data.length - fresh.length} it had already)` : ''} — check them against the drawing.${tablesNote(more, home)}` });
        return s;
      }
    }
    pushUndo();
    const s = scheduleOf(t, i, parts, cols, title);
    if (lead) s.group = lead.id;
    state.schedules = [...(state.schedules || []), s];
    const home = lead || s, more = addExtras(home), ts = tablesOf(home);
    syncGroup(home);
    schedTools(home);
    schedChanged();
    const joined = t.joined > 1 ? ` — its ${t.joined} tables side by side read as one` : '';
    const inIt = lead ? ` — in ${lead.name} as table ${ts.indexOf(s) + 1} of ${ts.length}, its own headings` : '';
    scdJump = lead ? s.id : null;
    openSchedules(s.id, { fresh: [s.id, ...more.map((x) => x.id)], note: `Read from ${where}: ${s.rows.length} row${s.rows.length === 1 ? '' : 's'}, ${s.cols.length} columns${joined}${inIt}. Check them against the drawing (As on the drawing, below) — type in any box to fix it.${tablesNote(more, home)}` });
    return s;
  }
  /** A table read from the drawing as a schedule: its headings (or Key, Column 2… with none), its kind from its title,
   *  its tags in its Type / Mark / Tag column (else its first); where it was read (its parts). */
  function scheduleOf(t, i, parts, cols, title) {
    if (!cols) cols = Array.from({ length: t.nCols }, (_, k) => (k === 0 ? 'Key' : `Column ${k + 1}`));
    cols = cols.map((c, k) => c || `Column ${k + 1}`);
    const kd = kindOf(kindFrom(title, cols));
    const key = Math.max(0, cols.findIndex((c) => /^(type|mark|tag|key|no\.?|number|symbol|id|item|code|fixture type)\b/i.test(c.trim())));
    return normSchedule({
      id: schedId(), kind: kd.k, name: freeName(title || kd.name), cols, key, rows: t.data, notes: t.notes || [], ...scopeFor(kd, i), parts: Array.isArray(parts) ? parts : [parts], by: state.author, when: new Date().toISOString(),
    });
  }

  /* ---- the Schedules window ---- */
  let scdSel = null, scdNote = '', scdEditing = false, scdJump = null;
  // the landing page ('home': every schedule, a line each, filed in folders) or a schedule's page ('sched')
  let scdView = 'home', scdShown = '', scdHomeTop = 0, scdFocusFold = null;
  let scdFresh = []; // tables just read: As on the drawing open, to check them against it
  const scdFolds = new Set(store.get('pe:scdFolds', [])); // the landing page's folders closed
  const scdPicOpen = new Set(); // the tables with As on the drawing open (on the page shown)
  /* ---- a schedule's tables: one put in another is a table of it (its own headings) — one tab, counted together ---- */
  function schedById(id) {
    return (id && (state.schedules || []).find((x) => x.id === id)) || null;
  }
  /** The schedule a table is in (its tab): the one it was put in, else itself. */
  function leadOf(s) {
    const l = s && s.group ? schedById(s.group) : null;
    return l && !l.group ? l : s;
  }
  /** A schedule's tables: itself, then those put in it. */
  function tablesOf(s) {
    const l = leadOf(s);
    return l ? [l, ...(state.schedules || []).filter((x) => x !== l && x.group === l.id)] : [];
  }
  /** Its tables' tags shown where the schedule's are (Tags shown on: one for the schedule — all its tables' sheets). */
  function syncGroup(lead) {
    const ts = tablesOf(lead);
    if (ts.length < 2) return;
    const pages = [...new Set(ts.flatMap((t) => t.pages))].sort((a, b) => a - b);
    for (const t of ts) Object.assign(t, { scope: lead.scope, disc: lead.disc, pages: pages.slice() });
  }
  /** Its Tool Chest set kept up with it (when it has one). */
  function syncTools(lead) {
    if (lead && state.chest.some((x) => x.sched === lead.id)) schedTools(lead);
  }
  /** A table taken out of the schedules (deleted, or joined to another): a schedule's other tables stay — the next one
   *  heads it, its Tool Chest set its still (or they go in the schedule it's joined to). */
  /** The words left out of a schedule's count go with it into another schedule (they're kept by the one heading it). */
  function mergeSkip(from, into) {
    if (!from || !into || from === into || !from.skip) return;
    into.skip = [...new Set([...(into.skip || []), ...from.skip])];
    delete from.skip;
  }
  function removeTable(s, heir) {
    const lead = leadOf(s), rest = lead === s ? tablesOf(s).slice(1) : [];
    state.schedules = state.schedules.filter((x) => x !== s);
    if (lead !== s || !rest.length) {
      state.chest = state.chest.filter((x) => x.sched !== s.id);
      if (lead !== s) syncTools(lead);
    } else {
      const to = heir && leadOf(heir) !== s ? leadOf(heir) : rest.includes(heir) ? heir : rest[0];
      mergeSkip(s, to);
      for (const t of rest) {
        if (t === to) delete t.group;
        else t.group = to.id;
      }
      const set = state.chest.find((x) => x.sched === s.id), into = state.chest.find((x) => x.sched === to.id);
      if (set && into) {
        into.items.push(...set.items);
        state.chest = state.chest.filter((x) => x !== set);
      } else if (set) set.sched = to.id;
      syncGroup(to);
      syncTools(to);
    }
    persistChest();
    renderChest();
  }
  function openSchedules(id, opts) {
    if (!state.doc) return toast('Open a PDF first');
    hideTagCard();
    if (state.pickSchedule) cancelReadSchedule();
    // a schedule named: its page; else the landing page, every schedule in its folder
    if (typeof id === 'string') {
      scdSel = id;
      scdView = 'sched';
    } else scdView = 'home';
    scdNote = (opts && opts.note) || '';
    scdFresh = (opts && opts.fresh) || [];
    endTagReview();
    $('#scd-back').hidden = true;
    $$('.l-flash').forEach((g) => (g.innerHTML = ''));
    $('#schedules').hidden = false;
    renderSchedules();
  }
  function closeSchedules() {
    for (const sc of state.schedules || []) if (leadOf(sc) === sc) syncTools(sc);
    $('#schedules').hidden = true;
    $('#scd-back').hidden = true;
    endTagReview();
    scdNote = '';
    scdEditing = false;
    $$('.l-flash').forEach((g) => (g.innerHTML = ''));
  }
  const scdSheet = (i) => (state.pages[i] ? pageLabel(i) : `page ${i + 1}`);
  /** A sheet by its number (E-101.00), else its label, else Page 3. */
  const sheetShort = (i) => {
    const l = state.pages[i] && state.pageLabels && state.pageLabels[i];
    return l ? sheetNoOf(String(l)) || String(l) : `Page ${i + 1}`;
  };
  function scopeOptions(s) {
    const home = (s.parts[0] && s.parts[0].page) != null ? s.parts[0].page : s.pages.length ? s.pages[0] : state.current;
    const disc = s.disc || discOfPage(home);
    const pages = s.pages.length ? s.pages : [home];
    const opts = [
      ['sheet', pages.length > 1 ? `Its sheets: ${pages.map(scdSheet).join(', ')}` : `Its sheet: ${scdSheet(pages[0])}`],
      ...(disc ? [['disc', `The ${disc} sheets`]] : []),
      ['all', 'Every sheet'],
    ];
    return opts.map(([v, l]) => `<option value="${v}"${v === s.scope ? ' selected' : ''}>${esc(l)}</option>`).join('');
  }
  /* ---- where a schedule is filed: its discipline's folder (its sheet's, else its kind's), or one of your own ---- */
  const KIND_DISC = { lighting: 'Electrical', electrical: 'Electrical', plumbing: 'Plumbing', mechanical: 'Mechanical', door: 'Architectural', window: 'Architectural', finish: 'Architectural' };
  function folderAuto(s) {
    const p = tablesOf(s).flatMap((t) => t.parts).find((x) => state.pages[x.page]);
    return (p && discOfPage(p.page)) || KIND_DISC[s.kind] || s.disc || 'Other';
  }
  const schedFolder = (s) => (s.folder && String(s.folder).trim()) || folderAuto(s);
  const folderRank = (f) => (f === 'Other' ? 1e5 : discRank(f));
  const kindName = (k) => {
    const x = kindOf(k);
    return x.k === 'custom' ? 'Other' : x.name.replace(/ Schedule$/, '');
  };
  /** Where a schedule's tables were read: their sheets' numbers. */
  const schedSheets = (ts) => [...new Set(ts.flatMap((t) => t.parts).filter((p) => state.pages[p.page]).map((p) => p.page))].map(sheetShort).join(', ');
  const scopeShort = (s) => (s.scope === 'sheet' ? (s.pages.length ? s.pages.map(sheetShort).join(', ') : 'Its sheet') : s.scope === 'disc' ? `${s.disc || 'Its'} sheets` : 'Every sheet');
  /** How many of a schedule's fixtures are marked on the drawings (its count markups). */
  const markedOf = (ts) => {
    const ids = new Set(ts.map((t) => t.id));
    return state.annots.filter((a) => a.type === 'count' && a.fromSched && ids.has(a.fromSched.id)).reduce((n, a) => n + Math.max(1, (a.points || []).length), 0);
  };
  function renderSchedules() {
    const list = state.schedules || [];
    $('#scd-sub').textContent = state.fileName || '';
    const leads = list.filter((x) => leadOf(x) === x);
    if (scdView === 'sched' && !schedById(scdSel)) scdView = 'home'; // gone (deleted): every schedule
    const lead = scdView === 'sched' ? leadOf(schedById(scdSel)) : null;
    const shown = lead ? `sched|${lead.id}` : 'home';
    if (shown !== scdShown) scdPicOpen.clear(); // another page: As on the drawing shut
    scdFresh.forEach((id) => scdPicOpen.add(id));
    scdFresh = [];
    let h = '';
    if (!leads.length) {
      h += '<div class="scd-empty"><h3>Schedules and keynotes</h3>' +
        '<p>Keep a sheet\'s schedules here — lighting fixtures, keynotes, doors, equipment… Then <b>hover a tag on the plans</b> (A, 3E, D101…) to see its row: its manufacturer, description, lamp, wattage. On iPad, <b>tap</b> it.</p>' +
        '<div class="scd-start"><button type="button" class="btn primary" data-scd="read"><b>Read one from its sheet</b><span>Drag a box around the schedule on the drawing — its table is read for you</span></button>' +
        '<button type="button" class="btn" data-scd="new"><b>Make one and type it in</b><span>Pick its kind: its headings are filled in</span></button></div></div>';
    } else h += lead ? scdPageHTML(lead) : scdHomeHTML(leads);
    const body = $('#scd-body'), st = body.scrollTop;
    if (scdShown === 'home' && shown !== 'home') scdHomeTop = st; // the landing page left: where it was
    body.innerHTML = h;
    // the same page: where it was; back on the landing page: where you left it; another: its top
    body.scrollTop = shown === scdShown ? st : shown === 'home' ? scdHomeTop : 0;
    scdShown = shown;
    PE.icons.hydrate(body);
    body.querySelectorAll('textarea.scd-c').forEach(fitCell);
    body.querySelectorAll('.scd-pic').forEach((pic) => {
      const draw = () => pic.open && pic.querySelectorAll('canvas').forEach((cv) => drawRegion(cv).catch(() => {}));
      pic.addEventListener('toggle', () => {
        const sid = pic.closest('[data-sid]').dataset.sid;
        if (pic.open) scdPicOpen.add(sid);
        else scdPicOpen.delete(sid);
        draw();
      });
      setTimeout(draw, 30);
    });
    const bar = body.querySelector('.scd-crumbs'), barH = bar ? bar.offsetHeight : 0;
    const toTop = (el) => (body.scrollTop += el.getBoundingClientRect().top - body.getBoundingClientRect().top - barH - 6);
    // a table just put in it (or read into it): in view
    const jump = scdJump && body.querySelector(`.scd-table[data-sid="${CSS.escape(scdJump)}"]`);
    scdJump = null;
    if (jump) toTop(jump);
    // back to its folder (the folder in where you are): it, lit up a moment
    const fold = scdFocusFold != null && body.querySelector(`tr.scd-folder[data-scd-fold="${CSS.escape(scdFocusFold)}"]`);
    scdFocusFold = null;
    if (fold) {
      toTop(fold);
      fold.classList.add('scd-hl');
      setTimeout(() => fold.classList.remove('scd-hl'), 1200);
    }
  }
  /** The landing page: a folder for each discipline (or one of your own), a line for each schedule in it — as the
   *  details of files in a folder: its kind, items, where it was read, where its tags show, how many marked, its layer. */
  function scdHomeHTML(leads) {
    const folders = new Map();
    for (const x of leads) {
      const f = schedFolder(x);
      if (!folders.has(f)) folders.set(f, []);
      folders.get(f).push(x);
    }
    const names = [...folders.keys()].sort((a, b) => folderRank(a) - folderRank(b) || a.localeCompare(b));
    const n = leads.length, byName = (a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true });
    let h = `<div class="scd-home"><nav class="scd-crumbs" aria-label="Where you are"><span class="scd-crumb here"><i data-icon="folderopen"></i>All schedules</span><span class="grow"></span><span class="scd-ccount">${n} schedule${n === 1 ? '' : 's'} · ${names.length} folder${names.length === 1 ? '' : 's'}</span></nav>`;
    if (scdNote) h += `<p class="scd-note">${esc(scdNote)}</p>`;
    h += '<div class="scd-files-box"><table class="scd-files"><thead><tr><th class="c-name">Name</th><th class="c-kind">Kind</th><th class="c-num">Items</th><th class="c-from">Read from</th><th class="c-on">Tags shown on</th><th class="c-num c-mk">Marked</th><th class="c-layer">Layer</th></tr></thead><tbody>';
    for (const f of names) {
      const open = !scdFolds.has(f), ss = folders.get(f).sort(byName);
      h += `<tr class="scd-folder${open ? ' open' : ''}" data-scd-fold="${esc(f)}"><td colspan="7"><button type="button" class="scd-frow" aria-expanded="${open}"><span class="scd-tw" aria-hidden="true">${open ? '▾' : '▸'}</span><i data-icon="${open ? 'folderopen' : 'folder'}"></i><b class="scd-fname">${esc(f)}</b><span class="scd-fcount">${ss.length} schedule${ss.length === 1 ? '' : 's'}</span></button></td></tr>`;
      if (!open) continue;
      for (const x of ss) {
        const ts = tablesOf(x), rows = ts.reduce((a, t) => a + t.rows.length, 0), mk = markedOf(ts), from = schedSheets(ts);
        h += `<tr class="scd-file" data-scd-open="${esc(x.id)}"><td class="c-name"><button type="button" class="scd-frow" title="Open ${esc(x.name)}"><i data-icon="schedules"></i><span class="scd-fn">${esc(x.name || 'Schedule')}</span>${ts.length > 1 ? `<span class="scd-tt">${ts.length} tables</span>` : ''}</button></td>` +
          `<td class="c-kind">${esc(kindName(x.kind))}</td><td class="c-num c-items">${rows}</td><td class="c-from">${esc(from || 'Typed in')}</td><td class="c-on">${esc(scopeShort(x))}</td>` +
          `<td class="c-num c-mk">${mk || '<span class="muted">—</span>'}</td><td class="c-layer">${x.layer ? esc(x.layer) : '<span class="muted">—</span>'}</td></tr>`;
      }
    }
    return h + '</tbody></table></div></div>';
  }
  /** A schedule's page: where it's filed (All schedules › its folder › it), its tables, how many of each. */
  function scdPageHTML(lead) {
    const tables = tablesOf(lead), folder = schedFolder(lead);
    let h = `<nav class="scd-crumbs" aria-label="Where you are"><button type="button" class="scd-crumb" data-scd="home"><i data-icon="folderopen"></i>All schedules</button><span class="scd-sep" aria-hidden="true">›</span>` +
      `<button type="button" class="scd-crumb" data-scd="home" data-scd-folder="${esc(folder)}"><i data-icon="folder"></i>${esc(folder)}</button><span class="scd-sep" aria-hidden="true">›</span>` +
      `<span class="scd-crumb here" aria-current="page"><i data-icon="schedules"></i><span class="scd-hn">${esc(lead.name || 'Schedule')}</span></span></nav>`;
    if (scdNote) h += `<p class="scd-note">${esc(scdNote)}</p>`;
    tables.forEach((t, k) => (h += scdTableHTML(t, k, tables)));
    h += `<div class="scd-more" data-sid="${esc(lead.id)}"><button type="button" class="btn small" data-scd="readinto" title="Read another table of this schedule from the drawing — its own headings — on any sheet">+ A table from the drawing…</button><span class="muted small">${tables.length > 1 ? `its ${tables.length} tables: one schedule — their tags counted together, their tools in one Tool Chest set` : 'another table in it, with its own headings (the water heaters with the plumbing fixtures)'}</span></div>`;
    return h + countHTML(lead);
  }
  /** One table of a schedule: its name (the schedule's, for its first), its details (kind, its tags' column, where they
   *  show, where it was read, its layer), its parts as on the drawing, its grid and notes — what's done less often in
   *  its ⋯ menu. */
  function scdTableHTML(t, ti, tables) {
    const list = state.schedules || [], first = ti === 0, many = tables.length > 1;
    const id = (x) => (first ? ` id="${x}"` : '');
    const from = t.parts.filter((p) => state.pages[p.page]);
    const joinable = list.filter((x) => x !== t && x.cols.length === t.cols.length);
    const others = list.filter((x) => leadOf(x) === x && x !== tables[0]);
    const menu = `scd-${t.id}`, what = many ? 'table' : 'schedule';
    let h = `<section class="scd-table${many ? ' scd-many' : ''}" data-sid="${esc(t.id)}"><div class="scd-thead2"><div class="scd-tleft">` +
      (many ? `<div class="scd-thead">Table ${ti + 1} of ${tables.length}</div>` : '') +
      `<input type="text" class="scd-name scd-titlein"${id('scd-name')} value="${esc(t.name)}" aria-label="${many ? 'The table\'s name' : 'The schedule\'s name'}" title="Its name — type to change it" autocomplete="off" spellcheck="false" /></div>` +
      `<div class="scd-tacts">${from.length ? '<button type="button" class="btn small" data-scd="show" title="Where it was read — every part of it — lit up on the drawing">Show on the drawing</button>' : ''}` +
      `<div class="menu-wrap"><button type="button" class="btn small scd-morebtn" data-menu="${esc(menu)}" aria-haspopup="true" aria-label="More for ${esc(t.name)}" title="More: its headings, join it, put it in another schedule, file it, delete it">⋯</button>` +
      `<div class="menu right scd-menu" id="menu-${esc(menu)}" role="menu" hidden>` +
      '<button type="button" role="menuitem" data-scd="hdrrow" title="Its headings are really its first row (a line item, as a schedule\'s next part has no headings of its own): down into its rows">Headings are a row</button>' +
      (joinable.length ? '<button type="button" role="menuitem" data-scd="joinpick" title="Its rows go on as more rows of another schedule with as many columns (its next part); this one goes">Join to another schedule…</button>' : '') +
      (others.length ? `<button type="button" role="menuitem" data-scd="putpick" title="${first && many ? 'This schedule — all its tables — in another one, as more tables of it' : 'In another schedule as a table of its own (its own headings): its tags counted with theirs'}">${first && many ? 'Put this schedule in another…' : 'Put in another schedule…'}</button>` : '') +
      (first ? '' : '<button type="button" role="menuitem" data-scd="takeout" title="A schedule of its own again — its own line in Schedules">Take out: a schedule of its own</button>') +
      (first ? '<button type="button" role="menuitem" data-scd="folderpick" title="The folder it\'s filed in on the Schedules page">Move to folder…</button>' : '') +
      `<hr /><button type="button" role="menuitem" class="danger" data-scd="delete">Delete this ${what}…</button></div></div></div></div>`;
    // its details, as a document's properties
    h += '<div class="scd-meta">' +
      `<label class="scd-f">Kind <select class="scd-kind"${id('scd-kind')}>${SCHED_KINDS.map((x) => `<option value="${x.k}"${x.k === t.kind ? ' selected' : ''}>${esc(x.k === 'custom' ? 'Other' : x.name.replace(/ Schedule$/, ''))}</option>`).join('')}</select></label>` +
      `<label class="scd-f">Tags in <select class="scd-key"${id('scd-key')}>${t.cols.map((c, k) => `<option value="${k}"${k === t.key ? ' selected' : ''}>${esc(c || `Column ${k + 1}`)}</option>`).join('')}</select></label>` +
      (first ? `<label class="scd-f">Tags shown on <select class="scd-scope" id="scd-scope">${scopeOptions(t)}</select></label>` : '') +
      `<span class="scd-f scd-ro">Read from <b${from.length ? ` title="${esc([...new Set(from.map((p) => scdSheet(p.page)))].join(', '))}"` : ''}>${from.length ? esc([...new Set(from.map((p) => sheetShort(p.page)))].join(', ')) : 'Typed in here'}</b></span>` +
      (first && t.layer ? `<span class="scd-f scd-ro">Layer <b>${esc(t.layer)}</b></span>` : '') +
      '</div>';
    if (from.length) {
      // every part read (the table and its next parts), each as on the drawing — open just after it's read
      h += `<details class="scd-pic"${scdPicOpen.has(t.id) ? ' open' : ''}><summary>As on the drawing${from.length > 1 ? ` <span class="muted small">(its ${from.length} parts)</span>` : ''}</summary><div class="scd-picbox">${from.map((p, k) => `${from.length > 1 ? `<div class="scd-picpart">Part ${k + 1} of ${from.length} · ${esc(scdSheet(p.page))}</div>` : ''}<canvas class="scd-crop" data-region="${p.page}|${p.box.x}|${p.box.y}|${p.box.w}|${p.box.h}" aria-label="${from.length > 1 ? `Part ${k + 1} of the schedule` : 'The schedule'} on the drawing"></canvas>`).join('')}</div></details>`;
    }
    const colPx = (k) => (k === t.key ? 72 : Math.round(Math.min(340, Math.max(110, ...t.rows.map((r) => Math.sqrt(String(r[k] || '').length) * 30), String(t.cols[k] || '').length * 7.5))));
    h += `<div class="scd-scroll"><table class="scd-grid"><thead><tr><th class="scd-rn"></th>${t.cols.map((c, k) => `<th class="${k === t.key ? 'key' : ''}" style="min-width:${colPx(k)}px"><div class="scd-hc"><input class="scd-h" data-c="${k}" value="${esc(c)}" placeholder="Heading" aria-label="Heading of column ${k + 1}" autocomplete="off" /><button type="button" class="mini scd-x" data-scd-delcol="${k}" title="Take this column out" aria-label="Take column ${k + 1} out">✕</button></div></th>`).join('')}<th class="scd-add"><button type="button" class="btn small" data-scd="addcol" title="Add a column">+ Column</button></th></tr></thead><tbody>`;
    t.rows.forEach((r, ri) => {
      h += `<tr><td class="scd-rn"><span>${ri + 1}</span><button type="button" class="mini scd-x" data-scd-delrow="${ri}" title="Take this row out" aria-label="Take row ${ri + 1} out">✕</button></td>${r.map((v, c) => `<td class="${c === t.key ? 'key' : ''}"><textarea class="scd-c" data-r="${ri}" data-c="${c}" rows="1" spellcheck="false" aria-label="${esc(t.cols[c] || `Column ${c + 1}`)}, row ${ri + 1}">${esc(v)}</textarea></td>`).join('')}<td></td></tr>`;
    });
    h += `</tbody></table></div><div class="scd-acts"><button type="button" class="btn small" data-scd="addrow">+ Row</button><span class="muted small">${t.rows.length} row${t.rows.length === 1 ? '' : 's'} · type in any box to change it (Undo puts it back) · hover its tags on the plans (tap them on iPad) to see each row</span></div>`;
    if (t.notes.length) h += `<div class="scd-notes"><b>Its notes</b> <span class="muted small">(read with it — not rows)</span><ul>${t.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
    return h + '</section>';
  }
  /** A part of a sheet, drawn sharp at the width it's shown (up to three times the size it's printed). */
  async function drawRegion(cv) {
    if (!cv || !cv.isConnected || cv.dataset.drawn === cv.dataset.region) return;
    const [page, x, y, w, h] = cv.dataset.region.split('|').map(Number), pg = state.pages[page];
    if (!pg || !pg.pdfPage) return;
    cv.dataset.drawn = cv.dataset.region;
    const box = cv.parentElement, cssW = Math.min(box.clientWidth - 2 || 800, w * 2.2), cssH = (h * cssW) / w;
    const dpr = Math.min(2, window.devicePixelRatio || 1), k = (cssW / w) * dpr;
    cv.style.width = cssW + 'px';
    cv.style.height = cssH + 'px';
    cv.width = Math.round(w * k);
    cv.height = Math.round(h * k);
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, cv.width, cv.height);
    const vp = pg.pdfPage.getViewport({ scale: k }); // the page's points, as its markups are
    try {
      await pg.pdfPage.render({ ...renderParams(g, vp), transform: [1, 0, 0, 1, -x * k, -y * k] }).promise;
    } catch (e) { /* the drawing changed meanwhile */ }
  }
  /* ---- counting a schedule's tags on its sheets: how many of each, sheet by sheet ---- */
  let scdCount = null; // { sid (the schedule), ver, pages, done, busy, n: Map(table id|key -> Map(page -> n)) }
  const scopeName = (s) => (s.scope === 'sheet' ? (s.pages.length > 1 ? 'its sheets' : 'its sheet') : s.scope === 'disc' ? `the ${s.disc} sheets` : 'every sheet');
  /** A schedule's tables, each with its tags (in its rows' order). */
  const schedKeys = (s) => tablesOf(s).map((t) => ({ t, keys: [...new Set(t.rows.map((r) => tagKey(r[t.key])).filter(Boolean))] }));
  function countHTML(s) {
    const groups = schedKeys(s), many = groups.length > 1;
    const c = scdCount && scdCount.sid === s.id && scdCount.ver === schedVer ? scdCount : null;
    let h = `<div class="scd-count" data-sid="${esc(s.id)}"><div class="scd-ch"><b>How many</b><span class="muted small">each of ${many ? `its ${groups.length} tables'` : 'its'} tags on ${esc(scopeName(s))} — not those in the schedule itself</span><span class="grow"></span>`;
    if (!c) return h + '<button type="button" class="btn small primary" data-scd="count">Count them</button></div></div>';
    if (c.busy) return h + `</div><p class="muted small" id="scd-cprog">Counting… sheet ${c.done} of ${c.pages.length}</p></div>`;
    const at = (t, k, i) => (c.n.get(`${t.id}|${k}`) || new Map()).get(i) || 0;
    const lo = (t, k, i) => ((c.out && c.out.get(`${t.id}|${k}`)) || new Map()).get(i) || 0; // left out by you
    const pages = c.pages.filter((i) => groups.some(({ t, keys }) => keys.some((k) => at(t, k, i) || lo(t, k, i))));
    const total = (t, k) => pages.reduce((a, i) => a + at(t, k, i), 0);
    const onPage = (i) => groups.reduce((a, { t, keys }) => a + keys.reduce((b, k) => b + at(t, k, i), 0), 0);
    const all = pages.reduce((a, i) => a + onPage(i), 0);
    const outN = pages.reduce((a, i) => a + groups.reduce((b, { t, keys }) => b + keys.reduce((d, k) => d + lo(t, k, i), 0), 0), 0);
    h += `<button type="button" class="btn small" data-scd="count">Count again</button>${all ? `<button type="button" class="btn small primary" data-scd="countmk" title="A count markup for each of its tags, at each one — in the markups list, its totals and its Excel">Make count markups</button>` : ''}</div>`;
    if (!all && !outN) return h + `<p class="muted small">None of its tags on ${esc(scopeName(s))} (${c.pages.length} sheet${c.pages.length === 1 ? '' : 's'}).</p></div>`;
    h += `<div class="scd-scroll"><table class="srp-table scd-ctab"><thead><tr><th>${esc(many ? 'Tag' : s.cols[s.key] || 'Tag')}</th>${pages.map((i) => `<th class="num" title="${esc(scdSheet(i))}">${esc(sheetNoOf(pageLabel(i)) || scdSheet(i))}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>`;
    for (const { t, keys } of groups) {
      if (many) h += `<tr class="scd-csub"><td colspan="${pages.length + 2}">${esc(t.name)}</td></tr>`;
      for (const k of keys) {
        const r = t.rows.find((x) => tagKey(x[t.key]) === k);
        h += `<tr><td class="b">${esc(r[t.key])}</td>${pages.map((i) => {
          const n = at(t, k, i), o = lo(t, k, i);
          return `<td class="num">${n || o ? `<button type="button" class="scd-cn${n ? '' : ' none'}" data-scd-cn="${i}|${esc(k)}" title="See them on ${esc(scdSheet(i))}${o ? `, and the ${o} you left out` : ''}">${n}</button>${o ? `<span class="scd-lo" title="${o} left out of the count: you said ${o === 1 ? 'it isn\'t its tag' : 'they aren\'t its tags'}">−${o}</span>` : ''}` : '<span class="muted">—</span>'}</td>`;
        }).join('')}<td class="num b">${total(t, k) || '<span class="muted">—</span>'}</td></tr>`;
      }
    }
    h += `<tr class="scd-ctot"><td class="b">All</td>${pages.map((i) => `<td class="num b">${onPage(i)}</td>`).join('')}<td class="num b">${all}</td></tr></tbody></table></div>`;
    if (outN) h += `<p class="small scd-cout"><span><b>${outN} left out</b> of the count — you said ${outN === 1 ? 'it isn\'t its tag' : 'they aren\'t its tags'} (−${outN === 1 ? '1' : 'n'} by its number)</span><button type="button" class="btn small" data-scd="unskip" title="Count every one you left out again">Count them all again</button></p>`;
    return h + '<p class="muted small scd-cnote">Tags counted: one tag that names several fixtures (TYP, a leader to each) counts once; a section\'s, an elevation\'s or a detail\'s number (1 over A-302) isn\'t a tag. Tap a number to see them on the drawing — there, tap one that isn\'t its tag to leave it out.</p></div>';
  }
  /** How many of each of a schedule's tags (all its tables') on each sheet they're shown on (each sheet's words read,
   *  once): by table and tag. */
  async function countsFor(s, onSheet) {
    const tables = tablesOf(s), sg = sheetGroups(), disc = (k) => (sg[k] && sg[k].disc) || '';
    const pages = state.pages.map((_, i) => i).filter((i) => tables.some((t) => schedOn(t, i, disc)));
    const n = new Map(), out = new Map(); // counted; left out by you
    for (const i of pages) {
      await pageWords(i);
      const m = tagCountsOn(i) || new Map();
      for (const t of tables) {
        if (!schedOn(t, i, disc)) continue;
        for (const r of t.rows) {
          const k = tagKey(r[t.key]);
          if (!k) continue;
          const K = `${t.id}|${k}`, e = m.get(k);
          const here = e && e.rows.some((x) => x.s === t) ? e.boxes : [], lo = here.filter((b) => leftOut(t, i, b)).length;
          if (!n.has(K)) n.set(K, new Map());
          n.get(K).set(i, here.length - lo);
          if (lo) {
            if (!out.has(K)) out.set(K, new Map());
            out.get(K).set(i, lo);
          }
        }
      }
      if (onSheet && onSheet() === false) return null;
    }
    return { pages, n, out };
  }
  /** Count them (the window): sheet by sheet, how far it's got shown — all of the schedule's tables. */
  async function countSchedule(s) {
    const lead = leadOf(s), tables = tablesOf(lead);
    const run = (scdCount = { sid: lead.id, ver: schedVer, pages: [], done: 0, busy: true, n: new Map(), out: new Map() });
    run.pages = state.pages.map((_, i) => i).filter((i) => tables.some((t) => schedOn(t, i, (k) => discOfPage(k))));
    renderSchedules();
    const c = await countsFor(lead, () => {
      if (scdCount !== run) return false; // counted again meanwhile
      run.done++;
      const pr = $('#scd-cprog');
      if (pr) pr.textContent = `Counting… sheet ${run.done} of ${run.pages.length}`;
      return true;
    });
    if (!c || scdCount !== run) return;
    Object.assign(run, c, { busy: false, ver: schedVer });
    if (!$('#schedules').hidden && leadOf(schedById(scdSel)) === lead) renderSchedules();
  }
  /* ---- a count checked on the drawing: its tags on a sheet lit up — a tap on one that isn't its tag leaves it out ---- */
  let tagReview = null; // { sid (the schedule), page, key }
  /** A schedule's tags of a type on a sheet: those counted, and those you left out. */
  function reviewSpots(r) {
    const lead = r && schedById(r.sid), e = r && (tagCountsOn(r.page) || new Map()).get(r.key);
    if (!lead || !e) return { lead, inn: [], out: [] };
    const ts = tablesOf(lead), mine = e.rows.some((x) => ts.includes(x.s)) ? e.boxes : [];
    const out = mine.filter((b) => leftOut(lead, r.page, b));
    return { lead, inn: mine.filter((b) => !out.includes(b)), out };
  }
  /** A count's tags on a sheet, lit up to check (Back to Schedules brings the window back). */
  function showTagsOf(i, key, lead) {
    const pg = state.pages[i];
    if (!pg || !lead) return;
    const r = { sid: lead.id, page: i, key }, { inn, out } = reviewSpots(r), all = [...inn, ...out];
    if (!all.length) return;
    const b = all.reduce((u, x) => unionBox(u, x));
    showSchedSpot(i, padBox(b, Math.max(40, Math.max(b.w, b.h) * 0.08)));
    tagReview = r;
    drawTagReview();
  }
  /** The tags being checked, on the drawing: counted (orange), left out (grey, struck through) — and in the bar, how
   *  many of each. */
  function drawTagReview() {
    const r = tagReview, pg = r && state.pages[r.page], note = $('#scd-rv'), every = $('#scd-rvall');
    const { lead, inn, out } = reviewSpots(r);
    if (!pg || !pg.svg || !lead || !(inn.length + out.length)) {
      note.hidden = every.hidden = true;
      return;
    }
    let g = pg.svg.querySelector('.l-flash');
    if (!g) {
      g = svgEl('g', { class: 'l-flash' });
      pg.svg.append(g);
    }
    const mark = (x, off) => {
      const p = Math.max(2, x.h * 0.35), X = x.x - p, Y = x.y - p, W = x.w + p * 2, H = x.h + p * 2;
      return off
        ? `<g class="rv-out"><rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="3" fill="#9e9e9e" fill-opacity="0.2" stroke="#757575" stroke-width="2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/><path d="M${X} ${Y + H}L${X + W} ${Y}" stroke="#757575" stroke-width="2" vector-effect="non-scaling-stroke"/></g>`
        : `<rect class="asr-spot" x="${X}" y="${Y}" width="${W}" height="${H}" rx="3" fill="#ff9800" fill-opacity="0.25" stroke="#ff6d00" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`;
    };
    g.innerHTML = inn.map((x) => mark(x, false)).join('') + out.map((x) => mark(x, true)).join('');
    note.innerHTML = `<b>${esc(r.key)}</b> on ${esc(sheetNoOf(pageLabel(r.page)) || scdSheet(r.page))}: <b>${inn.length}</b> counted${out.length ? `, ${out.length} left out` : ''} — tap one that isn't its tag to leave it out${out.length ? ', a grey one to count it again' : ''}`;
    note.hidden = false;
    every.textContent = inn.length ? `Leave ${inn.length === 1 ? 'it' : `all ${inn.length}`} out` : 'Count them all again';
    every.hidden = false;
  }
  function endTagReview() {
    tagReview = null;
    $('#scd-rv').hidden = true;
    $('#scd-rvall').hidden = true;
  }
  /** The tag lit up to check at a spot (counted or left out), if there's one. */
  function reviewSpotAt(i, p, tol) {
    const r = tagReview;
    if (!r || r.page !== i) return null;
    const { inn, out } = reviewSpots(r);
    return [...inn, ...out].find((x) => inBoxTol(p, x, tol + Math.max(2, x.h * 0.35))) || null;
  }
  /** A tap on a tag lit up to check: left out of the count (it isn't one of its tags) — a grey one counted again. */
  function reviewTapAt(i, p, tol) {
    const r = tagReview, b = reviewSpotAt(i, p, tol);
    if (!b) return false;
    const { lead, out } = reviewSpots(r);
    if (!lead) return false;
    const spot = tagSpot(i, b), back = out.includes(b);
    pushUndo();
    lead.skip = back ? (lead.skip || []).filter((x) => x !== spot) : [...(lead.skip || []), spot];
    if (!lead.skip.length) delete lead.skip;
    schedChanged({ keepWindow: true });
    reviewed();
    const now = reviewSpots(r), where = sheetNoOf(pageLabel(i)) || scdSheet(i);
    toast(back ? `Counted again — ${now.inn.length} counted on ${where}` : `Left out of the count — ${now.inn.length} counted on ${where}. A tap on it counts it again; Undo too`, 4500);
    return true;
  }
  /** Leave them all out on this sheet (or count them all again). */
  function reviewAll() {
    const r = tagReview, { lead, inn, out } = reviewSpots(r);
    if (!lead || !(inn.length + out.length)) return;
    pushUndo();
    const spots = (inn.length ? inn : out).map((b) => tagSpot(r.page, b));
    lead.skip = inn.length ? [...new Set([...(lead.skip || []), ...spots])] : (lead.skip || []).filter((x) => !spots.includes(x));
    if (!lead.skip.length) delete lead.skip;
    schedChanged({ keepWindow: true });
    reviewed();
  }
  /** After a tag's left out (or counted again, or Undo): the tags lit up again, and the count kept up — quietly. */
  function reviewed() {
    if (tagReview) drawTagReview();
    recountQuiet();
  }
  async function recountQuiet() {
    const c0 = scdCount, lead = c0 && !c0.busy && schedById(c0.sid);
    if (!lead) return;
    const ver = schedVer, c = await countsFor(lead);
    if (!c || scdCount !== c0 || ver !== schedVer) return; // counted again meanwhile, or changed again (that one counts)
    scdCount = { ...c0, ...c, done: c.pages.length, busy: false, ver };
    if (!$('#schedules').hidden && leadOf(schedById(scdSel)) === lead) renderSchedules();
  }
  const COUNT_COLORS = ['#e53935', '#1e88e5', '#43a047', '#fb8c00', '#8e24aa', '#00897b', '#6d4c41', '#d81b60', '#3949ab', '#7cb342', '#f4511e', '#5e35b1'];
  /** Count markups from a schedule's tags: one for each of its tags on each sheet, a point at each — made again
   *  (not twice) when counted again. */
  /** A schedule row's label for its markups: its catalog number (else its description, else its first value). */
  function schedLabel(sc, row) {
    const by = (re) => sc.cols.findIndex((h, k) => k !== sc.key && re.test(h) && String(row[k] || '').trim());
    const k = [by(/manufactur|catalog|model|product/i), by(/descr/i), sc.cols.findIndex((_, j) => j !== sc.key && String(row[j] || '').trim())].find((x) => x >= 0);
    const v = k >= 0 ? String(row[k]) : '';
    return v.length > 90 ? v.slice(0, 88) + '…' : v;
  }
  /** The schedule row a markup is of (made from its tag, or with its tool): live from the schedule. */
  function schedRowOf(a) {
    const f = a && a.fromSched;
    if (!f) return null;
    const sc = (state.schedules || []).find((x) => x.id === f.id);
    const row = sc && sc.rows.find((r) => tagKey(r[sc.key]) === f.key);
    return row ? { s: sc, row } : null;
  }
  /** A schedule's tools in the Tool Chest: a set named for it, a tool for each of its types — its color, Type A, its
   *  catalog number, its row — that puts one fixture where you tap. Made with it, kept up to date with it (a color
   *  you change on a tool stays); keynotes have none. */
  function schedTools(sc) {
    const lead = leadOf(sc), tables = tablesOf(lead).filter((t) => t.kind !== 'keynotes');
    if (!lead || !tables.length) return new Map();
    // its tables' own sets (from before they were put in it) go: one set for the schedule — what was set on their tools kept
    const ids = new Set(tablesOf(lead).map((t) => t.id));
    const own = state.chest.filter((x) => x.sched && x.sched !== lead.id && ids.has(x.sched));
    state.chest = state.chest.filter((x) => !own.includes(x));
    let set = state.chest.find((x) => x.sched === lead.id);
    if (!set) state.chest.push((set = { name: lead.name, items: [], sched: lead.id }));
    set.name = lead.name || 'Schedule';
    const pool = [...set.items, ...own.flatMap((x) => x.items)];
    const items = [];
    let base = 0;
    for (const t of tables) {
      const seen = new Set();
      t.rows.forEach((row, ri) => {
        const k = tagKey(row[t.key]);
        if (!k || seen.has(k)) return;
        seen.add(k);
        const old = pool.find((x) => x.sched && x.sched.id === t.id && x.sched.key === k);
        const subject = `${t.cols[t.key] || 'Type'} ${row[t.key]}`.trim();
        const fresh = { name: subject, subject, label: schedLabel(t, row) };
        const it = old || { style: { ...clone(DEFAULT_STYLES.count), stroke: COUNT_COLORS[(base + ri) % COUNT_COLORS.length] } };
        // what you've changed on its tool (its name, the subject or label it gives) stays; the rest keeps up with the row
        for (const f of ['name', 'subject', 'label']) if (!old || !it.auto || it[f] === it.auto[f]) it[f] = fresh[f];
        items.push(Object.assign(it, { tool: 'count', sched: { id: t.id, key: k }, single: true, auto: fresh }));
      });
      base += t.rows.length;
    }
    set.items = items;
    persistChest();
    renderChest();
    return new Map(items.map((it) => [`${it.sched.id}|${it.sched.key}`, it]));
  }
  /** Fixtures marked from a schedule before 1.88: one count markup for each type, a point at each of its tags (picked, a
   *  dashed box across the sheet round them all; its row lumped into its comment) — made one markup for each fixture, as
   *  1.88 makes them: its row shown by heading in Properties, each its own status. Counts you made yourself: as they are. */
  function splitSchedCounts() {
    let n = 0;
    const out = [];
    const lumped = (c) => /^[^:·\n]{1,80}: [^·\n]*( · [^:·\n]{1,80}: [^·\n]*)*$/.test(String(c || '').trim()); // "Heading: value · …"
    for (const a of state.annots) {
      if (a.type !== 'count' || !a.fromSched || a.fromSched.tool || a.points.length < 2) {
        out.push(a);
        continue;
      }
      a.points.forEach((pt, k) => {
        const one = { ...clone(a), id: k ? uid() : a.id, points: [pt], comment: lumped(a.comment) ? '' : a.comment || '', fromSched: { ...a.fromSched, auto: true } };
        delete one.donePts;
        delete one.donePtsBy;
        if (a.donePts && a.donePts[k]) {
          one.donePts = { 0: a.donePts[k] };
          if (a.donePtsBy && a.donePtsBy[k]) one.donePtsBy = { 0: a.donePtsBy[k] };
        }
        if (k) delete one.photos; // its photos stay with the first
        out.push(one);
      });
      n += a.points.length;
    }
    if (n) state.annots = out;
    return n;
  }
  /** The layer a schedule's fixtures go on, named for it: Lighting Fixture Schedule → Lighting Fixtures. */
  function fixtureLayerName(s) {
    const b = String((s && s.name) || 'Schedule').replace(/\s*(schedule|list)\s*$/i, '').trim() || 'Schedule';
    return /s$/i.test(b) ? b : `${b}s`;
  }
  /** A layer of your own by that name, made if there's none. */
  function ensureLayer(name) {
    if (!name || layerOf(name)) return name;
    state.layers.push({ name, visible: true, own: true });
    state.layersDropped = (state.layersDropped || []).filter((x) => x !== name);
    renderLayers();
    return name;
  }
  /** Ask which layer a schedule's fixtures go on — a new one named for it, one you have, or none (the one picked last
   *  first). Its name, '' for none, null when cancelled. */
  async function askFixtureLayer(lead, ok) {
    const suggest = fixtureLayerName(lead), have = !!layerOf(suggest);
    const mine = layerGroups().mine.map((r) => r.l.name);
    const options = [
      ...(have ? [] : [{ value: '\u0001new', label: `A new layer: ${suggest}` }]),
      ...mine.map((n) => ({ value: n, label: n })),
      { value: '', label: 'No layer' },
    ];
    const cur = lead.layer != null && (lead.layer === '' || layerOf(lead.layer)) ? lead.layer : null;
    const asked = dialog({
      title: `${lead.name}: which layer?`,
      html: `<p class="muted small">Its fixtures go on a layer: shown or hidden together (View › Layers), in Bluebeam too. The ones you mark with its tools in the Tool Chest go there as well.</p>`,
      fields: [
        { name: 'ly', label: 'Put its fixtures on', type: 'select', value: cur != null ? cur : have ? suggest : '\u0001new', options },
        { name: 'nm', label: 'A new layer\'s name', value: suggest },
      ],
      ok: ok || 'OK',
    });
    newNameField('ly', 'nm');
    const r = await asked;
    if (!r) return null;
    return r.ly === '\u0001new' ? String(r.nm || '').trim() || suggest : r.ly;
  }
  /** Count markups from a schedule's tags: a markup at each tag — one fixture each — of its type (Type A, its catalog
   *  number, its color as its tool's), linked to its row. Made again, the ones made before stay where their tag is
   *  (with what you've set on them), new tags get theirs, and those whose tag is gone go. */
  async function makeCountMarkups(s) {
    const lead = leadOf(s);
    if (!(scdCount && scdCount.sid === lead.id && !scdCount.busy)) return;
    const layer = await askFixtureLayer(lead, 'Make count markups');
    if (layer == null) return; // cancelled: nothing made
    const c = scdCount && scdCount.sid === lead.id && !scdCount.busy ? scdCount : null;
    if (!c) return;
    const tools = schedTools(lead), tables = tablesOf(lead), ids = new Set(tables.map((t) => t.id));
    pushUndo();
    ensureLayer(layer);
    lead.layer = layer;
    // made here before: one at each tag (and, before 1.88, one for each type, a point at each of its tags, its row in
    // its comment: made over, one for each). Fixtures marked by hand with its tools stay — one at a tag stands for it.
    const ofHere = (x) => x.type === 'count' && x.fromSched && ids.has(x.fromSched.id) && c.pages.includes(x.page);
    const before = state.annots.filter((x) => ofHere(x) && !x.fromSched.tool), byHand = state.annots.filter((x) => ofHere(x) && x.fromSched.tool);
    const kept = new Set(), made = [], pages = new Set(), kinds = new Set();
    let covered = 0;
    const now = new Date().toISOString();
    for (const t of tables) {
      const seen = new Set();
      for (const row of t.rows) {
        const k = tagKey(row[t.key]);
        if (!k || seen.has(k)) continue;
        seen.add(k);
        const tool = tools.get(`${t.id}|${k}`);
        for (const i of c.pages) {
          const e = (tagCountsOn(i) || new Map()).get(k);
          if (!e || !e.rows.some((x) => x.s === t)) continue;
          for (const b of e.boxes) {
            if (leftOut(t, i, b)) continue; // you said it isn't one of its tags
            const pt = [r2(b.x + b.w / 2), r2(b.y + b.h / 2)], reachPt = Math.max(3, Math.max(b.w, b.h) * 1.5);
            const at = (x) => x.page === i && x.fromSched.id === t.id && x.fromSched.key === k && x.points.length === 1 && Math.hypot(x.points[0][0] - pt[0], x.points[0][1] - pt[1]) <= reachPt;
            const was = before.find((x) => !kept.has(x) && x.fromSched.auto && at(x));
            if (was) kept.add(was);
            else if (byHand.some(at)) covered++;
            else {
              made.push({
                id: uid(), type: 'count', page: i, points: [pt], style: clone(tool ? tool.style : { ...DEFAULT_STYLES.count }), subject: tool ? tool.subject : `${t.cols[t.key] || 'Type'} ${row[t.key]}`.trim(),
                label: tool ? tool.label : schedLabel(t, row), author: state.author, created: now, comment: '', status: '', fromSched: { id: t.id, key: k, auto: true },
                ...(layer ? { layer } : {}),
              });
            }
            pages.add(i);
            kinds.add(`${t.id}|${k}`);
          }
        }
      }
    }
    const gone = before.filter((x) => !kept.has(x));
    gone.forEach((x) => pages.add(x.page));
    state.annots = state.annots.filter((x) => !gone.includes(x)).concat(made);
    // the ones made before and those marked by hand: on its layer too (a locked one stays)
    for (const x of state.annots) {
      if (x.type !== 'count' || !x.fromSched || !ids.has(x.fromSched.id) || x.locked || (x.layer || '') === layer) continue;
      if (layer) x.layer = layer;
      else delete x.layer;
      pages.add(x.page);
    }
    // each type (Type A) shown on the drawing (as its eye in the completion matrix does)
    for (const a of made) state.matVis = { ...(state.matVis || {}), [markupTypeKey(a)]: true };
    changed([...pages]);
    const n = made.length + kept.size + covered;
    renderLayers();
    toast(`${n} fixture${n === 1 ? '' : 's'} marked on ${pages.size} sheet${pages.size === 1 ? '' : 's'}: a count markup at each (${kinds.size} type${kinds.size === 1 ? '' : 's'})${layer ? `, on the layer ${layer}${layerHidden(layer) ? ' (hidden: View › Layers shows it)' : ''}` : ''} — tap one for its row; its tools in the Tool Chest (${lead.name}); Undo takes them off`, 7000);
  }
  const fitCell = (ta) => {
    ta.style.height = 'auto';
    ta.style.height = Math.max(ta.scrollHeight, 22) + 'px';
  };
  /** The table a part of the window belongs to (its section), else the schedule shown. */
  function schedAt(el) {
    const sec = el && el.closest ? el.closest('[data-sid]') : null;
    return schedById(sec ? sec.dataset.sid : scdSel);
  }
  /** A change typed in the window: one undo step for each box typed in. */
  function scdTyped() {
    if (!scdEditing) {
      pushUndo();
      scdEditing = true;
    }
  }
  $('#scd-body').addEventListener('input', (e) => {
    const t = e.target, s = schedAt(t);
    if (!s) return;
    if (t.classList.contains('scd-c')) {
      scdTyped();
      s.rows[+t.dataset.r][+t.dataset.c] = t.value;
      fitCell(t);
    } else if (t.classList.contains('scd-h')) {
      scdTyped();
      s.cols[+t.dataset.c] = t.value;
      const sec = t.closest('[data-sid]'), op = sec && sec.querySelector(`.scd-key option[value="${t.dataset.c}"]`);
      if (op) op.textContent = t.value || `Column ${+t.dataset.c + 1}`;
    } else if (t.classList.contains('scd-name')) {
      scdTyped();
      s.name = t.value;
      const hn = leadOf(s) === s && $('#scd-body .scd-crumbs .scd-hn');
      if (hn) hn.textContent = t.value || 'Schedule';
    } else return;
    schedChanged({ keepWindow: true });
  });
  $('#scd-body').addEventListener('focusout', () => (scdEditing = false));
  $('#scd-body').addEventListener('change', (e) => {
    const t = e.target, s = schedAt(t);
    if (!s) return;
    const which = ['scd-kind', 'scd-key', 'scd-scope'].find((c) => t.classList.contains(c));
    if (!which) return;
    pushUndo();
    if (which === 'scd-kind') s.kind = t.value;
    if (which === 'scd-key') s.key = +t.value;
    if (which === 'scd-scope') {
      const home = s.parts[0] ? s.parts[0].page : s.pages[0] != null ? s.pages[0] : state.current;
      s.scope = t.value;
      if (s.scope === 'sheet' && !s.pages.length) s.pages = [home];
      if (s.scope === 'disc') s.disc = s.disc || discOfPage(home);
      syncGroup(s); // its tables' tags: where its are
    }
    scdEditing = false;
    schedChanged();
  });
  $('#schedules').addEventListener('click', async (e) => {
    const mb = e.target.closest('[data-menu]');
    if (mb) {
      // a table's ⋯: the others' shut
      $$('#scd-body .scd-menu').forEach((m) => m.id !== `menu-${mb.dataset.menu}` && (m.hidden = true));
      return;
    }
    const op = e.target.closest('[data-scd-open]');
    if (op) {
      scdSel = op.dataset.scdOpen;
      scdView = 'sched';
      scdNote = '';
      return renderSchedules();
    }
    const fo = e.target.closest('[data-scd-fold]');
    if (fo) {
      const f = fo.dataset.scdFold;
      if (scdFolds.has(f)) scdFolds.delete(f);
      else scdFolds.add(f);
      store.set('pe:scdFolds', [...scdFolds]);
      return renderSchedules();
    }
    const nk = e.target.closest('[data-scd-new]');
    if (nk) return newSchedule(nk.dataset.scdNew);
    const cn = e.target.closest('[data-scd-cn]');
    if (cn) {
      const [pi, ...k] = cn.dataset.scdCn.split('|');
      return showTagsOf(+pi, k.join('|'), leadOf(schedAt(cn)));
    }
    const s = schedAt(e.target);
    const dr = e.target.closest('[data-scd-delrow]');
    if (dr && s) {
      pushUndo();
      s.rows.splice(+dr.dataset.scdDelrow, 1);
      scdEditing = false;
      return schedChanged();
    }
    const dc = e.target.closest('[data-scd-delcol]');
    if (dc && s) {
      if (s.cols.length < 2) return toast('A schedule needs a column');
      const c = +dc.dataset.scdDelcol;
      pushUndo();
      s.cols.splice(c, 1);
      s.rows.forEach((r) => r.splice(c, 1));
      if (s.key === c) s.key = 0;
      else if (s.key > c) s.key--;
      scdEditing = false;
      return schedChanged();
    }
    const b = e.target.closest('[data-scd]');
    if (!b) return;
    const act = b.dataset.scd;
    if (act === 'close') return closeSchedules();
    if (act === 'read') return startReadSchedule();
    if (act === 'new') return newScheduleDialog();
    if (act === 'excel') return exportSchedulesExcel();
    if (act === 'home') {
      // back to every schedule — to its folder (open), from the folder in where you are
      scdView = 'home';
      scdNote = '';
      const f = b.dataset.scdFolder;
      if (f != null) {
        if (scdFolds.delete(f)) store.set('pe:scdFolds', [...scdFolds]);
        scdFocusFold = f;
      }
      return renderSchedules();
    }
    if (!s) return;
    if (act === 'unskip') {
      // every one left out of its count: counted again
      const l = leadOf(s);
      if (!l.skip) return;
      pushUndo();
      delete l.skip;
      schedChanged({ keepWindow: true });
      return reviewed();
    }
    if (act === 'joinpick') return chooseJoin(s);
    if (act === 'putpick') return choosePut(s);
    if (act === 'folderpick') return chooseFolder(s);
    if (act === 'readinto') return startReadSchedule(leadOf(s).id);
    if (act === 'addrow') {
      pushUndo();
      s.rows.push(s.cols.map(() => ''));
      scdEditing = false;
      schedChanged();
      const ta = $(`#scd-body .scd-table[data-sid="${CSS.escape(s.id)}"] textarea[data-r="${s.rows.length - 1}"][data-c="${s.key}"]`);
      if (ta) ta.focus();
      return;
    }
    if (act === 'addcol') {
      pushUndo();
      s.cols.push('');
      s.rows.forEach((r) => r.push(''));
      scdEditing = false;
      schedChanged();
      const hi = $(`#scd-body .scd-table[data-sid="${CSS.escape(s.id)}"] input.scd-h[data-c="${s.cols.length - 1}"]`);
      if (hi) hi.focus();
      return;
    }
    if (act === 'show') return showSchedParts(s);
    if (act === 'hdrrow') {
      // its headings down into its rows; headings of a schedule with as many columns (it's its next part), else its kind's
      const like = (state.schedules || []).find((x) => x !== s && x.cols.length === s.cols.length);
      const kd = kindOf(s.kind);
      pushUndo();
      s.rows.unshift(s.cols.slice());
      s.cols = like ? like.cols.slice() : kd.cols.length === s.cols.length ? kd.cols.slice() : s.cols.map((_, k) => (k === 0 ? 'Key' : `Column ${k + 1}`));
      if (like) s.key = like.key;
      scdNote = `Its headings are its first row now (${s.rows[0][s.key] || s.rows[0][0]}), its headings ${like ? `${like.name}'s` : 'its kind\'s'}${like ? ` — ⋯ › Join to another schedule… puts them in ${like.name}` : ''}.`;
      scdEditing = false;
      return schedChanged();
    }
    if (act === 'count') return countSchedule(s);
    if (act === 'countmk') return makeCountMarkups(s);
    if (act === 'takeout') {
      const lead = leadOf(s);
      if (lead === s) return;
      pushUndo();
      delete s.group;
      const had = state.chest.some((x) => x.sched === lead.id);
      syncTools(lead);
      if (had) schedTools(s); // its own set, as the schedule had one
      const was = schedFolder(lead);
      if (schedFolder(s) !== was) s.folder = was; // in the folder it was in
      scdSel = s.id;
      scdNote = `${s.name} is a schedule of its own again (its own line in Schedules, in ${was}) — ⋯ › Put in another schedule… puts it back in ${lead.name}.`;
      scdEditing = false;
      return schedChanged();
    }
    if (act === 'delete') {
      const rest = tablesOf(s).filter((x) => x !== s);
      const ok = await dialog({ title: `Delete ${s.name || 'this schedule'}?`, html: `<p>Its ${s.rows.length} row${s.rows.length === 1 ? '' : 's'} go, and its tags on the plans show nothing.${rest.length ? ` The schedule's other table${rest.length === 1 ? '' : 's'} (${esc(rest.map((x) => x.name).join(', '))}) stay${rest.length === 1 ? 's' : ''}.` : ''} Undo brings it back.</p>`, ok: 'Delete it' });
      if (!ok) return;
      pushUndo();
      removeTable(s);
      if (rest.length) scdSel = rest[0].id;
      scdNote = '';
      return schedChanged();
    }
  });
  $('#scd-back').addEventListener('click', (e) => {
    if (e.target.closest('[data-scd="rvall"]')) return reviewAll();
    if (!e.target.closest('[data-scd="back"]')) return;
    $('#scd-back').hidden = true;
    endTagReview();
    $$('.l-flash').forEach((g) => (g.innerHTML = ''));
    $('#schedules').hidden = false;
    renderSchedules(); // its count as it is now
  });
  /** Where a schedule was read, on the drawing (Back to Schedules brings the window back). */
  function showSchedSpot(i, r) {
    const pg = state.pages[i];
    if (!pg) return;
    endTagReview();
    $('#schedules').hidden = true;
    $('#scd-back').hidden = false;
    if (state.viewMode === 'single') goToPage(i, true);
    else setCurrent(i);
    setZoom(Math.min(4, Math.max(0.1, Math.min((viewer.clientWidth - 60) / r.w, (viewer.clientHeight - 60) / r.h))), null, true);
    viewer.scrollLeft = pg.el.offsetLeft + (r.x + r.w / 2) * state.scale - viewer.clientWidth / 2;
    viewer.scrollTop = pg.el.offsetTop + (r.y + r.h / 2) * state.scale - viewer.clientHeight / 2;
    setCurrent(i);
    flashSpot(i, r);
  }
  let scdShowAt = null; // { sid, k }: Show on the drawing again — its parts on its next sheet
  /** Where a table was read — every part of it — on the drawing, lit up: its first sheet's; again, its next sheet's. */
  function showSchedParts(s) {
    const ps = s.parts.filter((p) => state.pages[p.page]);
    if (!ps.length) return;
    const pages = [...new Set(ps.map((p) => p.page))];
    const k = scdShowAt && scdShowAt.sid === s.id ? (scdShowAt.k + 1) % pages.length : 0;
    scdShowAt = { sid: s.id, k };
    const i = pages[k], here = ps.filter((p) => p.page === i).map((p) => p.box);
    showSchedSpot(i, here.reduce((a, b) => unionBox(a, b)));
    flashSpot(i, here);
    if (pages.length > 1) toast(`Its parts on ${scdSheet(i)} (sheet ${k + 1} of ${pages.length}) — Show on the drawing again for those on ${scdSheet(pages[(k + 1) % pages.length])}`, 5000);
  }
  /** Join a schedule to another with as many columns (its next part): its rows go on as more of the other's (those it
   *  has already left out), with where it was read and its notes; then it goes. */
  async function joinSchedule(s, to, asked) {
    const ok = asked || await dialog({ title: `Join to ${to.name}?`, html: `<p>Its ${s.rows.length} row${s.rows.length === 1 ? '' : 's'} go on as more rows of <b>${esc(to.name)}</b> (under its headings), and this schedule goes. Undo puts it back.</p>`, ok: 'Join them' });
    if (!ok) return;
    pushUndo();
    const has = new Set(to.rows.map((r) => tagKey(r[to.key])).filter(Boolean));
    const fresh = s.rows.filter((r) => !tagKey(r[s.key]) || !has.has(tagKey(r[s.key])));
    to.rows.push(...fresh.map((r) => to.cols.map((_, c) => r[c] || '')));
    to.parts.push(...s.parts);
    to.notes = [...new Set([...to.notes, ...s.notes])];
    mergeSkip(s, leadOf(to));
    removeTable(s, to);
    schedTools(to);
    scdSel = to.id;
    scdNote = `${fresh.length} row${fresh.length === 1 ? '' : 's'} joined to ${to.name}${fresh.length < s.rows.length ? ` (${s.rows.length - fresh.length} it had already)` : ''}.`;
    scdEditing = false;
    schedChanged();
  }
  /** Put a table in another schedule as a table of its own (its own headings): one tab for them, counted together, their
   *  tools in one Tool Chest set, one sheet in Excel. A schedule with tables of its own: all of them go. */
  async function putInSchedule(s, to, asked) {
    const lead = leadOf(to);
    if (!lead || leadOf(s) === lead) return;
    const moving = leadOf(s) === s ? tablesOf(s) : [s], more = moving.length - 1;
    const ok = asked || await dialog({
      title: `Put it in ${lead.name}?`,
      html: `<p><b>${esc(s.name)}</b>${more ? ` and its ${more} other table${more === 1 ? '' : 's'} go` : ' goes'} in <b>${esc(lead.name)}</b> as ${more ? 'tables' : 'a table'} of ${more ? 'their' : 'its'} own — ${more ? 'each its' : 'its'} own headings. One tab for them: their tags counted together, their tools in one Tool Chest set, one sheet in Excel.</p><p class="muted small">Take out puts it back on its own; Undo too.</p>`,
      ok: 'Put it in',
    });
    if (!ok) return;
    pushUndo();
    const was = leadOf(s);
    for (const t of moving) {
      mergeSkip(t, lead);
      t.group = lead.id;
    }
    syncGroup(lead);
    if (was !== s) syncTools(was); // the schedule it was in: without its tools
    schedTools(lead);
    const ts = tablesOf(lead);
    scdSel = s.id;
    scdJump = s.id;
    scdNote = `${s.name} is in ${lead.name} now: table ${ts.indexOf(s) + 1} of ${ts.length}, its own headings — its tags counted with the others', its tools in its Tool Chest set.`;
    scdEditing = false;
    schedChanged();
  }
  /** ⋯ › Join to another schedule…: which one (as many columns) — its rows go on as more of that one's. */
  async function chooseJoin(s) {
    const can = (state.schedules || []).filter((x) => x !== s && x.cols.length === s.cols.length);
    if (!can.length) return toast('No other schedule has as many columns');
    const r = await dialog({
      title: `Join ${s.name} to…`,
      html: `<p class="muted small">Its ${s.rows.length} row${s.rows.length === 1 ? '' : 's'} go on as more rows of the schedule you pick, under its headings (its next part), with where it was read and its notes — and this one goes. Undo puts it back.</p>`,
      fields: [{ name: 'to', label: 'Join it to', type: 'select', value: can[0].id, options: can.map((x) => ({ value: x.id, label: `${x.name} (${x.rows.length})` })) }],
      ok: 'Join them',
    });
    const to = r && schedById(r.to);
    if (to) joinSchedule(s, to, true);
  }
  /** ⋯ › Put in another schedule…: which one — a table of it, its own headings. */
  async function choosePut(s) {
    const lead = leadOf(s), can = (state.schedules || []).filter((x) => leadOf(x) === x && x !== lead);
    if (!can.length) return toast('There is no other schedule to put it in');
    const all = lead === s && tablesOf(s).length > 1, more = all ? tablesOf(s).length - 1 : 0;
    const r = await dialog({
      title: `Put ${s.name} in…`,
      html: `<p class="muted small">${all ? `It and its ${more} other table${more === 1 ? '' : 's'} go` : 'It goes'} in the schedule you pick as ${all ? 'tables' : 'a table'} of ${all ? 'their' : 'its'} own — ${all ? 'each its' : 'its'} own headings. One schedule then: their tags counted together, their tools in one Tool Chest set, one sheet in Excel. Take out puts it back on its own; Undo too.</p>`,
      fields: [{ name: 'to', label: 'Put it in', type: 'select', value: can[0].id, options: can.map((x) => ({ value: x.id, label: x.name })) }],
      ok: 'Put it in',
    });
    const to = r && schedById(r.to);
    if (to) putInSchedule(s, to, true);
  }
  /** ⋯ › Move to folder…: where it's filed on the Schedules page — a discipline's folder or one of your own. */
  async function chooseFolder(s) {
    const lead = leadOf(s), cur = schedFolder(lead);
    const used = (state.schedules || []).filter((x) => leadOf(x) === x).map(schedFolder);
    const inSet = state.pages.map((_, i) => discOfPage(i)).filter(Boolean);
    const names = [...new Set([...used, ...inSet, cur])].sort((a, b) => folderRank(a) - folderRank(b) || a.localeCompare(b));
    const asked = dialog({
      title: `Move ${lead.name} to…`,
      html: '<p class="muted small">The folder it\'s filed in on the Schedules page: its discipline\'s, or one of your own. Only where it\'s listed — its tags, tools and count stay as they are.</p>',
      fields: [
        { name: 'f', label: 'Folder', type: 'select', value: cur, options: [...names.map((n) => ({ value: n, label: n })), { value: '\u0001new', label: 'A new folder…' }] },
        { name: 'nm', label: 'The new folder\'s name', value: '' },
      ],
      ok: 'Move it',
    });
    newNameField('f', 'nm');
    const r = await asked;
    if (!r) return;
    const f = (r.f === '\u0001new' ? String(r.nm || '') : r.f).trim();
    if (!f || f === cur) return;
    pushUndo();
    lead.folder = f;
    if (folderAuto(lead) === f) delete lead.folder; // its own again: filed by its sheet
    scdNote = `${lead.name} is in the ${f} folder now.`;
    scdEditing = false;
    schedChanged();
  }
  /** A window's name box for a new one (a layer, a folder): shown only when A new… is picked. */
  function newNameField(pick, name) {
    const sel = $(`#dlg-body select[name="${pick}"]`), nm = $(`#dlg-body input[name="${name}"]`);
    if (!sel || !nm) return;
    const sync = () => {
      const on = sel.value === '\u0001new';
      nm.closest('label').hidden = !on;
      if (on && document.activeElement === sel) setTimeout(() => nm.focus(), 0);
    };
    sel.addEventListener('change', sync);
    sync();
  }
  /** New schedule: pick its kind — its headings filled in. */
  async function newScheduleDialog() {
    const html = '<p class="muted small">Its headings are filled in for its kind — rename them, add or take out columns as the drawings have them, then type each row in. (Or Read from the drawing: the schedule on its sheet is read for you.)</p>' +
      `<div class="scd-kinds">${SCHED_KINDS.map((x, k) => `<label class="scd-kind"><input type="radio" name="scdk" value="${x.k}"${k === 0 ? ' checked' : ''} /><span><b>${esc(kindLabel(x))}</b><span class="muted small">${esc(x.cols.join(' · '))}</span></span></label>`).join('')}</div>`;
    const res = await dialog({ title: 'New schedule', html, ok: 'Make it', focus: false });
    if (!res) return;
    const ck = $('#dlg-body [name="scdk"]:checked');
    newSchedule(ck ? ck.value : 'custom');
  }
  function newSchedule(k) {
    const kd = kindOf(k), i = Math.max(0, state.current || 0);
    pushUndo();
    const kdd = !kd.sheet && KIND_DISC[kd.k], sc = kdd && state.pages.some((_, k) => discOfPage(k) === kdd) ? { scope: 'disc', disc: kdd, pages: [i] } : scopeFor(kd, i);
    const s = normSchedule({ id: schedId(), kind: kd.k, name: kd.name, cols: kd.cols.slice(), key: 0, rows: Array.from({ length: 5 }, () => kd.cols.map(() => '')), ...sc, parts: [], by: state.author, when: new Date().toISOString() });
    state.schedules = [...(state.schedules || []), s];
    scdSel = s.id;
    schedChanged();
    openSchedules(s.id, { note: `${kd.name}: type each row in, its tag (${kd.cols[0]}) first — + Row adds more. Its tags show on ${s.scope === 'sheet' ? scdSheet(i) : s.scope === 'disc' ? `the ${s.disc} sheets` : 'every sheet'} (Tags shown on, to change).` });
  }
  /** Every schedule as a sheet of an Excel workbook. */
  async function exportSchedulesExcel() {
    const list = state.schedules || [];
    if (!list.length) return toast('No schedules yet');
    const S = PE.xlsx.ST, used = new Set();
    const leads = list.filter((x) => leadOf(x) === x);
    const sheets = leads.map((s) => {
      const tables = tablesOf(s);
      const nm = String(s.name || 'Schedule').replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) || 'Schedule';
      let name = nm, k = 2;
      while (used.has(name.toLowerCase())) name = `${nm.slice(0, 24)} (${k++})`;
      used.add(name.toLowerCase());
      const from = tables.flatMap((t) => t.parts).filter((p) => state.pages[p.page]).map((p) => scdSheet(p.page));
      const nc = Math.max(...tables.map((t) => t.cols.length));
      const pad = (r) => Array.from({ length: nc }, (_, c) => (r[c] == null ? '' : r[c]));
      const rows = [], styles = [];
      const add = (r, st) => {
        rows.push(pad(r));
        styles.push(st || []);
      };
      tables.forEach((t, ti) => {
        // the next tables: its name and its own headings over its rows
        if (ti) {
          add([]);
          add([t.name], [S.title]);
          add(t.cols.map((c, j) => c || `Column ${j + 1}`), t.cols.map(() => S.header));
        }
        t.rows.forEach((r) => add(r));
        if (t.notes.length) {
          add(['']);
          add(['Notes']);
          t.notes.forEach((x) => add([x]));
        }
      });
      const width = (c) => Math.round(Math.min(60, Math.max(8, ...tables.flatMap((t) => [t.cols[c], ...t.rows.map((r) => r[c])]).map((v) => String(v || '').length * 0.9))));
      return {
        name,
        title: `${s.name} — ${state.fileName || 'Drawing'}${from.length ? ` (read from ${[...new Set(from)].join(', ')})` : ''}`,
        columns: Array.from({ length: nc }, (_, c) => ({ header: c < s.cols.length ? s.cols[c] || `Column ${c + 1}` : '', width: width(c), style: S.wrap })),
        rows,
        styles,
      };
    });
    // and how many of each tag, sheet by sheet: counted for it (its tables together)
    toast('Counting the tags…', 8000);
    for (const s of leads) {
      const c = await countsFor(s);
      if (!c) continue;
      const groups = schedKeys(s), many = groups.length > 1;
      const at = (t, k, i) => (c.n.get(`${t.id}|${k}`) || new Map()).get(i) || 0;
      const pages = c.pages.filter((i) => groups.some(({ t, keys }) => keys.some((k) => at(t, k, i))));
      if (!pages.length) continue;
      const nm = `${String(s.name || 'Schedule').replace(/[[\]:*?/\\]/g, ' ').slice(0, 22).trim()} Count`;
      sheets.push({
        name: used.has(nm.toLowerCase()) ? `${nm.slice(0, 26)} 2` : nm,
        title: `${s.name} — how many of each tag, sheet by sheet (${state.fileName || 'Drawing'})`,
        columns: [...(many ? [{ header: 'Table', width: 26, style: S.top }] : []), { header: many ? 'Tag' : s.cols[s.key] || 'Tag', width: 10, style: S.top }, ...pages.map((i) => ({ header: sheetNoOf(pageLabel(i)) || scdSheet(i), width: 11, style: S.intTop })), { header: 'Total', width: 9, style: S.intTop }],
        rows: groups.flatMap(({ t, keys }) => keys.map((k) => {
          const per = pages.map((i) => at(t, k, i));
          return [...(many ? [t.name] : []), t.rows.find((r) => tagKey(r[t.key]) === k)[t.key], ...per, per.reduce((a, b) => a + b, 0)];
        })),
      });
    }
    const blob = PE.xlsx.workbook(sheets);
    await deliverFile(blob, `${baseName().replace(/-(markup|flattened)$/i, '')}-schedules.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Schedules ready');
  }

  /* ---- the tags on the plans: hover one (a mouse), tap it (iPad) — its row ---- */
  const tagKey = (s) => String(s == null ? '' : s).toUpperCase().replace(/\s+/g, ' ').trim().replace(/^[([{<"'‘“]+|[)\]}>"'’”.,;:]+$/g, '');
  // what may stand by a tag on the plan: its circuit (#1, 12), TYP, (E) existing, EM…
  const BESIDE_TAG = /^(#\d{1,3}[A-Z]?|\d{1,3}|TYP\.?|TYPICAL|\(?[ENRXD]\)?|EM|NL|WP|GFCI?)$/i;
  let tagIdx = { ver: -1, by: new Map(), sg: null };
  /** A page's tags: each key of the schedules there, with its rows. */
  function tagIndexOn(i) {
    if (tagIdx.ver !== schedVer) tagIdx = { ver: schedVer, by: new Map(), sg: null };
    let m = tagIdx.by.get(i);
    if (m) return m;
    m = new Map();
    const list = state.schedules || [];
    if (list.length) {
      if (!tagIdx.sg) tagIdx.sg = sheetGroups();
      const disc = (k) => (tagIdx.sg[k] && tagIdx.sg[k].disc) || '';
      for (const s of list) {
        if (!schedOn(s, i, disc)) continue;
        for (const row of s.rows) {
          const k = tagKey(row[s.key]);
          if (!k || k.length > 14) continue;
          if (!m.has(k)) m.set(k, []);
          if (!m.get(k).some((x) => x.s === s)) m.get(k).push({ s, row });
        }
      }
    }
    tagIdx.by.set(i, m);
    return m;
  }
  const inBoxTol = (pt, b, tol) => pt[0] >= b.x - tol && pt[0] <= b.x + b.w + tol && pt[1] >= b.y - tol && pt[1] <= b.y + b.h + tol;
  /* a callout bubble's number — a detail's, a section's, an elevation's: 1 just over (or under) the number of a sheet of
     the set (A-302). It's no tag. */
  let calloutCache = { sig: null, idx: null };
  function calloutSheets() {
    const labels = allLabels(), sig = labels.join('\u0001');
    if (calloutCache.sig !== sig) calloutCache = { sig, idx: sheetIndex(labels) };
    return calloutCache.idx;
  }
  function isCalloutNo(pw, ph) {
    if (!pw || ph.tokens.length !== 1 || !/^[A-Z0-9]{1,3}$/i.test(ph.text.trim()) || (ph.dir && Math.abs(ph.dir[1]) > 0.1)) return false;
    const idx = calloutSheets();
    if (!idx || !idx.size) return false;
    const b = ph.box, cx = b.x + b.w / 2, h = b.h;
    return pw.phrases.some((q) => {
      if (q === ph || q.tokens.length > 2) return false;
      const qb = q.box;
      if (Math.abs(qb.x + qb.w / 2 - cx) > Math.max(qb.w / 2, h)) return false;
      const under = qb.y - (b.y + b.h), over = b.y - (qb.y + qb.h);
      if (!((under >= -h * 0.3 && under <= h * 1.5) || (over >= -h * 0.3 && over <= h * 1.5))) return false;
      return q.tokens.some((tk) => targetOf(tk.t, idx) != null);
    });
  }
  /** Where a word is on a sheet (its middle): how a schedule keeps the ones left out of its count. */
  const tagSpot = (i, b) => `${i}|${r2(b.x + b.w / 2)}|${r2(b.y + b.h / 2)}`;
  /** A word you left out of a schedule's count: it isn't one of its tags. */
  const leftOut = (sc, i, b) => {
    const l = leadOf(sc);
    return !!(l && l.skip && l.skip.includes(tagSpot(i, b)));
  };
  /** A phrase's tag: the phrase itself (a key with a space in it), else a word of it with just its circuit, TYP… by it —
   *  not a callout's number (given the sheet's words, pw). */
  function tagOfPhrase(ph, idx, pt, tol, pw) {
    if (ph.tokens.length > 4) return null;
    if (ph.tokens.length > 1) {
      const kw = tagKey(ph.text);
      if (idx.has(kw) && (!pt || inBoxTol(pt, ph.box, tol))) return { key: kw, rows: idx.get(kw), box: ph.box };
    }
    for (const tk of ph.tokens) {
      const k = tagKey(tk.t), rows = idx.get(k);
      if (!rows) continue;
      if (ph.tokens.length > 1 && !ph.tokens.every((o) => o === tk || BESIDE_TAG.test(o.t))) continue;
      if (pt && !inBoxTol(pt, tk.box, tol)) continue;
      if (ph.tokens.length === 1 && isCalloutNo(pw, ph)) return null;
      return { key: k, rows, box: tk.box };
    }
    return null;
  }
  let tagCountCache = { ver: -1, by: new Map() };
  /** A sheet's tags, counted: each tag of the schedules there, where each one is — not those in the schedules' own
   *  tables (where one was read). Null while its words aren't read yet. */
  function tagCountsOn(i) {
    const pg = state.pages[i];
    if (!pg || !pg.words) return null;
    if (tagCountCache.ver !== schedVer) tagCountCache = { ver: schedVer, by: new Map() };
    let out = tagCountCache.by.get(i);
    if (out) return out;
    out = new Map();
    const idx = tagIndexOn(i);
    if (idx.size) {
      const own = (state.schedules || []).flatMap((x) => x.parts.filter((pt) => pt.page === i).map((pt) => pt.box));
      for (const ph of pg.words.phrases) {
        const t = tagOfPhrase(ph, idx, null, 0, pg.words);
        if (!t) continue;
        const cx = t.box.x + t.box.w / 2, cy = t.box.y + t.box.h / 2;
        if (own.some((b) => cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h)) continue;
        if (!out.has(t.key)) out.set(t.key, { rows: t.rows, boxes: [] });
        out.get(t.key).boxes.push(t.box);
      }
    }
    tagCountCache.by.set(i, out);
    return out;
  }
  /** How many of one schedule's tag there are on a sheet. */
  const countOn = (i, sc, key) => {
    const e = (tagCountsOn(i) || new Map()).get(key);
    return e && e.rows.some((r) => r.s === sc) ? e.boxes.filter((b) => !leftOut(sc, i, b)).length : 0;
  };
  const wordsAsked = new WeakSet();
  /** A page's words read in the background (once): its tags can be found then. */
  function wordsSoon(i) {
    const pg = state.pages[i];
    if (!pg || pg.words || wordsAsked.has(pg)) return;
    wordsAsked.add(pg);
    pageWords(i).then(() => state.showTags && renderTagMarks(i)).catch(() => {});
  }
  /** The tag at a spot of a page — a word there that a schedule for that sheet has. */
  function tagAt(i, pt, tol) {
    const pg = state.pages[i];
    if (!pg || !pt || !(state.schedules && state.schedules.length)) return null;
    const idx = tagIndexOn(i);
    if (!idx.size) return null;
    if (!pg.words) {
      wordsSoon(i);
      return null;
    }
    for (const ph of pg.words.phrases) {
      if (!inBoxTol(pt, ph.box, tol)) continue;
      const hit = tagOfPhrase(ph, idx, pt, tol, pg.words);
      const rows = hit && hit.rows.filter((r) => !leftOut(r.s, i, hit.box)); // not for a schedule you left it out of
      if (rows && rows.length) return { ...hit, rows, page: i };
    }
    return null;
  }
  const tagCard = { hit: null, pinned: false, timer: 0, hoverKey: null };
  function tagCardHTML(hit, pinned) {
    const one = ({ s, row }) => {
      const kv = s.cols.map((h, c) => [h, row[c], c]).filter(([, v, c]) => c !== s.key && String(v || '').trim());
      const n = countOn(hit.page, s, hit.key);
      return `<div class="tc-one"><div class="tc-head"><span class="tc-key">${esc(row[s.key])}</span><span class="tc-name">${esc(s.name)}</span>${n ? `<span class="tc-n" title="Tags with ${esc(row[s.key])} on this sheet (not in the schedule itself)">${n} on this sheet</span>` : ''}</div>` +
        (kv.length ? `<dl class="tc-kv">${kv.map(([h, v]) => `<dt>${esc(h || '—')}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '<div class="muted small">Nothing in its row yet — type it in the schedule.</div>') +
        (pinned ? `<div class="tc-foot"><button type="button" class="btn small" data-tc-open="${esc(s.id)}">Open the schedule</button></div>` : '') + '</div>';
    };
    return (pinned ? '<button type="button" class="tc-x" data-tc="close" title="Close (Esc)" aria-label="Close">✕</button>' : '') + hit.rows.map(one).join('');
  }
  /** The card of a tag, by it on the screen (under it, or over it when there's no room). */
  function showTagCard(hit, pinned) {
    const pg = state.pages[hit.page];
    if (!pg || !pg.el) return;
    const el = $('#tag-card');
    el.innerHTML = tagCardHTML(hit, pinned);
    el.classList.toggle('pinned', !!pinned);
    el.hidden = false;
    tagCard.hit = hit;
    tagCard.pinned = !!pinned;
    const r = pg.el.getBoundingClientRect(), k = state.scale, b = hit.box;
    const t = { x: r.left + b.x * k, y: r.top + b.y * k, w: b.w * k, h: b.h * k };
    const W = window.innerWidth, H = window.innerHeight, cw = el.offsetWidth, ch = el.offsetHeight;
    const x = Math.min(Math.max(8, t.x - 6), W - cw - 8);
    let y = t.y + t.h + 10;
    if (y + ch > H - 8) y = t.y - ch - 10 >= 8 ? t.y - ch - 10 : Math.max(8, H - ch - 8);
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    markTag(hit);
  }
  function hideTagCard() {
    clearTimeout(tagCard.timer);
    tagCard.hoverKey = null;
    viewer.classList.remove('on-tag');
    if (!tagCard.hit) return;
    tagCard.hit = null;
    tagCard.pinned = false;
    $('#tag-card').hidden = true;
    markTag(null);
  }
  /** The tag the card is about, lit up on the drawing. */
  function markTag(hit) {
    $$('.l-tagon').forEach((g) => (g.innerHTML = ''));
    if (!hit) return;
    const pg = state.pages[hit.page];
    if (!pg || !pg.svg) return;
    let g = pg.svg.querySelector('.l-tagon');
    if (!g) {
      g = svgEl('g', { class: 'l-tagon' });
      pg.svg.append(g);
    }
    const b = hit.box, p = Math.max(1.5, b.h * 0.3);
    g.innerHTML = `<rect x="${b.x - p}" y="${b.y - p}" width="${b.w + p * 2}" height="${b.h + p * 2}" rx="${p}" fill="#ffb300" fill-opacity="0.25" stroke="#ff8f00" stroke-width="1.75" vector-effect="non-scaling-stroke"/>`;
  }
  /** A mouse over the drawing: a moment on a tag shows its card; off it, the card goes. */
  const HOVER_TOOLS = new Set(['select', 'pan', 'selectbox', 'count', 'link']);
  function hoverTag(i, p) {
    if (tagCard.pinned) return;
    const hit = i == null || !p || !HOVER_TOOLS.has(state.tool) || state.pickSchedule ? null : tagAt(i, p, 2 / state.scale);
    const key = hit ? `${i}|${hit.key}|${r2(hit.box.x)}|${r2(hit.box.y)}` : null;
    viewer.classList.toggle('on-tag', !!hit && (state.tool === 'select' || state.tool === 'pan'));
    if (key === tagCard.hoverKey) return;
    tagCard.hoverKey = key;
    clearTimeout(tagCard.timer);
    if (!hit) {
      if (tagCard.hit) tagCard.timer = setTimeout(hideTagCard, 150);
      return;
    }
    tagCard.timer = setTimeout(() => showTagCard(hit, false), tagCard.hit ? 60 : 300);
  }
  /** Properties: a fixture's row (a markup made from its schedule, or the tool of its type), heading by heading. */
  function renderSchedProps(a) {
    const box = $('#p-sched');
    const sr = a ? schedRowOf(a) : null;
    box.hidden = !sr;
    if (!sr) return;
    const { s: sc, row } = sr;
    const kv = sc.cols.map((h, c) => [h, row[c], c]).filter(([, v, c]) => c !== sc.key && String(v || '').trim());
    box.innerHTML = `<div class="ps-head"><span class="tc-key">${esc(row[sc.key])}</span><span class="ps-name">${esc(sc.name)}</span></div>` +
      (kv.length ? `<dl class="tc-kv">${kv.map(([h, v]) => `<dt>${esc(h || '—')}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '<div class="muted small">Nothing in its row yet.</div>') +
      `<button type="button" class="linkish small" data-ps-open="${esc(sc.id)}">Open the schedule</button>`;
  }
  $('#p-sched').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ps-open]');
    if (b) openSchedules(b.dataset.psOpen);
  });
  /** A tap (or click) on a tag: its card, kept till you tap elsewhere. */
  function pinTagCard(hit) {
    clearTimeout(tagCard.timer);
    showTagCard(hit, true);
    return true;
  }
  /** A tap at a spot: its tag's card — once the sheet's words are read, when they're still being read. */
  function pinTagAt(i, p, tol) {
    const tg = tagAt(i, p, tol);
    if (tg) return pinTagCard(tg);
    const pg = state.pages[i];
    if (pg && !pg.words && state.schedules.length && tagIndexOn(i).size) {
      pageWords(i).then(() => {
        const t2 = tagAt(i, p, tol);
        if (t2) pinTagCard(t2);
      }).catch(() => {});
    }
    return false;
  }
  /** A sheet in view: its words read ahead (a tap on a tag shows its row at once), its tags outlined (Show Tags). */
  function tagsInView(i) {
    if (state.showTags) return renderTagMarks(i);
    if (tagIndexOn(i).size) wordsSoon(i);
  }
  $('#tag-card').addEventListener('click', (e) => {
    if (e.target.closest('[data-tc="close"]')) return hideTagCard();
    const op = e.target.closest('[data-tc-open]');
    if (op) openSchedules(op.dataset.tcOpen);
  });
  viewer.addEventListener('scroll', () => tagCard.hit && hideTagCard(), { passive: true });
  viewer.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && !tagCard.pinned && hideTagCard());
  /** Show Tags: every tag a schedule has, outlined on the sheets (as they come into view). */
  function renderTagMarks(i) {
    const pg = state.pages[i];
    if (!pg || !pg.svg) return;
    let g = pg.svg.querySelector('.l-tags');
    const idx = state.showTags && state.schedules && state.schedules.length ? tagIndexOn(i) : null;
    if (!idx || !idx.size) {
      if (g) {
        g.innerHTML = '';
        delete g.dataset.v;
      }
      return;
    }
    if (!pg.words) return wordsSoon(i);
    if (!g) {
      g = svgEl('g', { class: 'l-tags' });
      pg.svg.insertBefore(g, pg.layers.annots);
    }
    if (g.dataset.v === String(schedVer)) return;
    let h = '';
    for (const ph of pg.words.phrases) {
      const t = tagOfPhrase(ph, idx, null, 0, pg.words);
      if (!t || t.rows.every((r) => leftOut(r.s, i, t.box))) continue;
      const b = t.box, p = Math.max(1, b.h * 0.22);
      h += `<rect x="${r2(b.x - p)}" y="${r2(b.y - p)}" width="${r2(b.w + p * 2)}" height="${r2(b.h + p * 2)}" rx="${r2(p)}"/>`;
    }
    g.innerHTML = h;
    g.dataset.v = String(schedVer);
  }
  function toggleShowTags() {
    if (!state.showTags && !(state.schedules && state.schedules.length)) return toast('No schedules yet — View › Schedules: read one from its sheet, or make one', 4500);
    state.showTags = !state.showTags;
    store.set('pe:showTags', state.showTags);
    updateToggleButtons();
    state.pages.forEach((_, i) => (visible.has(i) || !state.showTags) && renderTagMarks(i));
    toast(state.showTags ? 'Tags shown: the ones a schedule has, outlined — hover one (tap it on iPad) to see its row' : 'Tags not outlined — hovering one (tapping it on iPad) still shows its row', 4000);
  }
  // what you do in the report
  $('#sheet-report').addEventListener('click', (e) => {
    const tb = e.target.closest('[data-srp-tab]');
    if (tb) {
      // a tab (or a count): that list
      srpTab = tb.dataset.srpTab;
      applySrpTab();
      $('#srp-body').scrollTop = 0;
      return;
    }
    const fx = e.target.closest('[data-srp-fix]');
    if (fx) return fixSheet(+fx.dataset.srpFix);
    const ux = e.target.closest('[data-srp-ufix]');
    if (ux) return fixReference(ux.dataset.srpUfix);
    const lx = e.target.closest('[data-srp-lfix]');
    if (lx) return fixLeftOut(+lx.dataset.srpLfix);
    const mk = e.target.closest('[data-srp-mk]');
    if (mk) return srpNotLinked[+mk.dataset.srpMk] && linkSpots([srpNotLinked[+mk.dataset.srpMk]]);
    const mg = e.target.closest('[data-srp-mkg]');
    if (mg) return srpGroups.notlinked[+mg.dataset.srpMkg] && linkSpots(srpGroups.notlinked[+mg.dataset.srpMkg].all.slice());
    const b = e.target.closest('[data-srp]');
    if (b) {
      const act = b.dataset.srp;
      if (act === 'close') return closeSheetReport();
      if (act === 'excel') return exportSheetIndexExcel();
      if (act === 'pdf') {
        // what isn't linked goes in too, once the drawings are read
        return scanUnlinked().catch(() => {}).then(() => {
          closeSheetReport();
          openPreview('index');
        });
      }
      if (act === 'link-all') return linkSpots(srpNotLinked.slice());
      if (act === 'auto') {
        closeSheetReport();
        return autoSheets();
      }
      return;
    }
    const lk = e.target.closest('[data-srp-link]');
    if (lk) {
      // the link on the drawing, lit up
      const a = state.annots.find((x) => x.id === lk.dataset.srpLink);
      if (!a) return;
      return showReportSpot(a.page, G.rectFrom(a.points[0], a.points[1]));
    }
    const sp = e.target.closest('[data-srp-spot]');
    if (sp) {
      // a spot on the drawing — a reference with no hyperlink, or one of the PDF's own — lit up
      const [i, x, y, w, h] = sp.dataset.srpSpot.split('|').map(Number);
      return showReportSpot(i, { x, y, w, h });
    }
    const row = e.target.closest('[data-srp-page]');
    if (row) {
      $('#sheet-report').hidden = true;
      $('#srp-back').hidden = false;
      showWholePage(+row.dataset.srpPage);
    }
  });
  // the floor tabs, the Sheets panel
  $('#floor-tabs').addEventListener('click', (e) => {
    if (e.target.closest('[data-ft-hide]')) return setFloorTabs(false);
    const b = e.target.closest('[data-ft-page]');
    if (b) switchSheetKeepView(+b.dataset.ftPage);
  });
  $('#sh-list').addEventListener('click', (e) => {
    const g = e.target.closest('[data-sh-grp]');
    if (g) {
      const k = `${shBy}:${g.dataset.shGrp}`;
      shOpen.set(k, shOpen.get(k) === false);
      return renderSheetsPanel();
    }
    const r = e.target.closest('[data-sh-page]');
    if (!r) return;
    showWholePage(+r.dataset.shPage);
    if (narrow()) setPanel('left', false);
  });
  $$('[data-sh-by]').forEach((b) => b.addEventListener('click', () => {
    shBy = b.dataset.shBy === 'floor' ? 'floor' : 'disc';
    store.set('pe:sheetsBy', shBy);
    renderSheetsPanel();
  }));
  $('#srp-body').addEventListener('change', (e) => {
    const cb = e.target.closest && e.target.closest('[data-srp-once]');
    if (!cb) return;
    srpOnce = cb.checked;
    store.set('pe:srpOnce', srpOnce);
    const body = $('#srp-body'), tbl = cb.closest('table'), id = tbl && tbl.id, y0 = tbl ? tbl.getBoundingClientRect().top : 0;
    renderSheetReport();
    const t2 = id && document.getElementById(id);
    if (t2) {
      body.scrollTop += t2.getBoundingClientRect().top - y0;
      const cb2 = t2.querySelector('[data-srp-once]');
      if (cb2) cb2.focus({ preventScroll: true });
    }
  });
  $('#srp-back').addEventListener('click', (e) => {
    if (!e.target.closest('[data-srp="back"]')) return;
    $$('.l-flash').forEach((g) => (g.innerHTML = ''));
    $('#srp-back').hidden = true;
    renderSheetReport();
    $('#sheet-report').hidden = false;
  });
  // what you do in the review
  $('#as-review').addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.asrNo != null) {
      const r = asr.rows[+t.dataset.asrNo];
      r.no = t.value.trim();
      t.classList.toggle('fixed', !!(r.read && r.no !== r.read && r.no.startsWith(r.read)));
      asr.dirty = asr.stale = true; // the links go by the numbers
      updateIndexOut();
      reviewCounts();
    } else if (t.dataset.asrName != null) {
      const r = asr.rows[+t.dataset.asrName];
      r.name = t.value.trim();
      r.edited = asr.dirty = true; // yours: Title Case leaves it as you typed it
      updateIndexOut();
    } else if (t.dataset.asrDisc != null || t.dataset.asrFloor != null) {
      // a discipline or a floor: yours (sorted again once you're done with it)
      const r = asr.rows.find((x) => x.page === +(t.dataset.asrDisc != null ? t.dataset.asrDisc : t.dataset.asrFloor));
      if (!r) return;
      if (t.dataset.asrDisc != null) {
        r.disc = t.value.trim().slice(0, 40);
        r.discEdited = true;
      } else {
        r.floor = t.value.trim().slice(0, 40);
        r.floorEdited = true;
      }
      asr.dirty = true;
    }
  });
  $('#as-review').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.asrDisc != null || t.dataset.asrFloor != null) return renderReviewKeep();
    if (t.dataset.asrO) {
      const k = t.dataset.asrO;
      if (k === 'format') asr.opts.format = t.value === 'number' ? 'number' : 'both';
      else if (k === 'tc') {
        asr.opts.titleCase = t.checked;
        for (const r of asr.rows) if (r.found && !r.edited) r.name = t.checked ? titleCase(r.raw) : r.raw;
        return renderReview();
      } else asr.opts[k] = t.checked;
      asr.dirty = true;
      if (k === 'links') return renderReview();
      updateIndexOut();
      reviewCounts();
    } else if (t.dataset.asrKeep != null) {
      asr.keep.set(t.dataset.asrKeep, t.checked);
      t.closest('.asr-link').classList.toggle('off', !t.checked);
      asr.dirty = true;
      reviewCounts();
    } else if (t.dataset.asrTo != null) {
      const key = t.dataset.asrTo;
      if (t.value === '') asr.aim.delete(key);
      else asr.aim.set(key, +t.value);
      const miss = asr.missing.some((l) => l.key === key);
      if (miss) t.closest('.asr-link').classList.toggle('off', t.value === '');
      else if (t.value !== '' && !linkOn({ key })) { // aimed: it's in
        asr.keep.set(key, true);
        const cb = t.closest('.asr-link').querySelector('[data-asr-keep]');
        if (cb) cb.checked = true;
        t.closest('.asr-link').classList.remove('off');
      }
      asr.dirty = true;
      reviewCounts();
    }
  });
  $('#as-review').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-asr-tab]');
    if (tab) {
      asr.tab = tab.dataset.asrTab;
      return renderReview();
    }
    const sh = e.target.closest('[data-asr-show]');
    if (sh) return showOnDrawing(sh.dataset.asrShow);
    const ds = e.target.closest('[data-asr-dsort]');
    if (ds) {
      asr.dsort = ds.dataset.asrDsort;
      return renderReview();
    }
    const b = e.target.closest('[data-asr]');
    if (!b) return;
    const act = b.dataset.asr;
    if (act === 'apply') return applySheetsReview();
    if (act === 'cancel') return cancelReview();
    if (act === 'all-on' || act === 'all-off') {
      for (const l of asr.links) asr.keep.set(l.key, act === 'all-on');
      asr.dirty = true;
      return renderReview();
    }
  });
  $('#asr-back').addEventListener('click', (e) => e.target.closest('[data-asr="back"]') && showReview());

  function pageLabel(i) {
    const l = state.pageLabels && state.pageLabels[i];
    return l ? String(l) : String(i + 1);
  }

  /** A count partly checked off: "2 of 4 completed" (the list, CSV and Excel). */
  function countStatus(a) {
    if (a.type !== 'count' || !a.donePts || a.status === 'Completed') return a.status || '';
    const d = a.points.filter((_, k) => a.donePts[k]).length;
    return d ? `${a.status ? a.status + ' · ' : ''}${d} of ${a.points.length} completed` : a.status || '';
  }
  function rowData(a, idx) {
    const m = G.measure(a, scaleFor(a.page, a));
    const r = {
      a, idx: idx + 1, subject: a.subject || G.TYPE_NAMES[a.type], page: a.page + 1, pageLabel: pageLabel(a.page),
      label: [a.seq && a.seq.text, a.label || (a.type === 'stamp' ? a.text : (a.text || '').replace(/\s+/g, ' '))].filter(Boolean).join(' · '),
      measure: m ? m.text : '', m, q: qty(a, m), author: a.author || '', date: a.created || '',
      status: countStatus(a), comment: a.comment || '', photos: (a.photos || []).length, spacePath: spacePath(a), locked: a.locked ? 1 : 0, layer: a.layer || '',
      photoNames: (a.photos || []).map((ph) => ph.name).concat(a.type === 'image' || a.type === 'attachment' ? [a.fileName || ''] : []).filter(Boolean).join(', '),
      photoDescs: (a.photos || []).filter((ph) => ph.desc).map((ph) => `${ph.name}: ${ph.desc}`).join('; '),
    };
    r.space = spaceText(r.spacePath);
    return r;
  }

  /* The markups list's column filters, like Bluebeam's (and Excel's): each column lists the values in it, and
   * you tick the ones to show. Select all then selects every markup the list shows. */
  const ymdOf = (iso) => {
    const d = iso ? new Date(iso) : null;
    return d && !isNaN(d) ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
  };
  /** The columns you can filter by: each row's value in it, how that reads, and how the values sort. */
  const COL_FILTERS = {
    subject: { name: 'Subject', key: (r) => r.subject || '' },
    page: { name: 'Page', key: (r) => String(r.a.page), text: (v) => pageLabel(+v), order: (v) => +v },
    space: { name: 'Space', key: (r) => r.space || '', blank: '(not in a space)' },
    label: { name: 'Label', key: (r) => r.label || '' },
    measure: { name: 'Measurement', key: (r) => (r.q ? r.q.kind : ''), blank: '(no measurement)' },
    color: { name: 'Color', key: (r) => String((r.a.style && r.a.style.stroke) || '').toLowerCase(), text: (v) => v.toUpperCase(), swatch: true },
    author: { name: 'Author', key: (r) => r.author || '' },
    date: { name: 'Date', key: (r) => ymdOf(r.date), text: (v) => dayOf(v), order: (v) => v, blank: '(no date)' },
    status: { name: 'Status', key: (r) => r.a.status || '', blank: 'None' },
    locked: { name: 'Locked', key: (r) => (r.a.locked ? 'yes' : 'no'), text: (v) => (v === 'yes' ? '🔒 Locked' : 'Not locked') },
    layer: { name: 'Layer', key: (r) => r.a.layer || '', blank: '(no layer)' },
    photos: { name: 'Photos', key: (r) => (r.photos ? 'yes' : 'no'), text: (v) => (v === 'yes' ? 'With photos' : 'No photos') },
  };
  const colText = (f, v) => (v === '' ? f.blank || '(blank)' : f.text ? f.text(v) : v);
  state.colFilter = {}; // column -> the values it shows (no entry: all of them)
  /** The list's rows: the search box, Current page only, and every column's filter but skip's. */
  function filteredRows(skip) {
    const q = $('#markup-filter').value.trim().toLowerCase();
    const pageOnly = $('#markup-page-only').checked;
    let rows = state.annots.filter(listed).map(rowData);
    if (pageOnly) rows = rows.filter((r) => r.a.page === state.current);
    if (q) rows = rows.filter((r) => [r.subject, r.label, r.comment, r.author, r.status, r.measure, r.pageLabel, r.space].join(' ').toLowerCase().includes(q));
    for (const [k, keep] of Object.entries(state.colFilter)) {
      if (k === skip || !keep || !COL_FILTERS[k]) continue;
      rows = rows.filter((r) => keep.has(COL_FILTERS[k].key(r)));
    }
    return rows;
  }

  function listRows() {
    const rows = filteredRows(null);
    const { key, dir } = state.sort;
    rows.sort((x, y) => {
      let a = x[key], b = y[key];
      if (key === 'measure') { a = x.q ? x.q.value : -1; b = y.q ? y.q.value : -1; }
      return (a > b ? 1 : a < b ? -1 : 0) * dir;
    });
    return rows;
  }

  /** Sum quantities by kind+unit. */
  function totals(rows) {
    const tot = new Map();
    for (const r of rows) {
      if (!r.q || r.q.kind === 'Angle') continue;
      const k = r.q.kind + '|' + r.q.unit;
      tot.set(k, (tot.get(k) || 0) + r.q.value);
    }
    return [...tot].map(([k, v]) => {
      const [kind, unit] = k.split('|');
      return { kind, unit, value: v };
    });
  }

  function refreshList() {
    const rows = listRows();
    const tb = $('#markup-table tbody');
    const many = new Set(multiSel().map((a) => a.id));
    tb.innerHTML = rows
      .map((r) => `<tr data-id="${r.a.id}" class="${r.a.id === state.sel || many.has(r.a.id) ? 'sel' : ''}"><td>${r.idx}</td><td>${esc(r.subject)}</td><td title="Page ${r.page}">${esc(r.pageLabel)}</td><td title="${esc(r.space)}">${esc(r.space)}</td>` +
        `<td title="${esc(r.label)}">${esc(r.label)}</td><td>${esc(r.measure)}</td><td><span class="swatch" style="background:${esc(r.a.style.stroke)}"></span></td>` +
        `<td>${esc(r.author)}</td><td>${r.date ? esc(new Date(r.date).toLocaleString()) : ''}</td><td>${esc(r.status)}</td>` +
        `<td class="ph-col">${r.photos ? `<button class="ph-count" data-list-photos="${r.a.id}" title="View photos">📷 ${r.photos}</button>` : ''}</td>` +
        `<td title="${esc(r.layer)}">${esc(r.layer)}</td>` +
        `<td class="lock-col"><button type="button" class="lock-tog${r.locked ? ' on' : ''}" data-list-lock="${r.a.id}" aria-pressed="${r.locked ? 'true' : 'false'}" title="${r.locked ? 'Locked — tap to unlock' : 'Tap to lock it'}">${r.locked ? '🔒' : '🔓'}</button></td>` +
        `<td title="${esc(r.comment)}">${esc(r.comment)}</td></tr>`)
      .join('');
    if (attachStale || !$('[data-body="attach"]').hidden) renderAttachments();
    if (punchStale || !$('[data-body="punch"]').hidden) renderPunch();
    if (spacesStale || !$('[data-body="spaces"]').hidden) renderSpaces();
    if (!$('[data-body="layers"]').hidden) renderLayers();
    if (!$('#completion').hidden) renderCompletion();
    $('#markup-count').textContent = state.annots.filter(listed).length;
    const parts = totals(rows).map((t) => `${t.kind}: ${fmtQty(t.kind, t.value, t.unit)}`);
    $('#markup-totals').textContent = parts.length ? 'Totals — ' + parts.join(' · ') : '';
    // the column filters on, and Select all (how many it selects)
    const on = Object.keys(state.colFilter).filter((k) => state.colFilter[k] && COL_FILTERS[k]);
    $$('#markup-table .col-filt').forEach((b) => {
      const k = b.dataset.col;
      b.classList.toggle('on', on.includes(k));
      b.setAttribute('aria-pressed', on.includes(k) ? 'true' : 'false');
    });
    const cf = $('#col-filters');
    cf.hidden = !on.length;
    if (on.length) $('#col-filters-what').textContent = `Showing ${rows.length} of ${state.annots.filter(listed).length} — filtered by ${on.map((k) => COL_FILTERS[k].name).join(', ')}`;
    const sa = $('#list-select-all');
    sa.textContent = rows.length > 1 ? `Select all ${rows.length}` : 'Select all';
    sa.disabled = !rows.length;
  }

  /** Select every markup the list shows (as filtered) — on the drawing too. */
  function selectListed() {
    const rows = listRows();
    if (!rows.length) return toast('There are no markups in the list to select');
    if (state.tool !== 'select' && state.tool !== 'selectbox') setTool('select');
    selectMany(rows.map((r) => r.a.id));
    // none of them on this page: go to the first one's
    if (!rows.some((r) => r.a.page === state.current)) goToPage(Math.min(...rows.map((r) => r.a.page)));
    const pages = new Set(rows.map((r) => r.a.page));
    if (rows.length > 1) toast(`${rows.length} markups selected${pages.size > 1 ? ` on ${pages.size} pages` : ''}`, 2500);
  }

  /** A column's filter: its values (in the rows the other filters leave), each with how many, ticked if shown. */
  let colMenu = null; // {k, vals} while one is open
  function openColFilter(k, btn) {
    const f = COL_FILTERS[k], m = $('#col-menu');
    if (!f) return;
    const rows = filteredRows(k);
    const counts = new Map();
    for (const r of rows) {
      const v = f.key(r);
      counts.set(v, (counts.get(v) || 0) + 1);
    }
    const sortKey = (v) => (f.order ? f.order(v) : colText(f, v).toLowerCase());
    const vals = [...counts.keys()].sort((x, y) => (x === '') - (y === '') || (sortKey(x) < sortKey(y) ? -1 : sortKey(x) > sortKey(y) ? 1 : 0));
    const keep = state.colFilter[k];
    m.innerHTML = `<div class="cf-head"><b>${esc(f.name)}</b><span class="muted small">${rows.length} markup${rows.length === 1 ? '' : 's'}</span></div>` +
      (vals.length > 8 ? '<input type="search" class="cf-find" placeholder="Find…" aria-label="Find a value" autocomplete="off" />' : '') +
      '<label class="cf-row cf-all"><input type="checkbox" data-cf-all /><span class="cf-t">(Select all)</span></label>' +
      `<div class="cf-vals">${vals.map((v, n) => `<label class="cf-row"><input type="checkbox" data-cf-v="${n}"${!keep || keep.has(v) ? ' checked' : ''} />` +
        `${f.swatch ? `<span class="swatch" style="background:${esc(v || 'transparent')}"></span>` : ''}<span class="cf-t" title="${esc(colText(f, v))}">${esc(colText(f, v))}</span><span class="cf-n">${counts.get(v)}</span></label>`).join('') ||
        '<div class="muted small cf-none">No markups in the list</div>'}</div>` +
      '<div class="cf-acts"><button type="button" class="btn small" data-cf="clear">Clear filter</button><span class="grow"></span>' +
      '<button type="button" class="btn small" data-cf="show" title="Show only these in the list">Show</button>' +
      '<button type="button" class="btn small primary" data-cf="select" title="Show only these, and select them on the drawing">Select them</button></div>';
    $('[data-cf="clear"]', m).disabled = !keep;
    colMenu = { k, vals };
    m.hidden = false;
    // under the column's heading, or over it when there's more room there (the list is at the bottom)
    const r = btn.closest('th').getBoundingClientRect();
    const w = Math.min(300, innerWidth - 16);
    m.style.width = `${w}px`;
    m.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
    const below = innerHeight - r.bottom - 10, above = r.top - 10;
    if (below >= Math.min(320, m.scrollHeight) || below >= above) {
      m.style.top = `${r.bottom + 2}px`;
      m.style.bottom = '';
      m.style.maxHeight = `${Math.min(480, below)}px`;
    } else {
      m.style.top = '';
      m.style.bottom = `${innerHeight - r.top + 2}px`;
      m.style.maxHeight = `${Math.min(480, above)}px`;
    }
    syncColMenu();
  }
  function closeColFilter() {
    colMenu = null;
    $('#col-menu').hidden = true;
  }
  /** (Select all) ticked when every value shown is, half when some are; Show and Select need one. */
  function syncColMenu() {
    const m = $('#col-menu');
    const all = $('[data-cf-all]', m);
    const vis = $$('.cf-vals .cf-row:not([hidden]) input', m);
    all.checked = vis.length > 0 && vis.every((b) => b.checked);
    all.indeterminate = !all.checked && vis.some((b) => b.checked);
    $('[data-cf="show"]', m).disabled = $('[data-cf="select"]', m).disabled = !colPicked().length;
  }
  /** The values ticked — while something is typed in Find, only the ones it finds (as in Excel). */
  function colPicked() {
    const find = $('#col-menu .cf-find');
    const searching = !!(find && find.value.trim());
    return colMenu ? colMenu.vals.filter((_, n) => {
      const box = $(`#col-menu [data-cf-v="${n}"]`);
      return box && box.checked && !(searching && box.closest('.cf-row').hidden);
    }) : [];
  }
  $('#col-menu').addEventListener('change', (e) => {
    const all = e.target.closest('[data-cf-all]');
    if (all) $$('#col-menu .cf-vals .cf-row:not([hidden]) input').forEach((b) => (b.checked = all.checked));
    syncColMenu();
  });
  $('#col-menu').addEventListener('input', (e) => {
    if (!e.target.closest('.cf-find')) return;
    const q = e.target.value.trim().toLowerCase();
    $$('#col-menu .cf-vals .cf-row').forEach((row) => (row.hidden = !!q && !row.textContent.toLowerCase().includes(q)));
    syncColMenu();
  });
  $('#col-menu').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cf]');
    if (!b || !colMenu) return;
    const { k, vals } = colMenu;
    if (b.dataset.cf === 'clear') delete state.colFilter[k];
    else {
      const keep = new Set(colPicked());
      if (keep.size === vals.length) delete state.colFilter[k];
      else state.colFilter[k] = keep;
    }
    closeColFilter();
    refreshList();
    if (b.dataset.cf === 'select') selectListed();
  });
  // a tap anywhere else closes it (nothing changes); so does Esc
  document.addEventListener('pointerdown', (e) => {
    if (colMenu && !e.target.closest('#col-menu') && !e.target.closest('.col-filt')) closeColFilter();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (colMenu && e.key === 'Escape') {
      e.stopPropagation();
      closeColFilter();
    }
  }, true);

  $('#markup-table tbody').addEventListener('click', (e) => {
    const tr = e.target.closest('tr');
    if (!tr) return;
    const a = state.annots.find((x) => x.id === tr.dataset.id);
    if (!a) return;
    if (e.target.closest('[data-list-photos]')) return openMarkupPhotos(a, firstPhotoIndex(a));
    if (e.target.closest('[data-list-lock]')) return setLocked([a], !a.locked);
    // Shift / Ctrl / ⌘-click (or a click with Select Multiple): in or out of the selection
    if ((e.shiftKey || e.ctrlKey || e.metaKey || state.tool === 'selectbox') && listed(a)) {
      if (state.tool !== 'select' && state.tool !== 'selectbox') setTool('select');
      return toggleSel(a.id);
    }
    if (state.tool !== 'select') setTool('select');
    select(a.id);
    zoomToMarkup(a);
  });
  $('#markup-table thead').addEventListener('click', (e) => {
    const fb = e.target.closest('.col-filt');
    if (fb) return colMenu && colMenu.k === fb.dataset.col ? closeColFilter() : openColFilter(fb.dataset.col, fb);
    const th = e.target.closest('th[data-sort]');
    if (!th) return;
    const k = th.dataset.sort;
    state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : 1 };
    refreshList();
  });
  $('#markup-filter').addEventListener('input', refreshList);
  $('#markup-page-only').addEventListener('change', refreshList);

  function csvCell(v) {
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  /** What to export: every markup — or, while the markups list is filtered, just the ones it shows if you like.
   *  {list, all, part} in the drawing's order, or null if cancelled. */
  async function exportWhich() {
    const all = state.annots.filter(listed);
    if (!all.length) {
      toast('No markups to export');
      return null;
    }
    const shown = new Set(listRows().map((r) => r.a));
    if (shown.size === all.length) return { list: all, all, part: false };
    const why = [...Object.keys(state.colFilter).filter((k) => state.colFilter[k] && COL_FILTERS[k]).map((k) => COL_FILTERS[k].name),
      ...($('#markup-filter').value.trim() ? [`"${$('#markup-filter').value.trim()}"`] : []), ...($('#markup-page-only').checked ? ['this page only'] : [])];
    const r = await dialog({
      title: 'Export markups',
      html: `<p class="muted small">The markups list is filtered${why.length ? ` (${esc(why.join(', '))})` : ''}: it shows ${shown.size} of ${all.length}.</p>`,
      fields: [{ name: 'which', label: 'Export', type: 'select', value: 'shown', options: [{ value: 'shown', label: `Only the ${shown.size} the list shows` }, { value: 'all', label: `Every markup (${all.length})` }] }],
      ok: 'Export',
      focus: false,
    });
    if (!r) return null;
    return r.which === 'all' ? { list: all, all, part: false } : { list: all.filter((a) => shown.has(a)), all, part: true };
  }

  async function exportCSV() {
    const ex = await exportWhich();
    if (!ex || !ex.list.length) return;
    const tiers = tierList();
    const head = ['#', 'Subject', 'Label', 'Type', 'Page', 'Page Label', 'Space', ...tiers, 'Location', 'Measurement', 'Quantity', 'Unit', 'Color', 'Author', 'Date', 'Status', 'Comment', 'Photos', 'Photo Files', 'Photo Descriptions'];
    const lines = [head.join(',')];
    ex.list.forEach((a) => {
      const r = rowData(a, ex.all.indexOf(a)); // numbered as in the markups list
      lines.push([r.idx, r.subject, r.label, G.TYPE_NAMES[a.type], r.page, r.pageLabel, r.space, ...spaceColumns(r.spacePath), a.punch ? punchLoc(a) : spaceLocation(r.spacePath), r.measure, r.q ? +r.q.value.toFixed(4) : '', r.q ? r.q.unit : '',
        a.style.stroke, r.author, r.date, r.status, r.comment, r.photos || '', r.photoNames, r.photoDescs].map(csvCell).join(','));
    });
    download('﻿' + lines.join('\r\n'), `${baseName()}-markups${ex.part ? '-filtered' : ''}.csv`, 'text/csv');
  }

  /** Bluebeam-style Markups Summary as an Excel workbook: Summary, By Page and Markups sheets. */
  async function exportExcel() {
    const ex = await exportWhich();
    if (!ex || !ex.list.length) return;
    const S = PE.xlsx.ST;
    const rows = ex.list.map((a) => rowData(a, ex.all.indexOf(a))); // numbered as in the markups list
    const hasSpaces = state.annots.some((a) => a.type === 'space');
    const tiers = hasSpaces ? tierList() : [];
    const withDetails = state.annots.some((a) => holdsDetails(a) && hasDetails(detailsOf(a)));
    const withPh = state.annots.some((a) => isTracked(a) && phaseOf(markupTypeKey(a)));
    // a fixture's row (a markup made from a schedule): its schedule's headings as columns of their own
    const schedCols = [...new Set(rows.flatMap((r) => { const sr = schedRowOf(r.a); return sr ? sr.s.cols.filter((h, k) => k !== sr.s.key && String(h || '').trim()) : []; }))];
    const schedCells = (a) => { const sr = schedRowOf(a); return schedCols.map((h) => { const k = sr ? sr.s.cols.indexOf(h) : -1; return k >= 0 && k !== sr.s.key ? sr.row[k] || '' : ''; }); };
    const n4 = (v) => (v == null || !isFinite(v) ? null : Math.round(v * 10000) / 10000);

    // --- Markups (one row per markup) ---
    const mCols = [
      ['#', 5, S.int], ['Subject', 22], ...(withPh ? [['Phase', 14]] : []), ['Label', 22], ['Type', 12], ['Page', 7, S.int], ['Page Label', 12], ...tiers.map((t) => [t, 16]), ...(hasSpaces ? [['Location', 24]] : []), ['Measurement', 18],
      ['Length', 11], ['Length Unit', 8], ['Perimeter', 11], ['Area', 11], ['Area Unit', 8], ['Depth', 9], ['Volume', 11], ['Volume Unit', 9],
      ['Count', 8, S.int], ['Angle (°)', 9], ['Scale', 18], ['Color', 9], ['Author', 16], ['Date', 17, S.date], ['Status', 11], ['Comments', 40, S.wrap], ['Text', 30, S.wrap],
      ['Photos', 8, S.int], ['Photo Files', 34, S.wrap], ['Photo Descriptions', 50, S.wrap],
    ].map(([header, width, style]) => ({ header, width, style })).concat(withDetails ? DETAIL_COLS(S) : []).concat(schedCols.map((h) => ({ header: h, width: 26, style: S.wrap })));
    const mRows = rows.map((r) => {
      const a = r.a, m = r.m, raw = (m && m.raw) || {}, U = m && G.UNITS[m.unit];
      const linear = ['length', 'polylength', 'perimeter', 'diameter'].includes(a.type);
      const hasArea = ['area', 'volume', 'diameter'].includes(a.type);
      return [
        r.idx, r.subject, ...(withPh ? [isTracked(a) ? phaseOf(markupTypeKey(a)) : ''] : []), a.label || '', G.TYPE_NAMES[a.type], r.page, r.pageLabel, ...(hasSpaces ? [...spaceColumns(r.spacePath), a.punch ? punchLoc(a) : spaceLocation(r.spacePath)] : []), r.measure,
        linear ? n4(raw.length) : null, linear && U ? U.label : '',
        a.type === 'area' || a.type === 'volume' ? n4(raw.length) : null,
        hasArea ? n4(raw.area) : null, hasArea && U ? U.area : '',
        a.type === 'volume' ? n4(raw.depth) : null,
        a.type === 'volume' ? n4(raw.volume) : null, a.type === 'volume' && U ? U.vol : '',
        a.type === 'count' ? raw.count : null, a.type === 'angle' ? n4(raw.angle) : null,
        m ? scaleFor(a.page, a).name || scaleName(scaleFor(a.page, a)) : '',
        a.style.stroke || '', r.author, r.date ? new Date(r.date) : null, r.status, r.comment,
        a.type === 'text' || a.type === 'callout' || a.type === 'stamp' || a.type === 'dimension' ? a.text || '' : '',
        r.photos || null, r.photoNames, r.photoDescs,
        ...(withDetails ? detailCells(holdsDetails(a) ? detailsOf(a) : {}) : []),
        ...schedCells(a),
      ];
    });

    // --- Summary grouped by Subject + Label (like Bluebeam's Summary) ---
    const group = (keyFn) => {
      const g = new Map();
      for (const r of rows) {
        if (!r.q || r.q.kind === 'Angle') continue;
        const k = keyFn(r) + '\u0000' + r.q.kind + '\u0000' + r.q.unit;
        if (!g.has(k)) g.set(k, { r, items: 0, value: 0, pages: new Set() });
        const e = g.get(k);
        e.items++;
        e.value += r.q.value;
        e.pages.add(r.pageLabel);
      }
      return [...g.values()];
    };
    const sumGroups = group((r) => r.subject + '\u0000' + (r.a.label || '')).sort((x, y) => x.r.subject.localeCompare(y.r.subject) || (x.r.a.label || '').localeCompare(y.r.a.label || ''));
    const sCols = [['Subject', 26], ['Label', 24], ['Measure', 10], ['Items', 8, S.int], ['Quantity', 14], ['Unit', 8], ['Pages', 30]].map(([header, width, style]) => ({ header, width, style }));
    const sRows = sumGroups.map((e) => [e.r.subject, e.r.a.label || '', e.r.q.kind, e.items, n4(e.value), e.r.q.unit, [...e.pages].join(', ')]);
    const sStyles = sumGroups.map((e) => [null, null, null, null, e.r.q.kind === 'Count' ? S.int : S.num]);
    const sFooter = totals(rows).map((t) => ({
      values: ['TOTAL', '', t.kind, rows.filter((r) => r.q && r.q.kind === t.kind && r.q.unit === t.unit).length, n4(t.value), t.unit, ''],
      styles: [S.totalText, S.totalText, S.totalText, S.totalInt, t.kind === 'Count' ? S.totalInt : S.totalNum, S.totalText, S.totalText],
    }));

    // --- By page ---
    const pGroups = group((r) => String(r.page).padStart(5, '0') + '\u0000' + r.subject + '\u0000' + (r.a.label || '')).sort((x, y) => x.r.page - y.r.page || x.r.subject.localeCompare(y.r.subject));
    const pCols = [['Page', 7, S.int], ['Page Label', 14], ['Subject', 26], ['Label', 22], ['Measure', 10], ['Items', 8, S.int], ['Quantity', 14], ['Unit', 8]].map(([header, width, style]) => ({ header, width, style }));
    const pRows = pGroups.map((e) => [e.r.page, e.r.pageLabel, e.r.subject, e.r.a.label || '', e.r.q.kind, e.items, n4(e.value), e.r.q.unit]);
    const pStyles = pGroups.map((e) => [null, null, null, null, null, null, e.r.q.kind === 'Count' ? S.int : S.num]);

    const title = `${state.fileName} — Markup Summary${ex.part ? ` (${rows.length} of ${ex.all.length} markups, as filtered)` : ''} (${new Date().toLocaleDateString()})`;
    const sheets = [
      { name: 'Summary', title, columns: sCols, rows: sRows, styles: sStyles, footer: sFooter },
      { name: 'By Page', title, columns: pCols, rows: pRows, styles: pStyles },
    ];
    if (hasSpaces) {
      // quantities by space (floor › apartment › room…), like Bluebeam's summary by space
      // every markup counts here (clouds, punch items…), with its quantity when it measures something
      const xg = new Map();
      for (const r of rows) {
        const kind = r.q && r.q.kind !== 'Angle' ? r.q.kind : '';
        const k = [r.space || '', r.subject, r.a.label || '', kind, kind ? r.q.unit : ''].join('\u0000');
        if (!xg.has(k)) xg.set(k, { r, kind, items: 0, value: 0 });
        const e = xg.get(k);
        e.items++;
        if (kind) e.value += r.q.value;
      }
      const xGroups = [...xg.values()].sort((x, y) => (x.r.space || '~').localeCompare(y.r.space || '~', undefined, { numeric: true }) || x.r.subject.localeCompare(y.r.subject));
      const xCols = [...tiers.map((t) => [t, 16]), ['Subject', 24], ['Label', 20], ['Items', 8, S.int], ['Measure', 10], ['Quantity', 14], ['Unit', 8]].map(([header, width, style]) => ({ header, width, style }));
      const xRows = xGroups.map((e) => [...spaceColumns(e.r.spacePath), e.r.subject, e.r.a.label || '', e.items, e.kind, e.kind ? n4(e.value) : null, e.kind ? e.r.q.unit : '']);
      const xStyles = xGroups.map((e) => { const st = []; st[tiers.length + 4] = e.kind === 'Count' ? S.int : S.num; return st; });
      sheets.push({ name: 'By Space', title, columns: xCols, rows: xRows, styles: xStyles });
    }
    sheets.push({ name: 'Markups', columns: mCols, rows: mRows });
    const blob = PE.xlsx.workbook(sheets);
    download(blob, `${baseName().replace(/-(markup|flattened)$/i, '')}-markups${ex.part ? '-filtered' : ''}.xlsx`);
    toast('Exported Excel markup summary');
  }

  /* ---------------- tool chest (tool sets) ---------------- */
  function persistChest() {
    store.set('pe:chestSets', state.chest);
  }

  async function activatePreset(item) {
    const sl = item.sched ? leadOf(schedById(item.sched.id)) : null;
    if (sl && sl.layer === undefined) {
      const ly = await askFixtureLayer(sl, 'Use it');
      if (ly != null) {
        sl.layer = ensureLayer(ly);
        schedChanged({ keepWindow: true });
      }
    }
    state.toolStyles[item.tool] = { ...DEFAULT_STYLES[item.tool], ...clone(item.style) };
    store.set('pe:toolStyles', state.toolStyles);
    if (item.tool === 'stamp') useStamp(validStamp(item.stamp) ? item.stamp : stampForText(item.text, item.style));
    if (item.seq && seqOk(item.tool)) {
      state.seqs[item.tool] = { ...seqFor(item.tool), ...clone(item.seq) };
      saveSeqs();
    }
    setTool(item.tool);
    state.preset = item;
    highlightChest();
    if (item.sched) refreshProps(); // a fixture's tool: its row in Properties
    setHint(`${item.name} — ${toolHint(item.tool)}`);
  }

  function highlightChest() {
    $$('#chest .chest-item').forEach((b) => {
      const [si, ii] = b.dataset.key.split(':').map(Number);
      b.classList.toggle('active', !!state.preset && state.chest[si] && state.chest[si].items[ii] === state.preset);
    });
  }

  function renderChest() {
    const wrap = $('#chest');
    wrap.innerHTML = '';
    state.chest.forEach((set, si) => {
      const det = document.createElement('details');
      det.className = 'chest-set';
      det.open = set.open !== false;
      det.addEventListener('toggle', () => { set.open = det.open; persistChest(); });
      const sum = document.createElement('summary');
      sum.innerHTML = `<span class="grow">${esc(set.name)} <span class="muted small">(${set.items.length})</span></span>` +
        `<button class="mini" data-set-act="export" title="Export this tool set to share it"><i data-icon="save"></i></button>` +
        `<button class="mini" data-set-act="menu" title="Rename or delete this set"><i data-icon="more"></i></button>`;
      sum.addEventListener('click', async (e) => {
        const act = e.target.closest('[data-set-act]');
        if (!act) return;
        e.preventDefault();
        if (act.dataset.setAct === 'export') return exportToolSets([set], set.name);
        const r = await dialog({
          title: `Tool set: ${set.name}`,
          fields: [{ name: 'name', label: 'Name', value: set.name }, { name: 'del', label: 'Delete this tool set', type: 'checkbox', value: false }],
        });
        if (!r) return;
        if (r.del) {
          if (!confirm(`Delete the "${set.name}" tool set and its ${set.items.length} tools?`)) return;
          state.chest.splice(si, 1);
        } else if (r.name.trim()) set.name = r.name.trim();
        persistChest();
        renderChest();
      });
      det.append(sum);
      const list = document.createElement('div');
      list.className = 'chest-items';
      set.items.forEach((c, ii) => {
        const b = document.createElement('button');
        b.className = 'chest-item';
        b.dataset.key = `${si}:${ii}`;
        b.innerHTML = `<i data-icon="${c.tool}"></i><span class="sw" style="background:${esc(c.style.fill || c.style.stroke)}"></span><span class="grow">${esc(c.name)}${c.sched && c.label ? `<small class="ci-sub">${esc(c.label)}</small>` : ''}</span>`;
        b.title = c.sched ? `${c.name}${c.label ? ` — ${c.label}` : ''} (${set.name}): each tap marks one fixture, its row in Properties — right-click to edit or remove` : `${TOOL_LABELS[c.tool]}${c.subject ? ` · subject "${c.subject}"` : ''} — right-click to edit or remove`;
        b.addEventListener('click', () => activatePreset(c));
        b.addEventListener('contextmenu', async (e) => {
          e.preventDefault();
          const r = await dialog({
            title: 'Edit tool',
            fields: [
              { name: 'name', label: 'Name', value: c.name },
              { name: 'subject', label: 'Subject given to new markups', value: c.subject || '' },
              { name: 'label', label: 'Label given to new markups', value: c.label || '' },
              { name: 'del', label: 'Remove this tool', type: 'checkbox', value: false },
            ],
          });
          if (!r) return;
          if (r.del) set.items.splice(ii, 1);
          else Object.assign(c, { name: r.name.trim() || c.name, subject: r.subject.trim(), label: r.label.trim() });
          persistChest();
          renderChest();
        });
        list.append(b);
      });
      det.append(list);
      wrap.append(det);
    });
    PE.icons.hydrate(wrap);
    highlightChest();
  }

  async function saveToChest(fromSel) {
    const a = fromSel ? selected() : null;
    const tool = a ? a.type : state.tool;
    if (!DEFAULT_STYLES[tool] || tool === 'calibrate' || tool === 'cutout') return toast('Pick a markup tool first');
    const NEW = '__new';
    const r = await dialog({
      title: 'Save to Tool Chest',
      fields: [
        { name: 'name', label: 'Tool name', value: a ? a.label || a.subject : TOOL_LABELS[tool] },
        { name: 'subject', label: 'Subject for new markups (groups quantities in the summary)', value: a ? a.subject : (state.preset && state.preset.subject) || TOOL_LABELS[tool] },
        { name: 'label', label: 'Label (optional)', value: a ? a.label || '' : '' },
        { name: 'set', label: 'Tool set', type: 'select', value: state.chest.length ? '0' : NEW, options: [...state.chest.map((s, i) => ({ value: String(i), label: s.name })), { value: NEW, label: 'New tool set…' }] },
        { name: 'newSet', label: 'New tool set name (if creating one)', value: '' },
      ],
    });
    if (!r || !r.name.trim()) return;
    const item = { name: r.name.trim(), tool, subject: r.subject.trim(), label: r.label.trim(), style: clone(a ? a.style : state.toolStyles[tool]) };
    if (seqOk(tool) && seqFor(tool).on) item.seq = clone(seqFor(tool));
    if (tool === 'stamp') {
      item.text = a ? a.text : state.stampText;
      item.stamp = clone(a && a.stamp ? designFromPlaced(a) : currentStamp());
    }
    let set;
    if (r.set === NEW) {
      set = { name: r.newSet.trim() || 'My Tools', items: [] };
      state.chest.push(set);
    } else set = state.chest[+r.set];
    set.items.push(item);
    set.open = true;
    persistChest();
    renderChest();
    activateTab('chest');
    toast(`Saved "${item.name}" to ${set.name}`);
  }

  function exportToolSets(sets, name) {
    const data = { app: 'pdfsmith', kind: 'toolsets', version: 1, sets: sets.map((s) => ({ name: s.name, items: s.items })) };
    download(JSON.stringify(data, null, 1), `${(name || 'tool-chest').replace(/[^\w.-]+/g, '_')}-tools.json`, 'application/json');
  }

  async function importToolSets(file) {
    try {
      const o = JSON.parse(await file.text());
      const sets = Array.isArray(o.sets) ? o.sets : Array.isArray(o) ? [{ name: 'Imported', items: o }] : null;
      if (!sets) throw new Error('Not a tool set file');
      let n = 0;
      for (const s of sets) {
        const items = (s.items || []).filter((it) => it && DEFAULT_STYLES[it.tool] && it.style);
        let target = state.chest.find((x) => x.name === s.name);
        if (!target) state.chest.push((target = { name: s.name || 'Imported', items: [] }));
        for (const it of items) {
          if (target.items.some((x) => x.name === it.name && x.tool === it.tool)) continue;
          target.items.push(it);
          n++;
        }
        target.open = true;
      }
      persistChest();
      renderChest();
      activateTab('chest');
      toast(n ? `Imported ${n} tool${n === 1 ? '' : 's'}` : 'Those tools are already in your Tool Chest');
    } catch (e) {
      toast('Import failed: ' + e.message);
    }
  }

  function restoreDefaultSets() {
    let added = 0;
    for (const d of DEFAULT_SETS) {
      if (state.chest.some((s) => s.name === d.name)) continue;
      state.chest.push(clone(d));
      added++;
    }
    persistChest();
    renderChest();
    toast(added ? `Added ${added} default tool set${added > 1 ? 's' : ''}` : 'All default tool sets are already in the Tool Chest');
  }

  /* ---------------- search ---------------- */
  async function pageText(i) {
    if (!state.textCache[i]) state.textCache[i] = await state.pages[i].pdfPage.getTextContent();
    return state.textCache[i];
  }

  async function runSearch(q) {
    const out = $('#search-results');
    out.innerHTML = '';
    for (const pg of state.pages) if (pg.layers) pg.layers.search.innerHTML = '';
    q = q.trim();
    if (!q || !state.pages.length) return;
    const ql = q.toLowerCase();
    const hits = [];
    $('#search-status').textContent = 'Searching…';
    for (let i = 0; i < state.pages.length && hits.length < 500; i++) {
      const tc = await pageText(i);
      tc.items.forEach((it, k) => {
        const s = it.str || '';
        let from = 0, at;
        while ((at = s.toLowerCase().indexOf(ql, from)) !== -1 && hits.length < 500) {
          hits.push({ page: i, item: it, start: at, len: q.length });
          from = at + q.length;
        }
      });
    }
    $('#search-status').textContent = hits.length ? `${hits.length}${hits.length >= 500 ? '+' : ''} result${hits.length > 1 ? 's' : ''}` : 'No matches (scanned drawings need OCR first)';
    const byPage = {};
    for (const h of hits) {
      const rect = hitRect(h);
      (byPage[h.page] = byPage[h.page] || []).push(rect);
      const s = h.item.str;
      const div = document.createElement('div');
      div.className = 'search-hit';
      div.innerHTML = `<span class="muted small">Page ${h.page + 1}</span><br>${esc(s.slice(Math.max(0, h.start - 30), h.start))}<b>${esc(s.substr(h.start, h.len))}</b>${esc(s.slice(h.start + h.len, h.start + h.len + 30))}`;
      div.addEventListener('click', () => {
        const pg = state.pages[h.page];
        if (state.viewMode === 'single' && h.page !== state.current) goToPage(h.page, true);
        viewer.scrollTo({ left: pg.el.offsetLeft + rect.x * state.scale - viewer.clientWidth / 2, top: pg.el.offsetTop + rect.y * state.scale - viewer.clientHeight / 2, behavior: 'smooth' });
        const g = pg.layers.search;
        g.querySelectorAll('.cur').forEach((n) => n.classList.remove('cur'));
        g.insertAdjacentHTML('beforeend', `<rect class="cur" x="${rect.x - 2}" y="${rect.y - 2}" width="${rect.w + 4}" height="${rect.h + 4}" fill="none" stroke="#ff6d00" stroke-width="${2 / state.scale}"/>`);
      });
      out.append(div);
    }
    for (const [i, rects] of Object.entries(byPage)) {
      state.pages[i].layers.search.innerHTML = rects.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#ffeb3b" fill-opacity="0.45"/>`).join('');
    }
  }

  function hitRect(h) {
    const vp = state.pages[h.page].vp;
    const tx = pdfjsLib.Util.transform(vp.transform, h.item.transform);
    const fh = Math.hypot(tx[2], tx[3]) || 10;
    const s = h.item.str;
    const w = h.item.width * vp.scale;
    // apportion the item's width using proportional font metrics
    const full = G.textWidth(s, 10) || 1;
    const x0 = (G.textWidth(s.slice(0, h.start), 10) / full) * w;
    const x1 = (G.textWidth(s.slice(0, h.start + h.len), 10) / full) * w;
    return { x: tx[4] + x0, y: tx[5] - fh, w: Math.max(2, x1 - x0), h: fh * 1.2 };
  }

  $('#search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    runSearch($('#search-input').value);
  });

  /* ---------------- file actions ---------------- */
  /* ---------------- files: open, save in place, save as, recent, share ---------------- */
  const canPick = 'showOpenFilePicker' in window;
  const PDF_TYPES = [{ description: 'PDF document', accept: { 'application/pdf': ['.pdf'] } }];

  /* ---------------- recent projects (stored on this device — works on iPad too) ---------------- */
  const MAX_PROJECTS = 15;
  const MAX_PROJECT_BYTES = 400 * 1024 * 1024;
  const projectsDB = {
    db: null,
    async open() {
      if (this.db) return this.db;
      if (!('indexedDB' in window)) return null;
      if (this.opening) return this.opening; // one connection, however many parts of the app ask at once
      this.opening = this.connect().then((db) => {
        this.db = db;
        this.opening = null;
        return db;
      });
      return this.opening;
    },
    connect() {
      return new Promise((res, rej) => {
        const r = indexedDB.open('ish-pdf-markup', 5);
        r.onupgradeneeded = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' }); // each drawing's work
        };
        r.onsuccess = () => {
          const db = r.result;
          // a newer PDFSmith in another tab needs to upgrade the database: let it
          db.onversionchange = () => {
            db.close();
            if (this.db === db) this.db = null;
          };
          res(db);
        };
        r.onerror = () => rej(r.error);
      }).catch(() => null);
    },
    async run(stores, mode, fn) {
      const db = await this.open();
      if (!db) return null;
      return new Promise((res) => {
        try {
          const t = db.transaction(stores, mode);
          const out = fn(t);
          t.oncomplete = () => res(out && typeof out === 'object' && 'result' in out ? out.result : true);
          t.onerror = t.onabort = () => res(null);
        } catch (e) {
          res(null); // e.g. storage full, or a file handle this browser can't store
        }
      });
    },
    async list() {
      return ((await this.run(['projects'], 'readonly', (t) => t.objectStore('projects').getAll())) || []).sort((x, y) => y.opened - x.opened);
    },
    get(id) {
      return this.run(['projects'], 'readonly', (t) => t.objectStore('projects').get(id));
    },
    async file(id) {
      const r = await this.run(['files'], 'readonly', (t) => t.objectStore('files').get(id));
      return (r && r.blob) || null;
    },
    put(meta, blob) {
      return this.run(['projects', 'files'], 'readwrite', (t) => {
        t.objectStore('projects').put(meta);
        if (blob) t.objectStore('files').put({ id: meta.id, blob });
      });
    },
    async patch(id, fields) {
      const m = id && (await this.get(id));
      if (!m) return null;
      Object.assign(m, fields);
      let ok = await this.run(['projects'], 'readwrite', (t) => t.objectStore('projects').put(m));
      if (!ok && m.handle) {
        m.handle = null;
        ok = await this.run(['projects'], 'readwrite', (t) => t.objectStore('projects').put(m));
      }
      return ok;
    },
    remove(id) {
      return this.run(['projects', 'files'], 'readwrite', (t) => {
        t.objectStore('projects').delete(id);
        t.objectStore('files').delete(id);
      });
    },
  };

  /* ---------------- photos & attached files ----------------
   * Photos taken here are kept on this device (IndexedDB) and saved inside the PDF.
   * Files found inside the open PDF are only kept in memory: the PDF has them. */
  const PHOTO_MAX = 2560, THUMB_MAX = 240;
  const mediaStore = {
    mem: new Map(), // id -> {blob, name, type, size, w, h, thumb, added, local, url, thumbUrl}
    pending: new Map(),
    missing: new Set(),
    rec(id) {
      return (id && this.mem.get(id)) || null;
    },
    /** A file that came out of the open PDF. */
    adopt(id, f) {
      if (this.mem.has(id) || !f || !f.bytes) return;
      const type = f.type || guessMime(f.name);
      this.mem.set(id, { blob: new Blob([f.bytes], { type }), name: f.name || 'Attachment', type, size: f.bytes.length });
      this.missing.delete(id);
    },
    put(rec) {
      rec.local = true;
      this.mem.set(rec.id, rec);
      this.missing.delete(rec.id);
      const { url, thumbUrl, u8, ...data } = rec;
      return projectsDB.run(['media'], 'readwrite', (t) => t.objectStore('media').put({ ...data, t: Date.now() }));
    },
    load(id) {
      if (!id) return Promise.resolve(null);
      if (this.mem.has(id)) return Promise.resolve(this.mem.get(id));
      if (!this.pending.has(id)) {
        const p = projectsDB.run(['media'], 'readonly', (t) => t.objectStore('media').get(id)).then((r) => {
          this.pending.delete(id);
          if (this.mem.has(id)) return this.mem.get(id);
          if (r && r.blob) {
            this.mem.set(id, r);
            return r;
          }
          this.missing.add(id);
          return null;
        });
        this.pending.set(id, p);
      }
      return this.pending.get(id);
    },
    url(id) {
      const r = this.rec(id);
      if (!r) return null;
      if (!r.url) r.url = URL.createObjectURL(r.blob);
      return r.url;
    },
    async thumbUrl(id) {
      const r = await this.load(id);
      if (!r || !/^image\/(jpeg|png|gif|webp|bmp)/.test(r.type || '')) return null;
      if (!r.thumb) {
        try {
          r.thumb = (await toJpeg(await decodeImage(r.blob), THUMB_MAX, 0.8)).blob;
        } catch (e) {
          return null;
        }
        if (r.local) this.put(r); // keep the small version for next time
      }
      if (!r.thumbUrl) r.thumbUrl = URL.createObjectURL(r.thumb);
      return r.thumbUrl;
    },
    async bytes(id) {
      const r = await this.load(id);
      if (!r) return null;
      if (!r.u8) r.u8 = new Uint8Array(await r.blob.arrayBuffer()); // kept: the iPad save is rebuilt after every change
      return { bytes: r.u8, name: r.name, type: r.type };
    },
    /** Forget files of the previously open PDF. */
    dropImported() {
      for (const [id, r] of this.mem) {
        if (r.local) continue;
        if (r.url) URL.revokeObjectURL(r.url);
        if (r.thumbUrl) URL.revokeObjectURL(r.thumbUrl);
        this.mem.delete(id);
      }
      this.missing.clear();
    },
  };

  function decodeImage(blob) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        res(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        rej(new Error('This picture format is not supported'));
      };
      img.src = url;
    });
  }
  /** Re-encode as JPEG, at most maxSide pixels (keeps PDFs small; turns the photo upright). */
  function toJpeg(img, maxSide, quality) {
    const k = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    return new Promise((res, rej) => c.toBlob((b) => (b ? res({ blob: b, w, h }) : rej(new Error('Could not read the photo'))), 'image/jpeg', quality));
  }
  function photoName(file) {
    const n = String((file && file.name) || '');
    if (n && !/^(image|photo)[\s_-]*\d*\.(jpe?g|png|heic|heif)$/i.test(n)) return n.replace(/\.[^.]*$/, '') + '.jpg';
    const d = new Date(file && file.lastModified ? file.lastModified : Date.now());
    const z = (v) => String(v).padStart(2, '0');
    return `Photo ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}.jpg`;
  }
  async function photoFromFile(file) {
    const img = await decodeImage(file);
    const full = await toJpeg(img, PHOTO_MAX, 0.85);
    const thumb = (await toJpeg(img, THUMB_MAX, 0.8)).blob;
    const rec = { id: 'p' + uid(), blob: full.blob, thumb, name: photoName(file), type: 'image/jpeg', w: full.w, h: full.h, size: full.blob.size, added: new Date().toISOString() };
    await mediaStore.put(rec);
    return rec;
  }
  async function fileFromFile(file) {
    const type = file.type || guessMime(file.name);
    const rec = { id: 'a' + uid(), blob: new Blob([await file.arrayBuffer()], { type }), name: file.name || 'Attachment', type, size: file.size, added: new Date().toISOString() };
    await mediaStore.put(rec);
    return rec;
  }
  function fmtSize(n) {
    if (!(n >= 0)) return '';
    return n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;
  }

  /** Remove stored photos that no markup on this device uses any more (after a few days). */
  async function cleanMedia() {
    const keys = await projectsDB.run(['media'], 'readonly', (t) => t.objectStore('media').getAllKeys());
    if (!keys || !keys.length) return;
    const used = new Set();
    const note = (o) => {
      if (!o) return;
      for (const a of o.annots || []) {
        if (a.media) used.add(a.media);
        if (a.mediaOrig) used.add(a.mediaOrig);
        for (const ph of a.photos || []) {
          used.add(ph.id);
          if (ph.orig) used.add(ph.orig);
        }
      }
      for (const f of (o.docFiles && o.docFiles.added) || []) used.add(f.media);
    };
    const docs = await docStore.all();
    if (!docs) return; // not sure what's kept: nothing goes
    docs.forEach(note);
    note({ annots: state.annots, docFiles: { added: state.docFilesAdded } });
    for (const u of [...state.undo, ...state.redo]) {
      try { note(JSON.parse(typeof u === 'string' ? u : u.snap)); } catch (e) { /* ignore */ }
    }
    const stale = keys.filter((k) => !used.has(k));
    if (!stale.length) return;
    const before = Date.now() - 3 * 86400000;
    await projectsDB.run(['media'], 'readwrite', (t) => {
      const os = t.objectStore('media');
      for (const k of stale) {
        const r = os.get(k);
        r.onsuccess = () => {
          if (r.result && (r.result.t || 0) < before) os.delete(k);
        };
      }
    });
  }

  /* ---------------- saves waiting for a connection (outbox) ---------------- */
  const outbox = {
    async list() {
      return ((await projectsDB.run(['outbox'], 'readonly', (t) => t.objectStore('outbox').getAll())) || []).sort((a, b) => a.queuedAt - b.queuedAt);
    },
    put(entry) {
      return projectsDB.run(['outbox'], 'readwrite', (t) => t.objectStore('outbox').put(entry));
    },
    remove(id) {
      return projectsDB.run(['outbox'], 'readwrite', (t) => t.objectStore('outbox').delete(id));
    },
  };
  const outboxFiles = new Map(); // id -> File, ready so a tap can hand it to the iPad Save sheet at once
  let outboxCount = 0, outboxSnoozed = false, flushing = false;
  const outboxId = (kind, cloud) => (kind === 'cloud' ? `cloud:${cloud.driveId}:${cloud.id}` : `files:${state.projectId || state.docKey}`);

  /** Keep a finished save on this device until there's a connection. */
  async function queueSave(kind, out) {
    const cloud = kind === 'cloud' ? state.cloud : null;
    const entry = {
      id: outboxId(kind, cloud), kind, name: cloud ? cloud.name : state.fileName, ref: cloud,
      projectId: state.projectId || null, queuedAt: Date.now(), blob: new Blob([out], { type: 'application/pdf' }),
    };
    if (!(await outbox.put(entry))) {
      toast("Couldn't keep this save on the device (storage is full). Your markups are still kept in PDFSmith.", 8000);
      return false;
    }
    state.dirty = false;
    updateTitle();
    await refreshOutboxUI();
    renderProjects();
    toast(cloud
      ? `No connection — ${entry.name} is saved on this device. It goes to ${cloud.where} only when you tap Upload now, once you're back online.`
      : `No connection — ${entry.name} is saved on this device. When you're back on Wi-Fi, PDFSmith will ask you to finish saving it.`, 8000);
    return true;
  }

  async function refreshOutboxUI() {
    const items = await outbox.list();
    outboxCount = items.length;
    outboxFiles.clear();
    for (const it of items) outboxFiles.set(it.id, new File([it.blob], it.name, { type: 'application/pdf' }));
    const pill = $('#st-outbox');
    pill.hidden = !items.length;
    pill.textContent = items.length === 1 ? '⏳ 1 save waiting' : `⏳ ${items.length} saves waiting`;
    pill.title = navigator.onLine ? 'Saved on this device, waiting for you to upload — tap for details' : 'Saved on this device — upload when you are back online (tap for details)';
    const files = items.filter((i) => i.kind === 'files'), clouds = items.filter((i) => i.kind === 'cloud');
    const bar = $('#outbox-bar'), go = $('#outbox-go');
    if (navigator.onLine && clouds.length && !outboxSnoozed) {
      // the shared drive: only when you say — never by itself
      $('#outbox-msg').textContent = `${clouds[0].name}${clouds.length > 1 ? ` (and ${clouds.length - 1} more)` : ''} saved on this device, waiting for ${clouds[0].ref.where} — it uploads only when you tap Upload now.`;
      go.textContent = 'Upload now';
      delete go.dataset.outboxShare;
      go.dataset.outboxUpload = '1';
      go.hidden = false;
      $('#outbox-signin').hidden = true;
      bar.hidden = false;
    } else if (navigator.onLine && files.length && !outboxSnoozed && canShareFiles()) {
      $('#outbox-msg').textContent = `You're back online — finish saving ${files[0].name}${files.length > 1 ? ` (and ${files.length - 1} more)` : ''} to OneDrive.`;
      go.textContent = 'Save to Files';
      delete go.dataset.outboxUpload;
      go.dataset.outboxShare = files[0].id;
      go.hidden = false;
      $('#outbox-signin').hidden = true;
      bar.hidden = false;
    } else if (!bar.dataset.signin) bar.hidden = true;
    return items;
  }

  function canShareFiles() {
    try {
      return !!(navigator.canShare && navigator.canShare({ files: [new File(['%PDF'], 'x.pdf', { type: 'application/pdf' })] }));
    } catch (e) {
      return false;
    }
  }

  function updateNetUI() {
    $('#st-net').hidden = navigator.onLine;
  }

  /** Upload the saves waiting for OneDrive / SharePoint — when you tap Upload now (never by itself). */
  async function flushOutbox() {
    if (flushing || !navigator.onLine) return;
    flushing = true;
    try {
      const items = await outbox.list();
      for (const it of items) {
        if (it.kind !== 'cloud') continue;
        const bytes = new Uint8Array(await it.blob.arrayBuffer());
        try {
          const r = await PE.cloud.upload(it.ref, bytes, { expectCTag: it.ref.cTag, silent: true });
          await uploadedFromOutbox(it, { ...it.ref, cTag: r.cTag || it.ref.cTag, eTag: r.eTag || it.ref.eTag });
          toast(`Back online — ${it.name} uploaded to ${it.ref.where}`, 6000);
        } catch (e) {
          if (e.code === 'offline') break;
          if (e.code === 'conflict') {
            if (document.visibilityState === 'visible') await outboxConflict(it, bytes, e);
            continue;
          }
          if (e.code === 'needs-signin' || e.code === 'signing-in') {
            const bar = $('#outbox-bar');
            bar.dataset.signin = '1';
            $('#outbox-msg').textContent = `Sign in to Microsoft to finish uploading ${it.name}.`;
            $('#outbox-go').hidden = true;
            $('#outbox-signin').hidden = false;
            bar.hidden = false;
            break;
          }
          console.warn('Upload from the outbox failed; will retry', e);
        }
      }
    } finally {
      flushing = false;
      await refreshOutboxUI();
      renderProjects();
    }
  }

  async function uploadedFromOutbox(it, ref) {
    await outbox.remove(it.id);
    if (it.projectId) await projectsDB.patch(it.projectId, { cloud: ref, unsynced: false });
    if (state.cloud && state.cloud.driveId === ref.driveId && state.cloud.id === it.ref.id) {
      state.cloud = ref;
      updateTitle();
    }
  }

  async function outboxConflict(it, bytes, e) {
    const when = e.when ? new Date(e.when).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    const r = await dialog({
      title: `${it.name} changed in ${it.ref.where} while you were offline`,
      html: `<p>Someone${e.by ? ` (<b>${esc(e.by)}</b>)` : ''} saved this file${when ? ` on ${esc(when)}` : ''} after you opened it. Your version is still waiting on this device.</p>` +
        `<p class="muted small">${esc(it.ref.where)} keeps earlier versions in Version history either way.</p>`,
      fields: [{ name: 'how', label: 'What should PDFSmith do?', type: 'select', value: 'copy', options: [{ value: 'copy', label: 'Upload my version as a copy next to it' }, { value: 'overwrite', label: 'Overwrite it with my version' }] }],
      ok: 'Upload',
    });
    if (!r) return; // stays in the outbox
    try {
      if (r.how === 'overwrite') {
        const up = await PE.cloud.upload(it.ref, bytes, { silent: true });
        await uploadedFromOutbox(it, { ...it.ref, cTag: up.cTag || it.ref.cTag, eTag: up.eTag || it.ref.eTag });
      } else {
        const copy = await PE.cloud.uploadCopy(it.ref, it.name.replace(/\.pdf$/i, '') + '-markup.pdf', bytes, true);
        await outbox.remove(it.id);
        if (it.projectId) await projectsDB.patch(it.projectId, { cloud: copy, name: copy.name, unsynced: false });
        if (state.cloud && state.cloud.id === it.ref.id) {
          state.cloud = copy;
          state.fileName = copy.name;
          updateTitle();
        }
      }
      toast(`Uploaded ${it.name}`, 5000);
    } catch (err) {
      if (err.code !== 'offline') toast(`Couldn't upload ${it.name}: ${err.message} — it stays saved on this device`, 7000);
    }
  }

  /** Tap on "Save to Files" for a waiting save: hand it to the iPad Save sheet right away. */
  function shareOutboxItem(id) {
    const file = outboxFiles.get(id);
    if (!file) return;
    if (!navigator.onLine) return toast("You're still offline — try again once you're connected");
    navigator.share({ files: [file] }).then(
      async () => {
        await outbox.remove(id);
        await refreshOutboxUI();
        renderProjects();
        const current = id === `files:${state.projectId || state.docKey}`;
        afterIOSSave(file.name, current);
      },
      (e) => {
        if (!(e && e.name === 'AbortError')) toast("Couldn't open Save to Files: " + (e.message || e), 6000);
      },
    );
  }

  async function showOutbox() {
    const items = await refreshOutboxUI();
    if (!items.length) return toast('Nothing is waiting — everything has been saved');
    const when = (t) => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    await dialog({
      title: 'Saves waiting for a connection',
      html: `<p class="muted small">${navigator.onLine ? 'You are online.' : 'You are offline.'} These are kept safely on this device until they're finished.</p>` +
        items.map((it) => `<div class="outbox-row"><div><b>${esc(it.name)}</b><br><span class="muted small">${it.kind === 'cloud' ? `Waiting for ${esc(it.ref.where)} — uploads when you tap Upload now` : 'Finish with Save to Files'} · saved ${esc(when(it.queuedAt))}</span></div>` +
          `<div class="row gap">${it.kind === 'cloud' ? '<button type="button" class="btn small" data-outbox-upload="1">Upload now</button>' : `<button type="button" class="btn small primary" data-outbox-share="${esc(it.id)}">Save to Files</button>`}` +
          `<button type="button" class="btn small danger" data-outbox-discard="${esc(it.id)}">Discard</button></div></div>`).join(''),
      ok: 'Close',
      cancel: false,
    });
  }

  /** Keep the open PDF in Recent projects (the bytes whose fingerprint is state.docKey). */
  async function rememberProject(bytes, handle) {
    if (!state.doc || !bytes || state.fileName === 'Sample-A-101.pdf') return;
    const id = state.docKey;
    const old = await projectsDB.list();
    const prev = old.find((p) => p.id === id);
    const meta = {
      id, name: state.fileName, size: bytes.length, pages: state.pages.length, markups: nMarkups(),
      opened: Date.now(), thumb: (prev && prev.thumb) || null, handle: handle || null, cloud: state.cloud || null,
    };
    const blob = new Blob([bytes], { type: 'application/pdf' });
    let ok = await projectsDB.put(meta, blob);
    if (!ok && meta.handle) {
      meta.handle = null;
      ok = await projectsDB.put(meta, blob);
    }
    if (!ok) {
      // storage full: make room by dropping the oldest projects, then try once more
      for (const p of old.filter((p) => p.id !== id).slice(-3)) await projectsDB.remove(p.id);
      ok = await projectsDB.put(meta, blob);
    }
    if (!ok) {
      state.projectId = null;
      return toast("This PDF is too large to keep in Recent projects on this device");
    }
    state.projectId = id;
    // one entry per file name (an older copy of the same file is replaced)
    for (const p of old) if (p.id !== id && p.name === meta.name) await projectsDB.remove(p.id);
    await pruneProjects();
    if (!meta.thumb) makeProjectThumb(id);
    if (navigator.storage && navigator.storage.persist && !rememberProject.asked) {
      rememberProject.asked = true;
      navigator.storage.persist().catch(() => {});
    }
    renderProjects();
  }

  async function pruneProjects() {
    let total = 0;
    const list = await projectsDB.list();
    for (let k = 0; k < list.length; k++) {
      total += list[k].size || 0;
      if (k > 0 && (k >= MAX_PROJECTS || total > MAX_PROJECT_BYTES)) await projectsDB.remove(list[k].id);
    }
  }

  async function makeProjectThumb(id) {
    try {
      const pg = state.pages[0];
      const vp = pg.pdfPage.getViewport({ scale: 260 / pg.vp.width });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width);
      c.height = Math.round(vp.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      await pg.pdfPage.render(renderParams(ctx, vp)).promise;
      await projectsDB.patch(id, { thumb: c.toDataURL('image/jpeg', 0.72) });
      renderProjects();
    } catch (e) { /* thumbnail is optional */ }
  }

  function fmtWhen(t) {
    const d = new Date(t), now = new Date();
    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return `Today, ${time}`;
    if (d.toDateString() === new Date(now - 86400000).toDateString()) return `Yesterday, ${time}`;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }

  async function renderProjects() {
    const items = await projectsDB.list();
    const waiting = new Set((await outbox.list()).map((o) => o.projectId));
    renderProjects.items = items;
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    $('#recent-list').innerHTML = items.length
      ? items.map((p) => `<div class="proj-card${state.doc && p.id === state.projectId ? ' current' : ''}">` +
          `<button class="proj-open" data-proj-open="${esc(p.id)}" title="Open ${esc(p.name)}">` +
          `<div class="proj-thumb">${p.thumb ? `<img src="${p.thumb}" alt="" />` : '<i data-icon="file"></i>'}</div>` +
          `<div class="proj-name">${p.cloud ? `<span class="cloud-tag">${esc(p.cloud.where || 'OneDrive')}</span>` : ''}${esc(p.name)}</div>` +
          (waiting.has(p.id) ? '<div class="proj-wait">⏳ Save waiting for a connection</div>' : '') +
          `<div class="proj-meta">${plural(p.pages || 0, 'page')} · ${plural(p.markups || 0, 'markup')}</div>` +
          `<div class="proj-date">${esc(fmtWhen(p.opened))}</div></button>` +
          `<button class="proj-remove" data-proj-remove="${esc(p.id)}" title="Remove from recent projects" aria-label="Remove ${esc(p.name)}">×</button></div>`).join('')
      : '<p class="muted small start-empty">No recent projects yet. PDFs you open will appear here, ready to pick up where you left off.</p>';
    const total = items.reduce((n, p) => n + (p.size || 0), 0);
    const size = total < 1048576 ? `${Math.max(1, Math.round(total / 1024))} KB` : `${(total / 1048576).toFixed(total > 10485760 ? 0 : 1)} MB`;
    $('#recent-usage').textContent = items.length ? `${items.length} on this device · ${size}` : '';
    $('#menu-recent').innerHTML = items.length
      ? '<div class="menu-label">Recent projects</div>' + items.slice(0, 8).map((p) => `<button data-proj-open="${esc(p.id)}">${esc(p.name)}</button>`).join('') + '<button data-action="home">All projects…</button><hr />'
      : '';
    PE.icons.hydrate($('#recent-list'));
  }

  async function openProject(id) {
    if (state.doc && state.projectId === id) return showStart(false);
    const meta = await projectsDB.get(id);
    if (!meta) return renderProjects();
    if (state.doc && state.dirty && state.annots.length && !confirm(`You have unsaved changes in ${state.fileName}. Open ${meta.name} anyway?\n\n(Your markups stay in this browser and come back when you reopen it.)`)) return;
    let bytes = null;
    meta.handle = deskHandle(meta.handle);
    const blob = await projectsDB.file(id);
    if (blob) bytes = new Uint8Array(await blob.arrayBuffer());
    if (!bytes && meta.handle) {
      try {
        if ((await meta.handle.queryPermission({ mode: 'read' })) !== 'granted') await meta.handle.requestPermission({ mode: 'read' });
        bytes = new Uint8Array(await (await meta.handle.getFile()).arrayBuffer());
      } catch (e) { /* moved or deleted */ }
    }
    if (!bytes) {
      toast(`${meta.name} is no longer stored on this device — open it again from Files`);
      await projectsDB.remove(id);
      return renderProjects();
    }
    state.zoomMode = 'fit-width';
    const ok = await openBytes(bytes, meta.name);
    if (!ok) return;
    state.fileHandle = meta.handle || null;
    state.savedInPlace = false;
    state.projectId = state.docKey;
    state.cloud = meta.cloud || null;
    await projectsDB.patch(state.projectId, { opened: Date.now(), pages: state.pages.length, markups: nMarkups() });
    updateTitle();
    renderProjects();
    if (state.cloud) checkCloudNewer(meta);
  }

  async function removeProject(id) {
    const meta = await projectsDB.get(id);
    if (!meta || !confirm(`Remove "${meta.name}" from Recent projects on this device?\n\nThe file itself (and any saved copies) are not affected.`)) return;
    await projectsDB.remove(id);
    if (state.projectId === id) state.projectId = null;
    renderProjects();
  }

  /** The start screen with recent projects; over the drawing when one is open. */
  function showStart(show) {
    if (show) renderProjects();
    $('#drop-hint').hidden = !show && !!state.doc;
    $('#drop-hint').classList.toggle('over-doc', !!state.doc);
    $('#start-back').hidden = !state.doc;
    if (state.doc) $('#start-back-name').textContent = state.fileName;
  }

  function updateTitle() {
    const name = state.fileName || 'No document';
    document.title = state.doc ? `${state.dirty ? '● ' : ''}${name} — PDFSmith` : 'PDFSmith';
    const st = $('#st-file');
    st.textContent = state.doc ? name : 'No document';
    st.classList.toggle('unsaved', !!(state.doc && state.dirty));
    st.title = state.doc ? (state.dirty ? 'Changes kept on this device — not saved into the file yet (Save when you choose: Ctrl+S)' : state.cloud ? `Saved in ${state.cloud.where}` : state.fileHandle ? 'Saved' : '') : '';
    st.classList.toggle('cloud', !!(state.doc && state.cloud));
    st.dataset.where = state.cloud ? state.cloud.where : '';
  }

  async function openFile(file, handle) {
    if (!file) return;
    if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) {
      toast('Please choose a PDF file');
      return;
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    if (state.doc && state.dirty && state.annots.length && !confirm(`You have unsaved changes in ${state.fileName}. Open another file anyway?\n\n(Your markups stay in this browser and come back when you reopen it.)`)) return;
    state.zoomMode = 'fit-width';
    const ok = await openBytes(buf, file.name);
    if (ok) {
      state.fileHandle = handle || null;
      state.savedInPlace = false;
      rememberProject(buf, handle);
      updateTitle();
    }
  }

  /* ---------------- the Windows app (desktop/): Windows' own Open and Save dialogs, PDFs by their path ---------------- */
  const desk = window.PDFSmithDesktop || null;
  /** A PDF on this computer, opened or saved in the Windows app: used like the browser's file handle (Save writes it in
   *  place). Kept with the recent files as { kind, name, deskPath } and made a handle again when one is reopened. */
  class DeskHandle {
    constructor(p, name) {
      this.kind = 'file';
      this.name = name || String(p).split(/[\\/]/).pop();
      this.deskPath = p;
    }
    async queryPermission() { return 'granted'; }
    async requestPermission() { return 'granted'; }
    async getFile() { return new File([await desk.readFile(this.deskPath)], this.name, { type: 'application/pdf' }); }
    async createWritable() {
      const parts = [], p = this.deskPath;
      return {
        write: async (b) => parts.push(b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : new Uint8Array(b)),
        close: async () => {
          const all = new Uint8Array(parts.reduce((t, x) => t + x.length, 0));
          let o = 0;
          for (const x of parts) {
            all.set(x, o);
            o += x.length;
          }
          await desk.writeFile(p, all);
        },
      };
    }
  }
  const deskHandle = (h) => (desk && h && h.deskPath && !(h instanceof DeskHandle) ? new DeskHandle(h.deskPath, h.name) : h);

  async function pickAndOpen() {
    if (desk) {
      const f = await desk.openDialog();
      if (f) await openFile(new File([f.bytes], f.name, { type: 'application/pdf' }), new DeskHandle(f.path, f.name));
      return;
    }
    if (!canPick) return $('#file-input').click();
    try {
      const [h] = await window.showOpenFilePicker({ types: PDF_TYPES, multiple: false, id: 'ish-pdf' });
      await openFile(await h.getFile(), h);
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      console.warn(e);
      $('#file-input').click(); // picker blocked (e.g. embedded page): fall back to the classic dialog
    }
  }

  /** The photos and files the PDF needs (bytes), read from this device. */
  /** The photos and files of these markups (and these other media ids), ready to write into a PDF;
   *  .missing counts the ones that couldn't be found on this device. */
  async function mediaFor(list, keep, extra) {
    const ids = new Set(extra || []);
    for (const a of list) {
      const untouched = keep && a.origin && keep.has(a.origin.ref); // an original attachment keeps its own file
      if ((a.type === 'image' || a.type === 'attachment') && a.media && !untouched) ids.add(a.media);
      for (const ph of a.photos || []) ids.add(ph.id);
    }
    const out = new Map();
    for (const id of ids) {
      const b = await mediaStore.bytes(id);
      if (b) out.set(id, b);
    }
    out.missing = ids.size - out.size;
    return out;
  }
  function mediaForSave(keep) {
    return mediaFor(state.annots, keep, (state.docFilesAdded || []).map((f) => f.media));
  }
  function docFilesForSave(media) {
    return {
      add: (state.docFilesAdded || []).map((f) => {
        const b = media.get(f.media);
        return b && { bytes: b.bytes, name: f.name, type: f.type || b.type, date: f.added, desc: f.desc || '' };
      }).filter(Boolean),
      remove: state.docFilesRemoved || [],
      edits: state.docFilesEdits || {},
    };
  }
  /** Everything annotate() needs to write the markups, photos and attachments. */
  async function saveOpts() {
    const pre = preserveOpts();
    const media = await mediaForSave(pre.keep);
    const spaces = state.annots.filter((a) => a.type === 'space' && a.space);
    const spacesJson = spaces.length || state.spaceTiers ? JSON.stringify({
      v: 1, tiers: spaceTiers(), locFrom: locFrom(),
      spaces: spaces.map((a) => ({ id: a.id, page: a.page, points: a.points, name: a.space.name, tier: a.space.tier, fin: a.space.fin || undefined, style: a.style, author: a.author, created: a.created })),
    }) : null;
    const punchWhere = (a) => ({ loc: punchLoc(a), above: aboveText(spacePath(a)) });
    const phases = normPhases(state.phases);
    const itemsJson = Object.keys(state.itemTypes || {}).length || phases ? JSON.stringify({ v: 1, types: state.itemTypes || {}, ...(phases ? { phases } : {}) }) : null;
    // page labels and bookmarks: only when changed here (otherwise the file's own stay untouched)
    const pageLabels = state.labelsEdited ? state.pageLabels || null : undefined;
    const bookmarks = state.bookmarksEdited ? state.bookmarks || [] : undefined;
    const sheetIndexJson = state.sheetIndex ? JSON.stringify({ v: 1, last: state.sheetIndex, runs: state.sheetRuns || [] }) : undefined;
    // the schedules (none: taken out of the file, should it have had some)
    const schedulesJson = state.schedules && state.schedules.length ? JSON.stringify({ v: 1, when: state.schedulesWhen || new Date().toISOString(), list: state.schedules }) : null;
    return { ...pre, sheetIndexJson, schedulesJson, media, docFiles: docFilesForSave(media), report: {}, layers: layersForSave(), spacesJson, spaceOf, punchWhere, detailsLineOf: markupDetailsLine, itemsJson, pageLabels, bookmarks, scaleViewports: viewportsForSave(), labelOf: pageLabel };
  }
  /** The layers for the file: names (renamed from what), shown or hidden, and the ones deleted here. */
  function layersForSave() {
    return { list: state.layers.map((l) => ({ name: l.name, visible: l.visible !== false, was: l.was || null })), dropped: state.layersDropped || [] };
  }
  /** Each page's viewports in PDF space (and the page scales), for the file's /VP. */
  function viewportsForSave() {
    const pages = {}, pageScales = {};
    state.pages.forEach((pg, i) => {
      if (scaleSet(i)) pageScales[i] = pageScale(i);
      const list = viewportsOn(i).map((v) => {
        const r = G.rectFrom(v.points[0], v.points[1]);
        const a = pg.vp.convertToPdfPoint(r.x, r.y), b = pg.vp.convertToPdfPoint(r.x + r.w, r.y + r.h);
        return { bbox: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], name: v.vp.name || 'Viewport', scale: v.vp.scale };
      });
      if (list.length) pages[i] = list;
    });
    return { pages, pageScales };
  }
  function noteMissing(report) {
    const n = (report && report.missing && report.missing.length) || 0;
    state.saveNote = n ? ` — ${n} photo${n > 1 ? 's' : ''} or file${n > 1 ? 's' : ''} weren't found on this device and were left out` : '';
  }

  async function buildPdf(flat) {
    while (docBusy) await new Promise((r) => setTimeout(r, 50)); // a flatten (or its undo) is still changing the file
    if (!state.doc) {
      toast('Open a PDF first');
      return null;
    }
    if (state.draft) await finishDraft();
    toast('Saving…', 10000);
    try {
      const vps = state.pages.map((p) => p.vp);
      const o = await saveOpts();
      if (flat) return await PE.pdfio.flatten(state.bytes, state.annots.filter((a) => !(a.layer && layerHidden(a.layer))), vps, scaleFor, { media: o.media, docFiles: o.docFiles, pageLabels: o.pageLabels, bookmarks: o.bookmarks, layers: o.layers, labelOf: pageLabel });
      const out = await PE.pdfio.annotate(state.bytes, state.annots, vps, scaleFor, o);
      noteMissing(o.report);
      return out;
    } catch (e) {
      console.error(e);
      toast('Save failed: ' + (e.message || e), 6000);
      return null;
    }
  }

  function suggestedName(flat) {
    return `${baseName().replace(/-(markup|flattened)$/i, '')}${state.annots.length ? (flat ? '-flattened' : '-markup') : ''}.pdf`;
  }

  function markSaved(name) {
    state.dirty = false;
    updateTitle();
    toast(`Saved ${name}${state.saveNote || ''}`, state.saveNote ? 7000 : 2600);
    state.saveNote = '';
  }

  /** Ctrl+S: write back to the file that was opened (like Bluebeam); otherwise Save As. */
  // iPad/iPhone: Safari can't write into a file, but iOS's own "Save to Files" can replace it
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  /* ---------------- iPad: a text box with the cursor, but no on-screen keyboard ----------------
   * Tapped with Apple Pencil, iPad offers to write in the box (Scribble) and shows a small bar instead of the keyboard;
   * with a keyboard case, a Bluetooth keyboard or a Mac nearby (Universal Control) it keeps the keyboard hidden.
   * Then a ⌨ Keyboard button asks for it again — as the writing pad's Keyboard key does. */
  const kbdChip = document.createElement('button');
  kbdChip.type = 'button';
  kbdChip.className = 'kbd-chip';
  kbdChip.hidden = true;
  kbdChip.title = 'Bring up the on-screen keyboard';
  kbdChip.innerHTML = '<i data-icon="keyboard"></i> Keyboard';
  document.body.append(kbdChip);
  const touchUI = isIOS || navigator.maxTouchPoints > 1;
  let typedOnKeyboard = false; // keys from a keyboard with no on-screen one up: there's a keyboard to type on
  const textBox = (el) => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|number|email|tel|url|password)$/.test(el.type || 'text'))) &&
    !el.readOnly && !el.disabled && el.getAttribute('inputmode') !== 'none';
  const keyboardUp = () => {
    const vv = window.visualViewport;
    return !!vv && innerHeight - vv.height > 120;
  };
  let kbdT = 0;
  function checkKeyboard() {
    clearTimeout(kbdT);
    kbdT = setTimeout(() => {
      const el = document.activeElement;
      const show = touchUI && !typedOnKeyboard && textBox(el) && !keyboardUp();
      // in a dialog, on top with it (a dialog is above everything else on the page)
      const host = (show && el.closest('dialog[open]')) || document.body;
      if (kbdChip.parentNode !== host) host.append(kbdChip);
      kbdChip.hidden = !show;
    }, 700);
  }
  document.addEventListener('focusin', checkKeyboard);
  document.addEventListener('focusout', checkKeyboard);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', checkKeyboard);
  document.addEventListener('keydown', (e) => {
    if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && textBox(document.activeElement) && !keyboardUp()) {
      typedOnKeyboard = true;
      kbdChip.hidden = true;
    }
  }, true);
  // it keeps the box's cursor (it never takes the focus), then asks for the keyboard again
  kbdChip.addEventListener('pointerdown', (e) => e.preventDefault());
  kbdChip.addEventListener('mousedown', (e) => e.preventDefault());
  kbdChip.addEventListener('click', () => {
    const el = document.activeElement;
    if (!textBox(el)) return;
    el.blur();
    el.focus({ preventScroll: true });
    setTimeout(() => {
      if (document.activeElement === el && !keyboardUp()) {
        toast('Still no keyboard: iPad keeps it hidden while it thinks a keyboard is connected — a keyboard case, a Bluetooth keyboard, or a Mac nearby (Universal Control). Type on that, write in the box with Apple Pencil, or disconnect it in Settings › Bluetooth.', 10000);
      } else kbdChip.hidden = true;
    }, 900);
  });

  /**
   * Hand a finished file to the iPad share sheet. The PDF is built first, then one tap on
   * the button opens the sheet (iOS only allows that straight from a tap).
   */
  async function shareFile(file, { title, html, button }) {
    if (!(navigator.canShare && navigator.canShare({ files: [file] }))) return 'unsupported';
    const go = await dialog({ title, html, ok: button });
    if (!go) return 'cancelled';
    try {
      await navigator.share({ files: [file] });
      return 'done';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
      console.warn(e);
      return 'unsupported';
    }
  }

  /* iPad: keep the marked-up PDF ready in the background, so tapping Save can open
   * the iPad Save sheet immediately (iOS only allows that straight from the tap). */
  const PREBUILD_MAX = 60 * 1024 * 1024;
  let prebuildTimer = null, prebuilding = false;
  function schedulePrebuild() {
    if (!isIOS || window.showSaveFilePicker || !state.doc || state.cloud || !state.bytes || state.bytes.length > PREBUILD_MAX) return;
    clearTimeout(prebuildTimer);
    prebuildTimer = setTimeout(prebuild, 1200);
  }
  async function prebuild() {
    if (prebuilding || state.draft || state.drag || docBusy) return schedulePrebuild();
    const version = state.editVersion || 0, key = state.docKey;
    prebuilding = true;
    try {
      const o = await saveOpts();
      const out = await PE.pdfio.annotate(state.bytes, state.annots, state.pages.map((p) => p.vp), scaleFor, o);
      if (key === state.docKey) {
        state.prebuilt = { version, key, bytes: out };
        noteMissing(o.report);
      }
    } catch (e) {
      state.prebuilt = null;
    } finally {
      prebuilding = false;
    }
    if ((state.editVersion || 0) !== version) schedulePrebuild();
  }
  function readyPdf() {
    const pb = state.prebuilt;
    return pb && pb.key === state.docKey && pb.version === (state.editVersion || 0) && !state.draft ? pb.bytes : null;
  }

  /** Tapping Save with the PDF ready: straight to the iPad Save sheet (no extra box). */
  /* iPad's Save to Files won't replace a OneDrive file: it saves a copy with a number added.
   * Making that copy *the* file is two quick steps in Files, shown right after saving. */
  const IOS_TIP = 'pe:iosSaveTip2';
  function finishInFilesSteps(name) {
    const base = name.replace(/\.pdf$/i, '');
    return `<ol class="steps"><li>In <b>Files</b>, open the OneDrive folder you saved to.</li>` +
      `<li>Delete the old <b>${esc(name)}</b>.</li>` +
      `<li>Rename the new copy (iPad adds a number, e.g. <b>${esc(base)} 2.pdf</b>) to <b>${esc(name)}</b>.</li></ol>`;
  }
  async function afterIOSSave(name, current) {
    if (current !== false) {
      markSaved(name);
      outbox.remove(outboxId('files')).then(refreshOutboxUI); // an older waiting copy is now out of date
    }
    if (store.get('pe:iosFinishHidden', false)) return toast(`Saved — in Files, delete the old ${name} and rename the new copy to that name`, 8000);
    const r = await dialog({
      title: 'Last step: swap in the new file',
      html: `<p>iPad saved your marked-up PDF next to the original, with a number added to its name. To make it the file Bluebeam and everyone else opens:</p>` +
        finishInFilesSteps(name) +
        `<p><a class="btn small" href="shareddocuments://">Open the Files app</a></p>` +
        `<p class="muted small">The old version goes to the OneDrive recycle bin. To keep OneDrive's version history instead, upload the new PDF at <a href="https://www.office.com/launch/onedrive" target="_blank" rel="noopener">OneDrive in Safari</a> into the same folder and choose <b>Replace</b>.</p>`,
      fields: [{ name: 'hide', label: "Don't show these steps again", type: 'checkbox', value: false }],
      ok: 'Got it',
      cancel: false,
    });
    if (r && r.hide) store.set('pe:iosFinishHidden', true);
  }

  function shareReadyNow(out) {
    const name = state.fileName;
    const file = new File([out], name, { type: 'application/pdf' });
    if (!(navigator.canShare && navigator.canShare({ files: [file] }))) return false;
    navigator.share({ files: [file] }).then(
      () => afterIOSSave(name),
      (e) => {
        if (e && e.name === 'AbortError') toast('Not saved to a file — your markups are still kept in PDFSmith');
        else saveOnIOSWithBox(out);
      },
    );
    return true;
  }

  async function saveOnIOS() {
    if (!navigator.onLine) {
      const out = readyPdf() || (await buildPdf(false));
      if (out) await queueSave('files', out);
      return;
    }
    const ready = readyPdf();
    // after the first time (when the steps were shown), go straight to the iPad Save sheet
    if (ready && store.get(IOS_TIP, false) && shareReadyNow(ready)) return;
    return saveOnIOSWithBox(ready);
  }

  async function saveOnIOSWithBox(prebuilt) {
    const out = prebuilt || (await buildPdf(false));
    if (!out) return;
    const name = state.fileName; // the original name, so the copy sits right next to the original
    const file = new File([out], name, { type: 'application/pdf' });
    const firstTime = !store.get(IOS_TIP, false);
    const res = await shareFile(file, {
      title: `Save ${name}`,
      button: 'Save to Files…',
      html: `<p>Your markups are ready to save into <b>${esc(name)}</b>.</p>` +
        (firstTime
          ? `<ol class="steps"><li>Tap <b>Save to Files…</b>, then <b>Save to Files</b> in the iPad menu.</li><li>Pick the OneDrive folder this PDF came from and tap <b>Save</b>.</li><li>Then swap the files in Files — PDFSmith shows you how next.</li></ol>`
          : `<p class="muted small">Save to Files → the PDF's OneDrive folder → Save, then swap it in for the old file.</p>`) +
        `<p class="muted small">Your markups are also kept in PDFSmith automatically.</p>`,
    });
    if (res === 'done') {
      store.set(IOS_TIP, true);
      afterIOSSave(name);
    } else if (res === 'cancelled') toast('Not saved to a file — your markups are still kept in PDFSmith');
    else {
      download(file, name);
      markSaved(name);
    }
  }

  async function save() {
    if (!state.doc) return toast('Open a PDF first');
    if (state.cloud) return saveToCloud();
    const h = state.fileHandle;
    if ((!h || !h.createWritable) && isIOS && !window.showSaveFilePicker) return saveOnIOS();
    if (!h || !h.createWritable) return saveAs();
    if (!state.savedInPlace) {
      const ok = await dialog({
        title: 'Save',
        html: `<p>Save your markups into <b>${esc(h.name)}</b>? They stay editable here and in Bluebeam.</p><p class="muted small">To keep the original file unchanged, cancel and use Save As (Ctrl+Shift+S).</p>`,
        ok: 'Save',
      });
      if (!ok) return;
    }
    const out = await buildPdf(false);
    if (!out) return;
    try {
      if ((await h.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await h.requestPermission({ mode: 'readwrite' })) !== 'granted') return saveAs(out);
      const w = await h.createWritable();
      await w.write(new Blob([out], { type: 'application/pdf' }));
      await w.close();
      state.savedInPlace = true;
      projectsDB.patch(state.projectId, { handle: h });
      markSaved(h.name);
    } catch (e) {
      console.warn(e);
      toast("Couldn't write to that file — choose where to save");
      return saveAs(out);
    }
  }

  async function saveAs(out, flat) {
    if (!state.doc) return toast('Open a PDF first');
    out = out || (await buildPdf(flat));
    if (!out) return;
    const name = suggestedName(flat);
    const blob = new Blob([out], { type: 'application/pdf' });
    if (desk) {
      const to = await desk.saveDialog(name);
      if (!to) return toast('Save cancelled');
      try {
        await desk.writeFile(to.path, out);
      } catch (e) {
        return toast(`Couldn't save ${to.name}: ${e.message || e}`);
      }
      if (flat) return toast(`Saved flattened copy ${to.name}`);
      const h = new DeskHandle(to.path, to.name);
      state.fileHandle = h;
      state.savedInPlace = true;
      state.fileName = to.name;
      projectsDB.patch(state.projectId, { handle: h, name: to.name }).then(renderProjects);
      return markSaved(to.name);
    }
    if (window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: name, types: PDF_TYPES, id: 'ish-pdf' });
        const w = await h.createWritable();
        await w.write(blob);
        await w.close();
        if (flat) return toast(`Saved flattened copy ${h.name}`);
        state.fileHandle = h;
        state.savedInPlace = true;
        state.fileName = h.name;
        projectsDB.patch(state.projectId, { handle: h, name: h.name }).then(renderProjects);
        return markSaved(h.name);
      } catch (e) {
        if (e && e.name === 'AbortError') return toast('Save cancelled');
        console.warn(e);
      }
    }
    download(blob, name);
    if (flat) return toast(`Saved flattened copy ${name}`);
    markSaved(name);
  }

  /* ---------------- OneDrive & SharePoint ---------------- */
  async function cloudSetup() {
    const c = PE.cloud.config();
    const r = await dialog({
      title: 'Connect OneDrive & SharePoint',
      html: `<p>PDFSmith needs to be registered with Microsoft once (free) so it may open and save your files. Ask your IT admin, or follow the steps in the README, then paste the <b>Application (client) ID</b> here.</p>` +
        `<p class="muted small">Redirect URI to register (Single-page application): <code>${esc(PE.cloud.redirectUri())}</code></p>`,
      fields: [
        { name: 'clientId', label: 'Application (client) ID', value: c.clientId, attrs: { placeholder: '00000000-0000-0000-0000-000000000000' } },
        { name: 'tenant', label: 'Directory (tenant) ID — or leave as "organizations"', value: c.tenant },
      ],
      ok: 'Connect',
    });
    if (!r) return false;
    const id = r.clientId.trim();
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      toast('That does not look like an Application (client) ID');
      return false;
    }
    PE.cloud.setLocalConfig({ clientId: id, tenant: r.tenant.trim() || 'organizations' });
    return true;
  }

  async function openFromCloud() {
    if (!PE.cloud.configured() && !(await cloudSetup())) return;
    let item;
    try {
      item = await PE.cloud.pick();
    } catch (e) {
      if (e.code !== 'signing-in') toast("Couldn't connect to Microsoft: " + (e.message || e), 6000);
      return;
    }
    if (!item) return;
    if (state.doc && state.dirty && state.annots.length && !confirm(`You have unsaved changes in ${state.fileName}. Open ${item.name} anyway?\n\n(Your markups stay in this browser and come back when you reopen it.)`)) return;
    toast(`Opening ${item.name}…`, 60000);
    let got;
    try {
      got = await PE.cloud.download(item, (f) => toast(`Opening ${item.name}… ${Math.round(f * 100)}%`, 60000));
    } catch (e) {
      if (e.code !== 'signing-in') toast(`Couldn't open ${item.name}: ${e.message}`, 6000);
      return;
    }
    state.zoomMode = 'fit-width';
    if (!(await openBytes(got.bytes, got.ref.name))) return;
    state.cloud = got.ref;
    rememberProject(got.bytes, null);
    updateTitle();
    toast(`Opened from ${got.ref.where} — Save writes straight back to this file`, 4500);
  }

  async function saveToCloud(force) {
    const ref = state.cloud;
    const out = await buildPdf(false);
    if (!out) return;
    if (!navigator.onLine) return queueSave('cloud', out);
    PE.cloud.returnTo = { action: 'save', projectId: state.projectId };
    toast(`Saving to ${ref.where}…`, 120000);
    try {
      const r = await PE.cloud.upload(ref, out, {
        expectCTag: force ? null : ref.cTag,
        onProgress: (f) => toast(`Saving to ${ref.where}… ${Math.round(f * 100)}%`, 120000),
      });
      state.cloud = { ...ref, cTag: r.cTag || ref.cTag, eTag: r.eTag || ref.eTag };
      if (state.projectId) projectsDB.patch(state.projectId, { cloud: state.cloud, unsynced: false });
      outbox.remove(outboxId('cloud', ref)).then(refreshOutboxUI); // an older waiting copy is now out of date
      markSaved(`${ref.name} in ${ref.where}`);
    } catch (e) {
      if (e.code === 'signing-in') return;
      if (e.code === 'offline') return queueSave('cloud', out);
      if (e.code === 'conflict') return cloudConflict(out, e);
      toast(`Couldn't save to ${ref.where}: ${e.message} — your markups are still kept in PDFSmith`, 7000);
    }
  }

  async function cloudConflict(out, e) {
    const ref = state.cloud;
    const when = e.when ? new Date(e.when).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    const r = await dialog({
      title: `${ref.name} changed in ${ref.where}`,
      html: `<p>Someone${e.by ? ` (<b>${esc(e.by)}</b>)` : ''} saved this file${when ? ` on ${esc(when)}` : ''} after you opened it.</p>` +
        `<p class="muted small">${esc(ref.where)} keeps earlier versions in Version history either way.</p>`,
      fields: [{
        name: 'how', label: 'What should PDFSmith do?', type: 'select', value: 'copy',
        options: [{ value: 'copy', label: 'Save my version as a copy next to it' }, { value: 'overwrite', label: 'Overwrite it with my version' }],
      }],
      ok: 'Save',
    });
    if (!r) return toast('Not saved — your markups are still kept in PDFSmith');
    if (r.how === 'overwrite') return saveToCloud(true);
    try {
      const copy = await PE.cloud.uploadCopy(ref, suggestedName(false), out);
      state.cloud = copy;
      state.fileName = copy.name;
      if (state.projectId) projectsDB.patch(state.projectId, { cloud: copy, name: copy.name, unsynced: false }).then(renderProjects);
      markSaved(`${copy.name} in ${copy.where}`);
    } catch (err) {
      if (err.code !== 'signing-in') toast(`Couldn't save the copy: ${err.message}`, 7000);
    }
  }

  /** Reopened from Recent projects: is there a newer version in OneDrive/SharePoint? */
  async function checkCloudNewer(meta) {
    const ref = state.cloud;
    try {
      const cur = await PE.cloud.meta(ref, true);
      if (!cur.cTag || cur.cTag === ref.cTag || state.cloud !== ref) return;
      if (meta.unsynced || state.dirty) {
        toast(`${ref.where} has a newer version of ${ref.name}. When you Save, you'll be asked whether to keep both.`, 7000);
        return;
      }
      if (!confirm(`${ref.name} was updated in ${ref.where}${cur.by ? ` by ${cur.by}` : ''} since you last opened it here.\n\nOpen the latest version?`)) return;
      toast(`Opening the latest ${ref.name}…`, 60000);
      const got = await PE.cloud.download(ref);
      if (!(await openBytes(got.bytes, got.ref.name))) return;
      state.cloud = got.ref;
      rememberProject(got.bytes, null);
      updateTitle();
    } catch (e) { /* offline or signed out: keep working on this copy */ }
  }

  function savePdf(flat) {
    return flat ? saveAs(null, true) : save();
  }

  /** Share the marked-up PDF through the system share sheet (email, Teams, AirDrop…). */
  async function sharePdf() {
    const out = await buildPdf(false);
    if (!out) return;
    const name = suggestedName(false);
    const file = new File([out], name, { type: 'application/pdf' });
    const res = await shareFile(file, {
      title: 'Share PDF',
      button: 'Share…',
      html: `<p><b>${esc(name)}</b> is ready to send by email, Teams, AirDrop or to another app.</p>`,
    });
    if (res === 'done') return toast('Shared');
    if (res === 'cancelled') return toast('Share cancelled');
    download(file, name);
    toast('This browser has no share menu — the PDF was downloaded so you can email or upload it', 5000);
  }

  async function copyAppLink() {
    const url = location.href.split('#')[0];
    if (!/^https?:/.test(url)) return toast('Put the app on a website first, then you can share its link');
    try {
      await navigator.clipboard.writeText(url);
      toast('App link copied — anyone with it can use the app in their browser');
    } catch (e) {
      dialog({ title: 'Link to this app', fields: [{ name: 'u', label: 'Copy this link', value: url }], cancel: false });
    }
  }

  // the Windows app: PDFs from Windows (double-click, Open with…), its menu
  if (desk) {
    document.documentElement.classList.add('desktop-app');
    desk.onOpenFile((f) => openFile(new File([f.bytes], f.name, { type: 'application/pdf' }), new DeskHandle(f.path, f.name)));
    desk.onMenu((name) => ACTIONS[name] && ACTIONS[name]());
    setTimeout(() => desk.ready().catch(() => {}), 0);
  }
  // Installed app: open PDFs passed by the operating system ("Open with…")
  if ('launchQueue' in window) {
    window.launchQueue.setConsumer(async (params) => {
      const h = params.files && params.files[0];
      if (h) openFile(await h.getFile(), h);
    });
  }

  function exportJSON() {
    if (!state.annots.length) return toast('No markups to export');
    download(JSON.stringify({ app: 'pdfsmith', version: 1, file: state.fileName, annots: state.annots, scales: state.scales }, null, 1), `${baseName()}-markups.json`, 'application/json');
  }

  async function importJSON(file) {
    try {
      const o = JSON.parse(await file.text());
      if (!Array.isArray(o.annots)) throw new Error('No markups in file');
      const n = state.pages.length;
      const incoming = o.annots.filter((a) => a && Array.isArray(a.points) && a.page < n && G.TYPE_NAMES[a.type] && (a.type !== 'link' || (a.link && a.link.page >= 0 && a.link.page < n))).map((a) => ({ ...a, id: uid() }));
      pushUndo();
      state.annots.push(...incoming);
      if (o.scales && o.scales.all) state.scales = o.scales;
      changed();
      toast(`Imported ${incoming.length} markups`);
    } catch (e) {
      toast('Import failed: ' + e.message);
    }
  }

  /* ---------------- compare two revisions (Bluebeam's Overlay Pages and Compare Documents) ---------------- */
  // a: this page's ink (0 white … 255 black), b: the other page's; W×H px at s px per pt; off: where b sits, in px
  const cmp = { a: null, b: null, W: 0, H: 0, s: 1, off: [0, 0], show: 'both', swap: false, name: '', page: 0, zoom: 1, doc: null };
  /** Compare this page with another page of this PDF, or a page of another PDF (an older revision). */
  async function compareDialog() {
    if (!state.doc) return toast('Open a PDF first');
    const here = state.current;
    const options = [{ value: 'file', label: 'A page of another PDF (another revision)' }];
    state.pages.forEach((_, i) => i !== here && options.push({ value: `p${i}`, label: `Page ${pageLabel(i)} of this PDF` }));
    const asked = dialog({
      title: 'Compare revisions',
      html: `<p class="muted small">Lays this page (${esc(pageLabel(here))}) over another: what's only on the other shows <b style="color:#d32f2f">red</b>, what's only on this one <b style="color:#1565c0">blue</b>, and what's on both black. Line them up if they're shifted, then ☁ Cloud the changes puts revision clouds round everything that changed.</p>`,
      fields: [
        { name: 'with', label: 'Compare this page with', type: 'select', value: 'file', options },
        { name: 'file', label: 'The other PDF', type: 'file', attrs: { accept: 'application/pdf,.pdf' } },
        { name: 'pg', label: 'Its page (number or sheet label)', value: pageLabel(here) },
      ],
      ok: 'Compare',
      focus: false,
    });
    const sel = $('#dlg-body [name=with]'), fileEl = $('#dlg-body [name=file]'), pgEl = $('#dlg-body [name=pg]');
    const sync = () => [fileEl, pgEl].forEach((el) => (el.closest('label').hidden = sel.value !== 'file'));
    sel.addEventListener('change', sync);
    sync();
    const r = await asked;
    if (!r) return;
    if (r.with !== 'file') return openCompare(state.doc, +r.with.slice(1), `page ${pageLabel(+r.with.slice(1))}`, false);
    const f = fileEl.files && fileEl.files[0];
    if (!f) return toast('Choose the other PDF to compare with');
    let odoc;
    try {
      odoc = await loadPdfJs(new Uint8Array(await f.arrayBuffer()));
    } catch (e) {
      return toast('Could not open that PDF: ' + (e.message || e));
    }
    // its page: by sheet label, then by number, else the same page as this one
    let oi = -1;
    const want = String(r.pg || '').trim().toLowerCase();
    try {
      const labels = await odoc.getPageLabels();
      if (labels && want) oi = labels.findIndex((l) => String(l || '').trim().toLowerCase() === want);
    } catch (e) { /* no labels */ }
    if (oi < 0 && /^\d+$/.test(want)) oi = +want - 1;
    if (!(oi >= 0 && oi < odoc.numPages)) oi = Math.min(here, odoc.numPages - 1);
    return openCompare(odoc, oi, `${f.name.replace(/\.pdf$/i, '')} p.${oi + 1}`, true);
  }
  /** Draw both pages at the same size and lay them over each other. */
  async function openCompare(odoc, oi, name, own) {
    const pg = state.pages[state.current];
    if (!pg) return;
    toast('Comparing…', 30000);
    try {
      const op = await odoc.getPage(oi + 1);
      const v1 = pg.vp, v2 = op.getViewport({ scale: 1 });
      const W0 = Math.max(v1.width, v2.width), H0 = Math.max(v1.height, v2.height);
      const s = Math.min(2400 / W0, Math.sqrt(9e6 / (W0 * H0)));
      const W = Math.ceil(W0 * s), H = Math.ceil(H0 * s);
      const ink = async (page, params) => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, W, H);
        await page.render(params(g, page.getViewport({ scale: s }))).promise;
        const d = g.getImageData(0, 0, W, H).data;
        const out = new Uint8ClampedArray(W * H);
        for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = 255 - ((d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8);
        return out;
      };
      const a = await ink(pg.pdfPage, renderParams); // this page, its layers as shown
      const b = await ink(op, (g, vp) => ({ canvasContext: g, viewport: vp }));
      if (cmp.doc && cmp.doc !== state.doc) cmp.doc.destroy();
      Object.assign(cmp, { a, b, W, H, s, off: [0, 0], show: 'both', swap: false, name, page: state.current, zoom: 1, doc: own ? odoc : null });
    } catch (e) {
      console.error(e);
      return toast('Could not compare: ' + (e.message || e));
    }
    $('#toast').hidden = true;
    $('#cmp-new').textContent = `this page (${pageLabel(cmp.page)})`;
    $('#cmp-old').textContent = name;
    $('#compare').hidden = false;
    composeCompare();
    zoomCompare(0);
  }
  /** Lay them over each other: this page blue, the other red, black where both have ink (or just one, in grey). */
  function composeCompare() {
    const { W, H, a, b } = cmp, dx = Math.round(cmp.off[0]), dy = Math.round(cmp.off[1]);
    const c = $('#cmp-canvas');
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    const g = c.getContext('2d');
    const img = g.createImageData(W, H), o = img.data;
    const showA = cmp.show !== 'old', showB = cmp.show !== 'new';
    for (let y = 0; y < H; y++) {
      const yb = y - dy, rowOk = yb >= 0 && yb < H;
      for (let x = 0; x < W; x++) {
        const i = y * W + x, xb = x - dx;
        const da = showA ? a[i] : 0;
        const db = showB && rowOk && xb >= 0 && xb < W ? b[yb * W + xb] : 0;
        const j = i * 4;
        if (cmp.show !== 'both') {
          o[j] = o[j + 1] = o[j + 2] = 255 - (showA ? da : db);
        } else {
          let R = 255 - da, B = 255 - db;
          if (cmp.swap) [R, B] = [B, R];
          o[j] = R;
          o[j + 1] = 255 - Math.max(da, db);
          o[j + 2] = B;
        }
        o[j + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const pt = (v) => Math.round((v / cmp.s) * 10) / 10;
    $('#cmp-off').textContent = cmp.off[0] || cmp.off[1] ? `moved ${pt(cmp.off[0])}, ${pt(cmp.off[1])} pt` : '';
    $$('#cmp-show [data-cmp-show]').forEach((b2) => b2.classList.toggle('on', b2.dataset.cmpShow === cmp.show));
    $('#cmp-key').classList.toggle('swapped', cmp.swap);
  }
  /** Fit the width (0), or zoom in (1) or out (-1). */
  function zoomCompare(d) {
    const st = $('#cmp-stage');
    const fit = Math.max(200, st.clientWidth - 32) / cmp.W;
    cmp.zoom = d === 0 ? 1 : Math.max(0.5, Math.min(8, cmp.zoom * (d > 0 ? 1.5 : 1 / 1.5)));
    $('#cmp-canvas').style.width = `${Math.round(cmp.W * fit * cmp.zoom)}px`;
  }
  function closeCompare() {
    $('#compare').hidden = true;
    if (cmp.doc && cmp.doc !== state.doc) cmp.doc.destroy();
    Object.assign(cmp, { a: null, b: null, doc: null });
  }
  /** What changed: boxes (in this page's points) round the places the two differ, nearby changes together. */
  function compareChanges() {
    const { W, H, a, b, s } = cmp, dx = Math.round(cmp.off[0]), dy = Math.round(cmp.off[1]);
    const C = Math.max(4, Math.round(3 * s)); // a cell: about 3 pt
    const cw = Math.ceil(W / C), ch = Math.ceil(H / C);
    const hits = new Uint16Array(cw * ch);
    for (let y = 0; y < H; y++) {
      const yb = y - dy, rowOk = yb >= 0 && yb < H, cy = ((y / C) | 0) * cw;
      for (let x = 0; x < W; x++) {
        const xb = x - dx, db = rowOk && xb >= 0 && xb < W ? b[yb * W + xb] : 0;
        if (Math.abs(a[y * W + x] - db) > 110) hits[cy + ((x / C) | 0)]++;
      }
    }
    const on = new Uint8Array(cw * ch);
    for (let k = 0; k < on.length; k++) on[k] = hits[k] >= 3 ? 1 : 0;
    // grow them a little (nearby changes make one cloud): a square of 2R+1 cells
    const R = 3, tmp = new Uint8Array(cw * ch), grown = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      if (!on[y * cw + x]) continue;
      for (let k = Math.max(0, x - R); k <= Math.min(cw - 1, x + R); k++) tmp[y * cw + k] = 1;
    }
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      if (!tmp[y * cw + x]) continue;
      for (let k = Math.max(0, y - R); k <= Math.min(ch - 1, y + R); k++) grown[k * cw + x] = 1;
    }
    const seen = new Uint8Array(cw * ch), boxes = [];
    for (let k0 = 0; k0 < grown.length; k0++) {
      if (!grown[k0] || seen[k0]) continue;
      const stack = [k0];
      seen[k0] = 1;
      let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, n = 0;
      while (stack.length) {
        const k = stack.pop(), x = k % cw, y = (k / cw) | 0;
        if (on[k]) {
          n++;
          x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
        }
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue;
          const nk = ny * cw + nx;
          if (grown[nk] && !seen[nk]) {
            seen[nk] = 1;
            stack.push(nk);
          }
        }
      }
      if (n < 2) continue; // a speck: anti-aliasing, not a change
      const m = 5; // a little room round it, in pt
      boxes.push([(x0 * C) / s - m, (y0 * C) / s - m, ((x1 + 1) * C) / s + m, ((y1 + 1) * C) / s + m]);
    }
    return boxes;
  }
  /** Revision clouds round what changed, on this page (one Undo takes them all back). */
  function cloudChanges() {
    const pg = state.pages[cmp.page];
    if (!pg || !cmp.a) return;
    const W = pg.vp.width, H = pg.vp.height;
    const boxes = compareChanges().map(([x0, y0, x1, y1]) => [Math.max(0, x0), Math.max(0, y0), Math.min(W, x1), Math.min(H, y1)]).filter(([x0, y0, x1, y1]) => x1 - x0 > 2 && y1 - y0 > 2);
    if (!boxes.length) return toast('Nothing changed — the two are the same where they overlap', 3500);
    if (boxes.length > 60 && !confirm(`That's ${boxes.length} changes. Are the two lined up? (Line them up with the arrows first.)\n\nCloud them anyway?`)) return;
    pushUndo();
    const now = new Date().toISOString(), r2c = (v) => Math.round(v * 100) / 100;
    for (const [x0, y0, x1, y1] of boxes) {
      state.annots.push({
        id: uid(), type: 'cloud', page: cmp.page, points: [[r2c(x0), r2c(y0)], [r2c(x1), r2c(y1)]], style: clone(state.toolStyles.cloud || DEFAULT_STYLES.cloud),
        subject: 'Revision Cloud', label: 'Change', author: state.author, created: now, comment: `Changed since ${cmp.name}`, status: '',
        ...(state.activeLayer && layerOf(state.activeLayer) ? { layer: state.activeLayer } : {}),
      });
    }
    const page = cmp.page;
    closeCompare();
    changed([page]);
    goToPage(page, true);
    toastAction(`${boxes.length} revision cloud${boxes.length > 1 ? 's' : ''} round the changes`, 'Undo', undo, 6000);
  }
  $('#compare').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cmp], [data-cmp-show], [data-cmp-nudge], [data-cmp-zoom]');
    if (!b || !cmp.a) return;
    if (b.dataset.cmp === 'close') return closeCompare();
    if (b.dataset.cmp === 'clouds') return cloudChanges();
    if (b.dataset.cmp === 'swap') cmp.swap = !cmp.swap;
    if (b.dataset.cmp === 'reset') cmp.off = [0, 0];
    if (b.dataset.cmpShow) cmp.show = b.dataset.cmpShow;
    if (b.dataset.cmpZoom) return zoomCompare(+b.dataset.cmpZoom);
    if (b.dataset.cmpNudge) {
      const [dx, dy] = b.dataset.cmpNudge.split(',').map(Number), step = +$('#cmp-step').value * cmp.s;
      cmp.off = [cmp.off[0] + dx * step, cmp.off[1] + dy * step];
    }
    composeCompare();
  });

  /* ---------------- flatten: markups burned into the drawing ---------------- */
  /** Flatten: the selected markups, this page's, every page's or some pages'. */
  async function flattenDialog() {
    if (!state.doc) return toast('Open a PDF first');
    if (state.draft) await finishDraft();
    const sel = selection().filter((a) => listed(a) && !a.locked);
    const nLocked = state.annots.filter((a) => listed(a) && a.locked).length;
    const shown = (a) => listed(a) && !a.locked && markupShown(a, true);
    const onPage = state.annots.filter((a) => a.page === state.current && shown(a));
    const all = state.annots.filter(shown);
    if (!sel.length && !all.length) return nLocked ? lockedNote(nLocked) : toast('There are no markups to flatten');
    const n = (k) => `${k} markup${k === 1 ? '' : 's'}`;
    const options = [];
    if (sel.length) options.push({ value: 'sel', label: sel.length > 1 ? `The ${sel.length} selected markups` : 'The selected markup' });
    options.push({ value: 'page', label: `This page (${pageLabel(state.current)}) — ${n(onPage.length)}` });
    if (state.pages.length > 1) options.push({ value: 'all', label: `All ${state.pages.length} pages — ${n(all.length)}` }, { value: 'pages', label: 'These pages…' });
    const hidden = state.annots.filter((a) => listed(a) && !a.locked && !markupShown(a, true) && !sel.includes(a)).length;
    const asked = dialog({
      title: 'Flatten markups',
      html: '<p class="muted small">Flattening burns markups into the drawing: they become part of the page, like its linework, and can\'t be selected, moved or edited any more — here, in Bluebeam or in Acrobat. Undo brings them back while the drawing is open.' +
        ` Photos and files on them stay attached to the PDF.${hidden ? ` Hidden markups (${hidden}) stay as they are.` : ''}${nLocked ? ` Locked markups (${nLocked}) aren't flattened — unlock them first.` : ''}</p>`,
      fields: [
        { name: 'what', label: 'Flatten', type: 'select', value: sel.length ? 'sel' : 'page', options },
        ...(state.pages.length > 1 ? [{ name: 'pages', label: 'Pages (such as 1-3, 5 or A-101)', value: pageLabel(state.current) }] : []),
        { name: 'keep', label: 'Keep them in the PDF so ⋯ › Unflatten can bring them back later', type: 'checkbox', value: store.get('pe:flatKeep', true) },
      ],
      ok: 'Flatten',
      focus: false,
    });
    // the pages box only for "These pages…"
    const what = $('#dlg-body [name=what]'), pagesBox = $('#dlg-body [name=pages]');
    if (what && pagesBox) {
      const sync = () => (pagesBox.closest('label').hidden = what.value !== 'pages');
      what.addEventListener('change', sync);
      sync();
    }
    const r = await asked;
    if (!r) return;
    let list = r.what === 'sel' ? sel : r.what === 'page' ? onPage : all;
    if (r.what === 'pages') {
      const pg = new Set(parsePages(r.pages));
      if (!pg.size) return toast('Type the pages to flatten, such as 1-3, 5 or A-101');
      list = all.filter((a) => pg.has(a.page));
    }
    if (!list.length) return toast('There are no markups to flatten there');
    store.set('pe:flatKeep', !!r.keep);
    return flattenMarkups(list, !!r.keep);
  }

  /** Burn these markups into the drawing — and into the file it was opened from, where Bluebeam's markups are
   *  kept; their originals go from it. One Undo brings them back. */
  async function flattenMarkups(list, keep) {
    while (docBusy) await new Promise((r) => setTimeout(r, 50)); // an undo still rebuilding the drawing
    list = (list || []).filter((a) => state.annots.includes(a) && listed(a) && !a.locked && state.pages[a.page]);
    if (!list.length || !state.doc) return;
    const ids = new Set(list.map((a) => a.id));
    const vps = state.pages.map((p) => p.vp);
    const media = await mediaFor(list);
    if (media.missing && !confirm(`${media.missing} photo${media.missing > 1 ? 's or files' : ' or file'} on these markups can't be found on this device and would be lost. Flatten anyway?`)) return;
    toast(`Flattening ${list.length} markup${list.length > 1 ? 's' : ''}…`, 20000);
    let bytes, orig = null;
    // kept to unflatten: the markups as they are now go into the file with the drawing
    const kept = keep ? { id: 'f' + uid(), at: new Date().toISOString(), by: state.author || '', markups: clone(list).map((a) => {
      delete a.origin;
      return a;
    }) } : null;
    try {
      bytes = await PE.pdfio.flatten(state.bytes, list, vps, scaleFor, { media, ...(kept ? { keep: kept } : {}) });
      if (state.origBytes) {
        const refs = [...new Set(list.filter((a) => a.origin && a.origin.ref).map((a) => a.origin.ref))];
        orig = await PE.pdfio.flatten(state.origBytes, list, vps, scaleFor, { media, drop: { refs, ids: [...ids] }, ...(kept ? { keep: kept } : {}) });
      }
    } catch (e) {
      console.error(e);
      return toast('Flatten failed: ' + (e.message || e), 6000);
    }
    docBusy = true;
    state.editVersion = (state.editVersion || 0) + 1; // a PDF built before this is out of date
    const sl = viewer.scrollLeft, st = viewer.scrollTop;
    try {
      pushDocUndo();
      // the file and its markups change together (a save meanwhile waits for the drawing)
      state.annots = state.annots.filter((a) => !ids.has(a.id));
      state.sel = null;
      state.multi = null;
      state.dirty = true;
      state.bytes = bytes;
      if (orig) state.origBytes = orig;
      await openBytes(bytes, state.fileName, { keepAnnots: true, keepPage: state.current });
      viewer.scrollLeft = sl;
      viewer.scrollTop = st;
      afterPageEdit(orig);
    } finally {
      docBusy = false;
      state.editVersion = (state.editVersion || 0) + 1;
      updateUndoButtons();
      schedulePrebuild();
    }
    const n = list.length;
    toastAction(`Flattened ${n} markup${n > 1 ? 's' : ''} into the drawing${kept ? ' (⋯ › Unflatten brings them back later)' : ''}`, 'Undo', undo, 6000);
  }

  /** What a kept flatten was: when, how many of what, on which pages. */
  function describeFlatten(f) {
    const ms = f.markups || [], kinds = new Map();
    for (const m of ms) {
      const n = m.subject || G.TYPE_NAMES[m.type] || m.type;
      kinds.set(n, (kinds.get(n) || 0) + 1);
    }
    const pages = [...new Set(ms.map((m) => m.page))].sort((x, y) => x - y).map((i) => (state.pages[i] ? pageLabel(i) : i + 1));
    const when = f.at ? new Date(f.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
    return `${when}${f.by ? ` by ${f.by}` : ''}: ${ms.length} markup${ms.length === 1 ? '' : 's'} (${[...kinds].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', ')}) on ${pages.length > 1 ? 'pages' : 'page'} ${pages.join(', ')}`;
  }
  /** Unflatten: bring back markups flattened with "Keep them" — even after the PDF was saved, closed and opened again. */
  async function unflattenDialog() {
    if (!state.doc) return toast('Open a PDF first');
    const fl = state.flattened || [];
    if (!fl.length) return toast('Nothing to unflatten in this PDF: only markups flattened here with "Keep them in the PDF" can come back', 4500);
    const r = await dialog({
      title: 'Unflatten',
      html: '<p class="muted small">Brings flattened markups back as markups you can move and change — they come off the drawing. Tick the flattens to undo (the newest is ticked).</p>',
      fields: fl.map((f, k) => ({ name: `f${k}`, type: 'checkbox', label: describeFlatten(f), value: k === fl.length - 1 })),
      ok: 'Unflatten',
    });
    if (!r) return;
    const pick = fl.filter((_, k) => r[`f${k}`]);
    if (pick.length) return unflattenOps(pick);
  }
  async function unflattenOps(pick) {
    while (docBusy) await new Promise((res) => setTimeout(res, 50));
    const ids = pick.map((f) => f.id);
    const back = pick.flatMap((f) => clone(f.markups || []));
    // photos on the drawing are in the page as pictures: here, they need the photo on this device
    const missing = [];
    for (const m of back) if (m.type === 'image' && m.media && !(await mediaStore.load(m.media))) missing.push(m);
    if (missing.length && !confirm(`${missing.length} photo${missing.length > 1 ? 's' : ''} placed on the drawing ${missing.length > 1 ? "aren't" : "isn't"} on this device, so ${missing.length > 1 ? 'they' : 'it'} would come back empty. Unflatten anyway?`)) return;
    toast('Unflattening…', 20000);
    let res, orig = null;
    try {
      res = await PE.pdfio.unflatten(state.bytes, ids);
      if (state.origBytes) orig = (await PE.pdfio.unflatten(state.origBytes, ids)).bytes;
    } catch (e) {
      console.error(e);
      return toast('Unflatten failed: ' + (e.message || e), 6000);
    }
    if (!res.found) return toast("Can't unflatten these in this copy: another program has rewritten the drawing since", 5000);
    docBusy = true;
    state.editVersion = (state.editVersion || 0) + 1;
    const sl = viewer.scrollLeft, st = viewer.scrollTop;
    try {
      pushDocUndo();
      const have = new Set(state.annots.map((a) => a.id));
      for (const m of back) {
        if (have.has(m.id)) m.id = uid();
        have.add(m.id);
        if (!state.pages[m.page]) continue;
        state.annots.push(m);
      }
      state.sel = null;
      state.multi = null;
      state.dirty = true;
      state.bytes = res.bytes;
      if (orig) state.origBytes = orig;
      await openBytes(res.bytes, state.fileName, { keepAnnots: true, keepPage: state.current });
      viewer.scrollLeft = sl;
      viewer.scrollTop = st;
      afterPageEdit(orig);
    } finally {
      docBusy = false;
      state.editVersion = (state.editVersion || 0) + 1;
      updateUndoButtons();
      schedulePrebuild();
    }
    selectMany(back.filter((m) => state.annots.includes(m)).map((m) => m.id));
    toastAction(`Unflattened ${back.length} markup${back.length > 1 ? 's' : ''}: markups again`, 'Undo', undo, 6000);
  }

  async function pageOp(kind) {
    if (!state.doc) return toast('Open a PDF first');
    const i = state.current;
    const pg = state.pages[i];
    let bytes, orig = null;
    // other programs' markups that are still untouched stay untouched through page edits
    const untouched = state.annots.filter((a) => a.origin && originSig(a) === a.origin.sig);
    try {
      if (kind === 'rotate-cw' || kind === 'rotate-ccw') {
        const delta = kind === 'rotate-cw' ? 90 : -90;
        bytes = await PE.pdfio.rotatePage(state.bytes, i, delta);
        if (state.origBytes) orig = await PE.pdfio.rotatePage(state.origBytes, i, delta);
        const W = pg.vp.width, H = pg.vp.height;
        const rot = ([x, y]) => (delta > 0 ? [H - y, x] : [y, W - x]);
        for (const a of state.annots) {
          if (a.page !== i) continue;
          if (TEXT_TYPES.has(a.type)) {
            // keep text boxes upright: move the box centre, keep its size
            const k0 = a.type === 'callout' ? 1 : 0;
            const r = G.rectFrom(a.points[k0], a.points[k0 + 1]);
            const c = rot([r.x + r.w / 2, r.y + r.h / 2]);
            const box = [[c[0] - r.w / 2, c[1] - r.h / 2], [c[0] + r.w / 2, c[1] + r.h / 2]];
            a.points = a.type === 'callout' ? [rot(a.points[0]), ...box] : box;
          } else mapGeom(a, rot);
        }
      } else if (kind === 'delete-page') {
        if (state.pages.length < 2) return toast("Can't delete the only page");
        const n = state.annots.filter((a) => a.page === i).length;
        if (!confirm(`Delete page ${i + 1}${n ? ` and its ${n} markup${n > 1 ? 's' : ''}` : ''}? This can't be undone.`)) return;
        bytes = await PE.pdfio.deletePage(state.bytes, i);
        if (state.origBytes) orig = await PE.pdfio.deletePage(state.origBytes, i);
        state.annots = state.annots.filter((a) => a.page !== i);
        state.annots.forEach((a) => a.page > i && a.page--);
        shiftScales(i, -1);
        pagesShifted(i, -1);
      } else if (kind === 'insert-blank') {
        const v = pg.pdfPage.view;
        bytes = await PE.pdfio.insertBlank(state.bytes, i, [v[2] - v[0], v[3] - v[1]]);
        if (state.origBytes) orig = await PE.pdfio.insertBlank(state.origBytes, i, [v[2] - v[0], v[3] - v[1]]);
        state.annots.forEach((a) => a.page > i && a.page++);
        shiftScales(i + 1, +1);
        pagesShifted(i + 1, +1);
      }
    } catch (e) {
      console.error(e);
      return toast('Page operation failed: ' + (e.message || e));
    }
    untouched.forEach((a) => (a.origin.sig = originSig(a)));
    state.undo = [];
    state.redo = [];
    state.sel = null;
    state.multi = null;
    delete state.colFilter.page; // the pages moved: the list's page filter no longer means the same sheets
    state.dirty = true;
    await openBytes(bytes, state.fileName, { keepAnnots: true, keepPage: kind === 'insert-blank' ? i + 1 : i });
    afterPageEdit(orig);
  }

  /** After a page edit: the edited original becomes the file this project reopens from. */
  function afterPageEdit(orig) {
    if (orig) {
      state.origBytes = orig;
      state.docKey = hashBytes(orig);
      persist();
    }
    rememberProject(state.origBytes || state.bytes, state.fileHandle);
  }

  /** Page labels and bookmarks after a page is deleted (delta -1 at `at`) or inserted (+1 at `at`). */
  function pagesShifted(at, delta) {
    shiftSheetIndex(at, delta);
    shiftSchedules(at, delta);
    // links go to the same sheets as before (a link to a deleted sheet goes with it)
    state.annots = state.annots.filter((a) => !(a.type === 'link' && a.link && delta < 0 && a.link.page === at));
    for (const a of state.annots) if (a.type === 'link' && a.link && a.link.page >= at) a.link = { ...a.link, page: a.link.page + delta };
    if (state.pageLabels) {
      const labels = allLabels();
      if (delta < 0) labels.splice(at, 1);
      else labels.splice(at, 0, String(at + 1));
      state.pageLabels = labels;
      state.labelsEdited = true; // pdf-lib leaves the file's own labels where they were
    }
    if (state.bookmarks && state.bookmarks.length) {
      const fix = (items) => {
        const out = [];
        for (const b of items) {
          const kids = b.items ? fix(b.items) : [];
          if (delta < 0 && b.page === at && !b.url) {
            out.push(...kids); // its page is gone: the ones inside it move up
            continue;
          }
          const c = { ...b };
          if (c.page != null && c.page >= at) c.page += delta;
          if (kids.length) c.items = kids;
          else delete c.items;
          out.push(c);
        }
        return out;
      };
      state.bookmarks = fix(state.bookmarks);
      state.bookmarksEdited = true;
      state.bmSel = null;
    }
  }
  function shiftScales(from, delta) {
    const np = {};
    for (const [k, v] of Object.entries(state.scales.pages)) {
      const n = +k;
      if (delta < 0 && n === from) continue;
      np[n >= from ? n + delta : n] = v;
    }
    state.scales.pages = np;
  }

  async function appendPdf(file) {
    if (!state.doc) return openFile(file);
    try {
      const other = new Uint8Array(await file.arrayBuffer());
      const bytes = await PE.pdfio.appendPdf(state.bytes, other);
      const orig = state.origBytes ? await PE.pdfio.appendPdf(state.origBytes, other) : null;
      const first = state.pages.length;
      // the added sheets bring their own page labels and bookmarks (as when Bluebeam inserts pages)
      let added = 0, theirLabels = null, theirMarks = null;
      try {
        const od = await pdfjsLib.getDocument({ data: other.slice(), isEvalSupported: false }).promise;
        added = od.numPages;
        theirLabels = await od.getPageLabels().catch(() => null);
        theirMarks = await readOutline(od);
        od.destroy();
      } catch (e) { /* labels and bookmarks are a bonus */ }
      if (added && (state.pageLabels || theirLabels)) {
        state.pageLabels = [...allLabels(), ...Array.from({ length: added }, (_, k) => (theirLabels && theirLabels[k]) || String(first + k + 1))];
        state.labelsEdited = true;
      }
      if (theirMarks && theirMarks.length) {
        const shift = (items) => items.map((b) => ({ ...b, ...(b.page != null ? { page: b.page + first } : {}), ...(b.items ? { items: shift(b.items) } : {}) }));
        state.bookmarks = [...(state.bookmarks || []), ...shift(theirMarks)];
        state.bookmarksEdited = true;
      }
      state.undo = [];
      state.redo = [];
      state.dirty = true;
      await openBytes(bytes, state.fileName, { keepAnnots: true, keepPage: first });
      afterPageEdit(orig);
      toast(`Appended ${file.name}`);
    } catch (e) {
      console.error(e);
      toast('Could not append: ' + (e.message || e));
    }
  }

  async function newBlank() {
    const bytes = new Uint8Array(await PE.pdfio.newDocument());
    state.zoomMode = 'fit-width';
    if (await openBytes(bytes, 'Untitled.pdf')) rememberProject(bytes, null);
  }

  /** A small floor plan drawn at 1/4" = 1'-0" for trying the measurement tools. */
  async function sampleDrawing() {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const doc = await PDFDocument.create();
    const page = doc.addPage([1224, 792]);
    const f = await doc.embedFont(StandardFonts.Helvetica);
    const fb = await doc.embedFont(StandardFonts.HelveticaBold);
    const k = 18; // 1/4" = 1'-0"  →  1 ft = 18 pt
    const ox = 120, oy = 150; // origin (bottom-left of building)
    const X = (ft) => ox + ft * k, Y = (ft) => oy + ft * k;
    const black = rgb(0.1, 0.1, 0.1), grey = rgb(0.55, 0.55, 0.55);
    // border + title block
    page.drawRectangle({ x: 24, y: 24, width: 1176, height: 744, borderColor: black, borderWidth: 2 });
    page.drawRectangle({ x: 1000, y: 24, width: 200, height: 744, borderColor: black, borderWidth: 1.2 });
    page.drawText('ISH CONSTRUCTION', { x: 1012, y: 730, size: 16, font: fb, color: black });
    page.drawText('SAMPLE PROJECT', { x: 1012, y: 700, size: 12, font: f, color: black });
    page.drawText('123 Example Ave.', { x: 1012, y: 684, size: 10, font: f, color: grey });
    page.drawLine({ start: { x: 1000, y: 140 }, end: { x: 1200, y: 140 }, thickness: 1, color: black });
    page.drawText('FIRST FLOOR PLAN', { x: 1012, y: 110, size: 14, font: fb, color: black });
    page.drawText('SCALE: 1/4" = 1\'-0"', { x: 1012, y: 90, size: 10, font: f, color: black });
    page.drawText('SHEET', { x: 1012, y: 60, size: 8, font: f, color: grey });
    page.drawText('A-101', { x: 1075, y: 40, size: 28, font: fb, color: black });
    // grid lines
    const gridX = [0, 15, 30, 45], gridY = [0, 16, 32];
    gridX.forEach((g, n) => {
      page.drawLine({ start: { x: X(g), y: Y(-3) }, end: { x: X(g), y: Y(35) }, thickness: 0.5, color: grey, dashArray: [10, 4, 2, 4] });
      page.drawCircle({ x: X(g), y: Y(37), size: 11, borderColor: black, borderWidth: 1 });
      page.drawText(String(n + 1), { x: X(g) - 3.5, y: Y(37) - 4.5, size: 12, font: f, color: black });
    });
    gridY.forEach((g, n) => {
      page.drawLine({ start: { x: X(-3), y: Y(g) }, end: { x: X(48), y: Y(g) }, thickness: 0.5, color: grey, dashArray: [10, 4, 2, 4] });
      page.drawCircle({ x: X(-5), y: Y(g), size: 11, borderColor: black, borderWidth: 1 });
      page.drawText('ABC'[n], { x: X(-5) - 4, y: Y(g) - 4.5, size: 12, font: f, color: black });
    });
    // walls (8" exterior, 5" interior)
    const wall = (x1, y1, x2, y2, t) => {
      const w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
      page.drawRectangle({ x: X(Math.min(x1, x2)) - (t * k) / 24, y: Y(Math.min(y1, y2)) - (t * k) / 24, width: w * k + (t * k) / 12, height: h * k + (t * k) / 12, color: black });
    };
    wall(0, 0, 45, 0, 8); wall(0, 32, 45, 32, 8); wall(0, 0, 0, 32, 8); wall(45, 0, 45, 32, 8);
    wall(15, 0, 15, 12, 5); wall(15, 16, 15, 32, 5); wall(30, 16, 30, 32, 5); wall(30, 0, 30, 10, 5);
    wall(0, 16, 12, 16, 5); wall(30, 16, 45, 16, 5);
    // door openings (white gaps) + swings
    const door = (cx, cy, horiz) => {
      page.drawRectangle({ x: X(cx) - (horiz ? 1.5 * k : 6), y: Y(cy) - (horiz ? 6 : 1.5 * k), width: horiz ? 3 * k : 12, height: horiz ? 12 : 3 * k, color: rgb(1, 1, 1) });
    };
    door(22, 0, true); door(7, 16, true); door(37, 16, true); door(15, 14, false); door(30, 13, false);
    // room tags
    const tag = (x, y, name, num, sf) => {
      page.drawText(name, { x: X(x) - fb.widthOfTextAtSize(name, 11) / 2, y: Y(y), size: 11, font: fb, color: black });
      page.drawText(num, { x: X(x) - f.widthOfTextAtSize(num, 9) / 2, y: Y(y) - 13, size: 9, font: f, color: black });
      page.drawText(sf, { x: X(x) - f.widthOfTextAtSize(sf, 8) / 2, y: Y(y) - 24, size: 8, font: f, color: grey });
    };
    tag(7.5, 24, 'OFFICE', '101', '180 SF'); tag(7.5, 8, 'CONFERENCE', '102', '240 SF');
    tag(22.5, 22, 'OPEN OFFICE', '103', '480 SF'); tag(37.5, 24, 'BREAK ROOM', '104', '240 SF');
    tag(37.5, 7, 'STORAGE', '105', '160 SF'); tag(22.5, 6, 'LOBBY', '100', '150 SF');
    // overall dimension
    page.drawLine({ start: { x: X(0), y: Y(-6) }, end: { x: X(45), y: Y(-6) }, thickness: 0.6, color: black });
    [0, 45].forEach((g) => page.drawLine({ start: { x: X(g) - 4, y: Y(-6) - 4 }, end: { x: X(g) + 4, y: Y(-6) + 4 }, thickness: 1, color: black }));
    page.drawText("45'-0\"", { x: X(22.5) - 14, y: Y(-6) + 4, size: 9, font: f, color: black });
    page.drawLine({ start: { x: X(48), y: Y(0) }, end: { x: X(48), y: Y(32) }, thickness: 0.6, color: black });
    page.drawText("32'-0\"", { x: X(48) + 5, y: Y(16), size: 9, font: f, color: black });
    // light fixtures to count
    for (const [x, y] of [[19, 20], [26, 20], [19, 28], [26, 28], [5, 6], [10, 6], [5, 10], [10, 10], [36, 22], [40, 27]]) {
      page.drawRectangle({ x: X(x) - 9, y: Y(y) - 4.5, width: 18, height: 9, borderColor: grey, borderWidth: 0.8 });
      page.drawLine({ start: { x: X(x) - 9, y: Y(y) - 4.5 }, end: { x: X(x) + 9, y: Y(y) + 4.5 }, thickness: 0.5, color: grey });
    }
    page.drawText('NORTH', { x: 820, y: 640, size: 8, font: f, color: black });
    page.drawLine({ start: { x: 832, y: 655 }, end: { x: 832, y: 700 }, thickness: 1.5, color: black });
    page.drawLine({ start: { x: 832, y: 700 }, end: { x: 825, y: 688 }, thickness: 1.5, color: black });
    page.drawLine({ start: { x: 832, y: 700 }, end: { x: 839, y: 688 }, thickness: 1.5, color: black });
    const bytes = await doc.save();
    state.zoomMode = 'fit-width';
    const ok = await openBytes(new Uint8Array(bytes), 'Sample-A-101.pdf');
    if (ok && !state.annots.length) {
      state.scales = { all: { ...G.SCALE_PRESETS.find((p) => p.name.startsWith('1/4"')) }, pages: {} };
      changed();
      toast('Sample sheet at 1/4" = 1\'-0" — try Length (M), Area (Shift+R) and Count (O)', 5000);
    }
  }

  /* ---------------- actions & UI wiring ---------------- */
  function showProperties() {
    const tab = $('.tab[data-tab="props"]');
    if (!panelOpen('right') || !tab.classList.contains('active')) activateTab('props');
  }

  function activateTab(name) {
    const btn = $(`.tab[data-tab="${name}"]`);
    const panel = btn.closest('.panel');
    const side = panel.classList.contains('left') ? 'left' : 'right';
    if (!panelOpen(side)) setPanel(side, true, true);
    $$('.tab', panel).forEach((t) => t.classList.toggle('active', t === btn));
    // Files, Punch and Spaces (opened from the ribbon) have a tab only while they're open
    $$('.tab.tab-extra', panel).forEach((t) => (t.hidden = t !== btn));
    $$('.tab-body', panel).forEach((b) => (b.hidden = b.dataset.body !== name));
    if (name === 'bookmarks') renderBookmarks();
    if (name === 'sheets') renderSheetsPanel();
    if (name === 'search') setTimeout(() => $('#search-input').focus(), 0);
    if (name === 'attach') renderAttachments();
    if (name === 'punch') renderPunch();
    if (name === 'spaces') renderSpaces();
    if (name === 'layers') renderLayers();
  }
  $$('.tab').forEach((t) => t.addEventListener('click', () => activateTab(t.dataset.tab)));

  function showShortcuts() {
    const rows = [
      ['V', 'Select'], ['H / hold Space', 'Pan'], ['P', 'Pen'], ['I', 'Highlighter'], ['L', 'Line'], ['A', 'Arrow'],
      ['R', 'Rectangle'], ['E', 'Ellipse'], ['C / Shift+C', 'Cloud / Cloud+'], ['N', 'Polyline'], ['G', 'Polygon'],
      ['T', 'Text box'], ['Q', 'Callout'], ['S', 'Stamp'], ['Shift+P', 'Photo (take or choose one for the drawing)'], ['Shift+O', 'Punch item'], ['Shift+S', 'Space'], ['K', 'Calibrate'], ['Shift+K', 'Viewport (a detail at its own scale)'], ['Shift+L', 'Legend (a table of the markups)'], ['M / Shift+M', 'Length / Polylength'],
      ['Shift+A', 'Perimeter'], ['Shift+R / Shift+E', 'Area (polygon / rectangle)'], ['Shift+V', 'Volume'], ['D', 'Diameter'], ['U', 'Angle'], ['O', 'Count'], ['Enter / double-click', 'Finish polyline, area, count'],
      ['Shift+D', 'Dimension (type your own value)'], ['X', 'Eraser (or flip the pen to its eraser end)'], ['Two fingers', 'Pinch to zoom, drag to scroll'], ['Esc', 'Cancel / deselect'], ['Delete', 'Delete selected'], ['Arrows (+Shift)', 'Nudge selected'],
      ['Shift-click / Ctrl-click', 'Add a markup to the selection (or take it out)'], ['Shift + drag on empty paper', 'Select the markups inside a box'], ['Ctrl+A', 'Select every markup on the page (in the markups list: every markup it shows)'],
      ['Ctrl+Z / Ctrl+Y', 'Undo / Redo'], ['Two-finger tap / three-finger tap', 'Undo / Redo (iPad)'], ['Ctrl+C / Ctrl+V / Ctrl+D', 'Copy / Paste / Duplicate'], ['Ctrl+S', 'Save'], ['Ctrl+Shift+S', 'Save As'],
      ['Ctrl+O', 'Open'], ['[ / ]', 'Hide or show the left / right panel'], ['Ctrl+← / Ctrl+→', 'Previous / next page'], ['← / → (single page view)', 'Previous / next page'], ['Home / End', 'First / last page'], ['PgUp / PgDn', 'Previous / next page'],
      ['Ctrl + wheel, pinch on a trackpad, Ctrl +/-', 'Zoom'], ['Mouse wheel (single page view)', 'Zoom about the pointer (two fingers on a trackpad scroll)'], ['Wheel pressed + drag', 'Pan'], ['Ctrl+0', 'Fit width'],
    ];
    dialog({ title: 'Keyboard shortcuts', cancel: false, html: `<table class="kbd-table">${rows.map(([k, v]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(v)}</td></tr>`).join('')}</table>` });
  }

  const LOCK_GUARDED = new Set(['to-dimension', 'clear-cutouts', 'add-cutout', 'photo-smaller', 'photo-larger', 'pull-reset', 'label-reset', 'ink-to-text', 'vertex-remove']);
  const ACTIONS = {
    open: pickAndOpen,
    'save-as': () => saveAs(),
    share: sharePdf,
    'copy-link': copyAppLink,
    new: () => newBlank(),
    sample: () => sampleDrawing(),
    save: () => save(),
    'save-flat': () => savePdf(true),
    undo, redo,
    'zoom-in': () => zoomBy(1.25),
    'zoom-out': () => zoomBy(0.8),
    'export-csv': exportCSV,
    'export-excel': exportExcel,
    'import-tools': () => $('#tools-input').click(),
    'export-tools': () => (state.chest.length ? exportToolSets(state.chest, 'tool-chest') : toast('The Tool Chest is empty')),
    'restore-tools': restoreDefaultSets,
    'export-json': exportJSON,
    'import-json': () => (state.doc ? $('#json-input').click() : toast('Open a PDF first')),
    'append-pdf': () => $('#append-input').click(),
    'insert-blank': () => pageOp('insert-blank'),
    'rotate-cw': () => pageOp('rotate-cw'),
    'rotate-ccw': () => pageOp('rotate-ccw'),
    'delete-page': () => pageOp('delete-page'),
    delete: deleteSelected,
    'select-all-page': () => selectAllOnPage(state.current),
    compare: () => compareDialog(),
    layers: () => activateTab('layers'),
    'lock-toggle': () => {
      const list = selection();
      if (!list.length) return toast('Select a markup first');
      setLocked(list, !list.every(isLocked));
    },
    'list-select-all': () => selectListed(),
    'clear-col-filters': () => {
      state.colFilter = {};
      refreshList();
    },
    'select-none': () => select(null),
    flatten: () => flattenDialog(),
    unflatten: () => unflattenDialog(),
    'add-cutout': startCutout,
    'add-photo': () => {
      const a = selected();
      if (!a) return toast('Select a markup first, then tap Add photo — or use the Photo tool to put a photo on the drawing', 4500);
      pickPhotos({ kind: 'markup', id: a.id });
    },
    'view-photos': () => {
      const a = selected();
      if (a) openMarkupPhotos(a, firstPhotoIndex(a));
    },
    'punch-add': () => addToPunch(),
    'vertex-remove': () => {
      const a = selected();
      if (a && state.activeVertex && state.activeVertex.id === a.id) removeVertex(a, state.activeVertex.k);
    },
    'space-sheet': spaceWholeSheet,
    'space-levels': editSpaceLevels,
    'space-from': spaceFromMarkup,
    spaces: () => activateTab('spaces'),
    completion: openCompletion,
    'cm-back-close': () => ($('#cm-back').hidden = true),
    'done-all': () => setDone(countItems(selected()), true),
    'item-mark-done': () => {
      const p = state.preset;
      setTool('select');
      if (p && p.item && !materialShown(p.item)) toast(`${p.subject} hidden again — one tap on Materials shows it`, 3500);
    },
    'show-materials': () => setShowMaterials(!state.showMaterials),
    'show-here': showHere,
    'ink-to-text': () => {
      const a = selected();
      if (a && a.type === 'pen') openPad({ ref: a });
    },
    'export-completion': () => exportCompletionExcel(),
    'item-pick-room': startPickRoom,
    'page-labels': pageLabelsDialog,
    'bookmarks': () => activateTab('bookmarks'),
    'auto-sheets': () => autoSheets(),
    'sheet-report': () => openSheetReport(),
    schedules: () => openSchedules(),
    'read-schedule': () => startReadSchedule(),
    'read-schedule-cancel': () => cancelReadSchedule(),
    'show-tags': () => toggleShowTags(),
    'sheets-view': () => activateTab('sheets'),
    'floor-tabs': () => setFloorTabs(state.floorTabs === false),
    'auto-sheets-review': () => reviewSheets(),
    'show-links': () => setShowLinks(state.showLinks === false),
    'link-follow': () => {
      const a = selected();
      if (a && a.type === 'link') followLink(a);
    },
    'view-back': () => goBack(),
    'view-back-close': () => {
      viewHistory.length = 0;
      updateLinkBack();
    },
    'item-show-here': () => {
      const p = state.preset;
      if (p && p.room) toggleShowIn(p.room, roomLabel(p.roomPath));
    },
    'space-show-here': () => {
      const a = selected();
      if (a && a.type === 'space') toggleShowIn(spaceKeyOf(a), roomLabel(spacePath(a)));
    },
    'item-hide-one': () => {
      const a = selected();
      if (a) toggleMarkupHidden(a);
    },
    'item-style-edit': () => {
      const a = selected();
      if (a && holdsDetails(a)) editItemStyle(markupTypeKey(a), cmSubject(a));
    },
    'item-style-from': () => {
      const a = selected();
      if (!a || !holdsDetails(a)) return;
      setItemStyle(markupTypeKey(a), a.style, true, cmSubject(a));
      toast(`Every ${cmSubject(a)} now looks like this one`);
    },
    'item-edit-type': () => {
      const a = selected();
      if (a && holdsDetails(a)) editTypeDetails(markupTypeKey(a), cmSubject(a));
    },
    'item-edit-own': () => {
      const a = selected();
      if (a && holdsDetails(a)) editOwnDetails(a);
    },
    'item-arrived': () => {
      const a = selected();
      if (a && holdsDetails(a)) setOwnDetails(a, { ...(a.item || {}), onsite: todayYMD() });
    },
    'done-none': () => setDone(countItems(selected()), false),
    'show-spaces': () => setShowSpaces(state.showSpaces === false),
    'punch-remove': removeFromPunch,
    'punch-list': () => activateTab('punch'),
    'export-punch': () => exportPunchExcel(),
    'punch-pdf': () => openPreview('punch'),
    'print-preview': () => openPreview('drawing'),
    'photo-smaller': () => resizePhoto(1 / 1.25),
    'photo-larger': () => resizePhoto(1.25),
    'label-reset': () => {
      const a = selected();
      if (!a || !PULL_TYPES.has(a.type) || a.labelAt == null) return;
      pushUndo();
      delete a.labelAt;
      changed([a.page]);
    },
    'pull-reset': () => {
      const a = selected();
      if (!a || !PULL_TYPES.has(a.type) || !a.offset) return;
      pushUndo();
      delete a.offset;
      changed([a.page]);
    },
    'vp-calibrate': () => {
      const a = selected();
      if (!a || a.type !== 'viewport') return;
      fitToMarkup(a);
      setTool('calibrate');
      state.calibrateIn = a.id;
      setHint(`Calibrate ${a.vp.name}: drag along a dimension you know inside it`);
    },
    'ask-scale': () => {
      const on = !store.get('pe:askScale', true);
      store.set('pe:askScale', on);
      if (on) state.scaleAsked = new Set();
      toast(on ? 'PDFSmith will ask for the scale when you measure on a sheet that has none' : "PDFSmith won't ask for the scale (set it in Properties, or Calibrate)", 4500);
    },
    'ask-photo-desc': () => {
      const on = !store.get('pe:askPhotoDesc', true);
      store.set('pe:askPhotoDesc', on);
      toast(on ? 'PDFSmith will ask for a description when you add a photo' : "PDFSmith won't ask for photo descriptions (tap a photo to add one)", 4500);
    },
    'attach-doc-photo': () => pickPhotos({ kind: 'doc' }),
    'attach-doc-file': () => pickFiles({ kind: 'doc' }),
    attachments: () => activateTab('attach'),
    outbox: showOutbox,
    'outbox-later': () => {
      outboxSnoozed = true;
      delete $('#outbox-bar').dataset.signin;
      $('#outbox-bar').hidden = true;
    },
    'outbox-signin': () => PE.cloud.signIn({ action: 'flush' }),
    'cloud-open': openFromCloud,
    'cloud-setup': cloudSetup,
    'cloud-signout': () => (PE.cloud.configured() ? PE.cloud.signOut() : toast('Not signed in to Microsoft')),
    home: () => showStart(true),
    'close-start': () => showStart(false),
    labels: () => PE.ribbon.setLabels(!PE.ribbon.labels),
    'fit-width': () => setZoom('fit-width'),
    'fit-page': () => setZoom('fit-page'),
    'snap-markup': () => toggleSnap('markup'),
    'snap-drawing': () => toggleSnap('drawing'),
    'repeat-tool': () => {
      state.repeatTool = !state.repeatTool;
      store.set('pe:repeat', state.repeatTool);
      updateToggleButtons();
      toast(state.repeatTool ? 'Repeat tool on — tools stay active for the next markup' : 'Repeat tool off — back to Select after each markup');
    },
    'toggle-left': () => setPanel('left', !panelOpen('left'), true),
    'toggle-right': () => setPanel('right', !panelOpen('right'), true),
    'view-mode': () => setViewMode(state.viewMode === 'single' ? 'continuous' : 'single'),
    'prev-page': () => goToPage(Math.max(0, state.current - 1)),
    'next-page': () => goToPage(Math.min(state.pages.length - 1, state.current + 1)),
    'reload-markups': async () => {
      if (!state.doc) return toast('Open a PDF first');
      if (!confirm('Reload the markups saved in this PDF, exactly as they were drawn (for example in Bluebeam)?\n\nChanges made in PDFSmith since you opened it — and markups added here — will be discarded.')) return;
      const handle = state.fileHandle;
      clearTimeout(saveTimer);
      saveTimer = null;
      await persisting;
      await docStore.del(state.docKey);
      state.dirty = false;
      const ok = await openBytes(state.origBytes || state.bytes, state.fileName, { keepPage: state.current });
      if (ok) {
        state.fileHandle = handle;
        updateTitle();
      }
    },
    'to-dimension': () => {
      const a = selected();
      if (!a || a.type !== 'length') return;
      pushUndo();
      toDimension(a);
      changed([a.page]);
      openInlineEditor(a, false);
    },
    'lengths-to-dimensions': () => {
      const list = state.annots.filter((a) => a.type === 'length');
      if (!list.length) return toast('There are no length measurements to convert');
      if (!confirm(`Turn ${list.length} length measurement${list.length > 1 ? 's' : ''} into dimension${list.length > 1 ? 's' : ''} with no value? You can then tap each one to type a value.`)) return;
      pushUndo();
      list.forEach(toDimension);
      changed();
      toast(`Converted ${list.length} — tap a dimension twice to type its value (Undo reverts)`, 5000);
    },
    fingers: () => {
      const order = ['auto', 'scroll', 'draw'];
      state.fingerMode = order[(order.indexOf(state.fingerMode) + 1) % order.length];
      store.set('pe:fingers', state.fingerMode);
      updateFingerMenu();
      toast(FINGER_LABELS[state.fingerMode]);
    },
    'clear-cutouts': () => {
      const a = selected();
      if (!a || !a.holes) return;
      pushUndo();
      delete a.holes;
      changed([a.page]);
    },
    duplicate: () => duplicateSelected(),
    copy: () => copySelection(),
    'number-them': () => numberThem(),
    paste: () => pasteClipboard(),
    'to-chest': () => saveToChest(true),
    'save-chest': () => saveToChest(false),
    shortcuts: showShortcuts,
    'toggle-markups': () => {
      $('#markups').classList.toggle('collapsed');
      updateToggleButtons();
    },
    theme: () => {
      const root = document.documentElement;
      const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
      root.dataset.theme = dark ? 'light' : 'dark';
      store.set('pe:theme', root.dataset.theme);
      updateToggleButtons();
    },
    author: async () => {
      const r = await dialog({ title: 'Author name', fields: [{ name: 'n', label: 'Shown on new markups and stamps', value: state.author }] });
      if (r && r.n.trim()) {
        state.author = r.n.trim();
        store.set('pe:author', state.author);
      }
    },
    'clear-markups': () => {
      const n = state.annots.filter((a) => listed(a) && !a.locked).length;
      const held = state.annots.filter((a) => listed(a) && a.locked).length;
      if (!n) return held ? lockedNote(held) : undefined;
      if (!confirm(`Delete all ${n} markups?${state.annots.length > n ? ` (${held ? `Locked markups${state.annots.length > n + held ? ', spaces and viewports' : ''}` : 'Spaces and viewports'} stay.)` : ''}`)) return;
      pushUndo();
      state.annots = state.annots.filter((a) => !listed(a) || a.locked);
      state.sel = null;
      state.multi = null;
      changed();
    },
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-action]');
    const menuBtn = e.target.closest('[data-menu]');
    if (menuBtn) {
      const m = $('#menu-' + menuBtn.dataset.menu);
      m.hidden = !m.hidden;
      return;
    }
    $$('.menu').forEach((m) => (m.hidden = true));
    const os = e.target.closest('[data-outbox-share]');
    if (os) {
      if ($('#dlg').open) $('#dlg').close();
      return shareOutboxItem(os.dataset.outboxShare);
    }
    if (e.target.closest('[data-outbox-upload]')) {
      $('#dlg').close();
      return navigator.onLine ? flushOutbox() : toast("You're offline — it stays saved on this device; tap Upload now once you're connected", 5000);
    }
    const od = e.target.closest('[data-outbox-discard]');
    if (od) {
      if (!confirm('Discard this waiting save? Your markups stay in PDFSmith; only this saved copy is thrown away.')) return;
      $('#dlg').close();
      return outbox.remove(od.dataset.outboxDiscard).then(refreshOutboxUI).then(renderProjects);
    }
    const po = e.target.closest('[data-proj-open]');
    if (po) return openProject(po.dataset.projOpen);
    const pr = e.target.closest('[data-proj-remove]');
    if (pr) return removeProject(pr.dataset.projRemove);
    if (b && ACTIONS[b.dataset.action]) {
      // these change the selected markup: not while it's locked
      if (LOCK_GUARDED.has(b.dataset.action) && isLocked(selected())) return lockedNote();
      ACTIONS[b.dataset.action]();
    }
    const tb = e.target.closest('[data-tool], [data-tool-btn]');
    if (tb) {
      setTool(tb.dataset.tool || tb.dataset.toolBtn);
      if ((tb.dataset.tool || tb.dataset.toolBtn) === 'stamp' && state.doc) openStampPicker('tool'); // which stamp
    }
  });

  $('#file-input').addEventListener('change', (e) => {
    openFile(e.target.files[0]);
    e.target.value = '';
  });
  $('#append-input').addEventListener('change', (e) => {
    if (e.target.files[0]) appendPdf(e.target.files[0]);
    e.target.value = '';
  });
  $('#tools-input').addEventListener('change', (e) => {
    if (e.target.files[0]) importToolSets(e.target.files[0]);
    e.target.value = '';
  });
  $('#json-input').addEventListener('change', (e) => {
    if (e.target.files[0]) importJSON(e.target.files[0]);
    e.target.value = '';
  });
  $('#photo-input').addEventListener('change', (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    addPicked(files, photoTarget, true);
  });
  $('#attach-input').addEventListener('change', (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    addPicked(files, photoTarget, false);
  });
  document.addEventListener('change', (e) => {
    if (!e.target.matches('.zoom-select') || e.target.value === 'custom') return;
    setZoom(e.target.value.startsWith('fit') ? e.target.value : +e.target.value);
  });
  $('#page-input').addEventListener('change', (e) => goToPage(Math.max(0, Math.min(state.pages.length - 1, (+e.target.value || 1) - 1))));

  // drag & drop
  const hint = $('#drop-hint');
  const dropZone = $('.viewer-wrap');
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    hint.classList.add('dragging');
  });
  dropZone.addEventListener('dragleave', () => hint.classList.remove('dragging'));
  dropZone.addEventListener('drop', async (e) => {
    e.preventDefault();
    hint.classList.remove('dragging');
    const files = [...e.dataTransfer.files];
    const k = files.findIndex((x) => /\.pdf$/i.test(x.name) || x.type === 'application/pdf');
    if (k < 0) return;
    const items = [...e.dataTransfer.items].filter((i) => i.kind === 'file');
    const hp = items[k] && items[k].getAsFileSystemHandle ? items[k].getAsFileSystemHandle().catch(() => null) : null;
    const handle = hp ? await hp : null;
    openFile(files[k], handle && handle.kind === 'file' ? handle : null);
  });

  let fitRaf = 0;
  let refitPending = false;
  new ResizeObserver(() => {
    if (fitRaf) return;
    fitRaf = requestAnimationFrame(() => {
      fitRaf = 0;
      if (state.drag) {
        refitPending = true;
        return;
      }
      if (state.zoomMode && state.pages.length) setZoom(state.zoomMode, null, true);
    });
  }).observe(viewer);
  // small screens: tapping the drawing closes a panel that slid over it
  viewer.addEventListener('pointerdown', () => {
    if (!narrow()) return;
    if (panelOpen('left')) setPanel('left', false);
    if (panelOpen('right')) setPanel('right', false);
  }, { capture: true });
  window.addEventListener('beforeunload', (e) => {
    if (state.dirty && state.annots.length) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  /* ---------------- keyboard ---------------- */
  const KEY_TOOLS = {
    v: 'select', h: 'pan', p: 'pen', i: 'highlight', l: 'line', a: 'arrow', r: 'rect', e: 'ellipse', c: 'cloud',
    n: 'polyline', g: 'polygon', t: 'text', q: 'callout', s: 'stamp', k: 'calibrate', m: 'length', o: 'count',
    'shift+c': 'polycloud', 'shift+m': 'polylength', 'shift+a': 'perimeter', 'shift+r': 'area',
    'shift+e': 'arearect', 'shift+v': 'volume', d: 'diameter', u: 'angle', x: 'eraser', 'shift+d': 'dimension', 'shift+p': 'image', 'shift+o': 'punch', 'shift+s': 'space', w: 'write', 'shift+k': 'viewport', 'shift+l': 'legend',
  };

  const inFieldNow = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
  document.addEventListener('keydown', (e) => {
    if (!$('#stamp-studio').hidden || !$('#stamps').hidden) {
      if (e.key === 'Escape' && !$('#dlg').open) {
        e.preventDefault();
        if (!$('#stamp-studio').hidden) closeStudio();
        else closeStampPicker();
      }
      return;
    }
    // the writing pad: Esc closes it, Ctrl+Z takes back a stroke, Ctrl+Enter places it; no tool keys meanwhile
    // (with Completion, a photo or a dialog over it, the keys are theirs)
    if (padInFront()) {
      const k = e.key.toLowerCase(), m = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape') {
        e.preventDefault();
        return closePad();
      }
      if (m && e.key === 'Enter') {
        e.preventDefault();
        return placePad();
      }
      if (m && k === 'z' && HW.mode === 'ink') {
        e.preventDefault();
        return padUndo();
      }
      if (e.key === 'Enter' && !m && HW.mode === 'ink' && !inFieldNow()) {
        e.preventDefault();
        return padNextLine();
      }
      return;
    }
    const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || $('#dlg').open;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (!$('#photo-editor').hidden && !$('#dlg').open) {
      if (e.key === 'Escape') return closePhotoEditor();
      if (mod && key === 'z') {
        e.preventDefault();
        return photoEditorUndo();
      }
      return;
    }
    if (!$('#sheet-report').hidden && !$('#dlg').open) {
      if (e.key === 'Escape') {
        e.preventDefault();
        return closeSheetReport();
      }
      return;
    }
    if (!$('#schedules').hidden && !$('#dlg').open) {
      // the Schedules window: Esc leaves a box (then closes it), Undo / Redo outside the boxes
      if (e.key === 'Escape') {
        const ae = document.activeElement;
        e.preventDefault();
        if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.closest('#schedules')) return ae.blur();
        return closeSchedules();
      }
      if (mod && (key === 'z' || key === 'y') && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
        e.preventDefault();
        return key === 'y' || e.shiftKey ? redo() : undo();
      }
      return;
    }
    if (e.key === 'Escape' && tagCard.hit) return hideTagCard();
    if (e.key === 'Escape' && state.pickSchedule) return cancelReadSchedule();
    if (!$('#as-review').hidden && !$('#dlg').open) {
      if (e.key === 'Escape') {
        e.preventDefault();
        return cancelReview();
      }
      return; // the review has the keys (typing in it)
    }
    if (!$('#compare').hidden && !$('#dlg').open) {
      if (e.key === 'Escape') return closeCompare();
      const v = { ArrowLeft: '-1,0', ArrowRight: '1,0', ArrowUp: '0,-1', ArrowDown: '0,1' }[e.key];
      if (v && cmp.a) {
        e.preventDefault();
        const [dx, dy] = v.split(',').map(Number), step = +$('#cmp-step').value * cmp.s * (e.shiftKey ? 5 : 1);
        cmp.off = [cmp.off[0] + dx * step, cmp.off[1] + dy * step];
        composeCompare();
      }
      return;
    }
    if (!$('#print-preview').hidden && !$('#dlg').open) {
      if (e.key === 'Escape') return closePreview();
      if (!mod) return;
    }
    if (!$('#completion').hidden && !$('#dlg').open) {
      if (e.key === 'Escape') {
        const ae = document.activeElement;
        if (ae && ae !== $('#cm-filter') && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.closest('#completion')) return ae.blur();
        if (ae === $('#cm-filter') && cm.filter) return;
        if (cm.drawer) {
          cm.drawer = null;
          return renderCompletion();
        }
        return closeCompletion(false);
      }
      if (mod && (key === 'z' || key === 'y') && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
        e.preventDefault();
        return key === 'y' || e.shiftKey ? redo() : undo();
      }
      if (!mod) return;
    }
    if (!$('#photo-viewer').hidden && !$('#dlg').open) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && document.activeElement.closest('#photo-viewer')) {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
      }
      if (e.key === 'Escape') return closeViewer();
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        return viewerStep(e.key === 'ArrowRight' ? 1 : -1);
      }
      if (!mod) return; // the drawing behind doesn't get keys while a photo is open
    }
    if (mod && key === 'o') { e.preventDefault(); return pickAndOpen(); }
    if (mod && key === 's') { e.preventDefault(); return e.shiftKey ? saveAs() : save(); }
    if (inField) return;
    // back to where you were before following a link (Alt+←, or Cmd+[ on a Mac)
    if (((e.altKey && e.key === 'ArrowLeft') || (mod && e.key === '[')) && viewHistory.length) {
      e.preventDefault();
      return goBack();
    }
    if (mod) {
      if (key === 'z' && !e.shiftKey) { e.preventDefault(); return undo(); }
      if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); return redo(); }
      if (key === 'd') { e.preventDefault(); return duplicateSelected(); }
      if (key === 'a' && state.pages.length) {
        e.preventDefault();
        const inList = document.activeElement && document.activeElement.closest && document.activeElement.closest('#markups');
        return inList ? selectListed() : selectAllOnPage(state.current);
      }
      if (key === 'c' && selection().length) return copySelection();
      if (key === 'v' && state.clipboard) {
        e.preventDefault();
        return pasteClipboard();
      }
      if (key === '=' || key === '+') { e.preventDefault(); return zoomBy(1.25); }
      if (key === '-') { e.preventDefault(); return zoomBy(0.8); }
      if (key === '0') { e.preventDefault(); return setZoom('fit-width'); }
      // Ctrl+← / → (⌘ on a Mac): the previous / next page, in either view (not while printing or checking off)
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.altKey && !e.shiftKey && state.pages.length && !state.draft && $('#print-preview').hidden && $('#completion').hidden) {
        e.preventDefault();
        return goToPage(Math.max(0, Math.min(state.pages.length - 1, state.current + (e.key === 'ArrowRight' ? 1 : -1))));
      }
      return;
    }
    if (e.key === ' ' && !e.repeat) {
      e.preventDefault();
      state.spaceDown = true;
      viewer.classList.add('tool-pan');
      return;
    }
    if (e.key === 'Escape' && state.doc && !$('#drop-hint').hidden) return showStart(false);
    if (e.key === 'Escape') {
      if (state.pickRoom) return cancelPickRoom();
      if (state.draft) return cancelDraft();
      if (state.sel || hasMulti()) return select(null);
      return setTool('select');
    }
    if (e.key === 'Enter' && state.draft) { e.preventDefault(); return finishDraft(); }
    if (e.key === 'Backspace' && state.draft && MULTI_TOOLS.has(state.draft.type)) {
      e.preventDefault();
      return undoDraftPoint();
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && (state.sel || hasMulti())) {
      e.preventDefault();
      const a = selected();
      // with a corner picked: remove that corner, not the whole markup
      if (a && state.activeVertex && state.activeVertex.id === a.id && VERTEX_TYPES.has(a.type)) return removeVertex(a, state.activeVertex.k);
      return deleteSelected();
    }
    if (e.key.startsWith('Arrow') && (state.sel || hasMulti())) {
      e.preventDefault();
      const s = e.shiftKey ? 10 : 1;
      const v = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
      return nudge(v[0], v[1]);
    }
    if (state.viewMode === 'single' && !state.draft && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      return goToPage(Math.max(0, Math.min(state.pages.length - 1, state.current + (e.key === 'ArrowRight' ? 1 : -1))));
    }
    if (e.key === 'Home' && state.pages.length) { e.preventDefault(); return goToPage(0); }
    if (e.key === 'End' && state.pages.length) { e.preventDefault(); return goToPage(state.pages.length - 1); }
    if (e.key === '[') { e.preventDefault(); return ACTIONS['toggle-left'](); }
    if (e.key === ']') { e.preventDefault(); return ACTIONS['toggle-right'](); }
    if (e.key === 'PageDown') { e.preventDefault(); return goToPage(Math.min(state.pages.length - 1, state.current + 1)); }
    if (e.key === 'PageUp') { e.preventDefault(); return goToPage(Math.max(0, state.current - 1)); }
    const combo = (e.shiftKey ? 'shift+' : '') + key;
    if (KEY_TOOLS[combo] && !e.altKey) {
      e.preventDefault();
      setTool(KEY_TOOLS[combo]);
      if (KEY_TOOLS[combo] === 'stamp' && state.doc) openStampPicker('tool');
    }
  });
  document.addEventListener('keyup', (e) => {
    if (e.key === ' ') {
      state.spaceDown = false;
      viewer.classList.toggle('tool-pan', state.tool === 'pan');
    }
  });

  /* ---------------- init ---------------- */
  const theme = store.get('pe:theme', null);
  if (theme) document.documentElement.dataset.theme = theme;
  PE.ribbon.onBuild = () => {
    $$('.tool').forEach((b) => b.classList.toggle('active', b.dataset.tool === state.tool));
    updateUndoButtons();
    updateToggleButtons();
    updateViewModeButtons();
    updateZoomUI();
  };
  PE.ribbon.init();
  PE.icons.hydrate();
  if (narrow()) {
    setPanel('left', false);
    setPanel('right', false);
  } else {
    setPanel('left', panelPrefs.left !== false);
    setPanel('right', panelPrefs.right !== false);
  }
  setViewMode(store.get('pe:viewMode', 'continuous'), true);
  renderChest();
  renderProjects();
  PE.cloud.resume().then(async (p) => {
    if (!p) return;
    if (p.action === 'error') return toast(`Microsoft sign-in didn't finish: ${p.message}`, 8000);
    if (p.projectId) {
      await openProject(p.projectId);
      if (p.action === 'save' && state.cloud) saveToCloud();
      return;
    }
    if (p.action === 'flush') return flushOutbox();
    if (p.action === 'browse') openFromCloud();
  });
  updateNetUI();
  // saves waiting for the shared drive go when you tap Upload now — not at start, not back online, not by themselves
  refreshOutboxUI();
  window.addEventListener('online', () => {
    updateNetUI();
    outboxSnoozed = false;
    refreshOutboxUI().then((items) => toast((items || []).some((i) => i.kind === 'cloud') ? 'Back online — your waiting save stays on this device until you tap Upload now' : 'Back online', 4000));
  });
  window.addEventListener('offline', () => {
    updateNetUI();
    refreshOutboxUI();
    toast("You're offline — keep working: your changes are kept on this device. You save to the shared drive when you choose.", 5000);
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && outboxCount && refreshOutboxUI());
  // leaving the app (another app, the Home screen, closing it): this drawing's last changes kept on the device now
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && saveTimer && persistNow());
  window.addEventListener('pagehide', () => saveTimer && persistNow());
  // and the browser asked to keep this device's work (not cleared to make room for other sites)
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then((on) => on || navigator.storage.persist()).catch(() => {});
  } catch (e) { /* not in this browser */ }
  updateFingerMenu();
  refreshAll();
  updateTitle();
  setTool('select');
  setTimeout(() => cleanMedia().catch(() => {}), 8000);

  // Installable app + offline support (only when served from a website, not file:// or the desktop shell)
  let installPrompt = null;
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker
      .register('sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        const check = () => reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
        setInterval(check, 30 * 60 * 1000);
      })
      .catch((e) => console.warn('Offline support unavailable', e));
    // a new version took over: reload right away if nothing is open, otherwise offer it
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      if (!state.doc) {
        reloading = true;
        location.reload();
      } else $('#update-bar').hidden = false;
    });
  }
  ACTIONS['reload-app'] = () => {
    if (state.dirty && state.annots.length && !confirm('Reload PDFSmith now? Your markups are kept in this browser, but unsaved changes are not in the PDF yet.')) return;
    location.reload();
  };
  $('#app-version').textContent = `PDFSmith version ${APP_VERSION}`;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    $('#install-btn').hidden = false;
  });
  window.addEventListener('appinstalled', () => {
    $('#install-btn').hidden = true;
    toast('Installed — find PDFSmith in your apps');
  });
  ACTIONS.install = async () => {
    if (!installPrompt) return toast('Use your browser menu → "Install app" (Chrome or Edge)');
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    $('#install-btn').hidden = true;
  };

  // expose for debugging / automation
  PE.app = { state, docSaved: () => docStore.get(state.docKey), keepNow: () => persistNow(), flushOutbox, showOutbox, openFromCloud, openBytes, openFile, save, saveAs, savePdf, buildPdf, sampleDrawing, setTool, setZoom, goToPage, exportCSV, exportExcel, activatePreset, select, selectMany, multiSel, flattenMarkups, unflattenOps, mediaStore, openCompletion, trackItems, activateTab, autoSheets, findSheets, pageWords, linkAt, followLink, goBack, titleCase, sheetNoOf, openSheetReport, sheetReportData, sheetGroups, floorOf, disciplineOf, schedules: { list: () => state.schedules, read: readScheduleIn, readTable: readTableAt, tagAt, open: openSchedules, startRead: startReadSchedule, kinds: SCHED_KINDS, tables: (id) => tablesOf(schedById(id)).map((t) => t.id) }, stamps: { list: allStamps, mine: () => myStamps, use: useStamp, current: currentStamp, standard: STD_STAMPS } };
})();
