'use strict';
/* Nhiều công ty trên một máy, trong app thật (Electron, mã nguồn): nhập giấy phép của công ty chưa có trong danh sách → khung "Tạo dữ liệu cho công ty này"
 * (tên + MST theo giấy phép, thư mục lưu, Chọn thư mục / Tạo dữ liệu / Hủy); tạo dữ liệu mới ở <thư mục>/<MST>, thêm vào companies.json, giấy phép lưu
 * license-<MST>.haklic. Thư mục đã có dữ liệu của công ty khác / đã thuộc công ty khác trong danh sách: từ chối, không đổi danh sách.
 * Máy đã có danh sách: giấy phép công ty khác KHÔNG ghi đè file giấy phép của công ty đang dùng; giấy phép cùng MST thay giấy phép của mục đó và mở như cũ.
 * Setup truyền --hakqn-data-dir=<thư mục>: dùng thư mục đó, không hỏi. Setup "Cài mới" trên máy có dữ liệu công ty khác: thêm công ty mới, không gắn dữ liệu cũ sang.
 * Màn chọn công ty (≥2 công ty) và Tệp → Đổi công ty…: Thêm công ty, chọn lại, lô chưa lưu được lưu trước khi đổi, thư mục thiếu không đổi công ty đang dùng,
 * thư mục sao lưu riêng theo công ty; file giấy phép chưa kịp đổi tên (license.haklic) vẫn dùng được.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo; HAKQN_PICK_DIR thay hộp thoại chọn thư mục. Chạy: xvfb-run -a node scripts/e2e-nhieu-cong-ty.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const CT = require('../src/congtygp');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-nct-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
const CT2 = {TenCty: 'CÔNG TY TNHH LÂM SẢN ĐÀ NẴNG', DiaChi: 'Đà Nẵng', MST: '0309999999', SDT: ''};
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const launch = (ud, args = [], e = {}) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox', ...args],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_RELAUNCH: 'manual', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, ...e}});
const layMa = async w => { await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000}); return w.inputValue('#requestCode'); };
const guiGiayPhep = async (w, cfg) => {
  const wire = await layMa(w);
  await w.fill('#replyCode', maPhanHoi(wire, KHOA));
  await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFileGoc(wire, KHOA, {config: cfg})});
  await w.click('#activateBtn');
};
const docDs = ud => { try { return JSON.parse(fs.readFileSync(path.join(ud, 'companies.json'), 'utf8')); } catch (e) { return null; } };
const khung = async w => { await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000}); return w.innerText('#taoPanel'); };
const phanHoiTao = async w => { await w.waitForFunction(() => (document.getElementById('taoFeedback').textContent || '').trim() && !document.getElementById('taoBtn').disabled, null, {timeout: 20000}); return w.innerText('#taoFeedback'); };
const clickQuit = async (app, w, selector) => {
  const p = app.process();
  await w.locator(selector).waitFor({state: 'visible'});
  let timer, onExit;
  const exited = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(Error('Quit button did not exit Electron')), 15000);
    onExit = resolve;
    p.once('exit', onExit);
  });
  try {
    // Electron may close the page before Playwright acknowledges the click.
    const clicked = w.click(selector, {timeout: 12000}).catch(error => {
      if (!w.isClosed() || !/Target page, context or browser has been closed/.test(error.message)) throw error;
    });
    return await Promise.all([clicked, exited]).then(([, code]) => code);
  } finally {
    clearTimeout(timer);
    p.off('exit', onExit);
  }
};

const admin = {user:'company-test-admin',password:'Company-Test-2026!',confirm:'Company-Test-2026!'};
const install = {user:'install-test-admin',password:'Install-Test-2026!',confirm:'Install-Test-2026!'};
const loginCompany = async (w, setup) => {
  await w.waitForSelector('#accountForm:visible',{timeout:30000});
  ok('Chưa xác thực tài khoản: không đọc được hồ sơ',!(await w.evaluate(()=>window.hak.owners.list())).ok);
  if (setup) {
    await w.click('[data-mode-choice="single"]');
    const cardMode = await w.inputValue('#accountMode'), cardPressed = await w.getAttribute('[data-mode-choice="single"]', 'aria-pressed');
    await w.selectOption('#accountMode', 'account');
    const selectPressed = await w.getAttribute('[data-mode-choice="account"]', 'aria-pressed');
    ok('Chọn chế độ qua thẻ và select #accountMode đồng bộ hai chiều', cardMode === 'single' && cardPressed === 'true' && selectPressed === 'true');
  }
  await w.fill('#accountUser',admin.user);
  await w.fill('#accountPassword',admin.password);
  if(setup) await w.fill('#accountConfirm',admin.confirm);
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side',{timeout:30000});
};
const chooseCompany = async (w,mst) => {
  await w.waitForSelector('#dsCongTy .muc[data-mst="'+mst+'"]',{timeout:30000});
  await w.click('#dsCongTy .muc[data-mst="'+mst+'"]');
  await w.click('#moBtn');
  await loginCompany(w,false);
};
const loginInstall = async w => {
  const result=await w.evaluate(x=>window.hak.installAdmin.login(x),install);
  if(!result.ok) throw Error('Install Admin: '+JSON.stringify(result));
  await w.reload();
  await w.waitForSelector('#dsCongTy .muc',{timeout:30000});
  await w.waitForSelector('#themBtn:not([disabled])',{timeout:30000});
};
(async () => {
  const errs = [];
  // Nút thoát được dùng ở màn kích hoạt và khung giấy phép chờ; khung phải xóa GP_TAM.
  {
    const quitActivationDir = path.join(base, 'quit-activation');
    let quitApp = await launch(quitActivationDir), quitWindow = await quitApp.firstWindow();
    await quitWindow.waitForSelector('#requestCode');
    ok('Thoát ở màn kích hoạt kết thúc tiến trình an toàn', await clickQuit(quitApp, quitWindow, '#quitBtn') === 0);
    const quitPendingDir = path.join(base, 'quit-pending');
    quitApp = await launch(quitPendingDir); quitWindow = await quitApp.firstWindow();
    await quitWindow.waitForSelector('#requestCode'); await guiGiayPhep(quitWindow, CT1); await khung(quitWindow);
    const gpTam = path.join(quitPendingDir, 'license-moi.haklic');
    ok('giấy phép đang chờ đã có file tạm trước khi thoát', fs.existsSync(gpTam));
    ok('Thoát ở khung Tạo dữ liệu kết thúc tiến trình và xóa GP_TAM', await clickQuit(quitApp, quitWindow, '#quitBtn') === 0 && !fs.existsSync(gpTam));
  }
  // ---- 1. máy trống: giấy phép công ty 4001234567 → khung "Tạo dữ liệu", chọn D1 → D1/4001234567/hakqn.sqlite ----
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1');
  fs.mkdirSync(D1, {recursive: true});
  let app = await launch(ud, [], {HAKQN_PICK_DIR: D1, HAKQN_PICK_DELAY_MS: '150'}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode');
  await guiGiayPhep(w, CT1);
  const k1 = await khung(w);
  ok('máy trống: hiện khung "Tạo dữ liệu cho công ty này" với tên và MST theo giấy phép', /Tạo dữ liệu cho công ty này/.test(k1) && k1.includes(CT1.TenCty) && k1.includes('4001234567'), k1.slice(0, 300));
  ok('khung tạo dữ liệu: có nút Chọn thư mục, Tạo dữ liệu, Hủy; form kích hoạt ẩn', !!(await w.$('#chonThuMucBtn:visible')) && !!(await w.$('#taoBtn:visible')) && !!(await w.$('#huyTaoBtn:visible')) && !(await w.$('#activateForm:visible')));
  ok('chưa bấm Tạo dữ liệu: chưa vào app, chưa có companies.json, chưa có file giấy phép theo MST', (await w.$('#side')) === null && !fs.existsSync(path.join(ud, 'companies.json')) && !fs.existsSync(path.join(ud, 'license-4001234567.haklic')));
  ok('kênh làm việc vẫn bị chặn khi đang ở khung tạo dữ liệu', (await w.evaluate(() => window.hak.owners.list())).code === 'LICENSE_REQUIRED');
  const pickRace = await w.evaluate(() => Promise.all([window.hak.congTy.thuMucMoi(), window.hak.congTy.thuMucMoi()]));
  ok('gửi đồng thời hai yêu cầu chọn thư mục chỉ mở một hộp thoại; lần hai báo đang bận', pickRace.filter(x => x?.ok).length === 1 && pickRace.filter(x => x?.code === 'DANG_BAN').length === 1, JSON.stringify(pickRace));
  await w.click('#chonThuMucBtn');
  await w.waitForFunction(d => document.getElementById('taoThuMuc').textContent.includes(d), path.join(D1, '4001234567'), {timeout: 10000});
  ok('chọn thư mục D1: hiện đường dẫn dữ liệu D1/4001234567', (await w.innerText('#taoThuMuc')).includes(path.join(D1, '4001234567')));
  await w.click('#taoBtn');
  await loginCompany(w,true);
  const createdInstall=await w.evaluate(x=>window.hak.installAdmin.create(x),install);
  ok('Thiết lập quản trị bản cài độc lập',createdInstall.ok,JSON.stringify(createdInstall));
  ok('bấm Tạo dữ liệu: vào giao diện làm việc', true);
  await app.close();
  let ds = docDs(ud);
  ok('đã tạo D1/4001234567/hakqn.sqlite gắn MST của giấy phép', fs.existsSync(path.join(D1, '4001234567', 'hakqn.sqlite')) && CT.docDuLieu(path.join(D1, '4001234567', 'hakqn.sqlite')).marker === '4001234567');
  ok('companies.json có 1 mục đúng MST, tên, thư mục, đang dùng', !!ds && ds.items.length === 1 && ds.active === '4001234567' && ds.items[0].ten === CT1.TenCty && ds.items[0].dataDir === path.join(D1, '4001234567') && ds.items[0].licenseFile === 'license-4001234567.haklic', JSON.stringify(ds));
  ok('giấy phép lưu ở license-4001234567.haklic, không còn file tạm, không tạo license.haklic', fs.existsSync(path.join(ud, 'license-4001234567.haklic')) && !fs.existsSync(path.join(ud, 'license.haklic')) && !fs.readdirSync(ud).some(n => /moi\.haklic|\.tmp$/.test(n)), fs.readdirSync(ud).join(','));
  ok('settings.json trỏ thư mục dữ liệu của công ty mới; không tạo dữ liệu ở thư mục mặc định', JSON.parse(fs.readFileSync(path.join(ud, 'settings.json'), 'utf8')).dataDir === path.join(D1, '4001234567') && !fs.existsSync(path.join(ud, 'hakqn.sqlite')));
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#dsCongTy .muc[data-mst="4001234567"]',{timeout:30000});
  ok('Thoát ở màn chọn công ty kết thúc tiến trình an toàn', await clickQuit(app, w, '#thoatBtn') === 0);
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await chooseCompany(w,'4001234567');
  ok('mở lại: chọn công ty vừa tạo và đăng nhập', (await w.$('#requestCode')) === null);
  await app.close();

  // ---- 3. lệch công ty: thư mục D1/4001234567 đã có dữ liệu MST 4001234567, tạo cho MST 0309999999 → từ chối ----
  const ud2 = path.join(base, 'ud2');
  app = await launch(ud2, [], {HAKQN_PICK_DIR: path.join(D1, '4001234567')}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2); await khung(w);
  await w.click('#chonThuMucBtn');
  await w.waitForFunction(d => document.getElementById('taoThuMuc').textContent.includes(d), path.join(D1, '4001234567'), {timeout: 10000});
  ok('thư mục đã có dữ liệu: hiện đúng thư mục đó (không tạo thư mục con lồng)', !(await w.innerText('#taoThuMuc')).includes('0309999999'), await w.innerText('#taoThuMuc'));
  await w.click('#taoBtn');
  const fb3 = await phanHoiTao(w);
  ok('thư mục đã có dữ liệu công ty khác: từ chối, nêu tên công ty đang có và đường dẫn', (await w.$('#side')) === null && fb3.includes(CT1.TenCty) && fb3.includes(path.join(D1, '4001234567')), fb3.slice(0, 300));
  ok('từ chối: không tạo companies.json, không có giấy phép theo MST, dữ liệu công ty kia giữ nguyên', !fs.existsSync(path.join(ud2, 'companies.json')) && !fs.existsSync(path.join(ud2, 'license-0309999999.haklic')) && CT.docDuLieu(path.join(D1, '4001234567', 'hakqn.sqlite')).marker === '4001234567', fs.readdirSync(ud2).join(','));
  await w.click('#huyTaoBtn');
  await w.waitForSelector('#activateForm:visible', {timeout: 10000});
  ok('Hủy: quay lại màn kích hoạt, có mã yêu cầu mới; không lưu giấy phép nào', /^HAK4\./.test(await layMa(w)) && !fs.readdirSync(ud2).some(n => /\.haklic$/.test(n)), fs.readdirSync(ud2).join(','));
  await app.close();

  // ---- 4. máy đã có danh sách, giấy phép công ty đang dùng mất: giấy phép MST khác không ghi đè file của công ty đang dùng ----
  fs.rmSync(path.join(ud, 'license-4001234567.haklic'));
  const dsTruoc = fs.readFileSync(path.join(ud, 'companies.json'), 'utf8');
  app = await launch(ud, [], {HAKQN_PICK_DIR: path.join(D1, '4001234567')}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#dsCongTy .muc[data-mst="4001234567"]',{timeout:30000});
  ok('Chưa xác thực Install Admin: không thêm được công ty',!(await w.evaluate(()=>window.hak.congTy.them())).ok);
  await loginInstall(w);
  await w.click('#themBtn'); await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2);
  const k4 = await khung(w);
  ok('có danh sách, giấy phép công ty chưa có: hiện khung tạo dữ liệu cho công ty đó', k4.includes(CT2.TenCty) && k4.includes('0309999999'), k4.slice(0, 200));
  ok('không ghi giấy phép công ty khác vào file license-4001234567.haklic', !fs.existsSync(path.join(ud, 'license-4001234567.haklic')), fs.readdirSync(ud).join(','));
  await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn');
  const fb4 = await phanHoiTao(w);
  ok('thư mục đã thuộc công ty khác trong danh sách: từ chối, nêu công ty', fb4.includes(CT1.TenCty), fb4.slice(0, 300));
  ok('từ chối: companies.json không đổi', fs.readFileSync(path.join(ud, 'companies.json'), 'utf8') === dsTruoc);
  await w.click('#huyTaoBtn'); await w.waitForSelector('#dsCongTy .muc',{timeout:30000});
  await w.click('#themBtn'); await w.waitForSelector('#requestCode');
  await guiGiayPhep(w,CT1);
  await w.waitForFunction(()=>/gia hạn giấy phép/i.test(document.getElementById('feedback').textContent),null,{timeout:20000});
  ok('Kích hoạt trùng MST bị từ chối, hướng dẫn gia hạn', !fs.existsSync(path.join(ud,'license-4001234567.haklic')));
  await w.click('#veDsBtn'); await w.waitForSelector('#dsCongTy .muc',{timeout:30000});
  const req=await w.evaluate(()=>window.hak.renewal.request('4001234567'));
  if(!req.ok||!req.wire) throw Error(JSON.stringify(req));
  const renewed=await w.evaluate(({reply,file})=>window.hak.renewal.submit(reply,new Uint8Array(file)),{reply:maPhanHoi(req.wire,KHOA),file:[...taoFileGoc(req.wire,KHOA,{config:CT1})]});
  ok('Gia hạn đúng MST khôi phục giấy phép đã mất',renewed.ok,JSON.stringify(renewed));
  await w.reload(); await chooseCompany(w,'4001234567');
  await app.close();
  ds = docDs(ud);
  ok('giấy phép lưu lại ở license-4001234567.haklic; danh sách vẫn 1 mục, không còn file tạm', fs.existsSync(path.join(ud, 'license-4001234567.haklic')) && ds.items.length === 1 && ds.active === '4001234567' && !fs.readdirSync(ud).some(n => /moi\.haklic/.test(n)), fs.readdirSync(ud).join(','));

  // ---- 2. Màn chọn công ty và Đổi công ty (Tệp → Đổi công ty…): thêm công ty B ở D2, chọn lại A, lô chưa lưu, thư mục thiếu, thư mục sao lưu riêng ----
  const D2 = path.join(base, 'D2'), BKA = path.join(base, 'bk-A'), A_DIR = path.join(D1, '4001234567'), B_DIR = path.join(D2, '0309999999');
  fs.mkdirSync(D2, {recursive: true}); fs.mkdirSync(BKA, {recursive: true});
  const boc = require('./_hd30').boc;
  const src = fs.readFileSync(path.join(__dirname, 'e2e-inan2.js'), 'utf8');
  const {lot, seed} = new Function(src.slice(src.indexOf('const nv ='), src.indexOf('const plain =')) + '; return {lot, seed};')();
  const draft = async (w, ten, cccd) => {
    await w.click('[data-open=own1]'); await w.click('[data-tab=rung]'); await w.click('[data-forest=fa]'); await w.click('[data-ftab=nc]'); await w.click('[data-act=stAdd][data-kind=nc]'); await w.waitForSelector('#stForm');
    const set = async (k, v) => { const sel = await w.$('#stForm select[name=' + k + ']'); if (sel) await w.selectOption('#stForm select[name=' + k + ']', v); else if (await w.$('#stForm input[type=radio][name=' + k + ']')) await w.check('#stForm input[type=radio][name=' + k + '][value="' + v + '"]'); else await w.fill('#stForm input[name=' + k + ']', v); };
    for (const [k, v] of Object.entries({vaiTro: 'Công nhân', danhXung: 'Ông', ten, ngaySinh: '01/01/1990', cccd, ngayCap: '01/01/2021', noiCap: 'CA', diaChi: 'Đà Nẵng', chucDanh: 'Công nhân khai thác'})) await set(k, v);
    await w.click('#stForm [type=submit]'); await w.waitForSelector('#stDirty');
  };
  const tenNc = async w => { const db = (await w.evaluate(() => window.hak.loadSync())).db; const o = db && db.rs && db.rs.own1; return o && o.forests.fa ? o.forests.fa.nc.map(r => r.ten) : []; };
  const doiCongTyMenu = a => a.evaluate(({Menu}) => { const m = Menu.getApplicationMenu().getMenuItemById('doiCongTy'); m.click(); return m.label; });
  const manChon = async w => { await w.waitForSelector('#dsCongTy .muc', {timeout: 30000}); await w.waitForFunction(() => !document.querySelector('#dsCongTy').dataset.dangTai, null, {timeout: 30000}); };
  const restartLauncher = async (oldApp, trigger) => {
    const p=oldApp.process();
    const exited=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Old Electron process did not exit')),30000);
      const done=code=>{clearTimeout(timer);resolve(code);};
      if(p.exitCode!==null) done(p.exitCode);
      else p.once('exit',done);
    });
    await trigger();
    const code=await exited;
    ok('Tiến trình Electron cũ thoát an toàn',code===0,String(code));
    app=await launch(ud,[],{HAKQN_PICK_DIR:D2});
    w=boc(await app.firstWindow());
    w.on('pageerror',e=>errs.push(e.message));
    w.on('dialog',d=>d.accept());
    await manChon(w);
    ok('Tiến trình mới có PID khác và không đọc được hồ sơ cũ',app.process().pid!==p.pid && !(await w.evaluate(()=>window.hak.owners.list())).ok);
  };
  const caiDat = ud => JSON.parse(fs.readFileSync(path.join(ud, 'settings.json'), 'utf8'));
  app = await launch(ud, [], {HAKQN_PICK_DIR: D2}); w = boc(await app.firstWindow()); w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept());
  await manChon(w);
  ok('một công ty vẫn qua Launcher',await w.evaluate(()=>document.querySelectorAll('#dsCongTy .muc').length)===1);
  await chooseCompany(w,'4001234567');
  await w.evaluate(d => window.hak.save(d), seed([lot('fa', 'R-A', {exp: {}, pc: []})])); await w.reload(); await w.waitForSelector('#side');
  await app.evaluate((x, d) => { process.env.HAKQN_PICK_DIR = d; }, BKA);
  const sb = await w.evaluate(() => window.hak.settings.setBackup(false));
  await app.evaluate((x, d) => { process.env.HAKQN_PICK_DIR = d; }, D2);
  ok('công ty A: đặt thư mục sao lưu SQLite riêng', !!sb && sb.ok && caiDat(ud).backupDirSql === BKA, JSON.stringify(sb).slice(0, 200));
  await draft(w, 'NGUYỄN ĐỔI CÔNG TY', '049090000041');
  await app.evaluate(() => { process.env.HAKQN_CLOSE = 'save'; });
  let nhan;
  await restartLauncher(app,async()=>{nhan=await doiCongTyMenu(app);});
  ok('menu Tệp có mục "Đổi công ty…"', nhan === 'Đổi công ty…', nhan);
  await app.evaluate(() => { process.env.HAKQN_CLOSE = 'discard'; });
  ok('Đổi công ty khi có lô chưa lưu (Lưu): mở màn chọn công ty với 1 dòng công ty A', await w.evaluate(() => document.querySelectorAll('#dsCongTy .muc').length) === 1 && (await w.innerText('#dsCongTy')).includes(CT1.TenCty), await w.innerText('#dsCongTy'));
  const dsKenh = await w.evaluate(() => window.hak.congTy.ds());
  ok('congty:ds: trả tên/MST/thư mục/tình trạng, không trả dữ liệu hồ sơ', dsKenh.ok && dsKenh.items.length === 1 && dsKenh.items[0].thuMuc === 'ok' && dsKenh.items[0].giayPhep === 'ok' && !JSON.stringify(dsKenh).includes('own1') && !('rs' in dsKenh), JSON.stringify(dsKenh).slice(0, 300));
  ok('ở màn chọn công ty: kênh hồ sơ không trả dữ liệu (đã đóng dữ liệu công ty A)', (await w.evaluate(() => window.hak.owners.list())).ok === false);
  ok('đổi công ty: thư mục sao lưu của A được lưu vào mục A trong companies.json', docDs(ud).items[0].caiDat.backupDirSql === BKA, JSON.stringify(docDs(ud)));
  // Thêm công ty → màn kích hoạt → quay lại danh sách: không đổi gì
  await loginInstall(w);
  await w.click('#themBtn'); await w.waitForSelector('#requestCode'); await layMa(w);
  ok('Thêm công ty: mở màn kích hoạt, có nút quay lại danh sách công ty', await w.isVisible('#veDsBtn'));
  await w.click('#veDsBtn'); await manChon(w);
  ok('quay lại từ màn kích hoạt: về màn chọn công ty, danh sách và giấy phép A giữ nguyên', await w.evaluate(() => document.querySelectorAll('#dsCongTy .muc').length) === 1 && docDs(ud).items.length === 1 && fs.existsSync(path.join(ud, 'license-4001234567.haklic')) && (await w.evaluate(() => window.hak.congTy.ds())).items[0].giayPhep === 'ok');
  // Thêm công ty → nhập giấy phép B → khung tạo dữ liệu → Hủy: về màn chọn công ty, không lưu gì
  await w.click('#themBtn'); await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2); await khung(w);
  await w.click('#huyTaoBtn'); await manChon(w);
  ok('Hủy ở khung tạo dữ liệu (từ Thêm công ty): về màn chọn công ty, không lưu giấy phép B, danh sách 1 mục', docDs(ud).items.length === 1 && !fs.existsSync(path.join(ud, 'license-0309999999.haklic')) && !fs.readdirSync(ud).some(n => /moi\.haklic/.test(n)), fs.readdirSync(ud).join(','));
  // (a) Thêm công ty B ở D2
  await w.click('#themBtn'); await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2); await khung(w);
  await w.click('#chonThuMucBtn');
  await w.waitForFunction(d => document.getElementById('taoThuMuc').textContent.includes(d), B_DIR, {timeout: 10000});
  await w.click('#taoBtn'); await loginCompany(w,true);
  ds = docDs(ud);
  ok('(a) Thêm công ty B ở D2: companies.json có 2 mục, B đang dùng, dữ liệu ở D2/0309999999', ds.items.length === 2 && ds.active === '0309999999' && ds.items.some(x => x.mst === '0309999999' && x.dataDir === B_DIR) && fs.existsSync(path.join(B_DIR, 'hakqn.sqlite')), JSON.stringify(ds));
  ok('(c) lô của A không có trong dữ liệu công ty B', !(await tenNc(w)).includes('NGUYỄN ĐỔI CÔNG TY') && !(await w.evaluate(() => window.hak.loadSync().db.rs.own1)), JSON.stringify(await tenNc(w)));
  const sB = await w.evaluate(() => window.hak.settings.get());
  ok('công ty B: thư mục dữ liệu là D2/0309999999', sB.ok && sB.settings.dataDir === B_DIR, sB.settings && sB.settings.dataDir);
  ok('(e) mở B: settings.json không còn thư mục sao lưu riêng của A', caiDat(ud).backupDirSql !== BKA && caiDat(ud).backupDirJson !== BKA && sB.settings.backupDir !== BKA, JSON.stringify(caiDat(ud)));
  await app.close();
  // (b) khởi động lại: màn chọn công ty, 2 dòng, B (dùng lần trước) chọn sẵn; chọn A
  app = await launch(ud); w = boc(await app.firstWindow()); w.on('pageerror', e => errs.push(e.message));
  await manChon(w);
  const soDong = await w.evaluate(() => document.querySelectorAll('#dsCongTy .muc').length);
  ok('(b) khởi động với 2 công ty: màn chọn công ty có 2 dòng (tên, MST, thư mục)', soDong === 2 && (await w.innerText('#dsCongTy')).includes(CT1.TenCty) && (await w.innerText('#dsCongTy')).includes(CT2.TenCty) && (await w.innerText('#dsCongTy')).includes(A_DIR) && (await w.innerText('#dsCongTy')).includes(B_DIR), await w.innerText('#dsCongTy'));
  ok('(b) công ty dùng lần trước (B) được chọn sẵn', (await w.evaluate(() => { const r = document.querySelector('#dsCongTy input[type=radio]:checked'); return r ? r.value : ''; })) === '0309999999');
  ok('ở màn chọn công ty: kênh hồ sơ bị chặn', (await w.evaluate(() => window.hak.owners.list())).ok === false);
  await w.click('#dsCongTy .muc[data-mst="4001234567"]'); await w.click('#moBtn');
  await loginCompany(w,false);
  const sA = await w.evaluate(() => window.hak.settings.get());
  ok('(b) chọn A: hồ sơ mở với thư mục dữ liệu D1/4001234567', sA.ok && sA.settings.dataDir === A_DIR && docDs(ud).active === '4001234567', sA.settings && sA.settings.dataDir);
  ok('(c) lô chưa lưu của A đã được lưu vào D1 khi đổi công ty', (await tenNc(w)).includes('NGUYỄN ĐỔI CÔNG TY'), JSON.stringify(await tenNc(w)));
  ok('(e) mở lại A: thư mục sao lưu riêng của A được dùng lại', caiDat(ud).backupDirSql === BKA, JSON.stringify(caiDat(ud)));
  // kênh congty:doi (nút "Đổi công ty…" ở Cài đặt gọi kênh này, cùng luồng với menu): Quay lại chỉnh sửa → ở lại công ty A với lô chưa lưu
  await draft(w, 'LÊ QUAY LẠI', '049090000042');
  await app.evaluate(() => { process.env.HAKQN_CLOSE = 'back'; });
  const rBack = await w.evaluate(() => window.hak.congTy.doi());
  ok('Đổi công ty + Quay lại chỉnh sửa: vẫn ở công ty A, lô chưa lưu còn', rBack.ok === false && rBack.canceled === true && await w.evaluate(() => !!document.getElementById('side') && !document.getElementById('dsCongTy') && (window.__stDirty ? window.__stDirty().length : 0) > 0) && docDs(ud).active === '4001234567', JSON.stringify(rBack));
  await app.evaluate(() => { process.env.HAKQN_CLOSE = 'discard'; });
  // TC-43: tác vụ (tự sao lưu) treo quá thời gian chờ khi đổi công ty → KHÔNG báo thành công, KHÔNG ép thoát, vẫn ở công ty A và dùng tiếp được
  {
    const dsTruoc = fs.readFileSync(path.join(ud, 'companies.json'), 'utf8');
    await app.evaluate(() => { process.env.HAKQN_TEST_AUTOBK_HANG_MS = '6000'; process.env.HAKQN_TEST_DOI_CHO_MS = '1500'; });
    const t0 = Date.now(), rTreo = await w.evaluate(() => window.hak.congTy.doi()), ms = Date.now() - t0;
    await app.evaluate(() => { delete process.env.HAKQN_TEST_AUTOBK_HANG_MS; delete process.env.HAKQN_TEST_DOI_CHO_MS; });
    ok('TC-43: tác vụ treo quá thời gian chờ → đổi công ty trả DANG_BAN, không báo thành công (' + ms + ' ms)', rTreo.ok === false && rTreo.code === 'DANG_BAN' && ms >= 1400 && ms < 6000, JSON.stringify(rTreo));
    await sleep(500);
    ok('TC-43: tiến trình không bị ép thoát, cửa sổ vẫn ở hồ sơ công ty A', app.process().exitCode === null && await w.evaluate(() => !!document.getElementById('side') && !document.getElementById('dsCongTy')));
    ok('TC-43: dữ liệu công ty A vẫn mở và đọc được, companies.json không đổi', (await w.evaluate(() => window.hak.owners.list())).ok === true && fs.readFileSync(path.join(ud, 'companies.json'), 'utf8') === dsTruoc);
    // lần đổi kế tiếp (ngay dưới, thời gian chờ thật 30 giây): CHỜ tác vụ còn treo xong rồi mới đóng dữ liệu, sau đó đổi thành công và tiến trình cũ thoát mã 0
  }
  await restartLauncher(app,()=>doiCongTyMenu(app));
  await w.click('#dsCongTy .muc[data-mst="4001234567"] .ten'); await w.click('#moBtn'); await loginCompany(w,false);
  ok('Bỏ thay đổi khi đổi công ty: lô chưa lưu không được ghi', !(await tenNc(w)).includes('LÊ QUAY LẠI'));
  await w.click('#navSet'); await w.waitForSelector('#doiCongTyBtn', {timeout: 20000});
  ok('Cài đặt hệ thống có nút "Đổi công ty…"', /Đổi công ty/.test(await w.innerText('#doiCongTyBtn')));
  await restartLauncher(app,()=>w.click('#doiCongTyBtn'));
  ok('nút Đổi công ty ở Cài đặt: mở màn chọn công ty (2 dòng), active vẫn A', await w.evaluate(() => document.querySelectorAll('#dsCongTy .muc').length) === 2 && docDs(ud).active === '4001234567');
  await app.close();
  // (d)/(f) thư mục D2 bị đổi tên: màn chọn báo thiếu thư mục; chọn B báo lỗi, active vẫn A, không tạo gì
  fs.renameSync(D2, D2 + '-doiten');
  app = await launch(ud); w = boc(await app.firstWindow()); w.on('pageerror', e => errs.push(e.message));
  await manChon(w);
  const dongB = await w.innerText('#dsCongTy .muc[data-mst="0309999999"]');
  ok('(d) thư mục D2 đổi tên: dòng B báo "không thấy thư mục"', /không thấy thư mục/i.test(dongB), dongB);
  ok('(d) dòng A vẫn ổn', /ổn/i.test(await w.innerText('#dsCongTy .muc[data-mst="4001234567"]')), await w.innerText('#dsCongTy .muc[data-mst="4001234567"]'));
  const dsTruocChon = fs.readFileSync(path.join(ud, 'companies.json'), 'utf8'), stTruocChon = fs.readFileSync(path.join(ud, 'settings.json'), 'utf8');
  await w.click('#dsCongTy .muc[data-mst="0309999999"]'); await w.click('#moBtn');
  await w.waitForFunction(() => (document.getElementById('ctFeedback').textContent || '').trim() && !document.getElementById('moBtn').disabled, null, {timeout: 20000});
  const fbD = await w.innerText('#ctFeedback');
  ok('(d) chọn B: báo lỗi nêu đường dẫn thư mục, không vào hồ sơ', fbD.includes(B_DIR) && await w.evaluate(() => !document.getElementById('side')), fbD);
  ok('(d) chọn B lỗi: active vẫn là A, companies.json và settings.json không đổi', docDs(ud).active === '4001234567' && fs.readFileSync(path.join(ud, 'companies.json'), 'utf8') === dsTruocChon && fs.readFileSync(path.join(ud, 'settings.json'), 'utf8') === stTruocChon);
  const rF = await w.evaluate(() => window.hak.congTy.chon('0309999999'));
  ok('(f) congty:chon với thư mục thiếu: trả lỗi, không tạo lại thư mục, không tạo dữ liệu trống ở thư mục mặc định', rF.ok === false && !fs.existsSync(D2) && !fs.existsSync(path.join(ud, 'hakqn.sqlite')) && docDs(ud).active === '4001234567', JSON.stringify(rF));
  await w.click('#dsCongTy .muc[data-mst="4001234567"]'); await w.click('#moBtn');
  await loginCompany(w,false);
  ok('(d) sau lỗi vẫn mở được công ty A', (await w.evaluate(() => window.hak.settings.get())).settings.dataDir === A_DIR);
  ok('congty:chon khi đang ở hồ sơ (không qua Đổi công ty) bị từ chối', (await w.evaluate(() => window.hak.congTy.chon('4001234567'))).ok === false && await w.evaluate(() => !!document.getElementById('side')));
  await app.close();
  // Đổi thư mục: thư mục dữ liệu của B đã dời sang chỗ mới → màn chọn "Đổi thư mục…" tới chỗ mới → mở được B; thư mục của công ty khác bị từ chối
  const D2M = path.join(base, 'o-moi', 'D2'), B_MOI = path.join(D2M, '0309999999');
  fs.mkdirSync(path.dirname(D2M), {recursive: true}); fs.renameSync(D2 + '-doiten', D2M);
  app = await launch(ud, [], {HAKQN_PICK_DIR: A_DIR}); w = boc(await app.firstWindow()); w.on('pageerror', e => errs.push(e.message));
  await manChon(w);
  await loginInstall(w);
  ok('màn chọn công ty: mỗi dòng có nút "Đổi thư mục…"', await w.evaluate(() => document.querySelectorAll('#dsCongTy .muc button.doiThuMuc').length) === 2);
  const dsTruocDoi = fs.readFileSync(path.join(ud, 'companies.json'), 'utf8');
  await w.click('#dsCongTy .muc[data-mst="0309999999"] button.doiThuMuc');
  await w.waitForFunction(() => (document.getElementById('ctFeedback').textContent || '').trim() && !document.getElementById('moBtn').disabled, null, {timeout: 20000});
  const fbSai = await w.innerText('#ctFeedback');
  ok('Đổi thư mục sang thư mục dữ liệu của công ty khác: từ chối, nêu đường dẫn và công ty có trong đó; danh sách không đổi', fbSai.includes(A_DIR) && fbSai.includes(CT1.TenCty) && fs.readFileSync(path.join(ud, 'companies.json'), 'utf8') === dsTruocDoi, fbSai);
  await app.evaluate((x, d) => { process.env.HAKQN_PICK_DIR = d; }, path.join(base, 'o-moi'));
  const rThieu = await w.evaluate(() => window.hak.congTy.doiThuMuc('0309999999'));
  ok('Đổi thư mục sang thư mục không có hakqn.sqlite: từ chối, danh sách không đổi', rThieu.ok === false && rThieu.error.includes(path.join(base, 'o-moi')) && fs.readFileSync(path.join(ud, 'companies.json'), 'utf8') === dsTruocDoi, JSON.stringify(rThieu));
  await app.evaluate((x, d) => { process.env.HAKQN_PICK_DIR = d; }, B_MOI);
  await w.click('#dsCongTy .muc[data-mst="0309999999"] button.doiThuMuc');
  await w.waitForFunction(d => document.getElementById('dsCongTy').innerText.includes(d) && !document.getElementById('moBtn').disabled, B_MOI, {timeout: 20000});
  ok('Đổi thư mục sang chỗ mới của B: danh sách cập nhật đường dẫn, active vẫn A, dòng B ổn', docDs(ud).items.find(x => x.mst === '0309999999').dataDir === B_MOI && docDs(ud).active === '4001234567' && /ổn/i.test(await w.innerText('#dsCongTy .muc[data-mst="0309999999"]')), JSON.stringify(docDs(ud)));
  await w.click('#dsCongTy .muc[data-mst="0309999999"] .ten'); await w.click('#moBtn');
  await loginCompany(w,false);
  ok('mở B sau khi đổi thư mục: dữ liệu ở chỗ mới', (await w.evaluate(() => window.hak.settings.get())).settings.dataDir === B_MOI && docDs(ud).active === '0309999999');
  ok('congty:doiThuMuc từ trong hồ sơ bị từ chối', (await w.evaluate(() => window.hak.congTy.doiThuMuc('0309999999'))).ok === false);
  await app.close();

  // ---- 5. Setup truyền --hakqn-data-dir: dùng thư mục đó, không có nút chọn thư mục ----
  const ud3 = path.join(base, 'ud3'), D3 = path.join(base, 'D3');
  fs.mkdirSync(D3, {recursive: true});
  app = await launch(ud3, ['--hakqn-data-dir=' + D3]); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2); await khung(w);
  ok('--hakqn-data-dir: hiện thư mục D3/0309999999, không có nút Chọn thư mục', (await w.innerText('#taoThuMuc')).includes(path.join(D3, '0309999999')) && !(await w.$('#chonThuMucBtn:visible')), await w.innerText('#taoThuMuc'));
  await w.click('#taoBtn'); await loginCompany(w,true);
  await app.close();
  ds = docDs(ud3);
  ok('--hakqn-data-dir: dữ liệu ở D3/0309999999, danh sách có công ty đó', fs.existsSync(path.join(D3, '0309999999', 'hakqn.sqlite')) && ds && ds.items.length === 1 && ds.items[0].dataDir === path.join(D3, '0309999999'), JSON.stringify(ds));

  // ---- 7. (g) danh sách đã ghi tên file giấy phép theo MST nhưng file chưa đổi tên (app tắt giữa chừng): dùng license.haklic, đổi tên lại, không bắt kích hoạt lại ----
  fs.renameSync(path.join(ud3, 'license-0309999999.haklic'), path.join(ud3, 'license.haklic'));
  app = await launch(ud3); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await chooseCompany(w,'0309999999');
  ok('(g) thiếu license-<MST>.haklic nhưng còn license.haklic: vào thẳng hồ sơ, không bắt kích hoạt lại', !!(await w.$('#side')));
  await app.close();
  ok('(g) file giấy phép được đổi tên lại thành license-0309999999.haklic', fs.existsSync(path.join(ud3, 'license-0309999999.haklic')) && !fs.existsSync(path.join(ud3, 'license.haklic')), fs.readdirSync(ud3).join(','));

  // ---- 6. thư mục đã chọn biến mất trước khi bấm Tạo dữ liệu (ổ USB rút ra): từ chối, KHÔNG tự tạo lại thư mục, không đổi gì ----
  const ud4 = path.join(base, 'ud4'), D4 = path.join(base, 'usb', 'D4');
  fs.mkdirSync(D4, {recursive: true});
  app = await launch(ud4, [], {HAKQN_PICK_DIR: D4}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1); await khung(w);
  await w.click('#chonThuMucBtn');
  await w.waitForFunction(d => document.getElementById('taoThuMuc').textContent.includes(d), path.join(D4, '4001234567'), {timeout: 10000});
  fs.rmSync(path.join(base, 'usb'), {recursive: true, force: true});   // rút ổ
  await w.click('#taoBtn');
  const fb6 = await phanHoiTao(w);
  ok('thư mục đã chọn không còn: từ chối, nêu đường dẫn thư mục', (await w.$('#side')) === null && fb6.includes(D4), fb6.slice(0, 300));
  ok('thư mục đã chọn không còn: không tự tạo lại thư mục, không có danh sách công ty, không lưu giấy phép theo MST', !fs.existsSync(path.join(base, 'usb')) && !fs.existsSync(path.join(ud4, 'companies.json')) && !fs.existsSync(path.join(ud4, 'license-4001234567.haklic')), fs.readdirSync(ud4).join(','));
  await app.close();

  // ---- 7b. Đổi thư mục dữ liệu của B sang thư mục MẶC ĐỊNH đang là của A (cả chọn tay lẫn "đặt lại mặc định"), kể cả chọn Ghi đè: từ chối, dữ liệu A giữ nguyên ----
  const dsA = docDs(ud), A_SQL = path.join(ud, 'hakqn.sqlite'), bamA = () => crypto.createHash('sha256').update(fs.readFileSync(A_SQL)).digest('hex');
  fs.copyFileSync(path.join(A_DIR, 'hakqn.sqlite'), A_SQL);
  const dsMacDinh = JSON.parse(JSON.stringify(dsA)); dsMacDinh.items.find(x => x.mst === '4001234567').dataDir = '';
  fs.writeFileSync(path.join(ud, 'companies.json'), JSON.stringify(dsMacDinh, null, 2));
  let truocA, dsTruocTrung, caiTruoc;
  app = await launch(ud, [], {HAKQN_PICK_DIR: ud, HAKQN_PICK_CHOICE: 'overwrite'}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await manChon(w); await w.click('#dsCongTy .muc[data-mst="0309999999"] .ten'); await w.click('#moBtn');
  await loginCompany(w,false);
  truocA = bamA(); dsTruocTrung = fs.readFileSync(path.join(ud, 'companies.json'), 'utf8'); caiTruoc = caiDat(ud).dataDir;
  const rChon = await w.evaluate(() => window.hak.settings.setData(false)), rDat = await w.evaluate(() => window.hak.settings.setData(true));
  ok('B chọn thư mục mặc định của A (kể cả Ghi đè): từ chối, nêu công ty A', rChon.ok === false && rChon.error.includes(CT1.TenCty), JSON.stringify(rChon).slice(0, 250));
  ok('B đặt lại mặc định khi A đang dùng mặc định: từ chối', rDat.ok === false && rDat.error.includes(CT1.TenCty), JSON.stringify(rDat).slice(0, 250));
  await app.close();
  ok('từ chối: file dữ liệu của A không đổi, B vẫn ở thư mục cũ, companies.json không đổi', bamA() === truocA && caiDat(ud).dataDir === caiTruoc && fs.readFileSync(path.join(ud, 'companies.json'), 'utf8') === dsTruocTrung);
  fs.rmSync(A_SQL, {force: true}); fs.rmSync(A_SQL + '-wal', {force: true}); fs.rmSync(A_SQL + '-shm', {force: true});
  fs.writeFileSync(path.join(ud, 'companies.json'), JSON.stringify(dsA, null, 2));

  // ---- 8. Cài đặt → Đổi thư mục dữ liệu: danh sách công ty cập nhật thư mục của công ty đang dùng (B), công ty khác giữ nguyên ----
  const DX = path.join(base, 'DX'); fs.mkdirSync(DX, {recursive: true});
  const dsTruocSet = docDs(ud); dsTruocSet.active = '0309999999';
  app = await launch(ud, [], {HAKQN_PICK_DIR: DX}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await manChon(w); await w.click('#dsCongTy .muc[data-mst="0309999999"] .ten'); await w.click('#moBtn');
  await loginCompany(w,false);
  const rSet = await w.evaluate(() => window.hak.settings.setData(false));
  ok('settings:setData sang thư mục mới thành công', rSet && rSet.ok === true && !rSet.canceled, JSON.stringify(rSet).slice(0, 200));
  await app.close();
  const dsSau = docDs(ud);
  ok('đổi thư mục dữ liệu: companies.json ghi thư mục mới cho công ty đang dùng, công ty kia và active giữ nguyên', dsSau.items.find(x => x.mst === dsTruocSet.active).dataDir === DX && dsSau.active === dsTruocSet.active
    && dsSau.items.find(x => x.mst !== dsTruocSet.active).dataDir === dsTruocSet.items.find(x => x.mst !== dsTruocSet.active).dataDir && fs.existsSync(path.join(DX, 'hakqn.sqlite')), JSON.stringify(dsSau.items.map(x => [x.mst, x.dataDir])));
  ok('đổi thư mục dữ liệu: settings.json và danh sách cùng một thư mục', caiDat(ud).dataDir === DX);

  // ---- 9. (hồi quy) Setup "Cài mới" trên máy cũ có dữ liệu của công ty A (chưa có danh sách, không còn giấy phép A), nhập giấy phép công ty B:
  //      KHÔNG gắn dữ liệu A sang B (trước đây hỏi "Tiếp tục cài mới" rồi đổi MST gốc), mà thêm B như công ty mới ở thư mục riêng ----
  const ud5 = path.join(base, 'ud5'), A5 = path.join(ud5, 'hakqn.sqlite');
  fs.mkdirSync(ud5, {recursive: true});
  { const {Store} = require('../src/store'), st = new Store(A5); st.save({v: 2, rs: {}}); CT.ganVaoStore(st, CT.docCauHinh(CT1)); st.close(); }
  const bam5 = () => crypto.createHash('sha256').update(fs.readFileSync(A5)).digest('hex'), truoc5 = bam5();
  app = await launch(ud5, ['--hakqn-activate-install', '--hakqn-install-mode=moi'], {HAKQN_CONFIRM_DEFAULT: '1'}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  const xong5 = new Promise(res => { const p = app.process(); if (p.exitCode !== null) res(p.exitCode); else p.on('exit', c => res(c)); });
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2);
  const k5 = await khung(w), td5 = await w.innerText('#taoThuMuc');
  ok('(hồi quy) Setup cài mới, giấy phép B trên máy có dữ liệu A: hiện khung tạo dữ liệu cho B, nêu dữ liệu A giữ nguyên', k5.includes(CT2.TenCty) && /4001234567/.test(await w.innerText('#taoLyDo')) && td5.includes(path.join(ud5, '0309999999')), td5 + ' | ' + k5.slice(0, 300));
  await w.click('#taoBtn');
  const c5 = await Promise.race([xong5, sleep(25000).then(() => 'quá giờ')]);
  ds = docDs(ud5);
  ok('(hồi quy) tạo dữ liệu cho B: Setup thoát mã 0, dữ liệu B ở <userData>/0309999999 gắn MST B', c5 === 0 && CT.docDuLieu(path.join(ud5, '0309999999', 'hakqn.sqlite')).marker === '0309999999', String(c5));
  ok('(hồi quy) dữ liệu A không bị gắn sang B: MST gốc A giữ nguyên, file không đổi một byte; danh sách chỉ có B (A không có giấy phép nên không thêm)',
    CT.docDuLieu(A5).marker === '4001234567' && bam5() === truoc5 && !!ds && ds.items.length === 1 && ds.items[0].mst === '0309999999', JSON.stringify(ds));

  ok('không có lỗi script trên màn hình', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
