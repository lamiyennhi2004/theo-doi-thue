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
  const MONEY = [F('val', 'Tiền chưa thuế', [/(chua (co )?thue|truoc thue)/, /doanh so|doanh thu|thanh tien|gia tri h/], 1), F('rate', 'Thuế suất', [/thue suat/]), F('vat', 'Tiền thuế GTGT', [/tien thue/, /thue gtgt/, /^thue$|^vat$/], 1), F('status', 'Trạng thái', [/trang thai|tinh trang/]), F('pl', 'Phân loại', [/^phan loai/]), F('gc', 'Ghi chú', [/^ghi chu/])];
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
  const join2 = (a, b) => Array.from({ length: Math.max(a.length, (b || []).length) }, (_, i) => [a[i], (b || [])[i]].filter(x => x != null && x !== '').join(' '));
  /** file tải từ trang hóa đơn điện tử có cả cột người bán lẫn người mua: bên nào là đơn vị mình thì ra loại file */
  function sideOf(rows, hdr, header, own, title) {
    const H = header.map(nk), b = H.findIndex(h => /^(mst|ma so thue).*ban/.test(h)), m = H.findIndex(h => /^(mst|ma so thue).*mua/.test(h)), t = nk(title);
    if (b >= 0 && m >= 0) {
      const A = rows.slice(hdr + 1).filter(r => r && r[b] && r[m]), col = j => A.map(r => String(r[j]).trim()), B = col(b), M = col(m);
      if (own) { const nb = B.filter(x => x === own).length, nm = M.filter(x => x === own).length; if (nb !== nm) return nb > nm ? 'ban' : 'mua'; }
      const db = new Set(B).size, dm = new Set(M).size; if (db !== dm) return db < dm ? 'ban' : 'mua';
    }
    return /\b(ban ra|ban)\b/.test(t) && !/\bmua\b/.test(t) ? 'ban' : /\bmua\b/.test(t) && !/\bban\b/.test(t) ? 'mua' : '';
  }
  /** tìm loại file + dòng tiêu đề; two = tiêu đề gộp 2 dòng. o: {only, own: MST đơn vị, sheet: tên sheet} */
  function detect(rows, o) {
    o = o || {}; let best = null; const top = rows.slice(0, 12).map(r => (r || []).filter(x => typeof x === 'string')).filter(r => r.length && r.length <= 3).flat().join(' ');
    for (let i = 0; i < Math.min(rows.length, 45); i++) for (const two of [false, true]) {
      const h = two ? join2(rows[i] || [], rows[i + 1]) : rows[i] || [];
      for (const kind of o.only ? [o.only] : ['ban', 'mua']) { const map = mapCols(kind, h), ok = okMap(kind, map), sc = score(kind, map) + (ok ? 20 : 0) - (two ? 2 : 0); if (!best || sc > best.s) best = { kind, hdr: i, two, map, ok, s: sc }; }
    }
    if (!best) return { kind: o.only || 'ban', hdr: 0, two: false, map: mapCols(o.only || 'ban', []), ok: false, s: 0 };
    if (!o.only) { const h = headerOf(rows, best), k = sideOf(rows, best.hdr + (best.two ? 1 : 0), h, o.own, o.sheet || '') || sideOf([], 0, [], '', top); if (k && k !== best.kind) { const map = mapCols(k, h); if (okMap(k, map) || !best.ok) Object.assign(best, { kind: k, map, ok: okMap(k, map) }); } }
    return best;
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
    body.forEach(r => {
      const date = ymd(g(r || [], 'date')), no = t(r || [], 'no'); if (!date || !no || !/\d/.test(no)) return;
      let rate = g(r, 'rate'); rate = typeof rate === 'number' ? (rate > 0 && rate < 1 ? Math.round(rate * 100) : rate) + '%' : t(r, 'rate');
      const x = { kh: t(r, 'kh'), no, date, mst: t(r, 'mst').replace(/\s/g, ''), party: t(r, 'party'), item: t(r, 'item'), val: num(g(r, 'val')), rate, vat: num(g(r, 'vat')), status: t(r, 'status'), pl: t(r, 'pl'), gc: t(r, 'gc') };
      if (!x.rate && x.val) { const q = x.vat / x.val * 100, n = [0, 5, 8, 10].find(k => Math.abs(q - k) < .06); x.rate = n == null ? 'nhiều mức' : n + '%'; }
      Object.assign(x, keKhai(kind, x));
      if (kind === 'ban') { // gộp các dòng cùng số hóa đơn
        const k = invKey('ban', x); if (by[k]) { by[k].val += x.val; by[k].vat += x.vat; return; } by[k] = x;
      }
      out.push(x);
    });
    return out;
  }
  const invKey = (kind, x) => (kind === 'ban' ? nk(x.kh) : (x.mst || nk(x.party))) + '|' + stripNo(x.no) + '|' + x.date.slice(0, 4);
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
  /** by = 'thang' | 'quy'. Đầu vào chưa khấu trừ hết được chuyển sang kỳ sau. */
  function vat(st, year, by) {
    const n = by === 'thang' ? 12 : 4, at = q => kyYear(q) !== year ? 0 : by === 'thang' ? kyMonth(q) : Math.ceil(kyMonth(q) / 3), out = [];
    let carry = +(st.cfg.openVat || {})[year] || 0;
    for (let i = 1; i <= n; i++) {
      const B = st.ban.filter(x => at(ky(x)) === i), M = st.mua.filter(x => at(ky(x)) === i), co = x => x.kt !== 'Không', ra = sum(B.filter(co), x => x.vat), vao = sum(M, x => co(x) ? x.vat : 0);
      const net = Math.round(ra - vao - carry), dau = carry, phai = Math.max(0, net); carry = Math.max(0, -net);
      const nop = sum(st.thue.filter(x => x.loai === 'GTGT' && at(x.q) === i), x => x.amt);
      out.push({ q: (by === 'thang' ? 'T' : 'Q') + i + '/' + year, ds: sum(B.filter(co), x => x.val), ra, vao, dau, phai, chuyen: carry, nop, con: phai - nop });
    }
    return out;
  }
  const empty = () => ({ v: 1, app: 'thue', cfg: { name: 'Đơn vị mới', mst: '', mode: 'thang', openVat: {} }, ban: [], mua: [], thue: [], log: [], lastBackup: '' });

  const API = { nk, num, ymd, serial, monthOf, kyYear, kyMonth, FIELDS, KIND, mapCols, okMap, detect, headerOf, ownOf, parse, invKey, keKhai, sum, ky, vat, empty };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Logic = API;
})(typeof window !== 'undefined' ? window : globalThis);
