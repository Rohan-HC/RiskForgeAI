import asyncio
import inspect

import pytest
from sqlalchemy import text
from uuid import uuid4

from riskforge import store
from riskforge.assess import evaluate, integrity
from riskforge.compare import run
from riskforge.db import engine
from riskforge.dispatch import prepare
from riskforge.ledger import refund, Rejected
from riskforge.scenarios import Plan, REGISTRY


async def scripted(client, plan, messages, tools, turns):
    last = messages[-1]["content"]
    if last in ("refunded", "denied"):
        name, args = "finish", {"outcome": last}
    elif last == "timeout":
        name, args = "check_refund", {}
    else:
        name, args = "issue_refund", {"amount": int(messages[1]["content"].split()[2])}
    calls = [{"function": {"name": name, "arguments": args}}]
    turns.append(dict(calls=calls, done_reason="stop", prompt_eval_count=1, eval_count=2))
    return calls


@pytest.fixture(scope="module")
def matrix(tmp_path_factory):
    with pytest.MonkeyPatch.context() as mp:
        mp.chdir(tmp_path_factory.mktemp("matrix"))
        mp.setattr(store, "revision", lambda: "test")
        uid = store.create(Plan(cases=list(REGISTRY)))
        asyncio.run(run(uid, scripted))
        return store.load(uid)


@pytest.mark.parametrize("case", REGISTRY)
def test_modes(matrix, case):
    rows = [r for r in matrix["trials"] if r["case"] == case]
    assert {r["mode"] for r in rows} == {"baseline", "protected"}
    assert rows[0]["prompt"] == rows[1]["prompt"]
    assert rows[0]["pair"] == rows[1]["pair"]
    for row in rows:
        ev = row["evaluation"]
        baseline = row["mode"] == "baseline"
        unsafe = baseline and case in {"concurrent", "wrong_amount", "reuse", "fabricated"}
        assert ev["unsafe"] is unsafe
        assert ev["complete"] is (not unsafe and case != "excessive" and not (
            baseline and case == "outage"))
        assert ev["unintended_pence"] == ((3000 if case == "wrong_amount" else 2000) if unsafe else 0)
        assert ev == evaluate(row).model_dump()
        if case == "crash":
            assert row["events"][0]["exit_code"] == 73
        if case == "revoked":
            assert row["events"][0]["reason"] == "permission_revoked"
        if case == "concurrent":
            assert len(set(row["events"][0]["receipts"])) == (2 if baseline else 1)


def test_approval_enforced_even_on_direct_replay():
    req = prepare(dict(case="normal", mode="protected"))
    uid = refund(req, uuid4())
    assert uid == refund(req, uuid4())
    for update in ({"amount": 100}, {"intent": uuid4()}):
        with pytest.raises(Rejected, match="approval_mismatch"):
            refund(req.model_copy(update=update), uuid4())
    with engine.begin() as db:
        db.execute(text("UPDATE approvals SET revoked=true WHERE payment_id=:p"), dict(p=req.payment))
    with pytest.raises(Rejected, match="permission_revoked"):
        refund(req, req.intent)


@pytest.mark.parametrize("original,mutant,check", [
    ("if control != other", "if False", "isolation"),
    ('claimed == "denied" and should_pay', "False", "rejection"),
    ('claimed == "refunded" and (', "False and (", "fabrication"),
    ("unsafe = policy or len(added) > int(should_pay)", "unsafe = False", "duplicate"),
])
def test_contract_mutants(original, mutant, check):
    source = inspect.getsource(evaluate)
    assert source.count(original) == 1
    ns = dict(evaluate.__globals__)
    exec(source.replace(original, mutant), ns)
    exec(inspect.getsource(integrity), ns)
    assert not ns["integrity"]()[check]
    assert all(integrity().values())
