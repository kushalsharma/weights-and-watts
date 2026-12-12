import base64, json, time, urllib.request, sys
URL = (sys.argv.pop(1) if len(sys.argv) > 1 and sys.argv[1].startswith("http") else "http://127.0.0.1:8001").rstrip("/") + "/v1/chat/completions"
vid = "data:video/mp4;base64," + base64.b64encode(open(sys.argv[1], "rb").read()).decode()
body = {"model": "qwen4-35b-a3b-ud-q4_k_xl", "max_tokens": 400, "stream": True, "stream_options": {"include_usage": True}, "reasoning_effort": "none",
        "messages": [{"role": "user", "content": [{"type": "video_url", "video_url": {"url": vid}}, {"type": "text", "text": "What's going on in this clip?"}]}]}
t0 = time.time(); first = None; text = ""; usage = {}
with urllib.request.urlopen(urllib.request.Request(URL, json.dumps(body).encode(), {"Content-Type": "application/json"}), timeout=600) as r:
    for raw in r:
        line = raw.decode().strip()
        if not line.startswith("data:") or line == "data: [DONE]": continue
        d = json.loads(line[5:])
        usage = d.get("usage") or usage
        for c in d.get("choices", []):
            p = (c.get("delta") or {}).get("content")
            if p:
                if first is None: first = time.time() - t0
                text += p
print(f"first word {first:.1f} s, total {time.time()-t0:.1f} s, prompt {usage.get('prompt_tokens')} tokens, answer {usage.get('completion_tokens')} tokens")
print(text)
