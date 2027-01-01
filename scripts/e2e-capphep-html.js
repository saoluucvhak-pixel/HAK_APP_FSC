'use strict';
/* Tương thích giao thức v4: app thật (Electron) xin kích hoạt, CHÍNH HTML quản trị của HAK (tests/fixtures/hak-capphep/HAK-CapPhep.html, mở trong Chromium/Chrome)
 * cấp mã HAKA4. + file .haksetup bằng khóa THỬ tạo ngay trong trình duyệt, app nhận và mở khóa; mở lại sau khi tắt vẫn hợp lệ.
 * KHÔNG giả lập mã máy: dùng đúng mã máy của hệ điều hành đang chạy (Windows: MachineGuid + sê-ri qua PowerShell) nên trên CI Windows đây cũng là
 * kiểm tra mã máy thật. Không có trình duyệt khởi động được thì in "BỎ QUA" (không tính lỗi).
 * Chạy: xvfb-run -a node scripts/e2e-capphep-html.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os');
const {HtmlQuanTri} = require('../tests/helpers/hak-html-issuer');
const CP = require('../src/capphep');
const {maMay, run} = require('../src/mamay');
const root = path.join(__dirname, '..');
const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-cph-'));
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };

/* 3.9.9 (flake Windows CI, run 49093202906): mã máy tham chiếu từng được tính bằng maMay() NGAY lúc app + Chromium đang chạy; PowerShell của tiến trình
 * kiểm thử quá giới hạn 6 s nên mất phần sê-ri, ra mã khác app dù app đúng. Nay tính TRƯỚC khi mở trình duyệt/app, mỗi lệnh hệ thống được 30 s và thử lại
 * tối đa 3 lần khi lệnh không trả lời. Vẫn đúng thuật toán src/mamay.js (không đổi bangBam), chỉ nới thời gian cho phía kiểm thử. */
const maMayThamChieu = () => maMay({exec: async (file, args, timeout) => {
  for (let i = 0; i < 3; i++) { const out = await run(file, args, Math.max(timeout, 30000)); if (out !== null) return out; }
  return null;
}});
/* 3.9.9: bấm "Kích hoạt" rồi CHỜ màn kích hoạt trả lời xong (hết "Đang kiểm tra…", nút bật lại) thay cho chờ cố định 500–800 ms (Windows CI chậm thì chưa kịp) */
const kichHoat = async w => {
  await w.evaluate(() => { document.getElementById('feedback').textContent = ''; });
  await w.click('#activateBtn');
  await w.waitForFunction(() => {
    const f = document.getElementById('feedback'), b = document.getElementById('activateBtn');
    return !!document.getElementById('side') || (!!f && !!f.textContent.trim() && !/Đang kiểm tra/.test(f.textContent) && !!b && !b.disabled);
  }, null, {timeout: 30000}).catch(() => {});   // quá giờ: để ok() bên dưới báo đúng nội dung đang hiện
};
const layMa = async w => { await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000}); return w.inputValue('#requestCode'); };   // chờ mã xuất hiện (Windows: vài giây)
const openAccount = async (w, setup) => {
  if (!setup) {
    await w.waitForSelector('#dsCongTy .muc[data-mst="4001234567"]', {timeout: 30000});
    ok('Launcher: chưa đăng nhập thì không đọc được hồ sơ', !(await w.evaluate(() => window.hak.owners.list())).ok);
    await w.click('#dsCongTy .muc[data-mst="4001234567"]');
    await w.click('#moBtn');
  }
  await w.waitForSelector('#accountForm:visible', {timeout: 30000});
  ok('Chưa xác thực tài khoản: không đọc được hồ sơ', !(await w.evaluate(() => window.hak.owners.list())).ok);
  await w.fill('#accountUser', 'license-test-admin');
  await w.fill('#accountPassword', 'License-Test-2026!');
  if (setup) await w.fill('#accountConfirm', 'License-Test-2026!');
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side', {timeout: 30000});
};
(async () => {
  const maMayDung = await maMayThamChieu();   // trước khi mở trình duyệt và app (máy còn rảnh)
  let html;
  try { html = await HtmlQuanTri.khoiTao(); }
  catch (e) {
    if (e.code !== 'NO_BROWSER') { console.log('LỖI  HTML quản trị HAK không khởi tạo được khóa cấp phép thử: ' + String(e.message).split('\n')[0]); process.exit(1); }
    console.log('BỎ QUA  không khởi động được trình duyệt có WebCrypto Ed25519/X25519 để chạy HTML quản trị HAK: ' + String(e.message).split('\n')[0]); process.exit(0);
  }
  const launch = () => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'],
    env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: html.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: ''}});
  const errs = [];
  let app = await launch(), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode');
  // Windows: mã máy thật mất vài giây (reg.exe + khởi động PowerShell), ô mã yêu cầu trống cho đến khi tính xong
  const wire = await layMa(w);
  if (!/^HAK4\./.test(wire)) { ok('app tạo được mã yêu cầu HAK4. bằng mã máy thật của hệ điều hành', false, 'màn kích hoạt báo: ' + (await w.innerText('#feedback')).trim()); await app.close(); await html.dong(); process.exit(1); }
  const req = CP.docMaYeuCau(wire);
  ok('HTML quản trị khởi tạo khóa thử trong trình duyệt (Ed25519 WebCrypto)', /^[A-Za-z0-9_-]{43}$/.test(html.publicKey) && html.loi.length === 0, html.loi.join('|'));
  ok('app dùng mã máy thật của hệ điều hành (cùng giá trị src/mamay.js) và mã app com.hakgroup.hakqn', req.machine === maMayDung && req.product === 'com.hakgroup.hakqn', JSON.stringify(req) + ' · mã máy tham chiếu ' + maMayDung);

  { // HTML chạy trên máy đồng hồ đi trước 300 s (ngoài dung sai ISSUED_AT_FUTURE_SKEW_SEC): app từ chối, không ghi gì, không dùng hết yêu cầu
    const xa = await html.capPhep(wire, {lechGio: 300});
    await w.fill('#replyCode', xa.reply);
    await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: xa.file});
    await kichHoat(w);
    ok('HTML cấp trên máy đồng hồ đi trước 300 s (ngoài dung sai): app từ chối "chưa có hiệu lực", chưa mở khóa', (await w.$('#side')) === null && /chưa có hiệu lực/.test(await w.innerText('#feedback')), await w.innerText('#feedback'));
    await w.fill('#replyCode', ''); await w.setInputFiles('#setupFile', []);
  }
  const cap = await html.capPhep(wire, {lechGio: 100});   // đồng hồ máy cấp phép đi trước 100 s (trong dung sai): được nhận ngay, không chờ đồng hồ
  ok('HTML quản trị nhận mã HAK4. của app, nêu đúng mã app và mã máy', !!cap.summary && cap.summary.includes('com.hakgroup.hakqn') && cap.summary.includes(req.machine), String(cap.summary));
  ok('HTML quản trị cấp mã HAKA4. và file HAK-CaiDat.haksetup', /^HAKA4\./.test(cap.reply || '') && cap.file && cap.file.length > 100 && cap.filename === 'HAK-CaiDat.haksetup', cap.status);

  // chỉ có một trong hai thì chưa mở được
  await w.fill('#replyCode', cap.reply);
  await kichHoat(w);
  ok('chỉ có mã HAKA4. (thiếu file .haksetup): chưa mở khóa', (await w.$('#side')) === null && /Cần dán mã phản hồi/.test(await w.innerText('#feedback')));
  await w.fill('#replyCode', '');
  await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: cap.file});
  await kichHoat(w);
  ok('chỉ có file .haksetup (thiếu mã HAKA4.): chưa mở khóa', (await w.$('#side')) === null);

  await w.fill('#replyCode', cap.reply);
  await w.click('#activateBtn');
  // máy trống, giấy phép có công ty: khung "Tạo dữ liệu cho công ty này", dùng thư mục đề xuất (mặc định)
  await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 30000}); await w.click('#taoBtn');
  await openAccount(w, true);
  ok('mã HAKA4. + file .haksetup do HTML quản trị cấp: app mở khóa, vào giao diện làm việc', (await w.$('#side')) !== null);
  { // giấy phép do HTML cấp mang công ty đã chọn: app ghi MST gốc và công ty mua hàng vào dữ liệu
    const CTG = require('../src/congtygp'); let du = CTG.docDuLieu(path.join(ud, 'hakqn.sqlite'));
    for (let i = 0; i < 20 && !du.marker; i++) { await w.waitForTimeout(300); du = CTG.docDuLieu(path.join(ud, 'hakqn.sqlite')); }
    ok('giấy phép do HTML cấp có công ty: app ghi MST gốc và công ty mua hàng vào dữ liệu', du.marker === '4001234567' && du.companies.some(c => c.mst === '4001234567' && /HOÀNG ANH KHÔI QUẢNG NAM/.test(c.ten)), JSON.stringify(du));
  }
  const st = await w.evaluate(() => window.hak.license.status());
  ok('giấy phép hợp lệ, hạn dùng khoảng 90 ngày như mặc định của HTML', st.valid === true && (Date.parse(st.expiresAt) - Date.now()) / 86400000 > 85 && (Date.parse(st.expiresAt) - Date.now()) / 86400000 < 95, JSON.stringify(st));
  await app.close();

  app = await launch(); w = await app.firstWindow(); await openAccount(w, false);
  ok('mở lại sau khi tắt: kiểm tra lại giấy phép đã lưu, qua Launcher và đăng nhập', (await w.$('#requestCode')) === null);
  await app.close();

  // phản hồi do HTML cấp cho yêu cầu CŨ không dùng được cho phiên mới
  // lần mở lại ở trên đã chuyển máy sang danh sách công ty (companies.json, license-<MST>.haklic): xóa hết để giả lập cài lại
  fs.rmSync(path.join(ud, 'companies.json'), {force: true}); fs.readdirSync(ud).filter(n => /^license.*\.haklic(\.bak)?$/.test(n)).forEach(n => fs.rmSync(path.join(ud, n)));
  app = await launch(); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  const wire2 = await layMa(w);
  ok('cài lại cần phê duyệt: yêu cầu mới có nonce và khóa mới', wire2 !== wire && CP.docMaYeuCau(wire2).nonce !== req.nonce);
  await w.fill('#replyCode', cap.reply);
  await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: cap.file});
  await kichHoat(w);
  ok('phản hồi cũ do HTML cấp cho yêu cầu cũ bị từ chối ở phiên mới', (await w.$('#side')) === null && /chữ ký|mã yêu cầu khác/.test(await w.innerText('#feedback')));
  await app.close();
  await html.dong();
  ok('không có lỗi script trên màn hình', errs.length === 0, errs.join(' | '));
  fs.rmSync(ud, {recursive: true, force: true});
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
