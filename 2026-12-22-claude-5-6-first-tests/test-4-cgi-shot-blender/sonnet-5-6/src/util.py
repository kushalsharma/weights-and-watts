"""Shared constants, geometry generators and animation helpers."""
import bpy
import bmesh
import math
import random
import numpy as np
from mathutils import Vector, Matrix, Quaternion, Euler, noise

FPS = 24
NFRAMES = 240
TAU = math.tau

# Direction *toward* the sunrise sun (behind the window, upper right).
SUN_AZ, SUN_EL = math.radians(36.0), math.radians(17.0)
SUN_DIR = Vector((math.sin(SUN_AZ) * math.cos(SUN_EL),
                  math.cos(SUN_AZ) * math.cos(SUN_EL),
                  math.sin(SUN_EL))).normalized()

# Stage layout (metres). Sill top is z = 0, camera looks toward +Y.
ROBOT_HEADING = math.radians(-24.0)
ROBOT_END = Vector((-0.128, 0.028, 0.0))
FWD = Vector((math.cos(ROBOT_HEADING), math.sin(ROBOT_HEADING), 0.0))
POT_CENTER = ROBOT_END + FWD * 0.232
SOIL_Z = 0.060


def V(*a):
    return Vector(a)


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def smooth(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def smoother(x):
    x = clamp(x)
    return x * x * x * (x * (x * 6 - 15) + 10)


class Track:
    """Keyframed scalar with clamped Catmull-Rom tangents (no overshoot at holds)."""

    def __init__(self, keys):
        self.f = [k[0] for k in keys]
        self.v = [k[1] for k in keys]
        n = len(keys)
        self.m = [0.0] * n
        for i in range(1, n - 1):
            d0 = (self.v[i] - self.v[i - 1]) / (self.f[i] - self.f[i - 1])
            d1 = (self.v[i + 1] - self.v[i]) / (self.f[i + 1] - self.f[i])
            if d0 * d1 > 0:
                m = (self.v[i + 1] - self.v[i - 1]) / (self.f[i + 1] - self.f[i - 1])
                lim = 3 * min(abs(d0), abs(d1))
                self.m[i] = math.copysign(min(abs(m), lim), m)

    def __call__(self, f):
        F, v, m = self.f, self.v, self.m
        if f <= F[0]:
            return v[0]
        if f >= F[-1]:
            return v[-1]
        i = 0
        while f > F[i + 1]:
            i += 1
        h = F[i + 1] - F[i]
        t = (f - F[i]) / h
        t2, t3 = t * t, t * t * t
        return ((2 * t3 - 3 * t2 + 1) * v[i] + (t3 - 2 * t2 + t) * h * m[i]
                + (-2 * t3 + 3 * t2) * v[i + 1] + (t3 - t2) * h * m[i + 1])


# --------------------------------------------------------------------------- objects
def collection(name):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


def add_object(name, data, coll="Scene"):
    ob = bpy.data.objects.new(name, data)
    collection(coll).objects.link(ob)
    return ob


class MeshBuilder:
    """Accumulates primitives (with material slots and UVs) into a single mesh."""

    def __init__(self):
        self.v, self.f, self.mi, self.uv, self.sm = [], [], [], [], []
        self.mats = []

    def slot(self, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def add(self, prim, mat, matrix=None, smooth_shade=True):
        verts, faces = prim[0], prim[1]
        uvs = prim[2] if len(prim) > 2 else None
        base = len(self.v)
        if matrix is None:
            self.v.extend(Vector(p) for p in verts)
        else:
            self.v.extend(matrix @ Vector(p) for p in verts)
        flip = matrix is not None and matrix.to_3x3().determinant() < 0
        si = self.slot(mat)
        for k, fc in enumerate(faces):
            idx = [base + i for i in fc]
            uv = uvs[k] if uvs else [(0.0, 0.0)] * len(fc)
            if flip:
                idx = idx[::-1]
                uv = uv[::-1]
            self.f.append(idx)
            self.uv.append(uv)
            self.mi.append(si)
            self.sm.append(smooth_shade)
        return self

    def mesh(self, name, sharp=38.0):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(p) for p in self.v], [], self.f)
        for m in self.mats:
            me.materials.append(m)
        me.polygons.foreach_set("material_index", np.array(self.mi, dtype=np.int32))
        me.polygons.foreach_set("use_smooth", np.array(self.sm, dtype=bool))
        uvl = me.uv_layers.new(name="UVMap")
        flat = np.array([c for face in self.uv for uv in face for c in uv], dtype=np.float32)
        uvl.data.foreach_set("uv", flat)
        me.update()
        if sharp is not None:
            me.set_sharp_from_angle(angle=math.radians(sharp))
        return me

    def obj(self, name, coll="Scene", sharp=38.0, matrix=None):
        ob = add_object(name, self.mesh(name, sharp), coll)
        if matrix is not None:
            ob.matrix_world = matrix
        return ob


def M(loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    return Matrix.LocRotScale(Vector(loc), Euler(rot, 'XYZ'), Vector(scale))


# --------------------------------------------------------------------------- primitives
def lathe(profile, seg=48, a0=0.0, a1=TAU):
    """Revolve (radius, z) points around Z. Zero radius becomes a pole."""
    full = abs((a1 - a0) - TAU) < 1e-6
    n = seg if full else seg + 1
    verts, rows = [], []
    for r, z in profile:
        if r <= 1e-9 and full:
            rows.append([len(verts)] * n)
            verts.append((0.0, 0.0, z))
        else:
            row = []
            for j in range(n):
                a = a0 + (a1 - a0) * j / seg
                row.append(len(verts))
                verts.append((r * math.cos(a), r * math.sin(a), z))
            rows.append(row)
    faces, uvs = [], []
    L = [0.0]
    for i in range(1, len(profile)):
        L.append(L[-1] + math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]))
    tot = L[-1] or 1.0
    for i in range(len(profile) - 1):
        A, B = rows[i], rows[i + 1]
        for j in range(seg):
            k = (j + 1) % n
            u0, u1, v0, v1 = j / seg, (j + 1) / seg, L[i] / tot, L[i + 1] / tot
            quad = [A[j], A[k], B[k], B[j]]
            uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            fc, fu = [], []
            for q, t in zip(quad, uv):
                if q not in fc:
                    fc.append(q)
                    fu.append(t)
            if len(fc) >= 3:
                faces.append(fc)
                uvs.append(fu)
    return verts, faces, uvs


def tube(points, radius, seg=10, caps=True, closed=False):
    """Sweep a circle along a polyline using parallel transport frames."""
    pts = [Vector(p) for p in points]
    n = len(pts)
    radii = radius if isinstance(radius, (list, tuple)) else [radius] * n
    tans = []
    for i in range(n):
        if closed:
            t = pts[(i + 1) % n] - pts[i - 1]
        else:
            t = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
        tans.append(t.normalized() if t.length > 1e-12 else Vector((0, 0, 1)))
    up = Vector((0, 0, 1)) if abs(tans[0].z) < 0.9 else Vector((1, 0, 0))
    nrm = (up - tans[0] * up.dot(tans[0])).normalized()
    verts, faces, uvs = [], [], []
    for i in range(n):
        t = tans[i]
        nrm = nrm - t * nrm.dot(t)
        if nrm.length < 1e-9:
            nrm = t.orthogonal()
        nrm.normalize()
        b = t.cross(nrm)
        for j in range(seg):
            a = TAU * j / seg
            verts.append(pts[i] + (nrm * math.cos(a) + b * math.sin(a)) * radii[i])
    rings = n if closed else n - 1
    for i in range(rings):
        i2 = (i + 1) % n
        for j in range(seg):
            k = (j + 1) % seg
            faces.append([i * seg + j, i * seg + k, i2 * seg + k, i2 * seg + j])
            uvs.append([(j / seg, i / n), ((j + 1) / seg, i / n), ((j + 1) / seg, (i + 1) / n), (j / seg, (i + 1) / n)])
    if caps and not closed:
        faces.append([j for j in range(seg)][::-1])
        uvs.append([(0.5, 0.5)] * seg)
        faces.append([(n - 1) * seg + j for j in range(seg)])
        uvs.append([(0.5, 0.5)] * seg)
    return verts, faces, uvs


def rbox(sx, sy, sz, bevel=0.002, bseg=2, cuts=0, jitter=0.0, jscale=30.0, seed=0):
    """Box with rounded edges, optionally subdivided and roughened with noise."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if cuts:
        for axis, size in ((0, sx), (1, sy), (2, sz)):
            step = max(sx, sy, sz) / cuts
            n = int(size / step)
            for k in range(1, n):
                co = [0, 0, 0]
                no = [0, 0, 0]
                co[axis] = -size / 2 + size * k / n
                no[axis] = 1
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                                       plane_co=co, plane_no=no)
    if bevel > 0:
        hx, hy, hz = sx / 2, sy / 2, sz / 2
        edges = []
        for e in bm.edges:
            mid = (e.verts[0].co + e.verts[1].co) / 2
            on = sum(abs(abs(mid[i]) - h) < 1e-6 for i, h in enumerate((hx, hy, hz)))
            if on >= 2:
                edges.append(e)
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=bseg, affect='EDGES', profile=0.5,
                        clamp_overlap=True)
    bm.normal_update()
    if jitter:
        off = Vector((seed * 7.13, seed * 3.77, seed * 1.91))
        moves = [(v, v.normal * noise.fractal(v.co * jscale + off, 0.7, 2.0, 4) * jitter) for v in bm.verts]
        for v, d in moves:
            v.co += d
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    verts = [v.co.copy() for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    uvs = []
    for f in faces:
        a, b, c = verts[f[0]], verts[f[1]], verts[f[2]]
        nrm = (b - a).cross(c - a)
        ax = max(range(3), key=lambda i: abs(nrm[i]))
        i, j = [k for k in range(3) if k != ax]
        uvs.append([(verts[q][i], verts[q][j]) for q in f])
    return verts, faces, uvs


def sphere(r, seg=24, rings=14, sx=1.0, sy=1.0, sz=1.0):
    prof = [(0.0 if i in (0, rings) else math.sin(math.pi * i / rings) * r, -math.cos(math.pi * i / rings) * r)
            for i in range(rings + 1)]
    v, f, u = lathe(prof, seg)
    return [(p[0] * sx, p[1] * sy, p[2] * sz) for p in v], f, u


def torus(R, r, seg=48, rseg=10):
    pts = [(R * math.cos(TAU * i / seg), R * math.sin(TAU * i / seg), 0) for i in range(seg)]
    return tube(pts, r, rseg, caps=False, closed=True)


def icosphere(r, sub=1):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bm.verts.index_update()
    verts = [v.co.copy() for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return verts, faces


def bezier(p0, p1, p2, p3, n):
    out = []
    for i in range(n):
        t = i / (n - 1)
        s = 1 - t
        out.append(Vector(p0) * s ** 3 + Vector(p1) * 3 * s * s * t + Vector(p2) * 3 * s * t * t + Vector(p3) * t ** 3)
    return out


def align(p0, p1, hint=(1, 0, 0)):
    """Matrix at p0 whose -Z axis points to p1 and whose X axis follows hint."""
    p0, p1 = Vector(p0), Vector(p1)
    z = (p0 - p1).normalized()
    x = Vector(hint) - z * z.dot(Vector(hint))
    if x.length < 1e-6:
        x = z.orthogonal()
    x.normalize()
    y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = p0
    return m


def ik2(a, c, l1, l2, pole):
    """Two-bone IK: returns the middle joint and the (reach-clamped) end point."""
    a, c = Vector(a), Vector(c)
    d = c - a
    dist = d.length
    lim = (l1 + l2) * 0.999
    if dist > lim:
        c = a + d * (lim / dist)
        d = c - a
        dist = lim
    dist = max(dist, abs(l1 - l2) + 1e-4)
    u = d.normalized()
    x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    h = math.sqrt(max(l1 * l1 - x * x, 0.0))
    p = Vector(pole) - u * u.dot(Vector(pole))
    p.normalize()
    return a + u * x + p * h, c


# --------------------------------------------------------------------------- animation
class Keyer:
    """Keys location/rotation (quaternion) of objects once per frame, sign-continuous."""

    def __init__(self):
        self.prev = {}

    def __call__(self, ob, matrix, frame, scale=False):
        loc, q, s = matrix.decompose()
        if ob.name in self.prev:
            q.make_compatible(self.prev[ob.name])
        self.prev[ob.name] = q
        ob.rotation_mode = 'QUATERNION'
        ob.location = loc
        ob.rotation_quaternion = q
        ob.keyframe_insert('location', frame=frame)
        ob.keyframe_insert('rotation_quaternion', frame=frame)
        if scale:
            ob.scale = s
            ob.keyframe_insert('scale', frame=frame)


def show_only_on(ob, frame):
    """Visible on exactly one frame (used for per-frame fluid and puff meshes)."""
    for f, hidden in ((frame - 1, True), (frame, False), (frame + 1, True)):
        ob.hide_render = hidden
        ob.hide_viewport = hidden
        ob.keyframe_insert('hide_render', frame=f)
        ob.keyframe_insert('hide_viewport', frame=f)


def show_from(ob, frame):
    for f, hidden in ((frame - 1, True), (frame, False)):
        ob.hide_render = hidden
        ob.hide_viewport = hidden
        ob.keyframe_insert('hide_render', frame=f)
        ob.keyframe_insert('hide_viewport', frame=f)
