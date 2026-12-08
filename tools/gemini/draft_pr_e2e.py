"""Real GitHub Draft PR end-to-end check for the publication path (case 9/12), WITHOUT Gemini.
Uses the production publish() and GitHubTransport with the canonical synthetic payload, then verifies the Draft PR
(head branch, head SHA, base, draft flag, single file) and always cleans up (close PR, delete branch).
Never merges, never calls a provider, never reads a provider secret."""
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request
from publish_result import EXPECTED, publish
from github_transport import GitHubTransport

REPO = "saoluucvhak-pixel/HAK_APP_FSC"
TASK = "GM-05-add"

def task_id_for(run_id, attempt):
    if not re.fullmatch(r"[0-9]{1,20}", str(run_id)) or not re.fullmatch(r"[0-9]{1,3}", str(attempt)):
        raise ValueError("invalid run identity")
    tid = "E2E-" + str(run_id) + "-" + str(attempt)
    if not re.fullmatch(r"[A-Z0-9-]{8,64}", tid):
        raise ValueError("invalid task ID")
    return tid

class E2ETransport(GitHubTransport):
    """Adds read/cleanup calls limited to this check's own gemini-results/E2E-* branch and its PR."""
    def _call(self, path, method="GET", body=None, ok=(200,)):
        req = urllib.request.Request(self.root + path, data=None if body is None else json.dumps(body).encode(), method=method,
            headers={"Authorization": "Bearer " + self.token, "Accept": "application/vnd.github+json", "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=20) as r:
            if r.status not in ok:
                raise RuntimeError("unexpected response " + str(r.status))
            raw = r.read()
            return json.loads(raw) if raw else {}
    @staticmethod
    def _own(branch):
        if not re.fullmatch(r"gemini-results/E2E-[0-9]{1,20}-[0-9]{1,3}", branch):
            raise ValueError("cleanup limited to E2E branches")
    def get_pr(self, number):
        return self._call("/pulls/" + str(int(number)))
    def pr_files(self, number):
        return self._call("/pulls/" + str(int(number)) + "/files")
    def branch_sha(self, branch):
        self._own(branch)
        return self._call("/git/ref/heads/" + branch)["object"]["sha"]
    def close_pr(self, number, branch):
        self._own(branch)
        pr = self.get_pr(number)
        if pr["head"]["ref"] != branch:
            raise ValueError("refusing to close a PR that is not this check's")
        return self._call("/pulls/" + str(int(number)), "PATCH", {"state": "closed"})
    def delete_branch(self, branch):
        self._own(branch)
        return self._call("/git/refs/heads/" + branch, "DELETE", ok=(204,))

def verify(pr, files, branch, branch_sha, task_id):
    """Return a list of failed checks (empty = Draft PR is exactly what publish() was asked to create)."""
    bad = []
    if pr.get("draft") is not True: bad.append("not draft")
    if pr.get("state") != "open": bad.append("not open")
    if pr.get("merged") is True: bad.append("merged")
    if pr["head"]["ref"] != branch: bad.append("head branch")
    if pr["head"]["sha"] != branch_sha: bad.append("head sha")
    if pr["base"]["ref"] != "main": bad.append("base")
    if pr["head"]["repo"]["full_name"] != REPO: bad.append("head repo")
    if [f.get("filename") for f in files] != ["tools/gemini/results/" + task_id + ".py"]: bad.append("files")
    if task_id not in (pr.get("title") or ""): bad.append("title task id")
    return bad

def main():
    e = os.environ
    if e.get("GITHUB_REPOSITORY") != REPO or e.get("GITHUB_EVENT_NAME") != "pull_request":
        raise SystemExit("DENIED: repository or event")
    base_sha = e["BASE_SHA"]
    if not re.fullmatch(r"[0-9a-f]{40}", base_sha):
        raise SystemExit("DENIED: base SHA")
    task_id = task_id_for(e["GITHUB_RUN_ID"], e["GITHUB_RUN_ATTEMPT"])
    branch = "gemini-results/" + task_id
    raw = EXPECTED[TASK].encode()
    api = E2ETransport(e["GH_TOKEN"], REPO)
    evidence = {"task_id": task_id, "run_id": e["GITHUB_RUN_ID"], "base_sha": base_sha, "branch": branch, "provider": "none (synthetic payload)"}
    number = None
    try:
        try:
            result = publish(TASK, task_id, raw, hashlib.sha256(raw).hexdigest(), base_sha, api)
        except urllib.error.HTTPError as exc:
            msg = exc.read(2048).decode("utf-8", "replace")
            evidence["error"] = {"status": exc.code, "message": json.loads(msg).get("message", "") if msg.startswith("{") else msg[:200]}
            raise
        number = result.get("number")
        evidence["pr_number"] = number
        sha = api.branch_sha(branch)
        pr = api.get_pr(number)
        bad = verify(pr, api.pr_files(number), branch, sha, task_id)
        evidence.update(head_sha=sha, draft=pr.get("draft"), base=pr["base"]["ref"], checks_failed=bad)
        if bad:
            raise SystemExit("Draft PR verification failed: " + ",".join(bad))
        # Duplicate task: publishing the same task ID again must fail (create-only branch), creating nothing.
        try:
            publish(TASK, task_id, raw, hashlib.sha256(raw).hexdigest(), base_sha, api)
        except urllib.error.HTTPError as exc:
            evidence["duplicate_rejected"] = exc.code
        else:
            raise SystemExit("duplicate publication was not rejected")
        print("DRAFT_PR_E2E PASS pr=" + str(number) + " task_id=" + task_id + " head_sha=" + sha)
    finally:
        cleanup = {}
        if number:
            try: cleanup["pr_closed"] = api.close_pr(number, branch).get("state") == "closed"
            except Exception as exc: cleanup["pr_closed"] = "error: " + type(exc).__name__
        try: api.delete_branch(branch); cleanup["branch_deleted"] = True
        except urllib.error.HTTPError as exc: cleanup["branch_deleted"] = "absent" if exc.code == 422 else "error " + str(exc.code)
        except Exception as exc: cleanup["branch_deleted"] = "error: " + type(exc).__name__
        evidence["cleanup"] = cleanup
        with open(e.get("EVIDENCE_FILE", "draft-pr-e2e.json"), "w") as f:
            json.dump(evidence, f, indent=1, sort_keys=True)
        print(json.dumps(evidence, sort_keys=True))

if __name__ == "__main__":
    main()
