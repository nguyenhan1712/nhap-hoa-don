/* Tách giao dịch từ sao kê ngân hàng.
   Đầu vào: danh sách chữ kèm vị trí {t, x0, x1, y, h, trang} (từ OCR hoặc từ lớp chữ của PDF),
   toạ độ theo pixel ở 300 dpi. Dùng được trên trình duyệt (globalThis.SaoKe) và Node. */
(function (root) {
  'use strict';
  const COT_KHOA = {
    no: ['debit', 'dehit', 'nợ', 'ghi nợ', 'rút', 'withdrawal'],
    co: ['credit', 'có', 'ghi có', 'gửi vào', 'deposit'],
    du: ['balance', 'số dư', 'dư'],
    doiUng: ['offset', 'đối ứng', 'đối', 'beneficiary', 'counterpart'],
    soGd: ['reference', 'số giao', 'số bút toán', 'ref'],
    moTa: ['transac', 'mô', 'comment', 'mô tả', 'nội dung', 'nội', 'diễn giải', 'description']
  };
  const RE_TIEN = /^-?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?$|^\d{1,3}$/;
  const RE_NGAY = /(\d{2})[\/-](\d{2})[\/-](\d{4})/;
  const RE_GIO = /^\d{2}:\d{2}(?::\d{2})?$/;
  const sach = t => t.replace(/^[|_.,:;'"‘’`]+|[|_.,:;'"‘’`—–-]+$/g, '');

  function tien(s) {
    s = s.trim().replace(/ /g, '');
    if (/[.,]\d{3}[.,]\d{1,2}$/.test(s)) s = s.replace(/[.,]\d{1,2}$/, '');
    return parseInt(s.replace(/[.,]/g, ''), 10);
  }
  const trungVi = arr => { const a = [...arr].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };

  function gomDong(chus) {
    const ra = [];
    const trangs = [...new Set(chus.map(c => c.trang))].sort((a, b) => a - b);
    for (const tr of trangs) {
      const cs = chus.filter(c => c.trang === tr).sort((a, b) => a.y - b.y);
      if (!cs.length) continue;
      const cao = trungVi(cs.map(c => c.h)) || 30;
      let dong = [cs[0]];
      for (const c of cs.slice(1)) {
        if (Math.abs(c.y - dong[0].y) <= cao * 0.6) dong.push(c);
        else { ra.push(dong.sort((a, b) => a.x0 - b.x0)); dong = [c]; }
      }
      ra.push(dong.sort((a, b) => a.x0 - b.x0));
    }
    return ra;
  }
  const van = d => d.map(c => c.t).join(' ');
  const xc = c => (c.x0 + c.x1) / 2;

  function doCot(dongs) {
    const kq = {};
    for (let i = 0; i < dongs.length; i++) {
      const d = dongs[i];
      const rieng = d.map(c => c.t.toLowerCase()).join(' ');
      const nCot = [/debit|(^|\s)nợ(\s|$)/, /credit|(^|\s)có(\s|$)/, /balance|(^|\s)dư(\s|$)/].filter(r => r.test(rieng)).length;
      if (nCot < 2) continue;  // dòng tiêu đề phải tự chứa ít nhất 2 tên cột tiền
      const cum = [];
      for (const x of dongs.slice(i, i + 4)) {
        if (!x.length || x[0].trang !== d[0].trang || x[0].y - d[0].y > 200) break;
        if (cum.length && x.some(c => RE_NGAY.test(c.t) || (RE_TIEN.test(c.t) && c.t.length > 4))) break;
        cum.push(x);
      }
      const tu = cum.flat();
      const thap = tu.map(c => c.t.toLowerCase()).join(' ');
      if (!(/debit|(^|\s)nợ(\s|$)/.test(thap) && /credit|(^|\s)có(\s|$)/.test(thap) && /balance|số dư/.test(thap))) continue;
      const tr = d[0].trang;
      if (kq[tr]) continue;
      const vt = {};
      for (const [k, ks] of Object.entries(COT_KHOA)) {
        for (const c of tu) {
          const w = c.t.toLowerCase().replace(/^[.:\/()\[\]]+|[.:\/()\[\]]+$/g, '');
          if (ks.includes(w) || ks.some(x => x.length > 4 && c.t.toLowerCase().startsWith(x))) { if (!vt[k] || c.x0 < vt[k].x0) vt[k] = c; }
        }
      }
      if (vt.no && vt.co && vt.du) {
        const tam = {}, trai = {};
        for (const [k, c] of Object.entries(vt)) { tam[k] = xc(c); trai[k] = c.x0; }
        kq[tr] = { tam, trai, day: Math.max(...tu.map(c => c.y + c.h)) };
      }
    }
    return kq;
  }

  function doc(chus) {
    chus.forEach(c => { c.t = c.t.normalize('NFC'); });
    const dongs = gomDong(chus);
    const dau60 = dongs.slice(0, 60).map(van).join(' ');
    const tt = { nganHang: '', soTk: '', chuTk: '', tuNgay: '', denNgay: '' };
    const dau8 = dongs.slice(0, 8).map(van);
    const nh = dau8.find(s => /ngân\s*hàng/i.test(s)) || dau8.find(s => /bank/i.test(s)) || '';
    tt.nganHang = nh.replace(/(Việt\s*Nam|Vietnam).*$/i, '$1');
    if (!/ngân\s*hàng/i.test(tt.nganHang)) {  // logo đọc sai: tìm tên ngân hàng trong lời chào của sao kê
      const NH = ['VietinBank', 'Vietcombank', 'BIDV', 'Agribank', 'Techcombank', 'VPBank', 'Sacombank', 'TPBank', 'MB Bank', 'ACB', 'HDBank', 'SHB', 'VIB', 'OCB', 'SeABank', 'Eximbank', 'MSB', 'LPBank', 'Nam A Bank', 'Bac A Bank'];
      tt.nganHang = NH.find(n => new RegExp(n.replace(' ', '\\s*'), 'i').test(dau60)) || tt.nganHang;
    }
    let m = dau60.match(/(?:Tài khoản số|account number|Số tài khoản|Số TK)[^\d]{0,15}(\d{6,20})/i);
    if (m) tt.soTk = m[1];
    m = dau60.match(/(?:Từ|From)[^\d]{0,15}(\d{2}\/\d{2}\/\d{4})[^\d]{1,30}(\d{2}\/\d{2}\/\d{4})/i);
    if (m) { tt.tuNgay = m[1]; tt.denNgay = m[2]; }
    m = dau60.match(/(?:Dear\s*Cust\w*|quý khách hàng)\s*:?\s*(.+?)(?:Số ID|ID\.?\s*No|Địa chỉ|$)/i);
    if (m) tt.chuTk = m[1].replace(/^.{0,20}?(?:Cust\w*|omer)\s*:?\s*/i, '').replace(/\s*Dear\s*$/i, '').replace(/^[ :]+|[ :]+$/g, '');

    const cotTheoTrang = doCot(dongs);
    if (!Object.keys(cotTheoTrang).length) throw new Error('Không tìm thấy tiêu đề bảng (Nợ/Debit – Có/Credit – Số dư/Balance)');
    let cot = null, dang = null;
    const gd = [];
    let soDuDau = null, soDuCuoi = null, tongNo = null, tongCo = null;

    for (const d of dongs) {
      const tr = d[0].trang;
      if (cotTheoTrang[tr]) { cot = cotTheoTrang[tr]; if (d[0].y <= cot.day + 5) continue; }
      if (!cot) continue;
      const tam = cot.tam;
      const xMoTa = (cot.trai.moTa || 0) - 100;
      const xNo = Math.min(cot.trai.no, tam.no - 120);
      const xDoiUng = (cot.trai.doiUng != null ? cot.trai.doiUng : tam.du + 200) - 60;
      const xSoGd = (cot.trai.soGd != null ? cot.trai.soGd : 1e9) - 40;
      const s = van(d);
      const gan = c => ['no', 'co', 'du'].reduce((b, k) => Math.abs(xc(c) - tam[k]) < Math.abs(xc(c) - tam[b]) ? k : b, 'no');
      const soCot = k => {
        const ds = d.filter(c => RE_TIEN.test(sach(c.t)) && xc(c) >= xNo - 50 && xc(c) < xDoiUng && gan(c) === k);
        return ds.length ? tien(sach(ds[ds.length - 1].t)) : null;
      };
      if (/Số\s*dư\s*đầu|Beginning/i.test(s)) { soDuDau = soCot('du'); continue; }
      if (/Số\s*dư\s*cuối|Ending\s*balance/i.test(s)) { soDuCuoi = soCot('du'); dang = null; continue; }
      if (/Doanh\s*số\s*phát\s*sinh\s*kỳ|Total of reported|Tổng\s*phát\s*sinh|Cộng\s*phát\s*sinh/i.test(s)) { tongNo = soCot('no'); tongCo = soCot('co'); dang = null; continue; }
      if (/Doanh\s*số\s*phát\s*sinh\s*năm|Year to date|Người lập|Maker|Kiểm soát/i.test(s)) { dang = null; continue; }

      const ngayC = d.find(c => c.x1 < xMoTa + 120 && RE_NGAY.test(c.t));
      if (ngayC) {
        const mm = ngayC.t.match(RE_NGAY);
        const ngay = (+mm[2] >= 1 && +mm[2] <= 12 && +mm[1] >= 1 && +mm[1] <= 31) ? `${mm[3]}-${mm[2]}-${mm[1]}` : null;
        dang = { ngay, gio: '', moTa: [], no: null, co: null, du: null, doiUng: [], soGd: [], trang: tr + 1 };
        gd.push(dang);
      }
      if (!dang) continue;
      for (const c of d) {
        if (c === ngayC || (c.x1 < xMoTa + 20 && /^\d{1,4}[_.,]?$/.test(c.t))) continue;
        if (c.x1 < xMoTa + 20 && RE_GIO.test(c.t)) dang.gio = c.t;
        else if (c.x0 >= xMoTa && c.x0 < xNo - 50 && xc(c) < xNo) dang.moTa.push(c.t);
        else if (xc(c) >= xNo - 50 && xc(c) < xDoiUng && RE_TIEN.test(sach(c.t))) { const k = gan(c); if (dang[k] == null) dang[k] = tien(sach(c.t)); }
        else if (c.x0 >= xDoiUng && c.x0 < xSoGd) dang.doiUng.push(c.t);
        else if (c.x0 >= xSoGd) dang.soGd.push(c.t);
      }
    }
    for (const g of gd) {
      g.moTa = g.moTa.join(' ').replace(/\s+/g, ' ').replace(/^[ |]+|[ |]+$/g, '');
      const du = g.doiUng.join(' ').replace(/\s+/g, ' ').replace(/^[ |]+|[ |]+$/g, '');
      const mm = du.match(/\bA\s*[\/fl1|]?\s*C\s*:?\s*([\d\s]{5,})/i);
      g.soTkDoiUng = mm ? mm[1].replace(/\D/g, '') : '';
      g.doiUng = du.replace(/[\s\-–—_.]*\bA\s*[\/fl1|]?\s*C\s*:.*$/i, '').replace(/^[^\p{L}\d]+|[^\p{L}\d)]+$/gu, '');
      g.soGd = g.soGd.filter(x => /\w{3,}/.test(x)).join('').replace(/[^\w]/g, '');
    }
    return { thongTin: tt, soDuDau, soDuCuoi, tongNo, tongCo, gd: kiemTra(soDuDau, gd) };
  }

  const vnd = n => (n || 0).toLocaleString('vi-VN');
  function kiemTra(soDuDau, gd) {
    let truoc = soDuDau;
    gd.forEach((g, i) => {
      g.ghiChu = [];
      const no = g.no || 0, co = g.co || 0, du = g.du, sau = gd[i + 1];
      if (truoc == null) {
        truoc = du != null ? du - co + no : null;
        if (truoc == null) { g.ghiChu.push('không đọc được số dư'); return; }
      }
      if (du != null && truoc + co - no === du) { truoc = du; return; }
      if (du == null && (g.no != null || g.co != null)) {  // không đọc được số dư: tính từ số tiền, tổng cuối kỳ sẽ kiểm lại
        g.du = truoc + co - no; truoc = g.du; g.ghiChu.push('số dư đọc không rõ, đã tính lại'); return;
      }
      const sauKhop = sau && sau.du != null && du != null && du + (sau.co || 0) - (sau.no || 0) === sau.du;
      if (du != null && (sauKhop || !sau || (g.no == null && g.co == null))) {
        const ch = du - truoc;
        const cu = `ra ${vnd(no)} / vào ${vnd(co)}`;
        if (ch > 0) { g.no = null; g.co = ch; } else { g.no = -ch; g.co = null; }
        g.ghiChu.push(`số tiền đã chỉnh theo số dư (đọc được: ${cu})`);
        truoc = du; return;
      }
      const tinh = truoc + co - no;
      if (sau && sau.du != null && tinh + (sau.co || 0) - (sau.no || 0) === sau.du) {
        g.ghiChu.push(du == null ? 'số dư đọc không rõ, đã tính lại' : `số dư đã chỉnh (đọc được: ${vnd(du)})`);
        g.du = tinh; truoc = tinh; return;
      }
      g.ghiChu.push('KHÔNG KHỚP số dư – kiểm tra với bản giấy');
      truoc = du != null ? du : tinh;
      if (du == null) g.du = tinh;
    });
    gd.forEach(g => { if (!g.ngay) g.ghiChu.push('không đọc được ngày'); });
    return gd;
  }

  const QUY_TAC = [
    { k: 'bhxh|bhyt|bhtn|bao hiem xa hoi', h: 'ra', l: 'Nộp bảo hiểm xã hội' },
    { k: 'luong|phu cap', h: 'ra', l: 'Chi lương, phụ cấp' },
    { k: 'tam ung', h: '', l: 'Tạm ứng' },
    { k: 'photo', h: 'ra', l: 'Chi thuê máy photo' },
    { k: 'tien nha|thue nha|thue mat bang', h: 'ra', l: 'Chi thuê nhà' },
    { k: 'dien luc|tien dien|evn', h: 'ra', l: 'Chi tiền điện' },
    { k: 'nop thue|ngan sach|nsnn|kho bac', h: 'ra', l: 'Nộp thuế, ngân sách' },
    { k: 'thu lao|tu van', h: 'ra', l: 'Chi dịch vụ tư vấn' },
    { k: 'dat coc|tien coc', h: 'ra', l: 'Chi đặt cọc' },
    { k: 'phi quan ly|phi sms|phi dich vu ngan hang|phi chuyen tien|phi duy tri', h: 'ra', l: 'Phí ngân hàng' },
    { k: 'tra lai|lai tien gui|lai tai khoan', h: 'vao', l: 'Lãi tiền gửi' },
    { k: 'thanh toan hd|phi hd|\\bhd\\s?\\d|hddv|sao y|dat coc|\\bcoc\\b', h: 'vao', l: 'Thu phí lập vi bằng / dịch vụ' },
    { k: 'vi bang|lap vb|\\bvb\\b|thua phat lai|tong dat|xac minh|thi hanh an|\\btha\\b', h: 'vao', l: 'Thu phí lập vi bằng / dịch vụ' },
    { k: 'vi bang|thua phat lai', h: 'ra', l: 'Chi liên quan vi bằng (hoàn, trả)' },
    { k: 'thanh toan|hd\\s?\\d|hoa don', h: 'ra', l: 'Thanh toán nhà cung cấp' }
  ];
  const khongDau = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  function phanLoai(g, quyTac) {
    const chu = khongDau(g.moTa + ' ' + g.doiUng);
    const huong = g.co ? 'vao' : 'ra';
    for (const q of quyTac || QUY_TAC) {
      if ((!q.h || q.h === huong) && new RegExp(q.k, 'i').test(chu)) return q.l;
    }
    return huong === 'vao' ? 'Tiền vào khác' : 'Tiền ra khác';
  }

  const api = { doc, kiemTra, phanLoai, QUY_TAC, gomDong };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SaoKe = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
