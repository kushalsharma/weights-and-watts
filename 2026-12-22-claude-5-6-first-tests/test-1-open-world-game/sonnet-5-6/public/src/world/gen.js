// The deterministic world function. Given a seed it answers "what is at (x, z)?" for any
// point in an endless plane: height, climate, biome, ground colour and points of interest.
// Imported by both the main thread and the generation workers, so it must stay three.js-free.
import { makeNoise } from '../core/noise.js';
import { clamp, lerp, smoothstep, saturate, hashInt, rngAt, pick, linHex, mix3, TAU } from '../core/math.js';

export const SEA = 0;
export const POI_CELL = 224;

export const SPECIES = ['oak', 'pine', 'birch', 'maple', 'blossom', 'willow', 'dead', 'flattop', 'snowpine'];

const biome = (name, t, m, c, veg) => ({
  name, t, m,
  ground: linHex(c[0]), ground2: linHex(c[1]), dry: linHex(c[2]), rock: linHex(c[3]), sand: linHex(c[4]), grass: linHex(c[5]),
  ...veg,
});

export const BIOMES = [
  biome('Meadow', 0.0, -0.08, [0x6f9a3a, 0x86ab42, 0xa9a84a, 0x8b857a, 0xd9c794, 0x87b23e],
    { trees: 0.07, mix: { oak: 0.55, birch: 0.45 }, grassD: 1.0, bush: 0.035, rockD: 0.012, flowers: [0xffd84a, 0xffffff, 0xb98cff, 0xff7f66] }),
  biome('Oakwood', 0.02, 0.22, [0x4f7a2e, 0x5f8c34, 0x6f8636, 0x7b776c, 0xc7b485, 0x679a35],
    { trees: 0.62, mix: { oak: 0.76, birch: 0.19, maple: 0.05 }, grassD: 0.8, bush: 0.09, rockD: 0.012, flowers: [0xffffff, 0x8fd0ff] }),
  biome('Pinewood', -0.27, 0.08, [0x4d6a3e, 0x40603c, 0x6b7048, 0x73767a, 0xb4a98a, 0x5d7e45],
    { trees: 0.66, mix: { pine: 0.93, birch: 0.07 }, grassD: 0.45, bush: 0.04, rockD: 0.025, flowers: [0x9fb8ff] }),
  biome('Snowfield', -0.47, -0.03, [0xdfe8f2, 0xcfdcea, 0xc2c8c4, 0x676d7c, 0xb9b8b0, 0x9aa89a],
    { trees: 0.2, mix: { snowpine: 1 }, grassD: 0.06, bush: 0.005, rockD: 0.03, flowers: [] }),
  biome('Emberwood', 0.25, 0.04, [0x9b8134, 0xb08e3a, 0xbd8a3c, 0x857a70, 0xcfb783, 0xb89a3e],
    { trees: 0.5, mix: { maple: 0.72, birch: 0.2, oak: 0.08 }, grassD: 0.75, bush: 0.06, rockD: 0.012, flowers: [0xff9a3c, 0xffd84a] }),
  biome('Blossom Vale', 0.13, 0.41, [0x80ac4e, 0x93ba58, 0xa9bc62, 0x8f857f, 0xe2cfa6, 0x97c255],
    { trees: 0.34, mix: { blossom: 0.82, oak: 0.18 }, grassD: 1.0, bush: 0.04, rockD: 0.008, flowers: [0xffb7d5, 0xffffff, 0xff8fbe] }),
  biome('Redlands', 0.34, -0.28, [0xc28c52, 0xd19f62, 0xb8774a, 0xa4533a, 0xdfb575, 0xc4a356],
    { trees: 0.05, mix: { flattop: 0.75, dead: 0.25 }, grassD: 0.22, bush: 0.03, rockD: 0.04, flowers: [0xff6a4a] }),
  biome('Mire', -0.1, 0.46, [0x56683a, 0x475a36, 0x6b6e3e, 0x6d6c5e, 0x7d704f, 0x6f8a41],
    { trees: 0.24, mix: { willow: 0.78, dead: 0.22 }, grassD: 0.62, bush: 0.07, rockD: 0.008, flowers: [0xd9f0a0] }),
];
export const B_SNOW = 3;
export const B_RED = 6;
export const B_MIRE = 7;

const SNOW = linHex(0xeef3fa);
const BED = linHex(0x8d8a63);
const DEEPBED = linHex(0x35473f);
const DIRT = linHex(0xa8875a);
const COBBLE = linHex(0x9b968a);
const MOSSROCK = linHex(0x6d7a4c);

export const POI_RADIUS = { village: 40, ruin: 17, sunken: 14, beacon: 10, stones: 14, camp: 9, trial: 6, statue: 8 };

const PRE = ['Hollow', 'Bramble', 'Ember', 'Willow', 'Ash', 'Thistle', 'Amber', 'Moss', 'Raven', 'Fern', 'Gale', 'Lark', 'Pale', 'Copper', 'Silver', 'Wren', 'Juniper', 'Harrow', 'Quill', 'Sorrel', 'Linden', 'Cobble', 'Otter', 'Briar'];
const VSUF = ['mere', 'wick', 'ford', 'holm', 'stead', 'brook', 'dale', 'hearth', 'combe', 'fold', 'rest', 'haven'];
const ADJ = ['Fallen', 'Silent', 'Broken', 'Forgotten', 'Weeping', 'Hollow', 'Sleeping', 'Ashen', 'Mossbound', 'Lonely', 'Crooked', 'Patient'];
const NOUN = ['Choir', 'Keep', 'Cloister', 'Gate', 'Hall', 'Archive', 'Orchard', 'Watch', 'Court', 'Stair', 'Chapel', 'Granary'];
const STARW = ['Vesper', 'Meridian', 'Solace', 'Cinder', 'Halcyon', 'Vigil', 'Dawnward', 'Umber', 'Tern', 'Zenith', 'Orison', 'Corona', 'Nadir', 'Ember', 'Sable', 'Aster'];

function poiName(type, rng) {
  switch (type) {
    case 'village': return pick(rng, PRE) + pick(rng, VSUF);
    case 'ruin': return `The ${pick(rng, ADJ)} ${pick(rng, NOUN)}`;
    case 'sunken': return `The Drowned ${pick(rng, NOUN)}`;
    case 'beacon': return `${pick(rng, STARW)} Beacon`;
    case 'stones': return `Singing Stones of ${pick(rng, PRE)}${pick(rng, VSUF)}`;
    case 'camp': return `${pick(rng, PRE)} Camp`;
    case 'trial': return `${pick(rng, PRE)} Windrun`;
    default: return `The Lamplighter of ${pick(rng, PRE)}${pick(rng, VSUF)}`;
  }
}

export function createWorld(seed) {
  seed = seed >>> 0;
  const n = makeNoise(seed ^ 0x9e3779b9);

  // ---------- climate ----------
  const tempAt = (x, z) => n.fbm(x / 2300 + 31.4, z / 2300 - 12.2, 3);
  const moistAt = (x, z) => n.fbm(x / 1900 - 47.7, z / 1900 + 88.1, 3);

  const weightBuf = new Float64Array(BIOMES.length);
  function biomeWeights(x, z, h, out = weightBuf) {
    const t = tempAt(x, z) - Math.max(0, h - 55) * 0.0045;
    const m = moistAt(x, z);
    let sum = 0;
    for (let i = 0; i < BIOMES.length; i++) {
      const b = BIOMES[i];
      const d2 = (t - b.t) * (t - b.t) + (m - b.m) * (m - b.m);
      let w = Math.exp(-d2 / 0.0105);
      if (i === B_MIRE) w *= smoothstep(9, 3, h);
      out[i] = w;
      sum += w;
    }
    if (sum < 1e-12) {
      // far outside every climate centre: take the nearest one
      let best = 0, bd = Infinity;
      for (let i = 0; i < BIOMES.length; i++) {
        if (i === B_MIRE) continue;
        const d = (t - BIOMES[i].t) ** 2 + (m - BIOMES[i].m) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      out.fill(0);
      out[best] = 1;
      return out;
    }
    for (let i = 0; i < out.length; i++) out[i] /= sum;
    return out;
  }
  function dominant(w) {
    let best = 0;
    for (let i = 1; i < w.length; i++) if (w[i] > w[best]) best = i;
    return best;
  }
  const biomeAt = (x, z, h = height(x, z)) => dominant(biomeWeights(x, z, h));

  // ---------- height ----------
  function rawHeight(x, z) {
    const wx = x + n.fbm(x / 700, z / 700, 3) * 130;
    const wz = z + n.fbm(x / 700 + 40, z / 700 + 40, 3) * 130;
    const c = n.fbm(wx / 2700, wz / 2700, 4);
    const land = smoothstep(-0.36, -0.13, c);
    const base = lerp(-17, 6 + Math.max(0, c + 0.1) * 24, land);
    const hillAmp = 0.35 + 0.65 * smoothstep(-0.25, 0.45, n.n2(x / 1300, z / 1300));
    const hills = n.fbm(wx / 300, wz / 300, 4) * 17 * hillAmp;
    const mask = smoothstep(0.08, 0.5, n.fbm(wx / 1500 + 9, wz / 1500 - 4, 3)) * land;
    let h = base + hills * land;
    if (mask > 0.001) h += mask * Math.pow(n.ridged(wx / 640, wz / 640, 5), 1.7) * 230;

    const t = tempAt(x, z);
    const m = moistAt(x, z);
    const redness = smoothstep(0.2, 0.33, t) * smoothstep(-0.12, -0.24, m);
    const terrace = Math.max(smoothstep(0.08, 0.36, n.fbm(wx / 800 - 20, wz / 800 + 33, 2)), redness) * land;
    if (terrace > 0.001) {
      const step = lerp(12, 17, redness);
      const q = h / step;
      const f = Math.floor(q);
      h = lerp(h, (f + smoothstep(0.64, 0.9, q - f)) * step, terrace * 0.93);
    }

    const mire = smoothstep(0.27, 0.4, m) * smoothstep(0.1, -0.08, t) * land * (1 - mask);
    if (mire > 0.001) h = lerp(h, 0.55 + n.n2(x / 21, z / 21) * 1.5, mire * 0.85);

    const lake = smoothstep(0.34, 0.66, n.fbm(wx / 390 + 70, wz / 390 - 70, 3));
    h -= lake * (1 - mask) * land * 17;

    const rv = Math.abs(n.fbm(wx / 1150 - 5, wz / 1150 + 5, 3));
    if (rv < 0.17) {
      const allow = land * (1 - smoothstep(0.2, 0.65, mask));
      const valley = 1 - smoothstep(0.015, 0.17, rv);
      const channel = 1 - smoothstep(0.012, 0.048, rv);
      h = lerp(h, Math.min(h, 3.2 + hills * 0.15), valley * valley * 0.88 * allow);
      h = lerp(h, Math.min(h, -3.8), channel * allow);
    }

    h += n.fbm(x / 46, z / 46, 3) * 1.35 + n.n2(x / 11, z / 11) * 0.16;
    return h;
  }

  // ---------- points of interest ----------
  const poiCache = new Map();
  const mod = (a, b) => ((a % b) + b) % b;

  function plannedType(i, j) {
    const vb = 5;
    const vi = Math.floor(i / vb), vj = Math.floor(j / vb);
    const vh = hashInt(seed, vi, vj, 11);
    if (mod(i, vb) === 1 + (vh % 3) && mod(j, vb) === 1 + ((vh >>> 8) % 3)) return 'village';
    const bb = 3;
    const bi = Math.floor(i / bb), bj = Math.floor(j / bb);
    const bh = hashInt(seed, bi, bj, 23);
    if (mod(i, bb) === bh % 3 && mod(j, bb) === (bh >>> 8) % 3) return 'beacon';
    const r = hashInt(seed, i, j, 37) / 4294967296;
    if (r < 0.24) return 'ruin';
    if (r < 0.37) return 'stones';
    if (r < 0.48) return 'camp';
    if (r < 0.57) return 'trial';
    if (r < 0.64) return 'statue';
    return null;
  }

  function placePoi(i, j) {
    let type = plannedType(i, j);
    if (!type) return null;
    const rng = rngAt(seed, i, j, 101);
    let best = null, bestScore = -Infinity;
    const tries = type === 'beacon' ? 24 : 16;
    for (let k = 0; k < tries; k++) {
      const x = i * POI_CELL + 46 + rng() * (POI_CELL - 92);
      const z = j * POI_CELL + 46 + rng() * (POI_CELL - 92);
      const h = rawHeight(x, z);
      const R = POI_RADIUS[type];
      let lo = h, hi = h, sum = h;
      for (let a = 0; a < 8; a++) {
        const s = rawHeight(x + Math.cos((a / 8) * TAU) * R, z + Math.sin((a / 8) * TAU) * R);
        lo = Math.min(lo, s); hi = Math.max(hi, s); sum += s;
      }
      const avg = sum / 9;
      const rough = hi - lo;
      let score = -Infinity;
      let kind = type;
      if (type === 'village') {
        if (lo > 1.0 && h < 70 && rough < 17) score = -rough;
      } else if (type === 'beacon') {
        if (lo > -0.5 && h > 2) score = h - rough * 0.35;
      } else if (type === 'ruin') {
        if (h < -3.5 && h > -13 && hi < -0.5) { score = 5; kind = 'sunken'; }
        else if (lo > 0.8 && rough < 14) score = -rough * 0.5 + rng() * 3;
      } else if (type === 'trial') {
        if (lo > 1 && rough < 9) score = h;
      } else if (lo > 1 && rough < 9) {
        score = -rough;
      }
      if (score > bestScore) {
        bestScore = score;
        best = { type: kind, x, z, avg, h };
      }
    }
    if (!best) return null;
    type = best.type;
    const nameRng = rngAt(seed, i, j, 207);
    const poi = {
      id: `${i},${j}`, i, j, type,
      x: best.x, z: best.z,
      y: type === 'sunken' ? best.h : Math.max(type === 'beacon' ? best.h : best.avg, 2.2),
      r: POI_RADIUS[type],
      seed: hashInt(seed, i, j, 303),
      name: poiName(type, nameRng),
      rot: nameRng() * TAU,
    };
    if (type === 'village') layoutVillage(poi);
    return poi;
  }

  // Houses and paths live here because the terrain colour needs to know where the paths run.
  function layoutVillage(poi) {
    const rng = rngAt(poi.seed, 5);
    const count = 6 + Math.floor(rng() * 3);
    const slots = [];
    const a0 = rng() * TAU;
    const gates = count + 1;
    for (let k = 0; k < count; k++) {
      const a = a0 + (k / gates) * TAU + (rng() - 0.5) * 0.22;
      const d = 21 + rng() * 8;
      slots.push({
        x: poi.x + Math.cos(a) * d, z: poi.z + Math.sin(a) * d, a, d,
        w: 5.2 + rng() * 2.2, dp: 4.6 + rng() * 1.4,
        tall: rng() < 0.25, roof: Math.floor(rng() * 3), tone: Math.floor(rng() * 4),
      });
    }
    poi.slots = slots;
    poi.gate = a0 + (count / gates) * TAU;
  }

  function poiCell(i, j) {
    const key = i + ',' + j;
    let p = poiCache.get(key);
    if (p === undefined) {
      p = placePoi(i, j);
      poiCache.set(key, p);
    }
    return p;
  }

  const nearCache = new Map();
  function poisNearCell(x, z) {
    const i = Math.floor(x / POI_CELL), j = Math.floor(z / POI_CELL);
    const key = i + ',' + j;
    let list = nearCache.get(key);
    if (!list) {
      list = [];
      for (let a = -1; a <= 1; a++) {
        for (let b = -1; b <= 1; b++) {
          const p = poiCell(i + a, j + b);
          if (p) list.push(p);
        }
      }
      nearCache.set(key, list);
      if (nearCache.size > 4000) nearCache.clear();
    }
    return list;
  }

  function poisAround(x, z, radius) {
    const out = [];
    const i0 = Math.floor((x - radius) / POI_CELL), i1 = Math.floor((x + radius) / POI_CELL);
    const j0 = Math.floor((z - radius) / POI_CELL), j1 = Math.floor((z + radius) / POI_CELL);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const p = poiCell(i, j);
        if (p && (p.x - x) ** 2 + (p.z - z) ** 2 <= radius * radius) out.push(p);
      }
    }
    return out;
  }

  function height(x, z) {
    let h = rawHeight(x, z);
    const list = poisNearCell(x, z);
    for (let k = 0; k < list.length; k++) {
      const p = list[k];
      if (p.type === 'sunken') continue;
      const dx = x - p.x, dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      const outer = p.r * 1.45;
      if (d2 >= outer * outer) continue;
      h = lerp(h, p.y, 1 - smoothstep(p.r * 0.85, outer, Math.sqrt(d2)));
    }
    return h;
  }

  // Height on the same 1 m triangle grid as the finest terrain mesh, so feet touch the ground.
  const gridCache = new Map();
  function gridH(ix, iz) {
    const key = ix * 1048576 + iz;
    let v = gridCache.get(key);
    if (v === undefined) {
      v = height(ix, iz);
      if (gridCache.size > 60000) gridCache.clear();
      gridCache.set(key, v);
    }
    return v;
  }
  function groundHeight(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    if (fx + fz < 1) {
      const h00 = gridH(ix, iz);
      return h00 + (gridH(ix + 1, iz) - h00) * fx + (gridH(ix, iz + 1) - h00) * fz;
    }
    const h11 = gridH(ix + 1, iz + 1);
    return h11 + (gridH(ix, iz + 1) - h11) * (1 - fx) + (gridH(ix + 1, iz) - h11) * (1 - fz);
  }
  function normalAt(x, z, e = 0.7) {
    const dx = groundHeight(x + e, z) - groundHeight(x - e, z);
    const dz = groundHeight(x, z + e) - groundHeight(x, z - e);
    const len = Math.hypot(dx, 2 * e, dz);
    return { x: -dx / len, y: (2 * e) / len, z: -dz / len };
  }

  // ---------- ground colour ----------
  const col = [0, 0, 0], tmpA = [0, 0, 0], tmpB = [0, 0, 0];
  const colWeights = new Float64Array(BIOMES.length);

  // Fills `col` (linear RGB) and returns { grass, snow, weights } describing the surface.
  function surface(x, z, h, ny) {
    const w = biomeWeights(x, z, h, colWeights);
    const patch = saturate(n.fbm(x / 34, z / 34, 3) * 1.4 + 0.5);
    const dryness = smoothstep(0.05, 0.55, n.fbm(x / 160 + 3, z / 160 - 8, 3));
    col[0] = col[1] = col[2] = 0;
    const rock = [0, 0, 0], sand = [0, 0, 0], grass = [0, 0, 0];
    let grassD = 0;
    for (let i = 0; i < BIOMES.length; i++) {
      const wi = w[i];
      if (wi < 0.004) continue;
      const b = BIOMES[i];
      for (let c = 0; c < 3; c++) {
        const g = lerp(b.ground[c], b.ground2[c], patch);
        col[c] += wi * lerp(g, b.dry[c], dryness * 0.7);
        rock[c] += wi * b.rock[c];
        sand[c] += wi * b.sand[c];
        grass[c] += wi * lerp(b.grass[c], b.dry[c], dryness * 0.6);
      }
      grassD += wi * b.grassD;
    }
    const fine = n.n2(x / 7.3, z / 7.3);
    const shore = smoothstep(1.9, 0.5, h + fine * 0.45);
    mix3(col, sand, shore);
    grassD *= 1 - smoothstep(1.7, 1.0, h);
    if (h < -0.2) {
      mix3(col, BED, smoothstep(-0.2, -2.5, h) * 0.75);
      mix3(col, DEEPBED, smoothstep(-3, -14, h));
    }
    const steep = smoothstep(0.84, 0.66, ny + fine * 0.04);
    if (steep > 0) {
      const band = Math.sin(h * 0.85 + n.n2(x / 55, z / 55) * 3) * 0.5 + Math.sin(h * 2.3) * 0.2;
      const shade = 1 + band * (0.12 + w[B_RED] * 0.22);
      tmpA[0] = rock[0] * shade; tmpA[1] = rock[1] * shade; tmpA[2] = rock[2] * shade;
      mix3(col, tmpA, steep);
      grassD *= 1 - steep;
    } else if (ny < 0.93) {
      mix3(col, MOSSROCK, smoothstep(0.93, 0.84, ny) * 0.35);
    }
    const snowLine = h + n.n2(x / 60, z / 60) * 13 + n.n2(x / 9, z / 9) * 3;
    const snow = saturate(Math.max(smoothstep(0.35, 0.75, w[B_SNOW]), smoothstep(98, 122, snowLine))) * smoothstep(0.6, 0.8, ny) * smoothstep(0.3, 1.5, h);
    if (snow > 0) {
      tmpB[0] = SNOW[0]; tmpB[1] = SNOW[1]; tmpB[2] = SNOW[2] * (1 + patch * 0.04);
      mix3(col, tmpB, snow);
      grassD *= 1 - snow;
    }

    // worn paths and the cobbled square of villages
    const pois = poisNearCell(x, z);
    for (let k = 0; k < pois.length; k++) {
      const p = pois[k];
      const dx = x - p.x, dz = z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > p.r * 1.2) continue;
      if (p.type === 'village') {
        let path = smoothstep(9.5 + fine * 1.5, 7.5 + fine * 1.5, d);
        mix3(col, COBBLE, path * (0.75 + patch * 0.25));
        grassD *= 1 - path;
        path = 0;
        for (let s = 0; s <= p.slots.length; s++) {
          const ax = s < p.slots.length ? p.slots[s].x - p.x : Math.cos(p.gate) * 52;
          const az = s < p.slots.length ? p.slots[s].z - p.z : Math.sin(p.gate) * 52;
          const t = saturate((dx * ax + dz * az) / (ax * ax + az * az));
          const dist = Math.hypot(dx - ax * t, dz - az * t);
          path = Math.max(path, smoothstep(2.0 - t * 0.8 + fine * 0.6, 0.9 - t * 0.4, dist));
        }
        mix3(col, DIRT, path * 0.85);
        grassD *= 1 - path;
      } else if (p.type === 'stones' || p.type === 'camp' || p.type === 'ruin') {
        const worn = smoothstep(p.r * (0.55 + fine * 0.2), p.r * 0.2, d);
        mix3(col, DIRT, worn * (p.type === 'camp' ? 0.8 : 0.45));
        grassD *= 1 - worn * 0.7;
      }
    }
    return { color: col, grass, grassD, snow, weights: w };
  }

  // A fine "how wooded is it" factor that carves groves and clearings.
  const grove = (x, z) => smoothstep(-0.28, 0.22, n.fbm(x / 95 + 11, z / 95 - 6, 2));
  const flowerField = (x, z) => smoothstep(0.18, 0.5, n.fbm(x / 41 - 3, z / 41 + 19, 2));

  return {
    seed, noise: n,
    rawHeight, height, groundHeight, normalAt,
    tempAt, moistAt, biomeWeights, biomeAt, dominant,
    surface, grove, flowerField,
    poiCell, poisAround, poisNearCell,
  };
}
