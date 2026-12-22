"""Sunrise sky, lights, the push-in camera, compositing and render settings."""
import math
import random
import bpy
from mathutils import Vector

import materials as mt
from util import (MeshBuilder, add_object, V, Track, smooth, smoother, lerp, clamp, SUN_DIR, FPS, NFRAMES, POT_CENTER, ROBOT_END)


def world():
    w = bpy.data.worlds.new("sunrise")
    bpy.context.scene.world = w
    w.use_nodes = True
    n = mt.N.__new__(mt.N)
    n.mat, n.nt = None, w.node_tree
    n.nt.nodes.clear()
    d = n('ShaderNodeTexCoord').outputs['Generated']
    z = n.xyz(d)['Z']
    sky = n.ramp(n.rng(z, -0.10, 0.60), [
        (0.0, mt.lin(92, 74, 66)), (0.14, mt.lin(246, 158, 100)), (0.20, mt.lin(255, 190, 122)),
        (0.28, mt.lin(236, 152, 136)), (0.39, mt.lin(164, 138, 174)), (0.56, mt.lin(102, 126, 178)),
        (1.0, mt.lin(62, 92, 152))])
    dot = n('ShaderNodeVectorMath', {0: d, 1: tuple(SUN_DIR)}, operation='DOT_PRODUCT').outputs['Value']
    dot = n.math('MAXIMUM', dot, 0.0)
    clouds = n.noise(n.scale(d, (2.2, 2.2, 11.0)), 1.0, 8.0, 0.66, 0.5)
    cmask = n.mul(n.rng(clouds, 0.50, 0.68), n.mul(n.rng(z, 0.02, 0.09), n.rng(z, 0.28, 0.5, 1.0, 0.0)))
    ccol = n.mix(n.math('POWER', dot, 5.0), mt.lin(196, 132, 146), mt.lin(255, 176, 100))
    sky = n.mix(cmask, sky, ccol)

    def glow(power, amp, color):
        return n.mix(n.math('POWER', dot, power), (0, 0, 0, 1), (color[0] * amp, color[1] * amp, color[2] * amp, 1))

    sky = n.mix(1.0, sky, glow(7.0, 0.55, mt.lin(255, 170, 90)), 'ADD')
    sky = n.mix(1.0, sky, glow(60.0, 1.8, mt.lin(255, 196, 112)), 'ADD')
    sky = n.mix(1.0, sky, glow(900.0, 9.0, mt.lin(255, 226, 170)), 'ADD')
    cam = n('ShaderNodeLightPath').outputs['Is Camera Ray']
    strength = n.mixf(cam, 0.34, 0.92)
    bg = n('ShaderNodeBackground', {'Color': sky, 'Strength': strength}).outputs[0]
    out = n('ShaderNodeOutputWorld')
    n.nt.links.new(bg, out.inputs['Surface'])


def gobo():
    """Unseen canopy outside that splits the low sun into separate shafts (a film-set 'cookie')."""
    R = random.Random(8)
    u = SUN_DIR.orthogonal().normalized()
    w = SUN_DIR.cross(u).normalized()
    if abs(w.z) < abs(u.z):
        u, w = w, u
    centre = V(0.0, 0.0, 0.2) + SUN_DIR * 1.7
    keep = [(V(-0.135, 0.02, 0.19), 0.135), (V(0.10, -0.06, 0.12), 0.10)]
    verts, faces = [], []
    placed = 0
    while placed < 950:
        q = centre + u * R.uniform(-1.5, 1.5) + w * R.uniform(-0.9, 1.0)
        r = R.uniform(0.016, 0.05)
        clear = False
        for c, rad in keep:
            d = q - c
            if (d - SUN_DIR * d.dot(SUN_DIR)).length < rad + r and R.random() < 0.94:
                clear = True
        if clear or q.y < 0.3:
            continue
        a0 = R.uniform(0, 6.28)
        base = len(verts)
        for k in range(7):
            a = a0 + k / 7 * 6.28318
            rr = r * (1.0 if k else 1.9)
            verts.append(q + u * math.cos(a) * rr + w * math.sin(a) * rr * 0.6)
        faces.append([base + k for k in range(7)])
        placed += 1
    b = MeshBuilder()
    b.add((verts, faces), mt.flat("cookie", (0.02, 0.03, 0.01, 1), 0.9), smooth_shade=False)
    ob = b.obj("sun_cookie", "Lights", sharp=None)
    ob.visible_camera = False
    ob.visible_diffuse = False
    ob.visible_glossy = False
    ob.visible_transmission = False
    ob.visible_volume_scatter = False
    ob.hide_viewport = True


def lights():
    sun = bpy.data.lights.new("sun", 'SUN')
    sun.energy = 12.0
    sun.color = (1.0, 0.63, 0.36)
    sun.angle = math.radians(0.7)
    so = add_object("sunrise_sun", sun, "Lights")
    so.rotation_euler = SUN_DIR.to_track_quat('Z', 'Y').to_euler()

    # Big soft sources mirror as white rectangles in the panes, so the glass ignores them.
    no_panes = bpy.data.collections.new("fill_receivers")
    for ob_ in bpy.data.objects:
        if ob_.name.startswith("pane_"):
            no_panes.objects.link(ob_)
    for item in no_panes.collection_objects:
        item.light_linking.link_state = 'EXCLUDE'

    def area(name, loc, aim, color, energy, size):
        li = bpy.data.lights.new(name, 'AREA')
        li.color, li.energy, li.size = color, energy, size
        ob = add_object(name, li, "Lights")
        ob.location = loc
        ob.rotation_euler = (Vector(loc) - Vector(aim)).to_track_quat('Z', 'Y').to_euler()
        ob.visible_camera = False
        ob.visible_volume_scatter = False  # fills must not flatten the shafts
        ob.light_linking.receiver_collection = no_panes
        return ob

    # Skylight falling through the rest of the greenhouse roof behind the camera.
    area("sky_fill", (-0.9, -1.35, 1.15), (0.0, 0.0, 0.1), (0.42, 0.62, 1.0), 4.6, 1.3)
    # Warm bounce off the sunlit floor and staging.
    area("bounce", (0.75, -0.72, -0.02), (-0.05, 0.0, 0.18), (1.0, 0.60, 0.33), 0.8, 0.5)
    # Low soft key so the robot's face reads against the bright window.
    area("face_key", (0.55, -0.55, 0.55), (-0.12, 0.02, 0.22), (1.0, 0.80, 0.62), 0.95, 0.35)
    area("rim_left", (-0.62, 0.06, 0.46), (-0.13, 0.02, 0.2), (0.45, 0.70, 1.0), 1.1, 0.22)


CAM_U = Track([(1, 0.0), (240, 1.0)])


def camera():
    sc = bpy.context.scene
    cam = bpy.data.cameras.new("camera")
    cam.lens = 50.0
    cam.sensor_width = 36.0
    cam.clip_start = 0.02
    cam.dof.use_dof = True
    cam.dof.aperture_blades = 7
    ob = add_object("camera", cam, "Camera")
    sc.camera = ob
    p0, p1 = V(0.30, -2.38, 0.55), V(0.105, -1.085, 0.300)
    t0, t1 = V(-0.035, 0.0, 0.292), V(-0.008, -0.02, 0.172)
    for f in range(1, NFRAMES + 1):
        x = (f - 1) / (NFRAMES - 1)
        # Gentle ease at both ends, nearly constant creep between.
        u = lerp(x, smoother(x), 0.55)
        pos = p0.lerp(p1, u)
        tgt = t0.lerp(t1, smooth(x) * 0.35 + u * 0.65)
        ob.location = pos
        ob.rotation_euler = (pos - tgt).to_track_quat('Z', 'Y').to_euler()
        ob.keyframe_insert('location', frame=f)
        ob.keyframe_insert('rotation_euler', frame=f)
        focus = V(lerp(-0.11, -0.01, smooth((f - 60) / 110.0)), lerp(-0.01, -0.035, smooth((f - 100) / 90.0)), 0.20)
        cam.dof.focus_distance = (focus - pos).length
        cam.dof.keyframe_insert('focus_distance', frame=f)
        cam.dof.aperture_fstop = lerp(1.6, 2.8, u)
        cam.dof.keyframe_insert('aperture_fstop', frame=f)


def compositor():
    sc = bpy.context.scene
    g = bpy.data.node_groups.new("grade", 'CompositorNodeTree')
    sc.compositing_node_group = g
    g.interface.new_socket("Image", in_out='OUTPUT', socket_type='NodeSocketColor')
    N, L = g.nodes.new, g.links.new
    rl = N('CompositorNodeRLayers')

    def glare(src, kind, threshold, strength, size):
        gl = N('CompositorNodeGlare')
        gl.inputs['Type'].default_value = kind
        gl.inputs['Quality'].default_value = 'High'
        gl.inputs['Threshold'].default_value = threshold
        gl.inputs['Strength'].default_value = strength
        gl.inputs['Size'].default_value = size
        L(src, gl.inputs['Image'])
        return gl.outputs['Image']

    img = glare(rl.outputs['Image'], 'Bloom', 1.05, 0.30, 0.62)
    lens = N('CompositorNodeLensdist')
    lens.inputs['Dispersion'].default_value = 0.006
    L(img, lens.inputs['Image'])
    img = lens.outputs['Image']
    # Vignette.
    mask = N('CompositorNodeEllipseMask')
    mask.inputs['Size'].default_value = (0.92, 0.56)
    blur = N('CompositorNodeBlur')
    blur.inputs['Size'].default_value = (320.0, 320.0)
    L(mask.outputs[0], blur.inputs['Image'])

    def mix(fac, a, b, blend):
        m = N('ShaderNodeMix')
        m.data_type = 'RGBA'
        m.blend_type = blend
        for sock, v in (('Factor_Float', fac), ('A_Color', a), ('B_Color', b)):
            s = next(i for i in m.inputs if i.identifier == sock)
            if isinstance(v, bpy.types.NodeSocket):
                L(v, s)
            else:
                s.default_value = v
        return next(o for o in m.outputs if o.identifier == 'Result_Color')

    dark = mix(1.0, img, (0.62, 0.60, 0.66, 1.0), 'MULTIPLY')
    img = mix(blur.outputs[0], dark, img, 'MIX')
    bal = N('CompositorNodeColorBalance')
    bal.inputs['Type'].default_value = 'Lift/Gamma/Gain'
    for sock in bal.inputs:
        if sock.type == 'RGBA' and sock.identifier != 'Image':
            if 'Lift' in sock.identifier:
                sock.default_value = (0.975, 0.992, 1.022, 1.0)
            elif 'Gamma' in sock.identifier:
                sock.default_value = (0.945, 0.945, 0.950, 1.0)
            elif 'Gain' in sock.identifier:
                sock.default_value = (1.075, 1.045, 1.015, 1.0)
    L(img, bal.inputs['Image'])
    img = bal.outputs['Image']
    out = N('NodeGroupOutput')
    L(img, out.inputs[0])


def render_settings():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    sc.render.resolution_percentage = 100
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 1, NFRAMES
    sc.render.use_persistent_data = True
    sc.render.use_motion_blur = True
    sc.render.motion_blur_shutter = 0.45
    c = sc.cycles
    c.device = 'GPU'
    c.samples = 18
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.042
    c.adaptive_min_samples = 8
    c.use_volume_guiding = False
    c.use_denoising = True
    c.denoiser = 'OPENIMAGEDENOISE'
    c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.denoising_prefilter = 'FAST'
    c.denoising_quality = 'BALANCED'
    c.denoising_use_gpu = True
    c.use_light_tree = False
    c.max_bounces = 5
    c.diffuse_bounces = 2
    c.glossy_bounces = 3
    c.transmission_bounces = 8
    c.transparent_max_bounces = 16
    sc.render.compositor_device = 'GPU'
    c.volume_bounces = 0
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.sample_clamp_indirect = 5.0
    c.blur_glossy = 0.6
    c.seed = 3
    c.use_animated_seed = True
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.view_settings.exposure = 0.12
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.image_settings.color_depth = '8'
    sc.render.image_settings.compression = 20
    sc.render.dither_intensity = 1.0


def setup():
    world()
    gobo()
    lights()
    camera()
    render_settings()
    compositor()
