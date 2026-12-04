# Recovery QA RC2

RC2 uses a separate generated QA vault and pins its public key only in the QA verifier. It supports the existing BC and XH wire formats through distinct QA adapters. The browser ledger uses Web Locks and readback checks. Duplicate requests are denied and require a new request. The evidence below applies to QA. Adapter sources are BC `e36f43bfd0702f64100d131dfba3322cc40f3438` and XH `98edcdb12ca1746ff1cb80660e93bec54a1598f9`.

## Kiểm thử adapter Lương

Harness dùng License Center RC2 thật trên Chromium và app Lương nguồn trên Electron. Mỗi lần chạy dùng kho khóa QA mới và hồ sơ tạm chứa Install Admin cùng công ty giả lập. Khoá riêng ở trong vault tạm của trình duyệt. Cổng kích hoạt HAK V4 và cấu hình production không thay đổi.

Kiểm thử dưới Linux với Chromium 156, Electron 45.3.2 và Playwright 1.64.1. Dùng worktree Lương đã cài Playwright và Electron. `ELECTRON_PATH` có thể bỏ nếu Electron đã được cài trong worktree Lương. Linux cần Xvfb hoặc phiên có màn hình. Harness hiện dùng trường xác nhận mật khẩu mới của RC-34. Hai luồng RC-57 đã chạy với mã sửa Lương `cc50c718dedbffb6e1ac261a51257b2566f1dbf4` và HTML QA FSC `3bd30d558e8429e2788750bc434703b40c52e64f`.

```sh
LUONG_APP=/path/to/LuongHAK_Offline \
PLAYWRIGHT_MODULE=/path/to/node_modules/playwright \
CHROMIUM_PATH=/usr/bin/chromium \
xvfb-run -a node 10_LICENSE_CENTER/recovery-qa-luong-e2e.cjs
```

| ID | Kết quả |
|---|---|
| RC-51 | PASS. Wire với Product ID chưa đăng ký bị từ chối trước khi ký. Mã phản hồi và sổ phát hành rỗng. |
| RC-52 | PASS. Chưa đánh dấu xác minh qua kênh độc lập, form chặn phát hành. |
| RC-53 | PASS. Mật khẩu vault sai khiến thao tác ký bị từ chối. |
| RC-54 | PASS. Khi trình duyệt trả lỗi ghi sổ, UI báo lỗi và không hiển thị mã. |
| RC-57 Install Admin | PASS trên bản sửa QA. Electron tạo yêu cầu, Chromium ký, Electron đổi mật khẩu và đăng nhập lại. Sai độ dài mật khẩu không làm mất quyền dùng mã. Mật khẩu cũ và phản hồi đã dùng bị từ chối. |
| RC-57 Company Admin | PASS. Electron tạo yêu cầu tại màn đăng nhập của công ty, Chromium ký, Electron đổi mật khẩu và thu hồi phiên cũ. Ca kiểm tra thêm việc từ chối dùng lại mã và giữ nguyên giấy phép, dữ liệu ngoài phạm vi. |
| RC-34 Install Admin | PASS trong bộ kiểm thử Electron của Lương. Giao diện từ chối hai lần nhập lệch. IPC từ chối nếu nhập lệch hoặc thiếu xác nhận. Credential và tệp Recovery giữ nguyên, phản hồi còn dùng được khi xác nhận đúng. |

Chạy ca Company Admin từ thư mục `LuongHAK_Offline` của worktree Lương. Cờ `RC2_LEGACY_COMPANY_PROBE=1` của harness FSC dành cho bản Lương cũ từng tạo yêu cầu Company Admin từ trình khởi động.

```sh
FSC_RC2_HTML=/path/to/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html \
PLAYWRIGHT_MODULE=/path/to/node_modules/playwright \
CHROMIUM_PATH=/usr/bin/chromium \
xvfb-run -a node tests/e2e/o04-company-rc2.cjs
```

Trên [candidate #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/2a891abc5e1edeea70a5e466ec45a47059427df5), Electron tạo wire nhưng ô hiển thị trống. Chế độ chẩn đoán `RC2_DIAGNOSTIC_BASELINE=1` lấy wire từ thuộc tính DOM để xác nhận bản cũ còn từ chối phản hồi hợp lệ tại bước đặt lại mật khẩu.

RC-38 có ca chạy riêng trên Linux. Đặt `RC2_ENOSPC=1` trước lệnh trên để chuyển riêng lần ghi bổ sung vào journal của hồ sơ tạm sang thiết bị `/dev/full`. Trên `be8d9c6`, lỗi giữ nguyên credential, pending, grant và consumed. Cùng phản hồi đã cấp đổi mật khẩu được sau khi bỏ lỗi.

QA đã xác minh lỗi ở bước ghi kết quả kiểm chữ ký vào journal, chưa kiểm chứng mất điện giữa ghi sổ grant và ghi credential. Trước khi ban hành cần nghiệm thu riêng tính nguyên tử và luồng phục hồi khi lỗi lưu trữ. Không dùng kết quả này để bật HAKR1 production.

## Kiểm định sổ phát hành và trình duyệt

Bản HTML tại `6acc4e91444443cce7f68b6389d971f30909853e` có SHA-256 `63d8426439c1f118bf8f8494da9e4a440173d77a015d77e624327a9c7cee8eb2`. Chrome và Edge đều tái hiện mã phản hồi thử nghiệm bị ghi nguyên văn vào trường ghi chú và xuất JSON. Bản sửa QA chặn định dạng mã HAK và các dạng khóa bí mật nhận diện được trong ghi chú cấp phép, tên người thực hiện và lý do khôi phục. Khi xuất JSON, bản sửa ẩn giá trị nhạy cảm đã có trong các trường này. Dữ liệu cũ trong bộ nhớ trình duyệt vẫn được giữ nguyên khi xuất. Tiếp tục dùng các trường nhật ký này cho nội dung nghiệp vụ, tránh nhập bí mật.

Các ca dùng Chromium qua Google Chrome `158.0.8127.107` và Microsoft Edge `158.0.4370.45` trên Linux, origin loopback, Playwright `1.64.1` và vault tạm tạo riêng cho từng lần chạy. HTML đã kiểm sau sửa có SHA-256 `838b46fed951f1276b3e144e07105bba80febef5b54910a1ba18081096cb0ad8`.

```sh
PLAYWRIGHT_MODULE=/path/to/node_modules/playwright \
CHROMIUM_BINARY=/path/to/chrome-or-msedge \
node 10_LICENSE_CENTER/license-ledger-e2e.cjs
```

| Tiêu chí | Kết quả trên Chrome và Edge |
|---|---|
| LC-25 | PASS. Dùng trình duyệt thật để thử reload, Khóa ngay và tự khóa sau 5 phút bất hoạt. Mật khẩu và phản hồi bị xóa, thao tác ký cần xác thực lại. |
| LC-26 | PARTIAL. Xuất vault, phát hành Recovery và đổi mật khẩu yêu cầu xác thực lại. Cấp hàng loạt thuộc P2 và chưa có phê duyệt triển khai. |
| LC-27 | PASS. Mật khẩu hiện tại sai giữ nguyên vault. Đổi đúng giữ nguyên public key, đổi salt/IV và mã hóa lại. Mật khẩu cũ bị từ chối. Bản sao mới khôi phục thành công trên hồ sơ trình duyệt riêng. |
| LC-28 | PASS. File .hakkey cũ khôi phục được public key lưu ban đầu. Sai mật khẩu, sai public key và JSON hỏng đều bị từ chối. |
| LC-29 | PASS. Khi mất dữ liệu vault, reload không tự sinh khóa và không phát hành mã. |
| LC-30 | PASS. Lỗi ghi journal tại PREPARED và GENERATED không hiển thị phản hồi hoặc tải file. Lỗi ở GENERATED giữ bản ghi PREPARED. |
| LC-31 | PASS. Hai tab ký đồng thời trên cùng origin tạo đúng hai bản ghi riêng và giữ nguyên lịch sử trước đó. |
| LC-32 | PASS trên fixture. Gói AES-GCM có SHA-256 phục hồi danh mục công ty và cả hai sổ trên hồ sơ khác đã nạp đúng hai bản sao khóa. Mật khẩu sai, sai checksum, bản ghi xung đột và lỗi ghi từng phần đều bị chặn. Reload phục hồi dữ liệu từ journal. Hai vault byte-identical, không nằm trong gói quản trị. |
| LC-33 | PASS cho dữ liệu QA đã kiểm. Mã trong ghi chú bị từ chối trước khi ghi. JSON ẩn mã ở ghi chú cũ. Nếu trường bắt buộc của sổ cũ chứa mã, bảng ẩn mã và cả JSON lẫn CSV dừng xuất, báo lỗi ngay tại sổ và giữ nguyên dữ liệu. CSV thêm tiền tố văn bản cho giá trị có thể được đọc thành công thức. |
| LC-40 | PASS phần Web Crypto, tải lại và xử lý vault bị mất trên Chrome và Edge bản Windows trong lần chạy `47271331261` tại `3bd30d558e8429e2788750bc434703b40c52e64f`. Phần cài và mở Lương phải đối chiếu riêng với SHA của bộ cài ứng viên. |

Lệnh `recovery-qa-luong-e2e.cjs` xác minh RC-51/52/53/54, RC-57 Install Admin và vô hiệu O04 khi `HAK_O04_QA=0`. Hai trường nhật ký đã lưu của sổ Recovery được kiểm riêng khi thử xuất sổ trong trình duyệt.


### Kiểm trên Windows

Workflow `qa-license-center-vault.yml` dùng Google Chrome 158.0.8127.89 và Microsoft Edge 158.0.4370.45 được cài trên Windows Runner. Mỗi job chạy HTML QA trực tiếp qua địa chỉ loopback, tạo bộ khóa mới trong hồ sơ trình duyệt riêng và kiểm bằng dữ liệu giả lập. SHA-256 của bản HTML là `5600f7694f34d60c844192a069fd480da2d9c9ed777f3227a8022ebb5c1875d0` theo dòng CRLF trên Runner và `cdad5e9dd29c4ab12a007b0f7dd355a427d439c2ba5548cc00891f560bc9fedc` theo dòng LF trong Git. [Lần chạy Chrome và Edge tại 3bd30d5](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47271331261)

Khi nhập gói quản trị, nạp đúng hai bản sao khóa riêng trước nếu gói ghi nhận cả hai kho. Gói quản trị được mã hóa bằng một mật khẩu riêng. Bản sao vẫn để nguyên cho đến khi kiểm tra trên hồ sơ khác thành công. UI hiện số bản ghi sẽ thêm trước khi xác nhận và dừng khi dữ liệu xung đột hoặc vault không khớp.
