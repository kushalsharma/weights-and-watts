// Upright collision shapes (cylinders, rotated boxes, gable roofs) in a spatial hash.
// The same shapes serve as walls, floors and climbable surfaces.
const CELL = 8;

export function cylinder(x, z, r, y0, y1, climb = false) {
  return { kind: 'cyl', x, z, r, y0, y1, climb, reach: r };
}

// yaw follows three.js rotation.y; hw / hd are half extents along the local x / z axes.
export function box(x, z, hw, hd, yaw, y0, y1, climb = true, rise = 0) {
  return { kind: 'box', x, z, hw, hd, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1, climb, rise, reach: Math.hypot(hw, hd) };
}

const local = (k, px, pz) => {
  const dx = px - k.x, dz = pz - k.z;
  return [dx * k.c - dz * k.s, dx * k.s + dz * k.c];
};

// Height of the shape's upper surface above (px, pz), or null when outside its footprint.
export function topAt(k, px, pz, margin = 0) {
  if (k.kind === 'cyl') {
    const r = k.r + margin;
    return (px - k.x) ** 2 + (pz - k.z) ** 2 <= r * r ? k.y1 : null;
  }
  const [lx, lz] = local(k, px, pz);
  if (Math.abs(lx) > k.hw + margin || Math.abs(lz) > k.hd + margin) return null;
  if (!k.rise) return k.y1;
  return k.y1 + k.rise * Math.max(0, 1 - Math.abs(lx) / k.hw);
}

// If a circle overlaps the footprint, returns the pushed-out position and the surface normal.
export function pushOut(k, px, pz, radius) {
  if (k.kind === 'cyl') {
    const dx = px - k.x, dz = pz - k.z;
    const d = Math.hypot(dx, dz);
    const min = k.r + radius;
    if (d >= min) return null;
    const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
    return { x: k.x + nx * min, z: k.z + nz * min, nx, nz };
  }
  const [lx, lz] = local(k, px, pz);
  const cx = Math.max(-k.hw, Math.min(k.hw, lx));
  const cz = Math.max(-k.hd, Math.min(k.hd, lz));
  let ox = lx - cx, oz = lz - cz;
  const d = Math.hypot(ox, oz);
  let nlx, nlz, tx, tz;
  if (d > 1e-5) {
    if (d >= radius) return null;
    nlx = ox / d; nlz = oz / d;
    tx = cx + nlx * radius; tz = cz + nlz * radius;
  } else {
    // centre is inside: leave through the nearest face
    const ex = k.hw - Math.abs(lx), ez = k.hd - Math.abs(lz);
    if (ex < ez) {
      nlx = Math.sign(lx) || 1; nlz = 0;
      tx = nlx * (k.hw + radius); tz = lz;
    } else {
      nlx = 0; nlz = Math.sign(lz) || 1;
      tx = lx; tz = nlz * (k.hd + radius);
    }
  }
  return {
    x: k.x + tx * k.c + tz * k.s,
    z: k.z - tx * k.s + tz * k.c,
    nx: nlx * k.c + nlz * k.s,
    nz: -nlx * k.s + nlz * k.c,
  };
}

export class Colliders {
  constructor() {
    this.cells = new Map();
    this.stamp = 0;
    this.result = [];
  }

  add(k) {
    k.keys = [];
    const i0 = Math.floor((k.x - k.reach) / CELL), i1 = Math.floor((k.x + k.reach) / CELL);
    const j0 = Math.floor((k.z - k.reach) / CELL), j1 = Math.floor((k.z + k.reach) / CELL);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const key = i + ',' + j;
        let list = this.cells.get(key);
        if (!list) this.cells.set(key, (list = []));
        list.push(k);
        k.keys.push(key);
      }
    }
    return k;
  }

  remove(k) {
    for (const key of k.keys || []) {
      const list = this.cells.get(key);
      if (!list) continue;
      const at = list.indexOf(k);
      if (at >= 0) list.splice(at, 1);
      if (!list.length) this.cells.delete(key);
    }
    k.keys = [];
  }

  // All shapes near (x, z). The returned array is reused by the next call.
  query(x, z, r) {
    const out = this.result;
    out.length = 0;
    this.stamp++;
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
    const j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const list = this.cells.get(i + ',' + j);
        if (!list) continue;
        for (const k of list) {
          if (k.seen === this.stamp) continue;
          k.seen = this.stamp;
          out.push(k);
        }
      }
    }
    return out;
  }
}
