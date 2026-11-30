'use strict';
/* Đặt chính sách khóa cấp phép của bản đóng gói (src/license-policy.json):
 *   node scripts/license-policy.js official   → khóa công khai Ed25519 chính thức của HAK, qa=false (bản PHÁT HÀNH, mặc định trong git)
 *   node scripts/license-policy.js qa         → khóa thử, qa=true: app BỎ QUA kiểm tra cấp phép. CHỈ dùng để chạy kiểm thử cài đặt trên CI
 *                                              (cài, mở, nâng cấp từ bản cũ...). Bản QA không bao giờ được phát hành.
 *   node scripts/license-policy.js check      → thoát mã 0 nếu file hiện tại là chính sách chính thức (CI chặn bản phát hành nếu khác)
 *   node scripts/license-policy.js asar <app.asar> → như check nhưng đọc chính sách bên trong gói đã đóng (bộ cài phát hành)
 * Khóa chính thức lấy từ HAK_AI_AGENT_CONTROL_CENTER/config/licensing/HAK-PublicKey.jwk; đối chiếu SHA-256 của 32 byte giải mã trường x. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILE = path.join(__dirname, '..', 'src', 'license-policy.json');
const OFFICIAL_X = 'aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E';
const OFFICIAL_SHA256 = 'd30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a';
const QA_X = 'nEKtcCLwOJ-I-ULxSyZy4pdExY3ckt9RVIal6MQOY48';   // khóa thử (khóa riêng không còn ý nghĩa: bản QA bỏ qua kiểm tra)
// batBuocCongTy: giấy phép không có thông tin công ty bị chặn (mặc định false). Giữ giá trị đang có khi đóng gói lại.
const cuBatBuoc = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')).batBuocCongTy === true; } catch (e) { return false; } };
const sha = x => crypto.createHash('sha256').update(Buffer.from(x, 'base64url')).digest('hex');

const mode = process.argv[2];
if (sha(OFFICIAL_X) !== OFFICIAL_SHA256) { console.error('Khóa chính thức trong script không khớp SHA-256 đã công bố'); process.exit(1); }
if (mode === 'official') fs.writeFileSync(FILE, JSON.stringify({publicKey: OFFICIAL_X, publicKeySha256: OFFICIAL_SHA256, qa: false, batBuocCongTy: cuBatBuoc()}, null, 2) + '\n');
else if (mode === 'qa') fs.writeFileSync(FILE, JSON.stringify({publicKey: QA_X, publicKeySha256: sha(QA_X), qa: true, batBuocCongTy: cuBatBuoc()}, null, 2) + '\n');
else if (mode === 'check') {
  const p = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (p.qa !== false || p.publicKey !== OFFICIAL_X || sha(p.publicKey) !== OFFICIAL_SHA256) { console.error('Chính sách cấp phép KHÔNG phải bản chính thức: ' + JSON.stringify(p)); process.exit(1); }
  console.log('Chính sách cấp phép chính thức: khóa HAK SHA-256 ' + sha(p.publicKey) + ', qa=false');
} else if (mode === 'asar') {   // kiểm tra chính sách nằm TRONG gói đã đóng (resources/app.asar): bản phát hành phải mang khóa chính thức, qa=false
  const file = process.argv[3];
  if (!file || !fs.existsSync(file)) { console.error('Không thấy app.asar: ' + file); process.exit(1); }
  const p = JSON.parse(require('@electron/asar').extractFile(file, 'src/license-policy.json').toString('utf8'));
  if (p.qa !== false || p.publicKey !== OFFICIAL_X || sha(p.publicKey) !== OFFICIAL_SHA256) { console.error('Gói ' + file + ' KHÔNG mang chính sách chính thức: ' + JSON.stringify(p)); process.exit(1); }
  console.log('Gói ' + path.basename(file) + ': khóa HAK chính thức SHA-256 ' + sha(p.publicKey) + ', qa=false');
}
else { console.error('Dùng: node scripts/license-policy.js official|qa|check|asar <app.asar>'); process.exit(2); }
if (mode !== 'check' && mode !== 'asar') console.log('Đã ghi ' + path.relative(process.cwd(), FILE) + ' (' + mode + ')');
