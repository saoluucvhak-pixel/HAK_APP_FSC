"""Owner-dispatched reaper: mark hung audited tasks STALE/AMBIGUOUS in the GitHub ledger (case 7: runner cancelled/lost).
Never calls Gemini, never retries a write, never reopens a terminal task. Each write is bound to the blob SHA it read,
so a concurrent audit update makes the write fail (409/422) instead of overwriting it."""
import base64
import json
import os
import re
import urllib.request
from datetime import datetime, timezone
from task_lifecycle import reap_stale

REPO="saoluucvhak-pixel/HAK_APP_FSC"
ROOT="https://api.github.com/repos/"+REPO+"/contents/.hak-gemini/tasks"
BRANCH="gemini-task-ledger"
MAX_TASKS=200

def authorize(e):
    if e.get("GITHUB_REPOSITORY")!=REPO or e.get("GITHUB_REF")!="refs/heads/main" or e.get("GITHUB_ACTOR_ID")!="307011516" or e.get("GITHUB_RUN_ATTEMPT")!="1":
        raise SystemExit("DENIED: reaper authorization")
    if not e.get("GH_TOKEN"):
        raise SystemExit("DENIED: missing credential")

def _get(url, headers):
    with urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=20) as r:
        if r.status!=200:
            raise RuntimeError("ledger read failed")
        return json.load(r)

def reap(token, now, dry_run=True):
    """Return [(task_id, old_status, new_status, written)] for every task that is past its stage limit."""
    if now.tzinfo is None:
        raise ValueError("timezone required")
    h={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json","Content-Type":"application/json"}
    listing=_get(ROOT+"?ref="+BRANCH,h)
    if not isinstance(listing,list) or len(listing)>MAX_TASKS:
        raise ValueError("invalid or oversized ledger listing")
    out=[]
    for entry in listing:
        name=entry.get("name","") if isinstance(entry,dict) else ""
        m=re.fullmatch(r"([A-Z0-9-]{8,64})\.json",name)
        if not m or entry.get("type")!="file":
            continue                                  # not a task record; never touched
        task_id=m.group(1)
        blob=_get(ROOT+"/"+name+"?ref="+BRANCH,h)
        if not re.fullmatch(r"[0-9a-f]{40}",str(blob.get("sha",""))):
            raise ValueError("invalid revision")
        record=json.loads(base64.b64decode(blob["content"].replace("\n",""),validate=True))
        if record.get("task_id")!=task_id:
            raise ValueError("ledger identity mismatch")
        updated=reap_stale(record,now)
        if updated is None:
            continue
        written=False
        if not dry_run:
            body=dict(branch=BRANCH,sha=blob["sha"],message="Reap "+task_id+" "+updated["status"],
                      content=base64.b64encode(json.dumps(updated,sort_keys=True).encode()).decode())
            req=urllib.request.Request(ROOT+"/"+name,data=json.dumps(body).encode(),headers=h,method="PUT")
            with urllib.request.urlopen(req,timeout=20) as r:   # no retry: a failure leaves the record for a human
                if r.status!=200:
                    raise RuntimeError("ledger write unconfirmed")
            written=True
        out.append((task_id,record["status"],updated["status"],written))
    return out

def main():
    e=os.environ
    authorize(e)
    dry=e.get("REAP_APPLY")!="yes"
    for task_id,old,new,written in reap(e["GH_TOKEN"],datetime.now(timezone.utc),dry_run=dry):
        print(task_id,old,"->",new,"written" if written else "dry-run")

if __name__=="__main__":
    main()
