import bpy, math, random
from mathutils import Vector, Matrix, Euler, Quaternion
from kit import *
TEAL='#12b5a8'; ORANGE='#ff7a1a'; CREAM='#fff1d6'; DARK='#2b2f3a'; RED='#e5383b'; NAVY='#1d2350'
def R(d): return math.radians(d)

def arc_pts(cx,cz,r,a0,a1,n=10,rz=None):
    rz=rz or r
    return [(cx+r*math.cos(R(a0+(a1-a0)*i/n)),cz+rz*math.sin(R(a0+(a1-a0)*i/n))) for i in range(n+1)]

class Face:
    """LED face: swaps eye / mouth shapes on a dark screen."""
    def __init__(s,parent,y,ex=.25,ez=.04,scale=1.0,col='#7ff6ff',full=True):
        g=glow(col,3.2); hot=glow('#ff5d8f',3.5); s.eyes={}; s.mouths={}; s.p=empty('face',(0,0,0),parent); s.scale=scale
        s.grp=[empty('eyeL',(-ex*scale,y,ez*scale),s.p),empty('eyeR',(ex*scale,y,ez*scale),s.p)]
        s.ex=ex*scale; s.ez=ez*scale; s.y=y
        k=scale
        def mk(nm,fn,mat=g):
            s.eyes[nm]=[fn(i,s.grp[i],mat) for i in (0,1)]
        st=lambda polys,w: (lambda i,p,m: obj('e',stroke_data([[(x*k*(1 if i else -1),z*k) for x,z in q] for q in polys],w*k,.03*k),m,parent=p))
        mk('normal',lambda i,p,m: box('e',(.2*k,.03*k,.29*k),(0,0,0),m,p,b=.014*k))
        mk('wide',lambda i,p,m: obj('e',merge([(stroke_data([arc_pts(0,0,.15*k,0,360,20)],.06*k,.03*k),(0,0,0)),(box_data(.09*k,.03*k,.09*k,.01*k),(0,-.01*k,0))]),m,parent=p))
        mk('happy',st([arc_pts(0,-.07,.13,10,170,10,.15)],.08))
        if full:
            mk('flat',lambda i,p,m: box('e',(.27*k,.03*k,.075*k),(0,0,0),m,p,b=.014*k))
            mk('angry',st([[(-.11,-.06),(.12,.08)],[(-.05,-.10),(.05,-.10)]],.09))
            mk('sad',st([[(-.12,.07),(.12,-.05)],[(-.03,-.1),(.05,-.12)]],.085))
            mk('x',st([[(-.1,-.1),(.1,.1)],[(-.1,.1),(.1,-.1)]],.07))
            sp=[(.018*t*math.cos(t*.9),.018*t*math.sin(t*.9)) for t in range(1,10)]
            mk('dizzy',st([sp],.045))
            hp=[(.0,-.16),(-.15,0),(-.15,.09),(-.08,.13),(0,.06),(.08,.13),(.15,.09),(.15,0),(0,-.16)]
            mk('heart',lambda i,p,m: obj('e',merge([(stroke_data([[(x*k*q,z*k*q) for x,z in hp]],.07*k,.03*k),(0,0,0)) for q in (1,.7,.4,.1)]),m,parent=p),hot)
        s.mp=empty('mouth',(0,y,-.17*k),s.p)
        def mm(nm,polys,w): s.mouths[nm]=obj('m',stroke_data([[(x*k,z*k) for x,z in q] for q in polys],w*k,.03*k),g,parent=s.mp)
        mm('smile',[arc_pts(0,.06,.11,200,340,8)],.05)
        if full:
            mm('flat',[[(-.09,0),(.09,0)]],.045)
            mm('o',[arc_pts(0,0,.055,0,360,14)],.045)
            mm('wavy',[[(-.2+.02*i,.028*math.sin(i*1.1)) for i in range(21)]],.042)
            mm('grin',[[(x*q,z*q) for x,z in arc_pts(0,.05,.13,180,360,10)+[(-.13,.05)]] for q in (1,.6,.2)],.05)
            mm('frown',[arc_pts(0,-.09,.11,25,155,8)],.05)
        s.all=[o for v in s.eyes.values() for o in v]+list(s.mouths.values())+s.grp+[s.mp]
    def set(s,eye='normal',mouth='smile',lx=0,lz=0,open_=1.0,es=1.0):
        for n,v in s.eyes.items():
            for o in v: o.hide_render=(n!=eye)
        for n,o in s.mouths.items(): o.hide_render=(n!=mouth)
        for i,g in enumerate(s.grp):
            g.location=((-1,1)[i]*s.ex+lx*s.scale,s.y,s.ez+lz*s.scale); g.scale=(es,1,max(.08,open_)*es)

class Robot:
    def __init__(s):
        s.root=empty('robot'); s.tilt=empty('tilt',parent=s.root); s.sq=empty('sq',parent=s.tilt); q=s.sq
        T=plastic(TEAL,var=0,sss=.0); Oo=plastic(ORANGE); Cc=plastic(CREAM); D=plastic(DARK,rough=.5); M=plastic('#8d95a8',rough=.3,metal=.6)
        s.wheels=[]
        for sx in (-1,1):
            box('tread',(.34,1.22,.46),(sx*.5,0,.25),D,s.tilt,b=.2)
            for y in (-.36,0,.36):
                w=empty('wh',(sx*.68,y,.24),s.tilt); s.wheels.append(w)
                cyl('w',.17,.06,(0,0,0),Oo,w,'X',n=20); box('hub',(.07,.24,.07),(sx*.012,0,0),Cc,w,b=.015)
        box('chassis',(.72,.85,.3),(0,0,.42),D,s.tilt,b=.05)
        box('body',(1.2,.9,.82),(0,0,.98),T,q,b=.09); box('belt',(1.225,.925,.12),(0,0,.68),Oo,q,b=.03)
        box('chest',(.78,.08,.40),(0,-.44,1.06),Cc,q,b=.035)
        for i,c in enumerate((RED,'#ffc928','#4cc35a')): cyl('btn',.06,.07,(-.22+.22*i,-.49,1.14),plastic(c),q,'Y',n=16)
        for i in range(3): box('vent',(.5,.05,.035),(0,-.475,.92+.06*i-.02),D,q,b=.01)
        box('pack',(.7,.2,.5),(0,.5,1.0),Oo,q,b=.05)
        cyl('neck',.2,.2,(0,0,1.45),M,q,n=20)
        s.head=empty('head',(0,0,1.5),q); h=s.head; s.head.rotation_mode='XYZ'
        box('headbox',(1.42,1.0,.94),(0,0,.5),T,h,b=.11); box('bezel',(1.26,.1,.78),(0,-.48,.5),Cc,h,b=.045)
        scr=plastic('#0a0e1c',rough=.22,coat=0,bump=0,spec=.12); box('screen',(1.1,.08,.62),(0,-.515,.5),scr,h,b=.035)
        fe=empty('fe',(0,0,.5),h); s.face=Face(fe,-.565,scale=1.12)
        for sx in (-1,1): cyl('ear',.2,.14,(sx*.76,0,.52),Oo,h,'X',n=20); cyl('ear2',.1,.2,(sx*.76,0,.52),Cc,h,'X',n=16)
        s.cap=empty('cap',(0,0,.97),h); c=s.cap
        box('cap1',(1.16,.86,.24),(0,.03,.1),Oo,c,b=.06); box('cap2',(.9,.66,.16),(0,.05,.28),Oo,c,b=.05); box('visor',(1.0,.46,.09),(0,-.56,.05),plastic('#e35f08'),c,b=.03)
        box('badge',(.34,.05,.2),(0,-.405,.16),Cc,c,b=.02); box('badge2',(.13,.05,.11),(0,-.425,.16),cardboard(),c,b=.01)
        s.ant=empty('ant',(.76,0,.66),h); cyl('rod',.03,.62,(0,0,.31),M,s.ant,n=10,b=.005); s.bulb=box('bulb',(.17,.17,.17),(0,0,.68),glow_obj('bulbm','#ff4a4a',5),s.ant,b=.05)
        s.arm=[]
        for sx in (-1,1):
            cyl('shoulder',.17,.16,(sx*.66,-.02,1.14),Oo,q,'X',n=20)
            a=empty('arm',(sx*.74,-.02,1.14),q); a.rotation_mode='QUATERNION'
            sl=cyl('sleeve',.105,.36,(0,0,.18),T,a,n=16); rod=cyl('rod',.06,1.0,(0,0,.5),M,a,n=12,b=.005)
            hd=empty('hand',(0,0,0),q); hd.rotation_mode='QUATERNION'
            box('palm',(.12,.22,.26),(0,.0,0),Oo,hd,b=.035)
            box('f1',(.12,.24,.09),(0,-.16,.1),Cc,hd,b=.03); box('f2',(.12,.24,.09),(0,-.16,-.1),Cc,hd,b=.03)
            s.arm.append((a,sl,rod,hd,Vector((sx*.74,-.02,1.14)),sx))
        s.anim=[s.root,s.tilt,s.sq,s.head,s.cap,s.ant,s.bulb]+s.wheels+s.face.all+[o for a in s.arm for o in (a[0],a[2],a[3])]
        s.last=None; s.roll=0; s.av=[0,0]; s.ap=[0,0]; s.lh=None; s.lv=(0,0)
    REST=((-.86,-.12,.72),(.86,-.12,.72))
    CARRY=((-.68,-.86,1.0),(.68,-.86,1.0))
    PC=Vector((0,-1.02,1.0))      # carried parcel centre in body space
    def body(s): return s.M
    def set(s,p=(0,0,0),yaw=0,pitch=0,roll=0,sq=1.0,hy=0,hp=0,hr=0,hz=0,hL=None,hR=None,eye='normal',mouth='smile',lx=0,lz=0,open_=1,es=1.0,cap=0,capr=0,bulb=1.0,gL=0,gR=0):
        p=Vector(p); s.root.location=p; s.root.rotation_euler=(0,0,R(yaw)); s.tilt.rotation_euler=(R(pitch),R(roll),0)
        s.sq.scale=(1/math.sqrt(sq),1/math.sqrt(sq),sq); s.sq.location=(0,0,.4*(1-sq))
        s.M=Matrix.Translation(p)@Matrix.Rotation(R(yaw),4,'Z')@Euler((R(pitch),R(roll),0)).to_matrix().to_4x4()
        s.head.rotation_euler=(-R(hp),R(hr),R(hy)); s.head.location=(0,0,1.5+hz)
        s.cap.location=(0,0,.97+cap); s.cap.rotation_euler=(0,R(capr),0)
        s.face.set(eye,mouth,lx,lz,open_,es); s.bulb.color=(1,1,1,bulb)
        for i,(a,sl,rod,hd,sh,sx) in enumerate(s.arm):
            t=Vector((hL,hR)[i] or s.REST[i]); d=t-sh; l=max(d.length,.05)
            qn=Vector((0,0,1)).rotation_difference(d); a.rotation_quaternion=qn; rod.scale=(1,1,l); rod.location=(0,0,l/2)
            hd.location=t
            f=Vector((d.x*.15,d.y,d.z)); f=f if f.length>.01 else Vector((0,-1,0))
            hd.rotation_quaternion=Vector((0,-1,0)).rotation_difference(f if (hL,hR)[i] else Vector((0,-.6,-1))) if not (gL,gR)[i] else Quaternion()
        fw=Vector((math.sin(R(yaw)),-math.cos(R(yaw)),0))
        if s.last is not None:
            dp=(p-s.last[0]); s.roll+=dp.dot(fw)/.17
            vx=(dp.dot(Vector((math.cos(R(yaw)),math.sin(R(yaw)),0)))+(hy-s.last[1])*.012, dp.dot(fw), hz-s.last[2])
            ax=(vx[0]-s.lv[0],vx[1]-s.lv[1]); s.lv=vx
            for k in (0,1):
                s.av[k]=(s.av[k]-ax[k]*2.2-s.ap[k]*.35)*.84; s.ap[k]=max(-1,min(1,s.ap[k]+s.av[k]))
        s.last=(p.copy(),hy,hz)
        s.ant.rotation_euler=(s.ap[1]*1.1,s.ap[0]*1.1,0)
        for w in s.wheels: w.rotation_euler=(s.roll,0,0)
    def carry(s,off=(0,0,0),roll=180):
        """world matrix for a parcel held in front"""
        return s.M@Matrix.Translation(s.PC+Vector(off))@Matrix.Rotation(R(roll),4,'Y')

class Parcel:
    """Natural orientation: label reads 9, flaps on top. The film starts with it upside down."""
    S=(1.16,.98,1.0)
    def __init__(s):
        s.root=empty('parcel'); s.root.rotation_mode='QUATERNION'; r=s.root; cb=cardboard(); w,d,h=s.S; t=.05
        box('pb',(w,d,t),(0,0,-h/2+t/2),cb,r,b=.015)
        for sy in (-1,1): box('ps',(w,t,h-.01),(0,sy*(d/2-t/2),0),cb,r,b=.015)
        for sx in (-1,1): box('ps',(t,d-.06,h-.01),(sx*(w/2-t/2),0,0),cb,r,b=.015)
        s.flaps=[]
        for sy in (-1,1):
            f=empty('fl',(0,sy*d/2,h/2),r); box('flap',(w,d/2-.005,t),(0,-sy*d/4,0),cb,f,b=.015); box('ftape',(.2,d/2-.005,t+.012),(0,-sy*d/4,0),plastic('#ff4d6d',rough=.35),f,b=.01); s.flaps.append((f,sy))
        box('tape',(.2,.012,.12),(0,-d/2-.002,h/2-.06),plastic('#ff4d6d',rough=.35),r,b=.004)
        s.label=empty('label',(0,-d/2-.004,0),r); lb=s.label
        box('lab',(.96,.02,.74),(0,0,-.0),plastic('#fffdf5',rough=.5,coat=0,bump=0),lb,b=.008)
        ink=plastic('#20244f',rough=.5,coat=0,bump=0); text3d('num','9',.62,ink,(-.12,-.01,0),lb,stroke=.27,depth=.02)
        rd=plastic('#e5383b',rough=.5,coat=0,bump=0)
        for x in (.235,.385): obj('arr',stroke_data([[(x,-.16),(x,.16)],[(x-.055,.09),(x,.17),(x+.055,.09)]],.045,.02),rd,(0,-.008,0),lb)
        obj('bar',stroke_data([[(.19,-.25),(.43,-.25)]],.045,.02),rd,(0,-.008,0),lb)
        # damage that accumulates
        s.bite=empty('bite',(0,0,0),r); dk=plastic('#5d3517',rough=.9,coat=0)
        for i in range(4): box('hole',(.012,.11,.10),(w/2+.001,-.3+.2*i,.1+.05*(i%2)),dk,s.bite,b=.003)
        s.goo=empty('goo',(0,0,0),r); gm=plastic('#7dff4a',rough=.08,coat=1,bump=0); rr=random.Random(4)
        for (x,z,l) in ((-.5,-.5,.36),(-.33,-.5,.2),(.30,-.5,.30),(.5,-.5,.18)): box('g',(.15,.05,l),(x,-d/2-.02,z+l/2),gm,s.goo,b=.024)
        box('g',(w+.03,d+.04,.05),(0,0,-h/2-.005),gm,s.goo,b=.02)
        s.anim=[s.root,s.bite,s.goo]+[f[0] for f in s.flaps]
        s.set(Matrix())
    def set(s,M,scale=1.0,bite=False,goo=False,open_=0.0,hide=False):
        l,q,_=M.decompose(); s.root.location=l; s.root.rotation_quaternion=q; sc=scale if isinstance(scale,tuple) else (scale,)*3
        s.root.scale=tuple(max(.001,x) for x in sc) if not hide else (.001,)*3
        s.bite.scale=(1,)*3 if bite else (.001,)*3; s.goo.scale=(1,)*3 if goo else (.001,)*3
        for f,sy in s.flaps: f.rotation_euler=(-sy*R(open_),0,0)

class Bear:
    def __init__(s):
        B=plastic('#8a5230',rough=.45); L=plastic('#d9a877',rough=.45); K_=plastic('#1b1720',rough=.2); W_=plastic('#f6f3ff'); P=plastic('#4b63d8'); D=plastic('#6d3f22',rough=.45)
        s.root=empty('bear'); s.lean=empty('blean',(0,0,.5),s.root); q=s.lean
        for sx in (-1,1): box('foot',(.7,.95,.42),(sx*.48,-.1,.21),D,s.root,b=.1)
        for i in range(6): box('pj',(1.95,1.3,.31),(0,0,.05+.3*i),P if i%2 else W_,q,b=.05)
        for i in range(2): cyl('b',.09,.06,(0,-.67,.55+.6*i),plastic('#ffc928'),q,'Y',n=16)
        s.head=empty('bhead',(0,-.05,1.8),q); h=s.head
        box('bh',(1.75,1.3,1.3),(0,0,.62),B,h,b=.13); box('snout',(.86,.42,.56),(0,-.78,.36),L,h,b=.09); box('nose',(.36,.16,.22),(0,-1.0,.56),K_,h,b=.05)
        s.jaw=box('mouth',(.44,.08,.2),(0,-.985,.24),plastic('#5a1420',rough=.4),h,b=.03)
        for sx in (-1,1):
            box('bear_ear',(.46,.3,.46),(sx*.74,.05,1.32),B,h,b=.1); box('ear_in',(.24,.06,.24),(sx*.74,-.11,1.32),L,h,b=.025)
            box('eyew',(.36,.06,.34),(sx*.42,-.655,.8),W_,h,b=.025)
        s.pup=[box('pup',(.15,.05,.17),(0,0,0),K_,h,b=.02) for _ in (0,1)]
        s.lid=[box('lid',(.4,.1,.2),(0,0,0),D,h,b=.03) for _ in (0,1)]
        s.brow=[box('brow',(.54,.14,.14),(0,0,0),plastic('#3b2012',rough=.5),h,b=.04) for _ in (0,1)]
        cp=plastic('#5b3fc4',rough=.6); cw=plastic('#f6f3ff',rough=.7); c=empty('ncap',(0,.05,1.3),h); s.ncap=c
        box('n0',(1.3,1.1,.24),(0,0,.06),cw,c,b=.09); s.nc=[]
        par=c; z=.18
        for i,w in enumerate((1.08,.88,.68,.48)):
            e=empty('nc',(0,0,z),par); box('n',(w,w*.88,.32),(0,0,.14),cp if i%2==0 else plastic('#7a5ce0',rough=.6),e,b=.07); s.nc.append(e); par=e; z=.27
        box('pom',(.34,.34,.34),(0,0,.42),cw,par,b=.12)
        s.arms=[]
        for sx in (-1,1):
            a=empty('ba',(sx*1.05,-.1,1.45),q); box('ba1',(.42,.5,.95),(0,0,-.35),P,a,b=.1); box('paw',(.44,.52,.4),(0,-.02,-.95),B,a,b=.12); s.arms.append(a)
        s.anim=[s.root,s.lean,s.head,s.jaw]+s.pup+s.lid+s.brow+s.nc+s.arms; s.t=0; s.sw=0
    def set(s,p,yaw=0,lean=0,hy=0,hp=0,hr=0,jaw=.1,lid=.5,brow=0,lx=0,lz=0,aL=(0,0),aR=(0,0),sway=0):
        s.root.location=p; s.root.rotation_euler=(0,0,R(yaw)); s.lean.rotation_euler=(R(lean),0,0); s.head.rotation_euler=(R(-hp),R(hr),R(hy))
        s.jaw.scale=(1,1,max(.12,jaw))
        for i,sx in enumerate((-1,1)):
            s.pup[i].location=(sx*.42+lx,-.69,.78+lz); s.lid[i].location=(sx*.42,-.66,1.0-.17*lid); s.lid[i].scale=(1,1,.6+1.1*lid)
            s.brow[i].location=(sx*.42,-.68,1.13-.1*brow); s.brow[i].rotation_euler=(0,R(sx*-20*brow),0)
        for i,e in enumerate(s.nc): e.rotation_euler=(R(4),R(16+sway*(i+1)*.5) if i else R(6+sway*.3),0)
        for a,(x,y) in zip(s.arms,(aL,aR)): a.rotation_euler=(R(x),R(y),0)

class Dog:
    """Dachshund of unreasonable length, facing +X. Head at origin, body trails to -X."""
    def __init__(s,L=9.0,sign=True):
        B=plastic('#b5622d',rough=.4); D=plastic('#7c3c17',rough=.4); T=plastic('#e8a765',rough=.4); K_=plastic('#17131c',rough=.15); W_=plastic('#ffffff')
        s.root=empty('dog'); s.L=L; s.head=empty('dhead',(0,0,1.0),s.root); h=s.head
        box('dh',(.78,.76,.68),(0,0,.2),B,h,b=.09); box('dsn',(.62,.5,.32),(.62,0,.12),T,h,b=.07); box('dn',(.17,.26,.18),(.95,0,.24),K_,h,b=.05)
        s.jaw=empty('djaw',(.36,0,-.05),h); box('dj',(.52,.42,.12),(.26,0,-.03),T,s.jaw,b=.04); box('tng',(.34,.24,.05),(.24,0,.045),plastic('#ff6b81'),s.jaw,b=.02)
        s.ears=[]
        for sy in (-1,1):
            e=empty('dear',(-.12,sy*.38,.46),h); box('de',(.36,.12,.66),(0,sy*.05,-.28),D,e,b=.05); s.ears.append((e,sy))
            box('dew',(.2,.05,.25),(.2,sy*.37,.33),W_,h,b=.02); box('dep',(.12,.05,.16),(.245,sy*.385,.32),K_,h,b=.015); box('dbrow',(.24,.06,.07),(.2,sy*.385,.52),D,h,b=.02)
        box('neck',(.42,.52,.75),(-.34,0,.78),B,s.root,b=.08,rot=(0,R(-25),0))
        box('collar',(.2,.62,.62),(-.38,0,.82),plastic(RED),s.root,b=.04,rot=(0,R(-25),0)); cyl('tag',.12,.05,(-.28,-.33,.68),plastic('#ffc928',metal=.7,rough=.2),s.root,'Y',n=16)
        s.seg=[]; n=int(L/.78); s.n=n
        for i in range(n):
            e=empty('ds',(0,0,0),s.root); box('dseg',(.74,.76,.72),(0,0,0),B if i%2==0 else plastic('#c4713a',rough=.4),e,b=.08)
            box('dbelly',(.7,.6,.14),(0,0,-.33),T,e,b=.05); s.seg.append(e)
        s.legs=[]
        for k,(seg) in enumerate((0,n-1)):
            for sy in (-1,1):
                e=empty('dl',(0,sy*.24,-.2),s.seg[seg]); box('dleg',(.26,.24,.44),(0,0,-.2),D,e,b=.06); box('dpaw',(.34,.26,.14),(.06,0,-.4),T,e,b=.05); s.legs.append((e,k,sy))
        s.tail=empty('dt',(-.34,0,.25),s.seg[-1]); box('dta',(.14,.14,.7),(0,0,.32),D,s.tail,b=.05)
        # skateboard under the middle
        m=s.seg[n//2]; s.skate=empty('sk',(0,0,0),s.root); box('deck',(1.5,.62,.09),(0,0,.24),plastic('#ff3d7f'),s.skate,b=.04); s.sw=[]
        for x in (-.48,.48):
            for y in (-.22,.22): 
                w=empty('skw',(x,y,.11),s.skate); cyl('skw',.11,.12,(0,0,0),plastic('#ffe14d'),w,'Y',n=16); box('skh',(.12,.13,.03),(0,0,0),plastic('#333'+'333'),w,b=.005); s.sw.append(w)
        if sign:
            sg=empty('sg',(.25,-.42,.02),s.seg[-3]); box('sgn',(2.15,.06,.5),(0,0,0),plastic('#ffd21f'),sg,b=.03); 
            box('sgb',(2.27,.04,.62),(0,.02,0),plastic('#17131c'),sg,b=.03)
            text3d('sgt','LONG VEHICLE',.27,plastic('#17131c'),(0,-.03,0),sg,stroke=.25,depth=.015)
        s.anim=[s.root,s.head,s.jaw,s.tail,s.skate]+s.seg+[l[0] for l in s.legs]+s.sw+[e[0] for e in s.ears]
    def set(s,p,yaw=0,run=0.0,hp=0,hy=0,hr=0,jaw=0,wag=0,hx=0,hz=0,amp=.05,ear=0,stretch=1.0,curl=0):
        """run = leg phase (radians)"""
        s.root.location=p; s.root.rotation_euler=(0,0,R(yaw)); s.head.location=(hx,0,1.0+hz); s.head.rotation_euler=(R(hr),R(-hp),R(hy)); s.jaw.rotation_euler=(0,R(jaw),0)
        for i,e in enumerate(s.seg):
            x=-.72-.76*i*stretch; ph=run*.5-i*.7; z=.62+amp*math.sin(ph)-.03*math.sin(math.pi*i/(s.n-1))
            e.location=(x,0,z); e.rotation_euler=(0,R(-amp*160*math.cos(ph)*.35),0); e.scale=(stretch,1/math.sqrt(stretch),1/math.sqrt(stretch))
        s.skate.location=(-.72-.76*(s.n//2)*stretch,0,0)
        for w in s.sw: w.rotation_euler=(0,run*.8,0)
        for e,k,sy in s.legs: e.rotation_euler=(0,R(38*math.sin(run+(0 if sy>0 else math.pi)+k*1.2)) if run else 0,0)
        s.tail.rotation_euler=(R(wag),R(-30),0)
        for e,sy in s.ears: e.rotation_euler=(R(sy*(8+ear)),R(ear*.6),0)

class Ufo:
    def __init__(s):
        V=plastic('#8d5bff',rough=.2,coat=.6); S_=plastic('#c9cfe6',rough=.22,metal=.5); D=plastic('#3a2a78',rough=.3)
        s.root=empty('ufo'); s.b=empty('ub',parent=s.root); q=s.b
        cyl('u1',1.75,.3,(0,0,0),V,q,n=12,b=.06); cyl('u2',2.5,.26,(0,0,.25),S_,q,n=12,b=.07); cyl('u3',1.7,.26,(0,0,.48),V,q,n=12,b=.06); cyl('u0',1.05,.24,(0,0,-.25),D,q,n=12,b=.05); cyl('uh',.75,.1,(0,0,-.39),glow('#b8ffd0',4),q,n=12,b=.02)
        s.l=[]; cols=['#ffe14d','#ff5d8f','#5df2ff']
        ms=[glow_obj('ul%d'%i,c,6) for i,c in enumerate(cols)]
        for i in range(12):
            a=2*math.pi*(i+.5)/12; s.l.append(box('ul',(.3,.16,.16),(2.44*math.cos(a)*.985,2.44*math.sin(a)*.985,.25),ms[i%3],q,b=.05,rot=(0,0,a+math.pi/2)))
        # dome: faceted
        V_=[];F=[];n=12;rings=5
        for j in range(rings):
            t=j/rings*math.pi/2
            for i in range(n): a=2*math.pi*(i+.5)/n; V_.append((1.3*math.cos(t)*math.cos(a),1.3*math.cos(t)*math.sin(a),1.45*math.sin(t)))
        V_.append((0,0,1.45))
        for j in range(rings-1):
            for i in range(n): k=(i+1)%n; F.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
        for i in range(n): F.append(((rings-1)*n+i,(rings-1)*n+(i+1)%n,rings*n))
        obj('dome',(V_,F,[False]*len(F)),glass(),(0,0,.6),q)
        G_=plastic('#6fe04a',rough=.3); s.al=empty('alien',(0,-.1,.6),q); box('ab',(.6,.45,.4),(0,0,.2),G_,s.al,b=.1); s.ah=empty('ah',(0,0,.4),s.al); box('ah',(.98,.7,.6),(0,0,.28),G_,s.ah,b=.14)
        s.ey=[]
        for i in (-1,0,1):
            e=empty('ae',(i*.29,-.36,.36+(.06 if i==0 else 0)),s.ah); box('aw',(.24,.05,.26),(0,0,0),plastic('#ffffff'),e,b=.02); box('ap',(.11,.05,.13),(0,-.02,-.02),plastic('#15101f'),e,b=.015); s.ey.append(e)
        s.am=box('am',(.3,.06,.09),(0,-.35,.1),plastic('#2c5a1b'),s.ah,b=.02)
        for sx in (-1,1): box('aa',(.05,.05,.26),(sx*.3,0,.66),G_,s.ah,b=.015); box('aab',(.13,.13,.13),(sx*.3,0,.82),glow('#ffe14d',4),s.ah,b=.04)
        n=32; V2=[];F2=[]
        for (r,z) in ((2.0,-1),(.7,0)):
            for i in range(n): a=2*math.pi*i/n; V2.append((r*math.cos(a),r*math.sin(a),z))
        for i in range(n): k=(i+1)%n; F2.append((i,k,n+k,n+i))
        s.beam=obj('beam',(V2,F2,[True]*n),beam_mat(),(0,0,-.42),s.root); s.beam.visible_shadow=False
        s.light=bpy.data.objects.new('ulight',bpy.data.lights.new('ulight','SPOT')); bpy.context.scene.collection.objects.link(s.light); s.light.parent=s.root; s.light.location=(0,0,-.6)
        s.light.data.color=(.35,1,.6); s.light.data.spot_size=R(34); s.light.data.spot_blend=.6; s.light.data.shadow_soft_size=.4; s.light.data.energy=0
        s.anim=[s.root,s.b,s.beam,s.ah,s.am]+s.l+s.ey
        s.extra=[(s.beam,'color'),(s.light.data,'energy')]+[(o,'color') for o in s.l]
    def set(s,p,f,tilt=(0,0),sq=1,beam=0,blen=6,brad=1.0,blink=1,mouth=1,hr=0,eyes=1):
        s.root.location=p; s.b.rotation_euler=(R(tilt[0]),R(tilt[1]),0); s.b.scale=(1/math.sqrt(sq),1/math.sqrt(sq),sq)
        s.beam.scale=(brad,brad,max(.01,blen)); s.beam.color=(1,1,1,beam); s.light.data.energy=beam*5000
        for i,o in enumerate(s.l): o.color=(1,1,1,1.0 if (i+int(f/4))%3==0 else .22)
        s.am.scale=(1,1,mouth); s.ah.rotation_euler=(0,R(hr),0)
        for e in s.ey: e.scale=(1,1,eyes)

class Bunny:
    def __init__(s):
        W_=plastic('#fbf7ff',rough=.45); P=plastic('#ff8fb8',rough=.45); K_=plastic('#17131c',rough=.12); J=plastic('#ff5fa2'); Y=plastic('#ffd84d')
        s.root=empty('bunny'); s.q=empty('bq',parent=s.root); q=s.q
        for sx in (-1,1): box('bf',(.3,.5,.2),(sx*.2,-.08,.1),W_,q,b=.07)
        box('bb',(.8,.6,.62),(0,0,.46),J,q,b=.09); 
        for x,z in ((-.22,.6),(.2,.36),(.02,.52),(-.1,.32),(.27,.62)): box('dot',(.09,.03,.09),(x,-.3,z),Y,q,b=.012,rot=(0,R(45),0))
        box('btail',(.24,.24,.24),(0,.36,.34),W_,q,b=.09)
        s.head=empty('bnh',(0,0,.76),q); h=s.head
        box('bnh',(1.1,.86,.84),(0,0,.42),W_,h,b=.13); box('cheekL',(.17,.04,.11),(-.4,-.43,.25),P,h,b=.018); box('cheekR',(.17,.04,.11),(.4,-.43,.25),P,h,b=.018)
        s.ey=[]
        for sx in (-1,1):
            e=empty('bne',(sx*.26,-.43,.46),h); box('bnp',(.2,.05,.27),(0,0,0),K_,e,b=.022); box('hl',(.07,.03,.08),(.035,-.025,.06),glow('#ffffff',1.2),e,b=.01); s.ey.append(e)
        box('bnn',(.14,.06,.09),(0,-.45,.31),P,h,b=.025); s.mo=box('bnm',(.24,.05,.17),(0,-.425,.16),plastic('#8c1f3d'),h,b=.03); box('tth',(.13,.05,.08),(0,-.44,.225),plastic('#ffffff'),h,b=.012)
        s.ears=[]
        for sx in (-1,1):
            e=empty('bnE',(sx*.27,.03,.8),h); box('e1',(.29,.2,.5),(0,0,.22),W_,e,b=.08); box('e1i',(.15,.04,.4),(0,-.095,.24),P,e,b=.015)
            e2=empty('bnE2',(0,0,.44),e); box('e2',(.27,.18,.46),(0,0,.2),W_,e2,b=.08); box('e2i',(.14,.04,.32),(0,-.085,.17),P,e2,b=.015); s.ears.append((e,e2,sx))
        s.arms=[]
        for sx in (-1,1):
            a=empty('bnA',(sx*.42,-.02,.66),q); box('bna',(.2,.24,.4),(sx*.04,0,-.14),J,a,b=.06); box('bnp2',(.21,.25,.18),(sx*.04,0,-.4),W_,a,b=.07); s.arms.append((a,sx))
        s.anim=[s.root,s.q,s.head,s.mo]+s.ey+[a[0] for a in s.arms]+[x for e in s.ears for x in e[:2]]; s.v=0; s.e=0; s.lz=None; s.lv=0
    def set(s,p,yaw=0,sq=1,hy=0,hp=0,hr=0,arms=0,armf=0,mouth=1,blink=1):
        s.root.location=p; s.root.rotation_euler=(0,0,R(yaw)); s.q.scale=(1/math.sqrt(sq),1/math.sqrt(sq),sq); s.head.rotation_euler=(R(-hp),R(hr),R(hy)); s.mo.scale=(1,1,max(.15,mouth))
        if s.lz is not None:
            v=p[2]-s.lz; a=v-s.lv; s.lv=v; s.v=(s.v-a*160-s.e*.30)*.80; s.e=max(-50,min(50,s.e+s.v))
        s.lz=p[2]
        for e,e2,sx in s.ears: e.rotation_euler=(R(s.e*.5),R(sx*6+sx*max(0,-s.e)*.3),0); e2.rotation_euler=(R(12+s.e),0,0)
        for a,sx in s.arms: a.rotation_euler=(R(-armf),R(-sx*arms),0)
        for e in s.ey: e.scale=(1,1,max(.1,blink))

class Mini:
    """Mini delivery robot made of 12 loose parts: each has a home transform (assembled)."""
    def __init__(s,k=.62):
        s.root=empty('mini'); s.k=k; T=plastic(TEAL); Oo=plastic(ORANGE); Cc=plastic(CREAM); D=plastic(DARK,rough=.5); s.parts=[]
        def part(home,builder,half):
            e=empty('mp',home,s.root); e.rotation_mode='QUATERNION'; builder(e); s.parts.append([e,Vector(home),half])
        for sx in (-1,1):
            def tr(e,sx=sx):
                box('t',(.34,1.2,.46),(0,0,0),D,e,b=.18)
                for y in (-.34,0,.34): cyl('tw',.15,.06,(sx*.18,y,0),Oo,e,'X',n=16)
            part((sx*.5,0,.25),tr,.23)
        part((0,0,.42),lambda e:(box('c',(.72,.85,.28),(0,0,0),D,e,b=.05),studs('cs',1,1,(0,0,.14),D,e)),.15)
        part((0,0,.66),lambda e:box('b0',(1.24,.94,.22),(0,0,0),Oo,e,b=.05),.11)
        def bd(e):
            box('b1',(1.2,.9,.66),(0,0,0),T,e,b=.08); box('ch',(.74,.08,.36),(0,-.44,.02),Cc,e,b=.03)
            for i,c in enumerate((RED,'#ffc928','#4cc35a')): cyl('btn',.06,.07,(-.22+.22*i,-.49,.02),plastic(c),e,'Y',n=14)
            studs('bs',2,1,(0,0,.33),T,e)
        part((0,0,1.1),bd,.33)
        for sx in (-1,1):
            def ar(e,sx=sx): box('a',(.2,.26,.58),(0,0,-.2),T,e,b=.06); box('ah',(.24,.3,.22),(0,0,-.55),Cc,e,b=.06); cyl('as',.16,.1,(-sx*.08,0,0),Oo,e,'X',n=16)
            part((sx*.76,0,1.22),ar,.14)
        def hd(e):
            box('h',(1.4,1.0,.9),(0,0,0),T,e,b=.1); box('bz',(1.24,.1,.74),(0,-.48,0),Cc,e,b=.04); box('sc',(1.08,.08,.58),(0,-.515,0),plastic('#0a0e1c',rough=.22,coat=0,bump=0,spec=.12),e,b=.03)
            s.face=Face(e,-.565,scale=1.08,full=False); studs('hs',2,1,(0,0,.45),T,e)
        part((0,0,1.92),hd,.45)
        for sx in (-1,1): part((sx*.76,0,1.92),lambda e:(cyl('er',.2,.14,(0,0,0),Oo,e,'X',n=18),cyl('er2',.09,.2,(0,0,0),Cc,e,'X',n=14)),.2)
        def cp(e): box('c1',(1.16,.86,.24),(0,.03,0),Oo,e,b=.06); box('c2',(.9,.66,.16),(0,.05,.18),Oo,e,b=.05); box('vs',(1.0,.46,.09),(0,-.56,-.05),plastic('#e35f08'),e,b=.03)
        part((0,0,2.49),cp,.13)
        part((0,.05,2.78),lambda e:(cyl('rd',.035,.3,(0,0,0),plastic('#8d95a8',metal=.6),e,n=10,b=.005),box('bl',(.19,.19,.19),(0,0,.22),glow('#ff4a4a',5),e,b=.05)),.15)
        s.root.scale=(k,)*3; s.anim=[s.root]+[p[0] for p in s.parts]+s.face.all
    def place(s,i,loc,q,hide=False):
        e=s.parts[i][0]; e.location=loc; e.rotation_quaternion=q; e.scale=(.001,)*3 if hide else (1,)*3
