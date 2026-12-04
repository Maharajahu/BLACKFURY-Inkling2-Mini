"""Tests for the benchmark log parser and the bundle served to the viewer.

Every expectation is recomputed independently from the raw JSONL files here,
so a regression in the parser cannot hide behind consistent rounding.
"""
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from bench_data import load_bundle, load_run, _decimate  # noqa: E402

DATA = ROOT / "data"
RUNS = ["codeatlas", "coding-suite"]


def _load_jsonl(path):
    return [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]


@pytest.fixture(scope="module")
def bundle():
    return load_bundle(str(DATA))


@pytest.fixture(scope="module")
def runs(bundle):
    return {r["id"]: r for r in bundle["runs"]}


def test_bundle_covers_both_runs(runs):
    assert set(runs) == set(RUNS)


def test_request_rows_carry_derived_fields(runs):
    for rid in RUNS:
        raw = _load_jsonl(DATA / rid / "requests.jsonl")
        run = runs[rid]
        assert len(run["requests"]) == len(raw)
        for r_raw, r in zip(raw, run["requests"]):
            assert r["n"] == r_raw["n"]
            assert r["prompt"] == r_raw["prompt"]
            assert r["fresh"] == r_raw["fresh"] == r_raw["prompt"] - r_raw["cached"]
            assert r["cached"] == r_raw["cached"]
            assert r["cache_hit_pct"] == pytest.approx(100.0 * r_raw["cached"] / r_raw["prompt"], abs=0.01)
            # overhead is clamped at 0 and equals wall - prefill - decode when positive
            expected_overhead = max(0.0, r_raw["wall_s"] - r_raw["prefill_s"] - r_raw["decode_s"])
            assert r["overhead_s"] == pytest.approx(expected_overhead, abs=0.01)
            # x-axis: request utc is relative to the run's first live snapshot
            assert r["t_s"] >= 0


def test_summary_totals_match_raw_recompute(runs):
    for rid in RUNS:
        raw = _load_jsonl(DATA / rid / "requests.jsonl")
        run = runs[rid]
        s = run["summary"]
        total_prompt = sum(r["prompt"] for r in raw)
        total_cached = sum(r["cached"] for r in raw)
        total_out = sum(r["out"] for r in raw)
        total_prefill_s = sum(r["prefill_s"] for r in raw)
        total_decode_s = sum(r["decode_s"] for r in raw)
        assert s["n_requests"] == len(raw)
        assert s["total_prompt"] == total_prompt
        assert s["total_cached"] == total_cached
        assert s["total_out"] == total_out
        assert s["cache_hit_pct"] == pytest.approx(100.0 * total_cached / total_prompt, abs=0.05)
        # weighted prefill tps = total fresh / total prefill_s
        assert s["avg_prefill_tps"] == pytest.approx(sum(r["fresh"] for r in raw) / total_prefill_s, rel=0.01)
        # weighted decode tps = total out / total decode_s
        assert s["avg_decode_tps"] == pytest.approx(total_out / total_decode_s, rel=0.01)
        assert s["avg_ttft"] == pytest.approx(sum(r["ttft"] for r in raw) / len(raw), abs=0.01)
        assert s["total_wall_s"] == pytest.approx(sum(r["wall_s"] for r in raw), rel=0.01)
        # context peak = max recorded peak_sequence
        assert s["context_peak"] == max(r["peak_sequence"] for r in raw)


def test_phase_rollup_matches_raw(runs):
    for rid in RUNS:
        raw = _load_jsonl(DATA / rid / "requests.jsonl")
        run = runs[rid]
        raw_phases = {}
        for r in raw:
            b = raw_phases.setdefault(r["phase"], {"n": 0, "prompt": 0, "cached": 0, "fresh": 0,
                                                    "out": 0, "prefill_s": 0.0, "decode_s": 0.0})
            b["n"] += 1; b["prompt"] += r["prompt"]; b["cached"] += r["cached"]
            b["fresh"] += r["fresh"]; b["out"] += r["out"]
            b["prefill_s"] += r["prefill_s"]; b["decode_s"] += r["decode_s"]
        bundle_phases = {p["phase"]: p for p in run["summary"]["phases"]}
        assert set(bundle_phases) == set(raw_phases)
        for phase, b in raw_phases.items():
            p = bundle_phases[phase]
            assert p["n"] == b["n"]
            assert p["prompt"] == b["prompt"]
            assert p["cached"] == b["cached"]
            assert p["cache_hit_pct"] == pytest.approx(100.0 * b["cached"] / b["prompt"], abs=0.05)
            assert p["prefill_tps"] == pytest.approx(b["fresh"] / b["prefill_s"], rel=0.01)
            assert p["decode_tps"] == pytest.approx(b["out"] / b["decode_s"], rel=0.01)


def test_decimation_keeps_endpoints_and_order():
    rows = [{"t_s": float(i)} for i in range(100)]
    dec = _decimate(rows, 10)
    assert dec[0] is rows[0] and dec[-1] is rows[-1]
    assert len(dec) >= 2
    t_sorted = [r["t_s"] for r in dec]
    assert t_sorted == sorted(t_sorted)


def test_live_and_vram_timelines_are_slim_and_ordered(runs):
    for rid in RUNS:
        run = runs[rid]
        live = run["live"]
        assert live == sorted(live, key=lambda r: r["t_s"])
        for row in live:
            assert row["t_s"] >= 0
            assert "memory_gib" in row and "util_pct" in row and "power_w" in row
            assert "wormhole" not in row and "native_load" not in row
        vram = run["vram"]
        assert vram == sorted(vram, key=lambda r: r["t_s"])
        for row in vram:
            assert "vram_read_gbps" in row and "vram_write_gbps" in row


def test_native_rates_and_counters_are_consistent(runs):
    for rid in RUNS:
        run = runs[rid]
        native = run["native"]
        assert native == sorted(native, key=lambda r: r["t_s"])
        final = native[-1]
        # cumulative counters only grow
        assert final["prompt_total"] > 0
        assert final["generation_tokens_total"] > 0
        assert final["mtp_drafted_total"] > 0
        assert final["acceptance_pct_cum"] == pytest.approx(
            100.0 * final["mtp_accepted_total"] / final["mtp_drafted_total"], abs=0.01)
        # per-second rates are non-negative (counters never decrease)
        for rate in run["native_rates"]:
            assert rate["decode_tps"] >= 0
            assert rate["prefill_compute_tps"] >= 0
            assert rate["prefill_cache_tps"] >= 0


def test_summary_acceptance_pct_matches_native_totals(runs):
    for rid in RUNS:
        run = runs[rid]
        s = run["summary"]
        native = run["native"]
        final = native[-1]
        assert s["mtp_accepted_total"] == final["mtp_accepted_total"]
        assert s["mtp_drafted_total"] == final["mtp_drafted_total"]
        assert s["acceptance_pct"] == pytest.approx(
            100.0 * final["mtp_accepted_total"] / final["mtp_drafted_total"], abs=0.05)
        assert s["native_prompt_total"] == final["prompt_total"]


def test_bundle_has_no_bloat_fields(runs):
    for rid in RUNS:
        run = runs[rid]
        # the slim bundle must not carry the heavy wormhole/native_load payloads
        for row in run["live"]:
            assert "wormhole" not in row
        for row in run["native"]:
            assert "native_load" not in row
            assert "http_active" not in row
