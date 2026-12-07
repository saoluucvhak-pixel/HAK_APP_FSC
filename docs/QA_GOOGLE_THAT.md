# QA Google thật (chuẩn bị sẵn, CHƯA chạy)

Phục vụ các hàng TC-25, TC-65, FSC-02, FSC-27 của `HAK_ACCEPTANCE_MATRIX.md` (hiện chỉ có Google GIẢ LẬP). Script: `scripts/qa-google-real.js`. Chính sách 3.9.1 giữ nguyên: không tự chuyển token legacy; máy chủ localhost không được tin cậy làm máy chủ token/Drive.

## Nguyên tắc an toàn

- **Tài khoản QA riêng**, không dùng tài khoản công ty/khách hàng; Sheet QA chỉ chứa dữ liệu thử, **giới hạn quyền xem** và chỉ chia sẻ cho tài khoản QA (nếu Sheet công khai thì tiêu chí đăng xuất G3 không phân biệt được).
- OAuth client loại **Desktop app** do chủ dự án tạo riêng cho QA trong Google Cloud Console (xem `docs/GOOGLE_OAUTH.md`); consent screen *Testing* + tài khoản QA nằm trong danh sách người thử.
- Bí mật **chỉ qua biến môi trường**, đặt trong phiên shell của người QA (không ghi vào file trong repo, không dán vào chat/issue, không truyền `--client-secret` qua dòng lệnh — script từ chối mọi tham số có dạng bí mật). Script che mọi giá trị bí mật khỏi màn hình/báo cáo (`redact`), che email (`qa***@domain`), không in token, và quét hồ sơ QA sau khi chạy để chắc chắn client secret không bị ghi ra file văn bản (mục G6).
- Hồ sơ QA cách ly: `HAKQN_USERDATA` do script đặt cho tiến trình app; thư mục phải do `node scripts/qa-windows-upgrade-390-391.js init --profile <thư mục>` tạo (có file `.hak-qa-profile`). Không dùng thư mục dữ liệu thật.
- Thu hồi quyền ở bước G5 chỉ làm trên tài khoản QA; kết thúc ca, xóa client QA hoặc xoay secret, xóa hồ sơ QA.

## Biến môi trường

| Biến | Nội dung |
| --- | --- |
| `HAK_QA_GOOGLE_CLIENT_ID` | OAuth client ID (`...apps.googleusercontent.com`) |
| `HAK_QA_GOOGLE_CLIENT_SECRET` | client secret |
| `HAK_QA_GOOGLE_ACCOUNT` | email tài khoản QA (đối chiếu với tài khoản app báo sau đăng nhập) |
| `HAK_QA_GOOGLE_SHEET_URL` | liên kết Sheet QA `https://docs.google.com/spreadsheets/d/<id>/...` |
| `HAK_QA_EXPECT_ROWS` | (tùy chọn) số dòng tối thiểu kỳ vọng sau đồng bộ |

Script đặt `HAKQN_GOOGLE_CLIENT_ID/SECRET` chỉ cho tiến trình app con; nếu shell đã đặt `HAKQN_GOOGLE_CLIENT_ID` khác client QA, script dừng (tránh dùng nhầm client thật).

## Lệnh

```powershell
node scripts/qa-google-real.js plan     # in tiêu chí và biến cần có
node scripts/qa-google-real.js check    # kiểm biến môi trường (định dạng, có mặt); KHÔNG gọi mạng
node scripts/qa-windows-upgrade-390-391.js init --profile D:\QA\hak-google
node scripts/qa-google-real.js run --profile D:\QA\hak-google [--bo-qua-doi-cong-ty] [--bo-qua-thu-hoi] [--cho-dang-nhap-phut 5]
```

Thoát: `0` đạt tất cả mục đã chạy, `1` có mục không đạt hoặc chưa chạy, `2` thiếu điều kiện/tham số (không làm gì, in rõ điều kiện thiếu). Báo cáo ghi vào `<hồ sơ QA>\qa-google-report.json` (không chứa token/secret; email che).

## Tiêu chí đối chiếu

| Mã | Tiêu chí | Cách kiểm | Người làm tay |
| --- | --- | --- | --- |
| G1 | Đăng nhập | `google.status` trước đăng nhập: `configured` = true, `signedIn` = false; `google.login` mở trình duyệt hệ thống; sau đó `signedIn` = true và `email` khớp tài khoản QA | Hoàn tất khởi tạo tài khoản cục bộ (nếu hỏi) và bấm đồng ý trên trang Google |
| G2 | Xuất/đồng bộ Sheets | `lookup.setSheet` + `lookup.sync` thành công bằng token của tài khoản QA; đủ số dòng nếu đặt `HAK_QA_EXPECT_ROWS` | — |
| G3 | Đăng xuất | `google.logout` ok, `signedIn` = false, không tăng file liên quan token trong hồ sơ, `lookup.sync` sau đó bị từ chối với Sheet giới hạn quyền xem | — |
| G4 | Đổi công ty | Đăng nhập lại ở công ty hiện tại; sau khi đổi sang công ty khác, `google.status.signedIn` phải là false (token cô lập theo công ty/cơ sở dữ liệu) | Đổi công ty trong app rồi nhấn Enter ở terminal (cần ít nhất 2 công ty trong hồ sơ QA) |
| G5 | Thu hồi quyền | Sau khi thu hồi ở `myaccount.google.com/permissions`, `lookup.sync` không báo thành công, thông báo nêu hết hạn/thu hồi/đăng nhập, `signedIn` = false (app tự xóa mã đã lưu) | Thu hồi quyền ở Google rồi nhấn Enter |
| G6 | Không rò rỉ | Quét file văn bản trong hồ sơ QA: không có client secret; script không in token | — |

Bằng chứng nộp KCS: `qa-google-report.json`, ảnh chụp màn hình app ở G1/G3/G5 (che email), ngày giờ, SHA mã nguồn, phiên bản Windows. Hàng chỉ chuyển PASS khi G1–G6 đều đạt trên máy Windows thật và KCS xác nhận; Google giả lập vẫn không được tính PASS.

## Ghi chú giới hạn

- Script điều khiển app qua IPC `window.hak.google.*` và `window.hak.lookup.*`; nếu giao diện khởi tạo của bản build khác với mã nguồn hiện tại, bước chờ `#side` hết thời gian và script báo lỗi rõ thay vì tiếp tục.
- Chưa chạy lần nào với Google thật (không có tài khoản/Client QA trong môi trường chuẩn bị); phần phân tích tham số và kiểm điều kiện đã có test (`tests/qa-scripts.test.js`), phần điều khiển app thật chưa được kiểm chứng.
