"""Shots 3 and 4: pushed air as beads, then copy / flip / add."""
import bpy, numpy as np, math
from bl import *
import timeline as T
X0, X1 = -3.35, 6.4; TRZ = -.95; LZ = 1.35; K0 = -2.75; ROW = (1.36, -.04, -1.98); RX = (-1.30, 7.6)
AMP = .40
_u = np.linspace(-90, -20, 14001); _w = T.irregular(_u); _e = np.where((np.diff(np.sign(np.diff(_w))) != 0))[0]+1
def T_int(t): return float(np.interp(t, _g, _i)) if t > 32 else t
_g = np.arange(32, 37, 1/300); _i = 32+np.concatenate([[0], np.cumsum(1-.86*T.ss(_g, 32.1, 33.1))[:-1]/300])
FLOW = 5.2; UX = [u for u in _u[_e] if abs(T.irregular(u)) > .42 and -4.4 < (u+(T_int(34.4)-20)*FLOW)/2.35 < 6.6]
def build():
    s = {}; red = mat('red', RED, .32, coat=.3, emit=.10); blue = mat('blue', BLUE, .32, coat=.3, emit=.22); yel = mat('yel', YEL, .35, coat=.25, emit=.18)
    white = mat('white', '#F0F0EC', .35, coat=.3); ink = mat('ink', '#23252E', .55); grey = mat('grey', '#8C939C', .35, metal=.6); bg = mat('bg', '#D5E1E6', .85, spec=.2); s['bg'] = bg
    # seamless backdrop
    prof = [(-14, -4.6)]+[(3.0+2.2*math.sin(a), -2.4-2.2*math.cos(a)) for a in np.linspace(0, math.pi/2, 16)]+[(5.2, 16)]
    v = [(x, y, z) for x in (-26, 26) for y, z in prof]; n = len(prof); obj('bg', v, [(i, i+1, n+i+1, n+i) for i in range(n-1)], bg)
    # ---- speaker and tray
    g = s['g'] = empty('air'); sp = s['sp'] = empty('spk', (K0-.62, 0, TRZ), g)
    lathe('basket', rounded([(.42, -.95), (.42, -1.25), (.80, -1.25), (.80, -.95)], .08), ink, 'x', 96, sp, closed_prof=True)
    lathe('magnet', rounded([(0, -.88), (.66, -.88), (.66, -1.42), (0, -1.42)], [0, .07, .07, 0]), grey, 'x', 96, sp)
    lathe('frame', rounded([(1.0, -.05), (1.32, -.05), (1.32, .12), (1.0, .12)], .05), ink, 'x', 128, sp, closed_prof=True)
    lathe('back', [(1.12, -.05), (.72, -.62), (.66, -.9)], ink, 'x', 96, sp)
    cone = s['cone'] = empty('cone', parent=sp); lathe('conem', [(1.0, .02), (.92, -.02), (.40, -.42), (.36, -.44)], white, 'x', 128, cone, sharp=None)
    lathe('dust', [(.42, -.41), (.36, -.27), (.24, -.17), (.10, -.12), (0, -.115)], red, 'x', 96, cone, sharp=None)
    t = np.linspace(0, 2*np.pi, 20, endpoint=False); lathe('surr', np.stack([1.0+.075*np.cos(t), .05+.075*np.sin(t)], -1), grey, 'x', 128, cone, closed_prof=True, sharp=None)
    for z, y in ((1.02, .62), (-1.02, .62), (-1.02, -.62), (1.02, -.62)):
        Tube('rail', 2, white, g, 20).set([(K0-.4, y, TRZ+z), (9.5, y, TRZ+z)], .055)
    for i in range(7): 
        for z in (1.02, -1.02): Tube('tie', 2, white, g, 16).set([(K0+.4+i*2.0, -.62, TRZ+z), (K0+.4+i*2.0, .62, TRZ+z)], .035, (0, 0, 1))
    # beads: blue-noise scatter, instanced spheres with a colour attribute
    rng = np.random.default_rng(2); d = .155; L = np.array([X1+3.2-K0+.6, 1.06, 1.86]); from mathutils import kdtree
    nx = [int(x/d) for x in L]; gx = np.stack(np.meshgrid(*[np.arange(m) for m in nx], indexing='ij'), -1).reshape(-1, 3).astype(float)
    gx[:, 0] += .5*((gx[:, 1]+gx[:, 2]) % 2); p = (gx+.5)/np.array(nx)*L+rng.uniform(-.40, .40, gx.shape)*d; p = p[rng.random(len(p)) < .62]
    for _ in range(12):   # relax overlaps
        kd = kdtree.KDTree(len(p)); [kd.insert(q, i) for i, q in enumerate(p)]; kd.balance(); q2 = p.copy()
        for i, q in enumerate(p):
            for co, j, ds in kd.find_range(q, .150):
                if j != i and ds > 1e-6: q2[i] += (q-np.array(co))/ds*(.150-ds)*.35
        p = np.clip(q2, [0, 0, 0], L)
    s['p0'] = p+np.array([K0-.35, -.53, TRZ-.93]); s['jit'] = rng.uniform(0, 6.28, p.shape); N = len(p)
    me = bpy.data.meshes.new('beads'); me.vertices.add(N); me.attributes.new('col', 'FLOAT', 'POINT'); o = bpy.data.objects.new('beads', me); bpy.context.collection.objects.link(o); o.parent = g; s['beads'] = o
    bm = bpy.data.materials.new('bead'); bm.use_nodes = True; nt = bm.node_tree; at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'col'; at.attribute_type = 'INSTANCER'; cr = nt.nodes.new('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].position = .32; cr.color_ramp.elements[0].color = lin('#F4F5F3'); cr.color_ramp.elements[1].position = .80; cr.color_ramp.elements[1].color = lin(RED); nt.links.new(at.outputs['Fac'], cr.inputs[0]); nt.links.new(cr.outputs[0], bsdf(bm).inputs['Base Color']); bsdf(bm).inputs['Roughness'].default_value = .4
    ng = bpy.data.node_groups.new('gn', 'GeometryNodeTree'); ng.interface.new_socket('G', in_out='INPUT', socket_type='NodeSocketGeometry'); ng.interface.new_socket('G', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    I, O = ng.nodes.new('NodeGroupInput'), ng.nodes.new('NodeGroupOutput'); ip = ng.nodes.new('GeometryNodeInstanceOnPoints'); ic = ng.nodes.new('GeometryNodeMeshIcoSphere'); ic.inputs['Radius'].default_value = .064; ic.inputs['Subdivisions'].default_value = 3; sm = ng.nodes.new('GeometryNodeSetMaterial'); sm.inputs['Material'].default_value = bm; sh = ng.nodes.new('GeometryNodeSetShadeSmooth')
    ng.links.new(I.outputs[0], ip.inputs['Points']); ng.links.new(ic.outputs[0], sh.inputs[0]); ng.links.new(sh.outputs[0], sm.inputs[0]); ng.links.new(sm.outputs[0], ip.inputs['Instance']); ng.links.new(ip.outputs[0], O.inputs[0]); md = o.modifiers.new('gn', 'NODES'); md.node_group = ng
    # ---- lines
    s['n'] = Tube('n', 640, red); s['c'] = Tube('c', 640, blue); s['h'] = Tube('h', 640, yel)
    s['bar'] = box('bar', (10.5, .06, .05), ink, (1.25, 0, -.93), .02)
    s['arr'] = []
    for i in range(len(UX)):
        for m in (red, blue):
            e = empty('ar'); sh_ = lathe('shaft', [(0, 0), (.062, 0), (.062, 1), (0, 1)], m, 'z', 24, e); hd = lathe('headc', rounded([(0, 0), (.175, 0), (0, .30)], [0, .02, .02]), m, 'z', 32, e); s['arr'].append((e, sh_, hd))
    world('#EDF3F6', .72); area('key', (-5.5, -8, 8.5), (1, 0, 0), 5.5, 1250, '#FFF2E2'); area('fill', (8, -9, 2), (1, 0, 0), 6, 260, '#DCE8FF')
    s['cam'] = camera(70); return s

def pressure(x, tt): return np.cos(T.src_phase(tt-(x-K0)/T.AIR_C))
def update(s, t):
    tt = float(T.tau(t)); go = float(T.ios(t, *T.TO_ROWS)); Tin = float(T.ss(t, 9.5, 10.6))
    # beads
    p = s['p0']; amp = .27*.8/T.src_freq(tt-(p[:, 0]-K0)/T.AIR_C); ph = T.src_phase(tt-(p[:, 0]-K0)/T.AIR_C); fade = np.exp(-np.maximum(0, p[:, 0]-K0)*.018); start = T.ss(tt-(p[:, 0]-K0)/T.AIR_C, -8, -7.9)
    f = p.copy(); f[:, 0] += -amp*np.sin(-ph)*fade; f += .012*np.sin(s['jit']+t*np.array([2.1, 2.6, 1.8])); s['beads'].data.vertices.foreach_set('co', f.astype(np.float32).ravel())
    col = .5+.5*np.cos(ph); s['beads'].data.attributes['col'].data.foreach_set('value', (col**1.4).astype(np.float32)); s['beads'].data.update()
    s['cone'].location[0] = .14*(.8/float(T.src_freq(tt)))**.7*math.sin(T.src_phase(tt)); s['g'].location = (-1.2*go, 0, -6.2*go**1.5)
    # line drawn over the beads, which then becomes row 1
    r = 640; dr = float(T.ios(t, *T.DRAW)); xa = X0+.75; x1 = 7.6; x = np.linspace(xa, x1, r) if go < 1e-3 else np.linspace(xa+(RX[0]-xa)*go-4.4*float(T.ios(t, *T.MERGE)), x1, r)
    zc = T.mix(LZ, ROW[0], go); irr = float(T.ss(t, 20.0, 21.5)); flow = 5.2; u = x*2.35-(t-20)*flow
    if t > 32: u = x*2.35-(T_int(t)-20)*flow
    w = T.irregular(u); air = pressure(x, tt)*.55*(1-irr)+irr*AMP*w
    m = float(T.ios(t, *T.MERGE)); zmid = -.35
    vis = T.ss((x-xa)/(x1-xa), dr*1.06-.03, dr*1.06-.06) if dr < 1 else np.ones(r)
    zr = T.mix(zc, zmid, m); big = 1+1.25*m
    s['n'].set(np.stack([x, 0*x-.02, zr+air*big], -1), np.maximum(.072*vis, 1e-4))
    # copy: leaves row 1, lands on row 2, turns over about its own axis
    cp = float(T.copy_present(t)); move = float(T.ios(t, *T.COPY)); th = float(T.flip_angle(t)); lift = float(T.ss(t, T.OFF[0], T.OFF[1])-T.ss(t, T.ON[0], T.ON[1])); zb = T.mix(T.mix(ROW[0], ROW[1], move), zmid, m)
    y = -.10-.55*math.sin(math.pi*move); a = AMP*w*big
    pos = np.stack([x, y-a*math.sin(th)*1.0, zb+a*math.cos(th)], -1); ref = np.array([0, math.cos(th), math.sin(th)]); s['c'].set(pos, max(.072*(1-lift)*(t > T.COPY[0]), 1e-4), ref)
    # sum
    hs = AMP*w*(1+float(T.copy_coef(t)) if t >= T.COPY[0] else 1); hv = float(T.ss(t, 20.9, 21.6)); vis2 = T.ss((x-x[0])/(x1-x[0]), hv*1.06-.03, hv*1.06-.06) if hv < 1 else np.ones(r)
    s['h'].set(np.stack([x, 0*x-.04*(1-m)+.02*m, T.mix(ROW[2], zmid, m)+hs], -1), np.maximum(.088*vis2, 1e-4))
    b = float(T.ios(t, 20.8, 21.6)*(1-T.ios(t, 31.9, 32.5))); s['bar'].scale[0] = max(b, 1e-4); s['bar'].location[0] = -4.0+5.25*b; s['bar'].hide_render = b < .002
    # push / pull arrows
    ka = 1. if t > 32.95 else 0.
    for i, (e, sh, hd) in enumerate(s['arr']):
        u0 = UX[i//2]; xx = (u0+(T_int(t)-20)*FLOW)/2.35; sg = 1 if i % 2 == 0 else -1; kk = float(T.back(t, 32.95+.07*(i//2), 33.4+.07*(i//2)))*ka
        ln = AMP*big*T.irregular(u0)*sg*kk; e.location = (xx, -.15, zmid); hide = bool(t < 32.95 or abs(ln) < .12); sh.hide_render = hd.hide_render = hide
        if hide: continue
        L = abs(ln)-.05; hl = min(.30, L*.6); e.rotation_euler[0] = 0 if ln > 0 else math.pi; sh.scale = (1, 1, max(L-hl, .01)); hd.location[2] = L-hl-.01; hd.scale = (min(1, hl/.30*.8+.2),)*2+(hl/.30,)
    # camera: slightly from the right for the speaker, then square on for the sum
    k = float(T.ios(t, 19.9, 21.3)); d = (t-10)*.02; ci = float(T.eout(t, 9.6, 12.5)); lo = np.array([3.1-d+1.0*(1-ci), -22.6+1.2*(1-ci), 2.6]); tg0 = np.array([.82, 0, .55]); pu = float(T.ios(t, 32.1, 34.4))
    lc = lo*(1-k)+np.array([1.25, -23.4+1.6*pu, .05])*k; tc = tg0*(1-k)+np.array([1.25, 0, .05])*k; aim(s['cam'], lc, tc)

def anchors(s, t):
    tt = float(T.tau(t)); x = np.linspace(-2.2, 5.6, 900); ph = T.src_phase(tt-(x-K0)/T.AIR_C); c = np.cos(ph); mx = [i for i in range(1, 899) if c[i] > c[i-1] and c[i] >= c[i+1]]; mn = [i for i in range(1, 899) if c[i] < c[i-1] and c[i] <= c[i+1]]
    go = lambda i, z: project((float(x[i]), 0, z)); m = float(T.ios(t, *T.MERGE)); rows = [project((-4.0, 0, z)) for z in ROW]
    return dict(hi=[[go(i, TRZ+1.12), go(i, LZ+.55), go(i, TRZ-1.25)] for i in mx], lo=[[go(i, TRZ+1.12), go(i, LZ-.55), go(i, TRZ-1.25)] for i in mn], rows=rows, arrows=[[project(((u+(T_int(t)-20)*FLOW)/2.35, 0, -.35+sg*AMP*2.25*float(T.irregular(u)))) for sg in (1, 0, -1)] for u in UX], axis=[project((-3.0, 0, LZ)), project((7.6, 0, LZ))])
