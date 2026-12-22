"""Leaf and petal blade meshes."""
import math
import random
from mathutils import Vector


def blade(length, width, shape='ovate', cup=0.25, droop=0.15, wave=0.06, nv=26, nu=14, x0=0.0, seed=0, fold=0.12):
    """Blade along +X from the origin, width along Y, face up +Z. UV: u across, v along."""
    rnd = random.Random(seed)
    ph1, ph2 = rnd.random() * 6.28, rnd.random() * 6.28
    verts, faces, uvs, uvv = [], [], [], []
    for i in range(nv + 1):
        t = i / nv
        if shape == 'ovate':
            w = math.sin(math.pi * min(1.0, t ** 0.72 * 0.985 + 0.008)) ** 0.82 * (1.0 - 0.18 * t)
            if t > 0.86:
                w *= max(0.0, 1.0 - (t - 0.86) / 0.14) ** 0.45
        elif shape == 'ivy':
            w = math.sin(math.pi * min(1.0, t ** 0.6 * 0.97 + 0.02)) ** 0.7 * (0.74 + 0.34 * abs(math.sin(t * 7.4 + 0.5)))
            w *= (1.0 - 0.5 * t ** 2)
        elif shape == 'petal':
            w = math.sin(math.pi * min(1.0, t ** 1.25 * 0.90 + 0.05)) ** 0.65
            if t > 0.9:
                w *= 1.0 - 0.55 * ((t - 0.9) / 0.1) ** 2
        else:  # narrow
            w = math.sin(math.pi * (t * 0.96 + 0.02)) ** 0.9
        if i == nv:
            w = 0.02
        hw = width * 0.5 * w
        for j in range(nu + 1):
            s = j / nu * 2 - 1
            y = s * hw
            z = cup * hw * s * s - droop * length * t * t + fold * hw * (abs(s) - 0.5)
            z += wave * width * abs(s) ** 3 * (math.sin(t * 17 + ph1 + (s > 0) * ph2) * 0.5 + math.sin(t * 31 + ph2) * 0.25)
            x = x0 + t * length
            if shape == 'ovate' and t < 0.12:
                x -= 0.09 * length * abs(s) ** 1.5 * (1 - t / 0.12)  # heart-shaped base lobes
            verts.append(Vector((x, y, z)))
            uvv.append((0.5 + s * 0.5 * w * 0.98, t))
    for i in range(nv):
        for j in range(nu):
            a = i * (nu + 1) + j
            f = [a, a + nu + 1, a + nu + 2, a + 1]
            faces.append(f)
            uvs.append([uvv[k] for k in f])
    return verts, faces, uvs
