# Sampled 128K development checkpoint

Native CUDA engine, Inkling-2-Mini with DFlash2, CUDA Graphs, FP8 KV, temperature 1 and seed 42. Every request used 129,024 uncached input tokens and generated 2,048. Speeds below are measured tokens per second. Each workload has a separate saved reference.

| Workload | First decode | Candidate decode | Change | First prefill | Candidate prefill | Cold prefill | Model load | TTFT after request | Tokens per D2 round |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| code | 388.02 | **406.40** | +4.74% | 12,904.36 | 13,049.80 | 9.887 s | 9.324 s | 9.888 s | 5.82 |
| json | 286.97 | **300.90** | +4.86% | 12,915.86 | 13,037.71 | 9.896 s | 9.283 s | 9.897 s | 4.04 |
| prose | 187.07 | **197.34** | +5.49% | 12,891.46 | 13,042.40 | 9.893 s | 9.792 s | 9.894 s | 2.51 |

The first control and the saved candidate are three-run medians from separate campaigns on identical prompts. The finalist combines the bounded target sampler, the width-specific and paired local verification attention, edge prefill attention and three selected dense projection plans. Within the last campaign changing the projection plans improved prefill by 0.62% median across 18 matched pairs, of which 14 were wins. The final-visit input optimization alone won 10 of 18. Its switch stays off. Across all 36 cold runs the complete output IDs and response choices matched the saved workload reference.
