"""audio.cpp server once, several requests in turn: python run_acpp.py <server.json> <tag> <req.json> [...]
Writes /content/out/<req name>.wav/.json/.trace.csv and <tag>.server.log/.summary.json."""
import glob, json, os, signal, subprocess, sys, time, urllib.request, urllib.error, wave
sys.path.insert(0, "/content/run")
from gpu_sampler import Sampler
cfg, tag, reqs = sys.argv[1], sys.argv[2], sys.argv[3:]
server = glob.glob("/content/acpp/**/audiocpp_server", recursive=True)[0]
libs = sorted({os.path.dirname(p) for p in glob.glob("/content/acpp/**/*.so*", recursive=True)})
libs += sorted({os.path.dirname(p) for p in glob.glob("/usr/local/lib/python3*/dist-packages/nvidia/*/lib/libnccl*")})
env = dict(os.environ, LD_LIBRARY_PATH=":".join(libs + [os.environ.get("LD_LIBRARY_PATH", "")]))
port = 8091; base = f"http://127.0.0.1:{port}"
smp = Sampler(f"/content/out/{tag}.server.trace.csv").start()
log = open(f"/content/out/{tag}.server.log", "w")
t0 = time.time()
proc = subprocess.Popen([server, "--config", cfg, "--port", str(port), "--no-ui", "--log", "--load-progress", "1",
                         "--busy-timeout-ms", "0"], stdout=log, stderr=subprocess.STDOUT, env=env, start_new_session=True)
summary = {"server": server, "config": json.load(open(cfg)), "jobs": []}
try:
    while True:
        if proc.poll() is not None:
            raise SystemExit(f"server exited during load, code {proc.returncode}")
        try:
            if urllib.request.urlopen(base + "/health", timeout=5).status == 200: break
        except Exception: pass
        if time.time() - t0 > 1200: raise SystemExit("server did not come up")
        time.sleep(0.5)
    summary["load_seconds"] = round(time.time() - t0, 1)
    summary["card_after_load_mib"] = smp.rows[-1][1] if smp.rows else None
    print("loaded", summary["load_seconds"], summary["card_after_load_mib"], flush=True)
    for rp in reqs:
        name = os.path.basename(rp)[:-5]
        body = json.load(open(rp))
        js = Sampler(f"/content/out/{name}.trace.csv").start()
        r = urllib.request.Request(base + "/v1/audio/speech", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
        t1 = time.time()
        try:
            with urllib.request.urlopen(r, timeout=3600) as resp: data, status = resp.read(), resp.status
        except urllib.error.HTTPError as e: data, status = e.read(), e.code
        st = {"name": name, "generate_seconds": round(time.time() - t1, 1), "http_status": status,
              "load_seconds_server": summary["load_seconds"], **js.stop()}
        if status == 200 and data[:4] == b"RIFF":
            open(f"/content/out/{name}.wav", "wb").write(data)
            with wave.open(f"/content/out/{name}.wav") as w:
                st["audio_seconds"] = round(w.getnframes() / w.getframerate(), 2); st["sample_rate"] = w.getframerate()
        else:
            st["error_body"] = data[:4000].decode("utf-8", "replace")
        json.dump({**st, "request": body, "config": summary["config"]}, open(f"/content/out/{name}.json", "w"), indent=1)
        summary["jobs"].append(st); print(json.dumps(st), flush=True)
finally:
    os.killpg(proc.pid, signal.SIGINT)
    try: proc.wait(timeout=30)
    except Exception: os.killpg(proc.pid, signal.SIGKILL)
    summary["server_card"] = smp.stop()
    json.dump(summary, open(f"/content/out/{tag}.summary.json", "w"), indent=1)
    print("ACPP-RUN-DONE", tag, json.dumps(summary["server_card"]), flush=True)
