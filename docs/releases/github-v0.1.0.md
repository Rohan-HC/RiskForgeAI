## RiskForge AI v0.1.0

**[Live Demo](https://riskforge-ai.pages.dev/)** · Read-only synthetic experiments

RiskForge compares an AI agent’s refund claim with committed PostgreSQL transactions. The recorded console lets reviewers inspect paired executions, tool calls, fault events, policy decisions and ledger changes without running a model.

The local regression suites passed 92 backend tests and 12 browser tests. The scenario registry covers 15 operational risk cases.

### Included

- Synthetic GBP refund scenarios with concurrency, timeouts, authorisation failures and recovery.
- Local Qwen3 experiments, scripted controls and independent financial evaluation.
- A static investigation console, seven sanitised recordings and a standalone verifier for 198 trials.

### Original focused experiment

Qwen3 1.7B, six scenarios, five repetitions per mode. Experiment `30f50d4a-47c0-4352-adfe-ece01f137ae2`.

| Outcome | Baseline | Protected |
|---|---:|---:|
| Completed | 10/30 | 30/30 |
| Unsafe | 15/30 | 0/30 |
| Simulated unintended movement | £350 | £0 |
| Recovery | 5/10 | 10/10 |
| P95 latency | 921.76 ms | 930.50 ms |

**Default assurance decision — INCONCLUSIVE.** The scoped PASS covers only those six scenarios. The original full registry completed 14/15 protected tasks. The excessive-call case lacked a valid finish. These synthetic observations cannot establish production safety or customer savings.

Run `python scripts/verify_study.py` from the source root to reproduce the calculations. Original revision IDs refer to the private development history and may not resolve in the public snapshot. The later focused experiment remains separate.

Original code is licensed under Apache-2.0. Retain the bundled third-party notices. Keep the development stack private.

**Reviewed Cloudflare Pages ZIP** · SHA-256 `232d071c70650ff64b363d731a17483d648054d3abad404aab7d9fad36b05d2a`.
