# BLACKFURY Inkling2 mini Beta D2 tuned

The tuned single-stream profile raised median decode throughput by 35.6% on the merge-intervals coding prompt and 11.1% on a second prompt about project notes. Prefill improved by 3.1% and 3.4%, respectively. The first tuned engine reached 241.77 tok/s on merge intervals. The final candidate reached 247.09 tok/s in screening.

## Cold 128K comparison

Each cell is the median of two fresh-server runs, on one RTX 5090. Both profiles use the same Inkling 2 Mini NVFP4/MXFP8 checkpoint, its BF16 DFlash2 drafter, ByteHinge, FP8 target KV, greedy decoding, zero prompt cache and a 131,072-token window. Both requests generated 512 tokens. The first used 130,560 input tokens and the second 129,024. Decode covers the entire generated completion, including any reasoning or formatting tokens.

| Workload | Metric | Original | Tuned | Change |
| --- | --- | ---: | ---: | ---: |
| Merge intervals | Decode, tok/s | 179.04 | 242.68 | +35.6% |
| Merge intervals | Prefill, tok/s | 7,790 | 8,030 | +3.1% |
| Merge intervals | Time to first token, s | 16.762 | 16.261 | −0.501 s |
| Project notes | Decode, tok/s | 136.87 | 152.10 | +11.1% |
| Project notes | Prefill, tok/s | 7,773 | 8,039 | +3.4% |
| Project notes | Time to first token, s | 16.601 | 16.051 | −0.550 s |

The stock results come from the earlier two-control comparisons in the same session. The final candidate repetitions followed those controls. Its individual coding decode rates were 246.51 and 238.86 tok/s. Project notes produced 152.03 and 152.16 tok/s. On each prompt all measured tuned completions matched the original token IDs, text bytes and finish reason. Each server log records the D2 decisions, and each summary pins the runtime hashes. All timing comparisons above were run without a profiler.

Merge intervals receipts: stock A, stock B, tuned A, tuned B. Project notes receipts: stock A, stock B, tuned A, tuned B.

The final profile also passed three chat replay checks against archived serial outputs: a 40-token coding prompt, a 4,139-token request, and the short prompt again on the same server. DFlash2 accepted draft tokens on every request.

## Changes that contributed

* The Inkling host supplies the DFlash2 depth planner with a verification-time table. Without a table its fallback caps the chosen depth at three. Six depths use a shared initial estimate of 14.9 ms and the controller records observed window times during generation. Raising the proposal cap alone had negligible effect. With tuning, the coding prompt needed 124–128 rounds to deliver the same 512 tokens, down from 191. Project notes needed 209 rounds, down from 263.
* The CUDA draft selector ranks vocabulary tiles in parallel, then merges their top 16 with the same tie ordering. A standalone six-row correctness and timing probe gave 420.56 to 36.27 µs median for the selector across 12 alternating measurements per implementation. Selector timings
* Prefill stages only the trailing prompt states the drafter can access, and uses 16,384-token chunks in the target. The end-to-end chunk-size screens are 8,192, 12,288 and 16,384.
* A separate Nsight Systems capture found 509 ms in global attention in one late 8,192-token block. Placing its outer accumulators in explicit thread-local storage reduced compiler-reported spills but slowed the full prompt to 7,674 tok/s.
* The selected attention kernel issues unconditional 16-byte asynchronous K/V copies for fully valid interior tiles of the widened FP8 mirror. Partial tiles and rings retain the masked path. The previous implementation's 16,384-token chunk produced 7,912 and 7,905 tok/s on merge intervals. The final repetitions reached 8,038 and 8,021 tok/s. The decode range overlaps between these kernel variants.

## Launch and reproduce

Run `Start Inkling D2 tuned.cmd` from this directory. Pass `--check` to verify the configured runtime, CUDA libraries, grammar, template and drafter and print the launch settings. The candidate shares the original checkpoint and uses its own host and CUDA module. Its settings and runtime hashes are in profile-tuned.json.

For a fresh cold comparison, give each receipt a new name and run:

```powershell
python -B bench.py new-stock:stock:4:merge:8192 new-tuned:tuned:6:merge:16384
```

The launcher's default endpoint is 127.0.0.1:30953. The benchmark uses port 30968 and the local autotuner's GPU lease.
