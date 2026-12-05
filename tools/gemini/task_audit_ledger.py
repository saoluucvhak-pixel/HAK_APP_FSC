"""Persist audit transitions to the dedicated GitHub ledger, never retry writes."""
import base64
import json
import re
import urllib.request
from task_audit import transition

class AuditLedger:
    def __init__(self, token):
        if not token:
            raise ValueError("missing credential")
        self.headers={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json","Content-Type":"application/json"}
        self.root="https://api.github.com/repos/saoluucvhak-pixel/HAK_APP_FSC/contents/.hak-gemini/tasks/"

    def update(self, task_id, task, run_id, sha, expected, target, now, evidence):
        if not re.fullmatch(r"[A-Z0-9-]{8,64}",task_id) or task not in ("GM-05-add","GM-05-clamp") or not re.fullmatch(r"[0-9a-f]{40}",sha) or not re.fullmatch(r"[0-9]+",run_id):
            raise ValueError("invalid identity")
        url=self.root+task_id+".json"
        req=urllib.request.Request(url+"?ref=gemini-task-ledger",headers=self.headers)
        with urllib.request.urlopen(req,timeout=20) as response:
            if response.status!=200:
                raise RuntimeError("ledger read failed")
            blob=json.load(response)
        if not re.fullmatch(r"[0-9a-f]{40}",blob["sha"]):
            raise ValueError("invalid revision")
        record=json.loads(base64.b64decode(blob["content"].replace("\n",""),validate=True))
        identity=dict(schema=1,task_id=task_id,task=task,run_id=run_id,sha=sha)
        if any(record.get(k)!=v for k,v in identity.items()):
            raise ValueError("ledger identity mismatch")
        updated=transition(record,expected,target,now,evidence)
        body=dict(branch="gemini-task-ledger",sha=blob["sha"],message="Audit "+task_id+" "+target,content=base64.b64encode(json.dumps(updated,sort_keys=True).encode()).decode())
        req=urllib.request.Request(url,data=json.dumps(body).encode(),headers=self.headers,method="PUT")
        with urllib.request.urlopen(req,timeout=20) as response:
            if response.status!=200:
                raise RuntimeError("ledger write unconfirmed")
        return updated
