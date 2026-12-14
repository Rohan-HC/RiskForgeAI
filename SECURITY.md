# Security policy

RiskForge AI v0.1.0 is a local research candidate. Use synthetic data only. No release has a production support commitment.

## Reporting a concern

Use GitHub's private vulnerability reporting option once enabled by the owner. If unavailable, request a private channel from the maintainer without posting exploit details or data. Include the revision, affected component, synthetic reproduction, expected boundary and observed impact. Never attach secrets, private reasoning, full environment dumps or live financial records. No response SLA is promised.

## Boundaries

- Serve only the reviewed static export at a dedicated origin. Keep the source tree, development server, API, model service, raw evidence and PostgreSQL private. Avoid adding Functions, Workers, API redirects or analytics to the demo.
- Compose binds PostgreSQL to 127.0.0.1:55432 with trust authentication. Local clients and peers on its Docker network can access the database without credentials. Use a trusted, isolated machine.
- The local launcher keeps its temporary bearer credential server-side. The versioned API requires authentication. The development UI assumes a trusted local user and the legacy simulator has unauthenticated operations. Never tunnel or forward these ports.
- Treat recordings as public data. Synthetic identifiers, model digests, revisions, timestamps and counters are intentional. Exclude raw prompts, model reasoning, secrets and workstation identifiers. Review every regeneration.
- If a credential is suspected, stop distribution, revoke or rotate it first, identify affected copies and coordinate any history changes with the owner. Deleting a file in a later commit leaves earlier versions accessible.

See the [release review](docs/releases/v0.1.0.md) for checks and limits.
