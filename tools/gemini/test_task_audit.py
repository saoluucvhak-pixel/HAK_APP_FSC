import unittest
from datetime import datetime, timezone
from task_audit import transition

class Tests(unittest.TestCase):
    def setUp(self):
        self.now=datetime(2026,12,5,tzinfo=timezone.utc)
        self.record=dict(task_id="TEST-0001",status="QUEUED",api_calls=0,history=[])
    def step(self,r,target,**ev):
        return transition(r,r["status"],target,self.now,ev)
    def test_full_path(self):
        r=self.step(self.record,"RESERVED")
        r=self.step(r,"API_ATTEMPTED",model="synthetic-test")
        r=self.step(r,"GENERATED")
        r=self.step(r,"VALIDATED",digest="a"*64,test_result="PASS")
        r=self.step(r,"DRAFT_CREATED",pr_number=123)
        self.assertEqual(r["api_calls"],1)
        self.assertEqual(r["test_result"],"PASS")
        self.assertEqual(len(r["history"]),5)
        self.assertEqual(self.record["history"],[])
    def test_skip(self):
        with self.assertRaises(ValueError): self.step(self.record,"VALIDATED",test_result="PASS",digest="a"*64)
    def test_replay(self):
        r=self.step(self.step(self.record,"RESERVED"),"API_ATTEMPTED",model="synthetic-test")
        with self.assertRaises(ValueError): self.step(r,"API_ATTEMPTED",model="synthetic-test")
    def test_missing_validation(self):
        r=self.step(self.step(self.step(self.record,"RESERVED"),"API_ATTEMPTED",model="synthetic-test"),"GENERATED")
        with self.assertRaises(ValueError): self.step(r,"VALIDATED",test_result="PASS")
    def test_missing_pr(self):
        r=dict(self.record,status="VALIDATED")
        for val in (0,True,None):
            with self.assertRaises(ValueError): self.step(r,"DRAFT_CREATED",pr_number=val)
    def test_terminal_block(self):
        r=self.step(self.record,"BLOCKED_QUOTA_UNVERIFIED",reason="not verified")
        with self.assertRaises(ValueError): self.step(r,"RESERVED")
    def test_unknown_evidence(self):
        with self.assertRaises(ValueError): self.step(self.record,"RESERVED",secret="dummy")

if __name__=="__main__":
    unittest.main()
