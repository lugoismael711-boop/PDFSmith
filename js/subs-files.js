/* PDFSmith — Subcontractor Studio's files: SOVs, scopes, teams and reqs read from Excel (a req from a PDF too), the G702 and
 * G703 for the owner, the page that goes back to a sub, and the lists, as PDFs and as Excel. The numbers: js/subs-math.js. */
(function () {
  'use strict';
  const PE = window.PE, M = PE.subs, { uid, sum, mdy, today, DUTY, ANY, SAYS, amount } = M;
  const clean = (v) => String(v == null ? '' : v).replace(/[\s\u00a0]+/g, ' ').trim(), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  /* ---------- reading a table: from Excel (its cells) or a PDF (its words, where they stand) ---------- */
  const isNum = (v) => typeof v === 'number' || (/\d|^\s*[-–—]\s*$/.test(v) && !/%/.test(v) && amount(v) != null && !/^\d{1,2}\/\d/.test(v)), isPct = (v) => /^\s*-?\d+(\.\d+)?\s*%$/.test(String(v));
  // what a column is, by its heading (the first one that fits)
  const ROLES = [['total', /total.*(complet|stored|date|earned)|to[\s-]*date|(complet|billed).*to date/i], ['prev', /previous|prior|last (app|req|period|month)|billed before/i], ['now', /this\s+(period|req|month|app|invoice|billing|draw)|current\s+(period|billing|work|req|amount|draw)|amount\s+(due|billed|requested)/i], ['stored', /stored|materials?\s+on\s+site/i], ['bal', /balance|remaining|to finish/i], ['ret', /retain/i], ['pct', /%|percent/i], ['v', /schedule[d]?\s*(of\s*)?value|contract\s*(value|amount|sum|price)|\bvalue\b|^\s*(amount|price|cost|total)\s*\$?\s*$/i], ['no', /^\s*(item|line|no\b|#|a\s+item)/i]];
  const roleOf = (t) => { const x = ROLES.find(([, re]) => re.test(t)); return x ? x[0] : ''; };
  /** rows: [[{ x0, x1, v }]] from the top; tol: how close two numbers' right edges are in one column. → [{ no, t, v, prev, now, stored, total }] */
  function lines(rows, tol) {
    const word = (c) => typeof c.v === 'string' && /[a-z]{2,}/i.test(c.v) && !isNum(c.v), num = (c) => c.v !== '' && isNum(c.v), last = /^(grand\s+)?(sub-?)?totals?\b|^page\s+(sub)?total/i;
    const data = rows.map((r, i) => ({ r, i })).filter(({ r }) => r.some(word) && r.some((c) => num(c) && Math.abs(amount(c.v)) >= 0) && r.filter((c) => num(c) || isPct(c.v)).length >= 1 && !r.some((c) => typeof c.v === 'string' && /:\s*$/.test(c.v)));
    if (!data.length) return [];
    // the columns of numbers: by where they end
    const cols = [];
    for (const { r } of data) for (const c of r) if (num(c) || isPct(c.v)) { const q = cols.find((k) => Math.abs(k.x1 - c.x1) <= tol); if (q) { q.n++; q.x0 = Math.min(q.x0, c.x0); } else cols.push({ x0: c.x0, x1: c.x1, n: 1 }); }
    cols.sort((a, b) => a.x1 - b.x1);
    // their headings: the words right over the first row that has them
    const at = data.map((d) => d.i), heads = rows.map((r, i) => ({ r, i })).filter(({ r }) => r.some((c) => typeof c.v === 'string' && ROLES.some(([k, re]) => k !== 'no' && k !== 'pct' && re.test(c.v))) && !r.some((c) => typeof c.v === 'string' && /:/.test(c.v)));
    let top = -1;
    for (const h of heads) { const near = heads.filter((q) => Math.abs(q.i - h.i) <= 6), n = new Set(near.flatMap((q) => q.r.map((c) => roleOf(String(c.v))).filter(Boolean))).size; if (n >= 2 || heads.length === 1) { top = h.i; break; } }
    const first = top < 0 ? at[0] : at.find((i) => i > top && rows[i].filter((c) => num(c)).length && !rows[i].some((c) => typeof c.v === 'string' && roleOf(c.v) && !num(c) && ['v', 'prev', 'now', 'total', 'stored'].includes(roleOf(c.v)) && rows[i].filter(num).length < 2)) ?? at[0];
    const head = rows.slice(Math.max(0, top < 0 ? first - 3 : top - 4), first).flat().filter((c) => typeof c.v === 'string' && !/:/.test(c.v) && c.v.length < 70);
    for (const k of cols) k.role = roleOf(head.filter((c) => Math.min(c.x1, k.x1) - Math.max(c.x0, k.x0) > 0).map((c) => c.v).join(' '));
    // (two with the same heading: the one with more in it)
    for (const k of cols) if (k.role && cols.some((q) => q !== k && q.role === k.role && (q.n > k.n || (q.n === k.n && cols.indexOf(q) < cols.indexOf(k))))) k.role = '';
    const known = cols.some((k) => ['now', 'total', 'prev', 'stored'].includes(k.role));
    let val = cols.find((k) => k.role === 'v');
    if (!val) { val = known ? null : cols.filter((k) => !k.role).sort((a, b) => b.n - a.n || b.x1 - a.x1)[0]; if (val) val.role = 'v'; }
    if (!val) return [];
    const out = [];
    for (let i = first; i < rows.length; i++) {
      const r = rows[i], words = r.filter((c) => word(c) && (c.x0 + c.x1) / 2 < val.x1).map((c) => clean(c.v));
      const put = {}, no = r.find((c) => (c.x0 + c.x1) / 2 < val.x0 && /^\d{1,4}[a-z]?\.?$/i.test(clean(c.v)));
      for (const c of r) { if (c === no || !(num(c) || isPct(c.v))) continue; const k = cols.find((q) => Math.abs(q.x1 - c.x1) <= tol); if (k && k.role && k.role !== 'no' && k.role !== 'pct' && put[k.role] == null) put[k.role] = amount(c.v); }
      let t = words.join(' '), n = no ? clean(no.v).replace(/\.$/, '') : '';
      if (!n) { const m = /^(\d{1,3}[a-z]?)[.)\s]\s*(?=[a-z])/i.exec(t); if (m && !/^\d+(st|nd|rd|th)\b/i.test(t)) { n = m[1]; t = t.slice(m[0].length); } }
      if (last.test(t)) { if (/^grand/i.test(t) || out.length) { if (/^grand|^totals?\b/i.test(t)) break; } continue; }
      if (!Object.keys(put).length) { const p = out[out.length - 1]; if (p && t && i - p.i <= 1 && words.length === 1 && t.length < 60 && !/:$/.test(t) && t !== t.toUpperCase()) { p.t += ` ${t}`; p.i = i; } continue; } // (the rest of a long description)
      if (!t && !n) continue;
      out.push({ i, no: n, t, ...put });
    }
    return out.filter((x) => x.t);
  }
  const sheetRows = (s) => { const out = []; for (const r of s.rows) out[r[0].r] = r.map((c) => ({ x0: c.c, x1: c.c + 0.9, v: typeof c.v === 'string' ? clean(c.v) : c.v })); return [...out].map((r) => r || []); };
  /** The sheet of a workbook with the most of them. */
  const best = (book, f) => book.map((s) => f(lines(sheetRows(s), 0.5), s)).sort((a, b) => b.length - a.length)[0] || [];

  const isCo = (t) => /^(CO|change\s+order|pco)\b[\s#.:-]*\d*/i.test(t);
  /** An SOV: [{ t, v, d0, co }] (from a G703 that's under way: with what was billed on it) */
  const readSov = (book) => best(book, (l) => l.filter((x) => x.v)).map((x) => { const d = x.total != null ? x.total - (x.stored || 0) : (x.prev || 0) + (x.now || 0); return { t: x.t, v: x.v, ...(d ? { d0: Math.round(d * 100) / 100 } : {}), ...(isCo(x.t) ? { co: 1 } : {}) }; });

  /** What a sub sent: { lines, text, read }. rowsOf: a PDF's bytes → its rows of words */
  async function readReq(f, rowsOf) {
    let got = [], text = '';
    try {
      if (/\.pdf$/i.test(f.name) || (f.bytes[0] === 0x25 && f.bytes[1] === 0x50)) {
        const pages = await rowsOf(f.bytes);
        text = pages.map((p) => p.map((r) => r.map((c) => c.v).join(' ')).join('\n')).join('\n');
        got = pages.flatMap((p) => lines(p, 7).filter((x) => x.now != null || x.total != null));
      } else {
        const book = await PE.xlsx.read(f.bytes);
        text = book.map((s) => s.rows.map((r) => r.map((c) => c.v).join(' ')).join('\n')).join('\n');
        got = best(book, (l) => l.filter((x) => x.now != null || x.total != null));
      }
    } catch (e) {
      if (e.plain) throw e;
      console.error(e);
    }
    return { lines: got, text, read: got.length > 0 };
  }
  const STOP = new Set('and or the of at a an to for in on per with by all new old type work'.split(' ')), one = (w) => (w.length > 3 ? w.replace(/(sh|ch|x|ss)es$/, '$1').replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w);
  const words = (t) => clean(t).toLowerCase().replace(/[^a-z0-9. ]+/g, ' ').split(/\s+/).map((w) => w.replace(/^\.+|\.+$/g, '')).filter(Boolean).map(one), key = (t) => words(t).join(' ');
  const alike = (a, b) => { const x = new Set(words(a)), y = new Set(words(b)), n = [...x].filter((w) => y.has(w)).length; return x.size && y.size ? n / Math.max(x.size, y.size) : 0; };
  /** Their amounts on our lines: { amts: { line: { a, b } }, left: [not on their SOV], no, to } */
  function match(t, s, got, r) {
    const amts = {}, left = [], free = new Set(s.lines), pairs = [];
    got.lines.forEach((g, gi) => s.lines.forEach((x, i) => { const k = alike(g.t, x.t), same = g.v != null && Math.abs(g.v - x.v) < 1, no = g.no && +g.no === i + 1, w = (key(g.t) === key(x.t) ? 3 : k >= 0.5 ? 1 + k : 0) + (same ? 1 : 0) + (no ? 0.5 : 0); if (w >= 1.5) pairs.push([w, gi, x]); }));
    const used = new Set();
    for (const [, gi, x] of pairs.sort((a, b) => b[0] - a[0])) {
      if (used.has(gi) || !free.has(x)) continue;
      used.add(gi);
      free.delete(x);
      const g = got.lines[gi], y = M.row(t, s, r, x), b = Math.max(0, g.stored || 0), a = g.total != null ? g.total - b - y.d : g.now || 0; // (what they say it comes to, less what we gave before)
      if (Math.abs(a) > 0.004 || b) amts[x.id] = { ...(Math.abs(a) > 0.004 ? { a: Math.round(a * 100) / 100 } : {}), ...(b ? { b } : {}) };
    }
    got.lines.forEach((g, i) => { if (!used.has(i) && (g.now || g.stored)) left.push(g.t); });
    const n = /\b(?:application|requisition|req|pay(?:ment)?\s*app(?:lication)?|invoice)\b[^\n\d]{0,14}?(?:no\.?|number|#)?[^\n\d]{0,4}(\d{1,3})\b(?![/\d])/i.exec(got.text), p = /period\s*(?:to|ending|end|through|thru)?\s*:?[^\n\d]{0,24}(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})/i.exec(got.text);
    return { amts, left, no: n ? +n[1] : 0, to: p ? `${p[3].length < 4 ? `20${p[3]}` : p[3]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}` : '', hit: used.size };
  }
  /** Whose req it is: their name on it, or the SOV that fits. */
  function whose(t, subs, got, file) {
    const text = ` ${key(got.text)} `, name = (s) => s.name && (text.includes(` ${key(s.name)} `) || ` ${key(file.replace(/\.\w+$/, ''))} `.includes(` ${key(s.name)} `));
    return subs.filter(name)[0] || subs.map((s) => [match(t, s, got, null).hit, s]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).map((x) => x[1])[0] || null;
  }

  /** A Scope of Work: its sections in Roman numerals with their lines. */
  function readSow(book) {
    const out = [];
    for (const s of book) {
      let h = null, C = { yn: 0, alt: 0, com: 0 };
      for (const r of s.rows) {
        const c0 = r.find((c) => clean(c.v) !== ''), a = c0 ? clean(c0.v) : '', b = c0 && r.find((c) => c.c > c0.c && clean(c.v) !== ''), say = (c) => { const x = c && r.find((q) => q.c === c); return x ? clean(x.v) : ''; };
        if (/^[IVXL]+\.?$/.test(a) && b && /[A-Z]{3}/.test(clean(b.v))) {
          const at = (re) => (r.find((c) => re.test(clean(c.v))) || {}).c || 0;
          C = { yn: at(/^included|^accepted/i) || C.yn, alt: at(/alternate/i) || C.alt, com: at(/^comments?/i) || C.com };
          out.push((h = { id: uid(), t: clean(b.v).replace(/:$/, ''), items: [] }));
        } else if (/^(GA\s?\d|open items|bidder ack|general ack)/i.test(a)) h = null;
        else if (h && b && typeof b.v === 'string') {
          const m = /^(\d{1,3})([a-z])?\.?$/i.exec(a);
          if (!m) continue;
          const yn = say(C.yn).toUpperCase();
          h.items.push({ id: uid(), t: clean(b.v), ...(m[2] ? { kid: 1 } : {}), yn: ['Y', 'N', 'N/A'].includes(yn) ? yn : '', ...(say(C.alt) ? { alt: say(C.alt) } : {}), ...(say(C.com) ? { com: say(C.com) } : {}) });
        }
      }
    }
    return out.filter((h) => h.items.length);
  }
  /** A list of subs. */
  function readTeam(book) {
    const H = { name: /^(company|sub(contractor)?s?|vendor|firm|contractor|name)\b/i, trade: /^(trade|scope|work|description)\b/i, csi: /csi|section|division|spec/i, who: /^contact|attn|person|rep\b/i, phone: /phone|\btel|cell|mobile/i, email: /e-?mail/i, signed: /contract|amount|value|price|sum/i };
    let best_ = [];
    for (const s of book) for (const r of s.rows.slice(0, 12)) {
      const at = {};
      for (const c of r) { const t = clean(c.v), k = t && t.length < 34 && Object.keys(H).find((q) => at[q] === undefined && H[q].test(t)); if (k) at[k] = c.c; }
      if (at.name === undefined || Object.keys(at).length < 2) continue;
      const got = s.rows.filter((q) => q[0].r > r[0].r).map((q) => { const o = {}; for (const [k, c] of Object.entries(at)) { const x = q.find((y) => y.c === c), v = x ? x.v : ''; if (k === 'signed') { const n = amount(v); if (n) o.signed = n; } else if (clean(v)) o[k] = clean(v); } return o; }).filter((o) => o.name && !/^totals?$/i.test(o.name)).map((o) => ({ trade: '', ...o }));
      if (got.length > best_.length) best_ = got;
    }
    return best_;
  }

  /* ---------- ties and lines made from the schedules a sub has ---------- */
  const FURN = /\b(furnish|material|supply|deliver|submittal|shop drawing|permit|mobiliz|close\s?-?out|punch|warrant|rough)/i, DEMO = /\b(remov|demo|dispos|strip out)/i, INST = /\binstall|\bset\b|\bhang/i;
  /** What the tracker counts that a line is about: its types by name, or everything of that kind. */
  function guess(t, s, text) {
    if (FURN.test(text) && !INST.test(text) && !DEMO.test(text)) return [];
    const demo = DEMO.test(text), all = [...M.counts(t).values()].filter((x) => (x.work === 'Demo') === demo), k = ` ${key(text)} `, named = all.filter((x) => k.includes(` ${key(x.name)} `));
    if (named.length) return named.map((x) => x.id);
    const w = words(text).filter((q) => !STOP.has(q) && !/^(install|remove|removal|demo|furnish|existing|dispose|labor|set|hang)$/.test(q));
    if (!w.length) return [];
    // by the item's own name; or a whole kind of them (Remove existing windows), by its trade and its schedule's name
    const by = (say) => all.filter((x) => { const n = new Set(words(say(x))); return w.every((q) => n.has(q)); }).map((x) => x.id), one = by((x) => x.name), sch = new Map(M.schedules(t).map((q) => [q.id, q.name]));
    return one.length ? one : by((x) => [x.name, x.trade, ...(x.sched || []).map((q) => sch.get(q) || '')].join(' '));
  }
  /** The subs' lines one of our own is most likely made of. */
  function guessOwn(t, text) {
    const used = new Set(t.own.flatMap((x) => x.from || [])), l = t.subs.flatMap((s) => s.lines.map((x) => ({ s, x, k: `${s.id}/${x.id}` }))).filter((q) => !used.has(q.k)), same = l.filter((q) => key(q.x.t) === key(text));
    if (same.length) return same.map((q) => q.k);
    const w = new Set(words(text)), verb = [[/furnish|material|supply/i], [INST], [DEMO]].filter(([re]) => re.test(text)), of = l.filter((q) => words(q.s.trade).some((x) => !STOP.has(x) && w.has(x)));
    return (verb.length ? of.filter((q) => verb.some(([re]) => re.test(q.x.t))) : of).map((q) => q.k);
  }
  /** What a schedule is of, in plain words: WINDOW SCHEDULE - BLDG A → Window */
  const kindOf = (n) => { const k = kindIn(n.split(/\s+[-–—]\s+|[:(]/)[0]) || kindIn(n); return k !== k.toUpperCase() ? k : k.toLowerCase().replace(/^./, (c) => c.toUpperCase()); };
  const kindIn = (n) => clean(n.replace(/\b(schedule|legend|list|notes?|types?|key)\b/gi, ' ').replace(/\s*\([^)]*\)/g, ' ').replace(/[\s:,-]+$/, '')), many = (w) => { const k = clean(w).toLowerCase(); return !k ? 'items' : /key ?note/.test(k) ? 'work' : /(s|ing|work|hardware|equipment)$/.test(k) ? k : /y$/.test(k) && !/[aeiou]y$/.test(k) ? k.replace(/y$/, 'ies') : `${k}s`; };
  const typeName = (s, x) => x[1] || `${kindOf(s.name)} ${x[0]}`.trim();
  /** Lines for an SOV: what they furnish, install and remove, type by type (all as one when there are many). */
  function linesFrom(t, s) {
    const out = [], all = [...M.counts(t).values()];
    for (const [sc, d] of M.has(t, s.id)) {
      const items = all.filter((x) => (x.sched || []).includes(sc.id)), few = sc.types.length && sc.types.length <= 8, ty = few ? sc.types.map((x) => ({ n: typeName(sc, x), ids: items.filter((q) => q.id.replace(/\|demo$/, '') === x[2] || (!x[2] && q.name.toLowerCase() === typeName(sc, x).toLowerCase())) })) : [{ n: kindOf(sc.name) || sc.name, ids: items }], tie = (l, demo) => { const q = l.filter((x) => (x.work === 'Demo') === demo).map((x) => x.id); return q.length ? { tie: q } : {}; };
      const has = (k) => d.some((q) => q[0] === k);
      if (has('r')) out.push({ t: `Remove old ${many(kindOf(sc.name))}`, ...tie(items, true) });
      for (const x of ty) { if (has('f')) out.push({ t: `${x.n}, furnish` }); if (has('i')) out.push({ t: `${x.n}, install`, ...tie(x.ids, false) }); }
    }
    return out;
  }
  /** Lines for a scope, in the words of a Scope of Work: [[line, [its types]]] */
  function scopeFrom(t, s) {
    const out = [], by = (v) => { if (v === 'own') return 'Owner'; if (v === 'us') return 'the Contractor'; const q = t.subs.find((x) => x.id === v); return q && q !== s ? `the ${q.trade || 'other'} Subcontractor` : ''; };
    for (const [sc, d] of M.has(t, s.id)) {
      const has = (k) => d.some((q) => q[0] === k), who = t.duty[sc.id] || {}, what = many(kindOf(sc.name)), per = `per the ${sc.name}${sc.sheet ? ` (${sc.sheet})` : ''}`, types = sc.types.length && sc.types.length <= 14 ? sc.types.map((x) => `${typeName(sc, x)}, where shown`) : [], tail = types.length ? ', including but not limited to -' : '.';
      if (has('r')) out.push([`Remove and dispose of the existing ${what} ${per}.`, []]);
      if (has('f') && has('i')) out.push([`Furnish and install all ${what} ${per}${tail}`, types]);
      else if (has('f')) out.push([`Furnish all ${what} ${per}. ${by(who.i) ? `Installed by ${by(who.i)}.` : 'Installation is not included.'}`, []]);
      else if (has('i')) out.push([`Install all ${what} ${per}. ${by(who.f) ? `Furnished by ${by(who.f)}.` : 'Furnishing is not included.'}`, []]);
    }
    return out;
  }
  /** Their numbers: 1, 2, 2a, 2b, 3 */
  const numbered = (l) => { let n = 0, k = 0; return l.map((q) => [q.kid && n ? `${n}${'abcdefghijklmnopqrstuvwxyz'[k++ % 26]}` : ((k = 0), String(++n)), q]); };

  /* ---------- PDFs ---------- */
  const { roman, byName } = PE.subs;
  async function paper(look = {}) {
    const { PDFDocument, StandardFonts, rgb } = PDFLib, doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), ital = await doc.embedFont(StandardFonts.HelveticaOblique), gray = (n) => rgb(n, n, n), black = gray(0);
    const T = (t, f = font) => PE.pdfio.sanitize(String(t == null ? '' : t).replace(/[\t\u00a0]/g, ' ').replace(/÷/g, '/').replace(/−/g, '-'), f), wide = (t, f, z) => f.widthOfTextAtSize(T(t, f), z);
    const cut = (t, f, z, w) => { let s = T(t, f); if (wide(s, f, z) <= w) return s; while (s.length > 1 && wide(`${s}…`, f, z) > w) s = s.slice(0, -1); return `${s.trimEnd()}…`; };
    const wrap = (t, f, z, w) => { const out = []; for (const para of String(t || '').split('\n')) { let l = ''; for (let q of T(para, f).split(/\s+/).filter(Boolean)) { if (l && wide(`${l} ${q}`, f, z) > w) { out.push(l); l = ''; } while (!l && wide(q, f, z) > w && q.length > 1) { let k = q.length - 1; while (k > 1 && wide(q.slice(0, k), f, z) > w) k--; out.push(q.slice(0, k)); q = q.slice(k); } l = l ? `${l} ${q}` : q; } out.push(l); } return out; };
    let logo = null;
    try { if (look.logo) logo = await (/^data:image\/png/.test(look.logo) ? doc.embedPng(look.logo) : doc.embedJpg(look.logo)); } catch (e) { /* (a kind it can't hold: without it) */ }
    const k = { doc, font, bold, ital, gray, black, rgb, wide, cut, wrap, logo, page: null, W: 0, H: 0 };
    k.add = (W, H) => { k.page = doc.addPage([W, H]); k.W = W; k.H = H; return k.page; };
    /** o: { f, z, c, w: its room, a: 'l' | 'c' | 'r' }; y: its top */
    k.say = (t, x, y, o = {}) => { const f = o.f || font, z = o.z || 9, s = o.w ? cut(t, f, z, o.w) : T(t, f); if (!s) return; const w = wide(s, f, z); k.page.drawText(s, { x: o.a === 'r' ? x + (o.w || 0) - w : o.a === 'c' ? x + ((o.w || 0) - w) / 2 : x, y: y - z * 0.76, size: z, font: f, color: o.c || black }); };
    k.line = (x0, y0, x1, y1, th = 0.6, c = black) => k.page.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: th, color: c });
    k.box = (x, y, w, h, o = {}) => k.page.drawRectangle({ x, y: y - h, width: w, height: h, ...(o.fill ? { color: o.fill } : {}), ...(o.th === 0 ? {} : { borderColor: o.c || black, borderWidth: o.th || 0.6 }) });
    k.pic = (x, y, w, h, a = 'c') => { if (!logo) return 0; const q = Math.min(w / logo.width, h / logo.height); k.page.drawImage(logo, { x: a === 'c' ? x + (w - logo.width * q) / 2 : x, y: y - logo.height * q, width: logo.width * q, height: logo.height * q }); return logo.height * q; };
    k.done = async (title, foot) => { const n = doc.getPageCount(); doc.getPages().forEach((p, i) => { k.page = p; k.W = p.getWidth(); const t = `Page ${i + 1} of ${n}`; k.say(foot, 36, 25, { z: 7.5, c: gray(0.35), w: k.W - 160 }); k.say(t, k.W - 136, 25, { z: 7.5, c: gray(0.35), w: 100, a: 'r' }); }); doc.setTitle(title); return doc.save(); };
    return k;
  }
  const paren = (t) => (n) => (Math.abs(n) < 0.005 ? '-' : n < 0 ? `(${M.say(-n, t)})` : M.say(n, t));

  /** The cover and the G703 for the owner. a: which application */
  async function payPdf(t, a, look) {
    const k = await paper(look), o = M.app(t, a), N = paren(t), $ = (n) => (n < 0 ? `(${M.money(-n, t)})` : M.money(n, t)), W = 792, H = 612, X = 36, R = W - X, draft = o.waiting.length > 0, r = (n) => M.round((n * a.ret) / 100, t), { bold, gray } = k;
    const names = [['APPLICATION NO:', String(a.no)], ['APPLICATION DATE:', mdy(a.date)], ['PERIOD TO:', mdy(a.to)]];
    const head = (title, form, left, right) => {
      k.say(form, R - 250, k.y, { f: bold, z: 8.5, w: 250, a: 'r' });
      if (draft) { k.box(R - 250 - 2, k.y + 2, 48, 13, { c: k.rgb(0.7, 0.15, 0.12), th: 1 }); k.say('DRAFT', R - 252, k.y - 0.8, { f: bold, z: 9, c: k.rgb(0.7, 0.15, 0.12), w: 48, a: 'c' }); }
      k.say(title, X, k.y, { f: bold, z: 14 });
      const put = (l, x, y, w, lab) => { for (const [n, v] of l) { if (v == null) continue; k.say(n, x, y, { z: 8 }); const q = k.wrap(v, bold, 8, w - lab).slice(0, 2); (q.length ? q : ['']).forEach((s, i) => k.say(s, x + lab, y - i * 10, { f: bold, z: 8 })); y -= Math.max(1, q.length) * 10 + 2; } return y; };
      const y0 = put(left, X, k.y - 21, 380, 92), y1 = put(right, R - 250, k.y - 17, 250, 100);
      k.y = Math.min(y0, y1) - 5;
    };

    // the cover
    k.add(W, H);
    k.y = H - 30;
    if (k.logo) { k.y -= k.pic(X, k.y, W - 2 * X, 46) + 3; if (look.line) { k.say(look.line, X, k.y, { z: 8, c: gray(0.35), w: W - 2 * X, a: 'c' }); k.y -= 11; } k.y -= 3; }
    head('APPLICATION FOR PAYMENT', 'G702 FORMAT', [['TO OWNER:', t.owner || ''], ['PROJECT:', t.name], ...(t.arch ? [['ARCHITECT:', t.arch]] : []), ['CONTRACT FOR:', t.what || 'General Construction']], [...names, ['CONTRACT DATE:', mdy(t.cdate)], ...(t.no ? [['CONTRACT NO:', t.no]] : [])]);
    const top = k.y, bottom = 38, mid = X + (R - X) * 0.57;
    k.box(X, top, R - X, top - bottom, { th: 1.4 });
    k.line(mid, top, mid, bottom, 1.4);
    let y = top - 9;
    k.say('CONTRACTOR’S APPLICATION FOR PAYMENT', X + 9, y, { f: bold, z: 9 });
    y -= 17;
    const rowsN = [[1, 'ORIGINAL CONTRACT SUM', o.V - o.co], [2, 'NET CHANGE BY CHANGE ORDERS', o.co], [3, 'CONTRACT SUM TO DATE (Line 1 + 2)', o.V], [4, 'TOTAL COMPLETED AND STORED TO DATE (Column G)', o.G], [5, `RETAINAGE: ${a.ret}% of completed work ${$(o.work)}, ${a.ret}% of stored material ${$(o.held - o.work)}`, o.held], [6, 'TOTAL EARNED LESS RETAINAGE (Line 4 less 5)', o.G - o.held], [7, 'LESS PREVIOUS CERTIFICATES FOR PAYMENT (Line 6 of the last one)', o.before], [8, 'CURRENT PAYMENT DUE', o.due], [9, 'BALANCE TO FINISH, WITH RETAINAGE (Line 3 less 6)', o.V - o.G + o.held]], amtW = 84, rh = 19.5;
    for (const [n, w, v] of rowsN) {
      const due = n === 8, q = k.wrap(w, due ? bold : k.font, due ? 9.5 : 8.2, mid - X - 40 - amtW), h = Math.max(due ? 23 : rh, q.length * 10 + 8);
      if (due) { k.line(X + 9, y, mid - 9, y, 1.4); k.line(X + 9, y - h, mid - 9, y - h, 1.4); } else k.line(X + 9, y - h, mid - 9, y - h, 0.4, gray(0.65));
      const ty = y - (h - q.length * 10) / 2 - 1;
      k.say(`${n}.`, X + 11, ty, { z: due ? 9.5 : 8.2, f: due ? bold : k.font });
      q.forEach((s, i) => k.say(s, X + 26, ty - i * 10, { z: due ? 9.5 : 8.2, f: due ? bold : k.font }));
      k.say($(v), mid - 11 - amtW, ty, { z: due ? 10.5 : 8.8, f: bold, w: amtW, a: 'r' });
      y -= h;
    }
    y -= 12;
    const cw = [mid - X - 18 - 150, 75, 75], C = [['CHANGE ORDER SUMMARY', 'ADDITIONS', 'DEDUCTIONS'], ['Approved in previous months', o.cos.was.up, o.cos.was.down], ['Approved this month', o.cos.now.up, o.cos.now.down], ['TOTALS', o.cos.was.up + o.cos.now.up, o.cos.was.down + o.cos.now.down], ['NET CHANGES BY CHANGE ORDER', o.co]];
    C.forEach((c, i) => { let x = X + 9; const f = i === 0 || i > 2 ? bold : k.font; (c.length === 2 ? [c[0], c[1]] : c).forEach((v, j) => { const w = c.length === 2 && j ? cw[1] + cw[2] : cw[j]; k.box(x, y, w, 15); k.say(typeof v === 'number' ? N(v) : v, x + 5, y - 4, { z: 8, f, w: w - 10, a: j ? 'r' : 'l' }); x += w; }); y -= 15; });
    // the right side: who certifies it
    y = top - 9;
    const x2 = mid + 10, w2 = R - mid - 20, title = (s) => { k.say(s, x2, y, { f: bold, z: 9 }); y -= 14; }, sign = (l) => { y -= 17; let x = x2; const w = (w2 - 10 * (l.length - 1)) / l.length; for (const s of l) { k.line(x, y, x + w, y, 0.6); k.say(s, x, y - 3, { z: 7.2, w }); x += w + 10; } y -= 13; };
    title('CONTRACTOR');
    const cert = k.wrap(t.cert || '', k.font, 7.6, w2).filter((s, i, l) => s || i < l.length - 1), roomy = Math.max(0, Math.floor((top - bottom - 262) / 9.4));
    if (t.cert) { cert.slice(0, roomy).forEach((s) => { k.say(s, x2, y, { z: 7.6 }); y -= 9.4; }); y -= 2; }
    sign(['By', 'Date']);
    k.line(mid, y, R, y, 0.6); y -= 9;
    title('NOTARY');
    sign(['State of', 'County of']); sign(['Subscribed and sworn to before me on']); sign(['Notary Public', 'Commission expires']);
    k.line(mid, y, R, y, 0.6); y -= 9;
    title('ARCHITECT’S OR OWNER’S APPROVAL');
    y -= 4; k.say('AMOUNT APPROVED', x2, y, { f: bold, z: 8.4 }); k.line(x2 + 96, y - 8, R - 10, y - 8, 0.6); y -= 12;
    sign(['By', 'Date']);

    // the G703: columns A to I, black and white
    const P = [4.4, 26.6, 9, 9.6, 9, 9, 10.4, 5, 9, 8], cx = [X]; P.forEach((p) => cx.push(cx[cx.length - 1] + ((R - X) * p) / 100));
    const cell = (s, i, yy, h, j = 1, f = k.font, z = 8, al = 'c') => { const w = cx[i + j] - cx[i], q = k.wrap(s, f, z, w - 4), lh = z + 1.4; q.forEach((l, n) => k.say(l, cx[i] + 2, yy - (h - q.length * lh) / 2 - n * lh - 0.8, { f, z, w: w - 4, a: al })); };
    const HEAD = ['ITEM NO.', 'DESCRIPTION OF WORK', 'SCHEDULED VALUE', 'FROM PREVIOUS APPLICATION (D + E)', 'THIS PERIOD', 'MATERIALS PRESENTLY STORED (NOT IN D OR E)', 'TOTAL COMPLETED AND STORED TO DATE (D + E + F)', '% (G / C)', 'BALANCE TO FINISH (C - G)', 'RETAINAGE'];
    let t0 = 0;
    const sheet = () => {
      k.add(W, H);
      k.y = H - 30;
      head('CONTINUATION SHEET', 'G703 FORMAT', [['Attached to the Application for Payment.', ''], [t.cents ? 'Amounts are in dollars and cents.' : 'Amounts are to the nearest dollar.', '']], [...names, ['PROJECT:', t.name]]);
      t0 = y = k.y;
      ['A', 'B', 'C', 'D', 'E', 'F'].forEach((s, i) => cell(s, i, y, 11, 1, bold, 7.5)); cell('G', 6, y, 11, 2, bold, 7.5); cell('H', 8, y, 11, 1, bold, 7.5); cell('I', 9, y, 11, 1, bold, 7.5);
      y -= 11; k.line(X, y, R, y);
      cell('WORK COMPLETED', 3, y, 11, 2, bold, 6.4); k.line(cx[3], y - 11, cx[5], y - 11);
      HEAD.forEach((s, i) => (i === 3 || i === 4 ? cell(s, i, y - 11, 38, 1, bold, 6.1) : cell(s, i, y, 49, 1, bold, 6.1)));
      y -= 49; k.line(X, y, R, y);
    };
    // (the lines of a page run down to its last row; the grand total closes the last one)
    const close = () => { cx.forEach((x, i) => k.line(x, i === 7 ? t0 - 11 : i === 4 ? t0 - 22 : t0, x, y, i === 0 || i === 10 ? 1.4 : 0.6)); k.line(X, t0, R, t0, 1.4); k.line(X, y, R, y, 1.4); }, low = 42;
    const nums = (y_) => [y_.v, y_.d, y_.e, y_.f, y_.g].map(N).concat([M.pct(y_.g, y_.v), N(y_.v - y_.g), N(y_.held)]);
    const put = (no, text, q, l, h, f = k.font) => { if (no) k.say(no, cx[0] + 2, y - (h - 8) / 2, { z: 8, f, w: cx[1] - cx[0] - 4, a: 'c' }); text.forEach((s, n) => k.say(s, cx[1] + 4, y - (h - text.length * 9.6) / 2 - n * 9.6 - 0.8, { z: 8, f })); l.forEach((s, i) => k.say(s, cx[i + 2] + 2, y - (h - 8) / 2, { z: 8, f, w: cx[i + 3] - cx[i + 2] - 6, a: 'r' })); };
    sheet();
    for (const q of o.l) {
      const text = k.wrap(q.x.t, k.font, 8, cx[2] - cx[1] - 8), h = Math.max(15.5, text.length * 9.6 + 6);
      if (y - h < low) { close(); sheet(); }
      put(String(q.no), text, q, nums({ ...q, held: r(q.g) }), h);
      y -= h; k.line(X, y, R, y, 0.4, gray(0.68));
    }
    if (y - 20 < low) { close(); sheet(); }
    while (y - 15.5 - 20 >= low) { y -= 15.5; k.line(X, y, R, y, 0.4, gray(0.68)); }
    k.line(X, y, R, y, 1.4);
    put('', ['GRAND TOTALS'], null, nums({ v: o.V, d: sum(o.l, (q) => q.d), e: sum(o.l, (q) => q.e), f: sum(o.l, (q) => q.f), g: o.G, held: o.held }), 20, bold);
    y -= 20; close();
    return k.done(M.called(t, `Req ${a.no}`), `${t.name} - Application no. ${a.no}`);
  }

  /** A list over as many pages as it takes. cols: [[heading, width, 'r' for amounts]]; rows: [[cells]] or { bold, cells } */
  async function list(t, look, title, sub, cols, rows, o = {}) {
    const k = await paper(look), W = o.tall ? 612 : 792, H = o.tall ? 792 : 612, X = 36, R = W - X, { bold, gray } = k, tot = sum(cols, (c) => c[1]), ws = cols.map((c) => (c[1] / tot) * (R - X));
    let y = 0;
    const head = () => { k.add(W, H); y = H - 32; if (k.logo) y -= k.pic(X, y, 180, 42, 'l') + 8; k.say(title, X, y, { f: bold, z: 16, w: R - X }); y -= 21; k.say(sub, X, y, { z: 9.5, c: gray(0.35), w: R - X }); y -= 18; let x = X; cols.forEach((c, i) => { k.wrap(c[0], bold, 8, ws[i] - 8).slice(0, 2).forEach((s, n) => k.say(s, x + 4, y - n * 9, { f: bold, z: 8, c: gray(0.35), w: ws[i] - 8, a: c[2] === 'r' ? 'r' : 'l' })); x += ws[i]; }); y -= 21; k.line(X, y, R, y, 1); };
    head();
    for (const q of rows) {
      const cells = q.cells || q, f = (i) => (q.bold === true || q.bold === i ? bold : k.font), l = cells.map((c, i) => k.wrap(c, f(i), 9, ws[i] - 8)), h = Math.max(...l.map((c) => c.length)) * 11 + 7;
      if (y - h < 40) head();
      if (q.bold === true) k.box(X, y, R - X, h, { fill: gray(0.93), th: 0 });
      let x = X;
      l.forEach((c, i) => { c.forEach((s, n) => k.say(s, x + 4, y - 4.5 - n * 11, { f: f(i), z: 9, w: ws[i] - 8, a: cols[i][2] === 'r' ? 'r' : 'l' })); x += ws[i]; });
      y -= h; k.line(X, y, R, y, 0.4, gray(0.75));
    }
    return k.done(title, look.line || t.name);
  }
  const teamPdf = (t, look) => list(t, look, 'Subcontractors', `${t.name} · ${mdy(today())}`, [['Company', 120], ['Trade', 105], ['Contact', 120], ['Schedules', 170], ['Contract', 70, 'r'], ['Contract date', 60], ['Insurance runs out', 66]], M.board(t).l.map(({ s, m }) => ({ bold: 0, cells: [s.name || 'No sub yet', [s.csi, s.trade].filter(Boolean).join('\n'), [s.who, s.phone, s.email].filter(Boolean).join('\n'), M.has(t, s.id).map(([x, d]) => `${x.name}: ${d.map((q) => q[1].toLowerCase()).join(', ')}`).join('\n'), m.sum || s.signed ? M.money(m.sum || s.signed, t) : '', mdy(s.date), mdy(s.ins)] })));
  const dutyPdf = (t, look) => { const who = (v) => ANY[v] || byName(t.subs.find((s) => s.id === v) || { name: 'Nobody yet' }); return list(t, look, 'Who has what', `${t.name} · ${mdy(today())}`, [['Schedule', 190], ['Sheet', 60], ['Pieces', 50, 'r'], ...DUTY.map(([, n]) => [n, 130])], M.schedules(t).map((s) => ({ bold: 0, cells: [s.name, s.sheet, String(s.n || ''), ...DUTY.map(([q]) => (q === 'r' && !s.old && !(t.duty[s.id] || {}).r ? '' : who((t.duty[s.id] || {})[q] || '')))] }))); };
  const payRows = (t) => { const b = M.board(t), l = b.l.map((x) => ({ ...x, r: M.last(x.s), on: ['review', 'ok', 'paid'].includes(x.st) })); return { l, asked: sum(l, (x) => (x.on ? x.m.asked : 0)), due: sum(l, (x) => (x.on ? x.m.due : 0)), held: b.held, pay: b.pay }; };
  const payListPdf = (t, look) => { const p = payRows(t), $ = (n) => M.money(n, t); return list(t, look, 'Pay list', `${t.name} · ${mdy(today())} · ${$(p.pay)} to pay`, [['Subcontractor', 150], ['Req', 40], ['Where it is', 90], ['They ask', 80, 'r'], ['We pay', 80, 'r'], ['Retainage held', 80, 'r'], ['Papers missing', 120], ['Pay by, or paid', 100]], [...p.l.map((x) => ({ bold: 0, cells: [byName(x.s), x.on ? String(x.r.no) : '', SAYS[x.st], x.on ? $(x.m.asked) : '', x.on ? $(x.m.due) : '', $(x.m.held), x.on ? M.missing(x.s, x.r).join(', ') : '', x.st === 'paid' ? `Paid ${mdy(x.r.paid.d)}${x.r.paid.how ? `, ${x.r.paid.how}` : ''}` : x.on ? mdy(x.r.by) : ''] })), { bold: true, cells: ['Total', '', '', $(p.asked), $(p.due), $(p.held), '', ''] }]); };

  /** What goes back to a sub: asked, approved, the lines that changed and why. */
  async function backPdf(t, s, r, look) {
    const k = await paper(look), W = 612, H = 792, X = 48, R = W - X, m = M.sums(t, s, r), $ = (n) => M.money(n, t), { bold, gray } = k, ch = m.l.map((y, i) => [y, i]).filter(([y]) => Math.abs(y.a - y.e) > 0.005 || Math.abs(y.b - y.f) > 0.005), ok = r.s !== 'review';
    let y = 0;
    const page = () => { k.add(W, H); y = H - 40; };
    page();
    if (k.logo) { y -= k.pic(X, y, R - X, 54) + 4; if (look.line) { k.say(look.line, X, y, { z: 8.5, c: gray(0.35), w: R - X, a: 'c' }); y -= 12; } y -= 8; }
    k.say(`Req ${r.no} review: ${byName(s)}`, X, y, { f: bold, z: 17, w: R - X, a: 'c' }); y -= 23;
    k.say(`${t.name} · period to ${mdy(r.to)} · ${mdy(today())}`, X, y, { z: 10, c: gray(0.35), w: R - X, a: 'c' }); y -= 26;
    const bx = X + (R - X - 270) / 2;
    [['You asked for', m.asked], [ok ? 'Approved' : 'To be approved', m.due]].forEach(([n, v], i) => { k.say(n, bx + 8, y - 6, { z: i ? 12.5 : 11, f: i ? bold : k.font }); k.say($(v), bx, y - 6, { z: i ? 12.5 : 11, f: bold, w: 262, a: 'r' }); y -= 24; k.line(bx, y, bx + 270, y, i ? 1.4 : 0.6); });
    k.say(`After ${m.ret}% retainage of ${$(m.held)} and what was paid or approved before, ${$(m.before)}`, X, y - 7, { z: 9, c: gray(0.35), w: R - X, a: 'c' }); y -= 34;
    if (!ch.length) k.say('Approved as you billed it.', X, y, { z: 11 });
    else {
      k.say('What changed', X, y, { f: bold, z: 12 }); y -= 18;
      const ws = [30, 150, 76, 76, R - X - 332], head = () => { let x = X; ['LINE', 'DESCRIPTION', 'ASKED', 'APPROVED', 'WHY'].forEach((h, i) => { k.box(x, y, ws[i], 17, { fill: gray(0.92) }); k.say(h, x + 5, y - 5, { f: bold, z: 7.6, w: ws[i] - 10, a: i === 2 || i === 3 ? 'r' : 'l' }); x += ws[i]; }); y -= 17; };
      head();
      for (const [q, i] of ch) {
        const f = q.field, kept = (r.amts[q.x.id] || {}).p, todo = f ? f.at.filter((a) => a[1] < a[2]).map((a) => `${/^\d+-?[A-Z]{1,2}$/i.test(a[0]) ? 'Apt ' : ''}${a[0]} (${a[2] - a[1]})`) : [], why = q.e < q.a && f && f.n && (q.d + q.a) / q.v > f.p + 0.005 ? `${M.pct(q.d + q.a, q.v)} was billed. ${f.done} of ${f.n} are in place, ${ok && kept != null ? kept : Math.round(f.p * 100)}%.${todo.length ? `\nStill to do: ${todo.slice(0, 14).join(', ')}${todo.length > 14 ? ` and ${todo.length - 14} more` : ''}` : ''}` : q.past ? `More than the ${$(q.left)} left on this line.` : 'Adjusted. Ask your superintendent.', two = (a, b) => (q.b || q.f ? `${$(a)}\n${$(b)} stored` : $(a));
        const c = [String(i + 1), q.x.t, two(q.a, q.b), two(q.e, q.f), why].map((v, n) => k.wrap(v, n === 1 ? bold : k.font, 9, ws[n] - 10)), h = Math.max(...c.map((l) => l.length)) * 11.4 + 9;
        if (y - h < 60) { page(); head(); }
        let x = X;
        c.forEach((l, n) => { k.box(x, y, ws[n], h); l.forEach((v, j) => k.say(v, x + 5, y - 5.5 - j * 11.4, { z: 9, f: n === 1 ? bold : k.font, w: ws[n] - 10, a: n === 2 || n === 3 ? 'r' : 'l' })); x += ws[n]; });
        y -= h;
      }
      if (ch.some(([q]) => q.e < q.a)) k.say('Bill the balance on your next req, as the work is finished.', X, y - 10, { z: 9.5, c: gray(0.35) });
    }
    return k.done(`Req ${r.no} review`, look.line || t.name);
  }

  /* ---------- Excel ---------- */
  const F = (f, v) => ({ f, v }), C = (header, width, style) => ({ header, width, style });
  /** The G702 and G703 as a workbook, worked out by its own formulas. */
  function payExcel(t, a) {
    const S = PE.xlsx.ST, o = M.app(t, a), $ = t.cents ? S.fMoney2 : S.fMoney, $b = t.cents ? S.fMoney2b : S.fMoneyb, n0 = 7, n = o.l.length, end = n0 + n - 1, tot = end + 1, r = (g) => M.round((g * a.ret) / 100, t), dp = t.cents ? 2 : 0;
    const head = ['ITEM NO.', 'DESCRIPTION OF WORK', 'SCHEDULED VALUE', 'FROM PREVIOUS APPLICATION (D + E)', 'THIS PERIOD', 'MATERIALS PRESENTLY STORED (NOT IN D OR E)', 'TOTAL COMPLETED AND STORED TO DATE (D + E + F)', '% (G ÷ C)', 'BALANCE TO FINISH (C - G)', 'RETAINAGE'], blank = (l) => [...l, ...Array(10 - l.length).fill('')], E = Array(10).fill('');
    const g3 = [blank(['CONTINUATION SHEET, G703 FORMAT']), blank([`PROJECT: ${t.name}`, '', '', '', '', '', 'APPLICATION NO.', '', String(a.no)]), blank(['', '', '', '', '', '', 'APPLICATION DATE', '', mdy(a.date)]), blank(['', '', '', '', '', '', 'PERIOD TO', '', mdy(a.to)]), ['A', 'B', 'C', 'D', 'E', 'F', 'G', '', 'H', 'I'], head,
      ...o.l.map((y, i) => { const q = n0 + i; return [y.no, y.x.t, y.v, y.d, y.e, y.f, F(`D${q}+E${q}+F${q}`, y.g), F(`IF(C${q}=0,0,G${q}/C${q})`, y.v ? y.g / y.v : 0), F(`C${q}-G${q}`, y.v - y.g), F(`ROUND(G${q}*'G702'!$C$11,${dp})`, r(y.g))]; }),
      ['', 'GRAND TOTALS', ...['C', 'D', 'E', 'F', 'G'].map((c, i) => F(`SUM(${c}${n0}:${c}${end})`, [o.V, sum(o.l, (y) => y.d), sum(o.l, (y) => y.e), sum(o.l, (y) => y.f), o.G][i])), F(`IF(C${tot}=0,0,G${tot}/C${tot})`, o.V ? o.G / o.V : 0), F(`SUM(I${n0}:I${end})`, o.V - o.G), F(`SUM(J${n0}:J${end})`, o.held)]];
    const st = [[S.title], ...Array(3).fill([S.bold, S.text]), Array(10).fill(S.fHead), Array(10).fill(S.fHead), ...o.l.map(() => [S.fMid, S.fText, $, $, $, $, $, S.fPct, $, $]), [S.fHead, S.fBold, $b, $b, $b, $b, $b, S.fPctb, $b, $b]];
    const co = o.l.map((y, i) => [y, n0 + i]).filter(([y]) => y.x.co).map(([, q]) => `'G703'!C${q}`), R2 = (no, w, v, b) => ({ v: [no, w, v], s: [S.fMid, b ? S.fBold : S.fText, b ? $b : $] });
    const rows = [R2(1, 'ORIGINAL CONTRACT SUM', F('C9-C8', o.V - o.co)), R2(2, 'NET CHANGE BY CHANGE ORDERS', co.length ? F(co.join('+'), o.co) : 0), R2(3, 'CONTRACT SUM TO DATE', F(`'G703'!C${tot}`, o.V)), R2(4, 'TOTAL COMPLETED AND STORED TO DATE (Column G)', F(`'G703'!G${tot}`, o.G)), { v: ['', 'Retainage', a.ret / 100], s: [S.fMid, S.fText, S.fPct] }, R2(5, 'RETAINAGE (Column I)', F(`'G703'!J${tot}`, o.held)), R2(6, 'TOTAL EARNED LESS RETAINAGE (Line 4 less 5)', F('C10-C12', o.G - o.held)), R2(7, 'LESS PREVIOUS CERTIFICATES FOR PAYMENT', o.before), R2(8, 'CURRENT PAYMENT DUE', F('C13-C14', o.due), 1), R2(9, 'BALANCE TO FINISH, WITH RETAINAGE (Line 3 less 6)', F('C9-C13', o.V - o.G + o.held))];
    const g2 = [['APPLICATION FOR PAYMENT, G702 FORMAT', '', ''], ['TO OWNER', t.owner || '', ''], ['PROJECT', t.name, ''], ['CONTRACT FOR', t.what || '', ''], ['ARCHITECT', t.arch || '', ''], ['APPLICATION', `No. ${a.no}, ${mdy(a.date)}, period to ${mdy(a.to)}`, ''], ...rows.map((q) => q.v)];
    return PE.xlsx.workbook([{ name: 'G702', plain: true, free: true, portrait: true, columns: [C('', 16), C('', 62), C('', 20)], rows: g2, styles: [[S.title], ...Array(5).fill([S.bold, S.wrap]), ...rows.map((q) => q.s)], rowHeights: [22, 0, 0, 0, 0, 26] }, { name: 'G703', plain: true, free: true, columns: [7, 40, 14, 15, 14, 16, 16, 8, 14, 13].map((w) => C('', w)), rows: g3, styles: st, rowHeights: [22, 0, 0, 0, 0, 62], merges: ['G5:H5'], titles: [5, 6] }]);
  }
  const payListExcel = (t) => { const S = PE.xlsx.ST, p = payRows(t), $ = t.cents ? S.num : S.int, $t = t.cents ? S.totalNum : S.totalInt; return PE.xlsx.workbook([{ name: 'Pay list', title: `${t.name}: pay list, ${mdy(today())}`, columns: [C('Subcontractor', 28), C('Trade', 22), C('Req', 7), C('Where it is', 18), C('They ask', 14, $), C('We pay', 14, $), C('Retainage held', 15, $), C('Contract to date', 16, $), C('Papers missing', 34), C('Pay by', 12), C('Paid', 12), C('How', 20)], rows: p.l.map((x) => [byName(x.s), x.s.trade, x.on ? String(x.r.no) : '', SAYS[x.st], x.on ? x.m.asked : '', x.on ? x.m.due : '', x.m.held, x.m.sum, x.on ? M.missing(x.s, x.r).join(', ') : '', x.on ? mdy(x.r.by) : '', x.st === 'paid' ? mdy(x.r.paid.d) : '', x.st === 'paid' ? x.r.paid.how : '']), footer: [{ values: ['Total', '', '', '', p.asked, p.due, p.held, sum(p.l, (x) => x.m.sum), '', '', '', ''], styles: [, , , , $t, $t, $t, $t] }] }]); };
  /** The Scope of Work: sections in Roman numerals, no prices, the company's own lines left to fill in. */
  async function sowExcel(t, s, look) {
    const S = PE.xlsx.ST, rows = [], styles = [], hts = [], picks = [], put = (v, st, h = 0) => { rows.push(v); styles.push(st); hts.push(h); }, tall = (x, w) => Math.max(1, Math.ceil(String(x || '').length / w)), pic = await picture(look.logo, 190, 60);
    put(['', '', '', '', ''], [], pic ? pic.h * 0.75 + 10 : 6);
    put(['SCOPE OF WORK', '', 'Contractor:', '', ''], [S.title, S.text, S.bold]);
    put(['PROJECT', t.name, 'Attn:', '', ''], [S.bold, S.wrap, S.bold]);
    put(['TRADE', [s.csi, s.trade].filter(Boolean).join(' - '), 'Phone, email:', '', ''], [S.bold, S.wrap, S.bold]);
    put(['', '', 'Date:', '', ''], [S.bold, S.wrap, S.bold]);
    s.scope.forEach((h, i) => {
      put(['', '', '', '', ''], []);
      put([roman(i), `${h.t.replace(/:$/, '')}:`, 'INCLUDED', 'ADD ALTERNATE', 'COMMENTS'], [S.fGray, S.fGray, S.fGray, S.fGray, S.fGray], 18);
      const from = rows.length + 1;
      for (const [no, q] of numbered(h.items)) put([/^\d+$/.test(no) ? +no : no, q.t, q.yn, q.alt || '', q.com || ''], [q.kid ? S.fKidNo : S.fMid, q.kid ? S.fKid : S.fText, S.fMid, S.fMid, S.fText], Math.max(tall(q.t, q.kid ? 74 : 78), tall(q.com, 26)) * 15 + 3);
      if (rows.length >= from) picks.push({ ref: `C${from}:C${rows.length}`, list: 'Y,N,N/A' }, { ref: `D${from}:D${rows.length}`, list: 'Y' });
    });
    return PE.xlsx.workbook([{ name: 'SOW', plain: true, free: true, portrait: true, columns: [C('', 14), C('', 72), C('', 13), C('', 18), C('', 28)], rows, styles, rowHeights: hts, picks, ...(pic ? { images: [{ row: 0, col: 1, bytes: pic.bytes, w: pic.w, h: pic.h }] } : {}) }]);
  }
  /** A logo as a JPEG on white, to fit in w × h. */
  async function picture(url, w, h) {
    if (!url) return null;
    try {
      const im = new Image();
      await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url; });
      const k = Math.min(w / im.width, h / im.height), c = document.createElement('canvas');
      c.width = im.width; c.height = im.height;
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0);
      const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
      return { bytes: new Uint8Array(await b.arrayBuffer()), w: Math.round(im.width * k), h: Math.round(im.height * k) };
    } catch (e) { return null; }
  }

  Object.assign(PE.subs, { lines, sheetRows, readSov, readReq, match, whose, readSow, readTeam, guess, guessOwn, linesFrom, scopeFrom, numbered, payPdf, backPdf, teamPdf, dutyPdf, payListPdf, payExcel, payListExcel, sowExcel });
})();
