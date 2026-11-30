'use strict';
/* Nhiều công ty trên một máy, trong app thật (Electron, mã nguồn): nhập giấy phép của công ty chưa có trong danh sách → khung "Tạo dữ liệu cho công ty này"
 * (tên + MST theo giấy phép, thư mục lưu, Chọn thư mục / Tạo dữ liệu / Hủy); tạo dữ liệu mới ở <thư mục>/<MST>, thêm vào companies.json, giấy phép lưu
 * license-<MST>.haklic. Thư mục đã có dữ liệu của công ty khác / đã thuộc công ty khác trong danh sách: từ chối, không đổi danh sách.
 * Máy đã có danh sách: giấy phép công ty khác KHÔNG ghi đè file giấy phép của công ty đang dùng; giấy phép cùng MST thay giấy phép của mục đó và mở như cũ.
 * Setup truyền --hakqn-data-dir=<thư mục>: dùng thư mục đó, không hỏi. (Kịch bản "Thêm công ty" trong app: Task 5.)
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
  env: {...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, ...e}});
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

(async () => {
  const errs = [];
  // ---- 1. máy trống: giấy phép công ty 4001234567 → khung "Tạo dữ liệu", chọn D1 → D1/4001234567/hakqn.sqlite ----
  const ud = path.join(base, 'ud'), D1 = path.join(base, 'D1');
  fs.mkdirSync(D1, {recursive: true});
  let app = await launch(ud, [], {HAKQN_PICK_DIR: D1}), w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode');
  await guiGiayPhep(w, CT1);
  const k1 = await khung(w);
  ok('máy trống: hiện khung "Tạo dữ liệu cho công ty này" với tên và MST theo giấy phép', /Tạo dữ liệu cho công ty này/.test(k1) && k1.includes(CT1.TenCty) && k1.includes('4001234567'), k1.slice(0, 300));
  ok('khung tạo dữ liệu: có nút Chọn thư mục, Tạo dữ liệu, Hủy; form kích hoạt ẩn', !!(await w.$('#chonThuMucBtn:visible')) && !!(await w.$('#taoBtn:visible')) && !!(await w.$('#huyTaoBtn:visible')) && !(await w.$('#activateForm:visible')));
  ok('chưa bấm Tạo dữ liệu: chưa vào app, chưa có companies.json, chưa có file giấy phép theo MST', (await w.$('#side')) === null && !fs.existsSync(path.join(ud, 'companies.json')) && !fs.existsSync(path.join(ud, 'license-4001234567.haklic')));
  ok('kênh làm việc vẫn bị chặn khi đang ở khung tạo dữ liệu', (await w.evaluate(() => window.hak.owners.list())).code === 'LICENSE_REQUIRED');
  await w.click('#chonThuMucBtn');
  await w.waitForFunction(d => document.getElementById('taoThuMuc').textContent.includes(d), path.join(D1, '4001234567'), {timeout: 10000});
  ok('chọn thư mục D1: hiện đường dẫn dữ liệu D1/4001234567', (await w.innerText('#taoThuMuc')).includes(path.join(D1, '4001234567')));
  await w.click('#taoBtn');
  await w.waitForSelector('#side', {timeout: 30000});
  ok('bấm Tạo dữ liệu: vào giao diện làm việc', true);
  await app.close();
  let ds = docDs(ud);
  ok('đã tạo D1/4001234567/hakqn.sqlite gắn MST của giấy phép', fs.existsSync(path.join(D1, '4001234567', 'hakqn.sqlite')) && CT.docDuLieu(path.join(D1, '4001234567', 'hakqn.sqlite')).marker === '4001234567');
  ok('companies.json có 1 mục đúng MST, tên, thư mục, đang dùng', !!ds && ds.items.length === 1 && ds.active === '4001234567' && ds.items[0].ten === CT1.TenCty && ds.items[0].dataDir === path.join(D1, '4001234567') && ds.items[0].licenseFile === 'license-4001234567.haklic', JSON.stringify(ds));
  ok('giấy phép lưu ở license-4001234567.haklic, không còn file tạm, không tạo license.haklic', fs.existsSync(path.join(ud, 'license-4001234567.haklic')) && !fs.existsSync(path.join(ud, 'license.haklic')) && !fs.readdirSync(ud).some(n => /moi\.haklic|\.tmp$/.test(n)), fs.readdirSync(ud).join(','));
  ok('settings.json trỏ thư mục dữ liệu của công ty mới; không tạo dữ liệu ở thư mục mặc định', JSON.parse(fs.readFileSync(path.join(ud, 'settings.json'), 'utf8')).dataDir === path.join(D1, '4001234567') && !fs.existsSync(path.join(ud, 'hakqn.sqlite')));
  app = await launch(ud); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message)); await w.waitForSelector('#side', {timeout: 30000});
  ok('mở lại: vào thẳng giao diện làm việc với công ty vừa tạo', (await w.$('#requestCode')) === null);
  await app.close();

  // ---- 2. "Thêm công ty" trong app: Task 5 ----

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
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2);
  const k4 = await khung(w);
  ok('có danh sách, giấy phép công ty chưa có: hiện khung tạo dữ liệu cho công ty đó', k4.includes(CT2.TenCty) && k4.includes('0309999999'), k4.slice(0, 200));
  ok('không ghi giấy phép công ty khác vào file license-4001234567.haklic', !fs.existsSync(path.join(ud, 'license-4001234567.haklic')), fs.readdirSync(ud).join(','));
  await w.click('#chonThuMucBtn'); await sleep(500); await w.click('#taoBtn');
  const fb4 = await phanHoiTao(w);
  ok('thư mục đã thuộc công ty khác trong danh sách: từ chối, nêu công ty', fb4.includes(CT1.TenCty), fb4.slice(0, 300));
  ok('từ chối: companies.json không đổi', fs.readFileSync(path.join(ud, 'companies.json'), 'utf8') === dsTruoc);
  await w.click('#huyTaoBtn'); await w.waitForSelector('#activateForm:visible', {timeout: 10000});
  // giấy phép cùng MST với mục đã có: thay giấy phép của mục đó, mở như cũ
  await guiGiayPhep(w, CT1); await w.waitForSelector('#side', {timeout: 30000});
  ok('giấy phép MST đã có trong danh sách: mở thẳng dữ liệu của công ty đó', true);
  await app.close();
  ds = docDs(ud);
  ok('giấy phép lưu lại ở license-4001234567.haklic; danh sách vẫn 1 mục, không còn file tạm', fs.existsSync(path.join(ud, 'license-4001234567.haklic')) && ds.items.length === 1 && ds.active === '4001234567' && !fs.readdirSync(ud).some(n => /moi\.haklic/.test(n)), fs.readdirSync(ud).join(','));

  // ---- 5. Setup truyền --hakqn-data-dir: dùng thư mục đó, không có nút chọn thư mục ----
  const ud3 = path.join(base, 'ud3'), D3 = path.join(base, 'D3');
  fs.mkdirSync(D3, {recursive: true});
  app = await launch(ud3, ['--hakqn-data-dir=' + D3]); w = await app.firstWindow(); w.on('pageerror', e => errs.push(e.message));
  await w.waitForSelector('#requestCode'); await guiGiayPhep(w, CT2); await khung(w);
  ok('--hakqn-data-dir: hiện thư mục D3/0309999999, không có nút Chọn thư mục', (await w.innerText('#taoThuMuc')).includes(path.join(D3, '0309999999')) && !(await w.$('#chonThuMucBtn:visible')), await w.innerText('#taoThuMuc'));
  await w.click('#taoBtn'); await w.waitForSelector('#side', {timeout: 30000});
  await app.close();
  ds = docDs(ud3);
  ok('--hakqn-data-dir: dữ liệu ở D3/0309999999, danh sách có công ty đó', fs.existsSync(path.join(D3, '0309999999', 'hakqn.sqlite')) && ds && ds.items.length === 1 && ds.items[0].dataDir === path.join(D3, '0309999999'), JSON.stringify(ds));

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

  ok('không có lỗi script trên màn hình', errs.length === 0, errs.join(' | '));
  fs.rmSync(base, {recursive: true, force: true});
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
