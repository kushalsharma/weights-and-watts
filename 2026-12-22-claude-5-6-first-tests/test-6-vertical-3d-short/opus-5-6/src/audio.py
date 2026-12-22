"""Whole soundtrack from scratch: numpy synths for the score and foley. usage: audio.py out.wav"""
import sys, math, numpy as np
from scipy.signal import lfilter, butter, sosfilt, fftconvolve
from scipy.io import wavfile
from timing import TOTAL, FPS, G
SR=48000; N=int(SR*TOTAL/FPS); rng=np.random.default_rng(9)
mus=np.zeros((N+SR*3,2)); sfx=np.zeros((N+SR*3,2)); wet=np.zeros((N+SR*3,2))
T=lambda d: np.arange(int(d*SR))/SR
mf=lambda m: 440*2**((m-69)/12)
def filt(x,lo=None,hi=None,o=2):
    if lo and hi: return sosfilt(butter(o,[lo,hi],'band',fs=SR,output='sos'),x)
    return sosfilt(butter(o,lo or hi,'high' if lo else 'low',fs=SR,output='sos'),x)
def env(n,a=.004,r=.02):
    e=np.ones(n); k=min(n,int(a*SR)); e[:k]=np.linspace(0,1,k) if k else 1; q=min(n,int(r*SR)); e[n-q:]*=np.linspace(1,0,q); return e
def put(bus,x,t,g=1.0,pan=0.0,send=.12):
    i=int(round(t*SR)); 
    if i<0: x=x[-i:]; i=0
    x=x[:len(bus)-i]; a=(pan+1)*math.pi/4; st=np.stack([x*math.cos(a),x*math.sin(a)],1)*g*1.2; bus[i:i+len(x)]+=st; wet[i:i+len(x)]+=st*send
def F(f,x,g=1.0,pan=0.0,send=.12): put(sfx,x,f/FPS,g,pan,send)
def sweep(fs,d,shape='sin',vib=0,vr=6):
    """fs: list of frequencies evenly spread (exp interpolation)"""
    t=T(d); f=np.exp(np.interp(t,np.linspace(0,d,len(fs)),np.log(fs)))*(1+vib*np.sin(2*np.pi*vr*t)); p=2*np.pi*np.cumsum(f)/SR
    if shape=='sin': return np.sin(p)
    if shape=='tri': return 2/np.pi*np.arcsin(np.sin(p))
    if shape=='sq': return np.tanh(3*np.sin(p))
    if shape=='saw': return sum(np.sin(k*p)/k*(k*f<SR*.42) for k in range(1,18))*.6
noise=lambda d: rng.standard_normal(int(d*SR))*.35
# ---------------- instruments ----------------
def pizz(m,d=.45,g=1):
    f=mf(m); n=int(SR/f); x=np.zeros(int(d*SR)); b=rng.uniform(-1,1,n); x[:n]=filt(b,hi=min(9000,f*9)); a=np.zeros(n+2); a[0]=1; a[n]=-.5*.992; a[n+1]=-.5*.992
    y=lfilter([1],a,x); return y*np.exp(-T(d)*5)[:len(y)]*env(len(y),.001,.05)*g*1.6
def mar(m,d=.5): t=T(d); f=mf(m); return (np.sin(2*np.pi*f*t)*np.exp(-t*8)+.35*np.sin(2*np.pi*f*3.98*t)*np.exp(-t*26)+.12*np.sin(2*np.pi*f*9.8*t)*np.exp(-t*60))*env(len(t),.0015,.05)
def glock(m,d=1.1): t=T(d); f=mf(m); return (np.sin(2*np.pi*f*t)*np.exp(-t*4)+.4*np.sin(2*np.pi*f*2.76*t)*np.exp(-t*8)+.2*np.sin(2*np.pi*f*5.4*t)*np.exp(-t*16))*env(len(t),.001,.1)*.7
def tuba(m,d=.32):
    f=mf(m); x=sweep([f*.97,f,f,f],d,'saw'); return filt(x,hi=min(1250,max(800,f*8)))*env(len(x),.018,.07)*np.exp(-T(d)*1.8)*1.3
def brass(m,d,bend=None,vib=0):
    f=mf(m); x=sweep(bend and [mf(b) for b in bend] or [f*.96,f,f,f],d,'saw',vib,5.5); lo=filt(x,hi=700); hi=filt(x,hi=2600); a=np.minimum(1,T(d)/.06); return (lo*(1-a)+hi*a)*env(len(x),.02,.08)*.9
def kick(): t=T(.22); return np.sin(2*np.pi*(48*t+ (110/28)*(1-np.exp(-t*28))))*np.exp(-t*16)*1.1
def snare(d=.14): x=filt(noise(d),900,7000); return x*np.exp(-T(d)*26)*1.3+np.sin(2*np.pi*190*T(d))*np.exp(-T(d)*40)*.5
def hat(d=.05): return filt(noise(d),lo=7500)*np.exp(-T(d)*80)*1.1
def wood(f=900,d=.09): t=T(d); return (np.sin(2*np.pi*f*t)+.5*np.sin(2*np.pi*f*1.51*t))*np.exp(-t*55)*.8
def clap():
    x=np.zeros(int(.16*SR)); 
    for k,o in enumerate((0,.011,.023)): b=filt(noise(.12),900,4500)*np.exp(-T(.12)*(60 if k<2 else 28)); i=int(o*SR); x[i:i+len(b)]+=b[:len(x)-i]
    return x*1.5
def cym(d=1.4): return filt(noise(d),lo=4200)*np.exp(-T(d)*3.2)*.8
def M(beat,x,g=1.0,pan=0.0,send=.10): put(mus,x,beat*.5,g,pan,send)
sw=lambda b: math.floor(b)+(.5+.09 if abs(b%1-.5)<.01 else b%1)
def oom(b0,b1,chords,g=.55,drums=True):
    """oom-pah: chords = list of (beats, root midi, triad)"""
    b=b0; seq=[]
    for n,r,tr in chords: seq+=[(r,tr)]*n
    for i in range(int(b1-b0)):
        r,tr=seq[i%len(seq)]; M(b,tuba(r-(5 if i%2 else 0)),g*.95,-.1)
        for k,n in enumerate(tr): M(b+.59,pizz(n,.25),g*.42,.25+.12*k)
        if drums: M(b,kick(),g*.75); M(b+.59,snare(.09),g*.33,.1); M(b,hat(),g*.35,-.3); M(b+.59,hat(),g*.28,-.3)
        b+=1
def mel(b0,notes,ins=mar,g=.55,pan=0,tr=0,**k):
    for b,m,*r in notes: M(b0+sw(b),ins(m+tr,*r),g,pan,**k)
C=(48,(64,67,72)); Dm=(50,(65,69,74)); G7=(43,(65,67,71)); Fm=(41,(65,69,72)); Am=(45,(64,69,72))
TH=[(0,72),(.5,76),(1,79),(1.5,81),(2,79),(3,76),(3.5,77),(4,74),(4.5,77),(5,81),(5.5,83),(6,79),(7,83),(7.5,86)]
def score():
    # s01-s02 : jaunty theme
    oom(0,8,[(4,*C),(2,*Dm),(2,*G7)],.60); mel(0,TH,mar,.60,-.15); mel(0,[(2,91),(6,91)],glock,.22,.35)
    # s03 : door opens - ominous, then the 'fail' brass after the slam
    M(8,pizz(48,.5),.5); 
    for b,m in ((8.27,36),(8.67,35),(9.07,34)): M(b,tuba(m,.42),1.0)
    M(9.3,brass(46,1.25,[45.5,46,46,46],.012),.16); M(9.3,brass(52,1.25,[51.5,52,52,52],.012),.13)
    for b,n,d in ((13.0,[67,67],.26),(13.55,[66,66],.26),(14.1,[65,65,64.6,65,64.4],.52)): M(b,brass(0,d,n,.02 if d>.4 else 0),.42,.05); M(b,tuba(n[0]-24,d),.5)
    # s04 : tiptoe, chomp, gallop; melody stops for the deadpan look
    for i,m in enumerate((60,63,60,66,60)): M(15+i*.5,pizz(m-12,.3),.8,-.1); M(15+i*.5,wood(1400 if i%2 else 1100),.10,.3)
    oom(17.75,22.75,[(2,*Am),(2,*Dm),(1,*G7)],.55)
    mel(18,[(0,81),(.25,80),(.5,81),(1,84),(1.25,83),(1.5,81)],mar,.52,-.15)
    for i in range(6): M(20+i*.5,pizz(57-(i%2)*5,.25),.5,-.2)
    mel(21.5,[(0,76),(.25,77),(.5,79),(.75,81),(1,83)],mar,.5,-.15)
    # s05 : tug - three hits and a chromatic wind-up
    for i,(b,m) in enumerate(((23,45),(24,46),(25,47))): M(b+.07,brass(m,.3),.5); M(b+.07,brass(m+7,.3),.36,.2); M(b+.07,kick(),.9); M(b+.07,snare(),.6)
    k=0; b=23.5
    while b<26.4: M(b,pizz(57+k*.75 if False else 57+int(k*.7),.16),.55,(-1)**k*.2); b+=.25 if b<25.5 else .125; k+=1
    for i in range(14): M(25.6+i*.0625,snare(.06),.15+.025*i)
    # s06 : theremin over a wobbly pad
    for a,b_,ns in ((28.4,31.1,(45,52,60)),(33.0,33.85,(44,50,56))):
        for n in ns: d=(b_-a)*.5; x=sweep([mf(n)]*3,d,'tri',.006,4.5); M(a,x*env(len(x),.12,.12)*(1+.35*np.sin(2*np.pi*6*T(d)))[:len(x)],.13,(n%5-2)*.2,.3)
    x=sweep([mf(m) for m in (69,76,76,75,75,72,72,77,77,76)],1.35,'sin',.018,6.2); M(28.5,x*env(len(x),.08,.12),.27,.1,.35)
    # s07-s08 : suspicion, then the penny drops
    for b,m in ((38.75,55),(39.08,58),(39.42,61)): M(b,pizz(m,.3),.75,-.1)
    for i,m in enumerate((72,76,79,84,88,91)): M(40.5+i*.085,glock(m),.34,-.3+.12*i,.3)
    M(40.5,pizz(48,.5),.6); M(41.25,mar(84),.4); M(41.5,mar(88),.4)
    # s09-s10 : theme again, brighter, cut dead by the record scratch
    oom(42,47.8,[(2,*C),(2,*Fm),(1,*G7),(1,*C)],.58); mel(42,[(0,72),(.5,76),(1,79),(1.5,84),(2,81),(2.5,84),(3,86),(3.5,84),(4,83),(4.5,86),(5,88),(5.5,91)],mar,.56,-.15); mel(44,[(0,93),(1,96),(2,95)],glock,.2,.35)
    # 'it's a block set' : hope
    for i,m in enumerate((60,64,67,72,76,79,84)): M(50.1+i*.25,pizz(m,.4),.6,-.3+.1*i)
    M(50.1,glock(84),.3,.3,.3); M(51.1,glock(88),.3,.3,.3)
    # s11 : build ostinato
    for i in range(12): M(52+i*.25,pizz(48+(0,7,12,7)[i%4]+(0 if i<4 else 2 if i<8 else 4),.2),.62,-.2); M(52+i*.25,hat(),.22+.02*i,.3)
    for i in range(12): M(54.25+i*.0625,snare(.06),.10+.03*i)
    # ta-da + full band
    for n in (48,60,64,67,72): M(55,brass(n,.62),.26,(n%7-3)*.1,.2)
    M(55,cym(),.55); M(55,kick(),1.0); oom(55,58,[(1,*C),(1,*Fm),(1,*G7)],.66)
    mel(55,[(0,84),(.5,79),(1,84),(1.5,88),(2,86),(2.5,83)],mar,.6,-.15); mel(55,[(0,96),(1,96),(2,98)],glock,.28,.3); 
    for b in (55.59,56.59,57.59): M(b,clap(),.35,.2)
    # the dog again: gallop + sour ending + button
    for i in range(5): M(58.25+i*.25,pizz(57+(0,3,6,3,7)[i],.2),.7); M(58.25+i*.25,snare(.05),.2)
    M(59.4,brass(0,.20,[60,59.4],0),.45); M(59.4,tuba(36,.22),.8); M(59.4,wood(700),.5); M(59.4,snare(),.5)
# ---------------- voices ----------------
def bot(seq,g=1,shape='sq'):
    """robot chirps: (f0,f1,dur) or None for a gap"""
    o=[]
    for s in seq:
        if s is None: o.append(np.zeros(int(.03*SR))); continue
        a,b,d=s; x=sweep([a,(a*b)**.5,b],d,shape)*.6+.3*sweep([a*2.01,b*2.01],d); o.append(filt(x,350,5200)*env(len(x),.004,.012))
    return np.concatenate(o)*g
def voice(f0s,vowels,d,amp=None,breath=.03,q=1.0):
    """formant voice. vowels: list of (F1,F2,F3) spread over d; amp: envelope points"""
    t=T(d); n=len(t); f=np.interp(t,np.linspace(0,d,len(f0s)),f0s)*(1+.012*np.sin(2*np.pi*5.5*t)); ph=np.cumsum(f)/SR
    src=((ph%1)*-2+1)+breath*rng.standard_normal(n)*3; src=np.diff(src,prepend=0)*.5+src*.25; out=np.zeros(n); V=np.array(vowels,float)
    for k in range(3):
        fc=np.interp(t,np.linspace(0,d,len(V)),V[:,k]); bw=(90,120,190)[k]*q; r=math.exp(-math.pi*bw/SR); a1=2*r*np.cos(2*np.pi*fc/SR); y1=y2=0.0; y=np.empty(n); g=(1-r)*(2.2,1.5,1.0)[k]; s=src.tolist(); A=a1.tolist(); r2=r*r
        for i in range(n): v=g*s[i]+A[i]*y1-r2*y2; y2=y1; y1=v; y[i]=v
        out+=y
    e=np.interp(t,np.linspace(0,d,len(amp)),amp) if amp else 1; out=out*e*env(n,.01,.03); return out/np.max(np.abs(out))*.8
AH=(720,1150,2450); EE=(300,2250,2950); MM=(240,900,2200); NN=(250,1450,2500); OO=(330,800,2300); EH=(550,1800,2500)
# ---------------- foley ----------------
def motor(d,f=(70,120,60),g=1): x=sweep(f,d,'saw')*.5+filt(noise(d),300,2200)*.25; return filt(x*(1+.5*np.sign(np.sin(2*np.pi*24*T(d)))),hi=1900)*env(len(x),.03,.08)*g
def thud(f=70,d=.3,n=.6): t=T(d); return np.sin(2*np.pi*(f*t+f*.6/22*(1-np.exp(-t*22))))*np.exp(-t*14)+filt(noise(d),hi=900)*np.exp(-t*30)*n*2
def rattle(n=7,d=.3,seed=0):
    r=np.random.default_rng(seed); x=np.zeros(int((d+.1)*SR))
    for i in range(n): c=click(r.uniform(1500,4200)); k=int(r.uniform(0,d)*SR); x[k:k+len(c)]+=c[:len(x)-k]*r.uniform(.3,1)
    return x
def click(f=2600,d=.05): t=T(d); return (np.sin(2*np.pi*f*t)*np.exp(-t*110)+.6*np.sin(2*np.pi*f*1.63*t)*np.exp(-t*150)+filt(noise(d),lo=3000)*np.exp(-t*300)*.8)*.8
def whoosh(d=.3,lo=300,hi=2500,up=True):
    x=noise(d); t=T(d); a=filt(x,lo,lo*2.2); b=filt(x,hi*.6,hi*1.6); u=t/d if up else 1-t/d; return (a*(1-u)+b*u)*np.sin(np.pi*t/d)**1.5*2.0
def dingdong(f): t=T(1.2); return (np.sin(2*np.pi*f*t)*np.exp(-t*3.6)+.45*np.sin(2*np.pi*f*2*t)*np.exp(-t*6)+.3*np.sin(2*np.pi*f*3.01*t)*np.exp(-t*9)+.15*np.sin(2*np.pi*f*5.3*t)*np.exp(-t*18))*env(len(t),.002,.2)*.75
def boing(a=180,b=420,d=.22): return sweep([a,b,b*.85],d,'tri',.05,22)*np.exp(-T(d)*8)*env(int(d*SR),.004,.04)
def chomp(): x=np.zeros(int(.16*SR)); a=click(700,.08)*1.2+wood(420,.08); x[:len(a)]+=a; b=filt(noise(.09),500,3500)*np.exp(-T(.09)*40)*2; i=int(.012*SR); x[i:i+len(b)]+=b; return x
def patter(f0,f1,step=2.6,g=.35,p0=-.6,p1=.6):
    f=f0; k=0
    while f<f1: u=(f-f0)/max(1,f1-f0); F(f,wood((760,900,690,980)[k%4],.05)+filt(noise(.05),1500,5000)*np.exp(-T(.05)*120)*.6,g,p0+(p1-p0)*u,.06); f+=step/2 if k%4 in(0,2) else step/2; k+=1
def creak(d=.5):
    t=T(d); f=np.interp(t,[0,.12,.3,d],[210,330,260,420]); p=np.cumsum(f)/SR; x=np.sign(np.sin(2*np.pi*p*.11*3))*.2+((p%1)-.5); x=filt(x*(1+.7*np.sin(2*np.pi*31*t)),500,3200); return x*env(len(t),.03,.08)*.9
def slidew(a,b,d,v=.02): x=sweep([a,(a*b)**.5,b],d,'sin',v,8)+.12*sweep([a*2,(a*b)**.5*2,b*2],d); return (x*.6+filt(noise(d),1500,6000)*.08)*env(len(x),.02,.05)
def scratch(): 
    d=.34; t=T(d); f=np.interp(t,[0,.07,.13,.2,.34],[500,2600,900,3200,250]); p=np.cumsum(f)/SR; return (filt(noise(d),700,5000)*np.abs(np.sin(2*np.pi*p*.02))*1.2+((p%1)-.5)*.5)*env(len(t),.003,.05)
def foley():
    a=G('s01',0); F(a,motor(1.05,(85,115,110,55)),.34,-.2); F(a+26,filt(sweep([1500,1150],.2,'saw'),900,5000)*env(int(.2*SR),.01,.08),.16); F(a+33,whoosh(.2),.3); F(a+37,bot([(620,900,.08),None,(900,1350,.14)]),.42,0); 
    a=G('s02',0); F(a,motor(.85,(110,105,50)),.32,-.5); F(a+27,bot([(700,700,.05)]),.22,-.3); F(a+33,bot([(880,880,.05),(1175,1175,.12)]),.4,-.3); F(a+38,sweep([300,700],.24,'saw')*env(int(.24*SR),.02,.05),.10,-.2)
    F(a+45,click(1200),.6); F(a+45,dingdong(659.3),.62,.05,.25); F(a+57,dingdong(523.3),.62,.05,.25)
    a=G('s03',0); F(a+2,creak(.5),.42,.3,.3); [F(a+f,thud(52,.35),.75,.3) for f in (7,13,19)]; F(a+13,bot([(500,1100,.16)]),.34,-.4); F(a+22,voice([85,70],[MM,OO],.28,[0,1,.4],.1),.4,.3)
    F(a+28,voice([112,118,105,92],[NN,AH,AH,(600,1200,2400)],.26,[.5,1,1,.1],.06),1.75,.25); F(a+38,voice([104,112,92,74],[MM,AH,AH,EE,NN],.42,[.4,1,1,.8,.3],.06),1.75,.25)
    s=a+60; F(s-6,whoosh(.22,200,1200),.5,.3); F(s,thud(48,.7,1.3),1.5,.15,.35); F(s,filt(noise(.35),200,4500)*np.exp(-T(.35)*18)*2.4,.9,.15,.35); F(s,wood(240,.2),1.0,.15,.3); F(s+1,whoosh(.45,300,1800,False),.5,-.3)
    F(s+2,bot([(1300,500,.2),(1100,420,.18)]),.34,-.4); [F(s+3+i*1.7,click(900+60*i),.16,-.5) for i in range(9)]
    for f,g in ((17,1),(26,.6),(32,.35)): F(s+f,thud(95,.2,.9),.85*g,.05); F(s+f,rattle(8,.22,int(f)),.55*g,.05)
    F(s+13,thud(80,.18),.5,-.5); F(s+19,click(700),.3,-.5); F(s+24,bot([(520,470,.12),None,(430,330,.24)]),.32,-.4)
    a=G('s04',0); patter(a+8,a+24,3.4,.28,-.9,-.3)
    for f in (25,29.5): F(a+f,filt(noise(.10),900,4200)*np.sin(np.pi*T(.10)/.10)*1.4,.55,-.1)
    F(a+36,chomp(),1.0,0); F(a+37,rattle(6,.15,3),.4); F(a+41,voice([260,330,220],[MM,AH,MM],.13,[.4,1,.2],.15),.35,.1); patter(a+46,a+118,2.7,.30,-.1,.9); patter(a+60,a+104,2.9,.16,-.8,.2)
    x=filt(noise(1.35),250,1500)*(1+.6*np.sign(np.sin(2*np.pi*17*T(1.35)))); F(a+54,x*env(len(x),.3,.4),.32,-.1); F(a+35,bot([(600,1000,.10)]),.26,-.1); [F(a+f,wood(2100,.05),.32) for f in (84,87)]
    F(a+103,bot([(800,1500,.07),None,(800,1500,.07),None,(1000,1900,.13)]),.42,-.1); F(a+111,motor(.36,(60,210,260)),.5,.1); F(a+111,filt(sweep([900,1500],.26,'saw'),900,5000)*env(int(.26*SR),.01,.1),.13)
    a=G('s05',0); d=1.7; t=T(d); gr=filt(sweep([78,88,80,92],d,'saw')*(1+.8*np.sin(2*np.pi*27*t)),120,1300)*env(len(t),.05,.05); F(a,gr,.45,.5)
    for f,p in ((1,-.4),(16,.4),(31,-.4)): x=filt(sweep([300,520],.22,'saw')*(1+.6*np.sin(2*np.pi*43*T(.22))),400,2600)*env(int(.22*SR),.02,.08); F(a+f,x,.30,p); F(a+f,thud(85,.16),.55,p); F(a+f,rattle(5,.12,f),.35)
    for f in (3,33): F(a+f,bot([(420,620,.13)]),.30,-.4)
    x=sweep([240,900],.42,'tri',.03,30)*env(int(.42*SR),.05,.01); F(a+39,x,.34); F(a+52,wood(520,.12),1.0); F(a+52,filt(noise(.09),700,6000)*np.exp(-T(.09)*45)*2.2,.9); F(a+52,thud(120,.15),.8); F(a+53,slidew(420,1900,.72),.42,0,.3); F(a+60,thud(75,.2),.5,-.5); F(a+61,thud(70,.2),.5,.5); F(a+63,voice([420,300],[AH,OO],.18,[.3,1,.1],.2),.25,.5)
    a=G('s06',0); d=3.75; t=T(d); w=1+.25*np.sin(2*np.pi*5.2*t); hum=(np.sin(2*np.pi*np.cumsum(98*w)/SR)+.5*np.sin(2*np.pi*np.cumsum(147*w)/SR)+.25*np.sin(2*np.pi*np.cumsum(392*w)/SR))*env(len(t),.3,.5); F(a+3,hum,.26,0,.2); F(a,slidew(1500,420,.45,.05),.26,.5,.3)
    for i in range(22): F(a+14+i*1.4,glock((84,87,90,93,96,99)[i%6]+(12 if i%2 else 0),.2),.085,math.sin(i)*.6,.3)
    F(a+14,whoosh(.3),.35); F(a+36,sweep([220,300,1400],.32,'sin',.08,28)*env(int(.32*SR),.05,.02),.45,0,.2); F(a+45,wood(330,.12),.9); F(a+46,sweep([700,260],.08)*env(int(.08*SR)),.6)
    for f in (52,58,64): F(a+f,filt(noise(.13),350,2600)*np.exp(-T(.13)*22)*2.4,.75,0); F(a+f,wood(300,.08),.55); F(a+f+2,rattle(3,.05,f),.30)
    F(a+69,sweep([420,170,240],.14)*env(int(.14*SR),.01,.03),.6); x=sweep([130,95,150,88,120],.55,'saw')*(1+.9*np.sin(2*np.pi*13*T(.55))); F(a+72,filt(x,90,700)*env(len(x),.05,.05),.55)
    F(a+88,voice([170,240,130,95],[EH,AH,AH,OO],.42,[.6,1,1,.2],.25,1.4),.95,0,.25); F(a+88,filt(noise(.12),900,6000)*np.exp(-T(.12)*30)*2,.8); F(a+88,wood(420,.12),.7)
    F(a+102,sweep([500,350,2600],.5,'sin',.03,18)*env(int(.5*SR),.05,.2),.30,-.5,.35); F(a+104,whoosh(.45,400,4000),.45,-.6); F(a+88,slidew(700,2100,.36,.012),.36,.3,.25); F(a+99,slidew(2100,520,(128-99)/30,.012),.34,.1,.25); F(a+101,motor(.62,(60,190,240)),.42,.3)
    a=G('s07',0)+8; F(a-9,filt(sweep([1300,1000],.2,'saw'),900,5000)*env(int(.2*SR),.01,.1),.14); t=T(.9); F(a,(np.sin(2*np.pi*392*t)+.7*np.sin(2*np.pi*1081*t)*np.exp(-t*4)+.4*np.sin(2*np.pi*2120*t)*np.exp(-t*8))*np.exp(-t*6)*env(len(t),.001,.1),.75,0,.3); F(a,thud(110,.25,1),1.1); F(a,wood(640,.15),1.0); F(a+1,rattle(8,.25,9),.5); F(a+10,thud(120,.1),.35)
    for i in range(9): F(a+5+i*2.4,sweep([2300+300*(i%3),3100+200*(i%2)],.07)*env(int(.07*SR),.01,.03),.15,math.sin(i*1.3)*.7,.3)
    F(a+3,bot([(500,300,.1),(620,360,.12),(420,280,.16)]),.22); F(a+20,whoosh(.4),.45,.3); F(a+32,thud(100,.15),.8); F(a+32,rattle(5,.15,5),.4); [F(a+f,wood(2100,.05),.28) for f in (31.5,36)]; F(a+41,bot([(520,560,.09),None,(620,1150,.16)]),.38)
    a=G('s08',0); F(a+8,click(1800),.7,.3); F(a+8,dingdong(1318.5),.45,.3,.4); F(a+15,bot([(900,1300,.07),(1200,1700,.07),(1500,2100,.14)]),.40); F(a+23,thud(90,.12),.4)
    a=G('s09',0); F(a-1,motor(.36,(120,90,50)),.32,-.5); F(a+13,click(1200),.6); F(a+13,dingdong(659.3),.55,0,.25); F(a+22,dingdong(523.3),.5,0,.25); F(a+22,whoosh(.32),.4,.3); F(a+31,thud(85,.15),.4,.4)
    for f in (27,32): F(a+f,boing(320,640,.16),.35,.3); F(a+f+5,thud(140,.08),.3,.3)
    F(a+42,voice([560,820,900,640],[EE,EH,AH,EE],.34,[.4,1,1,.3],.08,1.3),.42,.3); [F(a+f,boing(360,760,.2),.38,.3) for f in (41,51)]; F(a+42,bot([(1000,1500,.09),(1300,1900,.12)]),.30,-.4)
    a=G('s10',0); F(a+5,filt(noise(.14),1800,8000)*np.linspace(.3,1,int(.14*SR))*1.6,.55); F(a+9,wood(700,.1),.9); F(a+9,filt(noise(.08),800,6000)*np.exp(-T(.08)*50)*2,.7)
    for j in range(12):
        t0=9+1+j*1.5 if j<11 else 20; dur=13 if j<11 else 15; f=a+t0+dur; p=(-1)**j*.45; F(a+t0,boing(400+40*j,900+50*j,.1),.12,p*.5); F(f,click(1300+170*((j*5)%12),.07),.75,p,.18); F(f,thud(170,.07),.35,p); F(f+7,click(1700+150*((j*7)%12),.05),.40,p,.18)
    F(a+27,scratch(),.85); F(a+29,bot([(700,1900,.10),None,(1700,1500,.07),(1700,1500,.07),(1700,1400,.12)]),.48,-.3)
    for i in range(3): F(a+42+i*4.2,filt(sweep([4300,4500],.07)*(1+np.sign(np.sin(2*np.pi*60*T(.07)))),lo=3000)*env(int(.07*SR),.01,.03),.10,.6,.4)
    F(a+52,click(3400,.08),.35,.2,.4); F(a+62,voice([620,900,760,980,700],[EE,AH,OO,EH,EE],.50,[.5,1,.7,1,.2],.08,1.3),.45,.3); [F(a+f,boing(360,760,.2),.38,.3) for f in (62,74)]; F(a+65,bot([(600,800,.10)]),.25,-.4); F(a+78,bot([(900,1400,.08),(1300,1900,.12)]),.32,-.4)
    a=G('s11',0); sc=[60,62,64,65,67,69,71,72,74,76,79,84]
    for j in range(12): f=a+2+j*3.3; F(f,whoosh(.18),.16,(-1)**j*.3); F(f+7,click(1500+90*j,.06),.85,0,.15); F(f+7,mar(sc[j]+12,.25),.42)
    F(a+45,filt(noise(.12),600,6000)*np.exp(-T(.12)*35)*2.4,.7,0,.3); [F(a+47+i*2.3,filt(noise(.05),lo=5000)*np.exp(-T(.05)*60),.18,math.sin(i*2)*.8) for i in range(16)]
    F(a+48,bot([(1500,2300,.07),(1900,2900,.09),(2300,3400,.12)]),.30,.05); F(a+50,bot([(700,1100,.08),(1000,1600,.14)]),.28,-.4); F(a+47,voice([600,950,900,700],[EE,EH,AH,EE],.45,[.4,1,1,.2],.08,1.3),.40,.4)
    [F(a+f,boing(360,760,.18),.24,.4) for f in (57,69)]; patter(a+76,a+88,2.9,.3,-.9,-.3); F(a+93,chomp(),1.1); F(a+94,bot([(2300,3000,.07),(2900,2000,.10)]),.26,.1); patter(a+101,a+120,2.7,.34,0,.9); F(a+96,bot([(900,1700,.09),None,(1500,700,.2)]),.36,-.4)
score(); foley()
# ---------------- mix ----------------
ir_t=T(.9); ir=np.stack([rng.standard_normal(len(ir_t)),rng.standard_normal(len(ir_t))],1)*np.exp(-ir_t*7.5)[:,None]; ir[:int(.012*SR)]=0; ir/=np.sqrt((ir**2).sum(0))
rev=np.stack([filt(fftconvolve(wet[:,c],ir[:,c])[:len(wet)],250,6500) for c in (0,1)],1)
lvl=np.sqrt(np.maximum(lfilter([1-math.exp(-1/(.09*SR))],[1,-math.exp(-1/(.09*SR))],(sfx**2).sum(1)),0)); duck=1/(1+1.5*np.clip(lvl-.06,0,1)*3)
mix=mus*.95*duck[:,None]+sfx*.92+rev*.9; mix=mix[:N]; mix=np.stack([filt(mix[:,c],lo=35) for c in (0,1)],1)
def comp(x,th=.30,ratio=2.6):
    e=np.abs(x).max(1); a=math.exp(-1/(.12*SR)); e=np.sqrt(lfilter([1-a],[1,-a],e**2)); g=np.where(e>th,(th+(e-th)/ratio)/np.maximum(e,1e-6),1); return x*g[:,None]
mix=comp(mix); mix*=1.0/np.percentile(np.abs(mix),99.93); mix=np.tanh(mix*1.15)*.93
mix[-int(.12*SR):]*=np.linspace(1,0,int(.12*SR))[:,None]; mix[:48]*=np.linspace(0,1,48)[:,None]
wavfile.write(sys.argv[1],SR,(np.clip(mix,-1,1)*32767).astype(np.int16)); print('peak',np.abs(mix).max(),'dur',len(mix)/SR)
