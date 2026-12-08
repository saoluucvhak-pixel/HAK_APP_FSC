# Yêu cầu hỗ trợ duy nhất — chạy chuỗi Gemini thật (Issue → Gemini → patch → kiểm thử → Draft PR)

## Đã có bằng chứng (không cần làm lại)

| Giai đoạn | Bằng chứng | Mức |
|---|---|---|
| 1. Nhận nhiệm vụ (Issue/workflow), Task ID, chống trùng, hàng đợi | `test_queue`, `test_task_audit*`, `test_quota_ledger` (CI `gemini-intake-ci.yml`) | synthetic |
| 2. Gọi Gemini API thật | `gemini-agent.yml` run 47496548507 (main `9a830d7b`): xác thực + liệt kê model PASS; `gemini-coding-pilot.yml` run 47487630520: model `models/gemini-3.5-flash-lite` | **thật** (05/12/2026) |
| 3. Gemini sinh patch, qua kiểm thử | run 47487630520: "Gemini generated patch and synthetic regression PASS" (AST allowlist + hồi quy) | **thật** |
| 4. Tạo Draft PR | job `draft-pr-e2e` run 47978014951: Draft PR #132 do `github-actions[bot]` tạo bằng mã `publish()` của runner, xác minh, chống trùng (422), đã đóng + xóa nhánh | **GitHub thật**, payload synthetic |

Chưa có: bốn giai đoạn trong **cùng một lượt chạy** của runner `gemini-synthetic-task-runner.yml`.

## Vì sao agent không tự làm được

- `issue_comment` chỉ chạy workflow trên nhánh mặc định; runner kiểm `GITHUB_REF == refs/heads/main` → cần PR #129 được merge (quyết định của chủ sở hữu).
- Job `generate` và `publish` đang `if: false` theo chính sách (bật cần KCS + chủ sở hữu duyệt).
- `provider_gate` luôn `BLOCKED_QUOTA_UNVERIFIED` cho tới khi hạn mức được xác minh.

## Yêu cầu

| Mục | Nội dung |
|---|---|
| Quyền cần cấp | (1) Duyệt merge PR #129 vào `main`. (2) Duyệt bật `generate` + `publish` cho đúng một lượt thử (một commit đổi `if: false` → điều kiện chủ sở hữu, rồi đổi lại). (3) Xác nhận hạn mức Google của khóa `HAP_APP_FSC_KEY` hiện có (không cần khóa mới, không cần quyền GitHub mới: run 47978014951 đã chứng minh Actions tạo được Draft PR). |
| Model/API | `models/gemini-3.5-flash-lite`, `generateContent` (Generative Language API v1beta); không tự chuyển model khác |
| Hạn mức tối đa | 1 nhiệm vụ (`GM-05-add`), tối đa 1 lời gọi `generateContent` + tối đa 2 lần thử lại chỉ khi 429 theo phút (`retry_decision`); `maxOutputTokens` 2048; `temperature` 0 |
| Giới hạn chi phí | Một lời gọi flash-lite ~vài trăm token; `concurrency` một lượt; `timeout-minutes` mỗi job ≤ 10; ledger quota chặn lượt thứ hai; không vòng lặp, không chạy theo lịch. Không cần bật billing không giới hạn: nếu khóa chỉ có hạn mức miễn phí thì dùng hạn mức đó |
| Bảo vệ secret | Khóa chỉ trong GitHub Secret, chỉ job `generate` đọc qua `env`; không in, không ghi vào Issue/PR/log/artifact; job khác không nhận secret; nhánh kết quả chỉ chứa mã canonical đã kiểm AST |
| Kết quả mong đợi | Một lượt runner: Issue #121 `/gemini run GM-05-add <TASK_ID>` → ledger QUEUED→RESERVED→API_ATTEMPTED→GENERATED→VALIDATED→PUBLISHING→DRAFT_CREATED; Draft PR `gemini-results/<TASK_ID>` vào `main`, không merge; ghi Run ID, Task ID, SHA, model |
| Thu hồi sau thử | Đổi `generate`/`publish` về `if: false`; đóng Draft PR, xóa nhánh `gemini-results/<TASK_ID>`; tùy chủ sở hữu: xoay khóa `HAP_APP_FSC_KEY` |

Agent sẽ chuẩn bị commit bật/tắt và chạy, đọc, ghi bằng chứng ngay khi có phê duyệt; không tự merge.
