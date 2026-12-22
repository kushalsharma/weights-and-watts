"""The abandoned greenhouse: sill, wall, window, glass, vines, clutter and the dawn garden outside."""
import math
import random
from mathutils import Vector, Matrix, Euler, noise, geometry

import materials as mt
import textures as tx
from foliage import blade
from util import (MeshBuilder, M, V, lathe, tube, rbox, sphere, torus, icosphere, bezier, add_object,
                  POT_CENTER, TAU)

XS = [-1.27, -0.81, -0.35, 0.11, 0.57, 1.03, 1.49]
ZS = [0.034, 0.45, 0.88, 1.32]
GLASS_Y = 0.146


def build(R=None):
    R = R or random.Random(4)
    M_ = {
        'sill': mt.wood_sill(), 'brick': mt.brick(), 'mortar': mt.mortar(), 'frame': mt.frame_paint(),
        'rust': mt.rust(), 'terra': mt.terracotta(), 'terra2': mt.terracotta("terracotta2", 3.3),
        'pebble': mt.stone(), 'soil': mt.flat("crumb", mt.lin(70, 46, 28), 0.95, noise_scale=300.0),
        'edge': mt.glass_edge(), 'web': mt.cobweb(),
        'bottle': mt.vessel_glass("bottle_green", mt.lin(96, 176, 128), 0.03, 0.55),
        'jar': mt.vessel_glass("jar_clear", mt.lin(196, 228, 224), 0.02, 0.4),
        'vine': mt.flat("vinestem", mt.lin(92, 72, 40), 0.85, noise_scale=200.0),
        'dry': mt.flat("drystem", mt.lin(150, 118, 72), 0.9, noise_scale=300.0),
        'seedhead': mt.flat("seedhead", mt.lin(132, 108, 140), 0.9, noise_scale=900.0),
        'dead': mt.flat("deadleaf", mt.lin(150, 98, 40), 0.8, noise_scale=70.0, color2=mt.lin(84, 52, 24), trans=0.35),
        'moss': mt.flat("mossclump", mt.lin(96, 116, 34), 0.95, noise_scale=500.0, color2=mt.lin(38, 56, 16)),
        'wood': mt.flat("handlewood", mt.lin(128, 84, 48), 0.55, noise_scale=40.0),
        'tin': mt.enamel("tin", mt.lin(140, 52, 38), mt.lin(108, 40, 30), chip=0.56, seed=5.0, chip_scale=28.0),
        'twine': mt.flat("twine", mt.lin(168, 134, 86), 0.95, noise_scale=600.0),
    }
    ivy_c, ivy_h = tx.leaf_textures("ivy", 21, base=(46, 82, 34), pale=(84, 116, 40), vein=(146, 162, 96),
                                    nveins=4, edge_brown=0.55)
    M_['ivy'] = mt.leaf("ivyleaf", ivy_c, ivy_h, trans=0.42, rough=0.36)
    sill(M_, R)
    wall(M_, R)
    window(M_, R)
    cobwebs(M_, R)
    vines(M_, R)
    props(M_, R)
    outdoors(M_, R)
    return M_


# --------------------------------------------------------------------------- sill & wall
def _plank(y0, y1, z0, z1, x0, x1, nx, seed, rough=0.0012):
    r = 0.007
    sec = []
    for cy, cz, a0 in ((y1 - r, z1 - r, 0), (y0 + r, z1 - r, 90), (y0 + r, z0 + r, 180), (y1 - r, z0 + r, 270)):
        for k in range(4):
            a = math.radians(a0 + 30 * k)
            sec.append((cy + r * math.cos(a), cz + r * math.sin(a)))
    # Subdivide the long flats so noise has something to move.
    full = []
    for i, p in enumerate(sec):
        q = sec[(i + 1) % len(sec)]
        L = math.hypot(q[0] - p[0], q[1] - p[1])
        steps = max(1, int(L / 0.012))
        for s in range(steps):
            full.append((p[0] + (q[0] - p[0]) * s / steps, p[1] + (q[1] - p[1]) * s / steps))
    n = len(full)
    verts, faces, uvs = [], [], []
    for i in range(nx + 1):
        x = x0 + (x1 - x0) * i / nx
        for y, z in full:
            p = Vector((x, y, z))
            d = noise.fractal(p * 22 + Vector((seed, 0, 0)), 0.8, 2.0, 4)
            amp = rough if z < z1 - 0.001 else 0.00045
            yy = y + d * amp * (2.5 if y < y0 + 0.004 else 0.5)
            zz = z + d * amp * 0.6
            verts.append(Vector((x, yy, zz)))
    for i in range(nx):
        for j in range(n):
            k = (j + 1) % n
            f = [i * n + j, (i + 1) * n + j, (i + 1) * n + k, i * n + k]
            faces.append(f)
    faces.append(list(range(n))[::-1])
    faces.append([nx * n + j for j in range(n)])
    return verts, faces


def sill(M_, R):
    b = MeshBuilder()
    b.add(_plank(-0.208, -0.043, -0.040, 0.0, -1.5, 1.6, 420, 1.3), M_['sill'])
    b.add(_plank(-0.040, 0.130, -0.040, -0.0002, -1.5, 1.6, 320, 7.9), M_['sill'])
    for x in (-1.1, -0.62, -0.215, 0.29, 0.73, 1.2):
        for y in (-0.165, 0.092):
            b.add(sphere(0.0042, 12, 8, sz=0.35), M_['rust'], M((x + R.uniform(-.01, .01), y, 0.0004)))
    b.obj("sill", "Set", sharp=50)


def wall(M_, R):
    b = MeshBuilder()
    row_h, length = 0.075, 0.222
    variants = [rbox(0.212, 0.09, 0.064, 0.005, 2, cuts=10, jitter=0.0035, jscale=26.0, seed=s) for s in range(9)]
    for row in range(13):
        z = -0.041 - row_h * (row + 0.5)
        off = (row % 2) * length / 2
        x = -1.55 + off
        while x < 1.65:
            m = M((x + R.uniform(-.003, .003), -0.124 + R.uniform(-.004, .004), z + R.uniform(-.002, .002)),
                  (R.uniform(-.015, .015), R.uniform(-.012, .012), R.uniform(-.015, .015)))
            if R.random() < 0.5:
                m = m @ Matrix.Rotation(math.pi, 4, 'Y')
            b.add(variants[R.randrange(9)], M_['brick'], m, smooth_shade=False)
            x += length
    b.add(rbox(3.3, 0.07, 0.96, 0.0, cuts=60, jitter=0.0022, jscale=60.0), M_['mortar'], M((0.05, -0.120, -0.52)))
    b.obj("brickwall", "Set", sharp=40)
    f = MeshBuilder()
    f.add(rbox(8, 6, 0.05, 0.0), M_['mortar'], M((0, -2.9, -1.02)))
    f.obj("floor", "Set")


# --------------------------------------------------------------------------- window
def _jagged_hole(R, x0, x1, z0, z1, cx, cz, rmin, rmax, n=26):
    pts = []
    for i in range(n):
        a = TAU * i / n + R.uniform(-0.09, 0.09)
        r = R.uniform(rmin, rmax) * (1.45 if i % 5 == 0 else 1.0)
        pts.append(Vector((min(max(cx + r * math.cos(a), x0 + 0.005), x1 - 0.005),
                           min(max(cz + r * math.sin(a) * 1.05, z0 + 0.005), z1 - 0.005), 0)))
    return pts


def _pane(R, M_, name, x0, x1, z0, z1, mat, hole=None, warp=0.0015):
    outer = [Vector((x0, z0, 0)), Vector((x1, z0, 0)), Vector((x1, z1, 0)), Vector((x0, z1, 0))]
    loops = [outer] + ([hole] if hole else [])
    flat = [p for loop in loops for p in loop]
    tris = geometry.tessellate_polygon(loops)
    y = GLASS_Y + R.uniform(-0.002, 0.002)
    tilt = R.uniform(-warp, warp) * 3
    verts = [Vector((p.x, y + tilt * (p.y - z0), p.y)) for p in flat]
    faces, uvs = [], []
    for t in tris:
        f = list(t)
        a, b_, c = verts[f[0]], verts[f[1]], verts[f[2]]
        if (b_ - a).cross(c - a).y > 0:  # face the room (-Y)
            f = f[::-1]
        faces.append(f)
        uvs.append([((verts[i].x - x0) / (x1 - x0), (verts[i].z - z0) / (z1 - z0)) for i in f])
    b = MeshBuilder()
    b.add((verts, faces, uvs), mat, smooth_shade=False)
    if hole:
        ring = [Vector((p.x, y + tilt * (p.y - z0), p.y)) for p in hole]
        b.add(tube(ring, 0.00085, 5, closed=True), M_['edge'])
    b.obj(name, "Window")


def window(M_, R):
    fr = MeshBuilder()

    def bar(sx, sy, sz, loc, seed):
        cuts = 40 if max(sx, sz) > 0.5 else 12
        fr.add(rbox(sx, sy, sz, 0.0028, 2, cuts=cuts, jitter=0.0008, jscale=40, seed=seed), M_['frame'], M(loc))

    bar(3.0, 0.036, 0.036, (0.1, 0.142, 0.016), 1)
    bar(3.0, 0.040, 0.052, (0.1, 0.146, 1.345), 2)
    for i, x in enumerate(XS):
        bar(0.024, 0.032, 1.31, (x, 0.144, 0.68), 3 + i)
    for i, z in enumerate(ZS[1:-1]):
        bar(2.9, 0.024, 0.018, (0.1, 0.1415, z), 20 + i)
    # Glazing beads and fixings.
    for ci in range(len(XS) - 1):
        for ri in range(len(ZS) - 1):
            xa, xb = XS[ci] + 0.012, XS[ci + 1] - 0.012
            za, zb = ZS[ri] + (0.0 if ri == 0 else 0.009), ZS[ri + 1] - 0.009
            for sx, sz, cx, cz in ((xb - xa, 0.006, (xa + xb) / 2, za + 0.003), (xb - xa, 0.006, (xa + xb) / 2, zb - 0.003),
                                   (0.006, zb - za, xa + 0.003, (za + zb) / 2), (0.006, zb - za, xb - 0.003, (za + zb) / 2)):
                fr.add(rbox(sx, 0.008, sz, 0.0015, 1), M_['frame'], M((cx, 0.139, cz)))
    for x in XS:
        for z in ZS:
            fr.add(sphere(0.0045, 10, 6, sy=0.5), M_['rust'], M((x, 0.128, max(z, 0.017))))
    # A sloping glass roof overhead, mostly out of frame, and rafters.
    for x in XS:
        fr.add(rbox(0.02, 0.03, 0.9, 0.002), M_['frame'], M((x, -0.17, 1.64), (math.radians(45), 0, 0)))
    fr.obj("window_frame", "Window")

    grimes = [tx.pane_grime("grime%d" % i, 30 + i, amount=a) for i, a in enumerate((0.85, 1.05, 0.62, 1.2))]
    gmats = [mt.glass_pane("glass%d" % i, g) for i, g in enumerate(grimes)]
    cracked = mt.glass_pane("glass_cracked", tx.pane_grime("grime_crack", 77, 0.8, crack=(0.62, 0.36)))
    for ci in range(len(XS) - 1):
        for ri in range(len(ZS) - 1):
            x0, x1 = XS[ci] + 0.012, XS[ci + 1] - 0.012
            z0, z1 = ZS[ri] + (0.0 if ri == 0 else 0.009), ZS[ri + 1] - 0.009
            mat = gmats[(ci * 2 + ri * 3) % 4]
            hole = None
            cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
            if (ci, ri) == (0, 0):
                hole = _jagged_hole(R, x0, x1, z0, z1, cx + 0.02, cz, 0.15, 0.25)
            elif (ci, ri) == (1, 1):
                hole = _jagged_hole(R, x0, x1, z0, z1, cx + 0.03, cz - 0.03, 0.07, 0.17)
            elif (ci, ri) == (4, 0):
                hole = _jagged_hole(R, x0, x1, z0, z1, x1 - 0.09, z0 + 0.2, 0.05, 0.13)
            elif (ci, ri) == (2, 1):
                hole = _jagged_hole(R, x0, x1, z0, z1, x0 + 0.1, z1 - 0.13, 0.035, 0.085, 18)
            elif (ci, ri) == (3, 1):
                mat = cracked
            elif ci == 2 and ri == 0:
                mat = gmats[2]
            _pane(R, M_, "pane_%d_%d" % (ci, ri), x0, x1, z0, z1, mat, hole)


def cobwebs(M_, R):
    def web(name, center, anchors, rings):
        b = MeshBuilder()
        c = Vector(center)
        spokes = [Vector(a) for a in anchors]
        for a in spokes:
            b.add(tube([c.lerp(a, t / 6) for t in range(7)], 0.00018, 3, caps=False), M_['web'])
        for k in range(1, rings + 1):
            t = k / (rings + 1)
            for i in range(len(spokes)):
                if R.random() < 0.13:
                    continue
                p = c.lerp(spokes[i], t * R.uniform(0.92, 1.05))
                q = c.lerp(spokes[(i + 1) % len(spokes)], t * R.uniform(0.92, 1.05))
                if (p - q).length > 0.2:
                    continue
                sag = Vector((0, 0, -0.10 * (p - q).length))
                b.add(tube(bezier(p, p.lerp(q, .33) + sag, p.lerp(q, .66) + sag, q, 7), 0.00012, 3, caps=False), M_['web'])
        b.obj(name, "Window")

    def fan(c, rad, a0, a1, n, y=0.134):
        return [(c[0] + rad * R.uniform(0.75, 1.1) * math.cos(a0 + (a1 - a0) * i / (n - 1)), y + R.uniform(-.006, .002),
                 c[2] + rad * R.uniform(0.75, 1.1) * math.sin(a0 + (a1 - a0) * i / (n - 1))) for i in range(n)]

    c = (-0.265, 0.130, 0.372)
    web("web_a", c, fan(c, 0.10, 0.0, TAU * 0.92, 15), 9)
    c = (0.155, 0.130, 0.835)
    web("web_b", c, fan(c, 0.16, math.radians(-95), math.radians(5), 8) + [(0.123, 0.132, 0.87)], 9)


# --------------------------------------------------------------------------- ivy
def _leaf_data(M_, name, size, seed, mat_key='ivy'):
    b = MeshBuilder()
    stem = [V(0, 0, 0), V(size * 0.18, 0, size * 0.10), V(size * 0.34, 0, size * 0.08)]
    b.add(tube(stem, size * 0.018, 5), M_['vine'])
    b.add(blade(size, size * 0.95, 'ivy', cup=0.22, droop=0.16, wave=0.07, nv=18, nu=10, x0=size * 0.28, seed=seed),
          M_[mat_key])
    return b.mesh(name, sharp=60)


def _instance(data, name, coll, loc, rot, s=1.0):
    ob = add_object(name, data, coll)
    ob.location = loc
    ob.rotation_euler = rot
    ob.scale = (s, s, s)
    return ob


def _path(ctrl, n, wob, R):
    """Catmull-Rom through control points with a little jitter."""
    P = [Vector(c) for c in ctrl]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        for k in range(n):
            t = k / n
            a, b_, c, d = P[i - 1], P[i], P[i + 1], P[i + 2]
            p = 0.5 * ((2 * b_) + (-a + c) * t + (2 * a - 5 * b_ + 4 * c - d) * t * t
                       + (-a + 3 * b_ - 3 * c + d) * t ** 3)
            out.append(p + noise.noise_vector(p * 14) * wob)
    out.append(P[-2])
    return out


def vines(M_, R):
    leaves = [_leaf_data(M_, "ivy%d" % i, s, i) for i, s in enumerate((0.052, 0.044, 0.036, 0.028, 0.02))]
    stems = MeshBuilder()
    count = [0]

    def vine(ctrl, r0, n_leaves, spread=0.02, wob=0.007, hang=False, big=0):
        pts = _path(ctrl, 16, wob, R)
        radii = [r0 * (1.0 - 0.75 * i / len(pts)) for i in range(len(pts))]
        stems.add(tube(pts, radii, 6), M_['vine'])
        for k in range(n_leaves):
            t = (k + R.random() * 0.8) / n_leaves
            p = pts[min(int(t * (len(pts) - 1)), len(pts) - 1)]
            li = min(4, max(0, int(t * 3.2 + R.random() * 1.8) + big))
            yaw = R.uniform(0, TAU)
            # Leaves turn their faces to the room and hang from their stalks.
            rot = Euler((R.uniform(0.5, 1.35), R.uniform(0.25, 1.25), R.uniform(-2.2, -0.9) if not hang else yaw), 'XYZ')
            off = Vector((R.uniform(-1, 1), R.uniform(-0.6, 0.3), R.uniform(-1, 1))) * spread
            q = p + off
            if 0.118 < q.y < 0.165:
                q.y = 0.114
            _instance(leaves[li], "ivy_leaf_%d" % count[0], "Vines", q, rot, R.uniform(0.75, 1.2))
            count[0] += 1

    vine([(-0.80, 0.118, 0.01), (-0.83, 0.115, 0.22), (-0.77, 0.118, 0.42), (-0.82, 0.112, 0.66),
          (-0.74, 0.118, 0.90), (-0.60, 0.115, 1.02), (-0.40, 0.115, 0.99)], 0.0055, 80, 0.034)
    vine([(-1.30, 0.12, 1.22), (-0.90, 0.10, 1.05), (-0.55, 0.10, 0.93), (-0.25, 0.11, 0.90), (0.05, 0.105, 0.95),
          (0.35, 0.11, 0.91)], 0.005, 62, 0.04)
    vine([(-0.55, 0.095, 0.93), (-0.57, 0.08, 0.76), (-0.52, 0.07, 0.62), (-0.55, 0.075, 0.50)], 0.0028, 22, 0.018)
    vine([(-0.95, 0.09, 1.04), (-0.93, 0.06, 0.80), (-0.98, 0.07, 0.55), (-0.94, 0.07, 0.33)], 0.0028, 30, 0.028)
    vine([(0.62, 0.11, 1.34), (0.55, 0.08, 1.02), (0.60, 0.07, 0.80), (0.54, 0.08, 0.63), (0.565, 0.085, 0.53)],
         0.0035, 34, 0.026)
    vine([(1.05, 0.116, 0.02), (1.02, 0.112, 0.3), (1.07, 0.114, 0.55), (0.98, 0.11, 0.8), (0.85, 0.11, 0.92),
          (0.70, 0.11, 0.90)], 0.005, 64, 0.034)
    # Creeping in through the missing pane and along the sill.
    vine([(-1.15, 0.30, -0.10), (-1.05, 0.17, 0.14), (-0.96, 0.08, 0.08), (-0.84, 0.0, 0.012),
          (-0.70, -0.11, 0.008), (-0.66, -0.215, -0.02), (-0.69, -0.215, -0.20), (-0.64, -0.20, -0.33)],
         0.0045, 66, 0.022, big=0)
    vine([(1.45, 0.02, 0.02), (1.05, -0.02, 0.008), (0.86, -0.10, 0.006), (0.80, -0.21, -0.02), (0.84, -0.20, -0.25)],
         0.004, 34, 0.022)
    # Bare, dead tendrils.
    for ctrl in ([(-0.35, 0.118, 0.45), (-0.40, 0.09, 0.58), (-0.33, 0.10, 0.70), (-0.38, 0.085, 0.78)],
                 [(0.57, 0.12, 0.45), (0.66, 0.09, 0.52), (0.72, 0.10, 0.45), (0.80, 0.08, 0.49)],
                 [(-0.2, 0.12, 0.91), (-0.16, 0.08, 0.79), (-0.19, 0.075, 0.70), (-0.15, 0.08, 0.655)],
                 [(0.36, 0.11, 0.92), (0.33, 0.07, 0.83), (0.37, 0.065, 0.755)]):
        stems.add(tube(_path(ctrl, 12, 0.008, R), 0.0011, 5), M_['dry'])
    stems.obj("vine_stems", "Vines")

    # Out-of-focus leaves close to the lens; the push-in slides past them.
    near = MeshBuilder()
    pts = _path([(-0.17, -1.45, 0.88), (-0.175, -1.46, 0.72), (-0.13, -1.44, 0.625), (-0.145, -1.45, 0.560)], 14, 0.004, R)
    near.add(tube(pts, 0.0018, 6), M_['vine'])
    near.obj("vine_near_stem", "Vines")
    for k in range(15):
        p = pts[int((k + 0.5) / 15 * (len(pts) - 1))]
        _instance(leaves[R.randrange(1, 4)], "ivy_near_%d" % k, "Vines", p + Vector((R.uniform(-.025, .02), R.uniform(-.02, .02), 0)),
                  (R.uniform(0.6, 1.4), R.uniform(0.2, 1.1), R.uniform(-2.6, -0.5)), R.uniform(0.8, 1.15))


# --------------------------------------------------------------------------- clutter
def pot_profile(rb=0.040, rt=0.054, h=0.070, wall=0.0055):
    lip = h * 0.17
    return [(0.0, 0.0), (rb - 0.004, 0.0), (rb, 0.004), (rt - 0.002, h - lip), (rt + 0.004, h - lip + 0.001),
            (rt + 0.0055, h - lip + 0.004), (rt + 0.0055, h - 0.003), (rt + 0.0035, h), (rt - 0.002, h),
            (rt - wall, h - 0.003), (rb - wall + 0.002, 0.012), (rb - wall - 0.004, 0.009), (0.0, 0.009)]


def _rough(prim, amp, scale, seed=0.0):
    verts = [Vector(p) for p in prim[0]]
    out = [p + noise.noise_vector(p * scale + Vector((seed, seed, seed))) * amp for p in verts]
    return (out,) + tuple(prim[1:])


def pot(M_, loc, rot=(0, 0, 0), s=1.0, mat='terra', name="pot"):
    b = MeshBuilder()
    b.add(_rough(lathe(pot_profile(), 64), 0.0005, 60, loc[0] * 9), M_[mat])
    return b.obj(name, "Props", sharp=45, matrix=M(loc, rot, (s, s, s)))


def props(M_, R):
    pot(M_, (-0.585, 0.052, 0.0), s=1.05, mat='terra2', name="pot_stack_a")
    pot(M_, (-0.583, 0.054, 0.028), (0.03, -0.02, 1.0), s=1.05, name="pot_stack_b")
    pot(M_, (-0.578, 0.050, 0.057), (-0.03, 0.04, 2.0), s=1.05, mat='terra2', name="pot_stack_c")
    pot(M_, (-0.50, -0.095, 0.040), (math.radians(97), 0, math.radians(-58)), s=0.78, name="pot_tipped")
    pot(M_, (0.70, 0.04, 0.0), (0, 0, 0.4), s=1.55, mat='terra2', name="pot_big")
    pot(M_, (-1.02, -0.06, 0.0), (0, 0, 1.4), s=1.3, name="pot_left")
    b = MeshBuilder()
    for k, (x, y, a) in enumerate(((-0.445, -0.140, 0.3), (-0.415, -0.105, 2.1), (-0.47, -0.165, 4.0))):
        prof = [(0.040, 0.0), (0.047, 0.025), (0.052, 0.04), (0.047, 0.04), (0.042, 0.025), (0.036, 0.0), (0.040, 0.0)]
        v, f, u = lathe(prof, 10, 0.0, 0.8 + 0.2 * k)
        v = [Vector((p[0] - 0.042, p[1], p[2] - 0.02)) for p in v]
        b.add((v, f, u), M_['terra'], M((x, y, 0.005), (math.pi / 2, 0.15, a), (0.8, 0.8, 0.8)))
    b.obj("pot_shards", "Props", sharp=35)

    # Green bottle and a jar of dried flowers: real refracting glass.
    bprof = [(0.0, 0.004), (0.026, 0.001), (0.031, 0.006), (0.032, 0.02), (0.032, 0.095), (0.029, 0.112),
             (0.018, 0.128), (0.0115, 0.138), (0.0105, 0.162), (0.0135, 0.165), (0.0135, 0.172), (0.0095, 0.174),
             (0.0075, 0.170), (0.0080, 0.140), (0.015, 0.126), (0.026, 0.110), (0.0285, 0.094), (0.0285, 0.020),
             (0.024, 0.011), (0.0, 0.014)]
    b = MeshBuilder()
    b.add(lathe(bprof, 56), M_['bottle'])
    b.obj("bottle", "Props", sharp=50, matrix=M((0.335, 0.060, 0.0)))
    jprof = [(0.0, 0.003), (0.034, 0.001), (0.039, 0.007), (0.040, 0.02), (0.040, 0.072), (0.036, 0.083),
             (0.030, 0.088), (0.030, 0.099), (0.033, 0.101), (0.033, 0.104), (0.029, 0.105), (0.027, 0.101),
             (0.027, 0.087), (0.034, 0.080), (0.037, 0.070), (0.037, 0.016), (0.031, 0.009), (0.0, 0.010)]
    b = MeshBuilder()
    b.add(lathe(jprof, 56), M_['jar'])
    b.obj("jar", "Props", sharp=50, matrix=M((0.452, -0.008, 0.0)))
    b = MeshBuilder()
    for k in range(13):
        base = V(R.uniform(-.014, .014), R.uniform(-.014, .014), 0.012)
        top = V(R.uniform(-.07, .075), R.uniform(-.045, .04), R.uniform(0.15, 0.245))
        mid = base.lerp(top, 0.55) + V(R.uniform(-.008, .008), R.uniform(-.008, .008), 0)
        pts = bezier(base, V(base.x, base.y, 0.08), mid, top, 12)
        b.add(tube(pts, 0.0007, 4), M_['dry'])
        for j in range(14):
            p = pts[-1].lerp(pts[-4], j / 13) + V(R.uniform(-.003, .003), R.uniform(-.003, .003), R.uniform(-.002, .002))
            b.add(icosphere(R.uniform(0.0015, 0.0028), 1), M_['seedhead'], M(p, (0, 0, 0), (1, 1, 1.5)))
    b.obj("dried_flowers", "Props", matrix=M((0.452, -0.008, 0.0)))

    # Rusty trowel.
    b = MeshBuilder()
    nv, nu = 14, 10
    verts, faces = [], []
    for i in range(nv + 1):
        t = i / nv
        w = 0.024 * (math.sin(math.pi * (0.55 * t + 0.42)) ** 0.8) * (1.0 if t < 0.97 else 0.3)
        for j in range(nu + 1):
            s = j / nu * 2 - 1
            verts.append(V(t * 0.085, s * w, 0.009 * s * s + 0.001))
    for i in range(nv):
        for j in range(nu):
            a = i * (nu + 1) + j
            faces.append([a, a + nu + 1, a + nu + 2, a + 1])
    b.add((verts, faces), M_['rust'])
    b.add(tube([V(0.004, 0, 0.002), V(-0.012, 0, 0.012), V(-0.028, 0, 0.011)], 0.0045, 8), M_['rust'])
    b.add(tube([V(-0.028, 0, 0.011), V(-0.05, 0, 0.0115), V(-0.085, 0, 0.0115)], [0.0085, 0.0095, 0.0105], 14), M_['wood'])
    b.obj("trowel", "Props", matrix=M((0.262, -0.143, 0.0015), (0, 0, math.radians(172))))

    # Seed tin and twine.
    b = MeshBuilder()
    b.add(lathe([(0, 0), (0.029, 0), (0.030, 0.002), (0.030, 0.006), (0.0288, 0.008), (0.0288, 0.058), (0.030, 0.060),
                 (0.029, 0.063), (0.0278, 0.061), (0.0276, 0.008), (0, 0.008)], 48), M_['tin'])
    b.add(lathe([(0, 0.005), (0.031, 0.005), (0.0318, 0.0), (0.0318, -0.004), (0.030, -0.004), (0.030, 0.003), (0, 0.003)], 48),
          M_['tin'], M((0.012, 0.004, 0.066), (0.10, -0.2, 0)))
    b.obj("seed_tin", "Props", sharp=40, matrix=M((0.575, 0.052, 0.0)))
    b = MeshBuilder()
    pts = []
    for i in range(700):
        t = i / 700 * 26 * math.pi
        tilt = math.sin(i / 90.0) * 1.2
        p = Matrix.Rotation(tilt, 3, 'X') @ V(math.cos(t), math.sin(t), 0.35 * math.sin(i / 37.0))
        pts.append(p.normalized() * (0.023 + 0.001 * math.sin(i)) + V(0, 0, 0.022))
    b.add(tube(pts, 0.0011, 5), M_['twine'])
    b.add(tube(_path([(0.02, 0, 0.005), (0.045, -0.02, 0.0012), (0.075, -0.01, 0.0012), (0.09, -0.045, 0.0012),
                      (0.07, -0.085, -0.03)], 14, 0.002, R), 0.001, 5), M_['twine'])
    b.obj("twine", "Props", matrix=M((0.425, -0.135, 0.0)))

    # Pebbles, soil crumbs, moss cushions, dead leaves, fallen glass.
    stones = [_rough(icosphere(1.0, 2), 0.35, 1.6, s * 3.0) for s in range(6)]
    b = MeshBuilder()
    for cx, cy, n, spread, size in ((-0.33, -0.165, 14, 0.05, 0.006), (0.21, 0.085, 18, 0.05, 0.005),
                                    (-0.68, -0.02, 16, 0.07, 0.008), (0.52, -0.16, 12, 0.06, 0.006),
                                    (0.02, -0.185, 5, 0.04, 0.004), (0.9, 0.05, 14, 0.08, 0.007)):
        for k in range(n):
            s = size * R.uniform(0.4, 1.2)
            x, y = cx + R.gauss(0, spread * 0.5), min(0.11, max(-0.19, cy + R.gauss(0, spread * 0.25)))
            b.add(stones[R.randrange(6)], M_['pebble'], M((x, y, s * 0.45), (R.random(), R.random(), R.random() * 6),
                                                          (s, s * R.uniform(0.7, 1.3), s * 0.62)))
    crumb = [_rough(icosphere(1.0, 1), 0.5, 2.0, s) for s in range(4)]
    for k in range(900):
        if k < 420:
            a, r = R.uniform(0, TAU), 0.052 + abs(R.gauss(0, 0.035))
            x, y = POT_CENTER.x + r * math.cos(a), POT_CENTER.y + r * math.sin(a)
        else:
            x, y = R.uniform(-1.0, 1.0), R.triangular(-0.2, 0.125, 0.11)
        if y < -0.2 or y > 0.125:
            continue
        s = R.uniform(0.0006, 0.0021) * (1.6 if R.random() < 0.03 else 1.0)
        b.add(crumb[R.randrange(4)], M_['soil'], M((x, y, s * 0.4), (R.random() * 6, R.random() * 6, 0), (s, s, s * 0.7)),
              smooth_shade=False)
    moss = icosphere(1.0, 1)
    for cx, cy, n in ((-0.78, 0.105, 260), (-0.29, 0.118, 130), (0.19, 0.116, 200), (0.63, 0.11, 240),
                      (-0.45, 0.115, 90), (1.0, 0.10, 150)):
        for k in range(n):
            dx, dy = R.gauss(0, 0.028), R.gauss(0, 0.006)
            hgt = max(0.0, 1 - (dx / 0.055) ** 2 - (dy / 0.014) ** 2)
            s = R.uniform(0.0012, 0.0028)
            b.add(moss, M_['moss'], M((cx + dx, min(0.126, cy + dy), hgt * 0.006 * R.random() + s * 0.3),
                                      (0, 0, 0), (s, s, s)))
    b.obj("debris", "Props", sharp=50)

    b = MeshBuilder()
    dead = [blade(0.036, 0.026, 'ovate', cup=0.9, droop=-0.28, wave=0.22, nv=12, nu=8, seed=s) for s in range(4)]
    spots = [(-0.30, -0.175), (-0.215, 0.098), (0.185, -0.165), (0.245, 0.02), (0.385, 0.092), (-0.66, -0.15),
             (0.62, -0.09), (-0.39, 0.075), (0.53, 0.10), (-0.88, 0.04), (0.80, -0.03), (-0.04, 0.108), (0.12, -0.19)]
    for k, (x, y) in enumerate(spots):
        s = R.uniform(0.7, 1.25)
        b.add(dead[k % 4], M_['dead'], M((x, y, 0.004), (R.uniform(-.25, .25), R.uniform(-.1, .1), R.uniform(0, TAU)), (s, s, s)))
    b.obj("dead_leaves", "Props", sharp=60)

    b = MeshBuilder()
    for cx, cy, a, s in ((-0.235, -0.150, 0.4, 0.030), (0.175, 0.062, 2.5, 0.022), (-0.69, -0.06, 1.1, 0.045),
                         (0.565, -0.115, 4.2, 0.038), (0.215, -0.19, 3.3, 0.016)):
        pts = [V(math.cos(a + d) * s * R.uniform(0.5, 1.3), math.sin(a + d) * s * R.uniform(0.3, 1.0), 0) for d in (0, 1.9, 2.8, 4.3)]
        v = pts + [p + V(0, 0, 0.0028) for p in pts]
        f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
        b.add((v, f), M_['edge'], M((cx, cy, 0.001), (R.uniform(-.04, .04), 0, 0)), smooth_shade=False)
    b.obj("glass_shards", "Props", sharp=20)


# --------------------------------------------------------------------------- outdoors
def _clump(M_, mat, name, R, n, rad, leaf):
    b = MeshBuilder()
    base = [V(0, 0, 0), V(0.5, 0.42, 0.08), V(1.0, 0, 0.0), V(0.5, -0.42, 0.08)]
    for k in range(n):
        while True:
            p = V(R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-1, 1))
            if 0.25 < p.length < 1.0:
                break
        p *= rad
        m = M(p, (R.uniform(-0.9, 0.9), R.uniform(-0.5, 1.2), R.uniform(0, TAU)), (leaf, leaf, leaf))
        b.add((base, [[0, 1, 2], [0, 2, 3]]), mat, m)
    return b.mesh(name, sharp=None)


def outdoors(M_, R):
    g = mt.outdoor_ground()
    nx, ny = 90, 120
    verts, faces = [], []
    for j in range(ny + 1):
        t = j / ny
        y = 0.17 + 48 * t * t
        for i in range(nx + 1):
            x = (i / nx - 0.5) * (6 + 50 * t)
            z = -0.93 + noise.fractal(V(x * 0.6, y * 0.6, 0), 0.8, 2.0, 4) * (0.06 + 0.3 * t) + 0.25 * t
            verts.append(V(x, y, z))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append([a, a + 1, a + nx + 2, a + nx + 1])
    b = MeshBuilder()
    b.add((verts, faces), g)
    ob = b.obj("garden_ground", "Garden", sharp=None)
    ob.visible_shadow = False

    fol = [mt.foliage("fol_a", mt.lin(18, 42, 22), mt.lin(58, 92, 38), trans=0.32),
           mt.foliage("fol_b", mt.lin(26, 46, 26), mt.lin(104, 84, 36), trans=0.32),
           mt.foliage("fol_far", mt.lin(24, 38, 34), mt.lin(56, 62, 44), trans=0.18)]
    clumps = [_clump(M_, fol[i % 2], "clump%d" % i, R, 420, 0.30, 0.085) for i in range(4)]
    far = [_clump(M_, fol[2], "farclump%d" % i, R, 700, 0.5, 0.11) for i in range(3)]
    n = [0]

    def inst(data, loc, s, sz=1.0):
        ob = add_object("shrub_%d" % n[0], data, "Garden")
        ob.location = loc
        ob.rotation_euler = (R.uniform(-.2, .2), R.uniform(-.2, .2), R.uniform(0, TAU))
        ob.scale = (s, s, s * sz)
        ob.visible_shadow = False
        n[0] += 1

    for k in range(150):  # undergrowth just outside
        y = R.uniform(0.55, 3.6)
        x = R.uniform(-2.8, 3.0)
        top = -0.34 + 0.085 * y * R.random() - (0.10 if 0.0 < x < 0.9 else 0.0)
        s = R.uniform(0.5, 1.15)
        inst(clumps[R.randrange(4)], (x, y, top - 0.30 * s - R.random() * 0.3), s)
    for k in range(9):  # rangy shoots that reach above the sill
        x, y = R.choice([-1.3, -0.9, -0.55, 0.75, 1.2, 1.6]) + R.uniform(-.2, .2), R.uniform(0.6, 1.8)
        for j in range(5):
            inst(clumps[R.randrange(4)], (x + R.uniform(-.1, .1), y, -0.45 + j * 0.14 + R.uniform(-.04, .04)),
                 0.42 - j * 0.055, 1.2)
    trunk = mt.bark()
    tb = MeshBuilder()
    for x, y, h, w in ((-3.4, 7.0, 1.5, 1.2), (-1.5, 11.5, 0.9, 1.0), (-5.5, 11.0, 2.2, 1.6), (1.4, 16.0, 0.6, 0.9),
                       (6.4, 9.5, 0.9, 1.0), (-2.2, 5.2, 0.7, 0.6), (9.0, 14.0, 1.7, 1.6), (3.6, 19.0, 0.6, 1.0)):
        pts = [V(x, y, -0.9), V(x + R.uniform(-.2, .2), y, h * 0.3), V(x + R.uniform(-.4, .4), y, h * 0.75)]
        tb.add(tube(pts, [0.12 * w, 0.085 * w, 0.03 * w], 8), trunk)
        for j in range(5):
            tip = pts[2] + V(R.uniform(-1, 1) * w, R.uniform(-.5, .5), R.uniform(-0.1, 0.7) * w)
            tb.add(tube([pts[1].lerp(pts[2], R.random()), tip], [0.035 * w, 0.008], 6), trunk)
        for j in range(22):
            p = pts[2] + V(R.gauss(0, 0.55) * w, R.gauss(0, 0.4), R.gauss(0.12, 0.38) * w)
            inst(clumps[R.randrange(4)], p, R.uniform(0.8, 1.7) * w)
    tob = tb.obj("trunks", "Garden")
    tob.visible_shadow = False
    for k in range(150):  # far treeline
        y = R.uniform(17, 34)
        x = R.uniform(-17, 19)
        s = R.uniform(1.4, 3.2) * (0.55 if 3.0 < x < 13 else 1.0)
        inst(far[R.randrange(3)], (x, y, -0.6 + R.uniform(-.3, .6)), s)
    # Grass tufts hard against the glass.
    blades = MeshBuilder()
    for i in range(60):
        a = R.uniform(0, TAU)
        r = R.random() * 0.09
        h = R.uniform(0.2, 0.55)
        base = V(r * math.cos(a), r * math.sin(a), 0)
        tip = base + V(R.uniform(-.2, .2), R.uniform(-.2, .2), h)
        mid = base.lerp(tip, 0.55) + V(0, 0, h * 0.2)
        blades.add(tube(bezier(base, base + V(0, 0, h * 0.4), mid, tip, 8), [0.006 * (1 - j / 8) + 0.0004 for j in range(8)], 4),
                   fol[1])
    grass = blades.mesh("tuft", sharp=None)
    for k in range(60):
        inst(grass, (R.uniform(-2.4, 2.6), R.uniform(0.4, 2.6), -0.88), R.uniform(0.7, 1.25))
