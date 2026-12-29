// kinds: pc ipad
// time: 90
// Sheets dragged: to another place in the Pages list, onto another PDF's tab; a tab and PDF files dragged into the list; files over the drawing.
const { test } = require('./lib');
test(async (t) => {
  t.p.on('dialog', (d) => d.accept().catch(() => {}));
  const touch = t.kind !== 'pc', cdp = touch && (await t.c.newCDPSession(t.p));
  const put = async (name, nos) => { const buffer = Buffer.from(await t.run(async (l) => [...(await T.pdf(l.map((no) => ({ no }))))], nos)); await t.p.locator('#file-input').setInputFiles({ name, mimeType: 'application/pdf', buffer }); await t.p.waitForFunction((n) => PE.app.state.fileName === n && PE.app.state.pages.length, name); await t.wait(500); };
  const shot = (n) => process.env.SHOT && t.p.screenshot({ path: `${process.env.SHOT}/${n}-${t.kind}.png` });
  const mid = (sel, dy = 0.5) => t.run(([sel, dy]) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * dy]; }, [sel, dy]);
  /** Dragged from one place to another: with the mouse, or held with a finger and then moved. */
  const drag = async (a, b, during) => {
    const at = (type, q) => (touch ? cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x: q[0], y: q[1] }] }) : type === 'move' ? t.p.mouse.move(...q) : t.p.mouse[type]());
    if (!touch) await t.p.mouse.move(...a);
    await at('down', a);
    if (touch) await t.wait(750);
    for (let i = 1; i <= 8; i++) { await at('move', [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]); await t.wait(25); }
    if (during) await during();
    await at('up', b); await t.wait(900);
  };
  const nos = () => t.run(async () => { const out = []; for (const pg of PE.app.state.pages) out.push((await pg.pdfPage.getTextContent()).items.map((i) => i.str).join('')); return out; });

  await put('Set.pdf', ['A-1', 'A-2', 'A-3', 'A-4']); await t.run(() => PE.app.activateTab('pages')); await t.wait(400);
  let says = '';
  await drag(await mid('.thumb[data-page="0"]'), await mid('.thumb[data-page="2"]', 0.8), async () => { says = await t.run(() => [document.querySelector('.pull-ghost').innerText.replace(/\s+/g, ' ').trim(), !!document.querySelector('.th-line')].join()); await shot('d1'); });
  t.ok(/Move here,true/.test(says), `a line where it goes (${says})`);
  t.is(await nos(), ['A-2', 'A-3', 'A-1', 'A-4'], 'dragged down the list: moved');
  t.ok(await t.run(() => !document.querySelector('.th-line') && document.querySelector('.sheet-menu').hidden), '... and nothing left behind');
  await t.run(() => PE.app.undo()); await t.wait(800);
  t.is(await nos(), ['A-1', 'A-2', 'A-3', 'A-4'], 'Undo: back');

  // onto another PDF's tab
  await put('Other.pdf', ['M-1']); await t.run(() => PE.app.tabs.show(0)); await t.p.waitForFunction(() => PE.app.state.fileName === 'Set.pdf' && PE.app.state.pages.length === 4); await t.wait(500);
  const press = (sel) => t.press(t.p.locator(sel).first());
  await press('.panel .tstrip [data-action="pick-sheets"]'); await press('.thumb[data-page="0"]'); await press('.thumb[data-page="1"]');
  await drag(await mid('.thumb[data-page="1"]'), await mid('.doctab:not(.on)'), async () => { says = await t.run(() => document.querySelector('.pull-ghost').innerText.replace(/\s+/g, ' ')); await shot('d2'); });
  await t.p.waitForFunction(() => PE.app.state.fileName === 'Other.pdf' && PE.app.state.pages.length === 3); await t.wait(500);
  t.ok(/2 sheets.*Copy to Other/.test(says), `the two ticked ones onto the other's tab (${says})`);
  t.is(await nos(), ['M-1', 'A-1', 'A-2'], 'copied after its last sheet');
  t.is(await t.run(() => PE.app.tabs.list().map((x) => x.name)), ['Set.pdf', 'Other.pdf'], '... and no tab more');

  // a tab into the list: all its pages, where the line is
  await drag(await mid('.doctab:not(.on)'), await mid('.thumb[data-page="0"]', 0.2), async () => { says = await t.run(() => document.querySelector('.pull-ghost').innerText.replace(/\s+/g, ' ')); });
  await t.p.waitForFunction(() => PE.app.state.fileName === 'Other.pdf' && PE.app.state.pages.length === 7); await t.wait(400);
  t.ok(/Add its pages here/.test(says), 'a tab dragged into the list');
  t.is(await nos(), ['A-1', 'A-2', 'A-3', 'A-4', 'M-1', 'A-1', 'A-2'], '... its sheets first');

  // files, let go in the list and over the drawing
  const file = (type, sel, at, names) => t.run(async ([type, sel, at, names]) => {
    const d = new DataTransfer(); for (const n of names) d.items.add(new File([await T.pdf([{ no: n }])], n + '.pdf', { type: 'application/pdf' }));
    const el = document.querySelector(sel), r = el.getBoundingClientRect(); el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: d, clientX: r.left + r.width * at[0], clientY: r.top + r.height * at[1] }));
  }, [type, sel, at, names]);
  await file('dragover', '.thumb[data-page="1"]', [0.5, 0.1], ['E-1', 'E-2']);
  t.ok(await t.run(() => !!document.querySelector('.th-line')), 'files over the list: the line');
  await file('drop', '.thumb[data-page="1"]', [0.5, 0.1], ['E-1', 'E-2']); await t.p.waitForFunction(() => PE.app.state.pages.length === 9); await t.wait(400);
  t.is((await nos()).slice(0, 4), ['A-1', 'E-1', 'E-2', 'A-2'], '... added there');
  await file('dragover', '.viewer-wrap', [0.8, 0.5], ['F-1']); await shot('d3');
  t.is(await t.run(() => [document.querySelector('.drop-two').hidden, document.querySelector('.drop-two .on').innerText.replace(/\s+/g, ' ')]), [false, 'Add its pages to Other.pdf'], 'over the drawing: open it, or add it');
  await file('drop', '.viewer-wrap', [0.8, 0.5], ['F-1']); await t.p.waitForFunction(() => PE.app.state.pages.length === 10); await t.wait(300);
  t.is((await nos()).at(-1), 'F-1', 'let go on Add: after the last sheet');
  await file('dragover', '.viewer-wrap', [0.2, 0.5], ['G-1']); await file('drop', '.viewer-wrap', [0.2, 0.5], ['G-1']); await t.p.waitForFunction(() => PE.app.state.fileName === 'G-1.pdf' && PE.app.state.pages.length === 1); await t.wait(300);
  t.is(await t.run(() => [PE.app.tabs.list().length, document.querySelector('.drop-two').hidden]), [3, true], 'let go on Open: in a tab of its own');
});
