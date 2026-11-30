// Puts the PDFSmith web app (the repository's root: index.html, css, js, vendor, icons…) into desktop/app, where the
// Windows app serves it from, and gives the program the web app's version (1.82 → 1.82.0).
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', '..');
const DST = path.join(__dirname, '..', 'app');
const FILES = ['index.html', 'manifest.webmanifest', 'sw.js'];
const DIRS = ['css', 'js', 'vendor', 'icons'];

fs.rmSync(DST, { recursive: true, force: true });
fs.mkdirSync(DST, { recursive: true });
for (const f of FILES) fs.copyFileSync(path.join(SRC, f), path.join(DST, f));
for (const d of DIRS) fs.cpSync(path.join(SRC, d), path.join(DST, d), { recursive: true });

const m = /const APP_VERSION = '(\d+)\.(\d+)(?:\.(\d+))?'/.exec(fs.readFileSync(path.join(SRC, 'js', 'app.js'), 'utf8'));
if (!m) throw new Error("js/app.js: APP_VERSION not found");
const version = `${m[1]}.${m[2]}.${m[3] || 0}`;
const pkgPath = path.join(__dirname, '..', 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
if (pkg.version !== version) {
  pkg.version = version;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
}
const n = (dir) => fs.readdirSync(dir, { withFileTypes: true }).reduce((t, e) => t + (e.isDirectory() ? n(path.join(dir, e.name)) : 1), 0);
console.log(`PDFSmith ${version}: ${n(DST)} files in desktop/app`);
