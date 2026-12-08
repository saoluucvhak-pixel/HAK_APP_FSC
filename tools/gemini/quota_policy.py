"""Conservative local quota policy; never authorizes a live Google call."""
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

RPM=5
TPM=100000
RPD=300
PACIFIC=ZoneInfo("America/Los_Angeles")

def reserve(records, task_id, now, tokens):
    if not isinstance(tokens,int) or isinstance(tokens,bool) or not 0<tokens<=TPM:
        raise ValueError("invalid token estimate")
    if now.tzinfo is None:
        raise ValueError("timezone required")
    now=now.astimezone(timezone.utc)
    minute=[]
    day=[]
    seen=set()
    for item in records:
        stamp=datetime.fromisoformat(item["at"])
        if stamp.tzinfo is None or stamp>now or item["id"] in seen:
            raise ValueError("invalid ledger")
        seen.add(item["id"])
        if not isinstance(item["tokens"],int) or not 0<item["tokens"]<=TPM:
            raise ValueError("invalid ledger tokens")
        if stamp.astimezone(PACIFIC).date()==now.astimezone(PACIFIC).date():
            day.append(item)
        if (now-stamp).total_seconds()<60:
            minute.append(item)
    if task_id in seen:
        return "DUPLICATE", records
    if len(day)>=RPD or len(minute)>=RPM or sum(x["tokens"] for x in minute)+tokens>TPM:
        return "EXHAUSTED", records
    return "LOCAL_RESERVED", records+[{"id":task_id,"at":now.isoformat(),"tokens":tokens}]
