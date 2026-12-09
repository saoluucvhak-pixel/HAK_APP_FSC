'use strict';
/* TC-36 — Dữ liệu có sẵn CHƯA RÕ chủ sở hữu (chưa có MST gốc, có hồ sơ nghiệp vụ) trên APP THẬT (Electron, mã nguồn).
 * Ba đường vào, mỗi đường dùng giấy phép công ty A hợp lệ:
 *  (1) Kích hoạt bản cài có sẵn hakqn.sqlite cũ có chủ rừng nhưng KHÔNG có công ty/MST → app KHÔNG nhận dữ liệu đó cho A:
 *      màn tạo dữ liệu báo dữ liệu đang có "không phải công ty của giấy phép này" và đề xuất thư mục riêng <userData>/<MST>;
 *      chưa vào được dữ liệu; tệp cũ giữ nguyên từng byte. Bấm Tạo dữ liệu → hồ sơ A mới ở thư mục riêng, KHÔNG chứa hồ sơ cũ;
 *      tệp cũ vẫn nguyên byte và vẫn chưa có MST gốc.
 *  (2) Như (1) nhưng danh sách công ty trong dữ liệu lẫn MST khác (một trùng A, một khác) → cũng không nhận, không gắn.
 *  (3) Thêm công ty B (đã có A) chọn thư mục chứa dữ liệu chưa rõ chủ → bị từ chối DICH_CONG_TY_KHAC, không ghi đè, không thêm B.
 *  Đối chứng: dữ liệu cũ có công ty cùng MST A → được nhận (đường đã có ở e2e-congty-giayphep mục 8), để chứng minh
 *  từ chối ở trên do chưa rõ chủ chứ không do lỗi chung.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc36-chua-ro-rang-buoc.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const CT = require('../src/congtygp');
const {Store} = require('../src/store');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc36-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
const CT2 = {TenCty: 'CÔNG TY TNHH LÂM SẢN ĐÀ NẴNG', DiaChi: 'Đà Nẵng', MST: '0309999999', SDT: ''};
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
const admin = {user: 'company-test-admin', password: 'Company-Test-2026!', confirm: 'Company-Test-2026!'};
const install = {user: 'install-test-admin', password: 'Install-Test-2026!', confirm: 'Install-Test-2026!'};
const doc = f => { try { return fs.readFileSync(f); } catch (e) { return null; } };
const dsCongTy = ud => { try { return JSON.parse(fs.readFileSync(path.join(ud, 'companies.json'), 'utf8')).items || []; } catch (e) { return []; } };
// Tạo dữ liệu cũ: chủ rừng có thật, KHÔNG gắn MST gốc; tùy chọn danh sách công ty.
function taoCu(file, companies) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const st = new Store(file);
  try {
    const d = st.load();
    d.rs = {old1: {id: 'old1', info: {ma: 'CR-CU', ten: 'CHỦ RỪNG DỮ LIỆU CŨ', cccd: '049000003636'}, forests: {}}};
    d.congTy = {};
    for (const [i, c] of (companies || []).entries()) d.congTy['k' + i] = {id: 'k' + i, ten: c.ten, mst: c.mst, diaChi: '', diaChiGiao: [], lat: null, lng: null};
    st.save(d);
  } finally { st.close(); }
  for (const s of ['-wal', '-shm']) fs.rmSync(file + s, {force: true});
  const du = CT.docDuLieu(file);
  if (du.marker || !du.coDuLieu) throw Error('fixture sai: ' + JSON.stringify(du));
  return fs.readFileSync(file);
}
const vanBan = w => w.evaluate(() => document.body.innerText);

async function kichHoatVoiDuLieuCu(ten, companies, tao) {
  const ud = path.join(base, ten), dbf = path.join(ud, 'hakqn.sqlite');
  const goc = taoCu(dbf, companies);
  const errs = [];
  const app = await launch(ud); const w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  try {
    await w.waitForSelector('#requestCode', {timeout: 30000}); await guiGiayPhep(w, CT1);
    await sleep(2500);
    const txt = await vanBan(w);
    const owners = await w.evaluate(() => window.hak.owners.list()).catch(e => ({ok: false, error: e.message}));
    const side = !!(await w.$('#side'));
    let moi = null, moiCoCu = null;
    if (tao && await w.$('#taoPanel:not([hidden])')) {
      await w.click('#taoBtn');
      await w.waitForSelector('#accountForm:visible', {timeout: 30000});
      const f2 = path.join(ud, CT1.MST, 'hakqn.sqlite');
      moi = CT.docDuLieu(f2);
      const s2 = new Store(f2); try { moiCoCu = !!s2.load().rs.old1; } finally { s2.close(); }
    }
    return {txt, owners, side, goc, dbf, ud, errs, moi, moiCoCu};
  } finally { await app.close(); }
}

(async () => {
  try {
    // (1) dữ liệu cũ có chủ rừng, không có công ty/MST
    const k1 = await kichHoatVoiDuLieuCu('ca1', [], true);
    const KHONG_NHAN = k => /không phải công ty của giấy phép này/.test(k.txt) && k.txt.includes(path.join(k.ud, CT1.MST)) && /Tạo dữ liệu mới cho công ty này/.test(k.txt);
    ok('TC-36 (1): giấy phép A + dữ liệu cũ chưa rõ chủ → báo dữ liệu đang có không phải của công ty giấy phép, đề xuất thư mục riêng <userData>/<MST>',
      KHONG_NHAN(k1), k1.txt.slice(0, 600));
    ok('TC-36 (1): tạo dữ liệu → hồ sơ A mới ở thư mục riêng có MST gốc A và UUID, KHÔNG chứa hồ sơ cũ',
      k1.moi && k1.moi.marker === CT1.MST && !!k1.moi.databaseId && k1.moiCoCu === false, JSON.stringify(k1.moi));
    ok('TC-36 (1): không vào được dữ liệu (không có #side, owners:list bị từ chối)', !k1.side && k1.owners && k1.owners.ok === false, JSON.stringify(k1.owners).slice(0, 160));
    ok('TC-36 (1): sau khi tạo hồ sơ A, tệp SQLite cũ vẫn giữ nguyên từng byte, vẫn chưa có MST gốc', bang(doc(k1.dbf), k1.goc) && CT.docDuLieu(k1.dbf).marker === null);
    ok('TC-36 (1): danh sách công ty: A trỏ vào thư mục riêng, không trỏ vào thư mục chứa dữ liệu cũ', dsCongTy(k1.ud).filter(x => x.mst === CT1.MST).every(x => path.resolve(k1.ud, x.dataDir || '.') === path.join(k1.ud, CT1.MST)) && dsCongTy(k1.ud).some(x => x.mst === CT1.MST), JSON.stringify(dsCongTy(k1.ud)));
    ok('TC-36 (1): không lỗi trang', k1.errs.length === 0, k1.errs.join(' | '));

    // (2) dữ liệu cũ có danh sách công ty lẫn MST khác
    const k2 = await kichHoatVoiDuLieuCu('ca2', [{ten: CT1.TenCty, mst: CT1.MST}, {ten: CT2.TenCty, mst: CT2.MST}]);
    ok('TC-36 (2): công ty trong dữ liệu lẫn MST khác → cũng không nhận, đề xuất thư mục riêng', KHONG_NHAN(k2) && !k2.side, k2.txt.slice(0, 600));
    ok('TC-36 (2): tệp SQLite giữ nguyên từng byte, chưa gắn MST, danh sách công ty không có A',
      bang(doc(k2.dbf), k2.goc) && CT.docDuLieu(k2.dbf).marker === null && !dsCongTy(k2.ud).some(x => x.mst === CT1.MST));

    // Đối chứng: dữ liệu cũ chỉ có công ty cùng MST A → được nhận và gắn MST
    const k0 = await kichHoatVoiDuLieuCu('ca0', [{ten: CT1.TenCty, mst: CT1.MST}]);
    ok('đối chứng: dữ liệu cũ chỉ có công ty cùng MST A → được nhận (không có cảnh báo "không phải công ty của giấy phép")',
      !/không phải công ty của giấy phép này/.test(k0.txt), k0.txt.slice(0, 300));

    // (3) Thêm công ty B, chọn thư mục chứa dữ liệu chưa rõ chủ
    const ud = path.join(base, 'ca3'), D1 = path.join(base, 'ca3-D1'), Dx = path.join(base, 'ca3-chua-ro');
    fs.mkdirSync(D1, {recursive: true});
    const gocX = taoCu(path.join(Dx, 'hakqn.sqlite'), []);
    const errs = [];
    let app = await launch(ud, {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
    await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1);
    await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000});
    await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn');
    await w.waitForSelector('#accountForm:visible', {timeout: 30000});
    await w.fill('#accountUser', admin.user); await w.fill('#accountPassword', admin.password); await w.fill('#accountConfirm', admin.confirm);
    await w.click('#accountForm button[type=submit]'); await w.waitForSelector('#side', {timeout: 30000});
    const ic = await w.evaluate(c => window.hak.installAdmin.create(c), install);
    if (!ic.ok) throw Error('installAdmin.create: ' + JSON.stringify(ic));
    const p = app.process(); const exited = new Promise(r => p.once('exit', r));
    await w.evaluate(() => window.hak.congTy.doi()).catch(() => {});
    await exited;
    app = await launch(ud, {HAKQN_PICK_DIR: Dx}); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
    await w.waitForSelector('#dsCongTy .muc', {timeout: 30000});
    const li = await w.evaluate(x => window.hak.installAdmin.login(x), install);
    if (!li.ok) throw Error('install login: ' + JSON.stringify(li));
    await w.reload(); await w.waitForSelector('#themBtn:not([disabled])', {timeout: 30000});
    await w.click('#themBtn'); await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2);
    await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000});
    await w.click('#chonThuMucBtn'); await sleep(1200);
    const chon3 = await w.innerText('#taoPanel');
    await w.click('#taoBtn').catch(() => {}); await sleep(2000);
    const txt3 = await w.evaluate(() => document.body.innerText);
    const truocDs = dsCongTy(ud).map(x => x.mst).sort().join(',');
    ok('TC-36 (3): thêm công ty B, chọn thư mục có dữ liệu chưa rõ chủ → báo không dùng được, không ghi đè',
      /không ghi đè/i.test(txt3) && /khác công ty/.test(txt3), txt3.slice(0, 500));
    ok('TC-36 (3): thư mục được chọn đúng là thư mục chứa dữ liệu chưa rõ chủ', chon3.includes(Dx), chon3.slice(0, 300));
    ok('TC-36 (3): dữ liệu chưa rõ chủ giữ nguyên từng byte, chưa gắn MST nào', bang(doc(path.join(Dx, 'hakqn.sqlite')), gocX) && CT.docDuLieu(path.join(Dx, 'hakqn.sqlite')).marker === null);
    ok('TC-36 (3): danh sách công ty không thêm B trỏ vào thư mục đó', !dsCongTy(ud).some(x => x.mst === CT2.MST && path.resolve(x.dataDir || '') === path.resolve(Dx)), JSON.stringify(dsCongTy(ud)) + ' trước=' + truocDs);
    await app.close();
    ok('TC-36 (3): không lỗi trang', errs.length === 0, errs.join(' | '));
  } catch (e) {
    fail++; console.log('LỖI  ngoại lệ: ' + (e && e.stack || e));
  }
  if (!process.env.KEEP_TC36) fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
function bang(a, b) { return !!a && !!b && a.equals(b); }
