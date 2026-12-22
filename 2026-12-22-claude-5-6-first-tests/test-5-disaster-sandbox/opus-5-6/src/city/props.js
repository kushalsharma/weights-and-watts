// Everything that is not a building: cars, trees, lamps, boats, pier, Ferris wheel, lighthouse, harbour.
import { KIND, MAT, UP } from './builder.js';
import { qaxis, qmul, qrot } from '../core/math.js';
import { FR, tint, hex } from './buildings.js';
import { LIGHTHOUSE, PIER } from '../core/terrain.js';

const PROFILE = { U: [1, 0, 0], V: [0, 1, 0], N: [0, 0, 1] };
const CARC = [0xb8312f, 0x2f5f9e, 0xe8e6e0, 0x26282c, 0xc9ccd0, 0xd9a431, 0x3d7a58, 0x7a8894, 0xe0793a].map(hex);

export function car(B, H0, x, z, yaw, o = {}) {
  const r = B.rand, van = o.van ?? r() < 0.16, c = o.c || r.pick(CARC), y = H0(x, z) + 0.02;
  B.frame([x, y, z], qaxis(0, 1, 0, yaw)); const p = B.part(KIND.CAR, { rho: 0.72, mass: van ? 2300 : 1400, anchor: true, gs: 2.5 }); B.shard();
  const L = van ? 2.5 : 2.15, W = van ? 0.98 : 0.9, pc = { c, m: MAT.PAINT }, low = [[-L, 0.32], [L, 0.32], [L, 0.72], [L - 0.12, 0.86], [-L, 0.92]];
  B.prism(low, PROFILE, [0, 0, 0], -W, W, pc, pc, pc);
  B.solid = true; const w = W - 0.12, cab = van ? [[-L + 0.05, 0.9], [L - 0.75, 0.88], [L - 1.35, 1.95], [-L + 0.05, 2.0]] : [[-L + 0.25, 0.9], [L - 0.95, 0.86], [L - 1.75, 1.42], [-L + 0.95, 1.44]];
  B.prism(cab, PROFILE, [0, 0, 0], -w, w, { c: [30, 36, 42], m: MAT.HEADLIGHT, p1: 3 }, { c: [30, 36, 42], m: MAT.HEADLIGHT, p1: 3 }, { c: [30, 36, 42], m: MAT.HEADLIGHT, p1: 3 });
  B.solid = false; const a = cab[3], b = cab[2]; B.box(a[0] - 0.02, a[1] - 0.02, -w - 0.02, b[0] + 0.02, a[1] + 0.05, w + 0.02, c, MAT.PAINT, 31);
  if (van) B.box(-L + 0.03, 0.9, -w - 0.03, L - 1.6, 1.98, w + 0.03, c, MAT.PAINT, 15);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl(sx * (L - 0.68), 0.33, sz * (W - 0.1) - 0.11, 0.33, 0.33, 0.22, 10, [28, 28, 30], MAT.DARK, { axis: 'z' });
  for (const sz of [-1, 1]) { B.box(L - 0.03, 0.55, sz * 0.62 - 0.16, L + 0.02, 0.7, sz * 0.62 + 0.16, [255, 244, 214], MAT.HEADLIGHT, 2, 1); B.box(-L - 0.02, 0.6, sz * 0.62 - 0.16, -L + 0.02, 0.74, sz * 0.62 + 0.16, [220, 30, 24], MAT.HEADLIGHT, 8, 2); }
  B.solid = true; p.boxes = [[0, 0.62, 0, L, 0.34, W], [van ? -0.3 : -0.2, van ? 1.4 : 1.15, 0, van ? 1.7 : 1.1, van ? 0.5 : 0.3, w]]; B.endPart(); p.yaw = yaw; return p;
}

function tuft(B, c, R, squash, n, col, size) {
  const r = B.rand;
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u), d = [s * Math.cos(a), u, s * Math.sin(a)], rad = R * (0.72 + 0.34 * r()), p = [c[0] + d[0] * rad, c[1] + d[1] * rad * squash, c[2] + d[2] * rad];
    const t = [r() - 0.5, r() - 0.5, r() - 0.5], k = d[0] * t[0] + d[1] * t[1] + d[2] * t[2]; let e = [t[0] - d[0] * k * 0.6, t[1] - d[1] * k * 0.6, t[2] - d[2] * k * 0.6]; const l = Math.hypot(...e) || 1; e = e.map((x) => x / l * size * (0.7 + 0.6 * r()));
    const f = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], cc = tint(col, r, 34), br = 0.55 + 0.45 * (d[1] * 0.5 + 0.5), cd = [cc[0] * br, cc[1] * br, cc[2] * br];
    const q = [[-1, -0.6], [0.2, -1], [1, 0.1], [0.3, 1], [-0.8, 0.7]].map(([x, y]) => [p[0] + e[0] * x + f[0] * y, p[1] + e[1] * x + f[1] * y, p[2] + e[2] * x + f[2] * y]);
    for (const sgn of [1, -1]) { const i0 = B.nv; for (const v of q) B.v(...v, d[0], d[1], d[2], 0, 0, cd, MAT.LEAF); for (let m = 1; m < 4; m++) sgn > 0 ? B.tri(i0, i0 + m, i0 + m + 1) : B.tri(i0, i0 + m + 1, i0 + m); }
  }
}
export function tree(B, H0, x, z, o = {}) {
  const r = B.rand, y = H0(x, z), k = o.k ?? 0.8 + r() * 0.5; B.frame([x, y, z], qaxis(0, 1, 0, r() * 6.28));
  if (o.palm) {
    const p = B.part(KIND.TREE, { rho: 0.6, mass: 700, anchor: true, gs: 26 }), h = 6.5 * k; B.shard(); const lean = 0.7 * r();
    for (let i = 0; i < 4; i++) B.cyl(lean * (i / 4) ** 2, h * i / 4 - (i ? 0 : 0.3), 0, 0.2 - i * 0.02, 0.18 - i * 0.02, h / 4 + 0.08 + (i ? 0 : 0.3), 6, i % 2 ? [128, 104, 78] : [116, 92, 68], MAT.WOOD, { caps: 0 });
    B.solid = false; const cx = lean, cy = h;
    for (let f = 0; f < 11; f++) {
      const a = f / 11 * 6.283 + r() * 0.3, el = 0.35 + r() * 0.55, L = 2.7 + r() * 0.7; let px = cx, py = cy, pz = 0, e = el, cl = tint([82, 122, 50], r, 26); let w0 = 0.1;
      for (let s = 0; s < 5; s++) {
        const st = L / 5, nx = px + Math.cos(a) * Math.cos(e) * st, ny = py + Math.sin(e) * st, nz = pz + Math.sin(a) * Math.cos(e) * st, w1 = [0.42, 0.5, 0.42, 0.26, 0.02][s], sx = -Math.sin(a), sz = Math.cos(a), dr = 0.16;
        for (const sd of [-1, 1]) { const A = [px, py, pz], C = [nx, ny, nz], D = [nx + sx * w1 * sd, ny - dr, nz + sz * w1 * sd], E = [px + sx * w0 * sd, py - dr * 0.8, pz + sz * w0 * sd]; if (sd > 0) { B.quad(A, E, D, C, cl, MAT.LEAF); B.quad(A, C, D, E, cl, MAT.LEAF); } else { B.quad(A, C, D, E, cl, MAT.LEAF); B.quad(A, E, D, C, cl, MAT.LEAF); } }
        px = nx; py = ny; pz = nz; w0 = w1; e -= 0.42;
      }
    }
    B.solid = true; p.boxes = [[lean * 0.3, h / 2, 0, 0.16, h / 2, 0.16], [cx, cy, 0, 0.9, 0.3, 0.9]]; B.endPart(); return p;
  }
  const p = B.part(KIND.TREE, { rho: 0.6, mass: 900 * k, anchor: true, gs: 24 }), h = 2.1 * k; B.shard();
  B.cyl(0, -0.3, 0, 0.17 * k, 0.11 * k, h + 1.2, 6, [92, 72, 54], MAT.WOOD, { caps: 0 }); B.solid = false;
  const g = o.c || r.pick([[74, 104, 44], [88, 116, 50], [62, 94, 46], [104, 118, 48]]);
  if (o.pine) { for (let i = 0; i < 4; i++) { const cr = (1.55 - i * 0.34) * k; B.cyl(0, h * 0.55 + i * 1.15 * k, 0, cr, 0.08, 1.75 * k, 8, tint([48, 78, 46], r, 12), MAT.LEAF, { caps: 2 }); tuft(B, [0, h * 0.55 + i * 1.15 * k + 0.35, 0], cr * 0.95, 0.25, 16, [48, 80, 46], 0.34 * k); } }
  else { const R = 1.65 * k; tuft(B, [0, h + R * 0.75, 0], R * 0.8, 0.85, 34, g.map((v) => v * 0.6), 0.75 * k); tuft(B, [0, h + R * 0.8, 0], R * 1.05, 0.85, 76, g, 0.5 * k); tuft(B, [0.7 * k, h + R * 1.35, 0.3], R * 0.6, 0.9, 26, g, 0.42 * k); }
  B.solid = true; const top = o.pine ? 5.4 * k : h + 3 * k; p.boxes = [[0, h / 2, 0, 0.13, h / 2, 0.13], [0, h + (top - h) * 0.4, 0, 0.85 * k, (top - h) * 0.32, 0.85 * k]]; B.endPart(); return p;
}
export function lamp(B, H0, x, z, yaw, lamps) {
  const y = H0(x, z); B.frame([x, y, z], qaxis(0, 1, 0, yaw)); const p = B.part(KIND.LAMP, { rho: 1.6, mass: 220, anchor: true, gs: 9 }); B.shard();
  B.cyl(0, -0.2, 0, 0.09, 0.055, 5.6, 6, [70, 76, 82], MAT.METAL, { caps: 0 }); B.solid = false; B.box(0, 5.25, -0.05, 1.5, 5.36, 0.05, [70, 76, 82], MAT.METAL); B.box(0.95, 5.14, -0.14, 1.65, 5.26, 0.14, [255, 226, 176], MAT.LAMP, 63, 1); B.solid = true; p.boxes = [[0, 2.7, 0, 0.09, 2.7, 0.09], [0.8, 5.3, 0, 0.75, 0.08, 0.1]];
  B.endPart(); const w = qrot(qaxis(0, 1, 0, yaw), [1.3, 5, 0]); lamps.push([x + w[0], y + 5, z + w[2]]); return p;
}
export function boat(B, x, z, yaw, o = {}) {
  const r = B.rand, sail = o.sail ?? r() < 0.45, L = (sail ? 3.6 : 4.6) * (o.k || 1), W = L * 0.3, y = 0.05; B.frame([x, y, z], qaxis(0, 1, 0, yaw)); const p = B.part(KIND.BOAT, { rho: 0.26, mass: sail ? 2200 : 4800, anchor: true, gs: 1e-3, float: true }); B.shard();
  const hc = r.pick([[232, 230, 224], [46, 84, 128], [170, 58, 48], [240, 236, 226], [62, 110, 96]]), S = [-1, -0.45, 0.2, 0.72, 1].map((t) => [t * L, W * [0.78, 1, 0.98, 0.6, 0.03][Math.round((t + 1) * 2)] || 0.02]), ws = [0.78, 1, 0.98, 0.6, 0.03];
  S.forEach((s, i) => { s[1] = W * ws[i]; }); const top = 0.95, rise = [0.05, 0, 0.06, 0.3, 0.62];
  for (let i = 0; i < 4; i++) { const [x0, w0] = S[i], [x1, w1] = S[i + 1], t0 = top + rise[i], t1 = top + rise[i + 1]; for (const s of [1, -1]) { const a = [x0, t0, s * w0], b = [x1, t1, s * w1], c = [x1, -0.25, s * w1 * 0.55], d = [x0, -0.25, s * w0 * 0.6]; s > 0 ? B.quad(d, c, b, a, hc, MAT.PAINT) : B.quad(c, d, a, b, hc, MAT.PAINT); } B.quad([x0, t0 - 0.12, w0], [x1, t1 - 0.12, w1], [x1, t1 - 0.12, -w1], [x0, t0 - 0.12, -w0], [176, 134, 88], MAT.WOOD); }
  B.quad([-L, -0.25, -W * 0.45], [-L, -0.25, W * 0.45], [-L, top + 0.05, W * 0.78], [-L, top + 0.05, -W * 0.78], hc, MAT.PAINT); B.solid = false;
  if (sail) { B.cyl(0.1, 0.9, 0, 0.06, 0.04, 8.2, 6, [214, 210, 200], MAT.METAL); B.quad([-0.05, 1.9, 0.02], [-0.05, 8.6, 0.02], [-0.1, 8.7, 0.05], [-3.0, 2.0, 0.16], [240, 236, 226], MAT.FABRIC); B.quad([-3.0, 2.0, 0.14], [-0.1, 8.7, 0.03], [-0.05, 8.6, 0], [-0.05, 1.9, 0], [240, 236, 226], MAT.FABRIC); B.box(-1.6, 0.9, -0.6, 0.2, 1.35, 0.6, [236, 232, 224], MAT.PAINT, 31); }
  else { B.box(-L * 0.62, 0.85, -W * 0.62, -L * 0.08, 2.5, W * 0.62, [238, 236, 230], MAT.PAINT, 31); B.box(-L * 0.66, 2.5, -W * 0.7, -L * 0.02, 2.62, W * 0.7, hc, MAT.PAINT); B.box(-L * 0.1, 1.6, -W * 0.5, -L * 0.07, 2.25, W * 0.5, [30, 40, 50], MAT.HEADLIGHT, 2, 3); B.cyl(-L * 0.5, 2.6, 0, 0.05, 0.03, 2.2, 5, [90, 90, 94], MAT.METAL); }
  B.solid = true; p.boxes = [[0, 0.35, 0, L * 0.92, 0.6, W * 0.8]]; if (!sail) p.boxes.push([-L * 0.34, 1.7, 0, L * 0.26, 0.8, W * 0.6]); B.endPart(); return p;
}
export function container(B, H0, x, z, yaw, level, below) {
  const c = B.rand.pick([[176, 62, 48], [44, 92, 132], [58, 116, 82], [206, 150, 52], [148, 152, 156], [120, 58, 88]]), y = H0(x, z) + 0.05 + level * 2.62; B.frame([x, y, z], qaxis(0, 1, 0, yaw)); const p = B.part(KIND.PROP, { rho: 0.42, mass: 3600, anchor: !below, gs: 3, s: level }); B.shard(); B.box(-3, 0, -1.22, 3, 2.6, 1.22, tint(c, B.rand, 12), MAT.METAL, 63, 1); B.endPart(); if (below) B.bond(p, below, 3, 0); return p;
}
// Quarter-ring masonry shell section, used for towers and chimneys.
function ring(B, y, r0, r1, len, t, c, m, below, opt) {
  const seg = 5, out = [];
  for (let k = 0; k < 4; k++) {
    const p = B.part(KIND.WALL, { rho: 1.9, fill: 0.7, ...opt }), a0 = k * Math.PI / 2 - Math.PI / 4; B.shard(); const P = (a, r, h) => [Math.cos(a) * r, y + h, -Math.sin(a) * r];
    for (let i = 0; i < seg; i++) { const a = a0 + i / seg * Math.PI / 2, b = a0 + (i + 1) / seg * Math.PI / 2, i0 = B.nv, sm = (q, r, h, s, u) => B.v(...P(q, r, h), Math.cos(q) * s, 0, -Math.sin(q) * s, u, h + y, s > 0 ? c : [176, 168, 156], s > 0 ? m : MAT.FRACTURE); sm(a, r0, 0, 1, a * r0); sm(b, r0, 0, 1, b * r0); sm(b, r1, len, 1, b * r0); sm(a, r1, len, 1, a * r0); B.tri(i0, i0 + 1, i0 + 2); B.tri(i0, i0 + 2, i0 + 3); const j0 = B.nv; sm(b, r0 - t, 0, -1, 0); sm(a, r0 - t, 0, -1, 0); sm(a, r1 - t, len, -1, 0); sm(b, r1 - t, len, -1, 0); B.tri(j0, j0 + 1, j0 + 2); B.tri(j0, j0 + 2, j0 + 3); B.quad(P(a, r1, len), P(b, r1, len), P(b, r1 - t, len), P(a, r1 - t, len), FR.c, FR.m); B.quad(P(b, r0, 0), P(a, r0, 0), P(a, r0 - t, 0), P(b, r0 - t, 0), FR.c, FR.m); }
    const a1 = a0 + Math.PI / 2; B.quad(P(a1, r0, 0), P(a1, r0 - t, 0), P(a1, r1 - t, len), P(a1, r1, len), FR.c, FR.m); B.quad(P(a0, r0 - t, 0), P(a0, r0, 0), P(a0, r1, len), P(a0, r1 - t, len), FR.c, FR.m);
    if (below) B.bond(p, below[k], 60, 0); if (k) B.bond(p, out[k - 1], 40, 1); if (k === 3) B.bond(p, out[0], 40, 1); out.push(p);
  }
  return out;
}
export function lighthouse(B, H0) {
  const [x, z] = LIGHTHOUSE, y0 = Math.max(H0(x, z), 1.5); B.building({ name: 'lighthouse', x, z, yaw: 0, w: 6, d: 6, y0, h: 3.2, storeys: 6, masonry: true, tough: 1.3, height: 24, kind: 'building' }); B.frame([x, y0, z], [0, 0, 0, 1]);
  const f = B.part(KIND.FOUNDATION, { s: -1, anchor: true, gs: 1e9 }); B.shard(); B.cyl(0, -3, 0, 4.2, 3.9, 3.6, 16, [150, 146, 138], MAT.STONE); let below = [f, f, f, f];
  for (let i = 0; i < 6; i++) below = ring(B, 0.6 + i * 3.2, 2.7 - i * 0.17, 2.7 - (i + 1) * 0.17, 3.2, 0.4, i % 2 ? [196, 52, 44] : [240, 236, 228], MAT.PLASTER, below, { s: i });
  const g = B.part(KIND.SLAB, { s: 6 }); B.shard(); B.cyl(0, 19.8, 0, 2.4, 2.4, 0.3, 16, [70, 74, 80], MAT.METAL); B.solid = false; for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; B.box(Math.cos(a) * 2.25 - 0.03, 20.1, Math.sin(a) * 2.25 - 0.03, Math.cos(a) * 2.25 + 0.03, 21, Math.sin(a) * 2.25 + 0.03, [60, 64, 70], MAT.METAL, 15); } B.cyl(0, 20.95, 0, 2.3, 2.3, 0.06, 16, [60, 64, 70], MAT.METAL); B.solid = true; for (const b of below) B.bond(g, b, 50, 0);
  const l = B.part(KIND.ROOFPROP, { s: 7, rho: 1, fill: 0.4 }); B.shard(); B.cyl(0, 20.1, 0, 1.1, 1.1, 2, 12, [255, 232, 170], MAT.LAMP, { p1: 1 }); B.cyl(0, 22.1, 0, 1.5, 0.1, 1.2, 12, [176, 46, 40], MAT.METAL); B.bond(l, g, 40, 0);
  B.endPart(); return { x, y: y0 + 21, z };
}
export function chimneyStack(B, H0, x, z, h = 26) {
  const y0 = H0(x, z); B.building({ name: 'chimney', x, z, yaw: 0, w: 4, d: 4, y0, h: 3, storeys: Math.round(h / 3), masonry: true, tough: 1.1, height: h, kind: 'building' }); B.frame([x, y0, z], [0, 0, 0, 1]); const f = B.part(KIND.FOUNDATION, { s: -1, anchor: true, gs: 1e9 }); B.shard(); B.cyl(0, -1.5, 0, 2.2, 2.1, 2, 12, [140, 136, 128], MAT.STONE); let below = [f, f, f, f]; const n = Math.round(h / 3);
  for (let i = 0; i < n; i++) below = ring(B, 0.5 + i * 3, 1.75 - i * 0.07, 1.75 - (i + 1) * 0.07, 3, 0.35, i >= n - 2 && i % 2 ? [220, 214, 204] : [158, 84, 66], i >= n - 2 && i % 2 ? MAT.PLASTER : MAT.BRICK, below, { s: i }); B.endPart();
}
export function gasTank(B, H0, x, z, r = 3.4, h = 7) {
  const y = H0(x, z); B.frame([x, y, z], [0, 0, 0, 1]); const p = B.part(KIND.TANK, { rho: 0.5, mass: 9000, anchor: true, gs: 24 }); B.shard(); B.cyl(0, -0.4, 0, r, r, h + 0.4, 20, [226, 228, 226], MAT.PAINT, { caps: 0 }); B.cyl(0, h, 0, r, r * 0.45, 0.9, 20, [214, 216, 214], MAT.PAINT); B.solid = false; B.cyl(0, h * 0.62, 0, r + 0.02, r + 0.02, 0.9, 20, [204, 64, 44], MAT.PAINT, { caps: 0 }); B.cyl(0, 0, 0, r + 0.25, r + 0.25, 0.3, 20, [120, 122, 124], MAT.STONE, { caps: 1 }); for (let k = 0; k < 9; k++) B.box(r - 0.02, 0.3 + k * 0.75, -0.3, r + 0.14, 0.36 + k * 0.75, 0.3, [90, 94, 98], MAT.METAL); B.solid = true; p.boxes = [[0, h / 2, 0, r * 0.84, h / 2, r * 0.84]]; B.endPart(); return p;
}
export function crane(B, H0, x, z) {
  const y0 = H0(x, z), c = [222, 142, 44]; B.building({ name: 'crane', x, z, yaw: 0, w: 7, d: 7, y0, h: 9, storeys: 1, masonry: false, tough: 1.1, height: 24, kind: 'prop' }); B.frame([x, y0, z], [0, 0, 0, 1]); const legs = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = B.part(KIND.PROP, { rho: 1.2, fill: 0.5, anchor: true, gs: 60, mass: 2400 }); B.shard(); B.box(a * 3 - 0.28, -0.4, b * 3 - 0.28, a * 3 + 0.28, 9, b * 3 + 0.28, c, MAT.PAINT); legs.push(p); }
  const t = B.part(KIND.PROP, { rho: 1.2, mass: 7000, s: 1 }); B.shard(); B.box(-3.6, 9, -3.6, 3.6, 9.8, 3.6, c, MAT.PAINT); for (const l of legs) B.bond(t, l, 60, 0);
  const cab = B.part(KIND.PROP, { rho: 1, mass: 6000, s: 2 }); B.shard(); B.box(-1.6, 9.8, -1.6, 1.6, 13, 1.6, [236, 232, 222], MAT.PAINT); B.solid = false; B.box(-1.62, 11.2, 0.4, 1.62, 12.5, 1.64, [30, 40, 50], MAT.HEADLIGHT, 63, 3); B.solid = true; B.bond(cab, t, 60, 0);
  const boom = B.part(KIND.PROP, { rho: 1, mass: 4000, s: 3 }); B.shard(); const e = [0, 25, 15]; for (const s of [-1, 1]) { B.bar([s * 0.8, 12.8, 1], [s * 0.25, e[1], e[2]], 0.13, c, MAT.PAINT); B.bar([s * 0.8, 14.4, 0.2], [s * 0.25, e[1] + 0.3, e[2] - 0.5], 0.1, c, MAT.PAINT); for (let k = 0; k < 8; k++) { const f = k / 8, g = (k + 0.5) / 8; B.bar([s * (0.8 - 0.55 * f), 12.8 + 12.2 * f, 1 + 14 * f], [s * (0.8 - 0.55 * g), 14.4 + 10.9 * g, 0.2 + 14.3 * g], 0.06, c, MAT.PAINT); } } B.solid = false; B.box(-0.03, 8, e[2] - 0.03, 0.03, e[1], e[2] + 0.03, [50, 52, 56], MAT.METAL, 15); B.box(-0.4, 7.4, e[2] - 0.4, 0.4, 8.2, e[2] + 0.4, [60, 62, 66], MAT.METAL); B.solid = true; boom.boxes = [[0, 16, 4.6, 0.5, 2.6, 2.6], [0, 21.6, 11, 0.4, 2.6, 2.8]]; B.bond(boom, cab, 40, 0); B.endPart();
}
export function pier(B) {
  const { x, z0, z1, w } = PIER, y = 3.05, wood = [150, 118, 84]; B.building({ name: 'pier', x, z: (z0 + z1) / 2, yaw: 0, w: w * 2, d: z1 - z0, y0: y, h: 3, storeys: 1, masonry: true, tough: 1, height: 3, kind: 'prop' }); B.frame([x, y, 0], [0, 0, 0, 1]);
  const step = 5, tiles = []; let prev = null;
  const deck = (x0, x1, za, zb, posts) => { const t = B.part(KIND.PROP, { rho: 0.6, fill: 1, s: 1 }); for (const [a, b] of [[za, (za + zb) / 2], [(za + zb) / 2, zb]]) { B.shard(); B.box(x0, -0.25, a, x1, 0, b, tint(wood, B.rand, 12), MAT.WOOD); B.solid = false; for (const s of [x0 + 0.06, x1 - 0.06]) if (posts === 'rail') { B.box(s - 0.04, 0.95, a, s + 0.04, 1.03, b, [236, 232, 222], MAT.PAINT); B.box(s - 0.04, 0, a + 0.1, s + 0.04, 1, a + 0.18, [236, 232, 222], MAT.PAINT); B.box(s - 0.03, 0.5, a, s + 0.03, 0.55, b, [236, 232, 222], MAT.PAINT); } B.solid = true; } for (const s of [x0 + 0.5, x1 - 0.5]) { const p = B.part(KIND.PROP, { rho: 0.6, anchor: true, gs: 42 }); B.shard(); B.cyl(s, -13, (za + zb) / 2, 0.24, 0.22, 12.75, 7, [98, 78, 60], MAT.WOOD, { caps: 0 }); p.boxes = [[s, -3, (za + zb) / 2, 0.2, 2.7, 0.2]]; B.bond(t, p, 30, 0); } return t; };
  for (let z = z0; z < z1 - 14; z += step) { const t = deck(-w, w, z, z + step, 'rail'); if (prev) B.bond(t, prev, 22, 1); prev = t; tiles.push(t); }
  const zs = z0 + Math.ceil((z1 - 14 - z0) / step) * step, plat = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const t = deck(-10 + i * 5, -5 + i * 5, zs + j * 5, zs + j * 5 + 5, ''); if (i) B.bond(t, plat[plat.length - 1], 22, 1); if (j) B.bond(t, plat[(j - 1) * 4 + i], 22, 1); if (!j && (i === 1 || i === 2)) B.bond(t, prev, 22, 1); plat.push(t); }
  return { plat, zc: zs + 7.5, y };
}
export function ferris(B, pr) {
  const R = 11.5, cy = 14.2, n = 16, zc = pr.zc, x = PIER.x, bld = B.building({ name: 'wheel', x, z: zc, yaw: 0, w: 24, d: 6, y0: pr.y, h: 14, storeys: 1, masonry: true, tough: 1, height: 27, kind: 'wheel' }), org = [x, pr.y + cy, zc], white = [240, 238, 232], cols = [[214, 62, 54], [236, 176, 52], [62, 132, 184], [70, 158, 112]];
  const legs = []; for (const sz of [-1, 1]) for (const sx of [-1, 1]) { B.frame([x, pr.y, zc], [0, 0, 0, 1]); const p = B.part(KIND.PROP, { rho: 1.1, mass: 2600 }); B.shard(); B.bar([sx * 6.5, 0, sz * 2.6], [sx * 0.1, cy, sz * 1.5], 0.2, [66, 104, 148], MAT.PAINT); if (sx > 0) B.bar([-3.2, cy * 0.5, sz * 2.05], [3.2, cy * 0.5, sz * 2.05], 0.11, [66, 104, 148], MAT.PAINT); p.boxes = [[sx * 4.9, cy * 0.25, sz * 2.3, 1.6, cy * 0.24, 0.2], [sx * 1.7, cy * 0.74, sz * 1.75, 1.6, cy * 0.23, 0.2]]; const c = pr.plat[(sz < 0 ? 0 : 8) + (sx < 0 ? 0 : 3)]; B.bond(p, c, 46, 0); legs.push(p); }
  B.frame(org, [0, 0, 0, 1]); const hub = B.part(KIND.WHEEL, { rho: 1.2, mass: 3000, spin: 1 }); B.shard(); B.cyl(0, 0, -1.7, 0.55, 0.55, 3.4, 12, [214, 62, 54], MAT.PAINT, { axis: 'z' }); for (const l of legs) B.bond(hub, l, 46, 0);
  const rim = []; for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2; B.frame(org, qaxis(0, 0, 1, a)); const p = B.part(KIND.WHEEL, { rho: 1.1, mass: 800, spin: 1 }), hl = R * Math.sin(Math.PI / n), rc = R * Math.cos(Math.PI / n); B.shard();
    for (const sz of [-0.85, 0.85]) { B.bar([rc, -hl, sz], [rc, hl, sz], 0.11, white, MAT.PAINT); B.bar([rc * 0.72, -hl * 0.72, sz], [rc * 0.72, hl * 0.72, sz], 0.06, white, MAT.PAINT); B.bar([0.5, 0, sz * 1.4], [R, 0, sz], 0.05, white, MAT.PAINT); B.bar([rc * 0.72, -hl * 0.72, sz], [rc, hl, sz], 0.04, white, MAT.PAINT); } B.bar([R, 0, -0.9], [R, 0, 0.9], 0.09, white, MAT.PAINT); B.solid = false; for (const sz of [-0.98, 0.98]) for (const t of [-0.7, 0, 0.7]) B.box(rc - 0.1, hl * t - 0.1, sz - 0.05, rc + 0.1, hl * t + 0.1, sz + 0.05, [255, 214, 140], MAT.LAMP, 63, 1); B.solid = true;
    p.boxes = [[rc, 0, 0, 0.22, hl, 0.95], [rc * 0.5, 0, 0, rc * 0.42, 0.08, 0.5]]; B.bond(p, hub, 26, 0); if (i) B.bond(p, rim[i - 1], 34, 1); if (i === n - 1) B.bond(p, rim[0], 34, 1); rim.push(p);
  }
  for (let i = 0; i < n; i += 2) { const a = i / n * Math.PI * 2; B.frame([org[0] + Math.cos(a) * R, org[1] + Math.sin(a) * R, org[2]], [0, 0, 0, 1]); const p = B.part(KIND.WHEEL, { rho: 0.5, mass: 320, spin: 2 }); B.shard(); const c = cols[(i / 2) % 4]; B.box(-0.85, -2.0, -0.7, 0.85, -1.2, 0.7, c, MAT.PAINT); B.solid = false; for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.box(u * 0.8 - 0.04, -1.2, w * 0.65 - 0.04, u * 0.8 + 0.04, -0.3, w * 0.65 + 0.04, white, MAT.PAINT, 15); B.cyl(0, -0.3, 0, 1.15, 0.1, 0.45, 8, c, MAT.PAINT); B.solid = true; p.boxes = [[0, -1.2, 0, 0.8, 0.75, 0.66]]; B.bond(p, rim[i], 12, 2); }
  B.endPart(); bld.axis = org; return bld;
}
export { UP, qmul };
