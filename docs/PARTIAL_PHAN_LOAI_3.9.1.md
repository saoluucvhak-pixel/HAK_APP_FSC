# Phân loại PARTIAL — FSC 3.9.1

Nguồn: HAK_ACCEPTANCE_MATRIX.md, các hàng PARTIAL tại ngày 07/12/2026 (135 hàng trước đợt này; 10 hàng đã được nâng lên PASS bởi test mới trong đợt 5 được liệt kê ở cuối).

Nhóm 1 = thiếu assertion/bằng chứng; Nhóm 2 = lỗi sản phẩm (đợt này: **0 hàng**, không phát hiện lỗi sản phẩm); Nhóm 3 = chỉ thiếu kiểm thử thực tế, giữ PARTIAL kèm điều kiện; Nhóm 4 = phụ thuộc License Center/chính sách Recovery đã chốt, giữ PARTIAL.

Ràng buộc đã chốt: không đổi chính sách cấp phép; HAKR1/HAKRA1 production TẮT; không kích hoạt giấy phép trên Linux.

Tổng: nhóm 1: 63, nhóm 2: 0, nhóm 3: 54, nhóm 4: 8 (cộng 125 hàng trong 135 PARTIAL cũ, cộng 7 hàng mới ở bảng bên dưới = 132 PARTIAL hiện hành).

## Nhóm 1 — Thiếu assertion/bằng chứng (bổ sung được bằng test)

| ID | Hạng mục | Điều kiện đóng |
|---|---|---|
| TC-04 | License A hết hạn | Test Electron "A hết hạn, B/C bình thường" + chuyển công ty khi A hết hạn + mốc cảnh báo UI (tầng giấy phép đã có ở LC-35) |
| TC-05 | Lùi clock A rồi mở B; migration clock | Test Electron mở B sau khi lùi giờ trên A; ca migration đồng hồ từ bản chưa có đồng hồ (3.9.0 đã có đồng hồ: tests/upgrade-390-du-lieu.test.js) |
| TC-06 | Gia hạn khác MST/product | Ca gia hạn qua đường renew với giấy phép sai product (app khác) |
| TC-07 | Hủy/lỗi gia hạn | Assertion cho renew:cancel và SQLite không đổi sau gia hạn lỗi |
| TC-09 | IPC/native gọi thẳng bằng entry/view | Assertion audit cho lần IPC bị từ chối + ca native menu/dialog gọi thẳng |
| TC-10 | Disable/xóa/hạ quyền admin cuối | Đã có e2e qua IPC thật (scripts/e2e-admin-cuoi.js, chạy Linux cục bộ): chủ không bị users:*/account:disable vô hiệu hóa/hạ quyền, phiên thành viên và chế độ single bị FORBIDDEN, băm tệp tài khoản không đổi. Còn lại: chờ CI Windows; nhánh admin thành viên cuối (hasExternalOwner=false) chỉ ở mức mô-đun vì main.js không truyền false; không có thao tác xóa tài khoản (không tạo mới) |
| TC-14 | Crash từng pha renewal | Fault injection từng pha ghi giấy phép khi gia hạn (ghi tạm, đổi tên, cập nhật danh sách); lưu ý gia hạn dùng ghi nguyên tử, không có journal gia hạn riêng (theo thiết kế) |
| TC-16 | Switch khi backup/OCR/import/sync | E2E Electron đổi công ty khi đang backup/OCR/import/đồng bộ (assertion drain thật) |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | E2E Electron cho gỡ/đăng ký lại hồ sơ qua giao diện (hiện chỉ mức module registry) |
| TC-23 | Đăng ký lại tombstone | E2E Electron cho gỡ/đăng ký lại hồ sơ qua giao diện (hiện chỉ mức module registry) |
| TC-24 | Browser storage/temp/drafts | Rà soát và assertion cho cache Chromium, sessionStorage/IndexedDB, thư mục temp phụ theo từng công ty |
| TC-26 | Excel template A/B | Đã có e2e A/B (scripts/e2e-mau-hai-cong-ty.js, chờ CI Windows) và unit ánh xạ tab theo DB công ty. Không có cấu hình Excel riêng theo công ty cho bộ nạp theo lô (xác minh bằng mã); chủ sở hữu xác nhận đổi tiêu chí để xét PASS. Chưa phủ đội xe/phiếu cân A/B |
| TC-29 | Regression nghiệp vụ | Fixture baseline: chạy cùng dữ liệu trên 3.9.0 và 3.9.1, so tổng số liệu |
| TC-32 | Single và chuyển account mode | E2E giao diện cho step-up khi chuyển Single/Account |
| TC-34 | Gói backup hỏng/traversal/schema mới | Gói backup zip hỏng/traversal/schema mới (hiện chỉ kiểm qua tên trong kho) |
| TC-35 | DB cùng MST khác databaseId | Test hộp thoại xác nhận admin của main.js khi mở DB cùng MST khác databaseId |
| TC-36 | DB chưa rõ binding | E2E Electron cho màn recovery khi DB chưa rõ binding |
| TC-39 | Registry hỏng hoặc lockout file lỗi | E2E khởi động app với companies.json hỏng (màn hình/hướng dẫn recovery); ca chmod chạy bằng user thường |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | Ca IPC db:save trực tiếp sửa trường khóa + assertion audit khi bị từ chối |
| TC-42 | Downgrade schema không hỗ trợ | Assertion byte file không đổi khi gặp schema mới hơn + e2e hiển thị hướng dẫn recovery |
| TC-43 | Worker timeout khi switch | Test nhánh timeout 30 giây của doiCongTy (src/main.js): không báo thành công, không ép thoát |
| TC-45 | Khác MST đối tác trên phiếu cân | Ca phiếu cân có đối tác khác MST được nhập hợp lệ và không bị nhầm là owner binding |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | Ưu tiên cao (bảo mật/mất dữ liệu): assertion sau restore gói nghiệp vụ thì local-account.json, company-users.json, license-clock và .haklic không bị ghi đè/nhập; nghiệm thu thay SQLite vật lý |
| TC-47 | License hết hạn giữa phiên | Ca hết hạn giữa một giao dịch ghi dở bằng đồng hồ giả (không dùng sleep) |
| TC-54 | Reset khi lockout hoặc license hết hạn | Chạy lại e2e-recovery-qa trên SHA hiện tại và xác nhận phần "giấy phép hết hạn" (dòng 169-187) đạt (lần ghi nhận cũ lỗi ở dòng 168 do race điều hướng, bản sửa nằm trong CI hiện hành) |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | Ca SQLite hợp lệ nhưng schema/bảng lạ đi qua docDuLieu |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | Ưu tiên cao (mất dữ liệu khi nâng cấp): ca đích license-<MST>.haklic đã tồn tại không bị ghi đè (nhánh COPYFILE_EXCL, src/main.js) + xác minh bản sao trước commit |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | E2E Electron: hai submit đồng thời qua IPC, đổi công ty giữa lúc commit; IPC từ iframe/phiên cũ/đang drain |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | E2E Electron: hai submit đồng thời qua IPC, đổi công ty giữa lúc commit; IPC từ iframe/phiên cũ/đang drain |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | Ca gia hạn/reattach (congty:ketNoiLai) có Install Admin nhưng thiếu admin hồ sơ |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | Ca xóa file đồng hồ ở đường GiayPhep/khởi động thường và khôi phục snapshot cũ của userData; ghi rõ giới hạn offline |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | So khớp export Excel/PDF, template và quy tắc kỳ trước/sau nâng cấp (hiện chỉ dữ liệu SQLite) |
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | Golden V4 bất biến riêng + verifier phát hành trước (bằng chứng mới: license-center-lc.test.js đọc file RC2 bằng verifier hiện tại; capphep.js không đổi từ 3.9.0) |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | Fuzz/biên độ dài từng trường HAK4/HAKA4/.haksetup; phía issuer HTML |
| LC-04 | Product ngoài danh mục: không ký | Test issuer RC2 từ chối ký product ngoài danh mục (wire với product lạ) |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | Test chuẩn hóa MST 13 số có zero đầu ở issuer (10-3 đã có trong LC-07) |
| LC-08 | Đổi tên cùng MST giữ lịch sử | Test đổi tên cùng MST giữ lịch sử ở issuer (danh bạ/sổ phát hành) và tên cũ còn lưu ở app |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | Rà mọi ô nhập tên/ghi chú toàn bộ màn hình (không thực thi nội dung, không tải script mạng) |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | Test tổng quát: mọi mục chưa hỗ trợ báo trung thực (LC-17/37/38 đã có test hành vi hiện tại) |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | Assertion chiều ngược (phản hồi INSTALL_ADMIN dùng cho admin công ty) + HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA) |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán | Fault injection từng pha ghi license/metadata/pending khi gia hạn (chỉ có pha protect) |
| FSC-03 | Chủ rừng và định danh | Assertion "không ép MST chủ DB lên MST đối tác" + so số bản ghi trước/sau theo fixture |
| FSC-05 | Quan hệ bảng mẹ-con | Truy vấn bản ghi mồ côi tổng quát trên DB thật sau mọi thao tác |
| FSC-09 | Phiếu cân Excel | Fixture baseline phiếu cân cố định so từng phiếu với giá trị kỳ vọng |
| FSC-13 | Đơn giá | Test hiệu lực theo thời điểm cho đơn giá nhân công/vận chuyển; chủ sở hữu xác nhận chuyển bậc→tấn/km là thay đổi cấu trúc chấp nhận được |
| FSC-16 | Định mức | Fixture định mức cố định với kết quả kỳ vọng |
| FSC-20 | Hồ sơ giấy tờ | Test lưu/đọc tệp giấy tờ + băm không ghi chéo công ty |
| FSC-23 | BM-01–BM-10 | So bố cục/nội dung từng biểu mẫu BM-xx với bản chuẩn (readback) |
| FSC-24 | BM-11–BM-20 | So bố cục/nội dung từng biểu mẫu BM-xx với bản chuẩn (readback) |
| FSC-25 | Xuất ZIP biểu mẫu | Assertion không trùng tên file trong ZIP biểu mẫu |
| FSC-26 | In và xuất tài liệu | Readback PDF/Word: số trang, số liệu, chữ ký; so băm hai lần chạy có baseline lưu |
| FSC-28 | Backup/restore hồ sơ | Test hash khôi phục gồm tệp giấy tờ đính kèm (cùng FSC-20) |
| FSC-29 | Migration legacy HTML/SQLite | Test migration từ nguồn legacy HTML (legacy-html/) |
| FSC-30 | Đối chiếu tổng thể | Snapshot trước/sau toàn diện mọi báo cáo với fixture đại diện, danh sách sai lệch giải trình |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | E2E chiều ngược: phản hồi INSTALL_ADMIN thật vào account.resetVerify của hồ sơ công ty (unit đã có ở RC-15) + HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA) |
| RC-28 | Khởi động lại trong phiên recovery | Assertion: khởi động lại giữa phiên recovery thì grant cũ không dùng được, phải xin phản hồi mới |
| RC-41 | Verify thành công nhưng chưa đổi mật khẩu | Test trực tiếp recoveryChannels và việc main process tự suy ra vai trò (renderer tự khai admin/scope) trong src/main.js |
| RC-43 | Renderer tự khai admin | Test trực tiếp recoveryChannels và việc main process tự suy ra vai trò (renderer tự khai admin/scope) trong src/main.js |
| RC-44 | Reset khi license hết hạn | Ca dùng giấy phép HẾT HẠN thật (hiện dùng giấy phép còn hạn tại now=1500) để chứng minh reset khi license hết hạn; HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA) |
| RC-45 | Reset khi lockout | Assertion lockout KHÔNG bị xóa khi reset lỗi/crash trước commit và chỉ xóa lockout tài khoản đích |
| RC-46 | Reset thành công | E2E Electron: phiên đăng nhập cũ của tài khoản đích bị vô hiệu khi đang đăng nhập (clearAccountSession) |
| RC-48 | Reset không đổi account mode | So sánh đủ trường (user, version) sau reset HAKR1, không chỉ mode |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau | Băm toàn bộ SQLite trước/sau recovery (hiện chỉ so danh sách chủ rừng) |

## Nhóm 2 — Lỗi sản phẩm

| ID | Hạng mục | Điều kiện đóng |
|---|---|---|
| (không có) | | Không phát hiện lỗi sản phẩm trong đợt này; nếu có sẽ báo lại, không tự sửa. |

## Nhóm 3 — Chỉ thiếu kiểm thử thực tế (Windows/Google/ổ vật lý/app ngoài)

| ID | Hạng mục | Điều kiện đóng |
|---|---|---|
| TC-01 | 3 công ty, mở tuần tự | Windows thật + token OAuth thật khi đổi công ty (xem docs/QA_GOOGLE_THAT.md G4); audit log/cache Chromium riêng từng công ty cần thêm assertion nếu KCS yêu cầu |
| TC-08 | Update/repair thông thường | Chạy trên Windows CI/máy Windows thật: chạy installer thật (update/repair) với hồ sơ đã kích hoạt (ci-upgrade-release.ps1) |
| TC-13 | Crash từng pha migration | Chạy trên Windows CI/máy Windows thật hoặc ổ ngoài: kill thật từng pha migration |
| TC-18 | Rút ổ dữ liệu ngoài | Ổ vật lý (rút ổ khi đang ghi / ổ đầy thật) trên Windows; hiện chỉ mô phỏng |
| TC-19 | Hết dung lượng khi backup/move/restore | Ổ vật lý (rút ổ khi đang ghi / ổ đầy thật) trên Windows; hiện chỉ mô phỏng |
| TC-20 | Path chồng lấn giữa hồ sơ | Chạy trên Windows CI/máy Windows thật: UNC, ổ ánh xạ, junction, phân biệt hoa/thường (nhánh win32 của test bị bỏ qua trên Linux) |
| TC-21 | Traversal/junction/symlink/UNC/case | Chạy trên Windows CI/máy Windows thật: UNC, ổ ánh xạ, junction, phân biệt hoa/thường (nhánh win32 của test bị bỏ qua trên Linux) |
| TC-25 | Google Sheets/OAuth | Google thật với tài khoản QA (docs/QA_GOOGLE_THAT.md, G1-G6); chính sách 3.9.1 đã chốt: không tự chuyển token legacy, localhost không tin cậy; đã thêm test logout với token legacy và 3xx sang endpoint lạ (chờ CI Windows) |
| TC-27 | Build NSIS -WX | Chạy trên Windows CI/máy Windows thật: build NSIS -WX, silent install /S, cài mới/gỡ/cài lại |
| TC-28 | Silent install/argv/log | Chạy trên Windows CI/máy Windows thật: build NSIS -WX, silent install /S, cài mới/gỡ/cài lại |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | Chạy trên Windows CI/máy Windows thật: build NSIS -WX, silent install /S, cài mới/gỡ/cài lại |
| TC-31 | Launcher chưa auth, entry thao tác license | Entry/native thật qua bản cài (Windows) |
| TC-37 | Move qua volume, crash giữa copy | Chuyển dữ liệu qua hai volume/ổ thật (Windows, ổ ngoài), crash giữa copy |
| TC-38 | Hai tiến trình truy cập cùng DB | Hai tiến trình Electron thật cùng mở một SQLite trên Windows (LockFileEx/junction thật) |
| TC-41 | License optional rỗng/required thiếu | Kiểm cờ batBuocCongTy=true trên bản build official (Windows/CI, scripts/ci-kiem-goi-san-xuat.js) |
| TC-44 | Quản trị bản cài không có admin hồ sơ | Chạy trên Windows CI/máy Windows thật: kiểm thử quản trị bản cài không có admin hồ sơ (hiện chỉ Linux/QA key) |
| TC-48 | Fault injection registry commit, audit fail | Ngắt ổ/mất điện/ghi lỗi ổ thật (phần cứng/Windows); thêm ca lỗi ghi audit trong giao dịch replaceDatabase/registry và SIGKILL đủ pha |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | SIGKILL tiến trình thật khi đang đặt mật khẩu mới (hiện ném lỗi qua hook onPhase); HAKR1 production TẮT |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | Dừng/kill ứng dụng thật giữa đăng ký công ty / migration tài khoản / ghi lockout (Windows) |
| TC-63 | Crash trong migration account và lockout | Dừng/kill ứng dụng thật giữa đăng ký công ty / migration tài khoản / ghi lockout (Windows) |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | Chạy trên Windows CI/máy Windows thật: installer NSIS thật chạy đồng thời với app, journal chưa commit, ổ ngoài |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | Google thật: token bị thu hồi khi đổi công ty (docs/QA_GOOGLE_THAT.md G4); PID mới assert trực tiếp |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | Chạy trên Windows CI/máy Windows thật: nâng cấp bộ cài thật từ production liền trước, hồ sơ đã kích hoạt (docs/QA_NANG_CAP_390_391.md) |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | Quy trình CI GitHub (hủy run, timeout, SHA khác); không kiểm được cục bộ và chủ sở hữu không cho chạy CI ở đợt này |
| TC-70 | Build QA và production | Mở app.asar đã build để xác nhận qa=false/không bypass: chạy scripts/ci-kiem-goi-san-xuat.js trên bản build Windows/CI |
| LC-03 | Sai product/machine/request: không kích hoạt | Mã máy thật trên Windows (MachineGuid + sê-ri), e2e-capphep-html trên Windows CI |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | Chạy trên Windows CI/máy Windows thật: Setup Windows gia hạn cùng MST giữ dữ liệu |
| LC-16 | Upgrade thông thường theo policy giữ license | Chạy trên Windows CI/máy Windows thật: nâng cấp thật giữ license (ci-upgrade-release.ps1, ci-license-upgrade.js, ci-production-install-check.ps1) |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | Checkout app Lương/Báo cáo ngày/Quản lý xuất hàng để chạy E2E từng app (repo ngoài) |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | Chạy trên Windows CI/máy Windows thật: Chrome/Edge trên Windows và bản cài Windows (README ghi run 47271331261) |
| LC-47 | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capability không hỗ trợ bị chặn | Ma trận issuer ↔ verifier phiên bản thật khác nhau (cần artifact bản cũ/mới) |
| FSC-01 | Cách ly hồ sơ A/B/C | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-02 | Cách ly nguồn Google | Google thật với tài khoản QA (docs/QA_GOOGLE_THAT.md); mất mạng giữa chừng khi ghi hợp đồng |
| FSC-04 | Lô rừng | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-06 | Hợp đồng khai thác | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-07 | Nhân công | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-08 | Phương tiện | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-10 | Nhập phiếu lặp | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-11 | Phân bổ phiếu cân | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-12 | Phân bổ nhiều lô | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-14 | Tiền công | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-15 | Chi phí vận chuyển | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-17 | Chất lượng nguyên liệu | Chủ nghiệp vụ xác nhận phạm vi "chất lượng nguyên liệu" và checklist FSC theo chuẩn chứng nhận (không phải lỗi mã) |
| FSC-18 | Checklist FSC | Chủ nghiệp vụ xác nhận phạm vi "chất lượng nguyên liệu" và checklist FSC theo chuẩn chứng nhận (không phải lỗi mã) |
| FSC-21 | Bản nháp | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-22 | Hồ sơ đã chốt | Đối chiếu fixture baseline/dữ liệu thật nhiều công ty trên artifact Windows (hiện chỉ Linux/Electron + dữ liệu mẫu nhỏ) |
| FSC-27 | Đồng bộ hợp đồng | Google thật với tài khoản QA (docs/QA_GOOGLE_THAT.md); mất mạng giữa chừng khi ghi hợp đồng |
| RC-19 | Response app A dùng cho app B | Checkout app Lương (HAK_LUONG_ROOT/LUONG_APP) để chạy harness RC2 thật; hoặc test tự chứa trong FSC; HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA) |
| RC-25 | Hai lần submit đồng thời | Hai tiến trình Electron thật submit đồng thời |
| RC-51 | Product chưa đăng ký | Checkout app Lương (HAK_LUONG_ROOT/LUONG_APP) để chạy harness RC2 thật; hoặc test tự chứa trong FSC; HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA) |
| RC-52 | Chưa xác minh quyền yêu cầu | Checkout app Lương (HAK_LUONG_ROOT/LUONG_APP) để chạy harness RC2 thật; hoặc test tự chứa trong FSC; HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA) |
| RC-53 | Vault chưa xác thực lại | Checkout app Lương (HAK_LUONG_ROOT/LUONG_APP) để chạy harness RC2 thật; hoặc test tự chứa trong FSC; HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA) |
| RC-54 | Lỗi ghi sổ phát hành | Checkout app Lương (HAK_LUONG_ROOT/LUONG_APP) để chạy harness RC2 thật; hoặc test tự chứa trong FSC; HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA) |
| RC-57 | E2E License Center ↔ app | Checkout app Lương (HAK_LUONG_ROOT/LUONG_APP) để chạy harness RC2 thật; hoặc test tự chứa trong FSC; HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA) |

## Nhóm 4 — Phụ thuộc License Center/chính sách Recovery đã chốt

| ID | Hạng mục | Điều kiện đóng |
|---|---|---|
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA); e2e trên Windows chưa chạy; khóa production chỉ cần khi bật Recovery |
| TC-50 | Quên mật khẩu quản trị bản cài | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA); e2e trên Windows chưa chạy; khóa production chỉ cần khi bật Recovery |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA); e2e trên Windows chưa chạy; khóa production chỉ cần khi bật Recovery |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA); e2e trên Windows chưa chạy; khóa production chỉ cần khi bật Recovery |
| TC-56 | E2E app và CapPhep chính thức | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA); e2e trên Windows chưa chạy; khóa production chỉ cần khi bật Recovery |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch | Cấp hàng loạt thuộc P2, chưa được phê duyệt; chủ sở hữu ký N/A cho phần batch hoặc phê duyệt triển khai |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy; không giả vờ chống  | Giới hạn offline đã chốt: không tuyên bố chống khôi phục snapshot toàn máy; giữ PARTIAL theo Expected |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | Dòng tổng hợp: cần bằng chứng đúng SHA từng app (FSC + Lương), Windows và KCS độc lập; HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; giữ PARTIAL (phạm vi QA) |

## Bảy hàng PARTIAL mới phát sinh từ NO_EVIDENCE (đợt 5)

| ID | Nhóm | Điều kiện đóng |
|---|---|---|
| LC-06 | 4 | Danh bạ trùng MST của License Center RC2 không có đường xử lý trong giao diện (hạn chế của HTML License Center); chủ sở hữu quyết định bổ sung hoặc chấp nhận |
| LC-07 | 4 | Như LC-06: chuẩn hóa MST ở issuer đã có test, phần xung đột danh bạ phụ thuộc License Center |
| LC-17 | 4 | Tính năng cấp lại hàng loạt không hỗ trợ trong 3.9.1 (grep không có trong mã); chủ sở hữu ký N/A hoặc phê duyệt triển khai |
| LC-37 | 4 | Thu hồi offline không hỗ trợ trong 3.9.1; test đã khẳng định hành vi hiện tại |
| LC-38 | 4 | Key rotation không hỗ trợ trong 3.9.1; test đã khẳng định hành vi hiện tại |
| LC-41 | 3 | Chuyển thiết bị thật trên Windows (mã máy thật); phần ngữ nghĩa offline đã có test |
| RC-59 | 3 | Chạy scripts/ci-license-upgrade.js trên Windows CI + docs/QA_NANG_CAP_390_391.md với bản cài thật; test dữ liệu 3.9.0 trên Linux đã đạt |

## Hàng đã nâng lên PASS bằng test mới (không còn trong bảng)

LC-09, LC-12, LC-13, LC-35, RC-04, RC-10, RC-14, RC-15, RC-21, RC-22.
