// kinds: pc ipad phone
// Every window's tools are one strip: icon and name, one row, never cut off for good (it slides), and no emoji.
const { test } = require('./lib'), { third } = require('./sets');
test(async (t) => {
  await third(t);
  await t.run(() => { T.mark('r', 0, 'rect', [[100, 280], [160, 330]], { subject: 'Window' }); T.mark('c1', 0, 'count', [[230, 200]], { subject: 'Type A', forTrade: 'Windows' }); T.mark('c2', 0, 'count', [[250, 200]], { subject: 'Type A', forTrade: 'Windows' }); PE.app.changed(); PE.app.setTool('select'); });
  // what's wrong with the strips on the screen now
  const wrong = () => t.run(() => {
    const out = [], emoji = /\p{Extended_Pictographic}/u;
    for (const s of document.querySelectorAll('.tstrip')) {
      if (!s.clientWidth || !s.clientHeight) continue;
      const id = s.id || s.closest('[id]').id, on = [...s.querySelectorAll('.tbtn')].filter((b) => b.offsetWidth), box = s.getBoundingClientRect();
      if (new Set(on.map((b) => Math.round(b.getBoundingClientRect().top + b.offsetHeight / 2))).size > 1) out.push(id + ': more than one row');
      if (box.left < -1 || box.right > innerWidth + 1) out.push(id + ': over the edge');
      for (const b of on) {
        const n = b.querySelector(':scope > span'), name = n ? n.textContent.trim() : '';
        if (!name) out.push(id + ': a tool with no name');
        if (!b.querySelector('svg, .dot, .hw-gl, input[type=color]') && !b.querySelector(':scope > i')) out.push(id + ': no icon on ' + name);
        if (emoji.test(b.textContent)) out.push(id + ': emoji on ' + name);
        if (b.offsetHeight < 40) out.push(id + ': too small to tap: ' + name);
      }
      const last = on.at(-1);
      if (last && s.scrollWidth > s.clientWidth + 2) {
        if (!s.classList.contains('more-r')) out.push(id + ': no sign there is more');
        const was = s.scrollLeft; s.scrollLeft = 1e5; const r = last.getBoundingClientRect(); s.scrollLeft = was;
        if (r.right > box.right + 1) out.push(id + ': the last tool can’t be reached');
      }
    }
    for (const b of document.querySelectorAll('button')) if (b.offsetWidth && emoji.test(b.textContent.replace(/[✕✓✎↑↓←→▭▲▼☑☐]/gu, ''))) out.push('emoji: ' + b.textContent.trim().slice(0, 30));
    return [...new Set(out)];
  });
  const fine = async (what) => { await t.wait(250); t.is(await wrong(), [], what); };
  // the panels at the side
  for (const p of ['files', 'schedules', 'pages', 'bookmarks', 'sheets', 'search', 'layers', 'attach', 'spaces', 'punch', 'chest', 'props']) await t.run((x) => PE.app.activateTab(x), p), await t.wait(60), t.is(await wrong(), [], 'panel ' + p);
  await t.run(() => { PE.app.select('r'); PE.app.activateTab('props'); }); await fine('Properties of one');
  await t.run(() => PE.app.selectMany(['r', 'c1'])); await fine('Properties of several');
  await t.run(() => { PE.app.select(null); document.getElementById('markups').classList.remove('collapsed'); }); await fine('Markups list');
  await t.act('toggle-markups');
  // Completion, an item, a room
  await t.run(() => PE.app.openCompletion()); await fine('Completion');
  await t.run(() => document.querySelector('#cm-wrap td[data-r][data-c]').click()); await fine('an item in it');
  await t.run(() => document.querySelector('#cm-wrap th[data-r]').click()); await fine('a room in it');
  await t.run(() => document.querySelector('#cm-dclose').click()); await t.run(() => document.querySelector('#cm-close').click());
  // reports
  for (const k of ['open', 'complete', 'pics', 'done', 'week', 'punch']) { await t.run((x) => PE.app.openPreview(x), k); await fine('report ' + k); await t.run(() => { const x = document.querySelector('#pp-close'); if (x.offsetWidth) x.click(); }); }
  // Schedules, Index Report
  await t.run(() => PE.app.schedules.open()); await fine('Schedules');
  t.ok(await t.run(() => [...document.querySelectorAll('#scd-strip [data-one]')].every((b) => !b.offsetWidth)), 'none open: only the tools for all of them');
  await t.p.locator('#scd-strip [data-scd="new"]').click(); await t.wait(250); await t.p.locator('#dlg button.primary').last().click(); await fine('a schedule open');
  t.ok(await t.run(() => [...document.querySelectorAll('#scd-strip [data-scd="take"]')].some((b) => b.offsetWidth)), 'one open: Takeoff is there');
  await t.p.locator('#schedules [data-scd="close"]').first().click();
  await t.run(() => PE.app.openSheetReport()); await fine('Index Report'); await t.p.locator('#sheet-report [data-srp="close"]').click();
  // Stamp Studio, the writing pad
  await t.run(() => { PE.app.setTool('stamp'); document.querySelector('[data-stb="pick"]').click(); }); await t.wait(200); await t.p.locator('[data-stp="new"]').first().click(); await fine('Stamp Studio'); await t.p.locator('[data-sts="cancel"]').click(); await t.wait(150);
  await t.run(() => { const x = document.querySelector('[data-stp="close"]'); if (x && x.offsetWidth) x.click(); PE.app.setTool('write'); const p = document.querySelector('[data-action="close-panel"]'); if (innerWidth < 700 && p && p.offsetWidth) p.click(); }); await t.wait(200);
  await t.click(0, [260, 300]); await t.wait(500); await fine('writing pad'); await t.p.locator('#hw-mode [data-hwm="text"]').click(); await fine('writing pad, text');
  // a choice wears its name; a tool still does its job
  await t.p.locator('#hw-size').selectOption({ index: 0 }); await t.wait(100); t.ok(await t.run(() => { const s = document.querySelector('#hw-size'); return s.closest('.tbtn').querySelector('span').textContent.trim() === s.selectedOptions[0].textContent.trim(); }), 'the size shown is the one picked');
  await t.p.locator('#hw-cancel').click();
});
