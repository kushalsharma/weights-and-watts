"""blender -b X.blend --python still.py -- PREFIX pct spp frame[:x0,y0,x1,y1] ..."""
import bpy,sys,time,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); a=sys.argv[sys.argv.index('--')+1:]
p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
for d in p.devices: d.use=d.type=='OPTIX'
sc=bpy.data.scenes['Shot']; r=sc.render; r.resolution_percentage=int(a[1]); sc.cycles.samples=int(a[2]); r.image_settings.file_format='PNG'
for f in a[3:]:
    n,_,b=f.partition(':'); sc.frame_set(int(n)); r.use_border=r.use_crop_to_border=bool(b)
    if b: r.border_min_x,r.border_min_y,r.border_max_x,r.border_max_y=map(float,b.split(','))
    t=time.time(); r.filepath=f'{a[0]}{int(n):03d}.png'; bpy.ops.render.render(write_still=True,scene='Shot'); print('RENDER',n,'%.2f'%(time.time()-t))
