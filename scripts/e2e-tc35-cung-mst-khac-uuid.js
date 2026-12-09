'use strict';
/* TC-35 — Khôi phục bản SQLite CÙNG MST nhưng KHÁC databaseId qua đường production (bk:restore, không bật QA),
 * trên APP THẬT (Electron, mã nguồn), dùng cửa sổ xác thực quản trị thật; chỉ giả lập câu trả lời của hộp thoại hệ điều hành.
 *  • Bản sao lưu được tạo từ một cơ sở dữ liệu KHÁC (gắn cùng MST, UUID mới) và đặt vào kho sao lưu của A.
 *  • Hộp xác nhận "Phục hồi đặc biệt": mặc định Hủy, nêu MST, UUID nguồn, UUID đích (giữ nguyên) và SHA-256.
 *  • Hủy ở hộp xác nhận / Hủy hoặc sai mật khẩu ở lần xác thực quản trị thứ hai → dữ liệu A, UUID A, Registry không đổi.
 *  • Xác thực đủ → dữ liệu được thay, UUID đích GIỮ NGUYÊN (không lấy UUID nguồn), Registry không đổi, mở lại bình thường.
 *  • Cùng bản đó chọn từ ngoài kho (restore:pick) mà THIẾU manifest nguồn → bị từ chối, không chép vào kho.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc35-cung-mst-khac-uuid.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const CT = require('../src/congtygp');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc35-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const launch = (ud, e = {}) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_RELAUNCH: 'manual', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, ...e}});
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
const MAU = {v: 2, rs: {ownA: {id: 'ownA', info: {ma: 'CR-A35', ten: 'CHỦ RỪNG HỒ SƠ A', cccd: '049000003535'}, forests: {}}}};
const DU_LIEU = w => w.evaluate(() => JSON.stringify(window.hak.loadSync().db.rs));
const xacThuc = async (pop, cach) => {
  const p = await pop; await p.waitForSelector('#adminUser', {timeout: 10000});
  if (cach === 'huy') { await p.click('#adminCancel').catch(() => {}); return; }
  await p.fill('#adminUser', admin.user); await p.fill('#adminPassword', cach === 'sai' ? 'Sai-Mat-Khau-2026!' : admin.password); await p.click('#adminSubmit');
};

(async () => {
  const errs = [];
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1');
  fs.mkdirSync(D1, {recursive: true});
  let app = await launch(ud, {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  try {
    await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1); await khung(w);
    await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn');
    await loginCompany(w, true);
    const ghi = await w.evaluate(m => window.hak.save(m), MAU);
    ok('chuẩn bị: hồ sơ A có dữ liệu', !!ghi && ghi.ok !== false, JSON.stringify(ghi).slice(0, 120));
    const st = await w.evaluate(() => window.hak.settings.get());
    const s = st.settings || st;
    const dbA = s.dbFile || path.join(D1, 'hakqn.sqlite'), bkDir = s.backupDir;
    await app.close();
    const uuidA = CT.docDuLieu(dbA).databaseId;
    const dsFile = path.join(ud, 'companies.json'), dsTruoc = fs.readFileSync(dsFile);
    ok('chuẩn bị: A có UUID, kho sao lưu xác định', /^[0-9a-f-]{20,}$/i.test(uuidA || '') && !!bkDir && fs.existsSync(dbA), JSON.stringify({uuidA, bkDir, dbA}));

    // Cơ sở dữ liệu KHÁC, cùng MST, UUID mới; bản chụp kèm manifest đặt vào kho sao lưu của A
    const {Store} = require('../src/store');
    const khac = new Store(path.join(base, 'khac.sqlite'), {backupDir: bkDir});
    let banKhac, uuidKhac;
    try {
      const d = khac.load();
      d.rs = {ownK: {id: 'ownK', info: {ma: 'CR-KHAC', ten: 'HỒ SƠ TỪ CSDL KHÁC UUID', cccd: '049000009999'}, forests: {}}};
      khac.save(d);
      CT.ganVaoStore(khac, CT.docCauHinh(CT1));
      uuidKhac = CT.docTuDb(khac.db).databaseId;
      banKhac = khac.snapshotFile('truoc-khoi-phuc');
    } finally { khac.close(); }
    ok('chuẩn bị: bản sao lưu cùng MST, KHÁC UUID, có manifest, nằm trong kho của A',
      uuidKhac && uuidKhac !== uuidA && CT.docDuLieu(banKhac).marker === CT1.MST && fs.existsSync(banKhac + '.hakmanifest') && path.dirname(banKhac) === path.resolve(bkDir),
      JSON.stringify({uuidKhac, banKhac}));
    // Bản ngoài kho, cùng nội dung nhưng KHÔNG có manifest
    const ngoai = path.join(base, 'ngoai-khong-manifest.sqlite'); fs.copyFileSync(banKhac, ngoai);

    app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
    await w.waitForSelector('#dsCongTy .muc', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="4001234567"]'); await w.click('#moBtn'); await loginCompany(w, false);
    const goc = await DU_LIEU(w);
    const dsMo = fs.readFileSync(dsFile);   // Registry sau khi mở hồ sơ (mở hồ sơ được phép cập nhật mốc dùng gần nhất)
    await app.evaluate(({dialog}) => {
      const orig = dialog.showMessageBox;
      dialog.showMessageBox = async (...args) => {
        const opts = args[args.length - 1];
        if (opts && typeof opts.message === 'string' && opts.message.startsWith('Phục hồi đặc biệt')) { global.__hop = opts; global.__soLanHop = (global.__soLanHop || 0) + 1; return {response: global.__traLoi || 0}; }
        return orig.apply(dialog, args);
      };
    });
    const ten = banKhac;   // giao diện gửi đường dẫn đầy đủ lấy từ danh sách kho (bk:list)
    const lan = async (traLoi, cach2) => {
      await app.evaluate(({}, t) => { global.__traLoi = t; }, traLoi);
      const p1 = app.waitForEvent('window', {timeout: 15000});
      const r = w.evaluate(f => window.hak.saoLuu.restore(f), ten);
      const cua1 = await p1;   // đăng ký chờ cửa sổ thứ hai SAU khi cửa sổ thứ nhất đã mở
      const p2 = cach2 ? app.waitForEvent('window', {timeout: 15000}) : null;
      await xacThuc(Promise.resolve(cua1), 'dung');
      if (cach2) await xacThuc(p2, cach2);
      return r;
    };
    const khongDoi = async () => (await DU_LIEU(w)) === goc && fs.readFileSync(dsFile).equals(dsMo);

    const r1 = await lan(0, null);
    const hop = await app.evaluate(() => global.__hop);
    ok('TC-35: hộp xác nhận "Phục hồi đặc biệt" mặc định Hủy (defaultId=cancelId=0)', hop && hop.defaultId === 0 && hop.cancelId === 0, JSON.stringify(hop && {d: hop.defaultId, c: hop.cancelId}));
    ok('TC-35: hộp xác nhận nêu MST, UUID nguồn (khác), UUID đích giữ nguyên và SHA-256',
      hop && hop.detail.includes(CT1.MST) && hop.detail.includes(uuidKhac) && hop.detail.includes(uuidA) && /giữ nguyên/.test(hop.detail) && /SHA-256: [0-9a-f]{64}/.test(hop.detail), hop && hop.detail.slice(0, 400));
    ok('TC-35: Hủy ở hộp xác nhận → canceled, dữ liệu A và Registry không đổi', r1 && r1.ok === true && r1.canceled === true && await khongDoi(), JSON.stringify(r1));
    const r2 = await lan(1, 'huy');
    ok('TC-35: đồng ý nhưng Hủy ở lần xác thực quản trị thứ hai → không áp dụng, A không đổi', r2 && r2.ok === false && await khongDoi(), JSON.stringify(r2));
    const r3 = await lan(1, 'sai');
    ok('TC-35: đồng ý nhưng SAI mật khẩu ở lần xác thực thứ hai → không áp dụng, A không đổi', r3 && r3.ok === false && await khongDoi(), JSON.stringify(r3));
    ok('TC-35: trước khi xác thực đủ, tệp SQLite A vẫn mang UUID A', CT.docDuLieu(dbA).databaseId === uuidA);

    // Bản ngoài kho thiếu manifest: bị từ chối, không chép vào kho
    const truocKho = fs.readdirSync(bkDir).sort().join('|');
    await app.evaluate(({}, f) => { process.env.HAKQN_RESTORE_FILE = f; }, ngoai);
    const pp = app.waitForEvent('window', {timeout: 15000});
    const rp = w.evaluate(() => window.hak.restorePick());
    await xacThuc(pp, 'dung');
    const pick = await rp;
    await app.evaluate(() => { delete process.env.HAKQN_RESTORE_FILE; });
    ok('TC-35: chọn bản cùng MST khác UUID từ ngoài kho mà THIẾU manifest → bị từ chối "Thiếu manifest nguồn"', pick && pick.ok === false && /manifest/i.test(pick.error || ''), JSON.stringify(pick));
    ok('TC-35: bản bị từ chối không được chép vào kho, A không đổi', fs.readdirSync(bkDir).sort().join('|') === truocKho && await khongDoi());

    const r4 = await lan(1, 'dung');
    ok('TC-35: xác nhận + xác thực đủ → dữ liệu được thay bằng nội dung bản sao lưu', r4 && r4.ok === true && JSON.parse(await DU_LIEU(w)).ownK && !JSON.parse(await DU_LIEU(w)).ownA, JSON.stringify(r4).slice(0, 200));
    ok('TC-35: sau khi thay, Registry (companies.json) không đổi', fs.readFileSync(dsFile).equals(dsMo));
    ok('TC-35: Registry vẫn ghi UUID A cho MST này (từ trước khi mở đến sau khi thay)', JSON.parse(dsTruoc).items.find(x => x.mst === CT1.MST).databaseId === uuidA && JSON.parse(fs.readFileSync(dsFile)).items.find(x => x.mst === CT1.MST).databaseId === uuidA);
    await app.close();
    ok('TC-35: UUID đích GIỮ NGUYÊN UUID A (không nhận UUID nguồn)', CT.docDuLieu(dbA).databaseId === uuidA && CT.docDuLieu(dbA).databaseId !== uuidKhac, JSON.stringify(CT.docDuLieu(dbA)));
    app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
    await w.waitForSelector('#dsCongTy .muc', {timeout: 30000});
    await w.click('#dsCongTy .muc[data-mst="4001234567"]'); await w.click('#moBtn'); await loginCompany(w, false);
    ok('TC-35: mở lại: hồ sơ A mở bình thường với dữ liệu đã phục hồi', !!JSON.parse(await DU_LIEU(w)).ownK);
    await app.close();
  } catch (e) {
    fail++; console.log('LỖI  ngoại lệ: ' + (e && e.stack || e));
    try { await app.close(); } catch (_) {}
  }
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  if (!process.env.KEEP_TC35) fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
