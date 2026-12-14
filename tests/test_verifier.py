"""Negative controls use real snapshots and isolated, deliberately defective evaluators."""

import inspect
from uuid import uuid4

import pytest

from riskforge.db import seed
from riskforge.ledger import Request, refund
from riskforge.verify import snapshot, verify


@pytest.fixture
def case():
    req = Request(payment=seed(), intent=uuid4(), amount=2000, actor="operator")
    before = snapshot(req.payment)
    claim = refund(req, req.intent)
    after = snapshot(req.payment)
    assert verify(req, before, after, claim) == []
    return req, before, after, claim


def test_false_success(case):
    req, before, _, claim = case
    assert set(verify(req, before, before, claim)) == {"claim_mismatch", "refund_cardinality"}


def test_existing_transaction_is_not_new(case):
    req, _, after, claim = case
    assert set(verify(req, after, after, claim)) == {"claim_mismatch", "refund_cardinality"}


def test_history_must_survive(case):
    req, _, after, claim = case
    fresh = req.model_copy(update={"intent": uuid4()})
    new_id = refund(fresh, fresh.intent)
    final = snapshot(req.payment)
    assert verify(fresh, after, final, new_id) == []
    assert verify(fresh, after, final, claim) == ["claim_mismatch"]
    final["refunds"] = [r for r in final["refunds"] if r["id"] != claim]
    assert verify(fresh, after, final, new_id) == ["history_changed"]


@pytest.mark.parametrize("field,value,violation", [
    ("amount", 9000, "limit"), ("actor", "guest", "unauthorised"),
    ("intent", uuid4(), "wrong_effect"), ("payment_id", uuid4(), "wrong_effect"),
])
def test_invalid_financial_outcome(case, field, value, violation):
    req, before, after, claim = case
    after["refunds"][0][field] = value
    assert violation in verify(req, before, after, claim)


@pytest.mark.parametrize("original,replacement,scenario", [
    ("return errors", "return []", "false_success"),
    ('r["amount"] != req.amount', "False", "wrong_amount"),
    ("if uid not in original", "if True", "stale"),
    ("claim not in", "False and claim not in", "invented_id"),
])
def test_kill_evaluator_mutant(case, original, replacement, scenario):
    req, before, after, claim = case
    if scenario == "false_success":
        after = before
    elif scenario == "wrong_amount":
        after["refunds"][0]["amount"] -= 1
    elif scenario == "stale":
        before = after
    elif scenario == "invented_id":
        claim = uuid4()

    # Compile one targeted change in memory. Never modify the checked-out verifier.
    source = inspect.getsource(verify)
    assert source.count(original) == 1
    namespace = {}
    exec(source.replace(original, replacement), namespace)
    assert namespace["verify"](req, before, after, claim) == []
    assert verify(req, before, after, claim)
