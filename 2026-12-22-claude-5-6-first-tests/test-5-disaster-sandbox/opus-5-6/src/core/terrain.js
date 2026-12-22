// Analytic coast. Sea is +z, sea level is y = 0. Craters and fissures edit a sampled copy.
import { smooth, clamp, fbm2, noise2 } from './math.js';
import { HN, HALF } from './config.js';

export const ROADS = {
  xs: [-90, -54, -18, 18, 54, 90],         // streets running towards the sea
  zs: [-100, -64, -28, 8],                 // streets running along the coast
  w: 4.2,                                  // half width
  boulevard: 39, bw: 5.2,                  // coast road
  x0: -128, x1: 128, z0: -136, z1: 44,
};
export const MOLE = [[134, 44], [135, 78], [124, 102], [100, 112]];
export const LIGHTHOUSE = [101, 111.6];
export const PIER = { x: -36, z0: 47, z1: 104, w: 3.6 };

function segDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}
export function moleDist(x, z) { let d = 1e9; for (let i = 0; i < MOLE.length - 1; i++) d = Math.min(d, segDist(x, z, MOLE[i], MOLE[i + 1])); return d; }
export const plateau = (z) => 2.7 + clamp(44 - z, -10, 190) * 0.012;

export function baseHeight(x, z) {
  const ax = Math.abs(x), harbour = smooth(44, 47 + Math.max(0, z - 52) * 0.7, x) * (1 - smooth(134, 137, x));
  const outside = smooth(132, 190, ax);
  const wig = outside * ((fbm2(x * 0.013 + 5, 3.7, 3) - 0.5) * 70);
  const zz = z - wig;
  // Land: the city shelf, hills behind and to the sides, mountains far away.
  let land = plateau(z);
  const back = smooth(-138, -330, z), side = smooth(136, 330, ax) * smooth(70, -60, z);
  const hill = Math.max(back, side * 0.8);
  if (hill > 0) {
    const n = fbm2(x * 0.011 + 40, z * 0.011 + 11, 5), far = smooth(260, 1100, Math.max(-z, ax));
    land += hill * (10 + 62 * n) + far * hill * 230 * Math.pow(fbm2(x * 0.0028 + 9, z * 0.0028 + 2, 5), 1.5) + hill * 2 * noise2(x * 0.09, z * 0.09);
  }
  // Beach: sea wall, then sand sliding under the water.
  const beach = 1.55 - (zz - 47) * 0.105 + 0.25 * (noise2(x * 0.08, z * 0.1) - 0.5) - smooth(70, 170, zz) * 9;
  const wall = smooth(46.6, 47.6, zz);
  let h = land * (1 - wall) + Math.max(beach, -17) * wall;
  if (harbour > 0) { const q = land * (1 - smooth(49.6, 50.6, z)) + Math.max(-6.5 - (z - 50) * 0.075, -17) * smooth(49.6, 50.6, z); h = h * (1 - harbour) + q * harbour; }
  if (x > 85 && x < 150 && z > 38 && z < 130) { const d = moleDist(x, z), m = 2.9 - smooth(3.9, 13, d) * 13 - (d > 3.6 ? 0.8 * noise2(x * 0.9, z * 0.9) : 0); if (d < 12) h = Math.max(h, m); }
  return h;
}

export function fillTerrain(H) {
  for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) H[j * HN + i] = baseHeight(i - HALF, j - HALF);
  return H;
}
export function sampleH(H, x, z) {
  const fx = clamp(x + HALF, 0, HN - 1.001), fz = clamp(z + HALF, 0, HN - 1.001), i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * HN + i;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + HN] * (1 - a) + H[k + HN + 1] * a) * b;
}
// Bowl with a raised rim.
export function carveCrater(H, cx, cz, R, depth) {
  const r = Math.ceil(R * 1.9), i0 = clamp(Math.floor(cx + HALF - r), 0, HN - 1), i1 = clamp(Math.ceil(cx + HALF + r), 0, HN - 1), j0 = clamp(Math.floor(cz + HALF - r), 0, HN - 1), j1 = clamp(Math.ceil(cz + HALF + r), 0, HN - 1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = i - HALF, z = j - HALF, wob = 1 + 0.22 * (noise2(x * 0.35 + 7, z * 0.35) - 0.5), d = Math.hypot(x - cx, z - cz) / (R * wob);
    if (d > 1.9) continue;
    const bowl = d < 1 ? -depth * (1 - d * d) : 0, rim = depth * 0.24 * Math.exp(-((d - 1.05) ** 2) / 0.05) * (0.7 + 0.6 * noise2(x * 0.6, z * 0.6));
    H[j * HN + i] = Math.max(H[j * HN + i] + bowl + rim, -22);
  }
  return [i0, j0, i1, j1];
}
// Jagged fault through the epicentre. Returns the polyline used for decals and particles.
export function carveFissure(H, cx, cz, len, width, depth, rand) {
  const pts = [], a0 = rand() * Math.PI; let i0 = HN, j0 = HN, i1 = 0, j1 = 0;
  for (const s of [-1, 1]) {
    let x = cx, z = cz, a = a0 + (s < 0 ? Math.PI : 0); const line = [[x, z, 1]], n = Math.max(3, Math.round(len / 2 / 5));
    for (let k = 1; k <= n; k++) { a += (rand() - 0.5) * 1.1; a = a * 0.8 + (a0 + (s < 0 ? Math.PI : 0)) * 0.2; x += Math.cos(a) * 5; z += Math.sin(a) * 5; line.push([x, z, 1 - k / n]); }
    pts.push(line);
  }
  for (const line of pts) for (let k = 0; k < line.length - 1; k++) {
    const p = line[k], q = line[k + 1], r = 4;
    const a = clamp(Math.floor(Math.min(p[0], q[0]) + HALF - r), 0, HN - 1), b = clamp(Math.ceil(Math.max(p[0], q[0]) + HALF + r), 0, HN - 1), c = clamp(Math.floor(Math.min(p[1], q[1]) + HALF - r), 0, HN - 1), d = clamp(Math.ceil(Math.max(p[1], q[1]) + HALF + r), 0, HN - 1);
    i0 = Math.min(i0, a); i1 = Math.max(i1, b); j0 = Math.min(j0, c); j1 = Math.max(j1, d);
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
      const dist = segDist(i - HALF, j - HALF, p, q), w = width * (0.35 + 0.65 * p[2]); if (dist > w * 1.6) continue;
      const cut = -depth * (0.3 + 0.7 * p[2]) * (1 - smooth(w * 0.35, w * 1.5, dist)), kx = j * HN + i, base = baseHeight(i - HALF, j - HALF) + cut;
      if (base < H[kx]) H[kx] = Math.max(base, -22);
    }
  }
  return { pts, rect: [i0, j0, i1, j1] };
}
