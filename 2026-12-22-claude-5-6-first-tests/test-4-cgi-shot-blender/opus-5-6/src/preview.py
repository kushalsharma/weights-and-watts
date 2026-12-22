"""fast Workbench motion check: -- OUTPREFIX step"""
import bpy,sys; a=sys.argv[sys.argv.index('--')+1:]; sc=bpy.data.scenes['Shot']; sc.compositing_node_group=None; sc.render.engine='BLENDER_WORKBENCH'; r=sc.render; r.resolution_percentage=34; r.use_motion_blur=False; r.image_settings.file_format='JPEG'; s=sc.display.shading; s.light='STUDIO'; s.color_type='OBJECT'; s.show_cavity=True; s.show_object_outline=True; s.background_type='VIEWPORT'; s.background_color=(.75,.78,.8); sc.view_settings.view_transform='Standard'
for o in bpy.data.objects:
    n=o.name; o.color=(.2,.55,.55,1) if n.startswith('Robot') else (.75,.75,.78,1) if 'can' in n else (.25,.6,.15,1) if n.startswith('Plant') else (.6,.3,.2,1) if 'pot' in n.lower() else (.1,.4,1,1) if n[:4] in('Wate','Drip') else (.6,.58,.55,1)
    if n.startswith('Robot eye'): o.color=(1,.7,.1,1)
for c in('Env','Backdrop','Glass'): bpy.data.collections[c].hide_render=True
sc.frame_step=int(a[1]); r.filepath=a[0]; bpy.ops.render.render(animation=True,scene='Shot')
