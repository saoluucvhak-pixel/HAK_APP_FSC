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
        self.assertEqual(r["validated_digest"],"a"*64)
        r=self.step(r,"PUBLISHING",digest="a"*64)
        r=self.step(r,"DRAFT_CREATED",pr_number=123)
        self.assertEqual(r["pr_number"],123)
        self.assertEqual(r["api_calls"],1)
        self.assertEqual(r["test_result"],"PASS")
        self.assertEqual(len(r["history"]),6)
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
        r=dict(self.record,status="PUBLISHING",api_calls=1,test_result="PASS",validated_digest="a"*64)
        for val in (0,True,None):
            with self.assertRaises(ValueError): self.step(r,"DRAFT_CREATED",pr_number=val)
    def test_terminal_block(self):
        r=self.step(self.record,"BLOCKED_QUOTA_UNVERIFIED",reason="not verified")
        with self.assertRaises(ValueError): self.step(r,"RESERVED")
    def test_unknown_evidence(self):
        with self.assertRaises(ValueError): self.step(self.record,"RESERVED",secret="dummy")

    def test_corrupt_api_count(self):
        for count in (None,False,True,-1,1,2,"0",0.0):
            with self.subTest(count=count):
                with self.assertRaisesRegex(ValueError,"inconsistent audit API count"):
                    self.step(dict(self.record,api_calls=count),"RESERVED")
                with self.assertRaisesRegex(ValueError,"inconsistent audit API count"):
                    self.step(dict(self.record,api_calls=count),"BLOCKED_QUOTA_UNVERIFIED",reason="not verified")
        for count in (0,False,True,2,"1",None):
            with self.subTest(post_attempt=count),self.assertRaisesRegex(ValueError,"inconsistent audit API count"):
                self.step(dict(self.record,status="API_ATTEMPTED",api_calls=count),"GENERATED")

    def test_corrupt_history(self):
        for history in (None,{}, "QUEUED"):
            with self.subTest(history=history),self.assertRaisesRegex(ValueError,"invalid audit history"):
                self.step(dict(self.record,history=history),"RESERVED")

    def test_publication_requires_prior_pass(self):
        record=dict(self.record,status="VALIDATED",api_calls=1,test_result="NOT_RUN")
        with self.assertRaisesRegex(ValueError,"missing prior validation evidence"):
            self.step(record,"PUBLISHING",digest="a"*64)

    def test_publication_claim_requires_matching_digest(self):
        r=self.step(self.step(self.step(self.step(self.record,"RESERVED"),"API_ATTEMPTED",model="synthetic-test"),"GENERATED"),"VALIDATED",digest="a"*64,test_result="PASS")
        for digest in (None,"b"*64,"invalid"):
            with self.subTest(digest=digest),self.assertRaisesRegex(ValueError,"publication digest"):
                self.step(r,"PUBLISHING",digest=digest)
        with self.assertRaises(ValueError):
            self.step(r,"DRAFT_CREATED",pr_number=123)
        claimed=self.step(r,"PUBLISHING",digest="a"*64)
        with self.assertRaises(ValueError):
            self.step(claimed,"PUBLISHING",digest="a"*64)
        uncertain=self.step(claimed,"AMBIGUOUS",reason="publication unconfirmed")
        with self.assertRaises(ValueError):
            self.step(uncertain,"PUBLISHING",digest="a"*64)

if __name__=="__main__":
    unittest.main()
