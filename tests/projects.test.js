// kinds: pc ipad phone
// Recent projects: a line for each with its details, sorted by a tap on a heading; opened, and taken off the list.
const { test } = require('./lib');
test(async (t) => {
  t.p.on('dialog', (d) => d.accept().catch(() => {}));
  const press = (sel) => t.press(t.p.locator(sel).first()), names = () => t.run(() => [...document.querySelectorAll('.proj-row')].map((r) => r.querySelector('.pl-name button').title.slice(5)));
  const put = async (name, n) => { const buffer = Buffer.from(await t.run(async (n) => [...(await T.pdf(Array.from({ length: n }, (_, i) => ({ no: 'A-' + i }))))], n)); await t.p.locator('#file-input').setInputFiles({ name, mimeType: 'application/pdf', buffer }); await t.p.waitForFunction((x) => PE.app.state.fileName === x && PE.app.state.pages.length, name); await t.wait(500); };
  const long = 'P01-S1_34 Oak Street - Window Replacement and Facade Repairs - Conformed Drawing Set.pdf';
  await put('Set 10.pdf', 2); await put(long, 5); await put('Set 9.pdf', 1);
  await t.run(() => { T.mark('a', 0, 'rect', [[10, 10], [50, 50]]); PE.app.changed(); return PE.app.keepNow(); }); await t.wait(300);
  await t.act('home'); await t.wait(400);
  if (process.env.SHOT) await t.p.screenshot({ path: `${process.env.SHOT}/r1-${t.kind}.png` });
  t.is(await names(), ['Set 9.pdf', long, 'Set 10.pdf'], 'the last opened first');
  const wide = await t.run(() => !!document.querySelector('.proj-row .pl-n').offsetWidth), text = await t.run(() => document.querySelector('.proj-row').innerText.replace(/\s+/g, ' ').trim());
  t.ok((t.kind !== 'phone') === wide, wide ? 'a column for each detail' : 'on the phone, the details under the name'); t.ok(/1 (page|1)/.test(text) && /\d K?B/.test(text) && /Today/.test(text), `... pages, markups, size, last opened (${text})`);
  t.ok(await t.run(() => [...document.querySelectorAll('.pl-name button > span')].every((e) => e.scrollWidth <= e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis')), 'whole names, none cut short');
  t.ok(await t.run(() => { const r = document.querySelector('#recent-list'); return r.scrollHeight <= r.clientHeight + 1 && r.scrollWidth <= r.clientWidth + 1; }), 'all of it shown: no small window to scroll in');
  t.is(await t.run(() => document.querySelectorAll('.proj-row.current').length), 1, 'the one that\'s open is lit');
  await press('[data-proj-sort="name"]'); await t.wait(200); t.is(await names(), [long, 'Set 9.pdf', 'Set 10.pdf'], 'Name: A to Z (9 before 10)');
  await press('[data-proj-sort="name"]'); await t.wait(200); t.is(await names(), ['Set 10.pdf', 'Set 9.pdf', long], '... again: Z to A');
  if (wide) { await press('[data-proj-sort="pages"]'); await t.wait(200); t.is(await names(), [long, 'Set 10.pdf', 'Set 9.pdf'], 'Pages: the most first'); }
  t.is(await t.run(() => document.querySelectorAll('.pl-where').length), 0, 'all of them only on this device: no column for where');
  // one from a folder on a PC, one from OneDrive
  await t.run(() => new Promise((ok) => { const q = indexedDB.open('ish-pdf-markup'); q.onsuccess = () => { const x = q.result.transaction('projects', 'readwrite'), st = x.objectStore('projects'), g = st.getAll(); g.onsuccess = () => { for (const p of g.result) { if (p.name === 'Set 9.pdf') p.handle = { kind: 'file', name: p.name, deskPath: 'C:\\Users\\someone\\OneDrive\\Oak Street\\Drawings\\Set 9.pdf' }; if (p.name === 'Set 10.pdf') p.cloud = { where: 'SharePoint', id: 'x', driveId: 'y' }; if (p.pages === 5) { p.size = 38.4 * 1048576; p.markups = 1204; } st.put(p); } }; x.oncomplete = () => { q.result.close(); ok(); }; }; }));
  const was = await names(); await t.p.reload(); await t.p.waitForFunction(() => window.PE && PE.app); await t.wait(900);
  if (await t.run(() => document.querySelector('#drop-hint').hidden)) { await t.act('home'); await t.wait(400); }
  t.is(await names(), was, 'the order is remembered');
  if (process.env.SHOT) await t.p.screenshot({ path: `${process.env.SHOT}/r2-${t.kind}.png` });
  t.is(await t.run(() => Object.fromEntries([...document.querySelectorAll('.proj-row')].map((r) => [r.querySelector('button').title.slice(5, 11), r.querySelector('td.pl-where').textContent]))), Object.fromEntries(was.map((n) => [n.slice(0, 6), { 'Set 9.pdf': 'Oak Street › Drawings', 'Set 10.pdf': 'SharePoint' }[n] || 'This device'])), 'where each one is: its folder, or the shared drive');
  await press('.proj-row:last-child .proj-remove'); await t.wait(400); t.is(await names(), was.slice(0, 2), '× takes it off the list, and doesn\'t open it');
  await press('.proj-row:nth-child(2) .pl-name'); await t.p.waitForFunction((n) => PE.app.state.fileName === n && PE.app.state.pages.length && document.querySelector('#drop-hint').hidden, was[1]); t.ok(true, 'a tap on a line opens it');
});
