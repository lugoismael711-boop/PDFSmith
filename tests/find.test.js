// kinds: pc
// Ctrl+F: words on the drawings and in what you've written, one after another.
const { test } = require('./lib');
test(async (t) => {
  await t.run(async () => { await T.open([{ no: 'A-101.00', text: [['BOILER ROOM', 200, 300, 14]] }, { no: 'A-102.00' }, { no: 'A-103.00', text: [['BOILER FLUE', 200, 300, 14]] }]); T.mark('n', 1, 'text', [[100, 100], [260, 140]], { text: 'Move the boiler' }); PE.app.changed(); });
  await t.p.keyboard.press('Control+f'); await t.wait(200); t.ok(await t.see('#find-bar'), 'Ctrl+F opens the bar'); await t.p.keyboard.type('boiler'); await t.wait(900); const n = await t.see('#find-n'); t.ok(/3/.test(n), 'three found, capitals or not: ' + n);
  const at = []; for (let i = 0; i < 3; i++) { at.push(await t.run(() => PE.app.state.current)); await t.p.keyboard.press('Enter'); await t.wait(500); } t.is([...new Set(at)].sort(), [0, 1, 2], 'Enter goes to each, sheet by sheet'); await t.p.keyboard.press('Escape'); await t.wait(150); t.ok(!(await t.see('#find-bar')), 'Esc closes it');
});
