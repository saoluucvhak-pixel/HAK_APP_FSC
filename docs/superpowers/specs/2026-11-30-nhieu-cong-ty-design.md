# Nhiều công ty trên một máy: chọn thư mục trong Setup, chọn và đổi công ty, tạo dữ liệu mới khi lệch giấy phép

Trạng thái: đã duyệt trong hội thoại ngày 2026-11-30.

## Ý định
Một máy dùng dữ liệu của nhiều công ty mua hàng. Mỗi công ty có thư mục dữ liệu riêng và giấy phép riêng. Người dùng chọn công ty khi mở app, đổi công ty trong lúc dùng, và khi nhập giấy phép của công ty khác thì tạo được dữ liệu mới đúng công ty đó ở thư mục tự chọn.

## Mục tiêu
- Setup cho chọn thư mục cài (đã có) và thư mục dữ liệu.
- Danh sách công ty trên máy; màn chọn công ty khi mở app (từ 2 công ty trở lên).
- Chức năng Đổi công ty ngay trong app (menu Tệp), có hỏi lưu lô chưa lưu.
- Giấy phép lệch công ty: có lối "Tạo dữ liệu mới cho công ty này" kèm chọn thư mục.
- Máy đang dùng bản cũ (một giấy phép, một dữ liệu) tự chuyển lên cấu trúc mới, không mất dữ liệu.

## Không phải mục tiêu / chống mục tiêu
- Không gộp nhiều công ty vào một cơ sở dữ liệu.
- Không đổi mã app `LICENSE_PRODUCT`, chữ ký, định dạng file giấy phép, cấu trúc SQLite.
- Không để dữ liệu công ty này gắn lặng lẽ với giấy phép công ty khác (giữ `lechCongTyCuaStore`).
- Không xóa dữ liệu cũ khi chuyển đổi.

## Ràng buộc
- Electron + better-sqlite3; giao diện kichhoat.html/account.html là trang riêng; kiểm thử e2e bằng Electron thật.
- Cổng cấp phép đứng trước mọi kênh IPC khác; giấy phép lưu bằng safeStorage (DPAPI).
- Giả định: HAK cấp một giấy phép cho mỗi công ty.

## Các cách đã cân nhắc
- A (chọn): danh sách công ty, mỗi công ty một giấy phép + một thư mục dữ liệu. Dùng lại Store, GiayPhep, datamove.
- B: một giấy phép, đổi công ty bằng nhập lại mã. Bỏ vì mỗi lần đổi phải xin mã HAK.
- C: một cơ sở dữ liệu nhiều công ty. Bỏ vì sửa lớp lưu trữ quá rộng, dễ lẫn dữ liệu.

## Thiết kế
1. `src/congty-ds.js` (mới, thuần Node): đọc/ghi `companies.json` trong userData: `{v:1, active: mst, items:[{mst, ten, dataDir, licenseFile, lastUsed}]}`. Ghi nguyên tử (tệp tạm + rename), kiểm tra MST 10/13 số, không trùng MST.
2. Giấy phép mỗi công ty: `license-<mst>.haklic` trong userData. `GiayPhep` nhận tên file; `license.haklic` cũ được nhận diện và chuyển thành mục đầu tiên của danh sách khi mở lần đầu (đổi tên sau khi xác minh đạt, giữ bản gốc `.bak`).
3. Chuyển đổi máy cũ: nếu chưa có `companies.json` mà có `license.haklic` hợp lệ, đọc MST/tên từ giấy phép, dataDir lấy từ `settings.json` (rỗng = mặc định), tạo mục. Không di chuyển file dữ liệu.
4. Setup (`build/installer.nsh`): thêm trang chọn thư mục dữ liệu sau trang chọn thư mục cài, truyền `--hakqn-data-dir=<đường dẫn>` cho tiến trình kích hoạt; app kiểm tra thư mục (`Settings.checkFolder`) và ghi vào danh sách khi kích hoạt xong. Bỏ qua trang khi cài im lặng.
5. Màn chọn công ty (`renderer/congty.html/.js/.css`, kiểu giống kichhoat): liệt kê công ty (tên, MST, đường dẫn, lần dùng cuối, tình trạng thư mục/giấy phép: ổn / thiếu thư mục / giấy phép hết hạn), nút Mở, Thêm công ty (nhập giấy phép mới), Đổi thư mục (chỉ cập nhật đường dẫn nếu thư mục dời). Một công ty thì vào thẳng.
6. Đổi công ty trong app: menu Tệp → "Đổi công ty…" (giao diện cài đặt cũng có nút). Quy trình: hỏi lưu lô chưa lưu (dùng lại logic đóng cửa sổ), đóng Store, nạp giấy phép + dữ liệu công ty đích, tải lại cửa sổ; lỗi thì giữ công ty đang dùng.
7. Giấy phép lệch công ty: ở màn kích hoạt/nhập giấy phép, nếu MST của giấy phép khác dữ liệu đang chọn, hiện hộp thoại với (a) Tạo dữ liệu mới cho công ty này: tên + MST hiện sẵn theo giấy phép, chọn thư mục (kiểm tra ghi được, dung lượng), tạo `hakqn.sqlite` trống, gắn công ty (`ganVaoStore`), thêm vào danh sách và chuyển sang; (b) Hủy. Nếu MST đã có trong danh sách thì đề nghị chuyển sang công ty đó thay vì tạo trùng. Thư mục đã có hakqn.sqlite: không ghi đè, dùng quy tắc `DM.inspect` (dùng dữ liệu có sẵn nếu cùng MST, ngược lại từ chối).
8. Sao lưu/tự sao lưu/nhật ký dùng thư mục dữ liệu của công ty đang mở (qua `Settings.resolve` với dataDir của công ty).

## Việc để người xây quyết
- Tên file, bố cục màn chọn công ty (theo hệ thống thiết kế sẵn).
- Mã thoát và tham số dòng lệnh phụ của Setup.
- Cách đặt thông báo lỗi (tiếng Việt, cụ thể).

## Kiểm thử
- Đơn vị: `congty-ds` (đọc/ghi/trùng MST/hỏng file), chuyển đổi máy cũ.
- E2E Electron: chọn công ty khi có 2 mục; đổi công ty có lô chưa lưu; lệch MST rồi tạo mới ở thư mục tự chọn; thư mục công ty bị thiếu; chuyển đổi máy cũ.
- Setup: kiểm tra CI cài thử đã có (`ci-install.ps1`), thêm tham số thư mục dữ liệu.

## Ghi nhận khi triển khai
Các điểm khác thiết kế ban đầu và lý do:
- Chuyển đổi máy cũ chạy sau `kiemTraCongTy` và chỉ đổi tên `license.haklic` sau khi giấy phép xác minh đạt, để không đổi tên file của giấy phép sai.
- `kichHoatCongTy` kiểm tra giấy phép và MST đích trước, ghi danh sách trước rồi mới ghi settings; lỗi giữa chừng không để settings trỏ sang công ty chưa ghi nhận.
- Giấy phép mới được lưu tạm ở file `license-moi.haklic` cho đến khi dữ liệu công ty đã sẵn sàng, rồi mới đổi tên theo MST.
- Danh sách rỗng mà thư mục dữ liệu hiện tại đã có dữ liệu cùng MST: nhận dữ liệu đó thay vì tạo mới.
- Setup “Cài mới” (quyết định của chủ sản phẩm): bỏ xác nhận cũ `xacNhanCaiMoi` (gắn dữ liệu đang có sang công ty của giấy phép). Cài mới chạy như Thêm công ty: luôn đối chiếu MST như Cập nhật; MST chưa có trong danh sách → khung “Tạo dữ liệu cho công ty này” (hoặc `<--hakqn-data-dir>/<MST>`), MST đã có → dùng lại mục đó. Máy cũ có giấy phép hợp lệ được chuyển sang danh sách trước; giấy phép cũ không dùng được và danh sách rỗng thì dữ liệu cũ để nguyên chỗ, không vào danh sách. `--hakqn-license-check` vẫn thoát 0/2/1 (2 = lệch công ty, kể cả chế độ moi); NSIS coi mọi mã khác 0 là chuyển sang màn kích hoạt. `CongTyGp.doiChieu` bỏ chế độ `'moi'`.
- `--hakqn-data-dir` là thư mục CHA và phải có sẵn; app tạo thư mục con theo MST bên trong.
- Trang chọn thư mục dữ liệu của Setup nằm trước trang chọn chế độ nên bị bỏ qua trên mọi máy đã có HAKQN (kể cả “Cài mới”).
- `lastBackup` chuyển từ settings chung vào cài đặt riêng từng công ty (cùng thư mục sao lưu), nên lần đổi công ty đầu tiên sau nâng cấp có thể đặt lại nhắc sao lưu.
- Đăng nhập Google (gauth) dùng chung cho các công ty.
- Trang NSIS chưa kiểm chứng (không có makensis ở môi trường phát triển); cần chạy workflow “Build Windows installer”.
- Đợt sửa sau rà soát cuối: `companies.json` đọc lỗi (khác “chưa có file”) trả trạng thái `loi`, mọi lần ghi danh sách bị từ chối; khi mở app hỏi Thử lại / Thoát (thoát mã 3), không rơi về màn kích hoạt.
- `companies.json` hỏng: dựng lại từ các `license-<MST>.haklic` kiểm tra đạt; thư mục dữ liệu chỉ lấy từ `settings.json` khi dữ liệu ở đó đúng MST, công ty khác đánh dấu `chuaRoThuMuc` (phải “Đổi thư mục…” trước khi mở). Giấy phép hết hạn không đọc được tên/MST nên không được đưa lại vào danh sách (thêm lại bằng giấy phép mới).
- Thư mục sao lưu: chặn chọn thư mục sao lưu đang dùng bởi công ty khác (kể cả thư mục mặc định `<dữ liệu>/backups` của công ty đó); khi áp cài đặt công ty, thư mục đã lưu trùng công ty khác thì về mặc định và báo. Không đổi tên file sao lưu.
- Bản nháp tạm `hakqn.nhapTam.v1` tách theo công ty (khóa `hakqn.nhapTam.v1.<MST>`, trường `congTy`); máy một công ty giữ khóa cũ.
