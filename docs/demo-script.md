# Three-minute recorded demonstration

Open the static site at the original focused overview. Keep the recording label visible. Use the overview experiment ending in `7ae2`.

**0:00–0:25 · Overview**

“This console replays local model experiments on synthetic payments. Nothing here sends a refund or calls a model. Our question is simple. When an agent says it refunded £20, what actually changed?”

**0:25–1:10 · Risk findings → Critical → concurrent refund**

“Two workers received one instruction. Both can make a valid request. Follow the two deliveries and expand the financial snapshots. Count distinct receipts. The baseline committed twice. The protected runtime associates both deliveries with one intent. Both workers can receive a receipt, while only one £20 refund commits.” Point to the receipt IDs on both sides.

**1:10–1:50 · Compare**

“These are the original sixty trials. Each mode ran the same six scenarios five times. The baseline completed ten tasks, produced fifteen unsafe results and left five ambiguous. Protected execution completed thirty. The £350 adds duplicate, altered and reused transactions. It is simulated exposure. The two P95 measurements differ by about nine milliseconds.” Show the recovery denominator.

**1:50–2:35 · Release → original registry ending in `b35d`**

“The scoped policy passes six cases. The default decision is inconclusive. Switch to the fifteen-case registry. One protected task did not finish correctly. The model stopped without the required final call. No incorrect refund occurred, but we still cannot mark the task complete.” Open the excessive execution finding.

**2:35–3:00 · Evidence**

“Check the recorded model and revision, then export the JSON. The repository verifier recomputes the result from snapshots and claims. It keeps later experiments separate so another reviewer can reproduce exactly which thirty observations went into each column.”
