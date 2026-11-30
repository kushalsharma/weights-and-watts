#!/usr/bin/env python3
"""Both hosts in one request to Gemini 3.8 Flash TTS through Mume, the way episode 2's two Gemini takes were made.
Standard library only.

  python3 gemini_tts.py SCRIPT OUT [--dry-run]

SCRIPT     lines "Host A: words" or "Host B: words"; headings and blank lines are left out. Host A is read by Sulafat,
           Host B by Zubenelgenubi. Words in capitals are stress marks: they are sent as they are, and when the script
           has any, the direction gets one more sentence saying so.
OUT        where to write, without an ending: OUT.sent.json (the request as sent) and, unless --dry-run, OUT.wav and
           OUT.json (the request's seconds, the sound's length, and the account credit before and after).
--dry-run  write the request only; nothing is sent.

The key is read from MUME_API_KEY and goes in the Authorization header only. MUME_API_BASE changes the gateway's
address (default https://mume.ai/api/v1). The answer is 16-bit PCM, 24,000 samples a second, one channel; it is
written as a WAV file.
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import wave

MODEL = "google/gemini-3.8-flash-tts"
VOICE = {"A": "Sulafat", "B": "Zubenelgenubi"}
DIRECTION = ("Speak with a natural General American English accent, relaxed and conversational, like two podcast hosts "
             "talking to each other. Natural pace.")
CAPITALS_NOTE = "Words in capitals are stressed: lean on them lightly and briefly, never shout."
CAPITALS = re.compile(r"\b[A-Z][A-Z-]+(?: [A-Z][A-Z-]+)*\b", re.ASCII)


def script_lines(script):
    out = []
    for raw in script.split("\n"):
        m = re.match(r"^(?:Host\s+)?([AB]):\s*(.+)$", raw.strip())
        if m:
            out.append((m.group(1), m.group(2).strip()))
    return out


def body_for(script):
    lines = script_lines(script)
    if not lines:
        raise SystemExit("The script has no lines that start with Host A: or Host B:.")
    capitals = CAPITALS.search("\n".join(t for _, t in lines)) is not None
    return {"model": MODEL, "input": [{"text": t, "voice": VOICE[who]} for who, t in lines],
            "instructions": f"{DIRECTION} {CAPITALS_NOTE}" if capitals else DIRECTION,
            "response_format": "pcm", "store": False}


def credit(base, key):
    try:
        r = urllib.request.Request(base + "/credits", headers={"Authorization": f"Bearer {key}"})
        with urllib.request.urlopen(r, timeout=15) as resp:
            return float(json.loads(resp.read()).get("balance"))
    except Exception:
        return None


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("script")
    ap.add_argument("out")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    body = body_for(open(a.script, encoding="utf-8").read())
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out + ".sent.json", "w", encoding="utf-8") as f:
        f.write(json.dumps(body, ensure_ascii=False, indent=1) + "\n")
    if a.dry_run:
        print(f"{a.out}.sent.json: {len(body['input'])} lines, nothing sent", file=sys.stderr)
        return
    key = os.environ.get("MUME_API_KEY", "")
    if not key:
        raise SystemExit("Set MUME_API_KEY to your Mume key first.")
    base = os.environ.get("MUME_API_BASE", "https://mume.ai/api/v1").rstrip("/")
    before = credit(base, key)
    r = urllib.request.Request(base + "/audio/speech", data=json.dumps(body).encode(),
                               headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    t0 = time.time()
    try:
        with urllib.request.urlopen(r, timeout=600) as resp:
            pcm = resp.read()
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Mume answered {e.code}: {e.read()[:400].decode('utf-8', 'replace')}")
    seconds = time.time() - t0
    after = credit(base, key)
    with wave.open(a.out + ".wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(pcm)
    stats = {"made_in_seconds": round(seconds, 1), "audio_seconds": round(len(pcm) / 2 / 24000, 1), "lines": len(body["input"]),
             "credit_before": before, "credit_after": after,
             "credit_down_so_far": round(before - after, 4) if before is not None and after is not None else None,
             "estimate_usd": round(len(pcm) / 2 / 24000 * 25 * 9e-6, 4)}
    with open(a.out + ".json", "w") as f:
        json.dump(stats, f, indent=1)
    print(json.dumps(stats, indent=1))


if __name__ == "__main__":
    main()
