/* Đọc hóa đơn điện tử (PDF có chữ hoặc XML theo TT78) -> bản ghi bảng kê.
   Dùng được cả trên trình duyệt (globalThis.HoaDon) và Node (module.exports). */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- dựng dòng chữ từ pdf.js
  // items: [{str, x, y, w, h}] của một trang (y tính từ trên xuống)
  function dungDong(items) {
    const its = items.filter(i => i.str && i.str.trim()).sort((a, b) => a.y - b.y || a.x - b.x);
    const dongs = [];
    for (const it of its) {
      const tol = Math.max(5, it.h * 0.45);
      let d = dongs.find(d => Math.abs(d.y - it.y) <= tol);
      if (!d) { d = { y: it.y, items: [] }; dongs.push(d); }
      d.items.push(it);
    }
    dongs.sort((a, b) => a.y - b.y);
    return dongs.map(d => {
      const xs = d.items.sort((a, b) => a.x - b.x);
      let s = '', cuoi = null;
      for (const it of xs) {
        if (cuoi) {
          const gap = it.x - (cuoi.x + cuoi.w), fs = Math.max(it.h, 6);
          s += gap > fs * 1.2 ? '  ' : gap > fs * 0.18 ? ' ' : '';
        }
        s += it.str;
        cuoi = it;
      }
      return '  ' + s.replace(/[ \t]{2,}/g, '  ').trimEnd();
    }).filter(l => l.trim()).join('\n');
  }

  // ---------------------------------------------------------------- tiện ích
  const SO_TIEN = '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+)';
  function so(s) {
    s = s.trim().replace(/ /g, '');
    if (s.includes(',')) {
      const i = s.lastIndexOf(',');
      return Math.round(parseFloat(s.slice(0, i).replace(/\./g, '') + '.' + s.slice(i + 1)));
    }
    return parseInt(s.replace(/\./g, ''), 10);
  }
  const gon = s => (s || '').replace(/\s+/g, ' ').trim().replace(/^[ :.\-,]+|[ :.\-,]+$/g, '');
  const tim = (re, chu, g = 1) => { const m = chu.match(re); return m ? m[g] : null; };
  const PM = ['cung cấp', 'phát hành bởi', 'khởi tạo', 'giải pháp', 'phần mềm', 't-van', 'nhà cung cấp', 'npp:', 'created by'];
  const laDongPM = d => PM.some(t => d.toLowerCase().includes(t));
  const vnd = n => (n || 0).toLocaleString('vi-VN');

  function soTrenDong(chu, nhan, lay = 'cuoi') {
    const dong = chu.split('\n');
    for (let i = 0; i < dong.length; i++) {
      const m = dong[i].match(nhan);
      if (!m) continue;
      const sau = dong[i].slice(m.index + m[0].length);
      let ds = [...sau.matchAll(new RegExp(SO_TIEN, 'g'))].map(x => x[1]).filter(x => x.includes('.') || x.length > 3 || x === '0');
      if (ds.length) return so(lay === 'cuoi' ? ds[ds.length - 1] : ds[0]);
      for (const j of [i + 1, i - 1]) {
        if (j < 0 || j >= dong.length) continue;
        ds = [...dong[j].matchAll(new RegExp('(?<![\\d.,])' + SO_TIEN + '(?![\\d%])', 'g'))].map(x => x[1]).filter(x => x.includes('.'));
        if (ds.length) {
          const truoc = dong[j].split(ds[ds.length - 1])[0].slice(-30);
          if (!/[A-Za-zÀ-ỹ]{4,}.*:/.test(truoc)) return so(ds[ds.length - 1]);
        }
      }
    }
    return null;
  }

  const DON_VI = '(?:Kg|kg|Hộp|Hủ|Hũ|Gói|Chai|Cái|cái|Lần|Vé|Chuyến|ĐĨA|Đĩa|PHẦN|Phần|kWh|THÁNG|Tháng|Lốc|Thùng|Phiếu|Máy|Bản|Giấy phép|LY|Ly|Bộ|Cuộn|Ram|Tờ|Quyển|Chiếc)';
  function tenHangHoa(chu) {
    const ra = []; let trong = false;
    const re = new RegExp('^\\s*\\d{1,3}\\s+(?:\\d{5,}\\s+)?(.+?)(?=\\s{2,}|\\s+' + DON_VI + '(?![A-Za-zÀ-ỹ])|\\s+\\d|$)');
    for (const d of chu.split('\n')) {
      if (/^\s*\(?1\)?\s+\(?2\)?\s+\(?3\)?/.test(d) || /^\s*A\s+B\s+C\b/.test(d)) { trong = true; continue; }
      if (!trong) continue;
      if (/Cộng|Tổng|Tiền hàng|Thuế suất|Số tiền/.test(d)) break;
      const m = d.match(re);
      if (m && (m[1].match(/[A-Za-zÀ-ỹ]{2,}/g) || []).length >= 2 && !m[1].includes('Phiếu Mua Hàng')) {
        const t = m[1].trim();
        ra.push(t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);
      }
    }
    return ra;
  }

  // ---------------------------------------------------------------- PDF
  function docChuHoaDon(chu, tenFile, cfg) {
    chu = chu.normalize('NFC');
    if (chu.replace(/\s/g, '').length < 150) throw new Error('PDF không có chữ (bản scan/ảnh) – cần nhập tay');
    const ncc = cfg.nhaCungCap || {};
    const mstMua = cfg.mstMua;
    const hd = { canhBao: [], nguon: tenFile };

    // ký hiệu
    let kh = tim(/Ký\s*hiệu[^:\n]*:\s*\n?\s*([12][CK]\d{2}[A-Z]{2,3})\b/i, chu) ||
      tim(/\b([12][CK]\d{2}[A-Z]{3})\b/, chu) || tim(/([12][CK]\d{2}[A-Z]{3})/, tenFile || '');
    hd.kyHieu = kh;

    // số
    let s = tim(/\bSố\s*(?:\((?:No|No\.)\))?\s*:\s*\n?\s*(\d{1,8})\b/, chu);
    if (!s) {
      const dong = chu.split('\n');
      for (let i = 0; i < dong.length && !s; i++) {
        if (/\bSố\s*(?:\((?:No|No\.)\))?\s*:\s*$/.test(dong[i])) {
          for (const j of [i - 1, i + 1]) {
            const mm = dong[j] && (dong[j].match(/^\s*(\d{1,8})\s*$/) || dong[j].match(/HÓA\s*ĐƠN.*?\s(\d{1,8})\s*$/));
            if (mm) { s = mm[1]; break; }
          }
        }
      }
    }
    if (!s) s = tim(/Bản thể hiện của hóa đơn điện tử\s+(\d{1,8})\b/i, chu);
    hd.so = s;

    // ngày
    let m = chu.match(/(?<!Ký )Ngày\s*(?:\((?:date|Date)\))?\s*(\d{1,2})\s*tháng\s*(?:\(month\))?\s*(\d{1,2})\s*năm\s*(?:\(year\))?\s*(\d{4})/i);
    if (!m) m = chu.match(/(?<!Ký )Ngày\s*(?:\(date\))?\s*:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
    hd.ngay = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;

    // MST người bán
    const msts = [];
    for (const d of chu.split('\n')) {
      if (laDongPM(d)) continue;
      for (const mm of d.matchAll(/(?:Mã\s*số\s*thuế|MST|Tax\s*code)[^:\d\n]{0,25}:?\s*(\d(?: ?\d){9})(?:\s*-\s*(\d{3}))?/gi))
        msts.push(mm[1].replace(/ /g, '') + (mm[2] ? '-' + mm[2] : ''));
    }
    if (!msts.some(v => v.split('-')[0] === mstMua)) hd.canhBao.push(`không thấy MST bên mua ${mstMua} trên hóa đơn`);
    const ban = msts.filter(v => v.split('-')[0] !== mstMua);
    let mst = ban[0] || null;
    if (mst) { const cn = ban.find(v => v.startsWith(mst.split('-')[0]) && v.includes('-')); if (cn) mst = cn; }
    hd.mst = mst;

    // tên, địa chỉ
    const tt = ncc[mst || ''] || ncc[(mst || '').split('-')[0]] || {};
    let ten = tt.ten || tim(/Đơn\s*v[iị]\s*bán\s*hàng[^:\n]*:\s*(.+)/i, chu);
    if (!ten) {
      for (const d of chu.split('\n').slice(0, 12)) {
        if (/CÔNG\s+TY|CHI\s+NHÁNH|TRẠM|DOANH NGHIỆP|HỘ KINH DOANH/.test(d) && !laDongPM(d)) { ten = d.trim().split(/\s{2,}(?:HÓA|Ký hiệu)/)[0]; break; }
      }
    }
    hd.ten = gon(ten);
    let dc = tt.diaChi;
    if (!dc) {
      const phanBan = chu.split(/người mua|Tên đơn v[iị]|Buyer|Customer/i)[0];
      dc = tim(/Đ[iị]a\s*ch[iỉ][^:\n]*:\s*(.+)/i, phanBan);
      if (dc) dc = dc.split(/\s{2,}(?:Ký hiệu|Số|Mã)/)[0];
    }
    hd.diaChi = gon(dc);

    // số tiền
    const theoTS = {};
    for (const mm of chu.matchAll(new RegExp('(?:Tổng tiền chịu thuế|Tổng tiền trước thuế)\\s*(\\d+)\\s*%\\s*:\\s*' + SO_TIEN, 'g')))
      (theoTS[mm[1]] = theoTS[mm[1]] || [0, 0])[0] = so(mm[2]);
    for (const mm of chu.matchAll(new RegExp('Tổng tiền thuế(?: GTGT)?\\s*(\\d+)\\s*%\\s*:\\s*' + SO_TIEN, 'g')))
      (theoTS[mm[1]] = theoTS[mm[1]] || [0, 0])[1] = so(mm[2]);
    const dh = chu.match(/^\s*Tiền hàng:\s*(.+)$/m), dt = chu.match(/^\s*Tiền thuế:\s*(.+)$/m);
    if (dh && dt && !Object.keys(theoTS).length) {
      const a = [...dh[1].matchAll(new RegExp(SO_TIEN, 'g'))].map(x => so(x[1]));
      let b = [...dt[1].matchAll(new RegExp(SO_TIEN, 'g'))].map(x => so(x[1]));
      if (a.length === 7 && b.length >= 5) {
        b = b.slice(-5);
        [0, 5, 8, 10].forEach((ts, k) => { if (a[2 + k] || b[k]) theoTS[ts] = [a[2 + k], b[k]]; });
        if (a[0] + a[1]) theoTS.KCT = [a[0] + a[1], 0];
      }
    }
    for (const k of Object.keys(theoTS)) if (!theoTS[k][0] && !theoTS[k][1]) delete theoTS[k];

    let tong = null;
    for (const nhan of [/Tổng\s*cộng\s*tiền\s*thanh\s*toán/i, /Tổng\s*tiền\s*thanh\s*toán/i, /Tổng cộng\s*\(Equivalent/i,
      /Tổng cộng hóa đơn[^:]*:/i, /VAT included selling price\)\s*:/i, /^\s*Tiền thanh toán:/i, /Cộng\s*\(Total\)\s*:/i]) {
      tong = soTrenDong(chu, nhan);
      if (tong) break;
    }

    let ghiChu = '', tienHang = null, tienThue = null;
    const keys = Object.keys(theoTS);
    if (keys.length) {
      tienHang = keys.reduce((t, k) => t + theoTS[k][0], 0);
      tienThue = keys.reduce((t, k) => t + theoTS[k][1], 0);
      const coThue = keys.filter(k => k !== 'KCT');
      ghiChu = keys.length === 1 && coThue.length ? coThue[0] + '%' :
        keys.sort().map(k => `${k}${k === 'KCT' ? '' : '%'}: ${vnd(theoTS[k][0])} / ${vnd(theoTS[k][1])}`).join('; ');
    } else {
      for (const nhan of ['Cộng tiền hàng(?: hóa, dịch vụ)?', 'Tổng cộng tiền hàng hóa, dịch vụ', 'Tổng cộng số tiền trước thuế']) {
        tienHang = soTrenDong(chu, new RegExp(nhan + '[^:\\n]*:'), 'dau');
        if (tienHang) break;
      }
      const thues = [...chu.matchAll(new RegExp('Tiền thuế GTGT[^:\\n\\d]*:\\s*' + SO_TIEN, 'g'))].map(x => so(x[1]));
      tienThue = thues.length ? thues.reduce((a, b) => a + b, 0) : null;
      const ts = [...new Set([...chu.matchAll(/Thuế suất[^:\n]*:\s*(\d+)\s*%/g)].map(x => +x[1]))].sort((a, b) => a - b);
      if (ts.length) ghiChu = ts.map(t => t + '%').join('; ');
    }
    if ((kh || '').startsWith('2')) {
      tienThue = 0; tienHang = tong || tienHang; ghiChu = 'HĐ bán hàng (2C) – không có thuế GTGT';
    }
    if (tong == null && tienHang != null && tienThue != null) tong = tienHang + tienThue;
    if (tong != null && tienThue != null) {
      if (tienHang == null) tienHang = tong - tienThue;
      const chenh = tong - tienHang - tienThue;
      if (chenh) {
        ghiChu = (ghiChu ? ghiChu + '; ' : '') + `tiền hàng gồm cả ${vnd(chenh)} phí/khoản khác ghi riêng trên HĐ`;
        tienHang = tong - tienThue;
        if (Math.abs(chenh) > 0.5 * tong) hd.canhBao.push('số tiền chênh lệch lớn, cần đối chiếu');
      }
    }
    Object.assign(hd, { tienHang, tienThue, tong, ghiChu });

    // nội dung
    let nd = tt.noiDung;
    if (Array.isArray(nd)) {
      const qt = nd; nd = null;
      for (const [mau, vb] of qt) {
        const mm = chu.match(new RegExp(mau, 'im'));
        if (mm) {
          let g1 = mm[1] !== undefined ? gon(mm[1]) : '';
          if (/[a-zà-ỹ]/.test(g1.charAt(1))) g1 = g1.charAt(0).toLowerCase() + g1.slice(1);
          nd = vb.replace('{1}', g1); break;
        }
      }
    }
    if (!nd) nd = tenHangHoa(chu).slice(0, 3).join(', ');
    nd = gon(nd);
    const mt = chu.match(/tháng\s*(\d{1,2})\s*(?:\/|năm\s*)(\d{4})/i);
    if (mt) nd = nd.replace('{thang}', `${+mt[1]}/${mt[2]}`);
    hd.noiDung = nd.replace('{thang}', '').trim();
    if (/Tên\s*đơn\s*v[iị][^:\n]*:[^\n]*Thừa\s*Phát\s*Lại/i.test(chu)) hd.canhBao.push("tên bên mua ghi 'Văn Phòng Thừa Phát Lại Sài Gòn'");
    return kiemTra(hd);
  }

  // ---------------------------------------------------------------- XML (TT78)
  function docXml(xmlText, tenFile, cfg, DOMParserImpl) {
    const P = DOMParserImpl || root.DOMParser;
    const doc = new P().parseFromString(xmlText, 'application/xml');
    const tat = tag => [...doc.getElementsByTagName('*')].filter(e => (e.localName || e.nodeName.split(':').pop()) === tag);
    const g = path => {
      const parts = path.split('/');
      for (const e of tat(parts[parts.length - 1])) {
        let p = e.parentNode, ok = true;
        for (let i = parts.length - 2; i >= 0; i--) {
          if (!p || (p.localName || p.nodeName.split(':').pop()) !== parts[i]) { ok = false; break; }
          p = p.parentNode;
        }
        if (ok && e.textContent.trim()) return e.textContent.trim();
      }
      return null;
    };
    const n = p => { const v = g(p); return v == null || v === '' ? null : Math.round(parseFloat(v)); };
    const ncc = cfg.nhaCungCap || {};
    const hd = { canhBao: [], nguon: tenFile };
    hd.kyHieu = (g('TTChung/KHMSHDon') || '') + (g('TTChung/KHHDon') || '');
    hd.so = g('TTChung/SHDon');
    const nl = g('TTChung/NLap'); hd.ngay = nl ? nl.slice(0, 10) : null;
    hd.mst = g('NBan/MST');
    const tt = ncc[hd.mst || ''] || {};
    hd.ten = tt.ten || g('NBan/Ten') || '';
    hd.diaChi = tt.diaChi || g('NBan/DChi') || '';
    if ((g('NMua/MST') || '').split('-')[0] !== cfg.mstMua) hd.canhBao.push(`MST bên mua trên XML không phải ${cfg.mstMua}`);
    hd.tong = n('TToan/TgTTTBSo');
    hd.tienThue = n('TToan/TgTThue') || 0;
    hd.tienHang = hd.tong != null ? hd.tong - hd.tienThue : n('TToan/TgTCThue');
    const lts = tat('LTSuat').filter(e => (e.parentNode.localName || '') === 'THTTLTSuat');
    const dong = lts.map(e => {
      const v = t => { const x = [...e.childNodes].find(c => (c.localName || c.nodeName) === t); return x ? x.textContent.trim() : ''; };
      return `${v('TSuat')}: ${vnd(Math.round(+v('ThTien') || 0))} / ${vnd(Math.round(+v('TThue') || 0))}`;
    });
    hd.ghiChu = dong.length === 1 ? dong[0].split(':')[0] : dong.join('; ');
    const tenHang = tat('THHDVu').map(e => e.textContent.trim()).filter(Boolean);
    hd.noiDung = (typeof tt.noiDung === 'string' ? tt.noiDung.replace('{thang}', '') : '') || tenHang.slice(0, 3).join(', ');
    return kiemTra(hd);
  }

  function kiemTra(hd) {
    const thieu = [['ký hiệu', 'kyHieu'], ['số HĐ', 'so'], ['ngày lập', 'ngay'], ['MST bên bán', 'mst'], ['tổng tiền', 'tong'], ['tiền thuế', 'tienThue']]
      .filter(([, k]) => hd[k] == null || hd[k] === '').map(([t]) => t);
    if (thieu.length) throw new Error('không đọc được: ' + thieu.join(', '));
    if (hd.tienHang + hd.tienThue !== hd.tong) throw new Error('tiền hàng + tiền thuế không khớp tổng thanh toán');
    return hd;
  }

  const khoa = h => [String(h.kyHieu).toUpperCase(), String(h.so).replace(/^0+/, ''), String(h.mst || '').split('-')[0]].join('|');

  // ---------------------------------------------------------------- danh mục nhà cung cấp mặc định
  const NHA_CUNG_CAP = {
    '0310471746': { ten: 'CÔNG TY CỔ PHẦN THƯƠNG MẠI BÁCH HÓA XANH', diaChi: '128 Trần Quang Khải, Phường Tân Định, TP Hồ Chí Minh' },
    '0312021559': { ten: 'CÔNG TY TNHH TM - DV MÁY VĂN PHÒNG PHƯỚC AN', diaChi: '34 đường 18, Phường Linh Xuân, TP Hồ Chí Minh', noiDung: 'Thuê máy photocopy và bản chụp vượt trội' },
    '0318233849': { ten: 'BƯU ĐIỆN TRUNG TÂM THỦ ĐỨC - CHI NHÁNH TỔNG CÔNG TY BƯU ĐIỆN VIỆT NAM', diaChi: '128A Kha Vạn Cân, Phường Thủ Đức, TP Hồ Chí Minh', noiDung: 'Cước chuyển phát' },
    '0301440903': { ten: 'CÔNG TY CỔ PHẦN DỊCH VỤ DU LỊCH THỦ ĐỨC', diaChi: 'Số 24 Khổng Tử, Phường Thủ Đức, TP Hồ Chí Minh', noiDung: 'Thuê một phần nhà 24 Khổng Tử – tháng {thang}' },
    '0305289153': { ten: 'CÔNG TY CỔ PHẦN DỊCH VỤ DI ĐỘNG TRỰC TUYẾN', diaChi: 'Tầng 6, Tòa nhà Phú Mỹ Hưng, số 8 Hoàng Văn Thái, Phường Tân Mỹ, TP Hồ Chí Minh', noiDung: [['Vé máy bay \\(Mã: ?(\\w+)\\)', 'Vé máy bay (mã {1}) và phí dịch vụ bán vé']] },
    '0302309845-064': { ten: 'CHI NHÁNH CÔNG TY TNHH CAO PHONG TẠI LINH ĐÔNG - SIÊU THỊ ĐIỆN MÁY NỘI THẤT CHỢ LỚN', diaChi: 'Số 523B Kha Vạn Cân, Phường Thủ Đức, TP Hồ Chí Minh' },
    '0313496629': { ten: 'CÔNG TY TNHH CÔNG NGHỆ MẬT MÃ', diaChi: 'Tầng 2, Tòa nhà Betania, 42/5-7 Hồ Đắc Di, Phường Tây Thạnh, TP Hồ Chí Minh', noiDung: [['Google (Workspace[^\\n]*?)\\s*$', 'Dịch vụ điện toán đám mây Google {1}']] },
    '0312650437': { ten: 'CÔNG TY TNHH GRAB', diaChi: 'Tòa nhà Mapletree Business Centre, 1060 Nguyễn Văn Linh, Phường Tân Hưng, TP Hồ Chí Minh',
      noiDung: [['food-pax', 'Cước giao đồ ăn GrabFood (sau chiết khấu) và phí dịch vụ'], ['Goods name\\):\\s*(.+?)\\s*$', 'Cước giao {1} GrabExpress (sau chiết khấu) và phí dịch vụ']] },
    '0319367524': { ten: 'TRẠM Y TẾ PHƯỜNG LINH XUÂN', diaChi: 'Số 02 Nguyễn Văn Lịch, Phường Linh Xuân, TP Hồ Chí Minh' },
    '0312617687': { ten: 'CÔNG TY TNHH MỘT THÀNH VIÊN NHÀ HÀNG ĐÔNG PHỐ', diaChi: '55E-57 Hồ Xuân Hương, Phường Xuân Hòa, TP Hồ Chí Minh', noiDung: 'Tiếp khách – ăn uống tại nhà hàng' },
    '0300951119-011': { ten: 'CHI NHÁNH TỔNG CÔNG TY ĐIỆN LỰC TP HỒ CHÍ MINH TNHH - CÔNG TY ĐIỆN LỰC THỦ ĐỨC', diaChi: '647 Tỉnh lộ 43, Khu phố 4, Phường Tam Bình, TP Hồ Chí Minh', noiDung: 'Tiền điện tháng {thang}' }
  };

  const api = { dungDong, docChuHoaDon, docXml, khoa, NHA_CUNG_CAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HoaDon = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
