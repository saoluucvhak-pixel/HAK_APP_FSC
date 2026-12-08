"""Kiểm thử OFFLINE (không gọi mạng, không cần khóa thật) cho generate_entrypoint và live_switch."""
import datetime, io, json, os, sys, tempfile, unittest, urllib.error
from unittest.mock import patch
sys.path.insert(0, os.path.dirname(__file__))
import generate_entrypoint as G
import live_switch as L

KEY = "AIzaFAKE-KEY-ONLY-FOR-OFFLINE-TEST-123"
OK = {"candidates": [{"content": {"parts": [{"text": "def add(a, b): return a + b"}]}}]}


def http(code, quota_ids=(), value=None):
    v = [{"quotaId": q} for q in quota_ids]
    if value is not None:
        for x in v:
            x["quotaValue"] = str(value)
    body = json.dumps({"error": {"details": [{"violations": v}]}}).encode()
    return urllib.error.HTTPError("https://example.invalid", code, "err", {}, io.BytesIO(body))


class Script:
    def __init__(self, *steps):
        self.steps, self.calls = list(steps), []

    def __call__(self, model, prompt, key):
        self.calls.append((model, prompt))
        s = self.steps.pop(0)
        if isinstance(s, BaseException):
            raise s
        return s


class Generate(unittest.TestCase):
    def test_success_one_call(self):
        c = Script(OK)
        code, n = G.generate("GM-05-add", G.ALLOWED_MODELS[0], KEY, call=c, sleep=lambda s: None)
        self.assertEqual((code, n), ("def add(a, b): return a + b", 1))
        self.assertEqual(c.calls[0][1], G.PROMPTS["GM-05-add"])

    def test_per_minute_429_retried_with_backoff_then_ok(self):
        waits = []
        c = Script(http(429, ["GenerateRequestsPerMinutePerProjectPerModel-FreeTier"]), OK)
        code, n = G.generate("GM-05-add", G.ALLOWED_MODELS[0], KEY, call=c, sleep=waits.append, max_calls=3)
        self.assertEqual(n, 2); self.assertEqual(waits, [65])

    def test_retry_bounded_by_budget(self):
        pm = lambda: http(429, ["GenerateRequestsPerMinutePerProjectPerModel"])
        c = Script(pm(), pm(), pm(), OK)
        with self.assertRaises(SystemExit) as cm:
            G.generate("GM-05-add", G.ALLOWED_MODELS[0], KEY, call=c, sleep=lambda s: None, max_calls=3)
        self.assertLessEqual(len(c.calls), 3); self.assertIn("HTTP 429", str(cm.exception))
        c1 = Script(pm(), OK)
        with self.assertRaises(SystemExit):
            G.generate("GM-05-add", G.ALLOWED_MODELS[0], KEY, call=c1, sleep=lambda s: None, max_calls=1)
        self.assertEqual(len(c1.calls), 1)

    def test_never_retried(self):
        for err in (http(429, ["GenerateRequestsPerDayPerProjectPerModel"]), http(429, ["PerMinute"], value=0), http(429, []),
                    http(400), http(403), http(500), http(503), TimeoutError(), urllib.error.URLError("down")):
            c = Script(err, OK)
            with self.assertRaises(SystemExit) as cm:
                G.generate("GM-05-add", G.ALLOWED_MODELS[0], KEY, call=c, sleep=lambda s: self.fail("slept"), max_calls=3)
            self.assertEqual(len(c.calls), 1, repr(err))
            self.assertNotIn(KEY, str(cm.exception))

    def test_allowlists(self):
        for task, model, key in (("GM-99", G.ALLOWED_MODELS[0], KEY), ("GM-05-add", "models/gemini-2.5-pro", KEY), ("GM-05-add", G.ALLOWED_MODELS[0], "")):
            c = Script(OK)
            with self.assertRaises(SystemExit):
                G.generate(task, model, key, call=c)
            self.assertEqual(c.calls, [])
        for bad in (0, 4, -1, "3"):
            with self.assertRaises(SystemExit):
                G.generate("GM-05-add", G.ALLOWED_MODELS[0], KEY, call=Script(OK), max_calls=bad)

    def test_output_limits_and_malformed(self):
        big = {"candidates": [{"content": {"parts": [{"text": "x" * 4097}]}}]}
        for resp in (big, {}, {"candidates": []}):
            with self.assertRaises(SystemExit):
                G.generate("GM-05-add", G.ALLOWED_MODELS[0], KEY, call=Script(resp))

    def test_key_not_leaked_even_if_error_text_contains_it(self):
        class Boom(OSError):
            def __str__(self): return "connect failed key=" + KEY
        with self.assertRaises(SystemExit) as cm:
            G.generate("GM-05-add", G.ALLOWED_MODELS[0], KEY, call=Script(Boom()))
        self.assertNotIn(KEY, str(cm.exception))

    def test_main_requires_reservation_and_writes_outputs(self):
        with tempfile.NamedTemporaryFile("r+", delete=False) as f:
            out = f.name
        try:
            with patch.dict(os.environ, {"TASK": "GM-05-add", "GEMINI_API_KEY": KEY, "GITHUB_OUTPUT": out}, clear=True):
                with self.assertRaises(SystemExit):
                    G.main()
            with patch.dict(os.environ, {"TASK": "GM-05-add", "GEMINI_API_KEY": KEY, "GITHUB_OUTPUT": out, "LOCAL_RESERVED": "true", "GEMINI_MAX_RUN_CALLS": "2"}, clear=True), \
                    patch.object(G, "_default_call", Script(OK)), patch("sys.stdout", new_callable=io.StringIO) as so:
                G.main()
                self.assertNotIn(KEY, so.getvalue())
            txt = open(out).read()
            self.assertIn("api_calls=1", txt); self.assertIn("model=models/gemini-3.5-flash-lite", txt); self.assertNotIn(KEY, txt)
        finally:
            os.unlink(out)


class Switch(unittest.TestCase):
    T = datetime.date(2026, 12, 8)

    def test_default_closed(self):
        self.assertFalse(L.evaluate({}, self.T)[0])

    def test_all_keys_required(self):
        good = {"GEMINI_LIVE": "on", "GEMINI_QUOTA_VERIFIED_UNTIL": "2026-12-10", "GEMINI_MAX_RUN_CALLS": "3"}
        self.assertTrue(L.evaluate(good, self.T)[0])
        for change in ({"GEMINI_LIVE": "ON"}, {"GEMINI_LIVE": "true"}, {"GEMINI_QUOTA_VERIFIED_UNTIL": "2026-12-07"},
                       {"GEMINI_QUOTA_VERIFIED_UNTIL": "2027-01-01"}, {"GEMINI_QUOTA_VERIFIED_UNTIL": "x"},
                       {"GEMINI_MAX_RUN_CALLS": "0"}, {"GEMINI_MAX_RUN_CALLS": "4"}, {"GEMINI_MAX_RUN_CALLS": "-1"}, {"GEMINI_MAX_RUN_CALLS": ""}):
            self.assertFalse(L.evaluate({**good, **change}, self.T)[0], change)

    def test_writes_false_by_default(self):
        with tempfile.NamedTemporaryFile("r+", delete=False) as f:
            out = f.name
        try:
            with patch.dict(os.environ, {"GITHUB_OUTPUT": out}, clear=True), patch("sys.stdout", new_callable=io.StringIO):
                L.main()
            self.assertEqual(open(out).read(), "provider_authorized=false\n")
        finally:
            os.unlink(out)


if __name__ == "__main__":
    unittest.main()
