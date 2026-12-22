"""Dust: drifting motes (Geometry Nodes), footfall puffs, and the hazy air that carries the sun shafts."""
import math
import random
import bpy
from mathutils import Vector

import materials as mt
from robot import IMPACTS, foot_state, STEPS
from util import (MeshBuilder, M, V, rbox, icosphere, add_object, show_only_on, lerp, clamp, FPS, NFRAMES, FWD,
                  ROBOT_END, TAU)


def _drift_group(mat):
    """Points that wander on slow 3D noise and sink/rise a little: self-contained in the .blend."""
    g = bpy.data.node_groups.new("DustDrift", 'GeometryNodeTree')
    g.interface.new_socket("Geometry", in_out='INPUT', socket_type='NodeSocketGeometry')
    g.interface.new_socket("Geometry", in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N, L = g.nodes.new, g.links.new
    gin, gout = N('NodeGroupInput'), N('NodeGroupOutput')
    time = N('GeometryNodeInputSceneTime')
    pos = N('GeometryNodeInputPosition')

    def vm(op, a, b=None, s=None):
        n = N('ShaderNodeVectorMath')
        n.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, bpy.types.NodeSocket):
                L(v, n.inputs[i])
            else:
                n.inputs[i].default_value = v
        if s is not None:
            if isinstance(s, bpy.types.NodeSocket):
                L(s, n.inputs['Scale'])
            else:
                n.inputs['Scale'].default_value = s
        return n.outputs[0]

    flow = vm('SCALE', (0.10, 0.04, 0.07), s=time.outputs['Seconds'])
    p = vm('ADD', vm('SCALE', pos.outputs[0], s=5.0), flow)
    noise = N('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1.0
    noise.inputs['Detail'].default_value = 2.0
    L(p, noise.inputs['Vector'])
    off = vm('SCALE', vm('SUBTRACT', noise.outputs['Color'], (0.5, 0.5, 0.5)), s=0.16)
    off = vm('ADD', off, vm('SCALE', (0.006, -0.002, 0.009), s=time.outputs['Seconds']))
    setp = N('GeometryNodeSetPosition')
    L(gin.outputs[0], setp.inputs['Geometry'])
    L(off, setp.inputs['Offset'])
    rad = N('GeometryNodeInputNamedAttribute')
    rad.data_type = 'FLOAT'
    rad.inputs['Name'].default_value = "r"
    m2p = N('GeometryNodeMeshToPoints')
    L(setp.outputs[0], m2p.inputs['Mesh'])
    L(rad.outputs['Attribute'], m2p.inputs['Radius'])
    sm = N('GeometryNodeSetMaterial')
    L(m2p.outputs[0], sm.inputs['Geometry'])
    sm.inputs['Material'].default_value = mat
    L(sm.outputs[0], gout.inputs[0])
    return g


def motes(mat):
    R = random.Random(9)
    pts, radii = [], []

    def cloud(n, lo, hi, r0, r1):
        for _ in range(n):
            pts.append((R.uniform(lo[0], hi[0]), R.uniform(lo[1], hi[1]), R.uniform(lo[2], hi[2])))
            radii.append(r0 + (r1 - r0) * R.random() ** 2.5)

    cloud(2600, (-0.6, -0.45, -0.05), (0.75, 0.11, 0.65), 0.00022, 0.00085)   # round the subject, in the light
    cloud(1500, (-1.2, -0.3, -0.2), (1.4, 0.11, 1.1), 0.0003, 0.0010)
    cloud(420, (-0.45, -1.25, 0.0), (0.55, -0.45, 0.6), 0.00018, 0.00055)     # near lens: soft bokeh
    me = bpy.data.meshes.new("dust_motes")
    me.from_pydata(pts, [], [])
    attr = me.attributes.new("r", 'FLOAT', 'POINT')
    attr.data.foreach_set('value', radii)
    me.materials.append(mat)
    ob = add_object("dust_motes", me, "Effects")
    mod = ob.modifiers.new("drift", 'NODES')
    mod.node_group = _drift_group(mat)
    ob.visible_shadow = False


def puffs(mat):
    """A small ring of grit kicked up by each heavy footfall."""
    R = random.Random(12)
    bits = []
    for k, (side, a, b, x0, x1) in enumerate(STEPS):
        sgn = 1 if side == 'L' else -1
        base = ROBOT_END + FWD * x1 + Vector((-FWD.y, FWD.x, 0)) * sgn * 0.033
        for _ in range(80):
            ang = R.uniform(0, TAU)
            d = Vector((math.cos(ang), math.sin(ang), 0))
            bits.append((b, base + d * R.uniform(0.015, 0.032) + FWD * 0.008, d * R.uniform(0.02, 0.13),
                         R.uniform(0.01, 0.075), R.uniform(0.00035, 0.0011), R.uniform(9, 24)))
    bead = icosphere(1.0, 1)
    for f in range(1, NFRAMES + 1):
        mb = MeshBuilder()
        for born, p, v, up, r, life in bits:
            age = (f - born) / FPS
            if age < 0 or (f - born) > life:
                continue
            drag = (1 - math.exp(-5.0 * age)) / 5.0
            pos = p + v * drag + Vector((0, 0, up * drag * 2.2 - 0.028 * age * age))
            pos.z = max(pos.z, 0.001)
            s = r * (1 - (f - born) / life) ** 0.5
            mb.add(bead, mat, M(pos, scale=(s, s, s)))
        if mb.v:
            ob = mb.obj("puff_%03d" % f, "Effects", sharp=None)
            ob.visible_shadow = False
            show_only_on(ob, f)


def air():
    b = MeshBuilder()
    b.add(rbox(3.4, 1.05, 1.5, 0.0), mt.air(density=0.165))
    ob = b.obj("hazy_air", "Effects", sharp=None)
    ob.location = (0.05, -0.405, 0.64)
    # Haze is evaluated for camera rays only: same shafts, far cheaper bounce and shadow rays.
    ob.visible_diffuse = ob.visible_glossy = ob.visible_transmission = ob.visible_shadow = False
    ob.display_type = 'WIRE'


def build():
    mat = mt.dust()
    motes(mat)
    puffs(mat)
    air()
