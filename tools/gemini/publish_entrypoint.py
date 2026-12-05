"""Trusted publication entrypoint; invoked only by separately authorized job."""
import os
import base64
from publish_result import publish, validate_payload
from github_transport import GitHubTransport
from audit_entrypoint import audit

def main():
    e=os.environ
    if e.get("GITHUB_REPOSITORY")!="saoluucvhak-pixel/HAK_APP_FSC" or e.get("GITHUB_REF")!="refs/heads/main":
        raise SystemExit("DENIED: repository or ref")
    if e.get("GITHUB_ACTOR_ID")!="307011516" or e.get("GITHUB_RUN_ATTEMPT")!="1":
        raise SystemExit("DENIED: owner or replay")
    if len(e["CODE"])>5464:
        raise SystemExit("DENIED: oversized output")
    raw=base64.b64decode(e["CODE"],validate=True)
    validate_payload(e["TASK"],e["TASK_ID"],raw,e["DIGEST"],e["GITHUB_SHA"])
    api=GitHubTransport(e["GH_TOKEN"],e["GITHUB_REPOSITORY"])
    # Compare-and-swap the durable state before any branch or PR creation.
    # A lost or conflicting claim response must not start publication.
    audit("VALIDATED","PUBLISHING",{"digest":e["DIGEST"]})
    try:
        result=publish(e["TASK"],e["TASK_ID"],raw,e["DIGEST"],e["GITHUB_SHA"],api)
        if not isinstance(result,dict) or result.get("draft") is not True or type(result.get("number")) is not int or result["number"]<=0:
            raise RuntimeError("Draft PR not confirmed")
    except Exception:
        # May have created a branch, file or PR: never repeat publication automatically.
        audit("PUBLISHING","AMBIGUOUS",{"reason":"publication not confirmed; reconcile without retry"})
        raise
    audit("PUBLISHING","DRAFT_CREATED",{"pr_number":result["number"]})
    print("draft_pr="+str(result["number"])+" task_id="+e["TASK_ID"])

if __name__=="__main__":
    main()
