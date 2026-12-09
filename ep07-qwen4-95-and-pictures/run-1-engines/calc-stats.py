#!/usr/bin/env python3
"""Numbers for one Qwen Code agent run from its logs in ../03-agentic/logs: calc-stats.py <log name without extension>
(for example qwen-code-calculator-x16best). Wall time is the last event-log write minus the start file."""
import glob, json, os, sys
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "03-agentic", "logs", sys.argv[1])
start = int(open(A + ".start").read()); end = int(os.path.getmtime(A + ".jsonl"))
reqs = []
for f in sorted(glob.glob(A + "-api/*.json")):
    o = json.load(open(f)); u = (o.get("response") or {}).get("usage") or {}
    d = u.get("completion_tokens_details") or {}
    tools = [t["function"]["name"] for c in (o.get("response") or {}).get("choices", []) for t in (c.get("message") or {}).get("tool_calls") or []]
    reqs.append((o["timestamp"][11:19], u.get("prompt_tokens"), u.get("completion_tokens"), d.get("reasoning_tokens"), tools, o.get("error")))
print(f"wall {end - start} s ({(end - start) // 60} min {(end - start) % 60} s), start {start}, end {end}")
print(f"requests {len(reqs)}, output tokens {sum(r[2] or 0 for r in reqs)}, last prompt {reqs[-1][1] if reqs else None}, first prompt {reqs[0][1] if reqs else None}")
for r in reqs: print("  ", r[0], "UTC prompt", r[1], "out", r[2], "thinking", r[3], r[4], ("ERROR " + str(r[5])[:120]) if r[5] else "")
