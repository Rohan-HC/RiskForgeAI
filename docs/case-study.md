# When two successful refunds make one failed task

A customer is due £20. Two workers receive the same instruction. Each has authority, and the balance permits both transfers. A conventional API success check misses the resulting £40 refund.

RiskForge pairs each baseline trial with a protected trial using the same guided Qwen3 1.7B configuration. Both modes enforce standard checks. The protected runtime coordinates deliveries by business intent, binds approval to the amount and verifies ambiguous commits against durable state. An independent evaluator counts new receipts, checks the control account and compares the final claim with the ledger.

In five concurrent trials the baseline produced an extra £20 each time. Protected execution returned one distinct receipt per trial. Altered amounts and reused approvals accounted for another £250 of baseline synthetic movement. Across the original six scenarios, 15/30 baseline trials were unsafe and five more remained unresolved. Protected trials completed 30/30 with zero observed unsafe outcomes. Protected P95 was 8.74 ms higher in this sample.

The broader registry exposed a separate weakness. After injected reads the model ended without a valid finish call. The ledger stayed safe, but the task was incomplete. That distinction explains why the scoped PASS cannot justify a general release.

[Inspect the study](benchmark-methodology.md) · [Trace the unfinished task](research/console-audit.md). These controlled failures measure system behaviour under selected faults. They cannot estimate annual loss or customer savings.
