"""Pure lifecycle controls for audited Gemini tasks: cancel, stale detection, provider outcome.
No network, no credentials, no provider authorization. Terminal states are never reopened.

Policy (fail closed):
- Cancel before any provider attempt (QUEUED/RESERVED) -> CANCELLED, api_calls stays 0.
- Cancel or a lost runner after a provider attempt -> AMBIGUOUS: the request may have been billed
  or may have produced output, so it is never retried automatically and never reported as success.
- A non-terminal task with no audit progress for longer than its stage limit -> STALE (terminal).
- Provider outcomes: timeout/network/5xx -> AMBIGUOUS (no retry); 429 -> FAILED (quota, no retry);
  other 4xx -> FAILED; only an explicit OK may move API_ATTEMPTED -> GENERATED.
"""
import re
from datetime import datetime, timezone

TERMINAL={"BLOCKED_QUOTA_UNVERIFIED","BLOCKED","FAILED","AMBIGUOUS","DRAFT_CREATED","CANCELLED","STALE"}
PRE_PROVIDER={"QUEUED","RESERVED"}
# States reachable only before a provider request; every other state implies exactly one attempted call.
NO_PROVIDER_CALL=PRE_PROVIDER|{"BLOCKED_QUOTA_UNVERIFIED","BLOCKED","CANCELLED","STALE"}
# Seconds without audit progress before a stage is considered hung (each stage's job timeout + margin).
STAGE_LIMIT={"QUEUED":3600,"RESERVED":900,"API_ATTEMPTED":900,"GENERATED":900,"VALIDATED":900,"PUBLISHING":600}
MAX_HISTORY=64

def _check(record, now):
    if now.tzinfo is None:
        raise ValueError("timezone required")
    if not isinstance(record,dict) or not re.fullmatch(r"[A-Z0-9-]{8,64}",str(record.get("task_id",""))):
        raise ValueError("invalid task ID")
    status=record.get("status")
    if status not in TERMINAL and status not in STAGE_LIMIT:
        raise ValueError("unknown status")
    if type(record.get("api_calls")) is not int or record["api_calls"]!=(0 if status in NO_PROVIDER_CALL else 1):
        raise ValueError("inconsistent audit API count")
    hist=record.get("history")
    if not isinstance(hist,list) or len(hist)>=MAX_HISTORY:
        raise ValueError("invalid audit history")
    return status

def _append(record, target, now, reason):
    result=dict(record)
    result["status"]=target
    result["history"]=list(record["history"])+[{"status":target,"at":now.astimezone(timezone.utc).isoformat(),"evidence":{"reason":reason}}]
    return result

def last_progress(record):
    """Timestamp of the latest audited step; a record without a valid timestamp is treated as corrupt."""
    stamps=[h.get("at") for h in record["history"] if isinstance(h,dict) and h.get("at")]
    if not stamps:
        raise ValueError("missing audit timestamp")
    at=datetime.fromisoformat(stamps[-1])
    if at.tzinfo is None:
        raise ValueError("invalid audit timestamp")
    return at

def cancel(record, now, reason="owner-cancel"):
    status=_check(record,now)
    if status in TERMINAL:
        raise ValueError("terminal task")
    if not re.fullmatch(r"[a-z0-9-]{1,40}",reason):
        raise ValueError("invalid reason")
    return _append(record,"CANCELLED" if status in PRE_PROVIDER else "AMBIGUOUS",now,reason)

def reap_stale(record, now):
    """Return a STALE/AMBIGUOUS record when the current stage exceeded its limit; otherwise None."""
    status=_check(record,now)
    if status in TERMINAL:
        return None
    at=last_progress(record)
    if at>now:
        raise ValueError("audit timestamp in the future")
    if (now-at).total_seconds()<=STAGE_LIMIT[status]:
        return None
    # After a provider attempt a hung stage cannot be proven harmless.
    return _append(record,"STALE" if status in PRE_PROVIDER else "AMBIGUOUS",now,"stale-"+status.lower().replace("_","-"))

def provider_outcome(record, now, outcome):
    """Map a provider call result to the next audit state. Never schedules a retry."""
    status=_check(record,now)
    if status!="API_ATTEMPTED":
        raise ValueError("no provider attempt recorded")
    if not isinstance(outcome,dict):
        raise ValueError("invalid outcome")
    kind=outcome.get("kind")
    if kind=="ok":
        return _append(record,"GENERATED",now,"provider-ok")
    if kind in ("timeout","network"):
        return _append(record,"AMBIGUOUS",now,"provider-"+kind)
    code=outcome.get("http_status")
    if kind!="http" or type(code) is not int or not 400<=code<=599:
        raise ValueError("invalid outcome")
    if code>=500:
        return _append(record,"AMBIGUOUS",now,"provider-5xx")
    return _append(record,"FAILED",now,"provider-quota" if code==429 else "provider-4xx")

# Retry policy (owner directive 08/12/2026: retry with backoff where it cannot double-bill).
MAX_RETRIES=2
BACKOFF_BASE_S=65      # per-minute quota window + margin
BACKOFF_CAP_S=300

def retry_decision(outcome, retries_done):
    """Return seconds to wait before ONE more attempt, or None (do not retry).
    Only a 429 rejected by a per-minute quota is retried: the request was refused before generation, so a retry
    cannot double-bill or duplicate output. Daily/zero quota, other 4xx, 5xx, timeout and network errors are never
    retried (a 5xx/timeout may already have been billed or produced output -> AMBIGUOUS)."""
    if type(retries_done) is not int or retries_done<0:
        raise ValueError("invalid retry count")
    if not isinstance(outcome,dict) or outcome.get("kind")!="http" or outcome.get("http_status")!=429:
        return None
    if retries_done>=MAX_RETRIES:
        return None
    ids=[str(q).lower() for q in outcome.get("quota_ids",[]) if isinstance(q,str)]
    if not ids or any("perday" in q or "daily" in q for q in ids) or outcome.get("quota_value")==0 or not all("perminute" in q for q in ids):
        return None
    return min(BACKOFF_CAP_S, BACKOFF_BASE_S*(2**retries_done))
