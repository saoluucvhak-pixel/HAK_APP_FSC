# Recovery QA RC2

Separate generated QA vault, no import of production private key. Supports existing BC and XH wire formats as distinct adapters, not a unified production protocol. QA public key must be pinned in actual test verifier only. Production V4 original script unchanged. Browser storage ledger has Web Locks and readback, not OS-level crash durability. No app E2E or browser execution performed in this commit. Do not deploy production. Sources: BC e36f43bfd0702f64100d131dfba3322cc40f3438; XH 98edcdb12ca1746ff1cb80660e93bec54a1598f9. Duplicate request denied, new request required. QA vault intentionally separate, no production import.

## Kiểm thử adapter Lương

Harness dùng License Center RC2 thật trên Chromium và app Lương nguồn trên Electron. Mỗi lần chạy dùng kho khóa QA mới và hồ sơ tạm chứa Install Admin cùng công ty giả lập. Khoá riêng ở trong vault tạm của trình duyệt. Cổng kích hoạt HAK V4 và cấu hình production không thay đổi.

Kiểm thử dưới Linux với Node 24.22.3, Chromium 156, Electron 45.3.2 và Playwright 1.64.1. Dùng worktree Lương tại [bản sửa QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/7e55c6b9488c40636f44d89d572c2737992afc05), cài sẵn Playwright và Electron theo dự án. `ELECTRON_PATH` có thể bỏ nếu Electron đã được cài trong worktree Lương. Linux cần Xvfb hoặc phiên có màn hình.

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
| RC-57 Company Admin | Đã chạy Electron tạo yêu cầu, Chromium ký và verifier Lương xác minh đúng công ty, DB và MST. Candidate chưa có bước áp dụng O04 đổi mật khẩu Company Admin trong app. |

Trên [candidate #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/2a891abc5e1edeea70a5e466ec45a47059427df5), Electron tạo wire nhưng ô hiển thị trống. Chế độ chẩn đoán `RC2_DIAGNOSTIC_BASELINE=1` lấy wire từ thuộc tính DOM để xác nhận bản cũ còn từ chối phản hồi hợp lệ tại bước đặt lại mật khẩu.

RC-38 có ca chạy riêng trên Linux. Đặt `RC2_ENOSPC=1` trước lệnh trên để hướng journal của hồ sơ tạm vào thiết bị `/dev/full`. Trước sửa (`d83d906`), Electron trả ENOSPC và giữ mật khẩu nhưng thay đổi tệp pending và grant. Sau sửa (`7e55c6b`), lỗi giữ nguyên credential, pending, grant và consumed. Cùng phản hồi đã cấp đổi mật khẩu được sau khi dỡ lỗi.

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
| LC-25 | PARTIAL. Phát hành xóa mật khẩu phiên thao tác và reload yêu cầu nhập lại. Thiếu tự khóa do bất hoạt và nút khóa ngay. |
| LC-26 | PARTIAL. Xuất vault yêu cầu xác thực lại và chặn mật khẩu sai. Trên RC2, phát hành mã phục hồi cũng yêu cầu xác thực lại. Thiếu luồng đổi mật khẩu vault và cấp hàng loạt. |
| LC-27 | BLOCKED. HTML này chưa có luồng đổi mật khẩu vault để kiểm fingerprint không đổi và kiểm mật khẩu cũ bị từ chối. |
| LC-28 | PASS. File .hakkey cũ khôi phục được public key lưu ban đầu. Sai mật khẩu, sai public key và JSON hỏng đều bị từ chối. |
| LC-29 | PASS. Khi mất dữ liệu vault, reload không tự sinh khóa và không phát hành mã. |
| LC-30 | PASS. Lỗi ghi journal tại PREPARED và GENERATED không hiển thị phản hồi hoặc tải file. Lỗi ở GENERATED giữ bản ghi PREPARED. |
| LC-31 | PASS. Hai tab ký đồng thời trên cùng origin tạo đúng hai bản ghi riêng và giữ nguyên lịch sử trước đó. |
| LC-32 | PASS cho sao lưu/khôi phục danh mục công ty. Catalog trở về khớp bản sao, vault và lịch sử byte-identical. Khôi phục gói quản trị toàn bộ theo mục 09 chưa được kiểm. |
| LC-33 | PASS cho dữ liệu QA đã kiểm. Mã trong ghi chú bị từ chối trước khi ghi. JSON ẩn mã trong trường cũ. CSV dùng phép thử dữ liệu có tiền tố công thức và xác minh giá trị được xuất dạng văn bản. |
| LC-40 | PASS phần Chrome/Edge Web Crypto, reload và mất vault trên Linux. Cần gắn bằng chứng Windows với candidate đã duyệt để chốt toàn bộ tiêu chí. |

Lệnh `recovery-qa-luong-e2e.cjs` ở trên cũng xác minh LC-33 cho hai trường của sổ khôi phục, cùng RC-51/52/53/54, RC-57 Install Admin và vô hiệu O04 khi `HAK_O04_QA=0`. Các bước chuẩn bị và kiểm chữ ký COMPANY_ADMIN đã chạy thực tế. Luồng áp dụng mật khẩu COMPANY_ADMIN vẫn chờ hoàn thiện.
