// Generation worker: terrain tiles, vegetation, grass and map tiles.
import { createWorld, BIOMES, B_MIRE, B_RED } from './gen.js';
import { clamp, saturate, smoothstep, hashInt, linHex } from '../core/math.js';

let world = null;
const TREE_GRID = 6.5;

const h01 = (a, b, salt) => hashInt(world.seed, a, b, salt) / 4294967296;

function chooseBiome(w, r) {
  let acc = 0;
  for (let i = 0; i < w.length; i++) {
    acc += w[i];
    if (r <= acc) return i;
  }
  return 0;
}

function treeChance(x, z, h) {
  const w = world.biomeWeights(x, z, h);
  let t = 0;
  for (let i = 0; i < w.length; i++) t += w[i] * BIOMES[i].trees;
  return t * (0.12 + 0.88 * world.grove(x, z));
}

// ---------------------------------------------------------------- terrain
function terrain({ x0, z0, size, res }) {
  const step = size / res;
  const N = res + 1;
  const B = res + 3;
  const H = new Float32Array(B * B);
  for (let j = 0; j < B; j++) {
    for (let i = 0; i < B; i++) H[j * B + i] = world.height(x0 + (i - 1) * step, z0 + (j - 1) * step);
  }
  const total = N * N + 4 * N;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  let minY = Infinity, maxY = -Infinity;
  const farTint = smoothstep(7, 16, step);
  const canopy = [0, 0, 0];

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const b = (j + 1) * B + (i + 1);
      const h = H[b];
      const x = x0 + i * step, z = z0 + j * step;
      let nx = H[b - 1] - H[b + 1];
      let ny = 2 * step;
      let nz = H[b - B] - H[b + B];
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      positions[k * 3] = i * step;
      positions[k * 3 + 1] = h;
      positions[k * 3 + 2] = j * step;
      normals[k * 3] = nx; normals[k * 3 + 1] = ny; normals[k * 3 + 2] = nz;
      const s = world.surface(x, z, h, ny);
      let r = s.color[0], g = s.color[1], bl = s.color[2];
      if (h > 0.8) {
        let trees = 0;
        canopy[0] = canopy[1] = canopy[2] = 0;
        for (let q = 0; q < BIOMES.length; q++) {
          const w = s.weights[q];
          if (w < 0.004) continue;
          trees += w * BIOMES[q].trees;
          for (let c = 0; c < 3; c++) canopy[c] += w * BIOMES[q].grass[c];
        }
        const wooded = trees * (0.12 + 0.88 * world.grove(x, z)) * smoothstep(0.7, 0.85, ny);
        // shade the forest floor nearby; paint a canopy where trees are too far to draw
        const shade = 1 - wooded * 0.22 * (1 - farTint);
        r *= shade; g *= shade; bl *= shade;
        const t = saturate(wooded * 1.5) * farTint * 0.85;
        const snowy = s.snow;
        r += (canopy[0] * 0.42 + snowy * 0.1 - r) * t;
        g += (canopy[1] * 0.44 + snowy * 0.14 - g) * t;
        bl += (canopy[2] * 0.5 + snowy * 0.16 - bl) * t;
      }
      colors[k * 3] = r; colors[k * 3 + 1] = g; colors[k * 3 + 2] = bl;
      if (h < minY) minY = h;
      if (h > maxY) maxY = h;
    }
  }

  // skirts hide the seams between neighbouring levels of detail
  const drop = step * 1.6 + 1.5;
  const edges = [
    (i) => i, (i) => (N - 1) * N + i, (i) => i * N, (i) => i * N + N - 1,
  ];
  let v = N * N;
  for (const edge of edges) {
    for (let i = 0; i < N; i++, v++) {
      const k = edge(i);
      positions.set(positions.subarray(k * 3, k * 3 + 3), v * 3);
      positions[v * 3 + 1] -= drop;
      normals.set(normals.subarray(k * 3, k * 3 + 3), v * 3);
      colors.set(colors.subarray(k * 3, k * 3 + 3), v * 3);
    }
  }

  // water surface wherever the ground dips to sea level
  let water = null;
  if (minY < 0.35) {
    const wr = res / 2;
    const M = wr + 1;
    const wpos = new Float32Array(M * M * 3);
    const depth = new Float32Array(M * M);
    for (let j = 0; j < M; j++) {
      for (let i = 0; i < M; i++) {
        const k = j * M + i;
        wpos[k * 3] = i * step * 2;
        wpos[k * 3 + 2] = j * step * 2;
        depth[k] = -H[(j * 2 + 1) * B + (i * 2 + 1)];
      }
    }
    const idx = [];
    for (let j = 0; j < wr; j++) {
      for (let i = 0; i < wr; i++) {
        let wet = false;
        for (let y = 0; y <= 2 && !wet; y++) {
          for (let x = 0; x <= 2; x++) {
            if (H[(j * 2 + y + 1) * B + (i * 2 + x + 1)] < 0.35) { wet = true; break; }
          }
        }
        if (!wet) continue;
        const a = j * M + i, b = a + 1, c = a + M, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    if (idx.length) water = { positions: wpos, depth, index: new Uint16Array(idx) };
  }
  const transfer = [positions.buffer, normals.buffer, colors.buffer];
  if (water) transfer.push(water.positions.buffer, water.depth.buffer, water.index.buffer);
  return [{ positions, normals, colors, minY: minY - drop, maxY, water }, transfer];
}

// ---------------------------------------------------------------- vegetation
const TINTS = {
  oak: [0xffffff, 0xe8f5d0, 0xd2e8c0, 0xfff2c8],
  pine: [0xffffff, 0xd8ecd8, 0xe8f0d0],
  birch: [0xffffff, 0xf2f8c8, 0xfff0b0],
  maple: [0xe8641e, 0xc9361c, 0xf09a22, 0xf3bd2a, 0xb8451c],
  blossom: [0xffb3cf, 0xffd2e2, 0xf78fb6, 0xfff0f4, 0xe9a6e8],
  willow: [0xffffff, 0xdce8b8],
  dead: [0xffffff],
  flattop: [0xffffff, 0xf0e8b0, 0xd8d890],
  snowpine: [0xffffff, 0xe4f0ff],
};
const TINT_LIN = Object.fromEntries(Object.entries(TINTS).map(([k, v]) => [k, v.map(linHex)]));

function slopeY(x, z, e = 1.4) {
  const dx = world.height(x + e, z) - world.height(x - e, z);
  const dz = world.height(x, z + e) - world.height(x, z - e);
  return (2 * e) / Math.hypot(dx, 2 * e, dz);
}

// distance to the nearest point of interest, as a fraction of its radius
function clearance(x, z) {
  let best = Infinity, type = null;
  for (const p of world.poisNearCell(x, z)) {
    const d = Math.hypot(x - p.x, z - p.z) / p.r;
    if (d < best) { best = d; type = p.type; }
  }
  return { k: best, type };
}

function eachGridPoint(x0, z0, size, grid, fn) {
  const i0 = Math.ceil(x0 / grid), i1 = Math.ceil((x0 + size) / grid);
  const j0 = Math.ceil(z0 / grid), j1 = Math.ceil((z0 + size) / grid);
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) fn(i, j);
}

function veg({ x0, z0, size, far }) {
  const lists = {};
  const colliders = [];
  const push = (name, x, y, z, rot, scale, tint) => {
    (lists[name] || (lists[name] = [])).push(x - x0, y, z - z0, rot, scale, tint[0], tint[1], tint[2]);
  };

  eachGridPoint(x0, z0, size, TREE_GRID, (i, j) => {
    const x = (i + 0.5 + (h01(i, j, 1) - 0.5) * 0.85) * TREE_GRID;
    const z = (j + 0.5 + (h01(i, j, 2) - 0.5) * 0.85) * TREE_GRID;
    const roll = h01(i, j, 3);
    if (roll > 0.72) return;
    const h = world.height(x, z);
    if (h < 0.35 || h > 128) return;
    if (roll > treeChance(x, z, h)) return;
    const w = world.biomeWeights(x, z, h);
    const bi = chooseBiome(w, h01(i, j, 4));
    const b = BIOMES[bi];
    if (h < 1.2 && bi !== B_MIRE) return;
    if (slopeY(x, z) < 0.8) return;
    const c = clearance(x, z);
    if (c.k < 1.18) return;
    if (c.type === 'village' && c.k < 1.5 && h01(i, j, 9) > 0.35) return;
    let r = h01(i, j, 5), name = 'oak';
    for (const [k, p] of Object.entries(b.mix)) {
      name = k;
      r -= p;
      if (r <= 0) break;
    }
    const scale = 0.78 + Math.pow(h01(i, j, 6), 1.6) * 0.75;
    const tints = TINT_LIN[name];
    const tint = tints[Math.floor(h01(i, j, 7) * tints.length)];
    push(name, x, h - 0.12, z, h01(i, j, 8) * Math.PI * 2, scale, tint);
    if (!far) colliders.push(x, z, (name === 'willow' ? 0.5 : 0.32) * scale, h - 1, h + 3.4 * scale, 0);
  });

  if (!far) {
    eachGridPoint(x0, z0, size, 4.6, (i, j) => {
      const x = (i + h01(i, j, 11)) * 4.6, z = (j + h01(i, j, 12)) * 4.6;
      const roll = h01(i, j, 13);
      if (roll > 0.12) return;
      const h = world.height(x, z);
      if (h < 1.3 || h > 110) return;
      const w = world.biomeWeights(x, z, h);
      const bi = chooseBiome(w, h01(i, j, 14));
      if (roll > BIOMES[bi].bush * (0.3 + world.grove(x, z))) return;
      if (slopeY(x, z) < 0.82 || clearance(x, z).k < 1.1) return;
      const g = BIOMES[bi].grass;
      push('bush', x, h - 0.1, z, h01(i, j, 15) * 6.28, 0.6 + h01(i, j, 16) * 0.8,
        [g[0] * 1.15, g[1] * 1.1, g[2] * 1.1]);
    });

    eachGridPoint(x0, z0, size, 8.5, (i, j) => {
      const x = (i + h01(i, j, 21)) * 8.5, z = (j + h01(i, j, 22)) * 8.5;
      const roll = h01(i, j, 23);
      if (roll > 0.2) return;
      const h = world.height(x, z);
      if (h < -6) return;
      const w = world.biomeWeights(x, z, h);
      const bi = chooseBiome(w, h01(i, j, 24));
      const ny = slopeY(x, z);
      if (roll > BIOMES[bi].rockD + (ny < 0.86 ? 0.07 : 0)) return;
      if (clearance(x, z).k < 1.15) return;
      const big = h01(i, j, 25) < (bi === B_RED ? 0.28 : 0.13);
      const scale = big ? 1.8 + h01(i, j, 26) * 2.2 : 0.35 + h01(i, j, 26) * 0.75;
      const rc = BIOMES[bi].rock;
      const name = 'rock' + Math.floor(h01(i, j, 27) * 3);
      push(name, x, h - scale * 0.18, z, h01(i, j, 28) * 6.28, scale, [rc[0] * 1.05, rc[1] * 1.05, rc[2] * 1.05]);
      if (scale > 0.9) colliders.push(x, z, scale * 0.82, h - 2, h - scale * 0.18 + scale * 0.72, 1);
    });

    // reeds in the shallows
    eachGridPoint(x0, z0, size, 2.3, (i, j) => {
      const x = (i + h01(i, j, 31)) * 2.3, z = (j + h01(i, j, 32)) * 2.3;
      const h = world.height(x, z);
      if (h < -0.7 || h > 0.55) return;
      if (world.noise.n2(x / 17, z / 17) < 0.35) return;
      if (h01(i, j, 33) > 0.6) return;
      push('reed', x, h - 0.05, z, h01(i, j, 34) * 6.28, 0.7 + h01(i, j, 35) * 0.6, [1, 1, 1]);
    });
  }

  const out = {};
  const transfer = [];
  for (const k in lists) {
    out[k] = new Float32Array(lists[k]);
    transfer.push(out[k].buffer);
  }
  return [{ lists: out, colliders }, transfer];
}

// ---------------------------------------------------------------- grass
function grass({ x0, z0, size, spacing }) {
  // ground height on the 1 m grid the terrain mesh uses, colour on a coarser one
  const HN = size + 2;
  const H = new Float32Array(HN * HN);
  for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) H[j * HN + i] = world.height(x0 + i, z0 + j);
  const heightAt = (lx, lz) => {
    const ix = Math.floor(lx), iz = Math.floor(lz);
    const fx = lx - ix, fz = lz - iz;
    const k = iz * HN + ix;
    if (fx + fz < 1) return H[k] + (H[k + 1] - H[k]) * fx + (H[k + HN] - H[k]) * fz;
    return H[k + HN + 1] + (H[k + HN] - H[k + HN + 1]) * (1 - fx) + (H[k + 1] - H[k + HN + 1]) * (1 - fz);
  };
  const CS = 2;
  const CN = size / CS + 1;
  const cc = new Float32Array(CN * CN * 5);
  for (let j = 0; j < CN; j++) {
    for (let i = 0; i < CN; i++) {
      const x = x0 + i * CS, z = z0 + j * CS;
      const h = world.height(x, z);
      const s = world.surface(x, z, h, slopeY(x, z, 1));
      const k = (j * CN + i) * 5;
      cc[k] = s.color[0]; cc[k + 1] = s.color[1]; cc[k + 2] = s.color[2];
      cc[k + 3] = s.grassD; cc[k + 4] = s.snow;
    }
  }
  const sample = new Float32Array(5);
  const sampleAt = (lx, lz) => {
    const i = Math.min(CN - 2, Math.floor(lx / CS)), j = Math.min(CN - 2, Math.floor(lz / CS));
    const fx = lx / CS - i, fz = lz / CS - j;
    const a = (j * CN + i) * 5, b = a + 5, c = a + CN * 5, d = c + 5;
    for (let q = 0; q < 5; q++) {
      sample[q] = (cc[a + q] * (1 - fx) + cc[b + q] * fx) * (1 - fz) + (cc[c + q] * (1 - fx) + cc[d + q] * fx) * fz;
    }
    return sample;
  };

  const tufts = [], flowers = [];
  const n = Math.round(size / spacing);
  const sp = size / n;
  const salt = hashInt(x0, z0, 41);
  let s = salt;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const lx = (i + rand()) * sp, lz = (j + rand()) * sp;
      const keep = rand(), rot = rand() * 6.2832, sc = rand(), fr = rand();
      const c = sampleAt(lx, lz);
      const d = c[3];
      const y = heightAt(lx, lz);
      if (y < 0.75) continue;
      const x = x0 + lx, z = z0 + lz;
      const thick = 0.55 + 0.45 * smoothstep(-0.4, 0.3, world.noise.n2(x / 13, z / 13));
      if (keep > d * thick) continue;
      const tall = 0.42 + sc * 0.36 + Math.max(0, world.noise.n2(x / 27 + 5, z / 27)) * 0.34;
      tufts.push(lx, y - 0.03, lz, rot, tall * clamp(d + 0.25, 0, 1), c[0], c[1], c[2]);
      if (fr < 0.07) {
        const w = world.biomeWeights(x, z, y);
        const b = BIOMES[world.dominant(w)];
        const field = world.flowerField(x, z);
        if (b.flowers.length && fr < 0.07 * field) {
          const pickAt = Math.floor(saturate(world.noise.n2(x / 57, z / 57) * 0.9 + 0.5) * 0.999 * b.flowers.length);
          const col = linHex(b.flowers[pickAt]);
          flowers.push(lx, y - 0.02, lz, rot, 0.7 + sc * 0.6, col[0], col[1], col[2]);
        }
      }
    }
  }
  const t = new Float32Array(tufts), f = new Float32Array(flowers);
  return [{ tufts: t, flowers: f }, [t.buffer, f.buffer]];
}

// ---------------------------------------------------------------- map
const toByte = (v) => Math.round(255 * Math.pow(saturate(v), 1 / 2.2));

function mapTile({ x0, z0, size, res }) {
  const step = size / res;
  const B = res + 2;
  const H = new Float32Array(B * B);
  for (let j = 0; j < B; j++) {
    for (let i = 0; i < B; i++) H[j * B + i] = world.height(x0 + (i - 0.5) * step, z0 + (j - 0.5) * step);
  }
  const px = new Uint8ClampedArray(res * res * 4);
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const b = (j + 1) * B + (i + 1);
      const h = H[b];
      const x = x0 + (i + 0.5) * step, z = z0 + (j + 0.5) * step;
      const dx = (H[b + 1] - H[b - 1]) / (2 * step);
      const dz = (H[b + B] - H[b - B]) / (2 * step);
      const ny = 1 / Math.hypot(dx, 1, dz);
      let r, g, bl;
      if (h < 0) {
        const t = saturate(-h / 11);
        r = 0.22 - 0.19 * t; g = 0.48 - 0.36 * t; bl = 0.56 - 0.3 * t;
        if (h > -0.5) { r += 0.2; g += 0.17; bl += 0.12; }
      } else {
        const s = world.surface(x, z, h, ny);
        r = s.color[0]; g = s.color[1]; bl = s.color[2];
        const trees = treeChance(x, z, h);
        if (h > 1.2 && ny > 0.8 && hashInt(i + x0, j + z0, 3) / 4294967296 < trees * 0.95) {
          r *= 0.55; g *= 0.62; bl *= 0.6;
        }
        const light = clamp(1 + (dx * 0.75 + dz * 0.6) * 0.8, 0.5, 1.45) * (1 + Math.min(h, 140) * 0.0022);
        r *= light; g *= light; bl *= light;
        if (Math.floor(h / 16) !== Math.floor(H[b + 1] / 16) || Math.floor(h / 16) !== Math.floor(H[b + B] / 16)) {
          r *= 0.82; g *= 0.8; bl *= 0.78;
        }
      }
      const k = (j * res + i) * 4;
      px[k] = toByte(r); px[k + 1] = toByte(g); px[k + 2] = toByte(bl); px[k + 3] = 255;
    }
  }
  return [{ pixels: px }, [px.buffer]];
}

const jobs = { terrain, veg, grass, map: mapTile };

self.onmessage = (e) => {
  const { id, type, data } = e.data;
  if (type === 'init') {
    world = createWorld(data.seed);
    return;
  }
  try {
    const [result, transfer] = jobs[type](data);
    self.postMessage({ id, result }, transfer);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.stack || err) });
  }
};
