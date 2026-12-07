'use strict';
/* Phân tích tham số dòng lệnh dùng chung cho các script QA ca thật (không gọi mạng, không đọc file).
 * spec = {lenh: {batBuoc: [...], tuyChon: [...], co: [...]}}; tham số dạng "--ten giatri" hoặc "--ten=giatri"; cờ không giá trị nằm trong `co`.
 * Từ chối tham số lạ (đặc biệt các tham số có vẻ là bí mật: --secret, --token, --password, --code ...) để bí mật không đi qua argv/lịch sử shell. */
const CAM = /(secret|token|password|passwd|matkhau|code|ma-kich-hoat|key|haksetup)/i;

function parseArgs(argv, spec) {
  const out = {lenh: null, opts: {}, loi: []};
  const args = Array.isArray(argv) ? argv.slice() : [];
  if (!args.length) { out.loi.push('Thiếu lệnh. Lệnh hợp lệ: ' + Object.keys(spec).join(', ') + '.'); return out; }
  const lenh = args.shift();
  if (!Object.prototype.hasOwnProperty.call(spec, lenh)) { out.loi.push('Lệnh không hợp lệ: ' + String(lenh).slice(0, 40) + '. Lệnh hợp lệ: ' + Object.keys(spec).join(', ') + '.'); return out; }
  out.lenh = lenh;
  const s = spec[lenh], batBuoc = s.batBuoc || [], tuyChon = s.tuyChon || [], co = s.co || [];
  while (args.length) {
    const a = args.shift();
    const m = /^--([a-z][a-z0-9-]*)(?:=(.*))?$/.exec(a);
    if (!m) { out.loi.push('Tham số không hợp lệ: ' + String(a).slice(0, 40)); continue; }
    const [, ten, inline] = m;
    if (co.includes(ten)) {
      if (inline !== undefined) out.loi.push('Cờ --' + ten + ' không nhận giá trị.'); else out.opts[ten] = true;
      continue;
    }
    if (!batBuoc.includes(ten) && !tuyChon.includes(ten)) {
      out.loi.push(CAM.test(ten) ? 'Không nhận --' + ten + ': bí mật (mã kích hoạt, khóa, mật khẩu, token) không được truyền qua dòng lệnh; dùng biến môi trường được ghi trong tài liệu.' : 'Tham số lạ: --' + ten);
      if (inline === undefined && args.length && !args[0].startsWith('--')) args.shift();
      continue;
    }
    let v = inline;
    if (v === undefined) { if (!args.length || args[0].startsWith('--')) { out.loi.push('Thiếu giá trị cho --' + ten + '.'); continue; } v = args.shift(); }
    if (v === '') { out.loi.push('Giá trị rỗng cho --' + ten + '.'); continue; }
    if (Object.prototype.hasOwnProperty.call(out.opts, ten)) { out.loi.push('Lặp --' + ten + '.'); continue; }
    out.opts[ten] = v;
  }
  for (const k of batBuoc) if (out.opts[k] === undefined) out.loi.push('Thiếu --' + k + '.');
  return out;
}

/* Che mọi giá trị bí mật (và dạng Base64/URL-encode đơn giản của chúng) khỏi một chuỗi trước khi in/ghi log. */
function redact(text, secrets) {
  let s = String(text == null ? '' : text);
  for (const v of (secrets || [])) {
    if (typeof v !== 'string' || v.length < 4) continue;
    for (const form of new Set([v, encodeURIComponent(v), Buffer.from(v).toString('base64')])) s = s.split(form).join('***');
  }
  return s.replace(/\b(ya29\.[\w-]{10,}|1\/\/[\w-]{20,}|GOCSPX-[\w-]{6,}|HAKA?4\.[\w-]{20,}|HAKRA?1\.[\w.-]{20,})/g, '***');
}

const che = (s, giu = 2) => { s = String(s || ''); return s.length <= giu ? '*'.repeat(s.length) : s.slice(0, giu) + '***'; };
const cheEmail = e => { const m = /^([^@]+)@(.+)$/.exec(String(e || '')); return m ? che(m[1], 2) + '@' + m[2] : che(e, 2); };

module.exports = {parseArgs, redact, che, cheEmail};
