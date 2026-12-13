> **LỊCH SỬ — KHÔNG CÒN HIỆU LỰC.** Tài liệu bàn giao cho bản 3.9.1 (checkpoint 06/12/2026, PR #123). PR #123 đã merge; main hiện ở 3.9.x và mọi giới hạn "không merge/tag/release" trong đây không còn áp dụng. Chỉ giữ để tra cứu. Nguồn: nhánh `docs/fsc-3.9.1-agent-handover`.

# BÀN GIAO ĐIỀU HÀNH FSC 3.9.1 — AGENT TIẾP QUẢN

## Chỉ đạo ưu tiên (thay thế mọi trình tự mâu thuẫn trong phụ lục)
Checkpoint GitHub xác minh ngày 06/12/2026: PR #123 mở, HEAD và nhánh claude/sleepy-cerf-t7f6nu cùng SHA 8cd92629aa0e7796989c770852de29e67ab57037; main d8ad1c393fa1f3483ec5a88b4c5e7e89026c6cd6; Windows CI 47645741777 đang chạy. Refresh trước khi thao tác. Không hợp nhất lại các commit đã có.

1. Tiếp quản toàn bộ nhiệm vụ, tự chủ code/test/workflow/commit/push trên nhánh ứng viên; không xin phép từng lỗi kỹ thuật. Giữ nguyên mọi giới hạn mục 0 của phụ lục.
2. Rà soát diff, log CI, báo cáo KCS và 210 dòng ma trận; lập danh sách tồn đọng nội bộ một lần, loại bỏ việc đã đạt có bằng chứng còn hiệu lực. Không biến danh sách test gợi ý thành tiêu chuẩn mới.
3. Agent chính chia nhóm độc lập theo phạm vi file: SQLite/journal/installer; OAuth/session; Recovery QA; nghiệp vụ và bằng chứng. Tự điều phối phụ thuộc và tích hợp, không bắt chủ sở hữu điều phối. KCS là agent riêng.
4. Trong khi CI hiện tại chạy, chuẩn bị sửa và kiểm thử cục bộ trên nhánh làm việc, không push làm hủy CI đang chạy. Gom các sửa lỗi liên quan, chạy unit và E2E phù hợp trước khi push. Không chạy Electron quá tải song song. Nếu CI đỏ, gom nguyên nhân thực tế, sửa đồng bộ và chạy lại; không bỏ assertion hay che lỗi.
5. Hoàn thiện các khoảng trống kỹ thuật có căn cứ trong phụ lục trước khi chốt SHA. Kiểm chứng assertion hiện có trước khi viết test mới. Không giao lại toàn bộ 210 tiêu chí. Google thật thiếu credential thì giữ PARTIAL; Recovery production OFF; không dựng thêm quy trình cấp phép. Không chờ các ngoại lệ này để hoàn thành phần độc lập.
6. Chốt một ứng viên PR #123, chạy Full CI đúng SHA, kiểm thử installer và đối chiếu checksum EXE thực tế với BUILD_INFO/SHA256SUMS. Không dùng artifact PR khác. Không phát hành.
7. Cập nhật ma trận bằng chứng từng dòng, không tự đổi hệ trạng thái chuẩn hoặc gán PASS hàng loạt. Script apply.py chỉ là công cụ hỗ trợ; kiểm tra từng ánh xạ, không dùng Linux để chứng minh hành vi bắt buộc Windows. Hồ sơ chỉ thay đổi tài liệu sau CI phải ghi rõ SHA sản phẩm đã kiểm thử, SHA tài liệu và diff chứng minh không đổi đầu vào build; nếu ảnh hưởng build/test phải chạy lại CI tương ứng.
8. KCS độc lập kiểm tra ứng viên và hồ sơ; nếu có lỗi, trả một danh sách có mức độ, bằng chứng, cách tái hiện cho Agent chính sửa theo đợt. KCS xác minh lại phần bị ảnh hưởng. Không tự ký thay nhân sự có thẩm quyền.
9. Chỉ hỏi chủ sở hữu khi có quyết định thực sự vượt quyền: cấp phép/credential thật, ngoại lệ bắt buộc, thay đổi chính sách hoặc phát hành. Gộp các câu hỏi không khẩn cấp thành một lần trình; nêu phương án đề xuất và ảnh hưởng. Không gửi secret qua GitHub/chat không được duyệt. Không dừng công việc độc lập.
10. Điểm kết thúc: báo cáo một lần gồm SHA, link CI, checksum, kết quả KCS, ma trận theo trạng thái, lỗi/blocker thực sự và quyết định cần chủ sở hữu. Nếu chưa đủ điều kiện thì nói rõ, không tự PASS. Không mở rộng phạm vi sau khi đạt tiêu chuẩn đã ban hành.

## Phụ lục kỹ thuật — tài liệu bàn giao gốc
Các SHA, CI và trình tự trong phụ lục là lịch sử tại thời điểm bàn giao cũ; đối chiếu checkpoint mới ở trên. Giữ các chi tiết kỹ thuật, không lặp lại công việc đã hoàn thành.

# Prompt bàn giao Agent mới — hoàn thiện và nghiệm thu FSC 3.9.1

Bạn tiếp quản HAK_APP_FSC (Electron + better-sqlite3, "HAKQN – Hồ sơ khai thác và vận chuyển gỗ keo"). Làm tiếng Việt. Tự chủ sửa code, test, workflow, commit, push, chạy CI trong phạm vi dưới đây; không xin phép từng bước kỹ thuật. Không trả lại kế hoạch hay danh sách blocker thay cho kết quả.

## 0. Ranh giới tuyệt đối
- Giữ nguyên: phiên bản 3.9.1, Product ID `com.hakgroup.hakqn`, public key, giao thức HAK V4, chính sách giấy phép.
- KHÔNG merge main, tag, sign, publish, tạo release. KHÔNG bật HAKR1/HAKRA1 production (`license-policy.json` giữ `qa:false`, không có `hakr1Enabled`).
- Không đưa hook QA, test key, Google giả lập hay bypass vào bộ cài production.
- Không tự ký KCS cho việc mình làm: dùng một agent khác để kiểm định.
- Không thay đổi quy tắc/công thức nghiệp vụ đã duyệt. Không dùng CI xanh của PR khác thay cho CI của SHA ứng viên.
- Chỉ trình chủ sở hữu việc vượt thẩm quyền: ngoại lệ, cấp phép, phát hành, credential Google thật, quyết định Recovery production.

## 1. Bối cảnh và trạng thái (06/12/2026, ~17h45 giờ Việt Nam)
- Repo `saoluucvhak-pixel/HAK_APP_FSC`. PR nghiệm thu chính: **#123** (nhánh `chatgpt/fsc-v33-backup-journal` → main). Nhánh làm việc của phiên trước: `claude/sleepy-cerf-t7f6nu` (là hậu duệ của PR #123, có thể fast-forward).
- Trạng thái nhánh: `d40b7c3` = PR #123 + #130 (OAuth scoped-session) + nhánh `test/google-no-auto-resume`. Đã đẩy vào nhánh PR #123 rồi thêm `2791d95`. Nhánh `claude/sleepy-cerf-t7f6nu` còn thêm `db42ac9` và `9990a62` (sửa e2e chập chờn) **chưa nằm trong nhánh PR #123**. Hãy `git fetch` và kiểm lại SHA đầu nhánh PR #123 trước khi làm.
- CI đã xanh: run `47612061040` trên `d40b7c3` (3 job: chất lượng mã, bố cục Word qua PDF, build+e2e+cài đặt Windows; job `release` bỏ qua đúng thiết kế). Artifact `HAKQN-Setup-d40b7c39…`.
- CI đang chạy tại thời điểm bàn giao: run `47635142998` (pull_request) và `47635137443` (push) trên `2791d95`. Kiểm kết quả bằng `gh api repos/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/<id>/jobs` (chỉ dùng `gh api` REST; GraphQL/`gh pr` bị chặn). Lưu ý workflow `Build Windows installer` có `cancel-in-progress`: mỗi lần push vào nhánh PR #123 hủy lượt đang chạy (~50 phút/lượt) — chỉ push khi đã gom đủ thay đổi.
- Local Linux: `npm test` 1181 ca, 1179 đạt, 0 lỗi, 2 skip (chmod, do chạy root; chạy bằng user `nobody` thì 0 skip và đạt). Full e2e Linux trên `d40b7c3`: 158/158 bộ, 3347 kiểm tra, 0 lỗi (`reports/e2e/summary.md`).
- Môi trường: luôn chạy test Electron với `env -u NODE_OPTIONS` (biến môi trường có `--use-openssl-ca` làm Electron lỗi); e2e dùng `xvfb-run -a node scripts/<tên>.js`; bộ chạy chung `scripts/e2e-all.js`. e2e đã thêm: `e2e-recovery-qa` (TC-33/50/54/56), `e2e-het-han-giua-phien`, `e2e-google-gia-lap`, `e2e-google-ca03`.

## 2. Việc đã làm (không làm lại)
1. Hợp nhất ứng viên; xung đột OAuth `src/google-auth.js` và `tests/google-auth-session.test.js` giải bằng bản đăng xuất mới hơn; KCS xác nhận guard scoped-session (`logoutPending`, `refreshBlocked`, `isCurrent`, inactive) còn đủ.
2. Recovery QA: tích hợp issuer License Center RC2 từ PR #124/#125 (`10_LICENSE_CENTER/`, kho khóa QA, sổ, workflow `qa-license-center-vault.yml` đổi sang nhánh PR #123), **thêm lại adapter FSC** vào HTML (bản #125 chỉ có BC/LG/XH). Không nhập adapter Lương cho FSC. Tài liệu: `10_LICENSE_CENTER/RECOVERY_QA_INTEGRATION.md`.
3. `src/recovery-grant.js`: dọn khóa `recovery.lock` mồ côi (tiến trình giữ khóa đã chết) — KCS M1; có test trong `tests/recovery-grant.test.js`.
4. KCS độc lập (agent riêng) đã chạy: báo cáo `HAK_KCS_INDEPENDENT_REPORT_2026-12-06.md`. Kết luận: **chưa đủ điều kiện nghiệm thu** vì B1 (thiếu CI Windows đúng SHA cuối), M1 (đã sửa), M2 (ma trận không truy ngược được). Bộ cài production kiểm bằng đọc asar: không chứa tests/, scripts/, Google giả lập, 10_LICENSE_CENTER; hook QA đều gắn `!app.isPackaged`.
5. Ma trận: TC-33/50/54/56 chuyển BLOCKED → PARTIAL (bằng chứng Linux). Bốn agent đã lập bằng chứng từng dòng cho cả 210 dòng — JSON ở `docs/ma-tran-bang-chung/{tc01-36,tc37-72,rc,lc-fsc}.json` (đã lưu trong repo) (**thư mục /tmp có thể mất khi container bị thu hồi**; nếu mất, tạo lại: đọc từng tiêu chí, tìm assertion thật trong `tests/*.test.js` và `scripts/e2e-*.js`, chạy test, ghi `status/tests/actual/gap`). Script áp dụng: `python3 docs/ma-tran-bang-chung/apply.py <SHA cuối> <run id CI xanh>` (ánh xạ COVERED_LINUX→PASS, PARTIAL/WINDOWS_ONLY→PARTIAL, NO_TEST→NO_EVIDENCE, PRODUCTION_OFF→BLOCKED). **Chưa áp dụng** — chỉ áp dụng sau khi CI xanh trên SHA cuối; ghi rõ ánh xạ trạng thái (kể cả trạng thái mới NO_EVIDENCE) ở đầu `HAK_ACCEPTANCE_MATRIX.md`.
   Tóm tắt đề xuất: TC 01–36: 16 COVERED/18 PARTIAL/2 WINDOWS_ONLY; TC 37–72: 15/20/1; RC 60: 42 COVERED/15 PARTIAL/2 PRODUCTION_OFF/1 NO_TEST; LC+FSC 78: 33 COVERED/27 PARTIAL/9 NO_TEST/9 PRODUCTION_OFF.

## 3. Việc cần làm (theo thứ tự)
**A. Một ứng viên thống nhất + full CI trên SHA cuối.**
- Chờ run `47635142998` kết thúc (đừng push trong lúc chạy nếu muốn giữ bằng chứng). Nếu đỏ: đọc log bước lỗi (`gh api .../actions/runs/<id>/jobs`, artifact `e2e-report-*`), sửa, chạy lại.
- Đưa `db42ac9`, `9990a62` (và mọi commit mới) vào nhánh PR #123: `git fetch origin && git merge --ff-only` rồi `git push origin HEAD:chatgpt/fsc-v33-backup-journal`. Không để tồn tại hai ứng viên. Chạy lại full CI; ghi SHA cuối + run id.
- Kiểm tra trong CI: `release` bị bỏ qua; có bước nâng cấp từ 3.9.0, 3.8.0, gỡ/cài lại QA, "Cài đè production FSC 3.9.0 bằng artifact chính thức", đóng gói PHÁT HÀNH (khóa chính thức). Đối chiếu checksum EXE: SHA-256 EXE tại bước build → upgrade → QA → `BUILD_INFO`/`SHA256SUMS`; chỉ nghiệm thu EXE đúng checksum đã kiểm thử; kiểm EXE production không chứa hook QA.
- Bước "Kiểm thử đơn vị trên Linux bằng tài khoản không phải root" trong workflow đã thêm kiểm ca `I1 … chmod 000`; xác nhận cả hai ca chmod đạt (0 skip) trong log CI.
**B. Áp ma trận có bằng chứng (KCS M2).** Sau khi CI xanh: chạy apply.py (hoặc dựng lại), cập nhật header ma trận (SHA cuối, run id, ánh xạ trạng thái), xóa mọi câu Actual mẫu cũ ("SQLite binding/preflight added…", "Tầng QA/unit/Chromium E2E đạt trên c65c110"), sửa dòng lỗi thời (TC-51 "IPC chưa tích hợp"; số ca `npm test` ghi 1152 → 1181; mã `DUPLICATE_MST`/`LAST_ADMIN_PROTECTED` không tồn tại trong mã — ghi đúng mã lỗi thật hoặc ghi chú). Đồng bộ `HAK_CONFORMANCE_REPORT.md`, `HAK_IMPLEMENTATION_MANIFEST.json`, `HAK_PROGRESS.md`, `CHANGELOG.md`, `docs/GHI_CHU_PHAT_HANH_3.9.1.md`, và các báo cáo Security/Migration/Business/E2E/Windows installer (`docs/HAK_SECURITY_REPORT.md`, `docs/HAK_MIGRATION_REPORT.md`, `docs/HAK_WINDOWS_INSTALLER_REPORT.md`, `docs/KET_QUA_KIEM_THU.md`).
**C. Bổ sung test cho khoảng trống bằng chứng đã nêu** (mỗi cái viết test thật, không sửa assertion cho dễ qua):
- TC-64: Setup.exe chạy đồng thời app/journal ngoài profile (Windows CI, bước đã có: mở rộng nếu thiếu: APP mở muộn sau preflight, so SQLite/app.asar).
- TC-58: kill tiến trình Electron thật tại từng pha đăng ký công ty (hiện chỉ child Node gọi API journal).
- TC-48: lỗi audit trong giao dịch replace/registry; TC-19: hết dung lượng khi restore; TC-11/12: restore toàn bộ từ sao lưu khác MST/product; TC-14: crash từng pha gia hạn; TC-04: A hết hạn mà B/C vẫn chạy; TC-07: hủy gia hạn.
- TC-61: IPC cửa sổ chính từ iframe/phiên cũ/đang drain; TC-43: nhánh timeout 30 giây `doiCongTy`; TC-68: journal quá giới hạn, đường dẫn ngoài allowlist; TC-59: đích tồn tại không ghi đè; TC-71: xóa file đồng hồ ở khởi động thường; TC-72: export/template/kỳ trước-sau nâng cấp; TC-67: có Install Admin nhưng thiếu admin hồ sơ; TC-45: phiếu cân MST đối tác khác; FSC-20: tệp đính kèm + hash; TC-26: mapping Excel theo công ty A/B.
- Recovery: RC-14/15 tách từng trường scope (hiện đổi companyId và mst cùng lúc); RC-04 nhánh RECOVERY_KEY (kid không khớp khóa ghim); khóa mã lỗi (không chỉ `assert.throws`) cho RC-06/07/08/11/12/13/16/19; RC-44 hiện dùng giấy phép còn hạn — dùng e2e TC-54 làm bằng chứng thật hoặc sửa test; RC-51..54 cần test FSC tự chứa (issuer HTML RC2 đã có script ad-hoc tham khảo ở `/tmp/claude-0/matrix/scr/rc2.js` nếu còn); LC-06/07/10/11/34 (issuer HTML: từ chối trường bắt buộc/MaHS, payload) .
- Task drain (backup/import/export/Google sync/in/worker nền) và TC-38 (khóa liên tiến trình hai tiến trình thật — đã có `tests/database-lease*.test.js`, mở rộng bằng e2e Electron nếu thiếu), TC-64 như trên.
**D. Google OAuth.** Ca 04–05 đã có (`tests/google-ca04-05.test.js`, Google giả lập), ca 03 A→B→C→A (`scripts/e2e-google-ca03.js`). Còn **ca 06** (xem tiêu chuẩn ghim trong repo/`docs/GOOGLE_OAUTH.md`; kiểm callback muộn, token hết hạn, đổi công ty giữa phiên, cache/draft theo companyId/databaseId/sessionId). Google thật chỉ khi chủ sở hữu cấp tài khoản QA qua kênh an toàn; chưa có thì giữ TC-25 ở PARTIAL, ghi rõ "Google giả lập, không phải production". Điểm MINOR KCS m1/m2/m3 (HAKQN_SMOKE* không nằm trong TEST_ONLY_ENV) nên xử lý.
**E. KCS độc lập lần 2.** Sau A–D, giao cho agent khác (không phải bạn) kiểm lại code, test, CI, bộ cài, ma trận 210 dòng; tự dựng gói `electron-builder --linux dir` để soi asar. Lưu báo cáo mới; không sửa nguồn trong phiên KCS. Chỉ khi KCS xác nhận mới ghi "đủ điều kiện trình nghiệm thu".

## 4. Tiêu chí hoàn thành
Một ứng viên duy nhất ở PR #123; full CI xanh đúng SHA cuối; EXE đã kiểm thử khớp checksum `BUILD_INFO`/`SHA256SUMS`; ma trận 210 dòng mỗi PASS có assertion thực + log + SHA; không biểu thức luôn đúng, không mock thay E2E, không gán PASS hàng loạt theo tên nhóm; hồ sơ nghiệm thu đầy đủ (HAK_PROGRESS.md, IMPLEMENTATION_MANIFEST, CONFORMANCE_REPORT, ACCEPTANCE_MATRIX, báo cáo Security/Migration/Business/E2E/Windows installer, BUILD_INFO, SHA256SUMS, CHANGELOG, KCS). Những dòng cần Windows thật/Google thật/Recovery production phải ghi đúng giới hạn, không PASS.

## 5. Mẹo vận hành
- Commit kết thúc bằng:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` và dòng `Claude-Session: <URL phiên>` theo hướng dẫn của phiên mới.
- Bash không `sleep` dài: dùng Monitor/`run_in_background`. Limit API 5 giờ có thể ngắt subagent — dùng `SendMessage` để tiếp tục agent đã dừng.
- e2e Electron chạy song song nhiều bộ có thể gây chập chờn do tải (đã gặp ở `e2e-recovery-qa` và `e2e-congty-giayphep` — đã làm bền); chạy lại riêng trước khi kết luận lỗi.