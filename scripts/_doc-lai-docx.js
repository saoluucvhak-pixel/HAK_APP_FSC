'use strict';
/* ĐỌC LẠI (readback) một tài liệu .docx đã xuất thành cấu trúc so được (FSC-23/24/26/30):
 *   trang: khổ giấy, hướng, lề của từng section (w:sectPr) — bố cục in;
 *   bang: hình dạng từng bảng (số dòng, số ô từng dòng);
 *   phong / phongKieu / co: phông chữ trong thân và trong styles.xml, cỡ chữ dùng; canh: số đoạn theo từng kiểu canh lề;
 *   dau: ba đoạn không rỗng đầu tiên (quốc hiệu / tiêu đề), chan: chữ ở chân trang (mã biểu mẫu nếu có);
 *   doan: số đoạn; van: băm SHA-1 toàn bộ chữ theo đoạn (sau khi thay ngày hôm nay bằng <HOM_NAY>).
 * Chỉ ĐỌC: không sửa tài liệu. Dùng bởi scripts/so-ban-in.js --doclai và scripts/kiem-ban-in-chuan.js. */
const crypto = require('crypto');
const JSZip = require('jszip');
const p2 = n => String(n).padStart(2, '0');
function homNay(d) {
  d = d || new Date();
  const dd = p2(d.getDate()), mm = p2(d.getMonth() + 1), yy = d.getFullYear();
  return [dd + '/' + mm + '/' + yy, 'ngày ' + dd + ' tháng ' + mm + ' năm ' + yy, 'ngày ' + d.getDate() + ' tháng ' + (d.getMonth() + 1) + ' năm ' + yy];
}
const giaiMa = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function chuDoan(xml) { return giaiMa((xml.match(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>|<w:tab\/>|<w:br\/>/g) || []).map(t => t === '<w:tab/>' ? '\t' : t === '<w:br/>' ? '\n' : t.replace(/<[^>]+>/g, '')).join('')); }
/* ngay === false: không thay (tài liệu không in ngày hôm nay; ngày dữ liệu trùng hôm nay phải giữ nguyên chữ, nếu không bản chuẩn lệch đúng vào ngày đó) */
function chuanHoa(s, ngay) { if (ngay === false) return s; for (const h of homNay(ngay)) s = s.split(h).join('<HOM_NAY>'); return s; }
function thuocTinh(tag, ten) { const m = tag.match(new RegExp('w:' + ten + '="([^"]*)"')); return m ? m[1] : null; }
function docLaiXml(xml, chanXml, ngay, kieuXml) {
  const body = (xml.match(/<w:body>([\s\S]*)<\/w:body>/) || [, xml])[1];
  const doan = (body.match(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g) || []).map(p => chuanHoa(chuDoan(p), ngay));
  const trang = (xml.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/g) || []).map(s => {
    const sz = (s.match(/<w:pgSz[^>]*\/>/) || [''])[0], mar = (s.match(/<w:pgMar[^>]*\/>/) || [''])[0];
    return {w: thuocTinh(sz, 'w'), h: thuocTinh(sz, 'h'), huong: thuocTinh(sz, 'orient') || 'portrait',
      le: ['top', 'right', 'bottom', 'left'].map(k => thuocTinh(mar, k)).join(',')};
  });
  /* bảng lồng nhau: tách theo độ sâu để đếm đúng dòng / ô của bảng ngoài */
  const bang = []; const re = /<w:tbl>|<\/w:tbl>|<w:tr[ >]|<\/w:tr>|<w:tc>|<w:tc /g; let m, stack = [];
  while ((m = re.exec(body))) {
    const t = m[0];
    if (t === '<w:tbl>') stack.push({dong: []});
    else if (t === '</w:tbl>') { const b = stack.pop(); bang.push(b.dong.length + 'x[' + b.dong.join(',') + ']'); }
    else if (t.startsWith('<w:tr')) stack[stack.length - 1].dong.push(0);
    else if (t.startsWith('<w:tc')) { const b = stack[stack.length - 1]; b.dong[b.dong.length - 1]++; }
  }
  const tap = (r, k) => [...new Set((xml.match(r) || []).map(x => thuocTinh(x, k)).filter(Boolean))].sort();
  const canh = {}; (body.match(/<w:jc [^>]*\/>/g) || []).forEach(j => { const v = thuocTinh(j, 'val'); canh[v] = (canh[v] || 0) + 1; });
  const khongRong = doan.filter(d => d.trim());
  return {
    trang, bang, phong: tap(/<w:rFonts [^>]*\/>/g, 'ascii'), phongKieu: kieuXml ? [...new Set((kieuXml.match(/<w:rFonts [^>]*\/>/g) || []).map(x => thuocTinh(x, 'ascii')).filter(Boolean))].sort() : [], co: tap(/<w:sz [^>]*\/>/g, 'val'), canh,
    dau: khongRong.slice(0, 3), chan: (chanXml || []).map(c => chuanHoa(chuDoan(c), ngay).trim()).filter(Boolean),
    doan: doan.length, van: crypto.createHash('sha1').update(doan.join('\n')).digest('hex'),
  };
}
async function docLai(buf, ngay) {
  const d = await JSZip.loadAsync(buf);
  const xml = await d.file('word/document.xml').async('string');
  const chan = []; for (const n of Object.keys(d.files).filter(n => /^word\/footer\d*\.xml$/.test(n)).sort()) chan.push(await d.file(n).async('string'));
  const kieu = d.file('word/styles.xml') ? await d.file('word/styles.xml').async('string') : '';
  return docLaiXml(xml, chan, ngay, kieu);
}
/* So hai bản đọc lại: trả danh sách khác nhau theo từng tài liệu và từng trường (không chỉ “khác băm”) */
function soSanh(chuan, moi) {
  const khac = [], ten = [...new Set([...Object.keys(chuan), ...Object.keys(moi)])].sort();
  for (const k of ten) {
    if (!(k in moi)) { khac.push(k + ': THIẾU trong bản mới'); continue; }
    if (!(k in chuan)) { khac.push(k + ': THỪA (không có trong bản chuẩn)'); continue; }
    for (const f of Object.keys(chuan[k])) { const a = JSON.stringify(chuan[k][f]), b = JSON.stringify(moi[k][f]); if (a !== b) khac.push(k + ' · ' + f + ': chuẩn ' + a.slice(0, 160) + ' ≠ mới ' + b.slice(0, 160)); }
  }
  return khac;
}
module.exports = {docLai, docLaiXml, soSanh, homNay, chuanHoa};
