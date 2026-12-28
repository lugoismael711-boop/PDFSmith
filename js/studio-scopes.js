/* PDFSmith — Scheduling Studio's checklist: what's to be done in each apartment, by trade, ticked off as done and as approved.
 * The scopes are the Completion matrix's items in that apartment (ticking one done ticks them there too, and the other way
 * round), with any added here. Kept in the schedule: job.scopes: [{ id, name, trade, in: { place: 1 } }] (in: only those
 * places; without it, all of them), job.okBy (who approves), and on a place sc: { scope: { done, ok: { at, by }, n, tr, w } }
 * (done: only for one that isn't on the drawing; n, tr, w: its name, trade, and Demo). The studio itself: js/studio.js. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const { uid, plural } = PE.studio;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const NOT_OK = ['Ticked by mistake', 'Has to be redone', 'Something was missed', 'Other'];
  /** A scope's id: the matrix's for the same item in the same trade (js/app.js: itemKeyOf), so the two are one. */
  const idOf = (trade, name, demo) => (trade.trim() ? `${trade.trim().toLowerCase()}¦` : '') + name.trim().toLowerCase() + (demo ? '|demo' : '');
  const say = (x) => `${x.name}${x.work === 'Demo' ? ' (demo)' : ''}`, who = (t) => `${new Date(t.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}${t.by ? `, ${t.by}` : ''}`;
  /** The scopes by trade, as they come; what has no trade, last: [[trade, [scopes]]] */
  const byTrade = (l) => { const m = new Map(); for (const x of l) m.set(x.trade, [...(m.get(x.trade) || []), x]); return [...m].sort((a, b) => !a[0] - !b[0]); };
  const count = (l) => [l.reduce((n, x) => n + (x.n ? x.done : x.all ? 1 : 0), 0), l.reduce((n, x) => n + (x.n || 1), 0)];

  Object.assign(PE.studio.Studio.prototype, {
    /** A place's scopes: [{ id, name, trade, work, n: how many on the drawing, done: of them, all, at, by, ok: { at, by } }] */
    scopes(p) {
      const sc = p.sc || {}, out = (this.host.scopes ? this.host.scopes(p, this.bld(p.b).name) : []).map((x) => ({ ...x, all: x.done === x.n })), have = new Set(out.map((x) => x.id));
      const add = (id, name, trade, work) => { if (have.has(id)) return; have.add(id); const d = sc[id] && sc[id].done; out.push({ id, name, trade: trade || '', work: work || '', n: 0, done: 0, all: !!d, ...(d || {}) }); };
      for (const x of this.job.scopes || []) if (!x.in || x.in[p.id]) add(x.id, x.name, x.trade, x.work);
      for (const [id, x] of Object.entries(sc)) add(id, x.n || id, x.tr, x.w); // (taken off the drawing since: what was approved stays)
      for (const x of out) if (sc[x.id] && sc[x.id].ok) x.ok = sc[x.id].ok;
      return byTrade(out).flatMap((q) => q[1]);
    },
    /** Those of the places tapped, the same ones together: each with its list of [place, scope]. */
    checks(ids) {
      const m = new Map();
      for (const id of ids) { const p = this.place(id); for (const x of this.scopes(p)) { if (!m.has(x.id)) m.set(x.id, { ...x, list: [] }); m.get(x.id).list.push([p, x]); } }
      return byTrade([...m.values()]).flatMap((q) => q[1]);
    },
    ticks() {
      const ids = [...this.sel], one = ids.length === 1 && this.place(ids[0]), rows = this.checks(ids), add = '<button type="button" class="linkish" data-sd="scope">+ Add a scope</button>';
      if (!rows.length) return `<p class="sd-quiet">${this.host.tracked && this.host.tracked() ? 'Nothing in the Completion tracker here yet. Mark its windows, fixtures and the rest on the drawing and they show here, or add a scope yourself.' : 'What’s to be done in each apartment, to tick off as it’s done and approved.'}</p><p class="sd-end">${add}</p>`;
      const box = (k, of, l, name) => { const is = (x) => (k === 'ok' ? !!x.ok : x.all), all = l.every(is); return `<button type="button" role="checkbox" class="sd-ck ${k}" aria-checked="${all ? 'true' : l.some((x) => is(x) || (k === 'done' && x.done)) ? 'mixed' : 'false'}" data-sd-tick="${k}" ${of} aria-label="${esc(name)}: ${k === 'ok' ? 'approved' : 'done'}"><i></i></button>`; };
      const line = (r) => {
        const l = r.list.map((q) => q[1]), x = l[0], n = (f) => l.filter(f).length, id = `data-id="${esc(r.id)}"`;
        const words = one ? [x.all ? `${x.n > 1 ? `All ${x.n} done` : 'Done'}${x.at ? ` ${who(x)}` : ''}` : x.n > 1 ? `${x.done} of ${x.n} done` : '', x.ok ? `Approved ${who(x.ok)}` : ''] : [`${n((q) => q.all)} of ${l.length} done${n((q) => q.ok) ? `, ${n((q) => q.ok)} approved` : ''}`];
        return `<div class="sd-ckr"><div><span>${esc(r.name)}${r.work ? ` <em>${esc(r.work)}</em>` : ''}</span>${words.filter(Boolean).map((w) => `<small>${esc(w)}</small>`).join('')}</div>${box('done', id, l, say(r))}${box('ok', id, l, say(r))}</div>`;
      };
      const trade = ([t, l]) => { const all = l.flatMap((r) => r.list.map((q) => q[1])), of = `data-tr="${esc(t)}"`, name = `All of ${t || 'the rest'}`; return `<div class="sd-ckr sd-ckt"><div><b>${esc(t || (l.length === rows.length ? 'Scopes' : 'No trade'))}</b></div>${l.length > 1 ? box('done', of, all, name) + box('ok', of, all, name) : ''}</div>${l.map(line).join('')}`; };
      const ready = one && this.st(one).s !== 'done' && rows.every((r) => r.all);
      return `<div class="sd-cks"><div class="sd-ckr sd-ckh"><div></div><b>Done</b><b>Approved</b></div>${byTrade(rows).map(trade).join('')}</div>
        ${ready ? `<p class="sd-end"><span>Everything here is done.</span><button type="button" class="btn" data-sd="ready">Mark ${esc(one.n)} complete</button></p>` : ''}
        <label class="sd-f">Approved by<input type="text" data-sd-in="okby" value="${esc(this.job.okBy || '')}" placeholder="${esc(this.me || 'Name')}" /></label>
        <p class="sd-end">${add}${one && this.host.tracker && rows.some((r) => r.n) ? '<button type="button" class="linkish" data-sd="tracker">Open in the Completion tracker</button>' : ''}</p>`;
    },
    /** A box tapped: one scope's, or a whole trade's. Ticked if any of them isn't. */
    tick(k, d) {
      const rows = this.checks([...this.sel]).filter((r) => (d.id !== undefined ? r.id === d.id : r.trade === d.tr)), l = rows.flatMap((r) => r.list.map((q) => q[1])), all = l.every((x) => (k === 'ok' ? x.ok : x.all));
      if (k === 'ok' && all) this.card = { k: 'unok', rows, why: '', note: '' }; // (taken back: with its reason)
      else this.ticked(k, !all, rows);
    },
    ticked(k, yes, rows, why = '', note = '') {
      const at = this.now(), by = (k === 'ok' && this.job.okBy) || this.me, was = new Map(), of = new Map(), drawn = [], log = [];
      for (const r of rows) for (const [p, x] of r.list) {
        if ((k === 'ok' ? !!x.ok : x.all) === yes) continue;
        of.set(p, [...(of.get(p) || []), x]);
        if (k === 'done' && x.n) { drawn.push([p, this.bld(p.b).name, x.id]); continue; }
        if (!was.has(p)) was.set(p, p.sc);
        const q = { ...((p.sc || {})[x.id] || {}) }, sc = { ...(p.sc || {}) };
        if (yes) Object.assign(q, { [k]: { at, by }, n: x.name, ...(x.trade ? { tr: x.trade } : {}), ...(x.work === 'Demo' ? { w: 'Demo' } : {}) });
        else delete q[k];
        if (q.done || q.ok) sc[x.id] = q;
        else delete sc[x.id];
        if (Object.keys(sc).length) p.sc = sc;
        else delete p.sc;
      }
      if (!of.size) return;
      const back = drawn.length ? this.host.tick(drawn, yes) : null;
      for (const [p, l] of of) log.push({ id: uid(), at, who: this.me, p: p.id, ph: this.ph, text: `${byTrade(l).map(([t, q]) => `${t ? `${t}: ` : ''}${q.map(say).join(', ')}`).join('; ')} ${k === 'ok' ? (yes ? `approved${by && by !== this.me ? ` by ${by}` : ''}` : 'no longer approved') : yes ? 'done' : 'not done after all'}`, why, note });
      this.job.log.push(...log);
      this.last = { job: this.job, log: new Set(log.map((g) => g.id)), undo: () => { for (const [p, sc] of was) { if (sc) p.sc = sc; else delete p.sc; } if (back) back(); } };
      this.keep();
      const n = [...of.values()].reduce((t, l) => t + l.length, 0), first = [...of.values()][0][0];
      this.say(`${n === 1 ? say(first) : plural(n, 'scope')} ${k === 'ok' ? (yes ? 'approved' : 'no longer approved') : yes ? 'done' : 'not done'}`, true);
    },

    /* ---------- on the board ---------- */
    /** Each trade in it (or, with one trade picked, each of its scopes): how far along. */
    pills(l) {
      const g = this.tr ? l.filter((x) => (x.trade || '~') === this.tr).map((x) => [say(x), [x]]) : byTrade(l);
      if (!g.length) return '';
      return `<span class="sd-pl">${g.slice(0, 5).map(([t, q]) => { const [d, n] = count(q), ok = q.every((x) => x.ok), c = ok ? 'ok' : d === n ? 'all' : d ? 'part' : ''; return `<i class="${c}" title="${esc(t || 'No trade')}: ${d} of ${n} done${ok ? ', approved' : ''}"><span>${esc(t || 'No trade')}</span>${ok ? '✓✓' : d === n ? '✓' : `${d}/${n}`}</i>`; }).join('')}${g.length > 5 ? `<i>+${g.length - 5}</i>` : ''}</span>`;
    },
    /** The trade the board shows, with how far along the building is with it. all: Map of place → its scopes. */
    trades(all) {
      const ts = byTrade([...all.values()].flat()).map((q) => q[0]);
      if (this.tr && !ts.some((t) => (t || '~') === this.tr)) this.tr = '';
      if (!ts.length) return '';
      const l = this.tr ? [...all.values()].map((q) => q.filter((x) => (x.trade || '~') === this.tr)).filter((q) => q.length) : [];
      return `<span class="sd-trs"><select data-sd-in="tr" aria-label="Trade"><option value="">Every trade</option>${ts.map((t) => `<option value="${esc(t || '~')}"${(t || '~') === this.tr ? ' selected' : ''}>${esc(t || 'No trade')}</option>`).join('')}</select>${this.tr ? `<span>Done in ${l.filter((q) => q.every((x) => x.all)).length} of ${l.length}, approved in ${l.filter((q) => q.every((x) => x.ok)).length}</span>` : ''}</span>`;
    },

    /* ---------- its small windows ---------- */
    scopeCard(c, box, field, B) {
      if (c.k === 'unok') return box('Take the approval back?', `<p>${esc(c.rows.map((r) => (r.trade ? `${r.trade}: ${say(r)}` : say(r))).join(', '))}</p><h4>Why?</h4><div class="sd-why">${NOT_OK.map((w) => `<button type="button" data-sd-cwhy="${w}" class="${c.why === w ? 'on' : ''}">${w}</button>`).join('')}</div><label class="sd-f">Note for the record<textarea rows="2" data-sd-in="cnote">${esc(c.note)}</textarea></label>`, B('uncard', 'Cancel') + B('unok', 'Take it back', true, !this.said(c)));
      const own = this.job.scopes || [], p = c.p && this.place(c.p);
      return box('Add a scope', `${field('What’s to be done', 'scn', c.n, 'placeholder="Caulking, Trim"')}${field('Trade', 'sct', c.t, 'list="sd-tl" placeholder="Windows"')}<datalist id="sd-tl">${(this.host.trades ? this.host.trades() : []).map((t) => `<option>${esc(t)}</option>`).join('')}</datalist>${p ? `<h4>In</h4><div class="sd-why">${[['1', 'Every apartment on the schedule'], ['', `Only ${p.n}`]].map(([v, n]) => `<button type="button" data-sd-sca="${v}" class="${!!v === c.all ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>` : ''}${own.length ? `<h4>Added here</h4>${own.map((x) => `<div class="sd-line sd-own"><span>${esc(x.name)}<small>${esc([x.trade, x.in ? plural(Object.keys(x.in).length, 'place') : ''].filter(Boolean).join(' · '))}</small></span><button type="button" class="linkish bad" data-sd-scgone="${esc(x.id)}">Remove</button></div>`).join('')}` : ''}`, B('uncard', 'Cancel') + B('scadd', 'Add', true, !c.n.trim()));
    },
    addScopes() {
      const c = this.card, trade = c.t.trim(), names = [...new Set(c.n.split(/[,\n]/).map((s) => s.trim()).filter(Boolean))], l = (this.job.scopes = this.job.scopes || []);
      if (!names.length) return false;
      for (const name of names) {
        const id = idOf(trade, name), x = l.find((q) => q.id === id);
        if (!x) l.push({ id, name, trade, ...(c.all ? {} : { in: { [c.p]: 1 } }) });
        else if (c.all) delete x.in;
        else if (x.in) x.in = { ...x.in, [c.p]: 1 };
      }
      this.write(`Added to the checklist${c.all ? '' : ` of ${this.place(c.p).n}`}: ${trade ? `${trade}: ` : ''}${names.join(', ')}`);
      this.card = null;
      this.keep();
    },
    dropScope(id) {
      const x = this.job.scopes.find((q) => q.id === id), n = this.job.places.filter((p) => p.sc && p.sc[id]).length;
      const go = () => {
        this.job.scopes = this.job.scopes.filter((q) => q !== x);
        if (!this.job.scopes.length) delete this.job.scopes;
        for (const p of this.job.places) if (p.sc && p.sc[id]) { const sc = { ...p.sc }; delete sc[id]; if (Object.keys(sc).length) p.sc = sc; else delete p.sc; }
        this.write(`Took off the checklist: ${x.trade ? `${x.trade}: ` : ''}${x.name}`);
        this.keep();
        this.draw();
      };
      if (n) this.sure(`Remove “${x.name}”?`, `It’s ticked in ${plural(n, 'place')}. What’s in the record stays.`, 'Remove', go);
      else go();
    },
    /** Every place with its scopes, for the Excel file and the pages to print: [[place, scopes]]. */
    checklist() { return this.job.places.map((p) => [p, this.scopes(p)]).filter((q) => q[1].length); },
  });
  PE.studio.scopeId = idOf;
})();
