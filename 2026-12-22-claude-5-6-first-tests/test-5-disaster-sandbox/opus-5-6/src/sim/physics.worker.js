// Rigid bodies (Jolt, multithreaded) plus a structural solver: buildings are graphs of parts held by bonds.
// Damage breaks bonds; pieces that lose their path to the ground, or storeys that lose too many supports, fall.
import { STEP, GRAV, HALF, HN, WN, WCELL, KIND, EV, EV_STRIDE, MAX_FIRES, Ring, MAT } from '../core/config.js';
import { sampleH, baseHeight } from '../core/terrain.js';
import { rng, clamp } from '../core/math.js';
import { tornadoState, funnelX, funnelZ, funnelR, quakeEnv, TORNADO_H } from '../core/paths.js';

const LIMIT_ACTIVE = 2700, LIMIT_BODIES = 9000;
let J, jolt, sys, bi, D, B, H, ring, water, solid, shardState, fireBuf, ctl, traffic, wheel, HF;
let np, ns, nb, simT = 0, stepN = 0, seed = 1, R = rng(1), stepMs = 0, stateDirty = false, quietWater = true;
let v3, v3b, rv3, qt, idF, bpF, olF, terrainBody = null;
// parts
let pState, pBody, pStat, pPos, pQ, pPend, pHot, pGhp, adj0, adj, bhp, sState, so, M;
let bodies = [], active = 0, events = [], nImp = 0, nDust = 0, nGlass = 0, nChunk = 0;
let hash = new Map(), dirtyB = new Set(), dirtyC = new Set(), supports = [], blasts = [], quakes = [], tornadoes = [], fires = [], lowParts = [], hazard, wheelAng = 0, wheelOn = true, carsStop = 0, pendingWake = [];
const STATIC = 0, DYN = 1, SHATTERED = 2, GONE = 3;
const boxCache = new Map();

const ev = (t, x, y, z, m = 1, c = 0, vx = 0, vy = 0, vz = 0, e = 0) => events.push(t, x, y, z, m, c, vx, vy, vz, e);
const hk = (x, y, z) => ((Math.floor(x / 6) + 64) << 14) | ((Math.floor(z / 6) + 64) << 6) | clamp(Math.floor(y / 6) + 4, 0, 63);
const kindOf = (p) => D.pi[p * 8], bldOf = (p) => D.pi[p * 8 + 1], storeyOf = (p) => D.pi[p * 8 + 2], anchored = (p) => D.pi[p * 8 + 5] === 1 && pGhp[p] > 0;

function box(hx, hy, hz) {
  const q = (h) => Math.max(1, Math.round(Math.max(h - 0.025, 0.03) / 0.04)), a = q(hx), b = q(hy), c = q(hz), k = a * 1e8 + b * 1e4 + c; let s = boxCache.get(k);
  if (!s) { v3.Set(a * 0.04, b * 0.04, c * 0.04); s = new J.BoxShape(v3, Math.min(0.03, a * 0.015, b * 0.015, c * 0.015)); s.AddRef(); boxCache.set(k, s); } return s;
}
function addStatic(p) {
  // One static collider per part; the compound cases (cars, wheel) use their first box only.
  const k = D.pbox0[p], o = k * 6, x = D.box[o] - D.plc[p * 3], y = D.box[o + 1] - D.plc[p * 3 + 1], z = D.box[o + 2] - D.plc[p * 3 + 2], q = p * 4, r = rot(D.pq[q], D.pq[q + 1], D.pq[q + 2], D.pq[q + 3], x, y, z);
  rv3.Set(D.pc[p * 3] + r[0], D.pc[p * 3 + 1] + r[1], D.pc[p * 3 + 2] + r[2]); qt.Set(D.pq[q], D.pq[q + 1], D.pq[q + 2], D.pq[q + 3]);
  const c = new J.BodyCreationSettings(box(D.box[o + 3], D.box[o + 4], D.box[o + 5]), rv3, qt, J.EMotionType_Static, 0); c.mFriction = 0.75;
  const b = bi.CreateBody(c); J.destroy(c); if (!b || !J.getPointer(b)) return; bi.AddBody(b.GetID(), J.EActivation_DontActivate); pStat[p] = b;
}
function dropStatic(p) { const b = pStat[p]; if (b) { const id = b.GetID(); bi.RemoveBody(id); bi.DestroyBody(id); pStat[p] = null; pendingWake.push(D.pc[p * 3], D.pc[p * 3 + 1], D.pc[p * 3 + 2]); } if (solidCells[p]) { for (const c of solidCells[p]) if (solidN[c] && --solidN[c] === 0) solid[c] = 0; solidCells[p] = null; } }
let solidCells = [], solidN;

const _r = [0, 0, 0], _q = [0, 0, 0, 1];
function rot(x, y, z, w, a, b, c) { const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); _r[0] = a + w * tx + y * tz - z * ty; _r[1] = b + w * ty + z * tx - x * tz; _r[2] = c + w * tz + x * ty - y * tx; return _r; }
function mul(ax, ay, az, aw, bx, by, bz, bw) { _q[0] = aw * bx + ax * bw + ay * bz - az * by; _q[1] = aw * by - ax * bz + ay * bw + az * bx; _q[2] = aw * bz + ax * by - ay * bx + az * bw; _q[3] = aw * bw - ax * bx - ay * by - az * bz; return _q; }

function terrainCollider() {
  const s = new J.HeightFieldShapeSettings(), n = 384; v3.Set(-HALF, 0, -HALF); s.mOffset = v3; v3.Set(1, 1, 1); s.mScale = v3; s.mSampleCount = n; s.mBlockSize = 4; s.mBitsPerSample = 8;
  s.mHeightSamples.resize(n * n); const at = J.getPointer(s.mHeightSamples.data()) >> 2, F = J.HEAPF32; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) F[at + j * n + i] = H[j * HN + i];
  const res = s.Create(); if (res.HasError()) throw new Error('terrain: ' + res.GetError().c_str()); const sh = res.Get(); sh.AddRef(); rv3.Set(0, 0, 0); qt.Set(0, 0, 0, 1);
  if (terrainBody) { const id = terrainBody.GetID(); bi.RemoveBody(id); bi.DestroyBody(id); }
  const c = new J.BodyCreationSettings(sh, rv3, qt, J.EMotionType_Static, 0); c.mFriction = 0.85; terrainBody = bi.CreateBody(c); bi.AddBody(terrainBody.GetID(), J.EActivation_DontActivate); J.destroy(c); J.destroy(s); sh.Release();
}

// ---- body creation ----
function newBody(shape, x, y, z, q, v, w, mass, friction = 0.7) {
  rv3.Set(x, y, z); qt.Set(q[0], q[1], q[2], q[3]); const c = new J.BodyCreationSettings(shape, rv3, qt, J.EMotionType_Dynamic, 1);
  v3.Set(clamp(v[0], -70, 70), clamp(v[1], -70, 70), clamp(v[2], -70, 70)); c.mLinearVelocity = v3; v3.Set(clamp(w[0], -9, 9), clamp(w[1], -9, 9), clamp(w[2], -9, 9)); c.mAngularVelocity = v3; c.mFriction = friction; c.mRestitution = 0.08; c.mAngularDamping = 0.12; c.mLinearDamping = 0.02; c.mMaxLinearVelocity = 90; c.mMaxAngularVelocity = 12;
  c.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; c.mMassPropertiesOverride.mMass = 1000 * Math.pow(mass / 1000, 0.8);
  const b = bi.CreateBody(c); J.destroy(c); if (!b || !J.getPointer(b)) return null; bi.AddBody(b.GetID(), J.EActivation_Activate);
  const ptr = J.getPointer(b) >> 2, mp = J.getPointer(b.GetMotionProperties()) >> 2;
  return { j: b, id: b.GetID(), ptr, mp, parts: null, shard: -1, mass, born: stepN, on: true, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, lp: null, hy: 1, rho: 2, drag: 1, idx: 0, dead: false, hot: 0 };
}
function track(b) { b.idx = bodies.length; bodies.push(b); return b; }
function kill(b) { if (b.dead) return; b.dead = true; bi.RemoveBody(b.id); bi.DestroyBody(b.id); const l = bodies.pop(); if (l !== b) { bodies[b.idx] = l; l.idx = b.idx; } dirtyC.delete(b); }
const DRAG = { [KIND.WALL]: 1.05, [KIND.ROOF]: 1.5, [KIND.ROOFPROP]: 1.3, [KIND.TREE]: 1.9, [KIND.CAR]: 1.05, [KIND.LAMP]: 1.2, [KIND.SLAB]: 0.62, [KIND.COLUMN]: 0.6, [KIND.BOAT]: 0.9, [KIND.PROP]: 0.95, [KIND.TANK]: 0.8, [KIND.WHEEL]: 0.9 };

// Turns a set of parts (each with a current pose) into one rigid body.
function makeCluster(list, v, w) {
  let m = 0, cx = 0, cy = 0, cz = 0; for (const p of list) { const k = D.pm[p]; m += k; cx += pPos[p * 3] * k; cy += pPos[p * 3 + 1] * k; cz += pPos[p * 3 + 2] * k; } cx /= m; cy /= m; cz /= m;
  const f = list[0], bq = [pQ[f * 4], pQ[f * 4 + 1], pQ[f * 4 + 2], pQ[f * 4 + 3]]; let shape, sh = null, single = list.length === 1 && D.pbox0[f + 1] - D.pbox0[f] === 1, ox = cx, oy = cy, oz = cz, rq = bq;
  if (single) { const o = D.pbox0[f] * 6; shape = box(D.box[o + 3], D.box[o + 4], D.box[o + 5]); const q = mul(bq[0], bq[1], bq[2], bq[3], D.pq[f * 4], D.pq[f * 4 + 1], D.pq[f * 4 + 2], D.pq[f * 4 + 3]); rq = [q[0], q[1], q[2], q[3]]; const l = f * 3, r = rot(rq[0], rq[1], rq[2], rq[3], D.box[o] - D.plc[l], D.box[o + 1] - D.plc[l + 1], D.box[o + 2] - D.plc[l + 2]); ox = pPos[l] + r[0]; oy = pPos[l + 1] + r[1]; oz = pPos[l + 2] + r[2]; }
  else {
    const S = new J.StaticCompoundShapeSettings(), ix = -bq[0], iy = -bq[1], iz = -bq[2], iw = bq[3];
    for (const p of list) for (let k = D.pbox0[p]; k < D.pbox0[p + 1]; k++) {
      const o = k * 6, a = p * 4, l = p * 3; let q = mul(pQ[a], pQ[a + 1], pQ[a + 2], pQ[a + 3], D.pq[a], D.pq[a + 1], D.pq[a + 2], D.pq[a + 3]); const q0 = q[0], q1 = q[1], q2 = q[2], q3 = q[3]; let r = rot(q0, q1, q2, q3, D.box[o] - D.plc[l], D.box[o + 1] - D.plc[l + 1], D.box[o + 2] - D.plc[l + 2]);
      r = rot(ix, iy, iz, iw, pPos[l] + r[0] - cx, pPos[l + 1] + r[1] - cy, pPos[l + 2] + r[2] - cz); v3.Set(r[0], r[1], r[2]); q = mul(ix, iy, iz, iw, q0, q1, q2, q3); const n = 1 / Math.hypot(q[0], q[1], q[2], q[3]); qt.Set(q[0] * n, q[1] * n, q[2] * n, q[3] * n); S.AddShapeShape(v3, qt, box(D.box[o + 3], D.box[o + 4], D.box[o + 5]), 0);
    }
    const res = S.Create(); if (res.HasError()) { J.destroy(S); return null; } shape = sh = res.Get(); sh.AddRef(); J.destroy(S);
  }
  const b = newBody(shape, ox, oy, oz, rq, v || [0, 0, 0], w || [0, 0, 0], m, kindOf(f) === KIND.CAR ? 0.55 : 0.72); if (sh) sh.Release();
  if (!b) { for (const p of list) hidePart(p); return null; }
  b.parts = Int32Array.from(list); b.lp = new Float32Array(list.length * 7); const F = J.HEAPF32, q = b.ptr + 4, x = F[b.ptr], y = F[b.ptr + 1], z = F[b.ptr + 2], ix = -F[q], iy = -F[q + 1], iz = -F[q + 2], iw = F[q + 3]; let rho = 0, dr = 0, hy = 0;
  list.forEach((p, i) => { const r = rot(ix, iy, iz, iw, pPos[p * 3] - x, pPos[p * 3 + 1] - y, pPos[p * 3 + 2] - z); b.lp[i * 7] = r[0]; b.lp[i * 7 + 1] = r[1]; b.lp[i * 7 + 2] = r[2]; const e = mul(ix, iy, iz, iw, pQ[p * 4], pQ[p * 4 + 1], pQ[p * 4 + 2], pQ[p * 4 + 3]); b.lp.set(e, i * 7 + 3); pState[p] = DYN; pBody[p] = b; rho += D.prho[p] * D.pm[p]; dr += (DRAG[kindOf(p)] || 1) * D.pm[p]; hy = Math.max(hy, Math.abs(pPos[p * 3 + 1] - y) + 0.4); });
  b.rho = rho / m; b.drag = dr / m * Math.pow(Math.min(1, 3500 / m), 0.4); b.hy = Math.min(hy, 3); return track(b);
}
function makeShard(s, p, v, w) {
  const l = s * 3, o = s * 8, a = p * 4, q = mul(M[o + 4], M[o + 5], M[o + 6], M[o + 7], D.pq[a], D.pq[a + 1], D.pq[a + 2], D.pq[a + 3]), rq = [q[0], q[1], q[2], q[3]], hx = D.sh[l], hy = D.sh[l + 1], hz = D.sh[l + 2];
  const b = newBody(box(hx * 0.88, hy * 0.9, hz * 0.88), M[o], M[o + 1], M[o + 2], rq, v, w, Math.max(40, hx * hy * hz * 8 * D.prho[p] * 900)); if (!b) return hideShard(s);
  b.shard = s; b.part = p; b.rho = D.prho[p]; b.drag = (DRAG[kindOf(p)] || 1) * 1.1; b.hy = Math.max(0.2, Math.min(hx, hy, hz)); sState[s] = 1; track(b);
}
function hideShard(s) { M[s * 8 + 3] = 0; sState[s] = 2; }
function hidePart(p) { pState[p] = GONE; for (let s = D.pi[p * 8 + 3], e = s + D.pi[p * 8 + 4]; s < e; s++) hideShard(s); }
const DUSTY = new Set([KIND.SLAB, KIND.WALL, KIND.COLUMN, KIND.FOUNDATION, KIND.ROOF]);

function breakGlass(p, vx = 0, vz = 0) {
  if (kindOf(p) !== KIND.WALL) return; const s0 = D.pi[p * 8 + 3], n = D.pi[p * 8 + 4]; if (shardState[s0 * 4 + 1] === 0) return;
  for (let s = s0; s < s0 + n; s++) shardState[s * 4 + 1] = 0; stateDirty = true;
  if (nGlass++ < 14) ev(EV.GLASS, pPos[p * 3], pPos[p * 3 + 1], pPos[p * 3 + 2], 1, 0, vx, 0, vz);
}
// Breaks a part into its pre-cut shards. When the simulation is busy some of them turn to dust instead.
function shatter(p, vel, spin = 2.5, blast = 0) {
  if (pState[p] >= SHATTERED) return; const s0 = D.pi[p * 8 + 3], n = D.pi[p * 8 + 4], x = pPos[p * 3], y = pPos[p * 3 + 1], z = pPos[p * 3 + 2], k = kindOf(p); breakGlass(p, vel[0], vel[2]);
  if (pState[p] === STATIC) dropStatic(p); const load = Math.max(active / LIMIT_ACTIVE, bodies.length / LIMIT_BODIES), pulver = clamp((load - 0.45) * 1.7, 0.03, 0.96);
  pState[p] = SHATTERED; pBody[p] = null;
  for (let i = adj0[p]; i < adj0[p + 1]; i++) bhp[adj[i * 2 + 1]] = 0;
  for (let s = s0; s < s0 + n; s++) {
    if (R() < pulver) { hideShard(s); continue; }
    const o = s * 8, dx = M[o] - x, dy = M[o + 1] - y, dz = M[o + 2] - z; makeShard(s, p, [vel[0] + dx * 0.7 + (R() - 0.5) * (1 + blast * 5), vel[1] + dy * 0.4 + (R() - 0.3) * (0.6 + blast * 5), vel[2] + dz * 0.7 + (R() - 0.5) * (1 + blast * 5)], [(R() - 0.5) * spin, (R() - 0.5) * spin, (R() - 0.5) * spin]);
  }
  if (DUSTY.has(k)) { if (nDust++ < 34) ev(EV.DUST, x, y, z, k === KIND.SLAB ? 1.15 : 0.7, bldOf(p), vel[0], vel[1], vel[2]); if (nChunk++ < 26) ev(EV.CHUNKS, x, y, z, 5 + 7 * pulver, bldOf(p), vel[0], vel[1], vel[2]); }
  if (k === KIND.TANK) explodeTank(p);
}
function explodeTank(p) { if (pHot[p] < 0) return; pHot[p] = -1; const x = pPos[p * 3], y = pPos[p * 3 + 1], z = pPos[p * 3 + 2]; ev(EV.EXPLODE, x, y, z, 1); blasts.push(mkBlast(x, y, z, 17, 0.95, 0)); }

// ---- damage ----
function hurtBond(k, dmg) { if (bhp[k] <= 0) return false; bhp[k] -= dmg * (0.65 + 0.7 * R()); if (bhp[k] <= 0) { bhp[k] = 0; return true; } return false; }
function mark(p) { if (pState[p] === STATIC) dirtyB.add(bldOf(p)); else if (pState[p] === DYN && pBody[p]) dirtyC.add(pBody[p]); }
function hurt(p, dmg, vx, vy, vz) {
  // vx.. is the velocity this part should leave with if it comes loose.
  if (pState[p] > DYN) return; let any = false; for (let i = adj0[p]; i < adj0[p + 1]; i++) if (hurtBond(adj[i * 2 + 1], dmg)) any = true;
  if (D.pi[p * 8 + 5] && pGhp[p] > 0) { pGhp[p] -= dmg; if (pGhp[p] <= 0) any = true; }
  if (vx !== undefined) { pPend[p * 3] = vx; pPend[p * 3 + 1] = vy; pPend[p * 3 + 2] = vz; } if (dmg > 9) breakGlass(p, vx || 0, vz || 0); if (any) mark(p);
}
function near(x, y, z, r, fn) {
  const a = Math.floor((x - r) / 6), b = Math.floor((x + r) / 6), c = Math.floor((z - r) / 6), d = Math.floor((z + r) / 6), e = clamp(Math.floor((y - r) / 6) + 4, 0, 63), f = clamp(Math.floor((y + r) / 6) + 4, 0, 63);
  for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (let k = e; k <= f; k++) { const l = hash.get(((i + 64) << 14) | ((j + 64) << 6) | k); if (l) for (const p of l) { if (pState[p] !== STATIC) continue; const dx = D.pc[p * 3] - x, dy = D.pc[p * 3 + 1] - y, dz = D.pc[p * 3 + 2] - z, q = dx * dx + dy * dy + dz * dz; if (q < r * r) fn(p, Math.sqrt(q), dx, dy, dz); } }
}

const seen = { a: null, t: 0 };
function components(list, inside) {
  const tag = ++seen.t, out = []; for (const p of list) seen.a[p] = -tag;
  for (const s of list) { if (seen.a[s] !== -tag) continue; const c = [s]; seen.a[s] = tag; for (let h = 0; h < c.length; h++) { const p = c[h]; for (let i = adj0[p]; i < adj0[p + 1]; i++) { const q = adj[i * 2]; if (seen.a[q] === -tag && bhp[adj[i * 2 + 1]] > 0 && inside(q)) { seen.a[q] = tag; c.push(q); } } } out.push(c); }
  return out;
}
function release(list, big = true) {
  // Mean and spin of the velocities the damage asked for.
  let m = 0, x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0; for (const p of list) { const k = D.pm[p]; m += k; x += pPos[p * 3] * k; y += pPos[p * 3 + 1] * k; z += pPos[p * 3 + 2] * k; vx += pPend[p * 3] * k; vy += pPend[p * 3 + 1] * k; vz += pPend[p * 3 + 2] * k; }
  x /= m; y /= m; z /= m; vx /= m; vy /= m; vz /= m; let lx = 0, ly = 0, lz = 0, I = m; for (const p of list) { const k = D.pm[p], a = pPos[p * 3] - x, b = pPos[p * 3 + 1] - y, c = pPos[p * 3 + 2] - z, u = pPend[p * 3], v = pPend[p * 3 + 1], w = pPend[p * 3 + 2]; lx += k * (b * w - c * v); ly += k * (c * u - a * w); lz += k * (a * v - b * u); I += k * (a * a + b * b + c * c) * 0.67; pPend[p * 3] = pPend[p * 3 + 1] = pPend[p * 3 + 2] = 0; }
  for (const p of list) { dropStatic(p); breakGlass(p, vx, vz); }
  const j = list.length < 3 ? 1.2 : 0.05; makeCluster(list, [vx, vy, vz], [lx / I + (R() - 0.5) * j, ly / I + (R() - 0.5) * j, lz / I + (R() - 0.5) * j]);
  if (big && list.length > 12) ev(EV.COLLAPSE, x, y, z, Math.min(3, list.length / 60), 0);
  for (const p of list) if (kindOf(p) === KIND.TANK && pHot[p] >= 0 && R() < 0.5) shatter(p, [0, 4, 0]);
}

// Storey-by-storey load check. Returns true when something gave way and the building must be looked at again.
function initSupports() {
  supports = B.map((b) => {
    if (b.kind !== 'building') return null; const S = []; for (let p = b.p0; p < b.p1; p++) { const k = kindOf(p), s = storeyOf(p); if (k === KIND.COLUMN || (k === KIND.WALL && s < b.storeys)) (S[s] = S[s] || []).push(p); }
    return { S, cap: new Map() };
  }); for (const b of B) if (supports[b.id]) loads(b, true);
}
function loads(b, init) {
  const sup = supports[b.id]; if (!sup) return false; const n = b.storeys + 8, m = new Float64Array(n + 1), mx = new Float64Array(n + 1), mz = new Float64Array(n + 1); let gave = false;
  for (let p = b.p0; p < b.p1; p++) { if (pState[p] !== STATIC) continue; const s = storeyOf(p), k = kindOf(p), l = clamp(k === KIND.SLAB ? s + 1 : s, 0, n), w = D.pm[p]; m[l] += w; mx[l] += w * D.pc[p * 3]; mz[l] += w * D.pc[p * 3 + 2]; }
  let W = 0, wx = 0, wz = 0;
  for (let s = n; s >= 0; s--) {
    // Load on storey s comes from every level above it.
    const L = sup.S[s]; if (L && W > 0) {
      const live = []; let K = 0, x = 0, z = 0; for (const p of L) { if (pState[p] !== STATIC || (!b.masonry && kindOf(p) === KIND.WALL)) continue; let q = 1; if (!init) { let a = 0, c = 0; for (let i = adj0[p]; i < adj0[p + 1]; i++) { const o = adj[i * 2], bk = adj[i * 2 + 1]; if (kindOf(o) !== KIND.SLAB && kindOf(o) !== KIND.FOUNDATION && kindOf(o) !== KIND.WALL) continue; const up = storeyOf(o) >= s && kindOf(o) === KIND.SLAB || (kindOf(o) === KIND.WALL && storeyOf(o) > s), h = bhp[bk] / D.bs[bk]; if (up) a = Math.max(a, h); else c = Math.max(c, h); } q = Math.min(a, c); if (q <= 0) continue; } const k = (kindOf(p) === KIND.COLUMN ? 1 : 0.8) * (init ? 1 : 0.35 + 0.65 * q); live.push(p, k); K += k; x += k * D.pc[p * 3]; z += k * D.pc[p * 3 + 2]; }
      if (!live.length) { if (!init) { for (const p of L) if (pState[p] === STATIC) for (let i = adj0[p]; i < adj0[p + 1]; i++) bhp[adj[i * 2 + 1]] = 0; gave = true; } }
      else {
        x /= K; z /= K; let Ix = 1e-3, Iz = 1e-3; for (let i = 0; i < live.length; i += 2) { const dx = D.pc[live[i] * 3] - x, dz = D.pc[live[i] * 3 + 2] - z; Ix += live[i + 1] * dx * dx; Iz += live[i + 1] * dz * dz; } Ix = Math.max(Ix, K * 2.5); Iz = Math.max(Iz, K * 2.5);
        const ex = wx / W - x, ez = wz / W - z, over = []; let worst = 0;
        for (let i = 0; i < live.length; i += 2) { const p = live[i], k = live[i + 1], P = W * k * Math.max(0.05, 1 / K + ex * (D.pc[p * 3] - x) / Ix + ez * (D.pc[p * 3 + 2] - z) / Iz); if (init) sup.cap.set(p, P * (b.masonry ? 2.3 : 1.72) * b.tough * (0.92 + 0.3 * R()) + 6000); else { const u = P / (sup.cap.get(p) * k); if (u > 1) over.push([u, p]); worst = Math.max(worst, u); } }
        if (over.length) {
          gave = true; over.sort((a, c) => c[0] - a[0]); const lean = Math.hypot(ex, ez), half = Math.sqrt((Ix + Iz) / K);
          if (lean > half * 0.8 && s < b.storeys - 1) { // top heavy on one side: let it go over instead of crushing straight down
            for (let i = 0; i < live.length; i += 2) { const p = live[i]; for (let a = adj0[p]; a < adj0[p + 1]; a++) { const o = adj[a * 2]; if ((kindOf(o) === KIND.SLAB && storeyOf(o) >= s) || (kindOf(o) === KIND.WALL && storeyOf(o) > s)) bhp[adj[a * 2 + 1]] = 0; } }
            for (let p = b.p0; p < b.p1; p++) if (pState[p] === STATIC && storeyOf(p) > s) { const f = (D.pc[p * 3 + 1] - b.y0 - s * b.h) * 0.012 / Math.max(0.5, lean); pPend[p * 3] += ex * f * 3; pPend[p * 3 + 2] += ez * f * 3; }
          } else for (let i = 0, c = Math.max(1, Math.ceil(over.length * 0.4)); i < c; i++) { const p = over[i][1]; shatter(p, [(R() - 0.5) * 2, -1, (R() - 0.5) * 2]); }
          ev(EV.IMPACT, x, b.y0 + s * b.h, z, 7, 3); break;
        }
      }
    }
    W += m[s]; wx += mx[s]; wz += mz[s];
  }
  return gave;
}
function reach(b) { // parts too far sideways from any support let go
  const dist = reach.d, q = []; for (let p = b.p0; p < b.p1; p++) { dist[p] = 99; if (pState[p] === STATIC && anchored(p)) { dist[p] = 0; q.push(p); } }
  for (let h = 0; h < q.length && h < 60000; h++) { const p = q[h], d = dist[p]; for (let i = adj0[p]; i < adj0[p + 1]; i++) { const k = adj[i * 2 + 1], o = adj[i * 2]; if (bhp[k] <= 0 || pState[o] !== STATIC) continue; const up = D.pc[o * 3 + 1] > D.pc[p * 3 + 1] - 0.05, c = d + (D.bt[k] === 0 ? (up ? 0 : 1.2) : D.bt[k] === 1 ? 1 : 0.15); if (c < dist[o] - 1e-3) { dist[o] = c; q.push(o); } } }
  let any = false; for (let p = b.p0; p < b.p1; p++) if (pState[p] === STATIC && dist[p] > 2.6 && dist[p] < 90) { for (let i = adj0[p]; i < adj0[p + 1]; i++) bhp[adj[i * 2 + 1]] = 0; any = true; } return any;
}
function solveBuilding(id) {
  const b = B[id], list = []; for (let p = b.p0; p < b.p1; p++) if (pState[p] === STATIC) list.push(p); if (!list.length) return false;
  if (b.kind === 'wheel') wheelOn = false;
  for (const c of components(list, (q) => pState[q] === STATIC)) if (!c.some(anchored)) release(c); if (b.kind !== 'building') return false;
  const a = reach(b), c = loads(b, false); return a || c;
}
const recheck = new Map();
function solve(deadline) {
  for (const [id, at] of recheck) if (at <= stepN) { recheck.delete(id); dirtyB.add(id); }
  for (const id of dirtyB) { dirtyB.delete(id); if (recheck.has(id) && recheck.get(id) > stepN + 1) continue; if (solveBuilding(id)) recheck.set(id, stepN + 3 + ((R() * 5) | 0)); else recheck.delete(id); if (performance.now() > deadline) return; }
  for (const b of dirtyC) { dirtyC.delete(b); if (!b.dead && b.parts) split(b); if (performance.now() > deadline) return; }
}
function split(b, keep = 0) {
  const parts = Array.from(b.parts).filter((p) => pState[p] === DYN && pBody[p] === b), cs = components(parts, (q) => pState[q] === DYN && pBody[q] === b); if (cs.length === 1 && parts.length === b.parts.length) return;
  const F = J.HEAPF32, x = F[b.ptr], y = F[b.ptr + 1], z = F[b.ptr + 2], v = [F[b.mp], F[b.mp + 1], F[b.mp + 2]], w = [F[b.mp + 4], F[b.mp + 5], F[b.mp + 6]]; kill(b); void keep;
  for (const c of cs) {
    let m = 0, cx = 0, cy = 0, cz = 0, px = 0, py = 0, pz = 0; for (const p of c) { const k = D.pm[p]; m += k; cx += pPos[p * 3] * k; cy += pPos[p * 3 + 1] * k; cz += pPos[p * 3 + 2] * k; px += pPend[p * 3] * k; py += pPend[p * 3 + 1] * k; pz += pPend[p * 3 + 2] * k; pPend[p * 3] = pPend[p * 3 + 1] = pPend[p * 3 + 2] = 0; } cx = cx / m - x; cy = cy / m - y; cz = cz / m - z;
    const j = c.length < 4 ? 1.4 : 0.15; const nb = makeCluster(c, [v[0] + w[1] * cz - w[2] * cy + px / m, v[1] + w[2] * cx - w[0] * cz + py / m, v[2] + w[0] * cy - w[1] * cx + pz / m], [w[0] + (R() - 0.5) * j, w[1] + (R() - 0.5) * j, w[2] + (R() - 0.5) * j]); if (nb) nb.cut = stepN + 10 + ((R() * 22) | 0);
  }
}

// ---- impacts, found from sudden velocity changes ----
// A large block that lands hard snaps in two: between storeys if it is tall, across its plan if it is flat.
function snap(b) {
  b.cut = stepN + 14; let s0 = 1e9, s1 = -1, n = 0, mx = 0, mz = 0, xx = 0, zz = 0; for (const p of b.parts) { const s = storeyOf(p), x = D.pc[p * 3], z = D.pc[p * 3 + 2]; if (s < s0) s0 = s; if (s > s1) s1 = s; n++; mx += x; mz += z; xx += x * x; zz += z * z; }
  mx /= n; mz /= n; const tall = s1 - s0 >= 3, c = s0 + 1 + Math.floor(R() * (s1 - s0 - 0.01)), ax = xx / n - mx * mx > zz / n - mz * mz ? 0 : 2, m = (ax ? mz : mx) + (R() - 0.5) * 5, side = tall ? (p) => storeyOf(p) < c : (p) => D.pc[p * 3 + ax] < m;
  for (const p of b.parts) { if (!side(p)) continue; for (let i = adj0[p]; i < adj0[p + 1]; i++) if (!side(adj[i * 2])) bhp[adj[i * 2 + 1]] = 0; } dirtyC.add(b); ev(EV.IMPACT, F32(b, 0), F32(b, 1), F32(b, 2), 9, 3);
}
const F32 = (b, i) => J.HEAPF32[b.ptr + i];
function impact(b, dx, dy, dz, a) {
  const F = J.HEAPF32, x = F[b.ptr], y = F[b.ptr + 1], z = F[b.ptr + 2], hv = Math.min(a, 26), im = Math.min(b.mass, 90000);
  if (a > 3) { hazard[hz(x, z)] = 1; if (nImp < 9 && (a > 5 || R() < 0.4)) { nImp++; ev(EV.IMPACT, x, y - Math.min(b.hy, 1.5), z, a * Math.pow(b.mass / 2500, 0.3), b.rho < 0.8 ? 2 : b.rho < 1.3 ? 1 : 0); } if (a > 4.5 && b.rho > 1 && nDust < 34) { nDust++; ev(EV.DUST, x, y - b.hy * 0.6, z, Math.min(1.5, 0.12 * a * Math.pow(b.mass / 4000, 0.25)), b.parts ? bldOf(b.parts[0]) : bldOf(b.part), -dx * 0.08, 0, -dz * 0.08); } }
  const nx = dx / a, ny = dy / a, nz = dz / a;
  if (b.parts) {
    if (a < 3.2) return; if (a > 4 && b.parts.length > 70 && stepN > (b.cut || 0)) snap(b); let lo = 1e9; for (const p of b.parts) { const s = pPos[p * 3] * nx + pPos[p * 3 + 1] * ny + pPos[p * 3 + 2] * nz; if (s < lo) lo = s; }
    const Rr = 1.1 + 0.3 * hv, one = b.parts.length === 1, keep = 0.62; const crush = [];
    for (const p of b.parts) {
      const dep = pPos[p * 3] * nx + pPos[p * 3 + 1] * ny + pPos[p * 3 + 2] * nz - lo, g = Math.exp(-dep / Rr), dmg = 1.55 * hv * hv * g, k = kindOf(p); if (dmg > 2) { for (let i = adj0[p]; i < adj0[p + 1]; i++) hurtBond(adj[i * 2 + 1], dmg); if (dmg > 14) breakGlass(p); }
      const th = k === KIND.SLAB ? 82 : k === KIND.WALL ? 46 : k === KIND.COLUMN ? 70 : k === KIND.ROOF ? 40 : k === KIND.ROOFPROP ? 90 : k === KIND.TANK ? 60 : 1e9; if (dmg * (0.7 + 0.6 * R()) > th && !b.born0) crush.push(p);
    }
    if (!one || crush.length) {
      // Broken pieces absorb part of the blow, so the rest keeps moving and grinds on through.
      const vb = [b.vx, b.vy, b.vz]; if (!one) { F[b.mp] += (vb[0] - F[b.mp]) * keep; F[b.mp + 1] += (vb[1] - F[b.mp + 1]) * keep; F[b.mp + 2] += (vb[2] - F[b.mp + 2]) * keep; }
      for (const p of crush) shatter(p, [vb[0] * 0.45, vb[1] * 0.3, vb[2] * 0.45], 5); if (crush.length || !one) dirtyC.add(b);
    }
  } else if (a > 11 && b.rho > 1 && active > LIMIT_ACTIVE * 0.75 && R() < 0.4) { hideShard(b.shard); if (nChunk++ < 26) ev(EV.CHUNKS, x, y, z, 4, bldOf(b.part), 0, 2, 0); kill(b); return; }
  // Pass the blow on to whatever is still standing there.
  if (a > 3.5 && b.mass > 250) { const r = 2.2 + Math.min(3, b.mass / 30000), px = x - nx * b.hy, py = y - ny * b.hy, pz = z - nz * b.hy, e = 1.5 * hv * hv * im / (im + 9000); if (e > 3) near(px, py, pz, r + 1.2, (p, d) => hurt(p, e * (1 - d / (r + 1.4)), -dx * 0.25, -dy * 0.25, -dz * 0.25)); }
}
const hz = (x, z) => clamp(Math.floor((x + HALF) / 6), 0, 63) * 64 + clamp(Math.floor((z + HALF) / 6), 0, 63);

// ---- disasters ----
function mkBlast(x, y, z, r, power, fire, crater = 0) {
  const L = []; near(x, y, z, r * 2.3, (p, d) => L.push([d, p])); L.sort((a, b) => a[0] - b[0]); return { x, y, z, R: r, power, fire, crater, r: 0, L, i: 0, done: new Set() };
}
function runBlast(b, dt) {
  b.r += 115 * dt; const { x, y, z } = b;
  while (b.i < b.L.length && b.L[b.i][0] < b.r) {
    const [d, p] = b.L[b.i++]; if (pState[p] !== STATIC) continue; const f = Math.max(0, 1 - d / b.R), I = b.power * Math.pow(f, 1.25), l = Math.max(d, 1), dx = (D.pc[p * 3] - x) / l, dy = (D.pc[p * 3 + 1] - y) / l, dz = (D.pc[p * 3 + 2] - z) / l, k = kindOf(p), sp = 34 * I / (1 + D.pm[p] / 14000);
    breakGlass(p, dx * 9, dz * 9); if (I <= 0.02) continue; const vx = dx * sp + (R() - 0.5) * 3, vy = Math.max(dy, 0.15) * sp + 7 * I, vz = dz * sp + (R() - 0.5) * 3;
    if (b.crater && d < b.crater && (k !== KIND.FOUNDATION || d < b.crater * 0.85)) { if (R() < 0.45) { hidePart(p); dropStatic(p); mark2(p); if (nChunk++ < 26) ev(EV.CHUNKS, D.pc[p * 3], D.pc[p * 3 + 1], D.pc[p * 3 + 2], 7, bldOf(p), vx, vy + 8, vz); } else { shatter(p, [vx * 1.2, vy * 1.3 + 4, vz * 1.2], 9, 1); mark2(p); } continue; }
    if (I > 0.5 && R() < I * 0.8 && k !== KIND.FOUNDATION) { shatter(p, [vx, vy, vz], 8, 0.8); mark2(p); } else hurt(p, (k === KIND.WALL ? 150 : k === KIND.COLUMN ? 640 : 330) * I * (0.4 + R()), vx, vy, vz);
    if (b.fire && I > 0.08 && R() < b.fire * (0.3 + I)) ignite(p);
  }
  for (const o of bodies) { if (b.done.has(o)) continue; const F = J.HEAPF32, dx = F[o.ptr] - x, dy = F[o.ptr + 1] - y, dz = F[o.ptr + 2] - z, d = Math.hypot(dx, dy, dz); if (d > b.r || d > b.R * 1.3) continue; b.done.add(o); if (o.born > stepN - 3) continue; const I = b.power * Math.pow(Math.max(0, 1 - d / (b.R * 1.3)), 1.2), sp = 30 * I / (1 + o.mass / 30000), l = Math.max(d, 1); wake(o); F[o.mp] += dx / l * sp; F[o.mp + 1] += Math.max(dy / l, 0.25) * sp + 4 * I; F[o.mp + 2] += dz / l * sp; F[o.mp + 4] += (R() - 0.5) * 6 * I; F[o.mp + 6] += (R() - 0.5) * 6 * I; }
  return b.r < b.R * 2.3;
}
function mark2(p) { for (let i = adj0[p]; i < adj0[p + 1]; i++) bhp[adj[i * 2 + 1]] = 0; dirtyB.add(bldOf(p)); }
function wake(o) { if (!o.on) { bi.ActivateBody(o.id); o.on = true; } }

function quakeStep(dt) {
  const F = J.HEAPF32, sway = quakeStep.s; let any = false;
  for (const b of B) { sway[b.id * 3] = 0; sway[b.id * 3 + 1] = 0; sway[b.id * 3 + 2] = 0; }
  for (const q of quakes) {
    const e = quakeEnv(q, simT); if (simT > q.t0 + q.dur) { q.dead = true; continue; } if (e <= 0) continue; any = true;
    for (const b of B) {
      if (b.kind === 'props') continue; const d = Math.hypot(b.x - q.x, b.z - q.z), I = e * q.mag * Math.pow(Math.max(0, 1 - d / q.R), 0.8); if (I <= 0.01) continue;
      const w = 9.5 / Math.sqrt(1 + b.height * 0.09), ph = b.id * 2.4 + d * 0.12, A = I * (0.07 + 0.0085 * b.height); sway[b.id * 3] += A * (Math.sin(simT * w + ph) + 0.35 * Math.sin(simT * w * 2.7 + ph)); sway[b.id * 3 + 2] += A * (Math.cos(simT * w * 0.87 + ph * 1.3) + 0.35 * Math.sin(simT * w * 3.1)); sway[b.id * 3 + 1] = Math.max(sway[b.id * 3 + 1], I);
      if (b.kind !== 'building') { if (R() < I * 0.02) { const p = b.p0 + ((R() * (b.p1 - b.p0)) | 0); hurt(p, 20 * I * R()); } continue; }
      b.strain = (b.strain || 0) + I * dt * (0.7 + 0.6 * R()); const lim = b.weak * b.tough * 0.7;
      if (R() < I * dt * 0.013 * (b.p1 - b.p0)) { const p = b.p0 + ((R() * (b.p1 - b.p0)) | 0), k = kindOf(p); if (pState[p] === STATIC) { if (k === KIND.WALL || k === KIND.ROOFPROP || k === KIND.ROOF) hurt(p, 42 * R(), (R() - 0.5) * 3, 0, (R() - 0.5) * 3); else if (nDust++ < 20) ev(EV.DUST, D.pc[p * 3], D.pc[p * 3 + 1], D.pc[p * 3 + 2], 0.3, b.id); } }
      if (b.strain > lim && I > 0.12) {
        // Soft storey: supports on one level crack one after another until the load check gives up.
        if (b.soft === undefined) { b.soft = R() < 0.72 ? (R() * Math.min(2, b.storeys)) | 0 : (R() * b.storeys * 0.6) | 0; b.lean = R() * 6.28; ev(EV.IMPACT, b.x, b.y0 + b.soft * b.h, b.z, 11, 3); }
        if (R() < dt * 9) { const S = supports[b.id].S[b.soft]; if (S) { let best = -1, bs = -1e9; for (let n = 0; n < 5; n++) { const p = S[(R() * S.length) | 0]; if (pState[p] !== STATIC) continue; const s = (D.pc[p * 3] - b.x) * Math.cos(b.lean) + (D.pc[p * 3 + 2] - b.z) * Math.sin(b.lean) + R() * 6 + (kindOf(p) === KIND.COLUMN ? 9 : 0); if (s > bs) { bs = s; best = p; } } if (best >= 0) { hurt(best, 130 * R()); if (R() < 0.45) { shatter(best, [(R() - 0.5) * 3, 0, (R() - 0.5) * 3]); } dirtyB.add(b.id); } } }
      }
      if (I > 0.3 && b.strain > lim * 1.2 && R() < 0.0009 * I * b.storeys) ignite(b.p0 + ((R() * (b.p1 - b.p0)) | 0));
    }
    for (const o of bodies) { if ((o.idx + stepN) % 5) continue; const dx = F[o.ptr] - q.x, dz = F[o.ptr + 2] - q.z, I = e * q.mag * (1 - Math.hypot(dx, dz) / q.R); if (I < 0.15) continue; if (!o.on && R() < 0.04) wake(o); if (o.on && F[o.ptr + 1] < sampleH(H, F[o.ptr], F[o.ptr + 2]) + 9) { F[o.mp] += (R() - 0.5) * 1.5 * I; F[o.mp + 1] += R() * 0.7 * I; F[o.mp + 2] += (R() - 0.5) * 1.5 * I; } }
    if (R() < 0.35) { const a = R() * 6.28, d = Math.sqrt(R()) * q.R * 0.8, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d; if (Math.abs(x) < HALF && Math.abs(z) < HALF && nDust++ < 20) ev(EV.DUST, x, sampleH(H, x, z) + 0.2, z, 0.35, -1); }
    looseProps(q, e, dt);
  }
  quakes = quakes.filter((q) => !q.dead); if (any || quakeStep.was) for (const b of B) if (b.kind === 'building' || b.kind === 'wheel' || b.kind === 'prop') swayBuilding(b, sway[b.id * 3], sway[b.id * 3 + 2]); quakeStep.was = any; if (any) carsStop = simT + 6;
}
function looseProps(q, e, dt) { for (let n = 0; n < 6; n++) { const p = (R() * np) | 0, k = kindOf(p); if (pState[p] !== STATIC || (k !== KIND.LAMP && k !== KIND.PROP && k !== KIND.CAR && k !== KIND.TREE && k !== KIND.TANK)) continue; const I = e * q.mag * (1 - Math.hypot(D.pc[p * 3] - q.x, D.pc[p * 3 + 2] - q.z) / q.R); if (I > 0.2) hurt(p, 14 * I * R(), (R() - 0.5) * 2, 1, (R() - 0.5) * 2); } void dt; }
function swayBuilding(b, ax, az) {
  const top = Math.max(b.height, 6); for (let p = b.p0; p < b.p1; p++) { if (pState[p] !== STATIC || kindOf(p) === KIND.FOUNDATION) continue; const f = Math.pow(clamp((D.pc[p * 3 + 1] - b.y0) / top, 0, 1.2), 0.85); pPos[p * 3] = D.pc[p * 3] + ax * f; pPos[p * 3 + 1] = D.pc[p * 3 + 1]; pPos[p * 3 + 2] = D.pc[p * 3 + 2] + az * f; if (b.kind === 'wheel') continue; writePart(p); }
}

const ts = { x: 0, z: 0, s: 0, age: 0 };
const WIND = { [KIND.ROOF]: 1.7, [KIND.ROOFPROP]: 1.5, [KIND.WALL]: 1, [KIND.SLAB]: 0.3, [KIND.COLUMN]: 0.13, [KIND.TREE]: 0.85, [KIND.CAR]: 1.4, [KIND.LAMP]: 0.7, [KIND.PROP]: 0.7, [KIND.TANK]: 0.8, [KIND.BOAT]: 1.4, [KIND.WHEEL]: 0.6, [KIND.FOUNDATION]: 0 };
function wind(T, x, y, z, out) {
  const cx = ts.x + funnelX(y, simT, T), cz = ts.z + funnelZ(y, simT, T), dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz) + 0.01, rc = funnelR(y, T) + 2.5, k = r < rc ? r / rc : Math.pow(rc / r, 0.85), V = 66 * ts.s * T.power, hf = y > TORNADO_H * 0.75 ? 0 : 1, vt = V * k * hf, vr = -V * 0.36 * (r > rc * 0.8 ? Math.min(1, rc / r * 1.3) : -0.12) * hf, up = V * 0.66 * Math.exp(-((r / rc - 0.55) ** 2) * 1.5) * hf;
  out[0] = (-dz * vt + dx * vr) / r; out[1] = up; out[2] = (dx * vt + dz * vr) / r; out[3] = r; return out;
}
const wv = [0, 0, 0, 0];
function tornadoStep(dt) {
  const F = J.HEAPF32; for (const T of tornadoes) {
    tornadoState(T, simT, ts); if (ts.age > 27) { T.dead = true; continue; } if (ts.s < 0.05) continue; carsStop = Math.max(carsStop, simT + 3); const Rm = 38 * T.size;
    if (stepN % 3 === 0) for (let i = Math.floor((ts.x - Rm) / 6); i <= (ts.x + Rm) / 6; i++) for (let j = Math.floor((ts.z - Rm) / 6); j <= (ts.z + Rm) / 6; j++) for (let k = 3; k < 18; k++) {
      const l = hash.get(((i + 64) << 14) | ((j + 64) << 6) | k); if (!l) continue; for (const p of l) { if (pState[p] !== STATIC) continue; wind(T, D.pc[p * 3], D.pc[p * 3 + 1], D.pc[p * 3 + 2], wv); const s = Math.hypot(wv[0], wv[1], wv[2]); if (s < 21) continue; const e = WIND[kindOf(p)] ?? 1, d = e * ((s - 20) / 30) ** 2 * 40 * dt * 3; if (s > 30) breakGlass(p, wv[0] * 0.3, wv[2] * 0.3); if (d > 0.02) hurt(p, d, wv[0] * 0.28, wv[1] * 0.35, wv[2] * 0.28); }
    }
    for (const o of bodies) { const x = F[o.ptr], y = F[o.ptr + 1], z = F[o.ptr + 2], dx = x - ts.x, dz = z - ts.z; if (dx * dx + dz * dz > Rm * Rm * 1.6) continue; wind(T, x, y, z, wv); const s = Math.hypot(wv[0], wv[2]); if (s < 16) continue; if (!o.on) { if (active > LIMIT_ACTIVE || R() > 0.05 * o.drag) continue; wake(o); } const k = Math.min(0.5, o.drag * 0.95 * dt * (0.4 + s / 50)); F[o.mp] += (wv[0] - F[o.mp]) * k; F[o.mp + 1] += (wv[1] * 1.12 - F[o.mp + 1]) * k * (wv[1] > 5 ? 1.25 : 0.2); F[o.mp + 2] += (wv[2] - F[o.mp + 2]) * k; F[o.mp + 4] += (R() - 0.5) * 0.5; F[o.mp + 5] += 0.05; F[o.mp + 6] += (R() - 0.5) * 0.5; }
  }
  tornadoes = tornadoes.filter((t) => !t.dead);
}

function waterAt(W, x, z) { const i = Math.floor((x + HALF) / WCELL), j = Math.floor((z + HALF) / WCELL); if (i < 0 || j < 0 || i >= WN || j >= WN) return -1; return j * WN + i; }
function waterStep(dt) {
  const W = water.latest(), VO = WN * WN * 4, F = J.HEAPF32; quietWater = ctl[4] === 0;
  for (const o of bodies) {
    const x = F[o.ptr], y = F[o.ptr + 1], z = F[o.ptr + 2]; if (y > 22 || (!o.on && ((o.idx + stepN) & 7 || quietWater))) continue; const c = waterAt(W, x, z); if (c < 0) continue; const d = W[c * 4 + 1]; if (d < 0.12) continue; const eta = W[c * 4], sub = clamp((eta - (y - o.hy)) / (2 * o.hy), 0, 1); if (sub <= 0) continue;
    const u = W[VO + c * 2], w = W[VO + c * 2 + 1], sp = u * u + w * w; if (!o.on) { if (sp < 3 && o.rho > 0.9) continue; wake(o); }
    const buoy = GRAV * sub / Math.max(o.rho, 0.24), k = Math.min(0.6, sub * dt * (o.rho > 1.5 ? 1.5 : 2.6) * (1 + Math.sqrt(sp) * 0.08) * Math.pow(Math.min(1, 6000 / o.mass), 0.25)); F[o.mp + 1] += Math.min(buoy, 24) * dt; F[o.mp] += (u - F[o.mp]) * k; F[o.mp + 2] += (w - F[o.mp + 2]) * k; F[o.mp + 1] *= 1 - Math.min(0.5, sub * 2.6 * dt); const ad = 1 - Math.min(0.5, 2.2 * sub * dt); F[o.mp + 4] *= ad; F[o.mp + 5] *= ad; F[o.mp + 6] *= ad;
    if (o.float) { // righting moment and heading for boats
      const q = o.ptr + 4, r = rot(F[q], F[q + 1], F[q + 2], F[q + 3], 0, 1, 0); F[o.mp + 4] += -r[2] * -4 * dt * sub; F[o.mp + 6] += -r[0] * 4 * dt * sub * -1 * -1; if (o.moor && sp < 6) { F[o.mp] += (o.moor[0] - x) * 0.25 * dt; F[o.mp + 2] += (o.moor[1] - z) * 0.25 * dt; } else if (sp > 9) o.moor = null; }
    if (sub < 0.95 && sp > 12 && nImp < 9 && R() < 0.012) { nImp++; ev(EV.SPLASH, x, eta, z, Math.min(2, Math.sqrt(sp) * 0.12), 0, u, 0, w); }
  }
  if (quietWater || stepN % 4) return;
  // Moving water pushes on walls, columns and street furniture.
  for (let n = lowParts.length - 1; n >= 0; n--) {
    const p = lowParts[n]; if (pState[p] !== STATIC) { lowParts[n] = lowParts[lowParts.length - 1]; lowParts.pop(); continue; }
    const x = D.pc[p * 3], y = D.pc[p * 3 + 1], z = D.pc[p * 3 + 2]; let sp = 0, eta = -99, u = 0, w = 0; const k = kindOf(p), reach2 = k === KIND.WALL ? 1 : 0;
    for (let a = 0; a <= reach2 * 4; a++) { const c = waterAt(W, x + (a === 1 ? 2 : a === 2 ? -2 : 0), z + (a === 3 ? 2 : a === 4 ? -2 : 0)); if (c < 0 || W[c * 4 + 1] < 0.25) continue; const s = W[VO + c * 2] ** 2 + W[VO + c * 2 + 1] ** 2; if (W[c * 4] > eta) eta = W[c * 4]; if (s > sp) { sp = s; u = W[VO + c * 2]; w = W[VO + c * 2 + 1]; } }
    const depth = eta - (y - 1.4); if (depth < 0.35) continue; if (k === KIND.BOAT) continue; const load = sp * 0.75 + Math.max(0, depth - 0.8) * 5.5 * (k === KIND.WALL ? 1 : 0.25), th = k === KIND.WALL ? 26 : k === KIND.COLUMN ? 62 : k === KIND.CAR ? 1.5 : k === KIND.TREE ? 48 : k === KIND.LAMP ? 34 : k === KIND.SLAB ? 90 : k === KIND.PROP ? 34 : 40; if (load < th) continue;
    if (k === KIND.WALL) breakGlass(p, u, w); hurt(p, Math.min(60, (load - th) * 5.2 * dt * 4), u * 0.5, 0.5, w * 0.5);
  }
}

// ---- fire ----
const FLAM = { [KIND.WALL]: 0.7, [KIND.SLAB]: 1, [KIND.ROOF]: 1.6, [KIND.TREE]: 2.2, [KIND.CAR]: 1.2, [KIND.ROOFPROP]: 0.6, [KIND.PROP]: 0.7, [KIND.TANK]: 1.5, [KIND.COLUMN]: 0.12, [KIND.BOAT]: 1 };
function ignite(p, heat = 1) { if (p < 0 || p >= np || pHot[p] !== 0 || !FLAM[kindOf(p)] || fires.length >= MAX_FIRES || pState[p] >= SHATTERED) return; pHot[p] = 0.001; fires.push({ p, t: 0, life: 24 + R() * 30, heat }); }
function fireStep() {
  const dt = STEP * 6, W = water.latest(); let n = 0;
  for (let i = fires.length - 1; i >= 0; i--) {
    const f = fires[i], p = f.p; f.t += dt; const x = pPos[p * 3], y = pPos[p * 3 + 1], z = pPos[p * 3 + 2], c = waterAt(W, x, z); let out = f.t > f.life || pState[p] === GONE || pState[p] === SHATTERED; if (c >= 0 && W[c * 4 + 1] > 0.15 && W[c * 4] > y - 0.6) { out = true; ev(EV.STEAM, x, y, z, 1); }
    if (out) { fires[i] = fires[fires.length - 1]; fires.pop(); continue; }
    pHot[p] = Math.min(1, pHot[p] + dt * 0.05); const ch = (Math.min(1, pHot[p] * 1.6) * 255) | 0; for (let s = D.pi[p * 8 + 3], e = s + D.pi[p * 8 + 4]; s < e; s++) if (shardState[s * 4] < ch) { shardState[s * 4] = ch; stateDirty = true; } if (f.t > 1.2) breakGlass(p);
    if (R() < dt * 0.42) { const a = []; near(x, y + 1.5, z, 5.2, (q) => { if (pHot[q] === 0) a.push(q); }); if (a.length && R() < 0.85) { const q = a[(R() * a.length) | 0]; if (R() < (FLAM[kindOf(q)] || 0) * 0.62) ignite(q); } }
    if (f.t > 9 && pState[p] === STATIC) hurt(p, dt * (kindOf(p) === KIND.COLUMN ? 3 : 2.2)); if (kindOf(p) === KIND.TANK && f.t > 2.5) shatter(p, [0, 5, 0], 4, 1);
  }
  for (const f of fires) { const p = f.p, o = 4 + n++ * 4, e = Math.min(1, f.t * 0.7) * Math.min(1, (f.life - f.t) * 0.2); fireBuf[o] = pPos[p * 3]; fireBuf[o + 1] = pPos[p * 3 + 1]; fireBuf[o + 2] = pPos[p * 3 + 2]; fireBuf[o + 3] = Math.max(0.05, e); } fireBuf[0] = n;
}

// ---- output ----
function writePart(p) {
  const s0 = D.pi[p * 8 + 3], e = s0 + D.pi[p * 8 + 4], x = pPos[p * 3], y = pPos[p * 3 + 1], z = pPos[p * 3 + 2], a = pQ[p * 4], b = pQ[p * 4 + 1], c = pQ[p * 4 + 2], d = pQ[p * 4 + 3];
  for (let s = s0; s < e; s++) { const o = s * 8, i = s * 3, r = rot(a, b, c, d, so[i], so[i + 1], so[i + 2]); M[o] = x + r[0]; M[o + 1] = y + r[1]; M[o + 2] = z + r[2]; M[o + 4] = a; M[o + 5] = b; M[o + 6] = c; M[o + 7] = d; }
}
function readBody(b) {
  const F = J.HEAPF32, i = b.ptr, x = F[i], y = F[i + 1], z = F[i + 2], a = F[i + 4], e = F[i + 5], f = F[i + 6], g = F[i + 7];
  if (b.parts) { for (let n = 0; n < b.parts.length; n++) { const p = b.parts[n]; if (pBody[p] !== b) continue; const o = n * 7, r = rot(a, e, f, g, b.lp[o], b.lp[o + 1], b.lp[o + 2]); pPos[p * 3] = x + r[0]; pPos[p * 3 + 1] = y + r[1]; pPos[p * 3 + 2] = z + r[2]; const q = mul(a, e, f, g, b.lp[o + 3], b.lp[o + 4], b.lp[o + 5], b.lp[o + 6]); pQ[p * 4] = q[0]; pQ[p * 4 + 1] = q[1]; pQ[p * 4 + 2] = q[2]; pQ[p * 4 + 3] = q[3]; writePart(p); } }
  else { const o = b.shard * 8, q4 = b.part * 4, q = mul(a, e, f, g, -D.pq[q4], -D.pq[q4 + 1], -D.pq[q4 + 2], D.pq[q4 + 3]); M[o] = x; M[o + 1] = y; M[o + 2] = z; M[o + 4] = q[0]; M[o + 5] = q[1]; M[o + 6] = q[2]; M[o + 7] = q[3]; }
}

let trafficHold = 0;
function trafficStep(dt) {
  if (simT < trafficHold) return;
  for (const c of traffic) {
    const p = c.p; if (pState[p] !== STATIC) continue; const ax = c.axis, x = ax ? c.fix : c.s, z = ax ? c.s : c.fix; let want = simT < carsStop ? 0 : c.v; const a = 9 * c.dir; if (want && hazard[hz(x + (ax ? 0 : a), z + (ax ? a : 0))]) want = 0;
    for (const o of traffic) if (o !== c && o.axis === ax && o.fix === c.fix) { const g = (o.s - c.s) * c.dir; if (g > 0 && g < 8.5) want = Math.min(want, o.cur * 0.8); }
    c.cur += clamp(want - c.cur, -9 * dt, 3 * dt); c.s += c.cur * c.dir * dt; const E = ax ? (c.dir > 0 ? 31 : 150) : 150; if (c.s * c.dir > E) { c.s = ax ? (c.dir > 0 ? -150 : 31) : -150 * c.dir; }
    const nx = ax ? c.fix : c.s, nz = ax ? c.s : c.fix, y = sampleH(H, nx, nz) + 0.02 + D.plc[p * 3 + 1], lo = ax ? (c.dir > 0 ? c.s + 150 : 31 - c.s) : 150 - Math.abs(c.s), hi = ax ? (c.dir > 0 ? 31 - c.s : c.s + 150) : 150 - Math.abs(c.s), k = clamp(Math.min(lo, hi) / 4, 0, 1);
    pPos[p * 3] = nx; pPos[p * 3 + 1] = y; pPos[p * 3 + 2] = nz; D.pc[p * 3] = nx; D.pc[p * 3 + 1] = y; D.pc[p * 3 + 2] = nz; pPend[p * 3] = ax ? 0 : c.cur * c.dir; pPend[p * 3 + 2] = ax ? c.cur * c.dir : 0; writePart(p); const s0 = D.pi[p * 8 + 3]; M[s0 * 8 + 3] = k;
    const nk = hk(nx, y, nz); if (nk !== c.k) { const l = hash.get(c.k); if (l) l.splice(l.indexOf(p), 1); c.k = nk; if (!hash.has(nk)) hash.set(nk, []); hash.get(nk).push(p); }
  }
  if (wheelOn && wheel) {
    wheelAng += dt * 0.16; const s = Math.sin(wheelAng / 2), c = Math.cos(wheelAng / 2), [ax, ay, az] = wheel.axis; void az;
    for (const p of wheel.list) { const r = rot(0, 0, s, c, D.pc[p * 3] - wheel.cx(p), D.pc[p * 3 + 1] - wheel.cy(p), 0); if (D.pi[p * 8 + 6] === 1) { pPos[p * 3] = ax + r[0]; pPos[p * 3 + 1] = ay + r[1]; pQ[p * 4] = 0; pQ[p * 4 + 1] = 0; pQ[p * 4 + 2] = s; pQ[p * 4 + 3] = c; } else { const o = wheel.off(p), q = rot(0, 0, s, c, o[0], o[1], 0); pPos[p * 3] = ax + q[0]; pPos[p * 3 + 1] = ay + q[1] + (D.pc[p * 3 + 1] - ay - o[1]); } writePart(p); }
  }
}

function step(dt) {
  const t0 = performance.now(); simT += dt; stepN++; nImp = nDust = nGlass = nChunk = 0;
  blasts = blasts.filter((b) => runBlast(b, dt)); if (quakes.length || quakeStep.was) quakeStep(dt); if (tornadoes.length) tornadoStep(dt); waterStep(dt); trafficStep(dt); if (stepN % 6 === 0) fireStep();
  solve(t0 + 5);
  if (pendingWake.length) { const w = pendingWake; pendingWake = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; const flush = () => { if (x0 > x1) return; const bx = new J.AABox(new J.Vec3(x0 - 4, y0 - 3, z0 - 4), new J.Vec3(x1 + 4, y1 + 4, z1 + 4)); bi.ActivateBodiesInAABox(bx, bpF, olF); J.destroy(bx); x0 = y0 = z0 = 1e9; x1 = y1 = z1 = -1e9; }; for (let i = 0; i < w.length; i += 3) { if (x0 < x1 && (Math.abs(w[i] - x0) > 45 || Math.abs(w[i + 2] - z0) > 45)) flush(); x0 = Math.min(x0, w[i]); x1 = Math.max(x1, w[i]); y0 = Math.min(y0, w[i + 1]); y1 = Math.max(y1, w[i + 1]); z0 = Math.min(z0, w[i + 2]); z1 = Math.max(z1, w[i + 2]); } flush(); }
  let F = J.HEAPF32; const g = GRAV * dt; for (const b of bodies) { if (!b.on) continue; const m = b.mp; b.vx = F[m]; b.vy = F[m + 1] - g; b.vz = F[m + 2]; }
  jolt.Step(dt, 1); F = J.HEAPF32; active = 0; const hits = [], gone = [];
  for (const b of bodies) {
    b.on = b.j.IsActive(); if (!b.on) { if (b.was) { readBody(b); b.was = false; } continue; } b.was = true; active++; const i = b.ptr, m = b.mp, x = F[i], y = F[i + 1], z = F[i + 2];
    if (!(Math.abs(x) < 260 && Math.abs(z) < 260 && y > -40)) { gone.push(b); continue; }
    const gy = Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1 ? sampleH(H, x, z) : baseHeight(x, z); if (y < gy - 0.35) { F[i + 1] = gy + 0.15; F[m + 1] = Math.max(0, F[m + 1]) * 0.3; F[m] *= 0.6; F[m + 2] *= 0.6; }
    const dx = F[m] - b.vx, dy = F[m + 1] - b.vy, dz = F[m + 2] - b.vz, a = dx * dx + dy * dy + dz * dz; if (a > 6 && stepN - b.born > 2) hits.push([b, dx, dy, dz, Math.sqrt(a)]); readBody(b);
  }
  for (const b of gone) { if (b.parts) for (const p of b.parts) hidePart(p); else hideShard(b.shard); kill(b); }
  hits.sort((p, q) => q[4] - p[4]); let k = 0; for (const [b, x, y, z, a] of hits) { if (b.dead) continue; if (k++ > 260) break; impact(b, x, y, z, a); }
  ring.beginWrite().set(M); ring.endWrite(simT); if (stateDirty) { stateDirty = false; Atomics.add(ctl, 1, 1); }
  stepMs = stepMs * 0.9 + (performance.now() - t0) * 0.1; ctl[2] = (stepMs * 1000) | 0; ctl[3] = active; ctl[5] = bodies.length;
}

function resetWorld() {
  while (bodies.length) kill(bodies[bodies.length - 1]); for (let p = 0; p < np; p++) if (pStat[p]) { const id = pStat[p].GetID(); bi.RemoveBody(id); bi.DestroyBody(id); pStat[p] = null; }
  R = rng(seed += 17); D.pc.set(restPc); pState.fill(STATIC); pBody = new Array(np).fill(null); pPos.set(D.pc); pPend.fill(0); pHot.fill(0); pGhp.set(D.pgs); bhp.set(D.bs); sState.fill(0); hazard.fill(0);
  for (let p = 0; p < np; p++) { pQ[p * 4] = pQ[p * 4 + 1] = pQ[p * 4 + 2] = 0; pQ[p * 4 + 3] = 1; } for (let s = 0; s < ns; s++) M[s * 8 + 3] = 1; for (let p = 0; p < np; p++) writePart(p);
  for (let i = 0; i < ns; i++) { shardState[i * 4] = 0; shardState[i * 4 + 1] = 255; } stateDirty = true; dirtyB.clear(); dirtyC.clear(); recheck.clear(); blasts = []; quakes = []; tornadoes = []; fires = []; fireBuf[0] = 0; pendingWake = []; wheelOn = true; wheelAng = 0; carsStop = 0; quakeStep.was = false;
  hash = new Map(); for (let p = 0; p < np; p++) { const k = hk(D.pc[p * 3], D.pc[p * 3 + 1], D.pc[p * 3 + 2]); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(p); }
  for (const c of traffic) { c.s = c.s0; c.cur = c.v; c.k = hk(D.pc[c.p * 3], D.pc[c.p * 3 + 1], D.pc[c.p * 3 + 2]); } for (const b of B) { b.strain = 0; b.soft = undefined; b.weak = 0.9 + R() * 3.1; }
  solidN.fill(0); solid.fill(0); solidCells = new Array(np).fill(null); lowParts = []; const moving = new Set(traffic.map((c) => c.p));
  for (let p = 0; p < np; p++) {
    const k = kindOf(p), b = B[bldOf(p)]; if (!moving.has(p) && k !== KIND.BOAT) addStatic(p); if (D.pc[p * 3 + 1] < 17 && k !== KIND.FOUNDATION) lowParts.push(p);
    if (k === KIND.WALL && b.kind === 'building' && storeyOf(p) === 0) { const o = D.pbox0[p] * 6, cs = new Set(), hx = D.box[o + 3], hz2 = D.box[o + 5]; for (let u = -1; u <= 1; u += 0.25) { const r = rot(D.pq[p * 4], D.pq[p * 4 + 1], D.pq[p * 4 + 2], D.pq[p * 4 + 3], hx > hz2 ? hx * u * 0.98 : 0, 0, hx > hz2 ? 0 : hz2 * u * 0.98), c = waterAt(null, D.pc[p * 3] + r[0], D.pc[p * 3 + 2] + r[2]); if (c >= 0) cs.add(c); } solidCells[p] = [...cs]; for (const c of cs) { solidN[c]++; solid[c] = 1; } }
  }
  terrainCollider(); for (let p = 0; p < np; p++) if (kindOf(p) === KIND.BOAT) { const b = makeCluster([p], [0, 0, 0], [0, 0, 0]); b.float = true; b.moor = [D.pc[p * 3], D.pc[p * 3 + 2]]; } sys.OptimizeBroadPhase(); ring.beginWrite().set(M); ring.endWrite(simT); Atomics.add(ctl, 1, 1);
}
let restPc;

async function init(m) {
  const mod = await import(m.joltUrl); J = await mod.default(); D = m.data; B = m.buildings; H = m.height; HF = null; void HF; ring = new Ring(m.ring, m.ns * 8); water = new Ring(m.water, WN * WN * 6); solid = m.solid; shardState = m.shardState; fireBuf = m.fires; ctl = m.ctl; np = D.np; ns = D.ns; nb = D.nb; restPc = D.pc.slice();
  const s = new J.JoltSettings(); s.mMaxBodies = 22000; s.mMaxBodyPairs = 32000; s.mMaxContactConstraints = 14000; s.mMaxWorkerThreads = m.threads;
  const of = new J.ObjectLayerPairFilterTable(2); of.EnableCollision(0, 1); of.EnableCollision(1, 1); const bp = new J.BroadPhaseLayerInterfaceTable(2, 2); bp.MapObjectToBroadPhaseLayer(0, new J.BroadPhaseLayer(0)); bp.MapObjectToBroadPhaseLayer(1, new J.BroadPhaseLayer(1));
  s.mObjectLayerPairFilter = of; s.mBroadPhaseLayerInterface = bp; s.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(bp, 2, of, 2); jolt = new J.JoltInterface(s); J.destroy(s); sys = jolt.GetPhysicsSystem(); bi = sys.GetBodyInterfaceNoLock();
  const ps = sys.GetPhysicsSettings(); ps.mNumVelocitySteps = 6; ps.mNumPositionSteps = 2; ps.mTimeBeforeSleep = 0.4; ps.mPointVelocitySleepThreshold = 0.13; sys.SetPhysicsSettings(ps); v3 = new J.Vec3(0, 0, 0); v3b = new J.Vec3(0, 0, 0); void v3b; rv3 = new J.RVec3(0, 0, 0); qt = new J.Quat(0, 0, 0, 1); bpF = new J.BroadPhaseLayerFilter(); olF = new J.ObjectLayerFilter(); void idF;
  pState = new Uint8Array(np); pStat = new Array(np).fill(null); pPos = new Float32Array(np * 3); pQ = new Float32Array(np * 4); pPend = new Float32Array(np * 3); pHot = new Float32Array(np); pGhp = new Float32Array(np); bhp = new Float32Array(nb); sState = new Uint8Array(ns); so = new Float32Array(ns * 3); M = new Float32Array(ns * 8); seen.a = new Int32Array(np); reach.d = new Float32Array(np); quakeStep.s = new Float32Array(B.length * 3); hazard = new Uint8Array(4096); solidN = new Uint8Array(WN * WN);
  for (let i = 0; i < ns; i++) { const p = D.sp[i]; for (let k = 0; k < 3; k++) so[i * 3 + k] = D.sc[i * 3 + k] - D.pc[p * 3 + k]; }
  const deg = new Int32Array(np + 1); for (let i = 0; i < nb * 2; i++) deg[D.bi[i] + 1]++; for (let i = 0; i < np; i++) deg[i + 1] += deg[i]; adj0 = deg.slice(); const at = deg.slice(); adj = new Int32Array(nb * 4); for (let i = 0; i < nb; i++) { const a = D.bi[i * 2], b = D.bi[i * 2 + 1]; let k = at[a]++; adj[k * 2] = b; adj[k * 2 + 1] = i; k = at[b]++; adj[k * 2] = a; adj[k * 2 + 1] = i; }
  traffic = m.traffic.map(([p, axis, fix, dir, s, v]) => ({ p, axis, fix, dir, s, s0: s, v, cur: v, k: 0 }));
  const wb = B[m.wheelBld], wl = []; for (let p = wb.p0; p < wb.p1; p++) if (D.pi[p * 8 + 6]) wl.push(p); const off = new Map(), n = 16; wl.filter((p) => D.pi[p * 8 + 6] === 2).forEach((p, i) => { const a = i * 2 / n * Math.PI * 2; off.set(p, [Math.cos(a) * 11.5, Math.sin(a) * 11.5]); }); wheel = { axis: m.axis, list: wl, cx: () => m.axis[0], cy: () => m.axis[1], off: (p) => off.get(p) };
  resetWorld(); initSupports(); postMessage({ type: 'ready' });
}

const flush = () => { if (events.length) { const a = new Float32Array(events); events = []; postMessage({ type: 'ev', ev: a }, [a.buffer]); } };
const cmds = {
  tick(m) { while (simT < m.want - 1e-5) step(STEP); flush(); },
  meteor(m) { blasts.push(mkBlast(m.x, m.y, m.z, m.R, m.power, 0.17, m.crater)); carsStop = simT + 8; for (let i = 0; i < 5; i++) hazard[hz(m.x + (R() - 0.5) * 20, m.z + (R() - 0.5) * 20)] = 1; },
  terrain(m) { terrainCollider(); const r = Math.max(8, m.r || 10); pendingWake.push(m.x - r, -5, m.z - r, m.x + r, 20, m.z + r); near(m.x, sampleH(H, m.x, m.z), m.z, r * 1.2, (p, d) => { if (kindOf(p) !== KIND.FOUNDATION && anchored(p) && d < r * 0.95) hurt(p, 1e4, 0, 1, 0); }); },
  quake(m) { quakes.push(m.q); }, tornado(m) { tornadoes.push(m.t); }, tsunami() { carsStop = simT + 10; },
  reset() { resetWorld(); trafficHold = simT + 0.05; events = []; Atomics.add(ctl, 7, 1); },
};
onmessage = (e) => { const m = e.data; if (m.type === 'init') init(m).catch((x) => postMessage({ type: 'error', msg: String(x && x.stack || x) })); else { try { cmds[m.type]?.(m); } catch (x) { postMessage({ type: 'error', msg: String(x && x.stack || x) }); } } };
void EV_STRIDE; void MAT;
