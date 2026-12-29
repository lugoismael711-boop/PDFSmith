/* Minimal .xlsx writer (no dependencies): styled header row, number and
 * date formats, column widths, frozen header, auto-filter, multiple sheets.
 * Files are packed into an uncompressed ZIP, which Excel opens normally. */
(function () {
  'use strict';
  const PE = (window.PE = window.PE || {});

  /* ---------- zip (store) ---------- */
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function zip(files) {
    const enc = new TextEncoder();
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const chunks = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // UTF-8 names
      local.setUint16(8, 0, true); // stored
      local.setUint16(10, dosTime, true);
      local.setUint16(12, dosDate, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, name.length, true);
      local.setUint16(28, 0, true);
      chunks.push(new Uint8Array(local.buffer), name, data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint16(10, 0, true);
      cen.setUint16(12, dosTime, true);
      cen.setUint16(14, dosDate, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, data.length, true);
      cen.setUint32(24, data.length, true);
      cen.setUint16(28, name.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cenSize = central.reduce((s, c) => s + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cenSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ---------- sheet xml ---------- */
  const xmlEsc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function colName(i) {
    let s = '';
    for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
    return s;
  }
  // style ids (see styles below)
  const ST = { text: 0, header: 1, num: 2, date: 3, totalText: 4, totalNum: 5, title: 6, int: 7, totalInt: 8, wrap: 9, top: 10, intTop: 11, dateTop: 12, stOpen: 13, stReady: 14, stClosed: 15, pct: 16, totalPct: 17, cDone: 18, cPart: 19, cNone: 20, center: 21, totalCenter: 22, bold: 23, pNone: 24, pAsked: 25, pSched: 26, pGoing: 27, pDone: 28, pProblem: 29,
    fHead: 30, fMid: 31, fText: 32, fBold: 33, fMoney: 34, fMoney2: 35, fMoneyb: 36, fMoney2b: 37, fPct: 38, fPctb: 39, fGray: 40, fKidNo: 41, fKid: 42 }; // (f: a form, ruled in black)
  const excelDate = (d) => d.getTime() / 86400000 + 25569 - d.getTimezoneOffset() / 1440;

  function cellXml(ref, v, style) {
    if (v == null || v === '') return style ? `<c r="${ref}" s="${style}"/>` : '';
    if (v && v.f) return `<c r="${ref}" s="${style == null ? ST.num : style}"><f>${xmlEsc(v.f)}</f><v>${v.v}</v></c>`; // (worked out in Excel: { f: its formula, v: what it comes to })
    if (v instanceof Date) return isNaN(v) ? '' : `<c r="${ref}" s="${style == null ? ST.date : style}"><v>${excelDate(v)}</v></c>`;
    if (typeof v === 'number') return isFinite(v) ? `<c r="${ref}" s="${style == null ? ST.num : style}"><v>${v}</v></c>` : '';
    return `<c r="${ref}" t="inlineStr" s="${style || 0}"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
  }

  /**
   * sheet: { name, columns:[{header,width,style}], rows:[[...]], styles?:[[...]] (per-cell overrides),
   *          title?: string, footer?: [{values, style}], rowHeights?: [points per data row],
   *          band?: [{col, span, text}] (under the title, above the headings: e.g. phases over their columns),
   *          plain?: true (no headings, title or filter: the rows as they are, the first one staying in sight; free: nor that),
   *          portrait?: true, merges?: ['A1:B1'], picks?: [{ ref, list }] (a list to pick from in those cells), titles?: [5, 6] (rows printed on every page),
   *          images?: [{row (data row index), col, bytes (JPEG), w, h (pixels)}] }
   */
  function sheetXml(sh) {
    const cols = sh.columns;
    let r = 1;
    const rowsXml = [];
    const band = sh.title && sh.band && sh.band.length ? sh.band.slice().sort((x, y) => x.col - y.col) : null;
    if (sh.title) {
      rowsXml.push(`<row r="${r}">${cellXml('A' + r, sh.title, ST.title)}</row>`);
      if (band) rowsXml.push(`<row r="${r + 1}">${band.map((b) => cellXml(colName(b.col) + (r + 1), b.text, ST.header)).join('')}</row>`);
      r += 2;
    }
    const headerRow = sh.plain ? r - 1 : r;
    if (!sh.plain) rowsXml.push(`<row r="${r++}">${cols.map((c, i) => cellXml(colName(i) + headerRow, c.header, ST.header)).join('')}</row>`);
    sh.rows.forEach((row, k) => {
      const st = (sh.styles && sh.styles[k]) || [];
      const ht = sh.rowHeights && sh.rowHeights[k];
      rowsXml.push(`<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${row.map((v, i) => cellXml(colName(i) + r, v, st[i] != null ? st[i] : cols[i].style)).join('')}</row>`);
      r++;
    });
    sh.firstDataRow0 = headerRow; // zero-based row of the first data row (for pictures)
    for (const f of sh.footer || []) {
      rowsXml.push(`<row r="${r}">${f.values.map((v, i) => cellXml(colName(i) + r, v, (f.styles && f.styles[i]) != null ? f.styles[i] : typeof v === 'number' ? ST.totalNum : ST.totalText)).join('')}</row>`);
      r++;
    }
    const last = colName(cols.length - 1);
    const lastDataRow = headerRow + sh.rows.length;
    const merges = band ? band.filter((b) => b.span > 1).map((b) => `${colName(b.col)}${headerRow - 1}:${colName(b.col + b.span - 1)}${headerRow - 1}`) : [];
    merges.push(...(sh.merges || []));
    const picks = sh.picks || [];
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' + // printing: all columns across one page
      `<sheetViews><sheetView workbookViewId="0"${sh.index === 0 ? ' tabSelected="1"' : ''}>${sh.free ? '' : `<pane ySplit="${headerRow || 1}" topLeftCell="A${(headerRow || 1) + 1}" activePane="bottomLeft" state="frozen"/>`}</sheetView></sheetViews>` +
      `<cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width || 12}" customWidth="1"/>`).join('')}</cols>` +
      `<sheetData>${rowsXml.join('')}</sheetData>` +
      (sh.rows.length && !sh.plain ? `<autoFilter ref="A${headerRow}:${last}${lastDataRow}"/>` : '') +
      (merges.length ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '') +
      (picks.length ? `<dataValidations count="${picks.length}">${picks.map((q) => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${q.ref}"><formula1>"${xmlEsc(q.list)}"</formula1></dataValidation>`).join('')}</dataValidations>` : '') +
      '<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
      `<pageSetup orientation="${sh.portrait ? 'portrait' : 'landscape'}" fitToWidth="1" fitToHeight="0"/>` +
      (sh.images && sh.images.length ? '<drawing r:id="rId1"/>' : '') +
      '</worksheet>';
  }

  /** Pictures sitting inside cells (each moves and sizes with its cell). */
  function drawingXml(sh, firstImage) {
    const EMU = 9525, pad = 4 * EMU;
    const pics = sh.images.map((im, k) => {
      const row = sh.firstDataRow0 + im.row, cx = Math.round(im.w * EMU), cy = Math.round(im.h * EMU);
      return '<xdr:twoCellAnchor editAs="oneCell">' +
        `<xdr:from><xdr:col>${im.col}</xdr:col><xdr:colOff>${pad}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${pad}</xdr:rowOff></xdr:from>` +
        `<xdr:to><xdr:col>${im.col}</xdr:col><xdr:colOff>${pad + cx}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${pad + cy}</xdr:rowOff></xdr:to>` +
        `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${k + 2}" name="Photo ${k + 1}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
        `<xdr:blipFill><a:blip r:embed="rId${k + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
        `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>` +
        '<xdr:clientData/></xdr:twoCellAnchor>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      pics + '</xdr:wsDr>';
  }

  const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="6"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm"/><numFmt numFmtId="166" formatCode="#,##0"/><numFmt numFmtId="167" formatCode="yyyy-mm-dd"/><numFmt numFmtId="168" formatCode="#,##0_);(#,##0);&quot;-&quot;_)"/><numFmt numFmtId="169" formatCode="#,##0.00_);(#,##0.00);&quot;-&quot;_)"/></numFmts>' +
    '<fonts count="7"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="14"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF9C0006"/><name val="Calibri"/><family val="2"/></font>' + // 4 open (dark red)
    '<font><b/><sz val="11"/><color rgb="FF9C5700"/><name val="Calibri"/><family val="2"/></font>' + // 5 ready (dark orange)
    '<font><b/><sz val="11"/><color rgb="FF006100"/><name val="Calibri"/><family val="2"/></font></fonts>' + // 6 closed (dark green)
    '<fills count="14"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1F4E79"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFC7CE"/><bgColor indexed="64"/></patternFill></fill>' + // 4 light red
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFEB9C"/><bgColor indexed="64"/></patternFill></fill>' + // 5 light orange
    '<fill><patternFill patternType="solid"><fgColor rgb="FFC6EFCE"/><bgColor indexed="64"/></patternFill></fill>' + // 6 light green
    ['9DC3E6', 'FFFF00', 'FFC000', '00B050', 'FF0000', 'F2F2F2', 'D9D9D9'].map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('') + '</fills>' + // 7–11 a schedule's: asked, scheduled, ongoing, complete, problem; 12–13 a form's headings
    '<borders count="4"><border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left/><right/><top style="thin"><color auto="1"/></top><bottom style="double"><color auto="1"/></bottom><diagonal/></border>' +
    `<border>${['left', 'right', 'top', 'bottom'].map((k) => `<${k} style="thin"><color rgb="FFBFBFBF"/></${k}>`).join('')}<diagonal/></border>` +
    `<border>${['left', 'right', 'top', 'bottom'].map((k) => `<${k} style="thin"><color auto="1"/></${k}>`).join('')}<diagonal/></border></borders>` +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="43">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' + // 0 text
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>' + // 1 header
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' + // 2 number
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' + // 3 date
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' + // 4 total text
    '<xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"/>' + // 5 total number
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' + // 6 title
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' + // 7 integer
    '<xf numFmtId="166" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"/>' + // 8 total integer
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment wrapText="1" vertical="top"/></xf>' + // 9 wrap
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>' + // 10 top
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>' + // 11 integer, top
    '<xf numFmtId="167" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>' + // 12 date, top
    '<xf numFmtId="0" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top"/></xf>' + // 13 Open
    '<xf numFmtId="0" fontId="5" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top"/></xf>' + // 14 Ready for review
    '<xf numFmtId="0" fontId="6" fillId="6" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top"/></xf>' + // 15 Closed
    '<xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' + // 16 percent
    '<xf numFmtId="9" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"/>' + // 17 total percent
    '<xf numFmtId="0" fontId="6" fillId="6" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center"/></xf>' + // 18 all done (green)
    '<xf numFmtId="0" fontId="5" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center"/></xf>' + // 19 partly done (amber)
    '<xf numFmtId="0" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center"/></xf>' + // 20 none done (red)
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center"/></xf>' + // 21 centered
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' + // 22 total, centered
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' + // 23 bold
    [0, 7, 8, 9, 10, 11].map((f) => `<xf numFmtId="0" fontId="0" fillId="${f}" borderId="2" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`).join('') + // 24–29 a schedule's apartment, by its status
    [[0, 2, 12, 'horizontal="center" wrapText="1"'], [0, 0, 0, 'horizontal="center"'], [0, 0, 0, 'wrapText="1"'], [0, 2, 0, 'wrapText="1"'], [168, 0, 0], [169, 0, 0], [168, 2, 0], [169, 2, 0], [9, 0, 0], [9, 2, 0], [0, 2, 13, 'wrapText="1"'], [0, 0, 0, 'horizontal="right"'], [0, 0, 0, 'horizontal="left" indent="2" wrapText="1"']].map(([n, f, b, a]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${b}" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${a ? ` ${a}` : ''}/></xf>`).join('') + // 30–42 a form: heading, middle, text, bold, amounts (whole, with cents, bold), percents, section, sub-number, sub-line
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  function workbook(sheets) {
    sheets.forEach((s, i) => (s.index = i));
    const safe = (n) => xmlEsc(String(n).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    const sheetFiles = sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) })); // also sets firstDataRow0
    // pictures: one drawing per sheet that has any, images numbered across the workbook
    const extra = [], drawn = [];
    let img = 0;
    sheets.forEach((s, i) => {
      if (!s.images || !s.images.length) return;
      const d = drawn.length + 1;
      drawn.push(d);
      extra.push({ name: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`, data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${d}.xml"/></Relationships>` });
      extra.push({ name: `xl/drawings/drawing${d}.xml`, data: drawingXml(s) });
      extra.push({ name: `xl/drawings/_rels/drawing${d}.xml.rels`, data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        s.images.map((im, k) => `<Relationship Id="rId${k + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${img + k + 1}.jpeg"/>`).join('') + '</Relationships>' });
      s.images.forEach((im, k) => extra.push({ name: `xl/media/image${img + k + 1}.jpeg`, data: im.bytes }));
      img += s.images.length;
    });
    const files = [
      {
        name: '[Content_Types].xml',
        data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
          (img ? '<Default Extension="jpeg" ContentType="image/jpeg"/>' : '') +
          drawn.map((d) => `<Override PartName="/xl/drawings/drawing${d}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join('') +
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
          '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
          sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
          '</Types>',
      },
      {
        name: '_rels/.rels',
        data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
          '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>',
      },
      {
        name: 'docProps/core.xml',
        data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
          `<dc:creator>PDFSmith</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`,
      },
      {
        name: 'xl/workbook.xml',
        data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          `<sheets>${sheets.map((s, i) => `<sheet name="${safe(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>` +
          (sheets.some((s) => s.titles || (s.rows.length && !s.plain)) ? `<definedNames>${sheets.filter((s) => s.rows.length && !s.plain).map((s, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${s.index}" hidden="1">'${safe(s.name)}'!$A$${s.title ? 3 : 1}:$${colName(s.columns.length - 1)}$${(s.title ? 3 : 1) + s.rows.length}</definedName>`).join('')}${sheets.filter((s) => s.titles).map((s) => `<definedName name="_xlnm.Print_Titles" localSheetId="${s.index}">'${safe(s.name)}'!$${s.titles[0]}:$${s.titles[1]}</definedName>`).join('')}</definedNames>` : '') +
          '</workbook>',
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
          `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      },
      { name: 'xl/styles.xml', data: STYLES },
      ...sheetFiles,
      ...extra,
    ];
    return zip(files);
  }

  PE.xlsx = { workbook, ST, zip };
})();
