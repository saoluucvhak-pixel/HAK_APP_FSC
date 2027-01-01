'use strict';
/* 3.9.26: Phiếu nhập kho theo từng phiếu cân (src/phieunhapkho.js), file Word mỗi phiếu cân một trang. Dữ liệu giả. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), JSZip = require('jszip');
const PNK = require('../src/phieunhapkho');

const rec = {info: {ten: 'Nguyễn Văn Một', maRung: 'R-1'}, pc: [
  {soPhieu: 'PA2', ngay: '06/10/2026', bienSo: '92C-67890', can1: 13750, can2: 4500, klKg: 9250, donGia: 1700000},
  {soPhieu: 'PA1', ngay: '05/10/2026', bienSo: '92C-12345', can1: 17050, can2: 4550, klKg: 12500, donGia: 1700, thanhTien: 21250000},
  {soPhieu: 'PA3', ngay: '07/10/2026', bienSo: '92C-12345', kl: 8}]};
const cty = {ten: 'Công ty Thử & Con', diaChi: 'Cụm CN Quế Cường', nguoiLap: 'Trần Thị Lập', nguoiDaiDien: 'Nguyễn Văn Diện'};
const opt = {cty, soDau: '1/102026/KL', nguoiGiao: 'Nguyễn Thị Giao', thuKho: 'Lê Văn Kho', docTien: n => 'chữ ' + n + '.'};

test('số phiếu nhập tăng theo thứ tự: số đầu, nếu không có thì nhóm số cuối; giữ số chữ số; trống thì để ghi tay', () => {
  assert.deepEqual([0, 1, 9].map(k => PNK.soThu('1/012027/KL', k)), ['1/012027/KL', '2/012027/KL', '10/012027/KL']);
  assert.deepEqual([0, 1].map(k => PNK.soThu('PNK-009', k)), ['PNK-009', 'PNK-010']);
  assert.equal(PNK.soThu('007/NK', 3), '010/NK'); assert.equal(PNK.soThu('', 2), ''); assert.equal(PNK.soThu('NK', 1), 'NK-2');
});
test('mỗi phiếu cân một trang, xếp theo ngày cân; số, khối lượng, đơn giá, thành tiền chép từ phiếu như bảng kê 02/TNDN', () => {
  const t = PNK.trang(rec, opt);
  assert.deepEqual(t.map(x => [x.soPhieuCan, x.ngay, x.so]), [['PA1', '05/10/2026', '1/102026/KL'], ['PA2', '06/10/2026', '2/102026/KL'], ['PA3', '07/10/2026', '3/102026/KL']]);
  assert.deepEqual(t.map(x => [x.tan, x.gia, x.tien]), [['12,500', '1.700.000', '21.250.000'], ['9,250', '1.700.000', '15.725.000'], ['8,000', '', '']]);   // đồng/kg đổi ra tấn; tiền làm tròn xuống nghìn
  assert.equal(t[0].chu, 'chữ 21250000'); assert.equal(t[2].chu, '');
  assert.deepEqual(t[0].ky, ['Trần Thị Lập', 'Nguyễn Thị Giao', 'Lê Văn Kho', 'Nguyễn Văn Diện']);
  assert.equal(t[0].kho, 'Kho nguyên liệu CÔNG TY THỬ & CON'); assert.equal(PNK.trang(rec, {...opt, kho: 'Kho bãi Quế Cường'})[0].kho, 'Kho bãi Quế Cường');
  assert.equal(t[0].nguoiBan, 'NGUYỄN VĂN MỘT'); assert.equal(t[0].bienSo, '92C-12345');
});
test('còn thiếu: nêu đúng phần thiếu để bổ sung', () => {
  assert.deepEqual(PNK.thieu(rec, cty), ['đơn giá (1 phiếu)', 'thành tiền (1 phiếu)']);
  assert.deepEqual(PNK.thieu({info: {}, pc: [{}]}, {}).slice(0, 4), ['tên công ty (Cài đặt → Công ty)', 'địa chỉ công ty', 'tên người bán (chủ rừng)', 'số phiếu cân (1 phiếu)']);
});
test('khổ giấy như phiếu cân: mặc định giấy lỗ 240 × 279 mm, chọn được A4; hai phiếu một trang vừa vùng in của khổ đó', () => {
  assert.deepEqual(Object.keys(PNK.GIAY), ['240x279', '210x297']);
  for (const [giay, w, h] of [[undefined, 13606, 15817], ['240x279', 13606, 15817], ['210x297', 11906, 16838], ['khác', 13606, 15817]]) {
    const x = PNK.documentXml(PNK.trang(rec, opt), giay), m = /<w:pgSz w:w="(\d+)" w:h="(\d+)"\/><w:pgMar w:top="(\d+)" w:right="(\d+)" w:bottom="(\d+)" w:left="(\d+)"/.exec(x);
    assert.deepEqual([+m[1], +m[2]], [w, h], String(giay));
    const cao = [...x.matchAll(/<w:trHeight w:val="(\d+)" w:hRule="exact"\/>/g)].map(k => +k[1]), rong = w - +m[4] - +m[6];
    assert.ok(2 * cao[0] <= h - +m[3] - +m[5] - 60, 'hai phiếu vừa một trang ' + giay); assert.ok(+m[4] >= 1000 && +m[6] >= 1000, 'lề ngoài dải lỗ');
    assert.ok(x.includes('<w:tblW w:w="' + rong + '" w:type="dxa"/>'), 'bảng rộng đúng vùng in ' + giay);
  }
  assert.equal(13606 - 2 * 1488, 10630, 'giấy lỗ: vùng in 187,5 mm như phiếu cân');
});
test('file Word: hai phiếu một trang (mỗi phiếu một hàng cao đúng nửa trang, không tách trang), đủ các phần của mẫu, ký tự đặc biệt được thoát', async () => {
  const z = await JSZip.loadAsync(await PNK.docx(rec, {...opt, giay: '210x297'}, JSZip)), x = await z.file('word/document.xml').async('string');
  assert.match(x, /<w:pgSz w:w="11906" w:h="16838"\/>/); assert.ok(!/pageBreakBefore/.test(x));
  const cao = [...x.matchAll(/<w:trHeight w:val="(\d+)" w:hRule="exact"\/>/g)].map(m => +m[1]), m = /<w:pgMar w:top="(\d+)"[^>]* w:bottom="(\d+)"/.exec(x);
  assert.equal(cao.length, 3); assert.ok(2 * cao[0] < 16838 - +m[1] - +m[2] - 60, 'hai phiếu vừa một trang A4'); assert.ok(cao[0] > 7000);
  assert.match(x, /<w:cantSplit\/><w:trHeight w:val="\d+" w:hRule="exact"\/>/); assert.match(x, /<w:insideH w:val="dashed"/);
  assert.equal((x.match(/PHIẾU NHẬP KHO/g) || []).length, 3);
  const chu = x.replace(/<[^>]+>/g, '');
  for (const s of ['Nợ: ', 'Có: ', 'Số: 1/102026/KL', 'Họ và tên người giao: Nguyễn Thị Giao', 'Theo phiếu cân số: PA1 ngày 05/10/2026, xe 92C-12345', 'Nhập tại kho: Kho nguyên liệu CÔNG TY THỬ &amp; CON;', 'Người bán (khách vãng lai): NGUYỄN VĂN MỘT',
    'Chứng từ', 'Thực nhập', 'Tổng số tiền (viết bằng chữ): chữ 21250000', 'Người lập phiếu', 'Người giao hàng', 'Thủ kho', 'Giám đốc', '(Ký, họ tên, đóng dấu)']) assert.ok(chu.includes(s), s);
  assert.ok(!/Ghi chú/.test(chu), 'phiếu nhập kho không in ghi chú (như các bản in từ 3.9.25)');
  assert.ok(z.file('word/styles.xml') && z.file('[Content_Types].xml') && z.file('word/_rels/document.xml.rels'));
});
test('tên hàng dài: bớt chỗ ký tay, quá dài thì thu nhỏ chữ, để khung nửa trang không cắt dòng tên người ký', () => {
  const gap = ten => +/<w:trHeight w:val="(\d+)"\/><\/w:trPr>(?:<w:tc>(?:(?!<\/w:tc>)[^])*<\/w:tc>){4}<\/w:tr><w:tr><w:trPr><w:cantSplit\/><\/w:trPr>(?:(?!<\/w:tr>)[^])*Trần Thị Lập/.exec(PNK.documentXml(PNK.trang(rec, {...opt, tenHang: ten}), '210x297'))[1];
  assert.equal(gap(''), 800); assert.equal(gap('x'.repeat(84)), 540); assert.equal(gap('x'.repeat(200)), 300);
  assert.match(PNK.documentXml(PNK.trang(rec, {...opt, tenHang: 'x'.repeat(200)}), '210x297'), /<w:sz w:val="16"\/>[^]{0,120}x{200}/);
});
test('thiếu số thì để chấm ghi tay, không tự điền', async () => {
  const x = PNK.documentXml(PNK.trang({info: {}, pc: [{ngay: '05/10/2026', kl: 8}]}, {})).replace(/<[^>]+>/g, '');
  assert.match(x, /Số: …+/); assert.match(x, /Họ và tên người giao: …+/); assert.match(x, /Tổng số tiền \(viết bằng chữ\): …+/);
});
test('giao diện: thẻ Bảng kê có nút tải phiếu nhập kho; module được nhúng vào index.html', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'ui', 'app', '36-bang-ke.js'), 'utf8');
  assert.match(ui, /nut\('pnk', 'Tải phiếu nhập kho'\)/); assert.match(ui, /id="pnkGiay"/); assert.match(ui, /giay: bangKe\.pnkGiay/); assert.match(ui, /pnkGiay: '240x279'/); assert.match(ui, /HAKPhieuNhapKho\.docx\(/);
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'ui', 'app.src.html'), 'utf8').includes('/*@@SRC:phieunhapkho@@*/'));
});
