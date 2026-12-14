# RiskForge AI engineering rules

- Work locally with synthetic data only. Never connect to real payment systems, use customer data or incur infrastructure costs.
- Use PowerShell 5.1 compatible instructions on Windows. Label any WSL commands explicitly.
- Keep other projects read-only. Record source versions and provenance. Review licences and preserve required attribution before reuse.
- Store money as integer minor units with explicit currency context. Enforce authority, available balance and policy in the same transaction. Migrate schema changes through Alembic.
- Treat agent claims as untrusted. Compare durable before and after state independently. Include negative controls and evaluator mutants when extending contracts.
- Exercise real PostgreSQL, contention and process failures for transaction changes. Run tests and report actual outcomes and limitations. Keep benchmark inputs and evidence reproducible.
- Keep architecture decisions, research and README current. Treat competitive advantages as hypotheses until demonstrated. Avoid unsupported readiness claims.
- Commit coherent milestones. Use project-specific branch names without development-tool attribution. Exclude secrets, environments, generated databases and run artifacts. Review staged files before committing.
- Keep dependencies minimal. Defer UI work until the transaction and verification foundation works.
- Reuse the local Ollama service and installed models. Probe native calling before new integrations. Run model experiments sequentially, default thinking off and bound context, output and runtime.
- Never persist hidden reasoning. Retain malformed calls, incomplete trials, policy failures and measured timing and token counters. Keep different model budgets separate in comparisons.
