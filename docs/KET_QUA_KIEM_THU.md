# Kết quả kiểm thử bản nâng cấp HAKQN Desktop 1.0.0

**Commit đã kiểm thử và đóng gói:** `23a59869859ef301aa9b7b2ffb4268cf42c474bf` (nhánh `claude/magical-dijkstra-xhn2k9`, PR #1 vào `main`).
**Lượt build Windows:** [run 6 (số 43142043143)](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43142043143) — đạt.
**Artifact:** `HAKQN-Setup-23a59869859ef301aa9b7b2ffb4268cf42c474bf` (86.734.319 byte, digest zip `sha256:aa94ffd5…608ef0c`), gồm bộ cài `HAKQN-HoSoKhaiThac-Setup-1.0.0.exe` (86.737.703 byte, SHA-256 `523F6043…C928B1D`), `BUILD_INFO.txt` (ghi mã commit) và hai file kết quả kiểm tra khói.
Các commit sau đó chỉ sửa tài liệu; mã chương trình không đổi so với commit trên (workflow tự dựng lại cho commit mới, artifact có tên theo mã commit đó).

Điểm xuất phát: HEAD của PR #1 là `aae962a` (đã gồm bộ lọc, báo cáo và giao diện mới; mới hơn `34c3fba` nêu trong yêu cầu). Giữ `--publish never` trong script `dist` (commit `5d63f18`).

## 1. Tóm tắt

| Hạng mục | Môi trường | Kết quả |
| --- | --- | --- |
| `npm ci`, `npm run build:html` | Linux (máy làm việc) và Windows (CI) | đạt |
| `npm test` (kiểm thử đơn vị) | Linux (Electron 33 làm Node) | **38/38 đạt** |
| `npm run test:e2e` (Electron thật) | Linux (màn hình ảo) | **5 bộ đạt**: lưu/nhập JSON 12/12; tra cứu 33/33; tra cứu offline và ghi vào hồ sơ 16/16; xuất BM-01…BM-19 và ZIP 4/4 (29 nút, 25 file, 0 nút bị khóa); báo cáo 31/31 |
| `npm test` + `npm run test:e2e` | Windows (GitHub Actions, windows-latest) | các bước đạt (không lưu được số bài từng bộ ở bản log đã đọc) |
| Đóng gói `.exe`, kiểm tra có file | Windows (CI) | đạt (workflow báo lỗi nếu thiếu `*Setup*.exe` hoặc dưới 50 MB) |
| **Cài thật bộ `.exe` (silent) và kiểm tra khói** | Windows (CI) | đạt: cài xong, có lối tắt Start Menu “HAKQN - Hồ sơ khai thác”; pha `create` ghi 1 chủ rừng 2 rừng; đóng; pha `verify` mở lại thấy đủ hồ sơ và hiện trên giao diện; bản đã cài có bộ lọc mới (`search` có `facets`, ô lọc chủ rừng), menu Báo cáo (4 mẫu), menu Tra cứu |
| Đồng bộ Google Sheets thật | — | **chưa chạy được** (xem mục 3) |
| Mở bằng Microsoft Word thật | — | **chưa chạy được** (xem mục 6) |

Số bài e2e trên Windows và trên Linux dùng cùng mã; bản Linux có số liệu chi tiết ở trên.

## 2. Lỗi đã tái hiện và sửa

| # | Lỗi | Cách tái hiện | Sửa | Kiểm thử hồi quy |
| --- | --- | --- | --- | --- |
| 1 | `package.json` thiếu thư viện `playwright` mà các script e2e dùng: `npm ci` sạch (như CI) không chạy được `npm run test:e2e` | Build CI #3: bước e2e hỏng sau 1 giây | Khai báo `playwright-core` và đổi các script sang dùng nó | Build CI #6 chạy e2e đạt |
| 2 | Lỗi workflow: cú pháp PowerShell `$ph:` bị hiểu là tên phạm vi biến, làm hỏng bước cài và kiểm tra khói | Build CI #5 | Dùng `${ph}` | Build CI #6 |
| 3 | Bộ lọc: dấu ngoặc kép lẻ làm tìm không ra; `hd: 101` (có khoảng trắng sau dấu hai chấm) không nhận; token chỉ gồm dấu `-` loại trừ nhầm hàng loạt dòng | Truy vấn `"abc`, `hd: 101`, `-` | Chuẩn hóa truy vấn trong `src/lookup.js` | `hồi quy bộ lọc: truy vấn sai định dạng…` |
| 4 | CCCD gõ có dấu cách (`0490 0000 0002`) hoặc mất số 0 đầu (`49000000002`) không khớp | Tìm hai dạng trên | Ghép lại thành 12 số, bù số 0 | cùng bài trên |
| 5 | Ngày/khối lượng sai định dạng bị bỏ qua âm thầm; khoảng ngày ngược (từ > đến) trả 0 dòng không giải thích | `from='abc'`, `from>to`, `minTan='x'` | Trả `warns` và hiển thị cảnh báo trên giao diện | `hồi quy bộ lọc: kết hợp nhiều bộ lọc, báo cảnh báo…` |
| 6 | Báo cáo: phiếu trùng số bị cộng vào tổng nhưng không được nêu rõ | Hai rừng cùng số phiếu `P2` | **Giữ nguyên cách tính** (không tự xóa phiếu; quy tắc này đã được người phụ trách xác nhận giữ nguyên, 12/11/2026) nhưng đánh dấu cả hai dòng “Trùng số phiếu”, thêm chỉ tiêu “Phiếu trùng số” và ghi chú nêu số phiếu, số tấn đang tính | `sổ phiếu cân…` (đơn vị) và `e2e-reports` |
| 7 | Tài liệu cũ ghi xuất biểu mẫu “5/5”, thực tế có 4 kiểm tra | Đếm lại | Cập nhật số liệu | — |

Chưa phát hiện lỗi trong luồng nhập JSON, sao lưu, khôi phục, nâng cấp SQLite: các bài đã có (`nhập: skip/overwrite/both/replace`, `nâng cấp cấu trúc`, `bản P1 → hiện tại`) đạt; thêm 2 bài hồi quy: nhập thất bại giữa chừng (`replace`, `overwrite`) giữ nguyên hồ sơ từng rừng và có bản sao lưu trước; sao lưu `.sqlite` mở lại được.

## 3. Đồng bộ Google Sheets và tra cứu offline

- **Bảng thật** (`1QD_VeaUgR0_…`): tải qua liên kết công khai từ máy làm việc trả **HTTP 401** (yêu cầu đăng nhập). Không đổi quyền chia sẻ để kiểm thử. Vì vậy chưa kiểm tra được ba tab thật và chưa có file `HoSoKeo_QC.xlsx` thật để đối chiếu tiêu đề cột. Tiêu đề cột đang kiểm tra theo bảng ánh xạ (`docs/BANG_ANH_XA.md`) và file giả lập cùng cấu trúc.
- **Đăng nhập Google chỉ đọc**: đã bổ sung (`src/google-auth.js`, OAuth 2.0 PKCE, quyền `drive.readonly`, mã làm mới lưu mã hóa bằng DPAPI khi có). Kiểm thử bằng máy chủ Google giả trên localhost, 9 bài: PKCE, quyền chỉ đọc, mã hóa khi lưu, khởi động lại dùng mã đã lưu, đăng xuất xóa mã, từ chối cấp quyền, sai `state`, hết thời gian, token hết hạn giữa chừng (làm mới 1 lần), 403/404/hạn mức/500, bị thu hồi, mất mạng, nội dung không phải bảng tính; và nạp đủ 3 tab vào bản tra cứu. **Chưa chạy với Google thật**: cần “OAuth client ID” loại Desktop app do chủ dự án tạo, xem `docs/GOOGLE_OAUTH.md`.
- Chỉ thay bản tra cứu khi đủ 3 tab và đủ cột bắt buộc; thiếu tab/cột, tải về không phải bảng tính, mất mạng, hết phiên, thiếu quyền đều giữ bản cũ và báo nguyên nhân (đã kiểm thử đơn vị và e2e). Đóng và mở lại app (đồng bộ trỏ vào cổng đóng) vẫn tra cứu offline được.
- **Bộ lọc**: theo tab, tên có dấu/không dấu, CCCD (kể cả số 0 đầu), mã hợp đồng, số phiếu, biển số, khoảng ngày, khoảng khối lượng, kết hợp nhiều bộ lọc, xóa bộ lọc, truy vấn sai định dạng (14 dạng) — đạt. Tốc độ 15.000 dòng: 55–75 ms.
- **Ghi vào hồ sơ** (e2e): tạo rừng mới từ kết quả; điền vào rừng đang mở; hợp đồng nhiều rừng hiện lựa chọn; diện tích hai nguồn khác nhau buộc chọn; nhiều điểm GPS; m² → ha; kg → tấn khi cột tấn trống (2.000 kg = 2 tấn); phiếu lệch tấn/kg hoặc thiếu ngày không chọn được; biển chưa ghép hoặc chưa có trong danh sách xe không chọn sẵn; chỉ trường và phiếu đã chọn được ghi; nhập lại cùng nguồn không sinh phiếu trùng; dòng thiếu CCCD báo rõ.

## 4. Bốn báo cáo (Word + Excel)

`scripts/e2e-reports.js` (Electron, dữ liệu giả lập: 2 rừng cùng chủ, phiếu trong và ngoài kỳ, phiếu trùng số, rừng thiếu hồ sơ), 31 kiểm tra đạt: số bảng, số dòng, nội dung từng ô và các chỉ tiêu khớp nhau giữa màn hình xem trước, Word và Excel; cột số trong Excel là số thật (tổng cột = 31,75 tấn); kỳ 01/01–28/02/2026 loại phiếu ngoài kỳ (4 chuyến, 31,75 tấn); kỳ sai (từ > đến) báo lỗi và không xuất file.

**Quy tắc phiếu trùng số (đã xác nhận giữ nguyên, 12/11/2026):** vẫn tính vào tổng, hệ thống không tự xóa hay gộp phiếu; cả hai dòng được đánh dấu “Trùng số phiếu” và báo cáo nêu rõ số phiếu, số tấn đang tính. Người dùng tự kiểm tra rồi sửa hoặc xóa phiếu nhập trùng ở tab Vận chuyển. Quy tắc này chưa dựa trên đặc điểm số phiếu của nhà máy (số có duy nhất không, có lặp theo năm không); nếu có thông tin đó thì có thể chặt hơn.

## 5. Biểu mẫu BM-01…BM-19, ZIP, tiền công, cước

- Xuất đủ BM-01…BM-19 và ZIP 24 file `.docx` trong Electron (4/4).
- Các hàm tính tiền công, cước vận chuyển, làm tròn và dựng biểu mẫu (`payrollPlan`, `payVC`, `buildFiles`, `docHDLD`, `docXNKLVC`, `checkPC`, `fmtT`) được so từng hàm với bản HTML gốc: **giống hệt**. Chưa chạy so sánh số liệu xuất ra từ hai bản bằng dữ liệu thật.

## 6. Việc chưa chạy được và bước xác minh còn lại

| Việc | Nguyên nhân | Bước xác minh |
| --- | --- | --- |
| Cài trên máy Windows thật của người dùng, mở từ Start Menu, ngắt mạng thật | Môi trường làm việc là Linux; việc cài chạy trên runner Windows của GitHub (có lối tắt Start Menu, nhưng không mở qua lối tắt; luôn có mạng) | Tải artifact, cài, mở từ Start Menu, tắt mạng, tạo chủ rừng 2 rừng, đóng và mở lại; thử Báo cáo và Tra cứu |
| Nâng cấp từ bản cài cũ | Chưa có bộ cài cũ tương ứng | Cài bản cũ, nhập dữ liệu thử, cài đè bản mới; kiểm tra hồ sơ còn nguyên (đã có kiểm thử nâng cấp cơ sở dữ liệu v1 → hiện tại ở mức đơn vị) |
| Đồng bộ Google Sheets thật, ba tab thật, đối chiếu `HoSoKeo_QC.xlsx` | Bảng yêu cầu đăng nhập; chưa có OAuth client ID và file thật | Cấu hình theo `docs/GOOGLE_OAUTH.md`, đăng nhập bằng tài khoản được cấp quyền, “Đồng bộ ngay”; nhập thử `HoSoKeo_QC.xlsx` bằng “Nhập bản Excel” |
| Mở bằng Microsoft Word thật (tiếng Việt, bảng, ngắt trang, chữ ký) | Không có Word; chỉ dựng bằng LibreOffice (báo cáo 1–2 trang, không trang trắng) | In thử và mở bộ BM và 4 báo cáo trên Word |
| Tài liệu không có số bài e2e từng bộ trên Windows | Log đã đọc chỉ ghi các bước đạt | Mở log của [run 6](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43142043143) bước “Kiểm thử đầu-cuối (Electron)” |

Dữ liệu dùng trong test và artifact là dữ liệu giả lập; không có dữ liệu thật hay thông tin xác thực trong repo, bộ cài hay log.

## 7. Đợt bổ sung: dùng các repository HAK dùng chung (chưa phát hành, nhánh `claude/magical-dijkstra-xhn2k9`)

Nguồn đã đọc và áp dụng (bản sao nguyên văn trong `ui/vendor/`, ghi commit nguồn): HAK-Enterprise-Design-System `69ac08a`, HAK_SMART_FILTER `5181681`, HAK_ACCOUNTING_REPORT_STANDARD `a5833a9`; công cụ quét `hak_code_quality_test` `b78d9b2` (chạy trong CI, không đưa vào ứng dụng); `hak_ai_skills` chỉ được sao chép, chưa dùng.

| Hạng mục | Kết quả (Linux, máy làm việc) |
| --- | --- |
| `npm test` | **54/54 đạt** (thêm: kiểm thử gốc của Smart Filter và tương phản WCAG AA của token luxe chạy lại trên bản sao; cha–con ở backend; báo cáo theo chuẩn kế toán) |
| `npm run test:e2e` (Electron thật) | **đạt cả 5 bộ**: lưu/nhập JSON; tra cứu 33; tra cứu offline, ghi vào hồ sơ, **cha–con và Smart Filter 26**; xuất BM và ZIP; **báo cáo 47** (thêm báo cáo cha–con, đơn vị tính, thời điểm lập, nhóm dòng, bộ lọc tự động) |
| Quét `hak_code_quality_test` | 25 file, 0 lỗi, 2 cảnh báo file dài (`ui/app.src.html`, `package-lock.json`); mã JavaScript trong HTML đã được đọc cú pháp |
| Windows CI (PR #3, commit `334ea82`, [run 13](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43154598098)) | **đạt**: `npm ci`, build, unit, trọn bộ e2e Electron, đóng gói, cài thật `.exe` và kiểm tra khói 2 pha (5 báo cáo, bộ lọc, hai rừng còn nguyên sau khi đóng và mở lại); job quét chất lượng mã đạt. Artifact `HAKQN-Setup-334ea821aad1c22002f286c8f341588335a7c0f1` (86.745.504 byte). Lượt trước (commit `445b59c`) hỏng ở kiểm tra khói do điều kiện cũ đòi đúng 4 báo cáo, đã sửa |

Đã kiểm tra: cha–con (chủ rừng = tổng rừng = tổng phiếu; hợp đồng trùng số khác CCCD không lẫn; chọn dòng đổi khung chi tiết; kết hợp bộ lọc; “Chọn để ghi vào hồ sơ” mở đúng màn hình ghi); chip điều kiện và dòng phạm vi lọc cùng một chuỗi; lưu, mở, xóa bộ lọc đã lưu; Excel ô số/ngày thật, chống chèn công thức, bộ lọc tự động, outlineLevel; định dạng số khớp `formatNumber` của chuẩn trên 11 giá trị × 3 mức chữ số thập phân.

Tràn ngang: đã đo ở 1366×768 và 1920×1080, sáng và tối, 5 màn hình (tổng quan, mở rừng, tra cứu bảng phẳng, tra cứu cha–con, báo cáo cha–con): 20 tổ hợp đều không tràn trang và không tràn khung hộp thoại; ảnh chụp mới xem bằng mắt một số tổ hợp, chưa chụp từ Electron cho đủ 8 kết hợp màu/chế độ của design system (ứng dụng mới dùng chủ đề luxe). Chưa kiểm tra / giới hạn: Excel chưa cố định hàng tiêu đề và vùng in (thư viện Excel hiện dùng không hỗ trợ); chưa có PDF; chưa thử trên Microsoft Word và máy Windows thật. Khối lượng tấn hiển thị 3 chữ số thập phân (cấu hình theo cột, nằm trong khoảng 0–6 của chuẩn) vì phiếu cân ghi kg.

### Bảng màu (commit `fb7e455`, [run 14](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43155177790): Windows CI đạt)
- Windows CI: `npm ci`, build, unit, trọn bộ e2e Electron (gồm e2e bảng màu), đóng gói, cài thật `.exe`, kiểm tra khói 2 pha và quét chất lượng mã đều đạt. Artifact `HAKQN-Setup-fb7e45501816fc97bb883c3af0cfbf8b149e3095` (86.746.930 byte, digest zip `sha256:37a0dd5f…25248c220`).
- `tests/skins.test.js`: 4 bảng màu × sáng/tối, chữ đạt AA ≥ 4,5:1 (mô phỏng đúng thứ tự chồng lớp CSS; test này đã bắt được lỗi chữ phụ chế độ tối của neutral và champagne, đã sửa).
- `scripts/e2e-skins.js` (Electron thật): 72 kiểm tra đạt: áp dụng đúng 4 bảng màu × sáng/tối × 1366×768 và 1920×1080; 4 màu thanh trên cùng, 4 màu nền, 4 màu nút chính khác nhau; không tràn ngang ở tổng quan, hồ sơ rừng, báo cáo cha–con; nhớ lựa chọn sau khi mở lại; không đổi dữ liệu hồ sơ. Đã xem ảnh chụp tổng quan của cả 8 tổ hợp.
- Giới hạn: **neutral và champagne là giá trị tự định nghĩa**, chưa được design system xác nhận. “Classic” được hiểu là chủ đề xanh ngọc (teal) theo tài liệu design system; nếu cần một bảng màu xanh ngọc/ngọc lục bảo khác thì cần thêm giá trị màu.

### Hai hình thức hợp đồng, cơ sở tính đơn giá và Giấy ủy quyền BM-20 (commit `b1e2163`, [run 18](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43160776847): Windows CI đạt; bộ cài mới nhất xem mục vận chuyển bên dưới)
Quy tắc nghiệp vụ do người phụ trách nêu: (1) **Giao khoán**: ký với Tổ trưởng, có giấy ủy quyền của nhân công cho Tổ trưởng; tính theo tấn hoặc ha; đơn giá khoán từng vai trò; sản lượng chia đều. (2) **Trực tiếp**: chủ rừng ký với tất cả nhân công; tính theo tấn hoặc ngày công; sản lượng chia đều, đơn giá theo vai trò. Người phụ trách chốt thêm: **một Giấy ủy quyền do tất cả công nhân ký**, thay hợp đồng lao động riêng từng người ở giao khoán; mẫu soạn theo quy định pháp luật.
- Thay đổi: cơ sở tính `ha` (giao khoán) và `ngày công` (trực tiếp) tách theo hình thức; đơn giá từng vai trò cho cả tấn, ha, ngày công (`donGiaTan`, `donGiaHa`, `donGiaNgay`); `payRows()` dùng chung cho BM-01, BM-08, BM-14; BM-01 liệt kê đơn giá theo vai trò và cách chia đều; BM-08 gồm cả Tổ trưởng; BM-14 thành tiền = tổng theo vai trò; BM-03 chỉ còn ở hình thức trực tiếp; **BM-20 Giấy ủy quyền** mới (một giấy, danh sách công nhân ký, căn cứ Bộ luật Dân sự 2015 và Điều 18 Bộ luật Lao động 2019); đã bỏ ô “Đơn giá khoán” ở Thông tin rừng.
- **Số tiền thay đổi so với trước**: tiền khoán giao cho cả tổ trước đây là một đơn giá chung × toàn bộ khối lượng; nay là tổng (phần chia đều × đơn giá vai trò). Hồ sơ cũ chỉ có đơn giá ở Thông tin rừng: ô Tổ trưởng (đ/tấn) tự điền giá cũ, nhưng tổng tiền khoán vẫn tính theo cách mới.
- `scripts/e2e-hopdong.js` (Electron thật): **23 kiểm tra đạt**: giao khoán chỉ có tấn và ha; BM-01, BM-08, BM-14 theo tấn (200 tấn / 4 người = 50 tấn/người) và theo ha (2,5 ha / 4 người = 0,625 ha/người) khớp số tiền kỳ vọng tính độc lập; BM-20 có căn cứ, một danh sách đúng số công nhân (không có Tổ trưởng) và không cho ủy quyền lại; gói “tất cả” giao khoán có BM-20 và không có BM-03; trực tiếp theo ngày công và theo tấn, có đủ BM-03 cho mọi nhân công và không có BM-20; đổi hình thức thì cơ sở tính hợp lệ; hồ sơ cũ giao khoán + ngày công bị báo lỗi; người dưới 18 tuổi thì không xuất được Giấy ủy quyền.
- Cập nhật `e2e-export`: giao khoán nay có BM-20 thay BM-03 (26 nút, 22 file). `npm test` 63/63, 9 bộ e2e đạt trên Linux. Đã xem ảnh bản Word BM-20 (3 trang, dựng bằng LibreOffice).
- **Pháp lý chưa được xác minh bởi người có chuyên môn**: căn cứ Điều 18 Bộ luật Lao động 2019 (nhóm người lao động từ đủ 18 tuổi ủy quyền cho một người trong nhóm; kèm danh sách họ tên, ngày sinh, giới tính, nơi cư trú, chữ ký; không được ủy quyền lại) và các điều về đại diện, hợp đồng ủy quyền của Bộ luật Dân sự 2015 được tra qua các trang tư vấn pháp luật, **chưa đối chiếu văn bản gốc**. Điều 18 áp dụng cho công việc theo mùa vụ hoặc có thời hạn dưới 12 tháng; phần mềm không tự kiểm tra điều kiện này. Mẫu cần luật sư hoặc người phụ trách duyệt trước khi dùng chính thức.
- Chưa kiểm tra: mở bằng Word; so số liệu xuất ra với bản HTML gốc bằng dữ liệu thật; công chứng/chứng thực Giấy ủy quyền (phần mềm không yêu cầu).

### Đơn giá vận chuyển: hai cách tính cố định và tấn/km (Windows CI: [run 19](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43161528692), commit `12304d0`): `npm ci`, build, unit, trọn bộ e2e Electron (gồm e2e hợp đồng và vận chuyển), đóng gói, cài thật `.exe`, kiểm tra khói 2 pha và quét chất lượng mã đều đạt. Artifact `HAKQN-Setup-12304d0b3204db1bb4137bc1af4bf28c003eaced` (86.749.295 byte, digest zip `sha256:1b1aa825…5dc02c`).)
- Yêu cầu của người phụ trách: duy trì 2 đơn giá vận chuyển: (1) cố định, (2) tấn/km. Trước đây còn cách thứ 3 “tấn theo bậc cự ly”; đã gỡ khỏi giao diện, cách tính và kiểm tra dữ liệu. Hồ sơ cũ còn chọn cách đó bị báo cần chọn lại (không tự đổi số tiền), dữ liệu bậc cũ giữ nguyên.
- `scripts/e2e-vanchuyen.js` (Electron thật): **22 kiểm tra đạt**: ô chọn chỉ còn 2 cách; chỉ hiện ô giá của cách đang chọn; tấn/km 1.000 × 45 km = 45.000 đồng/tấn và cố định 52.000 đồng/tấn thể hiện đúng ở hợp đồng vận chuyển (BM-04); tiền từng xe ở BM-10 khớp khối lượng theo phiếu cân (tính độc lập từ file thử) × đơn giá; cố định không cần cự ly, tấn/km thì cần; báo lỗi khi nhập không phải số hoặc chưa nhập giá; hồ sơ cũ theo bậc: bị báo, không xuất được, chọn lại thì tính được và dữ liệu bậc cũ không mất.
- `npm test` 63/63; 10 bộ e2e đạt trên Linux. Chưa kiểm tra: so số liệu với bản HTML gốc bằng dữ liệu thật; mở bằng Word.


## 8. Bản 1.1.0: công ty mua hàng, điểm đến vận chuyển, sửa lỗi ngày (nhánh `claude/magical-dijkstra-xhn2k9`)
Đã chạy trong môi trường Linux (Electron thật dưới xvfb): `npm test` 78 bài đạt; `scripts/e2e-congty.js` đạt (2 rừng/2 công ty, đóng–mở lại, BM-04/09/10, đổi công ty, sửa danh mục giữ bản chụp, nơi giao khác, hồ sơ cũ nhập tay); các e2e cũ chạy lại. Nâng cấp SQLite v2→v3 có sao lưu, kiểm bằng CSDL v1.0.0 thật (`tests/fixtures/hakqn_v1_0_0.sqlite`): hồ sơ cũ (điểm đến nhập tay, cước “theo bậc”, phiếu 31/02/2026) giữ nguyên dữ liệu; rừng R-CU2 (cước theo bậc) phải chọn lại cước.
**Chưa kiểm:** mở BM-04/BM-20 bằng Microsoft Word thật; cài đè lên bản 1.0.0 đã cài trên máy Windows thật; đồng bộ Google Sheets thật (cần tài khoản được cấp quyền). Kết quả CI Windows xem ở PR.

## 9. Bản 1.2.0: sửa ghi đè khi khôi phục, sao lưu/khôi phục theo lô rừng
Lỗi gốc (đối chiếu với `acf1490`): `applyImport` + `overwrite` gán `next.rs[hit] = {...o}` nên thay CẢ hồ sơ chủ; file chỉ có lô A thì lô B của chủ bị xóa khi lưu. Đã tái hiện bằng `tests/lorung.test.js` (ghi đè chỉ giữ lô A) rồi sửa: nhận diện trùng dùng chung `src/lorung.js` (`planImport`) cho xem trước và ghi.
Đã chạy trên Linux (Electron thật dưới xvfb, proxy trỏ cổng chết nên mọi thao tác chạy khi không có mạng): `npm test` 91/91; toàn bộ `npm run test:e2e` đạt, gồm `scripts/e2e-lorung.js`:
- xuất riêng A, sửa A và B, khôi phục A (mặc định giữ; thay đúng A): A về đúng bản sao lưu, B và chủ khác giữ nguyên, có sao lưu SQLite tự động;
- cùng ca qua nhập bản sao lưu toàn bộ cũ với “Ghi đè”; “Thay toàn bộ” hỏi xác nhận nêu rõ phạm vi;
- chuyển A sang cơ sở dữ liệu mới: số bản ghi, tổng tấn 21,75, số tiền BM-10 và điểm đến BM-04 giống bản gốc; nhập lại cùng file không đổi gì;
- mã lô trùng dưới chủ khác, chủ lạ mà mã lô đã có, file không phải JSON/bị sửa/sai phiên bản/thiếu mã lô, bản sao lưu toàn bộ đưa nhầm vào luồng lô (và ngược lại): báo lỗi, dữ liệu không đổi;
- lỗi giữa giao dịch (trigger SQLite giả lập lỗi): hoàn tác toàn bộ (unit test);
- ngày: nhập Excel 31/02/2026 bị chặn kèm số phiếu và lý do, 29/02/2028 được nhận; phiếu cũ sai ngày có ô sửa (29/02/2026 bị từ chối, 29/02/2028 nhận). Sửa kèm: thông báo “Chưa sửa phiếu…” trước đây bị mất do render hai lần.
**Chưa kiểm:** hộp thoại lưu/mở file thật của Windows (e2e dùng biến môi trường thay hộp thoại); chuyển lô sang một tài khoản Windows/máy thật khác; mở BM-04/BM-20 bằng Microsoft Word; Google Sheets thật. Kết quả CI Windows của commit này xem ở PR.

## 10. Chỉnh theo yêu cầu: phần mềm dùng cho MỘT công ty
Bỏ danh mục nhiều công ty (danh sách, tìm kiếm, thêm/xóa, tạo nhanh, chọn công ty theo rừng). Còn **một hồ sơ Công ty mua hàng** và mỗi rừng chỉ chọn **địa chỉ giao** của công ty đó; bản chụp địa chỉ theo rừng, kiểm tra thay đổi, BM-04/09/10 và Sổ phiếu cân giữ nguyên cách hoạt động. Lưu trữ vẫn dùng bảng `companies` (một dòng), nên không cần đổi cấu trúc SQLite và dữ liệu ở bản 1.1/1.2 vẫn mở được (nếu có nhiều dòng thì dùng dòng đầu theo tên). `scripts/e2e-congty.js` viết lại cho mô hình này (đạt).

## 11. Bản 1.3.0: mã lô duy nhất, “Giữ cả hai”, hoàn thiện khôi phục lô, kiểm tra trước khi xuất
Lỗi tái hiện ở `acf1490`/`057242c`: “Giữ cả hai” tạo ID mới nhưng giữ mã lô; sao lưu lô nhân bản rồi khôi phục trên cùng máy thì ID và mã chỉ về hai lô khác nhau. Đã sửa bằng quy tắc mã lô duy nhất (`maTrung`, `src/lorung.js`) dùng chung ở xem trước, lúc ghi, form lô, tạo lô và nhập sao lưu; mã mới do người dùng xác nhận, nhân công/xe/phiếu cân đổi theo mã.
Đã chạy trên Linux (Electron thật dưới xvfb, proxy trỏ cổng chết = không có mạng): `npm test` 95/95; toàn bộ `npm run test:e2e` đạt, gồm `e2e-malo` (giữ cả hai → mã mới → sao lưu lô mới → khôi phục đúng lô mới; mã trùng bị từ chối ở xem trước và lúc ghi; mã trùng dữ liệu cũ liệt kê đủ và giữ nguyên đến khi đổi mã; thiết lập dùng chung khác máy đích; màn hình kiểm tra trước khi xuất), `e2e-lorung` (thêm so sánh tiền công BM-01, cước BM-10, BM-04, tổng tấn khi chuyển lô sang hồ sơ mới) và `e2e-nangcap` (mở BẢN SAO cơ sở dữ liệu do mã v1.0.0 tạo: sao lưu trước nâng cấp, dữ liệu cũ đủ, địa chỉ nhập tay còn hiển thị và chỉ đổi sau xác nhận, tra cứu ba tab còn nguyên).
CI Windows có thêm bước **nâng cấp từ bộ cài thật v1.0.0**: tải bộ cài từ Release v1.0.0 (kiểm mã băm công bố), cài, mở bản 1.0.0 để nó tạo cơ sở dữ liệu, đặt dữ liệu giả lập do mã v1.0.0 tạo, cài đè bản mới, chạy `HAKQN_SMOKE_PHASE=upgrade` kiểm tra dữ liệu (xem kết quả ở PR). Giới hạn: bản 1.0.0 không có chế độ chạy tự động nên dữ liệu thử được đặt vào hồ sơ người dùng bằng file cơ sở dữ liệu của v1.0.0, không nhập qua giao diện v1.0.0.
**Chưa kiểm:** hộp thoại lưu/mở file thật của Windows; chuyển lô sang một máy/tài khoản Windows khác thật; đồng bộ Google Sheets thật (không có tài khoản/OAuth được cấp quyền trong môi trường này); mở BM-04 và BM-20 bằng Microsoft Word (không có Word).

## 12. Bản 1.4.0: file Excel mẫu chuyên nghiệp có hướng dẫn, viết lại hướng dẫn sử dụng
- **File mẫu** (nhân công, đội xe, phiếu cân) do `src/xlsxmau.js` tạo bằng OOXML thuần: 3 trang tính `HUONG_DAN` (mục đích, các bước, mô tả từng cột gồm bắt buộc/định dạng/ví dụ/lưu ý, quy tắc kiểm tra, lỗi thường gặp), trang dữ liệu (tiêu đề đúng như phần mềm đọc, tô màu cột bắt buộc, cố định dòng tiêu đề, bộ lọc, danh sách chọn, ô gợi ý theo cột, cột văn bản giữ số 0 đầu CCCD) và `VI_DU` (dữ liệu giả, không bị đọc). Trang dữ liệu để trống nên không lẫn dòng ví dụ khi nạp.
- **Kiểm thử:** `tests/xlsxmau.test.js` (tên và thứ tự cột trùng đúng `H_NC/H_DX/H_PC` trong ứng dụng, cột bắt buộc khớp bộ nạp, XML đúng cú pháp, định dạng, danh sách chọn); mở thử bằng openpyxl và LibreOffice (chuyển PDF, xem hình); `scripts/e2e-mau.js` tải mẫu bằng nút trong ứng dụng, chép dòng ví dụ sang trang dữ liệu và nạp lại thành công cho cả ba mẫu (CCCD giữ số 0 đầu, 29/02/2028 được nhận, khối lượng “25,4” đọc đúng).
- **Chưa kiểm:** mở file mẫu bằng Microsoft Excel thật (đã kiểm bằng LibreOffice và openpyxl); phần hộp gợi ý/danh sách chọn hiển thị đúng trong Excel cần xác nhận khi dùng thử.
- **Hướng dẫn sử dụng** viết lại hoàn toàn (`docs/HUONG_DAN.md` và hộp **❓ Hướng dẫn** trong phần mềm) theo quy trình làm việc: cài đặt, 8 bước, chủ rừng và lô (mã lô duy nhất), nhân công và hợp đồng, vận chuyển và địa chỉ giao, file mẫu, tra cứu Google Sheets, kiểm tra trước khi xuất, xuất hồ sơ và báo cáo, sao lưu/khôi phục (toàn bộ và theo lô), nâng cấp, quy tắc dữ liệu, xử lý sự cố, lưu ý trước khi dùng chính thức.
- **CI bản 1.3.0 ([run 24](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43177085503)) KHÔNG đạt:** kiểm thử đơn vị, toàn bộ e2e trên Windows (gồm `e2e-malo`, `e2e-nangcap`, `e2e-lorung`) và đóng gói đều đạt; bước “Cài bộ .exe và kiểm tra khói” lỗi ngay khi chạy bộ cài (mã thoát -1073741819, 0xC0000005, 3 giây), nên các bước sau (kể cả bước nâng cấp từ bộ cài thật v1.0.0) bị bỏ qua. Cùng bước này đã đạt ở run 22 và 23; xem kết quả bản 1.4.0 ở PR.

## 13. Bản 1.4.1: cự ly nhập ngay ở tab Vận chuyển; số hợp đồng, ngày ký hợp đồng của chủ rừng
- **Cự ly tấn/km:** chỉ nhập ở **một chỗ**: tab Thông tin rừng, ô “Cự ly vận chuyển (km)”. Tab Vận chuyển chỉ hiện lại số km (khi chọn tấn/km) kèm nút mở nhanh tab Thông tin rừng (đã gỡ ô nhập thứ hai theo yêu cầu).
- **Chủ rừng:** bỏ ô ngày sinh (hồ sơ cũ vẫn giữ giá trị đã lưu, không còn in; các biểu mẫu có khối thông tin chủ rừng (bên A, người cam kết) không còn dòng “Sinh năm”); thêm **Số hợp đồng** và **Ngày ký hợp đồng** (tùy chọn, ngày phải có thật). Ngày ký là ngày ký mặc định của biểu mẫu khi ô “Ngày ký hợp đồng” ở tab Xuất hồ sơ để trống; in dòng “Căn cứ Hợp đồng số … ký ngày …” ở BM-01, BM-04 và ở BM-17. Tra cứu Google Sheets điền hai trường này từ “Mã hợp đồng” và “Ngày ký hợp đồng” của tab HoSoRung_QC.
- **Kiểm thử:** `scripts/e2e-hopdongso.js` (form chủ rừng, ngày 31/02/2026 bị từ chối, nội dung BM-01, ô cự ly ở tab Vận chuyển) đạt; cập nhật các e2e cũ dùng form chủ rừng; `npm test` 104/104; toàn bộ `npm run test:e2e` đạt.
- **Giả định cần xác nhận:** số hợp đồng và ngày ký đặt ở cấp **chủ rừng** (thay vị trí ngày sinh); nếu cần theo từng lô (một chủ có nhiều hợp đồng) thì chuyển sang thông tin lô.

## 14. Bản 1.4.5: số hợp đồng và năm trong biểu mẫu; kiểm thử cài đè 1.4.x; chẩn đoán CI
- **Lỗi biểu mẫu đã sửa:** số hợp đồng và dòng ngày ghi cứng “2026” (`/2026-KT`, `/2026-UQ`, `/2026-NTTL`, `/2026-HĐVC`, `/2026-XNKL`, `/HĐLĐ/2026`, “năm 2026”, “…/…/2026”, “Tháng …/2026”). Quy tắc dùng chung nằm ở `src/hopdong.js` và áp dụng cho BM-01, BM-04, BM-09, BM-10, BM-14, BM-20 (xem hướng dẫn mục 9): số đầy đủ giữ nguyên; chỉ nhập phần số thì năm lấy từ ngày ký của chính hợp đồng; thiếu ngày thì để trống năm và nêu trường cần bổ sung. Tab Xuất hồ sơ có khung xem trước số đầy đủ (cập nhật khi gõ) và thêm ô “Giấy ủy quyền: ngày lập” (trước đây mã đã dùng ngày này nhưng chưa có ô nhập).
- **Kiểm thử:** `tests/hopdong.test.js` (năm 2026, 2027, thiếu ngày, ngày không có thật, số đã có hậu tố, ba biểu mẫu cùng số); `scripts/e2e-sohd.js` xuất BM-01, BM-14, BM-20, BM-04 thật và đối chiếu số in với xem trước; chuyển thử BM-01, BM-04, BM-14, BM-20 sang PDF bằng LibreOffice (không phải Microsoft Word).
- **Cài đè từ 1.4.x:** `tests/fixtures/hakqn_v1_4.sqlite` (một chủ hai lô A và B: điện thoại, số và ngày ký hợp đồng, địa chỉ giao, cước tấn/km và cố định, nhân công, xe, phiếu cân, bản tra cứu) do `scripts/make-v14-fixture.js` ghi bằng lớp lưu trữ của mã hiện tại (cấu trúc v3 không đổi từ 1.2.0, nên bản 1.4.0 mở được; các trường điện thoại và số hợp đồng chỉ được thử “giữ nguyên qua cài đè”). `scripts/e2e-nangcap2.js`: dữ liệu còn đủ, sao lưu A → sửa A → khôi phục A (B và chủ giữ nguyên), “Giữ cả hai” có mã mới, khôi phục A trên hồ sơ mới khi mất mạng (nhân công, xe, phiếu cân, tổng tấn, tiền công BM-01, tiền cước BM-10, địa chỉ giao BM-04) cho máy đích chưa có Công ty mua hàng và máy đích có công ty khác, tra cứu offline từ bản đã lưu.
- **CI Windows:** thêm bước nâng cấp từ bộ cài THẬT v1.4.0 (tải từ Release, kiểm mã băm, cài, mở để tạo dữ liệu, đặt dữ liệu thử, cài đè bản mới, `HAKQN_SMOKE_PHASE=upgrade14`).
- **Lỗi cài đặt ngắt quãng ở CI:** [run 24](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43177085503) (bản 1.3.0) và [run 31](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43184893670) (bản 1.4.4, commit `5c422e9`) cùng lỗi ngay khi chạy bộ cài (mã thoát -1073741819 = 0xC0000005, khoảng 3 giây), trong khi các run 22, 23, 25, 26, 32 đạt và [run 32](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43185371743) dựng cùng commit `5c422e9` với run 31 vẫn đạt. Nghĩa là cùng mã nguồn có lần đạt, có lần lỗi; log cũ chỉ có mã thoát nên **chưa xác định được nguyên nhân** (nghi lỗi ngắt quãng của máy chạy hoặc bộ cài NSIS, chưa chứng minh). Theo yêu cầu, chỉ thêm chẩn đoán, không sửa bộ cài hay che lỗi bằng chạy lại: bước cài ghi `diag/install-<tag>.txt` (mã thoát, mã thoát dạng hex, phiên bản, commit, kích thước, SHA-256, thời gian, nội dung thư mục cài); khi một bước thất bại, thu thập nhật ký sự cố Windows, thông tin máy, tiến trình, thư mục tạm của bộ cài, bản ghi sự cố và tải lên artifact `install-diagnostics-<sha>-run<id>`.

## 15. Bản 1.4.7: in hồ sơ làm hai đợt
- **Nhu cầu:** đã có nhân công, vận chuyển nhưng chờ xong rừng mới có phiếu cân và nghiệm thu; muốn in toàn bộ hồ sơ trước rồi bổ sung phần thanh toán, nghiệm thu khối lượng sau.
- **Thêm** ở tab Xuất hồ sơ → Tất cả: **Đợt 1** (mọi biểu mẫu trừ BM-08, BM-09, BM-10, BM-14) và **Đợt 2** (chỉ BM-08, BM-09, BM-10, BM-14; BM-09 và BM-10 chỉ có khi đủ phiếu cân hợp lệ, nếu thiếu thì báo rõ). “Tải toàn bộ” giữ nguyên.
- **Kiểm thử:** `scripts/e2e-haidot.js` (chưa có phiếu cân: đợt 1 không chứa biểu mẫu đợt 2, đợt 2 chỉ BM-08 và BM-14 kèm thông báo; có phiếu cân: đợt 2 đủ bốn biểu mẫu; đợt 1 cộng đợt 2 bằng đúng tập của “Tải toàn bộ”).

## 16. Bản 1.4.8: in mẫu đợt 2 để trống số rồi in đè; tra cứu nhận tab khác tên
- **In mẫu trống và in đè** (BM-08, BM-09, BM-10, BM-14): giá trị chưa có khi lập mẫu được đánh dấu trong mã; chế độ “mẫu trống” in chấm/ô trống; chế độ “chỉ phần số” giữ bố cục y hệt mẫu trống, đổi chữ cố định, đường kẻ, nền và chân trang sang trắng/ẩn và chỉ in các con số, kèm đệm trắng đúng độ rộng phần chấm; canh trái ở hai chế độ để chữ không giãn khác nhau; BM-09 có số dòng cố định, BM-10 một dòng mỗi xe. `scripts/e2e-inde.js`: cùng tập file, cùng số đoạn/bảng/dòng/ô, màu chữ đúng (số đen, chữ cố định trắng), không viền/nền/chân trang trong bản in đè, và nếu có LibreOffice thì chuyển PDF so ảnh (cùng số trang, mọi dòng chữ in đè nằm trên một dòng của mẫu trống, mực dưới 25%); đã xem ảnh chồng hai bản để xác nhận số nằm đúng ô và đúng dòng chấm. Lỗi phát hiện khi xem ảnh và đã sửa: dòng “nguồn khối lượng” và dòng “Bằng chữ” làm tràn dòng, căn đều giãn chữ khác nhau.
- **Lỗi ghi đè file trong ZIP đã sửa:** hai nhóm xe có người ký trùng tên (khác CCCD) trước đây ra cùng đường dẫn nên file sau ghi đè file trước (BM-04, BM-09, BM-10); nay thêm hậu tố `_2`, `_3`.
- **Tra cứu Google Sheets, bảng tính khác:** trước đây đòi đúng tuyệt đối tên tab nên bảng tính sao chép hoặc đổi tên tab báo “Thiếu tab …” dù cấu trúc cột giống. Nay so tên khoan dung (hoa/thường, dấu, khoảng trắng, gạch), rồi theo các cột bắt buộc khi chỉ có một ứng viên; ghi chú tab được nhận khác tên; khi thiếu thật thì liệt kê các tab file đang có. Kiểm thử `tests/lookup.test.js`. **Chưa kiểm với bảng tính Google thật của người dùng** (không có quyền truy cập); nếu vẫn lỗi, thông báo mới sẽ nêu danh sách tab thực tế của file tải về.

## 17. Bản 1.4.9: cảnh báo sau khi tải theo từng trường hợp
- Trước đây “Tải toàn bộ hồ sơ” âm thầm bỏ BM-09 và BM-10 khi chưa đủ phiếu cân và in BM-08, BM-14 theo sản lượng dự kiến mà không báo. Nay sau khi tải (toàn bộ, đợt 1, đợt 2) phần mềm nêu từng mục chưa đủ; hồ sơ đủ thì báo “dữ liệu đủ, không có lưu ý”. `scripts/e2e-haidot.js` kiểm cả hai trường hợp (thiếu và đủ) và xác nhận hồ sơ đủ tải được trọn bộ một lần.

## 18. Bản 1.4.10: cân chỉnh khối ký tên
- **Lỗi:** dòng “Đà Nẵng, ngày … tháng … năm …” và (ở các mẫu một người ký) cả chức danh, “(Ký, họ tên)”, họ tên đều canh sát lề phải, trong khi các dòng trên dưới canh giữa theo từng cột nên khối ký lệch, mất cân đối.
- **Sửa:** ngày được đưa vào bảng ký tên ở cột cuối (bảng ba cột: trải trên hai cột bên phải để không bị ngắt dòng), canh giữa, chữ nghiêng; khối ký một người (BM-05, BM-06, BM-08…) là bảng hai cột với nửa phải canh giữa trên một trục. Áp dụng chung cho mọi biểu mẫu qua một hàm xử lý khối ký; cả chế độ in mẫu trống và in đè.
- **Kiểm thử:** `scripts/e2e-chuky.js` (không còn dòng ngày canh phải đứng riêng trước bảng ký; ngày nằm trong bảng ký ở các biểu mẫu có khối ký; cấu trúc khối ký BM-08 và BM-10); đã xem ảnh PDF dựng bằng LibreOffice của BM-02, BM-10, BM-13, BM-15, BM-17, BM-08.

## 19. Bản 1.4.11: BM-11 tự điền công ty; kiểm tra dòng ngày BM-10
- **BM-11 (cam kết nguồn gốc):** dòng “Kính gửi” trước đây chỉ in tên khi nhập tay “đơn vị nhận”, nên không tự điền tên Công ty mua hàng. Nay lấy theo thứ tự: nhập tay → công ty đã chốt cho lô → hồ sơ Công ty mua hàng; chưa có thì để chấm và nêu trong cảnh báo sau khi tải. Ô “Cam kết: đơn vị nhận” hiện giá trị mặc định.
- **BM-10, dòng “Đà Nẵng, ngày … tháng … năm …” bị xuống dòng:** là lỗi của bản trước 1.4.10 (ngày đặt trong cột hẹp của bảng ba cột ký). Bản 1.4.10 trở đi cho ngày trải trên hai cột bên phải; kiểm thử bằng PDF dựng từ LibreOffice ở chế độ bình thường (`e2e-chuky`) và mẫu trống (`e2e-inde`): ngày nằm trên một dòng.

## 20. Bản 1.4.12: rà soát bố cục biểu mẫu và mâu thuẫn nhập liệu
- **Bố cục**: xuất bộ hồ sơ “nặng” (8 người, 3 xe, 34 phiếu cân, tên và địa chỉ dài), chuyển PDF bằng LibreOffice, kiểm tra tổng độ rộng cột của mọi bảng (đều bằng vùng in), xem ảnh các trang. Lỗi tìm thấy và đã sửa: BM-02 và BM-08 bị một **trang trắng** ở cuối vì đoạn đệm bắt buộc sau bảng ký bị đẩy sang trang mới (nay thu nhỏ, chỉ thêm khi biểu mẫu kết thúc bằng bảng); đã bật kiểm soát dòng mồ côi/góa cho mọi đoạn. Còn lại: trong LibreOffice tiêu đề “Điều 3” của BM-14 vẫn có thể nằm cuối trang dù đã đặt “giữ với đoạn sau” (LibreOffice không áp dụng); chưa kiểm tra bằng Microsoft Word.
- **Nhập liệu** (`src/nhaplieu.js`, 8 kiểm thử đơn vị, `scripts/e2e-nhaplieu.js`): ngày không có thật và khoảng ngày bị đảo (khai thác, kỳ thanh toán) **chặn xuất** và nêu đúng ô; cùng một ngày ký hợp đồng nhập ở hai nơi khác nhau, thứ tự ngày (ký, khai thác, nghiệm thu, xác nhận khối lượng, phiếu cân), kỳ thanh toán vượt thời gian khai thác, số hợp đồng có năm lệch ngày hiện ở mục **cần đối chiếu**; phiếu cân ngoài thời gian gộp thành một mục thay vì lặp theo từng phiếu.

## 21. Bản 1.4.13: Cài đặt hệ thống (thư mục dữ liệu, thư mục sao lưu)
`src/settings.js` (6 kiểm thử đơn vị) và `scripts/e2e-caidat.js` (Electron thật, hộp thoại thay bằng HAKQN_PICK_DIR/HAKQN_PICK_CHOICE): đổi thư mục sao lưu và sao lưu toàn bộ lưu thẳng vào đó; đổi thư mục dữ liệu (sao chép, bản cũ còn nguyên, dữ liệu còn đủ sau khi mở lại); về mặc định, ghi đè có lưu bản có sẵn. Chưa thử: hộp thoại chọn thư mục thật của Windows, ổ USB/ổ mạng, ổ bị rút khi đang chạy.

## 22. Bản 1.4.14: kiểm tra dung lượng ổ đích, nhắc sao lưu, ô “Nơi giao” BM-09
- Đổi thư mục dữ liệu: kiểm tra ổ đích đủ chỗ (dữ liệu x 2 + 10 MB) trước khi chép, thiếu thì báo số MB và không đổi gì (`checkSpace`, kiểm thử đơn vị).
- Nhắc sao lưu: ghi ngày sao lưu toàn bộ cuối; khi mở phần mềm quá số ngày đã chọn (mặc định 7, có thể tắt) thì nhắc; chọn mức nhắc ở Cài đặt hệ thống (`backupDue`, `e2e-caidat`).
- BM-09, mẫu trống và in đè: địa chỉ nơi giao dài làm hàng của bản in đè cao hơn mẫu trống nên số lệch hàng. Nay mỗi hàng chỉ một dòng (giống nhau thì “Như trên”, khác nhau thì cắt gọn); địa chỉ đầy đủ vẫn ở đoạn “về …” phía trên. Thử nới cột “Nơi giao” cho bản đầy đủ nhưng làm lệch bản in đè nên giữ nguyên độ rộng cột; `e2e-inde` đạt.
- Chưa xử lý được: tiêu đề “Điều 3” của BM-14 cuối trang 1 trong LibreOffice (thử keepNext, keepLines, widowControl, compat mode 15 đều không đổi).

## 23. Bản 1.4.15: mẫu trống BM-09/BM-14 khớp dạng với phần in đè
- Dòng ngày của mẫu trống in “ngày …/…/……” (trước là “ngày ….. tháng ….. năm …….”) để cùng dạng với phần in đè “ngày 20/12/2026”; “Đà Nẵng, ngày …/…/……” ở BM-09 tương tự.
- Số biên bản (BM-09, BM-14) ở mẫu trống để trắng thật: chừa đúng bề rộng bằng ký tự màu trắng (không in ra giấy), thay cho dãy chấm dài. Đo bằng PDF: chữ “ngày” của bản in đè và mẫu trống trùng vị trí; chữ “Số:” lệch khoảng 4 pt (khoảng 1,4 mm) vì bề rộng số in đè được ước lượng. Chưa thử bằng máy in thật.

## 24. Bản 1.4.16: in đè nguyên cụm ngày; hàng bản in đè khớp mẫu trống theo từng điểm
- BM-09, BM-10, BM-14: các cụm “Hôm nay, ngày …”, “từ ngày … đến ngày …”, “Kỳ thanh toán: từ ngày … đến ngày …”, “Đà Nẵng, ngày …” ở **mẫu trống để trắng** (chừa bề rộng bằng ký tự trắng, không in chấm); **bản in đè in nguyên cụm** bằng mực đen, nên không còn chấm hay chữ “ngày” in sẵn chồng lên số.
- Lỗi hình học tìm thấy khi đo bằng PDF (tọa độ chữ): bản in đè lệch lên trên 1,75 pt (đường gạch chân dưới “Độc lập – Tự do – Hạnh phúc”) và 1,5 pt (viền bảng) so với mẫu trống, nên hàng số lệch dần (khoảng 3 pt ở hàng đầu); ngoài ra ô trống cao hơn ô có số vì dấu hết đoạn cỡ 13 pt so với chữ 11 pt, và địa chỉ “Nơi giao” dài làm hàng của bản in đè cao hơn. Đã sửa: đường kẻ ở bản in đè vẫn chiếm chỗ nhưng màu trắng, dấu hết đoạn cùng cỡ chữ, ô “Nơi giao” một dòng (≤ 16 ký tự, giống nhau thì “Như trên”). Sau sửa, mọi chữ cố định của bản in đè nằm đúng cao độ mẫu trống (sai lệch ≤ 1 pt); thêm kiểm tra này vào `e2e-inde` cho mọi biểu mẫu hai đợt.
- Chưa thử bằng máy in thật; sai lệch ngang của số in đè còn khoảng 1–2 mm do bề rộng số được ước lượng.

## 25. Bản 1.4.17: BM-09 tách Bảng kê khối lượng đính kèm sang trang riêng
- Trang 1 của BM-09 không còn bảng phiếu cân; ghi “cụ thể trong Bảng kê khối lượng đính kèm”. Mẫu trống chỉ có trang 1. Bản chỉ-phần-số và bản đầy đủ có trang 2 là Bảng kê, in đầy đủ (khối “full” luôn in mực đen, có khung, kể cả khi cả biên bản ở chế độ in đè). Bỏ ô “Số dòng chuyến của BM-09” (không còn số dòng cố định).
- `e2e-inde` cập nhật: mẫu trống không có khung bảng; bản in đè có trang bảng kê màu đen đầy đủ; bố cục trang 1 giống hệt mẫu trống; kiểm tra cao độ chữ cố định.

## 26. Bản 1.4.18: Bảng kê khối lượng ghi nơi giao một dòng
Khi mọi phiếu cùng một nơi giao, Bảng kê khối lượng đính kèm (BM-09, trang 2) ghi “Nơi giao (nhà máy): …” một dòng phía trên, không còn cột “Nơi giao” trong khung bảng (bảng còn STT, ngày cân, biển kiểm soát, số phiếu cân, khối lượng). Các phiếu khác nơi giao thì vẫn giữ cột nơi giao trong bảng để không mất thông tin.

## 27. Bản 1.4.19: BM-08 và BM-10 theo cùng quy tắc “mẫu trống để trắng, in đè in nguyên cụm”
BM-08 “Từ ngày … đến ngày …” và BM-10 “… Biên bản xác nhận khối lượng vận chuyển số …” ở mẫu trống để trắng (chừa chỗ màu trắng), bản in đè in nguyên cụm bằng mực đen, không còn số in chồng lên dãy chấm. Kiểm tra so ảnh của `e2e-inde` cho phép tối đa 2 dòng mỗi biểu mẫu mà mẫu trống không có mực (cụm ngày để trắng); vị trí các chữ cố định vẫn được kiểm bằng tọa độ.

## 28. Bản 1.4.20: mẫu trống để trắng hoàn toàn; BM-10 tách bảng chi tiết
- Ở chế độ mẫu trống, mọi chỗ chờ số (kể cả tổng tiền, “Bằng chữ”, khối lượng và số chuyến ở BM-14) đều là ký tự màu trắng chiếm đúng bề rộng, không in chấm; bản in đè vẫn khớp vị trí (`e2e-inde`, kể cả so tọa độ chữ).
- BM-10: trang 1 không còn bảng chi tiết (có dòng “Chi tiết từng xe: xem Bảng kê chi tiết thanh toán đính kèm” và tổng khối lượng, số chuyến); trang 2 là Bảng kê chi tiết thanh toán đính kèm in đầy đủ (bản chỉ-phần-số và bản đầy đủ). Mẫu trống chỉ có trang 1.

## 29. Bản 1.4.21: thêm chỗ ký dưới các khối chữ ký
Mọi khối chữ ký (hai bên, ba cột, một người ở nửa phải) thêm một dòng trống giữa “(Ký, ghi rõ họ tên)” và họ tên, để có chỗ ký rộng hơn. Đo trên bộ hồ sơ dày (8 người, 34 phiếu cân, tên dài): BM-02, BM-08 và BM-15 vốn vừa khít một trang nên khối ký rơi xuống trang 2; với số người ít hơn thì vẫn một trang. Thử thêm hai dòng thì còn rơi nhiều biểu mẫu hơn nên giữ một dòng.

## 30. Bản 1.4.22: BM-08 luôn gọn một trang khi nhiều người
BM-08 tự điều chỉnh theo số dòng: từ 10 dòng trở lên giảm cỡ chữ, độ cao hàng và khoảng trống ký; từ 13 dòng thu hẹp lề trên/dưới; cột họ tên rộng hơn để tên dài không xuống dòng. Dấu hết đoạn của mọi ô bảng nay cùng cỡ chữ với nội dung (trước đây ô trống dùng cỡ 13 pt nên hàng cao hơn cần thiết). Kiểm tra tự động `scripts/e2e-bm08.js` (LibreOffice): 3 đến 20 người đều một trang; thử riêng 8, 10, 12, 16, 20 người cho cả mẫu trống và chỉ phần số cũng một trang; từ khoảng 22 người trở lên bảng tự sang trang 2 (tiêu đề cột lặp lại).

## 31. Bản 1.4.23: đổi thư mục dữ liệu an toàn, ổ dữ liệu không truy cập được, sao lưu đáng tin cậy
Mốc rà soát: 1.4.14 (b9e9248); HEAD lúc bắt đầu: 40e7cfd (1.4.22, CI đạt). Mã mới: `src/datamove.js` (đổi thư mục dữ liệu), `src/backup.js` (sao lưu), `Settings.checkConfigured` (kiểm tra khi khởi động).
- **Kiểm thử đơn vị** (`tests/datamove.test.js`, `tests/backup.test.js`, bổ sung `tests/settings.test.js`; cơ sở dữ liệu thử riêng): ghi đè thành công; đích có giao dịch đã commit chỉ nằm trong WAL (bản dự phòng chứa đủ); lỗi sao chép giữa chừng; lỗi sau khi thay file đích / sau khi mở / khi lưu cấu hình (hoàn tác, đích nguyên vẹn, cấu hình không đổi); bị ngắt đột ngột rồi tự khôi phục; đích hỏng, không phải SQLite, không phải HAKQN, phiên bản mới hơn; đích đang được tiến trình khác mở; “dùng dữ liệu có sẵn”; ổ biến mất rồi xuất hiện lại (giữ cấu hình, không tạo bản mặc định); sao lưu hai lần liên tiếp, hết dung lượng khi ghi JSON, mất kết nối khi ghi SQLite/đổi tên, thiếu dung lượng trước khi ghi, ghi file lô qua file tạm. Ca “không có quyền truy cập” (chmod) bị bỏ qua khi chạy bằng root và trên Windows (chmod không chặn được trên Windows; quyền bị thu hồi thật trên Windows chưa kiểm).
- **Kiểm thử đầu-cuối** (`scripts/e2e-dulieu.js`, Electron thật, lỗi giả lập qua biến môi trường kiểm thử): ổ rút/cắm lại, thiếu file, chọn cơ sở dữ liệu khác, xác nhận dùng mặc định; đổi thư mục khi đích có dữ liệu khác với lỗi tại 4 bước (sau file tạm, sau khi thay file đích, sau khi mở, khi lưu cấu hình) rồi ghi đè thành công; thao tác lưu phát sinh giữa chừng không mất; sao lưu bấm đồng thời/liên tiếp, lỗi từng file, hết dung lượng. `e2e-caidat` cập nhật theo luồng mới.
- **Bộ cài Windows thật**: bước CI mới chạy pha `relocate` của chính bộ cài (`dist/smoke-relocate.json`): sao chép, ghi đè có dự phòng, hoàn tác khi lỗi, đích đang được mở (khóa file thật của Windows), dùng dữ liệu có sẵn, đích hỏng, ổ biến mất, sao lưu. Kết quả xem ở trang build (mục “Build Windows” của PR).
- Hồi quy 1.4.14: chọn thư mục sao lưu, nhắc sao lưu (`e2e-caidat`), in đè BM-09 khi nơi giao dài (`e2e-inde`); khôi phục một lô (BM-04 đúng địa chỉ trên hồ sơ mới, các lô còn lại giữ nguyên) ở `e2e-nangcap2`.
- Còn lại: hộp thoại chọn thư mục thật của Windows (kiểm thử thay bằng biến môi trường), ổ USB/ổ mạng rút thật khi đang ghi (chỉ giả lập bằng lỗi EIO/ENOSPC), quyền truy cập bị thu hồi trên Windows.

## 32. Bản 1.4.24: cột “Mã rừng” trong file Excel không còn bắt buộc
Phần mềm luôn nạp file vào lô đang mở nên cột Mã rừng chỉ lặp lại thông tin đã chọn (và là nguồn lỗi “khác rừng đang mở” khi quên điền hoặc điền sai). Nay: file mẫu **không có** cột này; không bắt buộc ở bộ nạp; ô trống tự lấy mã lô đang mở (mọi bản ghi vẫn mang mã lô); file cũ còn cột thì điền khớp lô là được, lệch lô vẫn báo lỗi kèm cách xử lý (để trống ô hoặc sửa cho đúng); file cũ điền đúng một mã của lô khác trong cùng chủ rừng vẫn nạp vào lô đó như trước. Kiểm thử: `tests/xlsxmau.test.js` (mẫu không có cột, không bắt buộc), `scripts/e2e-mamau.js` (nhân công, đội xe, phiếu cân × file mẫu mới / cột để trống / cột khớp / cột lệch), `scripts/e2e-mau.js` (mẫu tải về nạp lại được).

## 33. Bản 1.4.25: tên tab chuẩn, bản nháp, rà giao diện
Mốc rà soát: HEAD `b03fc38` (1.4.24, build Windows [run 43344655002](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43344655002) đạt); PR #3; Release mới nhất v1.4.6.
- **Tên tab chuẩn** (`src/lookup.js`): vai trò dữ liệu (mã giữ `HoSoKeo_QC`… để tương thích dữ liệu đã lưu) tách khỏi tên tab. Nhận `HoSoKeo/HoSoRung/ToaDoRung`, `_QC`, khác hoa/thường/dấu/khoảng trắng; tab tên khác chỉ được **đề xuất để xác nhận** (một ứng viên) hoặc **chọn** (nhiều ứng viên, kể cả có cả tên mới lẫn `_QC`); cột nhận theo tiêu đề (đổi thứ tự, thêm cột được); thiếu cột báo tên tab và cột; ánh xạ nhớ theo ID bảng tính (luồng Google hiện tải XLSX nên không có ID từng tab: đổi tên tab thì nhận diện lại theo cấu trúc và hỏi xác nhận); chưa xác nhận hoặc lỗi thì không đổi bản tra cứu và mốc cập nhật thành công. Có file mẫu tra cứu 3 tab chuẩn (nút “Tải file mẫu”). Kiểm thử: `tests/lookup.test.js` (bộ tên mới, `_QC`, hoa/thường, tên tùy ý, cả hai bộ tên, đổi thứ tự cột, thiếu cột, đổi tên sau khi ánh xạ, hai tab cùng cấu trúc, chọn tab thiếu cột), `scripts/e2e-tentab.js` (giao diện: đề xuất, hủy, chọn, nhớ, đồng bộ Google giả lập, file mẫu). Đối chiếu với bảng tính Google thật qua liên kết công khai (không đăng nhập): ba tab `HoSoKeo_QC`, `HoSoRung_QC`, `ToaDoRung_QC` đọc đúng, 14.701 / 494 / 835 dòng, không cần xác nhận. Không có file `HoSoKeo_QC.xlsx` đính kèm trong phiên này nên nhập offline dùng file giả lập cùng cấu trúc (`tests/fixtures`).
- **BẢN NHÁP** (`src/bannhap.js`): điều kiện chính thức riêng từng mẫu (BM-01, 04, 08, 09, 10, 11, 14, 20); xuất lẻ và theo gói dùng chung; nhãn ở tên file, đầu tài liệu, chân trang, tên gói; mẫu trống/chỉ phần số không gắn nhãn; khung “Bản chính thức hay bản nháp” ở tab Xuất hồ sơ. Kiểm thử: `tests/bannhap.test.js`, `scripts/e2e-bannhap.js`.
- **Quét mã HAK** (`hak_code_quality_test` commit `b78d9b2`, chạy cục bộ với `.hakquality.json`): 70 file, 0 lỗi, 0 vòng phụ thuộc, 2 cảnh báo `long-file`: `package-lock.json` (file sinh tự động) và `ui/app.src.html` (3.5xx dòng, giao diện đơn nguồn cố ý; chỉ cảnh báo theo cấu hình, không chặn). Báo cáo nêu rõ đây là phân tích tĩnh, không thay cho test ứng dụng.
- **Thư viện dùng chung**: design system `69ac08a` (đúng bản đã chép); smart filter nâng từ `5181681` lên `e99bb7e` (kho bộ lọc hỏng không bị ghi đè; giao diện hỏi sao lưu rồi tạo kho mới); chuẩn kế toán giữ `a5833a9` (bản mới `d324996` chỉ đổi phần độ ẩm, hai file đã chép không đổi); chạy offline không cần mạng.
- **Giao diện** (`scripts/e2e-manhinh.js`, Electron thật, Luxe sáng/tối × 1366×768 và 1920×1080, tên và địa chỉ rất dài): Tra cứu, Báo cáo, Khôi phục lô, Cài đặt, Xuất hồ sơ, Vận chuyển không tràn ngang. Lỗi tìm thấy và đã sửa: **Esc không đóng hộp thoại nào**; sau khi tìm bằng Enter tiêu điểm bàn phím bị mất vì vẽ lại.
- **Quyền truy cập Windows**: kiểm tra khởi động nay thử ghi thật (thư mục) và mở đọc-ghi (file) thay vì `access` (không phản ánh ACL Windows). Ca `NO_PERMISSION` chạy ở bước CI “Đổi thư mục dữ liệu” bằng ACL từ chối ghi (`icacls`) trên bộ cài thật; trên máy kiểm thử Linux (root) ca này bị bỏ qua.

## 34. Bản 1.4.26: luồng In hồ sơ đợt 2 và hai lỗi nhập bảng tính
Mốc: HEAD `814fb7b` (1.4.25, build Windows đạt [run 43347891236](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/43347891236)); PR #3.
- **In hồ sơ đợt 2** (`src/inan2.js`, mục “In hồ sơ đợt 2” ở tab Xuất hồ sơ): BM-08, BM-09, BM-10, BM-14 trong một chỗ; hai trạng thái độc lập “đủ dữ liệu để in” (tính lại) và “đã in mẫu nền” (lưu trong dữ liệu của lô, `inDot2`, theo từng mẫu và từng nhóm vận chuyển, khóa = CCCD người ký); chữ ký bố cục = băm file nền sẽ in (XML tài liệu, khổ giấy, lề, chân trang, phiên bản mẫu). Ba gói tên rõ ràng: `IN_GIAY_TRANG`, `MAU_NEN_in_truoc`, `IN_DE_phan_bo_sung`; tải file không đổi trạng thái; bỏ xác nhận; “nền in từ trước” bắt buộc đối chiếu. Nền và in đè không có “BẢN NHÁP”. Công thức tiền công, cước cố định, cước tấn–km, làm tròn **không đổi**.
- **Kiểm thử đơn vị** (`tests/inan2.test.js`, 11 ca): khóa mục, hai trạng thái độc lập, bền qua JSON, bố cục đổi/giữ khi điền số, bỏ xác nhận, nền in từ trước, tách gói, bao phủ đủ bốn mẫu, chữ ký ổn định.
- **Kiểm thử đầu-cuối** (`scripts/e2e-inan2.js`, Electron thật, 33 kiểm tra): thiếu dữ liệu (nút khóa, nêu thiếu gì, nút mở đúng tab); đủ dựng nền cho cả sáu mục (hai nhóm xe); tải nền không đổi trạng thái; xác nhận cả bộ → **đóng và mở lại ứng dụng** → vẫn nhớ → thêm đủ số liệu → cả bốn mẫu, mọi nhóm xe, đề nghị in đè; gói in đè đủ sáu file, BM-09 có trang Bảng kê đầy đủ; bỏ xác nhận → giấy trắng; thêm người lao động hoặc đổi địa chỉ giao → báo đổi bố cục và loại khỏi gói in đè; đổi số biên bản/ngày lập → giữ xác nhận; nền in một phần → hai gói tách riêng; đủ dữ liệu từ đầu → gói giấy trắng đủ bốn mẫu; nền in từ trước → hộp đối chiếu; lô khác không bị ảnh hưởng. Mọi gói kiểm tra không có “BẢN NHÁP” (tên ZIP, tên file, nội dung, chân trang).
- **Hồi quy** (`e2e-inde`, `e2e-bannhap`): bố cục nền/in đè giống hệt (số đoạn, dòng bảng, ô; có LibreOffice thì so ảnh: cùng số trang, mọi dòng chữ in đè nằm trên một dòng của nền, sai lệch ≤ 1 pt).
- **Nhập bảng tính** (`src/lookup.js`): chặn một tab hai vai trò (cả lựa chọn mới lẫn ánh xạ đã nhớ; nêu tên tab và hai vai trò, cho chọn lại, giữ bản gần nhất); HoSoKeo chấp nhận ít nhất một trong hai cột KG/Tấn (cùng quy tắc khi nhận diện tab và đọc dữ liệu; chỉ KG → chia 1000; lệch → báo số phiếu và hai giá trị; thiếu cả hai cột / dòng không có khối lượng → hai lỗi riêng); file mẫu vẫn có đủ cả hai cột. Kiểm tra: `tests/lookup.test.js` (tab trùng, kg-only, tấn-only, lệch, thiếu cả hai) và `scripts/e2e-tentab.js` (Excel ngoại tuyến và Google Sheets giả lập trong Electron thật).
- **Chưa kiểm được trong môi trường này**: in lên giấy thật bằng máy in (chỉ so bố cục tự động trên Word/PDF; cần một tờ in thử), Microsoft Word thật, Google OAuth thật.

## 35. Bản 1.4.27: chỉnh giao diện mục In hồ sơ đợt 2, bỏ biểu tượng emoji
Rà bằng skill unslop (chế độ polish: giao diện đã dùng bảng màu và bố cục của design system HAK, không có gradient màu, glow hay chuyển động thừa; chỉ còn emoji/ký hiệu làm biểu tượng).
- **Mục đợt 2**: ba nút việc cần làm đưa lên đầu, bảng chi tiết xuống dưới; mỗi dòng chỉ hiện nút hợp với tình trạng, nút ít dùng vào menu “Khác”; BM-09/BM-10 nhiều người vận chuyển phân biệt bằng biển số xe và 4 số cuối CCCD; đoạn giải thích rút còn hai câu (phần chi tiết trong “Cách in chi tiết”); khi cả bộ cùng tình trạng, bỏ cột “Nên dùng” và hiện một dòng tóm tắt.
- **Toàn app**: bỏ emoji và ký hiệu dùng làm biểu tượng (menu trên cùng, nút tải, trạng thái lưu, nút đăng nhập Google, tiêu đề cảnh báo…); nút chế độ sáng/tối chỉ còn chữ. Giữ nguyên ô ☐ trong biểu mẫu Word và các dấu → ←.
- Kiểm thử: `npm test` và toàn bộ `npm run test:e2e` (chạy lại với bố cục mới; `e2e-inan2` cập nhật để mở menu “Khác”).
- **CI sau khi dọn Release**: hai bước “nâng cấp từ bộ cài THẬT v1.0.0 / v1.4.0” tải bộ cài cũ từ GitHub Releases; khi các bản đó đã bị xóa, bước báo cảnh báo và bỏ qua thay vì làm hỏng build. **Hệ quả**: từ đây CI không còn cài đè lên bộ cài thật của bản cũ; việc nâng cấp dữ liệu từ v1.0.0 và v1.4.0 vẫn được kiểm bằng cơ sở dữ liệu mẫu (`e2e-nangcap`, `e2e-nangcap2`).

## 36. Giao khoán: đơn giá khoán của tổ suy ra từ định biên nhân sự
`src/khoan.js` (11 ca trong `tests/khoan.test.js`): đơn giá khoán của tổ = tổng đơn giá các vị trí theo định biên ÷ số người; nhân sản lượng bằng tổng tiền từng người cộng lại (sai khác chỉ do làm tròn từng người, tối đa N/2 đồng; biểu mẫu luôn dùng tổng tiền từng người). BM-01 Điều 2.1 luôn liệt kê đủ ba vị trí; Điều 2.2 nêu định biên, đơn giá khoán của tổ và tổng tiền; BM-08 (giao khoán) ghi đơn giá khoán của tổ, tổng tiền và Tổ trưởng nhận thay cả tổ. Ví dụ kiểm: 40 tấn, 4 người (420.000; 330.000 ×2; 380.000) → 365.000 đồng/tấn × 40 = 14.600.000 = 4.200.000 + 3.300.000 × 2 + 3.800.000. Công thức tiền từng người không đổi. Cần bạn duyệt mẫu trước khi gộp vào `main`.
- **Quy tắc theo Thông tin rừng** (`scripts/e2e-khoan.js`, Electron thật): (1) Thông tin rừng KHÔNG có đơn giá Tổ trưởng → đơn giá khoán của tổ suy ra từ định biên nhân sự; BM-01 Điều 2.2 ghi cơ sở tính giá trung bình (công thức), chi tiết giá từng vị trí và tổng giá trị khoán bằng tổng thanh toán (gồm Tổ trưởng); BM-20 ghi đơn giá ký; BM-08 ghi đơn giá khoán và tổng. (2) Thông tin rừng CÓ đơn giá Tổ trưởng (`donGia`, hồ sơ cũ) → làm như cũ. Ví dụ: 40 tấn, 4 người → 365.000 × 40 = 14.600.000 = 4.200.000 + 3.300.000 × 2 + 3.800.000.
- **Ô “Đơn giá giao khoán Tổ trưởng (đồng/tấn)” ở Thông tin rừng** (tùy chọn, thêm lại theo yêu cầu): để trống → suy đơn giá khoán từ định biên; có nhập → làm như cũ. `e2e-khoan` nhập qua màn hình thật và xuất BM-01, BM-20, BM-08 cho cả hai trường hợp. Hồ sơ cũ còn giá trị `donGia` nay hiện ra trong ô này.

## 37. Định mức BHLĐ có hiệu lực từ ngày; thêm vị trí mới
`src/dinhmuc.js` (7 ca trong `tests/dinhmuc.test.js`, 1 ca mẫu Excel trong `tests/xlsxmau.test.js`): các bản định mức (bản gốc `dinhMuc` + `dinhMucTu`, các bản `dinhMucBan` có `tuNgay`), chọn bản theo ngày tham chiếu, thêm/đổi ngày/xóa bản, thêm/xóa vị trí (`chucDanhThem`). Dữ liệu cũ giữ nguyên (một bản gốc, áp dụng mọi ngày). `scripts/e2e-dinhmuc.js` (Electron thật): thêm vị trí, từ chối trùng tên và ngày không có thật, hai bản (01/01/2026 và 01/09/2026), lưu SQLite, BM-02 theo ngày cấp phát (15/08/2026 dùng bản đầu, 15/09/2026 dùng bản sau, ghi rõ bản áp dụng), dòng vị trí mới, chặn khi ngày trước mọi bản, vị trí mới trong BM-01 (công thức bình quân 3 người), không xóa vị trí đang có người. Giới hạn: gói sao lưu một lô mang định mức bản gốc của các vị trí lô dùng; các bản có ngày hiệu lực khác không đi theo gói lô.

## 38. Định mức gỗ keo, nút điền nhanh, Cài đặt
- **Định mức gỗ keo** (`src/dinhmuc.js`, `scripts/e2e-keo.js`): 1 ha = ? tấn có hiệu lực từ ngày; rừng lấy làm mặc định theo ngày bắt đầu khai thác, tự điền số riêng được, nút “Dùng mặc định”; nút lấy ngày cân nhỏ nhất/lớn nhất và tổng khối lượng từ phiếu cân (chỉ điền vào ô, vẫn sửa được); rừng chưa có phiếu cân báo rõ.
- **Cài đặt** (`scripts/e2e-caidat2.js`): menu ngang có Cài đặt, không còn Công ty mua hàng; bốn mục Hệ thống, Google Sheets, Công ty, Hiển thị số; địa chỉ Google Sheets lưu/báo lỗi trong Cài đặt, màn Tra cứu không còn ô địa chỉ; kiểu hiển thị số chỉ áp dụng trên màn hình, biểu mẫu Word vẫn số kiểu Việt Nam.
- **Cập nhật biển số xe và báo cáo** (`scripts/e2e-bienso.js`, bảng tính giả lập; `tests/reports.test.js`): khung “Biển số xe khác với hồ sơ” khi bảng tính có biển mới; “Chỉ cập nhật biển số xe” giữ nguyên ngày và khối lượng; nhật ký đổi biển (`bienLog`); báo cáo “Phiếu cân đã cập nhật biển số xe” theo lô (tổng hợp theo lô, chi tiết biển cũ/mới/thời điểm/nguồn, lọc kỳ theo ngày cân, đổi nhiều lần, xuất bảng Excel).
- **Thông tin cân của phiếu cân** (`tests/lookup.test.js`, `scripts/e2e-bienso.js`): phiếu lấy giờ cân 1/2, cân lần 1/2 (kg), khối lượng kg và tấn, khách hàng (và mã khách hàng); hiện ở xem trước tra cứu và danh sách phiếu cân; phiếu cũ thiếu thông tin được bổ sung qua trạng thái “cập nhật”.
- **Sổ phiếu cân và Excel mẫu phiếu cân có các cột mới** (`tests/reports.test.js`, `tests/dates.test.js`, `tests/report-standard.test.js`, `tests/xlsxmau.test.js`, `scripts/e2e-reports.js`, `scripts/e2e-pcmau.js`): báo cáo 16 cột (kg và tấn có dòng tổng), vừa trang Word ngang (kiểm bằng LibreOffice); nạp Excel mẫu mới (giờ dạng ô giờ hoặc chữ, chỉ kg → tấn, cảnh báo lệch) và file cũ không có cột mới vẫn nạp được.
- **Báo cáo danh sách lao động và danh sách xe** (`ui/reports.js`, `tests/reports.test.js`, `scripts/e2e-bcld.js`): tổng hợp theo lô và chi tiết, tuổi, cảnh báo dưới 18/thiếu thông tin/biển lạ, số chuyến và khối lượng theo phiếu cân, lọc kỳ; xem trước, Excel (số thật) và Word (kiểm bằng LibreOffice, vừa một trang ngang, không ngắt ngày/CCCD).
- **Bộ lọc thông minh cho mẫu báo cáo** (HAK Smart Filter, `scripts/e2e-bcloc.js`, 22 kiểm tra): tìm nhanh không dấu, lô rừng, chức danh/vai trò, người dưới 18 tuổi, xe chưa có SĐT, có/chưa có chuyến, chip điều kiện và gỡ chip, xóa hết, lưu/mở/xóa bộ lọc đã lưu theo mẫu; số liệu, KPI, Excel khớp phần đã lọc và ghi phạm vi lọc; Sổ phiếu cân tìm theo số phiếu.

## 39. Rà soát và hệ thống hóa quy trình theo đợt (bản 1.4.28)
Chi tiết ở `docs/QUY_TRINH_HO_SO.md`. Bất biến “đợt 1 độc lập đợt 2” (`scripts/e2e-batbien.js`) **phát hiện bốn lỗi thật** ở BM-01, BM-11, BM-17, BM-18 (mẫu đợt 1 đọc dữ liệu đợt 2), đã sửa; kiểm tra chéo BM-08/09/10/14/01 không lệch. Bảng Quy trình hồ sơ theo đợt (`src/quytrinh.js`, `tests/quytrinh.test.js` 5 ca, `scripts/e2e-quytrinh.js`): trạng thái dữ liệu, đánh dấu đã in lưu bền (đóng/mở lại), phát hiện dữ liệu đổi sau khi in (chỉ các mẫu liên quan), nhập dữ liệu đợt 2 không làm đợt 1 “in lại”, việc nên làm tiếp theo thứ tự quy trình.

## 40. Giao khoán trả theo ngày công và chấm công thực tế (bản 1.4.29)
- **Quy tắc**: giao khoán chọn được tấn, ha hoặc ngày công; trực tiếp vẫn chỉ tấn hoặc ngày công. Giao khoán theo ngày công: BM-01 (mục 2.2 trả theo ngày công, dự tính số công), BM-08 (đoạn Tổ trưởng nhận thay cả tổ, có trong cả mẫu nền và in đè), BM-20 (chi trả theo số công thực tế).
- **Chấm công** (`src/chamcong.js`, `tests/chamcong.test.js` 7 kiểm tra; `scripts/e2e-chamcong.js` 19 kiểm tra): thẻ Chấm công thực tế, điền đủ công trừ Chủ nhật, sửa ô (0,5 / 0 / 1,5), ô sai hoặc quá 3 công bị từ chối và giữ giá trị cũ, tổng tháng và cả đợt, lưu lại sau khi mở lại, BM-08 dùng công từng người (5,5 / 5 / 6,5 công ra 5.780.000 đồng), in BM-05 đã nhập, ký trực tiếp dùng chung số công.
- **Bất biến giữ nguyên**: BM-01, BM-20 và BM-05 trong gói hồ sơ giống hệt trước và sau khi chấm công; BM-08 mẫu nền không in số công, số tiền.
- `scripts/e2e-hopdong.js` đổi theo quy tắc mới (giao khoán có ngày công; trường hợp sai nay là trực tiếp + ha).
- **Chưa kiểm được**: in giấy thật và mở bằng Microsoft Word.

## 41. In phiếu cân bằng nguyên bản công cụ PhieuCan (bản 1.4.29)
- File `renderer/PhieuCan.html` do người dùng cung cấp được giữ nguyên từng byte; `tests/phieucan.test.js` (4 kiểm tra) so dấu vân tay SHA-256, kiểm khổ giấy 240 × 279 mm và bố cục mm còn trong file, kiểm bảng dữ liệu nạp vào công cụ (`src/phieucan.js`).
- `scripts/e2e-phieucan.js` (10 kiểm tra, Electron thật): mở công cụ từ rừng và từ menu ngang, nạp đúng 3 phiếu, nội dung phiếu, bản in PDF qua Chromium đúng 2 trang 240 × 279 mm, chọn A4 thì ra 210 × 297 mm, nút “Tải PDF PhieuCan” ra file 2 trang 240 × 279 mm.
- **Đơn giá, thành tiền trên phiếu cân**: Google Sheets (`moneyOf` trong `src/lookup.js`, cột “Đơn giá”, “Thanh toán”) và file mẫu phiếu cân (hai cột mới) cùng ghi `donGia`, `thanhTien` vào phiếu; phiếu in lấy giá từ đó; bổ sung giá cho phiếu cũ qua Tra cứu (`scripts/e2e-bienso.js`, `scripts/e2e-pcmau.js`, `tests/lookup.test.js`, `tests/phieucan.test.js`, `tests/xlsxmau.test.js`).
- **Một mẫu Excel đầy đủ trường cho phiếu cân** (`src/xlsxmau.js`, `ui/app.src.html` H_PC/PC_ALIAS/parseSheet, `scripts/e2e-pcmau.js`, `tests/fixtures/MauPhieuCan_cong_cu.xlsx`): tên cột trùng công cụ PhieuCan; nạp được file của công cụ (tiêu đề dòng 4, KL trống tự tính, đơn giá chữ, trạng thái HỦY không chọn sẵn khi in) và file mẫu cũ (tên cột cũ). Google Sheets: sửa biển số từng phiếu trong bảng xem trước rồi mới đưa qua (`scripts/e2e-bienso.js`).
- **Cả luồng phiếu cân** (`scripts/e2e-luongpc.js`, 14 kiểm tra, Electron thật, bảng tính Google Sheets giả lập): đổi biển số trong bảng xem trước rồi đưa qua rừng (phiếu 1001 mang biển 92C-77777, đủ giờ cân, cân 1/2, KL, khách hàng, địa chỉ, nguồn gốc, đơn giá, thành tiền) → in phiếu cân ra đúng biển, cân, giá 1.500 đ/kg, thành tiền 4.260.000; rồi đổi xe lần nữa bằng “cập nhật biển số xe” (92C-77777 → 92C-54321) → in lại ra biển mới nhất, các trường khác giữ nguyên.
- **In theo rừng, giản lược** (`scripts/e2e-phieucan.js`, `tests/phieucan.test.js`): thẻ In phiếu cân nằm ở tab Xuất hồ sơ (bỏ nút ở menu ngang và tab Vận chuyển); công cụ ẩn phần Excel, mẫu, khách hàng, công ty, Số CT/đơn giá; phiếu từ file nhập ở rừng, Google Sheets và cập nhật biển số cho ra cùng một dòng dữ liệu; báo phiếu thiếu thông tin.
- Thông tin công ty: hồ sơ công ty có thêm **Fax** và **Nơi lập chứng từ**; tiêu đề phiếu cân (tên, địa chỉ, điện thoại, fax, nơi lập) lấy từ đó (`tests/phieucan.test.js`, 2 kiểm tra e2e).
- **Chưa kiểm được**: in ra giấy lỗ thật bằng máy in của người dùng (đường xé, lề vật lý).

## 42. Báo cáo đối chiếu bản tra cứu (bản 1.4.30)
- `Lookup.audit()` (`src/lookup.js`): đối chiếu ba tab theo CCCD + mã hợp đồng: rừng thiếu hoặc không dùng được tọa độ, phiếu cân thiếu hồ sơ rừng, tọa độ thiếu hồ sơ rừng, rừng chưa có phiếu cân. Giao tiếp qua `lookup:audit` (preload, tiến trình chính). Mẫu báo cáo `doichieu` trong `ui/reports.js` với tìm nhanh và hai điều kiện lọc riêng.
- `tests/lookup.test.js` (+2): kết quả trên bảng tính giả lập (CCCD 049000000003 có vĩ độ sai; phiếu 9001 hợp đồng 999 không có hồ sơ), xóa dòng để tạo từng loại phát hiện, chưa có bản tra cứu. `scripts/e2e-doichieu.js` (10 kiểm tra, Electron thật): xem trước, chỉ số, tìm nhanh, lọc, xuất Excel và Word, chưa có bản tra cứu.
- **Chưa kiểm được**: bảng Google Sheet thật của người dùng (chỉ kiểm bằng bảng tính giả lập đúng tên tab và cột).

## 43. Màn hình Tổng quan bổ sung (bản 1.4.30)
- Thêm chỉ số sản lượng dự kiến, tỷ lệ đã cân so với dự kiến, lao động, số xe; thẻ **Cần chú ý ở các rừng** (gom theo rừng, bấm mở đúng rừng), **Sản lượng theo tháng** (6 tháng), **Hệ thống** (bản tra cứu, sao lưu, lối tắt gồm Báo cáo đối chiếu).
- `scripts/e2e-tongquan.js` (12 kiểm tra, Electron thật): chỉ số, từng loại cảnh báo (dưới 18 tuổi, xe sắp hết hạn, thiếu tọa độ, chưa có phiếu cân), tên rừng, biểu đồ, hệ thống khi chưa và đã có bản tra cứu, bấm rừng mở đúng hồ sơ, bấm Báo cáo đối chiếu mở thẳng mẫu có số liệu.

## 44. Rà soát và nâng cấp nhập liệu, lưu dữ liệu, đối soát (bản 1.4.31)
Mốc rà soát trước: commit 72813a1 (Release v1.4.30). Bảng số liệu tính tay: `docs/DOI_SOAT_SO_LIEU.md`.
- **Đọc tiền** (`src/money.js`, `tests/money.test.js` 5 kiểm tra): lỗi tái hiện ở `moneyOf` (`src/lookup.js`) và `moneyCell` (giao diện): `-1.250.000` ra 1.250.000, `1250.50` ra 125.050, `1e6` ra 16, `12 abc` ra 12, `1..2` ra 12, `1.2.3` ra 123, `1,250,000.5` ra 12.500.005. Nay mọi đường (Google Sheets, Excel, nhập tay, công cụ Phiếu cân) dùng một bộ đọc chặt chẽ; số âm, mũ, chữ lẫn số, dấu liền nhau, định dạng mơ hồ bị từ chối kèm số phiếu, dòng, cột, giá trị gốc; cập nhật lỗi thì giữ giá trị đã lưu.
- **Bản nháp và lưu** (`src/stage.js`, `tests/stage.test.js` 12 kiểm tra; `scripts/e2e-luuvaolo.js` 30 kiểm tra): thêm, sửa, xóa nhân công, xe, phiếu cân; nạp Excel và đưa từ Google Sheets chỉ vào bản nháp; một lần ghi khi bấm Lưu; chặn xuất khi chưa lưu; lưu lỗi giữ nguyên dữ liệu và bản nháp; hỏi khi chuyển lô, đóng ứng dụng; nạp lại cùng nguồn không tính trùng; đổi biển số xe đã liên kết không đổi số chuyến, khối lượng; xóa xe còn phiếu bị chặn; lô B không bị ảnh hưởng.
- **Hành vi cũ sai nay sửa**: (1) nạp Excel trước đây **thay toàn bộ** danh sách và xóa bản ghi đã lưu mà file không có, nay gộp và giữ; (2) file có mã rừng khác lô đang mở trước đây **tự chuyển sang lô khác** và ghi vào đó, nay báo lỗi và không ghi (tránh ghi nhầm lô); (3) đưa phiếu từ bản tra cứu trước đây ghi thẳng vào lô, nay vào bản nháp.
- **Đối chiếu bản tra cứu cấp lô** (`Lookup.audit`, `tests/lookup.test.js`, `scripts/e2e-doichieu.js`): hợp đồng nhiều lô kiểm tra từng lô; phiếu không ghi mã lô báo “Chưa xác định được lô” (kèm tab, dòng, mã hợp đồng, các lô có thể), không tự gán.
- **Đối soát số liệu** (`scripts/e2e-doisoat.js`): Tổng quan, báo cáo cha–con, Sổ phiếu cân khớp bảng tay; **lỗi làm tròn**: báo cáo cộng số gốc (46,417 tấn) khác biểu mẫu cộng theo kg (46,416 tấn); nay thống nhất làm tròn mỗi phiếu đến kg ở mọi nơi. Tổng quan hiện riêng khối lượng thực tế nhập tay và cảnh báo khi lệch phiếu cân quá 1%.
- **Tải toàn bộ khi đã in nền đợt 2** (`scripts/e2e-taitoanbo.js`): hiện danh sách mẫu và bộ vận chuyển, chọn in đè hoặc in lại đầy đủ, tách gói và tên; tiền công 11.205.833 đồng khớp ở BM-08 và BM-14.
- Các kịch bản e2e cũ được cập nhật theo luồng mới (bấm Lưu dữ liệu vào lô; thêm xe thiếu trước khi lưu phiếu).
- **Chưa kiểm được**: Google Sheets thật, Microsoft Word/Office, in ra giấy bằng máy in; đóng ứng dụng có bản nháp được kiểm cả ba lựa chọn (`scripts/e2e-dongapp.js`) nhưng với câu trả lời đặt sẵn, chưa bấm hộp thoại gốc của Windows.


## 45. Sửa lỗi _id trùng, gộp dữ liệu và ghi nhầm lô (bản 1.4.31)
- **_id nội bộ trùng** (`src/stage.js`): trước sửa, lô trống → thêm P1 → lưu → mở lại → thêm P2 cho cả hai `_id` `n1`, Sửa P2 đổi nhầm P1. Sau sửa: `_id` duy nhất toàn lô (cả ba nhóm, cả dòng chờ xóa), dữ liệu cũ thiếu hoặc trùng `_id` được chuẩn hóa khi tạo bản nháp, kiểm tra `idConflicts` trước khi ghi. Kịch bản `scripts/e2e-idtrung.js` (SQLite thật).
- **Ô trống ghi đè** (trước sửa: P1 Kho A, đơn giá 1.250 nạp lại với hai ô trống → mất cả hai); **phiếu trùng số** (trước sửa: P1 1 tấn Kho A nạp P1 4 tấn Kho B bị gộp thẳng vào phiếu cũ); **lô đích khi đọc file** (trước sửa: dữ liệu theo lô đang mở lúc đọc xong). Sau sửa: quy tắc gộp chung, mục Cần đối chiếu, lô đích chốt theo ID.
- Kịch bản `scripts/e2e-gopdulieu.js` (Electron, SQLite thật): chuyển lô A→B khi đọc file; lô bị xóa và Khôi phục sao lưu thật trong lúc đọc; ô trống, giá trị sai; xem trước, lưu, mở lại, xóa chủ động bằng Sửa; phiếu trùng số (giữ, cập nhật, chuyến khác với số phiếu mới, trùng số bị từ chối); nạp lại phiếu giống hệt; BM-09/BM-10 sau khi lưu và mở lại khớp tính tay (số chuyến, tổng tấn, cước).
- **Chưa kiểm được**: Google Sheets thật (luồng Google Sheets kiểm bằng nguồn giả lập và kiểm thử đơn vị dùng chung hàm gộp), Microsoft Office, in ra giấy, hộp thoại đóng ứng dụng gốc của Windows.

## 46. Bản 1.4.32: người ký hợp đồng, giờ cân, đổi biển số
- **Người ký hợp đồng vận chuyển** (`scripts/e2e-nguoiky.js`): hai người ký khác họ tên mà cùng số CCCD trước đây bị gộp thành MỘT hợp đồng và phần mềm vẫn báo “Không có lỗi”; nay báo lỗi nêu số CCCD và hai dòng, không xuất hồ sơ, không lưu. Một người ký cho hai xe vẫn ra một hợp đồng; hai CCCD khác nhau ra hai hợp đồng.
- **Giờ cân từ Google Sheets/Excel** (`tests/lookup.test.js`, `scripts/e2e-gopdulieu.js`): ô giờ có định dạng ngày hoặc ngày-giờ trước đây hiện dd/mm/yyyy (hoặc 00/01/1900) ở cột Giờ cân; nay chỉ lấy phần giờ.
- **Đổi biển số khi tra cứu** (`scripts/e2e-bienso.js`, `e2e-luongpc.js`): bỏ nút riêng, phiếu đổi biển tích sẵn, ô Chỉ đổi biển số; đổi hàng loạt; lọc nhiều biển số để tích rồi đổi.
- Chưa kiểm được: Google Sheets thật, Microsoft Office, máy in, hộp thoại đóng ứng dụng gốc của Windows.

## 47. Bản 1.4.33: định mức, giao khoán nhiều đội
- **Ngày cân 2, cự ly tự tính, chế độ tối**: ngày cân 2 suy ra từ ngày cân 1 và giờ cân, lưu đúng cột `ngay2` (không đổi cấu trúc dữ liệu so với Excel); cự ly tính từ tọa độ rừng đến nơi giao; rà soát độ tương phản 4 giao diện sáng/tối.
- **Định mức**: định mức thời gian khai thác (ngày/ha), ngày kết thúc dự kiến, cảnh báo lệch (quá 20%, tối thiểu 3 ngày), định mức nhân công (đội 8 người, nhiệm vụ từng vị trí) (`tests/dinhmuc.test.js`, `tests/dinhbien.test.js`, `scripts/e2e-tgkhai.js`, `e2e-dinhbien.js`).
- **Giao khoán nhiều đội** (`src/doi.js`, `tests/doi.test.js`, `scripts/e2e-nhieudoi.js`): mỗi tổ trưởng một đội; sản lượng chia theo số người, tổng khớp; mỗi đội một bộ BM-01/20/05/06/07/08/14, số hợp đồng riêng (.1, .2); thời gian dự kiến chia theo số đội làm song song (ô Số đội ở Thông tin rừng); lỗi thiếu tên đội, đội mồ côi; hình thức trực tiếp không chia đội; lô một tổ trưởng không đổi.
- Toàn bộ 56 kịch bản e2e và 282 kiểm thử đơn vị đạt trên bản build cuối.
- Chưa kiểm được: Google Sheets thật, Microsoft Office, máy in, hộp thoại đóng ứng dụng gốc của Windows, bản cài exe cài tay.

## 8. Bản 1.4.34: rà soát lỗi, bảo mật và toàn vẹn dữ liệu (14/11/2026)

Rà soát theo các skill `hak-code-auditor`, `hak-electron-security`, `hak-data-integrity` (HAK_AI_SKILLS) và công cụ quét `hak_code_quality_test`. Dữ liệu thử là dữ liệu giả lập.

| # | Lỗi / rủi ro | Sửa | Kiểm thử |
| --- | --- | --- | --- |
| 1 | `Store.save({})` (thiếu `rs`) xóa sạch mọi chủ rừng; lần lưu thường không có bản sao lưu | Từ chối dữ liệu thiếu danh sách chủ rừng; chặn xóa từ 2 chủ rừng trở lên trong một lần lưu (`BULK_DELETE`, trừ khôi phục “Thay toàn bộ”); lần lưu nào có xóa chủ/lô đều tự sao lưu `backups/truoc-xoa-*.sqlite` (giữ 20 bản gần nhất) | `tests/store.test.js` (4 bài hồi quy) |
| 2 | Hai chủ rừng có lô trùng mã nội bộ: lô của chủ trước bị ghi đè mất, không báo | Phát hiện trùng mã chủ/lô trước khi ghi, báo `DUP_ID`, không ghi gì | `tests/store.test.js` |
| 3 | `xlsx` 0.18.5: 2 lỗ hổng mức cao (GHSA-4r6h-8v6p-xvw6, GHSA-5pgg-2g8v-p4x9) khi đọc file Excel/Google Sheets | SheetJS 0.20.3 (nguồn chính thức cdn.sheetjs.com) | `npm audit --omit=dev`: 0 lỗ hổng; toàn bộ test nhập/xuất Excel đạt |
| 4 | Electron 33 hết hỗ trợ bảo mật | Electron 45.3.2, electron-builder 26, better-sqlite3 13.2 (có sẵn bản build N-API cho mọi nền tảng nên bỏ bước biên dịch lại: bỏ `postinstall`, `build.npmRebuild: false`) | Đơn vị + 56 bộ e2e + đóng gói thử và kiểm tra khói bản đã đóng gói |
| 5 | `lot:open`, `lookup:importExcel` đọc đường dẫn bất kỳ do giao diện gửi | Bản cài luôn hỏi qua hộp thoại; đường dẫn từ giao diện chỉ nhận khi chạy từ mã nguồn (kiểm thử) | e2e |
| 6 | Biến môi trường kiểm thử (`HAKQN_SHEET_URL`, `HAKQN_CONFIRM_DEFAULT`, `HAKQN_FAIL_SAVE`…) có hiệu lực trong bản cài | Bị xóa khi `app.isPackaged`; kiểm tra khói có thêm `testEnvOff` | Kiểm tra khói bản đóng gói đặt sẵn các biến này: đạt |
| 7 | Chưa có Content-Security-Policy | `build-html` thêm CSP: script chỉ chạy theo mã băm SHA-256 của các khối có sẵn, không tải tài nguyên ngoài, không gọi mạng từ giao diện | Electron thật: chèn `<img onerror>` vào trang bị CSP chặn; mã chèn vào 18 trường dữ liệu không chạy |
| 8 | `settings:setBackup` ghi cấu hình rồi mới lỗi khi chưa mở được dữ liệu | Kiểm tra trước khi ghi | — |
| 9 | Cửa sổ in phiếu cân dùng lại tích lũy listener `did-fail-load` | Gỡ cả hai listener khi có kết quả | e2e phiếu cân |
| 10 | Giao diện treo thì không đóng được ứng dụng | Hỏi giao diện có thời hạn (3 giây; lưu trước khi đóng 15 giây) | e2e đóng app |

**Kết quả (Linux, màn hình ảo):** `npm test` 287/288 đạt (1 bỏ qua như trước); `npm run test:e2e` **56/56 bộ, 1.312 kiểm tra đạt, 0 lỗi**; quét chất lượng 0 lỗi, 2 cảnh báo file dài; bản đóng gói Linux qua kiểm tra khói `create`, `verify`, `upgrade` (từ 1.0.0), `upgrade14`.
**Chưa chạy:** bộ cài Windows (cần chạy workflow “Build Windows installer”) và cài trên máy người dùng.

## 9. Bản 1.4.35: tự sao lưu hằng ngày, tách module giao diện, bộ chạy e2e chung, npm audit trong CI (14/11/2026)

| Hạng mục | Nội dung | Kiểm thử |
| --- | --- | --- |
| Tự sao lưu hằng ngày (`src/autobackup.js`) | Khi mở cơ sở dữ liệu (lần đầu trong ngày, đã có hồ sơ): sao lưu trực tuyến SQLite ra `tu-dong-YYYY-MM-DD.sqlite` trong thư mục sao lưu, qua file tạm, chuyển về một file độc lập, `quick_check` rồi mới giữ; xoay vòng giữ N bản (mặc định 7; 0 = tắt) ở **Cài đặt hệ thống → Tự sao lưu hằng ngày**; không xóa bản sao lưu loại khác; chạy nền, lỗi chỉ ghi nhật ký và hiện ở Cài đặt | `tests/autobackup.test.js` (4), `scripts/e2e-tusaoluu.js` (13); bản đóng gói: pha `verify` tạo bản của hôm nay |
| Tách `ui/app.src.html` | Còn 370 dòng (khung HTML + CSS); phần thân script tách thành 18 module `ui/app/NN-*.js` (87–637 dòng), `build:html` ghép theo thứ tự số vào cùng một khối script trong cùng hàm bao `'use strict'` | Bản dựng sau khi tách **trùng từng byte** với bản dựng từ mã trước khi tách; `tests/build-html.test.js`: mỗi module đọc được cú pháp riêng lẻ, `renderer/index.html` đã commit khớp mã nguồn và thư viện hiện tại; công cụ quét không còn cảnh báo file dài ở giao diện |
| Bộ chạy e2e chung (`scripts/e2e-all.js`) | `npm run test:e2e` chạy lần lượt 57 bộ, không dừng ở bộ lỗi đầu (trừ `--bail`), giới hạn thời gian từng bộ, đọc dòng ĐẠT/LỖI, in bảng tổng và ghi `reports/e2e/summary.{json,md}` + nhật ký từng bộ; báo lỗi nếu có `scripts/e2e-*.js` chưa khai báo; Linux không màn hình tự dùng `xvfb-run`; CI tải báo cáo lên artifact và trang tóm tắt lượt chạy | `tests/e2e-all.test.js`; lượt chạy thật đã phát hiện đúng 1 bộ lỗi (`e2e-dulieu` đếm cả bản tự sao lưu) và nêu tên kiểm tra lỗi |
| `npm audit` trong CI | Job quét chất lượng: chặn khi thư viện chạy trong ứng dụng có lỗ hổng mức cao trở lên; lỗ hổng ở công cụ build/kiểm thử chỉ cảnh báo; lưu `reports/npm-audit-*.json`; lệnh `npm run audit` | `npm run audit`: 0 lỗ hổng |

**Sửa kèm:** commit `6fe2e88` đã commit `renderer/index.html` dựng **trước** khi nâng thư viện nên giao diện trong commit đó còn nhúng SheetJS 0.18.5 (tiến trình chính đã dùng 0.20.3; CI luôn dựng lại giao diện trước khi đóng gói nên bộ cài từ CI không bị ảnh hưởng). Bản này dựng lại với SheetJS 0.20.3 và có bài kiểm thử chặn lỗi này.

**Kết quả (Linux, Electron 45.3.2):** `npm test` 296/297 đạt (1 bỏ qua như trước); `npm run test:e2e` **57/57 bộ, 1.325 kiểm tra đạt, 0 lỗi**; quét chất lượng 0 lỗi, 1 cảnh báo (`package-lock.json` dài); bản đóng gói Linux qua kiểm tra khói `create`, `verify`, `upgrade`, `upgrade14`, `relocate`. **Chưa chạy:** workflow Windows.

**Sửa sau lượt CI Windows đầu tiên của PR #10 (run 43608486047):** 0/57 bộ e2e đạt trên Windows vì git của runner checkout nguồn với CRLF (`core.autocrlf=true`); `build-html` băm nội dung script còn `\r` trong khi trình duyệt chuẩn hóa CRLF → LF trước khi băm, nên CSP chặn mọi script. Tái hiện trên Linux bằng nguồn đổi sang CRLF (`e2e.js` dừng ở “thanh trạng thái hiển thị SQLite”, đúng như CI). Sửa: `build-html` chuẩn hóa về LF trước khi băm và ghi (bản dựng từ nguồn CRLF trùng từng byte bản từ LF; 6 bộ e2e chạy trên nguồn CRLF đều đạt), thêm `.gitattributes` `* text=auto eol=lf` và bài kiểm thử CRLF trong `tests/build-html.test.js`.

**Nâng cấp từ bộ cài thật:** v1.0.0 và v1.4.0 đã bị xóa khỏi GitHub Releases nên hai bước cũ tự bỏ qua (chỉ cảnh báo; vẫn chạy lại nếu đưa bộ cài lên). Thêm bước **nâng cấp từ bộ cài thật v1.4.33** (bản phát hành gần nhất, Electron 33; mã băm `15DC5854…E6AD`): cài v1.4.33, chính bản đó ghi dữ liệu thử (pha `create` của nó), cài đè bản mới, pha `verify` kiểm tra dữ liệu, giao diện, đúng phiên bản mới và có bản tự sao lưu hằng ngày. Kiểm tra khói chờ tự sao lưu xong rồi mới thoát (không thoát giữa lúc ghi).

## 10. Đợt sửa tiếp theo trong PR #10: GitHub Actions, CSP cửa sổ in, hiệu năng, lỗ hổng công cụ build, kiểm tra PDF (14/11/2026)

| # | Hạng mục | Nội dung | Bằng chứng |
| --- | --- | --- | --- |
| 3 | GitHub Actions | `actions/checkout` v7.0.1, `actions/setup-node` v7.1.0, `actions/upload-artifact` v7.0.2 (chạy Node 24, hết cảnh báo Node 20 bị khai tử); **ghim theo mã commit** thay cho nhãn phiên bản (chống đổi nhãn) | workflow |
| 4 | CSP cửa sổ in phiếu cân | `renderer/PhieuCan.html` giữ nguyên bản (mã băm `tests/phieucan.sha256`); `src/main.js` xử lý `file://` của phiên mặc định và thêm header CSP cho đúng file đó: script chỉ theo mã băm tính từ chính file, không tải tài nguyên ngoài, không mạng (giữ phiên mặc định để còn cài đặt đã lưu trong localStorage). Hàm băm dùng chung `src/csp.js` với `build-html` (bản dựng giao diện không đổi byte) | `e2e-phieucan`: mã chèn không chạy, dùng công cụ (nạp, in, tải PDF, khổ giấy) không có vi phạm CSP; bản đóng gói (file trong `app.asar`): 0 vi phạm khi mở, mã chèn bị chặn |
| 5 | Hiệu năng lưu | Đo bằng `scripts/perf-luu.js`: 10.000 phiếu (2,4 MB) lưu đổi 1 phiếu ~22 ms, nạp ~9 ms, sao chép IPC ~19 ms; 120.000 phiếu (28 MB) ~285 ms + ~394 ms sao chép; 600.000 phiếu (140 MB) ~1,5 s + ~1,4 s. Lưu đã gom 250 ms và chạy nền; SQLite chỉ ghi đúng dòng đổi. Phần tốn là tuần tự hóa/băm toàn bộ trạng thái, chỉ giảm được bằng đổi kiến trúc sang lưu theo phần thay đổi (36 chỗ gọi `persist()`, rủi ro toàn vẹn dữ liệu) — **chưa làm**, đề xuất khi dữ liệu vượt ~100.000 phiếu. Thêm `tests/store-perf.test.js` chặn hồi quy thuật toán | `npm test` |
| 6 | Lỗ hổng công cụ build | `minimatch` 9.0.9/10.2.6 (GHSA-g3hv-75wg-m249, mức trung bình, kéo theo electron-builder) → `overrides` 11.0.8 cho `app-builder-lib` và `@electron/universal` | `npm audit` (toàn bộ): 0 lỗ hổng; đóng gói và kiểm tra khói đạt |
| 7 | Chênh lệch số kiểm tra e2e Windows/Linux | 33 kiểm tra chênh lệch nằm ở `sohd`, `inde`, `bm08`, `chuky`: dựng .docx ra PDF bằng LibreOffice (đếm trang, so ảnh, dòng chữ ký) — Windows CI không có LibreOffice nên bỏ qua mà vẫn tính đạt. Sửa: bộ chạy đếm dòng `BỎ QUA` (hiện trong bảng tổng), `--no-skip` coi là không đạt; `e2e-chuky` in `BỎ QUA` thay vì đạt ngầm khi thiếu LibreOffice/pdftotext; job CI mới **e2e-pdf** (Ubuntu 24.04 + LibreOffice + font Liberation) chạy 4 bộ này với `--no-skip` | thiếu LibreOffice (giả lập): 2 bộ báo “thiếu công cụ”; có LibreOffice: đạt đủ |

## 11. Mục 5: lưu theo phần thay đổi (15/11/2026)

**Cách làm.** Giao diện giữ ảnh chụp chuỗi JSON từng chủ rừng / lô rừng của lần lưu thành công gần nhất cùng mã phiên bản `rev` của cơ sở dữ liệu (`src/delta.js`); mỗi lần lưu chỉ gửi dòng thêm / sửa / xóa qua `db:saveDelta` → `Store.saveDelta`. Chuỗi JSON tạo giống hệt `Store.explode` nên mã băm hai cách lưu khớp nhau. Cả hai chỗ lưu của giao diện (`flushSave`, `persistNow`) đi qua `storeSave()`: các lần lưu xếp hàng, không chạy chồng; ảnh chụp lấy ngay trước khi gửi.

**Bảo vệ toàn vẹn (giữ đủ như lưu toàn bộ, thêm hai lớp):**
- `rev` đổi sau mọi lần ghi hồ sơ (lưu, khôi phục, khôi phục lô, đổi thư mục dữ liệu mở Store mới): ảnh chụp cũ → `STALE` → giao diện tự **lưu toàn bộ**;
- sau khi ghi, số chủ rừng và lô trong SQLite phải bằng đúng số giao diện đang có, lô phải gắn với chủ có thật → nếu lệch: `MISMATCH`, hoàn tác cả giao dịch, giao diện lưu toàn bộ;
- vẫn chặn xóa từ 2 chủ rừng một lần, sao lưu `truoc-xoa-*` trước khi xóa, từ chối JSON hỏng / sai mã; trùng mã nội bộ → lưu toàn bộ để nhận lỗi `DUP_ID`.

**Lỗi có sẵn phát hiện nhờ kiểm thử mới và đã sửa:** lưu toàn bộ chỉ so mã băm nội dung lô nên **chuyển lô sang chủ rừng khác mà nội dung không đổi thì không cập nhật chủ của lô** (mở lại lô quay về chủ cũ). Giao diện hiện không có thao tác chuyển lô, nhưng dữ liệu khôi phục/gộp có thể gặp. Nay so cả mã băm lẫn chủ của lô; có bài hồi quy.

**Lỗi phát sinh khi làm và đã chặn:** hàm mới ban đầu tên `saveDb` trùng một hàm khác ở module khác (18 module dùng chung phạm vi) nên bị đè âm thầm; đổi tên `storeSave` và thêm kiểm thử chặn hai khai báo cấp ngoài cùng trùng tên giữa các module.

**Đo (`scripts/perf-luu.js`, Linux):**

| Dữ liệu | Trước: lưu đổi 1 phiếu + sao chép IPC | Nay: chụp ảnh + gửi/ghi phần đổi |
| --- | --- | --- |
| 10.000 phiếu (2,4 MB) | 20 + 24 ms | 6 + 3 ms |
| 120.000 phiếu (28 MB) | 371 + 266 ms | 92 + 16 ms |
| 600.000 phiếu (140 MB) | 1.489 + 1.527 ms | 687 + 84 ms |

E2E `e2e-luudelta` (Electron thật, 20.000 phiếu): lần lưu đầu sau khi mở là lưu toàn bộ, các lần sau lưu theo phần thay đổi; xóa chủ rừng qua giao diện; Khôi phục toàn bộ qua giao diện → lần lưu kế tiếp `STALE` → tự lưu toàn bộ, không mất thay đổi; đo 167 ms (toàn bộ) so với 19 ms (phần thay đổi); mở lại dữ liệu đúng. Kiểm thử đơn vị `tests/delta.test.js`: chuỗi 8 thao tác (sửa, thêm, chuyển lô, xóa lô, xóa chủ, công ty, meta, không đổi) cho cơ sở dữ liệu **trùng khớp từng dòng và mã băm** với lưu toàn bộ.

## 12. Bản 1.4.37: rà soát nghiệp vụ định mức – hợp đồng nhân công – vận chuyển (15/11/2026)

| # | Phát hiện | Sửa / cách xử lý | Kiểm thử |
| --- | --- | --- | --- |
| 1 | Người dưới 18 tuổi chỉ khóa BM-20; BM-01, BM-03 (trực tiếp), BM-14 vẫn tải được dù Kiểm tra ghi “chặn xuất” (tái hiện trên Electron với người sinh 01/06/2010) | Thành lỗi của dòng nhân công (`checkNC`): khóa mọi biểu mẫu có tên người đó; Kiểm tra báo một lần kèm ngày tham chiếu và tuổi | `e2e-nghiepvu` 1 |
| 2 | BM-01 mục 2.3 luôn “căn cứ theo số lượng bán cho nhà máy”, mục 3.1 với trả theo ha ghi “khối lượng gỗ” | Câu theo đúng hình thức (tấn giữ nguyên câu cũ; ha: diện tích đã khai thác được nghiệm thu; ngày công: số công trong Bảng chấm công) | `e2e-nghiepvu` 2 |
| 3 | Ngày công chưa chấm công: BM-08, BM-14 tính đủ mọi ngày làm việc mà vẫn là bản chính thức | Điều kiện `chamCong` (src/bannhap.js) cho BM-08, BM-14 | `bannhap.test`, `e2e-nghiepvu` 3 |
| 4 | Khối lượng thực tế (BM-08, BM-14) không đối chiếu tổng phiếu cân khi chưa đặt ngưỡng | Ngưỡng mặc định 1% khi đã nhập khối lượng thực tế (số dự kiến thì không so, trừ khi người dùng đặt ngưỡng) | `e2e-nghiepvu` 4 |
| 5 | Ô “Đơn giá giao khoán Tổ trưởng” gần như không tác dụng, dễ hiểu nhầm là giá khoán cả tổ | Bỏ với lô mới; hồ sơ cũ có giá trị vẫn hiện ô (“của hồ sơ cũ”), hợp đồng in như cũ | `e2e-nghiepvu` 5, `e2e-khoan` |
| 6 | Định biên mặc định (bóc vỏ, bốc xếp) không có trong danh mục chức danh / bảng đơn giá | `chucDanhAll` gồm mọi vị trí của định mức nhân công; biểu mẫu vẫn chỉ in vị trí mặc định và vị trí đang có người (không đổi bản đã in) | `e2e-nghiepvu` 6 |
| 7 | Cước tấn/km theo cự ly tự tính (đường chim bay) vẫn in BM-04/09/10 chính thức | Điều kiện `cuLyThuc`: bản nháp cho đến khi nhập quãng đường thực tế | `bannhap.test`, `e2e-nghiepvu` 7 |
| 8 | Lô nhiều đội: sản lượng chia theo số người, không có cách sửa khi năng suất khác nhau | Ô tùy chọn khối lượng thực tế từng đội (`HAKDoi.khoiLuong`): đủ và khớp tổng thì BM-08/BM-14 từng đội dùng số đó; thiếu/lệch thì bản nháp và báo; trống thì như cũ | `doi.test`, `e2e-nghiepvu` 8 |

**Phát hiện thêm khi kiểm thử mục 8:** BM-14 mục 2.2 vẫn tự chia phiếu cân theo số người trong khi mục 2.1 dùng số nhập riêng (một biên bản hai số khác nhau cho cùng một đội); đã sửa để phần phiếu cân của đội theo tỷ lệ khối lượng từng đội đã nhập. Trường hợp chia theo số người giữ nguyên cách tính (không đổi biên bản đã in).

**Chưa làm, cần xác nhận với kế toán/pháp chế:** hạn kiểm định/bảo hiểm/GPLX đang so với ngày hôm nay thay vì ngày vận chuyển; phiếu cân sau ngày kết thúc khai thác chưa được báo; hợp đồng lao động trực tiếp từ đủ 1 tháng có thể thuộc diện BHXH bắt buộc.

**Kết quả (Linux):** `npm test` 312 đạt (1 bỏ qua); e2e 59/59 bộ (`e2e-nghiepvu` mới 28 kiểm tra; `e2e-khoan` cập nhật theo quy tắc mục 5).


## Checkpoint V3.3 — PR #122 (01/12/2026)

Baseline 47f3314699f0b133ddee3f78c93b21af2bf778e7; trước đợt sửa 375e0cc5f29b1d62814019d5fc808259247375fc. Chỉ thay xác thực local, không đổi công thức FSC. Regression nghiệp vụ candidate NOT_RUN; đối chiếu FSC-01–30 tại HAK_ACCEPTANCE_MATRIX.md, cần full unit/E2E và golden snapshot. Không dùng kết quả lịch sử làm PASS cho SHA mới.


## P0 registry binding — checkpoint 73aa2022957cb262c1786ce354be64a6be253479
Bổ sung databaseId duy nhất và bất biến trong registry v1; pin sau khi xác minh MST/Product ID và mở DB production-policy hợp lệ. Kiểm tra trước mở, chọn lại thư mục, reattach, relocation có đích sẵn, restore toàn bộ SQLite. DB cùng MST khác UUID hoặc backup cũ thiếu UUID bị chặn tạm thời, chưa có workflow xác nhận thay thế/legacy recovery; không coi TC-35 PASS. QA bypass giữ nguyên. JSON/partial restore, backup manifest, fault injection và path isolation còn thiếu. Thêm một test registry; chưa chạy đúng SHA mới. CI trước queued. Không đổi key/ID/V4/phiên bản/công thức.


## P0 — storage-level identity and path guards
Checkpoint parent `3378adc14b13a466796454f1f0ca6557f763282f`. Validate SQLite binding at storage relocation source/destination/staging/open and full SQLite restore; preserve existing unbound compatibility only when both are unbound. Reject mismatch rather than silently replacing UUID. Add reserved-path and foreign backup overlap checks to new/reattach/open/relocation paths; retain legacy direct MST child exception. Add 3 regression tests (identity mismatch, logical snapshot and UUID copy, paths). Existing fault tests remain. NOT_RUN on new SHA; missing-drive/migration crash/Windows upgrade still require exact-head evidence. JSON/partial restore, full manifest, confirmed admin replacement, TOCTOU and all-path audit remain incomplete. No production key/protocol/business/version change.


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
