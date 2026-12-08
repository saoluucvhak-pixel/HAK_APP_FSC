# P0-02 — Bằng chứng kiểm chứng luồng restore/backup/journal

Luồng: Preflight → Staging → Verify → Commit (retire file đích) → Publish (staging → đích, registry) → Cleanup.
Mã: `src/datamove.js` (`replaceDatabase`, `recoverInterrupted`), `src/backup-manifest.js`, `src/company-journal.js`, `src/database-lease.js`, `src/khosaoluu.js`, `src/backup.js`.
File test mới: `tests/p0-02-restore-phases.test.js` (viết tắt **P0**). Mọi test mới khẳng định trạng thái cuối thật: SHA-256 SQLite đích/nguồn, SHA-256 registry, danh sách tệp, databaseId trong DB và registry.

Phán quyết: **proven runtime** = có test chạy thật (kể cả SIGKILL/fault injection) khẳng định trạng thái cuối; **partial** = có test nhưng thiếu một khía cạnh; **missing** = chưa có.

| # | Kịch bản | Test hiện có (trước P0-02) | Test mới (P0) | Phán quyết |
|---|---|---|---|---|
| 1 | Kill trước staging | `physical-replace-and-recovery` fault-injection chỉ từ `before-journal` (sau staging) — không có precheck | P0 `S1 SIGKILL thật tại precheck (sameId=true/false)`; `S1 giả lập crash tại precheck rồi chạy lại replaceDatabase đầy đủ` | proven runtime |
| 2 | Kill khi ghi staging | `tc-khoang-trong-restore` TC-19 `stage` (ENOSPC sau khi chép xong, không ghi dở) | P0 `S2 SIGKILL thật ngay sau khi ghi staging`; `S2 staging ghi dở (cắt cụt)…`; `S2 hết chỗ GIỮA CHỪNG khi chép staging` | proven runtime |
| 3 | Backup hỏng | `tc-khoang-trong-restore` (chỉ ENOSPC), `tc-journal-gioi-han` (journal hỏng, không phải backup hỏng) | P0 `S3 nguồn là SQLite bị cắt cụt/ghi rác`; `S3 nguồn hỏng và KHÔNG manifest`; `S3 khôi phục nghiệp vụ (khoiPhuc) từ bản .sqlite hỏng` | proven runtime |
| 4 | Backup sai databaseId | `physical-replace-and-recovery` `đồng bộ Registry… chặn đổi âm thầm` (chỉ `rejects` mã lỗi, không kiểm trạng thái); `tc-khoang-trong-restore` TC-11/12 (khoiPhuc, MST/product khác) | P0 `S4 khác databaseId nhưng KHÔNG được ủy quyền` (5 biến thể, SHA đích + registry); `S4 manifest ghi databaseId khác`; `S4 registry trỏ databaseId KHÁC`; `S4 nguồn thuộc công ty MST khác` | proven runtime |
| 5 | Backup legacy thiếu provenance | `physical-replace-and-recovery` `legacy JSON độc lập…` (đường JSON, `khosaoluu`) | P0 `S5 nguồn SQLite legacy KHÔNG manifest` (MISSING_MANIFEST, không tự sinh manifest); `S5 nguồn SQLite chưa gắn định danh` (UNBOUND_SOURCE); `S5 khoiPhuc từ .sqlite cùng UUID nhưng thiếu manifest` | proven runtime |
| 6 | Mất quyền thư mục | `backup-journal` `directory unavailable during publication` (chỉ backup-manifest, không replaceDatabase) | P0 `S6 EACCES khi đổi tên staging -> đích`; `S6 EACCES khi đổi tên file đích sang .thay-`; `S6 mất quyền ghi journal`; `S6 thư mục sao lưu không tạo/ghi được (ENOTDIR)`; `S6 chmod 0555` (tự bỏ qua khi chạy root/Windows — các test EACCES tiêm lỗi vẫn chạy) | proven runtime (chmod thật chỉ ở non-root) |
| 7 | Hết dung lượng | `tc-khoang-trong-restore` TC-19 (đầy đủ: nhiều pha, kèm crash, đích chưa tồn tại, khoiPhuc) | P0 `S7 ENOSPC khi công bố bản sao lưu an toàn (ghi dở)`; `S2 hết chỗ giữa chừng khi chép staging` | proven runtime |
| 8 | Checksum failure | `physical-replace…` `binds source approval and staging to the original manifest` (SOURCE_CHANGED/STAGE_HASH_MISMATCH tại precheck); `tc-journal-gioi-han` journal sai checksum; `backup-journal` | P0 `S8 nguồn bị sửa 1 byte`; `S8 expectedSourceSha256 sai`; `S8 [hồi quy TOCTOU] staging bị đổi byte … tại pha stage/verify/snapshot/before-journal/after-journal/before-close`; `S8 backup-manifest.publish staged không khớp manifest`; `S8 …crash sau journal` | proven runtime (đã sửa bug, xem dưới) |
| 9 | Ngắt trước commit | `physical-replace…` fault injection `after-journal`/`before-registry-journal` (kiểm databaseId + dữ liệu, không SHA) | P0 `S9 crash trước Commit tại after-journal/before-close (sameId=true/false)` | proven runtime |
| 10 | Ngắt sau commit, trước publish | `physical-replace…` SIGKILL `after-retire-main` (chỉ dữ liệu logic, không SHA/không sameId) | P0 `S10 SIGKILL thật sau khi file đích đã bị retire (sameId=true/false)` — khẳng định cửa sổ đích vắng mặt rồi về đúng byte gốc | proven runtime |
| 11 | Ngắt khi publish | `physical-replace…` `after-replace`/`after-registry` (logic) | P0 `S11 crash tại after-replace/after-registry` (trước recovery đích == nguồn; sau recovery đúng byte gốc + registry cũ); `S11 SIGKILL thật tại after-replace` | proven runtime |
| 12 | Ngắt trước cleanup | `physical-replace…` `after-commit` (chấp nhận bản mới), `postcheck`/`before-cleanup` (không crash — chỉ rollback thường) | P0 `S12 crash tại postcheck/before-cleanup` (rollback byte gốc); `S12 crash tại after-commit` (roll-forward: đích == nguồn byte-by-byte, dọn sạch .thay/journal/staging) | proven runtime |
| 13 | Khởi động lại + replay journal | SIGKILL + `recoverInterrupted` trong CÙNG tiến trình test | P0 `S13 khởi động lại (tiến trình mới) replay journal sau crash tại after-journal/after-replace/after-commit` (child process: thiếu userDir từ chối + giữ journal; có userDir phục hồi đúng; replay lần 2 rỗng) | proven runtime |
| 14 | Recovery lặp idempotent | `r2.length === 0` ở SIGKILL test; `backup-journal` `recover` lặp | P0 `S14 recovery gọi 5 lần`(4 kiểu gián đoạn, SHA + registry + tệp không đổi, rồi replace mới chạy được); `S14 [hồi quy bug binding cũ]…`; `S14 journal dang dở bị hỏng: replace mới từ chối` | proven runtime |
| 15 | Đổi tài khoản/công ty khi recovery | `physical-replace…` chỉ `REGISTRY_CONTEXT_REQUIRED` | P0 `S15 recovery của công ty A với registry/userDir của công ty B`; `S15 registry cùng MST nhưng thư mục dữ liệu KHÁC`; `S15 registry … đổi UUID giữa chừng`; `S15 journal của A đặt nhầm vào thư mục B`; `S15 hai công ty độc lập` | proven runtime |

## Lỗi sản phẩm phát hiện và đã sửa (`src/datamove.js`)

1. **Binding đích cũ sau recovery (`replaceDatabase`)** — `targetBinding`/`databaseIdChanged` được tính TRƯỚC khi `recoverInterruptedLocked` hoàn tác giao dịch dở. Nếu lần trước crash sau `after-replace`, đích lúc đó đã là DB mới (cùng UUID với nguồn) nên `databaseIdChanged=false`; sau rollback đích quay về DB cũ (UUID khác) nhưng lần thay thế vẫn chạy với `databaseIdChanged=false` → DB mang UUID mới còn registry giữ UUID cũ (lệch định danh). Sửa: tách `evalTarget()` và tính lại sau khi recovery có thực hiện việc. Hồi quy: `S14 [hồi quy bug binding cũ]`.
2. **TOCTOU staging** — staging chỉ được băm ở pha STAGE; bị sửa sau đó (pha verify → trước retire) vẫn được `rename` thành database chính nếu còn qua `integrity_check`/đếm bản ghi. Sửa: băm lại staging ngay trước khi retire file đích (`STAGE_HASH_MISMATCH`, rollback). Hồi quy: `S8 [hồi quy TOCTOU]` (6 pha).

## Khoảng trống còn lại (không phải bug đã biết)

- Kịch bản 6: quyền thư mục được mô phỏng bằng tiêm EACCES vào `fs` và ENOTDIR; `chmod 0555` thật chỉ chạy được khi không là root/Windows (test tự bỏ qua có lý do).
- Cửa sổ giữa lần băm staging cuối cùng và `rename` vẫn tồn tại về lý thuyết (kẻ có quyền ghi thư mục đích); rủi ro thấp vì thư mục đích do ứng dụng sở hữu và có lease.
- Kill thật (SIGKILL) chỉ phủ các pha `precheck`, `stage`, `after-journal`/`after-replace`/`after-commit` và `after-retire-main`; các pha còn lại dùng crash giả lập `simulateCrash` (cùng đường mã, không có mất điện thật/fsync thật).
- Chưa kiểm hệ thống tệp thực sự mất dữ liệu chưa fsync (mất điện); phụ thuộc `fsync` ở mã.
- Đường `relocate` (đổi thư mục dữ liệu) và `khoiPhuc` nghiệp vụ nằm ngoài ma trận 15 kịch bản này; chỉ khoiPhuc được chạm ở S3/S5.

## Đối chiếu bổ sung khi tiếp quản (07/12/2026, sau `af0e166`)

- **CI `af0e166` thất bại** ở job build Windows (run 47857870950 / job 146763664413, bước Kiểm thử đơn vị: 1422 đạt, 1 lỗi):
  `S6 EACCES khi đổi tên staging -> đích` báo *Missing expected rejection*. Nguyên nhân ở **kiểm thử**: trên Windows
  `os.tmpdir()` là tên 8.3 (`C:\Users\RUNNER~1\...`), còn `replaceDatabase` so đường dẫn sau `Lease.canonical` (tên dài),
  nên điều kiện tiêm lỗi so chuỗi thô không bao giờ khớp. Sửa: so bằng `Lease.canonical` (`7f73a67`). Mã sản phẩm không đổi.
- **56 test P0-02** chạy lại cục bộ (Linux, Electron 45 ở chế độ Node): 55 đạt, 1 bỏ qua (`S6 chmod 0555` khi chạy root, có lý do).
- **TC-42 trên đường restore vật lý** (bổ sung): `TC-42 replaceDatabase từ bản sao lưu schema MỚI HƠN` — nguồn có manifest hợp lệ
  ghi `schemaVersion = SCHEMA_VERSION+1`, cả `sameId=true/false`: từ chối `NEWER_VERSION` ở Preflight, đích/registry/nguồn nguyên byte,
  không staging/journal mồ côi, không tạo bản sao lưu an toàn, đích giữ `user_version = SCHEMA_VERSION`.
- **Kịch bản 6 (mất quyền) trên Windows thật**: xem `docs/P0-03-NTFS-BANG-CHUNG.md` (ca H/H2/I đi qua `replaceDatabase` bằng Standard User).

## Lỗi chập chờn e2e-datlai-mat-khau — nguyên nhân gốc

Lặp lại ở run 47873061107 (pull_request, `106bb4f`). Chẩn đoán harness thêm ở `106bb4f` in ra: file tải về là `HAK-KhoaChung.hakkey` (283 byte, `{"format":"hak-ed25519-issuer-v1",...}`), trong khi HTML báo "Đã cấp ... Gửi mã trả lời và file HAK-CaiDat.haksetup".
HTML tải `.hakkey` ngay sau khi tạo khóa (dòng 213 của fixture); `HtmlQuanTri.khoiTao` chỉ chờ localStorage nên lần tải đó có thể đến muộn và lọt vào `waitForEvent('download')` của lần cấp phép đầu tiên.
Sửa harness: `khoiTao` chờ hẳn lần tải `.hakkey`; `capPhep` chỉ nhận lần tải có đuôi `.haksetup`. Không đổi mã sản phẩm, không đổi HTML. Cục bộ: e2e-datlai-mat-khau 38/38, e2e-capphep-html 17/17 (hai lượt, mã thoát 0).

CI `d16e8d8`: run push 47887913913 xanh (unit 1429/0/5, NTFS 66/66, e2e 170/170, `e2e-datlai-mat-khau` 38/38). Run pull_request 47887925952 hỏng **một unit test khác**: LC-35 (`tests/license-offline-semantics.test.js`) — `daysRemaining` ra 41 thay vì 39–40.
Nguyên nhân: test tính `expiresAt` của B bằng đồng hồ thật `nowS()` trong khi đồng hồ ảo `ms` đã chốt trước; kích hoạt vắt qua ranh giới giây (Windows chậm ~1,7 s) làm `Math.ceil` ra thêm một ngày. Lỗi của test, không phải sản phẩm.
Sửa test: hạn tính theo `ms`. Tái hiện tất định: chèn trễ 1,1 s trước lần kích hoạt B → bản cũ hỏng, bản mới đạt.

## LC-35 — xử lý dứt điểm (đợt 9)

Kết luận nguyên nhân: **test harness** (trộn `nowS()` thật với đồng hồ ảo `ms`), không phải sản phẩm. Sản phẩm: mỗi công ty một file `license-<MST>.haklic`, đồng hồ `LicenseClock` dùng chung chỉ lưu mốc cao nhất (chống lùi giờ), `valid` kiểm lại hạn ở mỗi lần đọc (`Math.floor(now/1000) >= expiresAt` → EXPIRED).
Bổ sung `tests/lc35-cach-ly-het-han.test.js` (5 test, mọi thời điểm theo đồng hồ ảo):
biên ±1 s quanh hạn A (B, C hợp lệ, số ngày còn lại đúng tuyệt đối); đóng/mở lại B, C ba lần với đồng hồ nạp lại từ đĩa; chuyển A→B→C→A trước hạn A, đúng hạn A, đúng hạn B; `Promise.all` sáu đối tượng × 5 vòng × 5 thời điểm; lùi đồng hồ 1 ngày → mọi công ty CLOCK_ROLLBACK (cơ chế chung), trả giờ → A vẫn EXPIRED, B hợp lệ. File giấy phép không đổi byte.
Kiểm thử đột biến: đổi `>=` thành `>` trong `src/giayphep.js` → 1 test hỏng (đã khôi phục). Cục bộ: 5/5 đạt.

CI `c71aa18`: run push 47952765915 và run PR 47952776926 đều xanh (unit Windows 1434/0/5, NTFS 81/81, e2e 170/170); Linux không root 1439/0/0. LC-35 đạt ở cả hai run, kể cả run PR là loại đã hỏng trước đó.

## Đối chiếu 15 tình huống của chỉ đạo P0 đợt 10

| # | Tình huống | Bằng chứng |
|---|---|---|
| 1 | Backup hợp lệ | `S1 … chạy lại replaceDatabase đầy đủ: đích == nguồn byte-by-byte`; `S12 after-commit` roll-forward; NTFS H/H2/H3/I/K/K2 restore thành công sau cấp lại quyền |
| 2 | Backup hỏng | S3 (3 test) |
| 3 | Sai databaseId | S4 (4 test); NTFS I (đổi databaseId có ủy quyền) |
| 4 | Legacy | S5 (3 test) |
| 5 | Không đủ dung lượng | S2 ENOSPC giữa chừng; S7 |
| 6 | Không có quyền đọc/ghi | S6 (5 test; chmod chạy ở Linux không root); NTFS B, C, H, H2, J, **K (đọc nguồn)**, **K2 (ghi thư mục sao lưu)** |
| 7 | Staging bị sửa sau kiểm tra | S8 TOCTOU tại 6 pha |
| 8 | Crash trước commit | S9; S1/S2 SIGKILL |
| 9 | Crash sau commit | S10 SIGKILL sau retire; S12 after-commit |
| 10 | Crash khi publish | S11 (logic + SIGKILL) |
| 11 | Crash khi cleanup | S12 postcheck/before-cleanup |
| 12 | Recovery từ journal | S13 (tiến trình mới) |
| 13 | Replay nhiều lần | S14 (5 lần, idempotent) |
| 14 | Rollback khi lỗi | S6, S9, S11; NTFS H3 (`rolledBack=true` giữa giao dịch), K, K2 |
| 15 | Đổi công ty/tài khoản khi restore | S15 (5 test) |

Điều kiện hoàn thành (không mất DB nguồn, không ghi nhầm databaseId, không hỏng Registry, không phát hành staging chưa xác minh, không xóa backup hợp lệ, journal/rollback nhất quán, không rò dữ liệu giữa công ty) được khẳng định bằng SHA-256 đích/nguồn/registry trong từng test trên. "Không mở rộng quyền khi phục hồi": S4 (đổi databaseId cần `authorized` + userDir + MST), S15. Không phát hiện lỗi sản phẩm mới trong đợt 10.
