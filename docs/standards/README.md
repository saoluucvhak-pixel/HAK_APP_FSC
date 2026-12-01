# Bàn giao Agent FSC — 01/12/2026

Đọc Issue #121 và ràng buộc của chủ dự án tại https://github.com/saoluucvhak-pixel/HAK_APP_FSC/issues/121#issuecomment-7311868769 trước khi triển khai.

- 01_MASTER: sáu tài liệu gốc, giữ nguyên.
- 04_RECOVERY_DRAFT: dự thảo, HAKR1 chưa có đặc tả chính thức.
- 08_FSC: phụ lục, manifest, checklist và prompt riêng FSC; checkpoint lịch sử, phải kiểm tra lại HEAD. Phiên bản đích trong tài liệu chỉ là đề xuất, không được đổi phiên bản.
- 10_LICENSE_CENTER: HTML RC1 để kiểm thử với khóa giả lập, chưa production; không thay issuer hiện hành. Không nạp hoặc commit khóa thật, vault, mật khẩu, dữ liệu công ty thật.

Ràng buộc ưu tiên: không thay public key/Product ID/protocol HAK V4/công thức FSC/phiên bản, không triển khai HAKR1 production, không merge/tag/release khi chưa đủ điều kiện và quyền riêng. Đối chiếu TC/LC/RC/FSC theo nguồn, ghi bằng chứng đúng SHA; NOT_RUN/BLOCKED/PARTIAL khi chưa đạt. Chỉ tiếp tục phần độc lập có yêu cầu rõ ràng. Tài liệu không phải chứng nhận PASS. Không lấy nhánh này thay thế code main đang phát triển.
