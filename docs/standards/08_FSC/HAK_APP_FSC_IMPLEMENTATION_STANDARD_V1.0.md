# HAK_APP_FSC — IMPLEMENTATION STANDARD V1.0

Trạng thái: đề xuất triển khai; áp dụng Group V3.3 / License V1.1 / Development V1.0. Recovery V1.0 DRAFT không phải wire protocol chính thức.

## 1. Baseline và định danh

Khảo sát 01/12/2026. [main 9b3995e6](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/commit/9b3995e6568ac12c8439c236d3429503b23facb8); package 3.9.0; release 3.8.0; [CI 46630764114](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/46630764114) in_progress tại thời điểm khảo sát; chưa xác minh CI main đúng SHA. PR: 120. Phiên bản đích 3.10.0 đề xuất, chưa phê duyệt. Chưa chạy test độc lập. [PR #120](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/120), HEAD `ab72ead6e2a779a9bc88426edb288f496ccd1fe5`; xác minh lại trước khi triển khai.

| Thuộc tính | Giá trị |
|---|---|
| Ứng dụng | Hồ sơ khai thác FSC |
| Product ID | `com.hakgroup.hakqn` |
| App ID | `vn.hakgroup.hakqn.hosokhaithac` |
| Electron | ^45.3.2 |
| Lưu trữ | SQLite (better-sqlite3) |

Giữ nguyên định danh, khóa ghim, HAK4/HAKA4/.haksetup, cấu hình, dữ liệu và nghiệp vụ. Không ép đổi engine.

## 2. Module kế thừa
- [`src/store.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/store.js)
- [`src/congty-ds.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/congty-ds.js)
- [`src/company-account.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/company-account.js)
- [`src/company-users.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/company-users.js)
- [`src/company-journal.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/company-journal.js)
- [`src/license-clock.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/license-clock.js)
- [`src/local-account.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/local-account.js)
- [`src/account-permissions.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/account-permissions.js)
- [`src/giayphep.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/giayphep.js)
- [`src/main.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/main.js)
- [`src/google-auth.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/google-auth.js)
- [`src/backup.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/backup.js)
- [`src/khosaoluu.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/khosaoluu.js)
- [`src/phanbophieu.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/phanbophieu.js)
- [`src/nhatkytruyxuat.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/nhatkytruyxuat.js)
- [`src/bannhap.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/bannhap.js)
- [`src/bieumau.js`](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/bieumau.js)

## 3. Gap và bằng chứng khảo sát
| Ưu tiên | Yêu cầu | Nguồn |
|---|---|---|
| P0 | Recovery hiện dùng CP.phienMoi V4; chưa có purpose/account binding đã ký; giữ RC BLOCKED cho tới khi giao thức chính thức được duyệt. | [src/giayphep.js:155–170; src/main.js:583–608](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/giayphep.js) |
| P0 | Có Install Admin nội bộ; tách credential và scope recovery; không cấp quyền nghiệp vụ khi phục hồi bản cài. | [src/main.js:93–105, 433–445](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/main.js) |
| P0 | Registry v1 đã có chống MST trùng và chồng lấn; bổ sung databaseId, schema, LKG, canonical paths và journal các thao tác còn thiếu; giữ migration tài khoản chỉ cho MST đã xác minh. | [src/congty-ds.js:46, 93–126; src/company-account.js:18–32](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/congty-ds.js) |
| P0 | Kiểm tra last-admin, lockout bền, session/step-up từng IPC và khóa ghi khi license hết hạn; chưa kết luận các cơ chế này thiếu hay đạt hoàn toàn. | [src/company-users.js; src/account-permissions.js; src/main.js](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/company-users.js) |
| P0 | Journal hiện có snapshot và checksum; kiểm tra crash thật, replay, license renewal, move, restore; không coi checksum là xác thực chống sửa chủ động. | [src/company-journal.js:30–62](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/company-journal.js) |
| P0 | PR #120 so app.asar QA/production, báo 1056 pass/1 lỗi do xlsx thay thế; chạy lại với dependency đúng, CI Windows và upgrade từ bộ cài 3.8.0. | PR #120; CI 46630764114 |
| P1 | Đối chiếu Google OAuth, cache, phiếu cân và phân bổ theo hợp đồng; drain tác vụ nền và bản nháp khi đổi công ty. | [src/google-auth.js; src/main.js:23; src/phanbophieu.js](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/9b3995e6568ac12c8439c236d3429503b23facb8/src/google-auth.js) |

## 4. Hợp đồng kiến trúc

- Launcher chọn hồ sơ trước khi mở dữ liệu; CompanyContext bất biến từ trusted main, registry schema/version, canonical MST đầy đủ 10/10-3, UUID databaseId, tombstone, LKG; không tự gắn dữ liệu cũ vào MST khác.
- Mỗi hồ sơ độc lập DB, tài khoản, giấy phép, cache, token, file tạm, tài liệu và backup; canonical paths và khóa liên tiến trình; không tin role/context do renderer khai. MST đối tác không phải MST chủ DB.
- Default-deny mọi IPC/menu/helper; kiểm session, license, quyền và scope; step-up theo quyền, Install Admin độc lập, bảo vệ admin cuối, lockout bền, scrypt có thông số/version và migration giữ hash cũ. Không tự thay vai trò nghiệp vụ.
- Cấp phép giữ V4 và public key; xác minh policy trường khóa từ mã nguồn và chuẩn gốc, không tự bổ sung trường ngoài product; clock chung, warning 30/15/7/3/1; không mở rộng quyền khi hết hạn.
- Recovery: khảo sát thiết kế `purpose/id/createdAt/scope`, chỉ prototype bằng khóa test sau khi có thiết kế; chưa phê duyệt wire/key/TTL thì BLOCKED; không dùng HAKA4 kích hoạt làm quyền reset mới; có migration an toàn cho luồng cũ, không tự phá đường khôi phục duy nhất.
- Backup có manifest Product/MST/databaseId/schema, kiểm SHA-256 và dữ liệu, staging/snapshot, rollback, journal bền trước mutation; giữ account/license/clock. Không coi hash là chữ ký.
- Task registry, Lưu/Bỏ/Hủy, drain/flush, thu hồi phiên, relaunch qua Launcher, callback cũ không ghi chéo. Kiểm thử A→B→C→A thật.

## 5. Bất biến nghiệp vụ

Mỗi tiêu chí FSC-01–FSC-30 trong checklist là yêu cầu hồi quy; giữ công thức, kết quả, biểu mẫu, dữ liệu lịch sử. Dùng golden fixture trước/sau, so từng bản ghi, liên kết, tổng và tài liệu. Không sửa nghiệp vụ chỉ để đạt chuẩn kiến trúc.

## 6. Triển khai và gate

G0 baseline và quyền; G1 security/unit/integration/fault; G2 E2E thật; G3 Windows cài mới/cài đè từ production liền trước, bảo toàn license/account/dữ liệu, QA tách production; G4 CI đúng SHA; G5 merge khi được phép. Không đánh dấu PASS từ việc có module hoặc test mock. RC là dự thảo, chỉ bắt buộc theo đặc tả được duyệt; các TC/LC bắt buộc vẫn không được bỏ qua. Nếu còn xung đột recovery thì PARTIAL/BLOCKED.

Không commit/push/PR/merge/tag/release/sign khi chưa có quyền tương ứng. Phiên bản đích chỉ là đề xuất.

## 7. Riêng FSC

Kế thừa PR #120 nếu còn mở; nếu đã merge, lấy main mới. Không phát hành 3.9.0 chỉ dựa vào CI QA. Hoàn thiện phần đang làm trước khi đề xuất 3.10.0. Giữ BM-01–BM-20, quy tắc bản nháp/chính thức, hợp đồng, chủ rừng, phân bổ phiếu cân, Google OAuth. HTML standalone phải ghi rõ giới hạn trusted layer, không cấp quyền desktop giả.


## Cập nhật thực thi 02/12/2026 (đọc trước chỉ đạo lịch sử)
Áp dụng [Execution Master hợp nhất](../11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md), [O04](../11_ACCEPTANCE_EXECUTION/HAK_O04_RECOVERY_IMPLEMENTATION_DIRECTIVE.md) và [Data Ownership](../11_ACCEPTANCE_EXECUTION/HAK_DATA_OWNERSHIP_STANDARD.md). O04 development/QA thực hiện ngay; wire/trust/cutover production review riêng, production OFF trước gate. Chủ động sửa code/schema/migration tương thích, scoped review, focused test, full CI checkpoint; chỉ chặn dependency thực sự. Giữ nguyên ID/expected checklist gốc và nghiệp vụ. Giữ BM-01–20, chủ/lô rừng, hợp đồng, phiếu cân, phân bổ, truy xuất, Google OAuth; SQLite và binding kho riêng theo kiến trúc.
