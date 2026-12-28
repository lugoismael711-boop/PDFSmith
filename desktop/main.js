// PDFSmith for Windows: the PDFSmith web app in its own window, with the PDFs on this computer.
//  - The app's pages are inside the program (app://pdfsmith/…), so it works offline from the first start.
//  - PDFs open by double-click / Open with… (the installer offers PDFSmith for .pdf files), by dragging them in, or
//    with File › Open; Save writes back to the same file, Save As asks where.
//  - Updates: the app's pages are fetched from the PDFSmith website in the background (as the web app updates) and
//    used the next time it starts, or right away if you say so. Offline, or if anything fails, it keeps what it has.
'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, protocol, screen, session, shell, net } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');
const fsp = fs.promises;

const SITE = (process.env.PDFSMITH_SITE || 'https://lugoismael711-boop.github.io/PDFSmith/').replace(/\/?$/, '/');
const ORIGIN = 'app://pdfsmith';
const BUNDLED = path.join(__dirname, 'app');
const USER = () => app.getPath('userData');
const WEB = () => path.join(USER(), 'web');

// one window for every PDF: a second start (a PDF double-clicked) goes to the one already open
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

/* ---------------- a start that didn't finish ---------------- */
// A graphics driver that crashes takes the program down before its window shows. Each start is noted (start.json) until
// its page is up or it's closed; when the last one never got there, this one draws without the graphics card. After two
// such starts it stays that way, until a newer program.
const startPath = () => path.join(USER(), 'start.json');
const noteStart = (o) => {
  try {
    fs.mkdirSync(USER(), { recursive: true });
    fs.writeFileSync(startPath(), JSON.stringify(o));
  } catch (e) { /* not kept */ }
};
let start = { program: app.getVersion(), fails: 0 };
try {
  const last = JSON.parse(fs.readFileSync(startPath(), 'utf8'));
  if (last && last.program === start.program) start.fails = (+last.fails || 0) + (last.starting ? 1 : 0);
  start.plain = !!(last && last.program === start.program && (last.starting || start.fails >= 2));
} catch (e) { /* the first start */ }
if (start.plain) app.disableHardwareAcceleration();
// 3D (a SketchUp model) on a PC with no graphics card to use: drawn by the processor. Only the app's own pages are shown here, never the web's.
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
noteStart({ ...start, starting: true });
let startNoted = false;
function startedWell() {
  if (startNoted) return;
  startNoted = true;
  noteStart(start);
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

/* ---------------- the app's pages: the bundled copy, or a newer one fetched from the website ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.wasm': 'application/wasm', '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.map': 'application/json',
};
/** Which build of the pages a folder holds: its sw.js cache number (pdfsmith-v82 → 82; a whole number), 0 if none. */
function pagesVersion(dir) {
  try {
    const m = /const CACHE = 'pdfsmith-v(\d+)'/.exec(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'));
    return m ? +m[1] : 0;
  } catch (e) {
    return 0;
  }
}
/** Its version as people see it (1.82): js/app.js's APP_VERSION. */
function appVersionIn(dir) {
  try {
    const m = /const APP_VERSION = '([\d.]+)'/.exec(fs.readFileSync(path.join(dir, 'js', 'app.js'), 'utf8'));
    return m ? m[1] : '';
  } catch (e) {
    return '';
  }
}
/** Whether a fetched copy has every file its own list names (one can be lost: a disk full, a clean-up program). */
function wholePages(dir) {
  try {
    const files = shellFiles(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8'));
    return files.length > 0 && files.every((f) => fs.statSync(path.join(dir, f)).size > 0);
  } catch (e) {
    return false;
  }
}
/** The newest complete copy of the pages: one fetched from the website (marked ready), else the bundled one. */
function newestRoot() {
  let best = { dir: BUNDLED, v: pagesVersion(BUNDLED) };
  try {
    for (const name of fs.readdirSync(WEB())) {
      const dir = path.join(WEB(), name);
      if (!/^v\d+$/.test(name) || !fs.existsSync(path.join(dir, '.ready'))) continue;
      const v = pagesVersion(dir);
      if (v > best.v && wholePages(dir)) best = { dir, v };
    }
  } catch (e) { /* none fetched yet */ }
  return best;
}
let root = null;
function serve() {
  protocol.handle('app', async (req) => {
    const u = new URL(req.url);
    let p = decodeURIComponent(u.pathname);
    if (p === '/' || p === '') p = '/index.html';
    const file = path.normalize(path.join(root.dir, p));
    if (!file.startsWith(root.dir + path.sep)) return new Response('Not found', { status: 404 });
    try {
      const data = await fsp.readFile(file);
      return new Response(data, { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' } });
    } catch (e) {
      return new Response('Not found', { status: 404 });
    }
  });
}

/* ---------------- the window ---------------- */
let win = null;
const statePath = () => path.join(USER(), 'window.json');
function loadWindowState() {
  try {
    const s = JSON.parse(fs.readFileSync(statePath(), 'utf8')), n = (v) => (Number.isFinite(v) ? Math.round(v) : undefined);
    const st = { x: n(s.x), y: n(s.y), width: n(s.width), height: n(s.height), maximized: !!s.maximized };
    if (st.x == null || st.y == null || !onScreen({ width: 1400, height: 900, ...st })) st.x = st.y = undefined; // in the middle of the main screen
    return st;
  } catch (e) {
    return { width: 1400, height: 900, maximized: true };
  }
}
/** Whether enough of a window's top edge is on a screen that's there now to see it and move it (the second monitor it
 *  was last on may be unplugged). */
function onScreen(b) {
  return screen.getAllDisplays().some(({ workArea: a }) =>
    Math.min(b.x + b.width, a.x + a.width) - Math.max(b.x, a.x) >= 160 && b.y >= a.y - 20 && b.y <= a.y + a.height - 60);
}
/** A window that's off every screen: moved to the middle of the main one. */
function keepOnScreen() {
  if (!win || win.isDestroyed() || win.isMinimized() || !win.isVisible() || onScreen(win.getBounds())) return;
  const a = screen.getPrimaryDisplay().workArea, b = win.getNormalBounds(), big = win.isMaximized();
  if (win.isFullScreen()) win.setFullScreen(false);
  if (big) win.unmaximize();
  const width = Math.min(b.width, a.width), height = Math.min(b.height, a.height);
  win.setBounds({ x: a.x + Math.round((a.width - width) / 2), y: a.y + Math.round((a.height - height) / 2), width, height });
  if (big) win.maximize();
}
/** The window in front of you: shown, not minimized, on a screen that's there. */
function bringUp() {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  keepOnScreen();
  win.focus();
}
function saveWindowState() {
  if (!win || win.isDestroyed()) return;
  const b = win.getNormalBounds();
  try {
    fs.writeFileSync(statePath(), JSON.stringify({ ...b, maximized: win.isMaximized() }));
  } catch (e) { /* not kept */ }
}
function createWindow() {
  const st = loadWindowState();
  win = new BrowserWindow({
    width: st.width || 1400, height: st.height || 900, x: st.x, y: st.y, minWidth: 800, minHeight: 560,
    show: false, backgroundColor: '#3b4047', title: 'PDFSmith', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, plugins: true, spellcheck: true },
  });
  if (st.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  // clicked on the taskbar, or a monitor unplugged while it's open: never left where nobody can see it
  const look = () => setTimeout(keepOnScreen, 200);
  for (const ev of ['focus', 'restore', 'show']) win.on(ev, look);
  // shown in any case after a few seconds: a page slow to draw isn't a program that doesn't open
  setTimeout(() => win && !win.isDestroyed() && !win.isVisible() && win.show(), 5000);
  // pages that don't come up (a damaged download of a newer version): the program's own are used instead
  const w = win;
  win.webContents.on('did-finish-load', async () => {
    await pause(2500);
    if (w.isDestroyed() || rendererReady) return;
    const up = await w.webContents.executeJavaScript('!!(window.PE && window.PE.app)').catch(() => true);
    if (!up && !w.isDestroyed()) ownPages();
  });
  win.webContents.on('did-fail-load', (e, code, why, url, main) => main && code !== -3 && ownPages());
  // the page's own process gone (out of memory, a driver): opened again; if it keeps happening, said so
  let gone = 0;
  win.webContents.on('render-process-gone', (e, d) => {
    if (d.reason === 'clean-exit' || w.isDestroyed()) return;
    if (++gone <= 2) return w.webContents.reload();
    dialog.showErrorBox('PDFSmith', `PDFSmith stopped working (${d.reason}). Your markups are kept on this computer.\n\nClose it and open it again.`);
  });
  win.webContents.on('did-start-loading', () => (rendererReady = false)); // a reload: PDFs wait for the new page
  win.loadURL(`${ORIGIN}/index.html`);
  // web links: in the browser; the app's own pages (and printing a PDF) stay here
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(blob:|app:\/\/pdfsmith)/.test(url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, icon: path.join(__dirname, 'build', 'icon.png') } };
    if (/^(https?|mailto|sms):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith(ORIGIN)) return;
    e.preventDefault();
    if (/^https?:/i.test(url)) shell.openExternal(url);
  });
  // unsaved changes: asked before closing or reloading (as the browser does)
  win.webContents.on('will-prevent-unload', (e) => {
    // autosave on: it's saved first, then closed (or reloaded) by itself
    if (autoPending && !finishing) {
      finishing = true;
      win.webContents.send('desk:finish', Date.now() - closeAsked < 3000 ? 'close' : 'reload');
      return;
    }
    const r = dialog.showMessageBoxSync(win, {
      type: 'question', buttons: ['Leave', 'Stay'], defaultId: 1, cancelId: 1, title: 'PDFSmith',
      message: 'You have unsaved changes.',
      detail: "Leave without saving them in the PDF? Your markups are kept in PDFSmith and come back when you open the file again.",
    });
    if (r === 0) e.preventDefault();
  });
  // a right-click in a box you type in: Cut, Copy, Paste
  win.webContents.on('context-menu', (e, p) => {
    if (!p.isEditable && !p.selectionText) return;
    Menu.buildFromTemplate([{ role: 'cut', enabled: p.isEditable }, { role: 'copy' }, { role: 'paste', enabled: p.isEditable }, { type: 'separator' }, { role: 'selectAll' }]).popup({ window: win });
  });
  win.on('close', () => {
    closeAsked = Date.now();
    saveWindowState();
  });
  win.on('closed', () => (win = null));
}

// autosave: whether the page has changes it's about to save into their file; a close waiting for that
let autoPending = false, finishing = false, closeAsked = 0;
ipcMain.on('desk:look', (e, l) => (nativeTheme.themeSource = l === 'light' ? 'light' : 'dark'));
ipcMain.on('desk:autosaving', (e, on) => (autoPending = !!on));
ipcMain.on('desk:finished', (e, how) => {
  if (!win || win.isDestroyed() || !finishing) return;
  if (how === 'reload') win.webContents.reload();
  else win.close(); // (still unsaved, a file held elsewhere: asked now)
  setTimeout(() => (finishing = false), 1500);
});

/** The pages that came with the program, when a fetched copy doesn't work (it's put aside, and fetched again later). */
function ownPages() {
  if (!root || root.dir === BUNDLED || !win) return false;
  const bad = root.dir;
  root = { dir: BUNDLED, v: pagesVersion(BUNDLED) };
  fs.rmSync(path.join(bad, '.ready'), { force: true });
  win.loadURL(`${ORIGIN}/index.html`);
  return true;
}

/* ---------------- PDFs from Windows: double-click, Open with…, the command line ---------------- */
let rendererReady = false;
const pending = [];
const OPENS = ['pdf', 'fdf', 'xfdf', 'dwg', 'dxf', 'skp']; // (as js/app.js: `opens`; build/installer.nsi tells Windows the same)
const canOpen = (p) => OPENS.includes(path.extname(p).slice(1).toLowerCase());
const pdfArgs = (argv) => argv.slice(1).filter((a) => canOpen(a) && !a.startsWith('-') && fs.existsSync(a));
async function sendPdf(p) {
  if (!win || !rendererReady) return pending.push(p);
  try {
    const bytes = await fsp.readFile(p);
    win.webContents.send('desk:open-file', { path: p, name: path.basename(p), bytes });
  } catch (e) {
    dialog.showErrorBox('PDFSmith', `Couldn't open ${p}\n\n${e.message}`);
  }
}
app.on('second-instance', (e, argv) => {
  bringUp();
  pdfArgs(argv).forEach(sendPdf);
});
app.on('open-file', (e, p) => {
  e.preventDefault();
  sendPdf(p);
});

/* ---------------- files: native Open and Save dialogs, reading and writing PDFs by their path ---------------- */
let lastDir = null;
const isPdfPath = (p) => typeof p === 'string' && path.isAbsolute(p) && /\.pdf$/i.test(p);
ipcMain.handle('desk:ready', () => {
  rendererReady = true;
  startedWell();
  pending.splice(0).forEach(sendPdf);
  return { version: app.getVersion(), pages: appVersionIn(root.dir), site: SITE }; // site: where the pages look for a newer version
});
ipcMain.handle('desk:open-dialog', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Open a drawing', defaultPath: lastDir || app.getPath('documents'), filters: [{ name: 'Drawings and markups', extensions: OPENS }, { name: 'PDF', extensions: ['pdf'] }], properties: ['openFile', 'multiSelections'] });
  if (r.canceled || !r.filePaths[0]) return null;
  lastDir = path.dirname(r.filePaths[0]);
  // several picked: a tab for each
  const [first, ...more] = await Promise.all(r.filePaths.map(async (p) => ({ path: p, name: path.basename(p), bytes: await fsp.readFile(p) })));
  return { ...first, more };
});
ipcMain.handle('desk:save-dialog', async (e, suggested) => {
  const name = String(suggested || 'document.pdf').replace(/[\\/:*?"<>|]+/g, '-');
  const r = await dialog.showSaveDialog(win, { title: 'Save the PDF', defaultPath: path.join(lastDir || app.getPath('documents'), name), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const p = /\.pdf$/i.test(r.filePath) ? r.filePath : r.filePath + '.pdf';
  lastDir = path.dirname(p);
  return { path: p, name: path.basename(p) };
});
/** Several PDFs (a list for each contractor) into one folder, picked once. One of that name there already stays: "… (2).pdf". */
let savedIn = null;
ipcMain.handle('desk:save-all', async (e, files) => {
  const list = (Array.isArray(files) ? files : []).filter((f) => f && f.bytes);
  if (!list.length) return null;
  const r = await dialog.showOpenDialog(win, { title: `Save the ${list.length} PDFs in…`, buttonLabel: 'Save here', defaultPath: savedIn || lastDir || app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const dir = r.filePaths[0], names = [];
  for (const f of list) {
    const base = path.basename(String(f.name).replace(/[\\/:*?"<>|]+/g, '-')).replace(/\.pdf$/i, '') || 'document';
    for (let k = 1; ; k++) {
      const name = `${base}${k > 1 ? ` (${k})` : ''}.pdf`;
      try {
        await fsp.writeFile(path.join(dir, name), Buffer.from(f.bytes), { flag: 'wx' });
        names.push(name);
        break;
      } catch (err) {
        if (err.code === 'EEXIST' && k < 100) continue;
        throw new Error(HELD.has(err.code) ? `PDFSmith isn't allowed to save in that folder${names.length ? ` (${names.length} of ${list.length} saved)` : ''}` : err.message || String(err));
      }
    }
  }
  savedIn = dir;
  return { folder: path.basename(dir) || dir, names };
});
ipcMain.handle('desk:open-saved', () => (savedIn ? shell.openPath(savedIn) : ''));
ipcMain.handle('desk:read', async (e, p) => {
  if (!isPdfPath(p)) throw new Error('Not a PDF');
  return fsp.readFile(p);
});
/** When a PDF was last changed, and its size (autosave: changed by another device?); null if it isn't there. */
ipcMain.handle('desk:stat', async (e, p) => {
  if (!isPdfPath(p)) throw new Error('Not a PDF');
  const s = await fsp.stat(p).catch(() => null);
  return s ? { mtime: s.mtimeMs, size: s.size } : null;
});
// a file another program holds (open in Bluebeam or Acrobat, OneDrive or a virus scan busy with it), or marked read-only
const HELD = new Set(['EBUSY', 'EPERM', 'EACCES']);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** One try at saving: written next to it first, then put in its place (a failed save never leaves half a file); in a
 *  folder where nothing new can be made, written over in place. Its copy is never left behind. The error, or null. */
async function replaceFile(p, tmp, buf) {
  try {
    await fsp.writeFile(tmp, buf);
  } catch (e) {
    await fsp.unlink(tmp).catch(() => {});
    // only where the folder won't take a new file: a disk that's full would cut the PDF short
    if (e.code !== 'EACCES' && e.code !== 'EPERM') return e;
    return fsp.writeFile(p, buf).then(() => null, (e2) => e2);
  }
  try {
    await fsp.rename(tmp, p);
    return null;
  } catch (e) {
    // (finished before its copy is taken away)
    return await fsp.copyFile(tmp, p).then(() => null, (e2) => e2);
  } finally {
    await fsp.unlink(tmp).catch(() => {});
  }
}
/** Copies left beside a PDF by saves that couldn't finish (PDFSmith before 1.99.4): gone once it's saved. */
async function clearLeftovers(p) {
  const dir = path.dirname(p), base = path.basename(p) + '.pdfsmith-';
  const names = await fsp.readdir(dir).catch(() => []);
  for (const f of names) if (f.startsWith(base) && /^\d+\.tmp$/.test(f.slice(base.length))) await fsp.unlink(path.join(dir, f)).catch(() => {});
}
ipcMain.handle('desk:write', async (e, p, bytes, opts) => {
  if (!isPdfPath(p)) throw new Error('Only PDFs are saved here');
  const buf = Buffer.from(bytes), tmp = `${p}.pdfsmith-${process.pid}.tmp`, name = path.basename(p);
  // a read-only PDF saved into all the same (asked first): its read-only mark taken off
  if (opts && opts.unlock) await fsp.chmod(p, 0o666).catch(() => {});
  let err = null;
  for (let k = 0; ; k++) {
    err = await replaceFile(p, tmp, buf);
    if (!err || !HELD.has(err.code)) break;
    const st = await fsp.stat(p).catch(() => null);
    if (!st) break; // a new file: it's the folder that won't take it
    if (!(st.mode & 0o200)) throw new Error(`READONLY: ${name} is marked read-only`);
    // held for a moment (OneDrive syncing it, a virus scan): tried again for a few seconds
    if (k === 5) throw new Error(`LOCKED: ${name} is open in another program, or busy`);
    await pause(300 * (k + 1));
  }
  if (err) throw new Error(HELD.has(err.code) ? `NOACCESS: PDFSmith isn't allowed to save in that folder` : err.message || String(err));
  await clearLeftovers(p);
  return true;
});
ipcMain.handle('desk:check-updates', () => checkForUpdate(true));

/* ---------------- the default app for PDFs ---------------- */
// Windows lets only you choose which app opens PDFs (programs can't set it themselves): PDFSmith is listed among the
// apps for .pdf, and its page in Windows' Settings is opened, where you choose it
const PROGID = 'PDFSmith.PDF', DRAWID = 'PDFSmith.Drawing';
const winReg = {
  windows: process.platform === 'win32',
  build: () => +os.release().split('.')[2] || 0,
  /** reg.exe: its output, '' if it failed (a key that isn't there) */
  run: (args) => new Promise((resolve) => execFile('reg', args, { windowsHide: true }, (err, out) => resolve(err ? '' : String(out)))),
};
/** Whether PDFs open in PDFSmith: the app chosen for .pdf (Settings › Default apps, or Open with › Always). */
async function opensPdfs() {
  const ext = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.pdf';
  for (const k of ['UserChoiceLatest', 'UserChoice']) {
    const m = /\bProgId\s+REG_SZ\s+(.+)/i.exec(await winReg.run(['query', `${ext}\\${k}`, '/s']));
    if (m) return /^(PDFSmith\.PDF|Applications\\PDFSmith[^\\]*\.exe)$/i.test(m[1].trim());
  }
  return false;
}
/** PDFSmith among Windows' apps for PDFs: done by the installer; for the portable program, here (its own file — it
 *  runs from a copy unpacked elsewhere). One that's installed is left as it is. */
async function listForPdfs() {
  const cmd = /REG_SZ\s+"([^"]+)"/.exec(await winReg.run(['query', `HKCU\\Software\\Classes\\${PROGID}\\shell\\open\\command`, '/ve']));
  if (cmd && fs.existsSync(cmd[1]) && (await winReg.run(['query', 'HKCU\\Software\\RegisteredApplications', '/v', 'PDFSmith']))) return;
  const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  const set = (key, name, val) => winReg.run(['add', key, ...(name ? ['/v', name] : ['/ve']), '/t', 'REG_SZ', '/d', val, '/f']);
  await set(`HKCU\\Software\\Classes\\${PROGID}`, '', 'PDF document');
  await set(`HKCU\\Software\\Classes\\${PROGID}\\DefaultIcon`, '', `${exe},0`);
  await set(`HKCU\\Software\\Classes\\${PROGID}\\shell\\open\\command`, '', `"${exe}" "%1"`);
  await set('HKCU\\Software\\Classes\\.pdf\\OpenWithProgids', PROGID, '');
  await set('HKCU\\Software\\PDFSmith\\Capabilities', 'ApplicationName', 'PDFSmith');
  await set('HKCU\\Software\\PDFSmith\\Capabilities', 'ApplicationDescription', 'PDF markup, measurement and takeoff');
  await set('HKCU\\Software\\PDFSmith\\Capabilities\\FileAssociations', '.pdf', PROGID);
  // the other kinds it opens: in Open with, not in place of the program they open in now
  await set(`HKCU\\Software\\Classes\\${DRAWID}`, '', 'PDFSmith drawing');
  await set(`HKCU\\Software\\Classes\\${DRAWID}\\DefaultIcon`, '', `${exe},0`);
  await set(`HKCU\\Software\\Classes\\${DRAWID}\\shell\\open\\command`, '', `"${exe}" "%1"`);
  for (const x of OPENS.slice(1)) {
    await set(`HKCU\\Software\\Classes\\.${x}\\OpenWithProgids`, DRAWID, '');
    await set('HKCU\\Software\\PDFSmith\\Capabilities\\FileAssociations', `.${x}`, DRAWID);
  }
  await set('HKCU\\Software\\RegisteredApplications', 'PDFSmith', 'Software\\PDFSmith\\Capabilities');
}
ipcMain.handle('desk:default-app', async (e, what) => {
  if (!winReg.windows) return { windows: false };
  const isDefault = await opensPdfs();
  if (what !== 'set' || isDefault) return { windows: true, isDefault };
  await listForPdfs();
  // Windows 11: Settings at PDFSmith's own page; Windows 10: at Default apps
  const win11 = winReg.build() >= 22000;
  await shell.openExternal(win11 ? 'ms-settings:defaultapps?registeredAppUser=PDFSmith' : 'ms-settings:defaultapps');
  return { windows: true, isDefault: false, opened: true, win11 };
});

/* ---------------- updates of the app's pages, from the website ---------------- */
const shellFiles = (sw) => {
  const m = /const SHELL = \[([\s\S]*?)\];/.exec(sw);
  if (!m) return [];
  return [...m[1].matchAll(/'\.\/([^']*)'/g)].map((x) => x[1]).filter((f) => f && /^[\w][\w./-]*$/.test(f) && !f.includes('..'));
};
let updating = false;
async function checkForUpdate(manual) {
  if (updating) return { state: 'busy' };
  updating = true;
  try {
    const res = await net.fetch(SITE + 'sw.js', { cache: 'no-store' });
    if (!res.ok) throw new Error(`The website answered ${res.status}`);
    const sw = await res.text();
    const m = /const CACHE = 'pdfsmith-v(\d+)'/.exec(sw);
    const v = m ? +m[1] : 0, files = shellFiles(sw);
    const have = newestRoot();
    if (!v || !files.length) throw new Error("The website's app isn't what was expected");
    if (v <= have.v && v <= root.v) {
      if (manual) dialog.showMessageBox(win, { type: 'info', title: 'PDFSmith', message: `PDFSmith is up to date (${appVersionIn(root.dir)}).` });
      return { state: 'current' };
    }
    if (v > have.v) {
      // a copy of what it has, with every file of the new version over it; marked ready only when all came
      const dir = path.join(WEB(), `v${v}`), tmp = `${dir}.part`;
      await fsp.rm(tmp, { recursive: true, force: true });
      await fsp.cp(have.dir, tmp, { recursive: true, filter: (src) => !src.endsWith('.ready') });
      for (const f of ['sw.js', ...files]) {
        const r = await net.fetch(SITE + f, { cache: 'no-store' });
        if (!r.ok) throw new Error(`${f}: ${r.status}`);
        const buf = Buffer.from(await r.arrayBuffer());
        if (!buf.length) throw new Error(`${f}: empty`);
        await fsp.mkdir(path.dirname(path.join(tmp, f)), { recursive: true });
        await fsp.writeFile(path.join(tmp, f), buf);
      }
      if (pagesVersion(tmp) !== v) throw new Error('The download was incomplete');
      await fsp.rm(dir, { recursive: true, force: true });
      await fsp.rename(tmp, dir);
      await fsp.writeFile(path.join(dir, '.ready'), new Date().toISOString());
      // older downloads aren't needed any more
      for (const name of fs.readdirSync(WEB())) if (name !== `v${v}` && name !== root.dir.split(path.sep).pop()) await fsp.rm(path.join(WEB(), name), { recursive: true, force: true }).catch(() => {});
    }
    const next = newestRoot();
    const nv = appVersionIn(next.dir);
    if (!win) return { state: 'ready', version: nv };
    const r = await dialog.showMessageBox(win, {
      type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1, title: 'PDFSmith',
      message: `PDFSmith ${nv} is ready.`,
      detail: "It's used the next time you open PDFSmith — or now, if you restart it.",
    });
    if (r.response === 0) {
      root = next;
      win.webContents.reload(); // unsaved changes: asked first
    }
    return { state: 'ready', version: nv };
  } catch (e) {
    if (manual) dialog.showMessageBox(win, { type: 'warning', title: 'PDFSmith', message: "Couldn't check for updates.", detail: `${e.message || e}\n\nPDFSmith keeps working as it is; it checks again the next time it opens.` });
    return { state: 'failed', error: String(e.message || e) };
  } finally {
    updating = false;
  }
}

/* ---------------- the menu (Alt shows it; the app's own buttons do the same) ---------------- */
function menu() {
  const act = (name) => () => win && win.webContents.send('desk:menu', name);
  const key = (k) => ({ accelerator: k, registerAccelerator: false }); // shown; the app itself handles the key
  // the size of the buttons and text (the window's zoom) — no keys: Ctrl + = / − / 0 zoom the drawing
  const uiZoom = (d) => () => {
    if (!win) return;
    const wc = win.webContents;
    wc.setZoomLevel(d ? Math.max(-3, Math.min(4, wc.getZoomLevel() + d)) : 0);
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '&File', submenu: [
      { label: 'Open…', ...key('Ctrl+O'), click: act('open') },
      { label: 'Save', ...key('Ctrl+S'), click: act('save') },
      { label: 'Save As…', ...key('Ctrl+Shift+S'), click: act('save-as') },
      { type: 'separator' },
      { label: 'Print…', click: act('print-preview') },
      { type: 'separator' },
      { label: 'Home (recent files)', click: act('home') },
      { type: 'separator' },
      { label: 'Set as default PDF app…', click: act('set-default') },
      { type: 'separator' },
      { role: 'quit', label: 'Exit' },
    ] },
    { label: '&Edit', submenu: [
      { label: 'Undo', ...key('Ctrl+Z'), click: act('undo') },
      { label: 'Redo', ...key('Ctrl+Y'), click: act('redo') },
      { type: 'separator' },
      { label: 'Copy', ...key('Ctrl+C'), click: act('copy') },
      { label: 'Paste', ...key('Ctrl+V'), click: act('paste') },
      { type: 'separator' },
      { label: 'Find…', ...key('Ctrl+F'), click: act('find') },
    ] },
    { label: '&View', submenu: [
      { label: 'Zoom in', ...key('Ctrl+='), click: act('zoom-in') },
      { label: 'Zoom out', ...key('Ctrl+-'), click: act('zoom-out') },
      { label: 'Fit width', ...key('Ctrl+0'), click: act('fit-width') },
      { label: 'Fit page', click: act('fit-page') },
      { type: 'separator' },
      { label: 'Next page', ...key('Ctrl+Right'), click: act('next-page') },
      { label: 'Previous page', ...key('Ctrl+Left'), click: act('prev-page') },
      { label: 'Single page / continuous', click: act('view-mode') },
      { type: 'separator' },
      { role: 'togglefullscreen', label: 'Full screen' },
      { label: 'Bigger buttons and text', click: uiZoom(0.5) },
      { label: 'Smaller buttons and text', click: uiZoom(-0.5) },
      { label: 'Normal size', click: uiZoom(0) },
      { type: 'separator' },
      { label: 'Reload', accelerator: 'F5', click: () => win && win.webContents.reload() },
      { role: 'toggleDevTools', label: 'Developer tools' },
    ] },
    { label: '&Help', submenu: [
      { label: 'Check for updates…', click: () => checkForUpdate(true) },
      { label: 'PDFSmith on the web', click: () => shell.openExternal(SITE) },
      { type: 'separator' },
      { label: 'About PDFSmith', click: () => dialog.showMessageBox(win, { type: 'info', title: 'About PDFSmith', message: `PDFSmith ${appVersionIn(root.dir)}`, detail: `Windows app ${app.getVersion()} · Electron ${process.versions.electron}\nPDF markup, measurement and takeoff. Your files stay on this computer.` }) },
    ] },
  ]));
}

if (process.platform === 'win32') app.setAppUserModelId('com.pdfsmith.app'); // its own taskbar button
app.whenReady().then(() => {
  // a file made in the app (Excel, a report): the window that asks where to save it says so, not the address it came from
  session.defaultSession.on('will-download', (e, item) => {
    const kind = { '.xlsx': 'Excel file', '.pdf': 'PDF', '.csv': 'list', '.zip': 'files', '.docx': 'Word file' }[path.extname(item.getFilename()).toLowerCase()];
    item.setSaveDialogOptions({ title: `Save the ${kind || 'file'}` });
  });
  nativeTheme.themeSource = 'dark'; // (as the app starts; light when it says so)
  root = newestRoot();
  serve();
  menu();
  createWindow();
  for (const ev of ['display-removed', 'display-metrics-changed']) screen.on(ev, () => setTimeout(keepOnScreen, 1000));
  pdfArgs(process.argv).forEach(sendPdf);
  // a newer version of the app's pages: fetched quietly a few seconds after it starts
  if (!process.env.PDFSMITH_NO_UPDATE) setTimeout(() => checkForUpdate(false).catch(() => {}), 8000);
});
app.on('before-quit', startedWell); // closed by you, however early: not a crash
app.on('window-all-closed', () => app.quit());
// for the tests (and anyone curious): what it's serving
module.exports = { newestRoot, pagesVersion, wholePages, start, shellFiles, checkForUpdate: (m) => checkForUpdate(m), winReg };
global.pdfsmith = module.exports;
