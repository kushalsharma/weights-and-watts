// Collects geometry, pre-fractured shards, structural parts and bonds.
//   shard = smallest piece that can move on its own (one transform on the GPU)
//   part  = structural element (slab tile, wall panel, column...) made of 1-6 shards
//   bond  = connection between two parts; buildings fall apart by losing bonds
import { ShapeUtils } from 'three';
import { qrot } from '../core/math.js';
import { MAT, KIND } from '../core/config.js';

const FACES = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
export const SIDE = [
  { U: [1, 0, 0], V: [0, 1, 0], N: [0, 0, 1] }, { U: [0, 0, -1], V: [0, 1, 0], N: [1, 0, 0] },
  { U: [-1, 0, 0], V: [0, 1, 0], N: [0, 0, -1] }, { U: [0, 0, 1], V: [0, 1, 0], N: [-1, 0, 0] },
];
export const UP = { U: [1, 0, 0], V: [0, 0, -1], N: [0, 1, 0] };

export class Builder {
  constructor(rand) {
    this.rand = rand; this.cap = 1 << 18; this.nv = 0; this.icap = 1 << 19; this.ni = 0;
    this.pos = new Float32Array(this.cap * 3); this.nor = new Int8Array(this.cap * 4); this.uv = new Float32Array(this.cap * 2);
    this.col = new Uint8Array(this.cap * 4); this.mat = new Uint8Array(this.cap * 4); this.sid = new Uint32Array(this.cap); this.idx = new Uint32Array(this.icap);
    this.parts = []; this.shards = []; this.bonds = []; this.buildings = []; this.solid = true; this.o = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.cur = null; this.sh = null;
  }
  grow() {
    this.cap *= 2; const g = (a, n, T) => { const b = new T(this.cap * n); b.set(a); return b; };
    this.pos = g(this.pos, 3, Float32Array); this.nor = g(this.nor, 4, Int8Array); this.uv = g(this.uv, 2, Float32Array); this.col = g(this.col, 4, Uint8Array); this.mat = g(this.mat, 4, Uint8Array); this.sid = g(this.sid, 1, Uint32Array);
  }
  frame(o, q) { this.endShard(); this.o = o; this.q = q; }
  building(info) { this.endPart(); this.bld = { id: this.buildings.length, p0: this.parts.length, ...info }; this.buildings.push(this.bld); return this.bld; }
  part(kind, o = {}) {
    this.endPart();
    this.cur = { id: this.parts.length, kind, b: this.bld.id, s: 0, rho: 2.3, fill: 1, tough: 1, anchor: false, boxes: null, s0: this.shards.length, q: this.q, o: this.o, ...o };
    this.parts.push(this.cur); return this.cur;
  }
  shard() { this.endShard(); this.sh = { id: this.shards.length, part: this.cur.id, v0: this.nv, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], seed: (this.rand() * 255) | 0 }; return this.sh; }
  endShard() {
    const s = this.sh; if (!s) return; this.sh = null;
    if (s.lo[0] > s.hi[0]) { for (let i = s.v0; i < this.nv; i++) for (let k = 0; k < 3; k++) { s.lo[k] = Math.min(s.lo[k], this.pos[i * 3 + k]); s.hi[k] = Math.max(s.hi[k], this.pos[i * 3 + k]); } }
    const c = [(s.lo[0] + s.hi[0]) / 2, (s.lo[1] + s.hi[1]) / 2, (s.lo[2] + s.hi[2]) / 2], q = this.q;
    s.lc = c; s.h = [(s.hi[0] - s.lo[0]) / 2, (s.hi[1] - s.lo[1]) / 2, (s.hi[2] - s.lo[2]) / 2];
    const w = qrot(q, c); s.c = [w[0] + this.o[0], w[1] + this.o[1], w[2] + this.o[2]];
    const id = q[0] === 0 && q[1] === 0 && q[2] === 0;
    for (let i = s.v0; i < this.nv; i++) {
      const p = [this.pos[i * 3] - c[0], this.pos[i * 3 + 1] - c[1], this.pos[i * 3 + 2] - c[2]], r = id ? p : qrot(q, p);
      this.pos[i * 3] = r[0]; this.pos[i * 3 + 1] = r[1]; this.pos[i * 3 + 2] = r[2];
      if (!id) { const n = qrot(q, [this.nor[i * 4] / 127, this.nor[i * 4 + 1] / 127, this.nor[i * 4 + 2] / 127]); for (let k = 0; k < 3; k++) this.nor[i * 4 + k] = Math.round(n[k] * 127); }
      this.sid[i] = s.id;
    }
    this.shards.push(s);
  }
  endPart() {
    this.endShard(); const p = this.cur; if (!p) return; this.cur = null; p.n = this.shards.length - p.s0;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let vol = 0;
    for (let i = p.s0; i < this.shards.length; i++) { const s = this.shards[i]; vol += 8 * s.h[0] * s.h[1] * s.h[2]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], s.lc[k] - s.h[k]); hi[k] = Math.max(hi[k], s.lc[k] + s.h[k]); } }
    if (!p.boxes) p.boxes = [[(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2]];
    const lc = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], w = qrot(p.q, lc);
    p.lc = lc; p.c = [w[0] + p.o[0], w[1] + p.o[1], w[2] + p.o[2]]; p.mass = p.mass || Math.max(60, vol * p.rho * 1000 * p.fill);
  }
  bond(a, b, strength, type = 1) { if (a && b) this.bonds.push([a.id, b.id, strength, type]); }

  // --- primitives, in the current frame ---
  v(x, y, z, nx, ny, nz, u, v, c, m, p1 = 0, p2 = 0) {
    if (this.nv >= this.cap) this.grow();
    const i = this.nv++; this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.nor[i * 4] = Math.round(nx * 127); this.nor[i * 4 + 1] = Math.round(ny * 127); this.nor[i * 4 + 2] = Math.round(nz * 127);
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v; this.col[i * 4] = c[0]; this.col[i * 4 + 1] = c[1]; this.col[i * 4 + 2] = c[2]; this.col[i * 4 + 3] = c[3] ?? 255;
    this.mat[i * 4] = m; this.mat[i * 4 + 1] = p1; this.mat[i * 4 + 2] = p2; this.mat[i * 4 + 3] = this.sh.seed;
    if (this.solid) { const s = this.sh; if (x < s.lo[0]) s.lo[0] = x; if (y < s.lo[1]) s.lo[1] = y; if (z < s.lo[2]) s.lo[2] = z; if (x > s.hi[0]) s.hi[0] = x; if (y > s.hi[1]) s.hi[1] = y; if (z > s.hi[2]) s.hi[2] = z; }
    return i;
  }
  tri(a, b, c) { if (this.ni + 3 > this.icap) { this.icap *= 2; const n = new Uint32Array(this.icap); n.set(this.idx); this.idx = n; } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  quad(p0, p1, p2, p3, c, m, uv, p1_ = 0, p2_ = 0) {
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2], bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const lu = Math.hypot(ax, ay, az), lv = Math.hypot(bx, by, bz), t = uv || [0, 0, lu, 0, lu, lv, 0, lv];
    const i = this.v(...p0, nx, ny, nz, t[0], t[1], c, m, p1_, p2_); this.v(...p1, nx, ny, nz, t[2], t[3], c, m, p1_, p2_); this.v(...p2, nx, ny, nz, t[4], t[5], c, m, p1_, p2_); this.v(...p3, nx, ny, nz, t[6], t[7], c, m, p1_, p2_);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
  }
  // mask bits: +z +x -z -x +y -y
  box(x0, y0, z0, x1, y1, z1, c, m, mask = 63, p1 = 0) {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];
    for (let f = 0; f < 6; f++) {
      if (!(mask & (1 << f))) continue; const N = FACES[f], U = f < 4 ? SIDE[f].U : f === 4 ? [1, 0, 0] : [1, 0, 0], V = f < 4 ? [0, 1, 0] : f === 4 ? [0, 0, -1] : [0, 0, 1];
      const hu = Math.abs(U[0]) * h[0] + Math.abs(U[1]) * h[1] + Math.abs(U[2]) * h[2], hv = Math.abs(V[0]) * h[0] + Math.abs(V[1]) * h[1] + Math.abs(V[2]) * h[2], hn = Math.abs(N[0]) * h[0] + Math.abs(N[1]) * h[1] + Math.abs(N[2]) * h[2];
      const P = (a, b) => this.v(cx + N[0] * hn + U[0] * hu * a + V[0] * hv * b, cy + N[1] * hn + U[1] * hu * a + V[1] * hv * b, cz + N[2] * hn + U[2] * hu * a + V[2] * hv * b, N[0], N[1], N[2], hu * a, hv * b, c, m, p1);
      const i = P(-1, -1); P(1, -1); P(1, 1); P(-1, 1); this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
    }
  }
  // Extrudes a CCW polygon living in plane (o,U,V,N) from depth d0 to d1.
  prism(poly, pl, o, d0, d1, front, back, side, uvo = [0, 0], reveal = null) {
    const n = poly.length, { U, V, N } = pl, P = (p, d) => [o[0] + U[0] * p[0] + V[0] * p[1] + N[0] * d, o[1] + U[1] * p[0] + V[1] * p[1] + N[1] * d, o[2] + U[2] * p[0] + V[2] * p[1] + N[2] * d];
    let tris = null, convex = true;
    for (let i = 0; i < n && convex; i++) { const a = poly[i], b = poly[(i + 1) % n], c = poly[(i + 2) % n]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-7) convex = false; }
    if (!convex) tris = ShapeUtils.triangulateShape(poly.map((p) => ({ x: p[0], y: p[1], equals(q) { return q.x === this.x && q.y === this.y; } })), []);
    for (const [d, s, st] of [[d1, 1, front], [d0, -1, back]]) {
      if (!st) continue; const i0 = this.nv;
      for (const p of poly) { const w = P(p, d); this.v(w[0], w[1], w[2], N[0] * s, N[1] * s, N[2] * s, p[0] + uvo[0], p[1] + uvo[1], st.c, st.m, st.p1 || 0); }
      if (tris) for (const t of tris) s > 0 ? this.tri(i0 + t[0], i0 + t[1], i0 + t[2]) : this.tri(i0 + t[0], i0 + t[2], i0 + t[1]);
      else for (let k = 1; k < n - 1; k++) s > 0 ? this.tri(i0, i0 + k, i0 + k + 1) : this.tri(i0, i0 + k + 1, i0 + k);
    }
    for (let k = 0; k < n; k++) {
      const a = poly[k], b = poly[(k + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey); if (l < 1e-5) continue;
      const nu = ey / l, nv = -ex / l, nx = U[0] * nu + V[0] * nv, ny = U[1] * nu + V[1] * nv, nz = U[2] * nu + V[2] * nv, st = reveal && reveal(a, b) ? front : side;
      if (!st) continue;
      const p0 = P(a, d0), p1 = P(b, d0), p2 = P(b, d1), p3 = P(a, d1), i = this.v(...p0, nx, ny, nz, 0, 0, st.c, st.m, st.p1 || 0);
      this.v(...p1, nx, ny, nz, l, 0, st.c, st.m, st.p1 || 0); this.v(...p2, nx, ny, nz, l, d1 - d0, st.c, st.m, st.p1 || 0); this.v(...p3, nx, ny, nz, 0, d1 - d0, st.c, st.m, st.p1 || 0);
      this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
    }
  }
  // Vertical (axis = y) tapered cylinder, or along x / z.
  cyl(cx, cy, cz, r0, r1, len, seg, c, m, { axis = 'y', caps = 3, a0 = 0, a1 = Math.PI * 2, p1 = 0 } = {}) {
    const M = axis === 'y' ? (x, y, z) => [cx + x, cy + y, cz + z] : axis === 'x' ? (x, y, z) => [cx + y, cy + x, cz - z] : (x, y, z) => [cx + x, cy - z, cz + y];
    const D = axis === 'y' ? (x, y, z) => [x, y, z] : axis === 'x' ? (x, y, z) => [y, x, -z] : (x, y, z) => [x, -z, y], i0 = this.nv, sl = (r0 - r1) / len;
    for (let k = 0; k <= seg; k++) { const a = a0 + (a1 - a0) * k / seg, s = Math.sin(a), q = Math.cos(a), il = 1 / Math.hypot(1, sl), n = D(q * il, sl * il, -s * il), p = M(q * r0, 0, -s * r0), t = M(q * r1, len, -s * r1), u = (a - a0) * Math.max(r0, r1); this.v(...p, ...n, u, 0, c, m, p1); this.v(...t, ...n, u, len, c, m, p1); }
    for (let k = 0; k < seg; k++) { const i = i0 + k * 2; this.tri(i, i + 2, i + 3); this.tri(i, i + 3, i + 1); }
    for (const [bit, r, y, s] of [[1, r1, len, 1], [2, r0, 0, -1]]) {
      if (!(caps & bit) || r < 0.01) continue; const n = D(0, s, 0), ce = this.v(...M(0, y, 0), ...n, 0, 0, c, m, p1), f = this.nv;
      for (let k = 0; k <= seg; k++) { const a = a0 + (a1 - a0) * k / seg; this.v(...M(Math.cos(a) * r, y, -Math.sin(a) * r), ...n, Math.cos(a) * r, Math.sin(a) * r, c, m, p1); }
      for (let k = 0; k < seg; k++) s > 0 ? this.tri(ce, f + k, f + k + 1) : this.tri(ce, f + k + 1, f + k);
    }
  }
  bar(a, b, r, c, m) { // thin square rod between two points
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, n = d.map((x) => x / l), t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]; const ul = Math.hypot(...u); u = u.map((x) => x / ul); const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const K = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => [(u[0] * p + w[0] * q) * r, (u[1] * p + w[1] * q) * r, (u[2] * p + w[2] * q) * r]);
    for (let k = 0; k < 4; k++) { const p = K[k], q = K[(k + 1) % 4]; this.quad([a[0] + p[0], a[1] + p[1], a[2] + p[2]], [a[0] + q[0], a[1] + q[1], a[2] + q[2]], [b[0] + q[0], b[1] + q[1], b[2] + q[2]], [b[0] + p[0], b[1] + p[1], b[2] + p[2]], c, m); }
  }

  // --- fracture patterns ---
  jag(a, b, amp) { const t = 0.35 + this.rand() * 0.3, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, k = (this.rand() - 0.5) * 2 * Math.min(amp, l * 0.22); return [a[0] + dx * t - dy / l * k, a[1] + dy * t + dx / l * k]; }
  // Cuts a rectangle into four pieces with ragged cracks.
  crackRect(W, H) {
    const r = this.rand, j = (d) => (r() - 0.5) * d, p = [W / 2 + j(W * 0.24), H / 2 + j(H * 0.24)], L = [0, H / 2 + j(H * 0.3)], R = [W, H / 2 + j(H * 0.3)], B = [W / 2 + j(W * 0.3), 0], T = [W / 2 + j(W * 0.3), H], am = Math.min(W, H) * 0.12;
    const l = this.jag(L, p, am), q = this.jag(R, p, am), b = this.jag(B, p, am), t = this.jag(T, p, am);
    return [[[0, 0], B, b, p, l, L], [B, [W, 0], R, q, p, b], [R, [W, H], T, t, p, q], [T, [0, H], L, l, p, t]];
  }
  // Wall panel with a row of openings: cracks run from the window corners, as they do in real masonry.
  crackWall(W, H, wins, v0, v1) {
    if (!wins.length) return this.crackRect(W, H);
    const r = this.rand, out = [], bottom = v0 > 0.05, j = (d) => (r() - 0.5) * d, mid = wins[Math.floor(r() * wins.length)], um = mid[0] + (mid[1] - mid[0]) * (0.3 + 0.4 * r());
    const piers = []; let a = 0; for (const w of wins) { piers.push([a, w[0]]); a = w[1]; } piers.push([a, W]);
    const lowT = [], upB = [];
    piers.forEach(([p, q], i) => {
      const e0 = i === 0, e1 = i === piers.length - 1, tp = [p, v1 + (e0 ? j(0.3) : 0)], tq = [q, v1 + (e1 ? j(0.3) : 0)], bp = [p, v0 + (e0 && bottom ? j(0.3) : 0)], bq = [q, v0 + (e1 && bottom ? j(0.3) : 0)];
      const t = [tp, this.jag(tp, tq, 0.16), tq], b = bottom ? [bp, this.jag(bp, bq, 0.16), bq] : [[p, 0], [q, 0]];
      lowT.push(...t); upB.push(...b); if (q - p > 0.03) out.push([...b, ...t.slice().reverse()]);
    });
    const tT = [um + j(0.7), H], tb = [um, v1], tm = this.jag(tb, tT, 0.15);
    out.push([...lowT.filter((p) => p[0] < um), tb, tm, tT, [0, H]]); out.push([tb, ...lowT.filter((p) => p[0] > um), [W, H], tT, tm]);
    if (bottom) { const bB = [um + j(0.7), 0], bt = [um, v0], bm = this.jag(bB, bt, 0.15); out.push([[0, 0], bB, bm, bt, ...upB.filter((p) => p[0] < um).reverse()]); out.push([bB, [W, 0], ...upB.filter((p) => p[0] > um).reverse(), bt, bm]); }
    return out;
  }
  finish() {
    this.endPart(); const n = this.nv;
    for (const b of this.buildings) b.p1 = this.parts.length; for (let i = 0; i < this.buildings.length - 1; i++) this.buildings[i].p1 = this.buildings[i + 1].p0;
    return { pos: this.pos.slice(0, n * 3), nor: this.nor.slice(0, n * 4), uv: this.uv.slice(0, n * 2), col: this.col.slice(0, n * 4), mat: this.mat.slice(0, n * 4), sid: this.sid.slice(0, n), idx: this.idx.slice(0, this.ni) };
  }
}
export { MAT, KIND };
