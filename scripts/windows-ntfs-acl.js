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

/* ---- dọn ---- */
sh('net', ['user', USER, '/delete']);
fs.writeFileSync('acl-evidence.json', JSON.stringify({when: new Date().toISOString(), node: process.version, results: ev}, null, 1));
const bad = ev.filter(x => !x.ok); console.log(`\nNTFS ACL: ${ev.length - bad.length}/${ev.length} đạt`); if (bad.length) process.exitCode = 1;
