'use strict';
/* FSC-29 — MIGRATION TỪ BẢN HTML CŨ (legacy-html/HAK_HoSoKhaiThac_3.html) sang bản desktop, Electron thật, SQLite thật, dữ liệu giả lập:
 *  A. Chạy CHÍNH bản HTML cũ ở chế độ trình duyệt (cửa sổ Electron trần, không preload, không window.hak): nạp dữ liệu vào localStorage
 *     theo hai dạng nó từng lưu — hskt.v2 (lô dạng 1.4.x) và hskt.v1 (hồ sơ một rừng, bản HTML tự chuyển v1→v2) —
 *     rồi bấm “Sao lưu dữ liệu (.json)” của bản cũ: tệp sao lưu là tệp do bản cũ tự tạo, không phải tệp dựng tay.
 *  B. Bản desktop (cơ sở dữ liệu trống) nhập từng tệp qua Cài đặt → Sao lưu → Khôi phục → Thay toàn bộ:
 *     đủ chủ rừng / rừng / nhân công / xe / phiếu cân; từng CCCD, biển số, số phiếu, khối lượng giữ nguyên; tệp nguồn không bị sửa (SHA-256);
 *     nhập lại lần hai (Thay toàn bộ) cho đúng cùng dữ liệu; nhập thêm kiểu “chỉ thêm bản ghi mới” không nhân đôi (idempotent);
 *     dữ liệu dạng v2 nhập vào in ra BM-01..BM-20 KHÔNG khác bản chuẩn của cùng lô (tests/fixtures/ban-in-chuan.json, lô "tan"): migration không đổi bản in.
 * Đối chứng âm (đã chạy, 08/12/2026): nhập Thay toàn bộ bỏ phiếu cuối → 3 LỖI (đếm, khóa, bản in); đổi khối lượng một phiếu khi nhập → 2 LỖI (khóa, bản in);
 *   chọn “Giữ cả hai” thay cho “chỉ thêm bản ghi mới” → LỖI nhân đôi (rừng 1→2, nhân công 3→6).
 * Chạy: xvfb-run -a node scripts/e2e-fsc29-html-cu.js */
const {_electron: electron} = require('playwright-core');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const JSZip = require('jszip');
const root = path.join(__dirname, '..');
const M = require('../src/model');
const {docLai, soSanh} = require('./_doc-lai-docx');
const HTML_CU = path.join(root, 'legacy-html', 'HAK_HoSoKhaiThac_3.html');
const src = fs.readFileSync(path.join(__dirname, 'e2e-inan2.js'), 'utf8');
const H = new Function(src.slice(src.indexOf('const nv ='), src.indexOf('const plain =') + src.slice(src.indexOf('const plain =')).indexOf('\n')) + '; return {lot, seed, PC, EXP1};')();
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-fsc29-')), outCu = path.join(base, 'tai-ve-ban-cu'), dl = path.join(base, 'dl');
fs.mkdirSync(outCu); fs.mkdirSync(dl);
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const clone = x => JSON.parse(JSON.stringify(x));

/* dữ liệu dạng v2 của bản cũ: cùng lô "tan" với scripts/so-ban-in.js (để so bản in với bản chuẩn), dựng lại dạng cũ bằng M.legacyDb */
const lo = clone(H.lot('f1', 'R-1', {exp: H.EXP1, pc: H.PC, kl: 40}));
lo.nc.forEach(r => { r.maRung = 'R-1'; }); lo.dx.forEach(r => { r.maRung = 'R-1'; }); lo.pc.forEach(r => { r.maRung = 'R-1'; r.soPhieu = 'tan-' + r.soPhieu; });
const v2 = M.legacyDb(M.ensureDb(clone(H.seed([lo]))));
/* dữ liệu dạng v1 (trước khi có nhiều rừng): hồ sơ chủ rừng mang thẳng nc / dx / exp */
const v1 = {rs: {o9: {info: {ma: 'CR-09', danhXung: 'Bà', ten: 'LÊ THỊ CŨ', ngaySinh: '02/02/1970', cccd: '049170000009', ngayCap: '01/01/2021', noiCap: 'CA', diaChi: 'Quảng Nam', diaDiem: 'Thôn Cũ', tuNgay: '01/03/2025', denNgay: '30/04/2025', donGia: 300000},
  nc: [{_row: 2, stt: '1', vaiTro: 'Tổ trưởng', danhXung: 'Ông', ten: 'VÕ CŨ MỘT', ngaySinh: '01/01/1980', cccd: '049080000091', ngayCap: '01/01/2021', noiCap: 'CA', diaChi: 'Quảng Nam', chucDanh: 'Tổ trưởng'},
    {_row: 3, stt: '2', vaiTro: 'Công nhân', danhXung: 'Ông', ten: 'VÕ CŨ HAI', ngaySinh: '01/01/1990', cccd: '049090000092', ngayCap: '01/01/2021', noiCap: 'CA', diaChi: 'Quảng Nam', chucDanh: 'Công nhân khai thác'}],
  dx: [{_row: 2, stt: '1', chuXe: 'ĐỖ XE CŨ', ngaySinh: '01/01/1975', cccd: '049075000093', ngayCap: '01/01/2021', noiCap: 'CA', diaChi: 'Quảng Nam', bienSo: '92C-00099', loaiXe: 'Xe tải', nguoiKy: 'Chủ xe', sdt: '0905000099'}],
  exp: {soKT: '009'}, ncFile: 'nc_cu.xlsx', ncAt: '2025-03-01', dxFile: 'xe_cu.xlsx', dxAt: '2025-03-01'}}};

const dem = db => { const c = {owners: 0, forests: 0, nc: 0, dx: 0, pc: 0}; Object.values(db.rs || {}).forEach(o => { c.owners++; Object.values(o.forests || {}).forEach(f => { c.forests++; c.nc += (f.nc || []).length; c.dx += (f.dx || []).length; c.pc += (f.pc || []).length; }); }); return c; };
const khoa = db => Object.values(db.rs || {}).flatMap(o => [o.info.ten + '|' + o.info.cccd].concat(Object.values(o.forests || {}).flatMap(f => [f.info.maRung]
  .concat((f.nc || []).map(r => 'nc|' + r.cccd + '|' + r.ten), (f.dx || []).map(r => 'dx|' + r.bienSo + '|' + r.cccd), (f.pc || []).map(r => 'pc|' + r.soPhieu + '|' + r.ngay + '|' + r.kl))))).sort();

(async () => {
  /* ===== A. bản HTML cũ tự tạo tệp sao lưu ===== */
  const mainCu = path.join(base, 'mo-ban-cu.js');
  fs.writeFileSync(mainCu, "const {app, BrowserWindow, session} = require('electron'); const path = require('path');\n" +
    "app.whenReady().then(() => { session.defaultSession.on('will-download', (e, item) => item.setSavePath(path.join(process.env.FSC29_OUT, item.getFilename())));\n" +
    "  const w = new BrowserWindow({width: 1200, height: 800, webPreferences: {contextIsolation: true, sandbox: true}}); w.loadFile(process.env.FSC29_HTML); });\n");
  const shaCu = sha(HTML_CU);
  const appCu = await electron.launch({executablePath: require('electron'), args: [mainCu, '--no-sandbox'], env: {...process.env, FSC29_OUT: outCu, FSC29_HTML: HTML_CU}});
  const wc = await appCu.firstWindow(); const errCu = []; wc.on('pageerror', e => errCu.push(e.message)); wc.on('dialog', d => d.accept());
  await wc.waitForLoadState('load');
  ok('bản HTML cũ chạy ở chế độ trình duyệt (không có cầu nối desktop window.hak)', await wc.evaluate(() => !window.hak));
  const saoLuuCu = async (khoaLS, du) => {
    await wc.evaluate(([k, d]) => { localStorage.clear(); localStorage.setItem(k, JSON.stringify(d)); }, [khoaLS, du]);
    await wc.reload(); await wc.waitForLoadState('load'); await wc.waitForTimeout(500);
    for (const f of fs.readdirSync(outCu)) fs.unlinkSync(path.join(outCu, f));
    await wc.click('[data-act=backup]');
    let f = null; for (let i = 0; i < 50 && !f; i++) { f = fs.readdirSync(outCu).find(x => x.endsWith('.json')); if (!f) await wc.waitForTimeout(100); }
    await wc.waitForTimeout(300);
    const dich = path.join(base, khoaLS + '.json'); if (f) fs.copyFileSync(path.join(outCu, f), dich); return f ? dich : null;
  };
  const fV2 = await saoLuuCu('hskt.v2', v2);
  ok('bản cũ hiển thị chủ rừng của dữ liệu v2 và tự tạo tệp sao lưu .json', !!fV2 && /NGUYỄN VĂN MỘT/.test(await wc.innerText('body')), fV2);
  const fV1 = await saoLuuCu('hskt.v1', v1);
  ok('bản cũ đọc dữ liệu v1 (hskt.v1), tự chuyển sang v2 và tạo tệp sao lưu .json', !!fV1 && /LÊ THỊ CŨ/.test(await wc.innerText('body')) && JSON.parse(fs.readFileSync(fV1, 'utf8')).v === 2, fV1);
  ok('bản HTML cũ không lỗi JavaScript', errCu.length === 0, errCu.join(' | '));
  await appCu.close();
  ok('tệp bản HTML cũ không bị sửa', sha(HTML_CU) === shaCu);
  if (!fV2 || !fV1) { console.log(fail + ' kiểm tra LỖI'); process.exit(1); }
  const jV2 = JSON.parse(fs.readFileSync(fV2, 'utf8')), jV1 = JSON.parse(fs.readFileSync(fV1, 'utf8'));
  ok('tệp sao lưu v2 của bản cũ giữ đủ dữ liệu đã nạp (' + JSON.stringify(dem(v2)) + ')', JSON.stringify(dem(jV2)) === JSON.stringify(dem(v2)) && JSON.stringify(khoa(jV2)) === JSON.stringify(khoa(v2)));

  /* ===== B. bản desktop nhập tệp của bản cũ ===== */
  const app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: {...process.env, HAKQN_CLOSE: 'discard', HAKQN_DB: path.join(base, 'd.sqlite'), HAKQN_USERDATA: path.join(base, 'ud'), HAKQN_DOWNLOAD_DIR: dl, ELECTRON_DISABLE_SECURITY_WARNINGS: '1'}});
  const w = require('./_hd30').boc(await app.firstWindow()); const errs = []; w.on('pageerror', e => errs.push(e.message)); w.on('dialog', d => d.accept()); await w.waitForSelector('#side');
  const db = () => w.evaluate(() => window.hak.loadSync().db);
  const nhap = async (f, cach) => {
    await w.click('#navSet'); await w.click('#setTab_setbk'); await w.setInputFiles('input[data-file=restore]', f); await w.waitForSelector('#impBox.on', {timeout: 8000});
    await w.check('input[name=impStrat][value=' + cach + ']'); await w.click('[data-act=impGo]');
    await w.waitForFunction(() => !document.querySelector('#impBox.on'), null, {timeout: 15000}); await w.waitForTimeout(400);
  };
  for (const [ten, f, j] of [['v2', fV2, jV2], ['v1', fV1, jV1]]) {
    const s0 = sha(f);
    await nhap(f, 'replace'); const d1 = await db();
    ok(ten + ': nhập Thay toàn bộ — đủ ' + JSON.stringify(dem(j)), JSON.stringify(dem(d1)) === JSON.stringify(dem(j)), JSON.stringify(dem(d1)));
    ok(ten + ': từng chủ rừng / mã rừng / CCCD / biển số / số phiếu / ngày / khối lượng giữ nguyên', JSON.stringify(khoa(d1)) === JSON.stringify(khoa(j)), JSON.stringify(khoa(d1)).slice(0, 300));
    ok(ten + ': tệp nguồn không bị sửa (SHA-256)', sha(f) === s0);
    await nhap(f, 'replace'); const d2 = await db();
    ok(ten + ': nhập lại lần hai (Thay toàn bộ) cho đúng cùng dữ liệu', JSON.stringify(d2.rs) === JSON.stringify(d1.rs));
    await nhap(f, 'skip'); const d3 = await db();
    ok(ten + ': nhập thêm “chỉ thêm bản ghi mới” không nhân đôi bản ghi nào', JSON.stringify(dem(d3)) === JSON.stringify(dem(d1)) && JSON.stringify(khoa(d3)) === JSON.stringify(khoa(d1)), JSON.stringify(dem(d3)));
  }
  ok('v1: bản cũ dựng hồ sơ một rừng thành rừng CR-09-R1 mang đủ 2 nhân công, 1 xe', khoa(jV1).includes('CR-09-R1') && JSON.stringify(dem(jV1)) === JSON.stringify({owners: 1, forests: 1, nc: 2, dx: 1, pc: 0}), JSON.stringify(khoa(jV1)));

  /* bản in của dữ liệu v2 sau migration so với bản chuẩn lô "tan" */
  await nhap(fV2, 'replace');
  await w.reload(); await w.waitForSelector('#side');
  await w.click('[data-open=own1]'); await w.click('[data-tab=rung]'); await w.click('[data-forest=f1]'); await w.click('[data-ftab=xuat]'); await w.waitForTimeout(400);
  for (const f of fs.readdirSync(dl)) fs.unlinkSync(path.join(dl, f));
  await w.click('button[data-act=dl][data-kind=all]', {timeout: 8000}).catch(() => {});
  let z = null; for (let i = 0; i < 120 && !z; i++) { z = fs.readdirSync(dl).find(x => x.endsWith('.zip')); if (!z) await w.waitForTimeout(200); } await w.waitForTimeout(600);
  ok('dữ liệu sau migration xuất được gói Toàn bộ hồ sơ', !!z);
  if (z) {
    const zip = await JSZip.loadAsync(fs.readFileSync(path.join(dl, z))), moi = {};
    for (const n of Object.keys(zip.files).filter(n => n.endsWith('.docx')).sort()) moi['tan/' + n] = await docLai(await zip.file(n).async('nodebuffer'), /^00/.test(n) ? undefined : false);   // chỉ mục lục in ngày hôm nay
    const chuanAll = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'fixtures', 'ban-in-chuan.json'), 'utf8')), chuan = {};
    Object.keys(chuanAll).filter(k => k.startsWith('tan/')).forEach(k => { chuan[k] = chuanAll[k]; });
    const khac = soSanh(chuan, moi);
    ok('bản in ' + Object.keys(moi).length + ' tài liệu sau migration KHÔNG khác bản chuẩn cùng lô (' + Object.keys(chuan).length + ' tài liệu)', khac.length === 0 && Object.keys(chuan).length > 0, khac.slice(0, 8).join('\n    '));
  }
  ok('bản desktop không lỗi JavaScript', errs.length === 0, errs.join(' | '));
  await app.close();
  try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {}
  console.log(fail ? fail + ' kiểm tra LỖI' : 'Tất cả kiểm tra ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
