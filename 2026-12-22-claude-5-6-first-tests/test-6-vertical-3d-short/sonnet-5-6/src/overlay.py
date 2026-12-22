"""2D finishing pass: glow/vignette, captions, comic effects, transitions.
usage: python3 overlay.py RENDER_DIR OUT_DIR [frames]"""
import sys, os, json, math, random
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance
from scipy.ndimage import gaussian_filter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import font
import timeline as T
from anim import clamp, seg, back, out, inn, io, lin, wob

W, H = T.W, T.H
WHT = ('#ffffff', '#dbe3ff')
YEL = ('#fff06a', '#ffa91c')
RED = ('#ff9a86', '#ff3150')
GRN = ('#e2ff86', '#3fd86a')
NAVY = '#161436'

# (start, end, y of first line, [(text, cap height, colours, extra delay)], style)
CAPTIONS = [
    (-12, 37, 330, [('LAST PARCEL', 128, YEL, 0), ('OF THE NIGHT!', 108, WHT, 0)], ''),
    (40, 61, 320, [('GOING TO', 96, WHT, 0), ('DOOR No.9', 148, YEL, 5)], ''),
    (T.I_EASY, 80, 380, [('EASY.', 185, GRN, 0)], ''),
    (103, 125, 390, [('IS THAT A 9?', 110, WHT, 0)], ''),
    (T.D_FLIPPED + 1, 149, 390, [('YEP. A NINE!', 118, YEL, 0)], ''),
    (170, 202, 400, [('HELLO?', 96, WHT, 0)], 'creep'),
    (T.D_NOTNINE, 269, 370, [('THAT WAS', 104, WHT, 0), ('A SIX.', 168, RED, 7)], ''),
    (283, 313, 348, [('TWO 9s?', 112, YEL, 0), ('EVEN BETTER!', 86, WHT, 9)], ''),
    (317, 335, 355, [('NAILED IT.', 128, GRN, 0)], ''),
    (350, 401, 345, [("DON'T YOU", 116, WHT, 0), ('DARE.', 168, RED, 24)], ''),
    (425, 448, 350, [('THE CAT', 108, WHT, 0), ('DARED.', 164, RED, 7)], ''),
    (455, 508, 350, [('TURBO MODE!', 128, YEL, 0)], 'pulse'),
    (543, 570, 370, [('TOO MUCH', 120, WHT, 0), ('TURBO!!', 164, RED, 6)], 'shake'),
    (T.T_UHOH, 611, 400, [('...UH OH.', 112, WHT, 0)], 'creep'),
    (615, 644, 380, [('AAAAAAH!', 150, YEL, 0)], 'shake'),
    (T.H_REVEAL + 2, 698, 255, [('WAIT...', 100, WHT, 0), ('No.9?!', 190, YEL, 8)], ''),
    (T.H_PARTY + 1, 778, 380, [('DELIVERED!', 170, GRN, 0)], 'pulse'),
    (T.R_NOPE + 1, 866, 390, [('NOPE.', 230, RED, 0)], 'slam'),
    (873, 990, 390, [('SHIFT OVER.', 128, WHT, 0)], ''),
]
BADGES = [(90, 262, 'TRY #1', 180), (276, 446, 'TRY #2', 160), (453, 641, 'TRY #3', 165)]
# (start, end, text, x, y, cap, colours, burst fill)
BURSTS = [
    (T.D_WOOF, 231, 'WOOF!!', 560, 470, 210, RED, '#ffe14a'),
    (T.C_SPLASH, 423, 'SPLASH!', 540, 390, 170, WHT, '#2f8cff'),
    (T.T_IGNITE + 1, 537, 'FWOOSH!', 540, 400, 160, YEL, '#ff4a2e'),
    (T.H_CRASH, 668, 'CRASH!', 540, 430, 200, WHT, '#ff5a2e'),
]
# small sound words: (start, end, text, anchor, dx, dy, cap, colours, tilt)
POPS = [
    (T.D_DING, 172, 'DING', 'bell', -130, -230, 78, YEL, 10),
    (T.D_DONG, 174, 'DONG', 'bell', 60, -120, 78, YEL, -8),
    (T.D_WOOF2, 231, 'WOOF!', 'dog', 40, -60, 100, WHT, -12),
    (T.D_LICK + 4, 252, 'SLURP', 'robot', -10, 330, 92, ('#ffd0e4', '#ff6fae'), -9),
    (T.C_TAP1, 362, 'TAP', 'parcel', -20, -190, 74, WHT, 10),
    (T.C_TAP2, 376, 'TAP', 'parcel', 60, -250, 86, WHT, -10),
    (T.C_PUSH + 4, 392, 'SHOOOVE', 'parcel', 0, 215, 66, WHT, 5),
    (T.C_MEOW + 1, 446, 'MEOW.', 'cat', 30, -230, 70, YEL, -8),
    (T.H_DING + 1, 684, 'DING DONG!', 'bell', 470, -170, 70, YEL, -7),
]
WIPES = [T.DOG, T.CAT, T.TURBO]
FLASHES = [(T.D_WOOF, .55), (T.T_IGNITE, .7), (T.H_CRASH, .8), (T.R_BLAST, .4)]


def paste(cv, sp, cx, cy, scale=1.0, angle=0.0, alpha=1.0):
    if scale <= 0.02 or alpha <= 0.01:
        return
    im = sp
    if abs(scale - 1) > 0.004:
        im = im.resize((max(1, int(sp.width * scale)), max(1, int(sp.height * scale))), Image.BICUBIC)
    if abs(angle) > 0.05:
        im = im.rotate(angle, Image.BICUBIC, expand=True)
    if alpha < 0.999:
        im = im.copy()
        im.putalpha(im.getchannel('A').point(lambda v: int(v * alpha)))
    layer = Image.new('RGBA', cv.size, (0, 0, 0, 0))
    layer.paste(im, (int(cx - im.width / 2), int(cy - im.height / 2)))
    cv.alpha_composite(layer)


def envelope(f, a, b, pop=7, leave=4):
    s = back(seg(f, a, a + pop, lin), 2.4) * 0.7 + 0.3 if f < a + pop else 1.0
    al = seg(f, a, a + 3, lin)
    if f > b - leave:
        k = seg(f, b - leave, b + 1, lin)
        s *= 1 - 0.3 * k
        al *= 1 - k
    return s, al


def caption(cv, f, a, b, y, lines, style):
    if not (a <= f <= b):
        return
    cy = y
    prev = None
    for i, (text, cap, col, delay) in enumerate(lines):
        if prev is not None:
            cy += prev * 0.72 + cap * 0.72 + 14
        prev = cap
        st = a + delay
        if f < st:
            continue
        sp = font.sprite(text, cap, col[0], col[1], max_w=990)
        s, al = envelope(f, st, b)
        ang = 3.5 * wob(f, st, 9, 5) * (1 if i % 2 else -1)
        dx = dy = 0.0
        if style == 'pulse':
            s *= 1 + 0.045 * math.sin((f - st) * 0.55)
        if style == 'shake':
            dx, dy = 9 * math.sin(f * 2.3 + i), 9 * math.sin(f * 3.1 + i * 2)
        if style == 'creep':
            s *= 0.9 + 0.13 * seg(f, st, b, lin)
        if style == 'slam':
            s = 1 + 0.9 * (1 - seg(f, st, st + 4, out)) + 0.07 * wob(f, st + 4, 7, 4)
            al = seg(f, st, st + 2, lin) * (1 - seg(f, b - 3, b + 1, lin))
            dx = 14 * wob(f, st + 4, 3, 4)
        paste(cv, sp, W / 2 + dx, cy + dy, s, ang, al)


def badge_sprite(text):
    sp = font.sprite(text, 62, '#ffffff', '#ffffff', ow=8, shadow=False)
    w, h = sp.width + 70, 118
    S = 3
    im = Image.new('RGBA', ((w + 20) * S, (h + 30) * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((10 * S, 22 * S, (w + 10) * S, (h + 22) * S), radius=56 * S, fill=(8, 6, 30, 120))
    d.rounded_rectangle((10 * S, 10 * S, (w + 10) * S, (h + 10) * S), radius=56 * S, fill=(255, 255, 255, 255))
    d.rounded_rectangle((18 * S, 18 * S, (w + 2) * S, (h + 2) * S), radius=50 * S, fill=(255, 63, 86, 255))
    im = im.resize((w + 20, h + 30), Image.LANCZOS)
    im.alpha_composite(sp, ((im.width - sp.width) // 2, (h + 20 - sp.height) // 2 + 2))
    return im


def badge(cv, f, a, b, text, y):
    if not (a <= f <= b) or any(bu[0] <= f <= bu[1] for bu in BURSTS):
        return
    s, al = envelope(f, a, b, 8, 5)
    paste(cv, badge_sprite(text), W / 2, y, s, 2.2 * math.sin((f - a) * 0.12), al)


def star_poly(cx, cy, rx, ry, spikes, seed, inner=0.72):
    rng = random.Random(seed)
    pts = []
    for i in range(spikes * 2):
        a = i / (spikes * 2) * 2 * math.pi
        k = rng.uniform(0.98, 1.2) if i % 2 == 0 else inner * rng.uniform(0.95, 1.08)
        pts.append((cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k))
    return pts


def burst(cv, f, a, b, text, x, y, cap, col, fill):
    if not (a <= f <= b):
        return
    sp = font.sprite(text, cap, col[0], col[1], max_w=840)
    s, al = envelope(f, a, b, 5, 4)
    rx, ry = sp.width * 0.60, sp.height * 0.90
    S = 2
    size = (int(rx * 3) * S, int(ry * 3) * S)
    im = Image.new('RGBA', size, (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = size[0] / 2, size[1] / 2
    seed = len(text) * 7 + (f - a) // 3
    d.polygon(star_poly(cx, cy + 16 * S, rx * 1.06 * S, ry * 1.08 * S, 15, seed), fill=(8, 6, 30, 110))
    d.polygon(star_poly(cx, cy, rx * 1.07 * S, ry * 1.09 * S, 15, seed), fill=(22, 20, 54, 255))
    d.polygon(star_poly(cx, cy, rx * S, ry * S, 15, seed), fill=(255, 255, 255, 255))
    d.polygon(star_poly(cx, cy, rx * 0.89 * S, ry * 0.86 * S, 15, seed), fill=font._hex(fill) + (255,))
    im = im.resize((size[0] // S, size[1] // S), Image.LANCZOS)
    im.alpha_composite(sp, ((im.width - sp.width) // 2, (im.height - sp.height) // 2))
    jx, jy = 8 * math.sin(f * 2.6), 8 * math.sin(f * 3.4)
    paste(cv, im, x + jx, y + jy, s, -6 + 2 * math.sin(f * 0.9), al)


def pop(cv, f, anchors, a, b, text, key, dx, dy, cap, col, tilt):
    if not (a <= f <= b) or key not in anchors:
        return
    sp = font.sprite(text, cap, col[0], col[1])
    x, y = anchors[key][0] + dx, anchors[key][1] + dy
    x = clamp(x, sp.width / 2 + 20, W - sp.width / 2 - 20)
    y = clamp(y, 250, 1500)
    s, al = envelope(f, a, b, 6, 4)
    paste(cv, sp, x, y - (f - a) * 1.2, s, tilt, al)


def bubble(cv, f, anchors):
    a, b = T.R_ASK, T.R_NOPE - 1
    if not (a <= f <= b):
        return
    S = 2
    w, h = 800, 330
    l1 = font.sprite('CAN I', 96, NAVY, '#2a2766', outline=NAVY, ow=1, shadow=False, gloss=False)
    l2 = font.sprite('RETURN IT?', 112, '#ff3f56', '#d81f45', outline=NAVY, ow=7, shadow=False)
    bx, by = 540, 440
    kx, ky = anchors.get('kid', (900, 900, 1))[:2]
    tx, ty = clamp(kx - 50, 620, 990), clamp(ky - 70, by + h / 2 + 90, 1050)
    im = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    def body(off, grow, fill):
        d.polygon([((bx + 110 - grow) * S, (by + h / 2 - 30 + off) * S), ((bx + 280 + grow) * S, (by + h / 2 - 30 + off) * S),
                   ((tx + grow * .3) * S, (ty + grow + off) * S)], fill=fill)
        d.rounded_rectangle(((bx - w / 2 - grow) * S, (by - h / 2 - grow + off) * S,
                             (bx + w / 2 + grow) * S, (by + h / 2 + grow + off) * S), radius=(96 + grow) * S, fill=fill)
    body(16, 12, (8, 6, 30, 100))
    body(0, 12, (22, 20, 54, 255))
    body(0, 0, (255, 255, 255, 255))
    im = im.resize((W, H), Image.LANCZOS)
    im.alpha_composite(l1, (int(bx - l1.width / 2), int(by - 70 - l1.height / 2)))
    im.alpha_composite(l2, (int(bx - l2.width / 2), int(by + 62 - l2.height / 2)))
    s, al = envelope(f, a, b, 7, 3)
    # pop from the speaker's side
    sm = im.resize((int(W * s), int(H * s)), Image.BICUBIC)
    layer = Image.new('RGBA', cv.size, (0, 0, 0, 0))
    layer.paste(sm, (int(tx * (1 - s)), int(ty * (1 - s))))
    if al < 1:
        layer.putalpha(layer.getchannel('A').point(lambda v: int(v * al)))
    cv.alpha_composite(layer)


def magnifier(cv, f):
    """What the robot 'sees' while its head is upside down: the 6 turning into a 9."""
    a, b = T.D_FLIP - 2, T.D_UNFLIP + 4
    if not (a <= f <= b):
        return
    flip = seg(f, T.D_FLIP, T.D_FLIPPED, io)
    R = 168
    S = 2
    size = (R * 2 + 60) * S
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = size / 2
    d.ellipse((c - (R + 16) * S, c - (R + 4) * S, c + (R + 16) * S, c + (R + 28) * S), fill=(8, 6, 30, 110))
    d.ellipse((c - (R + 14) * S, c - (R + 14) * S, c + (R + 14) * S, c + (R + 14) * S), fill=(255, 255, 255, 255))
    d.ellipse((c - R * S, c - R * S, c + R * S, c + R * S), fill=(24, 28, 68, 255))
    dig = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    g = ImageDraw.Draw(dig)
    six = ['00110', '01000', '10000', '11110', '10001', '10001', '01110']
    px = 30 * S
    for r, row in enumerate(six):
        for k, v in enumerate(row):
            if v == '1':
                x0, y0 = c + (k - 2.5) * px, c + (r - 3.5) * px
                g.rounded_rectangle((x0 + 2, y0 + 2, x0 + px - 2, y0 + px - 2), radius=6 * S, fill=(255, 226, 122, 255))
    im.alpha_composite(dig.rotate(-180 * flip, Image.BICUBIC, center=(c, c)))
    im = im.resize((size // S, size // S), Image.LANCZOS)
    tag = font.sprite('ROBOT VIEW', 40, '#8ff8ff', '#4ad8ff', ow=9)
    s, al = envelope(f, a, b, 7, 4)
    paste(cv, im, 815, 1335, s, 0, al)
    paste(cv, tag, 815, 1335 + (R + 52) * s, s, 0, al)


def speed_lines(cv, f, a, b, direction, strength):
    if not (a <= f <= b):
        return
    k = min(seg(f, a, a + 8, lin), 1 - seg(f, b - 8, b, lin)) * strength
    if k <= 0.01:
        return
    im = Image.new('RGBA', (W // 2, H // 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    rng = random.Random(21)
    for i in range(44):
        side = rng.random()
        x = rng.uniform(0, 160) if side < 0.45 else rng.uniform(380, 540) if side < 0.9 else rng.uniform(0, 540)
        ln = rng.uniform(70, 260)
        sp = rng.uniform(55, 110)
        y = (rng.uniform(0, 1300) + direction * sp * f) % (960 + 2 * ln) - ln
        al = int(rng.uniform(70, 170) * k)
        wdt = rng.choice([2, 2, 3, 4])
        d.line((x, y, x, y + ln), fill=(230, 238, 255, al), width=wdt)
    cv.alpha_composite(im.resize((W, H), Image.BILINEAR))


def wipe(cv, f, cut):
    n = 7
    if not (cut - n <= f <= cut + n):
        return
    S = 2
    tile = 180
    im = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cols = [(255, 127, 46), (255, 210, 63), (62, 72, 150)]
    for r in range(11):
        for c in range(6):
            delay = (c + r) / 15.0
            if f < cut:
                s = clamp((f - (cut - n)) / (n - 1) * 2 - delay)
            else:
                s = 1 - clamp((f - cut - 1) / (n - 1) * 2 - delay)
            if s <= 0:
                continue
            cx, cy = (c + .5) * tile, (r + .5) * tile
            h = tile * s / 2 + (2 if s >= 1 else 0)
            base = cols[(c + r) % 3]
            dark = tuple(int(v * 0.68) for v in base)
            light = tuple(min(255, int(v * 1.12 + 14)) for v in base)
            d.rounded_rectangle(((cx - h) * S, (cy - h) * S, (cx + h) * S, (cy + h) * S), radius=20 * s * S, fill=dark + (255,))
            d.rounded_rectangle(((cx - h) * S, (cy - h) * S, (cx + h) * S, (cy + h * 0.82) * S), radius=20 * s * S, fill=base + (255,))
            rr = h * 0.46
            d.ellipse(((cx - rr) * S, (cy - rr + h * .04) * S, (cx + rr) * S, (cy + rr + h * .04) * S), fill=dark + (255,))
            d.ellipse(((cx - rr) * S, (cy - rr - h * .08) * S, (cx + rr) * S, (cy + rr - h * .08) * S), fill=light + (255,))
    cv.alpha_composite(im.resize((W, H), Image.LANCZOS))


_vig = None


def finish(img):
    """Glow around lights, gentle vignette, a little extra colour."""
    global _vig
    a = np.asarray(img, dtype=np.float32) / 255.0
    sm = np.asarray(img.resize((W // 4, H // 4), Image.BOX), dtype=np.float32) / 255.0
    lum = sm @ np.array([0.3, 0.55, 0.15], dtype=np.float32)
    bright = sm * (np.clip(lum - 0.62, 0, 1) / 0.38)[..., None]
    glow = gaussian_filter(bright, (5, 5, 0)) * 0.6 + gaussian_filter(bright, (16, 16, 0)) * 0.55
    glow = np.asarray(Image.fromarray((np.clip(glow, 0, 1) * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR),
                      dtype=np.float32) / 255.0
    a = 1 - (1 - a) * (1 - glow * 0.55)
    if _vig is None:
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        r = np.sqrt(((xx - W / 2) / (W * 0.78)) ** 2 + ((yy - H * 0.5) / (H * 0.68)) ** 2)
        _vig = (1 - 0.26 * np.clip(r - 0.45, 0, 1) ** 1.4)[..., None]
    a = a * _vig
    out_ = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    return ImageEnhance.Color(out_).enhance(1.08)


def compose(job):
    f, src, dst = job
    img = Image.open(os.path.join(src, 'f%04d.png' % f)).convert('RGB')
    if img.size != (W, H):
        img = img.resize((W, H), Image.LANCZOS)
    with open(os.path.join(src, 'a%04d.json' % f)) as fh:
        anchors = json.load(fh)
    cv = finish(img).convert('RGBA')
    speed_lines(cv, f, T.T_LIFT + 2, T.T_SPUTTER + 4, 1, 1.0)
    speed_lines(cv, f, T.T_FALL + 4, T.HOME + 4, -1, 1.0)
    for at, k in FLASHES:
        if at <= f < at + 5:
            cv.alpha_composite(Image.new('RGBA', (W, H), (255, 244, 220, int(255 * k * (1 - (f - at) / 5) ** 2))))
    magnifier(cv, f)
    for c in CAPTIONS:
        caption(cv, f, *c)
    for bd in BADGES:
        badge(cv, f, *bd)
    for bu in BURSTS:
        burst(cv, f, *bu)
    for p in POPS:
        pop(cv, f, anchors, *p)
    bubble(cv, f, anchors)
    for cut in WIPES:
        wipe(cv, f, cut)
    cv.convert('RGB').save(os.path.join(dst, 'c%04d.png' % f), compress_level=1)
    return f


if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    if len(sys.argv) > 3:
        frames = [int(x) for x in sys.argv[3].split(',')]
    else:
        frames = list(range(T.TOTAL))
    with Pool(10) as p:
        for i, _ in enumerate(p.imap_unordered(compose, [(f, src, dst) for f in frames], chunksize=4)):
            if i % 100 == 0:
                print('composited', i, flush=True)
    print('done', len(frames))
