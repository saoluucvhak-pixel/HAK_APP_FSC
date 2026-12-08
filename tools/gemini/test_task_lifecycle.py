import unittest
from datetime import datetime, timedelta, timezone
from task_audit import transition
from task_lifecycle import cancel, reap_stale, provider_outcome, TERMINAL, STAGE_LIMIT

T0=datetime(2026,12,7,8,0,tzinfo=timezone.utc)

def at(status, api_calls, when=T0, tid="TEST-0001"):
    return dict(task_id=tid,status=status,api_calls=api_calls,history=[{"status":status,"at":when.isoformat()}])

class Cancel(unittest.TestCase):
    def test_cancel_before_provider_is_clean(self):
        for s in ("QUEUED","RESERVED"):
            r=cancel(at(s,0),T0)
            self.assertEqual((r["status"],r["api_calls"]),("CANCELLED",0))
            self.assertEqual(r["history"][-1]["evidence"]["reason"],"owner-cancel")
    def test_cancel_after_provider_attempt_is_ambiguous_never_success(self):
        for s in ("API_ATTEMPTED","GENERATED","VALIDATED","PUBLISHING"):
            r=cancel(at(s,1),T0,"runner-cancelled")
            self.assertEqual((r["status"],r["api_calls"]),("AMBIGUOUS",1))
    def test_terminal_never_reopened(self):
        for s in TERMINAL:
            calls=0 if s in ("BLOCKED_QUOTA_UNVERIFIED","BLOCKED","CANCELLED","STALE") else 1
            with self.assertRaises(ValueError): cancel(at(s,calls),T0)
            self.assertIsNone(reap_stale(at(s,calls),T0+timedelta(days=30)))
            with self.assertRaises(ValueError): transition(at(s,calls),s,"RESERVED",T0,{})
    def test_input_not_mutated_and_bad_reason(self):
        r=at("QUEUED",0); before=repr(r)
        cancel(r,T0); self.assertEqual(repr(r),before)
        with self.assertRaises(ValueError): cancel(r,T0,"x; rm -rf /")
        with self.assertRaises(ValueError): cancel(r,T0.replace(tzinfo=None))

class Stale(unittest.TestCase):
    def test_recent_progress_is_not_stale(self):
        for s,lim in STAGE_LIMIT.items():
            calls=0 if s in ("QUEUED","RESERVED") else 1
            self.assertIsNone(reap_stale(at(s,calls),T0+timedelta(seconds=lim)))
    def test_hung_reservation_becomes_stale_without_provider_call(self):
        r=reap_stale(at("RESERVED",0),T0+timedelta(seconds=STAGE_LIMIT["RESERVED"]+1))
        self.assertEqual((r["status"],r["api_calls"]),("STALE",0))
        self.assertIsNone(reap_stale(r,T0+timedelta(days=1)))  # idempotent: terminal
    def test_hung_after_provider_attempt_is_ambiguous(self):
        r=reap_stale(at("API_ATTEMPTED",1),T0+timedelta(hours=2))
        self.assertEqual((r["status"],r["api_calls"]),("AMBIGUOUS",1))
    def test_corrupt_records_fail_closed(self):
        bad=[dict(at("RESERVED",0),history=[]), dict(at("RESERVED",0),history=[{"status":"RESERVED","at":"2026-12-07T08:00:00"}]),
             at("RESERVED",1), at("GENERATED",0), dict(at("RESERVED",0),status="RUNNING"), dict(at("RESERVED",0),task_id="bad id"),
             dict(at("RESERVED",0),history=[{"status":"x","at":T0.isoformat()}]*64)]
        for r in bad:
            with self.assertRaises(ValueError): reap_stale(r,T0+timedelta(days=1))
        with self.assertRaises(ValueError): reap_stale(at("RESERVED",0,T0+timedelta(hours=1)),T0)

class Provider(unittest.TestCase):
    def setUp(self): self.r=at("API_ATTEMPTED",1)
    def out(self,**o): return provider_outcome(self.r,T0,o)
    def test_ok_only_explicit(self):
        r=self.out(kind="ok"); self.assertEqual((r["status"],r["api_calls"]),("GENERATED",1))
    def test_timeout_and_google_errors_never_retry_never_success(self):
        self.assertEqual(self.out(kind="timeout")["status"],"AMBIGUOUS")
        self.assertEqual(self.out(kind="network")["status"],"AMBIGUOUS")
        self.assertEqual(self.out(kind="http",http_status=503)["status"],"AMBIGUOUS")
        self.assertEqual(self.out(kind="http",http_status=429)["status"],"FAILED")
        self.assertEqual(self.out(kind="http",http_status=403)["status"],"FAILED")
        for r in (self.out(kind="timeout"),self.out(kind="http",http_status=429)):
            self.assertEqual(r["api_calls"],1)
            with self.assertRaises(ValueError): transition(r,r["status"],"API_ATTEMPTED",T0,{"model":"m"})
    def test_outcome_requires_recorded_attempt_and_valid_input(self):
        with self.assertRaises(ValueError): provider_outcome(at("RESERVED",0),T0,{"kind":"ok"})
        for o in ({},{"kind":"http"},{"kind":"http","http_status":200},{"kind":"http","http_status":True},None,{"kind":"OK"}):
            with self.assertRaises(ValueError): provider_outcome(self.r,T0,o)

if __name__=="__main__":
    unittest.main()

class Retry(unittest.TestCase):
    def test_only_per_minute_429_retries_with_capped_backoff(self):
        from task_lifecycle import retry_decision as rd, MAX_RETRIES, BACKOFF_CAP_S
        m={"kind":"http","http_status":429,"quota_ids":["GenerateRequestsPerMinutePerProjectPerModel"]}
        waits=[rd(m,i) for i in range(MAX_RETRIES+1)]
        self.assertEqual(waits[:MAX_RETRIES],[65,130]); self.assertIsNone(waits[MAX_RETRIES])
        self.assertTrue(all(w<=BACKOFF_CAP_S for w in waits if w))
    def test_never_retry_when_it_could_double_bill_or_cannot_succeed(self):
        from task_lifecycle import retry_decision as rd
        never=[{"kind":"http","http_status":429,"quota_ids":["GenerateRequestsPerDayPerProjectPerModel"]},
               {"kind":"http","http_status":429,"quota_ids":["GenerateRequestsPerMinute"],"quota_value":0},
               {"kind":"http","http_status":429,"quota_ids":["PerMinute","PerDay"]},
               {"kind":"http","http_status":429},
               {"kind":"http","http_status":500},{"kind":"http","http_status":503},{"kind":"http","http_status":400},
               {"kind":"timeout"},{"kind":"network"},{"kind":"ok"},None]
        for o in never: self.assertIsNone(rd(o,0),o)
        with self.assertRaises(ValueError): rd({"kind":"timeout"},-1)
