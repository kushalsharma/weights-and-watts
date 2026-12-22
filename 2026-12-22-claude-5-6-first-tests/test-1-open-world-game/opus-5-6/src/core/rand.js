// Deterministic hashing, random streams and gradient noise. Shared by the page and the workers.
export function hashI(x, y, s) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1440662683) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
}
export const hashF = (x, y, s) => hashI(x, y, s) / 4294967296;

export function strSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export class RNG {
  constructor(seed) { this.s = seed >>> 0 || 1; }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return a + Math.floor((b - a + 1) * this.next()); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p) { return this.next() < p; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}

const GX = new Float64Array(32), GY = new Float64Array(32);
for (let i = 0; i < 32; i++) { GX[i] = Math.cos((i + 0.5) / 32 * Math.PI * 2) * 1.45; GY[i] = Math.sin((i + 0.5) / 32 * Math.PI * 2) * 1.45; }

/** 2D gradient noise in roughly [-1, 1]. Works at any coordinate a double can hold. */
export function noise2(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const a = hashI(xi, yi, s) & 31, b = hashI(xi + 1, yi, s) & 31, c = hashI(xi, yi + 1, s) & 31, d = hashI(xi + 1, yi + 1, s) & 31;
  const n00 = GX[a] * xf + GY[a] * yf, n10 = GX[b] * (xf - 1) + GY[b] * yf;
  const n01 = GX[c] * xf + GY[c] * (yf - 1), n11 = GX[d] * (xf - 1) + GY[d] * (yf - 1);
  const p = n00 + (n10 - n00) * u, q = n01 + (n11 - n01) * u;
  return p + (q - p) * v;
}
export function fbm(x, y, s, oct) {
  let a = 1, t = 0, n = 0;
  for (let i = 0; i < oct; i++) { t += a * noise2(x, y, s + i * 101); n += a; a *= 0.5; x = x * 2.03 + 11.3; y = y * 2.03 - 7.7; }
  return t / n;
}

export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const sat = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const TAU = Math.PI * 2;
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
