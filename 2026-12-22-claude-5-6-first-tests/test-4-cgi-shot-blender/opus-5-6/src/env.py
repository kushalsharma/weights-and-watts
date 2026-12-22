"""Greenhouse, window, sill and dressing."""
from lib import *
from mats import M,SUN,sky_nodes,treemat
R=np.random.default_rng(7)
HW,ZF,ZK,ZE,ZR,Y0,Y1=2.5,-.85,-.25,1.35,3.0,.13,15.4          # half width, floor, knee wall, eave, ridge, y range
YW=.135                                                      # window plane
AIM=V3(-.02,-.01,.13)                                         # where the hero sunbeam must arrive unobstructed
def sun_clear(P,rad):
    d=np.asarray(P)-AIM; t=d@SUN; return (np.linalg.norm(d-t[...,None]*SUN,axis=-1)>rad)|(t<0)

def world(sc,strength=1.0):
    w=bpy.data.worlds.new('Sunrise'); w.use_nodes=True; w.node_tree.nodes.clear(); N=NT(w.node_tree); g=N.n('ShaderNodeTexCoord').outputs['Generated']; lp=N.n('ShaderNodeLightPath').outputs['Is Camera Ray']
    b=N.n('ShaderNodeBackground',{0:sky_nodes(N,g),1:strength}); o=N.n('ShaderNodeOutputWorld'); N.set(o.inputs[0],b.outputs[0]); sc.world=w; w.cycles.sampling_method='MANUAL'; w.cycles.sample_map_resolution=512
    return w
def prof(k=9):
    """half section, eave -> ridge -> other eave"""
    a=np.linspace(0,np.pi,2*k+1); return np.stack([-HW*np.cos(a),ZE+(ZR-ZE)*np.sin(a)],1)

def nave(C):
    A=Acc(); B=Acc(); P=prof(); full=np.concatenate([[[-HW,ZK]],P,[[HW,ZK]]]); bays=np.arange(Y0+.42,Y1+.01,1.15)
    def sweep(y,w,dp,mat,acc,pts=full):
        c=np.array([[p[0],y,p[1]] for p in pts]); T,_,_=frames(c); n=np.cross(T,[0,1.0,0]); V=np.stack([c+n*a*dp+np.array([0,b*w,0]) for a,b in((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))],1).reshape(-1,3); acc.add((V,grid_faces(len(c),4,closev=True)),mat)
    for y in bays: sweep(y,.035,.075,M['iron'],A)
    for y in np.arange(Y0+.42-1.15*2/3+.0,Y1,1.15/3):
        if Y0<y and np.min(np.abs(bays-y))>.05: sweep(y,.014,.026,M['iron'],A)
    L=Y1-Y0; ym=(Y0+Y1)/2
    for (x,z),s in zip(list(P[[0,3,6,9,12,15,18]])+[(-HW,.55),(HW,.55),(-HW,ZK),(HW,ZK)],[.06,.022,.022,.07,.022,.022,.06,.025,.025,.06,.06]): A.add(boxm((s,L,s),(x,ym,z)),M['iron'])
    for y in bays[1::2]:                                       # tie rods + little ring
        c=spline([(-HW,y,ZE),(0,y,ZE+.10),(HW,y,ZE)],16); A.add(tube(c,.008,6),M['iron']); A.add(tube([(0,y,ZE+.1),(0,y,ZR)],.006,6),M['iron'])
    # panes (missing / slipped / grimy)
    ys=np.concatenate([np.arange(Y0+.42-1.15*2/3,Y1,1.15/3)]); seg=[(full[i],full[i+1]) for i in range(len(full)-1)]; seg=[((-HW,ZK),(-HW,.55)),((-HW,.55),(-HW,ZE))]+seg[1:-1]+[((HW,ZE),(HW,.55)),((HW,.55),(HW,ZK))]
    uvq=np.array([[0,0],[1,0],[1,1],[0,1]],float); n=0
    for i,(a,b) in enumerate(seg):
        a,b=np.array(a),np.array(b)
        if a[1]>b[1]: a,b=b,a
        for y in ys:
            q=np.array([[a[0],y+.007,a[1]],[a[0],y+.376,a[1]],[b[0],y+.376,b[1]],[b[0],y+.007,b[1]]]); c=q.mean(0); miss=.16 if i in(0,1,len(seg)-1,len(seg)-2) else .26
            if R.random()<miss or not sun_clear(c,.42): continue
            q=q+R.normal(0,.0016,(4,3)); r=R.random()
            if R.random()<.14:                                 # broken: keep an irregular corner
                k=R.integers(0,4); q2=np.array([q[k],q[k]+(q[(k+1)%4]-q[k])*R.uniform(.5,1),q[k]+(q[(k+2)%4]-q[k])*R.uniform(.25,.6),q[k]+(q[(k+3)%4]-q[k])*R.uniform(.4,1)]); u=np.array([uvq[k],uvq[(k+1)%4],[.5,.5],uvq[(k+3)%4]]); B.add((q2,np.array([[0,1,2,3]])),M['pane'],uv=u,rnd=r)
            else: B.add((q,np.array([[0,1,2,3]])),M['pane'],uv=uvq,rnd=r)
    # far gable
    pg=lambda x: ZE+(ZR-ZE)*np.sqrt(max(0,1-(x/HW)**2))
    for x in np.linspace(-HW,HW,13)[1:-1]:
        if abs(x)<.45: continue
        A.add(boxm((.024,.03,pg(x)-ZK),(x,Y1,(pg(x)+ZK)/2)),M['iron'])
    for z,h in((ZE,.06),(.55,.024),(2.1,.024)): 
        w=HW if z<=ZE else HW*np.sqrt(1-((z-ZE)/(ZR-ZE))**2); A.add(boxm((2*w,.04,h),(0,Y1,z)),M['iron'])
    for x in(-.47,.47): A.add(boxm((.07,.07,ZE-ZF),(x,Y1,(ZE+ZF)/2)),M['iron'])
    th=np.radians(62); D=Acc()                                 # door, hanging ajar
    for bx in(((.86,.03,.05),(.43,0,0)),((.86,.03,.05),(.43,0,.95)),((.86,.03,.12),(.43,0,1.98)),((.06,.03,2.0),(.03,0,1.0)),((.06,.03,2.0),(.83,0,1.0)),((.02,.02,2.0),(.43,0,1.0))): V,F=boxm(*bx); A.add((V,F),M['iron'],(-.44,Y1-.02,ZF+.05),rot('Z',-th))
    zs=[ZK,.55,ZE,2.1,2.7]; xs=np.linspace(-HW,HW,13)
    for x0,x1 in zip(xs,xs[1:]):
        for z0,z1 in zip(zs,zs[1:]):
            t=[min(z1,pg(x0*.995)),min(z1,pg(x1*.995))]
            if (abs((x0+x1)/2)<.45 and z0<ZE-.1) or max(t)<=z0 or R.random()<.38: continue
            B.add((np.array([[x0,Y1,z0],[x1,Y1,z0],[x1,Y1,max(z0,t[1])],[x0,Y1,max(z0,t[0])]]),np.array([[0,1,2,3]])),M['pane'],uv=uvq,rnd=R.random())
    W=Acc()
    for x in(-HW,HW): W.add(boxm((.23,L,ZK-ZF),(x,ym,(ZK+ZF)/2)),M['brick'])
    for x in(-1.5,1.5): W.add(boxm((2.06,.23,ZK-ZF),(x,Y1,(ZK+ZF)/2)),M['brick'])
    W.add(boxm((3*HW,.24,.80),(0,.02,-.05-.40)),M['brick']); W.add(boxm((2*HW+.6,L+.6,.04),(0,ym,ZF-.02)),M['floor'])
    A.obj('Greenhouse iron frame',C['Env'],30); W.obj('Greenhouse masonry',C['Env'],30); g=B.obj('Greenhouse panes',C['Glass'],0); return g

def strip(P,w,up):
    """flat ribbon along P"""
    T=nrm(np.gradient(P,axis=0)); s=nrm(np.cross(T,up)); w=np.asarray(w)[:,None]; return np.stack([P-s*w,P+s*w],1).reshape(-1,3),grid_faces(len(P),2)
IVY=np.array([[0,0,0],[.30,.10,.04],[.50,.02,.02],[.38,.36,.05],[.52,.62,.0],[.24,.62,.06],[0,1.0,-.06],[-.24,.62,.06],[-.52,.62,.0],[-.38,.36,.05],[-.50,.02,.02],[-.30,.10,.04],[0,.45,-.03]])
IVF=np.array([[12,i,i+1] for i in range(0,11)]+[[12,11,0]])
def scatter(tmpl,F,P,Rm,S,acc,mat,rnd):
    V=(np.einsum('nij,kj->nki',Rm,tmpl)*S[:,None,None]+P[:,None]).reshape(-1,3); n,k=len(P),len(tmpl); acc.add((V,(F[None]+np.arange(n)[:,None,None]*k).reshape(-1,F.shape[1])),mat,rnd=np.repeat(rnd,k),uv=np.tile(tmpl[:,:2]+[.5,0],(n,1)))
def randrot(n,normal,spread):
    z=nrm(np.asarray(normal)+R.normal(0,spread,(n,3))); x=nrm(np.cross(z,R.normal(0,1,(n,3)))); return np.stack([x,np.cross(z,x),z],2)

def vegetation(C):
    A=Acc(); lp=[];ln=[];ls=[]
    def strand(P,dens,size,out,gate=1.0):
        P=np.asarray(P); A.add(tube(P,np.linspace(.006,.0025,len(P)),5),M['twig']); n=int(len(P)*dens); i=R.integers(0,len(P),n); q=P[i]+R.normal(0,.035,(n,3)); k=sun_clear(q,.36); q=q[k]; lp.append(q); ln.append(np.tile(nrm(np.asarray(out,float)),(len(q),1))); ls.append(R.uniform(.6,1.25,len(q))*size)
    P=prof(24)
    for y in np.arange(Y0+.42,Y1,1.15):                       # climbing the ribs
        for side in(-1,1):
            if R.random()<.30: continue
            hero=side<0 and 3.6<y<6.8; e=R.uniform(.25,1.0)*(.35 if hero else 1); q=P if side<0 else P[::-1]; m=max(4,int(25*e)); z=np.linspace(ZF,ZE,14); path=np.concatenate([np.stack([np.full(14,side*(HW-.05)),z],1),q[:m]*[.985,.985]]); path3=np.stack([path[:,0],y+np.cumsum(R.normal(0,.03,len(path))),path[:,1]],1)
            for _ in range(R.integers(1,4)): strand(path3+R.normal(0,.03,path3.shape),11,.075,(-side*.6,-.5,.5))
    for _ in range(30):                                       # hanging curtains
        y=R.uniform(1.6,Y1-1); a=R.uniform(.12,np.pi-.12); x=-HW*np.cos(a); z=ZE+(ZR-ZE)*np.sin(a); l=R.uniform(.35,1.35); n=int(l*22); t=np.linspace(0,1,n); c=np.stack([x+np.cumsum(R.normal(0,.008,n)),y+np.cumsum(R.normal(0,.008,n)),z-t*l],1); 
        for _ in range(R.integers(1,4)): strand(c*[1,1,1]+R.normal(0,.05,3),3.6,.062,(0,-1,.2))
    for side in(-1,1):                                        # along eaves
        for _ in range(4): y=np.linspace(*(np.sort(R.uniform(Y0+.5,Y1,2))),60); strand(np.stack([np.full(60,side*(HW-.06)),y,ZE+np.cumsum(R.normal(0,.012,60))],1),6,.07,(-side,-.5,.2))
    p=np.concatenate(lp); n=len(p); scatter(IVY,IVF,p,randrot(n,np.concatenate(ln),.55),np.concatenate(ls),A,M['ivy'],R.random(n))
    def tuft(c,nb,h,sp,w,droop=1.0):
        for _ in range(nb):
            a=R.uniform(0,2*np.pi); d=V3(np.cos(a),np.sin(a),0); hh=h*R.uniform(.55,1.2); t=np.linspace(0,1,7)[:,None]; q=np.asarray(c)+d*R.uniform(0,sp*.25)+d*sp*droop*t**1.7*R.uniform(.5,1.2)+V3(0,0,1)*hh*(t-.42*droop*t**2.6); A.add(strip(q,w*(1-np.linspace(0,1,7)**2)*.5+.0004,V3(-d[1],d[0],.0)@np.array([[0,1,0],[-1,0,0],[0,0,1.0]])),M['ivy'],rnd=R.uniform(0,1))
    for _ in range(95): s=R.choice([-1,1]); tuft((s*R.uniform(.62,1.25),R.uniform(1.3,Y1),ZF),R.integers(8,20),R.uniform(.15,.5),R.uniform(.10,.30),.012)
    for _ in range(34): tuft((R.choice([-1,1])*R.uniform(1.45,2.1),R.uniform(1.4,Y1-.5),-.08),R.integers(12,26),R.uniform(.18,.48),R.uniform(.12,.32),.016)
    o=A.obj('Ivy, ferns and weeds',C['Env'],0); return o

def potprof(r,h,t=.006): return rprof([(1e-5,0),(r*.68,0),(r*.93,h*.74),(r*1.06,h*.74),(r*1.10,h*.98),(r*1.08,h),(r*1.0,h),(r*.96,h*.86),(r*.62,h*.1),(1e-5,h*.1)],.0022,4)
def benches(C):
    A=Acc()
    for s in(-1,1):
        for y0,y1 in((1.05,4.7),(5.4,9.2),(9.9,14.6)):
            for x in np.linspace(1.36,2.14,7): 
                if R.random()<.09: continue
                A.add(boxm((.095,y1-y0,.022),(s*x,(y0+y1)/2,-.11+R.normal(0,.003))),M['bench'],rot=rot('Z',R.normal(0,.002)))
            for y in np.arange(y0+.15,y1,1.1):
                for x in(1.36,2.14): A.add(boxm((.035,.035,.74),(s*x,y,-.48)),M['iron'])
                A.add(boxm((.84,.035,.035),(s*1.75,y,-.14)),M['iron'])
            for _ in range(int((y1-y0)*4.6)):
                r=R.uniform(.045,.10); y=R.uniform(y0+.1,y1-.1); x=s*R.uniform(1.42,2.08); 
                if not sun_clear(V3(x,y,.0),.30): continue
                A.add(lathe(potprof(r,r*1.75),22),M['oldpot'],(x,y,-.098) if R.random()<.8 else (x,y,-.098+r*.95),rot('Z',R.uniform(0,6))@(np.eye(3)))
                if R.random()<.35:
                    for _ in range(4): a=R.uniform(0,6.28); q=spline([(x,y,-.1+r*1.5),(x+.03*np.cos(a),y+.03*np.sin(a),r*2.2),(x+.10*np.cos(a),y+.10*np.sin(a),r*2.2+R.uniform(.05,.25))],9); A.add(tube(q,np.linspace(.003,.001,9),5),M['twig'])
    A.obj('Benches and old pots',C['Env'],35)

def window(C):
    A=Acc(); z0,z1=.012,.455
    def bar(sz,c): A.add(rbox(sz,.004,8),M['wframe'],c)
    for x,w in((-.52,.06),(.40,.045),(1.06,.07),(-1.15,.07)): bar((w,.055,1.3),(x,YW,.62)); bar((w*.5,.075,1.3),(x,YW,.62))
    for z,h in((.018,.036),(z1+.02,.040),(1.25,.07)): bar((2.3,.055,h),(-.04,YW,z))
    A.obj('Window frame',C['Set'],35)
    # broken pane: star-shaped hole, separate jagged shards still held in the putty
    x0,x1=-.495,.382; zb,zt=.034,z1+.004; cx,cz=-.03,.21; G=Acc(); th=.003
    ang=np.sort(np.concatenate([np.linspace(0,2*np.pi,30,endpoint=False)+R.uniform(-.09,.09,30)])); cor=[np.arctan2(z-cz,x-cx)%(2*np.pi) for x in(x0,x1) for z in(zb,zt)]; ang=np.sort(np.concatenate([ang%(2*np.pi),cor])); pts=[]
    for a in ang:
        d=np.array([np.cos(a),np.sin(a)]); t=min([(x1-cx)/d[0] if d[0]>1e-6 else 9,(x0-cx)/d[0] if d[0]<-1e-6 else 9,(zt-cz)/d[1] if d[1]>1e-6 else 9,(zb-cz)/d[1] if d[1]<-1e-6 else 9]); up=d[1]>-.25
        reach=R.uniform(.06,.40)**1.0 if up else R.uniform(.02,.12); reach=R.choice([reach,reach*.35]); inner=max(t*(1-reach),.245 if up else .10); pts.append((np.array([cx,cz])+d*t,np.array([cx,cz])+d*min(inner,t-.006)))
    n=len(pts)
    for i in range(n):
        (b0,p0),(b1,p1)=pts[i],pts[(i+1)%n]
        if R.random()<.16: continue
        q=np.array([b0,b1,p1,p0]); V=np.concatenate([np.stack([q[:,0],np.full(4,YW-th/2),q[:,1]],1),np.stack([q[:,0],np.full(4,YW+th/2),q[:,1]],1)]); c=V.mean(0); V=c+(V-c)*.997; V[:,1]+=(V[:,2]-cz)*R.normal(0,.006)
        G.add((V,np.array([[0,1,2,3],[7,6,5,4],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]])),M['glass'])
    for _ in range(17):                                         # fallen splinters on the sill
        k=R.integers(3,6); a=np.sort(R.uniform(0,2*np.pi,k)); r=R.uniform(.006,.024); q=np.stack([np.cos(a)*r*R.uniform(.5,1.3,k),np.sin(a)*r],1); xy=np.array([R.uniform(-.42,.36),R.uniform(.075,.112)]); V=np.concatenate([np.c_[q,np.zeros(k)],np.c_[q,np.full(k,.0028)]]); f=[[i,(i+1)%k,k+(i+1)%k,k+i] for i in range(k)]; T=[[0,i,i+1] for i in range(1,k-1)]
        Rm=rot('X',R.normal(0,.12))@rot('Y',R.normal(0,.12)); G.add((V,np.array(f)),M['glass'],(*xy,.0035),Rm); G.add((V,np.array([t[::-1] for t in T]+[[k+x for x in t] for t in T])),M['glass'],(*xy,.0035),Rm)
    G.obj('Broken window glass',C['Glass'],20)
    P=Acc(); uv=np.array([[0,0],[1,0],[1,1],[0,1]],float)
    for xa,xb,r in((.42,1.03,.35),(-1.12,-.55,.7)): P.add((np.array([[xa,YW,zb],[xb,YW,zb],[xb,YW,zt],[xa,YW,zt]]),np.array([[0,1,2,3]])),M['panew'],uv=uv,rnd=r)
    P.obj('Window side panes',C['Glass'],0)

def sill(C):
    im=bpy.data.images.load(os.path.join(TEX,'sill_height.png')); w,h=im.size; px=np.empty(w*h*4,np.float32); im.colorspace_settings.name='Non-Color'; im.pixels.foreach_get(px); H=px.reshape(h,w,4)[...,0]
    nx,ny=1500,360; x=np.linspace(-.78,.80,nx); s=np.linspace(0,.372,ny); yb,yf=.165,-.170; flat=yb-yf; r=.007
    y=np.where(s<flat,yb-s,yf-r*np.sin(np.clip((s-flat)/r,0,np.pi/2))); z=np.where(s<flat,0,-r*(1-np.cos(np.clip((s-flat)/r,0,np.pi/2)))-np.clip(s-flat-r*np.pi/2,0,1))
    ny_=np.where(s<flat,0,-np.sin(np.clip((s-flat)/r,0,np.pi/2))); nz=np.where(s<flat,1,np.cos(np.clip((s-flat)/r,0,np.pi/2)))
    u=(x+.80)/1.4; v=s/.34; ui=(u*w).astype(int)%w; vi=(v*h).astype(int)%h; d=(H[np.ix_(vi,ui)].T-.45)*.0026
    V=np.stack([np.repeat(x[:,None],ny,1),y[None]+d*ny_,z[None]+d*nz],-1).reshape(-1,3); UV=np.stack(np.meshgrid(u,v,indexing='ij'),-1).reshape(-1,2)
    A=Acc(); A.add((V,grid_faces(nx,ny)[:,::-1]),M['sill'],uv=UV); A.obj('Window sill',C['Set'],0)

def leafmesh(L,W,nl=16,nw=11,fold=.25,bend=0.0,wave=.0,seed=0,heart=.35):
    """ovate blade along +Y from the origin, +Z up. returns V,F,uv"""
    r=np.random.default_rng(seed); v=np.linspace(0,1,nl); u=np.linspace(-1,1,nw); w=W/2*(np.sin(np.pi*np.clip(v,0,1)**.62))**.80*(1-.25*v)+1e-5; U,Vv=np.meshgrid(u,v,indexing='xy'); ww=w[:,None]*np.ones(nw)
    back=-heart*W*.5*np.abs(U)**1.6*np.exp(-Vv*5)*(1-np.exp(-Vv*20)*.0); x=U*ww; lift=fold*np.abs(x)-.6*fold*np.abs(x)**2/(W/2); wv=wave*L*np.sin(Vv*11+r.uniform(0,6)+U*1.0)*np.abs(U)**2
    a=np.cumsum(np.full(nl,bend/(nl-1))*np.linspace(.4,1.6,nl)); a-=a[0]; dy=np.concatenate([[0],np.cumsum(np.cos(a[1:]))])*L/(nl-1); dz=-np.concatenate([[0],np.cumsum(np.sin(a[1:]))])*L/(nl-1)
    ny,nz=np.sin(a),np.cos(a); h=lift+wv; X=x; Y=dy[:,None]+back+h*ny[:,None]; Z=dz[:,None]+h*nz[:,None]
    return np.stack([X,Y,Z],-1).reshape(-1,3),grid_faces(nl,nw),np.stack([(U+1)/2,1-Vv],-1).reshape(-1,2)

def dressing(C):
    A=Acc()
    for i,(x,y,a,L,b) in enumerate([(-.30,-.055,.6,.050,1.1),(-.245,.045,2.4,.036,-1.4),(.27,-.10,4.0,.047,1.3),(.225,.055,5.2,.034,-1.2),(-.40,.08,1.1,.045,1.5),(.335,.02,.4,.038,1.0),(-.215,-.125,3.5,.030,1.6)]):
        V,F,uv=leafmesh(L,L*.62,fold=.7,bend=b,wave=.05,seed=i); V=V-V.mean(0); w_=np.linalg.svd(V,full_matrices=False)[2]; V=V@(w_.T*np.array([1,1,np.sign(np.linalg.det(w_))])); V=V@rot('X',R.normal(0,.10)).T; V[:,2]-=V[:,2].min()-.0010; A.add((V,F),M['dead'],(x,y,0),rot('Z',a),uv=uv,rnd=R.random()); pass
    # moss cushions in the corners: tiny blades on little mounds
    T=np.array([[-.12,0,0],[.12,0,0],[.05,.05,.6],[0,.12,1.0]]); TF=np.array([[0,1,2],[0,2,3]]); ps=[];ns=[]
    for x,y,r in [(-.462,.092,.030),(-.425,.106,.018),(.352,.096,.026),(.315,.108,.015),(-.34,.110,.014),(-.12,.111,.011),(.19,.111,.013),(.42,.085,.030),(-.49,.05,.018),(.06,.112,.010)]:
        n=int(2600*(r/.02)**2); a=R.uniform(0,2*np.pi,n); q=np.sqrt(R.random(n)); hh=(1-q**2)**.5*r*.42; ps.append(np.stack([x+np.cos(a)*q*r*R.uniform(.8,1.2),y+np.sin(a)*q*r*.6,hh-.001],1)); ns.append(np.stack([np.cos(a)*q,np.sin(a)*q,np.full(n,.9)],1)); V,F=ico(1,3); A.add((V*[r*.93,r*.56,r*.36],F),M['moss'],(x,y,-.001),rnd=.05)
    p=np.concatenate(ps); n=nrm(np.concatenate(ns)+R.normal(0,.35,(len(p),3))); x=nrm(np.cross(n,R.normal(0,1,(len(p),3)))); scatter(T,TF,p,np.stack([x,np.cross(n,x),n],2),R.uniform(.0018,.0036,len(p)),A,M['moss'],R.random(len(p)))
    # soil crumbs near the pot, grit elsewhere
    V,F=ico(1,1); n=240; q=np.stack([R.normal(.07,.055,n),R.normal(-.065,.040,n),np.full(n,.0004)],1); q[150:]=np.stack([R.uniform(-.45,.4,n-150),R.uniform(-.15,.1,n-150),np.full(n-150,.0003)],1); sc=R.lognormal(-7.35,.45,n)
    scatter(V*[1,.8,.7],F,q,randrot(n,(0,0,1),1.0),sc,A,M['twig'],R.random(n))
    # stacked, chipped pots on the right
    A.add(lathe(potprof(.036,.062),64),M['oldpot'],(.285,.035,.001)); A.add(lathe(potprof(.036,.062),64),M['oldpot'],(.287,.033,.017),rot('X',.05)); A.add(lathe(potprof(.027,.047),64),M['oldpot'],(.345,-.035,.0285),rot('Z',.8)@rot('X',1.62))
    A.obj('Sill dressing',C['Set'],40)
    B=Acc(); o=[(1e-5,.0015),(.012,.003),(.0215,.0),(.0235,.003),(.0235,.066),(.0215,.077),(.0100,.092),(.0092,.112),(.0112,.1125),(.0112,.118),(.0094,.119)]; i=[(.0072,.119),(.0072,.092),(.0195,.076),(.0213,.066),(.0213,.006),(1e-5,.007)]
    B.add(lathe(rprof(o+i,.0035,6),72),M['bottle']); b=B.obj('Old green bottle',C['Glass'],0); b.location=(-.285,.030,.0008); b.rotation_euler=(0,0,.4)

def outside(C):
    A=Acc()
    for nm,img,rad,h,rep,col,near in(('Trees near','trees_near',26,7.2,2.2,(.055,.050,.040),.20),('Trees mid','trees_mid',42,10.5,2.6,(.13,.105,.080),.42),('Trees far','trees_far',70,15,3.0,(.30,.225,.155),.80)):
        m=treemat(nm,img,rep,col,near); a=np.linspace(np.radians(-110),np.radians(110),64); c=np.stack([np.sin(a)*rad,np.cos(a)*rad+4],1); V=np.concatenate([np.c_[c,np.full(64,ZF-.3)],np.c_[c,np.full(64,ZF-.3+h)]]); i=np.arange(63); F=np.stack([i,i+1,i+65,i+64],1); t=(a-a[0])/(a[-1]-a[0]); uv=np.concatenate([np.c_[t,np.zeros(64)],np.c_[t,np.ones(64)*.998]])
        B=Acc(); B.add((V,F),m,uv=uv); o=B.obj(nm,C['Backdrop'],0)
        for k in('visible_shadow','visible_diffuse'): setattr(o,k,False)
    A.add(boxm((160,160,.05),(0,40,ZF-.08)),M['ground']); A.obj('Meadow',C['Env'],0)

def build(C,sc):
    world(sc); nave(C); vegetation(C); benches(C); window(C); sill(C); dressing(C); outside(C)
