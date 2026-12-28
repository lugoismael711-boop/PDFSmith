// kinds: pc
// Tags drawn in a pill: a word in a box, a hexagon, hatching, bricks or nothing isn't in one.
const { test } = require('./lib');
test(async (t) => {
  // words in other things drawn in pieces, or in nothing but linework: none is a pill
  const got = await t.run(async () => {
    const text = [], lines = [], paths = [], put = (x, y) => text.push(['9.1.1', x, y, 9]), seg = (l) => l.forEach((q, k) => { const z = l[(k + 1) % l.length]; lines.push([...q, ...z]); });
    for (let k = 0; k < 12; k++) text.push(['PROVIDE ALL MATERIALS AND LABOR AS SHOWN ON THE DRAWINGS', 100, 200 - k * 12, 8]);
    put(100, 500); seg([[92, 495], [130, 495], [130, 512], [92, 512]]); // a box
    put(200, 500); seg([[187, 503.5], [193, 512], [225, 512], [231, 503.5], [225, 495], [193, 495]]); // a long hexagon
    put(300, 500); for (let k = 0; k < 40; k++) lines.push([270, 480 + k, 360, 480 + k]); // close hatching
    put(400, 500); for (let k = 0; k < 14; k++) { lines.push([370, 470 + k * 4, 460, 470 + k * 4]); for (let j = 0; j < 9; j++) lines.push([370 + j * 10 + (k % 2) * 5, 470 + k * 4, 370 + j * 10 + (k % 2) * 5, 474 + k * 4]); } // bricks
    put(500, 500); // nothing
    put(600, 500); paths.push(['M 0 0 A 19 8.5 0 0 1 38 0', 592, 503.5], ['M 38 0 A 19 8.5 0 0 1 0 0', 592, 503.5]); // an oval in two pieces
    put(100, 300); paths.push(['M 6 0 L 32 0 A 6 6 0 0 1 38 6 L 38 11 A 6 6 0 0 1 32 17 L 6 17 A 6 6 0 0 1 0 11 L 0 6 A 6 6 0 0 1 6 0 Z', 92, 312]); // a box with round corners, whole
    put(200, 300); for (let k = 0; k < 14; k++) lines.push([170, 270 + k * 4, 260, 270 + k * 4]); for (const d of ['M 8.5 0 L 29.5 0', 'M 29.5 0 A 8.5 8.5 0 0 1 29.5 17', 'M 29.5 17 L 8.5 17', 'M 8.5 17 A 8.5 8.5 0 0 1 8.5 0']) paths.push([d, 192, 312]); // a pill over brick courses
    await T.open([{ no: 'A-201', title: 'ELEVATION', text, lines, paths }], 'Shapes.pdf');
    PE.app.state.schedules = [{ id: 'k1', kind: 'keynotes', name: 'Repairs Legend', cols: ['Tag', 'Repair Description'], key: 0, rows: [['9.1.1', 'FIRE BLOCKING']], notes: [], scope: 'all', disc: '', pages: [], parts: [], tagShape: 'pill' }];
    PE.app.changed(); PE.app.schedules.open('k1');
  });
  await t.press(t.p.locator('#schedules').getByRole('button', { name: 'Takeoff', exact: true }).first()); await t.wait(300); await t.press(t.p.locator('#dlg-ok')); await t.p.waitForSelector('.scd-ctab'); await t.wait(300);
  t.ok(/^6 more aren’t drawn in a pill/.test(await t.see('.scd-loose')), 'the takeoff says which it left out: ' + (await t.see('.scd-loose')));
  t.is(await t.run(() => PE.app.schedules.tagAt && [[100, 500], [200, 500], [300, 500], [400, 500], [500, 500], [600, 500], [100, 300], [200, 300]].map(([x, y]) => +!!PE.app.schedules.tagAt(0, [x + 8, 612 - y - 4], 2))), [0, 0, 0, 0, 0, 0, 1, 1], 'box, hexagon, hatching, bricks, nothing, oval in pieces: no. Round-cornered box, pill over bricks: yes');
});
