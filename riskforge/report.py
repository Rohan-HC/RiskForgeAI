"""Offline replay of exported comparisons. No inference or database connection."""
import argparse
from pathlib import Path
from uuid import UUID
import json

from .assurance import Policy, compare, decide
from .ollama import save
from .scenarios import MODES


def report(exp):
    plan = exp["metadata"]["plan"]
    scoped = Policy(required=plan["cases"], min_repeats=plan["repeats"])
    return {
        "experiment": exp["id"],
        "metrics": compare(exp).model_dump(),
        "default": [decide(exp, m).model_dump() for m in MODES],
        "plan_scope": [decide(exp, m, scoped).model_dump() for m in MODES],
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("ids", type=UUID, nargs="+")
    for uid in cli.parse_args().ids:
        path = Path("evidence") / f"comparison-{uid}.json"
        result = report(json.loads(path.read_text(encoding="utf-8")))
        save(path.with_name(f"report-{uid}.json"), result)
        for scope in ("default", "plan_scope"):
            for d in result[scope]:
                print(uid, scope, d["mode"], d["verdict"], d["reasons"])
