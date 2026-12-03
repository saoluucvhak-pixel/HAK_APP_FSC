# Biên bản bàn giao HAK_APP_FSC 3.9.1

Ngày bàn giao 03/12/2026, giờ Việt Nam. Tiếp tục trên PR #123, nhánh `chatgpt/fsc-v33-backup-journal`. PR kế thừa #122 và mốc `5ddf3f15e78eb6007a7bfcf3e46f364f541537ee`. Main tại thời điểm bàn giao là `47f3314699f0b133ddee3f78c93b21af2bf778e7`. [PR #123](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/123)

## Mốc có thể nối tiếp

- CI #526 đã thành công ở `5ddf3f1`. Artifact 15633718740 chứa EXE 132.971.394 byte, SHA-256 `065c4b3e48930fcdcf9ada840c02381b615bf1ea622d8098b42e40d39081525b`, đã đối chiếu với BUILD_INFO. Production đang phát hành là 3.9.0. Bản smoke đã cài đè từ bộ cài production 3.9.0 trên hồ sơ chưa kích hoạt. [CI #526](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/46924190874)
- Mốc mã đã chạy kiểm thử tích hợp Linux `e874de8f37bbf578ad94e692ace7c07425307dc2`. Unit có 1.154 đạt, 0 lỗi, 1 bỏ qua. Electron `congty-giayphep`, `ux01-isolation` và `tentab` có 231 đạt, 0 lỗi, 0 bỏ qua. Bộ so bản in có 206/206 nội dung Word XML trùng baseline. Đây là bằng chứng của mã đã đo. [Trạng thái CI PR #123](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/123/checks)
- Nhật ký Registry của cutover gắn cờ giao dịch SQLite. Nếu Registry hoặc ổ không đọc được, luồng rollback công ty dừng và giữ hai journal. Đã bổ sung ca Registry hỏng sau dấu commit và kiểm replay sau khi khôi phục Registry.
- Bổ sung chặn Setup trước khi thay file cài đặt, smoke Windows cho APP đang mở, journal, hai Setup và metadata artifact. HAKR1, thay SQLite qua UI và dây cấp phép RC2 tiếp tục trong phạm vi QA. Trên FSC, UI cutover đã thay SQLite khác UUID cùng MST, đồng bộ Registry và giữ giấy phép.
- Đã tích hợp chọn lọc hai thay đổi nhánh `codex/fsc-o04-restore-ci`. Bảo toàn thiết kế `DM.replaceDatabase`, `RecoveryGrant` và các module trên candidate mới hơn. Không nhập bộ máy restore hoặc verifier thứ hai.
- Sau khi bổ sung kiểm thử A/B, SHA `5a1256d7bac6bd84a4ec8d040430ac692ee339b4` đạt 196/196 ca Electron của `congty-giayphep`. TC-02 từ chối phản hồi hoặc payload sai công ty và giữ license B hợp lệ. Ma trận hiện có 3 PASS, 190 PARTIAL, 17 BLOCKED.
- Bàn giao KCS độc lập hiện áp dụng đúng `5ddf3f1`, G0–G4 PARTIAL và G5 BLOCKED. Ma trận 210 tiêu chí hiện có 3 PASS, 190 PARTIAL và 17 BLOCKED. [KCS độc lập](HAK_KCS_INDEPENDENT_REPORT.md) · [Ma trận](HAK_ACCEPTANCE_MATRIX.md)

## Kiểm tra nối tiếp ngày 03/12

- Win CI `46996986407` qua unit và Electron rồi dừng ở ca cài sạch với mã thoát 3. Hook NSIS đã sửa để nhận mã 603 của thao tác tìm tiến trình trong DLL đi kèm khi HAKQN đã đóng. Cần xác nhận ci cài sạch và các ca chặn Setup trên HEAD mới. [Log Windows](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/46996986407/job/143879043206)
- Ghi nhật ký SQLite bền vững trước khi công bố nhật ký Registry. Khi bị dừng giữa hai lần ghi, phục hồi xác minh hash và UUID gốc, giữ database hiện hành và dọn staging. Đã kiểm SIGKILL thật ở đúng thời điểm này và ca journal bị ngắt sau khi di chuyển SQLite. Các hồ sơ thử trước bản sửa chỉ còn nhật ký Registry vẫn dừng an toàn và giữ tệp để kiểm tra. Mất điện vật lý còn cần ca riêng.

## Mốc kiểm tiếp theo ngày 03/12/2026

- SHA `5050d7b1e6fc8b61b869ff74e306285ad5bc6c08` qua 3/3 job ở [CI 47036902331](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47036902331). Windows cài sạch, chạy, ghi, nâng cấp và kiểm Setup mở song song đạt. Windows Electron 156/156 bộ, 3.241 kiểm tra đạt, 6 mục bỏ qua theo công cụ hoặc fixture. Word/PDF chạy 159 kiểm tra.
- [Artifact 15688907920](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47036902331/artifacts/15688907920) có EXE 132.967.615 byte, SHA-256 `eb5430d5b56f13361b7a14d5679ca81a8e0caec854eeece4f25100be368b5d02`. ZIP khớp digest GitHub. BUILD_INFO.txt, BUILD_INFO.json và SHA256SUMS.txt khớp. Đối chiếu trực tiếp 96 tệp `src/` và `renderer/` trong app.asar đều khớp SHA. Gói dùng policy HAK V4 chính thức, qa=false. Nâng cấp trên hồ sơ chưa có giấy phép đạt, Authenticode chưa ký.
- LT-13 nằm tại SHA mã `f6aac3b52b18e549efb11763ea0661c3c470d1bd`. Nhập lặp theo lô giữ JSON, dấu thời gian nguồn, băm lô và không tạo bản nháp. Phiếu cân chỉ cập nhật dấu nguồn sau khi lưu thành công. Đối chiếu 206/206 XML bản in không khác. Cần CI đúng HEAD nhận LT-13 trước khi xác nhận artifact mới.
- Ma trận 210 mục có 3 PASS, 190 PARTIAL và 17 BLOCKED. G0–G4 còn chứng cứ bắt buộc và G5 còn điều kiện phát hành. Máy Windows giữ được hồ sơ đã kích hoạt, mất điện vật lý và KCS quyết định trên SHA cuối thuộc đợt nghiệm thu riêng.

## Prompt tiếp tục

> Tiếp tục trực tiếp HAK_APP_FSC V3.9.1 trên PR #123 và nhánh `chatgpt/fsc-v33-backup-journal`. Đọc biên bản này và các tệp HAK. Fetch GitHub, lấy exact HEAD và các workflow cùng SHA. Giữ lịch sử PR #122 và các kết quả đã ghi. Không tạo PR trùng, không cherry-pick nguyên hai commit cũ của `codex/fsc-o04-restore-ci`, không lấy CI của SHA cũ làm nghiệm thu SHA mới. Dùng Group Master V3.3, License Master V1.1, Development Master V1.0, UX-01, AUTO-ENV và O04 theo tài liệu bàn giao.
>
> Xem đầu tiên `Kiểm thử đơn vị`, `e2e-congty-giayphep`, smoke Setup và `Word/PDF` trên CI đúng HEAD. Nếu đỏ, tải log đúng job, sửa nguyên nhân và chạy lại full CI cho commit mới. Đối chiếu cutover hai UUID cùng MST, Registry và journal sau dừng tiến trình. Kiểm ổ ngắt và mất điện vật lý bằng môi trường phù hợp; ghi rõ từng loại bằng chứng. Với Setup, thử trên APP đang ghi SQLite, đường dẫn ngoài, journal và chạy đồng thời.
>
> Hoàn tất kiểm license production bằng máy Windows nghiệm thu được giữ qua các lượt. Cài production 3.9.0, tạo yêu cầu HAK4 trên máy đó, lấy phản hồi từ người được phép cấp và thử nâng cấp tương tác lẫn silent trên hồ sơ đã kích hoạt. Kiểm credential, giấy phép, cấu hình, bản nháp, dữ liệu và nghiệp vụ. Trong lúc chờ giấy phép, hoàn tất phần độc lập gồm LT-13 luồng `lkApply`, cache/tệp tạm/OAuth thật, ma trận từng hàng, các Product ID RC2 còn lại và hồ sơ KCS. Không yêu cầu khóa riêng hoặc vault thật.
>
> Khi có artifact đúng HEAD, tải ZIP và kiểm SHA-256 của EXE với `SHA256SUMS.txt`, `BUILD_INFO.json` và smoke log. Kiểm phiên bản 3.9.1, Product ID, App ID, gói production và provenance. Cập nhật từng tiêu chí đủ bằng chứng và gửi KCS độc lập kiểm đúng SHA. Chỉ merge và ban hành khi đủ cổng và có đúng quyền. Giữ HAKR1 production tắt cho đến khi giao thức/trust policy được duyệt.
