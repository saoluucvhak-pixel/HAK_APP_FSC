# HAK V3.3 — checkpoint 01/12/2026

Baseline main: `47f3314699f0b133ddee3f78c93b21af2bf778e7`. Pre-update PR #122 HEAD: `375e0cc5f29b1d62814019d5fc808259247375fc`. Source standards: `203ea17ff50e43312d45e9d649f4e8a1c0915dd8`. Candidate HEAD: xem PR #122; không dùng SHA trước để xác nhận bản mới.

CompanyUsers và LocalAccount: lưu failures/retryAt cùng registry/credential, lỗi ghi khi xác thực sai khóa instance; test giả lập restart, invalid state, write error. Chưa chạy tại SHA mới. Không đổi public key, HAK4/HAKA4, Product ID. Legacy recovery vẫn cần phương án chuyển tiếp được duyệt; HAKR1 BLOCKED. Audit build/test cross-spawn 7.0.6 còn mở; runtime audit PR #120 trước đó không báo lỗ hổng, không suy ra candidate đạt. Cần kiểm IPC, session, last-admin, clock, RC1.
