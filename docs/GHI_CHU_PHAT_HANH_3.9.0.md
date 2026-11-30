# HAKQN Desktop 3.9.0

Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.0.exe` là bản nâng cấp từ v3.7.2.

- Nhiều công ty trên một máy: mỗi công ty một giấy phép `license-<MST>.haklic` và một thư mục dữ liệu riêng. Giả định HAK cấp một giấy phép cho mỗi công ty.
- Từ 2 công ty trở lên, app hiện màn chọn công ty khi mở. Đổi công ty bằng Tệp → Đổi công ty… hoặc nút trong Cài đặt.
- Nhập giấy phép của công ty chưa có: khung “Tạo dữ liệu cho công ty này”, chọn thư mục; không ghi đè dữ liệu có sẵn.
- Setup “Cài mới” không còn gắn dữ liệu cũ sang công ty khác: công ty của giấy phép được thêm như công ty mới (dữ liệu riêng ở `<thư mục>/<MST>`), công ty đã có trong danh sách thì dùng lại; dữ liệu công ty cũ giữ nguyên.
- Thư mục dữ liệu đã dời: nút “Đổi thư mục” trên màn chọn công ty.
- Bộ cài có trang chọn thư mục dữ liệu khi cài mới trên máy chưa có HAKQN. Trang chọn thư mục dữ liệu của Setup chưa được kiểm chứng trên Windows; phải chạy workflow “Build Windows installer” (cài thử) trước khi phát hành.
- Danh sách công ty đọc lỗi hoặc hỏng không làm mất công ty: đọc lỗi thì app hỏi Thử lại / Thoát và không ghi đè; hỏng thì dựng lại từ các file giấy phép.
- Bản nháp tạm và thư mục sao lưu tách theo công ty; không chọn được thư mục sao lưu hay thư mục dữ liệu đang thuộc công ty khác.
- Máy đang dùng bản cũ tự chuyển lên danh sách công ty; dữ liệu không bị di chuyển hay xóa.

`BUILD_INFO.txt` ghi commit nguồn và mã SHA-256 của bộ cài.
