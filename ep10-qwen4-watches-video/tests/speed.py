import json, sys, time, urllib.request
url = sys.argv[1].rstrip('/') + '/v1/chat/completions'
model = sys.argv[2]
prompts = [
  "Write a Python function that parses a CSV file of transactions (date, amount, category) and returns monthly totals per category. Include docstrings and type hints.",
  "Explain how a refrigerator works to a curious 12-year-old, in about 300 words.",
  "Solve step by step: a train leaves at 9:40 going 72 km/h; another leaves the same station at 10:05 going 90 km/h on the same track. When and where does the second catch the first?",
]
rates = []
for p in prompts:
    body = json.dumps({"model": model, "messages": [{"role": "user", "content": p}], "max_tokens": 700, "temperature": 0}).encode()
    req = urllib.request.Request(url, body, {"Content-Type": "application/json"})
    t = time.time(); r = json.load(urllib.request.urlopen(req, timeout=600)); dt = time.time() - t
    n = r["usage"]["completion_tokens"]; rates.append(n / dt)
    print(f"{n:4d} tokens in {dt:5.1f} s = {n/dt:6.1f} tok/s  | {p[:40]}")
print(f"average {sum(rates)/len(rates):.1f} tok/s")
