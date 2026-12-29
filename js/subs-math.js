/* PDFSmith — Subcontractor Studio: what it holds, and every number on it (PE.subs). Its window: js/subs.js; its PDFs and
 * Excel files: js/subs-files.js; where it's kept and opened from: js/app.js.
 * A team, in a PDF of its own (contracts and payments never go in a drawing's PDF):
 * { id, name, owner, arch, what, cdate, no, ret (%), cents, cert,
 *   subs: [{ id, name, trade, csi, who, phone, email, signed (the contract), date, ret, ins (insurance runs out),
 *     lines: [{ id, t, v, d0 (billed before PDFSmith), co, tie: [what the tracker counts] }],
 *     scope: [{ id, t, items: [{ id, t, kid, yn, alt, com }] }],
 *     reqs: [{ id, no, to, s, ret, amts: { line: { a, b (they ask: work, stored), e, f (we approve; none: worked out) } }, papers, file, by, due, held, paid }] }],
 *   duty: { schedule: { n (its name), f, i, r (who furnishes, installs, removes the old: a sub, 'us', 'own', '-' or '') } },
 *   own: [{ id, t, v, d0, co, from: ['sub/line'] }], the contract with the owner,
 *   apps: [{ id, no, to, date, ret, s, hand, handf (typed in: this period, stored), none: { sub: 1 }, lines (once sent) }],
 *   src: [{ id, key, name, at, scheds, items, trades, cons }] }: what each drawing showed when it was last looked at. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const uid = () => Math.random().toString(36).slice(2, 10), sum = (l, f) => l.reduce((a, x) => a + (f(x) || 0), 0);
  const DAY = /^\d{4}-\d\d-\d\d$/, iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const today = () => iso(new Date()), monthEnd = (d, n = 0) => { const [y, m] = d.split('-').map(Number); return iso(new Date(y, m + n, 0)); };
  const mdy = (d) => { if (!DAY.test(d || '')) return ''; const [y, m, n] = d.split('-').map(Number); return `${m}/${n}/${y}`; };
  const DUTY = [['f', 'Furnish'], ['i', 'Install'], ['r', 'Remove old']], ANY = { us: 'Our own crew', own: 'Owner', '-': 'Not needed' };

  /* ---------- amounts: whole dollars, or with cents once one has them ---------- */
  const round = (n, t) => { const k = t && t.cents ? 100 : 1; return Math.round((n + (n < 0 ? -1e-9 : 1e-9)) * k) / k || 0; };
  /** What's typed in as an amount: "$4,200", "(300)", "4200.50". null: it isn't one. */
  function amount(v) {
    if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) / 100 : null;
    const s = String(v == null ? '' : v).replace(/[\s$\u00a0]/g, '');
    if (!s || /^[-–—]$/.test(s)) return 0;
    const m = /^(\()?([-–]?)(\d[\d,]*|(?=\.))(\.\d+)?\)?$/.exec(s);
    return m ? Math.round(+((m[3] || '0').replace(/,/g, '') + (m[4] || '')) * 100) / 100 * (m[1] || m[2] ? -1 : 1) : null;
  }
  const say = (n, t) => (n < 0 ? '-' : '') + Math.abs(round(n, t)).toLocaleString('en-US', t && t.cents ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 });
  const money = (n, t) => say(n, t).replace(/^(-?)/, '$1$'), pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '');

  /* ---------- what the drawings show ---------- */
  /** Everything the Completion tracker counts, over all its drawings: id → { id, name, trade, work, n, done, at: [[place, done, of, key, drawing]] } */
  function counts(t) {
    const m = new Map();
    for (const d of t.src) for (const x of d.items) {
      const e = m.get(x.id) || m.set(x.id, { ...x, n: 0, done: 0, at: [], sched: [] }).get(x.id);
      e.n += x.n;
      e.done += x.done;
      e.sched.push(...(x.sched || []));
      e.at.push(...(x.at || []).map((a) => [a[0], a[1], a[2], a[3], d.id]));
    }
    return m;
  }
  /** What a line of a sub's SOV is checked against: null (nothing), or { n, done, p: how much of it is done, at, names } */
  function field(t, line, all = counts(t)) {
    const l = (line.tie || []).map((id) => all.get(id)).filter(Boolean);
    if (!l.length) return null;
    const at = new Map();
    for (const x of l) for (const a of x.at) { const e = at.get(a[0]) || at.set(a[0], [a[0], 0, 0, a[3], a[4]]).get(a[0]); e[1] += a[1]; e[2] += a[2]; }
    const n = sum(l, (x) => x.n), done = sum(l, (x) => x.done);
    return { n, done, p: n ? done / n : 0, at: [...at.values()], names: l.map((x) => x.name + (x.work === 'Demo' ? ', old' : '')) };
  }
  /** Every schedule read from the drawings, once. */
  function schedules(t) {
    const m = new Map();
    for (const d of t.src) for (const s of d.scheds) { const e = m.get(s.id); if (e) e.n += s.n; else m.set(s.id, { ...s, src: d.id }); }
    return [...m.values()];
  }
  const has = (t, id) => schedules(t).map((s) => [s, DUTY.filter(([k]) => ((t.duty[s.id] || {})[k] || '') === id)]).filter((x) => x[1].length);
  /** A schedule's furnishing or installing (or removing, where there are old ones) that nobody has. */
  const nobody = (t) => schedules(t).map((s) => [s, DUTY.filter(([k]) => !(t.duty[s.id] || {})[k] && (k !== 'r' || s.old))]).filter((x) => x[1].length);

  /* ---------- a sub ---------- */
  const last = (s) => s.reqs[s.reqs.length - 1] || null, shut = (r) => r.s !== 'review', part = (n, r) => (n * r) / 100;
  /** One line of a req: { v, d (before), a, b (asked), e, f (given), p (done in the field, or null), over, fair, left } */
  function row(t, s, r, x, all) {
    const amt = (r && r.amts[x.id]) || {}, k = r ? s.reqs.indexOf(r) : s.reqs.length, d = (x.d0 || 0) + sum(s.reqs.slice(0, k), (q) => (q.amts[x.id] || {}).e || 0), left = x.v - d;
    const in_ = (n) => (x.v < 0 ? Math.max(Math.min(n, -d), left) : Math.max(Math.min(n, left), -d)), fl = field(t, x, all), a = amt.a || 0, b = amt.b || 0;
    const fair = fl && fl.n ? Math.max(0, in_(round(fl.p * x.v, t) - d)) : null, over = fair != null && a > 0 && x.v > 0 && (d + a) / x.v > fl.p + 0.02;
    // (never more than what's left of the line, unless it was approved that way before the line changed)
    const was = r && shut(r), e = amt.e != null ? (was ? amt.e : in_(amt.e)) : in_(over ? fair : a), room = Math.max(0, x.v - d - e), f = amt.f != null ? (was ? amt.f : Math.min(amt.f, room)) : Math.min(b, room);
    return { x, v: x.v, d, a, b, e, f, g: d + e + f, ag: d + a + b, field: fl, fair, over, left, past: x.v > 0 && a + b > left + 0.005 };
  }
  /** A req's sums: the contract, what was billed, retainage, and what's paid now. No req: as it stood after the last one. */
  function sums(t, s, r = last(s), all = counts(t)) {
    const l = s.lines.map((x) => row(t, s, r, x, all)), ret = r ? r.ret : s.ret, k = r ? s.reqs.indexOf(r) : s.reqs.length;
    const held = (f, p = ret) => sum(l, (y) => round(part(f(y), p), t)), first = s.reqs.length ? s.reqs[0].ret0 : null, open = sum(s.lines, (x) => (x.d0 || 0) - round(part(x.d0 || 0, first != null ? first : s.ret), t));
    const before = round(open + sum(s.reqs.slice(0, k), (q) => q.due || 0), { cents: 1 }), g = sum(l, (y) => y.g), kept = held((y) => y.g), orig = sum(s.lines, (x) => (x.co ? 0 : x.v)), co = sum(s.lines, (x) => (x.co ? x.v : 0));
    const asked = sum(l, (y) => y.ag) - held((y) => y.ag) - before;
    return { l, orig, co, sum: orig + co, d: sum(l, (y) => y.d), a: sum(l, (y) => y.a), b: sum(l, (y) => y.b), e: sum(l, (y) => y.e), f: sum(l, (y) => y.f), g, held: r && r.s !== 'review' && r.held != null ? r.held : kept, before, due: r ? round(r.s !== 'review' && r.due != null ? r.due : g - kept - before, { cents: 1 }) : 0, asked: r ? round(asked, { cents: 1 }) : 0, ret };
  }
  /** What's kept with it once it's approved: its amounts as given, what's due, what's held. */
  function approve(t, s, r, who) {
    const m = sums(t, s, r);
    for (const y of m.l) { const o = { a: y.a, b: y.b, e: round(y.e, t), f: round(y.f, t) }; if (y.field) o.p = Math.round(y.field.p * 100); if (o.a || o.b || o.e || o.f || o.p != null) r.amts[y.x.id] = o; else delete r.amts[y.x.id]; }
    Object.assign(r, { s: 'ok', due: m.due, held: m.held, okAt: new Date().toISOString(), okBy: who || '' });
    return m.due;
  }
  const paidOf = (t, s) => { const first = s.reqs.length ? s.reqs[0].ret0 : null; return sum(s.lines, (x) => (x.d0 || 0) - round(part(x.d0 || 0, first != null ? first : s.ret), t)) + sum(s.reqs.filter((r) => r.s === 'paid'), (r) => r.due); };
  const PAPERS = [['req', 'Signed req'], ['lien', 'Lien waiver']];
  /** What's missing from a req's papers. */
  const missing = (s, r) => [...PAPERS.filter(([k]) => !(r.papers || {})[k]).map((x) => x[1]), ...(!s.ins || s.ins < today() ? [s.ins ? 'Insurance ran out' : 'Insurance'] : [])];
  function newReq(t, s, no) {
    const l = last(s), a = cur(t);
    const r = { id: uid(), no: no || (l ? l.no + 1 : 1), to: a.to, s: 'review', ret: l ? l.ret : s.ret, amts: {}, papers: {}, at: new Date().toISOString() };
    if (!l) r.ret0 = s.ret;
    s.reqs.push(r);
    return r;
  }

  /* ---------- the owner's: our own application ---------- */
  /** The one being put together now. */
  function cur(t) {
    const l = t.apps[t.apps.length - 1];
    if (l && l.s === 'draft') return l;
    t.apps.push({ id: uid(), no: l ? l.no + 1 : 1, to: l ? monthEnd(l.to, 1) : monthEnd(today()), date: today(), ret: l ? l.ret : t.ret, s: 'draft', hand: {}, handf: {}, none: {} });
    return t.apps[t.apps.length - 1];
  }
  const before = (t, a) => t.apps[t.apps.indexOf(a) - 1] || null;
  /** Where a sub is this month: 'review', 'ok' (approved, to pay), 'paid', 'none' (not in yet), 'skip' (none this month), 'end' (all billed and paid), 'new' (no contract yet). */
  function where(t, s) {
    const r = last(s), a = cur(t), p = before(t, a);
    if (r && r.s === 'review') return 'review';
    if (r && r.s === 'ok') return 'ok';
    if (r && (!p || r.to > p.to)) return 'paid';
    if (!s.lines.some((x) => x.v)) return 'new';
    if (a.none[s.id]) return 'skip';
    const m = sums(t, s);
    return r && m.g >= m.sum && !m.held ? 'end' : 'none';
  }
  const SAYS = { new: 'No SOV yet', none: 'Not in yet', skip: 'None this month', review: 'To review', ok: 'Approved, to pay', paid: 'Paid', end: 'All paid' };
  /** Approved since our last application: what it gave is in this one. */
  const fresh = (t, s) => { const r = last(s), p = before(t, cur(t)); return !!r && shut(r) && (!p || r.to > p.to); };
  /** Whether what a sub billed is settled for this application (approved, or nothing this month). */
  const settled = (t, s) => { const r = last(s); return r && !shut(r) ? false : fresh(t, s) || !s.lines.some((x) => x.v) || !!cur(t).none[s.id] || where(t, s) === 'end'; };

  /** Our G703's lines for an application: { x, no, v, d, e, f, g, src: where it comes from, subs, wait } */
  function ours(t, a = cur(t)) {
    const all = counts(t), prev = before(t, a), was = (x) => { const q = prev && prev.lines && prev.lines[x.id]; return q ? q.d + q.e : prev ? 0 : x.d0 || 0; };
    const done = new Map(); // a sub's line → { w: done to date, f: stored, how }
    if (a.s === 'draft') for (const s of t.subs) {
      const r = last(s), ok = fresh(t, s) || where(t, s) === 'end';
      for (const x of s.lines) {
        const y = row(t, s, r, x, all), sofar = r && r.s === 'review' ? y.d : y.d + (r ? y.e : 0);
        if (ok) done.set(`${s.id}/${x.id}`, { w: sofar, f: y.f, v: x.v, how: 'req' });
        else done.set(`${s.id}/${x.id}`, y.field && y.field.n ? { w: Math.max(sofar, round(y.field.p * x.v, t)), f: 0, v: x.v, how: 'field' } : { w: sofar, f: r && r.s !== 'review' ? y.f : 0, v: x.v, how: 'same' });
      }
    }
    return t.own.map((x, i) => {
      const o = { x, no: i + 1, v: x.v, d: was(x), e: 0, f: 0, subs: [], wait: false };
      const kept = a.lines && a.lines[x.id];
      if (kept) return { ...o, ...kept, g: kept.d + kept.e + kept.f, src: 'sent' };
      const cap = (n) => (x.v < 0 ? Math.max(Math.min(n, 0), x.v - o.d) : Math.max(0, Math.min(n, x.v - o.d))), l = (x.from || []).map((k) => done.get(k)).filter(Boolean), V = sum(l, (q) => q.v);
      o.subs = [...new Set((x.from || []).filter((k) => done.has(k)).map((k) => k.split('/')[0]))].map((id) => t.subs.find((s) => s.id === id));
      if (l.length && V) {
        o.e = o.auto = cap(round((x.v * sum(l, (q) => q.w)) / V, t) - o.d);
        o.f = Math.min(round((x.v * sum(l, (q) => q.f)) / V, t), Math.max(0, x.v - o.d - o.e));
        o.wait = o.subs.some((s) => !settled(t, s));
        o.src = l.some((q) => q.how === 'req') ? (l.some((q) => q.how === 'field') ? 'both' : 'req') : l.some((q) => q.how === 'field') ? 'field' : 'same';
      } else o.src = 'hand';
      if (a.hand[x.id] != null) { o.e = cap(a.hand[x.id]); if (o.src !== 'hand') { o.typed = 1; o.wait = false; } }
      if (a.handf[x.id] != null) o.f = Math.max(0, Math.min(a.handf[x.id], x.v - o.d - o.e));
      o.g = o.d + o.e + o.f;
      return o;
    });
  }
  /** Its sums, as on the cover: 1 to 9. */
  function app(t, a = cur(t)) {
    const l = ours(t, a), k = t.apps.indexOf(a), r = (n) => round(part(n, a.ret), t), G = sum(l, (y) => y.g), V = sum(l, (y) => y.v), held = sum(l, (y) => r(y.g)), first = t.apps[0], opened = first.ret0 != null ? first.ret0 : t.ret;
    const was = sum(t.own, (x) => (x.d0 || 0) - round(part(x.d0 || 0, opened), t)) + sum(t.apps.slice(0, k), (q) => q.due || 0), cos = l.filter((y) => y.x.co), now = (y) => (y.x.app || a.id) === a.id;
    const add = (f) => ({ up: sum(cos.filter((y) => f(y) && y.v > 0), (y) => y.v), down: sum(cos.filter((y) => f(y) && y.v < 0), (y) => -y.v) });
    return { a, l, V, co: sum(cos, (y) => y.v), G, held, work: sum(l, (y) => r(y.d + y.e)), before: round(was, { cents: 1 }), due: a.s !== 'draft' && a.due != null ? a.due : round(G - held - was, { cents: 1 }), waiting: a.s === 'draft' ? t.subs.filter((s) => l.some((y) => y.wait && y.subs.includes(s)) && !settled(t, s)) : [], cos: { was: add((y) => !now(y)), now: add(now) } };
  }
  /** Sent to the owner: its amounts stay as they are, and the next one starts from them. */
  function send(t, a) {
    const o = app(t, a);
    a.lines = Object.fromEntries(o.l.map((y) => [y.x.id, { d: y.d, e: round(y.e, t), f: round(y.f, t) }]));
    Object.assign(a, { s: 'sent', due: o.due, held: o.held, at: new Date().toISOString() });
    if (t.apps[0] === a) a.ret0 = t.ret;
    return cur(t);
  }

  /** The whole job, at a glance. */
  function board(t) {
    const all = counts(t), l = t.subs.map((s) => ({ s, st: where(t, s), m: sums(t, s, last(s), all) }));
    for (const x of l) x.pay = x.st === 'review' || x.st === 'ok' ? x.m.due : 0;
    return { l, sum: sum(l, (x) => x.m.sum), paid: sum(l, (x) => paidOf(t, x.s)), held: sum(l, (x) => x.m.held), pay: sum(l, (x) => x.pay) };
  }

  /* ---------- a team ---------- */
  /** One read from a file, made whole. */
  function norm(j) {
    if (!j || typeof j !== 'object' || !j.id) return null;
    const l = (x) => (Array.isArray(x) ? x.filter((q) => q && typeof q === 'object') : []), S = (x) => (x == null ? '' : String(x)), O = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), N = (x) => (isFinite(+x) ? +x : 0), D = (x) => (DAY.test(x) ? x : '');
    const opt = (o, ks) => Object.fromEntries(ks.filter((k) => o[k]).map((k) => [k, S(o[k])])), nums = (o) => Object.fromEntries(Object.entries(O(o)).filter(([, v]) => v != null && isFinite(+v)).map(([k, v]) => [k, +v])), ret = (x, or) => (x == null || !isFinite(+x) ? or : Math.max(0, Math.min(100, +x)));
    const tr = ret(j.ret, 5), line = (x) => ({ id: S(x.id), t: S(x.t), v: N(x.v), ...(N(x.d0) ? { d0: N(x.d0) } : {}), ...(x.co ? { co: 1 } : {}) });
    const subs = l(j.subs).filter((s) => s.id).map((s) => ({
      id: S(s.id), name: S(s.name), trade: S(s.trade), ...opt(s, ['csi', 'who', 'phone', 'email', 'note']), ...(s.signed != null ? { signed: N(s.signed) } : {}), ...(D(s.date) ? { date: s.date } : {}), ...(D(s.ins) ? { ins: s.ins } : {}), ret: ret(s.ret, tr),
      lines: l(s.lines).filter((x) => x.id).map((x) => ({ ...line(x), ...(Array.isArray(x.tie) && x.tie.length ? { tie: [...new Set(x.tie.map(S))] } : {}) })),
      scope: l(s.scope).filter((x) => x.id).map((x) => ({ id: S(x.id), t: S(x.t), items: l(x.items).filter((q) => q.id).map((q) => ({ id: S(q.id), t: S(q.t), ...(q.kid ? { kid: 1 } : {}), yn: ['Y', 'N', 'N/A'].includes(q.yn) ? q.yn : '', ...(q.alt ? { alt: S(q.alt) } : {}), ...(q.com ? { com: S(q.com) } : {}) })) })),
      reqs: l(s.reqs).filter((r) => r.id).map((r) => ({ id: S(r.id), no: N(r.no) || 1, to: D(r.to) || today(), s: ['review', 'ok', 'paid'].includes(r.s) ? r.s : 'review', ret: ret(r.ret, tr), ...(r.ret0 != null ? { ret0: ret(r.ret0, tr) } : {}), at: S(r.at), amts: Object.fromEntries(Object.entries(O(r.amts)).map(([k, v]) => [k, nums(v)])), papers: Object.fromEntries(Object.entries(O(r.papers)).filter(([, v]) => v).map(([k]) => [k, 1])),
        ...(O(r.file).name ? { file: { name: S(r.file.name), size: N(r.file.size) } } : {}), ...opt(r, ['by', 'okAt', 'okBy', 'note']), ...(r.due != null && r.s !== 'review' ? { due: N(r.due), held: N(r.held) } : {}), ...(r.s === 'paid' ? { paid: { d: D(O(r.paid).d) || today(), how: S(O(r.paid).how) } } : {}) })).sort((a, b) => a.no - b.no),
    }));
    return {
      id: S(j.id), name: S(j.name) || 'Project', ...opt(j, ['owner', 'arch', 'what', 'no', 'cert']), ...(D(j.cdate) ? { cdate: j.cdate } : {}), ret: tr, ...(j.cents ? { cents: 1 } : {}), subs,
      duty: Object.fromEntries(Object.entries(O(j.duty)).map(([k, v]) => [k, { ...opt(O(v), ['n']), ...Object.fromEntries(DUTY.map(([d]) => [d, S(O(v)[d])])) }])),
      own: l(j.own).filter((x) => x.id).map((x) => ({ ...line(x), ...(x.app ? { app: S(x.app) } : {}), from: (Array.isArray(x.from) ? x.from : []).map(S).filter((k) => { const [a, b] = k.split('/'), s = subs.find((q) => q.id === a); return s && s.lines.some((q) => q.id === b); }) })),
      apps: l(j.apps).filter((a) => a.id).map((a) => ({ id: S(a.id), no: N(a.no) || 1, to: D(a.to) || monthEnd(today()), date: D(a.date) || today(), ret: ret(a.ret, tr), ...(a.ret0 != null ? { ret0: ret(a.ret0, tr) } : {}), s: ['draft', 'sent', 'paid'].includes(a.s) ? a.s : 'draft', hand: nums(a.hand), handf: nums(a.handf), none: Object.fromEntries(Object.entries(O(a.none)).filter(([, v]) => v).map(([k]) => [k, 1])), ...(a.s === 'sent' || a.s === 'paid' ? { lines: Object.fromEntries(Object.entries(O(a.lines)).map(([k, v]) => [k, { d: N(O(v).d), e: N(O(v).e), f: N(O(v).f) }])), due: N(a.due), held: N(a.held), at: S(a.at) } : {}) })).sort((a, b) => a.no - b.no || (a.s === 'draft') - (b.s === 'draft')),
      src: l(j.src).filter((d) => d.id).map((d) => ({ id: S(d.id), ...opt(d, ['key']), name: S(d.name), at: S(d.at), scheds: l(d.scheds).filter((x) => x.id).map((x) => ({ id: S(x.id), name: S(x.name), sheet: S(x.sheet), n: N(x.n), ...(x.old ? { old: 1 } : {}), types: (Array.isArray(x.types) ? x.types : []).filter(Array.isArray).map((q) => q.map(S)) })),
        items: l(d.items).filter((x) => x.id).map((x) => ({ id: S(x.id), name: S(x.name), trade: S(x.trade), tk: S(x.tk), work: S(x.work), n: N(x.n), done: N(x.done), ...(Array.isArray(x.sched) && x.sched.length ? { sched: x.sched.map(S) } : {}), at: (Array.isArray(x.at) ? x.at : []).filter(Array.isArray).map((a) => [S(a[0]), N(a[1]), N(a[2]), S(a[3])]) })), trades: (Array.isArray(d.trades) ? d.trades : []).map(S), cons: Object.fromEntries(Object.entries(O(d.cons)).map(([k, v]) => [k, S(v)])) })),
    };
  }
  const start = (name) => { const t = norm({ id: uid(), name, what: 'General Construction' }); cur(t); return t; };
  const newSub = (t, o) => { const s = { id: uid(), name: '', trade: '', ret: t.ret, lines: [], scope: [], reqs: [], ...o }; t.subs.push(s); return s; };
  /** What its files are called: 34 Oak - Subcontractors */
  const called = (t, what = 'Subcontractors') => [t.name.trim(), what].filter(Boolean).join(' - ');

  PE.subs = { uid, iso, today, monthEnd, mdy, DUTY, ANY, SAYS, PAPERS, round, amount, say, money, pct, counts, field, schedules, has, nobody, last, shut, row, sums, approve, paidOf, missing, newReq, cur, before, where, fresh, settled, ours, app, send, board, norm, start, newSub, called, sum };
})();
