"""Pot, soil and the one living plant. q=1 thirsty/drooping ... q=0 perked up."""
from lib import *
from mats import M
import env
SOIL=.0455; POTR=.0425
LEAVES=[(.30,-32,.026,.054,0),(.42,88,.030,.058,0),(.50,-86,.020,.048,0),(.62,12,.030,.062,0),(.72,158,.022,.050,0),(.82,-118,.022,.046,0),(.90,62,.020,.042,0),(.955,-165,.013,.031,1),(1.0,-20,.008,.022,1)]
LEN=.128
def stem(q,n=40):
    s=np.linspace(0,1,n); th=np.radians(6+(20+50*q)*s**1.7); az=np.radians(20+25*s); d=np.stack([np.sin(th)*np.cos(az),np.sin(th)*np.sin(az),np.cos(th)],1); P=np.concatenate([[[0,0,0]],np.cumsum((d[1:]+d[:-1])/2,0)])*LEN/(n-1); return P+[.006,-.003,SOIL-.002],d
def leafgeo(L,pet,q,seed,beads=0):
    r=np.random.default_rng(seed); e0=np.radians(48-46*q+r.normal(0,4)); t=np.linspace(0,1,12); el=e0-np.radians(18+42*q)*t; d=np.stack([np.zeros(12),np.cos(el),np.sin(el)],1); P=np.concatenate([[[0,0,0]],np.cumsum((d[1:]+d[:-1])/2,0)])*pet/11
    pv,pf=tube(P,np.linspace(.00125,.0008,12)*(.6+L/.09),8); V,F,uv=env.leafmesh(L,L*.74,18,13,fold=.30-.08*q,bend=.95+.95*q,wave=.028,seed=seed); a=el[-1]-np.radians(34-14*q); R=rot('X',a)@rot('Y',r.normal(0,.16)); W=V@R.T+P[-1]
    G=[]
    if beads:
        g=W.reshape(18,13,3); nn=np.cross(np.gradient(g,axis=1),np.gradient(g,axis=0)); nn=nrm(nn); bv,bf=ico(1,2)
        for _ in range(beads):
            i,j=r.integers(3,16),r.integers(1,12); s=r.uniform(.0006,.0017)*r.choice([1,.7,1.25]); B=basis(nn[i,j]); G.append((((bv*[1,1,.62])*s)@B.T+g[i,j]+nn[i,j]*s*.35,bf))
    return pv,pf,W,F,uv,G
def build(col,pos):
    O={}; rr=np.random.default_rng(5); A=Acc(); pr=[(1e-5,0),(.0300,0),(.0312,.0008),(.0408,.0375),(.0455,.0380),(.0478,.0505),(.0470,.0522),(.0436,.0522),(.0425,.0495),(.0405,.0380),(.0300,.0050),(1e-5,.0050)]; V,F=lathe(rprof(pr,.0013,5),120); a=np.arctan2(V[:,1],V[:,0]); z=V[:,2]
    wob=1+.006*np.sin(3*a+1)+.004*np.sin(5*a); V[:,0]*=wob; V[:,1]*=wob
    for c,wd,dp in((-1.75,.07,.0028),(-.5,.05,.0020),(2.2,.16,.004)): V[:,2]-=np.maximum(0,z-(.0522-dp*np.exp(-((a-c)/wd)**4)))                 # chips knocked out of the rim
    A.add((V,F),M['terracotta']); V,F=lathe(rprof([(1e-5,.0),(.047,0),(.0545,.0085),(.0560,.0085),(.0555,.0100),(.0535,.0100),(.0465,.0026),(1e-5,.0026)],.0010,4),96); A.add((V,F),M['terracotta']); A.V[0]=A.V[0]+[0,0,.0024]; O['pot']=A.obj('Terracotta pot',col,60,True)
    g=np.linspace(-1,1,150); X,Y=np.meshgrid(g,g,indexing='ij'); rad=np.hypot(X,Y); 
    def ns(f,k): 
        q=rr.standard_normal((150,150)); s=np.fft.rfft2(q); fy=np.fft.fftfreq(150)[:,None]*150; fx=np.fft.rfftfreq(150)[None]*150; w=np.hypot(fx,fy); s*=np.exp(-((w-f)/k)**2); o=np.fft.irfft2(s,s=(150,150)); return o/o.std()
    Z=SOIL+.0016*(1-rad**2)+.0009*ns(6,5)+.0006*ns(18,8)+.0004*ns(40,15)-.0016*np.exp(-((X*.0415+.0135)**2+(Y*.0415-.0095)**2)/.010**2); K=np.clip(1/np.maximum(np.maximum(np.abs(X),np.abs(Y)),1e-6)*0+1,0,1); sq=np.maximum(np.abs(X),np.abs(Y))/np.maximum(rad,1e-6); XX,YY=X*sq*.0418,Y*sq*.0418
    A=Acc(); A.add((np.stack([XX,YY,Z],-1).reshape(-1,3),grid_faces(150,150)),M['soil']); iv,iF=ico(1,1); n=420; t=rr.uniform(0,2*np.pi,n); q=np.sqrt(rr.random(n))*.040; P=np.stack([q*np.cos(t),q*np.sin(t),np.full(n,SOIL+.0010)],1); env.scatter(iv*[1,.8,.75],iF,P,env.randrot(n,(0,0,1),1.2),rr.lognormal(-6.75,.45,n),A,M['soil'],rr.random(n)); O['soil']=A.obj('Potting soil',col,0)
    A=Acc(); r=np.linspace(.0024,.0010,40); r=r*(1+.25*sum(np.exp(-((np.linspace(0,1,40)-l[0])/.018)**2) for l in LEAVES)); V1,F=tube(stem(0)[0],r,12); V2,_=tube(stem(1)[0],r,12); A.add((V1,F),M['stem']); s=A.obj('Plant stem',col,0); s.shape_key_add(name='Basis'); k=s.shape_key_add(name='droop'); k.slider_min,k.slider_max=-1,2; k.data.foreach_set('co',V2.astype(np.float32).ravel()); O['stem']=s
    for i,(sv,az,pet,L,yng) in enumerate(LEAVES):
        bd=[7,9,11,10,8,9,5,0,0][i]; g0=leafgeo(L,pet,0,100+i,bd); g1=leafgeo(L,pet,1,100+i,bd); A=Acc(); A.add((g0[0],g0[1]),M['stem']); A.add((g0[2],g0[3]),M['leafyoung' if yng else 'leaf'],uv=g0[4],rnd=rr.random())
        for b in g0[5]: A.add(b,M['dew'])
        o=A.obj(f'Plant leaf {i+1}',col,0); o.shape_key_add(name='Basis'); k=o.shape_key_add(name='droop'); k.slider_min,k.slider_max=-1,2; k.data.foreach_set('co',np.concatenate([g1[0],g1[2]]+[b[0] for b in g1[5]]).astype(np.float32).ravel()); O[f'leaf{i}']=o
    for k in O: O[k].location=pos
    return O
def leafframe(i,q):
    """attachment point + rotation of leaf i for droop q (stem keys blend linearly, so blend here too)"""
    P0,d0=stem(0);P1,d1=stem(1); s=LEAVES[i][0]*39; j=min(int(s),38); f=s-j; L=lambda A: A[j]*(1-f)+A[j+1]*f; p=L(P0)*(1-q)+L(P1)*q; d=nrm(L(d0)*(1-q)+L(d1)*q); a=np.radians(LEAVES[i][1]); y=V3(np.cos(a),np.sin(a),0); z=nrm(V3(0,0,1)*.55+d*.45+V3(.05,-.62,0)*(1-.55*np.clip(q,0,1))); y=nrm(y-z*np.dot(y,z)); return p,np.stack([np.cross(y,z),y,z],1)
