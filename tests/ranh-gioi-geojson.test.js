'use strict';
/* 3.9.24: ranh giới lô rừng nhiều điểm tọa độ (src/ranhgioi.js), sơ đồ Mini GIS vẽ theo ranh giới và xuất GeoJSON theo cách của công cụ "Excel to GeoJSON" (IWC VN). */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = require('../src/ranhgioi');
const root = path.join(__dirname, '..');

/* lô vuông 0,001° × 0,001° ở vĩ độ 15,6 (≈ 111,2 m × 107,1 m ≈ 1,19 ha), đi ngược chiều kim đồng hồ */
const VUONG = [{lat: 15.6, lng: 108.1}, {lat: 15.6, lng: 108.101}, {lat: 15.601, lng: 108.101}, {lat: 15.601, lng: 108.1}];

test('đọc ô nhập: dán từ Excel (tab), Google Maps "vĩ độ, kinh độ", dấu phẩy thập phân, cột số thứ tự, dòng tiêu đề, độ-phút-giây', () => {
  const r = R.docVanBan('Vĩ độ\tKinh độ\n15.6\t108.1\n15,6 108,101\n3. 15.601, 108.101\n15°36\'03.6"N, 108°06\'00"E\n\n');
  assert.deepEqual(r.loi, []);
  assert.deepEqual(r.diem, [{lat: 15.6, lng: 108.1}, {lat: 15.6, lng: 108.101}, {lat: 15.601, lng: 108.101}, {lat: 15.601, lng: 108.1}]);
  assert.deepEqual(R.docVanBan('15.6; 108.1\n15.6|108.101\n15.601;108.101').diem.length, 3);
});
test('đọc ô nhập: cột X, Y (kinh độ trước, như tệp Excel của công cụ IWC) tự đổi thành vĩ độ, kinh độ và báo lại', () => {
  const r = R.docVanBan('108.1\t15.6\n108.101\t15.6\n108.101\t15.601');
  assert.deepEqual(r.diem, VUONG.slice(0, 3));
  assert.ok(r.canhBao.some(c => /kinh độ trước/.test(c)), JSON.stringify(r.canhBao));
});
test('đọc ô nhập: dòng sai, tọa độ VN-2000 (mét), ngoài miền giá trị đều báo lỗi theo số dòng', () => {
  assert.match(R.docVanBan('15.6, 108.1\nabc\n15.601, 108.101').loi.join(), /dòng 2/);
  assert.match(R.docVanBan('1725000.5 548000.2').loi.join(), /VN-2000/);
  assert.match(R.docVanBan('95, 108\n15.6, 108.1\n15.601, 108.101').loi.join(), /vĩ độ 95/);
  assert.match(R.docVanBan('15.6, 108.1, 3, 4').loi.join(), /hai số/);
});
test('kiểm tra ranh giới: bỏ điểm cuối lặp điểm đầu và điểm trùng liền nhau; dưới 3 điểm, thẳng hàng, cạnh cắt nhau là lỗi', () => {
  const k = R.kiemTra([...VUONG, VUONG[0]]); assert.deepEqual([k.diem.length, k.loi], [4, []]);
  const t = R.kiemTra([VUONG[0], VUONG[0], VUONG[1], VUONG[2]]); assert.deepEqual([t.diem.length, t.loi], [3, []]); assert.match(t.canhBao.join(), /trùng/);
  assert.match(R.kiemTra(VUONG.slice(0, 2)).loi.join(), /ít nhất 3 điểm/);
  assert.match(R.kiemTra([{lat: 15.6, lng: 108.1}, {lat: 15.601, lng: 108.101}, {lat: 15.602, lng: 108.102}]).loi.join(), /đường thẳng/);
  assert.match(R.kiemTra([VUONG[0], VUONG[2], VUONG[1], VUONG[3]]).loi.join(), /cắt nhau/);   // hình nơ: thứ tự điểm sai
  assert.deepEqual(R.kiemTra([]).loi, []);   // trống: lô chỉ có điểm tâm, không lỗi
  assert.equal(R.hopLe(VUONG.slice(0, 2)), null);
});
test('diện tích, chu vi, tâm theo ranh giới: đúng với lô vuông đo bằng haversine', () => {
  const canh1 = 111195 * 0.001, canh2 = 111195 * 0.001 * Math.cos(15.6005 * Math.PI / 180);
  assert.ok(Math.abs(R.dienTichHa(VUONG) - canh1 * canh2 / 10000) < 0.002, String(R.dienTichHa(VUONG)));
  assert.ok(Math.abs(R.chuViM(VUONG) - 2 * (canh1 + canh2)) < 1, String(R.chuViM(VUONG)));
  assert.deepEqual(R.tam(VUONG), {lat: 15.6005, lng: 108.1005});
  assert.ok(R.trongLo(VUONG, {lat: 15.6005, lng: 108.1005}) && !R.trongLo(VUONG, {lat: 15.61, lng: 108.1}));
  assert.equal(R.dienTichHa([...VUONG].reverse()).toFixed(6), R.dienTichHa(VUONG).toFixed(6));   // chiều đi không đổi diện tích
});
test('GeoJSON: từ 3 điểm là Polygon khép kín [kinh độ, vĩ độ] ngược chiều kim đồng hồ; chỉ có điểm tâm là Point; lô không tọa độ bị bỏ qua', () => {
  const kq = R.geojson([
    {maRung: 'R-1', tenRung: 'Lô 1', chuRung: 'Nguyễn Văn A', diaDiem: 'Quế Sơn', dienTich: 1.2, lat: 15.6005, lng: 108.1005, ranhGioi: [...VUONG].reverse()},   // nhập theo chiều kim đồng hồ
    {maRung: 'R-2', lat: 15.7, lng: 108.2},
    {maRung: 'R-3', lat: null, lng: null},
    {maRung: 'R-4', ranhGioi: VUONG.slice(0, 2), lat: 15.8, lng: 108.3}   // ranh giới chưa đủ: dùng điểm tâm
  ]);
  assert.equal(kq.geojson.type, 'FeatureCollection'); assert.deepEqual([kq.soDaGiac, kq.soDiem, kq.boQua], [1, 2, ['R-3']]);
  const [f1, f2, f4] = kq.geojson.features, ring = f1.geometry.coordinates[0];
  assert.equal(f1.geometry.type, 'Polygon'); assert.equal(ring.length, 5); assert.deepEqual(ring[0], ring[4]); assert.deepEqual(ring[0], [108.1, 15.6]);
  let s = 0; for (let i = 0; i < ring.length - 1; i++) s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  assert.ok(s > 0, 'vòng ngoài ngược chiều kim đồng hồ (RFC 7946)');
  assert.deepEqual(f1.properties, {'Land Plot': 'R-1', 'Tên lô': 'Lô 1', 'Chủ rừng': 'Nguyễn Văn A', 'Địa điểm': 'Quế Sơn', 'Diện tích khai báo (ha)': 1.2,
    'Diện tích theo ranh giới (ha)': Math.round(R.dienTichHa(VUONG) * 10000) / 10000, 'Số điểm ranh giới': 4, 'Điểm tâm (vĩ độ, kinh độ)': '15.6005, 108.1005'});
  assert.deepEqual(f2.geometry, {type: 'Point', coordinates: [108.2, 15.7]});
  assert.deepEqual(f4.geometry, {type: 'Point', coordinates: [108.3, 15.8]});
  assert.deepEqual(JSON.parse(R.chuoi(kq.geojson)), kq.geojson);
  assert.equal(R.feature({maRung: 'X'}), null);
});
test('điểm đã lưu thành nội dung ô nhập, đọc lại ra đúng các điểm', () => {
  assert.equal(R.vanBan(VUONG), '15.6, 108.1\n15.6, 108.101\n15.601, 108.101\n15.601, 108.1');
  assert.deepEqual(R.docVanBan(R.vanBan(VUONG)).diem, VUONG);
});

/* module giao diện ui/app/34-mini-gis-ban-do.js chạy trong vm với các tiện ích giả */
function nạpGiaoDien(rec) {
  const ctx = vm.createContext({
    HAKRanhGioi: R, esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])),
    formatNumber: (v, d = 2) => Number(v).toFixed(d), fmt: n => String(n), trim: v => String(v ?? '').trim(), slug: s => String(s).replace(/[^A-Za-z0-9]+/g, '_'),
    document: {addEventListener() {}}, navigator: {}, note: () => {}, download: () => {}, db: {rs: {}}, forestList: o => Object.values(o.forests || {}),
    curForest: () => rec, curOwner: () => null, fInfo: f => Object.assign({}, f.info), readForest: () => ({}), console
  });
  const src = fs.readFileSync(path.join(root, 'ui', 'app', '34-mini-gis-ban-do.js'), 'utf8');
  return vm.runInContext(src + '\n;({miniGisHtml, rgField, ranhGioiPhu, gisLoGeo});', ctx);
}
const fd = v => ({get: k => (k === 'ranhGioi' ? v : null)}), j = x => JSON.parse(JSON.stringify(x));   // kết quả từ vm khác nguyên mẫu Object: so sánh qua JSON
test('Mini GIS: lô có ranh giới vẽ đúng hình theo các điểm, nêu diện tích và chu vi theo ranh giới, có nút tải GeoJSON', () => {
  const U = nạpGiaoDien({info: {}}), h = U.miniGisHtml({lat: 15.6005, lng: 108.1005, dienTich: 1.19, ranhGioi: VUONG});
  assert.match(h, /id="miniGisBox"/); assert.match(h, /data-gis="ranhgioi"/); assert.match(h, /theo 4 điểm tọa độ/);
  assert.equal((h.match(/<polygon points="([^"]+)"/)[1].split(' ')).length, 4);
  assert.match(h, /Diện tích theo ranh giới:<\/b> 1\.19\d\d ha/); assert.match(h, /data-act="gisGeoLo"/); assert.match(h, /data-act="gisGeoAll"/);
  assert.doesNotMatch(h, /data-act="gisTam"/);   // điểm tâm nằm trong lô
  assert.match(h, /class="miniGisLuoi" style="display:flex;flex-wrap:wrap;/);   // bố cục xuống hàng khi hẹp giữ nguyên (3.9.10)
  const ngoai = U.miniGisHtml({lat: 15.7, lng: 108.2, ranhGioi: VUONG});
  assert.match(ngoai, /Điểm tâm nằm ngoài ranh giới/); assert.match(ngoai, /data-act="gisTam"/);
  const chuaTam = U.miniGisHtml({lat: null, lng: null, ranhGioi: VUONG});
  assert.match(chuaTam, /data-act="gisTam"/); assert.match(chuaTam, /data-act="gisCopy" data-url="https:\/\/www\.google\.com\/maps\?q=15\.6005,108\.1005&amp;t=k"/);   // chép vị trí tâm hình học
});
test('Mini GIS: lô chỉ có điểm tâm vẽ sơ đồ minh họa như trước; lô chưa có tọa độ nhắc nhập điểm tâm hoặc ranh giới', () => {
  const U = nạpGiaoDien({info: {}}), h = U.miniGisHtml({lat: 15.6, lng: 108.1, dienTich: 2});
  assert.match(h, /Sơ đồ minh họa vị trí lô rừng/); assert.match(h, /TÂM LÔ GPS/); assert.doesNotMatch(h, /data-gis="ranhgioi"/); assert.match(h, /data-act="gisGeoLo"/);
  const trong = U.miniGisHtml({lat: null, lng: null});
  assert.match(trong, /Chưa có tọa độ tâm/); assert.match(trong, /điểm ranh giới/); assert.doesNotMatch(trong, /data-act="gisGeoLo"/);
});
test('ô ranh giới của form: lô chưa khai không thêm khóa; xóa trống thì ghi null; nhập sai giữ lỗi để chặn lưu', () => {
  const chuaCo = nạpGiaoDien({info: {maRung: 'R'}}), daCo = nạpGiaoDien({info: {maRung: 'R', ranhGioi: VUONG}});
  assert.deepEqual(j(chuaCo.ranhGioiPhu(fd('  '))), {}); assert.deepEqual(j(chuaCo.ranhGioiPhu(fd(null))), {});
  assert.deepEqual(j(daCo.ranhGioiPhu(fd(''))), {ranhGioi: null});
  assert.deepEqual(j(chuaCo.ranhGioiPhu(fd(R.vanBan(VUONG)))), {ranhGioi: VUONG});
  const sai = chuaCo.ranhGioiPhu(fd('15.6, 108.1\n15.601, 108.101'));
  assert.ok(sai.ranhGioi && !Array.isArray(sai.ranhGioi) && /ít nhất 3 điểm/.test(sai.ranhGioi.loi.join()));
  const o = chuaCo.rgField({ranhGioi: VUONG});
  assert.match(o, /<textarea name="ranhGioi"/); assert.ok(o.includes('15.6, 108.1\n15.6, 108.101')); assert.match(o, /id="rgNote">4 điểm ranh giới/);
  assert.match(chuaCo.rgField({}), /Dán các điểm từ Excel/);
});
test('kiểm tra thông tin rừng: ranh giới nhập sai chặn lưu kèm lý do; ranh giới hợp lệ hoặc không có thì không báo', () => {
  const K = require('../src/kiemtranhieudoi').create({db: {rs: {}}, trim: s => String(s ?? '').trim(), HAKDates: require('../src/dates'), isCccd: () => true, numSwap: s => s, HAKLoRung: {maTrung: () => ''}});
  const base = {maRung: 'R-1', diaDiem: 'Quế Sơn'};
  assert.ok(K.forestErrors({...base, ranhGioi: {loi: ['ranh giới cần ít nhất 3 điểm khác nhau']}}, 'f1').some(e => /^Ranh giới lô: ranh giới cần ít nhất 3 điểm/.test(e)));
  assert.ok(!K.forestErrors({...base, ranhGioi: VUONG}, 'f1').some(e => /Ranh giới/.test(e)));
  assert.ok(!K.forestErrors({...base, ranhGioi: null}, 'f1').some(e => /Ranh giới/.test(e)));
});
test('tạo lô từ lô cũ không chép ranh giới (như điểm tâm)', () => {
  const M = require('../src/danhmuc');
  const f = M.loTuLoCu({id: 'a', info: {maRung: 'R-A', lat: 15.6, lng: 108.1, ranhGioi: VUONG}, doi: [], hdvc: [], nc: [], dx: []}, {id: 'b', maRung: 'R-B', dmLaoDong: [], dmXe: []}).f;
  assert.deepEqual([f.info.lat, f.info.lng, f.info.ranhGioi], [null, null, null]);
});
test('giao diện nhúng src/ranhgioi.js (HAKRanhGioi) và form thông tin rừng có ô ranh giới', () => {
  assert.ok(fs.readFileSync(path.join(root, 'ui', 'app.src.html'), 'utf8').includes('<script>/*@@SRC:ranhgioi@@*/</script>'));
  const html = fs.readFileSync(path.join(root, 'renderer', 'index.html'), 'utf8');
  assert.ok(html.includes('root.HAKRanhGioi = api')); assert.ok(html.includes('rgField(i)')); assert.ok(html.includes('ranhGioiPhu(fd)'));
});
