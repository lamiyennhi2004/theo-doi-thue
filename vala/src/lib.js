/* ===================== TIỆN ÍCH ===================== */
const U = (() => {
  const norm = s => String(s == null ? '' : s).replace(/Đ/g, 'D').replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  function num(v) {
    if (typeof v === 'number') return v; if (v == null || v === '') return 0;
    const raw = String(v).trim(); let s = raw.replace(/[^\d.,\-]/g, ''); const neg = /^-|^\(.*\)$/.test(raw); s = s.replace(/-/g, '');
    const d = s.indexOf('.') >= 0, c = s.indexOf(',') >= 0;
    if (d && c) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (d) { if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); }
    else if (c) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    const n = Number(s) || 0; return neg ? -n : n;
  }
  function toDate(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return isNaN(v) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate());
    if (typeof v === 'number') { if (v < 20000 || v > 80000) return null; const d = new Date(Math.round((v - 25569) * 864e5)); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }
    const s = String(v); let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{4})/); if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    m = norm(s).match(/NGAY\s*(\d{1,2})\s*THANG\s*(\d{1,2})\s*NAM\s*(\d{4})/); if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    return null;
  }
  const pad = n => (n < 10 ? '0' : '') + n;
  const dmy = d => d ? pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() : '';
  const vnd = n => (n == null || n === '' || isNaN(n)) ? '–' : Math.round(Number(n)).toLocaleString('vi-VN');
  const stripNo = s => String(s == null ? '' : s).trim().replace(/\.0+$/, '').replace(/^0+(?=\d)/, '');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** kỳ kê khai: mode 'Q' (quý) hoặc 'M' (tháng) */
  const kyOfDate = (d, mode) => mode === 'M' ? pad(d.getMonth() + 1) + '/' + d.getFullYear() : 'Q' + (Math.floor(d.getMonth() / 3) + 1) + '/' + d.getFullYear();
  function kyNorm(s, mode) {
    const t = norm(s); if (!t) return '';
    let m = t.match(/^(?:Q|QUY)\s*([1-4]|I{1,3}|IV)\s*[\/\-.\s]\s*(\d{4})$/);
    if (m) { const q = { I: 1, II: 2, III: 3, IV: 4 }[m[1]] || +m[1]; return mode === 'M' ? '' : 'Q' + q + '/' + m[2]; }
    m = t.match(/^(?:T|THANG)?\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})$/);
    if (m && +m[1] >= 1 && +m[1] <= 12) return mode === 'M' ? pad(+m[1]) + '/' + m[2] : 'Q' + Math.ceil(+m[1] / 3) + '/' + m[2];
    return '';
  }
  const kyYear = k => +String(k).slice(-4);
  const kyList = (y, mode) => mode === 'M' ? Array.from({ length: 12 }, (_, i) => pad(i + 1) + '/' + y) : [1, 2, 3, 4].map(q => 'Q' + q + '/' + y);
  const kyLabel = k => /^Q/.test(k) ? 'Quý ' + k.slice(1) : 'Tháng ' + k;
  const kyMonths = k => /^Q/.test(k) ? [1, 2, 3].map(i => (+k[1] - 1) * 3 + i) : [+k.slice(0, 2)];
  return { norm, num, toDate, pad, dmy, vnd, stripNo, esc, kyOfDate, kyNorm, kyYear, kyList, kyLabel, kyMonths };
})();

/* ===================== ĐỌC / GHI EXCEL (.xlsx) bằng JSZip ===================== */
const XL = (() => {
  const colIdx = ref => { let n = 0; const m = ref.match(/^[A-Z]+/)[0]; for (const ch of m) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const colName = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
  const parse = s => new DOMParser().parseFromString(s, 'application/xml');
  const tags = (el, n) => Array.from(el.getElementsByTagNameNS('*', n));
  const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
  async function read(buf) {
    if (!window.JSZip) throw new Error('Thiếu thư viện JSZip');
    let zip; try { zip = await JSZip.loadAsync(buf); } catch (e) { throw new Error('Không phải file .xlsx (file .xls đời cũ: mở bằng Excel rồi Lưu thành .xlsx)'); }
    const txt = async p => { const f = zip.file(p) || zip.file(p.replace(/^\//, '')); return f ? f.async('string') : null; };
    const wb = parse(await txt('xl/workbook.xml'));
    const relX = await txt('xl/_rels/workbook.xml.rels'), rels = {};
    if (relX) tags(parse(relX), 'Relationship').forEach(r => rels[r.getAttribute('Id')] = r.getAttribute('Target'));
    const ss = []; const ssx = await txt('xl/sharedStrings.xml');
    if (ssx) tags(parse(ssx), 'si').forEach(si => { let t = ''; tags(si, 't').forEach(x => { if (!x.parentNode || x.parentNode.localName !== 'rPh') t += x.textContent; }); ss.push(t); });
    const isDateStyle = []; const stx = await txt('xl/styles.xml');
    if (stx) {
      const st = parse(stx), fm = {};
      tags(st, 'numFmt').forEach(n => fm[+n.getAttribute('numFmtId')] = n.getAttribute('formatCode') || '');
      const xfs = tags(st, 'cellXfs')[0];
      if (xfs) Array.from(xfs.childNodes).filter(n => n.localName === 'xf').forEach((x, i) => {
        const id = +x.getAttribute('numFmtId'), code = (fm[id] || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
        isDateStyle[i] = DATE_IDS.has(id) || (fm[id] != null && /[dy]/i.test(code) && !/^[#0.,\s%]*$/.test(code));
      });
    }
    const out = [];
    for (const s of tags(wb, 'sheet')) {
      const name = s.getAttribute('name'), rid = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id');
      let tg = rels[rid]; if (!tg) continue; tg = tg.replace(/^\/?xl\//, '').replace(/^\//, '');
      const x = await txt('xl/' + tg); if (!x) continue;
      const doc = parse(x), rows = [];
      tags(doc, 'row').forEach(r => {
        const ri = +r.getAttribute('r') - 1; const row = rows[ri] = rows[ri] || [];
        Array.from(r.childNodes).filter(c => c.localName === 'c').forEach((c, k) => {
          const ref = c.getAttribute('r'), ci = ref ? colIdx(ref) : k, t = c.getAttribute('t'), sIdx = +(c.getAttribute('s') || 0);
          const vEl = tags(c, 'v')[0]; let v = vEl ? vEl.textContent : null;
          if (t === 's') v = ss[+v]; else if (t === 'inlineStr') v = tags(c, 't').map(z => z.textContent).join('');
          else if (t === 'b') v = v === '1'; else if (t === 'str' || t === 'e') { }
          else if (v != null && v !== '') { v = +v; if (isDateStyle[sIdx]) { const d = new Date(Math.round((v - 25569) * 864e5)); v = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); } }
          if (v != null && v !== '') row[ci] = v;
        });
      });
      tags(doc, 'mergeCell').forEach(m => { // lấp giá trị ô gộp
        const [a, b] = m.getAttribute('ref').split(':'); if (!b) return;
        const r1 = +a.match(/\d+/)[0] - 1, r2 = +b.match(/\d+/)[0] - 1, c1 = colIdx(a), c2 = colIdx(b), v = (rows[r1] || [])[c1];
        if (v == null || r2 - r1 > 3) return;
        for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { rows[r] = rows[r] || []; if (rows[r][c] == null) rows[r][c] = v; }
      });
      for (let i = 0; i < rows.length; i++) rows[i] = rows[i] || [];
      out.push({ name, rows });
    }
    return out;
  }
  /* ---- GHI ---- */
  const X = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const serial = d => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5;
  // style ids
  const S = { def: 0, head: 1, num: 2, date: 3, txt: 4, title: 5, totN: 6, totT: 7, note: 8, kpiH: 9, kpiV: 10, sec: 11, numB: 12, txtC: 13, inp: 14, red: 15 };
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0;[Red]\\-#,##0;&quot;-&quot;"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="7"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="15"/><color rgb="FFB91C1C"/><name val="Arial"/></font><font><i/><sz val="10"/><color rgb="FF6B7280"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font><font><b/><sz val="12"/><color rgb="FFB91C1C"/><name val="Arial"/></font></fonts>
<fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFB91C1C"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDECEC"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF7D6"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3F4F6"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD1D5DB"/></left><right style="thin"><color rgb="FFD1D5DB"/></right><top style="thin"><color rgb="FFD1D5DB"/></top><bottom style="thin"><color rgb="FFD1D5DB"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="16">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="0"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="5" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="49" fontId="0" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="164" fontId="1" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  /** sheet: {name, rows:[[cell]], cols:[width], merges:['A1:H1'], freeze:{row,col}, filter:'A4:P4', heights:{r:h}}
   *  cell: null | value | {v, f, s, t} */
  function sheetXml(sh) {
    let maxC = 0; const rowsX = [];
    sh.rows.forEach((row, ri) => {
      if (!row) return; const cells = [];
      row.forEach((c, ci) => {
        if (c == null) return; if (typeof c !== 'object' || c instanceof Date) c = { v: c };
        const ref = colName(ci) + (ri + 1); let s = c.s != null ? c.s : 0, v = c.v, inner = '', t = '';
        if (v instanceof Date) { v = serial(v); if (c.s == null) s = S.date; }
        if (c.f) { inner = '<f>' + X(c.f) + '</f>'; if (typeof v === 'string') { t = ' t="str"'; inner += '<v>' + X(v) + '</v>'; } else if (v != null && v !== '' && !isNaN(v)) inner += '<v>' + v + '</v>'; }
        else if (typeof v === 'number') { if (!isFinite(v)) return; inner = '<v>' + v + '</v>'; }
        else if (typeof v === 'boolean') { t = ' t="b"'; inner = '<v>' + (v ? 1 : 0) + '</v>'; }
        else if (v == null || v === '') { if (!s) return; }
        else { t = ' t="inlineStr"'; inner = '<is><t xml:space="preserve">' + X(v) + '</t></is>'; }
        maxC = Math.max(maxC, ci + 1); cells.push('<c r="' + ref + '"' + (s ? ' s="' + s + '"' : '') + t + '>' + inner + '</c>');
      });
      const h = sh.heights && sh.heights[ri + 1];
      rowsX.push('<row r="' + (ri + 1) + '"' + (h ? ' ht="' + h + '" customHeight="1"' : '') + '>' + cells.join('') + '</row>');
    });
    const fz = sh.freeze ? `<sheetViews><sheetView workbookViewId="0"${sh.tab ? ' tabSelected="1"' : ''}><pane ${sh.freeze.col ? 'xSplit="' + sh.freeze.col + '" ' : ''}ySplit="${sh.freeze.row}" topLeftCell="${colName(sh.freeze.col || 0)}${sh.freeze.row + 1}" activePane="${sh.freeze.col ? 'bottomRight' : 'bottomLeft'}" state="frozen"/></sheetView></sheetViews>` : `<sheetViews><sheetView workbookViewId="0"${sh.tab ? ' tabSelected="1"' : ''}/></sheetViews>`;
    const cols = sh.cols ? '<cols>' + sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>' : '';
    const mg = sh.merges && sh.merges.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => '<mergeCell ref="' + m + '"/>').join('')}</mergeCells>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${fz}<sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rowsX.join('')}</sheetData>${sh.filter ? '<autoFilter ref="' + sh.filter + '"/>' : ''}${mg}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sh.landscape ? 'landscape' : 'portrait'}" fitToHeight="0"/></worksheet>`;
  }
  async function write(sheets) {
    const z = new JSZip();
    z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
    z.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`);
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    z.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>So theo doi thue GTGT</dc:title><dc:creator>Theo doi thue</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
    z.file('docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Excel</Application></Properties>`);
    const dn = sheets.map((s, i) => s.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${s.name.replace(/'/g, "''")}'!$${s.filter.replace(':', ':$').replace(/([A-Z]+)(\d+)/g, '$1$$$2')}</definedName>` : '').join('');
    z.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="${Math.max(0, sheets.findIndex(s => s.tab))}"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${X(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${dn ? '<definedNames>' + dn + '</definedNames>' : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
    z.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    z.file('xl/styles.xml', STYLES);
    sheets.forEach((s, i) => z.file('xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(s)));
    return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', compression: 'DEFLATE' });
  }
  return { read, write, S, colName };
})();

/* ===================== NHẬN DIỆN & ĐỌC BẢNG KÊ HÓA ĐƠN ===================== */
const PARSE = (() => {
  const N = U.norm;
  function findHeader(rows) {
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const r = (rows[i] || []).map(N);
      if (r.some(x => /^(SO HOA DON|SO HD|SO HĐ)\b|^SO$/.test(x) || x === 'SO HOA DON') && r.some(x => /NGAY/.test(x))) return i;
    }
    for (let i = 0; i < Math.min(rows.length, 40); i++) if ((rows[i] || []).map(N).some(x => /SO HOA DON|SO HD\b/.test(x))) return i;
    return -1;
  }
  const isData = r => (r || []).some(v => v instanceof Date || (typeof v === 'number' && v > 1000));
  function headNames(rows, h) {
    const w = Math.max(...[h - 1, h, h + 1].map(i => (rows[i] || []).length));
    const sub = rows[h + 1] && !isData(rows[h + 1]) ? rows[h + 1] : null, up = rows[h - 1] || [];
    return Array.from({ length: w }, (_, j) => {
      const a = N(rows[h][j]), b = sub ? N(sub[j]) : '', u = N(up[j]);
      let s = [a, b].filter(Boolean).join(' ');
      if (u && u !== a && !/^\d+$/.test(u) && u.length < 40 && (b || /^(MST|MA SO THUE|TEN|DIA CHI)/.test(a))) s = u + ' ' + s;
      return s;
    });
  }
  function finder(H) {
    return (tests, not) => { for (const t of tests) for (let j = 0; j < H.length; j++) { const x = H[j]; if (!x) continue; if (not && not.test(x)) continue; if (typeof t === 'function' ? t(x) : x.indexOf(t) >= 0) return j; } return -1; };
  }
  /** hint: 'ban' | 'mua' | ''; mst: MST công ty (để đoán chiều khi file có cả người mua, người bán) */
  function parseSheet(rows, hint, mst) {
    let soft = ''; if (/\?$/.test(hint || '')) { soft = hint.slice(0, -1); hint = ''; } // gợi ý mềm theo tên thư mục
    const NR = (rows.slice(0, 40).map(r => (r || []).map(N).join(' '))).join(' | ');
    // chứng từ "Giảm giá hàng mua" (AMIS): danh sách hóa đơn chiết khấu thương mại bên mua
    if (/GIAM GIA HANG MUA|CHIET KHAU THUONG MAI CUA/.test(NR)) {
      const hg = rows.slice(0, 20).findIndex(r => (r || []).map(N).some(x => /^SO HOA DON/.test(x)));
      if (hg >= 0) {
        const H = (rows[hg] || []).map(N), f = finder(H), c = { no: f(['SO HOA DON']), d: f(['NGAY HOA DON', 'NGAY HACH TOAN', x => /^NGAY/.test(x)]), name: f(['NHA CUNG CAP', 'TEN NHA CUNG CAP', 'DOI TUONG']), amt: f(['TONG TIEN THANH TOAN', 'SO TIEN', 'THANH TIEN']), ct: f(['SO CHUNG TU']) };
        const items = [];
        for (let i = hg + 1; i < rows.length; i++) { const r = rows[i] || [], no = U.stripNo(r[c.no]); if (!no || !/\d/.test(no)) continue; items.push({ no, date: U.toDate(r[c.d]), name: String(r[c.name] || '').trim(), amt: Math.abs(U.num(r[c.amt])), ct: c.ct >= 0 ? String(r[c.ct] || '').trim() : '' }); }
        return { kind: 'ckm', items };
      }
    }
    // thuế đã nộp
    const hn = rows.slice(0, 20).findIndex(r => (r || []).map(N).some(x => /NGAY NOP/.test(x)) && (r || []).map(N).some(x => /SO TIEN/.test(x)));
    if (hn >= 0 && hint !== 'ban' && hint !== 'mua') {
      const H = (rows[hn] || []).map(N), f = finder(H);
      const c = { d: f(['NGAY NOP']), ky: f(['KY THUE', 'KY']), loai: f(['LOAI THUE', 'LOAI']), amt: f(['SO TIEN']), ct: f(['SO CHUNG TU', 'CHUNG TU']), note: f(['GHI CHU']) };
      const items = [];
      for (let i = hn + 1; i < rows.length; i++) {
        const r = rows[i] || [], a = U.num(r[c.amt]); if (!a) continue;
        if (c.loai >= 0 && r[c.loai] && !/GTGT|VAT/.test(N(r[c.loai]))) continue;
        items.push({ date: U.toDate(r[c.d]), ky: String(r[c.ky] || '').trim(), amt: a, ct: c.ct >= 0 ? String(r[c.ct] || '').trim() : '', note: c.note >= 0 ? String(r[c.note] || '').trim() : '' });
      }
      return { kind: 'nop', items };
    }
    const h = findHeader(rows); if (h < 0) return null;
    const H = headNames(rows, h), f = finder(H);
    const noTax = /MST|MA SO THUE/;
    const c = {
      mau: f(['KY HIEU MAU', 'MAU SO']),
      kh: f(['KY HIEU HOA DON', 'KY HIEU HD', x => /KY HIEU/.test(x) && !/MAU/.test(x)]),
      no: f([x => /^(THONG TIN HOA DON )?SO HOA DON$|^SO HD$/.test(x), 'SO HOA DON', 'SO HD'], /NGAY|KY HIEU|MAU/),
      date: f(['NGAY LAP', 'NGAY HOA DON', 'NGAY HD', 'NGAY, THANG', 'NGAY THANG', x => /^NGAY/.test(x)], /NGAY KY|NGAY CAP|NOP/),
      buyer: f([x => /NGUOI MUA/.test(x) && /TEN/.test(x), x => /NGUOI MUA|KHACH HANG|DON VI MUA/.test(x) && !noTax.test(x) && !/DIA CHI/.test(x)]),
      bmst: f([x => /MUA|KHACH HANG/.test(x) && noTax.test(x)]),
      seller: f([x => /NGUOI BAN/.test(x) && /TEN/.test(x), x => /NGUOI BAN|DON VI BAN|NHA CUNG CAP/.test(x) && !noTax.test(x) && !/DIA CHI/.test(x)]),
      smst: f([x => /BAN|NHA CUNG CAP/.test(x) && noTax.test(x)]),
      anyMst: f([x => /^(MST|MA SO THUE)/.test(x)]),
      item: f(['MAT HANG', 'TEN HANG', 'NOI DUNG', 'DIEN GIAI', 'TEN DICH VU']),
      val: f(['CHUA THUE', 'CHUA CO THUE', 'DOANH SO', 'DOANH THU', 'GIA TRI HHDV', x => /GIA TRI|THANH TIEN/.test(x) && !/THANH TOAN|THUE/.test(x)], /THUE SUAT/),
      vat: f(['TIEN THUE', 'THUE GTGT', x => /^THUE$/.test(x)], /SUAT|CHUA|TRUOC|KY/),
      rate: f(['THUE SUAT']),
      status: f(['TRANG THAI', 'TINH CHAT']),
      ky: [f(['KY KE KHAI'], /THEO NGAY/), f(['KY DA KE KHAI']), f(['KY TINH'])].filter(x => x >= 0),
      skip: f(['KHONG TINH']), note: f(['GHI CHU']), src: f(['NGUON FILE', 'NGUON']), ck: f(['CHIET KHAU']), pl: f(['PHAN LOAI'])
    };
    if (c.no < 0 || c.date < 0) return null;
    // xác định chiều
    let kind = hint;
    if (!kind) {
      const hasB = c.buyer >= 0 || c.bmst >= 0 || /DOANH SO|DOANH THU|BAN RA/.test(NR), hasS = c.seller >= 0 || c.smst >= 0 || /MUA VAO/.test(NR);
      if (hasB && !hasS) kind = 'ban'; else if (hasS && !hasB) kind = 'mua';
      else if (hasS && hasB && mst) {
        const m = String(mst).replace(/\D/g, ''); let sb = 0, ss = 0;
        for (let i = h + 1; i < Math.min(rows.length, h + 30); i++) { const r = rows[i] || []; if (c.smst >= 0 && String(r[c.smst] || '').replace(/\D/g, '') === m) sb++; if (c.bmst >= 0 && String(r[c.bmst] || '').replace(/\D/g, '') === m) ss++; }
        kind = sb > ss ? 'ban' : ss > sb ? 'mua' : (/BAN RA/.test(NR) ? 'ban' : /MUA VAO/.test(NR) ? 'mua' : '');
      } else if (/BAN RA/.test(NR)) kind = 'ban'; else if (/MUA VAO/.test(NR)) kind = 'mua';
    }
    if (!kind) kind = soft;
    if (!kind) return { kind: '', items: [], why: 'Không đoán được file bán ra hay mua vào' };
    const pname = kind === 'ban' ? c.buyer : c.seller, pmst = kind === 'ban' ? (c.bmst >= 0 ? c.bmst : c.anyMst) : (c.smst >= 0 ? c.smst : c.anyMst);
    const lines = [];
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i] || [], d = U.toDate(r[c.date]); const noRaw = r[c.no];
      if (!d || noRaw == null || String(noRaw).trim() === '') continue;
      const no = U.stripNo(noRaw); if (!/\d/.test(no)) continue;
      let kh = c.kh >= 0 ? String(r[c.kh] || '').trim() : '';
      if (c.mau >= 0 && c.mau !== c.kh && r[c.mau] != null && kh && String(kh).indexOf(String(r[c.mau]).trim()) !== 0 && /^\d$/.test(String(r[c.mau]).trim())) kh = String(r[c.mau]).trim() + kh;
      let rate = c.rate >= 0 && r[c.rate] != null ? String(r[c.rate]).replace(/\s/g, '') : '';
      if (/^0?\.\d+$/.test(rate)) rate = Math.round(Number(rate) * 100) + '%';
      const kyRaw = c.ky.map(j => r[j]).find(v => v != null && String(v).trim() !== '');
      lines.push({ kh, no, date: d, name: pname >= 0 ? String(r[pname] || '').trim() : '', mst: pmst >= 0 ? String(r[pmst] == null ? '' : r[pmst]).trim().replace(/\.0+$/, '') : '',
        item: c.item >= 0 ? String(r[c.item] || '').trim() : '', val: U.num(r[c.val]), vat: c.vat >= 0 ? U.num(r[c.vat]) : 0, rate,
        status: c.status >= 0 ? String(r[c.status] || '').trim() : '', ky: kyRaw != null ? String(kyRaw).trim() : '',
        skip: c.skip >= 0 && /^X$|^CO$|^1$|^TRUE$/.test(N(r[c.skip])), note: c.note >= 0 ? String(r[c.note] || '').trim() : '', src: c.src >= 0 ? String(r[c.src] || '').trim() : '', ck: c.ck >= 0 ? U.num(r[c.ck]) : 0, pl: c.pl >= 0 ? String(r[c.pl] || '').trim() : '' });
    }
    lines.forEach(l => { if (l.ck > 0 && l.val > 0 && Math.abs(l.ck - l.val) <= 1) { l.val = -l.val; l.vat = -Math.abs(l.vat); l.ckInv = true; if (!l.note) l.note = 'HĐ chiết khấu thương mại – web tự ghi số âm'; } });
    if (kind === 'ban') { // gộp theo hóa đơn
      const G = new Map();
      lines.forEach(l => { const k = l.kh + '|' + l.no; const g = G.get(k); if (!g) G.set(k, Object.assign({}, l, { lines: 1 })); else { g.val += l.val; g.vat += l.vat; g.lines++; if (!g.status && l.status) g.status = l.status; } });
      return { kind, items: [...G.values()].map(g => Object.assign(g, { val: Math.round(g.val), vat: Math.round(g.vat) })) };
    }
    return { kind, items: lines.map(l => Object.assign(l, { val: Math.round(l.val), vat: Math.round(l.vat) })) };
  }
  /** trạng thái không tính thuế */
  const badStatus = s => /HUY|XOA BO|BI THAY THE|DA THAY THE|DA BI THAY/.test(N(s)) && !/DIEU CHINH/.test(N(s)) || /^(DA HUY|HUY)$/.test(N(s));
  async function file(f, hint, mst) { return sheets(await XL.read(await f.arrayBuffer()), hint, mst); }
  function sheets(sheets, hint, mst) {
    const res = [];
    for (const s of sheets) {
      const nm = N(s.name);
      const h = hint || (/BAN RA/.test(nm) ? 'ban' : /MUA VAO/.test(nm) ? 'mua' : '');
      if (/NHAT KY|BANG TONG|THONG TIN|CHI TIET HANG|^_/.test(nm)) continue;
      const p = parseSheet(s.rows, /DA NOP/.test(nm) ? '' : h, mst); if (p && p.kind && p.items.length) res.push(Object.assign(p, { sheet: s.name }));
    }
    return res;
  }
  return { parseSheet, file, sheets, badStatus };
})();

/* ===================== SỔ THUẾ (1 công ty, 1 năm) ===================== */
const BOOK = (() => {
  const SH = { info: 'Thông tin', ban: 'Bán ra', mua: 'Mua vào', nop: 'Thuế đã nộp', tong: 'Bảng tổng' };
  const fileName = y => 'SO THUE ' + y + '.xlsx';
  const blank = (info, y) => ({ info: Object.assign({ ten: '', mst: '', diachi: '', ky: 'Q', dauNam: 0 }, info), year: y, ban: [], mua: [], nop: [] });
  const keyBan = x => (x.kh || '') + '|' + U.stripNo(x.no);
  const keyMua = x => U.stripNo(x.no) + '|' + String(x.mst || '').replace(/\s/g, '');
  async function load(fh, y) {
    const f = await fh.getFile(), sheets = await XL.read(await f.arrayBuffer());
    const b = blank({}, y), get = n => sheets.find(s => s.name === n);
    const inf = get(SH.info);
    if (inf) inf.rows.forEach(r => {
      const k = U.norm(r[0]), v = r[1];
      if (/^TEN CONG TY|^TEN DOANH NGHIEP/.test(k)) b.info.ten = String(v || '').trim(); else if (/^MA SO THUE|^MST/.test(k)) b.info.mst = String(v || '').trim().replace(/\.0+$/, '');
      else if (/^DIA CHI/.test(k)) b.info.diachi = String(v || '').trim(); else if (/^KY KE KHAI/.test(k)) b.info.ky = /THANG/.test(U.norm(v)) ? 'M' : 'Q';
      else if (/^KHAU TRU/.test(k)) b.info.dauNam = U.num(v); else if (/^GOOGLE SHEET/.test(k)) b.info.sheet = String(v || '').trim(); else if (/^SHEET LAM GOC/.test(k)) b.info.sheetGoc = /^(X|CO|1|TRUE)$/.test(U.norm(v)); else if (/^MST TRA HANG/.test(k)) b.info.traHang = String(v || '').split(/[,;\s]+/).filter(Boolean); else if (/^NAM/.test(k) && +v) b.year = +v;
    });
    const p = s => { const sh = get(s); return sh ? PARSE.parseSheet(sh.rows, s === SH.ban ? 'ban' : s === SH.mua ? 'mua' : '', b.info.mst) : null; };
    const pb = p(SH.ban), pm = p(SH.mua), pn = p(SH.nop);
    b.ban = pb && pb.kind === 'ban' ? pb.items : []; b.mua = pm && pm.kind === 'mua' ? pm.items : []; b.nop = pn && pn.kind === 'nop' ? pn.items : [];
    normalize(b); return b;
  }
  function normalize(b) {
    const m = b.info.ky;
    b.mua.forEach(x => { x.ky = U.kyNorm(x.ky, m); if (x.ky === U.kyOfDate(x.date, m)) x.ky = ''; });
    b.nop.forEach(x => { x.ky = U.kyNorm(x.ky, m) || x.ky; });
  }
  const kyMua = (x, m) => x.ky || U.kyOfDate(x.date, m);
  /** tính bảng tổng */
  function calc(b) {
    const m = b.info.ky, y = b.year, M = Array.from({ length: 12 }, (_, i) => ({ m: i + 1, banSo: 0, banDs: 0, ra: 0, muaSo: 0, muaDong: 0, muaGt: 0, vao: 0 })), seen = {};
    b.ban.forEach(x => { if (x.skip || x.date.getFullYear() !== y) return; const r = M[x.date.getMonth()]; r.banSo++; r.banDs += x.val; r.ra += x.vat; });
    b.mua.forEach(x => { if (x.skip || x.date.getFullYear() !== y) return; const r = M[x.date.getMonth()]; r.muaDong++; const k = keyMua(x); if (!seen[k]) { seen[k] = 1; r.muaSo++; } r.muaGt += x.val; r.vao += x.vat; });
    const K = U.kyList(y, m).map(k => ({ k, ra: 0, vao: 0, daNop: 0 })), idx = {}; K.forEach((r, i) => idx[r.k] = i);
    const ngoai = [];
    b.ban.forEach(x => { if (x.skip) return; const k = U.kyOfDate(x.date, m); if (k in idx) K[idx[k]].ra += x.vat; });
    b.mua.forEach(x => { if (x.skip) return; const k = kyMua(x, m); if (k in idx) K[idx[k]].vao += x.vat; else ngoai.push(x); });
    b.nop.forEach(x => { if (x.ky in idx) K[idx[x.ky]].daNop += x.amt; });
    let carry = +b.info.dauNam || 0;
    K.forEach(r => { r.dauKy = carry; const net = r.ra - r.vao - carry; r.phaiNop = Math.max(0, net); r.conKT = Math.max(0, -net); r.con = r.phaiNop - r.daNop; carry = r.conKT; });
    const sum = (a, k) => a.reduce((s, r) => s + (r[k] || 0), 0);
    const last = d => d.reduce((mx, x) => !mx || x.date > mx ? x.date : mx, null);
    return { months: M, ky: K, ngoai, tong: { ra: sum(M, 'ra'), vao: sum(M, 'vao'), banSo: sum(M, 'banSo'), muaSo: sum(M, 'muaSo'), daNop: sum(K, 'daNop'), con: sum(K, 'con'), phaiNop: sum(K, 'phaiNop'), conKT: carry },
      banCuoi: last(b.ban), muaCuoi: last(b.mua) };
  }
  /* ---------- ghi workbook ---------- */
  function build(b) {
    const S = XL.S, C = calc(b), m = b.info.ky, y = b.year, now = new Date();
    const head = (arr) => arr.map(v => ({ v, s: S.head }));
    // Bán ra
    const BR = [[{ v: 'BÁN RA – HÓA ĐƠN ĐẦU RA NĂM ' + y, s: S.title }], [{ v: 'TỔNG CỘNG', s: S.totT }, { v: '', s: S.totT }, { v: '', s: S.totT }, { v: '', s: S.totT }, { v: '', s: S.totT }, { v: '', s: S.totT }, null, null], [{ v: 'Cột "Không tính" gõ x để loại hóa đơn khỏi bảng tổng (hủy, bị thay thế…). Có thể sửa trực tiếp trong Excel, mở lại web là tự cập nhật.', s: S.note }],
      head(['Ký hiệu HĐ', 'Số HĐ', 'Ngày HĐ', 'Người mua', 'MST người mua', 'Nội dung', 'Doanh số chưa thuế', 'Thuế GTGT', 'Trạng thái', 'Tháng', 'Kỳ kê khai', 'Không tính', 'Nguồn file', 'Chiết khấu TM', 'Phân loại'])];
    const banS = b.ban.slice().sort((a, c) => a.date - c.date || (a.kh > c.kh ? 1 : a.kh < c.kh ? -1 : 0) || (+a.no - +c.no));
    const kyF = r => m === 'M' ? `RIGHT("0"&MONTH(C${r}),2)&"/"&YEAR(C${r})` : `"Q"&ROUNDUP(MONTH(C${r})/3,0)&"/"&YEAR(C${r})`;
    banS.forEach((x, i) => { const r = 5 + i; BR.push([{ v: x.kh, s: S.txtC }, { v: /^\d+$/.test(x.no) ? +x.no : x.no, s: S.txtC }, x.date, { v: x.name, s: S.txt }, { v: x.mst, s: S.txtC }, { v: x.item, s: S.txt }, { v: x.val, s: S.num }, { v: x.vat, s: S.num }, { v: x.status, s: S.txt }, { v: x.date.getMonth() + 1, f: `MONTH(C${r})`, s: S.txtC }, { v: U.kyOfDate(x.date, m), f: kyF(r), s: S.txtC }, { v: x.skip ? 'x' : '', s: S.inp }, { v: x.src || '', s: S.txt }, { v: x.ck || 0, s: S.num }, { v: x.pl || '', s: S.txt }]); });
    const nb = banS.length, lb = 4 + Math.max(nb, 1);
    BR[1][3] = { v: banS.filter(x => !x.skip).length + ' hóa đơn tính thuế', s: S.totT };
    BR[1][6] = { v: banS.filter(x => !x.skip).reduce((s, x) => s + x.val, 0), f: `SUMIFS(G5:G${lb},L5:L${lb},"<>x")`, s: S.totN };
    BR[1][7] = { v: banS.filter(x => !x.skip).reduce((s, x) => s + x.vat, 0), f: `SUMIFS(H5:H${lb},L5:L${lb},"<>x")`, s: S.totN };
    for (let k = 8; k < 13; k++) if (BR[1][k] === undefined) BR[1][k] = null;
    BR[1][13] = { v: banS.filter(x => !x.skip).reduce((s, x) => s + (x.ck || 0), 0), f: `SUMIFS(N5:N${lb},L5:L${lb},"<>x")`, s: S.totN };
    // Mua vào
    const MV = [[{ v: 'MUA VÀO – HÓA ĐƠN ĐẦU VÀO NĂM ' + y, s: S.title }], [{ v: 'TỔNG CỘNG', s: S.totT }, { v: '', s: S.totT }, { v: '', s: S.totT }, { v: '', s: S.totT }, { v: '', s: S.totT }, { v: '', s: S.totT }], [{ v: '"Kỳ kê khai (nhập)": để trống = kỳ theo ngày hóa đơn; gõ ' + (m === 'M' ? '01/2027' : 'Q1/2027') + ' nếu kê khai bổ sung kỳ khác. "Không tính" gõ x để loại khỏi bảng tổng.', s: S.note }],
      head(['Ký hiệu HĐ', 'Số HĐ', 'Ngày HĐ', 'Người bán', 'MST người bán', 'Mặt hàng', 'Giá trị chưa thuế', 'Thuế suất', 'Thuế GTGT', 'Tháng', 'Kỳ theo ngày HĐ', 'Kỳ kê khai (nhập)', 'Kỳ tính', 'Không tính', 'Ghi chú', 'Nguồn file', 'Chiết khấu TM', 'Phân loại'])];
    const muaS = b.mua.slice().sort((a, c) => a.date - c.date || (a.mst > c.mst ? 1 : -1));
    muaS.forEach((x, i) => { const r = 5 + i; MV.push([{ v: x.kh, s: S.txtC }, { v: /^\d+$/.test(x.no) && x.no.length < 15 ? +x.no : x.no, s: S.txtC }, x.date, { v: x.name, s: S.txt }, { v: x.mst, s: S.txtC }, { v: x.item, s: S.txt }, { v: x.val, s: S.num }, { v: x.rate, s: S.txtC }, { v: x.vat, s: S.num }, { v: x.date.getMonth() + 1, f: `MONTH(C${r})`, s: S.txtC }, { v: U.kyOfDate(x.date, m), f: kyF(r), s: S.txtC }, { v: x.ky || '', s: S.inp }, { v: kyMua(x, m), f: `IF(L${r}<>"",L${r},K${r})`, s: S.txtC }, { v: x.skip ? 'x' : '', s: S.inp }, { v: x.note || '', s: S.txt }, { v: x.src || '', s: S.txt }, { v: x.ck || 0, s: S.num }, { v: x.pl || '', s: S.txt }]); });
    const lm = 4 + Math.max(muaS.length, 1);
    MV[1][3] = { v: muaS.filter(x => !x.skip).length + ' dòng tính thuế', s: S.totT };
    MV[1][6] = { v: muaS.filter(x => !x.skip).reduce((s, x) => s + x.val, 0), f: `SUMIFS(G5:G${lm},N5:N${lm},"<>x")`, s: S.totN };
    MV[1][8] = { v: muaS.filter(x => !x.skip).reduce((s, x) => s + x.vat, 0), f: `SUMIFS(I5:I${lm},N5:N${lm},"<>x")`, s: S.totN };
    for (let k = 6; k < 16; k++) if (MV[1][k] === undefined) MV[1][k] = null;
    MV[1][16] = { v: muaS.filter(x => !x.skip).reduce((s, x) => s + (x.ck || 0), 0), f: `SUMIFS(Q5:Q${lm},N5:N${lm},"<>x")`, s: S.totN };
    // Thuế đã nộp
    const ND = [[{ v: 'THUẾ GTGT ĐÃ NỘP NĂM ' + y, s: S.title }], [{ v: 'Kỳ thuế ghi đúng dạng ' + (m === 'M' ? '12/' + y : 'Q4/' + y) + ' để bảng tổng tự cộng.', s: S.note }], [], head(['Ngày nộp', 'Kỳ thuế', 'Số tiền', 'Số chứng từ', 'Ghi chú'])];
    b.nop.slice().sort((a, c) => (a.date || 0) - (c.date || 0)).forEach(x => ND.push([x.date || '', { v: x.ky, s: S.txtC }, { v: x.amt, s: S.num }, { v: x.ct || '', s: S.txt }, { v: x.note || '', s: S.txt }]));
    // Thông tin
    const TT = [[{ v: 'THÔNG TIN CÔNG TY', s: S.title }], [{ v: 'Tên công ty', s: S.totT }, { v: b.info.ten, s: S.txt }], [{ v: 'Mã số thuế', s: S.totT }, { v: b.info.mst, s: S.txt }], [{ v: 'Địa chỉ', s: S.totT }, { v: b.info.diachi, s: S.txt }],
      [{ v: 'Kỳ kê khai', s: S.totT }, { v: m === 'M' ? 'Tháng' : 'Quý', s: S.txt }], [{ v: 'Năm', s: S.totT }, { v: y, s: S.txt }], [{ v: 'Khấu trừ chuyển sang đầu năm', s: S.totT }, { v: +b.info.dauNam || 0, s: S.num }], [{ v: 'Google Sheet liên kết', s: S.totT }, { v: b.info.sheet || '', s: S.txt }], [{ v: 'Sheet làm gốc', s: S.totT }, { v: b.info.sheetGoc ? 'x' : '', s: S.txt }], [{ v: 'MST trả hàng (HĐ mua vào đem qua bán ra)', s: S.totT }, { v: (b.info.traHang || []).join(', '), s: S.txt }], [],
      [{ v: 'Sổ do web VALA tạo. Có thể sửa ở Excel các sheet Bán ra, Mua vào, Thuế đã nộp; Bảng tổng tính bằng công thức.', s: S.note }], [{ v: 'Cập nhật lần cuối: ' + U.dmy(now) + ' ' + U.pad(now.getHours()) + ':' + U.pad(now.getMinutes()), s: S.note }]];
    // Bảng tổng
    const BRs = "'" + SH.ban + "'", MVs = "'" + SH.mua + "'", NDs = "'" + SH.nop + "'";
    const den = [C.banCuoi, C.muaCuoi].filter(Boolean).sort((a, c) => a - c).pop();
    const BT = [[{ v: 'BẢNG TỔNG HỢP THUẾ GTGT ĐẦU RA – ĐẦU VÀO NĂM ' + y, s: S.title }],
      [{ v: (b.info.ten || '') + (b.info.mst ? ' – MST: ' + b.info.mst : '') + (b.info.diachi ? ' – ' + b.info.diachi : ''), s: S.txt }],
      [{ v: 'Kê khai theo ' + (m === 'M' ? 'tháng' : 'quý') + ' – số liệu theo hóa đơn đến ngày ' + (den ? U.dmy(den) : '…') + ' – đơn vị tính: đồng', s: S.note }], [],
      ['VAT ĐẦU RA', 'VAT ĐẦU VÀO', 'CHÊNH LỆCH', 'ĐÃ NỘP', 'CÒN PHẢI NỘP'].map(v => ({ v, s: S.kpiH }))];
    const r0 = 10, r1 = 21, rs = 22, k0 = 26, k1 = k0 + C.ky.length - 1, ks = k1 + 1;
    BT.push([{ v: C.tong.ra, f: `D${rs}`, s: S.kpiV }, { v: C.tong.vao, f: `G${rs}`, s: S.kpiV }, { v: C.tong.ra - C.tong.vao, f: `A6-B6`, s: S.kpiV }, { v: C.tong.daNop, f: `G${ks}`, s: S.kpiV }, { v: C.tong.con, f: `H${ks}`, s: S.kpiV }]);
    BT.push([], [{ v: 'I. THỐNG KÊ THEO THÁNG (theo ngày hóa đơn)', s: S.sec }], head(['Tháng', 'Số HĐ bán ra', 'Doanh số bán chưa thuế', 'VAT đầu ra', 'Số dòng mua vào', 'Giá trị mua chưa thuế', 'VAT đầu vào', 'Chênh lệch']));
    C.months.forEach((x, i) => { const r = r0 + i; BT.push([{ v: 'Tháng ' + x.m, s: S.txt }, { v: x.banSo, f: `COUNTIFS(${BRs}!$J:$J,${x.m},${BRs}!$L:$L,"<>x")`, s: S.num }, { v: x.banDs, f: `SUMIFS(${BRs}!$G:$G,${BRs}!$J:$J,${x.m},${BRs}!$L:$L,"<>x")`, s: S.num }, { v: x.ra, f: `SUMIFS(${BRs}!$H:$H,${BRs}!$J:$J,${x.m},${BRs}!$L:$L,"<>x")`, s: S.num }, { v: x.muaDong, f: `COUNTIFS(${MVs}!$J:$J,${x.m},${MVs}!$N:$N,"<>x")`, s: S.num }, { v: x.muaGt, f: `SUMIFS(${MVs}!$G:$G,${MVs}!$J:$J,${x.m},${MVs}!$N:$N,"<>x")`, s: S.num }, { v: x.vao, f: `SUMIFS(${MVs}!$I:$I,${MVs}!$J:$J,${x.m},${MVs}!$N:$N,"<>x")`, s: S.num }, { v: x.ra - x.vao, f: `D${r}-G${r}`, s: S.num }]); });
    const sm = k => C.months.reduce((s, x) => s + x[k], 0);
    BT.push([{ v: 'CỘNG', s: S.totT }, ...['banSo', 'banDs', 'ra', 'muaDong', 'muaGt', 'vao'].map((k, j) => ({ v: sm(k), f: `SUM(${XL.colName(j + 1)}${r0}:${XL.colName(j + 1)}${r1})`, s: S.totN })), { v: sm('ra') - sm('vao'), f: `D${rs}-G${rs}`, s: S.totN }]);
    BT.push([], [{ v: 'II. THEO KỲ KÊ KHAI (' + (m === 'M' ? 'THÁNG' : 'QUÝ') + ')', s: S.sec }], head(['Kỳ', 'Khấu trừ kỳ trước chuyển sang', 'VAT đầu vào', 'VAT đầu ra', 'Còn khấu trừ cuối kỳ', 'Phải nộp trong kỳ', 'Đã nộp', 'Còn phải nộp']));
    C.ky.forEach((x, i) => { const r = k0 + i; BT.push([{ v: x.k, s: S.txtC }, { v: x.dauKy, f: i ? `E${r - 1}` : `'${SH.info}'!B7`, s: S.num }, { v: x.vao, f: `SUMIFS(${MVs}!$I:$I,${MVs}!$M:$M,A${r},${MVs}!$N:$N,"<>x")`, s: S.num }, { v: x.ra, f: `SUMIFS(${BRs}!$H:$H,${BRs}!$K:$K,A${r},${BRs}!$L:$L,"<>x")`, s: S.num }, { v: x.conKT, f: `MAX(0,B${r}+C${r}-D${r})`, s: S.num }, { v: x.phaiNop, f: `MAX(0,D${r}-C${r}-B${r})`, s: S.numB }, { v: x.daNop, f: `SUMIFS(${NDs}!$C:$C,${NDs}!$B:$B,A${r})`, s: S.num }, { v: x.con, f: `F${r}-G${r}`, s: S.red }]); });
    const sk = k => C.ky.reduce((s, x) => s + x[k], 0);
    BT.push([{ v: 'CỘNG', s: S.totT }, { v: '', s: S.totT }, { v: sk('vao'), f: `SUM(C${k0}:C${k1})`, s: S.totN }, { v: sk('ra'), f: `SUM(D${k0}:D${k1})`, s: S.totN }, { v: C.tong.conKT, f: `E${k1}`, s: S.totN }, { v: sk('phaiNop'), f: `SUM(F${k0}:F${k1})`, s: S.totN }, { v: sk('daNop'), f: `SUM(G${k0}:G${k1})`, s: S.totN }, { v: sk('con'), f: `SUM(H${k0}:H${k1})`, s: S.totN }]);
    if (C.ngoai.length) BT.push([], [{ v: '⚠ ' + C.ngoai.length + ' dòng mua vào có kỳ kê khai ngoài năm ' + y + ' (không tính ở bảng này).', s: S.note }]);
    return [
      { name: SH.tong, rows: BT, cols: [14, 20, 22, 18, 20, 22, 18, 18], merges: ['A1:H1', 'A2:H2', 'A3:H3'], heights: { 5: 30, 6: 30, 9: 32, 25: 32 }, tab: true },
      { name: SH.ban, rows: BR, cols: [12, 10, 12, 36, 15, 44, 18, 15, 22, 8, 11, 10, 26, 16, 26], freeze: { row: 4 }, filter: 'A4:O' + lb, landscape: true },
      { name: SH.mua, rows: MV, cols: [12, 12, 12, 40, 15, 44, 18, 9, 15, 8, 12, 14, 11, 10, 22, 26, 16, 26], freeze: { row: 4 }, filter: 'A4:R' + lm, landscape: true },
      { name: SH.nop, rows: ND, cols: [13, 12, 18, 22, 40], freeze: { row: 4 } },
      { name: SH.info, rows: TT, cols: [30, 60] }];
  }
  const blob = b => XL.write(build(b));
  /** gộp hóa đơn mới vào sổ: trả {them, trung} */
  function merge(b, kind, items) {
    if (kind === 'nop') { const have = new Set(b.nop.map(x => (x.date ? x.date.getTime() : '') + '|' + x.amt + '|' + x.ky)); let n = 0; items.forEach(x => { x.ky = U.kyNorm(x.ky, b.info.ky) || x.ky; const k = (x.date ? x.date.getTime() : '') + '|' + x.amt + '|' + x.ky; if (!have.has(k)) { have.add(k); b.nop.push(x); n++; } }); return { them: n, trung: items.length - n }; }
    const key = kind === 'ban' ? keyBan : keyMua, list = b[kind], have = new Set(list.map(key)); let n = 0, du = 0; const added = new Set();
    const byK = new Map(list.map(z => [key(z), z])); items.forEach(x => { const k = key(x); if (have.has(k) && !added.has(k)) { du++; const o = byK.get(k); if (o && !o.ck && x.ck) { o.ck = x.ck; b._ckUpd = (b._ckUpd || 0) + 1; } if (o && x.ckInv && o.val > 0) { o.val = x.val; o.vat = x.vat; o.note = o.note || x.note; b._ckUpd = (b._ckUpd || 0) + 1; } return; } if (kind === 'mua') { x.ky = U.kyNorm(x.ky, b.info.ky); if (x.ky === U.kyOfDate(x.date, b.info.ky)) x.ky = ''; } list.push(x); added.add(k); have.add(k); n++; });
    return { them: n, trung: du };
  }
  /** năm của 1 dòng */
  const yearOf = (kind, x, mode) => kind === 'mua' && x.ky ? U.kyYear(U.kyNorm(x.ky, mode) || x.ky) || x.date.getFullYear() : kind === 'nop' ? (U.kyYear(x.ky) || (x.date ? x.date.getFullYear() : 0)) : x.date.getFullYear();
  return { SH, fileName, blank, load, calc, build, blob, merge, keyBan, keyMua, yearOf, kyMua };
})();
