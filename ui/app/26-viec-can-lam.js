/* ========== Việc cần làm trên màn Tổng quan (bản 2.2; src/vieccanlam.js) ==========
 * Gom việc của mọi lô: phiếu cân chưa gán đội (chặn), giấy tờ xe sắp hết hạn (cảnh báo), mẫu nợ in hoặc chưa ký, lô lâu không có phiếu mới, lô chưa chốt (nhắc). Mỗi dòng bấm để đến đúng tab của lô. */
const VCL_TOI_DA = 12, VCL = {het: false, muc: ''};   // 3.9.14: trạng thái hiển thị trong phiên (không lưu)
function viecCanLamBox(recs) {
  let ds = []; const td = {};
  (recs || []).forEach(r => { td[r.fid] = {noIn: r.noIn || 0, chuaKy: r.chuaKy || 0, trangThai: r.trangThai || ''}; });
  try { ds = HAKViecCanLam.viecCanLam(Object.assign({}, db, dmCu()), {homNay: new Date(), tienDo: td}); } catch (e) { ds = []; }
  const NH = {chan: ['pill err', 'Chặn'], canh: ['pill warn', 'Cảnh báo'], nhac: ['pill', 'Nhắc việc']}, dem = m => ds.filter(x => x.muc === m).length;
  if (!ds.length) return '<div class="card" id="vclBox" style="margin-bottom:10px"><h3 style="margin-top:0">Việc cần làm</h3><p class="mut" style="margin:0">Không có việc nào cần xử lý ngay.</p></div>';
  /* 3.9.14: lọc theo mức (bấm số chặn / cảnh báo / nhắc việc) và “Xem tất cả” thay cho dòng “… và N việc khác” */
  const loc = VCL.muc && dem(VCL.muc) ? VCL.muc : '', ds2 = loc ? ds.filter(x => x.muc === loc) : ds, hien = VCL.het ? ds2 : ds2.slice(0, VCL_TOI_DA);
  const nutLoc = (m, nhan) => '<button type="button" class="btn ghost sm" data-act="vclLoc" data-muc="' + m + '"' + (loc === m ? ' aria-pressed="true" style="font-weight:700"' : ' aria-pressed="false"') + '>' + dem(m) + ' ' + nhan + '</button>';
  return '<div class="card" id="vclBox" style="margin-bottom:10px"><h3 style="margin-top:0">Việc cần làm <span class="mut" style="font-weight:400">· ' + dem('chan') + ' chặn · ' + dem('canh') + ' cảnh báo · ' + dem('nhac') + ' nhắc việc</span></h3>' +
    '<div class="row" id="vclLocBar" style="gap:6px;margin:-4px 0 8px"><span class="mut">Lọc:</span>' + nutLoc('chan', 'chặn') + nutLoc('canh', 'cảnh báo') + nutLoc('nhac', 'nhắc việc') +
    (loc ? '<button type="button" class="btn ghost sm" data-act="vclLoc" data-muc="">Bỏ lọc</button>' : '') + '</div>' +
    '<div class="dlist">' + hien.map(x => '<button class="drow" data-act="vclMo" data-vcl="' + esc(x.oid + '|' + x.fid + '|' + x.ftab) + '"><span><span class="' + NH[x.muc][0] + '">' + NH[x.muc][1] + '</span> <b>' + esc(x.ma) + '</b> <span class="mut">· ' + esc(x.text) +
    '</span></span><span>›</span></button>').join('') + '</div>' +
    (ds2.length > VCL_TOI_DA ? '<p style="margin:6px 0 0"><button type="button" class="btn ghost sm" data-act="vclHet">' + (VCL.het ? 'Thu gọn' : 'Xem tất cả (' + ds2.length + ' việc)') + '</button></p>' : '') + '</div>';
}
