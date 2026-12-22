"""A chunky rounded display face, drawn entirely from strokes defined here.
Glyph space: cap height 6 units, y down. Each glyph = (advance width, [polylines]); 1-point line = dot."""
import math
from PIL import Image, ImageDraw, ImageFilter, ImageChops


def arc(cx, cy, rx, ry, a0, a1, n=14):
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


O_ = arc(2.1, 2.1, 2.1, 2.1, 180, 360) + arc(2.1, 3.9, 2.1, 2.1, 0, 180) + [(0, 2.1)]
C_ = [(3.8, 1.15)] + arc(2.1, 2.1, 2.1, 2.1, 325, 180) + arc(2.1, 3.9, 2.1, 2.1, 180, 35)
P_ = [(0, 6), (0, 0), (2, 0)] + arc(2, 1.7, 1.75, 1.7, 270, 450) + [(0, 3.4)]
SIX = [(3.15, 0.15), (1.9, 0.3), (0.85, 1.25), (0.2, 2.7), (0, 4.2)]
SIX_LOOP = arc(1.85, 4.15, 1.85, 1.85, 180, 540, 26)

G = {
    'A': (4, [[(0, 6), (0, 2.2)] + arc(2, 2.2, 2, 2.2, 180, 360) + [(4, 6)], [(0, 3.9), (4, 3.9)]]),
    'B': (3.7, [[(0, 0), (0, 6)], [(0, 0), (1.9, 0)] + arc(1.9, 1.45, 1.55, 1.45, 270, 450) + [(0, 2.9)],
                [(0, 2.9), (2.1, 2.9)] + arc(2.1, 4.45, 1.6, 1.55, 270, 450) + [(0, 6)]]),
    'C': (3.9, [C_]),
    'D': (4, [[(0, 0), (0, 6)], [(0, 0), (1.6, 0)] + arc(1.6, 2.4, 2.4, 2.4, 270, 360) + arc(1.6, 3.6, 2.4, 2.4, 0, 90) + [(0, 6)]]),
    'E': (3.3, [[(3.3, 0), (0, 0), (0, 6), (3.3, 6)], [(0, 2.9), (2.7, 2.9)]]),
    'F': (3.3, [[(3.3, 0), (0, 0), (0, 6)], [(0, 2.9), (2.7, 2.9)]]),
    'G': (4.1, [C_ + [(4.1, 4.6), (4.1, 3.4), (2.5, 3.4)]]),
    'H': (3.9, [[(0, 0), (0, 6)], [(3.9, 0), (3.9, 6)], [(0, 3), (3.9, 3)]]),
    'I': (0, [[(0, 0), (0, 6)]]),
    'J': (3, [[(3, 0), (3, 4.4)] + arc(1.5, 4.4, 1.5, 1.6, 0, 170)]),
    'K': (3.8, [[(0, 0), (0, 6)], [(3.6, 0), (0.1, 3.5)], [(1.4, 2.4), (3.8, 6)]]),
    'L': (3.2, [[(0, 0), (0, 6), (3.2, 6)]]),
    'M': (5, [[(0, 6), (0, 0), (2.5, 3.3), (5, 0), (5, 6)]]),
    'N': (4, [[(0, 6), (0, 0), (4, 6), (4, 0)]]),
    'O': (4.2, [O_]),
    'P': (3.75, [P_]),
    'Q': (4.3, [O_, [(2.6, 4.2), (4.5, 6.3)]]),
    'R': (3.8, [P_, [(1.7, 3.4), (3.8, 6)]]),
    'S': (3.6, [[(3.35, 0.85), (2.7, 0.15), (1.8, 0), (0.9, 0.15), (0.2, 0.8), (0.05, 1.55), (0.25, 2.3), (0.95, 2.75),
                 (2.65, 3.25), (3.35, 3.7), (3.6, 4.45), (3.45, 5.2), (2.75, 5.85), (1.8, 6), (0.85, 5.85), (0.1, 5.15)]]),
    'T': (3.9, [[(0, 0), (3.9, 0)], [(1.95, 0), (1.95, 6)]]),
    'U': (3.9, [[(0, 0), (0, 4)] + arc(1.95, 4, 1.95, 2, 180, 0) + [(3.9, 0)]]),
    'V': (4.2, [[(0, 0), (2.1, 6), (4.2, 0)]]),
    'W': (5.8, [[(0, 0), (1.4, 6), (2.9, 1.8), (4.4, 6), (5.8, 0)]]),
    'X': (3.9, [[(0, 0), (3.9, 6)], [(3.9, 0), (0, 6)]]),
    'Y': (4, [[(0, 0), (2, 3), (4, 0)], [(2, 3), (2, 6)]]),
    'Z': (3.7, [[(0, 0), (3.7, 0), (0, 6), (3.7, 6)]]),
    'o': (2.8, [arc(1.4, 4.45, 1.4, 1.55, 0, 360, 22)]),
    's': (2.6, [[(2.4, 3.3), (1.4, 2.95), (0.4, 3.2), (0.15, 3.85), (0.6, 4.35), (2, 4.65), (2.5, 5.2), (2.2, 5.8), (1.2, 6), (0.1, 5.65)]]),
    '0': (3.7, [arc(1.85, 1.95, 1.85, 1.95, 180, 360) + arc(1.85, 4.05, 1.85, 1.95, 0, 180) + [(0, 1.95)]]),
    '1': (2.3, [[(0, 1.3), (1.6, 0), (1.6, 6)]]),
    '2': (3.6, [[(0.15, 1.35), (0.55, 0.45), (1.4, 0), (2.35, 0), (3.2, 0.5), (3.5, 1.4), (3.3, 2.35), (2.5, 3.3), (0, 6), (3.6, 6)]]),
    '3': (3.6, [[(0.2, 0.6), (1.2, 0), (2.4, 0), (3.3, 0.7), (3.35, 2), (2.5, 2.85), (1.4, 3)],
                [(2.5, 2.95), (3.45, 3.7), (3.6, 4.9), (2.8, 5.85), (1.4, 6), (0.1, 5.35)]]),
    '6': (3.7, [SIX, SIX_LOOP]),
    '9': (3.7, [[(3.7 - x, 6 - y) for x, y in SIX], [(3.7 - x, 6 - y) for x, y in SIX_LOOP]]),
    '#': (4.2, [[(1.5, 0.3), (0.8, 5.7)], [(3.4, 0.3), (2.7, 5.7)], [(0.2, 1.9), (4.2, 1.9)], [(0, 4.1), (4, 4.1)]]),
    '.': (0.2, [[(0.1, 6)]]),
    ',': (0.4, [[(0.35, 5.8), (0, 7)]]),
    '!': (0.2, [[(0.1, 0), (0.1, 3.9)], [(0.1, 6)]]),
    '?': (3.3, [[(0, 1.3), (0.4, 0.4), (1.3, 0), (2.2, 0), (3.05, 0.55), (3.3, 1.45), (2.9, 2.45), (1.8, 3.15), (1.65, 4.05)], [(1.65, 6)]]),
    "'": (0.3, [[(0.3, 0), (0.1, 1.5)]]),
    '-': (2, [[(0, 3.2), (2, 3.2)]]),
    ' ': (1.7, []),
}
WEIGHT = 1.38
TRACK = 0.55


def measure(text, track=TRACK):
    w = 0
    for i, ch in enumerate(text):
        w += G[ch][0] + WEIGHT + (track if i else 0)
    return w


def _stroke(d, pts, width, fill):
    r = width / 2
    if len(pts) > 1:
        d.line(pts, fill=fill, width=int(round(width)), joint='curve')
    for x, y in pts:
        d.ellipse((x - r, y - r, x + r, y + r), fill=fill)


def _mask(size, text, u, ox, oy, width, track, dx=0.0, dy=0.0, ss=3):
    m = Image.new('L', (size[0] * ss, size[1] * ss), 0)
    d = ImageDraw.Draw(m)
    x = ox + WEIGHT * u / 2
    for i, ch in enumerate(text):
        adv, lines = G[ch]
        for line in lines:
            _stroke(d, [((x + px * u + dx) * ss, (oy + py * u + dy) * ss) for px, py in line], width * ss, 255)
        x += (adv + WEIGHT + track) * u
    return m.resize(size, Image.LANCZOS)


def _hex(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


_cache = {}


def sprite(text, cap, top='#ffffff', bottom=None, outline='#161436', ow=None, shadow=True, max_w=None, track=TRACK, gloss=True):
    """RGBA image of one line with outline, drop shadow and a glossy highlight.
    cap = capital height in pixels (shrunk automatically to fit max_w)."""
    key = (text, cap, top, bottom, outline, ow, shadow, max_w, track, gloss)
    if key in _cache:
        return _cache[key]
    u = cap / 6.0
    if max_w:
        need = measure(text, track) * u + 2 * (ow if ow is not None else cap * 0.15)
        if need > max_w:
            u *= max_w / need
            cap = u * 6
    ow = ow if ow is not None else cap * 0.15
    pad = int(ow + cap * 0.22) + 4
    W = int(measure(text, track) * u + 2 * pad)
    H = int((7.1 + WEIGHT) * u + 2 * pad)
    oy = pad + WEIGHT * u / 2
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    om = _mask((W, H), text, u, pad, oy, WEIGHT * u + 2 * ow, track)
    if shadow:
        sh = Image.new('L', (W, H), 0)
        sh.paste(om, (0, int(cap * 0.11)))
        layer = Image.new('RGBA', (W, H), (8, 6, 30, 0))
        layer.putalpha(sh.point(lambda v: int(v * 0.55)))
        out.alpha_composite(layer)
    layer = Image.new('RGBA', (W, H), _hex(outline) + (0,))
    layer.putalpha(om)
    out.alpha_composite(layer)
    fm = _mask((W, H), text, u, pad, oy, WEIGHT * u, track)
    c0, c1 = _hex(top), _hex(bottom or top)
    grad = Image.new('RGBA', (1, H))
    y0, y1 = oy, oy + 6 * u
    for y in range(H):
        t = min(1.0, max(0.0, (y - y0) / (y1 - y0)))
        grad.putpixel((0, y), tuple(int(a + (b - a) * t) for a, b in zip(c0, c1)) + (255,))
    grad = grad.resize((W, H))
    grad.putalpha(fm)
    out.alpha_composite(grad)
    # gloss: a thin bright stroke nudged up-left, kept inside the letter
    gm = _mask((W, H), text, u, pad, oy, WEIGHT * u * 0.22, track, dx=-u * 0.2, dy=-u * 0.24)
    gm = ImageChops.multiply(gm, fm)
    gl = Image.new('RGBA', (W, H), (255, 255, 255, 0))
    gl.putalpha(gm.point(lambda v: int(v * 0.5) if gloss else 0))
    out.alpha_composite(gl)
    _cache[key] = out
    return out
