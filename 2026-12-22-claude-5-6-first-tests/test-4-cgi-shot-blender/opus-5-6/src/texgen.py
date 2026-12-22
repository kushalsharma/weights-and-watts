"""Procedural textures, all synthesised with numpy (no assets)."""
import numpy as np, os
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw, ImageFilter
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'textures'); os.makedirs(OUT,exist_ok=True)

def spec(shape,beta,seed,ax=1.0,ay=1.0,lo=0.0,hi=1e9):
    """tileable spectral noise; ax/ay>1 stretch features along that axis"""
    r=np.random.default_rng(seed); h,w=shape
    fy=np.fft.fftfreq(h)[:,None]*h*ay; fx=np.fft.rfftfreq(w)[None]*w*ax*(h/w)
    f=np.hypot(fx,fy); f[0,0]=1
    a=f**-beta; a[(f<lo)|(f>hi)]=0; a[0,0]=0
    n=np.fft.irfft2(a*np.fft.rfft2(r.standard_normal(shape)),s=shape)
    lo_,hi_=np.percentile(n,[0.5,99.5]); return np.clip((n-lo_)/(hi_-lo_),0,1).astype(np.float32)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def mix(a,b,t): t=t[...,None] if np.ndim(a)!=np.ndim(t) or np.ndim(b)!=np.ndim(t) else t; return a*(1-t)+b*t
def C(*c): return np.array(c,np.float32)
def lin2s(x): x=np.clip(x,0,1); return np.where(x<=.0031308,12.92*x,1.055*x**(1/2.4)-.055)
def save(n,a,srgb=False):
    if srgb: a=lin2s(a)
    Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(f'{OUT}/{n}.png')
def save16(n,a): Image.fromarray((np.clip(a,0,1)*65535).astype(np.uint16)).save(f'{OUT}/{n}.png')
def worley(shape,n,seed,ax=1.0,k=2):
    r=np.random.default_rng(seed); h,w=shape; p=r.random((n,2))*[h,w]
    P=np.concatenate([p+[i*h,j*w] for i in(-1,0,1) for j in(-1,0,1)]); P[:,1]/=ax
    yy,xx=np.mgrid[0:h,0:w]; d,i=cKDTree(P).query(np.stack([yy.ravel(),xx.ravel()/ax],1),k=k,workers=-1)
    return d.reshape(h,w,k).astype(np.float32),(i.reshape(h*w,k)[:,0]%n).reshape(h,w)

def sill():
    S=(1024,4096); H,W=S; y=np.linspace(0,1,H)[:,None]
    warp=spec(S,1.8,1,ax=6)
    rings=.5+.5*np.sin((y*46+warp*9+spec(S,1.5,2,ax=14)*3)*2*np.pi/1.6)
    fine=spec(S,.55,3,ax=45); fine2=spec(S,.35,4,ax=70,lo=60)
    cr=spec(S,1.0,5,ax=28,lo=10); cracks=ss(.028,.0,np.abs(cr-.5))*ss(.50,.72,spec(S,1.6,6,ax=5))
    wood=.35*rings+.4*fine+.25*fine2
    board=np.exp(-((y-.60)*H/3.2)**2)*np.ones(S)                 # joint between two boards
    boardn=np.exp(-np.abs(y-.60)*H/26)*np.ones(S)
    loss=.50*spec(S,1.55,7,ax=2.4)+.20*spec(S,1.0,8,ax=6)+.20*fine+.16*boardn+.22*cracks+.10*spec(S,.6,9)
    paint=ss(.585,.555,loss)
    d,_=worley(S,5200,10,ax=2.6); alli=ss(2.4,.3,d[...,1]-d[...,0])*ss(.35,.62,spec(S,1.6,11,ax=2))
    paint=paint*(1-.9*alli)
    pm=paint>.5; din=ndi.distance_transform_edt(pm); dout=ndi.distance_transform_edt(~pm)
    curl=np.exp(-din/7)*pm
    height=.30+.16*wood-.30*cracks-.55*board+paint*(.17+.10*curl)+.02*spec(S,.5,12)
    dirt=np.clip(.75*np.exp(-dout/9)*(~pm)+.55*np.exp(-din/5)*pm+.6*ss(.45,.85,spec(S,1.4,13)),0,1)
    wc=mix(C(.115,.088,.066),C(.36,.31,.255),np.clip(wood*1.15-.05,0,1))
    wc=mix(wc,C(.30,.20,.12),.45*ss(.5,.9,spec(S,1.5,14,ax=5)))*(1-.8*cracks[...,None])
    pc=mix(C(.60,.595,.52),C(.46,.50,.43),spec(S,1.6,15)); pc=mix(pc,C(.50,.40,.25),.35*ss(.55,.95,spec(S,1.4,16)))
    al=mix(wc,pc,paint); al=mix(al,C(.075,.060,.042),.62*dirt)
    moss=ss(.62,.80,.55*spec(S,1.3,17)+.45*(boardn*.8+ss(.86,1,y*np.ones(S))))
    al=mix(al,mix(C(.045,.075,.018),C(.12,.17,.04),spec(S,.4,18)),moss*.85); height+=.07*moss*spec(S,.4,19)
    al*=(1-.75*board[...,None])
    save('sill_color',al,True); save16('sill_height',ndi.gaussian_filter(height,.6))
    save('sill_rough',np.clip(.80-.30*paint*(1-dirt)+.12*moss+.08*(fine-.5),.2,1))

def leaf():
    n=1024; v,u=np.mgrid[0:n,0:n]/(n-1.0); u=u*2-1; au=np.abs(u)           # v: base->tip
    mid=np.exp(-(au/(.022*(1.25-v)))**2)
    sec=np.zeros((n,n))
    for side in(-1,1):
        m=(np.sign(u)==side)|(u==0)
        for k in range(9):
            v0=.03+k*.098+(.02 if side>0 else 0); vv=v0+.40*au**1.25*(1-.35*v0)
            sec=np.maximum(sec,m*np.exp(-((v-vv)/(.0065*(1.15-au*.75)))**2)*(1-.35*au))
    d,_=worley((n,n),1500,21); ter=ss(3.2,.2,d[...,1]-d[...,0]); d2,_=worley((n,n),14000,22); qua=ss(1.6,.1,d2[...,1]-d2[...,0])
    vein=np.clip(np.maximum(np.maximum(mid,.85*sec),np.maximum(.42*ter,.18*qua)),0,1)
    sn=spec((n,n),1.5,23); mot=spec((n,n),.7,24)
    g=mix(C(.030,.105,.022),C(.075,.19,.035),.6*sn+.4*mot); g=mix(g,C(.20,.34,.10),vein*.75)
    edge=ss(.82,1.0,au); g=mix(g,C(.17,.17,.045),.35*edge*sn)
    t=mix(C(.30,.62,.055),C(.44,.72,.10),sn); t=mix(t,C(.13,.30,.035),np.clip(vein*.9,0,1))
    save('leaf_color',g,True); save('leaf_trans',t,True)
    puff=1-np.clip(ndi.gaussian_filter(np.maximum(mid,sec),14)*2.2,0,1)
    save16('leaf_height',np.clip(.35+.35*puff-.33*np.maximum(mid,sec)-.10*ter+.05*mot,0,1))

def grime():
    n=1024; S=(n,n)
    streak=spec(S,.9,31,ay=22,lo=6); streak2=spec(S,.5,32,ay=50,lo=20)
    st=ss(.50,.92,streak)*(.4+.6*streak2)
    cloud=ss(.30,.95,spec(S,1.5,33)); d,_=worley(S,900,34,k=1); r=np.random.default_rng(3)
    spots=np.clip(np.exp(-(np.abs(d[...,0]-4.5)/1.3)**2)*.7+np.exp(-(d[...,0]/3)**2)*.4,0,1)*ss(.45,.7,spec(S,1.4,35))
    speck=ss(.80,.97,spec(S,.15,36))
    save('grime',np.stack([np.clip(.45*cloud+.55*st,0,1),st,np.clip(spots+.5*speck,0,1)],-1))

def trees(name,seed,W=4096,H=1024,dens=60,hmin=.35,hmax=.9,base=.10):
    r=np.random.default_rng(seed); im=Image.new('L',(W,H),0); d=ImageDraw.Draw(im)
    def br(x,y,a,l,w,dep):
        x2,y2=x+np.cos(a)*l,y-np.sin(a)*l; d.line([x,y,x2,y2],fill=255,width=max(1,int(w)))
        if dep==0 or l<7:
            for _ in range(5):
                q=r.normal(0,l*.9+7,2); s=r.uniform(3,10); d.ellipse([x2+q[0]-s,y2+q[1]-s*.7,x2+q[0]+s,y2+q[1]+s*.7],fill=255)
            return
        for _ in range(r.integers(2,4)): br(x2,y2,a+r.normal(0,.48),l*r.uniform(.66,.86),w*.66,dep-1)
    for _ in range(dens):
        x=r.uniform(-50,W+50); h=H*r.uniform(hmin,hmax)
        if r.random()<.38:
            w=h*.17; n=int(h/9)
            for i in range(n):
                t=i/n; yy=H-t*h; ww=w*(1-t)**.85*r.uniform(.65,1.15); d.polygon([(x-ww,yy+r.uniform(0,14)),(x+ww,yy+r.uniform(0,14)),(x+2,yy-22),(x-2,yy-22)],fill=255)
        else: br(x,H,np.pi/2+r.normal(0,.07),h*.27,h*.035,6)
    a=np.asarray(im,np.float32)/255
    under=H*(1-base-.10*spec((8,W),1.4,seed+5)[0]); a=np.maximum(a,(np.arange(H)[:,None]>under[None]).astype(np.float32))
    save(name,ndi.gaussian_filter(a,1.0))
sill(); leaf(); grime(); trees('trees_near',41,dens=26,hmin=.35,hmax=.95); trees('trees_mid',42,dens=60,hmin=.3,hmax=.8,base=.2); trees('trees_far',43,dens=120,hmin=.25,hmax=.6,base=.28)
