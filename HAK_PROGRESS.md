## 13/12/2026 — Chuyển bằng chứng backup/journal lên main 3.9.5 (nhánh `claude/dreamy-maxwell-6rid7o`)

- Cơ sở: `origin/main` `3140f31` (FSC 3.9.5). Chỉ đạo P0 viết cho 3.9.1 đã lỗi thời ở các hạng mục TC-10/26/42, LC-02/08 và `issuedAt` 120 s (đã PASS và được duyệt ở #137); bản kiểm toán Gemini đã có ở `docs/GEMINI_PR129_KIEM_TOAN.md`. Phần còn thiếu là bằng chứng SIGKILL theo từng thao tác ghi và từng pha cho backup/restore/relocate.
- Sửa mã sản phẩm: `Manifest.publish` ghi journal nguyên tử (tên tạm rồi đổi tên; trước đó SIGKILL giữa mở và ghi để lại journal rỗng chặn mọi lần sao lưu sau); `recoverReplaceJournal` chấp nhận bản live đã được Store mở khi bản cũ đã cất đúng SHA-256 và bản live mang đúng MST/Product/databaseId của giao dịch. Dọn `-wal/-shm` mồ côi đã có sẵn ở main.
- Test mới (Linux: bộ đầy đủ 1640/1643, 0 lỗi): `backup-publish-sigkill-quet`, `replace-database-sigkill-moi-pha`, `relocate-sigkill-moi-pha`, `backup-ban-tot-giu-nguyen`, `replace-database-nguon-khong-tin-cay`. Chi tiết và 7 đột biến: `docs/EVIDENCE_BACKUP_JOURNAL_P0.md`. Chưa đổi trạng thái hàng ma trận nào; chờ CI Windows trên đúng SHA.
- CI Windows run `49041877302` (workflow_dispatch) trên `fe7e8073a34eb33f1e2e388bbbe3dcc5694b7ce8`: thành công cả ba job (chất lượng mã, bố cục Word/LibreOffice Linux không root, build Windows); `release` bỏ qua đúng thiết kế. Unit 1643 test: 1639 đạt, 0 lỗi, 4 bỏ qua; e2e Electron 185/185 bộ, 3867 kiểm tra đạt, 0 lỗi, 6 bỏ qua (thiếu công cụ). Artifact `HAKQN-Setup-fe7e8073a34eb33f1e2e388bbbe3dcc5694b7ce8` (16648047623). Lần chạy đầu `49040611926` trên `712112203e21` hỏng do mục CHANGELOG "Chưa phát hành" và cách nhận diện SIGKILL trên Windows; đã sửa, không gỡ hay nới test.
- Windows: `process.kill` lên chính mình không có tín hiệu (mã thoát khác 0, signal=null); helper `tests/helpers/sigkill-quet.js` chuẩn hóa thành SIGKILL khi tiến trình con không in `HAK_FS_OPS`.

## Bảo trì 12/12/2026 — kiểm chứng tiếp PR #137

- Đã đo lại npm audit trên main `666f195` (13: 1 critical, 1 high, 10 moderate, 1 low) và nhánh bảo trì (0). Electron 45.7.0 là bản mới nhất dòng 45.x tại lần kiểm. SheetJS tiếp tục lấy tarball 0.20.3 từ CDN chính thức.
- Unit trên Linux không root đạt 1.555/1.555 ở main và 1.557/1.557 sau thay đổi, không lỗi hay bỏ qua. Chromium giữ nguồn danh bạ v1 nguyên byte, xuất riêng hồ sơ đủ điều kiện và toàn bộ dòng trùng/kém hợp lệ kèm lý do. Kiểm thử xác nhận hướng dẫn thu hồi giấy phép FSC offline hiển thị đúng.
- CI Windows `48926089958` trên `0f31dd995319a90afd39cece3691d77863183f1b` đạt 1.551/1.555 unit (4 phần bỏ qua theo hệ điều hành), 185/185 bộ Electron, 3.867 kiểm tra đạt và 6 phần bỏ qua. Chrome và Edge QA đạt ở run `48926089985`.
- Windows Electron run `48936672966` trên `4fb03cc04826a00cd750d7f7fcdf3a66f7b11af4` đạt 185/185 bộ, 3.867 kiểm tra đạt, 0 lỗi, 6 phần bỏ qua (5 cần LibreOffice và 1 cần cây nguồn v1.4.33 trong bộ Electron; artifact `16602787712`). Các bộ bảo vệ admin cuối lần lượt 15, 5, 41, 16 kiểm tra đạt; Excel A/B/C đạt 33. Windows unit 1.553 đạt, 4 bỏ qua theo hệ điều hành; Ubuntu unit 1.557/1.557. Word/PDF đạt 159 kiểm tra. Các bước cài, ghi/mở lại và nâng cấp Windows, gồm cài đè từ production 3.9.0, đều đạt trên commit mã này.
- Ma trận thực tế ở main `666f195` và snapshot PR trước rà tiếp là 84 PASS / 116 PARTIAL / 10 BLOCKED. Mốc 86/114 ở đợt 8 là thống kê lịch sử. Đã đóng **13 PARTIAL** bằng bằng chứng đúng commit: TC-23/42/43/45/61, LC-02/08, RC-19/25/51/52/53/54. Sau bước này, ma trận có **97 PASS / 103 PARTIAL / 10 BLOCKED**.
- Trong tám mục thiếu mã lịch sử, LC-02/08 đã có bằng chứng Windows. LC-06/07 đã có công cụ đối chiếu và tải bản sao thủ công, LC-37 đã hiển thị giới hạn nghiệp vụ. Bằng chứng ban đầu của ba mục này là Chromium Linux và test verifier. LC-17/26 đã có luồng cấp lại từng hồ sơ và xác thực lại các thao tác đơn lẻ. Cấp hàng loạt thuộc P2. LC-38 cần đặc tả rotation được phê duyệt để đổi chính sách verifier.
- Chủ sở hữu duyệt ngưỡng `issuedAt` 120 giây, nghiệm thu TC-10 theo chức năng hiện có và giữ mẫu Excel chung ở TC-26. Windows xác nhận mức +120 giây đạt, +121 giây bị từ chối; hạn hết hiệu lực vẫn được kiểm như cũ. TC-10 và TC-26 lên PASS sau đối chiếu các bộ `e2e-admin-cuoi*` và `e2e-excel-abc` cùng hồ sơ KCS đợt 8. Kết quả sau quyết định thứ nhất là **99 PASS / 101 PARTIAL / 10 BLOCKED**.
- Chủ sở hữu duyệt giữ nguyên danh bạ gốc và đối chiếu trên bản sao (LC-06/07), chốt cấp lại và xác thực thao tác đơn lẻ (LC-17/26), và duyệt hiển thị giới hạn thu hồi FSC offline (LC-37). Đối chiếu log Chromium, Chrome/Edge và RC-53 trên mã `4fb03cc`; thêm năm hàng PASS đúng phạm vi đó. Cấp hàng loạt theo dõi P2. LC-38 giữ PARTIAL theo chính sách hiện hành về khóa/verifier. Tổng đợt bảo trì đóng **20 PARTIAL**, ma trận **104 PASS / 96 PARTIAL / 10 BLOCKED**. Danh mục 16 nhánh và đề xuất bảo trì nằm ở mục lịch sử bên dưới.

## Nhật ký đầu đợt bảo trì 12/12/2026 — PR draft #137 trên `chore/bao-tri-2026-12-12`

- Baseline là `origin/main` SHA `666f1952edf3f9a81c404e0271b2bcf17ef022f3`. Lần `npm audit` trước sửa: **13 lỗ hổng** (1 critical, 1 high, 10 moderate, 1 low); audit hiện tại `npm audit --json`: **0**. Overrides hiện khóa `glob`, `cross-spawn`, `tar`, `node-gyp`, `minimatch`; Electron `45.7.0`; SheetJS giữ nguyên URL CDN `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`.
- Kiểm thử `npm test` baseline và sau thay đổi chưa thành công cục bộ: `npm ci` dừng khi `better-sqlite3@13.2.0`/node-gyp không tìm thấy Visual Studio C++ Build Tools; lần `npm test` mới nhất dừng ở `Cannot find module 'electron'`. Đây không phải kết quả suite hợp lệ. Test LC-08 riêng cũng chưa chạy được do môi trường thiếu `better-sqlite3`.
- LC-02: parser issuer RC2 từ chối request HAK4 không hợp lệ; test nhánh này có trong CI nhưng chưa có kết quả suite xanh. LC-08: sổ RC2 ghi `companyName` tại từng lần cấp, tương thích bản ghi cũ, hiển thị/xuất JSON/CSV. CI SHA `bde92a2` cho thấy test thao tác xuất JSON khi section “Sổ phát hành” đang ẩn; trên SHA `490ab22`, lần sửa đầu làm test qua đoạn export nhưng dừng tại `#savedCompany` vì đã rời tab Cấp phép. Đã bổ sung điều hướng trở lại trước thao tác chọn hồ sơ; chờ CI exact-SHA. Hai hàng **vẫn PARTIAL**. Số PARTIAL đóng trong đợt: **0**.
- Thống kê 114 PARTIAL hiện tại không đổi; phân loại 8 mục thiếu mã được điều chỉnh tạm theo bằng chứng: LC-02 và LC-08 chuyển sang “thiếu bằng chứng (chờ test/CI exact-SHA)”; còn **6 thiếu mã, 47 thiếu test, 6 thiếu bằng chứng, 55 thiếu điều kiện ngoài**. Không nâng PASS. Các mục thiếu mã khác còn quyết định/phạm vi/giới hạn chưa được chủ sở hữu duyệt.
- `renderer/index.html`: 18.997 dòng, 3.028.279 byte; kế hoạch tách module được cập nhật tại `docs/KE_HOACH_TACH_CODE.md`, chỉ tài liệu trong PR này. `legacy-html/HAK_HoSoKhaiThac_3.html` vẫn được dùng bởi `scripts/e2e-fsc29-html-cu.js` và ma trận FSC-29; không đề xuất xóa. Chỉ ghi đề xuất phân loại docs cũ vào `docs/archive/`, chưa di chuyển file.
- Đối chiếu đủ 16 nhánh remote với `origin/main` bằng merge-base, lịch sử, patch-equivalence, nội dung commit và diff cây (không chỉ đếm commit). Nhiều nhánh dựa trên snapshot cũ và xóa hàng chục nghìn dòng khi so cây; không nhánh nào được gộp nguyên nhánh hoặc xóa trong đợt này. Đề xuất riêng:

| Nhánh | Nội dung riêng so với main / quan hệ PR | Đề xuất |
|---|---|---|
| `codex/fsc-o04-restore-ci` | 2 patch: khôi phục O04 với journal SQLite và dùng đường writer lease trên Windows; khoảng cách lịch sử 200 main-only / 2 branch-only. | **Giữ** để đối chiếu luồng phục hồi/lease hiện hành; chỉ port từng sửa còn thiếu sau khi diff mã hiện tại, không gộp nhánh cũ. |
| `docs/fsc-3.9.1-agent-handover` | 1 commit, một tài liệu bàn giao FSC 3.9.1. | **Giữ** làm lịch sử; có thể chuyển tài liệu vào `docs/archive/` sau khi xác nhận liên kết. |
| `docs/hak-v33-fsc-handoff-20261201` | 6 patch về prompt/checklist và bàn giao chuẩn V3.3; có nội dung được các nhánh consolidated sau kế thừa/chỉnh tiếp. | **Giữ** làm nguồn; không gộp nguyên nhánh, chỉ hợp nhất phần còn hiệu lực vào bộ chuẩn mới hơn. |
| `docs/license-center-recovery-qa-20261202` | 14 patch gồm issuer RC2 BC/XH, UI preview và bộ tài liệu chuẩn đa ứng dụng; là nhánh nền nội dung của PR #124, nhưng xa main và diff cây có xóa lớn. | **Giữ tạm** tới khi xử lý xong PR #124/#125 và kiểm kê docs; chỉ dùng PR/commit cần thiết, không gộp cả snapshot. |
| `docs/license-center-ui-preview-20261202` | 13 patch, gồm HTML preview RC1 và các tài liệu archive; khác nhánh trên chủ yếu ở commit issuer RC2. | **Giữ** preview làm tham khảo; không gộp nguyên nhánh, chọn riêng tài liệu còn dùng. |
| `docs/standards-package-ux01-autoenv-20261202` | 12 patch cập nhật standards archive, handoff nhiều ứng dụng, UX-01/AUTO-ENV. | **Giữ** làm nguồn tài liệu; rà tính trùng/lựa chọn trước khi đưa nội dung vào chuẩn chính. |
| `gemini-task-ledger` | 2 commit thêm README và quota ledger chia sẻ, ghi rõ không cấp quyền gọi API thật. | **Giữ** tới khi xác nhận phần ledger có cần độc lập ngoài runner; so trùng với PR #129 trước khi chọn cherry-pick. |
| `gemini/synthetic-task-runner-v1` | 70 patch gồm runner synthetic, quota/audit ledger, cổng fail-closed, workflow và test offline; PR #129 đang OPEN, các check đã thấy trên head `3ac64c6` đều xanh, release bị skip theo thiết kế. | **Giữ PR #129 mở** để review; không gộp trong đợt bảo trì, không bật API Gemini thật. |
| `handoff/acceptance-execution-v1-20261201` | 2 patch tài liệu hướng dẫn nghiệm thu/blocker và handoff V3.3. | **Giữ** làm nguồn tham khảo; hợp nhất chọn lọc, không gộp snapshot cũ. |
| `handoff/data-ownership-v1-20261201` | 3 patch gồm standard ownership + tài liệu nghiệm thu/handoff tiền nhiệm. | **Giữ** standard data ownership để đánh giá riêng; không gộp nguyên nhánh. |
| `handoff/hak-all-standards-20261202` | 7 patch đóng gói chuẩn đa ứng dụng; commit assemble xóa các tệp workflow/config và tạo cây thay thế ở thư mục khác (diff cây có khoảng 85 nghìn dòng xóa). | **Không gộp nguyên nhánh**; **giữ** làm nguồn lấy tài liệu sau khi kiểm kê, không xóa nhánh. |
| `handoff/o04-recovery-20261202` | 4 patch, gồm chỉ thị O04 recovery/cutover và standard ownership/execution. | **Giữ** chỉ thị làm tham khảo; đối chiếu quyết định hiện hành trước khi tái sử dụng, không gộp snapshot. |
| `handoff/v33-consolidated-20261202` | 10 patch; ngoài chuẩn V3.3 có UX-01, AUTO-ENV và ONE-LEAD. | **Giữ** chờ kiểm tra phần cần chủ sở hữu quyết định; chỉ áp dụng nội dung đã duyệt, không gộp nguyên nhánh. |
| `qa/luong-rc2-audit-fields` | 17 patch, gồm issuer RC2, E2E adapter Lương và che dữ liệu nhạy cảm; là base của PR #125. | **Giữ** làm base/dependency của PR #125, không nhập độc lập để tránh bỏ qua chuỗi thay đổi. |
| `qa/luong-rc2-interop` | 16 patch, gồm adapter Lương và kiểm lỗi journal; PR #124 OPEN, hiện chưa có check run trên head `6acc4e9`. | **Giữ PR #124 mở** để chạy/đọc CI và review đúng head; chưa gộp. |
| `qa/luong-rc2-vault-controls` | 21 patch thêm khóa issuer, vault rotation, kiểm admin scope và E2E; PR #125 OPEN trên base `qa/luong-rc2-audit-fields`; Chrome/Edge xanh ở run `47274030329` trên head `b229c15`. | **Giữ PR #125 mở**; các browser check cũ không thay CI/review cho đầu nhánh hiện tại. Không gộp riêng hoặc đổi protocol/khóa. |

Không có đề xuất xóa tự động; người sở hữu quyết định xóa nhánh sau khi nội dung cần thiết đã được nhập/lưu trữ và PR liên quan đã đóng.
- Đề xuất phân loại tài liệu (chưa di chuyển): đưa ghi chú phát hành lịch sử `docs/GHI_CHU_PHAT_HANH_2.2.0.md`–`3.9.2.md`, bàn giao phiên bản cũ `docs/BAN_GIAO_AGENT_TIEP_THEO_3.5*.md`, `docs/BAN_GIAO_AGENT_TIEP_THEO_3.9.1.md`, `docs/KCS_LAN2_BAN_GIAO_3.9.1.md` và prompt handoff đã hết hiệu lực vào `docs/archive/`; giữ ghi chú phát hành 3.9.3 và tài liệu kiểm định/ma trận đang dùng ở vị trí hiện tại. Chưa di chuyển file nào.
- CI PR #137 trên SHA `d0dd3245` tìm ra xung đột `node-gyp@12.4.0`/`tar@8`; đã nâng override lên `node-gyp@13.2.0`. Chrome/Edge run `48923860340` ban đầu đỏ vì assertion CSV chưa tính `companyName`; đã sửa và run `48924530607` xanh trên SHA `bde92a2`. Tại SHA `bde92a2`, quality/audit run `48924530678` xanh, NTFS run `48924530606` xanh; Windows Chrome/Edge run `48924530607` xanh. Cùng run, Windows unit và Ubuntu unit/PDF đều dừng ở LC-08 (1554 pass, 1 fail): sau khi điều hướng để export, test vẫn thao tác `#savedCompany` trong tab Cấp phép đang ẩn. Windows E2E bị skip do unit fail. Đã thêm điều hướng trở lại tab Cấp phép, cần CI exact-SHA mới. Audit CI: 0 lỗ hổng.
- Nhánh `chore/bao-tri-2026-12-12` đã push; PR draft #137 mở, base `main` tại `666f1952…`. Sau bản sửa điều hướng trong test, cần commit tiếng Việt, push và xác minh CI đúng SHA. Không merge, tag/release, xóa nhánh, đổi protocol/license/key.
- **Chờ chủ sở hữu quyết:** duyệt dung sai 120 giây cho `issuedAt`; TC-10 “xóa admin cuối” (sản phẩm không có thao tác xóa tài khoản); TC-26 mapping cột Excel theo công ty; quy trình thủ công cho danh bạ trùng MST LC-06/07; có phê duyệt cho cấp/re-auth hàng loạt LC-17/26 không; chính sách/giới hạn với thu hồi offline LC-37 và revision/key rotation LC-38 (không triển khai khi chưa duyệt, không đổi protocol/khóa).

## Đợt 8 ngày 07/12/2026 — SHA mã `f852e255c31567d88a6497d8a1f9f63363e85153`

- CI Windows xanh: run 47787175635 (pull_request) và 47787170684 (push): 1351 unit test (1347 đạt, 0 lỗi, 4 bỏ qua), e2e 168/168 bộ, 3482 kiểm tra đạt, 0 lỗi. EXE 3.9.1 artifact 16047999790, SHA-256 `8e5ae6337d28049afd9eddd850d3a4ac966a6a7365469fe13431c21b7217db1f` (khớp BUILD_INFO và SHA256SUMS, qa=false). Thay cho EXE `69db9c72…` (0dc2017) vì mã sản phẩm đổi (3 thay đổi dưới đây).
- Thay đổi mã sản phẩm: (1) `src/capphep.js`: dung sai 120 s cho `issuedAt` trong tương lai (`ISSUED_AT_FUTURE_SKEW_SEC`), nguyên nhân gốc flake `e2e-datlai-mat-khau` và lỗi người dùng thật khi đồng hồ máy cấp phép đi trước; không nới `expiresAt`, chữ ký, ràng buộc phiên/máy/sản phẩm, dùng một lần hay đồng hồ lùi; **cần chủ sở hữu duyệt con số 120 s**; (2) `src/main.js`: cổng test-only `HAKQN_TEST_NO_EXTERNAL_OWNER` (chỉ khi không đóng gói, nằm trong `TEST_ONLY_ENV`; CI kiểm gói production bắt buộc cổng này); (3) `src/docphieucan.js`, `ui/app/14-thao-tac.js`, `ui/app/30-cai-dat-danh-muc.js`, `renderer/index.html`: báo cột Excel không nhận ra thay vì bỏ qua âm thầm.
- TC-10: bảng 15 lớp bảo vệ, mỗi lớp có test riêng và đột biến riêng (KCS tự đột biến lại 8 lớp, xác nhận); nhánh `hasExternalOwner=false` kiểm qua IPC thật bằng cổng thử; phiên khóa được thăm dò. Giữ PARTIAL: cần chủ sở hữu xác nhận "xóa admin cuối" thỏa vì sản phẩm không có thao tác xóa tài khoản, và chấp nhận L3/L4/L5 chỉ có bằng chứng bảng chân trị đọc mã (bị lớp khác che ở IPC).
- TC-26: giữ PARTIAL: sản phẩm không có cấu hình mapping cột Excel theo công ty (chỉ tabmap/sheetUrl, đã chứng minh cô lập A/B/C trên đường production); đường nhập nhân công/đội xe hàng loạt chỉ có ở bản thử.
- Lệch `issuedAt`: bảng dung sai và 16 test mới (`tests/capphep-lech-gio.test.js`), e2e lệch giờ dương/âm/vượt ngưỡng, bỏ chờ đồng hồ che lỗi trong harness; lặp 60/60 trên Linux, `e2e-datlai-mat-khau` 38 đạt trên Windows CI. Lỗi chưa tái hiện tự nhiên trên Linux; bằng chứng Windows là một lượt xanh, tiếp tục theo dõi.
- Ma trận: 86 PASS / 114 PARTIAL / 0 NO_EVIDENCE / 10 BLOCKED. Phân loại 114 PARTIAL: thiếu mã 8, thiếu test 47, thiếu bằng chứng 4, thiếu điều kiện ngoài 55 (docs/PARTIAL_PHAN_LOAI_DOT8.md). Gói nghiệm thu thật (Windows QA, Google OAuth, phần cứng, ký số, issuer production): docs/GOI_NGHIEM_THU_THAT.md.

## Đợt 7b ngày 07/12/2026 — CI Windows xanh trên SHA mã `0dc2017c0ff1604b885d776fee1cc76bd9b715b0` (mã sản phẩm không đổi so với `415c0b3`/`33e8fe9`)

- CI: run pull_request 47751163177 và push 47751156972 đều thành công. 1270 unit test (1266 đạt, 0 lỗi, 4 bỏ qua); e2e 164/164 bộ, 3375 kiểm tra đạt, 0 lỗi; `e2e-datlai-mat-khau` 36 đạt (21,6 s), `e2e-admin-cuoi` 15 đạt, `e2e-admin-cuoi-bo-sung` 5 đạt.
- EXE 3.9.1: artifact 16033275999, SHA-256 `69db9c72bd0f2cea0eb7c1acca8f949ffc1458b70065770e2c24892c970334fd` (khớp BUILD_INFO và SHA256SUMS, qa=false).

## Đợt 7 ngày 07/12/2026 — khép bằng chứng KCS (TC-10, flake e2e-datlai-mat-khau)

- KCS độc lập đột biến TC-10: test cũ bắt 7/15 đột biến lớp riêng lẻ (các lớp còn lại bị lớp dư thừa che), không phát hiện việc bỏ lớp "phiên khóa"; nhánh `hasExternalOwner=false` không với tới qua IPC. Không có lỗi sản phẩm. Thêm `tests/tc10-lop-bao-ve-bo-sung.test.js` (7 test) và `scripts/e2e-admin-cuoi-bo-sung.js` (5 kiểm tra, đăng ký e2e-all). TC-10 giữ PARTIAL tới khi CI Windows đạt.
- TC-26: yêu cầu gốc "Mapping/default tách biệt nếu áp dụng"; không thiếu chức năng bắt buộc; giữ PARTIAL (phạm vi nhập hẹp), không tự nâng PASS.
- Flake `e2e-datlai-mat-khau:140`: nghi lệch đồng hồ giữa Chrome (HTML cấp phép ghi `issuedAt` không lùi) và app (`src/capphep.js:98` từ chối `issuedAt > now`); tái hiện được khi giả lập lệch 1,5 s, chưa đo được trên runner Windows. Harness nay chờ giờ app tới `issuedAt` và nêu rõ lý do khi app từ chối.

## Đợt 6 ngày 07/12/2026 — SHA mã `415c0b3a70df0b04721c73b0c682be1da950fe42` (mã sản phẩm không đổi so với `33e8fe9`)

- CI: run pull_request 47739943911 thành công (1263 unit test: 1259 đạt, 0 lỗi, 4 bỏ qua; e2e 163/163 bộ, 3370 kiểm tra; `e2e-admin-cuoi` 15 đạt, `e2e-mau-hai-cong-ty` 14 đạt). Run push 47739938598 cùng SHA: `e2e-datlai-mat-khau` lỗi chờ form ở `scripts/e2e-datlai-mat-khau.js:140` (flake sẵn có, từng lỗi cùng dòng ở run 46895219227; script và mã `src` không đổi; cùng SHA đạt 36/36 ở run pull_request).
- EXE 3.9.1: artifact 16028495748, SHA-256 `3740deeeff872d850362d74f82033b1a7454dae7dab5058090b4571f8a3a7bb2` (khớp BUILD_INFO và SHA256SUMS, qa=false). `src/` và `renderer/` trong asar giống hệt nguồn `415c0b3` và `33e8fe9`. Thay cho EXE `89990bfc…` (33e8fe9).
- KCS độc lập: không lỗi cần sửa. Hai test Google mới (logout + token legacy; Drive 3xx tới endpoint không tin cậy) bị đột biến bắt đúng. TC-10, TC-26, TC-25, FSC-02 giữ PARTIAL. Ma trận 68 PASS / 132 PARTIAL / 0 NO_EVIDENCE / 10 BLOCKED.

## Đợt 6 ngày 07/12/2026 — TC-10, TC-26 và hai khoảng trống Google (cục bộ, chưa push, chưa CI)

- TC-10: `scripts/e2e-admin-cuoi.js` (Electron, đăng ký trong `e2e-all`) kiểm qua IPC thật: chủ không bị `users:*`/`account:disable` vô hiệu hóa hay hạ quyền, phiên thành viên admin và chế độ single bị FORBIDDEN, băm `local-account.json`/`company-users.json` không đổi sau mỗi lần từ chối. Đột biến trên bản sao: bỏ `!memberSession`+bảng quyền+`unlocked` cùng lúc, bỏ chặn mode single, bỏ chặn `account:disable` đều làm e2e FAIL (nhiều lớp chặn chồng nhau nên bỏ một lớp riêng lẻ không đủ làm fail). Giữ PARTIAL: nhánh admin thành viên cuối (`hasExternalOwner=false`) không với tới được qua IPC; không có thao tác xóa; chờ CI Windows.
- TC-26: `scripts/e2e-mau-hai-cong-ty.js` (hai công ty, nạp Excel mẫu nhân công, đếm bản ghi + băm SQLite) và `tests/lookup-mapping-cong-ty.test.js` (ánh xạ tab theo DB từng công ty). Giữ PARTIAL: không có cấu hình Excel riêng theo công ty; e2e chạy trên đường nhập của bản thử, chỉ phủ nhân công; chờ CI Windows.
- Google (`tests/google-auth.test.js`): logout với token legacy ở mọi vị trí (không xóa/nạp/tạo tệp, đăng nhập lại qua OAuth) và `exportXlsx` gặp 3xx sang endpoint lạ (chặn, không yêu cầu thứ hai, không rò Authorization). Đột biến trên bản sao: bỏ `isTrustedEndpoint(loc)`, thay bằng chỉ kiểm https, logout xóa legacy, loadRefresh nạp legacy, logout ghi marker đều làm test mới FAIL.
- Không đổi mã sản phẩm. Số đếm ma trận giữ 68 PASS / 132 PARTIAL / 0 NO_EVIDENCE / 10 BLOCKED.

## Đợt 5 ngày 07/12/2026 — bằng chứng test cục bộ (chưa push, chưa CI)

- Xử lý 9 hàng NO_EVIDENCE: LC-10, LC-11 lên PASS; LC-06, 07, 41, RC-59 lên PARTIAL có test; LC-17, 37, 38 ghi "không hỗ trợ trong 3.9.1" kèm bằng chứng grep và test hành vi hiện tại. Thêm 10 hàng PASS (RC-04/10/14/15/21/22, LC-09/12/13/35). Ma trận: 68 PASS, 132 PARTIAL, 0 NO_EVIDENCE, 10 BLOCKED.
- Test mới: license-center-lc, license-offline-semantics, hakr1-bien-rc, upgrade-390-du-lieu (fixture sinh từ mã tag v3.9.0), qa-scripts.
- Chuẩn bị chưa chạy: scripts/qa-windows-upgrade-390-391.js (docs/QA_NANG_CAP_390_391.md), scripts/qa-google-real.js (docs/QA_GOOGLE_THAT.md).
- Phân loại 135 PARTIAL: docs/PARTIAL_PHAN_LOAI_3.9.1.md. Không phát hiện lỗi sản phẩm; không đổi mã sản phẩm.

## Đợt 4 ngày 07/12/2026 — ứng viên cuối SHA mã `33e8fe9e26464268e6ce49ed927961369d05e17a`

- CI xanh: run 47715291353 (build Windows job 146290017788): 1220 unit test (1216 đạt, 0 lỗi, 4 bỏ qua), e2e Electron 161/161 bộ, 3341 kiểm tra đạt, 0 lỗi, 6 phần bỏ qua (thiếu công cụ). Run trùng 47715295029 chạy cùng SHA.
- Bộ cài 3.9.1: artifact 16017202703, SHA-256 `89990bfcd047fc3ff3182597cfa94f6c9fd851d2a1400cea896726d253a77e55` (khớp BUILD_INFO và SHA256SUMS; qa=false). Thay cho bản 3ba2486 (`3f216035…`); chỉ khác ở test, mã chạy không đổi chức năng.
- e2e-google-ca03 (21 đạt) và e2e-google-ca06 (16 đạt) đạt trên Windows, gồm token legacy mã hóa DPAPI không bị nạp/di chuyển/xóa. Dùng Google giả lập; không nâng Google thật.
- Cấp phép trên Linux: container không có keyring (safeStorage.isEncryptionAvailable=false, backend basic_text) nên không kích hoạt được; đây là lỗi môi trường, không phải mã nguồn. Không bypass. Ca nâng cấp 3.9.0 đã kích hoạt trên Windows giữ BLOCKED.

## Đợt 3 ngày 06/12/2026 — SHA mã `3ba248677b6d262815fa045d8cfb1c7171d8c4d4`

- CI xanh: run 47676524183 / 47676529672 (build Windows job 146167497864): 1219 unit test (1215 đạt, 0 lỗi, 4 bỏ qua), e2e Electron 161/161 bộ, 3339 kiểm tra đạt, 0 lỗi.
- Bộ cài 3.9.1: artifact 16001437053, SHA-256 `3f216035579974041b20e1b5951663c82be26189a465be92a6c3155d16f25135` (khớp BUILD_INFO và SHA256SUMS).
- OAuth: Ca 03 và Ca 06 đạt trên Windows với Google GIẢ LẬP; Google thật chưa kiểm (TC-25 PARTIAL).
- Thêm: kiểm gói phát hành trong CI; test TC-11/12/19/68; sửa tệp sidecar mồ côi ở replaceDatabase.
- Chính sách Google 3.9.1 (chủ sở hữu quyết định): bỏ tự chuyển token legacy; localhost không còn mặc định tin cậy làm máy chủ token/Drive. SHA mã 3ba2486, CI 47676524183.
- Ma trận: 56 PASS / 135 PARTIAL / 9 NO_EVIDENCE / 10 BLOCKED. Dòng PASS mới chờ KCS độc lập.
- Chưa có: nâng cấp từ 3.9.0 đã kích hoạt (thiếu hồ sơ QA hợp lệ), Google thật, ổ đầy/mất điện vật lý. Recovery production giữ TẮT.

## Kiểm tra và tích hợp ngày 04/12/2026

- CI #541 đã hoàn tất tại `f4e5efd0d5b4416e3237101b14a321f9e1f3a54a`. Chất lượng mã, Word/PDF và build Windows đều đạt. Windows chạy 156/156 bộ Electron với 3.256 kiểm tra đạt và 6 mục bỏ qua theo công cụ hoặc fixture. Word/PDF qua 159 kiểm tra. Job phát hành được bỏ qua. [CI #541](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47078452736)
- Kiểm trực tiếp artifact 15708326916. EXE 132.968.080 byte có SHA-256 `1fa30c9593d995dfd8d27e780f239ac6dc1a35655d88c364a20edaf9277c1f5d`. BUILD_INFO và SHA256SUMS khớp. 96 tệp ứng dụng trong app.asar trùng mã nguồn, gói x64 dùng public key HAK V4 production và `qa=false`. Cài chồng silent từ 3.9.0 đạt trên hồ sơ chưa có giấy phép. [Artifact](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47078452736/artifacts/15708326916)
- PR #122 đã nằm trong lịch sử PR #123. PR #124 và #125 là các nhánh của License Center QA. Khi tích hợp vault, giữ adapter FSC, hash, golden vectors và bộ kiểm thử hiện hữu. HAKR1 production tiếp tục tắt.
- Nhóm thay đổi sau #541 gồm rollback Recovery khi lỗi ghi COMMITTED, kiểm mất mốc thời gian QA, kiểm Setup với SQLite ở thư mục ngoài, tách tệp in tạm theo hồ sơ và lượt in, ca khôi phục riêng bảo toàn bản nháp và danh mục, và các ca kiểm Setup repair, rollback, gỡ và cài lại. Bộ cài #541 dùng để tham chiếu SHA cũ.
- SHA mã tích hợp `3eeac7d350eb411be1ba91ebc78b1c7a6ddb1a3f`. Unit Linux 1.160/1.160 đạt tại `f3aa2e1c574524afd64772dbcf5f293d8e091402`. Commit tiếp theo chỉ đổi cách fixture Electron truy cập filesystem trong main process. Đối chiếu trước đó của KCS áp dụng đúng `f4e5efd`. [Báo cáo KCS](HAK_KCS_INDEPENDENT_REPORT.md)
- Electron Linux trên mã tích hợp đạt 361/361 trong 5 bộ, gồm `congty-giayphep` 197, `lorung` 60, `ux01-isolation` 22, `reports` 48 và `inde` 34. Ca lỗi ghi COMMITTED qua IPC giữ credential và trạng thái khóa. Ứng dụng nhận yêu cầu mới và đổi mật khẩu thành công sau khi bỏ lỗi ghi. Kiểm bằng khóa QA và lỗi chèn tại ghi journal.
- Các cổng nghiệm thu còn mở gồm Windows trên candidate tích hợp, nâng cấp hồ sơ 3.9.0 đã kích hoạt, thử mất điện/ngắt ổ vật lý, OAuth thật, hợp nhất chọn lọc vault QA, và KCS trên artifact cuối. Mốc hiện tại có 3 PASS, 190 PARTIAL, 17 BLOCKED trên 210 dòng.

## Mốc kiểm tiếp theo ngày 03/12/2026

- SHA `5050d7b1e6fc8b61b869ff74e306285ad5bc6c08` qua 3/3 job ở [CI 47036902331](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47036902331). Windows cài sạch, chạy, ghi, nâng cấp và kiểm Setup mở song song đạt. Windows Electron 156/156 bộ, 3.241 kiểm tra đạt, 6 mục bỏ qua theo công cụ hoặc fixture. Word/PDF chạy 159 kiểm tra.
- [Artifact 15688907920](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47036902331/artifacts/15688907920) có EXE 132.967.615 byte, SHA-256 `eb5430d5b56f13361b7a14d5679ca81a8e0caec854eeece4f25100be368b5d02`. ZIP khớp digest GitHub. BUILD_INFO.txt, BUILD_INFO.json và SHA256SUMS.txt khớp. Đối chiếu trực tiếp 96 tệp `src/` và `renderer/` trong app.asar đều khớp SHA. Gói dùng policy HAK V4 chính thức, qa=false. Nâng cấp trên hồ sơ chưa có giấy phép đạt, Authenticode chưa ký.
- LT-13 nằm tại SHA mã `f6aac3b52b18e549efb11763ea0661c3c470d1bd`. Nhập lặp theo lô giữ JSON, dấu thời gian nguồn, băm lô và không tạo bản nháp. Phiếu cân chỉ cập nhật dấu nguồn sau khi lưu thành công. Đối chiếu 206/206 XML bản in không khác. Cần CI đúng HEAD nhận LT-13 trước khi xác nhận artifact mới.
- Bản sửa `058f58ff32dfed68d65951dedfa590edd9fe48d7` giữ nguyên dữ liệu đọc lại từ SQLite và hai bản nháp khi lần ghi tra cứu thất bại. Thử lại ghi thông tin vào đúng lô, giữ phiếu đã lưu và chỉ đưa phiếu nhập vào bản nháp. Trong khi ghi, hộp thoại chặn thao tác trùng và luồng Lưu và đóng đợi hoàn tất. Linux đạt 1.155/1.155 unit, Electron lookup2 đạt 41/41, đối chiếu 206/206 tệp `word/document.xml` với baseline 3.9.0. [Kiểm tra PR #123](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/123/checks)
- Trên cùng SHA mã, 29/29 ca sao lưu, khôi phục và bản nháp đạt. Khôi phục riêng giữ bản nháp lô khác và giữ mục công ty hiện hành khi trùng ID. Ctrl+B báo lỗi và dừng sao lưu khi ghi chờ thất bại. Một lô lỗi tạo bản dự phòng Sheets không chặn ghi lô khác. Bằng chứng ở `tests/backup-quick-and-granular-draft.test.js`, `tests/granular-restore.test.js`, `tests/khosaoluu.test.js` và `tests/nhap-kiem-ky.test.js`.
- Kiểm lại HAKR1/HAKRA1 ở `c0f5f88d416ea988039cefc54a04f9d8835a4b82` trên Linux và Chromium với khóa QA. 12/12 ca đạt, kể cả cả hai phạm vi COMPANY_ADMIN và INSTALL_ADMIN. RC-27 đã xác nhận xử lý tệp đồng hồ hỏng. Mất mốc thời gian đã khởi tạo và khôi phục an toàn còn cần bằng chứng riêng.
- Ma trận 210 mục có 3 PASS, 190 PARTIAL và 17 BLOCKED. G0–G4 còn chứng cứ bắt buộc và G5 còn điều kiện phát hành. Máy Windows giữ được hồ sơ đã kích hoạt, mất điện vật lý và KCS quyết định trên SHA cuối thuộc đợt nghiệm thu riêng.

# Bàn giao tích hợp FSC 3.9.1 ngày 03/12/2026

- PR #123 kế thừa `5ddf3f15e78eb6007a7bfcf3e46f364f541537ee` và PR #122, giữ mục tiêu 3.9.1. SHA mã nguồn ghi sổ `e874de8f37bbf578ad94e692ace7c07425307dc2`. [Hồ sơ tiếp tục](HAK_HANDOFF_2026-12-03.md)
- Ưu tiên giữ nhánh hiện tại làm gốc. Nhánh O04 cũ được đối chiếu từng luồng. Giữ DM và RecoveryGrant mới hơn, đưa vào các phần còn thiếu của OAuth, JSON và GUI. Không nhập trùng bộ máy restore hoặc verifier cũ.
- Đã kiểm SHA-256 của EXE từ artifact 15633718740 đúng CI #526. Khôi phục SQLite qua UI chỉ ở QA, kiểm định danh, staging, xác thực quản trị, commit Registry và bảo toàn giấy phép.
- Ma trận 210 tiêu chí đã sửa liên kết bằng chứng ở các dòng cụ thể. Báo cáo độc lập áp dụng phạm vi SHA được ghi trong báo cáo. [KCS độc lập](HAK_KCS_INDEPENDENT_REPORT.md)
- Sau khi bổ sung kiểm thử A/B, SHA `5a1256d7bac6bd84a4ec8d040430ac692ee339b4` đạt 196/196 ca Electron của `congty-giayphep`. TC-02 từ chối phản hồi hoặc payload sai công ty và giữ license B hợp lệ. Ma trận hiện có 2 PASS, 191 PARTIAL, 17 BLOCKED.
---

# HAK V3.3 — checkpoint 01/12/2026

Baseline main: `47f3314699f0b133ddee3f78c93b21af2bf778e7`. Pre-update PR #122 HEAD: `375e0cc5f29b1d62814019d5fc808259247375fc`. Source standards: `203ea17ff50e43312d45e9d649f4e8a1c0915dd8`. Candidate HEAD: xem PR #122; không dùng SHA trước để xác nhận bản mới.

Trạng thái PARTIAL. CI main 46647882388 đang chạy; CI PR cũ 46650983862 đang chờ. Đợt này bổ sung lockout LocalAccount (công ty/Install Admin), 3 ca hồi quy; kế thừa CompanyUsers. Chưa chạy mới. Không đổi license, nghiệp vụ, phiên bản; không merge/release. Bước tiếp: CI đúng HEAD, rà registry/databaseId, last-admin/step-up, RC1 E2E bằng khóa thử. Chín nhóm hồ sơ: progress, manifest, conformance, matrix, migration, security, nghiệp vụ (docs/KET_QUA_KIEM_THU.md), Windows, CHANGELOG.


## Checkpoint registry — baseline PR #122 fc253dd19e3ede13f162750a8e6b1a556e4b1c60
- Phát hiện registry v1 không kiểm tra duplicate canonical MST, version, tên license hợp lệ nhưng lệch MST hoặc dùng chung legacy license. Bổ sung guard read/write/mutation; semantic conflict trả lỗi thay vì tự dựng lại, giữ file gốc và .bad. Giữ luồng phục hồi JSON lỗi cú pháp hiện hành và chuẩn hóa tên file sai định dạng theo test cũ.
- Thêm 2 test hồi quy; chưa chạy CI tại SHA mới. TC-03/39 PARTIAL, databaseId và legacy owner migration còn cần làm. Không đổi license protocol hoặc nghiệp vụ.


## Checkpoint P0 — legacy ownership & member lockout
Base candidate: `96a6d01a5a62b55415da30603143a54e03f78bc5`. Thêm kiểm tra owner trước mở/gắn/chọn lại DB: marker đúng ưu tiên; DB cũ có hồ sơ mà thiếu MST hoặc danh mục MST xung đột thì từ chối; không đổi logic nhập danh mục đối tác. Lockout từng thành viên lưu bền; đăng nhập thành viên khác không xóa khóa đích; giữ bucket throttle chung cho tên không tồn tại và trạng thái chung legacy. Thêm 2 test hồi quy. TC-36/39/63 PARTIAL, chưa chạy test đúng candidate SHA. Chưa hoàn tất databaseId, path isolation, full backup identity và E2E; không đổi license/protocol/business/version. CI trước đang queued; run mới cần xác minh.


## P0 database identity / preflight
Base `0f89ec2f0dd0699c1e6817a576a9a18d565facbe`. Bổ sung UUID v4 và Product ID vào marker SQLite hiện hữu; giữ UUID khi cập nhật giấy phép cùng MST, từ chối marker sai/incomplete; legacy marker vẫn đọc được. Trước openStore kiểm tra DB chỉ đọc qua DM.inspect + owner guard, không tạo DB trắng cho hồ sơ đã đăng ký. 1 regression test mới, chưa chạy. TC-35/36/57 PARTIAL: chưa ràng buộc registry databaseId, restore manifest, relocation và toàn bộ paths; không coi đây là hoàn tất. Không đổi giao thức hoặc key. CI trước queued; cần test đúng HEAD mới.


## P0 registry binding — checkpoint 73aa2022957cb262c1786ce354be64a6be253479
Bổ sung databaseId duy nhất và bất biến trong registry v1; pin sau khi xác minh MST/Product ID và mở DB production-policy hợp lệ. Kiểm tra trước mở, chọn lại thư mục, reattach, relocation có đích sẵn, restore toàn bộ SQLite. DB cùng MST khác UUID hoặc backup cũ thiếu UUID bị chặn tạm thời, chưa có workflow xác nhận thay thế/legacy recovery; không coi TC-35 PASS. QA bypass giữ nguyên. JSON/partial restore, backup manifest, fault injection và path isolation còn thiếu. Thêm một test registry; chưa chạy đúng SHA mới. CI trước queued. Không đổi key/ID/V4/phiên bản/công thức.


## P0 — storage-level identity and path guards
Checkpoint parent `3378adc14b13a466796454f1f0ca6557f763282f`. Validate SQLite binding at storage relocation source/destination/staging/open and full SQLite restore; preserve existing unbound compatibility only when both are unbound. Reject mismatch rather than silently replacing UUID. Add reserved-path and foreign backup overlap checks to new/reattach/open/relocation paths; retain legacy direct MST child exception. Add 3 regression tests (identity mismatch, logical snapshot and UUID copy, paths). Existing fault tests remain. NOT_RUN on new SHA; missing-drive/migration crash/Windows upgrade still require exact-head evidence. JSON/partial restore, full manifest, confirmed admin replacement, TOCTOU and all-path audit remain incomplete. No production key/protocol/business/version change.


## P0 manual backup integrity — parent 47ed42a55b211061615a86188efc9a95ec256008
Added per-file versioned .hakmanifest for bound full manual JSON/SQLite backups (MST, product, databaseId, schema/app version, UTC, size, SHA-256); verify on backup inspection and SQLite staging. Always derive successful paired JSON from SQLite snapshot; second-drive copy checks SHA-256. Added 2 regression tests. Unbound legacy backup compatibility preserved; manifest absence is not proof of origin. Limitations: automatic/pre-migration backup manifests, external import sidecar preservation, trusted JSON restore authorization, same-MST different-UUID confirmation, recovery, fault/E2E/Windows upgrade remain incomplete. Hash is not authentication. No tests executed at candidate; CI pending. No key/protocol/version/business change.


## P0 automatic backup and imported manifest
Parent `d506da76fa028e7aea8fe8888827f9c43ecc6c4b`. Automatic bound SQLite backups now generate/verify manifest, preserve old pair during replacement, check same binding before overwriting and verify secondary drive hashes. Imported SQLite preserves verified source sidecar with renamed file entry; pruning/deletion removes corresponding sidecar. Added one regression test. Pair publication fail-closed on mismatch, not a fully journaled crash-recovery protocol; interrupted pair may need manual recovery. No manifest for old unbound or pre-migration backups yet. Trusted JSON restore, admin UUID replacement and exact-head CI remain incomplete. No PASS claimed.


## CI regression checkpoint
Run #46657369010, HEAD `b6b531a38adab891f172f2a08fcc980acfc63f9d`: Windows 1067/1080 pass, 10 fail, 3 skip; Linux 1069/1080 pass, 10 fail, 1 skip. Quality and production audit pass; installer/E2E skipped. Identical failures: 6 backup/relocation sidecar tests, 2 path diagnostics, 1 CHANGELOG, 1 protected single conversion expectation. Fix empty sidecars on owned backup/staging only; preserve security policy; test asserts same credentials plus persisted throttle. Existing corruption diagnostic restored before path check, still rejects unsafe paths. Candidate not yet tested. New backup manifest/fault tests passed at parent where observed, no full acceptance PASS. Journal crash replay, admin restore and production upgrade pending.


## P0 backup journal candidate — separate stacked branch
Base `0b9eea74ac0ab81366d399312ab3451ec4ce39b8`; CI #46664547051 queued at verification. Add write-ahead per-destination journal, fsync files (directory fsync on non-Windows), hash-verified old pair, idempotent replay on automatic backup/copy, block restore/delete/prune with unresolved journal. Five pure filesystem tests for simulated crash at journal/manifest/payload, malformed journal, unexpected bytes. No test run yet at this head. Limitations: Windows actual power loss and concurrent processes not certified; pre-migration/JSON admin recovery and A-B-C-A remain pending. No key/protocol/version/business change.


## Local evidence — backup journal fault tests
Linux Node v22.16.0, source HEAD `9b233748b005de1fa6a42bb158ef850298c6d65f`, verified Git blob src/backup-manifest.js `5668831df776736f2875b37aa8b927dfa0644595`, original test blob `bb03c95e48c700d62fbed2b6579d120bd240daf5`. `node --test tests/backup-journal.test.js`: original 5/5 PASS (218 ms); expanded suite 7/7 PASS (331 ms), zero failures/skips. Added real filesystem directory rename/unavailable with injected EIO, reconnect, missing rollback copy then retry. This is temporary test payload, not physical unplug or Windows power loss. Full repo clone blocked by DNS, no SQLite/Electron/full upgrade certification. No release. Admin restore and legacy recovery still pending.


## P0 restore step-up and migration snapshot candidate
Parent `856ed5a6ee3050f21ece82d9eff2bee91dceb04f`. Added owner account step-up primitive and member admin reauthentication scoped to current session/company/store for restore/import/delete IPC. Existing protected single step-up preserved. Bound snapshots before migration and other Store snapshots get SHA-256 manifest and journal publication; check source/stage hash and SQLite integrity, close database on constructor failure, verify deduplicated bound snapshot. Added 2 tests. Not yet executed on exact HEAD. Different UUID and ambiguous legacy restore still blocked; trusted JSON source binding and partial restore lineage remain pending. CI #46664547051 in progress; Windows upgrade and physical failure not certified. No key/protocol/version/business changes.


## P0 restore source validation candidate
Parent `cab7f07bac5b2c050fd1f5f91d882cba7a85b607`: reject nonempty WAL, nonregular backup files, and mismatched SQLite binding in partial restore; verify bound JSON manifest and scope exact JSON hash to main-process current store/account/session, consume once before import. Two new tests; no execution at candidate HEAD yet. Legacy bound restore without matching manifest and transformed UI JSON are deliberately blocked pending verified legacy and UI compatibility workflow. JSON manifest is integrity metadata, not cryptographic provenance. Physical drive, A-B-C-A and production upgrade pending. CI parent still running. No release.


## CI #46664547051 — regression checkpoint
Exact HEAD `0b9eea74ac0ab81366d399312ab3451ec4ce39b8`: Windows 1077 pass/0 fail/3 skip; Linux 1079 pass/0 fail/1 skip. Quality and Linux upgrade/PDF passed. E2E 155 suites, one failed suite, two failed checks. Wrong-MST diagnostic and same-MST different UUID expectation corrected in `0b61f887275fbfedfc2df90e8de61f98ea39c9b8`; CI #46683272973 pending. Stacked candidate incorporates that checkpoint, no release.


## Restore staging identity and three-company module test
Parent `212abcde2aa8b86b87d25a52d23482d9a7f6d36b`: fix undefined DM reference in restore source guard; recheck SQLite binding on staged bytes and JSON hash/identity on actual read; add A-B-C-A Store reopen and cross-company partial restore test. Module test only, not full Electron session isolation. Tests not yet executed. CI #46683272973 running on PR122; PR123 no run observed. Legacy and UUID replacement remain blocked; no release.


## CI coverage and recovery classification
Parent `7b3b91478584cc9326f1bbf93b2a18a54a6cde7f`: enable full existing workflow for stacked PR base and exact backup-journal branch push; release condition unchanged (tag or explicit release dispatch only). Existing production predecessor v3.8.0 installer SHA pin remains unchanged. Add recovery classification and seven assertions: same UUID, independent same MST, legacy marker, ambiguous legacy, foreign MST/product, unverified target. Classification does not grant restore authorization or modify registry; legacy/UUID replacement remain blocked until explicit authenticated recovery is implemented. No new test results yet; full Electron A-B-C-A pending. Prior local journal test claims not independently verified; require CI evidence. No release.


## CI #46690903739 — corrective checkpoint
Exact HEAD `5f25e3bfab4df73c2d6175be71974f588fc463fc` failed quality and unit tests. Windows 765 tests, 731 pass/33 fail/1 skip; Linux logs identify same Store syntax error. Root cause: malformed regex replacement in snapshotFile duplicated a large suffix of store.js and omitted declarations. Reconstruct Store from verified PR122 checkpoint `0b61f887275fbfedfc2df90e8de61f98ea39c9b8`, retain only intended constructor/snapshot changes, restore regex and binding/schema declarations; reject pending journal in dedup. No tests disabled. E2E, installer and predecessor upgrade skipped for PR123. PR122 E2E, installer smoke and relocation passed, predecessor 3.8.0 step running at observation. New head requires full CI; legacy and UUID replacement still blocked. No release.


## CI #46694610738 — restore guard order
Exact tested SHA `f291ad533b6aa9230ab3b86df05a57793a615f15`: quality PASS; Windows 1093 tests (1089 pass, 1 fail, 3 skip), Linux 1093 (1091 pass, 1 fail, 1 skip). Same failure: live DB rejected by WAL guard before expected active-file diagnostic. Fix active database identity check before inspection, including hard-link alias, retain WAL rejection and original assertions. Add alias regression. Existing A-B-C-A module, recovery classification and journal tests passed in this run; no full Electron A-B-C-A evidence. PR122 CI #46683272973 all non-release jobs passed, including official 3.8.0 installer check and QA predecessor data upgrade (not equivalent to live licensed production migration). PR123 E2E/installer skipped; new head pending CI. Legacy/UUID override remains blocked. No release.


## Exceptional recovery candidate
Parent `2b4fae643cbf9fdd5d4494d6097d79e9775d70a7`: add one-shot staged SQLite business-data recovery for legacy original MST marker with consistent company rows, or same-MST different UUID with verified manifest. Native warning shows source/target UUID and SHA, cancel default; fresh admin authentication and session/registry checks before commit. Target UUID remains unchanged: NOT physical database replacement. Unverified legacy, foreign identities, external exceptional import and legacy JSON remain blocked. Legacy provenance is operator attestation, not signature. Add injected write rollback/one-shot/UUID preservation test; not executed yet. Full Electron A-B-C-A and 210-criteria acceptance pending. No release.


## External exceptional SQLite and Electron isolation candidate
Parent `f3020daac1b89ff2e816e869afba500dacb019b5`: external SQLite pick now permits eligible exceptional sources only into the backup repository after staged digest/identity checks; actual restore still requires native confirmation and fresh admin authentication. No automatic data write. Legacy JSON remains blocked. Add real Electron third-company setup and A-B-C-A launches with distinct owner fixtures and UUID checks; role/token/draft isolation and native dialog cancel/approve tests still pending. New tests not executed. Matrix remains PARTIAL/BLOCKED; no release.


## Native recovery cancellation E2E candidate
Parent `5f73d90c195d01ff8584bd0bf6d08e365b29d72b`: add external legacy fixture with original MST marker, actual Electron restorePick and restore IPC, real admin credential window, intercept only native dialog response to simulate Cancel. Assert default/cancel index, MST/UUID/SHA text, unchanged owners and UUID. Approval/wrong-password and different roles remain untested in Electron. Matrix inventory: 210 criteria; TC 63 PARTIAL/9 BLOCKED; LC 40 PARTIAL/8 BLOCKED; FSC 30 PARTIAL; RC 60 BLOCKED. No PASS promoted. CI pending.


## Recovery approval and negative authentication E2E
Parent `7bed75cca9b84f5666fd99408ffdf6e400879cda`: subscribe to admin window before IPC and before first credential submission to avoid missing second prompt; add second-prompt cancel, incorrect password and correct password cases with unchanged owner list on denial and UUID preserved on success. Revalidate registry binding after asynchronous confirmation/authentication. OS dialog response simulated, actual Electron IPC and credential windows. No new PASS; tests pending CI. Session-switch, role/token/draft/backup isolation, legacy JSON and physical UUID replacement remain outstanding. Previous CI runs canceled are not evidence. No release.


## Recovery session and backup isolation checkpoint
Parent `eb6518b80172bd6061855cff5a16cc553a1f4d8a`: block company switching while admin prompt is active, recheck full session state before exceptional commit; bind verified JSON to actual manifest identity, target UUID and 120-second expiry. Add Electron concurrent switch denial and A-B-C-A auto backup list/foreign backup verify IPC assertions. New tests not executed. This is switch prevention, not a forced session-change fault injection. Account/role/token/draft isolation, legacy JSON provenance and physical UUID replacement remain outstanding. CI #46776273487 quality passed, other jobs running at observation; no new PASS promoted. No release.


## Legacy JSON counterpart and scoped member E2E
Parent `c9b541301f76192a35553e19ab5d32df7cb613ac`: permit manifest-less JSON only if complete serialized payload matches a same-UUID SQLite sibling with verified manifest; no trust in company rows alone. Existing verified JSON one-shot/session expiry and admin gate retained. Exact serialization deliberately conservative; standalone legacy JSON and different UUID JSON remain blocked. Add unit fixture and real Electron A-B-C-A member registry/role/owner-only denial assertions. Token/draft isolation, physical replacement journal and fault injection still pending. No tests executed for this commit; no new acceptance PASS. No release.


## BG-01 — tương thích kiểm thử với khóa ghi

Candidate `9407233` thất bại ở unit Windows và Linux, run `46823229197`. Hai ca xác minh bản sao lưu nay dùng `docBanSqlite` để đọc từ staging và giữ nguyên các kiểm tra giá trị, WAL, thư mục và ghi đè. Ca nâng cấp đọc phiên bản trước và bản sao lưu bằng SQLite chỉ đọc, đóng kết nối trước khi mở Store để chạy migration. Chạy cục bộ 76/76 ca trong `autobackup`, `khosaoluu`, `store`, `database-lease` và `datamove` trên Electron/Linux. CI của commit mới và nghiệm thu installer/native còn chờ. Không nâng trạng thái tiêu chí.

## BG-01/BG-06 — hoàn tác đổi thư mục dữ liệu

Lượt Windows `46825807601` đạt 154/155 bộ E2E. `e2e-nangcap30` dừng với `DATABASE_IN_USE` vì phép đo đọc mở Store thứ hai trong khi Electron giữ khóa ghi. Chuyển các truy vấn hậu kiểm sang kết nối SQLite chỉ đọc, giữ nguyên các phép so sánh byte, dấu vân tay, schema và số bản sao lưu. Electron/Linux chạy riêng `e2e-nangcap30` đạt 15/15 kiểm tra.

Đăng ký hoàn tác trước khi đổi tên để có thể khôi phục cả khi chỉ chuyển được một phần file đích. Sau commit cấu hình, lỗi hậu kiểm không được hoàn tác file đã công bố. Báo rõ khi hoàn tác thất bại. Đường dẫn khóa là symlink đứt bị từ chối. Bổ sung ca lỗi sau lần đổi tên đầu, lỗi hậu kiểm, hai database độc lập và hardlink. Kiểm thử các thay đổi mới chờ CI; chưa chứng minh phục hồi giao dịch Registry hoặc restore vật lý dưới SIGKILL/mất điện.

## BG-07 — Setup check-only và khóa dữ liệu

Chế độ `--hakqn-license-check` dùng cùng khóa tiến trình theo hồ sơ như app. Chế độ này kiểm tra Registry và đồng hồ giấy phép mà không ghi lại các tệp đó, đọc binding trên bản sao SQLite riêng và trả mã 3 nếu phát hiện khóa ghi, journal công ty, WAL cần phục hồi hoặc dấu vết cutover. NSIS dừng luồng tương tác nếu nhận mã 3. Check-only không thay vai trò khóa ghi của Store và không chứng minh tương thích với các tiến trình SQLite ngoài HAKQN.

Bằng chứng cục bộ gồm `tests/installer-preflight.test.js`, `tests/installer-nsh.test.js` và `tests/license-clock.test.js`. Electron Linux `e2e-capphep` đạt 56 ca và `e2e-congty-giayphep` đạt 161 ca, gồm kiểm tra không đổi Registry/SQLite và chuyển máy cũ khi kích hoạt. Workflow Windows bổ sung kiểm tra mã thoát và SHA-256 của journal bằng ứng dụng đã cài. TC-64 còn PARTIAL cho tới khi nghiệm thu Setup tương tác trên Windows.

## BG-06 — kiểm thử SIGKILL tại Registry công ty

Tiến trình độc lập bị dừng tại sáu điểm trước khi ghi journal, sau khi ghi journal, sau giấy phép, sau Registry, sau cấu hình và sau commit. Tiến trình khác chạy phục hồi hai lần, so sánh Registry/cấu hình, bản quyền công ty khác, yêu cầu chờ và byte của SQLite nguồn. Chạy 21/21 ca journal, khóa ghi và Setup trên Electron/Linux. Giữ TC-48/TC-58 ở PARTIAL vì đây là kiểm thử tầng journal.

## BG-04 — phạm vi bản nháp trên desktop

Bản nháp của hồ sơ công ty được xử lý qua IPC với quyền admin/entry, ghi tệp nguyên tử theo hồ sơ cài đặt, product, MST, databaseId và tài khoản. Giữ lại bản tạm cũ trong localStorage vì thiếu định danh tài khoản để chuyển tự động. Ba bộ Electron/Linux `congty-giayphep`, `nhieu-cong-ty-sua` và `nhap-tam` đạt 221 kiểm tra. Kiểm thử riêng xác nhận dữ liệu vẫn nguyên sau khi ghi quá giới hạn, tài khoản view bị từ chối qua IPC và tiến trình A→B→C→A không đọc bản nháp của nhau. TC-24/TC-65 còn PARTIAL cho tới khi xác minh token/cache và chuyển phiên lúc đang có tác vụ.


## QA Verification & Candidate Build — `c65c11000b6ee34bd9e5f6139f3f366594f09f20` (02/12/2026)

- Kiểm tra CI `3a6fdb6`: run `46895219227` (`push`) fail ở `e2e-datlai-mat-khau:140` (`#resetNewForm:not([hidden])` timeout 15s); run `46895234049` (`pull_request`) PASS cả 3 job (`quality`, `e2e-pdf`, `build`).
- Tại `c65c110` trên Windows: `npm test` 1148/1152 pass (0 fail, 4 skip); 6 bộ E2E trọng tâm (`capphep`, `capphep-html`, `datlai-mat-khau`, `congty-giayphep`, `tai-khoan`, `khoi-phuc-ngoai`) đạt 303/303.
- Kiểm thử cổng cài đặt NSIS thật (QA `C0542361...`) và nâng cấp từ `v3.9.0` thật (`F87D9990...`) sang `3.9.1` QA & Official (`2A9365F7...`) đạt: giữ nguyên 7 tệp nền từng byte, `license-policy.js asar` xác nhận `qa=false` + khóa chính thức `d30874bf...`.
- Đã cập nhật ma trận 210 dòng (`HAK_ACCEPTANCE_MATRIX.md`), `HAK_CONFORMANCE_REPORT.md`, `HAK_IMPLEMENTATION_MANIFEST.json`. Sẵn sàng bàn giao KCS độc lập (chờ full CI trên `c65c110` và giấy phép production V4 thật).


## 06/12/2026 — Tháo nghẽn: ứng viên thống nhất, Recovery QA, KCS độc lập

- Ứng viên tích hợp `d40b7c3` (PR #123 + #130 + nhánh test Google) đã đẩy vào nhánh PR #123; CI Windows/Linux của SHA này chạy. Xung đột OAuth: giữ bản đăng xuất mới hơn, guard scoped-session của #130 còn đủ (KCS xác nhận).
- Recovery QA: tích hợp issuer RC2 từ #124/#125, thêm lại adapter FSC; e2e `scripts/e2e-recovery-qa.js` 20/20 (TC-33/50/54/56 chuyển BLOCKED → PARTIAL, bằng chứng Linux, chưa Windows). HAKR1/HAKRA1 production TẮT.
- e2e `e2e-het-han-giua-phien` 6/6: hết hạn giữa phiên bằng thao tác ghi thật.
- Hai ca chmod: đạt khi chạy bằng user thường (0 skip); workflow thêm kiểm ca I1.
- KCS độc lập (agent riêng): KHÔNG đủ điều kiện nghiệm thu — B1 thiếu CI Windows cho SHA cuối, M1 khóa recovery mồ côi (đã sửa trong `src/recovery-grant.js`, có test), M2 ma trận thiếu truy ngược (xem HAK_KCS_INDEPENDENT_REPORT_2026-12-06.md). Chưa ghi PASS thêm dòng nào.

## 06/12/2026 (tối) — CI xanh trên ứng viên thống nhất và ma trận có bằng chứng

- Nhánh PR #123 = `c8c43e1` (gộp #130, nhánh test Google, Recovery QA #124/#125 với adapter FSC, e2e hết hạn giữa phiên, sửa khóa recovery mồ côi, sửa e2e chập chờn). CI xanh run `47640386272`/`47640381772`; run `47635142998` xanh trên `2791d95`.
- Ma trận 210 dòng được lập lại theo bằng chứng từng dòng: 52 PASS / 137 PARTIAL / 10 NO_EVIDENCE / 11 BLOCKED (quy tắc thận trọng, xem đầu `HAK_ACCEPTANCE_MATRIX.md`).
- Còn lại (xem `docs/BAN_GIAO_AGENT_TIEP_THEO_3.9.1.md`): bổ sung test cho 10 dòng NO_EVIDENCE và khoảng trống PARTIAL, Google ca 06, đối chiếu checksum EXE từng bước, KCS độc lập đợt 2. Google thật và Recovery production chưa kiểm/chưa bật.

## 07/12/2026 — Đợt P0: issuedAt, TC-42, TC-10, LC-02, TC-26, LC-08 và hợp nhất đợt 8

- Hợp nhất nhánh PR #123 (đợt 8, `599cf36`) với ứng viên cục bộ → `0b614c3`; `npm test` 1370 pass / 0 fail / 2 skip. Dung sai issuedAt giữ một hằng duy nhất `ISSUED_AT_FUTURE_SKEW_SEC = 120` (bí danh `CLOCK_SKEW_SEC`); chỉ áp issuedAt, không cộng vào expiresAt.
- Test mới: TC-42 e2e schema mới hơn (`e2e-schema-moi-hon`), TC-10 IPC e2e (`e2e-quan-tri-cuoi`) + unit 10 lớp (TC-10 vẫn PARTIAL, chờ KCS), LC-02 issuer RC2 từ chối 38 payload sai, TC-26 cách ly sheetUrl/tabmap A/B/C, LC-08 phía FSC (đổi tên cùng MST) + yêu cầu liên kho `LC08-LEDGER-RENAME` cho License Center.
- CI xanh cho `0b614c3` (run 47833325009: chất lượng mã, e2e-pdf, build Windows + installer + nâng cấp 3.9.0/3.8.0; release bị bỏ qua theo thiết kế). Chưa có: Windows e2e issuedAt, installer SHA cuối, KCS độc lập lần 2, Google thật.

## 07/12/2026 — Đợt 9 (tiếp quản P0): CI, restore, NTFS, Gemini, ứng viên 3.9.1

Trạng thái: PARTIAL (ma trận 86 PASS / 114 PARTIAL / 10 BLOCKED, không đổi trạng thái hàng nào trong đợt này). Không merge, không tag, không ký, không phát hành.

- CI `af0e166` đỏ do test S6 so đường dẫn 8.3 (`RUNNER~1`) với đường dài; sửa test bằng `Lease.canonical` (`7f73a67`). Không phải lỗi sản phẩm.
- TC-42: thêm ca `replaceDatabase` từ bản sao lưu schema mới hơn (cùng/khác databaseId) → NEWER_VERSION, hoàn tác, đích nguyên.
- LC-02: thêm `tests/lc02-fuzz-capphep.test.js` (fuzz tất định HAKA4 và .haksetup). Khoảng trắng được chấp nhận theo thiết kế.
- NTFS Standard User thật: thêm ca H/H2/H3/I/J qua `DM.replaceDatabase` và journal Registry; run 47873043254: 66/66 đạt (`docs/P0-03-NTFS-BANG-CHUNG.md`).
- `106bb4f` (run push 47873043273): unit 1429/0/5 bỏ qua, NTFS 66/66, e2e 170/170, bộ cài QA và ứng viên phát hành (SHA-256 trong `docs/KCS_LAN2_BAN_GIAO_3.9.1.md`).
- Lỗi chập chờn e2e-datlai-mat-khau: nguyên nhân gốc là harness bắt nhầm lần tải `.hakkey`; đã sửa harness (`docs/P0-02-BANG-CHUNG.md`).
- Gemini PR #129 (`a1c82f9`): vòng đời nhiệm vụ (hủy, treo, phân loại lỗi provider), 11 test, bảng 12 ca; chỉ synthetic, chưa gọi API thật.
- Khôi phục `gemini-agent.yml`, `gemini-coding-pilot.yml` mà PR #123 đã xóa nhầm (`9790a8c`).
- Còn lại: KCS lần 2 (`docs/KCS_LAN2_BAN_GIAO_3.9.1.md`), các điều kiện ngoài (`docs/GOI_NGHIEM_THU_THAT.md`), phê duyệt merge/tag/phát hành của chủ sở hữu.

## 08/12/2026 — Đợt 10 (chỉ đạo P0 xử lý dứt điểm)

Trạng thái: PARTIAL, chờ KCS lần 2. Ma trận 86 PASS / 114 PARTIAL / 10 BLOCKED (không đổi). Không merge, tag, ký, phát hành.

- LC-35: nguyên nhân là test (đồng hồ thật/ảo), không phải sản phẩm; sửa LC-35, LC-41; thêm `tests/lc35-cach-ly-het-han.test.js` (5 test, kiểm đột biến). CI xanh ở cả run push và run PR trên `c71aa18`.
- NTFS: thêm K (sao lưu nguồn cấm đọc), K2 (thư mục sao lưu an toàn cấm ghi); 81/81.
- 15 tình huống restore đã đối chiếu (`docs/P0-02-BANG-CHUNG.md`); không phát hiện lỗi sản phẩm mới.
- 5 ca bỏ qua trên Windows (chmod/symlink) đều chạy và đạt ở Linux không root (1439/0/0).
- Gemini PR #129 (`21813ab`): gỡ `.pyc` + chặn trong CI; workflow dọn tác vụ treo (ca 7); CI xanh. Gemini thật chưa chạy (cần chủ sở hữu, `docs/GOI_NGHIEM_THU_THAT.md` mục 7).
- Ứng viên cuối `c71aa18`: SHA-256 bộ cài phát hành `6D5383C1…8A79` (artifact 16124207588).

## 08/12/2026 — Đợt 11 (chỉ đạo P0 hoàn thiện dứt điểm)
- Phân loại đủ 124 hàng chưa PASS (114 PARTIAL + 10 BLOCKED) vào A/B/C/D: docs/PHAN_LOAI_DOT11.md — A đã làm 9, A còn lại 37, B 16, C 8 (kèm mã yêu cầu liên repo), D 54. Không hàng nào tự nâng PASS.
- Nhóm A đã làm (test mới, đạt cục bộ, đã push): FSC-25 (e2e-export, ZIP không trùng tên), TC-45/FSC-03 (MST đối tác), FSC-05 (mồ côi tổng quát), RC-19/RC-51..54 (RC2 Recovery QA ↔ bộ kiểm HAKR1 FSC, không cần app Lương); TC-26 thêm test legacy/migration.
- Nhóm B: bằng chứng đã có trong CI c71aa18 (run 47952765915, job 147094930883): kiểm gói sản xuất, cài/gỡ /S, nâng cấp 2.2.0/2.3.0/3.8.0/3.9.0, e2e-admin-cuoi, e2e-mau-hai-cong-ty, e2e-schema-moi-hon — nộp KCS.
- Chưa merge, chưa tag, chưa ký, chưa phát hành; HAKR1/HAKRA1 production vẫn TẮT.
