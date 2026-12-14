"""The public recording catalog must stay reproducible without database access."""
import json
from pathlib import Path

import pytest

from riskforge.assurance import compare
from riskforge.demo_export import MANIFEST, FOCUS, clean

ROOT = Path(__file__).resolve().parents[1] / "frontend/public/recordings"


def read(name):
    return json.loads((ROOT / (name + ".json")).read_text(encoding="utf-8"))


def test_public_catalog():
    catalog = read("index")
    assert catalog["focus"] == FOCUS
    assert set(MANIFEST) == {item["id"] for item in catalog["items"]}
    assert any(r["status"] == "invalid_call" and r["model"] == "qwen3:4b"
               for r in read("diagnostics"))


@pytest.mark.parametrize("uid", MANIFEST)
def test_portable_metrics(uid):
    bundle = read(uid)
    assert clean(bundle) == bundle
    exp = bundle["record"]
    assert exp["id"] == uid == bundle["experiment"]
    assert all(t["experiment"] == uid for t in exp["trials"])
    assert bundle["metrics"] == compare(exp).model_dump()
    if uid == FOCUS:
        assert bundle["default"][1]["verdict"] == "INCONCLUSIVE"
        assert bundle["plan_scope"][1]["verdict"] == "PASS"


def test_rejected_finish_was_model_output():
    exp = read("dd3a08ec-bd5f-4da4-ab35-a6d33650b35d")["record"]
    excessive = [t for t in exp["trials"] if t["case"] == "excessive"]
    assert len(excessive) == 2
    for trial in excessive:
        turns = trial["turns"]
        assert len(turns) < exp["metadata"]["plan"]["steps"]
        assert turns[-1]["done_reason"] == "stop"
        assert all(t["injected"] == "repeat_check" for t in turns[:-1])
        assert turns[-1]["calls"][0]["function"]["arguments"] == {"outcome": "missing"}
        assert trial["termination"] == "invalid_call"
        assert trial["before"] == trial["after"]
