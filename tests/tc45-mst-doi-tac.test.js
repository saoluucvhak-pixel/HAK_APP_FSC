'use strict';
/* TC-45 / FSC-03 — MST ĐỐI TÁC (công ty mua hàng trên lô/phiếu cân) KHÁC MST chủ dữ liệu (gắn theo giấy phép):
 *  - nhập hợp lệ, lưu/đọc lại giữ nguyên MST đối tác (10 số và 13 số có gạch, số 0 đầu);
 *  - không bị nhầm là owner binding: MST gốc (meta) không đổi, doiChieu với giấy phép vẫn "khop", ganVaoStore lại không ép MST chủ lên đối tác;
 *  - số bản ghi (chủ, lô, thành viên, xe, phiếu, công ty) trước/sau mỗi bước bằng nhau; đối tác trùng MST chủ cũng không gộp vào công ty giấy phép. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const CT = require('../src/congtygp'), MH = require('../src/muahang'), M = require('../src/model'), LK = require('../src/lienket'), LoRung = require('../src/lorung');
const {Store} = require('../src/store');

const CAUHINH = {TenCty: 'CÔNG TY THỬ CHỦ DỮ LIỆU', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: '0901234567', DiaChiThuMua: '', MaHS: '', NhaMay: ''};
const DOI_TAC = [
  {id: 'k10', ten: 'CÔNG TY ĐỐI TÁC 10 SỐ', mst: '0309999999', diaChi: 'TP Hồ Chí Minh', diaChiGiao: [{id: 'g1', nhan: 'Kho cảng', diaChi: 'Cảng Kỳ Hà'}]},
  {id: 'k13', ten: 'CHI NHÁNH ĐỐI TÁC 13 SỐ', mst: '0101234567-001', diaChi: 'Hà Nội', diaChiGiao: []}
];
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-tc45-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const lo = (id, ma) => { const f = M.ensureForest({id, info: {maRung: ma, tenRung: 'Rừng ' + ma}, nc: [{ten: 'A', cccd: '049000000001', vaiTro: 'Tổ trưởng'}],
  dx: [{bienSo: '92C-' + ma, cccd: '049000000077', chuXe: 'X', nguoiKy: 'Chủ xe'}],
  pc: [{soPhieu: ma + '-1', ngay: '01/11/2026', bienSo: '92C-' + ma, kl: 10.5}, {soPhieu: ma + '-2', ngay: '02/11/2026', bienSo: '92C-' + ma, kl: 8}]}); LK.chuanLo(f); return f; };
const dem = s => ({...Store.counts(s.load()), sqlCty: s.db.prepare('SELECT COUNT(*) c FROM companies').get().c});

test('TC-45: lô/phiếu cân mang MST đối tác khác MST chủ dữ liệu — lưu hợp lệ, đọc lại nguyên vẹn, MST gốc và đối chiếu giấy phép không đổi, không ép MST chủ lên đối tác', t => {
  const file = path.join(tmp(t), 'hakqn.sqlite'); let s = new Store(file);
  const gp = CT.docCauHinh(CAUHINH);
  CT.ganVaoStore(s, gp, Date.UTC(2026, 10, 1));
  // danh mục công ty mua hàng: thêm đối tác; kiểm hợp lệ (không lỗi chặn)
  let db = s.load();
  for (const c of DOI_TAC) { const k = MH.validate({...MH.newCompany(), ...c}, db.congTy, c.id); assert.deepEqual(k.errors, [], c.ten); db.congTy[c.id] = {...MH.newCompany(), ...c}; }
  db.rs = {o1: {id: 'o1', info: {ma: 'C1', ten: 'CHỦ RỪNG 1', cccd: '049067000001'}, forests: {f1: lo('f1', 'R1'), f2: lo('f2', 'R2')}}};
  db.rs.o1.forests.f1.info.muaHang = MH.snapshot(db.congTy.k10, 'g1', '2026-11-01T00:00:00Z');
  db.rs.o1.forests.f2.info.muaHang = MH.snapshot(db.congTy.k13, '', '2026-11-01T00:00:00Z');
  assert.equal(db.rs.o1.forests.f1.info.muaHang.mst, '0309999999');
  s.save(db);
  const truoc = dem(s);
  assert.deepEqual([truoc.owners, truoc.forests, truoc.pc, truoc.sqlCty], [1, 2, 4, 3]);

  const kiem = (buoc) => {
    const L = s.load();
    assert.equal(L.rs.o1.forests.f1.info.muaHang.mst, '0309999999', buoc + ': MST đối tác 10 số (số 0 đầu) giữ nguyên');
    assert.equal(L.rs.o1.forests.f1.info.muaHang.congTyId, 'k10');
    assert.equal(L.rs.o1.forests.f1.info.muaHang.diaChi, 'Cảng Kỳ Hà');
    assert.equal(L.rs.o1.forests.f2.info.muaHang.mst, '0101234567-001', buoc + ': MST đối tác 13 số giữ nguyên');
    assert.equal(L.congTy.k10.mst, '0309999999'); assert.equal(L.congTy.k13.mst, '0101234567-001');
    assert.equal(L.congTy.k10.giayPhep, undefined, buoc + ': đối tác không bị gắn khóa trường giấy phép');
    const du = CT.docDuLieu(file);
    assert.equal(du.marker, '4001234567', buoc + ': MST gốc (owner binding) không đổi');
    assert.equal(CT.doiChieu(gp, du).hanhDong, 'khop', buoc + ': đối chiếu giấy phép vẫn khớp, không nhầm MST đối tác là MST chủ');
    assert.deepEqual(dem(s), truoc, buoc + ': số bản ghi trước/sau bằng nhau');
  };
  kiem('sau lưu');
  CT.ganVaoStore(s, gp, Date.UTC(2026, 10, 2)); kiem('sau gắn lại giấy phép');
  s.save(s.load()); kiem('sau lưu toàn bộ lần 2');
  s.close(); s = new Store(file); kiem('sau mở lại');

  // giấy phép của chính MST đối tác KHÔNG được chiếm dữ liệu (MST gốc là của chủ)
  assert.throws(() => CT.ganVaoStore(s, CT.docCauHinh({...CAUHINH, MST: '0309999999', TenCty: 'ĐỐI TÁC'})), /MST gốc/);
  assert.equal(CT.doiChieu(CT.docCauHinh({...CAUHINH, MST: '0309999999'}), CT.docDuLieu(file)).code, 'GP_LECH_MST');
  kiem('sau giấy phép MST đối tác bị từ chối');

  // gói lô mang MST đối tác: khôi phục sang máy khác (chủ dữ liệu khác) — đối tác vẫn là đối tác, MST gốc máy đích giữ nguyên
  const pkg = LoRung.parsePackage(JSON.stringify(LoRung.exportLot(s.load(), 'o1', 'f1', {}))); assert.ok(pkg.ok, pkg.error);
  const file2 = path.join(tmp(t), 'may2.sqlite'), s2 = new Store(file2);
  CT.ganVaoStore(s2, CT.docCauHinh({...CAUHINH, MST: '4009876543', TenCty: 'CHỦ MÁY 2'}));
  s2.applyLot(pkg.pkg);
  const L2 = s2.load(), f = Object.values(Object.values(L2.rs)[0].forests)[0];
  assert.equal(f.info.muaHang.mst, '0309999999');
  assert.equal(CT.docDuLieu(file2).marker, '4009876543');
  assert.equal(Object.values(L2.congTy).filter(c => c.mst === '4009876543').length, 1, 'máy 2 chỉ có đúng một công ty giấy phép');
  s2.close(); s.close();
});

test('TC-45: đối tác cùng MST với chủ dữ liệu — chỉ cảnh báo trùng, không gộp/không ghi đè công ty giấy phép, MST gốc giữ nguyên', t => {
  const file = path.join(tmp(t), 'hakqn.sqlite'), s = new Store(file), gp = CT.docCauHinh(CAUHINH);
  const ctGp = CT.ganVaoStore(s, gp);
  const db = s.load();
  const trung = {...MH.newCompany(), id: 'kx', ten: 'CHI NHÁNH NHẬP NHẦM CÙNG MST', mst: '4001234567', diaChi: 'Nơi khác'};
  const v = MH.validate(trung, db.congTy, 'kx');
  assert.deepEqual(v.errors, []); assert.ok(v.warnings.some(w => /đã có ở công ty/.test(w)), 'có cảnh báo trùng MST');
  db.congTy.kx = trung; s.save(db);
  const L = s.load();
  assert.equal(L.congTy[ctGp.id].ten, CAUHINH.TenCty); assert.equal(L.congTy.kx.ten, 'CHI NHÁNH NHẬP NHẦM CÙNG MST');
  assert.equal(CT.docDuLieu(file).marker, '4001234567');
  s.close();
});
