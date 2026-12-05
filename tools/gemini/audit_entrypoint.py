"""Record confirmed job boundaries without exposing provider credentials."""
import os
from datetime import datetime, timezone
from task_audit_ledger import AuditLedger

def audit(expected,target,evidence):
    e=os.environ
    if e.get("GITHUB_REPOSITORY")!="saoluucvhak-pixel/HAK_APP_FSC" or e.get("GITHUB_REF")!="refs/heads/main" or e.get("GITHUB_ACTOR_ID")!="307011516" or e.get("GITHUB_RUN_ATTEMPT")!="1":
        raise SystemExit("DENIED: audit authorization")
    return AuditLedger(e["GH_TOKEN"]).update(e["TASK_ID"],e["TASK"],e["GITHUB_RUN_ID"],e["GITHUB_SHA"],expected,target,datetime.now(timezone.utc),evidence)

def main():
    e=os.environ
    stage=e["AUDIT_STAGE"]
    if stage=="attempt":
        audit("RESERVED","API_ATTEMPTED",{"model":"gemini-3.5-flash-lite"})
    elif stage=="generated":
        audit("API_ATTEMPTED","GENERATED",{})
    elif stage=="validated":
        audit("GENERATED","VALIDATED",{"test_result":"PASS","digest":e["DIGEST"]})
    elif stage=="generation_unknown":
        audit("API_ATTEMPTED","AMBIGUOUS",{"reason":"generation job failed or cancelled; do not retry"})
    elif stage=="validation_failed":
        audit("GENERATED","FAILED",{"reason":"validation job failed or cancelled"})
    else:
        raise SystemExit("DENIED: unknown audit stage")

if __name__=="__main__":
    main()
