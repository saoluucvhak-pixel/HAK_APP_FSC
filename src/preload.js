'use strict';
const {contextBridge, ipcRenderer} = require('electron');

// The isolated preload owns the credential dialog. Never return credentials to
// the page, persist them, or retry an operation after cancellation.
let stepUpBusy = false;
async function invokeProtected(channel, ...args) {
  const result = await ipcRenderer.invoke(channel, ...args);
  if (result?.code !== 'STEP_UP_REQUIRED' || stepUpBusy) return result;
  stepUpBusy = true;
  try {
    const credentials = await requestAdministrator();
    if (!credentials) return {ok:false,code:'CANCELLED',error:'Đã hủy xác thực quản trị.'};
    const approved = await ipcRenderer.invoke('account:stepUp', credentials);
    credentials.password = '';
    if (!approved.ok) return approved;
    return await ipcRenderer.invoke(channel, ...args);
  } finally { stepUpBusy = false; }
}
function requestAdministrator() {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    const form = document.createElement('form');
    form.method = 'dialog';
    const heading = document.createElement('h2');
    heading.textContent = 'Xác thực quản trị';
    const hint = document.createElement('p');
    hint.textContent = 'Nhập tài khoản quản trị công ty để tiếp tục thao tác nhạy cảm.';
    const userLabel = document.createElement('label');
    userLabel.textContent = 'Tên đăng nhập';
    const user = document.createElement('input');
    user.type='text'; user.required=true; user.maxLength=64; user.autocomplete='username';
    userLabel.append(document.createElement('br'),user);
    const passwordLabel = document.createElement('label');
    passwordLabel.textContent = 'Mật khẩu';
    const password = document.createElement('input');
    password.type='password'; password.required=true; password.maxLength=256; password.autocomplete='current-password';
    passwordLabel.append(document.createElement('br'),password);
    const submit = document.createElement('button');
    submit.type='submit'; submit.textContent='Xác thực';
    const cancel = document.createElement('button');
    cancel.type='button'; cancel.textContent='Hủy';
    form.append(heading,hint,userLabel,document.createElement('p'),passwordLabel,document.createElement('p'),submit,cancel);
    dialog.append(form);
    let finished=false;
    const finish=value=>{
      if(finished) return;
      finished=true; password.value=''; user.value=''; dialog.remove(); resolve(value);
    };
    form.addEventListener('submit',e=>{e.preventDefault();finish({user:user.value,password:password.value});});
    cancel.addEventListener('click',()=>finish(null));
    dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
    dialog.addEventListener('close',()=>finish(null));
    if(!document.body) return finish(null);
    document.body.append(dialog);
    try {dialog.showModal();user.focus();} catch (_) {finish(null);}
  });
}

contextBridge.exposeInMainWorld('hak', {
  desktop: true,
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
    lock: () => ipcRenderer.invoke('install:lock')
  },
  account: {
    status: () => ipcRenderer.invoke('account:status'),
    login: credentials => ipcRenderer.invoke('account:login', credentials),
    create: credentials => invokeProtected('account:create', credentials),
    configureSingle: credentials => ipcRenderer.invoke('account:configureSingle', credentials),
    stepUp: credentials => ipcRenderer.invoke('account:stepUp', credentials),
    disable: credentials => invokeProtected('account:disable', credentials),
    resetBack: () => ipcRenderer.invoke('account:resetBack'),
    resetRequest: () => ipcRenderer.invoke('account:resetRequest'),
    resetCopy: () => ipcRenderer.invoke('account:resetCopy'),
    resetVerify: (reply, file) => ipcRenderer.invoke('account:resetVerify', String(reply || ''), file instanceof Uint8Array ? file : new Uint8Array(0)),
    resetSet: credentials => ipcRenderer.invoke('account:resetSet', credentials),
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
  saveDelta: d => ipcRenderer.invoke('db:saveDelta', d),
  goiChot: (fid, pb) => ipcRenderer.invoke('db:goiChot', fid, pb),
  kiemGoiSync: fid => ipcRenderer.sendSync('db:kiemGoi', fid),
  lichSuGoiSync: fid => ipcRenderer.sendSync('db:lichSuGoi', fid),
  inHtml: (html, ten) => ipcRenderer.invoke('print:html', html, ten),
  save: (db, opts) => ipcRenderer.invoke('db:save', db, opts && typeof opts === 'object' ? {
    allowBulkDelete: !!opts.allowBulkDelete,
    preserveMissingOwners: opts.preserveMissingOwners != null ? !!opts.preserveMissingOwners : undefined,
    delO: Array.isArray(opts.delO) ? opts.delO : undefined
  } : undefined),
  owners: {
    list: () => ipcRenderer.invoke('owners:list'),
    get: id => ipcRenderer.invoke('owners:get', id),
    remove: id => ipcRenderer.invoke('owners:remove', id),
    purgeUnlisted: ids => invokeProtected('owners:purgeUnlisted', ids)
  },
  importPreview: (db, opts) => ipcRenderer.invoke('import:preview', db, opts),
  importApply: (db, strategy, opts) => invokeProtected('import:apply', db, strategy, opts),
  backupTo: () => ipcRenderer.invoke('backup:to'),
  backupSaveAs: () => ipcRenderer.invoke('backup:saveAs'),
  lotRemove: (oid, fid) => ipcRenderer.invoke('lot:remove', oid, fid),
  lotSave: pkg => ipcRenderer.invoke('lot:save', pkg),
  lotOpen: p => ipcRenderer.invoke('lot:open', p),
  lotApply: (pkg, action) => invokeProtected('lot:apply', pkg, action),
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    setData: reset => invokeProtected('settings:setData', !!reset),
    setBackup2: reset => invokeProtected('settings:setBackup2', !!reset),
    setBackup: reset => invokeProtected('settings:setBackup', !!reset),
    setRemind: d => ipcRenderer.invoke('settings:setRemind', d),
    setAutoKeep: n => invokeProtected('settings:setAutoKeep', n),
    setAutoChuKy: c => invokeProtected('settings:setAutoChuKy', c),   // phiếu #13a
    setBackupJson: reset => invokeProtected('settings:setBackupJson', !!reset),
    openBackupJson: () => ipcRenderer.invoke('settings:openBackupJson'),
    openBackup: () => ipcRenderer.invoke('settings:openBackup'),
    detectTargets: () => ipcRenderer.invoke('settings:detectTargets'),
    setBackup2Dir: dir => invokeProtected('settings:setBackup2Dir', dir)
  },
  data: {
    status: () => ipcRenderer.invoke('data:status'),
    retry: () => ipcRenderer.invoke('data:retry'),
    pickOther: () => invokeProtected('data:pickOther'),
    useDefault: () => invokeProtected('data:useDefault')
  },
  restorePick: () => invokeProtected('restore:pick'),   // phiếu #13a: khôi phục toàn bộ từ .json / .sqlite ở bất kỳ đâu
  saoLuu: {
    list: () => ipcRenderer.invoke('bk:list'),
    verify: f => ipcRenderer.invoke('bk:verify', f),
    preview: f => ipcRenderer.invoke('bk:preview', f),
    restore: f => invokeProtected('bk:restore', f),
    readJson: f => ipcRenderer.invoke('bk:readJson', f),
    remove: f => invokeProtected('bk:delete', f),
    autoNow: () => ipcRenderer.invoke('bk:autoNow'),
    truocSheets: () => ipcRenderer.invoke('bk:truocSheets'),   // PR D bước 2: sao lưu file hiện tại trước lần lưu đầu sau khi áp dữ liệu từ Google Sheets
    inspectDetail: f => ipcRenderer.invoke('bk:inspectDetail', f),
    restoreOwner: (f, oid, s) => invokeProtected('bk:restoreOwner', f, oid, s),
    restoreForest: (f, oid, fid, s) => invokeProtected('bk:restoreForest', f, oid, fid, s)
  },
  openDataFolder: () => ipcRenderer.invoke('app:openData'),
  phieuCan: (rows, company) => ipcRenderer.invoke('phieucan:open', rows, company),
  phieuCanNhung: (rows, company, dark) => ipcRenderer.invoke('phieucan:nhung', rows, company, dark),
  google: {
    status: () => ipcRenderer.invoke('google:status'),
    login: () => invokeProtected('google:login'),
    logout: () => invokeProtected('google:logout')
  },
  lookup: {
    status: () => ipcRenderer.invoke('lookup:status'),
    audit: () => ipcRenderer.invoke('lookup:audit'),
    setSheet: link => invokeProtected('lookup:setSheet', link),
    sync: () => ipcRenderer.invoke('lookup:sync'),
    confirmTabs: choices => invokeProtected('lookup:confirmTabs', choices),
    template: () => ipcRenderer.invoke('lookup:template'),
    cancelTabs: () => ipcRenderer.invoke('lookup:cancelTabs'),
    importExcel: p => invokeProtected('lookup:importExcel', p),
    search: (q, tab, opts) => ipcRenderer.invoke('lookup:search', q, tab, opts),
    candidates: (tab, row) => ipcRenderer.invoke('lookup:candidates', tab, row),
    build: (cccd, hd) => ipcRenderer.invoke('lookup:build', cccd, hd),
    buildHd: hd => ipcRenderer.invoke('lookup:buildHd', hd),
    summaryHd: list => ipcRenderer.invoke('lookup:summaryHd', list),
    chatLuong: () => ipcRenderer.invoke('lookup:chatLuong')   // PR D bước 3: báo cáo chất lượng (chỉ số đếm), không tham số
  }
});
