# HAK RECOVERY THREAT MODEL — FSC (`com.hakgroup.hakqn`)

## 1. Tài sản bảo vệ
- Credential quản trị công ty (`company-accounts/<mst>/local-account.json`, scrypt `N=131072, r=8, p=1`) và quản trị bản cài (`install-admin/local-account.json`).
- Tính toàn vẹn giấy phép V4 (`license.haklic`, `src/license-policy.json`), `LicenseClock` (`license-clock.bin`), dữ liệu nghiệp vụ SQLite (`hakqn.sqlite`), và sổ nhật ký khôi phục (`recovery-journal/`).

## 2. Biên tin cậy & Bề mặt tấn công
- **Renderer không tin cậy (`renderer/account.js`, `renderer/index.html`)**: Không bao giờ tin `role`, `scope`, `accountId`, hay quyết định phê duyệt từ renderer. Mọi kênh IPC đều kiểm `fromMainFrame(e)`, trạng thái phiên trong main process (`src/main.js`), và `allows(role, channel)` (`src/account-permissions.js`, default deny).
- **Kẻ tấn công gọi IPC trực tiếp**: Mọi handler `account:reset*` và `install:reset*` xác minh lại `resetOk()` / `installResetOk()`, `localAccount`/`accountScope`/`license` identity, và quyền khung chính.
- **Sửa payload / thay khóa / sai domain**: `src/hakr1.js` dùng khóa công khai Ed25519 ghim (`pinned`), kiểm tra `kid` khớp SPKI SHA-256, tách domain `hak-recovery-response-v1\n` khỏi V4 (`hak-unlock-v4\n`, `hak-setup-v4\n`), canonical JSON NFC không trùng khóa/không trường thừa, strict Base64URL, và SHA-256 `requestHash`.
- **Replay & Pending cũ**: `RecoveryGrant` lưu pending bền vững theo `(scope.kind, companyId, databaseId, accountId)`; yêu cầu mới ghi đè yêu cầu cũ; sau commit ghi bền `spent/<requestId>.spent` và `spent-resp/<responseId>.spent`.
- **Race condition & Crash**: Khóa liên tiến trình (`recovery.lock` cờ `wx`), journal `PREPARED → VERIFIED → STAGED → COMMITTING → COMMITTED → CLEANED`, snapshot credential được mã hóa `safeStorage`/DPAPI, rollback trước commit, roll-forward sau `COMMITTED`, fail closed khi journal hỏng hoặc audit bắt buộc thất bại.
- **Lùi đồng hồ / xóa file clock**: `LicenseClock` kiểm tra rollback (>120s) và fail closed khi file clock hỏng hoặc lỗi `protect`.
- **Chuyển công ty / phiên cũ**: Chuyển công ty (`clearAccountSession()`) và đổi mật khẩu đều thu hồi phiên cũ, xóa lockout chỉ cho tài khoản đích sau commit, giữ nguyên giấy phép, MST, dữ liệu, vai trò và `accountMode`.

## 3. Giới hạn ngoài phạm vi offline
- Không chống kẻ tấn công có toàn quyền quản trị OS (Administrator/SYSTEM) sửa nhị phân Electron hoặc đọc bộ nhớ tiến trình khi đang chạy.
- Production `HAKR1` giữ **OFF** (`LICENSE_POLICY.qa === false`) cho đến khi có phê duyệt trust policy, cutover và phát hành riêng.
