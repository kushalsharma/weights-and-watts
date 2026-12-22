"""Final frames, resumable: blender -b shot.blend --python render.py -- FRAMEDIR start end [spp]"""
import bpy,sys,time,os,json; a=sys.argv[sys.argv.index('--')+1:]; d,s,e=a[0],int(a[1]),int(a[2]); os.makedirs(d,exist_ok=True)
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
for v in p.devices: v.use=v.type=='OPTIX'
sc=bpy.data.scenes['Shot']; bpy.context.window.scene=sc if bpy.context.window else sc; r=sc.render; r.resolution_percentage=100; r.use_border=False; im=r.image_settings; im.file_format='PNG'; im.color_mode='RGB'; im.color_depth='8'; im.compression=15; r.dither_intensity=1.0
if len(a)>3: sc.cycles.samples=int(a[3])
if len(a)>4: bpy.data.scenes['Atmos'].cycles.samples=int(a[4])
T=time.time()
for f in range(s,e+1):
    o=f'{d}/f_{f:04d}.png'
    if os.path.exists(o): continue
    t=time.time(); sc.frame_set(f); r.filepath=f'{d}/tmp_{f:04d}.png'; bpy.ops.render.render(write_still=True,scene='Shot'); os.replace(r.filepath,o); print('FRAME',f,'%.2f'%(time.time()-t),'total %.1f'%(time.time()-T),flush=True)
