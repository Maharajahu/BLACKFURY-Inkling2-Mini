# Running the release checks

## 128K native throughput

The published table uses three saved completion prompts. The code fixture comes from an earlier agent session. The JSON Lines fixture asks for Python source. The prose fixture asks for a tutorial. Each run opened a new CUDA server from the extracted Windows package. The harness changed the port, set the window to 131,072 and selected the packaged model ID. It kept the release prefill block of 8,192, DFlash2, CUDA Graphs, FP8 KV, retained-prefix support and ByteHinge. Each request processed 129,024 fresh input tokens and generated 2,048 on one stream. Runs rotated across workloads. [Nine individual measurements, hashes and sampling parameters](release-128k.json)

Temperature was 1.0 with seed 42. These are raw token-ID completions. The benchmark requests force 2,048 tokens, so their rates include output after an early answer where applicable. The API measures time to first token from the request. The runner times model load from process launch until CUDA health is ready.

The receipt includes SHA-256 hashes of the prompt ID arrays, output ID arrays and response choices. Hash inputs are UTF-8 JSON with sorted keys, compact separators and literal Unicode. All nine runs matched their corresponding archived outputs. The earlier [development series](later-128k-development.json) used different host and kernel binaries. The [OMP session](switchyard.md) measures interactive use.

From the extracted Windows package with both model downloads installed and the GPU available:

```powershell
python -m pip install tokenizers
python benchmarks/run_workloads.py . - output-128k
```

This command generates three shareable example prompts with the same token counts. Their content differs from the recorded inputs. For an exact replay from the archived requests, replace `-` with a directory containing `code.json`, `json.json` and `prose.json`. The original code request contains local agent workspace data. The runner records the input hashes so two runs can verify they used the same prompts. Use a new output directory for each run.

## 256K retrieval and cache

Start the release with `Start Inkling2 Mini.cmd`. In a second terminal, run:

```powershell
python benchmarks/check_cache.py
```

The test generates an archive locally, retrieves two identifiers and compares an edited request against its fresh-process-equivalent cold replay after eviction. It checks the visible answer, reused tokens, complete response choice, token IDs and speculative counts. It exits with a nonzero status on any failed check. Running this test replaces the resident prompt-cache entry for the selected server.

In the release check the edited request reused **245,760 of 250,996** input tokens. The warm and cold versions returned the same 72 tokens with the same complete choice and DFlash2 counters. Time to first token was **1.153 s warm** and **27.033 s cold**. [Release check](release-cache-test.json) · [Separate exact-full-window qualification](gpu-256k.json)

## Installation and sampling

The launcher validates the pinned manifest and required target files on every startup. `python serve.py --check` also hashes the complete target weights and tokenizer. The target and drafter must be downloaded separately. [Checkpoint manifest](model-identity.json)

If the Hugging Face Xet transfer repeatedly disconnects, set `$env:HF_HUB_DISABLE_XET = '1'` in PowerShell and rerun `python fetch_models.py` to use Hugging Face's HTTPS downloader. Keep the same model directories and pinned revisions.

An earlier same-build cache OFF/ON test covered eight request pairs at 128K. On a changed 130,785-token request, 114,688 reused tokens reduced time to first token from 9.5784 s to 1.7308 s. A separate archived sampling preflight matched all 48 IDs for repeat, DFlash2 and target-only decoding on one fixture. The changed seed and greedy runs produced different sequences. [Cache pairs and build hashes](cache-128k-history.json) · [Saved sampling outputs](sampling-preflight.json)

For launcher regression tests, run `python -m pytest tests` from the source checkout. The example applications have their own test suites. [Historical coding scores](coding-checks.json)
