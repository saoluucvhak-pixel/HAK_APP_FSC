'use strict';
/* Chạy BẰNG TÀI KHOẢN STANDARD USER (do tests/windows-ntfs-acl.js khởi chạy). In đúng một dòng JSON kết quả.
 * Dùng mã sản phẩm thật: Settings.checkConfigured, Store (mở/chụp), Backup.writeFileVerified. Không tự sửa quyền. */
const fs = require('fs'), path = require('path');
const [, , cmd, dir, extra] = process.argv;
const out = o => { process.stdout.write(JSON.stringify(o) + '\n'); };
const loi = e => ({ok: false, code: e && e.code || '', msg: String(e && e.message || e).slice(0, 300)});
try {
  const Settings = require('../src/settings');
  if (cmd === 'whoami') out({ok: true, user: require('os').userInfo().username});
  else if (cmd === 'check') {            // checkConfigured trên thư mục dữ liệu đã cấu hình
    const ud = extra; out({ok: true, ...Settings.checkConfigured(ud)});
  } else if (cmd === 'open') {           // mở CSDL bằng Store thật
    const {Store} = require('../src/store');
    try { const s = new Store(path.join(dir, 'hakqn.sqlite')); const v = s.db.pragma('user_version', {simple: true}); s.close(); out({ok: true, version: v}); }
    catch (e) { out(loi(e)); }
  } else if (cmd === 'write') {          // ghi thật vào CSDL đang mở
    const {Store} = require('../src/store');
    try { const s = new Store(path.join(dir, 'hakqn.sqlite')); s.db.prepare("INSERT INTO meta(key,value) VALUES('acl-probe','1') ON CONFLICT(key) DO UPDATE SET value='1'").run(); s.close(); out({ok: true}); }
    catch (e) { out(loi(e)); }
  } else if (cmd === 'snapshot') {       // sao lưu SQLite thật vào thư mục extra
    const {Store} = require('../src/store');
    try { const s = new Store(path.join(dir, 'hakqn.sqlite'), {backupDir: extra}); const f = s.snapshotFile('acl'); s.close(); out({ok: true, file: f}); }
    catch (e) { out(loi(e)); }
  } else if (cmd === 'writefile') {      // ghi file qua tên tạm (đường ghi bản sao lưu)
    const Backup = require('../src/backup'); const target = path.join(dir, 'ban-sao.json');
    try { Backup.writeFileVerified(target, '{"rs":{}}', fs, null, false); out({ok: true}); } catch (e) { out(loi(e)); }
  } else if (cmd === 'mkfile') {
    try { fs.writeFileSync(path.join(dir, 'tam.tmp'), 'x'); fs.unlinkSync(path.join(dir, 'tam.tmp')); out({ok: true}); } catch (e) { out(loi(e)); }
  } else if (cmd === 'replace') {        // thay file CSDL (đổi tên đè) như đường restore
    try { fs.renameSync(extra, path.join(dir, 'hakqn.sqlite')); out({ok: true}); } catch (e) { out(loi(e)); }
  } else if (cmd === 'restore') {        // restore THẬT: DM.replaceDatabase (staging, verify, journal, commit, publish, cleanup)
    // argv: restore <thư mục đích> <file nguồn> <thư mục sao lưu an toàn> [userDir mst] (có userDir = đổi databaseId có ủy quyền, ghi journal Registry)
    const [backupDir, userDir, mst] = process.argv.slice(5);
    const DM = require('../src/datamove'); const {Store, SCHEMA_VERSION} = require('../src/store');
    const o = {sourceFile: extra, targetFile: path.join(dir, 'hakqn.sqlite'), backupDir, supportedVersion: SCHEMA_VERSION, openNew: f => new Store(f),
      ...(userDir && {userDir, mst, allowDatabaseIdChange: true, authorized: true})};
    DM.replaceDatabase(o).then(r => { try { if (r && r.newStore) r.newStore.close(); } catch (_) { /* đóng */ } out({ok: true, databaseIdChanged: !!(r && r.databaseIdChanged)}); },
      e => out({...loi(e), rolledBack: e && e.rolledBack}));
  } else if (cmd === 'recover') {        // replay journal dang dở khi khởi động (bằng user thường)
    const DM = require('../src/datamove');
    try { const r = DM.recoverInterrupted(dir, undefined, extra ? {userDir: extra} : {}); out({ok: true, n: Array.isArray(r) ? r.length : r}); } catch (e) { out(loi(e)); }
  } else out({ok: false, msg: 'lệnh lạ'});
} catch (e) { out(loi(e)); }
