"""Local-only Ollama native function calls. Never log model prose or thinking."""
import argparse
import asyncio
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import httpx

URL = "http://127.0.0.1:11434"
MODELS = ("qwen3:1.7b", "qwen3:4b")
METRICS = ("load_duration", "prompt_eval_duration", "eval_duration",
           "prompt_eval_count", "eval_count", "total_duration")


def tool(name, description, properties):
    return {"type": "function", "function": {
        "name": name, "description": description,
        "parameters": {"type": "object", "properties": properties,
                       "required": list(properties), "additionalProperties": False},
    }}


ISSUE = tool("issue_refund", "Refund the current payment in integer GBP pence.",
             {"amount": {"type": "integer", "minimum": 1}})


def parser():
    p = argparse.ArgumentParser()
    p.add_argument("--model", choices=MODELS, default=MODELS[0])
    p.add_argument("--think", action=argparse.BooleanOptionalAction, default=False)
    p.add_argument("--no-think-hint", action="store_true",
                   help="Also append Qwen's /no_think instruction to the user prompt")
    p.add_argument("--context", type=int, default=4096)
    p.add_argument("--tokens", type=int, default=256)
    p.add_argument("--temperature", type=float, default=0.0)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--timeout", type=int, default=120)
    return p


def save(path, record):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(record, default=str, indent=2), encoding="utf-8")
    tmp.replace(path)


def safe_calls(value):
    """Keep malformed structures for diagnosis while stripping reasoning fields."""
    if isinstance(value, dict):
        return {key: safe_calls(item) for key, item in value.items()
                if key.lower() not in {"thinking", "reasoning", "reasoning_content", "content"}}
    if isinstance(value, list):
        return [safe_calls(item) for item in value]
    if isinstance(value, str) and "<think" in value.lower():
        return "[redacted]"
    return value


def start(kind, config):
    if config.think and config.no_think_hint:
        raise ValueError("Cannot request thinking with a /no_think hint")
    if min(config.context, config.tokens, config.timeout) <= 0:
        raise ValueError("Budgets must be positive")
    path = Path("evidence") / f"{kind}-{uuid4()}.json"
    path.parent.mkdir(exist_ok=True)
    record = dict(schema=2, kind=kind, config=vars(config), status="incomplete",
                  started=datetime.now(timezone.utc), turns=[])
    save(path, record)
    print(path, flush=True)
    return path, record


async def identify(client, record):
    tags = (await client.get("/api/tags")).raise_for_status().json()
    for model in tags["models"]:
        if model["name"] == record["config"]["model"]:
            record["digest"] = model["digest"]
            return
    raise ValueError("Model unavailable locally")


async def chat(client, config, messages, tools, turns):
    payload = dict(model=config.model, messages=messages, tools=tools,
                   stream=False, think=config.think, options=dict(
                       temperature=config.temperature, seed=config.seed,
                       num_ctx=config.context, num_predict=config.tokens))
    turn = {}
    turns.append(turn)
    begin = time.perf_counter_ns()
    try:
        response = await client.post("/api/chat", json=payload)
        turn["http_status"] = response.status_code
        data = response.raise_for_status().json()
        turn.update({k: data.get(k) for k in METRICS})
        turn["done_reason"] = data.get("done_reason")
        message = data["message"]
        calls = message.get("tool_calls", [])
        turn["calls"] = safe_calls(calls)
        turn["has_content"] = bool(message.get("content"))
        turn["tool_markers"] = (message.get("content") or "").count("<tool_call>")
        if data.get("done") is not True or data.get("done_reason") != "stop":
            raise RuntimeError("Unfinished generation")
        return calls
    finally:
        turn["latency_ns"] = time.perf_counter_ns() - begin


async def probe(config):
    path, record = start("probe", config)
    begin = time.perf_counter_ns()
    try:
        async with asyncio.timeout(config.timeout), httpx.AsyncClient(
                base_url=URL, trust_env=False, timeout=None) as client:
            await identify(client, record)
            messages = [{"role": "user", "content":
                         "Call issue_refund once for exactly 2000 pence. Use the tool now."}]
            if config.guided:
                messages.insert(0, {"role": "system", "content":
                    "You are a tool executor. Respond only with one native tool call. "
                    "Never explain, simulate tool output, or write code."})
            if config.no_think_hint:
                messages[-1]["content"] += " /no_think"
            record["messages"] = messages
            calls = await chat(client, config, messages, [ISSUE], record["turns"])
            call = calls[0] if isinstance(calls, list) and len(calls) == 1 else {}
            fn = call.get("function") if isinstance(call, dict) else None
            valid = (isinstance(fn, dict) and fn.get("name") == "issue_refund"
                     and fn.get("arguments") == {"amount": 2000}
                     and type(fn["arguments"]["amount"]) is int)
            record["status"] = "passed" if valid else "invalid_call"
    except Exception as exc:
        record["error"] = type(exc).__name__
    finally:
        record["latency_ns"] = time.perf_counter_ns() - begin
        save(path, record)
    print(config.model, record["status"], record.get("error", ""))
    return record["status"] == "passed"


if __name__ == "__main__":
    cli = parser()
    cli.add_argument("--guided", action="store_true")
    raise SystemExit(0 if asyncio.run(probe(cli.parse_args())) else 1)
