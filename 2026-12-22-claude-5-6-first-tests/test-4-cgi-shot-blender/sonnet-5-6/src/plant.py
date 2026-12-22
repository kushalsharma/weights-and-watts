"""The single plant: pot, soil, a stem that lifts, leaves that bounce, and a bud that opens."""
import math
import random
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

import materials as mt
import textures as tx
from foliage import blade
from environment import pot, _rough
from util import (MeshBuilder, M, V, lathe, tube, sphere, icosphere, bezier, add_object, lerp, clamp, smooth, smoother,
                  Track, Keyer, TAU, FPS, NFRAMES, POT_CENTER, SOIL_Z, FWD)

PERK = Track([(1, 0.0), (130, 0.0), (168, 0.35), (205, 0.85), (222, 1.04), (236, 1.0), (240, 1.0)])
BLOOM = Track([(1, 0.0), (182, 0.0), (196, 0.16), (214, 0.78), (228, 1.0), (240, 1.02)])

# Yaw (deg, world), attach fraction, length, pitch droopy, pitch happy. Positive pitch = tip raised (deg).
ROSE_SIDE = math.degrees(math.atan2(-FWD.y, -FWD.x))  # direction back toward the robot
LEAVES = [
    (ROSE_SIDE + 52, 0.10, 0.062, -14, 12),
    (ROSE_SIDE - 58, 0.19, 0.066, -18, 10),
    (ROSE_SIDE + 180, 0.24, 0.070, -6, 28),
    (ROSE_SIDE + 118, 0.36, 0.064, -10, 30),
    (ROSE_SIDE - 122, 0.44, 0.060, -16, 26),
    (ROSE_SIDE + 4, 0.30, 0.044, -30, -4),
    (ROSE_SIDE - 168, 0.60, 0.046, -4, 40),
    (ROSE_SIDE + 72, 0.66, 0.036, 0, 40),
]


def stem_points(k):
    """Stem polyline in pot space; k=0 drooping, k=1 upright."""
    base = V(0, 0, SOIL_Z - 0.006)
    lean = FWD * 0.012 + V(0, -0.012, 0)
    up = bezier(base, base + V(-0.006, 0, 0.045), V(0, 0, 0.11) + lean * 0.4, V(0, 0, 0.158) + lean, 24)
    dr = bezier(base, base + V(-0.006, 0, 0.042), V(0.006, -0.004, 0.118) + lean * 0.8, FWD * 0.032 + V(0, -0.022, 0.134), 24)
    return [d.lerp(u, k) for d, u in zip(dr, up)]


class Plant:
    def __init__(self):
        self.droplets = []
        R = random.Random(17)
        self.center = Vector((POT_CENTER.x, POT_CENTER.y, 0.0))
        self._pot(R)
        self._stem()
        self._leaves(R)
        self._flower(R)

    # ------------------------------------------------------------------ pot and soil
    def _pot(self, R):
        M_ = {'terra': mt.terracotta("terracotta_hero", 7.7), 'terra2': mt.terracotta("terracotta_saucer", 2.2)}
        pot(M_, (self.center.x, self.center.y, 0.0035), (0, 0, 2.2), s=1.02, name="hero_pot")
        b = MeshBuilder()
        b.add(lathe([(0, 0), (0.052, 0), (0.060, 0.003), (0.064, 0.012), (0.061, 0.0128), (0.0575, 0.005), (0, 0.0044)], 72),
              M_['terra2'])
        b.obj("saucer", "Plant", sharp=45, matrix=M((self.center.x, self.center.y, 0.0)))
        self.soil_mat = mt.soil("potsoil")
        nr, na = 26, 72
        verts, faces = [V(0, 0, SOIL_Z + 0.002)], []
        for i in range(1, nr + 1):
            r = 0.0493 * i / nr
            for j in range(na):
                a = TAU * j / na
                p = V(r * math.cos(a), r * math.sin(a), 0)
                h = noise.fractal(p * 140, 0.8, 2.0, 4) * 0.0028 + noise.noise(p * 420) * 0.0011
                p.z = SOIL_Z + 0.002 * (1 - (i / nr) ** 2) + h * (1 - 0.6 * (i / nr) ** 6)
                verts.append(p)
        for j in range(na):
            faces.append([0, 1 + j, 1 + (j + 1) % na])
        for i in range(nr - 1):
            for j in range(na):
                a = 1 + i * na + j
                b_ = 1 + i * na + (j + 1) % na
                faces.append([a, a + na, b_ + na, b_])
        b = MeshBuilder()
        b.add((verts, faces), self.soil_mat)
        grit = mt.flat("grit", mt.lin(186, 170, 140), 0.8, noise_scale=600.0)
        dark = mt.flat("clod", mt.lin(74, 48, 30), 0.95, noise_scale=500.0)
        clods = [_rough(icosphere(1.0, 1), 0.45, 2.3, s) for s in range(4)]
        for k in range(330):
            a, r = R.uniform(0, TAU), math.sqrt(R.random()) * 0.0475
            s = R.uniform(0.0009, 0.0026)
            b.add(clods[R.randrange(4)], grit if R.random() < 0.09 else dark,
                  M((r * math.cos(a), r * math.sin(a), SOIL_Z + 0.001 + s * 0.3),
                    (R.random() * 6, R.random() * 6, 0), (s, s, s * 0.75)), smooth_shade=False)
        self.soil = b.obj("soil", "Plant", sharp=40, matrix=M((self.center.x, self.center.y, 0.0)))

    # ------------------------------------------------------------------ stem
    def _stem(self):
        self.stem_mat = mt.flat("stem", mt.lin(112, 134, 52), 0.55, noise_scale=220.0, color2=mt.lin(128, 92, 44))

        def build(k):
            pts = stem_points(k)
            radii = [0.0036 - 0.0021 * i / (len(pts) - 1) for i in range(len(pts))]
            return tube(pts, radii, 12)

        b = MeshBuilder()
        b.add(build(0.0), self.stem_mat)
        ob = b.obj("plant_stem", "Plant", sharp=60, matrix=M((self.center.x, self.center.y, 0.0)))
        ob.shape_key_add(name="droop", from_mix=False)
        kb = ob.shape_key_add(name="lifted", from_mix=False)
        kb.slider_min, kb.slider_max = -0.2, 1.2
        for i, p in enumerate(build(1.0)[0]):
            kb.data[i].co = p
        for f in range(1, NFRAMES + 1):
            kb.value = PERK(f)
            kb.keyframe_insert('value', frame=f)

    def stem_at(self, t, k):
        pts = stem_points(k)
        x = t * (len(pts) - 1)
        i = min(int(x), len(pts) - 2)
        return self.center + pts[i].lerp(pts[i + 1], x - i)

    # ------------------------------------------------------------------ leaves
    def _leaves(self, R):
        col, hgt = tx.leaf_textures("hero", 3, base=(58, 112, 40), pale=(104, 150, 46), vein=(178, 200, 104))
        col2, hgt2 = tx.leaf_textures("hero2", 8, base=(70, 122, 40), pale=(126, 160, 50), vein=(188, 204, 110),
                                      edge_brown=0.35)
        mats = [mt.leaf("leaf_a", col, hgt, trans=0.48), mt.leaf("leaf_b", col2, hgt2, trans=0.55)]
        self.leaves = []
        for i, (yaw, t, L, p0, p1) in enumerate(LEAVES):
            pl = L * 0.32  # petiole
            prim = blade(L, L * 0.80, 'ovate', cup=0.28, droop=0.20, wave=0.045, x0=pl, seed=i)
            b = MeshBuilder()
            b.add(prim, mats[0 if t < 0.5 else 1])
            b.add(tube(bezier((0, 0, 0), (pl * 0.4, 0, pl * 0.15), (pl * 0.8, 0, pl * 0.05), (pl * 1.05, 0, 0), 8),
                       [0.0016 - 0.0007 * j / 7 for j in range(8)], 8), self.stem_mat)
            # Midrib bulging on the underside.
            mid = [V(pl + L * u, 0, -0.20 * L * u * u - 0.0009) for u in (0.0, 0.2, 0.4, 0.6, 0.8, 0.93)]
            b.add(tube(mid, [0.0012, 0.0010, 0.0008, 0.0006, 0.0004, 0.0002], 6), self.stem_mat)
            ob = b.obj("leaf_%d" % i, "Plant", sharp=70)
            self.leaves.append({'ob': ob, 'yaw': math.radians(yaw), 't': t, 'L': L, 'p0': math.radians(p0),
                                'p1': math.radians(p1), 'roll': R.uniform(-0.22, 0.22), 'prim': prim, 'pl': pl,
                                'phase': R.uniform(0, 6.28)})

    def leaf_matrix(self, i, f, bob=0.0, twist=0.0):
        lf = self.leaves[i]
        k = PERK(f - 3 - 2 * i % 7)
        pitch = lerp(lf['p0'], lf['p1'], k) - bob + 0.012 * math.sin(f * 0.11 + lf['phase'])
        pos = self.stem_at(lf['t'], PERK(f))
        return Matrix.Translation(pos) @ Matrix.Rotation(lf['yaw'], 4, 'Z') @ Matrix.Rotation(-pitch, 4, 'Y') @ \
            Matrix.Rotation(lf['roll'] + twist, 4, 'X')

    def collision_tree(self, f):
        verts, faces, owner = [], [], []
        for i, lf in enumerate(self.leaves):
            m = self.leaf_matrix(i, f)
            v, fc = lf['prim'][0], lf['prim'][1]
            base = len(verts)
            verts.extend(m @ p for p in v)
            faces.extend([base + j for j in face] for face in fc)
            owner.extend([i] * len(fc))
        return BVHTree.FromPolygons(verts, faces), owner

    def animate_leaves(self, hits):
        """hits[f][i] = drops landing on leaf i at frame f; each one kicks a damped bob."""
        sub = 6
        key = Keyer()
        for i, lf in enumerate(self.leaves):
            w = TAU * (4.3 - 14 * (lf['L'] - 0.05))
            q = qd = tw = twd = 0.0
            dt = 1.0 / (FPS * sub)
            R = random.Random(100 + i)
            for f in range(1, NFRAMES + 1):
                for s in range(sub):
                    if s == 0 and hits.get(f, {}).get(i):
                        n = min(hits[f][i], 5)
                        qd += 0.55 * n * R.uniform(0.6, 1.2)
                        twd += R.uniform(-1.0, 1.0) * 0.55 * n
                    qd += (-w * w * q - 2 * 0.11 * w * qd) * dt
                    q += qd * dt
                    twd += (-w * w * 1.3 * tw - 2 * 0.12 * w * 1.14 * twd) * dt
                    tw += twd * dt
                    q = clamp(q, -0.3, 0.3)
                key(lf['ob'], self.leaf_matrix(i, f, q, tw), f)

    def wet_beads(self, hits, water_mat):
        """Droplets that stay on leaves after being splashed."""
        R = random.Random(55)
        first = {}
        for f in sorted(hits):
            for i, n in hits[f].items():
                first.setdefault(i, f)
        bead = icosphere(1.0, 2)
        for i, lf in enumerate(self.leaves):
            if i not in first:
                continue
            verts = lf['prim'][0]
            for k in range(9):
                p = verts[R.randrange(len(verts) // 6, len(verts) * 5 // 6)]
                s = R.uniform(0.0011, 0.0027)
                b = MeshBuilder()
                b.add(bead, water_mat, M((0, 0, 0), scale=(s, s, s * 0.68)))
                ob = b.obj("bead_%d_%d" % (i, k), "Water")
                ob.parent = lf['ob']
                ob.location = p + V(0, 0, s * 0.45)
                f0 = min(NFRAMES, first[i] + R.randrange(2, 30))
                for fr, hidden in ((1, True), (f0, False)):
                    ob.hide_render = ob.hide_viewport = hidden
                    ob.keyframe_insert('hide_render', frame=fr)
                    ob.keyframe_insert('hide_viewport', frame=fr)

    # ------------------------------------------------------------------ flower
    def _flower(self, R):
        pet = mt.petal()
        sep = mt.flat("sepal", mt.lin(96, 128, 46), 0.55, noise_scale=300.0, color2=mt.lin(140, 96, 48), trans=0.3)
        pollen = mt.flat("pollen", mt.lin(255, 188, 40), 0.7, noise_scale=900.0, color2=mt.lin(230, 130, 20), trans=0.3)
        self.petals = []

        def part(name, prim, mat):
            b = MeshBuilder()
            b.add(prim, mat)
            return b.obj(name, "Plant", sharp=70)

        for ring, (n, L, W, off, open_, closed, rad) in enumerate((
                (8, 0.031, 0.022, 0.0, 16, 78, 0.0046), (6, 0.024, 0.018, 0.4, 44, 86, 0.0030))):
            for k in range(n):
                prim = blade(L, W, 'petal', cup=0.55, droop=-0.10, wave=0.03, nv=16, nu=10, seed=ring * 20 + k)
                ob = part("petal_%d_%d" % (ring, k), prim, pet)
                self.petals.append({'ob': ob, 'yaw': TAU * (k + off) / n, 'open': math.radians(open_ + R.uniform(-7, 7)),
                                    'closed': math.radians(closed + R.uniform(-2, 2)), 'rad': rad,
                                    'delay': R.uniform(0, 7) + ring * 5, 'z': 0.0018 * ring, 'w': (0.62, 1.0)})
        for k in range(5):
            prim = blade(0.019, 0.0085, 'narrow', cup=0.7, droop=-0.18, wave=0.02, nv=10, nu=6, seed=90 + k)
            ob = part("sepal_%d" % k, prim, sep)
            self.petals.append({'ob': ob, 'yaw': TAU * (k + 0.25) / 5, 'open': math.radians(-24),
                                'closed': math.radians(70), 'rad': 0.0052, 'delay': -3, 'z': -0.0028, 'w': (1.0, 1.0)})
        b = MeshBuilder()
        b.add(sphere(0.0064, 24, 14, sz=0.75), sep, M((0, 0, -0.0035)))
        b.add(sphere(0.0046, 24, 12, sz=0.6), pollen, M((0, 0, 0.0012)))
        for k in range(26):
            a = k * 2.39996
            r = 0.0052 * math.sqrt((k + 0.5) / 26)
            top = V(r * 1.5 * math.cos(a), r * 1.5 * math.sin(a), 0.0095 - r * 0.6 + R.uniform(-.001, .001))
            b.add(tube([V(r * math.cos(a), r * math.sin(a), 0.001), top], 0.00028, 4), pollen)
            b.add(sphere(0.00085, 8, 6), pollen, M(top))
        self.heart = b.obj("flower_heart", "Plant", sharp=60)

    def animate_flower(self):
        key = Keyer()
        for f in range(1, NFRAMES + 1):
            k = PERK(f)
            pts = stem_points(k)
            tip = self.center + pts[-1]
            d = (pts[-1] - pts[-3]).normalized()
            # The face tilts toward the room and the low sun as it opens.
            aim = d.lerp(Vector((-0.10, -0.62, 0.78)), 0.35 + 0.35 * smooth(BLOOM(f))).normalized()
            base = Matrix.Translation(tip + d * 0.004) @ aim.to_track_quat('Z', 'Y').to_matrix().to_4x4()
            nod = 0.02 * math.sin(f * 0.13)
            base = base @ Matrix.Rotation(nod, 4, 'X')
            key(self.heart, base, f)
            self.heart.scale = (0.55 + 0.45 * smooth(BLOOM(f)),) * 3
            self.heart.keyframe_insert('scale', frame=f)
            for p in self.petals:
                o = smoother(clamp(BLOOM(f - p['delay'] * (1 - BLOOM(f) * 0.6))))
                o *= 1.0 + 0.10 * math.sin(math.pi * clamp((f - 216 - p['delay']) / 14))
                pitch = lerp(p['closed'], p['open'], o)
                m = base @ Matrix.Rotation(p['yaw'] + (1 - o) * 0.5, 4, 'Z') @ Matrix.Translation((p['rad'], 0, p['z'])) @ \
                    Matrix.Rotation(-pitch, 4, 'Y')
                key(p['ob'], m, f)
                grow = lerp(0.82, 1.0, o)
                p['ob'].scale = (grow, grow * lerp(p['w'][0], p['w'][1], o), grow)
                p['ob'].keyframe_insert('scale', frame=f)
