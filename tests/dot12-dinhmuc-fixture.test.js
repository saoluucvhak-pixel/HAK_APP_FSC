'use strict';
/* Đợt 12 — tiêu chí FSC-16 (Định mức): cấu hình định mức CỐ ĐỊNH (tests/fixtures/dot12_dinhmuc.json: định mức BHLĐ hai bản theo ngày hiệu lực,
 * định mức gỗ keo tấn/ha và thời gian khai thác ngày/ha theo ngày hiệu lực, năm lô mẫu) → kết quả tính bằng ĐÚNG module của app (src/dinhmuc.js)
 * so với giá trị kỳ vọng ghi cứng, tính tay: định mức áp dụng cho lô, sản lượng dự kiến, số ngày và ngày kết thúc dự kiến (bỏ Chủ nhật),
 * năng suất, số ngày thực tế, lệch thời gian, tổng khối lượng phiếu cân; định mức BHLĐ theo vị trí và ngày.
 * Bảo toàn cấu hình: lưu vào SQLite thật (src/store.js), đóng, mở lại → cấu hình giữ nguyên từng giá trị và kết quả tính lại y hệt.
 * Fixture khóa bằng SHA-256: không được sửa số kỳ vọng hay fixture để kiểm thử qua. */
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const DM = require('../src/dinhmuc');
const {Store} = require('../src/store');

const FILE = path.join(__dirname, 'fixtures', 'dot12_dinhmuc.json');
const SHA = '2f15d42777f0dd0028c6fdd056041a067cc7bf1e3c2e9a62a276de60be2e6f3c';
const FX = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const KHOA_CAU_HINH = ['dinhMucTu', 'dinhMuc', 'dinhMucBan', 'chucDanhThem', 'dinhMucKeo', 'dinhMucNgay'];
const r2 = x => (x == null ? x : Math.round(x * 1e6) / 1e6);   // so số thực theo 6 chữ số lẻ (tránh sai số nhị phân, không nới kết quả)

/* Kết quả tính của một lô chỉ bằng hàm của src/dinhmuc.js */
function tinhLo(db, lo) {
  const i = lo.info, dm = DM.dinhMucLo(db, i), tg = DM.tgPick(db, i.tuNgay), ngayHa = tg.found ? tg.item.ngayHa : null;
  const soNgay = DM.soNgay(i.dienTich, ngayHa);
  const pc = lo.pc.map(kl => ({kl}));
  return {
    dinhMuc: dm, sanLuong: r2(DM.sanLuongDuKien(db, i)), ngayHa, soNgay,
    ngayKetThuc: soNgay ? DM.ngayKetThuc(i.tuNgay, soNgay) : '', nangSuat: dm ? DM.nangSuat(dm.v, ngayHa) : null,
    thucTe: i.denNgay ? DM.demNgay(i.tuNgay, i.denNgay) : null, lech: soNgay && i.denNgay ? DM.lechThoiGian(i.tuNgay, i.denNgay, soNgay) : null,
    kgTungPhieu: pc.map(DM.kgPhieu), tongKg: DM.tongPhieuKg(pc), tongTan: DM.tongPhieuTan(pc)
  };
}
/* Kỳ vọng tính tay (lịch 2026: 01/01 là thứ Năm; 15/03 Chủ nhật; 01/07 thứ Tư; 10/08 thứ Hai) */
const KY_VONG = {
  L1: {dinhMuc: {v: 95, src: 'mặc định', tu: '01/01/2025'}, sanLuong: 228, ngayHa: 6, soNgay: 15,           // 2,4 ha × 6 = 14,4 → 15 ngày
    ngayKetThuc: '01/04/2026', nangSuat: 15.83, thucTe: 14,                                                    // bắt đầu Chủ nhật → ngày đầu 16/03; 15–31/03 bỏ 3 Chủ nhật = 14
    lech: {thucTe: 14, duKien: 15, lech: -1, tyLe: -6.7, nguong: 3, canhBao: false},
    kgTungPhieu: [24500, 25350, 23125], tongKg: 72975, tongTan: 72.975},
  L2: {dinhMuc: {v: 110.5, src: 'mặc định', tu: '01/07/2026'}, sanLuong: 359.125, ngayHa: 4.5, soNgay: 15,  // đúng ngày hiệu lực bản mới; 3,25 × 4,5 = 14,625 → 15
    ngayKetThuc: '17/07/2026', nangSuat: 24.56, thucTe: 17,
    lech: {thucTe: 17, duKien: 15, lech: 2, tyLe: 13.3, nguong: 3, canhBao: false},
    kgTungPhieu: [30200, 29875, 31000, 28401], tongKg: 119476, tongTan: 119.476},                              // 28,4006 t làm tròn từng phiếu → 28.401 kg
  L3: {dinhMuc: {v: 120, src: 'rừng'}, sanLuong: 180, ngayHa: 4.5, soNgay: 7,                               // rừng tự điền định mức ưu tiên hơn mặc định
    ngayKetThuc: '17/08/2026', nangSuat: 26.67, thucTe: null, lech: null, kgTungPhieu: [], tongKg: 0, tongTan: 0},
  L4: {dinhMuc: {v: 110.5, src: 'mặc định', tu: '01/07/2026'}, sanLuong: 221, ngayHa: 4.5, soNgay: 9,       // không có ngày bắt đầu → bản mới nhất
    ngayKetThuc: '', nangSuat: 24.56, thucTe: null, lech: null,
    kgTungPhieu: [1250500, 0, 0, 0], tongKg: 1250500, tongTan: 1250.5},                                       // “1.250,5” kiểu Việt; chữ lạ, số âm, 0 → 0 kg
  L5: {dinhMuc: null, sanLuong: null, ngayHa: null, soNgay: null,                                             // trước mọi bản định mức: không có định mức, không đoán
    ngayKetThuc: '', nangSuat: null, thucTe: null, lech: null, kgTungPhieu: [], tongKg: 0, tongTan: 0}
};
const BHLD = [   // [vị trí, ngày tham chiếu, kỳ vọng {qa, gang, nut}]
  ['Tổ trưởng', '30/06/2026', {qa: '1 bộ', gang: '3 đôi', nut: ''}],
  ['Tổ trưởng', '01/07/2026', {qa: '2 bộ', gang: '4 đôi', nut: ''}],
  ['Công nhân cưa', '15/03/2026', {qa: '1 bộ', gang: '3 đôi', nut: '2 đôi'}],
  ['Công nhân cưa', '20/07/2026', {qa: '2 bộ', gang: '6 đôi', nut: '4 đôi'}],
  ['Công nhân khai thác', '', {qa: '2 bộ', gang: '6 đôi', nut: ''}],            // không có ngày: bản mới nhất
  ['Công nhân phụ', '30/06/2026', {qa: undefined, gang: undefined, nut: undefined}],   // vị trí thêm chưa có trong bản gốc
  ['Công nhân phụ', '01/07/2026', {qa: '1 bộ', gang: '2 đôi', nut: ''}]
];

function kiemTatCa(db) {
  for (const lo of FX.lo) assert.deepStrictEqual(tinhLo(db, lo), KY_VONG[lo.ma], 'lô ' + lo.ma);
  for (const [vt, ngay, kv] of BHLD) { const n = DM.normFor(db, vt, ngay).norm; assert.deepStrictEqual({qa: n.qa, gang: n.gang, nut: n.nut}, kv, vt + ' @ ' + (ngay || 'không ngày')); }
  const p = DM.pick(db, '31/12/2024'); assert.strictEqual(p.found, false); assert.strictEqual(p.earliest.tuNgay, '01/01/2025');
  assert.deepStrictEqual(DM.allPositions(db), ['Tổ trưởng', 'Công nhân khai thác', 'Công nhân cưa', 'Công nhân phụ']);
  assert.deepStrictEqual(DM.versions(db).map(v => [v.id, v.tuNgay]), [['b', '01/01/2025'], ['i0', '01/07/2026']]);
}

test('FSC-16: fixture định mức giữ nguyên từng byte (SHA-256 cố định)', () => {
  assert.strictEqual(crypto.createHash('sha256').update(fs.readFileSync(FILE)).digest('hex'), SHA);
});

test('FSC-16: kết quả tính theo fixture cố định khớp giá trị kỳ vọng tính tay (5 lô, định mức BHLĐ 7 trường hợp)', () => {
  const db = JSON.parse(JSON.stringify(FX.cauHinh)), truoc = JSON.stringify(db);
  kiemTatCa(db);
  assert.strictEqual(JSON.stringify(db), truoc, 'tính toán không được sửa cấu hình định mức');
});

test('FSC-16: bảo toàn cấu hình — lưu vào SQLite, đóng, mở lại: cấu hình y hệt fixture và kết quả tính lại y hệt', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dot12-dm-')); t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'hakqn.sqlite');
  let s = new Store(file);
  try { s.save(Object.assign({v: 2, rs: {}}, JSON.parse(JSON.stringify(FX.cauHinh)))); } finally { s.close(); }
  s = new Store(file);
  try {
    const db = s.load();
    for (const k of KHOA_CAU_HINH) assert.deepStrictEqual(db[k], FX.cauHinh[k], 'giữ nguyên ' + k);
    kiemTatCa(db);
  } finally { s.close(); }
});

test('FSC-16: thao tác qua module giữ nguyên dạng lưu — nhập lại cùng bảng keo/thời gian cho ra đúng cấu hình fixture', () => {
  const db = {};
  assert.deepStrictEqual(DM.keoSetAll(db, [{tuNgay: '1/1/2025', tanHa: '95'}, {tuNgay: '01/07/2026', tanHa: '110,5'}]), {ok: true});
  assert.deepStrictEqual(DM.tgSetAll(db, [{tuNgay: '01/01/2025', ngayHa: 6}, {tuNgay: '1/7/2026', ngayHa: '4,5'}]), {ok: true});
  assert.deepStrictEqual(db.dinhMucKeo, FX.cauHinh.dinhMucKeo); assert.deepStrictEqual(db.dinhMucNgay, FX.cauHinh.dinhMucNgay);
  /* bảng có dòng sai: từ chối, không ghi gì (cấu hình cũ còn nguyên) */
  assert.strictEqual(DM.keoSetAll(db, [{tuNgay: '01/01/2025', tanHa: 95}, {tuNgay: '31/02/2026', tanHa: 100}]).ok, false);
  assert.strictEqual(DM.tgSetAll(db, [{tuNgay: '01/01/2025', ngayHa: 0}]).ok, false);
  assert.deepStrictEqual(db.dinhMucKeo, FX.cauHinh.dinhMucKeo); assert.deepStrictEqual(db.dinhMucNgay, FX.cauHinh.dinhMucNgay);
});
