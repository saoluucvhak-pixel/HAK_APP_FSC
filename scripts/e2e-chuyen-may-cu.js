'use strict';
/* Chuyển đổi máy cũ sang danh sách công ty, trong app thật (Electron, mã nguồn): máy đã kích hoạt bản một công ty (license.haklic có thông tin công ty,
 * settings.json trỏ thư mục dữ liệu riêng) → lần mở đầu tạo companies.json đúng thư mục dữ liệu / sao lưu, đổi tên giấy phép theo MST, giữ license.haklic.bak;
 * mở lại vào thẳng. Giấy phép chưa có thông tin công ty: không dùng danh sách (luồng cũ).
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-chuyen-may-cu.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, taoFile, b64} = require('../tests/helpers/hak-issuer');
const CP = require('../src/capphep');
const CT = require('../src/congtygp');
const {Store} = require('../src/store');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-cmc-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const launch = ud => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY}});
/* Giấy phép đã lưu như bản cũ (license.haklic, dạng thường vì HAKQN_LICENSE_PLAIN=1) */
const gpCu = (ud, cfg) => {
  const s = CP.phienMoi('com.hakgroup.hakqn', MAY);
  fs.mkdirSync(ud, {recursive: true});
  fs.writeFileSync(path.join(ud, 'license.haklic'), JSON.stringify({v: 1, session: {wire: s.wire, secret: s.secret}, authorization: taoFile(s.wire, KHOA, {config: cfg}).toString('base64')}));
};
const openMigrated = async (w, setup) => {
  await w.waitForSelector('#dsCongTy .muc[data-mst="4001234567"]',{timeout:30000});
  ok('Launcher: hồ sơ chưa được cấp quyền', !(await w.evaluate(()=>window.hak.owners.list())).ok);
  await w.click('#dsCongTy .muc[data-mst="4001234567"]');
  await w.click('#moBtn');
  await w.waitForSelector('#accountForm:visible',{timeout:30000});
  await w.fill('#accountUser','migration-admin');
  await w.fill('#accountPassword','Migration-Test-2026!');
  if(setup) await w.fill('#accountConfirm','Migration-Test-2026!');
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side',{timeout:30000});
};
const dongThongBao = w => w.evaluate(() => { const d = document.getElementById('dlgBox'); if (d && d.classList.contains('on') && document.getElementById('gpDong')) document.getElementById('gpDong').click(); });

(async () => {
  const errs = [];
  // ---- 1. máy cũ: giấy phép có công ty + thư mục dữ liệu và sao lưu riêng ----
  const ud = path.join(base, 'ud'), D = path.join(base, 'du-lieu'), B = path.join(base, 'sao-luu');
  fs.mkdirSync(D, {recursive: true}); fs.mkdirSync(B, {recursive: true});
  { const st = new Store(path.join(D, 'hakqn.sqlite')); st.save({v: 2, rs: {}}); CT.ganVaoStore(st, CT.docCauHinh(CT1)); st.close(); }
  gpCu(ud, CT1);
  fs.writeFileSync(path.join(ud, 'settings.json'), JSON.stringify({dataDir: D, backupDirSql: B, backupDirJson: B, remindDays: 14}));
  let app = await launch(ud), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await openMigrated(w,true);
  ok('máy cũ: qua Launcher và thiết lập tài khoản, không hỏi kích hoạt lại', (await w.$('#requestCode')) === null);
  const st1 = await w.evaluate(() => window.hak.settings.get());
  ok('máy cũ: vẫn dùng thư mục dữ liệu riêng đã cấu hình', st1.ok && st1.settings.customData === true, JSON.stringify(st1).slice(0, 200));
  await dongThongBao(w); await app.close();
  let ds = null; try { ds = JSON.parse(fs.readFileSync(path.join(ud, 'companies.json'), 'utf8')); } catch (e) { ds = null; }
  const it = ds && ds.items && ds.items[0];
  ok('đã tạo companies.json với đúng một công ty, đang dùng = MST của giấy phép', !!ds && ds.items.length === 1 && ds.active === '4001234567' && it.mst === '4001234567' && it.ten === CT1.TenCty, JSON.stringify(ds));
  ok('mục công ty giữ thư mục dữ liệu và thư mục sao lưu của settings.json', !!it && it.dataDir === D && it.caiDat.backupDirSql === B && it.caiDat.backupDirJson === B, JSON.stringify(it));
  ok('giấy phép theo MST giống từng byte và giữ nguồn license.haklic', fs.existsSync(path.join(ud, 'license-4001234567.haklic')) && fs.existsSync(path.join(ud, 'license.haklic')) && fs.readFileSync(path.join(ud,'license.haklic')).equals(fs.readFileSync(path.join(ud,'license-4001234567.haklic'))),
    fs.readdirSync(ud).join(','));
  const s1 = JSON.parse(fs.readFileSync(path.join(ud, 'settings.json'), 'utf8'));
  ok('settings.json không đổi (thư mục dữ liệu, nhắc sao lưu)', s1.dataDir === D && s1.remindDays === 14, JSON.stringify(s1));
  ok('dữ liệu cũ không bị di chuyển hay đổi công ty', CT.docDuLieu(path.join(D, 'hakqn.sqlite')).marker === '4001234567' && !fs.existsSync(path.join(ud, 'hakqn.sqlite')));

  // ---- 2. mở lại: dùng danh sách và giấy phép đã đổi tên ----
  const truoc = fs.readFileSync(path.join(ud, 'companies.json'), 'utf8');
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await openMigrated(w,false);
  ok('mở lại: qua Launcher và đăng nhập bằng giấy phép theo MST', (await w.$('#requestCode')) === null);
  await dongThongBao(w); await app.close();
  const sau = JSON.parse(fs.readFileSync(path.join(ud, 'companies.json'), 'utf8'));
  ok('mở lại: không tạo thêm mục công ty', sau.items.length === 1 && JSON.stringify(sau.items.map(x => ({...x, lastUsed: ''}))) === JSON.stringify(JSON.parse(truoc).items.map(x => ({...x, lastUsed: ''}))));

  // ---- 3. giấy phép chưa có thông tin công ty: luồng cũ, không dùng danh sách ----
  const ud2 = path.join(base, 'ud2');
  gpCu(ud2, {});
  app = await launch(ud2); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#side', {timeout: 30000});
  ok('giấy phép chưa có công ty: vào app như trước', (await w.$('#requestCode')) === null);
  await dongThongBao(w); await app.close();
  ok('giấy phép chưa có công ty: không tạo companies.json, giữ license.haklic', !fs.existsSync(path.join(ud2, 'companies.json')) && fs.existsSync(path.join(ud2, 'license.haklic')), fs.readdirSync(ud2).join(','));

  ok('không có lỗi script trên màn hình', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
