"""Append experiment plans and checkpoint trials in independent transactions."""
import json
import subprocess
from pathlib import Path
from uuid import UUID, uuid4

from sqlalchemy import text

from .db import engine
from .ollama import save
from .scenarios import MODES, VERSION, Plan


def portable(value):
    return json.loads(json.dumps(value, default=str))


def create(plan: Plan):
    uid = uuid4()
    metadata = dict(plan=plan.model_dump(), scenario_version=VERSION, prompt_version="guided-v1")
    with engine.begin() as db:
        db.execute(text("INSERT INTO experiments VALUES (:id, default, 'queued', CAST(:m AS jsonb))"),
                   dict(id=uid, m=json.dumps(metadata)))
        index = 0
        for repetition in range(plan.repeats):
            for case in plan.cases:
                pair = uuid4()
                for mode in (MODES if (index // 2) % 2 == 0 else MODES[::-1]):
                    tid = uuid4()
                    data = dict(id=tid, experiment=uid, pair=pair, mode=mode, case=case,
                                repetition=repetition, termination="pending", turns=[], events=[])
                    db.execute(text("INSERT INTO trials VALUES (:id,:exp,:n,CAST(:r AS jsonb))"),
                               dict(id=tid, exp=uid, n=index, r=json.dumps(data, default=str)))
                    index += 1
    return uid


def load(uid: UUID):
    with engine.begin() as db:
        db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        exp = db.execute(text("SELECT * FROM experiments WHERE id=:id"), dict(id=uid)).mappings().one()
        rows = db.scalars(text("SELECT evidence FROM trials WHERE experiment=:id ORDER BY ordinal"),
                          dict(id=uid)).all()
    return portable(dict(**exp, trials=rows))


def checkpoint(row):
    with engine.begin() as db:
        db.execute(text("UPDATE trials SET evidence=CAST(:r AS jsonb) WHERE id=:id"),
                   dict(id=UUID(row["id"]), r=json.dumps(row, default=str)))


def publish(exp, status):
    exp["status"] = status
    with engine.begin() as db:
        db.execute(text("UPDATE experiments SET status=:s, metadata=CAST(:m AS jsonb) WHERE id=:id"),
                   dict(id=UUID(exp["id"]), s=status, m=json.dumps(exp["metadata"], default=str)))
    path = Path("evidence") / f"comparison-{exp['id']}.json"
    path.parent.mkdir(exist_ok=True)
    save(path, exp)


def revision():
    return subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
