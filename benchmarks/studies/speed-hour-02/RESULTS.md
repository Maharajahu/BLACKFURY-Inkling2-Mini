# BLACKFURY Inkling 2 Mini Beta D2, second tuning session

Private RTX 5090 candidate, 3 December 2026. Start it with Start Inkling D2 tuned.cmd. The selected runtime is pinned in profile-tuned.json.

## Fresh-server comparisons

Each request used one stream, a 131,072-token context, the same NVFP4/MXFP8 target, its BF16 DFlash2 drafter, FP8 target KV, ByteHinge, temperature zero and zero cached input tokens. Requests used the raw completions API. Decode includes every generated token. Rates are medians of the named runs. Times are from server telemetry and exclude model loading.

| Prompt | Input / output tokens | Old decode | New decode | Change | Old prefill | New prefill | Old / new TTFT (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Merge intervals | 130,560 / 512 | 236.97 | 276.03 | +16.48% | 8,001 | 8,268 | 16.319 / 15.793 |
| Project notes | 129,024 / 512 | 152.26 | 157.73 | +3.59% | 8,063 | 8,273 | 16.002 / 15.597 |
| JSON Lines | 129,024 / 2,048 | 249.12 | 260.88 | +4.72% | 8,010 | 8,279 | 16.110 / 15.585 |

The former first tuning session recorded 242.68 tok/s on merge intervals and 152.10 on project notes. The Old column here uses new runs of that same tuned build on the same fixtures.

## What changed

* The verifier can use seven DFlash2 proposals and one pending position. The host selects depth from estimated accepted tokens per millisecond. It accounts for graph warmup in request timings and excludes the first two visits at a width when learning its replay cost.
* The BF16 drafter replays its proposal body through a CUDA Graph. Its Q/K/V, context K/V and gate/up projections use grouped weight storage and wider GEMMs. The target's 128K prompt retains its original projection arithmetic.
* The local attention path accepts the actual ring geometry. The packed prefill expert kernels retain input route offsets across K tiles for FP4 and FP8 up and down projections.
* Source can be inspected in the selected kernel tree and the selected host. The selected drafter is Inkling-2-Mini-DFlash2. The startup command and SHA-256 pins are checked by the launcher.

## Screened alternatives

The large prefill GEMM first changed output token 18, from ID 150583 to 153667. The strided batched GEMM first changed token 32, from 151800 to 150131. Both were excluded. A history-assisted D2 proposal was inconsistent across workloads. Grouped prefill CTA order reached 280.03 tok/s on one coding screen with a matching output, while its prefill remained inside the calibrated runtime's observed range. Fixed draft depth, integer expert dots, four-route grouping and alternative grids also have individual receipts under runs/.

The coding and notes instrumented trials covered 18 grids for each of four expert projections on real inputs. They compared each output against the original grid in GPU-produced FP32 bytes across all active rows before ranking. Each timing was a median of five groups of five launches on the same resident weights. These are cache-hot kernel measurements. The profiling runs and layout screens are excluded from the final comparison.

## Individual runs

| Run | Prefill (s) | Prefill (tok/s) | Decode (tok/s) | D2 rounds | Accepted / proposed |
| --- | ---: | ---: | ---: | ---: | ---: |
| base-coding | 16.256 | 8031.38 | 237.93 | 128 | 383 / 571 |
| base-rep | 16.380 | 7970.75 | 236.02 | 128 | 383 / 571 |
| cal-code | 15.780 | 8273.96 | 275.35 | 108 | 403 / 673 |
| cal-repeat-code | 15.804 | 8261.26 | 276.71 | 108 | 403 / 678 |
| base-notes | 16.023 | 8052.63 | 151.94 | 209 | 303 / 850 |
| base-notes-b | 15.980 | 8074.34 | 152.58 | 209 | 303 / 849 |
| cal-notes | 15.621 | 8259.86 | 158.57 | 206 | 306 / 886 |
| cal-repeat-notes | 15.570 | 8286.50 | 156.89 | 211 | 301 / 833 |
| ref-json2k | 16.019 | 8054.67 | 249.54 | 500 | 1547 / 2592 |
| base-long-b | 16.198 | 7965.29 | 248.70 | 501 | 1546 / 2649 |
| cal-long | 15.584 | 8279.09 | 260.38 | 474 | 1573 / 3058 |
| cal-repeat-long | 15.583 | 8279.88 | 261.37 | 473 | 1574 / 3048 |

For each candidate, the verifier compared the full token ID array, output text and finish metadata on a fixed checkpoint. The JSON Lines token fixture preserves the original instruction suffix with 1,536 padding tokens removed to fit 129,024 fresh input tokens and 2,048 generated tokens. Its SHA-256 is recorded in each receipt. The reference for that case is the saved response from the previous tuned binary. These timing prompts do not score coding correctness or isolate throughput of visible prose.

The packaged launcher at 128K reproduced the reference completion.

The actual chat endpoint also matched archived target-only responses on the short, long and reset requests.
