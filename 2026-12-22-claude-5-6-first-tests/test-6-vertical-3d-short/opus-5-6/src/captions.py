"""Caption engine: chunky 3D-look words drawn from strokefont, animated per word, composited with
bloom + grade. usage: captions.py <frames_dir> <out.mp4 (video only)> [scale]"""
import sys, math, os, subprocess
import numpy as np
from PIL import Image, ImageFilter
from multiprocessing import Pool
import strokefont
from timing import TOTAL, FPS, G
WHITE=(255,255,255); YEL=(255,214,44); RED=(255,72,72); GRN=(96,232,112); CYN=(110,236,255); PNK=(255,130,176); INK=(24,18,58)
SAFE_L,SAFE_R=70,1010           # keep clear of the Shorts side buttons / edges
# (start, end, [lines]); line = [(word, colour, frame it pops in)], optional style
CAPS=[
 (G('s01',0),  G('s01',59), [[('LAST',WHITE,0),('PARCEL',YEL,4)],[('OF THE',WHITE,9),('NIGHT!',WHITE,13)]],{}),
 (G('s02',5),  G('s02',58), [[('DOOR 6.',WHITE,5)],[('EASY!',YEL,34)]],{}),
 (G('s03',28), G('s03',55), [[('NOT MINE!',RED,28)]],{'shake':1}),
 (G('s03',62), G('s03',103),[[('WRONG #1:',RED,62)],[('WRONG DOOR',WHITE,72)]],{'badge':1}),
 (G('s04',38), G('s04',117),[[('WRONG #2:',RED,38)],[('LONG DOG',YEL,50)]],{'badge':1,'long':(56,96)}),
 (G('s05',2),  G('s05',52), [[('GIVE!',WHITE,2)],[('IT!',YEL,17)],[('BACK!',RED,32)]],{'row':1,'shake':1}),
 (G('s06',14), G('s06',62), [[('WRONG #3:',RED,14)],[('ALIENS?!',GRN,24)]],{'badge':1,'y':322}),
 (G('s06',84), G('s06',119),[[('EVEN THEY',WHITE,84)],[("DON'T WANT IT!",GRN,90)]],{'y':330}),
 (G('s07',41), G('s07',59), [[('WAIT...',WHITE,41)]],{}),
 (G('s08',5),  G('s08',29), [[("IT'S A",WHITE,5),('9!',YEL,9)]],{'y':312}),
 (G('s09',30), G('s09',59), [[('THE RIGHT',WHITE,30)],[('DOOR!',GRN,36)]],{}),
 (G('s10',30), G('s10',60), [[("IT'S IN",WHITE,30)],[('PIECES!',RED,35)]],{'shake':1}),
 (G('s10',63), G('s10',89), [[("IT'S A",WHITE,63)],[('BLOCK SET!',PNK,67)]],{}),
 (G('s11',45), G('s11',90), [[('DELIVERED!',GRN,45)]],{'big':1}),
 (G('s11',94), G('s11',119),[[('NOT',WHITE,94),('AGAIN!',YEL,98)]],{}),
]
def caption_text():
    return [' '.join(w for ln in c[2] for w,_,_ in ln) for c in CAPS]
_c={}
def word(text,col,H,ss=1.0):
    """-> RGBA PIL image, and padding. H = cap height incl. stroke in px."""
    key=(text,col,round(H,1))
    if key in _c: return _c[key]
    st=.265; pl,w=strokefont.layout(text,st,.085); s=H/(1+st); pad=int(H*.30)
    W=int(w*s)+2*pad; HH=int(H*1.06)+2*pad+int(H*.12); k=2 if H>40 else 3
    yy,xx=np.mgrid[0:HH*k,0:W*k].astype(np.float32); D=np.full(yy.shape,1e9,np.float32)
    base=(pad+H-(st/2)*s)*k; r=st/2*s*k
    for p in pl:
        for (x0,y0),(x1,y1) in zip(p,p[1:]):
            ax,ay=x0*s*k+pad*k,base-y0*s*k; bx,by=x1*s*k+pad*k,base-y1*s*k; m=r+H*.22*k
            i0,i1=int(max(0,min(ay,by)-m)),int(min(D.shape[0],max(ay,by)+m)); j0,j1=int(max(0,min(ax,bx)-m)),int(min(D.shape[1],max(ax,bx)+m))
            X,Y=xx[i0:i1,j0:j1],yy[i0:i1,j0:j1]; dx,dy=bx-ax,by-ay; L=dx*dx+dy*dy+1e-6
            t=np.clip(((X-ax)*dx+(Y-ay)*dy)/L,0,1); d=np.hypot(X-ax-t*dx,Y-ay-t*dy); D[i0:i1,j0:j1]=np.minimum(D[i0:i1,j0:j1],d)
    D-=r; cov=lambda d: np.clip(.5-d/1.2,0,1)
    ow=H*.105*k; dep=int(H*.10*k)
    out=np.zeros(D.shape+(4,),np.float32)
    def over(rgb,a):
        a=a[...,None]; out[...,:3]=out[...,:3]*(1-a)+np.asarray(rgb,np.float32)*a; out[...,3:]=out[...,3:]*(1-a)+a
    # outline + extrusion silhouettes (dark), then side colour, then face
    sil=np.full(D.shape,1e9,np.float32); side=sil.copy()
    for i in range(0,dep+1,2):
        sh=np.full(D.shape,1e9,np.float32); sh[i:]=D[:D.shape[0]-i] if i else D; np.minimum(side,sh,out=side)
    sil=side-ow; over(INK,cov(sil)); over([c*.52 for c in col],cov(side))
    g=np.clip((yy/k-pad)/H,0,1)[...,None]; face=np.asarray(col,np.float32)*(1.0-.16*g)
    over(face,cov(D)); hl=np.clip((-D/r-.30)/.25,0,1)*np.clip(1-(np.roll(D,int(-H*.05*k),0)-D)/(H*.03*k)*-1,0,1)
    over(WHITE,np.clip(cov(D+r*.45)*np.clip(1-g[...,0]*1.7,0,1)*.30,0,1))
    a=np.clip(out[...,3:],1e-4,1); im=np.concatenate([np.clip(out[...,:3]/a,0,255),out[...,3:]*255],-1).astype(np.uint8)
    im=Image.fromarray(im,'RGBA').resize((W,HH),Image.LANCZOS); _c[key]=(im,pad,w*s); return _c[key]
def width(text,H): st=.265; return strokefont.layout(text,st,.085)[1]*H/(1+st)
def pop(t):
    if t<0: return 0
    if t>=9: return 1
    u=t/9; c=1.75; return max(.05,1+(c+1)*(u-1)**3+c*(u-1)**2)
def draw(im,f,sc=1.0):
    for a,b,lines,o in CAPS:
        if not a<=f<=b: continue
        g0=a-lines[0][0][2]; lf=f-g0; W,Hh=im.size; q=W/1080; maxw=(SAFE_R-SAFE_L)
        if o.get('row'):   # one word at a time, huge
            act=[ln for ln in lines if lf>=ln[0][2]][-1:]; lines=act
        sizes=[]
        for ln in lines:
            t=' '.join(w[0] for w in ln); cap=196 if o.get('big') or o.get('row') else 158
            if o.get('badge') and ln is lines[0]: cap=104
            sizes.append(min(cap,maxw/ width(t,1.0)))
        gap=34; tot=sum(sizes)+gap*(len(lines)-1); y=o.get('y',424 if len(lines)>1 else 440)-tot/2; ex=1
        if b-f<4: ex=max(0,(b-f+1)/5)
        for ln,H in zip(lines,sizes):
            words=ln
            if o.get('long') and ln is lines[1]:
                l0,l1=o['long']; k=min(1,max(0,(lf-l0)/(l1-l0))); n=1+int(round(k*7)); t='L'+'O'*n+'NG DOG'; H=min(sizes[1],maxw/width(t,1.0)); y_=y+(sizes[1]-H)/2; words=[(t,ln[0][1],ln[0][2])]
            else: y_=y
            sp=width('A A',H)-2*width('A',H); tw=sum(width(w[0],H) for w in words)+sp*(len(words)-1); x=540-tw/2
            for (t,c,t0) in words:
                w=width(t,H); s=pop(lf-t0)
                if s>0:
                    img,pad,_=word(t,c,H*q); cx,cy=(x+w/2)*q,(y_+H/2)*q; rot=0
                    if o.get('shake') and lf-t0<16: e=(1-(lf-t0)/16)**2; cx+=q*11*e*math.sin(f*2.9); cy+=q*9*e*math.sin(f*3.7+1); rot=3.2*e*math.sin(f*2.2)
                    if o.get('big'): s*=1+.028*math.sin((lf-t0)*.42); rot+=2.0*math.sin((lf-t0)*.21)
                    bb=img.getbbox(); s=min(s,(min(cx,W-cx)-28*q)*2/(bb[2]-bb[0]))   # pop never leaves the frame
                    s2=s*(.6+.4*ex); wi,hi=max(2,int(img.width*s2)),max(2,int(img.height*s2)); L=img if abs(s2-1)<.004 else img.resize((wi,hi),Image.BICUBIC)
                    if abs(rot)>.05: L=L.rotate(rot,Image.BICUBIC,expand=True)
                    if ex<1: al=np.asarray(L).copy(); al[...,3]=(al[...,3]*ex).astype(np.uint8); L=Image.fromarray(al,'RGBA')
                    im.alpha_composite(L,(max(0,int(cx-L.width/2)),max(0,int(cy-L.height/2+H*.06*q)))) if cx-L.width/2>=0 and cy-L.height/2>=0 else im.paste(L,(int(cx-L.width/2),int(cy-L.height/2)),L)
                x+=w+sp
            y+=H if not(o.get('long')) or ln is lines[0] else sizes[1]; y+=gap
    return im
_v=None
def grade(a):
    """soft bloom on the lights, gentle vignette + contrast"""
    global _v
    h,w=a.shape[:2]; f=a.astype(np.float32)/255
    lum=f.max(-1,keepdims=True); hi=f*np.clip((lum-.86)/.14,0,1)*np.clip((lum-f.min(-1,keepdims=True))/.12+.25,0,1)
    sm=Image.fromarray((hi*255).astype(np.uint8)).resize((w//4,h//4),Image.BOX); q=w/1080
    b=np.asarray(sm.filter(ImageFilter.GaussianBlur(5*q)).resize((w,h),Image.BICUBIC),np.float32)/255*.20+np.asarray(sm.filter(ImageFilter.GaussianBlur(22*q)).resize((w,h),Image.BICUBIC),np.float32)/255*.32
    f=1-(1-f)*(1-np.clip(b,0,1))
    if _v is None or _v.shape[0]!=h:
        y,x=np.mgrid[0:h,0:w]; r=np.hypot((x/w-.5)*1.0,(y/h-.52)*1.15); _v=(1-.42*np.clip((r-.36)/.5,0,1)**1.6)[...,None].astype(np.float32)
    f=f*_v; f=f+.055*np.sin((f-.5)*2*math.pi)*-1*-1*.5*np.sign(1)  # mild S-curve
    return (np.clip(f,0,1)*255+.5).astype(np.uint8)
def one(a):
    d,f=a; im=Image.open(f'{d}/{f:04d}.png').convert('RGB'); im=Image.fromarray(grade(np.asarray(im))).convert('RGBA'); return draw(im,f).convert('RGB').tobytes()
def main():
    d,out=sys.argv[1:3]; w,h=Image.open(f'{d}/0000.png').size
    crf=['-crf','15','-preset','slow'] if w>=1000 else ['-crf','20','-preset','veryfast']
    ff=subprocess.Popen(['ffmpeg','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r',str(FPS),'-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-profile:v','high',*crf,'-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-r','30',out],stdin=subprocess.PIPE)
    with Pool(10) as p:
        for b in p.imap(one,((d,f) for f in range(TOTAL)),chunksize=6): ff.stdin.write(b)
    ff.stdin.close(); sys.exit(ff.wait())
if __name__=='__main__': main()
