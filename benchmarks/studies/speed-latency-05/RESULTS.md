# Inkling 2 Mini DFlash2 at 128K, session 05

Single-stream RTX 5090. The control uses the saved session 04 settings. The candidate uses the same executable and CUDA kernel DLL as the control, with five tuning options enabled. Each rate below is the median of three fresh-server runs per configuration. The order alternates across workloads and reverses on repetition.

| Workload | Fresh input / output tokens | Cold prefill (tok/s) | Prefill (s) | Delivered decode (tok/s) | Decode change | Candidate TTFT (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Coding | 130,560 / 512 | 10,256 → **10,836** | 12.730 → 12.049 | 285.28 → **285.95** | +0.23% | 12.050 |
| Project notes | 129,024 / 512 | 10,244 → **10,875** | 12.595 → 11.864 | 159.51 → **163.20** | +2.32% | 11.865 |
| JSON Lines | 129,024 / 2,048 | 10,284 → **10,841** | 12.546 → 11.902 | 273.74 → **282.57** | +3.22% | 11.903 |

Decode uses the engine's unrounded post-first-token generation interval. Model loading and prompt processing have separate timers. DFlash2 uses up to seven proposals and chooses the depth adaptively, so the proposal counts can vary between runs. All 18 responses matched their archived choices and token IDs. The tests used temperature zero, no prefix cache, FP8 target KV, BF16 DFlash2, a 16,384-token prefill block and ByteHinge. JSON Lines uses all 131,072 positions, including 2,048 generated tokens. Notes ends after 129,536 occupied positions.

Measurements, ranges, load time and draft counters · Individual receipts · Pinned profile · Local launcher

## Selected changes

1. The final sum reads the compact DOWN result directly and retains the eight-expert accumulation order. Its coding diagnostic compared 13,235,650,560 BF16 values with zero differences.
2. The static convolution keeps neighboring input samples in registers and joins the residual after the original BF16 rounding. The relative-position projection shares weights across heads. Interior global attention overlaps K/V staging on the prompt path. The sampled intermediates matched the reference on independent coding and notes requests.
3. The target verifier processes two adjacent expert output rows per warp, reusing the routed activation vector. It applies the same FP32 accumulation and reduction per weight row. The notes diagnostic compared 1,477,509,120 projection values with zero differences.

Decode implementation · Model integration · Operator-level checks and positive controls

## Other measured variants

- Direct FP4 MMA preserved the measured activation and DOWN bits, but coding decode fell from 282.90 to 230.87 tok/s in the matched integration screen. Software pipelining recovered part of the loss. Both variants were excluded.
- The global FP8 K/V overlap variant preserved sampled verifier outputs; notes decode measured 162.71 tok/s in control and 161.06 enabled. An alternate grouped controller projection also changed output bits and the delivered completion. Neither is enabled.
- Fusing the prompt K/V convolution passed its 12,582,912-value sample; its two timing pairs gained under 0.5%. This remains experimental. The grouped controller normalization changed JSON Lines by about 0.1 tok/s in one comparison.
- Packing the DOWN weights improved the isolated layer-0 operator across 14 cold comparisons. Timing there excludes shared route preparation and graph replay. Mirrored-order samples and memory cost. The production experiment on three physical layers allocated 546.79 MiB for packed weights and scratch. Its parity run checked 37,711,872 values, with zero differences and 315 positive controls. Coding measured 287.55 → 285.31 tok/s and JSON Lines 282.22 → 282.50. The selected profile leaves this option disabled.

The 450 decode and 16,000 prefill targets remain open. On notes, the first multirow screen would need to reduce the average D2 round from 14.82 to 5.38 ms at the same delivered tokens per round to reach 450 tok/s. Formula and exact inputs

## Reproduction

Run `python -B serve_tuned.py --check` to verify the pinned local binaries. Benchmark cases use `python -B bench05.py fresh-control:control-04:json2k fresh-candidate:selected:json2k`. Supply unused receipt names. Run `python -B summarize.py` to rebuild the comparison from the 18 saved receipts. The selected kernel SHA-256 is `1a5a2378e3660ca3689b48bb0c30e31149a398656561e9c041008905bdb89c93`.

The served chat endpoint matched all three archived short, longer and reset responses. Chat receipt

Nine prompt lengths from 1 to 16,385 tokens matched on IDs and response choices across both arms, including the native threshold and prefill chunk boundary. Boundary receipt
