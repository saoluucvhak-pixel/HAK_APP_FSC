'use strict';
/* TC-16 — Đổi công ty khi tác vụ đang chạy, trên APP THẬT (Electron, mã nguồn).
 * Hai chiều, mỗi tác vụ là handler thật của app, bị làm chậm ở đúng bước bất đồng bộ của nó:
 *  (1) Tác vụ đang chạy → bấm Đổi công ty: trả DANG_BAN, không đóng dữ liệu; tác vụ chạy xong đúng, ghi vào ĐÚNG hồ sơ A.
 *      • Sao lưu (backup:to): Backup.backupAll bị giữ 2,5 giây (bọc hàm thật, không thay logic).
 *      • Đồng bộ Google Sheets (lookup:sync): máy chủ Google GIẢ LẬP trả bảng chậm 3 giây (exportDelayMs).
 *      • Nhập Excel tra cứu (lookup:importExcel): hộp thoại chọn file trả lời sau 2,5 giây.
 *      • Chọn file khôi phục (restore:pick): hộp thoại chọn file trả lời sau 2,5 giây.
 *      • Đổi thư mục dữ liệu (settings:setData): HAKQN_RELOC_DELAY_MS giữ bước chép.
 *  (2) Đang drain (Đổi công ty chờ bản tự sao lưu treo — biến thử TC-43): các tác vụ trên bị từ chối DANG_BAN, không bắt đầu
 *      (máy chủ giả lập không nhận yêu cầu xuất, không có bản sao lưu mới, thư mục dữ liệu không đổi).
 *  (3) Không còn tác vụ: Đổi công ty thành công; sau khi tiến trình cũ thoát không có tệp sao lưu nào được ghi muộn;
 *      mở lại A: dữ liệu nguyên vẹn.
 * Ghi chú phạm vi: sản phẩm không có OCR trong tiến trình chính (không có kênh IPC OCR), nên không có ca OCR.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc16-doi-khi-dang-chay.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const {GoogleGiaLap} = require('../tests/helpers/google-gia-lap');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc16-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
const XLSX = path.join(root, 'tests', 'fixtures', 'gia_lap_chuan.xlsx');
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let gBase = '';
const launch = (ud, e = {}) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_RELAUNCH: 'manual', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY,
    HAKQN_TEST_GOOGLE_BASE: gBase, HAKQN_GOOGLE_CLIENT_ID: 'fake-client-id.apps.googleusercontent.com', HAKQN_GOOGLE_CLIENT_SECRET: 'fake-secret', ...e}});
const layMa = async w => { await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000}); return w.inputValue('#requestCode'); };
const guiGiayPhep = async (w, cfg) => {
  const wire = await layMa(w);
  await w.fill('#replyCode', maPhanHoi(wire, KHOA));
  await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFileGoc(wire, KHOA, {config: cfg})});
  await w.click('#activateBtn');
};
const khung = async w => { await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000}); return w.innerText('#taoPanel'); };
const admin = {user: 'company-test-admin', password: 'Company-Test-2026!', confirm: 'Company-Test-2026!'};
const loginCompany = async (w, setup) => {
  await w.waitForSelector('#accountForm:visible', {timeout: 30000});
  await w.fill('#accountUser', admin.user);
  await w.fill('#accountPassword', admin.password);
  if (setup) await w.fill('#accountConfirm', admin.confirm);
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side', {timeout: 30000});
};
// Danh sách tệp (đệ quy) dưới một thư mục, kèm kích thước: dùng để chứng minh không có tệp được ghi thêm/ghi muộn.
const liet = d => { const out = []; const di = p => { let es = []; try { es = fs.readdirSync(p, {withFileTypes: true}); } catch (e) { return; } for (const x of es) { const f = path.join(p, x.name); if (x.isDirectory()) di(f); else { let n = -1; try { n = fs.statSync(f).size; } catch (e) { /* tệp vừa bị xóa */ } out.push(path.relative(d, f) + ':' + n); } } }; di(d); return out.sort(); };
const DANG_BAN = r => !!r && r.ok === false && r.code === 'DANG_BAN';
const DU_LIEU = w => w.evaluate(() => JSON.stringify(window.hak.loadSync().db.rs));
const MAU = {v: 2, rs: {own16: {id: 'own16', info: {ma: 'CR-TC16', ten: 'CHỦ RỪNG TC16', cccd: '049000001616'}, forests: {f1: {id: 'f1', info: {maRung: 'R-TC16', tenRung: 'Rừng TC16'}, nc: [], dx: [], pc: [], exp: {}}}}}};

// Bọc hàm thật trong tiến trình chính (cùng đối tượng module mà main.js dùng): giữ 'ms' rồi gọi hàm gốc.
const giuBackup = (app, ms) => app.evaluate(({}, {f, ms}) => {
  const B = process.mainModule.require(f);
  if (!B.__goc) B.__goc = B.backupAll;
  B.backupAll = async (...a) => { await new Promise(r => setTimeout(r, ms)); return B.__goc(...a); };
}, {f: path.join(root, 'src', 'backup.js'), ms});
const thaBackup = app => app.evaluate(({}, f) => { const B = process.mainModule.require(f); if (B.__goc) { B.backupAll = B.__goc; delete B.__goc; } }, path.join(root, 'src', 'backup.js'));
const giuHopThoai = (app, ms, file) => app.evaluate(({dialog}, {ms, file}) => {
  if (!dialog.__goc) dialog.__goc = dialog.showOpenDialog;
  dialog.showOpenDialog = async () => { await new Promise(r => setTimeout(r, ms)); return file ? {canceled: false, filePaths: [file]} : {canceled: true, filePaths: []}; };
}, {ms, file});
const thaHopThoai = app => app.evaluate(({dialog}) => { if (dialog.__goc) { dialog.showOpenDialog = dialog.__goc; delete dialog.__goc; } });
// Kênh khôi phục cần quản trị xác nhận lại (cửa sổ xác nhận riêng): script tự nhập đúng tài khoản quản trị hồ sơ.
const tuXacNhan = app => app.on('window', async pg => {
  try { await pg.waitForSelector('#adminUser', {timeout: 8000}); await pg.fill('#adminUser', admin.user); await pg.fill('#adminPassword', admin.password); await pg.click('#adminSubmit'); } catch (e) { /* không phải cửa sổ xác nhận */ }
});
const env = (app, o) => app.evaluate(({}, o) => { for (const [k, v] of Object.entries(o)) { if (v === null) delete process.env[k]; else process.env[k] = String(v); } }, o);

(async () => {
  const fake = new GoogleGiaLap(); gBase = await fake.start();
  const errs = [];
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1'), D2 = path.join(base, 'D2');
  fs.mkdirSync(D1, {recursive: true}); fs.mkdirSync(D2, {recursive: true});
  let app = await launch(ud, {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); tuXacNhan(app);
  try {
    await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1); await khung(w);
    await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn');
    await loginCompany(w, true);
    const ghi = await w.evaluate(m => window.hak.save(m), MAU);
    ok('chuẩn bị: vào hồ sơ A, ghi dữ liệu mẫu', !!ghi && ghi.ok !== false, JSON.stringify(ghi).slice(0, 160));
    const sheet = await w.evaluate(() => window.hak.lookup.setSheet('https://docs.google.com/spreadsheets/d/TC16SHEET/edit'));
    const lg = await w.evaluate(() => window.hak.google.login());
    ok('chuẩn bị: đặt liên kết Sheets và đăng nhập Google GIẢ LẬP', sheet && sheet.ok !== false && lg && lg.ok === true, JSON.stringify({sheet, lg}).slice(0, 200));
    const s0 = await w.evaluate(() => window.hak.lookup.sync());
    ok('đối chứng: đồng bộ Sheets không bị giữ chạy được', s0 && s0.ok !== false && fake.exports === 1, 'exports=' + fake.exports + ' ' + JSON.stringify(s0).slice(0, 160));
    const goc = await DU_LIEU(w);
    const settings0 = await w.evaluate(() => window.hak.settings.get());
    const bkDir = (settings0.settings || settings0).backupDir || path.join(D1, 'backups');
    const thuMucDuLieu0 = JSON.stringify((settings0.settings || settings0).dataDir || settings0.dataDir || '');

    // ===== (1) Tác vụ đang chạy → Đổi công ty bị từ chối DANG_BAN, tác vụ chạy xong đúng =====
    // Sao lưu
    await giuBackup(app, 2500);
    const truocBk = liet(D1).filter(x => /\.(sqlite|json):/.test(x) && /backup|SaoLuu|sao/i.test(x)).length;
    const bkP = w.evaluate(() => window.hak.backupTo ? window.hak.backupTo() : window.hak.saoLuu.to ? window.hak.saoLuu.to() : null);
    await sleep(700);
    const d1 = await w.evaluate(() => window.hak.congTy.doi());
    const bk = await bkP; await thaBackup(app);
    ok('TC-16: đang SAO LƯU → Đổi công ty trả DANG_BAN "Đang xử lý nghiệp vụ"', DANG_BAN(d1) && /nghiệp vụ/.test(d1.error), JSON.stringify(d1));
    ok('TC-16: sao lưu chạy xong thành công, tệp .sqlite và .json nằm trong hồ sơ A', bk && bk.ok === true && fs.existsSync(bk.sqlFile) && fs.existsSync(bk.jsonFile) && path.resolve(bk.sqlFile).startsWith(path.resolve(D1)),
      JSON.stringify(bk).slice(0, 240));
    ok('TC-16: bản sao lưu JSON chứa đúng dữ liệu A', bk && bk.jsonFile && fs.readFileSync(bk.jsonFile, 'utf8').includes('CR-TC16'));
    void truocBk;

    // Đồng bộ Google Sheets
    fake.exportDelayMs = 3000;
    const batDau1 = fake.exportsStarted;
    const syP = w.evaluate(() => window.hak.lookup.sync());
    for (let i = 0; i < 40 && fake.exportsStarted === batDau1; i++) await sleep(100);
    const d2 = await w.evaluate(() => window.hak.congTy.doi());
    const sy = await syP; fake.exportDelayMs = 0;
    ok('TC-16: đang ĐỒNG BỘ SHEETS (máy chủ đang trả bảng) → Đổi công ty trả DANG_BAN', fake.exportsStarted === batDau1 + 1 && DANG_BAN(d2), JSON.stringify(d2));
    ok('TC-16: đồng bộ chạy xong, kết quả thuộc phiên A (không SESSION_CHANGED)', sy && sy.ok !== false && sy.code !== 'SESSION_CHANGED' && fake.exports === 2, 'exports=' + fake.exports + ' ' + JSON.stringify(sy).slice(0, 160));

    // Nhập Excel tra cứu (hộp thoại chọn file đang mở)
    await giuHopThoai(app, 2500, XLSX);
    const exP = w.evaluate(() => window.hak.lookup.importExcel());
    await sleep(700);
    const d3 = await w.evaluate(() => window.hak.congTy.doi());
    const ex = await exP; await thaHopThoai(app);
    ok('TC-16: đang NHẬP EXCEL (chờ chọn file) → Đổi công ty trả DANG_BAN', DANG_BAN(d3), JSON.stringify(d3));
    ok('TC-16: nhập Excel chạy xong trong phiên A (không SESSION_CHANGED)', ex && ex.ok !== false && ex.code !== 'SESSION_CHANGED', JSON.stringify(ex).slice(0, 160));

    // Chọn file khôi phục (hộp thoại đang mở) — người dùng bấm Hủy
    await giuHopThoai(app, 4000, null);
    const rpP = w.evaluate(() => window.hak.restorePick());
    await sleep(2200);   // gồm thời gian xác nhận quản trị; hộp thoại chọn file đang mở
    const d4 = await w.evaluate(() => window.hak.congTy.doi());
    const rp = await rpP; await thaHopThoai(app);
    ok('TC-16: đang CHỌN FILE KHÔI PHỤC → Đổi công ty trả DANG_BAN', DANG_BAN(d4), JSON.stringify(d4));
    ok('TC-16: chọn file khôi phục kết thúc bình thường (Hủy), dữ liệu A không đổi', rp && rp.ok !== false && (await DU_LIEU(w)) === goc, JSON.stringify(rp).slice(0, 160));

    // Đổi thư mục dữ liệu (đang chép)
    await env(app, {HAKQN_PICK_DIR: D2, HAKQN_RELOC_DELAY_MS: 2500});
    const rlP = w.evaluate(() => window.hak.settings.setData(false));
    await sleep(900);
    const d5 = await w.evaluate(() => window.hak.congTy.doi());
    const rl = await rlP; await env(app, {HAKQN_RELOC_DELAY_MS: null, HAKQN_PICK_DIR: D1});
    ok('TC-16: đang ĐỔI THƯ MỤC DỮ LIỆU → Đổi công ty trả DANG_BAN', DANG_BAN(d5), JSON.stringify(d5));
    ok('TC-16: đổi thư mục dữ liệu chạy xong, dữ liệu A theo sang D2 nguyên vẹn', rl && rl.ok === true && fs.existsSync(path.join(D2, 'hakqn.sqlite')) && (await DU_LIEU(w)) === goc,
      JSON.stringify(rl).slice(0, 200) + ' D2=' + fs.readdirSync(D2).join(','));

    // Sau khi đổi thư mục, giao diện tải lại: chờ trang ổn định rồi mới tiếp tục.
    await sleep(2000); await w.waitForLoadState('domcontentloaded'); await w.waitForSelector('#side', {timeout: 30000});
    await w.waitForFunction(() => !!(window.hak && window.hak.congTy), null, {timeout: 30000});
    ok('TC-16: sau đổi thư mục: phiên A vẫn mở, dữ liệu như cũ', (await DU_LIEU(w)) === goc);

    // ===== (2) Đang drain → các tác vụ bị từ chối, không bắt đầu =====
    const dsTruoc = [...liet(D1), '|', ...liet(D2)];
    const xuatTruoc = fake.exportsStarted, setTruoc = JSON.stringify((await w.evaluate(() => window.hak.settings.get())));
    await env(app, {HAKQN_TEST_AUTOBK_HANG_MS: 6000, HAKQN_TEST_DOI_CHO_MS: 4000});
    const doiP = w.evaluate(() => window.hak.congTy.doi());
    await sleep(800);
    await giuHopThoai(app, 0, XLSX);
    const trong = {
      backup: await w.evaluate(() => window.hak.backupTo ? window.hak.backupTo() : window.hak.saoLuu.to()),
      sync: await w.evaluate(() => window.hak.lookup.sync()),
      excel: await w.evaluate(() => window.hak.lookup.importExcel()),
      restore: await w.evaluate(() => window.hak.restorePick()),
      reloc: await w.evaluate(() => window.hak.settings.setData(true)),
      autoNow: await w.evaluate(() => window.hak.saoLuu.autoNow())
    };
    await thaHopThoai(app);
    const rDoi = await doiP;
    await env(app, {HAKQN_TEST_AUTOBK_HANG_MS: null, HAKQN_TEST_DOI_CHO_MS: null});
    for (const [k, r] of Object.entries(trong)) ok('TC-16: đang drain (Đổi công ty đang chờ) → ' + k + ' trả DANG_BAN', DANG_BAN(r), JSON.stringify(r).slice(0, 200));
    ok('TC-16: đang drain: không có yêu cầu xuất Sheets mới, không tệp sao lưu mới, thư mục dữ liệu không đổi',
      fake.exportsStarted === xuatTruoc && JSON.stringify([...liet(D1), '|', ...liet(D2)]) === JSON.stringify(dsTruoc) && JSON.stringify(await w.evaluate(() => window.hak.settings.get())) === setTruoc,
      'xuat ' + xuatTruoc + '→' + fake.exportsStarted);
    ok('TC-16: drain gặp tác vụ treo → DANG_BAN, ở lại A, dữ liệu A dùng tiếp được', DANG_BAN(rDoi) && (await DU_LIEU(w)) === goc, JSON.stringify(rDoi));
    await sleep(3000);   // tác vụ treo giả lập kết thúc

    // ===== (3) Hết tác vụ → đổi công ty thành công, không ghi muộn, dữ liệu A nguyên vẹn =====
    const p = app.process(); const exited = new Promise(r => p.once('exit', r));
    const ketThuc = await w.evaluate(() => window.hak.congTy.doi()).catch(e => ({ok: 'exit', e: e.message}));
    await exited;
    const sauThoat = [...liet(D1), '|', ...liet(D2)];
    await sleep(2500);
    ok('TC-16: không còn tác vụ → Đổi công ty thành công (tiến trình cũ thoát)', ketThuc.ok === true || ketThuc.ok === 'exit', JSON.stringify(ketThuc).slice(0, 160));
    ok('TC-16: sau khi tiến trình cũ thoát không có tệp nào được ghi muộn vào thư mục dữ liệu/sao lưu', JSON.stringify([...liet(D1), '|', ...liet(D2)]) === JSON.stringify(sauThoat));
    app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
    await w.waitForSelector('#dsCongTy .muc', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="4001234567"]'); await w.click('#moBtn'); await loginCompany(w, false);
    ok('TC-16: mở lại A: dữ liệu nguyên vẹn (từ thư mục D2)', (await DU_LIEU(w)) === goc);
    void bkDir; void thuMucDuLieu0;
    await app.close();
  } catch (e) {
    fail++; console.log('LỖI  ngoại lệ: ' + (e && e.stack || e));
    try { await app.close(); } catch (_) {}
  } finally { await fake.stop(); }
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  if (!process.env.KEEP_TC16) fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
