import unittest
import io
import json
import base64
from datetime import datetime, timezone
from unittest.mock import patch
from urllib.error import HTTPError
from task_audit_ledger import AuditLedger

class Response(io.BytesIO):
    status=200

class Tests(unittest.TestCase):
    def setUp(self):
        self.ledger=AuditLedger("dummy")
        self.now=datetime(2026,12,5,tzinfo=timezone.utc)
        self.record=dict(schema=1,task_id="TEST-0001",task="GM-05-add",run_id="123",sha="b"*40,status="QUEUED",api_calls=0,history=[])
    def blob(self,**changes):
        return Response(json.dumps(dict(sha="a"*40,content=base64.b64encode(json.dumps(dict(self.record,**changes)).encode()).decode())).encode())
    def update(self):
        return self.ledger.update("TEST-0001","GM-05-add","123","b"*40,"QUEUED","BLOCKED_QUOTA_UNVERIFIED",self.now,{"reason":"not verified"})
    def test_success(self):
        with patch("urllib.request.urlopen",side_effect=[self.blob(),Response(b"{}")]) as req:
            result=self.update()
            self.assertEqual(result["status"],"BLOCKED_QUOTA_UNVERIFIED")
            self.assertEqual(result["api_calls"],0)
            body=json.loads(req.call_args.args[0].data)
            self.assertEqual(body["sha"],"a"*40)
            self.assertEqual(body["branch"],"gemini-task-ledger")
            self.assertEqual(json.loads(base64.b64decode(body["content"])),result)
    def test_wrong_identity(self):
        with patch("urllib.request.urlopen",return_value=self.blob(run_id="456")) as req:
            with self.assertRaises(ValueError): self.update()
            self.assertEqual(req.call_count,1)
    def test_replay(self):
        with patch("urllib.request.urlopen",return_value=self.blob(status="BLOCKED_QUOTA_UNVERIFIED")) as req:
            with self.assertRaises(ValueError): self.update()
            self.assertEqual(req.call_count,1)
    def test_conflict(self):
        with patch("urllib.request.urlopen",side_effect=[self.blob(),HTTPError("https://example.invalid",409,"conflict",{},None)]) as req:
            with self.assertRaises(HTTPError): self.update()
            self.assertEqual(req.call_count,2)
    def test_timeout(self):
        with patch("urllib.request.urlopen",side_effect=[self.blob(),TimeoutError()]) as req:
            with self.assertRaises(TimeoutError): self.update()
            self.assertEqual(req.call_count,2)
    def test_malformed(self):
        with patch("urllib.request.urlopen",return_value=Response(b'{"sha":"bad"}')) as req:
            with self.assertRaises(ValueError): self.update()
            self.assertEqual(req.call_count,1)

if __name__=="__main__":
    unittest.main()
