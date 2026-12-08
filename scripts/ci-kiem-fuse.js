'use strict';
/* Kiểm Electron fuses của tệp chạy ĐÃ ĐÓNG GÓI (không cần thư viện ngoài): tìm chuỗi sentinel fuse trong nhị phân rồi đọc từng ô.
 * Bắt buộc TẮT: RunAsNode (ô 0), EnableNodeOptionsEnvironmentVariable (ô 2), EnableNodeCliInspectArguments (ô 3) —
 * để không ai nạp mã vào ứng dụng đã cấp phép qua ELECTRON_RUN_AS_NODE, NODE_OPTIONS=--require hoặc --inspect.
 * Dùng: node scripts/ci-kiem-fuse.js <tệp .exe/electron>. Mã thoát 0 = đạt, 1 = fuse còn bật / không tìm thấy. */
const fs = require('fs');
const SENTINEL = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX');
const TEN = ['RunAsNode', 'EnableCookieEncryption', 'EnableNodeOptionsEnvironmentVariable', 'EnableNodeCliInspectArguments',
  'EnableEmbeddedAsarIntegrityValidation', 'OnlyLoadAppFromAsar', 'LoadBrowserProcessSpecificV8Snapshot', 'GrantFileProtocolExtraPrivileges'];
const PHAI_TAT = [0, 2, 3];
function docFuse(buf) {
  const i = buf.indexOf(SENTINEL); if (i < 0) return null;
  const p = i + SENTINEL.length, ver = buf[p], n = buf[p + 1];
  return {ver, o: [...buf.subarray(p + 2, p + 2 + n)].map(b => b === 0x31 ? 'BẬT' : b === 0x30 ? 'TẮT' : b === 0x72 ? 'ĐÃ-BỎ' : '?' + b)};
}
if (require.main === module) {
  const f = process.argv[2]; if (!f) { console.error('Thiếu đường dẫn tệp chạy'); process.exit(2); }
  const r = docFuse(fs.readFileSync(f));
  if (!r) { console.log('LỖI  không tìm thấy sentinel fuse trong ' + f); process.exit(1); }
  r.o.forEach((v, k) => console.log('   fuse ' + k + ' ' + (TEN[k] || '?') + ': ' + v));
  const sai = PHAI_TAT.filter(k => r.o[k] !== 'TẮT');
  console.log(sai.length ? 'LỖI  fuse còn bật: ' + sai.map(k => TEN[k]).join(', ') : 'ĐẠT  RunAsNode, NODE_OPTIONS, --inspect đều tắt trong ' + f);
  process.exit(sai.length ? 1 : 0);
}
module.exports = {docFuse, PHAI_TAT};
