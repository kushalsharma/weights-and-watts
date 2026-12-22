// CPU-simulated smoke, dust, fire, spray and sparks, sorted back to front and drawn as lit sprites.
import * as THREE from 'three';
import * as F from './fx.glsl.js';
import { sampleH } from '../core/terrain.js';
import { rng } from '../core/math.js';

const N = 11000, BK = 2048;
export class Particles {
  constructor(R, height) {
    this.R = R; this.H = height; this.n = 0; const f = () => new Float32Array(N); for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'age', 'life', 's0', 's1', 'rot', 'rv', 'r', 'g', 'b', 'a', 'heat', 'hk', 'drag', 'buoy', 'er', 'kind', 'dep']) this[k] = f(); this.order = new Uint16Array(N); this.cnt = new Uint32Array(BK + 1); this.winds = [];
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); const ib = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.iA = ib('iA'); this.iB = ib('iB'); this.iC = ib('iC'); g.instanceCount = 0;
    this.u = { uPuffA: { value: R.puff.textures[0] }, uPuffB: { value: R.puff.textures[1] }, uDepth: R.fu.uDepth }; const m = R.mat(F.PART_VS, F.PART_FS, this.u, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); R.add(R.fxscene, g, m, 5); this.rand = rng(99);
  }
  get load() { return this.n / N; }
  add(kind, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, o) {
    if (this.n >= N) { if (Math.random() < 0.5) return; this.kill((Math.random() * this.n) | 0); } const i = this.n++; this.kind[i] = kind < 0 ? (Math.random() * 16) | 0 : kind; this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.age[i] = 0; this.life[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.r[i] = r; this.g[i] = g; this.b[i] = b; this.a[i] = a; this.rot[i] = Math.random() * 6.28; this.rv[i] = (Math.random() - 0.5) * (o?.spin ?? 0.5); this.heat[i] = o?.heat || 0; this.hk[i] = o?.cool ?? 1.6; this.drag[i] = o?.drag ?? 1.1; this.buoy[i] = o?.buoy ?? 0.2; this.er[i] = o?.er ?? 0;
  }
  kill(i) { const l = --this.n; if (i === l) return; for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'age', 'life', 's0', 's1', 'rot', 'rv', 'r', 'g', 'b', 'a', 'heat', 'hk', 'drag', 'buoy', 'er', 'kind']) this[k][i] = this[k][l]; }
  clear() { this.n = 0; }
  update(dt, wx, wz) {
    const { x, y, z, vx, vy, vz, age, life, drag, buoy, rot, rv, s0, kind, H } = this;
    for (let i = this.n - 1; i >= 0; i--) {
      age[i] += dt; if (age[i] >= life[i]) { this.kill(i); continue; } const pt = kind[i] >= 40, k = 1 - Math.exp(-drag[i] * dt), sh = pt ? 0 : Math.min(1, 0.35 + y[i] * 0.02);
      vx[i] += (wx * sh - vx[i]) * k; vz[i] += (wz * sh - vz[i]) * k; vy[i] += -vy[i] * k + buoy[i] * dt;
      for (const w of this.winds) { const dx = x[i] - w.x - w.fx(y[i]), dz = z[i] - w.z - w.fz(y[i]), d2 = dx * dx + dz * dz; if (d2 > 2500) continue; const d = Math.sqrt(d2) + 0.1, f = Math.min(1, dt * 2.6) * w.s * Math.min(1, 18 / d), v = 30 * Math.min(1, d / 6) * Math.min(1, 16 / d); vx[i] += (-dz / d * v - dx / d * 7 - vx[i]) * f; vz[i] += (dx / d * v - dz / d * 7 - vz[i]) * f; vy[i] += ((d < 14 ? 11 : 2) - vy[i]) * f * 0.8; }
      x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt; rot[i] += rv[i] * dt;
      if (y[i] < 14 && Math.abs(x[i]) < 190 && Math.abs(z[i]) < 190) { const g = Math.max(0, sampleH(H, x[i], z[i])) + (pt ? 0.03 : s0[i] * 0.35); if (y[i] < g) { y[i] = g; if (pt) { vy[i] = Math.abs(vy[i]) * 0.3; vx[i] *= 0.5; vz[i] *= 0.5; if (kind[i] === 41) age[i] = life[i]; } else if (vy[i] < 0) { const s = -vy[i] * 0.55, l = Math.hypot(vx[i], vz[i]) + 0.1; vx[i] += vx[i] / l * s; vz[i] += vz[i] / l * s; vy[i] = 0; } } }
    }
  }
  upload(cam) {
    const n = this.n, m = cam.matrixWorldInverse.elements, { x, y, z, dep, cnt, order } = this; cnt.fill(0); for (let i = 0; i < n; i++) { const d = -(m[2] * x[i] + m[6] * y[i] + m[10] * z[i] + m[14]), k = d <= 0 ? 0 : Math.min(BK - 1, (Math.log2(1 + d) * 200) | 0); dep[i] = k; cnt[BK - 1 - k]++; } let s = 0; for (let k = 0; k < BK; k++) { const c = cnt[k]; cnt[k] = s; s += c; } for (let i = 0; i < n; i++) order[cnt[BK - 1 - dep[i]]++] = i;
    const A = this.iA.array, B = this.iB.array, C = this.iC.array;
    for (let j = 0, o = 0; j < n; j++, o += 4) {
      const i = order[j], t = this.age[i] / this.life[i], pt = this.kind[i] >= 40, e = 1 - Math.pow(1 - t, 2.4); A[o] = x[i]; A[o + 1] = y[i]; A[o + 2] = z[i]; A[o + 3] = pt ? this.s0[i] : this.s0[i] + (this.s1[i] - this.s0[i]) * e; B[o] = this.rot[i]; B[o + 1] = this.kind[i]; B[o + 2] = pt ? Math.min(1, (1 - t) * 2) * this.a[i] : this.a[i] * Math.min(1, t * 11 + 0.12) * Math.pow(1 - t, 0.85); B[o + 3] = this.heat[i] * Math.max(0, 1 - t * this.hk[i]);
      if (pt) { C[o] = this.vx[i]; C[o + 1] = this.vy[i]; C[o + 2] = this.vz[i]; C[o + 3] = 0; } else { C[o] = this.r[i]; C[o + 1] = this.g[i]; C[o + 2] = this.b[i]; C[o + 3] = Math.min(0.92, this.er[i] + t * 0.62); }
    }
    for (const a of [this.iA, this.iB, this.iC]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } this.geo.instanceCount = n;
  }
}

const RN = 5200;
export class Rubble { // small rocks, glass splinters and wood that bounce on the ground
  constructor(R, height) {
    this.H = height; this.i = 0; this.max = 0; this.p = new Float32Array(RN * 3); this.v = new Float32Array(RN * 3); this.w = new Float32Array(RN); this.life = new Float32Array(RN); this.size = new Float32Array(RN); this.rest = new Uint8Array(RN); this.winds = []; const r = rng(5), c = [], pos = [], nor = []; for (let i = 0; i < 8; i++) c.push([(i & 1 ? 1 : -1) * (0.35 + r() * 0.25), (i & 2 ? 1 : -1) * (0.25 + r() * 0.2), (i & 4 ? 1 : -1) * (0.35 + r() * 0.25)]);
    for (const [a, b, d, e] of [[0, 1, 3, 2], [5, 4, 6, 7], [4, 0, 2, 6], [1, 5, 7, 3], [2, 3, 7, 6], [4, 5, 1, 0]]) for (const [i, j, k] of [[a, d, b], [a, e, d]]) { const A = new THREE.Vector3(...c[i]), B = new THREE.Vector3(...c[j]), C = new THREE.Vector3(...c[k]), n = B.clone().sub(A).cross(C.clone().sub(A)).normalize(), m = A.clone().add(B).add(C); if (n.dot(m) < 0) n.negate(); for (const q of [A, B, C]) { pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); } }
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aNor', new THREE.BufferAttribute(new Float32Array(nor), 3)); const ib = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(RN * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.iP = ib('iP'); this.iR = ib('iR'); this.iK = ib('iK'); g.instanceCount = 0; R.add(R.scene, g, R.mat(F.ROCK_VS, F.ROCK_FS, {}, { side: THREE.DoubleSide }), 4); R.add(R.sscene, g, R.mat(F.ROCK_VS, 'precision mediump float; void main(){}', {}, { colorWrite: false, side: THREE.DoubleSide }));
  }
  add(x, y, z, vx, vy, vz, size, r, g, b, glass = 0) { const i = this.i; this.i = (i + 1) % RN; this.max = Math.max(this.max, i + 1); this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.w[i] = (Math.random() - 0.5) * 16; this.life[i] = 16 + Math.random() * 14; this.size[i] = size; this.rest[i] = 0; this.iR.array.set([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() * 6], i * 4); this.iK.array.set([r, g, b, glass], i * 4); this.kDirty = true; }
  clear() { this.life.fill(0); this.max = 0; this.i = 0; this.geo.instanceCount = 0; }
  update(dt) {
    const { p, v, H } = this, P = this.iP.array, Q = this.iR.array;
    for (let i = 0; i < this.max; i++) {
      const o = i * 3, q = i * 4; if (this.life[i] <= 0) { P[q + 3] = 0; continue; } this.life[i] -= dt; let wake = false; for (const w of this.winds) { const dx = p[o] - w.x, dz = p[o + 2] - w.z, d = Math.hypot(dx, dz) + 0.1; if (d < 24) { const f = Math.min(1, dt * 1.6) * w.s; v[o] += (-dz / d * 26 - dx / d * 6 - v[o]) * f; v[o + 2] += (dx / d * 26 - dz / d * 6 - v[o + 2]) * f; v[o + 1] += (d < 13 ? 15 : 3) * f * 2.2; wake = true; } }
      if (wake) this.rest[i] = 0; if (!this.rest[i]) { v[o + 1] -= 9.8 * dt; p[o] += v[o] * dt; p[o + 1] += v[o + 1] * dt; p[o + 2] += v[o + 2] * dt; Q[q + 3] += this.w[i] * dt; const g = (Math.abs(p[o]) < 191 && Math.abs(p[o + 2]) < 191 ? sampleH(H, p[o], p[o + 2]) : 0) + this.size[i] * 0.25; if (p[o + 1] < g) { p[o + 1] = g; if (v[o + 1] < -1.6) { v[o + 1] *= -0.28; v[o] *= 0.55; v[o + 2] *= 0.55; this.w[i] *= 0.5; } else { v[o + 1] = 0; v[o] *= 0.8; v[o + 2] *= 0.8; this.w[i] = 0; if (Math.abs(v[o]) + Math.abs(v[o + 2]) < 0.25) this.rest[i] = 1; } } }
      P[q] = p[o]; P[q + 1] = p[o + 1]; P[q + 2] = p[o + 2]; P[q + 3] = this.size[i] * Math.min(1, this.life[i] * 0.6);
    }
    const n = this.max * 4; for (const a of [this.iP, this.iR]) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = n > 0; } if (this.kDirty) { this.iK.needsUpdate = true; this.kDirty = false; } this.geo.instanceCount = this.max;
  }
}
