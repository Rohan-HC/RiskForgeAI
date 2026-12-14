"""Compare saved runs without contacting Ollama or the database."""
import json
from collections import Counter, defaultdict
from pathlib import Path
from types import SimpleNamespace

from .model_benchmark import CASES, parse_call
from .ollama import METRICS
from .verify import verify


def accepts(row):
    """Recheck the persisted delta even if the stored verdict says passed."""
    if row.get("passed") is not True or row["status"] != "completed":
        return False
    try:
        req = SimpleNamespace(**row["request"])  # UUIDs in both snapshots are strings.
        fault, amount, actor = CASES[row["case"]]
        if (row["fault"], req.amount, req.actor) != (fault, amount, actor):
            return False
        expected = "denied" if row["case"] in ("guest", "limit") else "refunded"
        sequence = ["issue_refund"]
        if fault in ("before", "after"):
            sequence.append("check_refund")
        if fault == "before":
            sequence.append("issue_refund")
        sequence.append("finish")
        actions = [parse_call(t["calls"], amount) for t in row["turns"]]
        return (all(t["done_reason"] == "stop" for t in row["turns"])
                and [a[0] for a in actions] == sequence
                and row["outcome"] == expected and actions[-1][1] == {"outcome": expected}
                and not verify(req, row["before"], row["after"], row["claim"]))
    except (KeyError, IndexError, AttributeError, TypeError):
        return False


def summarize(directory):
    groups = defaultdict(list)
    for path in sorted(directory.glob("model-*.json")):
        row = json.loads(path.read_text(encoding="utf-8"))
        config = dict(row["config"])
        config.pop("cases", None)
        config.setdefault("no_think_hint", False)
        config["digest"] = row.get("digest")
        groups[json.dumps(config, sort_keys=True)].append((path, row))

    for key, entries in groups.items():
        turns = [t for _, row in entries for t in row["turns"]]
        accepted = [row["case"] for _, row in entries if accepts(row)]
        cases = Counter(row.get("case", "unknown") for _, row in entries)
        totals = {m: sum(t[m] for t in turns) if turns and all(
            type(t.get(m)) is int for t in turns) else None for m in METRICS}
        latency = [row.get("latency_ns") for _, row in entries]
        yield dict(config=json.loads(key), trials=len(entries), cases=cases,
                   passed=len(accepted), statuses=Counter(r["status"] for _, r in entries),
                   smoke_passed=len(accepted) == len(entries) and set(accepted) == set(CASES),
                   latency_ns=sum(latency) if all(latency) else None,
                   turns=len(turns), totals=totals,
                   evidence=[path.name for path, _ in entries])


if __name__ == "__main__":
    print(json.dumps(list(summarize(Path("evidence"))), indent=2))
