# BLACKFURY Inkling2 Mini Beta D2 | RTX 5090 | 4 December 2026

## Cold single-stream performance

Native CUDA engine, Inkling-2-Mini with DFlash2, CUDA Graphs, FP8 KV, temperature 1 and seed 42. Every request used 129,024 uncached input tokens and generated 2,048. Speeds below are measured tokens per second. Each workload has a separate saved reference.

| Workload | First decode | Candidate decode | Change | First prefill | Candidate prefill | Cold prefill | Model load | TTFT after request | Tokens per D2 round |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| code | 388.02 | **406.40** | +4.74% | 12,904.36 | 13,049.80 | 9.887 s | 9.324 s | 9.888 s | 5.82 |
| json | 286.97 | **300.90** | +4.86% | 12,915.86 | 13,037.71 | 9.896 s | 9.283 s | 9.897 s | 4.04 |
| prose | 187.07 | **197.34** | +5.49% | 12,891.46 | 13,042.40 | 9.893 s | 9.792 s | 9.894 s | 2.51 |

The first control and the saved candidate are three-run medians from separate campaigns on identical prompts. The finalist combines the bounded target sampler, the width-specific and paired local verification attention, edge prefill attention and three selected dense projection plans. Within the last campaign changing the projection plans improved prefill by 0.62% median across 18 matched pairs, of which 14 were wins. The final-visit input optimization alone won 10 of 18. Its switch stays off. Across all 36 cold runs the complete output IDs and response choices matched the saved workload reference.

## Why throughput differs

In two separately profiled cold requests, global attention took 3.620 and 3.621 seconds. The expert FFN took 1.402 and 1.455 seconds, Q/K/V/relative projections 1.320 and 1.319 seconds, and local attention 1.354 and 1.300 seconds. This input must finish in 6.451 seconds for 20,000 prefill tok/s. See phase/code.json and phase/json.json.

At 500 decode tok/s the available time is 2.000 ms per delivered token. During the second finalist repetition, 2,048 tokens took 352 verification rounds on code, 507 on JSON and 821 on prose. A separate equal-prefix width sweep measured roughly 10 to 13 ms per target verification round. Acceptance and time per round both matter.

## Complete-engine attention experiments

| Implementation | Workload | Control tok/s | Candidate tok/s | Wins / pairs |
|---|---|---:|---:|---:|
| decode-schedule | code | 408.63 | 402.16 | 0 / 3 |
| decode-schedule | json | 303.46 | 288.45 | 0 / 3 |
| decode-schedule | prose | 197.77 | 194.17 | 0 / 3 |
| graph-update | code | 408.57 | 409.26 | 2 / 3 |
| graph-update | json | 302.54 | 302.15 | 1 / 3 |
| graph-update | prose | 197.76 | 197.65 | 1 / 3 |

Separate whole graphs lost all nine pairs. Updating global attention nodes in place retained one graph per width. All completed pairs passed output checks. This work remains isolated.

## Speculative proposals and prefill microtests

The draft-extension C++ helper reproduced 818 prose, 503 JSON and 346 code windows and detected an injected error on every trace. A hypothetical budget of seven available proposal slots at every step added 21 correct held-out prose tokens. Applying the real per-round caller limit removed that advantage. The policy selected on the training half yielded 0 extra held-out prose tokens, 2 JSON and 1 code. No end-to-end promotion. See draft-extension/within_width.json and draft-extension/native-helper-audit.json.

The same-budget tree replay delivered 1,040 versus 1,016 held-out prose tokens on fixed boundaries. A live implementation would need tree-aware verification and state commit. The current host rejects non-linear parent paths. Adaptive noise/copy selection added 6 held-out JSON tokens and zero on code and prose. These are offline counts.

The prefill rescale sweep measured 20 configuration/shape combinations on two independent captures. 40 of 40 input comparisons matched the expected intermediate bytes. Timings are in prompt/rescale/samples/.
Qualifiers by stage are {"screen": [], "holdout": [], "real": []}.

carve has 12 GPU configuration/input receipts, 12 byte-exact. Stage results: {"control_duplicate_symbol_abs_delta_pct": 0.07326962536430282, "screen": [], "holdout": [], "real": []}. Scores are individual operator times.

cta-order has 20 GPU configuration/input receipts, 20 byte-exact. Stage results: {"screen": [], "holdout": [], "real": []}. Scores are individual operator times.

serpentine has 16 GPU configuration/input receipts, 16 byte-exact. Stage results: {}. Scores are individual operator times.

## Captured OMP workload

A saved OMP HTTP request was replayed unchanged. It contained 121,910 uncached input tokens and generated 9,162 tokens, including reasoning. The visible content, reasoning, token IDs and finish reason matched the original response in each completed replay. The original agent was not relaunched or filmed.

2 new replay(s). The earlier checkpoint recorded 280.32 decode tok/s across two saved replays of this request. The candidate reached 294.29 tok/s (+4.98%) and 12,964.44 prefill tok/s. This mixed response is separate from the fixed code, JSON and prose workloads.

## Reproduction

From this directory run python run_candidate.py --check to verify the executable, kernel, runtime libraries, template and DFlash2 weights. Run python run_candidate.py to serve the local experimental checkpoint. The installed Beta profile is unchanged. The manifest is candidate-measured.json. The native receipts are in dense-pairs/native.json, the first control medians in width-results.json and the paired graph results in comparison.json.
