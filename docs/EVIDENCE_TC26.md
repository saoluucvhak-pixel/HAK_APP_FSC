# TC-26 — Excel template A/B: bằng chứng và đề xuất trạng thái

Nền: `d5f7233` (mã sản phẩm `0dc2017`). Làm cục bộ trong worktree riêng, chưa CI/KCS. Tiêu chí gốc: "Mapping/default tách biệt nếu áp dụng".
Không sửa HAK_ACCEPTANCE_MATRIX.md, HAK_PROGRESS.md, HAK_CONFORMANCE_REPORT.md: phần "Đề xuất" cuối tài liệu là nội dung để người giữ các tệp đó cập nhật.

## 1. Kiểm mã: cấu hình mapping Excel theo công ty nằm ở đâu

| Thành phần | Vị trí | Theo công ty? |
|---|---|---|
| Ánh xạ vai trò → tên tab của bản tra cứu (`tabmap`, khóa `excel:<tên file>` hoặc ID Google Sheets) | `src/lookup.js` (`Lookup.load`, `setMeta/getMeta`), bảng `meta` khóa `lk:tabmap` TRONG tệp SQLite của từng công ty | Có (mỗi công ty một tệp SQLite) |
| Liên kết Google Sheets (`sheetUrl`) | `src/main.js` `lookup:setSheet`, bảng `meta` khóa `lk:sheetUrl` trong SQLite của công ty | Có |
| Cột bắt buộc của ba tab tra cứu (HoSoKeo/HoSoRung/ToaDoRung) | `TABS` trong `src/lookup.js` (hằng số mã) | Không: giống mọi công ty |
| Bộ nạp Excel theo lô: bảng tiêu đề `H_NC`, `H_DX`, `H_PC`, bí danh `NC_ALIAS`, `PC_ALIAS`, `H_LEGACY`, cột bắt buộc `NC_REQ/DX_REQ/PC_REQ` | `ui/app/01-cau-hinh-tien-ich.js` (hằng số mã), đọc bởi `parseSheet` trong `src/docphieucan.js` | Không: tiêu đề cố định trong mã, không có cấu hình lưu theo công ty |
| Mẫu Excel (`HAK_Mau_NhanCong/DoiXe/PhieuCan.xlsx`) | `src/xlsxmau.js` (`SPECS`, `build`); duy nhất danh sách chọn "Vị trí" của mẫu nhân công lấy theo định mức của công ty đang mở (`chucDanh`) | Mẫu giống nhau; chỉ danh sách chọn vị trí theo dữ liệu công ty (đường nhân công = đường thử) |
| Danh mục đối tượng / Danh mục xe: bảng cột `HAKDoiTuong.COT`, `HAKXeDM.COT` (xe có bí danh "BKS", "Biển số xe", "Hạn kiểm định"…) | `src/doituong.js`, `src/xedm.js`; đọc sheet đầu tiên bằng `docSheetObj` ở `ui/app/30-cai-dat-danh-muc.js` | Không (hằng số mã); nhưng KẾT QUẢ nhập ghi vào `dmDoiTuong`/`dmXe` của SQLite công ty |

Kết luận kiểm mã: sản phẩm KHÔNG có giao diện/cấu hình "mẫu Excel" hay mapping cột riêng theo công ty. Mapping theo công ty chỉ có ánh xạ tab bản tra cứu (`tabmap`) và `sheetUrl`, lưu trong SQLite của công ty. Mẫu Excel và tiêu đề cột là mặc định chung của sản phẩm. Theo yêu cầu "nếu áp dụng": mapping áp dụng được ở đâu thì đã tách theo công ty; không xây tính năng mới.

## 2. Bảng đường nhập × production × mapping theo công ty × bằng chứng

| Đường nhập | Có trong production? | Mapping theo công ty? | Lưu ở đâu | Bằng chứng |
|---|---|---|---|---|
| Phiếu cân: nút "Nhập Excel" tab Vận chuyển, kéo thả, "Dán từ Excel" | Có (`panelImport` chỉ chặn nhân công/đội xe khi thiếu `testLegacyImport`) | Không (tiêu đề cố định `H_PC` + `PC_ALIAS`) | Bản nháp lô → SQLite công ty khi bấm "Lưu dữ liệu vào lô" | `tests/excel-bien-thien-tc26.test.js` (mức mô-đun, mã sản xuất); `scripts/e2e-excel-abc.js` (Electron, không đặt `HAKQN_TEST_LEGACY_IMPORT`) |
| Danh mục đối tượng: Cài đặt/Danh mục → "Nhập Excel" | Có | Không (`HAKDoiTuong.COT`) | `dmDoiTuong` trong SQLite công ty | Như trên (unit 300 dòng, e2e 200 dòng A + 60 dòng B) |
| Danh mục xe: "Nhập Excel" | Có | Không (`HAKXeDM.COT`) | `dmXe` trong SQLite công ty | Như trên (unit 300 xe, e2e 150 xe A) |
| Bản tra cứu từ Excel (`lookup:importExcel`) | Có | Có: `tabmap` theo công ty (chỉ tên tab, cột cố định) | meta `lk:tabmap` | `tests/lookup-mapping-cong-ty.test.js` (A/B và A/B/C); e2e-excel-abc (nạp trên cả ba công ty, đổi ở A) |
| Bản tra cứu từ Google Sheets (`lookup:sync`) | Có (cần Google thật; kiểm bằng máy chủ giả ở bộ e2e Google khác) | Có: `sheetUrl` + `tabmap` theo ID bảng tính | meta `lk:sheetUrl`, `lk:tabmap` | Như dòng trên; Google thật CHƯA kiểm |
| Nhân công theo lô: "Nhập Excel", "Dán từ Excel", "Tải file mẫu" | KHÔNG: chỉ khi `HAKQN_TEST_LEGACY_IMPORT=1` (bản thử) | Không | Bản nháp lô → SQLite | Hàm đọc dùng chung được kiểm ở mức hàm (unit). `scripts/e2e-mau-hai-cong-ty.js` chạy trên đường này: ĐƯỜNG THỬ, KHÔNG PHẢI BẰNG CHỨNG PRODUCTION |
| Đội xe theo lô: tương tự nhân công | KHÔNG (bản thử) | Không | như trên | Như dòng nhân công |
| Khôi phục/hợp nhất JSON, `.fscpkg` | Có | Không liên quan Excel | — | Ngoài phạm vi TC-26 |

## 3. Biến thiên Excel — hành vi thực tế (đo trên mã sản xuất)

Ký hiệu: CHẤP NHẬN = nạp đúng; TỪ CHỐI = báo lỗi, không ghi; CẢNH BÁO = vào bản nháp kèm cảnh báo nhìn thấy; NÊU = nạp nhưng thông báo nêu phần bị bỏ.

| Biến thiên | Phiếu cân (production) | Danh mục đối tượng / xe (production) |
|---|---|---|
| Tiêu đề ở dòng 1 | CHẤP NHẬN | CHẤP NHẬN |
| Dòng đệm phía trên (1, 3, 14 dòng) | CHẤP NHẬN (quét 15 dòng đầu); số dòng báo lỗi là số dòng thật trong Excel (lô trống) | Trước: xem trước 0 dòng không lý do. Nay: TỪ CHỐI "Không nhận ra cột nào ở dòng 1 (đang là: …)" (đã sửa mã, mục 5) |
| Dòng đệm 20 dòng | TỪ CHỐI "File thiếu cột: Số phiếu, Ngày cân 1, Biển số 1" | như trên |
| Đổi vị trí cột (đảo ngược) | CHẤP NHẬN, đúng từng trường | CHẤP NHẬN |
| Tên trường không dấu / HOA | TỪ CHỐI "File thiếu cột …" (không nhập sai) | Tệp đối tượng/xe: không cột nào nhận → TỪ CHỐI (đã sửa); chỉ một cột nhận ra (ví dụ "CCCD") → mọi dòng báo "Thiếu tên đối tượng", không ghi |
| Khoảng trắng thừa trong tên cột | CHẤP NHẬN (chuẩn hóa khoảng trắng) | CHẤP NHẬN (xe: dùng `trim`) |
| Tên cột cũ (bí danh) | CHẤP NHẬN ("Số phiếu cân", "Ngày cân", "Biển kiểm soát", "Cân lần 1 (kg)"…) | Xe có bí danh ("BKS", "Biển số xe") |
| Cột thừa | CHẤP NHẬN; nếu cột thừa CÓ DỮ LIỆU và tên không nhận ra (ví dụ "Đơn giá" thay ĐG_AD) trước đây bỏ thầm lặng, nay NÊU tên cột bị bỏ (đã sửa, mục 5) | CHẤP NHẬN, cột lạ bị bỏ không thông báo (khác biệt còn lại, mục 6) |
| Thiếu cột bắt buộc | TỪ CHỐI nêu đúng tên cột | Thiếu "Số BKS": dòng lỗi "Thiếu BKS"; thiếu họ tên: "Thể nhân phải có ít nhất một người" |
| Đơn vị: tấn gõ vào cột KL (kg) (25,4) | Đọc 25,4 kg = 0,025 tấn; CẢNH BÁO "dưới 500 kg … kiểm tra lại đơn vị" | — |
| Đơn vị: kg gõ vào cột tấn (25400) | Đọc 25400 tấn; CẢNH BÁO "vượt ngưỡng 60 tấn … kiểm tra lại đơn vị" | — |
| Đơn vị kèm chữ ("25,4 tấn", "25400 kg", "25 m3") | TỪ CHỐI "Khối lượng không hợp lệ" | — |
| "25.400" / "25,400" ở cột KL | 25.400 = 25400 kg; "25,400" → TỪ CHỐI (không đoán) | — |
| KL (kg) ≠ tấn; KL ≠ Cân1−Cân2; Cân1 ≤ Cân2 | CẢNH BÁO / CẢNH BÁO / TỪ CHỐI | — |
| Ngày dd/mm/yyyy, số serial Excel (mọi định dạng ô) | CHẤP NHẬN, đổi đúng (05/10/2026) | Ô ngày thật định dạng dd/mm/yyyy: CHẤP NHẬN; ô định dạng m/d/yy (mặc định Excel Mỹ), General, yyyy-mm-dd: TỪ CHỐI "không phải ngày có thật (dd/mm/yyyy)", KHÔNG đọc nhầm tháng/ngày |
| Ngày yyyy-mm-dd, d/m/yy, 31/02, trống | TỪ CHỐI từng dòng với lý do | như trên |
| CCCD dạng số mất số 0 | (nhân công) bù về 12 số | Đối tượng: TỪ CHỐI "phải gồm 9 hoặc 12 chữ số" |
| Đơn giá "1,25tr", âm | TỪ CHỐI nêu số phiếu và tên cột | — |
| Trang tính | Dùng "PHIEU_CAN", không có thì trang đầu tiên | Luôn trang đầu tiên |

Không còn trường hợp nhập sai thầm lặng sau khi sửa mục 5. Lỗi đã sửa: (a) cột có dữ liệu mà tên không nhận ra bị bỏ thầm lặng (Đơn giá, Biển số xe…), (b) Danh mục đối tượng/xe: tệp không nhận ra cột nào hiện xem trước 0 dòng không báo lý do.

### Nhập hàng loạt

- Unit (`tests/excel-bien-thien-tc26.test.js`): 600 phiếu cân → 600 bản ghi, tổng kg khớp nguồn, từng cột khớp, nạp lại cùng tệp = 600 "giữ nguyên", không nhân đôi; sửa một dòng nạp lại = 599 giữ nguyên + 1 thay đổi. 600 phiếu có 14 dòng lỗi (5 ngày sai, 3 thiếu biển số, 4 KL "abc", 2 trùng số phiếu+ngày): đúng 14 dòng bị báo, đúng số dòng Excel và lý do, không dòng đúng nào bị báo; tổng kg của dòng đúng khớp. Danh mục đối tượng 300 dòng (2 lỗi): 298 mới, lưu 298, nạp lại 298 "trùng" 0 thêm. Danh mục xe 300 dòng: 300 mới, nạp lại 300 trùng.
- e2e (Electron, đường production): A nhập 300 phiếu cân bằng nút "Nhập Excel": 300 bản ghi, tổng kg khớp, từng cột khớp; 200 đối tượng (198 mới, 2 lỗi), 150 xe; B 120 phiếu và 60 đối tượng.

## 4. A/B/C

- `tests/lookup-mapping-cong-ty.test.js` (mở rộng): hai ca A/B (cũ) và một ca A/B/C: A đổi `tabmap` (cùng khóa với B/C, khác tab) và `sheetUrl` nhiều lần; băm logic và băm byte tệp SQLite của B và C (đã đóng) không đổi; mở lại từ tệp: A giữ cấu hình mới, B/C giữ cấu hình cũ; B đổi `sheetUrl` thì A, C không đổi; B nạp lại bằng ánh xạ của chính B.
- `scripts/e2e-excel-abc.js` (mới, đăng ký trong `scripts/e2e-all.js`): ba công ty cấp phép thử trên một bản cài, KHÔNG dùng đường thử. A nhập hàng loạt (phiếu cân, đối tượng, xe) rồi đổi `sheetUrl` + nạp tra cứu Excel khác (tabmap thêm khóa): tệp SQLite B, C không đổi byte; B nhập dải CCCD trùng A: 60 "mới", không bị coi trùng, không có dữ liệu A; C không đụng gì, không có dấu A/B; khởi động lại: A, B giữ đúng dữ liệu và cấu hình riêng; C không đổi so với mốc sau lần mở C. Ghi chú: chỉ so băm byte với công ty ĐÓNG; mở một công ty tự nó ghi nhẹ vào tệp, nên mốc so sánh lấy sau lần mở.
- `scripts/e2e-mau-hai-cong-ty.js` (có sẵn): đã gắn nhãn "ĐƯỜNG THỬ, KHÔNG PHẢI BẰNG CHỨNG PRODUCTION" ở đầu tệp và dòng log.

## 5. Thay đổi mã sản phẩm (nhỏ, có test)

1. `src/docphieucan.js` `parseSheet`: trả thêm `boQua` = các cột có dữ liệu nhưng tên không nhận ra.
2. `ui/app/14-thao-tac.js` `importFile`: thông báo nạp thêm "CHÚ Ý: cột không nhận ra nên KHÔNG được nạp: “…”" và đổi mức sang cảnh báo khi có `boQua`.
3. `ui/app/30-cai-dat-danh-muc.js`: hàm mới `kiemCotNhan` gọi trước khi xem trước Danh mục đối tượng/xe: có dòng dữ liệu mà không tiêu đề nào thuộc bảng cột thì báo lỗi nêu tiêu đề đang đọc.
4. `renderer/index.html` dựng lại (`npm run build:html`).
Test: `tests/excel-bien-thien-tc26.test.js` (ca "cột CÓ DỮ LIỆU … boQua", "Danh mục đối tượng …", "Danh mục xe …"); e2e: ca "cột Đơn giá (sai tên)".

## 6. Khoảng trống và phát hiện chưa sửa (báo, không xây tính năng)

- F1. Không có cấu hình mapping/mẫu Excel riêng theo công ty (tiêu đề cột là hằng số mã). Theo tiêu chí "nếu áp dụng" thì mapping áp dụng được (tabmap, sheetUrl) đã tách theo công ty.
- F2. Nút nhập Excel nhân công/đội xe theo lô và nút tải mẫu của chúng chỉ có ở bản thử: chưa có bằng chứng production cho hai đường đó (chỉ hàm dùng chung được kiểm bằng unit).
- F3. Mẫu `HUONG_DAN` (src/xlsxmau.js, mẫu phiếu cân) viết "Phiếu có ngày không có thật làm cả file bị từ chối". Thực tế: dòng vào BẢN NHÁP kèm lỗi, "Lưu dữ liệu vào lô" bị chặn nêu số phiếu và lý do; dữ liệu đã lưu không đổi (e2e đã kiểm). Hàm `confirmImport` ở `ui/app/14-thao-tac.js` (nơi có thông báo "từ chối cả file") không còn nơi gọi. Đề nghị chủ sở hữu quyết định sửa chữ hướng dẫn; chưa sửa vì không ảnh hưởng dữ liệu.
- F4. Khi nạp nối vào lô đã có dữ liệu, số "Dòng n" trong lỗi lưu là số dòng của bản nháp (ví dụ 304, 310), không phải số dòng trong Excel. Trường `_srcRow` giữ số dòng Excel nhưng chưa hiện ở lỗi.
- F5. Tệp Danh mục đối tượng/xe có cột thừa tên gần giống (ví dụ "Hạn kiểm định lần 2") bị bỏ không thông báo (đường phiếu cân đã được sửa, đường danh mục chưa).
- F6. Trang tính: khi không có "PHIEU_CAN" dùng trang đầu tiên; tệp mẫu có thứ tự HUONG_DAN, dữ liệu, VI_DU nên không nạp nhầm VI_DU, nhưng tệp tự dựng có VI_DU đứng trước vẫn bị đọc như dữ liệu thật (đã đo; rủi ro thấp).
- F7. Ngày mơ hồ ở dạng chữ "10/05/2026" luôn hiểu là dd/mm (quy ước Việt Nam), không phát hiện được nếu nguồn là mm/dd.
- F8. Google Sheets thật chưa kiểm; bộ cài Windows tương tác chưa kiểm.
- F9. Hai xe trong cùng một lô khiến mỗi phiếu cân phải xác nhận hợp đồng đích từng dòng (`pcGanTbl`): nạp hàng trăm phiếu nhiều biển số cần thao tác từng dòng; e2e dùng một xe mỗi công ty. Không phải lỗi dữ liệu.

## 7. Kết quả chạy cục bộ (Linux, chưa có CI Windows cho các thay đổi này)

- `env -u NODE_OPTIONS npm test`: 1286 test, 1284 pass, 0 fail, 2 skipped, exit 0.
- `tests/excel-bien-thien-tc26.test.js`: 15/15 pass. `tests/lookup-mapping-cong-ty.test.js` (đã mở rộng A/B/C): pass.
- `scripts/e2e-excel-abc.js` (đường production, không đặt HAKQN_TEST_LEGACY_IMPORT): 36/36 kiểm tra đạt, exit 0; đã đăng ký trong `scripts/e2e-all.js`.
- `scripts/e2e-mau-hai-cong-ty.js` là ĐƯỜNG THỬ (HAKQN_TEST_LEGACY_IMPORT=1), không phải bằng chứng production.
- Chưa chạy CI Windows; chưa chạy toàn bộ e2e-all trên máy này.

## 8. Đề xuất trạng thái

Đề xuất: GIỮ PARTIAL (chưa đủ điều kiện PASS).
Lý do: (1) không có cấu hình Excel/mapping riêng theo công ty (chỉ tabmap/sheetUrl); (2) đường nhập nhân công/đội xe theo lô không có trong production nên không dùng làm bằng chứng; (3) bằng chứng mới chạy Linux cục bộ trên mã đã sửa, chưa CI Windows trên SHA mã mới, chưa KCS; Google thật chưa kiểm.
Điều kiện đóng: (a) chủ sở hữu xác nhận diễn giải "nếu áp dụng" = chỉ tabmap/sheetUrl theo công ty và mẫu/tiêu đề là mặc định chung (không có cấu hình mẫu riêng); (b) CI Windows xanh trên SHA mã gồm các thay đổi mục 5 với `tests/excel-bien-thien-tc26.test.js`, `tests/lookup-mapping-cong-ty.test.js` và `scripts/e2e-excel-abc.js` (đã đăng ký trong `e2e-all`); (c) KCS độc lập kiểm lại; (d) quyết định cho F2 và F3. Khi (a)–(c) đủ thì nâng PASS.
Đề xuất cập nhật dòng TC-26 trong HAK_ACCEPTANCE_MATRIX.md: thêm dẫn chiếu `tests/excel-bien-thien-tc26.test.js`, `scripts/e2e-excel-abc.js`, mở rộng `tests/lookup-mapping-cong-ty.test.js`; sửa "chỉ phủ nhân công" thành "đường production (phiếu cân, danh mục đối tượng, danh mục xe, tra cứu) đã phủ A/B/C; nhân công/đội xe theo lô chỉ ở đường thử"; ghi các số liệu hàng loạt mục 3; trạng thái giữ PARTIAL. Đề xuất ghi vào HAK_PROGRESS.md: thay đổi mã sản phẩm ở mục 5 (cần KCS và CI cho SHA mới).
