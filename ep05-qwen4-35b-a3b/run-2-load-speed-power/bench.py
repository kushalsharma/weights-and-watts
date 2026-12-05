#!/usr/bin/env python3
"""Qwen4-35B-A3B on the 3060 box: load, speed, memory and power under one llama-server setting.

  python3 bench.py <setting name> <folder for the records>

Starts llama-server with the named setting (SETTINGS below), waits until it answers, samples the box at rest, then
asks episode 4's prompts in three passes (1: cold, 2: the same again, 3: new prompts of the same kinds), thinking off,
temperature 0, streamed. Samples the card, memory, disk and processor once a second throughout, then stops the server.

Written to the folder: serve.log, samples.csv (one row a second), results.json (every answer's times, counts, llama.cpp's
own timings, and the samples' averages while it was written), answers/ (the text).
Standard library only. Power: the card's from nvidia-smi, the processor package's from its RAPL energy counter. Neither is at the wall."""
import json, os, subprocess, sys, threading, time, traceback, urllib.error, urllib.request

HOME = os.path.expanduser("~")
LLAMA = f"{HOME}/llama-b12977"
SERVER = f"{LLAMA}/llama-b12977/llama-server"
LIBS = f"{LLAMA}/cudart-llama-b12977-bin-ubuntu-cuda-12.8-x64:{LLAMA}/llama-b12977"
M = "/mnt/scratch/local-models/qwen4-35b-a3b"
MODEL = f"{M}/Qwen4-35B-A3B-UD-Q4_K_XL-00001-of-00002.gguf"
DISK = "nvme0n1"  # the scratch disk the model's files are on
PORT = 8001
RAPL = "/sys/class/powercap/intel-rapl:0"  # the processor package's energy counter, in microjoules
RAPL_WRAP = int(open(RAPL + "/max_energy_range_uj").read()) if os.path.exists(RAPL + "/max_energy_range_uj") else 0
BASE = f"http://127.0.0.1:{PORT}"

# Unsloth's own command for this quant (their Qwen4 guide, 4 Dec 2026), plus a fixed 32K context as in episode 4.
# Their command alone does not fit a 12 GB card ("unable to allocate CUDA0 buffer"), so every setting keeps the
# experts in system memory with --cpu-moe; "gpu-experts" moves the experts of the first 10 layers back onto the card.
UNSLOTH = ["--load-mode", "mmap", "--lazy-mode", "on", "-ot", "per_layer_token_embd=CPU"]
SETTINGS = {
    "unsloth": UNSLOTH + ["--cpu-moe"],
    "unsloth-mtp": UNSLOTH + ["--cpu-moe", "--spec-type", "draft-mtp", "--spec-draft-n-max", "2"],
    "engram-in-ram": ["--load-mode", "mmap", "--lazy-mode", "off", "-ot", "per_layer_token_embd=CPU", "--cpu-moe"],
    "gpu-experts": UNSLOTH + ["--n-cpu-moe", "30"],
}
COMMON = ["-m", MODEL, "-c", "32768", "--jinja", "--reasoning-format", "deepseek", "--host", "127.0.0.1", "--port", str(PORT),
          "--metrics", "--no-webui"]

SET_1 = [
    ("short", 120, "What is the capital of Australia, and why is it not Sydney? Answer in two sentences."),
    ("story", 700, "Write a story of about 400 words about a lighthouse keeper who finds a message in a bottle."),
    ("code", 700, "Write a Python function that reads a CSV file with the columns date and amount, and returns the total "
                  "amount for each month. Include a short example of how to call it."),
]
SET_2 = [
    ("short", 120, "What is the boiling point of water at the top of Mount Everest, and why is it lower than at sea level? "
                   "Answer in two sentences."),
    ("story", 700, "Write a story of about 400 words about a night-shift baker who discovers the town's clock has stopped."),
    ("code", 700, "Write a JavaScript function that takes an array of objects with the fields name and score, and returns "
                  "the three highest scorers sorted from highest to lowest. Include a short example of how to call it."),
]
PASSES = [("1-cold", SET_1), ("2-same-again", SET_1), ("3-new-prompts", SET_2)]

NAME, OUT = sys.argv[1], os.path.abspath(sys.argv[2])
os.makedirs(f"{OUT}/answers", exist_ok=True)


def say(*a):
    line = time.strftime("%H:%M:%S ") + " ".join(str(x) for x in a)
    print(line, flush=True)
    with open(f"{OUT}/progress.log", "a") as f:
        f.write(line + "\n")


# ---- the sampler: one row a second ----
SAMPLES = []
STOP = threading.Event()
COLS = ["t", "card_w", "card_mib", "card_util", "card_temp", "mem_used_kb", "disk_read_bytes", "cpu_total", "cpu_idle", "engine_rss_kb", "cpu_uj"]
SRV_PID = [None]


def sample():
    row = {"t": time.time()}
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
        row["cpu_uj"] = int(open(RAPL + "/energy_uj").read())
    except Exception:
        pass
    try:
        for line in open(f"/proc/{SRV_PID[0]}/status"):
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


def over(t0, t1):
    s = [r for r in SAMPLES if t0 <= r["t"] <= t1]
    if len(s) < 2:
        return {"samples": len(s)}
    w = [r["card_w"] for r in s if "card_w" in r]
    out = {"samples": len(s), "card_w_avg": round(sum(w) / len(w), 1), "card_w_max": max(w),
           "card_mib_max": max(r["card_mib"] for r in s if "card_mib" in r),
           "card_util_avg": round(sum(r["card_util"] for r in s if "card_util" in r) / len(w), 1),
           "mem_used_gib_max": round(max(r["mem_used_kb"] for r in s) / 1048576, 2)}
    rss = [r["engine_rss_kb"] for r in s if "engine_rss_kb" in r]
    if rss:
        out["engine_rss_gib_max"] = round(max(rss) / 1048576, 2)
    a, b = s[0], s[-1]
    dt = b["t"] - a["t"]
    out["disk_read_gb"] = round((b["disk_read_bytes"] - a["disk_read_bytes"]) / 1e9, 2)
    out["disk_read_mb_s"] = round((b["disk_read_bytes"] - a["disk_read_bytes"]) / 1e6 / dt, 1)
    tot, idle = b["cpu_total"] - a["cpu_total"], b["cpu_idle"] - a["cpu_idle"]
    out["cpu_busy_pct"] = round(100 * (tot - idle) / tot, 1) if tot else None
    if "cpu_uj" in a and "cpu_uj" in b and dt > 0:
        d = b["cpu_uj"] - a["cpu_uj"]
        if d < 0:
            d += RAPL_WRAP
        out["cpu_w_avg"] = round(d / 1e6 / dt, 1)
    return out


def get(path, timeout=5):
    with urllib.request.urlopen(BASE + path, timeout=timeout) as r:
        return json.loads(r.read())


def ask(prompt, max_tokens):
    body = {"messages": [{"role": "user", "content": prompt}], "max_tokens": max_tokens, "temperature": 0, "stream": True,
            "stream_options": {"include_usage": True}, "chat_template_kwargs": {"enable_thinking": False}, "timings_per_token": False}
    req = urllib.request.Request(BASE + "/v1/chat/completions", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    r = {"t_start": time.time(), "t_first": None, "t_last": None, "pieces": 0, "text": "", "thinking": "", "usage": None, "timings": None, "finish": None}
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
            if j.get("timings"):
                r["timings"] = j["timings"]
            for c in j.get("choices", []):
                delta = c.get("delta") or {}
                s, th = delta.get("content"), delta.get("reasoning_content")
                if s or th:
                    now = time.time()
                    r["t_first"] = r["t_first"] or now
                    r["t_last"] = now
                    r["pieces"] += 1
                if s:
                    r["text"] += s
                if th:
                    r["thinking"] += th
                if c.get("finish_reason"):
                    r["finish"] = c["finish_reason"]
    r["t_end"] = time.time()
    return r


def main():
    res = {"setting": NAME, "model": MODEL, "started": time.strftime("%Y-%m-%d %H:%M:%S"), "answers": []}
    threading.Thread(target=sampler, daemon=True).start()
    say("sampling the box at rest for 15 s")
    t = time.time(); time.sleep(15)
    res["at_rest"] = over(t, time.time())

    cmd = ["flock", f"{HOME}/gpu.lock", SERVER] + COMMON + SETTINGS[NAME]
    res["command"] = " ".join(cmd)
    env = dict(os.environ, LD_LIBRARY_PATH=LIBS)
    say("starting:", res["command"])
    t_launch = time.time()
    srv = subprocess.Popen(cmd, env=env, stdout=open(f"{OUT}/serve.log", "w"), stderr=subprocess.STDOUT, start_new_session=True)
    try:
        ready = False
        while time.time() - t_launch < 1200:
            if srv.poll() is not None:
                raise RuntimeError(f"the server stopped by itself, exit {srv.returncode}")
            try:
                if get("/health").get("status") == "ok":
                    ready = True
                    break
            except Exception:
                pass
            time.sleep(0.5)
        if not ready:
            raise RuntimeError("the server was not ready after 20 minutes")
        t_ready = time.time()
        pid = subprocess.run(["pgrep", "-f", f"^{SERVER} "], capture_output=True, text=True).stdout.split()
        SRV_PID[0] = pid[0] if pid else None
        res["load"] = {"seconds_to_ready": round(t_ready - t_launch, 1), **over(t_launch, t_ready)}
        res["props"] = get("/props")
        say("ready after", res["load"]["seconds_to_ready"], "s")

        say("sampling the loaded server at rest for 20 s")
        t = time.time(); time.sleep(20)
        res["loaded_at_rest"] = over(t, time.time())

        for pname, prompts in PASSES:
            for kind, max_tokens, prompt in prompts:
                say("pass", pname, kind, "...")
                r = ask(prompt, max_tokens)
                text, think = r.pop("text"), r.pop("thinking")
                open(f"{OUT}/answers/{pname}-{kind}.txt", "w").write((f"[thinking]\n{think}\n[answer]\n" if think else "") + text + "\n")
                n = (r["usage"] or {}).get("completion_tokens") or r["pieces"]
                tm = r["timings"] or {}
                a = {"pass": pname, "kind": kind, "prompt": prompt, "max_tokens": max_tokens, "finish": r["finish"], "usage": r["usage"],
                     "timings": tm, "tokens": n, "thinking_chars": len(think), "words": len(text.split()),
                     "seconds_to_first_text": round(r["t_first"] - r["t_start"], 2),
                     "seconds_writing": round(r["t_last"] - r["t_first"], 2),
                     "seconds_in_all": round(r["t_end"] - r["t_start"], 2),
                     "tokens_a_second_writing": round((n - 1) / max(0.001, r["t_last"] - r["t_first"]), 2),
                     "llama_decode_tps": round(tm["predicted_per_second"], 2) if "predicted_per_second" in tm else None,
                     "llama_prefill_tps": round(tm["prompt_per_second"], 2) if "prompt_per_second" in tm else None,
                     "t_start": r["t_start"], "t_end": r["t_end"]}
                time.sleep(1.2)
                a.update(over(r["t_start"], r["t_end"]))
                if "card_w_avg" in a:
                    wh = a["card_w_avg"] * a["seconds_in_all"] / 3600
                    a["card_wh"] = round(wh, 3)
                    a["card_wh_per_1000_tokens"] = round(wh / n * 1000, 2)
                    if "cpu_w_avg" in a:
                        wh2 = (a["card_w_avg"] + a["cpu_w_avg"]) * a["seconds_in_all"] / 3600
                        a["card_cpu_wh_per_1000_tokens"] = round(wh2 / n * 1000, 2)
                res["answers"].append(a)
                json.dump(res, open(f"{OUT}/results.json", "w"), indent=1)
                say("   ", n, "tokens |", a["seconds_to_first_text"], "s to first text |", a["tokens_a_second_writing"], "t/s writing | llama",
                    a["llama_decode_tps"], "t/s |", a.get("card_w_avg"), "W card |", a.get("cpu_w_avg"), "W cpu |", a.get("card_mib_max"), "MiB card | cpu", a.get("cpu_busy_pct"), "%")
                time.sleep(5)
    finally:
        say("stopping the server")
        try:
            os.killpg(srv.pid, 15)
            srv.wait(60)
        except Exception:
            try:
                os.killpg(srv.pid, 9)
            except Exception:
                pass
        time.sleep(3)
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
        say("FAILED", traceback.format_exc())
        STOP.set()
        raise
