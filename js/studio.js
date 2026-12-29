/* PDFSmith — Scheduling Studio: who gets work when. Buildings with their apartments (or any space) on a board by floor, the
 * days and times that are open, and a record of every change with its reason. Access comes from the building's super.
 * The files (Excel in and out, the printed pages) are js/studio-files.js; where it's kept and opened from, js/app.js.
 * A schedule: { id, name, phases: [{ id, name }], buildings: [{ id, name, super, phone }], days: [{ d, t: [[time, how many]] }],
 *   places: [{ id, b, n, f, ph: [], note, key, st: { phase: { s, d, t, e, u, by } } }],
 *   log: [{ id, at, who, p, ph, a, z, why, note, text }], scopes, okBy (and on a place sc): its checklist, js/studio-scopes.js }
 * (d: the day, e: the last day if it's several; t: from, u: until; by: who gave access; key: its space on the drawing.)
 * It follows the drawing it's kept with (follow, below): a place's on is its outline there, from what it was called there when
 * last looked at, dwg that it came from there. The schedule's dwg: every apartment on the drawing goes in it (0: only in the
 * buildings it has); off: the ones taken off it, not to come back; plain: just the drawing's apartments, nothing entered yet. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const uid = () => Math.random().toString(36).slice(2, 10), icon = (n) => (PE.icons ? PE.icons.html(n) : '');
  const ST = { '': 'Not scheduled', asked: 'Asked super', sched: 'Scheduled', going: 'Ongoing', done: 'Complete', problem: 'Problem' }, ORDER = ['', 'asked', 'sched', 'going', 'done', 'problem'];
  const WHY = ['Tenant asked to change', 'No one home', 'Super couldn’t get access', 'Tenant refused', 'Material not in', 'Crew not available', 'Previous one ran long', 'Weather', 'Other'];
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  /* ---------- days and times ---------- */
  const day = (d) => { const [y, m, n] = d.split('-').map(Number); return new Date(y, m - 1, n); };
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const plus = (d, n) => { const x = day(d); x.setDate(x.getDate() + n); return iso(x); };
  const sayDay = (d, year) => day(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
  const sayTime = (t) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}\u00a0${h < 12 ? 'AM' : 'PM'}`; };
  const when = (x, year) => (!x || !x.d ? '' : `${sayDay(x.d, year)}${x.e && x.e !== x.d ? ` – ${sayDay(x.e, year)}` : ''}${x.t ? ` ·\u00a0${sayTime(x.t)}${x.u ? `–${sayTime(x.u)}` : ''}` : ''}`);
  const KEYS = ['s', 'd', 't', 'e', 'u', 'by'], same = (a, b) => KEYS.every((k) => (a[k] || '') === (b[k] || ''));
  const tidy = (x) => { const o = {}; for (const k of KEYS) if (x[k]) o[k] = x[k]; o.s = x.s || ''; if (!o.d) for (const k of ['t', 'e', 'u']) delete o[k]; if (o.e && o.e <= o.d) delete o.e; return o; };
  /** A change that wants its reason: moved, taken off, back from complete, or a problem. */
  const wantsWhy = (a, z) => (a.d && ['d', 't', 'e'].some((k) => (a[k] || '') !== (z[k] || ''))) || (a.s === 'done' && z.s !== 'done') || (z.s === 'problem' && a.s !== 'problem');

  /** One read from a file, made whole: nothing missing, nothing that isn't text where text goes. */
  function norm(j) {
    if (!j || typeof j !== 'object' || !j.id) return null;
    const l = (x) => (Array.isArray(x) ? x.filter((q) => q && typeof q === 'object') : []), s = (x) => (x == null ? '' : String(x)), D = /^\d{4}-\d\d-\d\d$/, T = /^\d\d:\d\d$/;
    const st = (x) => tidy({ s: ST[x && x.s] ? x.s : '', d: x && D.test(x.d) ? x.d : '', e: x && D.test(x.e) ? x.e : '', t: x && T.test(x.t) ? x.t : '', u: x && T.test(x.u) ? x.u : '', by: s(x && x.by) });
    const O = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), tick = (k, x) => (x && x.at ? { [k]: { at: s(x.at), by: s(x.by) } } : {});
    const sc = (o) => { const m = Object.entries(O(o)).map(([k, x]) => [k, { ...tick('done', O(x).done), ...tick('ok', O(x).ok), ...Object.fromEntries(['n', 'tr', 'w'].filter((q) => O(x)[q]).map((q) => [q, s(x[q])])) }]).filter(([, x]) => x.done || x.ok); return m.length ? { sc: Object.fromEntries(m) } : {}; };
    const scopes = l(j.scopes).filter((x) => x.id && x.name).map((x) => ({ id: s(x.id), name: s(x.name), trade: s(x.trade), ...(x.work ? { work: s(x.work) } : {}), ...(x.in ? { in: Object.fromEntries(Object.keys(O(x.in)).map((k) => [k, 1])) } : {}) }));
    const phases = l(j.phases).filter((h) => h.id).map((h) => ({ id: s(h.id), name: s(h.name) }));
    const buildings = l(j.buildings).filter((b) => b.id).map((b) => ({ id: s(b.id), name: s(b.name), ...(b.super ? { super: s(b.super) } : {}), ...(b.phone ? { phone: s(b.phone) } : {}), ...(b.dwg ? { dwg: 1 } : {}) })), has = new Set(buildings.map((b) => b.id));
    for (const p of l(j.places)) if (p.id && p.b && !has.has(s(p.b))) { has.add(s(p.b)); buildings.push({ id: s(p.b), name: 'Building' }); } // (taken off on one device, a place in it changed on the other: kept)
    return {
      id: s(j.id), name: s(j.name) || 'Schedule', ...(j.project ? { project: s(j.project) } : {}), ...(scopes.length ? { scopes } : {}), ...(j.okBy ? { okBy: s(j.okBy) } : {}), ...(j.dwg != null ? { dwg: j.dwg ? 1 : 0 } : {}), ...(j.off && Object.keys(O(j.off)).length ? { off: Object.fromEntries(Object.keys(j.off).map((k) => [k, 1])) } : {}), phases: phases.length ? phases : [{ id: 'p1', name: 'Phase 1' }], buildings,
      days: l(j.days).filter((q) => D.test(q.d) && Array.isArray(q.t)).map((q) => ({ d: q.d, t: q.t.filter((t) => Array.isArray(t) && T.test(t[0])).map((t) => [t[0], Math.max(1, +t[1] || 1)]) })).sort((a, b) => (a.d < b.d ? -1 : 1)),
      places: l(j.places).filter((p) => p.id && p.b).map((p) => ({ id: s(p.id), b: s(p.b), n: s(p.n), f: s(p.f), ph: (Array.isArray(p.ph) ? p.ph : []).map(s).filter(Boolean), note: s(p.note), ...(p.key ? { key: s(p.key) } : {}), ...(p.on ? { on: s(p.on) } : {}), ...(p.from && typeof p.from === 'object' ? { from: { b: s(p.from.b), n: s(p.from.n), f: s(p.from.f) } } : {}), ...(p.dwg ? { dwg: 1 } : {}), ...sc(p.sc), st: Object.fromEntries(Object.entries(p.st || {}).map(([k, x]) => [k, st(x)])) })),
      log: l(j.log).filter((g) => g.id && g.at).map((g) => ({ id: s(g.id), at: s(g.at), who: s(g.who), ...(g.p ? { p: s(g.p) } : {}), ...(g.ph ? { ph: s(g.ph) } : {}), ...(g.text ? { text: s(g.text) } : { a: st(g.a), z: st(g.z) }), ...(g.n ? { n: s(g.n) } : {}), why: s(g.why), note: s(g.note) })).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)),
    };
  }

  /* ---------- following the drawing ---------- */
  const low = (...t) => t.map((x) => String(x == null ? '' : x).trim().toLowerCase()).join('|');
  /** An id made of its name: the same apartment brought in on the tablet and on the PC is one place. */
  const tag = (t) => { let a = 5381, b = 52711; for (let i = 0; i < t.length; i++) { a = Math.imul(a, 33) ^ t.charCodeAt(i); b = Math.imul(b, 31) ^ t.charCodeAt(i); } return `d${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; };
  /** Nothing entered for it. */
  const blank = (job, p) => !p.ph.length && !p.note && !p.sc && !Object.values(p.st || {}).some((x) => x && (x.s || x.d)) && !job.log.some((g) => g.p === p.id);
  /** The schedule put as the drawing is now. l: its apartments, [{ b, n, f, key, ids }] (ids: their outlines). One that's
   *  renamed there is renamed here (unless you've called it something else here), a new one comes in, and one that's gone goes if
   *  nothing was entered for it. → { added, tied, changed } */
  function follow(job, l) {
    const was = JSON.stringify([job.places, job.buildings, job.dwg]), off = job.off || {}, got = new Map(), used = new Set();
    const by = (f) => { const m = new Map(); for (const p of job.places) { const k = f(p); if (k && !m.has(k)) m.set(k, p); } return m; }, called_ = new Map(job.buildings.map((b) => [b.id, b.name]));
    if (job.dwg == null) job.dwg = job.places.length && job.places.filter((p) => p.key).length * 2 >= job.places.length ? 1 : 0;
    // which is which: by its outline, else by where it is, else by its name
    const on = by((p) => p.on), key = by((p) => p.key), name = by((p) => low(called_.get(p.b), p.n));
    for (const find of [(x) => x.ids.map((i) => on.get(i)).find((p) => p && !used.has(p)), (x) => key.get(x.key), (x) => name.get(low(x.b, x.n))]) for (const x of l) { const p = !got.has(x) && find(x); if (p && !used.has(p)) { got.set(x, p); used.add(p); } }
    // the buildings: which of these each one on the drawing is; one renamed there
    const home = new Map();
    for (const [x, p] of got) if ((!p.from || low(p.from.b) === low(x.b)) && !home.has(low(x.b))) home.set(low(x.b), p.b);
    for (const b of job.buildings) {
      const m = [...got].filter(([, p]) => p.b === b.id && p.from), to = m.length ? low(m[0][0].b) : '';
      if (to && !home.has(to) && m.every(([x, p]) => low(x.b) === to && low(p.from.b) !== to && low(p.from.b) === low(b.name))) { b.name = m[0][0].b; home.set(to, b.id); }
    }
    const make = (n) => {
      const k = low(n), id = tag(`b|${k}`);
      if (!home.has(k)) {
        let b = job.buildings.find((q) => low(q.name) === k);
        if (!b) job.buildings.push((b = { id: job.buildings.some((q) => q.id === id) ? uid() : id, name: n, dwg: 1 }));
        home.set(k, b.id);
      }
      return home.get(k);
    };
    const tie = (p, x) => Object.assign(p, { key: x.key, on: x.ids.includes(p.on) ? p.on : x.ids[0], from: { b: x.b, n: x.n, f: x.f } });
    for (const [x, p] of got) {
      const f = p.from;
      if (f && low(f.b) !== low(x.b)) p.b = make(x.b);
      if (f && f.n !== x.n && p.n === f.n) p.n = x.n;
      if (f && f.f !== x.f && p.f === f.f) p.f = x.f;
      tie(p, x);
    }
    const all = (b) => { const its = l.filter((x) => low(x.b) === low(b)), n = its.filter((x) => got.has(x)).length; return !!job.dwg || (n > 0 && n * 2 >= its.length); };
    const news = l.filter((x) => !got.has(x) && !x.ids.some((i) => off[i]) && !off[low(x.b, x.n)] && !off[`b|${low(x.b)}`] && all(x.b));
    job.places = job.places.filter((p) => !p.dwg || used.has(p) || !blank(job, p));
    for (const x of news) { const id = tag(`p|${low(x.b, x.n)}`); job.places.push(tie({ id: job.places.some((p) => p.id === id) ? uid() : id, b: make(x.b), n: x.n, f: x.f, ph: [], note: '', dwg: 1, st: {} }, x)); }
    job.places = sorted(job.places);
    job.buildings = job.buildings.filter((b) => !b.dwg || b.super || b.phone || job.places.some((p) => p.b === b.id));
    return { added: news, tied: got.size, changed: JSON.stringify([job.places, job.buildings, job.dwg]) !== was };
  }

  /** What a schedule's files are called: 2026.12.28 - 45 Oak - Window Replacement Schedule. o: { day, project, place } */
  function called(job, o = {}) {
    const project = (o.project || job.project || '').trim(), small = /^(a|an|and|at|by|for|in|of|on|or|the|to|with)$/;
    let work = job.name.trim();
    if (project && work.toLowerCase().startsWith(project.toLowerCase()) && !/^[a-z0-9]/i.test(work.slice(project.length))) work = work.slice(project.length).replace(/^[\s\-–·,:]+/, '');
    work = work.replace(/[\s\-–]*\bschedule$/i, '').split(/\s+/).filter(Boolean).map((w, i) => (i && small.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ');
    return [(o.day || '').replace(/-/g, '.'), project, work ? `${work} Schedule` : 'Schedule', o.place].filter(Boolean).join(' - ');
  }

  /* ---------- one schedule, read ---------- */
  const stOf = (p, ph) => (p.st && p.st[ph]) || { s: '' };
  /** An apartment's letter (its column on the board): 3B is B. */
  const letter = (p) => { const m = /^(\d+)\s*-?\s*([A-Z]{1,2})$/i.exec(p.n.trim()); return m && m[1] === p.f ? m[2].toUpperCase() : ''; };
  /** A building's floors, from the lowest, each with its places in their columns (as on the sheet it came from). */
  function rows(job, b) {
    const l = job.places.filter((p) => p.b === b), floors = [...new Set(l.map((p) => p.f))], letters = [...new Set(l.map(letter).filter(Boolean))].sort((x, y) => x.length - y.length || (x < y ? -1 : 1));
    const lined = letters.length && letters.length <= 14, out = floors.map((f) => {
      const on = l.filter((p) => p.f === f), used = new Set(), at = new Map();
      if (lined) for (const p of on) { const i = letters.indexOf(letter(p)); if (i >= 0 && !used.has(i)) { used.add(i); at.set(p, i); } }
      for (const p of on) if (!at.has(p)) { let i = 0; while (used.has(i)) i++; used.add(i); at.set(p, i); }
      return { f, cells: on.map((p) => ({ p, col: at.get(p) })).sort((a, z) => a.col - z.col) };
    });
    return { floors: out, cols: Math.max(1, ...out.flatMap((r) => r.cells.map((c) => c.col + 1))) };
  }
  const sayFloor = (f) => (/^\d+$/.test(f) ? `Floor ${f}` : f || 'Other');

  class Studio {
    /** data: { list: [schedules] }, kept by the host (host.save after each change). */
    constructor(root, data, host = {}) {
      Object.assign(this, { root, data, host, tab: 'board', sel: new Set(), many: false, only: null, draft: null, hand: null, card: null, find: '', side: 'day', month: '', span: false, tr: '' });
      root.classList.add('sd');
      const on = (n, f) => root.addEventListener(n, f);
      on('click', (e) => this.tap(e));
      on('input', (e) => this.typed(e));
      // (a box left by tapping a button: what it redraws waits for that tap to land, or the button would be gone from under it)
      let down = false, t = 0;
      const wait = [], rest = () => { down = false; clearTimeout(t); for (const f of wait.splice(0)) f(); };
      this.later = (f) => { const n = this.drew; wait.push(() => n === this.drew && f()); };
      root.addEventListener('pointerdown', () => { down = true; clearTimeout(t); }, true);
      window.addEventListener('pointerup', () => { clearTimeout(t); t = setTimeout(rest, 400); });
      window.addEventListener('pointercancel', rest);
      window.addEventListener('click', rest);
      on('change', (e) => { this.hold = down; this.typed(e, true); this.hold = false; });
      this.drag();
      this.use(data.open || (data.list[0] && data.list[0].id));
    }
    /** The drawing it's kept with, as it is now. With no schedule yet: a board of all its apartments (not kept till something's
     *  entered in it). */
    sync() {
      const h = this.host, l = h.linked && h.linked() ? h.spaces() : [];
      if (!l.length) return;
      const real = this.data.list.filter((j) => !j.plain), news = [];
      if (!real.length) {
        const j = { id: 'set', plain: 1, dwg: 1, name: 'Schedule', phases: this.phasesNew().map((q, i) => ({ ...q, id: `p${i + 1}` })), buildings: [], places: [], days: [], log: [] };
        follow(j, l);
        this.data.list = [j];
        return;
      }
      this.data.list = real;
      let n = 0;
      for (const j of real) { const r = follow(j, l); if (r.changed) n++; news.push(...r.added.filter((x) => !news.includes(x))); }
      if (n && h.save) h.save();
      if (news.length) this.say(`${news.length > 4 ? plural(news.length, 'apartment') : news.map((x) => x.n).join(', ')} added, from the drawing`);
    }
    use(id) {
      this.sync();
      this.job = this.data.list.find((j) => j.id === id) || this.data.list[0] || null;
      this.data.open = this.job && this.job.id;
      this.sel.clear();
      Object.assign(this, { many: false, only: null, draft: null, hand: null, card: null, find: '', last: null, b: this.job && this.job.buildings[0] ? this.job.buildings[0].id : null, ph: this.job ? this.job.phases[0].id : null });
      this.draw();
    }
    /** Nothing half done in it (an apartment open but not changed is fine): what another device changed can go in. */
    idle() { return !this.card && !this.hand && !this.many && !this.root.querySelector('.sd-panel [data-sd="save"]'); }
    /** Changed from outside (another window, another device): the same one on screen, as it is now. */
    again() {
      this.sync();
      const j = this.job && this.data.list.find((x) => x.id === this.job.id);
      if (!j) return this.use(this.data.open);
      if (this.idle()) this.draft = null;
      this.job = j;
      this.last = null;
      if (!j.phases.some((h) => h.id === this.ph)) this.ph = j.phases[0].id;
      if (!j.buildings.some((b) => b.id === this.b)) this.b = j.buildings[0] ? j.buildings[0].id : null;
      for (const id of this.sel) if (!this.place(id)) this.sel.delete(id);
      if (this.hand && !this.place(this.hand)) this.hand = null;
      if (!this.sel.size) this.draft = null;
      this.draw();
    }
    get today() { return this.host.today || iso(new Date()); }
    now() { return this.host.now ? this.host.now() : new Date().toISOString(); }
    get me() { return (this.host.me && this.host.me()) || ''; }
    st(p, ph = this.ph) { return stOf(p, ph); }
    /** Its day went by and nobody said how it went. */
    late(p) { const x = this.st(p); return x.s === 'sched' && !!x.d && (x.e || x.d) < this.today; }
    place(id) { return this.job.places.find((p) => p.id === id); }
    bld(id) { return this.job.buildings.find((b) => b.id === id) || { name: '' }; }
    in(b) { return this.job.places.filter((p) => p.b === b); }
    phase(id = this.ph) { return (this.job.phases.find((h) => h.id === id) || { name: '' }).name; }
    /** Who's in that day at that time (in every phase). */
    booked(d, t) { return this.job.places.flatMap((p) => this.job.phases.filter((h) => { const x = this.st(p, h.id); return x.d === d && (x.t || '') === t && (x.s === 'sched' || x.s === 'going'); }).map((h) => ({ p, ph: h.id }))); }

    /* ---------- changes, each kept in the record ---------- */
    change(ids, z, why, note) {
      const at = this.now(), was = [], add = [];
      for (const id of ids) {
        const p = this.place(id), a = tidy(this.st(p)), to = tidy({ ...a, ...z });
        if (same(a, to)) continue;
        was.push([id, p.st[this.ph]]);
        p.st = { ...p.st, [this.ph]: to };
        add.push({ id: uid(), at, who: this.me, p: id, ph: this.ph, a, z: to, why: why || '', note: note || '' });
      }
      if (add.length) {
        this.job.log.push(...add);
        this.last = { ph: this.ph, was, log: new Set(add.map((g) => g.id)), job: this.job };
        this.keep();
      }
      return add.length;
    }
    /** The one just made, taken back (a slip): nothing left of it in the record either. */
    undo() {
      const l = this.last;
      if (!l || l.job !== this.job) return;
      if (l.undo) l.undo();
      else for (const [id, st] of l.was) { const p = this.place(id); if (p) { const s = { ...p.st }; if (st) s[l.ph] = st; else delete s[l.ph]; p.st = s; } }
      this.job.log = this.job.log.filter((g) => !l.log.has(g.id));
      this.last = this.draft = null;
      this.keep();
      this.draw();
      this.say('Taken back');
    }
    write(text) { this.job.log.push({ id: uid(), at: this.now(), who: this.me, text, why: '', note: '' }); this.last = null; }
    keep() { const j = this.job; if (j && j.plain && this.data.list.includes(j)) { delete j.plain; this.offer = null; } if (this.host.save) this.host.save(); }
    say(m, undo) { if (undo && this.last && this.host.offer) this.host.offer(m, 'Undo', () => this.undo()); else if (this.host.toast) this.host.toast(m); }

    /* ---------- drawing it ---------- */
    draw() {
      if (this.hold) return this.later(() => this.draw());
      this.drew = (this.drew || 0) + 1;
      const { job, tab, root } = this, keep = [...root.querySelectorAll('[data-keep]')].map((e) => [e.dataset.keep, e.scrollTop, e.scrollLeft]);
      const seg = (on, l, k) => l.map(([v, n]) => `<button type="button" data-sd-${k}="${esc(v)}" class="${v === on ? 'on' : ''}">${esc(n)}</button>`).join('');
      const tool = (act, ic, name, title, on, prim) => `<button type="button" class="tbtn${prim ? ' primary' : ''}${on ? ' active' : ''}" data-sd="${act}" title="${title}"><i>${icon(ic)}</i><span>${name}</span></button>`, bar = '<span class="bar" aria-hidden="true"></span>';
      const on = (this.host.on && this.host.on()) || '', of = job && job.plain && this.offer;
      const x = this.host.close ? '<button type="button" class="pv-x" data-sd="close" title="Close (Esc)" aria-label="Close">✕</button>' : '';
      if (!job) root.innerHTML = `<header class="sd-top"><b class="sd-name">Scheduling Studio</b><span class="grow"></span>${x}</header>${this.start()}${this.card ? this.sheet() : ''}`;
      else {
        root.innerHTML = `
        <header class="sd-top">
          <button type="button" class="sd-name" data-sd="jobs" title="Your schedules: another one, a new one, its name"><span><b>${esc([job.project, job.name].filter(Boolean).join(' · '))}</b>${on ? `<small>Linked to ${esc(on)}</small>` : ''}</span><i></i></button>
          <span class="cmp-seg">${seg(tab, [['board', 'Board'], ['days', 'Days'], ['record', 'Record']], 'tab')}</span>
          <span class="grow"></span>${x}
        </header>
        <div class="tstrip" role="toolbar" aria-label="Schedule tools">
          ${tool('ask', 'share', 'Ask the super', 'A message with the apartments you need and the times you have open', false, true)}${bar}
          ${tab === 'board' ? tool('many', 'selectmulti', this.many ? 'Done selecting' : 'Select several', 'Change several apartments at once: tap them, a floor’s name, or a status', this.many) : ''}${tool('open', 'week', 'Open days', 'The days and start times you can offer')}${tool('phases', 'progress', 'Phases', 'A board for each phase of the work')}${bar}
          ${tool('building', 'home', 'Building', 'Its name, and its super')}${tool('places', 'plus', 'Add places', 'Apartments, or any other space')}${bar}
          ${tool('excel', 'excel', 'Excel', 'Make an Excel file of it, or bring one in')}${tool('print', 'printer', 'Print', 'The board, the days and the record, as a PDF')}
        </div>
        ${of ? `<div class="sd-offer"><span><b>${esc(of.name)}</b> has ${of.n === 1 ? 'one' : of.n} of these apartments already, with their dates.</span><button type="button" class="btn primary" data-sd="take">Use it for this set</button><button type="button" class="pv-x" data-sd="leave" title="No, start with this one" aria-label="No, start with this one">✕</button></div>` : ''}
        ${job.phases.length > 1 ? `<div class="sd-phases"><span>Phase</span><span class="cmp-seg">${seg(this.ph, job.phases.map((h) => [h.id, h.name]), 'ph')}</span></div>` : ''}
        ${tab === 'record' || !job.buildings.length ? '' : `<nav class="sd-blds" data-keep="blds">${job.buildings.map((b) => { const l = this.in(b.id), n = l.filter((p) => this.st(p).s === 'done').length; return `<button type="button" data-sd-b="${b.id}" class="${b.id === this.b ? 'on' : ''}"><b>${esc(b.name)}</b><span>${n} of ${l.length} done</span><i style="--n:${l.length ? n / l.length : 0}"></i></button>`; }).join('')}</nav>`}
        <div class="sd-body">${tab === 'board' ? this.board() : tab === 'days' ? this.week() : this.record()}${this.panel()}</div>
        ${this.hand ? this.held() : ''}${this.card ? this.sheet() : ''}`;
      }
      for (const [k, y, left] of keep) { const e = root.querySelector(`[data-keep="${CSS.escape(k)}"]`); if (e) { e.scrollTop = y; e.scrollLeft = left; } }
      if (this.host.drawn) this.host.drawn();
    }
    start() {
      const n = this.host.spaces ? this.host.spaces().length : 0, sets = this.sets || [];
      return `<main class="sd-start"><h2>Who gets work, and when</h2><p>A board of your buildings and apartments, the days you have open, and a record of every change with its reason.</p>
        ${sets.length ? `<h3>Which drawing set?</h3><div class="sd-sets">${sets.map((q) => `<button type="button" data-sd-set="${esc(q.id)}"><i>${icon('singlepage')}</i><span><b>${esc(q.name)}</b>${esc(q.when)}</span></button>`).join('')}</div><h3>Or without a drawing</h3>` : ''}
        <button type="button" data-sd="bring"><i>${icon('excel')}</i><span><b>Bring in an Excel schedule</b>A tab for each building, with its apartments, dates and colors, or a plain list</span></button>
        ${n ? `<button type="button" data-sd="fromdrawing"><i>${icon('space')}</i><span><b>From the spaces on this drawing</b>${n} drawn on it</span></button>` : ''}
        <button type="button" data-sd="fresh"><i>${icon('plus')}</i><span><b>Start a new one</b>Type the building, its floors and its apartments</span></button>
        ${this.host.kept ? `<p class="sd-quiet">${this.host.linked && this.host.linked() && !n ? 'Draw the apartments as spaces and they’re here by themselves. ' : ''}${esc(this.host.kept())}</p>` : ''}</main>`;
    }
    board() {
      const l = this.in(this.b), { floors, cols } = rows(this.job, this.b), n = (s) => l.filter((p) => this.st(p).s === s).length, late = l.filter((p) => this.late(p)).length;
      if (!l.length) return '<main class="sd-main"><p class="sd-none">Nothing here yet. Tap <b>Add places</b> for its apartments.</p></main>';
      const has = new Map(l.map((p) => [p.id, this.scopes(p)])), trades = this.trades(has);
      return `<main class="sd-main" data-keep="board">
        <div class="sd-key">${this.many ? '<button type="button" class="sd-k" data-sd="all">Whole building</button>' : ''}${ORDER.map((s) => `<button type="button" class="sd-k s-${s || 'none'} ${this.only === s ? 'on' : ''}" data-sd-only="${s}"><i></i>${ST[s]} <b>${n(s)}</b></button>`).join('')}${late ? `<button type="button" class="sd-k sd-late ${this.only === 'late' ? 'on' : ''}" data-sd-only="late">Day passed: done? <b>${late}</b></button>` : ''}${trades}</div>
        <div class="sd-grid" style="--cols:${cols}">${floors.map((r) => `<div class="sd-row"><button type="button" class="sd-fl" data-sd-floor="${esc(r.f)}" title="Select the whole floor">${esc(sayFloor(r.f))}</button>${r.cells.map((c) => this.cell(c.p, c.col, has.get(c.p.id))).join('')}</div>`).join('')}</div>
      </main>`;
    }
    moves(p) { return this.job.log.filter((g) => g.p === p.id && g.ph === this.ph && g.a && g.a.d && g.z.d && (g.a.d !== g.z.d || g.a.t !== g.z.t)).length; }
    cell(p, col, scopes) {
      const x = this.st(p), late = this.late(p), off = this.only != null && (this.only === 'late' ? !late : x.s !== this.only) || (this.tr && !scopes.some((q) => (q.trade || '~') === this.tr)), moves = this.moves(p);
      return `<button type="button" class="sd-cell s-${x.s || 'none'}${this.sel.has(p.id) ? ' sel' : ''}${off ? ' off' : ''}" style="grid-column:${col + 2}" data-sd-p="${p.id}"${this.many ? ` aria-pressed="${this.sel.has(p.id)}"` : ''}><span class="h"><b>${esc(p.n)}</b><em${late ? ' class="late">Done?' : `>${x.s ? ST[x.s] : ''}`}</em></span>${x.d ? `<span class="w">${when(x)}</span>` : ''}${p.note ? `<span class="nt">${esc(p.note)}</span>` : ''}${this.pills(scopes)}<span class="ft">${p.ph.length ? esc(p.ph[0]) : ''}${moves ? `<u>moved ${moves}×</u>` : ''}</span></button>`;
    }
    /** The days from today on: the open ones, and any with someone in them. */
    list() {
      const from = this.today, set = new Set(this.job.days.filter((q) => q.d >= from).map((q) => q.d)), all = this.job.places.flatMap((p) => this.job.phases.map((h) => ({ p, ph: h.id, x: this.st(p, h.id) }))).filter(({ x }) => x.d && (x.s === 'sched' || x.s === 'going'));
      for (const { x } of all) for (let d = x.d, k = 0; d <= (x.e || x.d) && k < 120; d = plus(d, 1), k++) if (d >= from) set.add(d);
      return [...set].sort().map((d) => {
        const open = this.job.days.find((q) => q.d === d), slots = (open ? open.t : []).map(([t, n]) => ({ t, n, here: [] }));
        for (const q of all) {
          if (q.x.d > d || (q.x.e || q.x.d) < d) continue;
          const t = q.x.d === d || q.x.e ? q.x.t || '' : '';
          let s = slots.find((o) => o.t === t);
          if (!s) slots.push((s = { t, n: 0, here: [] }));
          s.here.push(q);
        }
        slots.sort((a, b) => (a.t < b.t ? -1 : 1));
        return { d, slots, left: slots.reduce((n, s) => n + Math.max(0, s.n - s.here.length), 0) };
      });
    }
    week() {
      const days = this.list(), to = this.in(this.b).filter((p) => ['', 'asked', 'problem'].includes(this.st(p).s)), many = this.job.phases.length > 1;
      const chip = (p, ph = this.ph) => { const x = this.st(p, ph); return `<button type="button" class="sd-chip s-${x.s || 'none'}${this.hand === p.id && ph === this.ph ? ' sel' : ''}${p.b === this.b ? '' : ' far'}" data-sd-chip="${p.id}" data-ph="${ph}"><b>${esc(p.n)}</b><span>${esc(this.bld(p.b).name)}${many ? ` · ${esc(this.phase(ph))}` : ''}</span></button>`; };
      return `<aside class="sd-to" data-keep="to"><h3>To schedule <b>${to.length}</b></h3>${to.length ? to.map((p) => chip(p)).join('') : '<p>Everyone in this building has a day.</p>'}</aside>
        <main class="sd-days" data-keep="days">${days.length ? days.map((q) => `<section class="sd-day${q.d === this.today ? ' now' : ''}"><button type="button" class="sd-dh" data-sd-day="${q.d}" title="Its start times"><b>${sayDay(q.d)}</b><span>${q.left ? `${q.left} open` : 'full'}</span></button>${q.slots.map((s) => `<div class="sd-slot"><time>${s.t ? sayTime(s.t) : 'Any time'}</time>${s.here.map((h) => chip(h.p, h.ph)).join('')}${Array.from({ length: Math.max(0, s.n - s.here.length) }, () => `<button type="button" class="sd-free" data-sd-slot="${q.d}|${s.t}">Open</button>`).join('')}</div>`).join('')}</section>`).join('') : '<p class="sd-none">No open days yet. Tap <b>Open days</b> to add them.</p>'}</main>`;
    }
    record() { return `<main class="sd-main" data-keep="rec"><div class="sd-find"><input type="search" data-sd-in="find" placeholder="Find an apartment, a building, a reason…" value="${esc(this.find)}" /><span></span></div><div class="sd-log" data-part="log">${this.part('log')}</div></main>`; }
    words(g) { const p = g.p && this.place(g.p); return [p ? p.n : g.n, p && this.bld(p.b).name, g.why, g.note, g.who, g.text, ...(g.a ? [ST[g.a.s], ST[g.z.s], when(g.z), when(g.a)] : [])].filter(Boolean).join(' ').replace(/\u00a0/g, ' '); }
    entry(g, name) {
      const p = g.p && this.place(g.p), t = new Date(g.at), at = t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), side = (x) => `<span class="sd-tag s-${x.s || 'none'}">${ST[x.s]}${x.d ? ` · ${when(x)}` : ''}</span>`;
      const what = g.text ? `<span>${esc(g.text)}</span>` : `${side(g.a)}<span class="to">→</span>${side(g.z)}${g.z.by && g.z.by !== g.a.by ? `<small>Access from ${esc(g.z.by)}</small>` : ''}`;
      return `<div class="sd-e">${name ? `<button type="button" class="sd-ep" data-sd-go="${g.p || ''}">${p ? `<b>${esc(p.n)}</b><span>${esc(this.bld(p.b).name)}${this.job.phases.length > 1 ? ` · ${esc(this.phase(g.ph))}` : ''}</span>` : '<b></b>'}</button>` : ''}<div class="sd-ew">${what}</div><div class="sd-ey">${g.why ? `<b>${esc(g.why)}</b>` : ''}${g.note ? `<span>${esc(g.note)}</span>` : ''}</div><div class="sd-ea">${name ? '' : `${sayDay(iso(t))}, `}${at}${g.who ? ` · ${esc(g.who)}` : ''}</div></div>`;
    }

    /** The one (or the ones) tapped: what it is now, and changing it. */
    panel() {
      if (this.tab === 'record' || !this.sel.size) return '';
      const ids = [...this.sel], one = ids.length === 1 && this.place(ids[0]), b = this.bld(this.place(ids[0]).b);
      if (!this.draft) { this.month = ''; this.span = !!(one && this.st(one).e); }
      if (!this.draft) this.draft = one ? { ...this.st(one), note: '', why: '' } : { s: null, note: '', why: '', by: '' };
      const z = this.draft, log = one ? this.job.log.filter((g) => g.p === one.id && g.ph === this.ph).reverse() : [], part = (k) => `<div data-part="${k}">${this.part(k)}</div>`, rows = this.checks(ids), check = this.side === 'check', cks = rows.flatMap((r) => r.list), tab = (k, n) => `<button type="button" data-sd-side="${k}" class="${(k === 'check') === check ? 'on' : ''}">${n}</button>`;
      return `<aside class="sd-panel${this.many && !this.set ? ' later' : ''}" data-keep="panel-${ids.join()}">${this.many ? `<div class="sd-next"><b>${ids.length} selected</b><button type="button" class="btn primary" data-sd="next">Set ${one ? 'it' : 'them'}…</button></div>` : ''}<header><div><b>${one ? esc(one.n) : `${ids.length} selected`}</b><span>${esc(b.name)}${one ? '' : ` · ${ids.slice(0, 5).map((i) => esc(this.place(i).n)).join(', ')}${ids.length > 5 ? '…' : ''}`}</span></div><button type="button" class="pv-x" data-sd="shut" aria-label="Close">✕</button></header>
        ${part('st')}
        <div class="cmp-seg sd-side">${tab('day', 'Day and time')}${tab('check', `Checklist${cks.length ? ` <b>${cks.filter((q) => q[1].all).length}/${cks.length}</b>` : ''}`)}</div>
        ${check ? part('list') + part('why') : `${part('when')}
        <details class="sd-other"${this.other || z.u ? ' open' : ''}><summary>Type the days, or an exact time</summary><div class="sd-two"><label>From<input type="date" data-sd-in="d" value="${z.d || ''}" /></label><label>To (if several days)<input type="date" data-sd-in="e" value="${z.e || ''}" /></label><label>Time<input type="time" data-sd-in="t" value="${z.t || ''}" /></label><label>Until<input type="time" data-sd-in="u" value="${z.u || ''}" /></label></div></details>
        <label class="sd-f">Access given by<input type="text" data-sd-in="by" value="${esc(z.by || '')}" placeholder="${esc(b.super || 'Building super')}" /></label>
        ${part('why')}
        ${one ? `<div class="sd-who"><div class="sd-two"><label class="sd-f">Name<input type="text" data-sd-in="n" value="${esc(one.n)}" /></label><label class="sd-f">Phone<input type="tel" data-sd-in="phone" value="${esc(one.ph.join(', '))}" /></label></div><label class="sd-f">About this place<input type="text" data-sd-in="about" value="${esc(one.note)}" /></label></div>
        <h4>Record</h4>${log.length ? `<div class="sd-log">${log.map((g) => this.entry(g)).join('')}</div>` : '<p class="sd-quiet">No changes yet.</p>'}
        <p class="sd-end">${one.key && this.host.go ? '<button type="button" class="linkish" data-sd="show">Show it on the drawing</button>' : ''}<button type="button" class="linkish bad" data-sd="gone">Take it off this schedule</button></p>` : ''}`}</aside>`;
    }
    /** The parts that change while a day or a name is being typed (the box typed in stays). */
    part(k) {
      const z = this.draft, ids = [...this.sel], one = ids.length === 1 && this.place(ids[0]);
      if (k === 'log') {
        const q = this.find.trim().toLowerCase(), l = this.job.log.slice().reverse().filter((g) => !q || this.words(g).toLowerCase().includes(q));
        let last = '';
        return l.length ? l.map((g) => { const d = iso(new Date(g.at)), h = d === last ? '' : `<h3>${sayDay((last = d), true)}</h3>`; return h + this.entry(g, true); }).join('') : `<p class="sd-none">${q ? 'Nothing like that in the record.' : 'Every change is kept here: what it was, what it is now, who changed it, and why.'}</p>`;
      }
      if (k === 'st') return `<div class="sd-st">${ORDER.map((s) => `<button type="button" class="s-${s || 'none'}${z.s === s ? ' on' : ''}" data-sd-s="${s}"><i></i>${ST[s]}</button>`).join('')}</div>`;
      if (k === 'when') return this.calendar();
      if (k === 'list') return this.ticks();
      const dirty = one ? !same(tidy(this.st(one)), tidy(z)) : z.s != null || !!z.d || !!z.by, why = one ? wantsWhy(this.st(one), tidy(z)) : ids.some((id) => { const a = this.st(this.place(id)); return wantsWhy(a, tidy({ ...a, ...this.asked() })); });
      this.ask4 = why;
      return `${dirty && why ? `<h4>Why the change? <em>needed</em></h4>${this.reasons(z.why, 'why')}` : ''}${dirty ? `<label class="sd-f">Note for the record${why ? '' : ' (if you like)'}<textarea rows="2" data-sd-in="note">${esc(z.note || '')}</textarea></label><div class="sd-save"><button type="button" class="btn" data-sd="cancel">Cancel</button><button type="button" class="btn primary" data-sd="save"${why && !this.said(z) ? ' disabled' : ''}>Save the change</button></div>` : ''}`;
    }
    /** Who else is in on each day (in every phase): Map of day → [{ p, ph, x }] */
    visits(not) {
      const m = new Map();
      for (const p of this.job.places) if (!not.includes(p.id)) for (const h of this.job.phases) { const x = this.st(p, h.id); if (x.d && x.s !== '' && x.s !== 'asked') for (let d = x.d, k = 0; d <= (x.e || x.d) && k < 120; d = plus(d, 1), k++) m.set(d, [...(m.get(d) || []), { p, ph: h.id, x }]); }
      return m;
    }
    /** An open day's start times, with how many are left at each (these ones' own places in it don't count). */
    free(d, ids) { const q = this.job.days.find((x) => x.d === d); return q ? q.t.map(([t, n]) => ({ t, n: n - this.booked(d, t).filter((x) => !ids.includes(x.p.id)).length })) : null; }
    /** The month to pick its day in, then the time. */
    calendar() {
      const z = this.draft, ids = [...this.sel], T = this.today, there = this.visits(ids), next = this.job.days.filter((q) => q.d >= T).map((q) => [q.d, this.free(q.d, ids).find((s) => s.n > 0)]).filter((q) => q[1]);
      const m = (this.month = this.month || (z.d || (next[0] || [T])[0]).slice(0, 7)), first = day(`${m}-01`), from = plus(`${m}-01`, -first.getDay()), rows = Math.ceil((first.getDay() + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7);
      const cell = (d) => {
        const f = d >= T && this.free(d, ids), left = f ? f.reduce((n, s) => n + Math.max(0, s.n), 0) : 0, n = (there.get(d) || []).length, on = d === z.d || d === z.e;
        const cls = [d.slice(0, 7) !== m && 'far', d < T && 'past', d === T && 'now', f && f.length && (left ? 'open' : 'full'), z.e && d >= z.d && d <= z.e && 'in', on && 'on'].filter(Boolean).join(' ');
        return `<button type="button" data-sd-cal="${d}" class="${cls}" aria-pressed="${on}" aria-label="${sayDay(d, true)}${f && f.length ? (left ? `, ${left} open` : ', full') : ''}${n ? `, ${n} there` : ''}">${+d.slice(8)}${n ? `<i>${n}</i>` : ''}</button>`;
      };
      const open = z.d && this.free(z.d, ids), times = open && open.length ? open : ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00'].map((t) => ({ t, n: 1 })), chip = (d, t, name, on, off) => `<button type="button" data-sd-pick="${d}|${t}" class="${on ? 'on' : ''}"${off && !on ? ' disabled' : ''}>${name}</button>`;
      if (z.d && z.t && !times.some((s) => s.t === z.t)) times.push({ t: z.t, n: 1 });
      const with_ = z.d ? there.get(z.d) || [] : [];
      return `<h4>${z.d ? `${when(z)}<button type="button" class="linkish" data-sd="noday">Take it off</button>` : 'Pick a day'}</h4>
        <div class="sd-cal"><div class="sd-calh"><button type="button" data-sd-mon="-1" aria-label="The month before">‹</button><b>${first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</b><button type="button" data-sd-mon="1" aria-label="The month after">›</button><button type="button" class="sd-span${this.span ? ' on' : ''}" data-sd="span" aria-pressed="${this.span}">Several days</button></div>
        <div class="sd-mo">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w) => `<span>${w}</span>`).join('')}${Array.from({ length: rows * 7 }, (_, i) => cell(plus(from, i))).join('')}</div></div>
        ${this.span ? `<p class="sd-quiet">${z.d && !z.e ? 'Now tap the last day.' : 'Tap the first day, then the last.'}</p>` : ''}
        ${z.d ? `<div class="sd-pick">${chip(z.d, '', 'Any time', !z.t)}${times.sort((a, b) => (a.t < b.t ? -1 : 1)).map((s) => chip(z.d, s.t, sayTime(s.t), (z.t || '') === s.t, s.n <= 0)).join('')}</div>` : next.length ? `<p class="sd-quiet">Next open:</p><div class="sd-pick">${next.slice(0, 3).map(([d, s]) => chip(d, s.t, `${sayDay(d)} · ${sayTime(s.t)}`)).join('')}</div>` : ''}
        ${with_.length ? `<p class="sd-quiet sd-with">Also that day: ${with_.slice(0, 12).map(({ p, x }) => `<b>${esc(p.n)}</b>${p.b === this.place(ids[0]).b ? '' : ` ${esc(this.bld(p.b).name)}`}${x.t && x.d === z.d ? ` ${sayTime(x.t)}` : ''}`).join(', ')}${with_.length > 12 ? ` and ${with_.length - 12} more` : ''}</p>` : ''}`;
    }
    /** A day tapped: the first, or (several days) the last. An open day's time goes in with it when there's only one. */
    onDay(d) {
      const z = this.draft;
      if (this.span && z.d && !z.e && d > z.d) z.e = d;
      else {
        const f = d >= this.today && this.free(d, [...this.sel]), left = (f || []).filter((s) => s.n > 0);
        Object.assign(z, { d, e: '', u: '', t: f && f.length ? (left.some((s) => s.t === z.t) ? z.t : left.length === 1 ? left[0].t : '') : z.t || '' });
      }
      this.dated();
      return this.boxes();
    }
    reasons(on, k) { return `<div class="sd-why">${WHY.map((w) => `<button type="button" data-sd-${k}="${esc(w)}" class="${on === w ? 'on' : ''}">${esc(w)}</button>`).join('')}</div>`; }
    /** Its reason's there ("Other" says it in the note). */
    said(o) { return !!o.why && (o.why !== 'Other' || !!String(o.note || '').trim()); }
    refresh(...only) { if (this.hold) return this.later(() => this.refresh(...only)); for (const e of this.root.querySelectorAll('[data-part]')) if (!only.length || only.includes(e.dataset.part)) { const y = (e.querySelector('[data-keep]') || {}).scrollTop; e.innerHTML = this.part(e.dataset.part); const s = e.querySelector('[data-keep]'); if (s) s.scrollTop = y || 0; } }
    /** What the panel would change, on several at once. */
    asked() { const z = this.draft, o = {}; if (z.s != null) o.s = z.s; if (z.d || z.off) Object.assign(o, { d: z.d || '', t: z.t || '', e: z.e || '', u: z.u || '' }); if (z.by) o.by = z.by; return o; }
    held() { const p = this.place(this.hand), x = this.st(p); return `<div class="sd-held"><span><b>${esc(p.n)}</b> · ${esc(this.bld(p.b).name)}${x.d ? ` · now ${when(x)}` : ''}: tap an open time</span><button type="button" class="btn" data-sd="details">Details</button><button type="button" class="btn" data-sd="drop">Cancel</button></div>`; }

    /* ---------- the small windows ---------- */
    sheet() {
      const c = this.card, B = (act, name, prim, off) => `<button type="button" class="btn${prim ? ' primary' : ''}" data-sd="${act}"${off ? ' disabled' : ''}>${name}</button>`;
      const box = (title, body, foot) => `<div class="sd-shade" data-sd="shade"><div class="sd-card" role="dialog" aria-label="${esc(title)}"><header><b>${esc(title)}</b><button type="button" class="pv-x" data-sd="uncard" aria-label="Close">✕</button></header><div class="sd-cb" data-keep="card">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</div></div>`;
      const field = (name, k, v, more = '') => `<label class="sd-f">${name}<input type="text" data-sd-in="${k}" value="${esc(v || '')}" ${more} /></label>`, chips = (l, k, on, cls = '') => `<div class="sd-why">${l.map(([v, n]) => `<button type="button" data-sd-${k}="${esc(v)}" class="${cls}${on(v) ? ' on' : ''}">${esc(n)}</button>`).join('')}</div>`;
      const names = (file) => `<div class="sd-two">${field('Project', 'jproj', this.project(), 'placeholder="Its name or address"')}${field('Schedule', 'jname', /^schedule$/i.test(this.job.name) ? '' : this.job.name, 'placeholder="Window replacement"')}</div>${file ? `<p class="sd-quiet sd-file">File name: <b data-file>${esc(this.fileName())}</b></p>` : ''}`;
      if (c.k === 'why') { const p = this.place(c.id), a = this.st(p); return box(`${a.d ? 'Move' : 'Schedule'} ${p.n}`, `<p class="sd-mv">${a.d ? `<span class="sd-tag s-${a.s || 'none'}">${when(a)}</span><span class="to">→</span>` : ''}<span class="sd-tag s-sched">${when(c.z)}</span></p><h4>Why the change?</h4>${this.reasons(c.why, 'cwhy')}<label class="sd-f">Note for the record<textarea rows="2" data-sd-in="cnote">${esc(c.note || '')}</textarea></label>`, B('uncard', 'Cancel') + B('move', 'Save the change', true, !this.said(c))); }
      if (c.k === 'open') {
        const T = ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00'], times = [...new Set([...T, ...c.t])].sort();
        return box(c.d ? sayDay(c.d, true) : 'Open days', `${c.d ? '' : `<div class="sd-two"><label class="sd-f">From<input type="date" data-sd-in="cfrom" value="${c.from}" /></label><label class="sd-f">To<input type="date" data-sd-in="cto" value="${c.to}" /></label></div><h4>On</h4>${chips(['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => [i, w]), 'wd', (i) => c.wd.has(i), 'wd')}`}<h4>Start times</h4>${chips(times.map((t) => [t, sayTime(t)]), 'ct', (t) => c.t.has(t))}<h4>How many at each time</h4>${chips([1, 2, 3, 4, 5, 6].map((n) => [n, n]), 'cn', (n) => c.n === n, 'wd')}${c.d ? '<p class="sd-quiet">Take every time off to close the day. Who’s already booked stays until you move them.</p>' : ''}`, B('uncard', 'Cancel') + B('opened', c.d ? 'Save' : 'Open these days', true));
      }
      if (c.k === 'ask') {
        const b = this.bld(c.b), l = this.needs(c.b);
        return box('Ask the super', `<label class="sd-f">Building<select data-sd-in="cb">${this.job.buildings.map((q) => `<option value="${q.id}"${q.id === c.b ? ' selected' : ''}>${esc(q.name)}</option>`).join('')}</select></label><div class="sd-two">${field('Super', 'cs', b.super, 'placeholder="Name"')}<label class="sd-f">Super’s phone<input type="tel" data-sd-in="cp" value="${esc(b.phone || '')}" placeholder="To text it" /></label></div><h4>Which ones <span>${c.on.size} of ${l.length}</span><button type="button" class="linkish" data-sd="askall">All / none</button></h4>${l.length ? chips(l.map((p) => [p.id, p.n]), 'cp', (id) => c.on.has(id)) : '<p class="sd-quiet">Everyone here has a day already.</p>'}<label class="sd-f">Message<textarea rows="9" data-sd-in="cmsg">${esc(c.msg)}</textarea></label>`, `<span class="sd-quiet">They’re marked “Asked super”, and it goes in the record.</span>${B('askcopy', 'Copy', false, !c.on.size)}${b.phone ? B('asktext', 'Text', false, !c.on.size) : ''}${B('asksend', 'Send…', true, !c.on.size)}`);
      }
      if (c.k === 'unok' || c.k === 'scope') return this.scopeCard(c, box, field, B);
      if (c.k === 'phases') return box('Phases', `<p class="sd-quiet">Each phase has its own board: its own days, statuses and record.</p>${this.job.phases.map((h) => `<div class="sd-line"><label class="sd-f"><input type="text" data-sd-in="hname" data-h="${h.id}" value="${esc(h.name)}" aria-label="Phase name" /></label>${this.job.phases.length > 1 ? `<button type="button" class="linkish bad" data-sd-hgone="${h.id}">Remove</button>` : ''}</div>`).join('')}<p>${B('hadd', '+ Add a phase')}</p>`, B('uncard', 'Done', true));
      if (c.k === 'building') { const b = this.bld(this.b); return box('Building', `${field('Name', 'bname', b.name)}<div class="sd-two">${field('Super', 'bsuper', b.super, 'placeholder="Name"')}<label class="sd-f">Super’s phone<input type="tel" data-sd-in="bphone" value="${esc(b.phone || '')}" /></label></div><p class="sd-end"><button type="button" class="linkish bad" data-sd="bgone">Take this building off the schedule</button></p>`, B('uncard', 'Done', true)); }
      if (c.k === 'jobs') return box('Schedules', `${this.data.list.map((j) => `<div class="sd-line${j === this.job ? ' on' : ''}"><button type="button" class="sd-jb" data-sd-job="${j.id}"><b>${esc([j.project, j.name].filter(Boolean).join(' · '))}</b><span>${plural(j.places.length, 'place')} in ${plural(j.buildings.length, 'building')}</span></button></div>`).join('')}<h4>This one</h4>${names()}<p class="sd-end">${B('newjob', '+ New schedule')}${this.job.plain ? '' : '<button type="button" class="linkish bad" data-sd="jgone">Delete this schedule</button>'}</p>`, B('uncard', 'Done', true));
      if (c.k === 'excel') return box('Excel', `${names(true)}<div class="sd-start in"><button type="button" data-sd="make"><i>${icon('excel')}</i><span><b>Make an Excel file</b>A tab for each building, the open days, a list, the checklist, and every change with its reason</span></button><button type="button" data-sd="bring"><i>${icon('open')}</i><span><b>Bring in an Excel schedule</b>${this.job.plain ? 'In place of this one: nothing’s entered in it yet' : 'As a new schedule: this one stays as it is'}</span></button></div>`);
      if (c.k === 'print') return box('Print', `${names(true)}${[['board', 'The board, a page for each building'], ['days', 'The days ahead, for the crew'], ...(this.checklist().length ? [['checks', 'The checklist: done and approved, with boxes for what isn’t']] : []), ['record', 'The record of changes'], ['phones', 'With phone numbers']].map(([k, n]) => `<label class="sd-check"><input type="checkbox" data-sd-in="pr" data-k="${k}"${c.on[k] ? ' checked' : ''} />${n}</label>`).join('')}${this.job.buildings.length > 1 ? `<label class="sd-f">Buildings<select data-sd-in="prb"><option value="">All of them</option>${this.job.buildings.map((b) => `<option value="${b.id}"${c.b === b.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>` : ''}`, B('uncard', 'Cancel') + B('printed', 'Preview', true));
      if (c.k === 'places') {
        const n = this.job && this.host.linked && this.host.linked() ? this.host.spaces().filter((x) => !this.job.places.some((p) => p.key === x.key || x.ids.includes(p.on))).length : 0;
        return box(this.job ? 'Add places' : 'New schedule', `${this.job ? '' : `<div class="sd-two">${field('Project', 'pp', c.p, 'placeholder="Its name or address"')}${field('What’s the work?', 'pj', c.j, 'placeholder="Window replacement"')}</div>`}${field('Building', 'pb', c.b, 'list="sd-bl" placeholder="Name or address"')}<datalist id="sd-bl">${this.job ? this.job.buildings.map((b) => `<option>${esc(b.name)}</option>`).join('') : ''}</datalist><div class="sd-two">${field('Floors', 'pf', c.f, 'placeholder="1-6"')}${field('Apartments on each', 'pl', c.l, 'placeholder="A-F"')}</div><label class="sd-f">Or type any places, a line each<textarea rows="3" data-sd-in="pt" placeholder="Lobby&#10;Boiler Room">${esc(c.x)}</textarea></label>${this.job && n ? `<p class="sd-end"><button type="button" class="linkish" data-sd="fromdrawing">Or bring in the ones on the drawing that aren’t here (${n})</button></p>` : ''}`, `<span class="sd-quiet" data-made>${this.madeSays()}</span>${B('uncard', 'Cancel')}${B('padd', 'Add', true, !this.canAdd())}`);
      }
      return '';
    }
    /** The project its files are named for: the one written in, the drawing's, or the only building's name. */
    project() { const j = this.job, l = j.buildings; return j.project || (this.host.project && this.host.project()) || (l.length === 1 && l[0].name !== 'Building' ? l[0].name : ''); }
    /** What the file made from the window that's open is called. */
    fileName() { const c = this.card || {}; return called(this.job, { day: iso(new Date()), project: this.project(), place: c.k === 'print' && c.b ? this.bld(c.b).name : '' }); }
    madeSays() { const n = this.made().length; return n ? `${n} to add` : ''; }
    canAdd() { return !!this.made().length && !!this.card.b.trim(); }
    /** The places the Add window describes: floors 1-6 by A-F, and any typed. */
    made() {
      const c = this.card, run = (s) => s.split(/[,\s]+/).filter(Boolean).flatMap((q) => {
        const m = /^(\d+|[A-Za-z])[-–](\d+|[A-Za-z])$/.exec(q);
        if (!m) return [q];
        if (/^\d+$/.test(m[1]) && /^\d+$/.test(m[2])) return Array.from({ length: Math.max(0, Math.min(200, m[2] - m[1] + 1)) }, (_, i) => String(+m[1] + i));
        const a = m[1].toUpperCase().charCodeAt(0), z = m[2].toUpperCase().charCodeAt(0);
        return a > 64 && z > 64 ? Array.from({ length: Math.max(0, z - a + 1) }, (_, i) => String.fromCharCode(a + i)) : [q];
      });
      return [...run(c.f).flatMap((f) => run(c.l).map((l) => ({ n: `${f}${/^\d/.test(l) ? '-' : ''}${l}`, f }))), ...c.x.split('\n').map((s) => s.trim()).filter(Boolean).map((n) => ({ n, f: (/^(\d+)\s*-?[A-Z]{1,2}$/i.exec(n) || ['', 'Other'])[1] }))];
    }
    /** The ones that could be asked for. */
    needs(b) { return this.in(b).filter((p) => ['', 'asked', 'problem', 'going'].includes(this.st(p).s) || this.late(p)); }
    message(c) {
      const b = this.bld(c.b), open = this.job.days.filter((q) => q.d >= this.today).map((q) => [q.d, q.t.filter(([t, n]) => n > this.booked(q.d, t).length).map(([t]) => sayTime(t))]).filter((q) => q[1].length).slice(0, 8), who = this.in(c.b).filter((p) => c.on.has(p.id));
      const work = this.job.phases.length > 1 ? `${this.job.name}, ${this.phase()}` : this.job.name, low = /^schedule$/i.test(work) ? 'work' : /^[A-Z][a-z]/.test(work) ? work[0].toLowerCase() + work.slice(1) : work;
      return `Hi${b.super ? ` ${b.super.split(' ')[0]}` : ''}, we need access at ${b.name} for ${low}:\n${who.map((p) => p.n).join(', ')}\n${open.length ? `\nTimes we have open:\n${open.map(([d, t]) => `${sayDay(d)}: ${t.join(', ')}`).join('\n')}\n` : ''}\nPlease check with the tenants and tell me which time works for each apartment. Thank you.`.replace(/\u00a0/g, ' ');
    }

    /* ---------- taps ---------- */
    tap(e) {
      const t = e.target.closest('button, .sd-shade');
      if (!t) { if (e.target.closest('summary')) setTimeout(() => { const d = this.root.querySelector('.sd-other'); this.other = !!d && d.open; }); return; }
      const d = t.dataset, has = (k) => d[k] !== undefined, c = this.card, go = () => this.draw();
      const PICK = {
        sdTab: (v) => { this.tab = v; this.sel.clear(); this.many = false; this.draft = this.hand = null; },
        sdPh: (v) => { this.ph = v; this.draft = this.hand = null; },
        sdB: (v) => { this.b = v; this.sel.clear(); this.draft = this.hand = null; this.only = null; },
        sdOnly: (v) => { this.only = this.only === v ? null : v; if (this.many && this.only != null) { this.sel = new Set(this.in(this.b).filter((p) => (this.only === 'late' ? this.late(p) : this.st(p).s === this.only)).map((p) => p.id)); this.draft = null; } },
        sdFloor: (v) => { const l = this.in(this.b).filter((p) => p.f === v).map((p) => p.id); if (!this.many) { this.many = true; this.set = false; this.sel.clear(); } const all = l.every((i) => this.sel.has(i)); l.forEach((i) => (all ? this.sel.delete(i) : this.sel.add(i))); this.draft = null; },
        sdP: (v) => { const on = this.sel.has(v); if (this.many) on ? this.sel.delete(v) : this.sel.add(v); else this.sel = new Set(on ? [] : [v]); this.draft = null; this.other = false; },
        sdGo: (v) => { const p = v && this.place(v); if (!p) return false; const g = this.job.log.find((x) => x.p === v); Object.assign(this, { tab: 'board', b: p.b, many: false, sel: new Set([p.id]), draft: null, ph: (g && g.ph) || this.ph }); },
        sdS: (v) => { const z = this.draft; z.s = v; if (v === '') Object.assign(z, { d: '', t: '', e: '', u: '', off: true }); return this.boxes(); },
        sdPick: (v) => { const [q, h] = v.split('|'), z = this.draft; Object.assign(z, { e: q === z.d ? z.e : '', d: q, t: h, u: '' }); this.dated(); return this.boxes(); },
        sdCal: (v) => this.onDay(v),
        sdMon: (v) => { const x = day(`${this.month}-01`); x.setMonth(x.getMonth() + +v); this.month = iso(x).slice(0, 7); this.refresh('when'); return false; },
        sdSide: (v) => { this.side = v; },
        sdTick: (v) => { this.tick(v, d); },
        sdSca: (v) => { c.all = !!v; }, sdScgone: (v) => { this.dropScope(v); return false; },
        sdWhy: (v) => { this.draft.why = v; this.refresh('why'); return false; },
        sdChip: (v) => { if (this.dragged) return false; const was = this.hand === v && this.ph === d.ph; this.ph = d.ph; this.hand = was ? null : v; this.sel.clear(); this.draft = null; },
        sdSlot: (v) => { if (this.hand) this.put(this.hand, ...v.split('|')); else this.say('Tap an apartment first, then the time'); return false; },
        sdDay: (v) => { const q = this.job.days.find((x) => x.d === v); this.card = { k: 'open', d: v, t: new Set(q ? q.t.map((x) => x[0]) : []), n: q && q.t[0] ? q.t[0][1] : 1 }; },
        sdCwhy: (v) => { c.why = v; }, sdWd: (v) => { c.wd.has(+v) ? c.wd.delete(+v) : c.wd.add(+v); }, sdCt: (v) => { c.t.has(v) ? c.t.delete(v) : c.t.add(v); }, sdCn: (v) => { c.n = +v; },
        sdCp: (v) => { c.on.has(v) ? c.on.delete(v) : c.on.add(v); c.msg = this.message(c); },
        sdJob: (v) => { this.use(v); return false; }, sdSet: (v) => { this.host.openSet(v); return false; },
        sdHgone: (v) => { const n = this.job.places.filter((p) => p.st[v] && p.st[v].s).length; this.sure(`Remove “${this.phase(v)}”?`, n ? `${plural(n, 'place')} on it. What’s in the record stays.` : '', 'Remove', () => { this.write(`Removed the phase ${this.phase(v)}`); this.job.phases = this.job.phases.filter((h) => h.id !== v); if (this.ph === v) this.ph = this.job.phases[0].id; this.keep(); this.draw(); }); return false; },
      };
      for (const k in PICK) if (has(k)) { if (PICK[k](d[k]) !== false) go(); return; }
      if (d.sd === 'shade') { if (e.target === t) { this.card = null; go(); } return; }
      const act = this.acts()[d.sd];
      if (act && act() !== false) go();
    }
    acts() {
      const c = this.card;
      return {
        close: () => { this.host.close(); return false; },
        next: () => { this.set = true; }, // (on a phone the board stays in sight till you've picked them all)
        shut: () => { if (this.many && this.set && innerWidth <= 640) { this.set = false; return; } this.sel.clear(); this.draft = null; this.many = false; },
        cancel: () => { this.draft = null; if (this.many) { this.sel.clear(); this.many = false; } },
        many: () => { this.many = !this.many; this.set = false; if (!this.many) this.sel.clear(); this.draft = null; },
        all: () => { const l = this.in(this.b).map((p) => p.id); this.sel = new Set(this.sel.size === l.length ? [] : l); this.draft = null; },
        noday: () => { const z = this.draft; Object.assign(z, { d: '', t: '', e: '', u: '', off: true }); if (['sched', 'going'].includes(z.s)) z.s = ''; return this.boxes(); },
        save: () => this.save(),
        span: () => { this.span = !this.span; if (!this.span) this.draft.e = ''; return this.boxes(); },
        scope: () => { const one = this.sel.size === 1 ? [...this.sel][0] : ''; this.card = { k: 'scope', n: '', t: this.tr && this.tr !== '~' ? this.tr : '', all: true, p: one }; },
        scadd: () => this.addScopes(),
        unok: () => { this.card = null; this.ticked('ok', false, c.rows, c.why, c.note.trim()); },
        ready: () => { this.change([...this.sel], { s: 'done' }); this.draft = null; this.say('Complete, and in the record', true); },
        tracker: () => { const p = this.place([...this.sel][0]); this.host.tracker(p, this.bld(p.b).name); return false; },
        open: () => { const last = this.job.days.map((q) => q.d).sort().pop(), from = last && last >= this.today ? plus(last, 1) : this.today; this.card = { k: 'open', from, to: plus(from, 13), wd: new Set([1, 2, 3, 4, 5]), t: new Set(['08:00', '10:00', '12:00']), n: 1 }; },
        opened: () => this.openDays(),
        uncard: () => { this.card = null; },
        move: () => { this.card = this.hand = null; this.change([c.id], c.z, c.why, c.note); this.say('Moved, and in the record', true); },
        details: () => { const p = this.place(this.hand); Object.assign(this, { tab: 'board', b: p.b, many: false, sel: new Set([p.id]), hand: null, draft: null }); },
        drop: () => { this.hand = null; },
        ask: () => { if (!this.b) return this.say('Add a building first'); this.ask(this.b, this.sel.size > 1 ? this.sel : null); },
        askall: () => { c.on = new Set(c.on.size ? [] : this.needs(c.b).map((p) => p.id)); c.msg = this.message(c); },
        askcopy: () => this.sent('copy'), asktext: () => this.sent('text'), asksend: () => this.sent('share'),
        phases: () => { this.card = { k: 'phases' }; },
        hadd: () => { this.job.phases.push({ id: uid(), name: `Phase ${this.job.phases.length + 1}` }); this.keep(); },
        building: () => { if (!this.b) return this.acts().places(); this.card = { k: 'building' }; },
        bgone: () => { const b = this.bld(this.b), n = this.in(b.id).length; this.sure(`Take ${b.name} off the schedule?`, `Its ${plural(n, 'place')} and their dates go with it. What’s in the record stays.`, 'Take it off', () => { this.keepNames(b.id); this.offIt(this.in(b.id), b); this.write(`Took ${b.name} off, with its ${plural(n, 'place')}`); this.job.buildings = this.job.buildings.filter((q) => q !== b); this.job.places = this.job.places.filter((p) => p.b !== b.id); this.b = this.job.buildings[0] ? this.job.buildings[0].id : null; this.sel.clear(); this.card = this.draft = this.hand = null; this.keep(); this.draw(); }); return false; },
        gone: () => { const p = this.place([...this.sel][0]); this.sure(`Take ${p.n} off this schedule?`, 'What’s in the record stays.', 'Take it off', () => { this.keepNames(p.b, p.id); this.offIt([p]); this.write(`Took ${p.n} off (${this.bld(p.b).name})`); this.job.places = this.job.places.filter((q) => q !== p); this.sel.clear(); this.draft = null; this.keep(); this.draw(); }); return false; },
        show: () => { this.host.go(this.place([...this.sel][0]).key); return false; },
        places: () => { this.card = { k: 'places', p: '', j: '', b: this.b ? this.bld(this.b).name : '', f: '', l: '', x: '' }; },
        padd: () => this.addPlaces(),
        fresh: () => { this.card = { k: 'places', p: '', j: '', b: '', f: '', l: '', x: '' }; },
        jobs: () => { this.card = { k: 'jobs' }; },
        newjob: () => { this.job = null; this.card = null; },
        jgone: () => { const j = this.job; this.sure(`Delete “${j.name}”?`, 'The whole schedule goes, with its record. Make an Excel file of it first if you may need it.', 'Delete', () => { this.data.list = this.data.list.filter((x) => x !== j); this.keep(); this.use(); }); return false; },
        excel: () => { this.card = { k: 'excel' }; },
        make: () => { const name = this.fileName(); this.card = null; this.host.excel(this.job, name, this.checklist()); },
        bring: () => { this.card = null; this.host.bring().then((j) => { if (j) this.add(j); }); },
        fromdrawing: () => this.fromDrawing(),
        take: () => { const o = this.offer; Promise.resolve(this.host.take(o)).then((j) => { if (!j) return; this.add(j); this.say(`${o.name} is kept in ${this.host.on()} now. Its old file stays as it was`); }); return false; },
        leave: () => { this.host.notThat(this.offer); this.offer = null; },
        print: () => { this.card = { k: 'print', b: '', on: { board: true, days: true, checks: false, record: false, phones: true } }; },
        printed: () => { const { on, b } = c; if (!on.board && !on.days && !on.checks && !on.record) return this.say('Tick what to print'); const name = this.fileName(); this.card = null; this.host.print(this.job, { ...on, checks: on.checks && this.checklist(), b, today: this.today, ph: this.ph, name }); },
      };
    }
    sure(title, text, ok, fn) { Promise.resolve(this.host.sure ? this.host.sure(title, text, ok) : confirm(`${title}\n${text}`)).then((y) => y && fn()); }
    /** Taken off here, still on the drawing: it doesn't come back by itself. */
    offIt(l, b) { const off = { ...this.job.off }; for (const p of l) { if (p.on) off[p.on] = 1; if (p.from) off[low(p.from.b, p.from.n)] = 1; if (b && p.from) off[`b|${low(p.from.b)}`] = 1; } if (Object.keys(off).length) this.job.off = off; }
    /** The record goes on naming what's taken off. */
    keepNames(b, id) { for (const g of this.job.log) if (g.p && !g.n && (id ? g.p === id : (this.place(g.p) || {}).b === b)) g.n = `${this.place(g.p).n}, ${this.bld(b).name}`; }
    /** The day's boxes follow what was tapped; the rest of the panel stays where it is. */
    boxes() { for (const k of ['d', 'e', 't', 'u', 'by']) { const i = this.root.querySelector(`.sd-panel [data-sd-in="${k}"]`); if (i) i.value = this.draft[k] || ''; } this.refresh('st', 'when', 'why'); return false; }
    dated() { const z = this.draft, b = this.bld(this.place([...this.sel][0]).b); if (['', 'asked', 'problem', null].includes(z.s) && z.d) z.s = 'sched'; if (z.d && !z.by && b.super) z.by = b.super; }
    save() {
      const z = this.draft, ids = [...this.sel], one = ids.length === 1;
      if (this.ask4 && !this.said(z)) return false;
      const n = this.change(ids, one ? { s: z.s, d: z.d || '', t: z.t || '', e: z.e || '', u: z.u || '', by: z.by || '' } : this.asked(), z.why, z.note);
      this.draft = null;
      if (!one) { this.sel.clear(); this.many = false; }
      this.say(one ? 'Saved, and in the record' : `${n} changed, and in the record`, true);
    }
    /** Onto a time, on the Days view: a move asks why. */
    put(id, d, t) {
      const p = this.place(id), a = this.st(p), z = { s: a.s === 'going' ? 'going' : 'sched', d, t, e: '', u: '', by: a.by || this.bld(p.b).super || '' };
      if (a.d === d && (a.t || '') === t) this.hand = null;
      else if (wantsWhy(a, z)) this.card = { k: 'why', id, z, why: '', note: '' };
      else { this.hand = null; this.change([id], z); this.say(`${p.n}: ${when(z)}`, true); }
      this.draw();
    }
    openDays() {
      const c = this.card, t = [...c.t].sort().map((x) => [x, c.n]), list = c.d ? [c.d] : [];
      if (!c.d) for (let d = c.from, k = 0; d <= c.to && k < 400; d = plus(d, 1), k++) if (c.wd.has(day(d).getDay())) list.push(d);
      if (!c.d && (!t.length || !list.length)) return this.say(t.length ? 'No days in there: check the dates and the weekdays' : 'Pick at least one start time'), false;
      this.card = null;
      for (const d of list) { this.job.days = this.job.days.filter((q) => q.d !== d); if (t.length) this.job.days.push({ d, t }); }
      this.job.days.sort((a, b) => (a.d < b.d ? -1 : 1));
      this.write(c.d ? `${sayDay(c.d)}: ${t.length ? t.map((x) => sayTime(x[0])).join(', ') : 'closed'}` : `Opened ${plural(list.length, 'day')}, ${sayDay(list[0])} to ${sayDay(list[list.length - 1])}`);
      this.keep();
      this.say(c.d ? 'Saved' : `${plural(list.length, 'day')} open`);
    }
    ask(b, sel) {
      this.card = { k: 'ask', b, on: new Set(this.in(b).filter((p) => (sel ? sel.has(p.id) : ['', 'problem'].includes(this.st(p).s))).map((p) => p.id)), msg: '' };
      this.card.msg = this.message(this.card);
    }
    sent(how) {
      const c = this.card, b = this.bld(c.b), l = [...c.on].filter((id) => ['', 'problem'].includes(this.st(this.place(id)).s));
      this.host.send(c.msg, how, b.phone);
      const n = this.change(l, { s: 'asked' }, '', `Asked ${b.super || 'the super'}`);
      this.card = null;
      this.sel.clear();
      this.many = false;
      this.draft = null;
      this.say(`${how === 'copy' ? 'Copied. ' : ''}${n ? `${n} marked “Asked super”` : 'Ready to send'}`, !!n);
    }
    addPlaces() {
      const c = this.card, l = this.made(), name = c.b.trim();
      if (!this.canAdd()) return false;
      if (!this.job) this.begin({ id: uid(), name: c.j.trim() || 'Schedule', ...(c.p.trim() ? { project: c.p.trim() } : {}), phases: this.phasesNew(), buildings: [], places: [], days: [], log: [] });
      const n = this.into(name, l);
      this.card = null;
      this.keep();
      this.say(n ? `${n} added` : 'They were all there already');
    }
    /** These places in that building (made if it isn't there); the ones it has already aren't added twice. */
    into(name, l) {
      let b = this.job.buildings.find((q) => q.name.toLowerCase() === name.toLowerCase());
      if (!b) this.job.buildings.push((b = { id: uid(), name }));
      const have = new Map(this.in(b.id).map((p) => [p.n.toLowerCase(), p]));
      let n = 0;
      for (const p of l) {
        const was = have.get(p.n.toLowerCase());
        if (was) { if (p.key) was.key = p.key; continue; }
        const q = { id: uid(), b: b.id, n: p.n, f: p.f, ph: [], note: '', ...(p.key ? { key: p.key } : {}), st: {} };
        have.set(p.n.toLowerCase(), q);
        this.job.places.push(q);
        n++;
      }
      if (n) { this.write(`Added ${plural(n, 'place')} to ${name}`); this.job.places = sorted(this.job.places); }
      this.b = b.id;
      return n;
    }
    /** The drawing's phases, if it has some. */
    phasesNew() { const l = (this.host.phases && this.host.phases()) || []; return (l.length ? l : ['Phase 1']).map((name) => ({ id: uid(), name })); }
    begin(j) { this.data.list = [...this.data.list.filter((q) => !q.plain), j]; this.offer = null; this.job = j; this.data.open = j.id; this.ph = j.phases[0].id; this.b = j.buildings[0] ? j.buildings[0].id : null; this.tab = 'board'; this.sel.clear(); this.draft = this.hand = this.card = null; }
    /** One brought in from Excel. */
    add(j) {
      this.begin(norm(j));
      const h = this.host, l = h.linked && h.linked() ? h.spaces() : [], r = l.length ? follow(this.job, l) : { tied: 0, added: [] };
      this.keep();
      this.draw();
      this.say(`${plural(j.places.length, 'place')} in ${plural(j.buildings.length, 'building')} brought in${r.tied ? `, ${r.tied === j.places.length ? 'all' : r.tied} linked to the drawing` : ''}${r.added.length ? `. From the drawing too: ${r.added.length > 4 ? `${r.added.length} more` : r.added.map((x) => x.n).join(', ')}` : ''}`);
    }
    fromDrawing() {
      if (!this.job) this.begin({ id: uid(), name: 'Schedule', phases: this.phasesNew(), buildings: [], places: [], days: [], log: [] });
      this.job.dwg = 1;
      delete this.job.off;
      const n = follow(this.job, this.host.spaces()).added.length;
      if (n) this.write(`Added ${plural(n, 'place')} from the drawing`);
      if (!this.job.buildings.some((b) => b.id === this.b)) this.b = this.job.buildings[0].id;
      this.card = null;
      this.keep();
      this.say(n ? `${plural(n, 'place')} from the drawing` : 'They were all there already');
    }
    typed(e, done) {
      const el = e.target, k = el.dataset.sdIn, v = el.value, z = this.draft, c = this.card, q = (s) => this.root.querySelector(s);
      if (!k) return;
      const able = (o, b) => { if (b) b.disabled = !this.said(o); }, named = () => { const x = q('[data-file]'); if (x) x.textContent = this.fileName(); };
      const IN = {
        find: () => { this.find = v; this.refresh('log'); },
        by: () => { z.by = v; if (done) this.refresh('why'); else if (!q('[data-sd="save"]')) this.refresh('why'); },
        note: () => { z.note = v; if (this.ask4) able(z, q('[data-sd="save"]')); },
        cnote: () => { c.note = v; able(c, q('[data-sd="move"], [data-sd="unok"]')); },
        phone: () => { if (done) { this.place([...this.sel][0]).ph = v.split(',').map((s) => s.trim()).filter(Boolean); this.keep(); this.cells(); } },
        about: () => { if (done) { this.place([...this.sel][0]).note = v.trim(); this.keep(); this.cells(); } },
        n: () => { const p = this.place([...this.sel][0]); if (done && v.trim() && v.trim() !== p.n) { this.write(`${p.n} is now ${v.trim()} (${this.bld(p.b).name})`); p.n = v.trim(); this.keep(); this.cells(); } },
        cfrom: () => { c.from = v || c.from; }, cto: () => { c.to = v || c.to; },
        cb: () => { if (done) { this.ask(v); this.draw(); } },
        cs: () => { this.bld(c.b).super = v; if (done) this.asks(); },
        cp: () => { this.bld(c.b).phone = v.trim(); if (done) { this.keep(); this.draw(); } },
        cmsg: () => { c.msg = v; },
        hname: () => { this.job.phases.find((h) => h.id === el.dataset.h).name = v; if (done) this.keep(); },
        jname: () => { this.job.name = v.trim() || 'Schedule'; named(); if (done) this.keep(); },
        jproj: () => { if (v.trim()) this.job.project = v.trim(); else delete this.job.project; named(); if (done) this.keep(); },
        bname: () => { const b = this.bld(this.b); if (done && v.trim() && v.trim() !== b.name) { this.write(`${b.name} is now ${v.trim()}`); b.name = v.trim(); this.keep(); } },
        bsuper: () => { this.bld(this.b).super = v.trim(); if (done) this.keep(); }, bphone: () => { this.bld(this.b).phone = v.trim(); if (done) this.keep(); },
        okby: () => { if (v.trim()) this.job.okBy = v.trim(); else delete this.job.okBy; if (done) this.keep(); },
        tr: () => { this.tr = v; if (done) this.draw(); },
        scn: () => { c.n = v; q('[data-sd="scadd"]').disabled = !v.trim(); }, sct: () => { c.t = v; }, pp: () => { c.p = v; },
        pr: () => { c.on[el.dataset.k] = el.checked; }, prb: () => { c.b = v; named(); },
      };
      if (IN[k]) IN[k]();
      else if ('dteu'.includes(k)) { z[k] = v; if (k === 'd' && !v) z.off = true; if ('de'.includes(k)) { this.month = ''; this.span = !!z.e; } this.dated(); const by = q('[data-sd-in="by"]'); if (by && !by.value) by.value = z.by || ''; this.refresh('st', 'when', 'why'); } else if (['pj', 'pb', 'pf', 'pl', 'pt'].includes(k)) {
        c[{ pj: 'j', pb: 'b', pf: 'f', pl: 'l', pt: 'x' }[k]] = v;
        q('[data-made]').textContent = this.madeSays();
        q('[data-sd="padd"]').disabled = !this.canAdd();
      }
    }
    /** The message again, when it's as it was made (what you wrote in it stays). */
    asks() { const c = this.card; this.keep(); const m = this.message(c), t = this.root.querySelector('[data-sd-in="cmsg"]'); if (!t) return; const rest = (s) => s.slice(s.indexOf(',')); if (rest(m) === rest(c.msg)) t.value = c.msg = m; }
    /** The board's cells again; the panel (and the box typed in) stays. */
    cells() { if (this.hold) return this.later(() => this.cells()); const g = this.root.querySelector('.sd-main'); if (!g || this.tab !== 'board') return; const y = g.scrollTop, x = g.scrollLeft; g.outerHTML = this.board(); const n = this.root.querySelector('.sd-main'); n.scrollTop = y; n.scrollLeft = x; }
    /** Escape: the nearest thing open closes. false: nothing was. */
    back() {
      if (this.card) this.card = null;
      else if (this.hand) this.hand = null;
      else if (this.sel.size || this.many) { this.sel.clear(); this.many = false; this.draft = null; } else if (!this.job && this.data.list.length) return this.use(this.data.open), true;
      else return false;
      this.draw();
      return true;
    }
    /** With the mouse: an apartment pulled onto a time. (A finger or the Pencil taps one, then the time.) */
    drag() {
      let d = null;
      this.root.addEventListener('pointerdown', (e) => { const el = e.target.closest('[data-sd-chip]'); this.dragged = false; if (el && e.pointerType === 'mouse' && !e.button) d = { id: el.dataset.sdChip, ph: el.dataset.ph, x: e.clientX, y: e.clientY, text: el.querySelector('b').textContent }; });
      window.addEventListener('pointermove', (e) => {
        if (!d) return;
        if (!d.g && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) { d.g = document.createElement('div'); d.g.className = 'sd-ghost'; d.g.textContent = d.text; document.body.append(d.g); }
        if (!d.g) return;
        d.g.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
        const s = document.elementsFromPoint(e.clientX, e.clientY).map((q) => q.closest('[data-sd-slot]')).find(Boolean);
        if (d.s !== s) { if (d.s) d.s.classList.remove('over'); if (s) s.classList.add('over'); d.s = s; }
      });
      const end = (e) => { if (!d) return; const q = d; d = null; if (!q.g) return; q.g.remove(); this.dragged = true; setTimeout(() => (this.dragged = false), 50); if (q.s && e.type === 'pointerup') { this.ph = q.ph; this.put(q.id, ...q.s.dataset.sdSlot.split('|')); } };
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    }
  }
  /** In order: by building as they come, then the floors from the lowest (numbered ones after Basement and Ground), then the names. */
  function sorted(l) {
    const b = [...new Set(l.map((p) => p.b))], rank = (f) => (/^\d+$/.test(f) ? 10 + +f : /base|cellar|^b\d*$/i.test(f) ? 0 : /ground|lobby/i.test(f) ? 1 : 9999);
    return l.map((p, i) => [p, i]).sort(([x, i], [y, j]) => b.indexOf(x.b) - b.indexOf(y.b) || rank(x.f) - rank(y.f) || (x.f === y.f ? 0 : x.f < y.f ? -1 : 1) || x.n.localeCompare(y.n, undefined, { numeric: true }) || i - j).map((q) => q[0]);
  }

  PE.studio = { Studio, called, uid, norm, follow, tidy, rows, sorted, stOf, ST, ORDER, when, sayDay, sayTime, sayFloor, day, iso, plus, plural };
})();
