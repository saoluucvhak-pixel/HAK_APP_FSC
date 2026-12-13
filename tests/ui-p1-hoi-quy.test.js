'use strict';
/* Hồi quy giao diện đợt P1: biến CSS đo chiều cao thanh dính, hdForm (khóa ô cước, kyLoc), kế thừa lô bỏ tick, điều kiện dấu ✓ đúng tên trường,
 * bàn làm việc bước “lô”, không còn mã chết / listener trùng. Chủ yếu kiểm tra nguồn ui/ và chạy từng hàm trong vm với DOM giả tối thiểu. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const UI = path.join(__dirname, '..', 'ui');
const app = f => fs.readFileSync(path.join(UI, 'app', f), 'utf8');
const shell = fs.readFileSync(path.join(UI, 'app.src.html'), 'utf8');
/* cắt một hàm (từ "function ten(" tới mốc kết thúc) và chạy trong vm với biến toàn cục giả */
function load(file, name, end, globals) {
  const s = app(file), i = s.indexOf('function ' + name + '('); assert.ok(i >= 0, 'không thấy hàm ' + name + ' trong ' + file);
  const j = s.indexOf(end, i); assert.ok(j > i, 'không thấy mốc kết thúc sau ' + name);
  return vm.runInNewContext(s.slice(i, j) + '\n' + name, globals);
}
const allApp = fs.readdirSync(path.join(UI, 'app')).filter(n => n.endsWith('.js')).map(n => app(n)).join('\n');

test('thanh dính: chiều cao header và ctxBar đo thật qua biến CSS, không còn số cứng 50px/86px', () => {
  assert.ok(!/top:50px/.test(shell), 'còn top:50px cứng');
  assert.ok(!/\b86px/.test(shell), 'còn 86px cứng');
  assert.match(shell, /setProperty\('--hdrH'/);
  assert.match(shell, /setProperty\('--ctxH'/);
  assert.match(shell, /ResizeObserver/);
  assert.match(shell, /addEventListener\('resize'/);
  assert.match(shell, /attributeFilter: \['style', 'hidden', 'class'\]/, 'phải theo dõi ctxBar hiện/ẩn');
  assert.match(shell, /#ctxBar\{position:sticky;top:var\(--hdrH/);
  assert.match(shell, /\.bldPhai\{position:sticky;top:calc\(var\(--hdrH,50px\) \+ var\(--ctxH,36px\) \+ 12px\)/);
  assert.match(shell, /@media \(max-width:900px\)\{\.bldRay[^}]*\}[^@]*\.bldPhai\{position:static;max-height:none\}/);
});

test('hdForm: bỏ tick “Cước riêng” khóa các ô cước, đổi cách tính ẩn/hiện đơn giá như vcForm', () => {
  const dongBo = load('12-c-hop-dong-vc.js', 'hdDongBoCuoc', 'function dvForm', {});
  const mk = (rieng, mode) => {
    const el = () => ({disabled: false, value: ''});
    const fm = {elements: {rieng: {checked: rieng}, vcMode: Object.assign(el(), {value: mode}), vcCoDinh: el(), vcKm: el(), vcTu: el()}};
    const grp = k => ({dataset: {vcgrp: k}, style: {display: ''}});
    fm.g = [grp('coDinh'), grp('tanKm')]; fm.querySelectorAll = () => fm.g; return fm;
  };
  let fm = mk(false, 'tanKm'); dongBo(fm);
  assert.ok(['vcMode', 'vcCoDinh', 'vcKm', 'vcTu'].every(n => fm.elements[n].disabled), 'bỏ tick thì khóa mọi ô cước');
  fm = mk(true, 'tanKm'); dongBo(fm);
  assert.ok(['vcMode', 'vcCoDinh', 'vcKm', 'vcTu'].every(n => !fm.elements[n].disabled), 'tick thì mở các ô cước');
  assert.deepEqual(fm.g.map(g => g.style.display), ['none', ''], 'tấn/km: ẩn ô cố định, hiện ô tấn/km');
  fm = mk(true, 'coDinh'); dongBo(fm);
  assert.deepEqual(fm.g.map(g => g.style.display), ['', 'none']);
  const hd = app('12-c-hop-dong-vc.js');
  assert.match(hd, /const khoa = sel\.cuoc \? '' : ' disabled'/);
  assert.match(hd, /data-vcgrp="coDinh"/); assert.match(hd, /data-vcgrp="tanKm"/);
  const sk = app('18-su-kien.js');
  assert.match(sk, /form\.id === 'hdForm' && \(e\.target\.name === 'rieng' \|\| e\.target\.name === 'vcMode'\)\) hdDongBoCuoc/);
});

test('kyLoc (ô lọc người ký) không kích hoạt tự lưu nháp; listener #normVer không bị trùng', () => {
  const sk = app('18-su-kien.js');
  const m = sk.match(/!KHUNG_LO\[fm\.id\][^\n]*\) return;/); assert.ok(m, 'không thấy điều kiện loại trừ auto-dirty');
  assert.match(m[0], /t\.id === 'kyLoc'/);
  assert.equal((sk.match(/'normVer'/g) || []).length, 1, 'chỉ một xử lý cho #normVer');
});

test('không còn mã chết autoBackupCard và khối loTuLoCuBox trùng với hộp thoại Kế thừa', () => {
  assert.doesNotMatch(allApp, /autoBackupCard/);
  assert.doesNotMatch(allApp, /loTuLoCuBox|loTuLoCuTao|data-act="loTuLoCu"|act === 'loTuLoCu'/);
  assert.match(allApp, /data-act="keThuaRungMo"/, 'đường tạo lô từ lô cũ còn lại: hộp thoại Kế thừa');
});

function chayKeThua(tick) {
  const src = {info: {maRung: 'R-A', muaHang: {congTyId: 'c1', diaChi: 'KCN'}, cuLy: 30, diaChiGiao: 'Kho A', vanChuyen: {mode: 'coDinh', coDinh: 90000},
    hinhThucLuong: 'sanluong', donGiaTan: {'Tổ trưởng': 1}}, doi: [{id: 'd1', hinhThuc: {hinhThucLuong: 'sanluong', donGiaTan: {'Tổ trưởng': 420000}}}], nc: [], dx: [], hdvc: []};
  const owner = {id: 'o', info: {ma: 'CR'}, forests: {a: src}};
  const fields = {ktNguonSel: {value: 'o|a'}, ktMaRung: {value: 'R-NEW'}, ktTenRung: {value: 'Mới'}};
  for (const k of ['Nc', 'Dx', 'Luong', 'MuaHang']) fields['ktOpt' + k] = {checked: !!tick[k]};
  const fn = load('20-nhap-tu-danh-muc.js', 'thucHienKeThuaRung', '/* ========== Nhật ký nạp', {
    curOwner: () => owner, document: {getElementById: id => fields[id]}, db: {rs: {o: owner}}, trim: s => String(s).trim(), HAKLoRung: {maTrung: () => ''},
    forestList: o => Object.values(o.forests), newId: () => 'new', HAKDanhMuc: {loTuLoCu: s => ({f: JSON.parse(JSON.stringify(s))})}, dmNguonLd: () => [], dmNguonXe: () => [], NAV: {}, render() {}, persist() {}, note() {}, Date
  });
  fn(); return owner.forests.new;
}
test('kế thừa lô: bỏ tick Đơn giá xóa cả doi[].hinhThuc; bỏ tick Mua hàng xóa muaHang, cuLy, diaChiGiao, vanChuyen', () => {
  const bo = chayKeThua({Nc: 1, Dx: 1, Luong: 0, MuaHang: 0});
  assert.ok(bo.doi.every(d => !('hinhThuc' in d)), 'đội mới không được mang đơn giá của lô nguồn');
  assert.ok(!('hinhThucLuong' in bo.info) && !('donGiaTan' in bo.info));
  for (const k of ['muaHang', 'cuLy', 'diaChiGiao', 'vanChuyen']) assert.ok(!(k in bo.info), 'bỏ tick Mua hàng phải xóa info.' + k);
  const giu = chayKeThua({Nc: 1, Dx: 1, Luong: 1, MuaHang: 1});
  assert.equal(giu.doi[0].hinhThuc.donGiaTan['Tổ trưởng'], 420000);
  assert.deepEqual(giu.info.vanChuyen, {mode: 'coDinh', coDinh: 90000});
  assert.equal(giu.info.diaChiGiao, 'Kho A'); assert.ok(giu.info.muaHang && giu.info.cuLy === 30);
});

test('dấu ✓ của mục lô, đội nhân công, đội xe dùng đúng tên trường của hồ sơ', () => {
  const kh = app('10-b-khung-man-lo.js'), lu = app('11-d-luu-ban-nhap.js'), vc = app('12-d-trang-van-chuyen.js');
  for (const sai of ['dienTichKhaiThac', 'f.info.dinhMuc ', 'congTyMua', 'donGiaVC']) assert.ok(!kh.includes(sai), '10-b còn tên sai ' + sai);
  for (const dung of ['dinhMucTanHa', 'dinhMucNgayHa', 'f.info.dienTich', 'f.info.muaHang', 'f.info.vanChuyen']) assert.ok(kh.includes(dung), '10-b thiếu ' + dung);
  assert.ok(!lu.includes('ngayKT'), '11-d còn ngayKT (không có trường này)');
  assert.match(lu, /d\.exp\.soKT\)/);
  assert.match(lu, /null, hasCc \|\| coSo !== 'ngaycong',/, 'tab Chấm công chỉ báo “!” khi đội tính theo ngày công');
  assert.ok(!vc.includes('ngayVC'), '12-d còn ngayVC (không có trường này)');
  for (const t of ['soVC', 'vcChiPhi', 'pcSo', 'pcNgay']) assert.ok(vc.includes('h.exp.' + t), '12-d thiếu h.exp.' + t);
});

test('bàn làm việc: bước “lô” khi đã có chủ nhưng chưa có lô mở chủ đầu tiên ở tab rừng', () => {
  const mk = rs => {
    const NAV = {}; let rendered = 0;
    const bldDi = load('10-e-ban-lam-viec.js', 'bldDi', "document.addEventListener('click'", {NAV, db: {rs}, bldChon: () => null, render: () => { rendered++; }, HAKModel: {}, hdMoDat() {}});
    return {NAV, bldDi, rendered: () => rendered};
  };
  let c = mk({o1: {id: 'o1'}, o2: {id: 'o2'}}); c.bldDi('lo');
  assert.equal(c.NAV.cur, 'o1'); assert.equal(c.NAV.tab, 'rung'); assert.equal(c.NAV.view, 'owner'); assert.equal(c.NAV.curF, null); assert.equal(c.rendered(), 1);
  c = mk({}); c.bldDi('lo'); assert.equal(c.NAV.cur, null, 'chưa có chủ nào thì giữ hành vi cũ');
  c = mk({o1: {id: 'o1'}}); c.bldDi('nc'); assert.equal(c.NAV.cur, null, 'chỉ bước lô mới tự mở chủ đầu tiên');
});

test('#hdQuayLai giữ id, data-act, data-kind cho _hd30.js và cuộn tới danh sách trên màn hẹp', () => {
  const sk = app('18-su-kien.js');
  assert.match(sk, /if \(act === 'hdQuayLai'\) \{[\s\S]{0,400}hdMoDat\(k, null\); render\(\);[\s\S]{0,200}window\.innerWidth <= 900[\s\S]{0,200}dsHdVc[\s\S]{0,40}dsHdNc[\s\S]{0,120}scrollIntoView/);
  for (const f of ['31-hop-dong.js', '12-d-trang-van-chuyen.js', '11-d-luu-ban-nhap.js']) assert.match(app(f), /data-act="hdQuayLai" data-kind="[^"]*"[^>]*id="hdQuayLai"|data-act="hdQuayLai" data-kind="' \+ k \+ '" id="hdQuayLai"/, f);
});
