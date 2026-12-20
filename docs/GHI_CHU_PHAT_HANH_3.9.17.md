# HAKQN Desktop 3.9.17

Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.17.exe` cập nhật từ v3.9.16.

- Khi mở lại sau khôi phục lô, ứng dụng đối chiếu bản nháp với dữ liệu SQLite của từng lô. Bản nháp xung đột hoặc bản nháp cũ thiếu mốc đối chiếu được cất riêng. Bản nháp hợp lệ của lô khác vẫn mở lại được.
- Tra cứu Google Sheets chỉ tạo bản sao SQLite khi có dữ liệu thực sự cần ghi. Phiếu cân đưa vào bản nháp sẽ được sao lưu trước lúc lưu lô. Khi sao lưu thất bại, ứng dụng hướng dẫn chọn thư mục sao lưu và giữ bản nháp.
- Xuất ZIP xác nhận tải xong sau khi Windows hoàn tất lưu. Hủy hoặc lỗi lưu hiển thị thông báo tương ứng. Luồng tải PDF Phiếu cân từ cửa sổ riêng tiếp tục hoạt động.
- Electron được cập nhật lên 45.8.2.

Đối chiếu bộ cài với `SHA256SUMS.txt`, `BUILD_INFO.json` và `BUILD_INFO.txt` trên GitHub Release.
