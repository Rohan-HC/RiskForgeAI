# ADR 0001 — Serialize synthetic refunds per payment

Accepted for the initial local simulator.

Use one PostgreSQL database, SQLAlchemy Core and explicit SQL. Alembic owns schema history. Each synthetic customer has an order with one captured GBP payment. Refunds append positive bigint amounts in pence. Every writer locks its payment first. At PostgreSQL's default READ COMMITTED isolation, the next statement sees the previous holder's committed refunds. A cumulative cap and captured balance apply together. An authorised replay returns its original ID even when the cap has since been exhausted.

A unique payment and retry-key pair protects retries. A separate business intent lets a faulty agent submit a second key for the same goal. Enforcing uniqueness on intent here would hide the duplicate scenario. A lookup followed by a fresh key is vulnerable to simultaneous reconciliation attempts. Use stable keys for concurrent replay.

A timeout after INSERT inside the transaction forces rollback. A timeout after leaving the transaction loses only the acknowledgement. A subprocess also exits immediately after commit. A replacement process reads the same job from disk and replays the stable key. The caller must retain the intent. There is no background worker or automatic job recovery.

Consequences include serial writes on hot payments and a sum over their refund history. Direct SQL writes can bypass application policy. The actor is a synthetic input and the payment operator is a fixture. This is unsuitable for authentication or real funds.
