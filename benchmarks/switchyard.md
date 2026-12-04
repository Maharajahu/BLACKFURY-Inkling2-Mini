# Switchyard in Oh My Pi

[Watch the coding session · 23:15](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/switchyard-omp-256k-1080p60.mp4) · [Watch the running app · 0:30](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/switchyard-result-1080p60.mp4) · [Download the offline example](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/switchyard-offline-example.zip) · [Measurements as JSON](switchyard.json)

Inkling built an offline CPython migration atlas in the native Oh My Pi (OMP) terminal. The input comprises 48 source files from 24 paired modules and their SHA-256 manifest. The atlas indexed 3,470 definitions and identified 462 changes. The session used one RTX 5090, the packaged v1.0.1 profile, DFlash2, FP8 KV, a 262,144-token window, xhigh reasoning and temperature 1.0. Prompt reuse was enabled.

## Watch or run the result

[![Switchyard opens the Python 3.12 definition of Path.walk and its source lines](../figures/switchyard-result.jpg)](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/switchyard-result-1080p60.mp4)

In the build video the CSS starts at **10:05**, HTML at **10:33**, JavaScript at **10:47** and browser verification at **12:16**. Early file writes were buffered by the client. I asked the model once to show the source in the normal terminal output. The model implemented the project, ran its tools and completed its OMP goal. The separate demo follows `Path.walk` and `Runner.close` back to their source.

Extract the offline example, open a terminal in the folder containing `switchyard/`, and run:

```powershell
python -m unittest discover -s tests -v
python -m switchyard serve
```

Open `http://127.0.0.1:8765/`. The archive includes the application, tests, paired sources, manifest and both CPython license notices. It runs with Python 3.11 or 3.12 using the standard library. The independent rerun passed **65 of 65 tests**. One test emitted a `ResourceWarning` when reading its manifest. The 30-second browser walkthrough completed with zero page errors. [Archive and media checksums](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/releases/download/v1.0.1-r3/Media-SHA256SUMS.txt)

## Visible output and native inference

| Scope | Timed tokens | Seconds | Tokens/s |
| --- | ---: | ---: | ---: |
| All 11 visible source blocks | 34,806 | 103.326 | **336.86** |
| JavaScript frontend | 17,478 | 51.453 | 339.69 |
| CSS | 5,704 | 18.078 | 315.52 |
| Python impact tests | 1,856 | 4.719 | 393.30 |
| Final visible prose answer | 809 | 4.140 | **195.41** |
| Native decode, all 222 requests | 229,896 | 854.089 | **269.17** |
| Fresh prefill | 3,464,402 | 412.722 | **8,394.02** |

Visible rates count retokenized text after the first delivered fragment of each measured span. Times add across spans. The engine reports native decode after the first output token per request. In total it returned 230,118 output tokens, including 79,959 reasoning tokens. From arrival of the first request to the agent's final stop, wall time was 1,391.576 seconds (**165.37 output tok/s**). These 222 requests include OMP maintenance during the run. The composer prediction after completion is excluded.

| Live terminal windows | Observations | Minimum | Median | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Code | 417 | 100.00 | 332.14 | 568.00 |
| Prose | 36 | 158.16 | 187.63 | 240.62 |

Window rates are tokens/s over overlapping 0.45–1.4 second spans of homogeneous visible output. The 568.00 tok/s CSS peak lasted a fraction of a second. The sustained CSS measurement above covers the complete visible file.

## Context, cache and GPU

[![Switchyard context for 222 OMP requests, peaking at 252,428 tokens](../figures/08-switchyard-context.gif)](../figures/08-switchyard-context.png)

The 222 requests included 216 tool calls. Prompt reuse accounted for 28,999,680 of 32,464,082 cumulative input tokens (**89.33%**). The first request processed 213,962 cold input tokens at **9,812.06 tok/s** and delivered its first token in **21.816 s**.

The largest sequence was 246,820 input plus 5,608 output tokens. On that request, prefill took **26.827 s** (**9,200.38 tok/s**), total time to first token was **93.093 s**, and native decode ran at **397.46 tok/s** for **14.107 s**. Minimum sampled free VRAM across the workload was **1.74 GiB**. The separate [cold qualification](gpu-256k.json) used the full 262,144-token window.

During the agent session the board reported **98% median GPU utilization**, **493.29 W median board power** and **75 °C maximum temperature**. The largest simultaneous read-plus-write sample was **1,015.47 GB/s** (decimal). These are device-wide observations over the session, including pauses. [4,367 board samples and 5,308 bandwidth samples summarized](switchyard-hardware.json)

[Back to the release overview](../README.md) · [All benchmark evidence](README.md)
