/* PDFSmith — Scheduling Studio's files: an Excel schedule brought in (a tab for each building with its apartments in a grid,
 * their colors by its legend, and the available dates; or a plain list with headings), an Excel file made of one (the same way
 * round, with every change), and the pages to print. The studio itself: js/studio.js. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const { uid, stOf, ST, ORDER, when, sayDay, sayTime, sayFloor, iso, day, plus, rows, sorted, tidy, plural } = PE.studio;

  /* ---------- reading what's in a cell ---------- */
  const PHONE = /\(?\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g, TIME = /\b(\d{1,2})(?::(\d\d))?\s*([AP])\.?M\b\.?/gi;
  const DATE = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/g, SHORT = /\b(\d{1,2})\/(\d{1,2})\b/g;
  const t24 = (m) => { const h = (+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0); return +m[1] > 12 ? '' : `${String(h).padStart(2, '0')}:${m[2] || '00'}`; };
  const ymd = (y, m, d) => { y = +y < 100 ? 2000 + +y : +y; m = +m; d = +d; if (m > 12 && d <= 12) [m, d] = [d, m]; const x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? iso(x) : ''; };
  const serial = (n) => { const x = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5); return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(x.getUTCDate()).padStart(2, '0')}`; };
  const clean = (v) => String(v == null ? '' : v).replace(/[\s\u00a0]+/g, ' ').trim();
  const times = (t) => [...String(t).matchAll(TIME)].map(t24).filter(Boolean);
  /** The day (or first and last) and times in some words; what's left of them. */
  function dates(text, year) {
    const d = [];
    let rest = text.replace(DATE, (all, m, n, y) => { const q = ymd(y, m, n); if (!q) return all; d.push(q); return ' '; });
    if (!d.length && year) rest = rest.replace(SHORT, (all, m, n) => { const q = ymd(year, m, n); if (!q) return all; d.push(q); return ' '; });
    if (!d.length) return { rest };
    const t = [];
    rest = rest.replace(TIME, (...m) => { const q = t24(m); if (!q) return m[0]; t.push(q); return ' '; });
    d.sort();
    return { d: d[0], e: d[d.length - 1] > d[0] ? d[d.length - 1] : '', t: t[0] || '', u: t[1] || '', rest };
  }
  const SAYS = [['done', /\b(complete|completed|done|finished)\b/i], ['problem', /problem|issue|refus|on hold/i], ['going', /on.?going|in progress|started/i], ['asked', /\bask|request|pending|waiting/i], ['', /\bnot\b|\bopen\b|^none$/i], ['sched', /sched|booked|confirmed/i]];
  const byWords = (t) => { const s = clean(t); if (/^not /i.test(s)) return ''; const q = SAYS.find(([, re]) => re.test(s)); return q ? q[0] : null; };
  /** What a color says, when the legend doesn't: green, yellow, orange, red, blue. */
  function byColor(hex) {
    if (!hex) return null;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo;
    if (c < 0.1) return null;
    const h = (hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4) * 60;
    return h < 18 || h > 335 ? 'problem' : h < 52 ? 'going' : h < 75 ? 'sched' : h < 170 ? 'done' : h < 255 ? 'asked' : null;
  }
  const APT = /^(?:(?:apt|apartment|unit)\b\.?\s*#?\s*)?(\d{1,3}\s?-?\s?[A-Z]{1,2}|[A-Z]{1,2}\s?-?\d{1,3}|\d{3,4}|PH(?:\s?-?[A-Z0-9]{1,2})?|B[A-Z])(?![A-Za-z0-9])/i;
  const NAMED = /\b(apt|apartment|super|porter|lobby|office|store|laundry|boiler|roof|basement|cellar|hall|room|unit|penthouse)\b/i;
  /** A cell of a building's tab: "1D   Scheduled 2.24.25 - 8AM   555-555-0101" as its name, day, time, phones and what else it says. */
  function cell(v, year) {
    const text = String(v).replace(/\u00a0/g, ' ').trim(), ph = [];
    let rest = text.replace(PHONE, (p) => { ph.push(p.replace(/[().\s]+/g, '-').replace(/^-|-$/g, '')); return '  '; });
    const q = dates(rest, year);
    rest = q.rest;
    const m = APT.exec(rest);
    let n;
    if (m) { n = m[1].replace(/\s+/g, '').toUpperCase(); rest = rest.slice(m[0].length); } else { n = clean(rest.split(/\s{2,}|\n|\bscheduled\b/i)[0]); rest = rest.slice(rest.indexOf(n) + n.length); }
    rest = rest.replace(/^[\s\-–—:,.]*scheduled\b/i, ' ').replace(/\bno phone(?: number)?\b\.?/gi, ' ').replace(/\(\s*\)/g, ' ').replace(ph.length > 1 ? /^[\s\-–—:,.]*(or|and)\b/i : /^\s*or\s*$/i, ' ');
    return { n, apt: !!m, ph, note: clean(rest).replace(/^[\s\-–—:,.]+|[\s\-–—:,]+$/g, ''), d: q.d || '', e: q.e || '', t: q.t || '', u: q.u || '' };
  }

  /* ---------- a workbook as a schedule ---------- */
  const HEAD = { place: /^(apt|apartment|unit|place|space|room|location)\b/i, bld: /^(building|bldg|address|property)\b/i, floor: /^(floor|fl|level)\b/i, phase: /^phase\b/i, until: /^(until|end time|to time)\b/i, to: /^(to|end|last day|through)\b/i, date: /\b(dates?|day)\b|^scheduled( for)?$|^when$|^from$/i, time: /\btime\b|^start/i, phone: /phone|\btel\b|^cell\b|contact/i, state: /status|progress/i, by: /access|given by|contact name/i, note: /note|comment|remark/i };
  /** The headings of a list: which column is what (null: it isn't one). */
  function heads(sheet) {
    for (const r of sheet.rows.slice(0, 8)) {
      const at = {};
      for (const c of r) { const t = clean(c.v), k = t.length < 30 && Object.keys(HEAD).find((q) => at[q] === undefined && HEAD[q].test(t)); if (k) at[k] = c.c; }
      if (Object.keys(at).length >= 2) return { at, row: r[0].r };
    }
    return null;
  }
  const dayOf = (c, year) => (c == null ? '' : typeof c.v === 'number' ? (c.v > 30000 && c.v < 90000 ? serial(c.v) : '') : dates(clean(c.v), year).d || '');
  const timeOf = (c) => { if (!c) return ''; if (typeof c.v !== 'number') return times(c.v)[0] || ''; const m = Math.round((c.v % 1) * 1440); return m ? `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` : ''; };

  /** book: PE.xlsx.read's. → { job, left: [cells that aren't an apartment] } */
  function read(book, file, me) {
    // (2026.12.28 - 45 Oak - Window Replacement Schedule: its date, its project, what it's for)
    const called = clean(file.replace(/\.\w+$/, '').replace(/^[0-9a-f]{8}-/, '').replace(/_+/g, ' ')).replace(/\s*\(\d+\)$/, ''), dated = /^\d{4}[.\-]\d\d?[.\-]\d\d?\s*[-–]?\s*(.+)$/.exec(called), parts = dated ? dated[1].split(/\s+[-–]\s+/) : [called], of = parts.length > 1 ? parts.shift() : '';
    const job = { id: uid(), name: parts.join(' - ').replace(/\s*[-–]?\s*\bschedule$/i, '') || 'Schedule', ...(of ? { project: of } : {}), phases: [], buildings: [], days: [], places: [], log: [] }, left = [];
    const all = book.filter((s) => s.rows.length).map((s) => ({ s, h: heads(s) })), isDays = (h) => h && h.at.date !== undefined && h.at.time !== undefined && h.at.place === undefined && h.at.bld === undefined;
    // (a checklist's own tab: which places have which scopes, what's done and what's approved)
    const checks = all.filter(({ s, h }) => h && h.at.place !== undefined && s.rows.some((r) => r[0].r === h.row && r.some((c) => /^scope$/i.test(clean(c.v)))));
    const lists = all.filter((x) => x.h && x.h.at.place !== undefined && !checks.includes(x)), days = all.filter(({ h }) => isDays(h)), grids = all.filter((x) => !lists.includes(x) && !checks.includes(x) && !days.includes(x) && x.s.rows.some((r) => r.some((c) => typeof c.v === 'string' && APT.test(c.v.trim()))));
    const text = JSON.stringify(book.map((s) => s.rows.map((r) => r.map((c) => c.v)))), years = [...text.matchAll(DATE)].map((m) => (+m[3] < 100 ? 2000 + +m[3] : +m[3])), year = years.sort((a, b) => years.filter((y) => y === b).length - years.filter((y) => y === a).length)[0] || new Date().getFullYear();
    const phase = (n) => { const name = clean(n) || 'Phase 1'; let h = job.phases.find((q) => q.name.toLowerCase() === name.toLowerCase()); if (!h) job.phases.push((h = { id: uid(), name })); return h.id; };
    const bld = (n) => { const name = clean(n) || 'Building'; let b = job.buildings.find((q) => q.name.toLowerCase() === name.toLowerCase()); if (!b) job.buildings.push((b = { id: uid(), name })); return b.id; };
    const place = (b, n, f) => { let p = job.places.find((q) => q.b === b && q.n.toLowerCase() === n.toLowerCase()); if (!p) job.places.push((p = { id: uid(), b, n, f, ph: [], note: '', st: {} })); return p; };
    const floorOf = (n) => { const m = /^(\d{1,3})-?[A-Z]{1,2}$/i.exec(n) || /^(\d{1,2})\d\d$/.exec(n); return m ? String(+m[1]) : /^PH/i.test(n) ? 'Penthouse' : /^B[A-Z]$|basement|cellar/i.test(n) ? 'Basement' : ''; };

    for (const { s, h } of days) for (const r of s.rows) {
      const get = (c) => r.find((x) => x.c === c), d = r[0].r > h.row && dayOf(get(h.at.date), year);
      if (!d || job.days.some((q) => q.d === d)) continue;
      const c = get(h.at.time), l = c && typeof c.v === 'string' ? times(c.v) : [timeOf(c)].filter(Boolean), slots = r.map((x) => /(\d+)\s*slots?\b/i.exec(String(x.v))).find(Boolean), n = slots && l.length ? Math.max(1, Math.round(+slots[1] / l.length)) : 1;
      job.days.push({ d, t: [...new Set(l)].sort().map((t) => [t, n]) });
    }
    for (const { s } of grids) {
      // its legend: words beside their colors (or on them), under "Legend"
      const cells = s.rows.flat(), mark = cells.find((c) => /^(legend|key|colou?rs?)$/i.test(clean(c.v))), key = new Map();
      if (mark) for (const c of cells) if (c.r > mark.r && c.c >= mark.c - 1 && c.c <= mark.c + 2 && c.v !== '' && byWords(c.v) != null) { const near = [c, ...[1, -1].map((k) => s.at(c.r, c.c + k))].find((q) => q && q.fill && (q === c || q.c >= mark.c - 1)); if (near) key.set(near.fill, byWords(c.v)); }
      const title = s.rows[0].find((c) => c.v !== ''), [name, ph] = title && title.r === 1 && title.c === 1 && !cell(title.v).apt ? clean(title.v).split(' | ') : [s.name], b = bld(name || s.name), at = phase(ph), found = [];
      for (const r of s.rows) {
        const l = r.filter((c) => c.v !== '' && c !== title && !(mark && c.c >= mark.c - 1 && (c.c >= mark.c || key.has(c.fill)) && c.r >= mark.r)).map((c) => ({ c, x: cell(typeof c.v === 'number' && Number.isInteger(c.v) ? String(c.v) : c.v, year) }));
        const ok = l.filter(({ x }) => x.apt || (x.n && x.n.length <= 28 && (NAMED.test(x.n) || l.some((q) => q.x.apt))));
        left.push(...l.filter((q) => !ok.includes(q)).map(({ c }) => ({ b: name, v: clean(c.v) })));
        if (ok.length) found.push(ok);
      }
      found.forEach((l, i) => {
        // (a named one, like the super's, is on the floor of those beside it; alone above the first floor, on the ground floor)
        const floors = l.map(({ x }) => floorOf(x.n)).filter(Boolean), next = found.slice(i + 1).flatMap((q) => q.map(({ x }) => floorOf(x.n))).find(Boolean), mine = floors[0] || (next === '1' ? 'Ground' : 'Other');
        for (const { c, x } of l) {
          const p = place(b, x.n, floorOf(x.n) || mine), k = c.fill && key.has(c.fill) ? key.get(c.fill) : byColor(c.fill), s0 = k != null ? k : /\b(completed?|done)\b/i.test(x.note) ? 'done' : x.d ? 'sched' : '';
          p.ph = [...new Set([...p.ph, ...x.ph])];
          if (x.note) p.note = x.note;
          p.st[at] = tidy({ s: s0, d: x.d, e: x.e, t: x.t, u: x.u });
        }
      });
    }
    if (!grids.length) for (const { s, h } of lists) for (const r of s.rows) {
      if (r[0].r <= h.row) continue;
      const get = (k) => (h.at[k] === undefined ? null : r.find((x) => x.c === h.at[k])), say = (k) => { const c = get(k); return c ? clean(c.v) : ''; }, n = say('place');
      if (!n) continue;
      const raw = cell(n, year), nm = raw.apt && !raw.note ? raw.n : n, p = place(bld(say('bld') || (/^sheet ?\d*$/i.test(s.name) ? job.name : s.name)), nm, say('floor').replace(/^(floor|fl\.?)\s*/i, '') || floorOf(nm) || 'Other');
      const d = dayOf(get('date'), year), w = byWords(say('state')), c = get('state') || get('place'), k = say('state') ? w : byColor(c && c.fill);
      p.ph = [...new Set([...p.ph, ...((say('phone').match(PHONE) || []).map((x) => x.trim()))])];
      if (say('note')) p.note = say('note');
      p.st[phase(say('phase'))] = tidy({ s: k != null ? k : d ? 'sched' : '', d, e: dayOf(get('to'), year), t: timeOf(get('time')) || (get('date') && typeof get('date').v === 'string' ? times(get('date').v)[0] : '') || '', u: timeOf(get('until')), by: say('by') });
    }
    if (!job.places.length) return null;
    for (const { s, h } of checks) {
      const top = s.rows.find((r) => r[0].r === h.row), at = (re) => (top.find((c) => re.test(clean(c.v))) || {}).c, C = { trade: at(/^trade$/i), scope: at(/^scope$/i), work: at(/^demo/i), n: at(/^items$/i), done: at(/^done$/i), when: at(/^finished$/i), by: at(/^finished by$/i), ok: at(/^approved$/i), okBy: at(/^approved by$/i) }, all = new Map();
      for (const r of s.rows) {
        const get = (c) => r.find((x) => x.c === c), say = (c) => { const x = get(c); return x ? clean(x.v) : ''; }, scope = say(C.scope), b = job.buildings.find((q) => q.name.toLowerCase() === say(h.at.bld).toLowerCase()), p = r[0].r > h.row && scope && job.places.find((q) => q.n.toLowerCase() === say(h.at.place).toLowerCase() && (!b || q.b === b.id));
        if (!p) continue;
        const demo = /^demo$/i.test(say(C.work)), id = PE.studio.scopeId(say(C.trade), scope, demo), tick = (c, by) => { const d = dayOf(get(c), year); return d ? { at: new Date(`${d}T12:00:00`).toISOString(), by: say(by) } : null; }, n = +say(C.n) || 1, was = tick(C.when, C.by) || (+say(C.done) >= n ? { at: new Date().toISOString(), by: '' } : null), ok = tick(C.ok, C.okBy);
        if (!all.has(id)) all.set(id, { id, name: scope, trade: say(C.trade), ...(demo ? { work: 'Demo' } : {}), in: {} });
        all.get(id).in[p.id] = 1;
        if (was || ok) p.sc = { ...(p.sc || {}), [id]: { ...(was ? { done: was } : {}), ...(ok ? { ok } : {}), n: scope, ...(say(C.trade) ? { tr: say(C.trade) } : {}), ...(demo ? { w: 'Demo' } : {}) } };
      }
      for (const x of all.values()) if (Object.keys(x.in).length === job.places.length) delete x.in;
      if (all.size) job.scopes = [...all.values()];
    }
    if (!job.phases.length) phase('');
    job.days.sort((a, b) => (a.d < b.d ? -1 : 1));
    job.places = sorted(job.places);
    job.log.push({ id: uid(), at: new Date().toISOString(), who: me || '', text: `Brought in from ${file}: ${plural(job.places.length, 'place')} in ${plural(job.buildings.length, 'building')}`, why: '', note: '' });
    return { job, left };
  }

  /* ---------- as Excel: laid out as the ones it reads ---------- */
  const mdy = (d) => { const [y, m, n] = d.split('-').map(Number); return `${m}/${n}/${y}`; }, ap = (t) => sayTime(t).replace(/\u00a0/g, ''), COL = { '': 'pNone', asked: 'pAsked', sched: 'pSched', going: 'pGoing', done: 'pDone', problem: 'pProblem' };
  const span = (x) => (x.d ? `${mdy(x.d)}${x.t ? ` ${ap(x.t)}` : ''}${x.e ? ` - ${mdy(x.e)}` : ''}${x.u ? `${x.e ? ' ' : ' - '}${ap(x.u)}` : ''}` : '');
  /** checks: the checklist, as Studio.checklist() has it: [[place, scopes]] */
  function excel(job, checks = []) {
    const S = PE.xlsx.ST, used = new Set(), date = (d) => (d ? new Date(`${d}T00:00:00`) : ''), many = job.phases.length > 1;
    const name = (t) => { const n = t.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Sheet'; let q = n; for (let k = 2; used.has(q.toLowerCase()); k++) q = `${n.slice(0, 27)} ${k}`; used.add(q.toLowerCase()); return q; };
    const sheets = [{ name: name('Available Dates'), columns: [{ header: 'Dates', width: 14, style: S.dateTop }, { header: 'Slots', width: 10, style: S.top }, { header: 'Time', width: 34, style: S.top }, { header: 'Booked', width: 60, style: S.wrap }], rows: job.days.map((q) => [date(q.d), plural(q.t.reduce((n, t) => n + t[1], 0), 'Slot'), q.t.map((t) => ap(t[0])).join('-'), job.places.flatMap((p) => job.phases.filter((h) => stOf(p, h.id).d === q.d && ['sched', 'going'].includes(stOf(p, h.id).s)).map((h) => `${stOf(p, h.id).t ? `${ap(stOf(p, h.id).t)} ` : ''}${p.n}, ${(job.buildings.find((b) => b.id === p.b) || {}).name}`)).join('\n')]) }];
    for (const h of job.phases) for (const b of job.buildings) {
      if (h !== job.phases[0] && !job.places.some((p) => p.b === b.id && stOf(p, h.id).s)) continue;
      const g = rows(job, b.id), key = ORDER.filter(Boolean), out = [], styles = [], hts = [];
      for (let i = 0; i < Math.max(g.floors.length, key.length); i++) {
        const row = Array(g.cols + 2).fill(''), st = Array(g.cols + 2).fill(S.text);
        for (const { p, col } of (g.floors[i] || { cells: [] }).cells) { const x = stOf(p, h.id); row[col] = [p.n, x.d ? `Scheduled ${span(x)}` : '', p.ph.join(' '), p.note].filter(Boolean).join('\n'); st[col] = S[COL[x.s]]; }
        if (key[i]) { row[g.cols + 1] = ST[key[i]]; st[g.cols + 1] = S[COL[key[i]]]; }
        out.push(row); styles.push(st); hts.push(Math.max(18, ...row.map((v) => String(v).split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 25)), 0) * 15 + 3)));
      }
      const legend = Array(g.cols + 2).fill('');
      legend[0] = many ? `${b.name} | ${h.name}` : b.name;
      legend[g.cols + 1] = 'Legend';
      sheets.push({ name: name(many && h !== job.phases[0] ? `${b.name.slice(0, 18)} ${h.name}` : b.name), plain: true, columns: legend.map((v, i) => ({ header: '', width: i === g.cols ? 4 : i > g.cols ? 18 : 25 })), rows: [legend, ...out], styles: [legend.map((v, i) => (v ? (i ? S.bold : S.title) : S.text)), ...styles], rowHeights: [24, ...hts] });
    }
    const nm = (id) => (job.buildings.find((b) => b.id === id) || {}).name || '', C = (header, width, style = S.top) => ({ header, width, style });
    sheets.push({ name: name('List'), columns: [C('Building', 20), C('Floor', 10), C('Apartment', 14), ...(many ? [C('Phase', 14)] : []), C('Status', 15), C('Date', 13, S.dateTop), C('To', 13, S.dateTop), C('Time', 10), C('Until', 10), C('Access given by', 20), C('Phone', 24), C('Note', 40, S.wrap)], rows: [], styles: [] });
    const list = sheets[sheets.length - 1];
    for (const p of job.places) for (const h of job.phases) { const x = stOf(p, h.id); list.rows.push([nm(p.b), p.f, p.n, ...(many ? [h.name] : []), ST[x.s], date(x.d), date(x.e), ap(x.t || ''), ap(x.u || ''), x.by || '', p.ph.join(', '), p.note]); list.styles.push(Object.assign([], { [many ? 4 : 3]: S[COL[x.s]] })); }
    const on = (t) => (t ? date(iso(new Date(t))) : '');
    if (checks.length) sheets.push({ name: name('Checklist'), columns: [C('Building', 20), C('Floor', 10), C('Apartment', 14), C('Trade', 20), C('Scope', 34, S.wrap), C('Demo / New', 11), C('Items', 9), C('Done', 9), C('Finished', 13, S.dateTop), C('Finished by', 18), C('Approved', 13, S.dateTop), C('Approved by', 20)], rows: checks.flatMap(([p, l]) => l.map((x) => [nm(p.b), p.f, p.n, x.trade, x.name, x.work, x.n || 1, x.n ? x.done : x.all ? 1 : 0, x.all ? on(x.at) : '', x.all ? x.by || '' : '', x.ok ? on(x.ok.at) : '', x.ok ? x.ok.by : ''])) });
    const side = (x) => [ST[x.s], span(x)].filter(Boolean).join(' ');
    sheets.push({ name: name('Record'), columns: [C('When', 18, S.date), C('Who', 18), C('Building', 20), C('Apartment', 14), ...(many ? [C('Phase', 14)] : []), C('Was', 34, S.wrap), C('Now', 34, S.wrap), C('Access given by', 20), C('Why', 28, S.wrap), C('Note', 44, S.wrap)], rows: job.log.slice().reverse().map((g) => { const p = job.places.find((q) => q.id === g.p); return [new Date(g.at), g.who, p ? nm(p.b) : '', p ? p.n : g.n || '', ...(many ? [(job.phases.find((h) => h.id === g.ph) || {}).name || ''] : []), g.a ? side(g.a) : '', g.text || side(g.z), (g.z && g.z.by) || '', g.why, g.note]; }) });
    return PE.xlsx.workbook(sheets);
  }

  /* ---------- to print ---------- */
  /** o: { board, days, checks: the checklist, [[place, scopes]], record, phones, b: one building, today, ph: the phase on the board, project, logo (data URL), line } → the PDF's bytes */
  async function pdf(job, o) {
    const { PDFDocument, StandardFonts, rgb } = PDFLib, doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const W = 792, H = 612, M = 32, hex = (h) => rgb(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)), ink = hex('#1d2126'), mid = hex('#5d666f'), rule = hex('#cfd4d9'), white = rgb(1, 1, 1);
    const COLOR = { '': '#cfd4d9', asked: '#2f7fd6', sched: '#f2c200', going: '#ef7d00', done: '#1f9d4c', problem: '#d92d3a' }, tint = (s) => { const c = COLOR[s]; return s ? rgb(...[1, 3, 5].map((i) => 1 - (1 - parseInt(c.slice(i, i + 2), 16) / 255) * 0.17)) : white; };
    const T = (t, f = font) => PE.pdfio.sanitize(String(t == null ? '' : t).replace(/[\t\u00a0]/g, ' '), f), wide = (t, f, z) => f.widthOfTextAtSize(t, z);
    const cut = (t, f, z, w) => { let s = T(t, f); if (wide(s, f, z) <= w) return s; while (s.length > 1 && wide(`${s}…`, f, z) > w) s = s.slice(0, -1); return `${s.trimEnd()}…`; };
    const wrap = (t, f, z, w) => { const out = []; for (const para of String(t || '').split('\n')) { let l = ''; for (let q of T(para, f).split(/\s+/).filter(Boolean)) { if (l && wide(`${l} ${q}`, f, z) > w) { out.push(l); l = ''; } while (!l && wide(q, f, z) > w && q.length > 1) { let k = q.length - 1; while (k > 1 && wide(q.slice(0, k), f, z) > w) k--; out.push(q.slice(0, k)); q = q.slice(k); } l = l ? `${l} ${q}` : q; } if (l) out.push(l); } return out; };
    let logo = null;
    try { if (o.logo) logo = await (/^data:image\/png/.test(o.logo) ? doc.embedPng(o.logo) : doc.embedJpg(o.logo)); } catch (e) { /* (a kind it can't hold: without it) */ }
    let page, y;
    const say = (t, x, yy, z = 9, f = font, c = ink) => t && page.drawText(T(t, f), { x, y: yy - z * 0.76, size: z, font: f, color: c });
    const line = (yy, c = rule, x0 = M, x1 = W - M) => page.drawLine({ start: { x: x0, y: yy }, end: { x: x1, y: yy }, thickness: 0.7, color: c });
    const head = (title, sub) => {
      page = doc.addPage([W, H]);
      y = H - 26;
      let x = M;
      if (logo) { const k = Math.min(110 / logo.width, 38 / logo.height); page.drawImage(logo, { x: M, y: y - logo.height * k + 2, width: logo.width * k, height: logo.height * k }); x += logo.width * k + 14; }
      const names = [o.project, job.name].filter(Boolean).join(' · '), room = Math.min(260, wide(T(names, bold), bold, 9.5)), said = `As of ${sayDay(o.today, true)}`;
      say(cut(title, bold, 17, W - M - x - room - 20), x, y, 17, bold);
      say(cut(sub, font, 9.5, W - M - x - 200), x, y - 21, 9.5, font, mid);
      say(cut(names, bold, 9.5, 260), W - M - room, y - 1, 9.5, bold);
      say(said, W - M - wide(T(said), font, 9), y - 15, 9, font, mid);
      y -= 44;
    };
    const blds = job.buildings.filter((b) => !o.b || b.id === o.b), many = job.phases.length > 1, nm = (id) => (job.buildings.find((b) => b.id === id) || {}).name || '', phase = (id) => (job.phases.find((h) => h.id === id) || {}).name || '';

    if (o.board) for (const b of blds) {
      const l = job.places.filter((p) => p.b === b.id), g = rows(job, b.id), n = (s) => l.filter((p) => stOf(p, o.ph).s === s).length;
      if (!l.length) continue;
      const lab = 44, gap = 4, cw = (W - 2 * M - lab) / Math.max(4, g.cols) - gap, z = cw < 70 ? 6.5 : 7.5, title = `${b.name}${many ? ` · ${phase(o.ph)}` : ''}`, sub = `${n('done')} of ${l.length} complete${b.super ? ` · Super: ${b.super}${b.phone && o.phones ? `, ${b.phone}` : ''}` : ''}`;
      const key = () => { let x = M; for (const s of ORDER) { page.drawRectangle({ x, y: y - 8, width: 8, height: 8, color: s ? hex(COLOR[s]) : white, borderColor: rule, borderWidth: s ? 0 : 0.8 }); const t = `${ST[s]} ${n(s)}`; say(t, x + 12, y - 0.5, 8.5); x += wide(T(t), font, 8.5) + 28; } y -= 20; };
      head(title, sub);
      key();
      for (const r of g.floors) {
        const cells = r.cells.map(({ p, col }) => { const x = stOf(p, o.ph); return { p, col, x, t: [...(x.d ? wrap(when(x), bold, z, cw - 13).map((t) => [t, bold]) : []), ...(o.phones && p.ph.length ? wrap(p.ph.join(', '), font, z, cw - 13).slice(0, 2).map((t) => [t, font]) : []), ...wrap(p.note, font, z, cw - 13).slice(0, 4).map((t) => [t, font])] }; });
        const h = Math.max(30, ...cells.map((c) => 20 + c.t.length * (z + 2)));
        if (y - h < 34) { head(`${title}, continued`, sub); key(); }
        say(cut(sayFloor(r.f), font, 8.5, lab - 4), M, y - 6, 8.5, font, mid);
        for (const c of cells) {
          const x = M + lab + c.col * (cw + gap);
          page.drawRectangle({ x, y: y - h, width: cw, height: h, color: tint(c.x.s), borderColor: rule, borderWidth: 0.7 });
          if (c.x.s) page.drawRectangle({ x, y: y - h, width: 4, height: h, color: hex(COLOR[c.x.s]) });
          const s = c.x.s ? ST[c.x.s] : '', sw = wide(T(s), font, z - 0.5), name = cut(c.p.n, bold, 10, cw - 13);
          say(name, x + 8, y - 5, 10, bold);
          if (s && wide(name, bold, 10) + sw + 16 < cw) say(s, x + cw - sw - 4, y - 6.5, z - 0.5, font, mid);
          c.t.forEach(([t, f], i) => say(t, x + 8, y - 18 - i * (z + 2), z, f));
        }
        y -= h + gap;
      }
    }
    /** A table over as many pages as it takes. cols: [[heading, width]]; list: [{ cells, s: its status, top: a heading over it, box }] */
    const table = (title, sub, cols, list, none) => {
      const Z = 8.5, sum = cols.reduce((t, c) => t + c[1], 0), ws = cols.map((c) => (c[1] / sum) * (W - 2 * M)), top = () => { let x = M; cols.forEach((c, i) => { say(c[0], x + 3, y, 8, bold, mid); x += ws[i]; }); y -= 13; line(y + 1, ink); };
      head(title, sub);
      if (!list.length) return say(none, M, y - 6, 10, font, mid);
      top();
      for (const r of list) {
        const t = r.cells.map((c, i) => wrap(c, r.bold === i ? bold : font, Z, ws[i] - 8)), h = Math.max(1, ...t.map((q) => q.length)) * (Z + 2) + 6;
        if (y - h - (r.top ? 20 : 0) < 34) { head(`${title}, continued`, sub); top(); }
        if (r.top) { page.drawRectangle({ x: M, y: y - 17, width: W - 2 * M, height: 15, color: hex('#eef1f4') }); say(r.top, M + 4, y - 5.5, 9, bold); y -= 19; }
        let x = M;
        t.forEach((q, i) => { if ([].concat(r.box).includes(i)) page.drawRectangle({ x: x + 3, y: y - 13, width: 9, height: 9, borderColor: mid, borderWidth: 0.8 }); if (r.s !== undefined && r.mark === i) page.drawRectangle({ x: x - 1, y: y - h + 2, width: 2.5, height: h - 4, color: hex(COLOR[r.s]) }); q.forEach((s, k) => say(s, x + 4, y - 4 - k * (Z + 2), Z, r.bold === i ? bold : font)); x += ws[i]; });
        y -= h;
        line(y);
      }
    };
    if (o.days) {
      const l = job.places.filter((p) => !o.b || p.b === o.b).flatMap((p) => job.phases.map((h) => ({ p, h, x: stOf(p, h.id) }))).filter(({ x }) => ['sched', 'going'].includes(x.s) && x.d && (x.e || x.d) >= o.today).sort((a, z) => (a.x.d + (a.x.t || '') < z.x.d + (z.x.t || '') ? -1 : a.x.d + (a.x.t || '') > z.x.d + (z.x.t || '') ? 1 : 0));
      let last = '';
      table('Days ahead', `${plural(l.length, 'visit')}${o.b ? ` at ${nm(o.b)}` : ''}`, [['Done', 26], ['Time', 74], ['Apartment', 62], ['Building', 110], ...(many ? [['Phase', 60]] : []), ...(o.phones ? [['Phone', 90]] : []), ['Access from', 80], ['Note', 200]],
        l.map(({ p, h, x }) => { const d = `${sayDay(x.d, true)}`, top = d === last ? '' : (last = d); return { top, box: 0, mark: 2, s: x.s, bold: 2, cells: ['', `${x.t ? sayTime(x.t) : 'Any time'}${x.u ? ` – ${sayTime(x.u)}` : ''}${x.e ? ` to ${sayDay(x.e)}` : ''}`, p.n, nm(p.b), ...(many ? [h.name] : []), ...(o.phones ? [p.ph.join(', ')] : []), x.by || '', p.note] }; }), 'Nothing is scheduled from today on.');
    }
    if (o.checks) {
      const l = o.checks.filter(([p]) => !o.b || p.b === o.b), all = l.flatMap((q) => q[1]), d = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      let last = null;
      table('Checklist', `${all.filter((x) => x.all).length} of ${all.length} done, ${all.filter((x) => x.ok).length} approved`, [['Apartment', 70], ['Trade', 100], ['What’s to be done', 170], ['Items', 60], ['Done', 110], ['Approved', 130], ['Note', 110]],
        l.flatMap(([p, q]) => q.map((x) => { const top = p.b === last ? '' : ((last = p.b), nm(p.b)); return { top, bold: 2, box: [...(x.all ? [] : [4]), ...(x.ok ? [] : [5])], cells: [p.n, x.trade, `${x.name}${x.work ? ` (${x.work.toLowerCase()})` : ''}`, x.n > 1 ? `${x.done} of ${x.n}` : '', x.all ? [x.at ? d(x.at) : 'Done', x.by].filter(Boolean).join(', ') : '', x.ok ? [d(x.ok.at), x.ok.by].filter(Boolean).join(', ') : '', ''] }; })), 'Nothing on the checklist.');
    }
    if (o.record) {
      const side = (x) => [ST[x.s], when(x)].filter(Boolean).join(' · '), l = job.log.slice().reverse().filter((g) => !o.b || !g.p || (job.places.find((p) => p.id === g.p) || {}).b === o.b);
      table('Record of changes', `${plural(l.length, 'change')}, the newest first`, [['When', 92], ['Apartment', 104], ['Was', 130], ['Now', 130], ['Why', 120], ['Note', 130], ['Who', 74]], l.map((g) => { const p = job.places.find((q) => q.id === g.p), t = new Date(g.at); return { bold: 3, mark: 3, s: g.z ? g.z.s : undefined, cells: [`${t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}, ${t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`, p ? `${p.n}, ${nm(p.b)}${many ? `, ${phase(g.ph)}` : ''}` : g.n || '', g.a ? side(g.a) : '', g.text || side(g.z), g.why, [g.note, g.z && g.z.by ? `Access from ${g.z.by}` : ''].filter(Boolean).join('\n'), g.who] }; }), 'No changes yet.');
    }
    const n = doc.getPageCount();
    if (!n) return null;
    doc.getPages().forEach((p, i) => { page = p; const t = `Page ${i + 1} of ${n}`; line(26); say(o.line || job.name, M, 21, 8, font, mid); say(t, W - M - wide(t, font, 8), 21, 8, font, mid); });
    doc.setTitle(o.name || PE.studio.called(job));
    return doc.save();
  }

  Object.assign(PE.studio, { read, excel, pdf });
})();
