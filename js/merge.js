/* Two devices changed the same file: what each of them changed since it was last the same, put together (PE.merge).
 *
 * run(base, mine, theirs): each is a drawing's work as app.js keeps it (its markups, spaces, schedules, details…).
 *   base    as it was in the file both started from
 *   mine    here now, not in the file yet
 *   theirs  as the file is now
 * What only one of them changed is taken from that one, field by field: a photo added on the iPad and a status changed on the
 * PC, on the same item, are both kept. Something changed is never thrown away because the other deleted it. Changed on both,
 * to two different things: `clashes`, one for each, with this device's put in till you choose (choose()). */
(() => {
  const PE = (window.PE = window.PE || {});
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  /** '', null, false, [] and {} all say the same: nothing there. */
  const empty = (v) => v == null || v === '' || v === false || (Array.isArray(v) ? !v.length : isObj(v) && Object.keys(v).every((k) => empty(v[k])));
  /** The same, however it was written: numbers to a hundredth or so, fields with nothing in them left out, any order. */
  function same(a, b) {
    if (a === b) return true;
    if (empty(a) || empty(b)) return empty(a) && empty(b);
    if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 0.02;
    if (typeof a !== typeof b || typeof a !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k === 'style' && isObj(a[k]) && isObj(b[k]) ? !sameLook(a[k], b[k]) : !same(a[k], b[k])) return false;
    return true;
  }
  /** A markup's look: what only one of them says is filled in when a file is read (it isn't a change). */
  const sameLook = (a, b) => Object.keys(a).every((k) => !(k in b) || same(a[k], b[k]));
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  /* ---- what tells the things in a list apart; other lists are taken whole ---- */
  const KEYS = {
    photos: (x) => x.id, log: (x) => x.id, signs: (x) => x.id, schedules: (x) => x.id, tasks: (x) => x.id, files: (x) => x.id,
    jobs: (x) => x.id, buildings: (x) => x.id, places: (x) => x.id, days: (x) => x.d, scopes: (x) => x.id, // (the Scheduling Studio's)
    obs: (x) => (x.track && x.track.id) || `${x.trade || ''}|${x.con || ''}|${x.text || ''}`,
  };
  const TEAM = new Set(['subs', 'lines', 'scope', 'items', 'reqs', 'own', 'apps']); // (the Subcontractor Studio's)
  const keyFor = (k, c) => KEYS[k] || (c.path[0] === 'team' && TEAM.has(k) ? (x) => x.id : null);
  const QUIET = new Set(['doneAt', 'doneBy', 'closed', 'created', 'author', 'at', 'by', 'when', 'added', 'ed', 'locFrom', 'okBy', 'on', 'key']); // (both changed them: not worth asking about)

  /** One value. c: { path, clash(path, mine, theirs, fields) } */
  function three(b, m, t, c) {
    if (same(m, t)) return m === undefined ? t : m;
    if (same(b, m)) return t;
    if (same(b, t)) return m;
    const k = c.path[c.path.length - 1];
    if (k === 'obs' && [b, m, t].every((v) => Array.isArray(v) && v.length === m.length)) return m.map((x, i) => three(b[i], x, t[i], step(c, i))); // (the same ones, some changed)
    const key = keyFor(k, c);
    if (Array.isArray(m || t) && key && [b, m, t].every((v) => empty(v) || (Array.isArray(v) && v.every((x) => isObj(x) && key(x))))) return threeList(b || [], m || [], t || [], key, c);
    const booked = c.path[0] === 'jobs' && c.path[c.path.length - 2] === 'st'; // (a day and its time go together)
    if ([m, t].every((v) => isObj(v)) && (empty(b) || isObj(b)) && !c.whole && !booked) return threeObj(b || {}, m, t, c);
    if (!QUIET.has(k) && !c.path.includes('style') && !c.path.includes('from') && !(k === 'name' && c.path.includes('photos'))) c.clash(c.path, m, t); // (its color or line: not worth asking about)
    return m;
  }
  const pick = (o, ks) => Object.fromEntries(ks.filter((k) => o[k] !== undefined).map((k) => [k, clone(o[k])]));
  const step = (c, k) => ({ ...c, path: [...c.path, k] });
  // what's written on a photo or an item is its text, with its trade and contractor; or a list of them (obs), and the text made
  // from it (app.js: putObs). Both have lists: put together. One has: all of it from the one that changed it
  const WORDS = ['desc', 'comment', 'obs', 'trade', 'con'];
  function threeObj(b, m, t, c) {
    const out = {}, lists = [m, t].filter((x) => !empty(x.obs)).length;
    let skip = null;
    if (lists === 1) {
      const says = (x) => WORDS.map((k) => x[k]), byM = !same(says(b), says(m)), byT = !same(says(b), says(t)), from = byT && !byM ? t : m;
      if (byM && byT) c.clash([...c.path, 'words'], pick(m, WORDS), pick(t, WORDS), WORDS);
      Object.assign(out, pick(from, WORDS));
      skip = WORDS;
    } else if (lists) {
      skip = WORDS.filter((k) => k !== 'obs');
      for (const k of skip) out[k] = same(b[k], m[k]) ? t[k] : m[k]; // (made again from the list)
    }
    for (const k of new Set([...Object.keys(t), ...Object.keys(m)])) {
      if (skip && skip.includes(k)) continue;
      const v = three(b[k], m[k], t[k], step(c, k));
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  /** A list of things each with a key: added on either side, deleted on either side (unless the other changed it), changed. */
  function threeList(b, m, t, key, c, each) {
    const B = new Map(b.map((x) => [key(x), x])), M = new Map(m.map((x) => [key(x), x])), T = new Map(t.map((x) => [key(x), x])), out = [], where = new Map();
    const put = (k, v) => { where.set(k, out.length); out.push(v); };
    for (const [k, x] of T) {
      if (M.has(k)) put(k, (each || three)(B.get(k), M.get(k), x, step(c, k)));
      else if (!B.has(k) || !same(B.get(k), x)) put(k, x); // (new there, or deleted here and changed there: kept)
    }
    // what's only here goes after what it's after here
    let after = -1;
    for (const [k, x] of M) {
      if (where.has(k)) { after = where.get(k); continue; }
      if (B.has(k) && (T.has(k) || same(B.get(k), x))) continue; // (deleted there)
      out.splice(after + 1, 0, x);
      for (const [q, i] of where) if (i > after) where.set(q, i + 1);
      where.set(k, ++after);
    }
    return out;
  }

  /* ---- a markup (or a space) ---- */
  const at = (o, p) => p.split('.').reduce((v, k) => (v == null ? undefined : v[k]), o);
  const put = (o, p, v) => {
    const ks = p.split('.'), last = ks.pop();
    for (const k of ks) o = o[k] = o[k] && isObj(o[k]) ? { ...o[k] } : {};
    if (v === undefined) delete o[last];
    else o[last] = v;
  };
  // fields that go together: all of them from the one that changed what they say. says: what's compared
  const TOGETHER = [
    { name: 'status', says: ['status', 'punch.status'], also: ['doneAt', 'doneBy', 'punch.closed'] },
    { name: 'place', says: ['page', 'points', 'holes', 'breaks', 'offset', 'labelAt'], also: [] },
  ];
  function threeMark(b, m, t, c) {
    if (m.type === 'count' && t.type === 'count') return threeCount(b, m, t, c);
    const B = clone(b || {}), M = clone(m), T = clone(t), took = [];
    if (M.demoPts && T.demoPts) { T.demoPts = clone(M.demoPts); if (M.demoPtsBy) T.demoPtsBy = clone(M.demoPtsBy); else delete T.demoPtsBy; } // (the old one's out, said on both)
    for (const g of TOGETHER) {
      const all = [...g.says, ...g.also], of = (o) => g.says.map((p) => at(o, p)), [vb, vm, vt] = [B, M, T].map(of), byM = !same(vb, vm), byT = !same(vb, vt);
      let from = null;
      if (byM && byT && !same(vm, vt)) {
        const of2 = (o) => Object.fromEntries(all.filter((p) => at(o, p) !== undefined).map((p) => [p, at(o, p)]));
        c.clash([...c.path, g.name], of2(m), of2(t), all);
        from = m;
      } else if (byM !== byT) from = byM ? m : t;
      if (!from) continue;
      took.push([all, from]);
      for (const p of all) for (const o of [B, M, T]) if (at(o, p) !== undefined) put(o, p, undefined);
    }
    const out = threeObj(B, M, T, c);
    for (const [all, from] of took) for (const p of all) if (at(from, p) !== undefined) put(out, p, clone(at(from, p)));
    return out;
  }
  /** A count: its points each a thing of its own, with when and by whom each was checked off. */
  function threeCount(b, m, t, c) {
    const dots = (a) => {
      const seen = new Map();
      return ((a && a.points) || []).map((p, i) => {
        const k0 = `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`, n = seen.get(k0) || 0;
        seen.set(k0, n + 1);
        return { id: `${k0},${n}`, p, done: (a.donePts && a.donePts[i]) || '', by: (a.donePtsBy && a.donePtsBy[i]) || '', old: (a.demoPts && a.demoPts[i]) || '', oldBy: (a.demoPtsBy && a.demoPtsBy[i]) || '' };
      });
    };
    const bare = (a) => { if (!a) return a; const { points, donePts, donePtsBy, demoPts, demoPtsBy, ...x } = a; return x; };
    const list = threeList(dots(b), dots(m), dots(t), (x) => x.id, { path: [...c.path, 'points'], clash: () => {} }), out = threeMark({ ...bare(b), type: '' }, { ...bare(m), type: '' }, { ...bare(t), type: '' }, c);
    out.type = 'count';
    out.points = list.map((x) => x.p);
    const done = {}, by = {}, old = {}, oldBy = {};
    list.forEach((x, i) => { if (x.done) done[i] = x.done; if (x.by) by[i] = x.by; if (x.old) old[i] = x.old; if (x.oldBy) oldBy[i] = x.oldBy; });
    if (out.demo && Object.keys(old).length) out.demoPts = old;
    if (out.demo && Object.keys(oldBy).length) out.demoPtsBy = oldBy;
    if (Object.keys(done).length) out.donePts = done;
    if (Object.keys(by).length) out.donePtsBy = by;
    if (out.status === 'Completed' && Object.keys(done).length < list.length && Object.keys(done).length) { out.status = ''; delete out.doneAt; delete out.doneBy; } // (points added there, not done yet)
    return out;
  }

  /* ---- a whole drawing ---- */
  /** What's compared of a markup: not where it is in its file, nor what the app works out by itself. */
  const bare = (a) => {
    const { origin, created, legend, ...o } = a;
    if (legend) { const { rows, ...l } = legend; o.legend = l; }
    if (o.link && o.link.label) { const { label, ...l } = o.link; o.link = l; }
    return o;
  };
  const sameMark = (a, b) => same(bare(a), bare(b));
  /** A viewport has no id of its own in the file: where it is tells it. */
  const idOf = (a) => (a.type === 'viewport' ? `vp|${a.page}|${(a.points || []).flat().map((v) => Math.round(v)).join()}` : a.id);

  /** A list of names (trades, contractors, phases): what was added on either side, less what was taken out on either. */
  function names(b, m, t) {
    const [B, M, T] = [b, m, t].map((l) => new Set(l || [])), out = (t || []).filter((x) => M.has(x) || !B.has(x));
    for (const x of m || []) if (!T.has(x) && !B.has(x)) out.push(x);
    return out;
  }

  /** opts: { host: 'theirs' | 'mine' } the one whose PDF it goes on with (its markups keep their places in it).
   *  { live: true }: two windows of one drawing (js/windows.js): what isn't in one was taken out there. */
  function run(base, mine, theirs, opts) {
    const host = (opts && opts.host) || 'theirs', live = !!(opts && opts.live), clashes = [], news = { theirs: 0, mine: 0, kept: 0 };
    const both = []; // (the ones made of the two)
    const ctx = (id, path) => ({ path, clash: (q, m, t, fields) => clashes.push({ id, path: id ? q.slice(1) : q, mine: clone(m), theirs: clone(t), ...(fields ? { fields } : {}) }) });
    // another program can save the PDF without what PDFSmith keeps in it besides its markups: that isn't you deleting it all
    const spaces = (w) => w.annots.filter((a) => a.type === 'space'), OURS = ['itemTypes', 'trades', 'cons', 'schedules', 'tasks', 'jobs', 'team'];
    if (!live && spaces(base).length && !spaces(theirs).length && OURS.every((k) => empty(theirs[k]))) {
      theirs = { ...theirs, ...Object.fromEntries([...OURS, 'conFor', 'phases', 'tiers', 'locFrom', 'spaceOrder', 'sheetIndex', 'sheetRuns'].map((k) => [k, base[k]])), annots: [...theirs.annots, ...spaces(base)] };
    }
    // (a PDFSmith from before the room checklists saved it: they weren't taken off either)
    if (!live && !empty(base.tasks) && empty(theirs.tasks)) {
      const had = new Map(spaces(base).map((a) => [idOf(a), a]));
      theirs = { ...theirs, tasks: base.tasks, annots: theirs.annots.map((a) => { const b = a.type === 'space' && had.get(idOf(a)); return b && b.space.chk && !a.space.chk ? { ...a, space: { ...a.space, chk: b.space.chk } } : a; }) };
    }
    const map = (w) => new Map(w.annots.map((a) => [idOf(a), a])), B = map(base), M = map(mine), T = map(theirs), annots = [];
    const from = (a, who) => { const x = { ...a }; if (who !== host && !live) delete x.origin; return x; };
    for (const [id, t] of T) {
      const m = M.get(id), b = B.get(id);
      if (!m) {
        if (!b) news.theirs++;
        else if (sameMark(b, t)) { news.mine++; continue; } // deleted here
        else news.kept++; // deleted here, changed there: it stays
        annots.push(from(t, 'theirs'));
        continue;
      }
      const byT = !b || !sameMark(b, t), byM = !b || !sameMark(b, m), o = (host === 'theirs' ? t : m).origin;
      if (byT && !sameMark(m, t)) news.theirs++;
      if (byM && !sameMark(m, t)) news.mine++;
      const x = sameMark(m, t) || !byT ? { ...m } : !byM ? { ...t } : { ...threeMark(b && bare(b), bare(m), bare(t), ctx(m.id, [id])), created: m.created || t.created };
      if (byM && byT && !sameMark(m, t)) both.push(m.id);
      if (m.legend) x.legend = { ...m.legend, ...x.legend };
      if (m.type === 'viewport') x.id = m.id;
      if (o) x.origin = o;
      else delete x.origin;
      annots.push(x);
    }
    // only here: new, or changed after it was deleted there
    for (const [id, m] of M) {
      if (T.has(id)) continue;
      const b = B.get(id);
      if (b && sameMark(b, m)) { news.theirs++; continue; } // deleted there
      if (b) news.kept++;
      else news.mine++;
      annots.push(from(m, 'mine'));
    }
    const ids = new Set();
    for (const a of annots) {
      if (a.type === 'viewport') for (let k = 2, id = a.id; ids.has(a.id); k++) a.id = `${id}-${k}`; // (numbered by their places in each file)
      ids.add(a.id);
    }

    /* what isn't a markup: field by field too; the newer of two that are made in one go */
    const out = { annots };
    const seen = (k) => { if (!same(base[k], theirs[k]) && !same(mine[k], theirs[k])) news.theirs++; if (!same(base[k], mine[k]) && !same(mine[k], theirs[k])) news.mine++; };
    const there = (k) => (!live && empty(theirs[k]) ? base[k] : theirs[k]); // (nothing in the file: never saved there, or lost)
    for (const k of ['trades', 'cons']) { seen(k); out[k] = names(base[k], mine[k], there(k)); }
    for (const k of ['itemTypes', 'conFor']) { seen(k); out[k] = three(base[k], mine[k], there(k), ctx(null, [k])) || {}; }
    {
      const [b, m, t] = [base, mine, { phases: there('phases') }].map((w) => w.phases || {});
      seen('phases');
      out.phases = { list: names(b.list, m.list, t.list), of: three(b.of || {}, m.of || {}, t.of || {}, ctx(null, ['phases', 'of'])) || {} };
    }
    seen('schedules');
    out.schedules = threeList(base.schedules || [], mine.schedules || [], there('schedules') || [], KEYS.schedules, ctx(null, ['schedules']));
    seen('tasks');
    out.tasks = threeList(base.tasks || [], mine.tasks || [], there('tasks') || [], KEYS.tasks, ctx(null, ['tasks']));
    seen('jobs');
    out.jobs = threeList(base.jobs || [], mine.jobs || [], there('jobs') || [], KEYS.jobs, ctx(null, ['jobs']));
    {
      // the subcontractors: field by field; what each drawing showed, as it was looked at last
      const w = [base.team, mine.team, there('team')].map((x) => x || null), src = new Map();
      seen('team');
      for (const x of w.flatMap((q) => (q && q.src) || [])) if (!src.has(x.id) || String(x.at || '') > String(src.get(x.id).at || '')) src.set(x.id, x);
      const [b, m, t] = w.map((q) => q && Object.fromEntries(Object.entries(q).filter(([k]) => k !== 'src'))), got = three(b, m, t, ctx(null, ['team']));
      out.team = got ? { ...got, src: [...src.values()] } : null;
      out.subsOf = three(base.subsOf || null, mine.subsOf || null, there('subsOf') || null, { path: ['subsOf'], whole: true, clash() {} }) || null; // (on a drawing: which team it's in)
    }
    out.tiers = !same(base.tiers, mine.tiers) ? names(base.tiers, theirs.tiers, mine.tiers) : theirs.tiers || mine.tiers;
    out.locFrom = !same(base.locFrom, mine.locFrom) ? mine.locFrom : theirs.locFrom;
    const last = (k, when) => (when(mine[k]) >= when(theirs[k]) ? mine : theirs);
    out.spaceOrder = last('spaceOrder', (o) => (o && o.when) || '').spaceOrder;
    const ix = last('sheetIndex', (o) => (o && o.when) || '');
    Object.assign(out, { sheetIndex: ix.sheetIndex, sheetRuns: ix.sheetRuns });
    // the scales: one that isn't in the file says nothing (a sheet with nothing measured on it)
    const unit = (x) => x && { u: Math.round(x.unitsPerPt * 1e7), unit: x.unit }, scale = (b, m, t, k) => {
      if (!t || !m || same(unit(m), unit(t))) return m || t;
      if (same(unit(b), unit(m))) return t;
      if (!same(unit(b), unit(t))) clashes.push({ id: null, path: ['scales', k], mine: clone(m), theirs: clone(t) });
      return m;
    };
    const S = [base, mine, theirs].map((w) => w.scales || { pages: {} });
    out.scales = { all: scale(S[0].all, S[1].all, S[2].all, 'all'), pages: {} };
    for (const k of new Set([...Object.keys(S[1].pages || {}), ...Object.keys(S[2].pages || {})])) out.scales.pages[k] = scale(...S.map((x) => (x.pages || {})[k]), k);
    // page labels, one by one; the bookmarks as they are on the one that changed them
    const L = [base, mine, theirs].map((w) => w.labels || null);
    out.labels = !same(L[0], L[1]) && !same(L[0], L[2]) && L.every((l) => l && l.length === L[1].length) ? L[1].map((x, i) => (x !== L[0][i] ? x : L[2][i])) : !same(L[0], L[1]) ? L[1] : L[2];
    seen('labels');
    const K = [base, mine, theirs].map((w) => w.bookmarks || null);
    out.bookmarks = three(K[0], K[1], K[2], { ...ctx(null, ['bookmarks']), whole: true });
    seen('bookmarks');
    const F = [base, mine, theirs].map((w) => w.files || []);
    out.files = threeList(...F, KEYS.files, ctx(null, ['files']));
    seen('files');
    out.layers = [...(theirs.layers || []), ...(mine.layers || []).filter((l) => !(theirs.layers || []).some((x) => x.name === l.name) && !(base.layers || []).some((x) => x.name === l.name))];
    return { ...out, clashes, news, both };
  }

  /** One of a clash's two (or what you make of them) put in: into o, the thing it's in. */
  function choose(o, { path, fields }, v) {
    const find = (l, name, k) => (typeof k === 'number' ? k : l.findIndex((x) => ((path[0] !== 'team' && KEYS[name]) || ((y) => y.id))(x) === k));
    for (const [i, k] of path.slice(0, -1).entries()) {
      o = Array.isArray(o) ? o[find(o, path[i - 1], k)] : o[k];
      if (!o) return;
    }
    if (fields) {
      for (const p of fields) if ((v && v[p] !== undefined) || at(o, p) !== undefined) put(o, p, v ? clone(v[p]) : undefined);
      return;
    }
    const k = path[path.length - 1];
    if (Array.isArray(o)) {
      const i = find(o, path[path.length - 2], k);
      if (i >= 0) o[i] = clone(v);
    } else if (v === undefined) delete o[k];
    else o[k] = clone(v);
  }

  /** The same work, all of it (a drawing's, as it's kept): nothing to save. */
  function sameWork(a, b) {
    const list = (w) => new Map(w.annots.map((x) => [idOf(x), x])), A = list(a), B = list(b);
    if (A.size !== B.size) return false;
    for (const [id, x] of A) if (!B.has(id) || !sameMark(x, B.get(id))) return false;
    return ['trades', 'cons', 'conFor', 'itemTypes', 'phases', 'schedules', 'tasks', 'jobs', 'team', 'tiers', 'locFrom', 'spaceOrder', 'sheetIndex', 'scales', 'labels', 'bookmarks', 'files'].every((k) => same(a[k], b[k]));
  }

  PE.merge = { run, choose, same, sameMark, sameWork };
})();
