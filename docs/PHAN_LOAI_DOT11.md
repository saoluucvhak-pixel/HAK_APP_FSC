# Phân loại 114 PARTIAL + 10 BLOCKED — đợt 11 (FSC 3.9.1)

Nguồn: HAK_ACCEPTANCE_MATRIX.md (124 hàng chưa PASS: 54 TC, 29 LC, 29 FSC, 12 RC). Ngày 08/12/2026. Nhánh `chatgpt/fsc-v33-backup-journal` (PR #123).

**Không hàng nào được tự nâng PASS trong tài liệu này.** Nhóm A11/B chỉ là bằng chứng nộp KCS; trạng thái ma trận giữ nguyên cho tới khi KCS có thẩm quyền ký.

| Nhóm | Định nghĩa | Số hàng |
|---|---|---|
| A (đã làm đợt 11) | Tự sửa code/test được — đã viết test, chạy đạt cục bộ, đã push, chờ CI HEAD mới | 9 |
| A (còn lại) | Tự làm được nhưng chưa làm trong đợt 11 (ưu tiên đợt sau) | 36 |
| B | Đã có bằng chứng CI/test — chỉ cần nộp KCS xác nhận | 16 |
| C | Phụ thuộc License Center / repo app khác — cần yêu cầu liên repo | 8 |
| D | Thực sự bên ngoài: Windows/ổ vật lý/máy khách thật, Google thật, chủ sở hữu/chủ nghiệp vụ quyết định, HAKR1 production | 55 |
| **Tổng** | | **124** |

## Nhóm A — đã thực hiện trong đợt 11

| ID | Trạng thái | Hạng mục | Test/bằng chứng mới (commit) |
|---|---|---|---|
| TC-45 | PARTIAL | Khác MST đối tác trên phiếu cân | tests/tc45-mst-doi-tac.test.js (2 ca, bc9eb86) |
| FSC-03 | PARTIAL | Chủ rừng và định danh | tests/tc45-mst-doi-tac.test.js — MST đối tác 10/13 số, số bản ghi trước/sau bằng nhau, không ép MST chủ (bc9eb86) |
| FSC-05 | PARTIAL | Quan hệ bảng mẹ-con | tests/fsc05-mo-coi-tong-quat.test.js — truy vấn mồ côi sau 15 thao tác ghi + CSDL v1.4 + ca đối chứng (43c7cf4) |
| FSC-25 | PARTIAL | Xuất ZIP biểu mẫu | scripts/e2e-export.js — bọc JSZip.prototype.file: gói “Tải toàn bộ” 23 tệp, 0 tên trùng; ZIP tải về khớp đúng 23 mục (dc89a93) |
| RC-19 | PARTIAL | Response app A dùng cho app B | tests/dot11-rc2-recovery-fsc.test.js — phản hồi RC2 ký cho Báo cáo ngày bị FSC từ chối RECOVERY_PRODUCT (846674f) |
| RC-51 | PARTIAL | Product chưa đăng ký | tests/dot11-rc2-recovery-fsc.test.js — 3 product không adapter: nút ký khóa, sổ QA trống (846674f) |
| RC-52 | PARTIAL | Chưa xác minh quyền yêu cầu | tests/dot11-rc2-recovery-fsc.test.js — không tích xác minh: valueMissing, không phản hồi, sổ trống (846674f) |
| RC-53 | PARTIAL | Vault chưa xác thực lại | tests/dot11-rc2-recovery-fsc.test.js — sai mật khẩu kho: không phát hành, mật khẩu FSC không đổi (846674f) |
| RC-54 | PARTIAL | Lỗi ghi sổ phát hành | tests/dot11-rc2-recovery-fsc.test.js — QuotaExceededError khi ghi sổ: không phản hồi, sổ giữ nguyên byte (846674f) |

## Nhóm A — còn lại (tự làm được, chưa làm)

| ID | Trạng thái | Hạng mục | Việc cần làm |
|---|---|---|---|
| TC-04 | PARTIAL | License A hết hạn | Test Electron: A hết hạn, B/C bình thường; chuyển công ty khi A hết hạn; mốc cảnh báo UI |
| TC-05 | PARTIAL | Lùi clock A rồi mở B; migration clock | Test Electron: lùi giờ trên A rồi mở B; ca migration đồng hồ từ bản chưa có đồng hồ |
| TC-09 | PARTIAL | IPC/native gọi thẳng bằng entry/view | Assertion audit cho lần IPC bị từ chối + ca native menu/dialog gọi thẳng |
| TC-16 | PARTIAL | Switch khi backup/OCR/import/sync | E2E Electron đổi công ty khi đang backup/OCR/import/đồng bộ, assertion drain thật |
| TC-22 | PARTIAL | Gỡ hồ sơ nội bộ/ngoài | E2E Electron gỡ/đăng ký lại hồ sơ qua giao diện |
| TC-23 | PARTIAL | Đăng ký lại tombstone | E2E Electron đăng ký lại tombstone qua giao diện |
| TC-24 | PARTIAL | Browser storage/temp/drafts | Rà soát và assertion cho cache Chromium, sessionStorage/IndexedDB, temp theo từng công ty |
| TC-32 | PARTIAL | Single và chuyển account mode | E2E giao diện step-up khi chuyển Single/Account |
| TC-35 | PARTIAL | DB cùng MST khác databaseId | Test hộp thoại xác nhận admin của main.js khi mở DB cùng MST khác databaseId |
| TC-36 | PARTIAL | DB chưa rõ binding | E2E Electron màn recovery khi DB chưa rõ binding |
| TC-39 | PARTIAL | Registry hỏng hoặc lockout file lỗi | E2E khởi động app với companies.json hỏng; ca chmod bằng user thường |
| TC-40 | PARTIAL | Sửa trường khóa bằng import/UI/IPC | Ca IPC db:save trực tiếp sửa trường khóa + assertion audit khi bị từ chối |
| TC-43 | PARTIAL | Worker timeout khi switch | Test nhánh timeout 30 giây của doiCongTy: không báo thành công, không ép thoát |
| TC-47 | PARTIAL | License hết hạn giữa phiên | Ca hết hạn giữa một giao dịch ghi dở bằng đồng hồ giả (không dùng sleep) |
| TC-48 | PARTIAL | Fault injection registry commit, audit fail | Ca lỗi ghi audit trong giao dịch replaceDatabase/registry và SIGKILL đủ pha (làm được trên Linux); phần ngắt ổ/mất điện thật là Windows |
| TC-53 | PARTIAL | Hủy hoặc crash khi đặt mật khẩu mới | SIGKILL tiến trình thật khi đang đặt mật khẩu mới (làm được trên Linux, HAKR1 QA) |
| TC-58 | PARTIAL | Crash đăng ký mới từng pha registry/license/settings | Kill tiến trình thật giữa đăng ký công ty/ghi lockout (Linux, SIGKILL từng pha) |
| TC-60 | PARTIAL | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | E2E hai submit đồng thời qua IPC; đổi công ty giữa lúc commit |
| TC-61 | PARTIAL | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | E2E IPC từ iframe/phiên cũ/đang drain |
| TC-63 | PARTIAL | Crash trong migration account và lockout | Kill tiến trình thật giữa migration account/ghi lockout (Linux, SIGKILL từng pha) |
| TC-67 | PARTIAL | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | Ca gia hạn/reattach (congty:ketNoiLai) có Install Admin nhưng thiếu admin hồ sơ |
| LC-34 | PARTIAL | UI không thực thi nội dung nhập, không tải script mạng | Rà mọi ô nhập tên/ghi chú toàn bộ màn hình: không thực thi nội dung, không tải script mạng |
| LC-42 | PARTIAL | Không có chức năng chưa hỗ trợ được báo PASS giả | Test tổng quát: mọi mục chưa hỗ trợ báo trung thực |
| LC-44 | PARTIAL | Recovery Install Admin dùng phản hồi admin công ty và ngược  | Assertion chiều ngược (phản hồi INSTALL_ADMIN dùng cho admin công ty) trên Electron; HAKR1/HAKRA1 production TẮT |
| FSC-09 | PARTIAL | Phiếu cân Excel | Fixture phiếu cân cố định so từng phiếu với giá trị kỳ vọng |
| FSC-16 | PARTIAL | Định mức | Fixture định mức cố định với kết quả kỳ vọng |
| FSC-20 | PARTIAL | Hồ sơ giấy tờ | Test lưu/đọc tệp giấy tờ + băm không ghi chéo công ty |
| FSC-23 | PARTIAL | BM-01–BM-10 | So bố cục/nội dung từng biểu mẫu BM-01–BM-10 với bản chuẩn (readback) |
| FSC-24 | PARTIAL | BM-11–BM-20 | So bố cục/nội dung từng biểu mẫu BM-11–BM-20 với bản chuẩn (readback) |
| FSC-26 | PARTIAL | In và xuất tài liệu | Readback PDF/Word: số trang, số liệu, chữ ký; so băm hai lần chạy có baseline lưu |
| FSC-28 | PARTIAL | Backup/restore hồ sơ | Test băm khôi phục gồm tệp giấy tờ đính kèm (cùng FSC-20) |
| FSC-29 | PARTIAL | Migration legacy HTML/SQLite | Test migration từ nguồn legacy HTML (legacy-html/) |
| FSC-30 | PARTIAL | Đối chiếu tổng thể | Snapshot trước/sau mọi báo cáo với fixture đại diện, sai lệch có giải trình |
| RC-18 | PARTIAL | INSTALL_ADMIN dùng cho COMPANY_ADMIN | E2E chiều ngược: phản hồi INSTALL_ADMIN vào account.resetVerify của hồ sơ công ty (HAKR1/HAKRA1 production TẮT; phạm vi QA) |
| RC-25 | PARTIAL | Hai lần submit đồng thời | Hai tiến trình Electron thật submit đồng thời (Linux) |
| RC-46 | PARTIAL | Reset thành công | E2E Electron: phiên đăng nhập cũ của tài khoản đích bị vô hiệu khi đang đăng nhập (clearAccountSession) |

## Nhóm B — chỉ cần bằng chứng, nộp KCS

| ID | Trạng thái | Hạng mục | Bằng chứng |
|---|---|---|---|
| TC-08 | PARTIAL | Update/repair thông thường | CI c71aa18 build-windows run 47952765915 (job 147094930883): ci-install.ps1 /S + ci-upgrade-release.ps1 (2.2.0, 2.3.0, 3.8.0, 3.9.0) với hồ sơ đã kích hoạt |
| TC-10 | PARTIAL | Disable/xóa/hạ quyền admin cuối | CI c71aa18 build-windows run 47952765915 (job 147094930883): e2e-admin-cuoi 15 đạt, -bo-sung 5, -lop 40, -ipc-that 16 |
| TC-20 | PARTIAL | Path chồng lấn giữa hồ sơ | CI c71aa18 build-windows run 47952765915 (job 147094930883): “canonical path trên Windows: chữ hoa/thường, junction” đạt; UNC/ổ ánh xạ thật còn ở D |
| TC-21 | PARTIAL | Traversal/junction/symlink/UNC/case | CI c71aa18 build-windows run 47952765915 (job 147094930883): như TC-20 |
| TC-26 | PARTIAL | Excel template A/B | CI c71aa18 build-windows run 47952765915 (job 147094930883): e2e-mau-hai-cong-ty 14 đạt; + tests/tc26-legacy-migration.test.js (dc89a93), excel-bien-thien-tc26, excel-config-isolation, lookup-mapping |
| TC-27 | PARTIAL | Build NSIS -WX | CI c71aa18 build-windows run 47952765915 (job 147094930883): cài mới /S, ci-installer-fence.ps1, gỡ /S trong ci-upgrade-release.ps1 |
| TC-28 | PARTIAL | Silent install/argv/log | CI c71aa18 build-windows run 47952765915 (job 147094930883): như TC-27 |
| TC-30 | PARTIAL | Windows sạch: new/update/uninstall/reinstall | CI c71aa18 build-windows run 47952765915 (job 147094930883): như TC-27 |
| TC-41 | PARTIAL | License optional rỗng/required thiếu | CI c71aa18 build-windows run 47952765915 (job 147094930883): bước “ci-kiem-goi-san-xuat.js” ĐẠT trên app.asar bản phát hành (qa=false, không recovery) |
| TC-42 | PARTIAL | Downgrade schema không hỗ trợ | CI c71aa18 build-windows run 47952765915 (job 147094930883): e2e-schema-moi-hon 7 đạt (DB user_version mới hơn → thông điệp cài bản mới) |
| TC-66 | PARTIAL | Nâng cấp bộ cài thực từ bản production liền trước | CI c71aa18 build-windows run 47952765915 (job 147094930883): nâng cấp từ bản phát hành chính thức 3.9.0 (SHA-256 ghim) có giấy phép |
| TC-70 | PARTIAL | Build QA và production | CI c71aa18 build-windows run 47952765915 (job 147094930883): bản QA (license-policy qa) và production (official) cùng job; ci-compare-asar: 212 file khớp, chỉ khác src/license-policy.json |
| LC-03 | PARTIAL | Sai product/machine/request: không kích hoạt | CI c71aa18 build-windows run 47952765915 (job 147094930883): e2e-capphep-html 17 đạt trên runner Windows (MachineGuid thật của máy ảo CI); máy vật lý khách hàng vẫn thuộc D |
| LC-16 | PARTIAL | Upgrade thông thường theo policy giữ license | CI c71aa18 build-windows run 47952765915 (job 147094930883): ci-upgrade-release.ps1 + ci-license-upgrade.js (DPAPI) + ci-production-install-check.ps1 |
| LC-40 | PARTIAL | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản c | CI c71aa18 build-windows run 47952765915 (job 147094930883): npm test trên Windows dùng Chrome/Edge của runner cho test License Center (1434 pass) |
| RC-59 | PARTIAL | Nâng cấp từ bản production trước | CI c71aa18 build-windows run 47952765915 (job 147094930883): ci-license-upgrade.js trong ci-upgrade-release.ps1 |

## Nhóm C — yêu cầu liên repo

| ID | Trạng thái | Hạng mục | Mã yêu cầu | Repo/thành phần | Đầu vào | Đầu ra mong đợi | Tiêu chí nghiệm thu |
|---|---|---|---|---|---|---|---|
| LC-02 | PARTIAL | Sai chữ ký, encoding, key, nonce, size: từ chối | REQ-LC-02 | License Center RC2 (HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html, parseRequest HAK4) | Mã HAK4 có product dạng mảng 1 phần tử hoặc trường thừa | Từ chối, không ký, không ghi sổ | tests/dot8-license-center-issuer.test.js thêm 2 ca → đạt trên SHA mới của License Center; ghi SHA commit của repo đích |
| LC-06 | PARTIAL | Migration v1 trùng MST khác tên: không mất dữ liệu | REQ-LC-06 | License Center RC2 — danh bạ hồ sơ công ty | Hai hồ sơ v1 trùng MST khác tên | Có đường xử lý trong giao diện (gộp/chọn), không mất dữ liệu | E2E Chromium trên SHA mới: hai bản ghi còn nguyên, người dùng chọn được; ghi SHA commit của repo đích |
| LC-07 | PARTIAL | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | REQ-LC-07 | License Center RC2 — danh bạ hồ sơ công ty | MST sai/thiếu/xung đột | Cách ly hồ sơ, yêu cầu xử lý thủ công, không cấp phép | E2E Chromium trên SHA mới; ghi SHA commit của repo đích |
| LC-08 | PARTIAL | Đổi tên cùng MST giữ lịch sử | REQ-LC-08 | License Center RC2 — sổ phát hành hak-issuance-ledger-v2-rc1 | Cấp lại cùng MST với tên mới | Sổ lưu cả tên công ty theo từng lần cấp | tests/dot8-license-center-issuer.test.js LC-08 khẳng định trường tên trong sổ; ghi SHA commit của repo đích |
| LC-39 | PARTIAL | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tác | REQ-LC-39 | Repo app Lương / Báo cáo ngày / Quản lý xuất hàng | Bản dựng từng app tại SHA cụ thể | E2E recovery/cấp phép từng app đạt | Log CI từng repo + SHA; ghi SHA commit của repo đích |
| LC-47 | PARTIAL | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capab | REQ-LC-47 | License Center (artifact phát hành cũ và mới) | Artifact issuer/verifier các phiên bản | Ma trận tương thích đạt | Bảng ma trận + SHA artifact; ghi SHA commit của repo đích |
| RC-57 | PARTIAL | E2E License Center ↔ app | REQ-RC-57 | Repo app Lương | LUONG_APP tại SHA cụ thể | Harness RC2 thật đạt | Log CI repo Lương + SHA; ghi SHA commit của repo đích |
| RC-60 | PARTIAL | Kiểm thử hoàn chỉnh trên từng app | REQ-RC-60 | FSC + Lương + KCS | SHA từng app | Bằng chứng đúng SHA từng app | Bảng tổng hợp do KCS ký; ghi SHA commit của repo đích |

SHA tham chiếu phía FSC: License Center RC2 đang được kiểm trong FSC là file `10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html` tại HEAD PR #123. Thay đổi License Center là ngoài phạm vi repo FSC; agent không tự sửa file issuer.

## Nhóm D — thực sự bên ngoài

| ID | Trạng thái | Hạng mục | Điều kiện ngoài |
|---|---|---|---|
| TC-01 | PARTIAL | 3 công ty, mở tuần tự | Windows thật + token OAuth thật khi đổi công ty (xem docs/QA_GOOGLE_THAT.md G4); audit log/cache Chromium riêng từng công ty cần thêm assertion nếu KCS yêu cầu |
| TC-13 | PARTIAL | Crash từng pha migration | Chạy trên Windows CI/máy Windows thật hoặc ổ ngoài: kill thật từng pha migration |
| TC-18 | PARTIAL | Rút ổ dữ liệu ngoài | Ổ vật lý (rút ổ khi đang ghi / ổ đầy thật) trên Windows; hiện chỉ mô phỏng |
| TC-19 | PARTIAL | Hết dung lượng khi backup/move/restore | Ổ vật lý (rút ổ khi đang ghi / ổ đầy thật) trên Windows; hiện chỉ mô phỏng |
| TC-25 | PARTIAL | Google Sheets/OAuth | Google thật với tài khoản QA (docs/QA_GOOGLE_THAT.md, G1-G6); chính sách 3.9.1 đã chốt: không tự chuyển token legacy, localhost không tin cậy; đã thêm test logout với token legacy và 3xx sang endpoint lạ (chờ CI Windows) |
| TC-29 | PARTIAL | Regression nghiệp vụ | Fixture baseline: chạy cùng dữ liệu trên 3.9.0 và 3.9.1, so tổng số liệu |
| TC-31 | PARTIAL | Launcher chưa auth, entry thao tác license | Entry/native thật qua bản cài (Windows) |
| TC-37 | PARTIAL | Move qua volume, crash giữa copy | Chuyển dữ liệu qua hai volume/ổ thật (Windows, ổ ngoài), crash giữa copy |
| TC-38 | PARTIAL | Hai tiến trình truy cập cùng DB | Hai tiến trình Electron thật cùng mở một SQLite trên Windows (LockFileEx/junction thật) |
| TC-44 | PARTIAL | Quản trị bản cài không có admin hồ sơ | Chạy trên Windows CI/máy Windows thật: kiểm thử quản trị bản cài không có admin hồ sơ (hiện chỉ Linux/QA key) |
| TC-49 | PARTIAL | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA); e2e trên Windows chưa chạy; khóa production chỉ cần khi bật Recovery |
| TC-50 | PARTIAL | Quên mật khẩu quản trị bản cài | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA); e2e trên Windows chưa chạy; khóa production chỉ cần khi bật Recovery |
| TC-51 | PARTIAL | Recovery sai product/install/request/tài khoản hoặc phạm vi | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA); e2e trên Windows chưa chạy; khóa production chỉ cần khi bật Recovery |
| TC-52 | PARTIAL | Recovery hết hạn, giả mạo hoặc phát lại | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA); e2e trên Windows chưa chạy; khóa production chỉ cần khi bật Recovery |
| TC-56 | PARTIAL | E2E app và CapPhep chính thức | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA); e2e trên Windows chưa chạy; khóa production chỉ cần khi bật Recovery |
| TC-64 | PARTIAL | Installer chạy đồng thời với app hoặc journal chưa commit | Chạy trên Windows CI/máy Windows thật: installer NSIS thật chạy đồng thời với app, journal chưa commit, ổ ngoài |
| TC-65 | PARTIAL | A→B→C→A qua tiến trình mới, vai trò khác nhau | Google thật: token bị thu hồi khi đổi công ty (docs/QA_GOOGLE_THAT.md G4); PID mới assert trực tiếp |
| TC-69 | PARTIAL | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | Quy trình CI GitHub (hủy run, timeout, SHA khác); không kiểm được cục bộ và chủ sở hữu không cho chạy CI ở đợt này |
| TC-72 | PARTIAL | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | So khớp export Excel/PDF, template và quy tắc kỳ trước/sau nâng cấp (hiện chỉ dữ liệu SQLite) |
| LC-01 | PARTIAL | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier | Golden V4 bất biến riêng + verifier phát hành trước (bằng chứng mới: license-center-lc.test.js đọc file RC2 bằng verifier hiện tại; capphep.js không đổi từ 3.9.0) |
| LC-14 | PARTIAL | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | Chạy trên Windows CI/máy Windows thật: Setup Windows gia hạn cùng MST giữ dữ liệu |
| LC-17 | PARTIAL | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | Tính năng chưa có trong phạm vi 3.9.1 — cần chủ sở hữu duyệt phát triển (mã mới) hoặc KCS ký N/A có căn cứ; agent không tự phát triển ngoài phạm vi |
| LC-18 | BLOCKED | Reset admin công ty thành công, không đổi license | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu — chỉ mở khi chủ sở hữu phê duyệt bật Recovery production |
| LC-19 | BLOCKED | Reset admin bản cài không mở dữ liệu công ty | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu — chỉ mở khi chủ sở hữu phê duyệt bật Recovery production |
| LC-20 | BLOCKED | Reset sai scope/MST/account/product/binding/request: từ chối | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu — chỉ mở khi chủ sở hữu phê duyệt bật Recovery production |
| LC-21 | BLOCKED | Recovery hết hạn, giả mạo, phát lại: từ chối | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu — chỉ mở khi chủ sở hữu phê duyệt bật Recovery production |
| LC-22 | BLOCKED | Crash/hủy reset: trạng thái nhất quán | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu — chỉ mở khi chủ sở hữu phê duyệt bật Recovery production |
| LC-23 | BLOCKED | Reset khi lockout/hết hạn: không bypass license | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu — chỉ mở khi chủ sở hữu phê duyệt bật Recovery production |
| LC-24 | BLOCKED | Reset thu hồi session đích, giữ tài khoản khác | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu — chỉ mở khi chủ sở hữu phê duyệt bật Recovery production |
| LC-26 | PARTIAL | Re-auth cho reset/export vault/đổi password/batch | Tính năng chưa có trong phạm vi 3.9.1 — cần chủ sở hữu duyệt phát triển (mã mới) hoặc KCS ký N/A có căn cứ; agent không tự phát triển ngoài phạm vi |
| LC-37 | PARTIAL | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | Tính năng chưa có trong phạm vi 3.9.1 — cần chủ sở hữu duyệt phát triển (mã mới) hoặc KCS ký N/A có căn cứ; agent không tự phát triển ngoài phạm vi |
| LC-38 | PARTIAL | Revision/key rotation được verifier thực thi (nếu được duyệt | Tính năng chưa có trong phạm vi 3.9.1 — cần chủ sở hữu duyệt phát triển (mã mới) hoặc KCS ký N/A có căn cứ; agent không tự phát triển ngoài phạm vi |
| LC-41 | PARTIAL | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu t | Chuyển thiết bị thật trên Windows (mã máy thật); phần ngữ nghĩa offline đã có test |
| LC-43 | BLOCKED | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; khô | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu — chỉ mở khi chủ sở hữu phê duyệt bật Recovery production |
| LC-45 | BLOCKED | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consum | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu — chỉ mở khi chủ sở hữu phê duyệt bật Recovery production |
| LC-48 | PARTIAL | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed th | Giới hạn offline đã chốt: không tuyên bố chống khôi phục snapshot toàn máy; giữ PARTIAL theo Expected |
| FSC-01 | PARTIAL | Cách ly hồ sơ A/B/C | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-02 | PARTIAL | Cách ly nguồn Google | Google thật với tài khoản QA (docs/QA_GOOGLE_THAT.md); mất mạng giữa chừng khi ghi hợp đồng |
| FSC-04 | PARTIAL | Lô rừng | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-06 | PARTIAL | Hợp đồng khai thác | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-07 | PARTIAL | Nhân công | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-08 | PARTIAL | Phương tiện | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-10 | PARTIAL | Nhập phiếu lặp | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-11 | PARTIAL | Phân bổ phiếu cân | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-12 | PARTIAL | Phân bổ nhiều lô | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-13 | PARTIAL | Đơn giá | Test hiệu lực theo thời điểm cho đơn giá nhân công/vận chuyển; chủ sở hữu xác nhận chuyển bậc→tấn/km là thay đổi cấu trúc chấp nhận được |
| FSC-14 | PARTIAL | Tiền công | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-15 | PARTIAL | Chi phí vận chuyển | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-17 | PARTIAL | Chất lượng nguyên liệu | Chủ nghiệp vụ xác nhận phạm vi "chất lượng nguyên liệu" và checklist FSC theo chuẩn chứng nhận (không phải lỗi mã) |
| FSC-18 | PARTIAL | Checklist FSC | Chủ nghiệp vụ xác nhận phạm vi "chất lượng nguyên liệu" và checklist FSC theo chuẩn chứng nhận (không phải lỗi mã) |
| FSC-21 | PARTIAL | Bản nháp | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-22 | PARTIAL | Hồ sơ đã chốt | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-27 | PARTIAL | Đồng bộ hợp đồng | Google thật với tài khoản QA (docs/QA_GOOGLE_THAT.md); mất mạng giữa chừng khi ghi hợp đồng |
| RC-56 | BLOCKED | Issuer mới, verifier chưa hỗ trợ | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu — chỉ mở khi chủ sở hữu phê duyệt bật Recovery production |
| TC-71 | PARTIAL | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | Đợt 11 đã thêm tests/tc71-xoa-dong-ho.test.js ghi nhận hành vi thật: xóa file đồng hồ khi đang chạy vẫn chặn lùi giờ; xóa rồi KHỞI ĐỘNG LẠI thì đường GiayPhep thường coi như lần đầu (không phát hiện lùi giờ). Expected “không tự coi lần đầu” chỉ đạt khi đổi chính sách cấp phép → chủ sở hữu quyết định (đổi chính sách hoặc chấp nhận giới hạn offline LC-48). |

