// Shallow-water equations on a 256 x 256 staggered grid (momentum-conserving upwind scheme with wetting and drying).
import { WN as N, WCELL as DX, HALF, STEP, GRAV as G, Ring } from '../core/config.js';
import { sampleH } from '../core/terrain.js';
import { clamp, smooth, noise2 } from '../core/math.js';
import { incoming, WAVE_C } from '../core/paths.js';

let H, solid, ring, ctl, simT = 0, stepN = 0, calm = true, quiet = 0, waves = [], ms = 0, draining = 0, dirtyOut = true;
const S = N * N, b = new Float32Array(S), h = new Float32Array(S), u = new Float32Array(S), w = new Float32Array(S), qx = new Float32Array(S + 1), qz = new Float32Array(S + N), un = new Float32Array(S), wn = new Float32Array(S), foam = new Float32Array(S), foam2 = new Float32Array(S), wet = new Float32Array(S);
const EPS = 0.012; let edge = [];

function bed() { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) b[j * N + i] = sampleH(H, (i + 0.5) * DX - HALF, (j + 0.5) * DX - HALF); }
function rest() { bed(); for (let c = 0; c < S; c++) { h[c] = Math.max(0, -b[c]); u[c] = w[c] = foam[c] = 0; wet[c] = 0; } for (let j = 0; j < 128; j++) for (let i = 0; i < N; i++) h[j * N + i] = 0; }
function findEdge() { edge = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const d = Math.min(i, N - 1 - i, N - 1 - j); if (d < 5 && b[j * N + i] < -0.6 && j > 150) edge.push(j * N + i, 1 - d / 5); } }

function step(dt) {
  const t0 = performance.now(), k = dt / DX; let vmax = 0;
  // Sea boundary: follow the incoming wave, absorb what comes back.
  if (waves.length || !calm) for (let e = 0; e < edge.length; e += 2) {
    const c = edge[e], a = edge[e + 1], x = (c % N + 0.5) * DX - HALF, z = ((c / N | 0) + 0.5) * DX - HALF; let eta = 0, uu = 0, ww = 0; for (const T of waves) { const q = incoming(T, x, z, simT); eta += q; const v = q * 0.62; uu += T.dx * v; ww += T.dz * v; }
    const tgt = Math.max(0, eta - b[c]); h[c] += (tgt - h[c]) * a * 0.5; u[c] += (uu - u[c]) * a * 0.35; w[c] += (ww - w[c]) * a * 0.35;
  }
  // Face fluxes with upwind depth above the higher bed of the two cells.
  for (let j = 0; j < N; j++) for (let i = 0, c = j * N; i < N; i++, c++) {
    if (i) { const l = c - 1, m = b[l] > b[c] ? b[l] : b[c], v = u[c]; let f = 0; if (h[l] > EPS || h[c] > EPS) { const d = (v > 0 ? h[l] + b[l] : v < 0 ? h[c] + b[c] : Math.max(h[l] + b[l], h[c] + b[c])) - m; f = d > 0 ? Math.min(d, v > 0 ? h[l] : h[c]) * v : 0; } qx[c] = f; } else qx[c] = 0;
    if (j) { const l = c - N, m = b[l] > b[c] ? b[l] : b[c], v = w[c]; let f = 0; if (h[l] > EPS || h[c] > EPS) { const d = (v > 0 ? h[l] + b[l] : v < 0 ? h[c] + b[c] : Math.max(h[l] + b[l], h[c] + b[c])) - m; f = d > 0 ? Math.min(d, v > 0 ? h[l] : h[c]) * v : 0; } qz[c] = f; } else qz[c] = 0;
  }
  // Continuity. Outflow is limited so a cell can never give away more water than it holds.
  for (let j = 0; j < N; j++) for (let i = 0, c = j * N; i < N; i++, c++) {
    const r = i < N - 1 ? qx[c + 1] : 0, d = j < N - 1 ? qz[c + N] : 0, out = (qx[c] < 0 ? -qx[c] : 0) + (r > 0 ? r : 0) + (qz[c] < 0 ? -qz[c] : 0) + (d > 0 ? d : 0);
    if (out * k > h[c] && out > 0) { const s = h[c] / (out * k); if (qx[c] < 0) qx[c] *= s; if (r > 0) qx[c + 1] *= s; if (qz[c] < 0) qz[c] *= s; if (d > 0) qz[c + N] *= s; }
  }
  for (let j = 0; j < N; j++) for (let i = 0, c = j * N; i < N; i++, c++) { const v = h[c] - k * ((i < N - 1 ? qx[c + 1] : 0) - qx[c] + (j < N - 1 ? qz[c + N] : 0) - qz[c]); h[c] = v > 0 ? v : 0; }
  // Momentum
  for (let j = 0; j < N; j++) for (let i = 0, c = j * N; i < N; i++, c++) {
    if (i) {
      const l = c - 1, el = h[l] + b[l], er = h[c] + b[c], m = b[l] > b[c] ? b[l] : b[c], top = el > er ? el : er, d = top - m;
      if (d <= EPS || (h[l] <= EPS && h[c] <= EPS) || solid[l] || solid[c]) un[c] = 0;
      else {
        const v = u[c], hb = Math.max(0.5 * (h[l] + h[c]), 0.05), ql = 0.5 * (qx[l] + qx[c]), qr = i < N - 1 ? 0.5 * (qx[c] + qx[c + 1]) : 0; let a = qr * (qr > 0 ? v : i < N - 1 ? u[c + 1] : v) - ql * (ql > 0 ? u[l] : v) - v * (qr - ql);
        const qt = 0.5 * (qz[l] + qz[c]), qb = j < N - 1 ? 0.5 * (qz[l + N] + qz[c + N]) : 0; a += qb * (qb > 0 ? v : j < N - 1 ? u[c + N] : v) - qt * (qt > 0 ? (j ? u[c - N] : v) : v) - v * (qb - qt);
        let s = v - k * a / hb - G * k * (er - el); const fr = 1 + dt * 0.012 * Math.abs(s) / Math.max(d, 0.08); s /= fr; un[c] = s > 24 ? 24 : s < -24 ? -24 : s;
      }
    } else un[c] = 0;
    if (j) {
      const l = c - N, el = h[l] + b[l], er = h[c] + b[c], m = b[l] > b[c] ? b[l] : b[c], top = el > er ? el : er, d = top - m;
      if (d <= EPS || (h[l] <= EPS && h[c] <= EPS) || solid[l] || solid[c]) wn[c] = 0;
      else {
        const v = w[c], hb = Math.max(0.5 * (h[l] + h[c]), 0.05), ql = 0.5 * (qz[l] + qz[c]), qr = j < N - 1 ? 0.5 * (qz[c] + qz[c + N]) : 0; let a = qr * (qr > 0 ? v : j < N - 1 ? w[c + N] : v) - ql * (ql > 0 ? w[l] : v) - v * (qr - ql);
        const qt = 0.5 * (qx[l] + qx[c]), qb = i < N - 1 ? 0.5 * (qx[l + 1] + qx[c + 1]) : 0; a += qb * (qb > 0 ? v : i < N - 1 ? w[c + 1] : v) - qt * (qt > 0 ? (i ? w[c - 1] : v) : v) - v * (qb - qt);
        let s = v - k * a / hb - G * k * (er - el); const fr = 1 + dt * 0.012 * Math.abs(s) / Math.max(d, 0.08); s /= fr; wn[c] = s > 24 ? 24 : s < -24 ? -24 : s;
      }
    } else wn[c] = 0;
  }
  u.set(un); w.set(wn);
  // Foam, wetness, drying
  const every = stepN % 2 === 0; if (every) for (let j = 1; j < N - 1; j++) for (let i = 1, c = j * N + 1; i < N - 1; i++, c++) {
    if (h[c] < 0.02) { foam2[c] = foam[c] * 0.9; wet[c] = Math.max(0, wet[c] - dt * 0.016); continue; }
    const uu = 0.5 * (u[c] + u[c + 1]), ww = 0.5 * (w[c] + w[c + N]), sp = Math.sqrt(uu * uu + ww * ww); if (sp > vmax) vmax = sp;
    const fx = clamp(i - uu * dt * 2 / DX, 0.01, N - 2.01), fz = clamp(j - ww * dt * 2 / DX, 0.01, N - 2.01), a = fx | 0, d = fz | 0, p = fx - a, q = fz - d, o = d * N + a, old = (foam[o] * (1 - p) + foam[o + 1] * p) * (1 - q) + (foam[o + N] * (1 - p) + foam[o + N + 1] * p) * q;
    const gx = (h[c + 1] + b[c + 1] - h[c - 1] - b[c - 1]), gz = (h[c + N] + b[c + N] - h[c - N] - b[c - N]), wetN = h[c + 1] > 0.05 && h[c - 1] > 0.05 && h[c + N] > 0.05 && h[c - N] > 0.05, st = wetN ? Math.sqrt(gx * gx + gz * gz) / (2 * DX) : 0.2, conv = Math.max(0, -(u[c + 1] - u[c] + w[c + N] - w[c]) / DX);
    const gen = smooth(1.2, 7, sp) * (smooth(0.08, 0.4, st) * 2.6 + conv * 0.9 + (h[c] < 1.2 ? 0.28 : 0)); foam2[c] = Math.min(1.25, old * (1 - dt * 2 * 0.52) + gen * dt * 2 * 1.6); if (h[c] > 0.06) wet[c] = 1; else wet[c] = Math.max(wet[c], h[c] * 12);
  }
  if (every) { foam.set(foam2); if (vmax < 0.35 && !waves.length) quiet++; else quiet = 0; }
  if (!waves.length) { draining = Math.min(1, draining + dt * 0.05); const f = 1 - dt * 0.035 * draining, s = dt * 0.012 * draining; for (let c = 0; c < 170 * N; c++) if (b[c] > 0.6 && h[c] > 0) h[c] = Math.max(0, h[c] * f - s); }
  if (quiet > 150) { let left = 0; for (let c = 0; c < 170 * N; c++) if (b[c] > 0.6 && h[c] > 0.02) left++; if (left < 40) { calm = true; ctl[4] = 0; } }
  waves = waves.filter((T) => WAVE_C * (simT - T.t0) < 620); ms = ms * 0.95 + (performance.now() - t0) * 0.05; ctl[6] = ms * 1000 | 0;
}
function publish() {
  const O = ring.beginWrite(), V = S * 4;
  for (let j = 0; j < N; j++) for (let i = 0, c = j * N; i < N; i++, c++) {
    const o = c * 4; let e;
    if (h[c] > EPS) e = h[c] + b[c];
    else { // continue the neighbouring surface under the shore so the waterline is smooth
      e = 0; let n = 0; if (i && h[c - 1] > EPS) { e += h[c - 1] + b[c - 1]; n++; } if (i < N - 1 && h[c + 1] > EPS) { e += h[c + 1] + b[c + 1]; n++; } if (j && h[c - N] > EPS) { e += h[c - N] + b[c - N]; n++; } if (j < N - 1 && h[c + N] > EPS) { e += h[c + N] + b[c + N]; n++; } e = n ? Math.min(e / n, b[c] - 0.02) : b[c] - 0.6;
    }
    O[o] = e; O[o + 1] = h[c]; O[o + 2] = foam[c]; O[o + 3] = wet[c]; O[V + c * 2] = i < N - 1 ? 0.5 * (u[c] + u[c + 1]) : u[c]; O[V + c * 2 + 1] = j < N - 1 ? 0.5 * (w[c] + w[c + N]) : w[c];
  }
  ring.endWrite(simT);
}
const wake = () => { calm = false; quiet = 0; ctl[4] = 1; };
const cmds = {
  init(m) { H = m.height; solid = m.solid; ctl = m.ctl; ring = new Ring(m.ring, S * 6); rest(); findEdge(); publish(); postMessage({ type: 'ready' }); },
  tick(m) {
    let n = 0; while (simT < m.want - 1e-5) { n++; simT += STEP; stepN++; if (!calm) { step(STEP); dirtyOut = true; } else if (stepN % 4 === 0) { let any = 0; for (let c = 0; c < S; c++) { if (wet[c] > 0) { wet[c] = Math.max(0, wet[c] - STEP * 0.06); any = 1; } if (foam[c] > 0.001) { foam[c] *= 0.97; any = 1; } } if (any) dirtyOut = true; } }
    if (n && dirtyOut) { publish(); dirtyOut = false; }
  },
  tsunami(m) { waves.push(m.t); draining = 0; wake(); },
  terrain() { bed(); findEdge(); wake(); },
  splash(m) { // impact in the sea: push the water out into a ring
    const r = m.R, c0 = (m.x + HALF) / DX, c1 = (m.z + HALF) / DX, k = Math.ceil(r * 1.8 / DX); wake(); for (let j = Math.max(1, c1 - k | 0); j < Math.min(N - 1, c1 + k); j++) for (let i = Math.max(1, c0 - k | 0); i < Math.min(N - 1, c0 + k); i++) { const c = j * N + i, dx = (i + 0.5 - c0) * DX, dz = (j + 0.5 - c1) * DX, d = Math.hypot(dx, dz) / r; if (d > 1.7 || h[c] < 0.1) continue; const dig = d < 1 ? -m.A * (1 - d * d) : 0, rim = m.A * 0.8 * Math.exp(-((d - 1.15) ** 2) / 0.05); h[c] = Math.max(0.05, h[c] + Math.max(dig, -h[c] * 0.92) + rim); const v = 11 * Math.exp(-((d - 1) ** 2) / 0.18), l = Math.max(0.5, d * r); u[c] += dx / l * v; w[c] += dz / l * v; foam[c] = 1.3; }
  },
  shake(m) { wake(); for (let c = 0; c < S; c++) if (h[c] > 0.5) { const x = (c % N) * DX - HALF, z = (c / N | 0) * DX - HALF, f = m.a * Math.max(0, 1 - Math.hypot(x - m.x, z - m.z) / m.R); if (f > 0) h[c] = Math.max(0.05, h[c] + f * (noise2(x * 0.11 + m.s, z * 0.11) - 0.5) * 0.9); } },
  reset() { waves = []; rest(); findEdge(); calm = true; ctl[4] = 0; quiet = 0; publish(); },
};
onmessage = (e) => { try { cmds[e.data.type]?.(e.data); } catch (x) { postMessage({ type: 'error', msg: String(x.stack || x) }); } };
