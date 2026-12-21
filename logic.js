/* Phần tính toán: đọc bảng kê bán ra / mua vào và tính VAT theo tháng, quý. Không đụng tới giao diện. */
(function (root) {
  'use strict';

  /* ---------- tiện ích ---------- */
  // bỏ dấu, chữ thường, mọi dấu câu thành khoảng trắng
  const nk = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    let s = String(v == null ? '' : v).replace(/[^\d.,()\-]/g, ''); if (!/\d/.test(s)) return 0;
    const neg = /^\(.*\)$/.test(s) || /^-|-$/.test(s); s = s.replace(/[()\-]/g, '');
    const d = s.lastIndexOf('.'), c = s.lastIndexOf(',');
    if (d >= 0 && c >= 0) { const dec = d > c ? '.' : ',', th = d > c ? ',' : '.'; s = s.split(th).join('').replace(dec, '.'); }
    else if (d >= 0 || c >= 0) { const sep = d >= 0 ? '.' : ','; s = /^\d{1,3}([.,]\d{3})+$/.test(s) ? s.split(sep).join('') : s.replace(sep, '.'); }
    const n = parseFloat(s) || 0; return neg ? -n : n;
  }
  const p2 = n => String(n).padStart(2, '0');
  function mk(y, m, d) {
    y = +y; m = +m; d = +d; if (y < 100) y += 2000;
    const t = new Date(Date.UTC(y, m - 1, d));
    return y >= 2000 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${p2(m)}-${p2(d)}` : '';
  }
  // trả về 'yyyy-mm-dd' hoặc ''
  function ymd(v) {
    if (typeof v === 'number') { if (v < 36526 || v > 73050) return ''; const t = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return mk(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); }
    const s = String(v == null ? '' : v).trim(); let m;
    if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return mk(m[1], m[2], m[3]);
    if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(?!\d)/))) return mk(m[3], m[2], m[1]);
    return '';
  }
  const serial = s => Math.round((Date.parse(s + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
  const monthOf = s => `T${+s.slice(5, 7)}/${s.slice(0, 4)}`;
  const kyYear = q => +(String(q).match(/(\d{4})$/) || [])[1] || 0;
  const stripNo = s => String(s == null ? '' : s).trim().replace(/^0+(?=\d)/, '');
  /* ---------- nhận diện cột ---------- */
  const F = (k, l, res, req) => ({ k, l, res, req });
  const INV = [F('kh', 'Ký hiệu', [/^ky hieu(?! mau)/]), F('no', 'Số hóa đơn', [/^so (hoa don|hd)\b/, /invoice no/], 1), F('date', 'Ngày hóa đơn', [/^ngay (lap|hoa don|hd|phat hanh)/, /^ngay/], 1)];
  const MONEY = [F('val', 'Tiền chưa thuế', [/(chua (co )?thue|truoc thue)/, /doanh so|doanh thu|thanh tien|gia tri h/], 1), F('rate', 'Thuế suất', [/thue suat/]), F('vat', 'Tiền thuế GTGT', [/tien thue/, /thue gtgt/, /^thue$|^vat$/], 1), F('status', 'Trạng thái', [/trang thai|tinh trang/]), F('pl', 'Phân loại', [/^phan loai/]), F('gc', 'Ghi chú', [/^ghi chu/]), F('mtc', 'Mã tra cứu', [/^ma tra cuu/]), F('ht', 'Ngày hạch toán', [/^ngay hach toan/]), F('ct', 'Số chứng từ', [/^so chung tu$/]), F('nhom', 'Nhóm HHDV', [/^nhom hhdv/])];
  const ITEM = F('item', 'Mặt hàng / nội dung', [/ten hang|mat hang|hang hoa/, /noi dung|dien giai/]);
  const FIELDS = {
    ban: [...INV, F('mst', 'MST người mua', [/(ma so thue|mst).*mua/, /^(ma so thue|mst)(?!.*ban)/]), F('party', 'Tên người mua', [/^ten.*(mua|khach)/, /nguoi mua|khach hang/], 1), ITEM, ...MONEY],
    mua: [...INV, F('mst', 'MST người bán', [/(ma so thue|mst).*(ban|cung cap|ncc)/, /^(ma so thue|mst)(?!.*mua)/]), F('party', 'Tên người bán', [/^ten.*(ban|cung cap|ncc)/, /nguoi ban|nha cung cap/], 1), ITEM, ...MONEY]
  };
  const KIND = { ban: 'Bán ra', mua: 'Mua vào' };
  function mapCols(kind, header) {
    const H = header.map(nk), used = {}, map = {};
    FIELDS[kind].forEach(f => { map[f.k] = -1; for (const re of f.res) { const j = H.findIndex((h, i) => h && !used[i] && re.test(h)); if (j >= 0) { map[f.k] = j; used[j] = 1; break; } } });
    return map;
  }
  const okMap = (kind, m) => FIELDS[kind].every(f => !f.req || m[f.k] >= 0);
  const score = (kind, m) => FIELDS[kind].reduce((s, f) => s + (m[f.k] >= 0 ? (f.req ? 3 : 1) : 0), 0);
  const join2 = (a, b) => Array.from({ length: Math.max(a.length, (b || []).length) }, (_, i) => { const t = (b || [])[i]; return t != null && String(t).trim() ? t : a[i]; }); // tiêu đề 2 dòng: ô dưới trống thì lấy ô trên
  const sideByName = t => { return /\b(ban ra|ban)\b/.test(t) && !/\bmua\b/.test(t) ? 'ban' : /\bmua\b/.test(t) && !/\bban\b/.test(t) ? 'mua' : ''; };
  /** file tải từ trang hóa đơn điện tử có cả cột người bán lẫn người mua: bên nào là đơn vị mình thì ra loại file */
  function sideOf(rows, hdr, header, own, title) {
    const H = header.map(nk), b = H.findIndex(h => /^(mst|ma so thue).*ban/.test(h)), m = H.findIndex(h => /^(mst|ma so thue).*mua/.test(h)), t = nk(title);
    if (b >= 0 && m >= 0) {
      const A = rows.slice(hdr + 1).filter(r => r && r[b] && r[m]), col = j => A.map(r => String(r[j]).trim()), B = col(b), M = col(m);
      const db = new Set(B).size, dm = new Set(M).size;
      if (A.length > 1 && (db === 1) !== (dm === 1)) return db === 1 ? 'ban' : 'mua'; // bên chỉ có 1 MST là đơn vị mình
      const byName = sideByName(t); if (byName) return byName;
      const nb = B.filter(x => (own || []).includes(x)).length, nm = M.filter(x => (own || []).includes(x)).length;
      if (db === 1 && dm === 1) return nb !== nm ? (nb > nm ? 'ban?' : 'mua?') : 'ban?'; // không chắc, nhắc người dùng kiểm tra
      if (nb !== nm) return nb > nm ? 'ban' : 'mua'; if (db !== dm) return db < dm ? 'ban' : 'mua';
    }
    return sideByName(t);
  }
  /** tìm loại file + dòng tiêu đề; two = tiêu đề gộp 2 dòng. o: {only, own: các MST của mình, sheet: tên sheet} */
  function detect(rows, o) {
    o = o || {}; let best = null; const top = rows.slice(0, 12).map(r => (r || []).filter(x => typeof x === 'string')).filter(r => r.length && r.length <= 3).flat().join(' ');
    for (let i = 0; i < Math.min(rows.length, 45); i++) for (const two of [false, true]) {
      const h = two ? join2(rows[i] || [], rows[i + 1]) : rows[i] || [];
      for (const kind of o.only ? [o.only] : ['ban', 'mua']) { const map = mapCols(kind, h), ok = okMap(kind, map), sc = score(kind, map) + (ok ? 20 : 0) - (two ? 2 : 0); if (!best || sc > best.s) best = { kind, hdr: i, two, map, ok, s: sc }; }
    }
    if (!best) return { kind: o.only || 'ban', hdr: 0, two: false, map: mapCols(o.only || 'ban', []), ok: false, s: 0 };
    if (!o.only) { const h = headerOf(rows, best), k0 = sideOf(rows, best.hdr + (best.two ? 1 : 0), h, o.own, o.sheet || '') || sideByName(nk(top)), unsure = /\?$/.test(k0) && !sideByName(nk(top)), k = /\?$/.test(k0) && sideByName(nk(top)) || k0.replace('?', ''); best.unsure = unsure; if (k && k !== best.kind) { const map = mapCols(k, h); if (okMap(k, map) || !best.ok) Object.assign(best, { kind: k, map, ok: okMap(k, map) }); } }
    return best;
  }
  /** file MISA của chi nhánh không ghi MST của mình: đoán theo đầu tên file (NVCN1 - BÁN RA…) và dòng "Chi nhánh: …" */
  function guessCo(file, rows) {
    const base = String(file).replace(/\.[^.]+$/, '').replace(/_/g, ' '), m = base.match(/^\s*([A-Za-z0-9.&]{2,15})\s*-+\s*/), code = m && nk(base.slice(m[0].length)).match(/^(ban|mua|bang ke|hoa don)/) ? m[1].toUpperCase() : '';
    let name = ''; rows.slice(0, 6).forEach(r => (r || []).forEach(v => { const t = typeof v === 'string' && v.match(/^\s*chi nh[aá]nh\s*:\s*(.+?)\s*(?:,\s*(?:qu[yý]|th[aá]ng|n[aă]m|t[uừ] ng[aà]y)(?:\s.*)?)?$/i); if (t && !name) name = t[1].trim(); }));
    const quy = rows.slice(0, 6).some(r => (r || []).some(v => typeof v === 'string' && /(^|, )qu[yý] \d n[aă]m \d{4}$/i.test(v.trim())));
    return code || name ? { code, name: code && name ? code + ' - ' + name : name || code, quy } : null;
  }
  /** MST + tên đơn vị mình trong file (cột có đúng 1 giá trị) */
  function ownOf(rows, d) {
    const H = headerOf(rows, d).map(nk), w = d.kind === 'ban' ? 'ban' : 'mua', m = H.findIndex(h => /^(mst|ma so thue)/.test(h) && h.split(' ').includes(w)), t = H.findIndex(h => /^ten/.test(h) && h.split(' ').includes(w));
    if (m < 0 || t < 0) return null; const A = rows.slice(d.hdr + 1).filter(r => r && r[m] && r[t] && nk(r[m]) !== H[m]); if (A.length < 2 || new Set(A.map(r => String(r[m]).trim())).size !== 1) return null;
    return { mst: String(A[0][m]).trim(), name: String(A[0][t]).trim() };
  }
  const headerOf = (rows, d) => d.two ? join2(rows[d.hdr] || [], rows[d.hdr + 1]) : rows[d.hdr] || [];

  /* ---------- đọc dòng dữ liệu ---------- */
  function parse(kind, rows, d) {
    const g = (r, k) => d.map[k] >= 0 ? r[d.map[k]] : null, t = (r, k) => String(g(r, k) == null ? '' : g(r, k)).trim();
    const body = rows.slice(d.hdr + (d.two ? 2 : 1)), out = [];
    const by = {};
    let sec = '';
    body.forEach(r => {
      const a0 = nk((r || [])[0]); if (/^(nhom hhdv mua vao )?\d hang hoa dich vu/.test(a0)) sec = a0.replace('nhom hhdv mua vao ', ''); // nhóm trong bảng kê kèm tờ khai
      const date = ymd(g(r || [], 'date')), no = t(r || [], 'no'); if (!date || !no || !/\d/.test(no)) return;
      let rate = g(r, 'rate'); rate = typeof rate === 'number' ? (rate > 0 && rate < 1 ? Math.round(rate * 100) : rate) + '%' : t(r, 'rate').replace(/\s+%/, '%');
      const x = { kh: t(r, 'kh'), no, date, mst: t(r, 'mst').replace(/\s/g, ''), party: t(r, 'party'), item: t(r, 'item'), val: num(g(r, 'val')), rate, vat: num(g(r, 'vat')), status: t(r, 'status'), pl: t(r, 'pl'), gc: t(r, 'gc'), mtc: t(r, 'mtc'), ct: t(r, 'ct') }, nhom = nk(t(r, 'nhom')) || sec, ht = ymd(g(r, 'ht'));
      if (/^\d+$/.test(x.rate)) x.rate += '%';
      if (!x.rate && x.val) { const q = x.vat / x.val * 100, n = [0, 5, 8, 10].find(k => Math.abs(q - k) < .06); x.rate = n == null ? 'nhiều mức' : n + '%'; }
      Object.assign(x, keKhai(kind, x));
      if (kind === 'ban' && /khong chiu thue/.test(nhom)) x.rate = 'KCT';
      if (/khong phai tong hop/.test(nhom) || /^kkknt$/.test(nk(x.rate))) Object.assign(x, { kt: 'Không', why: 'Không tổng hợp trên tờ khai' });
      else if (kind === 'mua' && /khong du dieu kien/.test(nhom)) Object.assign(x, { kt: 'Không', why: 'Không đủ điều kiện khấu trừ' });
      if (ht && monthOf(ht) !== monthOf(date)) x.ky = monthOf(ht); // phần mềm kế toán lên tờ khai theo ngày hạch toán
      if (d.ky) x.ky = d.ky; // hóa đơn thuộc kỳ của tờ khai, dù ngày hóa đơn khác tháng
      if (kind === 'ban') { // gộp các dòng cùng số hóa đơn
        const k = invKey('ban', x) + '|' + x.kt + '|' + (x.ky || ''); if (by[k]) { by[k].val += x.val; by[k].vat += x.vat; if (by[k].rate !== x.rate) by[k].rate = 'nhiều mức'; return; } by[k] = x;
      }
      out.push(x);
    });
    return out;
  }
  const invKey = (kind, x) => (kind === 'ban' ? nk(x.kh) || (x.mtc ? 'mtc ' + nk(x.mtc) : 'ng ' + x.date + nk(x.party)) : (x.mst || nk(x.party))) + '|' + stripNo(x.no) + '|' + x.date.slice(0, 4);
/** dòng này có kê khai trong kỳ không. Ưu tiên cột PHÂN LOẠI, không có thì theo trạng thái hóa đơn */
  function keKhai(kind, x) {
    const p = nk(x.pl), t = nk(x.status), no = why => ({ kt: 'Không', why }), yes = why => ({ kt: 'Có', why: why || '' });
    if (p) {
      if (/^bo\b/.test(p) || /\bkkknt\b|khong ke khai/.test(p)) return no(x.pl);
      if (/\bkk\b/.test(p)) return yes(x.pl);
      if (/^thay the thang|ky truoc|^lai (nh|ngan hang)/.test(p) || kind === 'mua' && /^tra lai hang ban/.test(p)) return no(x.pl);
      return yes(x.pl);
    }
    if (/da bi thay the|huy|xoa bo|khong hop le/.test(t)) return no(x.status);
    return /thay the|dieu chinh/.test(t) && !/da bi/.test(t) ? yes('Kiểm tra kỳ: ' + x.status) : yes();
  }

  /* ---------- VAT ---------- */
  const sum = (L, f) => L.reduce((s, x) => s + (+f(x) || 0), 0);
  const ky = x => x.ky || monthOf(x.date); // tháng kê khai, vd "T10/2026"
  /** tháng (1–12) của một kỳ; kỳ quý tính vào tháng cuối quý, kỳ năm vào tháng 12 */
  function kyMonth(q) { const m = String(q).match(/^([TQ])(\d{1,2})\//); return !m ? 12 : m[1] === 'T' ? +m[2] : m[2] * 3; }
  /** hàm kiểm tra một dòng đã có trong sổ chưa. Mỗi nguồn ghi hóa đơn một kiểu (ký hiệu / mã tra cứu / số chứng từ),
   *  nên hóa đơn bán từ 2 nguồn khác nhau được so bằng số + ngày + tiền; hóa đơn mua so bằng MST + số + năm (+ ký hiệu nếu cả 2 bên có) */
  function dupCheck(kind, old) {
    if (kind === 'ban') {
      const type = x => x.kh ? 'k' : x.mtc ? 'm' : 'c', weak = x => stripNo(x.no) + '|' + x.date + '|' + Math.round(x.val), have = new Set(), w = new Map();
      old.forEach(x => { have.add(invKey('ban', x)); const k = weak(x); w.set(k, (w.get(k) || '') + type(x)); });
      return x => { if (have.has(invKey('ban', x))) return true; const t = w.get(weak(x)); return !!t && [...t].some(c => c !== type(x)); };
    }
    const kh = x => nk(x.kh).replace(/^\d(?=[a-z])/, ''), m = new Map(); old.forEach(x => { const k = invKey('mua', x); if (!m.has(k)) m.set(k, new Set()); m.get(k).add(kh(x)); });
    return x => { const a = m.get(invKey('mua', x)), b = kh(x); return !!a && (!b || a.has('') || a.has(b)); };
  }
  /** đọc tờ khai 01/GTGT: {q: 'T2/2026', c: {22: …, 43: …}} hoặc null */
  function parseTk(rows) {
    const c = {}; let q = '';
    rows.slice(0, 80).forEach(r => (r || []).forEach((v, i) => {
      if (typeof v !== 'string') return; const m = v.trim().match(/^\[(\d{2}[a-z]?)\]$/); if (m) { const n = r.slice(i + 1).find(x => x != null && x !== ''); if (n != null && !/^\[/.test(String(n))) c[m[1]] = num(n); }
      const k = nk(v).match(/ky tinh thue.*?(thang|quy) (\d{1,2}) (?:nam )?(\d{4})/); if (k) q = (k[1] === 'thang' ? 'T' : 'Q') + +k[2] + '/' + k[3];
    }));
    return q && ['22', '25', '35', '43'].every(k => k in c) ? { q, c } : null;
  }
  /** kỳ liền sau: T12/2026 → T1/2027 */
  function nextKy(q) { const m = String(q).match(/^([TQ])(\d+)\/(\d+)$/); if (!m) return ''; const last = m[1] === 'T' ? 12 : 4; return +m[2] < last ? `${m[1]}${+m[2] + 1}/${m[3]}` : `${m[1]}1/${+m[3] + 1}`; }
  /** by = 'thang' | 'quy'. Kỳ có tờ khai lấy số trên tờ khai, kỳ khác tính từ hóa đơn.
   *  Đầu vào chưa khấu trừ hết chuyển sang kỳ sau. gap = các kỳ thiếu dữ liệu đứng trước, mo = chưa biết số khấu trừ đầu kỳ. */
  function vat(st, year, by) {
    const mode = st.cfg.mode === 'thang' ? 'thang' : 'quy';
    if (by === 'quy' && mode === 'thang') { // khai theo tháng: quý = cộng 3 tháng
      const M = vat(st, year, 'thang');
      return [0, 1, 2, 3].map(i => { const A = M.slice(i * 3, i * 3 + 3), o = { q: `Q${i + 1}/${year}`, dau: A[0].dau, chuyen: A[2].chuyen, src: 'Cộng 3 tháng', gap: [...new Set(A.flatMap(x => x.gap))], mo: A.some(x => x.mo) }; ['ds', 'ra', 'vao', 'phai', 'nop', 'con'].forEach(k => o[k] = sum(A, x => x[k])); return o; });
    }
    const n = by === 'thang' ? 12 : 4, at = q => kyYear(q) !== year ? 0 : by === 'thang' ? kyMonth(q) : Math.ceil(kyMonth(q) / 3), out = [], P = by === 'thang' ? 'T' : 'Q', tks = st.tk || [], memo = {};
    const atm = q => memo[q] === undefined ? (memo[q] = at(q)) : memo[q], Z = Array.from({ length: n + 1 }, () => ({ ds: 0, ra: 0, vao: 0, nop: 0, n: 0 }));
    // "Trả lại": hóa đơn do bên kia xuất khi trả hàng, được trừ vào bên đối diện (trả hàng bán → giảm đầu ra, trả hàng mua → giảm đầu vào)
    st.ban.forEach(x => { const z = Z[atm(ky(x))]; z.n++; if (x.kt === 'Trả lại') z.vao -= +x.vat || 0; else if (x.kt !== 'Không') { z.ds += +x.val || 0; z.ra += +x.vat || 0; } });
    st.mua.forEach(x => { const z = Z[atm(ky(x))]; z.n++; if (x.kt === 'Trả lại') { z.ds -= +x.val || 0; z.ra -= +x.vat || 0; } else if (x.kt !== 'Không') z.vao += +x.vat || 0; });
    st.thue.forEach(x => { if (x.loai === 'GTGT') Z[atm(x.q)].nop += +x.amt || 0; });
    const prev = tks.find(t => t.q === P + n + '/' + (year - 1)), open = +(st.cfg.openVat || {})[year] || 0;
    let carry = prev ? prev.c['43'] : open, known = !!prev || open > 0, miss = [];
    for (let i = 1; i <= n; i++) {
      const q = P + i + '/' + year, t = tks.find(k => k.q === q), z = Z[i], set = (st.cfg.dau || {})[q]; let r;
      if (t) { r = { ds: t.c['34'] || 0, ra: t.c['35'], vao: t.c['25'], dau: t.c['22'], phai: t.c['40'] || 0, chuyen: t.c['43'], src: 'Tờ khai', gap: [], mo: false }; known = true; miss = []; }
      else {
        if (set != null) { carry = set; known = true; miss = []; }
        const net = Math.round(z.ra - z.vao - carry), has = z.n > 0;
        r = { ds: z.ds, ra: z.ra, vao: z.vao, dau: carry, phai: Math.max(0, net), chuyen: Math.max(0, -net), src: has ? 'Hóa đơn' : '', gap: has && known ? miss : [], mo: has && !known && i > 1 };
        if (has) { miss = []; known = true; } else miss = [...miss, q];
      }
      carry = r.chuyen; out.push(Object.assign({ q }, r, { nop: z.nop, con: r.phai - z.nop }));
    }
    return out;
  }
  const empty = () => ({ v: 1, app: 'thue', cfg: { name: 'Đơn vị mới', mst: '', code: '', mode: 'thang', openVat: {}, dau: {} }, ban: [], mua: [], thue: [], tk: [], files: [], log: [], lastBackup: '' });

  const API = { nk, num, ymd, serial, monthOf, kyYear, kyMonth, FIELDS, KIND, mapCols, okMap, detect, headerOf, ownOf, guessCo, parse, invKey, keKhai, sum, ky, vat, dupCheck, parseTk, nextKy, empty };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Logic = API;
})(typeof window !== 'undefined' ? window : globalThis);
