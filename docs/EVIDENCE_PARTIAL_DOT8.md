# Bằng chứng PARTIAL đợt 8 (đề xuất cho phiên chính, không sửa ma trận)

Phạm vi: 21 hàng được xử lý bằng test thật; **18 đề xuất PASS**, **3 giữ PARTIAL** (TC-42, LC-08, LC-02). Mã sản phẩm KHÔNG đổi. Tất cả bằng chứng chạy cục bộ trên Linux (Electron-as-Node, Playwright Electron dưới xvfb, Chromium thật cho issuer RC2); chưa có bằng chứng Windows/CI cho các test mới. Nên các đề xuất PASS chỉ nên được ghi sau khi CI xanh trên SHA gộp.

Đột biến: mỗi test bảo mật/mất dữ liệu có ít nhất một đột biến vào mã sản phẩm (hoặc issuer) rồi chạy lại đúng test đó; kết quả BẮT = test thất bại. Hai đột biến SỐNG sót đã nêu rõ (P2 của TC-59, N6 của TC-57): cả hai là phòng thủ nhiều lớp, mã còn lại vẫn chặn.

Quan sát sản phẩm/công cụ (không phải lỗi cần sửa):
- Store đặt journal_mode=WAL trước khi kiểm tra schema nên mở DB WAL mới hơn có thể sinh -wal/-shm rỗng; nội dung DB chính nguyên byte (TC-42).
- Issuer RC2 chấp nhận product dạng mảng một phần tử và trường thừa trong mã yêu cầu; không khai thác được (LC-02).
- Sổ phát hành của issuer không lưu tên công ty (LC-08).
- Trường `meta` tùy ý trong gói sao lưu cùng UUID được nhập như dữ liệu nghiệp vụ (inert: khóa `lk:*` không được nhập, tệp xác thực nguyên byte; TC-46).
- Sao lưu không có định dạng zip; "zip traversal" không áp dụng (TC-34).

## Từng hàng

### TC-46 — Backup auth/clock/license từ gói nghiệp vụ

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Không ghi đè trạng thái bảo mật
- **Giới hạn nguyên văn trước đợt 8:** Không có assertion nào kiểm sau khi restore thì local-account.json, company-users.json, đồng hồ giấy phép (license-clock) và file .haklic không bị ghi đè hay nhập từ gói nghiệp vụ. Chưa nghiệm thu thay SQLite vật lý.
- **Mã liên quan:** src/backup.js (backupAll, khôi phục), src/khosaoluu.js (khoiPhuc, khoiPhucChuRong, khoiPhucLoRungTuBanSao), src/datamove.js (replaceDatabase)
- **Test (file::tên):**
  - `tests/dot8-tc46-restore-khong-ghi-xac-thuc.test.js :: TC-46 gói sao lưu nghiệp vụ (backupAll): chỉ JSON/SQLite + manifest, không chứa dấu vết tài khoản/đồng hồ/giấy phép, SQLite không có bảng xác thực`
  - `tests/dot8-tc46-restore-khong-ghi-xac-thuc.test.js :: TC-46 khôi phục toàn bộ + khôi phục chủ rừng + khôi phục lô từ gói cùng UUID: tệp xác thực/giấy phép/đồng hồ nguyên byte, không thêm tệp lạ vào userDir`
  - `tests/dot8-tc46-restore-khong-ghi-xac-thuc.test.js :: TC-46 bản sao lưu cùng UUID bị "đầu độc" (meta giả khóa tài khoản/đồng hồ/giấy phép + tệp xác thực giả cạnh gói): khôi phục không nhập meta, không đụng tệp xác thực`
  - `tests/dot8-tc46-restore-khong-ghi-xac-thuc.test.js :: TC-46 tệp JSON giả dạng sao lưu nhưng là nội dung tài khoản: kiemTra từ chối, khôi phục từ chối, tệp xác thực không đổi`
  - `tests/dot8-tc46-restore-khong-ghi-xac-thuc.test.js :: TC-46 thay SQLite vật lý (replaceDatabase) thành công: tệp xác thực/giấy phép/đồng hồ trong userDir nguyên byte, chỉ DB + registry đổi`
- **Đột biến đã thử:** M4: backupAll nhúng nội dung local-account.json vào JSON đồng bộ: test thứ nhất (gói không chứa dấu vết xác thực) thất bại, BẮT được.
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** Năm test đối chiếu SHA-256 byte của local-account.json, company-users.json, đồng hồ giấy phép và license.haklic trước/sau mọi đường khôi phục (toàn bộ, chủ rừng, lô, gói "đầu độc" có meta giả và tệp xác thực giả cạnh gói, gói JSON giả dạng sao lưu, thay SQLite vật lý). Chỉ DB + registry đổi. Ghi chú: một đột biến cho bốn đường; các đường khôi phục không có mã chạm tệp xác thực nên không dựng thêm đột biến nhân tạo.

### TC-14 — Crash từng pha renewal

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Không mở trạng thái nửa commit
- **Giới hạn nguyên văn trước đợt 8:** Không có ca crash từng pha riêng cho renewal (giấy phép thay bằng ghi atomic) — chỉ có lỗi lưu giả lập và journal đăng ký công ty, không phải journal gia hạn.
- **Mã liên quan:** src/giayphep.js (nhan, luu: ghi tệp tạm cờ wx rồi renameSync); gia hạn chỉ ghi tệp giấy phép (src/main.js renew:submit không ghi companies.json)
- **Test (file::tên):**
  - `tests/dot8-gia-han-tung-pha.test.js :: TC-14/LC-46 gia hạn lỗi ở pha {protect | mkdir | ghi tệp tạm đã ghi dở (ENOSPC) | đổi tên đè giấy phép (EBUSY)} (4 test sinh theo vòng lặp)`
  - `tests/dot8-gia-han-tung-pha.test.js :: TC-14/LC-46 sập tiến trình sau khi ghi xong tệp tạm, trước khi đổi tên: tệp tạm mồ côi không làm hỏng giấy phép cũ; mở lại và gia hạn lại thành công`
- **Đột biến đã thử:** G5: bỏ kiểm tra thay thế (kiemTraThem) trong nhan: BẮT được (ca TC-06/07 dùng chung tệp).
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** Mỗi pha ghi của đường gia hạn được chèn lỗi; sau lỗi: giấy phép cũ nguyên byte, trạng thái/đối tượng mở lại vẫn thấy hạn cũ, phiên chờ còn, thư mục không có tệp .tmp mồ côi, thử lại cùng phản hồi thành công. Ca sập sau khi ghi xong tệp tạm, trước đổi tên: tệp mồ côi không làm hỏng giấy phép. Giới hạn trung thực: gia hạn không có journal riêng; điểm sập giữa chính lệnh rename là nguyên tử theo hệ điều hành, không quan sát được trên Linux (Windows chưa chạy).

### LC-46 — Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Theo checklist nguồn
- **Giới hạn nguyên văn trước đợt 8:** Không fault injection từng pha ghi (file license, companies.json/metadata, pending); chỉ một pha "protect" được giả lập.
- **Mã liên quan:** như TC-14
- **Test (file::tên):**
  - `dùng chung bốn test pha của TC-14: tests/dot8-gia-han-tung-pha.test.js`
- **Đột biến đã thử:** như TC-14 (G5)
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** Cột tiêu chí "license/metadata/pending nhất quán": license (nguyên byte), pending (còn, dùng một lần sau thành công), metadata (không có bước ghi companies.json trong gia hạn, đã khẳng định bằng đọc mã và assertion thư mục chỉ còn một tệp giấy phép).

### TC-06 — Gia hạn khác MST/product

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Từ chối trước ghi
- **Giới hạn nguyên văn trước đợt 8:** Không có ca gia hạn riêng cho sai product (app khác); sai product chỉ được kiểm ở kiemTra/yêu cầu (capphep) không phải đường renew.
- **Mã liên quan:** src/giayphep.js (nhan: kiểm product/máy, GP_LECH_MST), src/main.js renew:submit
- **Test (file::tên):**
  - `tests/dot8-gia-han-tung-pha.test.js :: TC-06 gia hạn bằng giấy phép hợp lệ về chữ ký nhưng cho ỨNG DỤNG KHÁC (product khác) hoặc MÁY KHÁC: từ chối trước khi ghi, giấy phép cũ nguyên byte`
  - `scripts/e2e-congty-giayphep.js :: (đã có) Gia hạn CT1 bằng giấy phép CT2 bị từ chối`
- **Đột biến đã thử:** G5 (bỏ kiemTraThem) bắt được; kiểm product/máy lệch (OTHER_PRODUCT, OTHER_MACHINE) được khẳng định bằng mã lỗi riêng.
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** Bổ sung đúng điều kiện còn thiếu: chữ ký hợp lệ nhưng giấy phép cho ỨNG DỤNG KHÁC hoặc MÁY KHÁC qua đường gia hạn thật: từ chối trước ghi, giấy phép cũ nguyên byte.

### TC-07 — Hủy/lỗi gia hạn

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Giữ license và dữ liệu cũ
- **Giới hạn nguyên văn trước đợt 8:** Thao tác "Hủy" gia hạn (renew:cancel) chưa có assertion; chưa có ca khẳng định dữ liệu SQLite không đổi sau gia hạn lỗi.
- **Mã liên quan:** src/main.js (renew:request/submit/cancel), src/giayphep.js
- **Test (file::tên):**
  - `tests/dot8-gia-han-tung-pha.test.js :: TC-07 hủy gia hạn (bỏ phiên yêu cầu) rồi gửi phản hồi cũ: không ghi gì; lỗi gia hạn không làm đổi tệp nào khác trong thư mục; ứng viên hợp lệ chỉ dùng được một lần`
  - `scripts/e2e-congty-giayphep.js :: TC-07: gia hạn lỗi (sai MST) không đổi SQLite, danh sách công ty và giấy phép cũ; TC-07: renewal.cancel trả ok; TC-07: sau khi hủy, phản hồi + giấy phép hợp lệ của phiên đã hủy bị từ chối; TC-07: hủy lần hai không lỗi`
- **Đột biến đã thử:** G5 bắt được ở tầng unit; e2e được xác nhận chạy đạt đầy đủ trên Linux (xvfb).
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** Bổ sung hai điều kiện còn thiếu: renew:cancel có assertion (kể cả hủy hai lần, phản hồi cũ sau hủy bị từ chối) và SQLite/companies.json/giấy phép không đổi sau gia hạn lỗi, qua IPC thật.

### TC-54 — Reset khi lockout hoặc license hết hạn

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Reset hợp lệ; không bỏ qua kiểm tra license khi mở nghiệp vụ
- **Giới hạn nguyên văn trước đợt 8:** Trong 2 lần chạy e2e-recovery-qa trên Linux, script kết thúc LỖI ở scripts/e2e-recovery-qa.js:168 ('page.evaluate: Execution context was destroyed, most likely because of a navigation') ngay trước các kiểm tra 'giấy phép hết hạn → chế độ chỉ-khôi-phục' (dòng 169-187). Nên các kiểm tra TC-54 phần hết hạn của e2e này CHƯA được xác nhận đạt trong phiên của tôi (máy đang chạy nhiều e2e song song, có thể là race của script: waitForSelector('#dsCongTy') rồi evaluate trong lúc trang điều hướng). Phần hết hạn chỉ được xác nhận bằng unit và e2e-het-han.
- **Mã liên quan:** scripts/e2e-recovery-qa.js qua src/main.js recoveryOnly, src/recovery-grant.js
- **Test (file::tên):**
  - `scripts/e2e-recovery-qa.js :: TC-54: nhập sai nhiều lần → khóa; sau recovery lockout được xóa; giấy phép hết hạn → chế độ chỉ-khôi-phục; sau reset giấy phép VẪN hết hạn; nghiệp vụ vẫn khóa; ghi/đọc dữ liệu bị từ chối`
- **Đột biến đã thử:** R1-R4 (xem RC-45) bắt được ở tầng unit tương ứng; e2e không mutation (không nằm trong tập bảo mật/mất dữ liệu cần đột biến độc lập).
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** Chạy lại toàn bộ scripts/e2e-recovery-qa.js trên SHA hiện tại (Linux, xvfb): "Tất cả đạt", gồm đoạn giấy phép hết hạn (cả chín dòng TC-54 ĐẠT). Điều kiện chạy lại nêu trong phân loại cũ đã đạt; đoạn lỗi lần ghi nhận cũ (race điều hướng) không tái hiện trong lần chạy này. Khuyến nghị: lặp ít nhất 2 lần trên CI để loại flake trước khi ghi PASS.

### TC-59 — Migration license legacy, đích tồn tại, lỗi giữa copy và commit

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Không ghi đè; giữ nguồn; xác minh bản sao trước commit
- **Giới hạn nguyên văn trước đợt 8:** Không tìm thấy ca 'đích tồn tại' (license-<MST>.haklic đã có, không ghi đè) hay 'xác minh bản sao trước commit' trong tests/ và scripts/e2e; mã có COPYFILE_EXCL (src/main.js ~2275) nhưng chưa có test gọi vào nhánh đó.
- **Mã liên quan:** src/main.js chuyenMayCuNeuCan (existsSync + COPYFILE_EXCL, showErrorBox + app.exit(3))
- **Test (file::tên):**
  - `scripts/e2e-chuyen-may-cu-dich-ton-tai.js :: đích license-<MST>.haklic tồn tại: tệp đích KHÔNG bị ghi đè (nguyên byte); không tạo companies.json; license.haklic/settings.json/SQLite nguồn nguyên byte; không tệp tạm/journal/.bak; ca đối chứng migration thành công có bản sao byte-identical`
  - `tests/company-journal.test.js :: legacy migration interrupted after license copy restores pre-migration registry (đã có)`
- **Đột biến đã thử:** P1: bỏ cả hai chốt (existsSync + COPYFILE_EXCL): e2e thất bại 3 assertion, BẮT được. P2: chỉ bỏ existsSync (COPYFILE_EXCL còn): SỐNG sót, đúng thiết kế phòng thủ hai lớp (chốt thứ hai chặn).
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** e2e mới đăng ký trong scripts/e2e-all.js. Ghi chú hành vi: khi đích tồn tại app hiện hộp thoại lỗi và thoát mã 3 (đã khẳng định), không ghi đè.

### TC-57 — Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Không ghi/migrate; lỗi phân biệt; không tạo DB trắng
- **Giới hạn nguyên văn trước đợt 8:** Trường hợp 'schema lạ' (user_version mới hơn) được kiểm ở tầng Store/datamove (xem TC-42) chứ không ở đường đọc-trước-Store; chưa có ca một SQLite hợp lệ nhưng schema/bảng lạ đi qua docDuLieu.
- **Mã liên quan:** src/congtygp.js (docDuLieu mở readonly), src/congty-tao.js (kiemTraDich), src/congty-ds.js (kiemTraDatabaseId), src/khosaoluu.js, src/store.js
- **Test (file::tên):**
  - `tests/dot8-doc-db-truoc-store.test.js :: TC-57 SQLite hợp lệ nhưng schema/bảng LẠ (không phải HAKQN): docDuLieu chỉ đọc (không tạo bảng/WAL/tệp), inspect/kiemTraDich/kiemTraDatabaseId từ chối với mã phân biệt, không tạo DB trắng`
  - `tests/dot8-doc-db-truoc-store.test.js :: TC-57 DB HAKQN có meta/binding hỏng, MST sai hoặc không phải SQLite: mỗi lỗi có thông điệp/mã riêng, tệp nguyên byte, không tạo tệp`
  - `tests/dot8-doc-db-truoc-store.test.js :: TC-57 bản sao lưu SQLite có schema lạ đặt trong kho (tu-dong-*.sqlite): kiemTra không ok, khoiPhuc ném BAN_HONG, DB đích/registry nguyên byte, bản nguồn nguyên byte`
- **Đột biến đã thử:** N1 timTrongKho nhận mọi tệp: BẮT; N4 docDuLieu mở đọc-ghi và tạo bảng: BẮT; N5 kiemTra bỏ so schema manifest: BẮT; N7 kiemTraDich bỏ DM.inspect: BẮT; N6 bỏ chặn SQLite thiếu manifest khi khôi phục: SỐNG sót (có lớp chặn thứ hai: khôi phục vẫn bị BAN_HONG qua kiemTra/ngữ cảnh).
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** SQLite hợp lệ nhưng bảng lạ qua docDuLieu: chỉ đọc, không tạo bảng/WAL/tệp (dauVet bỏ qua -wal/-shm rỗng do SQLite readonly tạo và đo walBytes); meta/binding hỏng, MST sai, không phải SQLite: mỗi lỗi một thông điệp riêng, tệp nguyên byte; bản sao lưu schema lạ trong kho bị từ chối.

### TC-42 — Downgrade schema không hỗ trợ

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Chặn ghi, hướng dẫn recovery
- **Giới hạn nguyên văn trước đợt 8:** Ca Store chỉ khẳng định ném lỗi (không khẳng định byte file không đổi hay nội dung hướng dẫn); không có e2e hiển thị hướng dẫn recovery trên UI.
- **Mã liên quan:** src/store.js (chặn user_version mới hơn trước migrate), src/khosaoluu.js, src/datamove.js
- **Test (file::tên):**
  - `tests/dot8-doc-db-truoc-store.test.js :: TC-42 DB có user_version MỚI HƠN ứng dụng: Store từ chối với hướng dẫn cài bản mới, tệp nguyên byte, không WAL/bản sao nâng cấp, mở lại vẫn từ chối; đọc binding vẫn chỉ-đọc`
  - `tests/dot8-doc-db-truoc-store.test.js :: TC-42 bản sao lưu có schema mới hơn (manifest + user_version): kiemTra/khoiPhuc/xemTruoc từ chối, DB đích nguyên byte, không bản truoc-khoi-phuc`
- **Đột biến đã thử:** N3: Store bỏ chặn schema mới hơn: BẮT; N5 (manifest schema mới hơn): BẮT.
- **Trạng thái đề xuất:** GIỮ PARTIAL
- **Ghi chú:** Đã chứng minh: Store ném thông điệp có hướng dẫn cài bản mới, tệp nguyên byte, không WAL/bản sao nâng cấp, mở lại vẫn từ chối; bản sao lưu schema mới hơn bị chặn mọi đường. Khoảng trống còn lại: chưa e2e hiển thị hướng dẫn trên giao diện khi khởi động (thiếu test, không phải mã). Lưu ý phát hiện: Store đặt journal_mode=WAL trước kiểm tra schema nên mở DB WAL mới hơn vẫn có thể tạo tệp -wal/-shm rỗng; test chốt rằng nội dung tệp chính nguyên byte, không khẳng định "không tạo bất kỳ tệp nào".

### TC-34 — Gói backup hỏng/traversal/schema mới

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Từ chối trước swap
- **Giới hạn nguyên văn trước đợt 8:** Không có gói zip nên traversal trong gói chỉ kiểm qua tìm tên trong kho.
- **Mã liên quan:** src/khosaoluu.js (lietKe: lstat, timTrongKho: cổng đường dẫn, kiemTra, khoiPhuc), src/backup-manifest.js
- **Test (file::tên):**
  - `tests/dot8-doc-db-truoc-store.test.js :: TC-34 đường dẫn đi ra ngoài kho (../, tuyệt đối, UNC, tên có dấu phân cách): không được liệt kê/khôi phục/xóa; tệp ngoài kho nguyên byte`
  - `tests/dot8-doc-db-truoc-store.test.js :: TC-34 symlink/junction trong kho trỏ ra ngoài: không được liệt kê và không khôi phục/xóa được, tệp đích nguyên byte`
  - `tests/dot8-doc-db-truoc-store.test.js :: TC-34 gói bị hỏng một bit (SHA manifest lệch) / cắt dở / manifest thiếu / manifest ghi schema mới hơn: mọi đường khôi phục từ chối trước khi ghi, DB đích nguyên vẹn`
  - `tests/dot8-doc-db-truoc-store.test.js :: TC-34 thiết kế gói: sao lưu là tệp .sqlite/.json + manifest .hakmanifest (không có định dạng zip/giải nén); mã khôi phục không có đường giải nén archive`
- **Đột biến đã thử:** N1 (cổng đường dẫn): BẮT; N2 (lietKe theo symlink bằng statSync): BẮT; N5: BẮT.
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** Phủ: ../, đường tuyệt đối, UNC, tên có dấu phân cách, symlink/junction ra ngoài kho, gói sai một bit/cắt dở/thiếu manifest/manifest schema mới hơn. Điểm thiết kế được khẳng định bằng test: sản phẩm không có định dạng gói zip và không có mã giải nén archive, nên "zip traversal" không phải bề mặt tấn công (giải thích lý do giữ phần "zip" của tiêu chí là không áp dụng, cần chủ sở hữu ghi nhận trong ma trận).

### LC-04 — Product ngoài danh mục: không ký

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Theo checklist nguồn
- **Giới hạn nguyên văn trước đợt 8:** Không có test chạy được trên Linux xác nhận issuer HTML từ chối ký product ngoài danh mục (RC-51 cần checkout HAK_LUONG_OFFLINE; luong-recovery-rc2.test ca 2 fail vì thiếu HAK_LUONG_ROOT).
- **Mã liên quan:** HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html (issuer, chạy trong Chromium thật)
- **Test (file::tên):**
  - `tests/dot8-license-center-issuer.test.js :: LC-04: product ngoài danh mục (sai định dạng hoặc đúng định dạng HAK nhưng chưa đăng ký) bị issuer từ chối: không HAKA4, không .haksetup, sổ phát hành không thêm bản ghi; product trong danh mục vẫn cấp được`
- **Đột biến đã thử:** L1: issuer bỏ kiểm danh mục product: BẮT.
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** Product sai định dạng hoặc đúng định dạng HAK nhưng chưa đăng ký: không HAKA4, không .haksetup, sổ phát hành không đổi.

### LC-05 — MST 10/13 số, giữ zero đầu và canonical

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Theo checklist nguồn
- **Giới hạn nguyên văn trước đợt 8:** Chuẩn hóa MST ở form công ty của issuer HTML không có test; chưa có assert MST 13 số có zero đầu phía issuer.
- **Mã liên quan:** issuer RC2 (chuẩn hóa MST) + src/congtygp.js (chuanMst)
- **Test (file::tên):**
  - `tests/dot8-license-center-issuer.test.js :: LC-05: MST 10 số / 13 số (liền và có gạch) giữ số 0 đầu trong cấu hình đã ký + sổ; app chuẩn hóa ra cùng MST; khoảng trắng bị chuẩn hóa; 9/11/12 số, chữ: từ chối`
- **Đột biến đã thử:** L2: issuer nhận MST 9 số: BẮT.
- **Trạng thái đề xuất:** PASS (đề xuất)
- **Ghi chú:** MST 10 số/13 số (liền và có gạch) giữ số 0 đầu trong cấu hình đã ký và sổ; app chuẩn hóa ra cùng MST; issuer chuẩn hóa 13 số về dạng 10-3 và bỏ khoảng trắng (đã đưa vào kỳ vọng); 9/11 số bị từ chối.

### LC-08 — Đổi tên cùng MST giữ lịch sử

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Theo checklist nguồn
- **Giới hạn nguyên văn trước đợt 8:** Không có test lịch sử đổi tên ở phía issuer (danh bạ/sổ phát hành); phía app chỉ giữ tên mới + thông báo, chưa assert tên cũ còn lưu trong lịch sử.
- **Mã liên quan:** issuer RC2 (danh bạ, sổ phát hành)
- **Test (file::tên):**
  - `tests/dot8-license-center-issuer.test.js :: LC-08: đổi tên công ty cùng MST — danh bạ không nhân bản (cùng MST), sổ phát hành giữ cả hai lần cấp (tên cũ, tên mới); cấu hình đã ký phản ánh đúng từng tên; MST đổi hồ sơ có sẵn bị chặn`
- **Đột biến đã thử:** Không dựng đột biến cho phần còn thiếu (không có mã để đột biến).
- **Trạng thái đề xuất:** GIỮ PARTIAL
- **Ghi chú:** Danh bạ không nhân bản theo MST; sổ phát hành giữ cả hai lần cấp. Nhưng sổ phát hành KHÔNG lưu tên công ty (khẳng định bằng assertion), nên "giữ lịch sử đổi tên" ở phía issuer chưa có mã. Giữ PARTIAL, nguyên nhân thiếu mã (License Center), chủ sở hữu quyết định.

### LC-02 — Sai chữ ký, encoding, key, nonce, size: từ chối

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Theo checklist nguồn
- **Giới hạn nguyên văn trước đợt 8:** Chưa có fuzz/biên độ dài từng trường; phía issuer HTML RC2 không được kiểm ở dòng này.
- **Mã liên quan:** issuer RC2 + parser mã yêu cầu
- **Test (file::tên):**
  - `tests/dot8-license-center-issuer.test.js :: LC-02 (phía issuer): mã yêu cầu HAK4 sai từng trường (thiếu/thừa/sai độ dài/sai Base64URL/sai kiểu/quá dài/JSON hỏng) không bao giờ được ký; mã hợp lệ vẫn được ký`
- **Đột biến đã thử:** L3: bỏ kiểm độ dài nonce: BẮT; L4: bỏ kiểm độ dài machine: BẮT.
- **Trạng thái đề xuất:** GIỮ PARTIAL
- **Ghi chú:** Từng trường HAK4 sai (thiếu/thừa/độ dài/Base64URL/kiểu/quá dài/JSON hỏng) không bao giờ được ký. Hai điểm lỏng được khẳng định bằng test: product dạng mảng một phần tử và trường thừa vẫn được ký (cấu hình ký chỉ lấy trường biết trước, không khai thác được). Vì tiêu chí nói "sai ... từ chối" nên giữ PARTIAL, thiếu mã ở issuer.

### RC-45 — Reset khi lockout

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Chỉ xóa lockout đích sau commit
- **Giới hạn nguyên văn trước đợt 8:** Chưa có assertion lockout KHÔNG bị xóa khi reset lỗi/crash trước commit, hay chỉ xóa lockout của tài khoản đích (không đụng tài khoản khác sau lockout).
- **Mã liên quan:** src/recovery-grant.js (reset: PREPARED/VERIFIED/STAGED/COMMITTING/COMMITTED), src/local-account.js
- **Test (file::tên):**
  - `tests/dot8-recovery-khoa-trang-thai.test.js :: RC-45 reset THẤT BẠI (sập ở STAGED/COMMITTING, lỗi audit bắt buộc, mật khẩu sai chính sách, ngữ cảnh lệch, phản hồi đã dùng): lockout và toàn bộ tệp tài khoản nguyên byte; chỉ reset thành công mới xóa lockout và chỉ của tài khoản đích`
- **Đột biến đã thử:** R1: xóa lockout ngay sau PREPARED: BẮT; R4: reset đổi user/version: BẮT.
- **Trạng thái đề xuất:** PASS (đề xuất, phạm vi QA)
- **Ghi chú:** Sập ở STAGED, sập ở COMMITTING, lỗi audit bắt buộc, mật khẩu sai chính sách/không khớp, ngữ cảnh lệch, phản hồi đã dùng: lockout và toàn tệp nguyên byte. Chỉ lockout tài khoản đích bị xóa khi thành công; tài khoản khác nguyên byte và vẫn khóa. HAKR1/HAKRA1 production vẫn TẮT.

### RC-48 — Reset không đổi account mode

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Mode được bảo toàn
- **Giới hạn nguyên văn trước đợt 8:** Assertion HAKR1 chỉ kiểm mode, chưa so sánh các trường còn lại (user, version) cho HAKR1.
- **Mã liên quan:** src/recovery-grant.js, src/local-account.js
- **Test (file::tên):**
  - `cùng test RC-45 (so user/version/mode và tập khóa JSON): tests/dot8-recovery-khoa-trang-thai.test.js`
- **Đột biến đã thử:** R4: BẮT.
- **Trạng thái đề xuất:** PASS (đề xuất, phạm vi QA)
- **Ghi chú:** So đủ trường (version, mode, user, tập khóa) trước/sau; chỉ salt/hash đổi.

### RC-50 — So sánh dữ liệu nghiệp vụ trước/sau

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Không sai lệch
- **Giới hạn nguyên văn trước đợt 8:** So sánh chỉ ở danh sách chủ rừng, không băm toàn bộ SQLite. Evidence doc dựa vào việc recovery-grant.js chỉ ghi local-account.json và recovery-journal.
- **Mã liên quan:** src/recovery-grant.js
- **Test (file::tên):**
  - `tests/dot8-recovery-khoa-trang-thai.test.js :: RC-50 reset thành công chỉ ghi tệp tài khoản đích + nhật ký recovery: SHA-256 toàn bộ SQLite, mọi tệp dữ liệu khác và danh sách tệp không đổi`
- **Đột biến đã thử:** R3: reset ghi thêm vào SQLite của hồ sơ: BẮT.
- **Trạng thái đề xuất:** PASS (đề xuất, phạm vi QA)
- **Ghi chú:** Băm SHA-256 toàn bộ SQLite và mọi tệp dữ liệu, so danh sách tệp, trước/sau reset thành công.

### RC-28 — Khởi động lại trong phiên recovery

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Không tự gia hạn
- **Giới hạn nguyên văn trước đợt 8:** Grant đã cấp (#grant) chỉ nằm trong bộ nhớ nên mất khi khởi động lại; test không assert hành vi phiên đã authorize sau restart (phải xin phản hồi lại, không được dùng grant cũ).
- **Mã liên quan:** src/recovery-grant.js (authorize tiêu thụ yêu cầu chờ; grant chỉ trong RAM)
- **Test (file::tên):**
  - `tests/dot8-recovery-khoa-trang-thai.test.js :: RC-28 khởi động lại trong phiên recovery: grant đã cấp (chỉ trong RAM) mất, reset bị từ chối và tệp nguyên byte; phản hồi cũ không dùng lại được, phải xin yêu cầu và phản hồi mới`
- **Đột biến đã thử:** R2: authorize không tiêu thụ yêu cầu chờ: BẮT.
- **Trạng thái đề xuất:** PASS (đề xuất, phạm vi QA)
- **Ghi chú:** Khởi động lại giữa phiên: grant cũ mất, reset bị từ chối và tệp nguyên byte; phải xin yêu cầu và phản hồi mới; phản hồi cũ không dùng lại được.

### RC-41 — Verify thành công nhưng chưa đổi mật khẩu

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Không vào nghiệp vụ
- **Giới hạn nguyên văn trước đợt 8:** Không có assertion cho trạng thái giữa "resetVerify thành công" và "đã đổi mật khẩu" của HAKR1 (kênh dữ liệu phải bị từ chối). Phần chặn kênh ở src/main.js (recoveryChannels) chưa có test trực tiếp. Evidence doc chỉ trỏ vào mã nguồn.
- **Mã liên quan:** src/main.js (account:resetVerify/resetSet), src/recovery-grant.js
- **Test (file::tên):**
  - `tests/dot8-recovery-khoa-trang-thai.test.js :: RC-41 sau khi xác thực phản hồi thành công nhưng CHƯA đặt mật khẩu: tài khoản vẫn khóa (unlocked=false), không đăng nhập bằng mật khẩu cũ, tệp nguyên byte, và việc hủy/đổi ngữ cảnh làm mất grant`
  - `scripts/e2e-recovery-qa.js :: RC-41: sau resetVerify thành công, trước khi đặt mật khẩu: owners.list/loadSync bị từ chối, tài khoản chưa mở khóa, credential nguyên byte`
- **Đột biến đã thử:** Dùng chung R1-R4; e2e Electron không đột biến.
- **Trạng thái đề xuất:** PASS (đề xuất, phạm vi QA)
- **Ghi chú:** Sau xác thực phản hồi thành công nhưng chưa đặt mật khẩu: unlocked=false, không đăng nhập bằng mật khẩu cũ, dữ liệu nghiệp vụ bị từ chối, credential nguyên byte, cả ở tầng unit và Electron.

### RC-43 — Renderer tự khai admin

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Từ chối
- **Giới hạn nguyên văn trước đợt 8:** Không có test mô phỏng renderer tự khai vai trò admin/scope trong tham số IPC (mô hình tin cậy là main process tự suy ra vai trò). Evidence doc trỏ src/main.js nhưng không có assertion.
- **Mã liên quan:** src/main.js (main tự suy ra vai trò/phạm vi, bỏ qua tham số renderer)
- **Test (file::tên):**
  - `scripts/e2e-recovery-qa.js :: RC-43: tự khai admin/scope trong account.resetSet và installAdmin.resetSet (không có grant) bị từ chối; RC-43: sau xác minh, tham số tự khai thêm (role/scope) không đổi phạm vi`
- **Đột biến đã thử:** Không đột biến src/main.js trong e2e (tránh sửa nguồn khi e2e chạy); khẳng định bằng assertion trực tiếp trên IPC thật.
- **Trạng thái đề xuất:** PASS (đề xuất, phạm vi QA)
- **Ghi chú:** Renderer giả mạo vai trò admin/scope trong tham số IPC: bị từ chối, credential nguyên byte, hồ sơ vẫn khóa, owners.list bị từ chối. Điểm yếu: bằng chứng chỉ ở e2e Linux, chưa có đột biến; khuyến nghị KCS tự chạy đột biến "tin tham số renderer" nếu muốn.

### RC-44 — Reset khi license hết hạn

- **Yêu cầu nguyên văn (ma trận, cột Expected):** Không gia hạn hoặc bypass
- **Giới hạn nguyên văn trước đợt 8:** Ca "expired license" trong tests/recovery-rc01-rc60.test.js :: RC-33, RC-34, RC-44, RC-48, RC-49, RC-55: invalid password, expired license not extended, mode/license preserved, V4 golden intact thực ra dùng giấy phép còn hạn tại now=1500 (iat 1000, exp 2000) nên không phải bằng chứng cho hết hạn. Script TC-54 cần bản sửa chưa commit ở working tree (xem lưu ý).
- **Mã liên quan:** scripts/e2e-recovery-qa.js (giấy phép V4 hết hạn thật, recoveryOnly)
- **Test (file::tên):**
  - `scripts/e2e-recovery-qa.js :: TC-54 (cùng bộ chín assertion: vào chế độ chỉ-khôi-phục, vẫn hết hạn sau reset, nghiệp vụ vẫn khóa, ghi/đọc bị từ chối)`
- **Đột biến đã thử:** Không có.
- **Trạng thái đề xuất:** PASS (đề xuất, phạm vi QA)
- **Ghi chú:** Hàng này tách ra từ cùng bằng chứng với TC-54 (giấy phép hết hạn thật, không phải giấy phép còn hạn ở now=1500 như ca unit cũ). Không có mã mới; chỉ có chạy lại e2e đạt trên SHA hiện tại.

## Các hàng nhìn qua nhưng không làm (để đợt sau)

FSC-25 (tên trùng trong ZIP), FSC-05 (bản ghi mồ côi), FSC-20 (tệp giấy tờ + băm), FSC-03 (không ép MST chủ DB lên MST đối tác), TC-45, TC-71, TC-16/TC-43 e2e: đều phân loại "thiếu test", điều kiện đóng cụ thể ghi trong docs/PARTIAL_PHAN_LOAI_DOT8.md. Không làm trong đợt này để giữ mục tiêu 15-25 hàng ưu tiên bảo mật/mất dữ liệu/cách ly/recovery/nâng cấp.

