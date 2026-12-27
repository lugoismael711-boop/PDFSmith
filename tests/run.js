// Every test, a few at a time:  node tests/run.js [part of a name …]
// A test's first lines may have "// kinds: ipad phone pc": it's run as each. Each has a minute (or "// time: 100", in seconds).
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const only = process.argv.slice(2), at = Math.max(1, Math.min(4, os.cpus().length));
const list = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js') && (!only.length || only.some((x) => f.includes(x)))).sort().flatMap((f) => {
  const top = fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n').slice(0, 6).join('\n'), say = (k) => ((top.match(new RegExp(`^// ${k}: (.*)$`, 'm')) || [])[1] || '').trim();
  return (say('kinds') || '').split(/\s+/).map((kind) => ({ f, kind, time: (+say('time') || 60) * 1000 }));
});
const bad = [], t0 = Date.now();
let i = 0, checks = 0;
const next = () => new Promise((done) => {
  const x = list[i++];
  if (!x) return done();
  const c = spawn(process.execPath, [path.join(__dirname, x.f), ...(x.kind ? [x.kind] : [])], { stdio: ['ignore', 'pipe', 'pipe'] }), t = Date.now();
  let out = '', late = false;
  const stop = setTimeout(() => { late = true; c.kill(); }, x.time);
  for (const s of [c.stdout, c.stderr]) s.on('data', (d) => (out += d));
  c.on('close', (code, sig) => {
    clearTimeout(stop);
    const n = (out.match(/^ok /gm) || []).length, name = x.f.replace('.test.js', '') + (x.kind ? ` (${x.kind})` : ''), right = code === 0 && n > 0 && /^ALL OK$/m.test(out); // (one that checked nothing hasn't passed)
    checks += n;
    console.log(`${right ? 'pass' : 'FAIL'}  ${name.padEnd(28)} ${String(n).padStart(3)} checks  ${Math.round((Date.now() - t) / 1000)} s${late ? '  (out of time)' : ''}`);
    if (!right) { bad.push(name); console.log(out.split('\n').filter((l) => l && !/^ok /.test(l)).slice(0, 14).map((l) => '      ' + l.slice(0, 400)).join('\n')); }
    next().then(done);
  });
});
Promise.all(Array.from({ length: at }, next)).then(() => {
  console.log(`\n${list.length - bad.length} of ${list.length} pass, ${checks} checks, ${Math.round((Date.now() - t0) / 1000)} s${bad.length ? `\nFAILED: ${bad.join(', ')}` : ''}`);
  process.exit(bad.length ? 1 : 0);
});
