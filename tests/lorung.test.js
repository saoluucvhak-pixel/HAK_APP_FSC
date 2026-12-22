'use strict';
const {bo30} = require('./_bo30');   // gỡ phần bổ sung 3.0 (ID dòng, liên kết, danh mục mới) khi so với mốc trước 3.0
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const {Store} = require('../src/store');
const L = require('../src/lorung');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-lo-'));
const clone = o => JSON.parse(JSON.stringify(o));

const pc = (so, kl, ngay = '05/10/2026') => ({_row: 2, stt: '1', ngay, bienSo: '92C-12345', soPhieu: so, kl, noiGiao: 'NM', ghiChu: ''});
/* từ cấu trúc 2.0 (giai đoạn 3) SQLite lưu lô đã chuẩn hóa (có đội, nhân công có doiId): dữ liệu thử dựng sẵn ở dạng đó để so sánh trực tiếp */
const M = require('../src/model');
const lot0 = (id, ma, kl) => ({id, info: {maRung: ma, tenRung: 'Lô ' + ma, vanChuyen: {mode: 'coDinh', coDinh: 52000, bac: []}, muaHang: {congTyId: 'c9', ten: 'CÔNG TY MUA', mst: '', diaChiId: '', diaChiNhan: 'Địa chỉ công ty', diaChi: 'KCN X', xacNhan: '2026-10-01T00:00:00.000Z'}},
  nc: [{ten: 'NV 1', chucDanh: 'Tổ trưởng'}], dx: [{bienSo: '92C-12345', chuXe: 'XE'}], pc: [pc('P1-' + ma, kl), pc('P2-' + ma, kl)], exp: {soVC: '07'}, ncFile: 'nc.xlsx', ncAt: '2026-10-02'});
const lot = (id, ma, kl) => M.ensureForest(lot0(id, ma, kl));
const base = () => ({v: 2, dinhMuc: {'Tổ trưởng': {qa: '1 bộ'}, 'Phụ': {qa: 'x'}}, bienAlias: {'92c12345': '92C-12345', 'khac': '11A-1'}, congTy: {}, rs: {
  o1: {id: 'o1', info: {ma: 'CR-1', ten: 'CHỦ MỘT', cccd: '049000000001'}, forests: {fa: lot('fa', 'LO-A', 10), fb: lot('fb', 'LO-B', 20)}},
  o2: {id: 'o2', info: {ma: 'CR-2', ten: 'CHỦ HAI', cccd: '049000000002'}, forests: {fc: lot('fc', 'LO-C', 30)}}}});
const open = (d, name = 'a.sqlite') => { const s = new Store(path.join(d, name)); return s; };

test('ghi đè khi khôi phục chỉ thay ĐÚNG lô trùng, giữ lô khác của chủ và chủ khác', () => {
  const d = tmp(), s = open(d); s.save(base());
  const file = {v: 2, rs: {o1: {id: 'o1', info: {ma: 'CR-1', ten: 'CHỦ MỘT', cccd: '049000000001'}, forests: {fa: Object.assign(lot('fa', 'LO-A', 99), {})}}}};   // file chỉ có lô A
  const pv = s.previewImport(file), o = pv.plan.owners[0];
  assert.strictEqual(o.forests[0].state, 'trung'); assert.deepStrictEqual(o.giu.map(x => x.ma), ['LO-B'], 'xem trước báo lô B được GIỮ');
  const r = s.applyImport(file, 'overwrite'); assert.ok(fs.existsSync(r.backup));
  const db = s.load();
  assert.strictEqual(db.rs.o1.forests.fa.pc[0].kl, 99, 'lô A bị thay');
  assert.deepStrictEqual(bo30(db.rs.o1.forests.fb), base().rs.o1.forests.fb, 'lô B giữ nguyên');
  assert.deepStrictEqual(bo30({o2: db.rs.o2}).o2, base().rs.o2, 'chủ khác giữ nguyên');
});

test('skip giữ bản trên máy; lô mới trong file được thêm vào ĐÚNG chủ đã có', () => {
  const s = open(tmp()); s.save(base());
  const file = {v: 2, rs: {o1: {id: 'o1', info: {ma: 'CR-1', ten: 'CHỦ MỘT', cccd: '049000000001'}, forests: {fa: lot('fa', 'LO-A', 99), fz: lot('fz', 'LO-Z', 5)}}}};
  const pv = s.previewImport(file).plan.owners[0]; assert.deepStrictEqual(pv.forests.map(f => f.state), ['trung', 'moi']);
  s.applyImport(file, 'skip'); const db = s.load();
  assert.strictEqual(db.rs.o1.forests.fa.pc[0].kl, 10); assert.ok(db.rs.o1.forests.fz); assert.ok(db.rs.o1.forests.fb);
});

test('mâu thuẫn ID / mã lô / chủ rừng: dừng, không ghi, không sao lưu, liệt kê hồ sơ', () => {
  const d = tmp(), s = open(d); s.save(base()); const before = JSON.stringify(s.load());
  const cases = {
    'ID lô khớp A nhưng mã lô khớp B': {o1: {id: 'o1', info: {ma: 'CR-1', cccd: '049000000001', ten: 'x'}, forests: {fa: lot('fa', 'LO-B', 1)}}},
    'mã lô đã có dưới chủ khác': {o1: {id: 'o1', info: {ma: 'CR-1', cccd: '049000000001', ten: 'x'}, forests: {fq: lot('fq', 'LO-C', 1)}}},
    'chủ không khớp mà mã lô đã có trên máy': {oz: {id: 'oz', info: {ma: 'CR-9', cccd: '049000000009', ten: 'x'}, forests: {fq: lot('fq', 'LO-A', 1)}}},
    'ID chủ khớp chủ 1 nhưng CCCD khớp chủ 2': {o1: {id: 'o1', info: {ma: 'CR-1', cccd: '049000000002', ten: 'x'}, forests: {}}},
    'mã lô trùng hai lần trong file': {oz: {id: 'oz', info: {ma: 'CR-9', cccd: '049000000009', ten: 'x'}, forests: {f1: lot('f1', 'LO-N', 1), f2: lot('f2', 'LO-N', 2)}}}};
  for (const [name, rs] of Object.entries(cases)) {
    const pv = s.previewImport({v: 2, rs}); assert.ok(!pv.plan.ok && pv.plan.conflicts.length, 'xem trước phải báo mâu thuẫn: ' + name);
    for (const st of ['skip', 'overwrite', 'both']) assert.throws(() => s.applyImport({v: 2, rs}, st), /mâu thuẫn/, name + ' / ' + st);
  }
  assert.strictEqual(JSON.stringify(s.load()), before);
  assert.ok(!fs.existsSync(path.join(d, 'backups')) || fs.readdirSync(path.join(d, 'backups')).every(f => !f.startsWith('truoc-khoi-phuc')), 'không sao lưu/ghi khi dừng vì mâu thuẫn');
});

test('lỗi giữa giao dịch (ghi đè): hoàn tác toàn bộ, kể cả phần đã ghi trước đó', () => {
  const d = tmp(), s = open(d); s.save(base()); const before = JSON.stringify(s.load());
  s.db.exec("CREATE TRIGGER sap BEFORE UPDATE ON forests WHEN NEW.ma_rung='LO-A' BEGIN SELECT RAISE(ABORT, 'loi gia lap giua giao dich'); END;");
  const file = {v: 2, rs: {o7: {id: 'o7', info: {ma: 'CR-7', ten: 'CHỦ MỚI', cccd: '049000000007'}, forests: {}}, o1: {id: 'o1', info: {ma: 'CR-1', cccd: '049000000001', ten: 'x'}, forests: {fa: lot('fa', 'LO-A', 77)}}}};
  assert.throws(() => s.applyImport(file, 'overwrite'), /loi gia lap/);
  assert.strictEqual(JSON.stringify(s.load()), before, 'chủ mới ghi trước đó cũng phải được hoàn tác');
  assert.throws(() => s.applyLot(L.parsePackage(JSON.stringify(L.seal(L.exportLot((() => { const x = base(); x.rs.o1.forests.fa.pc[0].kl = 55; return x; })(), 'o1', 'fa'), sha)), sha).pkg, 'thay'), /loi gia lap/);
  assert.strictEqual(JSON.stringify(s.load()), before);
});

test('thay toàn bộ: bản sao lưu cũ chưa có danh mục công ty thì không xóa danh mục của máy; có sao lưu trước', () => {
  const s = open(tmp()); const b = base(); b.congTy = {c1: {id: 'c1', ten: 'X', diaChi: 'Y', diaChiGiao: []}}; s.save(b);
  const r = s.applyImport({v: 2, rs: {}}, 'replace'); assert.ok(fs.existsSync(r.backup));
  assert.deepStrictEqual(Object.keys(s.load().congTy), ['c1']); assert.strictEqual(Object.keys(s.load().rs).length, 0);
});

test('gói lô: đúng một lô, đủ dữ liệu, không lẫn lô/chủ khác, có loại, phiên bản, thời điểm, nhận diện chủ', () => {
  const db = base(), pkg = L.seal(L.exportLot(db, 'o1', 'fa', {now: '2026-10-20T01:00:00.000Z', version: '1.1.0'}), sha);
  assert.strictEqual(pkg.loai, 'HAKQN_LO_RUNG'); assert.strictEqual(pkg.dinhDang, 1); assert.strictEqual(pkg.xuatLuc, '2026-10-20T01:00:00.000Z'); assert.strictEqual(pkg.maLo, 'LO-A');
  assert.strictEqual(pkg.chuRung.info.cccd, '049000000001'); assert.ok(!pkg.chuRung.forests);
  assert.deepStrictEqual(pkg.lo, db.rs.o1.forests.fa, 'đủ dữ liệu lô: thông tin, nhân công, xe, phiếu cân, đơn giá, cấu hình biểu mẫu, dấu vết nhập, công ty đã chốt');
  assert.strictEqual(pkg.lo.info.muaHang.diaChi, 'KCN X');
  const txt = JSON.stringify(pkg);
  for (const kh of ['LO-B', 'LO-C', 'CHỦ HAI', '049000000002', 'lookup', 'token', 'refresh']) assert.ok(!txt.includes(kh), 'không chứa: ' + kh);
  assert.deepStrictEqual(Object.keys(pkg.dungChung.dinhMuc), ['Tổ trưởng'], 'chỉ định mức lô cần'); assert.deepStrictEqual(Object.keys(pkg.dungChung.bienAlias), ['92c12345']);
  assert.deepStrictEqual(pkg.kiemTra, {nc: 1, dx: 1, pc: 2, tongTan: 20});
  assert.strictEqual(L.fileName(pkg, '2026-10-20'), 'HAKQN_LoRung_LO-A_2026-10-20.json');
});

test('xuất A, sửa A, khôi phục A: A về đúng bản sao lưu, B và chủ khác giữ nguyên; mặc định giữ bản hiện có', () => {
  const d = tmp(), s = open(d); s.save(base());
  const pkg = L.seal(L.exportLot(s.load(), 'o1', 'fa'), sha);
  const db = s.load(); db.rs.o1.forests.fa.pc.push(pc('PX', 5)); db.rs.o1.forests.fa.info.tenRung = 'ĐÃ SỬA'; db.rs.o1.forests.fb.pc.push(pc('PB', 1)); s.save(db);
  const edited = JSON.stringify(s.load());
  let pv = s.previewLot(pkg); assert.strictEqual(pv.lo.state, 'trung'); assert.strictEqual(pv.existing.pc, 3); assert.strictEqual(pv.incoming.pc, 2); assert.deepStrictEqual(pv.giuTrongChu.map(x => x.ma), ['LO-B']);
  let r = s.applyLot(pkg); assert.strictEqual(r.doi, false, 'mặc định giữ bản hiện có'); assert.strictEqual(JSON.stringify(s.load()), edited);
  r = s.applyLot(pkg, 'thay'); assert.ok(r.doi && fs.existsSync(r.backup));
  const after = s.load();
  assert.deepStrictEqual(bo30(after.rs.o1.forests.fa), base().rs.o1.forests.fa, 'A trở lại đúng bản sao lưu');
  assert.strictEqual(after.rs.o1.forests.fb.pc.length, 3, 'B giữ nguyên (kể cả chỉnh sửa mới)'); assert.deepStrictEqual(bo30({o2: after.rs.o2}).o2, base().rs.o2);
});

test('cùng ca, qua luồng nhập bản sao lưu toàn bộ cũ với lựa chọn ghi đè', () => {
  const s = open(tmp()); s.save(base()); const full = clone(s.load());                    // "bản sao lưu cũ" toàn bộ
  const db = s.load(); db.rs.o1.forests.fa.pc.push(pc('PX', 5)); db.rs.o1.forests.fb.pc.push(pc('PB', 1)); db.rs.o2.forests.fc.pc.push(pc('PC', 2)); s.save(db);
  const justA = {v: 2, rs: {o1: Object.assign(clone(full.rs.o1), {forests: {fa: full.rs.o1.forests.fa}})}};              // file chỉ chứa lô A
  s.applyImport(justA, 'overwrite'); const after = s.load();
  const {canDoiChieu, ...restoredA} = after.rs.o1.forests.fa;
  assert.deepStrictEqual(restoredA, full.rs.o1.forests.fa);
  assert.deepStrictEqual(canDoiChieu.map(x => x.loai), ['nhancong', 'xe']);
  assert.strictEqual(after.rs.o1.forests.fb.pc.length, 3); assert.strictEqual(after.rs.o2.forests.fc.pc.length, 3);
  s.applyImport(full, 'overwrite');
  const {canDoiChieu: canB, ...restoredB} = s.load().rs.o1.forests.fb;
  assert.deepStrictEqual(restoredB, full.rs.o1.forests.fb, 'ghi đè bằng bản sao lưu đầy đủ vẫn đúng');
  assert.deepStrictEqual(canB.map(x => x.loai), ['nhancong', 'xe']);
});

test('chuyển sang máy mới: tạo chủ mới, đủ dữ liệu, tổng tấn khớp, thêm thiết lập dùng chung còn thiếu, giữ thiết lập của máy đích', () => {
  const src = open(tmp(), 's.sqlite'); src.save(base());
  const pkg = L.parsePackage(JSON.stringify(L.seal(L.exportLot(src.load(), 'o1', 'fa'), sha)), sha).pkg;
  const dst = open(tmp(), 'd.sqlite'); dst.save({v: 2, dinhMuc: {'Tổ trưởng': {qa: '2 bộ (máy đích)'}}, rs: {}, congTy: {}});
  const pv = dst.previewLot(pkg); assert.strictEqual(pv.chu.state, 'moi'); assert.strictEqual(pv.lo.state, 'moi');
  assert.ok(pv.dungChung.khac.some(x => /Tổ trưởng/.test(x.text) && /DÙNG BẢN CỦA MÁY ĐÍCH/.test(x.text))); assert.ok(pv.dungChung.them.some(x => /92c12345/.test(x.text))); assert.ok(pv.ghiChu.some(x => /CÔNG TY MUA/.test(x)));
  const r = dst.applyLot(pkg); assert.ok(r.doi); const db = dst.load();
  const oid = Object.keys(db.rs)[0]; assert.strictEqual(db.rs[oid].info.cccd, '049000000001');
  const f = Object.values(db.rs[oid].forests)[0]; assert.deepStrictEqual(bo30(f), base().rs.o1.forests.fa);
  assert.strictEqual(L.sumKl(f.pc), 20); assert.strictEqual(db.dinhMuc['Tổ trưởng'].qa, '2 bộ (máy đích)', 'giữ thiết lập của máy đích'); assert.strictEqual(db.bienAlias['92c12345'], '92C-12345');
  assert.strictEqual(f.info.muaHang.diaChi, 'KCN X');
});

test('máy đích chưa có định mức: không tạo khóa dinhMuc rỗng làm mất định mức mặc định', () => {
  const dst = open(tmp()); dst.save({v: 2, rs: {}}); const src = base(); src.dinhMuc = {};
  dst.applyLot(L.parsePackage(L.exportLot(src, 'o1', 'fa')).pkg); assert.ok(!('dinhMuc' in dst.load()) || Object.keys(dst.load().dinhMuc).length === 0);
});

test('thêm lô vào đúng chủ đã có (khớp theo CCCD dù khác ID); nhập lại cùng file không đổi gì', () => {
  const src = open(tmp(), 's.sqlite'); src.save(base()); const pkg = L.seal(L.exportLot(src.load(), 'o1', 'fb'), sha);
  const dst = open(tmp(), 'd.sqlite'); const b = base(); delete b.rs.o1.forests.fb; b.rs.o1x = b.rs.o1; delete b.rs.o1; b.rs.o1x.id = 'o1x'; dst.save(b);     // cùng chủ, khác ID nội bộ, chưa có lô B
  const pv = dst.previewLot(pkg); assert.strictEqual(pv.chu.state, 'co'); assert.strictEqual(pv.chu.existingId, 'o1x'); assert.strictEqual(pv.lo.state, 'moi');
  assert.ok(dst.applyLot(pkg).doi); assert.ok(dst.load().rs.o1x.forests.fb); assert.strictEqual(Object.keys(dst.load().rs).length, 2);
  const snap = JSON.stringify(dst.load()); assert.strictEqual(dst.previewLot(pkg).lo.state, 'trung'); assert.strictEqual(dst.applyLot(pkg).doi, false); assert.strictEqual(JSON.stringify(dst.load()), snap);
});

test('mã lô trùng dưới chủ khác: dừng, không ghi', () => {
  const src = open(tmp(), 's.sqlite'); src.save(base()); const pkg = L.exportLot(src.load(), 'o1', 'fa');
  const dst = open(tmp(), 'd.sqlite'); const b = base(); b.rs.o2.forests.fq = lot('fq', 'LO-A', 1); delete b.rs.o1.forests.fa; dst.save(b); const before = JSON.stringify(dst.load());   // LO-A thuộc chủ HAI trên máy đích
  const pv = dst.previewLot(pkg); assert.ok(!pv.ok); assert.match(pv.conflicts[0].moTa, /CHỦ HAI/);
  assert.throws(() => dst.applyLot(pkg, 'thay'), /đối chiếu/); assert.strictEqual(JSON.stringify(dst.load()), before);
});

test('file hỏng, sai loại, sai phiên bản, thiếu mã lô hoặc chủ, bị sửa: báo lỗi trước khi ghi', () => {
  const good = L.seal(L.exportLot(base(), 'o1', 'fa'), sha), txt = JSON.stringify(good), P = (o, h = sha) => L.parsePackage(typeof o === 'string' ? o : JSON.stringify(o), h);
  assert.ok(P(txt).ok);
  assert.match(P('{không phải json').error, /JSON/);
  assert.match(P(txt.slice(0, txt.length - 40)).error, /JSON/, 'file cắt dở');
  assert.match(P({v: 2, rs: {}}).error, /TOÀN BỘ/); assert.match(P({a: 1}).error, /không phải gói/);
  assert.match(P(Object.assign(clone(good), {dinhDang: 2})).error, /mới hơn/); assert.match(P(Object.assign(clone(good), {dinhDang: 0})).error, /Sai phiên bản/);
  const noMa = clone(good); noMa.lo.info.maRung = ''; assert.match(P(noMa).error, /mã lô/);
  const noOwner = clone(good); delete noOwner.chuRung; assert.match(P(noOwner).error, /chủ rừng/);
  const multi = clone(good); multi.lo.forests = {x: {}}; assert.match(P(multi).error, /đúng một lô/);
  const tamper = clone(good); tamper.lo.pc[0].kl = 999; assert.match(P(tamper).error, /hỏng|sửa/);
  const noSeal = clone(good); delete noSeal.maKiemTra; assert.match(P(noSeal).error, /hỏng|sửa/);
  const badNc = clone(good); badNc.lo.nc = 'x'; assert.match(L.parsePackage(badNc).error, /bị hỏng/);
  // bản sao lưu toàn bộ không đi qua luồng lô và ngược lại
  assert.ok(!P({v: 2, rs: {}}).ok);
});

test('giữ cả hai: bắt buộc xác nhận mã mới, kiểm tra cùng quy tắc ở xem trước và lúc ghi (lô đã có, lô khác trong file, mã mới trùng nhau)', () => {
  const d = tmp(), s = open(d); s.save(base());
  const file = {v: 2, rs: {o1: {id: 'o1', info: {ma: 'CR-1', ten: 'CHỦ MỘT', cccd: '049000000001'}, forests: {fa: lot('fa', 'LO-A', 99), fz: lot('fz', 'LO-Z', 5)}}}};
  let pv = s.previewImport(file, {strategy: 'both'}); assert.strictEqual(pv.plan.nhanBan, 1); assert.ok(!pv.plan.ok); assert.match(pv.plan.maLoi[0].moTa, /Cần xác nhận mã mới/);
  assert.strictEqual(pv.plan.owners[0].forests[0].maGoiY, 'LO-A-2', 'có gợi ý mã');
  const before = JSON.stringify(s.load());
  const bad = {'chưa nhập': undefined, 'trùng mã cũ của chính lô': 'lo-a', 'trùng lô khác trên máy': ' LO-B ', 'trùng lô khác của chủ khác': 'LO-C', 'trùng lô mới trong file': 'LO-Z'};
  for (const [name, ma] of Object.entries(bad)) {
    const opts = {strategy: 'both', maMoi: ma === undefined ? {} : {fa: ma}};
    assert.ok(!s.previewImport(file, opts).plan.ok, 'xem trước phải từ chối: ' + name);
    assert.throws(() => s.applyImport(file, 'both', opts), /mã mới/, 'lúc ghi phải từ chối: ' + name);
  }
  assert.strictEqual(JSON.stringify(s.load()), before, 'từ chối thì không ghi, không đổi gì');
  const ok = {strategy: 'both', maMoi: {fa: 'LO-A-BAN-SAO'}}; assert.ok(s.previewImport(file, ok).plan.ok);
  s.applyImport(file, 'both', ok);
  const db = s.load(), lots = Object.values(db.rs.o1.forests), clone2 = lots.find(f => f.info.maRung === 'LO-A-BAN-SAO');
  assert.ok(clone2 && clone2.id !== 'fa' && clone2.pc[0].kl === 99); assert.ok(db.rs.o1.forests.fz, 'lô mới trong file được thêm');
  assert.strictEqual(L.duplicateGroups(db).length, 0, 'không còn mã trùng');
  assert.deepStrictEqual(bo30(db.rs.o1.forests.fa), base().rs.o1.forests.fa, 'lô gốc giữ nguyên');
});

test('đổi mã lô: dòng nhân công, xe, phiếu cân mang mã cũ đổi theo; dòng mang mã khác được báo, không tự đổi', () => {
  const f = lot('fa', 'LO-A', 10); f.nc[0].maRung = 'LO-A'; f.dx[0].maRung = 'lo-a'; f.pc[0].maRung = 'LO-A'; f.pc[1].maRung = 'LO-KHAC';
  const r = L.renameLot(f, 'LO-A-2');
  assert.strictEqual(r.forest.info.maRung, 'LO-A-2'); assert.deepStrictEqual(r.doi, {nc: 1, dx: 1, pc: 1});
  assert.strictEqual(r.forest.nc[0].maRung, 'LO-A-2'); assert.strictEqual(r.forest.dx[0].maRung, 'LO-A-2'); assert.strictEqual(r.forest.pc[0].maRung, 'LO-A-2'); assert.strictEqual(r.forest.pc[1].maRung, 'LO-KHAC');
  assert.strictEqual(r.khac.length, 1); assert.strictEqual(f.info.maRung, 'LO-A', 'không đổi bản gốc');
  assert.strictEqual(r.forest.pc.length, 2); assert.deepStrictEqual(r.forest.pc.map(p => p.soPhieu), f.pc.map(p => p.soPhieu), 'phiếu vẫn thuộc đúng lô, không mất');
});

test('giữ cả hai → xác nhận mã mới → sao lưu lô mới → khôi phục đúng lô mới: lô gốc và lô khác giữ nguyên', () => {
  const s = open(tmp()); const b = base(); b.rs.o1.forests.fa.nc[0].maRung = 'LO-A'; b.rs.o1.forests.fa.pc[0].maRung = 'LO-A'; s.save(b);
  const file = {v: 2, rs: {o1: {id: 'o1', info: b.rs.o1.info, forests: {fa: b.rs.o1.forests.fa}}}};
  s.applyImport(file, 'both', {maMoi: {fa: 'LO-A2'}});
  let db = s.load(); const nid = Object.keys(db.rs.o1.forests).find(k => db.rs.o1.forests[k].info.maRung === 'LO-A2'); assert.ok(nid && nid !== 'fa');
  assert.strictEqual(db.rs.o1.forests[nid].nc[0].maRung, 'LO-A2', 'dòng nhân công đổi theo mã mới');
  const pkg = L.parsePackage(JSON.stringify(L.seal(L.exportLot(db, 'o1', nid), sha)), sha).pkg, pv = s.previewLot(pkg);
  assert.ok(pv.ok, 'không còn mâu thuẫn ID/mã: ' + JSON.stringify(pv.conflicts)); assert.strictEqual(pv.lo.existingId, nid, 'chỉ về đúng lô mới');
  db.rs.o1.forests[nid].pc.push(pc('SUA', 1)); s.save(db); const before = s.load();
  assert.ok(s.applyLot(pkg, 'thay').doi); const after = s.load();
  assert.deepStrictEqual(after.rs.o1.forests[nid], pkg.lo, 'lô mới về đúng bản sao lưu');
  assert.deepStrictEqual(after.rs.o1.forests.fa, before.rs.o1.forests.fa, 'lô gốc giữ nguyên'); assert.deepStrictEqual(after.rs.o1.forests.fb, before.rs.o1.forests.fb); assert.deepStrictEqual(after.rs.o2, before.rs.o2);
});

test('dữ liệu cũ đã có mã trùng: liệt kê đầy đủ các lô khớp; khôi phục dừng đến khi đối chiếu (đổi mã); không tự sửa dữ liệu', () => {
  const s = open(tmp()), b = base(); b.rs.o2.forests.fd = lot('fd', 'lo-a', 7); b.rs.o1.forests.fe = lot('fe', ' LO-A', 3); s.save(b);
  const groups = L.duplicateGroups(s.load()); assert.strictEqual(groups.length, 1); assert.strictEqual(groups[0].lots.length, 3, 'đủ ba lô khớp');
  assert.deepStrictEqual(groups[0].lots.map(x => x.forest).sort(), ['fa', 'fd', 'fe'], 'liệt kê đủ ID các lô khớp');
  const pkg = L.parsePackage(L.exportLot(base(), 'o1', 'fa')).pkg, pv = s.previewLot(pkg);
  assert.ok(!pv.ok); assert.match(pv.conflicts[0].moTa, /trùng ở 3 lô/); assert.strictEqual(pv.conflicts[0].cacLo.length, 3);
  const snap = JSON.stringify(s.load()); assert.throws(() => s.applyLot(pkg, 'thay'), /đối chiếu/); assert.strictEqual(JSON.stringify(s.load()), snap, 'không đổi');
  assert.throws(() => s.applyImport({v: 2, rs: {o1: {id: 'o1', info: b.rs.o1.info, forests: {fa: b.rs.o1.forests.fa}}}}, 'overwrite'), /mâu thuẫn/);
  // đối chiếu: đổi mã hai lô thừa rồi khôi phục được
  const db = s.load(); ['fd', 'fe'].forEach((id, i) => { const o = id === 'fd' ? 'o2' : 'o1'; db.rs[o].forests[id] = L.renameLot(db.rs[o].forests[id], 'LO-DOI-' + i).forest; }); s.save(db);
  assert.strictEqual(L.duplicateGroups(s.load()).length, 0); assert.ok(s.previewLot(pkg).ok);
});

test('Lô 3a (T-06): matchOwner so mã chủ rừng không phân biệt hoa thường, chuẩn hóa khoảng trắng/CCCD; cùng mã chủ rừng nhưng khác CCCD báo mâu thuẫn; một bên thiếu CCCD vẫn khớp', () => {
  const cur = {
    v: 2,
    rs: {
      o1: {id: 'o1', info: {ma: 'CR-001', ten: 'NGUYỄN VĂN A', cccd: '049085001111'}, forests: {}}
    }
  };
  // Mã khác hoa thường, CCCD có khoảng trắng -> khớp cùng chủ rừng o1
  const m1 = L.matchOwner(cur, 'o_khac', {ma: 'cr-001', ten: 'NGUYỄN VĂN A', cccd: '049 085 001 111'});
  assert.strictEqual(m1.hit, 'o1');
  assert.strictEqual(m1.conflict, '');

  // Một bên thiếu CCCD -> không coi là mâu thuẫn
  const m2 = L.matchOwner(cur, 'o_khac', {ma: 'cr-001', ten: 'NGUYỄN VĂN A', cccd: ''});
  assert.strictEqual(m2.hit, 'o1');
  assert.strictEqual(m2.conflict, '');

  // Cùng mã chủ rừng CR-001 nhưng CCCD khác hẳn -> báo mâu thuẫn, không gộp lô của người khác dưới chủ rừng trên máy
  const m3 = L.matchOwner(cur, 'o_khac', {ma: 'CR-001', ten: 'TRẦN VĂN B', cccd: '049085009999'});
  assert.strictEqual(m3.hit, null);
  assert.ok(/cùng mã chủ rừng/.test(m3.conflict), m3.conflict);

  const inc = {
    v: 2,
    rs: {
      o_khac: {id: 'o_khac', info: {ma: 'CR-001', ten: 'TRẦN VĂN B', cccd: '049085009999'}, forests: {f9: lot('f9', 'LO-9', 15)}}
    }
  };
  const plan = L.planImport(cur, inc);
  assert.strictEqual(plan.ok, false);
  assert.ok(plan.conflicts.length > 0);
  assert.throws(() => L.mergeImport(cur, inc, 'skip'), /mâu thuẫn/);
});

test('Lô 3b (T-05): applyImport skip/overwrite/both nối danh mục giữa hai máy có ID ng1 trùng nhưng khác người, không bao giờ trỏ nhầm sang người của máy đích', () => {
  const LK = require('../src/lienket');
  const mayA = {
    v: 2,
    dmViTri: [{id: 'vt1', ten: 'Tổ trưởng'}],
    dmDoiTuong: [{id: 'dt1', ma: 'DT0001', ten: 'NGUYỄN VĂN A', loai: 'thenhan', nguoi: [{id: 'ng1', hoTen: 'NGUYỄN VĂN A', cccd: '049085001111', vaiTro: {nhanCong: true}, kyHD: {nhanCong: true}}]}],
    dmXe: [{id: 'xe1', bks: '92C-11111', chuXeId: 'ng1'}],
    rs: {
      o1: {id: 'o1', info: {ma: 'CR-1', ten: 'CHỦ 1', cccd: '049000000001'}, forests: {
        fa: M.ensureForest({id: 'fa', info: {maRung: 'LO-A', tenRung: 'Lô A'}, doi: [{id: 'doi1', ten: 'Đội 1', benNhanKhoan: {doiTuongId: 'dt1', nguoiId: 'ng1'}}], nc: [{id: 'tv1', ten: 'NGUYỄN VĂN A', cccd: '049085001111', nguoiId: 'ng1', viTriId: 'vt1', doiId: 'doi1'}], dx: [], pc: []})
      }}
    }
  };
  // Tệp từ máy B cũng dùng id dt1/ng1 nhưng cho TRẦN VĂN B (CCCD khác) và đã qua chuyenDoi (LK.daChuyen === true)
  const fileMayB = {
    v: 2,
    dmViTri: [{id: 'vt1', ten: 'Công nhân cưa'}],
    dmDoiTuong: [{id: 'dt1', ma: 'DT0001', ten: 'TRẦN VĂN B', loai: 'thenhan', nguoi: [{id: 'ng1', hoTen: 'TRẦN VĂN B', cccd: '049085002222', vaiTro: {nhanCong: true}, kyHD: {nhanCong: true}}]}],
    dmXe: [{id: 'xe1', bks: '92C-22222', chuXeId: 'ng1'}],
    rs: {
      o1: {id: 'o1', info: {ma: 'CR-1', ten: 'CHỦ 1', cccd: '049000000001'}, forests: {
        fb: M.ensureForest({id: 'fb', info: {maRung: 'LO-B', tenRung: 'Lô B'}, doi: [{id: 'doi1', ten: 'Đội 1', benNhanKhoan: {doiTuongId: 'dt1', nguoiId: 'ng1'}}], nc: [{id: 'tv1', ten: 'TRẦN VĂN B', cccd: '049085002222', nguoiId: 'ng1', viTriId: 'vt1', doiId: 'doi1'}], dx: [{id: 'xr1', bienSo: '92C-22222', xeId: 'xe1', taiXeId: 'ng1', hdvcId: 'hd1'}], hdvc: [{id: 'hd1', ten: 'Đội xe 1', benKy: {doiTuongId: 'dt1', nguoiId: 'ng1'}}], pc: []})
      }}
    }
  };
  assert.strictEqual(LK.daChuyen(fileMayB), true);

  for (const strat of ['skip', 'overwrite', 'both']) {
    const s = open(tmp());
    s.save(clone(mayA));
    s.applyImport(clone(fileMayB), strat, strat === 'both' ? {maMoi: {}} : {});
    const db = s.load();
    const fb = db.rs.o1.forests.fb;
    assert.ok(fb, 'lô B được nhập ở chiến lược ' + strat);
    assert.notStrictEqual(fb.nc[0].nguoiId, 'ng1', 'TRẦN VĂN B không được trỏ nhầm vào ng1 (NGUYỄN VĂN A) ở chiến lược ' + strat);
    const ngB = db.dmDoiTuong.flatMap(o => o.nguoi || []).find(p => p.id === fb.nc[0].nguoiId);
    assert.ok(ngB && ngB.cccd === '049085002222' && ngB.hoTen === 'TRẦN VĂN B', 'lô B trỏ đúng hồ sơ TRẦN VĂN B mới được nối');
    assert.strictEqual(fb.doi[0].benNhanKhoan.nguoiId, ngB.id);
    assert.strictEqual(fb.hdvc[0].benKy.nguoiId, ngB.id);
  }
});

test('mốc bản nháp đổi theo đúng lô được thay kể cả khi nội dung trùng, và sống qua lần mở lại', t => {
  const d = tmp();
  const s = open(d);
  t.after(() => { if (s.db.open) s.db.close(); fs.rmSync(d, {recursive: true, force: true}); });
  s.save(base());
  const pkg = L.seal(L.exportLot(s.load(), 'o1', 'fa'), sha);
  s.applyLot(pkg, 'thay');
  const keys = [['o1|fa', false], ['o1|fb', false]];
  const before = s.draftBases(keys, s.rev), data = s.load();
  assert.equal(s.applyLot(pkg, 'thay').doi, true);
  assert.deepStrictEqual(s.load(), data);
  const after = s.draftBases(keys, s.rev);
  assert.deepStrictEqual(after['o1|fa'][0].slice(0, 2), before['o1|fa'][0].slice(0, 2));
  assert.notDeepStrictEqual(after['o1|fa'], before['o1|fa']);
  assert.deepStrictEqual(after['o1|fb'], before['o1|fb']);
  s.save(data);
  assert.deepStrictEqual(s.draftBases(keys, s.rev), after);
  s.db.close();
  const reopened = open(d);
  try { assert.deepStrictEqual(reopened.draftBases(keys, reopened.rev), after); }
  finally { reopened.db.close(); }
});
