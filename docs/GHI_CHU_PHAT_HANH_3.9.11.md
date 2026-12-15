# HAKQN Desktop 3.9.11

Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.11.exe` cập nhật từ v3.9.10.

- Công cụ in phiếu cân: thư viện đọc file Excel lên SheetJS 0.20.3, cùng bản với giao diện chính, vá hai lỗ hổng khi mở file Excel lạ (CVE-2023-30533, CVE-2024-22363). Phần còn lại của công cụ giữ nguyên.
- Đổi thư mục dữ liệu, chế độ ghi đè: sau khi chuyển xong, các tệp dữ liệu cũ đã cất tạm (`.thay-…`) được dọn, kể cả khi máy tắt giữa chừng thì lần mở sau dọn tiếp; chỉ dọn khi bản sao lưu trước khi ghi đè còn nguyên.
- Khôi phục sau gián đoạn không còn đặt tệp nhật ký WAL cũ cạnh cơ sở dữ liệu mới.
- Không đổi giấy phép, khóa, mẫu pháp lý BM hay định dạng dữ liệu.

Release đính kèm `SHA256SUMS.txt`, `BUILD_INFO.json` và `BUILD_INFO.txt` để xác minh bộ cài. Bản công khai trước đó: `v3.9.10`.
