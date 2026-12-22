// Procedural coastal city. Everything is built from boxes the simulation can break apart.
import { GRID, NCELL, CELL, WX0, WZ0, SEA, MAT, KIND, FLAG, FACE } from './layout.js';

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash2 = (x, z) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export const ROAD_X = [-132, -92, -52, -12, 28, 68, 108, 148];
export const ROAD_Z = [-128, -92, -56, -20, 16, 52];
export const ROAD_HALF = 4;
export const HARBOR = { x0: 46, x1: 156, quayZ: 86 };
export const LIGHTHOUSE = { x: -156, z: 104 };

export function coastZ(x) {
  return 84 + Math.sin(x * 0.031) * 3.5 + Math.sin(x * 0.011 + 2) * 3;
}

export function terrainHeight(x, z) {
  const inHarbor = x > HARBOR.x0 && x < HARBOR.x1;
  let h = 0;
  const zc = coastZ(x);
  if (inHarbor) {
    if (z > HARBOR.quayZ) h = -9 - smooth(HARBOR.quayZ, 190, z) * 6;
  } else {
    const d = z - (zc - 6);
    if (d > 0) h = -3.4 * smooth(0, 24, d) - 11 * smooth(16, 95, d);
  }
  // lighthouse headland
  const lx = x - LIGHTHOUSE.x, lz = z - LIGHTHOUSE.z;
  const lr = Math.hypot(lx, lz * 0.8) + (vnoise(x * 0.12, z * 0.12) - 0.5) * 9;
  const head = 3.2 * (1 - smooth(12, 30, lr));
  if (lr < 30) h = Math.max(h, head - 8 * smooth(22, 30, lr));
  if (Math.abs(x - LIGHTHOUSE.x) < 13 && z > 62 && z < 100) h = Math.max(h, 1.4 * (1 - smooth(8, 13, Math.abs(x - LIGHTHOUSE.x))));
  // hills inland and at the flanks
  const north = smooth(-138, -175, z);
  const side = smooth(162, 205, Math.abs(x)) * (1 - smooth(50, 80, z));
  const hill = Math.max(north, side);
  if (hill > 0) h += hill * (14 + vnoise(x * 0.03, z * 0.03) * 18);
  return h;
}

export function makeTerrain() {
  const t = new Float32Array(NCELL);
  for (let k = 0; k < GRID; k++)
    for (let i = 0; i < GRID; i++) t[k * GRID + i] = terrainHeight(WX0 + (i + 0.5) * CELL, WZ0 + (k + 0.5) * CELL);
  return t;
}

const PALETTE = {
  brick: [[0.55, 0.22, 0.15], [0.62, 0.30, 0.18], [0.46, 0.20, 0.17], [0.66, 0.44, 0.28]],
  plaster: [[0.93, 0.86, 0.70], [0.86, 0.55, 0.40], [0.66, 0.77, 0.80], [0.72, 0.80, 0.62], [0.95, 0.93, 0.88], [0.93, 0.72, 0.42]],
  concrete: [[0.74, 0.72, 0.68], [0.82, 0.78, 0.70], [0.60, 0.62, 0.64], [0.86, 0.84, 0.80]],
  glass: [[0.22, 0.42, 0.52], [0.18, 0.30, 0.44], [0.32, 0.48, 0.46], [0.42, 0.34, 0.26]],
  roof: [[0.60, 0.24, 0.16], [0.30, 0.32, 0.37], [0.45, 0.19, 0.14], [0.22, 0.34, 0.30]],
  metal: [[0.55, 0.60, 0.64], [0.62, 0.34, 0.24], [0.34, 0.46, 0.50]],
  car: [[0.75, 0.08, 0.06], [0.08, 0.22, 0.55], [0.92, 0.92, 0.90], [0.07, 0.07, 0.08], [0.95, 0.68, 0.05], [0.45, 0.48, 0.52], [0.10, 0.42, 0.30]],
  container: [[0.66, 0.16, 0.10], [0.10, 0.34, 0.52], [0.16, 0.46, 0.26], [0.85, 0.56, 0.08], [0.70, 0.70, 0.68]],
  leaf: [[0.16, 0.34, 0.09], [0.23, 0.42, 0.11], [0.12, 0.27, 0.10], [0.34, 0.45, 0.12]],
};

class Builder {
  constructor(rand) {
    this.rand = rand;
    this.pieces = [];
    this.resonance = [];
    this.lots = [];
    this.building = -1;
  }
  pick(list) {
    return list[Math.floor(this.rand() * list.length) % list.length];
  }
  begin(resonance) {
    this.building++;
    this.resonance[this.building] = resonance ?? 0.45 + this.rand() * 1.25;
    return this.building;
  }
  // Centre + full size in metres.
  box(x, y, z, sx, sy, sz, mat, color, opts = {}) {
    const p = {
      x, y, z, hx: sx / 2, hy: sy / 2, hz: sz / 2,
      q: opts.q || [0, 0, 0, 1],
      mat,
      building: this.building,
      level: opts.level || 0,
      flags: opts.flags || 0,
      kind: opts.kind || KIND.BOX,
      color,
      faces: opts.faces ?? FACE.ALL,
      style: opts.style || 0,
    };
    if (!(p.flags & FLAG.FREE) && y - p.hy <= terrainHeight(x, z) + 0.45) p.flags |= FLAG.ANCHOR;
    this.pieces.push(p);
    return p;
  }

  // A multi-storey frame building: columns, wall panels, floor slabs, roof.
  block(o) {
    const { x, z, nx, nz, cw, cd, floors, fh = 3.2, wall, color, style = 0 } = o;
    const base = o.base ?? 0;
    const slabT = 0.3, wt = 0.34, cs = 0.55;
    const W = nx * cw, D = nz * cd;
    const x0 = x - W / 2, z0 = z - D / 2;
    this.begin(o.resonance);
    const colColor = o.trim || [0.78, 0.76, 0.72];
    for (let L = 0; L < floors; L++) {
      const y0 = base + L * fh;
      const h = fh - slabT;
      const yc = y0 + h / 2;
      let mat = wall, col = color, st = style;
      if (L === 0 && o.shop) {
        mat = MAT.SHOPGLASS;
        col = o.shopColor || [0.16, 0.24, 0.28];
        st = 1;
      }
      const wallOpts = (faces) => ({ level: L, flags: FLAG.VSUPPORT | FLAG.WALL, faces, style: st });
      // corner columns
      for (const [cx, cz, f] of [
        [x0 + cs / 2, z0 + cs / 2, FACE.NX | FACE.NZ],
        [x0 + W - cs / 2, z0 + cs / 2, FACE.PX | FACE.NZ],
        [x0 + cs / 2, z0 + D - cs / 2, FACE.NX | FACE.PZ],
        [x0 + W - cs / 2, z0 + D - cs / 2, FACE.PX | FACE.PZ],
      ])
        this.box(cx, yc, cz, cs, h, cs, MAT.COLUMN, colColor, { level: L, flags: FLAG.VSUPPORT, faces: f });
      // interior columns
      for (let i = 1; i < nx; i++)
        for (let k = 1; k < nz; k++)
          if ((i % 2 === 1 || nx < 3) && (k % 2 === 1 || nz < 3) && nx * nz > 4)
            this.box(x0 + i * cw, yc, z0 + k * cd, 0.5, h, 0.5, MAT.COLUMN, colColor, { level: L, flags: FLAG.VSUPPORT, faces: 0 });
      // front and back walls
      for (let i = 0; i < nx; i++) {
        const a = x0 + i * cw + (i === 0 ? cs : 0), b = x0 + (i + 1) * cw - (i === nx - 1 ? cs : 0);
        this.box((a + b) / 2, yc, z0 + wt / 2, b - a - 0.02, h, wt, mat, col, wallOpts(FACE.NZ));
        this.box((a + b) / 2, yc, z0 + D - wt / 2, b - a - 0.02, h, wt, mat, col, wallOpts(FACE.PZ));
      }
      for (let k = 0; k < nz; k++) {
        const a = z0 + k * cd + (k === 0 ? cs : 0), b = z0 + (k + 1) * cd - (k === nz - 1 ? cs : 0);
        this.box(x0 + wt / 2, yc, (a + b) / 2, wt, h, b - a - 0.02, mat, col, wallOpts(FACE.NX));
        this.box(x0 + W - wt / 2, yc, (a + b) / 2, wt, h, b - a - 0.02, mat, col, wallOpts(FACE.PX));
      }
      // floor slabs
      const top = L === floors - 1;
      for (let i = 0; i < nx; i++)
        for (let k = 0; k < nz; k++) {
          let f = top && !o.pitched ? FACE.PY : 0;
          if (i === 0) f |= FACE.NX;
          if (i === nx - 1) f |= FACE.PX;
          if (k === 0) f |= FACE.NZ;
          if (k === nz - 1) f |= FACE.PZ;
          this.box(x0 + (i + 0.5) * cw, y0 + h + slabT / 2, z0 + (k + 0.5) * cd, cw - 0.02, slabT, cd - 0.02,
            MAT.SLAB, o.slabColor || [0.70, 0.68, 0.64], { level: L, faces: f, style: top ? 1 : 0 });
        }
    }
    const roofY = base + floors * fh;
    if (o.pitched) this.pitchedRoof(x0, z0, W, D, nx, cw, roofY, floors, o);
    else if (o.parapet !== false) {
      const ph = 0.8, pt = 0.24, pc = o.trim || color;
      for (let i = 0; i < nx; i++) {
        const cxp = x0 + (i + 0.5) * cw;
        this.box(cxp, roofY + ph / 2, z0 + pt / 2, cw - 0.04, ph, pt, MAT.SLAB, pc, { level: floors, faces: 63 });
        this.box(cxp, roofY + ph / 2, z0 + D - pt / 2, cw - 0.04, ph, pt, MAT.SLAB, pc, { level: floors, faces: 63 });
      }
      for (let k = 0; k < nz; k++) {
        const a = z0 + k * cd + (k === 0 ? pt : 0), b = z0 + (k + 1) * cd - (k === nz - 1 ? pt : 0);
        this.box(x0 + pt / 2, roofY + ph / 2, (a + b) / 2, pt, ph, b - a - 0.04, MAT.SLAB, pc, { level: floors, faces: 63 });
        this.box(x0 + W - pt / 2, roofY + ph / 2, (a + b) / 2, pt, ph, b - a - 0.04, MAT.SLAB, pc, { level: floors, faces: 63 });
      }
      // rooftop plant
      const units = 1 + Math.floor(this.rand() * 3);
      for (let u = 0; u < units; u++) {
        const sx = 1.2 + this.rand() * 1.4, sz = 1.0 + this.rand(), sy = 0.8 + this.rand() * 0.8;
        const ux = x0 + 1.6 + sx / 2 + (W - 3.2 - sx) * ((u + this.rand() * 0.6) / units);
        const uz = z0 + 1.4 + sz / 2 + Math.max(0, D - 2.8 - sz) * this.rand();
        this.box(ux, roofY + sy / 2, uz, sx, sy, sz, MAT.ROOFTOP, [0.66, 0.68, 0.70], { level: floors, style: 2 });
      }
    }
    this.lots.push({ x, z, w: W, d: D });
    return roofY;
  }

  pitchedRoof(x0, z0, W, D, nx, cw, y, floors, o) {
    const rise = Math.min(3.2, D * 0.34);
    const ang = Math.atan2(rise, D / 2);
    const len = Math.hypot(rise, D / 2) + 0.35;
    const color = o.roofColor || this.pick(PALETTE.roof);
    const s = Math.sin(ang / 2), c = Math.cos(ang / 2);
    for (let i = 0; i < nx; i++) {
      const px = x0 + (i + 0.5) * cw;
      this.box(px, y + rise / 2 + 0.14, z0 + D / 4 - 0.1, cw - 0.03, 0.22, len, MAT.ROOFTILE, color, { level: floors, q: [-s, 0, 0, c], style: 1 });
      this.box(px, y + rise / 2 + 0.14, z0 + (3 * D) / 4 + 0.1, cw - 0.03, 0.22, len, MAT.ROOFTILE, color, { level: floors, q: [s, 0, 0, c], style: 1 });
    }
    // gable ends
    for (const gx of [x0 + 0.18, x0 + W - 0.18])
      this.box(gx, y + rise * 0.22, z0 + D / 2, 0.3, rise * 0.44, D * 0.5, o.wall, o.color, { level: floors, faces: gx < x0 + W / 2 ? FACE.NX : FACE.PX, style: 3, flags: FLAG.VSUPPORT });
    if (this.rand() < 0.7)
      this.box(x0 + W * 0.72, y + rise + 0.55, z0 + D / 2 + 0.05, 0.7, 1.0, 0.7, MAT.BRICK, [0.5, 0.24, 0.18], { level: floors + 1, style: 3 });
  }

  tree(x, z, s = 1) {
    this.begin(1);
    const g = terrainHeight(x, z);
    const h = 2.2 * s;
    this.box(x, g + h / 2, z, 0.36 * s, h, 0.36 * s, MAT.WOOD, [0.30, 0.20, 0.12], { kind: KIND.TRUNK });
    const r = 1.35 * s * (0.85 + this.rand() * 0.35);
    this.box(x, g + h + r * 0.9, z, r * 2, r * 1.8, r * 2, MAT.FOLIAGE, this.pick(PALETTE.leaf), { kind: KIND.CROWN, level: 1, style: Math.floor(this.rand() * 3) });
  }
  palm(x, z) {
    this.begin(1);
    const g = terrainHeight(x, z);
    const h = 4.6 + this.rand() * 1.8;
    this.box(x, g + h / 2, z, 0.34, h, 0.34, MAT.WOOD, [0.42, 0.32, 0.20], { kind: KIND.TRUNK });
    this.box(x, g + h + 0.5, z, 3.8, 1.0, 3.8, MAT.FOLIAGE, [0.20, 0.42, 0.10], { kind: KIND.PALM, level: 1 });
  }
  lamp(x, z, yaw = 0) {
    this.begin(1);
    const g = terrainHeight(x, z);
    this.box(x, g + 2.6, z, 0.2, 5.2, 0.2, MAT.POLE, [0.16, 0.17, 0.19], { kind: KIND.LAMP, q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] });
  }
}

function yawQ(a) {
  return [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
}

export function generateCity(seed = 7) {
  const rand = mulberry(seed);
  const b = new Builder(rand);
  const P = PALETTE;
  const parks = [], plazas = [], yards = [];

  const centre = (i, j) => [(ROAD_X[i] + ROAD_X[i + 1]) / 2, (ROAD_Z[j] + ROAD_Z[j + 1]) / 2];

  // ---- blocks: [column][row] ----
  const tower = (x, z, floors, nx = 3, nz = 3, glassy = true) => {
    const color = glassy ? b.pick(P.glass) : b.pick(P.concrete);
    b.block({ x, z, nx, nz, cw: 4.2, cd: 4.2, floors, fh: 3.3, wall: glassy ? MAT.GLASS : MAT.CONCRETE, color,
      style: glassy ? 0 : 2, trim: glassy ? [0.80, 0.82, 0.84] : color, slabColor: [0.78, 0.77, 0.74] });
  };
  const apartments = (x, z, nx, nz, floors) => {
    const brick = rand() < 0.55;
    b.block({ x, z, nx, nz, cw: 3.6, cd: 3.8, floors, wall: brick ? MAT.BRICK : MAT.CONCRETE,
      color: brick ? b.pick(P.brick) : b.pick(P.concrete), style: brick ? 0 : 1, shop: rand() < 0.6, trim: [0.84, 0.80, 0.72] });
  };
  const house = (x, z) => {
    const color = b.pick(P.plaster);
    b.block({ x, z, nx: 2 + (rand() < 0.4 ? 1 : 0), nz: 2, cw: 3.3, cd: 3.6, floors: rand() < 0.45 ? 1 : 2, fh: 3.0,
      wall: MAT.PLASTER, color, style: 0, pitched: true, trim: [0.94, 0.92, 0.86] });
  };
  const houseBlock = (cx, cz) => {
    for (const dx of [-8.5, 8.5])
      for (const dz of [-6.5, 6.5]) house(cx + dx + (rand() - 0.5) * 1.2, cz + dz + (rand() - 0.5));
    for (const [dx, dz] of [[0, -9], [0, 3], [0, 10], [-14.5, 0], [14.5, 0]])
      if (rand() < 0.75) b.tree(cx + dx, cz + dz, 0.8 + rand() * 0.4);
  };

  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 5; j++) {
      const [cx, cz] = centre(i, j);
      const key = `${i},${j}`;
      if (key === '1,3') {
        // park
        parks.push({ x: cx, z: cz, w: 32, d: 28 });
        for (let n = 0; n < 26; n++) {
          const x = cx + (rand() - 0.5) * 29, z = cz + (rand() - 0.5) * 25;
          if (Math.abs(x - cx) < 3 || Math.abs(z - cz) < 2.6) continue;
          b.tree(x, z, 0.8 + rand() * 0.7);
        }
        continue;
      }
      if (key === '1,2') {
        church(b, cx, cz);
        plazas.push({ x: cx, z: cz, w: 32, d: 28 });
        for (const dx of [-13, 13]) for (const dz of [-9, 0, 9]) b.tree(cx + dx, cz + dz, 0.9);
        continue;
      }
      if (key === '5,4') {
        // warehouses by the harbour
        yards.push({ x: cx, z: cz, w: 32, d: 28 });
        warehouse(b, cx - 7.5, cz, b.pick(P.metal));
        warehouse(b, cx + 8.5, cz - 1, b.pick(P.metal));
        continue;
      }
      if (key === '6,4') {
        // fuel depot
        yards.push({ x: cx, z: cz, w: 32, d: 28 });
        for (const [dx, dz] of [[-8, -6], [1, -6], [10, -6], [-8, 5], [1, 5]]) {
          b.begin(0.8);
          b.box(cx + dx, 2.6, cz + dz, 6.4, 5.2, 6.4, MAT.TANK, [0.90, 0.89, 0.84], { kind: KIND.CYL, style: 2 });
        }
        continue;
      }
      if (key === '6,0') {
        yards.push({ x: cx, z: cz, w: 32, d: 28 });
        waterTower(b, cx - 5, cz);
        house(cx + 9, cz + 6);
        for (let n = 0; n < 8; n++) b.tree(cx + 2 + rand() * 13, cz - 12 + rand() * 10, 0.9 + rand() * 0.5);
        continue;
      }
      // downtown
      if (key === '3,1') { plazas.push({ x: cx, z: cz, w: 32, d: 28 }); tower(cx - 2, cz, 18, 4, 4); b.tree(cx + 12, cz - 8, 0.8); b.tree(cx + 12, cz + 8, 0.8); continue; }
      if (key === '2,1') { plazas.push({ x: cx, z: cz, w: 32, d: 28 }); tower(cx - 6, cz - 2, 12, 3, 3, false); apartments(cx + 10, cz + 2, 2, 4, 5); continue; }
      if (key === '4,1') { plazas.push({ x: cx, z: cz, w: 32, d: 28 }); tower(cx, cz - 1, 14, 3, 4); continue; }
      if (key === '3,2') { plazas.push({ x: cx, z: cz, w: 32, d: 28 }); tower(cx - 7.5, cz, 11, 3, 3); tower(cx + 8, cz + 2, 8, 3, 3, false); continue; }
      if (key === '4,2') { plazas.push({ x: cx, z: cz, w: 32, d: 28 }); tower(cx - 6, cz, 9, 3, 4, false); apartments(cx + 9, cz, 2, 5, 4); continue; }
      if (key === '2,2') { plazas.push({ x: cx, z: cz, w: 32, d: 28 }); apartments(cx - 7, cz, 3, 5, 6); apartments(cx + 8.5, cz - 4, 3, 3, 7); b.tree(cx + 9, cz + 9, 1); continue; }
      if (i === 0 || i === 6 || j === 0) { houseBlock(cx, cz); continue; }
      plazas.push({ x: cx, z: cz, w: 32, d: 28 });
      if (j === 4) {
        // seafront: low and varied
        for (const dx of [-10, 0.5, 10.5]) {
          const floors = 2 + Math.floor(rand() * 3);
          b.block({ x: cx + dx, z: cz + (rand() - 0.5) * 3 + 2, nx: 2, nz: 3, cw: 4.2, cd: 4, floors, wall: MAT.PLASTER,
            color: b.pick(P.plaster), style: 1, shop: true, trim: [0.94, 0.92, 0.86] });
        }
        for (const dx of [-12, -4, 4, 12]) b.tree(cx + dx, cz - 10.5, 0.75);
        continue;
      }
      if (rand() < 0.5) {
        apartments(cx - 7.5, cz, 3, 5, 3 + Math.floor(rand() * 4));
        apartments(cx + 8, cz - 4.5, 3, 3, 4 + Math.floor(rand() * 3));
        b.tree(cx + 5, cz + 8, 0.9);
        b.tree(cx + 11, cz + 9, 0.8);
      } else {
        apartments(cx, cz - 6.5, 7, 2, 3 + Math.floor(rand() * 3));
        apartments(cx - 8, cz + 7, 3, 2, 3);
        house(cx + 9, cz + 7);
      }
    }

  // ---- seafront promenade ----
  for (let x = -128; x <= 40; x += 9.5) b.palm(x + (rand() - 0.5) * 2, 68 + (rand() - 0.5));
  for (let x = -124; x <= 140; x += 19) b.lamp(x, 58.6, Math.PI);
  for (const z of [-92, -56, -20, 16])
    for (let x = -112; x <= 130; x += 40) b.lamp(x + 6, z + 5, Math.PI);
  // beach huts
  for (let n = 0; n < 6; n++) {
    const x = -88 + n * 7.5;
    b.block({ x, z: 76, nx: 1, nz: 1, cw: 3, cd: 3, floors: 1, fh: 2.8, wall: MAT.PLASTER, color: b.pick(P.plaster), pitched: true, style: 1, resonance: 0.7 });
  }
  lighthouse(b, LIGHTHOUSE.x, LIGHTHOUSE.z);

  // ---- harbour ----
  crane(b, 68, 79);
  crane(b, 120, 79);
  for (const px of [58, 96, 134]) pier(b, px, HARBOR.quayZ + 0.3, 8);
  b.block({ x: 143, z: 72, nx: 3, nz: 2, cw: 3.6, cd: 3.6, floors: 2, wall: MAT.BRICK, color: b.pick(P.brick), pitched: true });

  // ---- loose objects (no structure): cars, containers, boats ----
  b.begin(1);
  const car = (x, z, yaw, g = 0) =>
    b.box(x, g + 0.74, z, 4.3, 1.45, 1.95, MAT.CAR, b.pick(P.car), { kind: KIND.CAR, flags: FLAG.FREE, q: yawQ(yaw) });
  for (const z of ROAD_Z)
    for (let x = -124; x < 142; x += 7 + rand() * 17) {
      if (ROAD_X.some((r) => Math.abs(r - x) < 8)) continue;
      const side = rand() < 0.5 ? -1 : 1;
      car(x, z + side * 2.3, side > 0 ? 0 : Math.PI);
    }
  for (const x of ROAD_X)
    for (let z = -118; z < 46; z += 9 + rand() * 20) {
      if (ROAD_Z.some((r) => Math.abs(r - z) < 8)) continue;
      const side = rand() < 0.5 ? -1 : 1;
      car(x + side * 2.2, z, (side > 0 ? 1 : -1) * Math.PI / 2);
    }
  // containers on the quay
  for (let col = 0; col < 7; col++)
    for (let row = 0; row < 2; row++) {
      const x = 78 + col * 6.6 + (col > 3 ? 14 : 0), z = 71 + row * 3.1;
      if (x > 112 && x < 126) continue;
      const tall = 1 + Math.floor(rand() * 3);
      for (let t = 0; t < tall; t++)
        b.box(x, 1.31 + t * 2.62, z, 6.1, 2.6, 2.5, MAT.CONTAINER, b.pick(P.container), { kind: KIND.BOX, flags: FLAG.FREE, style: 4 });
    }
  const boat = (x, z, yaw, color) =>
    b.box(x, SEA + 0.35, z, 7.4, 1.5, 2.6, MAT.BOAT, color, { kind: KIND.BOAT, flags: FLAG.FREE, q: yawQ(yaw) });
  for (const px of [58, 96, 134])
    for (const [dx, dz] of [[-5.5, 7], [5.5, 10], [-5.5, 17], [5.5, 21]])
      if (rand() < 0.8) boat(px + dx, HARBOR.quayZ + dz, Math.PI / 2 + (rand() - 0.5) * 0.15, rand() < 0.5 ? [0.92, 0.92, 0.9] : b.pick(P.car));
  for (let n = 0; n < 5; n++) boat(-100 + n * 29 + rand() * 9, 116 + rand() * 30, rand() * 6.28, rand() < 0.5 ? [0.92, 0.92, 0.9] : b.pick(P.car));

  return {
    pieces: b.pieces,
    buildings: b.building + 1,
    resonance: Float32Array.from(b.resonance),
    terrain: makeTerrain(),
    parks, plazas, yards,
    lots: b.lots,
  };
}

function church(b, cx, cz) {
  const stone = [0.80, 0.74, 0.62];
  b.block({ x: cx + 2, z: cz, nx: 4, nz: 2, cw: 4, cd: 5, floors: 2, fh: 3.6, wall: MAT.STONE, color: stone, style: 2,
    pitched: true, roofColor: [0.28, 0.30, 0.36], trim: stone, resonance: 0.9 });
  // bell tower
  b.begin(1.35);
  const x = cx - 9.2, z = cz;
  let y = 0;
  for (let L = 0; L < 7; L++) {
    const h = 3.2;
    for (const [dx, dz, sx, sz, f] of [
      [0, -2.2, 5, 0.6, FACE.NZ], [0, 2.2, 5, 0.6, FACE.PZ], [-2.2, 0, 0.6, 3.78, FACE.NX], [2.2, 0, 0.6, 3.78, FACE.PX],
    ])
      b.box(x + dx, y + h / 2, z + dz, sx, h - 0.3, sz, MAT.STONE, stone, { level: L, flags: FLAG.VSUPPORT | FLAG.WALL, faces: f, style: L > 4 ? 2 : 3 });
    b.box(x, y + h - 0.15, z, 5.2, 0.28, 5.2, MAT.SLAB, [0.66, 0.60, 0.50], { level: L });
    y += h;
  }
  b.box(x, y + 3.4, z, 4.6, 6.8, 4.6, MAT.ROOFTILE, [0.24, 0.30, 0.34], { kind: KIND.CONE, level: 7 });
}

function warehouse(b, x, z, color) {
  b.block({ x, z, nx: 3, nz: 6, cw: 4.4, cd: 4, floors: 1, fh: 5.6, wall: MAT.METAL, color, style: 0, pitched: true,
    roofColor: [0.50, 0.52, 0.55], trim: [0.4, 0.42, 0.45], resonance: 0.8 + Math.abs(Math.sin(x)) * 0.6 });
}

function waterTower(b, x, z) {
  b.begin(1.3);
  const steel = [0.35, 0.36, 0.38];
  for (let L = 0; L < 4; L++)
    for (const dx of [-2.4, 2.4])
      for (const dz of [-2.4, 2.4])
        b.box(x + dx, 1.6 + L * 3.2, z + dz, 0.5, 3.16, 0.5, MAT.METAL, steel, { level: L, flags: FLAG.VSUPPORT });
  b.box(x, 13.0, z, 6, 0.36, 6, MAT.METAL, steel, { level: 4 });
  b.box(x, 16.0, z, 6.6, 5.6, 6.6, MAT.METAL, [0.62, 0.70, 0.74], { level: 5, kind: KIND.CYL });
  b.box(x, 19.6, z, 7.0, 1.6, 7.0, MAT.ROOFTILE, [0.45, 0.22, 0.16], { level: 6, kind: KIND.CONE });
}

function lighthouse(b, x, z) {
  b.begin(0.9);
  const g = terrainHeight(x, z);
  let y = g;
  for (let L = 0; L < 9; L++) {
    const d = 7.0 - L * 0.34;
    b.box(x, y + 1.2, z, d, 2.38, d, MAT.STONE, L % 2 ? [0.78, 0.10, 0.08] : [0.94, 0.92, 0.88], { level: L, kind: KIND.CYL, flags: FLAG.VSUPPORT, style: L === 0 ? 3 : 1 });
    y += 2.4;
  }
  b.box(x, y + 0.18, z, 5.4, 0.34, 5.4, MAT.SLAB, [0.2, 0.2, 0.22], { level: 9, kind: KIND.CYL });
  b.box(x, y + 1.46, z, 3.0, 2.2, 3.0, MAT.ROOFTOP, [1.0, 0.82, 0.30], { level: 10, kind: KIND.CYL, style: 5, flags: FLAG.VSUPPORT });
  b.box(x, y + 3.3, z, 3.8, 1.4, 3.8, MAT.ROOFTILE, [0.75, 0.10, 0.08], { level: 11, kind: KIND.CONE });
}

function crane(b, x, z) {
  b.begin(1.1);
  const yellow = [0.95, 0.68, 0.08];
  for (let L = 0; L < 7; L++)
    b.box(x, 1.7 + L * 3.4, z, 1.4, 3.36, 1.4, MAT.METAL, yellow, { level: L, flags: FLAG.VSUPPORT, style: 3 });
  const y = 7 * 3.4 + 0.6;
  b.box(x, y, z, 2.0, 1.1, 2.4, MAT.METAL, yellow, { level: 7, flags: FLAG.VSUPPORT, style: 3 });
  b.box(x, y + 0.1, z + 6.2, 0.9, 0.7, 9.8, MAT.METAL, yellow, { level: 7, style: 3 });
  b.box(x, y + 0.1, z + 15.6, 0.7, 0.6, 8.8, MAT.METAL, yellow, { level: 7, style: 3 });
  b.box(x, y + 0.1, z - 3.9, 1.0, 0.8, 5.2, MAT.METAL, yellow, { level: 7, style: 3 });
  b.box(x, y - 0.9, z - 5.2, 1.8, 1.1, 2.0, MAT.COLUMN, [0.4, 0.4, 0.42], { level: 7 });
}

function pier(b, x, z0, n) {
  b.begin(0.8);
  const wood = [0.44, 0.32, 0.20];
  for (let i = 0; i < n; i++) {
    const z = z0 + i * 3.4 + 1.7;
    const floor = terrainHeight(x, z);
    const top = -0.2;
    for (const dx of [-1.6, 1.6])
      b.box(x + dx, (floor + top) / 2, z, 0.5, top - floor, 0.5, MAT.WOOD, [0.3, 0.22, 0.14], { level: 0, flags: FLAG.VSUPPORT | FLAG.ANCHOR });
    b.box(x, top + 0.15, z, 4.2, 0.28, 3.36, MAT.WOOD, wood, { level: 1, style: 6 });
  }
}
