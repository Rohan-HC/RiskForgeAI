import os
from uuid import uuid4

from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

db_port = int(os.environ.get("RISKFORGE_DB_PORT", "55432"))
if not 1 <= db_port <= 65535:
    raise ValueError("RISKFORGE_DB_PORT must be between 1 and 65535")

engine = create_engine(
    f"postgresql+psycopg://postgres@127.0.0.1:{db_port}/riskforge",
    poolclass=NullPool,
)


def seed(captured=10000, limit=8000):
    customer, order, payment = uuid4(), uuid4(), uuid4()
    with engine.begin() as db:
        db.execute(text("INSERT INTO customers VALUES (:id)"), {"id": customer})
        db.execute(text("INSERT INTO orders VALUES (:id, :customer)"),
                   {"id": order, "customer": customer})
        db.execute(text("""
            INSERT INTO payments VALUES (:id, :order, 'GBP', :captured, :limit, 'operator')
        """), {"id": payment, "order": order, "captured": captured, "limit": limit})
    return payment
