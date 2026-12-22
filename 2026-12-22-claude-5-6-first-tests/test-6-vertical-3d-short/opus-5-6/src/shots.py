"""Staging + animation for every shot. Each builder returns (update(f), animated objects, extra channels)."""
import bpy, math, random
from mathutils import Vector, Matrix, Quaternion, Euler
from kit import *
from ease import K,S,shake,E_
from actors import *
import street
from street import X6,X7,X9,Burst
V=Vector
def T(*p): return Matrix.Translation(p)
def Ry(d): return Matrix.Rotation(R(d),4,'Y')
def Rz(d): return Matrix.Rotation(R(d),4,'Z')
def Rx(d): return Matrix.Rotation(R(d),4,'X')
def blink(f,*at):
    for a in at:
        if a<=f<a+4: return (.35,.08,.08,.5)[int(f-a)]
    return 1

class Cam:
    def __init__(s):
        c=bpy.data.cameras.new('cam'); s.o=bpy.data.objects.new('cam',c); bpy.context.scene.collection.objects.link(s.o); bpy.context.scene.camera=s.o
        c.sensor_fit='VERTICAL'; c.sensor_height=36; c.dof.use_dof=True; c.dof.aperture_blades=0; c.clip_end=300; s.c=c; s.o.rotation_mode='QUATERNION'
    def frame(s,cx,cy,H,ground=1480,yaw=0,elev=6,lens=50,fstop=.35,focus=None,roll=0,dx=0,dz=0):
        """Vertical extent H at the plane through (cx,cy); z=0 lands on pixel row `ground`. yaw>0: camera moves right."""
        D=H*lens/36; tz=H*(ground/1920-.5); t=V((cx+dx,cy,tz+dz)); e=R(elev); a=R(yaw)
        off=V((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))*D
        s.o.location=t+off; q=(-off).to_track_quat('-Z','Y'); s.o.rotation_quaternion=q@Quaternion((0,0,1),R(roll)); s.c.lens=lens
        s.c.dof.aperture_fstop=fstop; s.c.dof.focus_distance=(V(focus)-s.o.location).dot(q@V((0,0,-1))) if focus else D
    @property
    def extra(s): return [(s.c,'lens'),(s.c,'dof.focus_distance')]

def local(M,w): return M.inverted()@V(w)
def rmat(p,yaw,pitch=0,roll=0): return Matrix.Translation(V(p))@Matrix.Rotation(R(yaw),4,'Z')@Euler((R(pitch),R(roll),0)).to_matrix().to_4x4()
def mix(a,b,t): return V(a).lerp(V(b),t)
def arc(a,b,h,t): p=mix(a,b,t); p.z+=4*h*t*(1-t); return p

# ------------------------------------------------------------------ s01 hook
def s01(cam,st):
    street.lights(-7.2,-3); r=Robot(); p=Parcel(); d=Burst(14,['#d9d3f2','#b8b0dc'],3,.13)
    x=K((-2,-10.2),(26,-6.9,'lin'),(33,-6.55,'out2'),(40,-6.7)); yaw=K((20,80),(32,-6,'back')); lean=K((0,-5),(20,-5),(28,13,'out2'),(36,-4),(42,0))
    off=K((30,(0,0,0)),(38,(0,-.45,.12),'back'),(60,(0,-.45,.12)))
    def up(f):
        bob=.03*abs(math.sin(f*.55)) if f<26 else 0
        o=off(f); P=V(r.PC)+V(o); h=lambda s:(s*.68,P.y+.16,P.z)
        r.set((x(f),-3.0,bob),yaw(f),lean(f),0,K((28,1),(32,.93),(37,1.05),(43,1))(f),hy=K((0,-52),(20,-52),(31,8),(40,0))(f),hp=K((30,0),(40,3))(f),hr=K((38,0),(43,-7,'back'))(f)+(2*math.sin(f*.4) if f>43 else 0),hL=h(-1),hR=h(1),
              eye=S((0,'normal'),(34,'happy'))(f),mouth=S((0,'smile'),(34,'grin'))(f),open_=blink(f,9),bulb=1 if (f//8)%2 else .3)
        wob=5*math.sin((f-38)*.8)*math.exp(-(f-38)*.12) if f>38 else 0
        p.set(r.carry(o,180+wob)); d.set(f,26,(x(26)+.4,-3.2,0),1.2,16)
        cam.frame(K((0,-9.35),(28,-6.75),(60,-6.7),)(f),-3,K((0,7.3),(28,7.3),(60,6.1))(f),K((0,1500),(60,1590))(f),elev=5,yaw=K((0,-8),(60,3))(f),fstop=.3,focus=(x(f),-3.9,1.4))
    return up,r.anim+p.anim+d.anim,[]

RX=X6-2.95   # where the robot parks beside a door (relative to the house)
def bell_hand(r,M,house,f,f0,rest):
    b=V((house.X-1.88,-.36,1.75)); t=K((f0-7,0),(f0,1,'out2'),(f0+5,.93),(f0+8,1),(f0+15,0,'io'))(f)
    return tuple(mix(rest,local(M,b),t))
# ------------------------------------------------------------------ s02 door 6
def s02(cam,st):
    street.lights(-1.4,-2); r=Robot(); p=Parcel(); h=st[6]
    x=K((-2,-6.6),(20,RX+.1,'out2'),(26,RX)); lean=K((0,-6),(12,-4),(20,9),(27,0))
    def up(f):
        yaw=K((0,80),(18,46))(f); M=rmat((x(f),-1.95,0),yaw,lean(f)); po=(-.05,0,0)
        rest=(.68,-.86,1.0)
        r.set((x(f),-1.95,0),yaw,lean(f),0,1,hy=K((16,-10),(22,-32),(29,-32),(33,6,'back'),(42,6),(46,2))(f),hp=K((16,0),(22,-24),(29,-24),(33,24,'back'),(41,24),(46,4))(f),hr=K((40,0),(46,6))(f),
              hL=(-.68,-.86,1.0),hR=bell_hand(r,M,h,f,45,rest),eye=S((0,'normal'),(35,'happy'))(f),mouth=S((0,'smile'),(35,'grin'))(f),open_=blink(f,20,30),bulb=1 if (f//8)%2 else .3)
        p.set(r.carry((0,0,0),180)); h.bell.location.y=-.12+(.07 if 44<=f<=52 else 0)
        cam.frame(-1.5,-1.0,K((0,11.0),(60,10.4))(f),1480,elev=5,yaw=K((0,2),(60,5))(f),fstop=.42,focus=(RX,-1.9,1.5))
    return up,r.anim+p.anim+[h.bell],[]

# ------------------------------------------------------------------ s03 bear + slam
def s03(cam,st):
    street.lights(-1.4,-2); r=Robot(); p=Parcel(); b=Bear(); h=st[6]; d=Burst(26,['#ffffff','#d9d3f2','#b8b0dc'],1,.22)
    door=K((2,0),(16,102,'io'),(53,102),(60,0,'in2')); by=K((0,2.0),(8,1.6),(20,.75),(49,.75),(55,2.0)); SL=60
    land=V((-1.0,-2.9,.5))
    def up(f):
        h.open(door(f)+shake(f,SL,4,10)); step=abs(math.sin(f*.55))*.06 if 6<f<20 else 0
        no=22*math.sin((f-29)*.62) if 29<=f<=44 else 0
        talk=.4+.9*abs(math.sin((f-28)*.75)) if 28<=f<=45 else .12
        b.set((X6+.02,by(f),.2+step),yaw=-16,lean=K((10,4),(24,21),(48,21),(54,5))(f),hy=-20+no,hp=K((10,0),(24,-15),(46,-15))(f),jaw=talk,lid=K((14,.95),(25,.55),(29,.3),(46,.75))(f),brow=K((22,.1),(28,1.1,'back'))(f),lx=-.05,lz=-.04,sway=10*math.sin(f*.3)+no*.6,aL=(K((22,0),(29,-38))(f),0),aR=(0,0))
        # robot reaction then blown back
        bx=K((SL,0),(SL+13,-.42,'out3'))(f); hop=K((SL,0),(SL+4,.42,'out2'),(SL+10,0,'in2'))(f); tilt=K((SL,0),(SL+4,20,'out2'),(SL+14,-6),(SL+20,0))(f)
        yaw=K((SL,46),(SL+12,30))(f); sq=K((14,1),(20,.90),(SL-1,.92),(SL+4,1.1),(SL+11,.84),(SL+17,1.0))(f)
        lift=K((20,(0,0,0)),(28,(0,-.12,.22),'back'),(SL-3,(0,-.1,.16)))(f); P=r.PC+V(lift); free=f>=SL
        hs=lambda s:(s*.68,P.y+.16,P.z)
        fl=K((SL,0),(SL+5,1,'out2'),(SL+22,1),(SL+32,.0))(f)
        hL=tuple(mix(hs(-1),(-1.25,-.5,1.9),fl)) ; hR=tuple(mix(hs(1),(1.25,-.5,1.9),fl))
        if f>SL+32: hL=hR=None
        spin=K((SL,0),(SL+17,720,'out2'))(f)
        r.set((RX+bx,-1.95,hop),yaw,tilt,0,sq,hy=K((8,2),(20,4),(SL,4),(SL+18,4),(SL+26,16),(105,16))(f)+spin,hp=K((10,4),(24,27,'back'),(SL-2,27),(SL+8,0),(SL+22,-14))(f),
              hL=hL,hR=hR,eye=S((0,'happy'),(13,'wide'),(SL,'x'),(SL+19,'sad'))(f),mouth=S((0,'grin'),(13,'o'),(28,'flat'),(SL,'wavy'),(SL+19,'frown'))(f),
              cap=K((SL,0),(SL+7,.85,'out2'),(SL+16,0,'in2'),(SL+19,.08,'out2'),(SL+21,0))(f),capr=K((SL,0),(SL+16,360,'lin'))(f),open_=blink(f,22,SL+30),bulb=1)
        M=r.carry(lift,180)
        if free:
            M0=rmat((RX,-1.95,0),46)@Matrix.Translation(r.PC+V(lift))@Ry(180); a=M0.translation; t=(f-SL)
            if t<=17: u=t/17; q=arc(a,land,2.2,u); rot=u*360
            elif t<=26: u=(t-17)/9; q=arc(land,land+V((.32,0,0)),.55,u); rot=360
            elif t<=32: u=(t-26)/6; q=arc(land+V((.32,0,0)),land+V((.42,0,0)),.16,u); rot=360
            else: q=land+V((.42,0,0)); rot=360
            yw=K((0,46),(17,-8))(t); wob=7*math.sin((t-17)*1.2)*math.exp(-(t-17)*.15) if t>17 else 0
            M=Matrix.Translation(q)@Rz(yw)@Ry(180+rot-360+wob)
        p.set(M); d.set(f,SL,(X6,-.9,1.5),2.7,20)
        cam.frame(-1.5+shake(f,SL,.16,14),-1.0,K((0,10.4),(28,9.9),(SL,9.9),(SL+6,10.5,'out2'),(105,10.2))(f),1480,elev=5,yaw=5,fstop=.42,focus=(RX+1,-1.4,1.8),dz=shake(f,SL,.16,14,3.1,2),roll=shake(f,SL,1.6,14,2,4))
    return up,r.anim+p.anim+b.anim+d.anim+[h.hinge],[]

# ------------------------------------------------------------------ s04 long dog
def s04(cam,st):
    street.lights(-1.2,-2.4); r=Robot(); p=Parcel(); g=Dog(9.4); d=Burst(12,['#d9d3f2','#b8b0dc'],5,.13)
    C=-1.2; px=C+.95; py=-3.15; grab=36
    dx=K((8,-6.2),(24,px-1.95),(28,px-2.0),(grab-3,px-1.95),(grab,px-1.42,'out2'),(44,px-1.42),(50,px-1.0,'in2'),(116,px-1.0+14.6,'lin'),(122,px+15.0,'lin'))
    def up(f):
        run=(f-8)*.95 if f<24 or f>44 else 0
        sn=math.sin((f-25)*1.9)*7 if 25<=f<34 else 0
        hp=K((10,0),(24,-16),(33,-16),(grab,-8),(40,16,'back'),(46,8))(f)+sn; jaw=K((31,0),(34,38,'out2'),(grab,14,'in2'))(f)
        hz=K((10,.05),(24,-.12),(33,-.12),(grab,-.1),(40,.12,'back'))(f)
        x=dx(f); g.set((x,py,0),0,run,hp=hp,jaw=jaw,wag=34*math.sin(f*1.1),hz=hz,amp=.055 if run else .012,ear=10*math.sin(f*.9) if run else 0)
        if f<grab: M=T(px,py,.49)@Ry(180)
        else:
            H=T(x,py,1.0+hz)@Matrix.Rotation(R(-hp),4,'Y'); M=H@T(1.42,0,.02)@Rx(0)@Ry(180+4*math.sin(f*.95)); 
            t=min(1,(f-grab)/4); 
            if t<1: a=T(px,py,.49)@Ry(180); l=a.translation.lerp(M.translation,t); M=Matrix.Translation(l)@M.to_3x3().to_4x4()
        p.set(M,bite=f>=grab)
        # robot
        hy=K((0,20),(16,20),(22,-40),(26,-40),(36,18),(46,30),(52,44),(59,44),(65,-48,'back'),(71,-48),(76,0,'back'),(93,0),(98,-44),(101,-44),(113,42))(f)
        go=K((107,0),(112,-.35,'out2'),(121,3.4,'in2'))(f)
        r.set((C-.35+go,-1.55,0),K((105,8),(112,70))(f),K((106,0),(111,10),(116,-17))(f),0,K((4,1.0),(8,.95),(12,1.0),(107,1),(111,.9),(115,1.04))(f),hy=hy if f<107 else K((107,20),(112,0))(f),hp=K((0,-14),(20,-12),(46,-14),(52,-8),(70,-14),(76,0,'back'),(94,0),(99,-14))(f),
              hr=K((76,0),(82,9),(94,9),(98,0))(f),hL=K((2,(-.86,-.12,.72)),(12,(-.6,-.95,1.0)),(38,(-.6,-.95,1.0)),(48,(-.86,-.12,.72)))(f),hR=K((2,(.86,-.12,.72)),(12,(.6,-.95,1.0)),(38,(.6,-1.0,1.1)),(48,(.86,-.12,.72)))(f),
              eye=S((0,'normal'),(20,'normal'),(34,'wide'),(64,'normal'),(74,'flat'),(94,'normal'),(103,'wide'),(108,'angry'))(f),mouth=S((0,'smile'),(20,'flat'),(34,'o'),(74,'flat'),(103,'o'),(108,'frown'))(f),open_=blink(f,6,84),bulb=1)
        d.set(f,111,(C-.6,-1.5,0),1.2,14)
        cam.frame(C,-1.8,K((0,9.0),(60,8.6),(120,8.3))(f),1470,elev=6,yaw=0,fstop=.42,focus=(C,-2.2,1.2),dx=shake(f,grab,.05,8))
    return up,r.anim+p.anim+g.anim+d.anim,[]

# ------------------------------------------------------------------ s05 tug of war
def s05(cam,st):
    C=18.0; street.lights(C,-2.4); r=Robot(); p=Parcel(); g=Dog(8.6,sign=False); d=Burst(22,['#ffffff','#ffe14d','#ff5d8f'],2,.17); SN=52; y=-2.6
    px=K((0,0),(5,-.42,'out3'),(14,-.36),(20,.42,'out3'),(29,.36),(35,-.45,'out3'),(44,-.34),(SN,-.08))
    def up(f):
        vib=.07*math.sin(f*2.7)*K((40,0),(SN,1))(f) if f<SN else 0; X=C+px(f)+vib; st_=1+.13*max(0,K((38,0),(SN,1))(f))
        Z=1.12
        if f<SN: M=T(X,y,Z)@Ry(180+5*math.sin(f*.42)+vib*40); sc=(st_,1,1/math.sqrt(st_))
        else:
            t=f-SN; M=T(X+.02*t,y,Z+.62*t-.004*t*t)@Ry(180+t*31); sc=(1/1.1,1,1.16)
        p.set(M,sc,bite=True)
        fall=K((SN,0),(SN+7,1,'out2'))(f); lean=K((0,0),(5,14,'out3'),(14,12),(20,-9,'out3'),(29,-7),(35,15,'out3'),(SN,19),(SN+6,34,'out2'),(SN+13,-3),(SN+18,0))(f)
        rx=C-1.55+px(f)*.8-.30*fall; hm=rmat((rx,y,0),62,lean)
        if f<SN: hL=local(hm,(X-.60,y-.42,Z)); hR=local(hm,(X-.60,y+.40,Z))
        else:
            q=K((SN,0),(SN+5,1,'out2'))(f); hL=mix((-.4,-1.0,1.1),(-1.2,-.5,2.05),q); hR=mix((.4,-1.0,1.1),(1.2,-.5,2.05),q)
        r.set((rx,y,K((SN,0),(SN+4,.25,'out2'),(SN+9,0,'in2'))(f)),62,lean,0,K((SN,1),(SN+4,1.1),(SN+10,.86),(SN+16,1))(f),hy=K((SN,-22),(SN+10,-40))(f),hp=K((SN,2),(SN+11,38,'back'))(f),hr=4*math.sin(f*.42),hL=hL,hR=hR,
              eye=S((0,'angry'),(SN,'x'),(SN+9,'wide'))(f),mouth=S((0,'wavy'),(SN,'o'))(f),bulb=1 if (f//4)%2 else .2)
        gx=C+1.37+px(f)+vib+.60*fall+.10*max(0,st_-1); dh=K((SN,-4),(SN+10,34,'back'))(f)
        g.set((gx,y,0),180,f*.9 if f<SN else 0,hp=dh+4*math.sin(f*.42),jaw=K((SN-1,15),(SN+4,34))(f),wag=30*math.sin(f*1.2),hz=.0,amp=.03 if f<SN else .01,ear=14*math.sin(f*.7) if f<SN else K((SN,40),(SN+12,-5))(f),stretch=1+.05*math.sin(f*.42))
        d.set(f,SN,(C,y-.4,1.3),1.9,15)
        cam.frame(C-.05,y,K((0,9.3),(SN,8.5),(SN+6,9.4,'out2'),(75,9.8))(f),K((SN,1490),(75,1560))(f),elev=5,yaw=K((0,-4),(75,2))(f),fstop=.40,focus=(C,y-.3,1.2),dx=shake(f,SN,.1,10)+vib*.4,dz=K((SN+4,0),(75,.35))(f)+shake(f,SN,.1,10,3))
    return up,r.anim+p.anim+g.anim+d.anim,[]

# ------------------------------------------------------------------ s06 aliens
def s06(cam,st):
    C=18.2; street.lights(C,-2.6,key=1300); r=Robot(); p=Parcel(); g=Dog(5.2,sign=False); u=Ufo(); y=-2.6; SP=88
    for m in st['moon']: m.location=(25.2,36,14.2)
    UZ=4.95; pz=K((-1,2.0),(10,4.1,'out2'),(15,3.45),(35,3.35),(45,UZ-.2,'in2'))
    ux=K((0,7.5),(13,-.15,'back'),(20,0),(SP,0),(SP+4,-.45,'out2'),(100,-.2),(106,.4,'out2'),(117,-9.5,'in3')); uz=K((0,4.4),(13,.1,'out2'),(98,0),(105,-.35),(117,6.0,'in2'))
    def up(f):
        ch=0
        for c in (52,58,64): 
            if c<=f<c+6: ch=math.sin((f-c)/6*math.pi)
        sq=1-.17*ch; sick=0
        if 72<=f<SP: k=(f-72)/(SP-72); sick=k; sq=1+.12*k*math.sin(f*1.6)
        if f>=SP: sq=1+.32*math.exp(-(f-SP)*.35)*math.cos((f-SP)*.9)*-1
        beam=K((12,0),(15,1,'out2'),(44,1),(48,0))(f)*(1+.12*math.sin(f*1.3))
        X=C+ux(f)+(.10*math.sin(f*2.3)*sick); Zu=UZ+uz(f)+.07*math.sin(f*.16)
        u.set((X,y,Zu),f,tilt=(-7,K((0,-24),(13,6),(20,0),(SP-7,0),(SP-1,16),(SP+2,-30,'out2'),(SP+9,6),(100,0),(106,10),(114,-26))(f)+5*math.sin(f*1.5)*sick),sq=sq,beam=beam,blen=Zu-.42,mouth=1+2.4*ch+(3 if SP<=f<SP+10 else 0),hr=K((70,0),(80,-13),(SP,10),(96,0))(f),eyes=1 if not(76<=f<SP) else .3)
        if f<46: s_=K((36,1),(45,.35,'in2'))(f); M=T(C+.05*math.sin(f*.5),y,pz(f))@Rz(K((10,0),(30,14))(f)*math.sin(f*.12))@Ry(180+22*math.sin((f-10)*.13)*(1 if f>8 else 0)+K((0,-280),(12,0,'out2'))(f)); p.set(M,s_,bite=True)
        elif f<SP: p.set(T(C,y,UZ),hide=True,bite=True)
        else: t=f-SP; p.set(T(C+.25+.36*t,y-.35-.03*t,UZ-.62+.17*t-.006*t*t)@Ry(180+t*27),min(1,.5+t*.14),bite=True,goo=True,hide=t>19)
        look=K((0,30),(12,38),(SP,34),(SP+12,30))(f)
        jmp=.16*abs(math.sin(f*.33)) if 14<f<46 else 0
        gx=K((SP+9,0),(SP+13,-.3,'out2'),(SP+33,8.2,'in2'))(f); r.set((C-1.95+gx,y-min(1.1,max(0,gx)*.55),jmp),K((SP+4,38),(SP+12,78))(f),K((0,6),(20,8),(SP,8),(SP+9,4),(SP+13,12),(SP+19,-12))(f),0,1,hy=K((0,0),(SP,0),(SP+6,12),(SP+14,-26))(f),hp=look,hL=(-1.05,-.75,2.0+jmp*2) if 14<f<50 else K((50,(-1.05,-.75,2.0)),(60,(-.55,-.8,1.5)),(SP+6,(-.55,-.8,1.5)),(SP+14,(-.7,-.95,2.2)))(f),hR=(1.05,-.75,2.0+jmp*2) if 14<f<50 else K((50,(1.05,-.75,2.0)),(60,(.55,-.8,1.5)),(SP+6,(.55,-.8,1.5)),(SP+14,(.7,-.95,2.2)))(f),
              eye=S((0,'wide'),(50,'flat'),(70,'wide'))(f),mouth=S((0,'o'),(50,'flat'),(70,'o'))(f),open_=blink(f,56,64),bulb=1)
        g.set((C+2.0,y+.2,0),180,0,hy=0,hp=K((0,34),(12,42),(SP,42),(SP+8,56),(SP+20,30))(f),jaw=K((0,22),(50,8),(SP,26))(f),wag=0,amp=.008,ear=-4)
        cam.frame(C+.2,y,K((0,13.2),(50,12.5),(120,12.8))(f),1580,elev=-3,yaw=K((0,-3),(120,2))(f),lens=42,fstop=.55,focus=(C,y,3),dx=shake(f,SP,.1,10),dz=shake(f,SP,.12,10,3))
    return up,r.anim+p.anim+g.anim+u.anim,u.extra

# ------------------------------------------------------------------ s07 clonk + flip   (s08 continues the pose)
RB=(22.95,-2.35)
def hold9(r,f): return r.carry((0,0,.0),0)
def s07(cam,st):
    street.lights(RB[0],-2.8); r=Robot(); p=Parcel(); HIT=8; st[9].plaque.color=(1,1,1,.05)
    stars=[obj('st',merge([(stroke_data([[(0,-.09),(0,.09)],[(-.09,0),(.09,0)]],.075,.05),(0,0,0))]),glow(c,3.5)) for c in ('#ffe14d','#ff5d8f','#ffe14d','#5df2ff','#ffe14d')]
    d=Burst(16,['#ffffff','#ffe14d'],8,.14)
    def up(f):
        crush=K((HIT-1,0),(HIT+1,-.42,'out2'),(HIT+6,.10,'out2'),(HIT+11,-.05),(HIT+15,0))(f); sq=K((HIT-1,1),(HIT+2,.72,'out2'),(HIT+7,1.09),(HIT+12,1))(f)
        wob=9*math.sin((f-HIT)*.45)*K((HIT,1),(HIT+22,.6),(HIT+30,0))(f) if f>HIT else 0
        px=K((HIT+22,0),(HIT+32,0))(f)
        rx=RB[0]+K((-2,-2.3),(5,.06,'out2'),(8,0))(f); r.set((rx,RB[1],0),K((0,55),(5,0))(f),0,K((0,-9),(4,8),(8,0))(f),sq,hy=K((46,0),(60,0))(f)+wob*.8,hp=K((0,34),(HIT-1,38),(HIT+1,0,'out2'),(34,0),(43,-22),(60,-24))(f),hr=wob,hz=crush,
              hL=K((HIT,(-.95,-.6,1.7)),(HIT+4,(-1.3,-.2,1.2),'out2'),(28,(-1.1,-.4,1.0)),(37,(-.68,-1.0,.95)),(41,(-.68,-.86,1.0)))(f),hR=K((HIT,(.95,-.6,1.7)),(HIT+4,(1.3,-.2,1.2),'out2'),(28,(1.1,-.5,1.4)),(37,(.68,-1.0,.95)),(41,(.68,-.86,1.0)))(f),
              eye=S((0,'wide'),(HIT,'x'),(HIT+4,'dizzy'),(36,'normal'),(49,'wide'))(f),mouth=S((0,'o'),(HIT,'wavy'),(38,'flat'),(49,'o'))(f),open_=blink(f,39,44),es=K((49,1),(53,1.18,'back'))(f),lz=K((40,0),(44,-.03))(f),bulb=1)
        top=1.5*(sq)+crush+.97+.36+.5+.30*(1-sq)
        if f<HIT: M=T(RB[0],RB[1],top+(HIT-f)*.95)@Ry(180+(HIT-f)*17)
        elif f<28: M=T(RB[0]+.02*wob,RB[1],top+abs(K((HIT,0),(HIT+5,.35,'out2'),(HIT+10,0,'in2'))(f)))@Ry(180+wob*1.3)
        else:
            t=K((28,0),(40,1,'lin'))(f); a=V((RB[0]+.02*wob,RB[1],top)); b=r.carry((0,0,0),0).translation; q=a.lerp(b,t*t*.6+t*.4); q.x+=1.05*math.sin(math.pi*t); q.y-=.55*math.sin(math.pi*t)
            M=T(*q)@Ry(180+180*E_['io'](min(1,t*1.05))+ (6*math.sin((f-40)*.9)*math.exp(-(f-40)*.2) if f>40 else 0))
        p.set(M,bite=True,goo=True)
        for i,s in enumerate(stars):
            a=f*.26+i*2*math.pi/5; on=HIT+2<=f<35; k=1.0 if on else .001; s.location=(RB[0]+1.12*math.cos(a),RB[1]+.75*math.sin(a),2.75+.08*math.sin(a*2)); s.scale=(k,)*3; s.rotation_euler=(0,f*.2,0)
        d.set(f,HIT,(RB[0],RB[1]-.4,2.9),1.5,13)
        cam.frame(RB[0],RB[1],K((0,8.4),(30,8.0),(60,6.7))(f),K((0,1500),(60,1590))(f),elev=4,yaw=-3,fstop=.32,focus=(RB[0],RB[1]-.9,1.5),dx=shake(f,HIT,.10,10),dz=shake(f,HIT,.16,12,3))
    return up,r.anim+p.anim+stars+d.anim,[]
def s08(cam,st):
    street.lights(RB[0]+.4,-2.8); r=Robot(); p=Parcel(); h=st[9]; L=8
    def up(f):
        on=f>=L; fl=0.05 if f<L else (1 if f not in (L+2,L+3) else .3); h.plaque.color=(1,1,1,fl*1.1)
        r.set((RB[0]+.35,RB[1]+.15,K((16,0),(19,.2,'out2'),(23,0,'in2'))(f)),6,0,0,1,hy=K((3,0),(9,34,'back'))(f),hp=K((3,-22),(9,24,'back'))(f),hr=K((9,0),(14,7))(f),hL=(-.68,-.86,1.0),hR=(.68,-.86,1.0),eye=S((0,'wide'),(15,'happy'))(f),mouth=S((0,'o'),(15,'grin'))(f),bulb=1)
        p.set(r.carry((0,0,0),0),bite=True,goo=True)
        cam.frame(RB[0]+.72,RB[1],K((0,7.4),(30,7.0))(f),1560,elev=2,yaw=-9,fstop=.6,focus=(RB[0],RB[1]-.2,2))
    return up,r.anim+p.anim,[(h.plaque,'color')]

# ------------------------------------------------------------------ s09 the right door
def s09(cam,st):
    X=X9; street.lights(X-1.4,-2); r=Robot(); p=Parcel(); b=Bunny(); h=st[9]; rx=X-2.95
    def up(f):
        yaw=46; x=K((-2,rx-1.1),(7,rx,'out2'))(f); lean=K((0,-5),(6,6),(11,0))(f); M=rmat((x,-1.95,0),yaw,lean); h.open(K((22,0),(31,104,'back'))(f))
        r.set((x,-1.95,0),yaw,lean,0,1,hy=K((8,4),(12,14),(18,6),(36,6),(41,0))(f),hp=K((8,0),(12,4),(20,22),(33,24),(40,-15,'back'),(60,-13))(f),hr=K((40,0),(46,8))(f),hL=(-.68,-.86,1.0),hR=bell_hand(r,M,h,f,13,(.68,-.86,1.0)),
              eye=S((0,'normal'),(20,'normal'),(33,'wide'),(43,'happy'))(f),mouth=S((0,'smile'),(20,'flat'),(33,'o'),(43,'grin'))(f),open_=blink(f,18,37),bulb=1 if (f//5)%2 else .3)
        p.set(r.carry((0,0,0),0),bite=True,goo=True); h.bell.location.y=-.12+(.07 if 12<=f<=20 else 0)
        by=K((27,1.8),(37,-.55,'lin'))(f); hop=.55*abs(math.sin((f-27)/5*math.pi/1)) if 27<=f<37 else (.95*math.sin((f-41)/9*math.pi) if 41<=f<50 else (.6*math.sin((f-51)/8*math.pi) if 51<=f<59 else 0)); hop=max(0,hop)
        b.set((X-.05,by,.2+hop),yaw=-34,sq=K((37,1),(39,.8),(43,1.12),(49,.84),(53,1.08),(58,.88),(61,1))(f),hy=-6,hp=9,arms=K((37,10),(43,150,'back'))(f),mouth=K((36,.6),(41,2.0))(f),blink=blink(f,38))
        b.root.scale=(.94,)*3
        cam.frame(X-1.5,-1.0,K((0,10.5),(60,9.8))(f),1480,elev=5,yaw=5,fstop=.42,focus=(X-2.2,-1.6,1.4))
    return up,r.anim+p.anim+b.anim+[h.hinge,h.bell],[]

# ------------------------------------------------------------------ s10 in pieces / s11 build
BX=(X9-1.15,-2.15)
def pile():
    rnd=random.Random(12); k=.62; out=[]
    spots=[(-1.05,-1.05),(.95,-1.0),(-.45,-1.45),(.30,-1.55),(-.05,-1.10),(1.35,-1.45),(-1.45,-1.55),(.62,-1.98),(-.85,-2.05),(1.05,-1.95),(-.25,-2.05),(1.62,-1.05)]
    q=[(90,20),(90,-35),(0,30),(0,15),(0,-20),(90,50),(90,-60),(-18,-8),(90,40),(90,10),(0,25),(90,0)]
    for i in range(12): out.append((spots[i],q[i]))
    return out
def common10(cam,st):
    X=X9; street.lights(X-1.2,-2.6); r=Robot(); p=Parcel(); b=Bunny(); m=Mini(); st[9].open(104); b.root.scale=(.94,)*3; m.root.location=(BX[0],BX[1]-1.35,0)
    pl=pile(); m.rest=[]
    for i,(e,home,half) in enumerate(m.parts):
        (dx,dy),(tx,rz)=pl[i]; q=(Matrix.Rotation(R(rz),4,'Z')@Matrix.Rotation(R(tx),4,'Y' if i in (0,1,5,6,8,9) else 'X')).to_quaternion()
        hh={0:.17,1:.17,2:.14,3:.11,4:.33,5:.1,6:.1,7:.5,8:.1,9:.1,10:.12,11:.1}[i]
        m.rest.append((V((dx/m.k,(dy+1.35)/m.k,hh)),q))
    return r,p,b,m
BOXM=lambda wob=0: T(BX[0],BX[1],.49)@Ry(wob)
def s10(cam,st):
    r,p,b,m=common10(cam,st); X=X9; d=Burst(12,['#ffe14d','#ffffff'],9,.12); OP=9; rnd=random.Random(5); order=[4,0,7,1,5,2,10,3,6,8,9,11]; BM=62
    def up(f):
        shk=K((4,0),(7,1),(9,0))(f)*6*math.sin(f*2.5)
        p.set(BOXM(shk),bite=True,goo=True,open_=K((OP-1,0),(OP+4,205,'back'))(f))
        for j,i in enumerate(order):
            t0=OP+1+j*1.5 if i!=11 else OP+11; dur=13 if i!=11 else 15; e,home,half=m.parts[i]; L,Q=m.rest[i]; t=(f-t0)/dur
            s0=V(((BX[0]-m.root.location.x)/m.k,(BX[1]-m.root.location.y)/m.k,1.25)); sp=Quaternion((.3,.8,.5),6.0)
            if t<0: m.place(i,s0-V((0,0,.8)),Q,hide=True); continue
            if t<1: q=arc(s0,L,2.0+.55*(j%4),t); m.place(i,q,Quaternion(V((.4,.8,.3)).normalized(),(1-t)*8)@Q); 
            else:
                t2=(f-t0-dur)/7; 
                if t2<1: q=L.copy(); q.z+=.42*4*t2*(1-t2); m.place(i,q,Quaternion((1,0,0),.35*math.sin(t2*math.pi))@Q)
                else: m.place(i,L,Q)
        if f>=48: # the last little piece keels over
            e=11; L,Q=m.rest[e]; w=K((48,0),(50,1,'in2'))(f); 
        m.face.set('normal','smile',open_=.08)
        gasp=OP+19
        tr=.035*math.sin(f*2.9) if gasp<=f<BM-2 else 0
        r.set((X-2.82+tr,-1.95,K((gasp,0),(gasp+3,.32,'out2'),(gasp+7,0,'in2'))(f)),K((0,46),(gasp,40),(gasp+5,24))(f),K((gasp,0),(gasp+4,9),(BM,6),(BM+8,0))(f),0,K((gasp,1),(gasp+3,1.12),(gasp+8,.93),(BM,.93),(BM+6,1.0))(f),
              hy=K((0,16),(10,10),(gasp-1,6),(gasp+5,-16,'back'),(BM,-14),(BM+6,34,'back'))(f),hp=K((0,-8),(10,8),(gasp-5,-12),(gasp-1,-12),(gasp+4,9,'back'),(BM,7),(BM+6,2,'back'))(f),hr=K((BM+4,0),(BM+10,13,'back'))(f),
              hL=K((0,(-.55,-.85,.9)),(gasp,(-.7,-.6,.8)),(gasp+4,(-.80,-.52,2.0),'back'),(BM+4,(-.80,-.52,2.0)),(BM+14,(-.86,-.12,.8)))(f),hR=K((0,(.55,-.85,.9)),(gasp,(.7,-.6,.8)),(gasp+4,(.80,-.52,2.0),'back'),(BM+4,(.80,-.52,2.0)),(BM+14,(.86,-.12,.8)))(f),
              eye=S((0,'happy'),(gasp-6,'normal'),(gasp,'wide'),(BM+3,'normal'),(BM+16,'happy'))(f),mouth=S((0,'grin'),(gasp-6,'flat'),(gasp,'wavy'),(BM+3,'flat'),(BM+16,'grin'))(f),open_=blink(f,BM+4,BM+10),es=K((gasp,1),(gasp+4,1.22,'back'),(BM,1.2),(BM+5,1))(f),bulb=1 if (f//3)%2 or f<gasp else .1)
        hop=(1.0*math.sin((f-BM)/10*math.pi) if BM<=f<BM+10 else (.7*math.sin((f-BM-12)/9*math.pi) if BM+12<=f<BM+21 else 0)); hop=max(0,hop)
        b.set((X+.45,-1.75,hop),yaw=-38,sq=K((0,1),(5,.92),(9,1.06),(14,1),(BM-4,1),(BM-1,.8),(BM+4,1.12),(BM+10,.86),(BM+15,1.06),(BM+21,.9),(BM+26,1))(f),hy=K((0,-4),(30,-6),(BM,10))(f),hp=K((0,-10),(14,6),(26,-14),(BM-4,-14),(BM+2,8))(f),arms=K((4,20),(9,70),(24,20),(BM-1,15),(BM+4,150,'back'))(f),armf=K((0,60),(9,0))(f),mouth=K((0,.8),(30,.5),(BM-2,.5),(BM+2,2.1))(f),blink=blink(f,40,56))
        d.set(f,OP,(BX[0],BX[1],1.2),1.5,14)
        cam.frame(X-1.28,-2.0,K((0,9.3),(gasp,9.0),(gasp+5,8.4,'out2'),(90,8.6))(f),1395,elev=12,yaw=2,fstop=.42,focus=(X-1.3,-2.3,1.0),dz=shake(f,OP,.05,8))
    return up,r.anim+p.anim+b.anim+m.anim+d.anim,[]
def s11(cam,st):
    r,p,b,m=common10(cam,st); X=X9; g=Dog(7.2,sign=False); c=Burst(110,['#ff5d8f','#ffe14d','#5df2ff','#7dff9a','#ff7a1a','#ffffff'],21,.15,'conf'); TA=45; order=[0,1,2,3,4,5,6,7,8,9,10,11]
    GR=93; mx=BX[0]; my=BX[1]-1.35; dy=my-.05
    dx=K((74,-6.6),(88,mx-1.45,'lin'),(GR-3,mx-1.5),(GR,mx-1.12,'out2'),(98,mx-1.1),(103,mx-.7,'in2'),(124,mx+6.2,'lin'))
    dx.k[0]=(74,mx-6.2,dx.k[0][2])
    def up(f):
        p.set(BOXM(),bite=True,goo=True,open_=205)
        for j,i in enumerate(order):
            t0=2+j*3.3; t=(f-t0)/7; e,home,half=m.parts[i]; L,Q=m.rest[i]
            if t<=0: m.place(i,L,Q)
            elif t<1: u=E_['io'](t); m.place(i,arc(L,home,1.5 if i<4 else .9,u),Q.slerp(Quaternion(),u))
            else: 
                u=f-t0-7; m.place(i,home+V((0,0,.10*math.exp(-u*.5)*math.cos(u*1.4))),Quaternion())
        live=f>=TA
        if f<GR:
            hop=max(0,.75*math.sin((f-TA)/11*math.pi)) if TA<=f<TA+11 else (max(0,.35*math.sin((f-TA-14)/8*math.pi)) if TA+14<=f<TA+22 else 0); sq=K((TA-3,1),(TA,.82),(TA+4,1.12),(TA+11,.84),(TA+16,1.04),(TA+22,1))(f)
            m.root.location=(mx,my,hop); m.root.scale=(m.k/math.sqrt(sq),m.k/math.sqrt(sq),m.k*sq); m.root.rotation_euler=(0,0,R(K((TA,0),(TA+11,360),(84,360),(90,330))(f)))
        if live and f<GR+30:
            wv=math.sin(f*.7); e=m.parts[6][0]; e.rotation_quaternion=Quaternion((0,1,0),R(-150+24*wv)); e=m.parts[5][0]; e.rotation_quaternion=Quaternion((0,1,0),R(18+8*wv))
        m.face.set('happy' if live and f<GR else ('wide' if f>=GR else 'normal'),'smile',open_=1 if live else .08)
        # hero
        jp=max(0,.4*math.sin((f-TA-3)/10*math.pi)) if TA+3<=f<TA+13 else 0; jp+=max(0,.3*math.sin((f-TA-17)/9*math.pi)) if TA+17<=f<TA+26 else 0
        cheer=K((TA-2,0),(TA+3,1,'back'),(GR-2,1),(GR+4,.0))(f); hd=K((GR+2,0),(GR+7,1,'back'))(f); base=lambda s: mix(mix((s*.86,-.12,.72),(s*1.15,-.35,2.15+.08*math.sin(f*.8)),cheer),(s*.80,-.52,2.05),hd)
        r.set((X-2.82,-1.95,jp),K((0,24),(GR,20))(f),0,0,1-.0*jp,hy=K((0,16),(TA,14),(74,14),(82,-24),(GR,8),(103,26),(107,26),(111,-14,'back'))(f),hp=K((0,-6),(TA-2,-2),(TA+4,4),(GR,-2),(107,-2),(111,6,'back'))(f),hr=(6*math.sin(f*.42) if TA<=f<GR else 0),
              hL=tuple(base(-1)),hR=tuple(base(1)),eye=S((0,'normal'),(20,'wide'),(TA,'heart'),(GR,'wide'))(f),mouth=S((0,'flat'),(20,'o'),(TA,'grin'),(GR,'o'),(111,'wavy'))(f),open_=blink(f,10),es=1+(.10*math.sin(f*.84) if TA<=f<GR else 0)+K((GR,0),(GR+4,.2,'back'))(f),bulb=1 if (f//5)%2 else .3)
        hb=max(0,.7*math.sin((f-TA)/10*math.pi)) if TA<=f<TA+10 else (max(0,.6*math.sin((f-TA-12)/10*math.pi)) if TA+12<=f<TA+22 else (max(0,.5*math.sin((f-TA-24)/9*math.pi)) if TA+24<=f<TA+33 else 0))
        b.set((X+.45,-1.75,hb),yaw=-38,sq=K((TA-4,1),(TA-1,.84),(TA+4,1.1),(TA+10,.88),(TA+15,1.06),(TA+22,.9),(TA+28,1))(f),hy=K((0,-6),(TA,8),(GR,-8),(108,34))(f),hp=K((0,-12),(TA,6),(GR,-8))(f),arms=K((0,20),(6,60),(38,60),(TA+3,150,'back'),(84,150),(GR+4,60))(f)+10*math.sin(f*.8),armf=K((0,30),(TA-4,30),(TA,0))(f),mouth=K((0,.8),(TA,2.0),(GR,2.0),(GR+3,1.2))(f),blink=blink(f,20,GR+8))
        # the dog returns
        run=(f-74)*.95 if f<88 or f>98 else 0; hpd=K((74,2),(88,-4),(GR,-2),(97,14,'back'))(f); jaw=K((86,0),(GR-2,40,'out2'),(GR,16,'in2'))(f); hz=K((GR,.0),(97,.14,'back'))(f)
        g.set((dx(f),dy,0),0,run,hp=hpd,jaw=jaw,wag=30*math.sin(f*1.1),hz=hz,amp=.05 if run else .012,ear=10*math.sin(f*.9) if run else 0)
        if f>=GR:
            H=T(dx(f),dy,1.0+hz)@Matrix.Rotation(R(-hpd),4,'Y'); M=H@T(1.12,0,-.72)@Rz(-30)@Ry(5*math.sin(f*.9)); l,q,_=M.decompose(); m.root.location=l; m.root.rotation_euler=q.to_euler(); m.root.scale=(m.k,)*3
        c.set(f,TA,(X-1.2,-2.4,1.2),3.1,40,.42)
        cam.frame(X-1.28,-2.0,K((0,8.6),(TA,8.2),(TA+6,9.1,'out2'),(120,8.8))(f),K((0,1395),(TA,1440))(f),elev=K((0,12),(TA+8,8))(f),yaw=2,fstop=.42,focus=(X-1.3,-2.8,1.0),dz=shake(f,TA,.05,8)+shake(f,GR,.05,8))
    return up,r.anim+p.anim+b.anim+m.anim+g.anim+c.anim,[]
