"""Shot 5: the ear cup sliced open. Microphone, chip, speaker."""
import bpy, numpy as np, math
from bl import *
import timeline as T
HB, HT = -math.pi/2, math.pi/2; EX = .95; MZ = 1.20; CH = np.array([-1.30, .05, 1.38])
SHELL = rounded([(0, -2.35), (2.16, -2.35), (2.22, -.12), (2.03, -.12), (1.97, -2.16), (0, -2.16)], [0, .85, .04, .04, .68, 0], 14)
CUSH = rounded([(1.28, -.08), (2.14, -.08), (2.14, 3.12), (1.28, 3.12)], [.12, .25, .42, .42], 12)
FOAM = rounded([(1.40, .04), (2.03, .04), (2.03, 3.00), (1.40, 3.00)], [.08, .18, .32, .32], 12)
def build():
    s = {}; red = mat('red', RED, .32, coat=.3, emit=.10); blue = mat('blue', BLUE, .32, coat=.3, emit=.22); yel = mat('yel', YEL, .35, coat=.25, emit=.18)
    white = mat('white', '#E9EAE6', .36, coat=.3); ink = mat('ink', '#343744', .5, coat=.1); grey = mat('grey', '#8C939C', .32, metal=.7); foam = mat('foam', '#8A90A2', .9); gold = mat('gold', '#D9A33A', .3, metal=.85); plate = mat('plate', '#AEB6BE', .5); cream = mat('conem', '#DADFE3', .5)
    bg = mat('bg', '#C9E8D9', .85, spec=.2); prof = [(-14, -5.2)]+[(3.4+2.2*math.sin(a), -3.0-2.2*math.cos(a)) for a in np.linspace(0, math.pi/2, 16)]+[(5.6, 16)]
    v = [(x, y, z) for x in (-26, 28) for y, z in prof]; n = len(prof); obj('bg', v, [(i, i+1, n+i+1, n+i) for i in range(n-1)], bg)
    half = dict(axis='x', seg=72, a0=HB, a1=HT, closed_prof=True, sharp=40)
    lathe('shell', SHELL, white, **half); lathe('cush', CUSH, ink, **half); lathe('foam', FOAM, foam, axis='x', seg=72, a0=HB-.004, a1=HT+.004, closed_prof=True, sharp=40)
    lathe('baffle', [(1.36, -.20), (2.02, -.20), (2.02, -.06), (1.36, -.06)], plate, **half)
    d0 = empty('drv0'); d0.scale = (1.15, 1.32, 1.32); d0.location[1] = -.012; d = s['drv'] = empty('drv', parent=d0); lathe('basket', rounded([(.98, -.18), (1.16, -.18), (1.16, .02), (.98, .02)], .03), ink, parent=d, **half)
    lathe('mag', rounded([(0, -1.05), (.62, -1.05), (.62, -.62), (0, -.62)], [0, .06, .06, 0]), grey, parent=d, **half)
    lathe('ribs', [(.60, -.64), (.66, -.64), (1.08, -.17), (1.01, -.17)], ink, parent=d, **half)
    c = s['cone'] = empty('cone', parent=d); lathe('conem', [(.98, -.03), (.90, -.06), (.36, -.48), (0, -.46), (0, -.54), (.36, -.56), (.92, -.13), (.98, -.10)], cream, parent=c, axis='x', seg=72, a0=HB, a1=HT, closed_prof=True, sharp=40)
    s['glow'] = mat('drvglow', '#DADFE3', .5); lathe('dust', [(0, -.44)]+[(.38*math.cos(q), -.44+.27*math.sin(q)) for q in np.linspace(0, math.pi/2, 18)], s['glow'], parent=c, axis='x', seg=72, a0=HB-.002, a1=HT+.002, closed_prof=True, sharp=40)
    # front half that lifts away
    f = s['front'] = empty('front'); fh = dict(axis='x', seg=72, a0=HT, a1=HT+math.pi, closed_prof=True, sharp=40, parent=f); lathe('fshell', SHELL, white, **fh); lathe('fcush', CUSH, ink, **fh)
    lathe('trimring', [(2.20, -.42), (2.235, -.39), (2.235, -.30), (2.20, -.27)], grey, axis='x', seg=72, a0=HB, a1=HT, closed_prof=True); lathe('ftrim', [(2.20, -.42), (2.235, -.39), (2.235, -.30), (2.20, -.27)], grey, **fh)
    box('arm', (.62, .30, 5.0), white, (-1.12, .62, 4.55), .14); box('armj', (.80, .44, .9), grey, (-1.12, .60, 2.52), .16)
    # microphone
    m = s['mic'] = empty('mic', (-2.36, -.02, MZ)); lathe('micb', rounded([(0, -.16), (.21, -.16), (.21, .36), (0, .36)], [0, .07, .05, 0]), gold, 'x', 64, m); lathe('micg', rounded([(0, -.20), (.15, -.20), (.15, -.12), (0, -.12)], [0, .03, 0, 0]), ink, 'x', 48, m)
    # chip
    h = s['chip'] = empty('chip', CH);  box('die', (.90, .16, .74), ink, r=.05, parent=h); box('lid', (.76, .04, .60), mat('lid', '#343746', .4, coat=.2), (0, -.09, 0), .015, h)
    for i in range(5):
        for z in (-1, 1): box('pin', (.07, .07, .16), gold, (-.32+.16*i, 0, z*.41), .015, h)
    s['mini'] = Tube('mini', 90, red, h, 12); s['mini2'] = Tube('mini2', 90, blue, h, 12)
    # wires
    s['w1'] = np.array([[-2.02, .02, MZ], [-1.90, .02, MZ], [-1.80, .02, 1.16], [-1.69, .02, 1.16]]); w = np.linspace(0, 1, 60)
    b = lambda P: np.stack([(1-w)**3*P[0][i]+3*(1-w)**2*w*P[1][i]+3*(1-w)*w*w*P[2][i]+w**3*P[3][i] for i in range(3)], -1)
    s['w1'] = b(np.array([[-2.05, -.02, MZ], [-1.94, -.02, MZ], [-1.94, -.02, CH[2]], [-1.70, -.02, CH[2]]])); s['w2'] = b(np.array([[-.90, -.06, CH[2]], [-.10, -.06, CH[2]+.02], [-.62, -.06, 1.0], [-.95, -.06, .74]]))
    for k in ('w1', 'w2'): Tube(k, 60, ink, None, 12).set(s[k], .048)
    def ball(nm, mm): return lathe(nm, [(.088*math.sin(a), -.088*math.cos(a)) for a in np.linspace(0, math.pi, 14)], mm, 'z', 24, sharp=None)
    s['b1'] = [ball('b', red) for _ in range(1)]; s['b2'] = [ball('b', blue) for _ in range(3)]
    # head with ear canal, pale cut face
    skin = mat('skin', '#B9774C', .5, coat=.1); nt = skin.node_tree; g = nt.nodes.new('ShaderNodeNewGeometry'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); lt = nt.nodes.new('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = -.985; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
    ob = nt.nodes.new('ShaderNodeNewGeometry'); py = nt.nodes.new('ShaderNodeSeparateXYZ'); l2 = nt.nodes.new('ShaderNodeMath'); l2.operation = 'LESS_THAN'; l2.inputs[1].default_value = .004; nt.links.new(ob.outputs['Position'], py.inputs[0]); nt.links.new(py.outputs[1], l2.inputs[0])
    mx.inputs['A'].default_value = lin('#B9774C'); mx.inputs['B'].default_value = lin('#E7A284'); nt.links.new(l2.outputs[0], mx.inputs['Factor']); nt.links.new(mx.outputs['Result'], bsdf(skin).inputs['Base Color'])
    e = sculpt('ear', skin); e.location[0] = EX
    import bmesh; b = bmesh.new(); b.from_mesh(e.data); cut = bmesh.ops.bisect_plane(b, geom=b.verts[:]+b.edges[:]+b.faces[:], plane_co=(0, 0, 0), plane_no=(0, 1, 0), clear_inner=True)['geom_cut']
    old = set(b.faces); bmesh.ops.triangle_fill(b, use_beauty=True, use_dissolve=False, edges=[x for x in cut if isinstance(x, bmesh.types.BMEdge)])
    cap_ = [f for f in b.faces if f not in old]; bmesh.ops.split(b, geom=cap_); b.to_mesh(e.data); b.free()
    for nm in [a.name for a in e.data.attributes if a.name == 'custom_normal']: e.data.attributes.remove(e.data.attributes[nm])
    e.data.update(); s['drum'] = lathe('drum', rounded([(0, -.03), (.21, -.03), (.21, .03), (0, .03)], [0, .02, .02, 0]), mat('drum', '#F6D9C8', .4), 'x', 48); s['drum'].location = (5.02, .0, .10)
    s['n'] = Tube('n', 560, red); s['n2'] = Tube('n2', 200, red); s['c'] = Tube('c', 320, blue); s['h'] = Tube('h', 200, yel)
    world('#F0F7F3', .78); area('key', (-6, -9, 8.5), (1, 0, 0), 5, 820, '#FFF2E2'); area('fill', (9, -9, 1.5), (1.5, 0, 0), 6, 330, '#E4EEFF'); s['cam'] = camera(70); return s

def update(s, t):
    a = float(T.anc(t, 'C')); l = float(T.ein(t, 35.9, 36.95)); s['front'].location = (-.3*l, -2.6*T.ss(t, 35.9, 36.4), 7.4*l); s['front'].rotation_euler[1] = -.25*l; 
    for o in s['front'].children: o.hide_render = l > .999
    pop = lambda c: 1+.16*math.exp(-max(0, t-c)*5)*math.sin(max(0, t-c)*16)*(t > c)+.0
    for k, c in (('mic', T.STEP1), ('chip', T.STEP2), ('drv', T.STEP3)): s[k].scale = (pop(c)*(1+(.10 if k != 'drv' else .0)*float(T.ss(t, c, c+.2)*(1-T.ss(t, c+2.2, c+2.5)))),)*3
    y = -.30; W = lambda x: T.irregular(x*3.1-(t-35)*8.0)
    def E(x): return .50*(1-.16*T.ss(x, -2.6, -1.8))*(1-.68*T.ss(x, 2.4, 3.1))*(1-a*T.ss(x, 1.1, 2.6))
    front = lambda x: T.ss(3.7*float(T.ss(t, T.ANC3[0]+.2, T.ANC3[1]+.15))-(x-1.9), 0, .5)*T.ss(x, 1.9, 2.4)
    x = np.linspace(-7, 5.0, 560); s['n'].set(np.stack([x, 0*x+y+.2*T.ss(x, 2.6, 3.2), .10*T.ss(x, 2.6, 4)+E(x)*W(x)], -1), np.maximum(.078*(1-front(x))*(1-.3*T.ss(x, 2.6, 3.2)), 1e-4))
    x = np.linspace(-7, -2.58, 200); s['n2'].set(np.stack([x, 0*x-.05, MZ+.24*T.ss(-x, 2.55, 3.2)*W(x+.0)], -1), .055)
    r = float(T.ios(t, T.ANC3[0]-.15, T.ANC3[1]+.2)); x = np.linspace(-.12, 3.1, 320); w = T.ss(x, 3.2*r-.0-.35, 3.2*r-.5) if r < 1 else np.ones(320)
    b = T.ss(x, -.15, .55)*w; s['c'].set(np.stack([x, 0*x+y-.05, -E(x)*W(x)*b], -1), np.maximum(.074*w*(r > .02)*(1-front(x)), 1e-4))
    x = np.linspace(1.9, 5.0, 200); s['h'].set(np.stack([x, 0*x+y+.2*T.ss(x, 2.6, 3.2), .10*T.ss(x, 2.6, 4)], -1), np.maximum(.078*front(x)*(1-.3*T.ss(x, 2.6, 3.2)), 1e-4))
    s['drum'].location[0] = 5.02+.05*(1-a)*math.sin(t*50); on = float(T.ss(t, T.STEP3, T.STEP3+.25)); s['cone'].location[0] = .045*on*math.sin(t*46)
    bsdf(s['glow']).inputs['Base Color'].default_value = tuple(np.array(lin('#DADFE3'))*(1-on)+np.array(lin(BLUE))*on); set_emit(s['glow'], .25*on, lin(BLUE))
    # mini wave on the chip: arrives red, turns over, leaves blue
    k = np.linspace(-.31, .31, 90); fl = math.pi*float(T.ios(t, T.STEP2+.45, T.STEP2+1.35)); show = float(T.ss(t, T.STEP1+1.1, T.STEP1+1.5)); mw = .20*T.irregular(k*17-2.0)*T.ss(k, -.31, -.22)*T.ss(-k, -.31, -.22)
    q = np.stack([k, -.17-mw*math.sin(fl)*.8, mw*math.cos(fl)], -1); ref = (0, math.cos(fl), math.sin(fl)); isb = fl > math.pi/2; s['mini'].set(q, max(.030*show*(not isb), 1e-4), ref); s['mini2'].set(q, max(.030*show*isb, 1e-4), ref)
    for L, P, t0 in ((s['b1'], s['w1'], T.STEP1+.35), (s['b2'], s['w2'], T.STEP2+1.5)):
        for i, o in enumerate(L):
            ph = (t-t0)*1.6-i/len(L); o.hide_render = ph < 0; ph %= 1; j = ph*59; i0 = int(j); o.location = P[i0]*(1-j+i0)+P[min(59, i0+1)]*(j-i0); o.scale = (float(T.ss(ph, 0, .12)*T.ss(1-ph, 0, .12))+1e-3,)*3
    ci = float(T.eout(t, 34.6, 36.8)); d = (t-35.5)*.03; z = float(T.ios(t, 36.7, 38.6)); aim(s['cam'], (-.6+d-1.2*(1-ci), -24.6+1.7*z, 1.9), (1.15, 0, -.42))

def anchors(s, t): return dict(mic=project((-2.45, -.1, MZ+.22)), chip=project((CH[0], -.1, CH[2]+.42)), spk=project((-.55, -.1, -1.0)), ear=project((3.2, 0, -1.1)), gap=project((1.5, -.3, -.5)))
