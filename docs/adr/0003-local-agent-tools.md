# ADR 0003 — Constrain native model actions to one synthetic job

Accepted for local Ollama experiments.

Use the already running loopback service through HTTPX with proxies disabled. Only the two installed Qwen tags are supported. Capture the installed digest and issue a native chat request with tools. Never pull models or manage GPU containers. Process one case at a time in a single CLI invocation. Run separate commands synchronously.

The model chooses tools. The harness owns payment, actor, intent and stable retry key. The model supplies the exact integer amount, chooses when to check the ledger and reports a terminal outcome. A successful finish binds to the last observed receipt. Wrong amounts, extra fields, parallel calls, unexpected ordering and truncated generations cannot trigger a write. This measures compliance with an explicit recovery protocol. It does not measure autonomous retry-key selection. The host enforces idempotency even if the model is unsafe.

A first-attempt fault is visible only as timeout. A read after rollback should find nothing and require a retry. A read after commitment should find the receipt. A trial needs a complete protocol and a valid independently checked ledger delta. Denial with no action fails even if the balance is unchanged.

Store JSON outside Git before execution, at tool boundaries and at completion. Save native calls, tool results, sampling options and timing counters. Discard model prose and thinking. Do not log HTTP bodies or exception text. No repair, fallback to text parsing or automatic model retry. Keep failures in the denominator.

The timeout covers the asynchronous agent loop. Synchronous SQL operations and final evidence collection can extend wall time. Process death can leave a partial checkpoint. A separate offline report checks saved financial outcomes and groups by configuration and digest. Evidence remains unsigned and mutable. The smoke criterion requires full scenario coverage with zero failures for a configuration. This is a development check only.
