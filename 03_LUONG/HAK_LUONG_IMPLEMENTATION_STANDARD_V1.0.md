# HAK LUONG IMPLEMENTATION STANDARD V1.0

**Ngày 01/12/2026 | Phụ lục triển khai HAK Group V3.3 / License V1.1 / Development V1.0 | Dự thảo áp dụng riêng, chưa nghiệm thu.**

## 1. Phạm vi và căn cứ
Giữ nguyên sáu tài liệu chung đi kèm. Phụ lục này ánh xạ yêu cầu vào mã Lương Offline, không hạ chuẩn hoặc cấp thêm quyền. Chỉ sửa repository được giao. Không tự sửa thuế, bảo hiểm, công thức, dữ liệu lịch sử, quyền nghiệp vụ hoặc giao thức mật mã. Mâu thuẫn cần ghi BLOCKED và tiếp tục phần độc lập. Mọi đường dẫn dưới đây tương đối với `LuongHAK_Offline/` trừ workflow.

## 2. Baseline đã khảo sát từ xa
- Repo: https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE; main SHA: ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a; release production v2.1.41; nghiệp vụ V10.4.
- PR #233 Draft, SHA 0e8d3e6cf62abcd67d89841665445db1440ca2b7, nhánh `claude/lucid-johnson-cbg4sg`, sửa ô xác nhận đổi công ty khi kích hoạt, package 2.1.42. Không ghi đè hay tự merge; xác minh lại remote trước triển khai.
- CI main #46337955314: 7 job thành công, publish-release skipped; CI PR #46407403997 success. Đây là bằng chứng CI baseline, không phải PASS V3.3 từng dòng.
- Product thực tế `com.hakgroup.luongoffline` (`main/license/protocol.js`); appId `vn.hak.luong`; Electron 45.3.2; SQLite `node:sqlite`, JSON legacy; NSIS `build/installer.nsh`. Không đổi định danh theo ví dụ `com.hakgroup.luong` trong Master.
- Đích đề xuất V10.5 / installer 2.2.0; chưa phê duyệt số phiên bản. Khi triển khai xác minh release production liền trước thực tế và chọn baseline tương ứng.

## 3. Quyết định và xung đột cần xử lý
| Mã | Nội dung | Cách thực hiện |
|---|---|---|
| LU-D01 | Bảy vai trò hiện hữu | Giữ mã và quyền chi tiết, thêm Install Admin riêng, không gộp thành ba vai trò thô. |
| LU-D02 | Kế toán lương đang có payroll.close; chuẩn chung dành chốt kỳ cho admin | BLOCKED đối với thay đổi quyền này cho đến khi chủ dự án quyết định; giữ nguyên baseline trong kiểm thử, không báo đạt toàn bộ TC liên quan. |
| LU-D03 | Recovery V4 hiện dùng pending riêng và HAKA4/.haksetup | Phân tích chữ ký purpose/scope/account. Chưa chứng minh capability thì BLOCKED; không mở rộng wire/trust khi chưa được duyệt. |
| LU-D04 | PBKDF2 210000 vòng hiện có | Giữ hash cũ; triển khai scrypt theo chuẩn cho credential mới/rehash khi đăng nhập đúng; benchmark, schema version, không reset mật khẩu. |
| LU-D05 | Quyền và phiên bản phát hành | Mặc định chỉ khảo sát/build/test cô lập. Commit/push/PR/merge/release/tag/sign phải được giao riêng. |
| LU-D06 | Quyền xem thông tin nhân sự và lương theo vai trò | Tối thiểu hóa trường trả về theo permission; chốt chính sách cấp trường/phòng ban với chủ dự án nếu thay đổi phạm vi hiện hữu. Không tự mở quyền. |

## 4. Kiến trúc và danh mục công việc
### P0 — Context, định danh, dữ liệu
- Dùng `main.js` làm composition root; giữ stack Electron/SQLite hiện hữu. Tách registry, launcher, hồ sơ MST, databaseId, schemaVersion, canonical data/backup paths; đọc binding chỉ đọc trước tạo/migrate Store. Không fallback DB rỗng khi mất ổ. `main/storage.js`, `sqlite-storage.js`, `sqlite-store.js`, `sqlite-migrate.js`, `storage-paths.js` là điểm khảo sát và tái sử dụng.
- Mỗi tiến trình nghiệp vụ chỉ một CompanyContext; profile riêng gồm DB, auth, license, audit, chứng từ, backup, cache/draft, OCR học, export, cấu hình và session. Chỉ tài nguyên OCR tĩnh dùng chung. Không nhầm MST cá nhân/đối tác với MST chủ DB. Không clone credentials sang công ty khác.
- Registry atomic, khóa liên tiến trình, journal versioned theo Master §18; snapshot, staging, verify, commit, rollback/resume; giữ nguồn. Kiểm tra symlink/junction, UNC, path chồng lấn, ổ đầy, mất kết nối, lỗi đọc và schema mới hơn. Không dọn dữ liệu người dùng tự động.

### P0 — Auth và quyền đọc/ghi
- `main/ipc-guard.js` đã xác thực password/role ở main; giữ cơ chế trusted session, bổ sung lockout bền, session/context binding, revoke khi đổi quyền/logout/switch/reset. `main/access-mode.js` có direct/account; ánh xạ direct sang single theo chuẩn, yêu cầu Install Admin step-up cho thao tác nhạy cảm. Không bỏ admin cuối.
- Kiểm tra `main.js` kênh `store-load` (dòng 133 trở đi) và tài liệu `docs/V10_1_SECURITY_REVIEW.md` mục DESIGN_GAP: nạp toàn DB vào renderer trước auth là rủi ro đã ghi nhận; xác minh đường gọi hiện tại bằng negative test. Chỉ trả metadata bootstrap trước auth; sau auth chỉ trả dữ liệu và trường được phép. Không trả hash/salt, recovery secret hay thông tin lương cho vai trò không được xem. Không ghi dữ liệu ẩn về DB bằng snapshot thiếu trường: dùng patch/command có allowlist hoặc merge ở main có kiểm tra version; không phá chức năng hiện có.
- `main/write-policy.js` giữ state machine nhân sự, công thức, thanh toán, chốt kỳ; kiểm tra quyền từng operation, default deny bảng mới/IPC lạ, không dùng role do renderer gửi. Giữ actor audit đáng tin cậy. Rà soát restore-first-run, sync IPC, export, PDF, file open, OCR và worker. Giữ contextIsolation=true, sandbox=true, nodeIntegration=false; kiểm tra preload, CSP, sender/frame, Fuses theo stack thực.
- Giữ mã vai trò `admin`, `nhansu`, `ketoanluong`, `ketoanthanhtoan`, `truongbophan`, `pheduyet`, `xembaocao`. Nhân sự không mặc nhiên xem lương, người duyệt không mặc nhiên được thanh toán, quyền export không cấp thêm quyền đọc. Giữ quy tắc phân tách lập/duyệt theo baseline. Đối chiếu LU-D02 trước sửa quyền chốt/mở kỳ.

### P0 — Cấp phép
- `main/license/{protocol,policy,store,runtime,service,company,reset,reset-ipc,update-ipc}.js` (policy.json nếu phù hợp). Bảo toàn Product ID, appId, khóa ghim, machine binding, HAK4/HAKA4/.haksetup, cơ chế bảo vệ secret hiện hữu. Xác minh đường dẫn license thực tế, không suy từ tên file. Không copy private key hoặc license thật vào repo/log.
- TenCty, DiaChi, MST, SDT là trường khóa theo chuẩn; ánh xạ tên trường tiếng Việt trong DB; kiểm tra payload thực tế, optional theo policy. Không áp MaHS bắt buộc của Xuất hàng lên Lương. Không sửa hợp đồng hoặc báo cáo lịch sử vì đổi thông tin công ty. Journal activation/renewal và clock chống rollback theo policy; không reset clock khi restore.
- Recovery hiện tại (`reset.js`) dùng HAK4 mới và verifyResponse/openSetup. Pending riêng không chứng minh purpose/scope/account có chữ ký. Nghiệm thu LC-18–24, 39, 43–48; không dùng activation thông thường làm quyền reset, không tự bật protocol mới. Nếu thiếu issuer/verifier tương thích, báo BLOCKED; không merge/release khi gate bắt buộc thiếu.

### P0 — Migration, backup, restore
- `main/fullbackup.js`, `backup-crypt.js`, `restore.js`, `year-archive.js`, `storage-paths.js`, `sqlite-migrate.js`: kiểm tra backup mã hóa hiện hữu và compatibility, không tuyên bố mọi dữ liệu trên đĩa đã mã hóa. Snapshot SQLite nhất quán, chứng từ/metadata cùng điểm; manifest hash, owner binding, schema, kiểm tra archive traversal và staging. Restore không ghi đè auth/license/clock hiện hành, không tự gán MST. Giữ kỳ khóa và phụ lục liên quan, đối chiếu số lượng và tổng tiền theo kỳ/NV trước sau. Khôi phục lỗi từng pha, nguồn còn nguyên. Bảo vệ file bằng ACL; mã hóa bổ sung chỉ qua thiết kế tương thích được duyệt.

### P1 — Lifecycle và UX
- Launcher, mở/đổi/gỡ/đăng ký lại hồ sơ, tombstone, Lưu/Bỏ/Hủy bản nháp. Drain import, OCR, PDF, backup, lưu trữ năm và tác vụ tính lương; chặn lệnh mới, không kill giữa commit, đóng SQLite, revoke session rồi relaunch PID mới. Timeout giữ phiên cũ an toàn. Worker nhận context cố định.
- Giữ giao diện V10.4, định dạng, bộ lọc, mẫu Excel/PDF, ngôn ngữ và luồng thao tác. Hiển thị tên/MST hồ sơ đang mở; không rò PII ở launcher/log/ảnh test.

## 5. Bất biến nghiệp vụ và kiểm thử LU
Giữ `core/payroll/formula-*`, `core/payroll-close.js`, `period-guard.js`, `production-*`, `benefits-*`, `tax-config.js`, `payment-ledger.js`, `workflow-approval.js`, `hr.js`, `core/reporting/*`, `app-src/*` trừ thay đổi cần thiết để bảo vệ context/quyền. Đối chiếu bằng fixture tổng hợp cố định theo kỳ và nhân viên. So sánh giá trị chính xác theo quy tắc làm tròn hiện hành, checksum bản chốt, trạng thái duyệt, chứng từ và báo cáo. Không cập nhật luật thuế/bảo hiểm như một phần của migration; giữ cấu hình từng kỳ. Dữ liệu thật chỉ dùng ở môi trường được phép, không upload GitHub. 25 test LU trong checklist bổ sung cho 72 TC và 48 LC; không thay thế gate chung.

## 6. Thứ tự thực hiện và nghiệm thu
1. Xác minh main/PR #233, baseline và quyền; đọc đủ sáu chuẩn, lập manifest/matrix, chạy test trước sửa. Nếu PR chưa merge, phối hợp không ghi đè; không dùng CI main cũ cho candidate mới.
2. Context/registry/lock/journal; auth/read/write; license/clock; migration/backup; launcher/lifecycle; hồi quy nghiệp vụ. Nhóm nhỏ có negative test và fault injection, ghi checkpoint `HAK_PROGRESS.md`.
3. Chạy `npm run build:app`, `npm run lint`, `npm test`, `npm run test:e2e` và các script hiện có trong package; xác minh lệnh/môi trường trước chạy, thêm focused tests; full workflow `.github/workflows/luong-hak-v10-4-setup.yml` trên exact SHA. Không giảm suite để xanh.
4. E2E A→B→C→A qua Launcher, kiểm tra PID, role, DB, OCR, backup, draft, kỳ khóa, license riêng. Cài mới/cài đè/gỡ/cài lại trên Windows; production liền trước → candidate, xác minh license hợp lệ theo policy, tài khoản và dữ liệu còn nguyên. QA/test key tách production; không phát hành QA; scan artifact, BUILD_INFO/SHA256, kiểm tra khóa ghim, không có bypass.
5. G0–G4 phải PASS có bằng chứng; G5 chỉ theo quyền merge. P0/P1 chưa đạt hoặc recovery thiếu capability thì PARTIAL/BLOCKED. Không tự merge/tag/release/sign. Ghi lệnh, OS, fixture, expected/actual, SHA và log/artifact. N/A có lý do, không dùng DEFERRED để bỏ gate. Bàn giao manifest, conformance, progress, migration/rollback, user guide, changelog và tài liệu license.

## 7. Nguồn kiểm tra
- [Main code](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a/LuongHAK_Offline/main.js), [Protocol](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a/LuongHAK_Offline/main/license/protocol.js), [Permissions](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a/LuongHAK_Offline/core/permissions.js), [IPC Guard](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a/LuongHAK_Offline/main/ipc-guard.js), [Write Policy](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a/LuongHAK_Offline/main/write-policy.js), [Security review](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a/LuongHAK_Offline/docs/V10_1_SECURITY_REVIEW.md), [Recovery](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a/LuongHAK_Offline/main/license/reset.js), [Storage paths](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a/LuongHAK_Offline/main/storage-paths.js).
- [CI main](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46337955314), [PR #233](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/233), [CI PR](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46407403997), [Release](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/tag/v2.1.41).
- Chỉ khảo sát tĩnh và kết quả CI có sẵn; chưa chạy baseline độc lập, chưa nghiệm thu 145 tiêu chí, chưa sửa repo. Kiểm tra lại mọi thông số khi bắt đầu code.


## Cập nhật thực thi 02/12/2026
Đọc [Execution Master](../11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md), [O04](../11_ACCEPTANCE_EXECUTION/HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md), [Data Ownership](../11_ACCEPTANCE_EXECUTION/HAK_DATA_OWNERSHIP_STANDARD.md). O04 development/QA thực hiện ngay; wire/trust/cutover production review riêng, production OFF trước gate. Chủ động sửa code/schema/migration tương thích, scoped review, focused test, full CI checkpoint; chỉ chặn dependency thật. Giữ ID/expected checklist gốc. Giữ com.hakgroup.luongoffline, vn.hak.luong, Electron/node:sqlite và migration JSON legacy; bảy role admin/nhansu/ketoanluong/ketoanthanhtoan/truongbophan/pheduyet/xembaocao. LU-D02 payroll.close và LU-D06 quyền field/phòng ban không tự mở rộng. Giữ lương, thuế, BH, kỳ chốt, gross/net; Windows #115, KCS/CEO #101/#116; không tự bump để vượt gate.
