"""Video/picture/text/speed checks against a Strata server.  stdlib only.
usage: python3 -I vtest.py <base_url> <label> <suite> [clips_dir]
suites: before (live server), pr (PR server), after (restored live server), speed
Writes <label>.jsonl beside this script and prints a summary line per check."""
import base64, json, os, sys, time, urllib.error, urllib.request

BASE = sys.argv[1].rstrip("/")
LABEL = sys.argv[2]
SUITE = sys.argv[3]
CLIPS = sys.argv[4] if len(sys.argv) > 4 else os.path.expanduser("~/strata-video/clips")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), f"{LABEL}.jsonl")
DEADLINE = float(os.environ.get("VTEST_DEADLINE", "0") or 0)    # epoch seconds: skip remaining checks after this
NOTHINK = {"chat_template_kwargs": {"enable_thinking": False}}

SPEED_PROMPTS = [
    "Write a Python function that parses a CSV file of transactions (date, amount, category) and returns monthly totals per category. Include docstrings and type hints.",
    "Explain how a refrigerator works to a curious 12-year-old, in about 300 words.",
    "Solve step by step: a train leaves at 9:40 going 72 km/h; another leaves the same station at 10:05 going 90 km/h on the same track. When and where does the second catch the first?",
]


def log(rec):
    with open(OUT, "a") as f:
        f.write(json.dumps(rec) + "\n")


def post(path, body, timeout=300):
    req = urllib.request.Request(BASE + path, json.dumps(body).encode(), {"Content-Type": "application/json"})
    t = time.time()
    try:
        r = json.load(urllib.request.urlopen(req, timeout=timeout))
        return r, time.time() - t, None
    except urllib.error.HTTPError as e:
        return None, time.time() - t, f"HTTP {e.code}: {e.read().decode(errors='replace')[:500]}"
    except Exception as e:  # noqa: BLE001
        return None, time.time() - t, f"ERROR {e!r}"


def get(path):
    try:
        return json.load(urllib.request.urlopen(BASE + path, timeout=30)), None
    except Exception as e:  # noqa: BLE001
        return None, repr(e)


def b64(path, mime):
    return f"data:{mime};base64," + base64.b64encode(open(path, "rb").read()).decode()


def chat(name, content, max_tokens=400, extra=None, note=""):
    if DEADLINE and time.time() > DEADLINE:
        print(f"[{LABEL}] {name}: SKIPPED (time budget)", flush=True)
        log({"name": name, "skipped": True})
        return None
    body = {"model": "strata", "messages": [{"role": "user", "content": content}], "max_tokens": max_tokens, "temperature": 0}
    body.update(extra or {})
    r, dt, err = post("/v1/chat/completions", body)
    rec = {"name": name, "note": note, "seconds": round(dt, 2), "error": err}
    if r:
        m = r["choices"][0]["message"]
        u = r.get("usage") or {}
        rec.update(content=m.get("content"), reasoning_chars=len(m.get("reasoning_content") or m.get("reasoning") or ""),
                   finish=r["choices"][0].get("finish_reason"), prompt_tokens=u.get("prompt_tokens"),
                   completion_tokens=u.get("completion_tokens"), usage=u)
        print(f"[{LABEL}] {name}: prompt={u.get('prompt_tokens')} completion={u.get('completion_tokens')} {dt:.1f}s "
              f"finish={rec['finish']} | {(m.get('content') or '').strip()[:600]!r}", flush=True)
    else:
        print(f"[{LABEL}] {name}: {err} ({dt:.1f}s)", flush=True)
    log(rec)
    return rec


def health():
    h, e1 = get("/health")
    m, e2 = get("/v1/models")
    mods = None
    if m:
        try:
            mods = m["data"][0]["architecture"]["input_modalities"]
        except Exception:  # noqa: BLE001
            pass
    print(f"[{LABEL}] /health: {json.dumps(h) if h else e1}", flush=True)
    print(f"[{LABEL}] /v1/models input_modalities: {mods}", flush=True)
    log({"name": "health", "health": h, "models": m, "error": e1 or e2})


def speed():
    rates = []
    for i, p in enumerate(SPEED_PROMPTS):
        if DEADLINE and time.time() > DEADLINE:
            print(f"[{LABEL}] speed {i + 1}: SKIPPED (time budget)", flush=True)
            continue
        body ={"model": "strata", "messages": [{"role": "user", "content": p}], "max_tokens": 700, "temperature": 0}
        r, dt, err = post("/v1/chat/completions", body)
        if not r:
            print(f"[{LABEL}] speed {i + 1}: {err}", flush=True)
            log({"name": f"speed{i + 1}", "error": err})
            continue
        n = r["usage"]["completion_tokens"]
        rates.append(n / dt)
        print(f"[{LABEL}] speed {i + 1}: {n} tokens in {dt:.1f} s = {n / dt:.1f} tok/s (prompt {r['usage']['prompt_tokens']})", flush=True)
        log({"name": f"speed{i + 1}", "completion_tokens": n, "seconds": dt, "tok_s": n / dt, "usage": r["usage"]})
    if rates:
        print(f"[{LABEL}] speed average {sum(rates) / len(rates):.1f} tok/s", flush=True)
        log({"name": "speed_avg", "tok_s": sum(rates) / len(rates)})


C = lambda f: os.path.join(CLIPS, f)
Q_RB = "What colors appear in this video, in what order, and at about what second does the color change? Answer in one sentence."
Q_DG = "This video shows one large number at a time. List the numbers in the order they appear, each with the second at which it appears."
Q_RL = "Describe what happens in this video in chronological order, with approximate timestamps in seconds."
Q_RL2 = "What is the man doing at the start of this video and what is he doing at the very end? How does his appearance change, and at about what second does that change become clearly visible?"
Q_PIC = "This image is divided into four quadrants. Name the color of each quadrant: top-left, top-right, bottom-left, bottom-right."
VID = lambda src, **o: {"type": "video_url", "video_url": dict({"url": src}, **o)}
TXT = lambda t: {"type": "text", "text": t}

if SUITE == "speed":
    speed()
elif SUITE in ("before", "after"):
    health()
    chat("text_capital", [TXT("What is the capital of Australia? Answer with one word.")], 50, NOTHINK)
    chat("picture_quadrants", [TXT(Q_PIC), {"type": "image_url", "image_url": {"url": C("quadrants.png")}}], 200, NOTHINK)
    if SUITE == "before":
        chat("video_redblue_path", [TXT(Q_RB), VID(C("redblue.mp4"))], 200, NOTHINK, "installed server: issue #9027 silent drop expected")
        chat("text_only_redblue_question", [TXT(Q_RB)], 200, NOTHINK, "control: the same question with no video")
    speed()
elif SUITE == "pr":
    health()
    chat("video_redblue_path", [TXT(Q_RB), VID(C("redblue.mp4"))], 200, NOTHINK)
    chat("video_redblue_data_url", [TXT(Q_RB), VID(b64(C("redblue.mp4"), "video/mp4"))], 200, NOTHINK, "same clip as a data: URL")
    chat("text_only_redblue_question", [TXT(Q_RB)], 200, NOTHINK, "control: the same question with no video")
    chat("video_digits_path", [TXT(Q_DG), VID(C("digits.mp4"))], 300, NOTHINK)
    chat("text_only_digits_question", [TXT(Q_DG)], 50, NOTHINK, "control")
    chat("video_real15_describe", [TXT(Q_RL), VID(C("real15.mp4"))], 700, NOTHINK)
    chat("video_real15_thinking", [TXT(Q_RL2), VID(C("real15.mp4"))], 4000, None, "server default: thinking on, effort high")
    chat("picture_quadrants", [TXT(Q_PIC), {"type": "image_url", "image_url": {"url": C("quadrants.png")}}], 200, NOTHINK)
    chat("picture_quadrants_data_url", [TXT(Q_PIC), {"type": "image_url", "image_url": {"url": b64(C("quadrants.png"), "image/png")}}], 200, NOTHINK)
    chat("text_capital", [TXT("What is the capital of Australia? Answer with one word.")], 50, NOTHINK)
    chat("text_thinking_math", [TXT("What is 17 * 23? Give just the number.")], 1500, None, "thinking on")
    # Anthropic shape: a base64 video block
    if not (DEADLINE and time.time() > DEADLINE):
        body = {"model": "strata", "max_tokens": 200, "temperature": 0, "thinking": {"type": "disabled"},
                "messages": [{"role": "user", "content": [
                    {"type": "video", "source": {"type": "base64", "media_type": "video/mp4",
                                                 "data": base64.b64encode(open(C("digits.mp4"), "rb").read()).decode()}},
                    {"type": "text", "text": "List the numbers shown in this video, in order. One line."}]}]}
        r, dt, err = post("/v1/messages", body)
        txt = "".join(b.get("text", "") for b in (r or {}).get("content", []) if b.get("type") == "text") if r else None
        print(f"[{LABEL}] anthropic_video_digits: {err or ''} usage={(r or {}).get('usage')} {dt:.1f}s | {txt!r}", flush=True)
        log({"name": "anthropic_video_digits", "error": err, "content": txt, "usage": (r or {}).get("usage"), "seconds": dt})
    speed()
