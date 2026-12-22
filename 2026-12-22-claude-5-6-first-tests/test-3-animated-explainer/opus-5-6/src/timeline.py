"""Single source of truth for timing. Imported by Blender, the audio synth and the compositor."""
import numpy as np
FPS = 30; DUR = 60.0; NF = 1800

def clamp(x, a=0.0, b=1.0): return np.minimum(np.maximum(x, a), b)
def lin(t, a, b): return clamp((np.asarray(t, float) - a) / (b - a))
def ss(t, a, b):  x = lin(t, a, b); return x*x*(3-2*x)
def ios(t, a, b): x = lin(t, a, b); return x*x*x*(x*(6*x-15)+10)
def eout(t, a, b): return 1-(1-lin(t, a, b))**3
def ein(t, a, b): return lin(t, a, b)**3
def back(t, a, b, s=1.5):
    x = lin(t, a, b)-1; return x*x*((s+1)*x+s)+1
def mix(a, b, k): return a+(b-a)*k

# ---- grid: 96 bpm, one bar = 2.5 s, 24 bars
BEAT = .625
# ---- shots (seconds)
A1 = (0.0, 10.0)      # cabin
B  = (10.0, 35.0)     # air beads, then copy / flip / add
C  = (35.0, 47.5)     # inside the ear cup
A2 = (47.5, 60.0)     # cabin again
CUTS = [10.0, 35.0, 47.5]
WIPE = 0.38           # half length of the wave wipe

# ---- cues
CLICK1 = 5.0
SLOW = (12.6, 13.2); FAST = (17.0, 17.8); HUM = (17.6, 20.2)
DRAW = (15.0, 16.8)
TO_ROWS = (20.0, 21.2)
COPY = (22.5, 23.4)
FLIP = (25.0, 26.9)
OFF = (29.375, 29.6); ON = (31.25, 31.45)
MERGE = (32.1, 33.2)
STEP1, STEP2, STEP3 = 37.5, 40.0, 42.5
ANC3 = (42.8, 43.5)
CLICK4 = 48.75
DING = 50.625
MUSIC = 52.5

def copy_coef(t):
    """What the added copy is multiplied by in shot B: 0 none, +1 in step, -1 flipped."""
    t = np.asarray(t, float)
    c = ss(t, *COPY) * np.cos(np.pi*ios(t, *FLIP))
    return c * (1 - ss(t, *OFF) + ss(t, *ON))
def flip_angle(t): return np.pi*ios(t, *FLIP)
def copy_present(t): return ss(t, *COPY)*(1 - ss(t, *OFF) + ss(t, *ON))

def anc(t, shot):
    """0 = noise reaches the ear, 1 = cancelled."""
    return ss(t, *{'A1': (CLICK1, CLICK1+.7), 'C': ANC3, 'A2': (CLICK4, CLICK4+.6)}[shot])

# ---- shot B: time warp + source chirp for the pushed air
_g = np.arange(8.75, 22.5, 1/600)
_rate = 1 - .93*ss(_g, *SLOW) + .93*ss(_g, *FAST)
_tau = np.concatenate([[0], np.cumsum(_rate[:-1])/600])
_f = .8 + 2.2*ss(_g, HUM[0], HUM[1])
_ph = np.concatenate([[0], np.cumsum((_f*_rate)[:-1])/600])*2*np.pi
def tau(t): return np.interp(t, _g, _tau)
def src_phase(tt):  # source phase as a function of warped time
    return np.interp(tt, _tau, _ph, left=None) + np.minimum(np.asarray(tt)-0, 0)*2*np.pi*.8
def src_freq(tt): return np.interp(tt, _tau, _f)
AIR_C = 2.9  # units per warped second

def irregular(u):
    """Hum-like wave, peak about 1. Irregular so that flipping it is visibly not the same as sliding it."""
    return (.60*np.sin(u) + .34*np.sin(1.71*u+1.1) + .17*np.sin(2.63*u+2.6))/.98
