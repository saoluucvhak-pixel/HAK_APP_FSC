'use strict';
/* Hồi quy đợt rà mã 29/12/2026:
 *  - hộp thoại Sửa phiếu cân điền ô “Khối lượng (tấn)” theo dạng mà bộ đọc tấn đọc lại được: 25.345 tấn không còn bị chặn Lưu vì “mơ hồ”;
 *  - ô đơn giá vận chuyển (cước chung của lô, cước riêng của đội xe) và diện tích đội đọc theo Cài đặt → Hiển thị số như các ô số khác. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const HAKSo = require('../src/so');
const K = require('../src/docphieucan');
const Money = require('../src/money');

const app = f => fs.readFileSync(path.join(__dirname, '..', 'ui', 'app', f), 'utf8');
const trim = v => String(v == null ? '' : v).trim();
/* cắt đoạn mã từ mốc đầu tới mốc kết thúc (không gồm mốc kết thúc) */
const cut = (file, from, end) => { const s = app(file), i = s.indexOf(from); assert.ok(i >= 0, 'không thấy ' + from); const j = s.indexOf(end, i + from.length); assert.ok(j > i, 'không thấy mốc sau ' + from); return s.slice(i, j); };
/* hàm hiển thị/đọc số theo kiểu đã chọn: lấy nguyên văn từ ui/app/01 */
const soNhap = () => {
  const s = app('01-cau-hinh-tien-ich.js');
  return ['let numStyle', 'const numSwap', 'const displayInputNumber', 'const readInputNumber', 'const goiYTien', 'const readTienVc'].map(k => { const m = s.split('\n').find(l => l.startsWith(k)); assert.ok(m, k); return m; }).join('\n');
};
const pcApi = () => K.create({trim, pad2: n => (n < 10 ? '0' : '') + n, numSwap: s => s, fmtRaw: n => String(n), toDec: HAKSo.toDec, normDate: s => trim(s), HAKMoney: Money});

test('Sửa phiếu cân 25.345 tấn: ô tấn điền sẵn đọc lại đúng 25.345, không bị chặn Lưu vì “mơ hồ”', () => {
  const pc = pcApi(), row = {_id: 'p1', soPhieu: 'P1', ngay: '05/10/2026', klKg: 25345, kl: 25.345};
  const ctx = vm.createContext({normNC: () => ({}), normDX: () => ({}), normPC: pc.normPC, chucDanhAll: () => [], stGet: () => ({cur: {pc: [row]}}), stRender: () => {}});
  vm.runInContext(cut('11-c-hop-thoai-dong.js', 'const ST_FIELDS', 'function stAct') + cut('11-c-hop-thoai-dong.js', 'function stOpen(', 'function stRender'), ctx);
  vm.runInContext("stOpen('pc', 0)", ctx);
  const vals = vm.runInContext('stm.vals', ctx);
  assert.equal(vals.kl, '25.345');
  const r = pc.normPC(Object.assign({}, vals, {maRung: 'R1'}));
  assert.equal(r.kl, 25.345, 'giá trị app tự điền phải đọc lại được');
  assert.equal(r.klKg, 25345);
  assert.equal(pc.normPC({kl: '25,345'}).kl, 'x', 'cách điền cũ (dấu phẩy, 3 số lẻ) bị bộ đọc tấn coi là mơ hồ → checkPC báo “Khối lượng không hợp lệ”');
  // các ô số khác của hộp thoại giữ cách điền cũ (dấu phẩy thập phân)
  assert.equal(vm.runInContext("stStrO('pc', 'klKg', 25345)", ctx), '25345');
  assert.equal(vm.runInContext("stStrO('nc', 'kl', 2.5)", ctx), '2,5');
  for (const kl of [25, 25.3, 2.84, 0.001, 59.999]) assert.equal(pc.normPC({kl: vm.runInContext('stStrO', ctx)('pc', 'kl', kl)}).kl, kl, String(kl));
});

/* ctx chạy readVc / saveDoi / saveHd với DOM giả; HAKModel giả ghi lại patch rồi dừng (không render, không lưu) */
function thaoTac(style, forest) {
  const seen = {}, msgs = [];
  const ctx = vm.createContext({
    HAKSo, trim, NAV: {curHd: 'h1'}, curForest: () => forest, curTeam: () => ({id: 't1'}),
    FormData: class { constructor(f) { this.f = f; } get(n) { const e = this.f.elements[n]; return e ? (e.type === 'checkbox' ? (e.checked ? 'on' : null) : e.value) : null; } },
    formMsg: (form, m) => msgs.push(m), clearFormMsg: () => {}, parseVN: s => /^\d{2}\/\d{2}\/\d{4}$/.test(s),
    HAKModel: {updateTeam: (f, id, patch) => { seen.doi = patch; return {error: 'dừng'}; }, updateHd: (f, id, patch) => { seen.hd = patch; return {error: 'dừng'}; }}
  });
  vm.runInContext(soNhap() + '\nnumStyle = ' + JSON.stringify(style) + ';\n' + cut('14-thao-tac.js', 'function readVc(', '// Lỗi hiển thị') + cut('14-thao-tac.js', 'const chuaLuu', 'function formMsg') +
    cut('14-thao-tac.js', 'function saveDoi(', '/* ===== hợp đồng') + cut('14-thao-tac.js', 'function saveHd(', 'function saveHdVb'), ctx);
  return {ctx, seen, msgs};
}
const form = vals => ({elements: Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, typeof v === 'boolean' ? {type: 'checkbox', checked: v} : {value: v}]))});

test('Kiểu quốc tế: đơn giá vận chuyển “180,000” = 180000, “1,500” = 1500; diện tích đội “1.125” = 1,125 ha', () => {
  const {ctx, seen, msgs} = thaoTac('en', {info: {vanChuyen: {}}, hdvc: []});
  const vc = vm.runInContext('readVc', ctx)(form({vcMode: 'coDinh', vcKm: '1,500', vcCoDinh: '180,000', vcTu: ''})).vanChuyen;
  assert.equal(vc.coDinh, 180000); assert.equal(vc.donGiaKm, 1500);
  vm.runInContext('saveHd', ctx)(form({rieng: true, vcMode: 'coDinh', vcCoDinh: '180,000', vcKm: '2,500.5', vcTu: '', ten: 'Đội xe 1', ky: ''}));
  assert.deepEqual(msgs, ['Chưa lưu: dừng'], 'không có lỗi kiểm đơn giá'); assert.equal(seen.hd.cuoc.coDinh, 180000); assert.equal(seen.hd.cuoc.donGiaKm, 2500.5);
  vm.runInContext('saveDoi', ctx)(form({ten: 'Đội 1', dienTich: '1.125'}));
  assert.equal(seen.doi.dienTich, 1.125);
  // hiển thị lại theo kiểu đã chọn rồi đọc ra đúng số cũ
  const d = vm.runInContext('displayInputNumber', ctx), r = vm.runInContext('readInputNumber', ctx);
  for (const n of [180000, 1500, 2500.5, 1.125]) assert.equal(r(d(n)), n, d(n));
});

test('Kiểu Việt Nam (mặc định): cách đọc không đổi — “180.000” = 180000, “1,125” = 1,125 ha; hiển thị lại đọc ra đúng số cũ', () => {
  const {ctx, seen} = thaoTac('vi', {info: {vanChuyen: {}}, hdvc: []});
  const vc = vm.runInContext('readVc', ctx)(form({vcMode: 'tanKm', vcKm: '1.500', vcCoDinh: '180.000', vcTu: ''})).vanChuyen;
  assert.equal(vc.coDinh, 180000); assert.equal(vc.donGiaKm, 1500);
  vm.runInContext('saveDoi', ctx)(form({ten: 'Đội 1', dienTich: '1,125'}));
  assert.equal(seen.doi.dienTich, 1.125);
  const d = vm.runInContext('displayInputNumber', ctx), r = vm.runInContext('readInputNumber', ctx);
  for (const n of [180000, 1500, 2500.5, 1.125]) assert.equal(r(d(n)), n, d(n));
});

test('nguồn: ô cước và diện tích đội hiển thị bằng displayInputNumber, đọc bằng readInputNumber (không còn toDec)', () => {
  assert.doesNotMatch(cut('14-thao-tac.js', 'function readVc(', '// Lỗi hiển thị'), /toDec\(/);
  assert.doesNotMatch(cut('14-thao-tac.js', 'function saveDoi(', '/* ===== hợp đồng'), /toDec\(/);
  assert.doesNotMatch(cut('14-thao-tac.js', 'function saveHd(', 'function saveHdVb'), /toDec\(/);
  for (const [f, re] of [['10-c-o-thong-tin-rung.js', /name="vcCoDinh" value="' \+ esc\(displayInputNumber\(vc\.coDinh\)\)/], ['10-c-o-thong-tin-rung.js', /name="vcKm" value="' \+ esc\(displayInputNumber\(vc\.donGiaKm\)\)/],
    ['12-c-hop-dong-vc.js', /name="vcCoDinh" value="' \+ esc\(displayInputNumber\(c\.coDinh\)\)/], ['12-c-hop-dong-vc.js', /name="vcKm" value="' \+ esc\(displayInputNumber\(c\.donGiaKm\)\)/],
    ['11-d-luu-ban-nhap.js', /name="dienTich" inputmode="decimal" value="' \+ esc\(typeof t\.dienTich === 'number' \? displayInputNumber\(t\.dienTich\)/]]) assert.match(app(f), re, f);
});
