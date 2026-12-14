from uuid import UUID

from fastapi import FastAPI, HTTPException

from .db import seed
from .dashboard import router
from .ledger import Fault, Rejected, Request, refund

app = FastAPI(title="RiskForge synthetic refunds")
app.include_router(router)


@app.post("/payments")
def create_payment():
    return {"payment": seed()}


@app.post("/refunds/{key}")
def submit(key: UUID, request: Request, fault: Fault = Fault.NONE):
    try:
        return {"refund": refund(request, key, fault, sandbox_api=True)}
    except TimeoutError as exc:
        raise HTTPException(504, "outcome unknown") from exc
    except Rejected as exc:
        status = {"unknown_payment": 404, "unauthorised": 403}.get(str(exc), 409)
        raise HTTPException(status, str(exc)) from exc
