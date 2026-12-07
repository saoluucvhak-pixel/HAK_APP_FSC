'use strict';
/* TC-59 (đợt 8): migration giấy phép legacy khi ĐÍCH license-<MST>.haklic ĐÃ TỒN TẠI, trong app Electron thật (mã nguồn).
 * Máy cũ: license.haklic hợp lệ (công ty 4001234567) + settings.json trỏ dữ liệu riêng, chưa có companies.json; thêm sẵn license-4001234567.haklic với nội dung KHÁC.
 * Mong đợi (src/main.js chuyenMayCuNeuCan): không ghi đè tệp đích (nguyên byte), không tạo companies.json, license.haklic và SQLite nguồn nguyên byte, không tệp tạm/journal,
 * app không vào được hồ sơ (dừng với hộp thoại lỗi/thoát mã 3). Đối chứng: bỏ tệp đích → migration thành công, bản sao đích GIỐNG TỪNG BYTE nguồn và nguồn được giữ.
 * Hộp thoại lỗi gốc (dialog.showErrorBox) chặn tiến trình trên Linux nên script quan sát trạng thái đĩa sau thời gian chờ rồi kết thúc tiến trình.
 * Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-chuyen-may-cu-dich-ton-tai.js */
const {_electron: electron} = require('playwright-core');
const {spawn} = require('child_process');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, taoFile, b64} = require('../tests/helpers/hak-issuer');
const CP = require('../src/capphep');
const CT = require('../src/congtygp');
const {Store} = require('../src/store');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-cmc2-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const env = ud => ({...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY});
const hienTruong = name => {
  const ud = path.join(base, name, 'ud'), D = path.join(base, name, 'du-lieu');
  fs.mkdirSync(ud, {recursive: true}); fs.mkdirSync(D, {recursive: true});
  { const st = new Store(path.join(D, 'hakqn.sqlite')); st.save({v: 2, rs: {}}); CT.ganVaoStore(st, CT.docCauHinh(CT1)); st.db.pragma('wal_checkpoint(TRUNCATE)'); st.close(); }
  const s = CP.phienMoi('com.hakgroup.hakqn', MAY);
  fs.writeFileSync(path.join(ud, 'license.haklic'), JSON.stringify({v: 1, session: {wire: s.wire, secret: s.secret}, authorization: taoFile(s.wire, KHOA, {config: CT1}).toString('base64')}));
  fs.writeFileSync(path.join(ud, 'settings.json'), JSON.stringify({dataDir: D, backupDirSql: D, backupDirJson: D, remindDays: 14}));
  return {ud, D};
};
const dau = (ud, D) => Object.fromEntries(['license.haklic', 'license-4001234567.haklic', 'settings.json', 'companies.json'].map(n => [n, fs.existsSync(path.join(ud, n)) ? sha(path.join(ud, n)) : null]).concat([['sqlite', sha(path.join(D, 'hakqn.sqlite'))]]));

(async () => {
  // ---- 1. đích đã tồn tại với nội dung khác ----
  const a = hienTruong('a');
  const NOI_DUNG_DICH = 'ĐÍCH-CÓ-SẴN-KHÔNG-ĐƯỢC-GHI-ĐÈ';
  fs.writeFileSync(path.join(a.ud, 'license-4001234567.haklic'), NOI_DUNG_DICH);
  const truoc = dau(a.ud, a.D);
  const code = await new Promise(res => {
    const p = spawn(require('electron'), [root, '--no-sandbox'], {stdio: 'ignore', env: env(a.ud)});
    let xong = false; const t = setTimeout(() => { if (!xong) { p.kill('SIGKILL'); res('còn chạy (bị chặn ở hộp thoại lỗi)'); } }, 25000);
    p.on('exit', c => { xong = true; clearTimeout(t); res(c); });
  });
  console.log('   (tiến trình: ' + code + ')');
  const sau = dau(a.ud, a.D);
  ok('đích tồn tại: tệp đích KHÔNG bị ghi đè (nguyên byte, nội dung cũ)', fs.readFileSync(path.join(a.ud, 'license-4001234567.haklic'), 'utf8') === NOI_DUNG_DICH, JSON.stringify(sau));
  ok('đích tồn tại: không tạo companies.json; license.haklic, settings.json, SQLite nguồn nguyên byte', JSON.stringify(sau) === JSON.stringify(truoc), JSON.stringify({truoc, sau}));
  ok('đích tồn tại: không để lại tệp tạm/journal/.bak trong userData', fs.readdirSync(a.ud).filter(n => /\.tmp|journal|\.bak|\.hakreg/i.test(n)).length === 0, fs.readdirSync(a.ud).join(','));
  ok('đích tồn tại: app không vào hồ sơ (thoát mã 3 hoặc dừng ở hộp thoại lỗi, không phải mã 0)', code === 3 || typeof code === 'string', String(code));

  // ---- 2. đối chứng: không có đích → migration thành công, bản sao giống từng byte, giữ nguồn ----
  const b = hienTruong('b');
  const nguonSha = sha(path.join(b.ud, 'license.haklic'));
  const app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: env(b.ud)});
  const w = await app.firstWindow();
  await w.waitForSelector('#dsCongTy .muc[data-mst="4001234567"]', {timeout: 30000});
  await app.close();
  ok('đối chứng: không có đích → tạo bản sao license-4001234567.haklic GIỐNG TỪNG BYTE nguồn, giữ license.haklic', fs.existsSync(path.join(b.ud, 'license-4001234567.haklic')) && sha(path.join(b.ud, 'license-4001234567.haklic')) === nguonSha && sha(path.join(b.ud, 'license.haklic')) === nguonSha);
  ok('đối chứng: companies.json được tạo với đúng một công ty', (() => { try { const ds = JSON.parse(fs.readFileSync(path.join(b.ud, 'companies.json'), 'utf8')); return ds.items.length === 1 && ds.items[0].mst === '4001234567'; } catch (e) { return false; } })());
  ok('đối chứng: SQLite nguồn không đổi dữ liệu nghiệp vụ (MST gốc giữ nguyên)', CT.docDuLieu(path.join(b.D, 'hakqn.sqlite')).marker === '4001234567');
  fs.rmSync(base, {recursive: true, force: true});
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {} process.exit(1); });
