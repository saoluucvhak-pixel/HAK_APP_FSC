# Đợt 12 — nhóm A còn lại (FSC 3.9.1), ngày 08/12/2026

Nhánh `chatgpt/fsc-v33-backup-journal` (PR #123). Nguồn trạng thái: HAK_ACCEPTANCE_MATRIX.md.

**Không hàng nào được tự nâng PASS trong đợt này.** Hai hàng bị HẠ PASS → PARTIAL (TC-59, TC-68) vì cột Giới hạn còn khoảng trống.
Số đếm sau đợt 12: **84 PASS · 116 PARTIAL · 10 BLOCKED · 0 NO_EVIDENCE = 210.** TC-71 giữ PARTIAL (chờ quyết định chủ sở hữu, P0-02).

## Lỗi sản phẩm thật đã sửa trong đợt 12

| ID | Lỗi | Sửa | Commit |
|---|---|---|---|
| TC-63 | Migration tài khoản / lockout không nguyên tử: crash giữa chừng để lại trạng thái lai | Ghi nguyên tử + phục hồi | c725add |
| TC-04 / TC-47 | Giấy phép hết hạn giữa phiên thì không mở được Tệp → Đổi công ty… | Cho đổi công ty khi hết hạn | 76f25f7 |
| TC-67 | Tệp tài khoản hồ sơ bị mất → thiết lập lại quản trị âm thầm | Chặn, bắt buộc luồng phục hồi có xác thực | 42fd69e |
| TC-14 | Gia hạn: đổi tên tệp tạm khi chưa fsync (mất điện có thể để lại giấy phép rỗng) | fsync trước renameSync | 9fa7fec |

## Bằng chứng mới (mọi test có đối chứng âm đã chạy)

| ID | Test | Đối chứng âm | Trạng thái |
|---|---|---|---|
| TC-24 | scripts/e2e-tc24-bo-nho-trinh-duyet.js | có | PARTIAL |
| TC-39 | scripts/e2e-tc39-registry-hong.js | có | PARTIAL |
| RC-18 / LC-44 | e2e chiều ngược INSTALL_ADMIN ↔ COMPANY_ADMIN (cde6702) | có | PARTIAL |
| LC-34 | scripts/e2e-lc34-noi-dung-nhap.js | bộ phát hiện | PARTIAL |
| TC-22 / TC-23 / TC-67 | scripts/e2e-tc22-go-ket-noi-lai.js | có | PARTIAL |
| TC-16 | scripts/e2e-tc16-doi-khi-dang-chay.js | bỏ kiểm businessInFlight → LỖI | PARTIAL |
| TC-32 | scripts/e2e-tc32-step-up-che-do.js | bỏ account:create khỏi singleSensitive → LỖI | PARTIAL |
| TC-35 | scripts/e2e-tc35-cung-mst-khac-uuid.js | bỏ authorizeRestore lần hai → LỖI | PARTIAL |
| TC-36 | scripts/e2e-tc36-chua-ro-rang-buoc.js | tắt kiểm chặt doiChieuChuSoHuu → 7 LỖI | PARTIAL |
| TC-14 / RC-30 | tests/tc14-sigkill-gia-han.test.js (SIGKILL thật 5 pha), tests/recovery-rc01-rc60.test.js | bỏ fsync → 2 lỗi | PASS (giữ) |
| TC-58 | scripts/e2e-tc58-sigkill-dang-ky.js — Windows giết cả cây bằng taskkill /T /F | — | PARTIAL |
| FSC-23 / 24 / 26 / 30 | scripts/e2e-fsc-ban-in-chuan.js + tests/doc-lai-docx.test.js; bản chuẩn tests/fixtures/ban-in-chuan.json (206 tài liệu, 8 lô) | đổi cỡ chữ tiêu đề BM-14 → 11 khác, chỉ BM-14 | PARTIAL |
| FSC-29 | scripts/e2e-fsc29-html-cu.js — chính bản HTML cũ tạo sao lưu (hskt.v2, hskt.v1), bản desktop nhập | bỏ phiếu / đổi khối lượng / Giữ cả hai → LỖI | PARTIAL |
| TC-59 | scripts/e2e-tc59-loi-giua-chep-commit.js — bản chép sai, giết cứng sau chép, sau companies.json | bỏ kiểm tra sau chép → 3 LỖI; bỏ rollback khởi động → không mở lại | PARTIAL |
| TC-68 | tests/tc-journal-gioi-han.test.js — symlink chạy cả Windows (chỉ bỏ khi EPERM), thêm liên kết cứng | ghi thẳng thay tệp tạm + đổi tên → 2 lỗi | PARTIAL |

## Giới hạn cần nói rõ

- **Bản chuẩn bản in** (FSC-23/24/26/30) là bản in HIỆN TẠI của mã nguồn, chụp 08/12/2026. Kiểm này bắt mọi thay đổi ngoài ý muốn, nhưng
  việc bản chuẩn khớp mẫu FSC đã ban hành **phải do KCS / chủ sở hữu đối chiếu**. Chưa có readback PDF / số trang in thực tế.
- **FSC-29** dùng dữ liệu giả lập đúng định dạng bản HTML cũ; chưa thử tệp sao lưu thật của khách hàng (cần bản đã ẩn danh từ chủ sở hữu).
- **TC-59** chèn lỗi qua `NODE_OPTIONS=--require` trên mã nguồn, chưa chạy trên EXE đóng gói.
- `renderer/index.html` đã commit **không khớp** bản dựng lại từ `src/` (khác trong thư viện xlsx nhúng và băm CSP) — lỗi đã biết từ trước
  (test "renderer/index.html đã commit khớp…" đỏ cục bộ); chưa xử lý trong đợt 12.

## Phát hiện cần chủ sở hữu quyết định (không tự sửa)

- **Electron fuses chưa cấu hình.** Bản EXE đóng gói vẫn nhận `NODE_OPTIONS` (vd `--require`) và `ELECTRON_RUN_AS_NODE`: ai đặt được biến môi trường
  cho tiến trình có thể nạp mã vào ứng dụng đã cấp phép (vượt kiểm tra giấy phép trong tiến trình). Đề xuất: tắt fuse `RunAsNode`,
  `EnableNodeOptionsEnvironmentVariable`, `EnableNodeCliInspectArguments` khi đóng gói (@electron/fuses). Đây là thay đổi cấu hình phát hành
  → chờ phê duyệt; các test dùng Electron dev không bị ảnh hưởng.
- **LC-42** (bộ kiểm trung thực ma trận, bản nháp chưa commit): 9 hàng PASS (TC-06, 07, 14, 34, 46, 57; LC-04, 05, 46) có cột Điều kiện đóng
  còn câu "Bổ sung bằng chứng…". Cần chọn: (a) bỏ quy tắc đó khỏi bộ kiểm, giữ nguyên lời KCS; hoặc (b) KCS rà và sửa lời 9 hàng.

## Còn lại của nhóm A

FSC-20 / FSC-28 (phạm vi tệp đính kèm — chờ chủ sở hữu/KCS xác định), readback PDF (FSC-26), snapshot báo cáo Excel trước/sau nâng cấp (FSC-30).
