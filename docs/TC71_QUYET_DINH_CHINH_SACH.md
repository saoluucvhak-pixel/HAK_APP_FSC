# TC-71 — Tờ trình quyết định chính sách: mất / xóa file đồng hồ giấy phép

Phạm vi: FSC 3.9.1, nhánh PR #123. Ngày 08/12/2026. **Chưa bật phương án nào trong app**; chính sách cấp phép hiện hành giữ nguyên cho tới khi chủ sở hữu quyết định. TC-71 giữ PARTIAL.

## 1. Rà soát hiện trạng (mã nguồn)

| Thành phần | Hành vi | Bằng chứng |
|---|---|---|
| `src/license-clock.js` `load()` | File `license-clock.bin` không tồn tại (ENOENT) → coi như lần đầu: `high = 0`, không lỗi | tests/tc71-xoa-dong-ho.test.js (2) |
| Cùng tiến trình | Mốc `high` trong bộ nhớ vẫn giữ → lùi giờ sau khi xóa file vẫn bị `CLOCK_ROLLBACK`; lần ghi mốc kế tiếp tạo lại file | tests/tc71-xoa-dong-ho.test.js (1) |
| `src/giayphep.js` `kiemTra()` / `valid` | Dùng `clock.check()` (không `requireExisting`) → mất file + khởi động lại là **không phát hiện lùi giờ** | tests/tc71-phuong-an.test.js “Hiện trạng” |
| `src/capphep.js` `moFile()` | Từ chối `issuedAt > now + dung sai` → lùi về **trước ngày cấp** vẫn bị chặn (giấy phép “chưa có hiệu lực”) | src/capphep.js:101-102 |
| Recovery (`RecoveryGrant`, `requireExisting`) | File đồng hồ mất → `CLOCK_UNAVAILABLE`, không cấp quyền | tests/recovery-rc01-rc60.test.js RC-29 |
| File đồng hồ hỏng / lỗi giải mã | `CLOCK_UNAVAILABLE` (không tự tạo lại) | tests/license-clock.test.js |

**Rủi ro thực:** người dùng xóa `license-clock.bin`, lùi giờ máy về một thời điểm **sau ngày cấp** nhưng **trước mốc đã dùng** → dùng lặp lại thời hạn giấy phép. Khôi phục **bản cũ của riêng file đồng hồ** cũng cho kết quả tương tự.

Giới hạn không vượt qua được (offline, không có nguồn thời gian độc lập): khôi phục snapshot **toàn bộ** máy/VM (đồng hồ + dữ liệu + giấy phép cùng thời điểm) — không tuyên bố chống được (LC-48).

## 2. Hai phương án (đã có mã, MẶC ĐỊNH TẮT: `src/clock-anchor.js`, tùy chọn `onMissing` / `floorOf` của `LicenseClock`)

| | PA1 — Mốc dự phòng (khuyến nghị) | PA2 — Nghiêm ngặt |
|---|---|---|
| Cơ chế | Khi mất file đồng hồ (và cả khi file còn, qua `floorOf`): mốc = max(thời điểm ghi dữ liệu mới nhất trong CSDL từng công ty, file mốc phụ `license-clock.mirror`, `issuedAt` đã ký) | Đã có giấy phép kích hoạt mà mất file đồng hồ → `CLOCK_UNAVAILABLE`, cần HAK cấp lại |
| Cài mới hợp lệ | Chạy như lần đầu (không có mốc) ✔ | Chạy như lần đầu ✔ |
| Xóa file có chủ đích + lùi giờ | `CLOCK_ROLLBACK` ✔ | `CLOCK_UNAVAILABLE` ✔ |
| Khôi phục file đồng hồ cũ | `CLOCK_ROLLBACK` (qua `floorOf`) ✔ | Không phát hiện (file vẫn tồn tại) ✘ |
| Mất file do lỗi ổ đĩa, giờ đúng | **Không khóa** người dùng; file được tạo lại ✔ | **Khóa** người dùng hợp lệ, phải xin cấp lại ✘ |
| Xóa cả đồng hồ + mốc phụ + dữ liệu nghiệp vụ | Chỉ còn sàn `issuedAt` (giới hạn; người dùng phải tự hủy dữ liệu của mình) | Vẫn chặn (nếu còn file giấy phép) |
| Rủi ro khóa nhầm | Thấp: chỉ khi giờ máy lùi > 120 giây so với lần ghi dữ liệu gần nhất | Cao |
| Kiểm thử | tests/tc71-phuong-an.test.js — 6 ca PA1 (dương/âm/giới hạn/CSDL hỏng) | tests/tc71-phuong-an.test.js — 3 ca PA2 (âm/cái giá/dương) |

## 3. Đề xuất duy nhất

**Chọn PA1 (mốc dự phòng), không chọn PA2.** Lý do: PA1 đóng đúng hai đường quay lui đã phát hiện (xóa file và khôi phục file cũ) mà không khóa người dùng hợp lệ khi mất file do lỗi ổ đĩa; PA2 khóa nhầm và vẫn hở đường khôi phục file cũ.

Khi chủ sở hữu phê duyệt PA1, việc còn lại (agent làm được, không cần quyền khác):
1. `src/main.js` `newClock()`: truyền `onMissing: mocDuPhong(...)` và `floorOf` với nguồn = CSDL các công ty trong `companies.json`, thư mục mốc phụ cạnh từng `license-<MST>.haklic`, `issuedAt` của giấy phép đã lưu; ghi `license-clock.mirror` mỗi lần `persist()`.
2. E2E Electron: xóa `license-clock.bin` + lùi giờ (giờ giả qua biến test chỉ chạy từ mã nguồn) → màn hình báo lỗi đồng hồ; mất file với giờ đúng → mở bình thường.
3. Chạy lại toàn bộ CI Windows, cập nhật TC-71 kèm giới hạn snapshot toàn máy.

Quyết định cần chủ sở hữu: **Duyệt PA1 / Duyệt PA2 / Giữ hiện trạng và ký chấp nhận rủi ro TC-71.**
