"""A two-voice read of a script. usage: python podcast.py script.txt out_dir
Lines are "A: words" or "B: words"; lines starting with # are skipped. Each sentence is read on its own."""
import json, os, re, sys, time
import numpy as np, ptts, soundfile as sf
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
VOICE = {"A": "Harper", "B": "Miles"}
tts = ptts.TTS(lang="en")
SR = tts.sample_rate
turns = []
for line in open(src):
    line = line.strip()
    m = re.match(r"^([AB]):\s*(.+)$", line)
    if m: turns.append((m.group(1), m.group(2)))
parts, rows, at, t0 = [], [], 0, time.time()
def silence(sec):
    global at
    n = int(sec * SR); parts.append(np.zeros(n, dtype=np.float32)); at += n
for k, (who, text) in enumerate(turns):
    sents = [s.strip() for s in re.findall(r"[^.?!]+[.?!]+", text) if s.strip()] or [text]
    for i, s in enumerate(sents):
        wav = np.asarray(tts.synth(s, voice=VOICE[who]), dtype=np.float32).reshape(-1)
        rows.append({"turn": k, "who": who, "voice": VOICE[who], "text": s, "start": round(at / SR, 3), "end": round((at + len(wav)) / SR, 3)})
        parts.append(wav); at += len(wav)
        if i < len(sents) - 1: silence(0.28)
    nxt = turns[k + 1][1] if k + 1 < len(turns) else ""
    silence(0.22 if len(nxt.split()) <= 4 or len(text.split()) <= 4 else 0.42)
    if k % 10 == 0: print(f"turn {k}/{len(turns)}  {at/SR:.0f}s of sound  {time.time()-t0:.0f}s spent", flush=True)
sf.write(f"{out}/podcast.wav", np.concatenate(parts), SR)
json.dump({"voices": VOICE, "seconds": round(at / SR, 1), "rows": rows}, open(f"{out}/lines.json", "w"), indent=1)
print(f"done: {at/SR/60:.1f} min of sound in {time.time()-t0:.0f}s")
