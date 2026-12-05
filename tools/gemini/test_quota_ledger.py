import unittest
import io
import json
import base64
from datetime import datetime, timezone
from unittest.mock import patch
from urllib.error import HTTPError
from quota_ledger import QuotaLedger

class Response(io.BytesIO):
    status=200

class Tests(unittest.TestCase):
    def setUp(self):
        self.ledger=QuotaLedger("dummy")
        self.now=datetime(2026,12,5,8,30,tzinfo=timezone.utc)
    def blob(self,records):
        return Response(json.dumps({"sha":"a"*40,"content":base64.b64encode(json.dumps({"schema":1,"reservations":records}).encode()).decode()}).encode())
    def test_reserve(self):
        with patch("urllib.request.urlopen",side_effect=[self.blob([]),Response(b"{}")]) as req:
            self.assertEqual(self.ledger.reserve("TASK-0001",self.now,2048),"LOCAL_RESERVED")
            self.assertEqual(req.call_count,2)
            body=json.loads(req.call_args.args[0].data)
            self.assertEqual(body["sha"],"a"*40)
            self.assertEqual(body["branch"],"gemini-task-ledger")
            self.assertEqual(json.loads(base64.b64decode(body["content"]))["reservations"][0]["id"],"TASK-0001")
    def test_duplicate(self):
        with patch("urllib.request.urlopen",return_value=self.blob([{"id":"TASK-0001","at":self.now.isoformat(),"tokens":2048}])) as req:
            self.assertEqual(self.ledger.reserve("TASK-0001",self.now,2048),"DUPLICATE")
            self.assertEqual(req.call_count,1)
    def test_exhausted(self):
        rows=[{"id":"TASK-%04d"%i,"at":self.now.isoformat(),"tokens":2048} for i in range(5)]
        with patch("urllib.request.urlopen",return_value=self.blob(rows)) as req:
            self.assertEqual(self.ledger.reserve("TASK-0009",self.now,2048),"EXHAUSTED")
            self.assertEqual(req.call_count,1)
    def test_conflict(self):
        err=HTTPError("https://example.invalid",409,"conflict",{},None)
        with patch("urllib.request.urlopen",side_effect=[self.blob([]),err]) as req:
            with self.assertRaises(HTTPError): self.ledger.reserve("TASK-0001",self.now,2048)
            self.assertEqual(req.call_count,2)
    def test_timeout(self):
        with patch("urllib.request.urlopen",side_effect=[self.blob([]),TimeoutError()]) as req:
            with self.assertRaises(TimeoutError): self.ledger.reserve("TASK-0001",self.now,2048)
            self.assertEqual(req.call_count,2)
    def test_malformed(self):
        with patch("urllib.request.urlopen",return_value=Response(b'{"sha":"bad","content":"bad"}')) as req:
            with self.assertRaises(ValueError): self.ledger.reserve("TASK-0001",self.now,2048)
            self.assertEqual(req.call_count,1)

if __name__=="__main__":
    unittest.main()
