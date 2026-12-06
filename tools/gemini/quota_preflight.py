"""Read-only local quota check. Never reserves or authorizes Google API usage."""
import os
import re
import json
import base64
import urllib.request
from datetime import datetime, timezone
from quota_policy import reserve

def preflight(token, task_id):
    if not token or not re.fullmatch(r"[A-Z0-9-]{8,64}",task_id):
        raise ValueError("invalid credentials or task")
    url="https://api.github.com/repos/saoluucvhak-pixel/HAK_APP_FSC/contents/.hak-gemini/quota.json?ref=gemini-task-ledger"
    req=urllib.request.Request(url,headers={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json"})
    with urllib.request.urlopen(req,timeout=20) as response:
        if response.status!=200:
            raise RuntimeError("quota ledger unavailable")
        blob=json.load(response)
    if not re.fullmatch(r"[0-9a-f]{40}",blob["sha"]):
        raise ValueError("invalid revision")
    state=json.loads(base64.b64decode(blob["content"].replace("\n",""),validate=True))
    if state.get("schema")!=1 or not isinstance(state.get("reservations"),list):
        raise ValueError("invalid quota ledger")
    result,_=reserve(state["reservations"],task_id,datetime.now(timezone.utc),2048)
    print("local_quota_preflight="+result+" provider_authorized=false")
    if result!="LOCAL_RESERVED":
        raise SystemExit("BLOCKED: local quota unavailable")
    return "LOCAL_CAPACITY_ONLY"

if __name__=="__main__":
    preflight(os.environ["GH_TOKEN"],os.environ["TASK_ID"])
