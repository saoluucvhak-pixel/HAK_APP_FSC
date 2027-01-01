/* Bản nháp (“Chưa lưu”) của nhân công, xe và phiếu cân trong MỘT lô rừng.
 * Mọi nguồn (nhập tay, Excel, bản tra cứu Google Sheets) chỉ thay đổi BẢN NHÁP; hồ sơ lô chỉ đổi khi người dùng bấm “Lưu dữ liệu vào lô”.
 *  - create(saved): bản nháp = bản sao danh sách đã lưu, mỗi dòng có _id ổn định để so sánh.
 *  - merge(...): gộp dòng nhập theo khóa nghiệp vụ (nhân công: CCCD hoặc họ tên; xe: biển số đã chuẩn hóa; phiếu: số phiếu). Dòng đã lưu mà file không có thì GIỮ NGUYÊN.
 *  - diff(...): trạng thái từng dòng so với bản đã lưu: new | changed | same | removed.
 *  - đổi biển số xe cập nhật các phiếu cân liên kết và không đổi số chuyến, khối lượng, tiền; xóa xe còn phiếu liên kết bị chặn và liệt kê các phiếu.
 *  - commit(...): danh sách mới + nhật ký đổi biển để ghi vào lô trong một giao dịch.
 * Hàm thuần, không đụng giao diện hay cơ sở dữ liệu. */
(function (root) {
  const BKS = () => (typeof require === 'function' ? require('./bks.js') : root.HAKBks);   // một quy tắc chuẩn hóa BKS (src/bks.js)
  const bienKey = v => BKS().khoa(v);
  const fold = v => String(v == null ? '' : v).trim().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ');
  const NL = () => (typeof require === 'function' ? require('./nhaplieu.js') : root.HAKNhapLieu);   // quy tắc CCCD duy nhất (src/nhaplieu.js): chỉ lấy chữ số, không thêm số 0 (CMND 9 số và CCCD 12 số không bao giờ cùng khóa)
  const cccd = v => NL().cccdSo(v);
  const KEY = {
    nc: r => cccd(r.cccd) || fold(r.ten),
    dx: r => bienKey(r.bienSo),
    pc: r => BKS().soPhieu(r.soPhieu)   // số phiếu chuẩn hóa như HAKBks.khoaPhieu (viết hoa, bỏ khoảng trắng): “PA 1” và “PA1” là một số phiếu
  };
  const KINDS = ['nc', 'dx', 'pc'];
  /* ngày sinh theo lịch (1/2/1990 và 01/02/1990 là một ngày); không đọc được thì để nguyên chữ đã chuẩn hóa */
  const ngaySinhKhoa = v => { const t = String(v == null ? '' : v).trim(); const m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(t); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : t.toLowerCase(); };
  const sig = r => JSON.stringify(Object.keys(r).filter(k => k[0] !== '_').sort().map(k => [k, r[k]]));
  const clone = x => JSON.parse(JSON.stringify(x));
  /* _id nội bộ: duy nhất trong TOÀN BỘ lô (nhân công, xe, phiếu cân; bản đã lưu lẫn bản nháp, kể cả dòng chờ xóa có thể hoàn tác).
   * Chuẩn hóa dữ liệu cũ khi tạo bản nháp: giữ _id hợp lệ đầu tiên, dòng thiếu hoặc trùng _id được cấp _id mới; không đổi nội dung, thứ tự hay liên kết xe–phiếu. */
  const usedIds = st => { const u = new Set(); KINDS.forEach(k => { (st.base[k] || []).forEach(r => r._id && u.add(r._id)); (st.cur[k] || []).forEach(r => r._id && u.add(r._id)); }); return u; };
  function newId(st) { const u = usedIds(st); let id; do { id = 'n' + (++st.seq); } while (u.has(id)); return id; }
  function create(saved) {
    const st = {seq: 0, base: {}, cur: {}, src: {}, pending: [], report: {}}, seen = new Set(), todo = [];
    KINDS.forEach(k => { st.base[k] = (saved && saved[k] || []).map(r => { const c = clone(r); if (typeof c._id === 'string' && c._id && !seen.has(c._id)) seen.add(c._id); else todo.push(c); return c; }); });
    st.cur = {}; KINDS.forEach(k => { st.base[k].forEach(r => { if (todo.includes(r)) delete r._id; }); });
    KINDS.forEach(k => { st.cur[k] = clone(st.base[k]); st.src[k] = ''; });   // tạm: để newId thấy các _id đang dùng
    KINDS.forEach(k => st.base[k].forEach((r, i) => { if (!r._id) { r._id = newId(st); st.cur[k][i]._id = r._id; } }));
    return st;
  }
  /* kiểm tra trước khi ghi: _id thiếu hoặc trùng trong danh sách sẽ ghi (nháp). Trả về nhóm và các dòng bị ảnh hưởng. */
  const GROUP = {nc: 'nhân công', dx: 'xe', pc: 'phiếu cân'};
  function idConflicts(st) {
    const at = new Map(), out = [];
    KINDS.forEach(k => st.cur[k].forEach((r, i) => { const id = r._id; if (!id) { out.push({kind: k, group: GROUP[k], id: '', rows: [rowLabel(k, r, i)]}); return; } if (!at.has(id)) at.set(id, []); at.get(id).push({k, r, i}); }));
    at.forEach((l, id) => { if (l.length > 1) { const g = [...new Set(l.map(x => GROUP[x.k]))]; out.push({kind: l[0].k, group: g.join(' / '), id, rows: l.map(x => (g.length > 1 ? GROUP[x.k] + ' ' : '') + rowLabel(x.k, x.r, x.i))}); } });
    return out;
  }
  const rowLabel = (k, r, i) => 'dòng ' + (r._row || i + 1) + ' (' + (k === 'pc' ? 'phiếu ' + (r.soPhieu || '?') : k === 'dx' ? 'xe ' + (r.bienSo || '?') : (r.ten || r.cccd || '?')) + ')';
  /* số dòng hiển thị: dòng mới nhận số lớn hơn mọi dòng hiện có (thông báo lỗi “Dòng n” không nhầm giữa các nguồn); số dòng của file nhập được giữ ở _srcRow */
  const nextRow = list => list.reduce((m, r) => Math.max(m, +r._row || 0), 1) + 1;
  /* ===== Quy tắc gộp chung cho Excel và Google Sheets (nhân công, xe, phiếu cân) =====
   * - Ô nguồn trống hoặc cột vắng mặt: GIỮ giá trị hiện có. Không bao giờ xóa trường qua nhập file; muốn xóa thì sửa tay (hộp thoại Sửa).
   * - Giá trị 0 là giá trị thật nếu trường cho phép (cân lần 1/2, kg); trường bắt buộc > 0 (tấn) hoặc tiền thì 0 là sai.
   * - Giá trị sai định dạng: KHÔNG áp dụng, giữ giá trị hiện có và báo lỗi theo dòng, cột (vào giaLoi của dòng; chặn lưu cho đến khi sửa).
   * - Trường người dùng đã sửa tay trong bản nháp (_tay) không bị file ghi đè.
   * - Phiếu cân cùng số phiếu nhưng khác ngày, biển số, nơi cân hoặc khối lượng: “Cần đối chiếu” (st.pending), chưa áp dụng gì. */
  const isBlank = v => v === '' || v == null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);
  const LABEL = {
    pc: {ngay: 'Ngày cân', ngay2: 'Ngày cân 2', gioCan1: 'Giờ cân 1', gioCan2: 'Giờ cân 2', bienSo: 'Biển số', soPhieu: 'Số phiếu', can1: 'Cân lần 1 (kg)', can2: 'Cân lần 2 (kg)', klKg: 'Khối lượng (kg)', kl: 'Khối lượng (tấn)', khachHang: 'Khách hàng', diaChi: 'Địa chỉ rừng', nguonGoc: 'Nguồn gốc', soCT: 'Số chứng từ', trangThai: 'Trạng thái', donGia: 'Đơn giá', thanhTien: 'Thành tiền', noiGiao: 'Nơi giao', noiCan: 'Nơi cân', ghiChu: 'Ghi chú', maRung: 'Mã rừng', stt: 'STT'},
    dx: {bienSo: 'Biển số', chuXe: 'Chủ xe', ngaySinh: 'Ngày sinh', cccd: 'CCCD', ngayCap: 'Ngày cấp', noiCap: 'Nơi cấp', diaChi: 'Địa chỉ', loaiXe: 'Loại xe', nguoiKy: 'Người ký', taiXe: 'Tài xế', sdt: 'Điện thoại', maRung: 'Mã rừng', stt: 'STT'},
    nc: {ten: 'Họ tên', vaiTro: 'Chức vụ', danhXung: 'Danh xưng', ngaySinh: 'Ngày sinh', cccd: 'CCCD', ngayCap: 'Ngày cấp', noiCap: 'Nơi cấp', diaChi: 'Địa chỉ', chucDanh: 'Vị trí', doi: 'Đội', maRung: 'Mã rừng', stt: 'STT'}
  };
  const labelOf = (kind, f) => (LABEL[kind] && LABEL[kind][f]) || f;
  /* giá trị không hợp lệ theo quy tắc của trường: 'x' là dấu bộ đọc đặt cho số sai; khối lượng tấn phải > 0; cân/kg không âm */
  function invalid(kind, f, v) {
    if (kind === 'pc' && v === 'x' && (f === 'kl' || f === 'can1' || f === 'can2' || f === 'klKg')) return true;   // 'x' là dấu bộ đọc đặt cho số sai (chỉ các trường số)
    if (kind === 'pc') { if (f === 'kl') return typeof v === 'number' && !(v > 0); if (f === 'can1' || f === 'can2' || f === 'klKg') return typeof v === 'number' && v < 0; }
    return false;
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SKIP = {_id: 1, _row: 1, _srcRow: 1, _tay: 1, _ngay2Suy: 1};
  /* trường nhận diện chuyến cân: khác nhau ở một trong các trường này (bên nhập có giá trị) nghĩa là chưa chắc cùng một chuyến */
  const IDENT = [['ngay', 'Ngày cân'], ['bienSo', 'Biển số'], ['noiCan', 'Nơi cân'], ['kl', 'Khối lượng (tấn)']];
  const identEq = (f, a, b) => f === 'bienSo' ? bienKey(a) === bienKey(b) : f === 'noiCan' ? fold(a) === fold(b) : f === 'kl' ? Math.round((+a || 0) * 1000) === Math.round((+b || 0) * 1000) : String(a == null ? '' : a).trim() === String(b == null ? '' : b).trim();
  const identDiffs = (old, inc) => IDENT.filter(([f]) => !isBlank(inc[f]) && !invalid('pc', f, inc[f]) && !isBlank(old[f]) && !identEq(f, old[f], inc[f])).map(([f, label]) => ({f, label, cu: old[f], moi: inc[f]}));
  /* áp dụng dòng nhập lên dòng đang có theo quy tắc trên; trả về danh sách thay đổi từng trường */
  function applyInto(kind, old, inc, opt) {
    const next = clone(old), fields = [], errs = [], tay = old._tay || [];
    // ngày cân 2 do phần mềm suy ra từ nguồn (opt.suy) không được ghi đè ngày cân 2 NHẬP THẬT đã có (khác số suy ra của chính phiếu cũ)
    const khongGhiNgay2 = kind === 'pc' && opt.suy && opt.suyFn && !isBlank(old.ngay2) && old.ngay2 !== opt.suyFn(old.ngay, old.gioCan1, old.gioCan2);
    Object.keys(inc).forEach(f => {
      if (SKIP[f] || f === 'giaLoi') return;
      if (khongGhiNgay2 && f === 'ngay2') return;
      const v = inc[f];
      if (f[0] === '_') { if (!isBlank(v)) next[f] = clone(v); return; }
      if (invalid(kind, f, v)) { errs.push({f, label: labelOf(kind, f), v}); fields.push({f, label: labelOf(kind, f), cu: old[f], moi: v === 'x' ? '(không hợp lệ)' : v, act: 'loi'}); return; }
      if (isBlank(v)) { if (!isBlank(old[f])) fields.push({f, label: labelOf(kind, f), cu: old[f], moi: '', act: 'giu-trong'}); return; }
      if (same(old[f], v)) return;
      if (tay.includes(f)) { fields.push({f, label: labelOf(kind, f), cu: old[f], moi: v, act: 'giu-tay'}); return; }
      next[f] = clone(v); fields.push({f, label: labelOf(kind, f), cu: old[f], moi: v, act: 'doi'});
    });
    const src = inc._srcRow != null ? inc._srcRow : inc._row;
    const msgs = (inc.giaLoi || []).concat(errs.map(e => labelOf(kind, e.f) + ' không hợp lệ (' + (typeof e.v === 'number' ? e.v : 'sai định dạng') + '): giữ giá trị đang có')).map(m => (opt.source && src != null ? 'Dòng ' + src + ' của file: ' : '') + m);
    if (msgs.length) next.giaLoi = msgs; else if (old.giaLoi && old.giaLoi.length) next.giaLoi = [];
    return {next, fields};
  }
  const HINT_NHAP = {nc: ['doi'], pc: ['doi'], dx: ['doiXe']};
  /* bí danh số phiếu (soCu): dòng nhập mang số CŨ của một chuyến đã đổi số thì ghép về chính chuyến đó (cùng ngày; không so được ngày thì coi là cùng) */
  const dayKey = n => BKS().khoaPhieu({soPhieu: 'x', ngay: n});
  const aliasKhop = (x, r) => { const k = BKS().soPhieu(r.soPhieu); return !!k && (x.soCu || []).some(c => c && BKS().soPhieu(c.so) === k && (() => { const a = dayKey(c.ngay || x.ngay), b = dayKey(r.ngay); return !a || !b || a === b; })()); };
  function merge(st, kind, rows, opt) {
    opt = opt || {}; const list = st.cur[kind], key = KEY[kind], rep = {add: 0, upd: 0, same: 0, kept: 0, ids: [], dupInFile: [], changes: [], pending: 0, errors: 0};
    const seenInFile = new Map(), touched = new Set(), addedHere = new Set(); st.pending = st.pending || [];
    rows.forEach(r0 => {
      const r = clone(r0), k = key(r), suy = !!r._ngay2Suy; delete r._ngay2Suy; if (opt.source) r._nguon = opt.source;
      const kp = kind === 'pc' ? BKS().khoaPhieu(r) : '', fileKey = kp || k;
      if (fileKey) {
        if (seenInFile.has(fileKey)) rep.dupInFile.push(k);
        seenInFile.set(fileKey, (seenInFile.get(fileKey) || 0) + 1);
      }
      const dup2 = fileKey && seenInFile.get(fileKey) > 1;
      /* nhân công CHƯA có CCCD chỉ ghép được theo họ tên: hai người trùng tên mà ngày sinh khác nhau là hai người, không ghi đè lên nhau */
      const khacNguoi = x => kind === 'nc' && !cccd(r.cccd) && !cccd(x.cccd) && ngaySinhKhoa(x.ngaySinh) && ngaySinhKhoa(r.ngaySinh) && ngaySinhKhoa(x.ngaySinh) !== ngaySinhKhoa(r.ngaySinh);
      let matches = opt.plateTargets ? [list.find(x => x._id === r._id)]
        : k && !dup2 ? list.filter(x => (key(x) === k || (kind === 'pc' && aliasKhop(x, r))) && !khacNguoi(x)) : [];
      const dungNgay = kp ? matches.filter(x => BKS().khoaTatCa(x).includes(kp)) : [];
      if (dungNgay.length) matches = dungNgay;
      else if (kp) matches = matches.filter(x => !addedHere.has(x._id) || !BKS().khoaPhieu(x));
      const soAlias = x => kind === 'pc' && key(x) !== k;   // khớp theo số cũ: số hiện hành của dòng đã lưu được giữ, dòng nhập không đổi số phiếu
      const addNew = () => { r._id = newId(st); r._srcRow = r._row; r._row = nextRow(list); list.push(r); addedHere.add(r._id); rep.add++; rep.ids.push(r._id); };
      if (!matches.length) return addNew();
      let target = null;
      if (kind === 'pc' && !opt.plateTargets) {
        const equal = matches.filter(m => !identDiffs(m, r).length);
        if (equal.length === 1 && (matches.length === 1 || (kp && !dungNgay.length))) target = equal[0];
        else {   // chưa đủ căn cứ là cùng chuyến: để chờ đối chiếu, không đổi gì
          const diffs = identDiffs(matches[0], r), sig0 = sig(r);
          if (!st.pending.some(p => p.kind === kind && p.key === k && p.sig === sig0)) st.pending.push({pid: 'q' + (++st.seq) + '_' + st.pending.length, kind, key: k, source: opt.source || '', incoming: r, sig: sig0, suy, candidates: matches.map(m => m._id), diffs});
          rep.pending++; return;
        }
      } else target = matches.find(m => !identDiffs(m, r).length) || matches[0];
      touched.add(target._id); if (soAlias(target)) delete r.soPhieu;
      /* chữ ở cột Đội (nhân công, phiếu cân) và Đội xe (xe) chỉ là GỢI Ý lúc nhập: sau khi dòng đã có đội, chữ này được bỏ (SQLite v6). Dòng đã có thì không đổi đội theo chữ,
       * nên nạp lại cùng file không được tính là “cập nhật”; dòng cũ còn giữ chữ (chưa thuộc đội, đang báo lỗi) vẫn được cập nhật. */
      (HINT_NHAP[kind] || []).forEach(h => { if (target[h] === undefined) delete r[h]; });
      const {next, fields} = applyInto(kind, target, r, Object.assign({}, opt, {suy, suyFn: opt.suyNgay2}));
      // trường tạo nên khóa chỉ khác cách viết (hoa/thường, dấu chấm, số 0 đầu) thì giữ cách viết đã lưu: không coi là thay đổi
      const kf = kind === 'pc' ? 'soPhieu' : kind === 'dx' ? 'bienSo' : (cccd(r.cccd) ? 'cccd' : 'ten'); if (target[kf] !== undefined && target[kf] !== '') next[kf] = target[kf];
      if (kind === 'pc' && bienKey(target.bienSo) !== bienKey(next.bienSo) && next.bienSo) next._plateSrc = opt.plateSource || opt.source || 'Nhập';
      if (next.canDm) {   // nguồn nhập mang số cân thật, hoặc đổi sang xe khác: bỏ dấu “theo danh mục” (xe khác mà không kèm số cân thì về số cân gốc)
        if (next.can2 !== next.canDm.klXe) delete next.canDm; else if (bienKey(target.bienSo) !== bienKey(next.bienSo)) datCan(next, {can1: next.canDm.goc.can1, can2: next.canDm.goc.can2});
      }
      next._id = target._id; if (target._row != null) next._row = target._row;
      const errCount = fields.filter(f => f.act === 'loi').length; rep.errors += errCount;
      if (fields.length) rep.changes.push({id: target._id, key: k, source: opt.source || '', fields});
      if (sig(next) === sig(target)) { rep.same++; return; }
      list[list.findIndex(x => x._id === target._id)] = next; rep.upd++; rep.ids.push(next._id);
    });
    rep.kept = list.filter(x => !touched.has(x._id) && !rep.ids.includes(x._id) && st.base[kind].some(b => b._id === x._id)).length;
    st.src[kind] = opt.source || st.src[kind]; if (opt.suyNgay2) st.suyNgay2 = opt.suyNgay2;
    st.report = st.report || {}; st.report[kind] = rep;
    return rep;
  }
  /* Sheets đã đối chiếu số phiếu và ngày cân. Chỉ đổi biển đúng bản ghi; phiếu cũ thiếu ID dùng khóa số + ngày nếu khớp duy nhất. */
  function mergePlates(st, rows, {skipUnresolved = false} = {}) {
    const byKey = new Map(), requested = new Map(), rejected = [], targets = [];
    for (const p of st.cur.pc) {
      const kp = BKS().khoaPhieu(p);
      if (!kp) continue;
      if (!byKey.has(kp)) byKey.set(kp, []);
      byKey.get(kp).push(p);
    }
    for (const r of rows) {
      const kp = BKS().khoaPhieu(r);
      requested.set(kp, (requested.get(kp) || 0) + 1);
    }
    for (const r of rows) {
      const kp = BKS().khoaPhieu(r), matches = byKey.get(kp) || [];
      if (matches.length !== 1 || (r.targetId && matches[0]._id !== r.targetId) || requested.get(kp) > 1) {
        const reason = 'Không xác định được đúng phiếu ' + r.soPhieu + ' ngày ' + r.ngay + ' để đổi biển số. Cần đối chiếu lại.';
        if (!skipUnresolved) throw new Error(reason);
        rejected.push(reason);
        continue;
      }
      targets.push({_id: matches[0]._id, soPhieu: matches[0].soPhieu, bienSo: r.bienSo, _src: r._src});
    }
    const result = merge(st, 'pc', targets, {source: 'Google Sheets (đổi biển số)', plateSource: 'Google Sheets', plateTargets: true});
    return {...result, rejected};
  }
  /* các dòng nhập đang chờ đối chiếu */
  const pendingOf = (st, kind) => (st.pending || []).filter(p => !kind || p.kind === kind);
  /* xử lý một dòng chờ đối chiếu: keep (giữ bản hiện có), drop (bỏ dòng nguồn), update (cùng chuyến → cập nhật, opt.targetId nếu nhiều ứng viên), other (chuyến khác: bắt buộc số phiếu mới chưa dùng) */
  function resolve(st, pid, action, opt) {
    opt = opt || {}; const i = (st.pending || []).findIndex(p => p.pid === pid); if (i < 0) return {ok: false, error: 'Không còn dòng chờ đối chiếu này.'};
    const p = st.pending[i], list = st.cur[p.kind];
    if (action === 'keep' || action === 'drop') { st.pending.splice(i, 1); return {ok: true}; }
    if (action === 'update') {
      const cands = p.candidates.filter(id => list.some(x => x._id === id)); const tid = opt.targetId || (cands.length === 1 ? cands[0] : null);
      if (!tid || !cands.includes(tid)) return {ok: false, error: cands.length > 1 ? 'Có nhiều bản ghi cùng số phiếu: chọn bản cần cập nhật.' : 'Bản ghi cần cập nhật không còn.'};
      const old = list.find(x => x._id === tid), {next} = applyInto(p.kind, old, p.incoming, {source: p.source, suy: p.suy, suyFn: st.suyNgay2}); next._id = tid; next._row = old._row;
      if (p.kind === 'pc' && old.soPhieu && KEY.pc(old) !== KEY.pc(p.incoming)) next.soPhieu = old.soPhieu;   // dòng nguồn mang số cũ (bí danh): giữ số hiện hành
      if (p.kind === 'pc' && bienKey(old.bienSo) !== bienKey(next.bienSo) && next.bienSo) next._plateSrc = p.source || 'Nhập';
      list[list.findIndex(x => x._id === tid)] = next; st.pending.splice(i, 1); return {ok: true, id: tid};
    }
    if (action === 'other') {
      /* chuyến khác: khóa phiếu = số phiếu + ngày. Cùng số phiếu nhưng KHÁC ngày là hợp lệ (giữ số phiếu của dòng nguồn); cùng số và cùng ngày (hoặc thiếu ngày) phải có số phiếu mới */
      const nhap = String(opt.soPhieu == null ? '' : opt.soPhieu).trim(), r = clone(p.incoming); if (nhap) r.soPhieu = nhap;
      const so = String(r.soPhieu == null ? '' : r.soPhieu).trim(); if (!so) return {ok: false, error: 'Chuyến khác phải có số phiếu riêng: nhập số phiếu mới.'};
      const kp = BKS().khoaPhieu(r), trung = kp ? x => BKS().khoaTatCa(x).includes(kp) : x => KEY.pc(x) === KEY.pc(r) || (x.soCu || []).some(c => c && BKS().soPhieu(c.so) === KEY.pc(r));
      if (list.some(trung) || (st.pending || []).some(q => q !== p && q.kind === p.kind && trung(q.incoming))) return {ok: false, error: 'Số phiếu ' + so + (kp ? ' cùng ngày ' + r.ngay : '') + ' đã có trong lô: nhập số phiếu khác' + (kp ? ' hoặc sửa ngày cân' : '') + '.'};
      r._id = newId(st); r._srcRow = r._row; r._row = nextRow(list); list.push(r); st.pending.splice(i, 1); return {ok: true, id: r._id};
    }
    return {ok: false, error: 'Lựa chọn không hợp lệ.'};
  }
  /* ĐỔI SỐ PHIẾU CÂN: cùng một chuyến, đổi số; giữ _id, id, _row, kl, bienSo, xeRowId, hdvcId. Số cũ ghi vào soCu (tối đa 20, mới nhất ở cuối).
   * meta = {lyDo, nguon:{loai:'tay'|'sheet', tab?, row?, set?}, at, nguoi?}; ctx = {loKhoa, phieuLoKhac:[{lo,p}], xacNhanLoKhac}.
   * Trả {ok, ma?, error?, canhBao?, entry?}; ma ∈ LO_KHOA | KHONG_CO | THIEU | KHONG_HOP_LE | KHONG_DOI | TRUNG | CAN_XAC_NHAN. Thất bại thì KHÔNG ghi gì. */
  /* chỉ giữ whitelist {loai, tab, row, set}: chuỗi ≤ 64 ký tự, row số nguyên; không đọc/sao chép thuộc tính khác nên đối tượng vòng tròn hay kiểu lạ không gây lỗi */
  function nguonSach(n) {
    if (!n || typeof n !== 'object' || Array.isArray(n)) return {loai: 'tay'};
    const o = {}, str = v => typeof v === 'string' ? v.slice(0, 64) : undefined;
    ['loai', 'tab', 'set'].forEach(f => { let v; try { v = str(n[f]); } catch (e) { v = undefined; } if (v !== undefined) o[f] = v; });
    let r; try { r = n.row; } catch (e) { r = undefined; } if (Number.isSafeInteger(r)) o.row = r;
    return o;
  }
  function doiSoPhieu(st, id, soMoi, meta, ctx) {
    meta = meta || {}; ctx = ctx || {};
    const loi = (ma, error, extra) => Object.assign({ok: false, ma, error}, extra || {});
    if (ctx.loKhoa) return loi('LO_KHOA', 'Lô đã chốt/dừng: mở khóa trước.');
    const i = st.cur.pc.findIndex(x => x._id === id); if (i < 0) return loi('KHONG_CO', 'Không tìm thấy phiếu cân.');
    /* soMoi và lyDo bắt buộc là chuỗi (không gọi toString của đối tượng lạ); lyDo cắt còn 500 ký tự; soMoi dài hơn 64 ký tự bị TỪ CHỐI (KHONG_HOP_LE), không cắt vì cắt sẽ đổi nghĩa số phiếu */
    if (typeof soMoi !== 'string') return loi('THIEU', 'Nhập số phiếu mới.'); if (typeof meta.lyDo !== 'string') return loi('THIEU', 'Nhập lý do đổi số (ít nhất 3 ký tự).');
    const d = st.cur.pc[i], moi = soMoi.trim(), lyDo = meta.lyDo.trim().slice(0, 500);
    if (!moi) return loi('THIEU', 'Nhập số phiếu mới.'); if (lyDo.length < 3) return loi('THIEU', 'Nhập lý do đổi số (ít nhất 3 ký tự).');
    if (moi.length > 64) return loi('KHONG_HOP_LE', 'Số phiếu mới quá dài (tối đa 64 ký tự).');
    const B = BKS(); if (B.soPhieu(moi) === B.soPhieu(d.soPhieu)) return loi('KHONG_DOI', 'Số phiếu mới trùng số hiện tại.');
    const khoaMoi = B.khoaPhieu({soPhieu: moi, ngay: d.ngay}), soMoiKey = B.soPhieu(moi);
    /* thiếu ngày thì so theo số phiếu */
    const khop = x => khoaMoi ? B.khoaTatCa(x).includes(khoaMoi) : (B.soPhieu(x.soPhieu) === soMoiKey || (x.soCu || []).some(c => c && B.soPhieu(c.so) === soMoiKey));
    if (st.cur.pc.some(x => x !== d && khop(x))) return loi('TRUNG', 'Số phiếu ' + moi + (khoaMoi ? ' cùng ngày ' + d.ngay : '') + ' đã có trong lô.');
    /* dòng đang chờ đối chiếu mang cùng khóa (số + ngày); thiếu ngày thì so theo số phiếu (thiết kế §3.5 bước 5) */
    if ((st.pending || []).some(q => q.kind === 'pc' && q.incoming && (khoaMoi ? B.khoaPhieu(q.incoming) === khoaMoi : B.soPhieu(q.incoming.soPhieu) === soMoiKey))) return loi('TRUNG', 'Số phiếu ' + moi + ' đang chờ đối chiếu: xử lý dòng đó trước.');
    const khac = (ctx.phieuLoKhac || []).filter(o => o && o.p && khop(o.p));
    if (khac.length && !ctx.xacNhanLoKhac) return loi('CAN_XAC_NHAN', 'Số phiếu ' + moi + ' cũng có ở lô khác: cần xác nhận.', {canhBao: khac.map(o => 'Số phiếu ' + moi + (khoaMoi ? ' ngày ' + d.ngay : '') + ' đã có ở lô ' + (o.lo || '?'))});
    const entry = {so: d.soPhieu}; if (d.ngay) entry.ngay = d.ngay; Object.assign(entry, {lyDo, nguon: nguonSach(meta.nguon), at: typeof meta.at === 'string' && meta.at ? meta.at.slice(0, 64) : new Date().toISOString()}); if (typeof meta.nguoi === 'string' && meta.nguoi) entry.nguoi = meta.nguoi.slice(0, 64);
    const next = clone(d); next.soCu = (d.soCu ? clone(d.soCu) : []).concat(entry).slice(-20); next.soPhieu = moi;
    next._tay = [...new Set((d._tay || []).concat('soPhieu'))]; st.cur.pc[i] = next;
    return {ok: true, entry: clone(entry)};
  }
  function addRow(st, kind, row) { const r = clone(row); r._id = newId(st); r._row = nextRow(st.cur[kind]); st.cur[kind].push(r); return r._id; }
  /* SỐ CÂN KHI PHIẾU ĐỔI BIỂN SỐ: giữ nguyên khối lượng hàng; cân lần 2 = khối lượng xe mới (nguon {kl, phieu?}: HAKXeDM.canCuaXe); cân lần 1 = hàng + cân lần 2.
   * Hai số này không phải số đọc của chuyến này nên phiếu mang dấu canDm {klXe, phieu? (lần cân làm nguồn; không có = theo danh mục), goc: {bienSo, can1, can2}}: bản in và bảng nhập kho ghi chú theo dấu đó, số cân gốc không mất.
   * Trả {can1, can2, canDm}; về lại biển số gốc, hoặc xe mới không có nguồn khối lượng, thì trả số cân gốc (canDm null). null: không có gì để đổi. */
  function canTheoXe(p, bien, nguon) {
    const kl = nguon ? nguon.kl : null;
    const goc = p.canDm ? p.canDm.goc : {bienSo: p.bienSo || '', can1: p.can1 == null ? null : p.can1, can2: p.can2 == null ? null : p.can2}, duong = v => typeof v === 'number' && v > 0;
    const hang = duong(p.klKg) ? p.klKg : duong(p.can1) && duong(p.can2) && p.can1 > p.can2 ? p.can1 - p.can2 : duong(p.kl) ? Math.round(p.kl * 1000) : 0;
    if (!duong(kl) || !hang || bienKey(bien) === bienKey(goc.bienSo)) return p.canDm ? {can1: goc.can1, can2: goc.can2, canDm: null} : null;
    return {can1: hang + kl, can2: kl, canDm: Object.assign({klXe: kl}, nguon.phieu ? {phieu: clone(nguon.phieu)} : {}, {goc: clone(goc)})};
  }
  const datCan = (p, t) => { p.can1 = t.can1; p.can2 = t.can2; if (t.canDm) p.canDm = t.canDm; else delete p.canDm; };
  /* klXe(biển số, phiếu) → nguồn khối lượng xe hoặc null; không truyền thì đổi biển số không đụng tới số cân */
  function updateRow(st, kind, id, row, klXe) {
    const i = st.cur[kind].findIndex(x => x._id === id); if (i < 0) return {ok: false, error: 'Không tìm thấy dòng.'};
    const old = st.cur[kind][i], next = Object.assign({}, clone(row), {_id: id}); if (old._row != null && next._row == null) next._row = old._row;
    if (old.doiId !== undefined && next.doiId === undefined) next.doiId = old.doiId;   // nhân công: sửa một người không làm người đó rời đội (cấu trúc 2.0)
    if (old.soCu !== undefined && next.soCu === undefined) next.soCu = clone(old.soCu);   // sửa một ô khác của phiếu đã đổi số không làm mất vết đổi số (biểu mẫu không mang soCu)
    if (kind === 'pc') {
      if (old.canDm && next.canDm === undefined) next.canDm = clone(old.canDm);
      const t = klXe && bienKey(old.bienSo) !== bienKey(next.bienSo) ? canTheoXe(Object.assign({}, old, {klKg: next.klKg, kl: next.kl}), next.bienSo, klXe(next.bienSo, next)) : null;
      if (t && (next.can2 === t.can2 || (same(next.can1, old.can1) && same(next.can2, old.can2)))) datCan(next, t);
      else if (next.canDm && next.can2 !== next.canDm.klXe) delete next.canDm;   // người dùng gõ số cân khác: số nhập tay, không còn là số theo danh mục
    }
    const tay = new Set(old._tay || []); Object.keys(next).forEach(f => { if (f[0] !== '_' && f !== 'giaLoi' && f !== 'canDm' && !same(old[f], next[f])) tay.add(f); }); if (tay.size) next._tay = [...tay];   // trường sửa tay: nhập file sau đó không ghi đè
    if (kind === 'dx' && bienKey(old.bienSo) !== bienKey(next.bienSo)) {   // đổi biển số xe: các phiếu cân liên kết đổi theo, số chuyến và khối lượng không đổi
      const linked = linkedPc(st, old.bienSo); linked.forEach(p => { p.bienSo = next.bienSo; p._plateSrc = 'Sửa biển số xe'; });
      if (klXe) linked.forEach(p => { const t = canTheoXe(Object.assign({}, p, {bienSo: old.bienSo}), next.bienSo, klXe(next.bienSo, p)); if (t) { datCan(p, t); p._tay = [...new Set((p._tay || []).concat('can1', 'can2'))]; } });
      next._renamedFrom = old._renamedFrom || old.bienSo; st.cur.dx[i] = next; return {ok: true, linked: linked.map(p => p.soPhieu)};
    }
    if (kind === 'pc' && bienKey(old.bienSo) !== bienKey(next.bienSo)) next._plateSrc = 'Sửa tay';
    /* Q9 mặc định: đổi số phiếu của dòng ĐÃ LƯU qua sửa tay vẫn để lại vết soCu (đường chính là doiSoPhieu); dòng mới chưa lưu sửa tự do */
    if (kind === 'pc' && old.soPhieu && KEY.pc(old) !== KEY.pc(next) && st.base.pc.some(b => b._id === id)) {
      const e = {so: old.soPhieu}; if (old.ngay) e.ngay = old.ngay; Object.assign(e, {lyDo: 'Sửa tay (không có lý do)', nguon: {loai: 'tay'}, at: new Date().toISOString()});
      next.soCu = (next.soCu || old.soCu || []).concat(e).slice(-20);
    }
    st.cur[kind][i] = next; return {ok: true, linked: []};
  }
  /* các phiếu cân (bản nháp) đang dùng biển số này */
  function linkedPc(st, bienSo) { const k = bienKey(bienSo); return k ? st.cur.pc.filter(p => bienKey(p.bienSo) === k) : []; }
  /* gỡ một dòng khỏi bản nháp. Xe còn phiếu liên kết thì chặn và liệt kê phiếu: phải xử lý phiếu trước. */
  function removeRow(st, kind, id) {
    const i = st.cur[kind].findIndex(x => x._id === id); if (i < 0) return {ok: false, error: 'Không tìm thấy dòng.', linked: []};
    if (kind === 'dx') { const l = linkedPc(st, st.cur.dx[i].bienSo); if (l.length) return {ok: false, error: 'Xe ' + st.cur.dx[i].bienSo + ' còn ' + l.length + ' phiếu cân liên kết: xử lý các phiếu này trước.', linked: l.map(p => p.soPhieu)}; }
    st.cur[kind].splice(i, 1); return {ok: true, linked: []};
  }
  /* hoàn tác một dòng đã bị gỡ (chỉ với dòng đã lưu) */
  function restoreRow(st, kind, id) { const b = st.base[kind].find(x => x._id === id); if (!b || st.cur[kind].some(x => x._id === id)) return false; st.cur[kind].push(clone(b)); return true; }
  function diff(st, kind) {
    const baseById = new Map(st.base[kind].map(r => [r._id, r])), rows = st.cur[kind].map(r => { const b = baseById.get(r._id); return {row: r, status: !b ? 'new' : sig(b) === sig(r) ? 'same' : 'changed', old: b || null}; });
    const curIds = new Set(st.cur[kind].map(r => r._id)); st.base[kind].filter(b => !curIds.has(b._id)).forEach(b => rows.push({row: b, status: 'removed', old: b}));
    return rows;
  }
  const counts = (st, kind) => diff(st, kind).reduce((a, d) => { a[d.status]++; return a; }, {new: 0, changed: 0, same: 0, removed: 0});
  const dirty = (st, kind) => !st ? false : (kind ? KINDS.filter(k => k === kind) : KINDS).some(k => { const c = counts(st, k); return c.new + c.changed + c.removed > 0 || pendingOf(st, k).length > 0; });
  const dirtyKinds = st => st ? KINDS.filter(k => dirty(st, k)) : [];
  /* danh sách để ghi vào lô + nhật ký đổi biển số (phiếu đã lưu mà biển số đổi so với bản đã lưu) */
  function commit(st, fixPc) {
    const out = {}, bienLog = [], at = new Date().toISOString(), baseById = new Map(st.base.pc.map(r => [r._id, r]));
    KINDS.forEach(k => { out[k] = st.cur[k].map(r => { const c = clone(r); if (k === 'pc' && fixPc) fixPc(c); delete c._plateSrc; delete c._renamedFrom; delete c._nguon; delete c._tay; return c; }); });
    st.cur.pc.forEach(r => { const b = baseById.get(r._id); if (b && bienKey(b.bienSo) !== bienKey(r.bienSo)) bienLog.push(Object.assign({soPhieu: r.soPhieu, ngay: r.ngay, kl: typeof r.kl === 'number' ? r.kl : 0, cu: b.bienSo || '', moi: r.bienSo, at, nguon: r._plateSrc || 'Sửa tay'}, same(b.can1, r.can1) && same(b.can2, r.can2) ? {} : {can: {cu1: b.can1, cu2: b.can2, moi1: r.can1, moi2: r.can2, theo: r.canDm ? (r.canDm.phieu ? clone(r.canDm.phieu) : 'danhmuc') : ''}})); });
    /* nhật ký đổi số: mục soCu của dòng ĐÃ LƯU mà bản đã lưu chưa có (so theo so + at, nên vẫn đúng khi soCu bị cắt ở 20 mục) */
    const soLog = [], eKey = e => (e && e.so) + '|' + (e && e.at);
    st.cur.pc.forEach(r => { const b = baseById.get(r._id); if (!b || !(r.soCu || []).length) return; const had = new Set((b.soCu || []).map(eKey));
      r.soCu.forEach((e, j) => { if (had.has(eKey(e))) return; const m = {pid: r.id || r._id, soCu: e.so, soMoi: j + 1 < r.soCu.length ? r.soCu[j + 1].so : r.soPhieu, ngay: e.ngay, kl: typeof r.kl === 'number' ? r.kl : 0, lyDo: e.lyDo, nguon: clone(e.nguon || {}), at: e.at}; if (e.nguoi) m.nguoi = e.nguoi; soLog.push(m); }); });
    return {lists: out, bienLog, soLog};
  }
  const api = {KEY, KINDS, create, merge, mergePlates, doiSoPhieu, addRow, updateRow, canTheoXe, removeRow, restoreRow, linkedPc, diff, counts, dirty, dirtyKinds, commit, sig, bienKey, idConflicts, pendingOf, resolve, isBlank, labelOf};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HAKStage = api;
})(typeof window !== 'undefined' ? window : globalThis);
