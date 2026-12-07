# Gói nghiệm thu thật FSC 3.9.1 (Windows QA, Google OAuth, phần cứng)

Gói này gom MỌI điều kiện bên ngoài còn thiếu thành một nơi duy nhất. Không dùng giả lập, giấy phép hay khóa thử thay bằng chứng production. Không bật HAKR1/HAKRA1 production, không đổi Product ID hay giao thức cấp phép. Không đưa mã `HAK4.`/`HAKA4.`/`HAKR1.`/`HAKRA1.`, file `.haksetup`, token hay client secret vào repo, issue hoặc log.

Trạng thái: **chưa chạy** (thiếu điều kiện do chủ sở hữu cấp). Mỗi phần có script/tài liệu sẵn; khi có môi trường thì chạy, không viết lại test.

| # | Ca | Điều kiện cần từ chủ sở hữu | Công cụ sẵn | Hàng ma trận liên quan | Kết quả cần ghi |
|---|---|---|---|---|---|
| 1 | Nâng cấp 3.9.0 (đã kích hoạt thật) → 3.9.1 trên Windows | Máy/VM Windows QA cách ly có snapshot; giấy phép QA do chủ sở hữu cấp riêng cho máy QA (không dùng của khách hàng); EXE 3.9.1 ứng viên (SHA-256 ở báo cáo CI cuối) | `scripts/qa-windows-upgrade-390-391.js`, `docs/QA_NANG_CAP_390_391.md` | RC-59, TC-30, TC-66, LC-14, LC-16 | Băm SQLite, số bản ghi, tài khoản, giấy phép, databaseId trước/sau; journal; rollback |
| 2 | Google thật (OAuth) | OAuth client ID/secret và tài khoản QA cấp qua kênh riêng, nạp bằng biến môi trường | `scripts/qa-google-real.js`, `docs/QA_GOOGLE_THAT.md` (tiêu chí G1–G6: đăng nhập, xuất Sheets, đăng xuất, đổi công ty, thu hồi quyền) | TC-25, FSC-02 và các hàng Google | `qa-google-report.json` (đã che token/secret) |
| 3 | Phần cứng/độ bền | Ổ đĩa vật lý hoặc VM có thể làm đầy đĩa, ngắt nguồn, rút ổ; máy Windows thật | Kịch bản thủ công theo `docs/QA_NANG_CAP_390_391.md` (mục rollback) + journal/backup đã có test mô phỏng | TC-19 (hết dung lượng thật), mất điện, ngắt ổ | Kết quả khôi phục từ journal; dữ liệu không hỏng |
| 4 | Bộ cài đã ký | Chứng chỉ ký mã (chủ sở hữu) | Ngoài phạm vi repo | Hàng ký số/SmartScreen | Chữ ký hợp lệ trên EXE |
| 5 | Issuer production | License Center/vault production (chủ sở hữu) | Ngoài phạm vi repo | Hàng LC phụ thuộc issuer production | Giấy phép cấp từ issuer thật được app chấp nhận |
| 6 | Attestation nguồn gốc bộ cài | Quyết định dùng `actions/attest-build-provenance` (hoặc tương đương) và SHA commit ghim của action; quyền `id-token`/`attestations: write` cho job phát hành | `build-windows.yml` hiện chỉ có `BUILD_INFO.json` + `SHA256SUMS.txt` (không có attestation) | Hàng phát hành / chuỗi cung ứng | Attestation khớp SHA-256 EXE ứng viên |
| 7 | Gemini gọi API thật (PR #129) | Quota/billing Google được xác minh, tài khoản Google QA, quyết định chính sách thử lại (V1 hiện không thử lại); KCS + phê duyệt trước khi bật `generate`/`publish` | `docs/GEMINI_12_CA_SYNTHETIC.md` (12 ca synthetic), workflow `gemini-agent.yml` (chạy tay, chỉ chủ sở hữu) | GM-03/04/05/06 | Run ID, Task ID, model, số lần gọi, Draft PR tạo thật |
| 8 | KCS độc lập lần 2 | Người ký KCS có thẩm quyền | `HAK_KCS_INDEPENDENT_REPORT_2026-12-06.md`, ma trận, `HAK_PROGRESS.md` | Toàn bộ 210 hàng | Biên bản KCS trên SHA/EXE cuối |
| 9 | Phê duyệt | Duyệt dung sai `issuedAt` 120 s; duyệt merge PR #123/#129; duyệt tag/phát hành | — | TC-10 (xóa admin cuối), dung sai cấp phép | Quyết định ghi trong PR |

Quy tắc chạy: dùng hồ sơ QA cách ly (`HAKQN_USERDATA` riêng); chỉ chụp khi app đã đóng hẳn; ghi SHA-256 EXE và Run ID CI của ứng viên; kết quả chỉ ghi vào ma trận khi có log thật. Không xin mã HAKA4 lặp lại: đã xác định môi trường Linux của agent không kích hoạt được (`safeStorage` không khả dụng), nên các ca 1–3 phải chạy trên Windows QA.
