// The Windows installer (PDFSmith-Setup-<version>.exe) from the packed program (dist/win-unpacked), with NSIS's
// makensis — on Windows or on Linux (apt install nsis), no Wine needed.
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DESK = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(DESK, 'package.json'), 'utf8'));
const src = path.join(DESK, 'dist', 'win-unpacked');
if (!fs.existsSync(path.join(src, 'PDFSmith.exe'))) throw new Error('dist/win-unpacked/PDFSmith.exe not found: run "npm run pack" first');
const out = path.join(DESK, 'dist', `PDFSmith-Setup-${pkg.version}.exe`);
const makensis = process.platform === 'win32' ? 'makensis.exe' : 'makensis';
const fwd = (p) => p.split(path.sep).join('/');
execFileSync(makensis, ['-V2', `-DVERSION=${pkg.version}`, `-DSRC=${fwd(src)}`, `-DOUTFILE=${fwd(out)}`, fwd(path.join(DESK, 'build', 'installer.nsi'))], { stdio: 'inherit', cwd: path.join(DESK, 'build') });
console.log(`${path.relative(DESK, out)}: ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
