// World worker: terrain chunks, vegetation placement, places (geometry) and map tiles.
import { buildBody } from '../entities/bodies.js';
import { WorldGen } from './gen.js';
import { hashI, hashF, RNG, noise2, sat, lerp, smooth, clamp } from '../core/rand.js';
import { TREE, ROCK0, SC, TILE, STILE } from './flora.js';
import { buildPlace, buildBridge } from './places.js';

let gen = null;
const N = 64, V = N + 1, B = 2, W = V + B * 2;
const H = new Float32Array(W * W);
const enc = (v) => Math.round(Math.pow(sat(v), 1 / 2.2) * 255);

function chunk({ x0, z0, size }) {
  const st = size / N, segs = size <= 512 ? gen.roadSegs(x0 - st * 2, z0 - st * 2, x0 + size + st * 2, z0 + size + st * 2) : [];
  const nv = V * V + V * 4;
  const aH = new Float32Array(nv * 2), aN = new Int16Array(nv * 4), aC = new Uint8Array(nv * 4), aM = new Uint8Array(nv * 4);
  let mn = 1e9, mx = -1e9;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = x0 + (i - B) * st, z = z0 + (j - B) * st;
    let h = gen.height(x, z);
    let path = 0; if (segs.length) { const t = gen.temp, m = gen.moist, sp = gen.special, mo = gen.mount, me = gen.mesa, ma = gen.marsh, de = gen.desert, co = gen.cont; h = gen.applyRoad(segs, x, z, h); path = gen.path; gen.temp = t; gen.moist = m; gen.special = sp; gen.mount = mo; gen.mesa = me; gen.marsh = ma; gen.desert = de; gen.cont = co; }
    H[i + j * W] = h;
    if (i < B || j < B || i >= W - B || j >= W - B) continue;
    const k = (i - B) + (j - B) * V, o = k * 4;
    // the colour pass needs the climate that height() just left behind
    aH[k * 2] = h; if (h < mn) mn = h; if (h > mx) mx = h;
    aM[o + 2] = path * 255;
    clim[k * 7] = gen.temp; clim[k * 7 + 1] = gen.moist; clim[k * 7 + 2] = gen.special; clim[k * 7 + 3] = gen.mount; clim[k * 7 + 4] = gen.mesa; clim[k * 7 + 5] = gen.marsh; clim[k * 7 + 6] = gen.desert; contA[k] = gen.cont;
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const k = i + j * V, o = k * 4, c = (i + B) + (j + B) * W;
    const nx = (H[c - 1] - H[c + 1]) / (2 * st), nz = (H[c - W] - H[c + W]) / (2 * st), l = 1 / Math.hypot(nx, 1, nz);
    aN[o] = nx * l * 32767; aN[o + 1] = nz * l * 32767;
    // coarse height and normal for the geomorph
    const oi = i & 1, oj = j & 1;
    aH[k * 2 + 1] = oi && oj ? (H[c - 1 - W] + H[c + 1 + W]) / 2 : oi ? (H[c - 1] + H[c + 1]) / 2 : oj ? (H[c - W] + H[c + W]) / 2 : H[c];
    const x = x0 + i * st, z = z0 + j * st, h = H[c], q = k * 7;
    gen.temp = clim[q]; gen.moist = clim[q + 1]; gen.special = clim[q + 2]; gen.mount = clim[q + 3]; gen.mesa = clim[q + 4]; gen.marsh = clim[q + 5]; gen.desert = clim[q + 6]; gen.cont = contA[k];
    const slope = Math.hypot(nx, nz);
    gen.surface(x, z, h, slope);
    let forest = gen.forest(x, z) * (1 - gen.rockW) * (h > gen.waterLevel(x, z) + 0.6 ? 1 : 0), path = aM[o + 2] / 255;
    const f = gen.featureAt(x, z);
    if (f) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r + f.blend) { const inn = 1 - smooth(f.r * 0.5, f.r + 6, d + noise2(x / 7, z / 7, 9) * 5); forest *= 1 - inn; path = Math.max(path, inn * PATHY[f.type] * (0.75 + 0.5 * noise2(x / 9, z / 9, 10))); } }
    const grass = gen.grass * (1 - sat(path * 1.3)) * (1 - forest * 0.35);
    aC[o] = enc(gen.cr); aC[o + 1] = enc(gen.cg); aC[o + 2] = enc(gen.cb); aC[o + 3] = sat(grass) * 255;
    aM[o] = gen.sand * 255; aM[o + 1] = gen.snowW * 255; aM[o + 2] = sat(path) * 255; aM[o + 3] = sat(forest) * 255;
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const i0 = i - (i & 1), i1 = i + (i & 1), j0 = j - (j & 1), j1 = j + (j & 1), o = (i + j * V) * 4;
    let sx = 0, sz = 0;
    for (let q = 0; q < 2; q++) { const c = (q ? i1 : i0) + B + ((q ? j1 : j0) + B) * W, nx = (H[c - 2] - H[c + 2]) / (4 * st), nz = (H[c - 2 * W] - H[c + 2 * W]) / (4 * st), l = 0.5 / Math.hypot(nx, 1, nz); sx += nx * l; sz += nz * l; }
    aN[o + 2] = sx * 32767; aN[o + 3] = sz * 32767;
  }
  // skirts reuse the edge vertices
  for (let e = 0; e < 4; e++) for (let i = 0; i < V; i++) {
    const s = e === 0 ? i : e === 1 ? i + N * V : e === 2 ? i * V : N + i * V, d = V * V + e * V + i;
    aH[d * 2] = aH[s * 2]; aH[d * 2 + 1] = aH[s * 2 + 1];
    for (let k = 0; k < 4; k++) { aN[d * 4 + k] = aN[s * 4 + k]; aC[d * 4 + k] = aC[s * 4 + k]; aM[d * 4 + k] = aM[s * 4 + k]; }
  }
  return [{ aH, aN, aC, aM, mn, mx }, [aH.buffer, aN.buffer, aC.buffer, aM.buffer]];
}
const clim = new Float64Array(V * V * 7), contA = new Float64Array(V * V);
const PATHY = { village: 0.75, beacon: 0.5, ruin: 0.45, songstones: 0.25, wind: 0.3, greattree: 0.0, camp: 0.8, arch: 0.2 };

const hsl = (h, s, l) => { const f = (n) => { const k = (n + h * 12) % 12; const v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.pow(v, 2.2); }; return [f(0), f(8), f(4)]; };
const slopeAt = (x, z, h) => { const e = 1.5; return Math.hypot(gen.height(x + e, z) - h, gen.height(x, z + e) - h) / e; };

function blockedByPlace(x, z, pad) {
  const f = gen.featureAt(x, z); if (!f) return false;
  const d = Math.hypot(x - f.x, z - f.z), r = f.type === 'village' ? f.r + 14 : f.r + 3;
  return d < r + pad;
}
const nearRoad = (segs, x, z, r) => { for (let i = 0; i < segs.length; i += 6) { const ax = segs[i], az = segs[i + 1], dx = segs[i + 3] - ax, dz = segs[i + 4] - az, t = sat(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-6)); if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < r * r) return true; } return false; };

function veg({ tx, tz }) {
  const x0 = tx * TILE, z0 = tz * TILE, C = 22, s = TILE / C, out = [], seed = gen.seed + 3000;
  const segs = gen.roadSegs(x0, z0, x0 + TILE, z0 + TILE);
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const gx = tx * C + i, gz = tz * C + j, r0 = hashF(gx, gz, seed);
    const x = x0 + (i + 0.08 + hashF(gx, gz, seed + 1) * 0.84) * s, z = z0 + (j + 0.08 + hashF(gx, gz, seed + 2) * 0.84) * s;
    const h = gen.height(x, z), wl = gen.waterLevel(x, z), hw = h - wl;
    if (hw < 0.35) continue;
    const w = gen.weights(h), T = gen.temp, sandy = wl === 0 && hw < 2.6, r1 = hashF(gx, gz, seed + 3), r2 = hashF(gx, gz, seed + 4), r3 = hashF(gx, gz, seed + 5);
    let den = gen.forest(x, z), type = -1, tint = null, sc = 0.75 + r3 * 0.55;
    if (sandy) { den = T > 0.1 && gen.cont < 0.09 ? 0.055 : 0; }
    else den *= smooth(0.6, 2.4, hw + w[8] * 3);
    if (r0 > den) continue;
    let b = 0, acc = 0; const pick = r1 * 0.9999; for (; b < 8; b++) { acc += w[b]; if (pick < acc) break; }
    if (sandy && T > 0.1) { type = TREE.palm; tint = hsl(0.24 + r2 * 0.04, 0.5, 0.36); }
    else if (b === 0) { type = r2 < 0.55 ? TREE.oakA : r2 < 0.85 ? TREE.oakB : TREE.birchA; tint = hsl(0.225 + r3 * 0.05, 0.5, 0.34 + r2 * 0.05); sc *= 1.08; }
    else if (b === 1) { type = r2 < 0.38 ? TREE.oakA : r2 < 0.68 ? TREE.oakB : r2 < 0.8 ? TREE.birchA : r2 < 0.9 ? TREE.birchB : TREE.pineA; tint = type === TREE.pineA ? hsl(0.30, 0.36, 0.26) : hsl(0.245 + r3 * 0.06, 0.48, 0.29 + r1 * 0.05); }
    else if (b === 2) { const p = r2; type = p < 0.62 ? TREE.maple : p < 0.85 ? TREE.birchA : TREE.oakB; tint = p < 0.62 ? hsl(0.025 + r3 * 0.065, 0.75, 0.42 + r1 * 0.05) : p < 0.85 ? hsl(0.125 + r3 * 0.025, 0.78, 0.47) : hsl(0.09, 0.62, 0.38); }
    else if (b === 3) { type = r2 < 0.8 ? TREE.cherry : TREE.birchB; tint = type === TREE.cherry ? hsl(0.93 + r3 * 0.035, 0.62, 0.77 + r1 * 0.06) : hsl(0.24, 0.45, 0.42); sc *= 1.05; }
    else if (b === 4) { type = r2 < 0.55 ? TREE.pineA : r2 < 0.93 ? TREE.pineB : TREE.birchB; tint = type === TREE.birchB ? hsl(0.16, 0.6, 0.42) : hsl(0.295 + r3 * 0.05, 0.34, 0.24 + r1 * 0.05); }
    else if (b === 5) { type = r2 < 0.75 ? TREE.pineA : r2 < 0.86 ? TREE.pineB : TREE.dead; tint = hsl(0.4, 0.2, 0.25); sc *= 0.8; }
    else if (b === 6) { type = r2 < 0.62 ? TREE.cactus : TREE.dead; tint = hsl(0.27, 0.33, 0.35); sc *= type === TREE.dead ? 0.6 : 1; }
    else if (b === 7) { type = r2 < 0.86 ? TREE.acacia : TREE.oakA; tint = hsl(0.19 + r3 * 0.03, 0.46, 0.33 + r1 * 0.04); sc *= 1.15; }
    else { type = r2 < 0.66 ? TREE.willow : r2 < 0.86 ? TREE.dead : TREE.oakB; tint = hsl(0.2 + r3 * 0.03, 0.4, 0.33); }
    if (blockedByPlace(x, z, 1) || (segs.length && nearRoad(segs, x, z, 4))) continue;
    const sl = slopeAt(x, z, h); if (sl > 0.75) continue;
    if (r3 > 0.985 && b < 4) sc *= 1.5;
    out.push(type, x - x0, h - 0.12 - sl * 0.3, z - z0, sc, hashF(gx, gz, seed + 6) * 6.283, tint[0], tint[1], tint[2]);
  }
  // boulders
  const R = 9, rs = TILE / R;
  for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
    const gx = tx * R + i, gz = tz * R + j, r0 = hashF(gx, gz, seed + 20);
    const x = x0 + (i + hashF(gx, gz, seed + 21)) * rs, z = z0 + (j + hashF(gx, gz, seed + 22)) * rs, h = gen.height(x, z);
    const w = gen.weights(h), cl = noise2(x / 120, z / 120, seed + 23);
    const den = 0.05 + gen.mount * 0.35 + smooth(0.25, 0.6, cl) * 0.35 + w[6] * 0.06 + gen.mesa * 0.12;
    if (r0 > den || h < gen.waterLevel(x, z) - 1.2) continue;
    if (blockedByPlace(x, z, 3) || (segs.length && nearRoad(segs, x, z, 5))) continue;
    const r1 = hashF(gx, gz, seed + 24); let sc = 0.5 + r1 * r1 * 2.2; if (r1 > 0.93) sc *= 1.9;
    const k = w[6] + w[7] * 0.5, dsn = sat(k), c = [lerp(0.29, 0.46, dsn), lerp(0.28, 0.27, dsn), lerp(0.265, 0.165, dsn)];
    out.push(ROCK0 + Math.floor(hashF(gx, gz, seed + 25) * 4), x - x0, h - sc * 0.22, z - z0, sc, hashF(gx, gz, seed + 26) * 6.283, c[0], c[1], c[2]);
  }
  const data = new Float32Array(out); return [{ data }, [data.buffer]];
}

const FLC = [[0.9, 0.88, 0.82], [0.85, 0.6, 0.06], [0.62, 0.05, 0.03], [0.75, 0.16, 0.35], [0.2, 0.13, 0.62], [0.36, 0.1, 0.5], [0.8, 0.28, 0.05]];
function scatter({ tx, tz }) {
  const x0 = tx * STILE, z0 = tz * STILE, C = 36, s = STILE / C, out = [], seed = gen.seed + 4000;
  const segs = gen.roadSegs(x0, z0, x0 + STILE, z0 + STILE);
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const gx = tx * C + i, gz = tz * C + j, r0 = hashF(gx, gz, seed);
    const x = x0 + (i + hashF(gx, gz, seed + 1)) * s, z = z0 + (j + hashF(gx, gz, seed + 2)) * s;
    // cheap patch noise first so most candidates never reach the height function
    const patch = noise2(x / 38, z / 38, seed + 7), patch2 = noise2(x / 23, z / 23, seed + 8);
    if (r0 > 0.62) continue;
    const h = gen.height(x, z), wl = gen.waterLevel(x, z), hw = h - wl; if (hw < -0.7) continue;
    const w = gen.weights(h), fo = gen.forest(x, z), r1 = hashF(gx, gz, seed + 3), r2 = hashF(gx, gz, seed + 4), r3 = hashF(gx, gz, seed + 5), p = r0 / 0.62;
    let type = -1, c = [1, 1, 1], sc = 0.7 + r2 * 0.6;
    if (hw < 0.5 && w[5] + w[6] < 0.5) { if (patch > 0.05 && p < 0.55 + w[8]) { type = SC.reed; c = hsl(0.18 + r1 * 0.05, 0.45, 0.33); sc = 0.8 + r2 * 0.7; } }
    else if (hw < 2.2 && wl === 0 && w[8] < 0.4) { if (p < 0.05) { type = SC.pebble; c = [0.3, 0.29, 0.27]; } }
    else if (w[6] > 0.5) { if (p < 0.05) { type = SC.shrub; c = hsl(0.11, 0.32, 0.42); } else if (p < 0.11) { type = SC.pebble; c = [0.42, 0.25, 0.15]; } }
    else if (w[5] > 0.5) { if (p < 0.035) { type = SC.pebble; c = [0.28, 0.28, 0.3]; } else if (p < 0.045) { type = SC.shrub; c = [0.12, 0.09, 0.06]; } }
    else {
      const open = w[0] + w[3] + w[1] * 0.45 + w[2] * 0.4 + w[4] * 0.25;
      if (patch > 0.18 && p < open * smooth(0.18, 0.5, patch) * 0.95) {
        const fk = hashI(Math.floor(x / 60 + patch2), Math.floor(z / 60 - patch2), seed + 9) % 7; const col = FLC[r1 < 0.78 ? fk : (fk + 1 + Math.floor(r3 * 3)) % 7];
        type = r1 < 0.78 ? (fk === 0 || fk === 1 ? SC.daisy : fk === 4 || fk === 5 ? SC.bell : SC.poppy) : SC.daisy; c = col;
      } else if (fo > 0.25 && p < 0.3) {
        if (r1 < 0.6) { type = SC.fern; c = hsl(0.25 + r3 * 0.04 - w[2] * 0.12, 0.45, 0.3); } else if (r1 < 0.9) { type = SC.bush; c = w[2] > 0.5 ? hsl(0.07 + r3 * 0.04, 0.6, 0.36) : hsl(0.24 + r3 * 0.04, 0.44, 0.34); sc *= 0.85; } else { type = SC.mushroom; c = r2 < 0.5 ? [0.6, 0.07, 0.04] : [0.5, 0.32, 0.16]; }
      } else if (p > 0.976) { type = SC.bush; sc *= 0.7 + r1 * 0.7; c = w[7] > 0.5 ? hsl(0.14, 0.4, 0.34) : w[3] > 0.5 ? hsl(0.94, 0.45, 0.62) : hsl(0.22 + r3 * 0.04, 0.46, 0.37); }
      else if (p > 0.945) { type = SC.pebble; c = [0.3, 0.29, 0.27]; }
    }
    if (type < 0 || blockedByPlace(x, z, -4) || (segs.length && nearRoad(segs, x, z, 2.4))) continue;
    const e = 1, hx = gen.height(x + e, z) - h, hz = gen.height(x, z + e) - h; if (Math.hypot(hx, hz) > 0.8) continue;
    out.push(type, x - x0, h - 0.03, z - z0, sc, r3 * 40, c[0], c[1], c[2]);
  }
  const data = new Float32Array(out); return [{ data }, [data.buffer]];
}

/** Hand-drawn looking map tile: shaded relief, contour lines, forests and roads on parchment tones. */
function mapTile({ tx, tz, size, res }) {
  const px = new Uint8ClampedArray(res * res * 4), st = size / res, x0 = tx * size, z0 = tz * size, W2 = res + 1;
  const hh = new Float32Array(W2 * W2), ww = new Float32Array(W2 * W2);
  const cols = new Float32Array(W2 * W2 * 3);
  for (let j = 0; j < W2; j++) for (let i = 0; i < W2; i++) {
    const x = x0 + (i - 1) * st, z = z0 + (j - 1) * st, k = i + j * W2, h = gen.height(x, z), wl = gen.waterLevel(x, z); hh[k] = h; ww[k] = h - wl;
    gen.surface(x, z, h, 0);
    const fo = gen.forest(x, z), sp = (hashF(tx * res + i, tz * res + j, 3) - 0.5) * 0.05;
    let r = lerp(0.80, Math.pow(gen.cr, 0.4545), 0.42), g = lerp(0.72, Math.pow(gen.cg, 0.4545), 0.42), b = lerp(0.55, Math.pow(gen.cb, 0.4545), 0.42);
    const mixc = (R, G, Bb, t) => { r = lerp(r, R, t); g = lerp(g, G, t); b = lerp(b, Bb, t); };
    mixc(0.87, 0.76, 0.56, gen.sand * 0.8); mixc(0.93, 0.93, 0.92, gen.snowW * 0.85);
    mixc(r * 0.66, g * 0.72, b * 0.66, smooth(0.15, 0.6, fo + (hashF(tx * res + i >> 1, tz * res + j >> 1, 4) - 0.5) * 0.35) * 0.8);
    cols[k * 3] = r + sp; cols[k * 3 + 1] = g + sp; cols[k * 3 + 2] = b + sp;
  }
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const k = (i + 1) + (j + 1) * W2, o = (i + j * res) * 4, h = hh[k], dx = (h - hh[k - 1]) / st, dz = (h - hh[k - W2]) / st; let r = cols[k * 3], g = cols[k * 3 + 1], b = cols[k * 3 + 2];
    if (ww[k] < 0) {
      const d = sat(-ww[k] / 26); r = lerp(0.47, 0.24, d); g = lerp(0.62, 0.40, d); b = lerp(0.64, 0.48, d);
      if (ww[k - 1] >= 0 || ww[k - W2] >= 0) { r *= 0.62; g *= 0.62; b *= 0.62; }
    } else {
      const sh = clamp(1 - (dx + dz) * 0.75, 0.42, 1.32); r *= sh; g *= sh; b *= sh * 0.98 + 0.02;
      const cs = 20; if (Math.floor(h / cs) !== Math.floor(hh[k - 1] / cs) || Math.floor(h / cs) !== Math.floor(hh[k - W2] / cs)) { r *= 0.84; g *= 0.82; b *= 0.78; }
      if (ww[k - 1] < 0 || ww[k - W2] < 0) { r *= 0.55; g *= 0.52; b *= 0.48; }
    }
    px[o] = r * 255; px[o + 1] = g * 255; px[o + 2] = b * 255; px[o + 3] = 255;
  }
  const roads = [];
  for (const r of gen.roadsNear(x0, z0, x0 + size, z0 + size)) { const l = []; r.pts.forEach((p, i) => { if (i % 3 === 0 || i === r.pts.length - 1) l.push(p[0], p[1], r.wet[i]); }); roads.push(l); }
  return [{ px, res, roads }, [px.buffer]];
}

function place({ f }) { const r = buildPlace(gen, f); return [r, r.transfer.splice(0)]; }
function bridges({ x0, z0, x1, z1 }) {
  const out = [], tr = [];
  for (const r of gen.roadsNear(x0, z0, x1, z1)) r.bridges.forEach((b, i) => { const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2; if (mx >= x0 && mx < x1 && mz >= z0 && mz < z1) { const g = buildBridge(gen, b); tr.push(...g.transfer.splice(0)); out.push({ id: 'b' + r.id + i, ...g }); } });
  return [{ list: out }, tr];
}

function body({ name }) { const d = buildBody(name); return [d, Object.values(d).map((a) => a.buffer)]; }
/** Karplus-Strong string: a burst of noise circling in a slightly lossy delay line. */
function string({ f, m, bright, sr }) {
  const n = sr * 2.8 | 0, d = new Float32Array(n), P = sr / f, L = Math.floor(P), fr = P - L, D = new Float32Array(L + 2); let lp = 0, pk = 0, w = 0, pr = 0; for (let i = 0; i < D.length; i++) { lp += ((Math.random() * 2 - 1) - lp) * bright; D[i] = lp; }
  const dec = Math.pow(0.001, 1 / (f * (2.6 - sat((m - 50) / 50) * 1.2))); for (let i = 0; i < n; i++) { const v = D[w] * (1 - fr) + D[(w + 1) % (L + 1)] * fr, y = (v * 0.55 + pr * 0.45) * dec; pr = v; D[w] = y; w = (w + 1) % (L + 1); d[i] = v; pk = Math.max(pk, Math.abs(v)); } for (let i = 0; i < n; i++) d[i] *= 0.9 / pk * Math.min(1, (n - i) / 3000); return [{ d }, [d.buffer]];
}
const JOBS = { string, body, chunk, veg, scatter, mapTile, place, bridges };
self.onmessage = (e) => {
  const { id, type, args } = e.data;
  if (type === 'init') { gen = new WorldGen(args.seed); self.postMessage({ id, res: {} }); return; }
  try { const [res, tr] = JOBS[type](args); self.postMessage({ id, res }, tr); }
  catch (err) { self.postMessage({ id, err: String(err && err.stack || err) }); }
};
