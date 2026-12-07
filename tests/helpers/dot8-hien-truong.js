'use strict';
/* Hiện trường dùng chung cho các test đợt 8 (không phải test; scripts/test.js chỉ chạy *.test.js). Mọi hàm trả dữ liệu thật trên đĩa tạm. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {Store} = require('../../src/store');
const CT = require('../../src/congtygp');
const AB = require('../../src/autobackup');
const DsCongTy = require('../../src/congty-ds');

const rmq = p => { try { fs.rmSync(p, {recursive: true, force: true, maxRetries: 10, retryDelay: 200}); } catch (_) { /* thư mục tạm */ } };
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const shaTxt = t => crypto.createHash('sha256').update(t).digest('hex');
const day = (y, m, d) => () => new Date(y, m - 1, d, 8, 0, 0);
const lo = (id, ma, kl) => ({id, info: {maRung: ma, tenRung: 'Rừng ' + ma, giayTo: []}, nc: [{stt: 1, ten: 'NGƯỜI ' + ma, cccd: '049000000011', vaiTro: 'Tổ trưởng'}], dx: [], pc: [{stt: 1, ngay: '05/01/2026', bienSo: '92C-00001', soPhieu: ma + '-1', kl}], exp: {}});
const duLieu = (tag, nOwners = 1) => ({v: 2, rs: Object.fromEntries(Array.from({length: nOwners}, (_, i) => {
  const id = tag + i; return [id, {id, info: {ma: 'CR' + tag + i, ten: 'CHỦ ' + tag + i, cccd: '04900000000' + i}, forests: {['f' + tag + i]: lo('f' + tag + i, 'R' + tag + i, 10 + i)}}];
}))});
const gp = (mst, ten) => CT.docCauHinh({TenCty: ten, DiaChi: 'Quảng Ninh', MST: mst});

/* Công ty đích: userDir/dataDir riêng, DB gắn MST, registry companies.json. */
function dich(t, {mst = '0400000001', tag = 'A'} = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-d8-'));
  const userDir = path.join(root, 'ud'), dataDir = path.join(root, 'data'), bk = path.join(dataDir, 'bk');
  fs.mkdirSync(userDir); fs.mkdirSync(dataDir);
  const s = new Store(path.join(dataDir, 'hakqn.sqlite'), {backupDir: bk});
  s.save(duLieu(tag)); CT.ganVaoStore(s, gp(mst, 'Công ty ' + tag));
  DsCongTy.ghiDs(userDir, DsCongTy.them(DsCongTy.docDs(userDir), {mst, ten: 'Công ty ' + tag, dataDir, databaseId: CT.docTuDb(s.db).databaseId}));
  t.after(() => { try { s.close(); } catch (_) {} rmq(root); });
  const registry = path.join(userDir, DsCongTy.FILE);
  const flush = () => s.db.pragma('wal_checkpoint(TRUNCATE)');
  const state = () => { flush(); return {db: sha(s.file), registry: sha(registry), load: JSON.stringify(s.load()), dataFiles: fs.readdirSync(dataDir).sort(), bkFiles: fs.existsSync(bk) ? fs.readdirSync(bk).sort() : [], users: fs.readdirSync(userDir).sort()}; };
  return {root, userDir, dataDir, bk, s, registry, state, mst};
}
/* Bản sao lưu hợp lệ (manifest thật) CÙNG MST + CÙNG databaseId với đích, dữ liệu khác; mod(s2) cho phép chỉnh bản chép trước khi chụp */
async function banCungUuid(t, d, tag, nOwners, mod) {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-d8-uuid-'));
  t.after(() => rmq(r));
  const copy = path.join(r, 'hakqn.sqlite');
  await d.s.db.backup(copy);
  const s2 = new Store(copy);
  try { s2.save(duLieu(tag, nOwners), {allowBulkDelete: true}); if (mod) mod(s2); const snap = await AB.daily(s2, {dir: path.join(r, 'bk'), now: day(2026, 11, 14)}); if (!snap.ok) throw new Error(snap.error); return snap.file; }
  finally { s2.close(); }
}
/* Ghi các tệp xác thực/giấy phép/đồng hồ với nội dung dấu vết và trả băm từng tệp */
function ghiXacThuc(userDir, mst) {
  const files = {'local-account.json': '{"users":[{"u":"admin","salt":"SENTINEL-LOCAL-ACCOUNT","hash":"AAAA"}]}', 'company-users.json': '{"users":[{"u":"ketoan","hash":"SENTINEL-COMPANY-USERS"}]}',
    'license-clock.bin': Buffer.from('SENTINEL-LICENSE-CLOCK-0123456789'), ['license-' + mst + '.haklic']: '{"SENTINEL":"LICENSE-BYTES"}', 'license.haklic': '{"SENTINEL":"LEGACY-LICENSE"}'};
  const out = {};
  for (const [n, c] of Object.entries(files)) { fs.writeFileSync(path.join(userDir, n), c); out[n] = sha(path.join(userDir, n)); }
  return out;
}
const bamXacThuc = (userDir, names) => Object.fromEntries(names.map(n => [n, fs.existsSync(path.join(userDir, n)) ? sha(path.join(userDir, n)) : null]));
module.exports = {rmq, sha, shaTxt, day, lo, duLieu, gp, dich, banCungUuid, ghiXacThuc, bamXacThuc};
