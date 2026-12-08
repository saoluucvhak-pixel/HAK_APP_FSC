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
| 9 | Tạo Draft PR | `test_publish_result.*`, `test_draft_pr_e2e` (offline); **job CI `draft-pr-e2e`**: `publish()` + `GitHubTransport` của runner tạo nhánh `gemini-results/E2E-<run>-<attempt>` và Draft PR THẬT vào `main` với payload synthetic, xác minh draft/nhánh/SHA/base/đúng 1 tệp, thử phát hành trùng Task ID phải bị từ chối, rồi đóng PR + xóa nhánh | GitHub thật, không Gemini | **PASS (GitHub thật, payload synthetic)**: run 47978014951 / job 147180235237 tại `047a9b1` |
| 10 | Không đủ quyền tạo PR | `test_publish_result.test_scope`, `test_quota_ledger.test_identity_scope_denied_without_ledger_access`, intake chỉ owner (actor_id) | synthetic | PASS (synthetic) |
| 11 | Đầu vào không an toàn | `test_publish_result.test_unsafe`, `test_queue.test_invalid`, `test_task_lifecycle` lý do hủy không hợp lệ | synthetic | PASS (synthetic) |
| 12 | Khởi chạy lại sau gián đoạn | `test_quota_ledger.test_uncertain_reservation_not_retried`, `test_task_lifecycle` trạng thái kết thúc không mở lại | synthetic | PASS (synthetic) |

## Chính sách thử lại / backoff

`task_lifecycle.retry_decision` (test `Retry.*`): chỉ thử lại HTTP 429 do hạn mức **theo phút** (yêu cầu bị từ chối trước khi sinh,
không thể tính phí hai lần), tối đa 2 lần, backoff 65 s → 130 s, trần 300 s. Không thử lại: 429 hạn mức ngày hoặc hạn mức 0,
4xx khác, 5xx, timeout, lỗi mạng (có thể đã tính phí/đã sinh kết quả → AMBIGUOUS, cần người xem), xung đột ghi ledger.

## Còn thiếu để chuyển sang gọi Gemini thật

- Xác minh quota/billing Google (provider gate) và tài khoản Google QA.
- Chạy `gemini-stale-reaper.yml` trên ledger thật (chủ sở hữu, sau khi có nhiệm vụ thật); nối `provider_outcome` vào job `generate`.
- Bật `generate`/`publish` sau KCS độc lập và phê duyệt của chủ sở hữu.

## Ca 9 — bằng chứng Draft PR thật (run 47978014951, job 147180235237, commit `047a9b1`)

`DRAFT_PR_E2E PASS pr=132 task_id=E2E-47978014951-1 head_sha=a1877ccd9da341f85f784c7053d58aa67fc68b37`
- Draft PR #132 do `github-actions[bot]` tạo bằng `GITHUB_TOKEN` (quyền job: `contents: write`, `pull-requests: write`): `draft=true`, base `main` (`9a830d7b`), nhánh `gemini-results/E2E-47978014951-1`, head SHA khớp nhánh, đúng 1 tệp `tools/gemini/results/E2E-47978014951-1.py`.
- Phát hành lại cùng Task ID bị từ chối (HTTP 422, nhánh create-only) → không chạy trùng.
- Dọn: PR đã đóng (`merged=false`), nhánh đã xóa (GET ref → 404). Không merge, không gọi Gemini, không đọc secret Gemini.
- Kết luận: repo cho phép GitHub Actions tạo PR; không cần cấp thêm quyền GitHub cho bước Draft PR.

Còn lại để có chuỗi **Issue → Gemini → patch → kiểm thử → Draft PR** thật: job `generate`/`publish` của runner chỉ chạy trên `main` và đang `if: false`; cần quota Gemini và phê duyệt (`docs/GOI_NGHIEM_THU_THAT.md` mục 7 trên PR #123).
