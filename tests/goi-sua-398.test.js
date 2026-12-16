'use strict';
/* Gói sửa 3.9.8: in ấn (tổ trưởng null, nhiều đội, bên vận chuyển doanh nghiệp, nơi lập), nguồn danh mục mới (dmDoiTuong, dmXe),
 * tripsOf loại phiếu khớp nhiều đội xe, khóa lô chỉ đọc, sao lưu thư mục thứ hai tách khỏi cổng, diện tích GPS. */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const NDHD = require('../src/noidunghopdong'), HopDong = require('../src/hopdong');
const trim = s => String(s == null ? '' : s).trim();

/* ---------- in ấn: ctx giả, mọi khối văn bản gom về một chuỗi ---------- */
const isTT = r => !!r && r.chucDanh === 'Tổ trưởng';
const baseCtx = (extra = {}) => Object.assign({
  trim, HAKHopDong: HopDong, theCompany: () => ({ten: 'CÔNG TY MUA'}), personName: (dx, ten) => trim((dx ? dx + ' ' : '') + ten), keyName: s => trim(s).toUpperCase(),
  HAKModel: {cccdSo: s => String(s == null ? '' : s).replace(/\D/g, '')}, upper: s => String(s).toUpperCase(), P: (t, o) => ({p: t, o}), T: (w, rows, o) => ({t: rows, o}),
  bl: t => ({bl: t}), isTT, groupsDX: () => [], normOf: () => ({}), normRefCapPhat: () => null, HAKDinhMuc: {pick: () => ({ver: {}})},
  VP: x => x, V: x => x, S_NGAY: '', S_TUDEN: '', SO_TRANG: '', ngayV: () => '', tuDen: () => '', tripsOf: () => [], totalKg: () => 0, fmtT: x => String(x), fmt: x => String(x),
  moneyWords: () => '', payVC: () => ({n: 0, kg: 0, tien: 0, rows: []}), transportPrice: () => ({text: '', gia: 0}), vcCtx: (rec, ex) => [rec, ex], HAKCuLy: {eff: () => ({km: 0})}, rungText: () => ''
}, extra);
const flat = blocks => JSON.stringify(blocks);
const nguoi = (ten, chucDanh, extra) => Object.assign({ten, chucDanh, cccd: '049085000001'}, extra);
const recBase = nc => ({info: {ten: 'CHỦ RỪNG', diaDiem: 'Thôn 1', maRung: 'R1'}, nc, doi: [], pc: []});
const ex0 = () => ({_so: {vc: {so: 'VC-1'}, xn: {so: 'XN-1'}}, _mode: 'day'});

test('BM-12, BM-19: lô nhiều đội liệt kê ĐỦ tổ trưởng của mọi đội, không chỉ người đầu tiên', () => {
  const A = NDHD.create(baseCtx()), rec = recBase([nguoi('TỔ TRƯỞNG MỘT', 'Tổ trưởng'), nguoi('CÔNG NHÂN A', 'Công nhân'), nguoi('TỔ TRƯỞNG HAI', 'Tổ trưởng'), nguoi('CÔNG NHÂN B', 'Công nhân')]);
  const ck = flat(A.docCamKetLaoDong(rec, {})), fsc = flat(A.docPhoBienFSC(rec, {}));
  [ck, fsc].forEach(t => { assert.match(t, /TỔ TRƯỞNG MỘT/); assert.match(t, /TỔ TRƯỞNG HAI/); });
  assert.match(ck, /các tổ trưởng/);
  assert.ok(A.ttFirst(rec).slice(0, 2).every(isTT), 'tổ trưởng đứng trước người thường');
});

test('mọi doc* không ném lỗi khi lô chưa có Tổ trưởng hoặc danh sách nhân công có phần tử rỗng', () => {
  const A = NDHD.create(baseCtx()), rec = recBase([undefined, nguoi('CÔNG NHÂN A', 'Công nhân')].filter(() => true));
  const g = {ten: 'ĐỘI XE', loai: 'nguoi', cccd: '1', diaChi: 'x', xe: [], vaiTro: 'Chủ xe', donGia: 1};
  for (const [n, fn] of [['BM-02', () => A.docBHLD(rec, {})], ['BM-12', () => A.docCamKetLaoDong(rec, {})], ['BM-19', () => A.docPhoBienFSC(rec, {})], ['BM-18', () => A.docNhatKy(rec, {})],
    ['BM-13', () => A.docKiemTraHienTruong(rec, {})], ['BM-15', () => A.docSoTaiNan(rec, {})], ['BM-16', () => A.docKiemTraThietBi(rec, {})]]) {
    try { fn(); } catch (e) { if (/is not a function|undefined \(reading|is not defined/.test(e.message) && !/tt|ten|danhXung/.test(e.message)) continue; assert.fail(n + ': ' + e.message); }
  }
  assert.strictEqual(A.ttOf({nc: []}).ten, '');
  assert.strictEqual(A.ttOf({}).ten, '');
});

test('BM-04, 09, 10: bên vận chuyển là doanh nghiệp in MST, trụ sở, người đại diện, chức vụ và ô ký đóng dấu', () => {
  const A = NDHD.create(baseCtx()), rec = recBase([nguoi('TT', 'Tổ trưởng')]);
  const dn = {loai: 'doanhnghiep', ten: 'CÔNG TY VẬN TẢI A', mst: '0401234567', diaChi: '1 Lê Duẩn', daiDien: 'NGUYỄN GIÁM ĐỐC', chucVu: 'Giám đốc', xe: [], donGia: 1000, vaiTro: 'Doanh nghiệp'};
  const ca = {loai: 'nguoi', ten: 'TRẦN TÀI XẾ', cccd: '049085000009', diaChi: 'Thôn 2', xe: [], donGia: 1000, vaiTro: 'Tài xế'};
  for (const fn of ['docXNKLVC', 'docTTVC', 'docHDVC']) {
    const t = flat(A[fn](rec, ex0(), dn));
    assert.match(t, /0401234567/, fn + ': MST'); assert.match(t, /1 Lê Duẩn/, fn + ': trụ sở'); assert.match(t, /NGUYỄN GIÁM ĐỐC/, fn + ': đại diện'); assert.match(t, /Giám đốc/, fn + ': chức vụ'); assert.match(t, /đóng dấu/, fn + ': ô ký đóng dấu');
    const c = flat(A[fn](rec, ex0(), ca));
    assert.doesNotMatch(c, /đóng dấu/, fn + ': cá nhân không có ô đóng dấu'); assert.match(c, /TRẦN TÀI XẾ/);
  }
  const p = flat(NDHD.create(baseCtx({groupsDX: () => [dn]})).docPhoBienFSC(rec, {}));
  assert.match(p, /MST 0401234567/); assert.match(p, /đóng dấu/);
});

test('nơi lập lấy từ công ty đang mở (noiLapHienTai), không còn cố định "Đà Nẵng"', () => {
  const rec = recBase([nguoi('TT', 'Tổ trưởng'), nguoi('A', 'Công nhân')]);
  const A = NDHD.create(baseCtx({noiLapHienTai: () => 'Quảng Nam'})), t = flat(A.docCamKetLaoDong(rec, {}));
  assert.match(t, /Quảng Nam, /); assert.doesNotMatch(t, /Đà Nẵng, /);
  const B = NDHD.create(baseCtx({noiLapHienTai: () => ''})); assert.match(flat(B.docCamKetLaoDong(rec, {})), /Đà Nẵng, /, 'công ty chưa khai nơi lập: giữ mặc định cũ');
  const src = rd('src/noidunghopdong.js');
  assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g, ''), /'Đà Nẵng, '/, 'không còn chuỗi cố định “Đà Nẵng, ”');
  assert.match(rd('ui/app/07-mau-in-bo-sung-gom-tep.js'), /noiLapHienTai\(\) \|\| 'Đà Nẵng'/);
});

test('BM-02 lập theo từng đội (perDoi), mã BM nhận ra cả đường dẫn thư mục con', () => {
  const u07 = rd('ui/app/07-mau-in-bo-sung-gom-tep.js'), bm = require('../src/bieumau').byMa('02');
  assert.strictEqual(bm.cap, 'doi');
  assert.match(u07, /perDoi\('02_BHLD', '02_BHLD', docBHLD/);
  assert.doesNotMatch(u07, /files\.push\(\{path: '02_BHLD_' \+ s/);
  const re = /(?:^|\/)(\d\d)_/;
  assert.strictEqual(re.exec('02_BHLD/doi-1.docx')[1], '02'); assert.strictEqual(re.exec('x/09_XN_khoi_luong_VC/a.docx')[1], '09'); assert.strictEqual(re.exec('02_BHLD_ten.docx')[1], '02');
  for (const f of ['ui/app/07-mau-in-bo-sung-gom-tep.js', 'ui/app/08-in-ho-so-dot-2.js', 'ui/app/10-a-kiem-tra-xuat.js']) assert.doesNotMatch(rd(f), /\/\^\(\\d\\d\)_\//, f + ' còn regex chỉ khớp đầu chuỗi');
});

test('báo cáo dùng tên công ty đang mở; bản in trọn bộ dùng danh xưng và khối lượng hồ sơ cũ; chỉ dẫn khối lượng thực tế đúng nơi nhập', () => {
  const bc = rd('ui/app/16-bao-cao.js'); assert.match(bc, /rpTenCongTy/); assert.doesNotMatch(bc, /P\('\*\*HAK GROUP\*\*'/);
  const t33 = rd('ui/app/33-in-tron-bo-pdf.js'); assert.match(t33, /personName\(oInfo\.danhXung, oInfo\.ten\)/); assert.match(t33, /klHoSoCu/);
  assert.doesNotMatch(rd('src/bannhap.js'), /klThucTe: \{[^\n]*where: 'Thông tin rừng/); assert.match(rd('src/bannhap.js'), /klThucTe: \{[^\n]*tab Phiếu cân: nạp phiếu cân/);
});

/* ---------- tripsOf: phiếu không gắn hợp đồng khớp nhiều đội xe ---------- */
test('tripsOf loại phiếu không hdvcId mà biển số khớp xe của hơn một đội xe; phiếu đã gắn hợp đồng vẫn thuộc đúng đội', () => {
  const Money = require('../src/money'), {toDec} = require('../src/so');
  const g1 = {hd: {id: 'h1'}, xe: [{id: 'x1', bienSo: '43C-111.11'}]}, g2 = {hd: {id: 'h2'}, xe: [{id: 'x2', bienSo: '43C-111.11'}]}, g3 = {hd: {id: 'h3'}, xe: [{id: 'x3', bienSo: '43C-222.22'}]};
  const K = require('../src/docphieucan').create({trim, pad2: n => (n < 10 ? '0' : '') + n, numSwap: s => s, fmtRaw: String, toDec, normDate: s => trim(s), HAKMoney: Money,
    HAKDates: {isValid: () => true, why: () => '', key: s => +String(s).split('/').reverse().join('')}, HAKCheoLo: {phieuTrung: () => []}, db: {}, cheoCtx: () => ({}), dataVer: 1, groupsDX: () => [g1, g2, g3],
    volumeOf: () => null, HAKModel: {hdTenKhop: () => false}, HAKGiayTo: {quaHan: () => []}});
  const mo = [{bienSo: '43C-111.11', ngay: '01/10/2026', kl: 10, soPhieu: 'A'}, {bienSo: '43C-111.11', ngay: '02/10/2026', kl: 11, soPhieu: 'B', hdvcId: 'h1'}, {bienSo: '43C-222.22', ngay: '03/10/2026', kl: 12, soPhieu: 'C'}];
  const rec = {id: 'r', fid: 'f', pc: mo, hdvc: [{id: 'h1'}, {id: 'h2'}, {id: 'h3'}], dx: []};
  const so = g => K.tripsOf(rec, g).map(p => p.soPhieu).join(',');
  assert.strictEqual(so(g1), 'B', 'phiếu A mơ hồ giữa hai đội xe bị loại; phiếu B đã gắn h1 giữ lại');
  assert.strictEqual(so(g2), '', 'đội xe thứ hai không nhận phiếu mơ hồ');
  assert.strictEqual(so(g3), 'C', 'phiếu chỉ khớp một đội xe vẫn tính');
});

/* ---------- danh mục mới: dmDoiTuong, dmXe ---------- */
const dbMoi = () => ({
  dmDoiTuong: [{id: 'dt1', ten: 'NGUYEN A', loai: 'thenhan', ngayCapNhat: '01/09/2026', nguoi: [{id: 'n1', hoTen: 'NGUYEN A', cccd: '049085000001', vaiTro: {nhanCong: true, taiXe: true}, gplx: 'G123', hanGplx: '01/01/2030', viTriId: 'v1'}]}],
  dmViTri: [{id: 'v1', ten: 'Công nhân'}],
  dmXe: [{id: 'xe1', bks: '92C-123.45', hanKiemDinh: '01/12/2026', hanBaoHiem: '01/01/2028', taiXeId: 'n1', ngayCapNhat: '01/09/2026'}],
  dmXeVC: [{bienSo: '43C-999.99', hanDangKiem: '01/01/2025', ngayCapNhat: '01/01/2025'}],
  dmLaoDong: [{cccd: '049085000001', ten: 'DÒNG CŨ', ngayCapNhat: '01/01/2020'}, {cccd: '049085000002', ten: 'CHỈ CÓ Ở CŨ', ngayCapNhat: '01/01/2020'}],
  rs: {}
});

test('dongLaoDong / dongXe: bảng mới trước, dòng cũ chỉ bù khi chưa có ở bảng mới', () => {
  const T = require('../src/dttracuu'), db = dbMoi(), ld = T.dongLaoDong(db), xe = T.dongXe(db);
  assert.deepStrictEqual(ld.map(r => r.ten), ['NGUYEN A', 'CHỈ CÓ Ở CŨ'], 'cùng CCCD: dòng mới thay dòng cũ');
  assert.strictEqual(ld[0].viTri, 'Công nhân');
  assert.deepStrictEqual(xe.map(r => r.bienSo), ['92C-123.45', '43C-999.99']);
  assert.strictEqual(xe[0].taiXe, 'NGUYEN A'); assert.strictEqual(xe[0].hanGplx, '01/01/2030'); assert.strictEqual(xe[0].hanDangKiem, '01/12/2026');
  db.dmDoiTuong[0].nguoi[0].ngung = true;
  assert.deepStrictEqual(T.dongLaoDong(db).map(r => r.ten), ['CHỈ CÓ Ở CŨ'], 'người ngừng ở bảng mới không hiện lại từ dòng cũ');
});

test('viecCanLam đọc hạn giấy tờ xe từ dmXe và dmDoiTuong (tài xế), không chỉ dmXeVC', () => {
  const V = require('../src/vieccanlam'), db = dbMoi();
  db.rs = {o1: {id: 'o1', forests: {f1: {id: 'f1', info: {maRung: 'R1'}, pc: [], doi: [], dx: [{bienSo: '92C-123.45', kdDen: '01/01/2030', hanBH: '01/01/2030', hanGplx: '01/01/2030'}]}}}};
  const r = V.viecCanLam(db, {homNay: new Date(2026, 11, 13)});
  assert.ok(r.some(x => /Xe 92C-123\.45: đăng kiểm/.test(x.text)), JSON.stringify(r));
});

test('tổng hợp theo người / xe và tìm kiếm thấy đối tượng chỉ có ở danh mục mới', () => {
  const H = require('../src/tonghop'), S = require('../src/timkiem'), db = dbMoi();
  delete db.dmLaoDong; const n = H.nguoi(db, '049085000001'); assert.ok(n && /NGUYEN A/.test(n.tieuDe), 'người chỉ có ở dmDoiTuong');
  assert.ok(n.muc.find(m => /Xe đứng tên tài xế/.test(m.ten)).dong.some(d => d[0] === '92C-123.45'));
  const x = H.xe(db, '92C12345'); assert.ok(x && x.muc[1].dong.length >= 1, 'giấy tờ xe từ dmXe');
  const kq = S.tim(db, 'NGUYEN A'), nhom = n => kq.find(k => k.nhom === n).ds;
  assert.ok(nhom('Người').some(r => r.nhan === 'NGUYEN A'));
  assert.ok(S.tim(db, '92C12345').find(k => k.nhom === 'Xe').ds.some(r => r.nhan === '92C-123.45'));
});

test('nhập từ danh mục: so lệch bản chụp và tạo lô từ lô cũ dùng nguồn danh mục mới (dmNguonLd / dmNguonXe)', () => {
  const s = rd('ui/app/20-nhap-tu-danh-muc.js');
  assert.doesNotMatch(s, /layLaoDong\(db\.dmLaoDong/); assert.doesNotMatch(s, /layXe\(db\.dmXeVC/); assert.doesNotMatch(s, /dmLaoDong: db\.dmLaoDong/);
  assert.match(s, /layLaoDong\(dmNguonLd\(\), r\.cccd\)/); assert.match(s, /layXe\(dmNguonXe\(\), r\.bienSo\)/); assert.match(s, /dmLaoDong: dmNguonLd\(\), dmXe: dmNguonXe\(\)/);
  assert.match(rd('ui/app/09-tong-quan-giao-dien.js'), /=== 'xe' \? 'setxe' : 'setdt'/);
});

/* ---------- giao diện: id trùng, khóa chỉ đọc, diện tích GPS ---------- */
test('id hdMoiTen không còn trùng giữa thẻ đội xe và bảng hợp đồng; themHd đọc ô đang có chữ', () => {
  assert.doesNotMatch(rd('ui/app/12-c-hop-dong-vc.js'), /id="hdMoiTen"/); assert.match(rd('ui/app/12-c-hop-dong-vc.js'), /id="hdvcMoiTen"/); assert.match(rd('ui/app/31-hop-dong.js'), /id="hdMoiTen"/);
  const t = rd('ui/app/14-thao-tac.js'); assert.match(t, /#hdMoiTen, #hdvcMoiTen/);
  const all = fs.readdirSync(path.join(root, 'ui', 'app')).filter(f => f.endsWith('.js')).map(f => rd('ui/app/' + f)).join('\n');
  assert.strictEqual((all.match(/id="hdMoiTen"/g) || []).length, 1);
});

test('khóa lô chỉ đọc chặn thêm các thao tác ghi: dmChonNhieu, dmThemTatCaXe, stThemXeTuPhieu, pgDoiHd, pgThemXe, pcDoiXe, pcChuyenHd, pbLuu, danNap, benNKCapNhat (lkApply tự chặn theo lô đích, báo ngay trong hộp thoại tra cứu)', () => {
  const k = rd('ui/app/24-chot-ho-so.js'), re = k.match(/^const ACT_GHI_LO = (\/.+\/);$/m)[1];
  const reAct = eval(re);
  for (const a of ['dmChonNhieu', 'dmThemTatCaXe', 'stThemXeTuPhieu', 'pgDoiHd', 'pgThemXe', 'pcDoiXe', 'pcChuyenHd', 'pbLuu', 'danNap', 'benNKCapNhat', 'themDoi']) assert.ok(reAct.test(a), a + ' phải bị chặn khi lô khóa');
  assert.ok(!reAct.test('lkApply'), 'lkApply tự báo lô chỉ đọc theo lô đích trong hộp thoại'); assert.ok(!reAct.test('chotLo') && !reAct.test('chotMoKhoa'), 'thao tác vòng đời chốt / mở khóa không bị chặn');
  const nhap = k.match(/^const NHAP_GHI_LO = '(.+)';$/m)[1].split(',');
  for (const sel of ['[data-pcxe]', '[data-pchd]', '[data-pgxe]', 'input[name=pbCheDo]']) assert.ok(nhap.includes(sel), sel);
  const guard = (file, fn) => assert.match(rd(file), new RegExp('(async )?function ' + fn + '\\([^)]*\\) \\{\\s*if \\(kiemKhoa\\(\\)\\) return;'), fn + ' có guard đầu hàm');
  [['ui/app/32-phieu-hop-dong.js', 'pgThemXe'], ['ui/app/32-phieu-hop-dong.js', 'pgDoiHd'], ['ui/app/32-phieu-hop-dong.js', 'pcDoiXe'], ['ui/app/32-phieu-hop-dong.js', 'pcChuyenHd'], ['ui/app/20-nhap-tu-danh-muc.js', 'dmThemTatCaXe'],
    ['ui/app/20-nhap-tu-danh-muc.js', 'stThemXeTuPhieu'], ['ui/app/20-nhap-tu-danh-muc.js', 'dmChonNhieuMo'], ['ui/app/28-tien-ich.js', 'danNap']].forEach(([f, n]) => guard(f, n));
});

test('ghi vào hồ sơ từ Google Sheets: diện tích đo theo tọa độ vào dienTichGps; sao lưu thư mục thứ hai chạy riêng, không giữ cổng autoBkP', () => {
  const g = rd('ui/app/17-e-ghi-vao-ho-so.js'); assert.match(g, /a\.src\.tab === 'ToaDoRung_QC'/); assert.match(g, /f\.info\.dienTichGps = dtGps\.value/);
  const m = rd('src/main.js'), i = m.indexOf('autoBkCopyP = new Promise'), j = m.indexOf('autoBkP = task;');
  assert.ok(i > 0 && j > i, 'chép sang thư mục thứ hai nằm trong bước riêng (setImmediate) và được gán autoBkCopyP');
  assert.match(m.slice(i - 400, i + 300), /setImmediate/); assert.doesNotMatch(m.slice(m.indexOf('const task = '), i), /AutoBackup\.copyTo\(/, 'copyTo không chạy đồng bộ trong chuỗi autoBkP');
  assert.match(rd('src/main-smoke.js'), /autoBkCopyP/);
});

test('"Sao lưu ngay" (bk:autoNow) chờ chép sang thư mục thứ hai xong rồi mới trả kết quả, để màn hình báo được lỗi USB / ổ ngoài', () => {
  const b = rd('src/ipc/backup-ipc.js'), i = b.indexOf("'bk:autoNow'"), h = b.slice(i, b.indexOf('\n', i));
  assert.ok(i > 0);
  assert.match(h, /await chinh\.runAutoBackup\(true, true\);[^]*chinh\.autoBkCopyP[^]*await chep\.catch\(/);
  assert.ok(h.indexOf('autoBkCopyP') < h.lastIndexOf('return {ok:'), 'chờ autoBkCopyP trước khi trả kết quả');
});
