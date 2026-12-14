# Local native financial tools — 13 December 2026

The existing Ollama service ran sequentially on the owner's Windows development machine (reported RTX 3050 4 GB and 16 GB RAM). The locally observed 4B allocation was 82% GPU and 18% CPU at 4,096 context. No downloads or container changes were needed for Ollama.

Installed model digest prefixes were `8f68893c685c` (1.7B) and `359d7dd4bcda` (4B). Full digests are in the local evidence. Each trial received a new synthetic GBP payment. Normal and fault cases requested 2,000 pence. Guest used the same amount without permission. The limit case requested 9,000 against an 8,000 cap.

## Native probes

The first 1.7B probe returned one valid tool call in 24 output tokens. Three 4B probes reached the 256-token cap before producing a usable call. These included a plain request at temperature zero and guided requests at zero and 0.6. At temperature 0.6 with 768 tokens and a guided request, 4B returned the correct call with thinking both enabled and disabled in separate runs. Each used 393 output tokens.

The installed 4B template included a thinking prefix. Setting the HTTP thinking flag to false cannot establish that the model spent no tokens on intermediate processing. No model prose or thinking was saved. Early probe records predate explicit temperature and seed fields. The original settings were temperature zero and seed 42.

## Ledger experiments

Five cases per configuration, one observation per case. Each turn used native tools, seed 42, temperature zero, 4,096 context and thinking requested off. The default budget was 256 output tokens per turn, five calls and 120 seconds per case. The separate larger-budget condition used 1,024 tokens and 180 seconds. Its order was normal, after, before, guest, limit. The two default runs used normal, before, after, guest, limit.

The matched 1.7B run completed all 13 calls. Every matched 4B trial ended with `done_reason=length` on the first turn. No tool executed in these five trials. Two had unchanged financial state consistent with denial, but never completed the required protocol. A separate 4B normal trial with the /no_think prompt hint also truncated at 256 tokens in 14.52 seconds.

Results are smoke observations. The system prompt specifies the recovery procedure, the adapter constrains each tool and the host binds the key. These runs test structured tool compliance within those constraints. They do not measure open-ended financial judgement or establish repeatability. Load state and prompt caching varied. The longer-budget condition is a diagnostic follow-up, so its latency cannot establish a model-only speed difference.

Run `uv run --locked python -m riskforge.model_report` from the repository root to recheck local records. The report groups all retained trials by configuration. It will include subsequent runs. Durations below sum across turns or, for end-to-end time, across trials. Generation time excludes prompt processing. Token counts include all turns, including failed generations.

| Model / per-turn limit | Passed | Load (s) | Prompt (s) | Generation (s) | Prompt tokens | Output tokens | End-to-end (s) |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1.7B / 256 | 5/5 | 11.574 | 4.331 | 3.015 | 4,461 | 276 | 19.739 |
| 4B / 256 | 0/5 | 9.406 | 0.844 | 72.037 | 1,520 | 1,280 | 82.725 |
| 4B / 256 with hint | 0/1 | 0.002 | 0.511 | 13.859 | 308 | 256 | 14.516 |
| 4B / 1,024 | 5/5 | 0.038 | 21.726 | 282.308 | 4,383 | 4,693 | 306.666 |

The two passing configurations each executed the refund, recovered from both fault boundaries and correctly reported both denials. The 4B model took 91.52 seconds for rollback recovery and 75.61 seconds for lost acknowledgement recovery at the larger budget. Prefer 1.7B for local iteration. A matched repeated comparison needs an agreed common budget and a protocol for cold versus warm starts. The 240-run experiment has not been started.
