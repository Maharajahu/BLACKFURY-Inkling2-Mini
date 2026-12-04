"""Tests for the viewer server layer (bundle caching + JSON shape)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from server import get_bundle, _logs_stamp  # noqa: E402


def test_get_bundle_returns_cached_structure():
    first = get_bundle()
    second = get_bundle()
    assert first is second  # cached while logs are unchanged
    assert "runs" in first and "generated_at" in first
    for run in first["runs"]:
        for key in ("id", "name", "summary", "requests", "live", "vram", "native", "native_rates"):
            assert key in run


def test_bundle_is_json_serializable():
    s = json.dumps(get_bundle())
    assert len(s) > 0
    assert json.loads(s)["runs"][0]["id"] in ("codeatlas", "coding-suite")


def test_logs_stamp_is_stable_and_nonempty():
    stamp1 = _logs_stamp()
    stamp2 = _logs_stamp()
    assert stamp1 == stamp2
    assert len(stamp1) == 8  # 4 files x 2 runs
