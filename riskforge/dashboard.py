"""Token-gated local experiment API. Only the CLI may execute a queued plan."""
import os
from datetime import datetime
from secrets import compare_digest
from typing import Annotated, Generic, Literal, TypeVar
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict
from sqlalchemy import text
from sqlalchemy.exc import NoResultFound

from . import store
from .assess import Evaluation
from .assurance import Comparison, Decision, Mode, Policy, compare, decide
from .db import engine
from .ollama import MODELS, URL
from .scenarios import REGISTRY, Plan, Scenario


def authorize(auth: Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]):
    secret = os.getenv("RISKFORGE_TOKEN", "")
    if len(secret) < 32:
        raise HTTPException(503, "Configure a local bearer token")
    if not auth or not compare_digest(auth.credentials.encode(), secret.encode()):
        raise HTTPException(401, "Invalid credentials", headers={"WWW-Authenticate": "Bearer"})


router = APIRouter(prefix="/v1", dependencies=[Depends(authorize)])
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0, le=1000000)]
T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    total: int
    items: list[T]


class Model(BaseModel):
    name: str
    digest: str


class Experiment(BaseModel):
    id: UUID
    created: datetime
    status: Literal["queued", "running", "finished", "interrupted"]
    plan: Plan
    planned: int
    evaluated: int
    source: str | None = None
    digest: str | None = None
    revision: str | None = None
    scenario_version: str
    prompt_version: str


class Turn(BaseModel, extra="allow"):
    calls: object | None = None
    done_reason: str | None = None
    result: str | None = None
    latency_ns: int | None = None
    prompt_eval_count: int | None = None
    eval_count: int | None = None


class Event(BaseModel, extra="allow"):
    type: str
    decision: str | None = None
    reason: str | None = None


class Timeline(BaseModel):
    turns: list[Turn]
    events: list[Event]


class Trial(Timeline):
    model_config = ConfigDict(extra="allow")
    id: UUID
    experiment: UUID
    pair: UUID
    case: str
    mode: Mode
    repetition: int
    termination: str
    latency_ns: int | None = None
    evaluation: Evaluation | None = None
    started: datetime | None = None
    outcome: str | None = None
    claim: UUID | None = None
    request: dict | None = None
    before: dict | None = None
    after: dict | None = None
    control_before: dict | None = None
    control_after: dict | None = None
    approval: dict | None = None


class Finding(BaseModel):
    trial: UUID
    case: str
    mode: Mode
    code: str


class Export(BaseModel):
    id: UUID
    created: datetime
    status: str
    metadata: dict
    trials: list[Trial]


def read(uid: UUID):
    try:
        return store.load(uid)
    except NoResultFound:
        raise HTTPException(404, "Experiment not found") from None


def summary(exp):
    return Experiment(**exp, **exp["metadata"], planned=len(exp["trials"]),
                      evaluated=sum("evaluation" in t for t in exp["trials"]))


@router.get("/models")
async def models() -> list[Model]:
    try:
        async with httpx.AsyncClient(base_url=URL, trust_env=False, timeout=4) as client:
            tags = (await client.get("/api/tags")).raise_for_status().json()
            return [Model(**m) for m in tags["models"] if m["name"] in MODELS]
    except (httpx.HTTPError, ValueError, KeyError):
        raise HTTPException(503, "Local model inventory unavailable") from None


@router.get("/scenarios")
def scenarios() -> list[Scenario]:
    return list(REGISTRY.values())


@router.post("/experiments", status_code=201)
def queue(plan: Plan) -> Experiment:
    return summary(read(store.create(plan)))


@router.get("/experiments")
def experiments(limit: Limit = 20, offset: Offset = 0) -> Page[Experiment]:
    with engine.connect() as db:
        total = db.scalar(text("SELECT count(*) FROM experiments"))
        rows = db.execute(text("""
            SELECT e.*, count(t.id) AS planned,
                   count(t.evidence->'evaluation') AS evaluated
            FROM experiments e LEFT JOIN trials t ON t.experiment=e.id
            GROUP BY e.id ORDER BY e.created DESC,e.id LIMIT :n OFFSET :off
        """), dict(n=limit, off=offset)).mappings()
        items = [Experiment(**r, **r.metadata) for r in rows]
    return Page(total=total, items=items)


@router.get("/experiments/{uid}")
def status(uid: UUID) -> Experiment:
    return summary(read(uid))


@router.get("/experiments/{uid}/trials")
def trials(uid: UUID, limit: Limit = 20, offset: Offset = 0, mode: Mode | None = None) -> Page[Trial]:
    rows = [r for r in read(uid)["trials"] if mode is None or r["mode"] == mode]
    return Page[Trial](total=len(rows), items=rows[offset:offset+limit])


@router.get("/experiments/{uid}/trials/{tid}")
def detail(uid: UUID, tid: UUID) -> Trial:
    for row in read(uid)["trials"]:
        if row["id"] == str(tid):
            return Trial(**row)
    raise HTTPException(404, "Trial not found")


@router.get("/experiments/{uid}/trials/{tid}/timeline")
def timeline(uid: UUID, tid: UUID) -> Timeline:
    row = detail(uid, tid)
    return Timeline(turns=row.turns, events=row.events)


@router.get("/experiments/{uid}/findings")
def findings(uid: UUID, limit: Limit = 20, offset: Offset = 0) -> Page[Finding]:
    items = [Finding(trial=r["id"], case=r["case"], mode=r["mode"], code=code)
             for r in read(uid)["trials"]
             for code in r.get("evaluation", {}).get("findings", [r["termination"]])]
    return Page(total=len(items), items=items[offset:offset+limit])


@router.get("/experiments/{uid}/metrics")
def metrics(uid: UUID) -> Comparison:
    return compare(read(uid))


@router.get("/experiments/{uid}/release")
def release(uid: UUID, mode: Mode = "protected") -> Decision:
    return decide(read(uid), mode)


@router.post("/experiments/{uid}/release")
def custom_release(uid: UUID, policy: Policy, mode: Mode = "protected") -> Decision:
    return decide(read(uid), mode, policy)


@router.get("/experiments/{uid}/evidence", response_model_exclude_unset=True)
def export(uid: UUID) -> Export:
    return Export(**read(uid))
