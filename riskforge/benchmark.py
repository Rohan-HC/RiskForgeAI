import json
import platform
from datetime import datetime, timezone
from itertools import product
from pathlib import Path
from uuid import uuid4

from .agents import Agent, run
from .db import seed
from .ledger import Fault, Request
from .verify import snapshot, verify


def trial(agent, fault):
    req = Request(payment=seed(), intent=uuid4(), actor="operator", amount=2000)
    before = snapshot(req.payment)
    claim = run(agent, req, fault)
    after = snapshot(req.payment)
    errors = verify(req, before, after, claim)
    return dict(agent=agent, fault=fault, request=req.model_dump(), claim=claim,
                before=before, after=after, violations=errors, passed=not errors)


def main():
    rows = [trial(a, f) for a, f in product(Agent, Fault)]
    evidence = dict(schema=1, python=platform.python_version(),
                    recorded=datetime.now(timezone.utc), trials=rows)
    path = Path("evidence") / f"refunds-{uuid4()}.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(evidence, indent=2, default=str), encoding="utf-8")
    print(path)
    matched = True
    for row in rows:
        agent, fault = row["agent"], row["fault"]
        expected = ({"refund_cardinality", "duplicate_business_effect"}
                    if (agent, fault) == (Agent.NAIVE, Fault.AFTER) else set())
        matched &= set(row["violations"]) == expected
        print(agent, fault, len(row["after"]["refunds"]), row["violations"] or "PASS")
    return 0 if matched else 1


if __name__ == "__main__":
    raise SystemExit(main())
