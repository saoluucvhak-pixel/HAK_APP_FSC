'use strict';
/* Quên mật khẩu quản trị → khôi phục bằng giấy phép HAK, trên app Electron thật (mã nguồn):
 *   nút "Quên mật khẩu quản trị" ở màn đăng nhập → yêu cầu HAK4. mới → HAK cấp mã HAKA4 + file .haksetup → app xác minh (chữ ký HAK, yêu cầu còn chờ, đúng máy, còn hạn)
 *   → cho đặt mật khẩu mới → ghi nhật ký AUTH_RESET_BY_LICENSE. Tài khoản (tên đăng nhập) và dữ liệu giữ nguyên.
 * Vòng 1 dùng khóa THỬ của bộ phát hành giả lập; vòng 2 dùng CHÍNH HTML quản trị của HAK (Chromium/Chrome) nếu khởi động được trình duyệt.
 * Chạy: xvfb-run -a node scripts/e2e-datlai-mat-khau.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const CONG_TY = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: '0901234567'};
const taoFile = (wire, khoa, opts = {}) => taoFileGoc(wire, khoa, {config: CONG_TY, ...opts});   // giấy phép HAKQN mang thông tin công ty
const {HtmlQuanTri} = require('../tests/helpers/hak-html-issuer');
const {Store} = require('../src/store');
const CP = require('../src/capphep');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-dl-')), ud = path.join(base, 'ud');
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const MK_CU = 'MatKhauCu-12345', MK_MOI = 'MatKhauMoi-67890', MK_MOI2 = 'MatKhauMoi2-11111';
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const nowS = () => Math.floor(Date.now() / 1000), sleep = ms => new Promise(r => setTimeout(r, ms));

const launch = (issuer, extraArgs = [], env = {}, userData = ud) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox', ...extraArgs],
  env: {...process.env, HAKQN_USERDATA: userData, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ISSUER: issuer, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, ...env}});
const wireDatLai = async w => { await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('resetRequest').value), null, {timeout: 60000}); return w.inputValue('#resetRequest'); };
const feedback = async w => (await w.innerText('#accountFeedback')).trim();
const guiXacMinh = async (w, reply, file) => {
  await w.fill('#resetReply', reply || '');
  if (file) await w.setInputFiles('#resetFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: file}); else await w.setInputFiles('#resetFile', []);
  await w.click('#resetVerifyBtn'); await sleep(700);
  return feedback(w);
};
const dangNhap = async (w, user, pass) => { await w.fill('#accountUser', user); await w.fill('#accountPassword', pass); await w.click('#accountForm button[type=submit]'); await sleep(900); };
const log = () => { try { return fs.readFileSync(path.join(ud, 'logs', 'app.log'), 'utf8'); } catch (e) { return ''; } };

/* Bấm xác minh rồi chờ KẾT QUẢ thật: hiện form đặt mật khẩu mới, hoặc app trả lời lỗi (nút bật lại). Lỗi thì nêu nguyên văn thông báo của app thay vì hết giờ mù. */
const xacMinhRoiChoForm = async (w, timeout = 15000) => {
  await w.click('#resetVerifyBtn');
  try { await w.waitForFunction(() => !document.getElementById('resetNewForm').hidden || (!document.getElementById('resetVerifyBtn').disabled && !/Đang kiểm tra/.test(document.getElementById('accountFeedback').textContent)), null, {timeout}); }
  catch (e) { throw new Error('xác minh không có kết quả sau ' + timeout + ' ms; thông báo: ' + JSON.stringify(await feedback(w)) + '; nhật ký: ' + log().split('\n').filter(l => /AUTH_RESET/.test(l)).slice(-3).join(' | ')); }
  if (!(await w.isVisible('#resetNewForm'))) throw new Error('app từ chối xác minh: ' + JSON.stringify(await feedback(w)) + '; nhật ký: ' + log().split('\n').filter(l => /AUTH_RESET/.test(l)).slice(-3).join(' | '));
};
(async () => {
  const errs = [];
  // dữ liệu sẵn có để chứng minh "dữ liệu giữ nguyên"
  fs.mkdirSync(ud, {recursive: true});
  const s = new Store(path.join(ud, 'hakqn.sqlite'));
  s.save({v: 2, rs: {own1: {id: 'own1', info: {ma: 'CR-1', ten: 'CHỦ RỪNG MẪU', cccd: '049000000001'}, forests: {f1: {id: 'f1', info: {maRung: 'R-1', tenRung: 'Rừng 1'}, nc: [], dx: [], pc: [], exp: {}}}}}});
  { const CTG = require('../src/congtygp'); CTG.ganVaoStore(s, CTG.docCauHinh(CONG_TY)); }   // dữ liệu đã gắn công ty theo giấy phép như máy đã dùng thật (MST gốc 4001234567)
  s.close();

  // ---- tạo tài khoản quản trị (lần đầu) ----
  let app = await launch(KHOA.publicKey, ['--hakqn-account-setup-test']), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#accountForm:not([hidden])');
  ok('tạo tài khoản lần đầu: chưa hiện nút Quên mật khẩu (chưa có mật khẩu để quên)', !(await w.isVisible('#forgotBtn')));
  await w.fill('#accountUser', 'quantri'); await w.fill('#accountPassword', MK_CU); await w.fill('#accountConfirm', MK_CU); await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side', {timeout: 30000});
  const truoc = await w.evaluate(async () => (await window.hak.owners.list()).owners.map(o => o.id || o.ten || o.name).join(','));
  ok('tài khoản đã tạo; hồ sơ mở được và có dữ liệu mẫu', /own1|CHỦ RỪNG MẪU/.test(truoc), truoc);
  ok('đang đăng nhập: không đặt lại mật khẩu bằng đường quên mật khẩu (kênh bị từ chối)', (await w.evaluate(() => window.hak.account.resetRequest())).ok === false);
  await app.close();
  const hoSoTruoc = JSON.parse(fs.readFileSync(path.join(ud, 'local-account.json'), 'utf8'));

  // ---- mở lại: màn đăng nhập có nút quên mật khẩu ----
  app = await launch(KHOA.publicKey); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#accountForm:not([hidden])');
  ok('màn đăng nhập có nút "Quên mật khẩu quản trị"', await w.isVisible('#forgotBtn') && /Quên mật khẩu quản trị/.test(await w.innerText('#forgotBtn')));
  const chanTruoc = await w.evaluate(async () => ({set: await window.hak.account.resetSet({password: 'MatKhauTuyDy-123', confirm: 'MatKhauTuyDy-123'}), data: await window.hak.owners.list()}));
  ok('chưa có phê duyệt của HAK: đặt mật khẩu mới bị từ chối; dữ liệu vẫn khóa', chanTruoc.set.ok === false && /phê duyệt/.test(chanTruoc.set.error) && chanTruoc.data.code === 'ACCOUNT_LOCKED', JSON.stringify(chanTruoc).slice(0, 200));

  await w.click('#forgotBtn');
  const wire1 = await wireDatLai(w), req1 = CP.docMaYeuCau(wire1);
  ok('bấm Quên mật khẩu: hiện mã yêu cầu HAK4. mới (đúng mã app và mã máy)', req1.product === 'com.hakgroup.hakqn' && req1.machine === MAY);
  ok('màn đặt lại: ẩn form đăng nhập, hiện hướng dẫn', !(await w.isVisible('#accountForm')) && await w.isVisible('#resetPanel'));

  // phản hồi sai
  const khac = taoKhoaThu(), file1 = taoFile(wire1, KHOA), reply1 = maPhanHoi(wire1, KHOA);
  ok('thiếu file → từ chối', /Cần dán mã phản hồi/.test(await guiXacMinh(w, reply1, null)));
  ok('thiếu mã phản hồi → từ chối', /Cần dán mã phản hồi/.test(await guiXacMinh(w, '', file1)));
  ok('mã phản hồi do khóa lạ ký → từ chối', /chữ ký hợp lệ/.test(await guiXacMinh(w, maPhanHoi(wire1, khac), file1)));
  ok('file do khóa lạ ký → từ chối', /chữ ký hợp lệ/.test(await guiXacMinh(w, reply1, taoFile(wire1, khac))));
  const env = JSON.parse(file1.toString('utf8')), sig = Buffer.from(env.signature, 'base64url'); sig[2] ^= 1;
  ok('file bị sửa → từ chối', /chữ ký hợp lệ/.test(await guiXacMinh(w, reply1, Buffer.from(JSON.stringify({...env, signature: b64(sig)})))));
  ok('phản hồi hết hạn → từ chối', /hết hạn/.test(await guiXacMinh(w, reply1, taoFile(wire1, KHOA, {issuedAt: nowS() - 100, expiresAt: nowS() - 10}))));
  ok('giờ cấp phép đi trước app quá dung sai (+300 s, > ' + CP.ISSUED_AT_FUTURE_SKEW_SEC + ' s) → từ chối (chưa có hiệu lực)', /chưa có hiệu lực/.test(await guiXacMinh(w, reply1, taoFile(wire1, KHOA, {issuedAt: nowS() + 300, expiresAt: nowS() + 90 * 86400}))));
  const may2 = CP.phienMoi('com.hakgroup.hakqn', b64(crypto.randomBytes(16)));
  ok('phản hồi cho máy khác (yêu cầu khác) → từ chối', /mã yêu cầu khác|chữ ký/.test(await guiXacMinh(w, maPhanHoi(may2.wire, KHOA), taoFile(may2.wire, KHOA))));
  ok('chưa được phê duyệt: form mật khẩu mới vẫn ẩn', !(await w.isVisible('#resetNewForm')));
  ok('chưa ghi gì: tên đăng nhập và mật khẩu cũ không đổi', fs.readFileSync(path.join(ud, 'local-account.json'), 'utf8') === JSON.stringify(hoSoTruoc) + '\n' || JSON.stringify(JSON.parse(fs.readFileSync(path.join(ud, 'local-account.json'), 'utf8'))) === JSON.stringify(hoSoTruoc));

  // yêu cầu mới thay yêu cầu cũ
  await w.click('#resetBack'); await sleep(300); await w.click('#forgotBtn');
  await w.waitForFunction(old => /^HAK4\./.test(document.getElementById('resetRequest').value) && document.getElementById('resetRequest').value !== old, wire1, {timeout: 60000});
  const wire2 = await w.inputValue('#resetRequest');
  ok('quay lại rồi bấm lại: mã yêu cầu mới (nonce và khóa mới)', CP.docMaYeuCau(wire2).nonce !== req1.nonce && CP.docMaYeuCau(wire2).key !== req1.key);
  ok('phản hồi của yêu cầu CŨ bị từ chối', /mã yêu cầu khác|chữ ký/.test(await guiXacMinh(w, reply1, file1)));

  // file của công ty khác (MST khác dữ liệu trên máy): từ chối, KHÔNG dùng hết yêu cầu
  const khacCt = await guiXacMinh(w, maPhanHoi(wire2, KHOA), taoFileGoc(wire2, KHOA, {config: {TenCty: 'CÔNG TY KHÁC', DiaChi: 'Đà Nẵng', MST: '0309999999'}}));
  ok('file cấp phép của công ty khác (MST khác dữ liệu) → từ chối đặt lại mật khẩu, nêu cả hai MST', /0309999999/.test(khacCt) && /4001234567/.test(khacCt) && !(await w.isVisible('#resetNewForm')), khacCt.slice(0, 250));
  const thieuCt = await guiXacMinh(w, maPhanHoi(wire2, KHOA), taoFileGoc(wire2, KHOA, {config: {TenCty: 'A', DiaChi: 'B', MST: '123'}}));
  ok('file cấp phép có thông tin công ty sai dạng (MST) → từ chối đặt lại mật khẩu', /mã số thuế/i.test(thieuCt) && !(await w.isVisible('#resetNewForm')), thieuCt.slice(0, 250));

  // đúng cả hai → đặt mật khẩu mới
  await w.fill('#resetReply', maPhanHoi(wire2, KHOA));
  await w.setInputFiles('#resetFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFile(wire2, KHOA, {issuedAt: nowS() + 100})});   // máy cấp phép đi trước app 100 s: trong dung sai, phải được nhận ngay (không chờ đồng hồ)
  await xacMinhRoiChoForm(w);
  ok('đúng mã phản hồi + file: HAK phê duyệt, hiện form đặt mật khẩu mới', await w.isVisible('#resetNewForm') && !(await w.isVisible('#resetVerifyBox')));
  await w.fill('#resetNew', 'ngan'); await w.fill('#resetConfirm', 'ngan'); await w.click('#resetSaveBtn'); await sleep(500);
  ok('mật khẩu mới quá ngắn: trình duyệt chặn gửi (minlength), vẫn ở form', await w.isVisible('#resetNewForm') && !(await w.evaluate(() => document.getElementById('resetNew').validity.valid)));
  const ngan = await w.evaluate(() => window.hak.account.resetSet({password: 'ngan', confirm: 'ngan'}));
  ok('mật khẩu quá ngắn gửi thẳng vào kênh: máy chủ từ chối và KHÔNG dùng hết phê duyệt', ngan.ok === false && /ít nhất 8 ký tự/.test(ngan.error), JSON.stringify(ngan));
  await w.fill('#resetNew', MK_MOI); await w.fill('#resetConfirm', MK_MOI + 'x'); await w.click('#resetSaveBtn'); await sleep(500);
  ok('nhập lại không khớp → từ chối', /chưa khớp/.test(await feedback(w)));
  await w.fill('#resetNew', MK_MOI); await w.fill('#resetConfirm', MK_MOI); await w.click('#resetSaveBtn');
  await w.waitForSelector('#accountForm:not([hidden])', {timeout: 15000});
  ok('đặt xong: về màn đăng nhập kèm thông báo, KHÔNG tự đăng nhập', /Đã đặt mật khẩu mới/.test(await feedback(w)) && (await w.$('#side')) === null);
  const dung = await w.evaluate(async () => (await window.hak.account.resetSet({password: 'MatKhauLai-123456', confirm: 'MatKhauLai-123456'})));
  ok('phê duyệt chỉ dùng một lần: đặt tiếp bằng kênh trực tiếp bị từ chối', dung.ok === false, JSON.stringify(dung));
  ok('nhật ký có AUTH_RESET_BY_LICENSE (kèm tên đăng nhập, không có mật khẩu)', /AUTH_RESET_BY_LICENSE user=quantri/.test(log()) && !log().includes(MK_MOI) && !log().includes(MK_CU));
  await dangNhap(w, 'quantri', MK_CU);
  ok('mật khẩu CŨ không còn đăng nhập được', (await w.$('#side')) === null && /không đúng/.test(await feedback(w)));
  await dangNhap(w, 'quantri', MK_MOI);
  await w.waitForSelector('#side', {timeout: 30000});
  ok('mật khẩu MỚI đăng nhập được, vào giao diện làm việc', (await w.$('#side')) !== null);
  const sau = await w.evaluate(async () => (await window.hak.owners.list()).owners.map(o => o.id || o.ten || o.name).join(','));
  ok('dữ liệu giữ nguyên sau khi đặt lại mật khẩu', sau === truoc, truoc + ' → ' + sau);
  const hoSoSau = JSON.parse(fs.readFileSync(path.join(ud, 'local-account.json'), 'utf8'));
  ok('tài khoản giữ nguyên (tên đăng nhập, chế độ, phiên bản); chỉ muối và bản băm đổi', hoSoSau.user === hoSoTruoc.user && hoSoSau.mode === 'account' && hoSoSau.version === 1 && hoSoSau.hash !== hoSoTruoc.hash && hoSoSau.salt !== hoSoTruoc.salt);
  await app.close();

  // ---- chưa có giấy phép kích hoạt: kênh đặt lại bị chặn ----
  const ud3 = path.join(base, 'ud3');
  app = await launch(KHOA.publicKey, [], {HAKQN_LICENSE_ENFORCE: '1'}, ud3); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  const chan = await w.evaluate(async () => (await window.hak.account.resetRequest()));
  ok('chưa kích hoạt giấy phép: không tạo được yêu cầu đặt lại (LICENSE_REQUIRED)', chan.code === 'LICENSE_REQUIRED', JSON.stringify(chan));
  await app.close();

  // ---- vòng 2: CHÍNH HTML quản trị của HAK cấp phép ----
  let html = null;
  try { html = await HtmlQuanTri.khoiTao(); } catch (e) {
    if (e.code !== 'NO_BROWSER') ok('HTML quản trị của HAK khởi tạo được khóa cấp phép thử', false, String(e.message).split('\n')[0]);
    else console.log('BỎ QUA  không khởi động được trình duyệt để chạy HTML quản trị HAK: ' + String(e.message).split('\n')[0]);
  }
  if (html) {
    app = await launch(html.publicKey); w = await app.firstWindow(); await w.waitForSelector('#accountForm:not([hidden])');
    await w.click('#forgotBtn'); const wire = await wireDatLai(w);
    const xa = await html.capPhep(wire, {lechGio: 300});   // HTML chạy trên máy đồng hồ đi trước 300 s (> dung sai): app từ chối "chưa có hiệu lực", KHÔNG dùng hết yêu cầu
    await w.fill('#resetReply', xa.reply);
    await w.setInputFiles('#resetFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: xa.file});
    await w.click('#resetVerifyBtn'); await sleep(800);
    ok('HTML cấp trên máy đồng hồ đi trước 300 s (ngoài dung sai): app từ chối, form mật khẩu mới vẫn ẩn', /chưa có hiệu lực/.test(await feedback(w)) && !(await w.isVisible('#resetNewForm')), await feedback(w));
    const cap = await html.capPhep(wire, {lechGio: 100});   // đồng hồ máy cấp phép đi trước 100 s (trong dung sai): phải được nhận NGAY, không chờ đồng hồ
    ok('HTML quản trị của HAK nhận mã HAK4. của yêu cầu đặt lại và cấp HAKA4 + .haksetup (không cần sửa HTML)', /^HAKA4\./.test(cap.reply || '') && cap.file && cap.file.length > 100, cap.status);
    await w.fill('#resetReply', cap.reply);
    await w.setInputFiles('#resetFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: cap.file});
    /* Không chờ đồng hồ: HTML ghi issuedAt = giờ TRÌNH DUYỆT (+100 s ở đây), app nhận trong dung sai CP.ISSUED_AT_FUTURE_SKEW_SEC. */
    await xacMinhRoiChoForm(w);
    await w.fill('#resetNew', MK_MOI2); await w.fill('#resetConfirm', MK_MOI2); await w.click('#resetSaveBtn');
    await w.waitForSelector('#accountForm:not([hidden])', {timeout: 15000});
    await dangNhap(w, 'quantri', MK_MOI2); await w.waitForSelector('#side', {timeout: 30000});
    ok('phản hồi do HTML quản trị thật cấp: đặt lại được mật khẩu và đăng nhập bằng mật khẩu mới', (await w.$('#side')) !== null);
    ok('nhật ký ghi AUTH_RESET_BY_LICENSE lần thứ hai', (log().match(/AUTH_RESET_BY_LICENSE/g) || []).length === 2);
    await app.close(); await html.dong();
  }
  ok('không có lỗi script trên màn hình', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
