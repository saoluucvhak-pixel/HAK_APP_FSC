# EVIDENCE: Backup Manifest, journal, restore cutover, replay sau crash (P0)

Phạm vi: `src/backup-manifest.js`, `src/backup.js`, `src/autobackup.js`, `src/khosaoluu.js`, `src/datamove.js`. Base `599cf36` (mã sản phẩm `f852e25`).
Chạy trên Linux (Electron-as-Node, `better-sqlite3`). Đây là bằng chứng mức mô-đun; KHÔNG thay thế thử rút ổ/mất điện vật lý trên Windows.

## 1. Đổi mã sản phẩm (3 lỗi thật, sửa nhỏ, đều có test và đột biến)

| # | Lỗi (tái hiện bằng SIGKILL thật) | Hậu quả | Sửa | Test chứng minh |
|---|---|---|---|---|
| L1 | `Manifest.publish` tạo journal bằng `openSync(...,'wx')` rồi mới ghi nội dung. SIGKILL giữa hai việc để lại journal RỖNG. | Mọi lần `recover/publish/tuDong` sau đó ném `Unexpected end of JSON input`; không sao lưu/làm mới được nữa tới khi người dùng xóa tay journal. Bản cũ không mất. | Ghi journal vào `*.hakjournal.start-<token>`, fsync, rồi `rename` (journal xuất hiện nguyên vẹn hoặc không). Lỗi trước khi công bố thì dọn bản dự phòng + journal tạm. | `tests/backup-publish-sigkill-quet.test.js` (k nhỏ nhất gặp lỗi) |
| L2 | `replaceDatabase` cùng databaseId (restore từ bản sao lưu): SIGKILL ở `postcheck`/`before-cleanup` (sau khi Store mới đã mở bản staging, byte đã đổi do WAL/nâng cấp). `recoverReplaceJournal` so băm live với `stageSha256` nên báo `REPLACE_RECOVERY_REQUIRED`. | Khởi động ứng dụng thoát mã 3 ("Không phục hồi được giao dịch công ty"); dữ liệu còn nhưng cần người xử lý tay. | Chấp nhận bản live "đã mở" khi bản cũ đã cất (`.thay-`) đúng SHA-256 và live mang đúng MST/Product/databaseId của giao dịch; sau đó rollback như thường. Vẫn từ chối nếu bản cũ không xác minh được. | `tests/replace-database-sigkill-moi-pha.test.js` (pha `postcheck`, `before-cleanup`, cùng databaseId) |
| L3 | `recoverInterruptedLocked` chỉ xóa `hakqn.sqlite.tmp-*`/`replace-stage-*` trần; SIGKILL khi đang mở staging/tmp để lại `-wal`/`-shm`, và `hakreplace-journal.start-*` mồ côi. | Rác tích lũy (không mất dữ liệu). | Mở rộng regex dọn (chỉ chạy sau khi đã xử lý journal thật, dưới khóa lease). | `tests/replace-database-sigkill-moi-pha.test.js`, `tests/relocate-sigkill-moi-pha.test.js` |

Chưa sửa (ghi nhận): SIGKILL TRƯỚC khi journal được công bố vẫn để lại `*.previous-<token>` / `*.hakmanifest.pending-<token>` mồ côi cạnh bản sao lưu (bản sao của bản cũ, tốn dung lượng, không ảnh hưởng đúng sai). Không tự xóa vì không phân biệt được với một `publish` khác đang chạy trên cùng đích.

Xung đột khi tích hợp: nhánh PR #123 hiện tại (`6f06376`, +82 commit so với `599cf36`) đã sửa `backup-manifest.js` dòng `else if(!building)` (canhBao) đúng chỗ L1 sửa, và `datamove.js` (evalTarget, băm lại staging) ở hunk khác với L2/L3. Cần merge tay hunk `publish()`; các hunk `datamove.js` không chồng nhau.

## 2. Bảng đối chiếu yêu cầu ↔ mã ↔ test ↔ trạng thái

Ký hiệu: [đã có] = test có từ trước; [mới] = bổ sung trong đợt này. Trạng thái là của MÔ-ĐUN trên Linux.

| Yêu cầu bắt buộc | Mã | Test | Trạng thái |
|---|---|---|---|
| Backup Manifest (MST, product, databaseId, schema, SHA-256, scope/origin); manifest KHÔNG phải chữ ký | `backup-manifest.js` `create/validate/verify` | [đã có] `backup.test.js` bound manual backup...; `khosaoluu.test.js`; `tc-khoang-trong-restore.test.js` TC-12 manifest productId khác; [mới] `replace-database-nguon-khong-tin-cay.test.js` (manifest giả tự nhất quán, databaseId manifest ≠ SQLite, productId, thiếu manifest, SHA lệch) | Đạt (mô-đun) |
| Trusted registry: nguồn không tin cậy bị từ chối | Ranh giới tin cậy = Registry `companies.json` (databaseId ghim theo MST) + định danh nhúng + `authorized`; `datamove.replaceDatabase` (DB_ID_MISMATCH/MST_MISMATCH), `verifyRegistryRecovery`, `main.js` `DsCongTy.kiemTraDatabaseId` | [đã có] `tc-khoang-trong-restore.test.js` TC-11 (MST khác), `physical-replace...` (đổi databaseId cần authorized); [mới] `replace-database-nguon-khong-tin-cay.test.js` (thiếu authorized, thiếu userDir/Registry, MST khác, Registry ghim UUID khác SQLite đích: hoàn tác, đích+Registry nguyên byte) | Đạt ở mô-đun; hộp thoại admin trong `main.js` chưa test (như TC-35) |
| Ghi backup nguyên tử (tmp, đọc lại, rename, journal, fsync) | `backup.js writeFileVerified/publishFile`, `autobackup.tuDong`, `Manifest.publish` | [đã có] `backup.test.js`, `autobackup.test.js`, `backup-journal.test.js`; [mới] `backup-publish-sigkill-quet.test.js` (SIGKILL trước MỖI thao tác ghi, 2 kịch bản); L1 | Đạt |
| Restore staging + cutover (7 pha) | `datamove.replaceDatabase` | [đã có] `physical-replace-and-recovery.test.js`; [mới] `replace-database-sigkill-moi-pha.test.js` | Đạt |
| Journal rollback | `Manifest.recover`, `recoverReplaceJournal`, `CompanyJournal.rollback` | [đã có] `backup-journal.test.js`, `tc-journal-gioi-han.test.js` (TC-68); [mới] các test SIGKILL (L2) | Đạt |
| Replay sau crash, idempotent | `recoverInterrupted`, `Manifest.recover` | [đã có] SIGKILL 3 pha manifest, 2 pha replaceDatabase; [mới] 14 pha x 2 kịch bản + quét 90 và 81 thao tác ghi của replaceDatabase; 19/9 thao tác của relocate; quét toàn bộ publish. Mỗi ca: replay lần hai trả `[]`/`{recovered:false}` | Đạt |
| Giữ bản backup tốt khi lỗi | `Manifest.publish` (bản dự phòng + journal) | [đã có] `backup.test.js` lỗi ENOSPC/mất kết nối; [mới] `backup-ban-tot-giu-nguyen.test.js`: làm mới tự sao lưu với EBUSY, EPERM, ENOSPC (previous/manifest/pending), EIO fsync, ổ rút (ENODEV), `db.backup` EIO, SQLite cắt cụt; `backupAll` 5 kiểu lỗi: mọi tệp tốt nguyên byte, không manifest mồ côi, thử lại thành công | Đạt |
| Phát hiện backup hỏng / sai databaseId | `khosaoluu.kiemTra/assertRestoreSource`, `replaceDatabase` STAGE/binding | [đã có] TC-34 (`khosaoluu.test.js`), TC-11/12/35; [mới] nguồn cắt cụt, payload sửa, WAL còn dữ liệu, journal dang dở: từ chối, đích nguyên byte | Đạt |
| Fault injection mất điện/ổ | toàn bộ | SIGKILL thật (kernel) mọi pha + mọi thao tác ghi; ENOSPC/EBUSY/EPERM/EIO/ENODEV qua hook fs thật | Đạt trên Linux; KHÔNG có rút ổ vật lý, NTFS, hai volume |
| Không thay dữ liệu thật trước khi xác minh | thứ tự STAGE→VERIFY→SNAPSHOT→journal→cutover | Các test từ chối ở mục trên khẳng định băm đích, Registry, tệp xác thực, danh sách thư mục không đổi (không journal/stage); SIGKILL pha `precheck..before-journal` ra bản cũ | Đạt |
| Không ghi trạng thái thành công khi chưa xong | `res.ok` của `backupAll`; `lastBackup` chỉ khi `res.ok` (`main.js`); journal `.done` chỉ sau POSTCHECK; `commitConfig` sau mở thử | [đã có] `backup.test.js` ok=false; [mới] `backup-ban-tot-giu-nguyen.test.js` (`ok:false` mọi ca lỗi); `relocate-sigkill-moi-pha.test.js` (cấu hình chỉ trỏ đích khi `commit` đã chạy; kill trước đó luôn còn vị trí cũ; kill ở `after-commit` trỏ đích hợp lệ); `replace-database-sigkill-moi-pha.test.js` (chỉ `after-commit` ra bản mới) | Đạt ở mô-đun |
| Bảo toàn databaseId, giấy phép, tài khoản, đồng hồ, nhật ký truy xuất sau replay | `replaceDatabase` không đụng userDir ngoài Registry | [đã có] TC-46 `dot8-tc46...`; [mới] mọi ca SIGKILL băm lại `local-account.json`, `company-users.json`, `license-clock.bin`, `license-<MST>.haklic`, `license.haklic`; `nhatKy` của lô giữ nguyên khi ra bản cũ; Registry = databaseId SQLite | Đạt |

## 3. Test mới (6 tệp)

- `tests/helpers/sigkill-quet.js`: tiến trình con tự `SIGKILL` TRƯỚC thao tác ghi thứ k (rename/copy/unlink/rm/write/fsync/mkdir/open ghi), quét k = 1..N+1.
- `tests/backup-publish-sigkill-quet.test.js` (2): `Manifest.publish`, thay bản có sẵn / bản đầu tiên.
- `tests/replace-database-sigkill-moi-pha.test.js` (30): 14 pha x {cùng databaseId, đổi databaseId + Registry} + 2 vòng quét thao tác ghi (N=81, N=90). Chạy ~50 giây.
- `tests/relocate-sigkill-moi-pha.test.js` (16): `DM.relocate` ghi đè và đích trống; 9 pha và quét thao tác (N=19, N=9).
- `tests/backup-ban-tot-giu-nguyen.test.js` (10).
- `tests/replace-database-nguon-khong-tin-cay.test.js` (14 phép kiểm trong 2 test).

## 4. Đột biến (mutation) cho test an toàn dữ liệu

Mỗi đột biến sửa tạm mã sản phẩm, chạy test liên quan, hoàn nguyên (`git diff` sạch). Kết quả (fail > 0 là test bắt được):

| Đột biến | Test chạy | Kết quả |
|---|---|---|
| M1 `recover` không khôi phục payload cũ | publish-sigkill + ban-tot | 1 fail (bắt) |
| M2 hoàn lại cách ghi journal cũ (`openSync wx` rồi ghi) | publish-sigkill | fail (quan sát khi chưa sửa L1: k có journal rỗng) |
| M3 vô hiệu chấp nhận bản live "đã mở" (L2) | replace-sigkill | 3 fail (bắt) |
| M4 bỏ nhánh `DB_ID_MISMATCH` | nguon-khong-tin-cay | 5 fail (bắt) |
| M5 bản dự phòng `.previous` ghi rỗng thay vì chép bản cũ | ban-tot + publish-sigkill | 9 fail (bắt) |
| M6 bỏ khôi phục `.thay-` của `recoverInterruptedLocked` | relocate-sigkill | 4 fail (bắt, sau khi siết khẳng định: ban đầu M6 sống sót nên đã thêm "tệp đích cũ phải được khôi phục tại chỗ") |
| M7 bỏ dọn `-wal/-shm` tmp/stage (L3) | relocate + replace sigkill | 3 fail (bắt) |

## 5. Đối chiếu PR liên quan

Kiểm bằng `git merge-base`: head PR #122 `0b61f88` LÀ tổ tiên của `599cf36` và của nhánh `chatgpt/fsc-v33-backup-journal` (`git merge-base --is-ancestor` đúng; merge-base của hai nhánh = `0b61f88`). Tức #122 nằm trọn trong lịch sử #123.
PR #122 và #123 đều được trả `merged=true` (API). Head ghi trong PR #123 là `6f06376`; `599cf36` là tổ tiên của nó (+82 commit, gồm `af0e166` P0-02, `b8df9b8` TC-48, `bc4c773`).

| PR | Tệp | Trùng/ghi đè với #123 |
|---|---|---|
| #122 (durable lockout, đã nằm trong #123) | `src/backup-manifest.js` (thêm, 59 dòng, V1), `backup.js`, `autobackup.js`, `datamove.js`, `khosaoluu.js`, `main.js`, `congty-ds.js`, `company-users.js`, `local-account.js` + 4 tài liệu HAK_* | PR #122 gom cả "manifest backup" (V1) và lockout; #123 viết lại `backup-manifest.js` thành V2 + journal. Cùng một tệp, #123 ghi đè hoàn toàn bản #122, không xung đột còn lại vì #122 đã là tổ tiên. Ma trận/CHANGELOG/PROGRESS/CONFORMANCE bị cả hai chạm: chỉ sửa ở agent chính. |
| #124 (adapter Lương License Center RC2 QA, mở) | 3 tệp trong `10_LICENSE_CENTER/` (HTML QA, README, `recovery-qa-luong-e2e.cjs`) | Không chạm `src/` backup/restore: không trùng với #123. Nền `47f3314` (v3.9.0), xa `599cf36`. |
| #125 (kho khóa/gói quản trị RC2 QA, mở; base `qa/luong-rc2-audit-fields`) | cùng thư mục `10_LICENSE_CENTER/` + workflow `qa-license-center-vault.yml` | Chồng với #124 ở `HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html`, `RECOVERY_QA_README.md`, `recovery-qa-luong-e2e.cjs` (#125 sửa tiếp chính các tệp #124 thêm/sửa): hai PR mở xếp chồng, phải merge #124 trước #125. Không trùng #123. |
| #129 (Gemini task runner, mở) | `.github/workflows/gemini-*.yml`, `tools/gemini/*`, `docs/GEMINI_*`, `.gitignore` | Không trùng chức năng backup/restore. Nền `d8ad1c39` (cổ hơn #123 rất nhiều): merge thêm 70 commit cũ nếu rebase sai. Chỉ chạm `.gitignore` chung. |

## 6. Hàng ma trận liên quan và đề xuất (KHÔNG sửa HAK_ACCEPTANCE_MATRIX.md)

| ID | Hiện tại | Đề xuất | Lý do |
|---|---|---|---|
| TC-48 | PARTIAL | giữ PARTIAL; cập nhật giới hạn (3) thành "SIGKILL thật 14 pha x 2 kịch bản và mọi thao tác ghi trên Linux" | còn thiếu audit trong giao dịch replace, rút ổ/mất điện thật, Windows |
| TC-13 | PARTIAL | giữ PARTIAL; thêm 2 tệp test mới | kill thật nay phủ publish/replace/relocate; vẫn Linux |
| TC-37 | PARTIAL | giữ PARTIAL; thêm `relocate-sigkill-moi-pha.test.js` | vẫn cùng volume (os.tmpdir) |
| TC-19 | PARTIAL | giữ PARTIAL | ENOSPC mới là hook fs; chưa ổ đầy thật |
| TC-35 | PARTIAL | giữ PARTIAL; thêm `replace-database-nguon-khong-tin-cay.test.js` | hộp thoại admin `main.js` chưa test |
| TC-34, TC-11, TC-12, TC-46, TC-62 | PASS | giữ PASS | test mới chỉ củng cố |
| FSC-28 | PARTIAL | giữ PARTIAL | giới hạn tệp đính kèm (FSC-20) không đổi |

Không đề xuất nâng hàng nào lên PASS: mọi giới hạn còn lại cần phần cứng/Windows hoặc thay đổi `main.js`.
