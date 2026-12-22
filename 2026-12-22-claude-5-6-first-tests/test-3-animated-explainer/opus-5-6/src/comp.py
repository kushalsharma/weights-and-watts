"""Titles, labels, wipes. comp.py stills <out.png> <cols> f,f,f | comp.py chunk <a> <b> <out.mkv>"""
import sys, os, json, glob, subprocess, functools, numpy as np, skia, uharfbuzz as hb
import timeline as T
S = '/tmp/claude-1000/s/423651580082/scratchpad'; FD = '/usr/share/fonts/opentype/dosis/Dosis-%s.otf'
RED, BLUE, YEL, INK, WHITE = 0xFFE8321E, 0xFF1F4BFF, 0xFFFFB90F, 0xFF1B1D26, 0xFFFFFFFF
FACE = {k: skia.Typeface.MakeFromFile(FD % k) for k in ('ExtraBold', 'Bold')}
HBF = {k: hb.Font(hb.Face(hb.Blob.from_file_path(FD % k))) for k in FACE}
def al(c, a): return (int(max(0, min(1, a))*(c >> 24)) << 24) | (c & 0xFFFFFF)
@functools.lru_cache(None)
def shape(txt, face):
    b = hb.Buffer(); b.add_str(txt); b.guess_segment_properties(); hb.shape(HBF[face], b, {'kern': True}); x = 0; g, p = [], []
    for i, q in zip(b.glyph_infos, b.glyph_positions): g.append(i.codepoint); p.append((x+q.x_offset)/HBF[face].face.upem); x += q.x_advance
    return g, p, x/HBF[face].face.upem
def width(txt, size, face='ExtraBold'): return shape(txt, face)[2]*size
def text(c, txt, x, y, size, col, face='ExtraBold', jit=0., t=0., seed=0):
    g, p, w = shape(txt, face); f = skia.Font(FACE[face], size); f.setSubpixel(True); f.setEdging(skia.Font.Edging.kAntiAlias); f.setHinting(skia.FontHinting.kNone); b = skia.TextBlobBuilder()
    pos = [skia.Point(q*size+jit*np.sin(t*131+i*2.4+seed), jit*1.15*np.sin(t*157+i*1.7+seed*3)) for i, q in enumerate(p)]; b.allocRunPos(f, g, pos); c.drawTextBlob(b.make(), x, y, skia.Paint(Color=col, AntiAlias=True))
E1 = lambda x: 1-(1-min(1, max(0, x)))**4
def headline(c, t, a, b, lines, x, y, size=92, lh=1.04, cols={}, jit=0., flip=None, stag=.055, col=INK):
    """Words rise in one after another; y is the baseline of the last line."""
    if t < a or t > b: return
    out = max(0, (t-(b-.2))/.2); n = 0
    for li, ln in enumerate(lines):
        yy = y-(len(lines)-1-li)*size*lh; xx = x
        for w in ln.split(' '):
            k = (t-a-n*stag)/.42; e = E1(k); ww = width(w, size); cc = cols.get(w.strip('.,:'), col)
            if k > 0:
                c.save(); c.translate(xx, yy+(1-e)*58-out*out*22)
                if flip and w.strip('.,') == flip[0]: th = flip[1](t); c.translate(ww/2, -size*.30); c.scale(1, np.cos(th)); c.translate(-ww/2, size*.30)
                text(c, w, 0, 0, size, al(cc, min(1, k*2.2)*(1-out)), jit=jit, t=t, seed=n); c.restore()
            xx += ww+size*.235; n += 1
def back(x, s=1.6): x = min(1, max(0, x))-1; return x*x*((s+1)*x+s)+1
def pill(c, txt, cx, cy, size=44, bg=INK, fg=WHITE, k=1., out=0., left=False, alpha=1.):
    """Label. k 0..1 pops it in. left: cx is the left edge."""
    if k <= 0 or out >= 1: return
    w = width(txt, size, 'Bold')+size*1.05; h = size*1.42; s = back(k)*(1-.12*out); X = cx if left else cx-w/2; c.save(); c.translate(X+w/2, cy); c.scale(s, s); a = min(1, k*3)*(1-out)*alpha
    c.drawRoundRect(skia.Rect.MakeXYWH(-w/2, -h/2, w, h), h/2, h/2, skia.Paint(Color=al(bg, a), AntiAlias=True)); text(c, txt, -w/2+size*.525, size*.305, size, al(fg, a), 'Bold'); c.restore(); return w
def leader(c, p, q, k, out=0., col=INK):
    if k <= 0 or out >= 1: return
    k = E1(k); p, q = np.array(p), np.array(q); r = p+(q-p)*k; c.drawLine(*p, *r, skia.Paint(Color=al(col, 1-out), AntiAlias=True, StrokeWidth=5, StrokeCap=skia.Paint.kRound_Cap)); c.drawCircle(*r, 11, skia.Paint(Color=al(col, 1-out), AntiAlias=True)); c.drawCircle(*r, 6, skia.Paint(Color=al(WHITE, 1-out), AntiAlias=True))
def seg(t, a, b, d=.35, o=.2): return (t-a)/d, max(0, (t-(b-o))/o)

# ---- frames from Blender
def src(shot, f):
    p = f'{S}/fr/{shot}/{f:04d}.png'
    if os.path.exists(p): return p
    if os.environ.get('DRAFT'):
        L = glob.glob(f'{S}/fr/{shot}/????.png')+glob.glob(f'{S}/pv_{shot}/????.png'); return min(L, key=lambda q: abs(int(q[-8:-4])-f))
    raise FileNotFoundError(p)
def meta(shot, f): return json.load(open(src(shot, f)[:-4]+'.json'))
def img(shot, f): return skia.Image.open(src(shot, f))
def draw(c, im): c.drawImageRect(im, skia.Rect.MakeWH(1920, 1080), skia.SamplingOptions(skia.FilterMode.kLinear))
def shot_at(t): return 'cabin' if t < 10 else 'waves' if t < 35 else 'cup' if t < 47.5 else 'cabin'
_track = {}
def track(f):
    """Follow one squeeze and one stretch while time is slowed down."""
    if not _track:
        hx, lx = 1010., 1330.
        for g in range(396, 520):
            m = meta('waves', g)
            if g == 396: hx = min(m['hi'], key=lambda p: abs(p[0][0]-850))[0][0]; lx = min(m['lo'], key=lambda p: abs(p[0][0]-hx-240))[0][0]
            h = min(m['hi'], key=lambda p: abs(p[0][0]-hx)); l = min(m['lo'], key=lambda p: abs(p[0][0]-lx)); hx, lx = h[0][0], l[0][0]; _track[g] = (h, l)
    return _track[min(519, max(396, f))]

def dash(c, x, y0, y1, a): c.drawLine(x, y0, x, y1, skia.Paint(Color=al(INK, a), AntiAlias=True, StrokeWidth=5, StrokeCap=skia.Paint.kRound_Cap, PathEffect=skia.DashPathEffect.Make([1, 14], 0)))
CX, CY = 110, 985
def overlay(c, t, f):
    # 1-2 cabin
    if t < 10.2:
        j = 2.6*(1-float(T.anc(t, 'A1'))); H = lambda *a, **k: headline(c, t, *a, CX, CY, **k)
        H(.30, 2.75, ['A plane cabin', 'is loud.'], jit=j); H(2.9, 5.35, ['Now switch on', 'noise cancelling.'], jit=j); H(5.75, 7.35, ['Gone.'], size=150, stag=0)
        H(7.5, 9.75, ['How do', 'headphones', 'do that?'], size=88)
    # 3 pushed air
    elif t < 20.3:
        H = lambda *a, **k: headline(c, t, *a, CX, 172, **k)
        H(10.45, 13.0, ['Sound is air, pushed and pulled.']); H(13.15, 14.95, ['Pushes squeeze it. Pulls stretch it.'])
        H(15.05, 17.45, ['Draw that as a line: a wave.'], cols={'wave': RED}); H(17.6, 20.15, ['Push faster, and you hear a hum.'], cols={'hum': RED})
        if t > 13.2 and t < 17.3:
            h, l = track(f)
            for (p, a0, txt, bg, fg, m) in ((h, 13.35, 'squeezed', RED, WHITE, .15), (l, 14.05, 'stretched', WHITE, INK, .41)):
                k, o = seg(t, a0, 17.2); x = p[0][0]; y0, y1 = p[0][1], p[1][1]; yc = y0+(y1-y0)*m; dr = float(T.ss(t, 15.6, 16.4))*(1-o)
                if k > 0: dash(c, x, yc+38, y0+2, min(1, k)*(1-o)); 
                if dr > 0: dash(c, x, yc-38, yc-38+(y1+18-yc+38)*dr, dr)
                pill(c, txt, x, yc, 45, bg, fg, k, o)
    # 4 copy, flip, add
    elif t < 35.2:
        H = lambda *a, **k: headline(c, t, *a, CX, 172, **k); m = meta('waves', max(f, 640)); fl = lambda t: 2*np.pi*float(T.ios(t, *T.FLIP))
        H(20.75, 22.45, ['Here is some noise.'], cols={'noise': RED}); H(22.55, 24.8, ['Copy it, and it gets louder.'], cols={'Copy': BLUE}); H(24.9, 27.1, ['Now flip the copy.'], cols={'copy': BLUE}, flip=('flip', fl))
        H(27.25, 29.35, ['Silence.'], stag=0); H(29.4, 31.2, ['Take the copy away.'], cols={'copy': BLUE}); H(31.25, 32.45, ['Put it back.']); H(32.6, 34.8, ['Every push meets an equal pull.'])
        o = max(0, (t-32.1)/.25); ry = [m['rows'][i][1] for i in range(3)]; px = 172
        pill(c, 'Noise', px, ry[0], 52, RED, WHITE, (t-20.95)/.35, o, True)
        gone = float(T.ss(t, *T.OFF)-T.ss(t, *T.ON)); ch = t > 26.05; kk = (t-T.COPY[0]-.35)/.35 if not ch else 1.
        sq = abs(np.cos(float(T.flip_angle(t)))) if T.FLIP[0] < t < T.FLIP[1] else 1.; c.save(); c.translate(0, ry[1]); c.scale(1, max(.02, sq)); pill(c, 'Flipped copy' if ch else 'Copy', px, 0, 52, BLUE, WHITE, kk, o, True, alpha=1-gone*.82); c.restore()
        pill(c, 'You hear', px, ry[2], 52, YEL, INK, (t-21.35)/.35, o, True)
        for s_, y, a0 in (('+', ry[1], T.COPY[0]+.35), ('=', ry[2], 21.35)):
            k = min(1, max(0, (t-a0)/.25)); text(c, s_, 112, y+18, 64, al(INK, k*(1-min(1, o))*(1 if s_ == '=' else 1-gone*.8)))
    # 5 inside the cup
    elif t < 47.7:
        m = meta('cup', f); H = lambda *a, **k: headline(c, t, *a, k.pop('x', CX), CY, **k); H(35.45, 37.35, ['Headphones do this live.'])
        for i, (a, b, tx, cl) in enumerate(((T.STEP1, 39.9, 'A microphone hears the noise.', {'noise': RED}), (T.STEP2, 42.4, 'A chip makes the flipped copy.', {'flipped': BLUE, 'copy': BLUE}), (T.STEP3, 44.9, 'The speaker plays it.', {}))):
            if a <= t <= b:
                k, o = seg(t, a, b); s_ = back(min(1, k)); c.save(); c.translate(CX+42, CY-28); c.scale(s_, s_); c.drawCircle(0, 0, 45, skia.Paint(Color=al(INK, 1-o), AntiAlias=True)); d = str(i+1); text(c, d, -width(d, 62)/2, 21, 62, al(WHITE, 1-o)); c.restore(); headline(c, t, a+.05, b, [tx], CX+112, CY, size=82, cols=cl)
        H(45.0, 47.2, ['All in under a thousandth of a second.'], size=76)
        def tag(a, txt, at, pt, **k):
            q, o = seg(t, a, 47.2); leader(c, at, pt, (t-a-.08)/.35, o); pill(c, txt, *at, 47, INK, WHITE, q, o)
        tag(36.7, 'your ear', (1560, 700), m['ear'] if 0 else (1430, 520)); tag(T.STEP1+.1, 'microphone', (222, 92), (m['mic'][0]+6, m['mic'][1]-6)); tag(T.STEP2+.1, 'chip', (840, 60), (m['chip'][0]+45, m['chip'][1]+22)); tag(T.STEP3+.1, 'speaker', (620, 862), (m['spk'][0]+52, m['spk'][1]-30))
    # 6-7 cabin again
    else:
        j = 2.6*(1-float(T.anc(t, 'A2'))); H = lambda *a, **k: headline(c, t, *a, CX, CY, **k)
        H(47.95, 50.3, ['It works best', 'on steady hums.'], jit=j); H(50.5, 52.5, ['Sudden sounds', 'still get through.']); H(52.7, 55.05, ['Now you can', 'hear the music.'])
        z = 72; y1, y2 = CY-146, CY-22; k = lambda a: (t-a)/.35; w1 = width('Noise', z, 'Bold')+z*1.05
        pill(c, 'Noise', CX, y1, z, RED, WHITE, k(55.3), 0, True)
        if t > 55.8: text(c, '+', CX+w1+18, y1+27, 92, al(INK, k(55.8)))
        pill(c, 'its mirror image', CX, y2, z, BLUE, WHITE, k(55.925), 0, True) if 0 else pill(c, 'flipped noise', CX+w1+84, y1, z, BLUE, WHITE, k(55.925), 0, True)
        if t > 56.55: text(c, '=', CX+4, y2+27, 92, al(INK, k(56.55)))
        pill(c, 'quiet', CX+72, y2, z, YEL, INK, k(56.65), 0, True)

ST = [(RED, 46), (BLUE, 46), (YEL, 46)]
def frame(c, f):
    t = f/30; cut = next((q for q in T.CUTS if abs(t-q) < T.WIPE), None); draw(c, img(shot_at(t), f)) if cut is None else None
    if cut is not None:
        draw(c, img(shot_at(cut-.5), f)); X = -260+2440*float(T.ios(t, cut-T.WIPE, cut+T.WIPE)); ys = np.linspace(-20, 1100, 90); xb = X+62*T.irregular(ys*.0085+t*5)
        def path(off): 
            p = skia.Path(); p.moveTo(-400, -20); [p.lineTo(float(x+off), float(y)) for x, y in zip(xb, ys)]; p.lineTo(-400, 1100); p.close(); return p
        off = sum(w for _, w in ST)
        for col, w in ST[::-1]: c.drawPath(path(off), skia.Paint(Color=col, AntiAlias=True)); off -= w
        c.save(); c.clipPath(path(0), skia.ClipOp.kIntersect, True); draw(c, img(shot_at(cut+.5), f)); c.restore()
    overlay(c, t, f)
def render(f):
    s = skia.Surface(np.zeros((1080, 1920, 4), np.uint8), colorType=skia.kRGBA_8888_ColorType) if 0 else skia.Surface(1920, 1080); c = s.getCanvas(); c.clear(0xFF000000); frame(c, f)
    return s.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType)[:, :, :3]
if __name__ == '__main__':
    if sys.argv[1] == 'stills':
        from PIL import Image
        fs = [int(x) for x in sys.argv[4].split(',')]; n = int(sys.argv[3]); w = 1920//n if n > 1 else 1920; h = w*9//16; sh = Image.new('RGB', (w*n, h*((len(fs)+n-1)//n)))
        for i, f in enumerate(fs): sh.paste(Image.fromarray(render(f)).resize((w, h), Image.LANCZOS), (i % n*w, i//n*h))
        sh.save(sys.argv[2])
    else:
        a, b, out = int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]; g = np.random.default_rng(a); G = [g.normal(0, 1.1, (1080, 1920, 1)).astype(np.float32) for _ in range(6)]
        p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '1920x1080', '-r', '30', '-i', '-', '-c:v', 'libx264rgb', '-qp', '0', '-preset', 'ultrafast', '-threads', '2', out], stdin=subprocess.PIPE)
        for f in range(a, b): p.stdin.write(np.clip(render(f)+G[f % 6]+.5, 0, 255).astype(np.uint8).tobytes())
        p.stdin.close(); sys.exit(p.wait())
