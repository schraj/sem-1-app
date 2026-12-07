#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["pyyaml>=6"]
# ///
"""Every entry of e2e/parity-exceptions.yaml must be approved by the reviewer, not by its author: its `approval` URL
must name a pull-request review that exists, is APPROVED, and is by a login in REVIEWER_LOGINS (never AGENT_LOGINS).

  GH_TOKEN=… REVIEWER_LOGINS=login[,login] uv run ci/check-exception-approvals.py [e2e/parity-exceptions.yaml]
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import yaml

URL = re.compile(r"^https://github\.com/([\w.-]+)/([\w.-]+)/pull/(\d+)#pullrequestreview-(\d+)$")


def main() -> int:
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "e2e/parity-exceptions.yaml")
    reviewers = {s.strip() for s in os.environ.get("REVIEWER_LOGINS", "").split(",") if s.strip()}
    entries = (yaml.safe_load(path.read_text(encoding="utf-8")) or {}).get("exceptions") or []
    if entries and not reviewers:
        print("error: REVIEWER_LOGINS is empty; no approval can be accepted")
        return 1
    bad = 0
    for ex in entries:
        test, url = ex.get("test"), str(ex.get("approval") or "")
        m = URL.match(url)
        if not m:
            print(f"error: {test}: approval is not a pull-request review URL: {url!r}")
            bad += 1
            continue
        owner, repo, pr, rid = m.groups()
        r = subprocess.run(["gh", "api", f"repos/{owner}/{repo}/pulls/{pr}/reviews/{rid}"], capture_output=True, text=True)
        if r.returncode:
            print(f"error: {test}: review {url} not found ({r.stderr.strip()})")
            bad += 1
            continue
        review = json.loads(r.stdout)
        who, state = review.get("user", {}).get("login"), review.get("state")
        if who not in reviewers or state != "APPROVED":
            print(f"error: {test}: review {url} is {state} by {who}; it must be APPROVED by one of {sorted(reviewers)}")
            bad += 1
    print(f"exception approvals: {len(entries) - bad} of {len(entries)} approved by the reviewer")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
