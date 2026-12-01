"""Open/update/close `scraper-broken` issues from data/status.json.

Runs in the harvest workflow after the fetch step. A stale series gets an open
issue (or a comment on the existing one); a recovered series has its issue
closed. Uses the gh CLI with GH_TOKEN. Never modifies data/.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pipelines import core

REPO = os.environ.get("GITHUB_REPOSITORY", "gunnaroi/hagbert")
LABEL = "scraper-broken"


def gh(*args: str, body: str | None = None) -> str:
    cmd = ["gh", *args, "--repo", REPO]
    return subprocess.run(cmd, capture_output=True, text=True, input=body, check=True).stdout


def main() -> int:
    subprocess.run(["gh", "label", "create", LABEL, "--color", "E8892B",
                    "--description", "A source failed; the series is stale, good data untouched",
                    "--repo", REPO], capture_output=True, check=False)
    status = core.read_status().get("series", {})
    run_url = os.environ.get("RUN_URL", "")
    out = gh("issue", "list", "--state", "open", "--label", LABEL,
             "--json", "number,title", "--limit", "200")
    open_issues = {}
    for line in out.splitlines():
        if line.strip():
            issue = json.loads(line)
            open_issues[issue["title"]] = issue["number"]
    for sid, entry in sorted(status.items()):
        title = f"{LABEL}: {sid}"
        if entry.get("status") == "stale":
            body = (f"Series `{sid}` is stale — good data is untouched (AGENTS.md rule 3).\n\n"
                    f"Error: {entry.get('error', '')}\nFailed at: {entry.get('failed_at', '')}\n"
                    f"Workflow run: {run_url}\n")
            if title in open_issues:
                gh("issue", "comment", str(open_issues[title]), "--body", body)
                print(f"commented on #{open_issues[title]} {title}")
            else:
                gh("issue", "create", "--title", title, "--body", body, "--label", LABEL)
                print(f"opened issue: {title}")
        elif title in open_issues:
            gh("issue", "close", str(open_issues[title]), "--comment",
               f"Recovered: `{sid}` is ok again (last period {entry.get('last_period')}).")
            print(f"closed #{open_issues[title]} {title}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
