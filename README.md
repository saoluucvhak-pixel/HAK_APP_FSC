# HAK — BỘ HỒ SƠ CHUẨN HỢP NHẤT 02/12/2026 — UX-01 + AUTO-ENV

Gói cập nhật thay thế bản 77 tài liệu tại commit cdeefe804464283d5982b0a02530e4d671cd50f2. Gồm tiêu chuẩn chung, phụ lục 7 APP, Recovery DRAFT, License Center RC1 và hồ sơ bàn giao/nghiệm thu.

## Cách sử dụng
1. Đọc 01_MASTER/HAK_GROUP_MASTER_STANDARD_V3.3.md (mục 19 chống tắc nghẽn, mục 20 UX-01) và 01_MASTER/HAK_DEVELOPMENT_MASTER_STANDARD_V1.0.md (mục 7 AUTO-ENV).
2. Đọc License Master V1.1 và 11_ACCEPTANCE_EXECUTION/HAK_EXECUTION_MASTER_V3.3_CONSOLIDATED.md.
3. Giao Agent prompt hợp nhất đúng APP trong thư mục tương ứng; riêng FSC dùng HAK_AGENT_MASTER_PROMPT_CONSOLIDATED.md ở thư mục gốc. Các README/prompt nguồn được giữ nguyên; đường dẫn tương đối có thể cần đối chiếu với cấu trúc gói này. Những liên kết đến gói cũ trong tài liệu nguồn chỉ là tham chiếu lịch sử; sử dụng bộ Master trong gói này.
4. Refresh HEAD/PR/CI/release và quyền thực tế. Không checkout nhánh tài liệu thay nhánh code. Không coi tài liệu là chứng nhận PASS.
5. AUTO-ENV: chủ động thiết lập dependency/runtime theo lockfile, chuyển sang Windows Runner khi sandbox không hỗ trợ, chủ động chạy CI theo quyền, không coi đóng gói thành công là nghiệm thu. Chỉ giữ blocker ngoài quyền ở tiêu chí phụ thuộc. Không mở rộng quyền phát hành.

## Nguồn cố định (nhánh handoff/v33-consolidated-20261202)
| APP | Thư mục | Commit |
|---|---|---|
| FSC | 08_FSC + prompt gốc | 76e91fc4c8bede533d1f0932fb309e240d0765c0 |
| BAOCAONGAY | 05_BAOCAONGAY | 0e1c15f99022b16369cd71e1505aeeb7b80cafd6 |
| XUATHANG | 02_XUATHANG | 55e10afefafe4d7ad1d960df5a36ed1a7dcafa8d |
| VC_HHH | 07_VC_HHH | 23d3366688d2cb9041cf10a4a5effbd773a454e5 |
| VC_NB | 06_VC_NB | cf6c7a920823891d6db136f55919112bedccf451 |
| KHO | 09_KHO | 32f8aa55c8ff59e74abefe04a402c170c313b1eb |
| LUONG | 03_LUONG | 519247d765dba93d02079a54baed6b3927d0391e |

Nguồn Master chung và FSC lấy từ commit FSC nêu trên. Các hồ sơ snapshot/manifest lịch sử giữ nguyên; không phải trạng thái nghiệm thu hiện tại. Recovery DRAFT và License Center RC1 không phải production. Không thay quyền phát hành hoặc hạ gate. Không bao gồm bộ cài, mã nguồn ứng dụng hoặc khóa bí mật.
