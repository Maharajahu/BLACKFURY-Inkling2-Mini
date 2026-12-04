"""Launch the stable BLACKFURY Inkling2 Mini DFlash2 profile."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess


ROOT = Path(__file__).resolve().parent


def model_directory(profile):
    override = os.environ.get("BLACKFURY_MODEL_DIR")
    return Path(override).resolve() if override else (ROOT / profile["model_path"]).resolve()


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify_target(model, profile, full=False):
    manifest = json.loads((ROOT / "benchmarks/model-identity.json").read_bytes())["target"]
    if (manifest["repository"], manifest["revision"]) != (profile["checkpoint"], profile["revision"]):
        raise ValueError("Target manifest does not match the selected checkpoint revision")
    for name, expected in manifest["files"].items():
        path = model / name
        if not path.is_file():
            raise FileNotFoundError(f"Missing target file: {path}")
        size = path.stat().st_size
        if size != expected["size"]:
            raise ValueError(f"Unexpected target file size: {path}")
        if expected["algorithm"] == "git-blob-sha1":
            header = f"blob {size}\0".encode("ascii")
            actual = hashlib.sha1(header + path.read_bytes()).hexdigest()
        elif expected["algorithm"] == "sha256":
            if not full:
                continue
            actual = digest(path)
        else:
            raise ValueError(f"Unsupported digest in target manifest: {name}")
        if actual != expected["digest"]:
            raise ValueError(f"Target checksum mismatch: {path}")


def configuration(profile, serial, full=False):
    binary = ROOT / profile["binary"]
    model = model_directory(profile)
    drafter = ROOT / profile["drafter"]
    template = ROOT / profile["template"]
    verify_target(model, profile, full)
    for path in (binary, ROOT / profile["kernels"], template):
        if not path.is_file():
            raise FileNotFoundError(f"Missing runtime file: {path}")
    for rel, expected in profile["sha256"].items():
        if digest(ROOT / rel) != expected:
            raise ValueError(f"Profile checksum mismatch: {rel}")
    if not serial:
        if not (drafter / "config.json").is_file():
            raise FileNotFoundError(f"Missing drafter config: {drafter}")
        if digest(drafter / "model.safetensors") != profile["drafter_weights_sha256"]:
            raise ValueError("DFlash2 weights differ from the pinned Inkling checkpoint")

    args = profile["args"].copy()
    if serial:
        args[args.index("--mtp-drafts") + 1] = "0"
        for option in ("--drafter", "--drafter-bits"):
            index = args.index(option)
            del args[index:index + 2]
    replacements = {"{template}": str(template), "{drafter}": str(drafter)}
    args = [replacements.get(value, value) for value in args]
    env = {
        key: value for key, value in os.environ.items()
        if not key.upper().startswith(("TF_", "TENSORFOLD_", "INKLING_", "CUDA_INJECTION", "NSYS_", "NVTX_INJECTION"))
    }
    if profile.get("prompt_cache"):
        env = {key: value for key, value in env.items() if not key.upper().startswith("BF_")}
    env.update(profile["tuning"])
    env["PATH"] = str(binary.parent) + os.pathsep + env["PATH"]
    return [str(binary), "serve", str(model), *args], env


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify every pinned file, including target weight hashes, and print the launch command")
    options = parser.parse_args()
    profile = json.loads((ROOT / "profile.json").read_bytes())
    try:
        command, env = configuration(profile, False, full=options.check)
    except (OSError, ValueError) as exc:
        parser.exit(1, f"{exc}\n")
    if options.check:
        print(json.dumps({"name": profile["name"], "command": command}, indent=2))
        return 0
    port = int(command[command.index("--port") + 1])
    with socket.socket() as probe:
        if probe.connect_ex(("127.0.0.1", port)) == 0:
            parser.exit(1, f"Port {port} is already in use.\n")
    return subprocess.call(command, env=env, cwd=Path(command[0]).parent)


if __name__ == "__main__":
    raise SystemExit(main())
