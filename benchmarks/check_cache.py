"""Exercise a local v1.0.1 server at 256K using generated, redistributable input."""
import argparse
import json
from urllib.request import Request, urlopen


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--port", type=int, default=30953)
    args = ap.parse_args()
    url = f"http://127.0.0.1:{args.port}"

    def post(route, body):
        req = Request(url + route, data=json.dumps(body).encode(), headers={"Content-Type":"application/json"})
        with urlopen(req, timeout=360) as response:
            return json.load(response)

    def request(prompt):
        return {"model":"blackfury-inkling2-mini-v1.0.1-d2", "messages":[{"role":"user","content":prompt}],
                "reasoning_effort":"xhigh","temperature":1.0,"top_k":0,"top_p":1.0,"min_p":0.0,
                "seed":42,"max_tokens":4000,"return_token_ids":True}

    def archive(rows):
        notes = [f"Record {i:05d}. Module {i%97:02d} was inspected and the revision was logged.\n"
                 for i in range(rows)]
        half = rows // 2
        return ("Project index. The build receipt is FJORD-6842.\n" + "".join(notes[:half]) +
                "\nMaintenance record. The audit tag is ORBIT-5197.\n" + "".join(notes[half:]) +
                "\nEnd of archive. Return only the value of the ")

    rows = 12000
    for _ in range(6):
        prefix = archive(rows)
        a = request(prefix + "build receipt.")
        info = post("/v1/tokenize", a)
        if info["max_model_len"] != 262144:
            raise ValueError("This test requires a 262144-token context")
        if 248000 <= info["count"] <= 254000:
            break
        rows = max(1, round(rows * 251000 / info["count"]))
    else:
        raise ValueError("Could not construct a long-context request")

    b = request(prefix + "audit tag.")
    evict = request("Return the number five.")
    evict["max_tokens"] = 2
    post("/v1/chat/completions", evict)
    runs = {}
    for phase, body in (("cold",a),("warm-edit",b),("evict",evict),("cold-edit",b)):
        data = post("/v1/chat/completions", body)
        if phase == "evict":
            continue
        choice, usage = data["choices"][0], data["usage"]
        expected = "FJORD-6842" if phase == "cold" else "ORBIT-5197"
        reused = usage["prompt_tokens_details"]["cached_tokens"]
        if choice["finish_reason"] != "stop" or expected not in (choice["message"].get("content") or ""):
            raise ValueError(f"{phase}: missing visible retrieval")
        if not (reused >= 240000 if phase == "warm-edit" else reused == 0):
            raise ValueError(f"{phase}: unexpected reused token count {reused}")
        runs[phase] = (choice, data["tensorfold"]["token_ids"], data["speculative"])
        print(json.dumps(dict(phase=phase,prompt=usage["prompt_tokens"],generated=usage["completion_tokens"],
                              cached=reused,visible=choice["message"]["content"],
                              ttft_s=data["tensorfold"]["time_to_first_token"])), flush=True)
    if runs["warm-edit"] != runs["cold-edit"]:
        raise ValueError("Warm and cold choices, token IDs or speculative counters differ")


if __name__ == "__main__":
    main()
