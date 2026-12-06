#!/usr/bin/env python3
"""Quick speed check against a llama-server that is already running: no restart, no settings change.

Episode 5's second prompt set (story, code), then two long prompts for prefill (about 4K and 16K tokens of our own
notes, asked for a three-line summary). Thinking off, temperature 0. Speeds come from llama-server's own timings.
Usage: quick.py <base url> <label> <long text file>
"""
import json, subprocess, sys, time, urllib.request

BASE, LABEL, LONG = sys.argv[1].rstrip("/"), sys.argv[2], sys.argv[3]
text = open(LONG, encoding="utf-8").read()
TESTS = [
    ("story", 700, "Write a story of about 400 words about a night-shift baker who discovers the town's clock has stopped."),
    ("code", 700, "Write a JavaScript function that takes an array of objects with the fields name and score, and returns "
                  "the three highest scorers sorted from highest to lowest. Include a short example of how to call it."),
    ("long-4k", 150, text[:16000] + "\n\nSummarise the notes above in three short lines."),
    ("long-16k", 150, text[:64000] + "\n\nSummarise the notes above in three short lines."),
]

def card():
    try:
        out = subprocess.run(["nvidia-smi", "--query-gpu=power.draw,memory.used", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=5).stdout.strip().split(",")
        return float(out[0]), float(out[1])
    except Exception:
        return None, None

rows = []
for kind, n, prompt in TESTS:
    body = {"messages": [{"role": "user", "content": prompt}], "max_tokens": n, "temperature": 0,
            "chat_template_kwargs": {"enable_thinking": False}, "cache_prompt": False}
    req = urllib.request.Request(BASE + "/v1/chat/completions", json.dumps(body).encode(), {"content-type": "application/json"})
    t0 = time.time()
    r = json.load(urllib.request.urlopen(req, timeout=900))
    t = r.get("timings", {})
    w, mem = card()
    row = {"label": LABEL, "test": kind, "prompt_tokens": t.get("prompt_n"), "prefill_tps": round(t.get("prompt_per_second", 0), 1),
           "out_tokens": t.get("predicted_n"), "decode_tps": round(t.get("predicted_per_second", 0), 1),
           "wall_s": round(time.time() - t0, 1), "card_mem_mib_after": mem}
    rows.append(row)
    print(json.dumps(row), flush=True)
json.dump(rows, open(f"quick-{LABEL}.json", "w"), indent=1)
