# HAKQN Desktop 3.9.1 (Stable nội bộ)

Bộ cài Windows x64 `HAKQN-HoSoKhaiThac-Setup-3.9.1.exe` dùng để cài mới hoặc nâng cấp từ v3.9.0 và các bản trước (dữ liệu và giấy phép được giữ).

- Tách bản nháp theo công ty, cơ sở dữ liệu và tài khoản. Bản nháp của phiên bản cũ được giữ lại trên máy. Ứng dụng chỉ tự khôi phục bản nháp có định danh phù hợp.
- Kiểm tra định danh và mã SHA-256 cho bản sao lưu. Nhật ký giao dịch giúp phục hồi bản sao lưu khi ghi bị gián đoạn.
- Thay thế toàn bộ tệp SQLite khi khôi phục đi qua tệp tạm (staging) và nhật ký giao dịch (journal); lỗi hoặc tắt ngang giữa chừng được phục hồi về trạng thái nhất quán. Đã kiểm thử tự động (unit, e2e Electron, Windows NTFS bằng tài khoản Standard User thật).
- Khi cập nhật, Setup kiểm tra giấy phép ở chế độ chỉ đọc và dừng nếu dữ liệu đang được sử dụng hoặc có giao dịch cần xử lý.
- Giữ trạng thái giới hạn đăng nhập sai qua lần mở ứng dụng tiếp theo.
- Bảo mật: bản phát hành tắt Electron fuses RunAsNode, NODE_OPTIONS và --inspect; cửa sổ in phiếu cân không điều hướng ra ngoài; đăng nhập Google chỉ mở trang `https://accounts.google.com/`.
- Bản in BM-01..BM-20 giữ nguyên quy cách (206/206 tài liệu khớp bản chuẩn).

Chế độ phục hồi đặc biệt nhập dữ liệu nghiệp vụ vào hồ sơ hiện tại và giữ UUID đích. Cơ chế phục hồi HAKR1 production giữ TẮT theo quyết định của chủ sở hữu (LU-D07, LU-D08, TC-50 theo LU-D03).

Kèm bộ cài: `BUILD_INFO.txt` và `BUILD_INFO.json` (phiên bản, commit nguồn, kích thước, SHA-256, `qa: false`), `SHA256SUMS.txt`.
Bộ cài chưa ký số: Windows SmartScreen có thể cảnh báo khi cài, chọn More info → Run anyway.
