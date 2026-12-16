'use strict';
/* Kiểm thử xuất biểu mẫu Word BM-01..BM-19 và ZIP trong Electron thật (xvfb-run node scripts/e2e-export.js) */
const {_electron: electron} = require('playwright-core');
const {saveStage: stSave, xacNhanHopDongPhieu} = require('./lib-stage');
const path = require('path'), fs = require('fs'), os = require('os');
const JSZip = require('jszip');
const root = path.join(__dirname, '..'), FIX = path.join(root, 'tests', 'fixtures');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-ex-')), out = process.env.OUT || path.join(dir, 'out');
let fail = 0; const ok = (n, c) => { console.log((c ? 'ĐẠT  ' : 'LỖI  ') + n); if (!c) fail++; };
(async () => {
  const app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env, HAKQN_TEST_LEGACY_IMPORT: '1', HAKQN_CLOSE: 'discard', HAKQN_DB: path.join(dir, 'ex.sqlite'), HAKQN_DOWNLOAD_DIR: out}});
  const w = require('./_hd30').boc(await app.firstWindow()); const errs = []; w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept());
  await w.waitForSelector('#side');
  await w.click('text=+ Chủ rừng mới');
  for (const [k, v] of Object.entries({ma: 'CR-001', ten: 'NGUYỄN PHƯỚC TÁM', soHopDong: 'HD-001', ngayKyHopDong: '01/10/2026', cccd: '049067005459', ngayCap: '15/08/2021', noiCap: 'CA', diaChi: 'Đà Nẵng'})) await w.fill(`#infoForm [name="${k}"]`, v);
  await w.check('#infoForm [name="danhXung"][value="Ông"]'); await w.click('#infoForm button[type=submit]');
  await w.click('[data-tab=rung]'); await w.click('text=+ Rừng mới');
  const muc = id => w.locator('.mucNav [data-muc-lo=' + id + ']').click();
  await w.fill('#forestForm [name=diaDiem]', 'Thôn Hòa Phú, Xã Xuân Phú, Tp Đà Nẵng'); await w.fill('#forestForm [name=dienTich]', '2,5');
  await w.fill('#forestForm [name=tuNgay]', '01/10/2026'); await w.fill('#forestForm [name=denNgay]', '30/11/2026');
  await w.$eval('#forestForm', f => f.requestSubmit());
  await stSave(w); await muc('toado');
  await w.fill('#forestForm [name=cuLy]', '45'); await w.fill('#forestForm [name=lat]', '15.9'); await w.fill('#forestForm [name=lng]', '108.1');
  await w.$eval('#forestForm', f => f.requestSubmit()); await stSave(w);
  await muc('dinhmuc'); await w.fill('#forestForm [name=dinhMucTanHa]', '80');
  await w.$eval('#forestForm', f => f.requestSubmit()); await stSave(w);
  await muc('giaohang'); await w.fill('#vcForm [name=vcKm]', '1000'); await w.$eval('#vcForm', f => f.requestSubmit()); await stSave(w);
  await w.click('[data-ftab=nc]'); await muc('dongia');
  await w.evaluate(() => document.querySelectorAll('#luongForm details').forEach(d => { d.open = true; }));   /* vị trí chưa có người nằm trong mục gập */ await w.fill('#luongForm [name=dt_0]', '340000'); await w.fill('#luongForm [name=dt_1]', '200000'); await w.fill('#luongForm [name=dt_2]', '250000'); await w.$eval('#luongForm', f => f.requestSubmit()); await stSave(w);
  await muc('thanhvien');
  await w.setInputFiles('input[data-file="nc"]', path.join(FIX, 'test_nhancong.xlsx')); await w.waitForTimeout(400); await stSave(w);
  await w.click('[data-ftab=dx]'); await w.setInputFiles('input[data-file="dx"]', path.join(FIX, 'test_doixe.xlsx')); await w.waitForTimeout(400); await stSave(w);
  const hopDong = w.locator('#dsHdVcTbl tr[data-act=chonHd]');
  if (await hopDong.count()) await hopDong.first().click();
  await muc('phieu');
  await w.setInputFiles('input[data-file="pc"]', path.join(FIX, 'test_phieucan.xlsx')); await w.waitForTimeout(400); await xacNhanHopDongPhieu(w); await stSave(w);
  await w.click('[data-ftab=xuat]'); await w.click('[data-xtab=all]');
  for (const [k, v] of [['soKT', '07'], ['soVC', '09'], ['ngayKy', '01/10/2026']]) await require('./lib-stage').setExp(w, k, v);
  await w.evaluate(() => { const d = document.getElementById('xuatNhieuDot'); if (d) d.open = true; }); await w.waitForTimeout(100);   // 3.9.12: nút tải theo đợt nằm trong khối gập “In nhiều đợt”; mở như người dùng để bấm được mọi nút tải
  const btns = await w.$$('button[data-act=dl]'); let done = 0; const disabled = [];
  for (let bi = 0; bi < btns.length; bi++) {
    const b = (await w.$$('button[data-act=dl]'))[bi];   // lấy lại nút mỗi lần: sau khi tải, thông báo cảnh báo làm giao diện vẽ lại
    const kind = await b.getAttribute('data-kind');
    if (await b.isDisabled()) { disabled.push(kind); continue; }
    const before = fs.existsSync(out) ? fs.readdirSync(out).length : 0;
    await b.click();
    for (let i = 0; i < 50 && (fs.existsSync(out) ? fs.readdirSync(out).length : 0) <= before; i++) await w.waitForTimeout(100);
    done++;
  }
  await w.waitForTimeout(800);
  const files = fs.readdirSync(out);
  const docx = files.filter(f => f.endsWith('.docx')), zips = files.filter(f => f.endsWith('.zip'));
  console.log('Nút tải: ' + btns.length + ', đã bấm ' + done + ', bị khóa: ' + (disabled.join(', ') || 'không'));
  console.log('File: ' + files.length + ' (' + docx.length + ' .docx, ' + zips.length + ' .zip)');
  // Kiểm tra từng .docx mở được và có mã biểu mẫu ở chân trang
  const codes = new Set(); let bad = 0;
  for (const f of docx) {
    try { const z = await JSZip.loadAsync(fs.readFileSync(path.join(out, f))); const doc = await z.file('word/document.xml').async('string');
      const foot = Object.keys(z.files).filter(n => /word\/footer\d*\.xml/.test(n)); let ft = ''; for (const n of foot) ft += await z.file(n).async('string');
      (ft + doc).replace(/BM-(\d\d)/g, (m, d) => codes.add('BM-' + d)); if (!/Tiếng|CỘNG HÒA|Bên|BIÊN BẢN|HỢP ĐỒNG|BẢNG|SỔ|DANH SÁCH|PHIẾU|NHẬT KÝ|CAM KẾT|SỔ/.test(doc)) bad++; }
    catch (e) { bad++; }
  }
  // Gói ZIP toàn bộ hồ sơ: kiểm tra mã biểu mẫu của từng file bên trong (các nút tải lẻ cùng tên người có thể ghi đè nhau trong thư mục kiểm thử)
  const allZip = zips.find(f => /_all(_BAN_NHAP)?\.zip$/.test(f));
  if (allZip) {
    const z = await JSZip.loadAsync(fs.readFileSync(path.join(out, allZip)));
    for (const n of Object.keys(z.files).filter(n => n.endsWith('.docx'))) {
      const dz = await JSZip.loadAsync(await z.file(n).async('nodebuffer'));
      let t = ''; for (const m of Object.keys(dz.files).filter(m => /word\/(document|footer\d*)\.xml/.test(m))) t += await dz.file(m).async('string');
      t.replace(/BM-(\d\d)/g, (m, d) => codes.add('BM-' + d));
    }
  }
  // Hồ sơ này là hình thức GIAO KHOÁN: không có BM-03 (hợp đồng lao động từng người, chỉ dùng khi chủ rừng ký trực tiếp) mà có BM-20 (Giấy ủy quyền).
  // BM-03 ở hình thức trực tiếp được kiểm tra riêng trong scripts/e2e-hopdong.js.
  const want = [...Array.from({length: 19}, (_, i) => 'BM-' + String(i + 1).padStart(2, '0')).filter(c => c !== 'BM-03'), 'BM-20'];
  const miss = want.filter(c => !codes.has(c));
  ok('mọi file .docx mở được, có nội dung tiếng Việt', bad === 0 && docx.length > 0);
  ok('xuất đủ BM-01 đến BM-20 (giao khoán: có BM-20 Giấy ủy quyền, không có BM-03)' + (miss.length ? ' (thiếu ' + miss.join(', ') + ')' : ''), miss.length === 0);
  if (allZip) { const z = await JSZip.loadAsync(fs.readFileSync(path.join(out, allZip))); ok('gói ZIP toàn bộ hồ sơ mở được (' + Object.keys(z.files).filter(n => n.endsWith('.docx')).length + ' file .docx)', Object.keys(z.files).some(n => n.endsWith('.docx'))); }
  else ok('có gói ZIP toàn bộ hồ sơ', false);
  // FSC-25: JSZip.file() GHI ĐÈ IM LẶNG khi trùng đường dẫn. Bọc JSZip.prototype.file trong renderer để ghi lại mọi lần thêm tệp,
  // bấm lại “Tải toàn bộ”, rồi khẳng định: không lần thêm nào trùng tên trong gói, và ZIP tải về chứa đúng từng tệp đã thêm.
  {
    await w.evaluate(() => { const Z = window.JSZip, f0 = Z.prototype.file; window.__zipAdds = []; let id = 0;
      Z.prototype.file = function (name, data, o) { if (data !== undefined && typeof name === 'string') { if (!this.__id) this.__id = ++id; window.__zipAdds.push([this.__id, name]); } return f0.apply(this, arguments); }; });
    const btnAll = await w.$('button[data-act=dl][data-kind=all]');
    const truoc = new Set(fs.readdirSync(out));
    if (btnAll && !(await btnAll.isDisabled())) { await btnAll.click(); for (let i = 0; i < 80 && fs.readdirSync(out).every(f => truoc.has(f)); i++) await w.waitForTimeout(100); await w.waitForTimeout(500); }
    const moi = fs.readdirSync(out).filter(f => !truoc.has(f) && f.endsWith('.zip'));
    const adds = await w.evaluate(() => window.__zipAdds || []);
    const goi = [...new Set(adds.map(x => x[0]))].map(i => adds.filter(x => x[0] === i).map(x => x[1])).find(n => n.includes('00_Muc_luc.docx')) || [];
    const dup = goi.filter((n, i) => goi.indexOf(n) !== i);
    ok('FSC-25: gói “Tải toàn bộ” thêm ' + goi.length + ' tệp, không tên nào trùng (không biểu mẫu nào bị ghi đè im lặng)', goi.length > 1 && dup.length === 0, dup.join(', '));
    // tệp tải về có thể trùng tên với lần bấm trước (ghi đè trong thư mục thử) → đọc tệp _all mới nhất
    const allNow = moi.find(f => /_all(_BAN_NHAP)?\.zip$/.test(f)) || zips.find(f => /_all(_BAN_NHAP)?\.zip$/.test(f));
    const z = await JSZip.loadAsync(fs.readFileSync(path.join(out, allNow)));
    const inZip = Object.keys(z.files).filter(n => !z.files[n].dir).sort();
    ok('FSC-25: ZIP tải về chứa đúng từng tệp đã thêm, không mất/không thừa (' + inZip.length + ' mục)', JSON.stringify(inZip) === JSON.stringify([...new Set(goi)].sort()),
      'thiếu: ' + goi.filter(p => !inZip.includes(p)).join(', ') + ' | thừa: ' + inZip.filter(n => !goi.includes(n)).join(', '));
  }
  ok('không có lỗi JavaScript', errs.length === 0); if (errs.length) console.log(errs);
  await app.close();
  console.log('Thư mục kết quả: ' + out);
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
