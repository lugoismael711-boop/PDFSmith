// kinds: open save update window
// time: 90
// The Windows app: the program itself (Electron), opening PDFs from Windows, saving into them, and updating its pages.
// It needs Electron: npm ci in desktop/ (or PDFSMITH_DESKTOP, a folder with desktop/'s files and its node_modules), and xvfb-run on Linux.
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), { spawnSync } = require('child_process');
const HERE = path.join(__dirname, '..'), DESK = process.env.PDFSMITH_DESKTOP || path.join(HERE, 'desktop'), part = process.argv[2] || 'open';
if (process.platform === 'linux' && !process.env.DISPLAY) { const r = spawnSync('xvfb-run', ['-a', process.execPath, __filename, part], { stdio: 'inherit' }); process.exit(r.status == null ? 2 : r.status); }
const bad = [], ok = (yes, what) => { console.log((yes ? 'ok   ' : 'FAIL ') + what); if (!yes) bad.push(what); };
(async () => {
  const exe = path.join(DESK, 'node_modules/electron/dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
  if (!fs.existsSync(exe)) throw new Error(`Electron isn't here (${exe}): npm ci in desktop/ first`);
  const { _electron } = require('playwright'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfsmith-win-'));
  // the program as it's built: its own files, with the web app's put in it
  const prog = path.join(tmp, 'prog'); fs.mkdirSync(prog);
  for (const f of ['main.js', 'preload.js', 'package.json', 'build']) fs.cpSync(path.join(HERE, 'desktop', f), path.join(prog, f), { recursive: true });
  const files = fs.readFileSync(path.join(HERE, 'sw.js'), 'utf8').match(/'\.\/[^']+'/g).map((x) => x.slice(3, -1)).filter(Boolean).concat('sw.js', 'speech', 'scan');
  for (const f of new Set(files)) if (fs.existsSync(path.join(HERE, f))) fs.cpSync(path.join(HERE, f), path.join(prog, 'app', f), { recursive: true });
  const { PDFDocument } = require(path.join(HERE, 'vendor/pdf-lib.min.js')), make = async (name) => { const d = await PDFDocument.create(); d.addPage([792, 612]); const to = path.join(tmp, name); fs.writeFileSync(to, await d.save()); return to; };
  const one = await make('One.pdf'), two = await make('Two.pdf');
  // the website it looks at for a newer version: here, never the real one
  let asked = 0, site = null; const srv = http.createServer((q, r) => { asked++; const f = site && path.join(site, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'); if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end(); r.writeHead(200); fs.createReadStream(f).pipe(r); });
  await new Promise((r) => srv.listen(0, r));
  const errors = [], start = async (args = [], more = {}) => { const a = await _electron.launch({ executablePath: exe, args: ['--no-sandbox', `--user-data-dir=${path.join(tmp, 'user')}`, prog, ...args], env: { ...process.env, PDFSMITH_SITE: `http://127.0.0.1:${srv.address().port}/`, PDFSMITH_NO_UPDATE: '1', ...more } }), p = await a.firstWindow(); p.on('pageerror', (e) => errors.push(e.message)); await p.waitForFunction(() => window.PE && PE.app, null, { timeout: 25000 }); return { a, p }; };
  const file = (p) => p.evaluate(() => ({ name: PE.app.state.fileName, n: PE.app.state.pages.length, v: document.title, marks: PE.app.state.annots.length })), opened = (p, name) => p.waitForFunction((n) => PE.app.state.fileName === n && PE.app.state.pages.length && PE.app.state.pages[0].canvas, name, { timeout: 15000 }), mark = (p) => p.evaluate(() => { PE.app.state.annots.push({ id: 'm' + Math.random(), type: 'rect', page: 0, points: [[100, 100], [200, 160]], style: { stroke: '#e53935', fill: '', width: 2, opacity: 1, fontSize: 12 }, subject: 'Rect', label: '', author: 'T', created: new Date().toISOString(), comment: '', status: '' }); PE.app.changed(); });
  if (part === 'open') {
    const { a, p } = await start([one]); await opened(p, 'One.pdf'); ok(true, 'a PDF double-clicked: the program starts with it open'); ok(await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()), 'its window shows');
    ok(await p.evaluate(() => location.origin === 'app://pdfsmith'), 'the pages are the program\'s own: no internet needed');
    await a.evaluate(({ app }, f) => { app.emit('second-instance', {}, ['x', f]); }, two); await opened(p, 'Two.pdf'); const tabs = await p.evaluate(() => PE.app.tabs.list().map((x) => x.name)); ok(tabs.join() === 'One.pdf,Two.pdf', 'another one opened from Windows: a tab in the same window'); ok(await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length === 1), '... still one window');
    const cad = path.join(tmp, 'Base.dwg'); fs.copyFileSync(path.join(__dirname, 'files/One.dwg'), cad); const was = fs.readFileSync(cad);
    await a.evaluate(({ app }, f) => { app.emit('second-instance', {}, ['x', f]); }, cad); await opened(p, 'Base.pdf'); ok(await p.evaluate(() => PE.app.state.fileHandle === null) && fs.readFileSync(cad).equals(was), 'a CAD drawing (.dwg) opened from Windows: a sheet, and Save asks where: the .dwg stays as it is');
    const skp = path.join(tmp, 'House.skp'); fs.copyFileSync(path.join(__dirname, 'files/House.skp'), skp); await a.evaluate(({ app }, f) => { app.emit('second-instance', {}, ['x', f]); }, skp); ok(await p.waitForFunction(() => PE.model.tab() && PE.model.tab().name === 'House.skp', null, { timeout: 15000 }).then(() => true, () => false), 'a SketchUp model (.skp) opened from Windows: in 3D');
    await a.close();
    // a PC whose graphics driver crashed twice: the app runs without the graphics card, and 3D still opens
    fs.writeFileSync(path.join(tmp, 'user', 'start.json'), JSON.stringify({ program: JSON.parse(fs.readFileSync(path.join(prog, 'package.json'), 'utf8')).version, fails: 2 }));
    const q = await start([skp]); ok(await q.a.evaluate(({ app }) => app.isHardwareAccelerationEnabled()) === false && await q.p.waitForFunction(() => PE.model.tab() && PE.model.view && PE.model.view.gl, null, { timeout: 15000 }).then(() => true, () => false), 'without the graphics card (its driver crashed twice): a model still opens in 3D'); await q.a.close();
  } else if (part === 'window') {
    // a sheet pulled out into a window of its own, for a second screen
    const { a, p } = await start([one]); await opened(p, 'One.pdf'); await p.waitForTimeout(500); await mark(p); const [w] = await Promise.all([a.waitForEvent('window'), p.evaluate(() => document.querySelector('[data-action="new-window"]').click())]);
    w.on('pageerror', (e) => errors.push(e.message)); await w.waitForFunction(() => window.PE && PE.app); await opened(w, 'One.pdf'); await w.waitForTimeout(700); ok((await file(w)).marks === 1, 'a sheet in a window of its own, with its markup'); ok(await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((x) => x.isVisible()).length) === 2, 'two windows of the program');
    await w.evaluate(() => { const S = PE.app.state; S.annots.push({ ...S.annots[0], id: 'there', points: [[300, 300], [360, 340]] }); PE.app.changed(); }); ok(await p.waitForFunction(() => PE.app.state.annots.length === 2, null, { timeout: 6000 }).then(() => true, () => false), 'marked up there: in the main window too');
    await a.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 0; dialog.showMessageBox = async () => ({ response: 0 }); }); const was = fs.statSync(one).size; await w.keyboard.press('Control+s');
    for (let i = 0; i < 40 && fs.statSync(one).size === was; i++) { await p.waitForTimeout(250); if (await p.evaluate(() => document.querySelector('#dlg').open)) await p.locator('#dlg button.primary').last().click().catch(() => {}); }
    await p.waitForTimeout(600); const d = await PDFDocument.load(fs.readFileSync(one)), l = d.getPages()[0].node.Annots(); ok(l && l.size() >= 2, 'Save there: into the file, with what was marked up in both');
    const gone = w.waitForEvent('close', { timeout: 8000 }).then(() => true, () => false); await a.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().sort((x, y) => x.id - y.id)[0].close(); }).catch(() => {}); ok(await gone, 'the main window closed: this one closes too'); await a.close().catch(() => {});
  } else if (part === 'save') {
    const { a, p } = await start([one]); await opened(p, 'One.pdf'); await p.waitForTimeout(500); const was = fs.statSync(one).size; await mark(p);
    await a.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 0; dialog.showMessageBox = async () => ({ response: 0 }); });
    p.on('dialog', (d) => d.accept().catch(() => {})); await p.evaluate(() => { PE.app.save(); }); for (let i = 0; i < 40 && fs.statSync(one).size === was; i++) { await p.waitForTimeout(250); if (await p.evaluate(() => document.querySelector('#dlg').open)) await p.locator('#dlg button.primary, #dlg [type=submit]').last().click(); }
    await p.waitForTimeout(600); const d = await PDFDocument.load(fs.readFileSync(one)), l = d.getPages()[0].node.Annots(); ok(l && l.size() >= 1, 'Save writes the markup into the PDF that was opened'); ok(!fs.readdirSync(tmp).some((f) => /\.tmp$/.test(f)), 'no .tmp file is left beside it');
    // sheets saved as a PDF of their own: where to is asked first; never over the one that's open
    await p.evaluate(() => { PE.app.sheets.pick.end(); document.querySelector('[data-action="insert-blank"]').click(); }); await p.waitForFunction(() => PE.app.state.pages.length === 2); await p.waitForTimeout(500);
    const part2 = path.join(tmp, 'Part.pdf'), saveTo = (f) => a.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async (w, o) => { global.askedFor = o.defaultPath; return { canceled: false, filePath: f }; }; }, f), size1 = fs.statSync(one).size;
    await saveTo(one); await p.evaluate(() => PE.app.sheets.export([0])); await p.waitForTimeout(300); ok(fs.statSync(one).size === size1 && /is open/.test(await p.evaluate(() => document.querySelector('#toast').textContent)), 'Export over the PDF that is open: it says no');
    await saveTo(part2); await p.evaluate(() => PE.app.sheets.export([0])); for (let i = 0; i < 40 && !fs.existsSync(part2); i++) await p.waitForTimeout(150); await p.waitForTimeout(300);
    const pd = await PDFDocument.load(fs.readFileSync(part2)); ok(pd.getPageCount() === 1 && pd.getPages()[0].node.Annots().size() === 1, 'Export: a PDF of that sheet, with its markup'); ok(/One - page 1\.pdf$/.test(await a.evaluate(() => global.askedFor)), 'its name says which: ' + path.basename(await a.evaluate(() => global.askedFor)));
    await p.evaluate(() => document.querySelector('#toast button').click()); await opened(p, 'Part.pdf'); ok((await file(p)).marks === 1, 'Open it: in a tab, with its markup'); await p.evaluate(() => PE.app.tabs.show(0)); await opened(p, 'One.pdf'); await p.waitForTimeout(300); await p.evaluate(() => PE.app.undo()); await p.waitForFunction(() => PE.app.state.pages.length === 1);
    // a file made in the app: the window that asks where to save it
    const asks = a.evaluate(({ session }) => new Promise((r) => session.defaultSession.once('will-download', (e, item) => { r([item.getSaveDialogOptions().title, item.getFilename()]); item.cancel(); }))); await p.waitForTimeout(200);
    await p.evaluate(() => { const x = document.createElement('a'); x.href = URL.createObjectURL(new Blob(['x'])); x.download = '2026.12.28 - Oak Homes - Window Replacement Schedule.xlsx'; document.body.append(x); x.click(); x.remove(); }); ok((await asks).join() === 'Save the Excel file,2026.12.28 - Oak Homes - Window Replacement Schedule.xlsx', 'an Excel file made in it: its save window says so, with its name: ' + (await asks).join(', '));
    await a.close(); const b = await start([one]); await opened(b.p, 'One.pdf'); await b.p.waitForTimeout(700); ok((await file(b.p)).marks === 1, 'opened again: the markup is there, once'); await b.a.close();
  } else {
    // a newer version on the website: fetched, and used the next time
    site = path.join(tmp, 'site'); fs.cpSync(path.join(prog, 'app'), site, { recursive: true }); const js = path.join(site, 'js/app.js'), sw = path.join(site, 'sw.js'); fs.writeFileSync(js, fs.readFileSync(js, 'utf8').replace(/APP_VERSION = '[^']+'/, "APP_VERSION = '99.0.0'")); fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace(/pdfsmith-v\d+/, 'pdfsmith-v99999'));
    const { a, p } = await start(); await a.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 1; dialog.showMessageBox = async () => ({ response: 1 }); });
    const web = path.join(tmp, 'user', 'web'); p.evaluate(() => PDFSmithDesktop.checkForUpdates()).catch(() => {});
    for (let i = 0; i < 60 && !(fs.existsSync(web) && fs.readdirSync(web, { recursive: true }).some((f) => /\.ready$/.test(String(f)))); i++) await p.waitForTimeout(400);
    ok(asked > 0, 'it asks the website for a newer version'); const got = fs.existsSync(web) && fs.readdirSync(web, { recursive: true }).some((f) => /\.ready$/.test(String(f))); ok(got, 'a newer one is fetched'); await a.close();
    const b = await start(); ok(await b.p.evaluate(async () => (await (await fetch('js/app.js')).text()).includes("APP_VERSION = '99.0.0'")), 'and used the next time it starts'); await b.a.close();
  }
  ok(!errors.length, 'no errors ' + errors.join(' | ')); srv.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(bad.length ? `${bad.length} FAILED` : 'ALL OK'); process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.log('FAIL ' + String(e.stack || e).split('\n').slice(0, 14).join('\n     ')); process.exit(2); });
