/* PDFSmith — an Excel workbook (.xlsx) read on the device: each sheet's cells with their values and fill colors. Writing one: js/xlsx.js. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});
  const NO = (t) => Object.assign(new Error(t), { plain: true });

  /** The files in a zip: name → its bytes, when asked for. */
  function unzip(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), files = new Map();
    let e = b.length - 22;
    while (e >= 0 && e > b.length - 66000 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw NO('this isn’t an Excel workbook, or it’s damaged');
    let at = v.getUint32(e + 16, true);
    for (let k = v.getUint16(e + 10, true); k > 0 && at + 46 <= b.length && v.getUint32(at, true) === 0x02014b50; k--) {
      const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), full = v.getUint32(at + 24, true), n = v.getUint16(at + 28, true), from = v.getUint32(at + 42, true);
      files.set(new TextDecoder().decode(b.subarray(at + 46, at + 46 + n)), { how, size, full, from });
      at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    return {
      has: (n) => files.has(n),
      async text(n) {
        const f = files.get(n);
        if (!f) return '';
        if (f.full > 6e7) throw NO('it’s too big to bring in');
        const s = f.from + 30 + v.getUint16(f.from + 26, true) + v.getUint16(f.from + 28, true), raw = b.subarray(s, s + f.size);
        if (!f.how) return new TextDecoder().decode(raw);
        return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      },
    };
  }

  const all = (x, n) => [...x.getElementsByTagNameNS('*', n)], kid = (x, n) => [...x.children].find((c) => c.localName === n), xml = (s) => new DOMParser().parseFromString(s || '<x/>', 'application/xml');
  /** The words of a cell or a shared string (in several looks: all of them; not the sound marks beside Japanese). */
  const words = (x) => all(x, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
  const INDEXED = '000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333'.split(' ');

  /** bytes → [{ name, rows: [[{ r, c, v, fill }]], at(r, c) }]: r and c from 1; v: text, a number, or true/false; fill: 'RRGGBB' or ''. Hidden sheets are left out. */
  async function read(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b[0] === 0xd0 && b[1] === 0xcf) throw NO('it’s an older Excel file (.xls), or it has a password. In Excel, save it as .xlsx without one');
    if (!window.DecompressionStream) throw NO('this device is too old to read Excel files: update it, or use the PC');
    const z = unzip(b);
    if (!z.has('xl/workbook.xml')) throw NO('this isn’t an Excel workbook (.xlsx)');
    const [book, rels, shared, styles, theme] = (await Promise.all(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml', 'xl/styles.xml', 'xl/theme/theme1.xml'].map((n) => z.text(n)))).map(xml);
    const strings = all(shared, 'si').map(words), to = new Map(all(rels, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
    // the theme's colors, as cells number them: light 1, dark 1, light 2, dark 2, then the six accents
    const scheme = all(theme, 'clrScheme')[0], part = (n) => { const x = scheme && kid(scheme, n), c = x && x.children[0]; return c ? c.getAttribute('lastClr') || c.getAttribute('val') || '' : ''; };
    const THEME = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'].map(part);
    const color = (x) => {
      if (!x) return '';
      const rgb = x.getAttribute('rgb'), th = x.getAttribute('theme'), ix = x.getAttribute('indexed'), tint = +x.getAttribute('tint') || 0;
      const h = rgb ? rgb.slice(-6) : th != null ? THEME[+th] || '' : ix != null ? INDEXED[+ix] || '' : '';
      if (!/^[0-9a-f]{6}$/i.test(h)) return '';
      return [0, 2, 4].map((i) => { const q = parseInt(h.slice(i, i + 2), 16); return Math.round(tint < 0 ? q * (1 + tint) : q + (255 - q) * tint).toString(16).padStart(2, '0'); }).join('').toUpperCase();
    };
    const fills = all(styles, 'fill').map((f) => { const p = kid(f, 'patternFill'); return p && !['none', 'gray125', null].includes(p.getAttribute('patternType')) ? color(kid(p, 'fgColor')) : ''; });
    const xfs = kid(styles.documentElement, 'cellXfs'), look = xfs ? [...xfs.children].map((x) => fills[+x.getAttribute('fillId') || 0] || '') : [];
    const out = [];
    for (const s of all(book, 'sheet')) {
      if (/hidden/i.test(s.getAttribute('state') || '')) continue;
      const id = [...s.attributes].find((a) => a.localName === 'id' && a.name !== 'sheetId'), t = id && to.get(id.value), path = t && (t[0] === '/' ? t.slice(1) : `xl/${t}`);
      if (!path || !z.has(path) || !/worksheets\//.test(path)) continue;
      const rows = [], cells = new Map();
      let r = 0;
      for (const row of all(xml(await z.text(path)), 'row')) {
        r = +row.getAttribute('r') || r + 1;
        let c = 0;
        const l = [];
        for (const x of row.children) {
          if (x.localName !== 'c') continue;
          const ref = /^([A-Z]+)/.exec(x.getAttribute('r') || '');
          c = ref ? [...ref[1]].reduce((n, q) => n * 26 + q.charCodeAt(0) - 64, 0) : c + 1;
          const kind = x.getAttribute('t'), val = kid(x, 'v'), raw = val ? val.textContent : '', is = kid(x, 'is');
          const v = kind === 's' ? strings[+raw] || '' : kind === 'inlineStr' ? (is ? words(is) : '') : kind === 'b' ? raw === '1' : kind === 'str' ? raw : kind === 'e' || raw === '' ? '' : +raw, fill = look[+x.getAttribute('s') || 0] || '';
          if (v === '' && !fill) continue;
          const q = { r, c, v, fill };
          l.push(q);
          cells.set(`${r},${c}`, q);
        }
        if (l.length) rows.push(l);
      }
      out.push({ name: s.getAttribute('name') || '', rows, at: (a, q) => cells.get(`${a},${q}`) });
    }
    return out;
  }

  Object.assign((PE.xlsx = PE.xlsx || {}), { read });
})();
