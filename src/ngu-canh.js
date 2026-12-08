'use strict';
/* NGỮ CẢNH DÙNG CHUNG cho các module tách từ src/main.js (src/ipc/*-ipc.js, src/main-*.js).
 * Mỗi tên là một accessor: đọc trả về giá trị HIỆN TẠI của biến trong main.js (biến let được gán lại vẫn đúng), ghi gán ngược vào biến đó.
 * Tên chỉ có getter (const, hàm) mà bị gán sẽ ném TypeError như gán vào const. Không require module nghiệp vụ nào. */
function ganTruyCap(o, doc, ghi = {}) {
  for (const k of Object.keys(doc)) {
    const set = ghi[k] || (() => { throw new TypeError('Không gán được "' + k + '": hằng hoặc hàm của main.js.'); });
    Object.defineProperty(o, k, {get: doc[k], set, enumerable: true, configurable: false});
  }
  return o;
}
const taoNguCanh = (doc, ghi) => ganTruyCap({}, doc, ghi);
module.exports = {ganTruyCap, taoNguCanh};
