# Changelog

## 3.9.29 — Sửa 10 lỗi nhỏ còn mở của đợt rà mã 01/01/2027
- Tọa độ: ô Vĩ độ, Kinh độ điểm tâm đọc số có đúng 3 chữ số thập phân (ví dụ 15.123) đúng là 15,123 độ. Trước đây bị hiểu là 15123 (dấu chấm nhóm nghìn) nên không lưu được thông tin rừng. Nút điền điểm tâm từ ranh giới luôn ghi 6 chữ số thập phân.
- Cước vận chuyển: ở kiểu số Việt Nam, gõ “180,000” vào ô đơn giá tấn/km hoặc cố định thì báo không hợp lệ kèm gợi ý gõ 180000 hoặc 180.000. Trước đây đọc lặng lẽ thành 180 đ/tấn. Cách gõ khác và kiểu số quốc tế không đổi.
- Bảng kê 02/TNDN: thành tiền tự tính (khi phiếu không ghi thành tiền) dùng đúng phép tính của công cụ in phiếu cân, không còn lệch 1.000 đ ở phiếu có tích khối lượng × đơn giá sát mốc nghìn đồng.
- In phiếu cân có ghi chú chi tiết: ghi chú chứa ký tự $ (như “$&”) in đúng nguyên văn, không làm hỏng dòng Ghi chú.
- Công cụ in phiếu cân (PhieuCan.html): ô “Nơi lập” thoát ký tự HTML khi in. Đây là thay đổi duy nhất trong file gốc; mã băm kiểm thử của file cập nhật có chủ đích.
- Ranh giới lô: đường ranh đi qua cùng một điểm hai lần (tự chạm tại đỉnh), có đỉnh chạm cạnh khác hoặc hai cạnh liền nhau quay ngược chồng lên nhau bị báo lỗi, không xuất GeoJSON không hợp lệ. Lô lõm vẫn hợp lệ.
- Hộp xác nhận “Phục hồi đặc biệt” xuống dòng đúng, không còn hiện chữ \n.
- Phát hành: chạy tay chỉ tạo bản phát hành từ nhánh main; job phát hành kiểm commit đã nằm trên main trước khi đăng bộ cài.
- Công cụ QA Google thật: tiêu chí G6 dò cả access token, refresh token và client secret dạng GOCSPX trong log, không chỉ client secret đã biết.
- Kiểm toán Control Center: đếm số lỗi nặng thật từ báo cáo bảo mật (trước in cứng 0), có lỗi nặng hoặc lỗi chạy thì thoát khác 0.
- Kiểm thử mới tests/sua-3929.test.js và hai ca mới ở tests/phieucan-ghi-chu.test.js. Dữ liệu đã lưu, biểu mẫu BM-01..BM-20 không đổi.

## 3.9.28 — Thanh menu trên cùng hiện đủ mọi mục
- Sửa lỗi 3.9.27: cửa sổ khoảng 1300 px (nhất là bảng màu Luxe) thì thanh menu trên cùng không đủ chỗ: “Định mức” bị nút Tối che một nửa, “Cài đặt” bị đẩy ra ngoài khung (menu cuộn ngang nhưng thanh cuộn bị ẩn), nút Tìm tràn mép phải.
- Thanh trên cùng tự đo lại khi đổi cỡ cửa sổ, bảng màu, chế độ Sáng/Tối hoặc chữ trên menu thay đổi. Đủ chỗ thì giữ như cũ. Thiếu chỗ thì bỏ biểu tượng trước mục menu, nút Tối, Sao lưu, Tìm chỉ còn biểu tượng (di chuột vẫn hiện tên); ô chọn nhanh bảng màu giữ nguyên. Vẫn thiếu thì menu xuống hàng riêng dưới logo.
- Kiểm thử đầu-cuối mới e2e-menu-tren: bảng màu Luxe, Kính Sương, Classic, sáng và tối, bề rộng 1366 đến 800 px: đủ mục, không mục nào bị che, cắt hay chồng nhau, bấm chuột thật vào Định mức và Cài đặt mở đúng màn.
- Kiểm thử đầu-cuối mới e2e-quet-man: đi mọi màn (menu trên cùng, từng thẻ, Báo cáo, Dữ liệu Google Sheets, chủ rừng, lô và từng mục nhập liệu của lô) ở bảng màu Luxe, Kính Sương, Kính Đêm, Classic, bề rộng 1366, 1100, 910 px: không màn nào cuộn ngang, có nút bị cắt, bị che, chồng nhau hay chữ bị cắt, không lỗi script. Chạy trên thanh menu 3.9.27 thì bộ này bắt đúng lỗi Định mức, Cài đặt bị cắt.
- Dữ liệu đã lưu, biểu mẫu BM-01..BM-20 và các bản in không đổi.

## 3.9.27 — Lưu an toàn khi dữ liệu trên máy vừa đổi từ nơi khác; sửa Dọn dẹp hồ sơ
- Lưu không còn đè mất thay đổi mới hơn: trước đây, khi dữ liệu trên máy đã được ghi từ nơi khác (cửa sổ khác, khôi phục, xóa hồ sơ...), lần lưu kế tiếp chuyển sang lưu toàn bộ bằng bản chụp cũ và có thể đưa hồ sơ của người khác về bản cũ. Nay lưu toàn bộ cũng kiểm phiên bản dữ liệu; lệch thì không ghi.
- Khi đó phần mềm đọc lại bản trên máy và đối chiếu từng chủ rừng, từng lô, từng danh mục: chỉ bên nào đổi thì lấy bên đó, rồi lưu phần của bạn không trùng. Mục cả hai bên cùng sửa thì giữ bản trên máy; bản của bạn được cất lại (lô rừng để ở bản nháp “Chưa lưu”), xem và khôi phục ở Tổng quan → “Thay đổi chưa ghi vì trùng” (Dùng bản của tôi / Bỏ). Không tự thử lại bằng dữ liệu cũ; đổi thư mục dữ liệu thì không ghi bản đang sửa vào cơ sở dữ liệu mới.
- Dọn dẹp hồ sơ → Đưa tất cả vào danh sách làm việc: hồ sơ không tải được không còn bị báo là thành công. Thông báo số đã nạp trên tổng số, nêu hồ sơ lỗi, có nút Thử lại; hồ sơ đã nạp hoặc đang sửa không bị ghi đè khi thử lại; cảnh báo hồ sơ còn trên máy được dựng lại theo danh sách thật.
- Dọn dẹp hồ sơ → Dọn tất cả: số hồ sơ đã xóa là số thật trong cơ sở dữ liệu (0 là 0); hồ sơ không còn trên máy được báo riêng và danh sách tải lại.
- Ô lọc ở Dọn dẹp hồ sơ: gõ chỉ lọc lại bảng, không đọc lại cơ sở dữ liệu và không vẽ lại ô nhập, nên không mất con trỏ khi gõ tiếng Việt liên tục. Danh sách đọc từ SQLite khi mở màn, bấm Làm mới hoặc sau khi nạp, xóa.
- Dữ liệu đã lưu, biểu mẫu BM-01..BM-20 và các bản in không đổi.

## 3.9.26 — Phiếu nhập kho theo từng phiếu cân
- Trang Xuất hồ sơ, thẻ Bảng kê thu mua và nhập kho, có nút “Tải phiếu nhập kho”: tạo file Word, mỗi phiếu cân đã lưu của rừng là một phiếu nhập kho, hai phiếu trên một trang dọc như phiếu cân (có đường cắt giữa trang), xếp theo ngày cân. Khổ giấy chọn như công cụ in phiếu cân: giấy lỗ 240 × 279 mm (mặc định) hoặc A4.
- Bố cục theo phiếu nhập kho công ty đang dùng: tên, địa chỉ công ty; PHIẾU NHẬP KHO, ngày (là ngày cân), số, Nợ/Có; người giao, phiếu cân số/ngày/xe, nhập tại kho, địa điểm, người bán (khách vãng lai); bảng STT, Hàng hóa, Mã số, ĐVT, Số lượng (chứng từ, thực nhập), Đơn giá, Thành tiền; tổng tiền bằng chữ; ký Người lập phiếu, Người giao hàng, Thủ kho, Giám đốc.
- Số lượng, đơn giá, thành tiền lấy từ phiếu cân như Bảng kê 02/TNDN. Số phiếu nhập tăng dần từ số nhập ở ô “Số phiếu nhập đầu tiên” (VD 1/012027/KL → 2/012027/KL). Ô để trống hoặc phiếu thiếu số thì in chấm để ghi tay và được nêu tên.
- Người lập phiếu và Giám đốc lấy từ Cài đặt → Công ty; Người giao hàng, Thủ kho, Nhập tại kho nhập ở thẻ (không lưu vào lô). Dữ liệu đã lưu không đổi.
- Hộp thoại Sửa phiếu cân: xóa trống ô Khối lượng (tấn) mà không đổi ô kg thì giữ số kg, tấn tự tính lại theo kg (trước đây mất cả kg và phiếu bị báo thiếu khối lượng).
- Lô đã chốt hoặc đã dừng: nút “Điền điểm tâm từ ranh giới” bị khóa như các thao tác ghi khác.
- Thẻ Bảng kê: ô Khổ giấy nhận lựa chọn ở mọi trình duyệt; ô Tên hàng, Nhập tại kho không tràn khung khi cửa sổ hẹp.
- Kèm các bản sửa từ đợt rà mã ngày 01/01/2027 (PR #172, chưa phát hành riêng): phiếu cân lệch giữa kg và tấn là lỗi phải sửa cho khớp (trước chỉ cảnh báo); sửa một trong hai ô kg hoặc tấn ở hộp thoại Sửa phiếu thì ô kia theo ô vừa sửa; chủ rừng còn lô đã chốt hoặc dừng không xóa hay dọn được ở Dọn dẹp hồ sơ (cần mở khóa lô trước); ô “In chi tiết ghi chú” đếm đúng số phiếu có ghi chú, kể cả phiếu có số cân tính theo khối lượng xe; bước đóng gói bộ cài dừng khi một kiểm tra gói báo lỗi.

## 3.9.25 — Lựa chọn in chi tiết ghi chú trên phiếu cân; bỏ ghi chú ở bảng tổng hợp nhập kho, báo cáo và phiếu thẩm định
- Màn In phiếu cân có ô “In chi tiết ghi chú của từng phiếu”, mặc định không chọn. Không chọn: dòng Ghi chú chỉ có ghi chú chung của công cụ in, như trước 3.9.22.
- Khi chọn, dòng Ghi chú của mỗi phiếu in thêm chi tiết của phiếu đó: nguồn khối lượng xe (phiếu có số cân tính lại, từ 3.9.22) và ghi chú riêng của phiếu (file nhập hoặc hộp thoại sửa phiếu), nối sau ghi chú chung. Ghi chú dài tự thu nhỏ chữ cho vừa dòng.
- Bảng tổng hợp nhập kho không còn dòng ghi chú về nguồn khối lượng xe. Số liệu trong bảng không đổi.
- Báo cáo xuất Word, Excel và bản in không còn phần “Ghi chú” cuối báo cáo. Các cảnh báo đó vẫn hiện ở màn xem trước báo cáo.
- Phiếu thẩm định chủ rừng (BM-17): cột “Ghi chú, dữ liệu trong app” đổi thành cột “Ghi chú” để trống cho người thẩm định ghi tay; không in giấy tờ, CCCD, tọa độ, diện tích vào cột này.

## 3.9.24 — Ranh giới lô rừng nhiều điểm tọa độ và xuất GeoJSON
- Mục Tọa độ và cự ly của thông tin rừng có ô Ranh giới lô: mỗi dòng một điểm vĩ độ, kinh độ (WGS84), dán được từ Excel (hai cột, cả cột X, Y ghi kinh độ trước), từ Google Maps, có cột số thứ tự hoặc dòng tiêu đề, dấu phẩy thập phân và độ-phút-giây. Cần ít nhất 3 điểm khác nhau, không thẳng hàng, các cạnh không cắt nhau; nhập sai thì chưa lưu và nêu dòng sai.
- Sơ đồ Mini GIS vẽ đúng hình lô theo các điểm ranh giới (hướng Bắc ở trên, thước tỷ lệ theo mét), nêu diện tích và chu vi theo ranh giới, cảnh báo khi lệch từ 5% so với diện tích khai báo hoặc khi điểm tâm nằm ngoài lô. Lô chỉ có điểm tâm vẽ sơ đồ minh họa như trước.
- Lô chưa có điểm tâm: dán ranh giới thì ô Vĩ độ, Kinh độ tự điền tâm hình học của lô; nút "Điền điểm tâm từ ranh giới" khi điểm tâm nằm ngoài lô. Các biểu mẫu in và cự ly tự tính vẫn dùng điểm tâm.
- Tải GeoJSON của lô đang mở hoặc của tất cả lô, theo cách của công cụ Excel to GeoJSON (IWC VN): mỗi lô một Feature, có ranh giới là Polygon khép kín, chỉ có điểm tâm là Point; tọa độ [kinh độ, vĩ độ] theo chuẩn GeoJSON.
- Lô cũ không đổi dữ liệu; tạo lô từ lô cũ không chép ranh giới.

## 3.9.22 — Khối lượng xe, bảng kê 02/TNDN và bảng tổng hợp nhập kho theo rừng
- Danh mục xe có Khối lượng xe (kg), nhập tay hoặc nhập Excel.
- Trang Xuất hồ sơ tải được Bảng kê thu mua 02/TNDN và Bảng tổng hợp nhập kho (Excel) cho từng rừng, số liệu lấy từ phiếu cân đã lưu. Thông tin thiếu để trống và được nêu tên.
- Đổi biển số trên phiếu cân: khối lượng hàng và tiền giữ nguyên; cân lần 2 lấy theo phiếu gần ngày nhất của xe mới, không có thì theo Danh mục xe; cân lần 1 = khối lượng hàng + cân lần 2. Xe chưa có số nào thì chỉ đổi biển số. Chọn lại xe cũ thì về số cân cũ.
- Phiếu có số cân tính lại ghi nguồn khối lượng xe ở dòng Ghi chú của bản in và dưới Bảng tổng hợp nhập kho. Phiếu khác in như trước.

## 3.9.21 — Hợp đồng chỉ in vị trí đang có người
- Hợp đồng giao khoán (BM-01), Biên bản nghiệm thu thanh lý (BM-14) và Giấy ủy quyền (BM-20) chỉ in đơn giá của vị trí đang có người trong đội. Vị trí đã có đơn giá nhưng không có người không còn in ra kèm chữ "chưa có người ở vị trí này". Số tiền, đơn giá bình quân và dữ liệu đã lưu không đổi.

## 3.9.20 — Sửa ô khối lượng khi sửa phiếu cân và kiểu số quốc tế ở ô cước
- Hộp thoại Sửa phiếu điền ô Khối lượng (tấn) bằng dấu chấm thập phân, phiếu cân có khối lượng chính xác đến kg không còn bị báo "Khối lượng không hợp lệ" khi lưu.
- Đơn giá vận chuyển (cố định, tấn/km của lô và của đội xe) và diện tích đội đọc, hiển thị theo Cài đặt → Hiển thị số. Kiểu Việt Nam (mặc định) đọc như cũ.

## 3.9.19 — Vá thư viện công cụ dựng bộ cài
- Nâng semver trong công cụ dựng bộ cài (app-builder-lib) lên 7.8.6, vá lỗi ReDoS GHSA-rfgr-cjwv-66j6. Chức năng và dữ liệu không đổi so với 3.9.18.

## 3.9.18 — Khôi phục từng lô, sao lưu SQLite và xuất ZIP Chỉ xem
- Ghi mốc khôi phục riêng cho lô đích, kể cả khi khôi phục dữ liệu giống bản đã lưu.
- Giữ bản nháp hợp lệ của lô khác nếu ứng dụng dừng khi đang xử lý bản nháp xung đột.
- Tạo gói sao lưu từng lô từ dữ liệu đã ghi vào SQLite.
- Lọc giấy tờ trùng khi nhập Google Sheets theo lô hoặc theo hợp đồng.
- Thông báo kết quả lưu ZIP Chỉ xem theo trạng thái thực tế của hộp thoại Windows.

## 3.9.17 — Bảo vệ bản nháp sau khôi phục và xác nhận lưu ZIP
- Đối chiếu bản nháp theo từng lô với dữ liệu đã ghi. Bản nháp xung đột hoặc thiếu mốc đối chiếu được cất riêng. Các lô có bản nháp hợp lệ vẫn khôi phục được.
- Google Sheets chỉ yêu cầu sao lưu trước lần ghi thực sự vào SQLite. Lỗi sao lưu giữ nguyên dữ liệu đã ghi và bản nháp đang sửa.
- Xuất ZIP báo theo kết quả lưu thực tế. Hủy hộp thoại Windows không báo tải xong và không tính hoàn tất.
- Cập nhật Electron lên 45.8.2.

## 3.9.16 — Giữ bản nháp khi tra cứu Sheets và xử lý lỗi riêng từng lô
- Tra cứu Google Sheets giữ phần thông tin lô đang sửa dở ở bản nháp. Khi không có thay đổi, ứng dụng không ghi SQLite.
- Mỗi dòng phiếu cân có lựa chọn riêng. Khi số phiếu và ngày cân trùng, cần chọn đúng dòng trước khi ghi biển số.
- Dòng Sheets sai CCCD hoặc có lỗi không chiếm khóa của dòng hợp lệ. Các dòng hợp lệ cùng khóa nhưng khác dữ liệu được báo cần đối chiếu.
- Phiếu có nhiều bản ghi đích được báo riêng. Lô hợp lệ khác trong cùng hợp đồng vẫn được lưu.
- ZIP nhiều lô chứa hồ sơ của các lô tạo biểu mẫu thành công và thông báo rõ lô lỗi.
- Thêm năm ca hồi quy cho các tình huống trên.

## 3.9.15 — Sửa lỗi xuất hồ sơ nhiều lô và nhập phiếu cân
- ZIP nhiều lô giữ đủ hồ sơ khi hai mã lô tạo ra cùng tên thư mục sau chuẩn hóa.
- Google Sheets đổi biển số đúng chuyến ở cả luồng theo hợp đồng và theo lô, dựa trên số phiếu, ngày cân và bản ghi đã đối chiếu.
- Nạp lại Excel đối chiếu theo số phiếu và ngày cân để tránh thêm phiếu trùng.
- Lô có phiếu chờ đối chiếu hiện trong kết quả nhập với nút mở lô và giữ cờ sao lưu SQLite trước khi ghi.
- Lô đã chốt hoặc dừng được bỏ qua, các lô hợp lệ trong hợp đồng vẫn được cập nhật.
- Bảng phiếu cân tự đưa trang hiện tại về phạm vi hợp lệ khi danh sách rút ngắn.
- Sáu ca hồi quy trong `tests/nhap-xuat-lo-3914.test.js` kiểm tra các trường hợp trên.

## 3.9.14 — Kiểm tra nguồn gốc đất theo FSC, cảnh báo CMND, xem hết việc cần làm, tải hồ sơ nhiều lô
- Giấy tờ đất (`10-c` `giayRowHtml`, `14` `saveGiay`): thêm ô **Mục đích sử dụng đất** (`mucDich`). Khung giấy tờ báo ngay khi ô này hoặc tên giấy ghi loại rừng bị loại (`giayDatCanhBao`).
- Lõi thuần `src/nhaplieu.js`: `rungCam` (đọc chữ đã bỏ dấu, cả tên đầy đủ và ký hiệu RPH, RDD, RSN, RTN, R.Tn, R.Tn.P, khoanh nuôi; nhận ra “rừng trồng”), `giayToDat` (dòng ghi loại rừng bị loại, có giấy chứng nhận hoặc giấy xác nhận chưa, giấy chưa ghi mục đích), `laCmnd`.
- Kiểm tra trước khi xuất (`10-a` `exportCheckTinh`, nhóm mới ở `src/kiemtra.js`): rừng phòng hộ, tự nhiên, đặc dụng, khoanh nuôi → mục chặn “Nguồn gốc đất: loại rừng không được khai thác”, chặn mọi biểu mẫu; rừng phòng hộ là rừng trồng → đối chiếu (cần Mẫu 03 và Mẫu 08/09); giấy chưa ghi mục đích → đối chiếu “Giấy tờ đất”; chủ rừng khai CMND 9 số → đối chiếu “CMND chủ rừng” (CMND vẫn hợp lệ khi nhập, theo quy tắc 18/11).
- Checklist FSC (`09` `checklistRung`): “Giấy tờ pháp lý đất/rừng” cần ít nhất một Giấy chứng nhận QSDĐ hoặc Giấy xác nhận; giấy “Khác” không thay được (gợi ý “Chưa có giấy chứng nhận QSDĐ (sổ đỏ) hoặc giấy xác nhận đất”).
- Phiếu thẩm định chủ rừng (`src/noidunghopdong.js` `docThamDinh`): dòng mục đích sử dụng đất in mục đích đã khai (“Ghi trên giấy: …”).
- Việc cần làm ở Tổng quan (`26`): thanh **Lọc** theo mức (chặn, cảnh báo, nhắc việc) và nút **Xem tất cả (N việc)** / **Thu gọn** thay cho dòng “… và N việc khác”. Trạng thái giữ trong phiên.
- Tải hồ sơ nhiều lô (`08` `tnlMo`, `taiNhieuLo`): nút ở Tổng quan mở hộp chọn lô kèm tình trạng; tải một file ZIP `HoSo_N_lo_yyyymmdd.zip`, mỗi lô một thư mục gồm đúng các file của “Tải toàn bộ hồ sơ” (bỏ file bị chặn) và tờ mục lục. Bỏ qua lô còn thay đổi chưa lưu, chưa đủ dữ liệu hoặc bị chặn hết, kèm lý do. Kết quả “Cập nhật và lưu vào lô” theo hợp đồng (`17-g`, `17-h`) có nút “Tải hồ sơ N lô vừa lưu” mở hộp này với các lô đó chọn sẵn.
- Kiểm thử mới `tests/nang-cap-3914.test.js` và `scripts/e2e-nang-cap-3914.js` (3 lô: rừng sản xuất, giấy “Khác”, rừng phòng hộ; tải 2 lô một gói); `scripts/e2e-viec-can-lam.js` thêm bước lọc theo mức.

## 3.9.13 — Bớt bước nhập phiếu cân và xuất hồ sơ: “Cập nhật và lưu vào lô” theo hợp đồng, “Ghi và lưu vào lô” khi tra cứu theo lô, tự thêm xe từ Danh mục, một nút tải toàn bộ hồ sơ
- Nút chính mới “Cập nhật và lưu vào lô” (`gsApplySave`, `17-h` `gsLuuLo`): ghi như trước rồi lưu ngay từng lô vừa đổi bằng đúng đường “Lưu dữ liệu vào lô” (`stSave`: cùng kiểm tra, cùng sao lưu, cùng hỏi khi trùng số phiếu ở lô khác). Lô lưu lỗi (ví dụ thiếu thông tin xe, phiếu cần đối chiếu) giữ nguyên bản nháp; kết quả nêu lý do kèm nút “Mở lô”. Lô đang có thay đổi chưa lưu từ trước thì không tự lưu. Nút cũ đổi tên “Chỉ ghi bản nháp” (nút phụ), hành vi giữ nguyên.
- Tự tích sẵn mọi phiếu Mới và Đổi khi mở hộp và khi bấm “Chọn phần mới” (`gsDefaults`). Trước đây phiếu Đổi chỉ tích khi đổi biển số, nên phiếu chỉ bổ sung giờ cân, cân 1/2 hay đơn giá không được ghi.
- Hộp xác nhận chỉ hiện khi tạo chủ rừng hoặc lô mới. Chỉ thiếu xe thì tự thêm xe vào danh sách xe của lô và báo trong kết quả (trước đây hỏi riêng).
- Hộp “Dữ liệu Google Sheets” theo hợp đồng, bảng phiếu cân (`17-g`, `17-h`): thêm ô “chọn tất cả” ở đầu cột chọn. Ô này chọn hoặc bỏ chọn mọi phiếu Mới/Đổi khớp bộ lọc và ô tìm đang dùng, ở mọi trang (bảng chỉ hiện 12 phiếu một trang). Phiếu Trùng, Nghi đổi số, Lệch CCCD vẫn khóa như cũ. Trước đây “Chọn phần mới” không tích các phiếu Đổi chỉ bổ sung giờ cân, cân 1/2 hay đơn giá, nên phải tích từng dòng qua từng trang.
- Tra cứu theo lô (`17-d`, `17-e`): nút chính mới “Ghi và lưu vào lô” (`lkApplySave`, `lkLuuLo`) ghi thông tin tra cứu rồi lưu phiếu cân đã chọn vào lô bằng `stSave` (cùng kiểm tra, sao lưu, hỏi trùng số phiếu). Trước đây phải ghi vào bản nháp rồi sang tab Vận chuyển bấm “Lưu dữ liệu vào lô”. Lô còn thay đổi chưa lưu từ trước, phiếu cần đối chiếu hay lưu lỗi thì phiếu giữ ở bản nháp và báo lý do. Nút cũ đổi tên “Chỉ ghi, phiếu cân để bản nháp”, hành vi giữ nguyên.
- Lưu dữ liệu vào lô (`11-d` `stXeTuDanhMuc`): biển số trong phiếu cân chưa có trong danh sách xe của lô mà đã có trong Danh mục xe thì tự thêm xe (chụp thông tin danh mục) trước bước kiểm tra, báo các xe đã thêm. Trước đây bị chặn “Biển … chưa có trong danh sách xe” cho đến khi bấm “Tự động gán & thêm nhanh toàn bộ xe”. Biển chưa có trong Danh mục vẫn chặn như cũ.
- Tab Xuất hồ sơ (`13` `panelXuat`): “Tải toàn bộ hồ sơ” thành nút chính ở đầu tab. Tải đợt 1, đợt 2, quy trình theo đợt và in đợt 2 (giấy trắng, in nền, in đè) gập trong khối “In nhiều đợt” (`#xuatNhieuDot`); khối tự mở khi lô chưa có phiếu cân hoặc đang in dở theo đợt, mở/gập tay thì nhớ theo lô trong phiên. Nút, mã thao tác và nội dung các phần giữ nguyên.
- Kiểm thử mới `tests/nang-cap-3912.test.js` (tự thêm xe từ Danh mục, nút ghi và lưu, bố cục tab Xuất hồ sơ). Bộ bọc e2e `scripts/_hd30.js` mở khối gập khi chờ phần tử bên trong (như người dùng bấm mở); `e2e-doichieu30`, `e2e-nghiemthu30`, `e2e-phieu-chua-gan` mở khối “In nhiều đợt” trước khi thao tác.
- Kiểm thử `scripts/e2e-sheets-hop-dong.js`: hợp đồng 300 phiếu (25 trang) bỏ chọn tất cả rồi chọn tất cả, phiếu ở trang 2 cũng được chọn; hợp đồng mới HD-I09 (lô, xe có sẵn) bấm “Cập nhật và lưu vào lô”: không hộp xác nhận, 3 phiếu vào dữ liệu đã lưu.

## 3.9.12 — "Sao lưu ngay" báo được lỗi chép sang USB / ổ ngoài
- Kho sao lưu, nút "Sao lưu ngay" (`bk:autoNow` trong `src/ipc/backup-ipc.js`): khi đã đặt thư mục sao lưu thứ hai (USB hoặc ổ ngoài), lệnh chờ bước chép sang thư mục đó (`autoBkCopyP`) xong rồi mới trả kết quả. Trước đây màn hình báo "Đã tự sao lưu" ngay khi bản chính xong, còn lỗi chép sang ổ ngoài (ổ đã rút, hết chỗ) không hiện ở lần bấm đó vì bước chép chạy sau trong `setImmediate`. Tự sao lưu chạy nền vẫn không chờ ổ ngoài, nên lưu, nhập và khôi phục không bị ổ chậm giữ lại (PR #153).
- Kiểm thử: `tests/goi-sua-398.test.js` thêm một ca kiểm tra `bk:autoNow` chờ `autoBkCopyP` trước khi trả kết quả.

## 3.9.11 — Vá thư viện đọc Excel của công cụ in phiếu cân, dọn tệp đích cũ sau khi đổi thư mục dữ liệu, sửa kiểm thử sao lưu chịu tắt máy
- Công cụ in phiếu cân (`renderer/PhieuCan.html`): thay khối thư viện SheetJS 0.18.5 nhúng sẵn (hai lỗ hổng khi đọc file Excel, CVE-2023-30533 và CVE-2024-22363) bằng đúng bản 0.20.3 mà giao diện chính dùng (`node_modules/xlsx/dist/xlsx.full.min.js`). Phần còn lại của file (bố cục mm, khổ giấy, chữ, mã công cụ) giữ nguyên từng byte; `tests/phieucan.sha256` cập nhật theo.
- Kiểm thử mới `tests/phieucan-sheetjs.test.js`: bản SheetJS nhúng từ 0.20.2 trở lên, ngoài khối thư viện thì trùng bản gốc, khối thư viện trùng `node_modules/xlsx`, và ghi rồi đọc lại bảng phiếu cân cho cùng dữ liệu.
- Đổi thư mục dữ liệu, chế độ ghi đè (`src/datamove.js`, báo cáo KCS 06/12 mục m8): ngay sau khi lưu cấu hình, `relocate` ghi phiếu `hakqn.sqlite.don-thay-cu` liệt kê các tệp `hakqn.sqlite*.thay-<stamp>` đã cất và bản `truoc-ghi-de`. Máy tắt trước khi xóa xong thì `recoverInterrupted` (lúc mở lại ứng dụng hoặc lần đổi/khôi phục sau) xóa nốt đúng các tệp đó, chỉ khi đích còn và bản `truoc-ghi-de` còn; trước đây chúng nằm lại vô thời hạn.
- Cùng chỗ: khôi phục tệp `.thay-` chỉ khi file chính vắng mặt, theo bộ cùng dấu thời gian (`-wal`/`-shm` trước, file chính sau). Trước đây một `-wal.thay-` cũ có thể bị đặt cạnh bản mới đã công bố, và SQLite sẽ áp WAL cũ lên bản mới. Kiểm thử `tests/datamove-don-thay.test.js`; `tests/relocate-sigkill-moi-pha.test.js` kiểm thêm pha `after-commit` không còn tệp đích cũ.
- `tests/backup-publish-sigkill-quet.test.js`: thay ngưỡng cố định `N - 4` bằng vị trí thật của thao tác xóa journal lấy từ vết thao tác (`tests/helpers/sigkill-quet.js` trả thêm `trace`). Ngưỡng cũ sai khi `fs.rmSync` đếm nhiều thao tác hơn (ví dụ Node 22.23 chạy thường báo lỗi ở k=24, N=29) dù mã sao lưu đúng.

## 3.9.10 — Đồng bộ khối lượng hồ sơ cũ, tên công ty trên phụ lục nhật ký, bản đồ mini GIS và kiểm tra màn hẹp
- Đối soát sản lượng (`32-b`): lô hồ sơ cũ chưa có phiếu cân nhưng có `klHoSoCu` lấy thực tế từ số này (như `src/tonghop.js` và in trọn bộ PDF), ghi rõ nguồn hồ sơ cũ; thôi báo 0 tấn và cảnh báo lệch giả 100%. Lô có phiếu cân vẫn đối soát theo trạm cân.
- Tổng quan (`09`): cột “Đã cân” và tỷ lệ đạt của bảng toàn bộ lô dùng `klHoSoCu` như `T.tt` và báo cáo, kèm nhãn “hồ sơ cũ (nhập tay)” và tổng phiếu cân trong chú thích.
- Phụ lục nhật ký truy xuất (`13-c`, `nkDocx`): tiêu đề và chân trang theo tên công ty đang mở (`theCompany()`), chỉ dùng “HAK GROUP” khi chưa có hồ sơ công ty.
- Bản đồ mini GIS (`34`): bỏ lưới cứng 280px + 220px, dùng hàng tự xuống dòng nên không tràn ngang ở cửa sổ hẹp.
- Thanh đầu trang: ở cửa sổ 700–950 px nút logo giữ đủ 34 px; trước đây bị ép còn 27 px và logo tràn khỏi nút (e2e đo ở 800 px phát hiện).
- Kiểm thử: `tests/v3910-dong-bo.test.js` (10 test cho bốn bản sửa), `tests/v3910-commit-recovery.test.js` (9 test cho nhánh khôi phục `commitRecovery` của sao lưu), `scripts/e2e-v3910.js` đo bố cục `header.top`, `#ctxBar`, màn nhập liệu, `#dsHdNc`, `#dsHdVc` và mini GIS ở 800, 1024 và 1280 px, kiểm tra đối soát, tổng quan, ghi chú tổng hợp (`thVe`), BM-02 của đội chỉ có Tổ trưởng và tên công ty trên phụ lục nhật ký; ảnh chụp bố cục nằm trong báo cáo e2e của CI. Không đổi giấy phép, khóa, Product ID, `src/mamay.js`, `renderer/PhieuCan.html`, HAKR1 hay nội dung pháp lý BM-01..BM-20.

## 3.9.9 — Sửa nút BM-02 theo đội, sao lưu phiếu cân Sheets vào bản nháp, tổng hợp lô một đội và kiểm thử cấp phép trên Windows
- Kiểm tra xuất: BM-02 xuất theo từng đội (`BM_THEO.doi` có `02`), một đội lỗi không còn khóa nút BM-02 của cả lô; đội chỉ có Tổ trưởng vẫn có BM-02 như `src/bieumau.js`.
- Bản nháp: nạp phiếu cân từ Google Sheets vào bản nháp luôn đặt cờ sao lưu, cờ giữ tới khi lưu bản nháp (sao lưu trước khi lưu lô).
- In phiếu cân: bộ lọc gắn với lô đang mở, đổi lô thì bỏ; bản đã lưu chỉ đọc lại khi dữ liệu đã lưu đổi, không gọi `HB.loadSync()` mỗi lần vẽ; khôi phục riêng từng lô làm mới bản đã lưu này.
- Tổng hợp: chủ rừng lấy khối lượng nhập tay của hồ sơ cũ (`klHoSoCu`) và ghi chú khi khác phiếu cân, ghi chú hiện dưới bảng trên trang tổng hợp; người ở lô một đội hoặc phiếu chưa gán đội được tính đúng số chuyến và tấn.
- In trọn bộ PDF: nơi lập mặc định theo công ty đang mở (`noiLapHienTai()`), thôi cố định "Quảng Nam".
- Kiểm thử: sửa nguyên nhân `e2e-capphep-html` lúc đạt lúc không trên Windows CI (mã máy tham chiếu tính lúc máy bận, PowerShell quá 6 giây); chờ màn kích hoạt trả lời thay cho chờ cố định. Thêm `tests/v399-sua-loi.test.js` và kiểm tra nút BM-02 trong `e2e-chan-bieu-mau`. Không đổi giấy phép, khóa, `src/mamay.js`, `renderer/PhieuCan.html`, HAKR1 hay nội dung pháp lý BM-01..BM-20.

## 3.9.8 — Sửa in ấn nhiều đội và doanh nghiệp vận chuyển, nguồn danh mục mới, khóa lô chỉ đọc
- In ấn: không còn lỗi khi lô chưa có Tổ trưởng; BM-12, BM-19 liệt kê đủ tổ trưởng mọi đội; BM-02 lập theo từng đội; bên vận chuyển là doanh nghiệp (BM-04, 09, 10, 19) in MST, trụ sở, người đại diện, chức vụ và ô ký đóng dấu; nơi lập lấy từ công ty đang mở thay vì cố định "Đà Nẵng"; báo cáo dùng tên công ty đang mở; mã BM nhận ra cả tệp trong thư mục con; bản in trọn bộ PDF dùng danh xưng và khối lượng hồ sơ cũ; sửa chỉ dẫn khối lượng thực tế.
- Dữ liệu: việc cần làm, tổng hợp, tìm kiếm và nhập từ danh mục đọc bảng mới (`dmDoiTuong`, `dmXe`) trước, dòng cũ chỉ bù; màn Danh mục mở đúng tab xe; `tripsOf` loại phiếu khớp nhiều đội xe; ghi vào hồ sơ có diện tích đo theo tọa độ (`dienTichGps`).
- Khóa lô: các thao tác thêm/đổi xe, hợp đồng, nạp dữ liệu bị chặn khi lô đã khóa; bỏ id `hdMoiTen` trùng.
- Sao lưu: chép sang thư mục thứ hai chạy riêng, không giữ cổng `afterAutoBackup`.
- Thêm kiểm thử hồi quy `tests/goi-sua-398.test.js`. Không đổi giấy phép, khóa, `src/mamay.js`, `renderer/PhieuCan.html`, HAKR1 hay cấu trúc pháp lý BM-01..BM-20.

## 3.9.7 — Sửa hồ sơ in Word/PDF, chồng chéo giao diện và cổng sao lưu khi nhập/khôi phục
- Sửa XML `<w:tblBorders>` dính dấu phẩy gây lỗi trên Microsoft Word; dòng ngày ký nhận mọi nơi lập.
- In trọn hồ sơ PDF dùng đúng mã BM-01..BM-20 theo `DOC_CODES`, lọc theo hình thức lô, ngày chuẩn, khung chữ ký không tách trang; sửa chỉ dẫn khối lượng và địa chỉ giao.
- Giao diện: chiều cao tiêu đề và thanh ngữ cảnh đo thật qua biến CSS, khóa ô cước hợp đồng vận chuyển, xóa trường khi bỏ tick, dấu ✓ đúng trường, gộp kế thừa lô, mở chủ đầu tiên khi chưa có lô.
- Bọc cổng `afterAutoBackup` cho `import:apply`, `lot:apply`, `bk:restore`, `bk:restoreOwner`, `bk:restoreForest`.
- Thêm kiểm thử hồi quy cho từng mục trên.

## 3.9.6 — Sửa phục hồi sao lưu và thay cơ sở dữ liệu sau khi bị tắt đột ngột
- Ghi nhật ký sao lưu nguyên tử (tên tạm rồi đổi tên): tắt đột ngột giữa lúc ghi không còn để lại nhật ký rỗng chặn các lần sao lưu sau.
- Khôi phục cơ sở dữ liệu bị ngắt sau khi Store đã mở bản mới (băm đã đổi) nhưng bản cũ đã cất đúng SHA-256 và bản đang chạy khớp MST, Product, databaseId: hoàn tác an toàn thay vì dừng ở REPLACE_RECOVERY_REQUIRED.
- Bổ sung kiểm thử SIGKILL theo từng thao tác ghi và từng pha cho `Manifest.publish`, `replaceDatabase`, `relocate`; bản sao lưu tốt giữ nguyên khi lỗi; nguồn khôi phục không tin cậy bị từ chối. Bằng chứng: `docs/EVIDENCE_BACKUP_JOURNAL_P0.md`.

## 3.9.5 — Đồng bộ bản nháp lô và lưu dữ liệu khi đang tự sao lưu
- Điền nhanh thông tin rừng và xóa dòng giấy tờ cập nhật bản nháp ngay.
- Xóa dữ liệu bảng cần xác nhận, giữ khả năng hoàn tác và bảo vệ xe còn phiếu cân liên kết.
- Lưu hoặc xóa chờ tự sao lưu trong thời hạn hữu hạn. Hiển thị nút đổi thư mục sao lưu khi cần để người dùng thử lại.

## 3.9.4 — Ghi tệp bền vững và hoàn tác khi mở Recovery
- Đồng bộ tệp tạm xuống đĩa trước khi thay tệp tài khoản, thành viên, mốc đồng hồ cấp phép, token Google và bản nháp.
- Khi mở giao diện Recovery thất bại, trả về lỗi và phục hồi trạng thái bộ chọn công ty, giấy phép và tài khoản trước đó.
- Ghi nhật ký lỗi khi mở cửa sổ ứng dụng và bổ sung kiểm thử hồi quy cho ghi tệp và Recovery.

## 3.9.3 — Sửa cổng quyền kích hoạt và race condition
- Cho phép bootstrap kích hoạt trong setup chỉ khi danh sách công ty hợp lệ, chưa hỏng và đang rỗng; danh sách có dữ liệu hoặc lỗi vẫn yêu cầu quyền quản trị.
- Tách trạng thái bận của `license:request` và `license:submit`; chặn quay lại danh sách khi đang xác minh giấy phép hoặc tạo dữ liệu, nhưng cho phép hủy request đang chạy.
- Hiển thị lỗi quay lại danh sách ở đúng vùng phản hồi của màn kích hoạt hoặc khung tạo dữ liệu.
- Bổ sung kiểm thử hồi quy cho setup rỗng/dữ liệu lỗi và các race condition request/submit.

## 3.9.2 — Khởi động, cấp phép và dữ liệu bền vững
- Tránh treo khi lấy mã máy bằng cache tiến trình, single-flight và timeout có dọn tiến trình con.
- Sửa quyền và hoàn tác luồng thêm công ty, quay lại danh sách, thoát màn kích hoạt; chặn mở chồng hộp thoại chọn thư mục.
- Ghi settings.json và companies.json bằng tệp tạm riêng, fsync trước khi đổi tên.
- Xóa biến kiểm thử trên bản đóng gói, giới hạn smoke test cho bản nguồn và QA.
- Ghim action của workflow kho giấy phép QA.


## 3.9.1 — Bảo vệ sao lưu, phục hồi và bản nháp

- Rà soát theo HAK MASTER V4.0 / .hakquality.json (không đổi quy cách bản in BM-01..BM-20, HAKR1 production vẫn tắt):
  - Bảo mật: cửa sổ công cụ in phiếu cân chặn điều hướng (will-navigate); đăng nhập Google chỉ mở URL `https://accounts.google.com/`
    (sai scheme/host/cổng/userinfo bị từ chối, ghi WARN OPEN_EXTERNAL_DENIED); e2e mới nạp chuỗi tấn công vào file Excel danh mục
    đối tượng/xe (xem trước, lưu SQLite, danh mục, tìm kiếm) — rà innerHTML ở ui/app: dữ liệu SQLite/Excel/Sheets đều qua esc() hoặc textContent.
  - Cấu trúc: gỡ vòng phụ thuộc doituong.js ↔ xedm.js (src/dttracuu.js); src/main.js 2636 → 715 dòng, tách sang src/ipc/*-ipc.js
    (khung, license, data, print, google, company, settings, backup) và src/main-*.js; tên kênh IPC, fromMainFrame, kiểm quyền giữ nguyên.
  - Ghi cảnh báo có ngữ cảnh thay cho catch rỗng ở congty-ds, company-account, database-lease, backup-manifest (src/canh-bao.js → nhật ký app).
  - scripts/kiem-kich-thuoc.js kiểm thêm maxLines và vòng require; CI chặn khi mã ứng dụng vượt 1000 dòng hoặc có vòng.
    hak_code_quality_test: 5 → 2 cảnh báo, 0 vòng (còn package-lock.json sinh tự động và công cụ QA một-file 10_LICENSE_CENTER/…RC2_RECOVERY_QA.html).
  - Kết quả CI run 48161755390 (ec5fa95, Windows + Ubuntu): unit 1541 test (1537 đạt, 0 lỗi); e2e 185/185 bộ, 3858 kiểm tra đạt, 0 lỗi;
    PDF bố cục đạt; cài đặt/nâng cấp/đóng gói bước 15–29 đạt. Job build nâng giới hạn 70 → 100 phút (run 48148234067 hết giờ ở mốc 70 phút).
- CI/CD phát hành: build-windows chỉ chạy cho PR vào main, thẻ `v*` và chạy tay (bỏ trigger nhánh tạm, không còn hai runner Windows chạy trùng);
  job release chặn khi phiên bản thẻ khác `package.json` hoặc BUILD_INFO.txt/.json; windows-ntfs-acl chạy trên PR vào main, main và thẻ `v*`
  (kiểm NTFS Standard User cũng là bước 7 của job build mà release phụ thuộc); fsc-oauth-session-ci theo dõi main và src/ipc/google-ipc.js, src/mo-url-ngoai.js.
- Ghi chú phát hành cập nhật đúng thực tế: thay thế SQLite qua staging/journal đã kiểm thử tự động; HAKR1 production TẮT; bộ cài kèm BUILD_INFO.txt/.json, SHA256SUMS.txt, chưa ký số.
- Bảo mật bản phát hành: tắt Electron fuses RunAsNode, NODE_OPTIONS và --inspect khi đóng gói (không nạp mã vào ứng dụng đã cấp phép qua biến môi trường); CI đọc fuse trong EXE phát hành và chặn nếu còn bật.
- Sửa: gia hạn giấy phép fsync tệp tạm trước khi đổi tên (mất điện không để lại giấy phép rỗng) — TC-14.
- Sửa: tệp tài khoản hồ sơ bị mất không còn cho thiết lập lại quản trị âm thầm — TC-67.
- Sửa: cho Tệp → Đổi công ty… khi giấy phép hết hạn giữa phiên — TC-04/TC-47.
- Sửa: migration tài khoản / lockout ghi nguyên tử, crash giữa chừng phục hồi được — TC-63.
- Kiểm thử đợt 12: đọc lại bản in BM-01..BM-20 so với bản chuẩn commit; migration từ bản HTML cũ; chèn lỗi giữa chép và commit khi migration giấy phép legacy; symlink / liên kết cứng journal trên Windows;
  đổi công ty khi đang chạy, step-up chế độ, khôi phục cùng MST khác UUID, dữ liệu chưa rõ chủ sở hữu, SIGKILL đăng ký trên Windows (docs/PHAN_LOAI_DOT12.md).

- Kiểm thử (không đổi mã sản phẩm): LC-35 cách ly hết hạn giấy phép giữa nhiều công ty (biên ±1 s, mở lại, A→B→C→A, đồng thời, lùi đồng hồ); sửa test LC-35/LC-41 và harness HTML cấp phép chập chờn; NTFS Standard User thêm ca restore khi sao lưu nguồn cấm đọc và thư mục sao lưu an toàn cấm ghi (81/81).
- Giấy phép: chấp nhận `issuedAt` trong tương lai tối đa 120 s (đồng hồ máy cấp phép đi trước); không đổi hạn dùng, chữ ký, ràng buộc máy/sản phẩm hay kiểm đồng hồ lùi.
- Nhập Excel: cảnh báo cột không nhận ra ở phiếu cân; danh mục đối tượng/xe báo lỗi rõ khi không nhận ra cột nào, thay vì nhập sai âm thầm.
- Kiểm thử: cổng thử chỉ khi không đóng gói cho nhánh "quản trị viên cuối" của CompanyUsers; CI kiểm gói production bắt buộc cổng này.
- Sửa: thay thế cơ sở dữ liệu không còn để lại tệp -wal/-shm mồ côi cạnh bản sao lưu truoc-thay-the.
- Kiểm thử Google giả lập: A→B→C→A (Ca 03) và đổi công ty/đăng xuất khi yêu cầu đang chờ (Ca 06); mỗi công ty có phiên Google riêng, không tự nạp phiên cũ khi mở lại ; token legacy `google-token.bin` không còn được tự nạp/chuyển/xóa (bỏ `migrateLegacyToken`).
- Bảo mật Google: `localhost`/`127.0.0.1` không còn mặc định tin cậy làm máy chủ token/Drive; chỉ endpoint Google (kể cả chuyển hướng). Callback loopback PKCE giữ nguyên.
- CI kiểm nội dung gói phát hành: không có tests, máy Google giả, bộ phát hành thử; chính sách chính thức, Recovery production tắt.
- Giữ thông tin và bản nháp từng lô khi ghi tra cứu thất bại. Khôi phục riêng giữ danh mục công ty đang dùng.
- Tách tệp in tạm theo công ty, cơ sở dữ liệu, tài khoản và lượt in.
- Kiểm hồ sơ và SQLite ở thư mục ngoài đã đăng ký khi Setup kiểm tra trước.
- Recovery QA giữ lại nhật ký nếu chưa hoàn tác được mật khẩu và chặn khi mất mốc thời gian đã lưu.

- Ràng buộc bản JSON đối chứng xuyên suốt xem trước và xác nhận khôi phục.
- Bổ sung kiểm thử giao diện phục hồi quản trị công ty và quản trị bản cài bằng khóa QA.
- Chặn Setup khi HAKQN đang chạy hoặc còn nhật ký giao dịch ở vùng đã kiểm tra.
- Tách lựa chọn bảng Google Sheets, Excel đang chờ và token theo phiên FSC; tránh tự khôi phục token legacy đã đăng xuất.

- Tách bản nháp desktop theo công ty, cơ sở dữ liệu và tài khoản. Giữ lại bản nháp cũ thiếu thông tin để tự động gán tài khoản.
- Setup kiểm tra giấy phép ở chế độ chỉ đọc. Dừng nếu SQLite đang giữ khóa ghi hoặc còn giao dịch chờ phục hồi.
- Giữ khóa ghi xuyên suốt quá trình đổi thư mục dữ liệu và phục hồi các file đã đổi tên nếu thao tác chưa commit thất bại.

### Nâng cấp HAK V3.3

- Đối chứng JSON legacy với SQLite có manifest cùng UUID; bổ sung E2E tài khoản và vai trò riêng từng công ty.

- Chặn đổi công ty khi xác thực quản trị, ràng buộc JSON theo UUID và thời hạn, bổ sung E2E cách ly backup.

- Kiểm thử xác nhận phục hồi, hủy xác thực, sai mật khẩu; kiểm tra lại Registry trước ghi.

- Bổ sung E2E hủy xác nhận phục hồi legacy ngoài kho, đối chiếu UUID và dữ liệu.

- Nhận nguồn SQLite legacy đủ điều kiện vào kho staging và bổ sung E2E ba công ty.

- Phục hồi đặc biệt SQLite qua xác nhận riêng và xác thực quản trị, giữ UUID đích.

- Chặn phục hồi từ database đang mở hoặc hard link của nó trước khi kiểm tra WAL.

- Khắc phục lỗi cú pháp snapshotFile, loại bỏ mã Store bị lặp và kiểm tra journal trước tái sử dụng snapshot.

- Bổ sung phân loại nguồn phục hồi và kích hoạt CI cho nhánh backup journal.

- Kiểm tra lại định danh trên snapshot staging và bổ sung test cách ly A-B-C-A.

- Sửa thông báo MST và E2E phân biệt cùng MST khác UUID với snapshot cùng UUID.

- Chặn restore sai định danh từng phần, kiểm tra WAL và nguồn JSON theo phiên.

- Xác thực lại quản trị khi restore và manifest snapshot trước migration; đóng SQLite khi migration lỗi.

- Kiểm thử journal: thư mục biến mất, bản rollback thiếu và phục hồi lại khi có bản đúng.

- Journal backup ghi trước thay thế, kiểm tra hash và phục hồi giao dịch dang dở.


- Manifest sao lưu tự động, kiểm tra định danh và hash khi làm mới/chép sang ổ thứ hai; bảo toàn manifest nhập SQLite ngoài.

- Backup toàn bộ: manifest SHA-256 theo file có định danh, đồng bộ JSON từ SQLite, xác minh bản chép ổ thứ hai.

- Bảo vệ định danh tại tầng di chuyển/restore SQLite, kiểm tra vùng đường dẫn dành riêng; bổ sung test snapshot và UUID.

- Registry: giữ databaseId, kiểm tra định danh trước mở/chọn lại/di chuyển/restore SQLite; chưa có luồng xác nhận thay thế databaseId.

- SQLite: UUID và Product ID trong marker; kiểm tra dữ liệu trước Store, chặn tạo DB trắng cho hồ sơ đã đăng ký.

- Siết xác minh chủ sở hữu DB legacy khi mở/gắn/chọn lại; lockout riêng thành viên, giữ tương thích throttle legacy.

- Registry: từ chối version không hỗ trợ, MST trùng hoặc sai và giấy phép lệch MST/dùng chung; không tự dựng lại registry có xung đột định danh.

- PR #122: lưu trạng thái giới hạn đăng nhập sai cho CompanyUsers và LocalAccount; bổ sung kiểm thử hồi quy.
- Bổ sung hồ sơ triển khai và ma trận 210 tiêu chí.

- Sửa hồi quy CI: dọn sidecar SQLite rỗng của bản sao, giữ mã lỗi đường dẫn và kiểm thử lockout bền.


## 3.9.0 — Nhiều công ty trên một máy

Giả định: mỗi công ty một giấy phép (HAK cấp một giấy phép cho mỗi công ty) và mỗi công ty một thư mục dữ liệu riêng. Không gộp nhiều công ty vào một cơ sở dữ liệu.

- Danh sách công ty trên máy lưu ở `companies.json`. Mỗi công ty có giấy phép riêng `license-<MST>.haklic` và thư mục dữ liệu riêng.
- Mở app khi có từ 2 công ty trở lên: hiện màn chọn công ty (tên, MST, thư mục, lần dùng cuối, tình trạng thư mục và giấy phép). Chỉ có một công ty thì vào thẳng.
- Đổi công ty ngay trong app: Tệp → Đổi công ty… hoặc nút trong Cài đặt. App hỏi lưu lô chưa lưu; nếu lỗi thì giữ nguyên công ty đang dùng.
- Nhập giấy phép của công ty chưa có trong danh sách: hiện khung “Tạo dữ liệu cho công ty này”, chọn thư mục. App tạo thư mục con theo MST, không ghi đè dữ liệu có sẵn (thư mục đã có dữ liệu cùng MST thì dùng lại, khác MST thì từ chối). Thư mục đã chọn phải còn, app không tự tạo lại ổ hay thư mục cha đã tháo.
- Màn chọn công ty có nút “Đổi thư mục” khi thư mục dữ liệu đã dời: chỉ cập nhật đường dẫn trong danh sách, không chép dữ liệu.
- Setup “Cài mới” không còn gắn dữ liệu cũ sang công ty khác (bỏ hộp xác nhận “Tiếp tục cài mới”): mã số thuế của giấy phép khác dữ liệu trên máy thì công ty của giấy phép được thêm như công ty mới (khung “Tạo dữ liệu cho công ty này”, hoặc thư mục Setup đã chọn, dữ liệu ở `<thư mục>/<MST>`); công ty đã có trong danh sách thì dùng lại mục đó. Dữ liệu công ty cũ giữ nguyên. Máy có giấy phép đã lưu còn hợp lệ và khớp dữ liệu thì Setup kết thúc (thoát 0) mà không hỏi giấy phép; công ty khác thêm trong app bằng “Thêm công ty”.
- Bộ cài có trang chọn thư mục dữ liệu (tham số `--hakqn-data-dir`, là thư mục cha). Setup tạo thư mục nếu chưa có, từ chối đường dẫn không đầy đủ hoặc gốc ổ đĩa. Trang bị bỏ qua khi cài im lặng, khi cập nhật và trên máy đã có HAKQN. Trang chọn thư mục dữ liệu của Setup chưa được kiểm chứng trên Windows; phải chạy workflow “Build Windows installer” (cài thử) trước khi phát hành.
- Máy đang dùng bản cũ tự chuyển lên danh sách công ty khi mở bản này: `license.haklic` được đổi tên thành `license-<MST>.haklic` sau khi giấy phép xác minh đạt, giữ bản `.bak`. Dữ liệu không bị di chuyển hay xóa.
- Giấy phép chưa có thông tin công ty giữ hành vi một công ty như cũ khi máy chưa có danh sách công ty; máy đã có danh sách thì không nhận giấy phép đó.
- Cài đặt → đổi thư mục dữ liệu từ chối thư mục đã thuộc công ty khác, kiểm tra trước khi chép.
- Thư mục sao lưu và thời điểm nhắc sao lưu lưu riêng từng công ty. Sau khi nâng cấp, lần đổi công ty đầu tiên có thể đặt lại nhắc sao lưu.
- Đăng nhập Google (bảng tính tra cứu) dùng chung cho mọi công ty trên máy.
- `companies.json` đọc lỗi (file bị phần mềm diệt virus / OneDrive giữ, không có quyền): app không coi là máy chưa có công ty và không ghi đè danh sách; khi mở thì hỏi Thử lại / Thoát, các thao tác đổi hay thêm công ty dừng và nêu đường dẫn file.
- “Chọn cơ sở dữ liệu khác” và “Dùng vị trí mặc định” ở màn lỗi dữ liệu kiểm tra thư mục không thuộc công ty khác trước khi đổi, rồi cập nhật thư mục trong danh sách công ty.
- Bản nháp tạm (phục hồi sau mất điện) lưu riêng từng công ty; bản nháp của công ty khác không được khôi phục vào dữ liệu đang mở và không bị xóa. Đổi công ty bị từ chối thì tự lưu bản nháp tạm bật lại.
- Không chọn được thư mục sao lưu (SQLite, JSON, thứ hai) đang là thư mục sao lưu của công ty khác, vì bản tự sao lưu đặt tên theo ngày. Thư mục sao lưu đã lưu trước đây mà trùng công ty khác thì khi mở công ty đó app dùng thư mục mặc định và báo; không đổi tên hay xóa file sao lưu nào.
- `companies.json` hỏng: app giữ bản `.bad` và dựng lại danh sách từ các file `license-<MST>.haklic` còn hợp lệ. Chỉ công ty có dữ liệu ở thư mục đang cấu hình (đúng MST) nhận lại thư mục đó; công ty khác hiện “Chưa rõ thư mục dữ liệu” và phải chọn bằng “Đổi thư mục…” trước khi mở.

## 3.8.0 — Cấp phép HAK v4, quên mật khẩu quản trị và công ty theo giấy phép

- Cấp phép offline HAK v4: màn kích hoạt khi mở lần đầu và trong bộ cài; giấy phép được kiểm tra lại mỗi lần mở app (chữ ký HAK, mã ứng dụng, mã máy, hạn dùng).
- Quên mật khẩu quản trị: bấm “Quên mật khẩu quản trị” ở màn đăng nhập, HAK cấp mã và file bằng giấy phép; sau khi xác minh, đặt mật khẩu mới. Tài khoản và dữ liệu giữ nguyên, ghi nhật ký.
- Công ty mua hàng lấy theo giấy phép HAK: tên, địa chỉ, mã số thuế, số điện thoại. Các trường này khóa, muốn đổi phải HAK cấp lại giấy phép.
- Đối chiếu mã số thuế với dữ liệu trên máy mỗi lần mở app; lệch thì không vào và nêu rõ lý do. Chọn thư mục dữ liệu, khôi phục bản sao lưu hoặc nhập dữ liệu của công ty khác cũng bị chặn.
- Giấy phép chưa có thông tin công ty: app vẫn chạy và thông báo nhờ HAK cấp lại. Có thể bật chính sách bắt buộc công ty trong bản phát hành sau.
- Bộ cài có trang chọn Cài mới hoặc Cập nhật thay đổi. Cài mới hiện cảnh báo khi mã số thuế khác dữ liệu công ty cũ; dữ liệu cũ không bị xóa.
- Màn kích hoạt gọn, vừa một khung hình; thông báo lỗi nằm ngay trên nút Kích hoạt.

## 3.7.5 — Sao lưu riêng từng lô và ổn định đối soát sản lượng

- Khôi phục từ gói lô chỉ thay lô đã chọn, giữ bản nháp các lô khác và dữ liệu dùng chung đang có.
- Thông báo khi chưa lưu nêu số phiếu cân cần đối chiếu. Kiểm tra mã trùng trước khi tạo lô từ hồ sơ cũ.
- Sửa màn Đối soát sản lượng và dự báo ngày hoàn thành. Hiển thị “Chưa kiểm tra được” khi tiền kiểm FSC gặp lỗi.

## 3.7.4 — Lưu và khôi phục theo từng lô

- Yêu cầu sao lưu trước khi lưu bản nháp Google Sheets áp dụng cho lô nhận dữ liệu. Có thể giữ bản nháp gặp lỗi và tiếp tục lưu các lô khác.
- Sao lưu JSON và SQLite kiểm tra và ghi từng định dạng riêng. Thông báo nêu bản dùng được và bước đổi thư mục hoặc thử lại.
- Khôi phục riêng cập nhật theo ID lô đích trên máy, giữ bản nháp của các lô khác và chỉ nhập lịch sử chốt của các lô được khôi phục.

## 3.7.3 — Phân tách độc lập lưu lô, Sao lưu nhanh 1-chạm, Khôi phục từng phần và tự nhận diện USB/Cloud

- **Phân tách độc lập lưu lô và dọn dẹp hồ sơ cũ**: Lưu lô mới hoặc sửa dữ liệu rừng không bao giờ bị chặn bởi các hồ sơ cũ chờ xóa hoặc chưa nạp. Khi phát hiện yêu cầu xóa nhiều chủ rừng, ứng dụng ưu tiên lưu thành công dữ liệu lô hiện tại và cung cấp nút hành động trực tiếp (“Hủy lệnh xóa cũ & Lưu lô ngay”, “Mở Dọn dẹp hồ sơ”, “Xác nhận xóa vĩnh viễn”) thay vì các thông báo bế tắc.
- **Sao lưu nhanh 1-chạm (Quick Backup `Ctrl+B`)**: Nút sao lưu nhanh đặt ngay trên thanh tiêu đề trên cùng (Header) kèm phím tắt `Ctrl+B`, tự động lưu dữ liệu đệm trước khi tạo bản sao lưu, loại bỏ cảnh báo thừa và phản hồi trạng thái tức thời.
- **Tự động nhận diện USB và Cloud Drive**: Nút quét 1-chạm tự động tìm và gợi ý ổ USB gắn ngoài hoặc thư mục Google Drive, OneDrive, Dropbox để thiết lập thư mục sao lưu thứ hai.
- **Xem chi tiết & Khôi phục từng phần từ bản sao lưu**: Cho phép mở xem chi tiết cơ cấu bên trong bất kỳ bản sao lưu nào (danh sách chủ rừng, số lô, số phiếu cân) và bấm khôi phục riêng lẻ một chủ rừng hoặc một lô rừng mà không làm thay đổi các hồ sơ khác trên máy.
- **Nhắc nhở sao lưu thông minh theo khối lượng việc**: Hiển thị nhắc nhở và hiệu ứng nhịp thở dịu nhẹ sau khi hoàn thành đợt nạp phiếu cân hoặc xuất biểu mẫu.

## 3.7.2 — Khắc phục kẹt lưu do chủ rừng rỗng và hoàn thiện Sao lưu / Khôi phục

- **Tự gỡ kẹt lưu (`BULK_DELETE`) do dòng chủ rừng rỗng**: Tầng lưu SQLite (`src/store.js`) phân biệt rõ chủ rừng thật và dòng chủ rừng rỗng hoàn toàn (0 lô rừng, chưa nhập tên/mã/CCCD/hợp đồng), cho phép ứng dụng tự động dọn sạch các chủ rừng tạo dở từ phiên trước mà không chặn lưu hàng loạt và không tạo thừa tệp sao lưu `truoc-xoa`.
- **Lưu bản sao lưu trực tiếp ra tệp / USB**: Bổ sung nút “Lưu bản sao lưu ra tệp / USB…” mở hộp thoại Lưu chuẩn của Windows để xuất tệp `.sqlite` hoặc `.json` có kiểm tra toàn vẹn ra bất kỳ thư mục ngoài nào.
- **Sao lưu lô rừng khi còn bản nháp**: Khi bấm “Sao lưu lô rừng” lúc lô đang có thay đổi chưa lưu, ứng dụng cho phép lưu lô ngay trước khi xuất gói sao lưu và luôn xuất từ dữ liệu đã lưu nhất quán, kèm báo lỗi chi tiết nếu thiếu thông tin gói.
- **Khôi phục tệp `.sqlite` ngoài máy khi đang bật bộ lọc kho**: Tự động đặt lại bộ lọc danh sách kho sao lưu để luôn mở ngay màn xem trước khôi phục.

## 3.7.1 — Định mức và danh mục dạng hộp thoại, cải thiện kiểm soát chéo lô

- Gồm các tính năng của 3.7.0, phiên bản chưa từng được công bố trên GitHub Releases.
- Định mức Gỗ keo, Nhân công và Thời gian khai thác hiển thị dạng bảng. Thêm và sửa bằng hộp thoại, giữ nội dung đang nhập khi cần sửa lỗi.
- Danh mục Ngành nghề / Chức vụ dùng hộp thoại thêm, sửa. Hợp đồng nhân công có hộp thoại chọn bên nhận khoán từ danh mục.
- Tăng tốc kiểm soát chéo lô khi mở hồ sơ có nhiều phiếu cân.
- Ô Mã chủ rừng cho phép gõ ngay cả khi đang chọn dùng CCCD. Khi gõ mã riêng, ứng dụng tự bỏ tích dùng CCCD.
- Có năm bảng màu, gồm Ocean. Tọa độ trên Mini GIS hiển thị năm chữ số thập phân.

## 3.7.0 — Kiểm soát chéo lô nâng cao, niêm phong tại Tiền kiểm soát, in bìa & mục lục A4, sơ đồ vị trí lô rừng (Mini GIS), bộ lọc danh mục & Theme Ocean

- **Khóa ô Mã chủ rừng khi dùng CCCD**: Ô nhập mã chủ rừng tự động khóa (`readonly`) ngay khi tích chọn "Dùng số CCCD làm Mã chủ rừng", tránh nhầm lẫn hoặc sửa lệch mã định danh.
- **Bàn làm việc bước 5**: Bấm vào bước 5 ("Cập nhật phiếu cân") chuyển thẳng đến tab con "Phiếu cân" thay vì mở trang chung.
- **Kiểm soát chéo lô nâng cao (Kiểm toán FSC)**: Cảnh báo xe có phiếu cân cùng ngày ở hai lô khai thác khác nhau khi thiếu giờ cân (`Chéo lô: xe cùng ngày ở hai lô`), bổ sung cho kiểm tra trùng giờ cân và người ở hai lô.
- **Niêm phong / Mở khóa hồ sơ tại Tiền kiểm soát**: Bổ sung nút thao tác trực tiếp "Niêm phong chốt lô" và "Mở khóa niêm phong" ngay tại thẻ Tiền kiểm soát xuất hồ sơ (tự động ẩn khi lô đang tạm dừng khai thác).
- **In bìa hồ sơ & mục lục 20 biểu mẫu FSC khổ A4**: Bổ sung mô-đun in chuẩn A4 gồm trang bìa hồ sơ khai thác FSC và bảng mục lục chi tiết 20 biểu mẫu (BM-01 đến BM-20) kèm thông tin nơi lập và ngày lập.
- **Sơ đồ minh họa vị trí lô rừng (Mini GIS)**: Tích hợp khung hiển thị vị trí lô rừng trực quan bằng vector SVG (tọa độ GPS trung tâm, la bàn hướng Bắc, thước tỷ lệ) kèm tính năng chép nhanh liên kết Google Maps vệ tinh vào bộ nhớ tạm (clipboard).
- **Thêm nhanh Bên nhận khoán tại chỗ**: Xóa nút "Mở Danh mục đối tượng" gây văng trang ở hợp đồng nhân công; bổ sung nút "+ Thêm bên nhận khoán mới" (Quick Modal tại chỗ, tự động gán quyền ký Nhân công và chọn ngay) kèm ô tìm kiếm nhanh Typeahead.
- **Bộ lọc Dropdown cho modal Chọn từ Danh mục**: Bổ sung các dropdown lọc theo Loại xe, Tình trạng tài xế (chọn xe) và Vị trí chức vụ, Tình trạng CCCD, Giới tính (chọn nhân công), lọc kết hợp tức thời và đồng bộ số lượng.
- **Bảng màu Ocean (Executive Blue)**: Bổ sung bảng màu Ocean xanh dương hiện đại đạt chuẩn tương phản WCAG AA (≥ 4.5:1) cho cả chế độ Sáng và Tối, chọn nhanh tại thanh tiêu đề trên cùng.
- **Kế thừa & bảo toàn nghiệp vụ**: Không thay đổi công thức kế toán, nội dung 20 biểu mẫu BM-01 đến BM-20, và giữ nguyên cấu trúc cơ sở dữ liệu SQLite v3.5.1 (không can thiệp migration).

## 3.6.0 — Giao diện điều hành: Tổng quan, Bàn làm việc, Danh mục dạng hộp thoại, nhật ký truy xuất

- Màn Danh mục: Thêm/Sửa đối tượng, xe, ngành nghề và chức vụ mở trong hộp thoại riêng (có Lưu thông tin / Hủy bỏ, Esc để hủy); Chức vụ, Ngành nghề, Quyền ký hợp đồng chọn bằng nút phân đoạn (quyền ký loại trừ nhau); bảng Ngành nghề / Chức vụ là danh sách sạch với nút Sửa, Ngừng / Xóa.
- Thông tin chủ rừng: Số hợp đồng, Họ tên, CCCD đứng đầu form kèm nút “Tra cứu Google Sheet”; chọn hợp đồng ở bảng Cha - Con rồi “Chọn hợp đồng này & Điền vào hồ sơ” để điền sẵn form (chưa lưu). Bỏ thẻ Google Sheets bị khóa ở cuối form.
- Vận chuyển: form Thêm xe chia khối Phương tiện / Chủ xe / Tài xế / Người ký (chọn chủ xe, tài xế từ Danh mục đối tượng, giấy tờ tự điền); bỏ các nút “Mở Danh mục …” gây văng màn hình, thêm hướng dẫn thêm xe ở tab “Xe và tài xế”.
- Hợp đồng vận chuyển: ô lọc nhanh và nút “+ Thêm người ký” (hộp nhỏ tại chỗ, tự chọn người vừa thêm); form Thêm xe có thẻ tóm tắt chủ xe / tài xế và nút “+ Thêm chủ xe / tài xế mới”.
- Danh sách chủ rừng (cột trái) dùng bộ lọc thông minh: tình trạng hồ sơ, tình trạng hợp đồng, số lượng rừng.
- Thanh tiêu đề: nút đổi nhanh Sáng / Tối và chọn nhanh bảng màu.
- Bàn làm việc (menu mới): sơ đồ quy trình 6 bước (Đã xong / Đang làm / Chờ xử lý / Bị khóa), các trạm công việc và hàng đợi việc cần xử lý của lô đang chọn với nút “Xử lý ngay”; khối Hướng dẫn bắt đầu được gỡ khỏi Tổng quan.
- Bảng hợp đồng Google Sheets: lọc theo khoảng tổng tấn và khoảng ngày ký (cùng chip trạng thái). Báo cáo Sổ theo dõi phiếu cân: lọc theo Đội xe và Nhà máy tiếp nhận (Word, Excel, in đều theo phần đã lọc). Các bộ chọn xe, chủ xe, tài xế có ô gõ lọc nhanh.
- Thông tin chủ rừng: bốn ô tra cứu (số hợp đồng, CCCD, họ tên, mã chủ rừng; Enter để tra cứu), ô tích “Dùng số CCCD làm Mã chủ rừng”, danh xưng chọn bằng nút và tự gợi ý theo tên (Thị → Bà, Văn → Ông); chọn hợp đồng từ Google Sheets thì tự lưu thông tin và tạo Rừng 1; chủ rừng còn trống không để lại dòng “(chưa đặt tên)”.
- Vận chuyển: nút “Tự động gán & thêm nhanh toàn bộ xe vào đội”; thẻ Đối soát sản lượng (dự kiến so với thực tế từ phiếu cân) ở mục Phiếu cân.
- Xuất hồ sơ: bảng Tiền kiểm soát (mục chặn xuất, mục cần đối chiếu, nút “Đi đến sửa”) và nút “Xuất trọn bộ hồ sơ FSC” dùng gói Toàn bộ hồ sơ có sẵn.
- Phiếu cân: thanh cảnh báo biển số chưa có trong đội xe có nút “Tự động gán & thêm nhanh toàn bộ xe vào đội” (xe có trong Danh mục được gán đủ thông tin, xe chưa có được tạo nhanh trong Danh mục xe); thẻ Đối soát sản lượng cảnh báo khi chênh lệch trên 15%. Thông tin chủ rừng: ô tích “Dùng số CCCD làm Mã chủ rừng” mặc định bật, bấm đúp dòng hợp đồng để điền. Tra cứu Google Sheets hiện huy hiệu “Ngoại tuyến - Dùng bản đệm gần nhất” khi mất mạng hoặc đồng bộ lỗi.
- Xuất hồ sơ: Nhật ký truy xuất nguồn gốc của lô (dòng thời gian từ các nhật ký đã lưu: tạo lô, nạp, đổi số phiếu, đổi biển số, in, ký, chốt lô); tải phụ lục .docx kẹp BM-18 hoặc in. Thêm xe, nhân công, phiếu cân bằng tay, từ Danh mục hoặc từ phiếu cân cũng được ghi vào nhật ký lô khi lưu.
- Thông tin rừng: thẻ Đối soát 3 nguồn diện tích đất rừng (Sổ đỏ, khảo sát / hợp đồng, đo GPS từ ToaDoRung), cảnh báo xung đột khi chênh trên 0,01 ha; hai ô diện tích mới chỉ tạo khóa dữ liệu khi có giá trị; cập nhật từ Google Sheets điền diện tích đo GPS. Form Thêm xe: nút “+ Thêm xe mới vào danh mục”.
- Gói lô rừng di động: hộp lưu lô mặc định đuôi .fscpkg (cùng nội dung niêm phong như .json); hộp mở lô nhận cả .fscpkg và .json. Form Thêm xe: mục “Chỉ định người khác…” chọn người ký của cả đội xe (có ô gõ lọc và thêm nhanh người ký).
- Tổng quan thành bảng điều hành: 4 chỉ số chính (sản lượng đã cân, diện tích quản lý, lực lượng tác nghiệp, tỷ lệ hồ sơ FSC hợp lệ), sản lượng 6 tháng, radar cảnh báo tuân thủ FSC, 5 lô khai thác tích cực nhất (30 ngày), 5 phiếu cân mới nhất và thao tác nhanh.
- Menu dọc các mục lô canh trái thẳng hàng; “Đội / Hợp đồng” đổi thành “Hợp đồng nhân công”.

## 3.5.1 — Kiểm soát phát hành và đối chiếu báo cáo

- Chỉ công bố bộ cài sau khi cả ba job kiểm thử đạt và mã băm bộ cài khớp thông tin bản dựng.
- Báo cáo chất lượng Google Sheets dùng ánh xạ biển số đã lưu.
- Báo cáo mặc định từ đầu tháng đến hôm nay. Các kênh IPC yêu cầu nguồn gọi là frame chính của cửa sổ hồ sơ.

## 3.5.0 — Ngành nghề và Chức vụ, Cài đặt chia tab, an toàn bản nháp, báo cáo chất lượng Google Sheet

### Điểm mới

- **Ngành nghề và Chức vụ:** hai danh mục mới (Danh mục → "Ngành nghề và chức vụ"), thêm / đổi tên / Ngừng sử dụng được. Người chọn nhiều chức vụ, chọn "Khác" thì phải chọn ngành; doanh nghiệp được chọn cả hai ngành. Danh sách Bên nhận khoán, nhân công, bên vận chuyển, tài xế lọc theo ngành khi đã khai (dữ liệu cũ chưa khai vẫn hiện như trước).
- **Chức vụ / Vị trí thống nhất; Danh mục Vị trí chi tiết** (nhiệm vụ, ghi chú); màn **Định mức chia 4 tab**.
- **Cài đặt dùng tab ngang** cùng kiểu Danh mục: Dữ liệu · Sao lưu và khôi phục · Google Sheets · Hiển thị · Hướng dẫn · Cần đối chiếu; **Sao lưu và khôi phục chia ba tab con** (Thao tác · Thư mục và lịch · Các bản sao lưu).
- **Hộp thoại trong ứng dụng thay `confirm()`** khi lưu lô có người / xe mới: liệt kê từng dòng kèm ô tích, "Thêm vào danh mục" hoặc "Chỉ lưu trong lô".
- **Lưới an toàn bản nháp:** lần lưu đầu tiên sau khi áp dữ liệu từ Google Sheets tự sao lưu file trước ("Trước khi lưu dữ liệu từ Google Sheets", giữ 10 bản; sao lưu lỗi thì không lưu); thanh "Chưa lưu" nêu "Gồm N lô, X chủ rừng mới, Y ánh xạ biển số"; hộp khi đóng còn nháp liệt kê cụ thể.
- **Báo cáo chất lượng Google Sheet** (Cài đặt → Google Sheets): bảng số đếm, chỉ đọc, không chứa thông tin cá nhân (CCCD, tên, địa chỉ, mã hợp đồng, số phiếu, biển số, mã rừng); có test bảo mật bắt buộc.

### Sửa lỗi

- **Bản nháp:** tách lõi thuần `src/nhap.js` kèm test mô hình ngẫu nhiên; sửa 4 lỗi mà test mô hình tìm ra ở ánh xạ biển số trong nháp, khôi phục bản nháp và hoàn tác về bản đã lưu (có test đỏ trước khi sửa).
- **Thông báo:** "Đã lưu dữ liệu vào lô…" vẫn hiện cùng kết quả chọn thêm danh mục.
- **Bảo toàn bản in:** 206/206 tài liệu biểu mẫu `.docx` giống từng byte so với v3.3.0. Không đổi cấu trúc cơ sở dữ liệu (không migration); các trường mới đều tùy chọn và chỉ ghi khi có dữ liệu.

## 3.4.0 — Tài xế theo xe, làm rõ Danh mục đối tượng, sửa khối lượng phiếu và giao diện

### Điểm mới

- **Tài xế thường chạy theo xe:** Danh mục xe có ô chọn tài xế (người có vai trò Tài xế trong Danh mục đối tượng) và cột Tài xế; thêm xe vào lô thì tên, CCCD, giấy phép lái xe của tài xế được điền sẵn (không ghi đè dữ liệu đã có); gói danh mục chuyển giữa các máy mang theo tài xế. Xe chưa gắn tài xế giữ dữ liệu y hệt cũ.
- **Danh mục đối tượng rõ hơn (chỉ đổi chữ):** thống nhất tên "Danh mục đối tượng"; "Đối tác (người)" thành "Thông tin cá nhân"; ô lọc "Có quyền ký hợp đồng"; có giải thích thông tin được chụp vào lô khi chọn.

### Sửa lỗi

- **Khối lượng phiếu cân:** chuỗi nhiều dấu phẩy như `1,250,000` không còn bị đọc thành 1,25 tấn (nay tính 0 kg, không đoán); `1.250,5` đọc đúng 1250,5 tấn; `1,250` vẫn là 1,25 tấn như cũ.
- **Mã dòng đã xóa:** ID dòng nhân công/xe đã xóa được lưu bền (`idDaCap`), phiên sau không cấp lại; lô chưa xóa dòng nào giữ dữ liệu y hệt cũ.
- **Sao lưu:** dọn thêm tệp tạm mồ côi dạng `.tmp-<pid>-<thời gian>` trong thư mục sao lưu.
- **Giao diện:** biến `--sel` cho hàng được chọn (sáng/tối); chữ phụ đạt tương phản AA; bảng nhân công và xe gọn như bảng phiếu cân (dòng thấp hơn gần một nửa ở khung nhỏ); 5 hộp thoại có nhãn truy cập (`aria-labelledby`).
- **Bảo toàn bản in:** 206/206 tài liệu biểu mẫu `.docx` giống từng byte so với v3.3.0.

## 3.3.0 — Dữ liệu Google Sheets theo hợp đồng, phân bổ phiếu cân vào rừng, đổi số phiếu, bản nháp đầy đủ

### Điểm mới

- **Màn "Dữ liệu Google Sheets" (đổi tên từ "Tra cứu"):** màn đầu là bảng toàn bộ hợp đồng (mã, chủ rừng, CCCD che giữa, ngày ký, số rừng, số phiếu, tổng tấn, trạng thái Đủ/Cần xem/Lỗi dữ liệu), tìm không dấu, lọc, phân trang. Mở một hợp đồng ra hộp thoại Cha–Con: danh sách rừng theo thứ tự nhập, ba thẻ Hồ sơ rừng, Tọa độ, Phiếu cân; chân hộp thoại cố định; khung hẹp xếp Cha trên Con.
- **Phân bổ phiếu cân vào rừng:** hợp đồng nhiều rừng phân bổ theo ngày cân, rừng nhập trước nhận đến hết sản lượng dự kiến (+ dung sai 5 %), rừng cuối nhận phần dư; có nút Phân bổ tự động, Phân bổ phiếu còn lại vào rừng N, Xóa phân bổ; cảnh báo "Vượt dự kiến"; phiếu chưa phân bổ không được ghi.
- **Ghép mã rừng:** ghép dòng hồ sơ rừng với mã rừng theo diện tích, địa chỉ, thứ tự; ghép tạm có cờ "cần xác nhận" và ô Mã rừng để đổi tay.
- **Nghi đổi số phiếu:** phát hiện phiếu Sheet nghi là phiếu đã có nhưng đổi số; người dùng chọn "Đổi số (giữ nguyên phiếu)" hoặc "Là chuyến khác"; mặc định không ghi; không cộng đôi khối lượng, tải lại không thêm lại. Thao tác "Đổi số phiếu" riêng ở bảng phiếu cân bắt buộc lý do, chặn trùng số và ngày, ghi nhật ký (`soLog`), giữ số cũ (`soCu`).
- **Mã hợp đồng nhiều CCCD:** cảnh báo nặng và xác nhận hai bước trước khi cập nhật.
- **Màn chủ rừng:** nút "Mở dữ liệu Google Sheets" và "Đối chiếu với Google Sheets" (họ tên, CCCD, ngày ký; số rừng và tổng tấn khi lô đã lưu mã hợp đồng); chênh lệch chỉ cảnh báo, không chặn lưu.
- **"Cập nhật vào hồ sơ" ghi vào bản nháp:** toàn bộ (chủ rừng, lô, rừng, tọa độ, giấy tờ, phiếu cân) vào bản nháp; chỉ lưu khi bấm "Lưu dữ liệu vào lô". Biển số chưa có trong danh sách xe của lô được liệt kê kèm ô "Thêm xe vào lô" (mặc định tích). "Lưu và đóng" lưu mọi lô nháp; bản nháp được khôi phục sau khi mở lại ứng dụng.
- **Nhận Sheet cũ:** mỗi tab chỉ cần cột đặc trưng bắt buộc; Sheet cũ đủ cột đọc như v3.2.0.
- **Tốc độ tra cứu:** chỉ mục theo mã hợp đồng và bỏ sắp xếp trong SQL; 2000 hợp đồng tổng hợp trong khoảng 0,25 giây (trước đó khoảng 2,1 giây).
- **Bảo mật:** mọi giá trị từ Sheet qua `esc()`; CCCD che giữa ở bảng và tiêu đề; `limit` truy vấn bị chặn; `npm audit --omit=dev` không có lỗ hổng.
- **Bảo toàn bản in:** 206/206 tài liệu biểu mẫu `.docx` giống từng byte so với v3.2.0.

## 3.2.0 — Bố cục mới V10.4, bộ lọc thông minh HAK_SMART_FILTER, hoàn tất 28/28 E2E suites và cải tiến sao lưu/khôi phục

### Điểm mới

- **Bố cục mới V10.4 & HAK Enterprise Design System:** Tái cấu trúc quy trình nhập liệu theo chuẩn phân hệ, phân nhóm Danh mục (`#navDm`), chuẩn hóa điều hướng combobox đối tác/xe và thanh thao tác Action Bar.
- **Bộ lọc thông minh HAK_SMART_FILTER:** Tích hợp bộ lọc tìm kiếm nâng cao cho danh mục đối tượng, xe và bảng nhập liệu.
- **Hoàn tất 28/28 E2E Test Suites:** 100% các bộ kịch bản kiểm thử tự động trên Electron + SQLite vượt qua thành công trên môi trường Windows.
- **Sửa các lỗi thực tế:** Bảo lưu mảng nhân công có ID hợp lệ khi chuyển đổi mô hình ký trực tiếp; sửa tính khối lượng báo cáo đội khi còn phiếu chưa gán đội; hỗ trợ song song cả số phiếu và mã liên kết cho biến số và lương phụ cấp.
- **Tối ưu hiển thị compact:** Tinh chỉnh khoảng cách đệm trên màn hình 1366×768 tỷ lệ zoom 150%, đảm bảo hiển thị đủ 3 dòng và độ tương phản đạt chuẩn AA ≥ 4,5:1.
- **Cải tiến sao lưu và khôi phục:**
  - Sao lưu toàn bộ dạng `.json` mang đủ lịch sử bản chụp các lần chốt lô như `.sqlite`; khôi phục giữ nguyên bản chụp.
  - Chủ rừng cùng ID nội bộ mà CCCD khác hẳn khi khôi phục sẽ dừng lại để đối chiếu, không tự gộp.
  - Thư mục sao lưu SQLite và JSON cài đặt riêng; tự động sao lưu SQLite theo chu kỳ (2 giờ, hằng ngày, hằng tuần).
  - Khôi phục kiểm tra cấu trúc và phiên bản TRƯỚC khi xem trước hay ghi.
- **Bảo toàn bản in:** 206/206 tài liệu biểu mẫu `.docx` giống từng byte so với bản gốc.

## 3.1.0 — Danh mục đối tượng và xe, hợp đồng theo danh sách, phiếu cân trong hợp đồng, phân bổ khối lượng, quy trình nhập chặt hơn

### Điểm mới

- Thông tin rừng và chi tiết hợp đồng có danh sách mục bên trái. Thông tin giao hàng và cước chung thuộc cấp rừng. Cài đặt dùng danh sách dọc.
- Thêm màn xem trước phiếu cân trong ứng dụng, lấy phiếu đã lưu và lọc theo hợp đồng, biển kiểm soát, khoảng ngày. File công cụ in gốc được giữ nguyên.
- Khi khôi phục dữ liệu cũ, nhân công và xe chưa nối được với danh mục xuất hiện trong Cần đối chiếu.
- Hai câu hướng dẫn ở Cài đặt → Hệ thống (thẻ “Thư mục sao lưu” và “Nhắc sao lưu”) không còn nhắc menu “⋯ Thêm” đã bỏ từ 3.0: nay ghi Cài đặt → Sao lưu và khôi phục → Sao lưu toàn bộ (phiếu #15). Có kiểm thử tự động chặn chữ hướng dẫn cũ (“⋯ Thêm”, “Tab Phiếu cân”) ngoài chú thích.
- CCCD 9 hoặc 12 chữ số ở mọi nơi (phiếu #14, quyết định CHỦ): CMND 9 số và CCCD 12 số (kể cả “000049067005”) không còn cùng khóa khi nạp nhân công vào bản nháp (trước đây gộp nhầm hai người, đổi tên người cũ); danh mục lao động / xe cũ, tra cứu Google Sheets (cờ, nhận dạng truy vấn), báo cáo thiếu thông tin nhận CMND 9 số; ô số Excel mất số 0 đầu được bù đúng (8 số → 9 số, 10–11 số → 12 số). Một quy tắc duy nhất ở `src/nhaplieu.js`; không đổi dữ liệu đã lưu, không đổi bản in.
- Phiếu cân dùng một khóa duy nhất (số phiếu bỏ khoảng trắng và viết hoa, cộng ngày cân) khi nạp Excel, dán, thêm tay và nạp từ HoSoKeo. “PA 1” và “PA1” cùng ngày là một phiếu và bị chặn, thông báo nêu dòng và hợp đồng đã có phiếu. Cùng số phiếu nhưng khác ngày là hợp lệ, chỉ cảnh báo; ở bước Cần đối chiếu, “Là chuyến khác” giữ được số phiếu khi ngày khác.
- Thông tin chủ rừng có ô chọn từ Danh mục đối tượng (phiếu #09): chọn thì điền sẵn họ tên, danh xưng, CCCD, ngày cấp, nơi cấp, địa chỉ; hồ sơ giữ bản chụp (sửa danh mục sau không đổi hồ sơ đã lưu), vẫn nhập tay được; CCCD nhập tay trùng người trong danh mục thì cảnh báo, không chặn.
- Xuất BM-08, BM-14 khi có đội chưa có phiếu cân nào (phiếu đã gán hết cho đội khác): hộp cảnh báo như phiếu chưa gán đội, nêu tên đội; vẫn xuất được, số in không đổi.
- Khung xem trước HoSoKeo bỏ ô “Điền tổng … tấn vào Khối lượng khai thác thực tế”: khối lượng thực tế của lô lấy tự động từ tổng phiếu cân, ô này không có nơi để điền.
- **Cảnh báo khi xuất BM-08 / BM-14 còn phiếu cân chưa gán đội (phiếu #03, ND-01, C-02).** Ở chế độ phân bổ “theo phiếu”, phiếu chưa gán đội không được tính cho đội nào, nhưng BM-08 và BM-14 vẫn chia khối lượng theo số người của đội, trong khi màn Phân bổ chỉ ghi “chưa phân bổ” (hai nơi hai kết quả, không ai báo). Theo quyết định của CHỦ (18/11/2026) **không chặn xuất**: các nút xuất BM-08, BM-14, gói “Đợt 2”, “Toàn bộ hồ sơ”, đường in đợt 2 và gói Chỉ xem hiện hộp cảnh báo nêu số phiếu, tổng tấn, tên từng phiếu và phần mỗi đội sẽ in. “Quay lại gán phiếu” không xuất và mở bảng gán phiếu theo đội; “Vẫn xuất, chia theo số người” xuất đúng như trước (số in không đổi: 206/206 tài liệu và 38/38 tài liệu BM-08, BM-14 của ca C-02 giống từng byte). Lựa chọn chỉ áp dụng cho lần xuất đó, một gói chứa cả BM-08 và BM-14 chỉ hỏi một lần. Lô đã chốt hoặc đã dừng (chỉ đọc) không hỏi. Màn Phân bổ và danh sách hợp đồng nêu “x t (n phiếu) chưa gán đội; khi in … chia theo số người” thay cho “0 t” / “—” im lặng. Mục “Phiếu cân chưa gán đội” ở Kiểm tra trước khi xuất giữ mức đối chiếu. Lõi: `HAKPhanBo.chuaGanXuat` (`src/phanbo.js`), `b.phieuChuaGan` ở `doiOf`; kiểm thử: `tests/phieu-chua-gan.test.js`, `scripts/e2e-phieu-chua-gan.js`. Công cụ `scripts/so-ban-in.js` chọn “Vẫn xuất” khi hộp hiện để vẫn so được bản in với bản cũ.

- Số liệu khối lượng thống nhất (phiếu #02): tổng phiếu cân tính một cách duy nhất (làm tròn từng phiếu đến kg rồi cộng) ở Tổng quan, tổng hợp, phân bổ, đọc phiếu cân và bộ lọc HoSoKeo; khối lượng phiếu ghi từ HoSoKeo làm tròn đến kg (dữ liệu cũ không bị đổi). Mọi so sánh biển số xe dùng một quy tắc chuẩn hóa; báo trùng biển số theo biển đã chuẩn hóa.
- Danh mục là nguồn người và xe (phiếu #05): lưu lô không còn ghi vào danh mục lao động / xe cũ; người hoặc xe mới của lô được hỏi rồi thêm vào Danh mục đối tượng / Danh mục xe và dòng lô nối theo ID. Chủ rừng, thành viên, người ký nhập CCCD 9 hoặc 12 số; mã chủ rừng so không phân biệt hoa thường; cảnh báo (không chặn) khi CCCD chủ rừng trùng chủ rừng khác, khi thể nhân / pháp nhân trùng tên mà chưa có CCCD / MST, và khi Nhân công, Tài xế thiếu ngày sinh, ngày cấp, nơi cấp, địa chỉ. Khôi phục gói lô nối thể nhân không CCCD theo họ tên và ngày sinh; không xác định duy nhất thì đưa vào Cần đối chiếu, không nhân đôi.
- Đầu lô gọn (phiếu #10): tab chủ rừng, đường dẫn, “Danh sách rừng · Tiến độ”, Sao lưu và + Rừng mới nằm trong một khối đầu lô hai hàng; nút Xóa rừng chuyển xuống cuối khung Thông tin rừng. Ở khung hẹp (đến 1100 px) cột mục lên thành thanh ngang, bảng phiếu cân được cả bề rộng.
- Phím Tab và Esc trong hộp thoại (phiếu #10): Tab / Shift+Tab giữ trong hộp trên cùng; Esc ở hộp “Lưu / Bỏ / Quay lại” là Quay lại; tiêu điểm đầu vào nút Lưu. Nhãn “Chọn file Excel” đổi thành “Nhập Excel” như Danh mục.
- Tương phản màu (phiếu #10): màu lỗi ở bảng màu có skin đạt 4,5:1 (nền sáng); nhãn trung tính ở chế độ tối không đè màu nhãn đạt / cảnh báo / lỗi.

Cấu trúc SQLite v15 (chuyển một chiều, tự sao lưu file trước khi chuyển). Biểu mẫu in ra không đổi so với 2.3.0 (so bản in: 206/206 tài liệu giống từng byte).

### Bố cục
- Cài đặt nằm trên thanh chính; Hướng dẫn, Giao diện, Sao lưu và khôi phục chuyển vào Cài đặt (bỏ menu “⋯ Thêm”, thanh chính một dòng ở 1024 px / 150 %).
- Tab Nhân công / Vận chuyển mở **danh sách hợp đồng**; chọn (chuột hoặc Enter) → trang chi tiết có tên rừng, số hợp đồng, “Quay lại danh sách”; lưu xong ở lại đúng hợp đồng.
- Rời màn còn thay đổi: Lưu / Bỏ thay đổi / Tiếp tục chỉnh sửa. Mở danh mục từ hợp đồng rồi “Quay lại” đúng chỗ, giữ bản đang nhập.
- Màn hợp đồng gọn hơn (phiếu #06): đầu hợp đồng một dòng, một thanh công cụ (Thêm / Chọn file / Dán / Tải mẫu / Tra cứu HoSoKeo / In), tiêu đề cột một dòng, cột Thao tác không đè cột số, hai nút Sửa / Xóa đã lưu nằm ngang; ở 1366×768 phóng 150 % thấy được ít nhất 3 dòng phiếu cân khi mở.
- Khung cảnh báo không chặn của các bảng nhân công, xe, phiếu cân gập thành một dòng có số lượng và nút “Xem” (không mất cảnh báo nào); khung lỗi chặn luôn mở.
- Cài đặt không còn cột chủ rừng bên trái; bảng danh mục rỗng không có thanh cuộn ngang. Tab Xuất hồ sơ: khung Vòng đời và Sổ văn bản gập mặc định (Vòng đời tự mở khi lô đã chốt, dừng hoặc lưu trữ). Nút đang bị khóa (như Chốt hồ sơ) có viền nét đứt, chữ đạt tương phản AA. Chữ hướng dẫn cũ (“⋯ Thêm”, “Tab Phiếu cân”) đã sửa trong ứng dụng và `docs/HUONG_DAN.md`.

### Danh mục
- **Danh mục đối tượng:** pháp nhân (đại diện, chức danh) / thể nhân (bảng Đối tác: họ tên, CCCD, ngày cấp, nơi cấp, hạn CCCD, thường trú, giới tính, SĐT, GPLX và hạn, vị trí mặc định, chức danh ký); vai trò Nhân công / Tài xế / Chủ xe; quyền ký Vận chuyển / Nhân công riêng; lọc theo vai trò, tìm, ngừng sử dụng; Excel xem trước (mới / trùng / thay đổi / lỗi); CCCD trùng, MST, GPLX được kiểm; số lưu dạng văn bản.
- **Danh mục xe:** BKS chuẩn hóa không trùng, chủ xe theo ID; Excel xem trước, sửa dòng tại chỗ, BKS đã có khác chủ xe hiện cả hai.
- **Vị trí:** mã ổn định; đổi tên cập nhật định biên, định mức BHLĐ, đơn giá, dòng nhân công của lô đang lập. Có lô đã chốt dùng tên cũ thì định biên / định mức BHLĐ giữ mục tên cũ (thêm bản tên mới) để in lại lô chốt đúng.

### Hợp đồng, phiếu cân, phân bổ
- Người ký HĐVC từ đối tượng có quyền ký Vận chuyển (`hdvc.benKy`); bên nhận khoán từ quyền ký Nhân công (`doi.benNhanKhoan`); thành viên từ vai trò Nhân công (một người được ở hai đội, ghi chú đội khác); xe từ Danh mục xe, mỗi xe một lần trong một hợp đồng. Dòng lô nối `nguoiId`, `viTriId`, `xeId`; ID dòng giữ khi sửa. Xóa người có chấm công: liệt kê ngày công trước.
- Phiếu cân trong HĐVC: Tra cứu HoSoKeo / Nạp Excel / Thêm phiếu cân; phiếu mới vào hợp đồng đang mở, xe chỉ tự chọn khi BKS khớp duy nhất (khớp duy nhất xe của hợp đồng khác thì theo xe đó); bảng kết quả nạp (rừng, hợp đồng, số phiếu, ngày, KL, BKS nguồn, xe); đổi xe lưu ID dòng giữ BKS gốc; chuyển hợp đồng chọn lại xe. In BM-09/10 theo hợp đồng của phiếu.
- Phân bổ khối lượng: một đội nhận toàn bộ; hai đội chọn phiếu theo đội hoặc chia đều (kg nguyên, 1 kg lẻ cho đội đứng trước); từ ba đội theo phiếu; xem trước, “Lưu phân bổ”; lô chốt dùng kết quả lúc chốt.

### Lưu, chuyển dữ liệu, sao lưu
- Kiểm quan hệ ở tầng SQLite trong một giao dịch (mã `QUAN_HE`: đội, hợp đồng, xe, phiếu, ID dòng trùng) — sai thì không ghi gì.
- v15: dựng danh mục mới từ danh mục cũ (mỗi CCCD một người, gộp vai trò; doanh nghiệp → pháp nhân), gán ID dòng, chuyển chấm công sang ID dòng khi duy nhất, nối hợp đồng / phiếu; không xác định duy nhất → **Cần đối chiếu**, dữ liệu gốc giữ; lô đã chốt không đổi.
- Gói lô mang danh mục lô dùng; khôi phục trên máy danh mục khác nối theo CCCD / MST / BKS / tên vị trí (người cùng CCCD khác tên → Cần đối chiếu).

### Kiểm thử
- Mới: `e2e-danhmuc30`, `e2e-hopdong30`, `e2e-phieu30`, `e2e-phanbo30`, `e2e-nghiemthu30`, `e2e-nangcap30`; unit `danhmuc3`, `chuyendoi30`, `quanhe`, `goidm`. Bỏ `e2e-danhmuc`, `e2e-nguoi-chung`, `e2e-doitac-mot-nguon` (màn cũ đã thay). Các e2e viết trước 3.0 chạy qua lớp `scripts/_hd30.js` (tự mở hợp đồng khi bấm tab).

## 2.3.0 — Dán từ Excel, mục lục gói in, phụ lục in lại / ký lại, gói Chỉ xem, in trong app, hướng dẫn lần đầu

Sáu tính năng còn lại của kế hoạch 2.2 (đợt 1–3). Không đổi cấu trúc SQLite (vẫn v14), không đổi cách tính và nội dung các biểu mẫu BM-01…BM-20.

### Sửa lỗi sau rà soát PR #17–#21
| # | Lỗi (trước) | Sửa (sau) |
| --- | --- | --- |
| 1 | PR #21 đổi hẳn cách chia khối lượng / diện tích cho các đội sang “phần dư lớn nhất”: lô nhiều đội đổi số so với bản đã in (10 tấn chia 3 đội: 3,333 / 3,333 / 3,334 thành 3,334 / 3,333 / 3,333), mẫu đã in hoặc đã ký chuyển “dữ liệu đổi”, lô đã chốt in lại ra số khác giấy đã ký | `src/doi.js` `chia`: giữ cách chia từ trước (làm tròn từng đội, đội cuối nhận phần còn lại) nên **số của mọi lô giữ nguyên như bản đã in**; chỉ khi cách đó cho một đội số âm (lượng rất nhỏ: 0,002 tấn chia 4 đội ra -0,001) mới chia lại theo phần dư lớn nhất. Test: 3.000 bộ lượng / số đội ngẫu nhiên — tổng khớp đến 0,001, không âm, bằng cách cũ khi cách cũ không âm |
| 4 | Lệnh khôi phục `import:preview` / `import:apply` chuyển nguyên tùy chọn từ giao diện xuống tiến trình chính: khi gộp phần “lịch sử bản chụp” của PR #20 (`goiLichSu`), giao diện chèn được bản chụp tùy ý vào bảng `chot_goi` mà không qua kiểm tra | Tùy chọn từ giao diện đi qua `LoRung.optsKhoiPhuc`: chỉ giữ cách xử lý (`strategy`) và mã lô mới (`maMoi`); mọi tùy chọn nội bộ bị bỏ |

### Tính năng mới
1. **Dán từ Excel** (tab Nhân công, Vận chuyển, khung phiếu cân): nút “Dán từ Excel” mở hộp dán; chép vùng ô trong Excel / Google Sheets **gồm dòng tiêu đề** rồi Ctrl+V. Dữ liệu đi qua đúng đường nạp file (cùng kiểm tra, cùng bảng so sánh thêm / cập nhật / bỏ, cùng bản nháp và nút Lưu). Số ghi kiểu Việt Nam (`12,5`, `1.234,5`) thành số; CCCD, điện thoại, số có 0 đứng đầu, ngày giữ nguyên. Thiếu tiêu đề hoặc thiếu cột bắt buộc thì báo tên cột và không nạp.
2. **Mục lục gói in:** gói “Toàn bộ hồ sơ”, đợt 1, đợt 2 có thêm `00_Muc_luc.docx` đứng đầu: STT, mã mẫu, tên biểu mẫu, lập cho ai (đội / đội xe), số bản, tên file.
3. **Phụ lục in lại, ký lại:** Sổ in ghi “ký lại lần N” từ lần ký thứ hai; nút “Phụ lục in lại, ký lại” (tab Xuất hồ sơ) tải bảng theo dõi các mẫu đã in hoặc ký từ lần thứ hai, kèm thời điểm và lý do.
4. **Gói Chỉ xem:** “Tải gói Chỉ xem (.zip)” gồm `XEM_HO_SO.html` (một trang tóm tắt tự đủ, không script, mở bằng trình duyệt bất kỳ: chủ rừng, lô, đội, đội xe và số văn bản, nhân công, xe, phiếu cân, chốt hồ sơ, nhật ký vòng đời) và thư mục `Bieu_mau` (các biểu mẫu xuất được + mục lục). Gói không có file sao lưu nên không nhập lại được vào phần mềm.
5. **In trong app:** “In tóm tắt hồ sơ” (tab Xuất hồ sơ) và “In báo cáo” (màn Báo cáo) mở hộp thoại in của Windows. Bản in dựng trong cửa sổ ẩn không chạy script. Biểu mẫu Word vẫn in bằng Word như cũ.
6. **Hướng dẫn lần đầu:** màn Tổng quan hiện “Hướng dẫn bắt đầu” gồm 6 bước, tự đánh dấu bước đã xong theo dữ liệu, có nút mở đúng nơi làm bước kế tiếp; ẩn được và mở lại ở ⋯ Thêm → Hướng dẫn bắt đầu.

### Kiểm thử
- `tests/tienich.test.js` (7 ca), `scripts/e2e-tien-ich.js` (25 kiểm tra, Electron + SQLite thật; lệnh in được kiểm bằng cách ghi PDF).

## 2.3.0 (phần) — hiệu năng mở app và lưu, kho sao lưu, tự sao lưu khi đóng, Ctrl+S

Rà soát hiệu năng, quy trình nhập liệu và sao lưu trên bộ dữ liệu lớn. Không đổi cấu trúc SQLite (vẫn v14), không đổi cách tính và nội dung biểu mẫu, không đổi chữ ký nội dung của mẫu đã in.

### Hiệu năng
Đo bằng `scripts/perf-dulieu.js` (Electron thật, SQLite thật): 50 lô × 2.000 phiếu cân, danh mục 4.500 dòng lao động và 900 dòng xe, 10 lô đã chốt, file SQLite ~33 MB. Cùng một máy, trước và sau; số đo ở `reports/perf/truoc-C.json`, `reports/perf/sau-C.json`. Mỗi chỉ số đo một lượt (thời gian vẽ là số nhỏ nhất của 3 lần); các lượt đo lặp lại dao động khoảng ±30 %.

| Chỉ số | Trước | Sau |
| --- | --- | --- |
| Mở app đến khi hiện Tổng quan | 8.061 ms | 3.234 ms |
| Lưu lần đầu khi sửa một ô (lưu toàn bộ) | 2.410 ms | 1.631 ms |
| Lưu lần sau khi sửa một ô (theo phần thay đổi) | 1.087 ms | 711 ms |
| Lưu một dòng danh mục | 282 ms | 187 ms |
| Vẽ tab Xuất hồ sơ (tất cả) | 175 ms | 56 ms |

| # | Nguyên nhân (trước) | Sửa (sau) |
| --- | --- | --- |
| C1 | Màn Tổng quan, Báo cáo, Việc cần làm tính **chữ ký nội dung** của mọi biểu mẫu cho **mọi lô** (dựng và băm cả file Word sẽ in), dù chữ ký chỉ dùng để so với mẫu đã xác nhận in: ~6 trong 8 giây mở app | Chữ ký tính **khi cần đọc** và nhớ theo phiên bản dữ liệu (`ui/app/13`, `src/quytrinh.js` `evaluate`): mẫu chưa in không dựng file; mẫu đã in vẫn so đúng chữ ký như cũ. Kết quả trạng thái in / ký không đổi |
| C2 | Mỗi lần sửa một ô, chỉ mục kiểm tra chéo lô phân tích lại ngày giờ của **mọi phiếu cân ở mọi lô** | Khóa phiếu, biển số chuẩn hóa, khoảng giờ cân nhớ theo từng phiếu, kèm các trường nguồn và so lại mỗi lần dùng (`src/cheolo.js`): phiếu không đổi thì không phân tích lại |
| C3 | Mỗi lần lưu, từng lô đã chốt / dừng được giải mã và chuẩn hóa toàn bộ để kiểm khóa chỉ đọc | Lô giống hệt bản đã lưu (so chuỗi JSON) được bỏ qua ngay (`ui/app/02` `loKhoaViPham`); lô có khác vẫn kiểm đầy đủ |
| C4 | Mở app: mọi dòng nhân công / xe đều tra danh mục để gán ngày chụp, kể cả dòng đã có ngày chụp | Chỉ tra danh mục cho dòng chưa có ngày chụp (`src/danhmuc.js` `ganNgayChup`) |

### Sao lưu và lưu trữ
1. **Kho sao lưu** (Cài đặt → **Sao lưu và khôi phục**; cũng mở từ nhãn “Tự sao lưu: …” ở thanh ngữ cảnh và ⋯ Thêm): liệt kê mọi bản sao lưu trong thư mục sao lưu và thư mục thứ hai theo loại (tự động hằng ngày, sao lưu toàn bộ, trước khi nâng cấp / khôi phục / khôi phục lô / xóa), thời điểm, dung lượng, tổng dung lượng, lọc theo loại; **kiểm tra** từng bản (toàn vẹn, phiên bản cấu trúc, số chủ rừng / lô); **xóa** bản cũ. Chỉ thao tác trên file đang có trong danh sách; file tên khác và cơ sở dữ liệu đang dùng không bao giờ bị đụng (`src/khosaoluu.js`).
2. **Khôi phục từ bản `.sqlite` ngay trong app** (trước đây phải đóng phần mềm và chép file bằng tay): xem trước số liệu trên máy và trong bản sao lưu → thay toàn bộ. Đi qua đúng đường “Khôi phục toàn bộ → Thay toàn bộ” (`Store.applyImport`): kiểm toàn vẹn hồ sơ đã chốt, sao lưu dữ liệu hiện tại (`truoc-khoi-phuc-…`), ghi trong một giao dịch; bản hỏng dừng trước khi sao lưu hay ghi. Bản cấu trúc cũ được nâng cấp trên bản chép tạm, file sao lưu gốc không đổi. Bản chụp của các lần chốt trước trong bản sao lưu được chép theo. Hoàn tác bằng cách khôi phục lại từ bản “Trước khi khôi phục”.
3. **Tự sao lưu chứa việc làm trong ngày:** trước đây bản của hôm nay chỉ tạo lúc mở lần đầu trong ngày (tức dữ liệu của hôm trước) và phiên làm việc để máy qua đêm không có bản mới. Nay khi **đóng phần mềm** và **mỗi 2 giờ**, nếu dữ liệu đã đổi thì bản của hôm nay được làm mới: ghi file tạm, kiểm tra, rồi thay bằng một lần đổi tên (lỗi thì bản cũ còn nguyên); thư mục sao lưu thứ hai thay theo. Không đổi gì thì không ghi lại. Nút **Tự sao lưu ngay** ở kho.
4. **Giới hạn dung lượng:** bản tự tạo `truoc-khoi-phuc-…` và `truoc-khoi-phuc-lo-…` giữ 20 bản gần nhất mỗi loại (như `truoc-xoa-…`). Trước đây không giới hạn, mỗi bản là cả cơ sở dữ liệu.
5. **Nhãn trạng thái sao lưu** ở thanh ngữ cảnh: “Tự sao lưu: hôm nay / hôm qua / N ngày trước / tắt”, đổi màu cảnh báo khi đến hạn nhắc sao lưu toàn bộ.

### Dễ dùng
- **Ctrl+S** lưu lô đang mở (như nút “Lưu dữ liệu vào lô”); ô đang gõ được ghi nhận trước khi lưu.
- **Menu ⋯ Thêm bị cắt chữ** khi thanh điều hướng xuống dòng (cửa sổ rộng 1366 trở xuống, là cỡ mặc định): bảng chọn tràn ra ngoài mép trái. Nay tự canh trái khi tràn và không vượt quá cửa sổ.

### Sửa lỗi
| # | Lỗi (trước) | Sửa (sau) |
| --- | --- | --- |
| D1 | Lô đang có thay đổi chưa lưu, rồi khôi phục chính lô đó (hoặc khôi phục toàn bộ): dấu “chưa lưu” và bản đã lưu cũ còn lại, nên lần lưu kế tiếp có thể ghi lại bản **trước khi khôi phục** của lô | Sau mọi lần thay dữ liệu từ ngoài (khôi phục toàn bộ, khôi phục lô, khôi phục từ kho), bản nháp, dấu “chưa lưu” và bản đã lưu được đặt lại theo đúng dữ liệu vừa nạp (`dbThayToanBo`, `ui/app/29`) |

### Kiểm thử
- `tests/khosaoluu.test.js` (9 ca): liệt kê theo loại, kiểm tra bản tốt / hỏng / cắt dở, khôi phục và hoàn tác, bản hỏng không ghi gì, lô đã chốt hai lần còn nguyên vẹn sau khôi phục, bản v1.0.0, xóa có giới hạn, làm mới bản tự sao lưu, giữ 20 bản.
- `scripts/e2e-kho-sao-luu.js` (34 kiểm tra, Electron + SQLite thật): đóng app làm mới bản hôm nay, màn kho, khôi phục từ bản tốt và bản hỏng, hoàn tác, xóa, đường dẫn ngoài danh sách bị từ chối, Tự sao lưu ngay, Ctrl+S, menu ⋯ Thêm ở cửa sổ hẹp.

### Chưa làm (đề xuất)
- Lần lưu đầu tiên sau khi mở app vẫn là lưu toàn bộ (hành vi có chủ ý, có kiểm thử `e2e-luudelta`); với bộ dữ liệu đo ở trên mất khoảng 1,6 giây, một lần mỗi phiên.
- Mở app vẫn nạp toàn bộ hồ sơ vào bộ nhớ; với hàng trăm lô nên chuyển sang nạp theo lô khi mở.

## 2.2.0 — Bản ổn định sau v1.4.33

Bản 2.2.0 gồm phần này và bốn phần “2.2.0 (phần)” bên dưới, cùng các bản 2.1.0 và 2.0.0 (chưa từng phát hành công khai; bản công khai gần nhất là v1.4.33).

### Thay đổi
- **Phiên bản hiện ở đầu trang** (“· Phiên bản 2.2.0” cạnh tên ứng dụng), lấy từ chính bản cài; kiểm tra khói của bộ cài (kể cả sau khi cài đè lên v1.4.33) so số này với `package.json`.
- **Phạm vi gói sao lưu riêng lô đối với lô đã chốt nhiều lần** được ghi rõ ở thông báo sau khi sao lưu, màn xem trước khi khôi phục và hướng dẫn: gói chỉ mang **bản chốt hiện hành** (một bản chụp, phiên bản và dấu vân tay giữ nguyên); bản chụp các lần chốt trước ở lại máy đã chốt (bảng `chot_goi`, có trong Sao lưu toàn bộ dạng SQLite); nhật ký vòng đời (lần chốt, lý do mở khóa, dấu vân tay từng lần) đi theo gói. Hành vi sao lưu, khôi phục không đổi.

### Sửa lỗi
- **Đóng ứng dụng và chọn “Bỏ thay đổi và đóng” mà lần mở sau vẫn hỏi khôi phục bản nháp** (lộ ra ở CI Windows, lượt 141): sau khi bản nháp tạm được xóa lúc đóng, bộ hẹn giờ tự lưu 1 giây của giao diện có thể ghi lại nó trước khi cửa sổ kịp đóng, và lần xóa có thể chưa kịp ghi xuống đĩa. Nay việc tự lưu tạm dừng hẳn khi đang đóng có chủ ý, và ứng dụng ép ghi bộ nhớ trình duyệt xuống đĩa trước khi đóng. Hồi quy: `scripts/e2e-nhap-tam.js`.

- **Số văn bản theo đội xe cố định theo từng đội (sửa lỗi của mốc `d6e46c4`):** ở mốc đó, khi hai đội xe cùng dùng một số, hậu tố `.1`, `.2` được tính theo **vị trí đội lúc xuất**, nên số của một đội đổi khi đổi thứ tự đội, thêm hoặc xóa đội khác (A: `07.1` → `07.2` → `07`). Nay **không còn hậu tố theo vị trí**: số in ra là số riêng **lưu theo ID đội xe**, để trống thì là số chung của lô.
  - **Cấp số:** Sổ văn bản (tab Xuất hồ sơ) → “Điền … ô số còn trống theo quy tắc” lưu số đầy đủ `STT/NĂM/HĐVC-MÃLÔ` và `STT/NĂM/XNKL-MÃLÔ` cho từng đội xe; STT đã cấp không cấp lại cho đội khác kể cả khi đội bị xóa. Xem trước và tải file không cấp số, không ghi gì.
  - **Hồ sơ cũ đã in bằng số chung:** Sổ văn bản hiện số đang in của từng đội xe và nút **“Xác nhận số trên giấy”** (lưu số đầy đủ đó thành số riêng của đúng đội); chỉ ghi sau khi bấm và “Lưu dữ liệu vào lô”. Lô đã chốt vẫn chỉ đọc (mở khóa có lý do nếu cần sửa).
  - **Trùng số:** các đội xe cùng in số chung của lô → mục đối chiếu “Số văn bản đội xe dùng chung” nêu đủ các đội (không chặn). Hai đội có **số riêng trùng nhau** → mục chặn “Số văn bản đội xe trùng” nêu cả hai đội, chặn BM-04, BM-09, BM-10 của các đội đó cho tới khi người dùng sửa; phần mềm không tự nối hậu tố vào số đã lưu.
  - BM-04 dùng số hợp đồng của đội xe; BM-09, BM-10 tham chiếu hợp đồng và biên bản của cùng đội; cùng một nguồn số ở xem trước, xuất lẻ, ZIP, in đầy đủ và in đè. Hồi quy: `tests/sovb-doixe.test.js`, `scripts/e2e-so-doi-xe.js` (31 kiểm tra), `scripts/e2e-nhieu-doi-xe.js` (17 kiểm tra, lô bốn đội xe: không giới hạn số đội; in nền rồi in đè với số riêng từng đội), `scripts/e2e-nghiemthu-dot2.js`.
- **Lịch sử bản chụp các lần chốt:** khung Vòng đời lô liệt kê mọi bản chụp còn lưu trên máy (phiên bản, dấu vân tay, thời điểm), kiểm riêng từng bản; bản chụp cũ hỏng được báo kèm mã lô, phiên bản, lý do và không ảnh hưởng bản hiện hành. Bản chụp cũ đi theo **Sao lưu toàn bộ (.sqlite)**; gói sao lưu riêng lô chỉ mang bản hiện hành (ghi rõ ở cả hai nơi). Hồi quy: `scripts/e2e-chot-sqlite.js` (19 kiểm tra).
- **Chế độ kiểm thử:** file tải về được ghi ở thư mục tạm rồi đổi tên khi xong, để bộ kiểm thử không đọc phải file đang ghi dở (CI Windows lượt 142, `e2e-haidot`). Không ảnh hưởng bản cài.

### Kiểm thử
- `scripts/e2e-chot-hai-lan.js` (42 kiểm tra, Electron + SQLite thật, chặn mạng): chốt lần 1 → mở khóa có lý do → sửa PA1 12,5 → 13,75 tấn → chốt lần 2; hai bản chụp trong SQLite; gói chỉ mang bản lần 2; khôi phục vào cơ sở dữ liệu mới (chỉ đọc, nguyên vẹn, giữ lý do mở khóa, dấu vân tay không đổi); gói thiếu bản chụp, sai dấu vân tay, JSON cắt dở dừng ở xem trước (nêu mã lô, phiên bản, lý do), máy đích và file nguồn giữ nguyên.
- `scripts/e2e-nghiemthu-dot2.js` bổ sung: tiền công (BM-08, BM-14) và cước (BM-10) đối chiếu bảng tính tay; số biên bản, ngày; tờ nền và tờ in đè cùng khổ giấy, chiều giấy, lề, đầu/chân trang; in đè chỉ hiện nội dung bổ sung.
- `tests/phien-ban.test.js`: `package.json`, `package-lock.json`, tên bộ cài, CHANGELOG và ghi chú phát hành cùng một số phiên bản, lớn hơn bản công khai gần nhất.

## 2.2.0 (phần) — toàn vẹn hồ sơ đã chốt và nghiệm thu in đợt 2 (mốc tái hiện cce3907)

### Sửa lỗi
| # | Lỗi (trước) | Sửa (sau) |
| --- | --- | --- |
| T1 | Chốt lô rồi đổi riêng `f.chot.hash`: `nguyenVen()` vẫn trả `true` (dấu vân tay của gói không được kiểm) | `src/vongdoi.js` kiểm **riêng hai điều kiện**: (1) gói lưu lúc chốt đúng cấu trúc và dấu vân tay tính từ **chính chuỗi gói** khớp `chot.hash`; (2) dữ liệu nghiệp vụ hiện tại khớp bản chụp. Đổi `chot.hash` → “Dấu vân tay không khớp” |
| T2 | `f.chot.goi = "{"` (JSON cắt dở): `nguyenVen()` ném `SyntaxError`, màn hình lô hỏng | Không bao giờ ném lỗi: “Gói hỏng (JSON)”; lô vẫn mở được ở chế độ chỉ đọc, các lô khác không ảnh hưởng |

Kết quả kiểm (`kiemToanVen`): `nguyen-ven`, `chua-chot`, `thieu-goi`, `thieu-hash`, `json-hong`, `sai-cau-truc`, `hash-khong-khop`, `du-lieu-khac`; `nguyenVen()` vẫn là boolean cho nơi cũ. Dữ liệu so bằng chuỗi chuẩn (khóa sắp thứ tự) sau khi chuẩn hóa cấu trúc đội, bỏ các khóa vòng đời (`chot`, `luuTru`, `dung`, `nhatKy`): gói do bản cũ tạo (lô chưa có đội, nhật ký trong gói) không bị báo nhầm; ghi nhật ký, lưu trữ sau khi chốt vẫn là nguyên vẹn.

### Thay đổi hành vi người dùng cần biết
- **Lô đã chốt có gói bất thường:** dải đỏ nêu mã lô, phiên bản chốt và lý do; lô vẫn mở chỉ đọc để đối chiếu. Phần mềm **không** tự mở khóa, tự chốt lại hay tính dấu vân tay mới cho gói cũ (`hashDL` chỉ ghi khi gói qua kiểm). Mở khóa vẫn bắt buộc lý do và ghi nhật ký.
- **Khôi phục một lô / khôi phục toàn bộ:** lô đã chốt trong file có gói hỏng, dấu vân tay sai, sai cấu trúc hoặc dữ liệu khác bản chụp → dừng ở bước xem trước (không có nút ghi; khôi phục toàn bộ khóa mọi cách xử lý, kể cả thay toàn bộ); tiến trình chính cũng từ chối (mã `GOI_HONG`) trước khi sao lưu hay ghi. Hồ sơ trên máy, các lô khác và file nguồn giữ nguyên; chọn bản sao lưu khác để đối chiếu.
- **Sao lưu một lô có gói hỏng:** vẫn ghi file (để đối chiếu) nhưng báo rõ file đó sẽ không khôi phục được.

### Kiểm thử
- `tests/toanven.test.js` (12 ca, gồm hồi quy T1, T2 và khôi phục thất bại); `scripts/e2e-toanven.js` (Electron + SQLite thật: hỏng gói ngay trong SQLite, đóng mở lại, sáu loại gói sao lưu, gói bản cũ, khôi phục toàn bộ).
- `scripts/e2e-nghiemthu-dot2.js`: nghiệm thu in đợt 2 (BM-08, 09, 10, 14) bằng dữ liệu đã lưu — ca in cả bộ trên giấy trắng; ca in nền → xác nhận → đóng mở → bổ sung → đóng mở → in đè đúng mẫu, đúng đội xe; bảng kê BM-09 trang riêng; không có “BẢN NHÁP”; đổi PDF bằng LibreOffice và chồng ảnh nền + in đè (CI tải lên artifact).

## 2.2.0 (phần) — sửa lỗi A1–A4 và hiệu năng B5–B7 (nền: nhánh sửa năm mục)

### Sửa lỗi
| # | Lỗi (trước) | Sửa (sau) |
| --- | --- | --- |
| A1 | Lô nhiều đội: bảng so định mức nhân công so định biên với **cả lô**, nên đội nào cũng bị báo lệch hoặc lệch bị che | So với **từng đội**: bảng định biên ở tab Nhân công so với đội đang chọn (ghi rõ tên đội), tab Kiểm tra báo “Số người của đội “X” khác định mức” theo đội; lô một đội giữ như cũ (`scripts/e2e-dinhbien-doi.js`) |
| A2 | Kiểm tra chéo lô tính sản lượng dự kiến và tổng phiếu cân bằng công thức riêng (bỏ qua định mức keo mặc định, làm tròn khác màn hình) | Dùng chung `HAKDinhMuc.sanLuongDuKien`, `dinhMucLo`, `tongPhieuTan` (`src/dinhmuc.js`) cho màn hình và `src/cheolo.js`: cùng định mức (kể cả mặc định), cùng cách làm tròn |
| A3 | Trạng thái in đợt 2 của BM-09 / BM-10 lưu theo CCCD (hoặc tên) người ký: đổi người ký của đội xe (ví dụ sang doanh nghiệp) làm mất lịch sử “đã in” | Khóa theo **đội xe** (`09:hd:<id đội xe>`). SQLite **v12** đổi khóa cũ sang khóa mới (lô đã chốt / đã dừng giữ nguyên, giao diện vẫn đọc khóa cũ); bản sao lưu cũ nạp vào cũng đổi (`withDefaults`) (`scripts/e2e-inkhoa-doixe.js`) |
| A4 | Dòng nhân công / xe nhập trước khi có ngày chụp danh mục (`_dmNgay`) bị coi là chụp từ rất lâu: gặp danh mục khác là đề nghị “cập nhật” lùi về số cũ, kể cả khi lô đã sửa tay sau đó | SQLite **v11** gán ngày chụp cho dòng cũ = ngày cập nhật của dòng danh mục hiện hành (không có thì ngày nâng cấp); chỉ dòng chưa có ngày chụp, không đụng lô đã chốt / dừng; bản sao lưu cũ nạp vào cũng gán (`scripts/e2e-ngaychup.js`) |

### Hiệu năng
Đo bằng `scripts/perf-dulieu.js` (Electron thật, SQLite thật): 50 lô × 2.000 phiếu cân, mỗi lô 30 nhân công và 15 xe, danh mục 1.500 người và 300 xe × 3 dòng lịch sử, 10 lô đã chốt; file SQLite ~35 MB. Số đo lưu ở `reports/perf/` (`truoc-B.json`, `sau-B7.json`, `sau-B6.json`, `sau-B5.json`). Thời gian vẽ là số nhỏ nhất của 3 lần, máy CI 4 nhân; các lần đo lặp lại dao động khoảng ±30 %.

| Chỉ số | Trước | Sau B7 | Sau B6 | Sau B5 |
| --- | --- | --- | --- | --- |
| Vẽ tab Thông tin rừng (mở lô) | 1.141 ms | 10 ms | 9 ms | 10 ms |
| Vẽ tab Nhân công | 1.169 ms | 23 ms | 27 ms | 32 ms |
| Vẽ tab Vận chuyển | 1.207 ms | 154 ms | 216 ms | 271 ms |
| Vẽ tab Kiểm tra | 1.032 ms | 8 ms | 10 ms | 11 ms |
| Vẽ tab Xuất hồ sơ (tất cả) | 1.899 ms | 249 ms | 254 ms | 253 ms |
| Phần ngoài hồ sơ gửi kèm mỗi lần lưu | 1.267.208 byte | 1.267.208 byte | **19 byte** | 19 byte |
| Sửa một dòng danh mục rồi lưu | (gửi cả danh mục) | — | 325 byte, 369 ms | 325 byte, 423 ms |
| Tổng JSON các lô đọc lên giao diện | 33,2 MB | 33,2 MB | 33,2 MB | **26,8 MB** |
| Lô lớn nhất (lô đã chốt) | 1,18 MB | 1,18 MB | 1,18 MB | **0,54 MB** |

- **B7 — nhớ tạm theo phiên bản dữ liệu.** `dataVer` (ui/app/02) tăng ở mọi đường đổi dữ liệu (`persist`, `persistLo`, `persistNow`, `loVeBanDaLuu`, mọi thao tác bản nháp `HAKStage`, thêm / bỏ bản nháp). Kết quả kiểm tra (`exportCheck`), `gateRaw`, tiến độ từng lô ở danh sách bên trái, chỉ mục chéo lô, phiếu cân sắp theo ngày, hạn giấy tờ xe nhớ theo (khóa hồ sơ, `dataVer`, db): vẽ lại khi dữ liệu không đổi thì không tính lại. Trước đây danh sách lô tính lại kiểm tra của **cả 50 lô** mỗi lần vẽ. `tests/datacver.test.js` quét mã: hàm giao diện nào sửa lô / db mà không tăng phiên bản thì test hỏng (ngoại lệ ghi lý do); `scripts/e2e-nhotam.js` kiểm nhớ tạm trúng / tính lại đúng lúc.
- **B6 — danh mục ra bảng SQLite riêng.** SQLite **v13** chuyển `dmLaoDong`, `dmXeVC`, `dmDoiTac` từ bảng meta (một chuỗi JSON lớn) sang bảng `danh_muc` (mỗi mục một dòng, có băm) và `danh_muc_bang`; đọc lên vẫn là mảng như trước, danh mục rỗng vẫn là `[]`. Lưu toàn bộ chỉ ghi dòng có băm khác; lưu theo phần thay đổi gửi `sideD` (chỉ dòng danh mục, khóa meta, công ty đã đổi), sai dạng thì báo `MISMATCH` và giao diện lưu toàn bộ (`tests/danhmuc-bang.test.js`).
- **B5 — gói đóng băng ra bảng riêng.** SQLite **v14** chuyển `chot.goi` (bản chụp cả lô lúc chốt) sang bảng `chot_goi` (một dòng mỗi lô × phiên bản chốt, giữ cả các phiên bản cũ). JSON lô chỉ còn `chot = {at, nguoi, phienBan, hash, hashDL}`; `hashDL` là dấu vân tay phần dữ liệu nên kiểm “còn nguyên” (`nguyenVen`) không cần nạp gói. Đọc gói qua IPC `db:goiChot`; sao lưu toàn bộ và sao lưu một lô vẫn mang gói như trước; khóa chỉ đọc (`LOCKED`) giữ nguyên (`tests/chotgoi.test.js`, `scripts/e2e-chot-ho-so.js`).

### Nâng cấp dữ liệu
- v11–v14 chạy sau khi sao lưu file (`backups/truoc-nang-cap-v…-len-v14-….sqlite`), một chiều, chạy lại không đổi; bản sao lưu JSON cũ nạp vào được xử lý như migration (`withDefaults`). `scripts/e2e-nangcap-v14.js` dựng dữ liệu ở cấu trúc v8 (main 2.2) rồi mở bằng bản mới; CI chạy bài này ở job Ubuntu.
- Bản in giống từng byte với mốc cce3907: `scripts/so-ban-in.js` cho 198/198 tài liệu giống, 0 khác.

### Giới hạn
- Thời gian **lưu** chưa giảm nhiều (lần lưu đầu sau khi mở app ~2,4–3,7 s, các lần sau ~1,2–2,0 s ở dữ liệu đo): phần lớn là giao diện tuần tự hóa cả 50 lô để so ảnh chụp, việc này nằm ngoài B5–B7.
- Tab Vận chuyển dao động 150–270 ms, tab Xuất 250–420 ms giữa các lần đo trên máy CI; mục tiêu < 300 ms đạt ở số nhỏ nhất của 3 lần nhưng có lần vượt.
- Bản chạy trong trình duyệt (không có Electron) vẫn giữ gói trong lô (lưu vào bộ nhớ trình duyệt như trước).

## 2.2.0 (phần) — sửa năm mục (nền: main 2.2 + bốn lỗi ở mục trên)

### Sửa lỗi
| # | Lỗi (trước) | Sửa (sau) |
| --- | --- | --- |
| 1 | `loTuLoCu` chép luôn `chot`, `luuTru`, `dung`, `nhatKy`, `ref`… của lô nguồn: lô mới tạo từ lô đã chốt bị khóa chỉ đọc ngay, mang gói đóng băng và nhật ký của lô cũ | Chỉ chép **khung lô** theo danh sách trắng (`info` đã lọc, đội, nhân công, đội xe, xe); không bao giờ mang vòng đời, nhật ký, trạng thái in/ký, tham chiếu tra cứu, lịch sử STT, tệp nhập; STT của đội, đội xe cũng không chép |
| 2 | `chupXe`, `chupLaoDong` gán thẳng giá trị danh mục, dòng danh mục thiếu trường làm lô mất dữ liệu (xe có tài xế “Tư” mà danh mục không có tài xế → lô mất tài xế); “mới hơn” báo cả khi danh mục trống; lô sửa sau danh mục vẫn bị đề nghị lùi về số cũ | Chỉ chép trường danh mục **có giá trị**; so lệch chỉ nêu trường danh mục có giá trị và khác lô; mỗi dòng lô lưu **ngày chụp** (`_dmNgay`), chỉ đề nghị cập nhật khi danh mục **mới hơn** lần chụp; thêm thông tin chủ xe cho danh mục xe (CCCD, ngày sinh, ngày cấp, nơi cấp, thường trú, SĐT, loại xe, cà vẹt, người ký) ở form, nhập Excel, chọn từ danh mục |
| 3 | Khóa chỉ đọc chỉ là `fieldset` ở ba tab: sửa được ô tab Xuất hồ sơ vào bản nháp rồi kẹt “Chưa lưu”; áp bản tra cứu Google Sheets ghi thẳng vào lô đã chốt; tầng lưu không biết lô bị khóa | `kiemKhoa(f)` ở mọi đường ghi (cửa chặn sự kiện, `persistLo`, `saveOnce`, tra cứu, nạp Excel, ghi nhận in/ký…); ô nhập và nút ghi bị vô hiệu (tải và in vẫn được); `saveOnce` và `Store.save`/`saveDelta` từ chối thay đổi dữ liệu (kể cả xóa lô) của lô đang chốt/dừng với mã **LOCKED**, trừ khóa vòng đời (`chot`, `luuTru`, `dung`, `nhatKy`) |
| 4 | Mục chặn từ kiểm tra chéo lô và nhiều mục chặn khác chỉ hiện ở màn Kiểm tra; nút tải, gói ZIP, đợt 2 tính riêng bằng `gate()` nên biểu mẫu “bị chặn” vẫn tải được; `bieuMauBiChan` không ai dùng | Nút tải, mục quy trình, gói ZIP, đợt 2 quyết định bằng `HAKKiemTra.chanCho` trên **cùng danh sách** của `exportCheck` (kèm phạm vi đội / đội xe); `gate()` chỉ còn sinh lỗi và điều kiện cấu trúc; mã nhóm cố định trong `src/kiemtra.js` (`NHOM`), test quét mã nguồn buộc mọi nhóm có khai biểu mẫu |
| 5 | Doanh nghiệp ở hai nơi (`dmDonViVC` và `dmDoiTac` chép lúc v8) nên sửa một nơi thì nơi kia lệch; người ký cá nhân của Đối tác không chọn được cho đội xe; nút Sửa doanh nghiệp | Migration **v10** gộp `dmDonViVC` vào `dmDoiTac` (một nguồn); đội xe chọn được người trong đội, người ký cá nhân và doanh nghiệp của Đối tác (chụp lại vào `ben`); sửa đối tác sau đó báo “danh mục đã đổi” và cập nhật có chủ ý; nút Sửa ở Danh mục mở form ngay tại màn đó |

### Thay đổi hành vi người dùng cần biết
- **Lô đã chốt hoặc đã dừng:** ô tab Xuất hồ sơ bị khóa; mọi thao tác ghi (kể cả tra cứu Google Sheets, nạp Excel, xóa lô, khôi phục lô trùng) báo “lô chỉ đọc”. Mở khóa (nhập lý do) hoặc mở lại lô trước khi sửa.
- **Chặn xuất theo từng đội:** lỗi riêng của một đội khai thác chỉ chặn biểu mẫu của đội đó (BM-01, 05, 06, 07, 08, 14, 20); lỗi riêng của một đội xe chỉ chặn biểu mẫu của đội xe đó (BM-04, 09, 10). Biểu mẫu một file cho cả lô (ví dụ BM-02) bị chặn bởi lỗi của bất kỳ đội nào. Gói ZIP bỏ các file bị chặn và nói rõ file nào bị bỏ.
- **Thay đổi mức chặn so với trước (ghi rõ):** lỗi “Hình thức, đơn giá” nay chỉ chặn BM-01, 03, 08, 14, 20 (trước chặn mọi biểu mẫu); lỗi định mức BHLĐ chỉ chặn BM-02 (trước chặn cả gói); mục “Mã lô trùng (dữ liệu cũ)” nay chặn xuất ở mọi nút (trước chỉ hiện ở màn Kiểm tra). Bản in của lô không có mục chặn **giống từng byte** so với main: `scripts/so-ban-in.js` (198 tài liệu của 9 lô thử, số phiếu riêng từng lô) cho 198/198 giống, 0 khác. Lưu ý: nếu hai lô có phiếu cân giống hệt nhau thì BM-08, 09, 10, 14 của chúng nay thật sự bị chặn (trước đây chỉ hiện ở màn Kiểm tra).
- **Danh mục xe** có thêm thông tin chủ xe; dòng danh mục cũ thiếu các trường này vẫn đọc được.
- **Đối tác:** doanh nghiệp vận chuyển nay nằm ở một danh mục (Danh mục → Đối tác); tab Vận chuyển đọc và sửa cùng nơi đó.

### Giới hạn
- Dòng lô nhập trước bản này chưa có ngày chụp danh mục: coi là chụp từ rất lâu, nên gặp danh mục có ngày mới hơn và khác vẫn được đề nghị cập nhật một lần.
- Khôi phục **thay toàn bộ** dữ liệu (nhập bản sao lưu) là thao tác chủ động nên không bị khóa chỉ đọc chặn; khôi phục từng lô đè lên lô đang chốt thì bị chặn.

## 2.2.0 (phần) — sửa bốn lỗi (mốc tái hiện 2d2b3e2)

| # | Lỗi (trước) | Sửa (sau) |
| --- | --- | --- |
| 1 | `src/sovb.js`: xóa đội 01 rồi thêm đội mới thì cấp lại STT 01, dù đã có lịch sử | Lịch sử STT đã cấp lưu theo lô và theo nhóm (`sttDaCap.doi`, `sttDaCap.doiXe`); xóa đội vẫn giữ; đội mới nhận 03. Xem trước và xác nhận điền dùng cùng hàm `capStt`; chỉ điền ô số trống, giữ STT, số nhập tay và số đã in. SQLite **v9** khởi tạo lịch sử từ STT đang lưu và số văn bản dạng `NN/NĂM/…`, không đánh lại số cũ |
| 2 | `src/cheolo.js`: phiếu P1 cùng biển số, cùng ngày nhưng ghi `1/11/2026` và `01/11/2026` không bị phát hiện trùng | Khóa đối chiếu dùng tiện ích ngày lịch chung (`src/dates.js`), số phiếu và biển số chuẩn hóa; ngày thiếu hoặc không có thật không được dùng để kết luận trùng (lỗi ngày vẫn báo ở kiểm tra phiếu cân). Phiếu trùng chặn BM-08, 09, 10, 14 ở xuất riêng, xuất theo gói và in bổ sung đợt 2; không tự xóa hay chuyển phiếu |
| 3 | `src/dinhbien.js`: ô Số người trống hoặc khoảng trắng bị đổi thành 0 | Ô trống bị từ chối kèm số dòng và tên vị trí, giữ nguyên định mức đã lưu (bản gốc và phiên bản có ngày); số 0 do người dùng chủ động nhập vẫn hợp lệ |
| 4 | `src/dinhbien.js`: ngày bắt đầu `31/11/2026` vẫn chọn được bản gốc | Dùng ngày lịch chung. Ngày trống: bản mới nhất; ngày hợp lệ: đúng phiên bản (kể cả đúng ngày hiệu lực); ngày sai khi có nhiều phiên bản: báo rõ ở tab Nhân công, Kiểm tra (chặn BM-06) và màn Định mức, không chọn bản nào, không đổi giá trị ngày gốc |

**Giới hạn khi nâng cấp (v9):** đội khai thác hoặc đội xe đã bị xóa **trước** bản này không có lịch sử; nếu số văn bản của đội đó không còn ở văn bản nào thì STT đó có thể bị cấp lại. Phần mềm không tự đánh lại số cũ và cảnh báo số trùng trong lô và giữa các lô (mục “Số văn bản trùng” ở tab Kiểm tra).

## 2.1.0 — Danh mục dùng chung: nhập một lần, lô chỉ chọn và chụp lại

Quy trình mới nhằm hết nhập trùng và chồng lấn số liệu (thiết kế: `docs/THIET_KE_QUY_TRINH_2_1.md`). Dữ liệu 2.0.0 được nâng cấp tự động (SQLite v7, có sao lưu file `truoc-nang-cap-v6-len-v7`; **không đụng tới dữ liệu rừng**, chỉ dựng thêm danh mục).

### Thay đổi hành vi người dùng cần biết
1. **Màn "Danh mục"** (nút trên thanh menu) có 5 tab: **Chức vụ / vị trí**, **Lao động**, **Xe vận chuyển**, **Định mức BHLĐ**, **Đối tác**.
2. **Danh mục lao động** theo **Mã công nhân = số CCCD**: ngày cập nhật, họ tên, giới tính, ngày sinh, nơi thường trú, ngày cấp, nơi cấp, số điện thoại, chức vụ (Tổ trưởng / Công nhân), vị trí. **Danh mục xe vận chuyển** theo **biển số** (bỏ dấu chấm, gạch, khoảng trắng khi so khớp): chủ xe, tài xế, CCCD, thường trú, ngày cấp, nơi cấp, số GPLX, hạn GPLX, hạn đăng kiểm, hạn bảo hiểm (quá hạn hiện đỏ).
3. **Nhiều dòng theo ngày cập nhật, luôn dùng dòng mới nhất.** Cập nhật = thêm một dòng có ngày mới; cùng khóa và cùng ngày thì thay dòng đó; có lịch sử từng người / xe và xóa được dòng cũ. Nạp được Excel (cột đúng tên như màn hình), dòng lỗi không nạp và được báo rõ.
4. **Chọn từ danh mục khi nhập hợp đồng.** Thêm nhân công / xe vào lô: chọn người / xe từ danh mục (điền sẵn thông tin, chức vụ → vai trò, vị trí → chức danh). Lô **chụp lại** thông tin lúc thêm nên hồ sơ đã in không đổi khi danh mục đổi sau này.
5. **Không nhập hai nơi:** người / xe mới nhập ngay ở lô tự được thêm vào danh mục khi bấm "Lưu dữ liệu vào lô" (người đã có thì không thêm dòng trùng).
6. **"Cập nhật từ danh mục":** khi danh mục có thông tin mới hơn bản chụp trong lô, tab Nhân công / Vận chuyển báo rõ trường nào khác và có nút làm mới **có chủ ý** (chỉ đổi bản nháp; lô đổi khi bấm Lưu dữ liệu vào lô).
7. **Đối tác:** người ký vận chuyển (cá nhân, chống trùng CCCD), doanh nghiệp ký vận chuyển (danh mục đơn vị vận chuyển có sẵn), tổ trưởng ký nhân công (lấy từ danh mục lao động có chức vụ Tổ trưởng).
8. **Định mức BHLĐ** dùng vị trí của danh mục (không nhập vị trí riêng); tab báo vị trí nào chưa khai định mức.

### Việc còn lại (cập nhật)
- Đã làm ở bản 2.2: bảng đơn giá theo vị trí của từng đội (tab Nhân công); danh mục Đối tác dựng sẵn khi nâng cấp (SQLite v8: doanh nghiệp và người ký cá nhân của đội xe); bước CI nâng cấp từ bản dựng 2.0.0.
- Còn lại từ 2.0.0: `db.chucDanhThem` (xem mục dưới).

## 2.0.0 — Cấu trúc bảng mẹ – bảng con (Lô → Đội khai thác, Đội xe, Phiếu cân)

Bản nâng cấp lớn. Dữ liệu 1.4.x được chuyển **một chiều** khi mở bản này lần đầu; phần mềm **sao lưu file dữ liệu trước khi nâng cấp** (`truoc-nang-cap-vN-len-v6…`). Khuyến nghị tự sao lưu thêm (⋯ Thêm → Sao lưu toàn bộ dữ liệu) trước khi cài.

### Thay đổi hành vi người dùng cần biết
1. **Khối lượng thực hiện chỉ lấy từ phiếu cân.** Khối lượng lô = tổng phiếu cân; khối lượng đội = tổng phiếu cân đã gán cho đội. Ô nhập tay "khối lượng thực tế" không còn. Lô cũ đã có số nhập tay: số này chuyển thành **"khối lượng hồ sơ cũ"** chỉ hiển thị ở Thông tin rừng và **vẫn được dùng làm khối lượng lô** (nên bản in không đổi) cho đến khi bấm **Bỏ số hồ sơ cũ, lấy theo phiếu cân**.
2. **Một cách lưu cho lô.** Sửa ô ở bất kỳ khung nào của lô (Thông tin rừng, thông số lương, vận chuyển, giấy tờ, đội, đội xe) đều vào **bản nháp** và hiện thanh **"Chưa lưu"**; chỉ nút **"Lưu dữ liệu vào lô"** (hoặc Enter trong ô) ghi vào SQLite. Các khung không còn nút "Lưu …" riêng. Xuất, in và rời lô khi còn thay đổi chưa lưu sẽ bị khóa hoặc hỏi.
3. **Ký theo đội và đội xe.** Mỗi lô có một hoặc nhiều **đội khai thác** (mỗi Tổ trưởng một đội, mỗi đội một hợp đồng giao khoán, một bộ hồ sơ BM-01/05/06/07/08/14/20 và số văn bản riêng: số hợp đồng thêm hậu tố .1, .2…) và một hoặc nhiều **đội xe** (mỗi đội xe một hợp đồng vận chuyển; người ký là chủ xe / tài xế hoặc doanh nghiệp trong danh mục đơn vị vận chuyển; BM-09, BM-10 theo đội xe).
4. **Phiếu cân gắn đội** (lô một đội tự gán; nhiều đội gán từng dòng hoặc hàng loạt theo bộ lọc, có lọc theo đội xe). Bảng phiếu cân hiện **đội xe** của xe chạy phiếu.
5. **Hạn giấy tờ xe tính theo ngày từng phiếu cân.** Phiếu chạy khi kiểm định, bảo hiểm hoặc GPLX đã hết hạn **chặn BM-09 và BM-10 của đội xe đó** (nêu số phiếu, ngày, giấy tờ). Màn xe vẫn cảnh báo "sắp hết hạn" theo hôm nay.
6. **Nhập Excel theo bảng con.** File nhân công vào đội đang chọn (cột **Đội** tùy chọn); file xe có cột tùy chọn **Đội xe**; file phiếu cân có cột tùy chọn **Đội**. Tên đội lạ báo lỗi dòng. File cũ không có cột mới nạp y như trước.
7. **Danh mục người lao động dùng chung** (theo CCCD): thêm nhân công chọn người đã có ở lô khác; mỗi lô vẫn chụp lại thông tin.
8. **Báo cáo mới:** Sản lượng theo đội khai thác, Vận chuyển theo đội xe; báo cáo Danh sách lao động có cột Đội.
9. **Một bộ kiểm tra cho mỗi lô** (`src/kiemtra.js`): mỗi mục ghi mức (chặn / cần đối chiếu), nhóm, đối tượng (lô / đội / đội xe / dòng), biểu mẫu bị chặn và nơi sửa. Màn Kiểm tra trước khi xuất và bước Chuẩn bị của quy trình hồ sơ đọc từ đó.
10. **Breadcrumb** Chủ rừng › Lô › màn › Đội / Đội xe ở đầu lô.
11. **Bố cục thống nhất** cho màn đội khai thác (tab Nhân công) và đội xe (tab Vận chuyển): chọn đối tượng và thông tin đối tượng → bảng con (nhân công / xe) → **số và ngày văn bản** → thanh Lưu dữ liệu vào lô.

### Trường cũ được bỏ (SQLite v6, có sao lưu file; chuyển một chiều)
| Trường cũ | Chuyển thành |
| --- | --- |
| `info.soDoi` | bỏ (số đội luôn lấy từ danh sách đội) |
| `info.khoiLuong` (nhập tay) | `info.klHoSoCu`, chỉ hiển thị, có nút Bỏ; còn số này thì vẫn là khối lượng lô |
| `info.klDoi` (khối lượng từng đội nhập tay) | `doi[].klHoSoCu` của đội có Tổ trưởng đó |
| `info.donGia` (đơn giá Tổ trưởng hồ sơ cũ) | bảng đơn giá theo vị trí của đội (`donGiaTan['Tổ trưởng']`) khi tính theo tấn và bảng chưa có giá này |
| `vanChuyen.mode = 'tanDoan'` (cước bậc cự ly) | `tanKm`; dữ liệu bậc giữ ở `vanChuyen.bacCu` |
| chữ ở cột Đội của nhân công / phiếu cân, cột Đội xe của xe | bỏ khi dòng đã có đội; dòng chưa thuộc đội giữ chữ để báo lỗi |

`db.chucDanhThem` **chưa bỏ** (xem "Việc còn lại").

### Bản in của lô cũ
So `word/document.xml` của mọi tài liệu trong gói "Toàn bộ hồ sơ" trước và sau v6 (`scripts/so-ban-in.js`, 8 bộ lô thử: giao khoán tấn / ha, trực tiếp, hai đội, hai đội có khối lượng từng đội nhập tay, lô còn đơn giá Tổ trưởng cũ, lô không có trường cũ): **lô không có trường cũ và lô trực tiếp giống từng byte.** Khác duy nhất, có chủ đích: lô còn **đơn giá Tổ trưởng hồ sơ cũ** — **BM-01 điều 2.2, BM-08 (đoạn "Hình thức giao khoán"), BM-20 (dòng "Đơn giá ký")** chuyển sang cách trình bày đơn giá khoán bình quân suy ra từ định biên (như lô mới); **số tiền không đổi**.

### Việc còn lại
- Chuyển các hàm quy tắc kiểm tra (`checkNC`, `checkDX`, `checkPC`, `gate`…) khỏi giao diện thành hàm thuần trong `src/kiemtra.js` (hiện `src/kiemtra.js` định nghĩa dạng mục chung, biểu mẫu bị chặn, tóm tắt; các quy tắc vẫn chạy ở giao diện và được gom qua `exportCheck`).
- `db.chucDanhThem` (danh sách vị trí thêm cũ): chưa chuyển vào định mức nhân công vì chuyển sẽ làm BM-06 in thêm phần "Phân công nhiệm vụ" ở lô chưa lưu định mức nhân công.
