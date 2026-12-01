# HAK V3.3 — checkpoint 01/12/2026

Baseline main: `47f3314699f0b133ddee3f78c93b21af2bf778e7`. Pre-update PR #122 HEAD: `375e0cc5f29b1d62814019d5fc808259247375fc`. Source standards: `203ea17ff50e43312d45e9d649f4e8a1c0915dd8`. Candidate HEAD: xem PR #122; không dùng SHA trước để xác nhận bản mới.

Trạng thái PARTIAL. CI main 46647882388 đang chạy; CI PR cũ 46650983862 đang chờ. Đợt này bổ sung lockout LocalAccount (công ty/Install Admin), 3 ca hồi quy; kế thừa CompanyUsers. Chưa chạy mới. Không đổi license, nghiệp vụ, phiên bản; không merge/release. Bước tiếp: CI đúng HEAD, rà registry/databaseId, last-admin/step-up, RC1 E2E bằng khóa thử. Chín nhóm hồ sơ: progress, manifest, conformance, matrix, migration, security, nghiệp vụ (docs/KET_QUA_KIEM_THU.md), Windows, CHANGELOG.


## Checkpoint registry — baseline PR #122 fc253dd19e3ede13f162750a8e6b1a556e4b1c60
- Phát hiện registry v1 không kiểm tra duplicate canonical MST, version, tên license hợp lệ nhưng lệch MST hoặc dùng chung legacy license. Bổ sung guard read/write/mutation; semantic conflict trả lỗi thay vì tự dựng lại, giữ file gốc và .bad. Giữ luồng phục hồi JSON lỗi cú pháp hiện hành và chuẩn hóa tên file sai định dạng theo test cũ.
- Thêm 2 test hồi quy; chưa chạy CI tại SHA mới. TC-03/39 PARTIAL, databaseId và legacy owner migration còn cần làm. Không đổi license protocol hoặc nghiệp vụ.
