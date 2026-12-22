'use strict';
const W = 1920, H = 1080;
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });

const C = { noise: '#ff6f50', anti: '#2fe3c4', white: '#f5f2ea', dim: '#9aa6c8', music: '#ffc857', ink: '#0d1226' };
let TL, SCOPE, ANCH, FRAME = 0;

// ------------------------------------------------------------------ math
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const sm = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const prog = (t, a, b) => sm((t - a) / (b - a));
const vis = (t, a, b, fi = 0.35, fo = 0.3) => prog(t, a, a + fi) * (1 - prog(t, b - fo, b));
const outBack = x => { x = clamp(x); const c = 1.6; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const TAU = Math.PI * 2;
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const mixHex = (a, b, k) => {
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16);
  const f = s => Math.round(lerp((p >> s) & 255, (q >> s) & 255, k));
  return '#' + ((1 << 24) + (f(16) << 16) + (f(8) << 8) + f(0)).toString(16).slice(1);
};
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ drawing primitives
function font(size, weight = 600) { ctx.font = `${weight} ${size}px Lato`; }

function text(str, x, y, { size = 40, weight = 600, color = C.white, align = 'center', alpha = 1, spacing = 0, shadow = true } = {}) {
  if (alpha <= 0.003) return;
  ctx.save();
  ctx.globalAlpha *= alpha; font(size, weight); ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = spacing + 'px';
  if (shadow) { ctx.shadowColor = 'rgba(3,5,14,.75)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 2; }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
  ctx.restore();
}

/* headline made of coloured segments, words rise in one after another */
function headline(segs, t, a, b, { y = 150, size = 78, weight = 900, x = W / 2, stagger = 0.055 } = {}) {
  if (t < a || t > b) return;
  font(size, weight);
  ctx.letterSpacing = '0px';
  const words = [];
  for (const [s, col] of segs) for (const w of s.split(/(\s+)/)) if (w.length) words.push([w, col || C.white]);
  const widths = words.map(w => ctx.measureText(w[0]).width);
  let cx = x - widths.reduce((p, q) => p + q, 0) / 2;
  let k = 0;
  words.forEach(([w, col], i) => {
    if (w.trim()) {
      const p = prog(t, a + k * stagger, a + k * stagger + 0.32);
      const out = 1 - prog(t, b - 0.25, b);
      text(w, cx, y + (1 - p) * 26 - (1 - out) * 12, { size, weight, color: col, align: 'left', alpha: p * out });
      k++;
    }
    cx += widths[i];
  });
}

function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

function glow(path, color, width, alpha = 1, halo = 1) {
  if (alpha <= 0.003) return;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color;
  const base = ctx.globalAlpha * alpha;
  for (const [m, a] of [[5.0, 0.055 * halo], [2.6, 0.13 * halo], [1, 1]]) {
    ctx.globalAlpha = base * a; ctx.lineWidth = width * m; ctx.beginPath(); path(); ctx.stroke();
  }
  ctx.restore();
}

function wavePath(x0, x1, y, fn, step = 3) {
  return () => {
    for (let x = x0; x <= x1 + 0.1; x += step) {
      const v = y - fn(x);
      x === x0 ? ctx.moveTo(x, v) : ctx.lineTo(x, v);
    }
  };
}
const edgeFade = (x, x0, x1, w = 90) => sm((x - x0) / w) * sm((x1 - x) / w);

function circle(x, y, r, fill, alpha = 1) {
  if (alpha <= 0.003 || r <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

function arrow(x0, y0, x1, y1, color, width = 6, alpha = 1, head = 16) {
  if (alpha <= 0.003) return;
  const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
  head = Math.min(head, L * 0.6);
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - Math.cos(a) * head * 0.7, y1 - Math.sin(a) * head * 0.7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(a - 0.5), y1 - head * Math.sin(a - 0.5));
  ctx.lineTo(x1 - head * Math.cos(a + 0.5), y1 - head * Math.sin(a + 0.5));
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function note(x, y, s, color, alpha) {
  if (alpha <= 0.003) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.strokeStyle = color;
  ctx.shadowColor = color; ctx.shadowBlur = 14;
  for (const [hx, hy] of [[-14, 14], [16, 8]]) { ctx.beginPath(); ctx.ellipse(hx, hy, 9, 7, -0.4, 0, TAU); ctx.fill(); }
  ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(-6, 13); ctx.lineTo(-6, -18); ctx.lineTo(24, -24); ctx.lineTo(24, 7); ctx.stroke();
  ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(24, -22); ctx.stroke();
  ctx.restore();
}

function speakerIcon(x, y, s, color, alpha, waves = 2) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-16, -7); ctx.lineTo(-8, -7); ctx.lineTo(3, -17); ctx.lineTo(3, 17); ctx.lineTo(-8, 7); ctx.lineTo(-16, 7); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 3.5;
  for (let i = 1; i <= waves; i++) { ctx.beginPath(); ctx.arc(2, 0, 5 + i * 8, -0.8, 0.8); ctx.stroke(); }
  ctx.restore();
}

function earShape(x, y, s, color, alpha) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const outer = () => {
    ctx.moveTo(-28, 62);
    ctx.bezierCurveTo(-18, 100, 30, 104, 40, 60);
    ctx.bezierCurveTo(46, 30, 78, 16, 76, -36);
    ctx.bezierCurveTo(74, -112, -58, -114, -54, -30);
  };
  glow(outer, color, 9, alpha);
  glow(() => { ctx.moveTo(-28, -30); ctx.bezierCurveTo(-30, -80, 50, -82, 46, -32); ctx.bezierCurveTo(44, -6, 18, 0, 14, 20);
    ctx.bezierCurveTo(10, 42, -14, 44, -18, 24); }, color, 8, alpha);
  ctx.restore();
}

// ------------------------------------------------------------------ 3D frames
const cache = new Map();
async function img(path) {
  if (cache.has(path)) return cache.get(path);
  const r = await fetch(path);
  if (!r.ok) throw new Error('missing ' + path);
  const b = await createImageBitmap(await r.blob());
  cache.set(path, b);
  if (cache.size > 12) { const k = cache.keys().next().value; cache.get(k).close(); cache.delete(k); }
  return b;
}
const pad4 = n => String(n).padStart(4, '0');

/* draw a full-frame render so that render-space point (sx,sy) lands on (dx,dy) */
function place3d(im, sx, sy, dx, dy, scale, alpha = 1) {
  if (alpha <= 0.003) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(dx, dy); ctx.scale(scale, scale);
  ctx.drawImage(im, -sx, -sy); ctx.restore();
}

// ------------------------------------------------------------------ background
let grain;
function makeGrain() {
  grain = document.createElement('canvas'); grain.width = grain.height = 256;
  const g = grain.getContext('2d'), d = g.createImageData(256, 256), r = mulberry(99);
  for (let i = 0; i < d.data.length; i += 4) { const v = r() < 0.5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 4; }
  g.putImageData(d, 0, 0);
}
const DUST = (() => { const r = mulberry(5); return Array.from({ length: 70 }, () => [r() * W, r() * H, 0.8 + r() * 2.2, r() * TAU, 6 + r() * 14]); })();

function background(t) {
  const g = ctx.createRadialGradient(W / 2, H * 0.48, 80, W / 2, H * 0.48, 1200);
  g.addColorStop(0, '#18213f'); g.addColorStop(0.55, '#0e1430'); g.addColorStop(1, '#070a18');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // mood tint: warm while noisy, cool once it is quiet
  const click = TL.hook.click;
  const hookEnd = TL.shots.hook[1];
  if (t < hookEnd) {
    const warm = 1 - prog(t, click, click + 0.5), amp = clamp(SCOPE.rms[FRAME] * 6);
    for (const [col, a] of [[C.noise, warm * (0.10 + 0.10 * amp)], [C.anti, (1 - warm) * 0.08 * (1 - prog(t, hookEnd - 0.7, hookEnd))]]) {
      const q = ctx.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1150);
      q.addColorStop(0, rgba(col, 0)); q.addColorStop(1, rgba(col, a * 1.6));
      ctx.fillStyle = q; ctx.fillRect(0, 0, W, H);
    }
  }
  for (const [x, y, r, p, v] of DUST) {
    const yy = ((y - t * v) % H + H) % H, xx = x + Math.sin(t * 0.3 + p) * 18;
    circle(xx, yy, r, '#aab6e8', 0.10 + 0.07 * Math.sin(t * 0.8 + p));
  }
}

// ------------------------------------------------------------------ "you are hearing" scope
let HEAR;
function makeHear() {
  const H_ = TL.hook, K = TL.cancel, I = TL.inside, M = TL.timing, L = TL.limits, S = TL.shots, d = M.delay;
  return [
    [0.0, 'CABIN NOISE', C.noise], [H_.click + 0.2, 'NOISE CANCELLED', C.anti], [H_.click + 1.5, null],
    [S.cancel[0], '…', C.dim], [K.noiseSolo[0], 'NOISE', C.noise], [K.noiseSolo[1] + 0.1, '…', C.dim],
    [K.antiSolo[0], 'ANTI-NOISE', C.anti], [K.antiSolo[1] + 0.1, '…', C.dim],
    [K.noiseBack, 'NOISE', C.noise], [K.merge[0], 'NOISE + ANTI-NOISE', C.white], [K.merge[1], 'SILENCE', C.white], [S.cancel[1] - 0.2, null],
    [S.inside[0] + 0.3, 'CABIN NOISE', C.noise], [I.antiRamp[0] + 0.7, 'YOUR MUSIC', C.music], [S.inside[1] - 0.15, null],
    [M.toneOn, 'NOISE', C.noise], [M.antiOn + 0.05, 'SILENCE', C.white], [d[1][0] + 0.15, 'LEFTOVER NOISE', C.noise],
    [d[3][0] + 0.3, 'LOUDER NOISE', C.noise], [d[6][0] - 0.15, 'SILENCE', C.white], [M.toneOff + 0.05, null],
    [L.rumble[0], 'ENGINE RUMBLE', C.noise], [L.rumbleAnc[1] - 0.2, 'CANCELLED', C.anti], [L.voice[0], 'VOICES', C.noise],
    [L.pad[1] - 0.1, 'VOICES, MUFFLED', C.anti], [L.voice[1], null],
  ];
}
function hearing(t) {
  let i = -1;
  while (i + 1 < HEAR.length && HEAR[i + 1][0] <= t) i++;
  if (i < 0 || !HEAR[i][1]) return;
  const [, label, col] = HEAR[i];
  let s = i; while (s > 0 && HEAR[s - 1][1]) s--;
  let e = i; while (e < HEAR.length - 1 && HEAR[e][1]) e++;
  const a = vis(t, HEAR[s][0], HEAR[e][1] ? 61 : HEAR[e][0] + 0.15, 0.3, 0.3);
  const x = 1424, y = 938, w = 424, h = 104;
  ctx.save(); ctx.globalAlpha = a;
  rrect(x, y, w, h, 22); ctx.fillStyle = 'rgba(12,17,38,.86)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = rgba(col, 0.45); ctx.stroke();
  speakerIcon(x + 36, y + 28, 0.72, C.dim, 1, SCOPE.rms[FRAME] > 0.001 ? 2 : 0);
  text('YOU HEAR', x + 62, y + 35, { size: 18, weight: 700, color: C.dim, align: 'left', spacing: 3, shadow: false });
  let fs = 21;
  ctx.letterSpacing = '1px';
  while (fs > 12) { font(fs, 900); if (ctx.measureText(label).width <= w - 200) break; fs--; }
  text(label, x + w - 20, y + 36, { size: fs, weight: 900, color: col, align: 'right', spacing: 1, shadow: false });
  const wv = SCOPE.wave[FRAME], x0 = x + 22, x1 = x + w - 22, yc = y + 73;
  glow(() => {
    for (let k = 0; k < wv.length; k++) {
      const px = lerp(x0, x1, k / (wv.length - 1)), py = yc - 24 * Math.tanh(wv[k] * 4.2);
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
  }, col, 2.6, 1);
  ctx.restore();
}

// ------------------------------------------------------------------ SHOT 1  hook
function noiseStreams(t) {
  const click = TL.hook.click;
  const R = mulberry(21);
  const front = prog(t, click + 0.02, click + 0.75) * 1150;   // radius of the quietening shield
  for (let side = -1; side <= 1; side += 2) {
    for (let j = 0; j < 7; j++) {
      const y = 330 + j * 98 + R() * 30, sp = 260 + R() * 260, ph = R() * 100, amp = 16 + R() * 26, wl = 40 + R() * 40;
      const xa = side < 0 ? 0 : W / 2 + 430, xb = side < 0 ? W / 2 - 430 : W;
      const dist = Math.hypot((side < 0 ? xb : xa) - W / 2, y - 650);
      const calm = sm((front - dist * 0.55) / 260);
      const env = SCOPE.rms[FRAME] > 0 ? 0.75 + clamp(SCOPE.rms[FRAME] * 3, 0, 0.6) : 0.8;
      const fn = x => {
        const u = (x * -side + t * sp + ph) / wl;
        const n = Math.sin(u * 2.1) + 0.6 * Math.sin(u * 4.7 + j) + 0.45 * Math.sin(u * 9.3 + t * 23 + j * 3) + 0.3 * Math.sin(u * 0.63 + t * 5);
        const inner = side < 0 ? sm((xb - x) / 260) : sm((x - xa) / 260);
        return n * amp * env * (1 - calm) * (0.25 + 0.75 * inner);
      };
      const al = (0.25 + 0.5 * ((j * 3) % 7) / 7) * (1 - 0.8 * calm) * prog(t, 0, 0.5) * (1 - prog(t, TL.hook.title - 0.4, TL.hook.title + 0.4));
      ctx.save();
      const gr = ctx.createLinearGradient(xa, 0, xb, 0);
      const col = mixHex(C.noise, C.anti, calm);
      gr.addColorStop(side < 0 ? 0 : 1, rgba(col, 1)); gr.addColorStop(side < 0 ? 1 : 0, rgba(col, 0));
      glow(wavePath(xa, xb, y, fn, 4), gr, 3.4, al);
      ctx.restore();
    }
  }
}

async function shotHook(t) {
  const click = TL.hook.click, title = TL.hook.title;
  const fr = Math.min(239, Math.round(t * 30)), end = TL.shots.hook[1];
  const im = await img(`/build/3d/hero/${pad4(fr)}.png`);
  noiseStreams(t);
  // shield ring
  const k = (t - click) / 0.9;
  if (k > 0 && k < 1) {
    for (const [d, a] of [[0, 0.9], [0.12, 0.4]]) {
      const r = 120 + 1100 * sm(k - d * k);
      glow(() => ctx.ellipse(W / 2, 650, r, r * 0.72, 0, 0, TAU), C.anti, 4, a * (1 - k));
    }
  }
  const big = prog(t, title - 0.25, title + 0.55);
  const shake = (1 - prog(t, click, click + 0.25)) * clamp(SCOPE.rms[FRAME] * 30, 0, 3);
  const sx = Math.sin(t * 93) * shake, sy = Math.sin(t * 117) * shake;
  const fadeOut = 1 - prog(t, end - 0.35, end);
  place3d(im, 960, 556, 960 + sx, lerp(600, 690, big) + sy, lerp(0.80, 0.70, big) * (1 + 0.02 * t / end), prog(t, 0, 0.45) * fadeOut);

  headline([["You're on a plane. "], ['It’s loud.', C.noise]], t, 0.3, click - 0.1, { y: 165, size: 86 });
  headline([['Hear that? The roar '], ['just vanished.', C.anti]], t, click + 0.15, title, { y: 165, size: 80, stagger: 0.03 });
  headline([['How do ']], t, title, end, { y: 128, size: 56, weight: 600 });
  headline([['noise-cancelling', C.anti], [' headphones work?']], t, title + 0.1, end, { y: 228, size: 90 });

  // sound-on hint
  const ha = vis(t, 0.2, click - 0.1, 0.3, 0.3);
  speakerIcon(118, 1000, 1.05, C.dim, ha * (0.7 + 0.3 * Math.sin(t * 7)), 2);
  text('Turn your sound on', 156, 1010, { size: 30, color: C.dim, align: 'left', alpha: ha });

  // the switch
  const ta = vis(t, TL.hook.toggleIn, title - 0.05, 0.3, 0.35);
  if (ta > 0) {
    const on = prog(t, click, click + 0.2);
    const x = 710, y = 935 + (1 - outBack((t - TL.hook.toggleIn) / 0.45)) * 80;
    ctx.save(); ctx.globalAlpha = ta;
    rrect(x, y, 500, 96, 48); ctx.fillStyle = 'rgba(16,22,48,.92)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = rgba(mixHex('#59638c', C.anti, on), 0.8); ctx.stroke();
    text('Noise cancelling', x + 46, y + 60, { size: 36, weight: 700, align: 'left', shadow: false });
    rrect(x + 350, y + 22, 108, 52, 26); ctx.fillStyle = mixHex('#3b4266', '#1f9e8a', on); ctx.fill();
    circle(x + 376 + 56 * on, y + 48, 20, '#ffffff');
    // pointer
    const m = prog(t, TL.hook.toggleIn + 0.35, click - 0.05);
    const px = lerp(1330, x + 404, m), py = lerp(1090, y + 52, m);
    const press = vis(t, click - 0.1, click + 0.25, 0.1, 0.15);
    circle(px, py, 24 - 7 * press, 'rgba(255,255,255,.35)');
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, 24 - 7 * press, 0, TAU); ctx.stroke();
    const rp = (t - click) / 0.5;
    if (rp > 0 && rp < 1) { ctx.globalAlpha = ta * (1 - rp); ctx.beginPath(); ctx.arc(x + 404, y + 48, 24 + rp * 70, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
}

// ------------------------------------------------------------------ the wave shape shared with the audio
function droneRaw(th) { let s = 0; for (const [h, a, p] of TL.drone.harmonics) s += a * Math.sin(h * th + p); return s; }
let DNORM = 1;
const LAM = 520;
const shapeAt = u => (droneRaw(TAU * u / LAM) + 0.20 * Math.sin(u / 11.3) + 0.14 * Math.sin(u / 6.1 + 2) + 0.12 * Math.sin(u / 27 + 1)) / DNORM;
const LX0 = 470, LX1 = 1800, AMP = 82, LY = { a: 386, b: 588, c: 822 };
const EXPL = () => TL.cancel.explain;
function scroll3(t) {  // wave drifts, then eases to a stop for the explanation
  const v = 110, s = EXPL() - 1.0, d = 1.0;
  const t0 = TL.shots.cancel[0];
  if (t < s) return v * (t - t0);
  const u = clamp((t - s) / d);
  return v * (s - t0) + v * d * (u - u * u / 2);
}
const wave3 = (x, t, amp = AMP) => shapeAt(x - scroll3(t)) * amp * edgeFade(x, LX0, LX1, 70);

function baseline(y, x0, x1, alpha) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = 'rgba(170,182,232,.28)'; ctx.lineWidth = 2; ctx.setLineDash([3, 11]);
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.restore();
}
function laneLabel(title, sub, y, color, alpha) {
  text(title, 110, y + 6, { size: 38, weight: 900, color, align: 'left', alpha, spacing: 1 });
  if (sub) text(sub, 110, y + 44, { size: 27, weight: 500, color: C.dim, align: 'left', alpha });
}

// ------------------------------------------------------------------ SHOT 2  sound is air
const SPK = 380, EARX = 1650, LAMS = 400;
const dots = (() => {
  const r = mulberry(11), out = [];
  for (let c = 0; c < 74; c++) for (let j = 0; j < 11; j++)
    out.push([SPK + 40 + c * 15.6 + (r() - 0.5) * 9, 315 + j * 30 + (r() - 0.5) * 15, r()]);
  return out;
})();

function shotSound(t) {
  const s0 = TL.shots.sound[0], P = TL.sound.period, tau = t - s0;
  const k = TAU / LAMS, om = TAU / P;
  const ph = x => k * (x - SPK) - om * tau;
  const A = 46;
  const inA = prog(t, s0 - 0.05, s0 + 0.55);
  const s1 = TL.shots.sound[1];
  const morph = prog(t, TL.sound.morph, s1);
  const keep = inA * (1 - prog(t, TL.sound.morph, TL.sound.morph + 0.6));

  // sits lower until the graph needs the room
  const lift = 110 * (1 - prog(t, TL.sound.draw - 0.55, TL.sound.draw + 0.15));
  ctx.save(); ctx.translate(0, lift);

  // loudspeaker
  const cone = 26 * Math.sin(om * tau);
  ctx.save(); ctx.globalAlpha = keep;
  rrect(150, 385, 120, 230, 20); ctx.fillStyle = '#252e52'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#5a679b'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(270, 440); ctx.lineTo(338 + cone, 372); ctx.lineTo(338 + cone, 628); ctx.lineTo(270, 560); ctx.closePath();
  ctx.fillStyle = '#39457a'; ctx.fill(); ctx.stroke();
  glow(() => { ctx.moveTo(340 + cone, 372); ctx.quadraticCurveTo(358 + cone, 500, 340 + cone, 628); }, C.noise, 7, 1);
  ctx.restore();
  earShape(EARX + 40, 500, 1.15, C.white, keep);

  // air
  for (const [x0, y0, q] of dots) {
    const x = x0 - A * Math.sin(ph(x0));
    const p = Math.cos(ph(x0));
    const squeeze = clamp((p + 1) / 2);
    const col = mixHex('#6f7db5', '#ff8a66', sm(squeeze * 1.15 - 0.1));
    circle(x, y0, 3.2 + 2.4 * squeeze, col, keep * (0.45 + 0.55 * squeeze));
  }

  // labels riding on the squeeze and the stretch
  const la = vis(t, TL.sound.pushPull, TL.sound.draw + 0.1, 0.3, 0.4);
  if (la > 0) {
    const t0 = TL.sound.pushPull - s0;
    for (const [offset, label, col, start] of [[0, 'push', C.noise, 640], [0.5, 'pull', '#8c9ad6', 850]]) {
      const n = Math.round((start - SPK) / LAMS - t0 / P - offset);
      const x = SPK + (tau / P + n + offset) * LAMS;
      text(label, x, 705, { size: 38, weight: 900, color: col, alpha: la });
      arrow(x, 668, x, 638, col, 5, la, 14);
    }
  }

  ctx.restore();

  // the pressure graph
  const d = prog(t, TL.sound.draw, TL.sound.draw + 1.3);
  if (d > 0) {
    const gy = lerp(830, LY.a, morph);
    const x0 = lerp(SPK + 40, LX0, morph), x1 = lerp(1540, LX1, morph);
    const xe = lerp(x0, x1, d);
    const fn = x => {
      const sine = Math.cos(ph(x)) * 82;
      return lerp(sine, wave3(x, s1), morph) * (morph > 0 ? lerp(1, edgeFade(x, x0, x1, 70), morph) : 1);
    };
    baseline(gy, x0, x1, d * (1 - morph * 0.3));
    glow(wavePath(x0, xe, gy, fn), mixHex(C.white, C.noise, prog(t, TL.sound.morph, TL.sound.morph + 0.7)), 6, 1);
    if (d < 1) circle(xe, gy - fn(xe), 11, '#fff');
    const ga = prog(t, TL.sound.draw + 0.7, TL.sound.draw + 1.2) * (1 - prog(t, TL.sound.morph - 0.1, TL.sound.morph + 0.3));
    for (let n = -6; n < 16; n++) {
      const x = SPK + (tau / P + n) * LAMS;
      if (x < SPK + 60 || x > xe) continue;
      ctx.save(); ctx.globalAlpha = ga * edgeFade(x, SPK + 60, 1540, 80) * 0.6; ctx.setLineDash([4, 8]); ctx.strokeStyle = C.noise; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(x, 650); ctx.lineTo(x, gy - 90); ctx.stroke(); ctx.restore();
    }
    text('push ▲', 390, gy - 60, { size: 32, weight: 900, color: C.noise, align: 'right', alpha: ga });
    text('still air', 390, gy + 11, { size: 28, color: C.dim, align: 'right', alpha: ga });
    text('pull ▼', 390, gy + 82, { size: 32, weight: 900, color: '#8c9ad6', align: 'right', alpha: ga });
  }

  headline([['Sound is air being '], ['pushed', C.noise], [' and '], ['pulled.', '#8c9ad6']], t, s0 + 0.15, TL.sound.draw - 0.1, { y: 170, size: 80 });
  headline([['We can draw that as a '], ['wave.', C.noise]], t, TL.sound.draw + 0.05, TL.sound.morph + 0.2, { y: 170, size: 80 });
}

// ------------------------------------------------------------------ SHOT 3  opposites cancel
function shotCancel(t) {
  const c = TL.cancel, [s0, s1] = TL.shots.cancel;
  const out = 1 - prog(t, s1 - 0.35, s1);
  const on = (a, b) => vis(t, a, b, 0.12, 0.2);
  const g = prog(t, c.merge[0], c.merge[1]);
  const flip = prog(t, c.flip[0], c.flip[1]);
  const aLive = Math.max(on(c.noiseSolo[0], c.noiseSolo[1]), prog(t, c.noiseBack, c.noiseBack + 0.15));
  const bLive = Math.max(on(c.antiSolo[0], c.antiSolo[1]), prog(t, c.merge[0], c.merge[0] + 0.2));
  ctx.save(); ctx.globalAlpha = out;

  // noise lane
  const aAl = lerp(0.42, 1, aLive);
  baseline(LY.a, LX0, LX1, 0.8);
  glow(wavePath(LX0, LX1, LY.a, x => wave3(x, t)), C.noise, 6, t < c.noiseSolo[0] ? 1 : aAl, 0.6 + aLive);
  laneLabel('NOISE', null, LY.a, C.noise, prog(t, s0, s0 + 0.4));

  // the copy that flips into anti-noise
  if (t >= c.flip[0]) {
    const y = lerp(LY.a, LY.b, sm(flip * 1.15));
    const sy = Math.cos(Math.PI * prog(t, c.flip[0] + 0.25, c.flip[1]));   // 1 → -1
    const col = mixHex(C.noise, C.anti, prog(t, c.flip[0] + 0.45, c.flip[1]));
    baseline(y, LX0, LX1, 0.8 * flip);
    glow(wavePath(LX0, LX1, y, x => wave3(x, t) * sy), col, 6, t < c.flip[1] ? 0.95 : lerp(0.42, 1, bLive), 0.6 + bLive);
    laneLabel('ANTI-NOISE', 'the noise, flipped', LY.b, C.anti, prog(t, c.flip[1] - 0.3, c.flip[1] + 0.1));
  }

  // result lane
  const ca = prog(t, c.bothTitle, c.bothTitle + 0.45);
  if (ca > 0) {
    ctx.save(); ctx.globalAlpha *= ca;
    rrect(70, 714, 1780, 208, 28); ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.stroke();
    baseline(LY.c, LX0, LX1, 1);
    laneLabel('TOGETHER', 'what reaches you', LY.c - 6, C.white, 1);
    text('+', 70 + 20, (LY.a + LY.b) / 2 + 18, { size: 60, weight: 300, color: C.dim });
    text('=', 90, 698, { size: 60, weight: 300, color: C.dim });
    // ghosts sliding down into the result
    const gh = vis(t, c.merge[0] - 0.15, c.merge[1] + 0.25, 0.25, 0.45);
    const m = sm((t - c.merge[0] + 0.15) / 1.0);
    if (gh > 0) {
      glow(wavePath(LX0, LX1, lerp(LY.a, LY.c, m), x => wave3(x, t)), C.noise, 3.5, 0.55 * gh);
      glow(wavePath(LX0, LX1, lerp(LY.b, LY.c, m), x => -wave3(x, t)), C.anti, 3.5, 0.55 * gh);
    }
    const audible = prog(t, c.noiseBack, c.noiseBack + 0.12);
    const col = mixHex(C.noise, C.white, sm(g * 1.3));
    glow(wavePath(LX0, LX1, LY.c, x => wave3(x, t) * audible * (1 - g)), col, 7, 1, 1 + g);
    ctx.restore();
    const flash = vis(t, c.merge[1] - 0.05, c.merge[1] + 0.8, 0.1, 0.6);
    if (flash > 0) glow(() => { ctx.moveTo(LX0, LY.c); ctx.lineTo(LX1, LY.c); }, '#ffffff', 12, flash);
  }

  // push meets pull
  const ex = c.explain;
  if (t > ex) {
    const s = scroll3(t);
    // crests of the frozen wave
    const xs = [];
    for (let x = LX0 + 130; x < LX1 - 130; x += 2) {
      const v = shapeAt(x - s);
      if (v > 0.6 && v >= shapeAt(x - s - 2) && v > shapeAt(x - s + 2)) xs.push(x);
    }
    const pick = [];
    for (const x of xs) if (!pick.length || x - pick[pick.length - 1] > 300) pick.push(x);
    pick.slice(0, 3).forEach((x, i) => {
      const a = prog(t, ex + 0.1 + i * 0.35, ex + 0.45 + i * 0.35);
      const h = wave3(x, t) * a;
      ctx.save(); ctx.globalAlpha *= a * 0.45; ctx.setLineDash([4, 9]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, LY.a - AMP - 16); ctx.lineTo(x, LY.c); ctx.stroke(); ctx.restore();
      arrow(x, LY.a, x, LY.a - h, '#ffd4c8', 7, a, 22);
      arrow(x, LY.b, x, LY.b + h, '#c4fff2', 7, a, 22);
      circle(x, LY.c, 11 * outBack(a), '#fff', a);
      text('push', x + 18, LY.a - h / 2 + 8, { size: 30, weight: 900, align: 'left', alpha: a });
      text('pull', x + 18, LY.b + h / 2 + 12, { size: 30, weight: 900, align: 'left', alpha: a });
      text('no movement', x, LY.c + 52, { size: 28, weight: 700, color: C.dim, alpha: a });
    });
  }
  ctx.restore();

  headline([['Here is a '], ['noise.', C.noise]], t, s0 + 0.05, c.flip[0], { y: 170, size: 82 });
  headline([['Now flip it upside down: '], ['anti-noise.', C.anti]], t, c.flip[0] + 0.05, c.bothTitle - 0.05, { y: 150, size: 78 });
  text('On its own, it sounds exactly the same.', W / 2, 226, { size: 44, color: '#dfe3f5', alpha: vis(t, c.antiSolo[0], c.bothTitle - 0.05) });
  headline([['Now play '], ['both', C.white], [' at once…']], t, c.bothTitle, c.silence - 0.05, { y: 170, size: 82 });
  headline([['Silence.']], t, c.silence, c.explain - 0.05, { y: 182, size: 138 });
  text('Not turned down. The two add up to zero.', W / 2, 252, { size: 42, color: '#dfe3f5', alpha: vis(t, c.silence + 0.2, c.explain - 0.05) });
  headline([['One '], ['pushes', C.noise], [' while the other '], ['pulls.', C.anti]], t, c.explain, s1, { y: 150, size: 78 });
  text('So the air stays still.', W / 2, 226, { size: 44, color: '#dfe3f5', alpha: vis(t, c.explain + 0.45, s1) });
}

// ------------------------------------------------------------------ SHOT 4  inside the ear cup
function bez(p0, p1, p2, u) { const v = 1 - u; return [v * v * p0[0] + 2 * v * u * p1[0] + u * u * p2[0], v * v * p0[1] + 2 * v * u * p1[1] + u * u * p2[1]]; }

function signalPath(p0, p1, p2, color, a, t) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.setLineDash([10, 12]); ctx.lineDashOffset = -t * 70; ctx.strokeStyle = rgba(color, 0.85); ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(...p0);
  const n = 40, lim = Math.round(n * a);
  for (let i = 1; i <= lim; i++) ctx.lineTo(...bez(p0, p1, p2, i / n));
  ctx.stroke(); ctx.restore();
  for (let k = 0; k < 2; k++) {
    const u = (t * 0.9 + k * 0.5) % 1;
    if (u < a) { const q = bez(p0, p1, p2, u); circle(...q, 16, rgba(color, 0.25), a); circle(...q, 8, color, a); }
  }
}

function miniWave(cx, cy, w, sign, color, a, t, amp = 22) {
  glow(wavePath(cx - w / 2, cx + w / 2, cy, x => sign * shapeAt((x - cx) * 3.6 - t * 260) * amp * edgeFade(x, cx - w / 2, cx + w / 2, 24)), color, 3.6, a);
}

function callout(n, x, anchor, title, sub, color, a, active) {
  if (a <= 0) return;
  const y = 866 + (1 - outBack(a)) * 40, al = clamp(a * 1.5) * lerp(0.62, 1, active);
  ctx.save(); ctx.globalAlpha *= al;
  ctx.strokeStyle = rgba(color, 0.7); ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(anchor[0], anchor[1]); ctx.lineTo(x, y - 52); ctx.stroke();
  circle(anchor[0], anchor[1], 7, color);
  circle(x, y - 26, 26, color);
  text(String(n), x, y - 15, { size: 32, weight: 900, color: C.ink, shadow: false });
  text(title, x, y + 40, { size: 42, weight: 900 });
  text(sub, x, y + 82, { size: 30, weight: 500, color: '#c3cbe6' });
  ctx.restore();
}

async function shotInside(t) {
  const I = TL.inside, [s0, s1] = TL.shots.inside;
  const n = Math.min(ANCH.length - 1, Math.max(0, Math.round((t - s0) * 30)));
  const im = await img(`/build/3d/explode/${pad4(n)}.png`);
  const fadeIn = prog(t, s0, s0 + 0.4), out = 1 - prog(t, s1 - 0.35, s1);
  const sc = 0.93 + 0.025 * prog(t, s0, s1);
  const M = p => [960 + (p[0] - 960) * sc, 500 + (p[1] - 500) * sc + 8];
  const A = {}; for (const k in ANCH[n]) A[k] = M(ANCH[n][k]);
  const exploded = prog(t, I.explode[0] + 0.9, I.explode[1] + 0.2);
  ctx.save(); ctx.globalAlpha = out;

  const nLive = prog(t, I.step1 - 0.1, I.step1 + 0.4);
  const cancel = prog(t, I.antiRamp[0], I.antiRamp[1]);
  // noise arriving from outside
  const mic = A.mic;
  for (let i = 0; i < 5; i++) {
    const u = (t * 0.75 + i / 5) % 1;
    const x = lerp(20, mic[0] - 60, u);
    glow(() => ctx.arc(x - 190, mic[1] + 30, 190, -0.5, 0.5), C.noise, 5, Math.sin(Math.PI * u) * 0.8 * prog(t, s0 + 0.3, s0 + 1.0) * (t < I.explode[0] ? 1 : exploded));
  }
  text('outside noise', 150, mic[1] - 112, { size: 32, weight: 900, color: C.noise, alpha: exploded });

  place3d(im, 960, 500, 960, 508, sc, fadeIn);

  // signal chain
  const chip = A.chip, spk = A.spk, ear = [1768, A.spk_c[1] + 12];
  const p2 = prog(t, I.step2 - 0.35, I.step2 + 0.35), p3 = prog(t, I.step3 - 0.35, I.step3 + 0.35);
  signalPath([mic[0] + 12, mic[1] - 10], [(mic[0] + chip[0]) / 2, mic[1] - 130], [chip[0] - 4, chip[1] - 20], C.noise, p2, t);
  signalPath([chip[0] + 6, chip[1] - 20], [(chip[0] + spk[0]) / 2, chip[1] - 190], [spk[0], spk[1] - 20], C.anti, p3, t);

  earShape(ear[0], ear[1], 0.95, C.white, exploded);
  text('your ear', ear[0] + 4, ear[1] + 148, { size: 30, weight: 700, color: C.dim, alpha: exploded });

  // what travels from the speaker to the ear
  const from = [spk[0] + 25, spk[1]];
  const q = prog(t, I.step3, I.step3 + 0.6);
  if (q > 0) {
    for (let i = 0; i < 4; i++) {
      const u = (t * 0.8 + i / 4) % 1;
      const x = lerp(from[0], ear[0] - 80, u), y = lerp(from[1], ear[1], u);
      glow(() => ctx.arc(x - 90, y, 90, -0.62, 0.62), C.anti, 5, Math.sin(Math.PI * u) * q * 0.85);
      const u2 = (t * 0.55 + i / 4) % 1;
      note(lerp(from[0] + 30, ear[0] - 70, u2), lerp(from[1], ear[1], u2) - 74 - 30 * Math.sin(u2 * Math.PI * 2), 1.0, C.music, Math.sin(Math.PI * u2) * prog(t, I.antiRamp[0] + 0.2, I.antiRamp[1]));
    }
  }

  // ring on the part being explained
  for (const [q_, a0, a1, col, r] of [[mic, I.step1, I.step2, C.noise, 34], [chip, I.step2, I.step3, C.anti, 52], [spk, I.step3, I.summary, C.music, 62]]) {
    const ra = vis(t, a0, a1, 0.3, 0.3);
    if (ra > 0) {
      const u = (t * 1.1) % 1;
      glow(() => ctx.arc(q_[0], q_[1], r, 0, TAU), col, 3.5, ra);
      glow(() => ctx.arc(q_[0], q_[1], r + u * 34, 0, TAU), col, 2.5, ra * (1 - u));
    }
  }
  // callouts
  const hi = (a, b) => (t >= a && t < b) || t >= I.summary ? 1 : 0;
  const c1 = prog(t, I.step1, I.step1 + 0.45), c2 = prog(t, I.step2, I.step2 + 0.45), c3 = prog(t, I.step3, I.step3 + 0.45);
  callout(1, A.shell_c[0] - 25, [mic[0], mic[1] + 24], 'Microphone', 'listens to the noise', C.noise, c1, hi(0, I.step2));
  callout(2, A.pcb_c[0], [chip[0], chip[1] + 36], 'Tiny chip', 'makes its opposite', C.anti, c2, hi(I.step2, I.step3));
  callout(3, A.spk_c[0] + 12, [spk[0], spk[1] + 30], 'Speaker', 'plays it, plus your music', C.music, c3, hi(I.step3, 99));
  miniWave((A.shell_c[0] - 25 + A.pcb_c[0]) / 2, 840, 130, 1, C.noise, c1, t);
  miniWave((A.pcb_c[0] + A.spk_c[0] + 12) / 2, 840, 130, -1, C.anti, c2, t);

  // noise that sneaks past meets the anti-noise at the ear
  const meet = vis(t, I.step3 + 0.3, s1, 0.5, 0.3);
  if (meet > 0) {
    const x0 = 1668, y0 = 214, bw = 236;
    ctx.save(); ctx.globalAlpha *= meet;
    rrect(x0, y0, bw, 182, 20); ctx.fillStyle = 'rgba(12,17,38,.86)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.stroke();
    text('AT YOUR EAR', x0 + bw / 2, y0 + 34, { size: 22, weight: 900, spacing: 2 });
    text('noise', x0 + 18, y0 + 89, { size: 24, weight: 700, color: C.noise, align: 'left' });
    miniWave(x0 + 158, y0 + 82, 130, 1, C.noise, 1, t, 22 * (1 - cancel));
    text('music', x0 + 18, y0 + 147, { size: 24, weight: 700, color: C.music, align: 'left', alpha: cancel });
    miniWave(x0 + 158, y0 + 140, 130, 1, C.music, cancel, t * 0.7, 18);
    ctx.restore();
  }
  ctx.restore();

  headline([['Your headphones do this '], ['live.', C.anti]], t, s0 + 0.25, I.summary - 0.1, { y: 140, size: 76 });
  headline([['The noise cancels. '], ['Your music stays.', C.music]], t, I.summary, s1, { y: 140, size: 76 });
}

// ------------------------------------------------------------------ SHOT 5  timing
function delayAt(t) {
  const k = TL.timing.delay;
  if (t <= k[0][0]) return k[0][1];
  for (let i = 0; i + 1 < k.length; i++) if (t < k[i + 1][0]) return lerp(k[i][1], k[i + 1][1], sm((t - k[i][0]) / (k[i + 1][0] - k[i][0])));
  return k[k.length - 1][1];
}
function shotTiming(t) {
  const [s0, s1] = TL.shots.timing, M = TL.timing;
  const a = vis(t, s0, s1, 0.35, 0.3);
  const lam = 340, x0 = 470, x1 = 1640, amp = 56;
  const th = x => TAU * (x - (t - s0) * 190) / lam;
  const d = delayAt(t);
  const antiOn = prog(t, M.antiOn, M.antiOn + 0.18);
  const env = () => 1;
  const soft = col => { const g_ = ctx.createLinearGradient(x0, 0, x1, 0);
    g_.addColorStop(0, rgba(col, 0)); g_.addColorStop(0.07, rgba(col, 1)); g_.addColorStop(0.93, rgba(col, 1)); g_.addColorStop(1, rgba(col, 0)); return g_; };
  const ya = 355, yb = 525, yc = 755;
  ctx.save(); ctx.globalAlpha = a;
  baseline(ya, x0, x1, 1); baseline(yb, x0, x1, 1);
  rrect(70, 628, 1780, 254, 28); ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.stroke();
  baseline(yc, x0, x1, 1);
  glow(wavePath(x0, x1, ya, x => Math.sin(th(x)) * amp * env(x)), soft(C.noise), 5.5);
  // where anti-noise should be
  if (d > 0.003) {
    ctx.save(); ctx.setLineDash([6, 12]);
    glow(wavePath(x0, x1, yb, x => -Math.sin(th(x)) * amp * env(x)), soft('#ffffff'), 2.5, 0.45, 0);
    ctx.restore();
  }
  glow(wavePath(x0, x1, yb, x => -Math.sin(th(x) + TAU * d) * amp * env(x)), soft(C.anti), 5.5, lerp(0.15, 1, antiOn));
  const sum = x => (Math.sin(th(x)) - antiOn * Math.sin(th(x) + TAU * d)) * amp * env(x);
  glow(wavePath(x0, x1, yc, sum), soft(mixHex(C.white, C.noise, clamp(2 * Math.abs(Math.sin(Math.PI * d))))), 6.5);
  laneLabel('NOISE', null, ya, C.noise, 1);
  laneLabel('ANTI-NOISE', null, yb, C.anti, 1);
  laneLabel('TOGETHER', 'what reaches you', yc - 6, C.white, 1);

  // loudness bar, driven by the real soundtrack
  const ref = SCOPE.rms[Math.round((M.toneOn + M.antiOn) / 2 * TL.fps)];
  const lv = clamp(SCOPE.rms[FRAME] / ref, 0, 2.15);
  const bx = 1718, bb = 864, bh = 184;
  rrect(bx, bb - bh, 40, bh, 10); ctx.fillStyle = 'rgba(255,255,255,.09)'; ctx.fill();
  if (lv > 0.02) { rrect(bx, bb - bh * lv / 2.15, 40, bh * lv / 2.15, 10); ctx.fillStyle = mixHex(C.anti, C.noise, clamp(lv)); ctx.fill(); }
  for (const [v, l] of [[1, '1×'], [2, '2×']]) {
    const y = bb - bh * v / 2.15;
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(bx - 8, y - 1, 56, 2);
    text(l, bx + 56, y + 8, { size: 24, weight: 700, color: C.dim, align: 'left' });
  }
  text('loudness', bx + 20, bb - bh - 14, { size: 24, weight: 700, color: C.dim });

  // timing slider
  const sx0 = 440, sx1 = 1000, sy = 975, kx = lerp(sx0, sx1, d / 0.5);
  ctx.lineCap = 'round'; ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(255,255,255,.16)';
  ctx.beginPath(); ctx.moveTo(sx0, sy); ctx.lineTo(sx1, sy); ctx.stroke();
  ctx.strokeStyle = C.noise; if (d > 0.002) { ctx.beginPath(); ctx.moveTo(sx0, sy); ctx.lineTo(kx, sy); ctx.stroke(); }
  circle(kx, sy, 22, '#fff'); circle(kx, sy, 11, d > 0.01 ? C.noise : C.anti);
  text('ON TIME', sx0 - 40, sy + 10, { size: 28, weight: 900, color: C.anti, align: 'right' });
  text('HALF A WAVE LATE', sx1 + 40, sy + 10, { size: 26, weight: 900, color: C.noise, align: 'left' });
  text('anti-noise timing', (sx0 + sx1) / 2, sy + 58, { size: 24, color: C.dim });
  ctx.restore();

  const h = M.headlines;
  headline([['The catch: the timing must be '], ['perfect.', C.anti]], t, h[0], h[1] - 0.05, { y: 170, size: 74, stagger: 0.04 });
  headline([['A little late? The noise '], ['leaks back.', C.noise]], t, h[1], h[2] - 0.05, { y: 170, size: 76, stagger: 0.03 });
  headline([['Half a wave late? '], ['Twice as loud!', C.noise]], t, h[2], h[3] - 0.05, { y: 170, size: 76, stagger: 0.03 });
  headline([['So the chip works in '], ['millionths of a second.', C.anti]], t, h[3], s1, { y: 170, size: 74, stagger: 0.02 });
}

// ------------------------------------------------------------------ SHOT 6  what it is good at
function plane(x, y, s, color) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(46, 0); ctx.bezierCurveTo(46, -7, 36, -8, 26, -8); ctx.lineTo(8, -8); ctx.lineTo(-14, -42); ctx.lineTo(-24, -42); ctx.lineTo(-12, -8);
  ctx.lineTo(-30, -8); ctx.lineTo(-40, -22); ctx.lineTo(-47, -22); ctx.lineTo(-41, 0); ctx.lineTo(-47, 22); ctx.lineTo(-40, 22); ctx.lineTo(-30, 8);
  ctx.lineTo(-12, 8); ctx.lineTo(-24, 42); ctx.lineTo(-14, 42); ctx.lineTo(8, 8); ctx.lineTo(26, 8); ctx.bezierCurveTo(36, 8, 46, 7, 46, 0);
  ctx.fill(); ctx.restore();
}
function bubble(x, y, s, color) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(-44, -36, 88, 62, 24); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-22, 20); ctx.lineTo(-30, 44); ctx.lineTo(0, 24); ctx.fill();
  for (const dx of [-20, 0, 20]) circle(dx, -5, 6, C.ink);
  ctx.restore();
}
function shotLimits(t) {
  const [s0, s1] = TL.shots.limits, L = TL.limits;
  const a = vis(t, s0, s1, 0.35, 0.3);
  headline([['Best at '], ['low, steady', C.anti], [' rumbles.']], t, s0 + 0.1, s1, { y: 165, size: 82 });
  const card = (x, k, border) => {
    const y = 262 + (1 - outBack(k)) * 60;
    rrect(x, y, 830, 640, 34); ctx.fillStyle = 'rgba(24,32,68,.78)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = border; ctx.stroke();
    return y;
  };
  ctx.save(); ctx.globalAlpha = a;
  // left: rumble
  let y = card(100, prog(t, s0, s0 + 0.5), rgba(C.anti, 0.55));
  const g = prog(t, L.rumbleAnc[0], L.rumbleAnc[1]);
  plane(515, y + 88, 1.15, C.white);
  text('Engines and fans', 515, y + 188, { size: 44, weight: 900 });
  const slow = x => Math.sin((x - t * 170) / 62) + 0.3 * Math.sin((x - t * 170) / 31 + 1);
  const e1 = x => edgeFade(x, 160, 870, 60);
  baseline(y + 345, 160, 870, 1);
  glow(wavePath(160, 870, y + 345, x => slow(x) * 70 * (1 - g) * e1(x)), mixHex(C.noise, C.white, g), 6);
  if (g > 0 && g < 0.999) glow(wavePath(160, 870, y + 345, x => -slow(x) * 70 * g * e1(x)), C.anti, 3, 0.8 * (1 - g));
  const ok = prog(t, L.rumbleAnc[1] - 0.1, L.rumbleAnc[1] + 0.3);
  text('Slow and steady:', 515, y + 496, { size: 38, color: '#c3cbe6', alpha: ok });
  text('cancelled', 515, y + 562, { size: 56, weight: 900, color: C.anti, alpha: ok });

  // right: voices
  y = card(990, prog(t, s0 + 0.25, s0 + 0.75), 'rgba(154,166,200,.4)');
  const p = prog(t, L.pad[0], L.pad[1]);
  bubble(1405, y + 86, 1.0, C.white);
  text('Voices and clatter', 1405, y + 188, { size: 44, weight: 900 });
  const live = prog(t, L.voice[0] - 0.1, L.voice[0] + 0.15);
  const talk = lerp(0.35, clamp(SCOPE.rms[FRAME] * 13, 0.12, 1), live);
  const fast = x => {
    const u = x - t * 420;
    return (Math.sin(u / 7.3) * 0.6 + Math.sin(u / 4.1 + 2) * 0.45 * (1 - 0.85 * p) + Math.sin(u / 17 + 1) * 0.4) * (0.45 + 0.55 * Math.abs(Math.sin(u / 67) * Math.sin(u / 173)) * 1.6);
  };
  const e2 = x => edgeFade(x, 1050, 1760, 60);
  baseline(y + 345, 1050, 1760, 1);
  const wall = 1380;
  glow(wavePath(1050, 1760, y + 345, x => fast(x) * 74 * talk * e2(x) * (1 - 0.68 * p * sm((x - wall) / 60))), C.noise, 4);
  if (p > 0) {
    ctx.save(); ctx.globalAlpha *= p;
    const h = 210 * outBack(p);
    rrect(wall - 24, y + 345 - h / 2, 62, h, 30); ctx.fillStyle = 'rgba(70,80,128,.72)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#8d9ad0'; ctx.stroke();
    text('padding', wall + 7, y + 236, { size: 27, weight: 700, color: C.dim });
    ctx.restore();
  }
  text('Quick and sudden:', 1405, y + 496, { size: 38, color: '#c3cbe6', alpha: p });
  text('muffled by padding', 1405, y + 562, { size: 56, weight: 900, color: C.white, alpha: p });
  ctx.restore();
}

// ------------------------------------------------------------------ SHOT 7  end card
async function shotEnd(t) {
  const [s0, s1] = TL.shots.end;
  const n = clamp(Math.round((t - s0) * 30), 0, 119);
  const im = await img(`/build/3d/end/${pad4(n)}.png`);
  const a = prog(t, s0, s0 + 0.5);
  const q = ctx.createRadialGradient(960, 660, 20, 960, 660, 520);
  q.addColorStop(0, rgba(C.anti, 0.13 * a)); q.addColorStop(1, rgba(C.anti, 0));
  ctx.fillStyle = q; ctx.fillRect(0, 0, W, H);
  // a noisy line entering from the left leaves flat on the right
  const y = 690;
  glow(wavePath(0, 560, y, x => (Math.sin((x - t * 240) / 19) + 0.6 * Math.sin((x - t * 240) / 8.3)) * 26 * sm((560 - x) / 320)), C.noise, 4, a * 0.9);
  glow(() => { ctx.moveTo(1360, y); ctx.lineTo(1360 + 560 * prog(t, s0 + 0.2, s0 + 1.1), y); }, C.anti, 4, a * 0.9);
  place3d(im, 960, 556, 960, 705, 0.68 * (1 + 0.04 * prog(t, s0, s1)), a);
  headline([['Noise', C.noise], [' + '], ['anti-noise', C.anti], [' = quiet']], t, s0 + 0.2, 61, { y: 208, size: 108, stagger: 0.1 });
  text('That’s noise cancelling.', W / 2, 310, { size: 50, color: C.white, alpha: prog(t, s0 + 1.2, s0 + 1.7) });
}

// ------------------------------------------------------------------ frame
async function renderFrame(f) {
  FRAME = f;
  const t = f / TL.fps;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.setLineDash([]);
  background(t);
  const S = TL.shots;
  const inS = k => t >= S[k][0] && t < S[k][1];
  ctx.save();
  if (inS('hook')) await shotHook(t);
  if (inS('sound')) shotSound(t);
  if (inS('cancel')) shotCancel(t);
  if (inS('inside')) await shotInside(t);
  if (inS('timing')) shotTiming(t);
  if (inS('limits')) shotLimits(t);
  if (inS('end')) await shotEnd(t);
  ctx.restore();
  hearing(t);
  const pat = ctx.createPattern(grain, 'repeat'); ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H);
  const fade = prog(t, S.end[1] - 0.6, S.end[1] - 0.05);
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
}

async function init() {
  const faces = [[300, 'Light'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [900, 'Black']];
  for (const [w, n] of faces) { const f = new FontFace('Lato', `url(/fonts/Lato-${n}.ttf)`, { weight: String(w) }); await f.load(); document.fonts.add(f); }
  TL = await (await fetch('/src/timeline.json')).json();
  SCOPE = await (await fetch('/build/scope.json')).json();
  ANCH = await (await fetch('/build/3d/explode/anchors.json')).json();
  let mx = 0; for (let i = 0; i < 2000; i++) mx = Math.max(mx, Math.abs(droneRaw(i / 2000 * TAU)));
  DNORM = mx * 1.12;
  makeGrain();
  HEAR = makeHear();
  const q = new URLSearchParams(location.search);
  if (q.has('stills')) {
    for (const s of q.get('stills').split(',')) {
      const f = Math.round(parseFloat(s) * TL.fps);
      await renderFrame(f);
      const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
      await fetch(`/still?f=${f}`, { method: 'POST', body: blob });
    }
  } else {
    const from = +q.get('from'), to = +q.get('to'), chunk = q.get('chunk');
    for (let f = from; f < to; f++) {
      await renderFrame(f);
      const r = await fetch(`/frame?chunk=${chunk}`, { method: 'POST', body: ctx.getImageData(0, 0, W, H).data });
      if (!r.ok) throw new Error('frame post failed');
    }
  }
  await fetch(`/done?chunk=${q.get('chunk') || 'stills'}`, { method: 'POST' });
}
init();
