# HTML quản trị cấp phép HAK (bản sao chỉ đọc, dùng để kiểm thử tương thích)

- Nguồn: file `HAK-CapPhep-MoiApp_2.html` do HAK cung cấp (bản "mọi app": mọi app đều nhận thông tin công ty trong file `.haksetup`), đặt tên trung tính trong repo.
- SHA-256: 7f4510dca8c52cef9528355ae89b3f44d168bade2b2e78521c91831eddd779c6
- KHÔNG sửa file này. Đây là bản sao của HTML quản trị dùng chung do HAK giữ; kiểm thử tự động (scripts/e2e-capphep-html.js, scripts/e2e-datlai-mat-khau.js) mở nó trong Chromium,
  tạo khóa THỬ trong trình duyệt, chọn/nhập công ty rồi cấp mã HAKA4. + file .haksetup cho app, để chứng minh app và HTML quản trị hiểu nhau đúng giao thức v4 và phần công ty.
- Với app này HTML bắt buộc Tên công ty, Địa chỉ, Mã số thuế (10 số, 10 số-3 số hoặc 13 số) và Số điện thoại; Nhà máy tùy chọn. App đọc TenCty, DiaChi, MST, SDT.
- Khi HAK đổi HTML/giao thức, cập nhật bản sao này và chạy lại kiểm thử.
