"""Shared local-budget reservation. Does not verify Google billing or authorize API calls."""
import base64
import json
import re
import urllib.request
from quota_policy import reserve

class QuotaLedger:
    def __init__(self, token, repo="saoluucvhak-pixel/HAK_APP_FSC"):
        if repo!="saoluucvhak-pixel/HAK_APP_FSC" or not token:
            raise ValueError("invalid repository or credential")
        self.url="https://api.github.com/repos/"+repo+"/contents/.hak-gemini/quota.json"
        self.headers={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json","Content-Type":"application/json"}

    def reserve(self, task_id, now, tokens):
        if not re.fullmatch(r"[A-Z0-9-]{8,64}",task_id):
            raise ValueError("invalid task ID")
        # Missing, malformed, conflicting or uncertain state must stop the caller.
        with urllib.request.urlopen(urllib.request.Request(self.url+"?ref=gemini-task-ledger",headers=self.headers),timeout=20) as response:
            if response.status!=200:
                raise RuntimeError("quota read failed")
            blob=json.load(response)
        if not re.fullmatch(r"[0-9a-f]{40}",blob["sha"]):
            raise ValueError("invalid quota revision")
        state=json.loads(base64.b64decode(blob["content"].replace("\n",""),validate=True))
        if state.get("schema")!=1 or not isinstance(state.get("reservations"),list):
            raise ValueError("invalid quota ledger")
        result,records=reserve(state["reservations"],task_id,now,tokens)
        if result!="LOCAL_RESERVED":
            return result
        state["reservations"]=records
        body={"branch":"gemini-task-ledger","sha":blob["sha"],"message":"Reserve local quota "+task_id,
              "content":base64.b64encode(json.dumps(state,sort_keys=True).encode()).decode()}
        req=urllib.request.Request(self.url,data=json.dumps(body).encode(),headers=self.headers,method="PUT")
        # Compare-and-swap; no retry after conflict or ambiguous network failure.
        with urllib.request.urlopen(req,timeout=20) as response:
            if response.status!=200:
                raise RuntimeError("quota write unconfirmed")
        return result
