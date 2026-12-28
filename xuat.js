/* Xuất Excel (ExcelJS): bảng kê hóa đơn đầu vào theo mẫu BKHDVAO, và sao kê ngân hàng.
   Cũng đọc lại bảng kê .xlsx đã có để nhập tiếp. */
(function (root) {
  'use strict';
  const F = 'Times New Roman';
  const vien = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  const SO = '#,##0';
  const ngayDate = s => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };

  function quyCua(ds) {
    const dem = {};
    for (const h of ds) if (h.ngay) { const [y, m] = h.ngay.split('-').map(Number); const k = `${Math.floor((m - 1) / 3) + 1}/${y}`; dem[k] = (dem[k] || 0) + 1; }
    return Object.keys(dem).sort((a, b) => dem[b] - dem[a])[0] || '';
  }

  // ---------------------------------------------------------------- bảng kê hóa đơn
  async function bangKe(ExcelJS, ds, tieuDe) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('hdon');
    const rong = [8.6, 13.1, 16, 17.6, 22, 18, 20, 18, 45, 40, 45, 40];
    ws.columns = rong.map(w => ({ width: w }));
    ws.mergeCells('A1:E1');
    ws.mergeCells('A2:I2');
    const t = ws.getCell('A2');
    t.value = tieuDe || `BẢNG KÊ HÓA ĐƠN ĐẦU VÀO QUÝ ${quyCua(ds)}`;
    t.font = { name: F, size: 12, bold: true };
    t.alignment = { horizontal: 'center' };
    const H = ['STT', 'Ký hiệu', 'Ngày lập (Ko ghi giờ)', 'Số HD', 'Cộng tiền hàng hóa, dịch vụ', 'Tiền thuế GTGT', 'Tổng tiền thanh toán',
      'Mã số thuế đơn vị bán hàng', 'Tên Đơn vị bán hàng', 'Địa chỉ', 'Nội dung', 'Ghi chú thuế'];
    const hr = ws.getRow(4);
    hr.height = 39;
    H.forEach((h, i) => {
      const c = hr.getCell(i + 1);
      c.value = h;
      c.font = { name: F, size: 12, bold: true };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8CBAD' } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = vien;
    });
    const sx = [...ds].sort((a, b) => (a.ngay || '9').localeCompare(b.ngay || '9') || String(a.kyHieu).localeCompare(String(b.kyHieu)) ||
      (parseInt(String(a.so).replace(/\D/g, '')) || 0) - (parseInt(String(b.so).replace(/\D/g, '')) || 0));
    sx.forEach((h, i) => {
      const r = ws.getRow(5 + i);
      const v = [i + 1, h.kyHieu, ngayDate(h.ngay), String(h.so), h.tienHang, h.tienThue, h.tong, h.mst, h.ten, h.diaChi, h.noiDung, h.ghiChu];
      v.forEach((x, j) => {
        const c = r.getCell(j + 1);
        c.value = x;
        c.font = { name: F, size: 12 };
        c.border = vien;
        c.alignment = { vertical: 'middle', horizontal: [0, 1, 2, 3, 7].includes(j) ? 'center' : [4, 5, 6].includes(j) ? 'right' : 'left', wrapText: j >= 8 };
        if ([4, 5, 6].includes(j)) c.numFmt = SO;
        if (j === 2) c.numFmt = 'dd/mm/yy;@';
      });
    });
    const cuoi = 4 + sx.length, rt = cuoi + 1;
    ws.mergeCells(`A${rt}:D${rt}`);
    const tr = ws.getRow(rt);
    for (let j = 1; j <= 12; j++) { const c = tr.getCell(j); c.border = vien; c.font = { name: F, size: 12, bold: true }; }
    tr.getCell(1).value = 'TỔNG CỘNG';
    tr.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    const tong = k => sx.reduce((s, h) => s + (h[k] || 0), 0);
    [['E', 'tienHang'], ['F', 'tienThue'], ['G', 'tong']].forEach(([L, k]) => {
      const c = ws.getCell(`${L}${rt}`);
      c.value = { formula: `SUM(${L}5:${L}${Math.max(cuoi, 5)})`, result: tong(k) };
      c.numFmt = SO;
    });
    const coKct = sx.some(h => /^2/.test(h.kyHieu));
    const coNhieu = sx.some(h => /;/.test(h.ghiChu || ''));
    const gc = ws.getCell(`A${rt + 2}`);
    gc.value = `Bảng kê gồm ${sx.length} hóa đơn, số liệu lấy từ hóa đơn điện tử.` +
      (coKct ? ' Hóa đơn bán hàng (ký hiệu 2C...) có tiền thuế GTGT = 0.' : '') +
      (coNhieu ? ' Hóa đơn có nhiều thuế suất ghi chi tiết ở cột Ghi chú thuế (tiền hàng / tiền thuế).' : '');
    gc.font = { name: F, size: 11 };
    return wb.xlsx.writeBuffer();
  }

  // đọc bảng kê đã có
  async function docBangKe(ExcelJS, buf) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const ws = wb.worksheets[0];
    const val = c => { let v = c.value; if (v && typeof v === 'object') { if (v.result !== undefined) v = v.result; else if (v.richText) v = v.richText.map(x => x.text).join(''); else if (v.text) v = v.text; } return v; };
    const ds = [];
    let tieuDe = '';
    ws.eachRow((row, r) => {
      if (r === 2) tieuDe = String(val(row.getCell(1)) || '');
      if (r < 5) return;
      if (String(val(row.getCell(1)) || '').toUpperCase().startsWith('TỔNG CỘNG')) return;
      const v = i => val(row.getCell(i));
      const tong = v(7);
      if (!v(4) || typeof tong !== 'number') return;
      let ngay = v(3);
      if (ngay instanceof Date) ngay = ngay.toISOString().slice(0, 10);
      else if (typeof ngay === 'string') { const m = ngay.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); ngay = m ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; }
      ds.push({ kyHieu: String(v(2) || ''), ngay, so: String(v(4)), tienHang: +v(5) || 0, tienThue: +v(6) || 0, tong, mst: String(v(8) || ''),
        ten: String(v(9) || ''), diaChi: String(v(10) || ''), noiDung: String(v(11) || ''), ghiChu: String(v(12) || ''), canhBao: [], nguon: 'bảng kê đã có' });
    });
    return { ds, tieuDe };
  }

  // ---------------------------------------------------------------- sao kê
  async function saoKe(ExcelJS, kq, tenGoc, phanLoai) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Sao kê', { views: [{ state: 'frozen', xSplit: 4, ySplit: 8 }] });
    const xam = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
    const vang = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
    const SOK = '#,##0;-#,##0;"-"';
    ws.getCell('A1').value = 'SAO KÊ GIAO DỊCH NGÂN HÀNG';
    ws.getCell('A1').font = { name: F, size: 14, bold: true };
    const tt = kq.thongTin;
    [['Ngân hàng', tt.nganHang], ['Chủ tài khoản', tt.chuTk], ['Số tài khoản', tt.soTk],
     ['Kỳ sao kê', [tt.tuNgay, tt.denNgay].filter(Boolean).join(' – ')], ['File gốc', tenGoc]].forEach(([k, v], i) => {
      ws.getCell(2 + i, 1).value = k; ws.getCell(2 + i, 1).font = { name: F, bold: true };
      ws.getCell(2 + i, 3).value = v; ws.getCell(2 + i, 3).font = { name: F };
    });
    const H = ['STT', 'Ngày', 'Giờ', 'Nội dung giao dịch', 'Tiền ra (Nợ)', 'Tiền vào (Có)', 'Số dư (theo sao kê)', 'Tên đối ứng', 'Số TK đối ứng',
      'Số giao dịch', 'Phân loại', 'Số dư tính lại', 'Chênh lệch', 'Ghi chú kiểm tra'];
    const r0 = 8;
    H.forEach((h, i) => { const c = ws.getCell(r0, i + 1); c.value = h; c.font = { name: F, bold: true }; c.fill = xam; c.border = vien; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
    let r = r0 + 1;
    ws.getCell(r, 4).value = 'Số dư đầu kỳ';
    ws.getCell(r, 7).value = kq.soDuDau;
    ws.getCell(r, 12).value = { formula: `G${r}`, result: kq.soDuDau };
    for (let c = 1; c <= 14; c++) { const o = ws.getCell(r, c); o.border = vien; o.font = { name: F, bold: true }; if ([7, 12].includes(c)) o.numFmt = SOK; }
    const dau = r + 1;
    let chay = kq.soDuDau || 0;
    kq.gd.forEach((g, i) => {
      r++;
      chay = chay + (g.co || 0) - (g.no || 0);
      const v = [i + 1, ngayDate(g.ngay), g.gio, g.moTa, g.no, g.co, g.du, g.doiUng, g.soTkDoiUng, g.soGd, g.phanLoai || phanLoai(g),
        { formula: `L${r - 1}+F${r}-E${r}`, result: chay }, { formula: `G${r}-L${r}`, result: (g.du || 0) - chay }, g.ghiChu.join('; ')];
      v.forEach((x, j) => {
        const o = ws.getCell(r, j + 1);
        o.value = x === undefined ? null : x;
        o.font = { name: F };
        o.border = vien;
        o.alignment = { vertical: 'middle', wrapText: [3, 7, 10, 13].includes(j), horizontal: j < 3 ? 'center' : undefined };
        if ([4, 5, 6, 11, 12].includes(j)) o.numFmt = SOK;
        if (j === 1) o.numFmt = 'dd/mm/yyyy';
        if (g.ghiChu.length) o.fill = vang;
      });
    });
    const cuoi = r;
    const sNo = kq.gd.reduce((s, g) => s + (g.no || 0), 0), sCo = kq.gd.reduce((s, g) => s + (g.co || 0), 0);
    r++;
    ws.getCell(r, 4).value = 'Cộng phát sinh / Số dư cuối kỳ (tính từ bảng)';
    ws.getCell(r, 5).value = { formula: `SUM(E${dau}:E${cuoi})`, result: sNo };
    ws.getCell(r, 6).value = { formula: `SUM(F${dau}:F${cuoi})`, result: sCo };
    ws.getCell(r, 7).value = { formula: `G${r0 + 1}+F${r}-E${r}`, result: (kq.soDuDau || 0) + sCo - sNo };
    r++;
    ws.getCell(r, 4).value = 'Theo sao kê (dòng tổng cuối sao kê)';
    ws.getCell(r, 5).value = kq.tongNo; ws.getCell(r, 6).value = kq.tongCo; ws.getCell(r, 7).value = kq.soDuCuoi;
    r++;
    ws.getCell(r, 4).value = 'Chênh lệch';
    ['E', 'F', 'G'].forEach(L => { ws.getCell(`${L}${r}`).value = { formula: `IF(${L}${r - 1}="","",${L}${r - 2}-${L}${r - 1})` }; });
    for (let rr = r - 2; rr <= r; rr++) for (let c = 1; c <= 14; c++) { const o = ws.getCell(rr, c); o.font = { name: F, bold: true }; o.border = vien; if ([5, 6, 7].includes(c)) o.numFmt = SOK; }
    r += 2;
    ws.getCell(r, 1).value = 'Ghi chú: Số liệu đọc tự động từ file sao kê. Cột "Chênh lệch" = số dư theo sao kê – số dư tính lại; khác 0 hoặc dòng tô vàng là chỗ cần đối chiếu với bản giấy.';
    ws.getCell(r, 1).font = { name: F, italic: true, size: 10 };
    [6, 12, 9, 48, 15, 15, 17, 30, 18, 18, 24, 17, 12, 34].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.autoFilter = { from: { row: r0, column: 1 }, to: { row: cuoi, column: 14 } };
    ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${r0}:${r0}` };

    const t = wb.addWorksheet('Tổng hợp');
    t.getCell('A1').value = 'TỔNG HỢP THEO PHÂN LOẠI';
    t.getCell('A1').font = { name: F, size: 13, bold: true };
    ['Phân loại', 'Số giao dịch', 'Tiền ra (Nợ)', 'Tiền vào (Có)'].forEach((h, i) => { const c = t.getCell(3, i + 1); c.value = h; c.font = { name: F, bold: true }; c.fill = xam; c.border = vien; });
    const loaiCua = g => g.phanLoai || phanLoai(g);
    const loai = [...new Set(kq.gd.map(loaiCua))].sort((a, b) => a.localeCompare(b, 'vi'));
    const rng = `'Sao kê'!$K$${dau}:$K$${cuoi}`;
    loai.forEach((lo, i) => {
      const rr = 4 + i, ds = kq.gd.filter(g => loaiCua(g) === lo);
      t.getCell(rr, 1).value = lo;
      t.getCell(rr, 2).value = { formula: `COUNTIF(${rng},A${rr})`, result: ds.length };
      t.getCell(rr, 3).value = { formula: `SUMIF(${rng},A${rr},'Sao kê'!$E$${dau}:$E$${cuoi})`, result: ds.reduce((s, g) => s + (g.no || 0), 0) };
      t.getCell(rr, 4).value = { formula: `SUMIF(${rng},A${rr},'Sao kê'!$F$${dau}:$F$${cuoi})`, result: ds.reduce((s, g) => s + (g.co || 0), 0) };
    });
    const n = 4 + loai.length;
    t.getCell(n, 1).value = 'Cộng';
    [['B', 2, kq.gd.length], ['C', 3, sNo], ['D', 4, sCo]].forEach(([L, c, res]) => { t.getCell(n, c).value = { formula: `SUM(${L}4:${L}${n - 1})`, result: res }; });
    for (let rr = 4; rr <= n; rr++) for (let c = 1; c <= 4; c++) { const o = t.getCell(rr, c); o.font = { name: F, bold: rr === n }; o.border = vien; if (c > 1) o.numFmt = SOK; }
    [32, 14, 18, 18].forEach((w, i) => { t.getColumn(i + 1).width = w; });
    return wb.xlsx.writeBuffer();
  }

  const api = { bangKe, docBangKe, saoKe, quyCua };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Xuat = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
