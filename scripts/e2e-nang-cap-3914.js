'use strict';
/* Bản 3.9.14 (Electron thật, SQLite thật):
 *  - giấy tờ đất ghi mục đích “rừng phòng hộ (RPH)”: màn Kiểm tra có mục chặn “Nguồn gốc đất”, lô không chọn được để tải;
 *  - chủ rừng khai CMND 9 số: mục đối chiếu “CMND chủ rừng”; giấy “Khác” không thay được sổ đỏ trong checklist;
 *  - Tổng quan → “Tải hồ sơ nhiều lô”: chọn các lô sẵn sàng, ra MỘT file ZIP, mỗi lô một thư mục có tờ mục lục; lô bị chặn hết không có trong gói.
 * Chạy: xvfb-run -a node scripts/e2e-nang-cap-3914.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os');
const {promisify} = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const JSZip = require('jszip');
const src = fs.readFileSync(path.join(__dirname, 'e2e-inan2.js'), 'utf8');
const {lot, seed, PC, EXP1, NC3} = new Function(src.slice(src.indexOf('const nv ='), src.indexOf('const plain =')) + '; return {lot, seed, PC, EXP1, NC3};')();
const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-3914-')), out = path.join(dir, 'out');
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const zips = () => fs.existsSync(out) ? fs.readdirSync(out).filter(f => /\.zip$/.test(f)) : [];
const launch = downloadDir => electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env, HAKQN_CLOSE: 'discard', HAKQN_DB: path.join(dir, 't.sqlite'), HAKQN_USERDATA: path.join(dir, 'ud'), HAKQN_DOWNLOAD_DIR: downloadDir, ELECTRON_DISABLE_SECURITY_WARNINGS: '1'}});
(async () => {
  const app = await launch(out);
  const w = require('./_hd30').boc(await app.firstWindow()); const errs = []; w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept()); await w.waitForSelector('#side');
  const A = lot('fa', 'R-A', {exp: {...EXP1}, pc: PC, kl: 29.75}); A.info.donGia = 340000;
  A.info.giayTo = [{loai: 'Giấy chứng nhận QSDĐ', ten: '', so: 'BX 001', ngayCap: '01/01/2015', coQuan: 'UBND huyện', hanDen: '', mucDich: 'Đất rừng sản xuất (RSX)'}];
  /* lô B: người, xe, phiếu cân riêng (không trùng lô A để không sinh mục chéo lô) */
  const B = lot('fb', 'R-B', {exp: {...EXP1, soKT: '016', soVC: '08', ntSo: '04', pcSo: '10'}, kl: 29.75,
    nc: NC3.map((r, i) => ({...r, maRung: 'R-B', ten: r.ten + ' B', cccd: '0490850002' + String(10 + i)})),
    pc: PC.map((p, i) => ({...p, maRung: 'R-B', soPhieu: 'PB' + (i + 1), ngay: String(10 + i) + '/11/2026', bienSo: p.bienSo === '92C-12345' ? '92C-55555' : '92C-66666'}))});
  B.dx = A.dx.map((x, i) => ({...x, maRung: 'R-B', bienSo: i ? '92C-66666' : '92C-55555', cccd: '04900000008' + i}));
  B.info.donGia = 340000; B.info.giayTo = [{loai: 'Khác', ten: 'Hợp đồng giao khoán', so: 'GK 01', ngayCap: '01/01/2020', coQuan: '', hanDen: ''}];
  const C = lot('fc', 'R-C', {nc: [], dx: [], pc: []});
  C.info.giayTo = [{loai: 'Giấy chứng nhận QSDĐ', ten: '', so: 'BX 009', ngayCap: '01/01/2010', coQuan: '', hanDen: '', mucDich: 'Đất rừng phòng hộ (RPH)'}];
  const S = seed([A, B, C]); S.rs.own1.info.cccd = '049067005';   // CMND 9 số: vẫn hợp lệ khi nhập
  const r0 = await w.evaluate(d => window.hak.save(d), S); ok('lưu dữ liệu giả lập 3 lô', r0 && r0.ok, JSON.stringify(r0));
  await w.reload(); await w.waitForSelector('#side');

  const ds = await w.evaluate(() => window.__tnl.ds()), st = k => ds.find(x => x.k === 'own1|' + k) || {};
  ok('tình trạng tải: lô A và lô B sẵn sàng, lô C (rừng phòng hộ) “Mọi biểu mẫu đang bị chặn”', st('fa').san && st('fb').san && !st('fc').san && st('fc').tt === 'Mọi biểu mẫu đang bị chặn', JSON.stringify(ds));

  const kt = async fid => { await w.click('[data-open=own1]').catch(() => {}); await w.click('[data-tab=rung]'); await w.click('[data-forest=' + fid + ']'); await w.click('[data-ftab=kt]'); await w.waitForTimeout(500); return w.innerText('#main'); };
  const tC = await kt('fc');
  ok('lô C: màn Kiểm tra có mục chặn “Nguồn gốc đất”, nêu rừng phòng hộ và số giấy', /Nguồn gốc đất: loại rừng không được khai thác/.test(tC) && /rừng phòng hộ/.test(tC) && /BX 009/.test(tC), tC.slice(0, 600));
  ok('chủ rừng khai CMND 9 số: mục đối chiếu “CMND chủ rừng”', /CMND chủ rừng/.test(tC) && /049067005/.test(tC));
  const tB = await kt('fb');
  ok('lô B chỉ có giấy “Khác”: checklist nêu chưa có sổ đỏ hoặc giấy xác nhận', /Chưa có giấy chứng nhận QSDĐ \(sổ đỏ\) hoặc giấy xác nhận đất/.test(tB), tB.slice(0, 600));
  const tA = await kt('fa');
  ok('lô A (đất rừng sản xuất): không có mục “Nguồn gốc đất”', !/Nguồn gốc đất/.test(tA));

  await w.click('#navHome'); await w.waitForSelector('[data-act=tnlMo]');
  await w.click('[data-act=tnlMo]'); await w.waitForSelector('#tnlBang');
  const hop = await w.$$eval('#tnlBang [data-tnl]', bs => bs.map(b => ({k: b.dataset.tnl, dis: b.disabled})));
  ok('hộp “Tải hồ sơ nhiều lô”: đủ 3 lô, lô C không chọn được', hop.length === 3 && hop.find(x => x.k === 'own1|fc').dis && !hop.find(x => x.k === 'own1|fa').dis, JSON.stringify(hop));
  await w.click('#tnlChonSan');
  ok('“Chọn mọi lô sẵn sàng”: nút ghi “Tải 2 lô đã chọn”', /Tải 2 lô đã chọn/.test(await w.innerText('#tnlTai')));
  fs.mkdirSync(out, {recursive: true}); await w.click('#tnlTai');
  for (let i = 0; i < 300 && !zips().length; i++) await w.waitForTimeout(200); await w.waitForTimeout(800);
  const f = zips()[0]; ok('ra MỘT file ZIP tên “HoSo_2_lo_…”', zips().length === 1 && /^HoSo_2_lo_\d{8}\.zip$/.test(f || ''), zips().join(','));
  if (f) {
    const z = await JSZip.loadAsync(fs.readFileSync(path.join(out, f))), names = Object.keys(z.files).filter(n => !z.files[n].dir);
    const thu = [...new Set(names.map(n => n.split('/')[0]))].sort();
    ok('mỗi lô một thư mục (R_A…, R_B…), không có lô C', thu.length === 2 && /^R_A_/.test(thu[0]) && /^R_B_/.test(thu[1]), JSON.stringify(thu));
    ok('mỗi thư mục có tờ mục lục và hợp đồng khai thác', thu.every(t => names.includes(t + '/00_Muc_luc.docx') && names.some(n => n.startsWith(t + '/01_'))), JSON.stringify(names.slice(0, 30)));
  }
  const body = await w.innerText('body');
  ok('thông báo nêu đã tải 2 lô', /Đã tải hồ sơ 2 lô/.test(body), body.slice(0, 400));
  ok('vẫn ở màn Tổng quan sau khi tải (lô đang mở không đổi)', !!(await w.$('#vclBox')) || !!(await w.$('[data-act=tnlMo]')));
  ok('không có lỗi JavaScript', errs.length === 0, errs.join('|'));
  await app.close();
  if (process.platform === 'win32' && process.env.HAKQN_E2E_NATIVE_CANCEL === '1') {
    const app = await launch('');
    try {
      const native = require('./_hd30').boc(await app.firstWindow());
      native.on('dialog', d => d.accept());
      await native.waitForSelector('#side');
      const target = path.join(dir, 'native-out');
      fs.mkdirSync(target);
      await app.evaluate(({app}, dir) => app.setPath('downloads', dir), target);
      const before = await native.evaluate(() => window.__hakWorkDone || 0);
      await native.click('[data-act=tnlMo]');
      await native.click('#tnlChonSan');
      await native.click('#tnlTai');
      try {
        await execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
          path.join(__dirname, '_cancel-save-dialog.ps1')], {timeout: 55000});
      } catch (error) {
        console.error('Windows Save dialog:', error.stdout?.trim(), error.stderr?.trim(), 'Files:', fs.readdirSync(target));
        console.error('ZIP status:', await native.getByText(/ZIP|Đã tải hồ sơ/).allTextContents());
        throw error;
      }
      await native.getByText('Đã hủy lưu ZIP. Chọn tải lại khi cần.', {exact: true}).waitFor();
      for (let i = 0; i < 30 && fs.readdirSync(target).length; i++) await native.waitForTimeout(100);
      const after = await native.evaluate(() => window.__hakWorkDone || 0);
      const text = await native.innerText('body');
      ok('Windows: hủy hộp thoại Lưu file thật, hiện trạng thái đã hủy', /Đã hủy lưu ZIP/.test(text));
      ok('Windows: hủy ZIP không tạo file, không báo đã tải hoặc tính hoàn tất', !fs.readdirSync(target).length && before === after && !/Đã tải hồ sơ/.test(text));
    } finally { await app.close(); }
  }
  console.log(fail ? 'CÓ ' + fail + ' LỖI' : 'TẤT CẢ ĐẠT'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
