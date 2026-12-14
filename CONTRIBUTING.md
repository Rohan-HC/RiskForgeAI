# Contributing

Read [AGENTS.md](AGENTS.md), [security boundaries](SECURITY.md) and [licensing terms](docs/licensing.md). Submit only code you have the right to contribute under Apache-2.0. Preserve third-party notices. For an issue, describe the scenario, expected and observed ledger deltas, version and a minimal synthetic reproduction.

Work on a short `features/` branch. Keep changes scoped, preserve failed trials, include negative controls for evaluator changes and document decisions affecting financial semantics. Keep migrations and dependency locks in sync. Exclude environment files, generated databases, raw logs and machine-specific paths.

## Local checks on Windows

Use the [README setup](README.md#local-lab) and a dedicated test database. Run these from the root before starting the frontend servers.

```powershell
uv lock --check
uv sync --locked
docker compose up -d --wait db
uv run --locked alembic upgrade head
uv run --locked pytest -q
uv run --locked python -m riskforge.benchmark
python scripts/verify_study.py
Set-Location frontend
npm ci
npx tsc --noEmit
npm run demo
npx playwright test tests/publication.spec.ts
```

Browser checks use installed Chrome. The offline tests intercept the built files and require no running services. For all tests, start the README static server on 4173 and `npm run local` in another frontend terminal. Use an existing Ollama with a supported model and a local database containing a completed comparison for the live overview. Start a smoke run using the [methodology](docs/benchmark-methodology.md) if needed. In a third terminal run `npm test` inside `frontend`. The live test queues a synthetic plan and the screenshot test refreshes tracked PNGs. Review image changes before staging.

Run `actionlint .github/workflows/ci.yml` with actionlint installed. CI covers the backend with mock adapters and PostgreSQL. Browser checks and native model experiments are separate. Include local commands, outcomes, remaining risks and any changes to public evidence in the pull request. Never include scan reports containing sensitive matches.
