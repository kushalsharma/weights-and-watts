#!/usr/bin/env python3
"""Runs 2 to 4 of Weights & Watts episode 4, on the 3060 box: start Colibri's server with the 233 GB model from a
start with no expert history, ask a fixed set of prompts three times over, and sample the card, the memory, the
processor and the disk once a second while it works.

  ~/llm/bin/python bench.py <folder for the records>

Pass 1 is the fixed set right after the start (cold). Pass 2 is the same set again. Pass 3 is a second set of the
same three kinds, which the server has not seen. Every answer is streamed, at temperature 0.

Written to the folder: serve.log (the server's own log), samples.csv (one row a second), results.json (every
answer's times and counts, and the averages of the samples taken while it was written), answers/ (the text).
Needs only Python's standard library, plus `tokenizers` to count an answer's tokens with the model's own tokenizer.
The processor's power is not read: this box only lets root read it. Power here is the card's, from nvidia-smi."""
import json, os, subprocess, sys, threading, time, traceback, urllib.error, urllib.request

HOME = os.path.expanduser("~")
COLI = f"{HOME}/colibri"
MODEL = "/mnt/scratch/local-models/deepseek-v41-huihui/DeepSeek-V4.1-Flash-1017-UD-IQ1_S.colibri"
DISK = "nvme0n1"  # the scratch disk the model's files are on
PORT = 8000
BASE = f"http://127.0.0.1:{PORT}"
OUT = os.path.abspath(sys.argv[1])
os.makedirs(f"{OUT}/answers", exist_ok=True)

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


def say(*a):
    line = time.strftime("%H:%M:%S ") + " ".join(str(x) for x in a)
    print(line, flush=True)
    with open(f"{OUT}/progress.log", "a") as f:
        f.write(line + "\n")


# ---- the sampler: one row a second ----
SAMPLES = []
STOP = threading.Event()
COLS = ["t", "card_w", "card_mib", "card_util", "card_temp", "mem_used_kb", "disk_read_bytes", "cpu_total", "cpu_idle", "engine_rss_kb"]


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
            row["disk_read_bytes"] = int(p[5]) * 512  # the kernel counts sectors of 512 bytes here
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


def over(t0, t1):
    """The samples between two moments, as averages, peaks and totals."""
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
    return out


# ---- the server ----
def get(path, timeout=5):
    with urllib.request.urlopen(BASE + path, timeout=timeout) as r:
        return json.loads(r.read())


def ask(model_id, prompt, max_tokens, with_usage=True):
    body = {"model": model_id, "messages": [{"role": "user", "content": prompt}], "max_tokens": max_tokens, "temperature": 0, "stream": True}
    if with_usage:
        body["stream_options"] = {"include_usage": True}
    req = urllib.request.Request(BASE + "/v1/chat/completions", data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    r = {"t_start": time.time(), "t_first": None, "t_last": None, "pieces": 0, "text": "", "thinking": "", "usage": None, "finish": None}
    try:
        resp = urllib.request.urlopen(req, timeout=3600)
    except urllib.error.HTTPError as e:
        if with_usage and e.code == 400:
            return ask(model_id, prompt, max_tokens, with_usage=False)
        raise
    with resp:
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
                delta = c.get("delta") or {}
                s, th = delta.get("content"), delta.get("reasoning_content") or delta.get("reasoning")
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
    from tokenizers import Tokenizer
    tok = Tokenizer.from_file(f"{MODEL}/tokenizer.json")
    count = lambda text: len(tok.encode(text, add_special_tokens=False).ids)
    res = {"model": MODEL, "disk": DISK, "started": time.strftime("%Y-%m-%d %H:%M:%S"), "answers": []}

    threading.Thread(target=sampler, daemon=True).start()
    say("sampling the box at rest for 15 s")
    t = time.time(); time.sleep(15)
    res["at_rest"] = over(t, time.time())

    env = dict(os.environ, COLI_VULKAN="1", COLI_USAGE=f"{OUT}/expert-history", V41_STATS="1")
    cmd = ["flock", f"{HOME}/gpu.lock", "python3", "coli", "serve", "--model", MODEL, "--auto-tier", "--host", "127.0.0.1", "--port", str(PORT)]
    res["command"] = "COLI_VULKAN=1 COLI_USAGE=<new file> V41_STATS=1 " + " ".join(cmd)
    say("starting the server")
    t_launch = time.time()
    srv = subprocess.Popen(cmd, cwd=COLI, env=env, stdout=open(f"{OUT}/serve.log", "w"), stderr=subprocess.STDOUT, start_new_session=True)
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
        res["load"] = {"seconds_to_ready": round(t_ready - t_launch, 1), **over(t_launch, t_ready)}
        say("ready after", res["load"]["seconds_to_ready"], "s as", model_id)

        say("sampling the loaded server at rest for 20 s")
        t = time.time(); time.sleep(20)
        res["loaded_at_rest"] = over(t, time.time())

        for pname, prompts in PASSES:
            for kind, max_tokens, prompt in prompts:
                say("pass", pname, kind, "...")
                r = ask(model_id, prompt, max_tokens)
                text, think = r.pop("text"), r.pop("thinking")
                open(f"{OUT}/answers/{pname}-{kind}.txt", "w").write((f"[thinking]\n{think}\n[answer]\n" if think else "") + text + "\n")
                n_counted = count(text) + (count(think) if think else 0)
                n = (r["usage"] or {}).get("completion_tokens") or n_counted
                a = {"pass": pname, "kind": kind, "prompt": prompt, "max_tokens": max_tokens, "finish": r["finish"], "usage": r["usage"],
                     "tokens": n, "tokens_counted_from_text": n_counted, "thinking_tokens_counted": count(think) if think else 0,
                     "pieces": r["pieces"], "words": len(text.split()),
                     "seconds_to_first_text": round(r["t_first"] - r["t_start"], 2), "seconds_writing": round(r["t_last"] - r["t_first"], 2),
                     "seconds_in_all": round(r["t_end"] - r["t_start"], 2),
                     "tokens_a_second_writing": round((n - 1) / (r["t_last"] - r["t_first"]), 3),
                     "tokens_a_second_in_all": round(n / (r["t_end"] - r["t_start"]), 3),
                     "t_start": r["t_start"], "t_end": r["t_end"]}
                time.sleep(1.2)  # let the sampler take the last second
                a.update(over(r["t_start"], r["t_end"]))
                if "card_w_avg" in a:
                    wh = a["card_w_avg"] * a["seconds_in_all"] / 3600
                    a["card_wh"] = round(wh, 3)
                    a["card_wh_per_1000_tokens"] = round(wh / n * 1000, 2)
                res["answers"].append(a)
                json.dump(res, open(f"{OUT}/results.json", "w"), indent=1)
                say("   ", n, "tokens |", a["seconds_to_first_text"], "s to first text |", a["tokens_a_second_writing"], "tokens a second writing |",
                    a.get("card_w_avg"), "W |", a.get("disk_read_mb_s"), "MB/s from disk | cpu", a.get("cpu_busy_pct"), "%")
                time.sleep(5)
    finally:
        say("stopping the server")
        subprocess.run(["python3", "coli", "stop", "--port", str(PORT)], cwd=COLI, capture_output=True, timeout=120)
        try:
            srv.wait(60)
        except Exception:
            srv.kill()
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
