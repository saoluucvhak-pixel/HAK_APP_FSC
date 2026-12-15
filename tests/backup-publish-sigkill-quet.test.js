'use strict';
/* Quét SIGKILL THẬT trước MỖI thao tác ghi tệp của Manifest.publish (cài bản sao lưu bằng journal), rồi phát lại (recover) và kiểm:
 *  - cặp {payload, manifest} luôn là CẶP CŨ NGUYÊN BYTE hoặc CẶP MỚI đã xác minh SHA-256; không bao giờ lẫn, không bao giờ mất bản cũ;
 *  - chưa có journal (chết trước điểm ghi nhận) thì bản cũ phải còn nguyên byte (cả sidecar);
 *  - sau replay không còn journal, thao tác lặp lại idempotent, không bản sao lưu dự phòng/ pending mồ côi khi đã có journal.
 * Bổ sung cho tests/backup-journal.test.js (chỉ 3 pha có hook step). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const M = require('../src/backup-manifest');
const {chay} = require('./helpers/sigkill-quet');

const binding = {marker: '0401234567', productId: 'com.hakgroup.hakqn', databaseId: '11111111-1111-4111-8111-111111111111'};
const ORPHAN = /\.(previous|pending|start)-[a-f0-9]{16}$|\.hakmanifest\.(previous|pending)-[a-f0-9]{16}$|\.hakjournal\.start-[a-f0-9]{16}$/;
const CHILD = `
const M = require(process.argv[1]);
const [stage, dest, doc, replace] = process.argv.slice(2);
M.publish(stage, dest, JSON.parse(doc), replace === 'no' ? {replace: false} : {});
`;

function fixture(t, withOld) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-pubkill-'));
  t.after(() => fs.rmSync(d, {recursive: true, force: true}));
  const dest = path.join(d, 'backup.sqlite'), stage = path.join(d, 'stage.sqlite');
  let old = null;
  if (withOld) {
    fs.writeFileSync(dest, 'old snapshot bytes');
    M.write(dest, binding, 14, '2026-12-01T00:00:00Z', '3.9.0');
    old = {payload: fs.readFileSync(dest), meta: fs.readFileSync(M.sidecar(dest))};
  }
  fs.writeFileSync(stage, 'new snapshot bytes');
  M.write(stage, binding, 14, '2026-12-01T01:00:00Z', '3.9.0');
  return {d, dest, stage, doc: M.verify(stage, binding), old};
}

for (const [ten, withOld] of [['thay bản đã có', true], ['bản đầu tiên (đích chưa tồn tại)', false]]) {
  test('SIGKILL trước từng thao tác ghi của Manifest.publish (' + ten + '): replay luôn ra cặp cũ nguyên byte hoặc cặp mới đã xác minh', {timeout: 240000}, t => {
    const probe = fixture(t, withOld);
    const args = [require.resolve('../src/backup-manifest'), probe.stage, probe.dest, JSON.stringify(probe.doc), withOld ? 'yes' : 'no'];
    const dry = chay(CHILD, args, 0);
    assert.equal(dry.status, 0, dry.stderr);
    const N = dry.ops;
    assert.ok(N >= 15, 'phải đếm được nhiều thao tác ghi, nhận ' + N);
    /* Vị trí (đếm từ 1) của thao tác xóa journal cuối cùng: giết TRƯỚC thao tác thứ k nghĩa là k-1 thao tác đầu đã chạy, nên chỉ từ k > xoaJournal
     * mới được phép mất journal mà ra bản mới. Lấy từ vết thao tác thật thay cho ngưỡng cố định N-4: số thao tác của fs.rmSync khác nhau
     * giữa các bản Node/Electron (rmSync chạy bằng JS gọi unlinkSync bên trong, hoặc chạy hẳn trong C++), và syncDir không làm gì trên Windows. */
    const tenJournal = path.basename(M.journal(probe.dest));
    const xoaJournal = dry.trace.map(([ten, p]) => ten === 'unlinkSync' && path.basename(p) === tenJournal).lastIndexOf(true) + 1;
    assert.ok(xoaJournal > 0 && xoaJournal <= N, 'phải thấy thao tác xóa journal trong vết (' + xoaJournal + '/' + N + ')');
    let daThayCu = 0, daGiuCu = 0, truocJournal = 0;
    for (let k = 1; k <= N + 1; k++) {
      const f = fixture(t, withOld);
      const a = [require.resolve('../src/backup-manifest'), f.stage, f.dest, JSON.stringify(f.doc), withOld ? 'yes' : 'no'];
      const r = chay(CHILD, a, k);
      if (k <= N) assert.equal(r.signal, 'SIGKILL', 'k=' + k + ' phải bị SIGKILL: ' + r.stderr); else assert.equal(r.status, 0, r.stderr);
      const coJournal = fs.existsSync(M.journal(f.dest));
      if (!coJournal && k <= N) truocJournal++;
      const kq = M.recover(f.dest);
      assert.equal(kq.recovered, coJournal, 'k=' + k);
      assert.deepEqual(M.recover(f.dest), {recovered: false}, 'idempotent k=' + k);
      assert.equal(fs.existsSync(M.journal(f.dest)), false, 'k=' + k);
      const co = fs.existsSync(f.dest), coMeta = fs.existsSync(M.sidecar(f.dest));
      assert.equal(co, coMeta, 'payload và manifest cùng có hoặc cùng không (k=' + k + ')');
      if (!co) {
        assert.equal(withOld, false, 'không được mất bản cũ (k=' + k + ')');
        assert.equal(k <= N, true);
      } else {
        const payload = fs.readFileSync(f.dest), meta = fs.readFileSync(M.sidecar(f.dest));
        const doc = M.verify(f.dest, binding);
        assert.ok(doc, 'manifest phải xác minh được (k=' + k + ')');
        const isOld = withOld && payload.equals(f.old.payload), isNew = payload.toString() === 'new snapshot bytes';
        assert.ok(isOld !== isNew, 'phải đúng một trong hai bản (k=' + k + ')');
        if (isOld) { assert.ok(meta.equals(f.old.meta), 'manifest cũ nguyên byte (k=' + k + ')'); daGiuCu++; }
        else { assert.equal(doc.files[0].path, 'backup.sqlite'); daThayCu++; }
        // không có journal: hoặc chưa bắt đầu (giữ cũ), hoặc đã xong và vừa xóa journal ở bước dọn cuối (ra bản mới đã commit)
        if (!coJournal && k <= N && !isOld) assert.ok(k > xoaJournal, 'bản mới mà không có journal chỉ hợp lệ sau khi đã xóa journal ở bước dọn cuối (k=' + k + ', xóa journal ở thao tác ' + xoaJournal + ', N=' + N + ')');
        if (k === N + 1) assert.ok(isNew, 'không bị giết thì phải ra bản mới');
      }
      // stage nguồn không bị hỏng hay mất khi chưa commit
      const extra = fs.readdirSync(f.d).filter(n => ORPHAN.test(n));
      if (coJournal) assert.deepEqual(extra, [], 'sau replay có journal không còn tệp dự phòng (k=' + k + ')');
    }
    assert.ok(daGiuCu + (withOld ? 0 : 1) >= 1 && daThayCu >= 1, 'phải gặp cả hai kết cục: giữ cũ ' + daGiuCu + ', ra mới ' + daThayCu);
    assert.ok(truocJournal >= 1, 'phải có điểm giết trước khi có journal');
  });
}
