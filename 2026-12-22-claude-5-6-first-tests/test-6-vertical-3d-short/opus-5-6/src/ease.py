import math
def lin(t): return t
def io(t): return t*t*(3-2*t)
def in2(t): return t*t
def in3(t): return t**3
def out2(t): return 1-(1-t)**2
def out3(t): return 1-(1-t)**3
def back(t):
    c=1.9; return 1+(c+1)*(t-1)**3+c*(t-1)**2
def inback(t):
    c=1.9; return (c+1)*t**3-c*t**2
def el(t):
    if t<=0: return 0
    if t>=1: return 1
    return 2**(-9*t)*math.sin((t*8-.75)*2*math.pi/3)+1
def hold(t): return 0 if t<1 else 1
E_={'lin':lin,'io':io,'in2':in2,'in3':in3,'out2':out2,'out3':out3,'back':back,'inback':inback,'el':el,'hold':hold}
class K:
    """Keyframe track. keys: (frame, value[, ease into this key]); value float or tuple."""
    def __init__(s,*keys): s.k=[(k[0],k[1],E_[k[2]] if len(k)>2 else io) for k in keys]
    def __call__(s,f):
        k=s.k
        if f<=k[0][0]: return k[0][1]
        for a,b in zip(k,k[1:]):
            if f<b[0]:
                t=b[2]((f-a[0])/(b[0]-a[0])); u,v=a[1],b[1]
                if isinstance(u,(tuple,list)): return tuple(p+(q-p)*t for p,q in zip(u,v))
                return u+(v-u)*t
        return k[-1][1]
class S:
    """Step track for discrete values: (frame, value)"""
    def __init__(s,*keys): s.k=keys
    def __call__(s,f):
        v=s.k[0][1]
        for t,x in s.k:
            if f>=t: v=x
        return v
def shake(f,f0,amp,dur=12,freq=2.4,seed=0):
    if f<f0 or f>f0+dur: return 0.0
    d=(1-(f-f0)/dur)**2
    return amp*d*math.sin((f-f0)*freq+seed*1.7+.9)
