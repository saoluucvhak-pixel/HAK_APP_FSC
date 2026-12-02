# HAK_LUONG_OFFLINE — Bộ bàn giao hợp nhất V3.3 (02/12/2026)

Đọc đầu tiên [Prompt hợp nhất](HAK_AGENT_MASTER_PROMPT_CONSOLIDATED.md), [Execution Master](11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md), [O04](11_ACCEPTANCE_EXECUTION/HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md). Issue [#234](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234). Master gốc, Recovery DRAFT, RC1 giữ để truy vết. Phụ lục 03_LUONG, checkpoint lịch sử phải refresh. Không checkout nhánh tài liệu thay code. Giữ com.hakgroup.luongoffline, vn.hak.luong, Electron/node:sqlite và migration JSON legacy; bảy role admin/nhansu/ketoanluong/ketoanthanhtoan/truongbophan/pheduyet/xembaocao. LU-D02 payroll.close và LU-D06 quyền field/phòng ban không tự mở rộng. Giữ lương, thuế, BH, kỳ chốt, gross/net; Windows #115, KCS/CEO #101/#116; không tự bump để vượt gate.

---
## README lịch sử

# Bàn giao nghiệm thu HAK_LUONG_OFFLINE — 01/12/2026

Đọc toàn bộ 01_MASTER, 03_LUONG, 04_RECOVERY_DRAFT, 10_LICENSE_CENTER. Nguồn chung sao nguyên bản từ FSC commit 203ea17ff50e43312d45e9d649f4e8a1c0915dd8 (11 blob SHA khớp); bốn phụ lục Lương đọc lại khớp nội dung nguồn. Checkpoint cũ không phải HEAD vĩnh viễn. Inventory evidence/SOURCE_TREE_SNAPSHOTS.json chứa tracked paths, mode/type/size/blob SHA của main và PR #233, không phải audit nội dung hoặc test. Refresh khi nghiệm thu. Không dùng nhánh tài liệu thay code.

## Phạm vi và bất biến
Giữ Electron, node:sqlite, JSON legacy, NSIS, Product ID com.hakgroup.luongoffline, App ID vn.hak.luong, public key, HAK4/HAKA4/.haksetup, công thức và phiên bản hiện hành. Production V10.4/setup 2.1.41; PR #233 draft 2.1.42 đang tồn tại, không sửa/merge trái quyền. Đích V10.5/2.2.0 chỉ là đề xuất, chưa phê duyệt. Không dùng dữ liệu lương thật, CCCD, STK, khóa riêng, vault, mật khẩu, token trong repo/test/log. Không bật HAKR1 production.

## Hồ sơ phải duy trì
HAK_PROGRESS.md, HAK_IMPLEMENTATION_MANIFEST.json, HAK_CONFORMANCE_REPORT.md, HAK_ACCEPTANCE_MATRIX.md hoặc matrix tương đương; migration/rollback, bảo mật, hồi quy lương, Windows installer, hướng dẫn, docs/CHANGELOG.md (Unreleased). Kiểm kê tài liệu hiện có trước khi tạo, không trùng lặp. Hoàn thiện 7 nhóm: inventory toàn cây; review toàn code; đối chiếu từng PR/base/head/merge SHA/diff/CI/dependency; ma trận tiêu chuẩn; tương thích RC1; gap list; nghiệm thu và điều kiện phát hành. Ghi SHA, lệnh, OS/runtime, fixture, expected/actual, run/job/artifact. Không coi CI xanh là PASS tất cả.

## Trình tự và gate
- G0: xác minh remote/main/PR #233, phạm vi/quyền, baseline, inventory và mapping 72 TC + 48 LC + 25 LU + 60 RC dự thảo (205 lượt đối chiếu, không phải PASS).
- G1: trusted CompanyContext, registry/full MST/databaseId, path/lock/journal, native read/write authorization (store-load, sync IPC, export/restore), session/revoke, last admin, durable lockout, step-up, credential migration không reset, license/clock, backup/restore, concurrency/fault injection. Không trả full DB trước auth; không ghi snapshot lọc làm mất trường. Giữ 7 role admin/nhansu/ketoanluong/ketoanthanhtoan/truongbophan/pheduyet/xembaocao. LU-D02 quyền payroll.close và LU-D06 quyền xem theo trường/phòng ban: không tự đổi, ghi BLOCKED nếu thiếu quyết định.
- G2: E2E A→B→C→A thật, profile/DB/credential/backup/OCR/cache/draft riêng, chuyển PID, drain task. Kiểm tra 25 LU, đối chiếu từng NV/kỳ và gross/net/thuế/BH/thanh toán, kỳ chốt checksum, phê duyệt, công thức, mẫu in, nhập Excel/OCR, backup toàn bộ/theo kỳ/năm. RC1 ↔ verifier Lương bằng khóa giả lập: kích hoạt, gia hạn, sai product/device/MST/key/signature, hết hạn, vault cũ, lịch sử phát hành. HAKR1 chưa có đặc tả phê duyệt production: BLOCKED.
- G3: Windows sạch, bộ cài production liền trước v2.1.41 tại checkpoint → candidate; install/update/repair/uninstall/reinstall/rollback theo policy; tài khoản/license/DB/hồ sơ giữ nguyên. QA/production tách biệt, BUILD_INFO/hash, scan artifact; kiểm tay theo Issue #115. Không tự phát hành QA.
- G4: full CI đúng HEAD, không P0/P1 áp dụng chưa đạt, hồ sơ/rollback đầy đủ. PASS chỉ khi có bằng chứng, N/A giải trình, DEFERRED cần duyệt và không bỏ P0/P1. PARTIAL/BLOCKED/NOT_RUN khi thiếu chứng cứ.
- G5: theo quy trình CEO_LUONG → STAFF_LUONG → KCS tại Issue #101 và merge-gate #116. Staff không tự merge; KCS chỉ đề nghị/gộp theo quyền phê duyệt đúng SHA và G0–G4. Không tự tăng version để qua merge-gate, nếu quy trình phiên bản xung đột yêu cầu giữ nguyên thì BLOCKED và xin quyết định riêng. Release/tag/sign/publish là quyền riêng. Không sửa workflow/merge-gate để bỏ kiểm. Đọc các handoff hiện hữu, không tạo agent mới, không ghi đè PR #233.

Báo SẴN SÀNG KIỂM kèm SHA và evidence khi đủ điều kiện. Không DONE/release-ready khi thiếu gate. Nhánh này chỉ tài liệu, không phải bản app đã nghiệm thu.

## Revision chung 02/12/2026 — chống tắc nghẽn
Áp dụng 01_MASTER đã cập nhật và mục 8 Execution Master. O01/O02/O04/O06 chỉ chặn đúng phần phụ thuộc; chủ động xử lý phần độc lập, Windows CI, QA khóa thử, fault injection, kiểm thử và cập nhật bằng chứng đúng SHA. Không tự thêm gate hoặc yêu cầu duyệt từng việc kỹ thuật đã được giao quyền. Authenticode chỉ bắt buộc theo policy áp dụng. Không coi tự rà soát là KCS độc lập, QA là production, hay fault injection là mất điện vật lý. Giữ nguyên quyền merge/release và phê duyệt wire/trust/production. Hoàn thiện draft đến mức có thể, không treo toàn dự án. Nguồn chung: https://github.com/saoluucvhak-pixel/HAK_APP_FSC/tree/cdeefe804464283d5982b0a02530e4d671cd50f2 .
