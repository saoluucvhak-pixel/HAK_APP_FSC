/* ========== 3.7.0: Bản đồ trực quan vị trí và sơ đồ minh họa lô rừng (Mini GIS) ==========
 * Hiển thị vị trí tọa độ GPS tâm lô, sơ đồ minh họa bán kính, la bàn hướng Bắc,
 * thước tỷ lệ và nút chép liên kết Google Maps để xem ảnh vệ tinh trên trình duyệt.
 * 3.9.24: lô có ranh giới (info.ranhGioi, từ 3 điểm, src/ranhgioi.js) thì vẽ đúng hình lô theo các điểm đã nhập, tính diện tích và chu vi theo ranh giới;
 * tải GeoJSON của lô đang mở hoặc của tất cả lô (mỗi lô một Feature: Polygon theo ranh giới, chỉ có điểm tâm thì Point). */

/* kết quả kiểm tra ranh giới của thông tin rừng (đã lưu: mảng điểm; đang nhập sai: {loi}) */
function rgKiem(i) {
  const r = i && i.ranhGioi;
  return Array.isArray(r) ? HAKRanhGioi.kiemTra(r) : {diem: [], loi: r && Array.isArray(r.loi) ? r.loi : [], canhBao: []};
}
function rgNoteHtml(k) {
  if (k.loi.length) return '<b style="color:var(--err)">Chưa lưu được ranh giới: ' + esc(k.loi.join('; ')) + '.</b>';
  const d = k.diem.length >= 3 ? k.diem : null;
  const txt = d ? d.length + ' điểm ranh giới · diện tích theo ranh giới ≈ ' + formatNumber(HAKRanhGioi.dienTichHa(d), 4) + ' ha · chu vi ≈ ' + fmt(Math.round(HAKRanhGioi.chuViM(d))) + ' m.'
    : 'Dán các điểm từ Excel (hai cột vĩ độ, kinh độ; cột X, Y ghi kinh độ trước cũng được) hoặc từ Google Maps, đi lần lượt theo chu vi lô, tối thiểu 3 điểm, không cần lặp lại điểm đầu. Để trống nếu lô chỉ có điểm tâm.';
  return esc(txt) + (k.canhBao.length ? ' <span class="pill warn">' + esc(k.canhBao.join('; ')) + '</span>' : '');
}
/* ô nhập ranh giới trong mục Tọa độ và cự ly (form thông tin rừng) */
function rgField(i) {
  const v = Array.isArray(i.ranhGioi) ? HAKRanhGioi.vanBan(i.ranhGioi) : '';
  return '<label style="grid-column:1/-1"><span>Ranh giới lô: các điểm tọa độ WGS84 (mỗi dòng một điểm: vĩ độ, kinh độ)</span>' +
    '<textarea name="ranhGioi" rows="5" spellcheck="false" placeholder="15.912345, 108.123456&#10;15.913100, 108.124020&#10;15.912480, 108.125110" style="width:100%;max-width:100%;box-sizing:border-box;font-family:Consolas,monospace;font-size:12px">' + esc(v) + '</textarea>' +
    '<small class="mut" id="rgNote">' + rgNoteHtml(rgKiem(i)) + '</small></label>';
}
/* đọc ô ranh giới của form: chỉ tạo khóa ranhGioi khi có giá trị (hoặc để xóa giá trị cũ) — lô chưa khai không có thêm khóa mới */
function ranhGioiPhu(fd) {
  const raw = fd.get('ranhGioi'); if (raw == null) return {};
  const cf = curForest(), ci = (cf && cf.info) || {}, t = String(raw).trim();
  if (!t) return 'ranhGioi' in ci ? {ranhGioi: null} : {};
  const k = HAKRanhGioi.docVanBan(t);
  return {ranhGioi: k.loi.length ? {loi: k.loi} : k.diem};
}
/* bước thước tỷ lệ "đẹp" (1, 2, 5 × 10^n mét) không quá m */
const gisBuocThuoc = m => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(m, 1)))); return [5, 2, 1].map(x => x * p).find(x => x <= m) || p; };
/* vẽ ranh giới thật: chiếu phẳng quanh lô, hướng Bắc ở trên, giữ tỷ lệ; trả {svg, tamTrong} */
function gisVeRanhGioi(d, tam) {
  const W = 300, H = 220, pad = 26, P = HAKRanhGioi.chieu(d), xy = d.map(P.xy);
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]), minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const w = Math.max(maxX - minX, 1), h = Math.max(maxY - minY, 1), sc = Math.min((W - 2 * pad) / w, (H - 2 * pad) / h);
  const x0 = (W - w * sc) / 2, y0 = (H - h * sc) / 2, to = ([x, y]) => [Math.round((x0 + (x - minX) * sc) * 10) / 10, Math.round((y0 + (maxY - y) * sc) * 10) / 10];
  const pts = xy.map(to), thuoc = gisBuocThuoc(W / 4 / sc), thuocPx = Math.round(thuoc * sc);
  const nhan = d.length <= 40;
  let tamSvg = '', tamTrong = null;
  if (tam) {
    tamTrong = HAKRanhGioi.trongLo(d, tam);
    const [tx, ty] = to(P.xy(tam));
    if (tx >= 0 && tx <= W && ty >= 0 && ty <= H) tamSvg = '<circle cx="' + tx + '" cy="' + ty + '" r="4" fill="#d32f2f"/><circle cx="' + tx + '" cy="' + ty + '" r="8" fill="none" stroke="#d32f2f" stroke-width="1.5" opacity="0.6"/>';
  }
  const svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;max-height:220px;display:block" data-gis="ranhgioi">' +
    '<defs><pattern id="gisGrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(0,0,0,0.05)" stroke-width="1"/></pattern></defs>' +
    '<rect width="' + W + '" height="' + H + '" fill="url(#gisGrid)"/>' +
    '<polygon points="' + pts.map(p => p.join(',')).join(' ') + '" fill="#4caf50" fill-opacity="0.25" stroke="#2e7d32" stroke-width="2" stroke-linejoin="round"/>' +
    pts.map((p, k) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.5" fill="#1b5e20"/>' + (nhan ? '<text x="' + (p[0] + 4) + '" y="' + (p[1] - 4) + '" font-size="9" fill="#1b5e20">' + (k + 1) + '</text>' : '')).join('') +
    tamSvg +
    '<g transform="translate(275, 25)"><circle cx="0" cy="0" r="14" fill="#fff" stroke="#ccc" stroke-width="1"/><path d="M 0 -11 L 4 0 L 0 -3 L -4 0 Z" fill="#d32f2f"/><path d="M 0 11 L 4 0 L 0 3 L -4 0 Z" fill="#666"/>' +
    '<text x="0" y="-13" font-size="8" font-weight="bold" fill="#d32f2f" text-anchor="middle">N</text></g>' +
    '<g transform="translate(15, 205)"><line x1="0" y1="0" x2="' + thuocPx + '" y2="0" stroke="#333" stroke-width="2"/><line x1="0" y1="-3" x2="0" y2="3" stroke="#333" stroke-width="1.5"/>' +
    '<line x1="' + thuocPx + '" y1="-3" x2="' + thuocPx + '" y2="3" stroke="#333" stroke-width="1.5"/><text x="' + Math.round(thuocPx / 2) + '" y="-4" font-size="9" fill="#333" text-anchor="middle">' + fmt(thuoc) + ' m</text></g>' +
    '</svg>';
  return {svg, tamTrong};
}

function miniGisHtml(i) {
  const lat = typeof i.lat === 'number' ? i.lat : parseFloat(i.lat);
  const lng = typeof i.lng === 'number' ? i.lng : parseFloat(i.lng);
  const coToaDo = !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0;
  const rg = Array.isArray(i.ranhGioi) ? HAKRanhGioi.hopLe(i.ranhGioi) : null;
  const coDt = typeof i.dienTich === 'number' && i.dienTich > 0 ? i.dienTich : (typeof i.dienTichGps === 'number' && i.dienTichGps > 0 ? i.dienTichGps : null);
  const dtM2 = coDt ? Math.round(coDt * 10000) : null;
  const banKinhM = coDt ? Math.round(Math.sqrt(dtM2 / Math.PI)) : null;
  const chuViM = banKinhM ? Math.round(2 * Math.PI * banKinhM) : null;

  // Bán kính dùng để vẽ hình minh họa (nếu chưa có diện tích thì lấy danh nghĩa 100m)
  const bkVe = banKinhM || 100;
  const pts = [
    [0, -bkVe * 0.95],
    [bkVe * 0.9, -bkVe * 0.6],
    [bkVe * 1.1, bkVe * 0.5],
    [bkVe * 0.2, bkVe * 1.05],
    [-bkVe * 0.85, bkVe * 0.7],
    [-bkVe * 1.05, -bkVe * 0.4]
  ];
  const scale = 80 / (bkVe * 1.2 || 1);
  const svgPts = pts.map(([x, y]) => Math.round(150 + x * scale) + ',' + Math.round(110 + y * scale)).join(' ');
  const tamMap = coToaDo ? {lat, lng} : rg ? HAKRanhGioi.tam(rg) : null;
  const googleMapsUrl = tamMap ? 'https://www.google.com/maps?q=' + tamMap.lat + ',' + tamMap.lng + '&t=k' : '';
  const ve = rg ? gisVeRanhGioi(rg, coToaDo ? {lat, lng} : null) : null;
  const dtRg = rg ? HAKRanhGioi.dienTichHa(rg) : null, cvRg = rg ? Math.round(HAKRanhGioi.chuViM(rg)) : null;
  const lechDt = rg && coDt ? Math.round((dtRg - coDt) / coDt * 1000) / 10 : null;
  const nut = (act, label, extra) => '<button type="button" class="btn sm ghost" data-act="' + act + '"' + (extra || '') + '>' + label + '</button>';

  return '<div class="card miniGisCard" id="miniGisBox" style="margin-top:12px;border:1px solid var(--line);border-radius:8px;padding:12px">' +
    '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
      (rg ? '<div><b style="font-size:14px">🗺️ Ranh giới lô rừng theo ' + rg.length + ' điểm tọa độ (Mini GIS)</b>' +
        '<div class="mut" style="font-size:12px">Vẽ theo các điểm đã nhập (WGS84), chiếu phẳng gần đúng, hướng Bắc ở trên</div></div>'
      : '<div><b style="font-size:14px">🗺️ Sơ đồ minh họa vị trí lô rừng (Mini GIS)</b>' +
      '<div class="mut" style="font-size:12px">Sơ đồ minh họa vị trí theo tọa độ WGS84 (không phải ranh giới đo đạc thực địa)</div></div>') +
      '<div class="row" style="flex-wrap:wrap;gap:6px">' +
      (tamMap ? nut('gisCopy', '📋 Chép liên kết Google Maps', ' data-url="' + esc(googleMapsUrl) + '"') : '<span class="pill warn">Chưa có tọa độ tâm</span>') +
      (rg && (!coToaDo || ve.tamTrong === false) ? nut('gisTam', 'Điền điểm tâm từ ranh giới') : '') +
      (rg || coToaDo ? nut('gisGeoLo', '⬇ Tải GeoJSON lô này') : '') + nut('gisGeoAll', '⬇ Tải GeoJSON tất cả lô') +
      '</div>' +
    '</div>' +
    '<div class="miniGisLuoi" style="display:flex;flex-wrap:wrap;gap:12px;margin-top:10px;align-items:center">' +   // 3.9.10: tự xuống hàng khi hẹp (trước là lưới cứng 280px + 220px, tràn ngang ở cửa sổ hẹp)
      '<div class="miniGisBan" style="flex:3 1 280px;min-width:0;max-width:100%;background:var(--paper);border:1px solid var(--line);border-radius:6px;position:relative;overflow:hidden;text-align:center">' +
        (ve ? ve.svg : coToaDo ? '<svg viewBox="0 0 300 220" style="width:100%;max-height:220px;display:block">' +
          '<!-- Lưới tọa độ ngầm -->' +
          '<defs>' +
            '<pattern id="gisGrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(0,0,0,0.05)" stroke-width="1"/></pattern>' +
          '</defs>' +
          '<rect width="300" height="220" fill="url(#gisGrid)"/>' +
          '<!-- Vòng bán kính danh nghĩa -->' +
          '<circle cx="150" cy="110" r="' + Math.round(bkVe * scale) + '" fill="none" stroke="#2e7d32" stroke-width="1" stroke-dasharray="3,3" opacity="0.4"/>' +
          '<!-- Đa giác mô phỏng vùng rừng -->' +
          '<polygon points="' + svgPts + '" fill="#4caf50" fill-opacity="0.25" stroke="#2e7d32" stroke-width="2"/>' +
          '<!-- Tâm định vị GPS -->' +
          '<circle cx="150" cy="110" r="5" fill="#d32f2f"/><circle cx="150" cy="110" r="10" fill="none" stroke="#d32f2f" stroke-width="1.5" opacity="0.6"/>' +
          '<text x="150" y="128" font-size="10" font-weight="bold" fill="#d32f2f" text-anchor="middle">TÂM LÔ GPS</text>' +
          '<!-- La bàn hướng Bắc -->' +
          '<g transform="translate(275, 25)">' +
            '<circle cx="0" cy="0" r="14" fill="#fff" stroke="#ccc" stroke-width="1"/>' +
            '<path d="M 0 -11 L 4 0 L 0 -3 L -4 0 Z" fill="#d32f2f"/>' +
            '<path d="M 0 11 L 4 0 L 0 3 L -4 0 Z" fill="#666"/>' +
            '<text x="0" y="-13" font-size="8" font-weight="bold" fill="#d32f2f" text-anchor="middle">N</text>' +
          '</g>' +
          '<!-- Thước tỷ lệ -->' +
          '<g transform="translate(15, 205)">' +
            '<line x1="0" y1="0" x2="50" y2="0" stroke="#333" stroke-width="2"/>' +
            '<line x1="0" y1="-3" x2="0" y2="3" stroke="#333" stroke-width="1.5"/>' +
            '<line x1="50" y1="-3" x2="50" y2="3" stroke="#333" stroke-width="1.5"/>' +
            '<text x="25" y="-4" font-size="9" fill="#333" text-anchor="middle">' + Math.round(50 / scale) + ' m</text>' +
          '</g>' +
        '</svg>' : '<div style="padding:40px 10px;color:var(--muted)">Nhập tọa độ <b>Vĩ độ (Lat)</b> và <b>Kinh độ (Lng)</b> của điểm tâm, hoặc các <b>điểm ranh giới</b> của lô, để hiển thị sơ đồ lô rừng.</div>') +
      '</div>' +
      '<div class="miniGisTT" style="flex:1 1 220px;min-width:0;font-size:12px;line-height:1.7;overflow-wrap:anywhere">' +
        '<div><b>Tọa độ tâm WGS84:</b><br>' + (coToaDo ? '<code>' + lat.toFixed(5) + ', ' + lng.toFixed(5) + '</code>' : '<i>Chưa có</i>') + '</div>' +
        (ve && ve.tamTrong === false ? '<div><span class="pill warn">Điểm tâm nằm ngoài ranh giới</span></div>' : '') +
        '<div style="margin-top:6px"><b>Diện tích khai báo:</b> ' + (coDt ? formatNumber(coDt, 2) + ' ha (' + fmt(dtM2) + ' m²)' : '—') + '</div>' +
        (rg ? '<div><b>Diện tích theo ranh giới:</b> ' + formatNumber(dtRg, 4) + ' ha' + (lechDt != null && Math.abs(lechDt) >= 5 ? ' <span class="pill warn">lệch ' + (lechDt > 0 ? '+' : '') + String(lechDt).replace('.', ',') + '% so với khai báo</span>' : '') + '</div>' +
          '<div><b>Chu vi theo ranh giới:</b> ' + fmt(cvRg) + ' m</div><div><b>Số điểm ranh giới:</b> ' + rg.length + '</div>'
        : '<div><b>Bán kính ước tính:</b> ' + (banKinhM ? '~' + banKinhM + ' m' : '—') + '</div>' +
        '<div><b>Chu vi ước tính:</b> ' + (chuViM ? '~' + chuViM + ' m' : '—') + '</div>') +
        (i.cuLy ? '<div><b>Cự ly vận chuyển:</b> ' + i.cuLy + ' km</div>' : '') +
      '</div>' +
    '</div>' +
  '</div>';
}

/* một lô thành dữ liệu cho HAKRanhGioi.feature */
function gisLoGeo(o, f) {
  const i = (f && f.info) || {};
  return {maRung: i.maRung, tenRung: i.tenRung, chuRung: (o && o.info && o.info.ten) || '', diaDiem: i.diaDiem, dienTich: typeof i.dienTich === 'number' ? i.dienTich : i.dienTichGps,
    lat: i.lat, lng: i.lng, ranhGioi: Array.isArray(i.ranhGioi) ? i.ranhGioi : null};
}
function gisTaiGeo(ds, ten) {
  const kq = HAKRanhGioi.geojson(ds), n = kq.geojson.features.length;
  if (!n) return note('Chưa có lô nào có tọa độ (điểm tâm hoặc ranh giới) để tạo GeoJSON.', 'warn');
  download(new Blob([HAKRanhGioi.chuoi(kq.geojson)], {type: 'application/geo+json;charset=utf-8'}), ten);
  note('Đã tạo ' + ten + ': ' + n + ' lô (' + kq.soDaGiac + ' theo ranh giới, ' + kq.soDiem + ' chỉ có điểm tâm)' + (kq.boQua.length ? '; bỏ qua ' + kq.boQua.length + ' lô chưa có tọa độ' + (kq.boQua.length <= 5 ? ' (' + kq.boQua.join(', ') + ')' : '') : '') + '.', kq.boQua.length ? 'warn' : 'ok');
}

document.addEventListener('click', e => {
  const el = e.target && e.target.closest && e.target.closest('[data-act=gisCopy]');
  if (!el || !el.dataset.url) return;
  const url = el.dataset.url;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => {
      note('Đã chép liên kết Google Maps: dán vào trình duyệt để xem ảnh vệ tinh.', 'ok');
    }).catch(() => {
      note('Không chép được, liên kết: ' + url, 'warn');
    });
  } else {
    note('Liên kết Google Maps: ' + url, 'ok');
  }
});
/* điền điểm tâm từ ranh giới đang nhập: đặt vào hai ô Vĩ độ, Kinh độ rồi lưu nháp như khi gõ tay */
function gisDienTam(form, thongBao) {
  const k = HAKRanhGioi.docVanBan(form.elements.ranhGioi ? form.elements.ranhGioi.value : ''), t = k.loi.length ? null : HAKRanhGioi.tam(k.diem);
  if (!t) { if (thongBao) note('Chưa điền được điểm tâm: cần ranh giới hợp lệ (ít nhất 3 điểm).', 'warn'); return false; }
  form.elements.lat.value = (+t.lat).toFixed(6); form.elements.lng.value = (+t.lng).toFixed(6);   // 3.9.29: luôn 6 chữ số thập phân
  form.elements.lat.dispatchEvent(new Event('change', {bubbles: true}));
  if (thongBao) note('Đã điền điểm tâm từ ranh giới (tâm hình học của lô): ' + t.lat + ', ' + t.lng + '.');
  return true;
}
document.addEventListener('click', e => {
  const el = e.target && e.target.closest && e.target.closest('[data-act=gisTam],[data-act=gisGeoLo],[data-act=gisGeoAll]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'gisTam') { if (kiemKhoa()) return; const form = document.getElementById('forestForm'); if (form) gisDienTam(form, true); return; }   // 3.9.26: lô đã chốt/dừng không điền được
  if (act === 'gisGeoLo') {
    const o = curOwner(), f = curForest(); if (!f) return;
    return gisTaiGeo([gisLoGeo(o, f)], 'GeoJSON_' + slug((f.info || {}).maRung || (f.info || {}).tenRung || 'lo') + '.geojson');
  }
  const ds = []; Object.values(db.rs || {}).forEach(o => forestList(o).forEach(f => ds.push(gisLoGeo(o, f))));
  gisTaiGeo(ds, 'GeoJSON_tat_ca_lo_' + new Date().toISOString().slice(0, 10) + '.geojson');
});
/* gõ ranh giới hoặc điểm tâm: ghi chú số điểm, diện tích và sơ đồ cập nhật ngay, chưa cần lưu */
let gisHen = null;
function gisCapNhat(form) {
  const f = curForest(); if (!f || !form || !form.isConnected) return;
  const info = Object.assign({}, fInfo(f), readForest(form));
  const n = document.getElementById('rgNote'); if (n && form.elements.ranhGioi) { const t = form.elements.ranhGioi.value.trim(); n.innerHTML = rgNoteHtml(t ? HAKRanhGioi.docVanBan(t) : {diem: [], loi: [], canhBao: []}); }
  const box = document.getElementById('miniGisBox'); if (box) box.outerHTML = miniGisHtml(info);
}
document.addEventListener('input', e => {
  const t = e.target; if (!t || !t.form || t.form.id !== 'forestForm' || !['ranhGioi', 'lat', 'lng'].includes(t.name)) return;
  clearTimeout(gisHen); gisHen = setTimeout(() => gisCapNhat(t.form), 250);
});
/* dán ranh giới khi hai ô điểm tâm còn trống: tự điền điểm tâm là tâm hình học của lô (người dùng sửa lại được) */
document.addEventListener('change', e => {
  const t = e.target; if (!t || !t.form || t.form.id !== 'forestForm' || !['ranhGioi', 'lat', 'lng'].includes(t.name)) return;
  clearTimeout(gisHen);
  const fm = t.form.isConnected ? t.form : document.getElementById('forestForm'); if (!fm) return;
  const dien = t.name === 'ranhGioi' && !trim(fm.elements.lat.value) && !trim(fm.elements.lng.value) && gisDienTam(fm, false);
  gisCapNhat(fm);
  const n = dien && document.getElementById('rgNote'); if (n) n.insertAdjacentHTML('beforeend', ' <span class="pill">đã điền điểm tâm từ ranh giới</span>');
});
