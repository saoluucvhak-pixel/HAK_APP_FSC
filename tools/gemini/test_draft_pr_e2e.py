"""Offline tests for the Draft PR end-to-end check (no network)."""
import unittest
import draft_pr_e2e as D

def pr(**over):
    p = {"draft": True, "state": "open", "merged": False, "title": "Synthetic Gemini result E2E-123-1",
         "head": {"ref": "gemini-results/E2E-123-1", "sha": "a" * 40, "repo": {"full_name": D.REPO}}, "base": {"ref": "main"}}
    p.update(over); return p
FILES = [{"filename": "tools/gemini/results/E2E-123-1.py"}]

class Verify(unittest.TestCase):
    def test_exact_draft_pr_passes(self):
        self.assertEqual(D.verify(pr(), FILES, "gemini-results/E2E-123-1", "a" * 40, "E2E-123-1"), [])
    def test_each_deviation_is_reported(self):
        cases = [(pr(draft=False), "not draft"), (pr(state="closed"), "not open"), (pr(merged=True), "merged"),
                 (pr(base={"ref": "dev"}), "base"), (pr(head={"ref": "x", "sha": "a" * 40, "repo": {"full_name": D.REPO}}), "head branch"),
                 (pr(head={"ref": "gemini-results/E2E-123-1", "sha": "b" * 40, "repo": {"full_name": D.REPO}}), "head sha"),
                 (pr(head={"ref": "gemini-results/E2E-123-1", "sha": "a" * 40, "repo": {"full_name": "fork/x"}}), "head repo"),
                 (pr(title="other"), "title task id")]
        for p, want in cases:
            self.assertIn(want, D.verify(p, FILES, "gemini-results/E2E-123-1", "a" * 40, "E2E-123-1"))
        self.assertIn("files", D.verify(pr(), FILES + [{"filename": "src/main.js"}], "gemini-results/E2E-123-1", "a" * 40, "E2E-123-1"))

class Identity(unittest.TestCase):
    def test_task_id_unique_per_run_attempt(self):
        self.assertEqual(D.task_id_for("47952184995", "1"), "E2E-47952184995-1")
        self.assertNotEqual(D.task_id_for("12345", "1"), D.task_id_for("12345", "2"))
        with self.assertRaises(ValueError): D.task_id_for("1", "1")   # quá ngắn so với định dạng Task ID
        for bad in [("../x", "1"), ("1", "x"), ("", "1")]:
            with self.assertRaises(ValueError): D.task_id_for(*bad)
    def test_cleanup_limited_to_e2e_branches(self):
        t = D.E2ETransport("dummy", D.REPO)
        for b in ["main", "gemini-results/TASK-0001", "chatgpt/fsc-v33-backup-journal", "gemini-results/E2E-1-1/../main"]:
            with self.assertRaises(ValueError): t.delete_branch(b)
            with self.assertRaises(ValueError): t.branch_sha(b)
    def test_wrong_repository_rejected(self):
        with self.assertRaises(ValueError): D.E2ETransport("dummy", "other/repo")

if __name__ == "__main__":
    unittest.main()
