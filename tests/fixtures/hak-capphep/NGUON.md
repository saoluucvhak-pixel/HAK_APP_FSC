# HTML quản trị cấp phép HAK (bản sao chỉ đọc, dùng để kiểm thử tương thích)

- Nguồn: công cụ cấp phép gốc `desktop-app/licensing/HAK-CapPhep-MoiApp.html` trong repo HAK_BAOCAONGAY (bản "mọi app" có danh mục app được cấp phép, gồm `com.hakgroup.hakqn`), đặt tên trung tính trong repo. Trước 20/12/2026 là bản `HAK-CapPhep-MoiApp_2.html` (SHA-256 `7f4510dc…79c6`).
- SHA-256: 1f5c6f34b7179a26f6c9b06aee999ec84f1b3cdc3db624ce445275cab34e209b (ghi trong `capphep-nguon.json`, `tests/capphep-nguon.test.js` kiểm).
- KHÔNG sửa file này. Kiểm thử tự động (scripts/e2e-capphep-html.js, scripts/e2e-datlai-mat-khau.js) mở nó trong Chromium,
  tạo khóa THỬ trong trình duyệt, chọn/nhập công ty rồi cấp mã HAKA4. + file .haksetup cho app, để chứng minh app và HTML quản trị hiểu nhau đúng giao thức v4 và phần công ty.
- Với app này HTML bắt buộc Tên công ty, Địa chỉ, Mã số thuế (10 số, 10 số-3 số hoặc 13 số) và Số điện thoại; Nhà máy tùy chọn. App đọc TenCty, DiaChi, MST, SDT.
- Khi bản gốc đổi, chép lại nguyên tệp vào đây, cập nhật SHA-256 ở `capphep-nguon.json` và chạy lại kiểm thử.
