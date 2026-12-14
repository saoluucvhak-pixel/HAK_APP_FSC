'use strict';
/* 3.9.10: đồng bộ khối lượng thực tế của lô hồ sơ cũ (info.klHoSoCu) ở thẻ Đối soát sản lượng (32-b) và Bàn điều hành Tổng quan (09),
 * tên công ty đang mở ở phụ lục Nhật ký truy xuất (13-c), bản đồ mini GIS tự xuống hàng (34). Chạy mã thật của ui/app trong vm với phần phụ trợ mô phỏng. */
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const HAKDinhMuc = require('../src/dinhmuc');

/* ---------- 32-b: thẻ Đối soát sản lượng ---------- */
function doiSoat(rec) {
  const ctx = {
    esc, pad2: n => String(n).padStart(2, '0'), todayStr: () => '14/12/2026',
    formatNumber: (v, d) => Number(v).toFixed(d), HAKDinhMuc,
    klPhieu: pc => HAKDinhMuc.tongPhieuTan(pc),
    forestYield: i => typeof i.dienTich === 'number' && typeof i.dinhMucTanHa === 'number' ? i.dienTich * i.dinhMucTanHa : null,
    HAKDates: require('../src/dates'), panelPhieuCan: () => ''
  };
  vm.runInNewContext(rd('ui/app/32-b-doi-soat-san-luong.js') + '\nthis.out = doiSoatSanLuongHtml(this.rec);', Object.assign(ctx, {rec}));
  return ctx.out;
}
const pc = (so, ngay, kl) => ({soPhieu: so, ngay, bienSo: '92C-1', kl});

test('32-b: lô chưa có phiếu cân nhưng có klHoSoCu > 0 lấy thực tế từ hồ sơ cũ, không báo 0 tấn hay lệch giả', () => {
  const h = doiSoat({info: {dienTich: 10, dinhMucTanHa: 5, klHoSoCu: 48, denNgay: '01/01/2026'}, pc: []});
  assert.match(h, /<b>48\.000<\/b>Thực tế theo hồ sơ cũ \(tấn\)/);
  assert.match(h, /id="doiSoatNguonCu"[^>]*>Lô chưa có phiếu cân: khối lượng thực tế lấy từ số nhập tay của hồ sơ cũ \(48\.000 tấn/);
  assert.match(h, /<b>96%<\/b>Đã cân so với dự kiến/);
  assert.match(h, /Gần đủ dự kiến/, 'nhãn theo 48/50 tấn, không phải “Còn thiếu 50 tấn”');
  assert.doesNotMatch(h, /Còn thiếu 50\.000/);
  assert.doesNotMatch(h, /doiSoatLech/, 'lệch 4% dưới ngưỡng 15%: không cảnh báo');
  assert.doesNotMatch(h, /Thực tế từ trạm cân/);
});

test('32-b: hồ sơ cũ lệch thật nhiều so với dự kiến vẫn cảnh báo theo số thực tế', () => {
  const h = doiSoat({info: {dienTich: 10, dinhMucTanHa: 5, klHoSoCu: 20, denNgay: '01/01/2026'}, pc: []});
  assert.match(h, /id="doiSoatLech"[^>]*><b>Chênh lệch bất thường 60%/);
});

test('32-b: có phiếu cân thì vẫn đối soát theo trạm cân (không thay bằng số nhập tay)', () => {
  const h = doiSoat({info: {dienTich: 10, dinhMucTanHa: 5, klHoSoCu: 48, denNgay: '31/12/2026'}, pc: [pc('A1', '05/12/2026', 12.5), pc('A2', '06/12/2026', 10)]});
  assert.match(h, /<b>22\.500<\/b>Thực tế từ trạm cân \(tấn\)/);
  assert.doesNotMatch(h, /doiSoatNguonCu/);
});

test('32-b: không phiếu cân, không klHoSoCu: như cũ (0 tấn, không cảnh báo lệch)', () => {
  const h = doiSoat({info: {dienTich: 10, dinhMucTanHa: 5}, pc: []});
  assert.match(h, /<b>0\.000<\/b>Thực tế từ trạm cân/);
  assert.doesNotMatch(h, /doiSoatNguonCu|doiSoatLech/);
});

/* ---------- 09: Bàn điều hành toàn bộ rừng ---------- */
function bangLo(recs) {
  const src = rd('ui/app/09-tong-quan-giao-dien.js'), a = src.indexOf('function homeBangToanBoLoHtml'), b = src.indexOf('function homeLocBangLo');
  const forests = {};
  recs.forEach(r => { forests[r.fid] = {id: r.fid}; });
  const ctx = {esc, db: {rs: {o1: {id: 'o1'}}}, forestList: () => Object.values(forests), jobView: () => ({}), exportCheck: () => ({chan: [], doi: []}),
    HAKReports: {fmtCell: (v, f) => String(v) + '|' + f}};
  vm.runInNewContext(src.slice(a, b) + '\nthis.out = homeBangToanBoLoHtml(this.recs);', Object.assign(ctx, {recs}));
  return ctx.out;
}
const lo = (fid, khoiLuongTT, pcs) => ({oid: 'o1', fid, maRung: fid, tenRung: fid, chuRung: 'A', cccd: '', dienTich: 10, dinhMuc: 5, khoiLuongTT, pc: pcs, nc: 0, dx: 0});

test('09: cột “Đã cân” và tỷ lệ đạt của lô hồ sơ cũ dùng klHoSoCu như T.tt và báo cáo', () => {
  const h = bangLo([lo('cu', 50, [{kl: 30}])]);
  assert.match(h, /<b>50\|n3<\/b><br><small class="mut" data-klcu="1" title="[^"]*tổng phiếu cân 30\|n3 tấn">hồ sơ cũ \(nhập tay\)<\/small>/);
  assert.match(h, />100%<\/span> <small[^>]*>Đạt<\/small>/, '50/50 tấn = 100%, không phải 60% theo phiếu cân');
});

test('09: lô không có klHoSoCu vẫn tính theo phiếu cân, không gắn nhãn hồ sơ cũ', () => {
  const h = bangLo([lo('moi', undefined, [{kl: 30}, {kl: 10}])]);
  assert.match(h, /<b>40\|n3<\/b>/);
  assert.match(h, />80%<\/span>/);
  assert.doesNotMatch(h, /data-klcu/);
});

test('09: T.tt của homeData cộng đúng klHoSoCu (cùng điều kiện > 0)', () => {
  const src = rd('ui/app/09-tong-quan-giao-dien.js');
  assert.match(src, /if \(typeof i\.klHoSoCu === 'number' && i\.klHoSoCu > 0\) \{ T\.tt \+= i\.klHoSoCu;/);
  assert.match(rd('ui/app/16-bao-cao.js'), /khoiLuongTT: i\.klHoSoCu/, 'bảng dùng khoiLuongTT của rpRecords, chính là info.klHoSoCu');
});

/* ---------- 13-c: phụ lục Nhật ký truy xuất ---------- */
async function nk(theCompany) {
  const ps = [], out = {};
  const ctx = {
    theCompany, HAKBieuMau: {byMa: () => null}, HAKNhatKyTX: {build: () => [{at: '2026-12-01T00:00:00Z', loai: 'nap', text: 'Nạp dữ liệu'}], LOAI: {nap: 'Nạp'}},
    curForest: () => ({id: 'fa'}), curRec: () => ({info: {maRung: 'R-1'}}), curOwner: () => ({info: {ten: 'Chủ rừng A'}}),
    P: (t, o) => { ps.push(t); return {t, o}; }, T: () => ({}), makeDocx: async (blocks, opt) => { out.opt = opt; return 'blob'; }, download: (b, name) => { out.name = name; },
    slug: s => s, esc, panelXuat: () => '', HB: null, inHtml: () => {}, document: {addEventListener() {}}, console
  };
  vm.runInNewContext(rd('ui/app/13-c-nhat-ky-truy-xuat.js') + '\nthis.run = nkDocx;', ctx);
  await ctx.run();
  return {ps, out};
}

test('13-c: tiêu đề và chân trang phụ lục dùng tên công ty đang mở', async () => {
  const {ps, out} = await nk(() => ({ten: 'CÔNG TY TNHH HIỆP VĨNH AN'}));
  assert.equal(ps[0], '**CÔNG TY TNHH HIỆP VĨNH AN**');
  assert.match(out.opt.footer, / · CÔNG TY TNHH HIỆP VĨNH AN$/);
  assert.ok(!ps.some(t => /HAK GROUP/.test(t)) && !/HAK Group/i.test(out.opt.footer));
});

test('13-c: chưa mở công ty (hoặc tên trống) thì giữ tên chung HAK GROUP', async () => {
  for (const f of [() => null, () => ({ten: '  '}), () => { throw new Error('chưa mở'); }]) {
    const {ps, out} = await nk(f);
    assert.equal(ps[0], '**HAK GROUP**');
    assert.match(out.opt.footer, / · HAK GROUP$/);
  }
});

/* ---------- 34: mini GIS tự xuống hàng ---------- */
test('34: bản đồ mini GIS dùng flex-wrap, không còn lưới cứng 280px + 220px', () => {
  const src = rd('ui/app/34-mini-gis-ban-do.js');
  assert.doesNotMatch(src, /grid-template-columns:minmax\(280px,1fr\) minmax\(220px,260px\)/);
  assert.match(src, /class="miniGisLuoi" style="display:flex;flex-wrap:wrap;/);
  assert.match(src, /class="miniGisBan" style="flex:3 1 280px;min-width:0;max-width:100%;/);
  assert.match(src, /class="miniGisTT" style="flex:1 1 220px;min-width:0;/);
});

test('3.9.10 header.top: ở 700–950 px nút logo không bị ép nhỏ hơn logo 34 px (không tràn khỏi nút)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'ui', 'app.src.html'), 'utf8');
  const m = css.match(/@media \(min-width:700px\) and \(max-width:950px\)\{([^\n]*)\}/);
  assert.ok(m, 'thiếu khối @media 700–950 px');
  assert.match(m[1], /header\.top \.brand\{flex:0 0 auto\}/);
  assert.match(css, /\.brand svg\{flex:0 0 auto;width:34px;height:34px\}/);
});
