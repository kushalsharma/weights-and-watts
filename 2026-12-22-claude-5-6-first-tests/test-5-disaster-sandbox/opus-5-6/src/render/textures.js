// Every texture is computed here at start-up.
import * as THREE from 'three';
import { rng, clamp } from '../core/math.js';
import { ROADS, moleDist, plateau } from '../core/terrain.js';
import { noise2 } from '../core/math.js';

export function noiseTexture() { // 256 px, tiling. r = soft fbm, g = finer fbm
  const N = 256, d = new Uint8Array(N * N * 4), r = rng(3), L = [];
  const lattice = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y); let f = x - xi, g = y - yi; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const p = (i, j) => a[((j % n + n) % n) * n + ((i % n + n) % n)]; const A = p(xi, yi), B = p(xi + 1, yi), C = p(xi, yi + 1), D = p(xi + 1, yi + 1); return A + (B - A) * f + (C - A) * g + (A - B - C + D) * f * g; }; };
  for (const n of [4, 8, 16, 32, 64, 128]) L.push([n, lattice(n), lattice(n)]);
  const buf = [new Float32Array(N * N), new Float32Array(N * N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, b = 0, w = 0.5, wa = 0, v = 0.35, wb = 0; for (const [n, f, g] of L) { a += w * f(x / N * n, y / N * n); wa += w; w *= 0.55; if (n >= 8) { b += v * g(x / N * n, y / N * n); wb += v; v *= 0.8; } } buf[0][y * N + x] = a / wa; buf[1][y * N + x] = b / wb; }
  for (let c = 0; c < 2; c++) { let lo = 1, hi = 0; for (const v of buf[c]) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < N * N; i++) d[i * 4 + c] = clamp((buf[c][i] - lo) / (hi - lo), 0, 1) * 255; }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function volumeNoise() { // 48^3 tiling. r = value fbm, g = billowy cellular fbm
  const N = 48, d = new Uint8Array(N * N * N * 4), r = rng(11), cells = (n) => { const a = new Float32Array(n * n * n * 3); for (let i = 0; i < a.length; i++) a[i] = r(); return a; }, C = [[4, cells(4)], [8, cells(8)], [16, cells(16)]], V = [4, 8, 16].map((n) => { const a = new Float32Array(n ** 3); for (let i = 0; i < a.length; i++) a[i] = r(); return [n, a]; });
  const worley = ([n, a], x, y, z) => { const X = Math.floor(x * n), Y = Math.floor(y * n), Z = Math.floor(z * n); let m = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const p = (((Z + k + n) % n) * n + (Y + j + n) % n) * n + (X + i + n) % n, dx = X + i + a[p * 3] - x * n, dy = Y + j + a[p * 3 + 1] - y * n, dz = Z + k + a[p * 3 + 2] - z * n, q = dx * dx + dy * dy + dz * dz; if (q < m) m = q; } return 1 - Math.min(1, Math.sqrt(m)); };
  const value = ([n, a], x, y, z) => { x *= n; y *= n; z *= n; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let f = x - X, g = y - Y, h = z - Z; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); h = h * h * (3 - 2 * h); const p = (i, j, k) => a[(((Z + k) % n) * n + (Y + j) % n) * n + (X + i) % n], l = (u, v, t) => u + (v - u) * t; return l(l(l(p(0, 0, 0), p(1, 0, 0), f), l(p(0, 1, 0), p(1, 1, 0), f), g), l(l(p(0, 0, 1), p(1, 0, 1), f), l(p(0, 1, 1), p(1, 1, 1), f), g), h); };
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = ((z * N + y) * N + x) * 4, u = x / N, v = y / N, w = z / N; d[i] = clamp((value(V[0], u, v, w) * 0.5 + value(V[1], u, v, w) * 0.3 + value(V[2], u, v, w) * 0.2 - 0.2) * 1.65, 0, 1) * 255; d[i + 1] = clamp((worley(C[0], u, v, w) * 0.55 + worley(C[1], u, v, w) * 0.3 + worley(C[2], u, v, w) * 0.15 - 0.15) * 1.5, 0, 1) * 255; }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
export function splatTexture() { // r grass, g sand, b paving, a rock
  const N = 768, d = new Uint8Array(N * N * 4), S = 384 / N, inR = (x, z, a, b, c, e) => x > a && x < b && z > c && z < e;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * S - 192, z = (j + 0.5) * S - 192, k = (j * N + i) * 4, w = (noise2(x * 0.16, z * 0.16) - 0.5) * 5; let g = 1, s = 0, p = 0, r = 0;
    if (z > 46.8) { g = 0; s = 1; } else if (inR(x, z, ROADS.xs[0], ROADS.xs[5], ROADS.zs[0], 47)) { g = 0; p = 1; }
    if (inR(x, z, -49, -23, -21, 1)) { p = z < -5 && x > -48 ? 0.35 : 0; g = 1 - p; } if (inR(x, z, 95, 134, -28, 51) || inR(x, z, 45, 134, 34, 51)) { g = 0; s = 0; p = 1; } if (z > 34 && z < 46.8 && x > -132 && x <= 48) { g = 0; p = 1; s = 0; }
    if (x > 85 && x < 150 && z > 40 && moleDist(x, z) < 13 + w * 0.3) { g = 0; s = 0; const c = moleDist(x, z) < 3.3; p = c ? 1 : 0; r = c ? 0 : 1; } if (z <= 46.8 && Math.abs(x) > 136 + w && z > 34 + w) { g = 0; s = 1; p = 0; }
    d[k] = g * 255; d[k + 1] = s * 255; d[k + 2] = p * 255; d[k + 3] = r * 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; void plateau; return t;
}
