'use strict';
/* Giấy phép hết hạn GIỮA PHIÊN trong app Electron thật: ghi thật (db:save) trước hạn thành công; sau hạn (app vẫn mở) bị từ chối,
 * đọc nghiệp vụ bị từ chối và tệp SQLite không đổi một byte. Khóa THỬ do tests/helpers/hak-issuer.js tạo.
 * Chạy: xvfb-run -a node scripts/e2e-het-han-giua-phien.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: '0901234567'};
const admin = {user: 'company-test-admin', password: 'Company-Test-2026!', confirm: 'Company-Test-2026!'};
let fail = 0; const ok = (n, c, x) => { console.log((c ? 'ĐẠT  ' : 'LỖI  ') + n + (!c && x ? ' — ' + x : '')); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nowS = () => Math.floor(Date.now() / 1000);
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const env = ud => ({...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY});
(async () => {
  const ud = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-hh-')), 'ud'), het = nowS() + 75;
  const app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: env(ud)});
  const w = await app.firstWindow();
  try {
    await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000});
    const wire = await w.inputValue('#requestCode');
    await w.fill('#replyCode', maPhanHoi(wire, KHOA));
    await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFile(wire, KHOA, {config: CT1, expiresAt: het})});
    await w.click('#activateBtn');
    await w.waitForSelector('#taoPanel:not([hidden]), #accountForm:visible, #side', {timeout: 30000});
    if (await w.isVisible('#taoPanel')) await w.click('#taoBtn');
    await w.waitForSelector('#accountForm:visible', {timeout: 30000});
    await w.fill('#accountUser', admin.user); await w.fill('#accountPassword', admin.password); await w.fill('#accountConfirm', admin.confirm);
    await w.click('#accountForm button[type=submit]'); await w.waitForSelector('#side', {timeout: 30000});
    const dbFile = path.join(ud, 'hakqn.sqlite');
    const cur = await w.evaluate(() => window.hak.loadSync());
    ok('trước hạn: đọc dữ liệu được', cur.ok === true && !!cur.db, JSON.stringify(cur).slice(0, 120));
    const moi = JSON.parse(JSON.stringify(cur.db)); (moi.ghiChuKiemThu = 'truoc-han-' + crypto.randomBytes(4).toString('hex'));
    const r1 = await w.evaluate(d => window.hak.save(d), moi);
    ok('trước hạn: ghi thật (db:save) thành công', r1 && r1.ok === true, JSON.stringify(r1));
    await sleep(1000);
    const sauGhi = sha(dbFile);
    await sleep(Math.max(0, (het + 2) * 1000 - Date.now()));
    const moi2 = JSON.parse(JSON.stringify(moi)); moi2.ghiChuKiemThu = 'sau-han-' + crypto.randomBytes(4).toString('hex');
    const r2 = await w.evaluate(d => window.hak.save(d), moi2);
    ok('sau hạn (giữa phiên, app vẫn mở): ghi thật (db:save) bị từ chối', r2 && r2.ok === false, JSON.stringify(r2));
    const r3 = await w.evaluate(() => window.hak.loadSync());
    ok('sau hạn: đọc dữ liệu nghiệp vụ bị từ chối', r3 && r3.ok === false, JSON.stringify(r3).slice(0, 120));
    ok('sau hạn: tệp SQLite không đổi một byte so với lần ghi hợp lệ cuối', sha(dbFile) === sauGhi);
    await app.close();
    const raw = fs.readFileSync(dbFile).toString('latin1');
    ok('sau khi đóng: SQLite có bản ghi trước hạn, không có bản ghi sau hạn', raw.includes('truoc-han-') && !raw.includes('sau-han-'));
  } catch (err) { console.log('LỖI  ngoại lệ: ' + (err.stack || err.message)); fail++; try { await app.close(); } catch (_) { /* đã đóng */ } }
  console.log(fail ? `\n${fail} KIỂM TRA LỖI` : '\nTất cả đạt');
  process.exit(fail ? 1 : 0);
})();
