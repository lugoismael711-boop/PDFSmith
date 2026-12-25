// The bridge between PDFSmith's pages and Windows: its file dialogs, PDFs opened from Windows, the menu, updates.
// Only the app's own pages (app://pdfsmith) get it.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

if (location.origin === 'app://pdfsmith') {
  const bytesOf = (b) => (b instanceof Uint8Array ? b : new Uint8Array(b));
  contextBridge.exposeInMainWorld('PDFSmithDesktop', {
    platform: process.platform,
    /** The page is ready: PDFs waiting to open come now. Returns the program's and the pages' versions. */
    ready: () => ipcRenderer.invoke('desk:ready'),
    /** A PDF opened from Windows (double-click, Open with…): { path, name, bytes }. */
    onOpenFile: (cb) => ipcRenderer.on('desk:open-file', (e, f) => cb({ path: f.path, name: f.name, bytes: bytesOf(f.bytes) })),
    /** A menu command (open, save, save-as, print-preview, home, undo, redo, copy, paste). */
    onMenu: (cb) => ipcRenderer.on('desk:menu', (e, name) => cb(String(name))),
    openDialog: async () => {
      const r = await ipcRenderer.invoke('desk:open-dialog');
      const file = (f) => ({ path: f.path, name: f.name, bytes: bytesOf(f.bytes) });
      return r ? { ...file(r), more: (r.more || []).map(file) } : null; // (.more: the others, when several are picked)
    },
    saveDialog: (suggestedName) => ipcRenderer.invoke('desk:save-dialog', suggestedName),
    /** Several PDFs, all in one folder you pick: { folder, names }, or null (cancelled). None there is written over. */
    saveAll: (files) => ipcRenderer.invoke('desk:save-all', files.map((f) => ({ name: String(f.name), bytes: bytesOf(f.bytes) }))),
    /** That folder, in Windows' File Explorer. */
    openSaved: () => ipcRenderer.invoke('desk:open-saved'),
    readFile: async (p) => bytesOf(await ipcRenderer.invoke('desk:read', p)),
    /** When it was last changed, and its size: { mtime, size }, or null when it isn't there. */
    statFile: (p) => ipcRenderer.invoke('desk:stat', p),
    /** Saved over the PDF there; { unlock: true }: one marked read-only too (its mark taken off). */
    writeFile: (p, bytes, opts) => ipcRenderer.invoke('desk:write', p, bytesOf(bytes), { unlock: !!(opts && opts.unlock) }),
    /** Autosave: changes on their way into the file (true), or none. */
    autosaving: (on) => ipcRenderer.send('desk:autosaving', !!on),
    /** The window is being closed (or reloaded) with changes on their way: cb saves them, then it goes on. */
    onFinish: (cb) => ipcRenderer.on('desk:finish', async (e, how) => {
      try {
        await cb();
      } finally {
        ipcRenderer.send('desk:finished', how === 'reload' ? 'reload' : 'close');
      }
    }),
    /** Dark or light, as the pages are: the window's own bar and menus. */
    look: (l) => ipcRenderer.send('desk:look', l),
    checkForUpdates: () => ipcRenderer.invoke('desk:check-updates'),
    /** The app that opens PDFs: 'status' → { windows, isDefault }; 'set' → Windows' Settings opened to choose PDFSmith. */
    defaultApp: (what) => ipcRenderer.invoke('desk:default-app', what === 'set' ? 'set' : 'status'),
  });
}
