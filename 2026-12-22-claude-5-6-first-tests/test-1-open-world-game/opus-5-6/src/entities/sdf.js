// Turns signed-distance sculptures into smooth skinned meshes (surface nets + distance weights).

const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** Rounded cone between two points. */
export const cone = (a, b, r1, r2 = r1) => { const [ax, ay, az] = a, bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az, l2 = bx * bx + by * by + bz * bz || 1e-9; return { f: (x, y, z) => { const px = x - ax, py = y - ay, pz = z - az, t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / l2)); return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (r1 + (r2 - r1) * t); }, b: [Math.min(ax, b[0]) - Math.max(r1, r2), Math.min(ay, b[1]) - Math.max(r1, r2), Math.min(az, b[2]) - Math.max(r1, r2), Math.max(ax, b[0]) + Math.max(r1, r2), Math.max(ay, b[1]) + Math.max(r1, r2), Math.max(az, b[2]) + Math.max(r1, r2)] }; };
/** Ellipsoid with optional rotation about x (radians). */
export const ell = (c, r, rx = 0) => { const cs = Math.cos(rx), sn = Math.sin(rx), m = Math.max(...r); return { f: (x, y, z) => { const px = x - c[0], qy = y - c[1], qz = z - c[2], py = cs * qy + sn * qz, pz = -sn * qy + cs * qz, k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]), k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2])); return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1; }, b: [c[0] - m, c[1] - m, c[2] - m, c[0] + m, c[1] + m, c[2] + m] }; };
export const box = (c, h, r = 0.01, ry = 0) => { const cs = Math.cos(ry), sn = Math.sin(ry), m = Math.hypot(h[0], h[2]) + r; return { f: (x, y, z) => { const ax = x - c[0], az = z - c[2], qx = Math.abs(cs * ax - sn * az) - h[0], qy = Math.abs(y - c[1]) - h[1], qz = Math.abs(sn * ax + cs * az) - h[2]; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r; }, b: [c[0] - m, c[1] - h[1] - r, c[2] - m, c[0] + m, c[1] + h[1] + r, c[2] + m] }; };
/** Ring around the y axis (optionally squashed). */
export const ring = (c, R, r, sz = 1, tilt = 0) => { const cs = Math.cos(tilt), sn = Math.sin(tilt); return { f: (x, y, z) => { const px = x - c[0], qy = y - c[1], qz = z - c[2], py = cs * qy + sn * qz, pz = (-sn * qy + cs * qz) / sz; return Math.hypot(Math.hypot(px, pz) - R, py) - r; }, b: [c[0] - R - r, c[1] - R - r, c[2] - R - r, c[0] + R + r, c[1] + R + r, c[2] + R + r] }; };

/**
 * parts: [{ s:[shapes], k: blend radius, slot, bones:[names], cut:[shapes], cell }]
 * bones: { name: { p:[x,y,z], parent, tip:[x,y,z] } }
 */
export function sculpt(parts, bones, cell = 0.014) {
  const names = Object.keys(bones), P = [], N = [], S = [], SI = [], SW = [], I = [];
  for (const part of parts) {
    const h = part.cell || cell, k = part.k ?? 0.03, sh = part.s, cut = part.cut || [], b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const s of sh) for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], s.b[i]); b[i + 3] = Math.max(b[i + 3], s.b[i + 3]); }
    const f = (x, y, z) => { let d = 1e9; for (const s of sh) d = smin(d, s.f(x, y, z), k); if (part.shell) d = Math.abs(d + part.shell) - part.shell; for (const c of cut) d = -smin(-d, c.f(x, y, z), part.ck ?? 0.01); return d; };
    const o = [b[0] - h * 2, b[1] - h * 2, b[2] - h * 2], n = [0, 1, 2].map((i) => Math.ceil((b[i + 3] - b[i]) / h) + 5), nx = n[0], ny = n[1], nz = n[2], g = new Float32Array(nx * ny * nz), B = 4, dg = Math.sqrt(3) * h * B;
    for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let L = 0; L < nx; L += B) {
      const c = f(o[0] + (L + B / 2) * h, o[1] + (J + B / 2) * h, o[2] + (K + B / 2) * h), far = Math.abs(c) > dg * 1.35; const k1 = Math.min(nz, K + B), j1 = Math.min(ny, J + B), i1 = Math.min(nx, L + B);
      for (let z = K; z < k1; z++) for (let y = J; y < j1; y++) for (let x = L; x < i1; x++) g[x + nx * (y + ny * z)] = far ? c : f(o[0] + x * h, o[1] + y * h, o[2] + z * h);
    }
    const vi = new Int32Array(nx * ny * nz).fill(-1), at = (x, y, z) => x + nx * (y + ny * z), allowed = part.bones.map((q) => [names.indexOf(q), bones[q]]);
    for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
      const i0 = at(x, y, z); let m = 0; const c = C8; for (let q = 0; q < 8; q++) { c[q] = g[i0 + (q & 1) + (q >> 1 & 1) * nx + (q >> 2) * nx * ny]; if (c[q] < 0) m |= 1 << q; } if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, e = 0; for (const [a, d] of EDGES) { if ((m >> a & 1) === (m >> d & 1)) continue; const t = c[a] / (c[a] - c[d]); sx += (a & 1) + ((d & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((d >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((d >> 2) - (a >> 2)) * t; e++; }
      const px = o[0] + (x + sx / e) * h, py = o[1] + (y + sy / e) * h, pz = o[2] + (z + sz / e) * h; vi[i0] = P.length / 3; P.push(px, py, pz); const q = h * 0.7; let gx = f(px + q, py, pz) - f(px - q, py, pz), gy = f(px, py + q, pz) - f(px, py - q, pz), gz = f(px, py, pz + q) - f(px, py, pz - q); const l = Math.hypot(gx, gy, gz) || 1; N.push(gx / l, gy / l, gz / l); S.push(part.slot);
      // weights fall off with distance to each allowed bone segment
      const w = allowed.map(([id, bn]) => { const a = bn.p, t = bn.tip, bx = t[0] - a[0], by = t[1] - a[1], bz = t[2] - a[2], l2 = bx * bx + by * by + bz * bz || 1e-9, u = Math.max(0, Math.min(1, ((px - a[0]) * bx + (py - a[1]) * by + (pz - a[2]) * bz) / l2)), d = Math.hypot(px - a[0] - bx * u, py - a[1] - by * u, pz - a[2] - bz * u); return [id, 1 / Math.pow(d + 0.012, part.sharp || 5)]; }).sort((a, b) => b[1] - a[1]).slice(0, 4); while (w.length < 4) w.push([0, 0]); const s = w.reduce((a, b) => a + b[1], 0); for (const [id, v] of w) { SI.push(id); SW.push(v / s); }
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const v = g[at(x, y, z)] < 0;
      if (v !== g[at(x + 1, y, z)] < 0) quad(vi[at(x, y - 1, z - 1)], vi[at(x, y, z - 1)], vi[at(x, y, z)], vi[at(x, y - 1, z)], !v);
      if (v !== g[at(x, y + 1, z)] < 0) quad(vi[at(x - 1, y, z - 1)], vi[at(x - 1, y, z)], vi[at(x, y, z)], vi[at(x, y, z - 1)], !v);
      if (v !== g[at(x, y, z + 1)] < 0) quad(vi[at(x - 1, y - 1, z)], vi[at(x, y - 1, z)], vi[at(x, y, z)], vi[at(x - 1, y, z)], !v);
    }
  }
const d = { pos: new Float32Array(P), nor: new Float32Array(N), slot: new Float32Array(S), si: new Uint16Array(SI), sw: new Float32Array(SW), idx: new Uint32Array(I) }; return d;
}
const C8 = new Float64Array(8), EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

