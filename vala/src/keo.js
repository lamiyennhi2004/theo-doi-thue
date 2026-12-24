/* VALA – Kéo hóa đơn từ cổng hoadondientu.gdt.gov.vn (chạy trên trang cổng thuế, dùng phiên đăng nhập sẵn có) */
(function () {
  if (!/hoadondientu\.gdt\.gov\.vn/.test(location.hostname)) { alert('Mở trang hoadondientu.gdt.gov.vn, đăng nhập xong rồi bấm lại nút "Kéo hóa đơn về VALA".'); return; }
  if (document.getElementById('valaKeo')) { if (document.getElementById('valaKeo').getAttribute('data-v') === 'v5') { document.getElementById('valaKeo').style.display = 'block'; return; } document.getElementById('valaKeo').remove(); }
  var VER = 'v5';
  /* ---------- tìm địa chỉ máy chủ dữ liệu mà chính trang cổng thuế đang dùng ---------- */
  var SEEN = window.__valaSeen5 = window.__valaSeen5 || { bases: [], auth: '', hdr: null, cred: false, full: '', calls: [], mine: {} };
  var RAW = window.__valaRaw5 = window.__valaRaw5 || window.fetch.bind(window);
  async function myFetch(u, o) { SEEN.mine[u] = 1; return RAW(u, o); } // yêu cầu của nút – không ghi nhận như của trang
  var isInv = function (u) { return /\/(?:sco-)?query\/invoices\//.test(String(u)); };
  function noteUrl(u) { try { u = String(u); if (SEEN.mine[u]) return; if (isInv(u)) SEEN.full = new URL(u, location.href).href; var m = new URL(u, location.href).href.match(/^(https?:\/\/[^/]+(?:\/[^?]*?)?)\/(?:sco-)?query\/invoices\//); if (m && SEEN.bases.indexOf(m[1]) < 0) SEEN.bases.unshift(m[1]); } catch (e) { } }
  function noteCall(kind, method, u, names, cred) { try { u = String(u); if (SEEN.mine[u] || !/\/api\/|:30000|query/.test(u)) return; SEEN.calls.push(kind + ' ' + (method || 'GET') + ' ' + new URL(u, location.href).href.split('?')[0] + (names.length ? ' · header: ' + names.join(', ') : '') + (cred ? ' · cookie' : '')); if (SEEN.calls.length > 30) SEEN.calls.shift(); } catch (e) { } }
  (performance.getEntriesByType('resource') || []).forEach(function (e) { noteUrl(e.name); });
  if (!window.__valaHook5) { // ghi nhận các lần CHÍNH TRANG cổng thuế gọi dữ liệu (địa chỉ, tên header, mã phiên)
    window.__valaHook5 = 1;
    window.fetch = function (u, o) {
      try {
        var url = u && u.url || u, hs = new Headers((o && o.headers) || (u && u.headers) || {}), obj = {}, names = [];
        hs.forEach(function (v, k) { obj[k] = v; names.push(k); });
        noteUrl(url); noteCall('fetch', (o && o.method) || (u && u.method), url, names, (o && o.credentials) === 'include');
        if (obj.authorization) SEEN.auth = obj.authorization;
        if (isInv(url) && !SEEN.mine[String(url)]) { SEEN.hdr = obj; SEEN.cred = (o && o.credentials) === 'include' || (u && u.credentials) === 'include'; if (window.__valaOnCatch) window.__valaOnCatch(); }
      } catch (e) { }
      return RAW.apply(window, arguments);
    };
    var oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.setRequestHeader, osd = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (m, u) { this.__vu = String(u); this.__vm = m; this.__vh = {}; noteUrl(u); return oo.apply(this, arguments); };
    XMLHttpRequest.prototype.setRequestHeader = function (k, v) { if (this.__vh) this.__vh[k] = v; if (/^authorization$/i.test(k) && v) SEEN.auth = v; return os.apply(this, arguments); };
    XMLHttpRequest.prototype.send = function () { var u = this.__vu || ''; noteCall('xhr', this.__vm, u, Object.keys(this.__vh || {}), this.withCredentials); if (isInv(u)) { SEEN.hdr = this.__vh; SEEN.cred = !!this.withCredentials; SEEN.full = new URL(u, location.href).href; if (window.__valaOnCatch) window.__valaOnCatch(); } return osd.apply(this, arguments); };
  }
  var CANDS = function () { var c = SEEN.bases.slice(); ['https://hoadondientu.gdt.gov.vn:30000', location.origin + ':30000', location.origin + '/api', location.origin].forEach(function (x) { if (c.indexOf(x) < 0) c.push(x); }); return c; };
  var API = '', MODE = 'auth', TPL = null;
  function opts(mode) {
    var h = { Accept: 'application/json, text/plain, */*' };
    if (mode === 'copy' && SEEN.hdr) { for (var k in SEEN.hdr) h[k] = SEEN.hdr[k]; return { headers: h, credentials: SEEN.cred ? 'include' : 'same-origin' }; }
    if (mode === 'auth' || mode === 'both') h.Authorization = 'Bearer ' + TK;
    return { headers: h, credentials: mode === 'cred' || mode === 'both' ? 'include' : 'omit' };
  }
  /* ---------- lấy mã phiên (token) ---------- */
  function token() {
    if (SEEN.auth) return SEEN.auth.replace(/^Bearer\s+/i, '');
    var m = document.cookie.match(/(?:^|;\s*)jwt=([^;]+)/); if (m) return decodeURIComponent(m[1]);
    var stores = [localStorage, sessionStorage];
    for (var s = 0; s < stores.length; s++) for (var i = 0; i < stores[s].length; i++) {
      var v = stores[s].getItem(stores[s].key(i)) || '', t = v.match(/eyJ[\w-]+\.[\w-]+\.[\w-]+/); if (t) return t[0];
    }
    return '';
  }
  var TK = token();
  /* ---------- giao diện nhỏ ---------- */
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var iso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var now = new Date(), d1 = new Date(now.getFullYear(), now.getMonth(), 1);
  var box = document.createElement('div'); box.id = 'valaKeo'; box.setAttribute('data-v', 'v5');
  box.innerHTML = '<style>#valaKeo{position:fixed;top:16px;right:16px;z-index:2147483647;width:360px;background:#fff;border:1px solid #cfe9d8;border-radius:16px;box-shadow:0 20px 60px rgba(0,40,20,.25);font:14px/1.45 "Segoe UI",Arial,sans-serif;color:#0f172a;padding:16px 18px}#valaKeo h3{margin:0 0 2px;font-size:16px;color:#065f46}#valaKeo .s{color:#64748b;font-size:12px;margin-bottom:10px}#valaKeo label{display:flex;align-items:center;gap:7px;margin:5px 0;font-size:13px}#valaKeo .r{display:flex;gap:8px}#valaKeo .r label{flex:1;flex-direction:column;align-items:stretch;gap:2px;font-weight:600;color:#475569;font-size:12px}#valaKeo input[type=date]{border:1px solid #d6e5dc;border-radius:8px;padding:5px 7px;font:inherit}#valaKeo button{border:0;border-radius:10px;padding:9px 14px;font:700 14px inherit;cursor:pointer}#valaKeo .go{background:linear-gradient(135deg,#22c55e,#15803d);color:#fff;width:100%;margin-top:8px}#valaKeo .go:disabled{opacity:.6}#valaKeo .x{position:absolute;top:8px;right:10px;background:none;color:#94a3b8;font-size:18px;padding:2px 6px}#valaKeo .log{margin-top:10px;max-height:300px;overflow:auto;font-size:12px;background:#f6fbf8;border-radius:10px;padding:8px 10px;white-space:pre-wrap;word-break:break-all;display:none}#valaKeo .cp{display:none;margin-top:6px;background:#fff;border:1.5px solid #bfe5cd;color:#15803d;width:100%;font-size:13px;padding:7px}#valaKeo .bar{height:6px;background:#e7f3ec;border-radius:9px;margin-top:8px;overflow:hidden;display:none}#valaKeo .bar i{display:block;height:100%;width:0;background:#22c55e;transition:width .2s}</style>' +
    '<button class="x" title="Đóng">×</button><h3>Kéo hóa đơn về VALA <small style="color:#94a3b8;font-weight:500">' + VER + '</small></h3><div class="s">Dùng phiên đăng nhập hiện tại trên cổng thuế · không cần mật khẩu</div>' +
    '<div class="r"><label>Từ ngày<input type="date" id="vkTu" value="' + iso(d1) + '"></label><label>Đến ngày<input type="date" id="vkDen" value="' + iso(now) + '"></label></div>' +
    '<label><input type="checkbox" id="vkBan" checked> Hóa đơn bán ra</label><label><input type="checkbox" id="vkMua" checked> Hóa đơn mua vào</label>' +
    '<label><input type="checkbox" id="vkMtt" checked> Gồm hóa đơn máy tính tiền</label><label><input type="checkbox" id="vkCt"> Kèm chi tiết hàng hóa (chậm – mỗi hóa đơn 1 lần tải)</label>' +
    '<div id="vkSt" style="font-size:12.5px;border-radius:9px;padding:7px 10px;margin:8px 0 0;background:#fff7ed;color:#9a3412">⏳ Bước 2: trên cổng thuế bấm <b>Tìm kiếm</b> 1 lần để nút học cách lấy dữ liệu…</div><button class="go" id="vkGo">⬇ Kéo hóa đơn</button><div class="bar"><i></i></div><div class="log" id="vkLog"></div><button class="cp" id="vkCp">📋 Sao chép nhật ký để gửi (không chứa mật khẩu, mã phiên)</button>';
  document.body.appendChild(box);
  var $ = function (id) { return document.getElementById(id); };
  setTimeout(function () { $('vkCp').onclick = function () { var t = 'VALA ' + VER + '\n' + logEl.textContent.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[mã phiên]'); var done = function () { $('vkCp').textContent = '✓ Đã sao chép – dán vào khung chat gửi Claude'; }; if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, function () { prompt('Sao chép đoạn này:', t); }); else prompt('Sao chép đoạn này:', t); }; }, 0);
  function caught() { var e = $('vkSt'); if (e) { e.style.background = '#ecfdf3'; e.style.color = '#166534'; e.innerHTML = '✓ Đã học được cách cổng thuế lấy dữ liệu – bấm <b>⬇ Kéo hóa đơn</b>'; } }
  window.__valaOnCatch = caught; if (SEEN.hdr) caught();
  box.querySelector('.x').onclick = function () { box.style.display = 'none'; };
  var logEl = $('vkLog'), bar = box.querySelector('.bar'), barI = bar.querySelector('i');
  function log(t) { logEl.style.display = 'block'; $('vkCp').style.display = 'block'; logEl.textContent += t + '\n'; logEl.scrollTop = 1e9; }
  function prog(p) { bar.style.display = 'block'; barI.style.width = Math.round(p * 100) + '%'; }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  /* ---------- gọi API ---------- */
  async function get(path, tries) {
    tries = tries || 0;
    var r = await myFetch(API + path, opts(MODE));
    if (r.status === 401 || r.status === 403) throw new Error('Phiên đăng nhập hết hạn – đăng nhập lại cổng thuế rồi bấm nút lần nữa.');
    if ((r.status === 429 || r.status >= 500) && tries < 4) { await sleep(1500 * (tries + 1)); return get(path, tries + 1); }
    if (!r.ok) throw new Error('Cổng thuế trả lỗi ' + r.status + ' (' + path.split('?')[0] + ')');
    return r.json();
  }
  var dd = function (d) { return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); };
  function chunks(a, b) { // cổng thuế chỉ cho tìm trong 1 tháng → chia theo tháng
    var out = [], s = new Date(a);
    while (s <= b) { var e = new Date(s.getFullYear(), s.getMonth() + 1, 0); if (e > b) e = new Date(b); out.push([new Date(s), e]); s = new Date(e.getFullYear(), e.getMonth(), e.getDate() + 1); }
    return out;
  }
  async function list(base, kind, extra, a, b, label) {
    var all = [], state = '', page = 0;
    var search = 'tdlap=ge=' + dd(a) + 'T00:00:00;tdlap=le=' + dd(b) + 'T23:59:59' + (extra || '');
    do {
      var q = base + '/invoices/' + kind + '?sort=tdlap:desc,khmshdon:asc,shdon:desc&size=50' + (state ? '&state=' + encodeURIComponent(state) : '') + '&search=' + encodeURIComponent(search).replace(/%3D/g, '=').replace(/%3B/g, ';');
      if (TPL) { var u = new URL(API + base + '/invoices/' + kind); TPL.params.forEach(function (v, k) { if (!/^(search|state|size|page)$/i.test(k)) u.searchParams.set(k, v); }); u.searchParams.set('size', '50'); if (state) u.searchParams.set('state', state); u.searchParams.set('search', search); q = u.href.slice(API.length); }
      var j = await get(q), ds = (j && (j.datas || j.data)) || [];
      all = all.concat(ds); state = j && j.state; page++;
      if (page === 1 || page % 5 === 0) log('  ' + label + ' ' + dd(a) + '–' + dd(b) + ': ' + all.length + (j.total ? '/' + j.total : '') + ' hóa đơn');
      if (!ds.length) break; await sleep(250);
    } while (state && page < 400);
    return all.map(function (x) { x._src = base; x._loai = label; return x; });
  }
  var TT = { 1: 'Hóa đơn mới', 2: 'Hóa đơn thay thế', 3: 'Hóa đơn điều chỉnh', 4: 'Hóa đơn đã bị thay thế', 5: 'Hóa đơn đã bị điều chỉnh', 6: 'Hóa đơn đã bị hủy' };
  var TCHAT = { 1: 'Hàng hóa, dịch vụ', 2: 'Khuyến mại', 3: 'Chiết khấu thương mại', 4: 'Ghi chú/diễn giải' };
  var num = function (v) { var n = Number(v); return isFinite(n) ? n : 0; };
  var dmyIso = function (s) { if (!s) return ''; var d = new Date(s); return isNaN(d) ? String(s) : dd(d); };
  /* ---------- tạo file xlsx (không cần thư viện) ---------- */
  var CRC = (function () { var t = [], c; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u) { var c = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], cen = [], off = 0;
    files.forEach(function (f) {
      var name = enc.encode(f.n), data = enc.encode(f.d), crc = crc32(data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      var c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), name); off += 30 + name.length + data.length;
    });
    var cs = cen.reduce(function (s, a) { return s + a.length; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [new Uint8Array(e.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  var xe = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''); };
  function col(i) { var s = ''; i++; while (i) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function sheetXml(rows, widths) {
    var x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
    if (widths) x += '<cols>' + widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>';
    x += '<sheetData>';
    rows.forEach(function (r, ri) {
      x += '<row r="' + (ri + 1) + '">';
      r.forEach(function (v, ci) {
        if (v === null || v === undefined || v === '') return; var ref = col(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : (typeof v === 'number' ? ' s="2"' : '');
        x += typeof v === 'number' ? '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>' : '<c r="' + ref + '" t="inlineStr"' + st + '><is><t xml:space="preserve">' + xe(v) + '</t></is></c>';
      });
      x += '</row>';
    });
    return x + '</sheetData>' + (rows.length > 1 ? '<autoFilter ref="A1:' + col(rows[0].length - 1) + rows.length + '"/>' : '') + '</worksheet>';
  }
  function xlsx(sheets) {
    var wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map(function (s, i) { return '<sheet name="' + xe(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>';
    var rel = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    var sty = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0;-#,##0;0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF15803D"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>';
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>';
    var files = [{ n: '[Content_Types].xml', d: ct }, { n: '_rels/.rels', d: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' }, { n: 'xl/workbook.xml', d: wb }, { n: 'xl/_rels/workbook.xml.rels', d: rel }, { n: 'xl/styles.xml', d: sty }];
    sheets.forEach(function (s, i) { files.push({ n: 'xl/worksheets/sheet' + (i + 1) + '.xml', d: sheetXml(s.rows, s.widths) }); });
    return zip(files);
  }
  /* ---------- chạy ---------- */
  $('vkGo').onclick = async function () {
    var btn = this; TK = token();

    var a = new Date($('vkTu').value + 'T00:00:00'), b = new Date($('vkDen').value + 'T00:00:00');
    if (!(a <= b)) { alert('Khoảng ngày chưa đúng'); return; }
    btn.disabled = true; btn.textContent = 'Đang kéo…'; logEl.textContent = '';
    try {
      API = '';
      var probe = '/query/invoices/sold?sort=tdlap:desc&size=1&search=' + encodeURIComponent('tdlap=ge=' + dd(a) + 'T00:00:00;tdlap=le=' + dd(a) + 'T23:59:59').replace(/%3D/g, '=').replace(/%3B/g, ';');
      var errs = []; if (!TK) log('(Không đọc được mã phiên trong trang – thử dùng cookie đăng nhập)');
      if (SEEN.full) { // gọi lại đúng yêu cầu mà chính trang cổng thuế vừa gửi
        var fm = SEEN.full.match(/^(https?:\/\/[^/]+(?:\/[^?]*?)?)(\/(?:sco-)?query)\/invoices\//), md0 = (SEEN.hdr ? ['copy'] : []).concat(TK ? ['auth', 'cred', 'both'] : ['cred']);
        for (var k0 = 0; fm && k0 < md0.length && !API; k0++) {
          try { var r0 = await myFetch(SEEN.full, opts(md0[k0])), c0 = r0.headers.get('content-type') || '';
            if (r0.ok && /json/.test(c0)) { API = fm[1]; MODE = md0[k0]; TPL = { base: '', params: new URL(SEEN.full, location.href).searchParams }; }
            else errs.push('lặp lại yêu cầu của trang [' + md0[k0] + '] → ' + r0.status + ' ' + c0.split(';')[0]); } catch (e) { errs.push('lặp lại yêu cầu của trang [' + md0[k0] + '] → ' + e.message); }
        }
      }
      var cs = CANDS(), modes = (SEEN.hdr ? ['copy'] : []).concat(['auth', 'cred', 'both']);
      if (!TK) modes = modes.filter(function (m) { return m === 'copy' || m === 'cred'; }); var tries = []; cs.forEach(function (b) { modes.forEach(function (md) { tries.push([b, md]); }); });
      for (var ti = 0; ti < tries.length && !API; ti++) { if (API) break;
        var base = tries[ti][0], md = tries[ti][1];
        try { var pr = await myFetch(base + probe, opts(md)); var ct = pr.headers.get('content-type') || '';
          if (pr.ok && /json/.test(ct)) { API = base; MODE = md; break; } var bt = ''; try { bt = (await pr.text()).replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '').slice(0, 140); } catch (x) { } errs.push(base.replace(/^https?:\/\//, '') + ' [' + md + '] → ' + pr.status + ' ' + ct.split(';')[0] + (bt && /json/.test(ct) ? ' ' + bt : '')); } catch (e) { errs.push(base.replace(/^https?:\/\//, '') + ' [' + md + '] → ' + e.message); }
      }
      if (!API && SEEN.full) { log('Trang tự gọi: ' + SEEN.full.split('?')[0] + (SEEN.hdr ? ' · header: ' + Object.keys(SEEN.hdr).join(', ') : ' · chưa bắt được header (bấm nút trước, rồi mới bấm Tìm kiếm trên cổng)') + ' · credentials=' + SEEN.cred); }
      if (!API) {
        log('Không gọi được máy chủ dữ liệu của cổng thuế:'); errs.forEach(function (t) { log('  • ' + t); });
        log('Trang cổng thuế tự gọi (sau khi bấm nút VALA):'); (SEEN.calls.length ? SEEN.calls : ['(chưa thấy – bấm Tìm kiếm trên cổng thuế sau khi mở khung VALA)']).slice(-12).forEach(function (t) { log('  ' + t); });
        var seen = (performance.getEntriesByType('resource') || []).map(function (e) { return e.name.split('?')[0]; }).filter(function (u) { return !/\.(js|css|png|jpg|svg|woff2?|ico)$/.test(u); });
        log('Địa chỉ đã gọi (kể cả của nút):'); seen.filter(function (u) { return !SEEN.mine[u]; }).slice(-12).forEach(function (u) { log('  ' + u); });
        throw new Error('Chưa kết nối được dữ liệu. Làm theo thứ tự: (1) bấm nút VALA trên thanh dấu trang, (2) trên cổng thuế bấm Tìm kiếm 1 lần, (3) bấm "⬇ Kéo hóa đơn". Nếu vẫn lỗi, chụp cả khung này gửi lại.');
      }
      log('Máy chủ dữ liệu: ' + API.replace(/^https?:\/\//, '') + ' · cách gọi: ' + MODE);
      var C = chunks(a, b), ban = [], mua = [], jobs = [];
      C.forEach(function (c) {
        if ($('vkBan').checked) { jobs.push(['/query', 'sold', '', 'Bán ra', ban]); if ($('vkMtt').checked) jobs.push(['/sco-query', 'sold', '', 'Bán ra MTT', ban]); }
        if ($('vkMua').checked) { jobs.push(['/query', 'purchase', ';ttxly==5', 'Mua vào có mã', mua]); jobs.push(['/query', 'purchase', ';ttxly==6', 'Mua vào không mã', mua]); if ($('vkMtt').checked) jobs.push(['/sco-query', 'purchase', ';ttxly==8', 'Mua vào MTT', mua]); }
        jobs[jobs.length - 1]._c = c; jobs.forEach(function (j) { if (!j._c) j._c = c; });
      });
      for (var i = 0; i < jobs.length; i++) { var j = jobs[i]; prog(i / jobs.length * (($('vkCt').checked) ? .3 : 1)); try { var L = await list(j[0], j[1], j[2], j._c[0], j._c[1], j[3]); Array.prototype.push.apply(j[4], L); } catch (e) { if (/hết hạn/.test(e.message)) throw e; log('  ⚠ ' + j[3] + ': ' + e.message); } }
      var dedupe = function (arr) { var m = {}; return arr.filter(function (x) { var k = x.nbmst + '|' + x.khmshdon + x.khhdon + '|' + x.shdon; if (m[k]) return false; m[k] = 1; return true; }); };
      ban = dedupe(ban); mua = dedupe(mua);
      log('Tổng: ' + ban.length + ' HĐ bán ra, ' + mua.length + ' HĐ mua vào');
      if (!ban.length && !mua.length) throw new Error('Không lấy được hóa đơn nào – không tạo file. Chụp khung này gửi lại để chỉnh.');
      var det = [];
      if ($('vkCt').checked) {
        var all = ban.map(function (x) { return [x, 'Bán ra']; }).concat(mua.map(function (x) { return [x, 'Mua vào']; })), done = 0, idx = 0;
        log('Đang tải chi tiết ' + all.length + ' hóa đơn…');
        async function worker() {
          while (idx < all.length) {
            var it = all[idx++], x = it[0];
            try {
              var q = x._src + '/invoices/detail?nbmst=' + encodeURIComponent(x.nbmst) + '&khhdon=' + encodeURIComponent(x.khhdon) + '&shdon=' + encodeURIComponent(x.shdon) + '&khmshdon=' + encodeURIComponent(x.khmshdon);
              var d = await get(q), L = (d && (d.hdhhdvu || d.dshhdvu)) || [];
              x._lines = L;
              L.forEach(function (l) { det.push([it[1], String(x.khmshdon) + x.khhdon, String(x.shdon), dmyIso(x.tdlap), it[1] === 'Bán ra' ? (x.nmmst || '') : x.nbmst, it[1] === 'Bán ra' ? (x.nmten || x.nmtnmua || '') : x.nbten, l.stt || '', l.ten || '', l.dvtinh || '', num(l.sluong), num(l.dgia), num(l.stckhau), num(l.thtien), l.ltsuat || (l.tsuat != null ? (num(l.tsuat) <= 1 ? Math.round(num(l.tsuat) * 100) + '%' : l.tsuat + '%') : ''), TCHAT[l.tchat] || (l.tchat || '')]); });
            } catch (e) { if (/hết hạn/.test(e.message)) throw e; det.push([it[1], String(x.khmshdon) + x.khhdon, String(x.shdon), dmyIso(x.tdlap), '', '', '', '⚠ không tải được chi tiết: ' + e.message]); }
            done++; if (done % 25 === 0 || done === all.length) { prog(.3 + .7 * done / all.length); log('  chi tiết ' + done + '/' + all.length); }
            await sleep(120);
          }
        }
        await Promise.all([worker(), worker(), worker()]);
      }
      var isCk = function (x) { return x._lines && x._lines.length && x._lines.every(function (l) { return +l.tchat === 3 || +l.tchat === 4; }) && x._lines.some(function (l) { return +l.tchat === 3; }); };
      var row = function (x, side) {
        var ct = num(x.tgtcthue), th = num(x.tgtthue), ck = num(x.ttcktmai), tt = num(x.tgtttbso);
        if (isCk(x) && ct > 0) { ct = -ct; th = -Math.abs(th); tt = -Math.abs(tt); }
        return [String(x.khmshdon || ''), x.khhdon || '', String(x.shdon || ''), dmyIso(x.tdlap), x.nbmst || '', x.nbten || '', x.nmmst || '', x.nmten || x.nmtnmua || '', ct, th, ck, tt, TT[x.tthai] || (x.tthai != null ? String(x.tthai) : ''), x._loai || '', isCk(x) ? 'HĐ chiết khấu thương mại' : ''];
      };
      var H = ['Ký hiệu mẫu số', 'Ký hiệu hóa đơn', 'Số hóa đơn', 'Ngày lập', 'MST người bán', 'Tên người bán', 'MST người mua', 'Tên người mua', 'Tổng tiền chưa thuế', 'Tổng tiền thuế', 'Tổng tiền chiết khấu thương mại', 'Tổng tiền thanh toán', 'Trạng thái hóa đơn', 'Loại hóa đơn', 'Ghi chú'];
      var W = [8, 11, 11, 11, 15, 40, 15, 40, 17, 15, 15, 17, 22, 16, 24];
      var sheets = [];
      if ($('vkBan').checked) sheets.push({ name: 'Bán ra', rows: [H].concat(ban.map(function (x) { return row(x); })), widths: W });
      if ($('vkMua').checked) sheets.push({ name: 'Mua vào', rows: [H].concat(mua.map(function (x) { return row(x); })), widths: W });
      if (det.length) sheets.push({ name: 'Chi tiết hàng hóa', rows: [['Loại', 'Ký hiệu HĐ', 'Số HĐ', 'Ngày lập', 'MST đối tác', 'Tên đối tác', 'STT', 'Tên hàng hóa, dịch vụ', 'ĐVT', 'Số lượng', 'Đơn giá', 'Chiết khấu', 'Thành tiền', 'Thuế suất', 'Tính chất']].concat(det), widths: [9, 12, 11, 11, 15, 36, 6, 50, 8, 10, 15, 14, 17, 9, 20] });
      var mst = (ban[0] && ban[0].nbmst) || (mua[0] && mua[0].nmmst) || 'MST';
      var name = 'VALA_HDDT_' + String(mst).replace(/\W/g, '') + '_' + iso(a).replace(/-/g, '') + '-' + iso(b).replace(/-/g, '') + '.xlsx';
      var url = URL.createObjectURL(xlsx(sheets)), el = document.createElement('a'); el.href = url; el.download = name; document.body.appendChild(el); el.click(); setTimeout(function () { URL.revokeObjectURL(url); el.remove(); }, 2000);
      prog(1); log('✅ Đã tải file ' + name + '\nMở VALA › công ty › ⬆ Nhập file và chọn file này.');
    } catch (e) { log('❌ ' + e.message); alert(e.message); }
    btn.disabled = false; btn.textContent = '⬇ Kéo hóa đơn';
  };
})();
