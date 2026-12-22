"""Choreography. update(f) puts the whole world into its state for frame f (no hidden history)."""
import math, random
import bpy
from mathutils import Vector, Matrix, Euler
from lib import *
from models import *
from anim import *
import timeline as T

SETX = {'street': 0.0, 'dog': 60.0, 'cat': 120.0, 'home': 180.0}
rad = math.radians
FLAME = [('#ffd84a', 2.6), ('#ff8a10', 2.2), ('#f0400a', 1.8)]
SKY = [(0.0, '#8566b8', '#232c6e'), (0.09, '#5a4f9e', '#1c245c'), (0.22, '#2b3272', '#151d4e'),
       (0.45, '#151b48', '#0e1440'), (1.0, '#0a0e2a', '#070a24')]


class Show:
    def __init__(self):
        self.sets = {n: new_coll(n) for n in SETX}
        self.bg = new_coll('backdrop')
        self.act = new_coll('actors')
        self.fx = new_coll('fx')
        street_set(self.sets['street'])
        self.h_dog = dog_set(self.sets['dog'], SETX['dog'])
        self.h_cat = cat_set(self.sets['cat'], SETX['cat'])
        self.h_home = home_set(self.sets['home'], SETX['home'])
        self.bg_root, self.moon = backdrop(self.bg)
        self.robot = Robot(self.act)
        self.parcel = Parcel(self.act)
        self.dog = Dog(self.act)
        self.cat = Cat(self.act)
        self.kid = Kid(self.act)
        self._make_fx()
        self._make_lights()
        self._make_camera()
        self._make_world()

    # ------------------------------------------------------------ setup
    def _pool(self, n, size, mats, bev=None):
        out = []
        for i in range(n):
            out.append(box(self.fx, size, (0, 0, -20), mats[i % len(mats)], bev=bev, seg=1))
        return out

    def _make_fx(self):
        C = self.fx
        conf = [mat(c, 0.35, emit=0.55) for c in ('#ff4d6d', '#ffd23f', '#3ee6ff', '#7dff6b', '#c77dff', '#ff9f1c')]
        self.confetti = self._pool(220, (0.11, 0.025, 0.16), conf, 0.004)
        water = [mat('#8fd0ff', 0.05, coat=1.0, emit=0.35, name='drop'), mat('#4f9df0', 0.05, coat=1.0, emit=0.25, name='drop2')]
        self.water = self._pool(90, (0.19, 0.19, 0.19), water, 0.05)
        self.dust = self._pool(46, (0.26, 0.26, 0.26), [mat('#d9dcf2', 0.9, coat=0), mat('#b9bedd', 0.9, coat=0)], 0.06)
        flame = [mat(c, 0.5, emit=e) for c, e in FLAME]
        self.flame = self._pool(110, (0.26, 0.26, 0.26), flame, 0.05)
        self.smoke = self._pool(90, (0.34, 0.34, 0.34), [mat('#9aa0c8', 0.95, coat=0), mat('#c4c8e4', 0.95, coat=0)], 0.08)
        self.stars = []
        sm = mat('#ffe14a', 0.3, emit=4)
        for i in range(4):
            e = empty(C)
            box(C, (0.34, 0.07, 0.1), (0, 0, 0), sm, parent=e, bev=0.02)
            box(C, (0.1, 0.07, 0.34), (0, 0, 0), sm, parent=e, bev=0.02)
            box(C, (0.19, 0.075, 0.19), (0, 0, 0), sm, parent=e, rot=(0, 45, 0), bev=0.02)
            self.stars.append(e)
        tw = mat('#ffffff', 0.3, emit=14, name='twinkle')
        self.twinkle = empty(C)
        for size in [(1.5, 0.05, 0.07), (0.07, 0.05, 1.5)]:
            box(C, size, (0, 0, 0), tw, parent=self.twinkle, bev=0.02)
        box(C, (0.3, 0.06, 0.3), (0, 0, 0), tw, parent=self.twinkle, rot=(0, 45, 0), bev=0.04)
        eye = mat('#ffd21f', 0.4, emit=9, name='darkeye')
        self.dark_eyes = empty(C)
        for sx in (-1, 1):
            box(C, (0.27, 0.05, 0.2), (sx * 0.3, 0, 0), eye, parent=self.dark_eyes, bev=0.05)
            box(C, (0.07, 0.02, 0.17), (sx * 0.3, -0.035, 0), mat('#000000', 1, coat=0), parent=self.dark_eyes, bev=0.01)
        self.rod = cyl(C, 0.045, 1.0, (0, 0, -20), mat('#c9cfe8', 0.25, metal=0.8), verts=10, bev=0)
        self.rod_mid = cyl(C, 0.065, 1.0, (0, 0, -20), mat('#2c3150', 0.45), verts=10, bev=0)
        self.rod_tip = box(C, (0.19, 0.19, 0.19), (0, 0, -20), mat('#ff7f2e', 0.32), bev=0.06)

    def _make_lights(self):
        C = self.act
        def sun(rot, col, e, angle):
            l = bpy.data.lights.new('sun', 'SUN')
            l.energy, l.color, l.angle = e, srgb(col), rad(angle)
            o = bpy.data.objects.new('sun', l)
            C.objects.link(o)
            o.rotation_euler = [rad(a) for a in rot]
            return o
        self.sun_key = sun((52, 0, -32), '#b9c4ff', 1.25, 12)
        self.sun_rim = sun((-48, 0, 38), '#7f9cff', 1.7, 6)
        self.key = area_light(C, (3, -7, 6.5), (0, 0, 1.5), '#ffe4c8', 300, 4.0)
        self.fill = area_light(C, (-6, -5, 2.5), (0, 0, 1.5), '#8fa6ff', 90, 5.0)
        self.flame_light = point_light(C, (0, 0, -20), '#ff9a3a', 0.0, radius=0.4)

    def _make_camera(self):
        sc = bpy.context.scene
        cam = bpy.data.cameras.new('cam')
        cam.sensor_fit = 'AUTO'
        cam.dof.use_dof = True
        self.cam_data = cam
        self.camera = bpy.data.objects.new('cam', cam)
        sc.collection.objects.link(self.camera)
        sc.camera = self.camera

    def _make_world(self):
        w = bpy.data.worlds.new('night')
        bpy.context.scene.world = w
        w.use_nodes = True
        nt = w.node_tree
        nt.nodes.clear()
        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        bg = nt.nodes.new('ShaderNodeBackground')
        outp = nt.nodes.new('ShaderNodeOutputWorld')
        nt.links.new(tc.outputs['Generated'], sep.inputs[0])
        nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
        nt.links.new(bg.outputs['Background'], outp.inputs['Surface'])
        cr = ramp.color_ramp
        cr.elements[0].position = SKY[0][0]
        cr.elements[1].position = SKY[-1][0]
        for pos, _, _ in SKY[1:-1]:
            cr.elements.new(pos)
        self.ramp = cr
        self.sky(0.0)
        bg.inputs['Strength'].default_value = 1.0

    def sky(self, high):
        for el, (_, low_c, high_c) in zip(self.ramp.elements, SKY):
            el.color = (*lerp(srgb(low_c), srgb(high_c), clamp(high)), 1)

    # ------------------------------------------------------------ helpers
    def cam(self, pos, target, lens=50.0, fstop=0.7, shake_xz=(0, 0), roll=0.0, focus=None):
        ox = self.ox
        p = Vector((pos[0] + ox + shake_xz[0], pos[1], pos[2] + shake_xz[1]))
        t = Vector((target[0] + ox + shake_xz[0] * 0.6, target[1], target[2] + shake_xz[1] * 0.6))
        self.camera.location = p
        q = (t - p).to_track_quat('-Z', 'Y')
        e = (q.to_matrix() @ Matrix.Rotation(rad(roll), 3, 'Z')).to_euler()
        self.camera.rotation_euler = e
        self.cam_data.lens = lens
        fp = Vector((focus[0] + ox, focus[1], focus[2])) if focus else t
        self.cam_data.dof.focus_distance = (fp - p).length
        self.cam_data.dof.aperture_fstop = fstop

    def w(self, x, y, z):
        return Vector((x + self.ox, y, z))

    def rpose(self, pos, **kw):
        """Pose the robot using set-local coordinates; remembers the transform for attachments."""
        p = (pos[0] + self.ox, pos[1], pos[2])
        self.robot.pose(pos=p, **kw)
        self.rM = (Matrix.Translation(p) @ Matrix.Rotation(rad(kw.get('turn', 0)), 4, 'Z')
                   @ Matrix.Rotation(rad(kw.get('roll', 0)), 4, 'Y') @ Matrix.Rotation(rad(kw.get('lean', 0)), 4, 'X'))
        self.rturn = kw.get('turn', 0)
        self.rlift = kw.get('lift', 0)

    def rpoint(self, x, y, z):
        return self.rM @ Vector((x, y, z))

    def held(self, dz=0.0, dy=0.0):
        return self.rpoint(0, -0.76 + dy, 1.08 + dz)

    def head_world(self, dz=0.0):
        return self.rpoint(0, 0, 1.93 + self.rlift + dz)

    def part(self, o, pos, s=1.0, rot=None):
        o.hide_render = o.hide_viewport = False
        o.location = pos
        o.scale = (s, s, s)
        if rot:
            o.rotation_euler = rot

    def flames(self, f, start, stop, traj, spread=1.0):
        """traj(t) -> list of nozzle world positions at frame t."""
        n = 0
        for j in range(len(self.flame)):
            ti = f - j * 0.11
            if ti < start or ti > stop:
                continue
            age = f - ti
            rng = random.Random(int(ti * 97) * 7 + j % 2)
            noz = traj(ti)
            p = noz[j % len(noz)]
            jit = Vector((rng.uniform(-.09, .09), rng.uniform(-.09, .09), 0)) * (1 + age * .4) * spread
            pos = p + jit + Vector((0, 0, -0.17 * age - 0.1))
            s = max(0.05, 1.25 - age / 9.0) * rng.uniform(.7, 1.15)
            o = self.flame[j]
            o.hide_render = o.hide_viewport = False
            o.location, o.scale = pos, (s, s, s)
            o.rotation_euler = (rng.uniform(0, 3), rng.uniform(0, 3), age * .3)
            c, e = FLAME[min(2, int(age / 2.4))]
            setmat(o, mat(c, 0.5, emit=e))
            n += 1

    def puffs(self, pool, f, at, origin, n, speed, rise, life, size=1.0, seed=1, ring=True):
        t = f - at
        rng = random.Random(seed)
        for i in range(n):
            a = i / n * 2 * math.pi + rng.uniform(-.2, .2)
            v = speed * rng.uniform(.5, 1.2)
            d = rng.uniform(0, 3)
            lf = life * rng.uniform(.7, 1.1)
            zr = rise * rng.uniform(.3, 1.3)
            tt = t - d
            if tt < 0 or tt > lf:
                continue
            k = (1 - math.exp(-tt / 6.0)) * 6.0
            pos = origin + Vector((math.cos(a) * v * k, math.sin(a) * v * k * 0.55, 0.12 + zr * k))
            s = size * math.sin(math.pi * clamp(0.18 + 0.82 * tt / lf)) * rng.uniform(.6, 1.3)
            self.part(pool[i], pos, s, (tt * .09 + i, tt * .06, a))

    def splash(self, f, at, origin):
        t = (f - at) / 30.0
        rng = random.Random(99)
        for i in range(70):
            a = rng.uniform(0, 2 * math.pi)
            vh = rng.uniform(0.5, 2.6)
            vz = rng.uniform(2.5, 7.2)
            r0 = rng.uniform(0, .45)
            s = rng.uniform(.45, 1.35)
            if t < 0:
                continue
            x = math.cos(a) * (r0 + vh * t)
            y = math.sin(a) * (r0 + vh * t) * .6
            z = 0.1 + vz * t - 7.5 * t * t
            if z < 0:
                continue
            self.part(self.water[i], origin + Vector((x, y, z)), s, (a, t * 5, a))

    def ribbon_confetti(self, f, at, sources):
        rng = random.Random(4)
        for i, o in enumerate(self.confetti):
            sx, sy, sz, dirx = sources[i % len(sources)]
            delay = rng.uniform(0, 5) if i < 150 else rng.uniform(8, 40)
            vx = dirx * rng.uniform(0.3, 3.4) + rng.uniform(-.8, .8)
            vy = rng.uniform(-1.6, 0.9)
            vz = rng.uniform(5.5, 12.5)
            ph, sp = rng.uniform(0, 6.3), rng.uniform(3, 9)
            fx0, fy0 = rng.uniform(-3.2, 2.8), rng.uniform(-1.8, 1.4)
            t = (f - at - delay) / 30.0
            if t < 0:
                continue
            if i < 150:
                k = 3.2
                e = (1 - math.exp(-k * t)) / k
                x = sx + vx * e + 0.14 * math.sin(ph + t * 6)
                y = sy + vy * e
                z = sz + vz * e - 1.5 * (t - e)
            else:
                x = fx0 + 0.3 * math.sin(ph + t * 4)
                y = fy0
                z = 7.2 - 2.1 * t
            if z < 0.06:
                z = 0.06
                rot = (math.pi / 2, 0, ph)
            else:
                rot = (ph + t * sp, t * sp * .7, ph * 2 + t * 3)
            self.part(o, self.w(x, y, z), 1.0, rot)

    def poker(self, a, b, t):
        """Telescopic doorbell finger from a toward b."""
        if t <= 0.01:
            return
        tip = a.lerp(b, t)
        d = tip - a
        L = d.length
        q = d.to_track_quat('Z', 'Y').to_euler()
        for o, frac in ((self.rod, 1.0), (self.rod_mid, 0.55)):
            o.hide_render = o.hide_viewport = False
            o.location = a + d * frac * 0.5
            o.rotation_euler = q
            o.scale = (1, 1, L * frac)
        self.part(self.rod_tip, tip, 1.0, q)

    # ------------------------------------------------------------ frame
    def reset(self):
        for coll in (self.fx,):
            for o in coll.objects:
                o.hide_render = o.hide_viewport = True
        for e in [self.dark_eyes, self.twinkle] + self.stars:
            show(e, False)
        show(self.dog.root, False)
        show(self.cat.root, False)
        show(self.kid.root, False)
        for o in self.dog.lick_parts:
            show(o, False)
        self.flame_light.data.energy = 0
        self.sky(0.0)
        self.parcel.soggy(False)
        for h in (self.h_dog, self.h_cat, self.h_home):
            h.open(0)
            h.inner_light.data.energy = 0
            set_emit(h.bell_mat, '#ff5a5a', 1.0)
        set_emit(self.h_home.number_mat, '#ffe27a', 2.6)
        self.robot.battery(3)
        self.robot.bulb_col('#4ff6ff')

    def use_set(self, name):
        self.set_name = name
        self.ox = SETX[name]
        for n, c in self.sets.items():
            c.hide_render = c.hide_viewport = (n != name)
        self.bg_root.location = (self.ox, 0, 0)
        if name == 'street':
            self.moon.location, ms = (6.2, 52, 10.5), 1.25
        else:
            self.moon.location, ms = (8.6, 52, 15.2), 1.15
        self.moon.scale = (ms,) * 3
        self.sun_key.data.energy = 1.25
        self.key.location = (self.ox + 3, -7, 6.5)
        self.fill.location = (self.ox - 6, -5, 2.5)

    def update(self, f):
        self.reset()
        if f < T.DOG:
            self.s_intro(f)
        elif f < T.CAT:
            self.s_dog(f)
        elif f < T.TURBO:
            self.s_cat(f)
        elif f < T.HOME:
            self.s_turbo(f)
        else:
            self.s_home(f)
        return self.anchors(f)

    def anchors(self, f):
        a = {'robot': self.head_world(), 'parcel': self.parcel.root.location.copy()}
        if self.set_name == 'dog':
            a['plaque'] = Vector(self.h_dog.plaque)
            a['dog'] = self.dog.root.location + Vector((0, 0, 3.0))
            a['eyes'] = self.dark_eyes.location.copy()
            a['bell'] = Vector(self.h_dog.bell_pos)
        if self.set_name == 'cat':
            a['cat'] = self.cat.root.location + Vector((0, -0.2, 1.05))
            a['plaque'] = Vector(self.h_cat.plaque)
            a['puddle'] = self.w(-1.35, 0.05, 0.2)
        if self.set_name == 'home':
            a['plaque'] = Vector(self.h_home.plaque)
            a['kid'] = self.kid.root.location + Vector((0, 0, 2.35))
            a['bell'] = Vector(self.h_home.bell_pos)
            a['twinkle'] = self.twinkle.location.copy()
        return a

    # ------------------------------------------------------------ scenes
    def s_intro(self, f):
        self.use_set('street')
        r = self.robot
        y = kf(f, (0, 1.5), (T.I_STOP, -0.55, outq))
        zoom = seg(f, T.I_ZOOM, T.DOG, inn)
        x = 7.5 * zoom
        bounce = wob(f, T.I_STOP, 10, 8)
        squash = 0.11 * bounce + 0.012 * math.sin(f * 0.4)
        turn = kf(f, (0, 0), (T.I_ZOOM - 8, 0), (T.I_ZOOM + 2, 78, back))
        squash += 0.14 * pulse(f, T.I_ZOOM - 6, 10)
        rideb = 0.035 * abs(math.sin(f * 0.8)) if f < T.I_STOP else 0.0
        head_tilt = kf(f, (T.I_STOP, 0), (T.I_STOP + 6, -9), (T.I_STOP + 14, 0), (T.I_EASY, 0), (T.I_EASY + 5, 11), (T.I_ZOOM - 2, 11), (T.I_ZOOM + 4, 0))
        self.rpose((x, y, rideb), turn=turn, squash=squash, arms=(82, 82), hold=15,
                   head=(0, head_tilt, 0), lean=-6 * zoom + 6 * pulse(f, T.I_STOP - 4, 12),
                   wheel=(1.5 - y) * 3.0 + x * 3.0, antenna=18 * wob(f, T.I_STOP, 11, 12) - 25 * zoom)
        face = 'happy'
        if T.I_LABEL <= f < T.I_EASY:
            face = 'normal'
        if 46 <= f < 49:
            face = 'blink'
        if T.I_EASY <= f < T.I_ZOOM - 4:
            face = 'wink'
        if f >= T.I_ZOOM - 4:
            face = 'angry'
        r.face(face)
        show_up = seg(f, T.I_LABEL, T.I_LABEL + 8, back) - seg(f, T.I_EASY - 2, T.I_EASY + 6, io)
        p = self.held(dz=0.12 * show_up, dy=-0.1 * show_up)
        self.parcel.pose(p, (-6 * show_up, 0, turn), 1.0 + 0.05 * show_up)
        if f >= T.I_ZOOM:
            self.puffs(self.dust, f, T.I_ZOOM, self.w(0, -0.4, 0), 24, 0.16, 0.05, 16, 1.1, seed=3)
        cpos = kf(f, (0, (0.8, -9.3, 3.0)), (T.I_LABEL - 4, (0.55, -9.6, 2.9)), (T.I_LABEL + 8, (0.15, -7.9, 2.45), io),
                  (T.I_EASY - 2, (0.05, -7.7, 2.4), lin), (T.I_EASY + 8, (0.0, -9.2, 2.8)), (T.DOG, (0.3, -9.4, 2.8), lin))
        ctar = kf(f, (0, (0, 0.2, 2.2)), (T.I_STOP, (0, -0.4, 2.15)), (T.I_LABEL - 4, (0, -0.55, 2.1)),
                  (T.I_LABEL + 8, (0, -0.9, 1.85), io), (T.I_EASY - 2, (0, -0.9, 1.85)), (T.I_EASY + 8, (0, -0.55, 2.2)),
                  (T.DOG, (0.8, -0.55, 2.2), inn))
        self.cam(cpos, ctar, 50, 0.55, focus=(x * 0.6, y, 1.6))

    def s_dog(self, f):
        self.use_set('dog')
        r = self.robot
        h = self.h_dog
        roll_in = seg(f, T.DOG, T.D_ARRIVE, outq)
        x = lerp(-5.2, -1.62, roll_in)
        y = 0.85
        z = 0.0
        turn = kf(f, (T.DOG, 75), (T.D_ARRIVE - 4, 70), (T.D_ARRIVE + 4, 28, back))
        squash = 0.1 * wob(f, T.D_ARRIVE, 10, 8) + 0.01 * math.sin(f * .45)
        flip = seg(f, T.D_FLIP, T.D_FLIPPED, io) - seg(f, T.D_UNFLIP, T.D_UNFLIP + 8, io)
        lift = 0.34 * math.sin(math.pi * flip) + 0.46 * flip
        look = seg(f, T.D_ARRIVE + 1, T.D_ARRIVE + 8) - seg(f, T.D_UNFLIP + 4, T.D_UNFLIP + 10)
        head = [-12 * look, 180 * flip, 14 * look]
        lean = 0.0
        hold = 15
        arms = (82, 82)
        col = '#5ff4ff'
        if f < T.D_ARRIVE:
            face = 'happy'
        elif f < T.D_FLIP + 5:
            face = 'query'
        elif f < T.D_UNFLIP + 3:
            face = 'wide'
        elif f < T.D_CREAK + 8:
            face = 'happy'
        elif f < T.D_EYES + 4:
            face = 'normal'
        else:
            face = 'wide'
        # --- the bark
        hit = seg(f, T.D_WOOF, T.D_WOOF + 6, out)
        if f >= T.D_WOOF:
            x = -1.62 - 0.5 * hit
            y = 0.85 - 0.5 * hit
            z = hop(f, T.D_WOOF, T.D_WOOF + 12, 0.7) + hop(f, T.D_WOOF2, T.D_WOOF2 + 7, 0.14)
            lean = -20 * pulse(f, T.D_WOOF, 20) - 6 * pulse(f, T.D_WOOF2, 10)
            squash = -0.12 * pulse(f, T.D_WOOF, 10) + 0.2 * wob(f, T.D_WOOF + 12, 9, 6)
            turn = 28 + 14 * hit
            face = 'x' if f < T.D_WOOF2 + 6 else 'wide'
            arms = (kf(f, (T.D_WOOF, 82), (T.D_WOOF + 5, 150, out), (T.D_WOOF + 16, 40)),) * 2
            hold = 0
        if f >= T.D_LICK - 2:
            face = 'blink' if f < T.D_LICK + 4 else ('x' if f < T.D_NOTNINE + 6 else 'flat')
            arms = (20, 20)
            squash = 0.01 * math.sin(f * .45) + 0.07 * pulse(f, T.D_LICK + 3, 14)
            head = [kf(f, (T.D_LICK, 0), (T.D_LICK + 6, -10), (T.D_LICK + 14, -20), (T.D_NOTNINE + 8, 0)), 0,
                    kf(f, (T.D_LICK, 0), (T.D_NOTNINE + 4, 0), (T.D_NOTNINE + 10, -26))]
        shiver = 1.6 * math.sin(f * 2.4) if T.D_EYES + 6 <= f < T.D_WOOF else 0.0
        self.rpose((x, y, z), turn=turn + shiver, squash=squash, lean=lean, head=tuple(head), arms=arms, hold=hold,
                   lift=lift, retract=min(1, flip * 2.2) * 0.85, wheel=roll_in * -10,
                   splay=(0, 0), antenna=20 * wob(f, T.D_ARRIVE, 11, 12) + 35 * wob(f, T.D_WOOF, 8, 16))
        r.face(face, col)
        # parcel: held, then launched, lands on the robot's own head
        if f < T.D_WOOF:
            self.parcel.pose(self.held(), (0, 0, turn))
        else:
            land = T.D_WOOF + 24
            start = self.w(-1.3, 0.3, 1.5)
            top = self.head_world(1.06)
            if f < land:
                t = seg(f, T.D_WOOF, land, lin)
                p = start.lerp(top, t)
                p.z += 4 * 2.6 * t * (1 - t)
                self.parcel.pose(p, (t * 360, t * 40 * (1 - t), turn))
            else:
                self.parcel.pose(top, (0, 7 * wob(f, land, 9, 9), turn), squash=0.18 * wob(f, land, 8, 5))
        # door + eyes + dog
        h.open(kf(f, (T.D_CREAK, 0), (T.D_CREAK + 6, 14, io), (T.D_CREAK + 10, 16), (T.D_EYES - 2, 80, io),
                    (T.D_WOOF - 1, 82), (T.D_WOOF + 3, 118, out)))
        if T.D_EYES <= f < T.D_WOOF:
            show(self.dark_eyes, True)
            self.dark_eyes.location = self.w(0.05, 4.25, 2.05)
            blink = 1 - pulse(f, T.D_BLINK, 6)
            grow = seg(f, T.D_WOOF - 7, T.D_WOOF, inn)
            s = 1 + 0.35 * grow
            self.dark_eyes.scale = (s, 1, max(0.05, blink) * s)
        if f >= T.D_WOOF:
            show(self.dog.root, True)
            for o in self.dog.lick_parts:
                show(o, False)
            dy = kf(f, (T.D_WOOF, 3.7), (T.D_WOOF + 6, 1.15, back), (T.D_LICK - 4, 1.3), (T.D_LICK + 4, 1.0), (T.CAT, 1.05))
            dx = kf(f, (T.D_WOOF, 0.0), (T.D_WOOF + 6, 0.55, out))
            jaw = 42 * pulse(f, T.D_WOOF, 11) + 40 * pulse(f, T.D_WOOF2, 11)
            jaw += 20 * seg(f, T.D_LICK - 4, T.D_LICK + 2) - 10 * seg(f, T.D_LICK + 16, T.D_LICK + 24)
            bob = 0.16 * pulse(f, T.D_WOOF, 8) + 0.13 * pulse(f, T.D_WOOF2, 8)
            turn_d = -48
            self.dog.pose((dx + self.ox, dy - bob, 0.0), turn=turn_d, scale=1.06,
                          head=(kf(f, (T.D_WOOF, -14), (T.D_WOOF + 10, 0), (T.D_LICK, 4), (T.D_LICK + 14, -8),
                                   (T.D_NOTNINE + 8, 0)), kf(f, (T.D_NOTNINE + 4, 0), (T.D_NOTNINE + 12, 14)), 0),
                          jaw=jaw, ears=55 * pulse(f, T.D_WOOF, 12) + 40 * pulse(f, T.D_WOOF2, 12) + 6 * math.sin(f * .3),
                          angry=1 - seg(f, T.D_LICK - 6, T.D_LICK))
            if f >= T.D_WOOF + 2:
                self.dog.ears[0].rotation_euler.x = rad(20 * wob(f, T.D_WOOF + 2, 7, 8))
            # tongue lick: a chain of pink slabs sweeping up the screen
            lt = pulse(f, T.D_LICK, 18)
            if lt > 0.02:
                bpy.context.view_layer.update()
                mouth = self.dog.head.matrix_world @ Vector((0, -1.0, -0.42))
                sweep = seg(f, T.D_LICK + 3, T.D_LICK + 15, io)
                tip = self.rpoint(0.1, -0.68, lerp(1.45, 2.45, sweep))
                tip = mouth.lerp(tip, clamp(lt * 1.6))
                mid = mouth.lerp(tip, 0.5) + Vector((0, 0, -0.45))
                inv = self.dog.root.matrix_world.inverted()
                n = len(self.dog.lick_parts)
                for i, o in enumerate(self.dog.lick_parts):
                    s = (i + 0.5) / n
                    p = mouth * (1 - s) ** 2 + mid * 2 * s * (1 - s) + tip * s * s
                    tan = (mid - mouth) * 2 * (1 - s) + (tip - mid) * 2 * s
                    q = tan.to_track_quat('Y', 'Z')
                    show(o, True)
                    o.location = inv @ p
                    o.rotation_euler = (inv.to_quaternion() @ q).to_euler()
                    o.scale = (0.8 + 0.35 * s, 1.0, 1.0)
        # doorbell finger
        press = seg(f, T.D_UNFLIP + 4, T.D_DING, io) - seg(f, T.D_DONG, D_END(T.D_DONG), io)
        self.poker(self.rpoint(0.62, -0.05, 0.92), Vector(h.bell_pos) + Vector((0, -0.08, 0)), press)
        if T.D_DING <= f < T.D_DONG + 6:
            set_emit(h.bell_mat, '#8dff7a', 6)
        h.lamp.data.energy = 45 * (1 - 0.55 * (seg(f, T.D_CREAK + 8, T.D_EYES) - seg(f, T.D_WOOF, T.D_WOOF + 2)))
        # camera
        wide = ((-0.45, -13.0, 4.2), (-0.45, 1.0, 2.75))
        num = ((-0.65, -8.6, 3.3), (-0.65, 1.2, 2.9))
        cp = kf(f, (T.DOG, (-0.9, -13.4, 4.3)), (T.D_ARRIVE, wide[0]), (T.D_FLIP + 2, num[0], io), (T.D_UNFLIP, (-0.65, -8.4, 3.3), lin),
                (T.D_DING - 2, (-0.45, -12.0, 3.9), io), (T.D_CREAK, (-0.45, -12.0, 3.9)), (T.D_WOOF - 2, (-0.5, -10.0, 3.3), io),
                (T.D_WOOF + 3, (-0.55, -12.6, 3.9), out), (T.D_LICK - 4, (-0.6, -12.0, 3.8)), (T.D_LICK + 6, (-0.65, -9.8, 3.3), io),
                (T.CAT, (-0.65, -9.5, 3.3), lin))
        ct = kf(f, (T.DOG, (-0.9, 1.0, 2.7)), (T.D_ARRIVE, wide[1]), (T.D_FLIP + 2, num[1], io), (T.D_UNFLIP, (-0.65, 1.2, 2.9)),
                (T.D_DING - 2, (-0.45, 1.2, 2.55), io), (T.D_CREAK, (-0.45, 1.2, 2.55)), (T.D_WOOF - 2, (-0.45, 1.8, 2.3), io),
                (T.D_WOOF + 3, (-0.55, 1.0, 2.65), out), (T.D_LICK - 4, (-0.6, 0.9, 2.6)), (T.D_LICK + 6, (-0.65, 0.8, 2.4), io),
                (T.CAT, (-0.65, 0.8, 2.4)))
        sh = shake(f, T.D_WOOF, 14, 0.24)
        sh2 = shake(f, T.D_WOOF2, 9, 0.12)
        self.cam(cp, ct, 50, 0.6, (sh[0] + sh2[0], sh[1] + sh2[1]), focus=(-1.0, 1.0, 2.0))

    def s_cat(self, f):
        self.use_set('cat')
        r = self.robot
        h = self.h_cat
        # --- robot
        a = seg(f, T.CAT, T.C_ARRIVE - 4, outq)
        leave = seg(f, T.C_PLACE + 10, T.C_PROUD + 2, io)
        x = lerp(lerp(-5.4, -1.95, a), -2.72, leave)
        y = lerp(0.05, -0.6, leave)
        turn = kf(f, (T.CAT, 75), (T.C_ARRIVE - 6, 55), (T.C_ARRIVE, 8, back), (T.C_ARRIVE + 4, 8),
                  (T.C_PLACE - 1, 128, io), (T.C_PLACE + 8, 128), (T.C_PROUD, 14, back))
        reach = seg(f, T.C_ARRIVE + 6, T.C_PLACE + 2) - seg(f, T.C_PLACE + 7, T.C_PLACE + 14)
        arms_v = lerp(82, 108, reach)
        hold = 15
        squash = 0.1 * wob(f, T.C_ARRIVE - 4, 10, 7) + 0.012 * math.sin(f * .4)
        squash += -0.1 * reach
        splay = (0, 0)
        face, col = 'happy', '#5ff4ff'
        head = [0.0, 0.0, 0.0]
        z = 0.0
        lean = 0.0
        if T.C_ARRIVE - 4 <= f < T.C_PLACE - 4:
            face = 'star'
            head = [-16, 0, 12]
        if f >= T.C_PLACE + 7:
            arms_v = kf(f, (T.C_PLACE + 7, 82), (T.C_PROUD - 4, 20), (T.C_PROUD + 3, 40, back), (T.C_PROUD + 9, 15))
            hold = 0
            splay = (kf(f, (T.C_PROUD - 4, 0), (T.C_PROUD + 3, 55, back), (T.C_PROUD + 12, 12)),) * 2
        if T.C_PROUD <= f < T.C_SPLASH:
            face = 'happy'
            head = [-4 * math.sin((f - T.C_PROUD) * .25), 7 * math.sin((f - T.C_PROUD) * .18), 0]
        if f >= T.C_SPLASH:
            face = 'wide' if f < T.C_SPLASH + 13 else 'flat'
            lean = -7 * pulse(f, T.C_SPLASH, 14)
            z = hop(f, T.C_SPLASH, T.C_SPLASH + 9, 0.28)
            squash = 0.16 * wob(f, T.C_SPLASH + 9, 9, 6)
            arms_v = kf(f, (T.C_SPLASH, 20), (T.C_SPLASH + 5, 70, out), (T.C_SPLASH + 16, 6))
            splay = (kf(f, (T.C_SPLASH, 10), (T.C_SPLASH + 5, 60, out), (T.C_SPLASH + 16, 6)),) * 2
            head = [kf(f, (T.C_SPLASH + 10, 0), (T.C_SPLASH + 18, 9)), 0,
                    kf(f, (T.C_MEOW + 8, 0), (T.C_MEOW + 16, 30), (T.TURBO, 30))]
        wheel = a * -10 - leave * 3
        self.rpose((x, y, z), turn=turn, squash=squash, lean=lean, head=tuple(head), arms=(arms_v, arms_v), hold=hold,
                   splay=splay, wheel=wheel, antenna=18 * wob(f, T.C_ARRIVE - 4, 11, 12) + 30 * wob(f, T.C_SPLASH, 9, 14))
        r.face(face, col)
        # --- parcel
        rest = self.w(-1.14, 1.3, 1.5)
        if f < T.C_PLACE - 4:
            self.parcel.pose(self.held(), (0, 0, turn))
        elif f < T.C_PLACE + 6:
            t = seg(f, T.C_PLACE - 4, T.C_PLACE + 6, io)
            p = self.held(dz=0.1).lerp(rest, t)
            p.z += 0.45 * math.sin(math.pi * t)
            self.parcel.pose(p, (0, 0, lerp(turn, -8, t)))
        else:
            px = kf(f, (T.C_TAP1, -1.14), (T.C_TAP1 + 4, -1.23, out), (T.C_TAP2, -1.23), (T.C_TAP2 + 4, -1.34, out),
                    (T.C_PUSH, -1.34), (T.C_FLICK - 4, -1.48, io), (T.C_FLICK, -1.52), (T.C_SPLASH, -1.36, lin))
            py = kf(f, (T.C_TAP1, 1.3), (T.C_TAP1 + 4, 1.22, out), (T.C_TAP2, 1.22), (T.C_TAP2 + 4, 1.1, out),
                    (T.C_PUSH, 1.1), (T.C_FLICK - 4, 0.84, io), (T.C_FLICK, 0.62), (T.C_SPLASH, 0.15, lin))
            pz = kf(f, (T.C_FLICK, 1.5), (T.C_SPLASH, 0.28, inq))
            tip = kf(f, (T.C_FLICK - 6, 0.0), (T.C_FLICK - 3, 9), (T.C_FLICK, 24, io), (T.C_SPLASH, 160, lin), (T.C_SPLASH + 6, 172, out))
            teeter = 5 * math.sin(f * 1.7) if T.C_FLICK - 8 <= f < T.C_FLICK - 1 else 0.0
            hopz = 0.07 * pulse(f, T.C_TAP1, 6) + 0.09 * pulse(f, T.C_TAP2, 6)
            if f >= T.C_SPLASH:
                tip = 180 + 6 * wob(f, T.C_SPLASH, 8, 6)
                pz = 0.3 + hop(f, T.C_SPLASH, T.C_SPLASH + 8, 0.25)
                self.parcel.soggy(True)
            # lands upside down, label inverted: that is the joke
            self.parcel.pose(self.w(px, py, pz + hopz), (0, -tip - teeter, -8))
        # --- cat
        show(self.cat.root, True)
        look_parcel = seg(f, T.C_CLOSE - 2, T.C_CLOSE + 4)
        look_cam = seg(f, T.C_CLOSE + 8, T.C_CLOSE + 13)
        hz = kf(f, (T.CAT, -28), (T.C_PLACE, -30), (T.C_PROUD, -15), (T.C_CLOSE - 2, -15), (T.C_CLOSE + 4, -34),
                (T.C_CLOSE + 8, -34), (T.C_CLOSE + 13, 6, io), (T.C_SPLASH + 4, 6), (T.C_SPLASH + 9, -24), (T.C_MEOW, 0))
        hy = kf(f, (T.C_CLOSE + 8, 0), (T.C_CLOSE + 13, 9), (T.C_PUSH, 9), (T.C_FLICK, 9), (T.C_SPLASH + 4, 0),
                (T.C_MEOW, 0), (T.C_MEOW + 6, -14), (T.TURBO, -14))
        lid = kf(f, (T.CAT, 0.0), (T.C_CLOSE + 10, 0.0), (T.C_CLOSE + 15, 0.42), (T.C_FLICK + 4, 0.42),
                 (T.C_SPLASH + 6, 0.0), (T.C_MEOW - 2, 0.0), (T.C_MEOW + 3, 1.0), (T.C_MEOW + 16, 1.0), (T.C_MEOW + 20, 0.5))
        if int(f) in (296, 297, 298):
            lid = 1.0
        paw = kf(f, (T.C_TAP1 - 6, 0.0), (T.C_TAP1 - 1, 0.2), (T.C_TAP1 + 1, 0.55, out), (T.C_TAP1 + 9, 0.22),
                 (T.C_TAP2 - 1, 0.35), (T.C_TAP2 + 2, 0.7, out), (T.C_TAP2 + 9, 0.45), (T.C_PUSH, 0.45),
                 (T.C_FLICK - 4, 0.95, io), (T.C_FLICK - 1, 0.9), (T.C_FLICK + 2, 1.15, out), (T.C_SPLASH + 4, 1.05),
                 (T.C_SPLASH + 12, 0.0, io))
        sway = f * 0.16
        meow = pulse(f, T.C_MEOW + 1, 10)
        self.cat.pose((-0.34 + self.ox, 1.3, 1.2), turn=-8, scale=1.05, head=(-10 * meow, hy, hz), lid=lid, paw=paw,
                      sway=sway, look=-0.7 * look_parcel * (1 - look_cam))
        # --- water
        if f >= T.C_SPLASH:
            self.splash(f, T.C_SPLASH, self.w(-1.36, 0.05, 0.0))
            rng = random.Random(8)
            for i in range(70, 90):
                off = rng.uniform(0, 26)
                px_, py_ = rng.uniform(-.75, .75), rng.uniform(-.55, -.4)
                top = rng.choice([2.65, 1.4, 1.35])
                t = ((f - T.C_SPLASH - 8 - off) % 30) / 30.0
                if f < T.C_SPLASH + 8 + off or t > 0.45:
                    continue
                p = self.rpoint(px_, py_, top)
                p.z -= 9 * t * t
                if p.z > 0.05:
                    self.part(self.water[i], p, 0.55, (0, 0, 0))
        # --- camera
        wide = ((-0.95, -13.2, 4.6), (-0.95, 1.0, 3.05))
        close = ((-0.78, -5.6, 2.9), (-0.78, 1.2, 2.12))
        cp = kf(f, (T.CAT, (-1.4, -13.6, 4.7)), (T.C_ARRIVE, wide[0]), (T.C_PROUD, (-0.95, -12.6, 4.4)),
                (T.C_CLOSE - 1, (-0.95, -12.4, 4.3)), (T.C_CLOSE + 4, close[0], out), (T.C_FLICK - 2, (-0.82, -5.25, 2.85), lin),
                (T.C_FLICK + 4, (-1.0, -11.6, 3.9), out), (T.C_SPLASH + 6, (-1.05, -11.4, 3.8)), (T.C_MEOW - 2, (-1.05, -11.4, 3.8)),
                (T.TURBO, (-1.0, -10.6, 3.6), lin))
        ct = kf(f, (T.CAT, (-1.4, 1.0, 3.0)), (T.C_ARRIVE, wide[1]), (T.C_PROUD, (-0.95, 1.0, 2.8)),
                (T.C_CLOSE - 1, (-0.95, 1.0, 2.7)), (T.C_CLOSE + 4, close[1], out), (T.C_FLICK - 2, (-0.82, 1.2, 2.1)),
                (T.C_FLICK + 4, (-1.05, 0.7, 2.25), out), (T.C_SPLASH + 6, (-1.05, 0.7, 2.25)), (T.TURBO, (-1.0, 0.7, 2.3)))
        self.cam(cp, ct, 50, 0.6, shake(f, T.C_SPLASH, 12, 0.18), focus=(-0.8, 1.0, 2.0))

    # --- flight path of try 3
    def rz(self, f):
        return kf(f, (T.T_LIFT, 0.0), (T.T_LIFT + 14, 3.6, inq), (T.T_SPUTTER, 27.0, lin), (T.T_APEX + 2, 30.0, outq),
                  (T.T_FALL, 30.3, io), (T.HOME + 4, 2.0, inq))

    def s_turbo(self, f):
        self.use_set('street')
        r = self.robot
        self.moon.location = (5.6, 52, 37.0)
        self.moon.scale = (1.7,) * 3
        z = self.rz(f)
        self.sky(seg(z, 4.0, 24.0, io))
        rk = seg(f, T.T_DEPLOY, T.T_DEPLOY + 8, back)
        turn = 24.0
        squash = 0.012 * math.sin(f * .4) + 0.16 * pulse(f, T.T_DEPLOY, 9)
        lean = roll = x = 0.0
        shiver = 0.0
        col = '#ffb02e'
        face = 'angry'
        arms, hold, splay = (82, 82), 15, (0, 0)
        head = [0.0, 0.0, 0.0]
        if T.TURBO + 3 <= f < T.TURBO + 6:
            face = 'blink'
        if f >= T.T_3:
            face, col = 'three', '#ffb02e'
            squash += 0.1 * pulse(f, T.T_3, 7)
        if f >= T.T_2:
            face, col = 'two', '#ff7a2e'
            squash += 0.14 * pulse(f, T.T_2, 7)
        if f >= T.T_1:
            face, col = 'one', '#ff3b3b'
            squash += 0.18 * pulse(f, T.T_1, 7)
            shiver = 0.035 * math.sin(f * 2.7)
        if T.T_IGNITE <= f < T.T_LIFT:
            face, col = 'star', '#ff3b3b'
            squash = 0.3 * seg(f, T.T_IGNITE, T.T_LIFT)
            shiver = 0.06 * math.sin(f * 3.1)
        if T.T_LIFT <= f < T.T_SPUTTER:
            face, col = ('star', '#ffd23f') if f < T.T_LIFT + 14 else ('wide', '#5ff4ff')
            squash = -0.22 * pulse(f, T.T_LIFT, 14)
            x = 0.45 * math.sin((f - T.T_LIFT) * 0.17) * seg(f, T.T_LIFT + 8, T.T_LIFT + 20)
            roll = 13 * math.sin((f - T.T_LIFT) * 0.21) * seg(f, T.T_LIFT + 8, T.T_LIFT + 20)
            turn = 24 + 40 * math.sin((f - T.T_LIFT) * 0.11)
            arms = (kf(f, (T.T_LIFT, 82), (T.T_LIFT + 16, 82), (T.T_LIFT + 24, 40)),) * 2
            splay = (kf(f, (T.T_LIFT + 16, 0), (T.T_LIFT + 24, 25)),) * 2
            hold = kf(f, (T.T_LIFT + 16, 15), (T.T_LIFT + 24, 0))
        if f >= T.T_SPUTTER:
            t = f - T.T_SPUTTER
            x = kf(f, (T.T_SPUTTER, 0.2), (T.T_APEX + 4, -0.2))
            roll = kf(f, (T.T_SPUTTER, 6), (T.T_APEX + 6, -8), (T.T_UHOH + 10, -4), (T.T_FALL, 0), (T.HOME, 40, inq))
            turn = kf(f, (T.T_SPUTTER, 40), (T.T_APEX + 4, 0))
            splay = (kf(f, (T.T_SPUTTER, 25), (T.T_UHOH, 45), (T.T_FALL + 4, 40), (T.T_FALL + 10, 150, back)),) * 2
            arms = (kf(f, (T.T_SPUTTER, 40), (T.T_UHOH, 25)),) * 2
            hold = 0
            col = '#5ff4ff'
            if f < T.T_APEX:
                face = 'query'
            elif f < T.T_UHOH + 2:
                face = 'dots1'
            elif f < T.T_UHOH + 7:
                face = 'dots2'
            elif f < T.T_UHOH + 13:
                face = 'dots3'
            elif f < T.T_FALL - 2:
                face, col = 'lowbat', '#ff3b3b'
            else:
                face, col = 'wide', '#5ff4ff'
            head = [0, kf(f, (T.T_UHOH, 0), (T.T_UHOH + 8, 10), (T.T_FALL, 10), (T.HOME, 0)), 0]
        self.rpose((x + shiver, 0.0, z + abs(shiver) * 0.5), turn=turn, squash=squash, lean=lean, roll=roll, arms=arms, hold=hold,
                   splay=splay, head=tuple(head), rockets=rk if f >= T.T_DEPLOY else 0.0,
                   antenna=14 * wob(f, T.T_DEPLOY, 9, 10) - 14 * seg(f, T.T_LIFT, T.T_LIFT + 8))
        r.face(face, col)
        if f >= T.T_DEPLOY:
            r.bulb_col('#ff3030', 7 if (f // 4) % 2 == 0 else 2)
        if f >= T.T_SPUTTER:
            r.battery(1, '#ff4040')
            if f >= T.T_APEX and (f // 5) % 2:
                r.battery(0, '#ff4040')
        elif f >= T.T_IGNITE:
            r.battery(2, '#ffc02e')
        # parcel: clutched, then drifts free at the apex
        base = self.held()
        if f < T.T_SPUTTER:
            self.parcel.pose(base, (0, roll, turn))
        else:
            d = seg(f, T.T_SPUTTER, T.T_APEX + 16, outq)
            p = base + Vector((1.22 * d, -0.1 * d, -0.12 * d))
            if f >= T.T_FALL:
                p.z += 1.6 * seg(f, T.T_FALL, T.HOME, inq)
            self.parcel.pose(p, (25 * d + (f - T.T_APEX) * 1.1 * d, -18 * d, turn + 30 * d))
        self.parcel.soggy(True)
        # flames + smoke
        def noz(t):
            zz = self.rz(t)
            xx = 0.45 * math.sin((t - T.T_LIFT) * 0.17) * seg(t, T.T_LIFT + 8, T.T_LIFT + 20)
            tr = 24 + 40 * math.sin((t - T.T_LIFT) * 0.11) if t >= T.T_LIFT else 24
            M = Matrix.Translation((xx + self.ox, 0, zz)) @ Matrix.Rotation(rad(tr), 4, 'Z')
            return [M @ Vector((sx * 0.76, 0.46, 0.34)) for sx in (-1, 1)]
        if f >= T.T_IGNITE:
            sput = f >= T.T_SPUTTER - 6
            stop = T.T_APEX - 2
            if not sput or (f // 3) % 2 == 0:
                self.flames(f, T.T_IGNITE, stop if f < T.T_APEX else stop, noz)
            elif f < T.T_APEX:
                self.flames(f, T.T_IGNITE, f - 3, noz)
            if f < T.T_APEX - 2 and (not sput or (f // 3) % 2 == 0):
                self.flame_light.location = self.w(x, -0.3, z + 0.1)
                self.flame_light.data.energy = 130
            self.puffs(self.smoke, f, T.T_IGNITE, self.w(0, 0.3, 0), 60, 0.3, 0.035, 48, 1.7, seed=12)
            for k in range(3):
                self.puffs(self.dust, f, T.T_SPUTTER + 2 + k * 6, self.w(x, 0.5, z + 0.3), 7, 0.07, -0.02, 14, 0.8, seed=30 + k)
        # sun follows nothing; boost key so he stays readable up high
        self.key.location = (3 + self.ox, -7, 6.5 + z)
        self.fill.location = (-6 + self.ox, -5, 2.5 + z)
        # camera
        if f < T.T_LIFT:
            cp = kf(f, (T.TURBO, (1.0, -10.4, 3.1)), (T.TURBO + 8, (0.8, -9.4, 2.9), out), (T.T_3, (0.7, -8.8, 2.8)),
                    (T.T_IGNITE - 1, (0.35, -6.9, 2.45), io), (T.T_IGNITE + 4, (0.5, -9.6, 2.9), out), (T.T_LIFT, (0.5, -9.8, 2.9)))
            ct = kf(f, (T.TURBO, (0, 0, 2.25)), (T.T_3, (0, 0, 2.15)), (T.T_IGNITE - 1, (0, 0, 1.95), io), (T.T_IGNITE + 4, (0, 0, 2.3)))
        else:
            zc = self.rz(f - 3)
            settle = seg(f, T.T_SPUTTER, T.T_APEX + 8)
            push = seg(f, T.T_APEX, T.T_UHOH + 24, io)
            low = seg(f, T.T_LIFT + 4, T.T_LIFT + 24)      # sit him below the captions
            pz = lerp(max(2.9, zc * 0.985 + 1.2 + 1.3 * low), 30.6, settle)
            tz = lerp(max(2.3, self.rz(f - 1) + 1.55 + 1.6 * low), 31.55, settle)
            py = lerp(lerp(-9.8, -12.0, seg(f, T.T_LIFT, T.T_LIFT + 12)), -8.6, push)
            if f >= T.T_FALL:
                k = seg(f, T.T_FALL + 2, T.T_FALL + 14, io)
                pz = lerp(30.6, self.rz(f) + 4.4, k)
                tz = lerp(31.55, self.rz(f) + 1.5, k)
            cp = (0.45 * (1 - settle), py, pz)
            ct = (0, 0, tz)
        sh = shake(f, T.T_IGNITE, 26, 0.17)
        self.cam(cp, ct, 50, 0.6, sh, focus=(x, 0, z + 1.6))

    def s_home(self, f):
        self.use_set('home')
        r = self.robot
        h = self.h_home
        fall = seg(f, T.HOME, T.H_CRASH, inq)
        x, y = -1.5, 0.45
        z = lerp(8.5, 0.0, fall)
        squash = 0.4 * wob(f, T.H_CRASH, 11, 6) + 0.01 * math.sin(f * .4)
        turn = 22.0
        roll = 28 * (1 - fall)
        lean = 0.0
        arms, splay, hold = (25, 25), (40, 40), 0
        face, col = 'wide', '#5ff4ff'
        head = [0.0, 0.0, 0.0]
        rockets = kf(f, (T.HOME, 1.0), (T.H_CRASH, 1.0), (T.H_CRASH + 6, 0.0))
        if f >= T.H_CRASH:
            face = 'x' if f < T.H_CRASH + 6 else 'dizzy'
            splay = (kf(f, (T.H_CRASH, 40), (T.H_CRASH + 6, 80, out), (T.H_REVEAL, 8)),) * 2
            arms = (kf(f, (T.H_CRASH, 25), (T.H_REVEAL, 12)),) * 2
            head = [0, 8 * math.sin((f - T.H_CRASH) * 0.45) * (1 - seg(f, T.H_REVEAL - 6, T.H_REVEAL)), 0]
        if f >= T.H_REVEAL:
            face = 'wide'
            head = [-17 * (seg(f, T.H_REVEAL, T.H_REVEAL + 5) - seg(f, T.H_DOOR + 4, T.H_DOOR + 12)), 0,
                    20 * (seg(f, T.H_REVEAL, T.H_REVEAL + 5) - seg(f, T.H_DOOR + 4, T.H_DOOR + 12))]
        if f >= T.H_REVEAL + 8:
            face = 'star'
        if f >= T.H_DOOR + 6:
            face = 'happy'
            turn = kf(f, (T.H_DOOR + 6, 22), (T.H_DOOR + 16, 40))
        if f >= T.H_PARTY:
            face, col = 'heart', '#ff6fae'
            z = hop(f, T.H_PARTY + 4, T.H_PARTY + 18, 0.55) + hop(f, T.H_PARTY + 24, T.H_PARTY + 38, 0.45) \
                + hop(f, T.H_PARTY + 44, T.H_PARTY + 56, 0.3)
            wave = math.sin(f * 0.6)
            arms = (30 + 15 * wave, 30 - 15 * wave)
            splay = (120 + 20 * wave, 120 - 20 * wave)
            squash = 0.14 * (wob(f, T.H_PARTY + 18, 8, 5) + wob(f, T.H_PARTY + 38, 8, 5) + wob(f, T.H_PARTY + 56, 8, 5))
        if f >= T.RETURN:
            turn = kf(f, (T.RETURN, 40), (T.R_ASK, 30), (T.R_PUSHIN + 16, 30), (T.R_PUSHIN + 24, -4, io))
            z = 0.0
            squash = 0.008 * math.sin(f * .25)
            arms, splay = (kf(f, (T.RETURN, 30), (T.RETURN + 8, 6)),) * 2, (kf(f, (T.RETURN, 110), (T.RETURN + 8, 5)),) * 2
            face, col = ('happy', '#5ff4ff') if f < T.R_ASK + 6 else ('flat', '#5ff4ff')
            if T.R_PUSHIN + 22 <= f < T.R_PUSHIN + 26:
                face = 'blink'
        if f >= T.R_NOPE:
            face, col = 'nope', '#ff3b4e'
            head = [kf(f, (T.R_NOPE, 0), (T.R_NOPE + 3, 6), (T.R_NOPE + 7, 0)), 0, 0]
            squash = 0.1 * pulse(f, T.R_NOPE, 6)
        if f >= T.R_BLAST - 6:
            rockets = seg(f, T.R_BLAST - 6, T.R_BLAST - 1, back)
            squash = 0.28 * seg(f, T.R_BLAST - 4, T.R_BLAST) if f < T.R_BLAST else -0.2 * pulse(f, T.R_BLAST, 12)
        if f >= T.R_BLAST:
            z = 16.0 * seg(f, T.R_BLAST, T.R_TWINKLE, inn)
        self.rpose((x, y, z), turn=turn, squash=squash, lean=lean, roll=roll, head=tuple(head), arms=arms, splay=splay,
                   hold=hold, rockets=rockets, wheel=0,
                   antenna=40 * wob(f, T.H_CRASH, 9, 12) + 15 * wob(f, T.R_NOPE, 8, 8))
        r.face(face, col)
        if f < T.H_PARTY:
            r.battery(1, '#ff4040')
        elif f < T.R_ASK + 8:
            r.battery(3)
        else:
            r.battery(1, '#ff4040')
        if f >= T.R_NOPE:
            r.bulb_col('#ff3030', 7)
        if T.R_BLAST - 4 <= f < T.R_TWINKLE:
            def noz(t):
                zz = 16.0 * seg(t, T.R_BLAST, T.R_TWINKLE, inn)
                M = Matrix.Translation((x + self.ox, y, zz)) @ Matrix.Rotation(rad(-4), 4, 'Z')
                return [M @ Vector((sx * 0.76, 0.46, 0.34)) for sx in (-1, 1)]
            self.flames(f, T.R_BLAST - 4, T.R_TWINKLE, noz)
            self.flame_light.location = self.w(x, y - 0.3, z + 0.1)
            self.flame_light.data.energy = 120
        if f >= T.R_BLAST - 2:
            self.puffs(self.smoke, f, T.R_BLAST - 2, self.w(x, y + 0.2, 0), 44, 0.2, 0.03, 30, 1.4, seed=44)
        # dizzy stars
        if T.H_CRASH + 4 <= f < T.H_REVEAL:
            for i, s in enumerate(self.stars):
                a = f * 0.3 + i * math.pi / 2
                show(s, True)
                s.location = self.head_world(0.0) + Vector((math.cos(a) * 1.15, math.sin(a) * 0.8, 0.8 + 0.08 * math.sin(a * 2)))
                s.rotation_euler = (0, a * 1.7, 0)
                sc = seg(f, T.H_CRASH + 4, T.H_CRASH + 8, back)
                s.scale = (sc,) * 3
        if f >= T.H_CRASH:
            self.puffs(self.dust, f, T.H_CRASH, self.w(x, y, 0), 34, 0.3, 0.03, 20, 1.4, seed=5)
        # door, light, plaque
        op = kf(f, (T.H_DOOR, 0), (T.H_DOOR + 4, 12), (T.H_DOOR + 14, 112, back))
        h.open(op)
        h.inner_light.data.energy = 210 * seg(f, T.H_DOOR, T.H_DOOR + 12)
        if T.H_DING <= f < T.H_DING + 16 and ((f - T.H_DING) // 4) % 2 == 0:
            set_emit(h.bell_mat, '#8dff7a', 8)
        glow = 2.6 + 6.0 * pulse(f, T.H_REVEAL + 2, 26) + 3.0 * pulse(f, T.H_REVEAL + 8, 8)
        set_emit(h.number_mat, '#ffe27a', glow)
        # kid
        kx, ky, kturn = 0.05, 3.25, 0.0
        karms, ksplay, khead, happy, mouth, ksq, kz = (0, 0), (8, 8), [0, 0, 0], False, 0.6, 0.0, 0.0
        if f >= T.H_DOOR:
            ky = kf(f, (T.H_DOOR + 4, 3.3), (T.H_SEES + 2, 2.0, outq), (T.H_GRAB - 4, 1.9), (T.H_GRAB + 10, 0.75, io))
            kx = kf(f, (T.H_GRAB - 4, 0.05), (T.H_GRAB + 10, 0.2))
            kz = 0.07 * abs(math.sin((f - T.H_DOOR) * 0.5)) if f < T.H_SEES + 2 else 0.0
            if f >= T.H_SEES:
                happy, mouth = True, 1.8
                kz += hop(f, T.H_SEES, T.H_SEES + 9, 0.3)
                karms = (kf(f, (T.H_SEES, 0), (T.H_SEES + 6, 95, back), (T.H_GRAB, 80)),) * 2
                ksplay = (kf(f, (T.H_SEES, 8), (T.H_SEES + 6, 35, back), (T.H_GRAB, -4)),) * 2
                kturn = kf(f, (T.H_GRAB - 6, 0), (T.H_GRAB, -28), (T.H_GRAB + 12, -14))
        if f >= T.H_PARTY:
            karms, ksplay = (78, 78), (-6, -6)
            kz = hop(f, T.H_PARTY + 2, T.H_PARTY + 16, 0.6) + hop(f, T.H_PARTY + 20, T.H_PARTY + 34, 0.6) \
                + hop(f, T.H_PARTY + 38, T.H_PARTY + 52, 0.45)
            ksq = 0.1 * (wob(f, T.H_PARTY + 16, 8, 5) + wob(f, T.H_PARTY + 34, 8, 5) + wob(f, T.H_PARTY + 52, 8, 5))
            kturn = -14 + 16 * math.sin((f - T.H_PARTY) * 0.17)
            khead = [0, 9 * math.sin((f - T.H_PARTY) * 0.35), 0]
        if f >= T.RETURN:
            happy, mouth, kz, ksq = False, 0.5, 0.0, 0.0
            kturn = kf(f, (T.RETURN, -10), (T.R_ASK - 2, -48, io))
            khead = [kf(f, (T.RETURN, 0), (T.RETURN + 4, 16), (T.R_ASK - 2, 16), (T.R_ASK + 4, 0)),
                     kf(f, (T.R_ASK, 0), (T.R_ASK + 6, 8)), kf(f, (T.R_ASK, 0), (T.R_ASK + 6, 10))]
            karms = (kf(f, (T.R_ASK - 4, 78), (T.R_ASK + 4, 92, back)),) * 2
            if T.R_PUSHIN + 30 <= f < T.R_PUSHIN + 33:
                happy = True
        if f >= T.R_BLAST + 2:
            khead = [kf(f, (T.R_BLAST + 2, 0), (T.R_BLAST + 16, -30)), 0, 10]
            mouth = 1.7
            karms = (kf(f, (T.R_BLAST, 92), (T.R_BLAST + 8, 70)),) * 2
        show(self.kid.root, f >= T.H_DOOR - 1)
        if f >= T.H_DOOR - 1:
            self.kid.pose((kx + self.ox, ky, kz), turn=kturn, arms=karms, splay=ksplay, head=tuple(khead),
                          happy=happy, mouth=mouth, squash=ksq)
        kM = Matrix.Translation((kx + self.ox, ky, kz)) @ Matrix.Rotation(rad(kturn), 4, 'Z')
        # parcel: falls after the robot, lands on his head, then changes hands
        head_top = self.head_world(1.06)
        in_kid = kM @ Vector((0, -0.66, 1.12))
        if f >= T.RETURN:
            in_kid = kM @ Vector((0, -0.66 - 0.16 * seg(f, T.R_ASK - 4, T.R_ASK + 4, back), 1.12 + 0.1 * seg(f, T.R_ASK - 4, T.R_ASK + 4)))
        land = T.H_CRASH + 10
        if f < land:
            t = seg(f, T.H_CRASH - 2, land, inq)
            start = self.w(x + 0.5, y, 10.5)
            p = start.lerp(head_top, t)
            self.parcel.pose(p, (300 * (1 - t), 90 * (1 - t), turn))
            if f < T.H_CRASH - 2:
                show(self.parcel.root, False)
            else:
                show(self.parcel.root, True)
        elif f < T.H_GRAB - 6:
            show(self.parcel.root, True)
            p = head_top + Vector((0, 0, hop(f, land, land + 7, 0.35)))
            self.parcel.pose(p, (0, 8 * wob(f, land + 7, 9, 9), turn), squash=0.2 * wob(f, land, 9, 5))
        else:
            show(self.parcel.root, True)
            t = seg(f, T.H_GRAB - 6, T.H_GRAB + 2, io)
            p = head_top.lerp(in_kid, t)
            p.z += 0.7 * math.sin(math.pi * t)
            self.parcel.pose(p, (0, 0, lerp(turn, kturn, t)))
        self.parcel.soggy(False)
        if f >= T.H_PARTY:
            self.ribbon_confetti(f, T.H_PARTY, [(-3.1, 0.2, 0.3, 1.0), (2.3, 0.2, 0.3, -1.0)])
            if f >= T.RETURN:
                for o in self.confetti:
                    if o.location.z > 0.1 and f >= T.RETURN + 8:
                        o.hide_render = o.hide_viewport = True
        if f >= T.R_TWINKLE:
            show(self.twinkle, True)
            self.twinkle.location = self.w(-2.0, 0.5, 4.55)
            s = max(0.02, kf(f, (T.R_TWINKLE, 0.0), (T.R_TWINKLE + 4, 1.25, back), (T.R_TWINKLE + 9, 0.55),
                             (T.R_TWINKLE + 13, 0.8), (T.END - 1, 0.0)))
            self.twinkle.scale = (s,) * 3
            self.twinkle.rotation_euler = (0, (f - T.R_TWINKLE) * 0.1, 0)
        # camera
        wide = ((-0.65, -13.0, 4.1), (-0.65, 1.0, 2.75))
        cp = kf(f, (T.HOME, (-0.9, -13.0, 4.6)), (T.H_CRASH, wide[0], out), (T.H_REVEAL - 2, (-0.75, -12.0, 3.8)),
                (T.H_REVEAL + 5, (-0.35, -7.3, 3.5), out), (T.H_DOOR - 2, (-0.3, -7.0, 3.5), lin),
                (T.H_DOOR + 8, (-0.55, -12.0, 3.9), io), (T.H_PARTY, (-0.55, -11.4, 3.7)), (T.RETURN - 2, (-0.6, -10.6, 3.5), lin),
                (T.R_ASK + 4, (-0.75, -10.0, 3.2), io), (T.R_PUSHIN + 4, (-0.8, -9.8, 3.2), lin),
                (T.R_PUSHIN + 30, (-1.45, -6.2, 2.45), io), (T.R_NOPE + 8, (-1.45, -5.9, 2.42), lin),
                (T.R_BLAST - 2, (-0.85, -12.0, 3.8), out), (T.END, (-0.85, -12.4, 3.9), lin))
        ct = kf(f, (T.HOME, (-0.9, 1.0, 3.6)), (T.H_CRASH, wide[1], out), (T.H_REVEAL - 2, (-0.75, 1.0, 2.6)),
                (T.H_REVEAL + 5, (-0.45, 1.7, 3.05), out), (T.H_DOOR - 2, (-0.4, 1.7, 3.05)),
                (T.H_DOOR + 8, (-0.55, 1.2, 2.55), io), (T.H_PARTY, (-0.55, 0.9, 2.5)), (T.RETURN - 2, (-0.6, 0.8, 2.45)),
                (T.R_ASK + 4, (-0.75, 0.6, 2.3), io), (T.R_PUSHIN + 4, (-0.8, 0.6, 2.3)),
                (T.R_PUSHIN + 30, (-1.45, 0.45, 2.06), io), (T.R_NOPE + 8, (-1.45, 0.45, 2.06)),
                (T.R_BLAST - 2, (-0.85, 1.0, 2.8), out), (T.END, (-0.85, 1.0, 2.9)))
        sh = shake(f, T.H_CRASH, 14, 0.25)
        sh2 = shake(f, T.R_BLAST, 14, 0.14)
        self.cam(cp, ct, 50, 0.6, (sh[0] + sh2[0], sh[1] + sh2[1]), focus=(-1.2, 0.6, 2.0))


def D_END(f):
    return f + 8
