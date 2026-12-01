# HAK V3.3 — checkpoint 01/12/2026

Baseline main: `47f3314699f0b133ddee3f78c93b21af2bf778e7`. Pre-update PR #122 HEAD: `375e0cc5f29b1d62814019d5fc808259247375fc`. Source standards: `203ea17ff50e43312d45e9d649f4e8a1c0915dd8`. Candidate HEAD: xem PR #122; không dùng SHA trước để xác nhận bản mới.

Ma trận 210 tiêu chí: HAK_ACCEPTANCE_MATRIX.md. TC-39/63 PARTIAL: thay đổi code lockout và test mới, chưa chứng minh crash/migration đầy đủ. RC và recovery phụ thuộc BLOCKED. G0 PARTIAL, G1–G4 NOT_RUN tại candidate, G5 BLOCKED chưa phê duyệt. Không có PASS mới. Nguồn hiện hữu: docs/RA_SOAT_2026-11-30.md, docs/CAP_PHEP_HAK_V4.md, docs/KET_QUA_KIEM_THU.md; bằng chứng lịch sử giữ nguyên SHA.


## Checkpoint registry — baseline PR #122 fc253dd19e3ede13f162750a8e6b1a556e4b1c60
- Phát hiện registry v1 không kiểm tra duplicate canonical MST, version, tên license hợp lệ nhưng lệch MST hoặc dùng chung legacy license. Bổ sung guard read/write/mutation; semantic conflict trả lỗi thay vì tự dựng lại, giữ file gốc và .bad. Giữ luồng phục hồi JSON lỗi cú pháp hiện hành và chuẩn hóa tên file sai định dạng theo test cũ.
- Thêm 2 test hồi quy; chưa chạy CI tại SHA mới. TC-03/39 PARTIAL, databaseId và legacy owner migration còn cần làm. Không đổi license protocol hoặc nghiệp vụ.
