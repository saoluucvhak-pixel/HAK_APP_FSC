'use strict';
/* ĐƯỜNG THỬ (HAKQN_TEST_LEGACY_IMPORT=1), KHÔNG PHẢI BẰNG CHỨNG PRODUCTION: nút nhập nhân công/đội xe theo lô không có trong bản production; bằng chứng production nằm ở scripts/e2e-excel-abc.js.
 * TC-26 (Excel mẫu A/B): hai công ty có hồ sơ + lô riêng. Nhập file Excel mẫu nhân công vào lô đang mở của từng công ty (Electron thật, cấp phép thử),
 * kiểm bằng đếm bản ghi và băm tệp dữ liệu trước/sau: dữ liệu nhập vào A không xuất hiện ở B (và ngược lại), tệp SQLite của công ty không mở không đổi byte.
 * Phạm vi và giới hạn: nút "Nhập Excel" nhân công/đội xe theo lô chỉ còn ở bản thử (HAKQN_TEST_LEGACY_IMPORT=1, như e2e-mau); bộ nạp Excel theo lô KHÔNG có cấu hình/mapping
 * riêng (tiêu đề cột cố định, xem tests/xlsxmau.test.js); chỉ nhân công được nhập, chưa kiểm đội xe/phiếu cân A/B. Ánh xạ tab của bản tra cứu nằm trong cơ sở dữ liệu
 * từng công ty (tests/lookup-mapping-cong-ty.test.js). */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const XLSX = require('xlsx'), JSZip = require('jszip');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const M = require('../src/xlsxmau');
const {saveStage: stSave} = require('./lib-stage');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-mau-ab-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CTA = {TenCty: 'CÔNG TY LÂM NGHIỆP ALPHA', DiaChi: 'Quảng Nam', MST: '4001111111', SDT: ''};
const CTB = {TenCty: 'CÔNG TY GỖ KEO BETA', DiaChi: 'Đà Nẵng', MST: '4002222222', SDT: ''};
const installCred = {user: 'install-admin', password: 'Install-Admin-2026!', confirm: 'Install-Admin-2026!'};
const credA = {user: 'admin-a', password: 'Admin-A-2026!', confirm: 'Admin-A-2026!'};
const credB = {user: 'admin-b', password: 'Admin-B-2026!', confirm: 'Admin-B-2026!'};
let fail = 0;
const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra !== undefined ? ' — ' + JSON.stringify(extra).slice(0, 400) : '')); if (!cond) fail++; };
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const launch = ud => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_LEGACY_IMPORT: '1', HAKQN_TEST_RELAUNCH: 'manual', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY}});
async function activateCompany(w, cfg) {
  await w.waitForSelector('#requestCode', {timeout: 30000});
  await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000});
  const wire = await w.inputValue('#requestCode');
  await w.fill('#replyCode', maPhanHoi(wire, KHOA));
  await w.setInputFiles('#setupFile', {name: 'HAK.haksetup', mimeType: 'application/json', buffer: taoFileGoc(wire, KHOA, {config: cfg})});
  await w.click('#activateBtn'); await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000}); await w.click('#taoBtn');
}
async function setupAccount(w, cred) {
  await w.waitForSelector('#accountForm:not([hidden])', {timeout: 30000});
  await w.selectOption('#accountMode', 'account');
  await w.fill('#accountUser', cred.user); await w.fill('#accountPassword', cred.password); await w.fill('#accountConfirm', cred.confirm);
  await w.click('#accountForm button[type=submit]'); await w.waitForSelector('#side', {timeout: 30000});
}
async function loginAccount(w, cred) {
  await w.waitForSelector('#accountForm:not([hidden])', {timeout: 30000});
  await w.fill('#accountUser', cred.user); await w.fill('#accountPassword', cred.password);
  await w.click('#accountForm button[type=submit]'); await w.waitForSelector('#side', {timeout: 30000});
}
const seed = (w, tag) => w.evaluate(({tag}) => window.hak.save({v: 2, rs: {['o' + tag]: {id: 'o' + tag, info: {ma: 'CR-00' + (tag === 'a' ? 1 : 2), ten: 'CHỦ RỪNG ' + tag.toUpperCase(), ngaySinh: '06/10/1967', cccd: '04906700545' + (tag === 'a' ? 1 : 2), ngayCap: '15/08/2021', noiCap: 'CA', diaChi: 'Đà Nẵng', danhXung: 'Ông'}, nc: [], dx: [], exp: {},
  forests: {['f' + tag]: {id: 'f' + tag, info: {maRung: 'CR-00' + (tag === 'a' ? 1 : 2) + '-R1', tenRung: 'Lô ' + tag.toUpperCase(), diaDiem: 'Thôn 1', lat: 15.6, lng: 108.1, dienTich: 2, dinhMucTanHa: 80, cuLy: 45, tuNgay: '01/10/2026', denNgay: '30/11/2026', donGia: 340000, giayTo: []}, nc: [], dx: [], pc: [], exp: {}}}}}}), {tag});
const state = w => w.evaluate(() => { const d = window.hak.loadSync(); return {file: d.file, rs: d.db.rs}; });
const lotNc = (st, tag) => st.rs['o' + tag].forests['f' + tag].nc;
/* Tạo file Excel từ mẫu nhân công của phần mềm; dòng dữ liệu = dòng ví dụ, đổi họ tên theo công ty, giữ nguyên các cột còn lại */
async function taoFileMau(tag, soDong, cccdChung) {
  const bytes = await M.build('nc', JSZip, {version: 'e2e'}), wb = XLSX.read(bytes, {type: 'buffer'}), sheet = M.SPECS.nc.sheet;
  const ex = XLSX.utils.sheet_to_json(wb.Sheets.VI_DU, {header: 1, defval: ''}).slice(1);
  const iTen = ex[0].indexOf('Họ và tên'), iCccd = ex[0].indexOf('CCCD');
  const rows = [ex[0], ...ex.slice(1, 1 + soDong).map((r, i) => r.map((v, c) => c === iTen ? 'NGƯỜI ' + tag.toUpperCase() + ' SỐ ' + (i + 1) : (c === iCccd ? (i === 0 && cccdChung ? cccdChung : '04908' + (tag === 'a' ? '1' : '2') + '00000' + (i + 1)) : v)))];
  wb.Sheets[sheet] = XLSX.utils.aoa_to_sheet(rows);
  const f = path.join(base, 'nc-' + tag + '.xlsx'); XLSX.writeFile(wb, f);
  return {file: f, names: rows.slice(1).map(r => r[iTen]), cccds: rows.slice(1).map(r => r[iCccd])};
}
async function moCongTy(app, mst, cred) {
  const w = require('./_hd30').boc(await app.firstWindow()); w.on('dialog', d => d.accept());
  await w.waitForSelector('#dsCongTy .muc[data-mst="' + mst + '"]', {timeout: 30000});
  await w.click('#dsCongTy .muc[data-mst="' + mst + '"]'); await w.click('#moBtn');
  await loginAccount(w, cred); return w;
}
async function nhapVaoLoDangMo(w, tag, mauFile) {
  await w.click('[data-open=o' + tag + ']'); await w.click('[data-tab=rung]'); await w.click('[data-forest=f' + tag + ']'); await w.click('[data-ftab=nc]');
  await w.waitForSelector('#dsHdNcTbl tbody tr[data-act=chonDoi]', {timeout: 15000}); const idDoi = await w.$eval('#dsHdNcTbl tbody tr[data-act=chonDoi]', e => e.getAttribute('data-doi'));
  await w.evaluate(id => window.__hak.hdMo('nc', id), idDoi); await w.waitForTimeout(300);   // mở hợp đồng nhân công đầu tiên của lô (như _hd30)
  await w.setInputFiles('input[data-file="nc"]', mauFile.file); await w.waitForTimeout(900); await stSave(w);
}

(async () => {
  console.log('   · NHÃN: đường thử HAKQN_TEST_LEGACY_IMPORT (nhân công), không phải bằng chứng production; bằng chứng production: e2e-excel-abc');
  const ud = path.join(base, 'ud');
  const mauA = await taoFileMau('a', 3, null);
  const mauB2 = await taoFileMau('b', 2, (await taoFileMau('a', 3, null)).cccds[0]);
  let app;
  try {
    app = await launch(ud); let w = await app.firstWindow();
    await activateCompany(w, CTA); await setupAccount(w, credA);
    ok('Công ty A: lưu hồ sơ + lô A', (await seed(w, 'a')).ok);
    const fileA = (await state(w)).file;
    ok('Thiết lập Install Admin', (await w.evaluate(c => window.hak.installAdmin.create(c), installCred)).ok);
    await w.evaluate(() => window.hak.congTy.doi()); await app.close();

    app = await launch(ud); w = await app.firstWindow();
    await w.waitForSelector('#dsCongTy .muc[data-mst="' + CTA.MST + '"]', {timeout: 30000});
    await w.fill('#installUser', installCred.user); await w.fill('#installPassword', installCred.password);
    await w.click('#installLogin button[type=submit]'); await w.waitForSelector('#installLock:not([hidden])', {timeout: 15000});
    await w.click('#themBtn'); await activateCompany(w, CTB); await setupAccount(w, credB);
    ok('Công ty B: lưu hồ sơ + lô B', (await seed(w, 'b')).ok);
    const fileB = (await state(w)).file;
    ok('Hai công ty dùng hai tệp dữ liệu khác nhau', fileA && fileB && fileA !== fileB, [fileA, fileB]);
    await w.evaluate(() => window.hak.congTy.doi()); await app.close();
    const shaA0 = sha(fileA), shaB0 = sha(fileB);

    // --- Nhập Excel vào A ---
    app = await launch(ud); w = await moCongTy(app, CTA.MST, credA);
    let st = await state(w);
    ok('A trước nhập: lô A có 0 nhân công và không có hồ sơ B', lotNc(st, 'a').length === 0 && !st.rs.ob && Object.keys(st.rs).join() === 'oa', Object.keys(st.rs));
    await nhapVaoLoDangMo(w, 'a', mauA);
    st = await state(w);
    const ncA = lotNc(st, 'a');
    ok('A: file mẫu 3 dòng vào đúng lô A (3 bản ghi, đúng họ tên + CCCD)', ncA.length === 3 && JSON.stringify(ncA.map(r => r.ten || r.hoTen).sort()) === JSON.stringify(mauA.names.slice().sort()) && JSON.stringify(ncA.map(r => r.cccd).sort()) === JSON.stringify(mauA.cccds.slice().sort()), ncA);
    ok('A: không phát sinh hồ sơ/lô của B', !st.rs.ob && Object.keys(st.rs).join() === 'oa');
    const snapA = JSON.stringify(st.rs.oa);
    await w.evaluate(() => window.hak.congTy.doi()); await app.close();
    const shaA1 = sha(fileA);
    ok('Sau nhập vào A: tệp dữ liệu B không đổi byte (đã đóng, không mở)', sha(fileB) === shaB0);
    ok('Sau nhập vào A: tệp dữ liệu A đã đổi (đối chứng dương: bản ghi thật được ghi)', shaA1 !== shaA0);

    // --- Nhập Excel vào B (có CCCD trùng với một người của A) ---
    app = await launch(ud); w = await moCongTy(app, CTB.MST, credB);
    st = await state(w);
    ok('B trước nhập: lô B có 0 nhân công, không thấy bản ghi/họ tên của A', lotNc(st, 'b').length === 0 && !st.rs.oa && !JSON.stringify(st.rs).includes('NGƯỜI A'), Object.keys(st.rs));
    await nhapVaoLoDangMo(w, 'b', mauB2);
    st = await state(w);
    const ncB = lotNc(st, 'b');
    ok('B: file mẫu 2 dòng vào đúng lô B (2 bản ghi, đúng họ tên + CCCD, kể cả CCCD trùng A)', ncB.length === 2 && JSON.stringify(ncB.map(r => r.ten || r.hoTen).sort()) === JSON.stringify(mauB2.names.slice().sort()) && JSON.stringify(ncB.map(r => r.cccd).sort()) === JSON.stringify(mauB2.cccds.slice().sort()), ncB);
    ok('B: không chứa bản ghi A (họ tên A, 3 dòng A)', !st.rs.oa && !JSON.stringify(st.rs).includes('NGƯỜI A'));
    await w.evaluate(() => window.hak.congTy.doi()); await app.close();
    ok('Sau nhập vào B: tệp dữ liệu A không đổi byte so với sau lần nhập A', sha(fileA) === shaA1);

    // --- Mở lại A: dữ liệu A nguyên vẹn, không lẫn B ---
    app = await launch(ud); w = await moCongTy(app, CTA.MST, credA);
    st = await state(w);
    ok('Mở lại A: hồ sơ A nguyên vẹn sau khi nhập B (so khớp từng trường), không có bản ghi B', JSON.stringify(st.rs.oa) === snapA && !JSON.stringify(st.rs).includes('NGƯỜI B') && !st.rs.ob);
    await w.evaluate(() => window.hak.congTy.doi()); await app.close();
  } finally {
    try { await app.close(); } catch (_) {}
    try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {}
  }
  console.log('KẾT QUẢ E2E TC-26 (EXCEL A/B): ' + (fail === 0 ? 'ĐẠT TOÀN BỘ' : fail + ' lỗi'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
