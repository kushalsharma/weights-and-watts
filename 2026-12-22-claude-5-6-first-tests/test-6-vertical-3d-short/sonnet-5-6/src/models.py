"""Every character, prop and set, built from code."""
import math, random
import bpy
from lib import *

# ---------------------------------------------------------------- robot face bitmaps (21 x 9)

def _pad(rows):
    out = []
    for r in rows:
        extra = 21 - len(r)
        out.append('.' * (extra // 2) + r + '.' * (extra - extra // 2))
    while len(out) < 9:
        out.append('.' * 21)
    return out


FACES = {
    'normal': ['.................', '.................', '...##.......##...', '..####.....####..',
               '..####.....####..', '..####.....####..', '...##.......##...'],
    'happy': ['.................', '...##.......##...', '..####.....####..', '.##..##...##..##.',
              '.................', '.................', '.....##...##.....', '......#####......'],
    'wink': ['.................', '...##.......##...', '..####.....####..', '.##..##....####..',
             '...........####..', '.................', '.....##...##.....', '......#####......'],
    'wide': ['.................', '..####.....####..', '.#....#...#....#.', '.#.##.#...#.##.#.',
             '.#.##.#...#.##.#.', '.#....#...#....#.', '..####.....####..'],
    'flat': ['.................', '.................', '.................', '..#####...#####..',
             '..#####...#####..', '.................', '.................', '......#####......'],
    'sad': ['.................', '....##.....##....', '..##.........##..', '.................',
            '...###.....###...', '...###.....###...', '.................', '......#####......',
            '.....#.....#.....'],
    'angry': ['.................', '..##.........##..', '...###.....###...', '.................',
              '..####.....####..', '..####.....####..', '.................', '.....#######.....'],
    'x': ['.................', '..#...#...#...#..', '...#.#.....#.#...', '....#.......#....',
          '...#.#.....#.#...', '..#...#...#...#..', '.................', '.....#.#.#.#.....',
          '......#.#.#......'],
    'heart': ['.................', '..#.#.......#.#..', '.#####.....#####.', '.#####.....#####.',
              '..###.......###..', '...#.........#...', '.................', '......#...#......',
              '.......###.......'],
    'star': ['....#.......#....', '....#.......#....', '..#####...#####..', '...###.....###...',
             '..#...#...#...#..', '.................', '......#####......', '.......###.......'],
    'query': ['.......###.......', '......#...#......', '..........#......', '.........#.......',
              '........#........', '........#........', '.................', '........#........'],
    'dizzy': ['..###.......###..', '.#...#.....#...#.', '.#.#.#.....#.#.#.', '.#..##.....#..##.',
              '..#.........#....', '...###.......###.', '.................', '.....##.##.##....'],
    'three': ['.......###.......', '......#...#......', '..........#......', '........##.......',
              '..........#......', '......#...#......', '.......###.......'],
    'two': ['.......###.......', '......#...#......', '..........#......', '.........#.......',
            '........#........', '.......#.........', '......#####......'],
    'one': ['........#........', '.......##........', '........#........', '........#........',
            '........#........', '........#........', '.......###.......'],
    'nope': ['', '', '#..#..##..###..####', '##.#.#..#.#..#.#...', '#.##.#..#.###..###.',
             '#..#.#..#.#....#...', '#..#..##..#....####'],
    'lowbat': ['.................', '.................', '...##########....', '...#........##...',
               '...##.......##...', '...##.......##...', '...#........##...', '...##########....'],
    'dots1': ['', '', '', '', '....##...........', '....##...........'],
    'dots2': ['', '', '', '', '....##..##.......', '....##..##.......'],
    'dots3': ['', '', '', '', '....##..##..##...', '....##..##..##...'],
    'lookl': ['.................', '.................', '.##.......##.....', '####.....####....',
              '####.....####....', '####.....####....', '.##.......##.....'],
    'lookr': ['.................', '.................', '.....##.......##.', '....####.....####',
              '....####.....####', '....####.....####', '.....##.......##.'],
    'blink': ['.................', '.................', '.................', '.................',
              '..####.....####..'],
    'up': ['..####.....####..', '..####.....####..', '..####.....####..', '...##.......##...'],
    'off': [],
}


def _rows(name):
    rows = FACES[name]
    rows = [r if r else '.' * 17 for r in rows]
    return _pad(rows)


class Robot:
    def __init__(self, coll):
        C = coll
        self.coll = C
        white = mat('#f4efe4', 0.3)
        orange = mat('#ff7f2e', 0.32)
        dark = mat('#2c3150', 0.45)
        screen = mat('#070b1c', 0.14, coat=0.6, name='screen')
        self.cardinal = orange
        self.root = empty(C, name='robot')
        self.tilt = empty(C, parent=self.root)
        self.wheels = []
        for sx in (-1, 1):
            w = empty(C, (sx * 0.68, 0, 0.33), self.tilt)
            cyl(C, 0.33, 0.24, (0, 0, 0), dark, parent=w, rot=(0, 90, 0), verts=14, bev=0.05)
            cyl(C, 0.17, 0.28, (0, 0, 0), orange, parent=w, rot=(0, 90, 0), verts=8, bev=0.02)
            box(C, (0.3, 0.07, 0.24), (0, 0, 0), white, parent=w)
            self.wheels.append(w)
        self.body = empty(C, (0, 0, 0.38), self.tilt)
        b = self.body
        box(C, (1.1, 0.74, 0.22), (0, 0, 0.04), dark, parent=b)
        box(C, (1.16, 0.86, 0.82), (0, 0, 0.54), white, parent=b, bev=0.13)
        box(C, (1.18, 0.88, 0.14), (0, 0, 0.30), orange, parent=b, bev=0.03)
        box(C, (0.54, 0.04, 0.26), (0, -0.435, 0.66), dark, parent=b)
        self.cells = []
        self.cell_mats = [mat('#52ff8a', 0.4, emit=2.2, name='cell%d' % i) for i in range(3)]
        for i in range(3):
            self.cells.append(box(C, (0.12, 0.03, 0.16), (-0.15 + 0.15 * i, -0.465, 0.66),
                                  self.cell_mats[i], parent=b, bev=0.01))
        self.neck = cyl(C, 0.2, 0.16, (0, 0, 1.01), dark, parent=b, verts=12)
        self.head = empty(C, (0, 0, 1.55), b)
        h = self.head
        box(C, (1.54, 1.02, 1.02), (0, 0, 0), white, parent=h, bev=0.2, seg=4)
        box(C, (1.34, 0.06, 0.78), (0, -0.5, -0.01), screen, parent=h, bev=0.025)
        for sx in (-1, 1):
            cyl(C, 0.22, 0.12, (sx * 0.81, 0, 0), orange, parent=h, rot=(0, 90, 0), verts=10)
            cyl(C, 0.11, 0.18, (sx * 0.83, 0, 0), dark, parent=h, rot=(0, 90, 0), verts=10)
        cap = mat('#ff5a3c', 0.4)
        box(C, (1.2, 0.86, 0.26), (0, 0.04, 0.6), cap, parent=h, bev=0.11)
        box(C, (1.22, 0.88, 0.08), (0, 0.04, 0.53), white, parent=h, bev=0.02)
        box(C, (0.98, 0.42, 0.08), (0, -0.55, 0.5), cap, parent=h, bev=0.035)
        box(C, (0.2, 0.04, 0.14), (0, -0.4, 0.63), mat('#ffd23f', 0.3, emit=0.5), parent=h, bev=0.015)
        self.antenna = empty(C, (0, 0.1, 0.7), h)
        cyl(C, 0.035, 0.34, (0, 0, 0.17), dark, parent=self.antenna, verts=8, bev=0)
        self.bulb_mat = mat('#4ff6ff', 0.4, emit=4, name='bulb')
        self.bulb = ball(C, 0.11, (0, 0, 0.39), self.bulb_mat, parent=self.antenna)
        # pixel display
        self.pix_mat = mat('#5ff4ff', 0.5, emit=3.2, name='pix')
        self.pixels = []
        P = 0.0605
        for r in range(9):
            row = []
            for c in range(21):
                row.append(box(C, (0.052, 0.012, 0.052), ((c - 10) * P, -0.536, (4 - r) * P - 0.01),
                               self.pix_mat, parent=h, bev=0.008, seg=1))
            self.pixels.append(row)
        self._face = None
        # arms
        self.arms = []
        for sx in (-1, 1):
            s = empty(C, (sx * 0.68, 0, 0.76), b)
            cyl(C, 0.13, 0.14, (0, 0, 0), dark, parent=s, rot=(0, 90, 0), verts=10)
            box(C, (0.19, 0.2, 0.5), (sx * 0.02, 0, -0.27), orange, parent=s)
            box(C, (0.25, 0.27, 0.22), (sx * 0.02, 0, -0.59), dark, parent=s)
            self.arms.append(s)
        # rocket boosters
        self.rockets = []
        for sx in (-1, 1):
            r = empty(C, (sx * 0.76, 0.46, 0.52), b)
            cyl(C, 0.2, 0.72, (0, 0, 0), orange, parent=r, verts=10)
            cyl(C, 0.2, 0.3, (0, 0, 0.5), white, parent=r, verts=10, r2=0.02, bev=0)
            cyl(C, 0.2, 0.2, (0, 0, -0.45), dark, parent=r, verts=10, r2=0.13)
            box(C, (0.06, 0.34, 0.3), (sx * 0.22, 0.05, -0.2), white, parent=r)
            self.rockets.append(r)
        self.face('normal')

    def face(self, name, color='#5ff4ff', strength=3.2):
        set_emit(self.pix_mat, color, strength)
        if name == self._face:
            return
        self._face = name
        rows = _rows(name)
        for r in range(9):
            for c in range(21):
                show(self.pixels[r][c], rows[r][c] == '#')

    def battery(self, n, col='#52ff8a'):
        for i, m in enumerate(self.cell_mats):
            set_emit(m, col, 2.2 if i < n else 0.04)

    def bulb_col(self, col, strength=4):
        set_emit(self.bulb_mat, col, strength)

    def pose(self, pos=(0, 0, 0), turn=0.0, lean=0.0, roll=0.0, squash=0.0, head=(0, 0, 0),
             arms=(0, 0), splay=(0, 0), wheel=0.0, rockets=0.0, antenna=0.0, scale=1.0,
             lift=0.0, retract=0.0, hold=0.0):
        """Angles in degrees. arms: forward raise per arm; splay: sideways raise (+ outward)."""
        self.root.location = pos
        self.root.rotation_euler = (0, 0, math.radians(turn))
        self.root.scale = (scale,) * 3
        self.tilt.rotation_euler = (math.radians(lean), math.radians(roll), 0)
        self.body.scale = (1 + squash * 0.5, 1 + squash * 0.5, 1 - squash)
        self.head.rotation_euler = tuple(math.radians(a) for a in head)
        self.head.location.z = 1.55 + lift
        self.neck.scale = (1, 1, 1 + lift * 5)
        self.neck.location.z = 1.01 + lift * 0.45
        self.antenna.scale = (1, 1, max(0.05, 1 - retract))
        for i, s in enumerate(self.arms):
            sx = -1 if i == 0 else 1
            s.rotation_euler = (math.radians(-arms[i]), math.radians(-sx * splay[i]), math.radians(-sx * hold))
        for w in self.wheels:
            w.rotation_euler = (wheel, 0, 0)
        for r in self.rockets:
            show(r, rockets > 0.01)
            r.scale = (rockets,) * 3
        self.antenna.rotation_euler = (math.radians(antenna), math.radians(antenna * 0.4), 0)


class Parcel:
    def __init__(self, coll):
        C = coll
        self.root = empty(C, name='parcel')
        self.card = mat('#c9904f', 0.62, coat=0.05, name='card')
        tape = mat('#e8454f', 0.35)
        paper = mat('#fbf6ea', 0.6)
        ink = mat('#1d1f36', 0.6)
        box(C, (0.82, 0.6, 0.6), (0, 0, 0), self.card, parent=self.root, bev=0.04)
        box(C, (0.14, 0.62, 0.02), (0, 0, 0.3), tape, parent=self.root)
        box(C, (0.83, 0.13, 0.02), (0, 0, 0.308), tape, parent=self.root)
        for sx in (-1, 1):
            box(C, (0.02, 0.13, 0.6), (sx * 0.411, 0, 0), tape, parent=self.root)
        box(C, (0.66, 0.02, 0.34), (0, -0.305, -0.01), paper, parent=self.root, bev=0.008)
        pixel_text(C, 'No.9', 0.031, (0, -0.32, -0.01), ink, parent=self.root, depth=0.012)
        self._soggy = None

    def soggy(self, on):
        if on == self._soggy:
            return
        self._soggy = on
        b = self.card.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*srgb('#8a603c' if on else '#c9904f'), 1)
        b.inputs['Roughness'].default_value = 0.18 if on else 0.62

    def pose(self, pos, rot=(0, 0, 0), scale=1.0, squash=0.0):
        self.root.location = pos
        self.root.rotation_euler = tuple(math.radians(a) for a in rot)
        self.root.scale = (scale * (1 + squash * .5), scale * (1 + squash * .5), scale * (1 - squash))


class Dog:
    def __init__(self, coll):
        C = coll
        fur = mat('#b06a36', 0.55, coat=0.08)
        dk = mat('#6e3b22', 0.55, coat=0.08)
        tan = mat('#eac89a', 0.55, coat=0.08)
        black = mat('#1b1720', 0.25)
        white = mat('#fffaf0', 0.3)
        red = mat('#d8313f', 0.35)
        gold = mat('#ffc93c', 0.25, metal=0.6)
        maw = mat('#4a0f1c', 0.7, coat=0)
        pink = mat('#ff6f91', 0.3)
        self.root = empty(C, name='dog')
        R = self.root
        box(C, (1.3, 1.2, 1.15), (0, 0.55, 0.82), fur, parent=R, bev=0.16)
        box(C, (0.75, 0.1, 0.7), (0, -0.05, 0.72), tan, parent=R)
        for sx in (-1, 1):
            box(C, (0.36, 0.42, 0.7), (sx * 0.45, 0.1, 0.45), fur, parent=R, bev=0.08)
            box(C, (0.44, 0.62, 0.26), (sx * 0.45, -0.05, 0.13), tan, parent=R, bev=0.08)
        box(C, (1.12, 1.0, 0.2), (0, 0.22, 1.4), red, parent=R)
        box(C, (0.26, 0.08, 0.26), (0, -0.32, 1.3), gold, parent=R, rot=(0, 45, 0))
        self.head = empty(C, (0, 0.05, 2.05), R)
        h = self.head
        box(C, (1.62, 1.14, 1.24), (0, 0, 0), fur, parent=h, bev=0.2, seg=4)
        box(C, (1.04, 0.74, 0.46), (0, -0.78, -0.12), tan, parent=h, bev=0.12)
        box(C, (0.44, 0.24, 0.27), (0, -1.19, 0.05), black, parent=h, bev=0.09)
        box(C, (0.84, 0.5, 0.2), (0, -0.66, -0.4), maw, parent=h)
        for sx in (-1, 1):
            for dx in (0.34, 0.14):
                box(C, (0.11, 0.09, 0.17 if dx > 0.2 else 0.11),
                    (sx * dx, -1.09, -0.38), white, parent=h, bev=0.03)
        self.jaw = empty(C, (0, -0.35, -0.43), h)
        box(C, (0.9, 0.82, 0.2), (0, -0.4, -0.13), tan, parent=self.jaw, bev=0.07)
        box(C, (0.5, 0.66, 0.1), (0, -0.45, 0.0), pink, parent=self.jaw, bev=0.04)
        for sx in (-1, 1):
            box(C, (0.11, 0.1, 0.15), (sx * 0.34, -0.75, 0.04), white, parent=self.jaw, bev=0.03)
        box(C, (0.56, 0.05, 0.56), (0.4, -0.57, 0.22), dk, parent=h)
        self.lids = []
        for sx in (-1, 1):
            box(C, (0.38, 0.1, 0.36), (sx * 0.39, -0.58, 0.22), white, parent=h, bev=0.07)
            box(C, (0.17, 0.08, 0.19), (sx * 0.36, -0.635, 0.19), black, parent=h, bev=0.04)
            box(C, (0.05, 0.03, 0.05), (sx * 0.36 - 0.035, -0.68, 0.24), white, parent=h, bev=0.01)
        self.brows = []
        for sx in (-1, 1):
            br = box(C, (0.52, 0.16, 0.14), (sx * 0.4, -0.63, 0.5), black, parent=h)
            self.brows.append(br)
        self.ears = []
        for sx in (-1, 1):
            e = empty(C, (sx * 0.8, 0.05, 0.5), h)
            box(C, (0.3, 0.56, 0.98), (sx * 0.13, 0, -0.38), dk, parent=e, bev=0.12)
            self.ears.append(e)
        # the lick
        self.lick = empty(C, (0, 0, 0), R)
        self.lick_parts = [box(C, (0.56, 0.3, 0.13), (0, 0, 0), pink, parent=self.lick, bev=0.06)
                           for _ in range(9)]

    def pose(self, pos, turn=0.0, scale=1.0, head=(0, 0, 0), jaw=0.0, ears=0.0, angry=1.0):
        self.root.location = pos
        self.root.rotation_euler = (0, 0, math.radians(turn))
        self.root.scale = (scale,) * 3
        self.head.rotation_euler = tuple(math.radians(a) for a in head)
        self.jaw.rotation_euler = (math.radians(jaw), 0, 0)
        for i, e in enumerate(self.ears):
            sx = -1 if i == 0 else 1
            e.rotation_euler = (0, math.radians(-sx * (8 + ears)), 0)
        for i, br in enumerate(self.brows):
            sx = -1 if i == 0 else 1
            br.rotation_euler = (0, math.radians(-sx * 22 * angry), 0)


class Cat:
    def __init__(self, coll):
        C = coll
        fur = mat('#f79a32', 0.55, coat=0.08)
        stripe = mat('#c4661b', 0.55, coat=0.08)
        white = mat('#fff4e2', 0.55, coat=0.08)
        pink = mat('#ff8aa0', 0.4)
        black = mat('#14111a', 0.3)
        eye = mat('#d7ff4a', 0.4, emit=0.9, name='cateye')
        self.root = empty(C, name='cat')
        R = self.root
        box(C, (0.74, 0.8, 0.66), (0, 0.14, 0.39), fur, parent=R, bev=0.16)
        box(C, (0.42, 0.06, 0.4), (0, -0.27, 0.34), white, parent=R)
        for k in (0.0, 0.26):
            box(C, (0.76, 0.1, 0.12), (0, 0.1 + k, 0.69), stripe, parent=R)
        box(C, (0.2, 0.36, 0.17), (0.21, -0.36, 0.09), white, parent=R)
        # the pushing paw (on the cat's right, screen left)
        self.paw = empty(C, (-0.21, -0.26, 0.34), R)
        self.paw_arm = box(C, (0.19, 0.19, 0.3), (0, 0, -0.13), fur, parent=self.paw)
        self.paw_tip = box(C, (0.22, 0.34, 0.18), (0, -0.08, -0.25), white, parent=self.paw, bev=0.07)
        self.head = empty(C, (0, -0.12, 1.02), R)
        h = self.head
        box(C, (0.92, 0.68, 0.68), (0, 0, 0), fur, parent=h, bev=0.17, seg=4)
        for sx in (-1, 1):
            prism(C, 0.34, 0.16, 0.34, (sx * 0.27, 0, 0.3), fur, parent=h, rot=(0, sx * 12, 0))
            prism(C, 0.18, 0.04, 0.2, (sx * 0.27, -0.09, 0.33), pink, parent=h, rot=(0, sx * 12, 0), bev=0.008)
        for dx in (-0.14, 0, 0.14):
            box(C, (0.07, 0.3, 0.05), (dx, -0.08, 0.34), stripe, parent=h)
        self.pupils, self.lids = [], []
        for sx in (-1, 1):
            box(C, (0.27, 0.05, 0.24), (sx * 0.21, -0.335, 0.06), eye, parent=h, bev=0.05)
            self.pupils.append(box(C, (0.075, 0.03, 0.2), (sx * 0.21, -0.372, 0.06), black, parent=h, bev=0.02))
            lid = empty(C, (sx * 0.21, -0.385, 0.19), h)
            box(C, (0.3, 0.035, 0.26), (0, 0, -0.13), fur, parent=lid, bev=0.01)
            box(C, (0.3, 0.04, 0.035), (0, -0.005, -0.255), black, parent=lid, bev=0.008)
            self.lids.append(lid)
        box(C, (0.4, 0.08, 0.2), (0, -0.34, -0.17), white, parent=h)
        box(C, (0.11, 0.05, 0.07), (0, -0.39, -0.1), pink, parent=h)
        for sx in (-1, 1):
            box(C, (0.1, 0.02, 0.022), (sx * 0.05, -0.386, -0.2), black, parent=h, rot=(0, sx * 25, 0))
            for dz in (-0.12, -0.21):
                box(C, (0.36, 0.012, 0.014), (sx * 0.4, -0.37, dz), white, parent=h,
                    rot=(0, sx * (-8 if dz > -0.15 else 8), 0), bev=0.004, seg=1)
        self.tail = []
        parent = empty(C, (0.26, 0.52, 0.18), R)
        for i in range(6):
            seg = empty(C, (0, 0, 0 if i == 0 else 0.2), parent)
            box(C, (0.16, 0.16, 0.25), (0, 0, 0.1), white if i == 5 else (stripe if i % 2 else fur), parent=seg)
            self.tail.append(seg)
            parent = seg

    def pose(self, pos, turn=0.0, scale=1.0, head=(0, 0, 0), lid=0.0, paw=0.0, sway=0.0, look=0.0):
        """paw: 0 = resting, 1 = fully stretched sideways."""
        self.root.location = pos
        self.root.rotation_euler = (0, 0, math.radians(turn))
        self.root.scale = (scale,) * 3
        self.head.rotation_euler = tuple(math.radians(a) for a in head)
        for l in self.lids:
            l.scale = (1, 1, max(0.02, lid))
        for i, p in enumerate(self.pupils):
            sx = -1 if i == 0 else 1
            p.location.x = sx * 0.21 + look * 0.07
        ext = max(0.0, paw)
        self.paw.rotation_euler = (0, math.radians(88 * min(1, ext * 1.6)), 0)
        length = 1 + ext * 1.35
        self.paw_arm.scale = (1, 1, length)
        self.paw_arm.location.z = -0.13 * length
        self.paw_tip.location.z = -0.25 - 0.3 * (length - 1)
        for i, t in enumerate(self.tail):
            base = 62 if i == 0 else -13
            t.rotation_euler = (math.radians(-base * 0.6 if i == 0 else 0),
                                math.radians(base if i == 0 else 9 * math.sin(sway - i * 0.7) - 8), 0)


class Kid:
    def __init__(self, coll):
        C = coll
        skin = mat('#f6b98c', 0.55, coat=0.05)
        hair = mat('#5b3020', 0.55, coat=0.1)
        pj = mat('#4f74e0', 0.6, coat=0.05)
        pj2 = mat('#3a57b5', 0.6, coat=0.05)
        star = mat('#ffd93d', 0.4, emit=0.35)
        white = mat('#fff6f2', 0.6)
        pink = mat('#ff8fa6', 0.55)
        dark = mat('#231a2a', 0.2)
        maw = mat('#7a1f33', 0.6)
        self.root = empty(C, name='kid')
        R = self.root
        for sx in (-1, 1):
            box(C, (0.3, 0.32, 0.6), (sx * 0.21, 0, 0.47), pj2, parent=R)
            box(C, (0.38, 0.54, 0.24), (sx * 0.23, -0.1, 0.12), white, parent=R, bev=0.1)
            for dx in (-0.08, 0.08):
                box(C, (0.08, 0.06, 0.2), (sx * 0.23 + dx, -0.24, 0.31), white, parent=R, rot=(-15, dx * 150, 0))
                box(C, (0.035, 0.02, 0.12), (sx * 0.23 + dx, -0.275, 0.31), pink, parent=R, rot=(-15, dx * 150, 0))
            for dx in (-0.07, 0.07):
                box(C, (0.045, 0.02, 0.045), (sx * 0.23 + dx, -0.375, 0.15), dark, parent=R)
        self.torso = empty(C, (0, 0, 0.74), R)
        t = self.torso
        box(C, (0.88, 0.6, 0.86), (0, 0, 0.42), pj, parent=t, bev=0.14)
        for (x, z) in [(-0.26, 0.6), (0.24, 0.45), (-0.12, 0.2), (0.3, 0.17), (0.12, 0.68)]:
            box(C, (0.09, 0.02, 0.09), (x, -0.305, z), star, parent=t, rot=(0, 45, 0))
            box(C, (0.09, 0.022, 0.09), (x, -0.306, z), star, parent=t)
        self.head = empty(C, (0, 0, 1.32), t)
        h = self.head
        box(C, (1.1, 0.92, 0.94), (0, 0, 0), skin, parent=h, bev=0.22, seg=4)
        box(C, (1.18, 0.98, 0.3), (0, 0.02, 0.44), hair, parent=h, bev=0.12)
        box(C, (1.18, 0.32, 0.8), (0, 0.38, 0.05), hair, parent=h, bev=0.12)
        for x, z, s, r in [(-0.36, 0.3, .26, 10), (-0.1, 0.34, .24, -8), (0.3, 0.32, .2, 14)]:
            box(C, (s, 0.18, s), (x, -0.42, z), hair, parent=h, rot=(0, r, 0), bev=0.07)
        box(C, (0.18, 0.18, 0.34), (0.12, 0.05, 0.7), hair, parent=h, rot=(0, 28, 0), bev=0.07)
        self.eyes_open, self.eyes_happy = [], []
        for sx in (-1, 1):
            a = box(C, (0.15, 0.06, 0.2), (sx * 0.23, -0.465, 0.01), dark, parent=h, bev=0.05)
            b_ = box(C, (0.055, 0.02, 0.06), (sx * 0.23 - 0.02, -0.5, 0.06), white, parent=h, bev=0.015)
            self.eyes_open += [a, b_]
            for d in (-1, 1):
                self.eyes_happy.append(box(C, (0.13, 0.05, 0.055), (sx * 0.23 + d * 0.045, -0.47, 0.02), dark,
                                           parent=h, rot=(0, d * 38, 0), bev=0.02))
            box(C, (0.18, 0.03, 0.1), (sx * 0.37, -0.458, -0.16), pink, parent=h)
        self.brows = [box(C, (0.2, 0.04, 0.05), (sx * 0.23, -0.47, 0.19), hair, parent=h) for sx in (-1, 1)]
        self.mouth = box(C, (0.26, 0.05, 0.1), (0, -0.462, -0.24), maw, parent=h, bev=0.03)
        self.arms = []
        for sx in (-1, 1):
            s = empty(C, (sx * 0.54, 0, 0.68), t)
            box(C, (0.24, 0.27, 0.56), (sx * 0.03, 0, -0.24), pj, parent=s, bev=0.08)
            box(C, (0.23, 0.25, 0.22), (sx * 0.03, 0, -0.6), skin, parent=s, bev=0.07)
            self.arms.append(s)

    def pose(self, pos, turn=0.0, scale=0.92, arms=(0, 0), splay=(6, 6), head=(0, 0, 0),
             happy=False, mouth=1.0, squash=0.0, lean=0.0):
        self.root.location = pos
        self.root.rotation_euler = (0, 0, math.radians(turn))
        self.root.scale = (scale,) * 3
        self.torso.scale = (1 + squash * .5, 1 + squash * .5, 1 - squash)
        self.torso.rotation_euler = (math.radians(lean), 0, 0)
        self.head.rotation_euler = tuple(math.radians(a) for a in head)
        for i, s in enumerate(self.arms):
            sx = -1 if i == 0 else 1
            s.rotation_euler = (math.radians(-arms[i]), math.radians(-sx * splay[i]), 0)
        for o in self.eyes_open:
            show(o, not happy)
        for o in self.eyes_happy:
            show(o, happy)
        self.mouth.scale = (1, 1, mouth)


# ---------------------------------------------------------------- scenery

def bush(C, pos, rng, s=1.0, col=('#2f7d5b', '#3c9668', '#276b52')):
    for i in range(6):
        sz = s * rng.uniform(0.35, 0.62)
        box(C, (sz, sz, sz), (pos[0] + rng.uniform(-.4, .4) * s, pos[1] + rng.uniform(-.2, .2) * s,
                              pos[2] + sz / 2 + rng.uniform(0, .15) * s), mat(col[i % 3], 0.6, coat=0.05),
            rot=(0, 0, rng.uniform(-20, 20)), bev=sz * .12)


def tree(C, pos, rng, s=1.0):
    x, y, z = pos
    box(C, (0.34 * s, 0.34 * s, 1.3 * s), (x, y, z + 0.65 * s), mat('#6d4630', 0.7))
    cols = ['#2c7357', '#368a66', '#245f4d']
    for i, (dx, dy, dz, sz) in enumerate([(0, 0, 1.7, 1.35), (-.55, 0, 1.5, .8), (.55, .1, 1.55, .85),
                                          (.1, 0, 2.55, .9), (-.3, -.3, 2.2, .7)]):
        box(C, (sz * s, sz * s, sz * s), (x + dx * s, y + dy * s, z + dz * s), mat(cols[i % 3], 0.6, coat=0.05),
            bev=0.11 * s)


def lamp(C, pos, power=140, arm=0.6):
    x, y, z = pos
    pole = mat('#23284a', 0.35, metal=0.4)
    box(C, (0.34, 0.34, 0.22), (x, y, z + 0.11), pole)
    cyl(C, 0.07, 3.5, (x, y, z + 1.75), pole, verts=8)
    box(C, (abs(arm) + 0.1, 0.1, 0.1), (x + arm / 2, y, z + 3.5), pole)
    box(C, (0.46, 0.46, 0.14), (x + arm, y, z + 3.45), pole)
    box(C, (0.32, 0.32, 0.22), (x + arm, y, z + 3.27), mat('#ffd98a', 0.4, emit=7))
    if power:
        point_light(C, (x + arm, y - 0.1, z + 3.0), '#ffc978', power, radius=0.3)


def fence(C, x0, x1, y, z=0.0):
    m = mat('#cdd3ee', 0.5)
    x = x0
    while x <= x1:
        box(C, (0.16, 0.1, 0.8), (x, y, z + 0.4), m)
        prism(C, 0.16, 0.1, 0.13, (x, y, z + 0.8), m, bev=0.012)
        x += 0.36
    box(C, (x1 - x0 + 0.2, 0.06, 0.1), ((x0 + x1) / 2, y + 0.07, z + 0.55), m)


def ground(C, ox, rng, y_house=2.5, road=True):
    box(C, (60, 90, 0.3), (ox, 20, -0.2), mat('#1f4a47', 0.8, coat=0))
    cols = ['#7880a6', '#6f779e', '#848cb0']
    y = -3.4
    while y < y_house:
        x = -7.0
        while x < 7.0:
            box(C, (0.96, 0.96, 0.12), (ox + x + 0.5, y + 0.5, -0.04), mat(cols[rng.randrange(3)], 0.55, coat=0.1),
                bev=0.035, seg=2)
            x += 1.0
        y += 1.0
    if road:
        box(C, (30, 0.28, 0.16), (ox, -3.55, -0.02), mat('#b9bfdd', 0.5))
        box(C, (30, 6, 0.1), (ox, -6.7, -0.07), mat('#2c3054', 0.6, coat=0.1))
        for i in range(-6, 7):
            box(C, (1.0, 0.18, 0.02), (ox + i * 2.0, -5.3, -0.015), mat('#ffd35a', 0.5, emit=0.25), bev=0.008)


def window(C, pos, w, h, lit='#ffc766', strength=1.5, trim='#f2ecdf'):
    x, y, z = pos
    t = mat(trim, 0.45)
    box(C, (w + 0.22, 0.16, h + 0.22), (x, y, z), t)
    glass = mat(lit, 0.3, emit=strength) if lit else mat('#141a38', 0.1, coat=0.8)
    box(C, (w, 0.08, h), (x, y - 0.06, z), glass, bev=0.02)
    box(C, (0.08, 0.06, h), (x, y - 0.11, z), t)
    box(C, (w, 0.06, 0.08), (x, y - 0.11, z), t)
    box(C, (w + 0.34, 0.3, 0.12), (x, y - 0.08, z - h / 2 - 0.14), t)


class House:
    """Front-facing house with an opening door. Front wall plane is at y; door centred on x."""

    def __init__(self, C, x, y, wall, roof, door, number, porch=0.0, warm=False, seed=0):
        rng = random.Random(seed)
        self.x, self.y, self.porch = x, y, porch
        W = mat(wall, 0.55, coat=0.1)
        trim = mat('#f2ecdf', 0.45)
        rf = mat(roof, 0.4)
        dr = mat(door, 0.35)
        H = porch + 4.3
        DW, DH = 1.8, 3.0
        side = (6.4 - DW) / 2
        for sx in (-1, 1):
            box(C, (side, 0.5, H), (x + sx * (DW / 2 + side / 2), y + 0.25, H / 2), W, bev=0.03)
            # horizontal plank lines
            k = 0.55
            while k < H - 0.2:
                box(C, (side - 0.06, 0.03, 0.04), (x + sx * (DW / 2 + side / 2), y - 0.004, k),
                    mat(wall, 0.7, coat=0, name=wall + 'line%d' % (k * 10)), bev=0.008, seg=1)
                k += 0.55
        box(C, (DW, 0.5, H - porch - DH), (x, y + 0.25, porch + DH + (H - porch - DH) / 2), W, bev=0.02)
        if porch > 0:
            box(C, (DW, 0.5, porch), (x, y + 0.25, porch / 2), W, bev=0.02)
        # interior
        inner = mat('#ffb765', 0.8, emit=1.1) if warm else mat('#05050c', 0.95, coat=0)
        dim = mat('#c9774a', 0.8, coat=0) if warm else mat('#07070f', 0.95, coat=0)
        box(C, (3.0, 0.2, 3.6), (x, y + 2.4, porch + 1.6), inner, bev=0.01)
        for sx in (-1, 1):
            box(C, (0.2, 2.0, 3.4), (x + sx * 1.35, y + 1.4, porch + 1.6), dim, bev=0.01)
        box(C, (3.0, 2.0, 0.2), (x, y + 1.4, porch + 3.3), dim, bev=0.01)
        box(C, (3.0, 2.0, 0.1), (x, y + 1.4, porch - 0.06), dim, bev=0.01)
        self.inner_light = point_light(C, (x, y + 1.2, porch + 2.4), '#ffb25c', 0.0, radius=0.4)
        # door frame
        for sx in (-1, 1):
            box(C, (0.2, 0.64, DH + 0.1), (x + sx * (DW / 2 + 0.07), y + 0.22, porch + DH / 2), trim)
        box(C, (DW + 0.5, 0.66, 0.2), (x, y + 0.21, porch + DH + 0.08), trim)
        self.door = empty(C, (x - DW / 2 + 0.02, y + 0.2, porch), None)
        d = self.door
        box(C, (DW - 0.06, 0.13, DH - 0.04), (DW / 2 - 0.02, 0, DH / 2), dr, parent=d, bev=0.035)
        for zz, hh in ((0.72, 0.95), (2.1, 1.25)):
            box(C, (DW - 0.55, 0.05, hh), (DW / 2 - 0.02, -0.075, zz), dr, parent=d, bev=0.04)
        ball(C, 0.085, (DW - 0.25, -0.14, 1.38), mat('#ffd36a', 0.2, metal=0.8), parent=d)
        # number plaque
        pz = porch + DH + 0.72
        wide = 1.0 + 0.55 * (len(number) - 1)
        box(C, (wide + 0.16, 0.1, 1.0), (x, y - 0.04, pz), trim)
        box(C, (wide, 0.1, 0.84), (x, y - 0.075, pz), mat('#1c2048', 0.35))
        self.number_mat = mat('#ffe27a', 0.4, emit=2.6, name='num' + number)
        pixel_text(C, number, 0.095, (x, y - 0.14, pz), self.number_mat, depth=0.05)
        self.plaque = (x, y - 0.14, pz)
        # windows
        for sx in (-1, 1):
            window(C, (x + sx * 2.15, y - 0.03, porch + 1.75), 0.85, 1.05,
                   lit='#ffc766' if (sx < 0) == (seed % 2 == 0) else None)
            box(C, (1.15, 0.3, 0.22), (x + sx * 2.15, y - 0.2, porch + 0.88), mat('#8a4b3a', 0.6))
            for k in range(5):
                box(C, (0.17, 0.17, 0.17), (x + sx * 2.15 - 0.42 + 0.21 * k, y - 0.22, porch + 1.05 + 0.03 * (k % 2)),
                    mat(['#ff6f91', '#ffd35a', '#3c9668'][k % 3], 0.5), rot=(20, 30, 15))
        # porch lamp + doorbell
        lx = x - 1.3
        box(C, (0.2, 0.14, 0.08), (lx, y - 0.08, porch + 2.55), mat('#23284a', 0.3, metal=0.5))
        box(C, (0.18, 0.16, 0.24), (lx, y - 0.1, porch + 2.38), mat('#ffd98a', 0.4, emit=6))
        self.lamp = point_light(C, (lx + 0.05, y - 0.55, porch + 2.4), '#ffbf6e', 45.0, radius=0.25)
        bx = x - 1.24
        self.bell_pos = (bx, y - 0.06, porch + 1.28)
        box(C, (0.24, 0.08, 0.34), (bx, y - 0.04, porch + 1.28), mat('#d9a441', 0.3, metal=0.7))
        self.bell_mat = mat('#ff5a5a', 0.4, emit=1.0, name='bell%s' % number)
        self.bell = cyl(C, 0.07, 0.08, (bx, y - 0.1, porch + 1.28), self.bell_mat, rot=(90, 0, 0), verts=12, bev=0.015)
        # porch
        if porch > 0:
            stone = mat('#a9a4c4', 0.6, coat=0.1)
            box(C, (3.7, 1.7, porch), (x, y - 0.85, porch / 2), stone, bev=0.06)
            box(C, (3.8, 1.8, 0.14), (x, y - 0.87, porch - 0.06), mat('#d7d2ea', 0.55), bev=0.05)
            n = int(round(porch / 0.4))
            for i in range(1, n):
                hh = porch - i * porch / n
                box(C, (1.9, 0.4, hh), (x + 0.4, y - 1.7 - 0.4 * (i - 0.5), hh / 2), stone, bev=0.05)
        else:
            box(C, (2.2, 0.6, 0.1), (x, y - 0.3, 0.03), mat('#d7d2ea', 0.55))
        # eaves + stepped roof
        box(C, (7.0, 1.5, 0.24), (x, y + 0.35, H + 0.1), trim)
        for i in range(6):
            box(C, (6.8 - i * 1.15, 2.4, 0.42), (x, y + 0.95, H + 0.42 + i * 0.41), rf, bev=0.07)
        box(C, (0.6, 0.6, 1.5), (x + 2.0, y + 1.2, H + 1.5), mat('#8b4a55', 0.6))
        box(C, (0.74, 0.74, 0.18), (x + 2.0, y + 1.2, H + 2.3), trim)

    def open(self, deg):
        self.door.rotation_euler = (0, 0, math.radians(deg))


def side_house(C, x, y, wall, roof, rng, face):
    """Simpler house for the street corridor; `face` = +1 faces +X, -1 faces -X."""
    h = rng.uniform(2.6, 3.6)
    W = mat(wall, 0.6, coat=0.1)
    box(C, (2.6, 3.0, h), (x, y, h / 2), W, bev=0.08)
    for i in range(4):
        box(C, (3.0 - i * 0.75, 3.3, 0.36), (x, y, h + 0.18 + i * 0.35), mat(roof, 0.4), bev=0.06)
    fx = x + face * 1.32
    trim = mat('#f2ecdf', 0.45)
    for dy, dz in [(-0.8, 1.55), (0.8, 1.55)]:
        lit = rng.random() < 0.65
        box(C, (0.1, 0.82, 0.92), (fx, y + dy, dz), trim)
        box(C, (0.08, 0.66, 0.76), (fx + face * 0.04, y + dy, dz),
            mat('#ffc766', 0.3, emit=1.4) if lit else mat('#141a38', 0.1, coat=0.8), bev=0.02)
        box(C, (0.06, 0.06, 0.76), (fx + face * 0.075, y + dy, dz), trim)
    box(C, (0.1, 0.6, 1.3), (fx, y, 0.65), mat('#4a3560', 0.4))
    # front-facing gable window so the corridor reads from the camera
    window(C, (x, y - 1.52, 1.7), 0.8, 0.8, lit='#ffc766' if rng.random() < 0.7 else None)


def street_set(C):
    """Long road running away from the camera. Used for the opening and the launch."""
    rng = random.Random(7)
    box(C, (80, 110, 0.3), (0, 30, -0.2), mat('#1f4a47', 0.8, coat=0))
    box(C, (4.6, 70, 0.1), (0, 25, -0.06), mat('#2c3054', 0.55, coat=0.15))
    for i in range(34):
        box(C, (0.16, 0.9, 0.02), (0, -8 + i * 2.1, 0.0), mat('#ffd35a', 0.5, emit=0.3), bev=0.008)
    cols = ['#7880a6', '#6f779e', '#848cb0']
    for sx in (-1, 1):
        for j in range(46):
            for k in range(2):
                box(C, (0.96, 0.96, 0.14), (sx * (2.85 + k), -9 + j, -0.03), mat(cols[rng.randrange(3)], 0.55), bev=0.035, seg=2)
        box(C, (0.2, 60, 0.18), (sx * 2.3, 20, -0.01), mat('#b9bfdd', 0.5))
    walls = ['#c8655a', '#4fa3a5', '#d9a04e', '#7d6bb8', '#5d86c4', '#b35d87']
    roofs = ['#3b3660', '#7a3b55', '#2f4a6b', '#57406e']
    for sx in (-1, 1):
        y = 4.5 if sx < 0 else 6.0
        i = 0 if sx < 0 else 3
        while y < 40:
            side_house(C, sx * 6.1, y, walls[i % len(walls)], roofs[(i + sx) % len(roofs)], rng, -sx)
            y += 4.6
            i += 1
        for yy in (3.5, 12.0, 21.0, 30.0):
            lamp(C, (sx * 3.95, yy + (1.8 if sx > 0 else 0), 0), power=110 if yy < 15 else 0, arm=-sx * 0.6)
        for yy in (1.2, 9.5, 17.5):
            bush(C, (sx * 4.3, yy, 0), rng, 1.0)
        tree(C, (sx * 4.7, -0.3, 0), rng, 1.05)
    for i in range(14):
        tree(C, (rng.uniform(-9, 9), rng.uniform(42, 50), 0), rng, rng.uniform(1.0, 1.8))
    # toy clouds high above the town
    cm = mat('#8d93c9', 0.75, coat=0, name='cloud')
    for k, (cx, cy, cz, s) in enumerate([(-4.5, 5, 13.5, 1.1), (4.6, 7, 17.5, 1.25), (-3.8, 8, 22.5, 1.0),
                                          (5.0, 6, 27.0, 0.9), (-5.2, 9, 32.0, 1.2), (3.0, 14, 12.0, 1.0),
                                          (-6.0, 18, 19.0, 1.4)]):
        for dx, dz, w, h in [(0, 0, 2.2, .8), (-1.2, -.1, 1.2, .55), (1.3, -.05, 1.3, .6), (.15, .55, 1.2, .6)]:
            box(C, (w * s, 1.0 * s, h * s), (cx + dx * s, cy + abs(dx) * .15, cz + dz * s), cm, bev=0.2 * s, seg=3)


def dog_set(C, x):
    rng = random.Random(11)
    ground(C, x, rng)
    house = House(C, x, 2.5, '#c65f57', '#3b3660', '#2f5d8a', '6', seed=2)
    bush(C, (x - 3.0, 1.9, 0), rng, 1.1)
    bush(C, (x + 2.9, 1.9, 0), rng, 1.2)
    fence(C, x - 7.0, x - 3.7, 1.0)
    fence(C, x + 3.6, x + 7.0, 1.0)
    tree(C, (x - 5.0, 3.0, 0), rng, 1.4)
    tree(C, (x + 5.0, 3.5, 0), rng, 1.3)
    # BEWARE-style bone and bowl: a hint for sharp eyes
    bm = mat('#f4ead2', 0.5)
    box(C, (0.55, 0.14, 0.12), (x + 1.95, 0.6, 0.08), bm, rot=(0, 0, 25))
    for dx, dy in [(-.26, -.2), (-.3, -.03), (.26, .2), (.3, .03)]:
        ball(C, 0.1, (x + 1.95 + dx, 0.6 + dy, 0.09), bm, sub=2)
    cyl(C, 0.36, 0.22, (x + 2.4, 1.5, 0.11), mat('#d8313f', 0.35), r2=0.28, verts=14)
    return house


def cat_set(C, x):
    rng = random.Random(23)
    ground(C, x, rng)
    house = House(C, x, 2.5, '#3f9a9c', '#7a3b55', '#e0704a', '99', porch=1.2, seed=3)
    bush(C, (x + 2.9, 1.7, 0), rng, 1.2)
    bush(C, (x - 3.3, 2.0, 0), rng, 0.9)
    fence(C, x - 7.0, x - 3.9, 1.0)
    tree(C, (x + 5.0, 3.2, 0), rng, 1.4)
    tree(C, (x - 5.4, 3.5, 0), rng, 1.3)
    cyl(C, 0.3, 0.5, (x + 1.55, 1.25, 1.45), mat('#c26a45', 0.6), r2=0.36, verts=14)
    bush(C, (x + 1.55, 1.25, 1.65), rng, 0.55)
    # puddle
    water = mat('#86c4ff', 0.04, metal=0.45, coat=1.0, name='water')
    wb = water.node_tree.nodes['Principled BSDF']
    wb.inputs['Emission Color'].default_value = (*srgb('#3f7fe0'), 1)
    wb.inputs['Emission Strength'].default_value = 0.35
    for dx, dy, r in [(0, 0, 0.78), (-0.5, 0.15, 0.45), (0.45, -0.2, 0.5)]:
        cyl(C, r, 0.03, (x - 1.35 + dx, 0.05 + dy, 0.025 + 0.002 * r), water, verts=28, bev=0.008)
    return house


def home_set(C, x):
    rng = random.Random(31)
    ground(C, x, rng)
    house = House(C, x, 2.5, '#e6ab48', '#57406e', '#c9404f', '9', warm=True, seed=4)
    bush(C, (x - 3.1, 1.9, 0), rng, 1.1, ('#3c9668', '#46a873', '#2f7d5b'))
    bush(C, (x + 3.0, 1.9, 0), rng, 1.1)
    fence(C, x - 7.0, x - 3.7, 0.8)
    fence(C, x + 3.6, x + 7.0, 0.8)
    tree(C, (x - 5.0, 3.0, 0), rng, 1.3)
    tree(C, (x + 5.2, 3.2, 0), rng, 1.5)
    # string lights under the eaves
    cols = ['#ff5d7a', '#ffd35a', '#62e8ff', '#7dff8c']
    for i in range(23):
        xx = x - 3.1 + i * 0.28
        zz = 4.22 - 0.16 * abs(math.sin(i * math.pi / 5.5))
        box(C, (0.1, 0.1, 0.14), (xx, 2.0, zz), mat(cols[i % 4], 0.3, emit=4), rot=(0, 20, 0))
    return house


def backdrop(C):
    """Moon, stars and a far skyline. Children of one empty so it can follow the active set."""
    rng = random.Random(5)
    root = empty(C, name='backdrop')
    # voxel moon
    mm = mat('#fff1c4', 0.6, emit=2.0)
    cr = mat('#e8cf92', 0.6, emit=1.25)
    R, s = 5, 0.56
    moon = empty(C, (0, 0, 0), root, name='moon')
    craters = {(-2, 1), (-1, 1), (-2, 2), (2, -2), (1, 3), (2, -1), (-3, -2)}
    for i in range(-R, R + 1):
        for k in range(-R, R + 1):
            if i * i + k * k <= R * R + 1:
                box(C, (s * 1.02, s, s * 1.02), (i * s, 0, k * s), cr if (i, k) in craters else mm,
                    parent=moon, bev=0.04, seg=1)
    # stars
    sm = mat('#dfe8ff', 0.5, emit=4.0, name='star')
    sm2 = mat('#ffe9b0', 0.5, emit=3.0, name='star2')
    for i in range(420):
        sz = rng.choice([0.07, 0.09, 0.11, 0.17])
        box(C, (sz, sz, sz), (rng.uniform(-34, 34), 56 + rng.uniform(-2, 2), rng.uniform(5, 75)),
            sm if rng.random() < 0.8 else sm2, parent=root, rot=(0, 45, 0), bev=0.0 + sz * .1, seg=1)
    # skyline
    wins = mat('#ffcf7a', 0.5, emit=1.1, name='farwin')
    x = -30.0
    while x < 30:
        w = rng.uniform(2.0, 4.0)
        h = rng.uniform(2.0, 6.5)
        box(C, (w, 1.0, h), (x + w / 2, 47, h / 2), mat('#232858', 0.8, coat=0), parent=root, bev=0.1)
        zz = 1.0
        while zz < h - 0.4:
            xx = x + 0.5
            while xx < x + w - 0.3:
                if rng.random() < 0.28:
                    box(C, (0.3, 0.06, 0.4), (xx, 46.45, zz), wins, parent=root, bev=0.01, seg=1)
                xx += 0.7
            zz += 0.9
        x += w + rng.uniform(0.1, 0.8)
    return root, moon
