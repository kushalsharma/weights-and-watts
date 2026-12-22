"""Procedural Cycles materials (all node graphs built in code)."""
import bpy
from util import SUN_DIR


def lin(r, g, b, a=1.0):
    """sRGB 0-255 to linear RGBA."""
    def c(x):
        x /= 255.0
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    return (c(r), c(g), c(b), a)


class N:
    """Tiny node-graph DSL."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.nt = self.mat.node_tree
        self.nt.nodes.clear()

    def __call__(self, kind, inputs=None, **props):
        nd = self.nt.nodes.new(kind)
        for k, v in props.items():
            setattr(nd, k, v)
        for k, v in (inputs or {}).items():
            if v is None:
                continue
            if isinstance(k, int):
                s = nd.inputs[k]
            else:
                s = next((s for s in nd.inputs if s.identifier == k), None) or nd.inputs[k]
            if isinstance(v, bpy.types.NodeSocket):
                self.nt.links.new(v, s)
            else:
                s.default_value = v
        return nd

    def math(self, op, a, b=None, c=None, clamp=False):
        return self('ShaderNodeMath', {0: a, 1: b, 2: c}, operation=op, use_clamp=clamp).outputs[0]

    def add(self, a, b):
        return self.math('ADD', a, b)

    def mul(self, a, b):
        return self.math('MULTIPLY', a, b)

    def sub(self, a, b):
        return self.math('SUBTRACT', a, b)

    def inv(self, a):
        return self.math('SUBTRACT', 1.0, a)

    def mix(self, fac, a, b, blend='MIX'):
        nd = self('ShaderNodeMix', {'Factor_Float': fac, 'A_Color': a, 'B_Color': b},
                  data_type='RGBA', blend_type=blend)
        return next(o for o in nd.outputs if o.identifier == 'Result_Color')

    def mixf(self, fac, a, b):
        nd = self('ShaderNodeMix', {'Factor_Float': fac, 'A_Float': a, 'B_Float': b}, data_type='FLOAT')
        return nd.outputs[0]

    def rng(self, v, f0, f1, t0=0.0, t1=1.0):
        return self('ShaderNodeMapRange', {'Value': v, 'From Min': f0, 'From Max': f1, 'To Min': t0, 'To Max': t1},
                    interpolation_type='SMOOTHSTEP').outputs[0]

    def noise(self, vec, scale, detail=4.0, rough=0.55, distort=0.0):
        return self('ShaderNodeTexNoise', {'Vector': vec, 'Scale': scale, 'Detail': detail,
                                           'Roughness': rough, 'Distortion': distort}).outputs['Fac']

    def voro(self, vec, scale, feature='F1'):
        return self('ShaderNodeTexVoronoi', {'Vector': vec, 'Scale': scale}, feature=feature).outputs['Distance']

    def ramp(self, fac, stops):
        nd = self('ShaderNodeValToRGB', {'Fac': fac})
        el = nd.color_ramp.elements
        while len(el) < len(stops):
            el.new(0.5)
        for e, (pos, col) in zip(el, stops):
            e.position = pos
            e.color = col
        return nd.outputs['Color']

    def obj(self):
        return self('ShaderNodeTexCoord').outputs['Object']

    def uv(self):
        return self('ShaderNodeTexCoord').outputs['UV']

    def position(self):
        return self('ShaderNodeNewGeometry').outputs['Position']

    def island(self):
        return self('ShaderNodeNewGeometry').outputs['Random Per Island']

    def scale(self, vec, s, loc=(0, 0, 0)):
        return self('ShaderNodeMapping', {'Vector': vec, 'Scale': s, 'Location': loc}).outputs[0]

    def xyz(self, vec):
        return self('ShaderNodeSeparateXYZ', {'Vector': vec}).outputs

    def tex(self, img, vec=None, ext='REPEAT'):
        nd = self('ShaderNodeTexImage', {'Vector': vec}, image=img, extension=ext)
        return nd.outputs['Color']

    def bump(self, height, strength=1.0, distance=0.001, normal=None):
        return self('ShaderNodeBump', {'Height': height, 'Strength': strength, 'Distance': distance,
                                       'Normal': normal}).outputs['Normal']

    def value(self, v, label):
        nd = self('ShaderNodeValue', name=label, label=label)
        nd.outputs[0].default_value = v
        return nd.outputs[0]

    def pbsdf(self, base, rough=0.5, metal=0.0, normal=None, **extra):
        inp = {'Base Color': base, 'Roughness': rough, 'Metallic': metal, 'Normal': normal}
        for k, v in extra.items():
            inp[k.replace('_', ' ')] = v
        return self('ShaderNodeBsdfPrincipled', inp).outputs[0]

    def mixs(self, fac, a, b):
        return self('ShaderNodeMixShader', {0: fac, 1: a, 2: b}).outputs[0]

    def adds(self, a, b):
        return self('ShaderNodeAddShader', {0: a, 1: b}).outputs[0]

    def transparent(self, color=(1, 1, 1, 1)):
        return self('ShaderNodeBsdfTransparent', {'Color': color}).outputs[0]

    def translucent(self, color, normal=None):
        return self('ShaderNodeBsdfTranslucent', {'Color': color, 'Normal': normal}).outputs[0]

    def emission(self, color, strength=1.0):
        return self('ShaderNodeEmission', {'Color': color, 'Strength': strength}).outputs[0]

    def out(self, surface=None, volume=None):
        nd = self('ShaderNodeOutputMaterial')
        if surface is not None:
            self.nt.links.new(surface, nd.inputs['Surface'])
        if volume is not None:
            self.nt.links.new(volume, nd.inputs['Volume'])
        return self.mat


# --------------------------------------------------------------------------- metals & paint
def enamel(name, color, color2, chip=0.66, seed=0.0, chip_scale=34.0):
    n = N(name)
    o = n.scale(n.obj(), (1, 1, 1), (seed, seed * 1.7, seed * 0.6))
    big = n.noise(o, 11.0, 3.0)
    fine = n.noise(o, chip_scale, 9.0, 0.68, 0.6)
    field = n.add(fine, n.mul(n.sub(big, 0.5), 0.45))
    chips = n.rng(field, chip, chip + 0.006)
    primer = n.sub(n.rng(field, chip - 0.02, chip - 0.014), chips)
    paint = n.mix(n.rng(n.noise(o, 17.0, 5.0), 0.38, 0.66), color, color2)
    grime = n.rng(n.noise(o, 26.0, 8.0, 0.7), 0.48, 0.72)
    paint = n.mix(n.mul(grime, 0.55), paint, lin(70, 56, 34))
    streak = n.noise(n.scale(o, (90, 90, 9)), 1.0, 4.0, 0.6)
    paint = n.mix(n.mul(n.rng(streak, 0.55, 0.75), 0.4), paint, lin(105, 64, 32))
    scratch = n.noise(n.scale(o, (60, 700, 260)), 1.0, 2.0, 0.5)
    scratch = n.mul(n.rng(scratch, 0.66, 0.70), n.rng(n.noise(o, 30.0, 2.0), 0.5, 0.6))
    paint = n.mix(n.mul(scratch, 0.6), paint, lin(200, 205, 190))
    rust = n.ramp(n.noise(o, 140.0, 6.0, 0.7), [(0.32, lin(48, 27, 16)), (0.5, lin(122, 62, 27)),
                                                 (0.68, lin(166, 98, 44))])
    steel = n.rng(n.noise(o, 75.0, 4.0), 0.52, 0.62)
    bare = n.mix(steel, rust, lin(150, 140, 128))
    base = n.mix(primer, paint, lin(204, 188, 146))
    base = n.mix(chips, base, bare)
    rough = n.add(0.27, n.mul(grime, 0.35))
    rough = n.mixf(chips, rough, n.mixf(steel, 0.78, 0.34))
    metal = n.mul(chips, steel)
    height = n.add(n.mul(n.inv(n.rng(field, chip - 0.012, chip + 0.004)), 1.0),
                   n.mul(n.noise(o, 420.0, 2.0), 0.18))
    nrm = n.bump(height, 0.8, 0.0007)
    return n.out(n.pbsdf(base, rough, metal, nrm, Coat_Weight=n.mul(n.inv(chips), 0.25), Coat_Roughness=0.12))


def brass(name="brass", tarnish=0.5, color=lin(222, 172, 92)):
    n = N(name)
    o = n.obj()
    t = n.rng(n.noise(o, 42.0, 7.0, 0.68), 0.62 - tarnish * 0.2, 0.72)
    base = n.mix(t, color, lin(92, 68, 36))
    rough = n.add(n.mixf(t, 0.2, 0.5), n.mul(n.sub(n.noise(o, 180.0, 3.0), 0.5), 0.25))
    nrm = n.bump(n.noise(o, 380.0, 3.0), 0.35, 0.0004)
    return n.out(n.pbsdf(base, rough, 1.0, nrm))


def copper(name="copper"):
    n = N(name)
    o = n.obj()
    z = n.xyz(o)['Z']
    field = n.add(n.noise(o, 24.0, 8.0, 0.68, 0.4), n.mul(n.rng(z, -0.065, -0.03, 0.16, 0.0), 1.0))
    verd = n.rng(field, 0.60, 0.66)
    dark = n.rng(n.noise(o, 55.0, 5.0), 0.46, 0.66)
    cu = n.mix(dark, lin(215, 128, 86), lin(112, 62, 40))
    vg = n.mix(n.rng(n.noise(o, 160.0, 4.0), 0.4, 0.62), lin(72, 142, 118), lin(148, 188, 164))
    base = n.mix(verd, cu, vg)
    rough = n.mixf(verd, n.add(0.2, n.mul(dark, 0.3)), 0.82)
    nrm = n.bump(n.add(n.noise(o, 95.0, 3.0), n.mul(verd, 0.7)), 0.5, 0.0006)
    return n.out(n.pbsdf(base, rough, n.inv(verd), nrm))


def dark_metal(name="darkmetal", color=lin(56, 50, 44), metal=0.85):
    n = N(name)
    o = n.obj()
    f = n.rng(n.noise(o, 60.0, 6.0, 0.65), 0.46, 0.66)
    base = n.mix(f, color, lin(96, 58, 34))
    nrm = n.bump(n.noise(o, 260.0, 3.0), 0.5, 0.0005)
    return n.out(n.pbsdf(base, n.mixf(f, 0.38, 0.72), n.mixf(f, metal, 0.3), nrm))


def rust(name="rust"):
    n = N(name)
    o = n.obj()
    f = n.noise(o, 38.0, 9.0, 0.7)
    base = n.ramp(f, [(0.34, lin(38, 24, 17)), (0.5, lin(112, 58, 28)), (0.66, lin(168, 100, 46))])
    nrm = n.bump(n.noise(o, 220.0, 5.0), 0.8, 0.0008)
    return n.out(n.pbsdf(base, 0.75, n.rng(f, 0.3, 0.5, 0.7, 0.2), nrm))


def rubber(name="rubber"):
    n = N(name)
    o = n.obj()
    base = n.mix(n.rng(n.noise(o, 45.0, 6.0), 0.45, 0.7), lin(34, 30, 27), lin(96, 76, 54))
    return n.out(n.pbsdf(base, 0.7, 0.0, n.bump(n.noise(o, 300.0, 3.0), 0.6, 0.0005)))


# --------------------------------------------------------------------------- mineral & wood
def terracotta(name="terracotta", seed=0.0):
    n = N(name)
    o = n.scale(n.obj(), (1, 1, 1), (seed, seed * 0.37, 0))
    base = n.ramp(n.noise(o, 16.0, 7.0, 0.66), [(0.34, lin(132, 62, 38)), (0.5, lin(178, 90, 54)),
                                                (0.68, lin(196, 116, 74))])
    salt = n.mul(n.rng(n.noise(o, 27.0, 9.0, 0.72), 0.55, 0.68), 0.75)
    base = n.mix(salt, base, lin(212, 194, 170))
    z = n.xyz(n.obj())['Z']
    mossy = n.mul(n.rng(n.noise(o, 48.0, 8.0, 0.7), 0.47, 0.60), n.rng(z, 0.0, 0.045, 1.0, 0.0))
    moss = n.mix(n.noise(o, 300.0, 3.0), lin(48, 66, 22), lin(112, 130, 48))
    base = n.mix(mossy, base, moss)
    speck = n.rng(n.voro(o, 330.0), 0.12, 0.28)
    base = n.mix(n.mul(n.inv(speck), 0.5), base, lin(70, 42, 30))
    h = n.add(n.mul(n.noise(o, 220.0, 5.0), 0.8), n.add(n.mul(speck, 0.5), n.mul(mossy, 1.6)))
    return n.out(n.pbsdf(base, 0.86, 0.0, n.bump(h, 0.9, 0.0009)))


def soil(name="soil"):
    n = N(name)
    o = n.obj()
    crumbs = n.voro(o, 230.0)
    base = n.mix(n.rng(n.noise(o, 90.0, 6.0, 0.7), 0.4, 0.66), lin(62, 42, 27), lin(112, 82, 55))
    base = n.mix(n.rng(n.voro(o, 520.0), 0.0, 0.25, 1.0, 0.0), base, lin(178, 160, 128))
    x = n.xyz(o)
    cx = n.value(0.0, "wet_x")
    cy = n.value(0.0, "wet_y")
    rad = n.value(-0.02, "wet_radius")
    d = n.math('SQRT', n.add(n.math('POWER', n.sub(x['X'], cx), 2.0), n.math('POWER', n.sub(x['Y'], cy), 2.0)))
    d = n.add(d, n.mul(n.sub(n.noise(o, 70.0, 5.0, 0.65), 0.5), 0.045))
    wet = n.rng(n.sub(d, rad), -0.006, 0.006, 1.0, 0.0)
    base = n.mix(wet, base, n.mix(0.72, base, lin(14, 8, 5)))
    rough = n.mixf(wet, 0.95, n.rng(n.noise(o, 120.0, 3.0), 0.4, 0.65, 0.06, 0.5))
    h = n.add(n.mul(n.inv(crumbs), 0.9), n.noise(o, 420.0, 3.0))
    return n.out(n.pbsdf(base, rough, 0.0, n.bump(h, 1.0, 0.0022), Specular_IOR_Level=n.mixf(wet, 0.15, 0.6)))


def wood_sill(name="sillwood"):
    n = N(name)
    o = n.obj()
    grain = n.noise(n.scale(o, (4.0, 95.0, 95.0)), 1.0, 7.0, 0.68, 0.8)
    wood = n.ramp(grain, [(0.34, lin(52, 38, 27)), (0.47, lin(116, 92, 68)), (0.62, lin(156, 138, 112))])
    crack = n.rng(n.noise(n.scale(o, (7.0, 260.0, 260.0)), 1.0, 3.0), 0.62, 0.68)
    wood = n.mix(crack, wood, lin(30, 22, 16))
    field = n.add(n.noise(o, 7.5, 9.0, 0.7, 0.3), n.mul(n.sub(n.noise(n.scale(o, (15, 90, 90)), 1.0, 4.0), 0.5), 0.22))
    paint = n.rng(field, 0.490, 0.496)
    pcol = n.mix(n.rng(n.noise(o, 13.0, 6.0), 0.4, 0.66), lin(196, 190, 170), lin(160, 164, 144))
    hair = n.rng(n.voro(n.scale(o, (1.0, 1.6, 1.0)), 48.0, 'DISTANCE_TO_EDGE'), 0.0, 0.035, 1.0, 0.0)
    pcol = n.mix(n.mul(hair, n.rng(n.noise(o, 20.0, 2.0), 0.45, 0.6)), pcol, lin(92, 80, 62))
    base = n.mix(paint, wood, pcol)
    dirt = n.rng(n.noise(o, 19.0, 9.0, 0.72), 0.47, 0.70)
    base = n.mix(n.mul(dirt, 0.65), base, lin(66, 52, 34))
    y = n.xyz(o)['Y']
    mossy = n.mul(n.rng(n.add(n.noise(o, 31.0, 9.0, 0.74), n.rng(y, 0.02, 0.12, -0.08, 0.1)), 0.58, 0.66),
                  n.rng(n.noise(o, 7.0, 2.0), 0.4, 0.55))
    moss = n.mix(n.noise(o, 320.0, 3.0), lin(42, 58, 18), lin(108, 122, 40))
    base = n.mix(mossy, base, moss)
    rough = n.mixf(paint, 0.82, n.add(0.42, n.mul(dirt, 0.35)))
    rough = n.mixf(mossy, rough, 0.95)
    h = n.add(n.mul(paint, 1.0), n.add(n.mul(grain, 0.5), n.add(n.mul(mossy, 2.2), n.mul(crack, -0.8))))
    h = n.add(h, n.mul(hair, -0.3))
    return n.out(n.pbsdf(base, rough, 0.0, n.bump(h, 0.75, 0.0012)))


def brick(name="brick"):
    n = N(name)
    o = n.obj()
    base = n.ramp(n.island(), [(0.0, lin(132, 62, 46)), (0.35, lin(160, 82, 54)), (0.65, lin(116, 66, 52)),
                               (1.0, lin(172, 104, 70))])
    base = n.mix(n.rng(n.noise(o, 22.0, 9.0, 0.72), 0.48, 0.68), base, lin(78, 52, 42))
    base = n.mix(n.mul(n.rng(n.noise(o, 13.0, 9.0, 0.75), 0.55, 0.68), 0.85), base, lin(188, 176, 154))
    mossy = n.rng(n.noise(o, 9.0, 10.0, 0.76), 0.55, 0.63)
    moss = n.mix(n.noise(o, 180.0, 3.0), lin(36, 52, 18), lin(98, 114, 36))
    base = n.mix(mossy, base, moss)
    h = n.add(n.noise(o, 90.0, 7.0, 0.7), n.mul(mossy, 0.8))
    return n.out(n.pbsdf(base, 0.9, 0.0, n.bump(h, 1.0, 0.004)))


def mortar(name="mortar"):
    n = N(name)
    o = n.obj()
    base = n.mix(n.noise(o, 25.0, 8.0, 0.7), lin(108, 100, 86), lin(160, 150, 130))
    return n.out(n.pbsdf(base, 0.95, 0.0, n.bump(n.noise(o, 130.0, 5.0), 1.0, 0.004)))


def frame_paint(name="framepaint"):
    n = N(name)
    o = n.position()
    field = n.add(n.noise(o, 17.0, 10.0, 0.72, 0.4), n.mul(n.sub(n.noise(o, 4.0, 3.0), 0.5), 0.4))
    peel = n.rng(field, 0.535, 0.542)
    paint = n.mix(n.rng(n.noise(o, 11.0, 7.0), 0.4, 0.65), lin(188, 190, 174), lin(132, 146, 130))
    paint = n.mix(n.mul(n.rng(n.noise(n.scale(o, (60, 60, 5)), 1.0, 5.0), 0.52, 0.72), 0.7), paint, lin(112, 78, 48))
    rc = n.ramp(n.noise(o, 90.0, 8.0, 0.7), [(0.35, lin(38, 25, 18)), (0.5, lin(106, 56, 29)),
                                             (0.68, lin(152, 92, 46))])
    base = n.mix(peel, paint, rc)
    h = n.add(n.inv(peel), n.mul(n.noise(o, 250.0, 4.0), 0.5))
    return n.out(n.pbsdf(base, n.mixf(peel, 0.45, 0.8), n.mul(peel, 0.3), n.bump(h, 0.8, 0.0012)))


def stone(name="pebble"):
    n = N(name)
    o = n.obj()
    base = n.ramp(n.island(), [(0.0, lin(88, 80, 70)), (0.5, lin(142, 126, 104)), (1.0, lin(178, 168, 150))])
    base = n.mix(n.rng(n.noise(o, 120.0, 6.0), 0.45, 0.65), base, lin(70, 62, 50))
    return n.out(n.pbsdf(base, 0.8, 0.0, n.bump(n.noise(o, 240.0, 4.0), 0.8, 0.001)))


# --------------------------------------------------------------------------- glass & water
def glass_pane(name, grime_img):
    """Thin architectural glass: transparent to light, fresnel reflections, back-lit grime."""
    n = N(name)
    g = n.tex(grime_img, n.uv())
    sep = n('ShaderNodeSeparateColor', {0: g}).outputs
    dirt, drops = sep[0], sep[1]
    fres = n('ShaderNodeFresnel', {'IOR': 1.45}).outputs[0]
    nrm = n.bump(n.add(n.mul(drops, 1.0), n.noise(n.position(), 7.0, 2.0)), 0.25, 0.004)
    gloss = n('ShaderNodeBsdfGlossy', {'Color': (1, 1, 1, 1), 'Roughness': 0.015, 'Normal': nrm}).outputs[0]
    clear = n.mixs(fres, n.transparent(lin(236, 243, 236)), gloss)
    dcol = n.mix(n.noise(n.position(), 23.0, 5.0), lin(150, 138, 104), lin(112, 118, 92))
    dshade = n.mixs(0.55, n('ShaderNodeBsdfDiffuse', {'Color': dcol}).outputs[0],
                    n.translucent(n.mix(0.35, dcol, lin(166, 140, 104))))
    surf = n.mixs(n.math('MINIMUM', n.math('POWER', dirt, 1.6), 0.76), clear, dshade)
    spark = n('ShaderNodeBsdfGlossy', {'Color': (1, 1, 1, 1), 'Roughness': 0.12, 'Normal': nrm}).outputs[0]
    surf = n.mixs(n.mul(drops, 0.45), surf, spark)
    return n.out(surf)


def glass_edge(name="glassedge"):
    n = N(name)
    g = n('ShaderNodeBsdfGlass', {'Color': lin(186, 224, 206), 'Roughness': 0.08, 'IOR': 1.5}).outputs[0]
    lp = n('ShaderNodeLightPath').outputs
    return n.out(n.mixs(lp['Is Shadow Ray'], g, n.transparent(lin(200, 230, 215))))


def vessel_glass(name, color, rough=0.04, dirt_amt=0.5):
    n = N(name)
    o = n.obj()
    dirt = n.mul(n.rng(n.noise(o, 30.0, 9.0, 0.72), 0.50, 0.70), dirt_amt)
    z = n.xyz(o)['Z']
    dirt = n.math('ADD', dirt, n.rng(z, 0.0, 0.035, dirt_amt * 0.6, 0.0), clamp=True)
    base = n.mix(dirt, color, lin(150, 134, 100))
    surf = n.pbsdf(base, n.mixf(dirt, rough, 0.7), 0.0, n.bump(n.noise(o, 25.0, 2.0), 0.15, 0.003),
                   Transmission_Weight=n.mixf(dirt, 1.0, 0.25), IOR=1.48)
    lp = n('ShaderNodeLightPath').outputs
    return n.out(n.mixs(lp['Is Shadow Ray'], surf, n.transparent((color[0], color[1], color[2], 1))))


def water(name="water"):
    n = N(name)
    g = n('ShaderNodeBsdfGlass', {'Color': (0.97, 0.99, 1.0, 1), 'Roughness': 0.03, 'IOR': 1.333}).outputs[0]
    # Forward-scatter glint: thin threads of water catch the low sun far more than a smooth tube would.
    glint = n.emission(lin(255, 222, 176), 0.22)
    surf = n.adds(g, glint)
    lp = n('ShaderNodeLightPath').outputs
    return n.out(n.mixs(lp['Is Shadow Ray'], surf, n.transparent((0.9, 0.93, 0.95, 1))))


def lens_glass(name="lens"):
    n = N(name)
    fres = n('ShaderNodeFresnel', {'IOR': 1.5}).outputs[0]
    gloss = n('ShaderNodeBsdfGlossy', {'Color': (1, 1, 1, 1), 'Roughness': 0.01}).outputs[0]
    return n.out(n.mixs(fres, n.transparent((0.96, 0.98, 1.0, 1)), gloss))


def iris(name="iris"):
    """Glowing amber eye; object is centred on the eye axis (local X)."""
    n = N(name)
    o = n.obj()
    s = n.xyz(o)
    r = n.math('SQRT', n.add(n.math('POWER', s['Y'], 2.0), n.math('POWER', s['Z'], 2.0)))
    ang = n.math('ARCTAN2', s['Z'], s['Y'])
    spokes = n.rng(n.math('SINE', n.mul(ang, 34.0)), -1.0, 1.0, 0.8, 1.15)
    col = n.ramp(n.mul(r, 1.0 / 0.022), [(0.0, lin(255, 236, 190)), (0.16, lin(255, 214, 120)),
                                          (0.30, lin(120, 52, 8)), (0.44, lin(255, 160, 40))])
    col2 = n.ramp(n.mul(r, 1.0 / 0.022), [(0.0, (1, 1, 1, 1)), (0.62, (1, 1, 1, 1)), (0.78, (0.12, 0.12, 0.12, 1)),
                                          (0.86, (0.8, 0.8, 0.8, 1)), (0.98, (0.03, 0.03, 0.03, 1))])
    col = n.mix(1.0, col, col2, 'MULTIPLY')
    strength = n.value(2.6, "eye_strength")
    em = n.emission(col, n.mul(strength, spokes))
    return n.out(em)


# --------------------------------------------------------------------------- plants & misc
def leaf(name, color_img, height_img, trans=0.45, tint=(1.5, 1.7, 0.55, 1.0), rough=0.42):
    n = N(name)
    uv = n.uv()
    col = n.tex(color_img, uv, 'EXTEND')
    h = n.tex(height_img, uv, 'EXTEND')
    var = n.noise(n.obj(), 60.0, 4.0)
    col = n.mix(n.mul(n.rng(var, 0.45, 0.7), 0.35), col, lin(128, 140, 40), 'MIX')
    nrm = n.bump(h, 0.7, 0.0016)
    p = n.pbsdf(col, rough, 0.0, nrm, Specular_IOR_Level=0.4)
    tc = n.mix(1.0, col, tint, 'MULTIPLY')
    return n.out(n.mixs(trans, p, n.translucent(tc, nrm)))


def petal(name="petal"):
    n = N(name)
    uv = n.uv()
    s = n.xyz(uv)
    col = n.ramp(s['Y'], [(0.0, lin(255, 206, 84)), (0.24, lin(248, 128, 74)), (0.62, lin(240, 92, 96)),
                          (1.0, lin(255, 158, 140))])
    veins = n.noise(n.scale(uv, (28.0, 1.5, 1.0)), 1.0, 3.0)
    col = n.mix(n.mul(n.rng(veins, 0.5, 0.65), 0.35), col, lin(196, 48, 74))
    nrm = n.bump(veins, 0.5, 0.0006)
    p = n.pbsdf(col, 0.5, 0.0, nrm, Sheen_Weight=0.4)
    return n.out(n.mixs(0.45, p, n.translucent(col, nrm)))


def flat(name, color, rough=0.6, metal=0.0, noise_scale=80.0, color2=None, bump=0.5, trans=0.0):
    """Simple two-tone mottled material."""
    n = N(name)
    o = n.obj()
    f = n.rng(n.noise(o, noise_scale, 6.0, 0.65), 0.38, 0.66)
    base = n.mix(f, color, color2 or (color[0] * 0.55, color[1] * 0.55, color[2] * 0.55, 1))
    nrm = n.bump(n.noise(o, noise_scale * 4, 3.0), bump, 0.0007)
    surf = n.pbsdf(base, rough, metal, nrm)
    if trans:
        surf = n.mixs(trans, surf, n.translucent(base))
    return n.out(surf)


def foliage(name, c1, c2, haze=True, trans=0.5):
    """Outdoor leaves: two-sided, translucent, fading into dawn mist with distance."""
    n = N(name)
    rnd = n('ShaderNodeObjectInfo').outputs['Random']
    col = n.ramp(n.math('FRACT', n.add(rnd, n.island())), [(0.0, c1), (1.0, c2)])
    surf = n.mixs(trans, n('ShaderNodeBsdfDiffuse', {'Color': col}).outputs[0],
                  n.translucent(n.mix(0.35, col, lin(160, 172, 64))))
    if haze:
        surf = _haze(n, surf)
    return n.out(surf)


def _haze(n, surf):
    s = n.xyz(n.position())
    f = n.math('MAXIMUM', n.rng(s['Y'], 1.5, 12.0, 0.0, 0.36), n.rng(s['Y'], 9.0, 36.0, 0.0, 0.90))
    hz = n.mix(n.rng(s['Z'], -0.6, 2.2), lin(212, 156, 136), lin(140, 148, 182))
    hz = n.mix(n.rng(s['X'], -1.0, 6.0), hz, lin(255, 196, 128))
    return n.mixs(f, surf, n.emission(hz, 0.70))


def bark(name="bark"):
    n = N(name)
    o = n.position()
    base = n.mix(n.noise(n.scale(o, (30, 30, 4)), 1.0, 6.0), lin(30, 24, 20), lin(86, 66, 48))
    return n.out(_haze(n, n.pbsdf(base, 0.95)))


def outdoor_ground(name="ground"):
    n = N(name)
    o = n.position()
    base = n.mix(n.rng(n.noise(o, 3.0, 10.0, 0.75), 0.4, 0.65), lin(38, 44, 20), lin(104, 92, 46))
    surf = n.pbsdf(base, 0.95, 0.0, n.bump(n.noise(o, 25.0, 4.0), 1.0, 0.03))
    return n.out(_haze(n, surf))


def cobweb(name="web"):
    n = N(name)
    surf = n.adds(n.translucent((0.9, 0.88, 0.82, 1)), n.emission(lin(255, 232, 200), 0.10))
    return n.out(n.mixs(0.42, n.transparent(), surf))


def dust(name="dustmote"):
    n = N(name)
    col = (0.95, 0.82, 0.62, 1)
    surf = n.mixs(0.75, n('ShaderNodeBsdfDiffuse', {'Color': col}).outputs[0], n.translucent(col))
    # A faint self-glow keeps motes readable against the dark wall.
    return n.out(n.adds(surf, n.emission(lin(255, 214, 160), 0.05)))


def air(name="air", density=0.16):
    n = N(name)
    vol = n('ShaderNodeVolumeScatter', {'Color': (1.0, 0.90, 0.78, 1), 'Density': density,
                                        'Anisotropy': 0.62}).outputs[0]
    return n.out(volume=vol)
