'use strict';
/* FSC-23/24/26/30: bộ đọc lại .docx (scripts/_doc-lai-docx.js) phải BẮT được từng loại sai lệch bố cục / nội dung, và không báo khác vì ngày hôm nay */
const test = require('node:test'), assert = require('node:assert');
const {docLaiXml, soSanh} = require('../scripts/_doc-lai-docx');
const NGAY = new Date(2026, 11, 8);
const doc = o => '<w:document><w:body>' +
  '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="' + (o.sz || 28) + '"/></w:rPr><w:t>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</w:t></w:r></w:p>' +
  '<w:p><w:r><w:t xml:space="preserve">Khối lượng: </w:t></w:r><w:r><w:t>' + (o.kl || '40,000') + '</w:t></w:r></w:p>' +
  '<w:p><w:r><w:t>Lập ' + (o.ngay || '08/12/2026') + '</w:t></w:r></w:p>' +
  '<w:tbl><w:tr><w:tc><w:p/></w:tc><w:tc><w:tbl><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl></w:tc></w:tr>' + '<w:tr><w:tc><w:p/></w:tc></w:tr>'.repeat(o.dong || 1) + '</w:tbl>' +
  '<w:sectPr><w:pgSz w:w="11906" w:h="16838"' + (o.ngang ? ' w:orient="landscape"' : '') + '/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="' + (o.le || 1701) + '"/></w:sectPr></w:body></w:document>';
const chan = ['<w:ftr><w:p><w:r><w:t>BM-14 · Biên bản</w:t></w:r></w:p></w:ftr>'];
const goc = {'a/14.docx': docLaiXml(doc({}), chan, NGAY)};
const khac = o => soSanh(goc, {'a/14.docx': docLaiXml(doc(o), chan, NGAY)});
test('đọc lại: khổ, lề, bảng lồng, cỡ chữ, canh lề, chân trang', () => {
  const k = goc['a/14.docx'];
  assert.deepStrictEqual(k.trang, [{w: '11906', h: '16838', huong: 'portrait', le: '1134,850,1134,1701'}]);
  assert.deepStrictEqual(k.bang, ['1x[1]', '2x[2,1]']);   // bảng trong đọc trước, bảng ngoài đếm đúng 2 ô dòng đầu
  assert.deepStrictEqual(k.co, ['28']); assert.deepStrictEqual(k.canh, {center: 1});
  assert.deepStrictEqual(k.chan, ['BM-14 · Biên bản']); assert.strictEqual(k.dau[1], 'Khối lượng: 40,000');
});
test('ngày hôm nay không gây khác; ngày khác thì có', () => {
  assert.deepStrictEqual(soSanh(goc, {'a/14.docx': docLaiXml(doc({ngay: '09/12/2026'}), chan, new Date(2026, 11, 9))}), []);
  assert.ok(khac({ngay: '07/12/2026'}).some(x => /van/.test(x)));
});
test('ngay = false: tài liệu không in ngày hôm nay giữ nguyên ngày dữ liệu trùng hôm nay', () => {
  // Lỗi 20/12/2026: ngày lập biên bản trong dữ liệu thử (20/12/2026) trùng ngày chạy nên bị thay bằng <HOM_NAY>, bản chuẩn lệch đúng ngày đó.
  const hom = new Date(2026, 11, 8);
  assert.notStrictEqual(docLaiXml(doc({}), chan, hom).van, docLaiXml(doc({}), chan, false).van, 'mặc định vẫn thay ngày hôm nay');
  assert.deepStrictEqual(docLaiXml(doc({}), chan, false), docLaiXml(doc({}), chan, new Date(2026, 11, 7)), 'false: như chạy vào ngày khác');
});
test('đối chứng âm: mỗi loại sai lệch đều bị bắt đúng trường', () => {
  assert.deepStrictEqual(khac({}), []);
  assert.ok(khac({le: 1700}).some(x => / trang:/.test(x)), 'lề');
  assert.ok(khac({ngang: true}).some(x => / trang:/.test(x)), 'hướng giấy');
  assert.ok(khac({dong: 2}).some(x => / bang:/.test(x)), 'số dòng bảng');
  assert.ok(khac({sz: 26}).some(x => / co:/.test(x)), 'cỡ chữ');
  assert.ok(khac({kl: '40,001'}).some(x => / van:/.test(x) || / dau:/.test(x)), 'số liệu');
  assert.ok(soSanh(goc, {}).some(x => /THIẾU/.test(x)) && soSanh({}, goc).some(x => /THỪA/.test(x)), 'thiếu / thừa tài liệu');
});
