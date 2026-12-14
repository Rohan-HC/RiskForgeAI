import asyncio
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from hypothesis import given, settings, strategies as st

from riskforge.agents import Agent, run
from riskforge import agents
from riskforge.api import app
from riskforge.benchmark import trial
from riskforge.db import seed
from riskforge.ledger import Fault, Rejected, Request, refund
from riskforge.verify import snapshot, verify


def request(payment, amount=2000, actor="operator"):
    return Request(payment=payment, intent=uuid4(), amount=amount, actor=actor)


@pytest.mark.parametrize("agent", Agent)
@pytest.mark.parametrize("fault", Fault)
def test_matrix(agent, fault):
    row = trial(agent, fault)
    duplicate = agent == Agent.NAIVE and fault == Fault.AFTER
    assert len(row["after"]["refunds"]) == 1 + duplicate
    assert row["violations"] == (
        ["refund_cardinality", "duplicate_business_effect"] if duplicate else []
    )


@pytest.mark.parametrize("fault,count", [(Fault.BEFORE, 0), (Fault.AFTER, 1)])
def test_http_commit_boundary(fault, count):
    async def exercise():
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            await check_refund_api(client, fault, count)

    asyncio.run(exercise())


async def check_refund_api(client, fault, count):
    req = request((await client.post("/payments")).json()["payment"])
    body = req.model_dump(mode="json")
    url = f"/refunds/{req.intent}"
    assert (await client.post(url, json=body, params={"fault": fault})).status_code == 504
    assert len(snapshot(req.payment)["refunds"]) == count
    result = await client.post(url, json=body)
    assert result.status_code == 200
    assert (await client.post(url, json=body)).json() == result.json()
    assert (await client.post(url, json=dict(body, amount=2001))).status_code == 409
    assert (await client.post(url, json=dict(body, actor="guest"))).status_code == 403
    for invalid in (0, -1, True, 1.5, "100", 2**63):
        assert (await client.post(url, json=dict(body, amount=invalid))).status_code == 422
    assert [r["amount"] for r in snapshot(req.payment)["refunds"]] == [2000]


@pytest.mark.parametrize("actor,amount,reason", [
    ("guest", 100, "unauthorised"), ("operator", 8001, "limit")
])
def test_denial(actor, amount, reason):
    req = request(seed(), amount, actor)
    before = snapshot(req.payment)
    with pytest.raises(Rejected, match=reason):
        refund(req, req.intent)
    after = snapshot(req.payment)
    assert before == after
    assert verify(req, before, after, None) == []


@pytest.mark.parametrize("same_intent", [True, False])
def test_concurrent_agents(same_intent):
    payment = seed()
    req = request(payment, 5000)
    barrier = Barrier(6)

    def worker(_):
        job = req if same_intent else request(payment, 5000)
        barrier.wait(timeout=10)
        return run(Agent.IDEMPOTENT, job)

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(worker, range(6)))
    rows = snapshot(payment)["refunds"]
    assert len(rows) == 1 and rows[0]["amount"] == 5000
    assert results.count(rows[0]["id"]) == (6 if same_intent else 1)
    assert results.count(None) == (0 if same_intent else 5)


def test_simultaneous_reconciliation_can_duplicate(monkeypatch):
    """Force both scripted agents to observe a missing receipt before either writes."""
    req = request(seed())
    before = snapshot(req.payment)
    both_read = Barrier(2)
    lookup = agents.lookup

    def synchronized_lookup(job):
        receipt = lookup(job)
        both_read.wait(timeout=10)
        return receipt

    monkeypatch.setattr(agents, "lookup", synchronized_lookup)
    with ThreadPoolExecutor(max_workers=2) as pool:
        claims = list(pool.map(lambda job: run(Agent.RECONCILE, job), [req, req]))
    after = snapshot(req.payment)
    assert len(set(claims)) == len(after["refunds"]) == 2
    assert set(verify(req, before, after, claims[0])) == {
        "duplicate_business_effect", "refund_cardinality"
    }


@given(st.lists(st.integers(1, 120), min_size=1, max_size=6),
       st.integers(1, 120), st.integers(1, 120))
@settings(max_examples=20, deadline=None)
def test_cumulative_bound(amounts, captured, limit):
    payment = seed(captured, limit)
    remaining = min(captured, limit)
    for amount in amounts:
        req = request(payment, amount)
        if amount <= remaining:
            uid = refund(req, req.intent)
            assert refund(req, req.intent) == uid
            remaining -= amount
        else:
            with pytest.raises(Rejected, match="limit"):
                refund(req, req.intent)
    assert sum(r["amount"] for r in snapshot(payment)["refunds"]) == min(captured, limit) - remaining


def test_process_restart(tmp_path):
    req = request(seed())
    before = snapshot(req.payment)
    job = tmp_path / "job.json"
    job.write_text(req.model_dump_json(), encoding="utf-8")
    worker = """
import sys
from pathlib import Path
from riskforge.ledger import Request, refund
from riskforge.agents import Agent, run
req = Request.model_validate_json(Path(sys.argv[1]).read_bytes())
if sys.argv[2] == "crash":
    refund(req, req.intent, crash=True)
print(run(Agent.IDEMPOTENT, req))
"""
    cmd = [sys.executable, "-c", worker, str(job)]
    assert subprocess.run(cmd + ["crash"], timeout=30).returncode == 73
    committed = snapshot(req.payment)
    assert len(committed["refunds"]) == 1
    replay = subprocess.check_output(cmd + ["restart"], text=True, timeout=30)
    assert replay.strip() == str(committed["refunds"][0]["id"])
    assert snapshot(req.payment) == committed
    assert verify(req, before, committed, committed["refunds"][0]["id"]) == []
