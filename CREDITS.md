# Credits and model downloads

| Component | Credit | Source |
| --- | --- | --- |
| Inkling 2 Mini target, mixed NVFP4/MXFP8 | **Thinking Machines Lab, Inc.** created and released the model. Its card identifies Apache-2.0 and links the model acceptable use policy. | [Model card](https://huggingface.co/thinkingmachines/Inkling-2-Mini) · [Exact files for this runtime](https://huggingface.co/thinkingmachines/Inkling-2-Mini/tree/1fb4134b9a74f9681054f4ef82e4bf1f458a2337) |
| Inkling DFlash2 drafter | **Inco AI** published these speculative-decoding weights. The drafter's model card identifies Apache-2.0 and credits the original DFlash work to Jian Chen, Yesheng Liang and Zhijian Liu. | [Drafter card and citations](https://huggingface.co/incoai/Inkling-2-Mini-DFlash2) · [Exact drafter files](https://huggingface.co/incoai/Inkling-2-Mini-DFlash2/tree/4f9088ea66c21f2b99ed657d1941c306b03e84d2) |
| TensorFold | **Ash (@ashhart) and the TensorFold contributors** built the upstream runtime on which I based this port. | [TensorFold](https://github.com/ashhart/TensorFold) · [Upstream license and notices](licenses/TensorFold) |
| BLACKFURY runtime and ByteHinge | I developed the **BLACKFURY** port, tuning and release profile, and the **ByteHinge** technology used for embedding lookup. ByteHinge's original code and documentation are copyright **Maharajahu**, Apache-2.0. | [ByteHinge](https://github.com/Maharajahu/ByteHinge) · [Copyright notice](licenses/ByteHinge/NOTICE) · [Apache-2.0 text](licenses/ByteHinge/LICENSE) |
| Oh My Pi | **can1357 and the Oh My Pi contributors** built the agent CLI used in the recordings. | [Oh My Pi](https://github.com/can1357/oh-my-pi) |
| CPython demonstration corpus | The **Python Software Foundation and CPython contributors** published the Python standard library sources compared by Switchyard. Both source snapshots carry their original license notices in the downloadable example. | [CPython](https://github.com/python/cpython) · [Switchyard](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini/blob/main/benchmarks/switchyard.md) |
| Bundled dependencies | NVIDIA CUDA libraries, Zig and other bundled components retain their respective notices. | [NVIDIA](licenses/NVIDIA-CUDA.txt) · [Zig](licenses/Zig.txt) · [Third-party notices](licenses/TensorFold/THIRD_PARTY_NOTICES.md) |

## Reproduce the model selection

The Windows runtime downloads the target and drafter from their publishers. [Setup instructions](https://github.com/Maharajahu/BLACKFURY-Inkling2-Mini#quick-start) · [Per-file identity record](benchmarks/model-identity.json)

| Selection | Revision | Destination |
| --- | --- | --- |
| `thinkingmachines/Inkling-2-Mini` | `1fb4134b9a74f9681054f4ef82e4bf1f458a2337` | `models/Inkling-2-Mini/` beside the launcher or `BLACKFURY_MODEL_DIR` |
| `incoai/Inkling-2-Mini-DFlash2` | `4f9088ea66c21f2b99ed657d1941c306b03e84d2` | `models/Inkling-2-Mini-DFlash2/` in the extracted runtime |

The first Windows archive recorded the target revision from the installed download metadata. Hugging Face subsequently returned HTTP 404 for that revision. The **r2** package pins the publisher's retrievable initial upload. I hashed the 12 target runtime files and the two drafter files on the benchmark machine and matched each one to its upstream object. The r3 package retained the r2 runtime binaries. The r4 package rebuilds the kernel DLL from the same source without machine-specific build paths.

[Project updates on X](https://x.com/ToolBraidComp) · [ToolBraid Companion](https://github.com/Maharajahu/ToolBraid-Companion) · [Support my work](https://buymeacoffee.com/dumitrescup)
