'use strict';
/* Công ty trong giấy phép HAK và đối chiếu mã số thuế với dữ liệu trên máy, trong app thật (Electron, mã nguồn):
 * giấy phép thiếu thông tin công ty bị từ chối; kích hoạt ghi công ty và MST gốc vào dữ liệu; mở lại khớp; giấy phép MST khác bị chặn kèm lý do rõ;
 * cùng MST cập nhật tên; --hakqn-license-check thoát mã 2 khi lệch; Setup "cài mới" (--hakqn-install-mode=moi) thêm công ty của giấy phép như công ty mới
 * (khung tạo dữ liệu, <thư mục Setup>/<MST>), KHÔNG gắn dữ liệu của công ty khác sang giấy phép; MST đã có trong danh sách thì dùng lại mục đó.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-congty-giayphep.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const CT = require('../src/congtygp');
const CP = require('../src/capphep');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-ct-')), ud = path.join(base, 'ud');
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: '0901234567'};
const CT1_MOI = {...CT1, TenCty: 'CÔNG TY TNHH HAK QUẢNG NAM (ĐỔI TÊN)'};
const CT2 = {TenCty: 'CÔNG TY KHÁC', DiaChi: 'Đà Nẵng', MST: '0309999999', SDT: ''};
const taoFile = (wire, cfg) => taoFileGoc(wire, KHOA, {config: cfg});
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const env = (e = {}) => ({...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, ...e});
const launch = (extraArgs = [], e = {}) => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox', ...extraArgs], env: env(e)});
const chay = (extraArgs, e = {}) => new Promise(res => {
  const p = require('child_process').spawn(require('electron'), [root, '--no-sandbox', ...extraArgs], {stdio: 'ignore', env: env(e)});
  const t = setTimeout(() => { p.kill('SIGKILL'); res('quá giờ'); }, 60000);
  p.on('exit', c => { clearTimeout(t); res(c); });
});
const exitCode = app => new Promise(res => { const p = app.process(); if (p.exitCode !== null) res(p.exitCode); else p.on('exit', c => res(c)); });
const layMa = async w => { await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000}); return w.inputValue('#requestCode'); };
const guiGiayPhep = async (w, cfg) => {
  const wire = await layMa(w);
  await w.fill('#replyCode', maPhanHoi(wire, KHOA));
  await w.setInputFiles('#setupFile', {name: 'HAK-CaiDat.haksetup', mimeType: 'application/json', buffer: taoFile(wire, cfg)});
  await w.click('#activateBtn');
};
const duLieu = () => CT.docDuLieu(path.join(ud, 'hakqn.sqlite'));
// Read-only verification must release its SQLite handle immediately. A retained
// reader can keep WAL/SHM alive after Electron exits, especially on Windows,
// causing the legitimate Setup check-only fence to reject the next operation.
const docCongTyFixture = () => {
  const Database = require('better-sqlite3');
  const db = new Database(path.join(ud, 'hakqn.sqlite'), {readonly: true, fileMustExist: true});
  try { return JSON.parse(db.prepare('SELECT data FROM companies').get().data); }
  finally { db.close(); }
};

const lic = path.join(ud, 'license.haklic');
/* Lần mở đầu tiên với giấy phép có công ty, máy chuyển sang danh sách công ty (companies.json, file license-<MST>.haklic, giữ license.haklic.bak).
 * Các bước dưới giả lập máy một công ty: đọc giấy phép đang dùng, xóa hẳn (cả danh sách), hoặc đặt lại một file license.haklic như bản cũ. */
const dsFile = path.join(ud, 'companies.json');
const gpDangDung = () => { try { const ds = JSON.parse(fs.readFileSync(dsFile, 'utf8')); const it = ds.items.find(x => x.mst === ds.active); if (it) return path.join(ud, it.licenseFile); } catch (e) { /* chưa có danh sách */ } return lic; };
const xoaGiayPhep = () => { fs.rmSync(dsFile, {force: true}); if (fs.existsSync(ud)) fs.readdirSync(ud).filter(n => /^license.*\.haklic(\.bak)?$/.test(n)).forEach(n => fs.rmSync(path.join(ud, n), {force: true})); };
const datGiayPhep = buf => { xoaGiayPhep(); fs.writeFileSync(lic, buf); };
/* Nội dung license.haklic (dạng thường vì HAKQN_LICENSE_PLAIN=1) của giấy phép công ty cfg cho máy này */
const gpCu = cfg => { const s = CP.phienMoi('com.hakgroup.hakqn', MAY); return Buffer.from(JSON.stringify({v: 1, session: {wire: s.wire, secret: s.secret}, authorization: taoFile(s.wire, cfg).toString('base64')})); };

const admin = {user:'company-test-admin',password:'Company-Test-2026!',confirm:'Company-Test-2026!'};
const install = {user:'install-test-admin',password:'Install-Test-2026!',confirm:'Install-Test-2026!'};

async function openAddCompany(w) {
  await w.fill('#installUser', install.user);
  await w.fill('#installPassword', install.password);
  await w.click('#installLogin button[type="submit"]');
  await w.click('#themBtn');
  await w.waitForSelector('#requestCode');
}
const openCompany = async (w, setup, mst='4001234567', credentials=admin) => {
  await w.waitForSelector('#dsCongTy, #accountForm:visible, #side', {timeout:30000});
  if (await w.$('#dsCongTy')) {
    await w.waitForSelector('#dsCongTy .muc[data-mst="'+mst+'"]',{timeout:30000});
    ok('Launcher chặn đọc hồ sơ trước xác thực', !(await w.evaluate(()=>window.hak.owners.list())).ok);
    await w.click('#dsCongTy .muc[data-mst="'+mst+'"]');
    await w.click('#moBtn');
  }
  await w.waitForSelector('#accountForm:visible',{timeout:30000});
  ok('Tài khoản chưa xác thực: chặn đọc hồ sơ', !(await w.evaluate(()=>window.hak.owners.list())).ok);
  const status=await w.evaluate(()=>window.hak.account.status());
  if (setup && status.mode!=='setup') throw Error('Expected setup: '+JSON.stringify(status));
  await w.fill('#accountUser',credentials.user);
  await w.fill('#accountPassword',credentials.password);
  if(status.mode==='setup') await w.fill('#accountConfirm',admin.confirm);
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side',{timeout:30000});
};
(async () => {
  const errs = [];
  // ---- 1. giấy phép chưa có thông tin công ty (HTML chưa nhúng công ty cho app này): chạy như trước, chưa đối chiếu ----
  let app = await launch(), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode');
  await guiGiayPhep(w, {}); await w.waitForSelector('#side', {timeout: 30000});
  ok('giấy phép chưa có thông tin công ty: vẫn vào app như trước (chưa đối chiếu mã số thuế)', true);
  await w.waitForSelector('#dlgBox.on', {timeout: 15000}); const tbThieu = await w.innerText('#dlgBody');
  ok('giấy phép chưa có thông tin công ty: thông báo cho người dùng nhờ HAK cấp lại', /chưa có thông tin công ty/.test(tbThieu) && /cấp lại/.test(tbThieu), tbThieu.slice(0, 200));
  await w.click('#gpDong');
  await app.close();
  ok('giấy phép chưa có công ty: dữ liệu chưa ghi mã số thuế gốc', duLieu().marker === null);
  xoaGiayPhep();

  // ---- 2. công ty mới ----
  app = await launch(); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  await guiGiayPhep(w, {...CT1, MST: '123'}); await sleep(900);
  ok('MST không đúng dạng trong giấy phép: từ chối', (await w.$('#side')) === null && /[Mm]ã số thuế/.test(await w.innerText('#feedback')));
  await app.close(); xoaGiayPhep();
  app = await launch(); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  await guiGiayPhep(w, CT1); await openCompany(w,true);
  ok('giấy phép đủ công ty: vào giao diện làm việc', true);
  // Keep this fixture legacy until the explicit Install Admin scenarios below.
  await app.close();
  let du = duLieu();
  ok('dữ liệu ghi MST gốc theo giấy phép và có công ty mua hàng đúng tên, MST', du.marker === '4001234567' && du.companies.length === 1 && du.companies[0].ten === CT1.TenCty && du.companies[0].mst === '4001234567', JSON.stringify(du));
  app = await launch(); w = await app.firstWindow(); await openCompany(w,false);
  ok('mở lại: giấy phép khớp dữ liệu, qua Launcher và đăng nhập', (await w.$('#requestCode')) === null); await app.close();

  // ---- 2b. màn Công ty mua hàng: trường trùng với HTML cấp phép lấy theo giấy phép (khóa), các trường còn lại sửa và lưu tay ----
  app = await launch(); w = await app.firstWindow(); await openCompany(w,false);
  await w.click('#navDm'); await w.waitForSelector('#setTab_cty'); await w.click('#setTab_cty'); await w.waitForSelector('#ctyForm');
  const ro = k => w.$eval('#ctyForm [name=' + k + ']', e => e.readOnly);
  ok('màn công ty: tên, địa chỉ, MST, SĐT lấy từ giấy phép và bị khóa (chỉ đọc)', (await ro('ten')) && (await ro('diaChi')) && (await ro('mst')) && (await ro('sdt')));
  ok('màn công ty: giá trị đúng như giấy phép', (await w.inputValue('#ctyForm [name=ten]')) === CT1.TenCty && (await w.inputValue('#ctyForm [name=mst]')) === '4001234567' && (await w.inputValue('#ctyForm [name=sdt]')) === '0901234567');
  ok('màn công ty: người đại diện, chức vụ, fax, email, nơi lập, tọa độ sửa tay được', !(await ro('nguoiDaiDien')) && !(await ro('chucVu')) && !(await ro('fax')) && !(await ro('email')) && !(await ro('noiLap')) && !(await ro('nguoiLap')));
  ok('màn công ty: có thông báo giải thích trường lấy từ giấy phép', /giấy phép HAK/.test(await w.innerText('#ctyCard')));
  await w.fill('#ctyForm [name=nguoiDaiDien]', 'Nguyễn Văn A'); await w.fill('#ctyForm [name=chucVu]', 'Giám đốc'); await w.fill('#ctyForm [name=email]', 'a@example.com');
  await w.click('#ctyForm button[type=submit]'); await w.waitForTimeout(900);
  await app.close();
  du = duLieu();
  const ct0 = docCongTyFixture();
  ok('lưu tay các trường còn lại: có trong dữ liệu; các trường theo giấy phép giữ nguyên', ct0.nguoiDaiDien === 'Nguyễn Văn A' && ct0.chucVu === 'Giám đốc' && ct0.email === 'a@example.com' && ct0.ten === CT1.TenCty && ct0.mst === '4001234567' && Array.isArray(ct0.giayPhep), JSON.stringify(ct0));
  // sửa trái phép trực tiếp trong dữ liệu (ngoài giao diện): lần mở sau khôi phục theo giấy phép, trường sửa tay vẫn giữ
  // (TC-40: đường Store.save nay đồng bộ trường khóa theo giấy phép, nên mô phỏng sửa NGOÀI app bằng SQL trực tiếp vào dòng công ty)
  { const D = require('better-sqlite3'), db = new D(path.join(ud, 'hakqn.sqlite')); const r = db.prepare('SELECT id, data FROM companies LIMIT 1').get(); const o = JSON.parse(r.data); o.ten = 'TÊN SỬA TRÁI PHÉP'; o.diaChi = 'Địa chỉ sai';
    db.prepare('UPDATE companies SET data=?, ten=? WHERE id=?').run(JSON.stringify(o), o.ten, r.id); db.close(); }
  app = await launch(); w = await app.firstWindow(); await openCompany(w,false); await app.close();
  const ct1 = docCongTyFixture();
  ok('sửa trái phép tên/địa chỉ trong dữ liệu: mở lại được khôi phục theo giấy phép, người đại diện sửa tay giữ nguyên', ct1.ten === CT1.TenCty && ct1.diaChi === CT1.DiaChi && ct1.nguoiDaiDien === 'Nguyễn Văn A', JSON.stringify(ct1));
  // TC-40: sửa trường khóa trực tiếp qua IPC db:save / db:saveDelta (không qua giao diện): tầng lưu đồng bộ theo giấy phép, ghi nhật ký kiểm toán; trường không khóa vẫn lưu
  {
    app = await launch(); w = await app.firstWindow(); await openCompany(w, false);
    const rIpc = await w.evaluate(() => { const L = window.hak.loadSync(); const d = L.db, id = Object.keys(d.congTy)[0];
      Object.assign(d.congTy[id], {ten: 'IPC SỬA TÊN', mst: '0309999999', sdt: '0000000000', giayPhep: [], ghiChu: 'ghi chú hợp lệ qua IPC'}); return window.hak.save(d); });
    const rDel = await w.evaluate(() => { const d = window.hak.loadSync().db; d.congTy = {}; return window.hak.save(d); });
    await app.close();
    const ctIpc = docCongTyFixture(), logTxt = fs.readFileSync(path.join(ud, 'logs', 'app.log'), 'utf8');
    ok('TC-40: IPC db:save sửa tên/MST/SĐT/danh sách khóa → đồng bộ theo giấy phép (không ghi), trả khoaDongBo', rIpc.ok === true && rIpc.khoaDongBo >= 1 && ctIpc.ten === CT1.TenCty && ctIpc.mst === '4001234567' && ctIpc.sdt === '0901234567' && JSON.stringify(ctIpc.giayPhep) === JSON.stringify(['ten', 'diaChi', 'mst', 'sdt']), JSON.stringify({rIpc, ctIpc}).slice(0, 400));
    ok('TC-40: trường không khóa (ghi chú) gửi cùng lần đó vẫn được lưu', ctIpc.ghiChu === 'ghi chú hợp lệ qua IPC', JSON.stringify(ctIpc));
    ok('TC-40: IPC db:save bỏ công ty theo giấy phép → công ty vẫn còn, MST gốc không đổi', rDel.ok === true && duLieu().companies.length === 1 && duLieu().marker === '4001234567', JSON.stringify(rDel));
    ok('TC-40: nhật ký kiểm toán ghi lần bị chặn (AUDIT TRUONG_KHOA, kênh db:save)', /WARN AUDIT TRUONG_KHOA .*"kenh":"db:save".*dong-bo-truong-khoa/.test(logTxt) && /AUDIT TRUONG_KHOA .*giu-cong-ty/.test(logTxt), logTxt.split('\n').filter(l => /AUDIT/.test(l)).join(' | ').slice(0, 300));
  }

  // ---- 3. giấy phép của công ty khác (MST khác) với dữ liệu hiện có ----
  const luuCt1 = fs.readFileSync(gpDangDung()); xoaGiayPhep();
  app = await launch(); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  await guiGiayPhep(w, CT2);
  // máy chưa có danh sách công ty, dữ liệu trên máy của công ty khác: đề nghị tạo dữ liệu mới cho công ty của giấy phép (hoặc Hủy, nhờ HAK cấp lại)
  await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000});
  const fb = await w.innerText('#taoLyDo');
  ok('giấy phép MST khác dữ liệu trên máy: không mở app, nêu rõ cả hai MST, đề nghị tạo dữ liệu mới hoặc cấp lại', (await w.$('#side')) === null && /0309999999/.test(await w.innerText('#taoPanel')) && /4001234567/.test(fb) && /cấp giấy phép/.test(fb) && /Tạo dữ liệu mới/.test(fb), fb.slice(0, 300));
  await w.click('#huyTaoBtn'); await w.waitForSelector('#activateForm:visible', {timeout: 10000});
  await app.close();
  app = await launch(); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  ok('mở lại sau khi Hủy: vẫn ở màn kích hoạt, không lưu giấy phép của công ty khác', (await w.$('#side')) === null && !fs.readdirSync(ud).some(n => /\.haklic$/.test(n)) && !fs.existsSync(dsFile), fs.readdirSync(ud).join(','));
  await app.close();
  du = duLieu();
  ok('dữ liệu không bị đổi khi giấy phép sai công ty (MST gốc và danh mục công ty giữ nguyên)', du.marker === '4001234567' && du.companies.length === 1);
  const luuCt2 = gpCu(CT2);   // giấy phép CT2 đã lưu kiểu máy một công ty (license.haklic) cho các bước dòng lệnh dưới

  // máy một công ty đã lưu giấy phép của công ty khác (license.haklic, bản cũ): mở app vẫn bị chặn kèm lý do
  datGiayPhep(luuCt2);
  app = await launch(); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  ok('giấy phép đã lưu của công ty khác: mở app vẫn bị chặn và hiện lý do lệch mã số thuế', (await w.$('#side')) === null && /khác mã số thuế/.test(await w.innerText('#reason')), (await w.innerText('#reason')).slice(0, 200));
  await app.close();

  // ---- 4. --hakqn-license-check ----
  let c = await chay(['--hakqn-license-check', '--hakqn-install-mode=capnhat']);
  ok('--hakqn-license-check (cập nhật) giấy phép khác công ty của dữ liệu: thoát mã 2', c === 2, String(c));
  datGiayPhep(luuCt1);
  c = await chay(['--hakqn-license-check', '--hakqn-install-mode=capnhat']);
  ok('--hakqn-license-check (cập nhật) giấy phép khớp dữ liệu: thoát mã 0', c === 0, String(c));

  // ---- 5. cùng MST, thông tin mới: cập nhật tên công ty ----
  xoaGiayPhep();
  app = await launch(); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  await guiGiayPhep(w, CT1_MOI); await openCompany(w,false);
  await w.waitForSelector('#dlgBox.on', {timeout: 15000}); const tb = await w.innerText('#dlgBody');
  ok('cùng MST, giấy phép đổi tên: hiện thông báo cho người dùng nêu tên cũ → tên mới (không chỉ ghi nhật ký)', /đã đổi thông tin công ty/.test(tb) && tb.includes(CT1.TenCty) && tb.includes(CT1_MOI.TenCty), tb.slice(0, 300));
  await w.click('#gpDong'); await w.waitForTimeout(300);
  ok('bấm Đã hiểu: hộp thông báo đóng', !(await w.$('#dlgBox.on')));
  await app.close();
  du = duLieu();
  ok('giấy phép cấp lại cùng MST, đổi tên: nhận, cập nhật tên công ty, không thêm công ty trùng', du.companies.length === 1 && du.companies[0].ten === CT1_MOI.TenCty && du.marker === '4001234567', JSON.stringify(du.companies));

  // ---- 6. Setup "cài mới" (--hakqn-install-mode=moi): công ty của giấy phép được thêm như công ty MỚI, dữ liệu của công ty khác KHÔNG bị gắn sang (không hỏi xác nhận) ----
  const dbD = path.join(ud, 'hakqn.sqlite'), bamD = () => crypto.createHash('sha256').update(fs.readFileSync(dbD)).digest('hex');
  const docDs = () => { try { return JSON.parse(fs.readFileSync(dsFile, 'utf8')); } catch (e) { return null; } };
  const DS = path.join(base, 'setup-du-lieu'); fs.mkdirSync(DS, {recursive: true});
  // 6a. máy một công ty đã lưu giấy phép của công ty khác (CT2), dữ liệu của CT1, chưa có danh sách: không gắn dữ liệu CT1 sang CT2
  datGiayPhep(luuCt2);
  const bam6 = bamD();
  c = await chay(['--hakqn-license-check', '--hakqn-install-mode=capnhat']);
  ok('trước khi cài mới: cập nhật vẫn bị chặn (mã 2)', c === 2, String(c));
  c = await chay(['--hakqn-license-check', '--hakqn-install-mode=moi'], {HAKQN_CONFIRM_DEFAULT: '1'});
  ok('--hakqn-license-check cài mới, giấy phép khác công ty của dữ liệu: không hỏi gắn dữ liệu sang công ty khác, thoát mã 2 (Setup chuyển sang màn kích hoạt)', c === 2, String(c));
  ok('cài mới: dữ liệu của CT1 không bị gắn sang CT2 (MST gốc giữ nguyên, file dữ liệu không đổi một byte), không tạo danh sách', duLieu().marker === '4001234567' && bamD() === bam6 && !fs.existsSync(dsFile), duLieu().marker);
  app = await launch(['--hakqn-activate-install', '--hakqn-install-mode=moi'], {HAKQN_CONFIRM_DEFAULT: '1'}); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  ok('Setup cài mới mở màn kích hoạt: nêu lý do giấy phép đã lưu khác mã số thuế dữ liệu', /khác mã số thuế/.test(await w.innerText('#reason')), (await w.innerText('#reason')).slice(0, 200));
  await guiGiayPhep(w, CT2);
  await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000});
  const ly6 = await w.innerText('#taoLyDo');
  ok('Setup cài mới, giấy phép CT2 trên máy có dữ liệu CT1 (không có giấy phép CT1): hiện khung tạo dữ liệu cho công ty mới, dữ liệu cũ giữ nguyên', /0309999999/.test(await w.innerText('#taoPanel')) && /4001234567/.test(ly6) && /Tạo dữ liệu mới/.test(ly6), ly6.slice(0, 300));
  await app.close();
  ok('đóng Setup ở khung tạo dữ liệu: dữ liệu CT1 không đổi một byte, không có danh sách', bamD() === bam6 && duLieu().marker === '4001234567' && !fs.existsSync(dsFile));
  // 6b. giấy phép CT1 hợp lệ (máy cũ): cài mới chuyển máy cũ sang danh sách như thường, không đổi dữ liệu
  datGiayPhep(luuCt1);
  c = await chay(['--hakqn-license-check', '--hakqn-install-mode=moi'], {HAKQN_CONFIRM_DEFAULT: '0'});
  ok('check-only, giấy phép khớp: thoát mã 0, chưa tạo Registry và dữ liệu không đổi',
    c === 0 && !fs.existsSync(dsFile) && bamD() === bam6, String(c));
  c = await chay(['--hakqn-activate-install', '--hakqn-install-mode=moi']);
  const ds6 = docDs();
  ok('kích hoạt, giấy phép khớp: thoát mã 0, chuyển máy cũ sang danh sách CT1 và giữ dữ liệu',
    c === 0 && !!ds6 && ds6.items.length === 1 && ds6.items[0].mst === '4001234567' && bamD() === bam6, String(c) + ' ' + JSON.stringify(ds6));
  // Finish the legacy fixture, then establish independent installation credentials.
  app=await launch(); w=await app.firstWindow(); await openCompany(w,false);
  const createdInstall=await w.evaluate(x=>window.hak.installAdmin.create(x),install);
  ok('Admin công ty thiết lập quản trị bản cài độc lập',createdInstall.ok,JSON.stringify(createdInstall));
  await app.close();
  const afterInstallHash=bamD();
  // 6c. Setup must not add a second company without installation authorization.
  fs.writeFileSync(path.join(ud, 'license-4001234567.haklic'), 'hỏng');
  c = await chay(['--hakqn-license-check', '--hakqn-install-mode=moi', '--hakqn-data-dir=' + DS], {HAKQN_CONFIRM_DEFAULT: '1'});
  ok('--hakqn-license-check cài mới, giấy phép không dùng được: thoát mã 1', c === 1, String(c));
  app = await launch(['--hakqn-activate-install', '--hakqn-install-mode=moi', '--hakqn-data-dir=' + DS]); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  const setupWire=await layMa(w);
  const deniedSetup=await w.evaluate(({reply,file})=>window.hak.license.submit(reply,new Uint8Array(file)),{reply:maPhanHoi(setupWire,KHOA),file:[...taoFile(setupWire,CT2)]});
  ok('Setup không xác thực Install Admin: từ chối thêm công ty', !deniedSetup.ok && deniedSetup.code==='INSTALL_ADMIN_REQUIRED', JSON.stringify(deniedSetup));
  await app.close();
  ok('Setup bị từ chối: danh sách và dữ liệu cũ giữ nguyên',docDs().items.length===1 && !fs.existsSync(path.join(DS,'0309999999')) && bamD()===afterInstallHash);
  // Authorized addition uses the launcher, not a second installer activation.
  app=await launch(['--hakqn-data-dir='+DS]); w=await app.firstWindow();
  await w.waitForSelector('#dsCongTy .muc[data-mst="4001234567"]',{timeout:30000});
  const blockedAdd=await w.evaluate(()=>window.hak.congTy.them());
  ok('Launcher chưa xác thực: không thêm được công ty',!blockedAdd.ok,JSON.stringify(blockedAdd));
  await openAddCompany(w);
  await guiGiayPhep(w,CT2);
  await w.waitForSelector('#taoPanel:not([hidden])',{timeout:20000});
  ok('Thêm công ty với thư mục chỉ định: đúng <thư mục>/0309999999, không có nút chọn thư mục', (await w.innerText('#taoThuMuc')).includes(path.join(DS,'0309999999')) && !(await w.$('#chonThuMucBtn:visible')),await w.innerText('#taoThuMuc'));
  await w.click('#taoBtn');
  await openCompany(w,true,'0309999999');
  await app.close();
  const dsAfterAdd = docDs();
  ok('Thêm công ty đã xác thực: dữ liệu CT2 gắn MST CT2', CT.docDuLieu(path.join(DS,'0309999999','hakqn.sqlite')).marker==='0309999999');
  ok('Danh sách có CT1 và CT2, CT2 đang dùng đúng thư mục', dsAfterAdd.items.length===2 && dsAfterAdd.active==='0309999999' && dsAfterAdd.items.some(x=>x.mst==='4001234567'&&!x.dataDir) && dsAfterAdd.items.some(x=>x.mst==='0309999999'&&x.dataDir===path.join(DS,'0309999999')),JSON.stringify(dsAfterAdd));
  ok('Dữ liệu CT1 không bị gắn sang CT2 và không đổi byte',duLieu().marker==='4001234567'&&bamD()===afterInstallHash);
  app=await launch();w=await app.firstWindow();
  await w.waitForSelector('#dsCongTy .muc[data-mst="0309999999"]',{timeout:30000});
  ok('Launcher hiển thị cả hai công ty và settings trỏ CT2',!!(await w.$('#dsCongTy .muc[data-mst="4001234567"]')) && JSON.parse(fs.readFileSync(path.join(ud,'settings.json'),'utf8')).dataDir===path.join(DS,'0309999999'));
  // 7. Renew existing CT1 only after authenticated installation administration.
  const lockedRenew=await w.evaluate(()=>window.hak.renewal.request('4001234567'));
  ok('Chưa xác thực: từ chối gia hạn CT1',!lockedRenew.ok);
  const adminLogin=await w.evaluate(x=>window.hak.installAdmin.login(x),install);
  if(!adminLogin.ok) throw Error(JSON.stringify(adminLogin));
  let reqRenew=await w.evaluate(()=>window.hak.renewal.request('4001234567'));
  if(!reqRenew.ok||!reqRenew.wire) throw Error(JSON.stringify(reqRenew));
  const sendRenew=cfg=>w.evaluate(({reply,file})=>window.hak.renewal.submit(reply,new Uint8Array(file)),{reply:maPhanHoi(reqRenew.wire,KHOA),file:[...taoFile(reqRenew.wire,cfg)]});
  const wrongRenew=await sendRenew(CT2);
  ok('Gia hạn CT1 bằng giấy phép CT2 bị từ chối, không ghi đè',!wrongRenew.ok && wrongRenew.code==='GP_LECH_MST' && fs.readFileSync(path.join(ud,'license-4001234567.haklic'),'utf8')==='hỏng',JSON.stringify(wrongRenew));
  // TC-07 (đợt 8): gia hạn lỗi và hủy gia hạn qua IPC thật không đổi SQLite hay giấy phép cũ; sau hủy, phản hồi của phiên đã hủy không dùng được
  const lic1=path.join(ud,'license-4001234567.haklic'), lic1Truoc=fs.readFileSync(lic1), db1Truoc=bamD(), dsTruoc=fs.readFileSync(dsFile);
  const tmpLic=()=>fs.readdirSync(ud).filter(n=>/\.tmp$/.test(n));
  ok('TC-07: gia hạn lỗi (sai MST) không đổi SQLite, danh sách công ty và giấy phép cũ; không tệp tạm',bamD()===db1Truoc && lic1Truoc.equals(fs.readFileSync(lic1)) && dsTruoc.equals(fs.readFileSync(dsFile)) && tmpLic().length===0);
  const huy=await w.evaluate(()=>window.hak.renewal.cancel());
  ok('TC-07: renewal.cancel trả ok',huy.ok===true,JSON.stringify(huy));
  const sauHuy=await sendRenew(CT1_MOI);
  ok('TC-07: sau khi hủy, phản hồi + giấy phép hợp lệ của phiên đã hủy bị từ chối (forbidden), giấy phép cũ nguyên byte, SQLite không đổi',!sauHuy.ok && lic1Truoc.equals(fs.readFileSync(lic1)) && bamD()===db1Truoc && tmpLic().length===0,JSON.stringify(sauHuy));
  const huyHaiLan=await w.evaluate(()=>window.hak.renewal.cancel());
  ok('TC-07: hủy lần hai (không có phiên) không lỗi, không đổi dữ liệu',huyHaiLan.ok===true && lic1Truoc.equals(fs.readFileSync(lic1)),JSON.stringify(huyHaiLan));
  reqRenew=await w.evaluate(()=>window.hak.renewal.request('4001234567'));
  if(!reqRenew.ok||!reqRenew.wire) throw Error(JSON.stringify(reqRenew));
  const renewed=await sendRenew(CT1_MOI);
  ok('Gia hạn CT1 đúng MST sau xác thực thành công',renewed.ok && fs.readFileSync(path.join(ud,'license-4001234567.haklic'),'utf8')!=='hỏng',JSON.stringify(renewed));
  const ct2License=path.join(ud,'license-'+CT2.MST+'.haklic');
  const ct2LicenseBefore=fs.readFileSync(ct2License), ct2RegistryBefore=fs.readFileSync(dsFile);
  const requestRenewal=mst=>w.evaluate(value=>window.hak.renewal.request(value),mst);
  const responseA=await requestRenewal(CT1.MST), requestB=await requestRenewal(CT2.MST);
  const submitSigned=({wire},config)=>w.evaluate(({reply,file})=>window.hak.renewal.submit(reply,new Uint8Array(file)),
    {reply:maPhanHoi(wire,KHOA),file:[...taoFile(wire,config)]});
  if(!responseA.ok||!requestB.ok)throw Error('Không tạo được yêu cầu QA đã ký cho A/B.');
  const wrongSession=await submitSigned(responseA,CT1_MOI);
  ok('TC-02: phản hồi HAKA4 đã ký của A không dùng được với yêu cầu B',!wrongSession.ok);
  const freshB=await requestRenewal(CT2.MST);
  if(!freshB.ok)throw Error('Không tạo được yêu cầu QA mới cho B.');
  const wrongCompany=await submitSigned(freshB,CT1_MOI);
  ok('TC-02: payload đã ký ghi MST A bị từ chối; giữ từng byte giấy phép B và Registry',
    !wrongCompany.ok&&wrongCompany.code==='GP_LECH_MST'&&
    ct2LicenseBefore.equals(fs.readFileSync(ct2License))&&ct2RegistryBefore.equals(fs.readFileSync(dsFile)));
  await w.reload(); await openCompany(w,false,CT2.MST);
  ok('TC-02: giấy phép B trước đó vẫn mở được hồ sơ B',await w.isVisible('#side'));
  await app.close();
  app=await launch();w=await app.firstWindow();
  await openCompany(w,false,CT1.MST);await app.close();
  const dsAfterRenewal = docDs();
  ok('Gia hạn không tạo mục trùng hoặc thư mục CT1 mới', dsAfterRenewal.items.length===2 && dsAfterRenewal.active==='4001234567' && !dsAfterRenewal.items.find(x=>x.mst==='4001234567').dataDir && !fs.existsSync(path.join(DS,'4001234567')),JSON.stringify(dsAfterRenewal));
  ok('Gia hạn giữ MST gốc CT1',duLieu().marker==='4001234567');
  // Three real licensed company profiles, distinct databases and process launches.
  const CT3={...CT2,TenCty:'CÔNG TY TEST C',MST:'0312345678'};
  app=await launch(['--hakqn-data-dir='+DS]);w=await app.firstWindow();
  await w.waitForSelector('#dsCongTy');
  await openAddCompany(w);await guiGiayPhep(w,CT3);
  await w.waitForSelector('#taoPanel:not([hidden])');await w.click('#taoBtn');
  await openCompany(w,true,CT3.MST);await app.close();
  const profiles=[{mst:CT1.MST,file:path.join(ud,'hakqn.sqlite')},{mst:CT2.MST,file:path.join(DS,CT2.MST,'hakqn.sqlite')},{mst:CT3.MST,file:path.join(DS,CT3.MST,'hakqn.sqlite')}];
  const StoreABC=require('../src/store').Store;
  for(const [i,p] of profiles.entries()){
    const s=new StoreABC(p.file);try{const d=s.load();d.rs={['abc'+i]:{id:'abc'+i,info:{ma:'ABC'+i,ten:'TEST OWNER '+i,cccd:'04900000000'+i},forests:{}}};s.save(d);p.uuid=CT.docTuDb(s.db).databaseId;}finally{s.close();}
  }
  ok('A B C: three distinct database UUIDs',new Set(profiles.map(p=>p.uuid)).size===3);
  const backupByCompany=new Map(), seenDrafts=new Set(), members=profiles.map((p,i)=>({user:'abc-member-'+i,password:'ABC-Test-2026-'+i,confirm:'ABC-Test-2026-'+i,role:['view','entry','admin'][i]}));
  for(const i of [0,1,2,0]){
    const p=profiles[i];app=await launch();w=await app.firstWindow();await openCompany(w,false,p.mst);
    const ownerDraft=JSON.stringify({congTy:p.mst,proof:'owner '+i});
    const draft=await w.evaluate(()=>window.hak.draft.read());
    ok('A B C A: draft belongs to active database and owner',draft.ok&&draft.data===(seenDrafts.has(i)?ownerDraft:null));
    const wroteDraft=await w.evaluate(value=>window.hak.draft.write(value),ownerDraft);
    ok('A B C A: owner can write scoped draft',wroteDraft.ok);
    seenDrafts.add(i);
    const result=await w.evaluate(()=>window.hak.owners.list());
    ok('A B C A: isolated owner list '+p.mst,result.ok&&result.owners.length===1&&result.owners[0].id==='abc'+i,JSON.stringify(result));
    let users=await w.evaluate(()=>window.hak.account.users.list());
    if(!users.users?.some(u=>u.user===members[i].user)){
      const added=await w.evaluate(c=>window.hak.account.users.add(c),members[i]);ok('create scoped member '+p.mst,added.ok,JSON.stringify(added));
    }
    users=await w.evaluate(()=>window.hak.account.users.list());
    ok('A B C A: isolated member registry '+p.mst,users.ok&&users.users.some(u=>u.user===members[i].user&&u.role===members[i].role)&&members.every((m,j)=>j===i||!users.users.some(u=>u.user===m.user)));
    const made=await w.evaluate(()=>window.hak.saoLuu.autoNow());
    ok('A B C A: auto backup '+p.mst,made.ok,JSON.stringify(made));
    const listed=await w.evaluate(()=>window.hak.saoLuu.list());
    ok('A B C A: own backup list '+p.mst,listed.ok&&Array.isArray(listed.items)&&listed.items.length>0,JSON.stringify(listed).slice(0,300));
    if(!listed.ok||!listed.items?.length)throw Error('Missing backup fixture');
    const ownFiles=new Set(listed.items.map(x=>x.file));
    for(const [other,files] of backupByCompany)if(other!==p.mst){
      ok('A B C A: no foreign backup paths '+p.mst+' / '+other,files.every(file=>!ownFiles.has(file)));
      const denied=await w.evaluate(file=>window.hak.saoLuu.verify(file),files[0]);
      ok('A B C A: foreign backup IPC denied '+p.mst+' / '+other,!denied.ok);
    }
    backupByCompany.set(p.mst,[...ownFiles]);
    await app.close();
    ok('A B C A: stable UUID '+p.mst,CT.docDuLieu(p.file).databaseId===p.uuid);
  }
  for(const i of [0,1,2,0]){
    app=await launch();w=await app.firstWindow();await openCompany(w,false,profiles[i].mst,members[i]);
    const status=await w.evaluate(()=>window.hak.account.status());
    ok('A B C A: member role '+profiles[i].mst,status.unlocked&&status.user===members[i].user&&status.role===members[i].role);
    const memberDraft=await w.evaluate(()=>window.hak.draft.read());
    ok('member cannot see owner draft',members[i].role==='view'?!memberDraft.ok:memberDraft.ok&&memberDraft.data===null);
    if (members[i].role==='view') {
      const write=await w.evaluate(()=>window.hak.draft.write('{}'));
      ok('view role cannot write draft through IPC',!write.ok);
    }
    const denied=await w.evaluate(()=>window.hak.account.users.list());ok('member cannot manage owner registry',!denied.ok);
    if(i!==2){const deniedRestore=await w.evaluate(()=>window.hak.saoLuu.restore('not-a-backup'));ok('non-admin cannot restore',!deniedRestore.ok);}
    await app.close();
  }
  // Exercise actual IPC and credential windows. Stub only the OS-native dialog response.
  const ext=path.join(base,'legacy-external.sqlite');
  {const s=new StoreABC(ext);try{const d=s.load();d.rs={recovered:{id:'recovered',info:{ma:'REC',ten:'RECOVERED TEST',cccd:'049000000009'},forests:{}}};s.save(d);CT.ganVaoStore(s,CT.docCauHinh(CT1));s.db.prepare('UPDATE meta SET value=? WHERE key=?').run(JSON.stringify({mst:CT1.MST,ten:CT1.TenCty}),CT.KEY);}finally{s.close();}}
  app=await launch([], {HAKQN_RESTORE_FILE:ext});w=await app.firstWindow();await openCompany(w,false,CT1.MST);
  const nextPrompt=()=>app.waitForEvent('window',{timeout:20000});
  const authenticatePrompt=async(wait,mode='correct')=>{
    const prompt=await wait;
    await prompt.waitForSelector('#adminUser');
    if(mode==='cancel'){await prompt.click('#adminCancel').catch(e=>{if(!/closed|destroyed|detached/i.test(e.message))throw e;});return;}   // cửa sổ xác thực tự đóng ngay khi bấm Hủy; kết quả được kiểm bằng các assertion sau
    await prompt.fill('#adminUser',admin.user);await prompt.fill('#adminPassword',mode==='wrong'?'Incorrect-Test-Password!':admin.password);await prompt.click('#adminSubmit');
  };
  const pickWindow=nextPrompt(),pickPromise=w.evaluate(()=>window.hak.restorePick());await authenticatePrompt(pickWindow);const picked=await pickPromise;
  ok('external legacy staged, not applied',picked.ok&&picked.exceptionalRecovery===true,JSON.stringify(picked));
  if(!picked.ok)throw Error(JSON.stringify(picked));
  const originalOwners=await w.evaluate(()=>window.hak.owners.list());
  await app.evaluate(({dialog})=>{const orig=dialog.showMessageBox;dialog.showMessageBox=async(...args)=>{const opts=args[args.length-1];if(opts.message?.startsWith('Phục hồi đặc biệt:')){global.__recoveryDialog=opts;return {response:global.__recoveryResponse||0};}return orig.apply(dialog,args);};});
  const cancelWindow=nextPrompt(),cancelPromise=w.evaluate(f=>window.hak.saoLuu.restore(f),picked.file);await authenticatePrompt(cancelWindow);const canceled=await cancelPromise;
  const shown=await app.evaluate(()=>global.__recoveryDialog);
  ok('native recovery confirmation defaults to cancel and shows identity/hash',shown?.defaultId===0&&shown?.cancelId===0&&shown.detail.includes(CT1.MST)&&shown.detail.includes(profiles[0].uuid)&&/SHA-256/.test(shown.detail));
  ok('cancel exceptional restore leaves owners unchanged',canceled.ok&&canceled.canceled&&JSON.stringify(await w.evaluate(()=>window.hak.owners.list()))===JSON.stringify(originalOwners),JSON.stringify(canceled));
  const sameOwners=async()=>JSON.stringify(await w.evaluate(()=>window.hak.owners.list()))===JSON.stringify(originalOwners);
  await app.evaluate(()=>{global.__recoveryResponse=1;});
  const restoreWith=async mode=>{
    const first=nextPrompt(),pending=w.evaluate(f=>window.hak.saoLuu.restore(f),picked.file);
    const firstWindow=await first;
    const second=nextPrompt(); // subscribe before first authentication can complete
    await authenticatePrompt(Promise.resolve(firstWindow));
    await authenticatePrompt(second,mode);
    return pending;
  };
  // During the first credential prompt, a competing switch request must fail closed.
  const busyWindow=nextPrompt(),busyRestore=w.evaluate(f=>window.hak.saoLuu.restore(f),picked.file);
  const busyPrompt=await busyWindow;await busyPrompt.waitForSelector('#adminUser');
  const switchAttempt=await w.evaluate(()=>window.hak.congTy.doi());
  ok('company switch blocked while recovery authentication pending',!switchAttempt.ok&&switchAttempt.code==='DANG_BAN',JSON.stringify(switchAttempt));
  await authenticatePrompt(Promise.resolve(busyPrompt),'cancel');
  const busyResult=await busyRestore;
  ok('blocked switch and canceled authentication leave owners unchanged',!busyResult.ok&&await sameOwners());
  const aborted=await restoreWith('cancel');
  ok('cancel second admin prompt leaves data unchanged',!aborted.ok&&await sameOwners(),JSON.stringify(aborted));
  const rejected=await restoreWith('wrong');
  ok('wrong password at second admin prompt leaves data unchanged',!rejected.ok&&await sameOwners(),JSON.stringify(rejected));
  const accepted=await restoreWith('correct');
  const restored=await w.evaluate(()=>window.hak.owners.list());
  ok('confirmed legacy recovery applies only after second admin authentication',accepted.ok&&restored.ok&&restored.owners.length===1&&restored.owners[0].id==='recovered',JSON.stringify(accepted).slice(0,300));
  await app.close();
  ok('exceptional restore preserves target UUID',CT.docDuLieu(profiles[0].file).databaseId===profiles[0].uuid);
  // ---- 8. dữ liệu có sẵn công ty cùng MST nhưng chưa ghi MST gốc: nhận và báo cho người dùng ----
  fs.rmSync(ud, {recursive: true, force: true}); fs.mkdirSync(ud, {recursive: true});
  { const Store = require('../src/store').Store, st = new Store(path.join(ud, 'hakqn.sqlite')); const d = st.load();
    d.congTy = {k1: {id: 'k1', ten: 'CTY GHI TAY', mst: '4001234567', diaChi: 'cũ', diaChiGiao: [], lat: null, lng: null}}; st.save(d); st.close(); }
  ok('dữ liệu cũ chưa có MST gốc (có công ty cùng MST)', duLieu().marker === null && duLieu().companies.length === 1);
  app = await launch(); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
  await guiGiayPhep(w, CT1); await openCompany(w,true);
  await w.waitForSelector('#dlgBox.on', {timeout: 15000}); const tb2 = await w.innerText('#dlgBody');
  ok('lần đầu gắn MST vào dữ liệu có sẵn: hiện thông báo cho người dùng (nêu MST và công ty)', /chưa ghi mã số thuế/.test(tb2) && tb2.includes('4001234567') && /đã đổi thông tin công ty/.test(tb2), tb2.slice(0, 400));
  await app.close();
  ok('sau đó đã ghi MST gốc', duLieu().marker === '4001234567');
  app = await launch(); w = await app.firstWindow(); await openCompany(w,false); await w.waitForTimeout(800);
  ok('mở lại: thông báo chỉ hiện một lần (không lặp lại)', !(await w.$('#dlgBox.on'))); await app.close();

  // ---- 9. giữa phiên chọn thư mục dữ liệu của công ty KHÁC: bị từ chối, không ghi đè mã số thuế gốc của dữ liệu kia, cấu hình cũ giữ nguyên ----
  const Store9 = require('../src/store').Store, lamDuLieu = (dir, cfg) => { fs.mkdirSync(dir, {recursive: true}); const st = new Store9(path.join(dir, 'hakqn.sqlite')); st.save({v: 2, rs: {}}); CT.ganVaoStore(st, CT.docCauHinh(cfg)); st.close(); };
  const khac = path.join(base, 'du-lieu-cong-ty-khac'), cung = path.join(base, 'du-lieu-cung-cong-ty');
  lamDuLieu(khac, CT2); lamDuLieu(cung, CT1);
  app = await launch([], {HAKQN_PICK_DIR: khac}); w = await app.firstWindow(); await openCompany(w,false);
  const r9 = await w.evaluate(() => window.hak.data.pickOther());
  ok('chọn thư mục dữ liệu của công ty khác (MST khác giấy phép): từ chối, nêu lý do mã số thuế', r9.ok === false && /mã số thuế/.test(r9.error || ''), JSON.stringify(r9).slice(0, 300));
  await app.close();
  ok('dữ liệu của công ty kia không bị ghi đè mã số thuế gốc', CT.docDuLieu(path.join(khac, 'hakqn.sqlite')).marker === '0309999999');
  app = await launch(); w = await app.firstWindow(); await openCompany(w,false);
  const st9 = await w.evaluate(() => window.hak.settings.get());
  ok('sau khi bị từ chối: cấu hình về như cũ (vẫn dùng thư mục dữ liệu mặc định), app mở bình thường', st9.ok && !st9.settings.customData, JSON.stringify(st9).slice(0, 200)); await app.close();
  app = await launch([], {HAKQN_PICK_DIR: cung}); w = await app.firstWindow(); await openCompany(w,false);
  const r9b = await w.evaluate(() => window.hak.data.pickOther());
  ok('chọn thư mục cùng MST khác UUID: từ chối, giữ nguyên định danh đăng ký', r9b.ok === false && /định danh/.test(r9b.error || ''), JSON.stringify(r9b).slice(0, 300)); await app.close();
  const moved=path.join(base,'du-lieu-di-chuyen-cung-uuid');
  fs.mkdirSync(moved,{recursive:true});
  // Copy the existing registered database after closing its connection; this is relocation, not a new identity.
  const source=path.join(ud,'hakqn.sqlite'), target=path.join(moved,'hakqn.sqlite');
  const binding=CT.docDuLieu(source), other=CT.docDuLieu(path.join(cung,'hakqn.sqlite'));
  ok('hai database cùng MST độc lập có UUID khác nhau', !!binding.databaseId && !!other.databaseId && binding.databaseId!==other.databaseId);
  const Database=require('better-sqlite3'), db9=new Database(source,{fileMustExist:true});
  try {await db9.backup(target);} finally {db9.close();}
  ok('snapshot di chuyển giữ nguyên UUID',CT.docDuLieu(target).databaseId===binding.databaseId);
  app=await launch([], {HAKQN_PICK_DIR:moved});w=await app.firstWindow();await openCompany(w,false);
  const r9c=await w.evaluate(()=>window.hak.data.pickOther());
  ok('chọn snapshot cùng MST và cùng UUID: được phép',r9c.ok===true,JSON.stringify(r9c).slice(0,300));await app.close();

  // ---- 10. JSON import must authenticate and bind to verified source ----
  app = await launch(); w = await app.firstWindow(); await openCompany(w,false);
  await w.evaluate(() => { const d = document.getElementById('dlgBox'); if (d && d.classList.contains('on')) document.getElementById('gpDong') && document.getElementById('gpDong').click(); });
  const importAuthenticated = async (data, strategy) => {
    const prompt = nextPrompt();
    const pending = w.evaluate(({data,strategy}) => window.hak.importApply(data,strategy,{}), {data,strategy});
    await authenticatePrompt(prompt);
    return pending;
  };
  const beforeImport = await w.evaluate(() => window.hak.owners.list());
  const nhapKhac = await importAuthenticated({congTy: {x1: {id: 'x1', ten: 'CÔNG TY KHÁC', mst: '0309999999'}}}, 'giu');
  ok('nhập dữ liệu có công ty khác (MST khác giấy phép): bị chặn, nêu lý do', nhapKhac.ok === false && /công ty khác/.test(nhapKhac.error || ''), JSON.stringify(nhapKhac).slice(0, 250));
  const nhapCung = await importAuthenticated({v: 2, rs: {}, congTy: {x2: {id: 'x2', ten: 'CÔNG TY A', mst: '4001234567'}}}, 'skip');
  ok('JSON cùng MST nhưng chưa xác minh nguồn: bị chặn', nhapCung.ok === false && /chưa được xác minh/.test(nhapCung.error || ''), JSON.stringify(nhapCung).slice(0, 250));
  ok('hai lần nhập bị từ chối không đổi hồ sơ', JSON.stringify(await w.evaluate(() => window.hak.owners.list())) === JSON.stringify(beforeImport));
  const profile=await w.evaluate(async()=>({file:window.hak.loadSync().file,backupDir:(await window.hak.settings.get()).settings.backupDir}));
  await app.close();
  const fixtureStore=new StoreABC(profile.file,{backupDir:profile.backupDir});
  let legacyBackup;
  try {
    const fixture=fixtureStore.load();
    fixture.rs.legacyFixture={id:'legacyFixture',info:{ma:'QA-LEGACY',ten:'HỒ SƠ TRONG SNAPSHOT',cccd:'049000000011'},forests:{}};
    fixtureStore.save(fixture);
    legacyBackup=fixtureStore.snapshotFile('truoc-khoi-phuc');
    const updated=fixtureStore.load();
    updated.rs.legacyFixture.info.ten='ĐÃ ĐỔI TRƯỚC KHÔI PHỤC';
    fixtureStore.save(updated);
  } finally { fixtureStore.close(); }
  const legacySource=require('../src/khosaoluu').docBanSqlite(legacyBackup);
  const legacyData={...legacySource.data,...(legacySource.goi.length?{goiLichSu:legacySource.goi}:{})};
  const legacyJson=legacyBackup.replace(/\.sqlite$/i,'.json');
  fs.writeFileSync(legacyJson,JSON.stringify(Object.fromEntries(Object.entries(legacyData).reverse())));
  app=await launch([],{HAKQN_RESTORE_FILE:legacyJson});w=await app.firstWindow();
  w.on('dialog',d=>d.accept());
  await openCompany(w,false);
  const legacyRegistryBefore=fs.readFileSync(dsFile);
  await w.click('#bkChip');
  const pickLegacy=nextPrompt();
  await w.click('#restorePickBtn');
  await authenticatePrompt(pickLegacy);
  await w.waitForSelector('[data-act=impGo]:visible');
  await w.check('input[name=impStrat][value=replace]');
  const applyLegacy=nextPrompt();
  await w.click('[data-act=impGo]');
  await authenticatePrompt(applyLegacy);
  await w.waitForFunction(()=>window.hak.loadSync().db?.rs.legacyFixture?.info.ten==='HỒ SƠ TRONG SNAPSHOT');
  ok('JSON legacy khớp SQLite đối chứng được khôi phục qua UI và giữ Registry',
    legacyRegistryBefore.equals(fs.readFileSync(dsFile)));
  await app.close();
  const otherDatabase=new StoreABC(path.join(base,'same-company-replacement.sqlite'),{backupDir:profile.backupDir});
  let replacementBackup, replacementId;
  try {
    const data=otherDatabase.load();
    data.rs.replacementOwner={id:'replacementOwner',info:{ma:'QA-CUTOVER',ten:'HỒ SƠ SAU CUTOVER'},forests:{}};
    otherDatabase.save(data);
    CT.ganVaoStore(otherDatabase,CT.docCauHinh(CT1));
    replacementId=CT.docTuDb(otherDatabase.db).databaseId;
    replacementBackup=otherDatabase.snapshotFile('truoc-khoi-phuc');
  } finally {otherDatabase.close();}
  const originalId=CT.docDuLieu(profile.file).databaseId;
  const licenseBeforeCutover=fs.readFileSync(gpDangDung());
  app=await launch([],{HAKQN_PHYSICAL_RESTORE_QA:'1'});w=await app.firstWindow();
  await openCompany(w,false);
  await app.evaluate(({dialog})=>{
    const show=dialog.showMessageBox;
    dialog.showMessageBox=async(...args)=>{
      const opts=args.at(-1);
      if(opts.message==='Thay tệp SQLite của công ty (QA)?'){
        global.__physicalRestoreDialog=opts;
        return {response:1};
      }
      return show.apply(dialog,args);
    };
  });
  await w.click('#bkChip');
  await w.click('#sbTab_ban');
  const backupRow=w.locator('#kslBang tr').filter({hasText:path.basename(replacementBackup)});
  await backupRow.locator('[data-act=kslKhoiPhuc]').click();
  const cutoverApproval=nextPrompt();
  await w.click('#kslPhysicalBtn');
  await authenticatePrompt(cutoverApproval);
  await w.waitForFunction(()=>document.getElementById('kslMsg')?.innerText.includes('Đã khôi phục'));
  const registryAfterCutover=docDs().items.find(item=>item.mst===CT1.MST);
  const confirmation=await app.evaluate(()=>global.__physicalRestoreDialog);
  ok('QA cutover: hộp xác nhận cho biết UUID nguồn/đích và mặc định Hủy',
    confirmation?.defaultId===0&&confirmation.detail.includes(originalId)&&confirmation.detail.includes(replacementId));
  ok('QA cutover: thay SQLite khác UUID cùng MST, Registry đồng bộ và giữ giấy phép',
    replacementId!==originalId&&registryAfterCutover.databaseId===replacementId&&
    licenseBeforeCutover.equals(fs.readFileSync(gpDangDung()))&&
    await w.evaluate(()=>window.hak.loadSync().db?.rs.replacementOwner?.info.ten==='HỒ SƠ SAU CUTOVER'));
  await app.close();
  ok('QA cutover: tệp SQLite sau khi đóng vẫn giữ UUID Registry',CT.docDuLieu(profile.file).databaseId===replacementId);
  // HAKR1 QA must traverse the actual account and launcher forms for both scopes.
  app=await launch();w=await app.firstWindow();
  await openCompany(w,false);
  const installSetup=await w.evaluate(credentials=>window.hak.installAdmin.create(credentials),install);
  if(!installSetup.ok)throw Error('Install Admin QA fixture: '+installSetup.error);
  const beforeReset=await w.evaluate(()=>window.hak.owners.list());
  await app.close();
  const keys=crypto.generateKeyPairSync('ed25519');
  const recoveryEnv={HAKQN_RECOVERY_HAKR1_KEY:keys.publicKey.export({type:'spki',format:'pem'})};
  const hakr1=require('../src/hakr1');
  const responseFor=wire=>hakr1.signResponse(wire,keys.privateKey,keys.publicKey,Math.floor(Date.now()/1000)).wire;
  app=await launch([],recoveryEnv);w=await app.firstWindow();
  await w.click('#dsCongTy .muc[data-mst="4001234567"]');
  await w.click('#moBtn');
  await w.click('#forgotBtn');
  await w.waitForFunction(()=>document.getElementById('resetRequest')?.value.startsWith('HAKR1.'));
  const companyWire=await w.inputValue('#resetRequest');
  const companyReply=responseFor(companyWire);
  ok('HAKR1 QA: COMPANY_ADMIN có mã đúng scope và nút xác minh thấy được',
    hakr1.parseRequest(companyWire).request.scope.kind==='COMPANY_ADMIN'&&await w.isVisible('#resetVerifyBtn')&&!(await w.isVisible('#resetFile')));
  await w.fill('#resetReply',companyReply);
  await w.click('#resetVerifyBtn');
  await w.waitForSelector('#resetNewForm:visible');
  const changedOwner='FSC-Company-QA-Recovery-2026!';
  const companyCred=path.join(require('../src/company-account').accountDir(ud,'4001234567'),'local-account.json');
  const credentialBeforeReset=fs.readFileSync(companyCred);
  const recoveryDir=path.join(ud,'recovery-journal');
  const journalFile=path.join(recoveryDir,'recovery-journal.json');
  await app.evaluate(({app},{journalFile})=>{
    if(app.isPackaged)throw Error('Recovery storage fixture requires a source build');
    const fs=process.getBuiltinModule('node:fs'), rename=fs.renameSync;
    fs.renameSync=function(from,to,...args){
      if(to===journalFile&&JSON.parse(fs.readFileSync(from,'utf8')).state==='COMMITTED'){
        fs.renameSync=rename;
        throw Object.assign(new Error('Giả lập hết chỗ khi ghi COMMITTED'),{code:'ENOSPC'});
      }
      return rename.call(this,from,to,...args);
    };
  },{journalFile});
  const failedReset=await w.evaluate(password=>window.hak.account.resetSet({password,confirm:password}),changedOwner);
  ok('HAKR1 QA: lỗi ghi COMMITTED giữ credential, không đánh dấu giao dịch đã commit và hồ sơ vẫn khóa',
    failedReset.code==='ENOSPC'&&credentialBeforeReset.equals(fs.readFileSync(companyCred))&&
    !fs.existsSync(journalFile)&&!fs.existsSync(path.join(recoveryDir,'spent'))&&
    !(await w.evaluate(()=>window.hak.owners.list())).ok);
  const retryRequest=await w.evaluate(()=>window.hak.account.resetRequest());
  if(!retryRequest.ok)throw Error('Không tạo được yêu cầu mới sau lỗi ghi journal: '+retryRequest.error);
  const committedCompanyReply=responseFor(retryRequest.wire);
  const verifyRetry=await w.evaluate(reply=>window.hak.account.resetVerify(reply),committedCompanyReply);
  if(!verifyRetry.ok)throw Error('Không xác minh lại được sau lỗi ghi journal: '+verifyRetry.error);
  await w.fill('#resetNew',changedOwner);
  await w.fill('#resetConfirm',changedOwner);
  await w.click('#resetSaveBtn');
  await w.waitForSelector('#accountForm:visible');
  ok('HAKR1 QA: phản hồi công ty đã dùng bị từ chối và không mở hồ sơ',
    !(await w.evaluate(reply=>window.hak.account.resetVerify(reply),committedCompanyReply)).ok&&!(await w.evaluate(()=>window.hak.owners.list())).ok);
  await w.fill('#accountUser',admin.user);
  await w.fill('#accountPassword',changedOwner);
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side');
  ok('HAKR1 QA: chủ hồ sơ đăng nhập bằng mật khẩu mới, dữ liệu giữ nguyên',
    JSON.stringify(await w.evaluate(()=>window.hak.owners.list()))===JSON.stringify(beforeReset));
  await app.close();

  const companyCredBefore=fs.readFileSync(companyCred);
  app=await launch([],recoveryEnv);w=await app.firstWindow();
  await w.click('#installForgot');
  const installWire=await w.inputValue('#installResetWire');
  ok('HAKR1 QA: Launcher phát yêu cầu INSTALL_ADMIN',
    hakr1.parseRequest(installWire).request.scope.kind==='INSTALL_ADMIN');
  ok('HAKR1 QA: phản hồi COMPANY_ADMIN không dùng được cho INSTALL_ADMIN',
    !(await w.evaluate(reply=>window.hak.installAdmin.resetVerify(reply),committedCompanyReply)).ok);
  await w.fill('#installResetReply',responseFor(installWire));
  await w.click('#installResetVerify button[type=submit]');
  await w.waitForSelector('#installResetSet:visible');
  const changedInstall='FSC-Install-QA-Recovery-2026!';
  await w.fill('#installResetPassword',changedInstall);
  await w.fill('#installResetConfirm',changedInstall);
  await w.click('#installResetSet button[type=submit]');
  await w.waitForSelector('#installLogin:visible');
  await w.fill('#installUser',install.user);
  await w.fill('#installPassword',changedInstall);
  await w.click('#installLogin button[type=submit]');
  await w.waitForSelector('#installLock:visible');
  ok('HAKR1 QA: Install Admin dùng mật khẩu mới, hồ sơ công ty vẫn khóa và credential công ty nguyên vẹn',
    !(await w.evaluate(()=>window.hak.owners.list())).ok&&companyCredBefore.equals(fs.readFileSync(companyCred)));
  await app.close();
  // ---- 11. chính sách bắt buộc công ty: giấy phép không có công ty bị chặn kèm lý do; trả lại chính sách sau kiểm thử ----
  const chinhSach = path.join(root, 'src', 'license-policy.json'), goc = fs.readFileSync(chinhSach, 'utf8');
  try {
    fs.writeFileSync(chinhSach, JSON.stringify({...JSON.parse(goc), batBuocCongTy: true}, null, 2) + '\n');
    app = await launch([], {HAKQN_USERDATA:path.join(base,'policy-ud')}); w = await app.firstWindow(); await w.waitForSelector('#requestCode');
    await guiGiayPhep(w, {}); await sleep(900);
    ok('chính sách bắt buộc công ty: giấy phép thiếu công ty bị chặn, nêu lý do và đề nghị HAK cấp lại', (await w.$('#side')) === null && /chưa có thông tin công ty/.test(await w.innerText('#feedback')), (await w.innerText('#feedback')).slice(0, 200));
    await app.close();
  } finally { fs.writeFileSync(chinhSach, goc); }
  ok('sau kiểm thử: chính sách trả lại đúng như cũ (batBuocCongTy = false)', JSON.parse(fs.readFileSync(chinhSach, 'utf8')).batBuocCongTy === false);
  ok('không có lỗi script trên màn hình', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
