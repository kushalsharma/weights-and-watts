import numpy as np, subprocess, sys, os, wave, math
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import map_coordinates
os.chdir(os.path.dirname(os.path.abspath(__file__)))
FPS=24; W,H=1920,804; BAR=(1080-H)//2
rng=np.random.default_rng(1)
cache={}
def pic(n):
    if n not in cache:
        cache[n]=Image.open(f'pics/{n}.png').convert('RGB').resize((2688,1536),Image.LANCZOS)
    return cache[n]
class Cam:
    def __init__(s,cx=672,cy=384,z=1.0,x0=None,y0=None):
        s.w=1344/z; s.h=s.w*H/W
        s.x0=cx-s.w/2 if x0 is None else x0; s.y0=cy-s.h/2 if y0 is None else y0
        s.x0=min(max(s.x0,0),1344-s.w); s.y0=min(max(s.y0,0),768-s.h); s.k=W/s.w
    def scr(s,x,y): return ((x-s.x0)*s.k,(y-s.y0)*s.k)
def shot(n,cam,img=None):
    im=img if img is not None else pic(n)
    return im.resize((W,H),Image.BICUBIC,box=(cam.x0*2,cam.y0*2,(cam.x0+cam.w)*2,(cam.y0+cam.h)*2))
def clamp(v,a=0,b=1): return min(max(v,a),b)
def ease(u): u=clamp(u); return u*u*(3-2*u)
def seg(t,a,b): return clamp((t-a)/(b-a))
def mix(a,b,u): return a if u<=0 else b if u>=1 else Image.blend(a,b,u)
def warp(im,c,r,dx,dy,pinch=0.0):
    """push pixels near c by (dx,dy) in screen px, with a soft falloff"""
    a=np.array(im); cx,cy=c
    x0,x1=int(max(0,cx-2.2*r)),int(min(W,cx+2.2*r)); y0,y1=int(max(0,cy-2.2*r)),int(min(H,cy+2.2*r))
    if x1<=x0 or y1<=y0: return im
    yy,xx=np.mgrid[y0:y1,x0:x1].astype(float)
    g=np.exp(-((xx-cx)**2+(yy-cy)**2)/(r*r))
    sx=xx-dx*g+pinch*(xx-cx)*g; sy=yy-dy*g+pinch*(yy-cy)*g
    out=a.copy()
    for ch in range(3): out[y0:y1,x0:x1,ch]=map_coordinates(a[...,ch],[sy,sx],order=1,mode='nearest')
    return Image.fromarray(out)

yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
rad=((xx-W/2)/(W/2))**2+((yy-H/2)/(H/2))**2
VIG=(1-.22*np.clip(rad-.35,0,1.4))[...,None].astype(np.float32)
GRAIN=[np.repeat(np.repeat(rng.standard_normal((H//2,W//2)).astype(np.float32),2,0),2,1)[...,None]*3.2 for _ in range(7)]
def arr(im): return np.asarray(im,np.float32)
def img(a): return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
def take(im,f,cold=0.0):
    a=arr(im)*np.array([.95-.06*cold,.98-.02*cold,1.05+.04*cold],np.float32)*VIG+GRAIN[f%7]
    return img(a)
def dusk(a):
    lum=a.mean(2,keepdims=True)
    b=a*.7+lum*.3
    hi=np.clip((lum-170)/85,0,1)
    b=b*np.array([.55,.62,.82],np.float32)*(1-.45*hi)+np.array([4,6,16],np.float32)
    return b
def amber(a): return a*np.array([.78,.60,.45],np.float32)

# ---------- drawing ----------
def smooth(pts,n=14):
    p=[pts[0]]+pts+[pts[-1]]; out=[]
    for i in range(1,len(p)-2):
        p0,p1,p2,p3=map(np.array,(p[i-1],p[i],p[i+1],p[i+2]))
        for u in np.linspace(0,1,n,endpoint=False):
            out.append(.5*((2*p1)+(-p0+p2)*u+(2*p0-5*p1+4*p2-p3)*u*u+(-p0+3*p1-3*p2+p3)*u**3))
    out.append(np.array(pts[-1])); out=np.array(out,float)
    j=np.random.default_rng(int(abs(pts[0][0]*7+pts[-1][1]))).standard_normal(out.shape)
    j=(j+np.roll(j,1,0)+np.roll(j,-1,0))/3; j[0]=0
    return out+j*1.3
def stroke(layer_d,P,frac,w0,w1,col,SS):
    if frac<=0: return
    L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; end=L[-1]*min(frac,1)
    s=np.arange(0,end,.8)
    for si in s:
        x=np.interp(si,L,P[:,0]); y=np.interp(si,L,P[:,1])
        taper=min(1,(end-si)/28+.25)
        r=max(.45,(w0+(w1-w0)*si/L[-1])*taper)*SS/2
        layer_d.ellipse([x*SS-r,y*SS-r,x*SS+r,y*SS+r],fill=col)

# ---------- palm shot assets ----------
PCAM=Cam(cx=640,cy=515,z=1.12)
def S(x,y): return PCAM.scr(x,y)
MAKEUP=[[(352,648),(392,630),(428,610),(472,586)],[(392,630),(404,592),(434,572)],[(428,610),(466,616),(494,610)],[(365,642),(370,614),(360,594)]]
def make_makeup():
    SS=2; lay=Image.new('RGBA',(W*SS,H*SS),(0,0,0,0)); d=ImageDraw.Draw(lay)
    for i,poly in enumerate(MAKEUP):
        P=smooth([S(*p) for p in poly]); stroke(d,P,1,17 if i==0 else 11,5,(13,11,16,238),SS)
        r2=np.random.default_rng(i)
        for k in range(70):
            q=P[r2.integers(len(P))]+r2.normal(0,8,2); rr=r2.uniform(.6,2.4)*SS
            d.ellipse([q[0]*SS-rr,q[1]*SS-rr,q[0]*SS+rr,q[1]*SS+rr],fill=(13,11,16,170))
    return lay.resize((W,H),Image.LANCZOS).filter(ImageFilter.GaussianBlur(.8))
LINE=[ # polyline, start time, speed keys (time,fraction)
 ([(504,560),(528,542),(560,520),(588,500),(622,492),(656,466),(668,450),(704,446),(730,428)], [(43,.42),(45,.60),(47.6,.74),(48.5,.88),(49.9,1)]),
 ([(560,520),(566,490),(550,462),(556,430),(540,404),(548,372)], [(43,.30),(45,.55),(47.6,.75),(48.6,.9),(49.9,1)]),
 ([(656,466),(660,434),(682,416),(690,390),(712,372)], [(43.8,0),(45.5,.45),(47.6,.65),(49.9,1)]),
 ([(622,492),(640,520),(672,528),(692,552),(722,556)], [(47.9,0),(48.9,.45),(49.9,1)]),
 ([(730,428),(760,430),(778,408),(812,402),(836,382)], [(48.8,0),(49.9,1)]),
 ([(556,430),(580,408),(580,382),(598,360)], [(49.0,0),(49.9,1)]),
]
BASE=[smooth([S(*p) for p in l]) for l,_ in LINE]
def real_line(t,thumb):
    SS=3; x0,y0=int(S(470,330)[0]),int(S(470,330)[1]); x1,y1=int(S(870,600)[0]),int(S(870,600)[1])
    lay=Image.new('RGBA',((x1-x0)*SS,(y1-y0)*SS),(0,0,0,0)); d=ImageDraw.Draw(lay)
    for i,(P,(_,keys)) in enumerate(zip(BASE,LINE)):
        k=np.array(keys); frac=np.interp(t,k[:,0],k[:,1],left=0)
        Q=P.copy()
        Q[:,0]+=1.4*np.sin(Q[:,1]*.07+t*5)*np.linspace(0,1,len(Q)); Q[:,1]+=1.4*np.sin(Q[:,0]*.06-t*4.3)*np.linspace(0,1,len(Q))
        if thumb is not None:   # slides under the thumb like something alive
            g=np.exp(-np.sum((Q-thumb)**2,1)/(95**2))
            Q+=g[:,None]*np.array([20*math.sin(t*17),-24+8*math.cos(t*23)])
        stroke(d,Q-[x0,y0],frac,12 if i==0 else 9,4,(10,18,44,255),SS)
    lay=lay.resize((x1-x0,y1-y0),Image.LANCZOS)
    full=Image.new('RGBA',(W,H),(0,0,0,0)); full.paste(lay,(x0,y0))
    sheen=Image.new('RGBA',(W,H),(92,140,255,0)); al=full.getchannel('A')
    sheen.putalpha(al.filter(ImageFilter.GaussianBlur(5)).point(lambda v:int(min(255,v*1.1))))
    sheen.alpha_composite(full); return sheen
def make_thumb():
    im=Image.open('pics/thumbup_2.png').convert('RGB'); a=np.asarray(im,np.float32)
    green=a[...,1]-np.maximum(a[...,0],a[...,2])
    al=np.clip((38-green)/22,0,1)
    from scipy.ndimage import label
    lab,n=label(al>.5); big=np.argmax(np.bincount(lab.ravel())[1:])+1
    al*=np.asarray(Image.fromarray(((lab==big)*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)))/255
    a[...,1]=np.minimum(a[...,1],np.maximum(a[...,0],a[...,2])+4)
    a*=np.array([.80,.80,.90])   # same cold light as the palm
    rgba=np.dstack([a,al*255]).astype(np.uint8)
    # lengthen the forearm so it leaves the frame
    canvas=Image.new('RGBA',(2400,1800),(0,0,0,0)); T=Image.fromarray(rgba); ox,oy=500,200
    canvas.paste(T,(ox,oy))
    strip=T.crop((0,764,1344,767))
    bb=strip.getchannel('A').getbbox()
    if bb:
        row=T.crop((bb[0],764,bb[2],766))
        for k in range(0,900,2): canvas.alpha_composite(row,(ox+bb[0]+int(k*.78),oy+765+k))
    tip=np.where(al>.5); i=np.argmin(tip[0]); tx,ty=tip[1][i]+ox,tip[0][i]+oy+28
    ang=-104
    rot=canvas.rotate(ang,resample=Image.BICUBIC,center=(float(tx),float(ty)),expand=False)
    s=1.14
    rot=rot.resize((int(2400*s),int(1800*s)),Image.LANCZOS)
    return rot,(tx*s,ty*s)
def watch_hand(im,c,r,ang,col=(150,30,25),w=4):
    d=ImageDraw.Draw(im); a=math.radians(ang-90)
    d.line([(c[0]-math.cos(a)*r*.2,c[1]-math.sin(a)*r*.2),(c[0]+math.cos(a)*r,c[1]+math.sin(a)*r)],fill=col,width=w)
    d.ellipse([c[0]-5,c[1]-5,c[0]+5,c[1]+5],fill=col)

# lip movement from Maya's line
def envelope(f):
    w=wave.open(f); x=np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float).reshape(-1,w.getnchannels()).mean(1); sr=w.getframerate()
    return lambda t: np.sqrt(np.mean(x[int(max(t,0)*sr):int(max(t+1/24,0)*sr)]**2+1e-9)) if 0<=t<len(x)/sr-.05 else 0
MIXENV=envelope('audio/mix.wav'); MAYAENV=envelope('audio/maya_Everly.wav')

def impact(im,inv):
    g=arr(im.convert('L')); th=np.percentile(g,58)
    b=(g>th)*255.0
    if inv: b=255-b
    yy_,xx_=yy-H/2,xx-W/2; ang=np.arctan2(yy_,xx_); r=np.hypot(xx_,yy_)
    lines=(np.sin(ang*91+3*np.sin(ang*17))>.82)&(r>330)
    b[lines]=0 if not inv else 255
    return img(np.repeat(b[...,None],3,2))

MAKE=None; THUMB=None
def frame(f):
    global MAKE,THUMB
    t=f/FPS
    if t<4.6:      # S1 joined hands
        u=t/4.6; c=Cam(x0=62+22*u+2*math.sin(t*1.7),y0=130+4*u+1.5*math.sin(t*2.3),z=1.05+.04*u)
        base=pic('hands_3').copy(); k=int(max(0,math.floor(t-.35)+1))
        watch_hand(base,(651*2,201*2),62,150+6*k)
        im=shot(None,c,base)
        grip=ease(seg(t,1.2,1.4))*(1-.55*ease(seg(t,3.15,3.8)))
        if grip>0:
            im=warp(im,c.scr(680,515),170,0,0,pinch=.075*grip)
        if 3.2<t<4.2: im=warp(im,c.scr(722,520),55,2.5*math.sin(t*55),2*math.sin(t*47))
        return take(im,f)
    if t<7.0:      # S2 profile
        u=seg(t,4.6,7); c=Cam(cx=700,cy=268-4*u,z=1.40+.05*u); im=shot('profile_2',c)
        blur=im.filter(ImageFilter.GaussianBlur(7))
        ex,ey=c.scr(650,215); rf=.5+.5*ease(seg(t,4.6,5.3))
        near=np.clip(1.5-np.hypot((xx-ex)/430,(yy-ey)/500),0,1)
        far=1-near
        m=near*rf+far*(1-rf)
        im=Image.composite(im,blur,img(m*255).convert('L'))
        if 5.8<t<5.93:  # blink
            d=ImageDraw.Draw(im); x,y=c.scr(608,177); d.ellipse([x-17,y-9,x+17,y+9],fill=(150,112,96)); d.line([(x-17,y+3),(x+16,y+4)],fill=(40,24,24),width=5)
        if t>6.4: im=warp(im,c.scr(608,182),70,-3*ease(seg(t,6.4,6.8)),10*ease(seg(t,6.4,6.8)))
        return take(im,f)
    if t<9.5:      # S3 elbow
        u=seg(t,7,9.5); c=Cam(cx=690+14*u,cy=395,z=1.08+.09*u); im=shot('elbow_1',c)
        pulse=math.exp(-((t-8.4)/.09)**2)+.7*math.exp(-((t-8.65)/.09)**2)
        if pulse>.02: im=warp(im,c.scr(690,420),150,0,0,pinch=-.05*pulse)
        return take(im,f)
    if t<11.0:     # S4 face looking down
        u=seg(t,9.5,11); c=Cam(cx=672,cy=356+10*u,z=1.03+.07*u); im=shot('face_down_2',c)
        g=ease(seg(t,10.1,10.5))
        if g>0: im=warp(im,c.scr(690,610),55,0,9*g)
        d=ImageDraw.Draw(im)
        for ex,ey in ((590,330),(815,262)):
            x,y=c.scr(ex+2*math.sin(t*31),ey+1.5*math.sin(t*23)); d.ellipse([x-6,y-6,x+6,y+6],fill=(236,240,255))
        return take(im,f)
    if t<14.5:     # S5 the slip
        def hands(name,x0,y0,push,drift):
            c=Cam(x0=x0,y0=y0,z=1.05); im=shot(name,c)
            if push: im=warp(im,c.scr(*drift),260,push,-push*.25)
            return im
        a=lambda: hands('hands_3',64,130,34*ease(seg(t,11.0,11.75)),(840,430))
        b=lambda: hands('slip_1',0,45,-38+78*ease(seg(t,11.6,12.65)),(850,450))
        e=lambda: hands('apart_3',0,93,-44+70*ease(seg(t,12.4,13.9)),(1020,520))
        if t<11.62: im=a()
        elif t<11.75: im=mix(a(),b(),seg(t,11.62,11.75))
        elif t<12.42: im=b()
        elif t<12.58: im=mix(b(),e(),ease(seg(t,12.42,12.58)))
        else:
            im=e(); rf=ease(seg(t,12.8,13.6))
            if rf>0:
                blur=im.filter(ImageFilter.GaussianBlur(9*rf))
                c=Cam(x0=0,y0=93,z=1.05); gx,_=c.scr(740,400)
                m=np.clip(1.6-np.abs(xx-gx)/360,0,1)
                im=Image.composite(im,blur,img(m*255).convert('L'))
                im=img(arr(im)*(1+.10*rf*np.exp(-((xx-gx)/260)**2))[...,None])
        return take(im,f)
    if t<16.2:     # S6 turn
        u=seg(t,14.5,16.2)
        ca=Cam(cx=672-20*ease(seg(t,14.9,15.4)),cy=330,z=1.10); cb=Cam(cx=640+40*ease(seg(t,15.15,15.7)),cy=318,z=1.12+.07*seg(t,15.4,16.2))
        a=shot('face_down_2',ca); b=shot('face_turn_2',cb)
        if t<15.12: im=a
        elif t<15.38:
            v=seg(t,15.12,15.38); src=a if v<.5 else b
            s=arr(src); k=int(110*math.sin(math.pi*v))
            acc=sum(np.roll(s,i*k//6,1) for i in range(6))/6; im=img(acc)
        else: im=b
        return take(im,f)
    if t<18.0:     # S7 over the shoulder
        if t<17.25:
            v=ease(seg(t,16.2,16.5)); c=Cam(cx=560+130*v,cy=330,z=1.12+.03*seg(t,16.5,17.25)); im=shot('ots_2',c)
            if v<1:
                s=arr(im); k=int(240*(1-v)); im=img(sum(np.roll(s,i*k//7,1) for i in range(7))/7)
            else:
                st=sum(math.exp(-((t-s_)/.1)**2) for s_ in (16.55,17.15))
                im=warp(im,c.scr(990,330),330,16*seg(t,16.5,17.25),5*st)
        elif t<17.7:
            c=Cam(cx=672,cy=318,z=1.28+.03*seg(t,17.25,17.7)); im=shot('face_turn_2',c)
            im=warp(im,c.scr(690,420),420,0,9*ease(seg(t,17.45,17.65)))
        else:
            c=Cam(cx=560,cy=330,z=1.2); im=shot('reach_2',c)
            im=warp(im,c.scr(660,305),150,-70*(1-ease(seg(t,17.75,18.0))),45*(1-ease(seg(t,17.75,18.0))))
        return take(im,f)
    if t<19.0:     # S8 reach
        u=ease(seg(t,18,19)); c=Cam(cx=600+90*u,cy=325,z=1.14+.12*u); im=shot('reach_2',c)
        im=warp(im,c.scr(720,350),120,26*u,-4*u)
        return take(im,f)
    if t<19.7:     # S9 lunge
        u=seg(t,19,19.5)**2; c=Cam(cx=672-110*u,cy=370-20*u,z=1.0+.55*u); im=shot('lunge_2',c)
        im=img(arr(im.rotate(-4*u,resample=Image.BICUBIC)))
        if 19.375<=t<19.46: return impact(im,False)
        if 19.46<=t<19.55: return impact(im,True)
        return take(im,f)
    if t<20.375:   # S10 plea
        u=seg(t,19.7,20.4); sh=3.5*math.sin(t*71)*(1 if t>19.85 else 0)
        c=Cam(cx=672+sh,cy=385+sh*.5,z=1.04+.14*u); return take(shot('face_plea_1',c),f)
    if t<21.5:     # S11 fence
        if t<20.46: c=Cam(cx=672,cy=372,z=1.1); return impact(shot('fence_back_2',c),t<20.42)
        d=t-20.46; k=math.exp(-d*3.2)
        c=Cam(cx=672+24*k*math.sin(d*61),cy=372+20*k*math.sin(d*47),z=1.22-.1*ease(d/.5))
        im=shot('fence_back_2',c)
        a=np.array(im)
        # ripple through the wire at both sides
        side=np.clip((np.abs(xx-W/2)-380)/260,0,1)
        sx=xx+side*16*k*np.sin(yy/38-d*38); sy=yy+side*10*k*np.sin(xx/52-d*31)
        a=np.dstack([map_coordinates(a[...,ch],[sy,sx],order=1,mode='nearest') for ch in range(3)])
        im=Image.fromarray(a).rotate(5.5,resample=Image.BICUBIC,center=(W/2,H/2))
        im=im.resize((int(W*1.2),int(H*1.2)),Image.BICUBIC).crop((192,80,192+W,80+H))
        return take(im,f)
    if t<22.2:     # S12 empty hand
        c=Cam(cx=720,cy=330,z=1.16+.02*seg(t,21.5,22.2)); im=shot('empty_3',c)
        k=math.exp(-(t-21.5)*4); im=warp(im,c.scr(1150,430),120,3*k*math.sin(t*40),0)
        return take(im,f)
    if t<23.0:     # S13 cut, lights on
        c=Cam(cx=672,cy=372,z=1.03); a=arr(shot('seton_3',c))
        n=sum(t>=s for s in (22.55,22.69,22.83))
        dk=dusk(a)*.85
        regions=[np.clip(1.6-xx/(W*.5),0,1),np.clip(1.6-(W-xx)/(W*.5),0,1),np.ones_like(xx)]
        m=np.zeros_like(xx)
        for i in range(n): m=np.maximum(m,regions[i])
        out=dk*(1-m[...,None])+a*1.05*m[...,None]
        fl=sum(math.exp(-max(0,t-s)*18) for s in (22.55,22.69,22.83) if t>=s)
        return img(out+fl*38)
    if t<35.0:     # S14 locked two-shot
        c=Cam(cx=672,cy=350,z=1.06)
        A=lambda n: shot(n,c)
        def dab(talk=False):
            im=A('two_dab_1')
            if talk:
                tk=A('two_talk_1'); m=Image.new('L',(W,H),0); d=ImageDraw.Draw(m)
                x0,y0=c.scr(770,165); x1,y1=c.scr(905,335); d.ellipse([x0,y0,x1,y1],fill=255)
                im=Image.composite(tk,im,m.filter(ImageFilter.GaussianBlur(9)))
            return im
        if t<23.55: im=A('two_start_1')
        elif t<23.85:  # she pushes off
            im=warp(A('two_start_1'),c.scr(1100,420),330,-55*ease(seg(t,23.55,23.85)),0)
        elif t<24.1: im=mix(warp(A('two_start_1'),c.scr(1100,420),330,-55,0),A('two_a_1'),seg(t,23.85,24.1))
        elif t<25.35:  # steps in
            u=seg(t,24.1,25.35); bob=abs(math.sin(u*math.pi*3))*9
            im=warp(A('two_a_1'),c.scr(915,430),230,40*(1-ease(u)),-bob)
        elif t<25.55: im=mix(A('two_a_1'),dab(),seg(t,25.35,25.55))
        elif t<28.95 or 30.75<=t<32.45:
            talk = 27.0<=t<28.7 and MAYAENV(t-27.0+.05)>1400
            im=dab(talk)
            taps=(25.65,25.98,26.34,26.7,30.85,31.2,31.55,31.95)
            p=sum(math.exp(-((t-s-.03)/.07)**2) for s in taps)
            if p>.02: im=warp(im,c.scr(628,262),52,-13*p,-2*p)
        elif t<30.75:
            base=pic('two_sponge_1').copy(); d=ImageDraw.Draw(base)
            def E(cx_,cy_,rx,ry,col): d.ellipse([(cx_-rx)*2,(cy_-ry)*2,(cx_+rx)*2,(cy_+ry)*2],fill=col)
            for x,y,rx,ry in [(754,284,10,18),(758,298,9,10),(749,272,8,9),(762,283,6,8),(745,293,4,5),(765,303,3,4)]: E(x,y,rx,ry,(9,9,14))
            E(750,276,3,2,(190,200,230)); E(756,292,2,3,(150,160,200))
            im=shot(None,c,base)
            if t<29.15: im=mix(dab(),im,seg(t,28.95,29.15))
        else: im=A('two_a_1')
        if 28.95<=t and 32.45<=t<32.65: im=mix(dab(),A('two_a_1'),seg(t,32.45,32.65))
        if t>=33.1:
            g=ease(seg(t,33.1,33.6)); im=warp(im,c.scr(545,150),95,0,11*g)   # his eyes drop
        return img(arr(im)*1.02)
    if t<37.4:     # S15 reset wide
        u=seg(t,35,37.4); c=Cam(cx=640+40*u,cy=360,z=1.12-.06*u); im=shot('setwide_2',c)
        return img(arr(im)*1.02)
    if t<39.0:     # S16 Maya on her mark
        u=ease(seg(t,37.4,38.4)); c=Cam(cx=560+130*u,cy=340,z=1.17)
        bob=abs(math.sin(seg(t,37.4,38.3)*math.pi*3))*10*(1-seg(t,38.0,38.4))
        c=Cam(cx=560+130*u,cy=340+bob/1.6,z=1.17); im=shot('mark_2',c)
        w_=math.sin(max(0,t-38.4)*14)*math.exp(-max(0,t-38.4)*3)
        im=warp(im,c.scr(568,445),75,0,10*w_)
        return img(arr(im)*1.02)
    if t<41.6:     # S17 lights out
        c=Cam(cx=672,cy=278,z=1.42)
        a=arr(shot('leolit_3',c))
        if t>=40.95: a=arr(mix(shot('leolit_3',c),shot('leodown_3',c),seg(t,40.95,41.15)))
        if t<39.0+0: out=a
        elif t<39.4: out=a*np.array([.80,.72,.62],np.float32)
        elif t<39.8: out=amber(a)*.72
        else:
            v=ease(seg(t,39.8,40.35)); out=dusk(a)*(0.8+.42*v)
            out=arr(take(img(out),f))
        return img(out)
    if t<43.0:     # S18 hand opens
        ca=Cam(x0=202,y0=189,z=1.2); cb=Cam(x0=142,y0=103,z=1.2)
        a=shot('fist_2',ca); cur=math.sin(seg(t,41.7,42.15)*math.pi*2)
        a=warp(a,ca.scr(830,490),130,9*cur,-7*cur)
        b=shot('open_2',cb); b=warp(b,cb.scr(800,540),160,16*(1-ease(seg(t,42.2,42.8))),-34*(1-ease(seg(t,42.2,42.8))))
        im=mix(a,b,seg(t,42.18,42.42))
        return take(img(arr(im)*np.array([.86,.9,.98],np.float32)),f,.4)
    if t<49.86:    # S19 palm, locked
        if MAKE is None:
            MAKE=make_makeup(); THUMB=make_thumb()
        base=pic('palm_1')
        im=shot(None,PCAM,base)
        im=img(arr(im)*np.array([.84,.88,.99],np.float32)).convert('RGBA')
        im.alpha_composite(MAKE)
        # thumb path (screen coordinates of its tip)
        th=None
        if t>=45.0:
            keys=[(45.0,-420,150),(45.9,*S(520,425)),(46.6,*S(535,435)),(47.2,*S(528,445)),(47.6,*S(548,458)),(48.34,*S(558,468)),(49.3,*S(728,520)),(49.62,*S(700,610)),(49.9,*S(660,640))]
            k=np.array(keys)
            i=min(max(np.searchsorted(k[:,0],t)-1,0),len(k)-2); u=ease((t-k[i,0])/(k[i+1,0]-k[i,0]))
            th=k[i,1:]*(1-u)+k[i+1,1:]*u
            if t<47.55: th=th+np.array([2.5*math.sin(t*29),3*math.sin(t*37)])
        touching = th is not None and 47.6<=t<49.35
        im.alpha_composite(real_line(t,th if touching else None))
        im=im.convert('RGB')
        watch_hand(im,PCAM.scr(268,704),64,205,(140,28,24),5)   # stopped
        if th is not None:
            T,(tx,ty)=THUMB
            lift=1-ease(seg(t,47.1,47.6)) + ease(seg(t,49.3,49.62))
            ox,oy=int(th[0]-tx),int(th[1]-ty-12*lift)
            sh=Image.new('L',(W,H),0); sh.paste(T.getchannel('A'),(ox+int(8+46*lift),oy+int(14+62*lift)))
            sh=sh.filter(ImageFilter.GaussianBlur(6+14*lift)).point(lambda v:int(v*.42))
            im=Image.composite(Image.new('RGB',(W,H),(12,14,30)),im,sh)
            im.paste(T,(ox,oy),T)
        return take(im,f,.5)
    return Image.new('RGB',(W,H),(0,0,0))

def full(f):
    c=np.zeros((1080,1920,3),np.uint8); c[BAR:BAR+H]=np.asarray(frame(f).convert('RGB')); return c
if __name__=='__main__':
    if sys.argv[1]=='stills':
        ts=[float(x) for x in sys.argv[3:]]
        sheet=Image.new('RGB',(640*3,268*((len(ts)+2)//3)))
        for i,t in enumerate(ts):
            fr=frame(int(round(t*FPS))).resize((640,268)); d=ImageDraw.Draw(fr); d.rectangle([0,0,44,13],fill=(0,0,0)); d.text((3,1),f'{t}',fill=(255,255,0))
            sheet.paste(fr,((i%3)*640,(i//3)*268))
        sheet.save(sys.argv[2])
    else:
        from multiprocessing import Pool
        ff=subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r','24','-i','-','-i','audio/mix.wav','-c:v','libx264','-pix_fmt','yuv420p','-crf','18','-preset','medium','-c:a','aac','-b:a','192k','-t','50',sys.argv[1]],stdin=subprocess.PIPE)
        with Pool(8) as p:
            for fr in p.imap(full,range(1200),chunksize=4): ff.stdin.write(fr.tobytes())
        ff.stdin.close(); ff.wait()
