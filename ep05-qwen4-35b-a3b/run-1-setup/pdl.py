#!/usr/bin/env python3
"""Parallel, resumable HTTP download in 128 MB ranges. Usage: pdl.py URL OUT [workers]"""
import sys, os, json, threading, time, urllib.request
url, out = sys.argv[1], sys.argv[2]
workers = int(sys.argv[3]) if len(sys.argv) > 3 else 12
CH = 128 * 1024 * 1024
with urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=60) as r:
    size = int(r.headers["Content-Length"])
state_f = out + ".parts.json"
if os.path.exists(out) and not os.path.exists(state_f) and os.path.getsize(out) == size:
    print("already complete", out, flush=True); sys.exit(0)
done = set(json.load(open(state_f))) if os.path.exists(state_f) else set()
if not os.path.exists(state_f):
    with open(out, "wb") as f: f.truncate(size)
    json.dump([], open(state_f, "w"))
total = (size + CH - 1) // CH
chunks = [i for i in range(total) if i not in done]
lock = threading.Lock(); got = [0]; t0 = time.time()
def work():
    while True:
        with lock:
            if not chunks: return
            i = chunks.pop(0)
        s, e = i * CH, min(size, (i + 1) * CH) - 1
        for attempt in range(30):
            try:
                req = urllib.request.Request(url, headers={"Range": f"bytes={s}-{e}"})
                with urllib.request.urlopen(req, timeout=120) as r, open(out, "r+b") as f:
                    f.seek(s); n = 0
                    while True:
                        b = r.read(1 << 20)
                        if not b: break
                        f.write(b); n += len(b)
                if n != e - s + 1: raise IOError(f"short {n}")
                with lock:
                    done.add(i); got[0] += n
                    json.dump(sorted(done), open(state_f, "w"))
                break
            except Exception:
                time.sleep(min(60, 2 * (attempt + 1)))
        else:
            print("FAILED chunk", i, flush=True); os._exit(1)
ts = [threading.Thread(target=work, daemon=True) for _ in range(workers)]
for t in ts: t.start()
while any(t.is_alive() for t in ts):
    time.sleep(30)
    el = time.time() - t0
    print(f"{time.strftime('%H:%M:%S')} {os.path.basename(out)} {len(done)}/{total} chunks, {got[0]/el/1e6:.1f} MB/s", flush=True)
print(f"DONE {out} {size} bytes in {time.time()-t0:.0f}s", flush=True)
os.remove(state_f)
