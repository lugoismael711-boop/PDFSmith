/* PDFSmith — Subcontractor Studio: the team, what each sub has to do (their scope, the schedules on the drawings that are
 * theirs), their SOV, their reqs checked against what the Completion tracker shows is done, and the G703 for the owner made
 * from it. What it holds and every number: js/subs-math.js. Its PDFs and Excel files: js/subs-files.js. Host: js/app.js. */
(function () {
  'use strict';
  const PE = window.PE, M = PE.subs, { uid, sum, mdy, today, DUTY, ANY, SAYS, PAPERS, amount, last, row, sums, where, cur } = M;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), icon = (n) => (PE.icons ? PE.icons.html(n) : '');
  const LOOK = { new: 'gray', none: 'gray', skip: 'gray', end: 'green', review: 'amber', ok: 'blue', paid: 'green' }, roman = (n) => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'][n] || String(n + 1);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, apt = (n) => (/^\d+-?[A-Z]{1,2}$/i.test(n) ? `Apt ${n}` : n);
  // the usual trades, with where they are in the specifications
  const CSI = [['Demolition', '02 40 00'], ['Concrete', '03 00 00'], ['Masonry', '04 00 00'], ['Structural Steel', '05 10 00'], ['Carpentry', '06 10 00'], ['Millwork', '06 40 00'], ['Waterproofing', '07 10 00'], ['Roofing', '07 50 00'], ['Doors', '08 10 00'], ['Windows', '08 50 00'], ['Drywall', '09 20 00'], ['Tile', '09 30 00'], ['Flooring', '09 60 00'], ['Painting', '09 90 00'], ['Appliances', '11 30 00'], ['Cabinets', '12 30 00'], ['Elevator', '14 20 00'], ['Sprinkler', '21 00 00'], ['Plumbing', '22 00 00'], ['Mechanical', '23 00 00'], ['Electrical', '26 00 00'], ['Fire Alarm', '28 30 00'], ['Sitework', '31 00 00'], ['Landscaping', '32 90 00']];
  const csiOf = (trade) => { const q = String(trade || '').toLowerCase(), x = CSI.find(([n]) => q === n.toLowerCase()) || CSI.find(([n]) => q && (q.includes(n.toLowerCase()) || n.toLowerCase().includes(q))); return x ? x[1] : ''; };
  const byName = (s) => s.name || `${s.trade || 'A trade'}, no sub yet`;

  /* The page as it should be now, put in the one on screen: what hasn't changed stays the same element, so the box or the button
   * being tapped isn't replaced under the finger, and what's being typed in one box stays while another one's amount goes in. */
  const keyOf = (e) => { const d = e.dataset, r = e.tagName === 'TR' && e.querySelector('[data-i]'); return [d.sb || d.sbIn || '', d.i || '', d.j || '', r ? r.dataset.i : '', e.tagName === 'TR' && e.classList.contains('where') ? 1 : ''].join('|'); };
  const alike = (a, b) => a.nodeName === b.nodeName && (a.nodeType !== 1 || (a.type === b.type && keyOf(a) === keyOf(b)));
  function patch(a, b, said) {
    let n = a.firstChild;
    const all = [...b.childNodes];
    all.forEach((w, i) => {
      let o = n;
      const over = [];
      while (o && !alike(o, w)) { if (w.nodeType !== 1) { o = null; break; } if (o.nodeType === 1) over.push(o); o = o.nextSibling; }
      if (!o || over.some((x) => all.slice(i + 1).some((q) => alike(x, q)))) return void a.insertBefore(w, n);
      while (n !== o) { const g = n; n = n.nextSibling; g.remove(); }
      n = o.nextSibling;
      if (o.nodeType !== 1) { if (o.nodeValue !== w.nodeValue) o.nodeValue = w.nodeValue; return; }
      const box = /^(INPUT|TEXTAREA|SELECT)$/.test(o.tagName), v = box ? w.value : '', live = box && o !== said && o === document.activeElement && o.tagName !== 'SELECT' && o.value !== o.defaultValue;
      for (const x of [...o.attributes]) if (!w.hasAttribute(x.name)) o.removeAttribute(x.name);
      for (const x of w.attributes) if (o.getAttribute(x.name) !== x.value) o.setAttribute(x.name, x.value);
      if (o.tagName === 'TEXTAREA') o.defaultValue = v;
      else patch(o, w, said);
      if (box && !live && o.value !== v) o.value = v;
    });
    while (n) { const g = n; n = n.nextSibling; g.remove(); }
  }

  class Studio {
    /** data: { team } (null: none yet). host: what the app does for it (js/app.js: subsHost). */
    constructor(root, data, host) {
      Object.assign(this, { root, data, host, tab: 'team', sub: null, page: 'req', own: 'form', open: new Set(), req: null, app: null, past: [], drew: 0 });
      root.classList.add('sb');
      root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-sb]');
        if (!b || b.disabled || !root.contains(b)) return;
        const f = this[`on_${b.dataset.sb}`];
        if (f) Promise.resolve(f.call(this, b.dataset.i, b.dataset.j, b)).catch((x) => { console.error(x); host.toast(`That didn’t work: ${x.message || x}`); });
      });
      // what was typed is kept at once; with the mouse down on a button, it's drawn once that's been clicked
      root.addEventListener('change', (e) => { const d = e.target.dataset; if (!d.sbIn) return; Object.assign(this, { wait: this.down, said: e.target }); try { this.typed(d.sbIn, e.target.type === 'checkbox' ? e.target.checked : e.target.value, d.i, d.j, e.target); } finally { Object.assign(this, { wait: false, said: null }); } });
      root.addEventListener('pointerdown', (e) => { this.down = e.pointerType === 'mouse'; }, true);
      for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, () => { if (this.down) setTimeout(() => { this.down = false; if (this.due) this.draw(); }); }, true);
      root.addEventListener('input', (e) => { if (e.target.tagName === 'TEXTAREA') this.grow(e.target); });
      // Enter goes down to the next line's box, as in Excel
      root.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.isComposing || e.target.tagName !== 'INPUT') return;
        e.preventDefault();
        const l = [...root.querySelectorAll(`input[data-sb-in="${e.target.dataset.sbIn}"]`)], n = l[l.indexOf(e.target) + (e.shiftKey ? -1 : 1)], k = n && [n.dataset.sbIn, n.dataset.i || '', n.dataset.j || ''];
        e.target.blur();
        const to = k && [...root.querySelectorAll(`input[data-sb-in="${k[0]}"]`)].find((x) => (x.dataset.i || '') === k[1] && (x.dataset.j || '') === k[2]);
        if (to) { to.focus(); to.select(); }
      });
      this.draw();
    }
    get t() { return this.data.team; }
    get s() { return this.t && this.sub ? this.t.subs.find((x) => x.id === this.sub) || null : null; }
    get r() { const s = this.s; return s ? s.reqs.find((x) => x.id === this.req) || last(s) : null; }
    get a() { return this.t.apps.find((x) => x.id === this.app) || cur(this.t); }
    $(n) { return M.money(n, this.t); }
    n(n) { return Math.abs(n) < 0.005 ? '–' : M.say(n, this.t); }

    /* ---------- changing it ---------- */
    /** Every change: as it was is kept for Undo, then it's saved and drawn. */
    did(fn, msg) {
      const was = JSON.stringify({ ...this.t, src: 0 }), r = fn();
      this.past.push(was);
      if (this.past.length > 40) this.past.shift();
      this.host.save();
      this.draw();
      if (msg) this.host.offer(typeof msg === 'function' ? msg(r) : msg, 'Undo', () => this.undo());
      return r;
    }
    undo() {
      const was = this.past.pop();
      if (!was) return void this.host.toast('Nothing to undo');
      const src = this.t.src;
      this.data.team = { ...JSON.parse(was), src };
      this.host.save();
      this.draw();
    }
    /** Another file, or the same one changed on another device. */
    use(o = {}) { this.past = []; Object.assign(this, { req: null, app: null }, o); if (!this.s) this.sub = null; this.draw(); }
    idle() { const ae = document.activeElement; return !(ae && this.root.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)); }
    back() { if (!this.sub) return false; this.on_back(); return true; }

    /* ---------- drawing it ---------- */
    draw() {
      this.due = this.wait;
      if (this.wait) return;
      const { root, t, s } = this, main = root.querySelector('.sb-main'), at = main && [main.scrollTop, ...[...main.querySelectorAll('.sb-wide')].map((e) => e.scrollLeft)], where_ = `${this.tab}|${this.sub}|${this.page}|${this.own}`, same = this.was === where_;
      this.was = where_;
      this.drew++;
      const x = `${t && this.host.unsaved() ? '<button type="button" class="sb-back sb-save" data-sb="savefile" title="Save this file (Ctrl+S). Your work is on this device already">Save</button>' : ''}<button type="button" class="pv-x" data-sb="close" title="Close (Esc)" aria-label="Close">✕</button>`;
      let html;
      if (!t) html = `<header class="sb-top"><span class="sb-ttl"><b>Subcontractor Studio</b></span><span class="grow"></span>${x}</header>${this.first()}`;
      else {
        this.all = M.counts(t);
        const tabs = s ? [['scope', 'Scope'], ['sov', 'SOV'], ['req', 'Reqs']] : [['team', 'Team'], ['sched', 'Schedules'], ['pay', 'Sub reqs'], ['ours', 'Our G703']], on = s ? this.page : this.tab, body = this[`v_${on}`](s);
        html = `<header class="sb-top">${s ? `<button type="button" class="sb-back" data-sb="back">‹ Team</button><button type="button" class="sb-ttl" data-sb="edit" title="Company, contact, contract"><b>${esc(byName(s))}</b><small>${esc([[s.csi, s.trade].filter(Boolean).join(' - '), s.date && `Contract ${mdy(s.date)}`].filter(Boolean).join(' · '))}</small></button>` : `<button type="button" class="sb-ttl" data-sb="job" title="The project and your contract with the owner"><b>${esc(t.name)}</b><small>${t.src.length ? `Subcontractors · linked to ${esc(t.src.length === 1 ? t.src[0].name : `${t.src.length} drawing sets`)}` : 'Subcontractors'}</small></button>`}
          <nav class="cmp-seg" aria-label="Pages">${tabs.map(([k, n]) => `<button type="button" class="${k === on ? 'on' : ''}" data-sb="${s ? 'page' : 'tab'}" data-i="${k}">${n}</button>`).join('')}</nav><span class="grow"></span>${x}</header>
          <div class="tstrip" role="toolbar" aria-label="Subcontractor tools">${this[`s_${on}`](s)}</div><main class="sb-main">${body}</main>`;
      }
      if (same && t && main) { const p = document.createElement('template'); p.innerHTML = html; patch(root, p.content, this.said); } else root.innerHTML = html;
      for (const e of root.querySelectorAll('textarea')) this.grow(e);
      const now = root.querySelector('.sb-main');
      if (same && now && at) { [...now.querySelectorAll('.sb-wide')].forEach((e, i) => { e.scrollLeft = at[i + 1] || 0; }); now.scrollTop = at[0]; }
      const paper = root.querySelector('.sb-paper');
      if (paper) this.host.pages(paper, () => PE.subs.payPdf(t, this.a, this.host.look()));
      if (this.host.drawn) this.host.drawn();
    }
    grow(e) { e.style.height = '0'; e.style.height = `${e.scrollHeight + 2}px`; }
    btn(act, ic, name, title, o = {}) { return `<button type="button" class="tbtn${o.main ? ' primary' : ''}${o.on ? ' active' : ''}" data-sb="${act}"${o.i ? ` data-i="${esc(o.i)}"` : ''}${o.off ? ' disabled' : ''} title="${esc(title)}"><i>${icon(ic)}</i><span>${name}</span></button>`; }
    get bar() { return '<span class="bar" aria-hidden="true"></span>'; }
    get undoBtn() { return `${this.bar}${this.btn('undo', 'undo', 'Undo', 'Take back the last change (Ctrl+Z)', { off: !this.past.length })}`; }
    tile(v, n, c = '') { return `<div class="sb-tile ${c}"><b>${v}</b><span>${n}</span></div>`; }
    pill(st) { return `<span class="sb-pill ${LOOK[st]}">${SAYS[st]}</span>`; }
    first() {
      const h = this.host, files = h.teams(), d = h.drawing(), sets = h.sets(), away = h.away(), row = (act, i, ic, name, say) => `<button type="button" data-sb="${act}"${i ? ` data-i="${esc(i)}"` : ''}><i>${icon(ic)}</i><span><b>${esc(name)}</b>${esc(say)}</span></button>`;
      // the team it's in is on another device
      if (away) return `<main class="sb-start"><h2>This set’s subs are in ${esc(away.file || `${away.name} - Subcontractors.pdf`)}</h2><p>That file isn’t on this device yet. Open it once, and it’s linked here from then on.</p>
        ${row('find', 'cloud', 'cloudfile', 'Open it from OneDrive / SharePoint', 'Where you saved it')}${row('find', '', 'folderopen', 'Open it from this device', 'If it’s in Files, or in a folder here')}${row('start', '', 'team', 'Start a new team for this set', 'If that file is gone')}</main>`;
      // no drawing open: which one
      const pick = sets.length ? `<h3>Which drawing set?</h3>${sets.map((q) => row('set', q.id, 'singlepage', q.name, q.when)).join('')}<h3>Or without a drawing</h3>` : '';
      return `<main class="sb-start"><h2>Your subs, what they have to do, and what to pay them</h2><p>Give each sub their scope and the schedules on the drawings. Their reqs are checked against what the Completion tracker shows is done, and your own G703 is made from it.</p>
        ${pick}<button type="button" data-sb="start"><i>${icon('team')}</i><span><b>${d ? `Start the team for ${esc(d)}` : 'Start a team'}</b>${d ? 'Its schedules and what’s done on it come in by themselves' : 'Type the subs, or bring them in from Excel'}</span></button>
        ${files.map((f) => `<button type="button" data-sb="openteam" data-i="${esc(f.id)}"><i>${icon('folderopen')}</i><span><b>${d ? `Add this drawing to ${esc(f.name)}` : `Open ${esc(f.name)}`}</b>${d ? 'A team you have already' : esc(f.when || '')}</span></button>`).join('')}
        <p class="sb-quiet">It’s kept in a PDF of its own, not in your drawings, so sending a drawing never shows a contract. Save it in OneDrive to use it on your tablet and your PC.</p></main>`;
    }

    /* ---------- the team ---------- */
    s_team() { return this.btn('add', 'plus', 'Add a sub', 'A company, its trade, its contact and its contract', { main: 1 }) + this.btn('bringteam', 'excel', 'Bring in Excel', 'A list of subs: company, trade, contact, contract amount') + this.bar + this.btn('job', 'home', 'The job', 'The owner, your contract, retainage') + this.btn('printteam', 'printer', 'Print the team', 'Every sub: trade, contact, schedules and contract') + this.undoBtn; }
    v_team() {
      const { t } = this, b = M.board(t), gaps = M.nobody(t), trades = this.open_();
      const gap = gaps.length ? `<button type="button" class="sb-gap" data-sb="tab" data-i="sched"><b>Nobody has this yet</b><span>${gaps.slice(0, 4).map(([s, d]) => `<b>${esc(s.name)}</b> (${d.map((q) => q[1].toLowerCase()).join(', ')})`).join(' · ')}${gaps.length > 4 ? ` and ${gaps.length - 4} more` : ''}</span><em>Give it to someone ›</em></button>` : M.schedules(t).length ? '<div class="sb-gap ok"><b>Every schedule on the drawings has someone on it</b></div>' : '';
      const others = this.host.others();
      return `${others.length ? `<div class="sb-offer"><span>Is this set part of a job you have already?</span>${others.map((q) => `<button type="button" class="sb-sm" data-sb="join" data-i="${esc(q.id)}">${esc(q.name)}</button>`).join('')}</div>` : ''}<div class="sb-tiles">${this.tile(this.$(b.sum), 'in contracts')}${this.tile(this.$(b.paid), 'paid so far')}${this.tile(this.$(b.held), 'retainage held')}${this.tile(this.$(b.pay), 'to pay now', 'hot')}</div>${t.subs.length ? gap : ''}
        <div class="sb-cards">${b.l.map(({ s, st, m, pay }) => { const own = M.has(t, s.id), g = m.g; return `<button type="button" class="sb-card" data-sb="sub" data-i="${s.id}"><header><b>${esc(s.name || 'No sub yet')}</b>${s.name ? this.pill(st) : '<span class="sb-pill red">No sub yet</span>'}</header><small>${esc([s.csi, s.trade].filter(Boolean).join(' - ') || 'No trade')}</small><div class="sb-chips">${own.length ? own.slice(0, 4).map(([x]) => `<span>${esc(x.name)}</span>`).join('') + (own.length > 4 ? `<span>${own.length - 4} more</span>` : '') : '<span class="off">No schedule</span>'}</div><div class="sb-bar"><i style="width:${m.sum > 0 ? Math.max(0, Math.min(100, (g / m.sum) * 100)) : 0}%"></i></div><footer><span>${m.sum ? `Billed ${this.$(g)} of ${this.$(m.sum)}` : s.signed ? `Contract ${this.$(s.signed)}` : 'No SOV yet'}</span><b>${pay ? `${this.$(pay)} to pay` : ''}</b></footer></button>`; }).join('')}
        ${trades.map((q) => `<button type="button" class="sb-card empty" data-sb="add" data-i="${esc(q)}"><header><b>${esc(q)}</b><span class="sb-pill red">No sub yet</span></header><small>${esc(csiOf(q))}</small><p>Tap to pick a sub</p></button>`).join('')}
        ${!t.subs.length && !trades.length ? `<button type="button" class="sb-card empty" data-sb="add"><header><b>Your first sub</b></header><p>Tap to add a company and its trade</p></button>` : ''}</div>`;
    }
    /** The trades on the drawings that no sub has (nor what's counted for them: Light fixtures, with the electrician). */
    open_() {
      const { duty } = this.t, k = (x) => x.trim().toLowerCase(), taken = (d, q) => { const l = d.items.filter((x) => k(x.trade) === k(q)); return l.length > 0 && l.every((x) => (x.sched || []).some((s) => (duty[s] || {}).i || (duty[s] || {}).f)); }, have = new Set(this.t.subs.map((s) => k(s.trade)).concat(this.t.subs.flatMap((s) => k(s.trade).split(/\s*[&,/+]\s*|\s+and\s+/)))), out = new Map();
      for (const d of this.t.src) for (const q of d.trades) if (q.trim() && !have.has(k(q)) && !out.has(k(q)) && !taken(d, q)) out.set(k(q), q.trim());
      return [...out.values()];
    }

    /* ---------- who has each schedule ---------- */
    s_sched() { return this.btn('read', 'readschedule', 'Read a schedule', 'Opens the drawing’s Schedules, where one is read from its sheet', { main: 1 }) + this.btn('printsched', 'printer', 'Print', 'Who has what, on one page') + this.undoBtn; }
    v_sched() {
      const { t } = this, l = M.schedules(t), opts = (v) => `<option value="">Nobody yet</option>${t.subs.map((s) => `<option value="${s.id}"${v === s.id ? ' selected' : ''}>${esc(byName(s))}</option>`).join('')}${Object.entries(ANY).map(([k, n]) => `<option value="${k}"${v === k ? ' selected' : ''}>${n}</option>`).join('')}`;
      if (!l.length) return `<div class="sb-none"><b>No schedules yet</b><p>Read the window schedule, the fixture schedule or the keynotes from the drawing. They show up here to give out.</p><div><button type="button" class="sb-sm go" data-sb="read">Read one from the drawings</button></div></div>`;
      return `<p class="sb-lead">Every schedule read from the drawings, and who has it. It can be split: one furnishes, another installs.</p><div class="sb-wide"><table class="sb-t"><thead><tr><th>Schedule</th><th>Sheet</th><th class="n">Pieces</th>${DUTY.map(([, n]) => `<th>${n}</th>`).join('')}</tr></thead><tbody>${l.map((s) => `<tr><td><b>${esc(s.name)}</b>${t.src.length > 1 ? `<small>${esc((t.src.find((d) => d.id === s.src) || {}).name || '')}</small>` : ''}</td><td>${esc(s.sheet)}</td><td class="n">${s.n || (s.types.length ? plural(s.types.length, 'type') : '–')}</td>${DUTY.map(([k, n]) => { const v = (t.duty[s.id] || {})[k] || ''; return `<td><select class="${v === '' ? (k === 'r' && !s.old ? 'dim' : 'need') : v === '-' ? 'dim' : ''}" data-sb-in="duty" data-i="${esc(s.id)}" data-j="${k}" aria-label="${esc(s.name)}, ${n}">${opts(v)}</select></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    }

    /* ---------- what the subs ask for this month ---------- */
    s_pay() { return this.btn('bringreq', 'folderopen', 'Bring in a req', 'The PDF or Excel a sub sent: its amounts go on their lines, ready to check', { main: 1 }) + this.btn('payxls', 'excel', 'Excel', 'The pay list, for accounting') + this.btn('printpay', 'printer', 'Print', 'The pay list on one page') + this.undoBtn; }
    v_pay() {
      const { t } = this, b = M.board(t), l = b.l, live = (x) => x.st === 'review' || x.st === 'ok' || x.st === 'paid', S = (f, w = live) => this.$(sum(l.filter(w), f));
      if (!l.length) return `<div class="sb-none"><b>No subs yet</b><p>Add the team first. Their reqs are listed here every month.</p><div><button type="button" class="sb-sm go" data-sb="tab" data-i="team">Go to the team</button></div></div>`;
      return `<div class="sb-tiles">${this.tile(this.$(b.pay), 'to pay now', 'hot')}${this.tile(S((x) => x.m.due, (x) => x.st === 'ok'), 'of it approved')}${this.tile(S((x) => x.m.due, (x) => x.st === 'review'), 'of it still to review')}${this.tile(l.filter((x) => x.st === 'none').length, 'not in yet')}</div><p class="sb-lead">Subs send their own req. You check it here against what the Completion tracker shows is done.</p>
        <div class="sb-wide"><table class="sb-t"><thead><tr><th>Subcontractor</th><th>This month</th><th class="n">They ask</th><th class="n">We pay</th><th class="n">Retainage held</th><th>Papers</th><th>Pay by</th><th></th></tr></thead><tbody>${l.map(({ s, st, m }) => {
        const r = last(s), on = live({ st }), miss = on ? M.missing(s, r) : [];
        return `<tr><td><button type="button" class="sb-lnk" data-sb="sub" data-i="${s.id}">${esc(byName(s))}</button></td><td>${this.pill(st)}${on ? `<small>Req ${r.no}</small>` : ''}</td><td class="n">${on ? this.$(m.asked) : '–'}</td><td class="n"><b>${on ? this.$(m.due) : '–'}</b>${on && m.due < m.asked - 0.5 ? `<small class="cut">${this.$(m.asked - m.due)} less</small>` : ''}</td><td class="n">${this.$(m.held)}</td><td>${on ? (miss.length ? `<span class="miss">Missing: ${esc(miss.join(', '))}</span>` : '<span class="fine">All in</span>') : '–'}</td><td>${st === 'paid' ? `Paid ${mdy(r.paid && r.paid.d)}${r.paid && r.paid.how ? `<small>${esc(r.paid.how)}</small>` : ''}` : on && r.by ? mdy(r.by) : '–'}</td><td class="r">${st === 'none' ? `<button type="button" class="sb-sm" data-sb="askfor" data-i="${s.id}">Ask for it</button> <button type="button" class="sb-sm" data-sb="none" data-i="${s.id}">None this month</button>` : st === 'skip' ? `<button type="button" class="sb-sm" data-sb="none" data-i="${s.id}">They do have one</button>` : st === 'review' ? `<button type="button" class="sb-sm go" data-sb="sub" data-i="${s.id}">Review</button>` : st === 'ok' ? `<button type="button" class="sb-sm go" data-sb="paid" data-i="${s.id}">Mark paid</button>` : st === 'new' ? `<button type="button" class="sb-sm" data-sb="sov" data-i="${s.id}">Add their SOV</button>` : ''}</td></tr>`;
      }).join('')}<tr class="tot"><td>Total</td><td></td><td class="n">${S((x) => x.m.asked)}</td><td class="n">${S((x) => x.m.due)}</td><td class="n">${this.$(b.held)}</td><td></td><td></td><td></td></tr></tbody></table></div>`;
    }

    /* ---------- our own G703 ---------- */
    s_ours() {
      const a = this.a, d = a.s === 'draft';
      return this.btn('printours', 'printer', 'Print G703', 'The cover and the G703, to print or send', { main: 1, off: !this.t.own.length }) + this.btn('ourxls', 'excel', 'Excel', 'The same form as an Excel file, with its formulas', { off: !this.t.own.length }) + this.bar + this.btn('bringown', 'folderopen', 'Bring in our SOV', 'Your contract’s schedule of values, from Excel') + this.btn('fromsubs', 'team', 'From the subs', 'A line for each sub that isn’t on it yet, tied to theirs') + this.btn('ownco', 'plus', 'Change order', 'A line added to your contract') + this.bar + this.btn('appinfo', 'details', `Req ${a.no}`, 'Its number, its dates, its retainage') + (d ? this.btn('send', 'share', 'Mark as sent', 'Its amounts are kept as they are, and next month starts from them', { off: !this.t.own.length }) : a.s === 'sent' ? this.btn('ownpaid', 'check', 'Owner paid', 'The owner paid this one') : '') + this.undoBtn;
    }
    v_ours() {
      const { t } = this, a = this.a, seg = (k, n) => `<button type="button" class="${this.own === k ? 'on' : ''}" data-sb="own" data-i="${k}">${n}</button>`;
      if (!t.own.length) return `<div class="sb-none"><b>Your contract with the owner</b><p>Its schedule of values is what the G703 lists. Bring it in from Excel, or start it from the subs you have and change it from there.</p><div><button type="button" class="sb-sm go" data-sb="bringown">Bring in Excel</button><button type="button" class="sb-sm" data-sb="fromsubs">Start from the subs</button><button type="button" class="sb-sm" data-sb="addown">Type it</button></div></div>`;
      const o = M.app(t, a), draft = a.s === 'draft', state = !draft ? this.tile(a.s === 'paid' ? 'Paid' : 'Sent', a.s === 'paid' ? 'by the owner' : `Req ${a.no}, ${mdy(a.date)}`, 'good') : o.waiting.length ? this.tile('Draft', `${plural(o.waiting.length, 'sub')} not settled yet`) : this.tile('Ready', 'every sub is settled', 'good');
      return `${t.apps.length > 1 ? `<div class="sb-hist">${t.apps.map((x) => `<button type="button" class="${x === a ? 'on' : ''}" data-sb="app" data-i="${x.id}">Req ${x.no}<small>${x.s === 'draft' ? 'Now' : x.s === 'paid' ? 'Paid' : 'Sent'}</small></button>`).join('')}</div>` : ''}<div class="sb-tiles">${this.tile(this.$(o.V), 'our contract with the owner')}${this.tile(M.pct(o.G, o.V) || '0%', 'done to date')}${this.tile(this.$(o.due), draft ? 'to bill the owner now' : 'billed to the owner', 'hot')}${state}</div>
        <div class="sb-row"><nav class="cmp-seg" aria-label="View">${seg('form', 'The form')}${seg('src', 'Where each number comes from')}${seg('sov', 'Our SOV')}</nav>${o.waiting.length ? `<p>Not settled yet: ${o.waiting.map((s) => `<button type="button" class="sb-lnk" data-sb="sub" data-i="${s.id}">${esc(byName(s))}</button>`).join(', ')}. Their lines use the tracker until then.</p>` : ''}</div>
        ${this.own === 'form' ? '<div class="sb-paper"></div>' : this.own === 'src' ? this.sources(o, draft) : this.ownSov()}`;
    }
    sources(o, draft) {
      const { t } = this, n = (v) => this.n(v), from = (y) => {
        if (y.src === 'sent') return '<span class="sb-dim">As it was sent</span>';
        if (y.src === 'hand') return `<span class="${y.e || y.d ? 'fine' : 'miss'}">${y.e || y.d ? 'Typed in by you' : 'Not tied to a sub: type it in'}</span>`;
        const how = { req: 'approved req', field: 'Completion tracker', both: 'approved reqs and the tracker', same: 'same as last month' }[y.src], ls = y.subs.map((s) => { const k = s.lines.map((x, i) => [x, i + 1]).filter(([x]) => y.x.from.includes(`${s.id}/${x.id}`)).map((q) => q[1]); return `${esc(byName(s))}, line${k.length > 1 ? 's' : ''} ${k.join(', ')}`; });
        return `<button type="button" class="sb-lnk${y.wait ? ' amb' : ''}" data-sb="sub" data-i="${y.subs[0] ? y.subs[0].id : ''}">${y.typed ? 'Typed in by you' : how[0].toUpperCase() + how.slice(1)}</button><small>${ls.join('; ')}</small>${y.typed ? `<button type="button" class="sb-lnk" data-sb="untype" data-i="${y.x.id}">Use what it works out to, ${this.$(y.auto)}</button>` : ''}`;
      };
      const S = (f) => n(sum(o.l, f));
      return `<div class="sb-wide"><table class="sb-t"><thead><tr><th>No.</th><th>Description</th><th class="n">Value</th><th class="n">Previous</th><th class="n">This period</th><th class="n">Stored</th><th class="n">Total to date</th><th class="n">%</th><th>Comes from</th></tr></thead><tbody>${o.l.map((y) => `<tr><td>${y.no}</td><td><b>${esc(y.x.t)}</b></td><td class="n">${n(y.v)}</td><td class="n">${n(y.d)}</td><td class="n">${draft ? this.amt('hand', y.e, y.x.id, '', `This period, ${y.x.t}`) : n(y.e)}</td><td class="n">${draft && y.src === 'hand' ? this.amt('handf', y.f, y.x.id, '', `Stored, ${y.x.t}`) : n(y.f)}</td><td class="n">${n(y.g)}</td><td class="n">${M.pct(y.g, y.v)}</td><td>${from(y)}</td></tr>`).join('')}<tr class="tot"><td></td><td>Total</td><td class="n">${S((y) => y.v)}</td><td class="n">${S((y) => y.d)}</td><td class="n">${S((y) => y.e)}</td><td class="n">${S((y) => y.f)}</td><td class="n">${n(o.G)}</td><td class="n">${M.pct(o.G, o.V)}</td><td></td></tr></tbody></table></div>`;
    }
    ownSov() {
      const { t } = this, open = t.apps.length < 2, V = sum(t.own, (x) => x.v), used = new Set(t.own.flatMap((x) => x.from)), left = t.subs.flatMap((s) => s.lines.map((x, i) => [s, x, i + 1])).filter(([s, x]) => x.v && !used.has(`${s.id}/${x.id}`));
      const made = (x) => { if (!x.from.length) return 'Typed in each month'; const by = new Map(); for (const k of x.from) { const [a, b] = k.split('/'), s = t.subs.find((q) => q.id === a), i = s ? s.lines.findIndex((q) => q.id === b) : -1; if (i >= 0) by.set(s, [...(by.get(s) || []), i + 1]); } return [...by].map(([s, l]) => `${byName(s)}, ${l.join(', ')}`).join('; '); };
      return `${left.length ? `<p class="sb-warn">${plural(left.length, 'sub line')} ${left.length === 1 ? 'isn’t' : 'aren’t'} in any of your lines: ${left.slice(0, 5).map(([s, x]) => `${esc(byName(s))}, ${esc(x.t)}`).join('; ')}${left.length > 5 ? '…' : ''}</p>` : ''}<div class="sb-wide"><table class="sb-t"><thead><tr><th>No.</th><th>Description of work</th><th class="n">Value</th>${open ? '<th class="n">Billed before</th>' : ''}<th>Made of</th></tr></thead><tbody>${t.own.map((x, i) => `<tr><td>${this.no('own', x, i)}</td><td>${this.txt('ownt', x.t, x.id, '', 'Description')}</td><td class="n">${this.amt('ownv', x.v, x.id, '', `Value, line ${i + 1}`)}</td>${open ? `<td class="n">${this.amt('ownd', x.d0 || 0, x.id, '', `Billed before, line ${i + 1}`)}</td>` : ''}<td><button type="button" class="sb-lnk${x.from.length ? '' : ' dim'}" data-sb="tieown" data-i="${x.id}">${esc(made(x))}</button></td></tr>`).join('')}<tr class="tot"><td></td><td>Total</td><td class="n">${this.n(V)}</td>${open ? `<td class="n">${this.n(sum(t.own, (x) => x.d0 || 0))}</td>` : ''}<td></td></tr></tbody></table></div><p><button type="button" class="sb-sm" data-sb="addown">Add a line</button></p>`;
    }

    /* ---------- one sub: their scope ---------- */
    s_scope() { return this.btn('addline', 'plus', 'Add a line', 'A line of scope, after the last one', { main: 1 }) + this.btn('addhead', 'list', 'Add a section', 'A heading with its own numbers') + this.btn('fromdwg', 'schedules', 'From the drawings', 'A line for each schedule they have, ready to edit') + this.bar + this.btn('bringsow', 'folderopen', 'Bring in my SOW', 'Your Scope of Work Excel: its sections, items, Included and Comments') + this.btn('sow', 'excel', 'Make the SOW', 'The Scope of Work as an Excel file. No prices go in it') + this.undoBtn; }
    v_scope(s) {
      const { t } = this, own = M.has(t, s.id), open = sum(s.scope, (x) => x.items.filter((q) => !q.yn).length);
      return `<div class="sb-owns"><b>Schedules they have</b>${own.map(([x, d]) => `<span>${esc([x.name, x.sheet].filter(Boolean).join(', '))}<small>${d.map((q) => q[1]).join(', ')}</small></span>`).join('') || '<em>None yet</em>'}<button type="button" class="sb-sm" data-sb="toSched">Change</button></div>
        ${!s.scope.length ? `<div class="sb-none"><b>No scope yet</b><p>Bring in your Scope of Work, write it from the schedules they have, or type it.</p><div><button type="button" class="sb-sm go" data-sb="bringsow">Bring in my SOW</button><button type="button" class="sb-sm" data-sb="fromdwg">From the drawings</button><button type="button" class="sb-sm" data-sb="addline">Type it</button></div></div>` : `${open ? `<p class="sb-warn">${plural(open, 'line')} ${open === 1 ? 'isn’t' : 'aren’t'} marked yet.</p>` : ''}
        <div class="sb-wide"><table class="sb-t sb-sc"><thead><tr><th>No.</th><th>Scope</th><th>Included</th><th>Comments</th></tr></thead><tbody>${s.scope.map((h, i) => `<tr class="sec"><td>${roman(i)}</td><td colspan="3"><input class="sb-txt" data-sb-in="head" data-i="${h.id}" value="${esc(h.t)}" aria-label="Section" /></td></tr>${PE.subs.numbered(h.items).map(([no, q]) => `<tr class="${q.kid ? 'kid' : ''}"><td>${this.no('item', q, no, h.id)}</td><td>${this.txt('item', q.t, h.id, q.id, 'Scope')}</td><td><div class="cmp-seg sb-yn">${['Y', 'N', 'N/A'].map((v) => `<button type="button" class="${q.yn === v ? `on ${v[0]}${v.length}` : ''}" data-sb="yn" data-i="${h.id}" data-j="${q.id}|${v}" aria-pressed="${q.yn === v}">${v}</button>`).join('')}</div></td><td>${this.txt('com', q.com || '', h.id, q.id, 'Comment')}</td></tr>`).join('')}`).join('')}</tbody></table></div>`}`;
    }

    /* ---------- one sub: their schedule of values ---------- */
    s_sov() { return this.btn('addsov', 'plus', 'Add a line', 'A line of their schedule of values', { main: 1 }) + this.btn('bringsov', 'folderopen', 'Bring in Excel', 'Their SOV: item, description, value') + this.btn('fromsched', 'schedules', 'From schedules', 'A line for each thing they furnish, install or remove. You type the amounts') + this.btn('addco', 'plus', 'Change order', 'A change to their contract') + this.bar + this.btn('edit', 'details', 'Contract', 'Their company, contact, contract amount and retainage') + this.undoBtn; }
    v_sov(s) {
      const { t } = this, m = sums(t, s, null, this.all), signed = s.signed != null ? s.signed : m.orig, off = m.orig - signed, open = !s.reqs.length;
      return `<div class="sb-sums"><span>Contract <b>${this.$(signed)}</b></span><span>Change orders <b>${this.$(m.co)}</b></span><span>Contract to date <b>${this.$(signed + m.co)}</b></span><span>Retainage <b>${s.ret}%</b></span>${!s.lines.length ? '' : Math.abs(off) > 0.005 ? `<span class="miss">The lines add up to ${this.$(Math.abs(off))} ${off > 0 ? 'more' : 'less'} than the contract</span>` : '<span class="fine">The lines add up to the contract</span>'}</div>
        ${!s.lines.length ? `<div class="sb-none"><b>No SOV yet</b><p>Bring in the schedule of values they sent, or start with a line for each thing they furnish, install or remove.</p><div><button type="button" class="sb-sm go" data-sb="bringsov">Bring in Excel</button><button type="button" class="sb-sm" data-sb="fromsched">From schedules</button><button type="button" class="sb-sm" data-sb="addsov">Type it</button></div></div>` : `<div class="sb-wide"><table class="sb-t"><thead><tr><th>No.</th><th>Description of work</th><th class="n">Value</th><th class="n">%</th>${open ? '<th class="n">Billed before</th>' : ''}<th>Checked against</th><th class="n">Done in the field</th></tr></thead><tbody>${s.lines.map((x, i) => { const f = M.field(t, x, this.all); return `<tr><td>${this.no('sov', x, i)}</td><td>${this.txt('sovt', x.t, x.id, '', 'Description')}</td><td class="n">${this.amt('sovv', x.v, x.id, '', `Value, line ${i + 1}`)}</td><td class="n">${M.pct(x.v, m.sum)}</td>${open ? `<td class="n">${this.amt('sovd', x.d0 || 0, x.id, '', `Billed before, line ${i + 1}`)}</td>` : ''}<td><button type="button" class="${f ? 'sb-chip' : 'sb-lnk dim'}" data-sb="tie" data-i="${x.id}">${f ? esc(f.names.slice(0, 2).join(', ') + (f.names.length > 2 ? ` and ${f.names.length - 2} more` : '')) : (x.tie || []).length ? 'Not on the drawings now' : 'Tie to the tracker'}</button></td><td class="n">${f ? `${f.done} of ${f.n}` : '–'}</td></tr>`; }).join('')}<tr class="tot"><td></td><td>Total</td><td class="n">${this.n(m.sum)}</td><td class="n">${m.sum ? '100%' : ''}</td>${open ? `<td class="n">${this.n(sum(s.lines, (x) => x.d0 || 0))}</td>` : ''}<td></td><td></td></tr></tbody></table></div>`}`;
    }

    /* ---------- one sub: a req, checked ---------- */
    s_req(s) { const r = this.r, live = r && r === last(s) && r.s === 'review'; return this.btn('bringreq', 'folderopen', 'Bring in their req', 'The PDF or Excel they sent: its amounts go on these lines, ready to check', { main: 1, i: s.id }) + this.btn('sendback', 'share', 'Send it back', 'One page for the sub: what was asked, what’s approved, and why', { off: !r }) + this.btn('tracker', 'matrix', 'Open the tracker', 'The Completion tracker at this trade', { off: !this.t.src.length }) + this.bar + this.btn('reqinfo', 'details', r ? `Req ${r.no}` : 'This req', 'Its number, its dates, its retainage', { off: !live }) + this.undoBtn; }
    v_req(s) {
      const { t } = this, r = this.r, st = where(t, s), l = last(s), cards = (now) => s.reqs.map((x) => `<button type="button" class="${x === r && !now ? 'on' : ''}" data-sb="req" data-i="${x.id}">Req ${x.no}<small>${x.s === 'review' ? 'To review' : x.s === 'ok' ? 'To pay' : 'Paid'}</small></button>`).join('') + (l && l.s !== 'review' ? `<button type="button" class="${now ? 'on' : ''}" data-sb="req" data-i="new">Req ${l.no + 1}<small>Next</small></button>` : '');
      if (!s.lines.some((x) => x.v)) return '<div class="sb-none"><b>Their SOV comes first</b><p>A req is checked line by line against it.</p><div><button type="button" class="sb-sm go" data-sb="page" data-i="sov">Go to the SOV</button></div></div>';
      const due = !l || (l.s !== 'review' && !M.fresh(t, s));
      if (!r || (l.s !== 'review' && (this.req === 'new' || (due && !this.req)))) {
        const m = sums(t, s, null, this.all), no = l ? l.no + 1 : 1;
        return `${s.reqs.length ? `<div class="sb-hist">${cards(true)}</div>` : ''}<div class="sb-none"><b>Req ${no} isn’t in yet</b><p>${l ? `Billed to date ${this.$(m.g)}, retainage held ${this.$(m.held)}.` : 'When it comes, bring in the PDF or Excel they sent, or type its amounts.'}${st === 'ok' ? ` Req ${l.no} is approved and still to pay.` : ''}</p><div><button type="button" class="sb-sm go" data-sb="bringreq" data-i="${s.id}">Bring in their req</button><button type="button" class="sb-sm" data-sb="came">Type it in</button><button type="button" class="sb-sm" data-sb="askfor" data-i="${s.id}">Ask for it</button>${st === 'ok' ? `<button type="button" class="sb-sm" data-sb="paid" data-i="${s.id}">Mark Req ${l.no} paid</button>` : ''}</div></div>`;
      }
      const m = sums(t, s, r, this.all), live = r.s === 'review' && r === l, bad = live ? m.l.filter((y) => y.over).length : 0, past = live ? m.l.filter((y) => y.past).length : 0, stored = m.b > 0 || m.f > 0 || live, miss = M.missing(s, r), n = (v) => this.n(v), cols = 7 + (stored ? 2 : 0);
      const line = (y, i) => {
        const id = y.x.id, f = y.field, open = this.open.has(id), old = !live && r.amts[id] && r.amts[id].p != null ? r.amts[id].p : null;
        const cnt = f ? (live ? `<button type="button" class="sb-cnt${y.over ? ' bad' : ''}" data-sb="count" data-i="${id}" aria-expanded="${open}">${f.done} of ${f.n}, ${Math.round(f.p * 100)}%<i>${open ? '▴' : '▾'}</i></button>` : `<span class="sb-dim">${old != null ? `${old}% then` : `${f.done} of ${f.n}`}</span>`) : `<span class="sb-dim">${live ? 'Not counted, your call' : '–'}</span>`;
        return `<tr class="${y.over || y.past ? 'flag' : ''}"><td>${i + 1}</td><td><b>${esc(y.x.t)}</b>${y.past ? `<small class="cut">More than what’s left on this line, ${this.$(y.left)}</small>` : ''}</td><td class="n">${n(y.v)}</td><td class="n">${live ? this.amt('ask', y.a, id, '', `They bill, line ${i + 1}`) : n(y.a)}</td>${stored ? `<td class="n">${live ? this.amt('askb', y.b, id, '', `Stored, line ${i + 1}`) : n(y.b)}</td>` : ''}<td class="n${y.over ? ' miss' : ''}">${M.pct(y.ag, y.v)}</td><td>${cnt}</td><td class="n">${live ? this.amt('give', y.e, id, '', `We approve, line ${i + 1}`) : n(y.e)}</td>${stored ? `<td class="n">${live && (y.b || y.f) ? this.amt('givef', y.f, id, '', `Stored we approve, line ${i + 1}`) : n(y.f)}</td>` : ''}<td class="n"><b>${M.pct(y.g, y.v)}</b></td></tr>
          ${open && f && live ? `<tr class="where"><td></td><td colspan="${cols}"><div>${f.at.map((a) => `<button type="button" class="${a[1] >= a[2] ? 'all' : a[1] ? 'some' : ''}" data-sb="place" data-i="${esc(a[3])}" data-j="${esc(a[4])}">${esc(apt(a[0]))}<small>${a[1]} of ${a[2]}</small></button>`).join('')}</div>${y.over || (y.fair != null && y.e !== y.fair) ? `<p>${y.e < Math.min(y.a, y.left) ? `<button type="button" class="sb-sm" data-sb="giveall" data-i="${id}">${y.a > y.left ? 'Give all that’s left of the line' : 'Give what they asked'}, ${this.$(Math.min(y.a, y.left))}</button>` : ''}${y.fair != null && y.e !== y.fair ? ` <button type="button" class="sb-sm" data-sb="fair" data-i="${id}">Use what’s done, ${this.$(y.fair)}</button>` : ''}</p>` : ''}</td></tr>` : ''}`;
      };
      const l1 = (a, b) => `<p><span>${a}</span><b>${this.$(b)}</b></p>`;
      return `<div class="sb-hist">${cards()}${due && this.req ? `<button type="button" data-sb="req">Req ${l.no + 1}<small>Not in yet</small></button>` : ''}${r.file ? '<button type="button" class="sb-lnk" data-sb="sent">See what they sent</button>' : ''}<p>Period to ${mdy(r.to)}</p></div>
        ${bad ? `<p class="sb-warn">${bad === 1 ? 'One line bills' : `${bad} lines bill`} for more than is done. Tap the count to see where it stands.</p>` : ''}${past && !bad ? `<p class="sb-warn">${past === 1 ? 'One line bills' : `${past} lines bill`} more than what’s left on it.</p>` : ''}
        <div class="sb-wide"><table class="sb-t sb-rv"><thead><tr class="g2"><th colspan="3"></th><th colspan="${stored ? 3 : 2}">They bill</th><th>Actually done</th><th colspan="${stored ? 3 : 2}">We approve</th></tr><tr><th>No.</th><th>Description</th><th class="n">Value</th><th class="n">This period</th>${stored ? '<th class="n">Stored</th>' : ''}<th class="n">To date</th><th>Completion tracker</th><th class="n">This period</th>${stored ? '<th class="n">Stored</th>' : ''}<th class="n">To date</th></tr></thead><tbody>${m.l.map(line).join('')}<tr class="tot"><td></td><td>Total</td><td class="n">${n(m.sum)}</td><td class="n">${n(m.a)}</td>${stored ? `<td class="n">${n(m.b)}</td>` : ''}<td class="n">${M.pct(sum(m.l, (y) => y.ag), m.sum)}</td><td></td><td class="n">${n(m.e)}</td>${stored ? `<td class="n">${n(m.f)}</td>` : ''}<td class="n">${M.pct(m.g, m.sum)}</td></tr></tbody></table></div>
        <div class="sb-two"><div class="sb-box"><h3>What we pay</h3>${l1('Total done and stored to date', m.g)}${l1(`Less retainage, ${m.ret}%`, -m.held)}${l1('Less what was paid or approved before', -m.before)}<p class="big"><span>${r.s === 'paid' ? `Paid ${mdy(r.paid.d)}${r.paid.how ? `, ${esc(r.paid.how)}` : ''}` : 'To pay'}</span><b>${this.$(m.due)}</b></p>${Math.abs(m.asked - m.due) > 0.5 ? `<p class="sub2"><span>They asked for</span><b>${this.$(m.asked)}</b></p>` : ''}</div>
        <div class="sb-box"><h3>Papers with this req</h3>${PAPERS.map(([k, name]) => `<button type="button" class="sb-tick${r.papers[k] ? ' on' : ''}" data-sb="paper" data-i="${k}" aria-pressed="${!!r.papers[k]}"><i>${r.papers[k] ? '✓' : ''}</i>${name}</button>`).join('')}<label class="sb-tick${s.ins && s.ins >= today() ? ' on' : ''}"><i>${s.ins && s.ins >= today() ? '✓' : ''}</i>Insurance, runs out <input type="date" data-sb-in="ins" value="${s.ins || ''}" aria-label="Insurance runs out" /></label>
          ${live ? `<button type="button" class="sb-big" data-sb="approve">Approve ${this.$(m.due)}</button>${miss.length ? `<small class="miss">${esc(miss.join(', '))}: not in. You can approve now and hold the check until it comes.</small>` : ''}` : r.s === 'ok' ? `<button type="button" class="sb-big" data-sb="paid" data-i="${s.id}" data-j="${r.id}">Mark paid</button>${r === l ? '<button type="button" class="sb-lnk" data-sb="reopen">Change what was approved</button>' : ''}` : r === l ? '<button type="button" class="sb-lnk" data-sb="unpaid">It isn’t paid yet</button>' : ''}</div></div>`;
    }

    /* ---------- the boxes typed in ---------- */
    amt(k, v, i, j, name) { return `<input class="sb-amt" inputmode="decimal" data-sb-in="${k}" data-i="${esc(i)}" data-j="${esc(j)}" value="${v ? M.say(v, this.t) : ''}" placeholder="–" aria-label="${esc(name)}" />`; }
    txt(k, v, i, j, name) { return `<textarea class="sb-txt" rows="1" data-sb-in="${k}" data-i="${esc(i)}" data-j="${esc(j)}" placeholder="–" aria-label="${esc(name)}">${esc(v)}</textarea>`; }
    no(k, x, i, j = '') { return `<button type="button" class="sb-no" data-sb="line" data-i="${k}" data-j="${x.id}|${j}" title="Move it, or take it out">${typeof i === 'number' ? i + 1 : i}</button>`; }
    typed(k, v, i, j, el) {
      const { t, s, host } = this, r = this.r, L = (l) => l.find((x) => x.id === i), money = (fn, neg) => {
        const n = amount(v);
        if (n == null || (n < 0 && !neg)) { host.toast(n == null ? `“${v}” isn’t an amount` : 'Type it without the minus'); return void this.draw(); }
        this.did(() => { if (n % 1 && !t.cents) t.cents = 1; fn(n); });
      };
      const one = () => (r.amts[i] = r.amts[i] || {});
      if (k === 'duty') return void this.did(() => { const s_ = M.schedules(t).find((x) => x.id === i); t.duty[i] = { f: '', i: '', r: '', ...t.duty[i], n: s_ ? s_.name : '', [j]: v }; if (j === 'f' && v && !t.duty[i].i && !['own', '-'].includes(v)) t.duty[i].i = v; });
      if (k === 'ask') return void money((n) => { const a = one(); a.a = n; delete a.e; }, true);
      if (k === 'askb') return void money((n) => { const a = one(); a.b = n; delete a.f; });
      if (k === 'give' || k === 'givef') return void money((n) => {
        const a = one(), key = k === 'give' ? 'e' : 'f';
        a[key] = n;
        const y = row(t, s, r, L(s.lines), this.all), top = key === 'e' ? y.left : Math.max(0, y.left - y.e);
        if (y.v > 0 && n > top) { a[key] = top; host.toast(`That’s more than what’s left on this line, so it stops at ${this.$(top)}`); }
      }, k === 'give');
      if (k === 'sovt') return void this.did(() => { L(s.lines).t = v.trim(); });
      if (k === 'sovv') return void money((n) => { L(s.lines).v = n; }, !!L(s.lines).co);
      if (k === 'sovd') return void money((n) => { L(s.lines).d0 = n; });
      if (k === 'ownt') return void this.did(() => { L(t.own).t = v.trim(); });
      if (k === 'ownv') return void money((n) => { L(t.own).v = n; }, !!L(t.own).co);
      if (k === 'ownd') return void money((n) => { L(t.own).d0 = n; });
      if (k === 'hand' || k === 'handf') return void (v.trim() === '' && k === 'hand' && L(t.own).from.length ? this.on_untype(i) : money((n) => { this.a[k][i] = n; const y = M.ours(t, this.a).find((q) => q.x.id === i), got = k === 'hand' ? y.e : y.f; if (Math.abs(got) < Math.abs(n)) { this.a[k][i] = got; host.toast(`That’s more than what’s left on this line, so it stops at ${this.$(got)}`); } }, true));
      if (k === 'head') return void this.did(() => { L(s.scope).t = v.trim(); });
      if (k === 'item' || k === 'com') return void this.did(() => { const q = L(s.scope).items.find((x) => x.id === j); if (k === 'item') q.t = v.trim(); else if (v.trim()) q.com = v.trim(); else delete q.com; });
      if (k === 'ins') return void this.did(() => { if (v) s.ins = v; else delete s.ins; });
    }

    /* ---------- the buttons ---------- */
    on_close() { this.host.close(); }
    on_undo() { this.undo(); }
    async on_savefile() { await this.host.saveFile(); this.draw(); }
    on_tab(k) { this.tab = k; this.sub = null; this.draw(); }
    on_toSched() { this.on_tab('sched'); }
    on_page(k) { Object.assign(this, { page: k, req: null }); this.draw(); }
    on_back() { Object.assign(this, { sub: null, req: null }); this.draw(); }
    on_own(k) { this.own = k; this.draw(); }
    on_sub(id) { const s = this.t.subs.find((x) => x.id === id); if (!s) return; Object.assign(this, { sub: id, req: null, page: !s.lines.length ? (s.scope.length ? 'sov' : 'scope') : 'req' }); this.open.clear(); this.draw(); }
    on_sov(id) { Object.assign(this, { sub: id, page: 'sov' }); this.draw(); }
    on_req(id) { this.req = id || null; this.draw(); }
    on_app(id) { this.app = id; this.draw(); }
    on_count(id) { if (!this.open.delete(id)) this.open.add(id); this.draw(); }
    async on_start() { if (this.host.drawing()) return void (await this.host.begin(M.start(this.host.project()))); const n = await this.host.dialog({ title: 'The job', fields: [{ name: 'name', label: 'Project', value: this.host.project() }, { name: 'owner', label: 'Owner (for the G703)', value: '' }], ok: 'Start' }); if (n && n.name.trim()) { const t = M.start(n.name.trim()); if (n.owner.trim()) t.owner = n.owner.trim(); await this.host.begin(t); } }
    on_set(id) { return this.host.openSet(id); }
    on_find(i) { this.host.find(!!i); }
    on_join(id) { return this.host.join(id); }
    on_openteam(id) { return this.host.openTeam(id); }
    async on_job() {
      const { t } = this, f = (name, label, value, o = {}) => ({ name, label, value: value || '', ...o });
      const n = await this.host.dialog({ title: 'The job', fields: [f('name', 'Project', t.name), f('owner', 'Owner, with address (To Owner)', t.owner), f('arch', 'Architect', t.arch), f('what', 'Contract for', t.what), f('no', 'Contract or project no.', t.no), f('cdate', 'Contract date', t.cdate, { type: 'date' }), f('ret', 'Retainage, %', String(t.ret), { attrs: { inputmode: 'decimal' } }), f('cert', 'Certification wording on the cover, as your contract has it', t.cert, { type: 'textarea', rows: 3 }), f('cents', 'Show cents', !!t.cents, { type: 'checkbox' })] });
      if (!n) return;
      this.did(() => {
        for (const k of ['owner', 'arch', 'what', 'no', 'cdate', 'cert']) { if (n[k].trim()) t[k] = n[k].trim(); else delete t[k]; }
        t.name = n.name.trim() || t.name;
        const p = parseFloat(n.ret);
        if (isFinite(p) && p >= 0 && p <= 100 && p !== t.ret) { for (const s of t.subs) if (s.ret === t.ret && !s.reqs.length) s.ret = p; const a = cur(t); if (a.ret === t.ret) a.ret = p; t.ret = p; }
        if (n.cents) t.cents = 1; else delete t.cents;
      });
    }
    /** A sub's company, trade, contact, contract. s: one there already; trade: the one picked. */
    async form(s, trade = '') {
      const { t } = this, k = trade.toLowerCase(), cons = Object.assign({}, ...t.src.map((d) => d.cons)), con = (Object.entries(cons).find(([q]) => q.toLowerCase() === k) || [])[1] || '', f = (name, label, value, o = {}) => ({ name, label, value: value == null ? '' : value, ...o });
      const names = [...new Set([...Object.values(cons), ...this.host.cons()])].filter(Boolean), html = `<datalist id="sb-cons">${names.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist><datalist id="sb-trades">${[...new Set([...this.open_(), ...CSI.map((c) => c[0])])].map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>`;
      const n = await this.host.dialog({ title: s ? byName(s) : 'Add a sub', html, ok: s ? 'Save' : 'Add', fields: [f('name', 'Company', s ? s.name : con, { attrs: { list: 'sb-cons', placeholder: 'Leave it empty if nobody’s picked yet' } }), f('trade', 'Trade', s ? s.trade : trade, { attrs: { list: 'sb-trades' } }), f('csi', 'Section no.', s ? s.csi : csiOf(trade), { attrs: { placeholder: 'Filled in from the trade' } }), f('who', 'Contact', s && s.who), f('phone', 'Phone', s && s.phone, { type: 'tel' }), f('email', 'Email', s && s.email, { type: 'email' }), f('signed', 'Contract amount', s && s.signed != null ? M.say(s.signed, t) : '', { attrs: { inputmode: 'decimal' } }), f('date', 'Contract date', s && s.date, { type: 'date' }), f('ret', 'Retainage, %', String(s ? s.ret : t.ret), { attrs: { inputmode: 'decimal' } }), f('ins', 'Insurance runs out', s && s.ins, { type: 'date' }), ...(s ? [f('gone', 'Take this sub off the team', false, { type: 'checkbox' })] : [])] });
      if (!n) return null;
      if (!s && !n.name.trim() && !n.trade.trim()) return null;
      const o = {}, amt = amount(n.signed), p = parseFloat(n.ret);
      for (const q of ['csi', 'who', 'phone', 'email', 'date', 'ins']) o[q] = n[q].trim() || undefined;
      Object.assign(o, { name: n.name.trim(), trade: n.trade.trim(), csi: o.csi || csiOf(n.trade) || undefined, signed: n.signed.trim() && amt != null ? amt : undefined, ret: isFinite(p) && p >= 0 && p <= 100 ? p : t.ret, gone: n.gone });
      return o;
    }
    async on_add(trade) {
      const o = await this.form(null, trade || '');
      if (!o) return;
      delete o.gone;
      const s = this.did(() => M.newSub(this.t, o));
      this.on_sub(s.id);
    }
    async on_edit() {
      const { t, s } = this, o = await this.form(s);
      if (!o) return;
      if (o.gone) {
        if (s.reqs.length && !(await this.host.sure(`Take ${byName(s)} off the team?`, `Their ${plural(s.reqs.length, 'req')} and SOV go with them.`, 'Take them off'))) return;
        this.sub = null;
        return void this.did(() => { t.subs.splice(t.subs.indexOf(s), 1); for (const d of Object.values(t.duty)) for (const [k] of DUTY) if (d[k] === s.id) d[k] = ''; for (const x of t.own) x.from = x.from.filter((k) => !k.startsWith(`${s.id}/`)); }, `${byName(s)} taken off the team`);
      }
      delete o.gone;
      this.did(() => { const was = s.ret; Object.assign(s, o); for (const k of Object.keys(o)) if (o[k] === undefined) delete s[k]; const r = last(s); if (r && r.s === 'review' && was !== s.ret && r.ret === was) r.ret = s.ret; });
    }
    on_read() { return this.host.schedules(); }
    on_yn(h, j) { const [id, v] = j.split('|'), s = this.s; this.did(() => { const q = s.scope.find((x) => x.id === h).items.find((x) => x.id === id); q.yn = q.yn === v ? '' : v; }); }
    /** A line's number tapped: moved up or down, or taken out. */
    async on_line(k, j) {
      const [id, h] = j.split('|'), { t, s } = this, l = k === 'own' ? t.own : k === 'sov' ? s.lines : s.scope.find((x) => x.id === h).items, i = l.findIndex((x) => x.id === id), x = l[i];
      const billed = k === 'sov' ? s.reqs.some((r) => { const a = r.amts[id]; return a && (a.a || a.b || a.e || a.f); }) || x.d0 : k === 'own' ? t.apps.some((a) => a.lines && a.lines[id] && (a.lines[id].d || a.lines[id].e)) : false;
      const n = await this.host.dialog({ title: x.t || 'This line', ok: 'Save', focus: false, fields: [{ name: 'at', label: k === 'item' ? 'Its place in the section (1 is the first)' : 'Line no.', value: String(i + 1), attrs: { inputmode: 'numeric' } }, ...(k === 'item' ? [{ name: 'kid', label: 'Under the line above it (2a, 2b)', type: 'checkbox', value: !!x.kid }] : []), ...(billed ? [] : [{ name: 'gone', label: 'Take this line out', type: 'checkbox', value: false }])], html: billed ? '<p class="muted small">It’s been billed, so it can’t be taken out.</p>' : '' });
      if (!n) return;
      if (n.gone) return void this.did(() => { l.splice(i, 1); if (k === 'sov') for (const o of t.own) o.from = o.from.filter((q) => q !== `${s.id}/${id}`); }, 'Line taken out');
      this.did(() => { const at = Math.max(0, Math.min(l.length - 1, (parseInt(n.at, 10) || i + 1) - 1)); l.splice(i, 1); l.splice(at, 0, x); if (k === 'item') { if (n.kid) x.kid = 1; else delete x.kid; } });
    }
    /** A list to tick: groups: [[heading, [[id, name, small]]]] → the ones ticked, or null */
    async pick(title, groups, on, note) {
      const html = `${note ? `<p class="muted small">${note}</p>` : ''}<div class="sb-pick">${groups.filter((g) => g[1].length).map(([h, l]) => `<h4>${esc(h)}</h4>${l.map(([id, n, small]) => `<label><input type="checkbox" value="${esc(id)}"${on.includes(id) ? ' checked' : ''} /><span>${esc(n)}</span><small>${esc(small)}</small></label>`).join('')}`).join('')}</div>`;
      return (await this.host.dialog({ title, html, ok: 'Done', focus: false })) ? [...document.querySelectorAll('#dlg-body .sb-pick input:checked')].map((e) => e.value) : null;
    }
    async on_tie(id) {
      const { t, s } = this, x = s.lines.find((q) => q.id === id), l = [...this.all.values()];
      if (!l.length) return void this.host.dialog({ title: 'Nothing is counted yet', html: `<p>${t.src.length ? 'The Completion tracker has nothing on it yet. Count the windows, fixtures or doors on the drawing, then come back.' : 'Open the drawing, then open Subcontractor Studio from it (Completion menu): what’s counted on it comes in.'}</p>`, ok: 'OK', cancel: false, focus: false });
      const mine = (y) => y.trade && s.trade && y.trade.toLowerCase() === s.trade.toLowerCase(), by = new Map();
      for (const y of l.sort((a, b) => mine(b) - mine(a) || a.trade.localeCompare(b.trade) || a.name.localeCompare(b.name, undefined, { numeric: true }))) { const k = y.trade || 'No trade'; by.set(k, [...(by.get(k) || []), [y.id, y.name + (y.work ? ` (${y.work === 'Demo' ? 'old, to remove' : 'new'})` : ''), `${y.done} of ${y.n} done`]]); }
      const got = await this.pick(`Check “${x.t}” against`, [...by], x.tie || [], 'What’s done on these is what this line can bill.');
      if (got) this.did(() => { if (got.length) x.tie = got; else delete x.tie; });
    }
    async on_tieown(id) {
      const { t } = this, x = t.own.find((q) => q.id === id);
      if (!t.subs.some((s) => s.lines.length)) return void this.host.toast('The subs have no SOV lines yet');
      const got = await this.pick(`“${x.t}” is made of`, t.subs.map((s) => [byName(s), s.lines.map((q, i) => [`${s.id}/${q.id}`, `${i + 1}. ${q.t}`, this.$(q.v)])]), x.from, 'How far these are along is how far this line is. With none ticked, you type its amount each month.');
      if (got) this.did(() => { x.from = got; });
    }

    /* ---------- the sub's scope and SOV ---------- */
    focusLast(k) { const l = [...this.root.querySelectorAll(`[data-sb-in="${k}"]`)], e = l[l.length - 1]; if (e) { e.focus(); if (e.select) e.select(); e.scrollIntoView({ block: 'center' }); } }
    on_addline() { const s = this.s; this.did(() => { if (!s.scope.length) s.scope.push({ id: uid(), t: (s.trade || 'Scope').toUpperCase(), items: [] }); s.scope[s.scope.length - 1].items.push({ id: uid(), t: '', yn: '' }); }); this.focusLast('item'); }
    on_addhead() { const s = this.s; this.did(() => { s.scope.push({ id: uid(), t: '', items: [] }); }); this.focusLast('head'); }
    on_fromdwg() {
      const { t, s } = this, l = PE.subs.scopeFrom(t, s), have = new Set(s.scope.flatMap((h) => h.items.map((q) => q.t.toLowerCase())));
      if (!l.length) return void this.host.offer('They have no schedule yet. Give them one first', 'Schedules', () => this.on_tab('sched'));
      const add = l.filter(([q]) => !have.has(q.toLowerCase()));
      if (!add.length) return void this.host.toast('Every schedule they have is in their scope already');
      this.did(() => { const name = (s.trade || 'Scope').toUpperCase(); let h = s.scope.find((x) => x.t.toUpperCase().replace(/:$/, '') === name); if (!h) s.scope.unshift((h = { id: uid(), t: name, items: [] })); for (const [q, kids] of add) h.items.push({ id: uid(), t: q, yn: '' }, ...kids.map((k) => ({ id: uid(), t: k, yn: '', kid: 1 }))); }, `${plural(add.length, 'line')} written from their schedules`);
    }
    async on_bringsow() {
      const f = await this.host.pick('.xlsx,.xlsm');
      if (!f) return;
      const { s } = this, got = PE.subs.readSow(await PE.xlsx.read(f.bytes));
      if (!got.length) return void this.host.dialog({ title: 'No scope found in it', html: '<p>It needs sections numbered I, II, III with their lines numbered 1, 2, 2a under them, as in your Scope of Work.</p>', ok: 'OK', cancel: false, focus: false });
      if (s.scope.length && !(await this.host.sure('Put this scope in place of the one here?', '', 'Replace it'))) return;
      this.did(() => { s.scope = got; }, `${plural(sum(got, (h) => h.items.length), 'line')} brought in`);
    }
    async on_sow() { const s = this.s; if (!s.scope.length) return void this.host.toast('There’s no scope to put in it yet'); await this.host.excel(await PE.subs.sowExcel(this.t, s, this.host.look()), M.called(this.t, `${s.trade || s.name} Scope of Work`)); }
    on_addsov() { const s = this.s; this.did(() => { const l = { id: uid(), t: '', v: 0 }, k = s.lines.findIndex((x) => x.co); if (k < 0) s.lines.push(l); else s.lines.splice(k, 0, l); this.new_ = l.id; }); const e = this.root.querySelector(`[data-sb-in="sovt"][data-i="${this.new_}"]`); if (e) e.focus(); }
    async co(l, title, own) {
      const n = l.filter((x) => x.co).length + 1, r = await this.host.dialog({ title, ok: 'Add', fields: [{ name: 't', label: 'What it’s for', value: `CO ${n}: ` }, { name: 'v', label: 'Amount (with a minus if it takes money off)', value: '', attrs: { inputmode: 'text' } }] });
      if (!r) return;
      const v = amount(r.v);
      if (v == null || !v) return void this.host.toast('It needs an amount');
      this.did(() => { if (v % 1) this.t.cents = 1; l.push({ id: uid(), t: r.t.trim() || `CO ${n}`, v, co: 1, ...own }); }, `Change order added, ${this.$(v)}`);
    }
    on_addco() { return this.co(this.s.lines, `Change order for ${byName(this.s)}`); }
    on_ownco() { this.own = this.own === 'form' ? 'sov' : this.own; return this.co(this.t.own, 'Change order to our contract', { from: [], app: cur(this.t).id }); }
    async on_bringsov() {
      const f = await this.host.pick('.xlsx,.xlsm');
      if (!f) return;
      const { t, s } = this, got = PE.subs.readSov(await PE.xlsx.read(f.bytes));
      if (!got.length) return void this.host.dialog({ title: 'No SOV found in it', html: '<p>It needs a column with the description of the work and one with its value.</p>', ok: 'OK', cancel: false, focus: false });
      if (s.reqs.length) return void this.host.dialog({ title: 'They have reqs already', html: '<p>Their lines have been billed, so they stay. Add a line or a change order instead.</p>', ok: 'OK', cancel: false, focus: false });
      if (s.lines.length && !(await this.host.sure('Put this SOV in place of the one here?', '', 'Replace it'))) return;
      this.did(() => { this.cents(got); s.lines = got.map((x) => ({ id: uid(), ...x })); for (const x of s.lines) { const tie = PE.subs.guess(t, s, x.t); if (tie.length) x.tie = tie; } if (s.signed == null) s.signed = sum(s.lines, (x) => (x.co ? 0 : x.v)); }, `${plural(got.length, 'line')} brought in`);
    }
    cents(l) { if (l.some((x) => [x.v, x.d0, x.a, x.b].some((n) => n && Math.abs(n % 1) > 0.001))) this.t.cents = 1; }
    on_fromsched() {
      const { t, s } = this, have = new Set(s.lines.map((x) => x.t.toLowerCase())), l = PE.subs.linesFrom(t, s).filter((x) => !have.has(x.t.toLowerCase()));
      if (!l.length) return void (M.has(t, s.id).length ? this.host.toast('Every schedule they have is on it already') : this.host.offer('They have no schedule yet. Give them one first', 'Schedules', () => this.on_tab('sched')));
      this.did(() => { const k = s.lines.findIndex((x) => x.co); s.lines.splice(k < 0 ? s.lines.length : k, 0, ...l.map((x) => ({ id: uid(), v: 0, ...x }))); }, `${plural(l.length, 'line')} added. Type their amounts`);
    }

    /* ---------- the sub's reqs ---------- */
    on_came() { const s = this.s; this.did(() => { const r = M.newReq(this.t, s); this.req = r.id; delete cur(this.t).none[s.id]; }); const e = this.root.querySelector('[data-sb-in="ask"]'); if (e) e.focus(); }
    on_none(id) { const a = cur(this.t); this.did(() => { if (a.none[id]) delete a.none[id]; else a.none[id] = 1; }); }
    /** The PDF or Excel a sub sent: kept with it, its amounts on their lines. */
    async on_bringreq(id) {
      const { t, host } = this;
      let s = t.subs.find((x) => x.id === id);
      const can = t.subs.filter((x) => x.lines.some((l) => l.v));
      if (!can.length) return void host.toast('Add a sub’s SOV first: a req is checked against it');
      const f = await host.pick('.pdf,.xlsx,.xlsm');
      if (!f) return;
      const got = await PE.subs.readReq(f, host.pdfRows);
      if (!s) {
        const g = PE.subs.whose(t, can, got, f.name), n = await host.dialog({ title: 'Whose req is it?', fields: [{ name: 's', label: 'Subcontractor', type: 'select', value: g ? g.id : can[0].id, options: can.map((x) => ({ value: x.id, label: byName(x) })) }], ok: 'Next' });
        if (!n) return;
        s = can.find((x) => x.id === n.s);
      }
      if (!s.lines.some((l) => l.v)) return void host.toast('Add their SOV first: a req is checked against it');
      const r0 = last(s), again = r0 && r0.s === 'review', put = PE.subs.match(t, s, got, again ? r0 : null), n = Object.keys(put.amts).length;
      const file = await host.keep(f);
      this.did(() => {
        const r = again ? r0 : M.newReq(t, s, !r0 && put.no ? put.no : 0);
        this.cents(Object.values(put.amts));
        if (n) r.amts = put.amts;
        if (put.to && (!r0 || put.to > r0.to || again)) r.to = put.to;
        r.file = file;
        delete cur(t).none[s.id];
        Object.assign(this, { sub: s.id, page: 'req', req: r.id });
      });
      const billed = s.lines.filter((x) => (put.amts[x.id] || {}).a || (put.amts[x.id] || {}).b).length;
      if (!n) host.dialog({ title: got.read ? 'Its lines don’t match their SOV' : 'It’s kept, but it can’t be read', html: `<p>${got.read ? 'The descriptions or values on it aren’t the ones on their SOV.' : 'It looks like a scan or a photo.'} It’s kept with this req: tap See what they sent, and type the amounts in.</p>`, ok: 'OK', cancel: false, focus: false });
      else host.toast(put.left.length ? `${plural(billed, 'line')} filled in. Not on their SOV: ${put.left.slice(0, 2).join('; ')}${put.left.length > 2 ? '…' : ''}` : `${plural(billed, 'line')} filled in from ${f.name}. Check them against what they sent`, 6000);
    }
    on_sent() { return this.host.view(this.r.file); }
    on_giveall(id) { const r = this.r; this.did(() => { r.amts[id].e = r.amts[id].a || 0; }); }
    on_fair(id) { const { t, s } = this, r = this.r, y = row(t, s, r, s.lines.find((x) => x.id === id), this.all); this.did(() => { (r.amts[id] = r.amts[id] || {}).e = y.fair; }); }
    on_paper(k) { const r = this.r; this.did(() => { if (r.papers[k]) delete r.papers[k]; else r.papers[k] = 1; }); }
    on_approve() { const { t, s } = this, r = this.r; this.did(() => { if (!r.by) r.by = M.monthEnd(r.to, 1); this.req = r.id; return M.approve(t, s, r, this.host.me()); }, (n) => `Approved: ${this.$(n)}. It’s on the pay list and in your own G703`); }
    on_reopen() { const r = this.r; this.did(() => { Object.assign(r, { s: 'review' }); for (const k of ['due', 'held', 'okAt', 'okBy']) delete r[k]; }); }
    on_unpaid() { const r = this.r; this.did(() => { r.s = 'ok'; delete r.paid; }); }
    async on_paid(id, rid) {
      const { t } = this, s = t.subs.find((x) => x.id === id), r = s.reqs.find((x) => x.id === rid) || s.reqs.find((x) => x.s === 'ok');
      if (!r) return;
      const miss = M.missing(s, r), n = await this.host.dialog({ title: `${byName(s)}, Req ${r.no}: ${this.$(r.due)}`, html: miss.length ? `<p class="sb-warn">Not in: ${esc(miss.join(', '))}</p>` : '', ok: 'Mark paid', focus: false, fields: [{ name: 'd', label: 'Paid on', type: 'date', value: today() }, { name: 'how', label: 'Check no. or how', value: '' }] });
      if (n) this.did(() => { Object.assign(r, { s: 'paid', paid: { d: n.d || today(), how: n.how.trim() } }); }, `${byName(s)}: ${this.$(r.due)} marked paid`);
    }
    async on_reqinfo() {
      const { t, s } = this, r = this.r, l = s.reqs, n = await this.host.dialog({ title: `Req ${r.no}`, focus: false, fields: [{ name: 'no', label: 'Req no.', value: String(r.no), attrs: { inputmode: 'numeric' } }, { name: 'to', label: 'Period to', type: 'date', value: r.to }, { name: 'by', label: 'Pay by', type: 'date', value: r.by || '' }, { name: 'ret', label: 'Retainage on this req, % (0 gives back what’s held)', value: String(r.ret), attrs: { inputmode: 'decimal' } }, { name: 'gone', label: 'Take this req out', type: 'checkbox', value: false }] });
      if (!n) return;
      if (n.gone) { this.req = null; return void this.did(() => { l.splice(l.indexOf(r), 1); if (r.ret0 != null && l[0] && l[0].ret0 == null) l[0].ret0 = r.ret0; }, `Req ${r.no} taken out`); }
      const p = parseFloat(n.ret), prev = l[l.indexOf(r) - 1], no = parseInt(n.no, 10);
      if (prev && n.to && n.to <= prev.to) this.host.toast(`Its period has to end after Req ${prev.no}’s, ${mdy(prev.to)}`);
      this.did(() => { if (no > (prev ? prev.no : 0)) r.no = no; if (n.to && !(prev && n.to <= prev.to)) r.to = n.to; if (n.by) r.by = n.by; else delete r.by; if (isFinite(p) && p >= 0 && p <= 100) r.ret = p; });
      void t;
    }
    on_askfor(id) {
      const { t } = this, s = t.subs.find((x) => x.id === id), l = last(s), a = cur(t), who = (s.who || '').split(' ')[0];
      const text = `Hi${who ? ` ${who}` : ''}, please send ${l ? `Req ${l.no + 1}` : 'your first req'} for ${t.name}, for the period to ${mdy(a.to)}. Include the signed req, the lien waiver${!s.ins || s.ins < today() ? ' and your current insurance certificate' : ''}. Bill what is in place by that date. Thank you.`;
      return this.host.message(`Ask ${byName(s)}`, text, s);
    }
    on_sendback() { const { t, s } = this, r = this.r; this.host.print(M.called(t, `${byName(s)} Req ${r.no} Review`), () => PE.subs.backPdf(t, s, r, this.host.look()), `Req ${r.no} review`); }
    on_tracker() { return this.host.tracker(this.s ? this.s.trade : ''); }
    on_place(key, src) { return this.host.tracker('', key, src); }

    /* ---------- our own ---------- */
    on_addown() { this.own = 'sov'; this.did(() => { this.t.own.push({ id: uid(), t: '', v: 0, from: [] }); }); this.focusLast('ownt'); }
    async on_bringown() {
      const f = await this.host.pick('.xlsx,.xlsm');
      if (!f) return;
      const { t } = this, got = PE.subs.readSov(await PE.xlsx.read(f.bytes));
      if (!got.length) return void this.host.dialog({ title: 'No SOV found in it', html: '<p>It needs a column with the description of the work and one with its value.</p>', ok: 'OK', cancel: false, focus: false });
      if (t.apps.some((a) => a.s !== 'draft')) return void this.host.dialog({ title: 'It’s been billed already', html: '<p>A req went to the owner with these lines, so they stay. Add a change order instead.</p>', ok: 'OK', cancel: false, focus: false });
      if (t.own.length && !(await this.host.sure('Put this SOV in place of the one here?', '', 'Replace it'))) return;
      this.own = 'sov';
      this.did(() => { this.cents(got); t.own = got.map((x) => ({ id: uid(), ...x, from: [] })); for (const x of t.own) x.from = PE.subs.guessOwn(t, x.t); }, `${plural(got.length, 'line')} brought in. Check what each is made of`);
    }
    on_fromsubs() {
      const { t } = this, used = new Set(t.own.flatMap((x) => x.from)), add = t.subs.map((s) => [s, s.lines.filter((x) => x.v && !used.has(`${s.id}/${x.id}`))]).filter((x) => x[1].length);
      if (!add.length) return void this.host.toast(t.subs.some((s) => s.lines.some((x) => x.v)) ? 'Every sub is on it already' : 'The subs have no SOV yet');
      this.own = 'sov';
      this.did(() => { for (const [s, l] of add) t.own.push({ id: uid(), t: s.trade || s.name, v: sum(l, (x) => x.v), from: l.map((x) => `${s.id}/${x.id}`), ...(sum(l, (x) => x.d0 || 0) && t.apps.length < 2 ? { d0: sum(l, (x) => x.d0 || 0) } : {}) }); }, `${plural(add.length, 'line')} added at the subs’ amounts. Change them to your contract’s`);
    }
    on_untype(id) { this.did(() => { delete this.a.hand[id]; }); }
    async on_appinfo() {
      const { t } = this, a = this.a, k = t.apps.indexOf(a), prev = t.apps[k - 1], draft = a.s === 'draft';
      if (!draft) { if (k === t.apps.length - 2 && (await this.host.sure(`Open Req ${a.no} again?`, 'Its amounts are worked out again, and the one after it starts over from them.', 'Open it'))) this.did(() => { t.apps.splice(k + 1, 1); a.s = 'draft'; for (const q of ['lines', 'due', 'held', 'at']) delete a[q]; }); return; }
      const n = await this.host.dialog({ title: `Req ${a.no} to the owner`, focus: false, fields: [{ name: 'no', label: 'Application no.', value: String(a.no), attrs: { inputmode: 'numeric' } }, { name: 'to', label: 'Period to', type: 'date', value: a.to }, { name: 'date', label: 'Application date', type: 'date', value: a.date }, { name: 'ret', label: 'Retainage, % (0 bills what’s held)', value: String(a.ret), attrs: { inputmode: 'decimal' } }] });
      if (!n) return;
      const p = parseFloat(n.ret), no = parseInt(n.no, 10);
      if (prev && n.to && n.to <= prev.to) this.host.toast(`Its period has to end after Req ${prev.no}’s, ${mdy(prev.to)}`);
      this.did(() => { if (no > (prev ? prev.no : 0)) a.no = no; if (n.to && !(prev && n.to <= prev.to)) a.to = n.to; if (n.date) a.date = n.date; if (isFinite(p) && p >= 0 && p <= 100) a.ret = p; });
    }
    async on_send() {
      const { t } = this, a = this.a, o = M.app(t, a);
      if (o.waiting.length && !(await this.host.sure('It’s still a draft', `${o.waiting.map(byName).join(', ')} ${o.waiting.length === 1 ? 'isn’t' : 'aren’t'} settled yet, so their lines use the tracker. Send it with those?`, 'Send it as it is'))) return;
      this.did(() => { M.send(t, a); this.app = a.id; }, `Req ${a.no} kept as sent, ${this.$(o.due)}. The next one starts from it`);
    }
    on_ownpaid() { const a = this.a; this.did(() => { a.s = 'paid'; }, `Req ${a.no} marked paid by the owner`); }
    on_printours() { const { t } = this, a = this.a; this.host.print(M.called(t, `Req ${a.no}`), () => PE.subs.payPdf(t, a, this.host.look()), `Req ${a.no} to the owner`); }
    async on_ourxls() { const a = this.a; await this.host.excel(PE.subs.payExcel(this.t, a), M.called(this.t, `Req ${a.no}`)); }

    /* ---------- lists ---------- */
    async on_bringteam() {
      const f = await this.host.pick('.xlsx,.xlsm');
      if (!f) return;
      const { t } = this, got = PE.subs.readTeam(await PE.xlsx.read(f.bytes)), k = (s) => `${s.name}|${s.trade}`.toLowerCase(), have = new Set(t.subs.map(k)), add = got.filter((s) => !have.has(k(s)));
      if (!got.length) return void this.host.dialog({ title: 'No subs found in it', html: '<p>It needs a heading for the company and one for its trade. Contact, phone, email and contract amount come in too.</p>', ok: 'OK', cancel: false, focus: false });
      if (!add.length) return void this.host.toast('They’re all on the team already');
      this.did(() => { for (const s of add) M.newSub(t, { ...s, csi: s.csi || csiOf(s.trade) || undefined }); }, `${plural(add.length, 'sub')} added`);
    }
    on_printteam() { const { t } = this; if (!t.subs.length) return void this.host.toast('There’s nobody on the team yet'); this.host.print(M.called(t, 'Team'), () => PE.subs.teamPdf(t, this.host.look()), 'The team'); }
    on_printsched() { const { t } = this; if (!M.schedules(t).length) return void this.host.toast('There are no schedules yet'); this.host.print(M.called(t, 'Who Has What'), () => PE.subs.dutyPdf(t, this.host.look()), 'Who has what'); }
    on_printpay() { const { t } = this; if (!t.subs.length) return void this.host.toast('There’s nobody on the team yet'); this.host.print(M.called(t, `Pay List ${today()}`), () => PE.subs.payListPdf(t, this.host.look()), 'Pay list'); }
    async on_payxls() { const { t } = this; if (!t.subs.length) return void this.host.toast('There’s nobody on the team yet'); await this.host.excel(PE.subs.payListExcel(t), M.called(t, `Pay List ${today()}`)); }
  }
  Object.assign(PE.subs, { Studio, byName, csiOf, roman });
})();
