import bpy, math, random
from mathutils import Vector, Matrix
from kit import *
X6,X7,X9=0.0,9.0,27.0
def R(d): return math.radians(d)

def world():
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; nt=w.node_tree; bg=nt.nodes['Background']
    tc=nt.nodes.new('ShaderNodeTexCoord'); sx=nt.nodes.new('ShaderNodeSeparateXYZ'); r=nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'],sx.inputs[0]); nt.links.new(sx.outputs['Z'],r.inputs['Fac'])
    cr=r.color_ramp; cr.elements[0].position=0; cr.elements[0].color=lin('#ff7fa0'); cr.elements[1].position=.62; cr.elements[1].color=lin('#141a58')
    for p,c in ((.07,'#c45ab4'),(.18,'#6a45b8'),(.36,'#2f3596')): e=cr.elements.new(p); e.color=lin(c)
    nt.links.new(r.outputs['Color'],bg.inputs['Color']); bg.inputs['Strength'].default_value=.62

def lamp(x,y=-.75):
    D=plastic('#2a2f55',rough=.35); e=empty('lamp',(x,y,0))
    cyl('l0',.3,.3,(0,0,.15),D,e,n=12,b=.04); cyl('l1',.1,4.3,(0,0,2.3),D,e,n=12); box('l2',(.7,.7,.14),(0,0,4.5),D,e,b=.04)
    box('l3',(.5,.5,.6),(0,0,4.85),glow('#ffc766',7),e,b=.06); box('l4',(.8,.8,.16),(0,0,5.22),D,e,b=.05); box('l5',(.4,.4,.16),(0,0,5.36),D,e,b=.05)
    l=bpy.data.objects.new('ll',bpy.data.lights.new('ll','POINT')); bpy.context.scene.collection.objects.link(l); l.location=(x,y-.75,4.7); l.data.energy=420; l.data.color=(1,.66,.32); l.data.shadow_soft_size=.3

def tree(x,y,h=2.2,c='#2fa866',s=1.0,seed=0):
    r=random.Random(seed); G=plastic(c,rough=.4,var=.12); e=empty('tree',(x,y,0)); e.scale=(s,)*3
    box('tr',(.42,.42,h),(0,0,h/2),plastic('#7a4a2c',rough=.6),e,b=.05); z=h
    for w in (2.2,1.9,1.4,.8):
        box('tl',(w,w,.62),(r.uniform(-.06,.06),0,z),G,e,b=.08); 
        z+=.62
    studs('ts',1,1,(0,0,z-.31),G,e)

def hedge(x0,x1,y,h=1.1,c='#279457'):
    G=plastic(c,rough=.45,var=.14); n=int(round((x1-x0)/.9)); w=(x1-x0)/n
    obj('hedge',merge([(box_data(w,.8,h+(.18 if i%2 else 0),.08),(x0+w*(i+.5),y,(h+(.18 if i%2 else 0))/2)) for i in range(n)]),G)
    studs('hs',n,1,(0.5*(x0+x1),y,h+.17),G,pitch=w)

class House:
    def __init__(s,X,num,wall,trim,door,roof,interior=False,height=6.5,win='#ffc35c',lit=True):
        s.X=X; e=empty('house%s'%num,(X,0,0)); s.e=e; WL=plastic(wall,rough=.38,var=.07); TR=plastic(trim,rough=.35); s.door=None
        hw=3.5; DW=1.35; DT=4.5
        brickwall('front',-hw,hw,0,height,0,.45,WL,holes=[(-DW,DW,0,DT),(1.75,3.05,1.5,3.5),(-2.6,-1.1,5,6),(1.1,2.6,5,6)],parent=e)
        for sx in (-1,1): brickwall('side',-hw if sx<0 else hw-.4,-hw+.4 if sx<0 else hw,0,height,.45,4.0,WL,bw=2,parent=e)
        # windows
        gw=glow(win,2.4)
        for (a,b,c,d) in ((1.75,3.05,1.5,3.5),(-2.6,-1.1,5,6),(1.1,2.6,5,6)):
            cx,cz=(a+b)/2,(c+d)/2; box('gl',(b-a,.05,d-c),(cx,.3,cz),gw,e,b=0)
            for z in (c,d): box('wf',(b-a+.3,.3,.16),(cx,-.02,z),TR,e,b=.04)
            for x in (a,b): box('wf',(.16,.26,d-c),(x,-.02,cz),TR,e,b=.04)
            box('wm',(.09,.1,d-c),(cx,.18,cz),TR,e,b=.02); box('wm',(b-a,.1,.09),(cx,.18,cz),TR,e,b=.02)
        box('wb',(1.6,.5,.35),(2.4,-.25,1.25),plastic('#8a4a2c',rough=.5),e,b=.05); fr=random.Random(num if isinstance(num,int) else 5)
        for i in range(5):
            x=1.85+.28*i; box('fl',(.24,.24,.24),(x,-.28,1.5),plastic('#2fa866',rough=.4),e,b=.05); box('fl2',(.17,.17,.17),(x,-.36,1.68+fr.uniform(-.05,.08)),plastic(fr.choice(['#ff5fa2','#ffd84d','#ff7a4a','#ffffff'])),e,b=.05)
        # door frame, step
        for sx in (-1,1): box('df',(.24,.62,DT),(sx*(DW+.05),.1,DT/2),TR,e,b=.05)
        box('df',(2*DW+.7,.7,.34),(0,.06,DT+.1),TR,e,b=.06); box('step',(3.3,1.0,.2),(0,-.48,.1),plastic('#b9b3cf',rough=.6),e,b=.05)
        box('mat',(1.7,.6,.04),(0,-.55,.22),plastic('#7a3f52',rough=.9,coat=0),e,b=.015)
        # canopy + lamp
        box('can',(3.4,1.0,.18),(0,-.32,DT+.42),plastic(roof,rough=.35),e,b=.05); studs('cs',6,2,(0,-.32,DT+.51),plastic(roof,rough=.35),e)
        # door (hinge right, swings in)
        s.hinge=empty('hinge',(DW-.07,.12,.2),e); DM=plastic(door,rough=.3); w=2*DW-.18; h=DT-.26
        box('door',(w,.16,h),(-w/2,0,h/2),DM,s.hinge,b=.04)
        for zz in (.27,.72):
            for xx in (.28,.72): box('dp',(w*.36,.06,h*.34),(-w*xx,-.08,h*zz),plastic(door,rough=.25,coat=.5),s.hinge,b=.025)
        box('knob',(.2,.2,.2),(-w+.24,-.16,h*.47),plastic('#ffc928',metal=.8,rough=.2),s.hinge,b=.06); box('slot',(.6,.05,.13),(-w/2,-.1,h*.5),plastic('#ffc928',metal=.8,rough=.25),s.hinge,b=.02)
        # number plaque + bell
        if num is not None:
            pq=empty('pq',(-2.35,-.02,3.72),e); box('pq0',(1.3,.16,1.3),(0,-.04,0),plastic('#20244f'),pq,b=.05)
            s.pm=glow_obj('plq%s'%num,'#fff0c4',1.55); s.plaque=box('pq1',(1.12,.12,1.12),(0,-.12,0),s.pm,pq,b=.05); s.plaque.color=(1,1,1,1)
            text3d('pqn',str(num),.86,plastic('#20244f',rough=.4),(0,-.18,0),pq,stroke=.29,depth=.05)
            be=empty('bell',(-1.88,-.02,1.75),e); box('be',(.4,.12,.56),(0,-.03,0),plastic(trim),be,b=.04); s.bell=cyl('bb',.14,.12,(0,-.12,0),glow('#ff8a3c',2.2),be,'Y',n=18,b=.03)
        # roof
        RM=plastic(roof,rough=.35,var=.06); z=height
        for i,(ww,dd) in enumerate(((7.8,5.2),(6.8,4.2),(5.8,3.2),(4.6,2.2))):
            box('rf',(ww,dd,.6),(0,2.2,z+.3),RM,e,b=.08); studs('rs',int(ww/.6),2,(0,2.2-dd/2+.42,z+.6),RM,e,pitch=.55); z+=.6
        box('chim',(.8,.8,1.8),(2.0,2.4,z),plastic('#b5563c',var=.1),e,b=.06)
        # interior
        if interior:
            IW=plastic(interior,rough=.7,coat=0); 
            box('ib',(5.6,.1,5.5),(0,3.4,2.7),IW,e,b=0); box('ifl',(6,3.4,.1),(0,1.9,.15),plastic('#a8643c',rough=.5),e,b=0); box('ic',(6,3.4,.1),(0,1.9,5.0),IW,e,b=0)
            for sx in (-1,1): box('is',(.1,3.2,5.5),(sx*2.7,1.9,2.7),IW,e,b=0)
            for i in range(9): box('str',(.22,.02,5),(-2.4+.6*i,3.33,2.6),plastic('#2c97b5',rough=.8,coat=0) if interior!='#ffb35c' else plastic('#ff9a3c',rough=.8,coat=0),e,b=0)
            box('pic',(1.0,.08,.8),(-.5,3.28,3.4),plastic('#7a3f2a'),e,b=.03); box('pic2',(.8,.06,.6),(-.5,3.24,3.4),plastic('#5dc8ff'),e,b=.01)
            s.il=bpy.data.objects.new('il',bpy.data.lights.new('il','POINT')); bpy.context.scene.collection.objects.link(s.il); s.il.location=(X-.3,1.6,4.2); s.il.data.energy=420; s.il.data.color=(1,.74,.42); s.il.data.shadow_soft_size=.35
        box('pot',(.6,.6,.5),(2.45,-.8,.25),plastic('#d9603b',rough=.5),e,b=.06); box('pl',(.75,.75,.6),(2.45,-.8,.78),plastic('#2fa866',rough=.4),e,b=.1); box('pl2',(.45,.45,.4),(2.45,-.8,1.2),plastic('#38bd76',rough=.4),e,b=.08)
    def open(s,deg): s.hinge.rotation_euler=(0,0,R(-deg))

def build(moon=(8,40,17),moonr=4.0):
    world(); r=random.Random(7)
    A=(-20,46)
    # pavement slabs, kerb, road, grass
    obj('pave',merge([(box_data(1.98/1,1.36,.2,.04,2),(x+1,y,-.1)) for x in range(A[0],A[1],2) for y in (-.7,-2.1,-3.5)]),plastic('#8f8bb0',rough=.45,var=.10))
    obj('kerb',merge([(box_data(1.47,.4,.26,.05,2),(A[0]+1.5*i+.75,-4.4,-.11)) for i in range(44)]),plastic('#d6d0ea',rough=.5,var=.05))
    rd=plastic('#3a3c66',rough=.28,coat=.5); box('road',(80,16,.2),(12,-12.6,-.32),rd,b=0); studs('rst',132,9,(13,-6.7,-.22),rd)
    obj('dash',merge([(box_data(1.4,.3,.04,.015,2),(A[0]+3*i,-9.6,-.2)) for i in range(24)]),plastic('#ffe9a8',rough=.5))
    gr=plastic('#2c8f5a',rough=.4); box('grass',(90,40,.2),(12,20,-.1),gr,b=0)
    s={}
    s[5]=House(-9,5,'#3f7fd6','#f4efe2','#ffb52e','#30408f')
    s[6]=House(X6,6,'#d8433f','#f7e6cf','#5a3aa8','#4a2f7d',interior='#ffb35c')
    s[7]=House(X7,7,'#4aa86a','#fff6e2','#1f9b8c','#a8452f')
    s[9]=House(X9,9,'#ffc23d','#fffaf0','#3568e0','#7b46c9',interior='#1f7f9c')
    s[10]=House(X9+9,10,'#58b368','#f7f3e2','#d8433f','#37517d')
    # park at plot 8
    studs('pgs',18,6,(18,2.0,0),gr); hedge(13.3,22.9,.9,.9)
    for i,(x,y,sc) in enumerate(((14.6,2.6,1.0),(21.7,2.8,.85),(17.4,6,1.1),(20.0,8,1.0))): tree(x,y,2.0,['#2fa866','#3bbf74'][i%2],sc,i)
    for x in (-4.5,4.5,13.3): tree(x,1.6,2.0,'#2fa866',.8,int(x)+9)
    for x in (31.5,): tree(x,1.6,2.0,'#3bbf74',.8,3)
    for x in (-4.5,4.5,13.4,21.45,31.5): lamp(x)
    # skyline
    P=[];Wn=[];P2=[]
    for i in range(64):
        x=-45+2.3*i+r.uniform(-.5,.5); h=r.choice([3,4,5,6,7.5,9]); w=r.uniform(2,3.4); y=r.uniform(22,34); (P if i%2 else P2).append((box_data(round(w,1),2.4,h,.08,2),(x,y,h/2)))
        for a in range(int(w/.6)):
            for b in range(int(h/.75)):
                if r.random()<.32: Wn.append((box_data(.26,.06,.32,0),(x-w/2+.45+a*.6,y-1.23,.6+b*.75)))
    obj('sky1',merge(P),plastic('#3a3a8c',rough=.6)); obj('sky2',merge(P2),plastic('#51429e',rough=.6)); obj('skw',merge(Wn),glow('#ffc766',2.2))
    # stars
    obj('stars',merge([(box_data(q,.05,q,0),(r.uniform(-50,80),62,r.uniform(10,75))) for q in [r.choice([.16,.22,.32]) for _ in range(420)]]),glow('#fff6d8',3.5))
    # voxel moon
    mp=[]; n=11; u=2*moonr/n
    for i in range(n):
        for j in range(n):
            x,z=(i-(n-1)/2)*u,(j-(n-1)/2)*u
            if x*x+z*z<(moonr*1.0)**2:
                crater=(i,j) in ((3,6),(4,6),(3,7),(7,3),(7,4),(6,8)); mp.append((crater,(box_data(round(u*.98,3),u,round(u*.98,3),u*.1,2),(x,.5*u if crater else 0,z))))
    m1=obj('moon',merge([p for c,p in mp if not c]),glow('#ffeeb0',1.7),moon); m2=obj('moonc',merge([p for c,p in mp if c]),glow('#ffd27a',1.15),moon); s['moon']=(m1,m2)
    # blocky clouds
    for (x,y,z,k) in ((-14,38,11,1.2),(4,36,14,1.0),(12,39,9.5,1.0),(30,37,17,1.2),(37,38,10,1.1)):
        obj('cl',merge([(box_data(w*k,1.2,h*k,.25*k,3),(x+a*k,y,z+b*k)) for a,b,w,h in ((0,0,5.5,1.1),(-.8,.9,2.6,1.1),(1.1,.7,1.9,.8))]),plastic('#6f62c4',rough=.7))
    return s

def lights(cx,cy=-1.8,key=1000,rim=950,fill=190):
    sc=bpy.context.scene.collection.objects
    def area(nm,loc,tgt,size,en,col):
        l=bpy.data.objects.new(nm,bpy.data.lights.new(nm,'AREA')); sc.link(l); l.location=loc; l.data.size=size; l.data.energy=en; l.data.color=col
        l.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); l.visible_camera=False; return l
    area('key',(cx-6,cy-9,9.5),(cx,cy,1.5),4.5,key,(.86,.90,1.0)); area('rim',(cx+6.5,cy+.4,6.5),(cx,cy,1.5),2.5,rim,(.62,.55,1.0)); area('rimL',(cx-6.5,cy+.6,5.5),(cx,cy,1.4),2.0,rim*.55,(1.0,.5,.72))
    area('fill',(cx+5,cy-10,3),(cx,cy,1.5),6,fill,(1,.82,.74))

class Burst:
    """n little blocks thrown from a point. mode dust: expand and shrink; conf: confetti with gravity."""
    def __init__(s,n,cols,seed=0,size=.16,mode='dust'):
        r=random.Random(seed); s.mode=mode; s.o=[]
        for i in range(n):
            c=cols[i%len(cols)]; k=size*r.uniform(.7,1.4)
            o=box('bst',(k,k,k) if mode=='dust' else (k,k*.35,k*.7),(0,0,0),plastic(c,rough=.5),b=k*.15); a=r.uniform(0,2*math.pi)
            s.o.append((o,Vector((math.cos(a)*r.uniform(.4,1),r.uniform(-.8,.1),math.sin(a)*.5+.35)),r.uniform(.6,1.3),Vector((r.uniform(-9,9),r.uniform(-9,9),r.uniform(-9,9))),r.uniform(0,5)))
        s.anim=[x[0] for x in s.o]; s.hide()
    def hide(s):
        for x in s.o: x[0].scale=(.001,)*3
    def set(s,f,f0,p,spread=1.6,life=18,vz=.3,floor=.05):
        t=f-f0; p=Vector(p)
        for o,d,k,rt,ph in s.o:
            if t<0 or t>life*k*(1 if s.mode=='dust' else 9): o.scale=(.001,)*3; continue
            if s.mode=='dust':
                u=min(1,t/(life*k)); e=1-(1-u)**3; o.location=p+Vector((d.x,d.y,d.z*.8+.1))*spread*e; q=(1-u)**.7*min(1,(t+1)/2); o.scale=(max(.001,q*1.6),)*3; o.rotation_euler=rt*.12*e
            else:
                x=d.x*spread*(1-math.exp(-t*.09))*k*1.2+.12*math.sin(t*.17+ph); y=d.y*spread*.5*(1-math.exp(-t*.09)); z=p.z+vz*k*10*(1-math.exp(-t*.1))-.0022*t*t*k-.012*t
                gz=max(floor,z); o.location=(p.x+x,p.y+y,gz); sp=t if z>floor else 0
                o.scale=(min(1,.3+t*.2),)*3
                if z>floor: o.rotation_euler=rt*.03*t+Vector((ph,ph,ph))
