"""Soundtrack synthesised in numpy, cued to the animation frames. -> audio.wav (48k stereo, 10 s)"""
import numpy as np, sys
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=48000; N=SR*10; t=np.arange(N)/SR; r=np.random.default_rng(11); F=lambda f:(f-1)/24
L=np.zeros(N); Rr=np.zeros(N); wetL=np.zeros(N); wetR=np.zeros(N)
def bp(x,lo,hi,o=2): return sosfilt(butter(o,[lo,hi],'band',fs=SR,output='sos'),x)
def lp(x,f,o=2): return sosfilt(butter(o,f,'low',fs=SR,output='sos'),x)
def put(x,at,g=1.0,pan=0.0,wet=.25):
    i=int(at*SR); x=x[:max(0,N-i)]; a=np.cos((pan+1)*np.pi/4); b=np.sin((pan+1)*np.pi/4)
    if len(x)<=0: return
    L[i:i+len(x)]+=x*g*a; Rr[i:i+len(x)]+=x*g*b; wetL[i:i+len(x)]+=x*g*a*wet; wetR[i:i+len(x)]+=x*g*b*wet
env=lambda n,a,d: np.minimum(1,np.arange(n)/SR/a)*np.exp(-np.arange(n)/SR/d)
# air: soft wind breathing through broken panes
for ch,s in((L,1),(Rr,2)):
    q=np.random.default_rng(s); w=lp(np.cumsum(q.standard_normal(N))*.0,100)+bp(q.standard_normal(N),90,520,1); m=.6+.4*np.sin(2*np.pi*.13*t+s); ch+=w*.022*m+bp(q.standard_normal(N),2500,7000,1)*.0022*(.6+.4*np.sin(2*np.pi*.21*t+2*s))
# birds: short FM chirp phrases, distant (mostly reverb)
def chirp(f0,f1,d,vib=0,vf=30): n=int(d*SR); u=np.arange(n)/n; f=f0+(f1-f0)*u+vib*np.sin(2*np.pi*vf*np.arange(n)/SR); return np.sin(2*np.pi*np.cumsum(f)/SR)*np.sin(np.pi*u)**1.3
for at,pan,ph in((.35,-.7,[(3900,4700,.07),(4700,3600,.09),(3900,4800,.07),(4800,3500,.10)]),(1.55,.65,[(5200,5900,.05)]*5),(3.3,-.5,[(3000,3500,.16),(3500,2800,.20)]),(4.6,.8,[(5200,5900,.05)]*4),(6.9,-.75,[(3900,4700,.07),(4700,3600,.09),(4100,5000,.08)]),(8.55,.45,[(3000,3600,.15),(3600,4200,.12),(4200,3000,.22)]),(9.3,-.3,[(5400,6000,.05)]*3)):
    q=at
    for a,b,d in ph: put(chirp(a,b,d,120),q,.016*r.uniform(.7,1),pan,1.5); q+=d+r.uniform(.03,.06)
# servo whirrs: pitch follows joint speed
def servo(f0,f1,g,base=210,top=520):
    a,b=F(f0),F(f1); n=int((b-a)*SR); u=np.arange(n)/n; sp=np.sin(np.pi*u)**.7; ph=2*np.pi*np.cumsum(base+(top-base)*sp)/SR; x=(np.sin(ph)+.45*np.sin(2*ph+.3)+.28*np.sin(3.01*ph)+.12*np.sin(7*ph))*(1+.25*np.sin(2*np.pi*46*u*(b-a))); x+=bp(r.standard_normal(n),900,3800,1)*.35; put(lp(x,3400)*np.sin(np.pi*u)**.5,a,g*.0135,-.12,.35)
for a,b,g,lo,hi in((9,18,.5,330,560),(31,43,.9,190,420),(49,63,1.25,120,330),(64,74,.6,180,340),(77,88,.6,170,330),(91,98,.5,180,320),(105,117,1.0,160,430),(110,124,.8,220,420),(174,186,.8,230,520),(188,206,.8,180,360),(202,212,.55,300,620)): servo(a,b,g,lo,hi)
# strain: low hum while holding the load
a,b=F(114),F(178); n=int((b-a)*SR); u=np.arange(n)/SR; h=np.sin(2*np.pi*(118+1.5*np.sin(2*np.pi*7.5*u))*u)+.5*np.sin(2*np.pi*236*u); put(h*np.minimum(1,np.minimum(u/.3,(b-a-u)/.4)),a,.0065,-.1,.2)
# metal: can leaves the sill, handle creak, slosh
def metal(fs,d,seed): n=int(d*4*SR); q=np.random.default_rng(seed); return sum(np.sin(2*np.pi*f*np.arange(n)/SR+q.uniform(0,6))*np.exp(-np.arange(n)/SR/(d*q.uniform(.5,1)))*q.uniform(.4,1) for f in fs)
put(metal([612,1130,1740,2630,3920],.07,1)*env(int(.28*SR),.001,.08),F(51),.030,-.05,.5); put(metal([540,980,2210],.05,2),F(57),.014,-.05,.5); put(metal([830,1490,2950],.05,3),F(207),.016,0,.5)
for f,g in((56,1),(75,.8),(89,.9),(99,.6),(113,.7),(186,.35),(208,.35)):
    n=int(.42*SR); u=np.arange(n)/SR; x=bp(r.standard_normal(n),240,900,1)*np.sin(np.pi*np.minimum(1,u/.42))**2*(1+.8*np.sin(2*np.pi*(7+4*u)*u)); put(x,F(f),.030*g,-.05,.3)
# footsteps: thud on old timber + tiny rattle
for f,g in((74,.85),(88,1.0),(98,.6)):
    n=int(.35*SR); u=np.arange(n)/SR; x=np.sin(2*np.pi*(68*u+22*.03*(1-np.exp(-u/.03))))*np.exp(-u/.055)+.35*bp(r.standard_normal(n),250,1400,1)*np.exp(-u/.018); put(x,F(f),.135*g,-.15,.35); put(metal([1850,2740,4100],.02,int(f)),F(f)+.012,.007*g,-.1,.4)
# water: sum of thousands of tiny rising-pitch bubbles + soft hiss
a,b=F(119.5),F(177.5); k=1500; at=np.sort(r.uniform(a,b,k)); 
for x0 in at:
    d=r.uniform(.006,.030); n=int(d*5*SR); u=np.arange(n)/SR; f0=r.lognormal(np.log(1500),.50); lv=min(1,(x0-a)/.35,(b-x0)/.30+.15); put(np.sin(2*np.pi*(f0*u+f0*r.uniform(.5,3.5)*u*u))*np.exp(-u/d)*np.minimum(1,u/.0008),x0+.06,.019*lv*r.uniform(.3,1.4),r.uniform(-.05,.30),.25)
n=int((b-a+.1)*SR); u=np.arange(n)/SR; put(bp(r.standard_normal(n),1800,8500,1)*np.minimum(1,np.minimum(u/.3,(b-a+.1-u)/.3)),a+.05,.015,.12,.2)
for f in(184,193,206): d=.03; n=int(.2*SR); u=np.arange(n)/SR; put(np.sin(2*np.pi*(900*u+5200*u*u))*np.exp(-u/d)*np.minimum(1,u/.001),F(f)+.09,.040,.15,.8)
# the happy chirp + a warm pad that opens with the plant
for i,(f,d) in enumerate(((784,.10),(1175,.17))): n=int(d*2*SR); u=np.arange(n)/SR; put((np.sin(2*np.pi*f*u+.6*np.sin(2*np.pi*f*2*u))+.2*np.sin(2*np.pi*f*3*u))*np.minimum(1,u/.008)*np.exp(-u/d),F(210)+i*.13,.026,-.15,.7)
g=np.clip((t-5.6)/3.2,0,1)**2*np.clip((10.0-t)/.9,0,1)
for f,p in((146.8,-.4),(220.0,.4),(293.7,-.2),(370.0,.3),(440.0,0),(587.3,.1)):
    for dt in(-.35,.4): x=np.sin(2*np.pi*(f+dt)*t+r.uniform(0,6))*g*(.8+.2*np.sin(2*np.pi*.4*t+f)); put(x,0,.0068*(220/f)**.3,p,.5)
# room: airy glasshouse reverb
n=int(1.7*SR); u=np.arange(n)/SR
for w,ch,s in((wetL,L,5),(wetR,Rr,6)): ir=bp(np.random.default_rng(s).standard_normal(n),220,6500,1)*np.exp(-u/.38)*np.minimum(1,u/.012); ch+=fftconvolve(w,ir)[:N]*.055
S=np.stack([L,Rr],1); S*=np.clip(t/.35,0,1)[:,None]*np.clip((10-t)/.45,0,1)[:,None]; pk=np.abs(S).max(); S=np.tanh(S/pk*1.25)*.60; wavfile.write(sys.argv[1],SR,(S*32767).astype(np.int16)); print('peak before norm %.3f'%pk,'rms dB',[round(20*np.log10(S[int(a*SR):int((a+1)*SR)].std()+1e-9),1) for a in range(10)])
