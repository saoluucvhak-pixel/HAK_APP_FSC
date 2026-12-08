"""Offline tests for the stale-task reaper (no network: urlopen is mocked)."""
import base64, io, json, unittest, urllib.error
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
import reap_entrypoint as R

NOW=datetime(2026,12,8,12,0,tzinfo=timezone.utc)

def rec(task_id,status,ago,api=None):
    calls=api if api is not None else (0 if status in ("QUEUED","RESERVED","CANCELLED","STALE","BLOCKED","BLOCKED_QUOTA_UNVERIFIED") else 1)
    return {"schema":1,"task_id":task_id,"task":"GM-05-add","run_id":"1","sha":"a"*40,"status":status,"api_calls":calls,
            "history":[{"status":status,"at":(NOW-timedelta(seconds=ago)).isoformat(),"evidence":{}}]}

class Resp(io.BytesIO):
    def __init__(self,obj,status=200): super().__init__(json.dumps(obj).encode()); self.status=status
    def __enter__(self): return self
    def __exit__(self,*a): return False

class Fake:
    def __init__(self,records,fail_put=None):
        self.records=records; self.puts=[]; self.fail_put=fail_put
    def __call__(self,req,timeout=None):
        url=req.full_url
        assert url.startswith(R.ROOT), url
        if req.get_method()=="PUT":
            if self.fail_put: raise self.fail_put
            self.puts.append(json.loads(req.data)); return Resp({"content":{}})
        assert url.endswith("?ref="+R.BRANCH), url
        if url==R.ROOT+"?ref="+R.BRANCH:
            return Resp([{"name":k+".json","type":"file"} for k in self.records]+[{"name":"README.md","type":"file"},{"name":"../X.json","type":"file"}])
        k=url.rsplit("/",1)[1].split(".json")[0]
        return Resp({"sha":"b"*40,"content":base64.b64encode(json.dumps(self.records[k]).encode()).decode()})

class Reaper(unittest.TestCase):
    def run_reap(self,records,dry=False,fail_put=None):
        f=Fake(records,fail_put)
        with patch.object(R.urllib.request,"urlopen",f):
            return R.reap("dummy",NOW,dry_run=dry),f

    def test_only_overdue_nonterminal_tasks_change(self):
        recs={"TASK-0001":rec("TASK-0001","RESERVED",901),        # hung before provider -> STALE
              "TASK-0002":rec("TASK-0002","API_ATTEMPTED",901),   # hung after provider -> AMBIGUOUS
              "TASK-0003":rec("TASK-0003","RESERVED",10),         # recent -> untouched
              "TASK-0004":rec("TASK-0004","DRAFT_CREATED",99999)} # terminal -> untouched
        out,f=self.run_reap(recs)
        self.assertEqual(sorted((t,o,n) for t,o,n,_ in out),[("TASK-0001","RESERVED","STALE"),("TASK-0002","API_ATTEMPTED","AMBIGUOUS")])
        self.assertEqual(len(f.puts),2)
        for p in f.puts:
            self.assertEqual(p["branch"],R.BRANCH); self.assertEqual(p["sha"],"b"*40)   # bound to the revision read
            new=json.loads(base64.b64decode(p["content"]))
            self.assertIn(new["status"],("STALE","AMBIGUOUS")); self.assertEqual(new["api_calls"],1 if new["status"]=="AMBIGUOUS" else 0)

    def test_dry_run_never_writes(self):
        out,f=self.run_reap({"TASK-0001":rec("TASK-0001","QUEUED",3601)},dry=True)
        self.assertEqual(out,[("TASK-0001","QUEUED","STALE",False)]); self.assertEqual(f.puts,[])

    def test_conflicting_write_is_not_retried(self):
        err=urllib.error.HTTPError(R.ROOT,409,"conflict",{},None)
        with self.assertRaises(urllib.error.HTTPError):
            self.run_reap({"TASK-0001":rec("TASK-0001","RESERVED",901)},fail_put=err)

    def test_identity_mismatch_and_bad_records_rejected(self):
        bad=rec("TASK-9999","RESERVED",901)
        with self.assertRaises(ValueError): self.run_reap({"TASK-0001":bad})
        with self.assertRaises(ValueError): self.run_reap({"TASK-0001":rec("TASK-0001","API_ATTEMPTED",901,api=0)})

    def test_authorization(self):
        ok=dict(GITHUB_REPOSITORY=R.REPO,GITHUB_REF="refs/heads/main",GITHUB_ACTOR_ID="307011516",GITHUB_RUN_ATTEMPT="1",GH_TOKEN="x")
        R.authorize(ok)
        for k,v in (("GITHUB_ACTOR_ID","1"),("GITHUB_REF","refs/heads/x"),("GITHUB_RUN_ATTEMPT","2"),("GITHUB_REPOSITORY","o/r"),("GH_TOKEN","")):
            with self.assertRaises(SystemExit): R.authorize(dict(ok,**{k:v}))

    def test_naive_time_rejected(self):
        with self.assertRaises(ValueError): R.reap("x",datetime(2026,1,1),dry_run=True)

if __name__=="__main__":
    unittest.main()
