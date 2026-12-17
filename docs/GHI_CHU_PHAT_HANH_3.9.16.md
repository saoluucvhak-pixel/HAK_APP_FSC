# HAKQN Desktop 3.9.16

Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.16.exe` cập nhật từ v3.9.15.

- Tra cứu Google Sheets giữ phần thông tin lô đang sửa dở ở bản nháp. Một lượt tra cứu không có thay đổi sẽ không ghi SQLite.
- Khi hai dòng nguồn trùng số phiếu và ngày cân, kiểm tra số dòng rồi chọn đúng một dòng trước khi ghi. Dòng sai CCCD hoặc có lỗi không làm phiếu hợp lệ bị đánh dấu trùng.
- Phiếu chưa xác định được bản ghi đích được báo cần đối chiếu. Các lô hợp lệ khác vẫn có thể lưu.
- Khi một lô lỗi tạo DOCX, ZIP vẫn chứa hồ sơ đầy đủ của các lô xuất thành công và thông báo rõ lô lỗi.

Đối chiếu bộ cài với `SHA256SUMS.txt`, `BUILD_INFO.json` và `BUILD_INFO.txt` trên GitHub Release.
