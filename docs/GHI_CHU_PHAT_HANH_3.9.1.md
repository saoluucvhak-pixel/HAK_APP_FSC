# HAKQN Desktop 3.9.1

Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.1.exe` dùng để nâng cấp từ v3.9.0.

- Tách bản nháp theo công ty, cơ sở dữ liệu và tài khoản. Bản nháp của phiên bản cũ được giữ lại trên máy. Ứng dụng chỉ tự khôi phục bản nháp có định danh phù hợp.
- Kiểm tra định danh và mã SHA-256 cho bản sao lưu. Nhật ký giao dịch giúp phục hồi bản sao lưu khi ghi bị gián đoạn.
- Khi cập nhật, Setup kiểm tra giấy phép ở chế độ chỉ đọc và dừng nếu dữ liệu đang được sử dụng hoặc có giao dịch cần xử lý.
- Giữ trạng thái giới hạn đăng nhập sai qua lần mở ứng dụng tiếp theo.

Chế độ phục hồi đặc biệt nhập dữ liệu nghiệp vụ vào hồ sơ hiện tại và giữ UUID đích. Việc đối chiếu HAKR1 và thay thế toàn bộ tệp SQLite khi phục hồi vẫn đang được kiểm chứng.

`BUILD_INFO.txt` ghi phiên bản, commit nguồn, kích thước và SHA-256 của bộ cài. Bộ cài chưa ký số.
