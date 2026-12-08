"""Công tắc HAI KHÓA cho lượt Gemini thật — chỉ đọc biến Repository variables (vars.*) do CHỦ SỞ HỮU đặt trong Settings;
không đọc secret, không đọc input của workflow_dispatch hay nội dung Issue/PR. Mặc định (biến chưa đặt) → provider_authorized=false.
Điều kiện bật (tất cả):
  GEMINI_LIVE == "on";
  GEMINI_QUOTA_VERIFIED_UNTIL = ngày YYYY-MM-DD (UTC) chưa qua, cách hôm nay không quá 7 ngày (xác nhận quota phải mới);
  GEMINI_MAX_RUN_CALLS là số nguyên 1..3 (trần số lần gọi API cho một lượt).
Job generate/publish vẫn để `if: false` cho tới khi chủ sở hữu duyệt (docs/GEMINI_YEU_CAU_HO_TRO.md)."""
import datetime, os

MAX_WINDOW_DAYS = 7


def evaluate(env, today=None):
    today = today or datetime.datetime.now(datetime.timezone.utc).date()
    if env.get("GEMINI_LIVE", "") != "on":
        return False, "BLOCKED: GEMINI_LIVE is not 'on'"
    try:
        until = datetime.date.fromisoformat(env.get("GEMINI_QUOTA_VERIFIED_UNTIL", ""))
    except ValueError:
        return False, "BLOCKED_QUOTA_UNVERIFIED: GEMINI_QUOTA_VERIFIED_UNTIL missing/invalid"
    if until < today:
        return False, "BLOCKED_QUOTA_UNVERIFIED: quota confirmation expired"
    if (until - today).days > MAX_WINDOW_DAYS:
        return False, "BLOCKED_QUOTA_UNVERIFIED: confirmation window longer than %d days" % MAX_WINDOW_DAYS
    raw = env.get("GEMINI_MAX_RUN_CALLS", "")
    if not raw.isdigit() or not 1 <= int(raw) <= 3:
        return False, "BLOCKED: GEMINI_MAX_RUN_CALLS must be 1..3"
    return True, "AUTHORIZED: live run allowed until %s, max %s call(s)" % (until.isoformat(), raw)


def main():
    ok, reason = evaluate(os.environ)
    print(reason)
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a") as f:
            f.write("provider_authorized=%s\n" % ("true" if ok else "false"))


if __name__ == "__main__":
    main()
