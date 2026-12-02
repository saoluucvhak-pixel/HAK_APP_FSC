# HAK Acceptance Matrix — FSC 3.9.0

Nguồn cố định: 203ea17ff50e43312d45e9d649f4e8a1c0915dd8. Baseline main: 47f3314699f0b133ddee3f78c93b21af2bf778e7. Checkpoint trước đợt này: 375e0cc5f29b1d62814019d5fc808259247375fc. Checkpoint CI xanh: 0e8778c23f3049951d5065be32d804e43a31cdaf, run 46795785671 (3 job kiểm thử thành công; release skipped). PR #123 là candidate tiếp theo. Không chuyển PASS hàng loạt; CI của 0bd8e29 đang chạy. Recovery phụ thuộc HAKR1 chưa phê duyệt.

| ID | Tiêu chí | Expected / phạm vi | Trạng thái | Bằng chứng hoặc blocker |
|---|---|---|---|---|
| TC-01 | 3 công ty, mở tuần tự | DB, auth, backup, audit, cache riêng | PARTIAL | Three-company Electron owner/UUID fixture added; CI pending; auth/backup/cache not fully tested. |
| TC-02 | HAKA4 A nạp B | Từ chối, license cũ nguyên vẹn | PARTIAL | `src/database-lease.js`, `src/store.js`, `src/datamove.js`: writer lease, canonical Windows/junction/alias path, reference-counted cutover handoff; `tests/database-lease.test.js` & `tests/database-lease-extended.test.js` pass on Windows (SIGKILL, corrupt lock, failed handoff, Store.close() error, concurrent cutover). |
| TC-03 | MST 13 số và 10-3 trùng | DUPLICATE_MST; input sai bị từ chối | PARTIAL | Registry guard + regression tests; CI chưa chạy. |
| TC-04 | License A hết hạn | A bị khóa nghiệp vụ, B/C bình thường | PARTIAL | Màn làm việc hiện mốc 30/15/7/3/1 ngày; giữ kiểm soát quyền ở tiến trình chính. Còn chứng minh gián đoạn và chuyển công ty trên Windows. |
| TC-05 | Lùi clock A rồi mở B; migration clock | Phát hiện theo policy, không reset mốc | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-06 | Gia hạn khác MST/product | Từ chối trước ghi | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-07 | Hủy/lỗi gia hạn | Giữ license và dữ liệu cũ | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-08 | Update/repair thông thường | Giữ ID/license nếu policy cho phép | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-09 | IPC/native gọi thẳng bằng entry/view | Default deny và audit | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-10 | Disable/xóa/hạ quyền admin cuối | LAST_ADMIN_PROTECTED | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-11 | Restore khác MST | Từ chối; DB không đổi | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-12 | Restore khác product | Từ chối; DB không đổi | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-13 | Crash từng pha migration | Resume/rollback nhất quán | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-14 | Crash từng pha renewal | Không mở trạng thái nửa commit | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-15 | Migration lặp lại | Không trùng hồ sơ/record | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-16 | Switch khi backup/OCR/import/sync | Drain/hủy an toàn, không lẫn context | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-17 | Form chưa lưu | Lưu/Bỏ/Hủy đúng lựa chọn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-18 | Rút ổ dữ liệu ngoài | Khóa ghi; không tạo DB trắng | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-19 | Hết dung lượng khi backup/move/restore | Giữ nguồn và backup tốt | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-20 | Path chồng lấn giữa hồ sơ | Từ chối; default backup cùng profile hợp lệ | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-21 | Traversal/junction/symlink/UNC/case | Chặn vượt phạm vi | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | Dữ liệu, auth, backup được giữ | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-23 | Đăng ký lại tombstone | Đúng identity, không reset auth | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-24 | Browser storage/temp/drafts | Không đọc nhầm hồ sơ | PARTIAL | Bản nháp desktop công ty dùng IPC và tệp riêng dưới hồ sơ cài đặt, gắn product/MST/databaseId/tài khoản. Electron Linux xác minh đổi công ty, phân quyền và bản nháp tạm. Còn cache và tệp tạm khác. |
| TC-25 | Google Sheets/OAuth | Không sync sai spreadsheet/context | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-26 | Excel template A/B | Mapping/default tách biệt nếu áp dụng | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-27 | Build NSIS -WX | Không lỗi/cảnh báo nếu dùng NSIS | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-28 | Silent install/argv/log | Không lộ credential, không bypass setup | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-29 | Regression nghiệp vụ | Baseline và test mới đạt; tổng số liệu khớp | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | Dữ liệu giữ, license theo policy | PARTIAL | CI bổ sung ca kiểm tra bộ cài FSC 3.9.0 chính thức và gỡ/cài lại QA có đối chiếu SQLite. Kết quả Windows của đợt này đang chờ. |
| TC-31 | Launcher chưa auth, entry thao tác license | Từ chối mutation | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-32 | Single và chuyển account mode | Step-up; không có đường bypass | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-33 | Reset mật khẩu A bằng recovery B | Từ chối; không đổi mode | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| TC-34 | Gói backup hỏng/traversal/schema mới | Từ chối trước swap | PARTIAL | Manifest V2 kiểm phạm vi, nguồn, version, kích thước, SHA-256 và đối chiếu schema SQLite staging. Hồi quy V1 và lỗi định danh đã chạy Linux. |
| TC-35 | DB cùng MST khác databaseId | Xác nhận admin trước thay thế | PARTIAL | `src/datamove.js` (`replaceDatabase`) + `src/congty-ds.js` (`thayDatabaseId`): 7-phase journaled physical SQLite replacement with atomic Registry sync when explicitly authorized; blocks silent UUID/MST change (`tests/physical-replace-and-recovery.test.js` PASS on Windows). Electron dialog E2E pending. |
| TC-36 | DB chưa rõ binding | Recovery, không tự gán MST | PARTIAL | `src/khosaoluu.js`: legacy SQLite marker check + standalone legacy JSON recovery (`classifyJsonRecovery`, `prepareLegacyJsonRecovery`, `commitRecovery`) requiring trustworthy provenance; blocks self-declared MST (`tests/physical-replace-and-recovery.test.js` PASS). |
| TC-37 | Move qua volume, crash giữa copy | Nguồn còn nguyên; registry nhất quán | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-38 | Hai tiến trình truy cập cùng DB | Chặn ghi đồng thời ngoài policy | PARTIAL | `src/database-lease.js` + `tests/database-lease.test.js` + `tests/database-lease-extended.test.js` PASS on Windows (2 processes same DB, 2 different DBs, SIGKILL, case/junction/hardlink aliases). |
| TC-39 | Registry hỏng hoặc lockout file lỗi | Recovery/fail closed, không reset âm thầm | PARTIAL | PR #122 bổ sung lockout bền; chưa nghiệm thu migration/fault toàn diện. |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | Từ chối hoặc sync theo mode, audit | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-41 | License optional rỗng/required thiếu | Optional mở khóa đúng; required kiểm tra policy | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-42 | Downgrade schema không hỗ trợ | Chặn ghi, hướng dẫn recovery | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-43 | Worker timeout khi switch | Không ép thoát/không báo thành công | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-44 | Quản trị bản cài không có admin hồ sơ | Không truy cập nghiệp vụ công ty | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-45 | Khác MST đối tác trên phiếu cân | Nhập hợp lệ trong context; không nhầm owner binding | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | Không ghi đè trạng thái bảo mật | PARTIAL | Manifest V2 đánh dấu phạm vi nghiệp vụ; khôi phục vẫn qua Store và không nhập tệp xác thực. Chưa nghiệm thu thay thế SQLite vật lý. |
| TC-47 | License hết hạn giữa phiên | Dừng ghi mới và đóng giao dịch an toàn | PARTIAL | Đồng hồ giả lập kiểm mốc, hết hạn đúng giây và không tự mở lại khi lùi giờ. IPC chờ chuyển dữ liệu kiểm tra lại phiên và giấy phép. |
| TC-48 | Fault injection registry commit, audit fail | Không mất dữ liệu; journal phục hồi | PARTIAL | Backup journal & company journal SIGKILL + `replaceDatabase` 7-phase fault injection (before/after journal, stage ENOSPC, snapshot EIO, between renames, after-registry, postcheck, SIGKILL, idempotent `recoverInterrupted`) PASS on Windows (`tests/physical-replace-and-recovery.test.js`). Physical power-loss not certified. |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | Đặt mật khẩu mới không cần mật khẩu cũ; đăng nhập lại, dữ liệu giữ nguyên | PARTIAL | HAKR1 Ed25519 module + LocalAccount reset test, unit suite xanh run 46812677441; IPC/CapPhep chưa tích hợp. |
| TC-50 | Quên mật khẩu quản trị bản cài | Recovery đúng phạm vi; không cấp quyền nghiệp vụ công ty | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | Từ chối, không thay đổi auth | PARTIAL | HAKR1 scope/product/install/company/database/account mismatch tests; unit suite xanh run 46812677441; IPC chưa tích hợp. |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | Từ chối; mỗi yêu cầu chỉ dùng một lần | PARTIAL | HAKR1 expiry/signature/replay tests; unit suite xanh run 46812677441; IPC chưa tích hợp. |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | Phục hồi nhất quán; không mất tài khoản hoặc tái sử dụng phản hồi đã commit | PARTIAL | HAKR1 cancel/supersede/failed write tests; unit suite xanh run 46812677441; crash thực tế khi reset chưa kiểm thử. |
| TC-54 | Reset khi lockout hoặc license hết hạn | Reset hợp lệ; không bỏ qua kiểm tra license khi mở nghiệp vụ | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| TC-55 | Reset thành công, phiên cũ và tài khoản khác | Thu hồi phiên đích; không đổi thông tin tài khoản khác | PARTIAL | LocalAccount reset test preserves other account file, requires login again; unit suite xanh run 46812677441; session IPC chưa nghiệm thu. |
| TC-56 | E2E app và CapPhep chính thức | Xác minh tương thích recovery; không có mật khẩu chung hoặc bypass | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | Không ghi/migrate; lỗi phân biệt; không tạo DB trắng | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | Khôi phục nhất quán; giữ dữ liệu nguồn và pending hợp lệ | PARTIAL | Sáu điểm SIGKILL ở tầng journal đã qua Electron/Linux. Tiến trình phục hồi giữ nguyên SQLite, giấy phép công ty khác và file yêu cầu chờ. Còn kiểm thử dừng ứng dụng trong thao tác đăng ký thực tế. |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | Không ghi đè; giữ nguồn; xác minh bản sao trước commit | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | Chỉ một giao dịch hợp lệ; không commit vào context khác | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | Default deny; không rò dữ liệu hoặc mutation | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | Tuần tự; chỉ tail hiện tại xóa busy; thử lại và đổi công ty được | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-63 | Crash trong migration account và lockout | Không clone credential; không tự reset; replay an toàn | PARTIAL | PR #122 bổ sung lockout bền; chưa nghiệm thu migration/fault toàn diện. |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | Cùng khóa hoặc từ chối; check-only không mutate | PARTIAL | `src/installer-preflight.js` (`acquireSetupLock`, `assertNoSetupRunning`, `assertIdle`), `src/main.js` (`ARG_ACTIVATE_INSTALL` holds continuous Setup lock + DB lease), `build/installer.nsh`. `tests/database-lease-extended.test.js` & `tests/installer-preflight.test.js` PASS on Windows. Live NSIS Setup E2E pending. |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | PID/context mới; dữ liệu, token, draft, backup, quyền độc lập | PARTIAL | `e2e-congty-giayphep` trên Electron/Linux kiểm tra A→B→C→A, UUID, quyền admin/entry/view, bản nháp và bản sao lưu. Còn kiểm thử token và callback trong lúc chuyển phiên. |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | Dữ liệu, nghiệp vụ, license, account, cấu hình được bảo toàn | PARTIAL | Đã ghim bản FSC production v3.9.0 tại 47f3314 và SHA-256 bộ cài. Windows CI tách kiểm tra bộ cài thật khỏi nâng cấp dữ liệu bằng QA cùng nguồn; chờ kết quả và giấy phép production hợp lệ. |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | Từ chối; kiểm tra cả hai quyền theo ma trận | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | Fail closed; không đọc ghi ngoài phạm vi; giữ bằng chứng | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | Không PASS; tái chạy đúng SHA, báo cáo đủ bằng chứng | PARTIAL | Run 46812677441 xanh tại b0bc9d42aef06e542e514ee75364a9172e827cfd; release skipped; cần CI SHA cuối. |
| TC-70 | Build QA và production | QA không thể phát hành; kiểm tra khóa ghim và không có bypass | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | Không tự coi lần đầu; recovery theo policy, nêu giới hạn offline | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | Kết quả, số liệu, template, quy tắc kỳ và định dạng được bảo toàn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-03 | Sai product/machine/request: không kích hoạt | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-04 | Product ngoài danh mục: không ký | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-08 | Đổi tên cùng MST giữ lịch sử | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-10 | Báo cáo ngày thiếu trường bắt buộc: từ chối | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-11 | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-12 | Google Sheets URL sai origin/path/gid: từ chối | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-13 | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-15 | Hủy/lỗi update giữ license cũ | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-16 | Upgrade thông thường theo policy giữ license | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-17 | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-18 | Reset admin công ty thành công, không đổi license | Theo checklist nguồn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| LC-19 | Reset admin bản cài không mở dữ liệu công ty | Theo checklist nguồn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| LC-20 | Reset sai scope/MST/account/product/binding/request: từ chối | Theo checklist nguồn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| LC-21 | Recovery hết hạn, giả mạo, phát lại: từ chối | Theo checklist nguồn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| LC-22 | Crash/hủy reset: trạng thái nhất quán | Theo checklist nguồn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| LC-23 | Reset khi lockout/hết hạn: không bypass license | Theo checklist nguồn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| LC-24 | Reset thu hồi session đích, giữ tài khoản khác | Theo checklist nguồn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| LC-25 | Tự khóa, khóa tay, reload: cần xác thực lại | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-27 | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-28 | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-29 | Không sinh key mới âm thầm khi mất browser storage | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-30 | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-33 | Log/export không lộ private material hoặc token; CSV an toàn | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-35 | Hết hạn một công ty không ảnh hưởng công ty khác | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-36 | Clock rollback/restore không hạ mốc đã xác minh | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | Theo checklist nguồn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-43 | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; không cấp quyền reset | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-45 | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume — Chỉ request đúng còn hiệu lực; không replay | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-47 | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capability không hỗ trợ bị chặn | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy; không giả vờ chống snapshot toàn máy tuyệt đối | Theo checklist nguồn | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-01 | Cách ly hồ sơ A/B/C | Tạo dữ liệu riêng, chuyển A→B→C→A; không lẫn rừng, tài khoản hoặc file. | PARTIAL | Distinct owners and UUIDs through Electron A-B-C-A fixture; execution pending. |
| FSC-02 | Cách ly nguồn Google | Hai công ty có bảng tính và token riêng; callback cũ không ghi chéo. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-03 | Chủ rừng và định danh | Đối chiếu số bản ghi, CCCD/MST đối tác và liên kết trước/sau; không ép MST chủ DB. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-04 | Lô rừng | Diện tích, mã lô và liên kết chủ rừng giữ nguyên. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-05 | Quan hệ bảng mẹ-con | Không mất khóa liên kết hoặc sinh bản ghi mồ côi. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-06 | Hợp đồng khai thác | Số, ngày, đối tượng, nội dung và đơn giá giữ nguyên. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-07 | Nhân công | Danh sách, chấm công và số liệu giữ nguyên. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-08 | Phương tiện | Biển số, loại xe và liên kết giữ nguyên. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-09 | Phiếu cân Excel | Đọc đúng ngày, khối lượng và biển số theo fixture baseline. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-10 | Nhập phiếu lặp | Không nhân đôi; xử lý theo quy tắc hiện hành. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-11 | Phân bổ phiếu cân | Tổng phân bổ khớp nguồn theo quy tắc hiện hành. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-12 | Phân bổ nhiều lô | Không vượt khối lượng nguồn; đối chiếu trường hợp biên. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-13 | Đơn giá | Đơn giá và thời điểm hiệu lực không đổi. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-14 | Tiền công | So tổng tiền công và chi tiết từng đối tượng. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-15 | Chi phí vận chuyển | So chi tiết theo xe, tuyến và khối lượng. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-16 | Định mức | Bảo toàn cấu hình và kết quả tính theo fixture. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-17 | Chất lượng nguyên liệu | Đối chiếu dữ liệu chất lượng theo nguồn. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-18 | Checklist FSC | Trạng thái và điều kiện hồ sơ không bị thay đổi. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-19 | Truy xuất nguồn gốc | Đi từ phiếu cân về lô/chủ rừng đúng liên kết. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-20 | Hồ sơ giấy tờ | Tệp đính kèm và hash khớp, không ghi chéo công ty. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-21 | Bản nháp | Giữ đúng nhãn và điều kiện xuất chính thức. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-22 | Hồ sơ đã chốt | Không sửa ngầm số liệu hoặc biểu mẫu lịch sử. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-23 | BM-01–BM-10 | So dữ liệu và bố cục từng biểu mẫu thực tế. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-24 | BM-11–BM-20 | So dữ liệu và bố cục từng biểu mẫu, gồm BM-20 giao khoán. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-25 | Xuất ZIP biểu mẫu | Đúng danh mục file và điều kiện xuất; không thiếu hoặc trùng. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-26 | In và xuất tài liệu | Readback và kiểm tra trang, số liệu, chữ ký; theo định dạng hiện hữu. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-27 | Đồng bộ hợp đồng | Chỉ đồng bộ nguồn đúng hợp đồng; lỗi mạng không ghi đè. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-28 | Backup/restore hồ sơ | Khôi phục đúng DB và tài liệu; đối chiếu hash và tổng. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-29 | Migration legacy HTML/SQLite | Giữ nguồn, idempotent, không mất dữ liệu. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| FSC-30 | Đối chiếu tổng thể | Snapshot trước/sau nâng cấp bằng fixture đại diện, mọi sai lệch phải giải trình. | PARTIAL | SQLite binding/preflight added; integration and CI pending. |
| RC-01 | Request hợp lệ | Parse thành công | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-02 | Response hợp lệ | Xác minh thành công | PARTIAL | QA ký và xác minh Ed25519 qua adapter thử. Còn đối chiếu encoding và test vectors liên ứng dụng của O04. |
| RC-03 | Sai chữ ký | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-04 | Sai khóa ghim | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-05 | Sai signature domain | Từ chối | PARTIAL | QA từ chối chữ ký trên domain yêu cầu khi xác minh response. Còn xác nhận domain của codec chung O04. |
| RC-06 | Sửa purpose | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-07 | Sửa scope | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-08 | Sửa request ID | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-09 | Encoding không hợp lệ | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-10 | Payload vượt giới hạn | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-11 | Sai Product ID | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-12 | Sai Machine binding | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-13 | Sai Installation ID | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-14 | Sai Company ID | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-15 | Sai MST | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-16 | Sai Account ID | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-17 | COMPANY_ADMIN dùng cho INSTALL_ADMIN | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-19 | Response app A dùng cho app B | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-20 | HAKA4 thông thường dùng để reset | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-21 | Request hết hạn | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-22 | Response hết hạn | Từ chối | PARTIAL | QA từ chối response ngoài 15 phút và dung sai 60 giây. Còn nghiệm thu với codec chung O04. |
| RC-23 | Response phát lại | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-24 | Request cũ sau khi tạo request mới | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-25 | Hai lần submit đồng thời | Chỉ một giao dịch hợp lệ | PARTIAL | QA gửi hai reset đồng thời, một grant được dùng và credential đích đổi một lần. Còn tích hợp IPC. |
| RC-26 | Lùi đồng hồ | Xử lý theo clock policy | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-27 | Mất file clock | Không bypass | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-28 | Khởi động lại trong phiên recovery | Không tự gia hạn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-29 | Hủy recovery | Không cấp quyền | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-30 | Response cho tài khoản đã xóa | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-31 | Reset admin hợp lệ | Mật khẩu mới hoạt động | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-32 | Mật khẩu cũ sau reset | Không còn hoạt động | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-33 | Mật khẩu mới không hợp lệ | Không commit | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-34 | Xác nhận mật khẩu không khớp | Không commit | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-35 | Crash trước commit | Credential cũ được bảo toàn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-36 | Crash sau commit | Không replay; credential mới giữ nguyên | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-37 | Lỗi ghi journal | Không mutation không kiểm soát | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-38 | Hết dung lượng | Rollback an toàn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-39 | Journal hỏng | Fail closed | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-40 | Reset tài khoản A | Tài khoản B không đổi | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-41 | Verify thành công nhưng chưa đổi mật khẩu | Không vào nghiệp vụ | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-42 | Gọi IPC trực tiếp | Trusted authorization | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-43 | Renderer tự khai admin | Từ chối | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-44 | Reset khi license hết hạn | Không gia hạn hoặc bypass | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-45 | Reset khi lockout | Chỉ xóa lockout đích sau commit | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-46 | Reset thành công | Thu hồi phiên cũ của tài khoản đích | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-47 | Reset Install Admin | Không mở nghiệp vụ công ty | PARTIAL | QA đặt lại LocalAccount Install Admin và giữ nguyên tệp tài khoản ngoài scope; chưa tích hợp UI/Windows hoặc issuer chính thức. |
| RC-48 | Reset không đổi account mode | Mode được bảo toàn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-49 | So sánh license trước/sau | Không thay đổi | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau | Không sai lệch | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-51 | Product chưa đăng ký | Từ chối ký | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-52 | Chưa xác minh quyền yêu cầu | Không phát hành | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-53 | Vault chưa xác thực lại | Không phát hành | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-54 | Lỗi ghi sổ phát hành | Không báo thành công | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-55 | Golden fixture HAK V4 | Vẫn tương thích | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-56 | Issuer mới, verifier chưa hỗ trợ | Capability bị chặn | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-57 | E2E License Center ↔ app | Đạt bằng khóa test | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-58 | Production artifact | Không bypass hoặc khóa test | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-59 | Nâng cấp từ bản production trước | Credential/license/dữ liệu giữ nguyên | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | Bằng chứng đúng SHA | BLOCKED | Chưa có đặc tả và phê duyệt HAKR1; không triển khai production. |


## P0 manual backup integrity — parent 47ed42a55b211061615a86188efc9a95ec256008
Added per-file versioned .hakmanifest for bound full manual JSON/SQLite backups (MST, product, databaseId, schema/app version, UTC, size, SHA-256); verify on backup inspection and SQLite staging. Always derive successful paired JSON from SQLite snapshot; second-drive copy checks SHA-256. Added 2 regression tests. Unbound legacy backup compatibility preserved; manifest absence is not proof of origin. Limitations: automatic/pre-migration backup manifests, external import sidecar preservation, trusted JSON restore authorization, same-MST different-UUID confirmation, recovery, fault/E2E/Windows upgrade remain incomplete. Hash is not authentication. No tests executed at candidate; CI pending. No key/protocol/version/business change.


## P0 automatic backup and imported manifest
Parent `d506da76fa028e7aea8fe8888827f9c43ecc6c4b`. Automatic bound SQLite backups now generate/verify manifest, preserve old pair during replacement, check same binding before overwriting and verify secondary drive hashes. Imported SQLite preserves verified source sidecar with renamed file entry; pruning/deletion removes corresponding sidecar. Added one regression test. Pair publication fail-closed on mismatch, not a fully journaled crash-recovery protocol; interrupted pair may need manual recovery. No manifest for old unbound or pre-migration backups yet. Trusted JSON restore, admin UUID replacement and exact-head CI remain incomplete. No PASS claimed.


## CI regression checkpoint
Run #46657369010, HEAD `b6b531a38adab891f172f2a08fcc980acfc63f9d`: Windows 1067/1080 pass, 10 fail, 3 skip; Linux 1069/1080 pass, 10 fail, 1 skip. Quality and production audit pass; installer/E2E skipped. Identical failures: 6 backup/relocation sidecar tests, 2 path diagnostics, 1 CHANGELOG, 1 protected single conversion expectation. Fix empty sidecars on owned backup/staging only; preserve security policy; test asserts same credentials plus persisted throttle. Existing corruption diagnostic restored before path check, still rejects unsafe paths. Candidate not yet tested. New backup manifest/fault tests passed at parent where observed, no full acceptance PASS. Journal crash replay, admin restore and production upgrade pending.


## P0 backup journal candidate — separate stacked branch
Base `0b9eea74ac0ab81366d399312ab3451ec4ce39b8`; CI #46664547051 queued at verification. Add write-ahead per-destination journal, fsync files (directory fsync on non-Windows), hash-verified old pair, idempotent replay on automatic backup/copy, block restore/delete/prune with unresolved journal. Five pure filesystem tests for simulated crash at journal/manifest/payload, malformed journal, unexpected bytes. No test run yet at this head. Limitations: Windows actual power loss and concurrent processes not certified; pre-migration/JSON admin recovery and A-B-C-A remain pending. No key/protocol/version/business change.


## Local evidence — backup journal fault tests
Linux Node v22.16.0, source HEAD `9b233748b005de1fa6a42bb158ef850298c6d65f`, verified Git blob src/backup-manifest.js `5668831df776736f2875b37aa8b927dfa0644595`, original test blob `bb03c95e48c700d62fbed2b6579d120bd240daf5`. `node --test tests/backup-journal.test.js`: original 5/5 PASS (218 ms); expanded suite 7/7 PASS (331 ms), zero failures/skips. Added real filesystem directory rename/unavailable with injected EIO, reconnect, missing rollback copy then retry. This is temporary test payload, not physical unplug or Windows power loss. Full repo clone blocked by DNS, no SQLite/Electron/full upgrade certification. No release. Admin restore and legacy recovery still pending.


## P0 restore step-up and migration snapshot candidate
Parent `856ed5a6ee3050f21ece82d9eff2bee91dceb04f`. Added owner account step-up primitive and member admin reauthentication scoped to current session/company/store for restore/import/delete IPC. Existing protected single step-up preserved. Bound snapshots before migration and other Store snapshots get SHA-256 manifest and journal publication; check source/stage hash and SQLite integrity, close database on constructor failure, verify deduplicated bound snapshot. Added 2 tests. Not yet executed on exact HEAD. Different UUID and ambiguous legacy restore still blocked; trusted JSON source binding and partial restore lineage remain pending. CI #46664547051 in progress; Windows upgrade and physical failure not certified. No key/protocol/version/business changes.


## P0 restore source validation candidate
Parent `cab7f07bac5b2c050fd1f5f91d882cba7a85b607`: reject nonempty WAL, nonregular backup files, and mismatched SQLite binding in partial restore; verify bound JSON manifest and scope exact JSON hash to main-process current store/account/session, consume once before import. Two new tests; no execution at candidate HEAD yet. Legacy bound restore without matching manifest and transformed UI JSON are deliberately blocked pending verified legacy and UI compatibility workflow. JSON manifest is integrity metadata, not cryptographic provenance. Physical drive, A-B-C-A and production upgrade pending. CI parent still running. No release.


## CI #46664547051 — regression checkpoint
Exact HEAD `0b9eea74ac0ab81366d399312ab3451ec4ce39b8`: Windows 1077 pass/0 fail/3 skip; Linux 1079 pass/0 fail/1 skip. Quality and Linux upgrade/PDF passed. E2E 155 suites, one failed suite, two failed checks. Wrong-MST diagnostic and same-MST different UUID expectation corrected in `0b61f887275fbfedfc2df90e8de61f98ea39c9b8`; CI #46683272973 pending. Stacked candidate incorporates that checkpoint, no release.


## Restore staging identity and three-company module test
Parent `212abcde2aa8b86b87d25a52d23482d9a7f6d36b`: fix undefined DM reference in restore source guard; recheck SQLite binding on staged bytes and JSON hash/identity on actual read; add A-B-C-A Store reopen and cross-company partial restore test. Module test only, not full Electron session isolation. Tests not yet executed. CI #46683272973 running on PR122; PR123 no run observed. Legacy and UUID replacement remain blocked; no release.


## CI coverage and recovery classification
Parent `7b3b91478584cc9326f1bbf93b2a18a54a6cde7f`: enable full existing workflow for stacked PR base and exact backup-journal branch push; release condition unchanged (tag or explicit release dispatch only). Existing production predecessor v3.8.0 installer SHA pin remains unchanged. Add recovery classification and seven assertions: same UUID, independent same MST, legacy marker, ambiguous legacy, foreign MST/product, unverified target. Classification does not grant restore authorization or modify registry; legacy/UUID replacement remain blocked until explicit authenticated recovery is implemented. No new test results yet; full Electron A-B-C-A pending. Prior local journal test claims not independently verified; require CI evidence. No release.


## CI #46690903739 — corrective checkpoint
Exact HEAD `5f25e3bfab4df73c2d6175be71974f588fc463fc` failed quality and unit tests. Windows 765 tests, 731 pass/33 fail/1 skip; Linux logs identify same Store syntax error. Root cause: malformed regex replacement in snapshotFile duplicated a large suffix of store.js and omitted declarations. Reconstruct Store from verified PR122 checkpoint `0b61f887275fbfedfc2df90e8de61f98ea39c9b8`, retain only intended constructor/snapshot changes, restore regex and binding/schema declarations; reject pending journal in dedup. No tests disabled. E2E, installer and predecessor upgrade skipped for PR123. PR122 E2E, installer smoke and relocation passed, predecessor 3.8.0 step running at observation. New head requires full CI; legacy and UUID replacement still blocked. No release.


## CI #46694610738 — restore guard order
Exact tested SHA `f291ad533b6aa9230ab3b86df05a57793a615f15`: quality PASS; Windows 1093 tests (1089 pass, 1 fail, 3 skip), Linux 1093 (1091 pass, 1 fail, 1 skip). Same failure: live DB rejected by WAL guard before expected active-file diagnostic. Fix active database identity check before inspection, including hard-link alias, retain WAL rejection and original assertions. Add alias regression. Existing A-B-C-A module, recovery classification and journal tests passed in this run; no full Electron A-B-C-A evidence. PR122 CI #46683272973 all non-release jobs passed, including official 3.8.0 installer check and QA predecessor data upgrade (not equivalent to live licensed production migration). PR123 E2E/installer skipped; new head pending CI. Legacy/UUID override remains blocked. No release.


## Exceptional recovery candidate
Parent `2b4fae643cbf9fdd5d4494d6097d79e9775d70a7`: add one-shot staged SQLite business-data recovery for legacy original MST marker with consistent company rows, or same-MST different UUID with verified manifest. Native warning shows source/target UUID and SHA, cancel default; fresh admin authentication and session/registry checks before commit. Target UUID remains unchanged: NOT physical database replacement. Unverified legacy, foreign identities, external exceptional import and legacy JSON remain blocked. Legacy provenance is operator attestation, not signature. Add injected write rollback/one-shot/UUID preservation test; not executed yet. Full Electron A-B-C-A and 210-criteria acceptance pending. No release.


## External exceptional SQLite and Electron isolation candidate
Parent `f3020daac1b89ff2e816e869afba500dacb019b5`: external SQLite pick now permits eligible exceptional sources only into the backup repository after staged digest/identity checks; actual restore still requires native confirmation and fresh admin authentication. No automatic data write. Legacy JSON remains blocked. Add real Electron third-company setup and A-B-C-A launches with distinct owner fixtures and UUID checks; role/token/draft isolation and native dialog cancel/approve tests still pending. New tests not executed. Matrix remains PARTIAL/BLOCKED; no release.


## Native recovery cancellation E2E candidate
Parent `5f73d90c195d01ff8584bd0bf6d08e365b29d72b`: add external legacy fixture with original MST marker, actual Electron restorePick and restore IPC, real admin credential window, intercept only native dialog response to simulate Cancel. Assert default/cancel index, MST/UUID/SHA text, unchanged owners and UUID. Approval/wrong-password and different roles remain untested in Electron. Matrix inventory: 210 criteria; TC 63 PARTIAL/9 BLOCKED; LC 40 PARTIAL/8 BLOCKED; FSC 30 PARTIAL; RC 60 BLOCKED. No PASS promoted. CI pending.


## Recovery approval and negative authentication E2E
Parent `7bed75cca9b84f5666fd99408ffdf6e400879cda`: subscribe to admin window before IPC and before first credential submission to avoid missing second prompt; add second-prompt cancel, incorrect password and correct password cases with unchanged owner list on denial and UUID preserved on success. Revalidate registry binding after asynchronous confirmation/authentication. OS dialog response simulated, actual Electron IPC and credential windows. No new PASS; tests pending CI. Session-switch, role/token/draft/backup isolation, legacy JSON and physical UUID replacement remain outstanding. Previous CI runs canceled are not evidence. No release.


## Recovery session and backup isolation checkpoint
Parent `eb6518b80172bd6061855cff5a16cc553a1f4d8a`: block company switching while admin prompt is active, recheck full session state before exceptional commit; bind verified JSON to actual manifest identity, target UUID and 120-second expiry. Add Electron concurrent switch denial and A-B-C-A auto backup list/foreign backup verify IPC assertions. New tests not executed. This is switch prevention, not a forced session-change fault injection. Account/role/token/draft isolation, legacy JSON provenance and physical UUID replacement remain outstanding. CI #46776273487 quality passed, other jobs running at observation; no new PASS promoted. No release.


## Legacy JSON counterpart and scoped member E2E
Parent `c9b541301f76192a35553e19ab5d32df7cb613ac`: permit manifest-less JSON only if complete serialized payload matches a same-UUID SQLite sibling with verified manifest; no trust in company rows alone. Existing verified JSON one-shot/session expiry and admin gate retained. Exact serialization deliberately conservative; standalone legacy JSON and different UUID JSON remain blocked. Add unit fixture and real Electron A-B-C-A member registry/role/owner-only denial assertions. Token/draft isolation, physical replacement journal and fault injection still pending. No tests executed for this commit; no new acceptance PASS. No release.
