"""Scene, camera, light and Cycles settings."""
from lib import *
from mats import SUN
FPS,NF=24,240
def fresh():
    sc=bpy.context.scene; sc.name='Shot'; sc.render.engine='CYCLES'; sc.frame_start,sc.frame_end=1,NF; sc.render.fps=FPS
    bpy.context.preferences.edit.keyframe_new_interpolation_type='LINEAR'
    r=sc.render; r.resolution_x,r.resolution_y,r.resolution_percentage=1920,1080,100; return sc
def gpu():
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
    for d in p.devices: d.use=d.type=='OPTIX'
def cycles(sc,spp=16,thr=.03):
    c=sc.cycles; c.device='GPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=thr; c.adaptive_min_samples=16
    c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_use_gpu=True; c.denoising_prefilter='FAST'; c.denoising_input_passes='RGB_ALBEDO_NORMAL'
    c.max_bounces=7; c.diffuse_bounces=2; c.glossy_bounces=3; c.transmission_bounces=6; c.transparent_max_bounces=14; c.volume_bounces=0
    c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=2.5; c.sample_clamp_direct=0; c.blur_glossy=.8
    sc.render.use_persistent_data=True; sc.render.use_motion_blur=True; sc.render.motion_blur_shutter=.5
    sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - High Contrast'; sc.view_settings.exposure=.25
def sun(sc,col,name='Sunrise sun',e=27.0):
    l=bpy.data.lights.new(name,'SUN'); l.energy=e; l.color=(1.0,.645,.33); l.angle=np.radians(.65); o=bpy.data.objects.new(name,l); col.objects.link(o); o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector(SUN).to_track_quat('Z','Y'); o.location=Vector(SUN)*3; return o
def kicker(col,targets):
    """low-key warm edge light standing in for sun bounced off the roof glass; only touches the hero props"""
    l=bpy.data.lights.new('Warm edge light','AREA'); l.energy=17; l.color=(1.0,.70,.40); l.shape='DISK'; l.size=.5; o=bpy.data.objects.new('Warm edge light',l); col.objects.link(o); p=Vector((-1.15,1.25,.95)); o.location=p; o.rotation_euler=(Vector((-.03,0,.12))-p).to_track_quat('-Z','Y').to_euler(); o.visible_camera=o.visible_glossy=True; o.visible_camera=False
    r=bpy.data.collections.new('Edge light receivers'); [r.children.link(c) for c in targets]; o.light_linking.receiver_collection=r; b=bpy.data.collections.new('Edge light blockers'); [b.children.link(c) for c in targets]; o.light_linking.blocker_collection=b; return o
def camera(sc,col):
    cd=bpy.data.cameras.new('Camera'); cd.lens=42; cd.clip_start=.01; cd.clip_end=500; cd.dof.use_dof=True; cd.dof.aperture_fstop=4.0; cd.dof.aperture_blades=7; o=bpy.data.objects.new('Camera',cd); col.objects.link(o); sc.camera=o; o.rotation_mode='QUATERNION'; return o
def look(o,p,t,roll=0.0): o.location=p; q=(Vector(t)-Vector(p)).to_track_quat('-Z','Y'); o.rotation_quaternion=q
