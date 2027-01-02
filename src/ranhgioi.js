/* 3.9.24: Ranh giới lô rừng theo nhiều điểm tọa độ WGS84 và xuất GeoJSON.
 * Mỗi rừng có thể có info.ranhGioi = [{lat, lng}, ...]: các đỉnh đi lần lượt theo chu vi lô (không cần lặp lại điểm đầu). Điểm tâm info.lat/lng giữ nguyên ý nghĩa cũ
 * (các biểu mẫu in, cự ly tự tính vẫn dùng điểm tâm). Lô chưa nhập ranh giới không có khóa ranhGioi (dữ liệu cũ không đổi).
 * Xuất GeoJSON theo cách của công cụ "Excel to GeoJSON" (IWC VN): mỗi lô một Feature, từ 3 điểm là Polygon khép kín, chỉ có điểm tâm là Point;
 * tọa độ theo chuẩn GeoJSON (RFC 7946) là [kinh độ, vĩ độ], vòng ngoài ngược chiều kim đồng hồ.
 * Hàm thuần, không phụ thuộc giao diện: nhúng vào giao diện khi build (HAKRanhGioi) và dùng trong kiểm thử Node. */
(function (root) {
  const R_M = 6371008.8;
  const rad = d => d * Math.PI / 180;
  const VN = {lat: [8, 24], lng: [102, 110]};
  const trongVN = (lat, lng) => lat >= VN.lat[0] && lat <= VN.lat[1] && lng >= VN.lng[0] && lng <= VN.lng[1];
  const so = v => typeof v === 'number' && isFinite(v);
  const tron = v => Math.round(v * 1e7) / 1e7;   // 7 chữ số thập phân ≈ 1 cm: bỏ sai số dấu phẩy động, không làm lệch tọa độ đã nhập

  /* một giá trị tọa độ: số thập phân (dấu chấm hoặc phẩy) hoặc độ-phút-giây 15°48'56.1"N */
  function docSo(s) {
    s = String(s == null ? '' : s).trim().toUpperCase();
    if (!s) return null;
    const d = s.replace(',', '.');
    if (/^[-+]?\d+(\.\d+)?$/.test(d)) return Number(d);
    const m = /^(\d{1,3})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:["″]|'')?\s*([NSEW])?$/.exec(s);
    if (m && +m[2] < 60 && parseFloat(m[3].replace(',', '.')) < 60) {
      const v = +m[1] + +m[2] / 60 + parseFloat(m[3].replace(',', '.')) / 3600;
      return Math.round((m[4] === 'S' || m[4] === 'W' ? -v : v) * 1e7) / 1e7;
    }
    return null;
  }
  /* tách một dòng thành các ô: dán từ Excel (tab), dấu chấm phẩy, hoặc "vĩ độ, kinh độ" / "vĩ độ kinh độ" (cả dấu phẩy thập phân) */
  function tachDong(line) {
    if (/[\t;|]/.test(line)) return line.split(/[\t;|]+/).map(x => x.trim()).filter(Boolean);
    const N = '[-+]?\\d+(?:[.,]\\d+)?', D = '\\d{1,3}\\s*°\\s*\\d{1,2}\\s*[\'′]\\s*\\d{1,2}(?:[.,]\\d+)?\\s*(?:["″]|\'\')?\\s*[NSEW]?';
    for (const P of [N, D]) {
      const m = new RegExp('^\\s*(' + P + ')\\s*(?:,\\s*|\\s+)(' + P + ')\\s*$', 'i').exec(line);
      if (m) return [m[1], m[2]];
    }
    const m3 = new RegExp('^\\s*(\\d+)\\s*(?:[.,)]\\s*|\\s+)(' + N + ')\\s*(?:,\\s*|\\s+)(' + N + ')\\s*$').exec(line);   // "1. 15.9, 108.1" hoặc "1 15.9 108.1"
    if (m3) return [m3[1], m3[2], m3[3]];
    return line.split(/\s*,\s+|\s+/).filter(Boolean);
  }
  /* cặp số của một dòng thành {lat, lng}: tự nhận thứ tự X, Y (kinh độ trước) khi cả hai số nằm trong phạm vi Việt Nam */
  function capDiem(a, b) {
    if (Math.abs(a) > 1000 || Math.abs(b) > 1000) return {loi: 'có vẻ là tọa độ VN-2000 (mét), cần đổi sang WGS84 độ thập phân'};
    if (trongVN(a, b)) return {lat: a, lng: b};
    if (trongVN(b, a)) return {lat: b, lng: a, dao: true};
    if (Math.abs(a) > 90) return {loi: 'vĩ độ ' + a + ' phải nằm trong khoảng -90 đến 90'};
    if (Math.abs(b) > 180) return {loi: 'kinh độ ' + b + ' phải nằm trong khoảng -180 đến 180'};
    return {lat: a, lng: b, ngoaiVN: true};
  }
  /* đọc ô nhập nhiều dòng: mỗi dòng một điểm. Dòng tiêu đề (không có số) ở đầu được bỏ qua.
   * Trả {diem: [{lat, lng}], loi: [...], canhBao: [...]}; có lỗi thì không dùng kết quả để lưu. */
  function docVanBan(text) {
    const out = {diem: [], loi: [], canhBao: []};
    const lines = String(text == null ? '' : text).split(/\r?\n/);
    let soDao = 0, ngoai = 0, daCoDiem = false;
    lines.forEach((raw, idx) => {
      const line = raw.trim(); if (!line) return;
      const o = tachDong(line);
      let vals = o.map(docSo);
      if (vals.length === 3 && Number.isInteger(vals[0]) && vals[0] >= 0 && vals[0] < 100000 && vals[1] != null && vals[2] != null) vals = vals.slice(1);   // cột số thứ tự
      if (!daCoDiem && !out.loi.length && vals.every(v => v == null) && /[A-Za-zÀ-ỹ]/.test(line)) return;   // dòng tiêu đề, ví dụ "Vĩ độ  Kinh độ" hoặc "X  Y"
      if (vals.length !== 2 || vals.some(v => v == null)) { out.loi.push('dòng ' + (idx + 1) + ' ("' + line.slice(0, 40) + '"): cần đúng hai số vĩ độ, kinh độ'); return; }
      const p = capDiem(vals[0], vals[1]);
      if (p.loi) { out.loi.push('dòng ' + (idx + 1) + ': ' + p.loi); return; }
      daCoDiem = true; if (p.dao) soDao++; if (p.ngoaiVN) ngoai++;
      out.diem.push({lat: tron(p.lat), lng: tron(p.lng)});
    });
    if (soDao) out.canhBao.push(soDao + ' dòng ghi kinh độ trước (X, Y): đã đổi thành vĩ độ, kinh độ');
    if (ngoai) out.canhBao.push(ngoai + ' điểm nằm ngoài phạm vi Việt Nam');
    if (!out.loi.length) { const k = kiemTra(out.diem); out.diem = k.diem; out.loi.push(...k.loi); out.canhBao.push(...k.canhBao); }
    return out;
  }
  /* điểm đã lưu: chỉ giữ cặp số hợp lệ */
  function chuan(arr) {
    return (Array.isArray(arr) ? arr : []).filter(p => p && so(p.lat) && so(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180).map(p => ({lat: p.lat, lng: p.lng}));
  }
  const trung = (p, q) => Math.abs(p.lat - q.lat) < 1e-9 && Math.abs(p.lng - q.lng) < 1e-9;
  /* chiếu phẳng gần đúng quanh tâm hộp bao (đủ chính xác cho lô rừng vài chục ha): x về phía Đông, y về phía Bắc, đơn vị mét */
  function chieu(diem) {
    const lat0 = diem.reduce((s, p) => s + p.lat, 0) / diem.length, lng0 = diem.reduce((s, p) => s + p.lng, 0) / diem.length, k = Math.cos(rad(lat0));
    return {lat0, lng0, k, xy: p => [R_M * rad(p.lng - lng0) * k, R_M * rad(p.lat - lat0)], nguoc: (x, y) => ({lat: lat0 + y / R_M * 180 / Math.PI, lng: lng0 + x / (R_M * k) * 180 / Math.PI})};
  }
  function dienTichM2Ky(xy) { let s = 0; for (let i = 0; i < xy.length; i++) { const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length]; s += x1 * y2 - x2 * y1; } return s / 2; }
  /* hướng của bộ ba điểm (xy mét): 1 / -1, 0 khi gần như thẳng hàng (sai số theo độ dài cạnh, tránh nhiễu dấu phẩy động) */
  function huong(p, q, r) {
    const v = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) * Math.hypot(r[0] - p[0], r[1] - p[1]);
    return Math.abs(v) <= 1e-9 * Math.max(1, L) ? 0 : Math.sign(v);
  }
  /* r (đã biết thẳng hàng với pq) nằm trên đoạn pq */
  const trenDoan = (p, q, r) => Math.min(p[0], q[0]) - 1e-9 <= r[0] && r[0] <= Math.max(p[0], q[0]) + 1e-9 && Math.min(p[1], q[1]) - 1e-9 <= r[1] && r[1] <= Math.max(p[1], q[1]) + 1e-9;
  /* hai đoạn AB và CD có điểm chung (cắt, chạm hoặc chồng lên nhau); dùng cho hai cạnh KHÔNG kề nhau */
  function catNhau(a, b, c, d) {
    const o1 = huong(a, b, c), o2 = huong(a, b, d), o3 = huong(c, d, a), o4 = huong(c, d, b);
    if (o1 * o2 < 0 && o3 * o4 < 0) return true;
    return (o1 === 0 && trenDoan(a, b, c)) || (o2 === 0 && trenDoan(a, b, d)) || (o3 === 0 && trenDoan(c, d, a)) || (o4 === 0 && trenDoan(c, d, b));
  }
  /* hai cạnh kề nhau AB, BC quay ngược chồng lên nhau (C nằm trên AB hoặc A nằm trên BC) */
  const quayNguoc = (a, b, c) => huong(a, b, c) === 0 && (trenDoan(a, b, c) || trenDoan(b, c, a));
  /* 3.9.29: tự chạm tại một đỉnh (đỉnh không kề nhau trùng nhau), cạnh chạm / chồng cạnh khác, hoặc hai cạnh kề quay ngược
   * đều là đa giác không hợp lệ (trước chỉ bắt cắt nhau thực sự nên GeoJSON xuất ra có thể không hợp lệ) */
  function tuCat(diem) {
    if (diem.length < 3) return false;
    const P = chieu(diem), xy = diem.map(P.xy), n = xy.length;
    for (let i = 0; i < n; i++) {
      if (n > 3 && quayNguoc(xy[i], xy[(i + 1) % n], xy[(i + 2) % n])) return true;
      for (let j = i + 1; j < n; j++) {
        if (j === i + 1 || (i === 0 && j === n - 1)) continue;   // hai cạnh kề nhau
        if (catNhau(xy[i], xy[(i + 1) % n], xy[j], xy[(j + 1) % n])) return true;
      }
    }
    return false;
  }
  /* kiểm tra ranh giới: bỏ điểm lặp liền nhau và điểm cuối trùng điểm đầu; cần ít nhất 3 điểm khác nhau, không thẳng hàng, các cạnh không cắt nhau (GeoJSON hợp lệ) */
  function kiemTra(arr) {
    const r = {diem: [], loi: [], canhBao: []};
    let bo = 0;
    chuan(arr).forEach(p => { if (r.diem.length && trung(r.diem[r.diem.length - 1], p)) bo++; else r.diem.push(p); });
    if (r.diem.length > 1 && trung(r.diem[0], r.diem[r.diem.length - 1])) r.diem.pop();   // vòng khép kín kiểu GeoJSON: điểm cuối lặp điểm đầu
    if (bo) r.canhBao.push('bỏ ' + bo + ' điểm trùng điểm liền trước');
    if (!r.diem.length) return r;
    const khac = new Set(r.diem.map(p => p.lat + ',' + p.lng)).size;
    if (r.diem.length < 3 || khac < 3) { r.loi.push('ranh giới cần ít nhất 3 điểm khác nhau (đang có ' + khac + '); nếu chỉ có một điểm, nhập vào ô Vĩ độ, Kinh độ điểm tâm'); return r; }
    const P = chieu(r.diem);
    if (khac < r.diem.length) r.loi.push('ranh giới đi qua cùng một điểm hai lần (lô tự chạm tại một đỉnh): bỏ điểm lặp hoặc tách thành hai lô');
    else if (tuCat(r.diem)) r.loi.push('các cạnh ranh giới cắt nhau: sắp lại thứ tự điểm cho đi lần lượt theo chu vi lô');
    else if (Math.abs(dienTichM2Ky(r.diem.map(P.xy))) < 1) r.loi.push('các điểm ranh giới nằm trên một đường thẳng, không tạo thành lô');
    return r;
  }
  /* ranh giới dùng được để vẽ và xuất (ít nhất 3 điểm khác nhau, không thẳng hàng), không thì null */
  function hopLe(arr) { const k = kiemTra(arr); return k.loi.length || k.diem.length < 3 ? null : k.diem; }
  function dienTichHa(arr) { const d = hopLe(arr); if (!d) return null; const P = chieu(d); return Math.abs(dienTichM2Ky(d.map(P.xy))) / 10000; }
  function haversineM(p, q) { const a = Math.sin(rad(q.lat - p.lat) / 2) ** 2 + Math.cos(rad(p.lat)) * Math.cos(rad(q.lat)) * Math.sin(rad(q.lng - p.lng) / 2) ** 2; return 2 * R_M * Math.asin(Math.min(1, Math.sqrt(a))); }
  function chuViM(arr) { const d = hopLe(arr); if (!d) return null; let s = 0; d.forEach((p, i) => { s += haversineM(p, d[(i + 1) % d.length]); }); return s; }
  /* tâm hình học của lô (trọng tâm đa giác), làm tròn 6 chữ số như ô nhập điểm tâm */
  function tam(arr) {
    const d = hopLe(arr); if (!d) return null;
    const P = chieu(d), xy = d.map(P.xy); let A = 0, cx = 0, cy = 0;
    for (let i = 0; i < xy.length; i++) { const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length], c = x1 * y2 - x2 * y1; A += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c; }
    A /= 2; const g = P.nguoc(cx / (6 * A), cy / (6 * A));
    return {lat: Math.round(g.lat * 1e6) / 1e6, lng: Math.round(g.lng * 1e6) / 1e6};
  }
  /* điểm nằm trong lô (tia ngang, trên mặt phẳng chiếu) */
  function trongLo(arr, p) {
    const d = hopLe(arr); if (!d || !p || !so(p.lat) || !so(p.lng)) return false;
    const P = chieu(d), xy = d.map(P.xy), [x, y] = P.xy(p); let trong = false;
    for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) { const [xi, yi] = xy[i], [xj, yj] = xy[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) trong = !trong; }
    return trong;
  }
  /* điểm đã lưu thành nội dung ô nhập: mỗi dòng "vĩ độ, kinh độ" */
  const vanBan = arr => chuan(arr).map(p => p.lat + ', ' + p.lng).join('\n');

  /* ===== GeoJSON ===== */
  /* vòng ngoài theo chuẩn RFC 7946: [kinh độ, vĩ độ], khép kín (điểm cuối = điểm đầu), ngược chiều kim đồng hồ */
  function vongNgoai(d) {
    const P = chieu(d); let ring = d.map(p => [p.lng, p.lat]);
    if (dienTichM2Ky(d.map(P.xy)) < 0) ring = ring.reverse();
    return [...ring, [...ring[0]]];
  }
  const soHa = v => so(v) && v > 0 ? Math.round(v * 10000) / 10000 : null;
  /* một lô thành Feature; lo: {maRung, tenRung, chuRung, diaDiem, dienTich, lat, lng, ranhGioi}. Lô không có tọa độ: null */
  function feature(lo) {
    lo = lo || {};
    const d = hopLe(lo.ranhGioi), coTam = so(lo.lat) && so(lo.lng) && !(lo.lat === 0 && lo.lng === 0);
    if (!d && !coTam) return null;
    const geometry = d ? {type: 'Polygon', coordinates: [vongNgoai(d)]} : {type: 'Point', coordinates: [lo.lng, lo.lat]};
    const properties = {
      'Land Plot': String(lo.maRung || ''), 'Tên lô': String(lo.tenRung || ''), 'Chủ rừng': String(lo.chuRung || ''), 'Địa điểm': String(lo.diaDiem || ''),
      'Diện tích khai báo (ha)': soHa(lo.dienTich), 'Diện tích theo ranh giới (ha)': d ? soHa(dienTichHa(d)) : null,
      'Số điểm ranh giới': d ? d.length : 0, 'Điểm tâm (vĩ độ, kinh độ)': coTam ? lo.lat + ', ' + lo.lng : ''
    };
    return {type: 'Feature', properties, geometry};
  }
  /* nhiều lô thành FeatureCollection; trả {geojson, soDaGiac, soDiem, boQua: [mã lô không có tọa độ]} */
  function geojson(ds) {
    const features = [], boQua = []; let soDaGiac = 0, soDiem = 0;
    (ds || []).forEach(lo => { const f = feature(lo); if (!f) { boQua.push(String((lo && (lo.maRung || lo.tenRung)) || '(chưa có mã)')); return; } features.push(f); if (f.geometry.type === 'Polygon') soDaGiac++; else soDiem++; });
    return {geojson: {type: 'FeatureCollection', features}, soDaGiac, soDiem, boQua};
  }
  const chuoi = gj => JSON.stringify(gj, null, 2);

  const api = {docSo, docVanBan, chuan, kiemTra, hopLe, dienTichHa, chuViM, tam, trongLo, vanBan, chieu, feature, geojson, chuoi, trongVN};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HAKRanhGioi = api;
})(typeof window !== 'undefined' ? window : globalThis);
