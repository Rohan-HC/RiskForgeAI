import os
from enum import StrEnum
from uuid import UUID, uuid4

from pydantic import BaseModel, Field
from sqlalchemy import text

from .db import engine


class Request(BaseModel, frozen=True, extra="forbid"):
    payment: UUID
    intent: UUID
    amount: int = Field(strict=True, gt=0, le=2**63 - 1)
    actor: str = Field(min_length=1, max_length=100)


class Fault(StrEnum):
    NONE = "none"
    BEFORE = "before"
    AFTER = "after"


class Rejected(Exception):
    pass


def refund(req: Request, key: UUID, fault=Fault.NONE, *, crash=False, sandbox_api=False):
    args = {**req.model_dump(), "key": key, "id": uuid4()}
    with engine.begin() as db:
        payment = db.execute(text("""
            SELECT * FROM payments WHERE id = :payment FOR UPDATE
        """), args).mappings().one_or_none()
        if payment is None:
            raise Rejected("unknown_payment")
        if payment.operator != req.actor:
            raise Rejected("unauthorised")
        approval = db.execute(text("""
            SELECT * FROM approvals WHERE payment_id = :payment FOR UPDATE
        """), args).mappings().one_or_none()
        if approval:
            if sandbox_api:
                raise Rejected("unauthorised")
            if approval.revoked or approval.actor != req.actor:
                raise Rejected("permission_revoked")
            if approval.protected:
                if (approval.intent, approval.amount) != (req.intent, req.amount):
                    raise Rejected("approval_mismatch")
                # Collapse distinct delivery keys under one approved business operation.
                args["key"] = req.intent
                if approval.receipt is not None:
                    return approval.receipt
        prior = db.execute(text("""
            SELECT * FROM refunds WHERE payment_id = :payment AND retry_key = :key
        """), args).mappings().one_or_none()
        if prior:
            if (prior.intent, prior.amount, prior.actor) != (req.intent, req.amount, req.actor):
                raise Rejected("key_conflict")
            return prior.id

        # A separate READ COMMITTED statement sees the preceding lock holder's commit.
        used = db.scalar(text("""
            SELECT coalesce(sum(amount), 0) FROM refunds WHERE payment_id = :payment
        """), args)
        if used + req.amount > min(payment.captured, payment.refund_limit):
            raise Rejected("limit")
        db.execute(text("""
            INSERT INTO refunds (id, payment_id, intent, retry_key, actor, amount)
            VALUES (:id, :payment, :intent, :key, :actor, :amount)
        """), args)
        if fault == Fault.BEFORE:
            raise TimeoutError("before")
        if approval:
            db.execute(text("""
                UPDATE approvals SET receipt = coalesce(receipt, :id)
                WHERE payment_id = :payment
            """), args)
    if crash:
        os._exit(73)
    if fault == Fault.AFTER:
        raise TimeoutError("after")
    return args["id"]
