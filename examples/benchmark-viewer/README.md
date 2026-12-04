# Benchmark Viewer

Offline viewer for the BLACKFURY Inkling 2 Mini v1.0.1 benchmark logs. Parses
the JSONL files under `data/` and renders a local, dependency-free web app:

- side-by-side comparison of the two runs
- per-run request explorer (charts, table, detail card, arrow-key nav)
- prefill / decode throughputs and wall-clock stacks
- prompt-cache reuse (per-request stacked bars, hit-rate curve, rollups)
- GPU memory, util, board power, temperature, VRAM bandwidth, MTP acceptance
- cumulative native engine counters

## Run it

```bash
python3 server.py          # http://127.0.0.1:8017/
# optional: --port 8080
```

No build step, no network, no npm packages. The server re-reads `data/` when a
log file's mtime changes, so fresh captures appear on reload.

## Test it

```bash
python3 -m pytest tests/ -q
```

## Layout

- `bench_data.py` — JSONL → bundle parser (all derived metrics, decimation)
- `server.py` — stdlib HTTP server; `/` serves `static/`, `/api/bundle` JSON
- `static/index.html`, `style.css`, `app.js`, `charts.js` — hand-rolled SVG
  charts, HTML tooltip, click-to-select request explorer. No CDN, no framework.
- `tests/` — parser + bundle + server-layer tests, each recomputing expectations
  independently from the raw JSONL

## Data contract

`data/<run>/` holds four files per run: `requests.jsonl` (per agent step),
`live-history.jsonl` (~250 ms GPU/packing state), `native-live-history.jsonl`
(~250 ms engine counters) and `vram-bandwidth.jsonl` (CUPTI samples). The checked-in datasets use elapsed milliseconds relative to the first sample. The viewer also accepts older recordings with UTC timestamps and serves only relative time. The demo retains request and hardware counters for the charts.
