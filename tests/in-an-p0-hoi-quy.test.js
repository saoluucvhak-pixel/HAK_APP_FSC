'use strict';
/* Hồi quy P0 in ấn: OOXML bảng, khối ký tên theo nơi lập, mục lục/tên BM theo DOC_CODES, định dạng ngày. Đọc mã nguồn UI thật (không chép lại). */
const test = require('node:test'), assert = require('node:assert/strict');
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const {docUi} = require('./_ui');
const HAKDates = require('../src/dates');

const docxCtx = () => {
  const ctx = vm.createContext({HAKDates, HAKBanNhap: {banner: () => ''}, console});
  return vm.runInContext(docUi('05') + '\n;({T, P, tblXml, tidySign, setMode: m => { docMode = m; }})', ctx);
};
const ui08 = docUi('08'), ui33 = docUi('33');
const docCodes = () => vm.runInNewContext('(' + /const DOC_CODES = (\{[\s\S]*?\});/.exec(ui08)[1] + ')');
const mucLuc = () => {
  const ctx = vm.createContext({DOC_CODES: docCodes()});
  return vm.runInContext(/\/\* Ngày chuẩn[\s\S]*?(?=function inTronBoHtml)/.exec(ui33)[0] + '\n;({ngayChuanVN, tronBoDanhMuc})', ctx);
};

test('(a) tblXml: <w:tblBorders> sạch, không dấu phẩy thừa, parse được ở mọi chế độ in', () => {
  const X = docxCtx();
  for (const mode of ['day', 'trong', 'de']) {
    X.setMode(mode);
    for (const borders of [true, false]) {
      const xml = X.tblXml(X.T([2000, 2000], [['a', 'b'], ['c', 'd']], {borders, head: true}));
      const m = /<w:tblBorders>([\s\S]*?)<\/w:tblBorders>/.exec(xml);
      assert.ok(m, 'có tblBorders');
      assert.ok(!/,/.test(m[1]), 'không có dấu phẩy trong tblBorders: ' + m[1]);
      assert.match(m[1], /^(<w:(top|left|bottom|right|insideH|insideV) [^>]*\/>){6}$/);
      assert.ok(!/,/.test(xml.replace(/<w:t[^>]*>[^<]*<\/w:t>/g, '')), 'không dấu phẩy ngoài chữ');
    }
  }
  X.setMode('day');
  const doc = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + X.tblXml(X.T([2000], [['a']])) + '</w:body></w:document>';
  const {XMLParser, XMLValidator} = (() => { try { return require('fast-xml-parser'); } catch (e) { return {}; } })();
  if (XMLValidator) assert.equal(XMLValidator.validate(doc), true);
  else { const tags = doc.match(/<\/?[\w:]+[^>]*?\/?>/g); const st = []; for (const t of tags) { if (/\/>$/.test(t)) continue; if (t[1] === '/') assert.equal(st.pop(), t.slice(2, -1)); else st.push(/^<([\w:]+)/.exec(t)[1]); } assert.equal(st.length, 0); }
});

test('(b) tidySign nhận Đà Nẵng và mọi noiLap, bỏ qua dòng khác', () => {
  const X = docxCtx();
  const khoi = text => [X.P(text, {al: 'right'}), X.T([3000, 3000, 3000], [['A', 'B', 'C']], {borders: false})];
  for (const [text, nl] of [['Đà Nẵng, ngày … tháng … năm …', undefined], ['Quảng Nam, ngày … tháng … năm …', ['Quảng Nam']], ['Tam Kỳ, ngày … tháng … năm …', ['Quảng Nam', 'Tam Kỳ']], ['Hội An, ngày 5 tháng 3 năm 2026', []], ['Đà Nẵng, ngày', ['Huế']]]) {
    const out = X.tidySign(khoi(text), nl);
    assert.equal(out.length, 1, 'gộp dòng ngày vào bảng ký: ' + text);
    assert.ok(out[0].rows[0].some(c => c && c.v === text));
  }
  const khac = X.tidySign(khoi('Ghi chú cuối trang'), ['Quảng Nam']);
  assert.equal(khac.length, 2, 'dòng không phải nơi lập không bị gộp');
});

test('(c) mục lục PDF: mã và tên BM khớp DOC_CODES (đọc từ nguồn), lọc theo hình thức lô', () => {
  const M = mucLuc(), DC = docCodes();
  const all = M.tronBoDanhMuc(null, {});
  assert.equal(all.length, Object.keys(DC).length);
  for (const [ma, ten] of all) assert.equal(ma + ' · ' + ten, DC[ma.slice(3)]);
  const ma = l => l.map(x => x[0]);
  const gk = ma(M.tronBoDanhMuc({gk: true, hdld: false, uq: true, vanChuyen: true, phieuCan: false}, {}));
  assert.ok(gk.includes('BM-01') && gk.includes('BM-20') && gk.includes('BM-04'));
  assert.ok(!gk.includes('BM-03') && !gk.includes('BM-09') && !gk.includes('BM-10'));
  const tt = ma(M.tronBoDanhMuc({gk: false, hdld: true, uq: false, vanChuyen: true, phieuCan: true}, {}));
  assert.ok(tt.includes('BM-03') && tt.includes('BM-09') && !tt.includes('BM-01') && !tt.includes('BM-20'));
  for (const bad of ['Biên bản thanh toán tiền vận chuyển', 'Nhật ký truy xuất nguồn gốc của lô', 'Biên bản thẩm định điều kiện khai thác']) assert.ok(!ui33.includes(bad), 'tên cũ sai còn trong mã: ' + bad);
});

test('(d) định dạng ngày chuẩn “ngày D tháng M năm YYYY”; trang bìa không emoji', () => {
  const M = mucLuc();
  assert.equal(M.ngayChuanVN('05/03/2026'), 'ngày 5 tháng 3 năm 2026');
  assert.equal(M.ngayChuanVN('31/12/2025'), 'ngày 31 tháng 12 năm 2025');
  assert.equal(M.ngayChuanVN(''), 'ngày … tháng … năm …');
  assert.ok(!/\p{Extended_Pictographic}/u.test(ui33), 'không emoji trong 33-in-tron-bo-pdf.js');
  assert.match(ui33, /\.chuKyBox \{[^}]*page-break-inside: avoid/);
  assert.match(ui33, /\.chuKyCol b \{ display: block; margin-bottom: 2px/);
});
