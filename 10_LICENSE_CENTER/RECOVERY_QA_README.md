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
