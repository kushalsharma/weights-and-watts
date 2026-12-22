// Collision against everything solid: terrain, trunks, boulders and buildings, all as distance fields.
import { TREE_TRUNK, ROCK0, TREE_H } from './flora.js';
export class Colliders {
  constructor(terrain, forest) { this.t = terrain; this.f = forest; this.sets = new Map(); this.near = []; this.gx = 1e9; this.n = [0, 1, 0]; }
  /** list: [{t:'b',x,y,z,hx,hy,hz,yaw,pitch}|{t:'c',x,z,y0,y1,r}] in world metres; clim=false forbids climbing. */
  add(id, x, z, r, list) { for (const c of list) { if (c.t === 'b') { const cy = Math.cos(c.yaw || 0), sy = Math.sin(c.yaw || 0), cp = Math.cos(c.pitch || 0), sp = Math.sin(c.pitch || 0); c.m = [cy, 0, -sy, sy * sp, cp, cy * sp, sy * cp, -sp, cy * cp]; c.R = Math.hypot(c.hx, c.hz) + (c.pitch ? c.hy : 0); } else c.R = c.r ?? Math.max(c.rx, c.rz); } this.sets.set(id, { x, z, r, list }); this.gx = 1e9; }
  remove(id) { this.sets.delete(id); this.gx = 1e9; }
  gather(x, z) {
    if (Math.hypot(x - this.gx, z - this.gz) < 1.5 && this.age++ < 30) return this.near; this.gx = x; this.gz = z; this.age = 0; const o = this.near; o.length = 0; const R = 5;
    for (const s of this.sets.values()) if (Math.abs(s.x - x) < s.r + R && Math.abs(s.z - z) < s.r + R) for (const c of s.list) if (Math.abs(c.x - x) < c.R + R && Math.abs(c.z - z) < c.R + R) o.push(c);
    this.f.query(x, z, R + 2, (t) => { if (t.c) { o.push(t.c); return; } if (t.k < ROCK0) t.c = { t: 'c', x: t.x, z: t.z, y0: t.y - 1, y1: t.y + TREE_H[t.k] * t.s * 0.62, r: TREE_TRUNK[t.k] * t.s, tree: true }; else { const h = this.f.half[t.k - ROCK0], c = Math.cos(t.r), s = Math.sin(t.r); t.c = { t: 'e', x: t.x, y: t.y, z: t.z, rx: h[0] * t.s * 0.95, ry: h[1] * t.s * 0.95, rz: h[2] * t.s * 0.95, c, s, R: t.s * 1.4, rock: true }; } if (t.c.R === undefined) t.c.R = t.c.r; o.push(t.c); });
    return o;
  }
  /** Signed distance to one collider; writes the outward normal to this.n. */
  dist(c, px, py, pz) {
    const n = this.n;
    if (c.t === 'c') { const dx = px - c.x, dz = pz - c.z, l = Math.hypot(dx, dz) || 1e-6, a = l - c.r, b = Math.max(py - c.y1, c.y0 - py), sg = py > c.y1 ? 1 : -1; if (a > 0 && b > 0) { const d = Math.hypot(a, b); n[0] = dx / l * a / d; n[1] = sg * b / d; n[2] = dz / l * a / d; return d; } if (a > b) { n[0] = dx / l; n[1] = 0; n[2] = dz / l; return a; } n[0] = 0; n[1] = sg; n[2] = 0; return b; }
    if (c.t === 'e') { const dx = px - c.x, dy = py - c.y, dz = pz - c.z, x = c.c * dx - c.s * dz, z = c.s * dx + c.c * dz, a = x / c.rx, b = dy / c.ry, e = z / c.rz, k0 = Math.hypot(a, b, e) || 1e-6, gx = a / c.rx, gy = b / c.ry, gz = e / c.rz, k1 = Math.hypot(gx, gy, gz) || 1e-6; const nx = gx / k1, nz = gz / k1; n[0] = c.c * nx + c.s * nz; n[1] = gy / k1; n[2] = -c.s * nx + c.c * nz; return k0 * (k0 - 1) / k1; }
    const m = c.m, dx = px - c.x, dy = py - c.y, dz = pz - c.z, x = m[0] * dx + m[1] * dy + m[2] * dz, y = m[3] * dx + m[4] * dy + m[5] * dz, z = m[6] * dx + m[7] * dy + m[8] * dz, qx = Math.abs(x) - c.hx, qy = Math.abs(y) - c.hy, qz = Math.abs(z) - c.hz; let a, b, e, d;
    if (qx > 0 || qy > 0 || qz > 0) { a = Math.max(qx, 0) * Math.sign(x); b = Math.max(qy, 0) * Math.sign(y); e = Math.max(qz, 0) * Math.sign(z); d = Math.hypot(a, b, e) || 1e-6; a /= d; b /= d; e /= d; } else { d = Math.max(qx, qy, qz); a = b = e = 0; if (d === qx) a = Math.sign(x) || 1; else if (d === qy) b = Math.sign(y) || 1; else e = Math.sign(z) || 1; }
    n[0] = m[0] * a + m[3] * b + m[6] * e; n[1] = m[1] * a + m[4] * b + m[7] * e; n[2] = m[2] * a + m[5] * b + m[8] * e; return d;
  }
  /** Highest walkable surface at (x,z) not above yMax. Sets this.floorC to the collider or null. */
  floor(x, z, yMax) {
    let h = this.t.height(x, z); this.floorC = null;
    for (const c of this.gather(x, z)) {
      let y = -1e9;
      if (c.t === 'c') { if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r && !c.tree) y = c.y1; }
      else if (c.t === 'e') { const dx = x - c.x, dz = z - c.z, a = (c.c * dx - c.s * dz) / c.rx, b = (c.s * dx + c.c * dz) / c.rz, k = 1 - a * a - b * b; if (k > 0) y = c.y + c.ry * Math.sqrt(k); }
      else { const m = c.m; let lo = -1e9, hi = 1e9, ok = true; const o = [m[0] * (x - c.x) - m[1] * c.y + m[2] * (z - c.z), m[3] * (x - c.x) - m[4] * c.y + m[5] * (z - c.z), m[6] * (x - c.x) - m[7] * c.y + m[8] * (z - c.z)], d = [m[1], m[4], m[7]], hh = [c.hx, c.hy, c.hz]; for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-6) { if (Math.abs(o[i]) > hh[i]) ok = false; } else { const a = (-hh[i] - o[i]) / d[i], b = (hh[i] - o[i]) / d[i]; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b)); } } if (ok && lo < hi) y = hi; }
      if (y > h && y <= yMax) { h = y; this.floorC = c; }
    }
    return h;
  }
  /** Nearest surface to a point: distance and normal (out). Skips trees when noTree. */
  surface(x, y, z, out) {
    const t = this.t, h = t.height(x, z); t.normal(x, z, out, 0.7); let d = (y - h) * out.y; this.surfC = null;
    for (const c of this.gather(x, z)) { if (c.noClimb) continue; const e = this.dist(c, x, y, z); if (e < d) { d = e; out.set(this.n[0], this.n[1], this.n[2]); this.surfC = c; } }
    return d;
  }
  /** Pushes a sphere out of colliders. p: {x,y,z}. Returns true if touched. */
  push(p, dy, r, onHit) { let hit = false; for (const c of this.gather(p.x, p.z)) { const d = this.dist(c, p.x, p.y + dy, p.z); if (d < r) { const n = this.n, k = r - d; p.x += n[0] * k; p.z += n[2] * k; if (Math.abs(n[1]) > 0.3) p.y += n[1] * k; hit = true; if (onHit) onHit(n, c); } } return hit; }
  /** First blocked fraction along a segment, for the camera. */
  sweep(ax, ay, az, bx, by, bz, r) {
    const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(L / 0.25); const save = [this.gx, this.gz]; for (let i = 1; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t; if (y < this.t.height(x, z) + r) return Math.max(0, (i - 1) / n); for (const c of this.near) { if (c.tree && c.r < 0.6) continue; if (this.dist(c, x, y, z) < r) return Math.max(0, (i - 1) / n); } } return 1;
  }
}
