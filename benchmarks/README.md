# Benchmark evidence

## Current Windows package

The r4 validation checks the rebuilt CUDA DLL and checkpoint hashes, matches a cold 128K coding run against the archived r3 output, and verifies 256K retrieval and cache reuse. [r4 validation](portable-validation.json) · [How to rerun the checks](runtime-checks.md)

## Release measurements and recordings

| Scope | Test | Evidence |
| --- | --- | --- |
| Cold 128K throughput | Code, JSON Lines and prose, three starts each, with outputs checked against saved fixtures | [Run data and binary hashes](release-128k.json) |
| Full 256K window | Cold fill, warm edit, eviction, cold edit, output hashes, DFlash2 counts and free VRAM | [256K qualification](gpu-256k.json) |
| 256K functional retrieval | Two visible text receipts with the expected values across a cold and a warm prompt | [Retrieval](visible-cache.json) |
| Switchyard in OMP | 222 requests, 252,428-token peak, sustained delivery by file, ByteHinge counters and 65/65 project tests | [Watch and run](switchyard.md) · [Per-request data](switchyard.json) · [Hardware counters](switchyard-hardware.json) |
| Earlier benchmark viewer in OMP | Live terminal session, tool use, per-request timing and separate prose/code samples | [Viewer session](omp-session.json) |
| Delivered viewer | Pytest, real browser actions, displayed value checked against raw input | [Checks](viewer-tests.json) |

The 128K and 256K measurement files pin the originally measured binaries. The r4 package has a separate validation record for the rebuilt DLL. Time to first token starts when the server accepts a request. Aggregate rates divide token totals by time spent in the measured phase.

[Original video downloads](recordings.json) · [Editable chart SVGs](../figures/source/)

## Development archive

- [Engineering history and operator studies](engineering-history.md)
- [Sampled 128K checkpoint](sampled-128k.md) · [Individual runs](sampled-128k-runs.json) · [Later development checkpoint](later-128k-development.json)
- [Cache OFF/ON pairs](cache-128k-history.json) · [Sampling preflight](sampling-preflight.json)
- [Initial package smoke test](package-smoke.json) · [Earlier coding checks](coding-checks.json) · [Runtime comparison history](coding-runtime-history.json)
