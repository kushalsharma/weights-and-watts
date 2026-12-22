"""Light shafts + dust: a second scene sharing the same objects, lit by a sun that only the haze and motes can see."""
from lib import *
import mats, setup
from mats import SUN
def pane_shadow():
    def f(N):
        uv=N.uv(); r=N.attr('rnd'); off=N.vm('SCALE',N.comb(r,N.m('FRACT',N.mul(r,7.3)),0.0),13.0); g=N.rgb(N.img('grime',N.vm('ADD',N.scale(uv,(.42,.55,1)),off),True)); d=N.add(N.mul(g[0],.55),N.mul(N.rng(r,.36,.44),.80)); N.out(N.transp(N.mix(N.m('MINIMUM',d,1.0),(.96,.95,.92),(.03,.025,.02))))
    return mat('Pane shadow proxy',f)
def fogmat():
    def f(N): v=N.n('ShaderNodeVolumeScatter',{'Color':(1,1,1),'Density':.030,'Anisotropy':.45}); N.out(vol=v.outputs[0])
    return mat('Morning haze',f)
def dustmat():
    def f(N):
        a=N.attr('mote'); uv=N.n('ShaderNodeAttribute',attribute_name='card').outputs[1]; r=N.vm('LENGTH',uv); fall=N.rng(r,1.0,.62); t=N.n('ShaderNodeBsdfTranslucent',{0:(1,.93,.82)}).outputs[0]; blk=N.transp((0,0,0))
        e=N.n('ShaderNodeBsdfTranslucent',{0:N.vm('SCALE',(1,.93,.82),N.mul(a,fall))}).outputs[0]; N.out(N.adds(N.transp(),e))
    return mat('Dust mote',f)
def dust(col,cam,n=1500):
    r=np.random.default_rng(77); me=bpy.data.meshes.new('Dust'); near=int(n*.42)
    P=np.stack([r.uniform(-.75,.75,n),r.uniform(-.62,.12,n),r.uniform(-.05,.52,n)],1); q=r.random(n-near)**.6; P[near:]=np.stack([r.uniform(-1.6,1.9,n-near),.2+q*4.6,r.uniform(-.55,1.5,n-near)],1)
    me.vertices.add(n); me.vertices.foreach_set('co',P.astype(np.float32).ravel()); v=np.stack([r.normal(.0065,.0045,n),r.normal(-.0035,.004,n),r.normal(.0018,.0045,n)],1)
    a=me.attributes.new('vel','FLOAT_VECTOR','POINT'); a.data.foreach_set('vector',v.astype(np.float32).ravel()); a=me.attributes.new('rad','FLOAT','POINT'); a.data.foreach_set('value',(r.lognormal(-8.55,.38,n)).astype(np.float32)); a=me.attributes.new('ph','FLOAT','POINT'); a.data.foreach_set('value',r.uniform(0,100,n).astype(np.float32))
    o=bpy.data.objects.new('Dust motes',me); col.objects.link(o); g=bpy.data.node_groups.new('Drifting dust','GeometryNodeTree'); g.interface.new_socket('Geometry',in_out='INPUT',socket_type='NodeSocketGeometry'); g.interface.new_socket('Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry'); N=NT(g)
    gi=N.n('NodeGroupInput'); go=N.n('NodeGroupOutput'); sec=N.n('GeometryNodeInputSceneTime').outputs[0]
    def at(name,ty): x=N.n('GeometryNodeInputNamedAttribute',data_type=ty); x.inputs[0].default_value=name; return x.outputs[0]
    pos=N.n('GeometryNodeInputPosition').outputs[0]; ph=at('ph','FLOAT'); nz=N.n('ShaderNodeTexNoise',noise_dimensions='4D'); N.set(nz.inputs['Vector'],N.vm('ADD',pos,N.comb(ph,0.0,0.0))); N.set(nz.inputs['W'],N.mul(sec,.16)); N.set(nz.inputs['Scale'],1.7); N.set(nz.inputs['Detail'],1.0)
    sw=N.vm('SCALE',N.vm('SUBTRACT',nz.outputs[1],(.5,.5,.5)),.085); off=N.vm('ADD',N.vm('SCALE',at('vel','FLOAT_VECTOR'),sec),sw); sp=N.n('GeometryNodeSetPosition'); N.set(sp.inputs[0],gi.outputs[0]); N.set(sp.inputs['Offset'],off)
    oi=N.n('GeometryNodeObjectInfo',transform_space='ORIGINAL'); oi.inputs[0].default_value=cam; rel=N.vm('SUBTRACT',N.n('GeometryNodeInputPosition').outputs[0],oi.outputs['Location']); dist=N.vm('LENGTH',rel)
    # circle of confusion of the 42mm f/4 lens (object-space radius at the mote), focus ~ 1.0 -> 0.7 m
    foc=N.n('ShaderNodeMapRange',{0:sec,1:0.0,2:10.0,3:.98,4:.67}).outputs[0]; coc=N.mul(N.m('ABSOLUTE',N.m('DIVIDE',N.sub(dist,foc),foc)),.0052*.5*.72); rad=at('rad','FLOAT'); R=N.m('MAXIMUM',N.add(coc,rad),N.mul(dist,.00042)); al=N.m('POWER',N.m('DIVIDE',rad,R),2.0)
    tw=N.add(.72,N.mul(N.m('SINE',N.add(N.mul(sec,1.3),N.mul(ph,6.0))),.28)); far=N.m('MINIMUM',N.m('MAXIMUM',N.m('DIVIDE',N.sub(dist,.50),.28),0.0),1.0)
    ci=N.n('GeometryNodeMeshCircle',fill_type='TRIANGLE_FAN'); ci.inputs['Vertices'].default_value=14; ci.inputs['Radius'].default_value=1.0
    st0=N.n('GeometryNodeStoreNamedAttribute',data_type='FLOAT_VECTOR',domain='POINT'); N.set(st0.inputs[0],ci.outputs[0]); st0.inputs['Name'].default_value='card'; N.set(st0.inputs['Value'],N.n('GeometryNodeInputPosition').outputs[0])
    st=N.n('GeometryNodeStoreNamedAttribute',data_type='FLOAT',domain='POINT'); N.set(st.inputs[0],sp.outputs[0]); st.inputs['Name'].default_value='mote'; N.set(st.inputs['Value'],N.mul(N.mul(N.mul(al,tw),far),19.0))
    ip=N.n('GeometryNodeInstanceOnPoints'); N.set(ip.inputs['Points'],N.n('GeometryNodeMeshToPoints',{0:st.outputs[0]}).outputs[0]); N.set(ip.inputs['Instance'],st0.outputs[0]); N.set(ip.inputs['Rotation'],oi.outputs['Rotation']); N.set(ip.inputs['Scale'],R)
    sm=N.n('GeometryNodeSetMaterial'); N.set(sm.inputs[0],N.n('GeometryNodeRealizeInstances',{0:ip.outputs[0]}).outputs[0]); sm.inputs['Material'].default_value=dustmat(); N.set(go.inputs[0],sm.outputs[0]); m=o.modifiers.new('Drifting dust','NODES'); m.node_group=g; o.visible_shadow=False; return o

def build(sc,C):
    at=bpy.data.scenes.new('Atmos'); at.render.engine='CYCLES'; at.camera=sc.camera; at.frame_start,at.frame_end=sc.frame_start,sc.frame_end; at.render.fps=sc.render.fps; at.render.resolution_x,at.render.resolution_y=1920,1080
    for k in('Env','Set','Robot','Plant'): at.collection.children.link(C[k])
    A=bpy.data.collections.new('Haze and dust'); at.collection.children.link(A); A2=bpy.data.collections.new('Haze sun'); at.collection.children.link(A2); A2.objects.link(sc.camera)
    B=Acc(); V,F=boxm((5.3,15.9,4.1),(0,7.55,1.12)); B.add((V,F),fogmat()); fog=B.obj('Haze volume',A,0); fog.display_type='WIRE'; fog.visible_shadow=False; dust(A,sc.camera)
    pm=pane_shadow()
    for n in('Greenhouse panes','Window side panes'):
        o=bpy.data.objects[n].copy(); o.name=n+' (shadow only)'; o.material_slots[0].link='OBJECT'; o.material_slots[0].material=pm; o.visible_camera=False; A2.objects.link(o)
    s=setup.sun(at,A2,'Haze sun',11.0); s.data.color=(1.0,.70,.34); s.light_linking.receiver_collection=A
    w=bpy.data.worlds.new('Black'); w.use_nodes=True; w.node_tree.nodes.clear(); at.world=w
    c=at.cycles; c.device='GPU'; c.samples=8; c.use_adaptive_sampling=False; c.use_denoising=True; c.denoiser='OPTIX'; c.denoising_input_passes='RGB'; c.max_bounces=0; c.diffuse_bounces=c.glossy_bounces=c.transmission_bounces=c.volume_bounces=0; c.transparent_max_bounces=10; c.sample_clamp_direct=0
    at.render.use_persistent_data=True; at.render.use_motion_blur=False; comp(sc,at)

def comp(sc,at):
    vl=sc.view_layers[0]; vl.use_pass_mist=True; m=sc.world.mist_settings; m.start,m.depth,m.falloff=.9,17.0,'LINEAR'
    g=bpy.data.node_groups.new('Shot comp','CompositorNodeTree'); g.interface.new_socket('Image',in_out='OUTPUT',socket_type='NodeSocketColor'); sc.compositing_node_group=g; N=NT(g); sc.render.use_compositing=True
    b=N.n('CompositorNodeRLayers'); b.scene=sc; a=N.n('CompositorNodeRLayers'); a.scene=at
    fogf=N.mul(N.m('POWER',b.outputs['Mist'],.85),.13); base=N.mix(fogf,b.outputs['Image'],(.44,.37,.28)); ai=a.outputs['Image']; lum=N.n('CompositorNodeRGBToBW'); N.set(lum.inputs[0],ai); k=N.m('MINIMUM',N.mul(lum.outputs[0],2.4),1.15); x=N.mix(1.0,base,N.mix(1.0,ai,k,'MULTIPLY'),'ADD')     # squares the haze: keeps shafts, drops the veil
    def glare(img,ty,**k):
        q=N.n('CompositorNodeGlare'); N.set(q.inputs[0],img); q.inputs['Type'].default_value=ty
        for i,v in k.items(): q.inputs[i].default_value=v
        return q.outputs[0]
    x=glare(x,'Bloom',Threshold=2.2,Strength=.12,Size=.62,Smoothness=.6); x=glare(x,'Fog Glow',Threshold=4.0,Strength=.10,Size=.55,Smoothness=.5) 
    em=N.n('CompositorNodeEllipseMask'); em.inputs['Position'].default_value[:2]=(.47,.50); em.inputs['Size'].default_value[:2]=(.86,.86); bl=N.n('CompositorNodeBlur'); N.set(bl.inputs[0],em.outputs[0]); bl.inputs['Size'].default_value[:2]=(420,320); v=N.add(N.mul(bl.outputs[0],.40),.62)
    x=N.mix(1.0,x,N.comb(v,v,v) if False else v,'MULTIPLY'); ld=N.n('CompositorNodeLensdist'); N.set(ld.inputs[0],x); ld.inputs['Distortion'].default_value=.004; ld.inputs['Dispersion'].default_value=.0035; ld.inputs['Fit'].default_value=True
    o=N.n('NodeGroupOutput'); N.set(o.inputs[0],ld.outputs[0]); sc.render.compositor_device='GPU'
