'use strict';
/* TC-42 trong app Electron thật: dữ liệu SQLite thuộc phiên bản schema MỚI HƠN ứng dụng (user_version vượt SCHEMA hiện tại).
 * App phải: không mở workspace, hiện hướng dẫn recovery trên giao diện (cài bản mới hơn / khôi phục từ sao lưu), chặn mọi ghi,
 * KHÔNG đổi một byte tệp SQLite, không tạo DB trắng, không hạ schema. Khóa THỬ do tests/helpers/hak-issuer.js tạo.
 * Chạy: xvfb-run -a node scripts/e2e-schema-moi-hon.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: '0901234567'};
const admin = {user: 'company-test-admin', password: 'Company-Test-2026!', confirm: 'Company-Test-2026!'};
let fail = 0; const ok = (n, c, x) => { console.log((c ? 'ĐẠT  ' : 'LỖI  ') + n + (!c && x ? ' — ' + x : '')); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const env = ud => ({...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY});
const launch = ud => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: env(ud)});
(async () => {
  const ud = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-sc-')), 'ud'), dbFile = path.join(ud, 'hakqn.sqlite');
  let app = await launch(ud), w = await app.firstWindow();
  try {
    await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000});
    const wire = await w.inputValue('#requestCode');
    await w.fill('#replyCode', maPhanHoi(wire, KHOA));
    await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFile(wire, KHOA, {config: CT1})});
    await w.click('#activateBtn');
    await w.waitForSelector('#taoPanel:not([hidden]), #accountForm:visible, #side', {timeout: 30000});
    if (await w.isVisible('#taoPanel')) await w.click('#taoBtn');
    await w.waitForSelector('#accountForm:visible', {timeout: 30000});
    await w.fill('#accountUser', admin.user); await w.fill('#accountPassword', admin.password); await w.fill('#accountConfirm', admin.confirm);
    await w.click('#accountForm button[type=submit]'); await w.waitForSelector('#side', {timeout: 30000});
    await app.close();

    // Đặt schema vượt phiên bản ứng dụng (mô phỏng hạ cấp ứng dụng sau khi dữ liệu đã nâng bởi bản mới hơn)
    const D = require('better-sqlite3'); { const db = new D(dbFile); db.pragma('wal_checkpoint(TRUNCATE)'); db.pragma('user_version = 99'); db.close(); }
    for (const f of ['-wal', '-shm']) fs.rmSync(dbFile + f, {force: true});
    const truoc = sha(dbFile);

    app = await launch(ud); w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy, #accountForm:visible, #side, #loiDuLieu, body', {timeout: 30000});
    if (await w.$('#dsCongTy')) { await w.click('#dsCongTy .muc[data-mst="' + CT1.MST + '"]'); await w.click('#moBtn'); }
    await sleep(2500);
    if (await w.isVisible('#accountForm')) { await w.fill('#accountUser', admin.user); await w.fill('#accountPassword', admin.password); await w.click('#accountForm button[type=submit]'); await sleep(2500); }
    const text = await w.innerText('body');
    ok('giao diện hiện hướng dẫn: dữ liệu thuộc phiên bản mới hơn, cài bản ứng dụng mới hơn', /mới hơn/.test(text) && /cài bản|bản ứng dụng mới/i.test(text), text.replace(/\s+/g, ' ').slice(0, 300));
    ok('không mở được workspace (không có #side)', (await w.$('#side')) === null);
    const owners = await w.evaluate(() => window.hak.owners.list()).catch(e => ({ok: false, error: String(e)}));
    ok('mọi thao tác dữ liệu bị chặn (owners.list từ chối)', owners && owners.ok === false, JSON.stringify(owners).slice(0, 150));
    const luu = await w.evaluate(() => window.hak.save({x: 1})).catch(e => ({ok: false, error: String(e)}));
    ok('ghi (db:save) bị từ chối', luu && luu.ok === false, JSON.stringify(luu).slice(0, 150));
    await app.close();
    ok('tệp SQLite không đổi một byte (không hạ schema, không ghi)', sha(dbFile) === truoc);
    const lienQuan = fs.readdirSync(ud).filter(n => /^hakqn\.sqlite/.test(n)), wal = path.join(ud, 'hakqn.sqlite-wal');
    ok('không tạo DB trắng/bản sao; chỉ có tệp khóa ghi và WAL rỗng (không có giao dịch ghi)',
      lienQuan.every(n => ['hakqn.sqlite', 'hakqn.sqlite-shm', 'hakqn.sqlite-wal', 'hakqn.sqlite.hak-writer-lock.sqlite'].includes(n)) && (!fs.existsSync(wal) || fs.statSync(wal).size === 0), lienQuan.join(','));
    { const db = new D(dbFile, {readonly: true}); ok('user_version vẫn là 99 sau khi mở app', db.pragma('user_version', {simple: true}) === 99); db.close(); }
  } catch (err) { console.log('LỖI  ngoại lệ: ' + (err.stack || err.message)); fail++; try { await app.close(); } catch (_) { /* đã đóng */ } }
  console.log(fail ? `\n${fail} KIỂM TRA LỖI` : '\nTất cả đạt');
  process.exit(fail ? 1 : 0);
})();
