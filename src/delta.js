/* Lưu theo phần thay đổi (delta) giữa giao diện và SQLite.
 * Giao diện giữ trạng thái đầy đủ `db`; trước đây mỗi lần lưu gửi TOÀN BỘ db qua IPC và tiến trình chính tuần tự hóa + băm lại mọi dòng.
 * Nay giao diện giữ ẢNH CHỤP chuỗi JSON từng chủ rừng / lô rừng của lần lưu thành công gần nhất (ứng với phiên bản `rev` của cơ sở dữ liệu)
 * và chỉ gửi các dòng thêm / sửa / xóa. Chuỗi JSON tạo GIỐNG HỆT Store.explode (src/store.js) nên mã băm hai cách lưu khớp nhau.
 *  - snapshot(db): {owners: Map id→json, forests: Map id→{owner, json}, dup: bool, counts}
 *  - diff(prev, next): {upO: {id: json}, upF: {id: {owner, json}}, delO: [id], delF: [id]}
 *  - side(db): phần ngoài hồ sơ (danh mục công ty, các khóa meta).
 *  - B6: ảnh chụp có thêm `side`: Map khóa → JSON của từng mục ngoài hồ sơ — 'm:<khóa meta>', 'c:<id công ty>', và danh mục (DM_BANG) THEO DÒNG:
 *    'd:<danh mục>' = '#<số dòng>', 'd:<danh mục>:<thứ tự>' = JSON một dòng. diffSide(prev, next) = {set: {khóa: json}, del: [khóa]}: lưu theo phần thay đổi
 *    chỉ gửi các dòng danh mục đã đổi (Store.saveDelta ghi bảng danh_muc theo dòng).
 * Ảnh chụp chỉ hợp lệ khi `rev` còn khớp; mọi chỗ ghi khác (khôi phục, khôi phục lô, đổi thư mục dữ liệu) đổi `rev` → giao diện lưu toàn bộ có kiểm phiên bản;
 * phiên bản lệch cả khi lưu toàn bộ (ghi từ nơi giao diện không biết) thì đọc lại và đối chiếu ba phía (doiChieu), không đè bản mới hơn. */
(function (root) {
  'use strict';
  const ownerJson = (id, o) => { const {forests: _f, ...rest} = o; rest.id = rest.id || id; return [rest.id, JSON.stringify(rest)]; };
  const forestJson = (fid, f) => [f.id || fid, JSON.stringify(f)];

  const DM_BANG = ['dmLaoDong', 'dmXeVC', 'dmDoiTac', 'dmDoiTuong', 'dmXe', 'dmViTri', 'dmNganh', 'dmChucVu'];   // trùng src/store.js DM_BANG (3.0: danh mục đối tượng, xe, vị trí)
  function sideSnap(db) {
    const m = new Map();
    Object.keys(db || {}).forEach(k => {
      if (k === 'rs' || k === 'v') return; const v = db[k];
      if (k === 'congTy') { Object.entries(v || {}).forEach(([id, c]) => { const o = Object.assign({}, c, {id: (c && c.id) || id}); m.set('c:' + o.id, JSON.stringify(o)); }); return; }
      if (DM_BANG.includes(k) && Array.isArray(v)) { m.set('d:' + k, '#' + v.length); v.forEach((r, i) => m.set('d:' + k + ':' + i, JSON.stringify(r))); return; }
      m.set('m:' + k, JSON.stringify(v));
    });
    return m;
  }
  function diffSide(prev, next) {
    const set = {}, del = [];
    next.forEach((j, k) => { if (prev.get(k) !== j) set[k] = j; });
    prev.forEach((j, k) => { if (!next.has(k)) del.push(k); });
    return {set, del};
  }
  function snapshot(db) {
    const owners = new Map(), forests = new Map(); let dup = false;
    Object.entries((db && db.rs) || {}).forEach(([id, o]) => {
      if (!o || typeof o !== 'object') { dup = true; return; }   // dữ liệu lạ: để lưu toàn bộ xử lý và báo lỗi
      const [oid, oj] = ownerJson(id, o);
      if (owners.has(oid)) dup = true;
      owners.set(oid, oj);
      Object.entries(o.forests || {}).forEach(([fid, f]) => {
        const [id2, fj] = forestJson(fid, f);
        if (forests.has(id2)) dup = true;                          // trùng mã nội bộ lô: lưu toàn bộ sẽ báo DUP_ID, không ghi gì
        forests.set(id2, {owner: oid, json: fj});
      });
    });
    let sd = null; try { sd = sideSnap(db); } catch (e) { sd = null; }   // không tuần tự hóa được: lưu theo phần thay đổi gửi đủ side như trước
    return {owners, forests, dup, side: sd, counts: {owners: owners.size, forests: forests.size}};
  }

  function diff(prev, next) {
    const upO = {}, upF = {}, delO = [], delF = [];
    next.owners.forEach((j, id) => { if (prev.owners.get(id) !== j) upO[id] = j; });
    next.forests.forEach((v, id) => { const p = prev.forests.get(id); if (!p || p.json !== v.json || p.owner !== v.owner) upF[id] = {owner: v.owner, json: v.json}; });
    prev.owners.forEach((j, id) => { if (!next.owners.has(id)) delO.push(id); });
    prev.forests.forEach((v, id) => { if (!next.forests.has(id)) delF.push(id); });
    return {upO, upF, delO, delF};
  }

  const side = db => { const out = {}; Object.keys(db || {}).forEach(k => { if (k !== 'rs' && k !== 'v') out[k] = db[k]; }); return out; };
  const size = d => Object.keys(d.upO).length + Object.keys(d.upF).length + d.delO.length + d.delF.length;

  /* 3.9.27 — ĐỐI CHIẾU BA PHÍA khi lưu bị từ chối vì dữ liệu trên máy đã đổi từ nơi khác (STALE):
   *  goc = ảnh chụp bản ĐÃ LƯU mà bản làm việc dựa vào; cuaBan = ảnh chụp bản định ghi; banMay = ảnh chụp bản vừa đọc lại từ SQLite.
   * Từng chủ rừng, từng lô, từng mục ngoài hồ sơ (khóa meta, công ty, CẢ MỘT danh mục): chỉ bên nào đổi so với gốc thì lấy bên đó; cả hai cùng đổi
   * và khác nhau là XUNG ĐỘT: giữ bản trên máy (không đè thay đổi mới hơn), bản của người dùng trả về trong xungDot để cất và khôi phục sau.
   * Phạm vi chủ rừng là các chủ có trong gốc hoặc bản định ghi: chủ rừng chỉ có trên máy (chưa nạp ra màn hình) không kéo vào, lưu toàn bộ
   * với preserveMissingOwners giữ nguyên chúng. Lô mới trên máy của chủ rừng đang làm việc thì lấy vào (nếu không lưu toàn bộ sẽ xóa nhầm).
   * Trả về {owners, forests, side (Map đơn vị → JSON, null nếu một bên không chụp được phần ngoài hồ sơ), xungDot: [{loai, id, cuaBan, banMay}],
   *  layMay: số dòng lấy từ máy, xoaChu: [id chủ rừng bỏ đi mà trên máy còn]}. Không sửa đầu vào. */
  const khoaLo = v => v ? v.owner + '\n' + v.json : undefined;
  function chon(b, m, t) {
    if (m === b) return {v: t, may: t !== m};
    if (t === b || t === m) return {v: m, may: false};
    return {v: t, may: true, xd: true};
  }
  function donViSide(sd) {
    const out = new Map(), bang = new Map();
    sd.forEach((j, k) => {
      const x = /^d:([^:]+)(?::(\d+))?$/.exec(k);
      if (!x) { out.set(k, j); return; }
      if (!bang.has(x[1])) bang.set(x[1], []);
      if (x[2] != null) bang.get(x[1])[+x[2]] = j;
    });
    bang.forEach((rows, t) => out.set('d:' + t, '[' + rows.join(',') + ']'));
    return out;
  }
  function doiChieu(goc, cuaBan, banMay) {
    const kq = {owners: new Map(), forests: new Map(), side: null, xungDot: [], layMay: 0, xoaChu: []};
    const idsO = new Set([...goc.owners.keys(), ...cuaBan.owners.keys()]);
    idsO.forEach(id => {
      const b = goc.owners.get(id), m = cuaBan.owners.get(id), t = banMay.owners.get(id), c = chon(b, m, t);
      if (c.xd) kq.xungDot.push({loai: 'chu', id, cuaBan: m === undefined ? null : m, banMay: t === undefined ? null : t});
      if (c.may) kq.layMay++;
      if (c.v !== undefined) kq.owners.set(id, c.v); else if (t !== undefined) kq.xoaChu.push(id);
    });
    const idsF = new Set([...goc.forests.keys(), ...cuaBan.forests.keys()]);
    banMay.forests.forEach((v, id) => { if (kq.owners.has(v.owner)) idsF.add(id); });
    idsF.forEach(id => {
      const b = goc.forests.get(id), m = cuaBan.forests.get(id), t = banMay.forests.get(id);
      const c = chon(khoaLo(b), khoaLo(m), khoaLo(t));
      let v = c.v === undefined ? undefined : c.v === khoaLo(t) ? t : m, xd = !!c.xd;
      if (v && !kq.owners.has(v.owner)) {   // lô của chủ rừng không còn (một bên xóa chủ, bên kia sửa lô): giữ bản trên máy nếu còn chủ, nếu không bỏ lô; bản người dùng vào xung đột
        xd = xd || v === m; v = t && kq.owners.has(t.owner) ? t : undefined;
      }
      if (xd) kq.xungDot.push({loai: 'lo', id, cuaBan: m ? {owner: m.owner, json: m.json} : null, banMay: t ? {owner: t.owner, json: t.json} : null});
      if (c.may) kq.layMay++;
      if (v) kq.forests.set(id, v);
    });
    if (goc.side && cuaBan.side && banMay.side) {
      const B = donViSide(goc.side), M = donViSide(cuaBan.side), T = donViSide(banMay.side);
      kq.side = new Map();
      new Set([...B.keys(), ...M.keys(), ...T.keys()]).forEach(k => {
        const b = B.get(k), m = M.get(k), t = T.get(k), c = chon(b, m, t);
        if (c.xd) kq.xungDot.push({loai: 'muc', id: k, cuaBan: m === undefined ? null : m, banMay: t === undefined ? null : t});
        if (c.may) kq.layMay++;
        if (c.v !== undefined) kq.side.set(k, c.v);
      });
    }
    return kq;
  }
  /* dựng đối tượng db để ghi từ kết quả đối chiếu; phần ngoài hồ sơ không đối chiếu được (side null) thì lấy nguyên của bản trên máy (dbMay) */
  function dungDb(kq, dbMay) {
    const out = {v: dbMay && dbMay.v != null ? dbMay.v : 2, rs: {}};
    kq.owners.forEach((j, id) => { out.rs[id] = Object.assign(JSON.parse(j), {forests: {}}); });
    kq.forests.forEach((v, id) => { const o = out.rs[v.owner]; if (o) o.forests[id] = JSON.parse(v.json); });
    if (kq.side) {
      out.congTy = {};
      kq.side.forEach((j, k) => {
        if (j === undefined) return;
        if (k.startsWith('c:')) out.congTy[k.slice(2)] = JSON.parse(j); else if (k.startsWith('m:') || k.startsWith('d:')) out[k.slice(2)] = JSON.parse(j);
      });
    } else Object.keys(dbMay || {}).forEach(k => { if (k !== 'rs' && k !== 'v') out[k] = JSON.parse(JSON.stringify(dbMay[k])); });
    return out;
  }

  const api = {snapshot, diff, side, size, ownerJson, forestJson, sideSnap, diffSide, DM_BANG, doiChieu, dungDb, donViSide};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HAKDelta = api;
})(typeof window !== 'undefined' ? window : globalThis);
