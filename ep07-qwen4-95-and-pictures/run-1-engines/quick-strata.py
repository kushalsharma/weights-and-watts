#!/usr/bin/env python3
"""The run 06 speed check against a Strata server that is already running, with Strata's own counters kept.

Same four prompts as ../06-speed/quick.py (story, code, about 4K and 17K tokens of our notes), thinking off,
temperature 0. Besides the speeds it records how many tokens were drafted and accepted, and how much of the prompt
came from Strata's conversation cache (the 4K notes are the start of the 17K notes).

With PROMPTS=deep it sends one long prompt from the file named in DEEP_FILE (run 06's prompt-deep-100k.txt, about
91K tokens) and asks for up to 300 tokens, to see reading and writing deep in a long context.
With PROMPTS=think it sends three thinking-on prompts instead (a sum, the two-jug puzzle, a code task) and records
the thinking tokens, the time to the answer and the answer itself; EFFORT=low|high adds reasoning_effort to each request.
Usage: [PROMPTS=think] [EFFORT=low] quick-strata.py <base url> <label> <long text file>
"""
import json, os, subprocess, sys, time, urllib.request

BASE, LABEL, LONG = sys.argv[1].rstrip("/"), sys.argv[2], sys.argv[3]
THINK = os.environ.get("PROMPTS") == "think"
DEEP = os.environ.get("PROMPTS") == "deep"
EFFORT = os.environ.get("EFFORT")
text = open(LONG, encoding="utf-8").read()
TESTS = [
    ("story", 700, "Write a story of about 400 words about a night-shift baker who discovers the town's clock has stopped."),
    ("code", 700, "Write a JavaScript function that takes an array of objects with the fields name and score, and returns "
                  "the three highest scorers sorted from highest to lowest. Include a short example of how to call it."),
    ("long-4k", 150, text[:16000] + "\n\nSummarise the notes above in three short lines."),
    ("long-16k", 150, text[:64000] + "\n\nSummarise the notes above in three short lines."),
]
THINK_TESTS = [
    ("sum", 8000, "What is 4,817 times 3,926? Give only the final number."),                     # 18,911,542
    ("jugs", 8000, "I have a 3-litre jug and a 5-litre jug, both empty, and a tap. Give the shortest sequence of "
                   "steps that leaves exactly 4 litres in the 5-litre jug. Number the steps."),  # 6 steps
    ("palindrome", 8000, "Write a Python function that returns the longest palindromic substring of a string, "
                         "then state its time complexity in one line."),
]

def card():
    try:
        out = subprocess.run(["nvidia-smi", "--query-gpu=power.draw,memory.used", "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=5).stdout.strip().split(",")
        return float(out[0]), float(out[1])
    except Exception:
        return None, None

if DEEP:
    TESTS = [("deep-91k", 300, open(os.environ["DEEP_FILE"], encoding="utf-8").read())]
rows, OUT = [], f"quick-strata-{LABEL}.json"
for kind, n, prompt in (THINK_TESTS if THINK else TESTS):
    body = {"messages": [{"role": "user", "content": prompt}], "max_tokens": n, "temperature": 0, "cache_prompt": False}
    if THINK:
        if EFFORT:
            body["reasoning_effort"] = EFFORT
    else:
        body["chat_template_kwargs"] = {"enable_thinking": False}
    req = urllib.request.Request(BASE + "/v1/chat/completions", json.dumps(body).encode(), {"content-type": "application/json"})
    t0 = time.time()
    row = {"label": LABEL, "test": kind}
    try:
        r = json.load(urllib.request.urlopen(req, timeout=1800))
        t, u = r.get("timings", {}), r.get("usage", {})
        m = r["choices"][0]["message"]
        w, mem = card()
        row.update({"prompt_tokens": t.get("prompt_n"), "cache_tokens": t.get("cache_n"),
                    "prefill_tps": round(t.get("prompt_per_second") or 0, 1),
                    "out_tokens": t.get("predicted_n"), "decode_tps": round(t.get("predicted_per_second") or 0, 1),
                    "draft_n": t.get("draft_n"), "draft_accepted": t.get("draft_n_accepted"),
                    "usage_prompt_tokens": u.get("prompt_tokens"),
                    "reasoning_tokens": (u.get("completion_tokens_details") or {}).get("reasoning_tokens"),
                    "finish": r["choices"][0].get("finish_reason"), "read_s": round((t.get("prompt_ms") or 0) / 1000, 1),
                    "wall_s": round(time.time() - t0, 1), "card_mem_mib_after": mem})
        if THINK or DEEP:
            row["answer"] = m.get("content")
            row["thinking_chars"] = len(m.get("reasoning_content") or m.get("reasoning") or "")
    except Exception as e:
        detail = e.read().decode("utf-8", "replace")[:400] if hasattr(e, "read") else ""
        row.update({"error": f"{e} {detail}".strip(), "wall_s": round(time.time() - t0, 1)})
    rows.append(row)
    print(json.dumps({k: (v if k != "answer" else (v or "")[:160]) for k, v in row.items()}), flush=True)
    json.dump(rows, open(OUT, "w"), indent=1)
