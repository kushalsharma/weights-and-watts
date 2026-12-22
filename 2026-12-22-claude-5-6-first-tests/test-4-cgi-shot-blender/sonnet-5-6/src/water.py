"""Ballistic water from the rose: coherent threads that break into drops, splashes and a wetting patch.

Every parcel leaves the can at time tau with the spout's velocity and then only feels gravity, so the
stream's shape at any frame is exactly what the moving can threw out.
"""
import math
import random
import bpy
from mathutils import Vector, Matrix

import materials as mt
from robot import ROSE_TIP, ROSE_DIR
from util import (MeshBuilder, M, V, tube, icosphere, add_object, show_only_on, lerp, clamp, smooth, Track, TAU, FPS,
                  NFRAMES, SOIL_Z)

G = Vector((0, 0, -9.81))
FLOW = Track([(1, 0.0), (113.5, 0.0), (117, 0.42), (124, 0.92), (132, 1.0), (160, 0.95), (169, 0.62), (174, 0.15),
              (176, 0.0), (240, 0.0)])
BREAK_AGE = 0.062
DROP_RATE = 62.0  # drops per second per jet once the thread breaks


class Water:
    def __init__(self, perf, plant):
        self.perf, self.plant = perf, plant
        self.mat = mt.water()
        R = random.Random(31)
        self.jets = []
        for r, n, off in ((0.0, 1, 0.0), (0.0058, 5, 0.2), (0.0112, 8, 0.6)):
            for k in range(n):
                a = TAU * (k + off) / n
                side = V(0, 1, 0)
                up = ROSE_DIR.cross(side).normalized()
                off_v = side * math.cos(a) * r + up * math.sin(a) * r
                d = (ROSE_DIR + off_v * 9.0).normalized()
                self.jets.append((ROSE_TIP + off_v, d, R.uniform(0.9, 1.1), R.uniform(0, TAU), R.uniform(17, 27)))
        self.bead = icosphere(1.0, 1)
        self.bead2 = icosphere(1.0, 2)
        self.hits = {}
        self.impacts = []  # (time, position, on_leaf)
        self.first_ground = None
        self.ground_pts = []
        self._trees = {}
        self._can = {}

    def can_at(self, frame):
        k = round(frame * 8)
        m = self._can.get(k)
        if m is None:
            m = self._can[k] = self.perf.can_matrix(k / 8)
        return m

    def emit(self, j, tau):
        """Parcel emitted at time tau (seconds) by jet j: origin, velocity, flow."""
        frame = tau * FPS + 1
        q = FLOW(frame)
        tip, d, gain, ph, _ = self.jets[j]
        m = self.can_at(frame)
        p = m @ tip
        v = (m.to_3x3() @ d).normalized() * (0.115 + 0.205 * q) * gain
        return p, v, q

    def tree(self, frame):
        k = int(frame) // 4 * 4
        if k not in self._trees:
            self._trees[k] = self.plant.collision_tree(k)
        return self._trees[k]

    def trace(self, p, v, frame, tmax=0.42):
        """Age at which a parcel first hits a leaf, soil, pot or sill; leaf index or None."""
        tree, owner = self.tree(frame)
        c = self.plant.center
        prev, a0 = p, 0.0
        step = 0.012
        a = step
        while a <= tmax:
            cur = p + v * a + G * (0.5 * a * a)
            d = cur - prev
            L = d.length
            hit, _, idx, dist = tree.ray_cast(prev, d / L, L)
            if hit is not None:
                return a0 + step * dist / L, owner[idx], hit
            r = math.hypot(cur.x - c.x, cur.y - c.y)
            floor = SOIL_Z + 0.004 if r < 0.050 else (0.075 if r < 0.063 else (0.013 if r < 0.07 else 0.001))
            if cur.z <= floor:
                t = clamp((prev.z - floor) / (prev.z - cur.z + 1e-9))
                return a0 + step * t, None, prev.lerp(cur, t)
            prev, a0 = cur, a
            a += step
        return tmax, None, prev

    def simulate(self):
        """Pre-compute every drop: when it is born, where it lands."""
        R = random.Random(77)
        self.drops = []
        t_first, t_last = (112 - 1) / FPS, (178 - 1) / FPS
        for j in range(len(self.jets)):
            k = 0
            while True:
                tau = t_first + (k + R.random() * 0.6) / DROP_RATE
                k += 1
                if tau > t_last:
                    break
                p, v, q = self.emit(j, tau)
                if q < 0.04:
                    continue
                v = v + Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))) * 0.009
                life, leaf, where = self.trace(p, v, tau * FPS + 1)
                self.drops.append((tau, p, v, q, life, leaf, where, R.uniform(0.8, 1.3)))
        # Two lazy last drips after the can has been tipped back.
        for tau, extra in (((180.0 - 1) / FPS, 1.9), ((186.0 - 1) / FPS, 1.6)):
            m = self.can_at(tau * FPS + 1)
            p = m @ (ROSE_TIP + V(0.001, 0, -0.012))
            v = Vector((0.02, -0.01, 0.0))
            life, leaf, where = self.trace(p, v, tau * FPS + 1, 0.6)
            self.drops.append((tau, p, v, 0.8, life, leaf, where, extra))
        self.splashes = []
        for tau, p, v, q, life, leaf, where, size in self.drops:
            t = tau + life
            frame = int(math.ceil(t * FPS + 1 - 1e-6))
            if frame > NFRAMES:
                continue
            self.impacts.append((t, where, leaf is not None))
            if leaf is not None:
                d = self.hits.setdefault(frame, {})
                d[leaf] = d.get(leaf, 0) + 1
            else:
                if self.first_ground is None or t < self.first_ground:
                    self.first_ground = t
                self.ground_pts.append(where)
            if R.random() < 0.34:
                for _ in range(R.randrange(2, 4)):
                    sv = Vector((R.gauss(0, 0.085), R.gauss(0, 0.085), R.uniform(0.07, 0.27)))
                    self.splashes.append((t, where + Vector((0, 0, 0.001)), sv, R.uniform(0.06, 0.15), R.uniform(0.0006, 0.0012)))
        return self.hits

    def _streak(self, b, pos, vel, r, prim):
        """A drop stretched along its velocity: hand-rolled motion blur for per-frame geometry."""
        sp = vel.length
        stretch = 1.0 + min(sp * 0.010 / (r * 2), 2.4)
        squeeze = stretch ** -0.35
        d = vel / sp if sp > 1e-5 else Vector((0, 0, -1))
        m = Matrix.Translation(pos) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ \
            Matrix.Diagonal((r * squeeze, r * squeeze, r * stretch, 1.0))
        b.add(prim, self.mat, m)

    def build(self):
        for f in range(112, NFRAMES + 1):
            t = (f - 1) / FPS
            b = MeshBuilder()
            # Unbroken threads near the rose.
            for j in range(len(self.jets)):
                run, rad = [], []
                _, _, _, ph, freq = self.jets[j]

                def flush():
                    if len(run) > 2:
                        b.add(tube(run, rad, 7), self.mat)
                    run.clear()
                    rad.clear()

                n = 22
                for i in range(n):
                    age = BREAK_AGE * (i / (n - 1)) * (0.9 + 0.3 * math.sin(ph + f * 1.7))
                    tau = t - age
                    p, v, q = self.emit(j, tau)
                    if q < 0.06:
                        flush()
                        continue
                    life = self.trace(p, v, tau * FPS + 1)[0] if i % 7 == 0 else None
                    if life is not None:
                        limit = life
                    if age > limit:
                        break
                    pos = p + v * age + G * (0.5 * age * age)
                    grow = age / BREAK_AGE
                    wob = 1.0 + 0.55 * grow * math.sin(tau * freq * TAU * 2.2 + ph)
                    run.append(pos)
                    rad.append(max(0.00022, 0.00096 * math.sqrt(q) * wob * (1.0 - 0.25 * grow)))
                flush()
            # Separate drops further down.
            for tau, p, v, q, life, leaf, where, size in self.drops:
                age = t - tau
                drip = size > 1.5
                if drip and -0.14 < age < 0.0:  # a drop swelling on the rose before it lets go
                    m = self.can_at(f)
                    g = 1.0 + age / 0.14
                    r = 0.0012 + 0.0016 * g
                    b.add(self.bead2, self.mat, M(m @ (ROSE_TIP + V(0.001, 0, -0.012)), scale=(r, r, r * (1.0 + 0.5 * g))))
                    continue
                if age < (0.0 if drip else BREAK_AGE * 0.82) or age > life:
                    continue
                pos = p + v * age + G * (0.5 * age * age)
                vel = v + G * age
                r = 0.00125 * size * (0.7 + 0.45 * q)
                self._streak(b, pos, vel, r if not drip else 0.0026, self.bead2 if drip else self.bead)
            for t0, p, v, life, r in self.splashes:
                age = t - t0
                if 0.0 <= age <= life:
                    pos = p + v * age + G * (0.5 * age * age)
                    if pos.z > 0.0008:
                        self._streak(b, pos, v + G * age, r * (1 - 0.5 * age / life), self.bead)
            if b.v:
                ob = b.obj("water_%03d" % f, "Water", sharp=None)
                show_only_on(ob, f)
        self._wet_soil()

    def _wet_soil(self):
        nt = self.plant.soil_mat.node_tree
        c = self.plant.center
        if not self.ground_pts:
            return
        cx = sum(p.x - c.x for p in self.ground_pts) / len(self.ground_pts)
        cy = sum(p.y - c.y for p in self.ground_pts) / len(self.ground_pts)
        nt.nodes['wet_x'].outputs[0].default_value = cx * 0.8
        nt.nodes['wet_y'].outputs[0].default_value = cy * 0.8
        f0 = self.first_ground * FPS + 1
        rad = Track([(1, -0.04), (f0 - 1, -0.04), (f0 + 3, 0.010), (f0 + 20, 0.030), (178, 0.047), (240, 0.058)])
        sock = nt.nodes['wet_radius'].outputs[0]
        for f in range(1, NFRAMES + 1):
            sock.default_value = rad(f)
            sock.keyframe_insert('default_value', frame=f)
