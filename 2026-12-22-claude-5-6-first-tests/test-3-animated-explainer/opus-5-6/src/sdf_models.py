"""Sculpts the soft toy shapes as signed distance fields and saves meshes. python sdf_models.py <outdir> [part]"""
import numpy as np, sys
from scipy.ndimage import map_coordinates
from skimage.measure import marching_cubes
from concurrent.futures import ProcessPoolExecutor
L = np.linalg.norm
def V(*a): return np.array(a, np.float32)
def sphere(p, c, r): return L(p-V(*c), axis=-1)-r
def ell(p, c, r):
    q = p-V(*c); r = V(*r); k0 = L(q/r, axis=-1); k1 = L(q/(r*r), axis=-1); return k0*(k0-1)/np.maximum(k1, 1e-6)
def cap(p, a, b, r0, r1=None):
    a, b = V(*a), V(*b); r1 = r0 if r1 is None else r1
    h = np.clip(((p-a)@(b-a))/((b-a)@(b-a)), 0, 1); return L(p-a-h[..., None]*(b-a), axis=-1)-(r0+(r1-r0)*h)
def rbox(p, c, h, r):
    q = np.abs(p-V(*c))-(V(*h)-r); return L(np.maximum(q, 0), axis=-1)+np.minimum(q.max(-1), 0)-r
def torus(p, c, R, r, ax=2):
    q = p-V(*c); o = [i for i in range(3) if i != ax]; return np.hypot(np.hypot(q[..., o[0]], q[..., o[1]])-R, q[..., ax])-r
def su(a, b, k): h = np.maximum(k-np.abs(a-b), 0)/k; return np.minimum(a, b)-h*h*k*.25
def sm(a, b, k): h = np.maximum(k-np.abs(a+b), 0)/k; return np.maximum(a, -b)+h*h*k*.25
def roty(p, a):
    c, s = np.cos(a), np.sin(a); q = p.copy(); q[..., 0] = c*p[..., 0]-s*p[..., 2]; q[..., 2] = s*p[..., 0]+c*p[..., 2]; return q

HR = (.80, .78, .85)
def head(p):
    d = ell(p, (0, 0, 0), HR); d = su(d, ell(p, (.12, 0, -.28), (.66, .70, .56)), .15)
    d = su(d, ell(p, (.83, 0, -.12), (.12, .115, .10)), .07)
    return su(d, cap(p, (-.05, 0, -.6), (-.12, 0, -1.30), .26, .23), .12)
def hair(p):
    rng = np.random.default_rng(4); n = 230; i = np.arange(n)+.5
    z = 1-2*i/n; a = np.pi*(1+5**.5)*i; d = np.stack([np.sqrt(1-z*z)*np.cos(a), np.sqrt(1-z*z)*np.sin(a), z], -1)
    out = ell(p, (-.07, 0, .10), (.82, .83, .87))
    out = sm(out, ell(p, (.75, 0, -.20), (.62, .74, .66)), .08)      # open the face
    out = np.maximum(out, -(p[..., 2]+.42))
    for v in d:
        hairline = .47-.10*abs(v[1])
        if v[2] < -.40 or (v[0] > .28 and v[2] < hairline): continue
        if abs(v[1]) > .80 and v[2] < .25: continue
        r = rng.uniform(.145, .215); c = v*V(.88, .86, .93)+V(-.05, 0, .06)+rng.normal(0, .02, 3)
        out = su(out, sphere(p, c, r), .045)
    band = np.maximum(np.abs(p[..., 0])-.15, 1.02-np.hypot(p[..., 1]/1.0, p[..., 2]/1.06))  # groove under the headband
    return sm(out, band, .06)
def torso(p):
    d = cap(p, (-.12, 0, -1.62), (-.10, 0, -3.0), .56, .70)
    for s in (-1, 1):
        arm = su(cap(p, (-.10, s*.52, -1.55), (.02, s*.88, -2.35), .25, .22), cap(p, (.02, s*.88, -2.35), (.78, s*.44, -2.52), .22, .18), .1)
        d = su(d, arm, .14)
    return su(d, torus(p, (-.07, 0, -1.10), .30, .105), .06)
def hands(p):
    return np.minimum(*[su(ell(p, (.98, s*.33, -2.54), (.21, .15, .15)), cap(p, (.98, s*.33, -2.48), (1.04, s*.20, -2.36), .06), .08) for s in (-1, 1)])
def seat(p):
    q = roty(p-V(-1.12, 0, 0), .13)
    d = rbox(q, (0, 0, -1.7), (.33, 1.12, 1.75), .26)
    d = su(d, rbox(q, (.02, 0, .32), (.31, .88, .64), .26), .12)
    for s in (-1, 1): d = su(d, rbox(q, (.16, s*.98, -1.95), (.36, .17, 1.4), .15), .10)
    d = sm(d, cap(q, (.36, -.6, -.40), (.36, .6, -.40), .045), .06)
    d = np.minimum(d, rbox(p, (.45, 0, -3.35), (1.4, 1.15, .42), .25))
    return d
def arms_rest(p): return np.minimum(*[su(rbox(p, (.25, s*1.30, -2.42), (.95, .16, .13), .12), rbox(p, (.0, s*1.30, -3.0), (.55, .12, .6), .1), .1) for s in (-1, 1)])
def clouds(seed):
    def f(p):
        rng = np.random.default_rng(seed); d = np.full(p.shape[:-1], 9., np.float32)
        for i in range(10):
            x = rng.uniform(-1.25, 1.25); r = rng.uniform(.30, .60)*(1-.42*abs(x)/1.25)
            d = su(d, sphere(p, (x, rng.uniform(-.25, .25), r*.65), r), .10)
        return sm(d, p[..., 2]-.02, .16)
    return f
def ear_section(p):
    """Side of a head at the right of frame, ear facing left, sliced open at y=0 (camera side removed)."""
    d = ell(p, (5.3, 0, 0), (3.15, 3.0, 5.0))
    pin = ell(p, (2.12, .12, .10), (.30, .72, 1.02)); pin = sm(pin, ell(p, (1.86, -.05, .02), (.30, .46, .64)), .16)
    d = su(d, pin, .28)
    can = cap(p, (1.6, 0, -.02), (4.05, 0, .10), .25, .17); d = sm(d, can, .16)
    return np.maximum(np.maximum(d, p[..., 0]-7.4), np.abs(p[..., 2])-4.4)
PARTS = dict(head=(head, (-1, -1, -1.5), (1.1, 1, 1), 190), hair=(hair, (-1.3, -1.25, -.7), (1.2, 1.25, 1.3), 230),
    torso=(torso, (-1, -1.4, -3.4), (1.2, 1.4, -.8), 190), hands=(hands, (.6, -.7, -2.9), (1.4, .7, -2.1), 110),
    seat=(seat, (-2.0, -1.5, -3.9), (2.0, 1.5, 1.2), 230), armrest=(arms_rest, (-1, -1.6, -3.7), (1.4, 1.6, -2.1), 150),
    cloud0=(clouds(1), (-2, -1, -.2), (2, 1, 1.5), 130), cloud1=(clouds(5), (-2, -1, -.2), (2, 1, 1.5), 130), cloud2=(clouds(9), (-2, -1, -.2), (2, 1, 1.5), 130),
    ear=(ear_section, (1.4, -.12, -4.6), (7.6, 1.7, 4.6), 350))
def build(name):
    f, lo, hi, n = PARTS[name]; lo, hi = np.array(lo, float), np.array(hi, float); h = (hi-lo).max()/n
    ax = [np.arange(lo[i], hi[i]+h, h, dtype=np.float32) for i in range(3)]; out = []
    for x0 in range(0, len(ax[0]), 24):
        out.append(f(np.stack(np.meshgrid(ax[0][x0:x0+24], ax[1], ax[2], indexing='ij'), -1)).astype(np.float32))
    vol = np.concatenate(out); v, fc, _, _ = marching_cubes(vol, 0, spacing=(h, h, h), gradient_direction='ascent')
    G = [map_coordinates(np.gradient(vol, axis=i), (v/h).T, order=1, mode='nearest') for i in range(3)]; N = np.stack(G, -1); N /= np.linalg.norm(N, axis=1, keepdims=True)+1e-9
    np.savez(f'{OUT}/{name}.npz', v=(v+lo).astype(np.float32), f=fc.astype(np.int32), n=N.astype(np.float32)); return name, len(v)
OUT = sys.argv[1]
if __name__ == '__main__':
    with ProcessPoolExecutor(6) as ex:
        for r in ex.map(build, sys.argv[2:] or PARTS): print(*r)
