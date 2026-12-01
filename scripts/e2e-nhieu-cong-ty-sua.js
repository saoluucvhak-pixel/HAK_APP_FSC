'use strict';
/* Nhiều công ty trên một máy — các trường hợp lỗi (đợt sửa sau rà soát cuối), trong app thật (Electron, mã nguồn):
 *  - thư mục sao lưu đã là của công ty khác trong danh sách: từ chối chọn, không đổi gì;
 *  - companies.json đọc lỗi (không phải "chưa có file"): Đổi công ty bị từ chối, không ghi đè danh sách, tự lưu bản nháp tạm bật lại;
 *    khởi động: không rơi về màn kích hoạt (hỏi Thử lại / Thoát; HAKQN_DS_LOI=thoat → thoát mã 3), danh sách giữ nguyên;
 *  - companies.json hỏng: dựng lại từ license-<MST>.haklic, thư mục dữ liệu chỉ lấy theo settings.json khi đúng MST, công ty còn lại "chưa rõ thư mục"
 *    → màn chọn công ty, mở bị từ chối cho tới khi "Đổi thư mục…";
 *  - màn lỗi dữ liệu: "Dùng vị trí mặc định" cập nhật thư mục trong companies.json; "Chọn cơ sở dữ liệu khác" sang thư mục của công ty khác bị từ chối.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo; HAKQN_PICK_DIR thay hộp thoại chọn thư mục. Chạy: xvfb-run -a node scripts/e2e-nhieu-cong-ty-sua.js */
const {_electron: electron} = require('playwright-core');
const {spawnSync} = require('child_process');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-ncs-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
const CT2 = {TenCty: 'CÔNG TY TNHH LÂM SẢN ĐÀ NẴNG', DiaChi: 'Đà Nẵng', MST: '0309999999', SDT: ''};
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ENV = ud => ({...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY});
const launch = (ud, e = {}) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...ENV(ud), ...e}});
const layMa = async w => { await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000}); return w.inputValue('#requestCode'); };
const guiGiayPhep = async (w, cfg) => {
  const wire = await layMa(w);
  await w.fill('#replyCode', maPhanHoi(wire, KHOA));
  await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFileGoc(wire, KHOA, {config: cfg})});
  await w.click('#activateBtn');
};
const DS_FILE = ud => path.join(ud, 'companies.json');
const docDs = ud => { try { return JSON.parse(fs.readFileSync(DS_FILE(ud), 'utf8')); } catch (e) { return null; } };
const caiDat = ud => JSON.parse(fs.readFileSync(path.join(ud, 'settings.json'), 'utf8'));
const khung = async w => { await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000}); return w.innerText('#taoPanel'); };
const admin = {user:'company-test-admin',password:'Company-Test-2026!',confirm:'Company-Test-2026!'};
const install = {user:'install-test-admin',password:'Install-Test-2026!',confirm:'Install-Test-2026!'};
const loginCompany = async (w, setup) => {
  await w.waitForSelector('#accountForm:visible',{timeout:30000});
  ok('Chưa xác thực: không đọc được hồ sơ',!(await w.evaluate(()=>window.hak.owners.list())).ok);
  await w.fill('#accountUser',admin.user);
  await w.fill('#accountPassword',admin.password);
  if(setup) await w.fill('#accountConfirm',admin.confirm);
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side',{timeout:30000});
};
const loginInstall = async w => {
  await w.waitForSelector('#installLogin:visible',{timeout:30000});
  await w.fill('#installUser',install.user);
  await w.fill('#installPassword',install.password);
  await w.click('#installLogin button[type=submit]');
  await w.waitForSelector('#installLock:visible',{timeout:30000});
  const result=await w.evaluate(()=>window.hak.installAdmin.status());
  if(!result.unlocked) throw Error('Install Admin: '+JSON.stringify(result));
};
const taoCongTy = async (w, cfg, thuMuc) => {   // nhập giấy phép → khung "Tạo dữ liệu" → Chọn thư mục (HAKQN_PICK_DIR) → Tạo dữ liệu → hồ sơ
  await guiGiayPhep(w, cfg); await khung(w);
  await w.click('#chonThuMucBtn');
  await w.waitForFunction(d => document.getElementById('taoThuMuc').textContent.includes(d), thuMuc, {timeout: 10000});
  await w.click('#taoBtn'); await loginCompany(w,true);
};
const manChon = async w => { await w.waitForSelector('#dsCongTy .muc', {timeout: 30000}); await w.waitForFunction(() => !document.querySelector('#dsCongTy').dataset.dangTai, null, {timeout: 30000}); };
const datEnv = (app, k, v) => app.evaluate((x, [kk, vv]) => { process.env[kk] = vv; }, [k, v]);

(async () => {
  const errs = [], boc = require('./_hd30').boc;
  const src = fs.readFileSync(path.join(__dirname, 'e2e-inan2.js'), 'utf8');
  const {lot, seed} = new Function(src.slice(src.indexOf('const nv ='), src.indexOf('const plain =')) + '; return {lot, seed};')();
  // ---- chuẩn bị: công ty A ở D1/4001234567, công ty B ở D2/0309999999 (B đang dùng) ----
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1'), D2 = path.join(base, 'D2'), A_DIR = path.join(D1, '4001234567'), B_DIR = path.join(D2, '0309999999');
  fs.mkdirSync(D1, {recursive: true}); fs.mkdirSync(D2, {recursive: true});
  let app = await launch(ud, {HAKQN_PICK_DIR: D1}), w = boc(await app.firstWindow()); w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept());
  await w.waitForSelector('#requestCode'); await taoCongTy(w, CT1, A_DIR);
  const installCreated=await w.evaluate(x=>window.hak.installAdmin.create(x),install);
  ok('Thiết lập Install Admin độc lập',installCreated.ok,JSON.stringify(installCreated));
  // Restart between fixtures; real relaunch is covered separately, no in-process switch.
  await app.close();
  app=await launch(ud,{HAKQN_PICK_DIR:D2});w=boc(await app.firstWindow());w.on('pageerror',e=>errs.push(e.message));w.on('dialog',d=>d.accept());
  await manChon(w);
  ok('Chưa xác thực Install Admin: không thêm được công ty',!(await w.evaluate(()=>window.hak.congTy.them())).ok);
  await loginInstall(w);
  await w.waitForFunction(()=>!document.getElementById('themBtn').disabled);
  await w.click('#themBtn'); await w.waitForSelector('#requestCode'); await taoCongTy(w, CT2, B_DIR);
  let ds = docDs(ud);
  ok('chuẩn bị: 2 công ty, B đang dùng', ds && ds.items.length === 2 && ds.active === '0309999999', JSON.stringify(ds));

  // ---- I4: thư mục sao lưu của công ty khác (thư mục sao lưu mặc định của A) ----
  const A_BK = path.join(A_DIR, 'backups'), RIENG = path.join(base, 'bk-B');
  fs.mkdirSync(A_BK, {recursive: true}); fs.mkdirSync(RIENG, {recursive: true});
  const stTruoc = fs.readFileSync(path.join(ud, 'settings.json'), 'utf8');
  await datEnv(app, 'HAKQN_PICK_DIR', A_BK);
  const rSql = await w.evaluate(() => window.hak.settings.setBackup(false));
  const rJson = await w.evaluate(() => window.hak.settings.setBackupJson(false));
  const rHai = await w.evaluate(d => window.hak.settings.setBackup2Dir(d), A_BK);
  ok('B chọn thư mục sao lưu SQLite là thư mục sao lưu của A: từ chối, nêu thư mục và công ty A', rSql.ok === false && rSql.code === 'TRUNG_THU_MUC_SAO_LUU' && rSql.error.includes(A_BK) && rSql.error.includes(CT1.TenCty), JSON.stringify(rSql).slice(0, 300));
  ok('B chọn thư mục sao lưu JSON / thứ hai của A: từ chối', rJson.ok === false && rHai.ok === false && rHai.error.includes(CT1.TenCty), JSON.stringify([rJson, rHai]).slice(0, 300));
  ok('từ chối thư mục sao lưu: settings.json không đổi', fs.readFileSync(path.join(ud, 'settings.json'), 'utf8') === stTruoc);
  await datEnv(app, 'HAKQN_PICK_DIR', RIENG);
  const rOk = await w.evaluate(() => window.hak.settings.setBackup(false));
  ok('B chọn thư mục sao lưu riêng (không công ty nào dùng): được', rOk.ok === true && caiDat(ud).backupDirSql === RIENG, JSON.stringify(rOk).slice(0, 200));

  // ---- M2 + I1: companies.json đọc lỗi lúc Đổi công ty (có lô chưa lưu): từ chối, không ghi đè danh sách, bật lại tự lưu bản nháp tạm ----
  await w.evaluate(d => window.hak.save(d), seed([lot('fa', 'R-B', {exp: {}, pc: []})])); await w.reload(); await w.waitForSelector('#side');
  await w.click('[data-open=own1]'); await w.click('[data-tab=rung]'); await w.click('[data-forest=fa]'); await w.click('[data-ftab=finfo]'); await w.waitForTimeout(300);
  await w.evaluate(() => { const f = document.getElementById('forestForm'); f.elements.diaDiem.value = 'NHÁP CỦA B'; f.elements.diaDiem.dispatchEvent(new Event('change', {bubbles: true})); });
  const KHOA_B = 'hakqn.nhapTam.v1.0309999999';
  await w.waitForFunction(k => !!localStorage.getItem(k), KHOA_B, {timeout: 10000}).catch(() => {});
  ok('bản nháp tạm ghi theo công ty đang mở (khóa có MST, trường congTy)', await w.evaluate(k => { const d = JSON.parse(localStorage.getItem(k) || 'null'); return !!d && d.congTy === '0309999999' && !localStorage.getItem('hakqn.nhapTam.v1'); }, KHOA_B));
  const dsGoc = fs.readFileSync(DS_FILE(ud), 'utf8');
  fs.renameSync(DS_FILE(ud), DS_FILE(ud) + '.that'); fs.mkdirSync(DS_FILE(ud));   // file không đọc được (EISDIR), như file bị khóa
  const rDoi = await w.evaluate(() => window.hak.congTy.doi());
  ok('Đổi công ty khi companies.json đọc lỗi: từ chối, nêu đường dẫn companies.json, vẫn ở hồ sơ công ty B', rDoi.ok === false && rDoi.error.includes(DS_FILE(ud)) && await w.evaluate(() => !!document.getElementById('side')), JSON.stringify(rDoi).slice(0, 300));
  await w.waitForTimeout(2500);
  ok('đổi công ty bị từ chối sau khi hỏi lưu: tự lưu bản nháp tạm bật lại (bản tạm được ghi lại)', await w.evaluate(k => !!localStorage.getItem(k) && window.__stDirty().length > 0, KHOA_B));
  ok('companies.json đọc lỗi: không bị ghi đè', fs.statSync(DS_FILE(ud)).isDirectory() && fs.readFileSync(DS_FILE(ud) + '.that', 'utf8') === dsGoc);
  await app.close();

  // ---- I1: khởi động khi companies.json đọc lỗi: không rơi về màn kích hoạt; chọn Thoát (HAKQN_DS_LOI=thoat) → mã thoát 3 ----
  const r1 = spawnSync(require('electron'), [root, '--no-sandbox'], {env: {...ENV(ud), HAKQN_DS_LOI: 'thoat'}, timeout: 60000, encoding: 'utf8'});
  ok('khởi động khi companies.json đọc lỗi: hỏi Thử lại/Thoát, Thoát → thoát mã 3 (không mở màn kích hoạt)', r1.status === 3, 'status=' + r1.status + ' ' + String(r1.stderr || '').slice(-300));
  ok('khởi động lỗi đọc: danh sách và giấy phép giữ nguyên', fs.statSync(DS_FILE(ud)).isDirectory() && fs.existsSync(path.join(ud, 'license-4001234567.haklic')) && fs.existsSync(path.join(ud, 'license-0309999999.haklic')));
  fs.rmdirSync(DS_FILE(ud)); fs.renameSync(DS_FILE(ud) + '.that', DS_FILE(ud));

  // ---- I2 (chọn cơ sở dữ liệu khác): sang thư mục dữ liệu của công ty khác trong danh sách → từ chối trước khi đổi gì ----
  app = await launch(ud, {HAKQN_PICK_DIR: A_DIR}); w = boc(await app.firstWindow()); w.on('pageerror', e => errs.push(e.message));
  await manChon(w);
  await w.click('#dsCongTy .muc[data-mst="0309999999"]'); await w.click('#moBtn'); await loginCompany(w,false);
  const stTruoc2 = fs.readFileSync(path.join(ud, 'settings.json'), 'utf8'), dsTruoc2 = fs.readFileSync(DS_FILE(ud), 'utf8');
  const rPick = await w.evaluate(() => window.hak.data.pickOther());
  ok('Chọn cơ sở dữ liệu khác (công ty B đang dùng) sang thư mục dữ liệu của A: từ chối, nêu công ty A', rPick.ok === false && rPick.code === 'TRUNG_THU_MUC' && rPick.error.includes(CT1.TenCty), JSON.stringify(rPick).slice(0, 300));
  ok('từ chối: settings.json và companies.json không đổi', fs.readFileSync(path.join(ud, 'settings.json'), 'utf8') === stTruoc2 && fs.readFileSync(DS_FILE(ud), 'utf8') === dsTruoc2);
  await app.close();

  // ---- I5: companies.json hỏng → dựng lại từ license-<MST>.haklic ----
  fs.writeFileSync(DS_FILE(ud), '{"v":1,"items":[{"mst":');
  app = await launch(ud, {HAKQN_PICK_DIR: A_DIR}); w = boc(await app.firstWindow()); w.on('pageerror', e => errs.push(e.message));
  await manChon(w);
  ds = docDs(ud);
  const a = ds && ds.items.find(x => x.mst === '4001234567'), b = ds && ds.items.find(x => x.mst === '0309999999');
  ok('companies.json hỏng: giữ bản .bad, dựng lại 2 công ty từ file giấy phép', fs.readFileSync(DS_FILE(ud) + '.bad', 'utf8') === '{"v":1,"items":[{"mst":' && ds.items.length === 2 && !!a && !!b && a.ten === CT1.TenCty && b.ten === CT2.TenCty, JSON.stringify(ds));
  ok('dựng lại: B (dữ liệu theo settings.json đúng MST) có thư mục và đang dùng; A chưa rõ thư mục (không đoán)', b.dataDir === B_DIR && ds.active === '0309999999' && a.chuaRoThuMuc === true && b.caiDat.backupDirSql === RIENG, JSON.stringify(ds));
  const dongA = await w.innerText('#dsCongTy .muc[data-mst="4001234567"]');
  ok('màn chọn công ty: dòng A báo chưa rõ thư mục, có nút Đổi thư mục', /Chưa rõ thư mục/.test(dongA) && !!(await w.$('#dsCongTy .muc[data-mst="4001234567"] button.doiThuMuc')), dongA);
  const rChua = await w.evaluate(() => window.hak.congTy.chon('4001234567'));
  ok('mở A khi chưa rõ thư mục: từ chối, hướng dẫn Đổi thư mục; settings không đổi', rChua.ok === false && rChua.code === 'CHUA_RO_THU_MUC' && /Đổi thư mục/.test(rChua.error) && caiDat(ud).dataDir === B_DIR, JSON.stringify(rChua).slice(0, 300));
  ok('Chưa xác thực Install Admin: không đổi thư mục được', !(await w.evaluate(()=>window.hak.congTy.doiThuMuc('4001234567'))).ok);
  await loginInstall(w);
  const rDoiTm = await w.evaluate(() => window.hak.congTy.doiThuMuc('4001234567'));
  ds = docDs(ud);
  ok('Đổi thư mục cho A: danh sách ghi thư mục, bỏ cờ chưa rõ', rDoiTm.ok === true && ds.items.find(x => x.mst === '4001234567').dataDir === A_DIR && !ds.items.find(x => x.mst === '4001234567').chuaRoThuMuc, JSON.stringify(ds));
  await w.evaluate(() => window.hak.congTy.chon('4001234567')); await loginCompany(w,false);
  ok('sau Đổi thư mục: mở được A với thư mục D1/4001234567', (await w.evaluate(() => window.hak.settings.get())).settings.dataDir === A_DIR && docDs(ud).active === '4001234567');
  await app.close();

  // ---- I2 (dùng vị trí mặc định): máy một công ty, thư mục dữ liệu trên ổ đã rút → Dùng vị trí mặc định → companies.json ghi thư mục mặc định ('') ----
  const ud2 = path.join(base, 'ud2'), USB = path.join(base, 'usb'), C_DIR = path.join(USB, '4001234567');
  fs.mkdirSync(USB, {recursive: true});
  app = await launch(ud2, {HAKQN_PICK_DIR: USB}); w = boc(await app.firstWindow()); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode'); await taoCongTy(w, CT1, C_DIR);
  await app.close();
  ok('chuẩn bị: một công ty, dữ liệu trên ổ USB', docDs(ud2).items[0].dataDir === C_DIR);
  fs.renameSync(USB, USB + '-rut');
  app = await launch(ud2, {HAKQN_CONFIRM_DEFAULT: '1'}); w = boc(await app.firstWindow()); w.on('pageerror', e => errs.push(e.message));
  await manChon(w);
  const beforeMissing=fs.readFileSync(DS_FILE(ud2),'utf8');
  const st0=await w.evaluate(()=>window.hak.congTy.chon('4001234567'));
  ok('Ổ dữ liệu đã rút: Launcher từ chối mở, không tự tạo SQLite trống',!st0.ok && st0.code==='THIEU_THU_MUC' && !fs.existsSync(C_DIR),JSON.stringify(st0));
  const rDef=await w.evaluate(()=>window.hak.data.useDefault());
  ok('Không thể dùng vị trí mặc định để bỏ qua Launcher và xác thực',!rDef.ok && !fs.existsSync(path.join(ud2,'hakqn.sqlite')),JSON.stringify(rDef));
  ok('Ổ dữ liệu đã rút: settings và danh sách giữ đường dẫn cũ',caiDat(ud2).dataDir===C_DIR && fs.readFileSync(DS_FILE(ud2),'utf8')===beforeMissing);
  await app.close();

  ok('không có lỗi script trên màn hình', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
