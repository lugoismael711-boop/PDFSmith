// kinds: pc ipad phone
// time: 90
// The Subcontractor Studio (js/subs.js): its own PDF started from a drawing, a sub with its schedule, scope and SOV, a req checked against what the Completion tracker shows is done, paid, and the owner's G703 made from it.
const { test } = require('./lib'), fs = require('fs');
test(async (t) => {
  const { p } = t, $ = (q) => p.locator(q), press = async (q) => { await t.press($(q).first()); await t.wait(90); }, sb = (k, i, j) => press(`#subs [data-sb="${k}"]${i != null ? `[data-i="${i}"]` : ''}${j != null ? `[data-j="${j}"]` : ''}`);
  const text = (q) => t.run((q) => [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length).map((e) => e.textContent.replace(/\s+/g, ' ').trim()), q), team = () => t.run(() => JSON.parse(JSON.stringify(PE.app.state.team)));
  const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/subs-${t.kind}-${n}.png` }); }, ok = async () => { await press('#dlg-ok'); await t.wait(150); }, put = async (o) => { for (const [k, v] of Object.entries(o)) await $(`#dlg-body [name="${k}"]`).fill(v); };
  const type = async (k, id, v) => { const e = $(`#subs [data-sb-in="${k}"][data-i="${id}"]`).first(); await e.fill(v); await e.blur(); await t.wait(90); };
  await p.clock.setFixedTime(new Date(2027, 0, 12, 10));
  // a floor with four apartments: their windows on the schedule (type A in each room, a type B), some done; two lights with no schedule
  await t.run(async () => {
    await T.open([{ no: 'A-101.00', title: 'First Floor' }, { no: 'A-601.00', title: 'Schedules' }], '34 Oak.pdf'); const S = PE.app.state; S.author = 'Sam'; S.spaceTiers = ['Building', 'Floor', 'Apartment', 'Room']; S.trades = ['Windows', 'Electrical']; S.conFor = { windows: 'Ace Windows' };
    S.schedules = [{ id: 'ws', kind: 'window', name: 'WINDOW SCHEDULE', cols: ['TYPE', 'SIZE'], rows: [['A', '3 x 5'], ['B', '2 x 3']], key: 0, scope: 'all', disc: '', pages: [], parts: [{ page: 1, box: [50, 50, 300, 200] }], notes: [], demo: true }];
    T.space('b', 0, 'Building A', 0, [10, 10, 700, 560]); T.space('f', 0, '1st Floor', 1, [15, 15, 680, 540]);
    ['1A', '1B', '1C', '1D'].forEach((n, i) => { const x = 30 + (i % 2) * 330, y = 30 + (i >> 1) * 260; T.space('ap' + i, 0, n, 2, [x, y, 300, 240]); [0, 1, 2].forEach((k) => T.mark(`a${i}${k}`, 0, 'count', [[x + 40 + k * 60, y + 60]], { subject: 'Type A', forTrade: 'Windows', demo: 1, fromSched: { id: 'ws', key: 'A' } })); T.mark(`b${i}`, 0, 'count', [[x + 40, y + 160]], { subject: 'Type B', forTrade: 'Windows', fromSched: { id: 'ws', key: 'B' } }); });
    T.mark('l1', 0, 'count', [[60, 200], [120, 200]], { subject: 'Light', forTrade: 'Electrical' }); PE.app.changed();
    const its = PE.app.trackItems(); PE.app.setDone(its.filter((x) => x.old && /^a[012]/.test(x.a.id)), true); PE.app.setDone(its.filter((x) => !x.old && /^a[01]|^b0/.test(x.a.id)), true);
  });

  await t.act('subs'); await t.wait(200); await shot('0-start'); t.ok(/Start the team for 34 Oak/.test(await t.see('#subs')), 'from a drawing with no team yet: start one for it');
  await sb('start'); await put({ owner: 'Oak Owners LLC, 1 Main St' }); await ok(); await p.waitForSelector('.sb-cards'); await t.wait(400); await shot('1-team');
  // the team: a sub for a trade on the drawings, the contractor named there already
  t.is([await t.run(() => PE.app.state.fileName), await text('.sb-card b:first-child'), (await team()).src[0].items.map((x) => [x.name, x.work, x.n, x.done])], ['34 Oak - Subcontractors.pdf', ['Windows', 'Electrical'], [['Type A', 'Demo', 12, 9], ['Type A', 'New', 12, 6], ['Type B', '', 4, 1], ['Light', '', 2, 0]]], 'a PDF of its own, with the trades on the drawing and what’s done on it');
  await sb('add', 'Windows'); t.is(await $('#dlg [name="name"]').inputValue(), 'Ace Windows', 'the contractor you have for that trade is filled in'); await put({ who: 'Ana Ruiz', phone: '555 0101', email: 'ana@example.com', signed: '$100,000', ret: '10', ins: '2027-12-31' }); await ok();
  const S1 = (await team()).subs[0].id; t.is((({ name, trade, csi, signed, ret }) => [name, trade, csi, signed, ret])((await team()).subs[0]), ['Ace Windows', 'Windows', '08 50 00', 100000, 10], '... with its section number and its contract');
  await sb('back'); await sb('add', 'Electrical'); await put({ name: 'Ace Electric', signed: '20000' }); await ok(); await sb('back'); await shot('2-subs');
  // their schedules
  await sb('tab', 'sched'); await shot('3-sched'); const duty = async (k, v) => { await $(`select[data-j="${k}"]`).first().selectOption(v); await t.wait(120); };
  await duty('f', S1); t.is((({ n, f, i, r }) => ({ n, f, i, r }))((await team()).duty.ws), { n: 'WINDOW SCHEDULE', f: S1, i: S1, r: '' }, 'who furnishes it installs it too, unless you say'); await duty('r', S1);
  await sb('tab', 'team'); t.ok(/Every schedule on the drawings has someone/.test(await t.see('.sb-gap')), 'nothing left without anyone'); await shot('4-team');
  // the scope
  await sb('sub', S1); await sb('fromdwg'); t.is((await team()).subs[0].scope.map((h) => [h.t, h.items.map((q) => q.t)]), [['WINDOWS', ['Remove and dispose of the existing windows per the WINDOW SCHEDULE (A-601.00).', 'Furnish and install all windows per the WINDOW SCHEDULE (A-601.00), including but not limited to -', 'Window A, where shown', 'Window B, where shown']]], 'a scope written from their schedules');
  await press('.sb-yn button'); t.is((await team()).subs[0].scope[0].items[0].yn, 'Y', 'marked included'); await shot('5-scope');
  // the SOV
  await sb('page', 'sov'); await sb('fromsched'); let L = (await team()).subs[0].lines; t.is(L.map((x) => [x.t, x.tie || '']), [['Remove old windows', ['windows¦type a|demo']], ['Window A, furnish', ''], ['Window A, install', ['windows¦type a']], ['Window B, furnish', ''], ['Window B, install', ['windows¦type b']]], 'a line for each thing they remove, furnish and install, tied to what the tracker counts');
  const V = [12000, 50000, 24000, 9000, 4000]; for (const [i, v] of V.entries()) await type('sovv', L[i].id, String(v)); await shot('6-sov'); t.ok(/\$1,000 less than the contract/.test(await t.see('.sb-sums')), 'the lines don’t add up to the contract: said'); await type('sovv', L[4].id, '5,000'); t.ok(/add up to the contract/.test(await t.see('.sb-sums .fine')), '... and once they do');

  // their req, typed in: what they ask for against what's done
  await sb('page', 'req'); await sb('came'); await type('ask', L[0].id, '9000'); await type('ask', L[1].id, '30,000'); await type('ask', L[2].id, '16,000'); await shot('7-req');
  t.ok(/One line bills for more than is done/.test(await t.see('.sb-warn')), 'over what’s done: said'); t.is(await $(`[data-sb-in="give"][data-i="${L[2].id}"]`).inputValue(), '12,000', '... and what’s done is what’s approved (6 of 12)'); await sb('count', L[2].id); t.is(await text('.where div button'), ['Apt 1A3 of 3', 'Apt 1B3 of 3', 'Apt 1C0 of 3', 'Apt 1D0 of 3'], 'where it stands, apartment by apartment'); await shot('8-count');
  t.is(await text('.sb-box .big b, .sb-box .sub2 b'), ['$45,900', '$49,500'], 'to pay, less 10% retainage; and what they asked for'); await sb('paper', 'req'); await sb('approve'); t.is((({ s, due, held, by }) => [s, due, held, by])((await team()).subs[0].reqs[0]), ['ok', 45900, 5100, '2027-02-28'], 'approved: kept as it is'); await shot('9-approved');
  await sb('back'); await sb('tab', 'pay'); await shot('10-pay'); t.ok(/Missing: Lien waiver/.test(await t.see('#subs table')), 'the pay list says what’s missing'); await sb('paid', S1); await put({ how: 'Check 1042' }); await ok(); t.is((await team()).subs[0].reqs[0].paid, { d: '2027-01-12', how: 'Check 1042' }, 'paid, with its check');

  // our own G703
  await sb('tab', 'ours'); await sb('fromsubs'); let own = (await team()).own; t.is(own.map((x) => [x.t, x.v, x.from.length]), [['Windows', 100000, 5]], 'our lines from the subs'); await type('ownv', own[0].id, '120000'); await sb('own', 'src'); await shot('11-src');
  await sb('own', 'form'); await p.waitForSelector('.sb-paper canvas'); await t.wait(500); await shot('12-form');
  t.is(await text('.sb-tile b'), ['$120,000', '51%', '$58,140', 'Ready'], 'what to bill the owner: the same share of our own value, less our 5%');

  // the next month: a change order that takes money off, and asking for a req
  await sb('tab', 'team'); await sb('sub', S1); await sb('page', 'sov'); await sb('addco'); await put({ t: 'CO 1: No window at stair', v: '-500' }); await ok(); t.is([(await team()).subs[0].lines[5].v, /-\$500/.test(await t.see('.sb-sums')), /\$99,500/.test(await t.see('.sb-sums'))], [-500, true, true], 'a change order: the contract to date follows');
  await sb('page', 'req'); t.is(await text('.sb-hist > button'), ['Req 1Paid', 'Req 2Next'], 'the one that’s paid, and the next'); await sb('req', 'new'); t.ok(/Req 2 isn’t in yet/.test(await t.see('.sb-none')), '... not in yet'); await sb('askfor', S1); t.ok(/^Hi Ana, please send Req 2 for 34 Oak/.test(await $('#dlg-body [name="m"]').inputValue()), 'a message to ask for it, written'); t.is(await $('#dlg-body [name="how"] option').allTextContents().then((l) => l.filter((x) => !/Share/.test(x))), ['Text 555 0101', 'Email ana@example.com', 'Copy, to paste it'], '... to text, email or paste'); await p.keyboard.press('Escape'); await t.wait(150);
  await sb('came'); await type('ask', L[2].id, '20,000'); t.is(await $(`[data-sb-in="give"][data-i="${L[2].id}"]`).inputValue(), '', 'nothing more is in place on it since: nothing more is approved'); if (!(await t.see('.where'))) await sb('count', L[2].id); t.ok(/Give all that’s left of the line, \$12,000/.test(await t.see('.where p')), 'they asked for more than the line has left: said'); await sb('giveall', L[2].id); t.is(await $(`[data-sb-in="give"][data-i="${L[2].id}"]`).inputValue(), '12,000', '... unless you say, and never more than what’s left of the line'); await sb('undo'); await sb('back');
  // the menu has it
  await sb('close'); await t.wait(500); t.is(await t.run(() => document.querySelectorAll('[data-action="subs"]').length > 0), true, 'in the Completion menu and at the start');
});
