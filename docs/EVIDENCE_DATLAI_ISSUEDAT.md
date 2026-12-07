# Bằng chứng: lệch `issuedAt` giữa máy cấp phép và app (đặt lại mật khẩu / kích hoạt)

Phạm vi: lỗi "Giấy phép đã hết hạn hoặc chưa có hiệu lực" (`EXPIRED`) với giấy phép VỪA cấp khi đồng hồ máy cấp phép (HTML `HAK-CapPhep*.html`) đi trước đồng hồ máy người dùng. Base `d5f7233` (mã sản phẩm `0dc2017`). Bản ghi này KHÔNG sửa `HAK_ACCEPTANCE_MATRIX.md`, `HAK_PROGRESS.md`, `HAK_CONFORMANCE_REPORT.md`; đề xuất cập nhật ở mục 6.

## 1. Nguyên nhân gốc

- HTML cấp phép ghi `issuedAt = Math.floor(Date.now() / 1000)` theo đồng hồ của TRÌNH DUYỆT máy cấp phép (`tests/fixtures/hak-capphep/HAK-CapPhep.html:527`), không lùi.
- `src/capphep.js` `moFile` (một hàm dùng chung cho mọi đường) từ chối `setup.issuedAt > now` với `now` = giờ của app, KHÔNG có dung sai (dòng 98 trước sửa). Chỉ cần máy cấp phép đi trước dù 1 giây là file vừa cấp bị từ chối `EXPIRED` ("đã hết hạn hoặc chưa có hiệu lực"), kể cả khi mọi thứ khác đúng.
- Trong e2e, Chromium (HTML) và Electron là hai tiến trình trên cùng máy: khi bấm xác minh ngay sau khi cấp (dưới 1 giây) và hai bộ đếm thời gian của hai tiến trình lệch nhau dưới 1 giây (làm tròn xuống theo giây), `issuedAt` của file có thể bằng giờ-giây-sau của app. Đó là cơ chế của flake `e2e-datlai-mat-khau` dòng 140 (run 47739938598, 46895219227). Commit `1e4abda` chỉ làm harness chờ đồng hồ app tới `issuedAt`: che lỗi trong test, không giúp người dùng thật có hai máy lệch giờ vài giây tới vài phút.
- Với người dùng thật: máy cấp phép (HAK) và máy khách là hai máy khác nhau; chỉ lệch +1 s là đủ để từ chối. Đồng hồ máy khách thường lệch NTP vài giây tới hàng chục giây.
- Thực nghiệm (trước sửa, `tests/capphep-lech-gio.test.js` trên mã chưa sửa, lưu ở mục 5): mọi `issuedAt = giờ app + d` với `d >= 1` bị từ chối ở cả 4 đường; `d <= 0` được nhận. Đo Chromium–Node trên Linux (300 mẫu liên tiếp): chênh 0 s hoặc +1 s (Chromium đi trước 1 lần), tức đồng hồ cùng nguồn, chỉ khác biên giây; trên Windows chưa đo được ở đây (giả thuyết, chưa kiểm chứng: hai tiến trình đọc đồng hồ với độ phân giải khác nhau nên biên giây dễ lệch hơn; cần số liệu từ Windows CI).

## 2. Bảng dung sai theo đường (TRƯỚC và SAU sửa)

| Đường | Mã | Kiểm `issuedAt` | Trước | Sau | Kiểm `expiresAt` | Đồng hồ (`now`) |
|---|---|---|---|---|---|---|
| Kích hoạt (`GiayPhep.nhan`) | `giayphep.js:133` -> `CP.moFile` | `issuedAt > now + SKEW` | không dung sai (`> now`) | +120 s | `expiresAt <= now` từ chối, không nới | `trustedNow(true)` = `max(license-clock.high, wall)` |
| Đặt lại mật khẩu (`xacMinhDatLai`) | `giayphep.js:167` -> `CP.moFile` | như trên | không dung sai | +120 s | như trên | như trên |
| Nạp giấy phép đã lưu lúc khởi động (`kiemTra`) | `giayphep.js:96` -> `CP.moFile` | như trên | không dung sai (nhưng `now` = mốc đồng hồ đã lưu >= giờ lúc kích hoạt nên thực tế đạt) | +120 s (nhất quán với kích hoạt) | như trên | như trên |
| Kiểm hạn mỗi lần quyết định (`valid`) | `giayphep.js:56` | không xét `issuedAt` | không áp dụng | không đổi | `floor(now/1000) >= expiresAt` -> `EXPIRED` | `trustedNow()` |
| Đồng hồ giấy phép (`LicenseClock.check`) | `license-clock.js:34` | không xét `issuedAt` | rollback: `wall + 120 s < high` -> `CLOCK_ROLLBACK` | KHÔNG đổi | không áp dụng | mốc cao nhất đã lưu, không lùi |
| Khôi phục HAKR1 (`hakr1.js`) | `CLOCK_SKEW_SEC = 60`, đối xứng | `issuedAt` trong `[createdAt-60, now+60]` | đã có dung sai 60 s | KHÔNG đổi (giao thức khác) | `now >= expiresAt + 60` | `trustedNowSec` |

Tức là: đường HAK4/HAKA4 (kích hoạt, đặt lại mật khẩu, nạp lại lúc khởi động) KHÔNG có dung sai nào ở phía `issuedAt`; chỉ HAKR1 có (60 s) và `license-clock` có 120 s cho đồng hồ lùi.

## 3. Phương án chọn và lý do

Chọn (b): dung sai hữu hạn, chỉ cho `issuedAt` trong tương lai, ở verifier (`src/capphep.js`, hằng số `ISSUED_AT_FUTURE_SKEW_SEC = 120`). Đây LÀ thay đổi mã sản phẩm (src), một dòng điều kiện và một hằng số có tên.

Vì sao không chọn (a) (HTML ghi `issuedAt` lùi vài giây):
- HTML quản trị là bản sao chỉ đọc do HAK giữ (`tests/fixtures/hak-capphep/NGUON.md`, "KHÔNG sửa"); sửa nó là đổi công cụ cấp phép phân phối ngoài repo, không kiểm chứng được từ đây.
- Chỉ có tác dụng với file cấp BỞI bản HTML mới; mọi file đã cấp / HTML cũ vẫn lỗi.
- Lùi cố định K giây chỉ bù nếu máy cấp phép đi trước dưới K giây; vẫn cần dung sai ở verifier cho độ lệch lớn hơn. (a) và (b) có thể đi cùng nhau, nhưng (b) đủ và tự đứng được.

Vì sao (b) an toàn:
- Không nới hạn dùng: điều kiện `expiresAt <= now` và `expiresAt <= issuedAt` giữ nguyên; giấy phép KHÔNG sống thêm giây nào. Test: hết hạn đúng giây, hạn ngắn nhất hợp lệ, cùng file mở được khi `now` = hạn - 1 và bị từ chối khi `now` = hạn.
- Không nới theo hướng ngược: `issuedAt` cũ (âm) vốn luôn được nhận, không đổi.
- Không cho phát lại: `issuedAt` không phải thứ chống phát lại; chống phát lại là mã yêu cầu của phiên (nonce + khóa X25519 riêng của phiên), chữ ký Ed25519 trên body, ràng buộc mã máy/mã sản phẩm, và phiên đặt lại dùng một lần. Cả bốn không đổi (test phát lại cho phiên/máy/sản phẩm khác và dùng lại sau khi nhận).
- Không làm yếu chống đồng hồ lùi: `LicenseClock` không đổi; `now` của mọi đường vẫn là `max(wall, high)`; lùi >120 s vẫn `CLOCK_ROLLBACK` ở cả `valid`, `kiemTra`, `nhan`, `xacMinhDatLai`.
- Giới hạn hữu hạn 120 s, bằng dung sai đồng hồ lùi của `license-clock` (một con số dung sai thống nhất, không thêm chính sách mới) và gấp đôi `CLOCK_SKEW_SEC` của HAKR1 (60 s) vì máy cấp phép/khách của HAK4 không có bước hiệu chỉnh nào khác. Test cố định: +120 nhận, +121 từ chối.
- Mất mát tối đa: một file hợp lệ được nhận sớm tối đa 120 s so với `issuedAt` của nó; không có hệ quả chính sách vì `issuedAt` không dùng để tính hạn.
- Không đổi định dạng file, mã yêu cầu, chữ ký, Product ID, khóa, HAKR1/HAKRA1 (vẫn tắt).

Rủi ro còn lại cần chủ sản phẩm duyệt: giá trị 120 s là lựa chọn kỹ thuật (đã nêu trong yêu cầu "<= 120 s"). Nếu chính sách muốn 60 s (như HAKR1) chỉ đổi một hằng số và hằng `SKEW` trong test.

## 4. Thay đổi mã (diff)

- `src/capphep.js` (MÃ SẢN PHẨM): thêm `ISSUED_AT_FUTURE_SKEW_SEC = 120` (kèm chú thích), điều kiện `setup.issuedAt > now + ISSUED_AT_FUTURE_SKEW_SEC`, xuất hằng số trong `api`. Không file src nào khác đổi.
- `tests/capphep-lech-gio.test.js` (mới, 16 test): xem mục 5.
- `tests/helpers/hak-html-issuer.js`: `capPhep(wire, {lechGio})` giả lập đồng hồ máy cấp phép lệch (chỉ `Date.now()` của TRANG HTML trong lúc bấm cấp; không sửa HTML).
- `scripts/e2e-datlai-mat-khau.js`: bỏ `choDongHoApp` (chờ đồng hồ che lỗi, nay thừa); giữ nguyên `xacMinhRoiChoForm` (chờ KẾT QUẢ + nêu lỗi nguyên văn); thêm ca +300 s (từ chối, không dùng hết yêu cầu) và +100 s (nhận ngay) bằng HTML thật, và ca +300 s / +100 s bằng bộ phát hành thử. Không nới assertion nào.
- `scripts/e2e-capphep.js`, `scripts/e2e-capphep-html.js`: thêm ca +300 s bị từ chối "chưa có hiệu lực"; kích hoạt thành công dùng `issuedAt` +30 s (bộ thử) và +100 s (HTML) không chờ đồng hồ. (`e2e-capphep` mở lại app khi `issuedAt` còn ở tương lai: kiểm luôn đường nạp lúc khởi động.)

## 5. Kiểm thử

`tests/capphep-lech-gio.test.js` (đơn vị, đồng hồ giả, khóa thử):

| Nhóm | Ca |
|---|---|
| dương trong ngưỡng | moFile +0/+1/+5/+60/+120 nhận; kích hoạt, đặt lại mật khẩu, khởi động lại với +1/+100/+120 nhận |
| dương vượt ngưỡng | +121/+300/+3600/+1 ngày: `EXPIRED`; kích hoạt/đặt lại: không ghi gì, không dùng hết yêu cầu, thử lại file đúng giờ được |
| âm (issuedAt cũ) | -1/-5/-1 giờ/-30 ngày nhận ở moFile, kích hoạt, đặt lại |
| expiresAt | đã qua, vừa qua 1 s, bằng giờ app, còn 1 s; hạn ngắn nhất hợp lệ; `issuedAt` trong ngưỡng nhưng hết hạn vẫn từ chối; `expiresAt <= issuedAt`; hết hạn sát ngưỡng khi khởi động lại (T+599 còn, T+600 hết); dung sai không kéo dài hạn |
| từ chối giữ nguyên (file trong ngưỡng) | sai chữ ký (khóa lạ, chữ ký sửa, body sửa, sửa `expiresAt` không ký lại), sai định dạng, ciphertext bị sửa; phát lại cho phiên/máy/sản phẩm khác; phản hồi cũ cho yêu cầu mới; dùng lại sau khi nhận; đặt lại dùng một lần; file của phiên kích hoạt dùng để đặt lại; file lưu bị sửa/khác máy/khác khóa/khác sản phẩm khi khởi động |
| license-clock | lùi đúng 120 s còn trong dung sai; lùi 121 s: `CLOCK_ROLLBACK` ở `valid`, `kiemTra`, `nhan`, `xacMinhDatLai`; lùi giờ để kéo dài giấy phép đã hết hạn không có tác dụng |

Trước sửa (cùng file test trên mã chưa sửa): 11/16 FAIL (mọi ca dương, +1 tới +120), 5/16 PASS (âm, license-clock, kiểu dữ liệu). Sau sửa: 16/16 PASS.

## 6. Kết quả chạy và đề xuất ma trận

Môi trường: Linux (4 nhân), Electron của repo, `xvfb-run`, KHÔNG phải Windows. Tải CPU nền: 4 vòng lặp bận trong suốt lúc chạy, cộng thêm tiến trình e2e khác của máy dùng chung.
- Lặp 20 lần x 3 kịch bản: `e2e-datlai-mat-khau` 20/20 exit 0 (38 ĐẠT, 0 LỖI mỗi lần), `e2e-capphep` 20/20 (58 ĐẠT), `e2e-capphep-html` 20/20 (17 ĐẠT); tổng 60/60 exit 0, 0 LỖI, 0 BỎ QUA (trình duyệt luôn khởi động được). Không còn bước chờ đồng hồ che lỗi.
- `env -u NODE_OPTIONS npm test` đầy đủ: 1286 test, 1284 pass, 0 fail, 2 skip (bộ test mới `tests/capphep-lech-gio.test.js` 16/16).
- Chưa kiểm chứng: Windows CI (do chủ dự án chạy). Linux chưa tái hiện được flake gốc nên "không tái diễn" ở đây dựa vào (1) test đơn vị xác định cho mọi độ lệch, (2) e2e HTML thật với lệch cưỡng bức +100/+300 s, (3) lặp 60/60; bằng chứng quyết định là lần Windows CI sau.

Đề xuất cập nhật (KHÔNG áp dụng trong lượt này):
- TC-49 (Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ): cột Giới hạn bỏ ghi chú "flaky ở dòng 140"; thêm tham chiếu `tests/capphep-lech-gio.test.js` (đường `xacMinhDatLai`) và `scripts/e2e-datlai-mat-khau.js :: HTML cấp trên máy đồng hồ đi trước 300 s ... / 100 s` sau khi Windows CI xanh. Trạng thái giữ PARTIAL (vẫn khóa QA, HAKR1 production tắt).
- TC-05 / TC-71 (đồng hồ): thêm tham chiếu ca "lùi 121 s chặn mọi đường kể cả file có `issuedAt` hợp lệ" và "lùi giờ không kéo dài giấy phép hết hạn"; giữ giới hạn đã nêu (chưa có ca xóa file đồng hồ ở khởi động thường).
- TC-47 (hết hạn giữa phiên): thêm "dung sai issuedAt không kéo dài hạn" (`khởi động lại: hết hạn thì khóa đúng sát hạn`).
- Hàng LC/RC (nếu có) liên quan `HAKA4`/`EXPIRED`: ghi dung sai `ISSUED_AT_FUTURE_SKEW_SEC = 120` là chính sách HAK4/HAKA4, khác `CLOCK_SKEW_SEC = 60` của HAKR1.
- Ghi vào danh mục thay đổi mã sản phẩm: `src/capphep.js` đổi so với `0dc2017`; ma trận/Conformance hiện gắn mã sản phẩm `0dc2017` nên các hàng bằng chứng cũ không còn khớp mã cho tới khi chạy lại CI trên SHA mới.
