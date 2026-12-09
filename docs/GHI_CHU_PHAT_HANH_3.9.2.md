# HAKQN Desktop 3.9.2

Bộ cài Windows x64: `HAKQN-HoSoKhaiThac-Setup-3.9.2.exe`. Bản cập nhật kế tiếp sau v3.9.1; chỉ phát hành sau khi toàn bộ CI và các bước nghiệm thu bắt buộc đạt.

- Tăng độ ổn định khi lấy mã máy, tránh chạy lại WMI/PowerShell nhiều lần và dừng lệnh hệ thống bị treo trong thời hạn giới hạn.
- Hoàn thiện quyền và thao tác thêm công ty, quay lại danh sách, thoát khỏi bước kích hoạt; tránh mở chồng hộp thoại chọn thư mục.
- Đồng bộ các màn chọn công ty, kích hoạt, tài khoản và xác thực quản trị theo giao diện HAK Luxe. Giữ các ID và select tương thích với bộ E2E.
- Sửa bố cục hàng công ty; đưa các nút thao tác về cùng một vùng, làm rõ khối Quản trị bản cài và Gia hạn giấy phép.
- Ghi settings và danh sách công ty bằng tệp tạm riêng, gọi `fsync` trước khi thay tệp chính.
- Xóa biến kiểm thử khỏi mọi bản đóng gói; smoke test chỉ chạy từ mã nguồn hoặc bản QA.
- Không đổi thuật toán/kết quả `bangBam`, không sửa mẫu in hoặc `renderer/PhieuCan.html`; HAKR1 production vẫn tắt.

Khi phát hành, đính kèm `BUILD_INFO.txt`, `BUILD_INFO.json` và `SHA256SUMS.txt`; SHA-256 và commit nguồn được ghi từ bộ dựng Windows thực tế.
