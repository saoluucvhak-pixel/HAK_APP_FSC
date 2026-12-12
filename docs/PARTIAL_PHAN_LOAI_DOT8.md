# Phân loại lại PARTIAL — đợt 8 (mỗi hàng đúng một nguyên nhân)

> Đối chiếu 12/12/2026 tại [HAK_PROGRESS](../HAK_PROGRESS.md) và [ma trận hiện hành](../HAK_ACCEPTANCE_MATRIX.md). Các bảng trong tệp này giữ số liệu và phạm vi phân loại lập vào đợt 8.

Cơ sở: 132 hàng PARTIAL trong HAK_ACCEPTANCE_MATRIX.md; phân loại cũ ở docs/PARTIAL_PHAN_LOAI_3.9.1.md. Bốn nguyên nhân: **thiếu mã** (sản phẩm hoặc công cụ ngoài chưa có chức năng), **thiếu test** (mã có, chưa có assertion trực tiếp trên tiêu chí), **thiếu bằng chứng** (mã và test đã đủ, chỉ còn chạy/lưu kết quả hoặc chờ CI trên SHA gộp), **thiếu điều kiện ngoài** (Windows thật, Google thật, ổ vật lý, artifact bản cũ, app ngoài, quyết định chủ sở hữu).

Không hàng nào được phân loại "lỗi sản phẩm": đợt này không phát hiện lỗi sản phẩm (xem EVIDENCE_PARTIAL_DOT8.md, mục quan sát).

## Tổng hợp

| Nguyên nhân | Sau đợt 8 (kể cả 21 hàng đã xử lý, ghi theo nguyên nhân còn lại) | Chỉ các hàng còn mở nếu main chấp nhận 18 đề xuất PASS |
|---|---|---|
| thiếu mã | 8 | 8 |
| thiếu test | 47 | 47 |
| thiếu bằng chứng | 22 | 4 |
| thiếu điều kiện ngoài | 55 | 55 |
| Tổng | 132 | 114 |

Ghi chú cách đếm: 18 hàng đề xuất PASS được xếp vào "thiếu bằng chứng" vì chỉ còn xác nhận CI xanh trên SHA gộp (cột thứ hai không đếm chúng). TC-10 và TC-26 do agent khác xử lý, giữ nguyên phân loại cũ (thiếu bằng chứng: chờ CI Windows), không đụng.

## Từng hàng

| ID | Hạng mục | Nguyên nhân | Điều kiện đóng cụ thể |
|---|---|---|---|
| TC-01 | 3 công ty, mở tuần tự | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-04 | License A hết hạn | thiếu test | Test Electron: A hết hạn, B/C bình thường; chuyển công ty khi A hết hạn; mốc cảnh báo UI |
| TC-05 | Lùi clock A rồi mở B; migration clock | thiếu test | Test Electron: lùi giờ trên A rồi mở B; ca migration đồng hồ từ bản chưa có đồng hồ |
| TC-06 | Gia hạn khác MST/product | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| TC-07 | Hủy/lỗi gia hạn | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| TC-08 | Update/repair thông thường | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-09 | IPC/native gọi thẳng bằng entry/view | thiếu test | Assertion audit cho lần IPC bị từ chối + ca native menu/dialog gọi thẳng |
| TC-10 | Disable/xóa/hạ quyền admin cuối | thiếu bằng chứng | Không đổi trong đợt này (agent khác đang xử lý): chờ CI Windows cho scripts/e2e-admin-cuoi.js |
| TC-13 | Crash từng pha migration | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-14 | Crash từng pha renewal | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| TC-16 | Switch khi backup/OCR/import/sync | thiếu test | E2E Electron đổi công ty khi đang backup/OCR/import/đồng bộ, assertion drain thật |
| TC-18 | Rút ổ dữ liệu ngoài | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-19 | Hết dung lượng khi backup/move/restore | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-20 | Path chồng lấn giữa hồ sơ | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-21 | Traversal/junction/symlink/UNC/case | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | thiếu test | E2E Electron gỡ/đăng ký lại hồ sơ qua giao diện |
| TC-23 | Đăng ký lại tombstone | thiếu test | E2E Electron đăng ký lại tombstone qua giao diện |
| TC-24 | Browser storage/temp/drafts | thiếu test | Rà soát và assertion cho cache Chromium, sessionStorage/IndexedDB, temp theo từng công ty |
| TC-25 | Google Sheets/OAuth | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-26 | Excel template A/B | thiếu bằng chứng | Không đổi trong đợt này (agent khác đang xử lý): chờ CI Windows cho scripts/e2e-mau-hai-cong-ty.js |
| TC-27 | Build NSIS -WX | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-28 | Silent install/argv/log | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-29 | Regression nghiệp vụ | thiếu điều kiện ngoài | Cần bản dựng 3.9.0 chạy cùng fixture để lấy baseline số liệu, rồi so với 3.9.1 |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-31 | Launcher chưa auth, entry thao tác license | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-32 | Single và chuyển account mode | thiếu test | E2E giao diện step-up khi chuyển Single/Account |
| TC-34 | Gói backup hỏng/traversal/schema mới | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| TC-35 | DB cùng MST khác databaseId | thiếu test | Test hộp thoại xác nhận admin của main.js khi mở DB cùng MST khác databaseId |
| TC-36 | DB chưa rõ binding | thiếu test | E2E Electron màn recovery khi DB chưa rõ binding |
| TC-37 | Move qua volume, crash giữa copy | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-38 | Hai tiến trình truy cập cùng DB | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-39 | Registry hỏng hoặc lockout file lỗi | thiếu test | E2E khởi động app với companies.json hỏng; ca chmod bằng user thường |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | thiếu test | Ca IPC db:save trực tiếp sửa trường khóa + assertion audit khi bị từ chối |
| TC-41 | License optional rỗng/required thiếu | thiếu bằng chứng | Chạy scripts/ci-kiem-goi-san-xuat.js trên artifact build thật và lưu kết quả (mã đã có; thiếu bằng chứng build) |
| TC-42 | Downgrade schema không hỗ trợ | thiếu test | Thêm e2e Electron: mở app với DB user_version mới hơn, khẳng định hộp thoại/màn hình hiển thị thông điệp hướng dẫn cài bản mới (tầng Store đã đủ) |
| TC-43 | Worker timeout khi switch | thiếu test | Test nhánh timeout 30 giây của doiCongTy: không báo thành công, không ép thoát |
| TC-44 | Quản trị bản cài không có admin hồ sơ | thiếu điều kiện ngoài | Windows CI/máy thật: quản trị bản cài không có admin hồ sơ |
| TC-45 | Khác MST đối tác trên phiếu cân | thiếu test | Phiếu cân có đối tác khác MST được nhập hợp lệ, không bị nhầm là owner binding |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| TC-47 | License hết hạn giữa phiên | thiếu test | Ca hết hạn giữa một giao dịch ghi dở bằng đồng hồ giả (không dùng sleep) |
| TC-48 | Fault injection registry commit, audit fail | thiếu test | Ca lỗi ghi audit trong giao dịch replaceDatabase/registry và SIGKILL đủ pha (làm được trên Linux); phần ngắt ổ/mất điện thật là Windows |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | thiếu điều kiện ngoài | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; e2e Windows chưa chạy; chỉ cần khi bật Recovery |
| TC-50 | Quên mật khẩu quản trị bản cài | thiếu điều kiện ngoài | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; e2e Windows chưa chạy; chỉ cần khi bật Recovery |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | thiếu điều kiện ngoài | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; e2e Windows chưa chạy; chỉ cần khi bật Recovery |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | thiếu điều kiện ngoài | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; e2e Windows chưa chạy; chỉ cần khi bật Recovery |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | thiếu test | SIGKILL tiến trình thật khi đang đặt mật khẩu mới (làm được trên Linux, HAKR1 QA) |
| TC-54 | Reset khi lockout hoặc license hết hạn | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| TC-56 | E2E app và CapPhep chính thức | thiếu điều kiện ngoài | HAKR1/HAKRA1 production TẮT theo chốt chủ sở hữu; e2e Windows chưa chạy; chỉ cần khi bật Recovery |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | thiếu test | Kill tiến trình thật giữa đăng ký công ty/ghi lockout (Linux, SIGKILL từng pha) |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | thiếu test | E2E hai submit đồng thời qua IPC; đổi công ty giữa lúc commit |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | thiếu test | E2E IPC từ iframe/phiên cũ/đang drain |
| TC-63 | Crash trong migration account và lockout | thiếu test | Kill tiến trình thật giữa migration account/ghi lockout (Linux, SIGKILL từng pha) |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | thiếu test | Ca gia hạn/reattach (congty:ketNoiLai) có Install Admin nhưng thiếu admin hồ sơ |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| TC-70 | Build QA và production | thiếu bằng chứng | Chạy scripts/ci-kiem-goi-san-xuat.js trên artifact build thật và lưu kết quả (mã đã có; thiếu bằng chứng build) |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | thiếu test | Ca xóa file đồng hồ ở đường GiayPhep/khởi động thường; phần khôi phục snapshot toàn máy là giới hạn offline đã chốt (xem LC-48) |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | thiếu điều kiện ngoài | Cần export Excel/PDF/template từ bản dựng 3.9.0 làm baseline để so với 3.9.1 |
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | thiếu điều kiện ngoài | Cần verifier bản phát hành trước (artifact cũ) để chứng minh tương thích golden V4 |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | thiếu mã | Issuer RC2 chấp nhận product dạng mảng một phần tử và trường thừa trong mã yêu cầu (đã ghi nhận, không khai thác được vì cấu hình ký chỉ lấy trường biết trước); siết parser ở License Center hoặc chủ sở hữu chấp nhận |
| LC-03 | Sai product/machine/request: không kích hoạt | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| LC-04 | Product ngoài danh mục: không ký | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | thiếu mã | Danh bạ trùng MST của License Center RC2 không có đường xử lý trong giao diện; chủ sở hữu quyết định bổ sung hoặc chấp nhận |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | thiếu mã | Danh bạ trùng MST của License Center RC2 không có đường xử lý trong giao diện; chủ sở hữu quyết định bổ sung hoặc chấp nhận |
| LC-08 | Đổi tên cùng MST giữ lịch sử | thiếu mã | Sổ phát hành của License Center RC2 không lưu tên công ty (chỉ MST/thời điểm): "giữ lịch sử tên" ở issuer chưa có mã; chủ sở hữu quyết định bổ sung trường tên vào sổ hoặc ký N/A |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| LC-16 | Upgrade thông thường theo policy giữ license | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| LC-17 | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | thiếu mã | Tính năng chưa hỗ trợ trong 3.9.1 (cấp lại hàng loạt / re-auth batch / thu hồi offline / xoay khóa): bổ sung mã hoặc chủ sở hữu ký N/A |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch | thiếu mã | Tính năng chưa hỗ trợ trong 3.9.1 (cấp lại hàng loạt / re-auth batch / thu hồi offline / xoay khóa): bổ sung mã hoặc chủ sở hữu ký N/A |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | thiếu test | Rà mọi ô nhập tên/ghi chú toàn bộ màn hình: không thực thi nội dung, không tải script mạng |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | thiếu mã | Tính năng chưa hỗ trợ trong 3.9.1 (cấp lại hàng loạt / re-auth batch / thu hồi offline / xoay khóa): bổ sung mã hoặc chủ sở hữu ký N/A |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | thiếu mã | Tính năng chưa hỗ trợ trong 3.9.1 (cấp lại hàng loạt / re-auth batch / thu hồi offline / xoay khóa): bổ sung mã hoặc chủ sở hữu ký N/A |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | thiếu điều kiện ngoài | Windows thật (mã máy thật / ci-license-upgrade.js với bản cài thật) |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | thiếu test | Test tổng quát: mọi mục chưa hỗ trợ báo trung thực |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | thiếu test | Assertion chiều ngược (phản hồi INSTALL_ADMIN dùng cho admin công ty) trên Electron; HAKR1/HAKRA1 production TẮT |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| LC-47 | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capability không hỗ trợ bị chặn | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy; không giả vờ chống snapshot toàn máy tuyệt đối | thiếu điều kiện ngoài | Giới hạn offline đã chốt: không tuyên bố chống khôi phục snapshot toàn máy |
| FSC-01 | Cách ly hồ sơ A/B/C | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-02 | Cách ly nguồn Google | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-03 | Chủ rừng và định danh | thiếu test | Assertion "không ép MST chủ DB lên MST đối tác" + so số bản ghi trước/sau theo fixture |
| FSC-04 | Lô rừng | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-05 | Quan hệ bảng mẹ-con | thiếu test | Truy vấn bản ghi mồ côi tổng quát trên DB thật sau mọi thao tác |
| FSC-06 | Hợp đồng khai thác | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-07 | Nhân công | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-08 | Phương tiện | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-09 | Phiếu cân Excel | thiếu test | Fixture phiếu cân cố định so từng phiếu với giá trị kỳ vọng |
| FSC-10 | Nhập phiếu lặp | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-11 | Phân bổ phiếu cân | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-12 | Phân bổ nhiều lô | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-13 | Đơn giá | thiếu điều kiện ngoài | Chủ sở hữu xác nhận chuyển đơn giá bậc→tấn/km là thay đổi cấu trúc chấp nhận được; sau đó thêm test hiệu lực theo thời điểm |
| FSC-14 | Tiền công | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-15 | Chi phí vận chuyển | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-16 | Định mức | thiếu test | Fixture định mức cố định với kết quả kỳ vọng |
| FSC-17 | Chất lượng nguyên liệu | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-18 | Checklist FSC | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-20 | Hồ sơ giấy tờ | thiếu test | Test lưu/đọc tệp giấy tờ + băm không ghi chéo công ty |
| FSC-21 | Bản nháp | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-22 | Hồ sơ đã chốt | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-23 | BM-01–BM-10 | thiếu test | So bố cục/nội dung từng biểu mẫu BM-01–BM-10 với bản chuẩn (readback) |
| FSC-24 | BM-11–BM-20 | thiếu test | So bố cục/nội dung từng biểu mẫu BM-11–BM-20 với bản chuẩn (readback) |
| FSC-25 | Xuất ZIP biểu mẫu | thiếu test | Assertion không trùng tên file trong ZIP biểu mẫu (đọc tên mọi mục ZIP trong e2e-export/e2e-taitoanbo) |
| FSC-26 | In và xuất tài liệu | thiếu test | Readback PDF/Word: số trang, số liệu, chữ ký; so băm hai lần chạy có baseline lưu |
| FSC-27 | Đồng bộ hợp đồng | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| FSC-28 | Backup/restore hồ sơ | thiếu test | Test băm khôi phục gồm tệp giấy tờ đính kèm (cùng FSC-20) |
| FSC-29 | Migration legacy HTML/SQLite | thiếu test | Test migration từ nguồn legacy HTML (legacy-html/) |
| FSC-30 | Đối chiếu tổng thể | thiếu test | Snapshot trước/sau mọi báo cáo với fixture đại diện, sai lệch có giải trình |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | thiếu test | E2E chiều ngược: phản hồi INSTALL_ADMIN vào account.resetVerify của hồ sơ công ty (HAKR1/HAKRA1 production TẮT; phạm vi QA) |
| RC-19 | Response app A dùng cho app B | thiếu test | Test tự chứa trong FSC trên issuer RC2 thật (cùng cách đợt 8 làm LC-04), không cần checkout app Lương |
| RC-25 | Hai lần submit đồng thời | thiếu test | Hai tiến trình Electron thật submit đồng thời (Linux) |
| RC-28 | Khởi động lại trong phiên recovery | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| RC-41 | Verify thành công nhưng chưa đổi mật khẩu | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| RC-43 | Renderer tự khai admin | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| RC-44 | Reset khi license hết hạn | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| RC-45 | Reset khi lockout | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| RC-46 | Reset thành công | thiếu test | E2E Electron: phiên đăng nhập cũ của tài khoản đích bị vô hiệu khi đang đăng nhập (clearAccountSession) |
| RC-48 | Reset không đổi account mode | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau | thiếu bằng chứng | Đề xuất PASS: đủ test trực tiếp + đột biến; chỉ còn xác nhận CI xanh trên SHA gộp (không thêm công việc mã/test) |
| RC-51 | Product chưa đăng ký | thiếu test | Test tự chứa trong FSC trên issuer RC2 thật (cùng cách đợt 8 làm LC-04), không cần checkout app Lương |
| RC-52 | Chưa xác minh quyền yêu cầu | thiếu test | Test tự chứa trong FSC trên issuer RC2 thật (cùng cách đợt 8 làm LC-04), không cần checkout app Lương |
| RC-53 | Vault chưa xác thực lại | thiếu test | Test tự chứa trong FSC trên issuer RC2 thật (cùng cách đợt 8 làm LC-04), không cần checkout app Lương |
| RC-54 | Lỗi ghi sổ phát hành | thiếu test | Test tự chứa trong FSC trên issuer RC2 thật (cùng cách đợt 8 làm LC-04), không cần checkout app Lương |
| RC-57 | E2E License Center ↔ app | thiếu điều kiện ngoài | Windows thật / Google thật / ổ vật lý / checkout app ngoài / chủ nghiệp vụ xác nhận (xem PARTIAL_PHAN_LOAI_3.9.1.md) |
| RC-59 | Nâng cấp từ bản production trước | thiếu điều kiện ngoài | Windows thật (mã máy thật / ci-license-upgrade.js với bản cài thật) |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | thiếu điều kiện ngoài | Cần bằng chứng đúng SHA từng app (FSC + Lương), Windows và KCS độc lập |

## Ghi chú bảo trì 12/12/2026 (working tree, chưa có CI)

Bản phân loại phía trên là lịch sử đợt 8. Với 114 PARTIAL hiện có trong ma trận, các thay đổi LC-02 (parser issuer RC2 chặn request HAK4 sai cấu trúc) và LC-08 (sổ issuer lưu tên theo từng lần cấp) đã được viết kèm test nhưng chưa chạy trên working tree/CI. Tạm chuyển hai dòng này từ **thiếu mã** sang **thiếu bằng chứng**, không coi là đã đóng. Còn 6/8 mục thiếu mã ban đầu chưa giải quyết: LC-06/07 chờ quyết định quy trình thao tác thủ công an toàn; LC-17/26 cần chủ sở hữu duyệt phạm vi batch/re-auth; LC-37/38 không tự triển khai thu hồi offline hay key rotation khi chưa có phê duyệt và ràng buộc không đổi protocol/khóa. Phân loại tạm thời trên ma trận hiện hành: **6 thiếu mã, 47 thiếu test, 6 thiếu bằng chứng, 55 thiếu điều kiện ngoài = 114**. Không thay đổi trạng thái PASS/PARTIAL; số PARTIAL đóng trong đợt này: 0.
