'use strict';
/* FSC-20 / FSC-28 — Hồ sơ giấy tờ (giấy tờ đất/rừng của lô: info.giayTo; giấy tờ xe/tài xế: kdDen, hanBH, hanGplx) đi qua sao lưu
 * và khôi phục ĐÚNG TỪNG TRƯỜNG, đối chiếu bằng băm SHA-256 của bản chuẩn hóa; không ghi chéo sang công ty khác.
 * Ghi chú phạm vi: sản phẩm KHÔNG lưu tệp nhị phân đính kèm (ảnh/PDF) — chỉ nhập Excel và lưu bản ghi giấy tờ trong SQLite theo công ty;
 * phần "tệp đính kèm" của tiêu chí cần chủ sở hữu/KCS xác nhận phạm vi (xem docs/PHAN_LOAI_DOT11.md). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const {Store, SCHEMA_VERSION} = require('../src/store');
const K = require('../src/khosaoluu');
const AB = require('../src/autobackup');
const B = require('../src/backup');
const GiayTo = require('../src/giayto');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-fsc20-'));
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const shaFile = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

function duLieu(tag) {
  const gt = [
    {loai: 'Giấy chứng nhận quyền sử dụng đất', so: 'CS-' + tag + '-001', ngayCap: '12/03/2015', coQuan: 'UBND huyện Quế Sơn'},
    {loai: 'Khác', ten: 'Hợp đồng giao khoán ' + tag, so: 'GK-' + tag + '/2020', ngayCap: '01/06/2020', coQuan: 'BQL rừng phòng hộ'}
  ];
  const dx = [
    {stt: 1, bienSo: '92C-' + (tag === 'A' ? '11111' : '22222'), taiXe: 'TÀI XẾ ' + tag, kdDen: '30/09/2026', hanBH: '15/10/2026', hanGplx: '01/01/2030'},
    {stt: 2, bienSo: '92C-' + (tag === 'A' ? '33333' : '44444'), taiXe: '', kdDen: '05/10/2026', hanBH: '05/10/2026', hanGplx: ''}
  ];
  const pc = [
    {stt: 1, soPhieu: 'PC1', ngay: '01/10/2026', bienSo: dx[0].bienSo, kl: 10},
    {stt: 2, soPhieu: 'PC2', ngay: '06/10/2026', bienSo: dx[1].bienSo, kl: 11}   // sau hạn kiểm định/bảo hiểm của xe 2
  ];
  return {v: 2, rs: {['o' + tag]: {id: 'o' + tag, info: {ma: 'CR' + tag, ten: 'CHỦ ' + tag, cccd: tag === 'A' ? '049000000001' : '049000000002'},
    forests: {['f' + tag]: {id: 'f' + tag, info: {maRung: 'R' + tag, tenRung: 'Rừng ' + tag, giayTo: gt}, nc: [], dx, pc}}}}};
}
/* Bản chuẩn hóa hồ sơ giấy tờ của toàn bộ dữ liệu: giấy tờ lô + giấy tờ xe, sắp theo khóa */
function hoSoGiayTo(db) {
  const out = [];
  for (const o of Object.values(db.rs || {})) for (const f of Object.values(o.forests || {})) {
    for (const g of (f.info && f.info.giayTo) || []) out.push(['lo', o.id, f.id, g.loai || '', g.ten || '', g.so || '', g.ngayCap || '', g.coQuan || '']);
    for (const x of f.dx || []) out.push(['xe', o.id, f.id, x.bienSo || '', x.taiXe || '', x.kdDen || '', x.hanBH || '', x.hanGplx || '']);
  }
  return JSON.stringify(out.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
}
const quaHanCua = db => JSON.stringify(Object.values(db.rs).flatMap(o => Object.values(o.forests).map(f => GiayTo.quaHan(f.dx, f.pc))));

test('FSC-20/28: hồ sơ giấy tờ qua sao lưu .sqlite → khôi phục: băm khớp từng trường, kết quả quá hạn giữ nguyên, công ty B không bị ghi chéo', async () => {
  const d = tmp(), dA = path.join(d, 'A'), dB = path.join(d, 'B'); fs.mkdirSync(dA); fs.mkdirSync(dB);
  const sA = new Store(path.join(dA, 'hakqn.sqlite')), sB = new Store(path.join(dB, 'hakqn.sqlite'));
  try {
    sA.save(duLieu('A')); sB.save(duLieu('B'));
    const goc = sA.load(), hGoc = sha(hoSoGiayTo(goc)), qGoc = quaHanCua(goc);
    assert.equal(JSON.parse(hoSoGiayTo(goc)).length, 4, 'đủ 2 giấy tờ lô + 2 xe');
    assert.ok(qGoc.includes('PC2') && qGoc.includes('kiểm định'), 'đối chứng: có phiếu chạy sau hạn giấy tờ');
    const hB = sha(hoSoGiayTo(sB.load()));
    sB.close(); const shaB = shaFile(path.join(dB, 'hakqn.sqlite'));

    const r = await AB.daily(sA, {dir: path.join(dA, 'backups'), now: () => new Date(2026, 9, 10, 8)});
    assert.ok(r && r.file && fs.existsSync(r.file), 'có bản sao lưu');
    const shaBan = shaFile(r.file);

    // Sửa/xóa hồ sơ giấy tờ sau khi sao lưu
    const sua = sA.load(), f = sua.rs.oA.forests.fA;
    f.info.giayTo = [{loai: 'Khác', ten: 'SỬA SAU SAO LƯU', so: 'X', ngayCap: '', coQuan: ''}];
    f.dx[0].kdDen = '01/01/2020'; f.dx.pop();
    sA.save(sua, {allowBulkDelete: true});
    assert.notEqual(sha(hoSoGiayTo(sA.load())), hGoc, 'đối chứng: dữ liệu đã đổi trước khi khôi phục');

    const xem = K.xemTruoc(sA, r.file, SCHEMA_VERSION);
    assert.ok(xem && xem.trongBan, 'xem trước bản sao lưu');
    K.khoiPhuc(sA, r.file, SCHEMA_VERSION);
    const sau = sA.load();
    assert.equal(sha(hoSoGiayTo(sau)), hGoc, 'băm hồ sơ giấy tờ sau khôi phục khớp bản gốc');
    assert.deepEqual(sau.rs.oA.forests.fA.info.giayTo, goc.rs.oA.forests.fA.info.giayTo, 'giấy tờ lô khớp từng trường');
    assert.equal(quaHanCua(sau), qGoc, 'kết quả kiểm giấy tờ quá hạn theo ngày cân giữ nguyên');
    assert.equal(shaFile(r.file), shaBan, 'file sao lưu không bị đụng');
    assert.equal(shaFile(path.join(dB, 'hakqn.sqlite')), shaB, 'file dữ liệu công ty B không đổi một byte');
    const sB2 = new Store(path.join(dB, 'hakqn.sqlite'));
    try {
      const dbB = sB2.load();
      assert.equal(sha(hoSoGiayTo(dbB)), hB, 'hồ sơ giấy tờ công ty B nguyên vẹn');
      const textB = JSON.stringify(dbB);
      assert.ok(!textB.includes('CS-A-001') && !textB.includes('92C-11111'), 'không có giấy tờ của A trong B');
    } finally { sB2.close(); }
  } finally { try { sA.close(); } catch (_) {} }
});

test('FSC-20/28: bản sao lưu JSON + SQLite (backupAll) mang đủ hồ sơ giấy tờ, băm khớp với dữ liệu đang dùng', async () => {
  const d = tmp(), s = new Store(path.join(d, 'hakqn.sqlite')), out = path.join(d, 'out'); fs.mkdirSync(out);
  try {
    s.save(duLieu('A'));
    const h = sha(hoSoGiayTo(s.load()));
    const r = await B.backupAll({db: s.db, data: s.load(), outDir: out, now: () => new Date(2026, 9, 10, 9)});
    assert.equal(r.ok, true, r.message);
    assert.equal(sha(hoSoGiayTo(JSON.parse(fs.readFileSync(r.json.file, 'utf8')))), h, 'JSON sao lưu: băm hồ sơ giấy tờ khớp');
    const s2 = new Store(r.sqlite.file, {readonly: true});
    try { assert.equal(sha(hoSoGiayTo(s2.load())), h, 'SQLite sao lưu: băm hồ sơ giấy tờ khớp'); } finally { s2.close(); }
  } finally { s.close(); }
});
