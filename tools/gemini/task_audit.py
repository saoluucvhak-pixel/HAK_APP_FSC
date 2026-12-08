"""Pure task audit state machine; no network or provider calls."""
import re
from datetime import datetime, timezone

ALLOWED={
    "QUEUED":{"BLOCKED_QUOTA_UNVERIFIED","RESERVED","BLOCKED"},
    "RESERVED":{"API_ATTEMPTED","BLOCKED"},
    "API_ATTEMPTED":{"GENERATED","FAILED","AMBIGUOUS"},
    "GENERATED":{"VALIDATED","FAILED"},
    "VALIDATED":{"PUBLISHING","FAILED","AMBIGUOUS"},
    "PUBLISHING":{"DRAFT_CREATED","AMBIGUOUS"},
}
def transition(record, expected, target, now, evidence):
    if record.get("status")!=expected or target not in ALLOWED.get(expected,set()):
        raise ValueError("invalid transition")
    if now.tzinfo is None:
        raise ValueError("timezone required")
    if not re.fullmatch(r"[A-Z0-9-]{8,64}",record["task_id"]):
        raise ValueError("invalid task ID")
    if not isinstance(evidence,dict) or set(evidence)-{"reason","model","digest","pr_number","test_result"}:
        raise ValueError("invalid evidence")
    # The counter records reserved API attempts, not successful provider responses.
    # In particular, never turn a malformed or previously attempted task into a new reservation.
    expected_calls=0 if expected in ("QUEUED","RESERVED") else 1
    if type(record.get("api_calls")) is not int or record["api_calls"]!=expected_calls:
        raise ValueError("inconsistent audit API count")
    if not isinstance(record.get("history"),list):
        raise ValueError("invalid audit history")
    if expected in ("VALIDATED","PUBLISHING") and record.get("test_result")!="PASS":
        raise ValueError("missing prior validation evidence")
    if target=="API_ATTEMPTED" and (record.get("api_calls")!=0 or not re.fullmatch(r"[a-z0-9.-]{1,100}",evidence.get("model",""))):
        raise ValueError("invalid API attempt")
    if target=="VALIDATED" and (evidence.get("test_result")!="PASS" or not re.fullmatch(r"[a-f0-9]{64}",evidence.get("digest",""))):
        raise ValueError("missing validation evidence")
    if target=="PUBLISHING":
        digest=evidence.get("digest")
        if not isinstance(digest,str) or not re.fullmatch(r"[a-f0-9]{64}",digest) or digest!=record.get("validated_digest"):
            raise ValueError("publication digest not bound to validation")
    if expected=="PUBLISHING" and (not isinstance(record.get("validated_digest"),str) or not re.fullmatch(r"[a-f0-9]{64}",record["validated_digest"])):
        raise ValueError("missing prior validation digest")
    if target=="DRAFT_CREATED" and (not isinstance(evidence.get("pr_number"),int) or isinstance(evidence.get("pr_number"),bool) or evidence["pr_number"]<=0):
        raise ValueError("missing draft evidence")
    result=dict(record)
    result["status"]=target
    result["history"]=list(record["history"])+[{"status":target,"at":now.astimezone(timezone.utc).isoformat(),"evidence":dict(evidence)}]
    if target=="API_ATTEMPTED":
        result["api_calls"]=1
        result["model"]=evidence["model"]
    if target=="VALIDATED":
        result["test_result"]="PASS"
        result["validated_digest"]=evidence["digest"]
    if target=="DRAFT_CREATED":
        result["pr_number"]=evidence["pr_number"]
    return result
