import hashlib
import importlib.util
import json
from pathlib import Path

import pytest


root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("launcher", root / "serve.py")
launcher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(launcher)


@pytest.fixture
def target(tmp_path, monkeypatch):
    model = tmp_path / "model"
    model.mkdir()
    config = b'{"model_type":"fixture"}'
    weights = b"\x01\x02\x04\x08"
    (model / "config.json").write_bytes(config)
    (model / "shard.safetensors").write_bytes(weights)
    profile = {"checkpoint":"fixture", "revision":"abc"}
    files = {
        "config.json":{"size":len(config), "algorithm":"git-blob-sha1",
                       "digest":hashlib.sha1(f"blob {len(config)}\0".encode() + config).hexdigest()},
        "shard.safetensors":{"size":len(weights), "algorithm":"sha256",
                            "digest":hashlib.sha256(weights).hexdigest()},
    }
    (tmp_path / "benchmarks").mkdir()
    manifest = {"target":{"repository":"fixture", "revision":"abc", "files":files}}
    (tmp_path / "benchmarks/model-identity.json").write_text(json.dumps(manifest))
    monkeypatch.setattr(launcher, "ROOT", tmp_path)
    return model, profile


def test_complete_model(target):
    launcher.verify_target(*target)
    launcher.verify_target(*target, full=True)


def test_model_directory_uses_runtime_root_by_default(tmp_path, monkeypatch):
    monkeypatch.setattr(launcher, "ROOT", tmp_path / "runtime")
    monkeypatch.delenv("BLACKFURY_MODEL_DIR", raising=False)
    profile = {"model_path": "models/Inkling-2-Mini"}
    assert launcher.model_directory(profile) == tmp_path / "runtime" / profile["model_path"]

    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("BLACKFURY_MODEL_DIR", "existing-model")
    assert launcher.model_directory(profile) == tmp_path / "existing-model"


@pytest.mark.parametrize("change", ["missing", "truncated", "same-size", "metadata", "revision"])
def test_rejects_invalid_model(target, change):
    model, profile = target
    shard = model / "shard.safetensors"
    if change == "missing":
        shard.unlink()
    elif change == "truncated":
        shard.write_bytes(b"\x01")
    elif change == "same-size":
        shard.write_bytes(b"\x01\x02\x04\x09")
    elif change == "metadata":
        cfg = model / "config.json"
        cfg.write_bytes(cfg.read_bytes().replace(b"fixture", b"invalid"))
    else:
        profile["revision"] = "other"
    with pytest.raises((FileNotFoundError, ValueError)):
        launcher.verify_target(model, profile, full=(change == "same-size"))
