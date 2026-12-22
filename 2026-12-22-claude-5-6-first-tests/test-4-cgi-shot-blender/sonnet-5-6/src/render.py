"""Render frames of shot.blend, skipping ones already on disk, logging seconds per frame.

    blender -b shot.blend --python src/render.py -- --out frames [--frames 1-240] [--scale 100] [--samples N]
"""
import argparse
import os
import sys
import time

import bpy

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="frames")
ap.add_argument("--frames", default="1-240")
ap.add_argument("--scale", type=int, default=100)
ap.add_argument("--samples", type=int, default=0)
ap.add_argument("--force", action="store_true")
a = ap.parse_args(argv)

frames = []
for part in a.frames.split(","):
    lo, _, hi = part.partition("-")
    frames.extend(range(int(lo), int(hi or lo) + 1))

sc = bpy.context.scene
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == 'OPTIX'
sc.cycles.device = 'GPU'
sc.render.resolution_percentage = a.scale
if a.samples:
    sc.cycles.samples = a.samples
os.makedirs(a.out, exist_ok=True)
start = time.time()
for f in frames:
    path = os.path.abspath(os.path.join(a.out, "f%04d.png" % f))
    if os.path.exists(path) and not a.force:
        continue
    t = time.time()
    sc.frame_set(f)
    sc.render.filepath = path + ".tmp.png"
    bpy.ops.render.render(write_still=True)
    os.replace(path + ".tmp.png", path)
    print("FRAME %d %.2fs total %.0fs" % (f, time.time() - t, time.time() - start), flush=True)
print("RENDER DONE %.0fs" % (time.time() - start), flush=True)
