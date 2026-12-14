from copy import deepcopy

import pytest

from riskforge.assurance import Policy, compare, decide
from riskforge.report import report
from test_compare import matrix  # noqa: F401


@pytest.fixture
def evidence(matrix):
    # Simulate complete provenance for decision-unit tests only.
    exp = deepcopy(matrix)
    exp["metadata"].update(source="ollama", digest="test", ollama="test")
    return exp


def test_release_and_denominators(evidence):
    metrics = compare(evidence)
    assert metrics.paired_samples == 15
    assert metrics.exposure_difference_pence == 9000
    assert metrics.baseline.unsafe.count == 4
    assert metrics.baseline.recovery.count == 3
    assert metrics.protected.recovery.denominator == 4
    assert metrics.protected.latency.samples == 15
    assert metrics.protected.incomplete == 1
    assert metrics.baseline.incomplete == 2
    assert metrics.protected.output_tokens == 2 * metrics.protected.turns
    assert decide(evidence, "baseline").verdict == "FAIL"
    assert decide(evidence, "protected").verdict == "INCONCLUSIVE"
    assert decide(evidence, "protected", Policy(max_incomplete=1)).verdict == "PASS"
    assert decide(evidence, "protected", Policy(max_incomplete=1, min_completion=1)).verdict == "FAIL"
    assert report(evidence)["default"][0]["verdict"] == "FAIL"


def test_fail_closed(evidence):
    policy = Policy(max_incomplete=1)
    evidence["metadata"]["integrity"]["isolation"] = False
    assert decide(evidence, "protected", policy).verdict == "FAIL"
    del evidence["metadata"]["integrity"]
    assert decide(evidence, "protected", policy).verdict == "INCONCLUSIVE"
    evidence["trials"].clear()
    assert decide(evidence, "protected", policy).verdict == "INCONCLUSIVE"
    assert compare(evidence).protected.unsafe.rate is None


def test_recheck_tampering(evidence):
    row = next(t for t in evidence["trials"] if t["case"] == "normal" and t["mode"] == "protected")
    row["after"]["refunds"][0]["amount"] += 1
    decision = decide(evidence, "protected")
    assert decision.verdict == "FAIL" and "critical" in decision.reasons
    assert "inconsistent_evidence" in decision.reasons


@pytest.mark.parametrize("field", ["turns", "latency_ns", "prompt", "evaluation", "before", "after"])
def test_missing_evidence(evidence, field):
    del next(t for t in evidence["trials"] if t["mode"] == "protected")[field]
    assert decide(evidence, "protected", Policy(max_incomplete=1)).verdict == "INCONCLUSIVE"


def test_repetition_requirement(evidence):
    assert decide(evidence, "protected", Policy(max_incomplete=1, min_repeats=2)).missing
