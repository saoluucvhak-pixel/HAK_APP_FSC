'use strict';
/* 3.9.29: mười lỗi mức thấp còn mở của đợt rà mã 01/01/2027 (ghi chú có $ và “Nơi lập” kiểm ở tests/phieucan-ghi-chu.test.js).
 *  7. Tọa độ đúng 3 số lẻ (15.123) bị đọc gấp 1000 lần.          10. Ranh giới tự chạm tại đỉnh, cạnh chạm/chồng cạnh vẫn được nhận.
 * 11. Thành tiền bảng kê 02/TNDN lệch 1.000 đ so với phiếu cân.   12. Cước “180,000” ở kiểu số Việt Nam bị đọc thành 180 đ/tấn.
 * 13. Hộp Phục hồi đặc biệt hiện chữ \n.                          15. Phát hành được từ commit chưa vào main.
 * 16. QA Google thật: G6 chỉ tìm client secret.                   17. Kiểm toán Control Center in cứng 0, luôn thoát 0. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const HAKRanhGioi = require('../src/ranhgioi'), HAKSo = require('../src/so'), BK = require('../src/bangke');
const dong = (file, dau) => { const l = rd(file).split('\n').find(x => x.startsWith(dau)); assert.ok(l, 'không thấy ' + dau + ' trong ' + file); return l; };

test('7: ô vĩ độ, kinh độ đọc 15.123 là 15,123 độ (không phải 15123); dấu phẩy, độ-phút-giây vẫn đọc được; rác báo lỗi', () => {
  const ctx = {HAKRanhGioi, trim: v => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim()};
  const toaDoO = vm.runInNewContext(dong('ui/app/14-thao-tac.js', 'const toaDoO =') + '\ntoaDoO', ctx);
  assert.equal(toaDoO('15.123'), 15.123); assert.equal(toaDoO('108.456'), 108.456);
  assert.equal(HAKSo.toDec('15.123'), 15123, 'toDec cũ coi dấu chấm là nhóm nghìn: đúng là lỗi cũ');
  assert.equal(toaDoO('15,912345'), 15.912345); assert.equal(toaDoO(' 15.6 '), 15.6);
  assert.ok(Math.abs(toaDoO('15°48\'56.1"N') - 15.8155833) < 1e-6);
  assert.equal(toaDoO(''), null); assert.equal(toaDoO(null), null); assert.equal(toaDoO('abc'), 'x');
  assert.match(rd('ui/app/14-thao-tac.js'), /lat: toaDoO\(fd\.get\('lat'\)\), lng: toaDoO\(fd\.get\('lng'\)\)/);
  // điểm tâm điền từ ranh giới (đã làm tròn 6 chữ số, ví dụ 15.6005 hay 15.123) đọc lại đúng qua cùng ô
  for (const v of [15.6005, 15.123, 108.123456]) assert.equal(toaDoO(String(v)), v);
});

test('10: ranh giới tự chạm tại một đỉnh, có đỉnh chạm cạnh khác hoặc hai cạnh kề quay ngược bị báo lỗi; lô lõm và lô thường vẫn hợp lệ', () => {
  const P = a => a.map(([lat, lng]) => ({lat, lng}));
  const loi = a => HAKRanhGioi.kiemTra(P(a)).loi;
  assert.deepEqual(loi([[15.6, 108.1], [15.6, 108.101], [15.601, 108.101], [15.601, 108.1]]), []);
  assert.deepEqual(loi([[15.6, 108.1], [15.6, 108.104], [15.603, 108.104], [15.601, 108.102], [15.603, 108.1]]), [], 'lô lõm');
  assert.match(loi([[15.6, 108.1], [15.6, 108.102], [15.601, 108.101], [15.602, 108.102], [15.602, 108.1], [15.601, 108.101]])[0], /cùng một điểm hai lần/);
  assert.match(loi([[15.6, 108.1], [15.6, 108.104], [15.603, 108.104], [15.6, 108.102], [15.603, 108.1]])[0], /cắt nhau/, 'đỉnh chạm cạnh đáy');
  assert.match(loi([[15.6, 108.1], [15.6, 108.102], [15.6, 108.101], [15.601, 108.101]])[0], /cắt nhau/, 'hai cạnh kề quay ngược');
  assert.equal(HAKRanhGioi.hopLe(P([[15.6, 108.1], [15.6, 108.102], [15.6, 108.101], [15.601, 108.101]])), null, 'không xuất GeoJSON');
});

test('11: thành tiền tự tính ở bảng kê 02/TNDN trùng phép tính của công cụ in phiếu cân (kg × giá/kg, làm tròn xuống nghìn)', () => {
  const src = rd('renderer/PhieuCan.html');
  assert.ok(src.includes('tn=Math.floor(r.kl*price/1000)*1000') && src.includes('function priceKg(p){if(p==null)return null;return p>=100000?p/1000:p;}'));
  const priceKg = p => (p >= 100000 ? p / 1000 : p), phieuCan = (kg, dg) => Math.floor(kg * priceKg(dg) / 1000) * 1000;
  let lech = 0;
  for (const kg of [25400, 9250, 12345, 18799, 33333, 1001, 29999]) for (const dg of [340000, 339999, 1250, 1249.5, 805000, 100000, 99999]) {
    const bk = BK.tienOf({klKg: kg, kl: kg / 1000, donGia: dg});
    if (bk !== phieuCan(kg, dg)) lech++;
  }
  assert.equal(lech, 0);
  // ca lệch cũ: 1.000 kg × 2.999.999,6 đ/tấn = 2.999.999,6 đ; cách cũ làm tròn đồng trước (3.000.000 rồi mới cắt nghìn) nên ra 3.000.000
  const cu = (kg, g) => Math.floor(Math.round(kg * g / 1000) / 1000) * 1000;
  assert.equal(cu(1000, 2999999.6), 3000000);
  assert.equal(phieuCan(1000, 2999999.6), 2999000);
  assert.equal(BK.tienOf({klKg: 1000, kl: 1, donGia: 2999999.6}), 2999000);
});

test('12: ô cước vận chuyển ở kiểu số Việt Nam coi “180,000” là không hợp lệ (báo, có gợi ý); các cách gõ khác như cũ; kiểu quốc tế không đổi', () => {
  const ctx = {HAKSo, numStyle: 'vi', trim: v => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim()};
  const code = ['const readInputNumber =', 'const goiYTien =', 'const readTienVc ='].map(d => dong('ui/app/01-cau-hinh-tien-ich.js', d)).join('\n').replace(/\bconst /g, 'var ');
  vm.runInNewContext(code, ctx);
  const doc = (v, kieu) => { ctx.numStyle = kieu; return ctx.readTienVc(v); };
  assert.equal(doc('180,000', 'vi'), 'x'); assert.equal(doc('1,500,000', 'vi'), 'x');
  assert.equal(doc('180.000', 'vi'), 180000); assert.equal(doc('180000', 'vi'), 180000); assert.equal(doc('2,5', 'vi'), 2.5); assert.equal(doc('', 'vi'), null);
  assert.equal(doc('180,000', 'en'), 180000); assert.equal(doc('2.5', 'en'), 2.5);
  ctx.numStyle = 'vi'; assert.match(ctx.goiYTien(), /180,000/); ctx.numStyle = 'en'; assert.equal(ctx.goiYTien(), '');
  const t = rd('ui/app/14-thao-tac.js');
  assert.ok(t.includes("donGiaKm: readTienVc(fd.get('vcKm')), coDinh: readTienVc(fd.get('vcCoDinh'))"));
  assert.ok(t.includes("coDinh: readTienVc(g('vcCoDinh')), donGiaKm: readTienVc(g('vcKm'))"));
  assert.ok(!/readInputNumber\((fd\.get|g)\('vc(Km|CoDinh)'\)\)/.test(t), 'không còn ô cước đọc bằng readInputNumber');
});

test('13: hộp “Phục hồi đặc biệt” xuống dòng thật, không còn chữ \\n', () => {
  const l = rd('src/ipc/backup-ipc.js').split('\n').find(x => x.includes('Phục hồi đặc biệt: thay toàn bộ'));
  assert.ok(l && l.includes("'\\nUUID đích (giữ nguyên): '") && !l.includes('\\\\n'));
});

test('15: chỉ phát hành từ main: chạy tay phải ở nhánh main, và bước đầu của job phát hành kiểm commit đã nằm trên main', () => {
  const wf = rd('.github/workflows/build-windows.yml'), job = wf.slice(wf.indexOf('\n  release:'));
  assert.match(job, /if: startsWith\(github\.ref, 'refs\/tags\/v'\) \|\| \(github\.event_name == 'workflow_dispatch' && inputs\.release_tag != '' && github\.ref == 'refs\/heads\/main'\)/);
  assert.match(job, /compare\/main\.\.\.\$TESTED_SHA" --jq \.status/);
  assert.ok(job.indexOf('Commit phát hành phải nằm trên main') < job.indexOf('Tạo bản phát hành (Release) kèm bộ cài'));
  assert.match(job, /timeout-minutes: 20/);
});

test('16: QA Google thật (G6) tìm cả access token, refresh token, client secret dạng GOCSPX trong log; bỏ qua kho token của app', () => {
  const GG = require('../scripts/qa-google-real');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-g6-'));
  fs.writeFileSync(path.join(d, 'app.log'), 'gọi API với ya29.a0AfH6SMBabcdefghijklmn');
  fs.writeFileSync(path.join(d, 'nhat-ky.txt'), 'refresh 1//0gabcdefghijklmnopqrstuvwxyz');
  fs.writeFileSync(path.join(d, 'sach.log'), 'không có gì');
  fs.writeFileSync(path.join(d, 'google-token.json'), '{"refresh":"1//0gabcdefghijklmnopqrstuvwxyz"}');
  fs.writeFileSync(path.join(d, 'cfg.txt'), 'bi-mat-khach-hang');
  assert.deepEqual(GG.quetLog(d, ['bi-mat-khach-hang']).sort(), ['app.log', 'cfg.txt', 'nhat-ky.txt']);
});

test('17: kiểm toán Control Center đếm lỗi nặng thật từ báo cáo bảo mật, có lỗi nặng hoặc ngoại lệ thì thoát khác 0', () => {
  const s = rd('scripts/run-control-center-audit.mjs');
  assert.ok(!s.includes("'    - High Severity in Source :', 0)"));
  assert.match(s, /High Severity in Source :', caoNang\.length\)/);
  assert.match(s, /if \(caoNang\.length\) process\.exitCode = 1;/);
  assert.match(s, /run\(\)\.catch\(e => \{ console\.error\(e\); process\.exitCode = 1; \}\)/);
});
