"""Synthetic result publisher. No Gemini secret, no merge or release.
Transport is injected; caller must enforce owner authorization and quota policy.
"""
import ast
import hashlib
import re

EXPECTED = {
    "GM-05-add": "def add(a, b): return a + b",
    "GM-05-clamp": "def clamp(x): return min(10, max(0, x))",
}

def publish(task, task_id, raw, digest, base_sha, api):
    if task not in EXPECTED or not re.fullmatch(r"[A-Z0-9-]{8,64}", task_id):
        raise ValueError("invalid task identity")
    if not re.fullmatch(r"[0-9a-f]{40}", base_sha):
        raise ValueError("invalid base SHA")
    if len(raw)>4096 or hashlib.sha256(raw).hexdigest()!=digest:
        raise ValueError("invalid payload digest")
    if ast.dump(ast.parse(raw.decode("utf-8"))) != ast.dump(ast.parse(EXPECTED[task])):
        raise ValueError("unsafe payload")
    branch="gemini-results/"+task_id
    path="tools/gemini/results/"+task_id+".py"
    # Create-only branch. Never reuse a partially published branch automatically.
    api.create_ref(branch,base_sha)
    api.create_file(branch,path,(EXPECTED[task]+"\n").encode())
    return api.create_draft_pr(branch,"main","Synthetic Gemini result "+task_id,
                               "Validated synthetic result. No automatic merge. Task "+task_id)
