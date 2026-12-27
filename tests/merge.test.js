// kinds: pc
// The same file changed on two devices: put together, nothing lost, and asked about only when both changed the same thing.
const { test } = require('./lib');
test(async (t) => {
  const r = await t.run(() => {
    const a = (id, more) => ({ id, type: 'rect', page: 0, points: [[1, 1], [9, 9]], style: { stroke: '#f00', width: 2 }, subject: 'Window', comment: '', status: '', photos: [], ...more }), base = { annots: [a('x'), a('y'), a('z')] };
    const mine = { annots: [a('x', { photos: [{ id: 'p1', name: 'a.jpg' }] }), a('y', { comment: 'mine' }), a('n')] }, theirs = { annots: [a('x', { status: 'Completed' }), a('y', { comment: 'theirs' }), a('z', { comment: 'kept' })] };
    const m = PE.merge.run(base, mine, theirs), w = m.work || m.data || m.merged || m.out || m; return { keys: Object.keys(m), annots: w.annots, clashes: (m.clashes || []).length };
  });
  const f = (id) => (r.annots || []).find((x) => x.id === id) || {};
  t.is([(f('x').photos || []).length, f('x').status], [1, 'Completed'], 'a photo added on one and a status changed on the other: both kept'); t.is(r.clashes, 1, 'one thing to ask about: the words both changed'); t.is(f('y').comment, 'mine', '... this device\'s till you choose'); t.ok(f('n').id, 'one added here is there'); t.is(f('z').comment, 'kept', 'deleted here but changed there: not thrown away');
});
