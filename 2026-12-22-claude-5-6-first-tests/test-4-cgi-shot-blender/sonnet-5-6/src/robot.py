"""The gardener robot: model, watering can and a hand-built, weight-driven performance."""
import math
import random
from mathutils import Vector, Matrix, Euler, Quaternion

import materials as mt
import textures as tx
from util import (MeshBuilder, M, V, lathe, tube, rbox, sphere, torus, icosphere, bezier, ik2, align, lerp, clamp,
                  smooth, smoother, Track, Keyer, TAU, FPS, NFRAMES, ROBOT_END, ROBOT_HEADING, FWD)

HIP_Z = 0.088
THIGH = SHIN = 0.036
UPPER, FORE = 0.062, 0.066
SHOULDER = (0.0, 0.066, 0.078)
NECK_TOP = V(0, 0, 0.126)
EYE_C = V(0.030, 0, 0.042)
CAN_GRIP = {'L': V(-0.006, 0.047, -0.030), 'R': V(-0.006, -0.047, -0.030)}
ROSE_TIP = V(0.1205, 0, 0.0115)
ROSE_DIR = V(0.081, 0, 0.056).normalized()

# (foot, first frame, last frame, from, to): distance along the walking line, 0 = final spot.
STEPS = [('R', 5, 15, -0.230, -0.160), ('L', 17, 28, -0.230, -0.082), ('R', 30, 41, -0.160, 0.0),
         ('L', 43, 53, -0.082, 0.0)]
IMPACTS = [(s[2], 1.0 if i < 3 else 0.75) for i, s in enumerate(STEPS)] + [(207, 0.30), (222, 0.35)]

T_torso = Track([(1, 0.03), (7, 0.11), (50, 0.10), (57, 0.17), (65, -0.035), (73, 0.035), (81, 0.02), (89, 0.19),
                 (105, -0.19), (113, -0.145), (140, -0.125), (164, -0.09), (175, -0.05), (187, -0.09), (204, 0.16),
                 (214, -0.055), (223, 0.012), (232, -0.01), (240, 0.0)])
T_hipz = Track([(1, 0.0), (80, 0.0), (89, -0.014), (104, 0.004), (112, -0.002), (170, 0.001), (188, 0.0),
                (205, -0.013), (215, 0.0055), (222, -0.003), (229, 0.0015), (240, 0.0)])
T_hips = Track([(1, 0.0), (80, 0.0), (89, 0.007), (107, -0.014), (170, -0.010), (188, -0.011), (205, 0.004),
                (216, 0.0), (240, 0.0)])
T_yaw = Track([(1, -0.20), (21, -0.46), (38, -0.42), (52, -0.05), (62, 0.02), (67, -0.16), (77, 0.06), (86, -0.06),
               (104, -0.24), (170, -0.26), (192, -0.05), (208, 0.05), (214, 0.34), (227, -0.14), (240, -0.19)])
T_pitch = Track([(1, 0.04), (24, -0.02), (48, 0.10), (60, 0.0), (68, -0.08), (79, 0.34), (91, 0.08), (105, 0.02),
                 (116, 0.30), (140, 0.36), (160, 0.29), (175, 0.31), (192, 0.18), (206, 0.30), (218, -0.03),
                 (229, -0.08), (240, -0.05)])
T_roll = Track([(1, 0.0), (21, 0.07), (45, 0.0), (68, 0.0), (80, 0.10), (100, 0.0), (120, 0.11), (162, 0.07),
                (190, 0.0), (214, -0.03), (228, 0.23), (240, 0.20)])
T_canf = Track([(1, 0.113), (80, 0.113), (90, 0.104), (105, 0.106), (111, 0.104), (188, 0.104), (207, 0.117),
                (214, 0.113), (240, 0.113)])
T_canh = Track([(1, 0.145), (80, 0.145), (90, 0.130), (105, 0.216), (111, 0.209), (172, 0.210), (188, 0.211),
                (208, 0.137), (214, 0.150), (222, 0.145), (240, 0.146)])
T_tilt = Track([(1, -4), (80, -3), (90, -11), (105, -7), (110, 0), (119, 26), (131, 35), (157, 40), (167, 45),
                (173, 38), (184, -9), (191, 1), (197, -2), (240, -3)])
T_lidup = Track([(1, -46), (63, -46), (66, 14), (69, -46), (112, -40), (147, -40), (150, 14), (153, -40),
                 (188, -36), (196, -46), (210, -46), (213, 14), (216, -46), (224, -40), (240, -40)])
T_lidlo = Track([(1, 72), (63, 72), (66, -6), (69, 72), (147, 72), (150, -6), (153, 72), (210, 72), (213, 2),
                 (216, 64), (229, 13), (240, 12)])
T_eye = Track([(1, 2.4), (74, 2.4), (78, 4.2), (90, 2.6), (210, 2.6), (224, 6.5), (232, 5.0), (240, 5.4)])
T_needle = Track([(1, -1.6), (105, -1.6), (115, -1.3), (172, 1.4), (178, 1.25), (182, 1.4), (240, 1.4)])


T_canyaw = Track([(1, 0.0), (184, 0.0), (206, -0.37), (214, -0.41), (222, -0.38), (240, -0.39)])
T_turn = Track([(1, 0.0), (182, 0.0), (205, -0.34), (214, -0.37), (224, -0.34), (240, -0.35)])


def impulse(f, frames=3.6, period=10.0):
    """Sum of damped kicks following each heavy contact."""
    s = 0.0
    for fi, a in IMPACTS:
        t = f - fi
        if 0 < t < 24:
            s += a * math.exp(-t / frames) * math.sin(TAU * t / period)
    return s


def foot_state(side, f):
    """Distance along the path, height and pitch of one foot."""
    s, z, pitch = -0.230, 0.0, 0.0
    for ft, a, b, x0, x1 in STEPS:
        if ft != side:
            continue
        if f >= b:
            s = x1
        elif f > a:
            u = (f - a) / (b - a)
            s = lerp(x0, x1, smoother(u))
            z = 0.024 * math.sin(math.pi * u) ** 0.85 * (1.0 if x1 - x0 > 0.1 else 0.85)
            pitch = 0.34 * math.sin(TAU * u) * (1 - u * 0.3)
            break
    return s, z, pitch


def _swing(f):
    """(+1 weight left, -1 weight right) and mid-step rise."""
    for ft, a, b, x0, x1 in STEPS:
        if a - 2 <= f <= b:
            u = clamp((f - a) / (b - a))
            return (1.0 if ft == 'R' else -1.0), math.sin(math.pi * u)
    return 0.0, 0.0


class _Grid:
    """Pre-sampled smoothed curve."""

    def __init__(self, fn, sigma, step=0.25):
        self.step = step
        k = [math.exp(-0.5 * (i * step / sigma) ** 2) for i in range(-int(3 * sigma / step), int(3 * sigma / step) + 1)]
        tot = sum(k)
        half = len(k) // 2
        n = int((NFRAMES + 8) / step) + 1
        raw = [fn(-4 + (i - half) * step) for i in range(n + 2 * half)]
        self.v = [sum(k[j] * raw[i + j] for j in range(len(k))) / tot for i in range(n)]

    def __call__(self, f):
        x = clamp((f + 4) / self.step, 0, len(self.v) - 1.001)
        i = int(x)
        return lerp(self.v[i], self.v[i + 1], x - i)


class Performance:
    def __init__(self):
        self.path = _Grid(lambda f: (foot_state('L', f)[0] + foot_state('R', f)[0]) / 2, 3.2)
        self.sway = _Grid(lambda f: _swing(f)[0], 2.2)
        self.rise = _Grid(lambda f: _swing(f)[1], 1.2)
        self.root_rot = Matrix.Rotation(ROBOT_HEADING, 4, 'Z')
        self.head_lag = None
        self.ant = None
        self._springs()

    def root(self, s):
        return Matrix.Translation(ROBOT_END + FWD * s) @ self.root_rot

    def can_matrix(self, f):
        s = self.path(f)
        swing = impulse(f - 1.5, 5.0, 13.0)
        h = T_canh(f) - 0.0065 * impulse(f) + 0.004 * self.rise(f - 2)
        fwd = T_canf(f) + 0.006 * swing
        tilt = math.radians(T_tilt(f) + 8.0 * swing)
        pour = smooth((f - 112) / 8) * (1 - smooth((f - 166) / 8))
        h += 0.0016 * math.sin(f * 0.37) * pour
        tilt += math.radians(0.9) * math.sin(f * 0.51) * pour
        roll = 0.05 * self.sway(f - 3)
        return self.root(s) @ Matrix.Rotation(T_canyaw(f), 4, 'Z') @ \
            Matrix.Translation((fwd, -0.004 * self.sway(f - 3), h)) @ \
            Matrix.Rotation(roll, 4, 'X') @ Matrix.Rotation(tilt, 4, 'Y')

    def body(self, f):
        s = self.path(f)
        sway = self.sway(f)
        kick = impulse(f)
        breathe = 0.0009 * math.sin(f * 0.19)
        hipz = HIP_Z + T_hipz(f) + 0.0065 * self.rise(f) - 0.0095 * kick + breathe
        root = self.root(s)
        pelvis = root @ Matrix.Translation((T_hips(f), 0.014 * sway, hipz)) @ \
            Matrix.Rotation(-0.06 * sway, 4, 'X') @ Matrix.Rotation(T_torso(f) * 0.35, 4, 'Y')
        torso = pelvis @ Matrix.Translation((0, 0, 0.012)) @ \
            Matrix.Rotation(0.12 * sway, 4, 'X') @ Matrix.Rotation(T_torso(f) * 0.65 + 0.055 * kick, 4, 'Y') @ \
            Matrix.Rotation(0.07 * self.sway(f - 2) + T_turn(f), 4, 'Z')
        return root, pelvis, torso

    def head(self, f, torso):
        lag = self.lag(f) if self.head_lag else (0.0, 0.0)
        return torso @ Matrix.Translation(NECK_TOP) @ Matrix.Rotation(T_yaw(f), 4, 'Z') @ \
            Matrix.Rotation(T_pitch(f) + lag[0], 4, 'Y') @ Matrix.Rotation(T_roll(f) + lag[1], 4, 'X')

    def lag(self, f):
        x = clamp((f + 2) * 8, 0, len(self.head_lag) - 1.001)
        i = int(x)
        a, b = self.head_lag[i], self.head_lag[i + 1]
        return lerp(a[0], b[0], x - i), lerp(a[1], b[1], x - i)

    def antenna(self, f):
        x = clamp((f + 2) * 8, 0, len(self.ant) - 1.001)
        i = int(x)
        a, b = self.ant[i], self.ant[i + 1]
        return lerp(a[0], b[0], x - i), lerp(a[1], b[1], x - i)

    def _springs(self):
        """Overlapping action: integrate damped springs driven by the parent's acceleration."""
        sub = 8
        n = (NFRAMES + 4) * sub
        dt = 1.0 / (FPS * sub)

        def drive(point_fn, w, zeta, gain, limit):
            pts = [point_fn(-2 + i / sub) for i in range(n)]
            h = sub // 2
            q = [0.0, 0.0]
            qd = [0.0, 0.0]
            out = []
            for i in range(n):
                a, b, c = pts[max(i - h, 0)][0], pts[i][0], pts[min(i + h, n - 1)][0]
                acc = (a - 2 * b + c) / (h * dt) ** 2
                if acc.length > 6:
                    acc *= 6 / acc.length
                inv = pts[i][1].to_3x3().inverted()
                al = inv @ acc
                force = (-al.x - 0.5 * al.z, al.y)
                for k in range(2):
                    qd[k] += (-w * w * q[k] - 2 * zeta * w * qd[k] + gain * force[k]) * dt
                    q[k] += qd[k] * dt
                    q[k] = clamp(q[k], -limit, limit)
                out.append((q[0], q[1]))
            return out

        def neck(f):
            _, _, torso = self.body(f)
            return torso @ NECK_TOP, torso

        self.head_lag = drive(neck, TAU * 2.6, 0.24, 7.0, 0.22)

        def crown(f):
            _, _, torso = self.body(f)
            h = self.head(f, torso)
            return h @ V(-0.008, 0, 0.12), h

        self.ant = drive(crown, TAU * 3.4, 0.055, 16.0, 0.75)

    def pose(self, f):
        root, pelvis, torso = self.body(f)
        head = self.head(f, torso)
        can = self.can_matrix(f)
        P = {'pelvis': pelvis, 'torso': torso, 'head': head, 'can': can}
        # Legs.
        for side, sgn in (('L', 1), ('R', -1)):
            s, z, fp = foot_state(side, f)
            ankle = self.root(s) @ V(0.0, sgn * 0.033, 0.022 + z)
            hip = pelvis @ V(0.0, sgn * 0.030, -0.006)
            knee, ankle2 = ik2(hip, ankle, THIGH, SHIN, FWD + root.col[1].xyz * sgn * 0.12)
            if (ankle2 - ankle).length > 1e-5:
                ankle = ankle2
            fwd = root.col[0].xyz
            P['thigh' + side] = align(hip, knee, fwd)
            P['shin' + side] = align(knee, ankle, fwd)
            P['foot' + side] = Matrix.Translation(ankle) @ self.root_rot @ Matrix.Rotation(fp, 4, 'Y')
        # Arms reach for the can.
        for side, sgn in (('L', 1), ('R', -1)):
            sh = torso @ V(SHOULDER[0], sgn * SHOULDER[1], SHOULDER[2])
            grip = can @ CAN_GRIP[side]
            lat = torso.col[1].xyz * sgn
            wrist = grip + can.col[1].xyz * sgn * 0.004 - can.col[0].xyz * 0.006
            elbow, wrist = ik2(sh, wrist, UPPER, FORE, lat * 1.0 - Vector((0, 0, 0.75)) - torso.col[0].xyz * 0.45)
            fwd = torso.col[0].xyz
            P['upper' + side] = align(sh, elbow, fwd)
            P['fore' + side] = align(elbow, wrist, fwd)
            P['hand' + side] = Matrix.Translation(grip) @ can.to_quaternion().to_matrix().to_4x4()
        # Eyelids.
        eye = head @ Matrix.Translation(EYE_C)
        P['lidup'] = eye @ Matrix.Rotation(math.radians(T_lidup(f)), 4, 'Y')
        P['lidlo'] = eye @ Matrix.Rotation(math.radians(T_lidlo(f)), 4, 'Y')
        P['iris'] = head @ Matrix.Translation((0.0535, 0, 0.042))
        # Antenna chain.
        bx, by = self.antenna(f)
        m = head @ Matrix.Translation((-0.010, 0, 0.0875)) @ Matrix.Rotation(-0.16, 4, 'Y')
        for k in range(3):
            m = m @ Matrix.Rotation(bx * 0.42, 4, 'Y') @ Matrix.Rotation(by * 0.42, 4, 'X')
            P['ant%d' % k] = m.copy()
            m = m @ Matrix.Translation((0, 0, 0.021))
        P['needle'] = torso @ Matrix.Translation((0.0578, 0, 0.060)) @ Matrix.Rotation(T_needle(f), 4, 'X')
        return P


# --------------------------------------------------------------------------- model
def build_models():
    enamel = mt.enamel("enamel_teal", mt.lin(86, 146, 134), mt.lin(68, 120, 116), chip=0.645, seed=1.0)
    enamel_h = mt.enamel("enamel_head", mt.lin(98, 158, 144), mt.lin(80, 134, 128), chip=0.66, seed=4.0)
    brass = mt.brass()
    copper = mt.copper()
    iron = mt.dark_metal()
    boot = mt.enamel("enamel_boot", mt.lin(178, 108, 52), mt.lin(146, 82, 40), chip=0.62, seed=9.0)
    rub = mt.rubber()
    lens = mt.lens_glass()
    iris = mt.iris()
    black = mt.flat("eyeblack", mt.lin(14, 12, 12), 0.35, noise_scale=200.0, bump=0.1)
    bulb = mt.N("bulb")
    bulb = bulb.out(bulb.adds(bulb.pbsdf(mt.lin(255, 150, 60), 0.2), bulb.emission(mt.lin(255, 140, 40), 1.6)))
    face = mt.N("gaugeface")
    face = face.out(face.pbsdf(face.tex(tx.gauge_face(), face.uv(), 'EXTEND'), 0.45,
                               Emission_Color=(0.9, 0.75, 0.45, 1), Emission_Strength=0.04))
    plate = mt.N("numberplate")
    plate = plate.out(plate.pbsdf(plate.tex(tx.number_plate(), plate.uv(), 'EXTEND'), 0.35, 0.75))
    red = mt.flat("needle_red", mt.lin(178, 36, 24), 0.4, noise_scale=300.0, bump=0.0)

    parts = {}

    def done(key, b, sharp=40):
        parts[key] = b.obj("robot_" + key, "Robot", sharp=sharp)

    RX = math.pi / 2  # rotate Z-axis lathe to point along +X with ('Y', RX)

    # Pelvis
    b = MeshBuilder()
    b.add(lathe([(0, -0.018), (0.022, -0.017), (0.037, -0.010), (0.040, 0.0), (0.038, 0.009), (0.028, 0.014), (0, 0.015)], 48),
          iron, M(scale=(0.92, 1.08, 1)))
    b.add(torus(0.0405, 0.0028, 48, 8), brass, M((0, 0, 0.002), scale=(0.92, 1.08, 1)))
    for sgn in (1, -1):
        b.add(sphere(0.0115, 20, 12), brass, M((0, sgn * 0.031, -0.006)))
    done('pelvis', b)

    # Torso
    b = MeshBuilder()
    prof = [(0, 0.0), (0.028, 0.0008), (0.041, 0.007), (0.050, 0.019), (0.0565, 0.036), (0.0585, 0.055), (0.0568, 0.073),
            (0.051, 0.089), (0.040, 0.102), (0.027, 0.110), (0, 0.113)]
    sx, sy = 0.93, 1.05
    b.add(lathe(prof, 80), enamel, M(scale=(sx, sy, 1)))
    for z, r in ((0.030, 0.0545), (0.084, 0.0535)):
        b.add(torus(r, 0.0024, 80, 8), brass, M((0, 0, z), scale=(sx, sy, 1)))
        for k in range(16):
            a = TAU * (k + 0.5) / 16
            zz = z + (0.0065 if z < 0.05 else -0.0065)
            rr = 0.0556 if z < 0.05 else 0.0548
            b.add(sphere(0.0022, 10, 6), brass, M((rr * sx * math.cos(a), rr * sy * math.sin(a), zz)))
    # Neck bellows.
    for i, z in enumerate((0.1135, 0.1185, 0.1235)):
        b.add(torus(0.0215 - i * 0.0012, 0.0036, 32, 8), rub, M((0, 0, z)))
    b.add(lathe([(0.016, 0.108), (0.016, 0.130)], 24), iron)
    # Chest gauge.
    b.add(lathe([(0, 0.0), (0.0185, 0.0), (0.020, 0.004), (0.019, 0.009), (0.0165, 0.010), (0.0158, 0.0075), (0, 0.0075)], 48),
          brass, M((0.0485, 0, 0.060), (0, RX, 0)))
    n = 40
    verts = [V(0.0564, 0, 0.060)]
    for k in range(n):
        a = TAU * k / n
        verts.append(V(0.0564, 0.0158 * math.cos(a), 0.060 + 0.0158 * math.sin(a)))
    faces, uvs = [], []
    for k in range(n):
        f = [0, 1 + k, 1 + (k + 1) % n]
        faces.append(f)
        uvs.append([(0.5 + 0.5 * verts[i].y / 0.0158, 0.5 + 0.5 * (verts[i].z - 0.060) / 0.0158) for i in f])
    b.add((verts, faces, uvs), face, smooth_shade=False)
    # Back tank with filler cap and pipe.
    b.add(lathe([(0, 0), (0.018, 0.001), (0.024, 0.008), (0.024, 0.062), (0.018, 0.069), (0, 0.070)], 40), copper,
          M((-0.062, 0, 0.022)))
    for z in (0.034, 0.078):
        b.add(torus(0.0246, 0.0022, 40, 8), brass, M((-0.062, 0, z)))
    b.add(lathe([(0, 0), (0.008, 0), (0.008, 0.008), (0.010, 0.009), (0.010, 0.014), (0, 0.015)], 24), brass, M((-0.062, 0, 0.091)))
    b.add(tube(bezier((-0.062, 0.016, 0.086), (-0.055, 0.04, 0.12), (-0.02, 0.05, 0.115), (-0.005, 0.046, 0.096), 16), 0.0032, 8), copper)
    # Shoulder sockets.
    for sgn in (1, -1):
        b.add(torus(0.0125, 0.0035, 32, 8), brass, M((0, sgn * 0.0590, 0.078), (math.pi / 2, 0, 0)))
    # Stamped number plate on the camera side.
    w, h = 0.017, 0.0085
    verts = []
    faces, uvs = [], []
    ns = 8
    for i in range(ns + 1):
        u = i / ns
        a = math.radians(-90) + (u - 0.5) * 2 * w / 0.06
        for j, z in enumerate((0.046 - h, 0.046 + h)):
            r = 0.0602
            verts.append(V(r * sx * math.cos(a) + 0.006, r * sy * math.sin(a), z))
    for i in range(ns):
        f = [i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1]
        faces.append(f)
        uvs.append([(i / ns, 0), ((i + 1) / ns, 0), ((i + 1) / ns, 1), (i / ns, 1)])
    b.add((verts, faces, uvs), plate)
    for u in (0.04, 0.96):
        a = math.radians(-90) + (u - 0.5) * 2 * w / 0.06
        b.add(sphere(0.0015, 8, 6), iron, M((0.0605 * sx * math.cos(a) + 0.006, 0.0605 * sy * math.sin(a), 0.046)))
    done('torso', b)

    # Head
    b = MeshBuilder()
    hprof = [(0, 0.0), (0.028, 0.0005), (0.044, 0.005), (0.0535, 0.017), (0.0565, 0.032), (0.0555, 0.048),
             (0.0500, 0.063), (0.0385, 0.076), (0.021, 0.0855), (0, 0.089)]
    hx, hy = 0.95, 1.10
    b.add(lathe(hprof, 80), enamel_h, M(scale=(hx, hy, 1)))
    b.add(torus(0.0536, 0.0024, 80, 8), brass, M((0, 0, 0.017), scale=(hx, hy, 1)))
    # Eye housing.
    b.add(lathe([(0.0325, -0.016), (0.0315, 0.004), (0.030, 0.008), (0.026, 0.009), (0.0245, 0.006), (0.0235, -0.002)], 64),
          brass, M((0.0525, 0, 0.042), (0, RX, 0)))
    b.add(lathe([(0, 0.0), (0.024, 0.0)], 48), black, M((0.0520, 0, 0.042), (0, RX, 0)))
    for k in range(6):
        a = TAU * (k + 0.5) / 6
        b.add(sphere(0.002, 10, 6), iron, M((0.0608, 0.0285 * math.cos(a), 0.042 + 0.0285 * math.sin(a))))
    # Glass dome over the eye.
    R_, ang = 0.0336, math.asin(0.0245 / 0.0336)
    dome = [(R_ * math.sin(ang * (1 - i / 10)), R_ * math.cos(ang * (1 - i / 10))) for i in range(11)]
    b.add(lathe(dome, 56), lens, M(EYE_C, (0, RX, 0)))
    for sgn in (1, -1):  # "ears"
        b.add(lathe([(0.020, -0.006), (0.019, 0.004), (0.015, 0.007), (0, 0.008)], 40), brass,
              M((-0.004, sgn * 0.0605, 0.042), (-sgn * math.pi / 2, 0, 0)))
        b.add(lathe([(0.007, 0.004), (0.006, 0.012), (0, 0.013)], 16), iron,
              M((-0.004, sgn * 0.0605, 0.042), (-sgn * math.pi / 2, 0, 0)))
    b.add(lathe([(0.009, -0.003), (0.008, 0.002), (0.004, 0.005), (0, 0.006)], 24), brass, M((-0.010, 0, 0.0855)))
    done('head', b)

    b = MeshBuilder()
    b.add(lathe([(0, 0.0005), (0.0215, 0.0005), (0.022, 0.0), (0, 0.0)], 56), iris, M(rot=(0, RX, 0)))
    done('iris', b)

    # Eyelids: spherical shells around the eye centre.
    for key, lo, hi in (('lidup', 1.0, 52.0), ('lidlo', -54.0, -6.0)):
        nu, nv = 24, 10
        verts, faces = [], []
        for layer, rad in enumerate((0.0362, 0.0348)):
            for j in range(nv + 1):
                for i in range(nu + 1):
                    az = math.radians(-50 + 100 * i / nu)
                    a_, b_ = lo, hi
                    if key == 'lidlo':
                        b_ = hi + 28 * math.cos(az * 1.75)
                    el = math.radians(a_ + (b_ - a_) * j / nv)
                    verts.append(V(rad * math.cos(el) * math.cos(az), rad * math.cos(el) * math.sin(az), rad * math.sin(el)))
        W = nu + 1
        L = W * (nv + 1)
        for layer in (0, 1):
            for j in range(nv):
                for i in range(nu):
                    a = layer * L + j * W + i
                    f = [a, a + 1, a + W + 1, a + W]
                    faces.append(f if layer == 0 else f[::-1])
        rim = [i for i in range(W)] + [j * W + nu for j in range(1, nv + 1)] + [nv * W + i for i in range(nu - 1, -1, -1)] + \
              [j * W for j in range(nv - 1, 0, -1)]
        for k in range(len(rim)):
            a, c = rim[k], rim[(k + 1) % len(rim)]
            faces.append([c, a, a + L, c + L])
        b = MeshBuilder()
        b.add((verts, faces), enamel_h)
        edge_j = 0 if key == 'lidup' else nv
        b.add(tube([verts[edge_j * W + i] for i in range(W)], 0.0016, 6), brass)
        done(key, b)

    # Antenna.
    for k in range(3):
        b = MeshBuilder()
        b.add(tube([V(0, 0, 0), V(0, 0, 0.0212)], 0.00135 - k * 0.00018, 8), iron)
        b.add(sphere(0.0019, 8, 6), brass)
        if k == 2:
            b.add(sphere(0.0068, 20, 12), bulb, M((0, 0, 0.0255)))
            b.add(torus(0.0036, 0.0012, 20, 6), brass, M((0, 0, 0.0198)))
        done('ant%d' % k, b)

    b = MeshBuilder()
    b.add(tube([V(0.0, 0, -0.003), V(0.0, 0, 0.0125)], [0.0011, 0.0003], 6), red)
    b.add(sphere(0.0022, 10, 6), brass)
    done('needle', b)

    # Arms, hands.
    for side, sgn in (('L', 1), ('R', -1)):
        b = MeshBuilder()
        b.add(sphere(0.0135, 24, 14), iron)
        b.add(tube([V(0, 0, -0.006), V(0, 0, -UPPER)], 0.0070, 16), brass)
        b.add(lathe([(0.0085, -0.044), (0.0112, -0.040), (0.0112, -0.016), (0.0085, -0.012)], 24), enamel)
        done('upper' + side, b)
        b = MeshBuilder()
        b.add(sphere(0.0112, 24, 14), brass)
        b.add(tube([V(0, 0, -0.004), V(0, 0, -0.022)], 0.0068, 16), iron)
        b.add(lathe([(0.0075, -0.020), (0.0125, -0.026), (0.0135, -0.050), (0.0115, -0.056), (0.0085, -0.058), (0, -0.058)], 28), enamel)
        b.add(torus(0.0128, 0.0021, 28, 8), brass, M((0, 0, -0.050)))
        b.add(sphere(0.0085, 16, 10), iron, M((0, 0, -FORE)))
        done('fore' + side, b)
        # Hand: fingers wrap the can body exactly (authored in can space, origin at the grip).
        b = MeshBuilder()
        grip = CAN_GRIP[side]

        def on_can(a_deg, z, r=0.0425):
            a = math.radians(a_deg)
            return V(r * math.cos(a), sgn * r * math.sin(a), z) - grip

        b.add(sphere(0.0105, 20, 12, sx=1.15, sy=0.62, sz=1.1), iron, M((0, sgn * 0.001, 0)))
        for k, z in enumerate((-0.017, -0.030, -0.043)):
            pts = [V(0.0, sgn * 0.0, (z - grip.z) * 0.7)] + [on_can(a, z) for a in (88, 70, 52, 36)]
            b.add(tube(pts, [0.0050, 0.0046, 0.0044, 0.0040, 0.0036], 10), iron)
            for p, r in ((pts[1], 0.0050), (pts[3], 0.0046)):
                b.add(sphere(r, 12, 8), brass, M(p))
            b.add(sphere(0.0038, 10, 8), rub, M(pts[-1]))
        thumb = [V(0, 0, 0.004), on_can(108, -0.016, 0.044), on_can(128, -0.014, 0.043)]
        b.add(tube(thumb, [0.0052, 0.0046, 0.004], 10), iron)
        b.add(sphere(0.0041, 10, 8), rub, M(thumb[-1]))
        done('hand' + side, b)

        b = MeshBuilder()
        b.add(sphere(0.0105, 16, 10), brass)
        b.add(tube([V(0, 0, -0.004), V(0, 0, -THIGH)], 0.0082, 14), iron)
        b.add(lathe([(0.009, -0.028), (0.0108, -0.024), (0.0108, -0.012), (0.009, -0.009)], 20), enamel)
        done('thigh' + side, b)
        b = MeshBuilder()
        b.add(sphere(0.0108, 20, 12), brass)
        b.add(tube([V(0, 0, -0.004), V(0, 0, -SHIN)], 0.0070, 14), iron)
        b.add(lathe([(0.0085, -0.034), (0.0118, -0.031), (0.0105, -0.012), (0.008, -0.009)], 20), enamel)
        done('shin' + side, b)
        b = MeshBuilder()
        b.add(sphere(0.0095, 16, 10), iron)
        b.add(rbox(0.058, 0.042, 0.017, 0.0080, 4), boot, M((0.009, 0, -0.0095)))
        b.add(rbox(0.063, 0.046, 0.0062, 0.0028, 2), rub, M((0.009, 0, -0.0187)))
        b.add(lathe([(0.0145, -0.007), (0.0145, 0.000), (0.012, 0.004), (0.0095, 0.005)], 24), boot, M((-0.002, 0, -0.001)))
        b.add(torus(0.0135, 0.0018, 24, 8), brass, M((-0.002, 0, 0.0015)))
        for yy in (-0.0215, 0.0215):
            b.add(sphere(0.0026, 10, 6), brass, M((0.018, yy, -0.008)))
        done('foot' + side, b)

    # Watering can, origin at the tilt pivot.
    b = MeshBuilder()
    body = [(0, -0.0600), (0.0340, -0.0600), (0.0378, -0.0565), (0.0380, -0.052), (0.0380, -0.004), (0.0398, -0.001),
            (0.0400, 0.003), (0.0378, 0.0046), (0.0360, 0.002), (0.0355, -0.006), (0.0355, -0.052), (0.033, -0.0555), (0, -0.0555)]
    b.add(lathe(body, 72), copper)
    for z in (-0.047, -0.012):
        b.add(torus(0.0385, 0.0017, 72, 8), brass, M((0, 0, z)))
    b.add(lathe([(0, 0.0036), (0.036, 0.0016)], 40, math.radians(90), math.radians(270)), copper)
    b.add(tube([V(0, 0.036, 0.002), V(0, -0.036, 0.002)], 0.0015, 8), brass)
    base, tip = V(0.033, 0, -0.047), V(0.1075, 0, 0.0045)
    b.add(tube([base, base.lerp(tip, 0.35), base.lerp(tip, 0.7), tip], [0.0092, 0.0075, 0.0062, 0.0055], 20), copper)
    for t, r in ((0.08, 0.0092), (0.93, 0.0060)):
        p = base.lerp(tip, t)
        b.add(torus(r, 0.0016, 24, 8), brass, align(p, p - ROSE_DIR, (0, 1, 0)))
    b.add(tube([V(0.037, 0, -0.012), V(0.078, 0, -0.016)], 0.0022, 8), brass)
    rose = [(0.0052, -0.016), (0.0068, -0.012), (0.0160, -0.001), (0.0168, 0.0016), (0.0150, 0.0026), (0, 0.0040)]
    m_rose = align(ROSE_TIP - ROSE_DIR * 0.003, ROSE_TIP - ROSE_DIR * 1.0, (0, 1, 0))
    b.add(lathe(rose, 40), brass, m_rose)
    for r, k_n in ((0.0, 1), (0.0055, 6), (0.0108, 12)):
        for k in range(k_n):
            a = TAU * k / k_n
            zz = 0.0040 - 0.0014 * (r / 0.015) ** 2
            b.add(sphere(0.0011, 8, 6, sz=0.4), black, m_rose @ M((r * math.cos(a), r * math.sin(a), zz)))
    b.add(tube(bezier((-0.037, 0, -0.008), (-0.058, 0, 0.000), (-0.058, 0, -0.044), (-0.037, 0, -0.048), 24), 0.0034, 10), brass)
    b.add(tube(bezier((-0.031, 0, 0.003), (-0.030, 0, 0.042), (0.028, 0, 0.042), (0.030, 0, 0.003), 24), 0.0033, 10), brass)
    for k in range(14):
        a = TAU * k / 14
        b.add(sphere(0.0017, 8, 6), brass, M((0.0382 * math.cos(a), 0.0382 * math.sin(a), -0.0525)))
    done('can', b)
    return parts


def build():
    perf = Performance()
    parts = build_models()
    key = Keyer()
    for f in range(1, NFRAMES + 1):
        P = perf.pose(f)
        for name, ob in parts.items():
            key(ob, P[name], f)
    # Animated eye glow.
    import bpy
    nd = bpy.data.materials['iris'].node_tree.nodes['eye_strength']
    for f in range(1, NFRAMES + 1):
        nd.outputs[0].default_value = T_eye(f)
        nd.outputs[0].keyframe_insert('default_value', frame=f)
    # A small warm spill from the eye.
    lamp = bpy.data.lights.new("eye_spill", 'POINT')
    lamp.color = (1.0, 0.55, 0.16)
    lamp.shadow_soft_size = 0.012
    from util import add_object
    lo = add_object("eye_spill", lamp, "Robot")
    for f in range(1, NFRAMES + 1):
        head = perf.pose(f)['head']
        lo.location = head @ V(0.082, 0, 0.040)
        lo.keyframe_insert('location', frame=f)
        lamp.energy = 0.0065 * T_eye(f)
        lamp.keyframe_insert('energy', frame=f)
    return perf, parts
