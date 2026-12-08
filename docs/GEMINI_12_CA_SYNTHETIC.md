# Gemini Task Runner V1 — đối chiếu 12 ca kiểm thử bắt buộc (PR #129)

Phạm vi: **synthetic, offline**. Không ca nào dưới đây gọi Gemini API thật. Job `generate` và `publish` trong
`.github/workflows/gemini-synthetic-task-runner.yml` đang `if: false` (đóng khi lỗi); `provider_gate` luôn trả
`BLOCKED_QUOTA_UNVERIFIED`. Gọi Gemini thật chỉ có ở workflow `gemini-agent.yml`/`gemini-coding-pilot.yml` trên `main`
(chạy tay, chỉ chủ sở hữu) và **chưa được kiểm chứng trong hồ sơ này**.

Chạy: `cd tools/gemini && python3 -m unittest discover -p 'test_*.py' -v` (CI: `gemini-intake-ci.yml`).

| # | Ca bắt buộc | Kiểm thử | Mức | Trạng thái |
|---|---|---|---|---|
| 1 | Nhiệm vụ hợp lệ | `test_task_audit.Tests.test_full_path`, `test_queue.test_persistence` | synthetic | PASS (synthetic) |
| 2 | Hai nhiệm vụ trùng ID | `test_quota_ledger.test_duplicate`, `test_task_audit_ledger.test_replay`, intake create-only (HTTP 422 → BLOCKED) | synthetic | PASS (synthetic) |
| 3 | Nhiệm vụ đồng thời | `test_queue.test_concurrent`; workflow `concurrency: gemini-...` | synthetic | PASS (synthetic) |
| 4 | Hết quota | `test_quota_policy` (RPM/TPM/RPD), `test_quota_ledger.test_exhausted`, `test_queue.test_quota_simulation` | synthetic | PASS (synthetic) |
| 5 | API timeout | `test_task_lifecycle.Provider.test_timeout_and_google_errors_never_retry_never_success` (timeout → AMBIGUOUS, không thử lại); `test_quota_ledger.test_timeout` (GitHub ledger) | synthetic | PASS (synthetic) |
| 6 | Google API lỗi | cùng test trên: 5xx → AMBIGUOUS, 429 → FAILED, 4xx khác → FAILED; không bao giờ GENERATED | synthetic | PASS (synthetic) |
| 7 | Runner bị hủy | `test_task_lifecycle.Cancel.*` (trước gọi → CANCELLED, sau gọi → AMBIGUOUS); `Stale.*`; `test_reap_entrypoint` (dọn ledger: chỉ tác vụ quá hạn chưa kết thúc, ghi gắn SHA bản đọc, 409 không thử lại, dry-run không ghi, sai danh tính bị từ chối, chỉ chủ sở hữu) | synthetic | PASS (synthetic): đã nối vào workflow `gemini-stale-reaper.yml` (chạy tay, mặc định dry-run); **chưa chạy trên ledger thật** |
| 8 | Gián đoạn khi ghi code | `test_publish_result.test_partial_publication_never_retries`, `test_unconfirmed_claim_never_creates_branch` | synthetic | PASS (synthetic) |
| 9 | Tạo Draft PR | `test_publish_result.test_draft`, `test_draft_confirmation_required`, `test_task_audit` DRAFT_CREATED cần `pr_number` | synthetic | PARTIAL: `publish` tắt, chưa tạo Draft PR thật |
| 10 | Không đủ quyền tạo PR | `test_publish_result.test_scope`, `test_quota_ledger.test_identity_scope_denied_without_ledger_access`, intake chỉ owner (actor_id) | synthetic | PASS (synthetic) |
| 11 | Đầu vào không an toàn | `test_publish_result.test_unsafe`, `test_queue.test_invalid`, `test_task_lifecycle` lý do hủy không hợp lệ | synthetic | PASS (synthetic) |
| 12 | Khởi chạy lại sau gián đoạn | `test_quota_ledger.test_uncertain_reservation_not_retried`, `test_task_lifecycle` trạng thái kết thúc không mở lại | synthetic | PASS (synthetic) |

## Chính sách thử lại / backoff

Runner V1 **không thử lại** bất kỳ lời gọi nào sau timeout, lỗi mạng, 5xx hay xung đột ghi ledger: lời gọi có thể đã
tính phí hoặc đã sinh kết quả, nên được ghi AMBIGUOUS và cần người xem. 429 ghi FAILED (hết quota). Đây là lựa chọn đóng-khi-lỗi;
retry có backoff (như `gemini-coding-pilot.yml` trên main) chưa áp dụng cho runner này và cần chủ sở hữu quyết định.

## Còn thiếu để chuyển sang gọi Gemini thật

- Xác minh quota/billing Google (provider gate) và tài khoản Google QA.
- Chạy `gemini-stale-reaper.yml` trên ledger thật (chủ sở hữu, sau khi có nhiệm vụ thật); nối `provider_outcome` vào job `generate`.
- Bật `generate`/`publish` sau KCS độc lập và phê duyệt của chủ sở hữu.
