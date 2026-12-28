// kinds: pc ipad
// time: 110
// Every button's action, one after another, with a space selected and with nothing selected: none of them fails.
const { serve, ipad } = require('./lib'), { make } = require('./sets');
(async () => {
  const s = await serve(), pc = process.argv[2] === 'pc' ? { hasTouch: false, userAgent: undefined, viewport: { width: 1400, height: 900 } } : {};
  const { b, p, errors } = await ipad(s.address().port, { acceptDownloads: true, ...pc });
  p.on('dialog', (d) => d.dismiss().catch(() => {})); p.on('filechooser', () => {});
  await make(p);
  const acts = await p.evaluate(() => { window.print = () => {}; window.open = () => null; return [...new Set([...document.querySelectorAll('[data-action]')].map((x) => x.dataset.action))].sort(); });
  const bad = []; let n = 0;
  // (two functions of the app with one name: the later one silently takes the other's place, and its button does nothing)
  const fns = [...require('fs').readFileSync(require('path').join(__dirname, '../js/app.js'), 'utf8').matchAll(/^ {2}(?:async )?function (\w+)\(/gm)].map((x) => x[1]);
  for (const f of new Set(fns.filter((x, i) => fns.indexOf(x) !== i))) bad.push(`FAIL ${f}: two functions of the app have this name`);
  for (const sel of ['st', null]) for (const a of acts) {
    if (/quit|reload|update|install|cloud|onedrive|signin|restore|default-app|close-file|^close$|close-all/.test(a)) continue;
    const had = errors.length, had2 = await p.evaluate(() => PE.app.state.annots.length).catch(() => -1);
    if (had2 < 11) await make(p);
    const r = await p.evaluate(async ([a, sel]) => {
      document.querySelector('#toast').hidden = true;
      PE.app.setTool('select'); PE.app.select(sel);
      const el = [...document.querySelectorAll(`[data-action="${a}"]`)][0];
      if (!el) return 'gone';
      el.click();
      await new Promise((r) => setTimeout(r, 110));
      const d = [...document.querySelectorAll('dialog[open]')].map((x) => (x.querySelector('h1,h2,h3,#dlg-title') || x).textContent.trim().slice(0, 50)), t = document.querySelector('#toast'), S = PE.app.state;
      return [d.join('/'), t.hidden ? '' : t.textContent.replace(/\d+(\.\d+)? ?(ms|s|KB|MB)/g, '#').slice(0, 90), S.tool, S.annots.length, S.sel ? 'sel' : ''].join(' | ');
    }, [a, sel]).catch((e) => 'threw ' + e.message.slice(0, 90));
    n++;
    if (errors.length > had || /^threw/.test(r)) bad.push(`FAIL ${a} (${sel ? 'a space selected' : 'nothing selected'}): ${errors.slice(had).join('; ') || r}`);
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => { const c = d.querySelector('[value="cancel"], [data-close], .dlg-x, .close'); if (c) c.click(); if (d.open) d.close(); }); document.activeElement && document.activeElement.blur(); }).catch(() => {});
    await p.keyboard.press('Escape').catch(() => {});
  }
  console.log(bad.length ? bad.join('\n') : `ok   ${n} presses, none failed\nALL OK`);
  await b.close(); s.close(); process.exit(bad.length || n < 250 ? 1 : 0);
})().catch((e) => { console.error(String(e).slice(0, 600)); process.exit(2); });
