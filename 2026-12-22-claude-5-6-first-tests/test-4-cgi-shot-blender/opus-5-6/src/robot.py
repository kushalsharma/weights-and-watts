"""Robot + watering can. Local frame: +X forward, +Y robot's left, +Z up. Each rigid part has its origin at its joint."""
from lib import *
from mats import M
DIM=dict(hipy=.019,thigh=.025,shin=.025,ankle=.016,shz=.062,shy=.0425,upper=.052,fore=.052,grip=.0135,neck=.0815)
Xax=np.array([[0,0,1.],[1,0,0],[0,1,0]])                     # local (x,y,z)->(left,up,forward)
def outline(hx,hy,rc,k=9):
    P=[]
    for i,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for a in np.linspace(i*np.pi/2,(i+1)*np.pi/2,k): P.append((sx*(hx-rc)+rc*np.cos(a),sy*(hy-rc)+rc*np.sin(a)))
    return np.array(P)
def loft(hx,hy,rc,prof,k=9,sub=5):
    """rounded-rect cross-section swept through (inset,z) profile, closed with flat caps"""
    rings=[]
    for d,z in prof:
        d=min(d,min(hx,hy)-1e-4); o=outline(hx-d,hy-d,max(rc-d,1e-4),k); o2=[]
        for i in range(4):
            seg=o[i*k:(i+1)*k]; nx=o[((i+1)%4)*k]; o2.append(seg); o2.append(seg[-1]+(nx-seg[-1])*np.linspace(0,1,sub+2)[1:-1,None])
        o=np.concatenate(o2); rings.append(np.c_[o,np.full(len(o),z)])
    n=len(rings[0]); V=np.concatenate(rings); F=grid_faces(len(prof),n,closev=True)[:,::-1]; caps=[]
    for i,fl in((0,True),(len(prof)-1,False)):
        c=len(V)+len(caps); a=np.arange(n)+i*n; b=np.roll(a,-1); t=np.stack([np.full(n,c),a,b,np.full(n,c)],1); caps.append((rings[i].mean(0),t[:,[0,2,1]] if fl else t[:,:3]))
    return (V,F),[(np.concatenate([V,[caps[0][0]],[caps[1][0]]]),np.concatenate([caps[0][1],caps[1][1]]))]
def addloft(A,m,hx,hy,rc,prof,loc=(0,0,0),rot=None,k=9,rr=.0012):
    a,c=loft(hx,hy,rc,rprof(prof,rr,5),k); A.add(a,m,loc,rot); A.add(c[0],m,loc,rot)
def dome(z0,z1,dmax,k=9): t=np.linspace(0,np.pi/2,k); return [(dmax*(1-np.cos(a)),z0+(z1-z0)*np.sin(a)) for a in t]
def ball(r,sub=3): return ico(r,sub)
def rivets(A,pts,r=.0011,m='steel'):
    for p in pts: A.add(ico(r,2),M[m],p)
def bellows(L,r0,r1,n,seg=28):
    p=[]; 
    for i in range(n*6+1): t=i/(n*6); p.append((r0+(r1-r0)*(.5+.5*np.cos(t*n*2*np.pi)),t*L))
    return lathe(p,seg)

def build(col,eyes):
    D=DIM; O={}; Rr=lambda p,s: (p[0],s*p[1],p[2]); ycap=lambda s: rot('X',-s*np.pi/2)      # +Z -> +/-Y
    # ---- body (origin: hip centre)
    A=Acc(); bz=.0
    addloft(A,M['teal'],.0265,.0365,.017,[(.012,-.004),(.003,-.002),(.0,.006),(.0,.0265),(.0025,.0275)])
    addloft(A,M['dark'],.0250,.0350,.016,[(.0,.020),(.0,.036)])
    p=[(.003,.0285),(.0,.0295),(-.0012,.045),(-.0008,.060)]+dome(.060,.0785,.016)[1:]; addloft(A,M['teal'],.0268,.0368,.018,p,rr=.0010)
    A.add(bellows(.0125,.0100,.0128,3),M['rubber'],(0,0,.0765)); A.add(lathe(rprof([(1e-5,0),(.0162,0),(.0162,.003),(.013,.0042),(1e-5,.0042)],.001),40),M['brass'],(0,0,.0755))
    fx=.0275
    addloft(A,M['cream'],.0215,.0145,.005,[(0,-.003),(0,.0010),(.0012,.0018)],(fx,0,.0505),Xax)                       # chest hatch
    rivets(A,[(fx+.0018,y,z) for y in(-.018,.018) for z in(.0395,.0615)],.0010)
    A.add(lathe(rprof([(1e-5,0),(.0068,0),(.0068,.0024),(.0056,.0030),(.0052,.0012),(1e-5,.0012)],.0005),36),M['brass'],(fx+.0012,.0105,.0535),basis((1,0,0),(0,1,0)))   # gauge
    A.add(lathe([(1e-5,0),(.0052,0)],30),M['cream'],(fx+.0028,.0105,.0535),basis((1,0,0),(0,1,0))); A.add(boxm((.0004,.0006,.0044),(0,0,.0016)),M['led'],(fx+.0032,.0105,.0535),rot('X',-.7))
    A.add(ico(.0013,2),M['led'],(fx+.0016,.0005,.0445)); A.add(lathe([(.0014,0),(.0024,0),(.0024,.0012),(.0014,.0012)],20),M['steel'],(fx+.0014,.0005,.0445),basis((1,0,0)))
    for s in(-1,1):
        for i in range(4): addloft(A,M['dark'],.0085,.00095,.0009,[(0,-.001),(0,.0004)],(-.004,s*.0366,.0085+i*.0042),basis((0,s,0),(1,0,0)),4,.0002)
        A.add(lathe(rprof([(1e-5,-.004),(.0118,-.004),(.0118,.0015),(.0095,.0035),(1e-5,.0035)],.0012),36),M['cream'],(0,s*.0365,D['shz']),ycap(s))
        rivets(A,[(x,s*.0367,z) for x in(-.017,.017) for z in(.023,.0335)],.0009)
        A.add(lathe(rprof([(1e-5,0),(.0098,0),(.0098,.005),(.0080,.0065),(1e-5,.0065)],.001),30),M['steel'],(0,s*D['hipy'],-.0085))
    A.add(rbox((.016,.050,.044),.006,18),M['cream'],(-.0325,0,.044)); T=rot('Y',np.radians(-32)); A.add(rbox((.004,.066,.040),.0018,12),M['steel'],(-.047,0,.071),T)      # pack + solar panel
    for i in range(3):
        for j in range(2): A.add(rbox((.0012,.0195,.0175),.0005,6),M['visor'],V3(-.047,0,.071)+T@V3(-.0021,(i-1)*.0208,(j-.5)*.0188),T)
    O['body']=A.obj('Robot body',col,38,True)
    # ---- stencilled number
    cu=bpy.data.curves.new('n07','FONT'); cu.body='07'; cu.size=.0135; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.extrude=.00012; t=bpy.data.objects.new('t',cu); col.objects.link(t); bpy.context.view_layer.update(); me=bpy.data.meshes.new_from_object(t); bpy.data.objects.remove(t); me.materials.clear(); me.materials.append(M['stencil'])
    me.transform(Matrix.Translation((fx+.0019,-.0085,.0505))@Matrix(Xax.tolist()).to_4x4()); O['num']=bpy.data.objects.new('Robot number',me); col.objects.link(O['num'])
    # ---- head (origin: neck pivot)
    A=Acc(); hz=.0405; bul=lambda V: V*(1+.035*(1-(V[:,[1]]/.047)**2)*np.array([0,0,1.]))*(1+.03*(1-(V[:,[2]]/.033)**2)*np.array([0,1.,0]))
    A.add(rbox((.066,.094,.064),.0235,56,bul),M['teal'],(0,0,hz)); 
    A.add(lathe(rprof([(1e-5,0),(.0145,0),(.0145,.004),(1e-5,.004)],.001),36),M['steel'],(0,0,.0055))
    f0=.0300; a,c=loft(.0385,.0238,.0165,rprof([(.0045,.0010),(.0040,.0052),(.0012,.0056),(.0,.0040),(-.0006,-.006)],.0010,5),10); A.add(a,M['cream'],(f0,0,hz),Xax)
    vis=[(0,-.002),(0,.0012)]+[(x,.0012+.0021*(1-(1-x/.019)**2)) for x in np.linspace(.0006,.019,12)]; a,c=loft(.0348,.0201,.0130,vis,10); A.add(a,M['visor'],(f0,0,hz),Xax); A.add(c[0],M['visor'],(f0,0,hz),Xax)
    rivets(A,[(f0+.0050,y,hz+z) for y,z in((-.0345,.0),(.0345,.0))],.0008)
    for s in(-1,1):
        A.add(lathe(rprof([(1e-5,-.004),(.0150,-.004),(.0150,.0022),(.0130,.0040),(.0098,.0040),(.0090,.0022),(1e-5,.0022)],.0010),44),M['cream'],(-.003,s*.0478,hz),ycap(s))
        A.add(lathe(rprof([(1e-5,0),(.0072,0),(.0062,.0052),(1e-5,.0060)],.0012),32),M['brass'],(-.003,s*.0495,hz),ycap(s)); A.add(boxm((.0075,.0012,.0008),(0,0,.0062)),M['dark'],(-.003,s*.0495,hz),ycap(s)@rot('Z',.6))
    A.add(lathe(rprof([(1e-5,0),(.0075,0),(.0068,.0030),(.0035,.0045),(1e-5,.0045)],.0010),30),M['brass'],(-.010,.024,hz+.0312),rot('X',-.16))
    for i in range(5): A.add(rbox((.028,.0016,.0014),.0006,5),M['dark'],(-.006,-.008-i*.0040,hz+.0333-.00005*i*i))
    O['head']=A.obj('Robot head',col,38,True)
    # ---- eyes: polar disc with expression shape keys
    for s,n in((1,'eyeL'),(-1,'eyeR')):
        nr,ns=9,40; r=np.linspace(0.02,1,nr)[:,None]; a=np.linspace(0,2*np.pi,ns,endpoint=False)[None]; ca,sa=np.cos(a),np.sin(a); e=.80; X=(r*np.sign(ca)*np.abs(ca)**e).ravel(); Y=(r*np.sign(sa)*np.abs(sa)**e).ravel(); w,h=.0066,.0098
        dm=.0004*(1-(np.repeat(r,ns,1).ravel())**2); mk=lambda x,y: np.stack([dm,x,y],1); A=Acc(); F=np.concatenate([grid_faces(nr,ns,closev=True)]); A.add((mk(X*w,Y*h),F),M['eye'],uv=np.stack([X*.5+.5,Y*.5+.5],1)); A.add((mk(X*w,Y*h)[:ns],np.stack([np.zeros(ns-2,int),np.arange(1,ns-1),np.arange(2,ns)],1)),M['eye'],uv=np.stack([X*.5+.5,Y*.5+.5],1)[:ns])
        o=A.obj('Robot '+n,eyes,0); o.shape_key_add(name='Basis'); full=lambda G: np.concatenate([G,G[:ns]])
        for nm,G in(('blink',mk(X*w*1.08,Y*h*.075-.0006)),('happy',mk(X*w*1.22,h*(.42-.98*X**2)+Y*h*.25)),('strain',mk(X*w*1.04,Y*h*.50-.0008+s*-X*h*.10))): k=o.shape_key_add(name=nm); k.data.foreach_set('co',full(G).astype(np.float32).ravel())
        O[n]=o
    D['eye']=(f0+.00345,.0168,hz-.0002)
    # ---- antenna
    A=Acc(); t=np.linspace(0,1,90); A.add(tube(np.stack([.0024*np.cos(t*6*2*np.pi),.0024*np.sin(t*6*2*np.pi),t*.011],1),.00062,6),M['steel']); A.add(tube([(0,0,.0),(0,0,.018),(0,0,.034)],.0008,8),M['steel']); A.add(ball(.0040),M['brass'],(0,0,.0365)); A.add(lathe([(1e-5,0),(.0022,0),(.0022,.003),(.0010,.0036)],16),M['brass'],(0,0,.0305)); O['ant']=A.obj('Robot antenna',col,38,True); D['ant']=(-.010,.024,hz+.0355)
    # ---- arms / hands
    for s,n in((1,'L'),(-1,'R')):
        A=Acc(); A.add(ball(.0086),M['brass']); A.add(bellows(.033,.0044,.0060,8,22),M['rubber'],(0,0,.0075)); A.add(lathe(rprof([(.003,0),(.0072,0),(.0072,.0045),(.003,.0045)],.0009),26),M['steel'],(0,0,.0395)); O['up'+n]=A.obj('Robot upper arm '+n,col,38,True)
        A=Acc(); A.add(ball(.0072),M['brass']); A.add(lathe(rprof([(1e-5,-.0078),(.0045,-.0078),(.0045,.0078),(1e-5,.0078)],.0008),22),M['steel'],(0,0,0),rot('X',np.pi/2))
        A.add(lathe(rprof([(.004,.0050),(.0068,.0050),(.0076,.0100),(.0106,.0330),(.0102,.0372),(.0060,.0385)],.0022,6),40),M['teal']); A.add(lathe(rprof([(.0050,.0365),(.0110,.0365),(.0110,.0405),(.0050,.0405)],.0008),36),M['cream']); A.add(lathe([(.0048,.039),(.0052,.043),(.0045,.053)],20),M['rubber']); O['fo'+n]=A.obj('Robot forearm '+n,col,38,True)
        A=Acc(); g=D['grip']; A.add(ball(.0056),M['steel']); A.add(rbox((.0175,.0125,.0075),.0030,16),M['cream'],(0,0,.0055))
        for x,sg in((-.0055,1),(.0055,1),(0,-1)):
            a=np.linspace(np.radians(-62),np.radians(152 if sg>0 else 62),16); q=np.stack([np.full(16,x),sg*np.cos(a)*.0064,g+np.sin(a)*.0062],1); A.add(tube(q,np.concatenate([np.linspace(.0030,.0026,14),[.0021,.0012]]),12),M['rubber']); A.add(ball(.0031,2),M['steel'],q[0]); A.add(ball(.0029,2),M['steel'],q[7])
        O['ha'+n]=A.obj('Robot hand '+n,col,38,True)
        # legs
        A=Acc(); A.add(ball(.0080),M['steel']); A.add(bellows(.020,.0058,.0074,4,24),M['rubber'],(0,0,.004)); O['th'+n]=A.obj('Robot thigh '+n,col,38,True)
        A=Acc(); A.add(ball(.0076),M['brass']); A.add(lathe(rprof([(1e-5,-.0088),(.0046,-.0088),(.0046,.0088),(1e-5,.0088)],.0008),22),M['steel'],(0,0,0),rot('X',np.pi/2)); A.add(lathe(rprof([(.004,.0035),(.0074,.0035),(.0098,.0170),(.0098,.0200),(.005,.0215)],.0016,6),36),M['cream']); O['sh'+n]=A.obj('Robot shin '+n,col,38,True)
        A=Acc(); off=(.0065,0,0); addloft(A,M['rubber'],.0225,.0155,.0145,[(.0012,-.016),(0,-.0152),(0,-.0100),(.0015,-.0096)],off,rr=.0008)
        for i in range(6): A.add(rbox((.0022,.0318,.0022),.0006,5),M['rubber'],(-.0085+i*.006,0,-.0148))
        addloft(A,M['teal'],.0212,.0142,.0135,[(0,-.0098),(-.0004,-.0070)]+dome(-.0070,.0020,.0105)[1:],off); A.add(lathe(rprof([(1e-5,0),(.0092,0),(.0092,.0040),(.0066,.0052),(1e-5,.0052)],.0009),30),M['brass'],(0,0,.0)); A.add(ball(.0074),M['steel'],(0,0,.002)); O['ft'+n]=A.obj('Robot foot '+n,col,38,True)
    return O

CAN=dict(h=.076,tip=V3(.0838,0,-.0112),exitd=nrm(V3(.80,0,.60)),rear=V3(-.0365,0,-.0190),rose=.0113)
def can(col):
    """origin = top of the handle (where the load hangs)"""
    z=-CAN['h']; A=Acc(); w=[(1e-5,.0014),(.0225,.0014),(.0232,0),(.0250,.0012),(.0250,.0095),(.0259,.0105),(.0259,.0120),(.0250,.0130),(.0250,.0345),(.0259,.0355),(.0259,.0370),(.0250,.0380),(.0250,.0462),(.0262,.0472),(.0262,.0486),(.0244,.0486),(.0240,.046),(.0240,.004),(1e-5,.004)]
    V,F=lathe(rprof(w,.0007,4),72); a=np.arctan2(V[:,1],V[:,0]); d=1-.035*np.exp(-((a+1.25)/.28)**2-((V[:,2]-.022)/.009)**2)-.022*np.exp(-((a+2.2)/.2)**2-((V[:,2]-.034)/.008)**2); V=V*np.stack([d,d,np.ones_like(d)],1); A.add((V,F),M['zinc'],(0,0,z))
    V,F=lathe([(.0246*np.cos(t),.0486+.0085*np.sin(t)) for t in np.linspace(0,np.pi/2-.02,14)],72); k=(V[F][:,:,0]>.0015).all(1); A.add((V,F[k]),M['zinc'],(0,0,z)); A.add((V*[.96,.96,1]-[0,0,.0008],F[k][:,::-1]),M['zinc'],(0,0,z))
    A.add(lathe([(1e-5,.0375),(.0241,.0375)],40),M['water'],(0,0,z))
    s=spline([(.0225,0,.0110),(.034,0,.0165),(.052,0,.0345),(.066,0,.0510),(.0740,0,.0572)],34); A.add(tube(s,np.linspace(.0060,.0037,34),24,False),M['zinc'],(0,0,z)); A.add(lathe(rprof([(.0045,0),(.0088,0),(.0075,.0035),(.0045,.0035)],.0008),30),M['zinc'],(.0232,0,z+.0112),basis((.9,0,.43),(0,1,0)))
    e=CAN['exitd']; T=basis(e,(0,1,0)); tip=CAN['tip']; A.add(lathe(rprof([(.0036,-.0125),(.0046,-.0125),(.0046,-.0095),(.0108,-.0015),(.0119,-.0010),(.0119,.0008),(.0108,.0012),(.0060,.0022),(1e-5,.0026)],.0007,4),44),M['copper'],tip,T)
    H=[(0,0)]+[(.0040*np.cos(a),.0040*np.sin(a)) for a in np.arange(5)*2*np.pi/5]+[(.0080*np.cos(a),.0080*np.sin(a)) for a in np.arange(10)*2*np.pi/10+.2]
    for x,y in H: r=np.hypot(x,y); A.add(lathe([(1e-5,0),(.00062,0)],10),M['dark'],tip+T@V3(x,y,.00275-.0014*(r/.0108)**2+.00003),T)
    CAN['holes']=[T@V3(x,y,.0026) for x,y in H]; CAN['T']=T
    A.add(tube(spline([(.012,0,.0555),(.034,0,.0520),(.0575,0,.0425)],14),.0011,8),M['zinc'],(0,0,z))
    h=spline([(.0165,0,.0530),(.0160,0,.0640),(.0085,0,.0745),(-.004,0,.0766),(-.021,0,.0725),(-.0350,0,.0600),(-.0405,0,.0440),(-.0355,0,.0270),(-.0240,0,.0170)],70); A.add(tube(h,.0024,14),M['zinc'],(0,0,z)); q=h[(h[:,0]<.0085)&(h[:,0]>-.0105)&(h[:,2]>.06)]; A.add(tube(q,.0032,16),M['brass'],(0,0,z))
    for p in((.0165,0,.0530),(-.0245,0,.0175)): A.add(ico(.0036,2),M['zinc'],(p[0],0,z+p[2]))
    return A.obj('Watering can',col,38,True)
