"""Modelling + material + baking helpers for Blender (everything procedural)."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Quaternion, Euler
import strokefont

def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1.0,)

# ---------- materials ----------
_m={}
def plastic(hexc, rough=.30, coat=.25, var=0.0, bump=.012, sss=0.0, metal=0.0, spec=.5):
    key=(hexc,rough,coat,var,bump,sss,metal,spec)
    if key in _m: return _m[key]
    m=bpy.data.materials.new('pl_'+hexc); m.use_nodes=True
    nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=lin(hexc)
    b.inputs['Roughness'].default_value=rough
    b.inputs['Coat Weight'].default_value=coat
    b.inputs['Coat Roughness'].default_value=.12
    b.inputs['Metallic'].default_value=metal
    b.inputs['Specular IOR Level'].default_value=spec
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.1,.07,.05)
    if var:
        g=nt.nodes.new('ShaderNodeNewGeometry'); mr=nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['To Min'].default_value=1-var; mr.inputs['To Max'].default_value=1+var
        hs=nt.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Color'].default_value=lin(hexc)
        nt.links.new(g.outputs['Random Per Island'],mr.inputs['Value'])
        nt.links.new(mr.outputs['Result'],hs.inputs['Value']); nt.links.new(hs.outputs['Color'],b.inputs['Base Color'])
    if bump:
        tc=nt.nodes.new('ShaderNodeTexCoord'); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=5
        bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.25; bp.inputs['Distance'].default_value=bump
        nt.links.new(tc.outputs['Object'],n.inputs['Vector']); nt.links.new(n.outputs['Fac'],bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'],b.inputs['Normal'])
    _m[key]=m; return m

def cardboard(hexc='#c98f55'):
    if 'cb' in _m: return _m['cb']
    m=bpy.data.materials.new('cardboard'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value=.75
    tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(2.2,2.2,9)
    n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=2; n.inputs['Detail'].default_value=8
    r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.7
    r.color_ramp.elements[0].color=lin('#c48d57'); r.color_ramp.elements[1].color=lin('#d6a26a')
    nt.links.new(tc.outputs['Object'],mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'],n.inputs['Vector'])
    nt.links.new(n.outputs['Fac'],r.inputs['Fac']); nt.links.new(r.outputs['Color'],b.inputs['Base Color'])
    bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Distance'].default_value=.01; bp.inputs['Strength'].default_value=.4
    nt.links.new(n.outputs['Fac'],bp.inputs['Height']); nt.links.new(bp.outputs['Normal'],b.inputs['Normal'])
    _m['cb']=m; return m

def glow(hexc, strength=3.0):
    key=('g',hexc,strength)
    if key in _m: return _m[key]
    m=bpy.data.materials.new('gl_'+hexc); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(0,0,0,1); b.inputs['Roughness'].default_value=.4
    b.inputs['Emission Color'].default_value=lin(hexc); b.inputs['Emission Strength'].default_value=strength
    _m[key]=m; return m

def glow_obj(name, hexc, strength=1.0):
    """Emission scaled by the object's colour alpha (so it can be animated)."""
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=tuple(c*.25 for c in lin(hexc)[:3])+(1,); b.inputs['Roughness'].default_value=.35
    b.inputs['Emission Color'].default_value=lin(hexc)
    o=nt.nodes.new('ShaderNodeObjectInfo'); mu=nt.nodes.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=strength
    nt.links.new(o.outputs['Alpha'],mu.inputs[0]); nt.links.new(mu.outputs[0],b.inputs['Emission Strength'])
    return m

def beam_mat(hexc='#7dffb0'):
    m=bpy.data.materials.new('beam'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear()
    out=nt.nodes.new('ShaderNodeOutputMaterial'); mix=nt.nodes.new('ShaderNodeAddShader')
    tr=nt.nodes.new('ShaderNodeBsdfTransparent'); em=nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value=lin(hexc)
    lw=nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value=.35
    o=nt.nodes.new('ShaderNodeObjectInfo'); tc=nt.nodes.new('ShaderNodeTexCoord'); sx=nt.nodes.new('ShaderNodeSeparateXYZ')
    wv=nt.nodes.new('ShaderNodeMath'); wv.operation='MULTIPLY_ADD'; wv.inputs[1].default_value=.20; wv.inputs[2].default_value=.10
    inv=nt.nodes.new('ShaderNodeMath'); inv.operation='SUBTRACT'; inv.inputs[0].default_value=1.0
    m1=nt.nodes.new('ShaderNodeMath'); m1.operation='MULTIPLY'; m2=nt.nodes.new('ShaderNodeMath'); m2.operation='MULTIPLY'
    nt.links.new(tc.outputs['Generated'],sx.inputs[0]); nt.links.new(sx.outputs['Z'],wv.inputs[0])
    nt.links.new(lw.outputs['Facing'],inv.inputs[1]); nt.links.new(inv.outputs[0],m1.inputs[0]); nt.links.new(wv.outputs[0],m1.inputs[1])
    nt.links.new(m1.outputs[0],m2.inputs[0]); nt.links.new(o.outputs['Alpha'],m2.inputs[1]); nt.links.new(m2.outputs[0],em.inputs['Strength'])
    nt.links.new(tr.outputs[0],mix.inputs[0]); nt.links.new(em.outputs[0],mix.inputs[1]); nt.links.new(mix.outputs[0],out.inputs['Surface'])
    return m

def glass(hexc='#9dffd0'):
    m=bpy.data.materials.new('dome'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear()
    out=nt.nodes.new('ShaderNodeOutputMaterial'); mix=nt.nodes.new('ShaderNodeMixShader')
    tr=nt.nodes.new('ShaderNodeBsdfTransparent'); tr.inputs['Color'].default_value=(.75,1,.88,1)
    gl=nt.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value=.08; gl.inputs['Color'].default_value=lin(hexc)
    lw=nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value=.25
    nt.links.new(lw.outputs['Fresnel'],mix.inputs[0]); nt.links.new(tr.outputs[0],mix.inputs[1]); nt.links.new(gl.outputs[0],mix.inputs[2])
    nt.links.new(mix.outputs[0],out.inputs['Surface']); return m

# ---------- meshes ----------
_bd={}
def box_data(sx,sy,sz,b,seg=3):
    key=(round(sx,4),round(sy,4),round(sz,4),round(b,4),seg)
    if key in _bd: return _bd[key]
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts: v.co=Vector((v.co.x*sx,v.co.y*sy,v.co.z*sz))
    b=min(b,.49*min(sx,sy,sz))
    big=set()
    if b>0:
        bmesh.ops.bevel(bm,geom=list(bm.edges),offset=b,segments=seg,profile=.5,affect='EDGES')
    bm.faces.ensure_lookup_table(); bm.normal_update()
    V=[tuple(v.co) for v in bm.verts]; F=[tuple(v.index for v in f.verts) for f in bm.faces]
    # large axis-aligned faces are flat, bevel faces smooth
    Sm=[max(abs(c) for c in f.normal)<.9999 for f in bm.faces]
    bm.free(); _bd[key]=(V,F,Sm); return _bd[key]

def cyl_data(r,h,n=20,b=.02,axis='Z',r2=None):
    r2=r if r2 is None else r2
    prof=[(r-b,-h/2),(r,-h/2+b),(r2,h/2-b),(r2-b,h/2)]
    V=[];F=[];Sm=[]
    for (rr,z) in prof:
        for i in range(n):
            a=2*math.pi*(i+.5)/n; V.append((rr*math.cos(a),rr*math.sin(a),z))
    for j in range(3):
        for i in range(n):
            k=(i+1)%n; F.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i)); Sm.append(n>12)
    F.append(tuple(range(n-1,-1,-1))); Sm.append(False); F.append(tuple(3*n+i for i in range(n))); Sm.append(False)
    if axis=='X': V=[(z,x,y) for x,y,z in V]
    if axis=='Y': V=[(y,z,x) for x,y,z in V]
    return V,F,Sm

def merge(parts):
    """parts: list of (data, (x,y,z)[, Matrix]) -> single data"""
    V=[];F=[];Sm=[]
    for p in parts:
        (v,f,s),o=p[0],p[1]; k=len(V)
        if len(p)>2: V+=[tuple(p[2]@Vector(a)+Vector(o)) for a in v]
        else: V+=[(a[0]+o[0],a[1]+o[1],a[2]+o[2]) for a in v]
        F+=[tuple(i+k for i in q) for q in f]; Sm+=s
    return V,F,Sm

def obj(name,data,mat=None,loc=(0,0,0),parent=None,rot=(0,0,0),coll=None):
    me=bpy.data.meshes.new(name); me.from_pydata(data[0],[],data[1]); me.polygons.foreach_set('use_smooth',data[2]); me.update()
    if mat: me.materials.append(mat)
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    o.location=loc; o.rotation_euler=rot
    if parent: o.parent=parent
    return o
def box(name,size,loc=(0,0,0),mat=None,parent=None,b=.05,rot=(0,0,0),seg=3): return obj(name,box_data(*size,b,seg),mat,loc,parent,rot)
def cyl(name,r,h,loc=(0,0,0),mat=None,parent=None,axis='Z',n=24,b=.02,rot=(0,0,0),r2=None): return obj(name,cyl_data(r,h,n,b,axis,r2),mat,loc,parent,rot)
def empty(name,loc=(0,0,0),parent=None):
    o=bpy.data.objects.new(name,None); bpy.context.scene.collection.objects.link(o); o.location=loc
    if parent: o.parent=parent
    return o
def stud_data(nx,ny,pitch=.5,r=.15,h=.1,n=14):
    d=cyl_data(r,h,n,.025); d=(d[0],d[1],[True]*(3*n)+[False]*2)
    return merge([(d,((i-(nx-1)/2)*pitch,(j-(ny-1)/2)*pitch,h/2)) for i in range(nx) for j in range(ny)])
def studs(name,nx,ny,loc,mat,parent=None,pitch=.5,r=.15,h=.1): return obj(name,stud_data(nx,ny,pitch,r,h),mat,loc,parent)

def stroke_data(polys,width,depth,cap=True):
    """Flat extruded strokes in the XZ plane, facing -Y (front at y=-depth)."""
    parts=[]
    for pl in polys:
        for (x0,z0),(x1,z1) in zip(pl,pl[1:]):
            l=math.hypot(x1-x0,z1-z0)
            if l<1e-6: continue
            ux,uz=(x1-x0)/l,(z1-z0)/l; nx,nz=-uz*width/2,ux*width/2
            q=[(x0+nx,z0+nz),(x0-nx,z0-nz),(x1-nx,z1-nz),(x1+nx,z1+nz)]
            V=[(x,-depth,z) for x,z in q]+[(x,0,z) for x,z in q]
            parts.append(((V,[(0,1,2,3),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],[False]*5),(0,0,0)))
        for (x,z) in pl:
            n=16; V=[(x+width/2*math.cos(2*math.pi*i/n),-depth,z+width/2*math.sin(2*math.pi*i/n)) for i in range(n)]
            V+=[(a[0],0,a[2]) for a in V]
            F=[tuple(range(n))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
            parts.append(((V,F,[False]*(n+1)),(0,0,0)))
    return merge(parts)
def text3d(name,text,height,mat,loc,parent=None,stroke=.25,depth=.05,rot=(0,0,0)):
    pl,w=strokefont.layout(text,stroke); s=height/(1+stroke)
    pl=[[((x-w/2)*s,(y-.5)*s) for x,y in p] for p in pl]
    return obj(name,stroke_data(pl,stroke*s,depth),mat,loc,parent,rot)

def brickwall(name,x0,x1,z0,z1,y0,depth,mat,holes=(),bw=1.0,bh=.5,b=.035,parent=None):
    """Brick courses with gaps for holes (hx0,hx1,hz0,hz1)."""
    parts=[]; nz=round((z1-z0)/bh)
    for r in range(nz):
        za,zb=z0+r*bh,z0+(r+1)*bh; xs=[x0]; x=x0+(bw if r%2==0 else bw/2)
        while x<x1-1e-6: xs.append(x); x+=bw
        xs.append(x1)
        segs=list(zip(xs,xs[1:]))
        for h in holes:
            if h[2]<zb-1e-6 and h[3]>za+1e-6:
                ns=[]
                for a,c in segs:
                    if c<=h[0]+1e-6 or a>=h[1]-1e-6: ns.append((a,c)); continue
                    if a<h[0]-1e-6: ns.append((a,h[0]))
                    if c>h[1]+1e-6: ns.append((h[1],c))
                segs=ns
        for a,c in segs: parts.append((box_data(c-a,depth,bh,b,2),((a+c)/2,y0+depth/2,(za+zb)/2)))
    return obj(name,merge(parts),mat,parent=parent)

# ---------- baking ----------
class Recorder:
    def __init__(s): s.ch={}; s.frames=[]
    def rec(s,idb,path,val,key=None,const=False):
        c=s.ch.setdefault((idb.as_pointer(),path),(idb,path,const,[])); c[3].append(val)
    def capture(s,f,objs,extra=()):
        s.frames.append(f)
        for o in objs:
            s.rec(o,'location',tuple(o.location))
            if o.rotation_mode=='QUATERNION':
                q=o.rotation_quaternion.copy(); prev=s.ch.get((o.as_pointer(),'rotation_quaternion'))
                if prev and prev[3]:
                    p=prev[3][-1]
                    if sum(a*b for a,b in zip(p,q))<0: q=-q
                s.rec(o,'rotation_quaternion',tuple(q))
            else: s.rec(o,'rotation_euler',tuple(o.rotation_euler))
            s.rec(o,'scale',tuple(o.scale)); s.rec(o,'hide_render',(float(o.hide_render),),const=True)
        for idb,path in extra:
            v=idb.path_resolve(path); s.rec(idb,path,tuple(v) if hasattr(v,'__len__') else (float(v),))
    def bake(s):
        n=len(s.frames)
        for idb,path,const,vals in s.ch.values():
            if all(v==vals[0] for v in vals): continue
            ad=idb.animation_data or idb.animation_data_create()
            if not ad.action: ad.action=bpy.data.actions.new(idb.name)
            for i in range(len(vals[0])):
                try: fc=ad.action.fcurve_ensure_for_datablock(idb,path,index=i)
                except TypeError: fc=ad.action.fcurve_ensure_for_datablock(idb,path)
                fc.keyframe_points.add(n)
                co=[]
                for f,v in zip(s.frames,vals): co+=[f,v[i]]
                fc.keyframe_points.foreach_set('co',co)
                fc.keyframe_points.foreach_set('interpolation',[0 if const else 1]*n); fc.update()
