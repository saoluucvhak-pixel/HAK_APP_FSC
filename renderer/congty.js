'use strict';
/* Màn chọn công ty: danh sách công ty trên máy (tên, MST, thư mục dữ liệu, lần dùng cuối, tình trạng), Mở công ty, Thêm công ty (nhập giấy phép mới). */
const $ = id => document.getElementById(id);
const dsEl = $('dsCongTy'), fb = $('ctFeedback'), moBtn = $('moBtn'), themBtn = $('themBtn'), timEl = $('timCongTy');
const say = (text, ok) => { fb.textContent = text || ''; fb.className = ok ? 'ok' : ''; };
let chon = '', dangMo = false, installState = null, companyCount = null, installBusy = false, renewOpen = false, renewBusy = false, installRecoveryOpen = false, lastList = null;
function canManage() { return !!installState && (installState.unlocked || (installState.mode === 'setup' && companyCount === 0)); }
function paintInstall() {
  $('installPanel').hidden = false;
  const lockedAccount = installState?.mode === 'account' && !installState.unlocked;
  $('installLogin').hidden = !lockedAccount || installRecoveryOpen;
  $('installForgot').hidden = !lockedAccount || !installState?.recoveryQa || installRecoveryOpen;
  $('installForgot').disabled = installBusy || dangMo || renewOpen;
  $('installRecovery').hidden = !installRecoveryOpen;
  for (const button of $('installRecovery').querySelectorAll('button')) button.disabled = installBusy;
  $('installLock').hidden = !installState?.unlocked;
  $('installHint').textContent = installState?.unlocked ? 'Đã mở quyền quản trị bản cài.' : installState?.mode === 'setup' ? 'Chưa thiết lập quản trị bản cài. Mở công ty và vào Cài đặt → Tài khoản để thiết lập.' : installState?.mode === 'account' ? 'Đăng nhập để thêm công ty hoặc đổi thư mục.' : 'Không đọc được cấu hình quản trị bản cài.';
  themBtn.disabled = dangMo || installBusy || renewOpen || !canManage();
  moBtn.disabled = dangMo || installBusy || renewOpen || installRecoveryOpen || !chon;
  $('installLock').disabled = renewOpen || renewBusy || dangMo;
  for(const b of dsEl.querySelectorAll('.recoverAccount')) b.disabled = dangMo || installBusy || renewOpen;
  for(const b of dsEl.querySelectorAll('.doiThuMuc,.companyLifecycle,.renewLicense')) b.disabled = dangMo || installBusy || renewOpen || !installState?.unlocked;
}
async function refreshInstall() { installState = await window.hak.installAdmin.status(); paintInstall(); }

const TT_THU_MUC = {THIEU_THU_MUC: 'Không thấy thư mục dữ liệu', THIEU_FILE: 'Thiếu file dữ liệu (hakqn.sqlite)', CHUA_RO: 'Chưa rõ thư mục dữ liệu: bấm “Đổi thư mục…” để chọn'};
const TT_GIAY_PHEP = {THIEU: 'Chưa có giấy phép', HET_HAN: 'Giấy phép hết hạn', KHONG_HOP_LE: 'Giấy phép không dùng được'};
function tinhTrang(it) {
  const loi = [TT_THU_MUC[it.thuMuc], TT_GIAY_PHEP[it.giayPhep]].filter(Boolean);
  return loi.length ? {text: loi.join(' · '), ok: false} : {text: 'Ổn', ok: true};
}
const ngay = iso => { if (!iso) return 'chưa dùng'; const d = new Date(iso); return isNaN(d) ? 'không rõ' : d.toLocaleString('vi-VN'); };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function chonMuc(mst) {
  chon = mst;
  for (const m of dsEl.querySelectorAll('.muc')) { const on = m.dataset.mst === mst; m.classList.toggle('chon', on); m.querySelector('input').checked = on; }
  moBtn.disabled = dangMo || renewOpen || installBusy || installRecoveryOpen || !chon;
}
const TT_CHE_DO = {single: 'Một người dùng', account: 'Nhiều người dùng (Tài khoản)', setup: 'Chưa thiết lập', unavailable: 'Lỗi cấu hình'};
const cheDoText = it => TT_CHE_DO[it.mode] || 'Chưa thiết lập';
function khopTim(it, q) {
  if (!q) return true;
  const s = q.toLowerCase();
  return (it.ten || '').toLowerCase().includes(s) || (it.mst || '').toLowerCase().includes(s) || (it.mstHien || '').toLowerCase().includes(s);
}
function ve(r) {
  lastList = r;
  dsEl.replaceChildren();
  if (r.loi) { $('dsLoi').textContent = r.loi; $('dsLoi').hidden = false; }
  else if (r.hong) { $('dsLoi').textContent = 'Danh sách công ty (' + r.dsFile + ') bị hỏng. Đã giữ bản .bad; bấm Thêm công ty để nhập lại giấy phép.'; $('dsLoi').hidden = false; }
  if (!r.items.length) { dsEl.append(el('p', 'rong', 'Chưa có công ty nào trong danh sách. Bấm Thêm công ty để nhập giấy phép của công ty.')); chonMuc(''); return; }
  const q = (timEl && timEl.value || '').trim();
  const visible = r.items.filter(it => khopTim(it, q));
  if (!visible.length) { dsEl.append(el('p', 'rong', 'Không tìm thấy công ty phù hợp với "' + q + '".')); chonMuc(''); return; }
  for (const it of visible) {
    const m = el('label', 'muc'); m.dataset.mst = it.mst; m.dataset.removed = it.removed ? '1' : '0';
    const radio = el('input'); radio.type = 'radio'; radio.name = 'congTy'; radio.value = it.mst; radio.disabled = !!it.removed;
    const tt = tinhTrang(it);
    const ttEl = el('span', 'tt ' + (tt.ok ? 'ok' : 'loi'), 'Tình trạng: ' + (it.removed ? 'Đã gỡ · ' : '') + tt.text);
    if (it.lyDoGp) ttEl.title = it.lyDoGp;
    const details = el('div', 'details'), actions = el('div', 'actions');
    details.append(el('span', 'ten', it.ten || '(chưa có tên)'),
      el('span', 'phu', 'MST ' + (it.mstHien || it.mst) + ' · Chế độ: ' + cheDoText(it) + ' · Dùng lần cuối: ' + ngay(it.lastUsed)),
      el('span', 'path', it.chuaRo ? 'Chưa rõ thư mục dữ liệu (danh sách được dựng lại từ giấy phép)' : it.dataDir + (it.macDinh ? ' (mặc định)' : '')), ttEl);
    const doiBtn = el('button', 'link doiThuMuc' + (it.chuaRo ? ' canChon' : ''), 'Đổi thư mục…'); doiBtn.type = 'button'; doiBtn.dataset.mst = it.mst;
    doiBtn.title = 'Thư mục dữ liệu của công ty đã dời chỗ (ổ khác, đổi tên): chọn thư mục mới chứa file hakqn.sqlite của công ty này';
    doiBtn.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); doiThuMuc(it.mst); });
    actions.append(doiBtn);
    if(!it.removed && it.giayPhep === 'HET_HAN') {
      const b=el('button','link recoverAccount','Quên mật khẩu quản trị…');b.type='button';
      b.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();startRecovery(it.mst);});
      actions.append(b);
    }
    if(it.expiresAt) {
      const expiry = new Date(it.expiresAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
      details.append(el('span','phu '+(it.warningDays?'loi':''),'Hết hạn: '+expiry+' · Còn '+it.daysRemaining+' ngày'));
    }
    if(installState?.unlocked) {
      const b=el('button','link renewLicense','Gia hạn giấy phép…');b.type='button';
      b.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();startRenew(it.mst);});
      actions.append(b);
    }
    if(installState?.unlocked && (it.removed || it.mst !== r.active)) {
      const b = el('button','link companyLifecycle',it.removed?'Kết nối lại':'Gỡ công ty');
      b.type='button';
      b.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();companyLifecycle(it.mst,!!it.removed);});
      actions.append(b);
    }
    if (actions.childElementCount) details.append(actions);
    m.append(radio, details);
    m.addEventListener('click', () => {if(!it.removed) chonMuc(it.mst);});
    m.addEventListener('dblclick', () => {if(!it.removed){chonMuc(it.mst); mo();}});
    dsEl.append(m);
  }
  const activeItems = visible.filter(x=>!x.removed);
  const giu = activeItems.some(x => x.mst === chon) ? chon : activeItems.some(x => x.mst === r.active) ? r.active : activeItems[0]?.mst || '';   // công ty dùng lần trước chọn sẵn
  chonMuc(giu);
}
if (timEl) timEl.addEventListener('input', () => { if (lastList) { ve(lastList); paintInstall(); } });
async function taiDs() {
  dsEl.dataset.dangTai = '1';
  dsEl.replaceChildren(el('p', 'rong', 'Đang tải danh sách công ty…'));
  try {
    const r = await window.hak.congTy.ds();
    if (!r?.ok) { say(r?.error || 'Không đọc được danh sách công ty.'); return; }
    companyCount = r.loi || r.hong ? null : r.items.length;
    ve(r);
    paintInstall();
  } finally { delete dsEl.dataset.dangTai; }
}
async function mo() {
  if (!chon || dangMo || renewOpen || installBusy || installRecoveryOpen) return;
  dangMo = true; moBtn.disabled = true; themBtn.disabled = true;
  say('Đang mở công ty…', true);
  try {
    const r = await window.hak.congTy.chon(chon);
    if (r?.ok) return;   // cửa sổ chuyển sang hồ sơ
    say(r?.error || 'Chưa mở được công ty.');
    await taiDs();
  } catch (_) { say('Chưa kết nối được với ứng dụng. Hãy thử lại.'); }
  dangMo = false; paintInstall(); moBtn.disabled = !chon;
}
async function doiThuMuc(mst) {
  if (dangMo || renewOpen || installBusy || !installState?.unlocked) return;
  dangMo = true; moBtn.disabled = true; themBtn.disabled = true;
  try {
    const r = await window.hak.congTy.doiThuMuc(mst);
    if (r?.canceled) say('');
    else if (r?.ok) { chon = mst; say('Đã đổi thư mục dữ liệu sang ' + r.dataDir + '. Bấm Mở công ty để mở.', true); }
    else say(r?.error || 'Chưa đổi được thư mục.');
    await taiDs();
  } catch (_) { say('Chưa kết nối được với ứng dụng. Hãy thử lại.'); }
  dangMo = false; paintInstall(); moBtn.disabled = !chon;
}
async function startRecovery(mst) {
  if(dangMo||installBusy||renewOpen)return;
  dangMo=true;paintInstall();
  try {
    const r=await window.hak.congTy.recovery(mst);
    if(r?.ok)return;
    say(r?.error||'Không mở được chế độ khôi phục.');
  }catch(_){say('Không kết nối được với ứng dụng.');}
  finally{dangMo=false;paintInstall();}
}
async function companyLifecycle(mst, removed) {
  if(dangMo || installBusy || renewOpen || !installState?.unlocked) return;
  dangMo=true;moBtn.disabled=true;paintInstall();
  try {
    const r=await window.hak.congTy[removed?'ketNoiLai':'go'](mst);
    if(r?.ok){if(chon===mst)chon='';say(removed?'Đã kết nối lại công ty.':'Đã gỡ công ty khỏi danh sách. Dữ liệu gốc vẫn giữ nguyên.',true);}
    else if(!r?.canceled)say(r?.error||'Không thực hiện được thao tác.');
    await taiDs();
  } catch(_) {say('Chưa kết nối được với ứng dụng.');}
  finally {dangMo=false;paintInstall();moBtn.disabled=!chon;}
}
moBtn.addEventListener('click', mo);
themBtn.addEventListener('click', async () => {
  if (dangMo || installBusy || renewOpen || !canManage()) return;
  themBtn.disabled = true;
  try { const r = await window.hak.congTy.them(); if (r?.ok) return; say(r?.error || 'Chưa mở được màn nhập giấy phép.'); }
  catch (_) { say('Chưa kết nối được với ứng dụng. Hãy thử lại.'); }
  paintInstall();
});
$('thoatBtn').addEventListener('click', async () => { try { const r = await window.hak.license.quit(); if (!r?.ok) say(r?.error || 'Không thoát được.'); } catch (_) { say('Không kết nối được với ứng dụng.'); } });
$('installLogin').addEventListener('submit', async ev => {
  ev.preventDefault();
  if(installBusy || dangMo) return;
  installBusy=true; paintInstall();
  const form=ev.currentTarget, button=form.querySelector('button');
  button.disabled=true;
  try {
    const r=await window.hak.installAdmin.login(Object.fromEntries(new FormData(form)));
    $('installFeedback').textContent=r?.ok?'Đã đăng nhập quản trị bản cài.':(r?.error||'Đăng nhập thất bại.');
    await refreshInstall();
    await taiDs();
  } catch(_) { $('installFeedback').textContent='Không kết nối được với ứng dụng.'; }
  finally { form.reset();button.disabled=false;installBusy=false;paintInstall(); }
});
function closeInstallRecovery() {
  installRecoveryOpen = false;
  $('installResetWire').value = '';
  $('installResetVerify').reset();
  $('installResetSet').reset();
}
async function runInstallRecovery(action) {
  if (installBusy || dangMo || renewOpen) return;
  installBusy = true; paintInstall();
  const feedback = $('installFeedback');
  feedback.textContent = '';
  try { await action(feedback); }
  catch (error) { feedback.textContent = error.message || 'Không kết nối được với ứng dụng.'; }
  finally { installBusy = false; paintInstall(); }
}
function requireRecoverySuccess(result) {
  if (!result?.ok) throw Error(result?.error || 'Không thực hiện được khôi phục.');
  return result;
}
$('installForgot').addEventListener('click', () => runInstallRecovery(async () => {
  const {wire} = requireRecoverySuccess(await window.hak.installAdmin.resetRequest());
  $('installResetWire').value = wire;
  $('installResetVerify').hidden = false;
  $('installResetSet').hidden = true;
  installRecoveryOpen = true;
}));
$('installResetCopy').addEventListener('click', () => runInstallRecovery(async feedback => {
  requireRecoverySuccess(await window.hak.installAdmin.resetCopy());
  feedback.textContent = 'Đã sao chép mã yêu cầu.';
}));
$('installResetVerify').addEventListener('submit', event => {
  event.preventDefault();
  return runInstallRecovery(async () => {
    requireRecoverySuccess(await window.hak.installAdmin.resetVerify($('installResetReply').value.trim()));
    $('installResetReply').value = '';
    $('installResetWire').value = '';
    $('installResetVerify').hidden = true;
    $('installResetSet').hidden = false;
    $('installResetPassword').focus();
  });
});
$('installResetSet').addEventListener('submit', event => {
  event.preventDefault();
  return runInstallRecovery(async feedback => {
    const form = $('installResetSet');
    const credentials = Object.fromEntries(new FormData(form));
    try { requireRecoverySuccess(await window.hak.installAdmin.resetSet(credentials)); }
    finally { form.reset(); }
    closeInstallRecovery();
    feedback.textContent = 'Đã đặt mật khẩu mới. Hãy đăng nhập quản trị bản cài.';
  });
});
$('installResetCancel').addEventListener('click', () => runInstallRecovery(async () => {
  requireRecoverySuccess(await window.hak.installAdmin.resetCancel());
  closeInstallRecovery();
}));
$('installLock').addEventListener('click',async()=>{
  if(dangMo||installBusy||renewOpen)return;
  try { const r=await window.hak.installAdmin.lock(); $('installFeedback').textContent=r?.ok?'Đã khóa quyền quản trị.':(r?.error||'Chưa khóa được.'); await refreshInstall(); await taiDs(); }
  catch(_) { $('installFeedback').textContent='Không kết nối được với ứng dụng.'; }
});
function renewFeedback(message) { $('renewFeedback').textContent=message||''; }
function setRenewBusy(busy) {
  renewBusy=busy;
  for(const b of $('renewPanel').querySelectorAll('button')) b.disabled=busy;
}
function closeRenew() {
  renewOpen=false;$('renewPanel').hidden=true;$('renewWire').value='';
  $('renewCompany').textContent='';$('renewForm').reset();renewFeedback('');paintInstall();
}
async function startRenew(mst) {
  if(dangMo||installBusy||renewOpen||!installState?.unlocked)return;
  renewOpen=true;paintInstall();
  $('renewPanel').hidden=false;setRenewBusy(true);
  try {
    const r=await window.hak.renewal.request(mst);
    if(!r?.ok){closeRenew();say(r?.error||'Không tạo được yêu cầu gia hạn.');return;}
    $('renewCompany').textContent=r.ten+' · MST '+r.mst;
    $('renewWire').value=r.wire;
    renewFeedback('Gửi mã yêu cầu cho HAK để nhận giấy phép mới.');
  } catch(_) {closeRenew();say('Không kết nối được với ứng dụng.');}
  finally{setRenewBusy(false);}
}
$('renewCopy').addEventListener('click',async()=>{
  if(!renewOpen||renewBusy)return;
  try{const r=await window.hak.renewal.copy();renewFeedback(r?.ok?'Đã sao chép mã yêu cầu.':r?.error);}
  catch(_){renewFeedback('Không sao chép được mã yêu cầu.');}
});
$('renewCancel').addEventListener('click',async()=>{
  if(!renewOpen||renewBusy)return;
  setRenewBusy(true);
  try{const r=await window.hak.renewal.cancel();if(r?.ok)closeRenew();else renewFeedback(r?.error);}
  catch(_){renewFeedback('Không hủy được yêu cầu.');}
  finally{setRenewBusy(false);}
});
$('renewForm').addEventListener('submit',async ev=>{
  ev.preventDefault();
  if(!renewOpen||renewBusy)return;
  const file=$('renewFile').files[0],reply=$('renewReply').value.trim();
  if(!file||file.size>32768||!reply){renewFeedback('Chọn file .haksetup tối đa 32 KB và nhập mã HAKA4.');return;}
  setRenewBusy(true);
  try{
    const r=await window.hak.renewal.submit(reply,new Uint8Array(await file.arrayBuffer()));
    if(r?.ok){closeRenew();await taiDs();say('Đã gia hạn giấy phép. Dữ liệu và tài khoản giữ nguyên.',true);}
    else renewFeedback(r?.error||'Không gia hạn được giấy phép.');
  }catch(_){renewFeedback('Không kết nối được với ứng dụng.');}
  finally{setRenewBusy(false);}
});
themBtn.disabled=true;
refreshInstall().then(taiDs).catch(()=>say('Không mở được màn chọn công ty.'));
