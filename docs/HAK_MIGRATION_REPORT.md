# HAK V3.3 — checkpoint 01/12/2026

Baseline main: `47f3314699f0b133ddee3f78c93b21af2bf778e7`. Pre-update PR #122 HEAD: `375e0cc5f29b1d62814019d5fc808259247375fc`. Source standards: `203ea17ff50e43312d45e9d649f4e8a1c0915dd8`. Candidate HEAD: xem PR #122; không dùng SHA trước để xác nhận bản mới.

Kế thừa src/company-account.js, src/company-journal.js, src/store.js, src/datamove.js và docs/superpowers/specs/2026-11-30-nhieu-cong-ty-design.md. Lockout thêm trường tùy chọn vào JSON v1, không đổi DB/schema/hash credential; file cũ thiếu trường vẫn đọc được. Không tự xóa lockout, không downgrade để bỏ guard. Rollback code chỉ sau sao lưu và đánh giá tương thích; giữ nguồn. Crash/migration/restore đầy đủ NOT_RUN; cần TC-13/15/37/57/58/59/63/68.
