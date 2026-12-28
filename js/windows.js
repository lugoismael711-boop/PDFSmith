/* PDFSmith — a sheet in a window of its own, for a second screen (PE.windows).
 *
 * The other window is a whole PDFSmith too, with that drawing in it and all the tools. The one it came from (the main one)
 * keeps the file and saves it. What's changed in one is in the other a moment later: each sends the drawing's work, and what
 * came in is put together with what changed here since (js/merge.js), so nothing done in either is lost.
 *
 * Main window:  a hub for each drawing that has windows: the versions it sent, and who has which.
 * Other window: base (the last version it got), and one message on its way at a time.
 * Messages (BroadcastChannel, one per window): hello, doc (all of it), work, got, state, save, back, media, bye, gone. */
(() => {
  const PE = (window.PE = window.PE || {});
  const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const NAME = 'pe:win:';

  PE.windows = (app) => {
    const M = PE.merge, token = (/^#win=([\w-]+)$/.exec(location.hash) || [])[1] || '', other = !!token;
    const ids = (w) => w.annots.map((a) => a.id).join('|');
    const alike = (a, b) => M.sameWork(a, b) && M.same(a.layers, b.layers) && ids(a) === ids(b);
    let n = 0;
    /** What changed on both sides since `base`, in one. (Nothing changed here: it's theirs, as it is.) */
    const joined = (base, mine, theirs) => (alike(base, mine) ? { ...copy(theirs), both: [] } : M.run(base, mine, theirs, { live: true }));
    /** Files sent for by the other window, on their way: id -> [resolve…] */
    const asked = new Map();
    function fileFrom(send, id) {
      return new Promise((done) => {
        if (asked.has(id)) return asked.get(id).push(done);
        asked.set(id, [done]);
        send({ t: 'media', id });
        setTimeout(() => arrived(id, null), 6000);
      });
    }
    const arrived = (id, rec) => {
      const l = asked.get(id);
      asked.delete(id);
      (l || []).forEach((f) => f(rec));
    };

    /* ================= the main window ================= */
    const hubs = []; // { tab, v, vs: Map(version -> work), bytes, wins: [{ token, ch, win, page, has, up }], queue }
    const hubOf = (tab) => hubs.find((h) => h.tab === tab);
    const post = (w, m) => { try { w.ch.postMessage(m); } catch (e) { console.warn('Could not reach the other window', e); } };
    function open({ tab, page, x, y }) {
      if (!tab) return false;
      const t = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, W = Math.min(1200, Math.round(screen.availWidth * 0.7)), H = Math.min(900, Math.round(screen.availHeight * 0.8));
      const at = x != null ? `,left=${Math.round(x - 80)},top=${Math.round(y - 20)}` : '';
      const win = window.open(`${location.pathname.replace(/[^/]*$/, '')}index.html#win=${t}`, `pdfsmith-${t}`, `popup=yes,width=${W},height=${H}${at}`);
      if (!win) {
        app.toast('Your browser kept the window from opening. Allow pop-ups for PDFSmith, or right-click the sheet and pick Open in a new window.', 7000);
        return false;
      }
      let h = hubOf(tab);
      if (!h) hubs.push((h = { tab, v: 0, vs: new Map(), bytes: null, wins: [], queue: [] }));
      const w = { token: t, ch: new BroadcastChannel(NAME + t), win, page, has: 0, up: false };
      w.ch.onmessage = (e) => heard(h, w, e.data);
      h.wins.push(w);
      return true;
    }
    function heard(h, w, m) {
      if (m.t === 'hello') return void whole(h, w);
      if (m.t === 'work' || m.t === 'doc') {
        post(w, { t: 'got', seq: m.seq });
        h.queue.push([w, m]);
        return void drain(h);
      }
      if (m.t === 'save') return void app.save(h.tab);
      if (m.t === 'back') app.show(h.tab, m.page);
      if (m.t === 'media') return void app.media(m.id).then((rec) => post(w, { t: 'file', id: m.id, rec }));
      if (m.t === 'file') return arrived(m.id, m.rec);
      if (m.t === 'gone') setTimeout(() => away(h, w), 0);
    }
    function away(h, w) {
      w.ch.close();
      h.wins = h.wins.filter((x) => x !== w);
      if (!h.wins.length && !h.queue.length) hubs.splice(hubs.indexOf(h), 1);
    }
    /** The version the drawing is at now, noted (a new one if something changed since). */
    function noted(h) {
      const now = copy(app.work(h.tab)), was = h.vs.get(h.v);
      if (!was || !alike(was, now)) h.vs.set(++h.v, now);
      const least = Math.min(h.v, ...h.wins.filter((w) => w.up).map((w) => w.has));
      for (const k of h.vs.keys()) if (k < least) h.vs.delete(k);
      return h.vs.get(h.v);
    }
    /** All of it to a window that's just open (or when the PDF itself is another now: a page turned, added, flattened). */
    async function whole(h, w) {
      if (w.sending) return;
      w.sending = true;
      try {
        await app.ready(h.tab);
        const work = noted(h), k = app.pack(h.tab);
        h.bytes = app.bytes(h.tab);
        w.up = true;
        w.has = h.v;
        post(w, { t: 'doc', k, page: w.page, v: h.v, work });
        w.page = null; // (after that, it stays where it is)
      } finally {
        w.sending = false;
      }
    }
    async function drain(h) {
      if (h.busy) return;
      h.busy = true;
      try {
        while (h.queue.length) {
          await app.free();
          const [w, m] = h.queue[0];
          if (m.t === 'doc') {
            await app.replace(h.tab, m.k);
            h.bytes = app.bytes(h.tab);
            h.vs.clear();
            noted(h);
            w.has = h.v;
            post(w, { t: 'work', v: h.v, work: h.vs.get(h.v), ack: m.seq });
            for (const x of h.wins) if (x !== w && x.up) await whole(h, x);
          } else if (app.bytes(h.tab) !== h.bytes) {
            await whole(h, w); // (made on sheets that aren't there like that any more)
          } else {
            const mine = copy(app.work(h.tab)), base = h.vs.get(m.v) || h.vs.get(h.v) || mine, r = joined(base, mine, m.work);
            if (!alike(r, mine) || m.att) app.take(h.tab, r, { base, mine, theirs: m.work }, m.att);
            const work = noted(h);
            for (const x of h.wins) {
              if (x === w || (x.up && x.has !== h.v)) post(x, { t: 'work', v: h.v, work, att: app.att(h.tab), ack: x === w ? m.seq : null });
              if (x.up) x.has = Math.max(x.has, x === w ? h.v : m.v);
            }
            for (const x of h.wins) if (x.up) x.has = h.v;
          }
          h.queue.shift();
        }
      } catch (e) {
        console.error(e);
        h.queue.shift();
      } finally {
        h.busy = false;
        if (!h.wins.length && !h.queue.length) hubs.splice(hubs.indexOf(h), 1);
        else if (h.queue.length) drain(h);
      }
    }
    let mainT = 0;
    async function tellAll() {
      const h = hubOf(app.tabOn());
      if (!h || h.busy) return;
      await app.free();
      if (app.tabOn() !== h.tab || h.busy) return;
      if (h.bytes && app.bytes(h.tab) !== h.bytes) {
        for (const w of h.wins) if (w.up) await whole(h, w);
        return;
      }
      const v = h.v, work = noted(h);
      if (h.v === v) return;
      for (const w of h.wins) {
        if (!w.up) continue;
        post(w, { t: 'work', v: h.v, work, att: app.att(h.tab), ack: null });
        w.has = h.v;
      }
    }

    /* ================= the other window ================= */
    let ch = null, base = null, baseV = 0, bytes = null, att = '', sent = null, again = false, seq = 0, key = '', late = 0, lost = false, loading = false, inbox = [], said = false;
    const send = (m) => { try { ch.postMessage(m); } catch (e) { console.warn('Could not reach the main window', e); } };
    function start() {
      ch = new BroadcastChannel(NAME + token);
      ch.onmessage = (e) => told(e.data);
      send({ t: 'hello' });
      const t = setInterval(() => (base || loading ? clearInterval(t) : n++ > 20 ? (clearInterval(t), window.close(), app.alone()) : send({ t: 'hello' })), 900);
      window.addEventListener('pagehide', () => {
        if (base && !said && !lost) {
          const w = copy(app.work(app.tabOn()));
          if (!alike(w, base)) send({ t: 'work', v: baseV, work: w, att: app.att(app.tabOn()), seq: ++seq });
        }
        send({ t: 'gone' });
      });
    }
    async function told(m) {
      if (m.t === 'media') return void app.media(m.id).then((rec) => send({ t: 'file', id: m.id, rec }));
      if (m.t === 'file') return arrived(m.id, m.rec);
      if (lost && m.t !== 'bye') {
        // it's there after all (another tab in front of it, asleep): together again
        lost = false;
        app.keepHere('');
        if (m.t !== 'got') sent = null;
        soon();
      }
      if (m.t === 'got') return void clearTimeout(late);
      if (m.t === 'state') return app.said(m);
      if (m.t === 'bye') return void goodbye();
      if (m.t !== 'doc' && m.t !== 'work') return;
      inbox.push(m);
      if (loading) return;
      loading = true;
      try {
        while (inbox.length) {
          const x = inbox.shift();
          if (x.t === 'doc') await all(x);
          else if (base) await some(x);
        }
      } finally {
        loading = false;
      }
      if (again) soon();
    }
    async function all(m) {
      if (base) await app.free();
      key = m.k.docKey;
      await (base ? app.replace(app.tabOn(), m.k) : app.first(m.k, m.page));
      [base, baseV, sent] = [m.work, m.v, null];
      clearTimeout(late);
      bytes = app.bytes(app.tabOn());
      att = JSON.stringify(app.att(app.tabOn()));
      again = true;
    }
    async function some(m) {
      await app.free();
      const tab = app.tabOn(), mine = copy(app.work(tab)), from = m.ack != null && sent && sent.seq === m.ack ? sent.work : base, r = joined(from, mine, m.work), files = m.att && JSON.stringify(m.att) !== att ? m.att : null;
      if (!alike(r, mine) || files) app.take(tab, r, { base: from, mine, theirs: m.work }, files);
      [base, baseV] = [m.work, m.v];
      att = JSON.stringify(app.att(tab));
      if (m.ack != null && sent && sent.seq === m.ack) sent = null;
      again = true;
    }
    let otherT = 0;
    async function tellMain() {
      again = false;
      if (!base || loading || lost) return void (again = !lost);
      if (sent) return void (again = true); // (once it's answered)
      await app.free();
      if (loading || sent) return void (again = true);
      const tab = app.tabOn(), work = copy(app.work(tab)), files = JSON.stringify(app.att(tab));
      if (app.bytes(tab) !== bytes) {
        bytes = app.bytes(tab);
        sent = { seq: ++seq, work };
        send({ t: 'doc', k: app.pack(tab), seq });
      } else {
        if (alike(work, base) && files === att) return;
        sent = { seq: ++seq, work };
        send({ t: 'work', v: baseV, work, att: files === att ? null : app.att(tab), seq });
      }
      att = files;
      clearTimeout(late);
      late = setTimeout(alone, 10000);
    }
    /** The main window isn't answering (closed all at once, or asleep): till it does, this one keeps the drawing's work on the device. */
    function alone() {
      if (lost) return;
      lost = true;
      app.keepHere(key);
      app.toast("The main PDFSmith window isn't answering. What you mark up here is kept on this device: it's there when you open the file again.", 12000);
    }
    /** The main window, or its drawing, is closing: what it doesn't have yet is kept from here, then this one goes too. */
    async function goodbye() {
      const w = base && copy(app.work(app.tabOn()));
      if (w && (sent || !alike(w, base))) await app.keepHere(key);
      said = true;
      window.close();
    }

    /* ================= both ================= */
    function soon() {
      if (other) {
        clearTimeout(otherT);
        otherT = setTimeout(tellMain, 180);
      } else if (hubs.length) {
        clearTimeout(mainT);
        mainT = setTimeout(tellAll, 180);
      }
    }
    if (!other) {
      window.addEventListener('pagehide', () => hubs.forEach((h) => h.wins.forEach((w) => post(w, { t: 'bye' }))));
    }
    return {
      other, open, soon, start,
      /** This browser can: not an app on the iPad's or iPhone's Home Screen (it has only the one window), nor a phone. */
      can: () => !other && 'BroadcastChannel' in window && !navigator.standalone && Math.min(screen.width, screen.height) >= 600,
      save: () => send({ t: 'save' }),
      /** Back to the main window, at this sheet. */
      back(page) {
        send({ t: 'back', page });
        setTimeout(() => window.close(), 120);
      },
      inUse: (t) => !!hubOf(t),
      count: () => hubs.reduce((k, h) => k + h.wins.length, 0),
      /** Saved, or not: the other windows say so too. */
      state(tab, m) {
        const h = hubOf(tab);
        if (h) h.wins.forEach((w) => post(w, { t: 'state', ...m }));
      },
      /** This tab was closed: its windows too. */
      closed(tab) {
        const h = hubOf(tab);
        if (!h) return;
        h.wins.forEach((w) => { post(w, { t: 'bye' }); setTimeout(() => w.ch.close(), 1500); });
        hubs.splice(hubs.indexOf(h), 1);
      },
      /** A photo or a file this window doesn't have: from the other. */
      file(id) {
        if (other) return base || loading ? fileFrom(send, id) : Promise.resolve(null);
        const w = hubs.flatMap((h) => h.wins).filter((x) => x.up)[0];
        return w ? fileFrom((m) => post(w, m), id) : Promise.resolve(null);
      },
    };
  };
})();
