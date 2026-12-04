# BLACKFURY Inkling2 Mini v1.0.1 · Powered by TensorFold

<img src="figures/blackfury-mark.png" alt="BLACKFURY Exploded Stack logo" width="128">

I built BLACKFURY to run **Inkling 2 Mini by Thinking Machines Lab, Inc.** locally on one **32 GB RTX 5090**. This Windows x64 runtime uses the original mixed **NVFP4/MXFP8** checkpoint, an **Inco AI DFlash2** drafter, FP8 KV and a 256K context window. I developed **ByteHinge** for BLACKFURY and built the runtime on **TensorFold by Ash and its contributors**.

**Video downloads · original 1080p60 MP4**

- **Switchyard** · [Coding in OMP (23:15)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/switchyard-omp-256k-1080p60.mp4) · [App demo (0:30)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/switchyard-result-1080p60.mp4)
- **Benchmark Viewer** · [Coding in OMP (10:29)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/omp-coding-1080p60.mp4) · [App demo (0:30)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/viewer-demo-1080p60.mp4)

[Play the recordings below](#watch-the-recordings) · [Release recordings and checksums](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/tag/v1.0.1-r3#recordings)

**Get the model weights:** [Thinking Machines Lab · Inkling-2-Mini files](https://huggingface.co/thinkingmachines/Inkling-2-Mini/tree/1fb4134b9a74f9681054f4ef82e4bf1f458a2337) · [Inco AI · Inkling-2-Mini-DFlash2 files](https://huggingface.co/incoai/Inkling-2-Mini-DFlash2/tree/4f9088ea66c21f2b99ed657d1941c306b03e84d2). Download the Windows runtime below, extract it and run `python fetch_models.py` to fetch both checkpoints. [Setup and required paths](#quick-start) · [Credits and licenses](CREDITS.md)

[![Download for Windows](figures/buttons/windows.svg)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/BLACKFURY-Inkling2-Mini-v1.0.1-Windows-x64-RTX5090-r3.zip) [![Watch Switchyard being built in OMP](figures/buttons/coding.svg)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/switchyard-omp-256k-1080p60.mp4) [![Watch the Switchyard demo](figures/buttons/demo.svg)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/switchyard-result-1080p60.mp4) [![Browse benchmark evidence](figures/buttons/evidence.svg)](benchmarks/README.md)

[![Follow @ToolBraidComp on X](figures/buttons/follow-x.svg)](https://x.com/ToolBraidComp) [![Buy me a coffee](figures/buttons/coffee.svg)](https://buymeacoffee.com/dumitrescup) [![ToolBraid on GitHub](figures/buttons/toolbraid.svg)](https://github.com/Maharajahu/ToolBraid-Companion)

[Videos](#watch-the-recordings) · [Quick start](#quick-start) · [Latest coding session](#switchyard-in-omp) · [256K qualification](#native-256k-qualification) · [128K workloads](#128k-release-benchmarks) · [Earlier coding demo](#benchmark-viewer-in-omp) · [Release notes](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/tag/v1.0.1-r3)

## Watch the recordings

Both projects were built by Inkling in the Oh My Pi terminal. The recordings show the agent writing code and using tools, followed by a separate walkthrough of the application it produced. The four original files are H.264, 1920 × 1080 at 60 fps.

### Switchyard

**Full coding session · 23:15**

https://github.com/user-attachments/assets/e41dc147-1590-4a70-b16f-39d5eaa3c508

**Finished application · 0:30**

https://github.com/user-attachments/assets/56708069-bac8-4cf5-9075-c8bf6e1f2e3e

### Benchmark Viewer

**Full coding session · 10:29**

https://github.com/user-attachments/assets/22d6ec07-d92c-441c-8279-8725bf1ca93f

**Finished application · 0:30**

https://github.com/user-attachments/assets/9880ba06-8c0f-4508-b5c9-aee5ebd7f1a8

[Original video checksums](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/Media-SHA256SUMS.txt) · [File sizes and codec details](benchmarks/recordings.json)

## Switchyard in OMP

In the filmed session, Inkling built **Switchyard**, an offline atlas for developers migrating from Python 3.11 to 3.12. It compared 24 pairs of actual CPython modules, indexed 3,470 definitions and identified 462 changes. You can follow the model writing JavaScript in the terminal at **10:47**, then watch it check the application in Chromium. The finished project passed **65/65 tests** on an independent rerun.

[Download the runnable Switchyard project](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/switchyard-offline-example.zip) · [Test results and recording chapters](benchmarks/switchyard.md)

| What was measured | Result |
| --- | ---: |
| Visible source, 11 complete code blocks | **336.86 tok/s** over 34,806 timed tokens |
| Visible final answer, prose | **195.41 tok/s** over 809 timed tokens |
| Native decode across the workload, including reasoning and tools | **269.17 tok/s** |
| Fresh prefill across the workload | **8,394.02 tok/s** |
| Peak sequence / configured window | **252,428 / 262,144 tokens (96.3%)** |
| Minimum sampled free VRAM | **1.74 GiB** |

[![Sustained delivery for source, final prose and native decode during Switchyard](figures/07-switchyard-typing.gif)](figures/07-switchyard-typing.png)

Both the code and prose rates use the model tokenizer and the elapsed time between streamed fragments. For the longest individual file, `app.js`, the terminal received 17,478 timed tokens in 51.453 seconds (**339.69 tok/s**). [Per-file timings, short-window peaks and test results](benchmarks/switchyard.md) · [Per-request data](benchmarks/switchyard.json)

## ByteHinge and DFlash2 on Switchyard

ByteHinge stored 201,024 embedding rows in **632.33 MiB**, down from **883.41 MiB**. The engine verified all 926,318,592 original bytes and used the packed lookup in both the target and the drafter. The **251.07 MiB** saving applies to the embedding table. DFlash2 accepted **174,892 of 326,032 proposals (53.64%)** across 55,261 rounds. A separate ON/OFF timing would be needed to attribute a throughput gain to ByteHinge. [Board telemetry and counters](benchmarks/switchyard-hardware.json)

## Native 256K qualification

[![256K cold run: 9,128 input tok/s, 193.64 output tok/s and 2.20 GiB minimum free VRAM](figures/01-native-256k.gif)](figures/01-native-256k.png)

The cold request filled the window with **260,096 input + 2,048 generated tokens**. We measured **28.493 s prefill**, **28.500 s to the first token**, and **193.64 tok/s decode**. Model loading took **9.484 s** before the request. Minimum free VRAM was **2.20 GiB** during that generation and **2.19 GiB** across the four-request qualification.

[![Time to first token fell from 28.530 seconds cold to 1.363 seconds with prompt reuse](figures/03-prefix-reuse.gif)](figures/03-prefix-reuse.png)

For the edited prompt, the engine reused **253,952 of 260,106 input tokens**. Cold and warm requests produced identical 128-token outputs, message hashes and speculative counts (83 accepted out of 177 proposals). A separate visible retrieval test returned the expected identifiers on both turns. [GPU receipt](benchmarks/gpu-256k.json) · [Visible retrieval checks](benchmarks/visible-cache.json)

## Benchmark viewer in OMP

[Watch the original benchmark-viewer build](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/omp-coding-1080p60.mp4) · [Watch the viewer walkthrough](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/viewer-demo-1080p60.mp4)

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

## 128K release benchmarks

I ran the shipped Windows executable and CUDA kernels on one RTX 5090. Each workload started in a fresh process three times, with 129,024 uncached input tokens, 2,048 generated tokens, DFlash2, temperature 1.0 and seed 42. The table shows medians and the range across the three runs. Time to first token starts at the request. Model loading is recorded separately.

[![Cold 128K decode and prefill by workload](figures/09-release-128k.gif)](figures/09-release-128k.png)

| Workload | Decode (tok/s) | Decode range (tok/s) | Prefill (tok/s) | TTFT (s) |
| --- | ---: | ---: | ---: | ---: |
| Code | **458.48** | 455.75–460.18 | 11,913 | 10.832 |
| JSON Lines coding | **318.98** | 318.77–319.19 | 11,971 | 10.779 |
| Prose | **204.62** | 204.05–204.72 | 11,999 | 10.755 |

All nine outputs matched the archived token IDs and complete response choices for their workload. Decode covers the full native generation, including any reasoning or output after the first answer. For visible code delivery in an agent, see the [filmed Switchyard session](#switchyard-in-omp). [Run details, fixtures and commands](benchmarks/runtime-checks.md) · [Individual measurements and hashes](benchmarks/release-128k.json)

<details>
<summary>Earlier 128K development measurements</summary>


These measurements belong to the **earlier sampled DFlash2 checkpoint**. Each workload used 129,024 fresh input tokens and 2,048 generated tokens on one stream, temperature 1.0 and seed 42. Each row is a three-run median. The 256K qualification and filmed application above used the packaged v1.0.1 executable.

[![128K checkpoint delivered 406.40 tok/s code, 300.90 JSON Lines and 197.34 prose](figures/02-workloads-128k.gif)](figures/02-workloads-128k.png)

[Timing table and controls](benchmarks/sampled-128k.md) · [Per-run measurements](benchmarks/sampled-128k-runs.json)

</details>

## Kernel measurements and coding checks

[![Measured FFN and verification attention latency across four controlled operator tests](figures/04-kernel-latency.gif)](figures/04-kernel-latency.png)

The tuning series covers routed FFN, global and sliding attention, DFlash2 verification, prompt chunking and cache boundaries. [Engineering history and measurements](benchmarks/engineering-history.md)

On the earlier OMP coding suite, the four-problem set passed **26/26 checks**, and the standard AsyncTTL case passed. The extended AsyncTTL case failed, so the complete suite was recorded as a failure. The separate CodeAtlas build passed **20 project tests and eight independent checks**. [Historical coding results](benchmarks/coding-checks.json) · [Earlier SGLang, TensorFold and BLACKFURY scores with settings](benchmarks/coding-runtime-history.json)

## Windows package contents

The runtime download is **437.8 MB**. NVIDIA cuBLASLt and cuBLAS account for **377.4 MB** and **51.0 MB** compressed. The TensorFold executable and BLACKFURY CUDA kernels together account for **8.15 MB**. The archive also includes the launcher, tokenizer template, checkpoint manifest, regression tools and license notices. The target and DFlash2 weights download separately during setup.

## Quick start

1. Download the [Windows x64 release archive](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/BLACKFURY-Inkling2-Mini-v1.0.1-Windows-x64-RTX5090-r3.zip) and extract it. The archive includes the executable, CUDA kernels, required DLLs, launcher and notices. Use Windows x64, an RTX 5090, a compatible NVIDIA driver and Python 3.11 or later.
2. In the extracted directory, run the following commands to fetch the two pinned checkpoints and verify the runtime. To choose another base model directory, set the PowerShell environment variable `$env:BLACKFURY_MODEL_DIR` before downloading and launching.

```powershell
python -m pip install huggingface_hub
python fetch_models.py
& ".\Start Inkling2 Mini.cmd" --check
& ".\Start Inkling2 Mini.cmd"
```

The target downloads to `C:/AI/Models/Inkling-2-Mini`. To use another drive, set `$env:BLACKFURY_MODEL_DIR = 'D:\Models\Inkling-2-Mini'` before fetching and starting. The drafter goes in `models/Inkling-2-Mini-DFlash2/` beside the launcher. The main target weight shard is 19.53 GB and the drafter weight file is 0.99 GB; the downloader also fetches tokenizer, configuration and supporting files. [Target model card](https://huggingface.co/thinkingmachines/Inkling-2-Mini) · [Drafter model card](https://huggingface.co/incoai/Inkling-2-Mini-DFlash2)

The [profile](profile.json) pins the executable, kernel DLL, libraries, chat template and model revisions. The r3 installer checks all pinned target files and hashes the full weight shards with `--check`. Normal startup validates target file sizes and checkpoint metadata. The Windows download uses the retrievable revision whose 12 runtime files match the benchmark installation. The host executable and CUDA kernel DLL have the same hashes as the original release. [Model file identities](benchmarks/model-identity.json) · [Original packaged runtime test](benchmarks/package-smoke.json)

| Setting | Value |
| --- | --- |
| OpenAI-compatible base URL | `http://127.0.0.1:30953/v1` |
| API / OMP model ID | `blackfury-inkling2-mini-v1.0.1-d2` |
| Context / prefill chunk | 262,144 / 8,192 tokens |
| Target KV / resident prompt cache | FP8 / 1 GiB |
| DFlash2 / lanes | Up to 7 proposals / 1 lane |
| Sampling | Temperature 1.0, xhigh reasoning |
| Runtime features | CUDA Graphs, ByteHinge embedding lookup |

With the server running, check its model ID in a second PowerShell window.

```powershell
(Invoke-RestMethod 'http://127.0.0.1:30953/v1/models').data.id
```

The expected result is `blackfury-inkling2-mini-v1.0.1-d2`. [Windows r3 checksum](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/Windows-r3-SHA256SUMS.txt) · [Switchyard media and example checksums](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/Media-SHA256SUMS.txt)

### Send a first coding request

In a second PowerShell window, this example prints the Python function returned by the local server.

```powershell
$body = @{
    model = 'blackfury-inkling2-mini-v1.0.1-d2'
    messages = @(@{ role = 'user'; content = 'Write a Python function that returns the square of an integer.' })
    temperature = 1.0
    max_tokens = 1024
} | ConvertTo-Json -Depth 5
$reply = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:30953/v1/chat/completions' -ContentType 'application/json' -Body $body
$reply.choices[0].message.content
```

[Run the 256K cache and retrieval test](benchmarks/runtime-checks.md#256k-retrieval-and-cache) · [Verify the checkpoint files](benchmarks/model-identity.json)

## Credits and project links

I built this Inkling runtime on [TensorFold](https://github.com/ashhart/TensorFold) and use my [ByteHinge](https://github.com/Maharajahu/ByteHinge) technology for embedding lookup. [Target checkpoint](https://huggingface.co/thinkingmachines/Inkling-2-Mini) · [Inkling DFlash2 drafter](https://huggingface.co/incoai/Inkling-2-Mini-DFlash2) · [Runtime and third-party notices](NOTICE.md)

Follow [@ToolBraidComp on X](https://x.com/ToolBraidComp) for release updates. [ToolBraid Companion](https://github.com/Maharajahu/ToolBraid-Companion) · [Support my work](https://buymeacoffee.com/dumitrescup)
