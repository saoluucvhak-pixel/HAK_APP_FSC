"""Worker for the current disabled-provider policy."""
import os
from datetime import datetime, timezone
from task_audit_ledger import AuditLedger

def main():
    e=os.environ
    if e.get("GITHUB_REPOSITORY")!="saoluucvhak-pixel/HAK_APP_FSC" or e.get("GITHUB_REF")!="refs/heads/main" or e.get("GITHUB_ACTOR_ID")!="307011516" or e.get("GITHUB_RUN_ATTEMPT")!="1":
        raise SystemExit("DENIED: worker authorization")
    AuditLedger(e["GH_TOKEN"]).update(e["TASK_ID"],e["TASK"],e["GITHUB_RUN_ID"],e["GITHUB_SHA"],"QUEUED","BLOCKED_QUOTA_UNVERIFIED",datetime.now(timezone.utc),{"reason":"provider quota not verified"})
    raise SystemExit("No verified free quota ledger; no API request permitted")

if __name__=="__main__":
    main()
