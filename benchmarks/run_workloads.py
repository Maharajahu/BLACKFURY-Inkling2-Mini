"""Measure saved native completion requests, one cold model process per sample."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
from socket import socket
import subprocess
import time
from urllib.request import Request, urlopen


def sha(value):
    encoded = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(encoded.encode()).hexdigest()


def example_requests(model):
    from tokenizers import Tokenizer

    tokenizer = Tokenizer.from_file(str(model / "tokenizer.json"))
    records = "".join(f"Batch {i} processed {i % 83} records and logged {i % 7} retries.\n"
                      for i in range(16000))
    archive = tokenizer.encode(records, add_special_tokens=False).ids
    tasks = {
        "code": "Write a Python program that summarizes the archive by batch and reports the retry rate.",
        "json": "Write a Python incremental JSON Lines parser for arbitrary UTF-8 chunks and numbered errors.",
        "prose": "Write a tutorial for an engineer investigating retries in this archive.",
    }
    requests = {}
    for case, instruction in tasks.items():
        tail = tokenizer.encode("\nAssignment: " + instruction + "\n", add_special_tokens=False).ids
        prompt = archive[:129024 - len(tail)] + tail
        if len(prompt) != 129024:
            raise ValueError("Generated archive is too short")
        requests[case] = dict(prompt=prompt, temperature=1.0, min_p=0, top_k=0, top_p=1.0,
                              seed=42, max_tokens=2048, return_token_ids=True, draft=True, ignore_eos=True)
    return requests


def sample(command, env, case, request, log):
    with socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    command = command.copy()
    command[command.index("--port") + 1] = str(port)
    command[command.index("--context") + 1] = "131072"
    origin = f"http://127.0.0.1:{port}"
    start = time.monotonic()
    with log.open("wb") as stream, subprocess.Popen(
        command, cwd=Path(command[0]).parent, env=env, stdout=stream,
        stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW
    ) as proc:
        try:
            while time.monotonic() - start < 150:
                if proc.poll() is not None:
                    raise RuntimeError(f"Engine exited. See {log}")
                try:
                    with urlopen(origin + "/health", timeout=2) as response:
                        if json.load(response).get("backend") == "cuda":
                            break
                except OSError:
                    pass
                time.sleep(.2)
            else:
                raise TimeoutError("CUDA server startup")
            load = time.monotonic() - start
            body = dict(request, model=command[command.index("--name") + 1])
            req = Request(origin + "/v1/completions", data=json.dumps(body).encode(),
                          headers={"Content-Type": "application/json"})
            with urlopen(req, timeout=300) as response:
                result = json.load(response)
            usage, native, d2 = (result[k] for k in ("usage", "tensorfold", "speculative"))
            if (usage["prompt_tokens"], usage["completion_tokens"],
                    usage["prompt_tokens_details"]["cached_tokens"]) != (129024, 2048, 0):
                raise ValueError("Unexpected input, output or reused token count")
            ids = native["token_ids"]
            if len(ids) != 2048 or d2["accepted"] < 1:
                raise ValueError("Missing output IDs or DFlash2 verification")
            return dict(workload=case, input=129024, output=2048, cached=0,
                        prompt_ids_sha256=sha(request["prompt"]), output_ids_sha256=sha(ids),
                        choices_sha256=sha(result["choices"]), sampling={k:v for k,v in request.items()
                        if k not in ("model","prompt")}, load_s=load, prefill_s=native["prefill_seconds"],
                        ttft_s=native["time_to_first_token"], prefill_tps=129024/native["prefill_seconds"],
                        decode_tps=native["tokens_per_second"], d2=d2)
        finally:
            if proc.poll() is None:
                proc.terminate()
            proc.wait(timeout=25)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("runtime", type=Path, help="Extracted Windows runtime with both models installed")
    ap.add_argument("fixtures", help="Directory with code.json, prose.json and json.json, or - for generated examples")
    ap.add_argument("output", type=Path, help="New directory for the results and process logs")
    args = ap.parse_args()
    root = args.runtime.resolve()
    spec = importlib.util.spec_from_file_location("runtime_serve", root / "serve.py")
    launcher = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(launcher)
    profile = json.loads((root / "profile.json").read_bytes())
    cmd, env = launcher.configuration(profile, False)
    if args.fixtures == "-":
        model = Path(os.environ.get("BLACKFURY_MODEL_DIR") or profile["model_path"])
        requests = example_requests(model)
    else:
        requests = {k: json.loads((Path(args.fixtures) / (k + ".json")).read_bytes()) for k in ("code","json","prose")}
    args.output.mkdir(parents=True, exist_ok=False)
    report = {"context":131072, "gpu":subprocess.check_output(["nvidia-smi","--query-gpu=name,driver_version,power.limit","--format=csv,noheader"],text=True).strip(),
              "binary_sha256":launcher.digest(Path(cmd[0])), "kernel_sha256":launcher.digest(root / profile["kernels"]),
              "profile_sha256":launcher.digest(root / "profile.json"), "samples":[]}
    for n, order in enumerate((("code","json","prose"),("json","prose","code"),("prose","code","json")),1):
        for case in order:
            row = sample(cmd, env, case, requests[case], args.output / f"{n}-{case}.log")
            report["samples"].append(dict(repetition=n, **row))
            (args.output / "results.json").write_text(json.dumps(report, indent=2)+"\n", encoding="utf-8")
            print(n, case, round(row["decode_tps"],2), round(row["prefill_tps"],2), flush=True)


if __name__ == "__main__":
    main()
