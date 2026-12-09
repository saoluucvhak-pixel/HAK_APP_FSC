# P0-03 — Quyền NTFS bằng Windows Standard User thật

Kịch bản: `scripts/windows-ntfs-acl.js` (chạy với quyền Administrator trên runner Windows để tạo tài khoản `hakstd` thuộc nhóm
Users, **không** thuộc Administrators, đặt ACL bằng `icacls`). Mọi thao tác sản phẩm chạy trong tiến trình của `hakstd` qua
`scripts/acl-probe.js` (mã thật: `Settings.checkConfigured`, `Store`, `Store.snapshotFile`, `Backup.writeFileVerified`,
`DM.replaceDatabase`, `DM.recoverInterrupted`). Không dùng `chmod`. Bằng chứng máy đọc: artifact `acl-evidence.json`.
Chạy trong workflow `windows-ntfs-acl.yml` và trong job `build` của `build-windows.yml` (đúng SHA đóng gói).

| # | Ca bắt buộc | Ca trong kịch bản | Kiểm tra trạng thái cuối |
|---|---|---|---|
| 1 | Không có quyền đọc tệp | C (`icacls file /deny R,W,D` trên CSDL); **K** (`/deny R` trên tệp sao lưu NGUỒN khi restore) — bổ sung đợt 10 | SHA-256 CSDL không đổi, không tạo DB thừa |
| 2 | Không có quyền ghi tệp | J (`/deny W`, ACL) — bổ sung; D (thuộc tính chỉ đọc) | SHA-256 không đổi, ghi lại được sau khi gỡ |
| 3 | Không có quyền thư mục | B (`/deny WD,AD` thư mục dữ liệu) | `NO_PERMISSION` rõ ràng, không file lạ |
| 4 | Tệp đang bị khóa | E (tiến trình khác mở `FileShare.None`) | không ghi đè, ghi được khi hết khóa |
| 5 | Không tạo được tệp tạm | F (`writeFileVerified` vào thư mục cấm ghi) | không để `.tmp-` |
| 6 | Không thay thế được database | H3 (tiến trình khác giữ file đích, không cho xóa: Preflight/staging/verify qua, hỏng ở bước đổi tên file đích) — bổ sung; H2 (`/deny D` file đích: Windows chặn ngay khi phân giải đường dẫn, tức Preflight); G (đổi tên thô) | H3: `rolledBack=true`, đích/nguồn nguyên byte, không staging/journal, `recover` không còn gì để replay |
| 7 | Không ghi được journal | I (`/deny WD,AD` userDir khi restore đổi databaseId) — bổ sung | CSDL, registry nguyên byte, registry giữ databaseId cũ, userDir không thêm tệp |
| 8 | Backup bị từ chối quyền | F (`snapshotFile` vào thư mục cấm ghi) | bản sao lưu tốt trước đó nguyên byte |
| 9 | Restore bị từ chối quyền | H (`replaceDatabase`, thư mục đích cấm tạo file); **K2** (thư mục sao lưu an toàn cấm ghi: không bản dở, đích nguyên byte) — bổ sung đợt 10 | đích/nguồn nguyên byte, không rác |
| 10 | Khôi phục sau khi cấp lại quyền | B, C, D, E, F, H, H2, I, J | thao tác thành công; H/H2/I: dữ liệu bản sao lưu, databaseId đúng (I: CSDL và registry cùng databaseId mới) |

Ca H/H2/I/J được thêm ở commit `e23866e`, ca H3 ở commit sau đó; trước đó ca 6/9 chỉ là `fs.renameSync` thô (không qua mã restore) và chưa có ca 7.
Lệnh probe `restore`/`recover` được tự kiểm trên Linux bằng `tests/acl-probe-restore.test.js` (không ACL).

Kết quả CI theo SHA: xem `HAK_PROGRESS.md`. Ca A–G đạt ở run 47857865593 (SHA `af0e166`). Ca A–J đạt **58/58** ở run 47859586494 / job 146769755401 (SHA `e23866e`).
Đọc log run 47859586494 cho thấy H2 hỏng ở `realpath` (Preflight) chứ không ở bước retire như nhãn ban đầu; đã đổi nhãn H2 và thêm H3
để kiểm thật đường hoàn tác giữa giao dịch. H3 đạt trên CI Windows tại `106bb4f`: run 47873043254 / job 146817372990, **NTFS ACL: 66/66 đạt**.
H3 thực tế: restore ném `EBUSY` ở bước đổi tên file đích sang `hakqn.sqlite.thay-…` (sau Preflight/staging/verify), `rolledBack=true`, CSDL đích và bản sao lưu nguồn nguyên byte (SHA-256),
không còn staging/journal/`.thay-`; `recover` trả `n=0`; hết khóa thì restore lại thành công và giữ databaseId.
Giới hạn: một runner Windows của GitHub (không phải máy QA vật lý), một tài khoản Standard User; không kiểm ổ mạng/ổ ngoài, không kiểm mất điện thật.

## Đợt 10: ca K, K2

K: tệp sao lưu nguồn bị `/deny R` → restore lỗi, đích + nguồn nguyên byte, không bản sao lưu an toàn dở, `recover` n=0; gỡ deny → restore thành công, giữ databaseId.
K2: thư mục sao lưu an toàn bị `/deny WD,AD` → restore lỗi trước khi đụng đích, thư mục sao lưu rỗng; gỡ deny → restore thành công và có bản `truoc-thay-the` (đã kiểm trên Linux: restore luôn tạo `truoc-thay-the-*.sqlite` + manifest).
Kết quả Windows tại `c71aa18`: run 47952765852 / job 147094887586, **NTFS ACL: 81/81 đạt**.
K thực tế: `EPERM ... realpath 'C:\\hak-acl\\K-nguon.sqlite'` (Preflight), `rolledBack=true`; K2 thực tế: `SNAPSHOT_DEST_FAILED` ("unable to open database file"), `rolledBack=true`, thư mục sao lưu rỗng; cả hai cấp lại quyền → restore thành công, giữ databaseId.
