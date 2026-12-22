"""Procedural over-ear headphones. Run:  blender -b --factory-startup -P headphones.py -- <mode> <outdir> [frames]
modes: hero | explode | end      (frames: optional comma list, for test renders)"""
import bpy, bmesh, sys, os, math, json
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

argv = sys.argv[sys.argv.index("--") + 1:]
MODE, OUT = argv[0], argv[1]
ONLY = [int(x) for x in argv[2].split(",")] if len(argv) > 2 else None
os.makedirs(OUT, exist_ok=True)
pi = math.pi

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------- materials
def lin(h):
    h = h.lstrip('#')
    def f(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(int(h[0:2], 16)), f(int(h[2:4], 16)), f(int(h[4:6], 16)), 1.0)

def mat(name, color, metal=0.0, rough=0.5, emit=None, estr=0.0, coat=0.0, bump=0.0, bscale=60.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(color)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    if emit:
        b.inputs["Emission Color"].default_value = lin(emit)
        b.inputs["Emission Strength"].default_value = estr
    if bump > 0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        no = nt.nodes.new("ShaderNodeTexNoise")
        no.inputs["Scale"].default_value = bscale
        no.inputs["Detail"].default_value = 3.0
        bp = nt.nodes.new("ShaderNodeBump")
        bp.inputs["Strength"].default_value = bump
        bp.inputs["Distance"].default_value = 0.02
        nt.links.new(tc.outputs["Object"], no.inputs["Vector"])
        nt.links.new(no.outputs["Fac"], bp.inputs["Height"])
        nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m

SHELL   = mat("shell",   "#3a4260", metal=0.55, rough=0.34, coat=0.3, bump=0.04, bscale=220)
PLATE   = mat("plate",   "#8d97b5", metal=1.0, rough=0.30, bump=0.03, bscale=300)
METAL   = mat("metal",   "#c3cadd", metal=1.0, rough=0.22)
LEATHER = mat("leather", "#1b1e2a", rough=0.52, bump=0.35, bscale=38)
BAND    = mat("band",    "#333a55", metal=0.45, rough=0.40, bump=0.06, bscale=160)
FABRIC  = mat("fabric",  "#11131b", rough=0.95, bump=0.6, bscale=120)
BLACK   = mat("black",   "#07080c", rough=0.35)
CONE    = mat("cone",    "#2b3046", metal=0.3, rough=0.28)
COPPER  = mat("copper",  "#d9875a", metal=1.0, rough=0.28)
PCB     = mat("pcb",     "#0f5a50", rough=0.42, coat=0.4)
GOLD    = mat("gold",    "#e8c26a", metal=1.0, rough=0.25)
CHIP    = mat("chip",    "#14161f", metal=0.2, rough=0.3)
RING    = mat("ring",    "#7fe9d8", metal=0.8, rough=0.3, emit="#2fe3c4", estr=0.0)
CHIPGLOW= mat("chipglow","#2fe3c4", rough=0.3, emit="#2fe3c4", estr=1.6)
MICGLOW = mat("micglow", "#ff6a4d", rough=0.3, emit="#ff6a4d", estr=1.8)

# ---------------------------------------------------------------- geometry
def link(o, parent=None):
    scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o

def mesh_obj(name, verts, faces, material, parent=None, smooth=True, bevel=0.0):
    bm = bmesh.new()
    bv = [bm.verts.new(v) for v in verts]
    for f in faces:
        try: bm.faces.new([bv[i] for i in f])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    me.materials.append(material)
    if smooth:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(50))
    o = bpy.data.objects.new(name, me)
    if bevel > 0:
        md = o.modifiers.new("bev", "BEVEL"); md.width = bevel; md.segments = 3; md.limit_method = 'ANGLE'
    return link(o, parent)

def sq(c, n):
    return math.copysign(abs(c) ** (2.0 / n), c)

SY, SZ, SE = 0.90, 1.08, 2.35   # oval "squircle" shape of the ear cup

def lathe(name, profile, material, parent=None, d=1, seg=128, sy=SY, sz=SZ, n=SE):
    """profile = [(axial, radius)]; axis is X; d = +1/-1 mirrors axial direction"""
    V, F, m = [], [], len(profile)
    for i in range(seg):
        t = 2 * pi * i / seg
        cy, cz = sq(math.cos(t), n), sq(math.sin(t), n)
        for a, r in profile:
            V.append((d * a, r * sy * cy, r * sz * cz))
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(m - 1):
            F.append((i*m+k, j*m+k, j*m+k+1, i*m+k+1))
    return mesh_obj(name, V, F, material, parent)

def catmull(pts, n=24):
    P = [Vector(p) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i-1], P[i], P[i+1], P[i+2]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2*p1) + (-p0+p2)*t + (2*p0-5*p1+4*p2-p3)*t*t + (-p0+3*p1-3*p2+p3)*t*t*t))
    out.append(P[-2])
    return out

def sweep(name, pts, w, t, material, parent=None, side=(0, 1, 0), seg=40, n=3.0, taper=None):
    path = catmull(pts)
    V, F = [], []
    S = Vector(side)
    N = len(path)
    for i, p in enumerate(path):
        tan = (path[min(i+1, N-1)] - path[max(i-1, 0)]).normalized()
        b = (S - tan * S.dot(tan)).normalized()
        nr = tan.cross(b).normalized()
        u = i / (N - 1)
        s = taper(u) if taper else 1.0
        for k in range(seg):
            a = 2 * pi * k / seg
            V.append(p + b * (sq(math.cos(a), n) * w * s) + nr * (sq(math.sin(a), n) * t * s))
    for i in range(N - 1):
        for k in range(seg):
            j = (k + 1) % seg
            F.append((i*seg+k, i*seg+j, (i+1)*seg+j, (i+1)*seg+k))
    F.append(tuple(range(seg)))
    F.append(tuple((N-1)*seg + k for k in range(seg))[::-1])
    return mesh_obj(name, V, F, material, parent)

def box(name, c, s, material, parent=None, bevel=0.006):
    x, y, z = c; a, b, cc = s[0]/2, s[1]/2, s[2]/2
    V = [(x+i*a, y+j*b, z+k*cc) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
    F = [(0,1,3,2), (4,6,7,5), (0,4,5,1), (2,3,7,6), (0,2,6,4), (1,5,7,3)]
    return mesh_obj(name, V, F, material, parent, smooth=False, bevel=bevel)

def empty(name, parent=None):
    o = bpy.data.objects.new(name, None)
    return link(o, parent)

# ---------------------------------------------------------------- headphone parts
def shell(parent, d, hollow=False):
    prof = [(0.000, 0.455), (0.000, 0.515), (0.018, 0.540), (0.060, 0.555), (0.150, 0.552), (0.225, 0.525),
            (0.280, 0.470), (0.312, 0.400), (0.322, 0.300), (0.326, 0.000)]
    lathe("shell", prof, SHELL, parent, d)
    inner = [(0.001, 0.455), (0.150, 0.470), (0.215, 0.440), (0.255, 0.350), (0.265, 0.000)]
    lathe("shell_in", inner, BLACK, parent, d)
    lathe("rim", [(-0.004, 0.462), (-0.012, 0.488), (-0.004, 0.514)], METAL, parent, d)
    # outer plate and light ring
    lathe("plate", [(0.318, 0.300), (0.345, 0.292), (0.357, 0.270), (0.360, 0.0)], PLATE, parent, d)
    lathe("ring", [(0.312, 0.352), (0.336, 0.345), (0.340, 0.328), (0.320, 0.318)], RING, parent, d)
    for z in (0.375, 0.415):   # microphone port slots on the outside
        box("port", (d*0.292, -0.02, z), (0.03, 0.12, 0.016), BLACK, parent, 0.004)

def cushion(parent, d):
    prof = []
    ca, cr, ha, hr = -0.135, 0.420, 0.128, 0.142
    for i in range(49):
        t = 2 * pi * i / 48
        prof.append((ca + ha * sq(math.cos(t), 2.7), cr + hr * sq(math.sin(t), 2.4)))
    lathe("cushion", prof, LEATHER, parent, d)
    # stitched seam + fabric over the driver
    lathe("seam", [(ca-0.120, 0.470), (ca-0.131, 0.478), (ca-0.119, 0.486)], BAND, parent, d)
    lathe("fabric", [(-0.055, 0.290), (-0.050, 0.150), (-0.048, 0.000)], FABRIC, parent, d)

def cup_assembly(parent, d):
    shell(parent, d)
    cushion(parent, d)

def headphones():
    root = empty("root")
    for d in (1, -1):
        c = empty("cup%d" % d, root); c.location = (d * 1.04, 0, 0)
        cup_assembly(c, d)
        for s in (1, -1):   # yoke arms + pivots
            sweep("yoke", [(d*1.17, 0, 0.83), (d*1.17, s*0.22, 0.78), (d*1.18, s*0.47, 0.55),
                           (d*1.19, s*0.545, 0.25), (d*1.18, s*0.54, 0.02)], 0.036, 0.030, METAL, root,
                  side=(1, 0, 0), n=2.6)
            lathe("pivot", [(-0.075, 0.0), (-0.072, 0.062), (0.040, 0.068), (0.052, 0.045), (0.054, 0.0)], PLATE,
                  root, d, seg=48, sy=1, sz=1, n=2).location = (d*1.18, s*0.525, 0.02)
        sweep("slider", [(d*1.17, 0, 0.78), (d*1.165, 0, 0.92), (d*1.135, 0, 1.10)], 0.055, 0.034, METAL, root)
    arc = [(-1.150, 0, 0.98), (-1.04, 0, 1.33), (-0.73, 0, 1.66), (-0.38, 0, 1.82), (0, 0, 1.875),
           (0.38, 0, 1.82), (0.73, 0, 1.66), (1.04, 0, 1.33), (1.150, 0, 0.98)]
    sweep("band", arc, 0.135, 0.050, BAND, root)
    pad = [(-0.78, 0, 1.54), (-0.43, 0, 1.735), (0, 0, 1.795), (0.43, 0, 1.735), (0.78, 0, 1.54)]
    sweep("bandpad", pad, 0.118, 0.062, LEATHER, root, n=2.4,
          taper=lambda u: 0.35 + 0.65 * min(1.0, math.sin(pi * min(max(u, 0.02), 0.98)) * 2.2))
    for d in (1, -1):
        sweep("endcap", [(d*1.152, 0, 0.94), (d*1.148, 0, 1.04), (d*1.12, 0, 1.15)], 0.15, 0.064, PLATE, root)
    return root

# ---------------------------------------------------------------- exploded ear cup
def pcb(parent):
    lathe("board", [(-0.022, 0.0), (-0.022, 0.400), (-0.012, 0.412), (0.012, 0.412), (0.022, 0.400), (0.022, 0.0)],
          PCB, parent, 1)
    lathe("boardring", [(0.022, 0.370), (0.027, 0.378), (0.022, 0.386)], GOLD, parent, 1)
    # the chip
    box("chip", (0.055, 0, 0), (0.062, 0.245, 0.245), CHIP, parent, 0.012)
    box("chiptop", (0.090, 0, 0), (0.006, 0.120, 0.120), CHIPGLOW, parent, 0.002)
    box("chipcore", (0.095, 0, 0), (0.004, 0.070, 0.070), CHIP, parent, 0.001)
    for k in range(-4, 5):
        u = k * 0.027
        for sgn in (-1, 1):
            box("pinz", (0.030, u, sgn*0.140), (0.012, 0.012, 0.040), METAL, parent, 0.002)
            box("piny", (0.030, sgn*0.140, u), (0.012, 0.040, 0.012), METAL, parent, 0.002)
    # traces
    for k in range(-3, 4):
        u = k * 0.045
        L = 0.13 - abs(k) * 0.015
        for sgn in (-1, 1):
            box("tz", (0.0235, u, sgn*(0.165 + L/2)), (0.004, 0.012, L), GOLD, parent, 0.0)
            box("ty", (0.0235, sgn*(0.165 + L/2), u), (0.004, L, 0.012), GOLD, parent, 0.0)
    for (y, z, w, h) in [(-0.22, 0.24, .09, .05), (0.24, 0.22, .05, .09), (-0.23, -0.21, .06, .06),
                         (0.21, -0.25, .10, .045), (0.27, -0.10, .04, .07), (-0.27, 0.09, .045, .08)]:
        box("part", (0.045, y, z), (0.04, w, h), CHIP, parent, 0.008)
        box("pad1", (0.027, y, z), (0.008, w*1.25, h*1.05), METAL, parent, 0.001)

def speaker(parent):
    lathe("magnet", [(-0.150, 0.0), (-0.150, 0.165), (-0.135, 0.180), (-0.070, 0.180), (-0.060, 0.165)], CHIP, parent, 1)
    lathe("basket", [(-0.065, 0.180), (-0.050, 0.300), (0.000, 0.385), (0.030, 0.400), (0.052, 0.392),
                     (0.052, 0.362), (0.030, 0.355)], PLATE, parent, 1)
    lathe("surround", [(0.040, 0.362), (0.072, 0.330), (0.048, 0.295)], BLACK, parent, 1)
    lathe("cone", [(0.048, 0.296), (0.020, 0.235), (-0.012, 0.150), (-0.020, 0.115)], CONE, parent, 1)
    lathe("coil", [(-0.020, 0.116), (0.000, 0.108), (-0.014, 0.098)], COPPER, parent, 1)
    lathe("dome", [(-0.016, 0.099), (0.020, 0.080), (0.042, 0.048), (0.050, 0.0)], METAL, parent, 1)

def mic_module(parent):
    # sits inside the shell, behind the port (shell is mirrored d=-1, so its inside faces +X)
    g = empty("mic", parent); g.location = (-0.185, -0.02, 0.265)
    lathe("micbody", [(-0.045, 0.0), (-0.045, 0.092), (-0.030, 0.104), (0.035, 0.104), (0.048, 0.092)],
          PLATE, g, 1, seg=64, sy=1, sz=1, n=2)
    lathe("micface", [(0.048, 0.093), (0.056, 0.074), (0.050, 0.060)], GOLD, g, 1, seg=64, sy=1, sz=1, n=2)
    lathe("micmesh", [(0.046, 0.060), (0.052, 0.0)], BLACK, g, 1, seg=64, sy=1, sz=1, n=2)
    lathe("micled", [(0.052, 0.045), (0.060, 0.036), (0.052, 0.028)], MICGLOW, g, 1, seg=64, sy=1, sz=1, n=2)
    return g

# ---------------------------------------------------------------- lights / camera
def area(name, loc, energy, color, size, target=(0, 0, 0.5)):
    l = bpy.data.lights.new(name, "AREA")
    l.energy = energy; l.color = lin(color)[:3]; l.size = size
    o = bpy.data.objects.new(name, l); link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o

def setup_render(samples):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for dv in prefs.devices:
        dv.use = dv.type == "OPTIX"
    c = scene.cycles
    c.device = "GPU"; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.015
    c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"
    try: c.denoising_use_gpu = True
    except AttributeError: pass
    c.max_bounces = 6
    r = scene.render
    r.resolution_x, r.resolution_y = 1920, 1080
    r.film_transparent = True
    r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
    r.use_persistent_data = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.45
    w = bpy.data.worlds.new("w"); scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = lin("#3b466b")
    bg.inputs["Strength"].default_value = 0.55

def camera(target, az, el, dist, lens, shift_y=0.0, shift_x=0.0):
    cam = bpy.data.cameras.new("cam"); cam.lens = lens; cam.sensor_width = 36
    cam.shift_y = shift_y; cam.shift_x = shift_x
    o = bpy.data.objects.new("cam", cam); link(o)
    a, e = math.radians(az), math.radians(el)
    t = Vector(target)
    o.location = t + Vector((math.sin(a)*math.cos(e), -math.cos(a)*math.cos(e), math.sin(e))) * dist
    o.rotation_euler = (t - o.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = o
    return o

def ease(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)

def set_emit(m, v):
    m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = v

def render(i):
    scene.render.filepath = os.path.join(OUT, "%04d.png" % i)
    bpy.ops.render.render(write_still=True)

TL = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "timeline.json")))
FPS = TL["fps"]

# ---------------------------------------------------------------- shots
if MODE in ("hero", "end"):
    setup_render(80)
    root = headphones()
    camera((0, 0, 0.66), 0, 9, 14.6, 85)
    key  = area("key",  (-2.5, -4.5, 3.8), 360, "#fff4e8", 2.5)
    fill = area("fill", (4.0, -3.5, 0.2), 120, "#aab8ff", 3.0)
    rimL = area("rimL", (-3.6, 1.6, 1.4), 260, "#ff6a4d", 1.2)
    rimR = area("rimR", (3.6, 1.8, 1.6), 200, "#2fe3c4", 1.2)
    top  = area("top",  (0.0, 0.8, 4.2), 90, "#ffffff", 2.0)
    n = 240 if MODE == "hero" else 120
    click = TL["hook"]["click"]
    for i in range(n):
        if ONLY and i not in ONLY: continue
        t = i / FPS
        if MODE == "hero":
            on = ease((t - click) / 0.45)
            yaw = -40 + 18 * ease(t / 8.0) + 0.0
            shake = (1 - on) * 0.006
            root.location = (shake*math.sin(t*71), 0, 0.025*math.sin(t*1.7) + shake*math.sin(t*89))
        else:
            on = 1.0
            yaw = -36 + 16 * ease(t / 4.0)
            root.location = (0, 0, 0.025*math.sin(t*1.7))
        root.rotation_euler = (0, 0, math.radians(yaw))
        set_emit(RING, 7.0 * on)
        rimL.data.energy = 330 - 250 * on
        rimR.data.energy = 90 + 210 * on
        render(i)

elif MODE == "explode":
    setup_render(96)
    g_shell, g_pcb, g_spk, g_cush = empty("g_shell"), empty("g_pcb"), empty("g_spk"), empty("g_cush")
    shell(g_shell, -1)
    mg = mic_module(g_shell)
    pcb(g_pcb)
    speaker(g_spk)
    cushion(g_cush, 1)
    # cushion profile spans axial -0.26..0, mirrored so that the ear side faces +X
    for o in list(g_cush.children):
        o.scale.x = -1
    closed = [-0.02, -0.11, 0.00, 0.02]
    opened = [-1.72, -0.52, 0.58, 1.55]
    groups = [g_shell, g_pcb, g_spk, g_cush]
    cam = camera((-0.03, 0, 0.0), 37, 11, 11.6, 85, shift_y=-0.035)
    area("key",  (1.5, -4.5, 3.5), 260, "#fff4e8", 2.5, (0, 0, 0))
    area("fill", (4.5, -2.0, -0.5), 90, "#aab8ff", 3.0, (0, 0, 0))
    area("rimL", (-3.8, 1.4, 1.0), 260, "#ff6a4d", 1.2, (-1, 0, 0))
    area("rimR", (3.4, 2.4, 1.6), 220, "#2fe3c4", 1.2, (1, 0, 0))
    area("top",  (0.0, 0.3, 3.8), 110, "#ffffff", 2.0, (0, 0, 0))
    set_emit(RING, 2.0)
    t0, t1 = TL["inside"]["explode"]
    start = TL["shots"]["inside"][0]
    n = int(round((t1 - start) * FPS)) + 1
    anchors = []
    for i in range(n):
        t = start + i / FPS
        k = ease((t - t0) / (t1 - t0))
        for g, a, b in zip(groups, closed, opened):
            g.location.x = a + (b - a) * k
        bpy.context.view_layer.update()
        pts = {
            "mic":  mg.matrix_world @ Vector((0.06, 0, 0)),
            "chip": g_pcb.matrix_world @ Vector((0.10, 0, 0)),
            "spk":  g_spk.matrix_world @ Vector((0.05, 0, 0)),
            "cush": g_cush.matrix_world @ Vector((0.14, 0, 0)),
            "shell_c": g_shell.matrix_world @ Vector((-0.16, 0, 0)),
            "pcb_c":   g_pcb.matrix_world @ Vector((0, 0, 0)),
            "spk_c":   g_spk.matrix_world @ Vector((0, 0, 0)),
            "cush_c":  g_cush.matrix_world @ Vector((0.135, 0, 0)),
        }
        rec = {}
        for key_, p in pts.items():
            v = world_to_camera_view(scene, cam, p)
            rec[key_] = [round(v.x * 1920, 1), round((1 - v.y) * 1080, 1)]
        anchors.append(rec)
        if ONLY and i not in ONLY: continue
        render(i)
    json.dump(anchors, open(os.path.join(OUT, "anchors.json"), "w"))
print("DONE", MODE)
