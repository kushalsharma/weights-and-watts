"""blender -b --python render.py -- <set> <outdir> <frames: a:b[:step] or list> [scale] [samples]"""
import sys, os, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bl, importlib
a = sys.argv[sys.argv.index('--')+1:]; name, out, fr = a[:3]; scale = int(a[3]) if len(a) > 3 else 100; spp = int(a[4]) if len(a) > 4 else 48
frames = [int(x) for x in fr.split(',')] if ':' not in fr else list(range(*[int(x) for x in fr.split(':')]))
os.makedirs(out, exist_ok=True); sc = bl.reset(spp, scale); S = importlib.import_module('set_'+name); st = S.build(); t0 = time.time(); n = 0
for f in frames:
    p = f'{out}/{f:04d}.png'
    if os.path.exists(p) and os.path.getsize(p) > 1000 and '--force' not in a: continue
    S.update(st, f/30)
    if hasattr(S, 'anchors'): json.dump(S.anchors(st, f/30), open(p[:-4]+'.json', 'w'))
    sc.render.filepath = p+'.tmp.png'; bpy.ops.render.render(write_still=True); os.replace(p+'.tmp.png', p); n += 1
    if n % 20 == 1: print('FRAME', f, round((time.time()-t0)/n, 2), 's/frame', flush=True)
print('DONE', name, n, round(time.time()-t0, 1))
