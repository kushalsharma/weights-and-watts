"""Soundtrack, synthesised from nothing. Every cancellation is literal: noise + (inverted copy of the same noise)."""
import numpy as np, sys
from scipy.signal import butter, sosfilt, fftconvolve, sosfiltfilt
from scipy.io import wavfile
import timeline as T
SR = 48000; N = int(SR*T.DUR); t = np.arange(N)/SR; rng = np.random.default_rng(11)
def bus(): return np.zeros((N, 2))
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'bandpass', fs=SR, output='sos'), x, axis=0)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'lowpass', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'highpass', fs=SR, output='sos'), x, axis=0)
def db(x): return 10**(x/20)
def add(b, x, at, g=1., pan=0.):
    i = int(round(at*SR)); x = np.asarray(x); x = x[:, None]*np.array([np.cos((pan+1)*np.pi/4), np.sin((pan+1)*np.pi/4)])*2**.5 if x.ndim == 1 else x
    if i < 0: x = x[-i:]; i = 0
    n = min(len(x), N-i)
    if n > 0: b[i:i+n] += x[:n]*g
def tt(d): return np.arange(int(d*SR))/SR
def fade(x, a=.004, r=.01):
    n, m = int(a*SR), int(r*SR); x = x.copy(); x[:n] *= np.linspace(0, 1, n)[(...,)+(None,)*(x.ndim-1)]; x[-m:] *= np.linspace(1, 0, m)[(...,)+(None,)*(x.ndim-1)]; return x
hz = lambda m: 440*2**((m-69)/12)

# ---- plane cabin noise: two engines slightly out of tune (that slow wow-wow), plus rushing air
F0 = 73.416  # D2, so the engine sits in the key of the music
def engine_noise():
    x = bus(); wob = 1+.0016*np.sin(2*np.pi*.23*t)
    for det, pan in ((1., -.35), (1.0064, .35)):
        ph = 2*np.pi*np.cumsum(F0*det*wob)/SR
        for h in range(1, 17):
            a = (.55 if h == 1 else 1.)*np.exp(-((np.log2(h*F0/235))**2)/1.9)*(.75+.5*rng.random())
            s = a*np.sin(h*ph+rng.uniform(0, 6.28))*(1+.18*np.sin(2*np.pi*rng.uniform(.3, 1.1)*t+rng.uniform(0, 6)))
            x += s[:, None]*np.array([1-.5*max(pan, 0), 1+.5*min(pan, 0)])*.12
    w = rng.normal(size=(N, 2)); w = .75*w+.45*w[:, ::-1]
    air = 2.6*bp(w, 110, 520, 1)+.95*bp(w, 500, 1900, 1)+.20*bp(w, 1800, 6500, 1); air *= (1+.10*np.interp(t, np.arange(0, 61, .5), rng.normal(size=122)))[:, None]
    x = x/x.std()*.62+air/air.std()*.78; return x/x.std()
noise = engine_noise()*db(-19.5)
lo = sosfiltfilt(butter(2, 700, 'lowpass', fs=SR, output='sos'), noise, axis=0); hi = noise-lo      # headphones catch lows first

def gate(a, b, r=.02): return T.ss(t, a-r, a+r)*(1-T.ss(t, b-r, b+r))
W = T.WIPE*.55
def cabin(shot, on):   # inverted copy fades up: lows vanish first, hiss a moment later, a trace is left as in real life
    cl = T.ss(t, on, on+.42); ch = T.ss(t, on+.10, on+.85); return noise, -(lo*(cl*.994)[:, None]+hi*(ch*.965)[:, None])
primary, copy = bus(), bus()
n, c = cabin('A1', T.CLICK1); g = (gate(0, 10., .02)*T.ss(t, 0, .04)*(1-T.ss(t, 9.4, 10.1)))[:, None]; primary += n*g; copy += c*g
# shot 4: exact digital sum, sample for sample
gB = (T.ss(t, 19.6, 20.9)*(1-T.ss(t, 34.6, 35.)))[:, None]; co = T.copy_coef(t); primary += noise*db(-2.0)*gB; copy += noise*db(-2.0)*gB*co[:, None]
n, c = cabin('C', T.ANC3[0]); g = (T.ss(t, 34.75, 35.35)*(1-T.ss(t, 47.2, 47.5)))[:, None]*db(-1); primary += n*g; copy += c*g
n, c = cabin('A2', T.CLICK4); g = T.ss(t, 47.3, 47.75)[:, None]*(1-.5*T.ss(t, 52, 54)[:, None]); primary += n*g; copy += c*g
heard = primary+copy

# ---- instruments
def pluck(m, d=1.6, g=1., bright=1.):   # soft marimba
    x = tt(d); f = hz(m); y = np.sin(2*np.pi*f*x)*np.exp(-x*3.4)+.32*bright*np.sin(2*np.pi*f*3.99*x)*np.exp(-x*13)+.12*bright*np.sin(2*np.pi*f*9.2*x)*np.exp(-x*32)+.22*np.sin(2*np.pi*f*2*x)*np.exp(-x*5)
    k = lp(np.random.default_rng(int(m*7)).normal(size=len(x)), 2500)*np.exp(-x*160)*.35*bright; return fade((y+k)*g, .002, .05)
def bell(m, d=2.8, g=1.):
    x = tt(d); f = hz(m); y = sum(a*np.sin(2*np.pi*f*r*x)*np.exp(-x*k) for a, r, k in ((1, 1, 1.5), (.5, 2.0, 2.4), (.28, 3.01, 4), (.16, 4.2, 7), (.08, 5.43, 11))); return fade(y*g, .002, .1)
def pad(ms, d, g=1., cut=1500):
    x = tt(d); y = np.zeros((len(x), 2)); r = np.random.default_rng(3)
    for m in ms:
        for ch in (0, 1):
            for det in (-.09, .02, .10): 
                f = hz(m+det*(1 if ch else -1)); p0 = r.uniform(0, 6.28); y[:, ch] += sum(np.sin(2*np.pi*f*h*x+p0*h)/h**1.25 for h in range(1, 9) if f*h < 9000)
    y = lp(y, cut)/len(ms)/3; e = np.minimum(1, x/.5)*np.minimum(1, (d-x)/.7); return y*e[:, None]*g
def bass(m, d, g=1.):
    x = tt(d); f = hz(m); y = np.sin(2*np.pi*f*x)+.45*np.sin(4*np.pi*f*x)+.18*np.sin(6*np.pi*f*x); return fade(np.tanh(y*1.2)*np.exp(-x*1.1)*g, .008, .06)
def kick(g=1., f1=48, f0=150, k=26, d=.42):
    x = tt(d); return fade(np.sin(2*np.pi*(f1*x+(f0-f1)/k*(1-np.exp(-k*x))))*np.exp(-x*8.5)*g, .001, .03)
def shaker(g=1., d=.09): x = tt(d); return hp(rng.normal(size=len(x)), 6000)*np.exp(-x*48)*np.minimum(1, x/.006)*g
def whoosh(d, f0, f1, g=1., peak=.6):
    x = tt(d); u = x/d; n = rng.normal(size=(len(x), 2)); out = np.zeros_like(n); k = 40; e = (u/peak)**2*(u < peak)+(1-(u-peak)/(1-peak))**2*(u >= peak)
    fs = np.linspace(0, 1, k); 
    for i in range(k):
        w = np.maximum(0, 1-np.abs(u*(k-1)-i)); a, b = int(max(0, (i-1)/(k-1)*len(x))), int(min(len(x), (i+1)/(k-1)*len(x))+1); f = f0*(f1/f0)**fs[i]; s = n[max(0, a-400):b]; out[a:b] += bp(s, f*.7, f*1.4, 1)[a-max(0, a-400):]*w[a:b, None]
    pan = np.stack([np.cos(u*np.pi/2), np.sin(u*np.pi/2)], -1)*1.2; return fade(out*e[:, None]*pan*g, .01, .02)
def switch(g=1.):
    x = tt(.09); r = np.random.default_rng(5); y = bp(r.normal(size=len(x)), 1800, 7000)*np.exp(-x*260); y2 = np.roll(bp(r.normal(size=len(x)), 700, 3500)*np.exp(-x*150), int(.038*SR))*(x > .038); return fade((y+y2*1.4)*g, .0005, .01)
def drop(g=1.):       # the "door closing on the noise" feeling
    x = tt(1.1); f = 34+150*np.exp(-x*5.5); return fade(np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-x*3.2)*np.minimum(1, x/.03)*g, .01, .1)

music, fx, dry = bus(), bus(), bus()     # music and fx get reverb, dry does not
B = T.BEAT
# shots 1-2
add(dry, switch(.55), T.CLICK1, 1, .1); add(fx, drop(.50), T.CLICK1+.02)
for i, m in enumerate((69, 74)): add(fx, bell(m, 1.4, .075), T.CLICK1+.10+.13*i, 1, .15)
for b, m, p in ((0, 62, -.2), (.5, 66, .1), (1, 69, .25), (2, 74, -.1), (2.5, 73, .2), (3, 69, 0), (3.5, 76, .3)): add(music, pluck(m, g=.15), 7.5+b*B, 1, p)
add(music, bass(38, 1.6, .13), 7.5); add(music, pad((50, 57, 62, 66), 3.1, .11), 7.1)
# shot 3: one push of the speaker = one thump, on the beat, then faster and faster until it is a pitch
tg = np.arange(9.9, 21, 1/2000); ph = T.src_phase(T.tau(tg))/(2*np.pi); k = np.floor(ph); hit = tg[1:][np.diff(k) > 0]
def thump(g): return kick(g, 52, 170, 30, .36)+.0
def puff(g): x = tt(.22); return lp(rng.normal(size=len(x)), 900)*np.exp(-x*24)*np.minimum(1, x/.012)*g
for h in hit[hit < T.HUM[0]]: add(dry, thump(.62), h); add(fx, puff(.75), h+.01, 1, -.3); add(fx, puff(.35), h+.30, 1, .45)
x0, x1 = T.HUM[0], 20.35; sel = (t >= x0) & (t < 21.2); u = np.clip((t[sel]-x0)/(x1-x0), 0, 1); fr = .8*(F0/.8)**(u**.9); p = np.cumsum(fr)/SR; idx = np.where(np.diff(np.floor(p)) > 0)[0]; tr = np.zeros(sel.sum()+SR)
for i in idx:
    f = fr[i]; d = min(.36, 1.6/f+.012); y = kick(.62*(f/.8)**-.30, 52, 170+f*2, 30, max(d, .03)); tr[i:i+len(y)] += y[:len(tr)-i]
tr = tr[:sel.sum()]*(1-T.ss(t[sel], 20.1, 20.9)); tr = np.tanh(tr*1.1); y = bus(); y[sel] = tr[:, None]; dry += y
ch = [(10.0, 38, (62, 66, 69, 74)), (12.5, 35, (59, 62, 66, 69)), (15.0, 31, (59, 62, 67, 71)), (17.5, 33, (57, 61, 64, 69))]
for i, (s, b, ns) in enumerate(ch):
    add(music, bass(b+(12 if b < 33 else 0), 2.2, .12), s); add(music, pad([n-12 for n in ns[:3]]+[ns[3]-12], 2.9, .085 if i < 3 else .06), s-.15)
    for j, q in enumerate((0, 1.5, 2, 3, 3.5)):
        if i == 3 and q > 1.5: break
        add(music, pluck(ns[j % 4]+(12 if j == 3 else 0), g=.11), s+q*B, 1, (-1)**j*.25)
add(fx, pluck(74, g=.18), 13.35, 1, -.2); add(fx, pluck(62, g=.20), 14.05, 1, .2)       # squeezed / stretched labels
sel = (t >= T.DRAW[0]) & (t < T.DRAW[1]+.15); ts = t[sel]; dr = T.ios(ts, *T.DRAW); X = -2.6+10.2*dr; pr = np.cos(T.src_phase(T.tau(ts)-(X+2.75)/T.AIR_C)); f = 370*2**(pr*.5); y = np.sin(2*np.pi*np.cumsum(f)/SR); y += .2*np.sin(4*np.pi*np.cumsum(f)/SR)
yy = bus(); yy[sel] = (y*T.ss(ts, 15.05, 15.3)*(1-T.ss(ts, 16.6, 16.9)))[:, None]*np.stack([1-.6*dr, .4+.6*dr], -1)*.055; fx += yy     # the pen "sings" the wave it draws
# shot 4: only the noise and small dry ticks, so silence is silence
for a, m in ((20.95, 62), (21.35, 69)): add(dry, pluck(m, .5, .10), a)
add(dry, pluck(74, .6, .16), T.COPY[0]); add(dry, switch(.16), T.OFF[0]); add(dry, switch(.16), T.ON[0])
for i in range(6): add(fx, pluck((62, 66, 69, 74, 78, 81)[i], 1.2, .085), 32.95+i*.09, 1, -.5+i*.2)
add(music, pad((50, 57, 62, 66), 2.6, .07), 32.8); add(music, bass(38, 1.8, .10), 33.125)
# shot 5: quiet groove is there from the start, buried in the noise, and is uncovered by the headphones
def groove(b, s, bars, g=1., full=False):
    prog = [(38, (62, 66, 69, 73)), (35, (62, 66, 69, 71)), (31, (59, 62, 66, 71)), (33, (61, 64, 69, 71))]
    for i in range(bars):
        r, ns = prog[i % 4]; s0 = s+i*4*B; add(b, bass(r+12, 1.3, .15*g), s0); add(b, bass(r+12, .8, .11*g), s0+2.5*B); add(b, pad([n-12 for n in ns], 4*B+.6, .10*g), s0-.1)
        for q in range(8):
            if q in (0, 3, 4, 6, 7) or full: add(b, pluck(ns[(q*3+i) % 4]+(12 if q in (3, 6) else 0), g=.10*g), s0+q*B/2, 1, .35*np.sin(q*2.1))
            add(b, shaker(.05*g*(1.4 if q % 2 else .7)), s0+q*B/2+(.02 if q % 2 else 0), 1, .3)
        for q in (0, 2): add(b, kick(.26*g), s0+q*B)
gv = bus(); groove(gv, 35., 5, .85); gv *= (T.ss(t, 35.2, 36.5)*(1-T.ss(t, 47.0, 47.5)))[:, None]; music += gv
add(fx, whoosh(1.1, 300, 1500, .30), 35.85)
for s, m in ((T.STEP1, 69), (T.STEP2, 74), (T.STEP3, 78)): add(fx, bell(m, 1.8, .16), s, 1, 0); add(dry, switch(.12), s)
add(fx, drop(.34), T.ANC3[0])
# shots 6-7
add(dry, switch(.55), T.CLICK4, 1, .1); add(fx, drop(.42), T.CLICK4+.02); [add(fx, bell(m, 1.2, .065), T.CLICK4+.10+.13*i) for i, m in enumerate((69, 74))]
add(fx, bell(78, 2.6, .20), T.DING, 1, .1); add(fx, bell(74, 2.8, .20), T.DING+.55, 1, .1)
fin = bus(); prog = [(38, (62, 66, 69, 73)), (31, (59, 62, 66, 71)), (38, (62, 66, 69, 76))]; mel = [(0, 78), (1, 76), (1.5, 74), (2.5, 69), (3, 73), (4, 74), (5, 71), (5.5, 74), (6.5, 78), (7, 76), (8, 74), (8.5, 78), (9, 81)]
for i, (r, ns) in enumerate(prog):
    s0 = T.MUSIC+i*4*B; last = i == 2; add(fin, pad([n-12 for n in ns]+[ns[1]], 2.95 if not last else 2.45, .17, 1900), s0-.08)
    if not last:
        for q, d in ((0, 1.2), (1.5, .5), (2.5, .9)): add(fin, bass(r+12 if r < 36 else r, d, .22), s0+q*B)
        for q in range(4): add(fin, kick(.42 if q % 2 == 0 else .20), s0+q*B)
        for q in range(8): add(fin, shaker(.085*(1.5 if q % 2 else .8)), s0+q*B/2+(.018 if q % 2 else 0), 1, .3); add(fin, pluck(ns[(q*3) % 4], g=.12), s0+q*B/2, 1, .45*np.sin(q*2.1))
        for q in (1, 3): x = tt(.14); add(fin, bp(rng.normal(size=len(x)), 1200, 4200)*np.exp(-x*34)*.20, s0+q*B, 1, -.1)
    else: add(fin, bass(38, 2.2, .24), s0); add(fin, kick(.42), s0)
for q, m in mel: add(fin, pluck(m, 2.0, .20, .8), T.MUSIC+q*B, 1, -.12); add(fin, bell(m+12, 1.6, .022), T.MUSIC+q*B, 1, .2)
music += fin*1.12
# scene wipes
for c in T.CUTS: add(fx, whoosh(.95, 500, 2600, .42, .55), c-.55)
# ---- space
L = int(1.7*SR); ir = rng.normal(size=(L, 2))*np.exp(-np.arange(L)/SR*3.6)[:, None]; ir = lp(hp(ir, 250), 5200); ir[:int(.012*SR)] = 0; ir /= np.sqrt((ir**2).sum(0))
def verb(x, w): return x+w*np.stack([fftconvolve(x[:, i], ir[:, i])[:N] for i in (0, 1)], -1)
music *= (.62+.0*t)[:, None]
wet = verb(music, .30)+verb(fx, .34)*.92
hold = 1-T.ss(t, 26.0, 26.9)*(1-T.ss(t, 29.30, 29.37)); wet *= hold[:, None]     # true digital silence while the waves cancel
mixd = heard+dry+wet*1.0
quiet = (t > 27.05) & (t < 29.3); 
G = db(float(sys.argv[2]) if len(sys.argv) > 2 else 3.0); mixd *= G
def limit(x, c=.86):   # smooth peak limiter with lookahead
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    pk = maximum_filter1d(np.abs(x).max(1), int(.012*SR)); g = np.minimum(1, c/np.maximum(pk, 1e-9)); g = uniform_filter1d(g, int(.008*SR)); return x*g[:, None], g
mixd, g = limit(mixd); mixd *= (1-T.ss(t, 59.55, 60.))[:, None]
if __name__ == '__main__':
    wavfile.write(sys.argv[1], SR, (np.clip(mixd, -1, 1)*32767+(rng.uniform(-.5, .5, mixd.shape)+rng.uniform(-.5, .5, mixd.shape))*(np.abs(mixd) > 1e-7)).astype(np.int16))
    r = lambda x, a, b: 20*np.log10(max(1e-9, np.sqrt((x[int(a*SR):int(b*SR)]**2).mean())))
    print('limiter max reduction dB', round(20*np.log10(g.min()), 2))
    for nm, a, b in (('cabin noise', 1, 4.8), ('after click', 6.2, 7.0), ('music alone s2', 7.5, 9.4), ('thumps', 10, 12.5), ('hum', 21, 22.4), ('copied', 23.6, 24.9), ('mid-flip', 25.9, 26.0), ('SILENCE', 27.05, 29.3), ('copy removed', 29.8, 31.1), ('back', 31.6, 32.8), ('cup noise', 38, 42), ('cup cancelled', 44, 47), ('cabin2', 47.9, 48.7), ('cabin2 cancelled', 49.8, 50.6), ('chime', 50.65, 52), ('final music', 52.6, 58)):
        print(f'{nm:18s} noise {r(primary*G,a,b):7.1f}  copy {r(copy*G,a,b):7.1f}  sum {r(heard*G,a,b):7.1f} | full mix {r(mixd,a,b):7.1f} dBFS')
