# HAK RECOVERY COMPATIBILITY MATRIX

| Thành phần | Product ID | Giao thức / Wire | Domain chữ ký | Phạm vi hỗ trợ | Trạng thái |
|---|---|---|---|---|---|
| **HAKQN FSC (`src/hakr1.js`, `src/recovery-grant.js`)** | `com.hakgroup.hakqn` | `HAKR1.` / `HAKRA1.` V1.0 (`RESET_ADMIN_PASSWORD`) | `hak-recovery-response-v1\n` | `COMPANY_ADMIN`, `INSTALL_ADMIN` | QA Verified (Prod OFF) |
| **Báo cáo ngày (tham chiếu)** | `com.hakgroup.baocaongay` | `HAKR1.` / `HAKRA1.` V1.0 (`RESET_ADMIN_PASSWORD`) | `hak-recovery-response-v1\n` | `COMPANY_ADMIN` (Windows Auth N/A cho `INSTALL_ADMIN`) | Tham chiếu chuẩn |
| **Xuất hàng (adapter riêng trong RC2)** | `com.hakgroup.xuathang` | `HAKR1.` / `HAKRA1.` legacy adapter | `hak-recovery-v1\n` | `company`, `install` | Legacy adapter |
| **License Center RC2 (`10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html`)** | `com.hakgroup.hakqn`, `com.hakgroup.baocaongay`, `com.hakgroup.xuathang` | Parse `HAKR1.` + ký `HAKRA1.` | `hak-recovery-response-v1\n` (BC & FSC) | `COMPANY_ADMIN`, `INSTALL_ADMIN` (FSC) | QA Verified (Chromium E2E) |
| **Legacy V4 (`src/capphep.js`, `src/giayphep.js`)** | `com.hakgroup.hakqn` | `HAK4.` / `HAKA4.` + `.haksetup` | `hak-unlock-v4\n`, `hak-setup-v4\n` | Kích hoạt, gia hạn, fallback legacy | Bảo toàn 100% |
