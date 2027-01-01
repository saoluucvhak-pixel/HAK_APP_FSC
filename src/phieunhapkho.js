'use strict';
/* 3.9.26: PHIẾU NHẬP KHO theo TỪNG PHIẾU CÂN của một rừng, ghi ra Word (.docx), HAI phiếu trên một trang dọc như phiếu cân, khổ giấy lỗ 240 × 279 mm hoặc A4.
 * Bố cục theo phiếu nhập kho công ty đang dùng (khách vãng lai): tên và địa chỉ công ty; PHIẾU NHẬP KHO, ngày, số, Nợ/Có;
 * người giao, nhập tại kho, địa điểm, người bán; bảng STT, Hàng hóa, Mã số, ĐVT, Số lượng (Chứng từ, Thực nhập), Đơn giá, Thành tiền;
 * tổng tiền bằng chữ; ký Người lập phiếu, Người giao hàng, Thủ kho, Giám đốc.
 * Hàm thuần: chỉ chép số từ phiếu cân ĐÃ LƯU (cùng cách tính với Bảng kê 02/TNDN, src/bangke.js). Thiếu số nào thì để chấm ghi tay và nêu trong thieu().
 * File ghi bằng OOXML thuần qua JSZip (truyền vào), như src/bangke.js. */
(function (root) {
  const BK = () => (typeof require === 'function' ? require('./bangke.js') : root.HAKBangKe);
  const PC = () => (typeof require === 'function' ? require('./phieucan.js') : root.HAKPhieuCan);
  const D = () => (typeof HAKDates !== 'undefined' ? HAKDates : (typeof require === 'function' ? require('./dates.js') : root.HAKDates));
  const s = v => String(v == null ? '' : v).trim(), up = v => s(v).toLocaleUpperCase('vi');
  const pad = n => String(n).padStart(2, '0');
  const CHAM = '……………………', CHAM_NGAN = '…………';
  const esc = v => String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  /* số kiểu Việt Nam: 24.109.000 và 20,260 (tấn, 3 chữ số lẻ như bảng phiếu cân) */
  const nhom = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const FMT = {tan: kg => { const [a, b] = (kg / 1000).toFixed(3).split('.'); return nhom(a) + ',' + b; }, tien: n => nhom(Math.round(n))};
  const kgOf = p => PC().kgOf(p) || null;
  /* Số phiếu nhập của phiếu thứ k (0 = phiếu đầu): tăng số đầu tiên ("1/012027/KL" → "2/012027/KL"); không có số đầu thì tăng nhóm số cuối ("PNK-009" → "PNK-010"). Giữ số chữ số. */
  function soThu(mau, k) {
    const t = s(mau); if (!t) return '';
    const tang = (d) => { const n = String(Number(d) + k); return n.length < d.length ? n.padStart(d.length, '0') : n; };
    let m = /^(\d+)([^]*)$/.exec(t); if (m) return tang(m[1]) + m[2];
    m = /^([^]*?)(\d+)(\D*)$/.exec(t); if (m) return m[1] + tang(m[2]) + m[3];
    return k ? t + '-' + (k + 1) : t;
  }
  /* những gì còn thiếu để in đủ phiếu: [chuỗi] */
  function thieu(rec, cty) {
    const i = rec.info || {}, pc = rec.pc || [], c = cty || {}, out = [], dem = (ten, f) => { const n = pc.filter(f).length; if (n) out.push(ten + ' (' + n + ' phiếu)'); };
    if (!s(c.ten)) out.push('tên công ty (Cài đặt → Công ty)'); if (!s(c.diaChi)) out.push('địa chỉ công ty');
    if (!s(i.ten)) out.push('tên người bán (chủ rừng)');
    dem('số phiếu cân', p => !s(p.soPhieu)); dem('ngày cân', p => !D().parse(s(p.ngay))); dem('khối lượng', p => !kgOf(p));
    dem('đơn giá', p => !BK().giaTan(p)); dem('thành tiền', p => !BK().tienOf(p));
    return out;
  }
  /* Dữ liệu từng trang (không phụ thuộc Word, dùng cho kiểm thử và cho file) */
  function trang(rec, opt) {
    const o = opt || {}, i = rec.info || {}, c = o.cty || {}, f = {...FMT, ...(o.fmt || {})};
    return BK().phieu(rec).map((x, k) => {
      const p = x.p, kg = kgOf(p), gia = BK().giaTan(p), tien = BK().tienOf(p);
      return {
        cty: up(c.ten), diaChiCty: s(c.diaChi), ngay: x.d ? pad(x.d.d) + '/' + pad(x.d.m) + '/' + x.d.y : s(p.ngay), so: soThu(o.soDau, k),
        nguoiGiao: s(o.nguoiGiao), soPhieuCan: s(p.soPhieu), bienSo: s(p.bienSo),
        kho: s(o.kho) || (s(c.ten) ? 'Kho nguyên liệu ' + up(c.ten) : ''), diaDiem: s(c.diaChiThuMua || c.diaChi), nguoiBan: up(i.ten),
        tenHang: s(o.tenHang) || BK().TEN_HANG, tan: kg ? f.tan(kg) : '', gia: gia ? f.tien(gia) : '', tien: tien ? f.tien(tien) : '',
        chu: tien && o.docTien ? s(o.docTien(tien)).replace(/\.$/, '') : '',
        ky: [s(c.nguoiLap), s(o.nguoiGiao), s(o.thuKho), s(c.nguoiDaiDien)]
      };
    });
  }
  /* ===== OOXML ===== */
  const R = (t, o = {}) => '<w:r><w:rPr>' + (o.b ? '<w:b/>' : '') + (o.i ? '<w:i/>' : '') + (o.sz ? '<w:sz w:val="' + o.sz + '"/><w:szCs w:val="' + o.sz + '"/>' : '') + '</w:rPr><w:t xml:space="preserve">' + esc(t) + '</w:t></w:r>';
  const Pr = (runs, o = {}) => '<w:p><w:pPr>' + (o.keep ? '<w:keepNext/>' : '') + '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 60 : o.after) + '" w:line="264" w:lineRule="auto"/>' +
    (o.ind ? '<w:ind w:left="' + o.ind + '"/>' : '') + '<w:jc w:val="' + (o.jc || 'left') + '"/></w:pPr>' + (Array.isArray(runs) ? runs.join('') : runs || '') + '</w:p>';
  const VIEN = b => '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => b ? '<w:' + k + ' w:val="single" w:sz="4" w:space="0" w:color="000000"/>' : '<w:' + k + ' w:val="nil"/>').join('') + '</w:tblBorders>';
  /* ô: {w, p: [đoạn], span, vm: 'restart'|'cont', va} */
  const O = c => '<w:tc><w:tcPr><w:tcW w:w="' + c.w + '" w:type="dxa"/>' + (c.span > 1 ? '<w:gridSpan w:val="' + c.span + '"/>' : '') + (c.vm === 'restart' ? '<w:vMerge w:val="restart"/>' : c.vm ? '<w:vMerge/>' : '') +
    '<w:vAlign w:val="' + (c.va || 'center') + '"/></w:tcPr>' + ((c.p && c.p.length) ? c.p.join('') : Pr('', {after: 0})) + '</w:tc>';
  const B = (widths, rows, vien) => '<w:tbl><w:tblPr><w:tblW w:w="' + widths.reduce((a, b) => a + b, 0) + '" w:type="dxa"/><w:jc w:val="center"/>' + VIEN(vien) + '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
    widths.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>' + rows.map(r => '<w:tr><w:trPr><w:cantSplit/>' + (r.h ? '<w:trHeight w:val="' + r.h + '"/>' : '') + '</w:trPr>' + r.o.join('') + '</w:tr>').join('') + '</w:tbl>';
  /* Hai phiếu trên một trang dọc (như phiếu cân): mỗi phiếu nằm trong một hàng bảng cao CỐ ĐỊNH nửa trang, nên phiếu thứ hai luôn bắt đầu ở giữa trang,
   * giữa hai phiếu có đường cắt nét đứt. Khổ giấy chọn như công cụ in phiếu cân: giấy lỗ 240 × 279 mm (mặc định) hoặc A4 210 × 297 mm. Đơn vị twip (1 mm = 56,7).
   *  - A4: lề trên/dưới 567 (1 cm): vùng in 16838 − 1134 = 15704; hai hàng 7800 = 15600.
   *  - Giấy lỗ: rộng 13606, cao 15817; vùng in 187,5 mm như phiếu cân (10630), lề trái/phải 1488 (26,25 mm, ngoài dải lỗ); lề trên/dưới 454 (8 mm): 14909; hai hàng 7420 = 14840.
   * Phần dư dành cho đoạn cuối bắt buộc của Word (cao 1 pt). Giấy lỗ thấp hơn nên bỏ dòng trống dưới tiêu đề và bớt chỗ ký tay. */
  const GIAY = {
    '240x279': {ten: 'Giấy lỗ 240 × 279 mm', w: 13606, h: 15817, tp: 1488, td: 454, cao: 7420, dem: 120, trong: false, ky: 700},
    '210x297': {ten: 'A4 210 × 297 mm', w: 11906, h: 16838, tp: 1000, td: 567, cao: 7800, dem: 170, trong: true, ky: 800}};
  const giayOf = k => GIAY[k] || GIAY['240x279'];
  const W0 = [600, 2506, 800, 650, 1200, 1200, 1350, 1600];   // cột bảng hàng ở vùng in 9906 (A4), giãn theo vùng in của khổ giấy
  const gian = (ws, rong) => { const tong = ws.reduce((a, b) => a + b, 0), r = ws.map(w => Math.round(w * rong / tong)); r[1] += rong - r.reduce((a, b) => a + b, 0); return r; };
  const giua = (t, o) => Pr(R(t, o), {jc: 'center', after: 0}), phai = (t, o) => Pr(R(t, o), {jc: 'right', after: 0}), trai = (t, o) => Pr(R(t, o), {after: 0});
  function phieuXml(t, g) {
    const out = [], RONG = g.w - 2 * g.tp, W = gian(W0, RONG), H3 = gian([2600, 4706, 2600], RONG), K = gian([2476, 2477, 2476, 2477], RONG), cot = Math.round(28 * W[1] / 2506);
    out.push(Pr(R(t.cty || CHAM + CHAM, {b: true, sz: 24}), {after: 0}), Pr(R(t.diaChiCty || CHAM + CHAM, {sz: 19}), {after: 60}));
    const ben = [trai('Nợ: ' + '.'.repeat(30), {sz: 19}), trai('Có: ' + '.'.repeat(30), {sz: 19})];
    out.push(B(H3, [{o: [O({w: H3[0], p: []}), O({w: H3[1], p: [giua('PHIẾU NHẬP KHO', {b: true, sz: 28}), giua('Ngày ' + (t.ngay || CHAM_NGAN), {b: true}), giua('Số: ' + (t.so || CHAM), {b: true})]}), O({w: H3[2], p: ben})]}], false));
    const dong = (nhan, gt, o = {}) => Pr([R(nhan, {i: o.i}), R(gt, {i: o.i, b: o.b})], {after: 0});
    out.push(g.trong ? Pr('', {after: 40}) : '', dong('Họ và tên người giao: ', t.nguoiGiao || CHAM + CHAM),
      dong('Theo phiếu cân số: ', (t.soPhieuCan || CHAM_NGAN) + ' ngày ' + (t.ngay || CHAM_NGAN) + (t.bienSo ? ', xe ' + t.bienSo : '')),
      dong('Nhập tại kho: ', (t.kho || CHAM + CHAM) + ';'), dong('Địa điểm: ', t.diaDiem || CHAM + CHAM), Pr([R('Người bán (khách vãng lai): ', {i: true}), R(t.nguoiBan || CHAM + CHAM, {i: true})], {after: 40}));
    const h = (txt, w, x) => O({w, ...x, p: [giua(txt, {b: true})]}), n = (txt, w) => O({w, p: [giua(txt)]});
    /* khung phiếu cao cố định: tên hàng dài (quá 2 dòng trong cột, khoảng 28 ký tự một dòng) thì bớt chỗ ký tay, quá 5 dòng thì thu nhỏ chữ, để dòng tên người ký không bị cắt */
    const dongHang = Math.ceil((t.tenHang || '').length / cot), nho = dongHang > 5, khoangKy = nho ? 300 : Math.max(300, g.ky - Math.max(0, dongHang - 2) * 260);
    out.push(B(W, [
      {h: 300, o: [h('STT', W[0], {vm: 'restart'}), h('Hàng hóa', W[1], {vm: 'restart'}), h('Mã số', W[2], {vm: 'restart'}), h('ĐVT', W[3], {vm: 'restart'}), h('Số lượng', W[4] + W[5], {span: 2}), h('Đơn giá', W[6], {vm: 'restart'}), h('Thành tiền', W[7], {vm: 'restart'})]},
      {h: 300, o: [O({w: W[0], vm: 'cont'}), O({w: W[1], vm: 'cont'}), O({w: W[2], vm: 'cont'}), O({w: W[3], vm: 'cont'}), h('Chứng từ', W[4]), h('Thực nhập', W[5]), O({w: W[6], vm: 'cont'}), O({w: W[7], vm: 'cont'})]},
      {o: ['A', 'B', 'C', 'D', '1', '2', '3', '4'].map((x, k) => n(x, W[k]))},
      {h: 340, o: [n('01', W[0]), O({w: W[1], p: [trai(t.tenHang, {sz: nho ? 16 : 0})]}), n('', W[2]), n('Tấn', W[3]), O({w: W[4], p: [phai(t.tan)]}), O({w: W[5], p: [phai(t.tan)]}), O({w: W[6], p: [phai(t.gia)]}), O({w: W[7], p: [phai(t.tien)]})]},
      {h: 320, o: [O({w: W[0] + W[1] + W[2] + W[3], span: 4, p: [phai('Cộng', {b: true})]}), O({w: W[4]}), O({w: W[5]}), O({w: W[6]}), O({w: W[7], p: [phai(t.tien, {b: true})]})]}
    ], true));
    out.push(Pr([R('Tổng số tiền (viết bằng chữ): '), R(t.chu || CHAM + CHAM + CHAM)], {before: 40, after: 80}));
    const ky = ['Người lập phiếu', 'Người giao hàng', 'Thủ kho', 'Giám đốc'], kd = ['(Ký, họ tên)', '(Ký, họ tên)', '(Ký, họ tên)', '(Ký, họ tên, đóng dấu)'];
    out.push(B(K, [{o: K.map((w, k) => O({w, p: [giua(ky[k], {b: true}), giua(kd[k], {i: true})], va: 'top'}))}, {h: khoangKy, o: K.map(w => O({w}))}, {o: K.map((w, k) => O({w, p: [giua(t.ky[k], {b: true})]}))}], false));
    return out.join('');
  }
  /* bảng ngoài: mỗi phiếu một hàng cao đúng CAO, không tách trang; đường nét đứt giữa các hàng là chỗ cắt */
  function khungXml(ds, g) {
    const RONG = g.w - 2 * g.tp, CAO = g.cao;
    const bd = '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="dashed" w:sz="6" w:space="0" w:color="808080"/><w:insideV w:val="nil"/></w:tblBorders>';
    return '<w:tbl><w:tblPr><w:tblW w:w="' + RONG + '" w:type="dxa"/><w:jc w:val="center"/>' + bd + '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="' + g.dem + '" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      '<w:tblGrid><w:gridCol w:w="' + RONG + '"/></w:tblGrid>' + ds.map(t => '<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="' + CAO + '" w:hRule="exact"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="' + RONG + '" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>' + phieuXml(t, g) + Pr('', {after: 0}) + '</w:tc></w:tr>').join('') + '</w:tbl>';
  }
  const DAU = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const STYLES = DAU + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>';
  function documentXml(ds, giay) {
    const g = giayOf(giay);
    const body = ds.length ? khungXml(ds, g) + '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>' : Pr(R('Rừng này chưa có phiếu cân.'));
    return DAU + '<w:document ' + NS + '><w:body>' + body + '<w:sectPr><w:pgSz w:w="' + g.w + '" w:h="' + g.h + '"/><w:pgMar w:top="' + g.td + '" w:right="' + g.tp + '" w:bottom="' + g.td + '" w:left="' + g.tp + '" w:header="284" w:footer="284" w:gutter="0"/></w:sectPr></w:body></w:document>';
  }
  /* opt: {cty, soDau, nguoiGiao, thuKho, kho, tenHang, giay: '240x279' | '210x297', docTien(n), fmt: {tan(kg), tien(n)}} → Uint8Array (.docx) */
  async function docx(rec, opt, JSZip) {
    const z = new JSZip(), ct = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
    z.file('[Content_Types].xml', DAU + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="' + ct + 'document.main+xml"/><Override PartName="/word/styles.xml" ContentType="' + ct + 'styles+xml"/></Types>');
    z.file('_rels/.rels', DAU + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file('word/_rels/document.xml.rels', DAU + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    z.file('word/styles.xml', STYLES); z.file('word/document.xml', documentXml(trang(rec, opt), (opt || {}).giay));
    return z.generateAsync({type: 'uint8array', compression: 'DEFLATE'});
  }
  const api = {soThu, thieu, trang, docx, documentXml, GIAY, FILE: 'Phieu_nhap_kho'};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HAKPhieuNhapKho = api;
})(typeof self !== 'undefined' ? self : this);
