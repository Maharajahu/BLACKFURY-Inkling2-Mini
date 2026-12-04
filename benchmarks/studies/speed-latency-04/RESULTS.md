# Inkling 2 Mini on BLACKFURY Beta D2

The workload uses one RTX 5090, one conversation, a 131,072-token context, NVFP4/MXFP8 target weights, the BF16 Inkling DFlash2 drafter, seven possible proposals, CUDA Graphs, the FP8 target KV cache and ByteHinge. Each timing request starts its own server, sends the complete input with no prefix cache and runs greedy decoding with seed 42. The server measures time to first token after model loading. Coding uses 130,560 input tokens and 512 output tokens. Notes uses 129,024 and 512. JSON Lines uses 129,024 and 2,048.

## Repeated 128K results

The final comparison contains three fresh-server runs per workload per arm, with the same kernel DLL, target checkpoint, drafter and prompt. The baseline switches off the routed FP4 projections. Values are medians. Timing excludes instrumentation. The server reported a median model load of 8.9 seconds with the original path and 9.0 seconds with the tuned path on all three workloads.

| Workload | Fresh input / output | Cold prefill tok/s, old → tuned | Prefill time, old → tuned | Decode tok/s, old → tuned | Tuned TTFT |
| --- | ---: | ---: | ---: | ---: | ---: |
| Coding | 130,560 / 512 | 8,300 → **10,249** | 15.730 → 12.739 s | 284.51 → 285.07 | 12.740 s |
| Project notes | 129,024 / 512 | 8,323 → **10,294** | 15.502 → 12.533 s | 159.73 → 159.69 | 12.535 s |
| JSON Lines | 129,024 / 2,048 | 8,329 → **10,291** | 15.491 → 12.537 s | 273.00 → 272.71 | 12.538 s |

The prefill improvement is 23.48–23.69% in throughput. The measured saving is 2.95–2.99 seconds per prompt. Decode stays within the observed run-to-run spread. All nine tuned completions reproduced the archived token IDs and answer bytes. The adaptive drafter can change the number of proposals. Its accepted counts on the tuned runs were 405 on coding, 301 on notes and 1,575 on JSON Lines. Per-run spread and draft counters · Eighteen source receipts

### Real layer-0 projection latency

This is the 16,384-row block starting at prompt offset 98,304, measured independently on each real request. The total covers gate/up and DOWN, including their quantization.

| Workload | Original gate/up + DOWN | Tuned gate/up + DOWN | Less stage time |
| --- | ---: | ---: | ---: |
| Coding | 8.505 + 4.964 = 13.469 ms | 2.816 + 2.267 = 5.084 ms | 62.26% |
| Project notes | 8.509 + 4.968 = 13.477 ms | 2.864 + 2.309 = 5.172 ms | 61.62% |

The selected module passed 1,408 tensor comparisons encompassing 315,787,051,008 BF16 values across the two full prompts, with zero differing bit patterns. The same profile passed all three short, longer and reset chat checks. Internal coding parity · Internal notes parity · Chat results

The threshold check replayed fresh prompts of 8,191, 8,192, 8,193, 9,000 and 12,288 tokens with both configurations. The 8,191-row case took the original path. All five output comparisons passed, including the scratch-fit fallback at the native threshold. Boundary results

Start the selected private runtime with Start Inkling D2 tuned.cmd. The pinned kernel DLL has SHA-256 `81455dab1dff24edbbd1776d86a89286553a7d9b4e2e8ff75908944a9e2daba8`. CUDA source · Model integration

## Changes to the expert projections

The first change puts the native FP4 gate/up projection inside the engine. The activation quantizer produces compact FP4 codes and per-block scales while retaining the regular inputs for lightly used experts. The GPU builds the route map from the live prompt. Experts with at least 192 routes use cuBLASLt. The other experts retain the existing grouped kernel. The engine packs scale tiles using its existing attention workspace and caches cuBLASLt descriptors by routed group size.

The second change applies the same split to the DOWN projection. The third connects the two projections for the busy experts. After gate/up, one thread block computes a gated row, keeps it in shared memory and writes the already quantized input in the order DOWN consumes. The original quantization and BF16 rounding boundaries are preserved. The smaller experts retain their original activation buffer. The last scheduling change sizes launches using the current expert counts.

The path is eligible for NVFP4 prompt blocks of at least 8,192 rows. The linked path also checks both scratch layouts for sufficient capacity. The implementation reuses the target's existing attention buffers for activation data. cuBLASLt can allocate its own library resources.

## Evidence

An early same-build comparison enabled gate/up alone. In the order coding, notes and JSON Lines, cold prefill moved from 8,325 / 8,327 / 8,325 to 9,445 / 9,449 / 9,477 tok/s. Adding native DOWN produced 10,059 / 10,081 / 10,046 on the first matched controls of the second build. Linking the intermediate added another 1.5–2.0% on the next three screens. Sizing the launches from the live counts added 0.2–0.8% on the three subsequent screens. These intermediate screens show how the optimization developed. The final comparison uses repeated measurements against the original path.

The real layer-0 timings use CUDA events in a separate instrumented run. Both arms include input quantization, expert selection, projection and writeback. The linked path moves some DOWN preparation into the first interval, so the sum of both intervals is the useful comparison. Startup and first-use effects remain included in end-to-end prefill and TTFT.

The byte comparisons execute the original expert projection on the same routed inputs and inspect every BF16 output of both projections. The linked path also compares the busy experts' FP32 row maxima against the independent quantizer. An injected one-bit difference exercises the comparison. Each normal timing run separately checks generated IDs, completion text and finish metadata against its saved reference.

Raw prompts, responses, timings and diagnostics are indexed by the run directories. Each summary includes the executable and kernel-module hashes. Runs · Benchmark driver · Launcher configuration

## Additional experiments

Two instrumented requests exercised 240 common pairs of inner dimension and padded expert size. Four alternative cuBLASLt plans consistently beat the default by at least 5% in the warm matrix microtests. Applying those four plans together gave 10,238 vs 10,275 tok/s on coding, 10,244 vs 10,316 on notes, and 10,309 vs 10,294 on JSON Lines. The private launcher retains the default matrix plans. Microtest selections · Selection criteria

An independent D2 test shared the global verification attention's value columns among warps within a block. On coding, 24 comparisons covered 204,472,320 bytes of attention partials. On notes, 28 comparisons covered 221,894,400 bytes. Each matched the original GPU results, including softmax normalization. The coding screen moved from 284.20 to 285.47 decode tok/s. The 2,048-token JSON Lines screen moved from 273.20 to 272.08. This remains an experiment. Coding diagnostics · Notes diagnostics

The same coding input gave 10,251 tok/s at a 64-route cutoff, 10,249 at 192 and 10,223 at 384 in individual trials. The selected cutoff is 192, which was also validated on notes and JSON Lines. 64 · 192 · 384
