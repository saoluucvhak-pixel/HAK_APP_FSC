import unittest
import hashlib
import io
import json
from unittest.mock import patch, call
from publish_result import publish
from github_transport import GitHubTransport

class Response(io.BytesIO):
    status=201

class Tests(unittest.TestCase):
    def setUp(self):
        self.api=GitHubTransport("fake","saoluucvhak-pixel/HAK_APP_FSC")
        self.raw=b"def add(a, b): return a + b"
    def invoke(self,raw=None,digest=None):
        raw=self.raw if raw is None else raw
        return publish("GM-05-add","TEST-0001",raw,digest or hashlib.sha256(raw).hexdigest(),"a"*40,self.api)
    def test_draft(self):
        with patch("urllib.request.urlopen",side_effect=[Response(b"{}"),Response(b"{}"),Response(b'{"number":1}')]) as req:
            self.assertEqual(self.invoke()["number"],1)
            calls=[c.args[0] for c in req.call_args_list]
            self.assertEqual(len(calls),3)
            self.assertTrue(calls[0].full_url.endswith("/git/refs"))
            self.assertTrue(calls[1].full_url.endswith("/contents/tools/gemini/results/TEST-0001.py"))
            self.assertEqual(json.loads(calls[2].data)["draft"],True)
            self.assertEqual(json.loads(calls[2].data)["base"],"main")
    def test_unsafe(self):
        with patch("urllib.request.urlopen") as req:
            with self.assertRaises(ValueError): self.invoke(b"import os")
            with self.assertRaises(ValueError): self.invoke(digest="0"*64)
            req.assert_not_called()
    def test_no_retry(self):
        with patch("urllib.request.urlopen",side_effect=TimeoutError()) as req:
            with self.assertRaises(TimeoutError): self.invoke()
            self.assertEqual(req.call_count,1)
    def test_scope(self):
        with patch("urllib.request.urlopen") as req:
            with self.assertRaises(ValueError): self.api.create_ref("main","a"*40)
            with self.assertRaises(ValueError): self.api.create_file("gemini-results/TEST-0001",".github/workflows/x.yml",b"x")
            req.assert_not_called()

class PublicationEntrypointTests(unittest.TestCase):
    def setUp(self):
        import base64
        raw=b"def add(a, b): return a + b"
        self.env=dict(GITHUB_REPOSITORY="saoluucvhak-pixel/HAK_APP_FSC",
                      GITHUB_REF="refs/heads/main",GITHUB_ACTOR_ID="307011516",
                      GITHUB_RUN_ATTEMPT="1",GITHUB_RUN_ID="123",GITHUB_SHA="a"*40,
                      TASK="GM-05-add",TASK_ID="TEST-0001",GH_TOKEN="fake",
                      CODE=base64.b64encode(raw).decode(),DIGEST=hashlib.sha256(raw).hexdigest())

    def test_owner_only_and_no_replay(self):
        import os
        from publish_entrypoint import main
        for key,value in (("GITHUB_REPOSITORY","other/repo"),
                          ("GITHUB_REF","refs/heads/feature"),
                          ("GITHUB_ACTOR_ID","1"),("GITHUB_RUN_ATTEMPT","2")):
            with self.subTest(key=key), patch.dict(os.environ,self.env|{key:value},clear=True), patch("urllib.request.urlopen") as network:
                with self.assertRaisesRegex(SystemExit,"DENIED"):
                    main()
                network.assert_not_called()

    def test_invalid_payload_never_writes(self):
        import os
        from publish_entrypoint import main
        for key,value,error in (("TASK_ID","../bad",ValueError),("DIGEST","0"*64,ValueError),
                                ("TASK","unknown",ValueError),("CODE","x"*5465,SystemExit)):
            with self.subTest(key=key), patch.dict(os.environ,self.env|{key:value},clear=True), patch("urllib.request.urlopen") as network:
                with self.assertRaises(error):
                    main()
                network.assert_not_called()

    def test_draft_confirmation_required(self):
        import os
        import contextlib
        from publish_entrypoint import main
        for result in ({"number":4,"draft":False},{"number":4},{"draft":True},{"number":True,"draft":True},{"number":0,"draft":True}):
            with self.subTest(result=result), patch.dict(os.environ,self.env,clear=True), patch("publish_entrypoint.publish",return_value=result) as publisher, patch("publish_entrypoint.audit") as audit:
                with self.assertRaisesRegex(RuntimeError,"Draft PR not confirmed"):
                    main()
                publisher.assert_called_once()
                self.assertEqual(audit.call_args_list,[call("VALIDATED","PUBLISHING",{"digest":self.env["DIGEST"]}),call("PUBLISHING","AMBIGUOUS",{"reason":"publication not confirmed; reconcile without retry"})])
        capture=io.StringIO()
        with patch.dict(os.environ,self.env,clear=True), patch("publish_entrypoint.publish",return_value={"number":4,"draft":True}) as publisher, patch("publish_entrypoint.audit") as audit, contextlib.redirect_stdout(capture):
            main()
            publisher.assert_called_once()
            self.assertEqual(audit.call_args_list,[call("VALIDATED","PUBLISHING",{"digest":self.env["DIGEST"]}),call("PUBLISHING","DRAFT_CREATED",{"pr_number":4})])
        self.assertIn("draft_pr=4 task_id=TEST-0001",capture.getvalue())

    def test_partial_publication_never_retries(self):
        import os
        from publish_entrypoint import main
        for replies in ([Response(b"{}"),TimeoutError()],
                        [Response(b"{}"),Response(b"{}"),TimeoutError()]):
            with patch.dict(os.environ,self.env,clear=True), patch("urllib.request.urlopen",side_effect=replies) as network, patch("publish_entrypoint.audit") as audit:
                with self.assertRaises(TimeoutError):
                    main()
                self.assertEqual(network.call_count,len(replies))
                self.assertEqual(audit.call_args_list,[call("VALIDATED","PUBLISHING",{"digest":self.env["DIGEST"]}),call("PUBLISHING","AMBIGUOUS",{"reason":"publication not confirmed; reconcile without retry"})])

    def test_unconfirmed_claim_never_creates_branch(self):
        import os
        from publish_entrypoint import main
        for failure in (ValueError("wrong digest"),TimeoutError(),RuntimeError("write unconfirmed")):
            with self.subTest(failure=failure),patch.dict(os.environ,self.env,clear=True),patch("publish_entrypoint.audit",side_effect=failure) as audit,patch("publish_entrypoint.publish") as publisher,patch("urllib.request.urlopen") as network:
                with self.assertRaises(type(failure)):
                    main()
                audit.assert_called_once_with("VALIDATED","PUBLISHING",{"digest":self.env["DIGEST"]})
                publisher.assert_not_called()
                network.assert_not_called()

    def test_confirmation_audit_failure_never_retries_publication(self):
        import os
        from publish_entrypoint import main
        with patch.dict(os.environ,self.env,clear=True),patch("publish_entrypoint.audit",side_effect=[{},TimeoutError()]) as audit,patch("publish_entrypoint.publish",return_value={"number":4,"draft":True}) as publisher:
            with self.assertRaises(TimeoutError):
                main()
            publisher.assert_called_once()
            self.assertEqual(audit.call_count,2)

if __name__=="__main__":
    unittest.main()
