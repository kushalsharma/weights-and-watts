// Procedural models for trees, bushes, rocks, reeds, grass and flowers.
import * as THREE from 'three';
import { mulberry32, linHex, TAU } from '../core/math.js';

const UV_LEAF = [0, 0, 0.5, 0.5];
const UV_PINE = [0.5, 0, 0.5, 0.5];
const UV_WILLOW = [0, 0.5, 0.5, 0.5];
const WHITE = [0.75, 0.75];

const V = (x, y, z) => new THREE.Vector3(x, y, z);

class Mesher {
  constructor() {
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.sway = []; this.tint = []; this.idx = [];
  }

  vert(p, n, u, v, c, sway = 0, tint = 0) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.col.push(c[0], c[1], c[2]);
    this.sway.push(sway);
    this.tint.push(tint);
    return this.pos.length / 3 - 1;
  }

  tri(a, b, c) { this.idx.push(a, b, c); }

  // A tapered limb from a to b.
  limb(a, b, r0, r1, sides, color, sway0 = 0, sway1 = 0, tint = 0) {
    const axis = b.clone().sub(a).normalize();
    const side = Math.abs(axis.y) > 0.95 ? V(1, 0, 0) : V(0, 1, 0).cross(axis).normalize();
    const other = axis.clone().cross(side).normalize();
    const first = this.pos.length / 3;
    for (let ring = 0; ring < 2; ring++) {
      const c = ring ? b : a, r = ring ? r1 : r0;
      for (let i = 0; i <= sides; i++) {
        const t = (i / sides) * TAU;
        const n = side.clone().multiplyScalar(Math.cos(t)).addScaledVector(other, Math.sin(t));
        this.vert(c.clone().addScaledVector(n, r), n, WHITE[0], WHITE[1], color, ring ? sway1 : sway0, tint);
      }
    }
    for (let i = 0; i < sides; i++) {
      const p = first + i, q = p + sides + 1;
      this.tri(p, p + 1, q);
      this.tri(p + 1, q + 1, q);
    }
  }

  // A foliage card. Its normals point away from `core`, which lights the canopy like a soft volume.
  card(center, right, up, core, cell, color, sway, tint = 1) {
    const corners = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
    const first = this.pos.length / 3;
    for (const [sx, sy, u, v] of corners) {
      const p = center.clone().addScaledVector(right, sx).addScaledVector(up, sy);
      const n = p.clone().sub(core).normalize();
      n.y += 0.35;
      n.normalize();
      const shade = 0.82 + 0.28 * Math.max(0, Math.min(1, (p.y - core.y) * 0.35 + 0.5));
      this.vert(p, n, cell[0] + u * cell[2], cell[1] + v * cell[3],
        [color[0] * shade, color[1] * shade, color[2] * shade], sway, tint);
    }
    this.tri(first, first + 1, first + 2);
    this.tri(first, first + 2, first + 3);
  }

  cluster(rng, center, radius, count, size, core, cell, color, sway) {
    for (let i = 0; i < count; i++) {
      // evenly spread directions with jitter
      const y = 1 - (2 * (i + 0.5)) / count;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996 + rng() * 0.8;
      const dir = V(Math.cos(a) * r, y * 0.85, Math.sin(a) * r);
      const p = center.clone().addScaledVector(dir, radius * (0.45 + rng() * 0.4));
      const facing = dir.clone().add(V(rng() - 0.5, rng() * 0.6, rng() - 0.5)).normalize();
      const right = V(0, 1, 0).cross(facing);
      if (right.lengthSq() < 0.01) right.set(1, 0, 0);
      right.normalize();
      const up = facing.clone().cross(right).normalize();
      const roll = (rng() - 0.5) * 1.2;
      right.applyAxisAngle(facing, roll);
      up.applyAxisAngle(facing, roll);
      const s = size * (0.75 + rng() * 0.5) * 0.5;
      this.card(p, right.multiplyScalar(s), up.multiplyScalar(s), core, cell, color, sway);
    }
  }

  // Lumpy ball; used for shadowy canopy cores, far-away trees and rocks.
  blob(center, sx, sy, sz, detail, color, { jitter = 0, rng = null, flat = false, sway = 0, tint = 1, colorFn = null } = {}) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const p = g.getAttribute('position');
    const cache = new Map();
    const pts = [];
    for (let i = 0; i < p.count; i++) {
      const v = V(p.getX(i), p.getY(i), p.getZ(i));
      const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
      let k = cache.get(key);
      if (k === undefined) {
        k = 1 + (jitter ? (rng() - 0.5) * 2 * jitter : 0);
        cache.set(key, k);
      }
      pts.push(V(v.x * sx * k, v.y * sy * k, v.z * sz * k).add(center));
    }
    for (let i = 0; i < pts.length; i += 3) {
      const fn = pts[i + 1].clone().sub(pts[i]).cross(pts[i + 2].clone().sub(pts[i])).normalize();
      const ids = [];
      for (let k = 0; k < 3; k++) {
        const q = pts[i + k];
        const n = flat ? fn : q.clone().sub(center).divide(V(sx, sy, sz)).normalize();
        let c = color;
        if (colorFn) c = colorFn(q, fn);
        else {
          const shade = 0.75 + 0.35 * Math.max(0, Math.min(1, (q.y - center.y) / (sy * 2) + 0.5));
          c = [color[0] * shade, color[1] * shade, color[2] * shade];
        }
        ids.push(this.vert(q, n, WHITE[0], WHITE[1], c, sway, tint));
      }
      this.tri(ids[0], ids[1], ids[2]);
    }
    g.dispose();
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 1));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.tint, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const BARK = linHex(0x6b4d35);
const BARK_DARK = linHex(0x4f3b2c);
const BIRCH = linHex(0xe6e2d6);
const BIRCH_MARK = linHex(0x4a463f);
const DEAD = linHex(0x8b8072);
const LEAF = {
  oak: linHex(0x6f9f34), birch: linHex(0x9cbc44), maple: [1, 1, 1], blossom: [1, 1, 1],
  pine: linHex(0x3f6e44), willow: linHex(0x94ab52), flattop: linHex(0x8a9a3c), snow: linHex(0xbfd6d2), bush: [1, 1, 1],
};

function broadleaf(seed, { trunk, top, radius, clumps, cards, size, color, bark = BARK, core = true, spread = 1 }) {
  const rng = mulberry32(seed);
  const m = new Mesher();
  const far = new Mesher();
  const crown = V(0, top, 0);
  m.limb(V(0, -0.3, 0), V(0, trunk, 0), radius * 1.25, radius * 0.75, 6, bark);
  const centers = [V(0, top + 0.5, 0)];
  for (let i = 0; i < clumps; i++) {
    const a = (i / clumps) * TAU + rng() * 0.6;
    centers.push(V(Math.cos(a) * 1.75 * spread, top - 0.5 + rng() * 1.1, Math.sin(a) * 1.75 * spread));
  }
  for (const c of centers.slice(1)) {
    m.limb(V(0, trunk - 0.9, 0), c.clone().multiplyScalar(0.8).add(V(0, top * 0.12, 0)), radius * 0.55, radius * 0.16, 4, bark, 0, 0.2);
  }
  const col = mul(color, 1.3);
  if (core) m.blob(crown, 1.15 * spread, 0.85, 1.15 * spread, 1, mul(color, 0.45), { jitter: 0.35, rng, sway: 0.5 });
  centers.forEach((c, i) => m.cluster(rng, c, i ? 1.5 : 1.8, Math.round(cards * 1.25), size, crown, UV_LEAF, col, i ? 0.95 : 0.75));

  const fc = mul(color, 0.95);
  far.limb(V(0, -0.3, 0), V(0, trunk, 0), radius, radius * 0.7, 3, bark);
  far.blob(V(0, top + 0.2, 0), 2.9 * spread, 2.3, 2.9 * spread, 0, fc, { jitter: 0.18, rng, sway: 0.7 });
  return { near: m.geometry(), far: far.geometry() };
}

function birch(seed) {
  const rng = mulberry32(seed);
  const m = new Mesher();
  const far = new Mesher();
  let y = -0.3, r = 0.2;
  let x = 0;
  for (let i = 0; i < 9; i++) {
    const h = i % 2 ? 0.16 : 0.9;
    const nx = x + (rng() - 0.5) * 0.1;
    m.limb(V(x, y, 0), V(nx, y + h, 0), r, r * 0.96, 5, i % 2 ? BIRCH_MARK : BIRCH);
    y += h; x = nx; r *= 0.96;
  }
  m.limb(V(x, y, 0), V(x, y + 1.8, 0), r, 0.05, 4, BIRCH, 0, 0.5);
  const core = V(0, 5.6, 0);
  const col = mul(LEAF.birch, 1.3);
  const spots = [[0, 6.7, 0, 1.0], [0.8, 5.6, 0.3, 1.1], [-0.8, 5.1, -0.2, 1.0], [0.1, 4.7, -0.8, 0.9], [-0.3, 5.9, 0.8, 0.9]];
  for (const [cx, cy, cz, cr] of spots) m.cluster(rng, V(cx, cy, cz), cr, 9, 1.25, core, UV_LEAF, col, 1.0);
  far.limb(V(0, -0.3, 0), V(0, 4.6, 0), 0.19, 0.12, 3, BIRCH);
  far.blob(V(0, 5.5, 0), 1.6, 2.0, 1.6, 0, mul(LEAF.birch, 0.95), { jitter: 0.2, rng, sway: 0.8 });
  return { near: m.geometry(), far: far.geometry() };
}

function pine(seed, color, height = 11, snowy = false) {
  const rng = mulberry32(seed);
  const m = new Mesher();
  const far = new Mesher();
  m.limb(V(0, -0.3, 0), V(0, height * 0.72, 0), 0.34, 0.1, 6, BARK_DARK);
  const tiers = 8;
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1);
    const y = 1.9 + k * (height - 3.2);
    const r = 2.7 * (1 - k * 0.78);
    const n = t > 5 ? 5 : 7;
    const core = V(0, y - 0.6, 0);
    const c = mul(color, (snowy ? 1.1 + k * 0.45 : 1.15 + k * 0.3));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + t * 0.7 + rng() * 0.3;
      const out = V(Math.cos(a), 0, Math.sin(a));
      const right = V(-out.z, 0, out.x).multiplyScalar(r * 0.55);
      // the card droops outwards and down from the trunk
      const up = out.clone().multiplyScalar(-0.5).add(V(0, 0.36, 0)).multiplyScalar(r * 0.98);
      const center = out.clone().multiplyScalar(r * 0.45).add(V(0, y - r * 0.05, 0));
      m.card(center, right, up, core, UV_PINE, c, 0.35 + (1 - k) * 0.1 + k * 0.6);
    }
  }
  m.blob(V(0, height * 0.55, 0), 0.75, height * 0.34, 0.75, 1, mul(color, 0.55), { sway: 0.4 });
  const top = V(0, height - 0.9, 0);
  m.card(top, V(0.55, 0, 0), V(0, 0.95, 0), top.clone().add(V(0, -1, 0)), UV_PINE, mul(color, 1.5), 0.9);
  m.card(top, V(0, 0, 0.55), V(0, 0.95, 0), top.clone().add(V(0, -1, 0)), UV_PINE, mul(color, 1.5), 0.9);

  const cone = (y0, y1, r, sides, col) => {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU, b = ((i + 1) / sides) * TAU;
      const p = V(Math.cos(a) * r, y0, Math.sin(a) * r), q = V(Math.cos(b) * r, y0, Math.sin(b) * r), tip = V(0, y1, 0);
      const na = V(Math.cos(a), 0.45, Math.sin(a)).normalize(), nb = V(Math.cos(b), 0.45, Math.sin(b)).normalize();
      const nt = V(Math.cos((a + b) / 2), 0.8, Math.sin((a + b) / 2)).normalize();
      const i0 = far.vert(p, na, WHITE[0], WHITE[1], mul(col, 0.75), 0.3, 1);
      const i1 = far.vert(tip, nt, WHITE[0], WHITE[1], mul(col, 1.25), 0.7, 1);
      const i2 = far.vert(q, nb, WHITE[0], WHITE[1], mul(col, 0.75), 0.3, 1);
      far.tri(i0, i1, i2);
    }
  };
  cone(1.4, height * 0.68, 2.3, 6, mul(color, 0.95));
  cone(height * 0.42, height, 1.6, 6, mul(color, snowy ? 1.2 : 1.05));
  return { near: m.geometry(), far: far.geometry() };
}

function willow(seed) {
  const rng = mulberry32(seed);
  const m = new Mesher();
  const far = new Mesher();
  m.limb(V(0, -0.3, 0), V(0.2, 2.4, 0), 0.55, 0.38, 7, BARK_DARK);
  const core = V(0, 4.4, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + rng();
    m.limb(V(0.2, 2.2, 0), V(Math.cos(a) * 1.6, 4.9 + rng() * 0.5, Math.sin(a) * 1.6), 0.24, 0.08, 4, BARK_DARK, 0, 0.3);
  }
  const col = mul(LEAF.willow, 1.3);
  m.cluster(rng, V(0, 5.3, 0), 2.1, 26, 2.0, core, UV_LEAF, col, 0.6);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + rng() * 0.3;
    const r = 1.7 + rng() * 1.5;
    const len = 3.0 + rng() * 1.4;
    const c = V(Math.cos(a) * r, 5.6 - len * 0.5 - (r - 1.7) * 0.35, Math.sin(a) * r);
    const right = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.62);
    m.card(c, right, V(Math.cos(a) * 0.18, len * 0.5, Math.sin(a) * 0.18), core, UV_WILLOW, col, 1.25);
  }
  far.limb(V(0, -0.3, 0), V(0, 2.6, 0), 0.45, 0.3, 3, BARK_DARK);
  far.blob(V(0, 4.1, 0), 2.9, 2.2, 2.9, 0, mul(LEAF.willow, 0.95), { jitter: 0.15, rng, sway: 0.8 });
  return { near: m.geometry(), far: far.geometry() };
}

function dead(seed) {
  const rng = mulberry32(seed);
  const m = new Mesher();
  const far = new Mesher();
  const branch = (from, dir, len, r, depth) => {
    const to = from.clone().addScaledVector(dir, len);
    m.limb(from, to, r, r * 0.55, depth > 1 ? 5 : 3, DEAD, 0, depth === 0 ? 0.25 : 0);
    if (depth === 0) return;
    for (let i = 0; i < 2; i++) {
      const d = dir.clone().add(V((rng() - 0.5) * 1.8, rng() * 0.5, (rng() - 0.5) * 1.8)).normalize();
      branch(from.clone().lerp(to, 0.6 + i * 0.4), d, len * 0.68, r * 0.55, depth - 1);
    }
  };
  branch(V(0, -0.3, 0), V(0.05, 1, 0).normalize(), 3.1, 0.34, 3);
  far.limb(V(0, -0.3, 0), V(0, 4.6, 0), 0.3, 0.06, 3, DEAD);
  far.limb(V(0, 2.4, 0), V(1.4, 4.2, 0.3), 0.14, 0.03, 3, DEAD);
  return { near: m.geometry(), far: far.geometry() };
}

function flattop(seed) {
  const rng = mulberry32(seed);
  const m = new Mesher();
  const far = new Mesher();
  m.limb(V(0, -0.3, 0), V(0.3, 2.3, 0.1), 0.32, 0.22, 6, BARK);
  const pads = [[-1.3, 4.6, 0.3, 2.1], [1.6, 5.3, -0.2, 2.3], [0.2, 4.1, -1.5, 1.6]];
  for (const [x, y, z, r] of pads) {
    m.limb(V(0.3, 2.2, 0.1), V(x, y - 0.2, z), 0.2, 0.07, 4, BARK, 0, 0.3);
    const core = V(x, y - 1.2, z);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.39996, d = Math.sqrt((i + 0.5) / 12) * r;
      const c = V(x + Math.cos(a) * d, y + (rng() - 0.5) * 0.3, z + Math.sin(a) * d);
      const s = 0.75 + rng() * 0.3;
      const right = V(Math.cos(a) * s, (rng() - 0.5) * 0.3, Math.sin(a) * s);
      const up = V(-Math.sin(a) * s, (rng() - 0.5) * 0.3, Math.cos(a) * s);
      m.card(c, right, up, core, UV_LEAF, mul(LEAF.flattop, 1.35), 0.7);
    }
    far.blob(V(x, y, z), r * 1.1, 0.55, r * 1.1, 0, LEAF.flattop, { sway: 0.5 });
  }
  far.limb(V(0, -0.3, 0), V(0.4, 4.4, 0), 0.28, 0.12, 3, BARK);
  return { near: m.geometry(), far: far.geometry() };
}

function bush(seed) {
  const rng = mulberry32(seed);
  const m = new Mesher();
  const core = V(0, 0.2, 0);
  m.blob(V(0, 0.42, 0), 0.55, 0.42, 0.55, 1, [0.55, 0.55, 0.55], { jitter: 0.2, rng, sway: 0.2 });
  m.cluster(rng, V(0, 0.55, 0), 0.72, 18, 0.85, core, UV_LEAF, [1.3, 1.3, 1.3], 0.45);
  return { near: m.geometry() };
}

function rock(seed) {
  const rng = mulberry32(seed);
  const m = new Mesher();
  const colorFn = (q, n) => {
    const v = 0.86 + rng() * 0.22 + q.y * 0.08;
    const moss = Math.max(0, (n.y - 0.72) / 0.28);
    return [v * (1 - moss * 0.3), v * (1 + moss * 0.06), v * (1 - moss * 0.45)];
  };
  m.blob(V(0, 0.18, 0), 1.0, 0.68, 0.9, 1, [1, 1, 1], { jitter: 0.22, rng, flat: true, colorFn });
  return { near: m.geometry() };
}

function reed(seed) {
  const rng = mulberry32(seed);
  const m = new Mesher();
  const stem = linHex(0x86934a), head = linHex(0x6b4526);
  for (let i = 0; i < 7; i++) {
    const x = (rng() - 0.5) * 0.7, z = (rng() - 0.5) * 0.7, h = 0.8 + rng() * 0.8;
    const tip = V(x + (rng() - 0.5) * 0.25, h, z + (rng() - 0.5) * 0.25);
    m.limb(V(x, -0.4, z), tip, 0.022, 0.008, 3, stem, 0, 0.5);
    if (i < 3) m.limb(tip.clone().add(V(0, -0.28, 0)), tip.clone().add(V(0, -0.05, 0)), 0.045, 0.04, 5, head, 0.4, 0.5);
  }
  return { near: m.geometry() };
}

export function buildVegetationGeometry() {
  return {
    oak: broadleaf(11, { trunk: 3.1, top: 5.2, radius: 0.34, clumps: 4, cards: 13, size: 1.9, color: LEAF.oak }),
    maple: broadleaf(23, { trunk: 2.6, top: 4.9, radius: 0.3, clumps: 4, cards: 13, size: 1.85, color: LEAF.maple }),
    blossom: broadleaf(37, { trunk: 2.1, top: 4.1, radius: 0.27, clumps: 5, cards: 11, size: 1.6, color: mul(LEAF.blossom, 0.95), bark: BARK_DARK, spread: 1.12 }),
    birch: birch(41),
    pine: pine(53, LEAF.pine, 11.5),
    snowpine: pine(67, LEAF.snow, 9.5, true),
    willow: willow(71),
    dead: dead(83),
    flattop: flattop(97),
    bush: bush(101),
    rock0: rock(3), rock1: rock(5), rock2: rock(8),
    reed: reed(13),
  };
}

// A clump of curved blades; vertex colours brighten towards the tips.
export function grassGeometry() {
  const rng = mulberry32(77);
  const pos = [], col = [], nor = [], idx = [];
  const blades = 9;
  for (let b = 0; b < blades; b++) {
    const a = rng() * TAU, d = Math.sqrt(rng()) * 0.34;
    const ox = Math.cos(a) * d, oz = Math.sin(a) * d;
    const face = rng() * TAU;
    const sx = Math.cos(face), sz = Math.sin(face);
    const lean = 0.08 + rng() * 0.22;
    const h = 0.3 + rng() * 0.3;
    const w = 0.028 + rng() * 0.018;
    const first = pos.length / 3;
    const levels = [[0, 1, 0.72], [0.55, 0.75, 1.0], [1, 0, 1.42]];
    for (const [t, wk, shade] of levels) {
      const cx = ox + Math.cos(a) * lean * t * t, cz = oz + Math.sin(a) * lean * t * t;
      const y = h * t;
      if (wk > 0) {
        pos.push(cx - sx * w * wk, y, cz - sz * w * wk, cx + sx * w * wk, y, cz + sz * w * wk);
        col.push(shade, shade, shade * 0.92, shade, shade, shade * 0.92);
        nor.push(0, 1, 0, 0, 1, 0);
      } else {
        pos.push(cx, y, cz);
        col.push(shade * 1.05, shade, shade * 0.8);
        nor.push(0, 1, 0);
      }
    }
    idx.push(first, first + 1, first + 2, first + 1, first + 3, first + 2, first + 2, first + 3, first + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// Returns a flower on a stem. Petal vertices are flagged so only they take the instance colour.
export function flowerGeometry() {
  const m = new Mesher();
  const stem = linHex(0x5d8a34), eye = linHex(0xf7c531);
  m.limb(V(0, 0, 0), V(0.02, 0.36, 0.01), 0.012, 0.008, 3, stem, 0, 0.4);
  const c = V(0.02, 0.37, 0.01), up = V(0, 1, 0);
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * TAU;
    const tip = V(Math.cos(a) * 0.11, 0.035, Math.sin(a) * 0.11).add(c);
    const l = V(Math.cos(a - 0.55) * 0.07, 0.02, Math.sin(a - 0.55) * 0.07).add(c);
    const r = V(Math.cos(a + 0.55) * 0.07, 0.02, Math.sin(a + 0.55) * 0.07).add(c);
    const i0 = m.vert(c, up, WHITE[0], WHITE[1], [0.9, 0.9, 0.9], 0.4, 1);
    const i1 = m.vert(r, up, WHITE[0], WHITE[1], [1.2, 1.2, 1.2], 0.4, 1);
    const i2 = m.vert(tip, up, WHITE[0], WHITE[1], [1.3, 1.3, 1.3], 0.4, 1);
    const i3 = m.vert(l, up, WHITE[0], WHITE[1], [1.2, 1.2, 1.2], 0.4, 1);
    m.tri(i0, i1, i2);
    m.tri(i0, i2, i3);
  }
  m.blob(V(0.02, 0.385, 0.01), 0.028, 0.02, 0.028, 0, eye, { tint: 0, sway: 0.4 });
  return m.geometry();
}
