/* Giao diện, lưu dữ liệu trong trình duyệt (IndexedDB), nhập và xuất Excel */
(function () {
  'use strict';
  const L = window.Logic, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], main = $('#main');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const vnd = n => Math.round(+n || 0).toLocaleString('vi-VN'), dmy = s => s ? String(s).slice(0, 10).split('-').reverse().join('/') : '';
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const LOAI = ['GTGT', 'TNCN', 'TNDN', 'Môn bài', 'Thuế cho thuê nhà', 'Khác'];
  // ALL = mọi công ty; ST = sổ của công ty đang xem (một phần tử của ALL.cos)
  const newCo = o => Object.assign(L.empty(), o, { id: (o && o.id) || uid() });
  let ALL = { v: 2, app: 'thue', cur: '', cos: [newCo()], lastBackup: '' }, ST = ALL.cos[0], YEAR = +today().slice(0, 4), VIEW = 'home', FILES = [];
  const FILT = {};

  function toast(m, k) { const d = document.createElement('div'); d.className = 'toast ' + (k || ''); d.textContent = m; $('#toasts').append(d); while ($('#toasts').children.length > 2) $('#toasts').firstChild.remove(); setTimeout(() => d.remove(), k === 'err' ? 9000 : 4000); }

  /* ================= LƯU TRỮ ================= */
  // mỗi đường dẫn web (mỗi repository) có sổ riêng, dù chung tài khoản GitHub
  const DBN = 'theo-doi-thue:' + location.pathname.replace(/[^/]*$/, '');
  const open = () => new Promise((ok, no) => { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  let DB = null; const bc = 'BroadcastChannel' in window ? new BroadcastChannel(DBN) : null;
  const load = () => new Promise((ok, no) => { const r = DB.transaction('kv').objectStore('kv').get('state'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const save = () => new Promise(ok => {
    const t = DB.transaction('kv', 'readwrite'); t.objectStore('kv').put(ALL, 'state');
    t.oncomplete = () => { bc && bc.postMessage(1); ok(true); };
    t.onerror = t.onabort = () => { toast('Không lưu được dữ liệu vào trình duyệt. Hãy bấm "Sao lưu dữ liệu" ngay.', 'err'); ok(false); };
  });
  /** nhận dữ liệu bản cũ (1 công ty, v1) hoặc bản mới (v2) */
  function norm(o) { const a = o.v === 2 ? o : { v: 2, app: 'thue', cur: '', cos: [o], lastBackup: o.lastBackup || '' }; a.cos = a.cos.map(c => { const n = newCo(c); n.cfg = Object.assign(L.empty().cfg, n.cfg); n.cfg.openVat = n.cfg.openVat || {}; n.cfg.dau = n.cfg.dau || {}; return n; }); return a; }
  const coOf = id => ALL.cos.find(c => c.id === id), hasData = c => c.ban.length + c.mua.length + c.thue.length + c.tk.length > 0;
  function pick(id) { ST = coOf(id) || ALL.cos[0]; ALL.cur = ST.id; Object.keys(FILT).forEach(k => delete FILT[k]); }
  function log(where, what) { ST.log.unshift({ t: new Date().toISOString(), where, what: String(what).slice(0, 400) }); if (ST.log.length > 3000) ST.log.length = 3000; }
  async function commit(where, what) { if (where) log(where, what); const ok = await save(); shell(); return ok; }

  /* ================= KHUNG ================= */
  const NAV = [['cty', 'Các công ty'], ['home', 'Tổng quan'], ['nhap', 'Nhập file'], ['ban', 'Bán ra'], ['mua', 'Mua vào'], ['thue', 'Thuế đã nộp'], ['tk', 'Tờ khai'], ['log', 'Nhật ký'], ['cai', 'Cài đặt']];
  function years() { const s = new Set([+today().slice(0, 4), YEAR]); ALL.cos.forEach(c => { ['ban', 'mua'].forEach(k => c[k].forEach(x => s.add(L.kyYear(L.ky(x))))); [...c.thue, ...c.tk].forEach(x => L.kyYear(x.q) && s.add(L.kyYear(x.q))); }); return [...s].sort(); }
  function shell() {
    $('#coSel').innerHTML = ALL.cos.map(c => `<option value="${esc(c.id)}" ${c === ST ? 'selected' : ''}>${esc(c.cfg.name)}</option>`).join(''); document.title = 'Theo dõi thuế · ' + ST.cfg.name;
    $('#yearSel').innerHTML = years().map(y => `<option ${y === YEAR ? 'selected' : ''}>${y}</option>`).join('');
    $('#nav').innerHTML = NAV.map(([k, l]) => `<button data-v="${k}" class="${k === VIEW ? 'on' : ''}" ${k === VIEW ? 'aria-current="page"' : ''}>${l}</button>`).join('');
    $('#bakInfo').textContent = ALL.lastBackup ? 'Sao lưu gần nhất ' + dmy(ALL.lastBackup) : 'Chưa sao lưu lần nào';
  }
  function go(v) { VIEW = v; shell(); V[v](); window.scrollTo(0, 0); }
  $('#nav').onclick = e => { const b = e.target.closest('[data-v]'); if (b) go(b.dataset.v); };
  $('#coSel').onchange = e => { pick(e.target.value); save(); go(VIEW === 'cty' ? 'home' : VIEW); };
  $('#yearSel').onchange = e => { YEAR = +e.target.value; go(VIEW); };
  const head = (t, p, act) => `<div class="ph"><div><h1>${t}</h1><p>${p || ''}</p></div><div class="act">${act || ''}</div></div>`;

  /* ================= BẢNG DÙNG CHUNG =================
   * col: {k, l, t: text|num|date|sel, e: sửa được, o: danh sách, get, f: cột lọc} */
  const raw = (c, x) => c.get ? c.get(x) : x[c.k];
  function cell(c, x) {
    const v = raw(c, x), a = `data-id="${esc(x.id)}" data-k="${c.k}" aria-label="${esc(c.l)}"`;
    if (c.e) {
      if (c.t === 'sel') { const o = c.o(); return `<td><select ${a}>${(o.includes(v || '') ? o : [v || '', ...o]).map(p => `<option ${p === (v || '') ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></td>`; }
      if (c.t === 'date') return `<td><input type="date" ${a} value="${esc(v)}"></td>`;
      if (c.t === 'num') return `<td class="n"><input class="n" inputmode="numeric" ${a} value="${v === '' || v == null ? '' : vnd(v)}"></td>`;
      return `<td class="txt"><input class="w" ${a} value="${esc(v)}"></td>`;
    }
    if (c.t === 'num') return `<td class="n">${v === '' || v == null ? '' : vnd(v)}</td>`;
    if (c.t === 'date') return `<td class="nw">${dmy(v)}</td>`;
    return `<td class="${String(v || '').length > 12 ? 'txt' : ''}">${esc(v)}</td>`;
  }
  /** o: {name, coll, rows(), cols, del, add(), flags: [[nhãn, hàm]]} */
  function table(box, o) {
    const S = FILT[o.name] = FILT[o.name] || { q: '', f: {}, fl: '', max: 150 }, fc = o.cols.filter(c => c.f);
    box.innerHTML = `<div class="card"><div class="row" style="margin:0 0 12px"><input type="search" placeholder="Tìm trong bảng" aria-label="Tìm trong bảng" class="q" value="${esc(S.q)}" style="flex:1;min-width:170px">
      ${fc.map(c => `<select class="ff" data-k="${c.k}" aria-label="Lọc ${esc(c.l)}"></select>`).join('')}${o.flags ? `<select class="fl" aria-label="Lọc nhanh"><option value="">Tất cả dòng</option>${o.flags.map((f, i) => `<option value="${i}" ${S.fl === String(i) ? 'selected' : ''}>${f[0]}</option>`).join('')}</select>` : ''}
      ${o.add ? '<button class="btn add">Thêm dòng</button>' : ''}<button class="btn sec xl">Tải Excel bảng này</button></div><div class="body"></div></div>`;
    const view = () => {
      const q = L.nk(S.q);
      return o.rows().filter(x => (!q || L.nk(o.cols.map(c => c.t === 'date' ? dmy(raw(c, x)) : raw(c, x)).join(' ')).includes(q)) && fc.every(c => S.f[c.k] == null || S.f[c.k] === '' || String(raw(c, x) || '(trống)') === S.f[c.k]) && (!o.flags || S.fl === '' || o.flags[+S.fl][1](x)));
    };
    const draw = () => {
      const R = view(), all = o.rows();
      fc.forEach(c => { const vs = [...new Set(all.map(x => String(raw(c, x) || '(trống)')))].sort(); if (S.f[c.k] && !vs.includes(S.f[c.k])) S.f[c.k] = ''; box.querySelector(`.ff[data-k="${c.k}"]`).innerHTML = `<option value="">${esc(c.l)}: tất cả</option>` + vs.map(v => `<option ${v === S.f[c.k] ? 'selected' : ''}>${esc(v)}</option>`).join(''); });
      const sums = o.cols.map((c, i) => i === 0 ? `<td class="nw">${R.length} dòng</td>` : c.t === 'num' && !c.nosum ? `<td class="n">${vnd(L.sum(R, x => raw(c, x)))}</td>` : '<td></td>').join('');
      box.querySelector('.body').innerHTML = R.length ? `<div class="tw"><table><thead><tr>${o.cols.map(c => `<th class="${c.t === 'num' ? 'n' : ''}">${esc(c.l)}</th>`).join('')}${o.del ? '<th></th>' : ''}</tr></thead><tbody>${R.slice(0, S.max).map(x => `<tr>${o.cols.map(c => cell(c, x)).join('')}${o.del ? `<td><button class="btn sm sec del" data-del="${esc(x.id)}">Xóa</button></td>` : ''}</tr>`).join('')}<tr class="sum">${sums}${o.del ? '<td></td>' : ''}</tr></tbody></table></div>${R.length > S.max ? `<div class="row"><button class="btn sec more">Hiện thêm (${S.max}/${R.length})</button></div>` : ''}`
        : `<div class="empty">${all.length ? 'Không có dòng nào khớp bộ lọc.' : o.empty || 'Chưa có dữ liệu.'}</div>`;
    };
    draw();
    box.querySelector('.q').oninput = e => { S.q = e.target.value; draw(); };
    box.querySelectorAll('.ff').forEach(s => s.onchange = () => { S.f[s.dataset.k] = s.value; draw(); });
    if (o.flags) box.querySelector('.fl').onchange = e => { S.fl = e.target.value; draw(); };
    if (o.add) box.querySelector('.add').onclick = async () => { const x = Object.assign({ id: uid() }, o.add()); ST[o.coll].unshift(x); S.q = ''; S.f = {}; S.fl = ''; await commit(o.title, 'Thêm dòng'); table(box, o); };
    box.querySelector('.xl').onclick = () => { const wb = XLSX.utils.book_new(); sheet(wb, o.title, o.cols, view()); writeWb(wb, o.title); };
    const body = box.querySelector('.body');
    body.onclick = async e => {
      if (e.target.closest('.more')) { S.max += 300; return draw(); }
      const b = e.target.closest('[data-del]'); if (!b) return;
      const i = ST[o.coll].findIndex(x => x.id === b.dataset.del), x = ST[o.coll][i]; if (i < 0 || !confirm('Xóa dòng này khỏi ' + o.title + '?')) return;
      ST[o.coll].splice(i, 1);
      await commit(o.title, 'Xóa: ' + o.cols.slice(0, 6).map(c => raw(c, x)).join(' | ')); draw(); if (o.after) o.after();
    };
    body.onchange = async e => {
      const t = e.target, x = ST[o.coll].find(r => r.id === t.dataset.id); if (!x) return;
      const c = o.cols.find(k => k.k === t.dataset.k), old = x[c.k]; let v = t.value.trim();
      if (c.t === 'num') { v = v === '' ? '' : L.num(v); t.value = v === '' ? '' : vnd(v); }
      if (c.t === 'date' && c.need && !v) { toast('Cần có ngày.', 'err'); t.value = old; return; }
      x[c.k] = v; await commit(o.title, `${c.l}: ${old == null || old === '' ? '(trống)' : old} → ${v === '' ? '(trống)' : v}${x.no ? ' · HĐ ' + x.no : ''}`); if (o.after) o.after();
    };
  }

  /* ================= CỘT TỪNG BẢNG ================= */
  const modeOf = c => c.cfg.mode === 'thang' ? 'thang' : 'quy', MODE = () => modeOf(ST);
  const months = () => [YEAR - 1, YEAR, YEAR + 1].flatMap(y => Array.from({ length: 12 }, (_, i) => `T${i + 1}/${y}`));
  const quarters = () => [YEAR - 1, YEAR].flatMap(y => [1, 2, 3, 4].map(q => `Q${q}/${y}`));
  const periods = () => [...(MODE() === 'thang' ? [...months(), ...quarters()] : [...quarters(), ...months()]), `Năm ${YEAR - 1}`, `Năm ${YEAR}`].filter(p => L.kyYear(p) <= YEAR);
  const kyCol = { k: 'ky', l: 'Tháng kê khai', t: 'sel', e: 1, f: 1, get: L.ky, o: months };
  const C = {
    ban: [{ k: 'date', l: 'Ngày', t: 'date' }, { k: 'kh', l: 'Ký hiệu' }, { k: 'no', l: 'Số HĐ' }, { k: 'party', l: 'Người mua' }, { k: 'mst', l: 'MST' }, { k: 'item', l: 'Nội dung' }, { k: 'val', l: 'Chưa thuế', t: 'num' }, { k: 'rate', l: 'Thuế suất' }, { k: 'vat', l: 'VAT', t: 'num' }, { k: 'kt', l: 'Kê khai', t: 'sel', e: 1, f: 1, get: x => x.kt || 'Có', o: () => ['Có', 'Không', 'Trả lại'] }, { k: 'vatKK', l: 'VAT kê khai', t: 'num', get: x => x.kt === 'Không' || x.kt === 'Trả lại' ? 0 : x.vat }, { k: 'pl', l: 'Phân loại', f: 1 }, { k: 'status', l: 'Trạng thái' }, { k: 'gc', l: 'Ghi chú', e: 1 }, kyCol],
    mua: [{ k: 'date', l: 'Ngày', t: 'date' }, { k: 'kh', l: 'Ký hiệu' }, { k: 'no', l: 'Số HĐ' }, { k: 'party', l: 'Người bán' }, { k: 'mst', l: 'MST' }, { k: 'item', l: 'Mặt hàng' }, { k: 'val', l: 'Chưa thuế', t: 'num' }, { k: 'rate', l: 'Thuế suất' }, { k: 'vat', l: 'VAT', t: 'num' }, { k: 'kt', l: 'Kê khai', t: 'sel', e: 1, f: 1, get: x => x.kt || 'Có', o: () => ['Có', 'Không', 'Trả lại'] }, { k: 'vatKK', l: 'VAT kê khai', t: 'num', get: x => x.kt === 'Không' || x.kt === 'Trả lại' ? 0 : x.vat }, { k: 'pl', l: 'Phân loại', f: 1 }, { k: 'status', l: 'Trạng thái' }, { k: 'gc', l: 'Ghi chú', e: 1 }, kyCol],
    thue: [{ k: 'date', l: 'Ngày nộp', t: 'date', e: 1, need: 1 }, { k: 'q', l: 'Kỳ thuế', t: 'sel', e: 1, f: 1, o: periods }, { k: 'loai', l: 'Loại thuế', t: 'sel', e: 1, f: 1, o: () => LOAI }, { k: 'amt', l: 'Số tiền', t: 'num', e: 1 }, { k: 'ref', l: 'Số chứng từ', e: 1 }, { k: 'note', l: 'Ghi chú', e: 1 }],
    log: [{ k: 't', l: 'Thời gian', get: x => new Date(x.t).toLocaleString('vi-VN') }, { k: 'where', l: 'Mục', f: 1 }, { k: 'what', l: 'Nội dung' }],
    vat: [{ k: 'q', l: 'Kỳ' }, { k: 'ds', l: 'Doanh số chưa thuế', t: 'num' }, { k: 'ra', l: 'VAT đầu ra', t: 'num' }, { k: 'vao', l: 'VAT đầu vào', t: 'num' }, { k: 'dau', l: 'Khấu trừ kỳ trước', t: 'num', nosum: 1 }, { k: 'phai', l: 'Phải nộp', t: 'num' }, { k: 'chuyen', l: 'Chuyển kỳ sau', t: 'num', nosum: 1 }, { k: 'nop', l: 'Đã nộp', t: 'num' }, { k: 'con', l: 'Còn lại', t: 'num' }, { k: 'src', l: 'Lấy từ' }],
    tk: [{ k: 'q', l: 'Kỳ' }, ...[['22', 'Khấu trừ kỳ trước [22]'], ['23', 'Giá trị mua vào [23]'], ['24', 'VAT mua vào [24]'], ['25', 'Được khấu trừ [25]'], ['34', 'Doanh thu [34]'], ['35', 'VAT bán ra [35]'], ['40', 'Phải nộp [40]'], ['42', 'Đề nghị hoàn [42]'], ['43', 'Chuyển kỳ sau [43]']].map(([n, l]) => ({ k: 'c' + n, l, t: 'num', nosum: ['22', '43'].includes(n), get: x => x.c[n] || 0 })), { k: 'lr', l: 'VAT bán: hóa đơn − tờ khai', t: 'num', get: x => cmp(x).r }, { k: 'lv', l: 'VAT mua: hóa đơn − tờ khai', t: 'num', get: x => cmp(x).v }]
  };
  /** so hóa đơn đã nhập với tờ khai cùng kỳ; null = chưa nhập hóa đơn kỳ đó */
  function cmp(x) {
    const inQ = k => { const a = L.ky(k); return a === x.q || x.q[0] === 'Q' && L.kyYear(a) === L.kyYear(x.q) && Math.ceil(L.kyMonth(a) / 3) === +x.q[1]; };
    const f = (A, c) => { const B = A.filter(inQ); return B.length ? Math.round(L.sum(B.filter(k => k.kt !== 'Không'), k => k.vat) - (x.c[c] || 0)) : null; };
    return { r: f(ST.ban, '35'), v: f(ST.mua, '24') };
  }
  // khai theo quý thì bảng tháng chỉ để tham khảo: không có số đã nộp / còn lại
  const vatCols = by => by === 'thang' && MODE() === 'quy' ? C.vat.filter(c => !['nop', 'con'].includes(c.k)) : C.vat;
  const ROWS = { tk: () => ST.tk.filter(x => L.kyYear(x.q) === YEAR).sort((a, b) => L.kyMonth(a.q) - L.kyMonth(b.q)), ban: () => ST.ban.filter(x => L.kyYear(L.ky(x)) === YEAR), mua: () => ST.mua.filter(x => L.kyYear(L.ky(x)) === YEAR), thue: () => ST.thue.filter(x => L.kyYear(x.q) === YEAR), log: () => ST.log };
  const desc = f => () => f().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  /** kỳ liền trước hôm nay (kỳ thường đang cần nộp) */
  function lastPeriod() { let y = +today().slice(0, 4), m = +today().slice(5, 7); if (y !== YEAR) return MODE() === 'thang' ? `T12/${YEAR}` : `Q4/${YEAR}`; if (MODE() === 'thang') return m > 1 ? `T${m - 1}/${y}` : `T12/${y - 1}`; const q = Math.ceil(m / 3); return q > 1 ? `Q${q - 1}/${y}` : `Q4/${y - 1}`; }

  /* ================= CÁC TRANG ================= */
  function vatTable(by) {
    const R = L.vat(ST, YEAR, by), K = vatCols(by), hid = by === 'quy' && MODE() === 'thang', note = by === 'thang' && MODE() === 'quy' ? '<p class="sub">Đơn vị đang khai theo quý, nên bảng tháng chỉ để tham khảo. Số chính thức xem ở bảng quý.</p>' : by === 'quy' && MODE() === 'thang' ? '<p class="sub">Công ty khai theo tháng, mỗi quý là cộng của 3 tháng.</p>' : '';
    const warn = hid ? '' : R.filter(r => r.gap.length || r.mo).map(r => `<div class="note warn">${r.gap.length ? `<b>${r.q} là số tạm tính</b>: chưa có dữ liệu ${r.gap.length > 2 ? r.gap[0] + ' đến ' + r.gap[r.gap.length - 1] : r.gap.join(', ')}, nên khấu trừ kỳ trước ${vnd(r.dau)} có thể chưa đúng.` : `<b>${r.q} chưa có số khấu trừ kỳ trước chuyển sang</b>, đang tính là 0.`} Nhập tờ khai các kỳ trước, hoặc ghi chỉ tiêu [22] ở mục Tờ khai.</div>`).join('');
    return `<div class="card"><h2>VAT theo ${by === 'thang' ? 'tháng' : 'quý'}</h2>${note}${warn}<div class="tw"><table><thead><tr>${K.map(c => `<th class="${c.t ? 'n' : ''}">${c.l}</th>`).join('')}</tr></thead><tbody>${R.map(r => `<tr class="${r.ra || r.vao || r.nop || r.dau ? '' : 'dim'}">${K.map(c => c.t ? `<td class="n">${['phai', 'con'].includes(c.k) && r[c.k] ? `<b>${vnd(r[c.k])}</b>` : vnd(r[c.k])}</td>` : c.k === 'q' ? `<td><b>${r.q}</b></td>` : `<td class="nw">${r[c.k] ? `<span class="chip ${r[c.k] === 'Tờ khai' ? 'ok' : ''}">${r[c.k]}</span>` : ''}</td>`).join('')}</tr>`).join('')}<tr class="sum">${K.map(c => c.k === 'q' ? '<td>Cả năm</td>' : !c.t ? '<td></td>' : c.nosum ? '<td></td>' : `<td class="n">${vnd(L.sum(R, r => r[c.k]))}</td>`).join('')}</tr></tbody></table></div></div>`;
  }
  let KY = 'nam'; // kỳ đang xem ở trang Các công ty
  function coRows(ky) {
    return ALL.cos.map(c => {
      const by = ky === 'nam' ? modeOf(c) : ky[0] === 'T' ? 'thang' : 'quy', A = L.vat(c, YEAR, by), P = ky === 'nam' ? A : [A[+ky.slice(1) - 1]], T = k => L.sum(P, x => x[k]), fit = by === modeOf(c) || by === 'quy';
      return { id: c.id, name: c.cfg.name, mst: c.cfg.mst, mode: modeOf(c) === 'thang' ? 'Tháng' : 'Quý', ds: T('ds'), ra: T('ra'), vao: T('vao'), dau: P[0].dau, phai: T('phai'), chuyen: P[P.length - 1].chuyen, nop: fit ? T('nop') : null, con: fit ? T('con') : null, tam: P.some(x => x.gap.length || x.mo) };
    });
  }
  const coMatrix = () => ALL.cos.map(c => { const m = Array(12).fill(0), o = { id: c.id, name: c.cfg.name }; L.vat(c, YEAR, modeOf(c)).forEach(x => { m[L.kyMonth(x.q) - 1] += x.phai; }); m.forEach((v, i) => o['m' + i] = v); o.tong = m.reduce((a, b) => a + b, 0); return o; });
  const coCols = [{ k: 'name', l: 'Công ty' }, { k: 'mst', l: 'Mã số thuế' }, { k: 'mode', l: 'Khai theo' }, ...['ds|Doanh số chưa thuế', 'ra|VAT đầu ra', 'vao|VAT đầu vào', 'dau|Khấu trừ kỳ trước', 'phai|Phải nộp', 'chuyen|Chuyển kỳ sau', 'nop|Đã nộp', 'con|Còn lại'].map(x => ({ k: x.split('|')[0], l: x.split('|')[1], t: 'num' }))];
  const mCols = [{ k: 'name', l: 'Công ty' }, ...Array.from({ length: 12 }, (_, i) => ({ k: 'm' + i, l: 'T' + (i + 1), t: 'num' })), { k: 'tong', l: 'Cả năm', t: 'num' }];
  const coTable = (K, A) => `<div class="tw"><table><thead><tr>${K.map(c => `<th class="${c.t ? 'n' : ''}">${c.l}</th>`).join('')}</tr></thead><tbody>${A.map(r => `<tr>${K.map(c => c.k === 'name' ? `<td class="txt"><button class="lk" data-co="${esc(r.id)}">${esc(r.name)}</button></td>` : c.t ? `<td class="n">${r[c.k] == null ? '–' : ['phai', 'con', 'tong'].includes(c.k) ? `<b>${vnd(r[c.k])}</b>` : vnd(r[c.k])}</td>` : `<td class="nw">${esc(r[c.k])}</td>`).join('')}</tr>`).join('')}<tr class="sum">${K.map((c, i) => !i ? `<td>${A.length} công ty</td>` : c.t ? `<td class="n">${vnd(L.sum(A, r => r[c.k]))}</td>` : '<td></td>').join('')}</tr></tbody></table></div>`;
  const V = {
    cty() {
      const A = coRows(KY), per = KY === 'nam' ? 'cả năm ' + YEAR : (KY[0] === 'T' ? 'tháng ' : 'quý ') + KY.slice(1) + '/' + YEAR, T = k => L.sum(A, r => r[k]);
      main.innerHTML = head('Các công ty', 'Thuế của từng công ty, mỗi công ty tính riêng và không bù trừ cho nhau. Bấm tên công ty để mở sổ.', '<button class="btn sec" id="cx">Tải Excel tổng hợp</button><button class="btn" id="ca">Thêm công ty</button>') + `
        <div class="card"><div class="row" style="margin:0 0 12px"><h2 style="margin:0">VAT ${per}</h2><select id="ck" aria-label="Kỳ xem"><option value="nam">Cả năm ${YEAR}</option>${Array.from({ length: 12 }, (_, i) => 'T' + (i + 1)).concat(['Q1', 'Q2', 'Q3', 'Q4']).map(k => `<option value="${k}" ${k === KY ? 'selected' : ''}>${k[0] === 'T' ? 'Tháng' : 'Quý'} ${k.slice(1)}</option>`).join('')}</select></div>${coTable(coCols, A)}${A.some(r => r.con == null) ? '<p class="sub" style="margin:10px 0 0">Dấu – là công ty khai theo kỳ khác với kỳ đang xem, nên số phải nộp chỉ để tham khảo.</p>' : ''}${A.some(r => r.tam) ? `<div class="note warn">Số tạm tính vì thiếu số khấu trừ kỳ trước: ${esc(A.filter(r => r.tam).map(r => r.name).join(', '))}. Mở công ty để xem chi tiết.</div>` : ''}</div>
        <div class="card"><h2>Phải nộp theo tháng</h2>${ALL.cos.some(c => modeOf(c) === 'quy') ? '<p class="sub">Công ty khai theo quý được ghi vào tháng cuối quý.</p>' : ''}${coTable(mCols, coMatrix())}</div>`;
      $('#ck').onchange = e => { KY = e.target.value; V.cty(); };
      $$('[data-co]').forEach(b => b.onclick = () => { pick(b.dataset.co); save(); go('home'); });
      $('#ca').onclick = async () => { const c = newCo(); c.cfg.name = 'Công ty mới'; ALL.cos.push(c); pick(c.id); await commit('Cài đặt', 'Thêm công ty'); go('cai'); toast('Nhập tên và mã số thuế rồi bấm Lưu', 'ok'); };
      $('#cx').onclick = () => { const wb = XLSX.utils.book_new(); sheet(wb, 'VAT ' + (KY === 'nam' ? 'cả năm' : KY), coCols, coRows(KY)); sheet(wb, 'Phải nộp theo tháng', mCols, coMatrix()); XLSX.writeFile(wb, `Tổng hợp thuế các công ty ${KY === 'nam' ? '' : KY + ' '}${YEAR}.xlsx`); };
    },
    home() {
      const Q = L.vat(ST, YEAR, MODE()), T = k => L.sum(Q, q => q[k]), con = T('con'), end = Q[Q.length - 1].chuyen, has = ST.ban.length + ST.mua.length > 0, old = !ALL.lastBackup || (Date.parse(today()) - Date.parse(ALL.lastBackup)) / 864e5 >= 7;
      const X = LOAI.map(l => [l, L.sum(ROWS.thue().filter(t => t.loai === l), t => t.amt)]).filter(x => x[1]), td = [];
      if (!has) td.push(['cai', 'Nhập tên đơn vị và chọn kỳ khai thuế', 'Theo quý hoặc theo tháng'], ['nhap', 'Nhập bảng kê bán ra, mua vào', 'Kéo thả file Excel vào web']);
      Q.filter(q => q.con > 0 && q.q !== Q[Q.length - 1].q || q.con > 0 && YEAR < +today().slice(0, 4)).forEach(q => { const m = L.kyMonth(q.q), now = +today().slice(0, 4) * 12 + +today().slice(5, 7); if (YEAR * 12 + m < now) td.push(['thue', `${q.q} còn ${vnd(q.con)} chưa ghi nộp`, 'Bấm để ghi khoản đã nộp']); });
      if (has && old) td.push(['cai', 'Nên sao lưu dữ liệu', 'Dữ liệu chỉ nằm trong trình duyệt này']);
      main.innerHTML = head('Tổng quan ' + YEAR, `${esc(ST.cfg.name)}, khai thuế theo ${MODE() === 'thang' ? 'tháng' : 'quý'}`) + `<div class="kpis">
        <div class="kpi k1"><div class="l">${con < 0 ? 'VAT đã nộp thừa' : 'VAT còn phải nộp'}</div><div class="v">${vnd(Math.abs(con))}</div><div class="s">phải nộp ${vnd(T('phai'))}</div></div>
        <div class="kpi"><div class="l">VAT đầu ra</div><div class="v">${vnd(T('ra'))}</div><div class="s">${vnd(ROWS.ban().filter(x => x.kt !== 'Không').length)} hóa đơn kê khai</div></div>
        <div class="kpi"><div class="l">VAT đầu vào</div><div class="v">${vnd(T('vao'))}</div><div class="s">${vnd(ROWS.mua().filter(x => x.kt !== 'Không').length)} hóa đơn kê khai</div></div>
        <div class="kpi"><div class="l">VAT đã nộp</div><div class="v">${vnd(T('nop'))}</div><div class="s">${end ? 'còn khấu trừ chuyển sau ' + vnd(end) : 'loại thuế GTGT'}</div></div></div>
        ${vatTable('quy')}${vatTable('thang')}
        <div class="cols"><div class="card"><h2>Thuế đã nộp theo loại</h2>${X.length ? `<div class="tw"><table><tbody>${X.map(x => `<tr><td>${x[0]}</td><td class="n">${vnd(x[1])}</td></tr>`).join('')}<tr class="sum"><td>Cộng</td><td class="n">${vnd(L.sum(X, x => x[1]))}</td></tr></tbody></table></div>` : '<div class="empty">Chưa ghi khoản nào trong năm.</div>'}</div>
        <div class="card"><h2>Việc cần làm</h2>${td.map(t => `<button class="todo" data-go="${t[0]}"><b>${t[1]}</b><span>${t[2]}</span></button>`).join('') || '<div class="empty">Không có việc nào đang chờ.</div>'}${ALL.cos.some(hasData) ? '' : '<div class="row"><button class="btn sec" id="demo">Nạp dữ liệu mẫu để xem thử</button></div>'}</div></div>`;
      $$('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go)); if ($('#demo')) $('#demo').onclick = demo;
    },
    nhap() {
      main.innerHTML = head('Nhập file', 'Dùng được file tải từ trang hóa đơn điện tử và file tờ khai 01/GTGT kèm bảng kê xuất từ MISA. Một file có cả bán và mua cũng được. Nếu có cột PHÂN LOẠI, web theo đó để biết dòng nào kê khai.', '<button class="btn sec" id="tpl">Tải file mẫu</button>') +
        `<div class="card"><label class="drop" id="drop"><b>Kéo thả hoặc bấm để chọn file</b>.xlsx, .xls, .csv, chọn nhiều file cùng lúc được<input type="file" id="fi" multiple accept=".xlsx,.xls,.csv"></label></div><div id="fl"></div><div id="fd"></div>`;
      const d = $('#drop');['dragenter', 'dragover'].forEach(e => d.addEventListener(e, ev => { ev.preventDefault(); d.classList.add('hover'); }));['dragleave', 'drop'].forEach(e => d.addEventListener(e, ev => { ev.preventDefault(); d.classList.remove('hover'); }));
      d.addEventListener('drop', ev => addFiles(ev.dataTransfer.files)); $('#fi').onchange = async e => { await addFiles(e.target.files); e.target.value = ''; }; $('#tpl').onclick = template; drawFiles(); drawDone();
    },
    ban() { page('Bán ra', 'Chọn "Không" ở cột Kê khai cho hóa đơn không tính vào kỳ. Hóa đơn mình xuất khi trả lại hàng đã mua thì chọn "Trả lại": web trừ vào VAT mua vào. Đổi tháng kê khai nếu khai vào kỳ khác ngày hóa đơn.'); table($('#tb'), { name: 'ban', title: 'Bán ra', coll: 'ban', rows: desc(ROWS.ban), cols: C.ban, del: 1, empty: 'Chưa có hóa đơn bán ra. Vào Nhập file để thêm.' }); },
    mua() { page('Mua vào', 'Chọn "Không" ở cột Kê khai cho hóa đơn không khấu trừ. Hóa đơn bên mua xuất khi trả lại hàng mình đã bán thì chọn "Trả lại": web trừ vào VAT bán ra. Đổi tháng kê khai nếu khai vào kỳ khác.'); table($('#tb'), { name: 'mua', title: 'Mua vào', coll: 'mua', rows: desc(ROWS.mua), cols: C.mua, del: 1, empty: 'Chưa có hóa đơn mua vào. Vào Nhập file để thêm.' }); },
    thue() { page('Thuế đã nộp', 'Bấm Thêm dòng rồi điền ngày, kỳ và số tiền. Loại GTGT được trừ vào VAT phải nộp của kỳ tương ứng.'); table($('#tb'), { name: 'thue', title: 'Thuế đã nộp', coll: 'thue', rows: desc(ROWS.thue), cols: C.thue, del: 1, add: () => { const p = lastPeriod(); return { date: today(), q: L.kyYear(p) === YEAR ? p : MODE() === 'thang' ? `T1/${YEAR}` : `Q1/${YEAR}`, loai: 'GTGT', amt: '', ref: '', note: '' }; } }); },
    tk() {
      page('Tờ khai', 'Số trên tờ khai 01/GTGT được dùng thay cho số tính từ hóa đơn của kỳ đó. Hai cột cuối cho biết hóa đơn đã nhập lệch bao nhiêu so với tờ khai.'); const D = ST.cfg.dau, A = [...ST.tk].sort((a, b) => L.kyYear(a.q) - L.kyYear(b.q) || L.kyMonth(a.q) - L.kyMonth(b.q));
      const lech = A.flatMap(a => A.filter(b => b.q === L.nextKy(a.q) && Math.abs(a.c['43'] - b.c['22']) > 1).map(b => `${b.q}: [22] là ${vnd(b.c['22'])}, khác [43] của ${a.q} là ${vnd(a.c['43'])}`));
      $('#tb').insertAdjacentHTML('beforebegin', lech.length ? `<div class="note err">Số chuyển kỳ không khớp. ${lech.join('. ')}.</div>` : '');
      $('#tb').insertAdjacentHTML('afterend', `<div class="card"><h2>Ghi số khấu trừ kỳ trước chuyển sang [22]</h2><p class="sub">Dùng khi chưa có file tờ khai của các kỳ trước.</p><div class="row" style="margin:0"><select id="dk" aria-label="Kỳ">${(MODE() === 'thang' ? Array.from({ length: 12 }, (_, i) => `T${i + 1}/${YEAR}`) : [1, 2, 3, 4].map(i => `Q${i}/${YEAR}`)).map(q => `<option>${q}</option>`).join('')}</select><input id="dv" inputmode="numeric" placeholder="Số tiền" aria-label="Số tiền"><button class="btn" id="dg">Ghi</button></div>${Object.keys(D).length ? `<div class="row">${Object.keys(D).map(q => `<span class="chip l">${esc(q)}: ${vnd(D[q])}</span><button class="btn sm sec del" data-dx="${esc(q)}">Xóa</button>`).join('')}</div>` : ''}</div>`);
      table($('#tb'), { name: 'tk', title: 'Tờ khai', coll: 'tk', rows: ROWS.tk, cols: C.tk, del: 1, empty: 'Chưa có tờ khai. Vào Nhập file và chọn file tờ khai 01/GTGT (.xlsx).' });
      $('#dg').onclick = async () => { const t = $('#dv').value.trim(); if (!t) return toast('Nhập số tiền (ghi 0 nếu không còn khấu trừ).', 'err'); const q = $('#dk').value; D[q] = Math.abs(L.num(t)); await commit('Tờ khai', `Khấu trừ kỳ trước của ${q}: ${vnd(D[q])}`); toast('Đã ghi', 'ok'); V.tk(); };
      $$('[data-dx]').forEach(b => b.onclick = async () => { const q = b.dataset.dx; delete D[q]; await commit('Tờ khai', 'Xóa số khấu trừ kỳ trước của ' + q); V.tk(); });
    },
    log() { page('Nhật ký', 'Các thay đổi thực hiện trên trình duyệt này, giữ 3.000 dòng gần nhất.'); table($('#tb'), { name: 'log', title: 'Nhật ký', coll: 'log', rows: ROWS.log, cols: C.log }); },
    cai() {
      const c = ST.cfg;
      main.innerHTML = head('Cài đặt', 'Cài đặt và dữ liệu chỉ lưu trong trình duyệt này, không nằm trong mã nguồn trên GitHub.') + `
        <div class="card"><h2>Công ty đang xem</h2><div class="grid"><label>Tên đơn vị<input id="cn" value="${esc(c.name)}"></label><label>Mã số thuế<input id="ct" value="${esc(c.mst)}"></label><label>Tên viết tắt (đầu tên file)<input id="cc" value="${esc(c.code || '')}"></label><label>Khai thuế GTGT theo<select id="cm"><option value="quy" ${MODE() === 'quy' ? 'selected' : ''}>Quý</option><option value="thang" ${MODE() === 'thang' ? 'selected' : ''}>Tháng</option></select></label><label>VAT còn được khấu trừ đầu năm ${YEAR}<input id="co" inputmode="numeric" value="${vnd(c.openVat[YEAR])}"></label></div><div class="row"><button class="btn" id="cs">Lưu cài đặt</button>${ALL.cos.length > 1 ? '<button class="btn sec del" id="cd">Xóa công ty này</button>' : ''}</div></div>
        <div class="card"><h2>Sao lưu và khôi phục</h2><p class="sub">Xóa dữ liệu duyệt web sẽ mất sổ. Hãy sao lưu thường xuyên, file sao lưu gồm mọi công ty. Muốn chuyển sang máy khác thì khôi phục file này trên máy đó.</p><div class="row"><button class="btn sec" id="b1">Sao lưu dữ liệu</button><label class="btn sec">Khôi phục từ file<input type="file" class="hide" id="b2" accept=".json"></label><button class="btn sec del" id="b3">Xóa toàn bộ dữ liệu</button></div></div>`;
      if ($('#cd')) $('#cd').onclick = async () => { if (!confirm(`Xóa công ty "${c.name}" và toàn bộ hóa đơn, thuế đã nộp của công ty này?`)) return; ALL.cos = ALL.cos.filter(x => x !== ST); pick(ALL.cos[0].id); await commit('Cài đặt', 'Xóa công ty ' + c.name); toast('Đã xóa công ty', 'ok'); go('cty'); };
      $('#cs').onclick = async () => { const mst = $('#ct').value.trim(), dup = mst && ALL.cos.find(x => x !== ST && x.cfg.mst === mst); if (dup) return toast('Mã số thuế này đã có ở ' + dup.cfg.name, 'err'); c.name = $('#cn').value.trim() || 'Đơn vị'; c.mst = $('#ct').value.trim(); c.code = $('#cc').value.trim().toUpperCase(); c.mode = $('#cm').value; c.openVat[YEAR] = Math.abs(L.num($('#co').value)); await commit('Cài đặt', `Lưu cài đặt: khai theo ${c.mode === 'thang' ? 'tháng' : 'quý'}, khấu trừ đầu năm ${YEAR} ${vnd(c.openVat[YEAR])}`); toast('Đã lưu cài đặt', 'ok'); V.cai(); };
      $('#b1').onclick = backup;
      $('#b2').onchange = async e => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return; let o; try { o = JSON.parse(await f.text()); } catch (er) { return toast('File không đọc được.', 'err'); }
        const good = c => c && c.cfg && ['ban', 'mua', 'thue', 'log'].every(k => Array.isArray(c[k])) && ['ban', 'mua'].every(k => c[k].every(x => x && /^\d{4}-\d\d-\d\d$/.test(x.date)));
        if (!o || o.app !== 'thue' || !(o.v === 1 && good(o) || o.v === 2 && Array.isArray(o.cos) && o.cos.length && o.cos.every(good))) return toast('Đây không phải file sao lưu của web này.', 'err');
        if (o.v === 1) { // bản sao lưu cũ chỉ có 1 công ty: thay đúng công ty đó, không đụng công ty khác
          const n = norm(o).cos[0], i = ALL.cos.findIndex(x => n.cfg.mst ? x.cfg.mst === n.cfg.mst : !hasData(x) && !x.cfg.mst);
          if (!confirm(i >= 0 && hasData(ALL.cos[i]) ? `Thay dữ liệu của "${ALL.cos[i].cfg.name}" bằng bản sao lưu?` : `Thêm "${n.cfg.name}" từ bản sao lưu?`)) return;
          n.id = i >= 0 ? ALL.cos[i].id : uid(); if (i >= 0) ALL.cos[i] = n; else { const b = ALL.cos.findIndex(x => !hasData(x) && !x.cfg.mst); if (b >= 0) ALL.cos[b] = n; else ALL.cos.push(n); } pick(n.id);
        } else { if (!confirm(`Thay toàn bộ dữ liệu hiện tại bằng bản sao lưu gồm ${o.cos.length} công ty?`)) return; ALL = norm(o); pick(ALL.cur); }
        await commit('Cài đặt', 'Khôi phục từ ' + f.name); toast('Đã khôi phục', 'ok'); go('cty');
      };
      $('#b3').onclick = async () => { if (!confirm('Xóa toàn bộ dữ liệu của mọi công ty trong trình duyệt này? Không lấy lại được nếu chưa sao lưu.')) return; ALL = norm(L.empty()); pick(); FILES = []; await commit(); go('home'); };
    }
  };
  function page(t, p) { main.innerHTML = head(t + (VIEW === 'log' ? '' : ' ' + YEAR), p) + '<div id="tb"></div>'; }

  /* ================= NHẬP FILE ================= */
  async function readRows(f) {
    const buf = await f.arrayBuffer(), csv = /\.csv$/i.test(f.name);
    const wb = csv ? XLSX.read(new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, ''), { type: 'string', raw: true }) : XLSX.read(buf, { type: 'array' });
    const all = wb.SheetNames.map(n => { const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: true }); return { sheet: n, rows, d: L.detect(rows, { own: ALL.cos.map(c => c.cfg.mst).filter(Boolean), sheet: n + ' ' + f.name }) }; }).filter(x => x.rows.length);
    const tk = all.map(x => L.parseTk(x.rows)).find(Boolean); if (tk) all.forEach(x => x.d.ky = tk.q);
    const ok = all.filter(x => x.d.ok && (!tk || L.parse(x.d.kind, x.rows, x.d).length)); if (tk) return [{ sheet: 'Tờ khai ' + tk.q, rows: [], d: { kind: 'tk', ok: true }, tk }, ...ok];
    return ok.length ? ok : all.sort((a, b) => b.d.s - a.d.s).slice(0, 1); // mỗi sheet nhận ra được là một bảng riêng
  }
  async function addFiles(list) {
    for (const f of [...list]) { if (f.size > 1e6) { toast('Đang đọc ' + f.name + '…'); await new Promise(r => setTimeout(r, 60)); } try { const A = await readRows(f); if (!A.length) throw new Error('file trống'); const g = uid(); A.forEach(r => { const x = { id: uid(), g, file: f.name, tk: r.tk, mk: (A[0].tk || {}),  name: f.name + (A.length > 1 ? ' › ' + r.sheet : ''), rows: r.rows, d: r.d, off: new Set() }; x.gs = L.guessCo(f.name, r.rows.length ? r.rows : (A[1] || A[0]).rows); x.auto = x.d.kind; preset(x); FILES.push(x); }); } catch (e) { toast('Không đọc được "' + f.name + '": ' + (e.message || e), 'err'); } }
    drawFiles();
  }
  function preset(x) { x.off = new Set(); if (x.d.ok && !x.tk) L.parse(x.d.kind, x.rows, x.d).forEach((r, i) => { if (r.kt === 'Không') x.off.add(i); }); }
  /** công ty sẽ nhận file: chọn tay › theo MST trong file › công ty trống › null = tạo mới */
  function target(x) {
    if (x.co && coOf(x.co)) return coOf(x.co);
    const own = x.d.ok && !x.tk && L.ownOf(x.rows, x.d);
    const byGs = g => g && ALL.cos.find(c => g.code ? c.cfg.code === g.code : L.nk(c.cfg.name) === L.nk(g.name));
    if (!own && x.gs && !x.tk) return byGs(x.gs) || (ALL.cos.length === 1 && !hasData(ST) && !ST.cfg.code ? ST : null);
    if (!own) { // tờ khai không ghi MST: đoán theo số chuyển kỳ [43] → [22] khớp nhau
      const m = x.mk.c && ALL.cos.find(c => c.tk.some(t => t.q === x.mk.q ? t.c['22'] === x.mk.c['22'] && t.c['35'] === x.mk.c['35'] : L.nextKy(t.q) === x.mk.q ? t.c['43'] > 0 && t.c['43'] === x.mk.c['22'] : L.nextKy(x.mk.q) === t.q && x.mk.c['43'] > 0 && x.mk.c['43'] === t.c['22'])); return m || ST;
    }
    if (!x.co && ALL.cos.length === 1 && !ST.cfg.mst) return ST;
    return ALL.cos.find(c => c.cfg.mst === own.mst) || (!x.co && ALL.cos.find(c => !c.cfg.mst && !hasData(c))) || null;
  }
  function analyse(x) { const k = x.d.kind, c = target(x);
    if (!x.memo || x.memo.d !== x.d || x.memo.m !== JSON.stringify(x.d.map)) x.memo = { d: x.d, m: JSON.stringify(x.d.map), A: L.parse(k, x.rows, x.d) }; // file lớn: chỉ đọc lại khi đổi cột
    const Q = new Set(x.memo.A.map(L.ky)), other = c ? c[k].filter(r => r.lo !== x.g) : []; // các sheet của cùng một file không tính là trùng nhau
    x.Q = Q; x.over = [...new Set(other.filter(r => Q.has(L.ky(r))).map(L.ky))]; const dup = L.dupCheck(k, x.rep ? other.filter(r => !Q.has(L.ky(r))) : other);
    return x.memo.A.map((r, i) => Object.assign({}, r, { i, dup: dup(r) })); }
  const coSelect = (x, to, own) => { const gs = !own && !x.tk && x.gs, fresh = gs && !ALL.cos.some(c => gs.code ? c.cfg.code === gs.code : L.nk(c.cfg.name) === L.nk(gs.name)); return `<label>Công ty <select class="co">${ALL.cos.map(c => `<option value="${esc(c.id)}" ${c === to ? 'selected' : ''}>${esc(c.cfg.name === 'Đơn vị mới' && own && c === to ? own.name : c.cfg.name)}</option>`).join('')}${own && !ALL.cos.some(c => c.cfg.mst === own.mst) ? `<option value="new" ${to ? '' : 'selected'}>Tạo mới: ${esc(own.name)}</option>` : ''}${fresh ? `<option value="new" ${to ? '' : 'selected'}>Tạo mới: ${esc(gs.name)}</option>` : ''}</select></label>`; };
  const okKind = A => { const bad = A.filter(x => !x.tk && x.ready && !x.d.unsure && x.auto !== x.d.kind); return !bad.length || confirm(`${bad.map(x => x.name).join(', ')}: file là bảng kê ${L.KIND[bad[0].auto].toLowerCase()} nhưng đang chọn ${L.KIND[bad[0].d.kind]}. Vẫn ghi?`); };
  function drawFiles() {
    const box = $('#fl'); if (!box) return;
    box.innerHTML = (FILES.length > 1 ? '<div class="row" style="margin:0 0 14px"><button class="btn" id="all">Ghi tất cả file</button></div>' : '') + FILES.map(x => {
      if (x.tk) { const to = target(x), c = x.tk.c, cu = to.tk.find(t => t.q === x.tk.q); x.ready = true;
        return `<div class="card" data-f="${x.id}"><h2>${esc(x.name)}</h2><div class="row" style="margin-top:0">${coSelect(x, to, null)}<span class="chip l">Tờ khai 01/GTGT ${x.tk.q}</span></div>${ALL.cos.length > 1 ? '<div class="note warn">Tờ khai không ghi mã số thuế. Kiểm tra ô Công ty trước khi ghi.</div>' : ''}${cu ? '<div class="note">Đã có tờ khai kỳ này. Khi ghi sẽ thay bằng file này.</div>' : ''}
          <div class="tw"><table><thead><tr>${[['22', 'Khấu trừ kỳ trước [22]'], ['25', 'VAT mua được khấu trừ [25]'], ['35', 'VAT bán ra [35]'], ['40', 'Phải nộp [40]'], ['43', 'Chuyển kỳ sau [43]']].map(k => `<th class="n">${k[1]}</th>`).join('')}</tr></thead><tbody><tr>${['22', '25', '35', '40', '43'].map(k => `<td class="n"><b>${vnd(c[k])}</b></td>`).join('')}</tr></tbody></table></div><div class="row"><button class="btn wr">Ghi tờ khai</button><button class="btn sec rmf">Bỏ file này</button></div></div>`; }
      const k = x.d.kind, own = x.d.ok && L.ownOf(x.rows, x.d), to = target(x), H = L.headerOf(x.rows, x.d), R = x.d.ok ? analyse(x) : [], N = R.filter(r => !r.dup), W = N.filter(r => !x.off.has(r.i)), off = N.length - W.length; x.ready = N.length > 0;
      const cols = [['date', 'Ngày'], ['no', 'Số HĐ'], ['party', k === 'ban' ? 'Người mua' : 'Người bán'], ['item', 'Nội dung'], ['val', 'Chưa thuế', 1], ['rate', 'Thuế suất'], ['vat', 'VAT', 1], ['pl', 'Phân loại'], ['status', 'Trạng thái']];
      return `<div class="card" data-f="${x.id}"><h2>${esc(x.name)}</h2><div class="row" style="margin-top:0"><label>Loại file <select class="kd">${Object.keys(L.KIND).map(q => `<option value="${q}" ${q === k ? 'selected' : ''}>${L.KIND[q]}</option>`).join('')}</select></label>
        ${coSelect(x, to, own)}
        <span class="chip">${R.length} ${k === 'ban' ? 'hóa đơn' : 'dòng'}</span><span class="chip">${R.length - N.length} đã có</span><span class="chip ok">${N.length} mới</span><span class="chip l">Kê khai: ${W.length} dòng, chưa thuế ${vnd(L.sum(W, r => r.val))}, VAT ${vnd(L.sum(W, r => r.vat))}</span></div>
        ${!to && own ? `<div class="note">Chưa có công ty với mã số thuế ${esc(own.mst)}. Khi ghi, web sẽ tạo công ty này.</div>` : !to && x.gs ? `<div class="note">Chưa có "${esc(x.gs.name)}". Khi ghi, web sẽ tạo đơn vị này. Muốn ghi vào đơn vị có sẵn thì đổi ô Công ty.</div>` : own && to.cfg.mst && to.cfg.mst !== own.mst ? `<div class="note err">File này là của ${esc(own.name)} (${esc(own.mst)}), khác với công ty đang chọn.</div>` : x.d.ok && !own && !x.gs && ALL.cos.length > 1 ? '<div class="note warn">File không cho biết là của công ty nào. Kiểm tra ô Công ty trước khi ghi.</div>' : ''}${!x.d.unsure && x.auto !== k ? `<div class="note err"><b>Cột trong file là của bảng kê ${L.KIND[x.auto].toLowerCase()}</b>, nhưng bạn đang chọn ${L.KIND[k]}. Nếu ghi, VAT sẽ bị tính ngược.</div>` : ''}${x.d.unsure ? '<div class="note warn">File chỉ có một người bán và một người mua nên web không chắc đây là bán ra hay mua vào. Kiểm tra ô Loại file và Công ty.</div>' : ''}${(x.over || []).length ? `<div class="note"><label><input type="checkbox" class="rep" ${x.rep ? 'checked' : ''}> Sổ đã có hóa đơn ${L.KIND[k].toLowerCase()} ${x.over.length > 2 ? 'của ' + x.over.length + ' tháng' : x.over.join(', ')} từ file khác. Tick ô này để <b>thay toàn bộ hóa đơn các tháng đó</b> bằng file này. Không tick thì chỉ thêm hóa đơn chưa có.</label></div>` : ''}${!x.d.ok ? '<div class="note err">Chưa nhận ra đủ cột. Mở "Chọn cột" bên dưới và chỉ cột tương ứng.</div>' : !R.length ? '<div class="note warn">Không có dòng nào có đủ ngày và số hóa đơn. Kiểm tra lại dòng tiêu đề và cột.</div>' : ''}${off ? `<div class="note warn"><b>${off} dòng không kê khai</b>, VAT ${vnd(L.sum(N.filter(r => x.off.has(r.i)), r => r.vat))}: ${esc(Object.entries(N.filter(r => x.off.has(r.i)).reduce((m, r) => { const w = r.kt === 'Không' ? r.why : 'bỏ chọn tay'; m[w] = (m[w] || 0) + 1; return m; }, {})).map(e => e[0] + ' (' + e[1] + ')').join(', '))}. Vẫn lưu vào sổ nhưng không tính thuế. Tick lại nếu cần kê khai.</div>` : ''}${W.some(r => /^Kiểm tra/.test(r.why)) ? `<div class="note">${W.filter(r => /^Kiểm tra/.test(r.why)).length} hóa đơn thay thế hoặc điều chỉnh đang được kê khai. Kiểm tra xem có thuộc kỳ này không.</div>` : ''}
        <details ${x.d.ok ? '' : 'open'}><summary>Chọn cột</summary><div class="grid"><label>Dòng tiêu đề<input type="number" class="hr" min="1" value="${x.d.hdr + 1}"></label>${L.FIELDS[k].map(f => `<label>${f.l}${f.req ? ' *' : ''}<select class="mp" data-k="${f.k}"><option value="-1">(không có)</option>${H.map((h, j) => h == null || h === '' ? '' : `<option value="${j}" ${x.d.map[f.k] === j ? 'selected' : ''}>${esc(String(h).slice(0, 50))}</option>`).join('')}</select></label>`).join('')}</div></details>
        ${N.length ? `<div class="tw" style="max-height:380px"><table><thead><tr><th>Kê khai</th>${cols.map(c => `<th class="${c[2] ? 'n' : ''}">${c[1]}</th>`).join('')}</tr></thead><tbody>${[...N].sort((a, b) => x.off.has(b.i) - x.off.has(a.i) || /^Kiểm tra/.test(b.why) - /^Kiểm tra/.test(a.why) || !!b.pl - !!a.pl || a.i - b.i).slice(0, 200).map(r => `<tr class="${x.off.has(r.i) ? 'dim' : ''}"><td><input type="checkbox" class="ck" data-i="${r.i}" ${x.off.has(r.i) ? '' : 'checked'} aria-label="Kê khai dòng này"></td>${cols.map(c => c[2] ? `<td class="n">${vnd(r[c[0]])}</td>` : `<td class="${['item', 'party'].includes(c[0]) ? 'txt' : 'nw'}">${esc(c[0] === 'date' ? dmy(r.date) : r[c[0]])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${N.length > 200 ? `<p class="muted">Đang hiện 200/${N.length} dòng mới, dòng cần xem ở trên cùng. Khi ghi sẽ ghi đủ.</p>` : ''}` : ''}
        <div class="row"><button class="btn wr" ${x.ready ? '' : 'disabled'}>Ghi ${N.length} dòng</button><button class="btn sec rmf">Bỏ file này</button></div></div>`;
    }).join('');
    if ($('#all')) $('#all').onclick = async () => { if (!okKind(FILES)) return; for (const x of FILES.filter(f => f.ready)) await write(x); FILES = FILES.filter(f => !f.d.ok || f.ready && analyse(f).some(r => !r.dup)); drawFiles(); drawDone(); };
    $$('[data-f]').forEach(el => {
      const x = FILES.find(f => f.id === el.dataset.f), q = s => el.querySelector(s);
      if (q('.kd')) q('.kd').onchange = e => { x.d = L.detect(x.rows, { only: e.target.value }); if (x.mk.q) x.d.ky = x.mk.q; preset(x); drawFiles(); };
      q('.co').onchange = e => { FILES.filter(f => f.g === x.g).forEach(f => f.co = e.target.value); drawFiles(); };
      if (q('.rep')) q('.rep').onchange = e => { x.rep = e.target.checked; drawFiles(); };
      if (q('.hr')) q('.hr').onchange = e => { const h = Math.min(x.rows.length, Math.max(1, +e.target.value || 1)) - 1, map = L.mapCols(x.d.kind, x.rows[h] || []); x.d = { kind: x.d.kind, hdr: h, two: false, map, ok: L.okMap(x.d.kind, map), ky: x.mk.q }; preset(x); drawFiles(); };
      el.querySelectorAll('.mp').forEach(s => s.onchange = () => { x.d.map[s.dataset.k] = +s.value; x.d.ok = L.okMap(x.d.kind, x.d.map); preset(x); drawFiles(); });
      el.querySelectorAll('.ck').forEach(c => c.onchange = () => { c.checked ? x.off.delete(+c.dataset.i) : x.off.add(+c.dataset.i); const top = q('.tw').scrollTop; drawFiles(); const n = $(`[data-f="${x.id}"] .tw`); if (n) n.scrollTop = top; });
      q('.wr').onclick = async e => { if (!okKind([x])) return; e.target.disabled = true; await write(x); drawFiles(); drawDone(); }; q('.rmf').onclick = () => { FILES = FILES.filter(f => f !== x); drawFiles(); };
    });
  }
  /** ghi nhận file đã nhập để sau này xóa được cả file */
  function addFile(c, x, kind, n, q) { let f = c.files.find(k => k.id === x.g); if (!f) { f = { id: x.g, name: x.file, at: new Date().toISOString(), parts: [] }; c.files.unshift(f); } f.parts.push({ kind, n, q }); }
  async function write(x) {
    if (x.tk) { const c = target(x), first = !c.tk.length; FILES = FILES.filter(f => f !== x); c.tk = c.tk.filter(t => t.q !== x.tk.q); c.tk.push({ id: uid(), lo: x.g, q: x.tk.q, c: x.tk.c }); if (first) c.cfg.mode = x.tk.q[0] === 'T' ? 'thang' : 'quy'; addFile(c, x, 'tk', 1, x.tk.q); pick(c.id); if (await commit('Tờ khai', `Thêm tờ khai ${x.tk.q} từ ${x.name}`)) toast(`Đã thêm tờ khai ${x.tk.q} vào ${c.cfg.name}`, 'ok'); return; }
    const k = x.d.kind, N = analyse(x).filter(r => !r.dup), own = L.ownOf(x.rows, x.d); let c = target(x); FILES = FILES.filter(f => f !== x); if (!N.length) return;
    if (x.rep && c) c[k] = c[k].filter(r => r.lo === x.g || !x.Q.has(L.ky(r)));
    if (!c) { c = newCo(); ALL.cos.push(c); }
    if (!own && x.gs && !c.cfg.code && !c.cfg.mst) { c.cfg.code = x.gs.code; if (['Đơn vị mới', 'Công ty mới'].includes(c.cfg.name)) c.cfg.name = x.gs.name; if (x.gs.quy && !hasData(c)) c.cfg.mode = 'quy'; }
    if (own && !c.cfg.mst) { c.cfg.mst = own.mst; if (['Đơn vị mới', 'Công ty mới'].includes(c.cfg.name)) c.cfg.name = own.name; }
    pick(c.id);
    const same = r => L.invKey('ban', r) + '|' + (r.kt || 'Có') + '|' + (r.ky || ''), mine = new Map(k === 'ban' ? c.ban.filter(r => r.lo === x.g).map(r => [same(r), r]) : []);
    N.forEach(r => { const o = Object.assign({ id: uid() }, r, { kt: x.off.has(r.i) ? 'Không' : 'Có', lo: x.g }); delete o.i; delete o.dup; delete o.why; const m = k === 'ban' && mine.get(same(o)); if (m) { m.val += o.val; m.vat += o.vat; if (m.rate !== o.rate) m.rate = 'nhiều mức'; } else ST[k].push(o); }); // hóa đơn bị tách ra 2 sheet thì gộp lại
    { const Q = [...new Set(N.map(L.ky))].sort((a, b) => L.kyYear(a) - L.kyYear(b) || L.kyMonth(a) - L.kyMonth(b)); addFile(c, x, k, N.length, Q.length > 2 ? Q[0] + ' đến ' + Q[Q.length - 1] : Q.join(', ')); }
    const W = N.filter(r => !x.off.has(r.i)); if (await commit(L.KIND[k], `Thêm ${N.length} dòng từ ${x.name}, kê khai ${W.length} dòng, VAT ${vnd(L.sum(W, r => r.vat))}`)) toast(`${L.KIND[k]}: đã thêm ${N.length} dòng vào ${c.cfg.name}`, 'ok');
  }

  /** danh sách file đã nhập của công ty đang xem; dữ liệu nhập trước khi có danh sách này được gom theo loại và tháng */
  function drawDone() {
    const box = $('#fd'); if (!box) return; const K = Object.assign({ tk: 'Tờ khai' }, L.KIND), old = {};
    ['ban', 'mua'].forEach(k => ST[k].forEach(x => { if (!x.lo) { const id = 'cu|' + k, o = old[id] = old[id] || { id, name: 'Nhập trước đây: ' + L.KIND[k], at: '', qs: new Set(), parts: [{ kind: k, n: 0, q: '' }] }; o.parts[0].n++; o.qs.add(L.ky(x)); } }));
    const span = Q => { const a = [...Q].sort((m, n) => L.kyYear(m) - L.kyYear(n) || L.kyMonth(m) - L.kyMonth(n)); return a.length > 2 ? a[0] + ' đến ' + a[a.length - 1] : a.join(', '); }; Object.values(old).forEach(o => o.parts[0].q = span(o.qs));
    const cnt = {}; ['ban', 'mua', 'tk'].forEach(k => ST[k].forEach(x => { if (x.lo) { const o = cnt[x.lo] = cnt[x.lo] || {}; (o[k] = o[k] || { kind: k, n: 0, qs: new Set() }).n++; o[k].qs.add(k === 'tk' ? x.q : L.ky(x)); } }));
    const A = [...ST.files.map(f => Object.assign({}, f, { parts: Object.values(cnt[f.id] || {}).map(o => ({ kind: o.kind, n: o.n, q: span(o.qs) })) })), ...Object.values(old)];
    box.innerHTML = `<div class="card"><h2>File đã nhập của ${esc(ST.cfg.name)}</h2>${A.length ? `<p class="sub">Nhập nhầm hoặc có file mới hơn thì xóa file cũ ở đây rồi nhập lại. Xóa file là xóa mọi dòng lấy từ file đó.</p><div class="tw"><table><thead><tr><th>File</th><th>Gồm</th><th>Lúc nhập</th><th></th></tr></thead><tbody>${A.map(f => `<tr><td class="txt"><b>${esc(f.name)}</b></td><td>${f.parts.map(p => `<span class="chip">${K[p.kind]}${p.kind === 'tk' ? '' : ' ' + vnd(p.n) + ' dòng'}, ${esc(p.q)}</span>`).join(' ')}</td><td class="nw">${f.at ? new Date(f.at).toLocaleString('vi-VN') : ''}</td><td><button class="btn sm sec del" data-fx="${esc(f.id)}">Xóa</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Chưa nhập file nào.</div>'}</div>`;
    $$('[data-fx]').forEach(b => b.onclick = async () => {
      const f = A.find(x => x.id === b.dataset.fx), mine = k => x => f.id.startsWith('cu|') ? !x.lo && f.parts[0].kind === k : x.lo === f.id;
      const n = ['ban', 'mua', 'tk'].map(k => ST[k].filter(mine(k)).length), what = [n[0] && vnd(n[0]) + ' hóa đơn bán ra', n[1] && vnd(n[1]) + ' dòng mua vào', n[2] && 'tờ khai'].filter(Boolean).join(', ') || 'mục này khỏi danh sách';
      if (!confirm(`Xóa "${f.name}" của ${ST.cfg.name}?\nSẽ xóa ${what}, kể cả phần bạn đã sửa tay trên các dòng đó.`)) return;
      ['ban', 'mua', 'tk'].forEach(k => { const t = mine(k); ST[k] = ST[k].filter(x => !t(x)); }); ST.files = ST.files.filter(x => x.id !== f.id);
      await commit('Nhập file', `Xóa file ${f.name}: ${what}`); toast('Đã xóa file', 'ok'); drawFiles(); drawDone();
    });
  }

  /* ================= XUẤT EXCEL ================= */
  const safe = s => String(s).replace(/[^\p{L}\p{N} _.-]/gu, ' ').replace(/\s+/g, ' ').trim();
  const writeWb = (wb, n) => XLSX.writeFile(wb, `${safe(n)} - ${safe(ST.cfg.name)} ${YEAR}.xlsx`);
  function sheet(wb, name, cols, rows) {
    const aoa = [cols.map(c => c.l)], N = rows.length;
    const ws = XLSX.utils.aoa_to_sheet(aoa), at = (r, c) => XLSX.utils.encode_cell({ r, c });
    rows.forEach((x, i) => cols.forEach((c, j) => { const v = raw(c, x); if (v == null || v === '') return; ws[at(i + 1, j)] = c.t === 'num' ? { t: 'n', v: +v || 0, z: '#,##0' } : c.t === 'date' && L.ymd(v) ? { t: 'n', v: L.serial(v), z: 'dd/mm/yyyy' } : { t: 's', v: String(v) }; }));
    if (N) { ws[at(N + 1, 0)] = { t: 's', v: 'CỘNG' }; cols.forEach((c, j) => { if (j && c.t === 'num' && !c.nosum) { const l = XLSX.utils.encode_col(j); ws[at(N + 1, j)] = { t: 'n', v: L.sum(rows, x => raw(c, x)), f: `SUM(${l}2:${l}${N + 1})`, z: '#,##0' }; } }); }
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: N ? N + 1 : 0, c: cols.length - 1 } });
    ws['!cols'] = cols.map(c => ({ wch: c.t === 'num' ? 17 : c.t === 'date' ? 12 : Math.min(45, Math.max(c.l.length + 3, ...rows.slice(0, 200).map(x => String(raw(c, x) || '').length + 1))) }));
    if (N) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: N, c: cols.length - 1 } }) };
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  }
  function exportAll() {
    const wb = XLSX.utils.book_new();
    sheet(wb, 'VAT theo quý', vatCols('quy'), L.vat(ST, YEAR, 'quy')); sheet(wb, 'VAT theo tháng', vatCols('thang'), L.vat(ST, YEAR, 'thang'));
    sheet(wb, 'Bán ra', C.ban, ROWS.ban()); sheet(wb, 'Mua vào', C.mua, ROWS.mua()); sheet(wb, 'Thuế đã nộp', C.thue, ROWS.thue()); sheet(wb, 'Tờ khai', C.tk, ROWS.tk()); sheet(wb, 'Nhật ký', C.log, ROWS.log());
    writeWb(wb, 'Theo dõi thuế');
  }
  function template() {
    const wb = XLSX.utils.book_new(), S = (k, h, r) => { const ws = XLSX.utils.aoa_to_sheet([h, r]); ws['!cols'] = h.map(x => ({ wch: x.length + 8 })); XLSX.utils.book_append_sheet(wb, ws, k); };
    S('Bán ra', ['Ký hiệu', 'Số hóa đơn', 'Ngày hóa đơn', 'MST người mua', 'Tên người mua', 'Mặt hàng', 'Tiền chưa thuế', 'Thuế suất', 'Tiền thuế GTGT', 'Trạng thái'], ['1C26TAA', '1', '05/10/2026', '', 'Khách lẻ', 'Dịch vụ', 1000000, '8%', 80000, 'Hóa đơn mới']);
    S('Mua vào', ['Ký hiệu', 'Số hóa đơn', 'Ngày hóa đơn', 'MST người bán', 'Tên người bán', 'Mặt hàng', 'Tiền chưa thuế', 'Thuế suất', 'Tiền thuế GTGT'], ['1C26TBB', '15', '07/10/2026', '0000000000', 'Công ty mẫu', 'Tiền điện tháng 9', 2000000, '8%', 160000]);
    XLSX.writeFile(wb, 'File mau nhap lieu.xlsx'); toast('File mẫu có 2 sheet, nhập cả file một lần được.');
  }
  async function backup() {
    const a = document.createElement('a'); ALL.lastBackup = today(); a.href = URL.createObjectURL(new Blob([JSON.stringify(ALL)], { type: 'application/json' })); a.download = `Sao luu theo doi thue ${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); await commit();
  }
  $('#dlAll').onclick = exportAll; $('#dlBak').onclick = backup;
  $('#dlAll').onclick = exportAll; $('#dlBak').onclick = backup;

  /* ================= DỮ LIỆU MẪU (tự bịa) ================= */
  async function demo() {
    const y = YEAR; ALL = norm(L.empty()); pick(); ST.cfg.name = 'Công ty Mẫu A'; ST.cfg.mst = '0000000001'; ST.cfg.mode = 'quy';
    const inv = (no, m, d, party, item, val) => ({ id: uid(), kh: '1C' + String(y).slice(2) + 'TAA', no: String(no), date: `${y}-${String(m).padStart(2, '0')}-${d}`, mst: '', party, item, val, rate: '8%', vat: Math.round(val * .08), status: '' });
    for (let m = 1; m <= 6; m++) { ST.ban.push(inv(m * 2 - 1, m, '10', 'Khách lẻ', 'Dịch vụ', 180e6 + m * 4e6), inv(m * 2, m, '24', 'Công ty Khách Hàng Mẫu', 'Dịch vụ', 95e6)); ST.mua.push(inv(500 + m, m, '08', 'Công ty Điện Mẫu', 'Tiền điện tháng ' + m, 11e6), inv(600 + m, m, '15', 'Công ty Hàng Hóa Mẫu', 'Hàng hóa', m === 4 ? 420e6 : 120e6)); }
    ST.thue.push({ id: uid(), date: `${y}-04-25`, q: `Q1/${y}`, loai: 'GTGT', amt: Math.round(L.vat(ST, y, 'quy')[0].phai), ref: 'CT001', note: 'Dữ liệu mẫu' }, { id: uid(), date: `${y}-01-20`, q: `Năm ${y}`, loai: 'Khác', amt: 1e6, ref: 'CT002', note: 'Dữ liệu mẫu' });
    const b = newCo(); Object.assign(b.cfg, { name: 'Công ty Mẫu B', mst: '0000000002', mode: 'thang' }); for (let m = 1; m <= 6; m++) { b.ban.push(inv(m, m, '12', 'Khách lẻ', 'Bán hàng', 60e6 + m * 3e6)); b.mua.push(inv(700 + m, m, '09', 'Công ty Hàng Hóa Mẫu', 'Hàng hóa', m === 3 ? 90e6 : 35e6)); } ALL.cos.push(b);
    await commit('Cài đặt', 'Nạp dữ liệu mẫu'); toast('Đã nạp dữ liệu mẫu. Xóa ở Cài đặt trước khi dùng thật.', 'ok'); go('cty');
  }

  /* ================= KHỞI ĐỘNG ================= */
  window.addEventListener('error', e => toast('Lỗi: ' + e.message, 'err')); window.addEventListener('unhandledrejection', e => toast('Lỗi: ' + (e.reason && e.reason.message || e.reason), 'err'));
  (async () => {
    try { DB = await open(); const s = await load(); if (s) ALL = norm(s); pick(ALL.cur); } catch (e) { main.innerHTML = '<div class="note err">Trình duyệt không cho lưu dữ liệu (có thể đang ở chế độ ẩn danh). Hãy mở bằng cửa sổ thường.</div>'; return; }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    if (bc) bc.onmessage = async () => { const id = ST.id; ALL = norm(await load()); ST = coOf(id) || ALL.cos[0]; if (VIEW !== 'cai') go(VIEW); else toast('Dữ liệu vừa đổi ở tab khác. Mở lại mục Cài đặt trước khi lưu.', 'err'); };
    go(ALL.cos.length > 1 ? 'cty' : 'home');
  })();
})();
