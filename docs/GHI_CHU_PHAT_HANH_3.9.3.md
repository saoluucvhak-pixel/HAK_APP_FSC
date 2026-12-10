# HAKQN Desktop 3.9.3

Bộ cài Windows x64: `HAKQN-HoSoKhaiThac-Setup-3.9.3.exe`. Bản cập nhật sau v3.9.2.

- Sửa quyền kích hoạt trong Setup: chỉ bootstrap khi `companies.json` đọc được, không hỏng và chưa có công ty.
- Tách trạng thái chờ yêu cầu cấp phép khỏi trạng thái xác minh giấy phép, để thao tác quay lại danh sách không hủy nhầm lần submit đang chạy.
- Chặn quay lại danh sách trong khi xác minh giấy phép hoặc tạo dữ liệu công ty.
- Hiển thị lỗi kết nối của thao tác quay lại ở đúng panel đang mở.
- Thêm kiểm thử hồi quy cho bootstrap và các trạng thái đồng thời request/submit.

Khi phát hành, đính kèm `BUILD_INFO.txt`, `BUILD_INFO.json` và `SHA256SUMS.txt`. Commit nguồn, kích thước EXE, CI run ID và SHA-256 chỉ được ghi nhận từ Release `v3.9.3` đã phát hành.
