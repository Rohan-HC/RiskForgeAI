# Agent Effects Testkit baseline

[Source at the inspected revision](https://github.com/eschmidt01/agent-effects-testkit/tree/1dcdc3466455d70dee3d878303385ca2588e4a0a)
(version 0.1.0a2, commit 1dcdc3466455d70dee3d878303385ca2588e4a0a).
The local checkout matched this revision. The following observations come from the project owner's local reproduction. This implementation session inspected source without rerunning or changing that checkout.

| Lost acknowledgement trial | Observed result | Refunds (expected 1) |
|---|---|---:|
| Naive | FAIL | 2 |
| Idempotent | PASS | 1 |
| Reconciliation | PASS | 1 |

Failure signatures were `duplicate_business_effect` and `refund_cardinality`.
Minimisation took 5 evaluations and reached a locally minimal case with 1 fault and 0 noise records. HTML failure report generation succeeded.

## Source inspection

- In `src/agent_effects/runner.py` and `docs/ARCHITECTURE.md`, trials pair an actor and goal with an isolated simulated world, an adapter, a recorder and a semantic fault schedule. Contracts evaluate outcomes from snapshots and run evidence. Failure bundles retain cases, traces and violations.
- In `faults.py`, the effect scope distinguishes a blocked operation from an acknowledgement lost after a simulated mutation. Operation occurrence selects the fault. The refund example in `examples/refund.py` exercises permission checks and alternative retry strategies.
- `tests/test_refund_example.py` includes false-looking success with duplicate effects, stable retries, reconciliation, least privilege, authorisation and generated cases. `tests/test_hypothesis_refund.py` checks the idempotent agent. `tests/test_hierarchical_shrinker.py` covers reduction.
- `shrink.py` and `docs/SHRINKING.md` describe deterministic reductions including partition removal and earlier fault occurrences. Candidates must be valid, smaller and preserve the failure signature. Budgets and available reducers bound the guarantee.
- Upstream LICENSE is Apache-2.0. NOTICE credits the Agent Effects contributors, copyright 2026. RiskForge uses independently written code. For future redistribution of upstream material retain applicable notices, supply the licence, mark changed files and carry forward relevant NOTICE attribution.

## Hypotheses to test

Outcome contracts, adversarial scenarios, adapters, approval checks and portable evidence already overlap. Compare actual database commits, simultaneous writers, process death and atomic cumulative caps against equivalent upstream adapters under the same inputs. Evaluate detector sensitivity with seeded wrong outcomes and false-positive controls. Later compare real LLM integrations, model benchmarks, evidence-backed release gates and investigation workflows against other tools. This inspection establishes neither exclusivity nor commercial demand.
