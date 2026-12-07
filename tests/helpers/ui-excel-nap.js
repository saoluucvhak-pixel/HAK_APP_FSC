'use strict';
/* Nạp ĐÚNG mã giao diện sản xuất (ui/app/01-cau-hinh-tien-ich.js: bảng tiêu đề H_NC/H_DX/H_PC, bí danh, cột bắt buộc, normDate, normCccd, normNK)
 * vào ngữ cảnh Node để kiểm thử bộ đọc Excel theo lô mà không cần Electron. KHÔNG sao chép bảng cột: đọc từ nguồn sản xuất.
 * parseSheet (src/docphieucan.js) dùng FileReader và XLSX toàn cục của trình duyệt: ở đây cấp bản thay thế tối thiểu, hành vi đọc tệp giữ nguyên. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const XLSX = require('xlsx');
const root = path.join(__dirname, '..', '..');

function taiGiaoDien() {
  const ctx = vm.createContext({XLSX, Intl, console, setTimeout, HAKNhapLieu: require('../../src/nhaplieu'), HAKSo: require('../../src/so'), HAKDates: require('../../src/dates'), HAKDinhBien: {}, HAKDinhMuc: {}, db: {}});
  const src = fs.readFileSync(path.join(root, 'ui', 'app', '01-cau-hinh-tien-ich.js'), 'utf8');
  vm.runInContext(src + '\n;globalThis.__U = {H_NC, NC_ALIAS, NC_REQ, H_DX, DX_REQ, H_PC, PC_ALIAS, PC_REQ, H_LEGACY, trim, normDate, normCccd, normNK, pad2};', ctx, {filename: '01-cau-hinh-tien-ich.js'});
  return ctx.__U;
}
/* FileReader tối thiểu: readAsArrayBuffer(file) → onload với fr.result là ArrayBuffer (file = {bytes: Buffer}) */
class FileReaderNode {
  readAsArrayBuffer(f) { setImmediate(() => { try { const b = f.bytes; this.result = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); this.onload && this.onload(); } catch (e) { this.onerror && this.onerror(e); } }); }
}
function taoBoDoc() {
  const U = taiGiaoDien();
  global.XLSX = XLSX; global.FileReader = FileReaderNode;
  const K = require('../../src/docphieucan');
  const api = K.create({
    trim: U.trim, pad2: U.pad2, normDate: U.normDate, normCccd: U.normCccd, normNK: U.normNK, H_LEGACY: U.H_LEGACY,
    numSwap: s => s, fmtRaw: n => String(n), fmt: n => String(n), toDec: require('../../src/so').toDec, HAKMoney: require('../../src/money'), HAKDates: require('../../src/dates'),
    /* phần ghép hồ sơ/hợp đồng/chéo lô không thuộc phạm vi đọc Excel: bản thay thế rỗng, KHÔNG che các kiểm tra theo dòng (ngày, khối lượng, số phiếu, biển số) */
    HAKCheoLo: {phieuTrung: () => []}, HAKGiayTo: {}, HAKModel: {}, HAKPhieuCan: require('../../src/phieucan'), cheoCtx: () => ({}), curForest: () => null, dataVer: 0, db: {}, groupsDX: () => [], nhanHdId: id => id, phieuSaiHd: null, volumeOf: () => 0
  });
  return {U, api};
}
const docTep = (api, U, kind, bytes) => {
  const spec = {nc: ['NHAN_CONG', U.H_NC, U.NC_REQ, api.normNC], dx: ['DOI_XE', U.H_DX, U.DX_REQ, api.normDX], pc: ['PHIEU_CAN', U.H_PC, U.PC_REQ, api.normPC, U.PC_ALIAS]}[kind];
  return api.parseSheet({bytes}, spec[0], spec[1], spec[2], spec[3], spec[4]);
};
const xlsxTuAoa = (aoa, sheet) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheet); return XLSX.write(wb, {type: 'buffer', bookType: 'xlsx'}); };
/* docSheetObj của Danh mục (ui/app/30-cai-dat-danh-muc.js): đọc sheet ĐẦU TIÊN thành [{tiêu đề: văn bản}]; lấy nguyên văn hàm sản xuất để thử đúng hành vi */
function taiDocSheetObj() {
  const src = fs.readFileSync(path.join(root, 'ui', 'app', '30-cai-dat-danh-muc.js'), 'utf8'), i = src.indexOf('function docSheetObj(file)');
  if (i < 0) throw new Error('Không thấy docSheetObj trong ui/app/30-cai-dat-danh-muc.js');
  const j = src.indexOf('\n}\n', i), U = taiGiaoDien();
  const ctx = vm.createContext({XLSX, FileReader: FileReaderNode, trim: U.trim, Error});
  vm.runInContext(src.slice(i, j + 2) + '\n;globalThis.__f = docSheetObj;', ctx);
  return bytes => ctx.__f({bytes});
}
/* lấy nguyên văn một hàm cấp cao nhất của tệp giao diện sản xuất để chạy trong Node */
function trichHam(tep, ten, ngu = {}) {
  const src = fs.readFileSync(path.join(root, 'ui', 'app', tep), 'utf8'), i = src.indexOf('function ' + ten + '(');
  if (i < 0) throw new Error('Không thấy ' + ten + ' trong ' + tep);
  const j = src.indexOf('\n}\n', i), ctx = vm.createContext(Object.assign({XLSX, trim: taiGiaoDien().trim, Error}, ngu));
  vm.runInContext(src.slice(i, j + 2) + '\n;globalThis.__f = ' + ten + ';', ctx);
  return ctx.__f;
}
module.exports = {trichHam, taoBoDoc, docTep, xlsxTuAoa, taiGiaoDien, taiDocSheetObj, FileReaderNode};
