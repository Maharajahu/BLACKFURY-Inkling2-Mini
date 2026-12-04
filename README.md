# BLACKFURY Inkling2 Mini v1.0.1

A Windows CUDA runtime for **Inkling-2-Mini on one RTX 5090**. The 256K profile pairs TensorFold with Inkling DFlash2, FP8 KV, native prompt reuse and ByteHinge embedding compression.

[![Download for Windows](figures/buttons/windows.svg)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1/BLACKFURY-Inkling2-Mini-v1.0.1-Windows-x64-RTX5090.zip) [![Watch the coding session](figures/buttons/coding.svg)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1/omp-coding-1080p60.mp4) [![Watch the 30s demo](figures/buttons/demo.svg)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1/viewer-demo-1080p60.mp4) [![Browse evidence](figures/buttons/evidence.svg)](benchmarks/README.md)

[Quick start](#quick-start) · [Coding demonstration](#coding-demonstration) · [128K measurements](#128k-development-benchmarks) · [Validation index](benchmarks/README.md) · [Release checksums](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1/SHA256SUMS.txt)

[![256K cold run: 9,128 input tok/s, 193.64 output tok/s and 2.20 GiB minimum free VRAM](figures/01-native-256k.gif)](figures/01-native-256k.png)

## Native 256K qualification

The cold request filled the window with **260,096 input + 2,048 generated tokens**. We measured **28.493 s prefill**, **28.500 s to the first token**, and **193.64 tok/s decode**. Model loading took **9.484 s** before the request. Minimum free VRAM was **2.20 GiB** during that generation and **2.19 GiB** across the four-request qualification.

[![Time to first token fell from 28.530 seconds cold to 1.363 seconds with prompt reuse](figures/03-prefix-reuse.gif)](figures/03-prefix-reuse.png)

For the edited prompt, the engine reused **253,952 of 260,106 input tokens**. Cold and warm requests produced identical 128-token outputs, message hashes and speculative counts (83 accepted out of 177 proposals). A separate visible retrieval test returned the expected identifiers on both turns. [GPU receipt](benchmarks/gpu-256k.json) · [Visible retrieval checks](benchmarks/visible-cache.json)

## Coding demonstration

Starting with two folders of raw benchmark logs, Inkling wrote an offline Python and JavaScript viewer in the **Oh My Pi CLI**. It implemented interactive charts, a request explorer, cache statistics and side-by-side run comparison. It used the browser to investigate a rendering defect and corrected the SVG construction. The delivered app passed **all 12 model-authored tests on an independent rerun** in a single run. In Chromium we also checked a displayed **451 tok/s** against **451.1165 tok/s** in the source log.

[![Context usage throughout the agent build of the offline benchmark viewer](figures/05-omp-session.gif)](figures/05-omp-session.png)

| Filmed session on v1.0.1 | Measured |
| --- | ---: |
| Reasoning / temperature | xhigh / 1.0 |
| Peak sequence / configured context | 183,648 / 262,144 tokens |
| Completed model requests / tool calls | 89 / 90 |
| Generated tokens across requests | 132,761 |
| Aggregate fresh prefill | 8,151.29 tok/s |
| Aggregate decode, including reasoning | 296.81 tok/s |
| Minimum free GPU memory sampled | 1.83 GiB |

[![Terminal delivery ranges for visible prose and code in the OMP recording](figures/06-visible-delivery.gif)](figures/06-visible-delivery.png)

The median observed delivery rate was **216.00 tok/s for prose** (17 samples) and **351.55 tok/s for code** (9 samples). These are tokenizer-based windows of visible streaming output. Six buffered write calls also had identifiable native decode windows. Those appear separately in the [session data](benchmarks/omp-session.json). Aggregate throughput divides total tokens by their corresponding processing time. Model requests include OMP helpers and exclude the two telemetry preflights.

[Run the viewer](examples/benchmark-viewer/README.md) · [Model-authored sources](examples/benchmark-viewer) · [Independent test and browser checks](benchmarks/viewer-tests.json)

## 128K development benchmarks

These measurements belong to the **earlier sampled DFlash2 checkpoint**. Each workload used 129,024 fresh input tokens and 2,048 generated tokens on one stream, temperature 1.0 and seed 42. Each row is a three-run median. The 256K qualification and filmed application above used the packaged v1.0.1 executable.

[![128K checkpoint delivered 406.40 tok/s code, 300.90 JSON Lines and 197.34 prose](figures/02-workloads-128k.gif)](figures/02-workloads-128k.png)

[Timing table and controls](benchmarks/sampled-128k.md) · [Per-run measurements](benchmarks/sampled-128k-runs.json)

## Kernel measurements and coding checks

[![Measured FFN and verification attention latency across four controlled operator tests](figures/04-kernel-latency.gif)](figures/04-kernel-latency.png)

The tuning series covers routed FFN, global and sliding attention, DFlash2 verification, prompt chunking and cache boundaries. [Engineering history and measurements](benchmarks/engineering-history.md)

On the earlier OMP coding suite, the four-problem set passed **26/26 checks**, and the standard AsyncTTL case passed. The extended AsyncTTL case failed, so the complete suite was recorded as a failure. The separate CodeAtlas build passed **20 project tests and eight independent checks**. [Historical coding results](benchmarks/coding-checks.json)

## Quick start

1. Download the [Windows x64 release archive](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1/BLACKFURY-Inkling2-Mini-v1.0.1-Windows-x64-RTX5090.zip) and extract it. The archive includes the executable, CUDA kernels, required DLLs, launcher and notices. Use Windows x64, an RTX 5090, a compatible NVIDIA driver and Python 3.11 or later.
2. In the extracted directory, run the following commands to fetch the two pinned checkpoints and verify the runtime. To choose another base model directory, set the PowerShell environment variable `$env:BLACKFURY_MODEL_DIR` before downloading and launching.

```powershell
python -m pip install huggingface_hub
python fetch_models.py
& ".\Start Inkling2 Mini.cmd" --check
& ".\Start Inkling2 Mini.cmd"
```

The [profile](profile.json) pins the executable, kernel DLL, supporting libraries, DFlash2 weights and chat template. The default target checkpoint location is `C:/AI/Models/Inkling-2-Mini`. Model weights download from their upstream repositories. The release archive was extracted into a fresh directory and answered a CUDA chat request on the RTX 5090 using the installed weights. [Packaged runtime test](benchmarks/package-smoke.json)

| Setting | Value |
| --- | --- |
| OpenAI-compatible base URL | `http://127.0.0.1:30953/v1` |
| API / OMP model ID | `blackfury-inkling2-mini-v1.0.1-d2` |
| Context / prefill chunk | 262,144 / 8,192 tokens |
| Target KV / resident prompt cache | FP8 / 1 GiB |
| DFlash2 / lanes | Up to 7 proposals / 1 lane |
| Sampling | Temperature 1.0, xhigh reasoning |
| Runtime features | CUDA Graphs, ByteHinge embedding lookup |

[Target checkpoint](https://huggingface.co/thinkingmachines/Inkling-2-Mini) · [Inkling DFlash2 drafter](https://huggingface.co/incoai/Inkling-2-Mini-DFlash2) · [Runtime and third-party notices](NOTICE.md)
