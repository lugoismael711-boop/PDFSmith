// A space drawn twice on a sheet, ticked in the Spaces list: the outline in sight is the one that goes, with those that belong with it.
// kinds: ipad
const { test } = require('./lib');
test(async (t) => {
  await t.run(() => T.open([{ no: 'A-201.00', title: 'EXTERIOR ELEVATIONS' }, { no: 'A-101.00', title: 'PLAN' }]));
  await t.run(() => {
    T.space('bl', 0, 'Building A', 0, [20, 20, 750, 560]); T.space('f1', 0, '1st Floor', 1, [30, 180, 730, 70]); T.space('f2', 0, '1st Floor', 1, [30, 470, 730, 70]);
    for (const [v, y] of [['f', 40], ['r', 330]]) for (const [k, n, x] of [['34', '34 Oak', 60], ['32', '32 Oak', 400]]) T.space(v + k, 0, n, 2, [x, y, 300, 220]);
    T.space('fL', 0, '1L', 3, [80, 185, 110, 60]); T.space('fR', 0, '1R', 3, [220, 185, 110, 60]); T.space('rL', 0, '1L', 3, [250, 475, 60, 60]); T.space('rR', 0, '1R', 3, [100, 475, 100, 60]); T.space('dorm', 0, '1R', 3, [220, 160, 60, 15]);
    for (const [x, y] of [['fL', 'rL'], ['fR', 'rR'], ['fR', 'dorm'], ['f34', 'r34'], ['f32', 'r32']]) T.get(x).space.tie = T.get(y).space.tie = x;
    PE.app.state.showSpaces = true; PE.app.changed(); PE.app.goToPage(0); document.querySelector('[data-tab="spaces"]').click();
  }); await t.wait(600);
  const row = (n) => t.run((n) => { const r = [...document.querySelectorAll('#sp-tree [data-sp-id]')].find((x) => (x.querySelector('.sp-name, b, strong') || x).textContent.trim().startsWith(n)); r.click(); }, n).then(() => t.wait(700));
  const go = () => t.run(() => [...document.querySelectorAll('.sp-lit')].length && [...document.querySelectorAll('.sp-lit g[opacity] polygon')].map((p) => p.getAttribute('points').split(' ')[0]).join(' '));
  await t.p.locator('.zoom-select').first().selectOption('2'); await t.wait(300);
  await t.run(() => { const v = document.querySelector('#viewer'); const g = PE.app.state.pages[0].el, k = PE.app.state.scale; v.scrollTop = g.offsetTop + 380 * k; v.scrollLeft = g.offsetLeft - 300; }); await t.wait(400); // the rear one is what's in sight
  await t.run(() => document.querySelector('#sp-select').click()); await t.wait(300);
  await row('1L'); t.is(await go(), '250,475', 'the rear one'); await row('1R'); t.is((await go()).split(' ').sort().join(' '), '100,475 250,475', '1R: the rear one too');
  await t.run(() => document.querySelector('#sp-select').click()); await t.run(() => { const v = document.querySelector('#viewer'); const g = PE.app.state.pages[0].el, k = PE.app.state.scale; v.scrollTop = g.offsetTop + 60 * k; v.scrollLeft = g.offsetLeft - 300; }); await t.wait(300); await t.run(() => document.querySelector('#sp-select').click());
  await row('1R'); t.is((await go()).split(' ').sort().join(' '), '220,160 220,185', 'the front in sight: it, and its dormer, in the same address');
});
