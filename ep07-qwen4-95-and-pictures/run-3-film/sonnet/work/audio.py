import numpy as np, subprocess, wave, os, pyworld as pw
from scipy.signal import butter, sosfilt, fftconvolve
os.chdir(os.path.dirname(os.path.abspath(__file__))+'/audio')
SR=48000; N=int(50*SR); rng=np.random.default_rng(4)
def load(f):
    b=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(b,np.float32).astype(float)
def save(f,x):
    x=np.clip(x,-1,1); x=x if x.ndim==2 else x[:,None]
    w=wave.open(f,'wb');w.setnchannels(x.shape[1]);w.setsampwidth(2);w.setframerate(SR);w.writeframes((x*32767).astype('<i2').tobytes());w.close()
def filt(x,lo=None,hi=None,o=2):
    if lo and hi: s=butter(o,[lo,hi],'bandpass',fs=SR,output='sos')
    elif lo: s=butter(o,lo,'highpass',fs=SR,output='sos')
    else: s=butter(o,hi,'lowpass',fs=SR,output='sos')
    return sosfilt(s,x)
def db(v): return 10**(v/20)
def norm(x,d=0): return x/(np.max(np.abs(x))+1e-9)*db(d)
def trim(x,th=.015):
    i=np.where(np.abs(x)>th*np.max(np.abs(x)))[0]; return x[max(0,i[0]-200):i[-1]+1200]
def t_(d): return np.arange(int(d*SR))/SR
def env(n,a=.005,r=.02):
    e=np.ones(n); na=min(n,int(a*SR)); nr=min(n,int(r*SR))
    if na:e[:na]*=np.linspace(0,1,na)
    if nr:e[-nr:]*=np.linspace(1,0,nr)
    return e
def noise(d): return rng.standard_normal(int(d*SR))
def reverb(x,d=.9,mix=.2,hi=5000):
    ir=filt(noise(d),200,hi)*np.exp(-t_(d)*6/d); ir/=np.sqrt(np.sum(ir**2))
    wet=fftconvolve(x,ir)[:len(x)+len(ir)]
    y=np.zeros(len(wet)); y[:len(x)]=x; return y+wet*mix
mix=np.zeros((N,2))
def put(x,t,level=0,pan=0,fin=0,fout=0):
    x=np.array(x,float)*db(level)
    if fin or fout: x=x*env(len(x),fin,fout)
    i=int(t*SR); 
    if i<0: x=x[-i:]; i=0
    x=x[:N-i]; a=(pan+1)*np.pi/4
    mix[i:i+len(x),0]+=x*np.cos(a)*1.414; mix[i:i+len(x),1]+=x*np.sin(a)*1.414
PEAK=-4

# ---- megaphone: processed once, saved, used twice ----
m=trim(load('mega_bm_george.wav'))
m=filt(m,480,3400,4); m=np.tanh(norm(m)*3.2); m=filt(m,350,4200,3)
sl=int(.085*SR); y=np.zeros(len(m)+sl*3); y[:len(m)]+=m; y[sl:sl+len(m)]+=.22*m; y[2*sl:2*sl+len(m)]+=.08*m
mega=norm(y,PEAK); save('megaphone_processed.wav',mega); mega=load('megaphone_processed.wav')

# ---- vocoder helpers ----
def world(x):
    x=x.astype(np.float64); f0,t=pw.harvest(x,SR,f0_floor=60,f0_ceil=800); sp=pw.cheaptrick(x,f0,t,SR); ap=pw.d4c(x,f0,t,SR); return f0,sp,ap
# Leo: one cracked syllable
x=trim(load('dont_am_liam.wav'),.03); f0,sp,ap=world(x); n=len(f0)
voiced=f0>0; base=np.median(f0[voiced]); u=np.linspace(0,1,n)
curve=np.interp(u,[0,.2,.34,.40,.46,.62,1],[1.45,1.7,1.75,2.5,2.05,1.9,1.4])
g=np.where(voiced,base*curve*(1+.022*rng.standard_normal(n)),0)
g[(u>.355)&(u<.385)]=0
ap2=np.where(voiced[:,None],np.clip(ap+.07,0,1),ap).copy(order='C')
dont=pw.synthesize(g,sp,ap2,SR); dont=np.tanh(norm(dont)*1.8); dont=norm(dont[:int(.62*SR)]*env(int(.62*SR),.004,.1),PEAK-1); save('leo_dont.wav',dont)
# Maya scream, from her own voice
x=trim(load('ah_maya.wav'),.05); f0,sp,ap=world(x); v=np.where(f0>0)[0]; core=v[int(len(v)*.2):int(len(v)*.8)]
n=int(1.25/.005); idx=core[(np.abs(((np.arange(n)*.35)%(2*len(core)-2))-(len(core)-1))).astype(int)]
u=np.linspace(0,1,n)
F=np.interp(u,[0,.07,.2,.75,1],[420,930,1060,990,640])*(1+.02*np.sin(2*np.pi*6.5*u*1.25)+.018*rng.standard_normal(n))
S=sp[idx]; k=np.arange(S.shape[1]); S=np.array([np.interp(k/1.18,k,r) for r in S])
A=np.clip(ap[idx]+.07,0,1)
sc=pw.synthesize(F,S.copy(order='C'),A.copy(order='C'),SR)
tt=np.arange(len(sc))/SR; sc=sc*(1+.28*np.sin(2*np.pi*74*tt+2*np.sin(2*np.pi*11*tt)))
sc=np.tanh(norm(sc)*2.2); sc=filt(sc,300,9000); sc=norm(sc*env(len(sc),.03,.25),PEAK-1); save('maya_scream.wav',sc)

# ---- sound effects ----
def tick():
    d=.03; return norm(filt(noise(d),2500,9000)*np.exp(-t_(d)*350)+.5*np.sin(2*np.pi*4200*t_(d))*np.exp(-t_(d)*500))
def creak(d=.7,f=620):
    t=t_(d); ph=2*np.pi*np.cumsum(f*(1+.12*np.sin(2*np.pi*1.3*t)+.01*filt(noise(d),None,60)*8))/SR
    s=np.sign(np.sin(ph*.5))*np.sin(ph); am=(np.sin(2*np.pi*31*t+3*np.sin(2*np.pi*3*t))>0.1)
    return norm(filt(s*filt(am.astype(float),None,300),400,3500)*np.sin(np.pi*t/d)**2)
def traffic(d):
    w=noise(d); b=filt(filt(w,None,500),60,None); h=filt(noise(d),900,3500)*.18
    t=t_(d); sw=.45+sum(np.exp(-((t-c)/1.4)**2) for c in np.arange(2.0,d+3,6.0))
    return norm((b+h)*sw)
def scuff(d=.28):
    t=t_(d); gr=np.zeros(len(t))
    for _ in range(70):
        i=int(rng.uniform(0,.8)*len(t)); L=int(rng.uniform(.002,.008)*SR); seg=rng.standard_normal(L)*np.exp(-np.arange(L)/(L/4))*rng.uniform(.2,1); gr[i:i+L]+=seg[:len(gr)-i]
    return norm(filt(gr,500,8000)*np.sin(np.pi*t/d)**.5)
def cloth(d=.35): return norm(filt(noise(d),1500,6000)*np.sin(np.pi*t_(d)/d)**2)
def breath(d=.6,hi=2400,rise=True):
    t=t_(d); e=np.sin(np.pi*(t/d)**(1.6 if rise else .6))**2; return norm(filt(noise(d),500,hi)*e)
def thump(f=70,d=.35):
    t=t_(d); return norm(np.sin(2*np.pi*np.cumsum(f*(1+1.5*np.exp(-t*40)))/SR)*np.exp(-t*14))
def clack():
    d=.4; t=t_(d); y=filt(noise(d),1200,7000)*np.exp(-t*120)+.7*thump(110,d)+.25*np.sin(2*np.pi*2300*t)*np.exp(-t*30); return norm(reverb(y,.5,.25)[:int(.6*SR)])
def rattle(d=1.7):
    t=t_(d); y=np.zeros(len(t))
    for k,c in enumerate([0,.09,.17,.27,.4,.55,.72,.95,1.2]):
        if c>d-.1: break
        i=int(c*SR); n=len(t)-i; tt=t[:n]; g=np.exp(-c*2.2)
        part=sum(np.sin(2*np.pi*f*tt+rng.uniform(0,6))*np.exp(-tt*rng.uniform(7,18)) for f in rng.uniform(900,5200,14))
        y[i:]+=g*(part/8+filt(rng.standard_normal(n),2000,9000)*np.exp(-tt*30))
    y[:int(.35*SR)]+=3*thump(90,.35)[:len(y)]
    return norm(y)
def tap(): 
    d=.09; return norm(filt(noise(d),300,2500)*np.exp(-t_(d)*60)*env(int(d*SR),.006,.01))
def peel():
    d=.3; t=t_(d); y=np.zeros(len(t))
    for i in rng.integers(0,len(t)-200,45): y[i:i+90]+=rng.standard_normal(90)*np.exp(-np.arange(90)/18)*rng.uniform(.2,1)
    return norm(filt(y,900,5000)*np.sin(np.pi*t/d))

# ---- opening ambience ----
def amb(a,b,fin,fout,tl=-24):
    put(traffic(b-a),a,PEAK+tl+8,0,fin,fout)
amb(0,13.2,.05,7.0)
put(filt(noise(22.2),150,1200)*.02,0,0,0,.05,.01)         # air
for c,f in [(0.7,640),(3.5,590),(6.6,640),(9.7,590),(12.7,620)]: put(creak(.75,f),c,PEAK-17,-.55)
for c in np.arange(.35,4.6,1.0): put(tick(),c,PEAK-19,.1)
for c in np.arange(11.35,14.4,1.0): put(tick(),c,PEAK-18,.1)
put(mega,1.2,0,-.4)
put(cloth(.3),1.2,PEAK-22,.1)
put(breath(.8),5.9,PEAK-23); put(breath(.4,3000),8.2,PEAK-22); put(breath(.9,2000,False),9.8,PEAK-23)
put(peel(),11.7,PEAK-17,.1); put(cloth(.5),11.1,PEAK-24,.2)
put(scuff(),14.2,PEAK-10,.45); put(scuff(.22),14.55,PEAK-13,.5); put(scuff(.3),15.2,PEAK-12,.55); put(scuff(.25),16.5,PEAK-12,.55); put(scuff(.2),17.15,PEAK-14,.55)
put(breath(.7),15.5,PEAK-16); put(cloth(),17.75,PEAK-18)
put(creak(.5,1100),18.3,PEAK-20,.6)

# ---- take score ----
d=19.0; t=t_(d); a=3.2
dr=sum(g*np.sin(2*np.pi*f*t+p) for f,g,p in [(36.7,1,0),(73.4,.6,1),(73.9,.4,0),(110.1,.28,2),(146.8,.14,0)])*(1+.12*np.sin(2*np.pi*.23*t))
dr*=np.interp(t+a,[3.2,6,11,18,20.4,22.2],[0,.45,.6,.85,1.15,1.0])
pulse=np.zeros(len(t))
c=7.0; 
while c<22.0:
    for off,g in ((0,1),(.23,.6)):
        i=int((c+off-a)*SR); th=thump(52,.3)*g; pulse[i:i+len(th)]+=th[:len(pulse)-i]
    c+= 60/56 if c<17.8 else .55
sh=sum(np.sin(2*np.pi*f*t*(1+.0015*np.sin(2*np.pi*r*t))) for f,r in [(880,.7),(932.3,.9),(1318.5,.5),(1396.9,1.1)])
sh*=(1+.35*np.sin(2*np.pi*7*t))*np.interp(t+a,[11,14.5,17,19.4,20.4,22.2],[0,.12,.25,.85,1,.65])
score=dr*.5+pulse*.8+sh*.16
score[:int(.02*SR)]=0
cutn=int((22.2-a)*SR); score=score[:cutn]*env(cutn,1.5,.008)
score=reverb(score,.35,.18)
put(score,a,PEAK-13.5)
put(thump(45,.9),19.4,PEAK-4); put(filt(noise(.35),200,6000)*np.exp(-t_(.35)*14),19.4,PEAK-18)

# ---- beat 3 ----
put(cloth(.3),19.0,PEAK-12)
put(dont,19.82,0,-.05)
put(sc,20.38,0,.35); put(reverb(sc,.8,.5)[len(sc)//2:],20.38+len(sc)/2/SR,-16,.4)
put(rattle(),20.42,PEAK-5,.4)
put(breath(.5,3000),21.55,PEAK-16,-.2)
put(trim(load('cut_Delia.wav'))*1,22.2,0) if False else None
def vo(f,t,peak,pan=0,room=.0,lo=90,hi=11000):
    x=trim(load(f)); x=filt(x,lo,hi); x=norm(x,peak)
    if room: x=reverb(x,.5,room)
    put(x,t,0,pan)
vo('cut_Delia.wav',22.2,PEAK,-.5,.22)
for i,c in enumerate([22.55,22.68,22.82]): put(clack(),c,PEAK-7-i,[-.7,.7,0][i])

# ---- the set ----
d=39.0-22.55; t=t_(d)
hum=sum(g*np.sin(2*np.pi*f*t) for f,g in [(120,.5),(240,.3),(360,.2),(480,.08),(3150,.012)])+filt(noise(d),1000,7000)*.07
put(norm(hum),22.55,PEAK-29,0,.05,.01)
# crew murmur: low-passed, reversed, overlapped voices
words=[trim(load(f)) for f in ['reset_Hadley.wav','maya_Bryony.wav','mega_Edwin.wav','mega_Miles.wav','reset_af_kore.wav','dolly.wav']]
mur=np.zeros(int(d*SR))
for k in range(34):
    w=words[k%6][::-1]; i=int(rng.uniform(0,d-2.8)*SR); mur[i:i+len(w)]+=w[:len(mur)-i]*rng.uniform(.4,1)
mur=norm(reverb(filt(mur,180,1300),.9,.9)[:int(d*SR)])
put(mur,22.55,PEAK-25,.45,1.0,.05)
for c,p in [(23.65,.5),(24.25,.4),(24.75,.3),(25.2,.2)]: put(scuff(.2),c,PEAK-17,p)
put(rattle(.6),23.6,PEAK-22,.5); put(breath(.6,2600,False),23.05,PEAK-18,.4); put(cloth(),25.3,PEAK-18,.2)
for c in [25.65,25.98,26.34,26.7,29.0-.0,30.85,31.2,31.55,31.95]:
    if c!=29.0: put(tap(),c,PEAK-13,-.05)
vo('maya_Everly.wav',27.0,PEAK-3,.12,.05)
put(cloth(),28.8,PEAK-22); put(scuff(.22),32.5,PEAK-19,.3); put(breath(1.0,1800,False),33.0,PEAK-27,-.2)
vo('dolly.wav',33.5,PEAK-17,.7,.5,200,3500)
vo('reset_Delia.wav',35.0,PEAK-1,-.5,.22)
for k in range(30):
    c=rng.uniform(36.0,38.8); put(scuff(rng.uniform(.14,.24)),c,PEAK-rng.uniform(15,23),rng.uniform(-.9,.9))
put(rattle(.5),36.2,PEAK-24,-.7); put(clack(),36.9,PEAK-24,.7)
vo('play.wav',37.35,PEAK-11,.55,.12,150,9000)
for i,c in enumerate([39.0,39.4,39.8]): put(thump([95,75,55][i],.5),c,PEAK-3); put(clack(),c,PEAK-9,[-.6,.6,0][i])
for k,c in enumerate([39.95,40.25,40.55,40.9,41.25]): put(scuff(.18),c,PEAK-19-k*4,-.2)

# ---- the take returns, then thins to nothing ----
put(traffic(7.4),39.9,PEAK-16,0,.5,3.2)
for c,f in [(40.2,640),(43.2,590)]: put(creak(.75,f),c,PEAK-17 if c<42 else PEAK-23,-.55)
for c in [40.35,41.35,42.35,43.35,44.0]: put(tick(),c,PEAK-18,.1)
put(filt(noise(8),150,900)*.006,40.0,0,0,.5,.1)
put(cloth(.4),41.7,PEAK-22); put(breath(.7),41.0,PEAK-24)
put(breath(1.1,2000),45.7,PEAK-22)
drag=filt(noise(4.6),2500,6000)*(filt(np.abs(noise(4.6)),None,18)**3); put(norm(drag),43.4,PEAK-40,0,1.5,.1)
put(tap(),47.6,PEAK-20); put(norm(filt(noise(1.5),700,3000)*env(int(1.5*SR),.15,.4)),47.95,PEAK-34)

# ---- the same file again ----
x=mega
e=np.sqrt(np.convolve(x**2,np.ones(480)/480,'same'))
END=float(os.environ.get('DBURST','0')) 
import json
# final /d/ burst: last sharp rise in the sample's energy
idx=np.where(e>.04*e.max())[0]
sp_=json.load(open('burst.json'))['t'] if os.path.exists('burst.json') else None
burst=sp_ or (idx[-1]/SR-.25)
start=49.86-burst
i=int(start*SR); seg=x[:int(49.9*SR)-i]
mix[int(47.95*SR):]*=1   # bed underneath stays almost silent
put(seg,start,0,-.4)
mix[int(49.9*SR):]=0
mix[int(49.9*SR)-96:int(49.9*SR)]*=np.linspace(1,0,96)[:,None]
print('mega len',len(mega)/SR,'burst',burst,'start2',start,'peak',np.abs(mix).max())
mix*=min(1,.9/np.abs(mix).max())
save('mix.wav',mix)
