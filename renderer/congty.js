'use strict';
/* Màn chọn công ty: danh sách công ty trên máy (tên, MST, thư mục dữ liệu, lần dùng cuối, tình trạng), Mở công ty, Thêm công ty (nhập giấy phép mới). */
const $ = id => document.getElementById(id);
const dsEl = $('dsCongTy'), fb = $('ctFeedback'), moBtn = $('moBtn'), themBtn = $('themBtn');
const say = (text, ok) => { fb.textContent = text || ''; fb.className = ok ? 'ok' : ''; };
let chon = '', dangMo = false, installState = null, companyCount = null, installBusy = false;
function canManage() { return !!installState && (installState.unlocked || (installState.mode === 'setup' && companyCount === 0)); }
function paintInstall() {
  $('installPanel').hidden = false;
  $('installLogin').hidden = installState?.mode !== 'account' || !!installState.unlocked;
  $('installLock').hidden = !installState?.unlocked;
  $('installHint').textContent = installState?.unlocked ? 'Đã mở quyền quản trị bản cài.' : installState?.mode === 'setup' ? 'Chưa thiết lập quản trị bản cài. Mở công ty và vào Cài đặt → Tài khoản để thiết lập.' : installState?.mode === 'account' ? 'Đăng nhập để thêm công ty hoặc đổi thư mục.' : 'Không đọc được cấu hình quản trị bản cài.';
  themBtn.disabled = dangMo || installBusy || !canManage();
  for(const b of dsEl.querySelectorAll('.doiThuMuc')) b.disabled = dangMo || installBusy || !installState?.unlocked;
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
  moBtn.disabled = dangMo || !chon;
}
function ve(r) {
  dsEl.replaceChildren();
  if (r.loi) { $('dsLoi').textContent = r.loi; $('dsLoi').hidden = false; }
  else if (r.hong) { $('dsLoi').textContent = 'Danh sách công ty (' + r.dsFile + ') bị hỏng. Đã giữ bản .bad; bấm Thêm công ty để nhập lại giấy phép.'; $('dsLoi').hidden = false; }
  if (!r.items.length) { dsEl.append(el('p', 'rong', 'Chưa có công ty nào trong danh sách. Bấm Thêm công ty để nhập giấy phép của công ty.')); chonMuc(''); return; }
  for (const it of r.items) {
    const m = el('label', 'muc'); m.dataset.mst = it.mst;
    const radio = el('input'); radio.type = 'radio'; radio.name = 'congTy'; radio.value = it.mst;
    const tt = tinhTrang(it);
    const ttEl = el('span', 'tt ' + (tt.ok ? 'ok' : 'loi'), 'Tình trạng: ' + tt.text);
    if (it.lyDoGp) ttEl.title = it.lyDoGp;
    m.append(radio, el('span', 'ten', it.ten || '(chưa có tên)'),
      el('span', 'phu', 'MST ' + (it.mstHien || it.mst) + ' · Dùng lần cuối: ' + ngay(it.lastUsed)),
      el('span', 'path', it.chuaRo ? 'Chưa rõ thư mục dữ liệu (danh sách được dựng lại từ giấy phép)' : it.dataDir + (it.macDinh ? ' (mặc định)' : '')), ttEl);
    const doiBtn = el('button', 'link doiThuMuc' + (it.chuaRo ? ' canChon' : ''), 'Đổi thư mục…'); doiBtn.type = 'button'; doiBtn.dataset.mst = it.mst;
    doiBtn.title = 'Thư mục dữ liệu của công ty đã dời chỗ (ổ khác, đổi tên): chọn thư mục mới chứa file hakqn.sqlite của công ty này';
    doiBtn.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); doiThuMuc(it.mst); });
    m.append(doiBtn);
    m.addEventListener('click', () => chonMuc(it.mst));
    m.addEventListener('dblclick', () => { chonMuc(it.mst); mo(); });
    dsEl.append(m);
  }
  const giu = r.items.some(x => x.mst === chon) ? chon : r.items.some(x => x.mst === r.active) ? r.active : r.items[0].mst;   // công ty dùng lần trước chọn sẵn
  chonMuc(giu);
}
async function taiDs() {
  dsEl.dataset.dangTai = '1';
  try {
    const r = await window.hak.congTy.ds();
    if (!r?.ok) { say(r?.error || 'Không đọc được danh sách công ty.'); return; }
    companyCount = r.loi || r.hong ? null : r.items.length;
    ve(r);
    paintInstall();
  } finally { delete dsEl.dataset.dangTai; }
}
async function mo() {
  if (!chon || dangMo) return;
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
  if (dangMo || !installState?.unlocked) return;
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
moBtn.addEventListener('click', mo);
themBtn.addEventListener('click', async () => {
  if (dangMo || !canManage()) return;
  themBtn.disabled = true;
  try { const r = await window.hak.congTy.them(); if (r?.ok) return; say(r?.error || 'Chưa mở được màn nhập giấy phép.'); }
  catch (_) { say('Chưa kết nối được với ứng dụng. Hãy thử lại.'); }
  paintInstall();
});
$('thoatBtn').addEventListener('click', () => { window.hak.license.quit(); });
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
  } catch(_) { $('installFeedback').textContent='Không kết nối được với ứng dụng.'; }
  finally { form.reset();button.disabled=false;installBusy=false;paintInstall(); }
});
$('installLock').addEventListener('click',async()=>{
  if(dangMo||installBusy)return;
  try { const r=await window.hak.installAdmin.lock(); $('installFeedback').textContent=r?.ok?'Đã khóa quyền quản trị.':(r?.error||'Chưa khóa được.'); await refreshInstall(); }
  catch(_) { $('installFeedback').textContent='Không kết nối được với ứng dụng.'; }
});
themBtn.disabled=true;
Promise.all([refreshInstall(),taiDs()]).catch(()=>say('Không mở được màn chọn công ty.'));
