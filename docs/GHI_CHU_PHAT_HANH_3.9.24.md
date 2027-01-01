# HAKQN Desktop 3.9.24

Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.24.exe` cập nhật từ v3.9.21.

- Thông tin rừng → Tọa độ và cự ly có ô **Ranh giới lô**: nhập hoặc dán nhiều điểm tọa độ WGS84 của một lô, mỗi dòng một điểm (vĩ độ, kinh độ). Dán từ Excel hai cột được, kể cả cột X, Y ghi kinh độ trước như tệp của công cụ Excel to GeoJSON; dán từ Google Maps, có cột số thứ tự, dòng tiêu đề, dấu phẩy thập phân hoặc độ-phút-giây đều đọc được.
- Ranh giới cần ít nhất 3 điểm khác nhau, đi lần lượt theo chu vi lô, không cần lặp lại điểm đầu. Điểm trùng liền nhau được bỏ. Ranh giới thẳng hàng, có cạnh cắt nhau hoặc có dòng không đọc được thì chưa lưu và nêu rõ dòng sai.
- Sơ đồ Mini GIS vẽ đúng hình lô theo các điểm đã nhập, kèm số thứ tự điểm, hướng Bắc và thước tỷ lệ; nêu diện tích và chu vi theo ranh giới, cảnh báo khi lệch từ 5% so với diện tích khai báo hoặc khi điểm tâm nằm ngoài lô.
- Lô chưa có điểm tâm thì dán ranh giới sẽ tự điền tâm hình học vào ô Vĩ độ, Kinh độ (sửa lại được). Các biểu mẫu in và cự ly tự tính vẫn dùng điểm tâm như trước.
- Nút **Tải GeoJSON lô này** và **Tải GeoJSON tất cả lô**: mỗi lô một Feature, lô có ranh giới là Polygon khép kín, lô chỉ có điểm tâm là Point, lô chưa có tọa độ bị bỏ qua và được nêu tên. Thuộc tính: Land Plot (mã rừng), tên lô, chủ rừng, địa điểm, diện tích khai báo, diện tích theo ranh giới, số điểm, điểm tâm.
- Dữ liệu lô cũ không đổi. Tạo lô từ lô cũ không chép ranh giới.

Đối chiếu bộ cài với `SHA256SUMS.txt`, `BUILD_INFO.json` và `BUILD_INFO.txt` trên GitHub Release.
