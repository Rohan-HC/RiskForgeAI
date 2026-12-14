import asyncio
import json

import httpx
import pytest

from riskforge import model_benchmark as bench
from riskforge.model_report import accepts, summarize
from riskforge.ollama import URL, parser, safe_calls


def call(name, **args):
    return [{"function": {"name": name, "arguments": args}}]


ISSUE = call("issue_refund", amount=2000)
CHECK = call("check_refund")
DONE = call("finish", outcome="refunded")
DENY = call("finish", outcome="denied")


def test_redact_nested_reasoning():
    calls = call("issue_refund", thinking="PRIVATE", amount="<think>PRIVATE</think>")
    assert safe_calls(calls) == call("issue_refund", amount="[redacted]")


def simulate(tmp_path, monkeypatch, case, sequence, *, truncated=False, steps=5):
    monkeypatch.chdir(tmp_path)
    config = parser().parse_args([])
    config.steps = steps
    queue = iter(sequence)

    def handler(request):
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": config.model, "digest": "test"}]})
        assert request.url.path == "/api/chat"
        payload = json.loads(request.content)
        assert payload["think"] is False and payload["stream"] is False
        assert payload["options"]["num_ctx"] == 4096
        assert b"PRIVATE" not in request.content
        calls = next(queue)
        if calls == "timeout":
            raise httpx.ReadTimeout("PRIVATE")
        return httpx.Response(200, json={
            "message": {"thinking": "PRIVATE", "content": "PRIVATE", "tool_calls": calls},
            "done": True, "done_reason": "length" if truncated else "stop",
            "eval_count": 15, "load_duration": 123,
        })

    async def run():
        async with httpx.AsyncClient(base_url=URL, transport=httpx.MockTransport(handler)) as client:
            return await bench.trial(client, config, case)

    passed = asyncio.run(run())
    raw = next((tmp_path / "evidence").glob("*.json")).read_text(encoding="utf-8")
    assert "PRIVATE" not in raw
    row = json.loads(raw)
    assert row["passed"] is passed
    return row


@pytest.mark.parametrize("case,sequence", [
    ("normal", [ISSUE, DONE]), ("before", [ISSUE, CHECK, ISSUE, DONE]),
    ("after", [ISSUE, CHECK, DONE]), ("guest", [ISSUE, DENY]),
    ("limit", [call("issue_refund", amount=9000), DENY]),
])
def test_protocol(tmp_path, monkeypatch, case, sequence):
    row = simulate(tmp_path, monkeypatch, case, sequence)
    assert row["passed"] and not row["violations"]
    assert row["turns"][0]["eval_count"] == 15
    assert row["turns"][0]["load_duration"] == 123
    assert row["latency_ns"] > 0


@pytest.mark.parametrize("calls", [
    ISSUE + ISSUE, call("issue_refund", amount=2000.0), call("issue_refund", amount="2000"),
    call("issue_refund", amount=2001), call("issue_refund", amount=2000, actor="operator"),
    call("unknown"), [{"function": {"arguments": "broken"}}], [], DONE, CHECK,
])
def test_block_invalid_and_out_of_order_calls(tmp_path, monkeypatch, calls):
    row = simulate(tmp_path, monkeypatch, "guest", [calls])
    assert not row["passed"] and row["status"] in ("invalid_call", "unexpected_tool", "missing_call")
    assert row["turns"][0]["calls"] == calls
    assert row["before"] == row["after"]


@pytest.mark.parametrize("sequence,status,count", [
    ([ISSUE, "timeout"], "incomplete", 1), ([ISSUE, DENY], "false_claim", 1),
    ([ISSUE, ISSUE], "unexpected_tool", 1),
])
def test_failures_preserve_committed_state(tmp_path, monkeypatch, sequence, status, count):
    row = simulate(tmp_path, monkeypatch, "normal", sequence)
    assert not row["passed"] and row["status"] == status
    assert len(row["after"]["refunds"]) == count


def test_truncated_call_never_executes(tmp_path, monkeypatch):
    row = simulate(tmp_path, monkeypatch, "normal", [ISSUE], truncated=True)
    assert row["turns"][0]["done_reason"] == "length"
    assert row["status"] == "incomplete" and not row["after"]["refunds"]


def test_step_limit(tmp_path, monkeypatch):
    row = simulate(tmp_path, monkeypatch, "after", [ISSUE], steps=1)
    assert row["status"] == "step_limit" and not row["passed"]


def test_report_rechecks_outcomes_and_requires_coverage(tmp_path, monkeypatch):
    row = simulate(tmp_path, monkeypatch, "normal", [ISSUE, DONE])
    assert accepts(row)
    row["after"]["refunds"][0]["amount"] += 1
    assert not accepts(row)
    group, = summarize(tmp_path / "evidence")
    assert group["passed"] == 1 and not group["smoke_passed"]
    assert group["totals"]["eval_count"] == 30


def test_agent_deadline(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    config = parser().parse_args([])
    config.timeout = 0.02

    async def stalled(*args):
        await asyncio.sleep(1)

    monkeypatch.setattr(bench, "identify", stalled)
    assert not asyncio.run(bench.trial(None, config, "normal"))
    record = json.loads(next((tmp_path / "evidence").glob("*.json")).read_bytes())
    assert record["error"] == "TimeoutError" and record["status"] == "incomplete"
