/* ===================== ỨNG DỤNG ===================== */
const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
const { esc, vnd, dmy } = U;
const ST = { root: null, comps: [], year: new Date().getFullYear(), cur: null, tab: 'tq', q: null, dirty: false, saving: null, backed: new Set() };
/* ---------- IndexedDB lưu thư mục gốc ---------- */
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('thue-nhieu-cty', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const hset = async (k, v) => { const d = await idb(); return new Promise(r => { const t = d.transaction('h', 'readwrite'); t.objectStore('h').put(v, k); t.oncomplete = r; }); };
const hget = async k => { const d = await idb(); return new Promise(r => { const q = d.transaction('h').objectStore('h').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); };
/* ---------- thông báo ---------- */
function toast(t, kind) { const d = document.createElement('div'); d.className = 'toast ' + (kind || ''); d.textContent = t; $('#toasts').appendChild(d); setTimeout(() => d.remove(), kind === 'err' ? 8000 : 4000); }
function saveState(t, k) { const e = $('#saveSt'); if (e) { e.textContent = t; e.className = 'save ' + (k || ''); } }
/* ---------- thư mục ---------- */
async function perm(h, write) { const o = { mode: write ? 'readwrite' : 'read' }; if (!h.queryPermission) return true; if ((await h.queryPermission(o)) === 'granted') return true; try { return (await h.requestPermission(o)) === 'granted'; } catch (e) { return false; } }
async function connect() {
  if (!window.showDirectoryPicker) { toast('Trình duyệt này chưa chọn được thư mục – chuyển sang lưu trong trình duyệt.'); return useBrowser(); }
  try { const h = await showDirectoryPicker({ mode: 'readwrite', id: 'thue-root' }); await hset('root', h); try { localStorage.setItem('stx-mode', 'dir'); } catch (e) { } ST.opfs = false; await useRoot(h); } catch (e) { if (e.name !== 'AbortError') toast('Không kết nối được: ' + e.message, 'err'); }
}
async function reconnect() { const h = await hget('root'); if (!h) return connect(); if (await perm(h, true)) await useRoot(h); else toast('Chưa được cấp quyền thư mục.', 'err'); }
async function useRoot(h) { ST.root = h; ST.cur = null; ST.page = 'home'; await scanAll(); render(); }
/** chế độ không cần thư mục: lưu trong bộ nhớ riêng của trình duyệt (OPFS) */
async function useBrowser() {
  try { const r = await navigator.storage.getDirectory(), h = await r.getDirectoryHandle('So Thue Xanh', { create: true }); try { navigator.storage.persist && navigator.storage.persist(); localStorage.setItem('stx-mode', 'opfs'); } catch (e) { } ST.opfs = true; await useRoot(h); }
  catch (e) { toast('Trình duyệt không cho lưu dữ liệu: ' + e.message, 'err'); }
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
window.__useRoot = useRoot; // dùng khi kiểm thử
const YRE = /^SO THUE (\d{4})\.xlsx$/i;
async function scan() {
  const L = [];
  for await (const [name, e] of ST.root.entries()) {
    if (e.kind !== 'directory' || /^[._]/.test(name)) continue;
    const years = {}; for await (const [n, f] of e.entries()) { const m = n.match(YRE); if (f.kind === 'file' && m) years[+m[1]] = f; }
    L.push({ dir: e, folder: name, years, books: {}, sum: {} });
  }
  L.sort((a, b) => a.folder.localeCompare(b.folder, 'vi'));
  ST.allComps = L; ST.comps = L;
  const ys = new Set(); L.forEach(c => Object.keys(c.years).forEach(y => ys.add(+y)));
  if (ys.size && !ys.has(ST.year)) ST.year = Math.max(...ys);
  await Promise.all(L.map(c => loadBook(c, ST.year).catch(e => { c.err = e.message; })));
}
async function scanAll() { await scan(); await DM.load(); DM.sync(); }
async function loadBook(c, y, force) {
  if (c.books[y] && !force) return c.books[y];
  const fh = c.years[y];
  if (fh) { const f = await fh.getFile(); const b = await BOOK.load(fh, y); b._mod = f.lastModified; const mv = new Set(b.ban.filter(z => /^MUA:/.test(z.src || '')).map(z => z.src)); b.mua.forEach(x => { if (mv.has('MUA:' + x.no + '|' + x.mst)) x.moved = true; }); c.books[y] = b; }
  else { // chưa có sổ năm này: lấy thông tin từ năm gần nhất
    const ys = Object.keys(c.years).map(Number).sort((a, b) => b - a), near = ys.find(x => x < y) || ys[0];
    let info = { ten: c.folder }, dau = 0;
    if (near) { const nb = await loadBook(c, near); info = Object.assign({}, nb.info); if (near === y - 1) dau = BOOK.calc(nb).tong.conKT; }
    const b = BOOK.blank(info, y); b.info.dauNam = dau; b._new = true; c.books[y] = b;
  }
  if (!c.info || y === ST.year) c.info = c.books[y].info;
  return c.books[y];
}
async function saveBook(c, b) {
  const y = b.year, name = BOOK.fileName(y);
  const blob = await BOOK.blob(b);
  try {
    if (c.years[y] && !ST.backed.has(c.folder + y)) { // sao lưu 1 lần mỗi phiên
      const old = await c.years[y].getFile(), bk = await c.dir.getDirectoryHandle('_SAO LUU', { create: true }), d = new Date();
      const w = await (await bk.getFileHandle('SO THUE ' + y + ' (' + d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate()) + ' ' + U.pad(d.getHours()) + 'h' + U.pad(d.getMinutes()) + ').xlsx', { create: true })).createWritable();
      await w.write(old); await w.close(); ST.backed.add(c.folder + y);
    }
    const fh = c.years[y] || await c.dir.getFileHandle(name, { create: true });
    const w = await fh.createWritable(); await w.write(blob); await w.close();
    c.years[y] = fh; b._new = false; b._mod = (await fh.getFile()).lastModified; return true;
  } catch (e) {
    toast('Không ghi được "' + c.folder + '/' + name + '": ' + (/lock|busy|InvalidState|NoModification/i.test(e.name + e.message) ? 'file đang mở trong Excel – đóng Excel rồi bấm Lưu lại.' : e.message), 'err');
    return false;
  }
}
function markDirty() { ST.dirty = true; saveState('Đang lưu…', 'busy'); clearTimeout(ST.saving); ST.saving = setTimeout(saveNow, 1200); }
async function saveNow() {
  clearTimeout(ST.saving); const c = ST.cur; if (!c || !ST.dirty) return;
  const ok = await saveBook(c, c.books[ST.year]); ST.dirty = !ok;
  saveState(ok ? 'Đã lưu vào Excel ' + new Date().toLocaleTimeString('vi-VN') : 'Chưa lưu được – bấm Lưu lại', ok ? 'ok' : 'err');
}
/* tự đọc lại khi file bị sửa ở Excel */
window.addEventListener('focus', async () => {
  const c = ST.cur; if (!c || ST.dirty || !c.years[ST.year]) return;
  try { const f = await c.years[ST.year].getFile(), b = c.books[ST.year]; if (b && f.lastModified !== b._mod) { await loadBook(c, ST.year, true); renderCompany(); toast('Đã đọc lại sổ vì file Excel vừa được sửa.'); } } catch (e) { }
});
/* ---------- thêm công ty ---------- */
const safeName = s => String(s).replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
async function addCompany(v) {
  const folder = safeName(v.folder || v.ten); if (!folder) throw new Error('Chưa nhập tên công ty');
  if (ST.comps.some(c => c.folder.toLowerCase() === folder.toLowerCase())) throw new Error('Đã có thư mục "' + folder + '"');
  const dir = await ST.root.getDirectoryHandle(folder, { create: true });
  await dir.getDirectoryHandle('BAN RA', { create: true }); await dir.getDirectoryHandle('MUA VAO', { create: true });
  const c = { dir, folder, years: {}, books: {}, sum: {} };
  const b = BOOK.blank({ ten: v.ten, mst: v.mst, diachi: v.diachi, ky: v.ky, dauNam: U.num(v.dauNam) }, +v.year || ST.year);
  c.books[b.year] = b; c.info = b.info; await saveBook(c, b);
  ST.allComps.push(c); ST.allComps.sort((a, b) => a.folder.localeCompare(b.folder, 'vi'));
  if (!v.noDm) { DM.upsert(Object.assign({}, v, { folder, tt: v.tt || 'Đang làm' })); await DM.save(); DM.sync(); }
  return c;
}
/* ---------- danh mục khách hàng (file DANH MUC KHACH HANG.xlsx ở thư mục gốc) ---------- */
const DM_FILE = 'DANH MUC KHACH HANG.xlsx';
const DM_COLS = [['ma', 'Mã KH', 9, /^MA KH|^MA KHACH/], ['ten', 'Tên công ty', 42, /^TEN (CONG TY|KHACH|DOANH NGHIEP|DON VI)|^KHACH HANG$|^CONG TY$/], ['mst', 'Mã số thuế', 14, /^MA SO THUE|^MST/], ['diachi', 'Địa chỉ', 40, /^DIA CHI/],
  ['ky', 'Kỳ kê khai', 11, /^KY KE KHAI|^KY KHAI|^KE KHAI/], ['lienhe', 'Người liên hệ', 20, /^NGUOI LIEN HE|^LIEN HE|^NGUOI DAI DIEN|^GIAM DOC/], ['dt', 'Điện thoại', 14, /^DIEN THOAI|^SDT|^SO DIEN THOAI|^DT$/], ['email', 'Email', 26, /^EMAIL|^E-MAIL|^MAIL/],
  ['batdau', 'Ngày nhận làm', 13, /^NGAY (NHAN|BAT DAU)/], ['phi', 'Phí dịch vụ/tháng', 16, /^PHI/], ['tt', 'Trạng thái', 12, /^TRANG THAI|^TINH TRANG/], ['ghichu', 'Ghi chú', 30, /^GHI CHU/], ['folder', 'Thư mục', 24, /^THU MUC/]];
const TT_LIST = ['Đang làm', 'Tạm ngưng', 'Ngưng'];
const isStop = d => d && /NGUNG/.test(U.norm(d.tt));
function parseDM(rows) {
  const hi = rows.slice(0, 15).findIndex(r => (r || []).some(x => DM_COLS[1][3].test(U.norm(x))) || (r || []).some(x => /^(TEN|CONG TY)/.test(U.norm(x))) && (r || []).some(x => /MST|MA SO THUE/.test(U.norm(x))));
  if (hi < 0) return [];
  const H = rows[hi].map(U.norm), idx = {};
  DM_COLS.forEach(([k, , , re]) => { const j = H.findIndex(h => re.test(h)); if (j >= 0) idx[k] = j; });
  if (idx.ten == null) { const j = H.findIndex(h => /^TEN/.test(h)); if (j >= 0) idx.ten = j; }
  const out = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [], v = k => idx[k] == null || r[idx[k]] == null ? '' : r[idx[k]];
    const ten = String(v('ten')).trim(); if (!ten || /^(CONG|TONG)/.test(U.norm(ten)) && !/^CONG TY/.test(U.norm(ten))) continue;
    out.push({ ma: String(v('ma')).trim(), ten, mst: String(v('mst')).trim().replace(/\.0+$/, ''), diachi: String(v('diachi')).trim(), ky: /THANG/.test(U.norm(v('ky'))) ? 'M' : 'Q',
      lienhe: String(v('lienhe')).trim(), dt: String(v('dt')).trim().replace(/\.0+$/, ''), email: String(v('email')).trim(), batdau: U.toDate(v('batdau')), phi: U.num(v('phi')),
      tt: TT_LIST.find(t => U.norm(t) === U.norm(v('tt'))) || 'Đang làm', ghichu: String(v('ghichu')).trim(), folder: String(v('folder')).trim() });
  }
  return out;
}
const DM = {
  list: [],
  async load() { this.list = []; try { const fh = await ST.root.getFileHandle(DM_FILE), sh = (await XL.read(await (await fh.getFile()).arrayBuffer()))[0]; this.list = parseDM(sh.rows); } catch (e) { } },
  blob() {
    const S = XL.S, rows = [[{ v: 'DANH MỤC KHÁCH HÀNG', s: S.title }], [{ v: 'Cột Kỳ kê khai: Quý / Tháng · Trạng thái: ' + TT_LIST.join(' / ') + ' · Cột Thư mục do web điền (thư mục sổ thuế của khách).', s: S.note }], DM_COLS.map(c => ({ v: c[1], s: S.head }))];
    this.list.forEach(d => rows.push(DM_COLS.map(([k]) => k === 'ky' ? { v: d.ky === 'M' ? 'Tháng' : 'Quý', s: S.txtC } : k === 'batdau' ? (d.batdau || '') : k === 'phi' ? { v: +d.phi || 0, s: S.num } : { v: d[k] || '', s: k === 'ma' || k === 'mst' || k === 'tt' ? S.txtC : S.txt })));
    return XL.write([{ name: 'Khách hàng', rows, cols: DM_COLS.map(c => c[2]), freeze: { row: 3 }, filter: 'A3:' + XL.colName(DM_COLS.length - 1) + (rows.length) }]);
  },
  async save() { try { const w = await (await ST.root.getFileHandle(DM_FILE, { create: true })).createWritable(); await w.write(await this.blob()); await w.close(); } catch (e) { toast('Không ghi được danh mục (file đang mở trong Excel?): ' + e.message, 'err'); } },
  of(c) { return this.list.find(d => d.folder && d.folder.toLowerCase() === c.folder.toLowerCase()); },
  nextMa() { let n = 0; this.list.forEach(d => { const m = String(d.ma).match(/(\d+)$/); if (m) n = Math.max(n, +m[1]); }); return 'KH' + String(n + 1).padStart(3, '0'); },
  upsert(v) {
    let d = this.list.find(x => v.folder && x.folder === v.folder) || this.list.find(x => v.mst && x.mst && x.mst === v.mst);
    if (!d) { d = { ma: v.ma || this.nextMa(), tt: 'Đang làm' }; this.list.push(d); }
    DM_COLS.forEach(([k]) => { if (v[k] !== undefined && v[k] !== '' && k !== 'ma') d[k] = v[k]; });
    if (v.ky) d.ky = v.ky; return d;
  },
  sync() { // công ty có thư mục mà chưa có trong danh mục → tự thêm
    let add = 0;
    (ST.allComps || []).forEach(c => { if (!this.of(c)) { const i = c.info || {}; this.list.push({ ma: this.nextMa(), ten: i.ten || c.folder, mst: i.mst || '', diachi: i.diachi || '', ky: i.ky || 'Q', tt: 'Đang làm', folder: c.folder }); add++; } });
    ST.comps = (ST.allComps || []).filter(c => ST.showStop || !isStop(this.of(c)));
    if (add) this.save();
  }
};
/* ---------- nhập hóa đơn ---------- */
/** đoán loại theo đường dẫn: thư mục/tên file gần nhất có chữ BÁN RA / MUA VÀO */
function hintOf(path) {
  const seg = String(path || '').split(/[\\/]/).reverse();
  for (const p of seg) { const n = U.norm(p); if (/MUA VAO|DAU VAO|\bMUA\b/.test(n)) return 'mua?'; if (/BAN RA|DAU RA|\bBAN\b/.test(n)) return 'ban?'; }
  return '';
}
const isXlsx = n => /\.xlsx$/i.test(n) && !/^~\$/.test(n) && !/^SO THUE \d{4}/i.test(n);
async function readFiles(files, c) { // files: [{f, path}] hoặc File
  const out = [];
  for (const it of files) {
    const f = it.f || it, path = it.path || f.webkitRelativePath || f.name;
    try {
      const P = await PARSE.file(f, hintOf(path), c.info && c.info.mst);
      if (!P.length) out.push({ file: path, err: 'Không thấy bảng hóa đơn (cần dòng tiêu đề có "Số hóa đơn" và "Ngày…")' });
      P.forEach(p => out.push({ file: path, f, sheet: p.sheet, kind: p.kind, items: p.items.map(x => Object.assign(x, { src: x.src || f.name })) }));
    } catch (e) { out.push({ file: path, err: e.message }); }
  }
  return out;
}
/** quét đệ quy (thư mục tháng bên trong vẫn đọc), bỏ thư mục bắt đầu bằng _ hoặc . */
async function walk(dir, path, acc, depth) {
  for await (const [n, h] of dir.entries()) {
    if (h.kind === 'directory') { if (!/^[_.]/.test(n) && depth < 6) await walk(h, path + n + '/', acc, depth + 1); }
    else if (isXlsx(n)) acc.push({ f: await h.getFile(), path: path + n });
  }
  return acc;
}
async function scanFolders(c) {
  const files = [];
  for (const sub of ['BAN RA', 'MUA VAO']) { let d; try { d = await c.dir.getDirectoryHandle(sub); } catch (e) { continue; } await walk(d, sub + '/', files, 0); }
  ST.lastScan = files.length;
  return files.length ? readFiles(files, c) : [];
}
/** đọc thư mục/file kéo thả vào */
async function dropFiles(dt) {
  const acc = [], entries = [...dt.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  const fileOf = e => new Promise((r, j) => e.file(r, j));
  const readAll = d => new Promise(r => { const rd = d.createReader(), all = []; const step = () => rd.readEntries(es => { if (!es.length) return r(all); all.push(...es); step(); }, () => r(all)); step(); });
  async function go(e, path, depth) {
    if (e.isFile) { if (isXlsx(e.name)) acc.push({ f: await fileOf(e), path: path + e.name }); }
    else if (e.isDirectory && !/^[_.]/.test(e.name) && depth < 7) for (const x of await readAll(e)) await go(x, path + e.name + '/', depth + 1);
  }
  for (const e of entries) await go(e, '', 0);
  return acc;
}
/** tính trước khi ghi: số mới / trùng theo năm (trùng giữa nhiều file cũng chỉ tính 1 lần) */
async function preview(c, parsed, replace) {
  const mode = c.info.ky, rows = [], seenG = {}, cleared = {};
  for (const p of parsed) {
    if (p.err) { rows.push(p); continue; }
    if (p.kind === 'ckm') { // đối chiếu danh sách hóa đơn chiết khấu với sổ mua vào
      const fix = [], ok = [], miss = [];
      for (const x of p.items) {
        const y = x.date ? x.date.getFullYear() : ST.year, b = await loadBook(c, y), nx = U.norm(x.name);
        const cand = b.mua.filter(z => U.stripNo(z.no) === x.no), z = cand.find(z => nx && U.norm(z.name).slice(0, 25) === nx.slice(0, 25)) || cand.find(z => Math.abs(Math.abs(z.val + z.vat) - x.amt) <= 2) || cand[0];
        if (!z) miss.push(x); else if (z.val > 0) fix.push({ z, x, y }); else ok.push(x);
      }
      rows.push({ file: p.file, sheet: p.sheet, kind: 'ckm', year: p.items[0] && p.items[0].date ? p.items[0].date.getFullYear() : ST.year, items: p.items, ckm: { fix, ok, miss }, moi: fix.length, trung: ok.length, huy: 0, vat: -fix.reduce((s, f) => s + 2 * f.z.vat, 0) });
      continue;
    }
    const byY = {}; p.items.forEach(x => { const y = BOOK.yearOf(p.kind, x, mode) || ST.year; (byY[y] = byY[y] || []).push(x); });
    for (const y of Object.keys(byY)) {
      const b = await loadBook(c, +y), list = byY[y], g = y + p.kind;
      const key = p.kind === 'ban' ? BOOK.keyBan : p.kind === 'mua' ? BOOK.keyMua : (x => (x.date ? x.date.getTime() : '') + '|' + x.amt + '|' + x.ky);
      const have = replace ? new Set() : new Set((p.kind === 'nop' ? b.nop : b[p.kind]).map(key)), seen = seenG[g] = seenG[g] || new Set(); let moi = 0, trung = 0, huy = 0, vat = 0;
      if (replace && !cleared[g]) cleared[g] = (p.kind === 'nop' ? b.nop : b[p.kind]).length;
      const mine = new Set(); // cùng 1 file có thể có nhiều dòng cùng số HĐ (nhiều thuế suất) → giữ nguyên
      list.forEach(x => { const k = key(x); if (have.has(k) || seen.has(k)) { trung++; x._dup = true; return; } x._dup = false; mine.add(k); moi++; if (p.kind !== 'nop') { if (PARSE.badStatus(x.status)) { huy++; x.skip = true; } if (!x.skip) vat += x.vat; } else vat += x.amt; });
      mine.forEach(k => seen.add(k));
      rows.push({ file: p.file, f: p.f, sheet: p.sheet, kind: p.kind, year: +y, items: list, moi, trung, huy, vat });
    }
  }
  rows.cleared = cleared; return rows;
}
async function commit(c, rows, replace) {
  const touched = new Set(), done = new Set(); let them = 0;
  for (const r of rows) {
    if (r.err) continue;
    if (r.kind === 'ckm') { r.ckm.fix.forEach(({ z, y }) => { z.val = -Math.abs(z.val); z.vat = -Math.abs(z.vat); z.note = z.note || 'HĐ chiết khấu thương mại (theo chứng từ giảm giá hàng mua)'; touched.add(y); them++; }); continue; }
    const b = await loadBook(c, r.year), g = r.year + r.kind;
    if (replace && !done.has(g)) { if (r.kind === 'nop') b.nop = []; else b[r.kind] = []; done.add(g); touched.add(r.year); }
    const fixCk = r.items.some(x => x._dup && x.ckInv);
    if (!r.moi && !fixCk) continue;
    b._ckUpd = 0; them += BOOK.merge(b, r.kind, r.items.filter(x => !x._dup || x.ckInv).map(x => { delete x._dup; return x; })).them; touched.add(r.year);
  }
  for (const y of touched) { const b = c.books[y]; if (b.info.traHang && b.info.traHang.length) applyTraHang(b); await saveBook(c, b); }
  return { them, years: [...touched] };
}
/** lưu bản gốc file up lên vào thư mục công ty: BAN RA|MUA VAO / T<mm>-<yyyy> / tên file */
async function keepOriginals(c, rows) {
  const byF = new Map();
  rows.forEach(r => { if (r.err || !r.f || r.kind === 'nop') return; const o = byF.get(r.f) || { ban: 0, mua: 0, ds: [] }; o[r.kind] += r.items.length; r.items.forEach(x => x.date && o.ds.push(x.date)); byF.set(r.f, o); });
  let n = 0;
  for (const [f, o] of byF) {
    try {
      const sub = o.ban >= o.mua ? 'BAN RA' : 'MUA VAO', cnt = {}; o.ds.forEach(d => { const k = U.pad(d.getMonth() + 1) + '-' + d.getFullYear(); cnt[k] = (cnt[k] || 0) + 1; });
      const mon = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0], d1 = await c.dir.getDirectoryHandle(sub, { create: true }), d2 = mon ? await d1.getDirectoryHandle('T' + mon, { create: true }) : d1;
      const w = await (await d2.getFileHandle(f.name, { create: true })).createWritable(); await w.write(f); await w.close(); n++;
    } catch (e) { }
  }
  return n;
}
/* ---------- Google Sheet ---------- */
const GS_CODE = key => `// VALA – cầu nối Google Sheet (chỉ đọc)
// 1) Mở Google Sheet › Tiện ích mở rộng › Apps Script › dán toàn bộ đoạn này › Lưu
// 2) Triển khai › Tùy chọn triển khai mới › Loại: Ứng dụng web
//    Thực thi với tư cách: Tôi · Ai có quyền truy cập: Bất kỳ ai › Triển khai › Cho phép
// 3) Sao chép URL ứng dụng web (…/exec) dán vào web VALA
// Không có mã bí mật dưới đây thì không ai đọc được dữ liệu.
const MA_BI_MAT = '${key}';
function doGet(e) {
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  if (((e && e.parameter && e.parameter.key) || '') !== MA_BI_MAT) return out({ error: 'Sai mã bí mật' });
  const ss = SpreadsheetApp.getActiveSpreadsheet(), tz = ss.getSpreadsheetTimeZone();
  const sheets = ss.getSheets().map(s => ({ name: s.getName(), rows: s.getDataRange().getValues()
    .map(r => r.map(v => v instanceof Date ? Utilities.formatDate(v, tz, 'dd/MM/yyyy') : v)) }));
  return out({ name: ss.getName(), sheets: sheets });
}`;
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
function sheetKind(link) {
  if (/script\.google(usercontent)?\.com\/macros\//.test(link)) return 'script';
  if (/docs\.google\.com\/spreadsheets\//.test(link)) return 'sheet';
  return '';
}
async function fetchSheet(link) {
  const k = sheetKind(link);
  if (k === 'script') {
    const r = await fetch(link, { redirect: 'follow' }); const t = await r.text(); let j;
    try { j = JSON.parse(t); } catch (e) { throw new Error('Link Apps Script chưa trả dữ liệu. Kiểm tra lúc Triển khai đã chọn "Ai có quyền truy cập: Bất kỳ ai" và dùng URL kết thúc bằng /exec.'); }
    if (j.error) throw new Error(j.error + ' – kiểm tra mã bí mật trong link.');
    return { name: j.name, sheets: j.sheets.map(s => ({ name: s.name, rows: s.rows })) };
  }
  if (k === 'sheet') {
    let url; const pub = link.match(/\/spreadsheets\/d\/e\/([\w-]+)/), id = link.match(/\/spreadsheets\/d\/([\w-]{20,})/);
    if (pub) url = 'https://docs.google.com/spreadsheets/d/e/' + pub[1] + '/pub?output=xlsx'; else if (id) url = 'https://docs.google.com/spreadsheets/d/' + id[1] + '/export?format=xlsx'; else throw new Error('Không nhận ra link Google Sheet');
    let r; try { r = await fetch(url, { redirect: 'follow' }); } catch (e) { throw new Error('Không tải được Sheet: Sheet đang để riêng tư (hoặc máy không có mạng). Dùng cách 1 – Apps Script, dữ liệu vẫn giữ riêng tư.'); }
    if (!r.ok) throw new Error('Google trả lỗi ' + r.status + '. Sheet cần chia sẻ "Bất kỳ ai có đường liên kết", hoặc dùng cách Apps Script.');
    const buf = await r.arrayBuffer(); if (new Uint8Array(buf)[0] !== 0x50) throw new Error('Google không trả file Excel (Sheet chưa chia sẻ). Dùng cách Apps Script.');
    return { name: '', sheets: await XL.read(buf) };
  }
  throw new Error('Link phải là Google Sheet (docs.google.com/spreadsheets/…) hoặc Apps Script (script.google.com/macros/…/exec)');
}
async function sheetParsed(c) {
  const S = await fetchSheet(c.info.sheet), nm = S.name || 'Google Sheet';
  return PARSE.sheets(S.sheets, '', c.info.mst).map(p => ({ file: '🔗 ' + nm, sheet: p.sheet, kind: p.kind, items: p.items.map(x => Object.assign(x, { src: x.src || 'Google Sheet' })) }));
}
async function syncSheet(c) {
  try { toast('Đang đọc Google Sheet…'); const P = await sheetParsed(c); if (!P.length) return toast('Sheet không có bảng hóa đơn nào đọc được', 'err'); dlgImport(P, { sheet: true }); }
  catch (e) { toast(e.message, 'err'); }
}
async function syncAll() {
  const L = ST.comps.filter(c => c.info && c.info.sheet); if (!L.length) return toast('Chưa công ty nào kết nối Google Sheet (vào công ty › Cài đặt).');
  let ok = 0, them = 0; const bad = [];
  for (const c of L) { try { const P = await sheetParsed(c), rows = await preview(c, P, !!c.info.sheetGoc); const r = await commit(c, rows, !!c.info.sheetGoc); them += r.them; ok++; } catch (e) { bad.push((c.info.ten || c.folder) + ': ' + e.message); } }
  render(); toast('Đã cập nhật ' + ok + '/' + L.length + ' công ty từ Google Sheet · thêm ' + them + ' dòng', bad.length ? 'err' : '');
  bad.forEach(t => toast(t, 'err'));
}
function dlgSheet(c, b) {
  const cur = b.info.sheet || '', key = (cur.match(/[?&]key=([\w]+)/) || [])[1] || newKey();
  const m = modal(`<h2>🔗 Kết nối Google Sheet – ${esc(b.info.ten || c.folder)}</h2>
   <p class="sub" style="margin-bottom:10px">Web đọc hóa đơn bán ra, mua vào, thuế đã nộp từ Sheet rồi ghi vào sổ Excel của công ty (vẫn lưu trong thư mục). Mỗi lần bấm <b>Cập nhật từ Sheet</b> là lấy số mới nhất.</p>
   <div class="gs"><div class="gsc on" data-w="1"><b>Cách 1 · Apps Script</b> <span class="chip nop">khuyên dùng – Sheet vẫn riêng tư</span><ol><li>Bấm <b>Sao chép mã</b>, mở Google Sheet › <i>Tiện ích mở rộng › Apps Script</i>, dán, Lưu.</li><li><i>Triển khai › Tùy chọn triển khai mới › Ứng dụng web</i>: Thực thi với tư cách <b>Tôi</b>, quyền truy cập <b>Bất kỳ ai</b> › Triển khai.</li><li>Dán URL <b>…/exec</b> vào ô bên dưới.</li></ol><button class="btn sec" id="gCopy">📋 Sao chép mã</button></div>
   <div class="gsc" data-w="2"><b>Cách 2 · Link chia sẻ</b><ol><li>Trong Sheet bấm <i>Chia sẻ › Bất kỳ ai có đường liên kết › Người xem</i>.</li><li>Dán link Sheet vào ô bên dưới.</li></ol><p class="mut">Nhanh nhưng ai có link cũng xem được số liệu.</p></div></div>
   <div class="frm col" style="margin-top:12px"><label>Link Apps Script (…/exec) hoặc link Google Sheet<input id="gL" value="${esc(cur.replace(/[?&]key=[\w]+/, ''))}" placeholder="https://script.google.com/macros/s/…/exec"></label>
   <label class="ck"><input type="checkbox" id="gG" ${b.info.sheetGoc ? 'checked' : ''}> Lấy Sheet làm gốc: mỗi lần cập nhật thay toàn bộ dữ liệu năm trong sổ bằng dữ liệu Sheet (bỏ chọn = chỉ thêm hóa đơn mới)</label></div>
   <div class="row r">${cur ? '<button class="btn sec" id="gDel">Bỏ kết nối</button>' : ''}<span class="sp"></span><button class="btn sec" id="gX">Đóng</button><button class="btn" id="gOK">Lưu & đọc thử</button></div>`);
  $('#gCopy').onclick = async () => { const t = GS_CODE(key); try { await navigator.clipboard.writeText(t); } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); } toast('Đã sao chép mã Apps Script (đã có sẵn mã bí mật riêng)'); };
  $('#gX').onclick = () => m.hidden = true;
  if ($('#gDel')) $('#gDel').onclick = () => { b.info.sheet = ''; b.info.sheetGoc = false; markDirty(); m.hidden = true; renderCompany(); toast('Đã bỏ kết nối Google Sheet'); };
  $('#gOK').onclick = async () => {
    let L = $('#gL').value.trim(); if (!sheetKind(L)) return toast('Link chưa đúng: cần link Apps Script …/exec hoặc link Google Sheet', 'err');
    if (sheetKind(L) === 'script') L = L.replace(/[?#].*$/, '') + '?key=' + key;
    b.info.sheet = L; b.info.sheetGoc = $('#gG').checked; c.info = b.info; m.hidden = true; markDirty(); await saveNow(); syncSheet(c);
  };
}
/* ===================== GIAO DIỆN ===================== */
const KIND = { ban: 'Bán ra', mua: 'Mua vào', nop: 'Thuế đã nộp', ckm: 'HĐ chiết khấu (giảm giá hàng mua)' };
const curQ = () => 'Q' + (Math.floor(new Date().getMonth() / 3) + 1) + '/' + ST.year;
function sumQ(b, q) { // gộp số theo quý cho cả công ty kê khai tháng
  const C = BOOK.calc(b), ms = U.kyMonths(q), M = C.months.filter(x => ms.includes(x.m));
  const K = C.ky.filter(k => b.info.ky === 'M' ? ms.includes(+k.k.slice(0, 2)) : k.k === q);
  const s = (a, k) => a.reduce((t, x) => t + (x[k] || 0), 0);
  return { C, M, K, banSo: s(M, 'banSo'), banDs: s(M, 'banDs'), muaSo: s(M, 'muaSo'), muaGt: s(M, 'muaGt'), ra: s(K, 'ra'), vao: s(K, 'vao'), dauKy: K.length ? K[0].dauKy : 0, phaiNop: s(K, 'phaiNop'), conKT: K.length ? K[K.length - 1].conKT : 0, daNop: s(K, 'daNop'), con: s(K, 'con') };
}
function render() {
  $('#app').classList.toggle('noroot', !ST.root);
  renderSide();
  if (!ST.root) return renderWelcome();
  if (ST.cur) renderCompany(); else if (ST.page === 'dm') renderDM(); else renderHome();
}
function renderSide() {
  const ys = new Set([ST.year, new Date().getFullYear()]); ST.comps.forEach(c => Object.keys(c.years).forEach(y => ys.add(+y)));
  $('#yearSel').innerHTML = [...ys].sort((a, b) => b - a).map(y => `<option ${y === ST.year ? 'selected' : ''}>${y}</option>`).join('');
  $('#rootName').textContent = ST.root ? (ST.opfs ? 'Bộ nhớ trình duyệt' : ST.root.name) : 'Chưa kết nối';
  $('#clist').innerHTML = `<button class="ci ${!ST.cur && ST.page !== 'dm' ? 'on' : ''}" data-i="-1"><span class="av all">∑</span><span class="nm"><b>Tổng quan các công ty</b><small>${ST.comps.length} công ty đang theo dõi</small></span></button>
    <button class="ci ${!ST.cur && ST.page === 'dm' ? 'on' : ''}" data-i="-2"><span class="av all">📇</span><span class="nm"><b>Danh mục khách hàng</b><small>${DM.list.length} khách hàng</small></span></button><div class="sep">Công ty</div>` +
    ST.comps.map((c, i) => { const b = c.books[ST.year], s = b ? { con: BOOK.calc(b).ky.filter(z => new Date() > kyEnd(z.k)).reduce((t, z) => t + z.con, 0) } : null, ten = (c.info && c.info.ten) || c.folder;
      return `<button class="ci ${ST.cur === c ? 'on' : ''}" data-i="${i}"><span class="av">${esc(initials(ten))}</span><span class="nm"><b>${esc(ten)}</b><small>${esc((c.info && c.info.mst) || c.folder)}</small></span>${s && s.con > 0 ? `<span class="bd" title="Còn phải nộp các kỳ đã kết thúc">${short(s.con)}</span>` : ''}</button>`; }).join('');
  $$('#clist .ci').forEach(x => x.onclick = () => { const i = +x.dataset.i; ST.cur = i < 0 ? null : ST.comps[i]; ST.page = i === -2 ? 'dm' : 'home'; ST.tab = 'tq'; render(); });
}
const initials = s => (U.norm(s).replace(/^CONG TY|^CTY|TNHH|CO PHAN|MTV|\bTM\b|\bDV\b/g, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('') || '?');
const short = n => Math.abs(n) >= 1e9 ? (n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tỷ' : Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tr' : vnd(n);
function renderWelcome() {
  $('#main').innerHTML = `<div class="wel"><div class="wel-brand"><span class="wel-ic">${LOGO}</span><span class="wel-wm">VALA</span></div>
   <div class="wel-r"><div class="start">
    <h2>Bắt đầu</h2><p class="sub">Chọn nơi lưu dữ liệu</p>
    <button class="opt main" id="wConn"><span class="oi">📁</span><span class="ot"><strong>Kết nối thư mục trên máy</strong><small>Mỗi khách hàng 1 thư mục, sổ thuế là file Excel. Đặt thư mục trong OneDrive / Google Drive để đồng bộ.</small></span><span class="tag2">Khuyên dùng</span></button>
    <button class="opt" id="wRe" hidden><span class="oi">🔄</span><span class="ot"><strong>Mở lại thư mục lần trước</strong><small>Tiếp tục với thư mục đã kết nối</small></span></button>
    <button class="opt" id="wBr"><span class="oi">⚡</span><span class="ot"><strong>Dùng ngay trên trình duyệt</strong><small>Không cần chọn thư mục, dữ liệu lưu trong trình duyệt máy này. Tải sổ Excel về bất cứ lúc nào.</small></span></button>
    <div class="trust"><span>🔒 Dữ liệu chỉ nằm trên máy bạn</span><span>📴 Chạy không cần mạng</span></div>
   </div><p class="mut c2">Chọn thư mục cần Chrome hoặc Edge trên máy tính.</p></div></div>`;
  $('#wConn').onclick = connect; $('#wBr').onclick = useBrowser; hget('root').then(h => { if (h) { $('#wRe').hidden = false; $('#wRe').onclick = reconnect; } });
}
/* ---------- trang tất cả công ty ---------- */
function qOptions(sel) { return U.kyList(ST.year, 'Q').map(q => `<option value="${q}" ${q === sel ? 'selected' : ''}>${U.kyLabel(q)}</option>`).join(''); }
/** kỳ của công ty chứa tháng m */
const kyOfMonth = (mode, m, y) => mode === 'M' ? U.pad(m) + '/' + y : 'Q' + Math.ceil(m / 3) + '/' + y;
function hanNop(k) { // tháng: ngày 20 tháng sau; quý: ngày cuối tháng đầu quý sau
  const y = U.kyYear(k);
  if (/^Q/.test(k)) { const q = +k[1]; return new Date(y, q * 3 + 1, 0); }
  const m = +k.slice(0, 2); return new Date(y, m, 20);
}
const kyEnd = k => { const y = U.kyYear(k), ms = U.kyMonths(k); return new Date(y, ms[ms.length - 1], 0, 23, 59); };
function trangThai(r, today) {
  const han = hanNop(r.k), dd = Math.ceil((han - today) / 864e5);
  if (today <= kyEnd(r.k)) return { t: 'Đang trong kỳ', c: 'y', o: 3 };
  if (r.con > 0) return dd < 0 ? { t: 'Quá hạn ' + (-dd) + ' ngày', c: 'r', o: 0 } : { t: dd === 0 ? 'Hạn hôm nay' : 'Còn ' + dd + ' ngày', c: dd <= 7 ? 'r' : 'y', o: 1 };
  if (r.phaiNop > 0) return { t: 'Đã nộp đủ', c: 'nop', o: 4 };
  return { t: 'Không phát sinh', c: '', o: 5 };
}
function defMonth() { const d = new Date(); return d.getFullYear() === ST.year ? d.getMonth() + 1 : 12; }
function renderHome() {
  const m = ST.hm || defMonth(), today = new Date(); ST.hm = m;
  const R = ST.comps.map((c, i) => {
    const b = c.books[ST.year]; if (!b) return { c, i };
    const C = BOOK.calc(b), k = kyOfMonth(b.info.ky, m, ST.year), K = C.ky.find(z => z.k === k) || { k, ra: 0, vao: 0, dauKy: 0, phaiNop: 0, conKT: 0, daNop: 0, con: 0 };
    const r = Object.assign({ c, i, b, C, mode: b.info.ky }, K); r.st = trangThai(r, today); r.han = hanNop(k);
    r.den = [C.banCuoi, C.muaCuoi].filter(Boolean).sort((a, z) => a - z).pop(); return r;
  });
  const ok = R.filter(r => r.b), T = k => ok.reduce((s, r) => s + (r[k] || 0), 0);
  const nQua = ok.filter(r => r.C.ky.some(z => z.con > 0 && today > hanNop(z.k))).length, nSap = ok.filter(r => r.C.ky.some(z => z.con > 0 && today > kyEnd(z.k) && today <= hanNop(z.k))).length;
  const nM = ok.filter(r => r.mode === 'M').length, nQ = ok.length - nM;
  // tổng còn phải nộp mọi kỳ đã kết thúc (cả năm)
  const tonAll = ok.reduce((s, r) => s + r.C.ky.filter(z => today > kyEnd(z.k)).reduce((t, z) => t + z.con, 0), 0);
  const mOpt = Array.from({ length: 12 }, (_, j) => j + 1).map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>Tháng ${x} · Quý ${Math.ceil(x / 3)}</option>`).join('');
  const sorted = [...R].sort((a, z) => ((a.st || { o: 9 }).o - (z.st || { o: 9 }).o) || ((z.con || 0) - (a.con || 0)));
  // lưới cả năm
  const grid = ok.map(r => {
    let cells = '';
    if (r.mode === 'M') r.C.ky.forEach((z, j) => cells += cell(z, j + 1 === m, today, 1));
    else r.C.ky.forEach((z, j) => cells += cell(z, Math.ceil(m / 3) === j + 1, today, 3));
    return `<tr class="go" data-i="${r.i}"><td class="l"><b>${esc(r.b.info.ten || r.c.folder)}</b> <span class="chip ${r.mode === 'M' ? 'ban' : 'mua'}">${r.mode === 'M' ? 'Tháng' : 'Quý'}</span></td>${cells}<td class="${r.C.tong.con > 0 ? 'hot' : ''}"><b>${vnd(r.C.tong.con)}</b></td></tr>`;
  }).join('');
  $('#main').innerHTML = `<div class="ph"><div><h1>Tổng quan các công ty</h1><p class="sub">📁 <b>${ST.opfs ? 'Bộ nhớ trình duyệt' : esc(ST.root.name)}</b> · ${ok.length} công ty (${nQ} kê khai quý, ${nM} kê khai tháng) · năm ${ST.year}</p></div>
   <div class="act"><select id="hm" title="Công ty khai tháng xem tháng này, công ty khai quý xem quý chứa tháng này">${mOpt}</select>${ST.comps.some(c => c.info && c.info.sheet) ? '<button class="btn sec" id="hGs">🔗 Cập nhật tất cả Sheet</button>' : ''}<button class="btn sec" id="hRef">🔄 Quét lại</button><button class="btn" id="hAdd">＋ Thêm công ty</button></div></div>
   <div class="kpis">${kpi('k1', 'Còn phải nộp (các kỳ đã kết thúc)', tonAll, nQua ? '⚠ ' + nQua + ' công ty có kỳ quá hạn nộp' : nSap ? nSap + ' công ty sắp đến hạn' : 'Không có khoản quá hạn')}${kpi('k2', 'VAT đầu ra · kỳ đang xem', T('ra'))}${kpi('k3', 'VAT đầu vào · kỳ đang xem', T('vao'))}${kpi('k4', 'Phải nộp · kỳ đang xem', T('phaiNop'), 'đã nộp ' + vnd(T('daNop')))}</div>
   <div class="card"><h2>Kỳ đang xem: tháng ${m}/${ST.year} (khai tháng) · quý ${Math.ceil(m / 3)}/${ST.year} (khai quý)</h2>
   ${R.length ? `<div class="tw"><table class="tb"><tr><th class="l">Công ty</th><th>Kỳ</th><th>VAT đầu ra</th><th>VAT đầu vào</th><th>Phải nộp</th><th>KT sang kỳ sau</th><th>Đã nộp</th><th>Còn phải nộp</th><th>Hạn nộp · trạng thái</th></tr>
   ${sorted.map(r => r.b ? `<tr class="go" data-i="${r.i}"><td class="l nmc"><b>${esc(r.b.info.ten || r.c.folder)}</b><small>${r.b.info.mst ? 'MST ' + esc(r.b.info.mst) + ' · ' : ''}dữ liệu đến ${r.den ? dmy(r.den) : '—'}</small></td><td><span class="chip ${r.mode === 'M' ? 'ban' : 'mua'}">${U.kyLabel(r.k)}</span></td><td>${vnd(r.ra)}</td><td title="Khấu trừ kỳ trước chuyển sang: ${vnd(r.dauKy)}">${vnd(r.vao)}</td><td>${vnd(r.phaiNop)}</td><td>${vnd(r.conKT)}</td><td>${vnd(r.daNop)}</td><td class="${r.con > 0 ? 'hot' : ''}">${vnd(r.con)}</td><td class="hn">${dmy(r.han)}<span class="chip ${r.st.c}">${r.st.t}</span></td></tr>`
     : `<tr class="go" data-i="${r.i}"><td class="l"><b>${esc(r.c.folder)}</b></td><td class="l mut" colspan="8">${esc(r.c.err || 'Chưa đọc được sổ')}</td></tr>`).join('')}
   <tr class="sum"><td class="l">CỘNG</td><td></td><td>${vnd(T('ra'))}</td><td>${vnd(T('vao'))}</td><td>${vnd(T('phaiNop'))}</td><td>${vnd(T('conKT'))}</td><td>${vnd(T('daNop'))}</td><td>${vnd(T('con'))}</td><td></td></tr></table></div>`
     : `<div class="empty">Thư mục gốc chưa có công ty nào. Bấm <b>＋ Thêm công ty</b> để tạo thư mục và sổ thuế đầu tiên.</div>`}</div>
   ${ok.length ? `<div class="card"><h2>Cả năm ${ST.year}: số phải nộp từng kỳ <span class="sp"></span><span class="lg"><i class="g0"></i>Không phát sinh <i class="g1"></i>Đã nộp đủ <i class="g2"></i>Còn phải nộp <i class="g3"></i>Chưa hết kỳ</span></h2>
   <div class="tw"><table class="tb grid"><colgroup><col style="width:250px">${'<col>'.repeat(12)}<col style="width:120px"></colgroup><tr><th class="l">Công ty</th>${Array.from({ length: 12 }, (_, j) => `<th class="${j + 1 === m ? 'mon' : ''}">T${j + 1}</th>`).join('')}<th>Còn phải nộp</th></tr>${grid}</table></div>
   <p class="sub" style="margin-top:8px">Công ty khai quý: mỗi ô gộp 3 tháng. Số nhỏ màu xám là thuế còn được khấu trừ chuyển kỳ sau. Bấm vào dòng để mở công ty.</p></div>` : ''}`;
  $('#hm').onchange = e => { ST.hm = +e.target.value; render(); };
  $('#hRef').onclick = async () => { ST.comps.forEach(c => c.books = {}); await scanAll(); render(); toast('Đã quét lại thư mục'); };
  $('#hAdd').onclick = () => dlgKH(null); if ($('#hGs')) $('#hGs').onclick = syncAll;
  $$('#main tr.go').forEach(t => t.onclick = () => { ST.cur = ST.comps[+t.dataset.i]; ST.tab = 'tq'; render(); });
}
function cell(z, on, today, span) {
  const done = today > kyEnd(z.k), cls = !done ? 'g3' : z.con > 0 ? 'g2' : z.phaiNop > 0 ? 'g1' : 'g0';
  const txt = z.phaiNop ? short(z.phaiNop) + (z.con > 0 && z.daNop ? `<small>còn ${short(z.con)}</small>` : '') : z.conKT ? `<small>KT ${short(z.conKT)}</small>` : '–';
  return `<td colspan="${span}" class="gc ${cls} ${on ? 'on' : ''}" title="${U.kyLabel(z.k)} · ra ${vnd(z.ra)} · vào ${vnd(z.vao)} · phải nộp ${vnd(z.phaiNop)} · đã nộp ${vnd(z.daNop)} · hạn ${dmy(hanNop(z.k))}">${txt}</td>`;
}
const kpi = (cls, l, v, s) => `<div class="kpi ${cls}"><div class="l">${esc(l)}</div><div class="v">${vnd(v)}</div>${s ? `<div class="s">${esc(s)}</div>` : ''}</div>`;
/* ---------- trang 1 công ty ---------- */
const TABS = [['tq', 'Tổng quan'], ['ban', 'Bán ra'], ['mua', 'Mua vào'], ['nop', 'Thuế đã nộp'], ['cai', 'Cài đặt']];
async function renderCompany() {
  const c = ST.cur; let b;
  try { b = await loadBook(c, ST.year); } catch (e) { $('#main').innerHTML = `<div class="card err">Không đọc được sổ: ${esc(e.message)}</div>`; return; }
  $('#main').innerHTML = `<div class="ph"><div><h1>${esc(b.info.ten || c.folder)}</h1><p class="sub">MST ${esc(b.info.mst || '—')} · kê khai theo ${b.info.ky === 'M' ? 'tháng' : 'quý'} · 📁 ${esc(c.folder)}/${BOOK.fileName(ST.year)}${b._new ? ' <span class="chip y">chưa có sổ năm này – sẽ tạo khi nhập</span>' : ''}</p></div>
   <div class="act"><span class="save" id="saveSt"></span><a class="btn sec" href="https://lamiyennhi2004.github.io/theo-doi-thue/vala/keo-hoa-don.html" target="_blank" rel="noopener" title="Cài nút lấy hóa đơn từ hoadondientu.gdt.gov.vn">⚡ Kéo từ cổng thuế</a><button class="btn sec ic2" id="cDl" title="Tải sổ Excel về máy">⬇ Sổ Excel</button><button class="btn sec" id="cSheet">${b.info.sheet ? '🔗 Cập nhật từ Sheet' : '🔗 Kết nối Google Sheet'}</button><button class="btn sec" id="cScan" title="Đọc mọi file .xlsx trong BAN RA, MUA VAO và các thư mục tháng bên trong">📂 Quét BAN RA / MUA VAO</button>
   <span class="split"><label class="btn"><input type="file" id="cFile" accept=".xlsx" multiple hidden>⬆ Nhập file</label><label class="btn" title="Chọn cả thư mục (có thư mục tháng bên trong)"><input type="file" id="cDir" webkitdirectory multiple hidden>📁 Nhập thư mục</label></span></div></div>
   <div class="drop" id="drop">Thả file hoặc thư mục hóa đơn vào đây</div>
   <div class="tabs">${TABS.map(([k, l]) => `<button data-t="${k}" class="${ST.tab === k ? 'on' : ''}">${l}${k === 'ban' ? ` <i>${b.ban.length}</i>` : k === 'mua' ? ` <i>${b.mua.length}</i>` : ''}</button>`).join('')}</div><div id="pane"></div>`;
  $$('.tabs button').forEach(x => x.onclick = () => { ST.tab = x.dataset.t; renderCompany(); });
  const pick = async e => { const fs = [...e.target.files].filter(f => isXlsx(f.name)); e.target.value = ''; if (!fs.length) return toast('Không có file .xlsx nào', 'err'); toast('Đang đọc ' + fs.length + ' file…'); dlgImport(await readFiles(fs, c), { upload: true }); };
  $('#cFile').onchange = pick; $('#cDir').onchange = pick;
  $('#cScan').onclick = async () => { toast('Đang quét…'); const r = await scanFolders(c); if (!r.length) return toast('Thư mục BAN RA / MUA VAO (kể cả thư mục con) chưa có file .xlsx nào.'); dlgImport(r); };
  $('#cDl').onclick = async () => download(await BOOK.blob(b), 'SO THUE ' + ST.year + ' - ' + c.folder + '.xlsx');
  $('#cSheet').onclick = () => b.info.sheet ? syncSheet(c) : dlgSheet(c, b);
  const dz = $('#main'), dp = $('#drop'); let dc = 0;
  dz.ondragenter = e => { e.preventDefault(); dc++; dp.classList.add('on'); }; dz.ondragleave = () => { if (--dc <= 0) { dc = 0; dp.classList.remove('on'); } };
  dz.ondragover = e => e.preventDefault();
  dz.ondrop = async e => { e.preventDefault(); dc = 0; dp.classList.remove('on'); const fs = await dropFiles(e.dataTransfer); if (!fs.length) return toast('Không có file .xlsx nào', 'err'); toast('Đang đọc ' + fs.length + ' file…'); dlgImport(await readFiles(fs, c), { upload: true }); };
  ({ tq: paneTQ, ban: paneBan, mua: paneMua, nop: paneNop, cai: paneCai })[ST.tab](c, b);
}
/* ---- Tổng quan ---- */
let QHIDE = (() => { try { return JSON.parse(localStorage.getItem('qHide') || '[]'); } catch (e) { return []; } })();
const QCOLS = [['banSo', 'Số HĐ bán'], ['banDs', 'Doanh số bán chưa thuế'], ['ra', 'VAT đầu ra'], ['muaSo', 'Số HĐ mua'], ['muaGt', 'Giá trị mua chưa thuế'], ['vao', 'VAT đầu vào'], ['cl', 'Chênh lệch']];
const qOn = k => QHIDE.indexOf(k) < 0;
function paneTQ(c, b) {
  const C = BOOK.calc(b), q = ST.q && U.kyYear(ST.q) === ST.year ? ST.q : ([...U.kyList(ST.year, 'Q')].reverse().find(k => { const s = sumQ(b, k); return s.ra || s.vao; }) || curQ());
  ST.q = q; const s = sumQ(b, q), den = [C.banCuoi, C.muaCuoi].filter(Boolean).sort((a, x) => a - x).pop();
  const tile = (l, v, sub, cls) => `<div class="t ${cls || ''}"><div class="l">${l}</div><div class="v">${vnd(v)}</div><div class="s">${sub || ''}</div></div>`;
  const T = [];
  if (qOn('banDs')) T.push(tile('Doanh số bán ra (chưa thuế)', s.banDs, qOn('banSo') ? vnd(s.banSo) + ' hóa đơn' : ''));
  if (qOn('ra')) T.push(tile('VAT đầu ra', s.ra));
  if (qOn('muaGt')) T.push(tile('Giá trị mua vào (chưa thuế)', s.muaGt, qOn('muaSo') ? vnd(s.muaSo) + ' hóa đơn' : ''));
  if (qOn('vao')) T.push(tile('VAT đầu vào', s.vao));
  if (s.dauKy) T.push(tile('Khấu trừ kỳ trước chuyển sang', s.dauKy));
  T.push(s.phaiNop ? tile('VAT phải nộp', s.phaiNop, 'đầu ra − đầu vào − khấu trừ', 'hl') : tile('Còn khấu trừ chuyển kỳ sau', s.conKT, 'không phát sinh phải nộp', 'ok'));
  if (s.daNop) { T.push(tile('Đã nộp', s.daNop, '', 'ok')); T.push(tile('Còn phải nộp', s.con, s.con > 0 ? 'chưa nộp' : 'đã nộp đủ', s.con > 0 ? 'hl' : 'ok')); }
  const Cc = QCOLS.filter(([k]) => qOn(k)), val = (r, k) => k === 'cl' ? (r.ra || 0) - (r.vao || 0) : r[k];
  const sumRow = { banSo: s.banSo, banDs: s.banDs, ra: s.M.reduce((t, x) => t + x.ra, 0), muaSo: s.muaSo, muaGt: s.muaGt, vao: s.M.reduce((t, x) => t + x.vao, 0) };
  const WS = warnSummary(b).filter(g => WTYPE[g.code].lv > 0), DT = doiTac(b);
  const warnCard = WS.length || DT.length ? `<div class="card wcard"><h2>⚠ Cảnh báo trước khi kê khai <span class="chip ${WS.some(g => g.open && WTYPE[g.code].lv >= 3) ? 'r' : 'y'}">${WS.reduce((s, g) => s + g.open, 0)} chưa xử lý</span></h2>
    <div class="wgrid">${WS.map(g => `<button class="wbox w${WTYPE[g.code].lv}${g.open ? '' : ' done'}" data-k="${g.kind}" data-w="${g.code}"><b>${WTYPE[g.code].t}</b><span>${g.kind === 'mua' ? 'Mua vào' : 'Bán ra'} · ${g.n} HĐ · VAT ${vnd(g.vat)}</span><small>${g.open ? g.open + ' chưa xử lý' : '✓ đã xử lý'}</small></button>`).join('')}</div>
    ${DT.length ? `<p class="sub" style="margin-top:10px">Đối tác vừa mua vừa bán với công ty (nếu HĐ của họ là <b>trả lại hàng</b> thì vào Mua vào › bấm cảnh báo › “Luôn đem qua bán ra”): ${DT.slice(0, 8).map(g => `<b>${esc(g.name.slice(0, 36))}</b> (${g.n} HĐ)`).join(', ')}${DT.length > 8 ? '…' : ''}</p>` : ''}</div>` : '';
  $('#pane').innerHTML = warnCard + `<div class="card qcard" id="qCard"><h2>Tổng quan theo quý <select id="qSel">${qOptions(q)}</select><span class="sp"></span><button class="btn sec" id="qCopy">📋 Sao chép số liệu để gửi</button><button class="btn sec" id="qPrint">🖨 In</button></h2>
    <p class="sub">${esc(b.info.ten)}${b.info.mst ? ' – MST ' + esc(b.info.mst) : ''} · số liệu theo hóa đơn đến ${den ? dmy(den) : '…'}</p>
    <div class="qk ${T.length > 4 ? 'many' : ''}" style="grid-template-columns:repeat(${T.length},minmax(0,1fr))">${T.join('')}</div>
    <div class="qcols"><span class="lb">Hiện cột:</span>${QCOLS.map(([k, l]) => `<label class="qc ${qOn(k) ? 'on' : ''}"><input type="checkbox" data-k="${k}" ${qOn(k) ? 'checked' : ''}>${l}</label>`).join('')}</div>
    <div class="tw"><table class="tb"><tr><th class="l">Tháng</th>${Cc.map(([k, l]) => '<th>' + l + '</th>').join('')}</tr>${s.M.map(r => `<tr><td class="l">Tháng ${r.m}</td>${Cc.map(([k]) => '<td>' + vnd(val(r, k)) + '</td>').join('')}</tr>`).join('')}<tr class="sum"><td class="l">Cộng ${U.kyLabel(q)}</td>${Cc.map(([k]) => '<td>' + vnd(val(sumRow, k)) + '</td>').join('')}</tr></table></div>
    ${b.info.ky === 'M' ? `<p class="sub" style="margin-top:10px">Công ty kê khai theo tháng: ${s.K.map(k => 'tháng ' + k.k + ' phải nộp ' + vnd(k.phaiNop)).join(' · ')}</p>` : ''}</div>
   <div class="card"><h2>Cả năm ${ST.year} theo kỳ kê khai</h2><div class="tw"><table class="tb"><tr><th class="l">Kỳ</th><th>Khấu trừ chuyển sang</th><th>VAT đầu vào</th><th>VAT đầu ra</th><th>Còn khấu trừ</th><th>Phải nộp</th><th>Đã nộp</th><th>Còn phải nộp</th></tr>
    ${C.ky.map(k => `<tr class="${k.k === q || U.kyMonths(q).includes(+k.k.slice(0, 2)) && b.info.ky === 'M' ? 'cur' : ''}"><td class="l"><b>${k.k}</b></td><td>${vnd(k.dauKy)}</td><td>${vnd(k.vao)}</td><td>${vnd(k.ra)}</td><td>${vnd(k.conKT)}</td><td>${vnd(k.phaiNop)}</td><td>${vnd(k.daNop)}</td><td class="${k.con > 0 ? 'hot' : ''}">${vnd(k.con)}</td></tr>`).join('')}
    <tr class="sum"><td class="l">CỘNG</td><td></td><td>${vnd(C.tong.vao)}</td><td>${vnd(C.tong.ra)}</td><td>${vnd(C.tong.conKT)}</td><td>${vnd(C.tong.phaiNop)}</td><td>${vnd(C.tong.daNop)}</td><td>${vnd(C.tong.con)}</td></tr></table></div>
    ${C.ngoai.length ? `<p class="warn">⚠ ${C.ngoai.length} dòng mua vào có kỳ kê khai ngoài năm ${ST.year} – không tính ở bảng này.</p>` : ''}</div>`;
  $('#qSel').onchange = e => { ST.q = e.target.value; paneTQ(c, b); };
  $$('.wbox').forEach(el => el.onclick = () => { ST.tab = el.dataset.k; ST.f = { kind: el.dataset.k, q: '', ky: '', show: PAGE, w: el.dataset.w }; renderCompany(); });
  $$('.qcols input').forEach(x => x.onchange = () => { const k = x.dataset.k; QHIDE = x.checked ? QHIDE.filter(z => z !== k) : QHIDE.concat(k); try { localStorage.setItem('qHide', JSON.stringify(QHIDE)); } catch (e) { } paneTQ(c, b); });
  $('#qPrint').onclick = () => window.print();
  $('#qCopy').onclick = async () => {
    const L = ['BÁO CÁO THUẾ GTGT ' + U.kyLabel(q).toUpperCase(), b.info.ten + (b.info.mst ? ' – MST: ' + b.info.mst : ''), 'Số liệu theo hóa đơn đến ngày ' + (den ? dmy(den) : '…') + ' (đơn vị: đồng)', '',
      '1. Bán ra: ' + vnd(s.banSo) + ' hóa đơn – doanh số chưa thuế ' + vnd(s.banDs) + ' – VAT đầu ra ' + vnd(s.ra),
      '2. Mua vào: ' + vnd(s.muaSo) + ' hóa đơn – giá trị chưa thuế ' + vnd(s.muaGt) + ' – VAT đầu vào ' + vnd(s.vao)];
    if (s.dauKy) L.push('- Thuế còn được khấu trừ kỳ trước chuyển sang: ' + vnd(s.dauKy));
    L.push(s.phaiNop ? '3. VAT phải nộp: ' + vnd(s.phaiNop) : '3. Không phát sinh phải nộp – còn được khấu trừ chuyển kỳ sau: ' + vnd(s.conKT));
    if (s.daNop) L.push('- Đã nộp: ' + vnd(s.daNop) + ' – còn phải nộp: ' + vnd(s.con));
    L.push('', 'Chi tiết theo tháng:'); s.M.forEach(r => L.push('- Tháng ' + r.m + ': bán ra ' + vnd(r.banDs) + ' (VAT ' + vnd(r.ra) + ') · mua vào ' + vnd(r.muaGt) + ' (VAT ' + vnd(r.vao) + ')'));
    const t = L.join('\n'); try { await navigator.clipboard.writeText(t); } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }
    toast('Đã sao chép số liệu ' + U.kyLabel(q) + ' – dán vào Zalo/email để gửi');
  };
}
/* ---------- CẢNH BÁO kiểm tra trước khi kê khai ---------- */
const WTYPE = {
  TT_TRUOC: { lv: 3, t: 'Thay thế HĐ kỳ trước?', d: 'Hóa đơn thay thế nhưng trong kỳ không thấy hóa đơn gốc bị thay thế. Nếu HĐ gốc đã kê khai kỳ trước thì thường KHÔNG kê HĐ thay thế kỳ này.', act: ['skip'] },
  DC_TRUOC: { lv: 2, t: 'Điều chỉnh HĐ kỳ trước?', d: 'Hóa đơn điều chỉnh nhưng trong kỳ không thấy hóa đơn bị điều chỉnh. Kiểm tra HĐ gốc đã kê kỳ nào, đã hạch toán chung chưa.', act: ['skip'] },
  TRA_HANG: { lv: 3, t: 'Hàng bán bị trả lại', d: 'Người bán là khách hàng / chi nhánh của công ty: HĐ này thường là trả lại hàng đã bán → không kê bên mua, đem qua bán ra (ghi âm).', act: ['move', 'always'] },
  NH: { lv: 1, t: 'Lãi/phí ngân hàng', d: 'Hóa đơn ngân hàng không có thuế GTGT – thường không đưa vào bảng kê mua vào.', act: ['skip'] },
  ZERO: { lv: 1, t: 'Hóa đơn 0 đồng', d: 'Không có giá trị, không có thuế.', act: ['skip'] },
  CK: { lv: 0, t: 'Chiết khấu thương mại', d: 'Đã ghi số âm (giảm giá trị và thuế đầu vào).', act: [] },
  HUY: { lv: 0, t: 'Bị thay thế / hủy', d: 'Đã tự loại khỏi số thuế.', act: [] }
};
const WACT = { skip: '🚫 Không tính', move: '↪ Đem qua bán ra', always: '♻ Luôn đem qua bán ra (MST này)', keep: '✓ Vẫn tính' };
const pkey = x => (x.mst || '').trim() || U.norm(x.name);
function pairUnmatched(list, isNew, isOld) { // ghép HĐ thay thế/điều chỉnh với HĐ gốc cùng kỳ: theo đối tác, rồi theo giá trị
  const olds = list.filter(isOld), used = new Set(), ok = new Set(), news = list.filter(isNew);
  for (const st of ['p', 'v']) for (const x of news) { if (ok.has(x)) continue; const o = olds.find(o => !used.has(o) && (st === 'p' ? pkey(o) === pkey(x) : Math.abs(Math.abs(o.val) - Math.abs(x.val)) <= Math.max(2, Math.abs(o.val) * .01))); if (o) { used.add(o); ok.add(x); } }
  return news.filter(x => !ok.has(x));
}
function warnings(b) {
  const W = new Map(), add = (x, code) => { if (WTYPE[code].lv && /^Đã kiểm tra/.test(x.pl || '')) return; (W.get(x) || W.set(x, []).get(x)).push(code); };
  const mode = b.info.ky, own = String(b.info.mst || '').replace(/-.*/, ''), tra = new Set(b.info.traHang || []);
  for (const kind of ['ban', 'mua']) {
    const byK = {}; b[kind].forEach(x => { if (x.src && /^MUA:/.test(x.src)) return; const k = U.kyOfDate(x.date, mode); (byK[k] = byK[k] || []).push(x); });
    Object.values(byK).forEach(L => {
      pairUnmatched(L, x => /^HOA DON THAY THE$/.test(U.norm(x.status)), x => /BI THAY THE/.test(U.norm(x.status))).forEach(x => add(x, 'TT_TRUOC'));
      pairUnmatched(L, x => /^HOA DON DIEU CHINH$/.test(U.norm(x.status)), x => /BI DIEU CHINH/.test(U.norm(x.status))).forEach(x => add(x, 'DC_TRUOC'));
    });
    b[kind].forEach(x => { if (PARSE.badStatus(x.status)) add(x, 'HUY'); if (x.ckInv || (x.ck && x.val < 0 && Math.abs(x.ck + x.val) <= 1)) add(x, 'CK'); });
  }
  b.mua.forEach(x => {
    const m = String(x.mst || '').trim();
    if (!x.moved && m && (tra.has(m) || (own && m.replace(/-.*/, '') === own))) add(x, 'TRA_HANG');
    if (/NGAN HANG|BANK/.test(U.norm(x.name)) && !x.vat) add(x, 'NH');
    if (!x.val && !x.vat && !/HO KINH DOANH|^HKD/.test(U.norm(x.name)) && !/^\d{12}$/.test(m)) add(x, 'ZERO');
  });
  return W;
}
/** đối tác vừa bán cho mình vừa mua của mình (có thể có HĐ trả lại hàng) */
function doiTac(b) {
  const buyers = new Set(b.ban.map(x => String(x.mst || '').trim()).filter(Boolean)), tra = new Set(b.info.traHang || []), G = new Map();
  b.mua.forEach(x => { const m = String(x.mst || '').trim(); if (!m || tra.has(m) || x.moved || !buyers.has(m)) return; const g = G.get(m) || G.set(m, { mst: m, name: x.name, n: 0, vat: 0 }).get(m); g.n++; g.vat += x.vat; });
  return [...G.values()];
}
function moveToBan(b, x) {
  if (x.moved) return; x.moved = true; x.skip = true; x.pl = 'Đem qua bên BÁN (trả lại hàng bán)';
  b.ban.push({ kh: 'TL' + (x.kh || ''), no: x.no, date: x.date, name: x.name, mst: x.mst, item: 'Trả lại hàng – HĐ mua vào ' + (x.kh || '') + ' ' + x.no, val: -Math.abs(x.val), vat: -Math.abs(x.vat), rate: x.rate, status: 'Trả lại hàng bán (từ HĐ mua vào)', ky: '', skip: false, note: '', src: 'MUA:' + x.no + '|' + x.mst, ck: 0, pl: 'Trả lại hàng bán' });
}
function unmoveToBan(b, x) { const k = 'MUA:' + x.no + '|' + x.mst; b.ban = b.ban.filter(z => z.src !== k); x.moved = false; x.skip = false; x.pl = ''; }
function applyTraHang(b) { const tra = new Set(b.info.traHang || []); let n = 0; b.mua.forEach(x => { if (!x.moved && tra.has(String(x.mst || '').trim())) { moveToBan(b, x); n++; } }); return n; }
function doAct(b, x, a) {
  if (a === 'skip') { x.skip = true; x.pl = x.pl || 'Không tính (theo cảnh báo)'; }
  else if (a === 'keep') { x.pl = 'Đã kiểm tra – vẫn tính'; x.skip = false; }
  else if (a === 'move') moveToBan(b, x);
  else if (a === 'always') { const m = String(x.mst || '').trim(); b.info.traHang = [...new Set((b.info.traHang || []).concat(m))]; applyTraHang(b); }
}
function warnSummary(b) {
  const W = warnings(b), G = {};
  W.forEach((codes, x) => codes.forEach(code => { const kind = b.mua.includes(x) ? 'mua' : 'ban', g = G[kind + code] = G[kind + code] || { kind, code, n: 0, vat: 0, open: 0 }; g.n++; g.vat += x.vat; if (!x.skip) g.open++; }));
  return Object.values(G).sort((a, z) => WTYPE[z.code].lv - WTYPE[a.code].lv);
}
/* ---- bảng hóa đơn ---- */
const PAGE = 300;
function invPane(c, b, kind) {
  const mode = b.info.ky, list = b[kind], kys = U.kyList(ST.year, mode);
  const F = ST.f = ST.f && ST.f.kind === kind ? ST.f : { kind, q: '', ky: '', show: PAGE };
  const WM = warnings(b), wv = x => (WM.get(x) || []).filter(cd => WTYPE[cd].lv > 0);
  const rows = list.map((x, i) => ({ x, i, k: kind === 'mua' ? BOOK.kyMua(x, mode) : U.kyOfDate(x.date, mode) }))
    .filter(r => (!F.w || (F.w === 'all' ? wv(r.x).length && !r.x.skip : (WM.get(r.x) || []).includes(F.w))) && (!F.ky || r.k === F.ky) && (!F.q || U.norm([r.x.no, r.x.kh, r.x.name, r.x.mst, r.x.item, r.x.status].join(' ')).indexOf(U.norm(F.q)) >= 0))
    .sort((a, z) => a.x.date - z.x.date || String(a.x.no).localeCompare(String(z.x.no), undefined, { numeric: true }));
  if (F.ck) { const keep = rows.filter(r => r.x.ck); rows.length = 0; rows.push(...keep); }
  const tv = rows.filter(r => !r.x.skip), sv = k => tv.reduce((s, r) => s + (r.x[k] || 0), 0), hasCk = list.some(x => x.ck);
  const P = $('#pane');
  P.innerHTML = `<div class="card"><div class="fbar"><input id="fq" placeholder="🔎 Tìm số HĐ, ${kind === 'ban' ? 'người mua' : 'người bán, MST'}, nội dung…" value="${esc(F.q)}"><select id="fky"><option value="">Tất cả kỳ</option>${kys.map(k => `<option ${k === F.ky ? 'selected' : ''}>${k}</option>`).join('')}</select>
    <select id="fw" title="Lọc theo cảnh báo"><option value="">Mọi hóa đơn</option><option value="all" ${F.w === 'all' ? 'selected' : ''}>⚠ Cảnh báo chưa xử lý (${list.filter(x => wv(x).length && !x.skip).length})</option>${Object.keys(WTYPE).filter(cd => list.some(x => (WM.get(x) || []).includes(cd))).map(cd => `<option value="${cd}" ${F.w === cd ? 'selected' : ''}>${WTYPE[cd].t} (${list.filter(x => (WM.get(x) || []).includes(cd)).length})</option>`).join('')}</select>
    ${hasCk ? `<label class="ck" style="margin:0"><input type="checkbox" id="fck" ${F.ck ? 'checked' : ''}> Chỉ HĐ có chiết khấu (${list.filter(x => x.ck).length})</label>` : ''}<span class="sp"></span><span class="mut">${rows.length} dòng · tính thuế: chưa thuế <b>${vnd(sv('val'))}</b>${hasCk ? ` · chiết khấu <b>${vnd(sv('ck'))}</b>` : ''} · VAT <b>${vnd(sv('vat'))}</b></span></div>
    ${list.length ? `<div class="tw tall"><table class="tb inv"><tr><th class="l">Ký hiệu</th><th class="l">Số HĐ</th><th>Ngày</th><th class="l">${kind === 'ban' ? 'Người mua' : 'Người bán'}</th><th class="l">MST</th><th class="l">${kind === 'ban' ? 'Nội dung' : 'Mặt hàng'}</th><th>Chưa thuế</th>${hasCk ? '<th title="Tổng tiền chiết khấu thương mại trên hóa đơn – đã trừ sẵn trong số chưa thuế">Chiết khấu</th>' : ''}${kind === 'mua' ? '<th>TS</th>' : ''}<th>VAT</th><th>${kind === 'mua' ? 'Kỳ tính' : 'Kỳ'}</th><th>Tính thuế</th><th class="l">Cảnh báo / phân loại</th><th></th></tr>
    ${rows.slice(0, F.show).map(({ x, i, k }) => `<tr class="${x.skip ? 'off' : ''}"><td class="l">${esc(x.kh)}</td><td class="l"><b>${esc(x.no)}</b></td><td>${dmy(x.date)}</td><td class="l clip" title="${esc(x.name)}">${esc(x.name)}</td><td class="l">${esc(x.mst)}</td><td class="l clip" title="${esc(x.item)}">${esc(x.item)}${x.status && !/^HOA DON MOI$/.test(U.norm(x.status)) ? ` <span class="chip ${PARSE.badStatus(x.status) ? 'r' : /DIEU CHINH/.test(U.norm(x.status)) ? 'y' : ''}">${esc(x.status)}</span>` : ''}</td><td>${vnd(x.val)}</td>${hasCk ? `<td class="${x.ck ? 'ckc' : 'mut'}">${x.ck ? vnd(x.ck) : ''}</td>` : ''}${kind === 'mua' ? `<td>${esc(x.rate)}</td>` : ''}<td>${vnd(x.vat)}</td>
      <td>${kind === 'mua' ? `<select class="kyIn" data-i="${i}" title="Kỳ kê khai: mặc định theo ngày hóa đơn"><option value="">${U.kyOfDate(x.date, mode)}</option>${U.kyList(ST.year, mode).concat(U.kyList(ST.year + 1, mode).slice(0, 2)).filter(z => z !== U.kyOfDate(x.date, mode)).map(z => `<option ${z === x.ky ? 'selected' : ''}>${z}</option>`).join('')}</select>` : k}</td>
      <td><label class="sw"><input type="checkbox" class="skipIn" data-i="${i}" ${x.skip ? '' : 'checked'}><i></i></label></td><td class="l wcell">${(WM.get(x) || []).map(cd => `<button class="wchip w${WTYPE[cd].lv}${x.skip && WTYPE[cd].lv ? ' done' : ''}" data-i="${i}" data-w="${cd}" title="${esc(WTYPE[cd].d)}">${WTYPE[cd].lv >= 3 ? '⚠ ' : WTYPE[cd].lv ? '! ' : ''}${WTYPE[cd].t}</button>`).join('')}${x.pl ? `<span class="pl" title="Phân loại">${esc(x.pl)}</span>` : ''}${x.moved ? ` <button class="ic unmv" data-i="${i}" title="Hoàn tác: trả về mua vào">↩</button>` : ''}</td><td><button class="ic del" data-i="${i}" title="Xóa dòng">✕</button></td></tr>`).join('')}</table></div>
    ${rows.length > F.show ? `<div class="c"><button class="btn sec" id="more">Xem thêm ${Math.min(PAGE, rows.length - F.show)} dòng</button></div>` : ''}`
    : `<div class="empty">Chưa có hóa đơn ${kind === 'ban' ? 'bán ra' : 'mua vào'} năm ${ST.year}. Bấm <b>⬆ Nhập file hóa đơn</b> hoặc bỏ file vào thư mục <b>${kind === 'ban' ? 'BAN RA' : 'MUA VAO'}</b> rồi bấm <b>📂 Quét</b>.</div>`}</div>`;
  let tm; $('#fq').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { F.q = e.target.value; F.show = PAGE; invPane(c, b, kind); const el = $('#fq'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 250); };
  $('#fky').onchange = e => { F.ky = e.target.value; F.show = PAGE; invPane(c, b, kind); };
  $('#fw').onchange = e => { F.w = e.target.value; F.show = PAGE; invPane(c, b, kind); };
  $$('.wchip').forEach(el => el.onclick = e => { e.stopPropagation(); wMenu(el, c, b, kind, list[+el.dataset.i], el.dataset.w); });
  $$('.unmv').forEach(el => el.onclick = () => { unmoveToBan(b, list[+el.dataset.i]); markDirty(); invPane(c, b, kind); toast('Đã trả hóa đơn về mua vào'); });
  if ($('#fck')) $('#fck').onchange = e => { F.ck = e.target.checked; F.show = PAGE; invPane(c, b, kind); };
  if ($('#more')) $('#more').onclick = () => { F.show += PAGE; invPane(c, b, kind); };
  $$('.skipIn').forEach(x => x.onchange = () => { list[+x.dataset.i].skip = !x.checked; markDirty(); invPane(c, b, kind); });
  $$('.kyIn').forEach(x => x.onchange = () => { list[+x.dataset.i].ky = x.value; markDirty(); });
  $$('.del').forEach(x => x.onclick = () => { const it = list[+x.dataset.i]; if (!confirm('Xóa hóa đơn ' + it.no + ' (' + it.name + ') khỏi sổ?')) return; list.splice(+x.dataset.i, 1); markDirty(); invPane(c, b, kind); });
}
function wMenu(el, c, b, kind, x, code) {
  document.querySelectorAll('.wmenu').forEach(m => m.remove());
  const T = WTYPE[code], m = document.createElement('div'); m.className = 'wmenu';
  const acts = (T.act || []).concat(T.lv ? ['keep'] : []);
  m.innerHTML = `<b>${esc(T.t)}</b><p>${esc(T.d)}</p><div class="mut">HĐ ${esc(x.kh)} ${esc(x.no)} · ${dmy(x.date)} · ${esc(x.name)} · VAT ${vnd(x.vat)}</div>${acts.length ? '<div class="wa">' + acts.map(a => `<button class="btn ${a === 'keep' ? 'sec' : ''}" data-a="${a}">${WACT[a]}</button>`).join('') + '</div>' : ''}`;
  document.body.appendChild(m); const r = el.getBoundingClientRect(); m.style.top = Math.min(innerHeight - m.offsetHeight - 10, r.bottom + 6) + 'px'; m.style.left = Math.max(10, Math.min(innerWidth - m.offsetWidth - 10, r.left - 120)) + 'px';
  m.querySelectorAll('button').forEach(bt => bt.onclick = () => { doAct(b, x, bt.dataset.a); m.remove(); markDirty(); invPane(c, b, kind); toast(WACT[bt.dataset.a].replace(/^\S+ /, '') + ' – HĐ ' + x.no); });
  setTimeout(() => document.addEventListener('click', function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', off); } }), 0);
}
const paneBan = (c, b) => invPane(c, b, 'ban'), paneMua = (c, b) => invPane(c, b, 'mua');
function paneNop(c, b) {
  const kys = U.kyList(ST.year, b.info.ky), C = BOOK.calc(b);
  $('#pane').innerHTML = `<div class="card"><h2>Thêm lần nộp thuế GTGT</h2><div class="frm"><label>Ngày nộp<input type="date" id="nD"></label><label>Kỳ thuế<select id="nK">${kys.map(k => `<option ${C.ky.find(z => z.k === k && z.con > 0) && !$('#nK') ? '' : ''}>${k}</option>`).join('')}</select></label><label>Số tiền<input id="nA" inputmode="numeric" placeholder="0"></label><label>Số chứng từ<input id="nC"></label><label class="w">Ghi chú<input id="nN"></label><button class="btn" id="nAdd">＋ Thêm</button></div>
    <p class="sub" id="nHint"></p></div>
    <div class="card"><h2>Đã nộp năm ${ST.year}</h2>${b.nop.length ? `<div class="tw"><table class="tb"><tr><th>Ngày nộp</th><th>Kỳ thuế</th><th>Số tiền</th><th class="l">Số chứng từ</th><th class="l">Ghi chú</th><th></th></tr>${b.nop.map((x, i) => `<tr><td>${dmy(x.date)}</td><td>${esc(x.ky)}</td><td>${vnd(x.amt)}</td><td class="l">${esc(x.ct)}</td><td class="l">${esc(x.note)}</td><td><button class="ic del" data-i="${i}">✕</button></td></tr>`).join('')}<tr class="sum"><td>CỘNG</td><td></td><td>${vnd(b.nop.reduce((s, x) => s + x.amt, 0))}</td><td></td><td></td><td></td></tr></table></div>` : '<div class="empty">Chưa có lần nộp nào.</div>'}</div>`;
  const firstDue = C.ky.find(k => k.con > 0); if (firstDue) { $('#nK').value = firstDue.k; $('#nA').value = vnd(firstDue.con); }
  const hint = () => { const k = C.ky.find(z => z.k === $('#nK').value); $('#nHint').textContent = k ? `${k.k}: phải nộp ${vnd(k.phaiNop)} · đã nộp ${vnd(k.daNop)} · còn ${vnd(k.con)}` : ''; }; hint(); $('#nK').onchange = hint;
  $('#nA').oninput = e => { const n = U.num(e.target.value); e.target.value = n ? vnd(n) : ''; };
  $('#nAdd').onclick = () => { const a = U.num($('#nA').value); if (!a) return toast('Nhập số tiền', 'err'); b.nop.push({ date: $('#nD').value ? U.toDate($('#nD').value) : new Date(), ky: $('#nK').value, amt: a, ct: $('#nC').value.trim(), note: $('#nN').value.trim() }); markDirty(); paneNop(c, b); };
  $$('#pane .del').forEach(x => x.onclick = () => { if (confirm('Xóa dòng này?')) { b.nop.splice(+x.dataset.i, 1); markDirty(); paneNop(c, b); } });
}
function paneCai(c, b) {
  const i = b.info;
  $('#pane').innerHTML = `<div class="card"><h2>Thông tin công ty – sổ năm ${ST.year}</h2><div class="frm col"><label>Tên công ty<input id="sT" value="${esc(i.ten)}"></label><label>Mã số thuế<input id="sM" value="${esc(i.mst)}"></label><label>Địa chỉ<input id="sD" value="${esc(i.diachi)}"></label>
   <label>Kỳ kê khai<select id="sK"><option value="Q" ${i.ky !== 'M' ? 'selected' : ''}>Theo quý</option><option value="M" ${i.ky === 'M' ? 'selected' : ''}>Theo tháng</option></select></label>
   <label>Thuế GTGT còn được khấu trừ chuyển sang đầu năm ${ST.year}<input id="sS" value="${vnd(i.dauNam || 0)}"></label></div><div class="row"><button class="btn" id="sSave">💾 Lưu</button></div>
   <p class="sub">Thư mục: <b>${esc(c.folder)}</b> · Sổ: <b>${BOOK.fileName(ST.year)}</b> · Bản sao trước mỗi phiên ghi nằm ở thư mục <b>_SAO LUU</b>.</p></div>
   <div class="card"><h2>🔗 Google Sheet</h2>${i.sheet ? `<p>Đang kết nối: <b>${sheetKind(i.sheet) === 'script' ? 'Apps Script (riêng tư)' : 'link chia sẻ'}</b> · ${i.sheetGoc ? 'Sheet là gốc – thay dữ liệu mỗi lần cập nhật' : 'chỉ thêm hóa đơn mới'}</p>` : '<p class="sub">Chưa kết nối. Kết nối để lấy hóa đơn từ Google Sheet thay vì (hoặc cùng với) file Excel.</p>'}<div class="row"><button class="btn sec" id="sGs">${i.sheet ? 'Đổi / bỏ kết nối' : 'Kết nối Google Sheet'}</button></div></div>`;
  $('#sGs').onclick = () => dlgSheet(c, b);
  $('#sS').oninput = e => { const n = U.num(e.target.value); e.target.value = n ? vnd(n) : '0'; };
  $('#sSave').onclick = () => { Object.assign(i, { ten: $('#sT').value.trim(), mst: $('#sM').value.trim(), diachi: $('#sD').value.trim(), ky: $('#sK').value, dauNam: U.num($('#sS').value) }); markDirty(); c.info = i; const dd = DM.of(c); if (dd) { Object.assign(dd, { ten: i.ten, mst: i.mst, diachi: i.diachi, ky: i.ky }); DM.save(); } renderSide(); toast('Đã cập nhật thông tin'); renderCompany(); };
}
/* ---------- hộp thoại ---------- */
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="dlg">${html}</div>`; m.hidden = false; m.onclick = e => { if (e.target === m) m.hidden = true; }; return m; }
function dlgKH(d) {
  const isNew = !d; d = d || { ky: 'Q', tt: 'Đang làm' };
  const c = d.folder ? (ST.allComps || []).find(x => x.folder === d.folder) : null, f = (k, l, t, ph) => `<label>${l}<input id="k_${k}" ${t ? 'type="' + t + '"' : ''} value="${esc(k === 'batdau' ? (d.batdau ? d.batdau.getFullYear() + '-' + U.pad(d.batdau.getMonth() + 1) + '-' + U.pad(d.batdau.getDate()) : '') : k === 'phi' ? (d.phi ? vnd(d.phi) : '') : d[k] || '')}" placeholder="${ph || ''}"></label>`;
  const m = modal(`<h2>${isNew ? '＋ Thêm khách hàng' : '✏ ' + esc(d.ten)}</h2>
   <div class="frm g2">${f('ten', 'Tên công ty *', '', 'CÔNG TY TNHH …')}${f('mst', 'Mã số thuế')}<label class="w2">Địa chỉ<input id="k_diachi" value="${esc(d.diachi || '')}"></label>
   <label>Kỳ kê khai GTGT<select id="k_ky"><option value="Q" ${d.ky !== 'M' ? 'selected' : ''}>Theo quý</option><option value="M" ${d.ky === 'M' ? 'selected' : ''}>Theo tháng</option></select></label>
   <label>Trạng thái<select id="k_tt">${TT_LIST.map(t => `<option ${t === d.tt ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
   ${f('lienhe', 'Người liên hệ')}${f('dt', 'Điện thoại')}${f('email', 'Email', 'email')}${f('batdau', 'Ngày nhận làm', 'date')}${f('phi', 'Phí dịch vụ/tháng', '', '0')}${f('ma', 'Mã KH', '', DM.nextMa())}
   <label class="w2">Ghi chú<input id="k_ghichu" value="${esc(d.ghichu || '')}"></label>
   ${isNew ? `${f('folder', 'Tên thư mục (để trống = theo tên công ty)', '', '')}<label>Khấu trừ chuyển sang đầu năm ${ST.year}<input id="k_dau" value="0"></label>` : `<p class="sub w2">Thư mục sổ thuế: <b>${esc(d.folder || 'chưa có')}</b></p>`}</div>
   <div class="row r">${!isNew && c ? '<button class="btn sec" id="kOpen">📒 Mở sổ thuế</button>' : ''}${!isNew && !c ? '<button class="btn sec" id="kDel">🗑 Xóa khỏi danh mục</button>' : ''}<span class="sp"></span><button class="btn sec" id="kX">Hủy</button><button class="btn" id="kOK">${isNew ? 'Tạo khách hàng & sổ thuế' : 'Lưu'}</button></div>`);
  if ($('#k_folder')) { const sync = () => $('#k_folder').placeholder = safeName($('#k_ten').value); $('#k_ten').addEventListener('input', sync); sync(); }
  $('#k_phi').oninput = e => { const n = U.num(e.target.value); e.target.value = n ? vnd(n) : ''; };
  $('#kX').onclick = () => m.hidden = true;
  if ($('#kOpen')) $('#kOpen').onclick = () => { m.hidden = true; ST.cur = c; ST.tab = 'tq'; render(); };
  if ($('#kDel')) $('#kDel').onclick = async () => { DM.list.splice(DM.list.indexOf(d), 1); await DM.save(); m.hidden = true; render(); };
  $('#kOK').onclick = async () => {
    const v = {}; ['ten', 'mst', 'diachi', 'lienhe', 'dt', 'email', 'ghichu', 'ma'].forEach(k => v[k] = $('#k_' + k).value.trim());
    v.ky = $('#k_ky').value; v.tt = $('#k_tt').value; v.phi = U.num($('#k_phi').value); v.batdau = $('#k_batdau').value ? U.toDate($('#k_batdau').value) : null;
    if (!v.ten) return toast('Chưa nhập tên công ty', 'err');
    try {
      if (isNew) { const cc = await addCompany(Object.assign(v, { folder: $('#k_folder').value.trim(), dauNam: $('#k_dau').value, year: ST.year })); toast('Đã tạo khách hàng và thư mục "' + cc.folder + '"'); }
      else {
        Object.assign(d, v); if (!v.ma) d.ma = d.ma || DM.nextMa();
        if (!c) { // khách chưa có sổ → tạo
          const cc = await addCompany(Object.assign({}, v, { folder: d.folder || '', noDm: true, year: ST.year })).catch(() => null); if (cc) d.folder = cc.folder;
        } else { for (const y of Object.keys(c.books)) { const b = c.books[y]; Object.assign(b.info, { ten: v.ten, mst: v.mst, diachi: v.diachi, ky: v.ky }); if (!b._new) await saveBook(c, b); } c.info = c.books[ST.year] ? c.books[ST.year].info : c.info; }
        await DM.save(); DM.sync(); toast('Đã lưu ' + v.ten);
      }
      m.hidden = true; render();
    } catch (e) { toast(e.message, 'err'); }
  };
}
async function importDM(file) {
  const sh = (await XL.read(await file.arrayBuffer()))[0], L = sh ? parseDM(sh.rows) : [];
  if (!L.length) return toast('Không thấy danh sách: cần dòng tiêu đề có cột "Tên công ty" (và nên có "Mã số thuế")', 'err');
  const exist = d => DM.list.find(x => d.mst && x.mst === d.mst || U.norm(x.ten) === U.norm(d.ten));
  const nNew = L.filter(d => !exist(d)).length;
  const m = modal(`<h2>Nhập danh sách khách hàng</h2><p>File <b>${esc(file.name)}</b>: ${L.length} khách hàng – <b>${nNew}</b> mới, ${L.length - nNew} đã có (sẽ bổ sung thông tin còn trống).</p>
   <div class="tw" style="max-height:45vh"><table class="tb"><tr><th class="l">Tên công ty</th><th class="l">MST</th><th>Kỳ</th><th class="l">Liên hệ</th><th></th></tr>${L.map(d => `<tr><td class="l">${esc(d.ten)}</td><td class="l">${esc(d.mst)}</td><td>${d.ky === 'M' ? 'Tháng' : 'Quý'}</td><td class="l">${esc([d.lienhe, d.dt].filter(Boolean).join(' · '))}</td><td>${exist(d) ? '<span class="chip">đã có</span>' : '<span class="chip nop">mới</span>'}</td></tr>`).join('')}</table></div>
   <p class="sub">Mỗi khách hàng mới được tạo 1 thư mục + sổ thuế năm ${ST.year}.</p><div class="row r"><button class="btn sec" id="dX">Hủy</button><button class="btn" id="dOK">Nhập ${L.length} khách hàng</button></div>`);
  $('#dX').onclick = () => m.hidden = true;
  $('#dOK').onclick = async () => {
    $('#dOK').disabled = true; $('#dOK').textContent = 'Đang tạo…'; let tao = 0;
    for (const d of L) {
      const e = exist(d);
      if (e) { DM_COLS.forEach(([k]) => { if (!e[k] && d[k]) e[k] = d[k]; }); continue; }
      const nd = DM.upsert(Object.assign({}, d, { folder: '' }));
      try { const cc = await addCompany(Object.assign({}, d, { folder: d.folder || '', noDm: true, year: ST.year })); nd.folder = cc.folder; tao++; } catch (x) { nd.folder = ''; }
    }
    await DM.save(); DM.sync(); m.hidden = true; render(); toast('Đã nhập danh sách · tạo ' + tao + ' thư mục khách hàng mới');
  };
}
function renderDM() {
  const F = ST.dmf = ST.dmf || { q: '', tt: '' };
  const has = d => d.folder && (ST.allComps || []).some(c => c.folder === d.folder);
  const L = DM.list.filter(d => (!F.tt || d.tt === F.tt) && (!F.q || U.norm([d.ma, d.ten, d.mst, d.lienhe, d.dt, d.email, d.ghichu].join(' ')).indexOf(U.norm(F.q)) >= 0)).sort((a, b) => String(a.ma).localeCompare(String(b.ma), undefined, { numeric: true }));
  const cnt = t => DM.list.filter(d => d.tt === t).length, phi = DM.list.filter(d => d.tt === 'Đang làm').reduce((s, d) => s + (+d.phi || 0), 0);
  $('#main').innerHTML = `<div class="ph"><div><h1>Danh mục khách hàng</h1><p class="sub">Lưu ở file <b>${DM_FILE}</b> trong thư mục gốc – mở bằng Excel sửa được, web tự đọc lại khi bấm Quét lại.</p></div>
   <div class="act"><label class="btn sec"><input type="file" id="dmIn" accept=".xlsx" hidden>⬆ Nhập danh sách Excel</label><button class="btn sec" id="dmOut">⬇ Tải danh mục</button><button class="btn" id="dmAdd">＋ Thêm khách hàng</button></div></div>
   <div class="kpis">${kpi('k1', 'Khách hàng đang làm', cnt('Đang làm'), DM.list.length + ' khách trong danh mục')}${kpi('k2', 'Tạm ngưng', cnt('Tạm ngưng'))}${kpi('k3', 'Ngưng', cnt('Ngưng'))}${kpi('k4', 'Phí dịch vụ / tháng (đang làm)', phi)}</div>
   <div class="card"><div class="fbar"><input id="dmQ" placeholder="🔎 Tìm tên, MST, người liên hệ, số điện thoại…" value="${esc(F.q)}"><select id="dmT"><option value="">Mọi trạng thái</option>${TT_LIST.map(t => `<option ${t === F.tt ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <label class="ck" style="margin:0"><input type="checkbox" id="dmStop" ${ST.showStop ? 'checked' : ''}> Hiện cả khách ngưng ở tổng quan</label><span class="sp"></span><span class="mut">${L.length} khách hàng</span></div>
   ${DM.list.length ? `<div class="tw tall"><table class="tb"><tr><th class="l">Mã</th><th class="l">Tên công ty</th><th>Kỳ khai</th><th class="l">Người liên hệ</th><th class="l">Email</th><th>Phí/tháng</th><th>Ngày nhận</th><th>Trạng thái</th><th>Sổ thuế</th><th></th></tr>
    ${L.map(d => `<tr class="go" data-i="${DM.list.indexOf(d)}"><td class="l"><b>${esc(d.ma)}</b></td><td class="l nmc"><b>${esc(d.ten)}</b><small>${d.mst ? 'MST ' + esc(d.mst) : ''}${d.diachi ? ' · ' + esc(d.diachi) : ''}</small></td><td><span class="chip ${d.ky === 'M' ? 'ban' : 'mua'}">${d.ky === 'M' ? 'Tháng' : 'Quý'}</span></td>
      <td class="l nmc">${esc(d.lienhe || '')}<small>${esc(d.dt || '')}</small></td><td class="l">${d.email ? `<a href="mailto:${esc(d.email)}" onclick="event.stopPropagation()">${esc(d.email)}</a>` : ''}</td><td>${d.phi ? vnd(d.phi) : ''}</td><td>${dmy(d.batdau)}</td>
      <td><span class="chip ${d.tt === 'Đang làm' ? 'nop' : d.tt === 'Ngưng' ? 'r' : 'y'}">${esc(d.tt)}</span></td><td>${has(d) ? '<button class="btn sec mini op">📒 Mở</button>' : '<span class="mut">chưa có</span>'}</td><td><button class="ic ed" title="Sửa">✏</button></td></tr>`).join('')}</table></div>`
    : `<div class="empty">Chưa có khách hàng. Bấm <b>＋ Thêm khách hàng</b>, hoặc <b>⬆ Nhập danh sách Excel</b> (cột Tên công ty, Mã số thuế, Địa chỉ, Kỳ kê khai, Người liên hệ, Điện thoại, Email…).</div>`}</div>`;
  let tm; $('#dmQ').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { F.q = e.target.value; renderDM(); const el = $('#dmQ'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 250); };
  $('#dmT').onchange = e => { F.tt = e.target.value; renderDM(); };
  $('#dmStop').onchange = e => { ST.showStop = e.target.checked; DM.sync(); renderSide(); };
  $('#dmAdd').onclick = () => dlgKH(null);
  $('#dmOut').onclick = async () => download(await DM.blob(), DM_FILE);
  $('#dmIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importDM(f); };
  $$('#main tr.go').forEach(t => t.onclick = e => { const d = DM.list[+t.dataset.i]; if (e.target.closest('.op')) { const c = ST.allComps.find(x => x.folder === d.folder); ST.cur = c; ST.tab = 'tq'; render(); } else dlgKH(d); });
}
async function dlgImport(parsed, opt) {
  opt = opt || {}; const c = ST.cur; let replace = !!(opt.sheet && c.info.sheetGoc), keep = opt.upload ? (() => { try { return localStorage.getItem('stx-keep') !== '0'; } catch (e) { return true; } })() : false;
  const draw = async () => {
    const rows = await preview(c, parsed, replace), ok = rows.filter(r => !r.err && (r.moi || replace)), nErr = rows.filter(r => r.err).length;
    const tot = k => rows.reduce((s, r) => s + (r[k] || 0), 0), nf = new Set(rows.map(r => r.file)).size;
    const cl = Object.entries(rows.cleared).filter(([, n]) => n).map(([g, n]) => n + ' dòng ' + KIND[g.slice(4)].toLowerCase() + ' ' + g.slice(0, 4)).join(', ');
    const m = modal(`<h2>Nhập hóa đơn vào sổ ${esc(c.info.ten || c.folder)}</h2>
     <p class="sub" style="margin:-6px 0 10px">${nf} file/nguồn · ${tot('moi')} dòng mới · ${tot('trung')} dòng đã có${nErr ? ` · <span class="err">${nErr} file không đọc được</span>` : ''}</p>
     <div class="tw" style="max-height:52vh"><table class="tb"><tr><th class="l">File</th><th>Loại</th><th>Năm</th><th>Mới</th><th>Đã có (bỏ qua)</th><th>Hủy/thay thế</th><th>VAT / số tiền mới</th></tr>
     ${rows.map(r => r.err ? `<tr><td class="l">${esc(r.file)}</td><td colspan="6" class="l err">${esc(r.err)}</td></tr>` : `<tr><td class="l">${esc(r.file)}${r.sheet ? ' <span class="mut">› ' + esc(r.sheet) + '</span>' : ''}</td><td><span class="chip ${r.kind}">${KIND[r.kind]}</span></td><td>${r.year}${r.year !== ST.year ? ' <span class="chip y">khác năm</span>' : ''}</td><td><b>${r.moi}</b></td><td>${r.trung}</td><td>${r.huy || ''}</td><td>${vnd(r.vat)}</td></tr>${r.kind === 'ckm' ? `<tr><td colspan="7" class="l ckinfo">${r.ckm.fix.length ? `<b>Sẽ đổi sang số âm ${r.ckm.fix.length} HĐ</b> (sổ đang ghi số dương): ${r.ckm.fix.map(f => esc(f.z.no) + ' – ' + esc(f.z.name.slice(0, 40)) + ' (VAT ' + vnd(f.z.vat) + ' → ' + vnd(-f.z.vat) + ')').join('; ')}<br>` : ''}${r.ckm.ok.length ? `Đã đúng số âm: ${r.ckm.ok.length} HĐ (${r.ckm.ok.map(x => esc(x.no)).join(', ')}).<br>` : ''}${r.ckm.miss.length ? `<span class="err">Chưa có trong sổ mua vào: ${r.ckm.miss.map(x => esc(x.no) + ' – ' + esc(x.name.slice(0, 40))).join('; ')}</span>` : ''}</td></tr>` : (r.items || []).some(x => x.ckInv) ? `<tr><td colspan="7" class="l ckinfo">${r.items.filter(x => x.ckInv).length} HĐ chiết khấu thương mại đang ghi số dương trên cổng thuế – web tự ghi số âm: ${r.items.filter(x => x.ckInv).map(x => esc(x.no)).join(', ')}</td></tr>` : ''}`).join('')}
     ${rows.length > 1 ? `<tr class="sum"><td class="l">CỘNG</td><td></td><td></td><td>${tot('moi')}</td><td>${tot('trung')}</td><td>${tot('huy') || ''}</td><td></td></tr>` : ''}</table></div>
     ${opt.sheet ? `<label class="ck"><input type="checkbox" id="iRep" ${replace ? 'checked' : ''}> Lấy Sheet làm gốc – thay dữ liệu cũ trong sổ bằng dữ liệu Sheet${replace && cl ? ` <span class="err">(sẽ thay ${cl})</span>` : ''}</label>` : ''}
     ${opt.upload ? `<label class="ck"><input type="checkbox" id="iKeep" ${keep ? 'checked' : ''}> Lưu file gốc vào thư mục công ty (BAN RA / MUA VAO › thư mục tháng) để sau này xem lại</label>` : ''}
     <p class="sub">Hóa đơn trùng (cùng ký hiệu + số với bán ra; cùng số + MST người bán với mua vào) tự bỏ qua, kể cả trùng giữa các file, nên nhập lại file cũ không bị cộng 2 lần. Hóa đơn hủy / bị thay thế vẫn ghi vào sổ nhưng để <b>Không tính</b>. Hóa đơn năm khác tự ghi vào sổ của năm đó.</p>
     <div class="row r"><button class="btn sec" id="iX">Đóng</button><button class="btn" id="iOK" ${ok.length ? '' : 'disabled'}>${replace ? 'Thay & ghi ' : 'Ghi '}${tot('moi')} dòng vào Excel</button></div>`);
    $('#iX').onclick = () => m.hidden = true;
    if ($('#iRep')) $('#iRep').onchange = e => { replace = e.target.checked; draw(); };
    if ($('#iKeep')) $('#iKeep').onchange = e => { keep = e.target.checked; try { localStorage.setItem('stx-keep', keep ? '1' : '0'); } catch (x) { } };
    $('#iOK').onclick = async () => { $('#iOK').disabled = true; $('#iOK').textContent = 'Đang ghi…'; const r = await commit(c, rows, replace); const nk = keep ? await keepOriginals(c, rows) : 0; m.hidden = true; toast((replace ? 'Đã thay dữ liệu theo Sheet · ' : 'Đã thêm ') + r.them + ' dòng vào sổ ' + r.years.join(', ') + (nk ? ' · đã lưu ' + nk + ' file gốc vào thư mục' : '')); saveState('Đã lưu vào Excel ' + new Date().toLocaleTimeString('vi-VN'), 'ok'); renderSide(); renderCompany(); };
  };
  await draw();
}
/* ---------- khởi động ---------- */
function startApp() {
  $('#logo').innerHTML = LOGO_H;
  $('#bConn').onclick = connect; $('#bOff').onclick = dlgOff; $('#yearSel').onchange = async e => { ST.year = +e.target.value; ST.q = null; await Promise.all(ST.comps.map(c => loadBook(c, ST.year).catch(() => { }))); render(); };
  $('#bHome').onclick = () => { ST.cur = null; ST.page = 'home'; render(); };
  window.addEventListener('beforeunload', e => { if (ST.dirty) { saveNow(); e.preventDefault(); e.returnValue = ''; } });
  render();
  let mode = ''; try { mode = localStorage.getItem('stx-mode') || ''; } catch (e) { }
  if (mode === 'opfs') useBrowser();
  else hget('root').then(async h => { if (h && h.queryPermission && (await h.queryPermission({ mode: 'readwrite' })) === 'granted') { ST.opfs = false; useRoot(h); } });
}

function dlgOff() {
  const nm = ST.opfs ? 'Bộ nhớ trình duyệt' : ST.root.name;
  const m = modal(`<h2>Ngắt kết nối "${esc(nm)}"?</h2><p>Web sẽ quay về màn hình Bắt đầu để bạn chọn thư mục khác.</p>
   <p class="sub">${ST.opfs ? 'Dữ liệu vẫn nằm trong trình duyệt, bấm "Dùng ngay trên trình duyệt" là mở lại được.' : 'Thư mục và các file Excel trên máy <b>không bị xóa</b>, muốn dùng lại thì kết nối lại thư mục đó.'}</p>
   <div class="row r"><button class="btn sec" id="oX">Hủy</button><button class="btn" id="oOK">Ngắt kết nối</button></div>`);
  $('#oX').onclick = () => m.hidden = true;
  $('#oOK').onclick = async () => {
    if (ST.dirty) await saveNow();
    try { localStorage.removeItem('stx-mode'); } catch (e) { }
    if (!ST.opfs) { try { const d = await idb(); await new Promise(r => { const t = d.transaction('h', 'readwrite'); t.objectStore('h').delete('root'); t.oncomplete = r; t.onerror = r; }); } catch (e) { } }
    Object.assign(ST, { root: null, comps: [], allComps: [], cur: null, page: 'home', opfs: false }); DM.list = [];
    m.hidden = true; render(); toast('Đã ngắt kết nối "' + nm + '"');
  };
}
/* ---------- khóa mật khẩu số ---------- */
const LOCK_H = '1yybf921833h9u1';
function lockHash(p) { const f = t => { let h = 0x811c9dc5; for (const c of t) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }; let x = 'vala#' + p; for (let i = 0; i < 5000; i++) x = f(x + ':' + i).toString(36) + x.slice(0, 8); return x; }
function initLock() {
  let ok = false; try { ok = sessionStorage.getItem('vala-ok') === LOCK_H; } catch (e) { }
  if (ok) { $('#lock').remove(); return startApp(); }
  document.body.classList.add('locked');
  $('#lockLogo').innerHTML = LOGO;
  let code = '', fails = 0, waitTill = 0;
  const dots = $('#lockDots'), msg = $('#lockMsg');
  const draw = () => dots.innerHTML = Array.from({ length: 6 }, (_, i) => `<i class="${i < code.length ? 'on' : ''}"></i>`).join('');
  const check = () => {
    if (lockHash(code) === LOCK_H) { try { sessionStorage.setItem('vala-ok', LOCK_H); } catch (e) { } $('#lock').classList.add('out'); document.body.classList.remove('locked'); setTimeout(() => $('#lock').remove(), 350); startApp(); return; }
    fails++; code = ''; dots.classList.add('shake'); setTimeout(() => { dots.classList.remove('shake'); draw(); }, 420);
    if (fails >= 5) { waitTill = Date.now() + 30000; fails = 0; tick(); } else msg.textContent = 'Mật khẩu không đúng, còn ' + (5 - fails) + ' lần thử';
  };
  const tick = () => { const s = Math.ceil((waitTill - Date.now()) / 1000); if (s > 0) { msg.textContent = 'Nhập sai nhiều lần – thử lại sau ' + s + ' giây'; setTimeout(tick, 500); } else msg.textContent = ''; };
  const press = k => {
    if (Date.now() < waitTill) return;
    if (k === 'del') code = code.slice(0, -1); else if (k === 'clr') code = ''; else if (/^\d$/.test(k) && code.length < 6) code += k;
    draw(); if (code.length === 6) setTimeout(check, 120);
  };
  $$('#lockPad button').forEach(b => b.onclick = () => press(b.dataset.k));
  document.addEventListener('keydown', function kd(e) { if (!document.getElementById('lock')) return document.removeEventListener('keydown', kd); if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Escape') press('clr'); });
  draw();
}
document.addEventListener('DOMContentLoaded', initLock);
