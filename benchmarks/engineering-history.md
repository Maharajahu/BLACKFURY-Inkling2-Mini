# DFlash2 engineering history

All figures below are single-stream measurements on BLACKFURY's RTX 5090 at a 131,072-token context. The target uses NVFP4/MXFP8 weights, a BF16 Inkling DFlash2 drafter, an FP8 target KV cache and ByteHinge. Comparisons use fresh input, greedy decoding, identical prompts per workload and recorded output IDs. Rates count the full generated completion.

| Build or measurement | Coding decode | Notes decode | JSON Lines decode, 2,048 output | Cold prefill, coding / notes / JSON Lines |
| --- | ---: | ---: | ---: | ---: |
| Original D2 port | 179.04 | 136.87 | — | 7,790 / 7,773 / — |
| First tuned build | 242.68 | 152.10 | — | 8,030 / 8,039 / — |
| Same first tuned build, measured again in session 02 | 236.97 | 152.26 | 249.12 | 8,001 / 8,063 / 8,010 |
| Calibrated, session 02 | 276.03 | 157.73 | 260.88 | 8,268 / 8,273 / 8,279 |

1. The first session enabled measured D2 window pricing for six proposals, parallelized lexical ranking, restricted prompt staging to the drafter's live window, and accelerated interior FP8 mirror tile copies. The selector alone fell from 420.56 to 36.27 µs in its own microtest. Coding moved from 191 verifier rounds to 124–128 on the 512-output fixture. [First study and individual receipts](studies/speed-study-01/RESULTS.md)
2. Session 02 enabled a seventh proposal, priced replay independently of graph setup, captured the drafter in CUDA Graphs and combined its related projections. Correcting sliding-attention dispatch and hoisting routed expert input offsets contributed to the full candidate. Coding used 108 verifier rounds; the previous build used 128 in this session's control. Individual changes interact. The matched build-to-build gains were 16.48% coding, 3.59% notes and 4.72% JSON Lines. A separate coding screen reached 280.03 tok/s once. [Second study and per-run comparisons](studies/speed-hour-02/RESULTS.md)

The experimental targets are 450 tok/s delivered decode and 16,000 tok/s cold prefill at 128K. Compare future candidates to the calibrated build on all three fixtures. Keep group tests, standalone peaks and warm-cache rates separate from these medians.

3. Session 03 combined adaptive DFlash2 confidence and a complete-chunk global attention specialization. New medians at 128K were **284.92 coding, 159.64 notes and 272.66 JSON Lines decode**. Fresh prefill medians were **8,315 / 8,333 / 8,344 tok/s**. The three matched controls were 276.26 / 157.06 / 262.54 decode and 8,258 / 8,285 / 8,289 prefill. All nine candidate outputs matched the saved completions. Use the private launcher in speed-push-03 for this build. Session 03 report and per-stage evidence

4. Isolated native NVFP4 gate/up plus activation on the real M16384 block at offset 98,304 fell from **8.339 to 3.871 ms** on coding and **8.331 to 3.900 ms** on notes. The dynamic selection and packing are included. Both captures matched every BF16 output of the running engine. This is a staged, layer-0 prefill opportunity, separate from the full-model numbers of session 03. [Native operator measurements](studies/speed-push-03/native-w13-overlap.json)

5. Session 04 integrated exact native FP4 W13 and DOWN into all 44 eligible prefill visits. Busy experts pass their gated activation through shared memory straight into DOWN's compact input. The real layer-0 FFN at offset 98,304 fell from **13.469 to 5.084 ms** on coding and **13.477 to 5.172 ms** on notes. Median 128K cold prefill was **10,249 / 10,294 / 10,291 tok/s** on coding, notes and JSON Lines, against **8,300 / 8,323 / 8,329** on the same binary with the new routes disabled. Median decode was **285.07 / 159.69 / 272.71 tok/s**. All nine tuned responses matched the saved IDs and answers. The two internal parity runs compared 315,787,051,008 BF16 values. Use the session 04 private launcher. [Session 04 evidence](studies/speed-latency-04/RESULTS.md)

6. Session 05 removed an expanded DOWN write, fused the residual convolution, tiled the relative projection and overlapped interior prefill attention. Two verifier output rows share routed activations during decode. Cold 128K prefill reached **10,836 / 10,875 / 10,841 tok/s** and delivered decode reached **285.95 / 163.20 / 282.57 tok/s** for coding, project notes and JSON Lines. The matched session 04 control and the selected profile each ran three times on every workload. All 18 outputs matched the archived IDs and choices. [Session 05 measurements and exclusions](studies/speed-latency-05/RESULTS.md) · Session 05 private launcher

7. Session 06 optimized the drafter output head, clipped the last visit on original GEMM boundaries, and retained a small widened ring for local decode attention. Three fresh 128K requests per setting per workload gave **297.48 coding, 171.04 project notes and 293.92 JSON Lines decode tok/s**, with **11,360 / 11,382 / 11,385 cold prefill tok/s**. Compared with the preceding aligned route on the same binary, the sliding ring gained **2.55% / 2.94% / 2.55%** in decode. All 18 responses matched their original token IDs and choices. The linked artifacts retain all speculative counters. [Measured medians and ranges](studies/speed-latency-06/ring-comparison.json) and experimental launcher.

Selected the local prompt mirror (local-p-1) in the experimental speed-latency-06 launcher. All 19 boundary lengths and three chat/reset cases matched the saved outputs. See speed-latency-06/local-wide-comparison.json for the 18 cold timing runs.

Selected ls-3 in the experimental launcher after all 19 boundary lengths, three chat/reset cases and 18 cold timing runs passed. Native 128K prefill medians (control -> selected, tok/s) were code 11,485 -> 11,915, notes 11,417 -> 11,964, json 11,483 -> 11,953. Decode medians were code 299.28, notes 170.66, json 295.38. Comparison: speed-latency-06/score-comparison.json. Updated isolated profile only.

The separate exact MXFP8 prefill candidate reached median 12046.90 / 12071.70 / 12092.55 cold input tok/s for coding / project notes / JSON Lines. All 18 ON/OFF completion IDs and choices matched. See speed-latency-06/mx-experts-comparison.json; decode gain from this change alone is unconfirmed.

## Grouped FP4 prefill on the compact D2 engine

The isolated launcher selects ng-3. The identical DLL was compared with grouped NVFP4 W13 and DOWN disabled and enabled. In 18 cold runs the three median prefill rates in tokens/s were code 11999.73 -> 12317.59, prose 12021.16 -> 12409.63 and JSON 12059.92 -> 12345.41. Delivered decode was respectively 298.75 -> 299.07, 170.45 -> 170.20 and 294.53 -> 294.91. All token IDs and response choices matched their fixtures. The two real in-model raw projection comparisons passed. The isolated launcher also passed all 31 input boundaries and three original chat/reset checks. See speed-latency-06/grouped-prefill-comparison.json and profile-grouped-prefill.json. Scope: cold single-stream 131072 capacity. Code is 130560+512, prose 129024+512, JSON 129024+2048. This promotes prefill only.

In separate instrumented launches, Nsight Compute measured 104556544 bytes read and 1212160 written for one target FP4 expert W13 verify launch (69.952 us, 85.73% of peak DRAM throughput). The global decode attention sample read 272976640 and wrote 6456064 bytes (272.352 us). These counters describe single launches; they are not complete token costs.


Grouped FP4 prefill schedule, 128K: 18 whole-process runs; median prefill code 12307.04 -> 12584.94, prose 12345.50 -> 12589.04, JSON 12405.77 -> 12610.13 tok/s. Delivered decode 298.94 / 170.50 / 295.26 tok/s. All reference token IDs and choices exact. Adaptive D2 counts can vary. Edge parity 31/31, chat plus reset 3/3. Selected runtime gsch-opt in speed-latency-06; group-schedule-comparison.json.

Session 06: banked prefill coefficient reuse, 3 fresh matched pairs per workload. Cold prefill 12,650.76 tok/s coding, 12,692.53 prose and 12,657.18 JSON Lines. Same-process capability and exactness were checked at 31 boundary lengths and on chat/reset. The comparable OFF ranges and separate delivered decode are in [bank-coeff-comparison.json](studies/speed-latency-06/bank-coeff-comparison.json). Selected only in the experimental launcher.

## 2026-12-03 measured decode candidates at 128K
The same-binary D2 FFN + guarded target-head comparison used 18 fresh cold requests. Median decode OFF/ON: coding 299.91/304.12, prose 170.66/173.20, JSON Lines 294.75/299.90 tok/s. All token IDs and output choices were exact; 31 boundary lengths and three chat/reset cases passed. Every decode ON range exceeded its OFF range. The guarded head remains opt-in because the rounding envelope is empirical. See speed-latency-06/head-dense-fold-comparison.json and runs/profile-head-dense-fold-*.

## 2026-12-03 verified decode FFN folds selected
Selected the experimental launcher profile dvf-on, SHA256 56bb1558110aee38b18e2faeccd53cd4ba9ecafbfa93f9cb913d0c1b0761704b. Across 18 fresh 128K cold requests, median delivered decode (OFF/ON) was 299.03/302.04 for coding, 170.44/171.83 for notes, and 294.22/296.98 tok/s for JSON Lines. All three candidate ranges cleared control. Cold candidate prefill was 12,798, 12,844, and 12,824 tok/s respectively. Golden output IDs and choices exact, 31/31 prompt boundaries and 3/3 chat and reset cases. Gate and residual raw GPU comparators detected the deliberate differences throughout both native requests. The empirical target-head guard remains available in the separate profile-head-dense-fold.json. Details in verify-fold-comparison.json.

## 2026-12-03 DFlash2 independent controller streams
Experimental launcher now selects scd-on. Same-binary OFF/ON, three fresh 128K requests per arm and case, source and timing in controller-lanes-kv-tails-and-prefill.json.
merge: median delivered decode 300.56 -> 302.62 tok/s, candidate cold prefill 12781.94 tok/s.
prose: median delivered decode 171.42 -> 172.96 tok/s, candidate cold prefill 12795.48 tok/s.
json2k: median delivered decode 296.66 -> 299.24 tok/s, candidate cold prefill 12797.19 tok/s.
Golden token IDs and returned choices exact throughout all 18 requests. 31/31 boundary and 3/3 chat/reset cases passed. JSON speculative acceptance varies by run; see raw receipts. Prior profile retained in profile-verify-fold.json.

Local Beta promotion, 2026-12-03: the normal launcher now uses profile-beta.json (bin-beta). The previous profile.json and bin remain pinned for rollback and historical controls. Direct previous-Beta comparison: speed-latency-06/beta-promotion-parity.json.

## 2026-12-03 — sampled Beta D2, width-specific global verification attention

At 129,024 input + 2,048 output, the isolated compact-K candidate selected by verification width improved a continuation of CodeAtlas from 379.69 to 381.78 delivered tok/s (two paired wins; identical 1,697/2,158 acceptance over 350 rounds). JSON Lines measured 247.50 to 247.71 tok/s (2/4 paired wins). All 20 matched ON/OFF responses reproduced the unmodified sampled Beta on their respective input. Starting a new CodeAtlas completion at token 129,024 diverged from the original OMP continuation at its 73rd token on both arms. No change to the pinned Beta. [Report, counters and patch](studies/runs/decode-global-compact-20261203/RAPORT.md).

## 2026-12-03: D2 suffix assistance and verifier memory traffic

At 128K on one RTX 5090, the isolated sampled Inkling Beta with width-aware attention and optional suffix assistance measured **381.16 → 384.99 tok/s** on the independent 2,048-token CodeAtlas continuation, **247.91 → 246.35 tok/s** on JSON Lines and **250.93 → 254.71 tok/s** on the original OMP xhigh chat request (121,910 input + 9,162 generated). These are medians of two runs per arm, with DFlash2 active every round. IDs matched in every run. The second OMP pair also verified the streamed content and reasoning byte-for-byte. Candidate retained for opt-in experiments. The saved Beta was not promoted.

The native device interval from the verification DtoH copy to keep_conv measured 6.69 µs median on CodeAtlas and 17.84 µs on JSON Lines. Four switches for a lossless FP4 weight layout, six launch geometries and hardware-compressible VMM allocations did not yield a repeatable FFN win across both fixtures. Cold-pressure compressed weights plus scales measured 116,480,512 vs 116,480,768 reported DRAM read bytes for gate and down combined. The source-of-truth report includes follow-up draft-policy screens, all individual results, exact hashes and the candidate. Report · [Candidate manifest](studies/runs/decode-ffn-weight-tiles-20261203/candidate.json).

## 2026-12-03: request-keyed D2 sampling and causal policy selection

The new opt-in candidate keeps DFlash2 active on every round. It ranks the draft shortlist with the target's request-seeded sampling noise when recent windows yield fewer tokens. When recent verified windows sustain a higher yield, it uses ordinary draft scores and checks matching continuations from the input prompt. The target model, weights and sampling rule are unmodified.

On a single RTX 5090 at temperature 1, the same automatic mode measured **248.87 → 276.04 tok/s on JSON Lines**, **380.57 → 377.15 on CodeAtlas** and **250.17 → 271.75 on the original xhigh OMP chat**. Each number is the median of two unprofiled runs per arm. The long chat reproduced all 9,162 token IDs, visible UTF-8 bytes, reasoning bytes and finish reason on every arm. Five additional same-process checks covered seed changes, reseeding, positive and zero temperatures, and filtered sampling. Fixed full-strength coupling alone gave 248.61 → 280.55 on JSON and 381.99 → 370.26 on CodeAtlas, which motivated the automatic mode. Experimental only. Report · [Automatic candidate and switches](studies/runs/decode-ffn-weight-tiles-20261203/candidate-dual.json) · [Seed validation](studies/runs/decode-ffn-weight-tiles-20261203/dual-seed-parity.json).

## 2026-12-03: automatic D2 critical path and exact integer gate

On the isolated automatic D2 candidate, native timings accounted for 2,357 OMP rounds and 346 CodeAtlas rounds. Target verification was 89.35% / 89.83% of decode time. Across six late Nsight Systems rounds per workload, exclusive FP4 gate/up cost 2.548 / 2.568 ms, global attention 2.366 / 2.267 ms. The exact int8 DP4A gate with its activation encoder lost all 60 alternating cache-pressure microtest pairs across CodeAtlas and JSON Lines. Autotuner verdict rejected-speed. Retain the existing experimental candidate. [Report and receipts](studies/runs/decode-dual-critical-path-20261203/RAPORT.md).

## 2026-12-03: recent-first scheduling for global D2 verification attention

Added an opt-in launch-order rotation in an isolated copy of the automatic D2 engine. Same-binary OFF → ON at 128K, medians from two runs per arm on each request: CodeAtlas 383.87 → 388.63 tok/s (+1.24%), JSON Lines 280.54 → 287.05 (+2.32%), original xhigh OMP 271.46 → 280.32 (+3.27%). All six matched comparisons won. All twelve unprofiled runs reproduced their golden token IDs and outputs. D2 counts varied. Two separate near-end CodeAtlas Nsight captures put exclusive global-attention time at 2.270 → 1.882 ms per round. Two other OMP runs measured median decode board power at 412.79 → 420.38 W, with zero decode power-cap samples on either arm. FFN three-route gate grouping was exact but failed the cold-cache speed screen on both fixtures. Keep the attention candidate isolated and the existing FFN pairing. [Report](studies/runs/decode-dual-far-attention-20261203/RAPORT.md) · [Control and candidate switches](studies/runs/decode-dual-far-attention-20261203/candidate.json) · [All paired results](studies/runs/decode-dual-far-attention-20261203/summary.json).

## 2026-12-03: global D2 attention microtests after recent-first scheduling

On the RTX 5090, two native six-position captures at 128K measured attention plus merge against the previous candidate. CodeAtlas fell from 248.48 to 213.79 us (13.92% paired median), JSON Lines from 225.33 to 196.10 us (12.95%). A separate paired replay against the original kernel showed 24.02% and 29.18% lower latency. Intermediate states and final BF16 output matched byte for byte. The six-position candidate won 640/640 comparisons across ten tested context positions. Saved for integration; no full engine run. [Report and measurements](studies/runs/decode-dual-far-attention-20261203/attention-micro-v2/RAPORT.md).

## 2026-12-03: six-position decode attention, native KV versus directly packed KV

RTX 5090, global D2 verification attention plus merge only. Against the preceding micro finalist, native KV: CodeAtlas 213.66 to 203.53 us, JSON Lines 196.01 to 187.03 us. Directly packed KV with asynchronous bulk copy: CodeAtlas 213.74 to 188.44 us, JSON Lines 196.12 to 194.21 us. Including six-row quantization and append: 11.75% and 1.28% lower paired median latency. Exact cache codes and scale bits, partials and output; the packed attention won 1088/1088 holdout pairs. Timed directly against the pre-rotation original: 32.92% and 29.81% less latency with packed KV. These are isolated candidates; no full model benchmark or engine promotion. [Report and receipts](studies/runs/decode-dual-far-attention-20261203/attention-micro-v2/next/RAPORT.md).

## 2026-12-04 | Sampled single-stream D2 checkpoint

On the RTX 5090 with 129,024 uncached input and 2,048 generated tokens, the first controls and final three-run medians were 388.02 to 406.40 tok/s on code, 286.97 to 300.90 on JSON Lines, and 187.07 to 197.34 on prose. The finalist reached 13,038 to 13,050 prefill tok/s across the three inputs. All 36 runs in the last projection comparison reproduced the saved token IDs and response choices. Two replays of a separate OMP mixed stream, with 121,910 input and 9,162 output tokens, averaged 294.29 tok/s versus 280.32 on the earlier checkpoint. Both reproduced the original visible text, reasoning and token IDs. The installed Beta remains intact. [Results, launch instructions and evidence](studies/runs/overnight-500-20k-20261203/RESULTS.md).

## Archived comparisons

- [local-wide](studies/speed-latency-06/local-wide-comparison.json)
- [score](studies/speed-latency-06/score-comparison.json)
- [mx-experts](studies/speed-latency-06/mx-experts-comparison.json)
- [grouped-prefill](studies/speed-latency-06/grouped-prefill-comparison.json)
- [group-schedule](studies/speed-latency-06/group-schedule-comparison.json)
