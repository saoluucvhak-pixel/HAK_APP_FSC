'use strict';
/* Test nhỏ cho phần phân tích tham số/điều kiện của scripts/qa-windows-upgrade-390-391.js và scripts/qa-google-real.js (KHÔNG gọi mạng, KHÔNG mở app,
 * KHÔNG chạy bộ cài). Chạy được trên Linux và Windows CI. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {parseArgs, redact, cheEmail} = require('../scripts/lib/qa-cli');
const UP = require('../scripts/qa-windows-upgrade-390-391');
const GG = require('../scripts/qa-google-real');

const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-qa-')); t.after(() => fs.rmSync(d, {recursive: true, force: true})); return d; };
const mem = () => { const o = {out: [], err: []}; o.io = {out: s => o.out.push(s), err: s => o.err.push(s)}; return o; };
const FX = path.join(__dirname, 'fixtures', 'upgrade-3.9.0');

test('parseArgs: dạng --k v và --k=v, cờ, thiếu tham số bắt buộc, tham số lạ và lặp đều báo lỗi rõ', () => {
  const spec = {a: {batBuoc: ['x'], tuyChon: ['y'], co: ['f']}};
  assert.deepEqual(parseArgs(['a', '--x', '1', '--y=2', '--f'], spec), {lenh: 'a', opts: {x: '1', y: '2', f: true}, loi: []});
  assert.match(parseArgs(['a'], spec).loi[0], /Thiếu --x/);
  assert.match(parseArgs([], spec).loi[0], /Thiếu lệnh/);
  assert.match(parseArgs(['zzz'], spec).loi[0], /Lệnh không hợp lệ/);
  assert.match(parseArgs(['a', '--x', '1', '--q', '2'], spec).loi.join(), /Tham số lạ: --q/);
  assert.match(parseArgs(['a', '--x'], spec).loi.join(), /Thiếu giá trị cho --x/);
  assert.match(parseArgs(['a', '--x', '1', '--x', '2'], spec).loi.join(), /Lặp --x/);
  assert.match(parseArgs(['a', '--x', '1', '--f=1'], spec).loi.join(), /không nhận giá trị/);
  assert.match(parseArgs(['a', '--x='], spec).loi.join(), /Giá trị rỗng/);
  assert.match(parseArgs(['a', 'x'], spec).loi.join(), /Tham số không hợp lệ/);
});

test('parseArgs: từ chối tham số mang bí mật (mã kích hoạt, secret, token, mật khẩu, .haksetup) và không để giá trị đó lọt vào lỗi', () => {
  const spec = {a: {batBuoc: ['x']}};
  for (const k of ['client-secret', 'token', 'password', 'ma-kich-hoat', 'haksetup', 'code', 'api-key']) {
    const r = parseArgs(['a', '--x', '1', '--' + k, 'GIA-TRI-BI-MAT-12345'], spec);
    assert.match(r.loi.join('\n'), /bí mật .* không được truyền qua dòng lệnh/, k);
    assert.doesNotMatch(r.loi.join('\n'), /GIA-TRI-BI-MAT/, k);
  }
});

test('redact che bí mật (nguyên văn, URL-encode, Base64) và mẫu token Google/mã HAK; cheEmail che phần tên', () => {
  const s = 'GOCSPX-abcdef123456';
  const r = redact('lỗi ' + s + ' ' + encodeURIComponent('a b&c=' + s) + ' ' + Buffer.from(s).toString('base64') + ' ya29.' + 'x'.repeat(30) + ' HAKA4.' + 'A'.repeat(40), [s]);
  assert.doesNotMatch(r, /abcdef123456|ya29\.x|HAKA4\.A/);
  assert.equal(redact('không có gì', [s]), 'không có gì');
  assert.equal(cheEmail('nguyen.van@example.com'), 'ng***@example.com');
});

test('QA nâng cấp: tham số bắt buộc, nhãn before/after, đường dẫn tuyệt đối, --to/--backup không chồng lấn --profile, chỉ Windows', () => {
  const kt = (argv, platform = 'win32') => UP.kiemTraThamSo(parseArgs(argv, UP.SPEC), {platform});
  assert.deepEqual(kt(['snapshot', '--profile', 'C:\\QA\\p', '--label', 'before']), []);
  assert.match(kt(['snapshot', '--profile', '/qa/p', '--label', 'giua']).join(), /before hoặc after/);
  assert.match(kt(['snapshot', '--profile', 'qa/p', '--label', 'before']).join(), /đường dẫn tuyệt đối/);
  assert.match(kt(['backup', '--profile', '/qa/p', '--to', '/qa/p/sao']).join(), /không được trùng hoặc nằm trong/);
  assert.match(kt(['verify-rollback', '--profile', '/qa/p', '--backup', '/qa']).join(), /không được trùng hoặc nằm trong/);
  assert.match(kt(['compare', '--before', 'a.json']).join(), /Thiếu --after/);
  assert.match(kt(['snapshot', '--profile', '/qa/p', '--label', 'before'], 'linux').join(), /chỉ chạy trên Windows/);
  assert.equal(UP.kiemTraThamSo(parseArgs(['plan'], UP.SPEC), {platform: 'linux'}).length, 0, 'plan chạy mọi nơi (chỉ in kế hoạch)');
});

test('QA nâng cấp: chay() thoát 2 và nói rõ lý do khi thiếu điều kiện; plan thoát 0 và không in bí mật', () => {
  const m = mem();
  assert.equal(UP.chay([], m.io), 2); assert.match(m.err.join(), /Thiếu lệnh/);
  const n = mem();
  assert.equal(UP.chay(['plan'], n.io), 0); assert.match(n.out.join('\n'), /snapshot --label before/);
  assert.doesNotMatch(n.out.join('\n'), /HAK4\.|HAKA4\.|haksetup=/i);
  const k = mem();
  assert.equal(UP.chay(['snapshot', '--profile', '/qa/p', '--label', 'before', '--password', 'x'], k.io), 2); assert.match(k.err.join(), /bí mật/);
});

test('QA nâng cấp: hồ sơ QA phải có file đánh dấu; thư mục dữ liệu thật mặc định bị từ chối', t => {
  const d = tmp(t);
  assert.match(UP.kiemTraHoSoQa(d).join(), /chưa phải hồ sơ QA/);
  fs.writeFileSync(path.join(d, UP.MARKER), 'x');
  assert.deepEqual(UP.kiemTraHoSoQa(d), []);
  const that = path.join(d, 'hakqn-ho-so-khai-thac'); fs.mkdirSync(that); fs.writeFileSync(path.join(that, UP.MARKER), 'x');
  assert.match(UP.kiemTraHoSoQa(that).join(), /thư mục dữ liệu thật/);
});

test('QA nâng cấp: chụp fixture 3.9.0 (giữ nguyên cả file) không in/không chứa salt, hash, nội dung giấy phép; so sánh trước/sau với chính nó đạt; đổi giấy phép/tài khoản/số bản ghi bị bắt', t => {
  const d = tmp(t);
  for (const f of fs.readdirSync(FX).filter(n => /\.(json|bin|haklic)$/.test(n) && n !== 'upgrade-3.9.0.json')) fs.copyFileSync(path.join(FX, f), path.join(d, f));
  const snap = UP.chup(d, 'before', {khongSqlite: true});
  const text = JSON.stringify(snap);
  const la = JSON.parse(fs.readFileSync(path.join(FX, 'local-account.json'), 'utf8'));
  assert.ok(!text.includes(la.salt) && !text.includes(la.hash), 'không lộ salt/hash');
  const lic = fs.readFileSync(path.join(FX, 'license-4001234567.haklic'));
  assert.ok(!text.includes(lic.toString('base64')) && !text.includes(lic.toString('hex')), 'không lộ nội dung giấy phép');
  assert.equal(snap.taiKhoan.cucBo.mode, 'account'); assert.equal(snap.taiKhoan.congTy[0].user, 'nhanvien1');
  assert.equal(snap.giayPhep.length, 1); assert.equal(snap.congTy[0].mst, '4001234567');
  assert.equal(snap.journal.congTyDangCho, false);

  const kq = UP.soSanh({...snap, sqlite: []}, {...snap, sqlite: []});
  assert.equal(kq.filter(r => r.muc === 'LOI').length, 1, 'chỉ SQLITE-CO-MAT lỗi vì fixture không có SQLite');
  const sql = (n, db = 'abc') => ({file: 'hakqn.sqlite', sha256: 'a'.repeat(64), quickCheck: 'ok', databaseId: db, tables: {owners: n, lots: 3}});
  const A = {...snap, sqlite: [sql(10)]}, B = JSON.parse(JSON.stringify(A));
  assert.equal(UP.soSanh(A, B).filter(r => r.muc === 'LOI').length, 0);
  const xau = f => { const b = JSON.parse(JSON.stringify(A)); f(b); return UP.soSanh(A, b).filter(r => r.muc === 'LOI').map(r => r.id); };
  assert.ok(xau(b => { b.sqlite[0].tables.owners = 9; }).some(i => /SO-BAN-GHI/.test(i)), 'mất bản ghi');
  assert.ok(xau(b => { b.sqlite[0].databaseId = 'khac'; }).some(i => /DATABASE-ID/.test(i)), 'đổi databaseId');
  assert.ok(xau(b => { b.sqlite[0].quickCheck = 'corrupt'; }).some(i => /QUICK-CHECK/.test(i)), 'hỏng SQLite');
  assert.ok(xau(b => { b.giayPhep[0].sha256 = 'f'.repeat(64); }).includes('GIAY-PHEP'), 'giấy phép bị ghi lại');
  assert.ok(xau(b => { b.taiKhoan.cucBo.vanTay = 'khac'; }).includes('TAI-KHOAN-CUC-BO'));
  assert.ok(xau(b => { b.taiKhoan.congTy = []; }).includes('TAI-KHOAN-CONG-TY'));
  assert.ok(xau(b => { b.congTy[0].databaseId = 'x'; }).includes('DANH-SACH-CONG-TY'));
  assert.ok(xau(b => { b.journal.congTyDangCho = true; }).includes('JOURNAL-SAU'), 'journal còn dở sau nâng cấp');
  const tang = JSON.parse(JSON.stringify(A)); tang.sqlite[0].tables.owners = 12;
  const rs = UP.soSanh(A, tang); assert.equal(rs.filter(r => r.muc === 'LOI').length, 0); assert.ok(rs.some(r => r.muc === 'CANH_BAO'), 'tăng bản ghi chỉ là cảnh báo cần giải thích');
});

test('QA nâng cấp: sao lưu bỏ *.haksetup/*.tmp, ghi manifest SHA-256; verify-rollback bắt file khác/thiếu/thừa', t => {
  const d = tmp(t), b = path.join(tmp(t), 'sao');
  fs.writeFileSync(path.join(d, UP.MARKER), 'x'); fs.writeFileSync(path.join(d, 'a.json'), '{"a":1}'); fs.writeFileSync(path.join(d, 'HAK-CaiDat.haksetup'), 'BI-MAT'); fs.writeFileSync(path.join(d, 'x.tmp'), 't');
  fs.mkdirSync(path.join(d, 'recovery-journal')); fs.writeFileSync(path.join(d, 'recovery-journal', 'j.json'), '{}');
  const m = UP.sao(d, b);
  assert.deepEqual(m.map(x => x.tep).sort(), ['a.json', 'recovery-journal/j.json']);
  assert.equal(fs.existsSync(path.join(b, 'HAK-CaiDat.haksetup')), false, 'không sao chép .haksetup');
  assert.ok(!fs.readFileSync(path.join(b, '.hak-qa-manifest.json'), 'utf8').includes('BI-MAT'));
  assert.ok(UP.kiemRollback(d, b).every(r => r.ok));
  fs.writeFileSync(path.join(d, 'a.json'), '{"a":2}'); fs.writeFileSync(path.join(d, 'moi.json'), '{}'); fs.rmSync(path.join(d, 'recovery-journal', 'j.json'));
  const kq = UP.kiemRollback(d, b).filter(r => !r.ok).map(r => r.tep + ':' + r.chiTiet.split(' ')[0]).sort();
  assert.deepEqual(kq, ['a.json:KHÁC', 'moi.json:THỪA', 'recovery-journal/j.json:THIẾU']);
  assert.throws(() => UP.sao(d, b), /phải trống/);
});

test('QA Google: thiếu biến môi trường → thoát 2 và liệt kê đúng biến thiếu, không in giá trị bí mật; không gọi mạng', async () => {
  const m = mem();
  assert.equal(await GG.chay(['check'], {...m.io, env: {}}), 2);
  for (const k of GG.BIEN) assert.match(m.err.join('\n'), new RegExp(k));
  const bi = 'GOCSPX-BI-MAT-KHONG-DUOC-IN-12345';
  const n = mem();
  assert.equal(await GG.chay(['check'], {...n.io, env: {HAK_QA_GOOGLE_CLIENT_ID: 'khong-hop-le', HAK_QA_GOOGLE_CLIENT_SECRET: bi, HAK_QA_GOOGLE_ACCOUNT: 'khong-phai-email', HAK_QA_GOOGLE_SHEET_URL: 'https://evil.example/spreadsheets/d/abc'}}), 2);
  const all = n.out.concat(n.err).join('\n');
  assert.match(all, /client ID|CLIENT_ID không đúng dạng/); assert.match(all, /không phải địa chỉ email/); assert.match(all, /không phải liên kết/);
  assert.ok(!all.includes(bi), 'không in secret');
});

test('QA Google: cấu hình hợp lệ đọc đúng; secret ngắn, số dòng sai và client thật đặt sẵn bị chặn; check không in secret', async () => {
  const ok = {HAK_QA_GOOGLE_CLIENT_ID: '1234567-abc.apps.googleusercontent.com', HAK_QA_GOOGLE_CLIENT_SECRET: 'GOCSPX-gia-lap-12345', HAK_QA_GOOGLE_ACCOUNT: 'QA.User@Example.com',
    HAK_QA_GOOGLE_SHEET_URL: 'https://docs.google.com/spreadsheets/d/AbC_123-x/edit#gid=0', HAK_QA_EXPECT_ROWS: '25'};
  const c = GG.docCauHinh(ok);
  assert.deepEqual(c.loi, []); assert.equal(c.cauHinh.account, 'qa.user@example.com'); assert.equal(c.cauHinh.expectRows, 25);
  assert.match(GG.docCauHinh({...ok, HAK_QA_GOOGLE_CLIENT_SECRET: 'ngan'}).loi.join(), /quá ngắn/);
  assert.match(GG.docCauHinh({...ok, HAK_QA_EXPECT_ROWS: '0'}).loi.join(), /số nguyên dương/);
  assert.match(GG.docCauHinh({...ok, HAKQN_GOOGLE_CLIENT_ID: 'client-that.apps.googleusercontent.com'}).loi.join(), /client thật|dùng nhầm/);
  const m = mem();
  assert.equal(await GG.chay(['check'], {...m.io, env: ok}), 0);
  assert.ok(!m.out.join('\n').includes(ok.HAK_QA_GOOGLE_CLIENT_SECRET) && !m.out.join('\n').includes('AbC_123-x'));
});

test('QA Google: run cần --profile tuyệt đối là hồ sơ QA có đánh dấu, không nhận secret qua dòng lệnh; thiếu điều kiện thì thoát 2 trước khi mở app', async t => {
  const env = {HAK_QA_GOOGLE_CLIENT_ID: '1234567-abc.apps.googleusercontent.com', HAK_QA_GOOGLE_CLIENT_SECRET: 'GOCSPX-gia-lap-12345', HAK_QA_GOOGLE_ACCOUNT: 'qa@example.com', HAK_QA_GOOGLE_SHEET_URL: 'https://docs.google.com/spreadsheets/d/abc123/edit'};
  const run = async (argv, e = env) => { const m = mem(); const code = await GG.chay(argv, {...m.io, env: e, dryRun: true}); return {code, text: m.out.concat(m.err).join('\n')}; };
  assert.match((await run(['run'])).text, /Thiếu --profile/);
  assert.match((await run(['run', '--profile', 'tuongdoi'])).text, /đường dẫn tuyệt đối/);
  assert.match((await run(['run', '--profile', '/x/hakqn-ho-so-khai-thac'])).text, /thư mục dữ liệu thật/);
  assert.match((await run(['run', '--profile', '/x/p', '--client-secret', 'abc'])).text, /bí mật/);
  assert.match((await run(['run', '--profile', '/x/p', '--cho-dang-nhap-phut', '0'])).text, /1-99/);
  const r = await run(['run', '--profile', path.join(tmp(t), 'chua-init')]); assert.equal(r.code, 2); assert.match(r.text, /thiếu .hak-qa-profile/);
  assert.equal((await run(['run', '--profile', '/x/p'], {})).code, 2);
  const d = tmp(t); fs.writeFileSync(path.join(d, '.hak-qa-profile'), 'x');
  assert.equal((await run(['run', '--profile', d])).code, 0, 'đủ điều kiện (dryRun): không mở app, không gọi mạng');
});

test('QA Google: quetLog phát hiện bí mật bị ghi vào file văn bản của hồ sơ QA (G6) và bỏ qua file nhị phân', t => {
  const d = tmp(t);
  fs.writeFileSync(path.join(d, 'app.log'), 'ok line\nclient_secret=GOCSPX-ro-ri-12345\n'); fs.writeFileSync(path.join(d, 'sach.log'), 'khong co gi');
  fs.writeFileSync(path.join(d, 'hakqn.sqlite'), 'GOCSPX-ro-ri-12345');
  assert.deepEqual(GG.quetLog(d, ['GOCSPX-ro-ri-12345']), ['app.log']);
  assert.deepEqual(GG.quetLog(d, ['khong-co']), ['app.log'], '3.9.29: client secret dạng GOCSPX-… bị bắt cả khi không biết trước giá trị');
  fs.unlinkSync(path.join(d, 'app.log'));
  assert.deepEqual(GG.quetLog(d, ['khong-co']), []);
});

test('QA nâng cấp: chụp SQLite thật (fixture v1.4) chỉ đọc — đếm bản ghi từng bảng, quick_check ok, không đổi byte file; so sánh với chính nó đạt', t => {
  const d = tmp(t), f = path.join(d, 'hakqn.sqlite');
  fs.copyFileSync(path.join(__dirname, 'fixtures', 'hakqn_v1_4.sqlite'), f);
  const truoc = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const s = UP.chup(d, 'before');
  assert.equal(s.sqlite.length, 1); assert.equal(s.sqlite[0].quickCheck, 'ok'); assert.equal(s.sqlite[0].sha256, truoc);
  assert.ok(Object.keys(s.sqlite[0].tables).length > 3 && Object.values(s.sqlite[0].tables).every(Number.isInteger));
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), truoc, 'chụp không được ghi vào SQLite');
  assert.equal(UP.soSanh(s, JSON.parse(JSON.stringify(s))).filter(r => r.muc === 'LOI').length, 0);
});
