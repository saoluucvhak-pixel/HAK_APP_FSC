'use strict';
/* Mã tiến trình chính sau khi tách src/main.js (Bước 3, V4.0): src/main.js + src/main-*.js + src/ipc/*-ipc.js, theo thứ tự main.js trước.
 * Các module tách dùng tiền tố ngữ cảnh `chinh.` (biến của main.js) và `ipcChung.` (biến dùng chung giữa nhóm kênh); bỏ tiền tố để
 * biểu thức đọc đúng như mã trước khi tách — test kiểm CÙNG điều kiện, không nới. Test nào cần đúng file main.js thì đọc file đó. */
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', '..', 'src');
const THU_TU_IPC = ['khung', 'license', 'data', 'print', 'google', 'company', 'settings', 'backup'];
function dsFile() {
  const top = fs.readdirSync(SRC).filter(f => /^main-[\w-]+\.js$/.test(f)).sort().map(f => path.join(SRC, f));
  const ipcDir = path.join(SRC, 'ipc'), ipc = fs.existsSync(ipcDir) ? fs.readdirSync(ipcDir).filter(f => /\.js$/.test(f)) : [];
  ipc.sort((a, b) => (THU_TU_IPC.indexOf(a.replace(/-ipc\.js$/, '')) + 1 || 99) - (THU_TU_IPC.indexOf(b.replace(/-ipc\.js$/, '')) + 1 || 99) || a.localeCompare(b));
  return [path.join(SRC, 'main.js')].concat(top, ipc.map(f => path.join(ipcDir, f)));
}
const boTienTo = s => s.replace(/\b(?:chinh|ipcChung)\./g, '');
const nguonChinh = () => boTienTo(dsFile().map(f => fs.readFileSync(f, 'utf8')).join('\n'));
module.exports = {dsFile, boTienTo, nguonChinh};
