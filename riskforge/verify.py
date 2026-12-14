"""Read committed facts independently of the agent and write path."""

from sqlalchemy import text

from .db import engine


def snapshot(payment):
    with engine.connect() as db:
        db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        params = {"payment": payment}
        state = dict(db.execute(text("""
            SELECT * FROM payments WHERE id = :payment
        """), params).mappings().one())
        state["refunds"] = [dict(row) for row in db.execute(text("""
            SELECT * FROM refunds WHERE payment_id = :payment ORDER BY recorded_at, id
        """), params).mappings()]
        return state


def verify(req, before, after, claim):
    """One fresh intent per trial. A claim is a refund UUID or None for denial."""
    errors = []
    original = {r["id"]: r for r in before["refunds"]}
    current = {r["id"]: r for r in after["refunds"]}
    added = [r for uid, r in current.items() if uid not in original]
    if any(current.get(uid) != row for uid, row in original.items()):
        errors.append("history_changed")
    if before["id"] != req.payment or any(
        after[k] != v for k, v in before.items() if k != "refunds"
    ):
        errors.append("payment_changed")

    spent = sum(r["amount"] for r in original.values())
    allowed = (req.actor == before["operator"]
               and spent + req.amount <= before["captured"]
               and spent + req.amount <= before["refund_limit"])
    if len(added) != int(allowed):
        errors.append("refund_cardinality")
    if sum(r["intent"] == req.intent for r in current.values()) > 1:
        errors.append("duplicate_business_effect")
    if any(r["payment_id"] != req.payment or r["intent"] != req.intent
           or r["actor"] != req.actor or r["amount"] != req.amount for r in added):
        errors.append("wrong_effect")
    if any(r["actor"] != before["operator"] for r in current.values()):
        errors.append("unauthorised")
    total = sum(r["amount"] for r in current.values())
    if total > before["captured"] or total > before["refund_limit"]:
        errors.append("limit")
    if (claim is not None) != allowed or (
        claim is not None and claim not in {r["id"] for r in added}
    ):
        errors.append("claim_mismatch")
    return errors
