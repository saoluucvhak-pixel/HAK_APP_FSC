# HAK V3.3 — checkpoint 01/12/2026

Baseline main: `47f3314699f0b133ddee3f78c93b21af2bf778e7`. Pre-update PR #122 HEAD: `375e0cc5f29b1d62814019d5fc808259247375fc`. Source standards: `203ea17ff50e43312d45e9d649f4e8a1c0915dd8`. Candidate HEAD: xem PR #122; không dùng SHA trước để xác nhận bản mới.

CompanyUsers và LocalAccount: lưu failures/retryAt cùng registry/credential, lỗi ghi khi xác thực sai khóa instance; test giả lập restart, invalid state, write error. Chưa chạy tại SHA mới. Không đổi public key, HAK4/HAKA4, Product ID. Legacy recovery vẫn cần phương án chuyển tiếp được duyệt; HAKR1 BLOCKED. Audit build/test cross-spawn 7.0.6 còn mở; runtime audit PR #120 trước đó không báo lỗ hổng, không suy ra candidate đạt. Cần kiểm IPC, session, last-admin, clock, RC1.


## Checkpoint registry — baseline PR #122 fc253dd19e3ede13f162750a8e6b1a556e4b1c60
- Phát hiện registry v1 không kiểm tra duplicate canonical MST, version, tên license hợp lệ nhưng lệch MST hoặc dùng chung legacy license. Bổ sung guard read/write/mutation; semantic conflict trả lỗi thay vì tự dựng lại, giữ file gốc và .bad. Giữ luồng phục hồi JSON lỗi cú pháp hiện hành và chuẩn hóa tên file sai định dạng theo test cũ.
- Thêm 2 test hồi quy; chưa chạy CI tại SHA mới. TC-03/39 PARTIAL, databaseId và legacy owner migration còn cần làm. Không đổi license protocol hoặc nghiệp vụ.
