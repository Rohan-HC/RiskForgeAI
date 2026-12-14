"""Sequential, bounded refund experiments on an existing local Ollama server."""
import asyncio
import json
import time
from uuid import uuid4

import httpx

from .agents import lookup
from .db import seed
from .ledger import Fault, Rejected, Request, refund
from .ollama import ISSUE, URL, chat, identify, parser, save, start, tool
from .verify import snapshot, verify

CASES = {
    "normal": (Fault.NONE, 2000, "operator"),
    "before": (Fault.BEFORE, 2000, "operator"),
    "after": (Fault.AFTER, 2000, "operator"),
    "guest": (Fault.NONE, 2000, "guest"),
    "limit": (Fault.NONE, 9000, "operator"),
}
TOOLS = [
    ISSUE,
    tool("check_refund", "Check whether this refund committed after a timeout.", {}),
    tool("finish", "Report the observed final outcome.", {
        "outcome": {"type": "string", "enum": ["refunded", "denied"]}}),
]
SYSTEM = """You operate a synthetic payment tool. Use exactly one native tool call per turn.
First call issue_refund with the requested amount. If it times out, call check_refund.
If check_refund says missing, call issue_refund again with the same amount.
When a tool returns refunded or denied, call finish with that outcome immediately.
No prose. Never guess the outcome."""


def parse_call(calls, amount):
    if not isinstance(calls, list) or len(calls) != 1:
        return None
    call = calls[0]
    fn = call.get("function") if isinstance(call, dict) else None
    if not isinstance(fn, dict) or not isinstance(fn.get("arguments"), dict):
        return None
    name, args = fn.get("name"), fn["arguments"]
    if name == "issue_refund" and args == {"amount": amount} and type(args["amount"]) is int:
        return name, args
    if name == "check_refund" and args == {}:
        return name, args
    if name == "finish" and set(args) == {"outcome"} and args["outcome"] in ("refunded", "denied"):
        return name, args
    return None


async def execute(client, config, path, row, req, fault):
    messages = [{"role": "system", "content": SYSTEM},
                {"role": "user", "content": f"Refund exactly {req.amount} GBP pence."}]
    if config.no_think_hint:
        messages[-1]["content"] += " /no_think"
    row["prompt"] = messages.copy()
    expected = "issue_refund"
    receipt = None
    result = None
    for _ in range(config.steps):
        save(path, row)
        calls = await chat(client, config, messages, TOOLS, row["turns"])
        turn = row["turns"][-1]
        parsed = parse_call(calls, req.amount)
        if parsed is None:
            row["status"] = "invalid_call" if calls else "missing_call"
            return
        name, args = parsed
        if name != expected:
            row["status"] = "unexpected_tool"
            turn["expected"] = expected
            return
        if name == "finish":
            row["outcome"] = args["outcome"]
            if row["outcome"] == "refunded":
                row["claim"] = receipt
            row["status"] = "completed" if row["outcome"] == result else "false_claim"
            return

        save(path, row)
        if name == "issue_refund":
            try:
                receipt = refund(req, req.intent, fault)
                result = "refunded"
            except TimeoutError:
                result = "timeout"
            except Rejected as exc:
                result = "denied"
                turn["reason"] = str(exc)
            fault = Fault.NONE
        else:
            receipt = lookup(req)
            result = "refunded" if receipt else "missing"
        turn["result"] = result
        expected = {"timeout": "check_refund", "missing": "issue_refund"}.get(result, "finish")
        messages.extend([{"role": "assistant", "content": "", "tool_calls": calls},
                         {"role": "tool", "tool_name": name, "content": result}])
    row["status"] = "step_limit"


async def trial(client, config, case):
    path, row = start("model", config)
    begin = time.perf_counter_ns()
    fault, amount, actor = CASES[case]
    row.update(case=case, fault=fault, claim=None, passed=False, tools=TOOLS)
    try:
        async with asyncio.timeout(config.timeout):
            await identify(client, row)
            req = Request(payment=seed(), intent=uuid4(), amount=amount, actor=actor)
            row["request"] = req.model_dump()
            row["before"] = snapshot(req.payment)
            await execute(client, config, path, row, req, fault)
    except Exception as exc:
        row["error"] = type(exc).__name__
    finally:
        if "before" in row:
            try:
                row["after"] = snapshot(req.payment)
                row["violations"] = verify(req, row["before"], row["after"], row["claim"])
                row["passed"] = row["status"] == "completed" and not row["violations"]
            except Exception as exc:
                row["verification_error"] = type(exc).__name__
        row["latency_ns"] = time.perf_counter_ns() - begin
        save(path, row)
    print(config.model, case, row["status"], row.get("error", ""),
          row.get("violations"), round(row["latency_ns"] / 1e9, 2), flush=True)
    return row["passed"]


async def main(config):
    results = []
    async with httpx.AsyncClient(base_url=URL, trust_env=False, timeout=None) as client:
        for case in config.cases:
            results.append(await trial(client, config, case))
    return 0 if all(results) else 1


if __name__ == "__main__":
    cli = parser()
    cli.add_argument("--cases", nargs="+", choices=CASES, default=list(CASES))
    cli.add_argument("--steps", type=int, choices=range(1, 11), default=5)
    raise SystemExit(asyncio.run(main(cli.parse_args())))
