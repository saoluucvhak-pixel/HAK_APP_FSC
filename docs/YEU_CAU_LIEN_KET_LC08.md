# YC-LC08 — Yêu cầu liên kho cho License Center (LC-08)

Phạm vi FSC (đã có test `tests/lc08-doi-ten-cung-mst.test.js`): định danh công ty = MST; đổi tên giữ MST, file giấy phép, thư mục, databaseId; thêm trùng MST bị chặn; legacy `license.haklic` hợp lệ.

Phạm vi License Center (CHƯA làm trong repo này, cần kho License Center): sổ cấp phép lưu tên công ty **và** MST cho từng lần cấp; khi cùng MST đổi tên phải giữ lịch sử các lần cấp theo MST, ghi nhận tên cũ/tên mới; cấp lại không tạo thực thể thứ hai. ID yêu cầu: **LC08-LEDGER-RENAME**. Trạng thái: PARTIAL tới khi License Center có test + KCS xác nhận.
