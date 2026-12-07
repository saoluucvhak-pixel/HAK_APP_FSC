'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const CP = require('../src/capphep');
const {GiayPhep} = require('../src/giayphep');
const {maMay, bangBam, chuanHoa} = require('../src/mamay');
const {taoKhoaThu, maPhanHoi, taoFile, b64} = require('./helpers/hak-issuer');

const PRODUCT = 'com.hakgroup.hakqn', MAY = b64(crypto.randomBytes(16)), KHOA = taoKhoaThu();
const OFFICIAL_X = 'aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E', OFFICIAL_SHA256 = 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a';
const nowS = () => Math.floor(Date.now() / 1000);
const open = (file, session, over = {}) => CP.moFile(file, {issuer: KHOA.publicKey, session, machine: MAY, product: PRODUCT, ...over});
const loi = (fn, code) => assert.throws(fn, e => e instanceof CP.LoiCapPhep && (!code || e.code === code), 'phải báo LoiCapPhep' + (code ? ' ' + code : ''));

test('khóa công khai chính thức của HAK: SHA-256 của 32 byte x khớp giá trị đã công bố; chính sách bản phát hành là qa=false', () => {
  const policy = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'license-policy.json'), 'utf8'));
  assert.equal(policy.publicKey, OFFICIAL_X);
  assert.equal(policy.qa, false, 'file chính sách trong git phải là bản phát hành (qa=false); bản QA chỉ sinh trên CI');
  const bytes = Buffer.from(policy.publicKey, 'base64url');
  assert.equal(bytes.length, 32);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), OFFICIAL_SHA256);
  assert.equal(policy.publicKeySha256, OFFICIAL_SHA256);
});

test('mã yêu cầu HAK4.: đúng định dạng, trường product/machine/nonce/key, mỗi phiên mới có nonce và khóa mới', () => {
  const a = CP.phienMoi(PRODUCT, MAY), b = CP.phienMoi(PRODUCT, MAY);
  assert.ok(a.wire.startsWith('HAK4.') && a.wire.length <= 1024 && /^[A-Za-z0-9_.-]+$/.test(a.wire));
  const json = Buffer.from(a.wire.slice(5), 'base64url').toString('utf8');
  assert.deepEqual(Object.keys(JSON.parse(json)), ['product', 'machine', 'nonce', 'key'], 'thứ tự trường như bản tham chiếu');
  const r = CP.docMaYeuCau(a.wire);
  assert.equal(r.product, PRODUCT); assert.equal(r.machine, MAY);
  assert.equal(Buffer.from(r.nonce, 'base64url').length, 16); assert.equal(Buffer.from(r.key, 'base64url').length, 32);
  assert.notEqual(a.wire, b.wire); assert.notEqual(a.secret, b.secret);
  assert.notEqual(CP.docMaYeuCau(a.wire).nonce, CP.docMaYeuCau(b.wire).nonce);
  assert.equal(Buffer.from(a.secret, 'base64url').length, 32, 'khóa riêng X25519 32 byte');
  // khóa công khai trong mã yêu cầu đúng là khóa công khai của khóa riêng đang giữ
  const priv = crypto.createPrivateKey({key: {kty: 'OKP', crv: 'X25519', d: a.secret, x: r.key}, format: 'jwk'});
  assert.equal(priv.export({format: 'jwk'}).x, r.key);
});

test('mã yêu cầu: từ chối mã app lạ, mã máy sai độ dài', () => {
  loi(() => CP.phienMoi('baocaongay', MAY));
  loi(() => CP.phienMoi('com.hakgroup.', MAY));
  loi(() => CP.phienMoi(PRODUCT, 'abc'));
  loi(() => CP.docMaYeuCau('HAK3.xxx'));
  loi(() => CP.docMaYeuCau('HAK4.' + 'A'.repeat(1100)));
});

test('luồng đúng: mã HAKA4. + file .haksetup → mở được, cấu hình {} được chấp nhận; cấu hình có trường vẫn giữ nguyên', () => {
  const s = CP.phienMoi(PRODUCT, MAY);
  CP.kiemTraPhanHoi(maPhanHoi(s.wire, KHOA), KHOA.publicKey, s);
  const r = open(taoFile(s.wire, KHOA), s);
  assert.deepEqual(r.config, {});
  assert.ok(r.expiresAt > nowS());
  const r2 = open(taoFile(s.wire, KHOA, {config: {ghiChu: 'abc', soMay: 3}}), s);
  assert.deepEqual(r2.config, {ghiChu: 'abc', soMay: 3});
  CP.kiemTraPhanHoi('  ' + maPhanHoi(s.wire, KHOA).replace(/(.{20})/g, '$1\n ') + ' \n', KHOA.publicKey, s);   // dán có xuống dòng/khoảng trắng vẫn nhận
});

test('mã phản hồi HAKA4.: từ chối sai tiền tố, khóa khác, yêu cầu khác, chữ ký bị sửa, sai độ dài', () => {
  const s = CP.phienMoi(PRODUCT, MAY), other = CP.phienMoi(PRODUCT, MAY), khac = taoKhoaThu();
  const dung = maPhanHoi(s.wire, KHOA);
  loi(() => CP.kiemTraPhanHoi(dung.replace('HAKA4.', 'HAKA3.'), KHOA.publicKey, s));
  loi(() => CP.kiemTraPhanHoi(maPhanHoi(s.wire, khac), KHOA.publicKey, s), 'SIGNATURE');
  loi(() => CP.kiemTraPhanHoi(maPhanHoi(other.wire, KHOA), KHOA.publicKey, s), 'SIGNATURE');
  loi(() => CP.kiemTraPhanHoi(dung.slice(0, -4), KHOA.publicKey, s));
  const bytes = Buffer.from(dung.slice(6), 'base64url'); bytes[10] ^= 1;
  loi(() => CP.kiemTraPhanHoi('HAKA4.' + b64(bytes), KHOA.publicKey, s), 'SIGNATURE');
  loi(() => CP.kiemTraPhanHoi('', KHOA.publicKey, s));
});

test('file .haksetup: từ chối máy khác, mã app khác, yêu cầu cũ, hết hạn, chưa hiệu lực', () => {
  const s = CP.phienMoi(PRODUCT, MAY), cu = CP.phienMoi(PRODUCT, MAY);
  const file = taoFile(s.wire, KHOA);
  loi(() => open(file, s, {machine: b64(crypto.randomBytes(16))}), 'OTHER_MACHINE');
  loi(() => open(file, s, {product: 'com.hakgroup.baocaongay'}), 'OTHER_PRODUCT');
  loi(() => open(taoFile(cu.wire, KHOA), s), 'OTHER_REQUEST');          // phản hồi của yêu cầu cũ
  loi(() => open(taoFile(s.wire, KHOA, {expiresAt: nowS() - 10, issuedAt: nowS() - 100}), s), 'EXPIRED');
  loi(() => open(taoFile(s.wire, KHOA, {issuedAt: nowS() + 3600, expiresAt: nowS() + 7200}), s), 'EXPIRED');
  loi(() => open(taoFile(s.wire, KHOA, {issuedAt: nowS() - 10, expiresAt: nowS() - 10}), s), 'EXPIRED');
  loi(() => open(file, s, {now: nowS() + 200 * 86400}), 'EXPIRED');       // đồng hồ đã qua hạn
  open(file, s, {now: nowS() + 80 * 86400});                              // còn hạn thì mở được
});

test('file .haksetup: chữ ký/body/định dạng bị sửa, khóa HAK khác, file quá lớn hoặc rỗng', () => {
  const s = CP.phienMoi(PRODUCT, MAY), khac = taoKhoaThu();
  const file = taoFile(s.wire, KHOA), env = JSON.parse(file.toString('utf8'));
  loi(() => open(taoFile(s.wire, khac), s), 'SIGNATURE');
  loi(() => open(Buffer.from(JSON.stringify({...env, body: env.body.slice(0, -2) + 'AA'})), s), 'SIGNATURE');
  const sig = Buffer.from(env.signature, 'base64url'); sig[0] ^= 0xff;
  loi(() => open(Buffer.from(JSON.stringify({...env, signature: b64(sig)})), s), 'SIGNATURE');
  loi(() => open(taoFile(s.wire, KHOA, {format: 'haksetup-ed25519-v3'}), s));
  loi(() => open(Buffer.from('{"format":"haksetup-ed25519-v4"}'), s));
  loi(() => open(Buffer.from('không phải json'), s));
  loi(() => open(Buffer.alloc(0), s));
  loi(() => open(Buffer.alloc(40000, 65), s));
  loi(() => open(Buffer.from('[]'), s));
});

test('giải mã: ciphertext bị sửa (dù chữ ký đúng), AAD/khóa khác, tải trọng không phải đối tượng → từ chối', () => {
  const s = CP.phienMoi(PRODUCT, MAY);
  loi(() => open(taoFile(s.wire, KHOA, {mutate: st => { const c = Buffer.from(st.ciphertext, 'base64url'); c[0] ^= 1; st.ciphertext = b64(c); return st; }}), s), 'DECRYPT');
  loi(() => open(taoFile(s.wire, KHOA, {mutate: st => { st.iv = b64(crypto.randomBytes(12)); return st; }}), s), 'DECRYPT');
  loi(() => open(taoFile(s.wire, KHOA, {mutate: st => { st.ephemeral = b64(crypto.randomBytes(32)); return st; }}), s), 'DECRYPT');
  loi(() => open(taoFile(s.wire, KHOA, {mutate: st => { st.ciphertext = b64(crypto.randomBytes(8)); return st; }}), s));
  loi(() => open(taoFile(s.wire, KHOA, {plaintext: '[1,2]'}), s));
  loi(() => open(taoFile(s.wire, KHOA, {plaintext: 'null'}), s));
  loi(() => open(taoFile(s.wire, KHOA, {plaintext: '{"a":'}), s));
  loi(() => open(taoFile(s.wire, KHOA, {mutate: st => { st.issuedAt = '1'; return st; }}), s), 'EXPIRED');
  // khóa riêng của phiên khác không giải mã được file của phiên này (kể cả khi đối chiếu mã yêu cầu bị thay)
  const khac = CP.phienMoi(PRODUCT, MAY);
  loi(() => open(taoFile(s.wire, KHOA), {wire: s.wire, secret: khac.secret}), 'INVALID');
});

test('Base64URL nghiêm ngặt: từ chối đệm "=", ký tự + /, và dạng không chuẩn tắc', () => {
  loi(() => CP.decode('AAAA=', 3)); loi(() => CP.decode('AA+A', 3)); loi(() => CP.decode('AA/A', 3));
  loi(() => CP.decode('AAB', 2));            // bit thừa cuối khác 0 → mã hóa lại không trùng
  loi(() => CP.decode('', 0)); loi(() => CP.decode(null, 0)); loi(() => CP.decode('AAAA', 4));
  assert.deepEqual(CP.decode('AAAA', 3), Buffer.alloc(3));
});

/* ---- GiayPhep: lưu trữ được bảo vệ + kiểm tra lại mỗi lần chạy ---- */
const protectGia = s => { const k = Buffer.alloc(32, 7), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv); const d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]); };
const unprotectGia = b => { const k = Buffer.alloc(32, 7), d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); };
function gp(t, over = {}) {
  const dir = over.dir || fs.mkdtempSync(path.join(os.tmpdir(), 'hak-giayphep-'));
  if (!over.dir) t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  return new GiayPhep({dir, product: PRODUCT, tenHienThi: 'HAKQN thử', issuer: KHOA.publicKey, protect: protectGia, unprotect: unprotectGia, layMaMay: async () => MAY, ...over});
}

test('GiayPhep: chưa kích hoạt → khóa; kích hoạt đủ mã + file → mở; mở lại (tiến trình mới) vẫn hợp lệ; file lưu ở dạng đã bảo vệ', async t => {
  const a = gp(t);
  assert.equal((await a.kiemTra()).valid, false); assert.equal(a.status().code, 'MISSING'); assert.equal(a.valid, false);
  const {wire, tenApp} = await a.taoYeuCau();
  assert.equal(tenApp, 'HAKQN thử');
  const r = await a.nhan(maPhanHoi(wire, KHOA), taoFile(wire, KHOA));
  assert.equal(r.ok, true); assert.equal(a.valid, true); assert.equal(a.pending, null);
  const raw = fs.readFileSync(a.file);
  assert.ok(!raw.toString('latin1').includes('HAK4.') && !raw.toString('latin1').includes('haksetup'), 'không lưu dạng thường');
  const b = gp(t, {dir: a.dir});                         // khởi động lại
  assert.equal((await b.kiemTra()).valid, true);
  assert.ok(b.status().expiresAt);
});

test('GiayPhep: thiếu mã phản hồi hoặc thiếu/sai file → KHÔNG mở khóa', async t => {
  const a = gp(t), {wire} = await a.taoYeuCau(), file = taoFile(wire, KHOA);
  assert.equal((await a.nhan('', file)).ok, false);
  assert.equal((await a.nhan('HAKA4.', file)).ok, false);
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), Buffer.alloc(0))).ok, false);
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), Buffer.from('{}'))).ok, false);
  assert.equal((await a.nhan(maPhanHoi(wire, taoKhoaThu()), file)).ok, false, 'mã phản hồi do khóa lạ ký');
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), taoFile(wire, taoKhoaThu()))).ok, false, 'file do khóa lạ ký');
  assert.equal(a.valid, false); assert.equal(fs.existsSync(a.file), false, 'không ghi gì khi thất bại');
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), file)).ok, true, 'cặp đúng vẫn nhận được sau các lần thử sai');
});

test('GiayPhep: yêu cầu mới thay yêu cầu cũ — phản hồi của yêu cầu cũ bị từ chối; chưa có yêu cầu thì từ chối', async t => {
  const a = gp(t);
  assert.equal((await a.nhan('x', Buffer.from('y'))).ok, false);
  const cu = await a.taoYeuCau(), moi = await a.taoYeuCau();
  assert.notEqual(cu.wire, moi.wire);
  const r = await a.nhan(maPhanHoi(cu.wire, KHOA), taoFile(cu.wire, KHOA));
  assert.equal(r.ok, false);
  assert.equal((await a.nhan(maPhanHoi(moi.wire, KHOA), taoFile(moi.wire, KHOA))).ok, true);
});

test('GiayPhep: kiểm tra lại mỗi lần chạy — hết hạn, máy khác, mã app khác, bị sửa/hỏng, khác tài khoản Windows → khóa lại', async t => {
  const a = gp(t), {wire} = await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), taoFile(wire, KHOA, {expiresAt: nowS() + 3600}))).ok, true);
  assert.equal((await gp(t, {dir: a.dir}).kiemTra()).valid, true);
  const het = gp(t, {dir: a.dir, now: () => (nowS() + 7200) * 1000});
  assert.equal((await het.kiemTra()).valid, false); assert.equal(het.status().code, 'EXPIRED');
  const may = gp(t, {dir: a.dir, layMaMay: async () => b64(crypto.randomBytes(16))});
  assert.equal((await may.kiemTra()).valid, false); assert.equal(may.status().code, 'OTHER_MACHINE');
  const app = gp(t, {dir: a.dir, product: 'com.hakgroup.khac'});
  assert.equal((await app.kiemTra()).valid, false);
  const khoa = gp(t, {dir: a.dir, issuer: taoKhoaThu().publicKey});
  assert.equal((await khoa.kiemTra()).valid, false); assert.equal(khoa.status().code, 'SIGNATURE');
  const loiMay = gp(t, {dir: a.dir, layMaMay: async () => { throw new Error('không đọc được'); }});
  assert.equal((await loiMay.kiemTra()).valid, false); assert.equal(loiMay.status().code, 'MACHINE');
  const khacUser = gp(t, {dir: a.dir, unprotect: () => { throw new Error('khác tài khoản'); }});
  assert.equal((await khacUser.kiemTra()).valid, false); assert.equal(khacUser.status().code, 'UNREADABLE');
  const raw = fs.readFileSync(a.file); raw[40] ^= 1; fs.writeFileSync(a.file, raw);
  assert.equal((await gp(t, {dir: a.dir}).kiemTra()).valid, false);
  fs.writeFileSync(a.file, Buffer.alloc(0));
  assert.equal((await gp(t, {dir: a.dir}).kiemTra()).valid, false);
  fs.rmSync(a.file);
  assert.equal(gp(t, {dir: a.dir}).status().code, 'MISSING');
});

test('GiayPhep: bản chép sang máy khác (file giấy phép + cùng tài khoản) bị từ chối vì mã máy hiện tại khác', async t => {
  const a = gp(t), {wire} = await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(wire, KHOA), taoFile(wire, KHOA))).ok, true);
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-giayphep2-')); t.after(() => fs.rmSync(dir2, {recursive: true, force: true}));
  fs.copyFileSync(a.file, path.join(dir2, 'license.haklic'));
  const may2 = gp(t, {dir: dir2, layMaMay: async () => b64(crypto.randomBytes(16))});
  assert.equal((await may2.kiemTra()).valid, false);
});

test('GiayPhep: không có vùng lưu trữ bảo vệ → không lưu, không mở khóa', async t => {
  const a = gp(t, {protect: undefined}), {wire} = await a.taoYeuCau();
  const r = await a.nhan(maPhanHoi(wire, KHOA), taoFile(wire, KHOA));
  assert.equal(r.ok, false); assert.equal(a.valid, false); assert.equal(fs.existsSync(a.file), false);
});

test('GiayPhep: bypass (chỉ bản QA / chạy từ mã nguồn) báo hợp lệ và ghi rõ là bypass', async t => {
  const a = gp(t, {bypass: true});
  assert.equal(a.valid, true); assert.equal(a.status().bypass, true);
  assert.equal((await a.kiemTra()).valid, true);
});

/* ---- Mã máy ---- */
test('mã máy: thuật toán đúng bản tham chiếu (SHA-256 của "hak-device-v1\\n"+máy+"\\n"+sê-ri, 16 byte đầu, Base64URL)', async () => {
  const expect = crypto.createHash('sha256').update('hak-device-v1\nABC-123\nSN42', 'utf8').digest().subarray(0, 16).toString('base64url');
  assert.equal(bangBam('ABC-123', 'SN42'), expect);
  assert.equal(Buffer.from(bangBam('a', ''), 'base64url').length, 16);
  const calls = [];
  const exec = async (file, args) => {
    calls.push(file);
    if (/reg\.exe$/i.test(file)) return '\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography\r\n    MachineGuid    REG_SZ    abc-123\r\n';
    return 'To be filled by O.E.M.\r\nDEFAULT STRING\r\nsn42\r\n';   // hai nguồn đầu là giá trị giả → dùng sê-ri đĩa
  };
  const id = await maMay({platform: 'win32', exec});
  assert.equal(id, bangBam('ABC-123', 'SN42'));
  assert.equal(await maMay({platform: 'win32', exec}), id, 'ổn định giữa các lần tính');
  assert.ok(calls.some(c => /reg\.exe$/i.test(c)) && calls.some(c => /powershell\.exe$/i.test(c)));
  const noSerial = async f => (/reg\.exe$/i.test(f) ? 'MachineGuid REG_SZ abc-123' : null);
  assert.equal(await maMay({platform: 'win32', exec: noSerial}), bangBam('ABC-123', ''), 'không đọc được sê-ri: dùng chuỗi rỗng như bản tham chiếu');
  await assert.rejects(maMay({platform: 'win32', exec: async () => null}), /định danh Windows/);
  await assert.rejects(maMay({platform: 'win32', exec: async f => (/reg\.exe$/i.test(f) ? 'MachineGuid REG_SZ 00000000-0000-0000-0000-000000000000' : '')}), /định danh Windows/);
});

test('mã máy: chuẩn hóa bỏ giá trị giả của nhà sản xuất; máy thật (Linux CI) tính được và ổn định', async () => {
  for (const v of ['', '  ', '0000', 'FFFF', '0-0', 'F-F', 'Default string', 'To be filled by O.E.M.', 'unknown', 'None', 'Not Specified', 'System Serial Number', null, undefined])
    assert.equal(chuanHoa(v), null, String(v));
  assert.equal(chuanHoa(' ab-1 '), 'AB-1');
  if (process.platform === 'linux' && (fs.existsSync('/etc/machine-id') || fs.existsSync('/var/lib/dbus/machine-id'))) {
    const x = await maMay(), y = await maMay();
    assert.equal(x, y); assert.equal(Buffer.from(x, 'base64url').length, 16);
  }
});


test('renewal: signed candidate must pass company and expiry checks before replacing old license', async t => {
  const a=gp(t), mst='4001234567', oldEnd=nowS()+86400;
  const old=await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(old.wire,KHOA),taoFile(old.wire,KHOA,{config:{mst},expiresAt:oldEnd}))).ok,true);
  const bytes=fs.readFileSync(a.file);
  const next=await a.taoYeuCau(), reply=maPhanHoi(next.wire,KHOA), end=oldEnd+86400;
  const check=(cfg,expiry)=>cfg.mst!==mst?{ok:false,code:'GP_LECH_MST'}:expiry<oldEnd?{ok:false,code:'GP_NGAN_HON'}:{ok:true};
  const signed=(config,expiresAt)=>taoFile(next.wire,KHOA,{config,expiresAt});
  assert.equal((await a.nhan(reply,signed({mst:'0309999999'},end),check)).code,'GP_LECH_MST');
  assert.equal((await a.nhan(reply,signed({mst},oldEnd-60),check)).code,'GP_NGAN_HON');
  assert.equal((await a.nhan(maPhanHoi(next.wire,taoKhoaThu()),signed({mst},end),check)).ok,false);
  assert.deepEqual(fs.readFileSync(a.file),bytes);
  assert.equal(a.trangThai.expiresAt,oldEnd);
  const originalProtect=a.protect;
  a.protect=()=>{throw Error('simulated storage failure');};
  assert.equal((await a.nhan(reply,signed({mst},end),check)).ok,false);
  assert.deepEqual(fs.readFileSync(a.file),bytes);
  a.protect=originalProtect;
  const candidate=signed({mst},end);
  assert.equal((await a.nhan(reply,candidate,check)).ok,true);
  assert.equal((await a.nhan(reply,candidate,check)).ok,false);
  const reopened=gp(t,{dir:a.dir});
  assert.equal((await reopened.kiemTra()).valid,true);
  assert.equal(reopened.trangThai.expiresAt,end);
  assert.deepEqual(reopened.config,{mst});
});


test('recovery verification is single-use even with concurrent submissions and does not replace license', async t=>{
  const a=gp(t), initial=await a.taoYeuCau();
  assert.equal((await a.nhan(maPhanHoi(initial.wire,KHOA),taoFile(initial.wire,KHOA))).ok,true);
  const before=fs.readFileSync(a.file);
  const req=await a.taoYeuCauDatLai();
  const reply=maPhanHoi(req.wire,KHOA),file=taoFile(req.wire,KHOA);
  const results=await Promise.all([a.xacMinhDatLai(reply,file),a.xacMinhDatLai(reply,file)]);
  assert.equal(results.filter(x=>x.ok).length,1);
  assert.equal((await a.xacMinhDatLai(reply,file)).ok,false);
  assert.deepEqual(fs.readFileSync(a.file),before);
});
test('recovery request replaced during verification cannot grant approval',async t=>{
  const a=gp(t), req=await a.taoYeuCauDatLai();
  let finish;
  a.layMaMay=()=>new Promise(resolve=>{finish=resolve;});
  const result=a.xacMinhDatLai(maPhanHoi(req.wire,KHOA),taoFile(req.wire,KHOA));
  a.pendingReset=null;
  finish(MAY);
  assert.equal((await result).code,'SESSION_CHANGED');
  assert.equal(fs.existsSync(a.file),false);
});

/* ---- Lệch đồng hồ giữa nơi cấp (trình duyệt) và máy xác minh: dung sai 120 s CHỈ cho issuedAt ở tương lai ---- */
test('issuedAt: dung sai 120 giây quanh mốc now — -121,-120,-119,0,+119,+120 hợp lệ; +121 bị từ chối', () => {
  assert.equal(CP.CLOCK_SKEW_SEC, 120);
  const NOW = 1_800_000_000;   // giờ xác minh cố định (UTC, giây Unix) — không chờ đồng hồ thật
  for (const [delta, hopLe] of [[-121, true], [-120, true], [-119, true], [0, true], [119, true], [120, true], [121, false], [3600, false]]) {
    const s = CP.phienMoi(PRODUCT, MAY), wire = s.wire;
    const file = taoFile(wire, KHOA, {issuedAt: NOW + delta, expiresAt: NOW + 86400});
    if (hopLe) assert.equal(open(file, s, {now: NOW}).issuedAt, NOW + delta, 'delta ' + delta);
    else loi(() => open(file, s, {now: NOW}), 'EXPIRED');
  }
});

test('issuedAt: dung sai KHÔNG cộng vào hạn dùng — expiresAt = now hoặc now+1 hết hạn đúng theo expiresAt; đổi được ngay khi expiresAt = now+1', () => {
  const NOW = 1_800_000_000;
  const thu = (issuedAt, expiresAt) => { const s = CP.phienMoi(PRODUCT, MAY); return () => open(taoFile(s.wire, KHOA, {issuedAt, expiresAt}), s, {now: NOW}); };
  loi(thu(NOW - 10, NOW), 'EXPIRED');                 // hết hạn đúng lúc now: không được "bù" 120 s
  loi(thu(NOW - 10, NOW - 60), 'EXPIRED');            // hết hạn 60 s trước: vẫn bị từ chối dù < 120 s
  loi(thu(NOW - 10, NOW - 119), 'EXPIRED');
  loi(thu(NOW + 60, NOW + 60), 'EXPIRED');            // expiresAt <= issuedAt
  assert.equal(thu(NOW - 10, NOW + 1)().expiresAt, NOW + 1);
});

test('issuedAt: dung sai không nới các kiểm tra khác — sai chữ ký, sai mã yêu cầu, sai sản phẩm, sai máy, kiểu dữ liệu, phát lại vẫn bị từ chối', () => {
  const NOW = 1_800_000_000, s = CP.phienMoi(PRODUCT, MAY);
  const file = taoFile(s.wire, KHOA, {issuedAt: NOW + 100, expiresAt: NOW + 3600});
  assert.equal(open(file, s, {now: NOW}).issuedAt, NOW + 100);
  loi(() => open(taoFile(s.wire, taoKhoaThu(), {issuedAt: NOW + 100, expiresAt: NOW + 3600}), s, {now: NOW}));            // chữ ký của khóa lạ
  loi(() => open(taoFile(s.wire, KHOA, {issuedAt: NOW + 100, expiresAt: NOW + 3600, mutateBody: b => b.slice(0, -2) + 'AA'}), s, {now: NOW}));   // thân bị sửa
  const khac = CP.phienMoi(PRODUCT, MAY);
  loi(() => open(file, khac, {now: NOW}), 'OTHER_REQUEST');                                                                // phát lại sang phiên/nonce khác
  loi(() => open(file, s, {now: NOW, product: 'com.hakgroup.khac'}), 'OTHER_PRODUCT');
  loi(() => open(file, s, {now: NOW, machine: b64(crypto.randomBytes(16))}), 'OTHER_MACHINE');
  for (const bad of ['120', 1.5, null, NaN]) loi(() => open(taoFile(s.wire, KHOA, {mutate: x => ({...x, issuedAt: bad, expiresAt: NOW + 3600})}), s, {now: NOW}), 'EXPIRED');
});

test('issuedAt qua GiayPhep.nhan: file cấp bởi trình duyệt nhanh hơn 100 giây được kích hoạt; nhanh hơn 3 phút bị từ chối, không ghi giấy phép', async t => {
  const a = gp(t), {wire} = await a.taoYeuCau();
  const now = nowS();
  const nhanh = await a.nhan(maPhanHoi(wire, KHOA), taoFile(wire, KHOA, {issuedAt: now + 100, expiresAt: now + 86400}));
  assert.equal(nhanh.ok, true, JSON.stringify(nhanh));
  const b = gp(t), y = await b.taoYeuCau();
  const qua = await b.nhan(maPhanHoi(y.wire, KHOA), taoFile(y.wire, KHOA, {issuedAt: now + 180, expiresAt: now + 86400}));
  assert.equal(qua.ok, false); assert.equal(b.valid, false); assert.equal(fs.existsSync(b.file), false);
});
