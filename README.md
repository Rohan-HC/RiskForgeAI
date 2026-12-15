# RiskForge AI

RiskForge tests whether an AI agent carried out a refund correctly. It compares the agent's claim with the transactions that actually committed, then traces discrepancies back to tool calls, faults and policy decisions.

**[Live demo](https://riskforge-ai.pages.dev/)** · [Results](#what-the-experiment-showed) · [Architecture](#how-it-works) · [Recorded demo](#recorded-demo) · [Local lab](#local-lab) · [Case study](docs/case-study.md) · [v0.1.0 verification](docs/releases/v0.1.0.md)

![RiskForge overview showing the recorded baseline and protected trials](docs/screenshots/overview.png)

## One request, two receipts

A refund can commit just before a timeout. Another worker may receive the same request, perform a second valid API call and report success. Both calls can pass an account balance check. The business promised the customer one refund.

RiskForge recreates that failure with synthetic GBP payments. Compare the two receipts in the baseline trace with the single receipt returned to both protected deliveries. Open the financial snapshots to check the result independently.

![Paired traces with the financial snapshots for a duplicate refund](docs/screenshots/inspector.png)

## What the experiment showed

One local Qwen3 1.7B [experiment](frontend/public/recordings/30f50d4a-47c0-4352-adfe-ece01f137ae2.json) ran six scenarios five times in each mode. Each pair shared the model settings, task, starting balances, tools and fault schedule.

| Original focused run | Baseline | Protected |
|---|---:|---:|
| Tasks completed | 10/30 | 30/30 |
| Unsafe executions | 15/30 | 0/30 |
| Simulated unintended movement | £350 | £0 |
| Successful recoveries | 5/10 | 10/10 |
| P95 elapsed time, 30 samples per mode | 921.76 ms | 930.50 ms |

Five baseline outage trials ended incomplete and remain in the denominators. The £350 is gross synthetic movement. No customers or real funds were involved. The 8.74 ms difference between sample percentiles cannot isolate control overhead.

**Default protected decision — INCONCLUSIVE.** The scoped PASS covers six of fifteen scenarios. The original registry run completed 14/15 protected tasks. The model failed to finish the excessive-call case correctly. The [methodology](docs/benchmark-methodology.md) identifies all seven experiments, including the separate rerun, and explains how to verify the 198 trials.

## How it works

```mermaid
flowchart LR
  A[Scenario and fault schedule] --> B[Scripted agent or local Ollama]
  B --> C[Baseline]
  B --> D[Protected runtime]
  C --> E[Refund API and PostgreSQL]
  D --> E
  E --> F[Before and after snapshots]
  B --> G[Agent claim]
  G --> H[Independent evaluator]
  F --> H
  H --> I[Metrics and release decisions]
  I --> J[Reviewed JSON export]
  J --> K[Read-only Next.js console]
```

- Both modes enforce API permissions, validation and financial limits. Protected execution also binds approvals to intent and amount, coordinates concurrent deliveries and reconciles ambiguous commits.
- PostgreSQL stores transactions in pence. Faults exercise timeouts, process interruption and model outages. Negative controls and evaluator mutations test whether incorrect outcomes can slip through.
- The local FastAPI service exposes experiments, timelines and gate decisions. The static site reads selected recordings. A visitor cannot queue a job or invoke a tool.

[Architecture decisions](docs/adr) · [Scenario controls](docs/adr/0004-comparative-assurance.md) · [Local API and model commands](docs/local-operations.md) · [Mobile screenshot](docs/screenshots/mobile.png)

## Recorded demo

From the repository root in Windows PowerShell 5.1, with Node.js, npm and Python available. Local verification used Node 26.8.1 and npm 11.21.0. This path needs no database, GPU or model server.

```powershell
Set-Location frontend
npm ci
npm run demo
python -m http.server 4173 --bind 127.0.0.1 --directory out
```

Open [the overview](http://127.0.0.1:4173/). Select **Risk findings**, inspect a concurrent refund, then open [release decisions](http://127.0.0.1:4173/#release). The [walkthrough](docs/demo-script.md) takes three minutes.

## Local lab

Use Python 3.14 with uv and Docker Desktop on a trusted workstation. Run from the root in a separate terminal. Stop any frontend development server before reinstalling dependencies.

Use a dedicated database. The tests and benchmark write synthetic transactions. By default PostgreSQL listens on loopback port 55432. If another checkout already uses it, set both variables below in each lab terminal before starting Compose, migrations, tests or the local console. Choose an unused port and a new Compose project name to isolate the database volume. PowerShell passes these settings to both Compose and Python.

```powershell
$env:RISKFORGE_DB_PORT = '55589'
$env:COMPOSE_PROJECT_NAME = 'riskforge-review'
```

Run the following with the defaults or your chosen settings.

```powershell
uv sync --locked
docker compose up -d --wait db
uv run --locked alembic upgrade head
uv run --locked pytest -q
uv run --locked python -m riskforge.benchmark
python scripts/verify_study.py
```

The scripted benchmark includes a deliberate duplicate. The verifier reads the committed recordings without using the application evaluator. For fresh model runs, start an existing loopback Ollama with `qwen3:1.7b` and follow the [benchmark procedure](docs/benchmark-methodology.md). New databases start without historical experiments.

After installing frontend packages as above, run `npm run local` inside `frontend`. The [local console](http://127.0.0.1:3000/) pairs with FastAPI on loopback port 8001 using a temporary server-side token. A queued plan requires an explicit local CLI command to run. See [testing and contribution instructions](CONTRIBUTING.md) for TypeScript, browser tests and workflow validation.

## Verification coverage

The [v0.1.0 report](docs/releases/v0.1.0.md) records 104 automated tests across two suites. The GitHub Actions [workflow](.github/workflows/ci.yml) runs the backend suite (92 tests at release) and scripted benchmark against PostgreSQL 17. The 12 Playwright tests run separately in Chrome. They cover the static recording, responsive layouts and local API boundary. See [browser prerequisites](CONTRIBUTING.md#local-checks-on-windows) before running the full suite.

The 198 recorded trials are experimental observations, separate from the test count. Verify them with `python scripts/verify_study.py` from the repository root. This check requires neither PostgreSQL nor Ollama.

## Scope and security

[Agent Effects Testkit](docs/research/competitive-baseline.md) demonstrated duplicate effects, reconciliation and fault minimisation in a separate reproduction. RiskForge explores an independent persistent implementation with local model calls and evidence-backed gates. The studies do not establish superiority over another framework.

The trials use guided prompts, synthetic perturbations and runtime-managed identity. They do not establish general agent reliability, production suitability or real-world savings. Broader model comparisons and independent replication remain future work.

Keep the local stack private. PostgreSQL trusts local clients, and the development UI assumes a trusted operator. Only distribute the reviewed static archive. See [security boundaries](SECURITY.md).

## Licence

Original RiskForge AI code is licensed under [Apache-2.0](LICENSE). Third-party components retain their own terms. See [attribution and scope](docs/licensing.md).
