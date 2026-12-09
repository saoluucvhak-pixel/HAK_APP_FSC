'use strict';
/* Bước 2 (V4.0, an ninh giao diện) — dữ liệu từ file Excel danh mục (Đối tượng, Xe vận chuyển) đi vào innerHTML của bảng xem trước
 * và bảng danh mục sau khi lưu xuống SQLite. Nạp chuỗi tấn công vào MỌI ô chữ của hai file, mở xem trước, lưu, rồi mở lại danh mục.
 * Yêu cầu: không mã nào chạy (window.__xss không có), DOM không sinh img/svg/script/iframe từ chuỗi nhập, chuỗi hiện ra dưới dạng chữ.
 * Chạy: xvfb-run -a node scripts/e2e-xss-excel-danh-muc.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os');
const XLSX = require('xlsx');
const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-xssdm-'));
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const xlsx = (ten, rows) => { const f = path.join(dir, ten), wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(rows); Object.keys(ws).filter(k => /^[A-Z]+\d+$/.test(k)).forEach(k => { ws[k].t = 's'; }); XLSX.utils.book_append_sheet(wb, ws, 'S'); XLSX.writeFile(wb, f); return f; };
const P = i => ['<img src=x onerror="window.__xss=(window.__xss||0)+1">XSS' + i, '"><svg onload="window.__xss=(window.__xss||0)+1">XSS' + i,
  '<script>window.__xss=(window.__xss||0)+1</script>XSS' + i, "'><iframe src=\"javascript:window.top.__xss=1\"></iframe>XSS" + i][i % 4];
const KHAM = () => document.querySelectorAll('img[onerror],svg[onload],script:not([src]):not([type]),iframe').length;

(async () => {
  const app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox', '--user-data-dir=' + path.join(dir, 'ud')], env: {...process.env, HAKQN_CLOSE: 'discard', HAKQN_DB: path.join(dir, 'd.sqlite'), HAKQN_USERDATA: path.join(dir, 'ud'), HAKQN_DOWNLOAD_DIR: path.join(dir, 'out')}});
  const w = require('./_hd30').boc(await app.firstWindow()); const errs = []; w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept()); await w.waitForSelector('#side');
  const scr0 = await w.evaluate(() => document.querySelectorAll('script').length);
  const kiem = async (ten) => {
    const k = await w.evaluate(([n0]) => ({xss: window.__xss, sinh: document.querySelectorAll('img[onerror],svg[onload],iframe').length, scr: document.querySelectorAll('script').length - n0, chu: (document.body.innerText.match(/XSS\d/g) || []).length}), [scr0]);
    ok(ten + ': không mã nào chạy, không sinh phần tử từ chuỗi nhập, chuỗi hiện dạng chữ', k.xss === undefined && k.sinh === 0 && k.scr <= 0 && k.chu > 0, JSON.stringify(k));
  };
  await w.click('#navDm'); await w.click('#setTab_setdt'); await w.waitForSelector('#dtBang');
  let i = 0; const dt = xlsx('dt.xlsx', [['Mã đối tượng', 'Tên đối tượng', 'Loại', 'Mã số thuế', 'Địa chỉ', 'Số điện thoại', 'Ký hợp đồng', 'Người đại diện', 'Chức vụ người đại diện', 'Họ tên', 'CCCD', 'Ngày cấp', 'Nơi cấp', 'Thường trú', 'Giới tính', 'SĐT người', 'Vị trí mặc định', 'Chức danh khi ký', 'Vai trò'],
    ['', P(i++), 'Cá nhân', '', P(i++), '0905000111', 'Không', '', '', P(i++), '049085000123', '01/01/2021', P(i++), P(i++), 'Nam', '0905000111', '', P(i++), 'Nhân công'],
    [P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++)]]);
  await w.setInputFiles('input[data-dtfile]', dt); await w.waitForSelector('#dtXemTbl');
  await kiem('xem trước Excel đối tượng');
  if (await w.$('#dtExcelLuu')) { await w.click('#dtExcelLuu'); await w.waitForTimeout(600); }
  await w.click('#setTab_setdt'); await w.waitForSelector('#dtBang'); await w.waitForTimeout(300);
  const daLuuDt = await w.evaluate(() => (window.hak.loadSync().db.dmDoiTuong || []).length);
  ok('đối tượng có chuỗi tấn công vẫn lưu được như chữ (SQLite)', daLuuDt >= 1, String(daLuuDt));
  await kiem('danh mục đối tượng sau khi lưu');

  await w.click('#setTab_setxe'); await w.waitForSelector('#xeBang');
  const xe = xlsx('xe.xlsx', [['Ngày cập nhật', 'Số BKS', 'Ngày hết hạn kiểm định', 'Ngày hết hạn bảo hiểm', 'Loại xe', 'Chủ xe', 'CCCD / MST chủ xe'],
    ['01/11/2026', '92C-111.11', '31/12/2027', '30/06/2027', P(i++), '', ''],
    [P(i++), P(i++), P(i++), P(i++), P(i++), P(i++), P(i++)]]);
  await w.setInputFiles('input[data-xefile]', xe); await w.waitForSelector('#xeXemTbl');
  await kiem('xem trước Excel xe');
  const giaTriO = await w.$$eval('#xeXemTbl input[data-k=loaiXe]', e => e.map(x => x.value));
  ok('ô sửa trong bảng xem trước giữ nguyên chuỗi gốc (thoát ký tự trong value="…")', giaTriO.some(v => v.startsWith('<') && /XSS\d/.test(v)), JSON.stringify(giaTriO));
  if (await w.$('#xeExcelLuu')) { await w.click('#xeExcelLuu'); await w.waitForTimeout(600); }
  await w.click('#setTab_setxe'); await w.waitForSelector('#xeBang'); await w.waitForTimeout(300);
  ok('xe có chuỗi tấn công lưu được như chữ (SQLite)', await w.evaluate(() => (window.hak.loadSync().db.dmXe || []).some(x => /XSS\d/.test(x.loaiXe || ''))));
  await kiem('danh mục xe sau khi lưu');
  await w.fill('[data-sfq=dm_xe]', 'XSS').catch(() => {}); await w.waitForTimeout(400);
  await kiem('tìm kiếm trong danh mục xe');
  ok('không có lỗi trang', errs.length === 0, errs.join(' | '));
  await app.close();
  console.log(fail ? 'KẾT QUẢ: LỖI (' + fail + ')' : 'KẾT QUẢ: ĐẠT'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
