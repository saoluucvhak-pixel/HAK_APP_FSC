'use strict';
/* TC-26 (Excel template A/B/C, ĐƯỜNG PRODUCTION): ba công ty cấp phép thử trên cùng một bản cài. KHÔNG đặt HAKQN_TEST_LEGACY_IMPORT: chỉ dùng các đường nhập có trong bản production:
 *   - phiếu cân: nút “Nhập Excel” ở tab Vận chuyển (parseSheet → bản nháp → “Lưu dữ liệu vào lô”), hàng trăm dòng;
 *   - Danh mục đối tượng và Danh mục xe: nút “Nhập Excel” ở Cài đặt/Danh mục (xem trước → Lưu danh mục);
 *   - bản tra cứu: nạp Excel (tabmap) và liên kết Google Sheets (sheetUrl) trong meta của cơ sở dữ liệu từng công ty.
 * Kiểm: số bản ghi, tổng khối lượng, từng cột sau nhập; tệp có dòng sai ngày bị từ chối nguyên file kèm số dòng, không ghi dở; công ty đóng không đổi băm SQLite khi công ty khác nhập/đổi cấu hình;
 * sau khởi động lại cả ba công ty vẫn giữ riêng dữ liệu và cấu hình. Nút nhập nhân công/đội xe theo lô chỉ có ở bản thử → KHÔNG thuộc bằng chứng này (xem e2e-mau-hai-cong-ty, nhãn “đường thử”). */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const XLSX = require('xlsx');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const {saveStage: stSave, xacNhanHopDongPhieu} = require('./lib-stage');
const src = fs.readFileSync(path.join(__dirname, 'e2e-inan2.js'), 'utf8');
const {xe, lot, seed} = new Function(src.slice(src.indexOf('const nv ='), src.indexOf('const plain =')) + '; return {xe, lot, seed};')();
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-excel-abc-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT = {
  a: {TenCty: 'CÔNG TY LÂM NGHIỆP ALPHA', DiaChi: 'Quảng Nam', MST: '4001111111', SDT: '', cred: {user: 'admin-a', password: 'Admin-A-2026!', confirm: 'Admin-A-2026!'}, bien: ['92C-11111'], url: 'https://docs.google.com/spreadsheets/d/AAAA1111/edit'},
  b: {TenCty: 'CÔNG TY GỖ KEO BETA', DiaChi: 'Đà Nẵng', MST: '4002222222', SDT: '', cred: {user: 'admin-b', password: 'Admin-B-2026!', confirm: 'Admin-B-2026!'}, bien: ['43C-33333'], url: 'https://docs.google.com/spreadsheets/d/BBBB2222/edit'},
  c: {TenCty: 'CÔNG TY DĂM GAMMA', DiaChi: 'Huế', MST: '4003333333', SDT: '', cred: {user: 'admin-c', password: 'Admin-C-2026!', confirm: 'Admin-C-2026!'}, bien: ['75C-55555'], url: 'https://docs.google.com/spreadsheets/d/CCCC3333/edit'}
};
const installCred = {user: 'install-admin', password: 'Install-Admin-2026!', confirm: 'Install-Admin-2026!'};
let fail = 0;
const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra !== undefined ? ' — ' + JSON.stringify(extra).slice(0, 500) : '')); if (!cond) fail++; };
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const launch = ud => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'],
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_TEST_RELAUNCH: 'manual', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, ELECTRON_DISABLE_SECURITY_WARNINGS: '1'}});   // KHÔNG có HAKQN_TEST_LEGACY_IMPORT
async function activateCompany(w, cfg) {
  await w.waitForSelector('#requestCode', {timeout: 30000});
  await w.waitForFunction(() => /^HAK4\./.test(document.getElementById('requestCode').value), null, {timeout: 60000});
  const wire = await w.inputValue('#requestCode');
  await w.fill('#replyCode', maPhanHoi(wire, KHOA));
  await w.setInputFiles('#setupFile', {name: 'HAK.haksetup', mimeType: 'application/json', buffer: taoFileGoc(wire, KHOA, {config: {TenCty: cfg.TenCty, DiaChi: cfg.DiaChi, MST: cfg.MST, SDT: cfg.SDT}})});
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
async function moCongTy(app, k) {
  const w = require('./_hd30').boc(await app.firstWindow()); w.dialogs = []; w.on('dialog', d => { w.dialogs.push(d.message()); d.accept(); });
  await w.waitForSelector('#dsCongTy .muc[data-mst="' + CT[k].MST + '"]', {timeout: 30000});
  await w.click('#dsCongTy .muc[data-mst="' + CT[k].MST + '"]'); await w.click('#moBtn');
  await loginAccount(w, CT[k].cred); return w;
}
const dbAll = w => w.evaluate(() => { const d = window.hak.loadSync(); return {file: d.file, db: d.db}; });
const lo = (db, k) => db.rs.own1.forests['f' + k];
const lookupStatus = w => w.evaluate(() => window.hak.lookup.status());
const xlsxFile = (ten, aoa, sheet) => { const f = path.join(base, ten), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheet || 'Sheet1'); XLSX.writeFile(wb, f); return f; };
const fixture = n => path.join(root, 'tests', 'fixtures', n);

/* ---- dữ liệu mẫu: phiếu cân theo công ty (số phiếu mang chữ cái công ty để phát hiện lẫn), danh mục đối tượng, danh mục xe ---- */
function lotPc(k, n, bien) {
  const rows = [];
  for (let i = 0; i < n; i++) { const can2 = 14000 + (i % 5) * 100, kg = 12000 + ((i * 37 + k.charCodeAt(0)) % 18000); rows.push({so: k.toUpperCase() + 'PC' + String(i + 1).padStart(4, '0'), ngay: String(1 + (i % 28)).padStart(2, '0') + '/' + (i % 2 ? '11' : '10') + '/2026', bs: bien[i % bien.length], can1: can2 + kg, can2, kg, dg: 1250000 + (i % 3) * 10000, kh: 'KHÁCH ' + k.toUpperCase() + (i % 7)}); }
  return rows;
}
const HEAD_PC = ['STT', 'Số phiếu', 'Ngày cân 1', 'Biển số 1', 'Cân 1', 'Cân 2', 'KL', 'ĐG_AD', 'Thành tiền', 'Khách hàng'];
const aoaPc = ls => [HEAD_PC, ...ls.map((x, i) => [i + 1, x.so, x.ngay, x.bs, x.can1, x.can2, x.kg, x.dg, Math.floor(x.kg * x.dg / 1e6) * 1000, x.kh])];
const HEAD_DT = ['Mã đối tượng', 'Tên đối tượng', 'Loại', 'Mã số thuế', 'Địa chỉ', 'Số điện thoại', 'Ký hợp đồng', 'Người đại diện', 'Chức vụ người đại diện', 'Họ tên', 'CCCD', 'Ngày cấp', 'Nơi cấp'];
const aoaDt = (k, n, cccdBase) => [HEAD_DT, ...Array.from({length: n}, (_, i) => [k.toUpperCase() + 'DT' + String(i + 1).padStart(4, '0'), 'TỔ ' + k.toUpperCase() + ' ' + (i + 1), 'Thể nhân', '', 'Quế Sơn', '0905000001', 'Nhân công', '', '', 'NGƯỜI ' + k.toUpperCase() + ' ' + (i + 1), String(cccdBase + i).padStart(12, '0'), '01/01/2021', 'CA'])];
const HEAD_XE = ['Ngày cập nhật', 'Số BKS', 'Ngày hết hạn kiểm định', 'Ngày hết hạn bảo hiểm', 'Loại xe', 'Chủ xe', 'CCCD / MST chủ xe'];
const aoaXe = (k, n, prov) => [HEAD_XE, ...Array.from({length: n}, (_, i) => ['01/12/2026', prov + 'C-' + String(10000 + i).replace(/(\d{3})(\d{2})$/, '$1.$2'), '31/12/2027', '30/06/2027', 'Xe tải ' + k.toUpperCase(), '', ''])];
const kgOf = pc => (pc || []).reduce((a, p) => a + Math.round((typeof p.kl === 'number' ? p.kl : 0) * 1000), 0);

async function importPc(w, k, file) {
  if (!(await w.$('input[data-file="pc"]'))) { await w.click('[data-open=own1]'); await w.click('[data-tab=rung]'); await w.click('[data-forest=f' + k + ']'); await w.click('[data-ftab=dx]'); }
  await w.waitForSelector('input[data-file="pc"]', {state: 'attached', timeout: 15000});
  w.dialogs.length = 0;
  await w.setInputFiles('input[data-file="pc"]', file); await w.waitForTimeout(1500);
}
async function importDm(w, tab, sel, file, luuSel, xemSel) {
  await w.click('#navDm'); await w.click('#setTab_' + tab); await w.waitForSelector(sel, {state: 'attached'});
  await w.setInputFiles(sel, file); await w.waitForSelector(xemSel, {timeout: 30000});
  return w.$$eval(xemSel + ' tr[data-tt]', e => e.reduce((a, x) => { a[x.dataset.tt] = (a[x.dataset.tt] || 0) + 1; return a; }, {}));
}

(async () => {
  const ud = path.join(base, 'ud'), N = {pcA: 300, pcB: 120, dtA: 200, dtB: 60, xeA: 150}, F = {};
  const lots = {};
  let app;
  try {
    /* ===== dựng ba công ty: mỗi công ty một lô, một cấu hình tra cứu riêng (Excel giả lập + liên kết Sheets riêng) ===== */
    for (const [i, k] of ['a', 'b', 'c'].entries()) {
      app = await launch(ud); let w = await app.firstWindow();
      if (i > 0) {
        await w.waitForSelector('#dsCongTy .muc[data-mst="' + CT.a.MST + '"]', {timeout: 30000});
        await w.fill('#installUser', installCred.user); await w.fill('#installPassword', installCred.password);
        await w.click('#installLogin button[type=submit]'); await w.waitForSelector('#installLock:not([hidden])', {timeout: 15000}); await w.click('#themBtn');
      }
      await activateCompany(w, CT[k]); await setupAccount(w, CT[k].cred);
      const L = lot('f' + k, 'R-' + k.toUpperCase(), {exp: {}, pc: [], dx: CT[k].bien.map((b, j) => ({...xe(b, '04900000' + (k === 'a' ? '1' : k === 'b' ? '2' : '3') + '00' + j), maRung: 'R-' + k.toUpperCase()})), nc: []});
      ok('Công ty ' + k.toUpperCase() + ': lưu hồ sơ + lô', (await w.evaluate(d => window.hak.save(d), seed([L]))).ok);
      ok('Công ty ' + k.toUpperCase() + ': nạp bản tra cứu Excel giả lập + đặt liên kết Sheets riêng', (await w.evaluate(p => window.hak.lookup.importExcel(p), fixture('gia_lap_chuan.xlsx'))).ok && (await w.evaluate(u => window.hak.lookup.setSheet(u), CT[k].url)).ok !== false);
      F[k] = (await dbAll(w)).file;
      if (i === 0) ok('Thiết lập Install Admin', (await w.evaluate(c => window.hak.installAdmin.create(c), installCred)).ok);
      await w.evaluate(() => window.hak.congTy.doi()); await app.close();
    }
    ok('Ba công ty dùng ba tệp dữ liệu khác nhau', new Set(Object.values(F)).size === 3, F);
    const h0 = {a: sha(F.a), b: sha(F.b), c: sha(F.c)};

    /* ===== A: nhập hàng loạt bằng các đường production, rồi đổi tabmap + sheetUrl ===== */
    app = await launch(ud); let w = await moCongTy(app, 'a');
    const stA0 = await lookupStatus(w), pcA = lotPc('a', N.pcA, CT.a.bien), kgA = pcA.reduce((s, x) => s + x.kg, 0);
    ok('A: bản tra cứu riêng và liên kết Sheets riêng trước khi đổi', stA0.active && stA0.sheetUrl === CT.a.url, stA0);
    await importPc(w, 'a', xlsxFile('pc-a.xlsx', aoaPc(pcA), 'PHIEU_CAN')); await xacNhanHopDongPhieu(w); await stSave(w);
    let D = (await dbAll(w)).db, pcDb = lo(D, 'a').pc;
    ok('A: nhập ' + N.pcA + ' phiếu cân bằng nút “Nhập Excel” (production): đủ ' + N.pcA + ' bản ghi, không trùng số phiếu', pcDb.length === N.pcA && new Set(pcDb.map(p => p.soPhieu)).size === N.pcA, [pcDb.length, w.dialogs.slice(-1)]);
    ok('A: tổng khối lượng sau nhập khớp tổng của file (kg)', kgOf(pcDb) === kgA, [kgOf(pcDb), kgA]);
    const mauSai = pcDb.filter(p => { const s = pcA.find(x => x.so === p.soPhieu); return !s || p.ngay !== s.ngay || p.bienSo !== s.bs || p.klKg !== s.kg || p.can1 !== s.can1 || p.can2 !== s.can2 || p.donGia !== s.dg || p.khachHang !== s.kh; });
    ok('A: từng cột (số phiếu, ngày, biển số, cân 1, cân 2, KL, đơn giá, khách hàng) khớp file nguồn', mauSai.length === 0, mauSai.slice(0, 2));
    // tệp có dòng sai ngày: từ chối nguyên file, nêu số dòng, không ghi dở
    const xau = aoaPc(lotPc('a', 20, CT.a.bien).map((x, i) => ({...x, so: 'AX' + (i + 1)}))); xau[3][2] = '31/02/2026'; xau[9][2] = '2026-10-05';
    await importPc(w, 'a', xlsxFile('pc-a-xau.xlsx', xau, 'PHIEU_CAN'));
    const rs = await w.evaluate(async () => { const r = await window.__stSaveCurrent(); return {ok: r && r.ok, errs: (r && r.errs) || [], error: r && r.error}; }); D = (await dbAll(w)).db;
    const loiTxt = rs.errs.join(' | ') + ' ' + (rs.error || '');
    ok('A: file có ngày sai (dòng 4: 31/02/2026, dòng 10: 2026-10-05) vào BẢN NHÁP nhưng KHÔNG lưu được; lỗi nêu đúng số phiếu và lý do (số “Dòng” trong lỗi là số dòng của BẢN NHÁP: 304 và 310 khi nạp nối vào 300 phiếu đã có); dữ liệu đã lưu không đổi (vẫn ' + N.pcA + ')', rs.ok === false && /Phiếu AX3: ngày 31\/02\/2026 không có thật/.test(loiTxt) && /Phiếu AX9: ngày “2026-10-05” không đúng dạng dd\/mm\/yyyy/.test(loiTxt) && lo(D, 'a').pc.length === N.pcA && !lo(D, 'a').pc.some(p => /^AX/.test(p.soPhieu)), {rs, n: lo(D, 'a').pc.length});
    await w.click('[data-act=stDiscard]'); await w.waitForTimeout(500);
    // cột đổi tên (“Đơn giá” thay ĐG_AD): nạp được nhưng THÔNG BÁO nêu cột bị bỏ qua
    const hd2 = aoaPc(lotPc('a', 3, CT.a.bien).map((x, i) => ({...x, so: 'AY' + (i + 1)}))); hd2[0][7] = 'Đơn giá';
    await importPc(w, 'a', xlsxFile('pc-a-dongia.xlsx', hd2, 'PHIEU_CAN')); await w.waitForTimeout(500);
    ok('A: cột “Đơn giá” (sai tên) → thông báo nêu rõ cột KHÔNG được nạp', /cột không nhận ra nên KHÔNG được nạp: “Đơn giá”/.test(await w.innerText('body')), (await w.innerText('body')).slice(0, 300));
    await w.click('[data-act=stDiscard]'); await w.waitForTimeout(500);
    // Danh mục đối tượng + xe
    const xemDt = await importDm(w, 'setdt', 'input[data-dtfile]', xlsxFile('dt-a.xlsx', (() => { const x = aoaDt('a', N.dtA, 49000000000); x[51][10] = '12345'; x[101][9] = ''; return x; })(), 'DoiTuong'), '#dtExcelLuu', '#dtXemTbl');
    ok('A: xem trước Danh mục đối tượng 200 dòng: 198 mới, 2 lỗi, chưa ghi gì', xemDt.moi === 198 && xemDt.loi === 2 && !((await dbAll(w)).db.dmDoiTuong || []).length, xemDt);
    await w.click('#dtExcelLuu'); await w.waitForTimeout(800); D = (await dbAll(w)).db;
    ok('A: lưu danh mục đối tượng: đúng 198 đối tượng, CCCD không trùng, không có đối tượng B/C', (D.dmDoiTuong || []).length === 198 && new Set(D.dmDoiTuong.map(o => o.nguoi[0].cccd)).size === 198 && D.dmDoiTuong.every(o => /^ĐT|TỔ A /.test(o.ten) || /^TỔ A /.test(o.ten)), (D.dmDoiTuong || []).length);
    const xemXe = await importDm(w, 'setxe', 'input[data-xefile]', xlsxFile('xe-a.xlsx', aoaXe('a', N.xeA, '92'), 'Xe'), '#xeExcelLuu', '#xeXemTbl');
    ok('A: xem trước Danh mục xe 150 dòng: 150 mới', xemXe.moi === N.xeA, xemXe); await w.click('#xeExcelLuu'); await w.waitForTimeout(800); D = (await dbAll(w)).db;
    ok('A: lưu danh mục xe: đúng 150 xe, BKS không trùng', (D.dmXe || []).length === N.xeA && new Set(D.dmXe.map(x => x.bks)).size === N.xeA, (D.dmXe || []).length);
    const snapA = JSON.stringify({pc: lo(D, 'a').pc, dt: D.dmDoiTuong, xe: D.dmXe});
    // đổi tabmap (nạp file khác tên → khóa khác, tab đặt tên _QC) và sheetUrl của A
    const urlA2 = 'https://docs.google.com/spreadsheets/d/AAAA9999/edit';
    ok('A: đổi liên kết Sheets và nạp Excel khác (tabmap thêm khóa mới)', (await w.evaluate(u => window.hak.lookup.setSheet(u), urlA2)).ok !== false && (await w.evaluate(p => window.hak.lookup.importExcel(p), fixture('gia_lap_HoSoKeo_QC.xlsx'))).ok);
    const stA1 = await lookupStatus(w); ok('A: cấu hình mới có hiệu lực (sheetUrl, nguồn tra cứu)', stA1.sheetUrl === urlA2 && /HoSoKeo_QC/.test(stA1.active.detail), stA1);
    await w.evaluate(() => window.hak.congTy.doi()); await app.close();
    const hA1 = sha(F.a);
    ok('Sau thao tác ở A: tệp SQLite của B và C KHÔNG đổi byte', sha(F.b) === h0.b && sha(F.c) === h0.c);
    ok('Đối chứng dương: tệp SQLite của A đã đổi', hA1 !== h0.a);

    /* ===== B: nhập dữ liệu có CCCD/biển số TRÙNG A; đổi sheetUrl riêng ===== */
    app = await launch(ud); w = await moCongTy(app, 'b');
    const stB0 = await lookupStatus(w), pcB = lotPc('b', N.pcB, CT.b.bien), kgB = pcB.reduce((s, x) => s + x.kg, 0);
    D = (await dbAll(w)).db;
    ok('B trước nhập: không thấy dữ liệu A (phiếu, đối tượng, xe) và cấu hình tra cứu của B còn nguyên (không bị A đổi)', lo(D, 'b').pc.length === 0 && !(D.dmDoiTuong || []).length && !(D.dmXe || []).length && stB0.sheetUrl === CT.b.url && /gia_lap_chuan|Excel/.test(stB0.active.source + stB0.active.detail) && !/HoSoKeo_QC/.test(stB0.active.detail), stB0);
    await importPc(w, 'b', xlsxFile('pc-b.xlsx', aoaPc(pcB), 'PHIEU_CAN')); await xacNhanHopDongPhieu(w); await stSave(w); D = (await dbAll(w)).db;
    ok('B: nhập ' + N.pcB + ' phiếu cân: đủ bản ghi, tổng khối lượng khớp, không phiếu nào của A', lo(D, 'b').pc.length === N.pcB && kgOf(lo(D, 'b').pc) === kgB && lo(D, 'b').pc.every(p => /^BPC/.test(p.soPhieu)), [lo(D, 'b').pc.length, kgOf(lo(D, 'b').pc), kgB]);
    const xemDtB = await importDm(w, 'setdt', 'input[data-dtfile]', xlsxFile('dt-b.xlsx', aoaDt('b', N.dtB, 49000000000), 'DoiTuong'), '#dtExcelLuu', '#dtXemTbl');   // cùng dải CCCD với A
    ok('B: cùng dải CCCD với A vẫn là 60 “mới” (không bị coi trùng/xung đột với A)', xemDtB.moi === N.dtB && !xemDtB.trung && !xemDtB.loi, xemDtB);
    await w.click('#dtExcelLuu'); await w.waitForTimeout(800); D = (await dbAll(w)).db;
    ok('B: lưu: đúng 60 đối tượng, không lẫn đối tượng của A', (D.dmDoiTuong || []).length === N.dtB && D.dmDoiTuong.every(o => /^TỔ B /.test(o.ten)), (D.dmDoiTuong || []).length);
    ok('B: đổi liên kết Sheets riêng', (await w.evaluate(u => window.hak.lookup.setSheet(u), 'https://docs.google.com/spreadsheets/d/BBBB7777/edit')).ok !== false && (await lookupStatus(w)).sheetUrl.includes('BBBB7777'));
    await w.evaluate(() => window.hak.congTy.doi()); await app.close();
    ok('Sau thao tác ở B: tệp SQLite của C không đổi byte; tệp A không đổi so với sau thao tác ở A', sha(F.c) === h0.c && sha(F.a) === hA1);

    /* ===== C: không thao tác; chứng minh không nhận gì từ A/B ===== */
    app = await launch(ud); w = await moCongTy(app, 'c'); D = (await dbAll(w)).db; const stC = await lookupStatus(w);
    ok('C (chưa từng đổi): lô không có phiếu, danh mục trống, liên kết Sheets và bản tra cứu là của C', lo(D, 'c').pc.length === 0 && !(D.dmDoiTuong || []).length && !(D.dmXe || []).length && stC.sheetUrl === CT.c.url && !/HoSoKeo_QC/.test(stC.active.detail), stC);
    ok('C: không có bản ghi nào mang dấu A/B', !/APC|BPC|TỔ A|TỔ B/.test(JSON.stringify(D)));
    await w.evaluate(() => window.hak.congTy.doi()); await app.close();
    const hC1 = sha(F.c);   // mở công ty tự nó ghi nhẹ vào tệp (phiên, mốc mở): lấy mốc SAU lần mở này để so sau khi khởi động lại

    /* ===== khởi động lại: A, B giữ đủ dữ liệu + cấu hình riêng; C vẫn trống ===== */
    app = await launch(ud); w = await moCongTy(app, 'a'); D = (await dbAll(w)).db;
    ok('Khởi động lại, mở A: dữ liệu A nguyên vẹn (so khớp từng trường), sheetUrl mới của A', JSON.stringify({pc: lo(D, 'a').pc, dt: D.dmDoiTuong, xe: D.dmXe}) === snapA && (await lookupStatus(w)).sheetUrl === urlA2);
    await w.evaluate(() => window.hak.congTy.doi()); await app.close();
    app = await launch(ud); w = await moCongTy(app, 'b'); D = (await dbAll(w)).db; const stB1 = await lookupStatus(w);
    ok('Khởi động lại, mở B: 120 phiếu, 60 đối tượng, 0 xe, liên kết Sheets của B, bản tra cứu của B (không phải bản của A)', lo(D, 'b').pc.length === N.pcB && D.dmDoiTuong.length === N.dtB && !(D.dmXe || []).length && stB1.sheetUrl.includes('BBBB7777') && !/HoSoKeo_QC/.test(stB1.active.detail), stB1);
    await w.evaluate(() => window.hak.congTy.doi()); await app.close();
    ok('Sau khởi động lại và mở A, B: tệp C không đổi byte so với sau lần mở C', sha(F.c) === hC1);
  } finally {
    try { await app.close(); } catch (_) {}
    try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {}
  }
  console.log('KẾT QUẢ E2E TC-26 (EXCEL A/B/C, ĐƯỜNG PRODUCTION): ' + (fail === 0 ? 'ĐẠT TOÀN BỘ' : fail + ' lỗi'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
