"""Mesh + shader-node helpers used by every build module."""
import bpy, numpy as np, os
from mathutils import Matrix, Vector
bpy.ops.wm.read_factory_settings(use_empty=True)          # start clean before any datablock is made
HERE=os.path.dirname(os.path.abspath(__file__)); TEX=os.path.join(HERE,'textures')
V3=lambda *a: np.array(a,float)
def nrm(v): v=np.asarray(v,float); return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
def ss(a,b,x): t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*(3-2*t)

# ---------------------------------------------------------------- geometry
def grid_faces(nu,nv,closeu=False,closev=False):
    a=np.arange(nu*nv).reshape(nu,nv)
    if closeu: a=np.concatenate([a,a[:1]],0)
    if closev: a=np.concatenate([a,a[:,:1]],1)
    return np.stack([a[:-1,:-1],a[1:,:-1],a[1:,1:],a[:-1,1:]],-1).reshape(-1,4)
def weld(V,F,uv=None,eps=1e-7):
    k=np.round(V/eps).astype(np.int64); _,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True)
    return V[i],inv.reshape(-1)[F]
def rbox(size,r,n=24,taper=None):
    """rounded box; taper(V)->V optional deformer"""
    h=np.array(size,float)/2; r=min(r,h.min()*.999); Vs=[];Fs=[];o=0
    t=np.linspace(-1,1,n); t=np.sign(t)*np.abs(t)**.8
    for ax in range(3):
        for s in(-1,1):
            u,v=np.meshgrid(t,t,indexing='ij'); p=np.zeros((n*n,3)); b,c=(ax+1)%3,(ax+2)%3
            p[:,ax]=s*h[ax]; p[:,b]=u.ravel()*h[b]; p[:,c]=v.ravel()*h[c]
            f=grid_faces(n,n); f=f if s>0 else f[:,::-1]; Vs.append(p);Fs.append(f+o);o+=n*n
    V=np.concatenate(Vs);F=np.concatenate(Fs); q=np.clip(V,-(h-r),h-r); V=q+r*nrm(V-q); V,F=weld(V,F)
    return (taper(V) if taper else V),F
def lathe(prof,seg=48,smooth=0):
    p=np.array(prof,float); a=np.linspace(0,2*np.pi,seg,endpoint=False)
    V=np.stack([p[:,0,None]*np.cos(a),p[:,0,None]*np.sin(a),np.repeat(p[:,1,None],seg,1)],-1).reshape(-1,3)
    return V,grid_faces(len(p),seg,closev=True)[:,::-1]
def rprof(pts,r=.0006,k=4):
    """round the corners of a lathe profile"""
    P=[np.array(p,float) for p in pts]; out=[P[0]]
    for a,b,c in zip(P,P[1:],P[2:]):
        d1,d2=a-b,c-b; l1,l2=np.linalg.norm(d1),np.linalg.norm(d2); q=min(r,l1*.45,l2*.45); s,e=b+d1/l1*q,b+d2/l2*q
        for t in np.linspace(0,1,k): out.append((1-t)**2*s+2*t*(1-t)*b+t*t*e)
    return out+[P[-1]]
def frames(P):
    P=np.asarray(P,float); T=nrm(np.gradient(P,axis=0)); n=np.cross(T[0],[0,0,1.0]); 
    if np.linalg.norm(n)<.1: n=np.cross(T[0],[1.0,0,0])
    N=[nrm(n)]
    for t in T[1:]: m=N[-1]-t*np.dot(N[-1],t); N.append(nrm(m))
    N=np.array(N); return T,N,np.cross(T,N)
def tube(P,r,seg=12,cap=True):
    P=np.asarray(P,float); r=np.broadcast_to(np.asarray(r,float),(len(P),)); 
    if cap: P=np.concatenate([P[:1],P,P[-1:]]); r=np.concatenate([[1e-6],r,[1e-6]])
    Q=P.copy()
    if cap: Q[0]=P[1]-(P[2]-P[1])*.01; Q[-1]=P[-2]+(P[-2]-P[-3])*.01
    T,N,B=frames(Q); a=np.linspace(0,2*np.pi,seg,endpoint=False)
    V=P[:,None]+r[:,None,None]*(np.cos(a)[None,:,None]*N[:,None]+np.sin(a)[None,:,None]*B[:,None])
    return V.reshape(-1,3),grid_faces(len(P),seg,closev=True)
def spline(pts,n=40):
    """Catmull-Rom through pts"""
    p=np.array(pts,float); p=np.concatenate([[2*p[0]-p[1]],p,[2*p[-1]-p[-2]]]); m=len(p)-3; t=np.linspace(0,m-1e-9,n); i=t.astype(int); f=(t-i)[:,None]
    a,b,c,d=p[i],p[i+1],p[i+2],p[i+3]
    return .5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f**2+(3*b-a-3*c+d)*f**3)
def ico(r=1,sub=2):
    import bmesh; bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub,radius=r)
    V=np.array([v.co[:] for v in bm.verts]); F=np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free(); return V,F
def boxm(size,c=(0,0,0)):
    h=np.array(size)/2; V=np.array([[x,y,z] for x in(-1,1) for y in(-1,1) for z in(-1,1)],float)*h+c
    return V,np.array([[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])
def xf(V,loc=(0,0,0),rot=None,scale=1.0):
    V=np.asarray(V,float)*scale
    if rot is not None: V=V@np.asarray(rot,float).T
    return V+np.asarray(loc,float)
def rot(ax,ang): return np.array(Matrix.Rotation(ang,3,ax))
def basis(z,x=(1,0,0)):
    """rotation whose +Z is z and X is close to x"""
    z=nrm(z); x=np.asarray(x,float); x=x-z*np.dot(x,z)
    if np.linalg.norm(x)<1e-4: x=np.cross(z,[0,1.0,.1])
    x=nrm(x); return np.stack([x,np.cross(z,x),z],1)

class Acc:
    """accumulates parts into one multi-material mesh"""
    def __init__(s): s.V=[];s.L=[];s.S=[];s.M=[];s.UV=[];s.R=[];s.o=0;s.mats=[]
    def add(s,VF,mat,loc=(0,0,0),rot=None,scale=1.0,uv=None,rnd=0.0):
        V,F=VF; V=xf(V,loc,rot,scale); F=np.asarray(F)
        if mat not in s.mats: s.mats.append(mat)
        s.V.append(V); s.L.append((F+s.o).ravel()); s.S.append(np.full(len(F),F.shape[1])); s.M.append(np.full(len(F),s.mats.index(mat)))
        s.UV.append((uv if uv is not None else np.zeros((len(V),2)))); s.R.append(np.broadcast_to(rnd,(len(V),)).astype(float)); s.o+=len(V); return s
    def obj(s,name,coll,smooth=40,curv=False,origin=None):
        V=np.concatenate(s.V); 
        if origin is not None: V=V-np.asarray(origin,float)
        L=np.concatenate(s.L);S=np.concatenate(s.S);M=np.concatenate(s.M);uv=np.concatenate(s.UV);R=np.concatenate(s.R)
        me=bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.astype(np.float32).ravel())
        me.loops.add(len(L)); me.loops.foreach_set('vertex_index',L.astype(np.int32)); me.polygons.add(len(S))
        me.polygons.foreach_set('loop_start',np.concatenate([[0],np.cumsum(S)[:-1]]).astype(np.int32)); me.polygons.foreach_set('material_index',M.astype(np.int32))
        for m in s.mats: me.materials.append(m)
        u=me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv',uv[L].astype(np.float32).ravel())
        a=me.attributes.new('rnd','FLOAT','POINT'); a.data.foreach_set('value',R.astype(np.float32))
        me.update(calc_edges=True); me.validate()
        me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool))
        if smooth and smooth<180: me.set_sharp_from_angle(angle=np.radians(smooth))
        if curv: add_curv(me)
        o=bpy.data.objects.new(name,me); coll.objects.link(o)
        if origin is not None: o.location=origin
        return o
def add_curv(me):
    """per-vertex mean curvature (1/cm, convex>0) -> drives edge wear and crevice dirt"""
    n=len(me.vertices); co=np.empty(n*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3).astype(float)
    no=np.empty(n*3,np.float32); me.vertex_normals.foreach_get('vector',no); no=no.reshape(-1,3)
    e=np.empty(len(me.edges)*2,np.int32); me.edges.foreach_get('vertices',e); e=e.reshape(-1,2)
    d=co[e[:,1]]-co[e[:,0]]; l2=(d**2).sum(1)+1e-12; k0=-2*(d*no[e[:,0]]).sum(1)/l2; k1=2*(d*no[e[:,1]]).sum(1)/l2
    num=np.bincount(e[:,0],k0,n)+np.bincount(e[:,1],k1,n); c=np.bincount(e.ravel(),minlength=n); k=num/np.maximum(c,1)/100
    for _ in range(2):
        kk=(np.bincount(e[:,0],k[e[:,1]],n)+np.bincount(e[:,1],k[e[:,0]],n))/np.maximum(c,1); k=.5*k+.5*kk
    a=me.attributes.new('curv','FLOAT','POINT'); a.data.foreach_set('value',k.astype(np.float32))

def coll(name,parent=None):
    c=bpy.data.collections.new(name); (parent or bpy.context.scene.collection).children.link(c); return c

# ---------------------------------------------------------------- shader nodes
class NT:
    def __init__(s,tree): s.t=tree
    def n(s,ty,inp=None,**kw):
        nd=s.t.nodes.new(ty)
        for k,v in kw.items(): setattr(nd,k,v)
        for k,v in (inp or {}).items(): s.set(nd.inputs[k],v)
        return nd
    def set(s,sock,v):
        if isinstance(v,bpy.types.NodeSocket): s.t.links.new(v,sock)
        elif isinstance(v,bpy.types.Node): s.t.links.new(v.outputs[0],sock)
        else:
            if sock.type=='RGBA' and len(v)==3: v=(*v,1)
            sock.default_value=v
    def m(s,op,a,b=0.0,c=0.0,clamp=False):
        nd=s.t.nodes.new('ShaderNodeMath'); nd.operation=op; nd.use_clamp=clamp
        for i,v in enumerate((a,b,c)): s.set(nd.inputs[i],v)
        return nd.outputs[0]
    def mul(s,a,b): return s.m('MULTIPLY',a,b)
    def add(s,a,b): return s.m('ADD',a,b)
    def sub(s,a,b): return s.m('SUBTRACT',a,b)
    def rng(s,x,a,b,c=0.0,d=1.0,smooth=True):
        nd=s.n('ShaderNodeMapRange',{0:x,1:a,2:b,3:c,4:d}); nd.interpolation_type='SMOOTHSTEP' if smooth else 'LINEAR'; return nd.outputs[0]
    def mix(s,f,a,b,mode='MIX'):
        nd=s.t.nodes.new('ShaderNodeMix'); nd.data_type='RGBA'; nd.blend_type=mode; s.set(nd.inputs[0],f); s.set(nd.inputs[6],a); s.set(nd.inputs[7],b); return nd.outputs[2]
    def vm(s,op,a,b=(0,0,0)):
        nd=s.t.nodes.new('ShaderNodeVectorMath'); nd.operation=op; s.set(nd.inputs[0],a)
        if op=='SCALE': s.set(nd.inputs[3],b)
        else: s.set(nd.inputs[1],b)
        return nd.outputs[1] if op in('DOT_PRODUCT','LENGTH') else nd.outputs[0]
    def noise(s,vec,scale,detail=4,rough=.55,dist=0.0,col=False):
        nd=s.n('ShaderNodeTexNoise'); s.set(nd.inputs['Vector'],vec); s.set(nd.inputs['Scale'],scale); s.set(nd.inputs['Detail'],detail); s.set(nd.inputs['Roughness'],rough); s.set(nd.inputs['Distortion'],dist)
        return nd.outputs[1] if col else nd.outputs[0]
    def vor(s,vec,scale,feature='F1',out=0):
        nd=s.n('ShaderNodeTexVoronoi',feature=feature); s.set(nd.inputs['Vector'],vec); s.set(nd.inputs['Scale'],scale); return nd.outputs[out]
    def img(s,name,vec=None,data=False,ext='REPEAT'):
        im=bpy.data.images.get(name+'.png') or bpy.data.images.load(os.path.join(TEX,name+'.png')); im.colorspace_settings.name='Non-Color' if data else 'sRGB'
        nd=s.n('ShaderNodeTexImage',image=im,extension=ext)
        if vec is not None: s.set(nd.inputs[0],vec)
        return nd.outputs[0]
    def attr(s,name): return s.n('ShaderNodeAttribute',attribute_name=name).outputs[2]
    def obj(s): return s.n('ShaderNodeTexCoord').outputs['Object']
    def uv(s): return s.n('ShaderNodeTexCoord').outputs['UV']
    def pos(s): return s.n('ShaderNodeNewGeometry').outputs['Position']
    def nor(s): return s.n('ShaderNodeNewGeometry').outputs['Normal']
    def sep(s,v): return s.n('ShaderNodeSeparateXYZ',{0:v}).outputs
    def comb(s,x=0.0,y=0.0,z=0.0): return s.n('ShaderNodeCombineXYZ',{0:x,1:y,2:z}).outputs[0]
    def rgb(s,v): return s.n('ShaderNodeSeparateColor',{0:v}).outputs
    def scale(s,v,sc): return s.vm('MULTIPLY',v,sc)
    def bump(s,h,dist,strength=1.0,nrm=None):
        nd=s.n('ShaderNodeBump',{'Height':h,'Distance':dist,'Strength':strength})
        if nrm is not None: s.set(nd.inputs['Normal'],nrm)
        return nd.outputs[0]
    def bsdf(s,**k):
        nd=s.n('ShaderNodeBsdfPrincipled'); M=dict(col='Base Color',rough='Roughness',metal='Metallic',nor='Normal',coat='Coat Weight',coatr='Coat Roughness',spec='Specular IOR Level',ior='IOR',trans='Transmission Weight',emc='Emission Color',ems='Emission Strength',sss='Subsurface Weight',sssr='Subsurface Radius',ssss='Subsurface Scale',sheen='Sheen Weight',aniso='Anisotropic',alpha='Alpha')
        for a,v in k.items(): s.set(nd.inputs[M[a]],v)
        return nd.outputs[0]
    def transp(s,c=(1,1,1)): return s.n('ShaderNodeBsdfTransparent',{0:c}).outputs[0]
    def mixs(s,f,a,b): return s.n('ShaderNodeMixShader',{0:f,1:a,2:b}).outputs[0]
    def adds(s,a,b): return s.n('ShaderNodeAddShader',{0:a,1:b}).outputs[0]
    def out(s,surf=None,vol=None):
        nd=s.n('ShaderNodeOutputMaterial')
        if surf is not None: s.set(nd.inputs[0],surf)
        if vol is not None: s.set(nd.inputs[1],vol)
def mat(name,fn=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; m.node_tree.nodes.clear(); fn(NT(m.node_tree)); return m
