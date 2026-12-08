# HAK_APP_FSC — Nghiệm thu tinh gọn V4.0 (FSC 3.9.1)

Ngày: 08/12/2026. Căn cứ: chỉ đạo chủ sở hữu "CHỐT NGHIỆM THU HAK_APP_FSC — MASTER V4.0" (08/12/2026) và
HAK_GROUP_MASTER_V3.3_AGENT_FIRST_ADDENDUM.md. Ma trận chi tiết 210 tiêu chí giữ nguyên tại HAK_ACCEPTANCE_MATRIX.md (không tự nâng PASS).

## Nguyên tắc V4.0 áp dụng

- Nghiệm thu dựa trên bằng chứng tự động chạy trên **GitHub-hosted Windows Runner** (build, unit, e2e Electron, cài đặt / nâng cấp / gỡ / cài lại bộ cài)
  và Ubuntu (bố cục Word qua PDF). Không yêu cầu máy Windows QA riêng, giấy phép production trong CI, Code Signing hay Artifact Attestation.
- Giấy phép offline giữ nguyên; kiểm thử dùng giấy phép QA / khóa thử cách ly production (CI chặn gói phát hành mang khóa thử hoặc qa=true).
- Gemini, quota Google và cơ chế nhiều Agent **không** là điều kiện nghiệm thu sản phẩm (PR #129 giữ nguyên, không gộp).
- Không thiết kế lại phần đã chạy đúng; chỉ sửa lỗi thực tế có test chứng minh.

## Đối chiếu 15 mục chỉ đạo

| Mục | Nội dung | Bằng chứng tự động (CI Windows trừ khi ghi khác) | Kết luận |
|---|---|---|---|
| 3 | Chức năng FSC, độ chính xác dữ liệu, báo cáo | ~180 bộ e2e Electron (e2e-all), report-standard, đối soát phiếu cân, BM-01..BM-20 đọc lại và so bản chuẩn (e2e-fsc-ban-in-chuan, 206 tài liệu) | Đạt |
| 4 | OAuth Google | e2e-google-gia-lap, e2e-google-ca03 (A→B→C→A), e2e-google-ca06 (đổi công ty khi đang chờ), fsc-oauth-session-ci; PKCE loopback; token legacy không tự nạp | Đạt trên máy Google giả lập; chưa thử tài khoản Google thật trong CI (không đưa token lên GitHub) |
| 5 | Cách ly tài khoản, token, cache, bản nháp, A→B→C→A | e2e-nhieu-cong-ty, e2e-ux01-isolation, e2e-tc24-bo-nho-trinh-duyet, LC-35 (hết hạn giữa nhiều công ty), bản nháp theo công ty/CSDL/tài khoản | Đạt |
| 6 | Phân quyền, chống truy cập trái phép | step-up quản trị (e2e-tc32), restoreSensitive/singleSensitive, e2e-tc61-ipc-nguon, e2e-lc34 (nội dung nhập không thực thi), NTFS ACL Standard User (windows-ntfs-acl), **Electron fuses tắt RunAsNode/NODE_OPTIONS/--inspect** (ci-kiem-fuse) | Đạt |
| 7 | Backup, restore, migration, cutover, rollback | e2e-kho-sao-luu, e2e-khoi-phuc-ngoai, e2e-tc35, e2e-tc36, e2e-chuyen-may-cu(-dich-ton-tai), e2e-tc59 (lỗi giữa chép và commit), e2e-fsc29-html-cu (bản HTML cũ), nâng cấp từ bộ cài 2.2.0 / 2.3.0 / 3.8.0 / 3.9.0 | Đạt |
| 8 | Gián đoạn CSDL, lỗi giữa các bước thay thế, journal | SIGKILL thật từng pha (tc14 gia hạn, TC-53/58/63, đăng ký), journal thay thế CSDL, tc-journal-gioi-han (quá giới hạn, ngoài allowlist, symlink / liên kết cứng) | Đạt |
| 10 | Nhập xuất dữ liệu, mẫu in, giao diện nghiệp vụ | e2e Excel (abc, bangcon, phieucan), e2e-export, e2e-inan2, bố cục Word qua PDF (Ubuntu, LibreOffice), đọc lại bản in | Đạt |
| 11 | Giấy phép offline, QA cách ly | license-policy.js official/check/asar, ci-kiem-goi-san-xuat (không tests, không máy giả, recovery tắt) | Đạt |
| 13 | Build và kiểm thử bộ cài trên GitHub Windows Runner | build-windows.yml: cài đặt, nâng cấp, gỡ, cài lại; đóng gói lại bản phát hành bằng khóa chính thức | Đạt |
| 14 | Rà PR | #122 đã nằm trọn trong #123; #124/#125 là nhánh QA License Center (không thuộc app FSC); #129 Gemini không gộp; tích hợp qua #123 | — |
| 15 | Cập nhật HAK_ACCEPTANCE.md, CHANGELOG.md | tệp này; CHANGELOG mục 3.9.1 | — |

## Giới hạn đã biết của bản Stable nội bộ 3.9.1 (không chặn phát hành theo V4.0)

- **Phục hồi quản trị HAKR1/HAKRA1 production TẮT** (10 hàng BLOCKED: LC-18..24, LC-43, LC-45, RC-56). Quên mật khẩu quản trị dùng luồng hiện hành; bật HAKR1 production là quyết định riêng của chủ sở hữu.
- **TC-71**: thiết kế offline không có nguồn thời gian độc lập nên **không chống được khôi phục snapshot toàn bộ VM/OS**; giữ PARTIAL theo TC71_QUYET_DINH_CHINH_SACH.md.
- Bản chuẩn bản in là bản in hiện tại của mã nguồn; việc khớp mẫu FSC giấy đã ban hành do chủ sở hữu/KCS đối chiếu khi dùng thực tế.
- Không ký số (Code Signing) theo V4.0: Windows SmartScreen có thể cảnh báo khi cài.
- 116 hàng PARTIAL của ma trận chi tiết là thiếu bằng chứng thủ tục (KCS ký, máy khách thật, Google thật) — không phải lỗi đã biết; danh sách và nguyên nhân: docs/PHAN_LOAI_DOT11.md, docs/PHAN_LOAI_DOT12.md.

## Kiểm tra độc lập

Agent thực hiện kiểm tra lại từng bộ test mới bằng **đối chứng âm** (cố ý làm hỏng mã sản phẩm → test phải báo lỗi) trước khi commit; chi tiết ở đầu từng script.
KCS có thẩm quyền chưa ký; Agent không ký thay.

## Bàn giao (điền khi phát hành)

| Mục | Giá trị |
|---|---|
| Commit nguồn | _(sau khi merge)_ |
| CI Run ID | _(run trên commit nguồn)_ |
| Thẻ phát hành | v3.9.1 |
| Bộ cài | HAKQN-HoSoKhaiThac-Setup-3.9.1.exe |
| SHA-256 | _(từ SHA256SUMS.txt của Release)_ |
