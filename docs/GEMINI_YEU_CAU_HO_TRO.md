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
- `provider_gate` dùng công tắc hai khóa `tools/gemini/live_switch.py`: chỉ đọc Repository variables do chủ sở hữu đặt; chưa đặt → `provider_authorized=false` (hiện trạng).

## Yêu cầu

| Mục | Nội dung |
|---|---|
| Quyền cần cấp | (1) Duyệt merge PR #129 vào `main`. (2) Duyệt bật `generate` + `publish` cho đúng một lượt thử (một commit đổi `if: false` → điều kiện chủ sở hữu, rồi đổi lại). (3) Xác nhận hạn mức Google của khóa `HAP_APP_FSC_KEY` hiện có (không cần khóa mới, không cần quyền GitHub mới: run 47978014951 đã chứng minh Actions tạo được Draft PR). |
| Model/API | `models/gemini-3.5-flash-lite`, `generateContent` (Generative Language API v1beta); không tự chuyển model khác |
| Hạn mức tối đa | 1 nhiệm vụ (`GM-05-add`), tối đa 1 lời gọi `generateContent` + tối đa 2 lần thử lại chỉ khi 429 theo phút (`retry_decision`); `maxOutputTokens` 1024 (cứng trong `tools/gemini/generate_entrypoint.py`); trần số lần gọi do biến `GEMINI_MAX_RUN_CALLS` (1..3); `temperature` 0 |
| Giới hạn chi phí | Một lời gọi flash-lite ~vài trăm token; `concurrency` một lượt; `timeout-minutes` job generate 9 (3 lần × 90 giây + chờ 65/130 giây); ledger quota chặn lượt thứ hai; không vòng lặp, không chạy theo lịch. Không cần bật billing không giới hạn: nếu khóa chỉ có hạn mức miễn phí thì dùng hạn mức đó |
| Bảo vệ secret | Khóa chỉ trong GitHub Secret, chỉ job `generate` đọc qua `env`; không in, không ghi vào Issue/PR/log/artifact; job khác không nhận secret; nhánh kết quả chỉ chứa mã canonical đã kiểm AST |
| Kết quả mong đợi | Một lượt runner: Issue #121 `/gemini run GM-05-add <TASK_ID>` → ledger QUEUED→RESERVED→API_ATTEMPTED→GENERATED→VALIDATED→PUBLISHING→DRAFT_CREATED; Draft PR `gemini-results/<TASK_ID>` vào `main`, không merge; ghi Run ID, Task ID, SHA, model |
| Thu hồi sau thử | Đổi `generate`/`publish` về `if: false`; đóng Draft PR, xóa nhánh `gemini-results/<TASK_ID>`; tùy chủ sở hữu: xoay khóa `HAP_APP_FSC_KEY` |

Agent sẽ chuẩn bị commit bật/tắt và chạy, đọc, ghi bằng chứng ngay khi có phê duyệt; không tự merge.

## Công tắc bật/tắt an toàn (đợt 12, đã có mã + 11 test offline `tools/gemini/test_generate_entrypoint.py`)

Bật một lượt (chủ sở hữu, sau khi PR #129 được duyệt merge):
1. Settings → Secrets and variables → Actions → **Variables**: `GEMINI_LIVE=on`, `GEMINI_QUOTA_VERIFIED_UNTIL=<ngày xác nhận hạn mức còn hiệu lực, YYYY-MM-DD, tối đa 7 ngày tới>`, `GEMINI_MAX_RUN_CALLS=3`.
2. Duyệt một commit đổi `generate` và `publish` từ `if: false` sang `if: needs.provider_gate.outputs.provider_authorized == 'true'` (agent chuẩn bị, không tự merge).
3. Issue #121: `/gemini run GM-05-add <TASK_ID>` hoặc `workflow_dispatch` task `GM-05-add`.

Bảo đảm có kiểm thử: model ghim `models/gemini-3.5-flash-lite` (model khác → từ chối, không tự chuyển); prompt theo danh sách task; ≤ 3 lần gọi; chỉ thử lại khi 429 theo phút (65 s, 130 s); 429 theo ngày / quota 0 / 4xx / 5xx / timeout / mạng → không thử lại; đầu ra > 4096 byte → từ chối; khóa không xuất hiện trong thông báo lỗi, stdout hay GITHUB_OUTPUT; `secrets.HAP_APP_FSC_KEY` chỉ xuất hiện một lần, trong job `generate` (CI `gemini-intake-ci` khẳng định).

Tắt: đặt `GEMINI_LIVE=off` (hoặc xóa biến) — `provider_gate` trả `false` ngay lượt kế tiếp; đổi `generate`/`publish` về `if: false`; đóng Draft PR, xóa nhánh `gemini-results/<TASK_ID>`.
