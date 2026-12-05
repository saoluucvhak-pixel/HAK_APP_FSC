import unittest
import hashlib
import io
import json
from unittest.mock import patch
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

if __name__=="__main__":
    unittest.main()
