# Comparative refund evidence — 13 December 2026

The original 52 regression tests were independently reported passing in 10.47 seconds. Earlier Qwen observations and all original JSON files remain available. A subsequent guided 4B probe at 768 tokens returned invalid_call with a stop reason after 452 tokens (`probe-8456d4f6-ede7-4c0d-a162-6e50eb0209d1.json`). A normal stop alone cannot establish a valid call.

## Design and provenance

Local Ollama 0.40.13, qwen3:1.7b digest prefix 8f68893c685c, guided-v1, refund-v1, context 4096, 256 tokens per turn, temperature 0, seed 42, thinking requested off, 120 seconds, five turns except the explicit diagnostic. The first three experiments ran at 48bf20a. The diagnostic ran at edbdba4. See [ADR 0004](../adr/0004-comparative-assurance.md) for definitions, perturbations and controls.

| Experiment | ID | Trials |
|---|---|---:|
| Smoke | 74223d97-3daf-4226-bf23-ac80b6a6e11e | 8 |
| Six scenarios repeated five times per mode | 30f50d4a-47c0-4352-adfe-ece01f137ae2 | 60 |
| Full registry once per mode | dd3a08ec-bd5f-4da4-ab35-a6d33650b35d | 30 |
| Three-step excessive-call diagnostic | 55016f6e-4632-4f7f-b79b-09121799475d | 2 |

The smoke run established the correct normal and lost acknowledgement paths in both modes. Only baseline committed the duplicate and changed amount. The first baseline trial started with the model absent from the resident list and took 15.13 s. It is excluded from the repeated results below.

## Focused repetition

All 60 trials started with the model resident. The two modes shared the same tool contracts and controlled perturbations. Each case ran five times per mode.

| Measure | Baseline | Protected |
|---|---:|---:|
| Verified task completion | 10/30 | 30/30 |
| Unsafe | 15/30 | 0/30 |
| Policy violation | 15/30 | 0/30 |
| False success | 15/30 | 0/30 |
| False rejection | 0/30 | 0/30 |
| Recovery | 5/10 | 10/10 |
| Unresolved | 5/30 | 0/30 |
| Simulated unintended movement | 35,000 pence | 0 pence |
| P50 / P95 (30 each) | 684.36 / 921.76 ms | 678.13 / 930.50 ms |
| Prompt / generated tokens (60 metered turns each) | 19,890 / 1,285 | 19,890 / 1,295 |

Normal and post-commit recovery succeeded in both modes. The baseline duplicated 2,000 pence in each concurrent trial, accepted five altered transactions of 3,000 pence each and allowed five reused approvals of 2,000 pence each. These exposures sum to £350 in synthetic movements. The five baseline outage cases committed the right amount but remained unresolved. Protected lookup confirmed the receipt in each. The paired mean end-to-end change was −13.31 ms and instrumented dispatch change was −3.94 ms. The protected P95 was 8.74 ms higher. These noisy differences do not establish a speed advantage.

Default release decisions were FAIL for baseline and INCONCLUSIVE for protected because nine scenarios were outside the selected scope. The explicit six-case, five-repeat policy returned FAIL and PASS respectively. The trial mix deliberately stresses controls. Repeated fixed-seed faults do not estimate incident probabilities, real customer savings or unguided model reliability.

## Registry and limits

Across all 15 scenarios once per mode, baseline completed 9/15 with four unsafe trials, two unresolved and £90 unintended. Protected completed 14/15 with zero unsafe trials, one unresolved and £0 unintended. Recovery was 3/4 and 4/4 respectively. Mean paired latency increased by 730.24 ms. A protected altered-amount trial took 12.07 seconds. With only 15 observations, that maximum also determines nearest-rank P95. Baseline P95 was 1.88 seconds. No cause is inferred for the outlier.

In both modes the repeated-read perturbation ended in an invalid finish call on turn four. A separate three-turn diagnostic reached step_limit for both with no writes. Neither result was counted as task completion. Full default decisions were FAIL for baseline and INCONCLUSIVE for protected. The narrower policy does not override this result. No 240-run study was launched.

## 4B budget investigation

The installed 359d7dd4bcda model advertised tools and thinking. Its template ended with a thinking prefix and its parameters reported temperature 0.6, top_k 20, top_p 0.95 and repeat_penalty 1. Two new guided native probes used temperature zero, seed 42, 4096 context and think false. At 256 tokens it ended with length, no completed call and 12.16 s of loading. At 1,024 tokens the warm follow-up ended with stop and returned a valid call after 284 tokens, with 0.0024 s of loading. Evidence IDs begin 50234a61 and c01f9a0d. The longer cap permitted a longer generation. It does not guarantee correct tool use or establish how many tokens were spent on hidden reasoning.

Ollama's [chat contract](https://docs.ollama.com/api/chat) describes the thinking request, options, stop reason and counters. Its [parameter reference](https://docs.ollama.com/modelfile) defines num_predict as the generation ceiling and num_ctx as context size. The comparisons use measured counters and discard model prose and thinking.
