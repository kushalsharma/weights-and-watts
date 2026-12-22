#!/usr/bin/env python3
"""Synthesise the whole soundtrack from events.json: no samples, only maths.

Dawn air and birds, the robot's feet, servos and voice, water on soil and leaves, the flower opening.
"""
import json
import os
import sys
import wave

import numpy as np

SR = 48000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rng = np.random.default_rng(1234)

with open(os.path.join(ROOT, "events.json")) as fh:
    EV = json.load(fh)
FPS = EV['fps']
DUR = EV['frames'] / FPS
N = int(DUR * SR)
T = np.arange(N) / SR

dry = np.zeros((N, 2))
send = np.zeros((N, 2))  # reverb bus


def ft(frame):
    return (frame - 1) / FPS


def place(sig, t, pan=0.0, gain=1.0, rev=0.15):
    i = int(t * SR)
    if i >= N or i + len(sig) <= 0:
        return
    s = sig[max(0, -i):N - i] * gain
    i = max(0, i)
    a = (pan + 1) * np.pi / 4
    st = np.stack([s * np.cos(a), s * np.sin(a)], axis=1)
    dry[i:i + len(s)] += st
    send[i:i + len(s)] += st * rev


def band(x, lo, hi, order=2):
    """Smooth FFT band-pass."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    H = 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))
    return np.fft.irfft(X * H, len(x))


def env(n, a, d):
    t = np.arange(n) / SR
    return np.minimum(t / max(a, 1e-4), 1.0) * np.exp(-t / d)


def noise(n):
    return rng.standard_normal(n)


def sine(freq, phase=0.0):
    return np.sin(2 * np.pi * np.cumsum(freq) / SR + phase)


def per_frame(values):
    """Per-frame curve to per-sample, softened."""
    x = np.interp(T, (np.arange(len(values))) / FPS, values)
    k = np.hanning(int(SR * 0.06))
    return np.convolve(x, k / k.sum(), mode='same')


# ------------------------------------------------------------------ dawn ambience
def ambience():
    for ch, pan in ((0, -1), (1, 1)):
        wind = band(noise(N), 90, 520)
        swell = 0.6 + 0.4 * np.sin(2 * np.pi * 0.13 * T + ch * 1.9) * np.sin(2 * np.pi * 0.071 * T + 0.5)
        air = band(noise(N), 2500, 9000) * 0.10
        dry[:, ch] += (wind / np.std(wind) * 0.0105 * swell + air / np.std(air) * 0.0012)
    # A thin draught whistling through the broken pane.
    w = band(noise(N), 940, 1010, 6)
    place(w / np.std(w) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.19 * T + 2)) ** 3, 0, -0.7, 0.0028, 0.5)


def chirp_note(f0, f1, dur, harm=0.12, trem=0.0):
    n = int(dur * SR)
    u = np.linspace(0, 1, n)
    f = f0 + (f1 - f0) * u ** 0.8
    if trem:
        f = f * (1 + 0.035 * np.sin(2 * np.pi * trem * u * dur))
    s = sine(f) + harm * sine(2 * f)
    return s * np.sin(np.pi * u) ** 1.6


def birds():
    def robin(t, pan, g):
        x = t
        for k in range(rng.integers(5, 8)):
            f = rng.uniform(2600, 4600)
            d = rng.uniform(0.05, 0.13)
            place(chirp_note(f, f * rng.uniform(0.75, 1.3), d, trem=rng.choice([0, 38])), x, pan, g, 0.55)
            x += d + rng.uniform(0.015, 0.06)

    def tit(t, pan, g):
        for k in range(3):
            place(chirp_note(4900, 4650, 0.09), t + k * 0.27, pan, g, 0.6)
            place(chirp_note(3650, 3600, 0.11), t + k * 0.27 + 0.11, pan, g, 0.6)

    def dove(t, pan, g):
        for dt, d, f in ((0.0, 0.26, 520), (0.34, 0.55, 560), (0.98, 0.3, 490)):
            place(chirp_note(f, f * 0.93, d, harm=0.05), t + dt, pan, g, 0.7)

    robin(0.25, -0.55, 0.030)
    dove(1.35, 0.65, 0.022)
    tit(2.55, 0.5, 0.012)
    robin(4.0, 0.7, 0.014)
    tit(6.25, -0.65, 0.010)
    robin(7.55, -0.4, 0.022)
    robin(9.05, 0.45, 0.026)


# ------------------------------------------------------------------ the robot
def footfall(strength):
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    thud = sine(95 * np.exp(-t * 7) + 52) * env(n, 0.002, 0.055)
    wood = band(noise(n), 180, 900) * env(n, 0.001, 0.028)
    knock = (sine(np.full(n, 214.0)) + 0.5 * sine(np.full(n, 388.0))) * env(n, 0.001, 0.07)
    tink = sum(sine(np.full(n, f)) * env(n, 0.001, d) for f, d in ((1870.0, 0.06), (2930.0, 0.04), (4410.0, 0.025)))
    grit = band(noise(n), 2000, 7000) * env(n, 0.004, 0.05)
    return (thud * 0.9 + wood * 0.5 + knock * 0.25 + tink * 0.05 + grit * 0.09) * strength


def feet():
    for frame, s, pan in EV['steps']:
        place(footfall(s), ft(frame), pan, 0.13, 0.22)
    for frame, s, pan in EV['thumps']:
        place(footfall(s), ft(frame), pan, 0.10, 0.2)
    for start in (5, 17, 30, 43):  # little actuator sigh as each foot lifts
        n = int(0.22 * SR)
        place(band(noise(n), 900, 3400) * np.sin(np.linspace(0, np.pi, n)) ** 2, ft(start), -0.25, 0.012)


def servos():
    """Gear whine whose pitch and loudness follow how fast each joint is really moving."""
    for key, base, span, gain, pan in (('head', 620, 520, 0.020, -0.15), ('arm', 285, 260, 0.030, -0.1),
                                       ('body', 150, 130, 0.022, -0.3)):
        v = per_frame(EV['servo'][key])
        ref = np.percentile(v, 96) + 1e-6
        a = np.clip((v / ref - 0.07) / 0.93, 0, 1.3)
        f = base + span * a
        s = sine(f) + 0.45 * sine(2.01 * f) + 0.22 * sine(3.02 * f)
        teeth = 1 + 0.45 * np.sign(sine(f * 0.24))
        gr = band(noise(N), 1500, 5200)
        s = s * teeth * 0.7 + gr / np.std(gr) * 0.18
        place(s * a ** 1.2, 0, pan, gain, 0.12)
    for fr in EV['blinks']:
        for dt in (0.0, 0.11):
            n = int(0.03 * SR)
            click = band(noise(n), 2500, 8000) * env(n, 0.0005, 0.004)
            place(click, ft(fr) + dt, -0.2, 0.06)


def voice(kind):
    def tone(f0, f1, dur, vib=0.0):
        n = int(dur * SR)
        u = np.linspace(0, 1, n)
        f = f0 * (f1 / f0) ** u * (1 + vib * np.sin(2 * np.pi * 17 * u * dur))
        s = sine(f) + 0.3 * sine(2 * f) * np.exp(-u * 3) + 0.12 * sine(3.01 * f)
        return s * np.minimum(u / 0.08, 1) * np.minimum((1 - u) / 0.25, 1)

    out = []
    if kind == 'notice':  # "oh?"
        out = [(0.0, tone(520, 500, 0.09)), (0.13, tone(560, 880, 0.2))]
    else:  # pleased little trill
        out = [(0.0, tone(660, 700, 0.11)), (0.13, tone(880, 930, 0.11)), (0.27, tone(1050, 1320, 0.3, 0.025))]
    return out


def chirps():
    for frame, kind in EV['chirps']:
        for dt, s in voice(kind):
            place(s, ft(frame) + dt, -0.18, 0.050, 0.3)


# ------------------------------------------------------------------ water
def bubble(f0, dur, rise=1.6):
    """Minnaert-style bubble: a short sine whose pitch climbs as it dies."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    return sine(f0 * (1 + rise * t / dur * 0.35)) * np.exp(-t / (dur * 0.28)) * np.minimum(t / 0.001, 1)


def water():
    flow = per_frame(EV['flow'])
    hiss = band(noise(N), 1800, 7800)
    body = band(noise(N), 420, 1900)
    flut = 1 + 0.3 * (lambda x: x / np.std(x))(band(noise(N), 8, 30))
    s = (hiss / np.std(hiss) * 0.55 + body / np.std(body) * 0.45) * np.clip(flut, 0.2, 2.0)
    place(s * flow ** 1.4, 0, 0.02, 0.046, 0.12)
    last_leaf = -1.0
    for i, (t, leaf, pan) in enumerate(EV['drops']):
        late = t > ft(181)  # only the two deliberate last drips
        if late:
            place(bubble(820 if leaf is None else 1250, 0.14, 2.4), t, pan, 0.045, 0.6)
            continue
        if leaf is not None:
            if t - last_leaf < 0.022:
                continue
            last_leaf = t
            n = int(0.05 * SR)
            tap = band(noise(n), 900, 4200) * env(n, 0.0008, 0.008) + 0.4 * bubble(rng.uniform(380, 700), 0.05)[:n]
            place(tap, t, pan, rng.uniform(0.03, 0.08), 0.15)
        elif rng.random() < 0.16:
            place(bubble(rng.uniform(600, 2300), rng.uniform(0.02, 0.055)), t, pan + rng.uniform(-.1, .1),
                  rng.uniform(0.022, 0.075), 0.2)


# ------------------------------------------------------------------ bloom & music
def bell(f, dur, decay):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (decay / (1 + 0.8 * k)))
            for k, (r, a) in enumerate(((1.0, 1.0), (2.0, 0.28), (2.76, 0.16), (5.4, 0.05))))
    return s * np.minimum(t / 0.004, 1)


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def pad(notes, t0, t1, gain, attack=1.2, release=1.0):
    n = int((t1 - t0 + release) * SR)
    t = np.arange(n) / SR
    e = np.clip(t / attack, 0, 1) * np.clip((t1 - t0 + release - t) / release, 0, 1)
    for i, m in enumerate(notes):
        for det, pan in ((-0.0035, -0.6), (0.0035, 0.6)):
            f = hz(m) * (1 + det)
            s = np.sin(2 * np.pi * f * t + i) + 0.22 * np.sin(4 * np.pi * f * t) + 0.07 * np.sin(6 * np.pi * f * t)
            s *= 1 + 0.12 * np.sin(2 * np.pi * (0.23 + 0.05 * i) * t + i * 2)
            place(s * e ** 1.5, t0, pan, gain, 0.6)


def music():
    # A slow lift in D major that resolves as the flower opens.
    pad([50, 57, 66], 0.2, 3.3, 0.0042, 2.0)
    pad([47, 54, 62, 69], 3.3, 5.6, 0.0046)
    pad([43, 55, 62, 71], 5.6, 7.6, 0.0050)
    pad([50, 57, 66, 73, 76], 7.6, 9.4, 0.0062, 0.9, 0.9)
    for t, m, g in ((0.6, 78, .020), (1.9, 74, .016), (3.4, 81, .018), (4.7, 78, .014), (6.0, 74, .016),
                    (7.0, 76, .018)):
        place(bell(hz(m), 2.0, 0.6), t, 0.25, g, 0.6)
    b0 = ft(EV['bloom'][0])
    for i, m in enumerate((74, 78, 81, 85, 86, 90)):
        place(bell(hz(m), 2.4, 0.8), b0 + 0.12 + i * 0.24 - 0.012 * i * i, 0.35 - i * 0.03, 0.022 + 0.002 * i, 0.7)
    for i in range(46):  # petal shimmer
        t = b0 + rng.random() * 1.8
        place(bell(hz(rng.choice([93, 97, 98, 102, 105])), 0.5, 0.09), t, rng.uniform(-0.2, 0.7), 0.0034, 0.8)


def reverb(x, rt=1.5):
    """Convolution with decaying, darkening noise: a tall glass room."""
    n = int(rt * SR)
    t = np.arange(n) / SR
    out = np.zeros_like(x)
    for ch in range(2):
        ir = band(noise(n), 200, 5200, 1) * np.exp(-6.9 * t / rt)
        ir[:int(0.011 * SR)] = 0
        for d, g in ((0.011, 3.0), (0.019, 2.2), (0.031, 1.7)):
            ir[int((d + ch * 0.0023) * SR)] += g
        ir /= np.sqrt(np.sum(ir ** 2))
        size = 1 << int(np.ceil(np.log2(len(x) + n)))
        out[:, ch] = np.fft.irfft(np.fft.rfft(x[:, ch], size) * np.fft.rfft(ir, size), size)[:len(x)]
    return out


def limit(x, ceiling=0.84):
    """Look-ahead peak limiter so the footfalls do not set the level of everything else."""
    peak = np.max(np.abs(x), axis=1)
    hop = 48
    blocks = np.array([peak[i:i + hop].max() for i in range(0, len(peak), hop)])
    gain = np.minimum(1.0, ceiling / np.maximum(blocks, 1e-9))
    gain = np.minimum.reduce([np.roll(gain, -k) for k in range(5)] + [gain])
    for i in range(1, len(gain)):  # slow release
        gain[i] = min(gain[i], gain[i - 1] + 0.012)
    g = np.interp(np.arange(len(peak)), np.arange(len(gain)) * hop, gain)
    return np.clip(x * g[:, None], -ceiling, ceiling)


def main(path):
    ambience()
    birds()
    feet()
    servos()
    chirps()
    water()
    music()
    mix = dry + 0.55 * reverb(send)
    for ch in range(2):
        mix[:, ch] = band(mix[:, ch], 32, 17000, 2)
    fade = np.minimum(T / 0.35, 1) * np.minimum((DUR - T) / 0.55, 1).clip(0, 1)
    mix *= fade[:, None]
    mix = limit(mix * (10 ** (-21.0 / 20) / np.sqrt(np.mean(mix ** 2))))  # set by loudness, not by peaks
    pcm = (np.clip(mix, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    rms = 20 * np.log10(np.sqrt(np.mean(mix ** 2)) + 1e-12)
    print("wrote %s  %.2fs  rms %.1f dBFS" % (path, DUR, rms))


main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "soundtrack.wav"))
