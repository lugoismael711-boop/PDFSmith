/* PDFSmith — the window a SketchUp model opens in (js/skp.js reads and draws it): turn it, its scenes and tags, cut it open,
 * measure, and put what's on screen on a sheet, at a scale, to mark up like any other. The .skp is never changed. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
  const VIEWS = [['top', 'Plan (from above)'], ['front', 'Front'], ['right', 'Right side'], ['back', 'Back'], ['left', 'Left side'], ['iso', 'From a corner']];
  const bare = (n) => String(n || 'Model').replace(/\.skp$/i, '');
  let on = null; // the model that's open: { name, v, said }
  let turn = Promise.resolve();
  let host = null; // (js/app.js: dialog, toast, the page on screen, adding a sheet)

  const open = (name, bytes) => (turn = turn.then(() => openNow(name, bytes)));
  async function openNow(name, bytes) {
    host.toast(`Reading ${name}…`, 600000);
    try {
      const m = await PE.skp.read(bytes);
      if (!m.count) throw new Error('there’s nothing to see in it');
      shut();
      on = { name, title: '', m };
      const box = $('#model'), stage = $('#mdl-stage');
      stage.querySelectorAll('canvas').forEach((c) => c.remove());
      const a = document.createElement('canvas'), b = document.createElement('canvas');
      a.id = 'mdl-canvas';
      a.tabIndex = 0;
      a.setAttribute('aria-label', `The model ${name}`);
      b.className = 'mdl-over';
      stage.prepend(a, b);
      box.hidden = false;
      const v = (on.v = new PE.skp.View(a, b, m));
      v.onview = buttons;
      v.onturn = () => say('');
      v.ontap = (hit) => { if (!hit) host.toast('Tap on the model itself', 2500); buttons(); };
      $('#mdl-name').textContent = name;
      $('#mdl-view').innerHTML = `<option value="" hidden>Views</option>${m.scenes.length ? `<optgroup label="Scenes">${m.scenes.map((s, i) => `<option value="s${i}">${host.esc(s.name)}</option>`).join('')}</optgroup>` : ''}<optgroup label="Straight on">${VIEWS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</optgroup>`;
      card('');
      say('');
      tool('orbit');
      buttons();
      host.changed();
      const not = [m.lost && `${m.lost} thing${m.lost === 1 ? '' : 's'} in it couldn’t be read`, m.too && 'it’s very big, so part of it is left out'].filter(Boolean).join('; ');
      host.toast(not ? `${name}: ${not}.` : `${name}: turn it with one finger or the mouse, move and zoom with two fingers or the wheel`, not ? 8000 : 5000);
      a.focus({ preventScroll: true });
      return true;
    } catch (e) {
      console.warn(e);
      if (on && !on.v) shut();
      const why = String((e && e.message) || e).replace(/\s*\|.*$/, '');
      host.toast(`Could not open ${name}: ${/valid SketchUp|magic|header/i.test(why) ? 'it isn’t a SketchUp model' : why}`, 8000);
      return false;
    }
  }
  /** Back to the sheets: the model keeps its tab. */
  function hide() {
    $('#model').hidden = true;
    card('');
    host.changed();
  }
  function show() {
    if (!on) return;
    $('#model').hidden = false;
    on.v.draw();
    host.changed();
  }
  function shut() {
    if (!on) return;
    if (on.v) on.v.close();
    on = null;
    $('#model').hidden = true;
    host.changed();
  }

  /* ---------- its buttons ---------- */
  /** The view it's seen in, by name (none once you've turned it). */
  function say(t) {
    if (!on || on.title === t) return;
    on.title = t;
    const l = $('#mdl-view');
    l.value = '';
    l.parentElement.dataset.name = l.previousElementSibling.textContent = t || 'Views'; // (as the app names a picker: namePicks)
  }
  function tool(t) {
    const v = on.v;
    v.tool = t;
    v.from = v.to = null;
    v.draw();
    $('#mdl-stage').dataset.tool = t;
    buttons();
  }
  function buttons() {
    if (!on || !on.v || !on.v.m) return;
    const v = on.v, set = (k, x) => { const b = $(`[data-mdl="${k}"]`); if (b.classList.contains('on') !== x) b.classList.toggle('on', x); };
    for (const t of ['orbit', 'pan', 'measure']) set(t, v.tool === t);
    set('parallel', v.cam.par);
    set('cut', !!v.cut);
    set('tags', on.card === 'tags');
    $('[data-mdl="tags"]').hidden = on.m.tags.filter((t) => t.n).length < 2;
    $('[data-mdl="clear"]').hidden = !v.marks.length && !v.from;
    const tip = v.tool === 'measure' ? (v.from ? 'Tap the other end' : 'Tap where to measure from: it takes the nearest corner or edge') : '';
    if ($('#mdl-tip').textContent !== tip) $('#mdl-tip').textContent = tip;
  }
  function card(k) {
    if (on) on.card = k;
    $('#mdl-cut').hidden = k !== 'cut';
    $('#mdl-tags').hidden = k !== 'tags';
    if (k === 'tags') tags();
    if (k === 'cut') cutSays();
    if (on && on.v) buttons();
  }
  function tags() {
    $('#mdl-tags').innerHTML = `<header><b>Tags</b><button type="button" class="linkish" data-mdl="alltags">${on.v.on.every(Boolean) ? 'None' : 'All'}</button></header>${on.m.tags.map((t, i) => (t.n ? `<label><input type="checkbox" data-mdl-tag="${i}"${on.v.on[i] ? ' checked' : ''} /><span>${host.esc(t.name)}</span></label>` : '')).join('')}`;
  }
  function cutSays() {
    const v = on.v, c = v.cut;
    if (!c) return;
    $$('[data-mdl-cut]').forEach((b) => b.classList.toggle('on', b.dataset.mdlCut === c.how));
    $('#mdl-at').value = Math.round(c.at * 1000);
    const a = v.cutAt();
    $('#mdl-cut output').textContent = c.how === 'plan' ? high(v, a.v) : `${v.long(a.d)} in`;
    host.changed();
  }
  const high = (v, z) => `${v.long(Math.abs(z))} ${z < 0 ? 'below 0' : 'up'}`;
  const cutUp = () => { const { v } = on, z = v.box, up = Math.max(0.02, Math.min(0.98, (48 - z[2]) / Math.max(1, z[5] - z[2]))); return z[2] > -24 && z[5] - z[2] > 90 ? up : 0.5; }; // (a plan is cut 4' up)

  const ACTS = {
    close: hide,
    orbit: () => tool('orbit'),
    pan: () => tool('pan'),
    measure: () => tool(on.v.tool === 'measure' ? 'orbit' : 'measure'),
    clear: () => { on.v.marks = []; on.v.from = on.v.to = null; on.v.draw(); buttons(); },
    fit: () => on.v.fit(),
    parallel: () => on.v.parallel(!on.v.cam.par),
    cut: () => {
      const { v } = on;
      if (v.cut && on.card === 'cut') { v.setCut(null); return card(''); }
      if (v.cut) return card('cut');
      v.setCut('plan', cutUp());
      card('cut');
    },
    tags: () => card(on.card === 'tags' ? '' : 'tags'),
    alltags: () => { const all = !on.v.on.every(Boolean); on.v.on = on.v.on.map(() => all); on.v.choose(); on.v.draw(); tags(); },
    sheet: () => sheet(),
  };
  function see(k) {
    const { v } = on;
    if (k[0] === 's') {
      const s = on.m.scenes[+k.slice(1)];
      v.scene(s);
      say(s.name);
      if (on.card === 'tags') tags();
      return;
    }
    v.from_(k, k !== 'iso' || v.cam.par); // (straight on: parallel, as elevations are drawn)
    say(VIEWS.find((x) => x[0] === k)[1].replace(/ \(.*/, ''));
  }

  /* ---------- what's on screen, on a sheet ---------- */
  const PER = { in: 1, ft: 12, m: 1 / 0.0254, mm: 1 / 25.4, cm: 1 / 2.54, yd: 36, mi: 63360, km: 1000 / 0.0254 };
  /** The page it goes on, and the room left for the picture. */
  function paper() {
    const p = host.page() || [2592, 1728], W = Math.max(...p), H = Math.min(...p), m = Math.round(H * 0.022), s = Math.max(20, Math.round(H * 0.034));
    return { W, H, m, s, w: W - 2 * m - 2 * s * 0.3, h: H - 2 * m - s - 2 * s * 0.3 };
  }
  /** The usual scales it fits at, the largest first. */
  function scales(P, r) {
    const { v } = on, w = r[2] - r[0], h = r[3] - r[1];
    return PE.geo.SCALE_PRESETS.filter((s) => (v.metric ? s.unit === 'm' : s.unit === 'ft')).filter((s) => { const ipp = s.unitsPerPt * PER[s.unit]; return w / ipp <= P.w && h / ipp <= P.h; }).sort((a, b) => a.unitsPerPt * PER[a.unit] - b.unitsPerPt * PER[b.unit]);
  }
  async function sheet() {
    const { v } = on, c = v.cam, P = paper(), r = v.part(), deg = Math.abs((c.p * 180) / Math.PI), flat = deg < 0.6 || deg > 89.4, list = c.par ? scales(P, r) : [], at = v.cut ? v.cutAt() : null, here = host.page() && host.file();
    const name = `${on.title || (flat && deg > 89 ? 'Plan' : 'View')}${at ? (v.cut.how === 'plan' ? `, cut ${high(v, at.v)}` : ', section') : ''}`;
    const got = await host.dialog({
      title: 'Add as a sheet',
      html: c.par ? '' : '<p class="muted">Seen in perspective, so it can’t be measured on the sheet. For a sheet at a scale, pick Plan, Front or a side in Views first.</p>',
      fields: [
        { name: 'name', label: 'Name', value: name },
        ...(c.par ? [{ name: 'scale', label: 'Scale', type: 'select', value: flat && list.length ? list[0].name : '', options: [...list.map((s) => ({ value: s.name, label: s.name })), { value: '', label: 'No scale: as big as fits' }] }] : []),
        ...(here ? [{ name: 'to', label: 'Where', type: 'select', value: 'here', options: [{ value: 'here', label: `This drawing (${here})` }, { value: 'new', label: 'A new PDF' }] }] : []),
      ],
      ok: 'Add',
    });
    if (!got || !on || on.v !== v) return;
    const sc = list.find((s) => s.name === got.scale) || null, to = here && got.to !== 'new', n = to ? host.labels().reduce((m, l) => Math.max(m, +(/^3D-(\d+)/.exec(l) || [0, 0])[1]), 0) + 1 : 1;
    try {
      host.toast('Making the sheet…', 600000);
      await new Promise((ok) => setTimeout(ok, 30));
      const label = `3D-${n}`, pdf = await toPdf(P, r, sc, label, String(got.name || '').trim() || 'View');
      const ok = await host.add(pdf, `${bare(on.name)} views.pdf`, to, sc);
      if (ok === false) return;
      hide();
      host.toast(`Sheet ${label} added${sc ? `, at ${sc.name}` : ''}. The model’s tab is still open, for more views.`, 6000);
    } catch (e) {
      console.error(e);
      host.toast(`Could not make the sheet: ${(e && e.message) || e}`, 7000);
    }
  }
  const plain = (t) => String(t).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7e\xa1-\xff]/g, '?');
  async function toPdf(P, r, sc, label, name) {
    const { PDFDocument, StandardFonts, PDFName, PDFHexString, PDFString, PDFRawStream, rgb } = PDFLib, { v } = on;
    const pdf = await PDFDocument.create(), ctx = pdf.context, T = (t) => PDFHexString.fromText(t);
    pdf.setTitle(`${bare(on.name)} views`);
    pdf.setProducer('PDFSmith');
    const page = pdf.addPage([P.W, P.H]), f = await pdf.embedFont(StandardFonts.Helvetica), fb = await pdf.embedFont(StandardFonts.HelveticaBold);
    // how many points one of the picture's own units is, and where it goes: in the middle
    const w = r[2] - r[0], h = r[3] - r[1], k = sc ? 1 / (sc.unitsPerPt * PER[sc.unit]) : Math.min(P.w / w, P.h / h), pw = w * k, ph = h * k;
    const x0 = P.m + (P.W - 2 * P.m - pw) / 2, y0 = P.m + P.s + (P.H - 2 * P.m - P.s - ph) / 2, dots = Math.min(200 / 72, Math.sqrt(20e6 / (pw * ph))), W = Math.max(8, Math.round(pw * dots)), H = Math.max(8, Math.round(ph * dots));
    await v.shot(r, W, H, dots * Math.max(0.62, Math.min(1.15, P.W / 2200)), async (c, x, y, cw, ch) => {
      const d = c.getContext('2d').getImageData(0, 0, cw, ch).data, b = new Uint8Array(cw * ch * 3);
      for (let i = 0, j = 0; j < b.length; i += 4, j += 3) { b[j] = d[i]; b[j + 1] = d[i + 1]; b[j + 2] = d[i + 2]; }
      let z = null;
      if (typeof CompressionStream !== 'undefined') z = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
      const at = { x: x0 + x / dots, y: y0 + ph - (y + ch) / dots, width: cw / dots, height: ch / dots };
      if (!z || z.length > cw * ch * 0.7) { // (photos on its walls: smaller as a photo)
        const jpg = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
        return void page.drawImage(await pdf.embedJpg(await jpg.arrayBuffer()), at);
      }
      const ref = ctx.register(PDFRawStream.of(ctx.obj({ Type: 'XObject', Subtype: 'Image', Width: cw, Height: ch, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'FlateDecode', Length: z.length }), z));
      const key = page.node.newXObject('Im', ref);
      page.pushOperators(PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(at.width, 0, 0, at.height, at.x, at.y), PDFLib.drawObject(key), PDFLib.popGraphicsState());
    });
    const ink = rgb(0.1, 0.12, 0.15), s = P.s, line = (a, b) => page.drawLine({ start: a, end: b, thickness: Math.max(0.6, P.H / 1400), color: ink });
    page.drawRectangle({ x: P.m, y: P.m, width: P.W - 2 * P.m, height: P.H - 2 * P.m, borderColor: ink, borderWidth: Math.max(0.8, P.H / 900) });
    line({ x: P.m, y: P.m + s }, { x: P.W - P.m, y: P.m + s });
    const big = s * 0.56, small = s * 0.34, nw = fb.widthOfTextAtSize(label, big) + s * 0.8;
    line({ x: P.W - P.m - nw, y: P.m }, { x: P.W - P.m - nw, y: P.m + s });
    page.drawText(label, { x: P.W - P.m - nw + s * 0.4, y: P.m + s * 0.3, size: big, font: fb, color: ink });
    let title = plain(name).toUpperCase();
    const about = plain(`${on.name}   ${sc ? `SCALE: ${sc.name}` : 'NOT TO SCALE'}`), aw = f.widthOfTextAtSize(about, small), room = P.W - 2 * P.m - nw - aw - s * 1.6;
    while (title.length > 4 && fb.widthOfTextAtSize(title, big * 0.82) > room) title = `${title.replace(/\.\.\.$/, '').slice(0, -1)}...`;
    page.drawText(title, { x: P.m + s * 0.4, y: P.m + s * 0.33, size: big * 0.82, font: fb, color: ink });
    page.drawText(about, { x: P.W - P.m - nw - aw - s * 0.4, y: P.m + s * 0.38, size: small, font: f, color: ink });
    if (sc) {
      const AREA = { ft: 'sf', m: 'sm', in: 'sq in' }, num = (u, c) => ctx.obj({ Type: 'NumberFormat', U: T(u), C: c, D: 100, F: 'D', RT: PDFString.of(''), RD: PDFString.of('.') });
      page.node.set(PDFName.of('VP'), ctx.obj([{ Type: 'Viewport', BBox: [0, 0, P.W, P.H], Name: T('Sheet'), Measure: ctx.obj({ Type: 'Measure', Subtype: 'RL', R: T(sc.name), X: [num(sc.unit, sc.unitsPerPt)], D: [num(sc.unit, 1)], A: [num(AREA[sc.unit], 1)] }) }]));
    }
    pdf.catalog.set(PDFName.of('PageLabels'), ctx.obj({ Nums: [0, ctx.obj({ P: T(`${label} ${name}`) })] }));
    return pdf.save();
  }

  /* ---------- taps and keys ---------- */
  function start(h) {
    host = h;
    const box = $('#model');
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mdl], [data-mdl-cut]');
      if (!b || !on || !on.v) return;
      $('#toast').hidden = true; // (how to turn it: said)
      if (b.dataset.mdlCut === 'off') { on.v.setCut(null); return card(''); }
      if (b.dataset.mdlCut) { on.v.setCut(b.dataset.mdlCut, b.dataset.mdlCut === 'plan' ? cutUp() : 0.5); return cutSays(); }
      ACTS[b.dataset.mdl]();
    });
    $('#mdl-view').addEventListener('change', (e) => e.target.value && see(e.target.value));
    $('#mdl-at').addEventListener('input', (e) => { if (!on || !on.v.cut) return; on.v.cut.at = e.target.value / 1000; on.v.seen = null; on.v.draw(); cutSays(); });
    $('#mdl-tags').addEventListener('change', (e) => { on.v.setTag(+e.target.dataset.mdlTag, e.target.checked); tags(); });
  }
  /** A key while the model is on screen. */
  function key(e) {
    if (!on) return;
    const v = on.v, typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName), way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Escape') {
      e.preventDefault();
      if (v.from) { v.from = v.to = null; v.draw(); return buttons(); }
      return on.card ? card('') : v.tool === 'measure' ? tool('orbit') : hide();
    }
    if (typing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (v.from) v.from = null; else v.marks.pop(); v.draw(); return buttons(); }
    if (e.ctrlKey || e.metaKey) return;
    if (way) {
      e.preventDefault();
      v.pin = v.hub = null;
      if (e.shiftKey) v.pan(way[0] * -40, way[1] * -40);
      else v.orbit(way[0] * -20, way[1] * -20);
    } else if (e.key === '+' || e.key === '=') v.zoomBy(1.25);
    else if (e.key === '-') v.zoomBy(0.8);
    else if (e.key === '0') v.fit();
  }

  PE.model = { start, open, show, hide, shut, key, tab: () => on && on.v && { name: on.name, on: !$('#model').hidden }, get view() { return on && on.v; } };
})();
