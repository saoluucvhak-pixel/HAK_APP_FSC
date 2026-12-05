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

class ReservationEntrypointTests(unittest.TestCase):
    """Exercise the actual workflow entrypoint with no network or Gemini secret."""
    def setUp(self):
        import tempfile
        from pathlib import Path
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.output=Path(self.temp.name)/"output"
        self.env=dict(GITHUB_REPOSITORY="saoluucvhak-pixel/HAK_APP_FSC",
                      GITHUB_REF="refs/heads/main",GITHUB_ACTOR_ID="307011516",
                      GITHUB_RUN_ATTEMPT="1",GITHUB_RUN_ID="123",GITHUB_SHA="a"*40,TASK="GM-05-add",TASK_ID="TEST-0001",
                      GH_TOKEN="fake",GITHUB_OUTPUT=str(self.output))

    def test_local_reservation_never_confirms_provider(self):
        import os
        import contextlib
        from reserve_entrypoint import main
        capture=io.StringIO()
        with patch.dict(os.environ,self.env,clear=True), patch("reserve_entrypoint.QuotaLedger") as ledger, patch("reserve_entrypoint.audit") as audit, contextlib.redirect_stdout(capture):
            ledger.return_value.reserve.return_value="LOCAL_RESERVED"
            main()
            ledger.assert_called_once_with("fake")
            args=ledger.return_value.reserve.call_args.args
            self.assertEqual(args[0],"TEST-0001")
            self.assertEqual(args[2],2048)
            self.assertIsNotNone(args[1].tzinfo)
            audit.assert_called_once_with("QUEUED","RESERVED",{})
        self.assertEqual(self.output.read_text(),"local_reserved=true\n")
        self.assertIn("provider_authorized=false",capture.getvalue())

    def test_audit_failure_never_emits_reservation_success(self):
        import os
        from reserve_entrypoint import main
        with patch.dict(os.environ,self.env,clear=True), patch("reserve_entrypoint.QuotaLedger") as ledger, patch("reserve_entrypoint.audit",side_effect=TimeoutError()) as audit:
            ledger.return_value.reserve.return_value="LOCAL_RESERVED"
            with self.assertRaises(TimeoutError):
                main()
            ledger.return_value.reserve.assert_called_once()
            audit.assert_called_once()
            self.assertFalse(self.output.exists())

    def test_identity_scope_denied_without_ledger_access(self):
        import os
        from reserve_entrypoint import main
        for key,value in (("GITHUB_REPOSITORY","other/repo"),
                          ("GITHUB_REF","refs/heads/feature"),
                          ("GITHUB_ACTOR_ID","1"),
                          ("GITHUB_RUN_ATTEMPT","2"),
                          ("TASK","arbitrary-source")):
            with self.subTest(key=key), patch.dict(os.environ,self.env|{key:value},clear=True), patch("reserve_entrypoint.QuotaLedger") as ledger:
                with self.assertRaisesRegex(SystemExit,"DENIED"):
                    main()
                ledger.assert_not_called()
                self.assertFalse(self.output.exists())

    def test_duplicate_and_exhaustion_never_emit_success(self):
        import os
        from reserve_entrypoint import main
        for result in ("DUPLICATE","EXHAUSTED"):
            with self.subTest(result=result), patch.dict(os.environ,self.env,clear=True), patch("reserve_entrypoint.QuotaLedger") as ledger:
                ledger.return_value.reserve.return_value=result
                with self.assertRaisesRegex(SystemExit,"BLOCKED"):
                    main()
                ledger.return_value.reserve.assert_called_once()
                self.assertFalse(self.output.exists())

    def test_uncertain_reservation_not_retried(self):
        import os
        from reserve_entrypoint import main
        with patch.dict(os.environ,self.env,clear=True), patch("reserve_entrypoint.QuotaLedger") as ledger:
            ledger.return_value.reserve.side_effect=TimeoutError()
            with self.assertRaises(TimeoutError):
                main()
            ledger.return_value.reserve.assert_called_once()
            self.assertFalse(self.output.exists())

    def test_bad_task_id_rejected_by_real_ledger_before_network(self):
        import os
        from reserve_entrypoint import main
        with patch.dict(os.environ,self.env|{"TASK_ID":"../bad"},clear=True), patch("urllib.request.urlopen") as network:
            with self.assertRaisesRegex(ValueError,"invalid task ID"):
                main()
            network.assert_not_called()
            self.assertFalse(self.output.exists())

if __name__=="__main__":
    unittest.main()
