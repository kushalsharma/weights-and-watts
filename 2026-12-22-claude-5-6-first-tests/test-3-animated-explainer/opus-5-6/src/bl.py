"""Blender helpers: materials, meshes, tubes, lights."""
import bpy, numpy as np, math
from mathutils import Vector, Matrix
MESH = '/tmp/claude-1000/s/423651580082/scratchpad/mesh'
RED, BLUE, YEL, INK, WHITE = '#F23A26', '#1F4BFF', '#FFB90F', '#1B1D26', '#F1F1EE'

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c)+(1.,)

def reset(samples=48, scale=100):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    c = s.cycles; c.device = 'GPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .05; c.adaptive_min_samples = 12
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces = 3; c.diffuse_bounces = 2; c.glossy_bounces = 1; c.transmission_bounces = 1; c.transparent_max_bounces = 6
    c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 4; c.seed = 7
    r = s.render; r.resolution_x, r.resolution_y, r.resolution_percentage = 1920, 1080, scale; r.fps = 30
    r.use_persistent_data = True; r.image_settings.file_format = 'PNG'; r.image_settings.compression = 10; r.dither_intensity = 1
    s.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    return s

def world(col, k):
    b = bpy.context.scene.world.node_tree.nodes['Background']; b.inputs[0].default_value = lin(col); b.inputs[1].default_value = k

def mat(name, col, rough=.5, metal=0, coat=0, emit=0, sheen=0, spec=.5, bump=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .15; b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['Sheen Weight'].default_value = sheen
    b.inputs['Emission Color'].default_value = lin(col); b.inputs['Emission Strength'].default_value = emit
    if bump:
        kind, sc, st = bump; tc = n.nodes.new('ShaderNodeTexCoord'); bp = n.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = st; bp.inputs['Distance'].default_value = .02
        if kind == 'noise':
            t = n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = sc; t.inputs['Detail'].default_value = 3
        else:
            t = n.nodes.new('ShaderNodeTexWave'); t.bands_direction = kind; t.inputs['Scale'].default_value = sc
        n.links.new(tc.outputs['Object'], t.inputs['Vector']); n.links.new(t.outputs[0], bp.inputs['Height']); n.links.new(bp.outputs[0], b.inputs['Normal'])
    return m
def bsdf(m): return m.node_tree.nodes['Principled BSDF']
def set_emit(m, k, col=None):
    bsdf(m).inputs['Emission Strength'].default_value = k
    if col is not None: bsdf(m).inputs['Emission Color'].default_value = col

def obj(name, v, f, m=None, parent=None, smooth=True, sharp=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, x)) for x in v], [], [tuple(map(int, x)) for x in f]); return _fin(name, me, m, parent, smooth, sharp)
def _fin(name, me, m, parent, smooth, sharp=None):
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if m: me.materials.append(m)
    if parent: o.parent = parent
    if sharp: me.set_sharp_from_angle(angle=math.radians(sharp))
    return o
def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(o); o.location = loc; o.parent = parent; return o
def sculpt(name, m, parent=None):
    d = np.load(f'{MESH}/{name}.npz'); v, f = d['v'], np.ascontiguousarray(d['f'][:, ::-1]); me = bpy.data.meshes.new(name)
    me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.normals_split_custom_set_from_vertices(d['n'])
    return _fin(name, me, m, parent, True)

def grid_faces(n, m, close=True):
    i, j = np.meshgrid(np.arange(n-1), np.arange(m if close else m-1), indexing='ij'); j2 = (j+1) % m
    return np.stack([i*m+j, i*m+j2, (i+1)*m+j2, (i+1)*m+j], -1).reshape(-1, 4)

class Tube:
    """Round tube along an updatable centreline, with rounded ends."""
    def __init__(s, name, n, m, parent=None, sides=16, cap=5):
        s.n, s.sides, s.cap = n, sides, cap; N = n+2*cap
        s.o = obj(name, np.zeros((N*sides, 3)), [tuple(q)[::-1] for q in grid_faces(N, sides)], m, parent); s.a = np.arange(sides)/sides*2*np.pi
    def set(s, p, r, ref=(0, 1, 0), sx=1.0):
        p = np.asarray(p, float); r = np.broadcast_to(np.asarray(r, float), (s.n,)).copy(); r[r < 3e-4] = 0; s.o.hide_render = bool(r.max() == 0); ref = np.broadcast_to(np.asarray(ref, float), p.shape)
        T = np.gradient(p, axis=0); ln = np.linalg.norm(T, axis=1, keepdims=True); T = T/np.maximum(ln, 1e-9)
        q = np.linspace(np.pi/2, 0, s.cap+1)[:-1]
        p0 = p[0]-T[0]*(np.sin(q)*r[0])[:, None]; p1 = p[-1]+T[-1]*(np.sin(q[::-1])*r[-1])[:, None]
        P = np.concatenate([p0, p, p1]); R = np.concatenate([np.cos(q)*r[0], r, np.cos(q[::-1])*r[-1]])
        T = np.concatenate([np.repeat(T[:1], s.cap, 0), T, np.repeat(T[-1:], s.cap, 0)]); F = np.concatenate([np.repeat(ref[:1], s.cap, 0), ref, np.repeat(ref[-1:], s.cap, 0)])
        N = np.cross(T, F); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); B = np.cross(N, T)
        v = P[:, None]+R[:, None, None]*(np.cos(s.a)[None, :, None]*N[:, None]+sx*np.sin(s.a)[None, :, None]*B[:, None])
        s.o.data.vertices.foreach_set('co', v.astype(np.float32).ravel()); s.o.data.update()

def lathe(name, prof, m, axis='z', seg=96, parent=None, sx=1, sy=1, a0=0, a1=2*np.pi, closed_prof=False, sharp=35):
    """Revolve [(radius, height)] about an axis. a0..a1 limits the sweep; a closed profile gets flat end caps."""
    prof = np.array(prof, float); full = abs(a1-a0-2*np.pi) < 1e-6; a = np.linspace(a0, a1, seg, endpoint=not full)
    r, h = prof[:, 0], prof[:, 1]; c = np.stack([np.outer(np.cos(a), r)*sx, np.outer(np.sin(a), r)*sy, np.repeat(h[None], seg, 0)], -1); n = len(prof)
    f = []; J = n if closed_prof else n-1
    for i in range(seg if full else seg-1):
        i2 = (i+1) % seg; f += [(i*n+j, i2*n+j, i2*n+(j+1) % n, i*n+(j+1) % n) for j in range(J)]
    if closed_prof and not full: f += [tuple(range(n))[::-1], tuple((seg-1)*n+j for j in range(n))]
    v = c.reshape(-1, 3)
    if axis == 'x': v = v[:, [2, 0, 1]]
    if axis == 'y': v = v[:, [1, 2, 0]]
    return obj(name, v, f, m, parent, sharp=sharp)

def rounded(pts, r, k=7):
    """Round the corners of a closed 2D polygon."""
    pts = [np.array(p, float) for p in pts]; out = []; n = len(pts); rs = r if hasattr(r, '__len__') else [r]*n
    for i in range(n):
        p, a, b = pts[i], pts[i-1], pts[(i+1) % n]; u, w = a-p, b-p; lu, lw = np.linalg.norm(u), np.linalg.norm(w); u, w = u/lu, w/lw
        d = min(rs[i], lu*.49, lw*.49)
        if d < 1e-5: out.append(p); continue
        s, e = p+u*d, p+w*d
        for q in np.linspace(0, 1, k): out.append((1-q)**2*s+2*q*(1-q)*p+q*q*e)
    return np.array(out)

def box(name, size, m, loc=(0, 0, 0), r=.05, parent=None, seg=4):
    import bmesh
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=size, verts=b.verts)
    if r: bmesh.ops.bevel(b, geom=b.edges[:], offset=min(r, min(size)*.49), segments=seg, profile=.5, affect='EDGES')
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); o = _fin(name, me, m, parent, True, 40); o.location = loc; return o

def superellipse(a, b, n=3.0, seg=96):
    t = np.arange(seg)/seg*2*np.pi; c, s = np.cos(t), np.sin(t)
    return np.stack([a*np.sign(c)*np.abs(c)**(2/n), b*np.sign(s)*np.abs(s)**(2/n)], -1)

def area(name, loc, target, size, power, col='#FFFFFF', sy=None):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.color = lin(col)[:3]; l.size = size
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new(name, l); bpy.context.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o

def camera(lens=50):
    c = bpy.data.cameras.new('cam'); c.lens = lens; o = bpy.data.objects.new('cam', c); bpy.context.collection.objects.link(o); bpy.context.scene.camera = o; return o
def aim(cam, loc, target, roll=0):
    q = (Vector(target)-Vector(loc)).to_track_quat('-Z', 'Y'); cam.location = loc; cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = q @ Matrix.Rotation(roll, 3, 'Z').to_quaternion()
def project(p):
    from bpy_extras.object_utils import world_to_camera_view
    bpy.context.view_layer.update(); c = world_to_camera_view(bpy.context.scene, bpy.context.scene.camera, Vector(p)); return [round(c.x*1920, 2), round((1-c.y)*1080, 2)]
