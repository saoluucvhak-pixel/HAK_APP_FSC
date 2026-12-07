'use strict';
/* Cấp phép offline HAK v4 trong app thật (Electron, mã nguồn): màn kích hoạt, cổng chặn IPC, từ chối các phản hồi sai, lưu và kiểm tra lại mỗi lần chạy,
 * máy khác, hết hạn, file giấy phép bị sửa, lối mở trực tiếp (kiểm thử khói) và hai chế độ dòng lệnh của bộ cài (--hakqn-activate-install, --hakqn-license-check).
 * Khóa THỬ do bộ phát hành giả lập (tests/helpers/hak-issuer.js) tạo; lưu giấy phép dạng thường chỉ khi chạy từ mã nguồn (HAKQN_LICENSE_PLAIN, Linux CI không có keyring).
 * Chạy: xvfb-run -a node scripts/e2e-capphep.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const CONG_TY = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: '0901234567'};
const taoFile = (wire, khoa, opts = {}) => taoFileGoc(wire, khoa, {config: CONG_TY, ...opts});   // giấy phép HAKQN mang thông tin công ty
const CP = require('../src/capphep');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-cp-')), ud = path.join(base, 'ud');
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const nowS = () => Math.floor(Date.now() / 1000);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const launch = (extraArgs = [], env = {}, userData = ud) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox', ...extraArgs],
  env: {...process.env, HAKQN_USERDATA: userData, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1',
    HAKQN_LICENSE_MACHINE: MAY, ...env}});
/* Chạy thẳng Electron (không Playwright) để lấy mã thoát của chế độ không cửa sổ (--hakqn-license-check). */
const chay = (extraArgs, env = {}, userData = ud) => new Promise(res => {
  const p = require('child_process').spawn(require('electron'), [root, '--no-sandbox', ...extraArgs], {stdio: 'ignore',
    env: {...process.env, HAKQN_USERDATA: userData, HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, ...env}});
  const t = setTimeout(() => { p.kill('SIGKILL'); res('quá giờ'); }, 60000);
  p.on('exit', c => { clearTimeout(t); res(c); });
});
const exitCode = app => new Promise(res => { const p = app.process(); if (p.exitCode !== null) res(p.exitCode); else p.on('exit', c => res(c)); });
const body = w => w.innerText('body');
const layMa = async w => { await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000}); return w.inputValue('#requestCode'); };   // chờ mã xuất hiện (Windows: vài giây)
const kichHoat = async (w, reply, file) => {   // cặp đúng: trang chuyển sang luồng làm việc nên không đọc #feedback
  await w.fill('#replyCode', reply); await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: file}); await w.click('#activateBtn');
};
const submit = async (w, reply, file) => {
  await w.fill('#replyCode', reply || '');
  if (file) await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: file}); else await w.setInputFiles('#setupFile', []);
  await w.click('#activateBtn'); await sleep(700);
  return (await w.innerText('#feedback')).trim();
};

const admin = {user:'license-test-admin',password:'License-Test-2026!',confirm:'License-Test-2026!'};
const install = {user:'install-test-admin',password:'Install-Test-2026!',confirm:'Install-Test-2026!'};
const launcher = async w => {
  await w.waitForSelector('#dsCongTy .muc[data-mst="4001234567"]',{timeout:30000});
  ok('Launcher: chưa đăng nhập thì không đọc được hồ sơ', !(await w.evaluate(()=>window.hak.owners.list())).ok);
};
const openAccount = async (w, setup) => {
  if(!setup) {
    await launcher(w);
    await w.click('#dsCongTy .muc[data-mst="4001234567"]');
    await w.click('#moBtn');
  }
  await w.waitForSelector('#accountForm:visible',{timeout:30000});
  ok('Chưa xác thực tài khoản: không đọc được hồ sơ', !(await w.evaluate(()=>window.hak.owners.list())).ok);
  await w.fill('#accountUser',admin.user);
  await w.fill('#accountPassword',admin.password);
  if(setup) await w.fill('#accountConfirm',admin.confirm);
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side',{timeout:30000});
};
(async () => {
  const errs = [];
  // ---- 1. lần đầu: màn kích hoạt, mọi kênh khác bị chặn ----
  let app = await launch(), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode');
  const wire = await layMa(w);
  ok('chưa kích hoạt: hiện màn kích hoạt với tên app và mã yêu cầu HAK4.', /^HAK4\./.test(wire) && /HAKQN/.test(await w.innerText('#appName')), wire.slice(0, 20));
  const req = CP.docMaYeuCau(wire);
  ok('mã yêu cầu: đúng mã app com.hakgroup.hakqn và mã máy của máy này', req.product === 'com.hakgroup.hakqn' && req.machine === MAY, JSON.stringify(req));
  ok('không mở được hồ sơ: không có giao diện làm việc (#side)', (await w.$('#side')) === null);
  const chan = await w.evaluate(async () => ({
    account: await window.hak.account.status(), owners: await window.hak.owners.list(), save: await window.hak.save({v: 2, rs: {}}), load: window.hak.loadSync(),
    backups: await window.hak.restorePick().catch(e => ({err: String(e)}))}));
  ok('chưa kích hoạt: kênh IPC làm việc bị chặn (LICENSE_REQUIRED), kể cả đăng nhập và đọc/ghi dữ liệu',
    [chan.account, chan.owners, chan.save, chan.load].every(r => r && r.code === 'LICENSE_REQUIRED') && (!chan.backups || chan.backups.code === 'LICENSE_REQUIRED' || chan.backups.err), JSON.stringify(chan).slice(0, 300));
  ok('chưa kích hoạt: chưa có file giấy phép trên máy', !fs.existsSync(path.join(ud, 'license.haklic')));
  const dbBefore = fs.existsSync(path.join(ud, 'hakqn.sqlite'));
  ok('chưa kích hoạt: chưa mở cơ sở dữ liệu', !dbBefore);

  // ---- 2. phản hồi sai bị từ chối, không mở khóa, không ghi gì ----
  const file = taoFile(wire, KHOA), reply = maPhanHoi(wire, KHOA);
  ok('thiếu file → từ chối', /Cần dán mã phản hồi/.test(await submit(w, reply, null)));
  ok('thiếu mã phản hồi → từ chối', /Cần dán mã phản hồi/.test(await submit(w, '', file)));
  ok('mã phản hồi sai tiền tố → từ chối', /HAKA4/.test(await submit(w, 'HAKA3.' + reply.slice(6), file)));
  ok('mã phản hồi do khóa lạ ký → từ chối', /chữ ký hợp lệ/.test(await submit(w, maPhanHoi(wire, taoKhoaThu()), file)));
  ok('file do khóa lạ ký → từ chối', /chữ ký hợp lệ/.test(await submit(w, reply, taoFile(wire, taoKhoaThu()))));
  const env = JSON.parse(file.toString('utf8')), sig = Buffer.from(env.signature, 'base64url'); sig[5] ^= 1;
  ok('file bị sửa chữ ký → từ chối', /chữ ký hợp lệ/.test(await submit(w, reply, Buffer.from(JSON.stringify({...env, signature: b64(sig)})))));
  ok('file bị sửa nội dung (body) → từ chối', /chữ ký hợp lệ/.test(await submit(w, reply, Buffer.from(JSON.stringify({...env, body: env.body.slice(0, -3) + 'AAA'})))));
  ok('file hết hạn → từ chối', /hết hạn/.test(await submit(w, reply, taoFile(wire, KHOA, {issuedAt: nowS() - 100, expiresAt: nowS() - 10}))));
  ok('giờ cấp phép đi trước app quá dung sai (+300 s, > ' + CP.ISSUED_AT_FUTURE_SKEW_SEC + ' s) → từ chối (chưa có hiệu lực)', /chưa có hiệu lực/.test(await submit(w, reply, taoFile(wire, KHOA, {issuedAt: nowS() + 300, expiresAt: nowS() + 90 * 86400}))));
  const khacMay = CP.phienMoi('com.hakgroup.hakqn', b64(crypto.randomBytes(16)));
  ok('phản hồi cho máy khác (mã yêu cầu khác) → từ chối', /mã yêu cầu khác|chữ ký/.test(await submit(w, maPhanHoi(khacMay.wire, KHOA), taoFile(khacMay.wire, KHOA))));
  ok('phản hồi cho ứng dụng khác (Báo cáo ngày) → từ chối', /mã yêu cầu khác|chữ ký/.test(await submit(w, reply, taoFile(CP.phienMoi('com.hakgroup.baocaongay', MAY).wire, KHOA))));
  ok('không có file giấy phép sau các lần thử sai', !fs.existsSync(path.join(ud, 'license.haklic')) && (await w.$('#side')) === null);

  // ---- 3. yêu cầu mới thay yêu cầu cũ ----
  await w.click('#newBtn'); await sleep(500);
  const wire2 = await layMa(w);
  ok('"Tạo mã yêu cầu mới": mã mới khác mã cũ (nonce và khóa mới)', /^HAK4\./.test(wire2) && wire2 !== wire && CP.docMaYeuCau(wire2).nonce !== req.nonce && CP.docMaYeuCau(wire2).key !== req.key);
  ok('phản hồi của yêu cầu CŨ bị từ chối', /mã yêu cầu khác|chữ ký/.test(await submit(w, reply, file)));

  // ---- 4. đúng cả mã phản hồi + file → mở khóa, vào luồng cũ ----
  /* issuedAt đi trước giờ app 30 s (máy cấp phép chạy nhanh hơn máy này): trong dung sai ISSUED_AT_FUTURE_SKEW_SEC nên phải được nhận, KHÔNG chờ đồng hồ. */
  const HET = nowS() + 60, f2 = taoFile(wire2, KHOA, {issuedAt: nowS() + 30, expiresAt: HET}), r2 = maPhanHoi(wire2, KHOA);
  await w.fill('#replyCode', ' ' + r2.replace(/(.{30})/g, '$1\n') + ' ');   // dán có xuống dòng
  await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: f2});
  await w.click('#activateBtn');
  // máy trống, giấy phép có công ty: khung "Tạo dữ liệu cho công ty này" (thư mục đề xuất = thư mục mặc định), bấm Tạo dữ liệu
  await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 30000});
  ok('máy trống: hiện khung tạo dữ liệu, thư mục đề xuất là thư mục mặc định', (await w.innerText('#taoThuMuc')).trim() === path.resolve(ud), await w.innerText('#taoThuMuc'));
  await w.click('#taoBtn');
  await openAccount(w,true);
  const created = await w.evaluate(credentials=>window.hak.installAdmin.create(credentials),install);
  ok('Tạo quản trị bản cài độc lập sau xác thực Admin công ty',created.ok,JSON.stringify(created));
  ok('đúng mã phản hồi + file: mở khóa, vào giao diện làm việc', (await w.$('#side')) !== null);
  const st = await w.evaluate(async () => ({s: await window.hak.license.status(), a: await window.hak.account.status(), l: window.hak.loadSync()}));
  ok('sau kích hoạt: trạng thái giấy phép hợp lệ, có hạn dùng; kênh dữ liệu hoạt động', st.s.valid === true && !!st.s.expiresAt && st.l.ok === true, JSON.stringify(st).slice(0, 200));
  const expiryWarning = await w.waitForSelector('#licenseWarning:visible');
  ok('giấy phép ký còn dưới một ngày: giao diện hiện số ngày và giờ hết hạn', /còn 1 ngày, hết hạn lúc/.test(await expiryWarning.innerText()) && st.s.warningDays === 1);
  ok('sau kích hoạt: không tạo mã yêu cầu mới được nữa', (await w.evaluate(() => window.hak.license.request())).ok === false);
  ok('đã lưu file giấy phép (license-<MST>.haklic) và danh sách công ty trong thư mục dữ liệu', fs.existsSync(path.join(ud, 'license-4001234567.haklic')) && fs.existsSync(path.join(ud, 'companies.json')), fs.readdirSync(ud).join(','));
  await app.close();

  // ---- 5. mở lại (kiểm tra lại giấy phép đã lưu): vào thẳng; máy khác; hết hạn; bị sửa ----
  app = await launch(); w = await app.firstWindow(); await openAccount(w,false);
  ok('mở lại sau khi tắt: giấy phép đã lưu hợp lệ, qua Launcher và đăng nhập', (await w.$('#requestCode')) === null);
  await app.close();

  app = await launch([], {HAKQN_LICENSE_MACHINE: b64(crypto.randomBytes(16))}); w = await app.firstWindow(); await launcher(w);
  const wrongMachine = await w.evaluate(()=>window.hak.license.status());
  ok('mở trên máy khác (mã máy khác): bị khóa', !wrongMachine.valid && (await w.$('#side')) === null,JSON.stringify(wrongMachine));
  ok('máy khác: không được tạo yêu cầu gia hạn khi chưa xác thực Install Admin', !(await w.evaluate(()=>window.hak.renewal.request('4001234567'))).ok);
  await app.close();

  await sleep(Math.max(0, (HET + 1) * 1000 - Date.now()));   // chờ qua hạn của giấy phép thử (30 giây kể từ lúc cấp)
  app = await launch(); w = await app.firstWindow(); await launcher(w);
  const expired = await w.evaluate(()=>window.hak.license.status());
  ok('giấy phép hết hạn: bị khóa lại và nêu lý do hết hạn', !expired.valid && /hết hạn/i.test(JSON.stringify(expired)) && (await w.$('#side')) === null,JSON.stringify(expired));
  // ---- 6. gia hạn đúng công ty bằng Install Admin ----
  ok('Chưa xác thực Install Admin: không được gia hạn', !(await w.evaluate(()=>window.hak.renewal.request('4001234567'))).ok);
  const logged = await w.evaluate(credentials=>window.hak.installAdmin.login(credentials),install);
  ok('Install Admin đăng nhập độc lập',logged.ok,JSON.stringify(logged));
  const request = await w.evaluate(()=>window.hak.renewal.request('4001234567'));
  const w3 = request.wire || request.requestCode || request.code;
  if(!request.ok || typeof w3!=='string' || !w3.startsWith('HAK4.')) throw Error('Yêu cầu gia hạn không hợp lệ: '+JSON.stringify(request));
  const renewed = await w.evaluate(({reply,file})=>window.hak.renewal.submit(reply,new Uint8Array(file)),{reply:maPhanHoi(w3,KHOA),file:[...taoFile(w3,KHOA)]});
  ok('Gia hạn giấy phép đúng MST thành công',renewed.ok,JSON.stringify(renewed));
  await openAccount(w,false); await app.close();
  // giấy phép có công ty: máy dùng danh sách công ty, giấy phép lưu ở license-<MST>.haklic (kích hoạt lại cùng MST thay file đó)
  ok('giấy phép có công ty: máy dùng danh sách công ty và file giấy phép theo MST', fs.existsSync(path.join(ud, 'companies.json')) && fs.existsSync(path.join(ud, 'license-4001234567.haklic')), fs.readdirSync(ud).join(','));
  const lic = path.join(ud, 'license-4001234567.haklic'), saved = fs.readFileSync(lic);
  const hong = Buffer.from(saved); hong[hong.length - 20] ^= 0xff; fs.writeFileSync(lic, hong);
  app = await launch(); w = await app.firstWindow(); await launcher(w);
  ok('file giấy phép trên máy bị sửa: bị khóa', !(await w.evaluate(()=>window.hak.license.status())).valid && (await w.$('#side')) === null); await app.close();
  fs.writeFileSync(lic, saved);
  app = await launch(); w = await app.firstWindow(); await openAccount(w,false);
  ok('khôi phục đúng file giấy phép: mở được lại', (await w.$('#side')) !== null); await app.close();
  fs.rmSync(lic);

  // ---- 7. lối mở trực tiếp: kiểm thử khói (HAKQN_SMOKE) khi chưa kích hoạt không chạy vào hồ sơ ----
  const smoke = path.join(base, 'smoke.json');
  app = await launch([], {HAKQN_SMOKE: smoke, HAKQN_SMOKE_PHASE: 'create'}); w = await app.firstWindow(); await launcher(w); await sleep(4000);
  ok('mở trực tiếp kèm biến kiểm thử khói khi thiếu giấy phép: vẫn ở Launcher, không chạy vào hồ sơ', !fs.existsSync(smoke) && (await w.$('#side')) === null);
  await app.close();

  // ---- 8. chế độ dòng lệnh của bộ cài ----
  const ud2 = path.join(base, 'ud2');
  let c = await chay(['--hakqn-license-check'], {}, ud2);
  ok('--hakqn-license-check khi chưa kích hoạt: thoát mã 1, không hiện cửa sổ', c === 1, String(c));
  app = await launch(['--hakqn-activate-install'], {}, ud2); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  ok('--hakqn-activate-install: hiện màn kích hoạt (không mở hồ sơ)', (await w.$('#side')) === null && /kích hoạt/i.test(await w.innerText('#appName')));
  c = await chay(['--hakqn-license-check'], {}, ud2);
  ok('Setup check dùng cùng khóa hồ sơ với tiến trình HAKQN: thoát mã 3', c === 3, String(c));
  const w4 = await layMa(w);
  const done = exitCode(app);
  await kichHoat(w, maPhanHoi(w4, KHOA), taoFile(w4, KHOA));
  await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 30000}); await w.click('#taoBtn');
  c = await Promise.race([done, sleep(20000).then(() => 'quá giờ')]);
  ok('--hakqn-activate-install: kích hoạt, tạo dữ liệu xong thì thoát mã 0 và đã lưu giấy phép', c === 0 && fs.existsSync(path.join(ud2, 'license-4001234567.haklic')), String(c));
  const beforeCheck = name => {
    const f = path.join(ud2, name);
    return fs.existsSync(f) ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') : null;
  };
  const names = ['companies.json', 'settings.json', 'license-4001234567.haklic', 'license-clock.bin'];
  const before = names.map(beforeCheck);
  c = await chay(['--hakqn-license-check'], {}, ud2);
  ok('--hakqn-license-check sau kích hoạt thoát mã 0, giữ nguyên Registry, cấu hình, giấy phép và đồng hồ',
    c === 0 && JSON.stringify(before) === JSON.stringify(names.map(beforeCheck)), String(c));
  const journal = path.join(ud2, require('../src/company-journal').FILE);
  fs.writeFileSync(journal, 'pending installer test');
  try {
    c = await chay(['--hakqn-license-check'], {}, ud2);
    ok('Setup check từ chối journal dang dở, giữ nguyên file bằng chứng',
      c === 3 && fs.readFileSync(journal, 'utf8') === 'pending installer test', String(c));
  } finally { fs.unlinkSync(journal); }
  c = await chay(['--hakqn-license-check'], {HAKQN_LICENSE_MACHINE: b64(crypto.randomBytes(16))}, ud2);
  ok('--hakqn-license-check trên máy khác: thoát mã 1', c === 1, String(c));
  app = await launch(['--hakqn-activate-install'], {}, path.join(base, 'ud3')); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  const huy = exitCode(app); await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().forEach(x => x.destroy()));
  c = await Promise.race([huy, sleep(20000).then(() => 'quá giờ')]);
  ok('--hakqn-activate-install: đóng cửa sổ khi chưa kích hoạt (hủy) thì thoát mã 1', c === 1, String(c));

  ok('không có lỗi script trên màn hình', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
