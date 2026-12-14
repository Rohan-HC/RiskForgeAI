"""Explicit publication manifest. Never glob new comparison exports into the demo."""
import json
import re
from pathlib import Path
from uuid import UUID

from . import store
from .report import report
from .scenarios import REGISTRY

SOURCE = Path("evidence")
OUT = Path("frontend/public/recordings")
FOCUS = "30f50d4a-47c0-4352-adfe-ece01f137ae2"
MANIFEST = [
    FOCUS, "74223d97-3daf-4226-bf23-ac80b6a6e11e",
    "dd3a08ec-bd5f-4da4-ab35-a6d33650b35d", "55016f6e-4632-4f7f-b79b-09121799475d",
    "25a333e7-365c-4032-9088-b0a681808e69", "7b4a6edd-2ce1-49a9-874c-c37b8087925f",
    "7ebead2d-1167-4c41-a47c-24f274c92e5f",
]


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def clean(value):
    if isinstance(value, list):
        return [clean(item) for item in value]
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items() if k.lower() not in {
            "prompt", "messages", "content", "thinking", "reasoning", "reasoning_content",
            "token", "password", "authorization", "tools", "secret", "api_key"}}
    if isinstance(value, str) and re.search(r"(?i)<think|[a-z]:[\\/]|/users/|/home/|bearer |sk-", value):
        raise ValueError("Unsafe value in export")
    return value


def write(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}.json").write_text(json.dumps(clean(data), separators=(",", ":")) + "\n",
                                      encoding="utf-8")


def main():
    items = []
    for uid in MANIFEST:
        record = store.load(UUID(uid))
        if record != read(SOURCE / f"comparison-{uid}.json"):
            raise ValueError(f"PostgreSQL mismatch for {uid}")
        result = report(record)
        published = SOURCE / f"report-{uid}.json"
        if published.exists() and read(published) != result:
            raise ValueError(f"Report mismatch for {uid}")
        meta = record["metadata"]
        plan = meta["plan"]
        items.append(dict(id=uid, created=record["created"], status=record["status"], plan=plan,
                          planned=len(record["trials"]), evaluated=sum("evaluation" in t for t in record["trials"]),
                          **{k: meta[k] for k in ("digest", "source", "revision", "scenario_version", "prompt_version")}))
        write(uid, dict(record=record, **result))
        print(uid, len(record["trials"]), result["metrics"]["protected"]["latency"],
              result["default"][1]["verdict"], result["plan_scope"][1]["verdict"])
    write("index", dict(items=sorted(items, key=lambda r: r["created"], reverse=True),
                        focus=FOCUS, scenarios=[s.model_dump() for s in REGISTRY.values()]))
    diagnostics = []
    for kind in ("probe", "model"):
        for file in sorted(SOURCE.glob(f"{kind}-*.json")):
            r = read(file)
            if r["kind"] != kind or r["config"]["model"] not in ("qwen3:1.7b", "qwen3:4b"):
                raise ValueError(file.name)
            diagnostics.append(dict(id=file.stem, kind=kind, model=r["config"]["model"],
                digest=r.get("digest"), tokens=r["config"]["tokens"], think=r["config"]["think"],
                hint=r["config"].get("no_think_hint", False), temperature=r["config"].get("temperature"),
                started=r["started"], case=r.get("case", "probe"), status=r["status"],
                passed=r.get("passed", r["status"] == "passed"), latency_ns=r.get("latency_ns"),
                turns=[{k: t.get(k) for k in ("eval_count", "prompt_eval_count", "done_reason", "result")}
                       for t in r["turns"]]))
    write("diagnostics", diagnostics)


if __name__ == "__main__":
    main()
