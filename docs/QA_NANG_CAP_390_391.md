# QA nâng cấp thật 3.9.0 → 3.9.1 trên Windows (chuẩn bị sẵn, CHƯA chạy)

Phục vụ hàng RC-59, TC-30, TC-66, LC-14, LC-16 của `HAK_ACCEPTANCE_MATRIX.md`. Tài liệu và `scripts/qa-windows-upgrade-390-391.js` chỉ chuẩn bị; việc cài đặt do người QA làm thủ công trên máy Windows QA riêng hoặc VM.

## Nguyên tắc an toàn (bắt buộc)

- Dùng **hồ sơ QA cách ly**: đặt biến môi trường `HAKQN_USERDATA` trỏ vào thư mục QA riêng cho mọi lần chạy app trong ca này. Script từ chối thư mục có tên giống thư mục dữ liệu thật (`hakqn-ho-so-khai-thac`) và thư mục không do lệnh `init` tạo.
- **Không in, không commit** mã kích hoạt (`HAK4.`/`HAKA4.`/`HAKR1.`/`HAKRA1.`), file `.haksetup`, nội dung giấy phép, khóa riêng, mật khẩu. Script chỉ ghi SHA-256 và kích thước của file giấy phép, và dấu vân tay `SHA-256(salt:hash)` rút gọn của mật khẩu (không in salt/hash). Lệnh `backup` bỏ qua `*.haksetup`, `*.tmp`, `*.lock`. Script không nhận bí mật qua tham số dòng lệnh.
- Giấy phép QA do chủ sở hữu cấp riêng cho máy QA; không dùng giấy phép của khách hàng. Không bật HAKR1/HAKRA1 production, không đổi chính sách cấp phép.
- Script không cài đặt, không chạy bộ cài, không mở app, không gọi mạng. Mọi bước cài/mở app là thủ công.
- Chỉ chụp khi app đã đóng hoàn toàn (không còn tiến trình HAKQN, không còn `hakqn.sqlite-wal` đang ghi).

## Chuẩn bị máy

- Windows 10/11 sạch (hoặc VM có snapshot), tài khoản người dùng thường.
- Bộ cài production **3.9.0** (EXE đã biết SHA-256 `F87D999076DD090B8421B5E478DD221882A579E68891BAD384CCE92A3E4ABFA1`) và bộ cài ứng viên **3.9.1** (ghi SHA-256 vào bảng kết quả).
- Node/Electron để chạy script đọc SQLite: trong checkout repo đã `npm ci`, chạy script bằng Electron ở chế độ Node:

```powershell
$env:ELECTRON_RUN_AS_NODE = "1"
$qa = "node_modules\electron\dist\electron.exe scripts\qa-windows-upgrade-390-391.js"   # dùng: & node_modules\electron\dist\electron.exe scripts\qa-windows-upgrade-390-391.js <lệnh> ...
```

(`check` báo thiếu điều kiện và thoát mã 2 nếu không phải Windows hoặc không nạp được `better-sqlite3`. `plan` in lại quy trình.)

## Quy trình

| Bước | Việc | Lệnh / ghi nhận |
| --- | --- | --- |
| 1 | Tạo hồ sơ QA cách ly | `init --profile D:\QA\hak-390` rồi `$env:HAKQN_USERDATA = "D:\QA\hak-390"` |
| 2 | Cài 3.9.0 production; mở app với hồ sơ QA; tạo công ty thử (MST thử), kích hoạt bằng giấy phép QA, tạo tài khoản quản trị + 1 người dùng công ty, nhập một lượng dữ liệu thử đủ nhiều (chủ rừng, lô, phiếu cân, hợp đồng); đóng app hoàn toàn | ghi số bản ghi thực tế vào bảng kết quả |
| 3 | Chụp trước | `snapshot --profile D:\QA\hak-390 --label before --out D:\QA\before.json` |
| 4 | Sao lưu hồ sơ (cho rollback) | `backup --profile D:\QA\hak-390 --to D:\QA\hak-390-backup` (thư mục đích phải trống) |
| 5 | Cài đè 3.9.1 bằng bộ cài; mở app với **cùng** hồ sơ QA; đăng nhập đúng tài khoản cũ; mở từng màn dữ liệu; đóng app hoàn toàn | ghi: có hộp thoại nào, có hỏi lại kích hoạt không (không được hỏi), thông báo migration |
| 6 | Chụp sau và so sánh | `snapshot ... --label after --out D:\QA\after.json` rồi `compare --before D:\QA\before.json --after D:\QA\after.json` |
| 7 | Rollback: gỡ 3.9.1, cài lại 3.9.0, trả hồ sơ về bản sao lưu (xóa thư mục hồ sơ QA rồi chép lại từ `hak-390-backup`, giữ file `.hak-qa-profile`), mở 3.9.0, đóng app | `verify-rollback --profile D:\QA\hak-390 --backup D:\QA\hak-390-backup` |
| 8 | Ghi bảng kết quả bên dưới và lưu `before.json`/`after.json` làm artifact QA (không chứa bí mật) | |

## Đối chiếu tự động của lệnh `compare`

| Mã | Kiểm | Mức khi sai |
| --- | --- | --- |
| SQLITE-CO-MAT, SQLITE-DOC-DUOC | Có file SQLite trước/sau và đọc được | Không đạt |
| SQLITE-QUICK-CHECK | `PRAGMA quick_check` = ok sau nâng cấp | Không đạt |
| DATABASE-ID | `databaseId` (ghi trong `meta`) giữ nguyên; bản 3.9.0 chưa có thì bản mới được thêm | Không đạt |
| SO-BAN-GHI | Số bản ghi từng bảng sau ≥ trước; giảm hoặc mất bảng là lỗi; tăng chỉ cảnh báo (phải giải thích) | Không đạt / cảnh báo |
| TAI-KHOAN-CUC-BO, TAI-KHOAN-CONG-TY | Chế độ, tên, vai trò, trạng thái và dấu vân tay mật khẩu giữ nguyên (đăng nhập bằng mật khẩu cũ vẫn phải được, kiểm tay ở bước 5) | Không đạt |
| GIAY-PHEP | Tên và SHA-256 file `license-*.haklic` không đổi (nâng cấp không ghi lại giấy phép); `--cho-phep-doi-giay-phep` hạ xuống cảnh báo | Không đạt |
| DANH-SACH-CONG-TY | MST, databaseId, file giấy phép, trạng thái gỡ của từng công ty giữ nguyên | Không đạt |
| JOURNAL-TRUOC / JOURNAL-SAU | Không còn `company-switch-journal.json`, `recovery-journal/recovery-journal.json` hay `*.tmp` sau nâng cấp (trước nâng cấp chỉ cảnh báo) | Không đạt / cảnh báo |
| BANG-BAM-SQLITE | SHA-256 SQLite trước/sau, chỉ để ghi nhận (khác là bình thường khi có migration) | Thông tin |

Mã thoát: `0` đạt, `1` có mục không đạt, `2` thiếu điều kiện/tham số (không thay đổi gì).

## Kiểm tay bắt buộc (script không làm được)

1. Sau bước 5, đăng nhập bằng mật khẩu cũ của quản trị và của người dùng công ty (bản 3.9.1 thêm bộ đếm khóa sai mật khẩu, không được làm mất mật khẩu).
2. Giấy phép: app không đòi kích hoạt lại; trạng thái hết hạn khớp trước nâng cấp.
3. Dữ liệu: mở ngẫu nhiên 5 chủ rừng/lô/phiếu cân, so với bản ghi trước nâng cấp.
4. Journal: sau khi đóng app bằng cách thường, không còn file journal dở. Ca thêm (tùy chọn): kill tiến trình giữa lúc mở lần đầu 3.9.1 rồi mở lại, ghi hành vi.
5. Rollback: 3.9.0 mở lại được hồ sơ đã trả về, dữ liệu và đăng nhập như trước.

## Bảng kết quả (điền khi chạy thật)

| Mục | Kết quả | Ghi chú |
| --- | --- | --- |
| SHA-256 bộ cài 3.9.0 / 3.9.1 | | |
| Windows build, người dùng | | |
| Số bản ghi trước / sau (từng bảng) | | |
| `compare` thoát mã | | |
| Đăng nhập cũ sau nâng cấp (quản trị / người dùng công ty) | | |
| Giấy phép không bị yêu cầu kích hoạt lại | | |
| Journal sau nâng cấp | | |
| Rollback `verify-rollback` | | |
| Người thực hiện / ngày | | |

## Phạm vi

Hàng RC-59 chỉ chuyển PASS khi ca này chạy đạt trên Windows thật (kèm `scripts/ci-license-upgrade.js` cho DPAPI/giấy phép từ 3.8.0 trên CI). Test dữ liệu trên Linux (`tests/upgrade-390-du-lieu.test.js`) chỉ chứng minh định dạng dữ liệu 3.9.0 được bản hiện tại đọc đúng, với khóa bảo vệ thử thay DPAPI.
