// Grows every plant as geometry: trees in two detail levels, bushes, ferns, flowers, reeds, rocks.
import * as THREE from '../../vendor/three.module.js';
import { RNG, TAU, noise2, lerp, sat } from '../core/rand.js';
import { FL } from './floratex.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.e = []; this.i = []; }
  v(p, n, u, v, c, layer, leaf, sway) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.e.push(layer, leaf, sway); return this.p.length / 3 - 1; }
  tube(pts, rad, sides, layer, col, { vs = 0.4, us = 1, sway = 0, cap = false } = {}) {
    let N = V(1, 0, 0), prev = null, len = 0; const base = [];
    for (let k = 0; k < pts.length; k++) {
      const d = (k < pts.length - 1 ? pts[k + 1].clone().sub(pts[k]) : pts[k].clone().sub(pts[k - 1])).normalize(); N.addScaledVector(d, -N.dot(d)); if (N.lengthSq() < 1e-4) N.set(0, 0, 1).addScaledVector(d, -d.z); N.normalize(); const B = d.clone().cross(N);
      if (k) len += pts[k].distanceTo(pts[k - 1]); const row = [];
      for (let s = 0; s <= sides; s++) { const a = s / sides * TAU, n = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); row.push(this.v(pts[k].clone().addScaledVector(n, rad[k]), n, s / sides * us, len * vs, col, layer, 0, sway * (k / (pts.length - 1)))); }
      if (prev) for (let s = 0; s < sides; s++) this.i.push(prev[s], prev[s + 1], row[s + 1], prev[s], row[s + 1], row[s]); prev = row; base.push(row);
    }
    if (cap) { const c = pts.length - 1, d = pts[c].clone().sub(pts[c - 1]).normalize(), m = this.v(pts[c].clone().addScaledVector(d, rad[c] * 0.6), d, 0.5, len * vs, col, layer, 0, sway); for (let s = 0; s < sides; s++) this.i.push(prev[s], prev[s + 1], m); }
  }
  /** Quad with corners from centre c, half axes r and u; nor(p) gives the shading normal. */
  card(c, r, u, layer, col, nor, sway = 1, uv = [0, 0, 1, 1]) {
    const q = [[-1, -1, uv[0], uv[3]], [1, -1, uv[2], uv[3]], [1, 1, uv[2], uv[1]], [-1, 1, uv[0], uv[1]]].map(([a, b, x, y]) => { const p = c.clone().addScaledVector(r, a).addScaledVector(u, b); return this.v(p, nor(p), x, y, col, layer, 1, sway); }); this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  /** Strip along a curve: used for fronds and pine boughs. */
  strip(pts, side, half, layer, col, nor, sway) {
    let a = null; pts.forEach((p, k) => { const t = k / (pts.length - 1), s = side(k), h = typeof half === 'function' ? half(t) : half; const l = p.clone().addScaledVector(s, -h), r = p.clone().addScaledVector(s, h); const i = this.v(l, nor(l), t, 0, col, layer, 1, sway * t), j = this.v(r, nor(r), t, 1, col, layer, 1, sway * t); if (a) this.i.push(a[0], a[1], j, a[0], j, i); a = [i, j]; });
  }
  geo() { const g = new THREE.BufferGeometry(); const F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('uv', new F(this.u, 2)); g.setAttribute('color', new F(this.c, 3)); g.setAttribute('aE', new F(this.e, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
const rv = (r) => { const y = r.range(-1, 1), a = r.range(0, TAU), k = Math.sqrt(1 - y * y); return V(Math.cos(a) * k, y, Math.sin(a) * k); };
const shadeAO = (p, c, R, lo = 0.42) => { const d = sat(V((p.x - c.x) / R.x, (p.y - c.y) / R.y, (p.z - c.z) / R.z).length()), h = sat((p.y - c.y) / R.y * 0.5 + 0.55); const a = lerp(lo, 1, d * d * 0.65 + h * 0.35); return [a, a, a]; };

/** Rounded or umbrella crowns on a branching skeleton. */
function broadleaf(o, lod, seed) {
  const r = new RNG(seed), g = new GB(), H = o.h, bark = o.bark, sides = lod ? 4 : 8, tr = []; let x = 0, z = 0; const lean = r.range(0, TAU), n = 6;
  for (let i = 0; i <= n; i++) { const t = i / n; tr.push(V(x, t * H * o.trunk - 0.25, z)); x += Math.cos(lean) * o.bend * r.range(0.1, 0.35) + r.range(-0.08, 0.08) * o.bend; z += Math.sin(lean) * o.bend * r.range(0.1, 0.35) + r.range(-0.08, 0.08) * o.bend; }
  g.tube(tr, tr.map((_, i) => o.r * (1.05 - 0.62 * i / n) * (i === 0 ? 1.5 : 1)), sides, o.barkL, bark, { us: 2, sway: 0.12 });
  const top = tr[n], C = V(top.x, H * o.cy, top.z), R = V(o.cr, H * o.ch, o.cr), tips = [];
  for (let i = 0; i < o.nb; i++) {
    const t = lerp(o.b0, 1, (i + r.range(0, 0.6)) / o.nb), k = Math.min(n - 1, Math.floor(t * n)), s = tr[k].clone().lerp(tr[k + 1], t * n - k), a = i * 2.4 + r.range(-0.35, 0.35), el = lerp(o.e0, o.e1, t) + r.range(-0.12, 0.12);
    const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)); let L = 0; for (let q = 0; q < 24; q++) { const p = s.clone().addScaledVector(d, q * 0.3); if (V((p.x - C.x) / R.x, (p.y - C.y) / R.y, (p.z - C.z) / R.z).length() > 0.86 && q > 3 && p.y > C.y - R.y * 0.7) break; L = q * 0.3; }
    const m = s.clone().addScaledVector(d, L * 0.5).add(V(0, L * 0.06, 0)), e = s.clone().addScaledVector(d, L).add(V(0, L * o.up, 0)); const br = o.r * 0.42 * (1 - t * 0.5);
    g.tube([s, m, e], [br, br * 0.62, br * 0.2], lod ? 3 : 5, o.barkL, bark, { sway: 0.4 }); tips.push([e, d], [m.clone().lerp(e, 0.4).add(rv(r).multiplyScalar(0.3)), d]);
    const ns = lod ? 0 : o.sub; for (let j = 0; j < ns; j++) { const q = m.clone().lerp(e, r.range(0.05, 0.8)), sd = d.clone().add(rv(r).multiplyScalar(0.95)).normalize(), sl = L * r.range(0.25, 0.5), f = q.clone().addScaledVector(sd, sl); g.tube([q, f], [br * 0.4, br * 0.1], 3, o.barkL, bark, { sway: 0.6 }); tips.push([f, sd]); }
  }
  // fill the crown shell so the silhouette is full
  const fill = o.fill; for (let i = 0; i < fill; i++) { const d = rv(r); if (d.y < o.fy) d.y = Math.abs(d.y); tips.push([V(C.x + d.x * R.x * 0.84, C.y + d.y * R.y * 0.84, C.z + d.z * R.z * 0.84).addScaledVector(rv(r), 0.35), d]); }
  const nor = (p) => V((p.x - C.x) / R.x, (p.y - C.y) / R.y * 0.9 + 0.22, (p.z - C.z) / R.z).normalize();
  const per = lod ? 1 : o.per, sz = o.leaf * (lod ? 1.42 : 1);
  if (o.leafL !== undefined) for (const [p, d] of tips) for (let k = 0; k < per; k++) { const c = p.clone().addScaledVector(rv(r), k ? o.leaf * 0.45 : 0), f = d.clone().add(rv(r).multiplyScalar(0.95)).normalize(), rt = V(0, 1, 0).cross(f); if (rt.lengthSq() < 0.01) rt.set(1, 0, 0); rt.normalize(); const up = f.clone().cross(rt), a = r.range(0, TAU), s = sz * r.range(0.8, 1.2); const A = rt.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)).multiplyScalar(s), B = rt.multiplyScalar(-Math.sin(a)).addScaledVector(up, Math.cos(a)).multiplyScalar(s); g.card(c, A, B, o.leafL, shadeAO(c, C, R), nor, 1); }
  if (o.drape) for (let i = 0; i < (lod ? 26 : 54); i++) { const a = r.range(0, TAU), q = Math.sqrt(r.range(0.25, 1)), p = V(C.x + Math.cos(a) * R.x * q, C.y + R.y * (0.62 - q * 0.45), C.z + Math.sin(a) * R.z * q), L = o.drape * r.range(0.65, 1.1) * (0.6 + q * 0.4), s = V(-Math.sin(a + r.range(-0.7, 0.7)), 0, Math.cos(a)).normalize(), w = lod ? 1.5 : 1.05; g.card(p.clone().add(V(0, -L / 2, 0)), s.multiplyScalar(w), V(0, L / 2, 0), FL.willow, shadeAO(p, C, R, 0.55), nor, 1.6); }
  return g.geo();
}
function pine(o, lod, seed) {
  const r = new RNG(seed), g = new GB(), H = o.h, tr = [V(0, -0.3, 0), V(0.04, H * 0.3, 0.03), V(-0.03, H * 0.65, 0), V(0, H * 0.98, 0)]; g.tube(tr, [o.r * 1.35, o.r * 0.75, o.r * 0.3, 0.02], lod ? 4 : 7, FL.bark, o.bark, { us: 2, sway: 0.1 });
  const W = lod ? Math.round(o.w * 0.62) : o.w;
  for (let i = 0; i < W; i++) {
    const t = i / (W - 1), y = lerp(H * o.b0, H * 0.985, 1 - Math.pow(1 - t, 1.5)), len = Math.max(0.42, o.cr * Math.pow(1 - y / H, o.pw) * 1.12) * r.range(0.88, 1.1), n = lod ? 4 : t > 0.8 ? 4 : 6, a0 = r.range(0, TAU);
    for (let k = 0; k < n; k++) {
      const a = a0 + k / n * TAU + r.range(-0.18, 0.18), dx = Math.cos(a), dz = Math.sin(a), dr = lerp(o.droop, -0.25, t), pts = []; for (let q = 0; q <= 2; q++) { const u = q / 2; pts.push(V(dx * len * u, y + (-dr * u - 0.16 * u * u * (1 - t)) * len, dz * len * u)); }
      const nor = (p) => V(p.x, 0.55 * len + (p.y - y) * 0.3, p.z).normalize(), ao = lerp(0.55, 1, t * 0.6 + 0.25), col = [ao, ao, ao], hw = len * (lod ? 0.52 : 0.36) + 0.12, s = V(-dz, 0, dx);
      g.strip(pts, () => s, hw, FL.pine, col, nor, 0.8); if (!lod) { const s2 = V(-dz * 0.55, 0.83, dx * 0.55); g.strip(pts, () => s2, hw * 0.62, FL.pine, col, nor, 0.8); }
    }
  }
  return g.geo();
}
function palm(lod, seed) {
  const r = new RNG(seed), g = new GB(), tr = [], n = 7; for (let i = 0; i <= n; i++) { const t = i / n; tr.push(V(Math.pow(t, 1.7) * 1.9, t * 7.6 - 0.3, Math.sin(t * 2) * 0.25)); } g.tube(tr, tr.map((_, i) => 0.21 - 0.09 * i / n + (i === 0 ? 0.12 : 0)), lod ? 4 : 7, FL.bark, [0.42, 0.34, 0.25], { vs: 1.1, us: 1, sway: 0.25 });
  const T = tr[n], N = lod ? 10 : 17; for (let i = 0; i < N; i++) { const a = i * 2.4, el = lerp(1.05, -0.35, i / N), L = r.range(2.7, 3.4), pts = []; let p = T.clone(), e = el; for (let k = 0; k <= 5; k++) { pts.push(p.clone()); p = p.clone().add(V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(L / 5)); e -= 0.36; } const s = V(-Math.sin(a), 0, Math.cos(a)); g.strip(pts, () => s, 0.62, FL.palm, [0.95, 0.95, 0.95], (q) => V((q.x - T.x) * 0.3, 1, (q.z - T.z) * 0.3).normalize(), 1.4); }
  if (!lod) for (let i = 0; i < 3; i++) { const a = i * 2.1; const c = T.clone().add(V(Math.cos(a) * 0.2, -0.22, Math.sin(a) * 0.2)); blob(g, c, 0.15, 6, 4, FL.solid, [0.2, 0.13, 0.07]); } return g.geo();
}
function blob(g, c, R, w, h, layer, col, sq = 1) { const rows = []; for (let j = 0; j <= h; j++) { const row = []; for (let i = 0; i <= w; i++) { const t = j / h * Math.PI, a = i / w * TAU, n = V(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)); row.push(g.v(V(c.x + n.x * R, c.y + n.y * R * sq, c.z + n.z * R), n, i / w, j / h, col, layer, 0, 0)); } rows.push(row); } for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g.i.push(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j][i], rows[j + 1][i + 1], rows[j + 1][i]); }
function cactus(lod, seed) { const r = new RNG(seed), g = new GB(), c = [0.20, 0.30, 0.13], s = lod ? 5 : 10; g.tube([V(0, -0.2, 0), V(0, 1.4, 0), V(0.03, 3, 0), V(0, 4.1, 0), V(0, 4.35, 0)], [0.27, 0.33, 0.32, 0.26, 0.13], s, FL.cactus, c, { cap: true, vs: 0.5 }); const arm = (a, y, l, h) => g.tube([V(Math.cos(a) * 0.2, y, Math.sin(a) * 0.2), V(Math.cos(a) * l * 0.8, y + 0.08, Math.sin(a) * l * 0.8), V(Math.cos(a) * l, y + 0.4, Math.sin(a) * l), V(Math.cos(a) * l, y + h, Math.sin(a) * l), V(Math.cos(a) * l, y + h + 0.16, Math.sin(a) * l)], [0.17, 0.2, 0.21, 0.18, 0.08], s, FL.cactus, c, { cap: true, vs: 0.5 }); arm(0.4, 1.7, 0.82, 1.5); arm(3.4, 1.25, 0.74, 1.2); if (!lod) for (let i = 0; i < 3; i++) blob(g, V(r.range(-0.1, 0.1), 4.45, r.range(-0.1, 0.1)), 0.09, 5, 3, FL.solid, [0.8, 0.15, 0.3]); return g.geo(); }

const OAK = { h: 11, trunk: 0.62, bend: 0.5, r: 0.42, b0: 0.38, nb: 13, sub: 3, e0: 0.25, e1: 1.1, up: 0.06, cy: 0.66, ch: 0.36, cr: 4.4, fill: 62, fy: -0.45, per: 2, leaf: 1.02, leafL: FL.broad, barkL: FL.bark, bark: [0.23, 0.165, 0.115] };
const KIND = [
  (l) => broadleaf(OAK, l, 11), (l) => broadleaf({ ...OAK, h: 12.5, cr: 5.1, bend: 0.9, r: 0.5, nb: 15, fill: 74, leaf: 1.12, ch: 0.33 }, l, 12),
  (l) => broadleaf({ ...OAK, h: 11, trunk: 0.86, bend: 0.35, r: 0.2, b0: 0.3, nb: 16, sub: 2, e0: 0.55, e1: 1.2, cy: 0.64, ch: 0.38, cr: 2.35, fill: 46, leaf: 0.8, leafL: FL.small, barkL: FL.birch, bark: [0.86, 0.84, 0.80] }, l, 13),
  (l) => broadleaf({ ...OAK, h: 9.5, trunk: 0.86, bend: 0.8, r: 0.18, b0: 0.34, nb: 13, sub: 2, e0: 0.5, e1: 1.2, cy: 0.66, ch: 0.36, cr: 2.0, fill: 38, leaf: 0.76, leafL: FL.small, barkL: FL.birch, bark: [0.86, 0.84, 0.80] }, l, 14),
  (l) => pine({ h: 14.5, r: 0.32, w: 25, b0: 0.13, cr: 3.2, pw: 0.8, droop: 0.42, bark: [0.20, 0.135, 0.09] }, l, 15), (l) => pine({ h: 17, r: 0.36, w: 27, b0: 0.22, cr: 2.9, pw: 0.7, droop: 0.28, bark: [0.24, 0.15, 0.09] }, l, 16),
  (l) => broadleaf({ ...OAK, h: 8, trunk: 0.5, bend: 1.0, r: 0.36, b0: 0.45, nb: 14, sub: 3, e0: 0.3, e1: 0.95, cy: 0.66, ch: 0.33, cr: 4.5, fill: 74, fy: -0.25, leaf: 0.98, leafL: FL.blossom, bark: [0.17, 0.11, 0.095] }, l, 17),
  (l) => broadleaf({ ...OAK, h: 11, r: 0.38, cr: 4.0, ch: 0.38, leafL: FL.maple, leaf: 1.0, fill: 66, bark: [0.2, 0.145, 0.115] }, l, 18),
  (l) => broadleaf({ ...OAK, h: 7.5, trunk: 0.76, bend: 1.3, r: 0.3, b0: 0.62, nb: 13, sub: 2, e0: 0.5, e1: 0.7, up: 0.0, cy: 0.88, ch: 0.125, cr: 5.2, fill: 64, fy: 0, leaf: 1.0, leafL: FL.fine, bark: [0.27, 0.19, 0.125] }, l, 19),
  (l) => palm(l, 20),
  (l) => broadleaf({ ...OAK, h: 10, trunk: 0.55, bend: 0.9, r: 0.45, nb: 13, cy: 0.68, ch: 0.28, cr: 4.4, fill: 40, fy: 0, leaf: 0.95, leafL: FL.fine, drape: 5.0, bark: [0.19, 0.16, 0.12] }, l, 21),
  (l) => broadleaf({ ...OAK, h: 7, trunk: 0.72, bend: 1.4, r: 0.3, b0: 0.3, nb: 11, sub: 4, e0: 0.5, e1: 1.1, up: 0.14, cy: 0.7, ch: 0.4, cr: 2.9, fill: 0, leafL: undefined, bark: [0.33, 0.29, 0.25] }, l, 22),
  (l) => cactus(l, 23),
];
export const treeGeo = (kind, lod) => KIND[kind](lod);

export function scatterGeo(t) {
  const r = new RNG(400 + t), g = new GB(), up = () => V(0, 1, 0), W = [1, 1, 1];
  if (t === 0) { // three uneven lobes, twiggy at the edge
    const lobes = [[0, 0.42, 0, 0.62, 0.5], [0.5, 0.3, 0.22, 0.44, 0.36], [-0.36, 0.33, -0.36, 0.48, 0.42]], C = V(0, 0.2, 0); for (const [x, y, z, R, RY] of lobes) { const c0 = V(x, y, z), nor = (p) => V((p.x - x) * 0.7 + p.x * 0.5, (p.y - y) * 0.9 + 0.5, (p.z - z) * 0.7 + p.z * 0.5).normalize(); for (let i = 0; i < 13; i++) { const d = rv(r); d.y = Math.abs(d.y) - 0.15; const c = V(x + d.x * R * 0.78, Math.max(0.12, y + d.y * RY * 0.95), z + d.z * R * 0.78), f = d.clone().add(rv(r).multiplyScalar(0.8)).normalize(), rt = V(0, 1, 0).cross(f).normalize(), u = f.clone().cross(rt), s = r.range(0.24, 0.42), a = lerp(0.62, 1.08, sat(c.y / 0.8)); g.card(c, rt.multiplyScalar(s), u.multiplyScalar(s), FL.small, [a, a, a], nor, 0.5); } } }
  else if (t === 1) for (let i = 0; i < 9; i++) { const a = i * 2.4, L = r.range(0.7, 1), pts = []; for (let k = 0; k <= 4; k++) { const u = k / 4; pts.push(V(Math.cos(a) * L * u, Math.sin(u * 2.1) * 0.52 * L, Math.sin(a) * L * u)); } g.strip(pts, () => V(-Math.sin(a), 0, Math.cos(a)), 0.24, FL.fern, [0.95, 0.95, 0.95], up, 0.5); }
  else if (t === 2) for (let i = 0; i < 6; i++) { const x = r.range(-0.4, 0.4), z = r.range(-0.4, 0.4), h = r.range(0.28, 0.5), L = V(r.range(-0.08, 0.08), 0, r.range(-0.08, 0.08)); g.tube([V(x, 0, z), V(x + L.x, h, z + L.z)], [0.008, 0.006], 3, FL.solid, [-1, 0, 0], { sway: 0.6 }); const n = V(L.x * 3, 1, L.z * 3).normalize(), a = V(1, -n.x, 0).normalize(), b = n.clone().cross(a); g.card(V(x + L.x, h + 0.01, z + L.z), a.multiplyScalar(0.085), b.multiplyScalar(0.085), FL.petal, W, up, 0.6); }
  else if (t === 3) for (let i = 0; i < 6; i++) { const x = r.range(-0.4, 0.4), z = r.range(-0.4, 0.4), h = r.range(0.35, 0.62); g.tube([V(x, 0, z), V(x, h, z)], [0.008, 0.006], 3, FL.solid, [-1, 0, 0], { sway: 0.7 }); for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + i, d = V(Math.cos(a), 0, Math.sin(a)); g.card(V(x, h + 0.045, z).addScaledVector(d, 0.04), V(-d.z, 0, d.x).multiplyScalar(0.05), V(d.x * 0.5, 0.85, d.z * 0.5).multiplyScalar(0.055), FL.solid, W, () => V(d.x * 0.5, 0.85, d.z * 0.5), 0.7); } }
  else if (t === 4) for (let i = 0; i < 5; i++) { const x = r.range(-0.35, 0.35), z = r.range(-0.35, 0.35), h = r.range(0.45, 0.75); g.tube([V(x, 0, z), V(x + 0.03, h, z)], [0.009, 0.004], 3, FL.solid, [-1, 0, 0], { sway: 0.7 }); for (let k = 0; k < 11; k++) { const a = k * 2.4, y = lerp(h * 0.42, h, k / 11), s = lerp(0.042, 0.02, k / 11); const d = V(Math.cos(a), 0.3, Math.sin(a)); g.card(V(x + d.x * 0.03, y, z + d.z * 0.03), V(-d.z, 0, d.x).multiplyScalar(s), V(d.x * 0.6, 0.8, d.z * 0.6).multiplyScalar(s), FL.solid, W, up, 0.7); } }
  else if (t === 5) for (let i = 0; i < 9; i++) { const x = r.range(-0.4, 0.4), z = r.range(-0.4, 0.4), h = r.range(1.0, 1.9), l = r.range(-0.2, 0.2), a = r.range(0, 6); const pts = [V(x, -0.5, z), V(x + l * 0.3, h * 0.5, z), V(x + l, h, z + l * 0.5)]; g.strip(pts, () => V(Math.cos(a), 0, Math.sin(a)), (t2) => 0.028 * (1.1 - t2), FL.solid, [0.9, 0.95, 0.8], up, 1); if (i % 3 === 0) g.tube([V(x, h * 0.8, z), V(x + 0.01, h * 0.8 + 0.22, z)], [0.03, 0.028], 5, FL.solid, [-0.5, 0, 0], { cap: true, sway: 1 }); }
  else if (t === 6) for (let i = 0; i < 4; i++) { const x = r.range(-0.25, 0.25), z = r.range(-0.25, 0.25), h = r.range(0.1, 0.24), R = h * r.range(0.4, 0.62); g.tube([V(x, -0.03, z), V(x, h, z)], [h * 0.14, h * 0.1], 6, FL.solid, [-2, 0, 0]); const rows = 4; let pr = null; for (let j = 0; j <= rows; j++) { const a = j / rows * 1.6, row = []; for (let k = 0; k <= 9; k++) { const b = k / 9 * TAU, n = V(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); row.push(g.v(V(x + n.x * R, h + n.y * R * 0.72 - R * 0.1, z + n.z * R), n, k / 9, j / rows, W, FL.solid, 0, 0)); } if (pr) for (let k = 0; k < 9; k++) g.i.push(pr[k], pr[k + 1], row[k + 1], pr[k], row[k + 1], row[k]); pr = row; } }
  else if (t === 7) for (let i = 0; i < 3; i++) blob(g, V(r.range(-0.35, 0.35), 0.03, r.range(-0.35, 0.35)), r.range(0.07, 0.22), 6, 4, FL.solid, W, 0.62);
  else for (let i = 0; i < 13; i++) { const a = r.range(0, TAU), e = r.range(0.5, 1.4), L = r.range(0.4, 0.85), d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); const m = d.clone().multiplyScalar(L * 0.6); g.tube([V(0, -0.05, 0), m, d.clone().multiplyScalar(L).add(V(0, 0.06, 0))], [0.018, 0.012, 0.004], 3, FL.bark, W, { sway: 0.4 }); for (let k = 0; k < 2; k++) { const q = m.clone().add(rv(r).multiplyScalar(0.2)); g.tube([m, q], [0.009, 0.003], 3, FL.bark, W, { sway: 0.5 }); } }
  return g.geo();
}
/** Boulder: a sphere cut by random planes, then roughened. */
export function rockGeo(k, lod) {
  const r = new RNG(700 + k), ico = new THREE.IcosahedronGeometry(1, lod ? 3 : 9), p = ico.attributes.position, cuts = Array.from({ length: 11 }, () => [rv(r), r.range(0.62, 0.95)]), sx = r.range(0.95, 1.35), sy = r.range(0.62, 0.95), v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const d = v.clone(); let R = 1.05; for (const [n, h] of cuts) { const q = d.dot(n); if (q > 0.01) R = Math.min(R, h / q); } R = Math.min(R, 1.05); R += noise2(d.x * 2.3 + k * 5, d.y * 2.3 + d.z * 1.7, 31) * 0.07 + noise2(d.x * 6 + d.z * 3, d.y * 6 - d.z * 4, 32) * 0.028; p.setXYZ(i, d.x * R * sx, d.y * R * sy, d.z * R); }
  // weld for smooth-ish normals
  const key = new Map(), idx = [], pos = []; for (let i = 0; i < p.count; i++) { const s = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; let j = key.get(s); if (j === undefined) { j = pos.length / 3; key.set(s, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); g.userData.half = [sx, sy, 1]; return g;
}
export const elderGeo = () => { const g = broadleaf({ ...OAK, h: 40, trunk: 0.67, bend: 0.0, r: 2.3, b0: 0.86, nb: 18, sub: 4, e0: 0.22, e1: 0.95, cy: 0.86, ch: 0.2, cr: 15, fill: 300, fy: -0.3, per: 2, leaf: 2.3, bark: [0.24, 0.18, 0.13] }, 0, 77); return g; };
