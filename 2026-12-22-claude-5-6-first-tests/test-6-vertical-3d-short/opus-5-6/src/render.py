"""blender -b -P render.py -- <shot> <outdir> <scale%> <samples> [f0 f1 step]"""
import sys, os, time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy
a=sys.argv[sys.argv.index('--')+1:]; shot,out,pct,spp=a[0],a[1],int(a[2]),int(a[3])
import timing, street, shots
from kit import Recorder
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; t0=time.time()
st=street.build(); cam=shots.Cam(); up,anim,extra=getattr(shots,shot)(cam,st)
g0,n=timing.SHOTS[shot]; f0,f1,step=(int(x) for x in a[4:7]) if len(a)>=7 else (0,n-1,1); f1=min(f1,n-1)
rec=Recorder(); anim=list(dict.fromkeys(anim+[cam.o])); ex=extra+cam.extra
for f in range(-1,n+2): up(f); rec.capture(f+10,anim,ex)
rec.bake()
sc.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
for d in p.devices: d.use=(d.type=='OPTIX')
c=sc.cycles; c.device='GPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.05; c.adaptive_min_samples=min(16,spp)
c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_use_gpu=True; c.denoising_input_passes='RGB_ALBEDO_NORMAL'; c.denoising_prefilter='ACCURATE'
c.use_light_tree=False; c.max_bounces=4; c.diffuse_bounces=3; c.glossy_bounces=3; c.transparent_max_bounces=8; c.sample_clamp_indirect=4; c.caustics_reflective=False; c.caustics_refractive=False; c.blur_glossy=.5; c.seed=0; c.use_animated_seed=True
# distant decorations are visible but are not sampled as light sources (same picture, faster)
for o in bpy.data.objects:
    if o.type=='MESH' and o.name.split('.')[0] in ('stars','skw','moon','moonc'):
        m=o.data.materials[0].copy(); m.cycles.emission_sampling='NONE'; o.data.materials[0]=m
r=sc.render; r.resolution_x,r.resolution_y=1080,1920; r.resolution_percentage=pct; r.fps=30; r.use_persistent_data=True
r.use_motion_blur=pct>=50; r.motion_blur_shutter=.35; r.motion_blur_position='START'
sc.view_settings.view_transform='Khronos PBR Neutral'; sc.view_settings.look='None'; sc.view_settings.exposure=0.0
r.image_settings.file_format='PNG'; r.image_settings.color_depth='8'; r.image_settings.compression=30
print('built',shot,round(time.time()-t0,1),'s objects',len(bpy.data.objects),flush=True); os.makedirs(out,exist_ok=True)
for f in range(f0,f1+1,step):
    fn=f'{out}/{g0+f:04d}.png'
    if os.path.exists(fn) and '--force' not in a: continue
    t=time.time(); sc.frame_set(f+10); r.filepath=fn; bpy.ops.render.render(write_still=True); print('FR',shot,f,round(time.time()-t,2),flush=True)
