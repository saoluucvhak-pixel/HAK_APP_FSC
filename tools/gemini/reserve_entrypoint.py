"""Local reservation only: a successful reservation never proves provider eligibility."""
import os
from datetime import datetime, timezone
from quota_ledger import QuotaLedger
from audit_entrypoint import audit

def main():
    e=os.environ
    if e.get("GITHUB_REPOSITORY")!="saoluucvhak-pixel/HAK_APP_FSC" or e.get("GITHUB_REF")!="refs/heads/main":
        raise SystemExit("DENIED: repository or ref")
    if e.get("GITHUB_ACTOR_ID")!="307011516" or e.get("GITHUB_RUN_ATTEMPT")!="1":
        raise SystemExit("DENIED: owner or replay")
    if e.get("TASK") not in ("GM-05-add","GM-05-clamp"):
        raise SystemExit("DENIED: synthetic task scope")
    result=QuotaLedger(e["GH_TOKEN"]).reserve(e["TASK_ID"],datetime.now(timezone.utc),2048)
    if result!="LOCAL_RESERVED":
        raise SystemExit("BLOCKED: "+result)
    audit("QUEUED","RESERVED",{})
    print("local_reservation=confirmed provider_authorized=false")
    with open(e["GITHUB_OUTPUT"],"a") as output:
        output.write("local_reserved=true\n")

if __name__=="__main__":
    main()
