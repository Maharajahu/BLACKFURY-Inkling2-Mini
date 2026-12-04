"""Parse the raw benchmark logs (data/<run>/*.jsonl) into a single JSON-able
structure that the static viewer renders.

Runs:
  data/<run>/requests.jsonl           one row per API request (per agent step)
  data/<run>/live-history.jsonl       ~250 ms state snapshots (GPU/packing state)
  data/<run>/native-live-history.jsonl ~250 ms engine counter snapshots
  data/<run>/vram-bandwidth.jsonl     CUPTI whole-device memory bandwidth samples

Every derived value is computed here (not in the browser) so the charts render
plain facts and the raw logs stay the source of truth.
"""
import json
import os
from datetime import datetime, timezone

MAX_LIVE_POINTS = 700
MAX_VRAM_POINTS = 900
MAX_NATIVE_POINTS = 900


def _load_jsonl(path):
    rows = []
    with open(path, "r", encoding="utf-8") as fp:
        for line in fp:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def _decimate(rows, max_points):
    """Stride-sample rows, always keeping first and last."""
    if len(rows) <= max_points:
        return rows
    step = (len(rows) - 1) / (max_points - 1)
    idx = sorted({round(i * step) for i in range(max_points)})
    keep = [rows[i] for i in idx]
    if keep[-1] is not rows[-1]:
        keep.append(rows[-1])
        keep.sort(key=lambda r: r["t_s"])
    return keep


def _per_second_delta(rows, field):
    """Per-window rate for a cumulative counter series (rows sorted by t_s)."""
    out = []
    for i in range(1, len(rows)):
        dt = rows[i]["t_s"] - rows[i - 1]["t_s"]
        if dt > 0:
            out.append({"t_s": rows[i]["t_s"], "value": (rows[i][field] - rows[i - 1][field]) / dt})
    return out


def load_run(run_id, data_dir):
    run_dir = os.path.join(data_dir, run_id)
    requests = _load_jsonl(os.path.join(run_dir, "requests.jsonl"))
    live = _load_jsonl(os.path.join(run_dir, "live-history.jsonl"))
    native = _load_jsonl(os.path.join(run_dir, "native-live-history.jsonl"))
    vram = _load_jsonl(os.path.join(run_dir, "vram-bandwidth.jsonl"))

    t0_ms = min(r["utc_ms"] for r in live) if live else min(r["utc_ms"] for r in requests)

    def t_s(row):
        return (row["utc_ms"] - t0_ms) / 1000.0

    # ---- request rows: absolute timestamps -> elapsed seconds, derived metrics
    out_requests = []
    for r in requests:
        overhead = r["wall_s"] - r["prefill_s"] - r["decode_s"]
        out_requests.append({
            "n": r["n"],
            "phase": r["phase"],
            "pilot": r.get("pilot", False),
            "effort": r.get("effort"),
            "t_s": round(t_s(r), 3),
            "prompt": r["prompt"],
            "cached": r["cached"],
            "fresh": r["fresh"],
            "cache_hit_pct": round(100.0 * r["cached"] / r["prompt"], 2) if r["prompt"] else 0.0,
            "out": r["out"],
            "reasoning": r["reasoning"],
            "prefill_s": r["prefill_s"],
            "prefill_tps": r["prefill_tps"],
            "decode_s": r["decode_s"],
            "decode_tps": r["decode_tps"],
            "ttft": r["ttft"],
            "wall_s": r["wall_s"],
            "overhead_s": round(max(overhead, 0.0), 4),
            "finish": r["finish"],
            "tool_names": r.get("tool_names", []),
            "messages": r.get("messages"),
            "peak_sequence": r.get("peak_sequence"),
            "native_hash": r.get("native_hash"),
        })

    # ---- live-history snapshots: keep only the fields the viewer renders
    live_slim = []
    for row in live:
        live_slim.append({
            "t_s": round(t_s(row), 3),
            "memory_gib": row["memory_gib"],
            "memory_total_gib": row["memory_total_gib"],
            "power_w": row["power_w"],
            "util_pct": row["util_pct"],
            "temperature_c": row["temperature_c"],
            "context_peak": row["context_peak"],
            "acceptance_pct": row.get("acceptance_pct"),
            "phase": row.get("phase"),
            "context_limit": row["context_limit"],
            "board_power_limit_w": row["board_power_limit_w"],
            "model": row["model"],
            "profile": row["profile"],
        })
    # ---- native engine rows: cumulative counters + per-second rates
    native_slim = []
    for row in native:
        tok = row["native_load"]["tokens"]
        native_slim.append({
            "t_s": round(t_s(row), 3),
            "prompt_total": tok["prefill_compute"] + tok["prefill_cache"],
            "prefill_compute": tok["prefill_compute"],
            "prefill_cache": tok["prefill_cache"],
            "decode_tokens": tok["decode"],
            "generation_tokens_total": row["generation_tokens_total"],
            "mtp_accepted_total": row["mtp_accepted_total"],
            "mtp_drafted_total": row["mtp_drafted_total"],
            "decode_rounds_total": row["decode_rounds_total"],
            "acceptance_pct_cum": round(100.0 * row["mtp_accepted_total"] / row["mtp_drafted_total"], 2)
                if row["mtp_drafted_total"] else None,
        })
    native = native_slim
    live = live_slim

    # per-second native rates (cumulative counter deltas), one point per row
    native_rates = []
    for i in range(1, len(native)):
        dt = native[i]["t_s"] - native[i - 1]["t_s"]
        if dt <= 0:
            continue
        native_rates.append({
            "t_s": native[i]["t_s"],
            "prefill_cache_tps": (native[i]["prefill_cache"] - native[i - 1]["prefill_cache"]) / dt,
            "prefill_compute_tps": (native[i]["prefill_compute"] - native[i - 1]["prefill_compute"]) / dt,
            "decode_tps": (native[i]["decode_tokens"] - native[i - 1]["decode_tokens"]) / dt,
        })

    # ---- vram samples
    for row in vram:
        row["t_s"] = round(t_s(row), 3)

    # ---- summary
    total_prompt = sum(r["prompt"] for r in out_requests)
    total_cached = sum(r["cached"] for r in out_requests)
    total_fresh = sum(r["fresh"] for r in out_requests)
    total_out = sum(r["out"] for r in out_requests)
    total_reasoning = sum(r["reasoning"] for r in out_requests)
    total_prefill_s = sum(r["prefill_s"] for r in out_requests)
    total_decode_s = sum(r["decode_s"] for r in out_requests)
    total_wall_s = sum(r["wall_s"] for r in out_requests)
    span_end = max(r["t_s"] + r["wall_s"] for r in out_requests) if out_requests else 0.0

    summary = {
        "n_requests": len(out_requests),
        "duration_s": round(max(r["t_s"] for r in live), 2) if live else round(span_end, 2),
        "span_s": round(span_end, 2),
        "total_prompt": total_prompt,
        "total_cached": total_cached,
        "total_fresh": total_fresh,
        "total_out": total_out,
        "total_reasoning": total_reasoning,
        "total_messages": sum(r["messages"] or 0 for r in out_requests),
        "cache_hit_pct": round(100.0 * total_cached / total_prompt, 1) if total_prompt else 0.0,
        "avg_ttft": _mean([r["ttft"] for r in out_requests]),
        "avg_prefill_tps": round(total_fresh / total_prefill_s, 1) if total_prefill_s else 0.0,
        "avg_decode_tps": round(total_out / total_decode_s, 1) if total_decode_s else 0.0,
        "total_prefill_s": round(total_prefill_s, 2),
        "total_decode_s": round(total_decode_s, 2),
        "total_wall_s": round(total_wall_s, 2),
        "context_peak": max((r["peak_sequence"] or 0) for r in out_requests),
        "max_context_limit": live[0]["context_limit"] if live else 131072,
        "model": live[0]["model"] if live else None,
        "profile": live[0]["profile"] if live else None,
        "memory_total_gib": live[0]["memory_total_gib"] if live else None,
        "board_power_limit_w": live[0]["board_power_limit_w"] if live else None,
        "peak_power_w": round(max(r["power_w"] for r in live), 1) if live else None,
        "peak_temp_c": max(r["temperature_c"] for r in live) if live else None,
        "peak_util_pct": max(r["util_pct"] for r in live) if live else None,
        "max_vram_read_gbps": round(max((r["vram_read_gbps"] for r in vram), default=0.0), 1),
        "mtp_accepted_total": native[-1]["mtp_accepted_total"] if native else 0,
        "mtp_drafted_total": native[-1]["mtp_drafted_total"] if native else 0,
        "decode_rounds_total": native[-1]["decode_rounds_total"] if native else 0,
        "generation_tokens_total": native[-1]["generation_tokens_total"] if native else 0,
        "native_prompt_total": native[-1]["prompt_total"] if native else 0,
        "acceptance_pct": round(100.0 * native[-1]["mtp_accepted_total"] / native[-1]["mtp_drafted_total"], 1)
            if native and native[-1]["mtp_drafted_total"] else None,
        "tools": sorted({t for r in out_requests for t in r["tool_names"]}),
        "phases": _phase_rollup(out_requests),
    }

    live_dec = _decimate(live, MAX_LIVE_POINTS)
    vram_dec = _decimate(vram, MAX_VRAM_POINTS)
    native_dec = _decimate([r for r in native], MAX_NATIVE_POINTS)
    # rates: keep only points from the full series but decimate the rate list
    native_rates_dec = _decimate(native_rates, MAX_NATIVE_POINTS)

    return {
        "id": run_id,
        "name": _run_display_name(run_id),
        "t0_ms": t0_ms,
        "summary": summary,
        "requests": out_requests,
        "live": live_dec,
        "vram": vram_dec,
        "native": native_dec,
        "native_rates": native_rates_dec,
    }


def _phase_rollup(requests):
    """Aggregate one phase's requests: counts and weighted throughputs."""
    buckets = {}
    for r in requests:
        b = buckets.setdefault(r["phase"], {
            "phase": r["phase"], "n": 0, "prompt": 0, "cached": 0, "fresh": 0,
            "out": 0, "prefill_s": 0.0, "decode_s": 0.0, "ttft_sum": 0.0, "wall_sum": 0.0,
        })
        b["n"] += 1
        b["prompt"] += r["prompt"]
        b["cached"] += r["cached"]
        b["fresh"] += r["fresh"]
        b["out"] += r["out"]
        b["prefill_s"] += r["prefill_s"]
        b["decode_s"] += r["decode_s"]
        b["ttft_sum"] += r["ttft"]
        b["wall_sum"] += r["wall_s"]
    out = []
    for b in buckets.values():
        out.append({
            "phase": b["phase"],
            "n": b["n"],
            "prompt": b["prompt"],
            "cached": b["cached"],
            "fresh": b["fresh"],
            "out": b["out"],
            "cache_hit_pct": round(100.0 * b["cached"] / b["prompt"], 1) if b["prompt"] else 0.0,
            "prefill_tps": round(b["fresh"] / b["prefill_s"], 1) if b["prefill_s"] else 0.0,
            "decode_tps": round(b["out"] / b["decode_s"], 1) if b["decode_s"] else 0.0,
            "avg_ttft": round(b["ttft_sum"] / b["n"], 3) if b["n"] else 0.0,
            "avg_wall": round(b["wall_sum"] / b["n"], 2) if b["n"] else 0.0,
        })
    return sorted(out, key=lambda r: r["phase"])


def _mean(values):
    return round(sum(values) / len(values), 3) if values else 0.0


def _run_display_name(run_id):
    return {
        "codeatlas": "Code Atlas",
        "coding-suite": "Coding Suite",
    }.get(run_id, run_id)


def load_bundle(data_dir, run_ids=None):
    if run_ids is None:
        run_ids = sorted(d for d in os.listdir(data_dir) if os.path.isdir(os.path.join(data_dir, d)))
    runs = []
    for rid in run_ids:
        if not os.path.isdir(os.path.join(data_dir, rid)):
            continue
        runs.append(load_run(rid, data_dir))
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "runs": runs,
    }
