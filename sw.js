// Offline support: the app keeps working without internet once it has been opened.
// Libraries in vendor/ never change for a given version, so they are served from cache first;
// everything else is fetched fresh when online and falls back to the cached copy offline.
// one whole number more every release: the Windows app reads it to know a newer version is on the website
const CACHE = 'pdfsmith-v186';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/editor.css',
  './js/icons.js', './js/config.js', './js/cloud.js', './js/frame.js', './js/bars.js', './js/geometry.js', './js/merge.js', './js/export.js', './js/revisions.js', './js/xlsx.js', './js/xlsx-read.js', './js/studio.js', './js/studio-scopes.js', './js/studio-files.js', './js/subs-math.js', './js/subs.js', './js/subs-files.js', './js/keyboard.js', './js/speech.js', './js/scan.js', './js/scan-worker.js', './js/fdf.js', './js/cad.js', './js/skp.js', './js/skp-worker.js', './js/model.js', './js/cad-worker.js', './js/split.js', './js/sheets.js', './js/panes.js', './js/windows.js', './js/speech-worker.js', './js/app.js',
  './vendor/pdf.min.js', './vendor/pdf.worker.min.js', './vendor/pdf-lib.min.js', './vendor/acad-ts.js', './vendor/openskp.js', './vendor/ort.wasm.bundle.min.mjs', './vendor/tesseract-core.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.searchParams.has('net')) return; // the app asking the website itself (is it still here?)
  if (url.pathname.includes('/speech/')) return; // the speech model: fetched once by js/speech-worker.js, which keeps it
  if (url.pathname.includes('/scan/')) return; // the reader for scanned drawings: the same, by js/scan-worker.js
  if (url.pathname.includes('/vendor/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    })));
    return;
  }
  // always ask the server whether the file changed (no stale copies after an update)
  e.respondWith(
    fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }))
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        }
        // not found here (the app moved to another address, or a hiccup): the copy kept on this device, so the work
        // kept here can still be opened and backed up
        if (res.status !== 404) return res;
        return caches.match(req, { ignoreSearch: true })
          .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : null))
          .then((hit) => hit || res);
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))),
  );
});
