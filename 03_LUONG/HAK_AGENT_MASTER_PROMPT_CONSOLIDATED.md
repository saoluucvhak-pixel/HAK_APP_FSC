# MASTER PROMPT HỢP NHẤT — HAK_LUONG_OFFLINE — 02/12/2026
Repo https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE, Issue #234. Đọc README, Execution Master và phụ lục 03_LUONG; refresh HEAD/PR/CI/release/quyền, kế thừa code/test, không ghi đè Agent khác.

Giữ com.hakgroup.luongoffline, vn.hak.luong, Electron/node:sqlite và migration JSON legacy; bảy role admin/nhansu/ketoanluong/ketoanthanhtoan/truongbophan/pheduyet/xembaocao. LU-D02 payroll.close và LU-D06 quyền field/phòng ban không tự mở rộng. Giữ lương, thuế, BH, kỳ chốt, gross/net; Windows #115, KCS/CEO #101/#116; không tự bump để vượt gate.

1. Critical path P0/P1: baseline, native auth/session/context/owner, database identity/path. Không bắt buộc company_id mọi bảng; unknown deny, giữ dữ liệu. Chủ động schema/migration/refactor an toàn.
2. Tích hợp backup manifest V2, provenance/step-up/journal/rollback, clock/license, drain, E2E A→B→C→A thật theo stack. Không chỉ module rời.
3. O04 development/QA ngay: HAKR1/HAKRA1, 24h/15p/5p/60s, Ed25519 domain riêng, credential/session/journal/UI, cutover QA, contract/vectors/issuer chung. Production OFF đến review wire/trust/cutover, R0–R6/G và quyền phát hành; giữ V4, đường recovery hợp lệ đến khi thay thế đạt.
4. Focused tests, fix, commit theo quyền, scoped review từng lát cắt, full CI checkpoint. Audit toàn cây/PR song song. TECHNICAL tự xử lý; ENVIRONMENT chuẩn bị runner/fixture; POLICY chỉ hỏi quyết định thật. Chuẩn bị installer/request hợp lệ cho owner ký riêng, không giao key/vault/password; Windows manual chỉ case không tự động được.
5. Giữ 72 TC + 48 LC + 25 LU + 60 RC draft = 205; ownership/E/D/W/B map evidence, không đếm trùng. Progress/manifest/conformance/matrix/ownership/evidence đúng SHA, golden nghiệp vụ, Windows upgrade. Không đổi version/key/Product ID/công thức/quyền/HAK V4. Không merge main khi thiếu G0–G4/quyền/KCS; G5 và release riêng. Tiếp tục phần độc lập.
