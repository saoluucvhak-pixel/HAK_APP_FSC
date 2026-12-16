# HAKQN Desktop 3.9.13

Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.13.exe` cập nhật từ v3.9.12.

Bớt bước khi nhập phiếu cân và xuất hồ sơ. Lấy phiếu cân từ Google Sheets theo hợp đồng còn 3 bước: mở hợp đồng, xem phiếu, bấm “Cập nhật và lưu vào lô”.

- Phiếu Mới và Đổi được tích sẵn khi mở hộp. Có thêm ô chọn tất cả ở đầu bảng phiếu cân (chọn hoặc bỏ chọn mọi phiếu đang lọc, ở mọi trang).
- Nút chính “Cập nhật và lưu vào lô” ghi và lưu ngay vào lô, với cùng các kiểm tra như “Lưu dữ liệu vào lô”. Lô còn lỗi giữ ở bản nháp, kết quả nêu lý do và có nút mở lô để sửa. Nút “Chỉ ghi bản nháp” vẫn còn cho ai muốn xem lại trước khi lưu.
- Hộp xác nhận chỉ hiện khi tạo chủ rừng hoặc lô mới. Biển số chưa có trong lô được tự thêm vào danh sách xe của lô.
- Tra cứu Google Sheets theo từng lô: nút chính mới “Ghi và lưu vào lô” ghi và lưu phiếu cân vào lô một lần, không phải sang tab Vận chuyển bấm lưu nữa. Nút “Chỉ ghi, phiếu cân để bản nháp” vẫn còn.
- Khi lưu phiếu cân (nhập tay, Excel, Google Sheets), xe đã có trong Danh mục xe mà lô chưa có được tự thêm vào lô, không còn bị chặn. Biển chưa có trong Danh mục vẫn cần thêm xe như trước.
- Tab Xuất hồ sơ: nút “Tải toàn bộ hồ sơ” ở đầu tab. Phần in nhiều đợt (đợt 1, đợt 2, in nền, in đè) gập trong khối “In nhiều đợt”, tự mở khi lô chưa có phiếu cân hoặc đang in dở.
- Không đổi giấy phép, khóa, mẫu pháp lý BM hay định dạng dữ liệu.

Release đính kèm `SHA256SUMS.txt`, `BUILD_INFO.json` và `BUILD_INFO.txt` để xác minh bộ cài. Bản công khai trước đó: `v3.9.11`.
