#!/usr/bin/env python3
"""Picture questions against a server that is already running (OpenAI-style /v1/chat/completions with image_url).

Six pictures in vision/, each with a question whose answer we know. Thinking off, temperature 0. For each it keeps
the prompt size (text and picture tokens together), how long the picture took to read, the writing speed, the answer
and whether every expected word is in it. `BUILD=1` adds one longer job: rebuild the calculator screenshot as HTML.
Usage: [BUILD=1] [THINK=1] vision-strata.py <base url> <label> <folder with the pictures>
"""
import base64, json, os, subprocess, sys, time, urllib.request

BASE, LABEL, DIR = sys.argv[1].rstrip("/"), sys.argv[2], sys.argv[3]
# picture, question, words that must all be in the answer (a list inside the list means any one of them)
TESTS = [
    ("chart.jpg", "This chart has three bars. Give each bar's label and its number.",
     ["25", "38", "74", "Strata", "llama.cpp", "Where we started"]),
    ("comment.jpg", "Read the comment in this picture. What speed does the writer get with 64k context, and which "
                    "graphics card do they have?", ["44", "3080"]),
    ("golf.jpg", "This is a frame from a game. What is the hole called, what is its par, how many strokes have been "
                 "played, and what colour is the flag?", ["Warm-Up", "2", "1", "red"]),
    ("thumbnail.jpg", "What text is written on this picture, what is the woman holding, and how many fans does it have?",
     ["135", "12", ["graphics card", "GPU", "video card"], ["two", "2 fans", "dual"]]),
    ("calculator.jpg", "What calculation is on this calculator's display, what is the result, and what colour is the "
                       "equals button?", ["78", "6", "13", "green"]),
    ("terminal.jpg", "This picture shows code with line numbers. Which line number calls equals(), and what is the "
                     "last line number shown?", ["331", "346"]),
]
if os.environ.get("BUILD"):
    TESTS = [("calculator.jpg", "Recreate this calculator as one HTML file with the CSS and JavaScript inside it and no "
                                "libraries. Match the layout and the colours, and make it work. Reply with only the code.", [])]

def card():
    try:
        return float(subprocess.run(["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
                                    capture_output=True, text=True, timeout=5).stdout.strip())
    except Exception:
        return None

rows, OUT = [], f"vision-{LABEL}.json"
for pic, question, expect in TESTS:
    data = base64.b64encode(open(os.path.join(DIR, pic), "rb").read()).decode()
    body = {"messages": [{"role": "user", "content": [
                {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + data}},
                {"type": "text", "text": question}]}],
            "max_tokens": 8000 if os.environ.get("BUILD") else 400, "temperature": 0, "cache_prompt": False}
    if not os.environ.get("THINK"):
        body["chat_template_kwargs"] = {"enable_thinking": False}
    req = urllib.request.Request(BASE + "/v1/chat/completions", json.dumps(body).encode(), {"content-type": "application/json"})
    t0 = time.time()
    row = {"label": LABEL, "picture": pic}
    try:
        r = json.load(urllib.request.urlopen(req, timeout=1800))
        t, u = r.get("timings", {}), r.get("usage", {})
        a = r["choices"][0]["message"].get("content") or ""
        low = a.lower()
        missing = [e for e in expect if not any(x.lower() in low for x in (e if isinstance(e, list) else [e]))]
        row.update({"prompt_tokens": t.get("prompt_n") or u.get("prompt_tokens"), "read_s": round((t.get("prompt_ms") or 0) / 1000, 2),
                    "out_tokens": t.get("predicted_n") or u.get("completion_tokens"), "decode_tps": round(t.get("predicted_per_second") or 0, 1),
                    "wall_s": round(time.time() - t0, 1), "card_mem_mib_after": card(),
                    "pass": not missing, "missing": missing, "answer": a})
    except Exception as e:
        detail = e.read().decode("utf-8", "replace")[:500] if hasattr(e, "read") else ""
        row.update({"error": f"{e} {detail}".strip(), "wall_s": round(time.time() - t0, 1), "pass": False})
    rows.append(row)
    print(json.dumps({k: (v if k != "answer" else v[:300]) for k, v in row.items()}), flush=True)
    json.dump(rows, open(OUT, "w"), indent=1)
