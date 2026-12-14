# ADR 0002 — Verify one fresh refund against durable state

Accepted for the first experiment matrix.

Use a fresh payment per trial. Read the payment and its refunds in a separate read-only REPEATABLE READ transaction before and after agent execution. Compare immutable history by refund ID and assert the expected delta, actor, intent, amount, cumulative limits and receipt identity. Compute eligibility from the initial payment independently of write-path decisions.

A retry within a trial can reuse an existing receipt. A goal requiring a new refund cannot claim a receipt present at baseline. The verifier assumes exclusive ownership of that payment during a trial. It cannot detect side effects on unrelated payments or compromise of the database. Concurrent tests assert aggregate invariants separately.

Keep both valid controls and invalid examples. Targeted in-memory source mutations must actually accept the bad example while the original rejects it. These four mutations provide regression evidence only for the specific defects exercised.

The benchmark command requires the known naive failure and exact passing controls. Raw snapshots support inspection but are unsigned. The exit status tests simulator behaviour, and cannot certify an agent for deployment.
