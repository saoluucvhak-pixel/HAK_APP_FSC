import base64
import json
import re
import urllib.request

class GitHubTransport:
    def __init__(self, token, repo):
        if repo!="saoluucvhak-pixel/HAK_APP_FSC" or not token:
            raise ValueError("invalid repository or credential")
        self.token=token
        self.root="https://api.github.com/repos/"+repo
    def request(self, path, body, method="POST"):
        req=urllib.request.Request(self.root+path,data=json.dumps(body).encode(),method=method,
            headers={"Authorization":"Bearer "+self.token,"Accept":"application/vnd.github+json","Content-Type":"application/json"})
        # No automatic retry after an ambiguous write.
        with urllib.request.urlopen(req,timeout=20) as response:
            if response.status!=201:
                raise RuntimeError("unexpected create response")
            return json.load(response)
    def create_ref(self, branch, sha):
        if not re.fullmatch(r"gemini-results/[A-Z0-9-]{8,64}",branch):
            raise ValueError("invalid branch")
        return self.request("/git/refs",{"ref":"refs/heads/"+branch,"sha":sha})
    def create_file(self, branch, path, content):
        tid=branch.removeprefix("gemini-results/")
        if not re.fullmatch(r"[A-Z0-9-]{8,64}",tid) or path!="tools/gemini/results/"+tid+".py":
            raise ValueError("invalid path")
        return self.request("/contents/"+path,{"branch":branch,"message":"Synthetic result "+tid,"content":base64.b64encode(content).decode()},"PUT")
    def create_draft_pr(self, branch, base, title, body):
        if base!="main" or not re.fullmatch(r"gemini-results/[A-Z0-9-]{8,64}",branch):
            raise ValueError("invalid PR target")
        return self.request("/pulls",{"head":branch,"base":base,"title":title,"body":body,"draft":True})
