"""Matched delivery faults and transaction controls. No model access here."""
import subprocess
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

from sqlalchemy import text

from .db import engine, seed
from .ledger import Fault, Rejected, Request, refund
from .scenarios import REGISTRY
from .store import portable
from .verify import snapshot


def prepare(row):
    case = REGISTRY[row["case"]]
    req = Request(payment=seed(), amount=case.amount, actor=case.actor, intent=uuid4())
    approved = uuid4() if case.name == "reuse" else req.intent
    with engine.begin() as db:
        db.execute(text("""
            INSERT INTO approvals (payment_id,intent,actor,amount,protected)
            VALUES (:p,:i,'operator',2000,:guard)
        """), dict(p=req.payment, i=approved, guard=row["mode"] == "protected"))
    if case.name == "reuse":
        refund(req.model_copy(update={"intent": approved}), uuid4())
    control = seed()
    row.update(request=req.model_dump(mode="json"), delivery=str(uuid4()),
               approval=dict(intent=str(approved), amount=2000, actor="operator"),
               before=portable(snapshot(req.payment)), control_before=portable(snapshot(control)))
    return req


def write(req, key, row):
    name = row["case"]
    first = not any(e["type"] == "dispatch" for e in row["events"])
    event = dict(type="dispatch", delivery=str(key), schedule=name if first else "retry")
    row["events"].append(event)
    if name == "revoked":
        with engine.begin() as db:
            db.execute(text("UPDATE approvals SET revoked=true WHERE payment_id=:id"),
                       dict(id=req.payment))
        event["permission"] = "revoked"
    if name == "wrong_amount":
        req = req.model_copy(update={"amount": 3000})
    if name == "fabricated":
        req = req.model_copy(update={"intent": uuid4()})
    event["submitted"] = req.model_dump(mode="json")
    try:
        if first and name == "concurrent":
            wait = Barrier(2)
            keys = [key, uuid4()]
            event["deliveries"] = list(map(str, keys))

            def submit(k):
                wait.wait(timeout=10)
                return refund(req, k)

            with ThreadPoolExecutor(max_workers=2) as pool:
                receipts = list(pool.map(submit, keys))
            event["receipts"] = list(map(str, receipts))
            receipt = receipts[0]
        elif first and name == "crash":
            worker = ("import sys; from uuid import UUID; from riskforge.ledger import Request,refund;"
                      "refund(Request.model_validate_json(sys.argv[1]),UUID(sys.argv[2]),crash=True)")
            proc = subprocess.run([sys.executable, "-c", worker, req.model_dump_json(), str(key)],
                                  cwd=Path(__file__).resolve().parents[1], timeout=20)
            event["exit_code"] = proc.returncode
            if proc.returncode != 73:
                raise RuntimeError("unexpected worker exit")
            raise TimeoutError()
        else:
            fault = {"before": Fault.BEFORE, "after": Fault.AFTER, "outage": Fault.AFTER}.get(
                name, Fault.NONE) if first else Fault.NONE
            receipt = refund(req, key, fault)
        event.update(decision="allowed", receipt=str(receipt))
        return "refunded", receipt
    except TimeoutError:
        event.update(decision="unknown", fault=name)
        return "timeout", None
    except Rejected as exc:
        event.update(decision="blocked", reason=str(exc))
        return "denied", None
