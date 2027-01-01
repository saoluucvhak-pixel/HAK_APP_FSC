'use strict';
const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('hak', {
  desktop: true,
  watchDownload: (url, callback) => {
    const listener = (_event, info) => { if (info.url === url) callback(info.state); };
    ipcRenderer.on('download:state', listener);
    return () => ipcRenderer.removeListener('download:state', listener);
  },
  renewal: {
    request: mst => ipcRenderer.invoke('renew:request', typeof mst === 'string' ? mst : ''),
    copy: () => ipcRenderer.invoke('renew:copy'),
    submit: (reply, file) => ipcRenderer.invoke('renew:submit', typeof reply === 'string' ? reply : '', file instanceof Uint8Array ? file : new Uint8Array(0)),
    cancel: () => ipcRenderer.invoke('renew:cancel')
  },
  installAdmin: {
    status: () => ipcRenderer.invoke('install:status'),
    login: credentials => ipcRenderer.invoke('install:login', credentials),
    create: credentials => ipcRenderer.invoke('install:create', credentials),
    lock: () => ipcRenderer.invoke('install:lock'),
    resetRequest: () => ipcRenderer.invoke('install:resetRequest'),
    resetCopy: () => ipcRenderer.invoke('install:resetCopy'),
    resetVerify: reply => ipcRenderer.invoke('install:resetVerify', String(reply || '')),
    resetSet: credentials => ipcRenderer.invoke('install:resetSet', credentials),
    resetCancel: () => ipcRenderer.invoke('install:resetCancel')
  },
  account: {
    status: () => ipcRenderer.invoke('account:status'),
    login: credentials => ipcRenderer.invoke('account:login', credentials),
    create: credentials => ipcRenderer.invoke('account:create', credentials),
    configureSingle: credentials => ipcRenderer.invoke('account:configureSingle', credentials),
    disable: credentials => ipcRenderer.invoke('account:disable', credentials),
    resetBack: () => ipcRenderer.invoke('account:resetBack'),
    resetRequest: () => ipcRenderer.invoke('account:resetRequest'),
    resetCopy: () => ipcRenderer.invoke('account:resetCopy'),
    resetVerify: (reply, file) => ipcRenderer.invoke('account:resetVerify', String(reply || ''), file instanceof Uint8Array ? file : new Uint8Array(0)),
    resetSet: credentials => ipcRenderer.invoke('account:resetSet', credentials),
    resetCancel: () => ipcRenderer.invoke('account:resetCancel'),
    users: {
      list: () => ipcRenderer.invoke('users:list'),
      add: credentials => ipcRenderer.invoke('users:add', credentials),
      setDisabled: (user, disabled) => ipcRenderer.invoke('users:setDisabled', user, disabled),
      setRole: (user, role) => ipcRenderer.invoke('users:setRole', user, role),
      changePassword: (user, credentials) => ipcRenderer.invoke('users:changePassword', user, credentials)
    }
  },
  congTy: {
    thongBao: () => ipcRenderer.invoke('congty:thongBao'),   // thông báo công ty theo giấy phép (lấy một lần sau khi mở dữ liệu)
    // màn kích hoạt: tạo dữ liệu cho công ty của giấy phép vừa nhận (chưa có trong danh sách công ty)
    thuMucMoi: () => ipcRenderer.invoke('congty:thuMucMoi'),
    taoMoi: dir => ipcRenderer.invoke('congty:taoMoi', typeof dir === 'string' ? dir : ''),
    huyMoi: () => ipcRenderer.invoke('congty:huyMoi'),
    // màn chọn công ty (renderer/congty.html) và Tệp → Đổi công ty…
    ds: () => ipcRenderer.invoke('congty:ds'),
    chon: mst => ipcRenderer.invoke('congty:chon', typeof mst === 'string' ? mst : ''),
    them: () => ipcRenderer.invoke('congty:them'),
    veDs: () => ipcRenderer.invoke('congty:veDs'),
    doiThuMuc: mst => ipcRenderer.invoke('congty:doiThuMuc', typeof mst === 'string' ? mst : ''),
    recovery: mst => ipcRenderer.invoke('congty:recovery', typeof mst === 'string' ? mst : ''),
    go: mst => ipcRenderer.invoke('congty:go', typeof mst === 'string' ? mst : ''),
    ketNoiLai: mst => ipcRenderer.invoke('congty:ketNoiLai', typeof mst === 'string' ? mst : ''),
    doi: () => ipcRenderer.invoke('congty:doi')
  },
  license: {   // màn kích hoạt (renderer/kichhoat.html); các kênh khác bị chặn cho đến khi có giấy phép hợp lệ
    status: () => ipcRenderer.invoke('license:status'),
    request: () => ipcRenderer.invoke('license:request'),
    copy: () => ipcRenderer.invoke('license:copy'),
    submit: (reply, file) => ipcRenderer.invoke('license:submit', String(reply || ''), file instanceof Uint8Array ? file : new Uint8Array(0)),
    quit: () => ipcRenderer.invoke('license:quit')
  },
  testLegacyImport: process.argv.includes('--hakqn-test-legacy-import'),
  testHooks: process.argv.includes('--hakqn-test-hooks'),   // chỉ khi chạy từ mã nguồn (xem src/main.js)
  loadSync: () => ipcRenderer.sendSync('db:load'),
  draft: {
    bases: (lots, rev) => ipcRenderer.sendSync('draft:bases', lots, rev),
    read: () => ipcRenderer.sendSync('draft:read'),
    write: payload => ipcRenderer.sendSync('draft:write', payload),
    remove: () => ipcRenderer.sendSync('draft:remove'),
    archive: payload => ipcRenderer.sendSync('draft:archive', payload)
  },
  saveDelta: d => ipcRenderer.invoke('db:saveDelta', d),
  goiChot: (fid, pb) => ipcRenderer.invoke('db:goiChot', fid, pb),
  kiemGoiSync: fid => ipcRenderer.sendSync('db:kiemGoi', fid),
  lichSuGoiSync: fid => ipcRenderer.sendSync('db:lichSuGoi', fid),
  inHtml: (html, ten) => ipcRenderer.invoke('print:html', html, ten),
  save: (db, opts) => ipcRenderer.invoke('db:save', db, opts && typeof opts === 'object' ? {
    allowBulkDelete: !!opts.allowBulkDelete,
    preserveMissingOwners: opts.preserveMissingOwners != null ? !!opts.preserveMissingOwners : undefined,
    delO: Array.isArray(opts.delO) ? opts.delO : undefined,
    expectRev: typeof opts.expectRev === 'string' ? opts.expectRev : undefined
  } : undefined),
  owners: {
    list: () => ipcRenderer.invoke('owners:list'),
    get: id => ipcRenderer.invoke('owners:get', id),
    remove: id => ipcRenderer.invoke('owners:remove', id),
    purgeUnlisted: ids => ipcRenderer.invoke('owners:purgeUnlisted', ids)
  },
  importPreview: (db, opts) => ipcRenderer.invoke('import:preview', db, opts),
  importApply: (db, strategy, opts) => ipcRenderer.invoke('import:apply', db, strategy, opts),
  backupTo: () => ipcRenderer.invoke('backup:to'),
  backupSaveAs: () => ipcRenderer.invoke('backup:saveAs'),
  lotRemove: (oid, fid) => ipcRenderer.invoke('lot:remove', oid, fid),
  lotSave: (oid, fid) => ipcRenderer.invoke('lot:save', oid, fid),
  lotOpen: p => ipcRenderer.invoke('lot:open', p),
  lotApply: (pkg, action) => ipcRenderer.invoke('lot:apply', pkg, action),
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    setData: reset => ipcRenderer.invoke('settings:setData', !!reset),
    setBackup2: reset => ipcRenderer.invoke('settings:setBackup2', !!reset),
    setBackup: reset => ipcRenderer.invoke('settings:setBackup', !!reset),
    setRemind: d => ipcRenderer.invoke('settings:setRemind', d),
    setAutoKeep: n => ipcRenderer.invoke('settings:setAutoKeep', n),
    setAutoChuKy: c => ipcRenderer.invoke('settings:setAutoChuKy', c),   // phiếu #13a
    setBackupJson: reset => ipcRenderer.invoke('settings:setBackupJson', !!reset),
    openBackupJson: () => ipcRenderer.invoke('settings:openBackupJson'),
    openBackup: () => ipcRenderer.invoke('settings:openBackup'),
    detectTargets: () => ipcRenderer.invoke('settings:detectTargets'),
    setBackup2Dir: dir => ipcRenderer.invoke('settings:setBackup2Dir', dir)
  },
  data: {
    status: () => ipcRenderer.invoke('data:status'),
    retry: () => ipcRenderer.invoke('data:retry'),
    pickOther: () => ipcRenderer.invoke('data:pickOther'),
    useDefault: () => ipcRenderer.invoke('data:useDefault')
  },
  restorePick: () => ipcRenderer.invoke('restore:pick'),   // phiếu #13a: khôi phục toàn bộ từ .json / .sqlite ở bất kỳ đâu
  saoLuu: {
    list: () => ipcRenderer.invoke('bk:list'),
    verify: f => ipcRenderer.invoke('bk:verify', f),
    preview: f => ipcRenderer.invoke('bk:preview', f),
    restore: (f, physical) => ipcRenderer.invoke('bk:restore', f, physical === true),
    readJson: f => ipcRenderer.invoke('bk:readJson', f),
    remove: f => ipcRenderer.invoke('bk:delete', f),
    autoNow: () => ipcRenderer.invoke('bk:autoNow'),
    truocSheets: () => ipcRenderer.invoke('bk:truocSheets'),   // PR D bước 2: sao lưu file hiện tại trước lần lưu đầu sau khi áp dữ liệu từ Google Sheets
    inspectDetail: f => ipcRenderer.invoke('bk:inspectDetail', f),
    restoreOwner: (f, oid, s) => ipcRenderer.invoke('bk:restoreOwner', f, oid, s),
    restoreForest: (f, oid, fid, s) => ipcRenderer.invoke('bk:restoreForest', f, oid, fid, s)
  },
  openDataFolder: () => ipcRenderer.invoke('app:openData'),
  phieuCan: (rows, company) => ipcRenderer.invoke('phieucan:open', rows, company),
  phieuCanNhung: (rows, company, dark, opts) => ipcRenderer.invoke('phieucan:nhung', rows, company, dark, {ghiChu: !!(opts && opts.ghiChu === true)}),
  google: {
    status: () => ipcRenderer.invoke('google:status'),
    login: () => ipcRenderer.invoke('google:login'),
    logout: () => ipcRenderer.invoke('google:logout')
  },
  lookup: {
    status: () => ipcRenderer.invoke('lookup:status'),
    audit: () => ipcRenderer.invoke('lookup:audit'),
    setSheet: link => ipcRenderer.invoke('lookup:setSheet', link),
    sync: () => ipcRenderer.invoke('lookup:sync'),
    confirmTabs: choices => ipcRenderer.invoke('lookup:confirmTabs', choices),
    template: () => ipcRenderer.invoke('lookup:template'),
    cancelTabs: () => ipcRenderer.invoke('lookup:cancelTabs'),
    importExcel: p => ipcRenderer.invoke('lookup:importExcel', p),
    search: (q, tab, opts) => ipcRenderer.invoke('lookup:search', q, tab, opts),
    candidates: (tab, row) => ipcRenderer.invoke('lookup:candidates', tab, row),
    build: (cccd, hd) => ipcRenderer.invoke('lookup:build', cccd, hd),
    buildHd: hd => ipcRenderer.invoke('lookup:buildHd', hd),
    summaryHd: list => ipcRenderer.invoke('lookup:summaryHd', list),
    chatLuong: () => ipcRenderer.invoke('lookup:chatLuong')   // PR D bước 3: báo cáo chất lượng (chỉ số đếm), không tham số
  }
});
