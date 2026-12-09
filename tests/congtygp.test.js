'use strict';
/* Công ty trong giấy phép HAK và đối chiếu MST với dữ liệu trên máy (src/congtygp.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const CT = require('../src/congtygp');
const {Store} = require('../src/store');

const CAUHINH = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: '0901234567', DiaChiThuMua: '', MaHS: '', NhaMay: ''};
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-congty-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };

test('docCauHinh: đủ thông tin → công ty chuẩn; thiếu/sai → lỗi nêu rõ', () => {
  const r = CT.docCauHinh(CAUHINH);
  assert.equal(r.ok, true); assert.equal(r.mst, '4001234567'); assert.equal(r.congTy.ten, CAUHINH.TenCty); assert.equal(r.congTy.mst, '4001234567');
  assert.equal(CT.docCauHinh({...CAUHINH, MST: '4001234567-001'}).congTy.mst, '4001234567-001', 'MST 13 số hiện có gạch');
  assert.equal(CT.docCauHinh({...CAUHINH, MST: ' 400 123 4567 '}).mst, '4001234567', 'bỏ khoảng trắng');
  for (const c of [null, undefined, {}, []]) { const x = CT.docCauHinh(c); assert.equal(x.ok, false); assert.equal(x.code, 'GP_THIEU_CONG_TY'); }
  assert.match(CT.docCauHinh({...CAUHINH, MST: ''}).error, /mã số thuế/);
  assert.match(CT.docCauHinh({...CAUHINH, TenCty: ''}).error, /tên công ty/);
  assert.match(CT.docCauHinh({...CAUHINH, DiaChi: ''}).error, /địa chỉ/);
  assert.equal(CT.docCauHinh({...CAUHINH, MST: '12345'}).code, 'GP_CONG_TY_SAI');
  assert.equal(CT.docCauHinh({...CAUHINH, MST: 123}).ok, false, 'MST không phải chuỗi');
  assert.equal(CT.docCauHinh({...CAUHINH, TenCty: 'x'.repeat(201)}).code, 'GP_CONG_TY_SAI');
});

test('doiChieu: đã ghi MST → trùng thì qua, lệch thì chặn và nêu cả hai MST', () => {
  const gp = CT.docCauHinh(CAUHINH);
  assert.deepEqual(CT.doiChieu(gp, {marker: '4001234567', companies: []}), {ok: true, hanhDong: 'khop'});
  const x = CT.doiChieu(gp, {marker: '0309999999', markerTen: 'CÔNG TY KHÁC', companies: []});
  assert.equal(x.ok, false); assert.equal(x.code, 'GP_LECH_MST');
  assert.match(x.error, /4001234567/); assert.match(x.error, /0309999999/); assert.match(x.error, /CÔNG TY KHÁC/); assert.match(x.error, /cấp lại/);
});

test('doiChieu: chưa ghi MST (dữ liệu cũ hoặc mới): có công ty cùng MST thì nhận; rỗng thì nhận; công ty khác hẳn thì chặn', () => {
  const gp = CT.docCauHinh(CAUHINH);
  assert.equal(CT.doiChieu(gp, {companies: [{id: 'a', ten: 'X', mst: '0309999999'}, {id: 'b', ten: 'Y', mst: '4001234567'}]}).hanhDong, 'nhan-cong-ty');
  assert.equal(CT.doiChieu(gp, {companies: [{id: 'b', ten: 'Y', mst: '4001234567-001'}]}).ok, false, 'MST 13 số khác MST 10 số');
  assert.equal(CT.doiChieu(gp, {companies: []}).hanhDong, 'nhan-moi');
  const x = CT.doiChieu(gp, {companies: [{id: 'a', ten: 'X', mst: '0309999999'}]});
  assert.equal(x.ok, false); assert.equal(x.code, 'GP_LECH_MST'); assert.match(x.error, /không trùng công ty nào/);
  assert.equal(CT.doiChieu({ok: false, code: 'GP_THIEU_CONG_TY', error: 'e'}, {companies: []}).code, 'GP_THIEU_CONG_TY');
});

test('doiChieu: không còn chế độ "cài mới" bỏ đối chiếu (Setup Cài mới không gắn dữ liệu công ty khác sang giấy phép)', () => {
  const gp = CT.docCauHinh(CAUHINH);
  const r = CT.doiChieu(gp, {marker: '0309999999', companies: [{id: 'a', mst: '0309999999'}]}, 'moi');
  assert.equal(r.ok, false); assert.equal(r.code, 'GP_LECH_MST');
});

test('docDuLieu: file không có → dữ liệu mới; ganVaoStore ghi MST và công ty, đọc lại khớp', t => {
  const dir = tmp(t), f = path.join(dir, 'hakqn.sqlite');
  assert.deepEqual(CT.docDuLieu(f), {marker: null, markerTen: '', companies: [], coDuLieu: false, coFile: false});
  const s = new Store(f);
  try {
    const gp = CT.docCauHinh(CAUHINH);
    const ct = CT.ganVaoStore(s, gp, Date.UTC(2026, 10, 29));
    assert.equal(ct.id, 'gp4001234567'); assert.equal(ct.ten, CAUHINH.TenCty);
    const db = s.load();
    assert.equal(db.congTy.gp4001234567.mst, '4001234567'); assert.equal(db.congTy.gp4001234567.sdt, '0901234567');
    assert.equal(db.congTy.gp4001234567.diaChiGiao.length, 0);
    assert.equal(Object.keys(db).includes('lk:congTyGp'), false, 'khóa gốc không lẫn vào dữ liệu hồ sơ');
  } finally { s.close(); }
  const du = CT.docDuLieu(f);
  assert.equal(du.marker, '4001234567'); assert.equal(du.markerTen, CAUHINH.TenCty); assert.equal(du.companies.length, 1); assert.equal(du.coFile, true);
  assert.equal(CT.doiChieu(CT.docCauHinh(CAUHINH), du).hanhDong, 'khop');
  assert.equal(CT.doiChieu(CT.docCauHinh({...CAUHINH, MST: '0309999999'}), du).code, 'GP_LECH_MST');
});

test('ganVaoStore: cập nhật công ty cùng MST (giữ trường khác), giữ công ty khác; lưu toàn bộ sau đó không làm mất khóa gốc', t => {
  const f = path.join(tmp(t), 'hakqn.sqlite'), s = new Store(f);
  try {
    const db0 = s.load(); db0.congTy = {k1: {id: 'k1', ten: 'CTY CŨ', mst: '4001234567', diaChi: 'cũ', nguoiDaiDien: 'Ông A', sdt: '1', diaChiGiao: [], lat: null, lng: null}, k2: {id: 'k2', ten: 'CTY KHÁC', mst: '0309999999', diaChi: 'x', diaChiGiao: []}};
    s.save(db0);
    CT.ganVaoStore(s, CT.docCauHinh({...CAUHINH, TenCty: 'CTY MỚI', SDT: ''}));
    const db = s.load();
    assert.equal(Object.keys(db.congTy).length, 2, 'không thêm trùng, không xóa công ty khác');
    assert.equal(db.congTy.k1.ten, 'CTY MỚI'); assert.equal(db.congTy.k1.nguoiDaiDien, 'Ông A', 'giữ người đại diện'); assert.equal(db.congTy.k1.sdt, '1', 'SĐT trống trong giấy phép không xóa SĐT đang có');
    assert.equal(db.congTy.k2.ten, 'CTY KHÁC');
    s.save(db); // lưu toàn bộ như app vẫn làm
    assert.equal(CT.docDuLieu(f).marker, '4001234567', 'lưu toàn bộ không xóa khóa gốc');
  } finally { s.close(); }
});

test('ganVaoStore: khóa trường theo giấy phép và từ chối đổi MST gốc ngay tại tầng lưu trữ', t => {
  const f = path.join(tmp(t), 'hakqn.sqlite'), s = new Store(f);
  try {
    assert.deepEqual(CT.truongKhoa(CT.docCauHinh(CAUHINH).congTy), ['ten', 'diaChi', 'mst', 'sdt']);
    assert.deepEqual(CT.truongKhoa(CT.docCauHinh({...CAUHINH, SDT: ''}).congTy), ['ten', 'diaChi', 'mst']);
    const a = CT.ganVaoStore(s, CT.docCauHinh(CAUHINH));
    assert.deepEqual(a.giayPhep, ['ten', 'diaChi', 'mst', 'sdt']);
    const before = s.load();
    assert.throws(() => CT.ganVaoStore(s, CT.docCauHinh({...CAUHINH, MST: '0309999999', TenCty: 'CÔNG TY KHÁC'})), /MST gốc/);
    assert.deepEqual(s.load(), before);
    assert.equal(CT.docDuLieu(f).marker, '4001234567');
    s.db.prepare('UPDATE meta SET value=? WHERE key=?').run('bad-json', CT.KEY);
    assert.throws(() => CT.docDuLieu(f), /MST gốc/);
    assert.throws(() => CT.ganVaoStore(s, CT.docCauHinh(CAUHINH)), /MST gốc/);
    for (const marker of ['{}', '{"mst":"abc4001234567"}', '{"mst":""}']) {
      s.db.prepare('UPDATE meta SET value=? WHERE key=?').run(marker, CT.KEY);
      assert.throws(() => CT.docDuLieu(f), /MST gốc/);
    }
  } finally { s.close(); }
});

test('ganVaoStore: thông báo cho người dùng khi lần đầu gắn MST vào dữ liệu có sẵn và khi giấy phép mới đổi tên/địa chỉ/SĐT cùng MST; dữ liệu trống không thông báo', t => {
  const f = path.join(tmp(t), 'hakqn.sqlite'), s = new Store(f);
  try {
    const kq0 = {thongBao: []};
    CT.ganVaoStore(s, CT.docCauHinh(CAUHINH), undefined, kq0);
    assert.deepEqual(kq0.thongBao, [], 'dữ liệu hoàn toàn trống: không có gì để báo');
    // dữ liệu cũ có công ty cùng MST nhưng chưa ghi MST gốc: xóa khóa gốc để giả lập
    s.db.prepare('DELETE FROM meta WHERE key=?').run(CT.KEY);
    const kq1 = {thongBao: []};
    CT.ganVaoStore(s, CT.docCauHinh(CAUHINH), undefined, kq1);
    assert.equal(kq1.thongBao.length, 1);
    assert.match(kq1.thongBao[0], /chưa ghi mã số thuế/); assert.match(kq1.thongBao[0], /4001234567/); assert.match(kq1.thongBao[0], /HOÀNG ANH KHÔI QUẢNG NAM/);
    const kq2 = {thongBao: []};
    CT.ganVaoStore(s, CT.docCauHinh({...CAUHINH, TenCty: 'TÊN MỚI', DiaChi: 'Địa chỉ mới', SDT: '0988000111'}), undefined, kq2);
    assert.equal(kq2.thongBao.length, 1);
    const m = kq2.thongBao[0];
    assert.match(m, /đã đổi thông tin công ty/); assert.match(m, /Tên công ty: “CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM” → “TÊN MỚI”/);
    assert.match(m, /Địa chỉ: “Quảng Nam” → “Địa chỉ mới”/); assert.match(m, /Số điện thoại: “0901234567” → “0988000111”/);
    const kq3 = {thongBao: []};
    CT.ganVaoStore(s, CT.docCauHinh({...CAUHINH, TenCty: 'TÊN MỚI', DiaChi: 'Địa chỉ mới', SDT: '0988000111'}), undefined, kq3);
    assert.deepEqual(kq3.thongBao, [], 'không đổi gì: không thông báo');
  } finally { s.close(); }
});

test('lechDuLieuNgoai: bản sao lưu/gói nhập cùng công ty hoặc không có công ty → được; công ty khác → từ chối nêu rõ; có MST gốc trong file', () => {
  const gp = CT.docCauHinh(CAUHINH);
  assert.equal(CT.lechDuLieuNgoai(gp, {}, null), null, 'không có công ty: không đối chiếu');
  assert.equal(CT.lechDuLieuNgoai(gp, {a: {id: 'a', ten: 'X', mst: '4001234567'}}, null), null, 'cùng MST');
  assert.match(CT.lechDuLieuNgoai(gp, {a: {id: 'a', ten: 'X', mst: '4001234567-001'}}, null), /công ty khác/, 'chi nhánh khác trụ sở');
  const x = CT.lechDuLieuNgoai(gp, {a: {id: 'a', ten: 'CÔNG TY KHÁC', mst: '0309999999'}}, null);
  assert.match(x, /công ty khác/); assert.match(x, /0309999999/); assert.match(x, /Dữ liệu hiện tại không bị thay đổi/);
  assert.match(CT.lechDuLieuNgoai(gp, [], '0309999999'), /0309999999/, 'MST gốc ghi trong file');
  assert.equal(CT.lechDuLieuNgoai(gp, [], '4001234567'), null, 'MST gốc trùng');
});


test('MST: không chấp nhận chữ, dấu phân cách sai hoặc mã chi nhánh thiếu số', () => {
  for (const mst of ['abc4001234567', '4001234567xyz', '400-1234567', '4001234567-01', '4001234567/001']) {
    assert.equal(CT.docCauHinh({...CAUHINH, MST: mst}).ok, false, mst);
  }
  assert.equal(CT.chuanMst('4001234567001'), '4001234567001');
  assert.equal(CT.chuanMst('4001234567-001'), '4001234567001');
  assert.equal(CT.chuanMst('400.123.4567'), '4001234567');
});

test('docDuLieu: không coi file rỗng hoặc đường dẫn thư mục là dữ liệu mới', t => {
  const d = tmp(t), f = path.join(d, 'hakqn.sqlite');
  fs.writeFileSync(f, '');
  assert.throws(() => CT.docDuLieu(f), /không hợp lệ/);
  assert.throws(() => CT.docDuLieu(d), /không hợp lệ/);
  assert.equal(fs.statSync(f).size, 0);
});

test('strict legacy owner verification rejects ambiguous or unbound populated databases',()=>{
  const gp=CT.docCauHinh(CAUHINH), matching={mst:gp.mst}, foreign={mst:'0309999999'};
  for(const du of [{companies:[],coDuLieu:true},{companies:[matching,foreign],coDuLieu:true},{companies:[matching,{mst:''}],coDuLieu:true}])
    assert.equal(CT.doiChieuChuSoHuu(gp,du).code,'GP_CHUA_RO_CHU_SO_HUU');
  assert.equal(CT.doiChieuChuSoHuu(gp,{companies:[],coDuLieu:false}).ok,true);
  assert.equal(CT.doiChieuChuSoHuu(gp,{companies:[matching],coDuLieu:true}).ok,true);
  assert.equal(CT.doiChieuChuSoHuu(gp,{marker:gp.mst,companies:[matching,foreign],coDuLieu:true}).ok,true);
});

test('database identity persists across same-MST license updates and rejects invalid product binding',t=>{
  const file=path.join(tmp(t),'hakqn.sqlite'), st=new Store(file), gp=CT.docCauHinh(CAUHINH);
  try {
    CT.ganVaoStore(st,gp);
    const first=CT.docTuDb(st.db);
    assert.match(first.databaseId,/^[0-9a-f-]{36}$/);
    assert.equal(first.productId,'com.hakgroup.hakqn');
    CT.ganVaoStore(st,CT.docCauHinh({...CAUHINH,TenCty:'Test update'}));
    assert.equal(CT.docTuDb(st.db).databaseId,first.databaseId);
    const raw=JSON.parse(st.db.prepare('SELECT value FROM meta WHERE key=?').get(CT.KEY).value);
    st.db.prepare('UPDATE meta SET value=? WHERE key=?').run(JSON.stringify({...raw,productId:'other.product'}),CT.KEY);
    assert.throws(()=>CT.docTuDb(st.db),/MST gốc/);
    assert.throws(()=>CT.ganVaoStore(st,gp),/định danh/);
  } finally { st.close(); }
});
