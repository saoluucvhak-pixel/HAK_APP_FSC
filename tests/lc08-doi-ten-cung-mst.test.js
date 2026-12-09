'use strict';
/* LC-08 (phần FSC): đổi tên công ty cùng MST. Định danh = MST; tên chỉ là nhãn. Phần lịch sử cấp phép theo tên/MST
 * thuộc License Center (xem docs/YEU_CAU_LIEN_KET_LC08.md). */
const test = require('node:test');
const assert = require('node:assert/strict');
const DS = require('../src/congty-ds');

const goc = () => DS.them({v: 1, active: '', items: [], hong: false},
  {mst: '4001234567', ten: 'Công ty Cũ', dataDir: '/d/a', licenseFile: DS.tenFileGiayPhep('4001234567'), databaseId: '11111111-1111-4111-8111-111111111111'});

test('LC-08: đổi tên cùng MST giữ nguyên MST, file giấy phép, thư mục, databaseId', () => {
  const moi = DS.capNhat(goc(), '4001234567', {ten: 'Công ty Mới'});
  const it = moi.items[0];
  assert.equal(it.ten, 'Công ty Mới');
  assert.equal(it.mst, '4001234567');
  assert.equal(it.licenseFile, 'license-4001234567.haklic');
  assert.equal(it.dataDir, '/d/a');
  assert.equal(it.databaseId, '11111111-1111-4111-8111-111111111111');
  assert.equal(moi.items.length, 1);
});

test('LC-08: thêm lại cùng MST với tên khác bị chặn (không tạo công ty thứ hai)', () => {
  assert.throws(() => DS.them(goc(), {mst: '4001234567', ten: 'Tên Khác', dataDir: '/d/b', licenseFile: DS.tenFileGiayPhep('4001234567')}), e => e.code === 'TRUNG_MST');
});

test('LC-08: không đổi MST qua capNhat (MST là khóa); databaseId không bị đổi âm thầm', () => {
  const ds = goc();
  const r = DS.capNhat(ds, '4001234567', {ten: 'X', mst: '9999999999'});
  assert.equal(r.items[0].mst, '4001234567');
  assert.throws(() => DS.capNhat(ds, '4001234567', {databaseId: '22222222-2222-4222-8222-222222222222'}), e => e.code === 'DB_ID_MISMATCH');
});

test('LC-08: dữ liệu legacy (license.haklic cũ, không databaseId) vẫn hợp lệ và đổi tên được', () => {
  const ds = DS.them({v: 1, active: '', items: [], hong: false}, {mst: '4009999999', ten: 'Legacy', dataDir: '/d/l', licenseFile: 'license.haklic'});
  const r = DS.capNhat(ds, '4009999999', {ten: 'Legacy Mới'});
  assert.equal(r.items[0].licenseFile, 'license.haklic');
  assert.equal(r.items[0].ten, 'Legacy Mới');
});
