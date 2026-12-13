# HAK_APP_FSC — Bộ bàn giao hợp nhất V3.3 (02/12/2026)

**Đọc đầu tiên:** [Prompt hợp nhất riêng app](HAK_AGENT_MASTER_PROMPT_CONSOLIDATED.md), [Execution Master](11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md), [O04](11_ACCEPTANCE_EXECUTION/HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md). Issue [#121](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/issues/121) là nơi nhận chỉ đạo mới. Master gốc/Recovery DRAFT/RC1 giữ nguyên để truy vết. Phụ lục riêng 08_FSC có bổ sung cách thực thi; checkpoint lịch sử phải refresh. Thư mục 11_ACCEPTANCE_EXECUTION tập trung blocker, ownership, E2E, task drain, Windows, upgrade, KCS, O04. Agent không ghép prompt cũ để trì hoãn. Không checkout nhánh tài liệu thay code. Không tự phê duyệt production/merge/release. Giữ BM-01–20, chủ/lô rừng, hợp đồng, phiếu cân, phân bổ, truy xuất, Google OAuth; SQLite và binding kho riêng theo kiến trúc.

---
## README lịch sử (tham chiếu)

# Bàn giao Agent FSC — 01/12/2026

Đọc Issue #121 và ràng buộc của chủ dự án tại https://github.com/saoluucvhak-pixel/HAK_APP_FSC/issues/121#issuecomment-7311868769 trước khi triển khai.

- 01_MASTER: sáu tài liệu gốc, giữ nguyên.
- 04_RECOVERY_DRAFT: dự thảo, HAKR1 chưa có đặc tả chính thức.
- 08_FSC: phụ lục, manifest, checklist và prompt riêng FSC; checkpoint lịch sử, phải kiểm tra lại HEAD. Phiên bản đích trong tài liệu chỉ là đề xuất, không được đổi phiên bản.
- 10_LICENSE_CENTER: HTML RC1 để kiểm thử với khóa giả lập, chưa production; không thay issuer hiện hành. Không nạp hoặc commit khóa thật, vault, mật khẩu, dữ liệu công ty thật.

Ràng buộc ưu tiên: không thay public key/Product ID/protocol HAK V4/công thức FSC/phiên bản, không triển khai HAKR1 production, không merge/tag/release khi chưa đủ điều kiện và quyền riêng. Đối chiếu TC/LC/RC/FSC theo nguồn, ghi bằng chứng đúng SHA; NOT_RUN/BLOCKED/PARTIAL khi chưa đạt. Chỉ tiếp tục phần độc lập có yêu cầu rõ ràng. Tài liệu không phải chứng nhận PASS. Không lấy nhánh này thay thế code main đang phát triển.

## Revision chung 02/12/2026 — chống tắc nghẽn
Áp dụng 01_MASTER đã cập nhật và mục 8 Execution Master. O01/O02/O04/O06 chỉ chặn đúng phần phụ thuộc; chủ động xử lý phần độc lập, Windows CI, QA khóa thử, fault injection, kiểm thử và cập nhật bằng chứng đúng SHA. Không tự thêm gate hoặc yêu cầu duyệt từng việc kỹ thuật đã được giao quyền. Authenticode chỉ bắt buộc theo policy áp dụng. Không coi tự rà soát là KCS độc lập, QA là production, hay fault injection là mất điện vật lý. Giữ nguyên quyền merge/release và phê duyệt wire/trust/production. Hoàn thiện draft đến mức có thể, không treo toàn dự án. Nguồn chung: https://github.com/saoluucvhak-pixel/HAK_APP_FSC/tree/cdeefe804464283d5982b0a02530e4d671cd50f2 .
