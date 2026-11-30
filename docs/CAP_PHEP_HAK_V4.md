# Cấp phép offline HAK v4 trong HAKQN

Bàn giao cho HAK. Giao thức v4 theo mã tham chiếu của Báo cáo ngày (thẻ `installer-v2.6.0-16.1`):
`desktop-app/licensing/LicenseProtocol.cs`, `Program.cs`, `HAK-CapPhep.html`.

## 1. Thông tin gửi HAK

| Mục | Giá trị |
|---|---|
| Repo app | https://github.com/saoluucvhak-pixel/HAK_APP_FSC |
| Tên hiển thị | `HAKQN - Hồ sơ khai thác và vận chuyển gỗ keo` (`package.json` → `productName`; `build.productName` của bộ cài là bản không dấu `HAKQN - Ho so khai thac va van chuyen go keo`) |
| Mã app (cố định) | `com.hakgroup.hakqn` (`LICENSE_PRODUCT` trong `src/main.js`). **Không đổi**: đổi là mọi giấy phép đã cấp mất hiệu lực |
| Cặp thêm vào `productNames` của HTML dùng chung | `com.hakgroup.hakqn` → `HAKQN - Hồ sơ khai thác và vận chuyển gỗ keo` |
| Cấu hình đi kèm giấy phép | `{}` (app chỉ cần kích hoạt; HTML hiện tại tự cấp `{}` cho mọi app khác Báo cáo ngày) |
| Khóa công khai Ed25519 | trường `x` = `aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E`, SHA-256 của 32 byte giải mã = `d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a` (khớp giá trị HAK công bố; kiểm bằng `tests/capphep.test.js`) |

**Thay đổi trên repo HTML quản trị dùng chung: KHÔNG có.** Không sửa `HAK-CapPhep.html`. Bản sao chỉ đọc nằm ở `tests/fixtures/hak-capphep/` để kiểm thử.
Ghi chú để HAK cập nhật: ở bản HTML trong thẻ `installer-v2.6.0-16.1` và ở nhánh `main` (đọc ngày 29/11/2026) chưa có biến `productNames`; HTML chỉ nhận mã app theo mẫu
`^com\.hakgroup\.[a-z0-9][a-z0-9.-]{0,63}$` và hiện nguyên mã app ở dòng "Ứng dụng … · Máy …". Nếu bản HTML đang dùng của HAK có `productNames`, hãy thêm cặp trên để người cấp thấy tên thay vì mã.

## 2. Đã làm gì

Repo là ứng dụng **Electron 45 (Node, JavaScript) cho Windows**, bộ cài NSIS do electron-builder đóng. Chưa có cấp phép nên viết mới toàn bộ:

| Việc | Tệp |
|---|---|
| Giao thức: mã `HAK4.`, mã `HAKA4.`, file `.haksetup`, Ed25519, X25519, HKDF-SHA256, AES-256-GCM, Base64URL nghiêm ngặt | `src/capphep.js` |
| Mã máy (cùng thuật toán bản tham chiếu `hak-device-v1`) | `src/mamay.js` |
| Phiên yêu cầu, nhận phản hồi, lưu bảo vệ, kiểm tra lại mỗi lần chạy | `src/giayphep.js` |
| Khóa công khai HAK + cờ `qa` của bản đóng gói | `src/license-policy.json`, `scripts/license-policy.js` |
| Cổng khởi động, chặn IPC, hai chế độ dòng lệnh cho bộ cài | `src/main.js`, `src/preload.js` |
| Màn kích hoạt | `renderer/kichhoat.html`, `kichhoat.js`, `kichhoat.css` |
| Kích hoạt trong Setup | `build/installer.nsh` (macro `customInstall`) |
| CI: bản QA để kiểm thử cài đặt, bản phát hành đóng lại + kiểm khóa | `.github/workflows/build-windows.yml` |
| Kiểm thử | `tests/capphep.test.js`, `tests/helpers/*`, `scripts/e2e-capphep.js`, `scripts/e2e-capphep-html.js` |

### Luồng
1. **Khởi động** (`app.whenReady`): đọc `license.haklic` trong thư mục dữ liệu, **xác minh lại** chữ ký, mã app, mã máy hiện tại và hạn dùng. Hợp lệ → luồng cũ (đăng nhập tài khoản nếu có, rồi mở hồ sơ). Không hợp lệ → màn kích hoạt.
2. **Màn kích hoạt** mỗi lần mở tạo phiên MỚI: nonce 16 byte (`crypto.randomBytes`) + cặp X25519 mới. Hiện tên app, mã `HAK4.…` và nút sao chép. Khóa riêng X25519 chỉ nằm trong bộ nhớ của tiến trình này; đóng cửa sổ là mất, lần sau phải xin phản hồi mới. Nút "Tạo mã yêu cầu mới" thay phiên đang chờ.
3. **Mở khóa chỉ khi đủ cả hai**: mã `HAKA4.` (chữ ký trên `"hak-unlock-v4\n" + mã HAK4.`) và file `.haksetup` (định dạng `haksetup-ed25519-v4`, chữ ký trên `"hak-setup-v4\n" + body`). Đối chiếu chính xác mã yêu cầu của phiên, mã app, mã máy, hạn dùng; giải mã cấu hình bằng X25519 + HKDF (salt = mã `HAK4.` đầy đủ, info `hak-company-v4`) + AES-256-GCM (AAD = mã `HAK4.` đầy đủ). Cấu hình phải là đối tượng JSON (`{}` được chấp nhận).
4. **Lưu**: `{session, authorization}` được bảo vệ bằng Electron `safeStorage` (**DPAPI trên Windows**, gắn với tài khoản Windows). Không có vùng bảo vệ thì không lưu và không mở khóa.
5. **Cổng IPC**: chưa có giấy phép hợp lệ thì **mọi** kênh IPC (đồng bộ lẫn bất đồng bộ), kể cả đăng nhập tài khoản, trả `LICENSE_REQUIRED`; chỉ các kênh `license:*` hoạt động. Cổng cấp phép đứng trước cổng tài khoản của PR 110.
6. **Setup (NSIS)**: sau khi giải nén, `customInstall` gọi `app --hakqn-license-check` (thoát 0 nếu đã có giấy phép hợp lệ), nếu chưa thì `app --hakqn-activate-install` (chỉ hiện màn kích hoạt; thoát 0 khi kích hoạt xong, 1 khi hủy). Hủy: hỏi Thử lại/Hủy; Hủy trên bản cài mới thì gỡ bằng bộ gỡ cài đặt chính thức rồi dừng cài. Cài ngầm `/S` bỏ qua bước này; app tự hỏi ở lần mở đầu.

### Quyết định thiết kế cần HAK xem
- **Cập nhật trên máy đã kích hoạt không hỏi lại** (`--hakqn-license-check` thoát 0). Bản tham chiếu của Báo cáo ngày hỏi ở mỗi lần cài. Muốn hỏi mỗi lần cài thì xóa đoạn gọi `--hakqn-license-check` trong `customInstall`.
- **Hạn dùng chỉ kiểm lúc khởi động**, không kiểm giữa phiên làm việc (tránh đóng đột ngột khi người dùng chưa lưu).
- **Gỡ cài đặt giữ dữ liệu** (`deleteAppDataOnUninstall: false`) nên `license.haklic` còn lại; cài lại cùng tài khoản Windows, cùng máy vẫn hợp lệ đến hết hạn. Giấy phép chép sang máy khác bị từ chối vì mã máy khác.
- **Kiểm thử khói** (`HAKQN_SMOKE`) chỉ chạy sau khi mở khóa, nên không phải đường vòng cổng. CI Windows dùng **bản QA** (khóa thử, `qa=true`, bỏ qua cổng) cho các bước cài đặt không người dùng; bản **phát hành** được đóng lại ở cuối job, kiểm `app.asar` có đúng khóa chính thức và `qa=false` rồi mới tải lên. Bản QA không bao giờ được phát hành.
- Chạy **từ mã nguồn** (`npm start`, e2e) mặc định không bắt cấp phép để các bộ e2e hiện có chạy được. Các biến thử (`HAKQN_LICENSE_ISSUER`, `_ENFORCE`, `_PLAIN`, `_MACHINE`) bị xóa trong bản đóng gói và chỉ có tác dụng khi chạy từ mã nguồn.

## 2b. Quên mật khẩu quản trị: khôi phục bằng giấy phép HAK

Màn đăng nhập tài khoản (khi đã bật tài khoản) có nút **Quên mật khẩu quản trị**. HTML quản trị dùng chung **không cần sửa**.
1. Bấm nút: app tạo phiên yêu cầu `HAK4.` **mới** (nonce và khóa X25519 mới, dành riêng cho việc đặt lại, không đụng phiên kích hoạt) và hiện mã để gửi HAK.
2. HAK cấp mã `HAKA4.` + file `.haksetup` trên HTML quản trị như khi kích hoạt (cùng mã app `com.hakgroup.hakqn`).
3. App kiểm bằng đúng bộ xác minh hiện có (`GiayPhep.xacMinhDatLai`): chữ ký HAK trên cả mã phản hồi lẫn file, **đúng mã yêu cầu còn chờ của phiên này**, đúng mã app, đúng máy, còn hạn. Đạt thì cho **đặt mật khẩu mới trong 15 phút**; phê duyệt chỉ dùng **một lần**.
4. Đặt xong, app ghi nhật ký `AUTH_RESET_BY_LICENSE user=<tên đăng nhập>` (`logs/app.log` trong thư mục dữ liệu, không ghi mật khẩu) và quay về màn đăng nhập. **Không tự đăng nhập.** Tên đăng nhập, chế độ tài khoản và toàn bộ dữ liệu giữ nguyên; chỉ muối và bản băm mật khẩu đổi. Bộ đếm khóa 30 giây do sai mật khẩu được xóa.

Điểm an toàn:
- Phản hồi cũ, phản hồi của phiên kích hoạt hay giấy phép đã lưu **không dùng lại được** để đặt lại mật khẩu, vì mã yêu cầu của phiên đặt lại luôn mới (đúng yêu cầu "yêu cầu còn chờ").
- Các kênh đặt lại chỉ chạy khi giấy phép kích hoạt hợp lệ, tài khoản đang ở chế độ đăng nhập và **chưa** mở khóa. Gọi thẳng kênh đặt mật khẩu khi chưa có phê duyệt bị từ chối.
- Phiên đặt lại chỉ nằm trong bộ nhớ; đóng ứng dụng là mất, lần sau phải xin phản hồi mới.
- Lưu ý có sẵn từ cơ chế tài khoản: file `local-account.json` nằm trong thư mục dữ liệu của người dùng, ai có quyền ghi vào đó vẫn có thể xóa file để bỏ đăng nhập. Tính năng này làm cho việc khôi phục **có kiểm soát và có nhật ký**, không biến đăng nhập thành khóa chống chủ máy.

Kiểm thử: `tests/datlai-mat-khau.test.js` (7 kiểm tra), `scripts/e2e-datlai-mat-khau.js` (app Electron thật; vòng 2 dùng chính HTML quản trị của HAK).

## 2c. Công ty trong giấy phép và đối chiếu mã số thuế

Giấy phép HAKQN mang **thông tin công ty mua hàng**. Mỗi lần thay đổi công ty, HAK cấp lại mã HAKA4. và file `.haksetup`. Phần mềm không còn mở được cho công ty nào cũng được.

**HTML quản trị của HAK (bản "mọi app"):** mọi app đều nhận thông tin công ty trong file `.haksetup`. Với app này HTML bắt buộc Tên công ty, Địa chỉ, Mã số thuế (10 số, 10 số-3 số hoặc 13 số) và Số điện thoại; Nhà máy tùy chọn. Cấp phép: dán mã yêu cầu, chọn công ty trong "Công ty đã lưu", bấm "Tạo mã và file HAK". Giấy phép cũ chưa có công ty vẫn chạy như trước (chưa đối chiếu mã số thuế) cho tới khi HAK cấp lại bằng HTML này. Giấy phép có công ty nhưng thiếu/sai thì bị từ chối.

**Trường app đọc** (đúng tên trường của HTML): `TenCty`, `DiaChi`, `MST` (bắt buộc; MST đúng 10 hoặc 13 chữ số), `SDT` (tùy chọn). Các trường khác (`DiaChiThuMua`, `MaHS`, `NhaMay`, link Google Sheets…) được bỏ qua.

**Quy tắc mỗi lần mở app** (`src/congtygp.js`): dữ liệu trên máy ghi MST gốc ở khóa `lk:congTyGp` của bảng meta (không đi vào bản sao lưu).
- Đã ghi MST: phải **trùng** MST giấy phép; lệch thì chặn, nêu cả hai MST và đề nghị HAK cấp lại.
- Chưa ghi (dữ liệu cũ hoặc mới): có công ty cùng MST trong danh mục thì nhận; danh mục chưa có công ty thì nhận; có công ty nhưng không công ty nào cùng MST thì chặn.
- Khi nhận: ghi MST gốc, cập nhật (hoặc thêm) công ty cùng MST từ giấy phép (tên, địa chỉ, SĐT; các trường khác như người đại diện giữ nguyên); công ty khác trong danh mục giữ nguyên.
- Quên mật khẩu quản trị: file cấp phép dùng để đặt lại phải **cùng công ty** với dữ liệu trên máy (cùng quy tắc). File sai công ty bị từ chối nhưng không làm mất yêu cầu đang chờ.

**Đối chiếu trường HTML ↔ app:**

| HTML cấp phép (HAK) | App (Công ty mua hàng) | Cách xử lý |
|---|---|---|
| `TenCty` | Tên pháp lý | Lấy theo giấy phép, **khóa** trong màn hình |
| `DiaChi` | Địa chỉ công ty | Lấy theo giấy phép, **khóa** |
| `MST` | Mã số thuế | Lấy theo giấy phép, **khóa**; dùng để đối chiếu |
| `SDT` | Số điện thoại | Lấy theo giấy phép, **khóa** khi giấy phép có SĐT; trống thì sửa tay |
| `DiaChiThuMua`, `MaHS`, `NhaMay`, link Google Sheets | (app không có trường tương ứng) | Bỏ qua |
| (không có trong HTML) | Người đại diện, người lập biểu, chức vụ, fax, email, nơi lập, tọa độ, địa chỉ giao | **Sửa tay, lưu tay** |

Muốn đổi các trường khóa thì HAK sửa trong HTML quản trị và cấp lại mã HAKA4. + file `.haksetup` (MST đổi thì chỉ làm được qua đúng quy tắc đối chiếu ở trên). Giao diện chỉ đọc các trường khóa; nếu ai sửa thẳng trong dữ liệu, lần mở app kế tiếp tự khôi phục lại theo giấy phép. Các trường sửa tay không bị giấy phép ghi đè.

**Bộ cài (Setup):** thêm trang **Cài mới / Cập nhật thay đổi** (mặc định Cập nhật nếu máy đã có HAKQN). Setup truyền `--hakqn-install-mode=moi|capnhat` cho `--hakqn-license-check` và `--hakqn-activate-install`.
- **Cài mới** (từ 3.9.0): đối chiếu MST như Cập nhật, **không** gắn dữ liệu đang có sang công ty khác (bỏ hộp cảnh báo "Tiếp tục cài mới" của 3.8.0). Giấy phép đã lưu hợp lệ và khớp dữ liệu: `--hakqn-license-check` thoát 0, Setup không hỏi giấy phép; công ty khác thì thêm trong app bằng "Thêm công ty". Khi Setup mở màn kích hoạt, công ty của giấy phép vừa nhập được thêm như công ty mới: MST chưa có trong danh sách → khung "Tạo dữ liệu cho công ty này" (Setup đã chọn thư mục thì dùng `<--hakqn-data-dir>/<MST>`, không ghi đè dữ liệu có sẵn); MST đã có trong danh sách → dùng lại mục đó (thay giấy phép). Dữ liệu công ty cũ giữ nguyên chỗ; máy cũ có giấy phép hợp lệ được chuyển lên danh sách công ty trước. Mã thoát 2 khi công ty không khớp dữ liệu giữ như Cập nhật.
- **Cập nhật:** giữ dữ liệu, đối chiếu MST. `--hakqn-license-check` thoát mã 0 (hợp lệ và khớp), 1 (giấy phép không dùng được), **2 (công ty không khớp dữ liệu)**; mã khác 0 thì Setup mở màn kích hoạt nêu lý do để nhận giấy phép mới.
- Cài ngầm (`/S`) vẫn bỏ qua kích hoạt; app đối chiếu ở lần mở đầu tiên.

**Thông báo cho người dùng (không chỉ ghi nhật ký):** sau khi mở dữ liệu, app hiện một hộp "Công ty theo giấy phép HAK" (hiện một lần) khi (1) dữ liệu có sẵn chưa ghi mã số thuế và vừa được gắn với MST của giấy phép, hoặc (2) giấy phép mới cùng MST đã đổi tên, địa chỉ hoặc số điện thoại và app đã cập nhật theo (nêu giá trị cũ → mới). Dữ liệu hoàn toàn trống thì không báo.

**Đổi/chọn thư mục dữ liệu giữa phiên:** app đối chiếu MST của giấy phép với dữ liệu được chọn; khác công ty thì từ chối ngay, nêu lý do, giữ cấu hình cũ và không ghi đè mã số thuế gốc của dữ liệu kia (cả "chọn thư mục dữ liệu khác" lẫn "chuyển dữ liệu sang thư mục mới").

**Khôi phục và nhập dữ liệu ngoài:** bản sao lưu (.sqlite, .json), gói lô và file nhập đều được đối chiếu mã số thuế với giấy phép trước khi ghi. Có công ty mà không công ty nào khớp MST của giấy phép thì từ chối, nêu rõ lý do, không ghi gì. Bản không có công ty nào thì được nhận như dữ liệu chưa có MST.

**Chi nhánh và trụ sở:** MST 13 số (ví dụ 0401447476-001) và MST 10 số (0401447476) là hai công ty khác nhau. Một đơn vị dùng cả hai thì phải có hai giấy phép.

**Chính sách bắt buộc công ty:** `src/license-policy.json` có cờ `batBuocCongTy` (mặc định `false`). `false`: giấy phép chưa có công ty vẫn chạy và app thông báo nhờ HAK cấp lại. `true`: giấy phép chưa có công ty bị chặn như giấy phép lệch. Scripts đóng gói giữ giá trị cờ này.

**Dữ liệu không đọc được lúc đối chiếu:** app bỏ qua đối chiếu và để màn mở dữ liệu báo lỗi riêng. Chủ ý: nếu chặn ở đây thì người dùng có thể bị khóa khỏi đường khôi phục dữ liệu hỏng. Đây là điểm mở đã biết; không làm giảm bảo vệ với dữ liệu hợp lệ.

**Giới hạn đã biết:** chưa có. Các điểm trên là quyết định có chủ ý. Bản QA và chạy từ mã nguồn (bypass) không đối chiếu.

## 3. Kiểm thử đã chạy (Linux, 29/11/2026)

| Bước | Kết quả |
|---|---|
| `tests/capphep.test.js` (18 kiểm tra: giao thức, từ chối, lưu trữ, mã máy; cả bằng Node và bằng Electron như `npm test`) | đạt |
| `scripts/e2e-capphep.js` (app Electron thật, 37 kiểm tra): chặn IPC, từ chối thiếu mã/thiếu file/khóa lạ/sửa chữ ký/sửa body/hết hạn/máy khác/ứng dụng khác/yêu cầu cũ, mở khóa, mở lại, hết hạn, file giấy phép bị sửa, `HAKQN_SMOKE` khi chưa kích hoạt, `--hakqn-license-check`, `--hakqn-activate-install` | đạt |
| `scripts/e2e-capphep-html.js`: **chính HTML quản trị của HAK** mở trong Chromium, tạo khóa thử, cấp `HAKA4.` + `.haksetup` cho app thật, app mở khóa và mở lại; dùng mã máy thật của hệ điều hành | đạt |
| Bản đóng gói Linux (`electron-builder --linux --dir`): `app.asar` mang khóa chính thức và `qa=false`; biến thử bị bỏ qua; phản hồi ký bằng khóa thử bị từ chối | đạt |
| `build/installer.nsh` biên dịch bằng `makensis` 3.09 trong khung có ký hiệu giả lập của electron-builder | biên dịch được |
| Các bộ e2e cũ (`e2e`, `e2e-mamau`, `e2e-khoi-phuc-ngoai`, `e2e-dongapp`, `e2e-tusaoluu`) và toàn bộ test đơn vị | đạt |

Chạy lại:

```bash
node tests/capphep.test.js
xvfb-run -a node scripts/e2e-capphep.js
xvfb-run -a node scripts/e2e-capphep-html.js     # cần Chromium/Chrome có WebCrypto Ed25519; không có thì in "BỎ QUA"
node scripts/license-policy.js check              # chính sách hiện tại phải là bản chính thức
```

## 4. Xác nhận trên máy Windows thật

**Xác nhận của HAK (29/11/2026):** người phụ trách báo đã chạy tính năng trên **máy Windows thật** và xác nhận đạt. Lời xác nhận được ghi chung, không tách từng hạng mục; hạng mục nào cần bằng chứng riêng xin ghi thêm vào đây.

Các hạng mục đã nêu trong bản bàn giao, để đối chiếu khi cần:
1. **Mã máy trên Windows**: `MachineGuid` (qua `reg.exe /reg:64`) + sê-ri bo mạch/UUID/ổ đĩa (qua PowerShell `Get-CimInstance`); cùng mã với Báo cáo ngày (cùng thuật toán) và ổn định sau khởi động lại.
2. **`safeStorage`/DPAPI**: kích hoạt, tắt máy, mở lại; đăng nhập Windows tài khoản khác phải bị từ chối.
3. **Setup thật**: màn kích hoạt hiện giữa lúc cài; hủy trên bản cài mới; Thử lại; cập nhật trên máy đã kích hoạt; cài ngầm `/S`.
4. **Cấp bằng HTML quản trị thật của HAK** (khóa thật, file `.hakkey` và mật khẩu giữ ở máy quản trị HAK) cho một bộ cài phát hành.
5. Trình duyệt người cấp (Chrome/Edge mới) hỗ trợ WebCrypto Ed25519/X25519.

### Bằng chứng tự động trên Windows (CI, runner `windows-latest`, 29/11/2026)
Đây là kiểm thử máy, không thay cho xác nhận trên máy thật ở trên:
- Mã máy thật của Windows đọc được (`reg.exe` + WMI) và tạo được mã yêu cầu `HAK4.`; `src/mamay.js` ổn định giữa các lần gọi.
- HTML quản trị của HAK (Chrome thật, khóa thử tạo trong trình duyệt) cấp `HAKA4.` + `.haksetup`; app mở khóa, mở lại sau khi tắt vẫn hợp lệ; thiếu mã hoặc thiếu file thì chưa mở; phản hồi cũ bị từ chối ở phiên mới.
- `scripts/e2e-capphep.js` 37/37 trên Windows (cổng chặn, các ca từ chối, hết hạn, máy khác, chế độ dòng lệnh của bộ cài).
- Bộ cài: đóng gói bản QA, cài ngầm, nâng cấp từ các bản cũ, rồi đóng lại bản **phát hành** và kiểm `app.asar` mang khóa chính thức, `qa=false` (PR 115).
