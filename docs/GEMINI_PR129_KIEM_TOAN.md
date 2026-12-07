# Kiểm toán cơ chế Gemini — PR #129 (SHA đầu nhánh `0a05f64`)

Phạm vi: xem xét độc lập, KHÔNG trộn vào PR #123. Kết luận theo bằng chứng đã xem, không nâng trạng thái.

## Đã chứng minh (synthetic, offline)
- 49 test Python `tools/gemini/test_*.py` đạt (chạy lại cục bộ: `python3 -m unittest discover -p "test_*.py"`); CI `offline` của PR #129 xanh.
- Hàng đợi SQLite (`task_queue.py`): Task ID bắt buộc `[A-Z0-9-]{8,64}`, `INSERT OR IGNORE` → trùng ID bị từ chối; worker chỉ chặn (`BLOCKED_QUOTA_UNVERIFIED`), không có đường gọi nhà cung cấp.
- Hạn mức (`quota_policy.py`): RPM 5 / TPM 100 000 / RPD 300 theo giờ Pacific, sổ ghi chặn trùng và sổ sai; trạng thái EXHAUSTED không đặt chỗ.
- Workflow: chỉ chủ sở hữu (actor/sender id + triggering actor), chỉ `refs/heads/main`, `run_attempt==1`, cú pháp lệnh khóa chặt, quyền mặc định `{}`; ghi task marker kiểu tạo-mới (không ghi đè, không retry mơ hồ); `provider_gate` luôn `false`; job `generate` và `publish` đều `if: false` (đóng an toàn) → không gọi Gemini, không tạo PR.
- Run ID/SHA/model được ghi trong bản ghi (model = `UNVERIFIED`).

## CHƯA có bằng chứng (không được kết luận đạt)
1. Workflow `gemini-synthetic-task-runner.yml` chưa nằm trên `main` (PR còn mở, Draft) nên `issue_comment` (chạy từ nhánh mặc định) chưa thể kích hoạt thật; nhánh sổ `gemini-task-ledger` chưa có thư mục `.hak-gemini/tasks` → chưa từng có lần chạy thật nào.
2. Chưa có E2E trên GitHub: hai tác vụ cùng ID, nhiều tác vụ đồng thời, hủy workflow, runner dừng, mất kết nối, hết quota thật, timeout API, mô hình trả lỗi, thiếu quyền tạo PR. Hiện chỉ có unit test offline.
3. Khôi phục hàng đợi sau gián đoạn cần "persistent shared worker host" (ghi chú trong `task_queue.py`) — chưa có.
4. Không có kiểm thử Gemini API thật; `generate` bị tắt; không thể tuyên bố Gemini đã sinh code hay tạo Draft PR thật.
5. Chống rò token trong log chưa có kiểm thử riêng (chỉ thiết kế: không in secret).

## Điều kiện cho GM-03/04/05/06 tiến lên
Cần chủ sở hữu: merge PR #129 vào `main` (ngoài quyền agent), nhánh sổ + quyền ghi, khóa/quota Google QA, rồi chạy E2E synthetic trên GitHub. Đến lúc đó trạng thái giữ PARTIAL; synthetic và Gemini thật được ghi riêng.
