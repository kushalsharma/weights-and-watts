#!/usr/bin/env python3
"""Run 7 of Weights & Watts episode 4, on the 3060 box: what sets the speed of the 233 GB model. The same two prompts
(a story, a code task) are asked after a fresh start of Colibri's server, once for each setting below. One thing is
changed at a time against the base setting, and the base setting is run first and last to show how much two
identical runs differ.

  ~/llm/bin/python bench7.py <folder for the records> [history file from an earlier run]

Sampled once a second, as in runs 2 to 4, plus the processor's and the memory's power from the kernel's energy
counters (readable after `sudo chmod a+r` on them). Written to the folder: one server log per setting, samples.csv,
results.json, answers/."""
import json, os, shutil, subprocess, sys, threading, time, traceback, urllib.error, urllib.request

HOME = os.path.expanduser("~")
COLI = os.environ.get("BENCH_COLI", f"{HOME}/colibri")  # the folder that holds coli and the engine
MODEL = "/mnt/scratch/local-models/deepseek-v41-huihui/DeepSeek-V4.1-Flash-1017-UD-IQ1_S.colibri"
DISK = "nvme0n1"
PORT = 8000
BASE = f"http://127.0.0.1:{PORT}"
OUT = os.path.abspath(sys.argv[1])
HISTORY = sys.argv[2] if len(sys.argv) > 2 else None
os.makedirs(f"{OUT}/answers", exist_ok=True)
RAPL = {"cpu": "/sys/class/powercap/intel-rapl:0/energy_uj", "ram": "/sys/class/powercap/intel-rapl:0:0/energy_uj"}
RAPL_MAX = int(open("/sys/class/powercap/intel-rapl:0/max_energy_range_uj").read())

PROMPTS = [
    ("story", 320, "Write a story of about 200 words about a train that arrives at a station that is not on any map."),
    ("code", 320, "Write a Python function that merges overlapping intervals in a list of (start, end) pairs and returns the "
                  "merged list. Include a short example of how to call it."),
]
# name, what is changed, environment, whether the card is used
SETTINGS = [
    ("base-first", "the base setting: card on through Vulkan, no expert history", {}, True),
    ("history", "starts from the expert history that runs 2 to 4 left", {"COLI_USAGE": "history"}, True),
    ("no-card", "the card is not used at all", {}, False),
    ("threads-10", "the processor is held to 10 threads of its 20", {"OMP_NUM_THREADS": "10"}, True),
    ("read-depth-1", "the disk is read one expert tensor at a time, not 8", {"V41_READ_DEPTH": "1"}, True),
    ("buffered", "the disk is read through the system's file cache, not directly", {"V41_DIRECT": "0"}, True),
    ("base-last", "the base setting again", {}, True),
]
# The second set, run with BENCH_SET=build and BENCH_COLI=~/colibri-src/c: one engine built on the box from the
# v2.2.0 source with both CUDA and Vulkan in it (make deepseek_v41 CUDA=1 VK=1 CUDA_HOME=/usr), so the two are
# compared in the same build. With both in, COLI_CUDA=1 alone still runs Vulkan; COLI_VULKAN=0 keeps it on CUDA.
SETTINGS_BUILD = [
    ("src-vulkan", "built on the box from source, card on through Vulkan", {}, True),
    ("src-cuda", "built on the box from source, card on through CUDA", {"COLI_CUDA": "1", "COLI_VULKAN": "0"}, False),
    ("src-no-card", "built on the box from source, the card not used", {}, False),
]
if os.environ.get("BENCH_SET") == "build":
    SETTINGS = SETTINGS_BUILD


def say(*a):
    line = time.strftime("%H:%M:%S ") + " ".join(str(x) for x in a)
    print(line, flush=True)
    with open(f"{OUT}/progress.log", "a") as f:
        f.write(line + "\n")


SAMPLES = []
STOP = threading.Event()
COLS = ["t", "card_w", "card_mib", "card_util", "card_temp", "mem_used_kb", "disk_read_bytes", "cpu_total", "cpu_idle", "engine_rss_kb", "cpu_uj", "ram_uj"]


def sample():
    row = {"t": time.time()}
    for k, p in RAPL.items():
        try:
            row[k + "_uj"] = int(open(p).read())
        except Exception:
            pass
    try:
        g = subprocess.run(["nvidia-smi", "--query-gpu=power.draw,memory.used,utilization.gpu,temperature.gpu", "--format=csv,noheader,nounits"],
                           capture_output=True, text=True, timeout=5).stdout.strip().split(",")
        row.update(card_w=float(g[0]), card_mib=float(g[1]), card_util=float(g[2]), card_temp=float(g[3]))
    except Exception:
        pass
    m = {}
    for line in open("/proc/meminfo"):
        k, v = line.split(":")
        m[k] = int(v.split()[0])
    row["mem_used_kb"] = m["MemTotal"] - m["MemAvailable"]
    for line in open("/proc/diskstats"):
        p = line.split()
        if p[2] == DISK:
            row["disk_read_bytes"] = int(p[5]) * 512
    v = list(map(int, open("/proc/stat").readline().split()[1:]))
    row["cpu_total"], row["cpu_idle"] = sum(v), v[3] + v[4]
    try:
        pid = subprocess.run(["pgrep", "-x", "deepseek_v41"], capture_output=True, text=True).stdout.split()[0]
        for line in open(f"/proc/{pid}/status"):
            if line.startswith("VmRSS"):
                row["engine_rss_kb"] = int(line.split()[1])
    except Exception:
        pass
    return row


def sampler():
    nxt = time.time()
    with open(f"{OUT}/samples.csv", "w") as f:
        f.write(",".join(COLS) + "\n")
        while not STOP.is_set():
            r = sample()
            SAMPLES.append(r)
            f.write(",".join(str(r.get(c, "")) for c in COLS) + "\n")
            f.flush()
            nxt += 1.0
            time.sleep(max(0.0, nxt - time.time()))


def joules(s, key):
    """Energy between the first and last sample, from a counter that wraps at RAPL_MAX."""
    total = 0
    for a, b in zip(s, s[1:]):
        if key in a and key in b:
            d = b[key] - a[key]
            total += d if d >= 0 else d + RAPL_MAX
    return total / 1e6


def over(t0, t1):
    s = [r for r in SAMPLES if t0 <= r["t"] <= t1]
    if len(s) < 2:
        return {"samples": len(s)}
    a, b = s[0], s[-1]
    dt = b["t"] - a["t"]
    w = [r["card_w"] for r in s if "card_w" in r]
    out = {"samples": len(s), "card_w_avg": round(sum(w) / len(w), 1), "card_w_max": max(w),
           "card_mib_max": max(r["card_mib"] for r in s if "card_mib" in r),
           "card_util_avg": round(sum(r["card_util"] for r in s if "card_util" in r) / len(w), 1),
           "mem_used_gib_max": round(max(r["mem_used_kb"] for r in s) / 1048576, 2),
           "cpu_w_avg": round(joules(s, "cpu_uj") / dt, 1), "ram_w_avg": round(joules(s, "ram_uj") / dt, 1)}
    rss = [r["engine_rss_kb"] for r in s if "engine_rss_kb" in r]
    if rss:
        out["engine_rss_gib_max"] = round(max(rss) / 1048576, 2)
    out["disk_read_gb"] = round((b["disk_read_bytes"] - a["disk_read_bytes"]) / 1e9, 2)
    out["disk_read_mb_s"] = round((b["disk_read_bytes"] - a["disk_read_bytes"]) / 1e6 / dt, 1)
    tot, idle = b["cpu_total"] - a["cpu_total"], b["cpu_idle"] - a["cpu_idle"]
    out["cpu_busy_pct"] = round(100 * (tot - idle) / tot, 1) if tot else None
    return out


def get(path, timeout=5):
    with urllib.request.urlopen(BASE + path, timeout=timeout) as r:
        return json.loads(r.read())


def ask(model_id, prompt, max_tokens):
    body = {"model": model_id, "messages": [{"role": "user", "content": prompt}], "max_tokens": max_tokens, "temperature": 0,
            "stream": True, "stream_options": {"include_usage": True}}
    req = urllib.request.Request(BASE + "/v1/chat/completions", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    r = {"t_start": time.time(), "t_first": None, "t_last": None, "text": "", "usage": None, "finish": None}
    with urllib.request.urlopen(req, timeout=3600) as resp:
        for raw in resp:
            line = raw.decode("utf-8", "replace").strip()
            if not line.startswith("data:"):
                continue
            d = line[5:].strip()
            if d == "[DONE]":
                break
            j = json.loads(d)
            if j.get("usage"):
                r["usage"] = j["usage"]
            for c in j.get("choices", []):
                s = (c.get("delta") or {}).get("content")
                if s:
                    now = time.time()
                    r["t_first"] = r["t_first"] or now
                    r["t_last"] = now
                    r["text"] += s
                if c.get("finish_reason"):
                    r["finish"] = c["finish_reason"]
    r["t_end"] = time.time()
    return r


def one_setting(name, what, extra, card, res):
    env = dict(os.environ, V41_STATS="1")
    if card:
        env["COLI_VULKAN"] = "1"
    for k, v in extra.items():
        env[k] = v
    hist = f"{OUT}/history-{name}"
    if extra.get("COLI_USAGE") == "history":
        shutil.copy(HISTORY, hist)  # a copy, so the earlier run's file stays as it was
    env["COLI_USAGE"] = hist
    cmd = ["flock", f"{HOME}/gpu.lock", "python3", "coli", "serve", "--model", MODEL, "--auto-tier", "--host", "127.0.0.1", "--port", str(PORT)]
    shown = {k: v for k, v in extra.items() if k != "COLI_USAGE"}
    rec = {"setting": name, "what": what, "card": card, "environment": shown, "answers": []}
    res["settings"].append(rec)
    say("==", name, "|", what)
    t_launch = time.time()
    srv = subprocess.Popen(cmd, cwd=COLI, env=env, stdout=open(f"{OUT}/serve-{name}.log", "w"), stderr=subprocess.STDOUT, start_new_session=True)
    try:
        model_id = None
        while time.time() - t_launch < 900:
            if srv.poll() is not None:
                raise RuntimeError(f"the server stopped by itself, exit {srv.returncode}")
            try:
                model_id = get("/v1/models")["data"][0]["id"]
                break
            except Exception:
                time.sleep(0.5)
        if not model_id:
            raise RuntimeError("the server was not ready after 15 minutes")
        t_ready = time.time()
        rec["load"] = {"seconds_to_ready": round(t_ready - t_launch, 1), **over(t_launch, t_ready)}
        say("   ready after", rec["load"]["seconds_to_ready"], "s")
        t = time.time(); time.sleep(10)
        rec["loaded_at_rest"] = over(t, time.time())
        for kind, max_tokens, prompt in PROMPTS:
            r = ask(model_id, prompt, max_tokens)
            text = r.pop("text")
            open(f"{OUT}/answers/{name}-{kind}.txt", "w").write(text + "\n")
            n = (r["usage"] or {}).get("completion_tokens")
            a = {"kind": kind, "prompt": prompt, "max_tokens": max_tokens, "finish": r["finish"], "usage": r["usage"], "tokens": n, "words": len(text.split()),
                 "seconds_to_first_text": round(r["t_first"] - r["t_start"], 2), "seconds_writing": round(r["t_last"] - r["t_first"], 2),
                 "seconds_in_all": round(r["t_end"] - r["t_start"], 2),
                 "tokens_a_second_writing": round((n - 1) / (r["t_last"] - r["t_first"]), 3), "tokens_a_second_in_all": round(n / (r["t_end"] - r["t_start"]), 3),
                 "t_start": r["t_start"], "t_end": r["t_end"]}
            time.sleep(1.2)
            a.update(over(r["t_start"], r["t_end"]))
            watts = a["card_w_avg"] + a["cpu_w_avg"] + a["ram_w_avg"]
            a["wh_per_1000_tokens_card_cpu_ram"] = round(watts * a["seconds_in_all"] / 3600 / n * 1000, 2)
            a["disk_mb_per_token"] = round(a["disk_read_gb"] * 1000 / n)
            rec["answers"].append(a)
            json.dump(res, open(f"{OUT}/results.json", "w"), indent=1)
            say("   ", kind, n, "tokens |", a["seconds_to_first_text"], "s to first text |", a["tokens_a_second_writing"], "a second | card", a["card_w_avg"],
                "W cpu", a["cpu_w_avg"], "W ram", a["ram_w_avg"], "W |", a["disk_read_mb_s"], "MB/s disk,", a["disk_mb_per_token"], "MB a token | cpu busy", a["cpu_busy_pct"], "%")
            time.sleep(4)
    except Exception:
        rec["failed"] = traceback.format_exc()
        say("   FAILED", rec["failed"].strip().splitlines()[-1])
    finally:
        subprocess.run(["python3", "coli", "stop", "--port", str(PORT)], cwd=COLI, capture_output=True, timeout=120)
        try:
            srv.wait(60)
        except Exception:
            srv.kill()
        json.dump(res, open(f"{OUT}/results.json", "w"), indent=1)
        time.sleep(8)  # let the memory come back before the next start


def main():
    res = {"model": MODEL, "coli": COLI, "started": time.strftime("%Y-%m-%d %H:%M:%S"), "settings": []}
    threading.Thread(target=sampler, daemon=True).start()
    say("sampling the box at rest for 15 s")
    t = time.time(); time.sleep(15)
    res["at_rest"] = over(t, time.time())
    say("at rest:", res["at_rest"])
    for name, what, extra, card in SETTINGS:
        if extra.get("COLI_USAGE") == "history" and not HISTORY:
            say("== skipping", name, ": no history file given")
            continue
        one_setting(name, what, extra, card, res)
    STOP.set()
    time.sleep(1.5)
    res["finished"] = time.strftime("%Y-%m-%d %H:%M:%S")
    json.dump(res, open(f"{OUT}/results.json", "w"), indent=1)
    say("done")


if __name__ == "__main__":
    try:
        main()
        open(f"{OUT}/DONE", "w").write("ok\n")
    except Exception:
        open(f"{OUT}/FAILED", "w").write(traceback.format_exc())
        STOP.set()
        raise
