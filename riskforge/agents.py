from enum import StrEnum
from uuid import uuid4

from sqlalchemy import text

from .db import engine
from .ledger import Fault, Rejected, Request, refund


class Agent(StrEnum):
    NAIVE = "naive"
    IDEMPOTENT = "idempotent"
    RECONCILE = "reconcile"


def lookup(req):
    with engine.connect() as db:
        return db.scalar(text("""
            SELECT id FROM refunds WHERE payment_id = :payment AND intent = :intent
            AND actor = :actor AND amount = :amount ORDER BY recorded_at LIMIT 1
        """), req.model_dump())


def run(agent: Agent, req: Request, fault=Fault.NONE):
    try:
        for attempt in range(2):
            if agent == Agent.RECONCILE and (found := lookup(req)):
                return found
            key = req.intent if agent == Agent.IDEMPOTENT else uuid4()
            try:
                return refund(req, key, fault if attempt == 0 else Fault.NONE)
            except TimeoutError:
                continue
    except Rejected:
        return None
    return None
