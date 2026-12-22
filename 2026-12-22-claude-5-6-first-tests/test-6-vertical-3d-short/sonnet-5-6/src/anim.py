"""Tiny keyframe / easing toolkit shared by the 3D choreography and the 2D overlay."""
import math


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def lin(t): return t
def io(t): return t * t * (3 - 2 * t)
def out(t): return 1 - (1 - t) ** 3
def inn(t): return t ** 3
def inq(t): return t * t
def outq(t): return 1 - (1 - t) ** 2


def back(t, s=2.0):
    t -= 1
    return t * t * ((s + 1) * t + s) + 1


def elastic(t):
    if t <= 0 or t >= 1:
        return clamp(t)
    return 2 ** (-9 * t) * math.sin((t * 10 - .75) * 2.094) + 1


def seg(f, a, b, e=io):
    return e(clamp((f - a) / max(1e-6, b - a)))


def lerp(a, b, t):
    if isinstance(a, (tuple, list)):
        return tuple(x + (y - x) * t for x, y in zip(a, b))
    return a + (b - a) * t


def kf(f, *keys):
    """keys: (frame, value[, ease]) - ease shapes the segment that ends at that key."""
    if f <= keys[0][0]:
        return keys[0][1]
    for i in range(1, len(keys)):
        if f <= keys[i][0]:
            k0, k1 = keys[i - 1], keys[i]
            e = k1[2] if len(k1) > 2 else io
            return lerp(k0[1], k1[1], seg(f, k0[0], k1[0], e))
    return keys[-1][1]


def hop(f, a, b, h):
    if f < a or f > b:
        return 0.0
    t = (f - a) / (b - a)
    return 4 * h * t * (1 - t)


def pulse(f, a, dur):
    if f < a or f > a + dur:
        return 0.0
    return math.sin(math.pi * (f - a) / dur)


def wob(f, a, period=8, decay=10):
    """Damped wobble starting at frame a, in -1..1."""
    if f < a:
        return 0.0
    t = f - a
    return math.sin(t / period * 2 * math.pi) * math.exp(-t / decay)


def shake(f, a, dur, amp):
    if f < a or f > a + dur:
        return (0.0, 0.0)
    k = amp * (1 - (f - a) / dur) ** 1.5
    return (k * math.sin(f * 2.9 + 1.0), k * math.sin(f * 3.7 + 0.3))
