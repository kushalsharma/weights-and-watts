import base64, json, time, urllib.request, glob, sys, subprocess
URL = (sys.argv.pop(1) if len(sys.argv) > 1 and sys.argv[1].startswith("http") else "http://127.0.0.1:8001").rstrip("/") + "/v1/chat/completions"
def durl(p): return "data:video/mp4;base64," + base64.b64encode(open(p, "rb").read()).decode()
def sve_count(): return len(glob.glob("/tmp/strata-vision-*/*.sve"))
def run(messages, label):
    body = {"model": "qwen4-35b-a3b-ud-q4_k_xl", "messages": messages, "max_tokens": 300, "stream": True,
            "stream_options": {"include_usage": True}, "reasoning_effort": "none"}
    n0 = sve_count(); t0 = time.time(); first = None; text = ""; usage = {}
    with urllib.request.urlopen(urllib.request.Request(URL, json.dumps(body).encode(), {"Content-Type": "application/json"}), timeout=600) as r:
        for raw in r:
            line = raw.decode().strip()
            if not line.startswith("data:") or line == "data: [DONE]":
                continue
            d = json.loads(line[5:])
            if d.get("usage"):
                usage = d["usage"]
            for c in d.get("choices", []):
                delta = c.get("delta") or {}
                if (delta.get("content") or delta.get("reasoning_content")) and first is None:
                    first = time.time() - t0
                text += delta.get("content") or ""
    gpu = subprocess.run(["nvidia-smi", "--query-compute-apps=process_name,used_memory", "--format=csv,noheader"], capture_output=True, text=True).stdout
    vis = [l for l in gpu.splitlines() if "strata-vision" in l]
    print(f"{label}: first token {first:.1f}s, total {time.time()-t0:.1f}s, prompt {usage.get('prompt_tokens')}, "
          f"new encodings {sve_count()-n0}, vision on GPU: {vis[0].split(',')[-1].strip() if vis else 'no'} | {text[:90]!r}", flush=True)
    return text
a_url, b_url = durl(sys.argv[1]), durl(sys.argv[2])
m = [{"role": "user", "content": [{"type": "video_url", "video_url": {"url": a_url}}, {"type": "text", "text": "Describe this clip in two sentences."}]}]
m += [{"role": "assistant", "content": run(m, "turn 1, clip A (new; reader starts)")}]
# The recorded run asked about a detail of its own clip here; any short follow-up works.
m += [{"role": "user", "content": "What is the main colour in this clip?"}]
m += [{"role": "assistant", "content": run(m, "turn 2, follow-up on clip A")}]
m += [{"role": "user", "content": [{"type": "video_url", "video_url": {"url": b_url}}, {"type": "text", "text": "Here is a second clip. Describe it in two sentences."}]}]
run(m, "turn 3, adds clip B (A should not be re-encoded)")
