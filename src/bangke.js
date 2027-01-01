'use strict';
/* BẢNG KÊ THU MUA 02/TNDN và BẢNG TỔNG HỢP NHẬP KHO của một rừng, ghi ra Excel theo mẫu công ty đang dùng. Hàm thuần.
 * Chỉ chép số từ phiếu cân ĐÃ LƯU của rừng: không suy, không tự điền số cân. Phiếu thiếu số nào thì ô đó để trống và được nêu trong thieu() để bổ sung.
 * File ghi bằng OOXML thuần qua JSZip (SheetJS bản cộng đồng không ghi được khung, phông, canh lề). */
(function (root) {
  const PC = () => (typeof require === 'function' ? require('./phieucan.js') : root.HAKPhieuCan);
  const D = () => (typeof HAKDates !== 'undefined' ? HAKDates : (typeof require === 'function' ? require('./dates.js') : root.HAKDates));
  const TEN_HANG = 'Gỗ Tròn Keo Lai (Acacia hybrid) Controlled Wood';
  const s = v => String(v == null ? '' : v).trim(), up = v => s(v).toLocaleUpperCase('vi');
  const so = v => typeof v === 'number' && isFinite(v) && v > 0;
  const pad = n => String(n).padStart(2, '0');
  const esc = v => String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const cot = i => String.fromCharCode(65 + i);
  const serial = d => Math.round(Date.UTC(d.y, d.m - 1, d.d) / 864e5) + 25569;   // ngày của Excel
  /* đồng/tấn; đơn giá dưới 100.000 là đồng/kg (cùng quy ước với công cụ in phiếu cân) */
  const giaTan = p => so(p.donGia) ? (p.donGia < 100000 ? p.donGia * 1000 : p.donGia) : null;
  const kgOf = p => PC().kgOf(p) || null;
  /* thành tiền ghi trên phiếu; phiếu không ghi thì khối lượng × đơn giá, làm tròn xuống nghìn đồng như phiếu cân */
  const tienOf = p => { if (so(p.thanhTien)) return p.thanhTien; const g = giaTan(p), kg = kgOf(p); return g && kg ? Math.floor(Math.round(kg * g / 1000) / 1000) * 1000 : null; };
  const gio = v => { const m = /^(\d{1,2}):(\d{2})/.exec(s(v)); return m ? pad(+m[1]) + ':' + m[2] : ''; };
  /* phiếu của rừng theo ngày, rồi số phiếu (như mẫu) */
  function phieu(rec) {
    return (rec.pc || []).map((p, i) => ({p, i, d: D().parse(s(p.ngay))})).sort((a, b) => ((a.d ? a.d.key : 1e9) - (b.d ? b.d.key : 1e9)) || s(a.p.soPhieu).localeCompare(s(b.p.soPhieu), 'vi', {numeric: true}) || a.i - b.i);
  }
  /* những gì còn thiếu, theo từng bảng: [chuỗi] */
  function thieu(loai, rec, cty) {
    const i = rec.info || {}, pc = rec.pc || [], out = [], dem = (ten, f) => { const n = pc.filter(f).length; if (n) out.push(ten + ' (' + n + ' phiếu)'); };
    if (!s((cty || {}).ten)) out.push('thông tin công ty (Cài đặt → Công ty)');
    dem('số phiếu', p => !s(p.soPhieu)); dem('ngày cân', p => !D().parse(s(p.ngay))); dem('khối lượng', p => !kgOf(p));
    if (loai === 'tndn') {
      if (!s((cty || {}).mst)) out.push('mã số thuế công ty');
      if (!s(i.cccd)) out.push('CCCD người bán'); if (!s(i.diaChi)) out.push('địa chỉ người bán');
      dem('đơn giá', p => !giaTan(p)); dem('thành tiền', p => !tienOf(p));
    } else { dem('giờ cân', p => !gio(p.gioCan1) || !gio(p.gioCan2)); dem('biển số', p => !s(p.bienSo)); dem('cân lần 1, cân lần 2', p => !so(p.can1) || !so(p.can2)); }
    return out;
  }
  /* kiểu ô: chỉ số trong cellXfs của STYLES */
  const S = {thuong: 0, phai: 1, tieuDe: 2, nghiengGiua: 3, trai: 4, dau: 5, chu: 6, ngay: 7, tan: 8, kg: 9, giua: 10, tong: 11, tongTan: 12, tongKg: 13, giuaDam: 14, giuaNghieng: 15, traiDam: 16, chuTrai: 17};
  const o = (c, v, st, f) => ({c, v, st, f});
  const trong = (a, b, st) => Array.from({length: b - a + 1}, (_, k) => o(a + k, '', st));
  const ngayO = (c, x) => x.d ? o(c, serial(x.d), S.ngay) : o(c, s(x.p.ngay), S.giua);
  const tong = (ds, f) => ds.reduce((t, x) => t + (f(x.p) || 0), 0);
  /* opt: {cty, ngay: 'dd/mm/yyyy', so, tenHang, docTien(n)} */
  function bang02(rec, opt) {
    const i = rec.info || {}, c = opt.cty || {}, n = D().parse(s(opt.ngay)), ds = phieu(rec), H = [], M = [], dong = (h, cells) => { H.push({h, cells}); return H.length; };
    const ca = (h, v, st) => { const r = dong(h, [o(0, v, st)]); M.push('A' + r + ':J' + r); };
    dong(66, [o(6, 'Mẫu số: 02/TNDN\n(Ban hành kèm theo Thông tư số 20/2026/TT-BTC\ncủa Bộ trưởng Bộ Tài chính)', S.phai)]); M.push('G1:J1');
    ca(18, 'BẢNG KÊ THU MUA HÀNG HÓA, DỊCH VỤ KHÔNG CÓ HÓA ĐƠN', S.tieuDe);
    ca(17, n ? '(Ngày ' + pad(n.d) + ' Tháng ' + pad(n.m) + ' Năm ' + n.y + ')' : '(Ngày …… Tháng …… Năm ………)', S.nghiengGiua);
    ca(17, '- Tên doanh nghiệp: ' + up(c.ten), S.trai); ca(17, '- Mã số thuế: ' + s(c.mst), S.trai); ca(17, '- Địa chỉ: ' + s(c.diaChi), S.trai);
    ca(17, '- Số điện thoại: ' + s(c.sdt), S.trai); ca(17, '- Địa chỉ nơi tổ chức thu mua: ' + s(c.diaChiThuMua || c.diaChi), S.trai); dong(10, []);
    dong(48, ['Ngày tháng năm mua hàng', 'Tên người bán', 'Địa chỉ', 'Số CCCD', 'Số Điện thoại (nếu có)', 'Tên hàng hóa, dịch vụ', 'Số lượng, trọng lượng (tấn)', 'Đơn giá', 'Tổng giá thanh toán', 'Ghi chú'].map((v, k) => o(k, v, S.dau)));
    dong(16, Array.from({length: 10}, (_, k) => o(k, k + 1, S.dau)));
    const a = H.length + 1;
    ds.forEach(x => { const kg = kgOf(x.p), g = giaTan(x.p), t = tienOf(x.p);
      dong(39, [ngayO(0, x), o(1, up(i.ten), S.chu), o(2, s(i.diaChi), S.chu), o(3, s(i.cccd), S.giua), o(4, s(i.sdt), S.giua), o(5, opt.tenHang || TEN_HANG, S.chu), o(6, kg ? kg / 1000 : '', S.tan), o(7, g || '', S.kg), o(8, t || '', S.kg), o(9, s(x.p.soPhieu), S.giua)]); });
    const b = H.length, tien = tong(ds, tienOf), T = (c0, v) => b >= a ? o(c0, v, c0 === 6 ? S.tongTan : S.tongKg, 'SUM(' + cot(c0) + a + ':' + cot(c0) + b + ')') : o(c0, 0, S.tongKg);
    dong(27, [o(0, 'TỔNG CỘNG', S.tong), ...trong(1, 5, S.tong), T(6, tong(ds, kgOf) / 1000), o(7, '', S.tong), T(8, tien), o(9, '', S.tong)]);
    let r = dong(38, [o(0, 'Tổng giá trị hàng hóa, dịch vụ mua vào (bằng chữ):', S.chu), ...trong(1, 3, S.chu), o(4, tien && opt.docTien ? opt.docTien(tien) : '', S.chu), ...trong(5, 9, S.chu)]); M.push('A' + r + ':D' + r, 'E' + r + ':J' + r);
    const ky = (h, x, y, sx, sy) => { const q = dong(h, [o(0, x, sx), o(5, y, sy)]); M.push('A' + q + ':C' + q, 'F' + q + ':J' + q); };
    ky(24, '', n ? 'Ngày ' + pad(n.d) + ' tháng ' + pad(n.m) + ' năm ' + n.y : 'Ngày …… tháng …… năm ………', S.giuaNghieng, S.giuaNghieng);
    ky(18, 'Người lập bảng kê', 'Người đại diện hoặc người được ủy quyền của doanh nghiệp', S.giuaDam, S.giuaDam); ky(18, '(Ký, ghi rõ họ tên)', '(Ký tên, đóng dấu)', S.giuaNghieng, S.giuaNghieng);
    dong(22, []); dong(22, []); dong(22, []); ky(18, up(c.nguoiLap), up(c.nguoiDaiDien), S.giuaDam, S.giuaDam);
    return {rows: H, merges: M, cols: [14, 25, 33, 16, 16, 27, 13, 14, 17, 18], tieuDe: '$10:$11'};
  }
  function bangNhapKho(rec, opt) {
    const i = rec.info || {}, c = opt.cty || {}, n = D().parse(s(opt.ngay)), ds = phieu(rec), H = [], M = [], dong = (h, cells) => { H.push({h, cells}); return H.length; };
    const ma = x => s(x.p.soPhieu).split('/')[0], tt = tong(ds, kgOf) / 1000;
    dong(18, [o(0, up(c.ten), S.traiDam)]); M.push('A1:J1'); dong(24, [o(0, 'BẢNG TỔNG HỢP NHẬP KHO', S.tieuDe)]); M.push('A2:L2');
    dong(18, [o(0, 'Thống kê ngày ' + (n ? pad(n.d) + '/' + pad(n.m) + '/' + n.y : '……/……/………') + (ds.length ? ', từ phiếu cân ' + ma(ds[0]) + ' tới phiếu cân ' + ma(ds[ds.length - 1]) : ''), S.trai), o(9, 'Số: ' + (s(opt.so) || '……………'), S.trai)]);
    dong(18, [o(0, 'Tổng số: ' + ds.length + ' xe; Tổng KL hàng: ' + String(Math.round(tt * 1000) / 1000).replace('.', ',') + ' tấn', S.trai)]); dong(10, []);
    dong(48, ['STT', 'Số phiếu cân', 'Ngày cân', 'Giờ vào', 'Giờ ra', 'Biển số', 'Trọng lượng xe & hàng (kg)', 'Trọng lượng xe (kg)', 'Trọng lượng hàng (kg)', 'NHÀ CUNG CẤP', 'Nguồn gốc', 'TÊN HÀNG'].map((v, k) => o(k, v, S.dau)));
    const a = H.length + 1, kg = v => so(v) ? v : '';
    ds.forEach((x, k) => dong(34, [o(0, k + 1, S.giua), o(1, s(x.p.soPhieu), S.giua), ngayO(2, x), o(3, gio(x.p.gioCan1), S.giua), o(4, gio(x.p.gioCan2), S.giua), o(5, s(x.p.bienSo), S.giua), o(6, kg(x.p.can1), S.kg), o(7, kg(x.p.can2), S.kg), o(8, kgOf(x.p) || '', S.kg),
      o(9, up(i.ten), S.chu), o(10, s(i.diaDiem), S.chu), o(11, opt.tenHang || TEN_HANG, S.chu)]));
    const b = H.length;
    dong(24, [o(0, '', S.tong), o(1, 'TỔNG CỘNG', S.tong), ...trong(2, 7, S.tong), b >= a ? o(8, Math.round(tt * 1000), S.tongKg, 'SUBTOTAL(109,I' + a + ':I' + b + ')') : o(8, 0, S.tongKg), ...trong(9, 11, S.tong)]);
    const dm = ds.filter(x => x.p.canDm).map(x => s(x.p.soPhieu) + ' (theo ' + PC().nguonXe(x.p) + ')');
    if (dm.length) { const t = 'Ghi chú: các phiếu sau lấy trọng lượng xe từ lần cân khác của xe hoặc từ danh mục xe, trọng lượng xe & hàng = trọng lượng hàng + trọng lượng xe: ' + dm.join(', ') + '.', q = dong(18 * Math.ceil(t.length / 170), [o(0, t, S.chuTrai)]); M.push('A' + q + ':L' + q); }
    const ky = (h, x, y, st) => { const q = dong(h, [o(1, x, st), o(10, y, st)]); M.push('B' + q + ':E' + q, 'K' + q + ':L' + q); };
    ky(24, '', n ? 'Ngày ' + pad(n.d) + ' tháng ' + pad(n.m) + ' năm ' + n.y : 'Ngày …… tháng …… năm ………', S.giuaNghieng); ky(18, 'Người duyệt', 'Người kiểm tra', S.giuaDam);
    dong(22, []); dong(22, []); dong(22, []); ky(18, up(c.nguoiDaiDien), up(c.nguoiLap), S.giuaDam);
    return {rows: H, merges: M, cols: [6, 17, 12, 9, 9, 13, 14, 12, 13, 25, 33, 30], tieuDe: '$6:$6'};
  }
  const X = (font, num, border, h, wrap) => '<xf numFmtId="' + num + '" fontId="' + font + '" fillId="0" borderId="' + border + '" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment' + (h ? ' horizontal="' + h + '"' : '') + ' vertical="center"' + (wrap ? ' wrapText="1"' : '') + '/></xf>';
  const XFS = [X(0, 0, 0), X(2, 0, 0, 'right', 1), X(3, 0, 0, 'center'), X(2, 0, 0, 'center'), X(0, 0, 0, 'left'), X(1, 0, 1, 'center', 1), X(0, 0, 1, 'left', 1), X(0, 166, 1, 'center'), X(0, 164, 1, 'right'), X(0, 3, 1, 'right'), X(0, 49, 1, 'center', 1),
    X(1, 0, 1, 'left'), X(1, 164, 1, 'right'), X(1, 3, 1, 'right'), X(1, 0, 0, 'center', 1), X(2, 0, 0, 'center'), X(1, 0, 0, 'left'), X(0, 0, 0, 'left', 1)];
  const canh = k => '<' + k + ' style="thin"><color auto="1"/></' + k + '>', F = (t, z) => '<font>' + t + '<sz val="' + z + '"/><name val="Times New Roman"/><family val="1"/></font>';
  const DAU = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', RN = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const STYLES = DAU + '<styleSheet xmlns="' + NS + '"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.000"/><numFmt numFmtId="166" formatCode="dd/mm/yyyy"/></numFmts><fonts count="4">' + F('', 12) + F('<b/>', 12) + F('<i/>', 12) + F('<b/>', 14) +
    '</fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>' + ['left', 'right', 'top', 'bottom'].map(canh).join('') +
    '<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="' + XFS.length + '">' + XFS.join('') + '</cellXfs></styleSheet>';
  const oXml = (c, r) => { const h = '<c r="' + cot(c.c) + r + '" s="' + (c.st || 0) + '"'; if (c.f) return h + '><f>' + esc(c.f) + '</f><v>' + c.v + '</v></c>'; if (c.v === '' || c.v == null) return h + '/>';
    return typeof c.v === 'number' ? h + '><v>' + c.v + '</v></c>' : h + ' t="inlineStr"><is><t xml:space="preserve">' + esc(c.v) + '</t></is></c>'; };
  const trang = b => DAU + '<worksheet xmlns="' + NS + '"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols>' +
    b.cols.map((w, k) => '<col min="' + (k + 1) + '" max="' + (k + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' + b.rows.map((r, k) => '<row r="' + (k + 1) + '" ht="' + r.h + '" customHeight="1">' + r.cells.map(c => oXml(c, k + 1)).join('') + '</row>').join('') +
    '</sheetData><mergeCells count="' + b.merges.length + '">' + b.merges.map(m => '<mergeCell ref="' + m + '"/>').join('') + '</mergeCells><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/><headerFooter><oddFooter>&amp;RTrang &amp;P / &amp;N</oddFooter></headerFooter></worksheet>';
  /* tên trang tính hợp lệ của Excel: bỏ []:*?/\ và dấu nháy, tối đa 31 ký tự */
  const tenTrang = t => s(t).replace(/[[\]:*?/\\']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31).trim() || 'Bang ke';
  const LOAI = {tndn: {dung: bang02, ten: 'Bảng kê thu mua 02/TNDN', file: 'Bang_ke_02_TNDN'}, nhapkho: {dung: bangNhapKho, ten: 'Bảng tổng hợp nhập kho', file: 'Bang_tong_hop_nhap_kho'}};
  async function xlsx(loai, rec, opt, JSZip) {
    const L = LOAI[loai]; if (!L) throw new Error('Không có bảng kê: ' + loai);
    const b = L.dung(rec, opt || {}), ten = tenTrang((rec.info || {}).ten || (rec.info || {}).maRung), z = new JSZip(), q = "'" + ten + "'";
    z.file('[Content_Types].xml', DAU + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + CT +
      'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + CT + 'worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="' + CT + 'styles+xml"/></Types>');
    const rel = ds => DAU + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ds.map(([t, d], k) => '<Relationship Id="rId' + (k + 1) + '" Type="' + RN + '/' + t + '" Target="' + d + '"/>').join('') + '</Relationships>';
    z.file('_rels/.rels', rel([['officeDocument', 'xl/workbook.xml']])); z.file('xl/_rels/workbook.xml.rels', rel([['worksheet', 'worksheets/sheet1.xml'], ['styles', 'styles.xml']]));
    z.file('xl/workbook.xml', DAU + '<workbook xmlns="' + NS + '" xmlns:r="' + RN + '"><sheets><sheet name="' + esc(ten) + '" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">' + esc(q) + '!' + b.tieuDe + '</definedName></definedNames></workbook>');
    z.file('xl/styles.xml', STYLES); z.file('xl/worksheets/sheet1.xml', trang(b));
    return z.generateAsync({type: 'uint8array', compression: 'DEFLATE'});
  }
  const api = {LOAI, TEN_HANG, phieu, giaTan, tienOf, thieu, xlsx};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HAKBangKe = api;
})(typeof self !== 'undefined' ? self : this);
