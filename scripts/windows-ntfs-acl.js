'use strict';
/* P0-01: kiểm thử quyền NTFS THẬT bằng tài khoản Windows Standard User (không phải Administrator).
 * Chạy trên runner Windows (có quyền Administrator để tạo user + đặt ACL bằng icacls). Mọi thao tác sản phẩm (mở CSDL, sao lưu,
 * ghi file, thay file) chạy trong tiến trình con của user thường qua scripts/acl-probe.js. Ghi bằng chứng vào acl-evidence.json. */
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
if (process.platform !== 'win32') { console.log('Bỏ qua: chỉ chạy trên Windows (bản Linux non-root nằm trong npm test).'); process.exit(0); }

const USER = 'hakstd', PASS = 'Hak!' + crypto.randomBytes(9).toString('hex') + 'Aa1';
const ROOT = 'C:\\hak-acl', REPO = path.resolve(__dirname, '..'), NODE = process.execPath;
const ev = [];
const WPS = process.env.SystemRoot + '\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
const sh = (c, a, o = {}) => cp.spawnSync(c, a, {encoding: 'utf8', windowsHide: true, ...o});
const icacls = (...a) => { const r = sh('icacls', a); if (r.status !== 0) throw new Error('icacls ' + a.join(' ') + ': ' + r.stdout + r.stderr); return r.stdout; };
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const ghi = (name, ok, detail) => { ev.push({name, ok, detail}); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); if (!ok) process.exitCode = 1; };

/* chạy node scripts/acl-probe.js ... bằng Standard User; trả JSON dòng cuối của stdout */
function chayUser(args) {
  const out = path.join(ROOT, 'out-' + crypto.randomBytes(4).toString('hex') + '.txt'), err = out + '.err';
  const ps = `$s=New-Object System.Security.SecureString;foreach($ch in '${PASS}'.ToCharArray()){$s.AppendChar($ch)};$c=New-Object System.Management.Automation.PSCredential('.\\${USER}',$s);` +
    `$p=Start-Process -FilePath '${NODE}' -ArgumentList @(${[path.join(REPO, 'scripts', 'acl-probe.js'), ...args].map(x => "'" + x.replace(/'/g, "''") + "'").join(',')}) ` +
    `-Credential $c -WorkingDirectory '${ROOT}' -RedirectStandardOutput '${out}' -RedirectStandardError '${err}' -Wait -PassThru -WindowStyle Hidden;exit $p.ExitCode`;
  const r = sh(WPS, ['-NoProfile', '-NonInteractive', '-Command', ps], {timeout: 120000, env: {...process.env, PSModulePath: process.env.SystemRoot + '\\System32\\WindowsPowerShell\\v1.0\\Modules'}});
  const txt = fs.existsSync(out) ? fs.readFileSync(out, 'utf8').trim().split(/\r?\n/).filter(Boolean) : [];
  const e = fs.existsSync(err) ? fs.readFileSync(err, 'utf8') : '';
  try { return JSON.parse(txt[txt.length - 1]); } catch (_) { throw new Error('Probe không trả JSON: ' + r.stdout + r.stderr + txt.join('|') + e); }
}
const lietKe = d => fs.readdirSync(d).sort();
const tinh = d => Object.fromEntries(lietKe(d).filter(n => fs.statSync(path.join(d, n)).isFile()).map(n => [n, sha(path.join(d, n))]));

/* ---- chuẩn bị tài khoản & thư mục ---- */
sh('net', ['user', USER, '/delete']);
let r = sh('net', ['user', USER, PASS, '/add', '/y']); assert.equal(r.status, 0, 'net user add: ' + r.stdout + r.stderr);
sh('net', ['localgroup', 'Users', USER, '/add']);
const adm = sh('net', ['localgroup', 'Administrators']).stdout;
ghi('tài khoản kiểm thử KHÔNG thuộc Administrators', !new RegExp('^' + USER + '$', 'mi').test(adm));
fs.rmSync(ROOT, {recursive: true, force: true}); fs.mkdirSync(ROOT, {recursive: true});
icacls(ROOT, '/grant', USER + ':(OI)(CI)M');                            // user ghi được vào ROOT (probe/out)
for (const p of [REPO, path.dirname(NODE), path.dirname(path.dirname(REPO))]) { try { icacls(p, '/grant', USER + ':(OI)(CI)RX'); } catch (e) { console.log('cảnh báo cấp RX:', p, e.message.slice(0, 120)); } }
const who = chayUser(['whoami', ROOT]); ghi('probe chạy dưới đúng tài khoản Standard User', who.ok && new RegExp(USER, 'i').test(who.user), who.user);

const Store = require('../src/store').Store;
function taoDb(dir) {
  fs.mkdirSync(dir, {recursive: true});
  const s = new Store(path.join(dir, 'hakqn.sqlite')); s.db.prepare("INSERT INTO meta(key,value) VALUES('du-lieu-goc','co') ON CONFLICT(key) DO UPDATE SET value='co'").run();
  s.db.pragma('wal_checkpoint(TRUNCATE)'); s.close();
  for (const x of fs.readdirSync(dir)) if (/lock|wal|shm/.test(x)) try { fs.rmSync(path.join(dir, x), {force: true}); } catch (_) {}
  icacls(dir, '/grant', USER + ':(OI)(CI)M');
}
function userDirCauHinh(dir) { const ud = dir + '-ud'; fs.mkdirSync(ud, {recursive: true}); fs.writeFileSync(path.join(ud, 'settings.json'), JSON.stringify({dataDir: dir, backupDir: ''})); icacls(ud, '/grant', USER + ':(OI)(CI)M'); return ud; }
const khongDoi = (d, truoc, ten) => { const sau = tinh(d); ghi(ten + ': dữ liệu không đổi (SHA-256)', JSON.stringify(sau['hakqn.sqlite']) === JSON.stringify(truoc['hakqn.sqlite']), sau['hakqn.sqlite'] && sau['hakqn.sqlite'].slice(0, 12)); };
const khongRong = (d, ten) => ghi(ten + ': không tự tạo database rỗng/thừa', lietKe(d).filter(n => /\.sqlite$/.test(n) && !/lock/.test(n)).join() === 'hakqn.sqlite');

/* ---- A. cơ sở: user thường mở/ghi/sao lưu được ---- */
const A = path.join(ROOT, 'A'); taoDb(A); const bkA = path.join(ROOT, 'A-bk'); fs.mkdirSync(bkA); icacls(bkA, '/grant', USER + ':(OI)(CI)M');
let o = chayUser(['open', A]); ghi('A mở CSDL bằng Standard User', o.ok === true, JSON.stringify(o));
o = chayUser(['snapshot', A, bkA]); ghi('A sao lưu SQLite bằng Standard User', o.ok === true, JSON.stringify(o).slice(0, 160));
const bkTot = tinh(bkA);

/* ---- B. từ chối ghi vào thư mục dữ liệu ---- */
const B = path.join(ROOT, 'B'); taoDb(B); const udB = userDirCauHinh(B); let truoc = tinh(B), ds0 = lietKe(B);
icacls(B, '/deny', USER + ':(OI)(CI)(WD,AD)');
o = chayUser(['check', B, udB]); ghi('B thư mục bị từ chối ghi → NO_PERMISSION rõ ràng', o.state === 'unavailable' && o.code === 'NO_PERMISSION', JSON.stringify(o).slice(0, 200));
o = chayUser(['write', B]); ghi('B ghi vào CSDL bị từ chối, báo lỗi', o.ok === false, JSON.stringify(o).slice(0, 200));
khongDoi(B, truoc, 'B'); khongRong(B, 'B');
ghi('B không sinh file lạ trong thư mục', JSON.stringify(lietKe(B).filter(n => !/lock/.test(n))) === JSON.stringify(ds0.filter(n => !/lock/.test(n))), lietKe(B).join(','));
icacls(B, '/remove:d', USER);
o = chayUser(['write', B]); ghi('B cấp lại quyền → ghi thành công (khôi phục)', o.ok === true, JSON.stringify(o).slice(0, 160));

/* ---- C. từ chối đọc/ghi chính file CSDL ---- */
const C = path.join(ROOT, 'C'); taoDb(C); truoc = tinh(C);
icacls(path.join(C, 'hakqn.sqlite'), '/deny', USER + ':(R,W,D)');
o = chayUser(['open', C]); ghi('C file CSDL bị từ chối đọc/ghi → mở thất bại có thông báo', o.ok === false && !!o.msg, JSON.stringify(o).slice(0, 200));
khongDoi(C, truoc, 'C'); khongRong(C, 'C');
icacls(path.join(C, 'hakqn.sqlite'), '/remove:d', USER);
o = chayUser(['open', C]); ghi('C cấp lại quyền → mở lại được, dữ liệu cũ còn', o.ok === true, JSON.stringify(o).slice(0, 160));

/* ---- D. file chỉ đọc ---- */
const D = path.join(ROOT, 'D'); taoDb(D); truoc = tinh(D);
sh('attrib', ['+R', path.join(D, 'hakqn.sqlite')]);
o = chayUser(['write', D]); ghi('D file chỉ đọc → ghi thất bại, không thành công giả', o.ok === false, JSON.stringify(o).slice(0, 200));
khongDoi(D, truoc, 'D'); khongRong(D, 'D');
sh('attrib', ['-R', path.join(D, 'hakqn.sqlite')]);
o = chayUser(['write', D]); ghi('D bỏ chỉ đọc → ghi thành công', o.ok === true, JSON.stringify(o).slice(0, 160));

/* ---- E. file đang bị tiến trình khác khóa độc quyền ---- */
const E = path.join(ROOT, 'E'); taoDb(E); truoc = tinh(E);
const khoa = cp.spawn(WPS, ['-NoProfile', '-Command', `$f=[IO.File]::Open('${path.join(E, 'hakqn.sqlite')}','Open','ReadWrite','None');Set-Content '${path.join(E, 'LOCKED.flag')}' 1;Start-Sleep -Seconds 90`], {windowsHide: true});
const flag = path.join(E, 'LOCKED.flag'); const t0 = Date.now(); while (!fs.existsSync(flag) && Date.now() - t0 < 45000) cp.spawnSync(WPS, ['-NoProfile', '-Command', 'Start-Sleep -Milliseconds 300']); const sanSang = fs.existsSync(flag);
ghi('E tiến trình khác giữ khóa độc quyền', sanSang);
o = chayUser(['write', E]); ghi('E CSDL đang bị khóa → báo lỗi, không ghi đè', o.ok === false, JSON.stringify(o).slice(0, 200));
khoa.kill(); fs.rmSync(flag, {force: true}); cp.spawnSync(WPS, ['-NoProfile', '-Command', 'Start-Sleep -Seconds 2']);
khongDoi(E, truoc, 'E'); khongRong(E, 'E');
o = chayUser(['write', E]); ghi('E hết khóa → ghi thành công', o.ok === true, JSON.stringify(o).slice(0, 160));

/* ---- F. không tạo được file tạm; sao lưu/ghi bản sao bị từ chối; không ghi đè bản tốt ---- */
const F = path.join(ROOT, 'F'); taoDb(F);
fs.cpSync(bkA, path.join(ROOT, 'F-bk'), {recursive: true}); const bkF = path.join(ROOT, 'F-bk'); icacls(bkF, '/grant', USER + ':(OI)(CI)M');
const bkTruoc = tinh(bkF); icacls(bkF, '/deny', USER + ':(OI)(CI)(WD,AD)');
o = chayUser(['snapshot', F, bkF]); ghi('F thư mục sao lưu bị từ chối ghi → sao lưu thất bại có thông báo', o.ok === false && !!o.msg, JSON.stringify(o).slice(0, 200));
o = chayUser(['writefile', bkF]); ghi('F không tạo được file tạm → lỗi, không để file dở', o.ok === false && !lietKe(bkF).some(n => /\.tmp-/.test(n)), JSON.stringify(o).slice(0, 160));
ghi('F bản sao lưu tốt trước đó không bị ghi đè/mất (SHA-256)', JSON.stringify(tinh(bkF)) === JSON.stringify(bkTruoc));
icacls(bkF, '/remove:d', USER);
o = chayUser(['snapshot', F, bkF]); ghi('F cấp lại quyền → sao lưu thành công', o.ok === true, JSON.stringify(o).slice(0, 160));
ghi('F sau khôi phục bản sao lưu cũ vẫn nguyên', Object.entries(bkTruoc).every(([k, v]) => tinh(bkF)[k] === v));

/* ---- G. thay database (restore) bị từ chối: nguồn là bản sao lưu tốt, đích là CSDL hiện tại ---- */
const G = path.join(ROOT, 'G'); taoDb(G); const nguon = path.join(ROOT, 'G-nguon.sqlite'); fs.copyFileSync(path.join(A, 'hakqn.sqlite'), nguon); icacls(nguon, '/grant', USER + ':R');
truoc = tinh(G); const nguonSha = sha(nguon);
icacls(path.join(G, 'hakqn.sqlite'), '/deny', USER + ':(D,WD,AD)'); icacls(G, '/deny', USER + ':(DC,WD,AD)');
o = chayUser(['replace', G, nguon]); ghi('G không thay được database khi thiếu quyền → lỗi', o.ok === false, JSON.stringify(o).slice(0, 200));
khongDoi(G, truoc, 'G'); ghi('G bản sao lưu nguồn nguyên vẹn', sha(nguon) === nguonSha);
icacls(G, '/remove:d', USER); icacls(path.join(G, 'hakqn.sqlite'), '/remove:d', USER);
ghi('G sau cấp lại quyền: CSDL vẫn là bản gốc, sẵn sàng restore lại', JSON.stringify(tinh(G)['hakqn.sqlite']) === JSON.stringify(truoc['hakqn.sqlite']));

/* ---- H. RESTORE THẬT (DM.replaceDatabase) bị từ chối vì thư mục đích không cho tạo file (staging/khóa/journal) ---- */
const FX = require('./acl-fixture');
const khoiPhucTruoc = (ten, d) => ({db: FX.sha(path.join(d, 'hakqn.sqlite')), rac: FX.rac(d)});
function kiemNguyen(ten, d, truocR, nguon, nguonSha) {
  ghi(ten + ': CSDL đích nguyên byte (SHA-256)', FX.sha(path.join(d, 'hakqn.sqlite')) === truocR.db);
  ghi(ten + ': không để staging/journal/.thay- trong thư mục đích', JSON.stringify(FX.rac(d)) === JSON.stringify(truocR.rac), FX.rac(d).join(','));
  ghi(ten + ': bản sao lưu nguồn nguyên byte', FX.sha(nguon) === nguonSha);
}
const H = path.join(ROOT, 'H'), hDb = path.join(H, 'hakqn.sqlite'), hSrc = path.join(ROOT, 'H-nguon.sqlite'), hBk = path.join(ROOT, 'H-bk');
const hGoc = FX.taoDbGan(hDb); FX.taoNguon(hDb, hSrc, {sameId: true}); fs.mkdirSync(hBk);
for (const p of [H, hBk]) icacls(p, '/grant', USER + ':(OI)(CI)M'); icacls(hSrc, '/grant', USER + ':R');
let tr = khoiPhucTruoc('H', H); const hSrcSha = FX.sha(hSrc);
icacls(H, '/deny', USER + ':(WD,AD)');
o = chayUser(['restore', H, hSrc, hBk]); ghi('H restore khi thư mục đích cấm tạo file → lỗi, không thành công giả', o.ok === false && !!o.code, JSON.stringify(o).slice(0, 220));
kiemNguyen('H', H, tr, hSrc, hSrcSha);
icacls(H, '/remove:d', USER);
o = chayUser(['restore', H, hSrc, hBk]); ghi('H cấp lại quyền → restore thành công', o.ok === true, JSON.stringify(o).slice(0, 220));
let sau = FX.docCsdl(hDb); ghi('H sau restore: dữ liệu bản sao lưu, giữ databaseId', sau.tag === 'MOI' && sau.databaseId === hGoc.databaseId, JSON.stringify(sau));
ghi('H sau restore: không file rác', FX.rac(H).length === 0, FX.rac(H).join(','));

/* ---- H2. ACL cấm xóa file CSDL đích: Windows chặn ngay khi phân giải đường dẫn (Preflight), chưa tạo staging ---- */
const H2 = path.join(ROOT, 'H2'), h2Db = path.join(H2, 'hakqn.sqlite'), h2Src = path.join(ROOT, 'H2-nguon.sqlite'), h2Bk = path.join(ROOT, 'H2-bk');
const h2Goc = FX.taoDbGan(h2Db); FX.taoNguon(h2Db, h2Src, {sameId: true}); fs.mkdirSync(h2Bk);
for (const p of [H2, h2Bk]) icacls(p, '/grant', USER + ':(OI)(CI)M'); icacls(h2Src, '/grant', USER + ':R');
tr = khoiPhucTruoc('H2', H2); const h2SrcSha = FX.sha(h2Src);
icacls(h2Db, '/deny', USER + ':(D)');
o = chayUser(['restore', H2, h2Src, h2Bk]); ghi('H2 không thay được CSDL (ACL cấm xóa file đích) → bị chặn ở Preflight, không thành công giả', o.ok === false && !!o.code, JSON.stringify(o).slice(0, 220));
kiemNguyen('H2', H2, tr, h2Src, h2SrcSha);
icacls(h2Db, '/remove:d', USER);
o = chayUser(['recover', H2]); ghi('H2 khởi động lại: không còn giao dịch dở để replay', o.ok === true && o.n === 0, JSON.stringify(o));
o = chayUser(['restore', H2, h2Src, h2Bk]); ghi('H2 cấp lại quyền → restore thành công', o.ok === true, JSON.stringify(o).slice(0, 220));
sau = FX.docCsdl(h2Db); ghi('H2 sau restore: dữ liệu bản sao lưu, giữ databaseId', sau.tag === 'MOI' && sau.databaseId === h2Goc.databaseId, JSON.stringify(sau));

/* ---- H3. file đích đang bị tiến trình khác giữ (cho đọc/ghi, KHÔNG cho xóa): Preflight + staging + verify qua được,
 *          hỏng ở bước đổi tên file đích (Commit) → phải hoàn tác giữa giao dịch ---- */
const H3 = path.join(ROOT, 'H3'), h3Db = path.join(H3, 'hakqn.sqlite'), h3Src = path.join(ROOT, 'H3-nguon.sqlite'), h3Bk = path.join(ROOT, 'H3-bk');
const h3Goc = FX.taoDbGan(h3Db); FX.taoNguon(h3Db, h3Src, {sameId: true}); fs.mkdirSync(h3Bk);
for (const p of [H3, h3Bk]) icacls(p, '/grant', USER + ':(OI)(CI)M'); icacls(h3Src, '/grant', USER + ':R');
tr = khoiPhucTruoc('H3', H3); const h3SrcSha = FX.sha(h3Src);
const flag3 = path.join(ROOT, 'H3-LOCKED.flag');
const giu = cp.spawn(WPS, ['-NoProfile', '-Command', `$f=[IO.File]::Open('${h3Db}','Open','Read','ReadWrite');Set-Content '${flag3}' 1;Start-Sleep -Seconds 120`], {windowsHide: true});
const t3 = Date.now(); while (!fs.existsSync(flag3) && Date.now() - t3 < 45000) cp.spawnSync(WPS, ['-NoProfile', '-Command', 'Start-Sleep -Milliseconds 300']);
ghi('H3 tiến trình khác giữ file đích (chia sẻ đọc/ghi, không cho xóa)', fs.existsSync(flag3));
o = chayUser(['restore', H3, h3Src, h3Bk]);
ghi('H3 không đổi tên được file đích giữa giao dịch → lỗi, đã hoàn tác (rolledBack=true), không phải lỗi Preflight', o.ok === false && o.rolledBack === true && !/realpath|Không ghi được vào thư mục/.test(o.msg || ''), JSON.stringify(o).slice(0, 220));
giu.kill(); fs.rmSync(flag3, {force: true}); cp.spawnSync(WPS, ['-NoProfile', '-Command', 'Start-Sleep -Seconds 2']);
kiemNguyen('H3', H3, tr, h3Src, h3SrcSha);
o = chayUser(['recover', H3]); ghi('H3 khởi động lại: không còn giao dịch dở để replay', o.ok === true && o.n === 0, JSON.stringify(o));
o = chayUser(['restore', H3, h3Src, h3Bk]); ghi('H3 hết khóa → restore thành công', o.ok === true, JSON.stringify(o).slice(0, 220));
sau = FX.docCsdl(h3Db); ghi('H3 sau restore: dữ liệu bản sao lưu, giữ databaseId', sau.tag === 'MOI' && sau.databaseId === h3Goc.databaseId, JSON.stringify(sau));

/* ---- I. không ghi được journal Registry (đổi databaseId có ủy quyền) → không đổi CSDL lẫn registry ---- */
const I = path.join(ROOT, 'I'), iDb = path.join(I, 'hakqn.sqlite'), iSrc = path.join(ROOT, 'I-nguon.sqlite'), iBk = path.join(ROOT, 'I-bk'), iUd = path.join(ROOT, 'I-ud');
const iGoc = FX.taoDbGan(iDb); const iReg = FX.taoRegistry(iUd, I, iGoc.databaseId); const iMoi = FX.taoNguon(iDb, iSrc, {sameId: false}); fs.mkdirSync(iBk);
for (const p of [I, iBk, iUd]) icacls(p, '/grant', USER + ':(OI)(CI)M'); icacls(iSrc, '/grant', USER + ':R');
tr = khoiPhucTruoc('I', I); const iSrcSha = FX.sha(iSrc), iRegSha = FX.sha(iReg), iUdTruoc = fs.readdirSync(iUd).sort().join(',');
icacls(iUd, '/deny', USER + ':(WD,AD)');
o = chayUser(['restore', I, iSrc, iBk, iUd, FX.MST]); ghi('I không ghi được journal Registry → restore lỗi', o.ok === false && !!o.code, JSON.stringify(o).slice(0, 220));
kiemNguyen('I', I, tr, iSrc, iSrcSha);
ghi('I: registry nguyên byte và giữ databaseId cũ', FX.sha(iReg) === iRegSha && FX.regId(iUd) === iGoc.databaseId);
ghi('I: không để journal dở trong userDir', fs.readdirSync(iUd).sort().join(',') === iUdTruoc, fs.readdirSync(iUd).join(','));
icacls(iUd, '/remove:d', USER);
o = chayUser(['restore', I, iSrc, iBk, iUd, FX.MST]); ghi('I cấp lại quyền → restore đổi databaseId thành công', o.ok === true && o.databaseIdChanged === true, JSON.stringify(o).slice(0, 220));
sau = FX.docCsdl(iDb); ghi('I sau restore: CSDL và registry cùng databaseId mới', sau.tag === 'MOI' && sau.databaseId === iMoi.databaseId && FX.regId(iUd) === iMoi.databaseId, JSON.stringify(sau));

/* ---- J. ACL chỉ cấm GHI file CSDL (vẫn cho đọc) ---- */
const J = path.join(ROOT, 'J'); taoDb(J); truoc = tinh(J);
icacls(path.join(J, 'hakqn.sqlite'), '/deny', USER + ':(W)');
o = chayUser(['write', J]); ghi('J file CSDL cấm ghi (ACL) → ghi thất bại, không thành công giả', o.ok === false, JSON.stringify(o).slice(0, 200));
khongDoi(J, truoc, 'J'); khongRong(J, 'J');
icacls(path.join(J, 'hakqn.sqlite'), '/remove:d', USER);
o = chayUser(['write', J]); ghi('J cấp lại quyền ghi → ghi thành công', o.ok === true, JSON.stringify(o).slice(0, 160));

/* ---- K. tệp sao lưu NGUỒN bị cấm đọc (ACL deny R) khi restore → bị chặn, không đụng đích; cấp lại quyền đọc → restore thành công ---- */
const K = path.join(ROOT, 'K'), kDb = path.join(K, 'hakqn.sqlite'), kSrc = path.join(ROOT, 'K-nguon.sqlite'), kBk = path.join(ROOT, 'K-bk');
const kGoc = FX.taoDbGan(kDb); FX.taoNguon(kDb, kSrc, {sameId: true}); fs.mkdirSync(kBk);
for (const p of [K, kBk]) icacls(p, '/grant', USER + ':(OI)(CI)M'); icacls(kSrc, '/grant', USER + ':R');
tr = khoiPhucTruoc('K', K); const kSrcSha = FX.sha(kSrc), kBkTruoc = fs.readdirSync(kBk).sort().join(',');
icacls(kSrc, '/deny', USER + ':(R)');
o = chayUser(['restore', K, kSrc, kBk]); ghi('K tệp sao lưu nguồn cấm đọc → restore lỗi, không thành công giả', o.ok === false && !!o.code, JSON.stringify(o).slice(0, 220));
kiemNguyen('K', K, tr, kSrc, kSrcSha);
ghi('K: không tạo bản sao lưu an toàn dở', fs.readdirSync(kBk).sort().join(',') === kBkTruoc, fs.readdirSync(kBk).join(','));
icacls(kSrc, '/remove:d', USER);
o = chayUser(['recover', K]); ghi('K khởi động lại: không còn giao dịch dở để replay', o.ok === true && o.n === 0, JSON.stringify(o));
o = chayUser(['restore', K, kSrc, kBk]); ghi('K cấp lại quyền đọc → restore thành công', o.ok === true, JSON.stringify(o).slice(0, 220));
sau = FX.docCsdl(kDb); ghi('K sau restore: dữ liệu bản sao lưu, giữ databaseId', sau.tag === 'MOI' && sau.databaseId === kGoc.databaseId, JSON.stringify(sau));

/* ---- K2. thư mục sao lưu an toàn (trước khi thay) cấm ghi → restore bị chặn trước khi đụng đích, không bản sao lưu dở ---- */
const K2 = path.join(ROOT, 'K2'), k2Db = path.join(K2, 'hakqn.sqlite'), k2Src = path.join(ROOT, 'K2-nguon.sqlite'), k2Bk = path.join(ROOT, 'K2-bk');
const k2Goc = FX.taoDbGan(k2Db); FX.taoNguon(k2Db, k2Src, {sameId: true}); fs.mkdirSync(k2Bk);
for (const p of [K2, k2Bk]) icacls(p, '/grant', USER + ':(OI)(CI)M'); icacls(k2Src, '/grant', USER + ':R');
tr = khoiPhucTruoc('K2', K2); const k2SrcSha = FX.sha(k2Src);
icacls(k2Bk, '/deny', USER + ':(OI)(CI)(WD,AD)');
o = chayUser(['restore', K2, k2Src, k2Bk]); ghi('K2 thư mục sao lưu an toàn cấm ghi → restore lỗi, không thành công giả', o.ok === false && !!o.code, JSON.stringify(o).slice(0, 220));
kiemNguyen('K2', K2, tr, k2Src, k2SrcSha);
ghi('K2: thư mục sao lưu không có bản dở', fs.readdirSync(k2Bk).length === 0, fs.readdirSync(k2Bk).join(','));
icacls(k2Bk, '/remove:d', USER);
o = chayUser(['restore', K2, k2Src, k2Bk]); ghi('K2 cấp lại quyền → restore thành công, có bản sao lưu an toàn', o.ok === true && fs.readdirSync(k2Bk).length > 0, JSON.stringify(o).slice(0, 220));
sau = FX.docCsdl(k2Db); ghi('K2 sau restore: dữ liệu bản sao lưu, giữ databaseId', sau.tag === 'MOI' && sau.databaseId === k2Goc.databaseId, JSON.stringify(sau));

/* ---- dọn ---- */
sh('net', ['user', USER, '/delete']);
fs.writeFileSync('acl-evidence.json', JSON.stringify({when: new Date().toISOString(), node: process.version, results: ev}, null, 1));
const bad = ev.filter(x => !x.ok); console.log(`\nNTFS ACL: ${ev.length - bad.length}/${ev.length} đạt`); if (bad.length) process.exitCode = 1;
