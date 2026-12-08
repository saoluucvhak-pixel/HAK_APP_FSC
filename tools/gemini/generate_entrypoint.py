"""Gọi Gemini cho MỘT nhiệm vụ synthetic đã được duyệt (GM-05-add / GM-05-clamp).

Ràng buộc cứng (không cấu hình được từ Issue/PR/input):
- model ghim: ALLOWED_MODELS; không tự chuyển model dự phòng;
- prompt lấy từ PROMPTS theo task, không nhận văn bản người dùng;
- tối đa 1 + task_lifecycle.MAX_RETRIES lần gọi; chỉ retry khi 429 do quota THEO PHÚT (retry_decision);
- maxOutputTokens <= MAX_OUTPUT_TOKENS, timeout mỗi lần gọi TIMEOUT_S; đầu ra > 4096 byte bị từ chối;
- khóa API chỉ đọc từ biến môi trường GEMINI_API_KEY và KHÔNG BAO GIỜ được in/ghi ra (kể cả trong thông báo lỗi).
Ghi GITHUB_OUTPUT: code (base64), model, api_calls."""
import base64, json, os, sys, time, urllib.error, urllib.request
import task_lifecycle

ALLOWED_MODELS = ("models/gemini-3.5-flash-lite",)
PROMPTS = {
    "GM-05-add": "Return only Python source: def add(a, b): return a + b",
    "GM-05-clamp": "Return only Python source: def clamp(x): return min(10, max(0, x))",
}
MAX_OUTPUT_TOKENS = 1024
TIMEOUT_S = 90
MAX_CALLS = 1 + task_lifecycle.MAX_RETRIES
ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/{model}:generateContent"


def _scrub(text, key):
    text = str(text)
    return text.replace(key, "***") if key else text


def _outcome_from_http_error(exc):
    quota_ids, quota_value = [], None
    try:
        body = json.loads(exc.read() or b"{}")
        for d in body.get("error", {}).get("details", []):
            for v in d.get("violations", []) or []:
                if v.get("quotaId"):
                    quota_ids.append(v["quotaId"])
                if "quotaValue" in v:
                    try:
                        quota_value = int(v["quotaValue"])
                    except (TypeError, ValueError):
                        pass
    except Exception:
        pass
    return {"kind": "http", "http_status": exc.code, "quota_ids": quota_ids, "quota_value": quota_value}


def _default_call(model, prompt, key):
    req = urllib.request.Request(
        ENDPOINT.format(model=model),
        data=json.dumps({"contents": [{"parts": [{"text": prompt}]}],
                         "generationConfig": {"temperature": 0, "maxOutputTokens": MAX_OUTPUT_TOKENS}}).encode(),
        headers={"x-goog-api-key": key, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=TIMEOUT_S) as response:
        return json.load(response)


def generate(task, model, key, call=_default_call, sleep=time.sleep, max_calls=MAX_CALLS):
    """Trả (code: str, api_calls: int). Ném SystemExit với thông báo đã che khóa khi thất bại."""
    if task not in PROMPTS:
        raise SystemExit("DENIED: task not allowlisted")
    if model not in ALLOWED_MODELS:
        raise SystemExit("DENIED: model not allowlisted (no automatic fallback)")
    if not key:
        raise SystemExit("DENIED: missing provider credential")
    if type(max_calls) is not int or not 1 <= max_calls <= MAX_CALLS:
        raise SystemExit("DENIED: invalid call budget")
    calls, retries = 0, 0
    while True:
        if calls >= max_calls:
            raise SystemExit("FAILED: call budget exhausted")
        calls += 1
        try:
            result = call(model, PROMPTS[task], key)
        except urllib.error.HTTPError as exc:
            outcome = _outcome_from_http_error(exc)
            wait = task_lifecycle.retry_decision(outcome, retries)
            if wait is None:
                raise SystemExit(_scrub("FAILED: Gemini HTTP %s after %d call(s); not retried" % (exc.code, calls), key))
            retries += 1
            sleep(wait)
            continue
        except (TimeoutError, urllib.error.URLError, OSError) as exc:
            raise SystemExit(_scrub("AMBIGUOUS: %s after %d call(s); not retried" % (type(exc).__name__, calls), key))
        try:
            parts = result["candidates"][0]["content"]["parts"]
            code = "".join(p.get("text", "") for p in parts if not p.get("thought"))
        except (KeyError, IndexError, TypeError):
            raise SystemExit("FAILED: malformed provider response")
        if len(code.encode("utf-8")) > 4096:
            raise SystemExit("FAILED: output too large")
        return code, calls


def main():
    e = os.environ
    if e.get("LOCAL_RESERVED") != "true":
        raise SystemExit("DENIED: missing local reservation")
    key = e.get("GEMINI_API_KEY", "")
    budget = e.get("GEMINI_MAX_RUN_CALLS", "1")
    code, calls = generate(e.get("TASK", ""), e.get("GEMINI_MODEL", ALLOWED_MODELS[0]), key,
                           call=_default_call, max_calls=int(budget) if budget.isdigit() else -1)
    with open(e["GITHUB_OUTPUT"], "a") as out:
        out.write("code=" + base64.b64encode(code.encode()).decode() + "\n")
        out.write("model=" + e.get("GEMINI_MODEL", ALLOWED_MODELS[0]) + "\n")
        out.write("api_calls=%d\n" % calls)
    print("generated task=%s model=%s api_calls=%d" % (e.get("TASK"), e.get("GEMINI_MODEL", ALLOWED_MODELS[0]), calls))


if __name__ == "__main__":
    main()
