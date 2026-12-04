# Benchmark evidence

| Scope | Test | Evidence |
| --- | --- | --- |
| Release 128K throughput | Cold code, JSON Lines and prose, 3 starts each; output IDs and choices checked against saved fixtures | [Run data](release-128k.json) · [Commands](runtime-checks.md) |
| Switchyard hardware | ByteHinge embedding storage and consumers, board telemetry and DFlash2 rounds | [Counters](switchyard-hardware.json) |
| Retained-prefix engineering checks | Eight matched cache OFF/ON cases and a 48-token sampling preflight on one fixture | [Cache pairs](cache-128k-history.json) · [Sampling](sampling-preflight.json) |
| Later 128K development checkpoint | Prior EXE/DLL with its own controls and per-workload medians | [Candidate](later-128k-development.json) |
| Packaged v1.0.1 | Fresh archive extraction, pinned dependency verification and live CUDA response | [Package smoke](package-smoke.json) |
| Packaged engine and kernel | Cold full window, warm edit, eviction, cold edit, token/output hashes, DFlash2 counts and minimum free VRAM | [256K qualification](gpu-256k.json) |
| 256K functional retrieval | Two visible text receipts with the expected values across a cold and a warm prompt | [Retrieval](visible-cache.json) |
| Switchyard in OMP | 222 requests, 252,428-token peak, sustained delivery by file, 65/65 tests and runnable offline project | [Watch, run and inspect](switchyard.md) · [Per-request data](switchyard.json) |
| Earlier benchmark viewer in OMP | Live terminal session, tool use, per-request timing and separate prose/code samples | [Viewer session](omp-session.json) |
| Delivered viewer | Pytest, real browser actions, displayed value checked against raw input | [Checks](viewer-tests.json) |
| 128K sampled checkpoint | Three workloads, repeated native runs, controls, timings and output parity | [Report](sampled-128k.md) · [Raw measurements](sampled-128k-runs.json) |
| Earlier DFlash2 builds | Development milestones, code/notes/JSON fixtures, attention, FFN, parity and boundary tests | [Engineering history](engineering-history.md) |
| Earlier OMP coding | Four-problem suite, AsyncTTL and CodeAtlas, with extended-suite outcome | [Coding checks](coding-checks.json) |

The full-window reference and packaged profile use identical host and kernel hashes. TTFT starts when the native server accepts a request. Aggregate decode and prefill divide token totals by the relevant measured time. CUDA operator timings describe individual stages. All plots use the units shown. Animated plots illustrate recorded measurements.
