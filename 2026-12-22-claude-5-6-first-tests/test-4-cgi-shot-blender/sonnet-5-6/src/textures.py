"""Image textures synthesised with numpy and packed into the .blend."""
import bpy
import numpy as np


def make_image(name, arr, data=False):
    h, w = arr.shape[:2]
    rgba = np.ones((h, w, 4), np.float32)
    if arr.ndim == 2:
        rgba[..., :3] = arr[..., None]
    else:
        rgba[..., :arr.shape[2]] = arr
    img = bpy.data.images.new(name, w, h, alpha=True)
    if data:
        img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(np.clip(rgba, 0, 1).ravel())
    img.pack()
    return img


def value_noise(h, w, cells_y, cells_x, rng):
    g = rng.random((cells_y + 2, cells_x + 2)).astype(np.float32)
    y = np.linspace(0, cells_y, h, endpoint=False)
    x = np.linspace(0, cells_x, w, endpoint=False)
    yi, xi = y.astype(int), x.astype(int)
    fy, fx = y - yi, x - xi
    fy = (fy * fy * (3 - 2 * fy))[:, None]
    fx = (fx * fx * (3 - 2 * fx))[None, :]
    a = g[yi][:, xi]
    b = g[yi][:, xi + 1]
    c = g[yi + 1][:, xi]
    d = g[yi + 1][:, xi + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(h, w, cells, rng, octaves=5, gain=0.55, aspect=1.0):
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        c = cells * 2 ** o
        out += amp * value_noise(h, w, max(1, int(c * aspect)), max(1, int(c)), rng)
        tot += amp
        amp *= gain
    return out / tot


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cells(h, w, n, rng):
    """Jittered-grid Worley: returns F2 - F1 (small on cell borders)."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = x / w * n, y / h * n
    jx = rng.random((n + 3, n + 3))
    jy = rng.random((n + 3, n + 3))
    xi, yi = x.astype(int), y.astype(int)
    f1 = np.full((h, w), 9.0, np.float32)
    f2 = np.full((h, w), 9.0, np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx, cy = xi + dx, yi + dy
            px = cx + jx[cy + 1, cx + 1]
            py = cy + jy[cy + 1, cx + 1]
            d = np.hypot(x - px, y - py).astype(np.float32)
            closer = d < f1
            f2 = np.where(closer, f1, np.minimum(f2, d))
            f1 = np.where(closer, d, f1)
    return f2 - f1


def leaf_textures(name, seed, base=(62, 108, 38), pale=(112, 148, 52), vein=(168, 190, 92),
                  nveins=6, edge_brown=0.7):
    rng = np.random.default_rng(seed)
    S = 768
    v, u = np.mgrid[0:S, 0:S].astype(np.float32) / S
    du = u - 0.5
    adu = np.abs(du)
    mid = np.exp(-(du / (0.014 * (1.05 - v) + 0.002)) ** 2)
    side = np.zeros_like(u)
    for k in range(nveins):
        for s in (-1, 1):
            v0 = 0.04 + (k + (0.0 if s < 0 else 0.35)) * 0.8 / nveins
            curve = v0 + 0.62 * np.maximum(s * du, 0) ** 1.15 + 0.22 * (s * du) ** 2
            width = 0.0075 * np.clip(1.0 - adu * 1.7, 0.15, 1)
            line = np.exp(-((v - curve) / width) ** 2) * (s * du > 0) * np.clip(1.25 - adu * 2.4, 0, 1)
            side = np.maximum(side, line)
    net = 1.0 - smoothstep(0.0, 0.09, cells(S, S, 30, rng))
    veins = np.clip(np.maximum(mid, side) + net * 0.30, 0, 1)
    n1 = fbm(S, S, 4, rng)
    n2 = fbm(S, S, 16, rng, 4)
    col = np.array(base, np.float32) / 255 * np.ones((S, S, 3), np.float32)
    t = smoothstep(0.35, 0.7, n1)[..., None]
    col = col * (1 - t) + np.array(pale, np.float32) / 255 * t
    col *= (0.86 + 0.28 * n2)[..., None]
    col = col * (1 - veins[..., None] * 0.85) + np.array(vein, np.float32) / 255 * veins[..., None] * 0.85
    # Tired margin: yellow then brown, broken up by noise.
    edge = adu * 2.0 + np.maximum(v - 0.8, 0) * 2.2 + (fbm(S, S, 9, rng) - 0.5) * 0.9
    yel = smoothstep(0.62, 0.92, edge)[..., None] * edge_brown
    col = col * (1 - yel) + np.array((176, 160, 46), np.float32) / 255 * yel
    brn = smoothstep(0.93, 1.05, edge)[..., None] * edge_brown
    col = col * (1 - brn) + np.array((112, 70, 30), np.float32) / 255 * brn
    spots = smoothstep(0.73, 0.79, fbm(S, S, 13, rng))[..., None] * edge_brown
    col = col * (1 - spots) + np.array((104, 76, 30), np.float32) / 255 * spots
    height = 0.5 - 0.4 * np.maximum(mid, side) - 0.12 * net + 0.25 * (fbm(S, S, 24, rng, 3) - 0.5)
    return make_image(name + "_col", col), make_image(name + "_h", height.astype(np.float32), data=True)


def _segment(dirt, spark, p0, p1, width, strength):
    h, w = dirt.shape
    x0, y0 = p0
    x1, y1 = p1
    pad = int(width * 4) + 2
    ax, bx = max(0, int(min(x0, x1)) - pad), min(w, int(max(x0, x1)) + pad)
    ay, by = max(0, int(min(y0, y1)) - pad), min(h, int(max(y0, y1)) + pad)
    if bx <= ax or by <= ay:
        return
    yy, xx = np.mgrid[ay:by, ax:bx].astype(np.float32)
    dx, dy = x1 - x0, y1 - y0
    L2 = dx * dx + dy * dy + 1e-9
    t = np.clip(((xx - x0) * dx + (yy - y0) * dy) / L2, 0, 1)
    d = np.hypot(xx - x0 - t * dx, yy - y0 - t * dy)
    m = np.exp(-(d / width) ** 2) * strength
    spark[ay:by, ax:bx] = np.maximum(spark[ay:by, ax:bx], m)
    dirt[ay:by, ax:bx] = np.maximum(dirt[ay:by, ax:bx], m * 0.5)


def pane_grime(name, seed, amount=1.0, crack=None, W=640, H=640):
    """R = opaque grime, G = condensation beads / crack glints."""
    rng = np.random.default_rng(seed)
    v, u = np.mgrid[0:H, 0:W].astype(np.float32)
    u /= W
    v /= H
    haze = smoothstep(0.46, 0.80, fbm(H, W, 3, rng, 6, 0.62)) * 0.22 + 0.006
    blot = fbm(H, W, 7, rng, 6, 0.6)
    low = np.exp(-v / 0.13) * smoothstep(0.25, 0.7, blot) * 0.95
    edge_d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    edge = np.exp(-edge_d / (0.018 + 0.06 * fbm(H, W, 9, rng, 4) ** 2)) * 0.85
    streaks = np.zeros((H, W), np.float32)
    for _ in range(46):
        x0 = rng.random() * W
        top = rng.uniform(0.25, 1.05)
        length = rng.uniform(0.1, 0.7)
        wd = rng.uniform(1.0, 6.0)
        wob = (value_noise(H, 1, 14, 1, rng)[:, 0] - 0.5) * 14
        ax = np.abs(u * W - x0 - wob[:, None])
        fall = smoothstep(top - length, top - length * 0.7, v) * (1 - smoothstep(top - 0.05, top, v))
        streaks = np.maximum(streaks, np.exp(-(ax / wd) ** 2) * fall * rng.uniform(0.15, 0.55))
    specks = smoothstep(0.77, 0.84, fbm(H, W, 80, rng, 2)) * 0.7
    dirt = np.clip((haze + low + edge + streaks + specks * smoothstep(0.3, 0.6, blot)) * amount, 0, 1)
    spark = np.zeros((H, W), np.float32)
    for _ in range(1500):
        cx = rng.random() * W
        cy = abs(rng.normal(0, 0.3)) % 1.0 * H
        r = rng.gamma(1.6, 1.0) + 0.6
        ax, bx = max(0, int(cx - r - 1)), min(W, int(cx + r + 2))
        ay, by = max(0, int(cy - r - 1)), min(H, int(cy + r + 2))
        if bx <= ax or by <= ay:
            continue
        yy, xx = np.mgrid[ay:by, ax:bx].astype(np.float32)
        d = np.hypot(xx - cx, yy - cy) / r
        spark[ay:by, ax:bx] = np.maximum(spark[ay:by, ax:bx], np.clip(1.2 - d, 0, 1) * rng.uniform(0.2, 0.9))
    if crack:
        cx, cy = crack[0] * W, crack[1] * H
        angles = np.sort(rng.random(11)) * 2 * np.pi
        rays = []
        for a in angles:
            pts = [(cx, cy)]
            ang = a
            for _ in range(60):
                ang += rng.normal(0, 0.10)
                step = rng.uniform(14, 34)
                x, y = pts[-1]
                pts.append((x + np.cos(ang) * step, y + np.sin(ang) * step))
                if not (0 <= pts[-1][0] < W and 0 <= pts[-1][1] < H) or rng.random() < 0.03:
                    break
            rays.append(pts)
            for a0, a1 in zip(pts, pts[1:]):
                _segment(dirt, spark, a0, a1, 1.1, 0.95)
        for ring in (30, 72, 140):
            for i in range(len(rays)):
                if rng.random() < 0.3:
                    continue
                k = max(1, int(ring / 24 * rng.uniform(0.8, 1.25)))
                p, q = rays[i], rays[(i + 1) % len(rays)]
                _segment(dirt, spark, p[min(k, len(p) - 1)], q[min(k, len(q) - 1)], 0.8, 0.7)
    out = np.zeros((H, W, 3), np.float32)
    out[..., 0] = dirt
    out[..., 1] = spark
    return make_image(name, out, data=True)


def gauge_face(name="gauge"):
    S = 256
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    x = x / S * 2 - 1
    y = y / S * 2 - 1
    r = np.hypot(x, y)
    a = np.arctan2(x, y)  # clockwise from top
    col = np.ones((S, S, 3), np.float32) * np.array((222, 208, 170), np.float32) / 255
    rng = np.random.default_rng(5)
    col *= (0.82 + 0.3 * fbm(S, S, 5, rng))[..., None]
    sweep = np.abs(a) < 2.35
    for k in range(-8, 9):
        ang = k * 2.35 / 8
        long = k % 2 == 0
        tick = (np.abs(a - ang) * r < (0.022 if long else 0.012)) & (r > (0.62 if long else 0.70)) & (r < 0.84)
        col[tick] = (0.08, 0.07, 0.06)
    arc = sweep & (r > 0.84) & (r < 0.89)
    col[arc] = (0.1, 0.08, 0.07)
    col[arc & (a > 1.3)] = (0.62, 0.12, 0.08)
    col[r < 0.09] = (0.12, 0.1, 0.08)
    return make_image(name, col)


FONT = {
    'N': ["10001", "11001", "11001", "10101", "10011", "10011", "10001"],
    'o': ["00000", "00000", "01110", "10001", "10001", "10001", "01110"],
    '.': ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
    '7': ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
}


def number_plate(name="plate"):
    W, H = 256, 128
    rng = np.random.default_rng(11)
    col = np.ones((H, W, 3), np.float32) * np.array((168, 132, 70), np.float32) / 255
    col *= (0.7 + 0.55 * fbm(H, W, 6, rng, aspect=0.5))[..., None]
    px = 11
    text = "No.7"
    x0 = (W - (len(text) * 6 - 1) * px) // 2
    y0 = (H - 7 * px) // 2
    for ci, ch in enumerate(text):
        for row, bits in enumerate(FONT[ch]):
            for k, b in enumerate(bits):
                if b == '1':
                    yy = H - (y0 + (row + 1) * px)
                    xx = x0 + (ci * 6 + k) * px
                    col[yy:yy + px, xx:xx + px] = (0.10, 0.08, 0.05)
    col[:6] *= 0.5
    col[-6:] *= 0.5
    col[:, :6] *= 0.5
    col[:, -6:] *= 0.5
    return make_image(name, col)
