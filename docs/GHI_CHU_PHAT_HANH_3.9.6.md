# HAKQN Desktop 3.9.6

Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.6.exe` cập nhật từ v3.9.5.

- Sửa phục hồi sau khi ứng dụng bị tắt đột ngột (mất điện, tiến trình bị kết thúc) lúc đang sao lưu: nhật ký sao lưu được ghi nguyên tử nên không còn để lại nhật ký rỗng chặn các lần sao lưu sau. Bản sao lưu cũ vẫn còn nguyên.
- Sửa phục hồi khi bị ngắt giữa lúc thay cơ sở dữ liệu bằng bản khôi phục: nếu ứng dụng đã mở bản mới, lần khởi động sau vẫn hoàn tác an toàn về bản cũ (hoặc giữ bản mới nếu đã hoàn tất), không còn dừng với lỗi cần xác minh thủ công.
- Bổ sung kiểm thử tắt đột ngột từng bước ghi và từng pha cho sao lưu, khôi phục và đổi thư mục dữ liệu, chạy trên Windows và Linux. Không đổi giấy phép, khóa, mẫu in hay định dạng dữ liệu.

Release đính kèm `SHA256SUMS.txt`, `BUILD_INFO.json` và `BUILD_INFO.txt` để xác minh bộ cài.
