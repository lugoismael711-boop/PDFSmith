// kinds: pc ipad phone
// time: 60
// The Scheduling Studio's calendar (a day, several days, the open days and who's there) and its checklist (js/studio-scopes.js): the Completion matrix's items in each apartment by trade, done and approved, kept, printed, in Excel and put together from two devices.
const { test } = require('./lib'), fs = require('fs');
test(async (t) => {
  const { p } = t, $ = (q) => p.locator(q), press = async (q) => { await t.press($(q).first()); await t.wait(90); }, act = (k) => press(`#studio [data-sd="${k}"]`), text = (q) => t.run((q) => [...document.querySelectorAll(q)].map((e) => e.textContent.replace(/[\s\u00a0]+/g, ' ').trim()), q), job = () => t.run(() => PE.app.state.jobs[0]);
  const place = async (n) => (await job()).places.find((q) => q.n === n), last = async (k = 1) => { const l = (await job()).log; return l[l.length - k]; }, cell = async (n) => { const id = (await place(n)).id; await press(`.sd-cell[data-sd-p="${id}"]`); }, shot = async (n) => process.env.SHOT && (await t.wait(200), await p.screenshot({ path: `${process.env.SHOT}/scopes-${t.kind}-${n}.png` }));
  const st = async (n) => { const j = await job(), q = j.places.find((x) => x.n === n); return q.st[j.phases[0].id] || { s: '' }; }, day = (d) => press(`[data-sd-cal="${d}"]`), box = (k, name) => `.sd-ck.${k}[aria-label="${name}: ${k === 'ok' ? 'approved' : 'done'}"]`, tick = (k, name) => press(box(k, name)), is = (k, name) => $(box(k, name)).getAttribute('aria-checked');
  const shut = async () => { if (await $('.sd-panel').count()) await act('shut'); };
  await p.clock.setFixedTime(new Date(2027, 1, 15, 10));
  // two apartments: 1A with four windows in its rooms (the old ones to come out first) and two lights, 1B with a window; a window in the hall
  await t.run(async () => {
    await T.open([{ no: 'A-101.00', title: 'First Floor' }]); const S = PE.app.state; S.author = 'Sam'; S.spaceTiers = ['Building', 'Floor', 'Address', 'Apartment', 'Room']; S.trades = ['Windows', 'Light fixtures'];
    T.space('b', 0, 'Building A', 0, [10, 10, 700, 500]); T.space('f', 0, '1st Floor', 1, [15, 15, 680, 480]); T.space('ad', 0, '51 Oak', 2, [20, 20, 660, 460]); T.space('a1', 0, 'Apt 1A', 3, [30, 30, 200, 200]); T.space('a2', 0, '1B', 3, [260, 30, 200, 200]); T.space('k', 0, 'Kitchen', 4, [40, 40, 80, 80]); T.space('bd', 0, 'Bedroom', 4, [130, 40, 80, 80]);
    const win = (id, x, y, more) => T.mark(id, 0, 'count', [[x, y]], { subject: 'Type A', forTrade: 'Windows', ...more });
    win('w1', 50, 60, { demo: 1 }); win('w2', 100, 60, { demo: 1 }); win('w3', 140, 60, { demo: 1 }); win('w4', 190, 60, { demo: 1 }); win('w5', 300, 60); win('w6', 500, 60);
    T.mark('l1', 0, 'count', [[60, 100], [150, 100]], { subject: 'L1', forTrade: 'Light fixtures' }); PE.app.changed();
  });
  await t.act('studio'); await p.waitForSelector('.sd-cell');

  // the calendar
  await cell('1A'); t.is([await t.see('.sd-calh b'), await t.see('.sd-mo .now')], ['February 2027', '15'], 'the apartment opens on a calendar, on this month'); await shot('month');
  await press('[data-sd-mon="1"]'); t.is(await t.see('.sd-calh b'), 'March 2027', 'the month after'); await day('2027-03-09'); await press('[data-sd-pick="2027-03-09|09:00"]'); t.is([await t.see('.sd-panel [data-part="when"] h4'), await t.see('.sd-st .on')], ['Tue, Mar 9 · 9 AM Take it off', 'Scheduled'], 'a day tapped, then a time: scheduled'); await act('save');
  t.is(await st('1A'), { s: 'sched', d: '2027-03-09', t: '09:00' }, '... and saved'); t.is([await t.see('.sd-calh b'), await t.see('.sd-mo .on')], ['March 2027', '9'], '... the calendar on its month');
  await shut(); await cell('1B'); await press('[data-sd-mon="1"]'); t.is(await t.see('[data-sd-cal="2027-03-09"] i'), '1', 'another apartment: it shows someone’s there that day'); await act('span'); await day('2027-03-08'); await day('2027-03-10'); t.is([await t.run(() => document.querySelectorAll('.sd-mo .in').length), await t.see('.sd-panel [data-part="when"] h4')], [3, 'Mon, Mar 8 – Wed, Mar 10 Take it off'], 'Several days: the first, then the last');
  await press('[data-sd-pick="2027-03-08|08:00"]'); await shot('span'); await act('save'); t.is(await st('1B'), { s: 'sched', d: '2027-03-08', t: '08:00', e: '2027-03-10' }, '... kept, with the time'); await shut();
  await act('open'); await $('[data-sd-in="cfrom"]').fill('2027-02-16'); await $('[data-sd-in="cto"]').fill('2027-02-17'); await act('opened'); await cell('1A'); await press('[data-sd-mon="-1"]'); t.is(await text('.sd-mo .open'), ['16', '17'], 'the open days stand out');
  await day('2027-02-16'); t.is(await text('.sd-pick button'), ['Any time', '8 AM', '10 AM', '12 PM'], '... with their own times'); await act('cancel');

  // the checklist: the matrix's items, by trade
  await press('[data-sd-side="check"]'); await shot('list');
  t.is([await text('.sd-ckt b'), await text('.sd-ckr:not(.sd-ckt) > div > span')], [['Windows', 'Light fixtures'], ['Type A Demo', 'Type A New', 'L1']], 'Checklist: what the Completion tracker has in this apartment, by trade, the old ones out and the new ones in');
  await tick('done', 'Type A (demo)'); t.is([await is('done', 'Type A (demo)'), await is('done', 'Type A'), await is('done', 'All of Windows'), await t.run(() => PE.app.trackItems().filter((i) => i.old && i.done).length)], ['true', 'false', 'mixed', 4], 'ticked done: all four are, on the drawing and in the tracker');
  t.is((({ text, who }) => [text, who])(await last()), ['Windows: Type A (demo) done', 'Sam'], '... and in the record'); await press('#toast button'); t.is([await is('done', 'Type A (demo)'), await t.run(() => PE.app.trackItems().filter((i) => i.old && i.done).length), (await last()).text], ['false', 0, 'Opened 2 days, Tue, Feb 16 to Wed, Feb 17'], 'Undo takes it back, in all three');
  await t.run(() => { PE.app.setDone(PE.app.trackItems().filter((i) => i.a.id === 'w1' && !i.old), true); }); await shut(); await cell('1A'); t.is([await is('done', 'Type A'), (await text('.sd-ckr small')).filter((q) => /of/.test(q))], ['mixed', ['1 of 4 done', '1 of 4 done', '0 of 2 done']], 'one of them ticked in the tracker: it shows here');
  await tick('done', 'All of Windows'); t.is([await is('done', 'Type A'), await is('done', 'Type A (demo)'), await t.run(() => ['w1', 'w4', 'w5', 'w6'].map((i) => T.get(i).status || ''))], ['true', 'true', ['Completed', 'Completed', '', '']], 'a whole trade at once; the other apartment’s and the hall’s aren’t touched');

  // approved: by whom, when, and taken back with its reason
  await $('[data-sd-in="okby"]').fill('Ana Ruiz'); await tick('ok', 'All of Windows'); let a = await place('1A'); t.is([Object.keys(a.sc).sort(), a.sc['windows¦type a'].ok.by, (await last()).text], [['windows¦type a', 'windows¦type a|demo'], 'Ana Ruiz', 'Windows: Type A (demo), Type A approved by Ana Ruiz'], 'approved, with who approved it and when'); await shot('approved');
  await tick('ok', 'Type A'); t.ok(await $('#studio [data-sd="unok"]').isDisabled(), 'taken back: it asks why first'); await shot('unok'); await press('[data-sd-cwhy="Has to be redone"]'); await act('unok'); t.is([await is('ok', 'Type A'), (({ text, why }) => [text, why])(await last())], ['false', ['Windows: Type A no longer approved', 'Has to be redone']], '... and keeps it');
  await tick('ok', 'Type A');

  // a scope of your own, in every apartment or only this one
  await act('scope'); await $('[data-sd-in="scn"]').fill('Caulking, Blinds'); await $('[data-sd-in="sct"]').fill('Windows'); await shot('add'); await act('scadd'); await act('scope'); await $('[data-sd-in="scn"]').fill('Plaster patch'); await press('[data-sd-sca=""]'); await act('scadd');
  t.is(await text('.sd-ckr:not(.sd-ckt) > div > span'), ['Type A Demo', 'Type A New', 'Caulking', 'Blinds', 'L1', 'Plaster patch'], 'scopes added by hand, with their trade'); await tick('done', 'Caulking'); t.is([(await place('1A')).sc['windows¦caulking'].done.by, await is('done', 'Caulking')], ['Sam', 'true'], '... ticked the same way'); await shut();
  // the board: each trade, how far along; and one trade alone
  t.is(await t.run(() => [...document.querySelectorAll('.sd-cell')].map((c) => [...c.querySelectorAll('.sd-pl i')].map((i) => i.textContent))), [['Windows9/10', 'Light fixtures0/2', 'No trade0/1'], ['Windows0/3']], 'the board says how far along each trade is'); await shot('board');
  await $('[data-sd-in="tr"]').selectOption('Light fixtures'); await t.wait(120); t.is([await text('.sd-trs > span'), await t.run(() => [...document.querySelectorAll('.sd-cell')].map((c) => c.classList.contains('off'))), await text('.sd-pl i')], [['Done in 0 of 1, approved in 0'], [false, true], ['L10/2']], 'one trade alone: where it is, and how far'); await $('[data-sd-in="tr"]').selectOption(''); await t.wait(120);
  // several apartments at once
  await act('many'); await cell('1A'); await cell('1B'); if (t.kind === 'phone') await act('next'); t.is([await is('done', 'Blinds'), await is('done', 'Caulking'), await is('done', 'Type A')], ['false', 'mixed', 'mixed'], 'several apartments: what’s done in some of them'); await shot('several'); await tick('done', 'Caulking'); t.is([!!(await place('1B')).sc['windows¦caulking'].done, (await job()).log.filter((g) => /Caulking done/.test(g.text)).map((g) => g.p)], [true, [(await place('1A')).id, (await place('1B')).id]], '... ticked in the ones it isn’t done in'); if (t.kind === 'phone') { await act('shut'); await act('many'); } else await act('shut');

  // everything done: complete, in one tap
  await cell('1B'); await tick('done', 'All of Windows'); await act('ready'); t.is([(await st('1B')).s, await t.run(() => T.get('w5').status)], ['done', 'Completed'], 'everything ticked: marked complete in one tap'); await shut();

  // in Excel (and read back), and printed
  const x = await t.download(async () => { await act('excel'); await act('make'); }), was = await job(), back = await t.run(async (b) => { const w = await PE.xlsx.read(new Uint8Array(b)), s = w.find((q) => q.name === 'Checklist'), j = PE.studio.read(w, 'x.xlsx', '').job; return { top: s.rows[0].map((c) => c.v), row: s.rows[1].map((c) => c.v).slice(0, 8), n: s.rows.length, places: j.places.map((q) => [q.n, Object.keys(q.sc || {}).sort(), ((q.sc || {})['windows¦type a|demo'] || { ok: {} }).ok]), scopes: j.scopes.map((q) => [q.id, q.in ? 1 : 0]) }; }, [...x.bytes || fs.readFileSync(x.file)]);
  t.is([back.top.slice(0, 8), back.row, back.n], [['Building', 'Floor', 'Apartment', 'Trade', 'Scope', 'Demo / New', 'Items', 'Done'], ['51 Oak', '1', '1A', 'Windows', 'Type A', 'Demo', 4, 4], 10], 'Excel: a tab with the checklist');
  t.is([back.places.map((q) => [q[0], q[1].length]), back.places[0][2].by, back.scopes.length], [[['1A', 3], ['1B', 3]], 'Ana Ruiz', 6], '... read back with what was done and approved');
  await act('print'); await press('.sd-check:has([data-k="board"])'); await press('.sd-check:has([data-k="days"])'); await press('.sd-check:has([data-k="checks"])'); await act('printed'); await p.waitForSelector('#pp-pages canvas'); await shot('print'); const pdf = await t.download(() => press('#pp-save')), says = await t.words([...pdf.bytes || fs.readFileSync(pdf.file)]); await press('#pp-close'); t.ok(/Checklist/.test(says) && /Ana Ruiz/.test(says) && /Caulking/.test(says), 'Print: the checklist, with who approved');

  // kept in the PDF; ticked on two devices
  const kept = await t.run(async () => { const b = await PE.app.buildPdf(); window.KEPT = b.bytes || b; const d = await PDFLib.PDFDocument.load(KEPT); return JSON.parse(d.getInfoDict().get(PDFLib.PDFName.of('IshStudio')).decodeText()).list[0]; }); t.is([kept.places[0].sc, kept.scopes, kept.okBy], [was.places[0].sc, was.scopes, 'Ana Ruiz'], 'kept in the PDF');
  t.is(await t.run(() => { const base = { annots: [], jobs: PE.app.state.jobs, tiers: [], scales: { pages: {} } }, of = (f) => { const w = JSON.parse(JSON.stringify(base)); f(w.jobs[0]); return w; }, T1 = { at: '2027-02-15T12:00:00Z', by: 'x' }, T2 = { at: '2027-02-15T13:00:00Z', by: 'y' };
    const r = PE.merge.run(base, of((j) => { j.places[0].sc['windows¦blinds'] = { done: T1, n: 'Blinds', tr: 'Windows' }; j.places[1].sc['windows¦blinds'] = { ok: T1, n: 'Blinds', tr: 'Windows' }; j.scopes.push({ id: 'a', name: 'a', trade: '' }); }), of((j) => { j.places[0].sc['windows¦blinds'] = { done: T2, ok: T2, n: 'Blinds', tr: 'Windows' }; j.scopes.push({ id: 'b', name: 'b', trade: '' }); }), { live: false }), q = r.jobs[0]; return [r.clashes.length, q.places[0].sc['windows¦blinds'].ok.by, q.places[0].sc['windows¦blinds'].done.by, !!q.places[1].sc['windows¦blinds'].ok, q.scopes.slice(-2).map((x) => x.id).sort()]; }), [0, 'y', 'x', true, ['a', 'b']], 'ticked on the tablet and the PC: both kept, nothing to ask');
  // off to the tracker, at that apartment
  await cell('1A'); await act('tracker'); t.is([await t.run(() => document.querySelector('#studio').hidden), await t.run(() => document.querySelector('#completion').hidden), /1A/.test(await t.see('#completion'))], [true, false, true], 'the apartment opened in the Completion tracker'); await shot('tracker'); await p.keyboard.press('Escape');

  // none open: a project typed for a new schedule is kept; its checklist is its own
  await t.run(() => { document.querySelector('#completion').hidden = true; }); await t.act('studio'); await press('#studio [data-sd="jobs"]'); await act('newjob'); await act('fresh'); await $('[data-sd-in="pp"]').fill('Oak Homes'); await $('[data-sd-in="pj"]').fill('Window replacement'); await $('[data-sd-in="pb"]').fill('60 Elm'); await $('[data-sd-in="pf"]').fill('1-2'); await $('[data-sd-in="pl"]').fill('A-B'); await act('padd');
  t.is(await t.run(() => { const j = PE.app.state.jobs[1]; return [j.project, j.name, j.places.length]; }), ['Oak Homes', 'Window replacement', 4], 'a new schedule: its project is kept');
  t.ok(await t.run(() => document.documentElement.scrollWidth <= innerWidth + 1), 'nothing runs off the screen');
});
