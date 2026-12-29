// kinds: pc ipad phone
// time: 90
// The Scheduling Studio (js/studio.js, js/studio-files.js): an Excel schedule brought in, access booked and moved with the reason why, the record of it, asking the super, and keeping it.
const { test } = require('./lib'), fs = require('fs'), path = require('path');
test(async (t) => {
  const { p } = t, $ = (q) => p.locator(q), press = async (q) => { await t.press($(q).first()); await t.wait(90); }, act = (k) => press(`#studio [data-sd="${k}"]`), text = (q) => t.run((q) => [...document.querySelectorAll(q)].map((e) => e.textContent.replace(/[\s\u00a0]+/g, ' ').trim()), q), job = () => t.run(() => PE.app.state.jobs[0]);
  const st = (b, n) => t.run(([b, n]) => { const j = PE.app.state.jobs[0], x = j.places.find((q) => q.n === n && j.buildings.find((y) => y.id === q.b).name === b); return x && PE.studio.stOf(x, j.phases[0].id); }, [b, n]), last = () => t.run(() => PE.app.state.jobs[0].log[PE.app.state.jobs[0].log.length - 1]);
  const cell = async (n) => { const id = await t.run((n) => [...document.querySelectorAll('.sd-cell')].find((c) => c.querySelector('b').textContent === n).dataset.sdP, n); await press(`.sd-cell[data-sd-p="${id}"]`); }, shot = async (n) => process.env.SHOT && (await t.wait(200), await p.screenshot({ path: `${process.env.SHOT}/studio-${t.kind}-${n}.png` }));
  const day = (d) => press(`[data-sd-cal="${d}"]`), pick = async (d, h) => { await day(d); await press(`[data-sd-pick="${d}|${h}"]`); };
  await p.clock.setFixedTime(new Date(2027, 1, 25, 10));
  await t.run(() => { PE.app.state.author = 'Sam'; });

  // an Excel schedule, with no drawing open: a file of its own
  await press('.drop-actions [data-action="studio"]');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), act('bring')]);
  await chooser.setFiles(path.join(__dirname, 'files/Window_Schedule.xlsx')); await p.waitForFunction(() => PE.app.state.doc && PE.app.state.jobs.length && document.querySelector('.sd-cell')); await t.wait(400);
  let j = await job();
  t.is([await t.run(() => PE.app.state.fileName), j.name, j.buildings.map((b) => b.name), j.places.length], ['Window Schedule.pdf', 'Window', ['34 Oak', '45 Oak'], 13], 'an Excel schedule brought in: its buildings and apartments, in a PDF of its own');
  t.is(j.days, [{ d: '2027-03-01', t: [['08:00', 1]] }, { d: '2027-03-02', t: [['08:00', 1], ['10:00', 1], ['12:00', 1]] }, { d: '2027-03-03', t: [['08:00', 2], ['10:00', 2], ['12:00', 2]] }], '... the days it has open, and how many at each time');
  t.is([await st('34 Oak', '1A'), await st('34 Oak', '1B'), await st('34 Oak', '2B'), await st('34 Oak', '2C'), await st('45 Oak', '1B')], [{ s: 'done' }, { s: 'sched', d: '2027-03-01', t: '08:00' }, { s: 'going' }, { s: 'problem' }, { s: 'sched', d: '2027-03-02', t: '09:00' }], '... what each color and date says');
  t.is(j.places.map((x) => [x.n, x.f, x.ph.join(), x.note]).filter((x) => /Doctor|1C|2A|2B|2C|Super|1B/.test(x[0])).map((x) => x.join('|')), ["Doctor's office|Ground||", '1B|1|212-555-0101|', '1C|1|212-555-0102,212-555-0103|', '2A|2|212-555-0104|', '2B|2||One window left to do', "2C|2|212-555-0105|Tenant doesn't want it", 'Supers Apt|Basement||', '1B|1||Call the day before', '2A|2||', '2B|2||'], '... floors, phones and notes');
  t.is([await text('.sd-blds b'), await text('.sd-fl')], [['34 Oak', '45 Oak'], ['Ground', 'Floor 1', 'Floor 2']], 'the board: a tab for each building, its floors from the lowest'); await shot('board');

  // booked, then moved: the reason is asked for, and kept
  await cell('1C'); await pick('2027-03-02', '10:00'); t.is(await st('34 Oak', '1C'), { s: '' }, 'a time picked isn’t kept till it’s saved'); await $('[data-sd-in="by"]').fill('Mr. Diaz'); await act('save');
  t.is([await st('34 Oak', '1C'), (({ a, z, who, why }) => [a, z.d, who, why])(await last())], [{ s: 'sched', d: '2027-03-02', t: '10:00', by: 'Mr. Diaz' }, [{ s: '' }, '2027-03-02', 'Sam', '']], 'access booked: on the board and in the record, with who gave it and who wrote it');
  await pick('2027-03-03', '12:00'); t.ok(await $('.sd-save [data-sd="save"]').isDisabled(), 'moved: it can’t be saved without the reason'); await shot('why'); await press('[data-sd-why="Tenant asked to change"]'); await $('[data-sd-in="note"]').fill('Works mornings'); await act('save');
  t.is((({ a, z, why, note }) => [a.d, z.d, why, note])(await last()), ['2027-03-02', '2027-03-03', 'Tenant asked to change', 'Works mornings'], '... with it: what it was, what it is, why, and the note');
  t.is(await t.run(() => document.querySelector('.sd-panel .sd-log').children.length), 2, '... both under the apartment');
  await press('[data-sd-s="problem"]'); await press('[data-sd-why="Other"]'); t.ok(await $('.sd-save [data-sd="save"]').isDisabled(), '“Other” needs its note'); await act('cancel');
  await press('[data-sd-s="done"]'); await act('save'); t.is((await st('34 Oak', '1C')).s, 'done', 'done: no reason needed'); const n = (await job()).log.length;
  await press('#toast button'); t.is([(await st('34 Oak', '1C')).s, (await job()).log.length], ['sched', n - 1], 'Undo takes a slip back, out of the record too'); await act('shut');

  // a box typed in, then another apartment tapped: both go in
  if (t.kind !== 'phone') { await cell('1A'); await $('[data-sd-in="phone"]').fill('212-555-0177'); await cell('2B'); t.is([(await job()).places.find((q) => q.n === '1A').ph, await t.see('.sd-panel header b')], [['212-555-0177'], '2B'], 'a phone typed in, then another apartment tapped: kept, and that one opens'); await act('shut'); }

  // several at once
  await press('.sd-blds button:nth-child(2)'); await act('many'); await cell('2A'); await cell('2B'); if (t.kind === 'phone') { t.is(await t.see('.sd-next b'), '2 selected', 'on a phone the board stays in sight while you pick them'); await shot('many'); await act('next'); } await pick('2027-03-03', '08:00'); await act('save');
  t.is([await st('45 Oak', '2A'), await st('45 Oak', '2B')], [{ s: 'sched', d: '2027-03-03', t: '08:00' }, { s: 'sched', d: '2027-03-03', t: '08:00' }], 'two apartments booked at once');
  // the days: one put on a time, and one moved
  await press('[data-sd-tab="days"]'); await shot('days'); await press('.sd-to .sd-chip:has-text("1A")'); await press('[data-sd-slot="2027-03-01|08:00"], [data-sd-slot="2027-03-02|10:00"]'); t.is((await st('45 Oak', '1A')).d, '2027-03-02', 'Days: tap an apartment, then an open time');
  if (t.kind === 'pc') { const a = await $('.sd-days .sd-chip:has-text("1A")').first().boundingBox(), b = await $('[data-sd-slot="2027-03-03|12:00"]').first().boundingBox(); await p.mouse.move(a.x + 20, a.y + 10); await p.mouse.down(); await p.mouse.move(b.x + 30, b.y + 12, { steps: 8 }); await p.mouse.up(); } else { await press('.sd-days .sd-chip:has-text("1A")'); await press('[data-sd-slot="2027-03-03|12:00"]'); }
  t.is((await st('45 Oak', '1A')).d, '2027-03-02', `${t.kind === 'pc' ? 'pulled' : 'moved'} to another day: it asks why first`); await press('[data-sd-cwhy="No one home"]'); await act('move'); t.is([(await st('45 Oak', '1A')).d, (await last()).why], ['2027-03-03', 'No one home'], '... and it’s there, with the reason');
  await press('[data-sd-tab="record"]'); await $('[data-sd-in="find"]').fill('no one'); t.is(await text('.sd-main .sd-log .sd-ep b'), ['1A'], 'Record: found by its reason'); await $('[data-sd-in="find"]').fill(''); await shot('record');
  t.ok(await t.run(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#studio button')].every((b) => { const r = b.getBoundingClientRect(); return !r.width || r.top < innerHeight || b.closest('[data-keep]'); })), 'nothing runs off the screen');

  // the super's asked
  await press('[data-sd-tab="board"]'); await act('building'); await $('[data-sd-in="bsuper"]').fill('Ana Ruiz'); await $('[data-sd-in="bphone"]').fill('212-555-0109'); await act('uncard');
  await act('ask'); t.is(await text('.sd-card .sd-why .on'), ['BA', 'Supers Apt'], 'Ask the super: the ones with no day yet'); const msg = await $('[data-sd-in="cmsg"]').inputValue();
  t.ok(/^Hi Ana, we need access at 45 Oak for window:\nBA, Supers Apt\n/.test(msg) && /Mon, Mar 1:/.test(msg) === false && /Tue, Mar 2: 8 AM, 10 AM, 12 PM/.test(msg) && /Wed, Mar 3: 10 AM\n/.test(msg), `... the message has them and the times still open`); await shot('ask');
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write']); await act('askcopy'); t.is([await t.run(() => navigator.clipboard.readText()), (await st('45 Oak', 'BA')).s, (await last()).note], [msg, 'asked', 'Asked Ana Ruiz'], '... copied, and they’re marked as asked');

  // open days, phases, places
  await act('open'); await $('[data-sd-in="cfrom"]').fill('2027-03-08'); await $('[data-sd-in="cto"]').fill('2027-03-14'); await act('opened'); t.is((await job()).days.map((q) => q.d).slice(3), ['2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12'], 'Open days: a week of them, less the weekend');
  await act('phases'); await act('hadd'); await act('uncard'); await press('.sd-phases button:nth-child(2)'); t.is(await text('.sd-k.s-none b'), ['6'], 'a second phase: a board of its own'); await press('.sd-phases button:nth-child(1)');
  await act('places'); await $('[data-sd-in="pb"]').fill('60 Elm'); await $('[data-sd-in="pf"]').fill('1-3'); await $('[data-sd-in="pl"]').fill('A-D'); await act('padd'); t.is([(await job()).places.length, await text('.sd-fl')], [25, ['Floor 1', 'Floor 2', 'Floor 3']], 'Add places: floors 1-3 by A-D');

  // printed, and as Excel, which it reads back the same
  const says = () => t.see('#studio [data-file]'), type = async (k, v) => { await $(`#studio [data-sd-in="${k}"]`).fill(v); await t.wait(90); };
  await act('print'); t.is(await says(), '2027.02.25 - Window Schedule', 'what the file’s called: its day, and what it’s for'); await type('jproj', 'Oak Homes'); await type('jname', 'window replacement'); t.is(await says(), '2027.02.25 - Oak Homes - Window Replacement Schedule', '... and its project, once it’s written in'); await shot('name');
  await $('#studio [data-sd-in="prb"]').selectOption({ label: '45 Oak' }); t.is(await says(), '2027.02.25 - Oak Homes - Window Replacement Schedule - 45 Oak', 'one building of it: named too'); await $('#studio [data-sd-in="prb"]').selectOption('');
  await act('printed'); await p.waitForSelector('#pp-pages canvas'); t.ok(/^4 pages/.test(await t.see('#pp-info')), `Print: a page for each building, and the days (${await t.see('#pp-info')})`); await shot('print');
  const pdf = await t.download(() => press('#pp-save')); await press('#pp-close'); t.is([pdf.name, await t.run(() => document.querySelector('#studio').hidden)], ['2027.02.25 - Oak Homes - Window Replacement Schedule.pdf', false], '... saved, and back to the studio'); t.is(await text('.sd-name b'), ['Oak Homes · window replacement'], 'its project and what it’s for, at the top');
  const x = await t.download(async () => { await act('excel'); await shot('excel'); await type('jproj', 'Oak Street Homes'); await act('make'); }), was = await job(), back = await t.run(async (b) => PE.studio.read(await PE.xlsx.read(new Uint8Array(b)), '2027.02.25 - Oak Street Homes - Window Replacement Schedule (1).xlsx', 'Sam'), [...x.bytes || x.data || x.buffer || fs.readFileSync(x.file)]);
  const flat = (q) => q.places.map((y) => [q.buildings.find((b) => b.id === y.b).name, y.n, y.f, y.ph, y.note, ...q.phases.slice(0, 1).map((h) => { const { by, ...z } = y.st[h.id] || { s: '' }; return z; })]);
  t.is([x.name, was.project], ['2027.02.25 - Oak Street Homes - Window Replacement Schedule.xlsx', 'Oak Street Homes'], 'Excel: named the same way, by the project typed just before'); t.is([flat(back.job), back.job.days, back.left, back.job.project, back.job.name], [flat(was), was.days, [], 'Oak Street Homes', 'Window Replacement'], 'brought back in, it’s the same, with its project');
  t.is(await t.run(() => [{ name: 'Schedule' }, { name: 'Window schedule' }, { name: 'Oak Homes - doors and frames', project: 'Oak Homes' }, { name: '45th floor doors', project: '45' }].map((q) => PE.studio.called(q))), ['Schedule', 'Window Schedule', 'Oak Homes - Doors and Frames Schedule', '45 - 45th Floor Doors Schedule'], 'nothing said twice in a name');
  const list = await t.run(async () => { const C = (header) => ({ header, width: 12 }), b = PE.xlsx.workbook([{ name: 'Sheet1', columns: ['Building', 'Apt', 'Status', 'Date', 'Time', 'Phone', 'Notes'].map(C), rows: [['60 Elm', '3F', 'Scheduled', '3/4/2027', '9:30 AM', '212-555-0106', 'Two windows'], ['60 Elm', '4F', 'Complete', '', '', '', ''], ['34 Oak', 'Lobby', '', '3/5/27', '1PM', '', '']] }]), r = PE.studio.read(await PE.xlsx.read(await b.arrayBuffer()), 'List.xlsx', ''); return r.job.places.map((q) => [r.job.buildings.find((y) => y.id === q.b).name, q.n, q.f, q.ph, q.note, q.st[r.job.phases[0].id]]); });
  t.is(list, [['60 Elm', '3F', '3', ['212-555-0106'], 'Two windows', { s: 'sched', d: '2027-03-04', t: '09:30' }], ['60 Elm', '4F', '4', [], '', { s: 'done' }], ['34 Oak', 'Lobby', 'Other', [], '', { s: 'sched', d: '2027-03-05', t: '13:00' }]], 'a plain list with headings is read too');

  // kept in the PDF; not in a flattened copy; opened, it's the studio that comes up
  await p.keyboard.press('Escape'); t.ok(await t.run(() => document.querySelector('#studio').hidden), 'Escape closes it');
  const kept = await t.run(async () => { const has = async (b) => { const d = await PDFLib.PDFDocument.load(b); return !!d.getInfoDict().get(PDFLib.PDFName.of('IshStudio')); }, b = await PE.app.buildPdf(), flat = await PE.pdfio.flatten(b.bytes || b, [], PE.app.state.pages.map((q) => q.vp), () => null, {}); window.KEPT = b.bytes || b; return [await has(window.KEPT), await has(flat)]; });
  t.is(kept, [true, false], 'saved in the PDF; a flattened copy, to send, hasn’t the phone numbers in it');
  const log = was.log.length; await t.run(() => PE.app.openBytes(KEPT, 'Other device.pdf')); await p.waitForFunction(() => !document.querySelector('#studio').hidden); j = await job(); t.is([j.log.length, j.places.length, j.buildings[1].super], [log, 25, 'Ana Ruiz'], 'opened on another device: the studio comes up, with all of it');

  // changed on two devices
  const both = await t.run(() => {
    const base = { annots: [], jobs: PE.app.state.jobs, tiers: [], scales: { pages: {} } }, of = (f) => { const w = JSON.parse(JSON.stringify(base)); f(w.jobs[0]); return w; }, h = base.jobs[0].phases[0].id, id = (n) => base.jobs[0].places.findIndex((q) => q.n === n), put = (j, n, z, g) => { j.places[id(n)].st[h] = z; j.log.push({ id: g, at: '2027-02-26T12:00:00Z', who: g, a: {}, z }); };
    const r = PE.merge.run(base, of((j) => { put(j, '1A', { s: 'going', d: '2027-03-08', t: '08:00' }, 'm1'); put(j, '1B', { s: 'sched', d: '2027-03-09', t: '08:00' }, 'm2'); }), of((j) => { put(j, '2A', { s: 'done' }, 't1'); put(j, '1B', { s: 'sched', d: '2027-03-10', t: '12:00' }, 't2'); }), { live: false }), q = r.jobs[0], s = (n) => q.places[id(n)].st[h];
    return { a: s('1A').s, b: s('2A').s, c: s('1B'), log: q.log.slice(-4).map((g) => g.id).sort(), n: r.clashes.length, path: r.clashes[0] && r.clashes[0].path.slice(-2)[0], theirs: r.clashes[0] && r.clashes[0].theirs, says: Object.values(PE.app.clashSays(r.clashes[0])).slice(0, 4).map((q) => q.replace(/\u00a0/g, ' ')) };
  });
  t.is(both, { a: 'going', b: 'done', c: { s: 'sched', d: '2027-03-09', t: '08:00' }, log: ['m1', 'm2', 't1', 't2'], n: 1, path: 'st', theirs: { s: 'sched', d: '2027-03-10', t: '12:00' }, says: ['1B, 34 Oak', 'When it’s scheduled', 'Scheduled, Tue, Mar 9 · 8 AM', 'Scheduled, Wed, Mar 10 · 12 PM'] }, 'changed on the tablet and the PC: both kept; the same apartment on two days is asked about, its day and time together');

  // with a drawing open: from its spaces, and kept with it
  await p.keyboard.press('Escape'); await t.run(async () => { await T.open([{ no: 'A-101.00', title: 'First Floor' }]); const S = PE.app.state; S.spaceTiers = ['Building', 'Floor', 'Address', 'Apartment', 'Room']; T.space('b', 0, 'Building A', 0, [10, 10, 700, 500]); T.space('f', 0, '1st Floor', 1, [15, 15, 680, 480]); T.space('ad', 0, '51 Oak', 2, [20, 20, 600, 400]); T.space('a1', 0, 'Apt 1A', 3, [30, 30, 100, 100]); T.space('a2', 0, '1B', 3, [150, 30, 100, 100]); T.space('r', 0, 'Kitchen', 4, [40, 40, 30, 30]); PE.app.changed(); });
  await t.act('studio'); await p.waitForSelector('.sd-cell'); j = await job(); t.is([await t.run(() => PE.app.state.fileName.startsWith('Set')), j.buildings.map((b) => b.name), j.places.map((q) => [q.n, q.f])], [true, ['51 Oak'], [['1A', '1'], ['1B', '1']]], 'on a drawing: its apartments, by address and floor, kept with it');
  await cell('1B'); await act('show'); t.is([await t.run(() => document.querySelector('#studio').hidden), await t.run(() => PE.app.state.sel)], [true, 'a2'], '... and one of them shown on it');
  // each tab its own: the schedule's file brings the studio up
  const tab = async (q) => { await t.run((q) => { const l = PE.app.tabs.list(); return PE.app.tabs.show(l.findIndex((x) => x.name.includes(q))); }, q); await t.wait(500); return t.run(() => [document.querySelector('#studio').hidden, PE.app.state.jobs.map((q) => q.places.length)]); };
  await t.run(() => PE.app.openFile(new File([KEPT], 'Other device.pdf', { type: 'application/pdf' }))); await p.waitForFunction(() => PE.app.state.fileName === 'Other device.pdf' && !document.querySelector('#studio').hidden); t.is(await tab('Set'), [true, [2]], 'another tab: the drawing’s own schedule, and the studio put away');
  t.is([await tab('Other'), await tab('Set')], [[false, [25]], [true, [2]]], 'the schedule’s tab brings the studio up; the drawing’s has its own');
  if (t.kind === 'pc') { await t.act('studio'); await cell('1A'); await press('[data-sd-s="done"]'); await act('save'); await p.keyboard.press('Control+z'); t.is(await t.run(() => PE.studio.stOf(PE.app.state.jobs[0].places[0], PE.app.state.jobs[0].phases[0].id).s), '', 'Ctrl+Z takes it back'); }

  // the same file on another device, saved there while the studio is open here
  if (t.kind !== 'pc') return;
  await t.run(async () => {
    const dir = await navigator.storage.getDirectory(), h = window.H = await dir.getFileHandle('Shared.pdf', { create: true }), put = async (b) => { const w = await h.createWritable(); await w.write(b); await w.close(); };
    const info = async () => { const d = await PDFLib.PDFDocument.load(await (await h.getFile()).arrayBuffer(), { updateMetadata: false }), k = PDFLib.PDFName.of('IshStudio'); return { d, k, s: JSON.parse(d.getInfoDict().get(k).decodeText()) }; };
    window.ON = async () => (await info()).s.list[0]; // what's in the file
    window.THERE = async (n, z) => { const { d, k, s } = await info(), j = s.list[0], q = j.places.find((x) => x.n === n), ph = j.phases[0].id, at = new Date().toISOString(); j.log.push({ id: `there${n}`, at, who: 'Pat', p: q.id, ph, a: q.st[ph] || { s: '' }, z, why: 'Super asked', note: '' }); q.st[ph] = z; s.when = new Date(Date.now() + 1000).toISOString(); d.getInfoDict().set(k, PDFLib.PDFHexString.fromText(JSON.stringify(s))); await put(await d.save()); };
    const own = await PDFLib.PDFDocument.load(KEPT); own.setTitle('Shared'); await put(await own.save()); PE.app.setAuto(true); await PE.app.openFile(await h.getFile(), h);
  });
  await p.waitForFunction(() => PE.app.state.fileName === 'Shared.pdf' && !document.querySelector('#studio').hidden); await t.wait(600); await p.clock.setSystemTime(new Date(2027, 1, 25, 11));
  await cell('2C'); await t.run(() => THERE('1C', { s: 'going' })); await t.run(() => PE.app.lookForNewer()); await p.waitForFunction(() => PE.app.state.jobs[0].log.some((g) => g.id === 'there1C') && !document.querySelector('#studio').inert, null, { timeout: 15000 });
  t.is([await t.run(() => document.querySelector('#studio').hidden), (await st('34 Oak', '1C')).s, await text('.sd-cell.s-going b'), await t.see('.sd-panel header b')], [false, 'going', ['1C', '2B'], '2C'], 'changed on the tablet with the studio open on the PC: it shows here, the studio where it was');
  await press('[data-sd-s="done"]'); t.ok(await t.run(() => !!document.querySelector('.sd-panel [data-sd="save"]')), '(half done: nothing comes in)'); await t.run(() => THERE('2A', { s: 'done' })); await act('save');
  for (let i = 0; i < 50 && !(await t.run(async () => { const j = PE.app.state.jobs[0]; if (!j.log.some((g) => g.id === 'there2A') || PE.app.state.dirty) return false; const f = await ON(); return f.log.some((g) => g.id === 'there2A') && f.log.length === j.log.length; })); i++) await t.wait(500);
  t.is([(await st('34 Oak', '2C')).s, (await st('34 Oak', '2A')).s, await t.run(async () => { const j = await ON(); return ['2C', '2A'].map((n) => j.places.find((q) => q.n === n).st[j.phases[0].id].s); }), await t.run(() => document.querySelector('#studio').hidden), await t.run(() => document.querySelector('#dlg').open)], ['done', 'done', ['done', 'done'], false, false], 'changed on both: together here and in the file, with nothing to ask and the studio still up');
});
