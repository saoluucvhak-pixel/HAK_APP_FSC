'use strict';
/* TC-59 (đợt 12): LỖI GIỮA CHÉP VÀ COMMIT khi migration giấy phép legacy (license.haklic → license-<MST>.haklic + companies.json), app Electron thật.
 * Chèn lỗi bằng scripts/_tc59-chen-loi.js (nạp trước qua NODE_OPTIONS=--require, chỉ trong kiểm thử):
 *   chep-sai   : bản chép sai (lật một byte) → phát hiện trước commit: rollback trong tiến trình, không companies.json, không bản đích, nguồn nguyên byte, không journal;
 *   sau-chep   : giết cứng ngay sau khi chép → lần mở sau: COMPANY_JOURNAL_RECOVERED rồi migration chạy lại thành công;
 *   sau-ghi-ds : giết cứng sau khi companies.json đã vào chỗ nhưng trước commit → lần mở sau: rollback xóa danh sách dở, migration chạy lại thành công.
 * Sau mọi pha: lần mở bình thường kế tiếp cho bản đích GIỐNG TỪNG BYTE nguồn, license.haklic + settings + SQLite nguồn giữ nguyên, companies.json đúng một công ty,
 * không còn journal / tệp tạm.
 * Đối chứng âm (đã chạy, 08/12/2026): bỏ kiểm tra giấy phép sau khi chép → chep-sai 3 LỖI (bản chép sai được commit); bỏ COMPANY_JOURNAL rollback lúc khởi động
 *   → sau-chep không mở lại được (treo trước cửa sổ). Khóa THỬ do tests/helpers/hak-issuer.js tạo. Chạy: xvfb-run -a node scripts/e2e-tc59-loi-giua-chep-commit.js */
const {_electron: electron} = require('playwright-core');
const {spawn} = require('child_process');
const path = require('path'), fs = require('fs'), os = require('os'), crypto = require('crypto');
const {taoKhoaThu, taoFile, b64} = require('../tests/helpers/hak-issuer');
const CP = require('../src/capphep');
const CT = require('../src/congtygp');
const {Store} = require('../src/store');
const root = path.join(__dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hakqn-tc59-'));
const KHOA = taoKhoaThu(), MAY = b64(crypto.randomBytes(16));
const CT1 = {TenCty: 'CÔNG TY TNHH HOÀNG ANH KHÔI QUẢNG NAM', DiaChi: 'Quảng Nam', MST: '4001234567', SDT: ''};
const DICH = 'license-4001234567.haklic';
const HOOK = path.join(__dirname, '_tc59-chen-loi.js');
if (/\s/.test(HOOK)) { console.log('LỖI  đường dẫn mã nguồn có khoảng trắng, NODE_OPTIONS --require không nạp được: ' + HOOK); process.exit(2); }
let fail = 0; const ok = (name, cond, extra) => { console.log((cond ? 'ĐẠT  ' : 'LỖI  ') + name + (!cond && extra ? ' — ' + extra : '')); if (!cond) fail++; };
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const env = (ud, them) => ({...process.env, HAKQN_USERDATA: ud, HAKQN_CLOSE: 'discard', HAKQN_LICENSE_ENFORCE: '1', HAKQN_LICENSE_ISSUER: KHOA.publicKey, HAKQN_LICENSE_PLAIN: '1', HAKQN_LICENSE_MACHINE: MAY, ...(them || {})});
const hienTruong = name => {
  const ud = path.join(base, name, 'ud'), D = path.join(base, name, 'du-lieu');
  fs.mkdirSync(ud, {recursive: true}); fs.mkdirSync(D, {recursive: true});
  { const st = new Store(path.join(D, 'hakqn.sqlite')); st.save({v: 2, rs: {}}); CT.ganVaoStore(st, CT.docCauHinh(CT1)); st.db.pragma('wal_checkpoint(TRUNCATE)'); st.close(); }
  const s = CP.phienMoi('com.hakgroup.hakqn', MAY);
  fs.writeFileSync(path.join(ud, 'license.haklic'), JSON.stringify({v: 1, session: {wire: s.wire, secret: s.secret}, authorization: taoFile(s.wire, KHOA, {config: CT1}).toString('base64')}));
  fs.writeFileSync(path.join(ud, 'settings.json'), JSON.stringify({dataDir: D, backupDirSql: D, backupDirJson: D, remindDays: 14}));
  return {ud, D};
};
const dau = (ud, D) => Object.fromEntries(['license.haklic', DICH, 'settings.json', 'companies.json'].map(n => [n, fs.existsSync(path.join(ud, n)) ? sha(path.join(ud, n)) : null]).concat([['sqlite', sha(path.join(D, 'hakqn.sqlite'))]]));
const rac = ud => fs.readdirSync(ud).filter(n => /^company-switch-journal|\.hakreplace-journal|\.tmp$|\.bak$/i.test(n));   // tệp của ứng dụng (không tính tệp -journal của Chromium)
const chayLoi = (ud, pha) => new Promise(res => {
  const p = spawn(require('electron'), [root, '--no-sandbox'], {stdio: 'ignore', env: env(ud, {TC59_PHA: pha, NODE_OPTIONS: '--require ' + HOOK})});
  let xong = false; const t = setTimeout(() => { if (!xong) { try { p.kill('SIGKILL'); } catch (_) {} res({dung: 'còn chạy (hộp thoại lỗi)'}); } }, 25000);
  p.on('exit', (code, signal) => { xong = true; clearTimeout(t); res({code, signal}); });
});
const biGiet = r => process.platform === 'win32' ? r.code === 1 && r.signal === null : r.signal === 'SIGKILL';

(async () => {
  for (const pha of ['chep-sai', 'sau-chep', 'sau-ghi-ds']) {
    const h = hienTruong(pha), truoc = dau(h.ud, h.D), nguon = truoc['license.haklic'];
    const r = await chayLoi(h.ud, pha); const sau = dau(h.ud, h.D);
    console.log('   [' + pha + '] tiến trình: ' + JSON.stringify(r) + ' · tệp: ' + fs.readdirSync(h.ud).join(','));
    if (pha === 'chep-sai') {
      ok(pha + ': app KHÔNG vào hồ sơ với bản chép sai (thoát mã 3 hoặc dừng ở hộp thoại lỗi)', r.code === 3 || !!r.dung, JSON.stringify(r));
      ok(pha + ': bản chép sai bị phát hiện TRƯỚC commit — không có bản đích, không companies.json', !fs.existsSync(path.join(h.ud, DICH)) && !fs.existsSync(path.join(h.ud, 'companies.json')), fs.readdirSync(h.ud).join(','));
      ok(pha + ': license.haklic, settings.json, SQLite nguồn nguyên byte; không còn journal / tệp tạm', JSON.stringify(sau) === JSON.stringify(truoc) && rac(h.ud).length === 0, JSON.stringify({truoc, sau, rac: rac(h.ud)}));
    } else {
      ok(pha + ': tiến trình bị giết cứng thật giữa chép và commit (Linux SIGKILL / Windows TerminateProcess)', biGiet(r), JSON.stringify(r));
      ok(pha + ': nguồn license.haklic và SQLite nguyên byte ngay sau khi bị giết', sau['license.haklic'] === nguon && sau.sqlite === truoc.sqlite);
      ok(pha + ': còn nhật ký giao dịch công ty để phục hồi (chưa commit)', fs.existsSync(path.join(h.ud, 'company-switch-journal.json')), fs.readdirSync(h.ud).join(','));
      if (pha === 'sau-ghi-ds') ok(pha + ': companies.json đã vào chỗ trước khi bị giết (đúng điểm chèn lỗi)', !!sau['companies.json']);
    }
    /* lần mở bình thường kế tiếp */
    let vao = true, app = null;
    try {
      app = await electron.launch({executablePath: require('electron'), args: [root, '--no-sandbox'], env: env(h.ud), timeout: 60000});
      const w = await app.firstWindow({timeout: 30000});
      await w.waitForSelector('#dsCongTy .muc[data-mst="4001234567"]', {timeout: 30000});
    } catch (e) { vao = false; console.log('   [' + pha + '] mở lại không vào được: ' + String(e.message).split('\n')[0]); }
    if (app) { const pid = app.process().pid; await Promise.race([app.close(), new Promise(r => setTimeout(r, 10000))]).catch(() => {}); try { process.kill(pid, 'SIGKILL'); } catch (_) {} }
    const cuoi = dau(h.ud, h.D);
    ok(pha + ': mở lại bình thường → migration hoàn tất, vào danh sách công ty', vao);
    ok(pha + ': bản đích GIỐNG TỪNG BYTE nguồn; license.haklic, settings.json (dữ liệu) và SQLite nguồn giữ nguyên', cuoi[DICH] === nguon && cuoi['license.haklic'] === nguon && cuoi.sqlite === truoc.sqlite && JSON.parse(fs.readFileSync(path.join(h.ud, 'settings.json'), 'utf8')).dataDir === h.D, JSON.stringify({truoc, cuoi}));
    ok(pha + ': companies.json đúng một công ty 4001234567; không còn journal / tệp tạm', (() => { try { const ds = JSON.parse(fs.readFileSync(path.join(h.ud, 'companies.json'), 'utf8')); return ds.items.length === 1 && ds.items[0].mst === '4001234567'; } catch (e) { return false; } })() && rac(h.ud).length === 0, rac(h.ud).join(','));
    ok(pha + ': SQLite nguồn vẫn đúng MST chủ sở hữu', CT.docDuLieu(path.join(h.D, 'hakqn.sqlite')).marker === '4001234567');
  }
  try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {}
  console.log(fail ? fail + ' kiểm tra LỖI' : 'Tất cả kiểm tra ĐẠT');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); try { fs.rmSync(base, {recursive: true, force: true}); } catch (_) {} process.exit(2); });
