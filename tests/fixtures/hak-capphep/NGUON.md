# HTML quản trị cấp phép HAK (bản sao chỉ đọc, dùng để kiểm thử tương thích)

- Nguồn: https://github.com/saoluucvhak-pixel/HAK_BAOCAONGAY/blob/installer-v2.6.0-16.1/desktop-app/licensing/HAK-CapPhep.html
- SHA-256: dfc6bc3b487060627663c19e97d4e1df91129817e4734c7f02f61996eec59880
- KHÔNG sửa file này. Đây là bản sao của HTML quản trị dùng chung do HAK giữ; kiểm thử tự động (scripts/e2e-capphep-html.js) mở nó trong Chromium,
  tạo khóa THỬ trong trình duyệt rồi cấp mã HAKA4. + file .haksetup cho app, để chứng minh app và HTML quản trị hiểu nhau đúng giao thức v4.
- Khi HAK đổi HTML/giao thức, cập nhật bản sao này từ thẻ mới và chạy lại kiểm thử.

- Kiểm thử công ty trong giấy phép (scripts/e2e-capphep-html.js, e2e-datlai-mat-khau.js): helper tests/helpers/hak-html-issuer.js vá TRONG BỘ NHỚ ba dòng `request.product === reportingProduct` để HTML nhúng hồ sơ công ty cho com.hakgroup.hakqn (đúng thay đổi HAK cần làm, xem docs/CAP_PHEP_HAK_V4.md mục 2c). File gốc ở đây không bị sửa.
