# Bằng chứng TC-10 và TC-42 (đối chiếu từng lớp) — 07/12/2026

Không tự nâng PASS: cả hai giữ PARTIAL tới khi KCS độc lập xác nhận. Phân loại: **R** = chứng minh bằng chạy thật (runtime), **C** = chỉ có bằng chứng đọc mã/danh mục.

## TC-10 — bảo vệ quản trị cuối cùng
| Lớp | Nội dung | Bằng chứng | Loại |
|---|---|---|---|
| L1–L2 | vô hiệu hóa / hạ quyền admin cuối bị từ chối, tệp không đổi byte | `tests/last-admin-protection.test.js` L1,L2; `scripts/e2e-quan-tri-cuoi.js` (IPC thật `users:setDisabled/setRole`) | R |
| L3 | biến thể tên (hoa/thường, NFKC, khoảng trắng) | `last-admin-protection` L3 | R (đơn vị) |
| L4 | người gọi không phải admin / sai kiểu | `last-admin-protection` L4, `tc10-15-lop-rieng` L12 | R (đơn vị) |
| L5 | lỗi ghi giữa chừng không đổi trạng thái | `last-admin-protection` L5 (mock fs.renameSync) | R (đơn vị, giả lập lỗi) |
| L6–L7 | thao tác dồn dập/đọc cùng tệp | `last-admin-protection` L6,L7 | R (đơn vị) |
| L8 | dữ liệu hỏng/giả mạo → fail-closed | `last-admin-protection` L8 | R (đơn vị) |
| L9 | không có API xóa/vô hiệu tài khoản chủ | danh mục prototype + tên IPC | C (danh mục mã) |
| L10 | restore/import/di chuyển không ghi thư mục tài khoản | quét tham chiếu mã nguồn | C |
| 11–15 | cổng `ownerOnly`, vai trò, `account:disable`, tên giữ chỗ, mật khẩu khi disable | `tests/tc10-15-lop-rieng.test.js`, `tc10-lop-bao-ve-bo-sung.test.js` | R (đơn vị) / một phần C (ghi chú trong test) |
Chưa có: runtime trên đường restore/migration thật với dữ liệu tài khoản hỏng ở Windows; e2e phiên thành viên (admin thành viên) qua UI. → PARTIAL.

## TC-42 — schema mới hơn
| Yêu cầu | Bằng chứng | Loại |
|---|---|---|
| Từ chối mở DB `user_version` mới hơn, báo hướng dẫn cài bản mới | `scripts/e2e-schema-moi-hon.js` (app Electron thật), `src/store.js` migrate | R |
| Không hạ schema, tệp dữ liệu không đổi byte, không tạo WAL/bản sao | cùng e2e (so SHA-256 + danh sách tệp, WAL rỗng) | R |
| Mở lại ứng dụng vẫn từ chối an toàn | cùng e2e (khởi động lại) | R |
| Backup schema mới hơn bị từ chối trước restore, không thay DB hiện tại | `tests/datamove.test.js`, `physical-replace-and-recovery.test.js` (đích/nguồn phiên bản mới hơn) | R (đơn vị) |
| Restore vật lý (`replaceDatabase`) từ bản sao lưu schema mới hơn có manifest hợp lệ: `NEWER_VERSION` ở Preflight, đích/registry/nguồn nguyên byte, không bản sao lưu an toàn, đích giữ `user_version` | `tests/p0-02-restore-phases.test.js` :: `TC-42 replaceDatabase từ bản sao lưu schema MỚI HƠN` (bổ sung 07/12, sameId=true/false) | R (đơn vị) |
CI: e2e chạy trong job build Windows của run 47833325009 (SHA `0b614c3`); bằng chứng từng dòng log cần KCS đối chiếu. Chưa chạy: restore bằng UI với backup schema mới hơn ở Windows. → PARTIAL.
