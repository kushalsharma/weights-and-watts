"""Hand-timed poses -> damped springs for follow-through -> analytic IK -> baked keys (one per frame)."""
from lib import *
from mats import M
import robot as RB, plant as PL
MISS=[]
NF=240; FR=np.arange(0,NF+2); DT=1/24.
ROOT=V3(-.088,.036,.0009); YAW=np.radians(-35); RW=rot('Z',YAW); PLANTF=.178
W=lambda p: ROOT+RW@np.asarray(p,float)
def pchip(k,x=FR):
    X,Y=np.array(k,float).T; h=np.diff(X); d=np.diff(Y)/h; m=np.zeros(len(X)); a,b=d[:-1],d[1:]; w1,w2=2*h[1:]+h[:-1],h[1:]+2*h[:-1]; ok=a*b>0; m[1:-1][ok]=((w1+w2)[ok])/((w1/np.where(a==0,1,a)+w2/np.where(b==0,1,b))[ok])
    x=np.clip(x,X[0],X[-1]); i=np.clip(np.searchsorted(X,x,'right')-1,0,len(X)-2); t=(x-X[i])/h[i]; return (1+2*t)*(1-t)**2*Y[i]+t*(1-t)**2*h[i]*m[i]+t*t*(3-2*t)*Y[i+1]+t*t*(t-1)*h[i]*m[i+1]
def spring(x,hz,z,force=None,sub=12):
    w=2*np.pi*hz; dt=DT/sub; y=x[0]; v=0.0; out=[y]; force=np.zeros(len(x)) if force is None else force
    for i in range(1,len(x)):
        for j in range(sub): f=(j+1)/sub; tx=x[i-1]*(1-f)+x[i]*f; v+=dt*(w*w*(tx-y)-2*z*w*v+force[i-1]*(1-f)+force[i]*f); y+=dt*v
        out.append(y)
    return np.array(out)
def acc(x): return np.gradient(np.gradient(x,DT),DT)
def impulses(ev,scale=1.0):
    f=np.zeros(len(FR)); 
    for t,a in ev: f[int(t)]+=a*scale
    return f
def noise(seed,hz,amp):
    r=np.random.default_rng(seed); n=len(FR); x=sum(np.sin(2*np.pi*(hz*r.uniform(.6,1.4))*FR*DT+r.uniform(0,6.28))*r.uniform(.4,1) for _ in range(5))/2.2; return x*amp
D2=np.radians
LAND=[(74,1.0),(88,1.15),(98,.6)]                              # footfalls

def curves():
    c={}
    load=pchip([(1,0),(47,0),(58,1),(120,1),(176,.45),(240,.35)])          # how heavy the can feels (drains while pouring)
    strain=pchip([(1,0),(48,0),(56,1),(70,.55),(102,.5),(114,1),(165,.75),(182,.2),(240,.08)])
    c['pf']=spring(pchip([(1,-.045),(30,-.045),(42,-.049),(49,-.052),(57,-.057),(63,-.052),(74,-.030),(80,-.026),(90,-.003),(98,-.001),(104,.002),(113,-.004),(170,-.003),(190,-.001),(240,.0)]),3.4,.62)
    c['ps']=spring(pchip([(1,.0015),(28,-.0015),(44,0),(58,.001),(64,.0098),(74,.0085),(79,-.0088),(88,-.0075),(91,.0065),(98,.004),(106,0),(170,-.001),(206,.0012),(240,-.0015)]),2.8,.60)
    c['pz']=spring(pchip([(1,.0585),(27,.0585),(32,.0592),(43,.0432),(48,.0422),(57,.0565),(62,.0535),(69,.0568),(75,.0535),(82,.0570),(89,.0532),(95,.0562),(100,.0550),(105,.0522),(113,.0596),(140,.0588),(170,.0592),(184,.0598),(196,.0560),(206,.0562),(216,.0586),(240,.0588)]),3.6,.42,impulses(LAND,-3.4))+noise(1,7.5,.00022)*strain
    c['lean']=spring(D2(pchip([(1,3),(26,2),(31,0),(43,25),(49,28),(56,-4),(61,-12),(68,-7),(80,-7),(98,-5),(104,3),(113,-8),(140,-6.5),(172,-3.5),(186,-5),(199,5),(209,2),(240,2.5)])),2.7,.40)+D2(noise(2,6.5,.30))*strain
    c['roll']=-D2(6.0)*c['ps']/.0098; c['twist']=spring(D2(pchip([(1,0),(40,0),(62,0),(74,5),(88,-5),(98,0),(112,4),(172,3),(200,0),(240,0)])),2.4,.55)
    # feet: (start,end,from,to)
    def foot(steps,x0):
        f=np.full(len(FR),x0); z=np.zeros(len(FR)); p=np.zeros(len(FR)); 
        for a,b,u,v in steps: t=np.clip((FR-a)/(b-a),0,1); on=(FR>a)&(FR<b); f=np.where(FR>=a,u+(v-u)*t*t*(3-2*t),f); z+=on*.0095*np.sin(np.pi*t**.75)**1.2; p+=on*D2(13)*np.sin(2*np.pi*t)*(1-.35*t)
        return f,z,p
    c['fR']=foot([(64,74,-.045,-.012),(91,98,-.012,-.006)],-.045); c['fL']=foot([(77,88,-.045,.004)],-.044)
    # the can: rests, sticks, heaves clear, swings
    cz=pchip([(1,.0760),(49,.0760),(52,.0785),(60,.0985),(64,.0945),(72,.0955),(76,.0925),(84,.0960),(90,.0922),(98,.0945),(105,.0905),(115,.1330),(121,.1312),(168,.1322),(183,.1345),(192,.1220),(206,.0885),(240,.0905)]); lift=ss(49,56,FR)
    c['cz']=np.maximum(.0760,cz*(1-lift)+spring(cz,3.0,.36,impulses(LAND,-2.8))*lift)+noise(3,8.0,.00030)*strain*lift; root=pchip([(1,-.045),(49,-.045),(63,-.050),(74,-.030),(80,-.026),(90,-.003),(98,-.001),(240,-.001)])
    rel=pchip([(1,.074),(49,.074),(56,.0685),(62,.068),(98,.069),(105,.066),(115,.0785),(174,.0785),(183,.0640),(191,.0660),(206,.0650),(240,.0650)]); c['cf']=np.where(FR<=49,.029,spring(np.where(FR<=49,.029,root+rel),2.6,.42)); c['cs']=spring(c['ps']*.55*lift,2.0,.35)
    tilt=D2(pchip([(1,0),(107,0),(111,-4),(123,30),(130,31.5),(150,33),(170,37),(174,37),(184,-5),(191,1),(240,0)])); sway=spring(np.zeros(len(FR)),2.1,.20,np.clip(acc(c['cf']),-4,4)*6.5*lift+impulses([(52,-26),(74,20),(88,-22),(98,12),(206,20)]))
    c['cp']=tilt+sway*(1-.75*ss(108,118,FR)*(1-ss(180,188,FR)))+D2(noise(4,8.5,.35))*strain*lift; c['tilt']=c['cp']
    # head: leads the body, counter-rotates, settles late
    c['hp']=spring(D2(pchip([(1,-1),(24,-3),(28,-1),(36,25),(47,27),(58,8),(64,7),(74,6),(98,9),(106,14),(114,5),(124,14),(165,15),(180,10),(190,-7),(203,-9),(240,-6)])),2.6,.46)
    c['hy']=spring(D2(pchip([(1,-3),(12,-8),(26,-6),(36,-4),(58,-11),(74,-7),(88,-14),(100,-8),(116,-10),(168,-9),(184,-5),(196,-7),(212,-14),(240,-13)])),2.4,.52)
    c['hr']=spring(D2(pchip([(1,0),(9,0),(17,-10),(27,-9),(35,0),(58,4),(74,-4),(88,4),(100,0),(120,-3),(165,-5),(186,-2),(196,-3),(208,-15),(240,-13)])),2.3,.44)+c['roll']*.35
    c['gz']=pchip([(1,.0010),(22,.0014),(28,.0012),(32,-.0030),(47,-.0032),(55,.0008),(66,.0004),(104,-.0012),(118,-.0026),(168,-.0024),(182,.0012),(196,.0022),(240,.0018)]); c['gy']=pchip([(1,.0010),(20,.0014),(30,.0002),(56,.0),(66,.0014),(120,.0012),(180,.0016),(240,.0010)])
    bl=np.zeros(len(FR)); 
    for t in(13,31,101,152,190): bl=np.maximum(bl,np.interp(FR,[t-2,t,t+1,t+4],[0,1,1,0]))
    c['blink']=bl; c['strain']=.85*pchip([(1,0),(49,0),(53,1),(60,1),(68,0),(106,0),(112,.75),(120,.30),(150,.25),(172,.10),(180,0),(240,0)]); c['happy']=pchip([(1,0),(204,0),(210,1),(240,1)])
    # plant: slow recovery + drops knocking it about
    c['q']=spring(pchip([(1,1.0),(132,1.0),(160,.80),(196,.30),(214,.13),(240,.09)]),1.5,.38)+noise(6,.55,.030); c['wet']=pchip([(1,0),(121,0),(140,.55),(176,1),(240,1)])
    ax=c['pf']+.10*np.sin(c['lean'])+.05*np.sin(c['hp']); ay=c['ps']-.05*np.sin(c['hr']); c['ax']=spring(np.zeros(len(FR)),4.2,.10,-np.clip(acc(ax),-6,6)*22); c['ay']=spring(np.zeros(len(FR)),4.2,.10,np.clip(acc(ay),-6,6)*22)
    return c

def ik(S,T,a,b,pole):
    d=T-S; L=np.linalg.norm(d); miss=max(0,L-(a+b)*.998); L=min(L,(a+b)*.998); u=nrm(d); p=nrm(pole-u*np.dot(pole,u)); x=(a*a-b*b+L*L)/(2*L); h=np.sqrt(max(0,a*a-x*x)); E=S+u*x+p*h; return E,S+u*L,nrm(np.cross(u,p)),miss
class Key:
    def __init__(s): s.q={}
    def __call__(s,o,f,p,R):
        q=Matrix(np.asarray(R).tolist()).to_quaternion(); l=s.q.get(o.name)
        if l is not None and l.dot(q)<0: q.negate()
        s.q[o.name]=q; o.rotation_mode='QUATERNION'; o.location=p; o.rotation_quaternion=q; o.keyframe_insert('location',frame=f); o.keyframe_insert('rotation_quaternion',frame=f)
def sk(o,name,f,v): k=o.data.shape_keys.key_blocks[name]; k.value=v; k.keyframe_insert('value',frame=f)

def bake(O,canO,P,c,frames=None):
    D=RB.DIM; key=Key(); miss=0; rr=np.random.default_rng(12); pp=W((PLANTF,0,0)); pp[2]=.0009; hits={i:[] for i in range(9)}
    for t in np.arange(120,177,3.1): hits[int(rr.choice([4,4,2,0,3,5,1]))].append((t,rr.uniform(4,11)))
    wob=[spring(np.zeros(len(FR)),2.6+.25*i,.13,impulses(hits[i]))+noise(20+i,.7+.08*i,.022) for i in range(9)]; stemq=c['q']+.25*spring(np.zeros(len(FR)),2.0,.15,impulses([(t,2.2) for t in range(121,176,7)]))
    canM=[]
    for n,f in enumerate(FR):
        Rb=rot('Z',c['twist'][n])@rot('Y',c['lean'][n])@rot('X',c['roll'][n]); pb=V3(c['pf'][n],c['ps'][n],c['pz'][n]); Rh=rot('Z',c['hy'][n])@rot('Y',c['hp'][n])@rot('X',c['hr'][n]); ph=pb+Rb@V3(0,0,D['neck']); Rc=rot('Y',c['cp'][n]); pc=V3(c['cf'][n],c['cs'][n],c['cz'][n]); canM.append((W(pc),RW@Rc))
        w=lambda o,p,R: key(o,f,W(p),RW@R)
        w(O['body'],pb,Rb); w(O['num'],pb,Rb); w(O['head'],ph,Rh); w(canO,pc,Rc); w(O['ant'],ph+Rh@V3(*D['ant']),Rh@rot('X',-.16+np.clip(c['ay'][n],-.5,.5))@rot('Y',np.clip(c['ax'][n],-.5,.5)))
        ex,ey,ez=D['eye']
        for s,k in((1,'eyeL'),(-1,'eyeR')):
            w(O[k],ph+Rh@V3(ex,s*ey+c['gy'][n],ez+c['gz'][n]),Rh); h=c['happy'][n]; b=c['blink'][n]; b=max(b,np.interp(f,[202,205,207,210],[0,1,1,0])); sk(O[k],'happy',f,h*(1-b)); sk(O[k],'blink',f,b*(1-0*h)); sk(O[k],'strain',f,c['strain'][n]*(1-b)*(1-h))
        for s,k in((1,'L'),(-1,'R')):
            S=pb+Rb@V3(0,s*D['shy'],D['shz'])
            if s>0: g=pc+Rc@V3(-.001,0,-.0003); ga=Rc@V3(1,0,0); ap=nrm(V3(.15,-.80,-.62))
            else: g=pc+Rc@V3(-.0372,0,-.0200); ga=nrm(Rc@V3(.0055,0,.0160)); ap=nrm(nrm(g-S)*.6+V3(.35,.75,.05))
            ap=nrm(ap-ga*np.dot(ap,ga)); wr=g-ap*D['grip']; E,T,hn,ms=ik(S,wr,D['upper'],D['fore'],V3(-.25,s*1.0,-.75)); MISS.append((ms,f,'arm'+k)); miss=max(miss,ms); u=nrm(E-S); v=nrm(T-E); w(O['up'+k],S,np.stack([np.cross(hn,u),hn,u],1)); w(O['fo'+k],E,np.stack([np.cross(hn,v),hn,v],1)); w(O['ha'+k],T,np.stack([ga,np.cross(ap,ga),ap],1))
            ff,fz,fp=c['f'+k]; H=pb+Rb@V3(0,s*D['hipy'],0); A=V3(ff[n],s*.0205,D['ankle']+fz[n]); Rf=rot('Z',s*D2(7))@rot('Y',fp[n]); E,T,hn,ms=ik(H,A,D['thigh'],D['shin'],V3(1,s*.25,0)); MISS.append((ms,f,'leg'+k)); miss=max(miss,ms); u=nrm(E-H); v=nrm(T-E); w(O['th'+k],H,np.stack([np.cross(hn,u),hn,u],1)); w(O['sh'+k],E,np.stack([np.cross(hn,v),hn,v],1)); w(O['ft'+k],A,Rf)
        q=stemq[n]; sk(P['stem'],'droop',f,q)
        for i in range(9): p,R=PL.leafframe(i,q); key(P[f'leaf{i}'],f,pp+p,R); sk(P[f'leaf{i}'],'droop',f,np.clip(c['q'][n]+wob[i][n],-.6,1.6))
    nd=M['soil'].node_tree.nodes['SOIL_WET'].outputs[0]
    for f,v in zip(FR[::4],c['wet'][::4]): nd.default_value=v; nd.keyframe_insert('default_value',frame=f)
    print('IK overreach mm:',{k:[(round(a*1000,1),int(f)) for a,f,q in sorted(MISS,reverse=True) if q==k][:3] for k in('armL','armR','legL','legR')}); return canM,pp

def camera(cam,c):
    from setup import look
    t=np.clip((FR-1)/(NF-1),0,1); s=.62*t+.38*(t*t*(3-2*t)); a,b=V3(.180,-.965,.198),V3(.110,-.69,.170); ta,tb=V3(.014,0,.168),V3(-.004,0,.140); k=Key()
    fo=pchip([(1,0),(118,0),(142,1),(188,1),(206,0),(240,0)])
    for n,f in enumerate(FR):
        j=V3(noise(31,.23,.0011)[n],0,noise(32,.19,.0009)[n]); p=a+(b-a)*s[n]+j; T=ta+(tb-ta)*s[n]+j*.4; look(cam,p,T); q=np.array(cam.rotation_quaternion.to_matrix()); k(cam,f,p,q)
        head=W((c['pf'][n]+.030,0,c['pz'][n]+.12)); lf=W((PLANTF-.02,-.015,.10)); F=head*(1-fo[n]*.75)+lf*(fo[n]*.75); cam.data.dof.focus_distance=float(np.dot(F-p,nrm(T-p))); cam.data.dof.keyframe_insert('focus_distance',frame=f)

def water(col,canM,pp,c):
    """Ballistic streams from each hole in the rose: thin threads that neck, bead and break into drops; one mesh per frame."""
    CAN=RB.CAN; g=V3(0,0,-5.2); SUB=8; r=np.random.default_rng(3); tf=np.arange(0,(NF+1)*SUB)/SUB; Ps=np.array([m[0] for m in canM]); Rs=np.array([m[1] for m in canM])
    def pose(t): i=int(min(t,NF)); f=t-i; return Ps[i]*(1-f)+Ps[min(i+1,NF+1)]*f,Rs[i]*(1-f)+Rs[min(i+1,NF+1)]*f
    tilt=np.interp(tf,FR,c['tilt']); flow=ss(np.radians(20),np.radians(29),tilt)*ss(112,120,tf)*(1-ss(172.5,177.5,tf)); soil=pp[2]+PL.SOIL+.0008; objs=[]; EM=[]
    for hi,h in enumerate(CAN['holes']):
        d0=nrm(CAN['exitd']*1.0+nrm(h+1e-9)*.10*(np.linalg.norm(h)/.008)); v0=r.uniform(.225,.265); ph=r.uniform(0,6.28); on=r.uniform(-.8,.8); EM.append((h,d0,v0,ph,on))
    for f in range(114,186):
        A=Acc(); cnt=0
        for h,d0,v0,ph,on in EM:
            ages=np.linspace(0,.20,64); P=[];Rr=[]
            for ag in ages:
                te=f-ag*24; 
                if te<112: break
                fl=np.interp(te-on,tf,flow); p,R=pose(te); o=p+R@(CAN['tip']+h); v=R@d0*v0*(.55+.45*fl); q=o+v*ag+.5*g*ag*ag; s=q-pp; x=te*DT
                neck=.5+.5*np.sin(2*np.pi*x*47+ph)*np.sin(2*np.pi*x*31+ph*2); br=ss(.045,.105,ag); rad=.00066*(1-.30*ss(0,.12,ag))*(1-br*ss(.62,.38,neck))*(1+.55*br*ss(.6,.9,neck))*(fl>.04)*(.55+.45*fl)
                if s[2]+pp[2]<soil: break
                P.append(q); Rr.append(rad)
            if len(P)<3: continue
            P=np.array(P); Rr=np.array(Rr); ok=Rr>.00012; i=0
            while i<len(P):
                if not ok[i]: i+=1; continue
                j=i
                while j+1<len(P) and ok[j+1]: j+=1
                if j-i>=2: rr_=Rr[i:j+1].copy(); rr_[-1]*=.35; rr_[0]*=.6 if i>0 else 1; A.add(tube(P[i:j+1],rr_,9),M['water']); cnt+=1
                i=j+1
        # splash crown droplets off the soil
        for te in range(max(119,f-6),min(f,177)):
            q=np.random.default_rng(1000+te)
            for _ in range(4):
                ag=(f-te-q.uniform(0,1))*DT
                if ag<=0: continue
                h,d0,v0,ph,on=EM[q.integers(len(EM))]; p,R=pose(te-2.5); o=p+R@(CAN['tip']+h); v=R@d0*v0; b=v[2]; T=(b+np.sqrt(b*b+2*5.2*(o[2]-soil)))/5.2; a=q.uniform(0,6.28); sp=q.uniform(.03,.14); L=V3(o[0]+v[0]*T,o[1]+v[1]*T,soil+.001); x=L+V3(np.cos(a)*sp,np.sin(a)*sp,q.uniform(.12,.34))*ag+.5*g*ag*ag
                if x[2]>soil: A.add(ico(q.uniform(.00035,.0009),1),M['water'],x); cnt+=1
        if cnt: objs.append((f,A.obj(f'Water {f:03d}',col,0)))
    # last drips: swell on the rim of the rose, let go, fall
    for t0 in(181,190,203):
        for f in range(t0-7,t0+7):
            p,R=pose(min(f,t0)); o=p+R@(CAN['tip']+CAN['T']@V3(-.0098,0,.0012)); a=(f-t0)*DT
            if a<0: rad=.0013*ss(-8,0,f-t0); q=o-V3(0,0,rad*.7)
            else:
                rad=.0013; q=o-V3(0,0,.0009)+.5*g*a*a; lim=soil if np.hypot(*(q-pp)[:2])<.04 else .001
                if q[2]<lim: continue
            A=Acc(); V,F=ico(rad,2); st=min(1.5,1+max(a,0)*4); A.add((V*[1/st**.5,1/st**.5,st],F),M['water'],q); objs.append((f,A.obj(f'Drip {t0}-{f:03d}',col,0)))
    for f,o in objs:
        for fr,h in((0,True),(f,False),(f+1,True)): o.hide_render=h; o.hide_viewport=h; o.keyframe_insert('hide_render',frame=fr); o.keyframe_insert('hide_viewport',frame=fr)
    print('water meshes',len(objs))
