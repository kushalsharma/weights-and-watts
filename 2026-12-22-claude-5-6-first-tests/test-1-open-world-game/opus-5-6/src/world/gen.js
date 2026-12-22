// The world function. Everything about the endless world is derived from (seed, x, z) here:
// terrain height, climate, biomes, lakes, places of interest and roads. No three.js, so the
// workers and the page evaluate exactly the same code.
import { hashI, hashF, RNG, noise2, clamp, sat, lerp, smooth } from '../core/rand.js';
import { villageName, ruinName, properName, regionName } from '../core/names.js';

export const CELL = 420;            // one place of interest at most per cell
export const BLOCK = 4;             // cells per block side; a block holds a fixed mix of places
export const LAKE_CELL = 840;
export const REGION = 1500;

const lin = (hex) => [16, 8, 0].map((s) => Math.pow(((hex >> s) & 255) / 255, 2.2));
export const BIOMES = ['meadow', 'forest', 'autumn', 'blossom', 'taiga', 'snow', 'desert', 'savanna', 'marsh'];
//                 grass tint        density/height of grass
const TINT = [
  [lin(0x7d9c3c), 0.85], [lin(0x567d34), 0.6], [lin(0xa98a3c), 0.62], [lin(0x86ad56), 0.7],
  [lin(0x66804a), 0.5], [lin(0x8b9a78), 0.12], [lin(0xc9a462), 0.03], [lin(0xc2a552), 0.95], [lin(0x66703a), 0.95],
];

export class WorldGen {
  constructor(seed) {
    this.seed = seed | 0;
    this.blocks = new Map(); this.lakes = new Map(); this.roads = new Map(); this.regions = new Map();
    this.w = new Float64Array(9);
    this.temp = 0; this.moist = 0; this.special = 0; this.mount = 0; this.river = 9; this.cont = 0; this.marsh = 0; this.mesa = 0;
  }

  /** Natural height before lakes, places and roads. Leaves climate values on `this`. */
  raw(x, z) {
    const s = this.seed;
    const w1 = noise2(x / 940, z / 940, s + 1), w2 = noise2(x / 940 + 31.7, z / 940 - 12.1, s + 2);
    const wx = x + w1 * 170, wz = z + w2 * 170;
    const c = noise2(wx / 5200 + 0.37, wz / 5200 + 0.61, s + 3) * 0.62 + noise2(wx / 2300, wz / 2300, s + 4) * 0.34 + noise2(x / 760, z / 760, s + 5) * 0.1 + 0.27;
    this.cont = c;
    // base elevation from the continental value
    let h = c < -0.12 ? -11 + (c + 0.12) * 90 : c < 0 ? c * 92 : c < 0.05 ? c * 70 : c < 0.2 ? 3.5 + (c - 0.05) * 62 : 12.8 + (c - 0.2) * 48;
    if (h < -46) h = -46;
    const land = smooth(0.0, 0.16, c);

    let temp = noise2(x / 3900 + 5.3, z / 3900 + 1.7, s + 6) * 1.15 + noise2(x / 1300, z / 1300, s + 7) * 0.28;
    let moist = noise2(x / 3100 - 3.1, z / 3100 + 9.2, s + 8) * 1.15 + noise2(x / 1100, z / 1100, s + 9) * 0.3;
    const special = noise2(x / 2100 + 17.3, z / 2100 - 4.4, s + 10) * 1.1 + noise2(x / 700, z / 700, s + 11) * 0.15;

    // mountains
    const mn = noise2(wx / 2900 + 8.8, wz / 2900 - 2.2, s + 12) + noise2(wx / 1250, wz / 1250, s + 13) * 0.3;
    const mount = smooth(0.02, 0.52, mn) * smooth(0.03, 0.26, c);
    this.mount = mount;
    if (mount > 0.001) {
      let a = 0.5, f = 1 / 980, sum = 0, prev = 1;
      for (let i = 0; i < 6; i++) {
        let n = 1 - Math.abs(noise2(wx * f + i * 3.7, wz * f - i * 5.1, s + 20 + i));
        n = n * n; sum += n * a * prev; prev = sat(n * 1.25); a *= 0.5; f *= 2.07;
      }
      h += mount * Math.pow(sum, 1.55) * 430;
    }
    // hills and small relief
    const hill = noise2(wx / 410, wz / 410, s + 30) * 0.62 + noise2(x / 170, z / 170, s + 31) * 0.27 + noise2(x / 70, z / 70, s + 32) * 0.11;
    const rolling = 0.35 + 0.65 * smooth(-0.35, 0.35, noise2(x / 1500, z / 1500, s + 33));
    h += (hill + 0.32) * 32 * land * rolling;
    h += (noise2(x / 26, z / 26, s + 34) * 0.75 + noise2(x / 9, z / 9, s + 35) * 0.16) * (0.35 + mount * 1.6) * smooth(-0.1, 0.08, c);

    // desert dunes, then terraces that make climbable cliffs and mesas
    const hot = smooth(0.2, 0.42, temp), desert = hot * smooth(0.06, -0.2, moist);
    if (desert > 0.01) {
      const dn = 1 - Math.abs(noise2((wx * 0.8 + wz * 0.6) / 150, (wz * 0.8 - wx * 0.6) / 420, s + 36));
      h += dn * dn * 11 * desert * land * (1 - mount);
    }
    const mesa = desert * smooth(0.0, 0.3, noise2(x / 900, z / 900, s + 37));
    this.mesa = mesa;
    const esc = smooth(0.12, 0.3, noise2(x / 1050 + 3.3, z / 1050 + 6.1, s + 38)) * smooth(0.06, 0.16, c) * (1 - smooth(0.15, 0.5, mount) * 0.92);
    const terr = Math.max(mesa, esc * 0.92);
    if (terr > 0.01) {
      const S = mesa > esc ? 30 : 21, base = h + mesa * 26 * smooth(-0.1, 0.25, noise2(x / 330, z / 330, s + 39));
      const k = base / S + noise2(x / 210, z / 210, s + 40) * 0.35, fl = Math.floor(k), f = k - fl;
      const st = smooth(0.44, 0.56, f);
      h = lerp(h, (fl + st * 0.86 + f * 0.14 - noise2(x / 210, z / 210, s + 40) * 0.35) * S, terr);
    }
    // marshland settles towards the water line in shallow pools
    const marsh = smooth(0.18, 0.42, moist) * smooth(-0.35, -0.1, temp) * smooth(0.45, 0.2, temp) * smooth(0.02, 0.06, c) * smooth(0.24, 0.14, c) * (1 - mount);
    this.marsh = marsh;
    if (marsh > 0.01) h = lerp(h, 0.35 + noise2(x / 34, z / 34, s + 41) * 1.5 + noise2(x / 13, z / 13, s + 42) * 0.35, marsh * 0.95);

    // rivers follow the zero line of a warped noise field and cut valleys down to sea level
    const rn = Math.abs(noise2(wx / 1750 - 7.7, wz / 1750 + 2.9, s + 43) + noise2(x / 520, z / 520, s + 44) * 0.16);
    const t = rn / 0.0145; this.river = t;
    if (t < 14 && c > -0.05) {
      const str = (1 - smooth(0.25, 0.55, mount)) * smooth(-0.05, 0.02, c);
      const u = t - 1;
      const bank = t < 1 ? -3.4 * (1 - t * t) + 0.35 * t : 0.35 + u * 1.5 + u * u * 1.25;
      if (bank < h) h = lerp(h, bank + (h - bank) * smooth(3, 14, t), str);
    }
    this.temp = temp - Math.max(0, h - 55) / 190; this.moist = moist; this.special = special; this.desert = desert;
    return h;
  }

  lakeAt(lx, lz) {
    const key = lx + ',' + lz; let L = this.lakes.get(key);
    if (L !== undefined) return L;
    const s = this.seed + 900; L = null;
    if (hashF(lx, lz, s) < 0.55) {
      const R = 45 + hashF(lx, lz, s + 1) * 65;
      const x = lx * LAKE_CELL + 200 + hashF(lx, lz, s + 2) * (LAKE_CELL - 400), z = lz * LAKE_CELL + 200 + hashF(lx, lz, s + 3) * (LAKE_CELL - 400);
      const h0 = this.raw(x, z); const okBiome = this.desert < 0.3 || hashF(lx, lz, s + 4) < 0.25;
      let mn = h0, mx = h0;
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; const h = this.raw(x + Math.cos(a) * R * 1.2, z + Math.sin(a) * R * 1.2); mn = Math.min(mn, h); mx = Math.max(mx, h); }
      if (okBiome && mn > 13 && h0 < 230 && mx - mn < 22 + R * 0.12) L = { x, z, R, level: mn - 0.6, depth: 4 + R * 0.09 };
    }
    this.lakes.set(key, L); return L;
  }
  lakeNear(x, z) { return this.lakeAt(Math.floor(x / LAKE_CELL), Math.floor(z / LAKE_CELL)); }

  /** Height with lakes applied. */
  base(x, z) {
    const h = this.raw(x, z), L = this.lakeNear(x, z);
    if (!L) return h;
    const dx = x - L.x, dz = z - L.z, d2 = dx * dx + dz * dz;
    if (d2 > L.R * L.R * 4) return h;
    const d = Math.sqrt(d2) / L.R * (1 + noise2(x / 46, z / 46, this.seed + 45) * 0.26);
    if (d < 1) return L.level + 0.25 - (L.depth) * (1 - d * d) * (1 - d * d * 0.35);
    const rim = Math.max(h, L.level + 0.25 + Math.min(1.6, (d - 1) * 7));
    return lerp(rim, h, smooth(1.45, 1.9, d));
  }
  waterLevel(x, z) {
    const L = this.lakeNear(x, z);
    if (L) { const dx = x - L.x, dz = z - L.z; if (dx * dx + dz * dz < L.R * L.R * 1.9) return L.level; }
    return 0;
  }

  /** The 16 cells of a block share out a fixed mix of places, so there is always something in reach. */
  block(bx, bz) {
    const key = bx + ',' + bz; let B = this.blocks.get(key);
    if (B) return B;
    const rng = new RNG(hashI(bx, bz, this.seed + 700));
    B = { cells: new Array(16).fill(null), village: null, beacon: null };
    this.blocks.set(key, B);
    const cand = [];
    for (let i = 0; i < 16; i++) {
      const cx = bx * BLOCK + (i & 3), cz = bz * BLOCK + (i >> 2), list = [];
      for (let k = 0; k < 7; k++) {
        const x = Math.round(cx * CELL + rng.range(110, CELL - 110)), z = Math.round(cz * CELL + rng.range(110, CELL - 110));
        const h = this.base(x, z), L = this.lakeNear(x, z);
        let mnS = h, mxS = h, mnL = h, mxL = h;
        for (let a = 0; a < 6; a++) {
          const c = Math.cos(a * 1.047), s = Math.sin(a * 1.047);
          const h1 = this.base(x + c * 20, z + s * 20), h2 = this.base(x + c * 62, z + s * 62);
          mnS = Math.min(mnS, h1); mxS = Math.max(mxS, h1); mnL = Math.min(mnL, h2); mxL = Math.max(mxL, h2);
        }
        const wet = L ? Math.hypot(x - L.x, z - L.z) < L.R * 1.5 : false;
        list.push({ x, z, h, vs: mxS - mnS, vl: Math.max(mxL, mxS) - Math.min(mnL, mnS), min: mnS, minL: Math.min(mnL, mnS), wet, wetL: L ? Math.hypot(x - L.x, z - L.z) < L.R * 1.4 + 70 : false });
      }
      cand.push(list);
    }
    const free = rng.shuffle([...Array(16).keys()]);
    const take = (type, test, score) => {
      let best = null, bs = 1e9, bi = -1;
      for (const i of free) for (const p of cand[i]) { if (!test(p)) continue; const sc = score(p, i); if (sc < bs) { bs = sc; best = p; bi = i; } }
      if (!best) return null;
      free.splice(free.indexOf(bi), 1);
      const f = this.makeFeature(type, best, bx * BLOCK + (bi & 3), bz * BLOCK + (bi >> 2));
      B.cells[bi] = f; return f;
    };
    const order = new Map(free.map((v, i) => [v, i]));
    B.village = take('village', (p) => p.minL > 1.2 && p.vl < 17 && p.h < 120 && !p.wetL, (p, i) => p.vl + order.get(i) * 0.6);
    B.beacon = take('beacon', (p) => p.min > 2 && p.vs < 16 && !p.wet, (p, i) => -p.h * 0.5 + order.get(i) * 2);
    const flat = (p) => p.min > 1.5 && p.vs < 11 && !p.wet;
    const rnd = (p, i) => order.get(i) * 10 + p.vs;
    const mix = ['songstones', 'wind', 'greattree', 'ruin', 'ruin', 'ruin', 'camp', 'camp', 'arch', 'arch'];
    for (const t of mix) take(t, flat, rnd);
    return B;
  }
  makeFeature(type, p, cx, cz) {
    const seed = hashI(cx, cz, this.seed + 800);
    const R = { village: [60, 40], beacon: [13, 16], songstones: [15, 14], wind: [12, 12], greattree: [11, 16], ruin: [24, 16], camp: [8, 9], arch: [8, 12] }[type];
    this.surface(p.x, p.z, p.h, 0);
    const f = { id: type[0] + cx + '_' + cz, type, x: p.x, z: p.z, y: p.h, r: R[0], blend: R[1], seed, cx, cz, biome: this.dominant() };
    f.name = type === 'village' ? villageName(seed) : type === 'beacon' ? `${properName(seed)} Beacon` : type === 'ruin' ? ruinName(seed)
      : type === 'songstones' ? `Songstones of ${properName(seed)}` : type === 'wind' ? `Windgate of ${properName(seed)}` : type === 'greattree' ? `Elder ${properName(seed)}`
        : type === 'camp' ? "Traveller's Camp" : `The ${properName(seed)} Ribs`;
    return f;
  }
  featureInCell(cx, cz) {
    const bx = Math.floor(cx / BLOCK), bz = Math.floor(cz / BLOCK);
    return this.block(bx, bz).cells[(cx - bx * BLOCK) + (cz - bz * BLOCK) * 4];
  }
  featureAt(x, z) { return this.featureInCell(Math.floor(x / CELL), Math.floor(z / CELL)); }
  featuresNear(x, z, r) {
    const out = [], x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) { const f = this.featureInCell(cx, cz); if (f && (f.x - x) ** 2 + (f.z - z) ** 2 < r * r) out.push(f); }
    return out;
  }

  /** Height with lakes and levelled places (no roads). */
  height(x, z) {
    let h = this.base(x, z);
    const f = this.featureAt(x, z);
    if (f) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < f.r + f.blend) {
        const k = 1 - smooth(f.r * 0.8, f.r + f.blend, d);
        h = lerp(h, f.type === 'village' ? f.y + (h - f.y) * 0.12 : f.y, k);
      }
    }
    return h;
  }

  // ---- roads ---------------------------------------------------------------------------
  /** Roads join each village with its eastern and southern neighbours, found with A* over real terrain. */
  road(bx, bz, dir) {
    const key = bx + ',' + bz + ',' + dir; let R = this.roads.get(key);
    if (R !== undefined) return R;
    const a = this.block(bx, bz).village, b = dir ? this.block(bx, bz + 1).village : this.block(bx + 1, bz).village;
    R = a && b ? this.findRoad(a, b) : null;
    this.roads.set(key, R); return R;
  }
  findRoad(a, b) {
    const G = 44, m = 9;
    const x0 = Math.floor(Math.min(a.x, b.x) / G) - m, z0 = Math.floor(Math.min(a.z, b.z) / G) - m;
    const W = Math.floor(Math.max(a.x, b.x) / G) + m - x0 + 1, H = Math.floor(Math.max(a.z, b.z) / G) + m - z0 + 1;
    if (W * H > 9000) return null;
    const hs = new Float32Array(W * H).fill(NaN), g = new Float32Array(W * H).fill(1e9), from = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H);
    const height = (i) => { let h = hs[i]; if (h !== h) { const x = (x0 + i % W) * G, z = (z0 + Math.floor(i / W)) * G; h = this.base(x, z); if (h < this.waterLevel(x, z) + 0.4) h = -Math.max(1, Math.abs(h)) - 1000; hs[i] = h; } return h; };
    const idx = (p) => Math.round(p.x / G) - x0 + (Math.round(p.z / G) - z0) * W;
    const start = idx(a), goal = idx(b), gx = goal % W, gz = Math.floor(goal / W);
    const heap = [[0, start]]; g[start] = 0;
    const push = (e) => { let i = heap.length; heap.push(e); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break;[heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    while (heap.length) {
      const [, i] = pop(); if (done[i]) continue; done[i] = 1; if (i === goal) break;
      const cx = i % W, cz = Math.floor(i / W), hi = height(i);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = cx + dx, nz = cz + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        const j = nx + nz * W; if (done[j]) continue;
        const hj = height(j), len = dx && dz ? 1.414 : 1;
        let c = len;
        if (hj < -900) c += 6; else if (hi > -900) { const sl = Math.abs(hj - hi) / (len * G); c += sl * sl * 60 + sl * 2; }
        const ng = g[i] + c;
        if (ng < g[j]) { g[j] = ng; from[j] = i; push([ng + Math.hypot(nx - gx, nz - gz), j]); }
      }
    }
    if (from[goal] < 0) return null;
    let pts = [];
    for (let i = goal; i >= 0; i = from[i]) { const cx = x0 + i % W, cz = z0 + Math.floor(i / W); pts.push([cx * G + (hashF(cx, cz, 5) - 0.5) * 16, cz * G + (hashF(cx, cz, 6) - 0.5) * 16]); }
    pts.reverse(); pts[0] = [a.x, a.z]; pts[pts.length - 1] = [b.x, b.z];
    for (let k = 0; k < 2; k++) {
      const q = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], n = pts[i + 1]; q.push([p[0] * 0.75 + n[0] * 0.25, p[1] * 0.75 + n[1] * 0.25], [p[0] * 0.25 + n[0] * 0.75, p[1] * 0.25 + n[1] * 0.75]); }
      q.push(pts[pts.length - 1]); pts = q;
    }
    // finer steps so slopes are followed closely
    const P = [pts[0]];
    for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], n = pts[i], l = Math.hypot(n[0] - p[0], n[1] - p[1]), k = Math.max(1, Math.round(l / 9)); for (let j = 1; j <= k; j++) P.push([lerp(p[0], n[0], j / k), lerp(p[1], n[1], j / k)]); }
    const n = P.length, hh = new Float64Array(n), wet = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const h = this.height(P[i][0], P[i][1]); const wl = this.waterLevel(P[i][0], P[i][1]); wet[i] = h < wl + 0.35 ? 1 : 0; hh[i] = Math.max(h, wl + 0.9); }
    for (let k = 0; k < 3; k++) for (let i = 1; i < n - 1; i++) if (!wet[i]) hh[i] = (hh[i - 1] + hh[i] * 2 + hh[i + 1]) / 4;
    // bridges over short wet spans
    const bridges = [];
    for (let i = 1; i < n - 1; i++) if (wet[i]) {
      let j = i; while (j < n - 1 && wet[j]) j++;
      const i0 = Math.max(0, i - 1), j0 = Math.min(n - 1, j), len = Math.hypot(P[j0][0] - P[i0][0], P[j0][1] - P[i0][1]);
      if (len < 75 && j < n - 1) {
        const y = Math.max(hh[i0], hh[j0], 1.5);
        bridges.push({ x0: P[i0][0], z0: P[i0][1], y0: hh[i0], x1: P[j0][0], z1: P[j0][1], y1: hh[j0], y, len });
      }
      i = j;
    }
    let mnx = 1e18, mxx = -1e18, mnz = 1e18, mxz = -1e18;
    for (const p of P) { mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mnz = Math.min(mnz, p[1]); mxz = Math.max(mxz, p[1]); }
    return { pts: P, h: hh, wet, bridges, mnx, mxx, mnz, mxz, id: a.id + b.id };
  }
  roadsNear(x0, z0, x1, z1) {
    const S = CELL * BLOCK, out = [];
    for (let bz = Math.floor((z0 - 500) / S) - 1; bz <= Math.floor((z1 + 500) / S); bz++) for (let bx = Math.floor((x0 - 500) / S) - 1; bx <= Math.floor((x1 + 500) / S); bx++) for (let d = 0; d < 2; d++) {
      const r = this.road(bx, bz, d);
      if (r && r.mnx < x1 && r.mxx > x0 && r.mnz < z1 && r.mxz > z0) out.push(r);
    }
    return out;
  }
  /** Flat list of road segments that matter inside a rectangle: x0,z0,h0,x1,z1,h1. */
  roadSegs(x0, z0, x1, z1) {
    const out = [], M = 14;
    for (const r of this.roadsNear(x0 - M, z0 - M, x1 + M, z1 + M)) for (let i = 0; i < r.pts.length - 1; i++) {
      if (r.wet[i] || r.wet[i + 1]) continue;
      const a = r.pts[i], b = r.pts[i + 1];
      if (Math.max(a[0], b[0]) < x0 - M || Math.min(a[0], b[0]) > x1 + M || Math.max(a[1], b[1]) < z0 - M || Math.min(a[1], b[1]) > z1 + M) continue;
      out.push(a[0], a[1], r.h[i], b[0], b[1], r.h[i + 1]);
    }
    return out;
  }
  /** Applies road levelling to height h; leaves the road strength on this.path. */
  applyRoad(segs, x, z, h) {
    let best = 200, bh = 0;
    for (let i = 0; i < segs.length; i += 6) {
      const ax = segs[i], az = segs[i + 1], dx = segs[i + 3] - ax, dz = segs[i + 4] - az;
      const t = sat(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-6));
      const ex = ax + dx * t - x, ez = az + dz * t - z, d2 = ex * ex + ez * ez;
      if (d2 < best) { best = d2; bh = segs[i + 2] + (segs[i + 5] - segs[i + 2]) * t; }
    }
    this.path = 0;
    if (best >= 200) return h;
    const d = Math.sqrt(best);
    this.path = 1 - smooth(1.2, 2.6, d + noise2(x / 3.1, z / 3.1, 77) * 0.7);
    return lerp(h, bh, (1 - smooth(2.2, 13, d)) * 0.92);
  }

  // ---- surface -------------------------------------------------------------------------
  /** Biome weights for the climate left behind by raw(). */
  weights(h) {
    const T = this.temp, M = this.moist, w = this.w;
    const snow = smooth(-0.36, -0.52, T), hot = smooth(0.2, 0.42, T) * (1 - snow), desert = Math.min(hot, this.desert * smooth(-0.1, 0.2, T));
    const taiga = smooth(-0.08, -0.28, T) * (1 - snow), sav = Math.max(0, hot - desert), rest = Math.max(0, 1 - snow - hot - taiga);
    const marsh = Math.min(rest, this.marsh), r2 = rest - marsh;
    const aut = smooth(0.2, 0.34, this.special) * r2, blo = smooth(-0.3, -0.42, this.special) * r2, r3 = Math.max(0, r2 - aut - blo), fo = smooth(-0.02, 0.2, M);
    w[0] = r3 * (1 - fo); w[1] = r3 * fo; w[2] = aut; w[3] = blo; w[4] = taiga; w[5] = snow; w[6] = desert; w[7] = sav; w[8] = marsh;
    return w;
  }
  dominant() { let b = 0; for (let i = 1; i < 9; i++) if (this.w[i] > this.w[b]) b = i; return BIOMES[b]; }

  /**
   * Ground colour and material weights at a point whose climate is current.
   * Results: this.cr/cg/cb (linear grass tint), sand, snowW, rockW, grass (0..1)
   */
  surface(x, z, h, slope) {
    const w = this.weights(h), s = this.seed;
    let r = 0, g = 0, b = 0, gd = 0;
    for (let i = 0; i < 9; i++) { const k = w[i]; if (k <= 0) continue; const c = TINT[i][0]; r += c[0] * k; g += c[1] * k; b += c[2] * k; gd += TINT[i][1] * k; }
    const n1 = noise2(x / 73, z / 73, s + 50), n2 = noise2(x / 17, z / 17, s + 51), n3 = noise2(x / 330, z / 330, s + 52);
    const dry = 1 + (n1 * 0.16 + n3 * 0.2), v = 1 + n2 * 0.12 + n1 * 0.08;
    this.cr = clamp(r * dry * v, 0, 1); this.cg = clamp(g * v, 0, 1); this.cb = clamp(b * v * (2 - dry), 0, 1);
    const wl = this.waterLevel(x, z), hw = h - wl;
    const beach = wl > 0 ? smooth(0.55, 0.1, hw + n2 * 0.3) : smooth(2.6, 1.3, hw + n2 * 0.7 + n1 * 0.5) * (1 - w[8] * 0.8) * (0.25 + 0.75 * smooth(0.16, 0.07, this.cont) + 0.4 * smooth(1.6, 0.6, hw));
    this.sand = sat(Math.max(beach, w[6] * (1 - this.mesa * 0.35)));
    this.snowW = sat(w[5] * smooth(1.25, 0.65, slope + n2 * 0.25) * (hw > 0.2 ? 1 : 0.2));
    this.rockW = smooth(0.72, 1.05, slope + n2 * 0.14 + this.mount * 0.12);
    this.grass = gd * (1 - this.sand) * (1 - this.snowW * 0.9) * (1 - this.rockW) * smooth(-0.55, 0.15, n1 * 0.6 + n2 * 0.5 + 0.25) * (hw > 0.25 ? 1 : 0);
    if (hw < 0) this.sand = Math.max(this.sand, 0.75);
  }
  /** Forest density 0..1 for the current climate/weights. */
  forest(x, z) {
    const w = this.w, s = this.seed;
    const cl = noise2(x / 190, z / 190, s + 60) * 0.75 + noise2(x / 62, z / 62, s + 61) * 0.4;
    const glade = smooth(-0.28, 0.12, cl), copse = smooth(0.3, 0.52, cl);
    return w[0] * (copse * 0.6 + 0.012) + w[1] * (0.1 + glade * 0.85) + w[2] * (0.06 + glade * 0.75) + w[3] * (0.05 + glade * 0.5) + w[4] * (0.06 + glade * 0.8)
      + w[5] * glade * 0.16 + w[6] * 0.035 + w[7] * (0.018 + copse * 0.14) + w[8] * (0.03 + glade * 0.22);
  }

  // ---- regions -------------------------------------------------------------------------
  /** Dominant biome of the ground at a point (a named region may cross into its neighbours). */
  biomeAt(x, z) { const h = this.base(x, z); this.weights(h); return this.dominant(); }
  regionAt(x, z) {
    const gx = Math.floor(x / REGION), gz = Math.floor(z / REGION); let best = null, bd = 1e18;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = gx + i, cz = gz + j, px = (cx + 0.15 + hashF(cx, cz, this.seed + 60) * 0.7) * REGION, pz = (cz + 0.15 + hashF(cx, cz, this.seed + 61) * 0.7) * REGION;
      const d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = [cx, cz, px, pz]; }
    }
    const key = best[0] + ',' + best[1]; let R = this.regions.get(key);
    if (!R) {
      const h = this.base(best[2], best[3]); this.weights(h);
      const biome = h < -1 && this.waterLevel(best[2], best[3]) === 0 && this.river > 2 ? 'ocean' : this.dominant();
      R = { key, biome, name: regionName(hashI(best[0], best[1], this.seed + 62), biome), x: best[2], z: best[3] }; this.regions.set(key, R);
    }
    return R;
  }

  /** A kind place to begin: a gentle meadow in sight of a beacon, with a village not far off. */
  findSpawn() {
    let best = null, bs = -1e9;
    for (let ring = 0; ring < 5; ring++) {
      for (let bz = -ring; bz <= ring; bz++) for (let bx = -ring; bx <= ring; bx++) {
        if (Math.max(Math.abs(bx), Math.abs(bz)) !== ring) continue;
        const B = this.block(bx, bz); if (!B.village || !B.beacon) continue;
        const v = B.village, b = B.beacon, dvb = Math.hypot(v.x - b.x, v.z - b.z);
        for (let a = 0; a < 16; a++) {
          const d = 150 + (a % 3) * 35, x = b.x + Math.cos(a * 0.3927) * d, z = b.z + Math.sin(a * 0.3927) * d, h = this.height(x, z);
          this.surface(x, z, h, 0);
          const e = 4, sl = Math.hypot(this.height(x + e, z) - this.height(x - e, z), this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
          this.raw(x, z); this.surface(x, z, h, sl);
          if (h < 3 || sl > 0.3 || h < this.waterLevel(x, z) + 1) continue;
          const sc = (this.w[0] * 3 + this.w[3] * 1.5 + this.w[1] + this.w[2]) * 40 - this.w[5] * 100 - this.w[6] * 60 - sl * 40 - this.forest(x, z) * 45 - Math.abs(dvb - 600) * 0.03 - ring * 6 - Math.max(0, h - 60) * 0.3 + Math.min(40, h - b.y > 0 ? -20 : 10);
          if (sc > bs) { bs = sc; best = { x, z, beacon: b, village: v, yaw: Math.atan2(b.x - x, b.z - z) }; }
        }
      }
      if (best && bs > 60 - ring * 5) break;
    }
    return best || { x: 0, z: 0, yaw: 0 };
  }
}
