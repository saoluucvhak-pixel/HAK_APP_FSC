# BẰNG CHỨNG KIỂM THỬ RECOVERY FSC (RC-01 – RC-60)

- **Repo**: `https://github.com/saoluucvhak-pixel/HAK_APP_FSC`
- **Nhánh**: `feat/staff-fsc-security` (kế thừa PR #123 `3a6fdb65aa6bfbdaf85dbb877dd1c4c3952ac0ea` và PR #122 `0b61f887275fbfedfc2df90e8de61f98ea39c9b8`)
- **Runtime**: Windows · Electron Node v24.22.2 · Chromium (`playwright-core`)
- **Chính sách Production**: `src/license-policy.json` giữ `qa: false` và `HAKR1` **OFF** cho bản phát hành cho tới khi hoàn tất phê duyệt trust/cutover/release.

## Bảng tổng hợp RC-01 – RC-60

| ID | Tình huống | Trạng thái QA | Bằng chứng kiểm thử |
|---|---|---|---|
| RC-01 | Request HAKR1 hợp lệ | PASS | `tests/hakr1.test.js`, `docs/recovery/HAK_RECOVERY_TEST_VECTORS.json` (GV-01, GV-02) |
| RC-02 | Response HAKRA1 hợp lệ | PASS | `tests/hakr1.test.js`, `tests/recovery-license-center-e2e.test.js` |
| RC-03 | Sai chữ ký Ed25519 | PASS | `tests/hakr1.test.js`, GV-03 |
| RC-04 | Sai khóa ghim | PASS | `tests/hakr1.test.js` (foreign key & kid mismatch) |
| RC-05 | Sai signature domain | PASS | `tests/hakr1.test.js`, GV-04 (`hak-unlock-v4\n` bị từ chối) |
| RC-06 | Sửa purpose | PASS | `tests/hakr1.test.js`, GV-05 |
| RC-07 | Sửa scope | PASS | `tests/hakr1.test.js`, GV-06 |
| RC-08 | Sửa requestId | PASS | `tests/hakr1.test.js` |
| RC-09 | Encoding / canonical JSON không hợp lệ | PASS | `tests/hakr1.test.js` (duplicate keys, unknown fields, padding, non-canonical) |
| RC-10 | Payload vượt giới hạn | PASS | `tests/hakr1.test.js` (`MAX_REQUEST_WIRE` 2048, `MAX_RESPONSE_WIRE` 4096) |
| RC-11 | Sai Product ID | PASS | `tests/hakr1.test.js` |
| RC-12 | Sai Machine binding | PASS | `tests/hakr1.test.js` |
| RC-13 | Sai Installation ID | PASS | `tests/hakr1.test.js` |
| RC-14 | Sai Company ID | PASS | `tests/hakr1.test.js` |
| RC-15 | Sai MST | PASS | `tests/hakr1.test.js` |
| RC-16 | Sai Account ID | PASS | `tests/hakr1.test.js` |
| RC-17 | COMPANY_ADMIN dùng cho INSTALL_ADMIN | PASS | `tests/hakr1.test.js`, `tests/recovery-grant.test.js` |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | PASS | `tests/hakr1.test.js`, `tests/recovery-grant.test.js` |
| RC-19 | Response app A dùng cho app B | PASS | `tests/hakr1.test.js` (`com.hakgroup.baocaongay` bị từ chối) |
| RC-20 | HAKA4 thông thường dùng để reset HAKR1 | PASS | `tests/recovery-rc01-rc60.test.js` |
| RC-21 | Request hết hạn (24h + 60s skew) | PASS | `tests/recovery-rc01-rc60.test.js` |
| RC-22 | Response hết hạn (15m + 60s skew) | PASS | `tests/recovery-rc01-rc60.test.js` |
| RC-23 | Response phát lại (replay) | PASS | `tests/recovery-grant.test.js`, `tests/recovery-license-center-e2e.test.js` |
| RC-24 | Request cũ sau khi tạo request mới | PASS | `tests/recovery-grant.test.js` |
| RC-25 | Hai lần submit đồng thời | PASS | `tests/recovery-grant.test.js` (`Promise.all` với khóa liên tiến trình `recovery.lock`) |
| RC-26 | Lùi đồng hồ | PASS | `tests/recovery-rc01-rc60.test.js` (`CLOCK_ROLLBACK`) |
| RC-27 | Mất / hỏng file clock | PASS | `tests/recovery-rc01-rc60.test.js`, `tests/license-clock.test.js` |
| RC-28 | Khởi động lại trong phiên recovery (không gia hạn TTL) | PASS | `tests/recovery-grant.test.js` |
| RC-29 | Hủy recovery | PASS | `tests/recovery-rc01-rc60.test.js` |
| RC-30 | Response cho tài khoản đã xóa | PASS | `tests/recovery-rc01-rc60.test.js` |
| RC-31 | Reset admin hợp lệ | PASS | `tests/recovery-grant.test.js`, `tests/recovery-license-center-e2e.test.js` |
| RC-32 | Mật khẩu cũ sau reset không hoạt động | PASS | `tests/recovery-grant.test.js`, `tests/recovery-license-center-e2e.test.js` |
| RC-33 | Mật khẩu mới không hợp lệ | PASS | `tests/recovery-rc01-rc60.test.js` |
| RC-34 | Xác nhận mật khẩu không khớp | PASS | `tests/recovery-rc01-rc60.test.js` |
| RC-35 | Crash trước commit (`STAGED`) | PASS | `tests/recovery-grant.test.js` (`recover()` rollback bảo toàn mật khẩu cũ) |
| RC-36 | Crash sau commit (`COMMITTED`) | PASS | `tests/recovery-grant.test.js` (roll-forward, không replay) |
| RC-37 | Lỗi ghi audit/journal bắt buộc | PASS | `tests/recovery-grant.test.js` (abort trước commit) |
| RC-38 | Lỗi ghi / hết dung lượng trước commit | PASS | `tests/recovery-grant.test.js` (snapshot rollback) |
| RC-39 | Journal hỏng | PASS | `tests/recovery-grant.test.js` (fail closed) |
| RC-40 | Reset tài khoản A không đổi tài khoản B | PASS | `tests/recovery-grant.test.js` |
| RC-41 | Verify thành công chưa đổi mật khẩu không vào nghiệp vụ | PASS | `src/main.js`, `src/local-account.js` (`unlocked: false` cho đến khi login lại) |
| RC-42 | Gọi IPC trực tiếp | PASS | `tests/recovery-rc01-rc60.test.js`, `tests/account-permissions.test.js` |
| RC-43 | Renderer tự khai admin | PASS | `tests/recovery-rc01-rc60.test.js`, `src/main.js` |
| RC-44 | Reset khi license hết hạn không gia hạn/bypass | PASS | `tests/recovery-rc01-rc60.test.js`, `src/main.js` (`recoveryOnly`) |
| RC-45 | Reset khi lockout chỉ xóa lockout đích sau commit | PASS | `tests/recovery-license-center-e2e.test.js` |
| RC-46 | Thu hồi phiên cũ của tài khoản đích sau commit | PASS | `tests/recovery-grant.test.js`, `tests/recovery-license-center-e2e.test.js` |
| RC-47 | Reset Install Admin không mở nghiệp vụ công ty | PASS | `tests/recovery-grant.test.js`, `tests/recovery-license-center-e2e.test.js`, `src/main.js` |
| RC-48 | Reset không đổi account mode | PASS | `tests/recovery-rc01-rc60.test.js` |
| RC-49 | So sánh license trước/sau không đổi | PASS | `tests/recovery-rc01-rc60.test.js` |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau không sai lệch | PASS | `src/recovery-grant.js` chỉ ghi `local-account.json` & `recovery-journal/`, không đụng SQLite |
| RC-51 | Product chưa đăng ký bị License Center từ chối | PASS | `10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html` |
| RC-52 | Chưa xác minh quyền yêu cầu không phát hành | PASS | `10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html` |
| RC-53 | Vault chưa xác thực lại không phát hành | PASS | `10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html` |
| RC-54 | Lỗi ghi sổ phát hành không báo thành công | PASS | `10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html` |
| RC-55 | Golden fixture HAK V4 vẫn tương thích | PASS | `tests/capphep.test.js`, `tests/giayphep-ten-file.test.js`, `tests/recovery-rc01-rc60.test.js` |
| RC-56 | Issuer mới / verifier chưa bật capability bị chặn | PASS | `src/main.js` (`getRecoveryGate()` trả `null` khi production OFF) |
| RC-57 | E2E License Center RC2 ↔ verifier FSC bằng khóa test | PASS | `tests/recovery-license-center-e2e.test.js` (Chromium thực tế) |
| RC-58 | Production artifact không bypass / không khóa test | PASS (Policy) | `src/license-policy.json` (`qa: false`), `TEST_ONLY_ENV` bị xóa khi `app.isPackaged` |
| RC-59 | Nâng cấp từ bản production trước | PENDING_GATE | Thuộc gate phát hành/CI installer (giữ nguyên legacy V4 & `company-accounts`) |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app đúng SHA | PASS (QA Suite) | Toàn bộ unit + E2E suite chạy xanh trên HEAD nhánh `feat/staff-fsc-security` |
