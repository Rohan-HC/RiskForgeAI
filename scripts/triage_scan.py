"""Run Gitleaks in memory. Never print matches or save unredacted reports."""
import json
import re
import subprocess
from functools import cache
from pathlib import Path
from uuid import UUID


@cache
def recording(commit, name):
    if commit:
        if not re.fullmatch("[0-9a-f]{40}", commit):
            raise ValueError("Unexpected revision")
        source = subprocess.check_output(["git", "show", f"{commit}:frontend/public/recordings/{name}"])
    else:
        source = (Path("frontend/out/recordings") / name).read_bytes()
    data = json.loads(source)
    keys = {refund["retry_key"] for trial in data["record"]["trials"]
            for stage in ("before", "after") for refund in trial[stage]["refunds"]}
    return source.decode().strip(), keys


def expected(item):
    name = Path(item["File"]).name
    if (item["RuleID"] != "generic-api-key" or not re.fullmatch(r"[0-9a-f-]{36}\.json", name)
            or item["StartLine"] != 1 or item["EndLine"] != 1):
        return False
    path = item["File"].replace("\\", "/")
    if not path.endswith("/recordings/" + name) and path != "recordings/" + name:
        return False
    line, keys = recording(item.get("Commit"), name)
    # Directory mode can report chunk-relative columns for large minified files.
    hit = item["Match"]
    if hit not in line:
        return False
    match = re.fullmatch(r'retry_key":"([0-9a-f-]{36})"', hit)
    if not match or match[1] not in keys:
        return False
    return UUID(match[1]).version == 4


if __name__ == "__main__":
    executable = Path("evidence/gitleaks.exe")
    for args in (["git", "--log-opts=--all --reflog -m", "."], ["dir", "frontend/out"]):
        result = subprocess.run([str(executable) if executable.exists() else "gitleaks",
                                 *args, "--report-path", "-", "--report-format", "json"],
                                capture_output=True)
        if result.returncode not in (0, 1) or not result.stdout:
            raise SystemExit("Scanner error")
        findings = json.loads(result.stdout)
        if result.returncode and not findings:
            raise SystemExit("Missing scan findings")
        other = [item for item in findings if not expected(item)]
        print(args[0], len(findings), "matches,", len(other), "require review")
        if other:
            for item in other[:10]:
                print(item["RuleID"], Path(item["File"]).name, item["StartLine"])
            raise SystemExit(1)
