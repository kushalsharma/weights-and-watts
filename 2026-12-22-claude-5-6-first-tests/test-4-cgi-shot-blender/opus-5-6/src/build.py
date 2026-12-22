"""blender -b --python build.py -- OUT.blend"""
import sys,time; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__))); sys.dont_write_bytecode=True
from setup import *; import env,robot,plant,anim
t=time.time(); sc=fresh(); C={k:coll(k) for k in('Env','Backdrop','Glass','Set','Robot','Eyes','Plant','Water','Rig')}
env.build(C,sc); sun(sc,C['Rig']); kicker(C['Rig'],[C['Robot'],C['Plant']]); cam=camera(sc,C['Rig']); cycles(sc)
O=robot.build(C['Robot'],C['Eyes']); K=robot.can(C['Robot']); c=anim.curves(); pp=anim.W((anim.PLANTF,0,0)); pp[2]=.0009; P=plant.build(C['Plant'],pp)
canM,pp=anim.bake(O,K,P,c); anim.camera(cam,c); anim.water(C['Water'],canM,pp,c)
try:
    import atmos; atmos.build(sc,C)
except ModuleNotFoundError: print('no atmos yet')
gpu(); out=sys.argv[-1]; sc.frame_set(1); sc.render.filepath='//render/f_'; sc.render.image_settings.file_format='PNG'; sc.render.dither_intensity=1.0; bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=out,compress=True); print('built in %.1fs'%(time.time()-t),'objects',len(bpy.data.objects),'tris',sum(len(o.data.loop_triangles) or len(o.data.polygons)*2 for o in bpy.data.objects if o.type=='MESH'))
