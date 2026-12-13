# HAKQN Desktop 3.9.7

Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.7.exe` cập nhật từ v3.9.6.

- Sửa hồ sơ in Word/PDF: bảng có viền không còn sinh XML lỗi khiến Microsoft Word báo hỏng tệp; dòng ngày ký nhận mọi nơi lập, không chỉ "Đà Nẵng,".
- Bộ in trọn hồ sơ PDF dùng đúng mã và tên biểu mẫu BM-01 đến BM-20, chỉ liệt kê các mẫu phù hợp hình thức lô; trang bìa bỏ biểu tượng, ngày theo dạng "ngày … tháng … năm …"; khung chữ ký không bị tách trang. Chỉ dẫn nhập khối lượng và địa chỉ giao ở màn in hồ sơ đã đúng với giao diện hiện có.
- Giao diện: thanh bên và tiêu đề đo chiều cao thật nên không còn chồng nhau khi thanh ngữ cảnh hiện hoặc ẩn, kể cả màn hẹp. Hợp đồng vận chuyển khóa ô cước khi dùng cước chung; bỏ ô tick "mua hàng" hoặc "lương" xóa luôn các trường liên quan; dấu ✓ các tab hiển thị đúng theo dữ liệu đã nhập; gộp chức năng kế thừa lô vào một hộp thoại.
- Nhập dữ liệu và khôi phục sao lưu (`import:apply`, `lot:apply`, `bk:restore`, `bk:restoreOwner`, `bk:restoreForest`) chờ tự sao lưu đang chạy xong rồi mới ghi, và dừng nếu phiên, công ty hoặc giấy phép thay đổi giữa chừng. Nếu tự sao lưu chạy quá 15 giây, thao tác báo thử lại và giữ nguyên dữ liệu.
- Không đổi giấy phép, khóa, mẫu pháp lý BM hay định dạng dữ liệu.

Release đính kèm `SHA256SUMS.txt`, `BUILD_INFO.json` và `BUILD_INFO.txt` để xác minh bộ cài.
