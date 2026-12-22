"""Build the whole shot from nothing and save shot.blend (+ events.json for the sound pass).

    blender -b --factory-startup --python src/build.py
"""
import json
import math
import os
import sys
import time

import bpy

SRC = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SRC)
sys.path.insert(0, SRC)
sys.dont_write_bytecode = True

import environment, robot, plant, water, effects, scene  # noqa: E402
from util import NFRAMES, FPS  # noqa: E402


def events(perf, pl, w):
    """Everything the soundtrack needs, measured from the finished animation."""
    pos = []
    for f in range(1, NFRAMES + 1):
        P = perf.pose(f)
        pos.append(P)

    def speed(name, i):
        if i == 0:
            return 0.0, 0.0
        a, b = pos[i - 1][name], pos[i][name]
        return ((b.translation - a.translation).length * FPS,
                a.to_quaternion().rotation_difference(b.to_quaternion()).angle * FPS)

    servo = {}
    for key, names in (('head', ('head',)), ('arm', ('foreL', 'upperL', 'can')), ('body', ('torso', 'thighL', 'thighR')),
                       ('lid', ('lidup', 'lidlo'))):
        out = []
        for i in range(NFRAMES):
            tot = 0.0
            for nm in names:
                v, a = speed(nm, i)
                tot += v * 6.0 + a * 0.45
            if key == 'lid' and i:
                tot = max(0.0, speed('lidup', i)[1] - speed('head', i)[1]) * 0.3
            out.append(tot / len(names))
        servo[key] = out
    pan = lambda x: max(-0.8, min(0.8, x * 2.2))
    return {
        'fps': FPS, 'frames': NFRAMES,
        'steps': [[s[2], 1.0 if i < 3 else 0.7, pan(pos[s[2] - 1]['foot' + s[0]].translation.x)]
                  for i, s in enumerate(robot.STEPS)],
        'thumps': [[207, 0.35, -0.2], [222, 0.4, -0.2]],
        'servo': servo,
        'flow': [water.FLOW(f) for f in range(1, NFRAMES + 1)],
        'drops': [[round(t, 4), leaf, pan(p.x)] for t, p, leaf in w.impacts],
        'blinks': [66, 150, 213],
        'chirps': [[74, 'notice'], [220, 'happy']],
        'bloom': [184, 232],
    }


def main():
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    environment.build()
    perf, parts = robot.build()
    pl = plant.Plant()
    w = water.Water(perf, pl)
    hits = w.simulate()
    pl.animate_leaves(hits)
    pl.animate_flower()
    w.build()
    pl.wet_beads(hits, w.mat)
    effects.build()
    scene.setup()
    with open(os.path.join(ROOT, "events.json"), "w") as fh:
        json.dump(events(perf, pl, w), fh)
    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "shot.blend"), compress=True)
    print("BUILD OK: %.1fs, %d objects, %d drops, %d impacts" %
          (time.time() - t0, len(bpy.data.objects), len(w.drops), len(w.impacts)))


main()
