"""Totals for one Qwen Code run from its API logs: calls, prompt tokens, how many came from the cache, output tokens."""
import json, sys, glob, os
d = sys.argv[1]
calls = sorted(glob.glob(os.path.join(d, "*.json")))
p = c = o = 0
for f in calls:
    u = (json.load(open(f)).get("response") or {}).get("usage") or {}
    p += u.get("prompt_tokens", 0); o += u.get("completion_tokens", 0)
    c += (u.get("prompt_tokens_details") or {}).get("cached_tokens", 0) or 0
print(f"{os.path.basename(d)}: {len(calls)} calls, prompt {p:,} tokens ({c:,} from cache, {p-c:,} read), output {o:,} tokens")
