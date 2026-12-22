"""Render frames:  blender -b --factory-startup -P src/render.py -- OUTDIR FRAMES [preview]
FRAMES is 'a-b', 'a,b,c' or 'a-b:step'. Add 'resume' to skip frames already on disk."""
import sys, os, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
from bpy_extras.object_utils import world_to_camera_view
import timeline as T

args = sys.argv[sys.argv.index('--') + 1:]
outdir, spec = os.path.abspath(args[0]), args[1]
preview = 'preview' in args[2:]


def frames(s):
    out = []
    for part in s.split(','):
        step = 1
        if ':' in part:
            part, step = part.split(':')
            step = int(step)
        if '-' in part:
            a, b = map(int, part.split('-'))
            out += list(range(a, b + 1, step))
        else:
            out.append(int(part))
    return out


bpy.ops.wm.read_factory_settings(use_empty=True)
from scenes import Show

t0 = time.time()
show_ = Show()
sc = bpy.context.scene
r = sc.render
r.engine = 'CYCLES'
r.resolution_x, r.resolution_y = T.W, T.H
r.resolution_percentage = 33 if preview else 100
r.fps = T.FPS
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == 'OPTIX'
c = sc.cycles
c.device = 'GPU'
c.samples = 12 if preview else 28
c.use_adaptive_sampling = True
c.adaptive_threshold = 0.05 if preview else 0.03
c.use_denoising = True
c.denoiser = 'OPENIMAGEDENOISE'
c.denoising_use_gpu = True
c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
c.max_bounces = 5
c.diffuse_bounces = 3
c.glossy_bounces = 3
c.sample_clamp_indirect = 6.0
c.seed = 7
r.use_persistent_data = False  # stale-shader glitches blacked out materials after set changes
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGB'
r.image_settings.compression = 15
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.view_settings.exposure = 0.35
os.makedirs(outdir, exist_ok=True)
print('BUILD %.1fs objects=%d' % (time.time() - t0, len(bpy.data.objects)), flush=True)

for f in frames(spec):
    if 'resume' in args[2:] and os.path.exists(os.path.join(outdir, 'f%04d.png' % f)):
        continue
    t = time.time()
    anchors = show_.update(f)
    sc.frame_set(f)
    bpy.context.view_layer.update()
    proj = {}
    for k, p in anchors.items():
        v = world_to_camera_view(sc, show_.camera, p)
        proj[k] = [round(v.x * T.W, 1), round((1 - v.y) * T.H, 1), round(v.z, 2)]
    with open(os.path.join(outdir, 'a%04d.json' % f), 'w') as fh:
        json.dump(proj, fh)
    # render to a temporary name so an interrupted run never leaves a half-written frame
    r.filepath = os.path.join(outdir, 'tmp%04d.png' % f)
    bpy.ops.render.render(write_still=True)
    os.replace(r.filepath, os.path.join(outdir, 'f%04d.png' % f))
    print('FRAME %d %.2fs' % (f, time.time() - t), flush=True)
