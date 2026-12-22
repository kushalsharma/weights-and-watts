"""Synthesises the whole soundtrack from code. Writes build/audio.wav and build/scope.json."""
import json, os, wave
import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, "..", "build")
TL = json.load(open(os.path.join(HERE, "timeline.json")))
SR, DUR, FPS = TL["sr"], TL["duration"], TL["fps"]
N = int(SR * DUR)
T = np.arange(N) / SR
rng = np.random.default_rng(7)

mix = np.zeros((N, 2))    # dry bus (demonstrations live here, untouched)
wet = np.zeros((N, 2))    # reverb send (effects and music only)

# ------------------------------------------------------------------ helpers
def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)

def ramp(t0, t1):
    return smooth((T - t0) / (t1 - t0))

def gate(t0, t1, fin=0.02, fout=0.02):
    return ramp(t0, t0 + fin) * (1 - ramp(t1 - fout, t1))

def bp(x, lo, hi, order=2):
    return signal.sosfiltfilt(signal.butter(order, [lo, hi], "bandpass", fs=SR, output="sos"), x, axis=0)

def lp(x, f, order=2):
    return signal.sosfiltfilt(signal.butter(order, f, "lowpass", fs=SR, output="sos"), x, axis=0)

def hp(x, f, order=2):
    return signal.sosfiltfilt(signal.butter(order, f, "highpass", fs=SR, output="sos"), x, axis=0)

def db(v):
    return 10 ** (v / 20)

def norm(x, rms_db):
    return x * db(rms_db) / np.sqrt(np.mean(x ** 2))

def place(sig, t, gain=1.0, pan=0.0, send=0.25):
    """add a mono or stereo one-shot at time t"""
    i = int(round(t * SR))
    if sig.ndim == 1:
        a = (pan + 1) * np.pi / 4
        sig = np.stack([sig * np.cos(a), sig * np.sin(a)], 1) * np.sqrt(2)
    n = min(len(sig), N - i)
    mix[i:i+n] += sig[:n] * gain
    wet[i:i+n] += sig[:n] * gain * send

def tt(d):
    return np.arange(int(d * SR)) / SR

# ------------------------------------------------------------------ ambiences
def cabin():
    """aircraft cabin: engine drone + low rumble + air rush, decorrelated L/R"""
    ch = []
    for k in range(2):
        w = rng.standard_normal(N)
        brown = signal.lfilter([1], [1, -0.995], w)
        brown = hp(lp(brown, 420), 45)
        rush = bp(rng.standard_normal(N), 300, 2200, 1)
        hiss = bp(rng.standard_normal(N), 3000, 9000, 1)
        lfo = 1 + 0.12 * np.sin(2*np.pi*0.37*T + k)
        eng = sum(a * np.sin(2*np.pi*f*T + p + k*0.6) for f, a, p in
                  [(92, 1.0, 0), (184.6, .75, 1.3), (277, .45, 2.1), (369.7, .25, .4), (461, .12, 1.9)])
        x = norm(brown, -3) * 1.0 + norm(eng, -6) * lfo + norm(rush, -9) + norm(hiss, -22)
        ch.append(x)
    x = np.stack(ch, 1)
    return norm(x, -17)

CAB = cabin()
CAB_LOW = lp(CAB, 900, 4)
CAB_HIGH = CAB - CAB_LOW
# what headphones take away: nearly all of the lows, a good part of the highs (padding + electronics)
CAB_CANCEL = CAB_LOW * 0.985 + CAB_HIGH * 0.90

def cabin_anc(g):
    return CAB - g[:, None] * CAB_CANCEL

# ------------------------------------------------------------------ shot 1: hook
click = TL["hook"]["click"]
g1 = ramp(click + 0.02, click + 0.30)
mix += cabin_anc(g1) * (ramp(0.0, 0.25) * (1 - ramp(click + 1.0, click + 2.6)))[:, None]

# ------------------------------------------------------------------ one-shot designs
def sfx_click():
    t = tt(0.09)
    a = rng.standard_normal(len(t)) * np.exp(-t / 0.0022)
    b = np.sin(2*np.pi*2100*t) * np.exp(-t / 0.008)
    c = np.sin(2*np.pi*190*t) * np.exp(-t / 0.018)
    x = hp(a, 900) * 0.6 + b * 0.5 + c * 0.7
    y = np.zeros(int(0.16*SR)); y[:len(x)] += x; y[int(0.065*SR):int(0.065*SR)+len(x)] += x * 0.55
    return y

def sfx_whoosh(d=0.8, lo=300, hi=3500, rise=True):
    t = tt(d); u = t / d
    w = rng.standard_normal(len(t))
    bands = np.geomspace(lo, hi, 7)
    pos = u if rise else 1 - u
    out = np.zeros(len(t))
    for k, f in enumerate(bands):
        wk = np.exp(-((pos * 6 - k) ** 2) / 1.2)
        out += bp(w, f * 0.75, min(f * 1.3, 20000)) * wk
    return out * np.sin(np.pi * u) ** 1.6

def sfx_tick(f=1500):
    t = tt(0.05)
    return (np.sin(2*np.pi*f*t) + 0.3*np.sin(2*np.pi*f*2.01*t)) * np.exp(-t/0.009) * np.minimum(1, t/0.001)

def bell(f, d=1.6):
    t = tt(d)
    parts = [(1, 1, .55), (2.0, .35, .35), (2.76, .25, .22), (5.4, .12, .10)]
    x = sum(a * np.sin(2*np.pi*f*m*t) * np.exp(-t/dc) for m, a, dc in parts)
    return x * np.minimum(1, t / 0.004)

def thump():
    t = tt(0.55)
    f = 70 + 75 * np.exp(-t/0.05)
    ph = 2*np.pi*np.cumsum(f)/SR
    x = np.sin(ph) * np.exp(-t/0.14) + 0.5*np.sin(2*ph) * np.exp(-t/0.09) + 0.25*np.sin(3*ph)*np.exp(-t/0.06)
    air = bp(rng.standard_normal(len(t)), 250, 1400) * np.exp(-((t-0.06)/0.07)**2)
    return (x + air * 0.5) * np.minimum(1, t / 0.006)

def epiano(f, d=1.2, bright=1.6):
    t = tt(d)
    mod = np.sin(2*np.pi*f*t) * bright * np.exp(-t/0.25)
    x = np.sin(2*np.pi*f*t + mod) + 0.25*np.sin(2*np.pi*2*f*t) * np.exp(-t/0.2)
    env = np.minimum(1, t/0.006) * np.exp(-t/0.55) * np.minimum(1, (d - t)/0.08)
    return x * env

def pad(freqs, d, att=0.6, rel=0.8):
    t = tt(d)
    out = np.zeros((len(t), 2))
    for f in freqs:
        for k, det in enumerate((-0.35, 0.4)):
            ph = 2*np.pi*(f + det)*t + k * 1.7
            out[:, k] += np.sin(ph) + 0.22*np.sin(2*ph) + 0.10*np.sin(3*ph)
    env = smooth(t/att) * smooth((d - t)/rel)
    return out * env[:, None] / len(freqs)

def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)

# switch in the hook
place(sfx_tick(900), TL["hook"]["toggleIn"], 0.05, 0, 0.2)
place(sfx_click(), click - 0.01, 0.22, 0, 0.12)

# title chord + motif
ti = TL["hook"]["title"]
place(pad([midi(n) for n in (48, 55, 64, 71, 74)], 3.0, 0.5, 1.2), ti - 0.1, 0.10, send=0.5)
for k, n in enumerate((72, 76, 79, 86)):
    place(epiano(midi(n), 1.3, 1.1), ti + 0.05 + k*0.17, 0.085, -0.3 + 0.2*k, 0.6)

# ------------------------------------------------------------------ shot 2: air pushed and pulled
s0 = TL["shots"]["sound"][0]
P = TL["sound"]["period"]
place(sfx_whoosh(0.7, 250, 2500), s0 - 0.4, 0.07, 0, 0.3)
for k in range(5):
    place(thump(), s0 + k*P, 0.30, -0.55, 0.18)
# a hum that swells as each squeeze of air reaches the ear
sw = (0.5 + 0.5*np.cos(2*np.pi*(T - s0)/P)) ** 2
hum = np.sin(2*np.pi*220*T) + 0.5*np.sin(2*np.pi*330*T) + 0.25*np.sin(2*np.pi*440*T)
hum *= sw * gate(s0 + 0.2, TL["shots"]["sound"][1] - 0.6, 0.6, 0.8) * 0.040
mix += np.stack([hum*0.8, hum*1.1], 1)
place(sfx_tick(1250), TL["sound"]["pushPull"], 0.07, -0.2)
place(sfx_tick(950), TL["sound"]["pushPull"] + 0.35, 0.07, 0.2)
place(sfx_whoosh(1.3, 500, 4000), TL["sound"]["draw"] - 0.1, 0.05, 0, 0.3)
place(sfx_whoosh(0.9, 250, 2000, False), TL["sound"]["morph"], 0.07, 0, 0.3)

# ------------------------------------------------------------------ shot 3: the demonstration (dry, mono, sample exact)
def drone():
    D = TL["drone"]
    x = sum(a * np.sin(2*np.pi*D["f0"]*h*T + p) for h, a, p in D["harmonics"])
    grit = bp(rng.standard_normal(N), 140, 1100, 2)
    return norm(norm(x, 0) + norm(grit, -9), -19)

NOISE = drone()
C = TL["cancel"]
noise_gate = gate(*C["noiseSolo"], 0.03, 0.10) + gate(C["noiseBack"], TL["shots"]["cancel"][1] - 0.2, 0.03, 0.2)
anti_gate = gate(*C["antiSolo"], 0.03, 0.10) + gate(C["merge"][0], TL["shots"]["cancel"][1] - 0.2, 0.0005, 0.2) * ramp(*C["merge"])
demo = NOISE * noise_gate + (-NOISE) * anti_gate        # a real sum: noise + anti-noise
mix += demo[:, None]
place(sfx_tick(1100), C["noiseSolo"][0] - 0.28, 0.06)
place(sfx_whoosh(0.9, 500, 3000), C["flip"][0], 0.06, 0, 0.2)
for k, tm in enumerate((C["explain"] + 0.1, C["explain"] + 0.55, C["explain"] + 1.0)):
    place(sfx_tick(1000 + 180*k), tm, 0.07, -0.4 + 0.4*k, 0.35)

# ------------------------------------------------------------------ shot 4: inside the ear cup
I = TL["inside"]
i0, i1 = TL["shots"]["inside"]
place(sfx_whoosh(1.0, 200, 3000), i0 - 0.45, 0.09, 0, 0.3)
place(sfx_whoosh(1.7, 120, 1500), I["explode"][0], 0.07, 0, 0.3)
for k, dt in enumerate((0.0, 0.13, 0.27)):
    place(sfx_click(), I["explode"][0] + dt, 0.08, -0.5 + 0.5*k, 0.3)
g4 = ramp(*I["antiRamp"])
mix += cabin_anc(g4) * (gate(i0, i1 + 0.05, 0.5, 0.35) * 0.62)[:, None]
place(bell(midi(84), 0.9), I["step1"], 0.075, -0.5, 0.45)
for k, n in enumerate((79, 84, 91, 86)):
    place(sfx_tick(midi(n)), I["step2"] + k*0.075, 0.09, -0.1 + 0.07*k, 0.4)
place(bell(midi(79), 1.0), I["step3"], 0.075, 0.35, 0.45)

# "your music": an original little tune
beat = 0.55
m0 = I["antiRamp"][0] + 0.15
chords = [(48, 55, 59, 64), (45, 52, 55, 60), (41, 48, 52, 57), (43, 50, 55, 59)]
melody = [[76, None, 79, 83], [81, None, 76, None], [77, 81, None, 84], [83, 79, None, 74]]
for bar, (ch, mel) in enumerate(zip(chords, melody)):
    t0 = m0 + bar * 2 * beat
    if t0 > i1 - 0.4: break
    d = min(2*beat + 0.3, i1 - t0 + 0.15)
    place(pad([midi(n + 12) for n in ch[1:]], d, 0.18, 0.3), t0, 0.050, send=0.4)
    bt = tt(min(0.9, d))
    place(np.sin(2*np.pi*midi(ch[0])*bt) * np.exp(-bt/0.5) * np.minimum(1, bt/0.01) * np.minimum(1, (bt[-1]-bt)/0.05), t0, 0.085, 0, 0.1)
    for k, n in enumerate(mel):
        tk = t0 + k*beat/2
        if n and tk < i1 - 0.35:
            place(epiano(midi(n), min(0.8, i1 - tk + 0.1), 1.2), tk, 0.075, 0.35 - 0.2*k, 0.35)

# ------------------------------------------------------------------ shot 5: timing
M = TL["timing"]
keys = M["delay"]
delay = np.full(N, keys[0][1], float)
for (ta, va), (tb, vb) in zip(keys, keys[1:]):
    s = (T >= ta) & (T < tb)
    delay[s] = va + (vb - va) * smooth((T[s] - ta) / (tb - ta))
delay[T >= keys[-1][0]] = keys[-1][1]
f = TL["toneHz"]
tone_noise = 0.135 * np.sin(2*np.pi*f*T)
tone_anti = -0.135 * np.sin(2*np.pi*f*T - 2*np.pi*delay)
tg = gate(M["toneOn"], M["toneOff"], 0.05, 0.2)
mix += (tg * (tone_noise + tone_anti * ramp(M["antiOn"], M["antiOn"] + 0.18)))[:, None]
place(sfx_whoosh(0.6, 400, 2500), TL["shots"]["timing"][0] - 0.35, 0.06, 0, 0.15)

# ------------------------------------------------------------------ shot 6: what it is good at
L = TL["limits"]
def rumble():
    b = hp(lp(signal.lfilter([1], [1, -0.996], rng.standard_normal(N)), 260), 45)
    e = sum(a*np.sin(2*np.pi*fr*T + p) for fr, a, p in [(64, 1, 0), (128, .9, 1), (192, .6, 2), (256, .3, .5)])
    return norm(norm(b, 0) + norm(e, -1), -17)

R = rumble()
ga = ramp(*L["rumbleAnc"])
mix += (R * (1 - 0.985*ga) * gate(*L["rumble"], 0.08, 0.15))[:, None]
place(sfx_click(), L["rumbleAnc"][0] - 0.05, 0.14, -0.4, 0.1)

def babble(dur):
    """synthetic chatter: buzzy source through moving vowel resonances (no words)"""
    out = np.zeros(int(dur*SR) + SR)
    vowels = [(730, 1090, 2440), (270, 2290, 3010), (530, 1840, 2480), (570, 840, 2410), (440, 1020, 2240), (660, 1720, 2410)]
    for voice, (base, start) in enumerate([(215, 0.0), (135, 0.11)]):
        t = start
        while t < dur:
            d = rng.uniform(0.11, 0.20)
            x = tt(d)
            f0 = base * rng.uniform(0.85, 1.3) * (1 + rng.uniform(-0.15, 0.15) * x / d)
            ph = np.cumsum(f0) / SR
            src = 2*(ph % 1) - 1
            v = vowels[rng.integers(len(vowels))]
            y = sum(a * signal.sosfilt(signal.butter(2, [fm*0.88, fm*1.12], "bandpass", fs=SR, output="sos"), src)
                    for fm, a in zip(v, (1.0, 0.6, 0.35)))
            y *= np.sin(np.pi * x / d) ** 0.8
            cons = bp(rng.standard_normal(len(x)), 2500, 7000) * np.exp(-x/0.018) * 0.35
            i = int(t*SR); out[i:i+len(x)] += y * (1.0 if voice == 0 else 0.8) + cons
            t += d + rng.uniform(0.0, 0.07) + (0.16 if rng.random() < 0.18 else 0)
    return out[:int(dur*SR)]

v0, v1 = L["voice"]
vb = babble(v1 - v0)
for tm in (0.55, 1.75):      # a cup clinking
    c = bell(2650, 0.35) + 0.6*bell(3980, 0.35)
    i = int(tm*SR); vb[i:i+len(c)] += c[:max(0, len(vb)-i)] * 0.09
vb = norm(vb, -21)
muffled = lp(vb, 750, 2) * 0.62
kk = smooth((np.arange(len(vb))/SR + v0 - L["pad"][0]) / (L["pad"][1] - L["pad"][0]))
vb = vb * (1 - kk) + muffled * kk
vb *= smooth(np.arange(len(vb))/SR/0.03) * smooth((len(vb) - np.arange(len(vb)))/SR/0.15)
place(vb, v0, 1.0, 0.15, 0.05)
place(sfx_whoosh(0.45, 150, 900, False), L["pad"][0] - 0.1, 0.10, 0.4, 0.1)

# ------------------------------------------------------------------ shot 7: end card
e0 = TL["shots"]["end"][0]
place(sfx_whoosh(0.8, 300, 3000), e0 - 0.35, 0.06, 0, 0.3)
for tm, ch, d in [(e0, (41, 57, 60, 64), 1.1), (e0 + 0.9, (43, 59, 62, 67), 1.1), (e0 + 1.8, (48, 55, 64, 71, 74), 2.2)]:
    place(pad([midi(n) for n in ch], d, 0.2, 0.7), tm, 0.085, send=0.5)
for k, (n, tm) in enumerate([(81, 0.1), (84, 0.45), (83, 0.95), (86, 1.3), (88, 1.85), (91, 2.1)]):
    place(epiano(midi(n), 1.6 if k > 3 else 0.9, 1.0), e0 + tm, 0.075, -0.4 + 0.16*k, 0.5)
place(bell(midi(96), 1.8), e0 + 1.85, 0.045, 0.1, 0.6)

# ------------------------------------------------------------------ reverb + master
def impulse(d=1.1):
    t = tt(d)
    ir = np.stack([lp(rng.standard_normal(len(t)), 5000) * np.exp(-t/0.22) for _ in range(2)], 1)
    ir[:int(0.012*SR)] = 0
    return ir / np.sqrt(np.sum(ir**2, 0))

ir = impulse()
rv = np.stack([signal.fftconvolve(wet[:, k], ir[:, k])[:N] for k in range(2)], 1) * 0.55
rv[np.abs(rv) < 2e-6] = 0.0          # drop FFT round-off so silences stay silent
out = mix + rv
# keep the two "listen to the silence" windows free of any tail
quiet = (1 - gate(C["merge"][1], C["explain"], 0.02, 0.02))
out *= quiet[:, None]
out *= (1 - ramp(DUR - 0.7, DUR - 0.02))[:, None]

out *= db(1.6)                       # net +3 dB over the old level: about -17 LUFS
knee, ceil = db(-4.5), db(-2.5)      # soft-clip only stray transients; the demo tones sit far below the knee
mag = np.abs(out)
over = mag > knee
print("soft-clipped samples: %d (%.4f%%), input peak %.2f dBFS" % (over.sum(), 100*over.mean(), 20*np.log10(mag.max())))
out[over] = np.sign(out[over]) * (knee + (ceil - knee) * np.tanh((mag[over] - knee) / (ceil - knee)))

os.makedirs(BUILD, exist_ok=True)
dither = (rng.random(out.shape) - rng.random(out.shape)) * (np.abs(out) > 0)   # no dither inside true silence
pcm = np.clip(np.round(out * 32767 + dither), -32768, 32767).astype("<i2")
with wave.open(os.path.join(BUILD, "audio.wav"), "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())

# ------------------------------------------------------------------ data for the on-screen scope (from the real mix)
mono = out.mean(1)
trig = lp(mono, 500)
rms, waves = [], []
for fr in range(int(DUR*FPS)):
    i = int((fr + 0.5) / FPS * SR)
    seg = mono[max(0, i-800): i+800]
    rms.append(round(float(np.sqrt(np.mean(seg**2))), 5))
    j = min(i, N - 2400)
    z = np.flatnonzero((trig[j:j+600] <= 0) & (trig[j+1:j+601] > 0))
    j += int(z[0]) if len(z) else 0
    w_ = mono[j:j+1440:8]
    waves.append([round(float(v), 4) for v in w_])
json.dump({"rms": rms, "wave": waves}, open(os.path.join(BUILD, "scope.json"), "w"))

def level(a, b):
    s = out[int(a*SR):int(b*SR)]
    r = np.sqrt(np.mean(s**2))
    return -999 if r == 0 else 20*np.log10(r)

C_, M_ = TL["cancel"], TL["timing"]
for name, a, b in [("cabin", 0.5, click - 0.2), ("after switch", click + 0.5, click + 1.0),
                   ("noise solo", C_["noiseSolo"][0] + 0.2, C_["noiseSolo"][1] - 0.2),
                   ("anti solo", C_["antiSolo"][0] + 0.2, C_["antiSolo"][1] - 0.2),
                   ("cancelled", C_["silence"], C_["explain"] - 0.05), ("tone alone", M_["toneOn"] + 0.2, M_["antiOn"] - 0.1),
                   ("tone on time", M_["antiOn"] + 0.3, 44.3), ("tone 1/6 late", 45.3, 46.3), ("tone 1/2 late", 47.2, 48.5)]:
    print("%-14s %7.1f dBFS" % (name, level(a, b)))
