#!/usr/bin/env python3
"""quick.py's four prompts against an Ollama server that is already running, through Ollama's own /api/chat.

Same prompts and limits as runs/06-speed/quick.py (story, code, then about 4K and 17K tokens of our notes for a
three-line summary). Thinking off, temperature 0. Speeds come from Ollama's own counters: prompt_eval_count and
prompt_eval_duration for reading, eval_count and eval_duration for writing. The 4K prompt is the start of the 17K
one, so the model is unloaded after the 4K test (keep_alive 0): the 17K prompt is then read from nothing, as
cache_prompt false did on llama.cpp.
Usage: [QUICK_OPTIONS='{"num_batch": 4096}'] quick-ollama.py <base url> <label> <long text file> [model]
"""
import json, os, subprocess, sys, time, urllib.request, urllib.error

BASE, LABEL, LONG = sys.argv[1].rstrip("/"), sys.argv[2], sys.argv[3]
MODEL = sys.argv[4] if len(sys.argv) > 4 else "qwen4-ud-q4kxl"
OPTS = json.loads(os.environ.get("QUICK_OPTIONS", "{}"))   # extra Ollama options for every request, e.g. {"num_batch": 4096}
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

def loaded():
    """Ollama's own line for the loaded model: size, processor split, context."""
    try:
        lines = subprocess.run(["ollama", "ps"], capture_output=True, text=True, timeout=10).stdout.strip().split("\n")
        return " ".join(lines[1].split()) if len(lines) > 1 else ""
    except Exception:
        return ""

def ask(body, path="/api/chat"):
    """The answer, or {"error": text} when Ollama refuses the request."""
    req = urllib.request.Request(BASE + path, json.dumps(body).encode(), {"content-type": "application/json"})
    try:
        return json.load(urllib.request.urlopen(req, timeout=1800))
    except urllib.error.HTTPError as e:
        return {"error": "HTTP %d: %s" % (e.code, e.read().decode("utf-8", "replace")[:300])}

rows = []
for kind, n, prompt in TESTS:
    body = {"model": MODEL, "messages": [{"role": "user", "content": prompt}], "stream": False, "think": False,
            "options": dict({"temperature": 0, "num_predict": n}, **OPTS)}
    note = ""
    t0 = time.time()
    r = ask(body)
    if "error" in r and "think" in r["error"].lower():
        note = "think:false refused (%s); sent without it" % r["error"][:160]
        del body["think"]
        t0 = time.time()
        r = ask(body)
    wall = time.time() - t0
    ps = loaded()
    w, mem = card()
    pe, pd = r.get("prompt_eval_count") or 0, r.get("prompt_eval_duration") or 0
    ec, ed = r.get("eval_count") or 0, r.get("eval_duration") or 0
    msg = r.get("message") or {}
    row = {"label": LABEL, "test": kind, "prompt_tokens": pe, "prefill_tps": round(pe / (pd / 1e9), 1) if pd else None,
           "out_tokens": ec, "decode_tps": round(ec / (ed / 1e9), 1) if ed else None,
           "load_s": round((r.get("load_duration") or 0) / 1e9, 1), "wall_s": round(wall, 1),
           "card_mem_mib_after": mem, "ollama_ps": ps, "done_reason": r.get("done_reason"),
           "thinking_chars": len(msg.get("thinking") or ""), "answer_start": (msg.get("content") or "")[:160], "note": note}
    if "error" in r:
        row["error"] = r["error"]
    rows.append(row)
    print(json.dumps(row), flush=True)
    if kind == "long-4k":   # unload, so the 17K prompt cannot reuse the 4K prompt's cached start
        ask({"model": MODEL, "keep_alive": 0}, "/api/generate")
        time.sleep(3)
    json.dump(rows, open(f"quick-ollama-{LABEL}.json", "w"), indent=1)
