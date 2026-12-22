"""Shots 1, 2, 6, 7: toy passenger in a plane cabin."""
import bpy, numpy as np, math
from mathutils import Vector, Matrix, Euler
from bl import *
import timeline as T
HR = np.array([.80, .78, .85]); HEAD = np.array([1.75, 0, 1.72]); YAW = math.radians(-53)

def face(u, v, off=0):
    u, v = np.radians(u), np.radians(v); d = np.stack([np.cos(v)*np.cos(u), np.cos(v)*np.sin(u), np.sin(v)], -1)
    return d*(1/np.sqrt((d*d/HR**2).sum(-1))+off)[..., None]

def eyes(side, o, q, h):  # open, squeezed, happy weights -> polyline; rest = calm closed
    k = np.linspace(-1, 1, 21); c = max(0, 1-o-q-h)
    U = o*k*0 + q*(-5+10*np.abs(k))*side + h*7*k + c*7*k
    Vv = o*3.6*k + q*-4.6*k + h*(3.2*(1-k*k)-1) + c*(-3.0*(1-k*k)+1)
    return face(21*side+U, 0+Vv, .012), .066*o+.034*(1-o)
def mouth(grit, smile, oo):
    k = np.linspace(-1, 1, 41); c = max(0, 1-grit-smile-oo)
    U = (10*grit+9*smile+2.2*oo+6*c)*k; Vv = grit*1.9*np.sin(k*np.pi*3)+smile*(4.0*k*k-2)+c*.8*k*k
    return face(U, -27+Vv, .010), .030+.03*oo

def build():
    s = {}
    skin = mat('skin', '#B9774C', .48, coat=.12); hairm = mat('hair', '#2B1A17', .55, sheen=.15)
    sweater = mat('sweater', '#F4AE16', .85, sheen=.3, bump=('Z', 7, .55)); white = mat('white', '#F0F0EC', .30, coat=.35); grey = mat('grey', '#8C939C', .35, metal=.6)
    char = mat('charcoal', '#25262E', .65); inkm = mat('ink', '#140D0C', .25, coat=.5); red = mat('red', RED, .32, coat=.3, emit=.12); blue = mat('blue', BLUE, .32, coat=.3, emit=.25); yel = mat('yellow', YEL, .35, coat=.2, emit=.35)
    seatm = mat('seat', '#4B4F63', .85, sheen=.25, bump=('noise', 90, .25)); cloth = mat('cloth', '#E9E7E0', .9, bump=('noise', 120, .3))
    # cheeks
    n = skin.node_tree; tc = n.nodes.new('ShaderNodeTexCoord'); last = None
    base = n.nodes.new('ShaderNodeMix'); base.data_type = 'RGBA'; base.inputs['A'].default_value = lin('#B9774C'); base.inputs['B'].default_value = lin('#D4583E')
    mx = n.nodes.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'
    for i, sd in enumerate((-1, 1)):
        d = n.nodes.new('ShaderNodeVectorMath'); d.operation = 'DISTANCE'; d.inputs[1].default_value = face(np.array(36.*sd), np.array(-14.)); n.links.new(tc.outputs['Object'], d.inputs[0])
        r = n.nodes.new('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; r.inputs['From Min'].default_value = .22; r.inputs['From Max'].default_value = .05; r.inputs['To Max'].default_value = .42
        n.links.new(d.outputs['Value'], r.inputs['Value']); n.links.new(r.outputs[0], mx.inputs[i])
    n.links.new(mx.outputs[0], base.inputs['Factor']); n.links.new(base.outputs['Result'], bsdf(skin).inputs['Base Color'])

    body = empty('body', HEAD); s['body'] = body; bt = empty('bt', parent=body); bt.rotation_euler[2] = math.radians(-20); bt.location[2] = .20; s['bt'] = bt
    sculpt('torso', sweater, bt); sculpt('hands', skin, bt); st = empty('seat_e', HEAD+np.array([-.24, .10, 0])); sculpt('seat', seatm, st); sculpt('armrest', char, st)
    hd = empty('head', parent=body); s['head'] = hd
    sculpt('head', skin, hd); sculpt('hair', hairm, hd)
    s['eyes'] = [Tube('eye%d' % i, 21, inkm, hd) for i in (0, 1)]; s['mouth'] = Tube('mouth', 41, inkm, hd, 12); s['brows'] = [Tube('brow%d' % i, 15, hairm, hd) for i in (0, 1)]
    st2 = empty('seat2', HEAD+np.array([3.75, .25, -.1])); sculpt('seat', seatm, st2)
    # headrest cloth
    c = box('cloth', (.05, 1.25, .62), cloth, (-.80, 0, .52), .02, st); c.rotation_euler[1] = .13
    # headphones
    a = np.linspace(math.radians(8), math.radians(172), 60)
    Tube('band', 60, white, hd, 24).set(np.stack([a*0, 1.10*np.cos(a), 1.17*np.sin(a)+.02], -1), .055, (1, 0, 0), sx=2.5)
    a2 = np.linspace(math.radians(48), math.radians(132), 40)
    Tube('pad', 40, char, hd, 24).set(np.stack([a2*0, 1.055*np.cos(a2), 1.115*np.sin(a2)+.02], -1), .06, (1, 0, 0), sx=2.0)
    for sd in (-1, 1):
        cu = empty('cup%d' % sd, (0, sd*.80, -.02), hd); cu.rotation_euler[2] = 0 if sd > 0 else math.pi   # local +y is outward
        t = np.linspace(0, 2*np.pi, 24, endpoint=False)
        lathe('cushion', np.stack([.33+.13*np.cos(t), .07+.13*np.sin(t)], -1), char, 'y', 96, cu, sx=1.22, closed_prof=True, sharp=None)
        lathe('shell', rounded([(0, .14), (.47, .14), (.47, .40), (.0, .43)], [0, .05, .13, 0], 12), white, 'y', 128, cu, sx=1.2, sharp=None)
        seamm = grey
        Tube('yoke', 20, grey, cu, 16).set(np.stack([np.zeros(20), np.linspace(.27, .33, 20), np.linspace(.86, .42, 20)][::1], -1), .05, (1, 0, 0), sx=1.8)
        if sd < 0:
            ring = mat('led', '#B9BEC4', .4); s['led'] = ring; s['ledring'] = lathe('ledring', np.stack([.215+.020*np.cos(t), .418+.020*np.sin(t)], -1), ring, 'y', 96, cu, closed_prof=True, sharp=None)
            lathe('seamled', [(.462, .185), (.482, .19), (.486, .205), (.482, .22), (.462, .225)], ring, 'y', 128, cu, sx=1.2, sharp=None); s['btn'] = lathe('btn', rounded([(0, .40), (.155, .40), (.155, .455), (0, .462)], [0, 0, .03, 0]), white, 'y', 64, cu)
            s['cup'] = cu
            for q in (-.05, .0, .05): lathe('mic', [(0, .431), (.014, .431)], inkm, 'y', 16, cu).location = (q, -.006, -.36)
    # ---- cabin
    wallm = mat('wall', '#E6E8E6', .6); dado = mat('dado', '#C3D0D6', .7, bump=('noise', 40, .12)); trim = mat('trim', '#EFEFEC', .62, spec=.3)
    wy = 2.1; WX = [-5.6, -2.55, .5, 3.55, 6.6]; WZ = 2.45
    # wall with window holes: ring faces from hole to panel rectangle
    for x in WX:
        se = superellipse(.80, 1.08, 2.8, 128); ang = np.arctan2(se[:, 1]/1.6, se[:, 0]/1.525); 
        q = np.stack([np.cos(ang), np.sin(ang)], -1); q = q/np.max(np.abs(q), axis=1, keepdims=True)*[1.525, 1.6]
        v = np.concatenate([np.c_[se[:, 0]+x, np.full(128, wy), se[:, 1]+WZ], np.c_[q[:, 0]+x, np.full(128, wy), q[:, 1]+WZ]])
        obj('wall', v, [(i, (i+1) % 128, (i+1) % 128+128, i+128)[::-1] for i in range(128)], wallm, smooth=False)
        pr = [(1.0, .5), (1.0, .05), (1.02, -.02), (1.07, -.07), (1.16, -.07), (1.20, -.02), (1.21, .02)]
        v = np.concatenate([np.c_[superellipse(.80+(k-1)*.95, 1.08+(k-1)*.95, 2.8, 128)[:, 0]+x, np.full(128, wy+d), superellipse(.80+(k-1)*.95, 1.08+(k-1)*.95, 2.8, 128)[:, 1]+WZ] for k, d in pr])
        obj('frame', v, [tuple(f) for f in grid_faces(len(pr), 128)], trim)
        box('shade', (1.5, .03, 1.0), trim, (x, wy+.12, WZ+1.42), .01)
        box('seam', (.025, .02, 3.2), dado, (x+1.525, wy, WZ), 0)
    box('dado', (16, .3, 2.6), dado, (-1, wy+.05, -.47), .03); box('rail', (16, .34, .10), trim, (-1, wy+.03, .85), .05)
    bin_ = rounded([(-1.2, 4.05), (2.3, 4.05), (2.3, 6), (-1.2, 6)], [.45, .01, .01, .3], 14)
    v = np.concatenate([np.c_[np.full(len(bin_), x), bin_] for x in (-9, 9)]); k = len(bin_)
    obj('bin', v, [(i, (i+1) % k, (i+1) % k+k, i+k) for i in range(k)], trim, sharp=50)
    # call light on the underside / front of the bin
    lamp = empty('lamp', (1.0, -1.02, 4.12)); s['lamp'] = lamp
    s['lampm'] = mat('lampm', '#E9C36A', .35, coat=.4); dome = lathe('dome', rounded([(0, 0), (.27, 0), (.24, -.17), (0, -.22)], [0, .02, .12, 0]), s['lampm'], 'z', 64, lamp)
    lathe('lampring', rounded([(.26, .04), (.40, .04), (.38, -.07), (.26, -.07)], .03), white, 'z', 64, lamp, closed_prof=True)
    pl = bpy.data.lights.new('pl', 'POINT'); pl.color = lin('#FFC24A')[:3]; pl.shadow_soft_size = .2; plo = bpy.data.objects.new('pl', pl); bpy.context.collection.objects.link(plo); plo.location = (1.0, -1.3, 3.6); s['pl'] = pl
    # ---- outside
    sky = bpy.data.materials.new('sky'); sky.use_nodes = True; sn = sky.node_tree; sn.nodes.clear(); out = sn.nodes.new('ShaderNodeOutputMaterial'); em = sn.nodes.new('ShaderNodeEmission'); cr = sn.nodes.new('ShaderNodeValToRGB'); tx = sn.nodes.new('ShaderNodeTexCoord'); sp = sn.nodes.new('ShaderNodeSeparateXYZ')
    sn.links.new(tx.outputs['Generated'], sp.inputs[0]); sn.links.new(sp.outputs['Z'], cr.inputs[0]); sn.links.new(cr.outputs[0], em.inputs[0]); sn.links.new(em.outputs[0], out.inputs[0]); s['sky'] = cr
    cr.color_ramp.elements[0].position = .3; cr.color_ramp.elements[1].position = .62
    obj('skyp', [(-22, 12, -8), (22, 12, -8), (22, 12, 14), (-22, 12, 14)], [(0, 1, 2, 3)], sky, smooth=False)
    cm = mat('cloud', '#FFFFFF', .9, emit=.35); s['cloudm'] = cm; s['clouds'] = []; rng = np.random.default_rng(3)
    for i in range(12):
        o = sculpt('cloud%d' % (i % 3), cm); k = rng.uniform(.8, 1.5); o.scale = (k, k*.6, k*.8); y = rng.uniform(6.5, 10.5); o.location = (0, y, 2.0+(y+11)*rng.uniform(-.045, .06)); s['clouds'].append((o, i*2.15-12, 3.2/y))
    eng = empty('eng', (-3.15, 4.4, 2.35)); s['eng'] = eng
    lathe('nac', [(.50, .92), (.60, .98), (.66, .92), (.70, .70), (.71, .2), (.64, -.5), (.46, -.95), (.40, -.95)], white, 'x', 96, eng, sharp=None)
    lathe('lip', [(.52, .90), (.60, 1.0), (.672, .90), (.69, .78)], grey, 'x', 96, eng, sharp=None); lathe('stripe', [(.713, .32), (.717, .28), (.717, .08), (.712, .04)], red, 'x', 96, eng)
    lathe('duct', [(.51, .92), (.50, .3), (0, .3)], char, 'x', 64, eng); lathe('cone', [(.40, -.9), (.18, -1.2), (0, -1.45)], grey, 'x', 48, eng)
    fan = empty('fan', (.62, 0, 0), eng); s['fan'] = fan; lathe('spin', [(0, .28), (.08, .2), (.13, .05), (.13, 0)], white, 'x', 32, fan, sharp=None)
    for i in range(14):
        a = i/14*2*np.pi; b = obj('bl', [(-.05, -.03, .10), (.05, .03, .10), (.06, .11, .49), (-.06, -.02, .49)], [(0, 1, 2, 3)], grey, fan); b.rotation_euler[0] = a
    w = box('wing', (2.5, 9, .20), white, (-4.2, 8.6, 3.62), .09); w.rotation_euler = (.03, 0, .28); py = box('pylon', (.9, .12, .7), white, (-.35, .1, .85), .05, eng)
    # ---- sound lines
    s['noise'] = Tube('noise', 420, red); s['anti'] = Tube('anti', 260, blue); s['flat'] = Tube('flat', 200, yel); s['ding'] = Tube('ding', 260, yel); s['rings'] = [lathe('ring%d' % i, np.stack([1+.0*t, 0*t], -1), yel, 'y', 128, None, closed_prof=True) for i in range(0)]
    s['music'] = [Tube('mring%d' % i, 128, yel, None, 12) for i in range(4)]
    # ---- light
    world('#E4ECF2', .62)
    area('key', (-3.2, -6.5, 6.0), (1, 0, 1.5), 4.0, 600, '#FFF1DC'); s['fill'] = area('fill', (6.5, -5, 2.5), (1.5, 0, 1.5), 4, 170, '#DDE8FF'); s['rim'] = area('rim', (5.2, .9, 4.0), (1.8, -.3, 1.6), 1.0, 70, '#FFFFFF'); s['rim'].data.spread = math.radians(60)
    for x in WX: 
        if x != -2.55: area('win', (x, wy-.15, WZ), (x*.4+.6, -2, .8), 1.4, 12, '#EAF4FF').visible_camera = False
    s['cam'] = camera(50); return s

def blend(a, b, k): return tuple(np.array(a)*(1-k)+np.array(b)*k)

def path(k):
    """Centreline of the noise from the engine to the ear cup, k in 0..1."""
    P = np.array([[-3.0, 3.6, 2.35], [-2.35, 1.5, 2.3], [-1.35, -1.15, 1.98], [-.02, -1.66, 1.76], [.74, -.86, 1.70]]); t = np.array([0, .18, .45, .80, 1.0])
    from numpy import interp
    # Catmull-Rom style smooth resample
    fine = np.linspace(0, 1, 400); q = np.stack([interp(fine, t, P[:, i]) for i in range(3)], -1); g = np.exp(-.5*(np.arange(-60, 61)/24)**2); g /= g.sum()
    pad = np.concatenate([2*q[:1]-q[60:0:-1], q, 2*q[-1:]-q[-2:-62:-1]]); q = np.stack([np.convolve(pad[:, i], g, 'valid') for i in range(3)], -1)
    return np.stack([interp(k, fine, q[:, i]) for i in range(3)], -1)

def update(s, t):
    late = t > 30; a = float(T.anc(t, 'A2' if late else 'A1')); rng = lambda f, p: math.sin(t*f+p)
    noise = 1-a; warm = float(T.ss(t, 51.5, 56)) if late else 0.
    # camera
    if not late:
        k = float(T.ios(t, 2.9, 5.3)); k2 = float(T.ios(t, 6.6, 10.4)); drift = t*.012
        loc = np.array([.15+drift, -11.2, 1.95])*(1-k)+np.array([.50, -9.0, 1.95])*k; tg = np.array([.15+drift, 0, 1.72])*(1-k)+np.array([.36, 0, 1.70])*k
        loc = loc*(1-k2)+np.array([.28, -9.7, 1.9])*k2; tg = tg*(1-k2)+np.array([.12, 0, 1.64])*k2
    else:
        k = float(T.ios(t, 48.9, 50.4)); k2 = float(T.ios(t, 52.1, 56.3)); d = (t-47)*.01
        loc = np.array([.35+d, -9.8, 1.95])*(1-k)+np.array([.30, -11.6, 2.1])*k; tg = np.array([.30+d, 0, 1.70])*(1-k)+np.array([.30, 0, 2.28])*k
        loc = loc*(1-k2)+np.array([.05, -11.0, 1.95])*k2; tg = tg*(1-k2)+np.array([.05, 0, 1.70])*k2
    sh = .010*noise; loc = loc+sh*np.array([rng(61, 0), 0, rng(73, 1)]); aim(s['cam'], loc, tg+sh*np.array([rng(57, 2), 0, rng(67, 3)]))
    # engine, sky
    s['fan'].rotation_euler[0] = t*17; s['eng'].location = (-3.15+.008*rng(83, 0), 4.4, 2.35+.010*rng(71, 1))
    for o, x0, sp in s['clouds']: o.location[0] = (x0-t*1.5*sp*2+13) % 26-13
    e = s['sky'].color_ramp.elements; e[0].color = blend(lin('#CFE6F2'), lin('#FFD9A0'), warm); e[1].color = blend(lin('#5FA8D8'), lin('#F08A6B'), warm)
    bsdf(s['cloudm']).inputs['Emission Color'].default_value = blend(lin('#FFFFFF'), lin('#FFD7C2'), warm)
    # expression: tense in noise, relaxed after
    if not late: q = noise*float(1-T.ss(t, 5.1, 5.5)); op = float(T.ss(t, 7.35, 7.55)); h = 0.; look = float(T.ios(t, 7.3, 7.9))
    else:
        q = noise; op = float(T.ss(t, T.DING+.12, T.DING+.25)*(1-T.ss(t, 52.4, 52.65))); h = float(T.ss(t, 52.6, 52.9)); look = 0.
    blink = max(0, 1-abs(t-9.0)/.10) if not late else max(0, 1-abs(t-51.75)/.10)
    for i, sd in enumerate((-1, 1)):
        p, r = eyes(sd, op*(1-blink), q, h); s['eyes'][i].set(p, r, HR*0+p)
        kk = np.linspace(-1, 1, 15); up = op*2.5+h*1.5; tilt = q*4.0*sd; p = face(21*sd+7.5*kk, 15.5+up-3.0*q-tilt*-kk*1.0+1.2*(1-kk*kk), .035); s['brows'][i].set(p, .036*(1-.35*np.abs(kk)), p)
    sm_ = h+(1-q)*(1-op)*(1-h)*.75; oo = op*.9*(0 if not late else float(1-T.ss(t, 51.6, 52.1))); p, r = mouth(q, min(1, sm_), oo); s['mouth'].set(p, r, p)
    # head and body motion
    beat = (t-T.MUSIC)/T.BEAT; bob = float(T.ss(t, T.MUSIC, T.MUSIC+1)) if late else 0.; b = bob*math.cos(beat*np.pi)
    ding = float(T.ss(t, T.DING+.1, T.DING+.5)*(1-T.ss(t, 51.9, 52.6)))
    s['head'].rotation_mode = 'XYZ'; s['head'].rotation_euler = (.018*noise*rng(66, 0)+.05*b*0, .04-.10*float(T.ss(t, 5.2, 6.2) if not late else 0)*0+.035*b-.16*ding+.04*(1-noise), YAW+.018*noise*rng(59, 1)-.10*look)
    s['body'].location = HEAD+np.array([.009*noise*rng(69, 0), 0, .009*noise*rng(77, 1)-.02*b+.012*math.sin(t*1.7)*(1-noise)])
    # power ring and button
    on = 1. if (not late and t >= T.CLICK1) or (late and t >= T.CLICK4) else 0.; tc = T.CLICK4 if late else T.CLICK1
    col = blend(lin('#B9BEC4'), lin(BLUE), on); bsdf(s['led']).inputs['Base Color'].default_value = col; set_emit(s['led'], on*(1.4+1.6*max(0, 1-abs(t-tc-.12)/.4)), lin(BLUE))
    s['btn'].location[1] = -.035*max(0, 1-abs(t-tc)/.10)
    # noise line: always arrives from the engine; near the ear the blue mirror image cancels it
    def env(k):
        far = .40*T.ss(k, .02, .30)*(1-.45*T.ss(k, .90, 1.0)); return far*(1-a*T.ss(k, .64, .86))
    k = np.linspace(.02, 1, 420); p = path(k); p[:, 2] += env(k)*T.irregular(k*26-t*15); s['noise'].set(p, np.maximum(.058*(1-a*T.ss(k, .74, .90)), 1e-4), (0, 1, 0))
    ka = np.linspace(.42, 1, 260); reach = float(T.ios(t, tc, tc+.55)) if t < tc+30 else 0.; st = 1-.56*reach
    ea = T.ss(ka, st, st+.12)*(reach > 0); pa = path(ka); pa[:, 2] -= env(ka)*ea*T.irregular(ka*26-t*15); pa[:, 1] += .06
    s['anti'].set(pa, np.maximum(.056*ea*(1-a*T.ss(ka, .74, .90)), 1e-4), (0, 1, 0))
    rf = float(T.ios(t, tc+.18, tc+.68)); pf = path(np.linspace(.74, 1, 200)); pf[:, 1] -= .02; s['flat'].set(pf, np.maximum(.058*T.ss(np.linspace(0, 1, 200), .10, .5)*T.ss(np.linspace(0, 1, 200), 1-1.3*rf, 1.15-1.3*rf)*(rf > 0), 1e-4), (0, 1, 0))
    # call chime: a short sharp packet from lamp to ear
    x = t-T.DING; s['pl'].energy = 0; set_emit(s['lampm'], .25, lin('#FFC24A')); kd = np.linspace(0, 1, 260); A, Bz = np.array([1.0, -1.25, 3.86]), np.array([1.05, -1.40, 1.90]); pk = np.zeros(260)
    if late and x > 0:
        g = sum(math.exp(-max(0, x-d)*3.2)*(x > d) for d in (0, .55)); set_emit(s['lampm'], .25+3.5*min(1, g), lin('#FFC24A')); s['pl'].energy = 45*min(1, g)
        for d in (0, .55):
            c = (x-d)/.50; pk += np.exp(-((kd-c)/.13)**2)*(x > d)
    pd = A+(Bz-A)*kd[:, None]; pd[:, 0] += .26*pk*np.sin(kd*95)*T.ss(kd, 0, .08)*(1-T.ss(kd, .92, 1)); vis = T.ss(pk, .02, .30); s['ding'].set(pd, np.maximum(.042*vis, 1e-4), (0, 1, 0))
    # music: rings from the cup on every beat
    th = np.linspace(0, 2*np.pi, 128)
    bpy.context.view_layer.update(); M = np.array(s['cup'].matrix_world)
    for i, tb in enumerate(s['music']):
        n = math.floor(beat/1)-i; q = beat-n; r = .62+.50*q; f = max(0, 1-q/3.2)*T.ss(q, 0, .15)*(1 if late and beat > 0 and 0 <= n <= 9 else 0)
        lp = np.stack([1.0*r*np.cos(th), 0*th+.34-.55*q, 1.12*r*np.sin(th), 0*th+1], -1)@M.T; tb.set(lp[:, :3], (.036*f if f > .30 else 0), M[:3, 1])

def anchors(s, t): return dict(cup=project(np.array(s['cup'].matrix_world)[:3, 3]), lamp=project((1.0, -1.02, 4.0)))
