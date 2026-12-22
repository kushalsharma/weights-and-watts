"""Score and sound effects, synthesised from scratch and placed on the picture's frame numbers.
usage: python3 audio.py out.wav"""
import sys, os, wave
import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import timeline as T

SR = 48000
DUR = T.TOTAL / T.FPS
N = int(SR * DUR)
rng = np.random.default_rng(12)


# ------------------------------------------------------------------ building blocks
def t_(d):
    return np.arange(int(SR * d)) / SR


def osc(freq, d=None, shape='sine', phase=0.0):
    f = np.full(int(SR * d), freq, float) if np.isscalar(freq) else freq
    p = np.cumsum(f) / SR + phase
    if shape == 'sine':
        return np.sin(2 * np.pi * p)
    if shape == 'saw':
        return 2 * (p % 1) - 1
    if shape == 'square':
        return np.where(p % 1 < 0.5, 1.0, -1.0)
    if shape == 'tri':
        return 4 * np.abs((p % 1) - 0.5) - 1


def noise(d):
    return rng.uniform(-1, 1, int(SR * d))


def filt(x, kind, f, order=2):
    sos = signal.butter(order, np.array(f, float) / (SR / 2), btype=kind, output='sos')
    return signal.sosfilt(sos, x)


def lp(x, f, o=2): return filt(x, 'lowpass', f, o)
def hp(x, f, o=2): return filt(x, 'highpass', f, o)
def bp(x, a, b, o=2): return filt(x, 'bandpass', [a, b], o)


def sweep_bp(x, fc, q=4.0):
    """Band-pass with a moving centre (state-variable filter)."""
    fc = np.clip(fc, 30, SR / 7)
    g = 2 * np.sin(np.pi * fc / SR)
    out = np.empty_like(x)
    low = band = 0.0
    damp = 1.0 / q
    for i in range(len(x)):
        low += g[i] * band
        high = x[i] - low - damp * band
        band += g[i] * high
        out[i] = band * damp
    return out


def ad(n, a=0.005, decay=8.0, rel=0.02):
    t = np.arange(n) / SR
    e = np.minimum(1.0, t / max(a, 1e-4)) * np.exp(-t * decay)
    r = int(rel * SR)
    if r and n > r:
        e[-r:] *= np.linspace(1, 0, r)
    return e


def env(n, pts):
    t = np.arange(n) / SR
    xs, ys = zip(*pts)
    return np.interp(t, xs, ys)


NOTE = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}


def hz(name):
    return 440.0 * 2 ** ((NOTE[name[:-1]] + 12 * (int(name[-1]) + 1) - 69) / 12)


class Bus:
    def __init__(self):
        self.x = np.zeros((N, 2))

    def add(self, snd, frame=None, t=None, gain=1.0, pan=0.0):
        s = int(round((frame / T.FPS if t is None else t) * SR))
        if s >= N:
            return
        snd = snd[:N - s] * gain
        a = (pan + 1) * np.pi / 4
        self.x[s:s + len(snd), 0] += snd * np.cos(a) * 1.414
        self.x[s:s + len(snd), 1] += snd * np.sin(a) * 1.414


music, sfx = Bus(), Bus()


# ------------------------------------------------------------------ instruments
def marimba(f, d=0.45):
    t = t_(d)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t * 8) + 0.34 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 22) \
        + 0.1 * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t * 45)
    x[:240] *= np.linspace(0, 1, 240)
    x[-480:] *= np.linspace(1, 0, 480)
    return x


def glock(f, d=1.1):
    t = t_(d)
    x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * k) for m, a, k in ((1, 1, 3.5), (2.76, .4, 6), (5.4, .2, 12)))
    x[:96] *= np.linspace(0, 1, 96)
    x[-960:] *= np.linspace(1, 0, 960)
    return x * 0.7


def pluck(f, d=0.5, bright=0.5):
    n = int(SR * d)
    p = max(2, int(SR / f))
    buf = lp(rng.uniform(-1, 1, p * 3), 1500 + 6000 * bright)[-p:]
    a = np.zeros(n)
    a[:p] = buf
    den = np.zeros(p + 2)
    den[0], den[p], den[p + 1] = 1, -0.497, -0.497
    y = signal.lfilter([1.0], den, a)
    y *= ad(n, 0.002, 3.0, 0.03)
    return y / (np.abs(y).max() + 1e-9)


def bass(f, d=0.4):
    n = int(SR * d)
    x = 0.8 * osc(f, d, 'sine') + 0.45 * lp(osc(f, d, 'saw'), f * 4)
    return x * ad(n, 0.008, 4.5, 0.05)


def brass(f, d, bright=2600, vib=0.0):
    n = int(SR * d)
    t = t_(d)[:n]
    fr = f * (1 + vib * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.3))
    x = osc(fr, shape='saw') + osc(fr * 1.006, shape='saw') + 0.6 * osc(fr * 0.5, shape='square')
    x = lp(x, bright, 3)
    return x * env(n, [(0, 0), (0.03, 1), (0.12, 0.75), (max(0.13, d - 0.08), 0.65), (d, 0)]) * 0.4


def lead(f, d):
    n = int(SR * d)
    x = lp(osc(f, d, 'square') + 0.5 * osc(f * 1.004, d, 'saw'), 3800)
    return x * env(n, [(0, 0), (0.006, 1), (0.07, 0.6), (d * 0.8, 0.45), (d, 0)]) * 0.35


def kick(d=0.3):
    t = t_(d)
    f = 45 + 110 * np.exp(-t * 28)
    return osc(f) * ad(len(t), 0.001, 12, 0.03)


def snare(d=0.18):
    n = int(SR * d)
    return (bp(noise(d), 1200, 7000) * 0.8 + 0.5 * osc(190, d)) * ad(n, 0.001, 22, 0.02)


def hat(d=0.06):
    return hp(noise(d), 7500) * ad(int(SR * d), 0.001, 60, 0.01)


def shaker(d=0.1):
    n = int(SR * d)
    return bp(noise(d), 4500, 9500) * env(n, [(0, 0), (0.035, 1), (d, 0)])


def clap():
    d = 0.2
    x = bp(noise(d), 900, 3500)
    e = np.zeros_like(x)
    t = t_(d)
    for o in (0, 0.011, 0.023):
        e += np.where(t >= o, np.exp(-(t - o) * 90), 0)
    e += np.where(t >= 0.03, np.exp(-(t - 0.03) * 25), 0)
    return x * e * 0.7


def wood(f=900, d=0.12):
    t = t_(d)
    return (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2.41 * t)) * np.exp(-t * 45)


def cymbal(d=1.4):
    n = int(SR * d)
    return hp(noise(d), 4500) * ad(n, 0.004, 3.2, 0.1)


def choir(notes, d):
    n = int(SR * d)
    t = t_(d)[:n]
    x = np.zeros(n)
    for f in notes:
        for det in (0.995, 1.0, 1.006):
            x += osc(f * det * (1 + 0.005 * np.sin(2 * np.pi * 5 * t + rng.random() * 6)), shape='saw', phase=rng.random())
    y = bp(x, 650, 950) + 0.7 * bp(x, 1000, 1300) + 0.35 * bp(x, 2600, 3200) + 0.25 * lp(x, 500)
    return y * env(n, [(0, 0), (0.25, 1), (d - 0.35, 0.8), (d, 0)]) / len(notes) * 0.7


# ------------------------------------------------------------------ effects
def voice(f0, vowels, d, scale=1.0, breath=0.05, vib=0.02):
    """Formant voice. f0: [(t, hz)], vowels: [(t, 'a'|'e'|'i'|'o'|'u'|'m')]."""
    V = {'a': (800, 1250), 'e': (500, 1900), 'i': (320, 2400), 'o': (500, 900), 'u': (350, 750), 'm': (250, 1100)}
    n = int(SR * d)
    t = np.arange(n) / SR
    f = env(n, f0) * (1 + vib * np.sin(2 * np.pi * 6.5 * t))
    src = osc(f, shape='saw') * 0.8 + 0.3 * osc(f, shape='square') + breath * noise(d)[:n]
    f1 = np.interp(t, [p[0] for p in vowels], [V[p[1]][0] * scale for p in vowels])
    f2 = np.interp(t, [p[0] for p in vowels], [V[p[1]][1] * scale for p in vowels])
    return sweep_bp(src, f1, 5) * 2.4 + sweep_bp(src, f2, 7) * 1.7 + 0.12 * lp(src, 900)


def bark(pitch=1.0, d=0.3):
    n = int(SR * d)
    f0 = [(0, 150 * pitch), (0.035, 330 * pitch), (0.12, 240 * pitch), (d, 120 * pitch)]
    x = voice(f0, [(0, 'u'), (0.05, 'a'), (0.13, 'o'), (d, 'u')], d, scale=0.85, breath=0.55, vib=0.0)
    x = np.tanh(x * 2.6)
    x = x * env(n, [(0, 0), (0.012, 1), (0.11, 0.85), (0.2, 0.25), (d, 0)])
    x += 0.55 * osc(env(n, [(0, 190 * pitch), (d, 70)])) * ad(n, 0.003, 14)
    x += 0.35 * lp(noise(d), 2500) * ad(n, 0.002, 30)
    return x


def meow():
    d = 0.62
    n = int(SR * d)
    x = voice([(0, 480), (0.16, 760), (0.34, 690), (d, 400)], [(0, 'm'), (0.07, 'i'), (0.2, 'e'), (0.34, 'a'), (d, 'u')], d, scale=1.35, vib=0.025)
    return x * env(n, [(0, 0), (0.07, 0.6), (0.18, 1), (0.45, 0.7), (d, 0)])


def bell(f, d=1.3):
    t = t_(d)
    x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * k) for m, a, k in ((1, 1, 3), (2.0, .5, 4), (3.01, .25, 6), (4.2, .18, 9)))
    x[:96] *= np.linspace(0, 1, 96)
    x[-1440:] *= np.linspace(1, 0, 1440)
    return x * 0.6


def beep(f, d=0.09, shape='square'):
    n = int(SR * d)
    return lp(osc(f, d, shape), 5000) * env(n, [(0, 0), (0.004, 1), (d - 0.015, 1), (d, 0)]) * 0.5


def chirp(f0, f1, d=0.14, shape='tri'):
    n = int(SR * d)
    return osc(np.geomspace(f0, f1, n), shape=shape) * env(n, [(0, 0), (0.008, 1), (d * .8, .8), (d, 0)])


def motor(d, f0=70, f1=110):
    n = int(SR * d)
    t = np.arange(n) / SR
    f = np.linspace(f0, f1, n)
    x = lp(osc(f, shape='saw') + 0.5 * osc(f * 2.02, shape='square'), 900) * (0.7 + 0.3 * np.sin(2 * np.pi * 23 * t))
    x += 0.12 * bp(noise(d), 1500, 3000)[:n] * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 31 * t)))
    return x * env(n, [(0, 0), (0.06, 1), (d - 0.12, 0.8), (d, 0)])


def whoosh(d=0.45, f0=300, f1=3500, q=1.6):
    n = int(SR * d)
    fc = np.geomspace(f0, f1, n)
    return sweep_bp(noise(d)[:n], fc, q) * env(n, [(0, 0), (d * 0.6, 1), (d, 0)]) * 2.2


def slide(f0, f1, d, vib=0.012, shape='sine'):
    n = int(SR * d)
    t = np.arange(n) / SR
    f = np.geomspace(f0, f1, n) * (1 + vib * np.sin(2 * np.pi * 9 * t))
    x = osc(f, shape=shape) + 0.18 * osc(f * 2, shape='sine') + 0.04 * bp(noise(d)[:n], 2000, 6000)
    return x * env(n, [(0, 0), (0.04, 1), (d - 0.05, 0.9), (d, 0)])


def creak(d=0.7):
    n = int(SR * d)
    rate = env(n, [(0, 25), (d * .35, 70), (d * .6, 40), (d, 95)])
    ph = np.cumsum(rate) / SR
    imp = np.zeros(n)
    idx = np.nonzero(np.diff(np.floor(ph)) > 0)[0]
    imp[idx] = rng.uniform(0.5, 1.0, len(idx))
    x = sum(bp(imp, f * .93, f * 1.07) * g for f, g in ((430, 9), (980, 7), (1750, 5), (2900, 2)))
    return x * env(n, [(0, 0), (0.05, 1), (d - 0.1, 0.8), (d, 0)])


def thud(d=0.4):
    n = int(SR * d)
    return (osc(env(n, [(0, 130), (d, 38)])) * ad(n, 0.002, 11) + 0.6 * lp(noise(d), 700) * ad(n, 0.001, 20))


def crash():
    d = 1.1
    out = np.zeros(int(SR * d))
    for x, at, g in [(thud(0.55), 0, 1.3), (lp(noise(0.5), 4200) * ad(int(SR * .5), .001, 9), 0, .8),
                     (cymbal(1.0), 0.0, 0.25)] + [(wood(rng.uniform(300, 1500), 0.15), rng.uniform(0.03, 0.42), rng.uniform(.25, .6)) for _ in range(14)]:
        s = int(at * SR)
        out[s:s + len(x)] += x[:len(out) - s] * g
    return out


def boing(f=180, d=0.55):
    n = int(SR * d)
    t = np.arange(n) / SR
    fr = f * (1 + 0.55 * np.sin(2 * np.pi * 13 * t) * np.exp(-t * 5)) * (1 + 0.6 * t)
    return (osc(fr) + 0.3 * osc(fr * 2.01)) * ad(n, 0.005, 5.5)


def drop(f=600):
    d = 0.09
    n = int(SR * d)
    return osc(np.geomspace(f, f * 2.3, n)) * ad(n, 0.004, 35)


def splash():
    d = 1.2
    n = int(SR * d)
    out = sweep_bp(noise(d)[:n], env(n, [(0, 900), (0.05, 3800), (0.5, 900), (d, 500)]), 0.8) * env(n, [(0, 0), (0.012, 1), (0.18, 0.5), (0.7, 0.08), (d, 0)]) * 2.4
    out[:int(.35 * SR)] += thud(0.35) * 0.7
    for _ in range(46):
        x = drop(rng.uniform(350, 1500))
        s = int((0.08 + rng.beta(1.2, 3) * 0.95) * SR)
        x = x[:n - s]
        out[s:s + len(x)] += x * rng.uniform(.08, .3)
    return out


def pop(f=300):
    d = 0.12
    n = int(SR * d)
    return (osc(np.geomspace(f * 3, f, n)) + 0.6 * hp(noise(d), 2000)[:n] * ad(n, 0.001, 70)) * ad(n, 0.001, 30)


def rocket(d, gain_pts):
    n = int(SR * d)
    t = np.arange(n) / SR
    base = noise(d)[:n]
    x = lp(base, 320, 3) * 3.0 + bp(base, 500, 2200) * 0.8 + 0.35 * hp(base, 3500)
    x *= 1 + 0.25 * np.sin(2 * np.pi * 27 * t) + 0.15 * np.sin(2 * np.pi * 41 * t + 1)
    x += 0.4 * lp(osc(env(n, [(0, 55), (d, 120)]), shape='saw'), 500)
    return np.tanh(x * 0.8) * env(n, gain_pts)


def scratch():
    d = 0.42
    n = int(SR * d)
    rate = env(n, [(0, 1.0), (0.07, 2.4), (0.13, 0.15), (0.2, -2.0), (0.28, -0.2), (0.34, 1.6), (d, 0.05)])
    pos = np.abs(np.cumsum(rate)).astype(int)
    src = lp(noise(2.0), 3500) * (0.6 + 0.4 * osc(170, 2.0, 'saw'))
    x = src[np.clip(pos, 0, len(src) - 1)] * np.minimum(1, np.abs(rate))
    return x * env(n, [(0, 0), (0.01, 1), (d - 0.05, 0.8), (d, 0)])


def cricket(d=0.22):
    n = int(SR * d)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * 4300 * t) * (np.sin(2 * np.pi * 38 * t) > 0.1) * env(n, [(0, 0), (0.02, 1), (d - 0.03, 1), (d, 0)])


def slurp(d=0.55):
    n = int(SR * d)
    t = np.arange(n) / SR
    fc = env(n, [(0, 500), (d * .7, 2600), (d, 1500)]) * (1 + 0.25 * np.sin(2 * np.pi * 17 * t))
    x = sweep_bp(noise(d)[:n], fc, 4) * 3 + 0.3 * sweep_bp(noise(d)[:n], fc * 0.45, 8) * 4
    return x * (0.65 + 0.35 * np.sin(2 * np.pi * 21 * t)) * env(n, [(0, 0), (0.05, 1), (d - 0.08, 0.8), (d, 0)])


# ------------------------------------------------------------------ the score
B = 0.5  # one beat


def theme(t0, beats, gain=1.0, full=True):
    mel = [(0, 'E5'), (.5, 'G5'), (1, 'C6'), (1.75, 'G5'), (2, 'A5'), (2.5, 'G5'), (3, 'E5'), (3.5, 'D5'),
           (4, 'F5'), (4.5, 'A5'), (5, 'G5'), (5.5, 'B5'), (6, 'C6'), (7, 'G5'), (7.5, 'E5')]
    roots = ['C3', 'G2', 'C3', 'G2', 'F2', 'G2', 'C3', 'G2']
    for b, nt in mel:
        if b < beats:
            music.add(marimba(hz(nt)), t=t0 + b * B, gain=0.3 * gain, pan=-0.15)
    for i in range(int(beats)):
        music.add(bass(hz(roots[i % 8])), t=t0 + i * B, gain=0.34 * gain)
        music.add(kick(), t=t0 + i * B, gain=0.36 * gain) if i % 2 == 0 else music.add(clap(), t=t0 + i * B, gain=0.22 * gain)
        for k in (0, .5):
            music.add(shaker(), t=t0 + (i + k) * B, gain=(0.06 if k == 0 else 0.11) * gain, pan=0.35)
        chord = {'C3': ('E4', 'G4', 'C5'), 'G2': ('D4', 'G4', 'B4'), 'F2': ('F4', 'A4', 'C5')}[roots[i % 8]]
        if full:
            for nt in chord:
                music.add(pluck(hz(nt), 0.25), t=t0 + (i + .5) * B, gain=0.07 * gain, pan=0.25)


# intro
theme(0.0, 5, 1.0)
for i, nt in enumerate(['G5', 'C6']):
    music.add(marimba(hz(nt)), t=2.5 + i * 0.12, gain=0.3)
# try 1: tip-toe version until the door starts to open
for i, (b, nt) in enumerate([(0, 'C3'), (1, 'E3'), (2, 'F3'), (3, 'F#3'), (4, 'G3'), (5, 'E3'), (6, 'F3'), (7, 'G3'), (8, 'C3'), (9, 'G2')]):
    at = 3.0 + b * B * 0.5 + (0 if b < 4 else 0)
    music.add(pluck(hz(nt), 0.4, 0.3), t=3.0 + b * 0.25, gain=0.36, pan=-0.2)
    if b % 2 == 1:
        music.add(wood(1150), t=3.0 + b * 0.25, gain=0.07, pan=0.3)
for i in range(5):
    music.add(shaker(), t=3.25 + i * 0.5, gain=0.08, pan=0.3)
for b, nt in [(0, 'C5'), (0.5, 'E5'), (1, 'G5')]:
    music.add(marimba(hz(nt)), t=4.75 + b * 0.3, gain=0.18)
# suspense: a low hum and a heartbeat
n = int(SR * 1.3)
hum = lp(osc(55.0, 1.3, 'saw') + osc(58.3, 1.3, 'saw'), 300) * env(n, [(0, 0), (0.6, 0.6), (1.2, 1), (1.3, 0)])
music.add(hum, frame=T.D_CREAK, gain=0.22)
for fr in (176, 190, 198):
    music.add(thud(0.25), frame=fr, gain=0.4)
    music.add(thud(0.25), frame=fr + 4, gain=0.25)
# try 2
theme(9.0 + 0.1, 3, 0.75)
music.add(marimba(hz('C5')), frame=T.C_PROUD, gain=0.3)
music.add(marimba(hz('E5')), frame=T.C_PROUD + 3, gain=0.3)
music.add(glock(hz('G5'), 0.8), frame=T.C_PROUD + 6, gain=0.25)
# sneaky cat: walking pizzicato
for k, nt in enumerate(['A2', 'C3', 'E3', 'D#3', 'E3', 'C3', 'B2', 'G#2']):
    fr = T.C_CLOSE + k * 7.5
    if fr < T.C_FLICK - 4:
        music.add(pluck(hz(nt), 0.35, 0.25), frame=fr, gain=0.4, pan=-0.2)
        music.add(pluck(hz(nt) * 4, 0.2, 0.4), frame=fr + 3.75, gain=0.07, pan=0.3)
for k, nt in enumerate(['E4', 'D4', 'C4', 'A3']):
    music.add(pluck(hz(nt), 0.4, 0.5), frame=T.C_MEOW + 9 + k * 4, gain=0.3, pan=0.15)
# try 3: build
for k, nt in enumerate(['C4', 'D#4', 'G4', 'C5', 'D4', 'F4', 'A4', 'D5', 'E4', 'G4', 'B4', 'E5', 'F4', 'A4', 'C5', 'F5', 'G4', 'B4', 'D5', 'G5']):
    music.add(lead(hz(nt), 0.11), frame=T.T_DEPLOY - 9 + k * 3, gain=0.11 + 0.008 * k, pan=(-1) ** k * 0.2)
fr = float(T.T_DEPLOY)
step = 7.5
while fr < T.T_IGNITE:
    k = (fr - T.T_DEPLOY) / (T.T_IGNITE - T.T_DEPLOY)
    music.add(snare(0.12), frame=fr, gain=0.08 + 0.22 * k)
    step = max(1.5, 7.5 * (1 - k))
    fr += step
# heroic flight
music.add(cymbal(), frame=T.T_LIFT, gain=0.22)
for i, (nt, d) in enumerate([('G4', .25), ('C5', .25), ('E5', .25), ('G5', .5), ('E5', .25), ('A5', .5), ('G5', .25), ('C6', .5)]):
    at = sum([.25, .25, .25, .5, .25, .5, .25, .5][:i]) * 0.56
    music.add(brass(hz(nt), d * 0.62, 3200), t=T.T_LIFT / 30 + at, gain=0.3)
for i in range(6):
    t0 = T.T_LIFT / 30 + i * 0.25
    music.add(kick(), t=t0, gain=0.36)
    music.add(snare(), t=t0 + 0.125, gain=0.18)
    music.add(bass(hz(['C3', 'C3', 'F2', 'F2', 'G2', 'G2'][i]), 0.22), t=t0, gain=0.3)
    music.add(hat(), t=t0 + 0.06, gain=0.1, pan=0.3)
# the engine dies, so does the tune
for k, f in enumerate([hz('G4'), hz('E4'), hz('C4')]):
    music.add(slide(f, f * 0.6, 0.22, 0.02, 'tri'), frame=T.T_SPUTTER - 2 + k * 6, gain=0.14)
# space: one quiet pad and a few lonely notes
music.add(choir([hz('E4'), hz('B4'), hz('F#5')], 1.25), frame=T.T_APEX - 4, gain=0.12)
for fr, nt in ((578, 'B5'), (590, 'F#6'), (603, 'E6')):
    music.add(glock(hz(nt), 0.9), frame=fr, gain=0.08, pan=0.4)
# the reveal
music.add(choir([hz('C4'), hz('E4'), hz('G4'), hz('D5'), hz('G5')], 1.75), frame=T.H_REVEAL, gain=0.42)
for k, nt in enumerate(['C5', 'E5', 'G5', 'C6', 'E6', 'G6']):
    music.add(glock(hz(nt)), frame=T.H_REVEAL + k * 2.2, gain=0.16, pan=-0.4 + 0.16 * k)
# party
for k, (nt, d) in enumerate([('C5', .13), ('C5', .13), ('C5', .13), ('G5', .5)]):
    music.add(brass(hz(nt), d + 0.05, 3400, 0.008), t=T.H_PARTY / 30 + [0, .14, .28, .42][k], gain=0.34)
    music.add(brass(hz(nt) * 2 / 3, d + 0.05, 2600), t=T.H_PARTY / 30 + [0, .14, .28, .42][k], gain=0.2, pan=0.3)
music.add(cymbal(), frame=T.H_PARTY + 12, gain=0.2)
theme(T.H_PARTY / 30 + 0.0, 4.2, 0.95)
# final button
for k, (fr, nt) in enumerate([(885, 'G4'), (890, 'C5')]):
    for f in (hz(nt), hz(nt) * 2):
        music.add(marimba(f, 0.35), frame=fr, gain=0.3)
    music.add(bass(hz(nt) / 4, 0.3), frame=fr, gain=0.34)
    music.add(kick(), frame=fr, gain=0.3)
music.add(cymbal(0.3), frame=890, gain=0.12)

# ------------------------------------------------------------------ effects on picture
S = sfx.add
# intro
S(motor(0.85, 110, 60), frame=0, gain=0.13, pan=-0.1)
S(boing(150, 0.35), frame=T.I_STOP, gain=0.18)
S(chirp(700, 1400, 0.09), frame=T.I_STOP + 3, gain=0.2)
S(chirp(900, 1800, 0.09), frame=T.I_STOP + 7, gain=0.2)
S(pop(420), frame=T.I_LABEL + 2, gain=0.25)
S(glock(hz('E6'), 0.7), frame=T.I_EASY, gain=0.3)
S(glock(hz('A6'), 0.7), frame=T.I_EASY + 3, gain=0.2)
S(motor(0.45, 60, 190), frame=T.I_ZOOM - 3, gain=0.22, pan=0.3)
S(whoosh(0.4), frame=T.I_ZOOM, gain=0.45, pan=0.4)


def clatter(cut):
    for k in range(9):
        S(wood(500 + 90 * k, 0.09), frame=cut - 6 + k * 0.7, gain=0.16, pan=-0.6 + 0.15 * k)
    for k in range(9):
        S(wood(1310 - 90 * k, 0.09), frame=cut + 1 + k * 0.7, gain=0.11, pan=0.6 - 0.15 * k)
    S(whoosh(0.4, 500, 2500), frame=cut - 7, gain=0.2)


for cut in (T.DOG, T.CAT, T.TURBO):
    clatter(cut)
# try 1
S(motor(0.6, 110, 60), frame=T.DOG + 1, gain=0.14, pan=-0.4)
S(beep(520), frame=T.DOG + 3, gain=0.25)
S(beep(780), frame=T.DOG + 6, gain=0.25)
S(chirp(500, 900, 0.12), frame=T.D_ARRIVE + 4, gain=0.22)
S(slide(300, 1100, 0.45), frame=T.D_FLIP, gain=0.2)
S(glock(hz('B5'), 0.6), frame=T.D_FLIPPED + 2, gain=0.28)
S(slide(1000, 320, 0.27), frame=T.D_UNFLIP, gain=0.18)
S(chirp(180, 420, 0.2, 'square'), frame=T.D_UNFLIP + 4, gain=0.07)
S(bell(hz('E5')), frame=T.D_DING, gain=0.45)
S(bell(hz('C5')), frame=T.D_DONG, gain=0.45)
S(creak(0.75), frame=T.D_CREAK, gain=0.85, pan=0.15)
S(glock(hz('C#6'), 0.6), frame=T.D_EYES, gain=0.17, pan=0.2)
S(wood(1800, 0.05), frame=T.D_BLINK + 1, gain=0.12, pan=0.2)
S(wood(1800, 0.05), frame=T.D_BLINK + 5, gain=0.12, pan=0.2)
S(bark(1.0, 0.36), frame=T.D_WOOF, gain=1.05, pan=0.15)
S(thud(0.6), frame=T.D_WOOF, gain=0.8)
S(cymbal(0.8), frame=T.D_WOOF, gain=0.2)
S(bark(1.18, 0.27), frame=T.D_WOOF2, gain=0.85, pan=0.2)
S(slide(350, 1500, 0.4), frame=T.D_WOOF + 2, gain=0.14, pan=-0.3)
S(slide(1400, 500, 0.33), frame=T.D_WOOF + 14, gain=0.14, pan=-0.3)
S(boing(190), frame=T.D_WOOF + 24, gain=0.35, pan=-0.3)
S(slurp(0.6), frame=T.D_LICK + 2, gain=0.55, pan=-0.2)
for k in range(3):
    S(voice([(0, 420), (0.1, 330)], [(0, 'a'), (0.1, 'u')], 0.11, 1.2, 0.5) * env(int(SR * .11), [(0, 0), (.02, 1), (.11, 0)]),
      frame=T.D_LICK + 2 + k * 3, gain=0.12, pan=0.3)


def wah(fr, notes, lens, gain):
    at = fr / 30
    for nt, d in zip(notes, lens):
        n_ = int(SR * d)
        x = osc(hz(nt) * (1 + 0.012 * np.sin(2 * np.pi * 6 * t_(d)[:n_])), shape='saw')
        x = sweep_bp(x, env(n_, [(0, 300), (0.1, 1300), (d, 450)]), 2.5) * 2 + 0.3 * lp(x, 600)
        sfx.add(x * env(n_, [(0, 0), (0.03, 1), (d - 0.06, 0.8), (d, 0)]), t=at, gain=gain)
        at += d * 0.95


wah(T.D_NOTNINE, ['D#3', 'D3'], [0.24, 0.55], 0.3)
# try 2
S(motor(0.65, 110, 60), frame=T.CAT + 2, gain=0.13, pan=-0.4)
for k, nt in enumerate(['E6', 'G6', 'B6']):
    S(glock(hz(nt), 0.6), frame=T.C_ARRIVE - 3 + k * 3, gain=0.14, pan=-0.3)
S(chirp(400, 800, 0.1), frame=T.C_ARRIVE - 2, gain=0.2)
S(thud(0.2), frame=T.C_PLACE + 6, gain=0.35, pan=-0.1)
S(wood(400), frame=T.C_PLACE + 6, gain=0.2)
S(motor(0.4, 70, 100), frame=T.C_PLACE + 11, gain=0.11, pan=-0.3)
S(chirp(900, 1500, 0.08), frame=T.C_PROUD + 2, gain=0.15, pan=-0.3)
S(wood(980), frame=T.C_TAP1, gain=0.6, pan=0.1)
S(thud(0.15), frame=T.C_TAP1, gain=0.25)
S(wood(1180), frame=T.C_TAP2, gain=0.7, pan=0.1)
S(thud(0.18), frame=T.C_TAP2, gain=0.3)
n_ = int(SR * 0.52)
scrape = sweep_bp(noise(0.52)[:n_], env(n_, [(0, 500), (0.52, 1900)]), 3) * (0.6 + 0.4 * np.sign(osc(34, 0.52))) * env(n_, [(0, 0), (.05, .7), (.47, 1), (.52, 0)])
S(scrape, frame=T.C_PUSH, gain=0.55)
S(slide(440, 660, 0.52, 0.05, 'tri'), frame=T.C_PUSH, gain=0.11)
S(whoosh(0.16, 800, 5000), frame=T.C_FLICK - 2, gain=0.35)
S(slide(1700, 380, 0.44), frame=T.C_FLICK, gain=0.24, pan=-0.1)
S(splash(), frame=T.C_SPLASH, gain=0.8, pan=-0.2)
for k, fr in enumerate((421, 427, 434, 443)):
    S(drop(700 + 130 * k), frame=fr, gain=0.22, pan=-0.4)
S(meow(), frame=T.C_MEOW, gain=0.55, pan=0.3)
# try 3
S(chirp(200, 700, 0.2, 'square'), frame=T.TURBO + 5, gain=0.1)
for k in range(2):
    S(wood(300 + 200 * k, 0.15), frame=T.T_DEPLOY + k * 4, gain=0.4, pan=(-1) ** k * 0.3)
    S(beep(150, 0.08), frame=T.T_DEPLOY + k * 4, gain=0.25)
S(whoosh(0.25, 600, 1800, 3), frame=T.T_DEPLOY, gain=0.2)
for fr, f in ((T.T_3, 660), (T.T_2, 660), (T.T_1, 990)):
    S(beep(f, 0.16), frame=fr, gain=0.42)
S(slide(90, 620, 1.2, 0.03, 'saw') * 0.6, frame=T.T_3, gain=0.12)
S(rocket(2.3, [(0, 0), (0.04, 1), (0.5, 0.8), (1.5, 0.55), (2.0, 0.3), (2.3, 0)]), frame=T.T_IGNITE, gain=0.55)
S(thud(0.6), frame=T.T_IGNITE, gain=0.9)
S(whoosh(0.9, 200, 4000), frame=T.T_LIFT - 4, gain=0.5)
for k, fr in enumerate((556, 561, 567, 574)):
    S(lp(noise(0.09), 900 - 140 * k) * ad(int(SR * .09), .002, 30), frame=fr, gain=0.9 - 0.14 * k)
    S(beep(110 - 14 * k, 0.07), frame=fr, gain=0.25)
S(chirp(880, 1100, 0.12), frame=T.T_UHOH, gain=0.2)
S(chirp(700, 330, 0.28), frame=T.T_UHOH + 5, gain=0.22)
S(beep(440, 0.07, 'sine'), frame=594, gain=0.3)
S(beep(440, 0.07, 'sine'), frame=601, gain=0.3)
S(slide(2000, 260, 1.33, 0.02), frame=T.T_FALL, gain=0.26)
S(whoosh(1.35, 300, 3000, 1.0), frame=T.T_FALL, gain=0.35)
scream = voice([(0, 620), (0.3, 700), (1.0, 430)], [(0, 'a'), (1.0, 'a')], 1.0, 1.4, 0.05, 0.06)
S(scream * env(len(scream), [(0, 0), (.05, 1), (.85, .8), (1.0, 0)]), frame=T.T_FALL + 5, gain=0.2)
# No. 9
S(crash(), frame=T.H_CRASH, gain=0.85)
S(boing(120, 0.6), frame=T.H_CRASH + 3, gain=0.25)
S(bell(hz('E5')), frame=T.H_DING, gain=0.36, pan=-0.2)
S(bell(hz('C5')), frame=T.H_DING + 7, gain=0.36, pan=-0.2)
S(boing(240, 0.4), frame=T.H_CRASH + 10, gain=0.3, pan=-0.3)
for k in range(5):
    S(chirp(2400 + 200 * (k % 2), 3200, 0.07, 'sine'), frame=T.H_CRASH + 5 + k * 3, gain=0.1, pan=(-1) ** k * 0.4)
S(creak(0.4) * 0.6, frame=T.H_DOOR, gain=0.4, pan=0.1)
S(whoosh(0.4, 300, 2000), frame=T.H_DOOR + 2, gain=0.15)
yay = voice([(0, 390), (0.12, 520), (0.4, 610)], [(0, 'i'), (0.08, 'e'), (0.2, 'a'), (0.3, 'e'), (0.42, 'i')], 0.45, 1.3)
S(yay * env(len(yay), [(0, 0), (.04, 1), (.35, .9), (.45, 0)]), frame=T.H_SEES, gain=0.34, pan=0.25)
S(whoosh(0.25, 500, 2500), frame=T.H_GRAB - 6, gain=0.2)
S(pop(330), frame=T.H_GRAB + 2, gain=0.5, pan=0.2)
S(pop(520), frame=T.H_PARTY, gain=0.7, pan=-0.7)
S(pop(440), frame=T.H_PARTY + 2, gain=0.7, pan=0.7)
S(hp(noise(1.2), 6000) * env(int(SR * 1.2), [(0, 0), (.02, 1), (.3, .35), (1.2, 0)]), frame=T.H_PARTY, gain=0.12)
for k, fr in enumerate((T.H_PARTY + 4, T.H_PARTY + 24, T.H_PARTY + 44)):
    S(chirp(600 + 120 * k, 1500 + 200 * k, 0.13), frame=fr, gain=0.18, pan=-0.3)
for k, fr in enumerate((T.H_PARTY + 2, T.H_PARTY + 20, T.H_PARTY + 38)):
    S(boing(330 + 40 * k, 0.25), frame=fr, gain=0.12, pan=0.3)


# the return
def syll(f0a, f0b, v1, v2, d=0.14):
    x = voice([(0, f0a), (d, f0b)], [(0, v1), (d, v2)], d, 1.3, 0.04)
    return x * env(len(x), [(0, 0), (.015, 1), (d - .04, .8), (d, 0)])


S(scratch(), frame=T.RETURN - 1, gain=0.8)
for k, (a, b, v1, v2, d) in enumerate([(400, 390, 'e', 'a', .13), (430, 420, 'a', 'i', .11), (380, 370, 'i', 'e', .11),
                                        (420, 390, 'o', 'u', .17), (410, 400, 'i', 'i', .1), (430, 620, 'i', 'e', .2)]):
    S(syll(a, b, v1, v2, d), frame=T.R_ASK + 1 + [0, 4, 8, 12, 18, 21][k], gain=0.3, pan=0.3)
for fr in (806, 816, 828):
    S(cricket(), frame=fr, gain=0.14, pan=0.5)
    S(cricket(), frame=fr + 3.5 * 1.8, gain=0.07, pan=-0.6)
S(wood(1800, 0.05), frame=T.R_PUSHIN + 22, gain=0.18)
# NOPE: a flat robot word on top of a low horn
nope = voice([(0, 150), (0.08, 165), (0.34, 112)], [(0, 'm'), (0.05, 'o'), (0.25, 'o'), (0.34, 'u')], 0.36, 0.9, 0.0, 0.0)
nope = np.round(nope * 7) / 7 * env(len(nope), [(0, 0), (.02, 1), (.3, .9), (.33, 0), (.36, 0)])
S(nope, frame=T.R_NOPE, gain=0.75)
S(lp(noise(0.03), 3000), frame=T.R_NOPE + 9.6, gain=0.5)
S(brass(hz('F2'), 0.5, 900), frame=T.R_NOPE, gain=0.8)
S(thud(0.35), frame=T.R_NOPE, gain=0.6)
for k in range(2):
    S(wood(300 + 200 * k, 0.15), frame=T.R_BLAST - 6 + k * 2, gain=0.4, pan=-0.3)
S(rocket(1.15, [(0, 0), (0.03, 1), (0.4, 0.7), (0.8, 0.25), (1.15, 0)]), frame=T.R_BLAST - 1, gain=0.6, pan=-0.2)
S(thud(0.4), frame=T.R_BLAST, gain=0.6)
S(slide(300, 2400, 0.7, 0.02), frame=T.R_BLAST, gain=0.2, pan=-0.3)
huh = syll(330, 470, 'u', 'a', 0.22)
S(huh, frame=T.R_BLAST + 8, gain=0.22, pan=0.4)
S(glock(hz('E7'), 0.6), frame=T.R_TWINKLE, gain=0.3, pan=-0.3)
S(glock(hz('B7'), 0.5), frame=T.R_TWINKLE + 3, gain=0.18, pan=-0.3)


# ------------------------------------------------------------------ mix
def reverb(x, wet, decay=0.55):
    n = int(SR * decay)
    ir = np.stack([rng.standard_normal(n), rng.standard_normal(n)], 1) * np.exp(-np.arange(n) / SR * 7.5)[:, None]
    ir = np.stack([lp(ir[:, 0], 5000), lp(ir[:, 1], 5000)], 1)
    ir /= np.sqrt((ir ** 2).sum(0))
    ir[:int(0.012 * SR)] = 0
    tail = np.stack([signal.fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], 1)
    return x + tail * wet


m = reverb(music.x, 0.16)
s = reverb(sfx.x, 0.12)
# duck the music under loud effects
lvl = np.abs(s).max(1)
win = int(0.01 * SR)
lvl = np.maximum.reduceat(lvl, np.arange(0, N, win))
g = np.ones_like(lvl)
cur = 0.0
for i, v in enumerate(lvl):
    cur = max(v, cur * 0.9)
    g[i] = 1.0 - 0.45 * min(1.0, cur / 0.6)
g = np.interp(np.arange(N), np.arange(len(g)) * win + win / 2, g)
mix = m * g[:, None] * 0.95 + s * 0.9
mix = np.stack([hp(mix[:, c], 35) for c in range(2)], 1)
mix = np.tanh(mix * 1.15) / np.tanh(1.15)
mix /= max(1e-9, np.abs(mix).max()) / 0.93
mix[:64] *= np.linspace(0, 1, 64)[:, None]
mix[-int(.04 * SR):] *= np.linspace(1, 0, int(.04 * SR))[:, None]

out = sys.argv[1] if len(sys.argv) > 1 else 'audio.wav'
with wave.open(out, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix * 32767).astype('<i2').tobytes())
# report
for a in range(0, 30, 2):
    seg_ = mix[a * SR:(a + 2) * SR]
    print('%2d-%2ds rms %.3f peak %.2f' % (a, a + 2, np.sqrt((seg_ ** 2).mean()), np.abs(seg_).max()))
