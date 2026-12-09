'use strict';
/* LC-34 — Giao diện không thực thi nội dung người dùng nhập và không tải script/tài nguyên mạng, trên APP THẬT (Electron, mã nguồn).
 * Nạp chuỗi tấn công (thẻ script, img onerror, svg onload, iframe/link/script trỏ mạng, javascript:) vào MỌI trường tên/ghi chú của hồ sơ:
 * chủ rừng, lô rừng, giấy tờ, nhân công, xe, phiếu cân, đối tác, công ty mua hàng; rồi duyệt các màn (Trang chủ, hồ sơ chủ rừng, từng tab lô,
 * Danh mục, Bảng/Định mức, Cài đặt) và ô tìm kiếm. Yêu cầu: không mã nào chạy (window.__xss không có), không có yêu cầu http/https/ws ra ngoài,
 * DOM không sinh phần tử từ chuỗi nhập (không có img/svg/iframe/script/link mang dấu tấn công), chuỗi hiện ra dưới dạng chữ.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-lc34-noi-dung-nhap.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, maPhanHoi, taoFile: taoFileGoc, b64} = require('../tests/helpers/hak-issuer');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-lc34-'));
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
const khung = async w => { await w.waitForSelector('#taoPanel:not([hidden])', {timeout: 20000}); return w.innerText('#taoPanel'); };
const admin = {user: 'company-test-admin', password: 'Company-Test-2026!', confirm: 'Company-Test-2026!'};
const install = {user: 'install-test-admin', password: 'Install-Test-2026!', confirm: 'Install-Test-2026!'};
const loginCompany = async (w, setup) => {
  await w.waitForSelector('#accountForm:visible', {timeout: 30000});
  await w.fill('#accountUser', admin.user);
  await w.fill('#accountPassword', admin.password);
  if (setup) await w.fill('#accountConfirm', admin.confirm);
  await w.click('#accountForm button[type=submit]');
  await w.waitForSelector('#side', {timeout: 30000});
};
const manChon = async w => { await w.waitForSelector('#dsCongTy .muc', {timeout: 30000}); await w.waitForFunction(() => !document.querySelector('#dsCongTy').dataset.dangTai, null, {timeout: 30000}); };
const loginInstall = async w => {
  const r = await w.evaluate(x => window.hak.installAdmin.login(x), install);
  if (!r.ok) throw Error('Install Admin: ' + JSON.stringify(r));
  await w.reload(); await manChon(w);
  await w.waitForSelector('#themBtn:not([disabled])', {timeout: 30000});
};
const themB = async (w, treo) => {
  await loginInstall(w);
  await w.click('#themBtn'); await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2);
  const k = await khung(w);
  if (!k.includes('0309999999')) throw Error('Không hiện khung tạo dữ liệu B: ' + k.slice(0, 200));
  await w.click('#chonThuMucBtn'); await sleep(500);
  // Tiến trình chính treo giữa lúc xử lý: không chờ cú bấm hoàn tất (Playwright chờ trình duyệt xác nhận input).
  if (treo) { w.click('#taoBtn').catch(() => {}); } else await w.click('#taoBtn');
};
const doc = f => { try { return fs.readFileSync(f); } catch (e) { return null; } };
const bang = (a, b) => (a === null && b === null) || (!!a && !!b && a.equals(b));


const P = [
  '<script>window.__xss=(window.__xss||0)+1</script>',
  '<img src=x onerror="window.__xss=(window.__xss||0)+1">',
  '"><svg onload="window.__xss=(window.__xss||0)+1">',
  "'><iframe src=\"https://evil.invalid/f.html\"></iframe>",
  '<link rel=stylesheet href="https://evil.invalid/a.css"><script src="https://evil.invalid/x.js"></script>',
  'javascript:window.__xss=(window.__xss||0)+1',
  '{{constructor.constructor("window.__xss=1")()}}',
  '<a href="javascript:window.__xss=1" id="lc34a">bấm</a>'
];
const p = i => 'LC34 ' + P[i % P.length];
(async () => {
  const errs = [], mang = [];
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1'); fs.mkdirSync(D1, {recursive: true});
  const app = await launch(ud, {HAKQN_PICK_DIR: D1}); const w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  w.on('request', r => { if (!/^(file|data|blob|about|devtools|chrome|chrome-extension):/.test(r.url())) mang.push(r.url()); });
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT1); await khung(w);
  await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn'); await loginCompany(w, true);
  const ghi = await w.evaluate(P => {
    const s = i => 'LC34 ' + P[i % P.length];
    const db = window.hak.loadSync().db; let i = 0;
    db.rs.own1 = {id: 'own1', info: {ma: 'CR' + 1, ten: s(i++), danhXung: 'Ông', cccd: '049090000001', diaChi: s(i++), ghiChu: s(i++), sdt: s(i++)}, forests: {
      fa: {id: 'fa', info: {maRung: s(i++), tenRung: s(i++), diaDiem: s(i++), ghiChu: s(i++), dienTich: 2, giayTo: [{loai: 'Khác', ten: s(i++), so: s(i++), ngayCap: '01/01/2020', coQuan: s(i++)}]},
        doi: [{id: 'd1', ten: s(i++), hinhThuc: 'khoan'}], hdvc: [],
        nc: [{stt: 1, ten: s(i++), cccd: '049090000002', vaiTro: 'Tổ trưởng', diaChi: s(i++), noiCap: s(i++), doiId: 'd1'}],
        dx: [{stt: 1, bienSo: '92C-12345', taiXe: s(i++), chuXe: s(i++)}],
        pc: [{stt: 1, soPhieu: s(i++), ngay: '01/10/2026', bienSo: '92C-12345', kl: 10, ghiChu: s(i++)}], nhatKy: []}}};
    db.congTy = db.congTy || {}; db.congTy.c_lc34 = {id: 'c_lc34', ten: s(i++), diaChi: s(i++), mst: '0101010101'};
    return window.hak.save(db);
  }, P);
  ok('nạp chuỗi tấn công vào các trường hồ sơ', ghi && ghi.ok !== false, JSON.stringify(ghi).slice(0, 200));
  await w.reload(); await w.waitForSelector('#side', {timeout: 30000});
  const bam = async sel => { for (const h of await w.$$(sel)) { try { if (await h.isVisible()) { await h.click({timeout: 3000}); await sleep(250); } } catch (_) {} } };
  await bam('#navHome'); await bam('[data-open=own1]');
  await bam('[data-tab]'); await bam('[data-forest=fa]'); await bam('[data-ftab]');
  for (const n of ['#navDm', '#navBld', '#navNorm', '#navSet']) { await bam(n); await bam('[data-tab]'); }
  let soO = 0;
  await bam('#navHome');
  for (const tim of await w.$$('input:not([type]), input[type=search], input[type=text], textarea')) {
    try { if (!(await tim.isVisible()) || !(await tim.isEditable())) continue; await tim.fill(P[1]); await sleep(300); await tim.fill(P[2]); await sleep(300); await tim.fill(''); soO++; } catch (_) {}
    if (soO >= 6) break;
  }
  ok('gõ chuỗi tấn công vào các ô nhập đang hiển thị (' + soO + ' ô)', soO > 0);
  await bam('#navHome'); await bam('[data-open=own1]'); await bam('[data-forest=fa]'); await bam('[data-ftab]');
  await sleep(1500);
  const kq = await w.evaluate(() => ({xss: window.__xss, sinhPhanTu: [...document.querySelectorAll('img[onerror],svg[onload],iframe[src*="evil.invalid"],script[src*="evil.invalid"],link[href*="evil.invalid"],a#lc34a')].length,
    vanBan: document.body.innerText.includes('LC34 '), scripts: [...document.scripts].filter(s => /__xss/.test(s.textContent)).length}));
  ok('không mã nhập nào được thực thi (window.__xss không có)', kq.xss === undefined, JSON.stringify(kq));
  ok('DOM không sinh phần tử từ chuỗi nhập (img/svg/iframe/script/link/a)', kq.sinhPhanTu === 0 && kq.scripts === 0, JSON.stringify(kq));
  ok('đối chứng: chuỗi nhập hiện ra dưới dạng chữ trên màn hình', kq.vanBan === true);
  ok('không có yêu cầu mạng http/https/ws ra ngoài', mang.length === 0, mang.slice(0, 5).join(', '));
  const doiChung = await w.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<img src="data:," onerror="window.__xssDc=1">'; document.body.appendChild(d);
    const n = document.querySelectorAll('img[onerror]').length; d.remove(); return n; });
  ok('đối chứng bộ phát hiện: phần tử chèn bằng innerHTML bị đếm được (bộ chọn hoạt động)', doiChung === 1, String(doiChung));
  await app.close();
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
