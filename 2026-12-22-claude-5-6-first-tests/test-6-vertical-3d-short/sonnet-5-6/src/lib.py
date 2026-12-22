"""Small Blender helpers: materials, bevelled 'toy brick' primitives, pixel text."""
import bpy, bmesh, math, random
from mathutils import Vector, Euler


def srgb(h):
    h = h.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


_mats = {}


def mat(col, rough=0.36, emit=0.0, metal=0.0, coat=0.25, name=None):
    key = name or (col, rough, emit, metal, coat)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(str(key))
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    rgb = srgb(col)
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.15
    if emit:
        b.inputs['Emission Color'].default_value = (*rgb, 1)
        b.inputs['Emission Strength'].default_value = emit
        b.inputs['Base Color'].default_value = (rgb[0] * .2, rgb[1] * .2, rgb[2] * .2, 1)
        b.inputs['Coat Weight'].default_value = 0.0
    _mats[key] = m
    return m


def set_emit(m, col, strength):
    b = m.node_tree.nodes['Principled BSDF']
    rgb = srgb(col)
    b.inputs['Emission Color'].default_value = (*rgb, 1)
    b.inputs['Base Color'].default_value = (rgb[0] * .2, rgb[1] * .2, rgb[2] * .2, 1)
    b.inputs['Emission Strength'].default_value = strength


def new_coll(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    return c


_meshes = {}


def rbox_mesh(sx, sy, sz, bev, seg=3):
    """Bevelled box with hardened normals, shared between all objects of the same size."""
    key = (round(sx, 4), round(sy, 4), round(sz, 4), round(bev, 4), seg)
    if key in _meshes:
        return _meshes[key]
    me = bpy.data.meshes.new('tmp')
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(None)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new('tmp', me)
    bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new('b', 'BEVEL')
    md.width = bev
    md.segments = seg
    md.harden_normals = True
    md.limit_method = 'NONE'
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    _meshes[key] = out
    return out


def _link(coll, ob, loc, parent, rot):
    coll.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    ob.location = loc
    if rot:
        ob.rotation_euler = [math.radians(a) for a in rot]
    return ob


def setmat(ob, m):
    ob.material_slots[0].link = 'OBJECT'
    ob.material_slots[0].material = m


def box(coll, size, loc, m, parent=None, rot=None, bev=None, seg=3, name='box'):
    sx, sy, sz = size
    if bev is None:
        bev = min(0.07, min(size) * 0.18)
    ob = bpy.data.objects.new(name, rbox_mesh(sx, sy, sz, bev, seg))
    _link(coll, ob, loc, parent, rot)
    setmat(ob, m)
    return ob


def cyl(coll, r, depth, loc, m, parent=None, rot=None, verts=20, bev=0.03, r2=None):
    key = ('cyl', round(r, 4), round(depth, 4), verts, round(bev, 4), r2)
    if key not in _meshes:
        me = bpy.data.meshes.new('cyl')
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r,
                              radius2=r if r2 is None else r2, depth=depth)
        if bev > 0:
            edges = [e for e in bm.edges if len(e.link_faces) == 2 and
                     e.calc_face_angle(0) > math.radians(50)]
            bmesh.ops.bevel(bm, geom=edges, offset=bev, segments=2, affect='EDGES', profile=0.5)
        for f in bm.faces:
            f.smooth = True
        bm.to_mesh(me)
        bm.free()
        me.set_sharp_from_angle(angle=math.radians(38))
        me.materials.append(None)
        _meshes[key] = me
    ob = bpy.data.objects.new('cyl', _meshes[key])
    _link(coll, ob, loc, parent, rot)
    setmat(ob, m)
    return ob


def ball(coll, r, loc, m, parent=None, sub=3):
    key = ('ball', round(r, 4), sub)
    if key not in _meshes:
        me = bpy.data.meshes.new('ball')
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        for f in bm.faces:
            f.smooth = True
        bm.to_mesh(me)
        bm.free()
        me.materials.append(None)
        _meshes[key] = me
    ob = bpy.data.objects.new('ball', _meshes[key])
    _link(coll, ob, loc, parent, None)
    setmat(ob, m)
    return ob


def prism(coll, w, d, h, loc, m, parent=None, rot=None, bev=0.025):
    """Triangular prism (ears, roof gables). Base centred at loc, apex up."""
    key = ('prism', w, d, h, bev)
    if key not in _meshes:
        me = bpy.data.meshes.new('prism')
        bm = bmesh.new()
        v = [bm.verts.new(p) for p in [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (0, -d / 2, h),
                                       (-w / 2, d / 2, 0), (w / 2, d / 2, 0), (0, d / 2, h)]]
        for idx in [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]:
            bm.faces.new([v[i] for i in idx])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bev:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=2, affect='EDGES', profile=0.5)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(None)
        _meshes[key] = me
    ob = bpy.data.objects.new('prism', _meshes[key])
    _link(coll, ob, loc, parent, rot)
    setmat(ob, m)
    return ob


def empty(coll, loc=(0, 0, 0), parent=None, rot=None, name='e'):
    ob = bpy.data.objects.new(name, None)
    _link(coll, ob, loc, parent, rot)
    return ob


def point_light(coll, loc, col, power, parent=None, radius=0.15):
    l = bpy.data.lights.new('p', 'POINT')
    l.energy = power
    l.color = srgb(col)
    l.shadow_soft_size = radius
    ob = bpy.data.objects.new('p', l)
    _link(coll, ob, loc, parent, None)
    return ob


def area_light(coll, loc, target, col, power, size, parent=None):
    l = bpy.data.lights.new('a', 'AREA')
    l.energy = power
    l.color = srgb(col)
    l.size = size
    ob = bpy.data.objects.new('a', l)
    _link(coll, ob, loc, parent, None)
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return ob


DIGITS = {
    '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
    'N': ['10001', '11001', '11001', '10101', '10011', '10011', '10001'],
    'o': ['00000', '00000', '01110', '10001', '10001', '10001', '01110'],
    '.': ['0', '0', '0', '0', '0', '0', '1'],
}


def pixel_text(coll, text, px, centre, m, parent=None, depth=None, gap=1):
    """Cube-pixel lettering facing -Y, centred on `centre`."""
    depth = depth or px * 0.8
    glyphs = [DIGITS[c] for c in text]
    total = sum(len(g[0]) for g in glyphs) + gap * (len(glyphs) - 1)
    x = centre[0] - total * px / 2
    out = []
    for g in glyphs:
        for r, row in enumerate(g):
            for c, v in enumerate(row):
                if v == '1':
                    out.append(box(coll, (px * 1.02, depth, px * 1.02),
                                   (x + (c + .5) * px, centre[1], centre[2] + (3 - r) * px), m,
                                   parent=parent, bev=px * 0.14, seg=1))
        x += (len(g[0]) + gap) * px
    return out


def show(ob, on):
    """Render visibility for an object and all of its children."""
    ob.hide_render = not on
    ob.hide_viewport = not on
    for c in ob.children:
        show(c, on)
