// Procedural buildings. Everything is built from storeys of bays: columns, slab tiles, wall panels.
import { SIDE, UP, KIND, MAT } from './builder.js';
import { RHO } from '../core/config.js';
import { qaxis, qmul, qrot } from '../core/math.js';

const T = 0.26, ST = 0.3; // wall and slab thickness
const FR = { c: [176, 168, 156], m: MAT.FRACTURE }, CEIL = { c: [214, 210, 202], m: MAT.INTERIOR };
const tint = (c, r, a = 14) => { const d = (r() - 0.5) * a; return c.map((x) => Math.max(0, Math.min(255, x + d))); };
export const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const PASTEL = [0xd9c9a8, 0xb9c7b0, 0xc9b3a6, 0xa9bac6, 0xd3bfa1, 0xc7a9a0, 0xb4b4c4, 0xe0d6c4].map(hex);
const FLOORS = [0x8a6240, 0x9c7650, 0x6f4b32, 0x77787a, 0x8d8f88, 0xa58b6a].map(hex);
const FURN = [0x9b3b34, 0x3f6a8c, 0xc7a03c, 0x4f7a55, 0xe6e0d4, 0x5c4232, 0x8a8fa0, 0xb8693a].map(hex);

function openings(style, W, H, s, r) {
  const n = style.win ?? 2, w = style.ww ?? 1.25, v0 = style.sill ?? 0.95, v1 = Math.min(H - 0.42, v0 + (style.wh ?? 1.6)), out = [];
  const g = W / n; for (let i = 0; i < n; i++) out.push([g * (i + 0.5) - w / 2, g * (i + 0.5) + w / 2]);
  return { wins: out, v0, v1 };
}

// One wall panel. pl/o describe the outer plane, W x H the panel, style the look.
function wallPanel(B, part, pl, o, W, H, style, s, uo) {
  const r = B.rand, front = { c: tint(style.wall, r, 7), m: style.wmat, p1: s === 0 ? 1 : 0 }, back = { c: tint(style.inner || PASTEL[(part.ix * 7 + part.iz * 3 + s) % PASTEL.length], r, 8), m: MAT.INTERIOR };
  const P = (u, v, d) => [o[0] + pl.U[0] * u + pl.V[0] * v + pl.N[0] * d, o[1] + pl.U[1] * u + pl.V[1] * v + pl.N[1] * d, o[2] + pl.U[2] * u + pl.V[2] * v + pl.N[2] * d];
  const glass = (u0, u1, v0, v1, d, frame, tintc = 0) => { B.solid = false; const w = u1 - u0, h = v1 - v0; B.quad(P(u0, v0, d), P(u1, v0, d), P(u1, v1, d), P(u0, v1, d), [Math.min(255, w * 32), Math.min(255, h * 48), frame, tintc], MAT.GLASS, [0, 0, w, 0, w, h, 0, h], (r() * 255) | 0, s); B.solid = true; };
  const slabBox = (u0, u1, v0, v1, d0, d1, c, m, mask = 63 - 4) => {
    // box in panel space (front, sides, top, bottom)
    const a = P(u0, v0, d1), b = P(u1, v0, d1), c1 = P(u1, v1, d1), d = P(u0, v1, d1), e = P(u0, v0, d0), f = P(u1, v0, d0), g = P(u1, v1, d0), h = P(u0, v1, d0);
    if (mask & 1) B.quad(a, b, c1, d, c, m); if (mask & 2) B.quad(b, f, g, c1, c, m); if (mask & 8) B.quad(e, a, d, h, c, m); if (mask & 16) B.quad(d, c1, g, h, c, m); if (mask & 32) B.quad(e, f, b, a, c, m); if (mask & 4) B.quad(f, e, h, g, c, m);
  };
  if (style.curtain && !(s === 0 && style.shop)) {
    // Glass curtain wall: spandrel band, two panes, mullions.
    const sp = style.spandrel ?? 0.75, mc = style.mull, um = W / 2 + (r() - 0.5) * 0.6, fr = { c: style.wall, m: MAT.METAL }, th = 0.16;
    for (const [a, b] of [[0, um], [um, W]]) { B.shard(); B.prism([[a, 0], [b, 0], [b, sp], [a, sp]], pl, o, -th, 0, fr, back, FR, [uo, 0]); if (a === 0) { glass(0, W / 2, sp, H, -0.06, 60, style.gt); glass(W / 2, W, sp, H, -0.06, 60, style.gt); } B.solid = false; slabBox(a ? W - 0.05 : -0.05, a ? W + 0.05 : 0.05, 0, H, -0.1, style.fin ?? 0.1, mc, MAT.METAL); if (!a) slabBox(W / 2 - 0.04, W / 2 + 0.04, 0, H, -0.1, 0.06, mc, MAT.METAL); B.solid = true; }
    B.shard(); B.prism([[0, H - 0.18], [W, H - 0.18], [W, H], [0, H]], pl, o, -th, 0.02, { c: mc, m: MAT.METAL }, back, FR);
    return;
  }
  let op = openings(style, W, H, s, r), shop = s === 0 && style.shop, garage = style.garage && s === 0;
  if (shop) op = { wins: [[0.35, W * 0.62], [W * 0.62 + 0.35, W - 0.35]], v0: 0, v1: H - 0.75 };
  if (style.blank && style.blank(part, s)) op = { wins: [], v0: 0, v1: 0 };
  if (garage) op = { wins: [[0.6, W - 0.6]], v0: 0, v1: H - 0.8 };
  const polys = B.crackWall(W, H, op.wins, op.v0, op.v1);
  const rev = (a, b) => { const onW = (x) => op.wins.some((w) => Math.abs(x - w[0]) < 1e-4 || Math.abs(x - w[1]) < 1e-4); return (Math.abs(a[0] - b[0]) < 1e-4 && onW(a[0]) && a[1] >= op.v0 - 0.2 && b[1] <= op.v1 + 0.2) || (Math.abs(a[1] - b[1]) < 1e-4 && (Math.abs(a[1] - op.v0) < 1e-4 || Math.abs(a[1] - op.v1) < 1e-4)); };
  polys.forEach((p, i) => {
    B.shard(); B.prism(p, pl, o, -T, 0, front, back, FR, [uo, 0], rev);
    if (i === polys.length - 1) {
      for (const [k, w] of op.wins.entries()) {
        if (garage) { B.solid = false; B.quad(P(w[0], 0, -0.15), P(w[1], 0, -0.15), P(w[1], op.v1, -0.15), P(w[0], op.v1, -0.15), [150, 154, 158], MAT.METAL); B.solid = true; continue; }
        glass(w[0], w[1], op.v0, op.v1, -0.13, shop ? 30 : style.frame ?? 235, 0);
        B.solid = false;
        if (!shop && style.sills !== false) slabBox(w[0] - 0.1, w[1] + 0.1, op.v0 - 0.12, op.v0, -0.05, 0.12, style.trim, MAT.PLASTER, 57);
        if (style.shutters && s > 0) for (const q of [-1, 1]) { const x = q < 0 ? w[0] - 0.42 : w[1] + 0.04; slabBox(x, x + 0.38, op.v0, op.v1, 0, 0.06, style.shutters, MAT.WOOD, 59); }
        if (style.balcony && s > 0 && style.balcony(part, s, k)) {
          const a = w[0] - 0.45, b = w[1] + 0.45, d = 1.15; slabBox(a, b, 0.02, 0.16, 0, d, style.trim, MAT.PLASTER, 59);
          slabBox(a, b, 1.0, 1.06, d - 0.06, d, style.rail || [60, 64, 70], MAT.METAL, 63); slabBox(a, b, 0.16, 1.0, d - 0.04, d - 0.02, style.railp || [178, 196, 200], MAT.METAL, 5);
          for (const x of [a, b - 0.05]) slabBox(x, x + 0.05, 0.16, 1.06, 0, d, style.rail || [60, 64, 70], MAT.METAL, 10);
        }
        B.solid = true;
      }
      if (shop) { B.solid = false; const c = style.awn[(part.ix + part.iz) % style.awn.length], a = P(0.2, H - 0.7, 0.02), b = P(W - 0.2, H - 0.7, 0.02), e = P(W - 0.2, H - 1.25, 1.35), f = P(0.2, H - 1.25, 1.35), W2 = W - 0.4; B.quad(f, e, b, a, c, MAT.FABRIC, [0, 0, W2, 0, W2, 1.4, 0, 1.4]); B.quad(a, b, e, f, c, MAT.FABRIC, [0, 1.4, W2, 1.4, W2, 0, 0, 0]); B.quad(P(0.2, H - 1.45, 1.35), P(W - 0.2, H - 1.45, 1.35), e, f, c, MAT.FABRIC, [0, 0, W2, 0, W2, 0.2, 0, 0.2]); slabBox(0.3, W - 0.3, H - 0.62, H - 0.12, 0, 0.1, style.sign[(part.ix * 3 + part.iz) % style.sign.length], MAT.LAMP, 59); B.solid = true; }
    }
  });
  if (style.band && s > 0) { B.solid = false; slabBox(-0.02, W + 0.02, -0.12, 0.12, -0.02, 0.1, style.trim, MAT.PLASTER, 57); B.solid = true; }
}

function slabTile(B, part, x0, z0, W, D, y, top, roof, s, furnish) {
  const r = B.rand, polys = B.crackRect(W, D), o = [x0, y, z0 + D];
  polys.forEach((p, k) => {
    B.shard(); B.prism(p, UP, o, -ST, 0, top, CEIL, FR, [x0, -z0 - D]);
    B.solid = false;
    if (k % 2 === 0) { // rebar hidden inside the neighbour until the slab breaks
      const [a, b] = k === 0 ? [p[1], p[3]] : [p[1], p[3]];
      for (const t of [0.25, 0.7]) { const u = a[0] + (b[0] - a[0]) * t, w = a[1] + (b[1] - a[1]) * t, dir = k === 0 ? 1 : -1; B.bar([o[0] + u - dir * 0.05, y - 0.15, o[2] - w], [o[0] + u + dir * 0.5, y - 0.15 - r() * 0.05, o[2] - w - 0.1], 0.02, [96, 62, 44], MAT.REBAR); }
    }
    if (furnish && !roof && r() < 0.55) {
      const cx = o[0] + W * (k === 0 || k === 3 ? 0.25 : 0.75), cz = o[2] - D * (k < 2 ? 0.25 : 0.75), c = r.pick(FURN), t = r();
      if (t < 0.3) { B.box(cx - 0.95, y, cz - 0.6, cx + 0.95, y + 0.42, cz + 0.6, [226, 220, 208], MAT.INTERIOR, 31); B.box(cx - 0.3, y + 0.42, cz - 0.62, cx + 0.95, y + 0.52, cz + 0.62, c, MAT.INTERIOR, 31); }
      else if (t < 0.55) { B.box(cx - 0.7, y + 0.68, cz - 0.4, cx + 0.7, y + 0.75, cz + 0.4, [140, 100, 62], MAT.WOOD); B.box(cx - 0.6, y, cz - 0.3, cx - 0.5, y + 0.68, cz + 0.3, [90, 70, 50], MAT.WOOD, 15); B.box(cx + 0.5, y, cz - 0.3, cx + 0.6, y + 0.68, cz + 0.3, [90, 70, 50], MAT.WOOD, 15); }
      else if (t < 0.75) B.box(cx - 0.9, y, cz - 0.18, cx + 0.3, y + 1.9, cz + 0.2, c, MAT.WOOD, 31);
      else B.box(cx - 1.05, y, cz - 0.05, cx + 1.05, y + 2.5, cz + 0.06, PASTEL[(s * 3 + k) % PASTEL.length], MAT.INTERIOR, 31);
    }
    B.solid = true;
  });
}

// Generic storey/bay building. cells(ix,iz,s) says which bays exist, so setbacks and courtyards come free.
export function framed(B, H0, opt) {
  const { x, z, yaw = 0, nx, nz, bx = 5, bz = 5, storeys, h = 3.3, style, name = 'building', cells = () => true, masonry = false, parapet = 0.8, pitched = null, tough = 1 } = opt;
  const r = B.rand, y0 = H0(x, z) + 0.12, q = qaxis(0, 1, 0, yaw), W = nx * bx, D = nz * bz, X = (i) => -W / 2 + i * bx, Z = (j) => -D / 2 + j * bz;
  const bld = B.building({ name, x, z, yaw, w: W, d: D, y0, h, storeys, masonry, tough, height: storeys * h, kind: 'building', tone: style.curtain ? [176, 178, 178] : style.wall });
  B.frame([x, y0, z], q);
  const has = (i, j, s) => i >= 0 && j >= 0 && i < nx && j < nz && s < storeys && cells(i, j, s), key = (i, j, s) => (s * 64 + j) * 64 + i, col = new Map(), slab = new Map(), wall = new Map(), rho = masonry ? RHO.brick : RHO.concrete;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (has(i, j, 0)) {
    const p = B.part(KIND.FOUNDATION, { s: -1, ix: i, iz: j, anchor: true, rho: 2.3 }); B.shard(); B.box(X(i) - 0.15, -2.2, Z(j) - 0.15, X(i + 1) + 0.15, 0, Z(j + 1) + 0.15, style.base || [148, 144, 136], MAT.STONE, 31); slab.set(key(i, j, -1), p);
  }
  for (let s = 0; s < storeys; s++) {
    const y = s * h, hs = h - ST;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (!has(i, j, s)) continue; const below = slab.get(key(i, j, s - 1)), cx = X(i) + bx / 2, cz = Z(j) + bz / 2;
      let c = null;
      if (!masonry || nx * nz > 2) { const w = masonry ? 0.2 : 0.24 + 0.012 * (storeys - s); c = B.part(KIND.COLUMN, { s, ix: i, iz: j, rho }); for (const [a, b] of [[0, 0.52], [0.52, 1]]) { B.shard(); B.box(cx - w, y + hs * a, cz - w, cx + w, y + hs * b, cz + w, [188, 182, 172], MAT.INTERIOR); } B.bond(c, below, 100, 0); col.set(key(i, j, s), c); }
      const roof = !has(i, j, s + 1), pit = roof && pitched, t = B.part(KIND.SLAB, { s, ix: i, iz: j, rho, roof }), top = roof && !pit ? { c: style.roof || [122, 120, 116], m: style.roofm ?? MAT.GRAVEL } : { c: r.pick(FLOORS), m: MAT.WOOD };
      slabTile(B, t, X(i), Z(j), bx, bz, y + h, top, roof, s, true); slab.set(key(i, j, s), t);
      if (c) B.bond(c, t, 100, 0);
      for (const [di, dj] of [[-1, 0], [0, -1]]) { const nb = slab.get(key(i + di, j + dj, s)); if (nb && nb !== t) B.bond(t, nb, 55, 1); }
    }
    // Outer walls, and parapets where the storey above is missing.
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) for (let k = 0; k < 4; k++) {
      const dx = k === 1 ? 1 : k === 3 ? -1 : 0, dz = k === 0 ? 1 : k === 2 ? -1 : 0, para = !has(i, j, s) && has(i, j, s - 1) && !pitched && parapet > 0 && !has(i + dx, j + dz, s - 1), top = s === storeys - 1 && has(i, j, s) && !has(i + dx, j + dz, s) && !pitched && parapet > 0;
      const mk = (st, HH, isPara) => {
        const len = k % 2 ? bz : bx, conv = k % 2, t0 = conv && !has(i, j + (k === 1 ? 1 : -1), Math.min(st, storeys - 1) - (isPara ? 1 : 0)) ? T : 0, t1 = conv && !has(i, j + (k === 1 ? -1 : 1), Math.min(st, storeys - 1) - (isPara ? 1 : 0)) ? T : 0;
        const o = k === 0 ? [X(i), st * h, Z(j + 1)] : k === 1 ? [X(i + 1), st * h, Z(j + 1) - t0] : k === 2 ? [X(i + 1), st * h, Z(j)] : [X(i), st * h, Z(j) + t0], uo = k === 0 ? X(i) + W : k === 1 ? D - Z(j + 1) : k === 2 ? W - X(i + 1) : Z(j) + D;
        const p = B.part(isPara ? KIND.ROOFPROP : KIND.WALL, { s: st, ix: i, iz: j, side: k, rho, fill: style.curtain && !isPara ? 0.5 : 0.75 });
        if (isPara) { const poly = [[0, 0], [len, 0], [len, HH], [0, HH]]; B.shard(); B.prism(poly, SIDE[k], o, -0.22, 0.03, { c: style.trim, m: style.curtain ? MAT.METAL : MAT.PLASTER }, { c: style.trim, m: MAT.PLASTER }, FR); } else wallPanel(B, p, SIDE[k], o, len - t0 - t1, h, style, st, uo);
        const under = slab.get(key(i, j, st - 1)), over = isPara ? null : slab.get(key(i, j, st)), wb = wall.get(key(i, j, st - 1) * 4 + k);
        B.bond(p, under, isPara ? 14 : masonry ? 60 : 30, masonry && !isPara ? 0 : 2); B.bond(p, over, masonry ? 60 : 30, masonry ? 0 : 2); if (wb && !isPara) B.bond(p, wb, 16, 2);
        for (const [ni, nj] of [[i - 1, j], [i, j - 1]]) { const wn = wall.get(key(ni, nj, st) * 4 + k); if (wn) B.bond(p, wn, 14, 2); }
        wall.set(key(i, j, st) * 4 + k, p);
      };
      if (has(i, j, s) && !has(i + dx, j + dz, s)) mk(s, h, false);
      if (para) mk(s, parapet, true); if (top) mk(s + 1, parapet, true);
    }
  }
  if (pitched) gable(B, bld, { X, Z, nx, nz, bx, bz, W, D, y: storeys * h, style, slab, key, storeys, x, z, y0, yaw, ...pitched });
  else roofProps(B, { X, Z, nx, nz, bx, bz, has, slab, key, storeys, h, style, opt });
  return bld;
}

function gable(B, bld, g) {
  const { X, Z, nx, nz, bz, bx, W, D, y, style, slab, key, storeys, rise = 2.6, over = 0.45, x, y0, z, yaw } = g, r = B.rand, along = W >= D, L = along ? W : D, S = along ? D : W, half = S / 2, len = Math.hypot(half + over, rise * (half + over) / half), ang = Math.atan2(rise, half);
  const yq = qaxis(0, 1, 0, yaw + (along ? 0 : Math.PI / 2)), n = along ? nx : nz, seg = L / n, O = [x, y0, z], tiles = [[], []], cellAt = (u, side) => { const i = along ? u : side ? nx - 1 : 0, j = along ? (side ? 0 : nz - 1) : n - 1 - u; return slab.get(key(Math.min(i, nx - 1), Math.max(0, j), storeys - 1)); };
  // Gable end walls
  B.frame(O, yq);
  for (const e of [0, 1]) {
    const p = B.part(KIND.WALL, { s: storeys, ix: 0, iz: 0, rho: 1.9, fill: 0.7 }), front = { c: tint(style.wall, r, 6), m: style.wmat }, back = { c: [170, 150, 128], m: MAT.WOOD }, o = e ? [L / 2, y, half] : [-L / 2, y, -half], pl = e ? SIDE[1] : SIDE[3], m = half + (r() - 0.5);
    B.shard(); B.prism([[0, 0], [m, 0], [half, rise]], pl, o, -T, 0, front, back, FR); B.shard(); B.prism([[m, 0], [S, 0], [half, rise]], pl, o, -T, 0, front, back, FR);
    B.bond(p, cellAt(e ? n - 1 : 0, 0), 40, 2); B.bond(p, cellAt(e ? n - 1 : 0, 1), 40, 2); tiles['g' + e] = p;
  }
  for (const s of [0, 1]) for (let k = 0; k < n; k++) {
    // Each slope is its own tilted frame: x along the ridge, z down the slope.
    const q = qmul(yq, qmul(qaxis(0, 1, 0, s ? Math.PI : 0), qaxis(1, 0, 0, ang))), top = qrot(yq, [0, y + rise + 0.1, 0]);
    B.frame([O[0] + top[0], O[1] + top[1], O[2] + top[2]], q);
    const p = B.part(KIND.ROOF, { s: storeys, ix: k, iz: s, rho: 1.1, fill: 0.7 }), a = -L / 2 + (s ? n - 1 - k : k) * seg - ((s ? k === n - 1 : k === 0) ? 0.3 : 0), b = -L / 2 + (s ? n - k : k + 1) * seg + ((s ? k === 0 : k === n - 1) ? 0.3 : 0), tl = { c: tint(style.tile, r, 12), m: style.tilem ?? MAT.TILE }, un = { c: [128, 96, 66], m: MAT.WOOD };
    for (const poly of B.crackRect(b - a, len)) { B.shard(); B.prism(poly, UP, [a, 0, len], -0.16, 0, tl, un, un, [a, 0]); }
    B.solid = false; if (s === 0) B.box(a, -0.02, -0.16, b, 0.1, 0.16, tl.c.map((v) => v * 0.8), MAT.PLASTER, 31); B.solid = true;
    tiles[s][k] = p; B.bond(p, cellAt(k, s), 34, 0); if (k) B.bond(p, tiles[s][k - 1], 16, 2); if (s) B.bond(p, tiles[0][k], 22, 2);
    if (k === 0) B.bond(p, tiles.g0, 16, 2); if (k === n - 1) B.bond(p, tiles.g1, 16, 2);
  }
  B.frame(O, yq);
  if (g.chimney !== false) { const cx = L * (0.18 + r() * 0.15) * (r() < 0.5 ? -1 : 1), cz = half * 0.4, p = B.part(KIND.ROOFPROP, { s: storeys, rho: 1.9 }); B.shard(); B.box(cx - 0.38, y - 0.02, cz - 0.38, cx + 0.38, y + rise + 0.9, cz + 0.38, [140, 82, 66], MAT.BRICK, 31); B.solid = false; B.box(cx - 0.46, y + rise + 0.8, cz - 0.46, cx + 0.46, y + rise + 0.95, cz + 0.46, [170, 164, 156], MAT.PLASTER); B.solid = true; B.bond(p, cellAt(Math.max(0, Math.min(n - 1, Math.floor((cx + L / 2) / seg))), 0), 22, 2); }
}

function roofProps(B, g) {
  const { X, Z, nx, nz, bx, bz, has, slab, key, storeys, h, style, opt } = g, r = B.rand, tops = [];
  for (let s = storeys - 1; s >= 0; s--) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (has(i, j, s) && !has(i, j, s + 1)) tops.push([i, j, s]);
  const high = tops.filter((t) => t[2] === tops[0][2]), cnt = Math.min(tops.length, opt.props ?? 3 + ((nx * nz) >> 2)); let tank = opt.tank ?? r() < 0.5;
  const list = high.concat(tops.filter((t) => t[2] !== tops[0][2])).sort(() => r() - 0.5).slice(0, cnt);
  list.forEach(([i, j, s], k) => {
    const cx = X(i) + bx / 2 + (r() - 0.5), cz = Z(j) + bz / 2 + (r() - 0.5), y = (s + 1) * h, p = B.part(KIND.ROOFPROP, { s: s + 1, rho: 0.9, fill: 0.35 }), t = r(); B.shard();
    if (tank && k === 0) { B.cyl(cx, y + 1.5, cz, 1.35, 1.35, 2.3, 14, [138, 96, 62], MAT.WOOD); B.solid = false; B.cyl(cx, y + 3.8, cz, 1.5, 0.05, 0.9, 14, [92, 88, 84], MAT.METAL); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) B.box(cx + a * 0.85 - 0.08, y, cz + b * 0.85 - 0.08, cx + a * 0.85 + 0.08, y + 1.55, cz + b * 0.85 + 0.08, [82, 84, 88], MAT.METAL, 15); B.solid = true; p.boxes = [[cx, y + 1.9, cz, 1.2, 1.9, 1.2]]; }
    else if (t < 0.62) { const w = 0.7 + r() * 0.6, d = 0.6 + r() * 0.4, hh = 0.8 + r() * 0.5; B.box(cx - w, y, cz - d, cx + w, y + hh, cz + d, [176, 180, 182], MAT.METAL, 31); B.solid = false; B.cyl(cx, y + hh, cz, 0.42, 0.42, 0.12, 10, [52, 54, 58], MAT.DARK, { caps: 1 }); B.solid = true; }
    else if (t < 0.82) { B.box(cx - 1.4, y, cz - 1.2, cx + 1.4, y + 2.3, cz + 1.2, style.trim, MAT.PLASTER, 15); B.solid = false; B.box(cx - 1.55, y + 2.3, cz - 1.35, cx + 1.55, y + 2.45, cz + 1.35, [110, 108, 104], MAT.GRAVEL); B.box(cx - 0.45, y, cz + 1.2, cx + 0.45, y + 1.95, cz + 1.24, [92, 58, 48], MAT.WOOD, 1); B.solid = true; }
    else { B.cyl(cx, y, cz, 0.05, 0.03, 4.5, 5, [150, 60, 56], MAT.METAL); B.solid = false; for (const q of [2.4, 3.1, 3.8]) B.box(cx - 0.6, y + q, cz - 0.02, cx + 0.6, y + q + 0.05, cz + 0.02, [180, 184, 188], MAT.METAL); B.solid = true; p.mass = 160; }
    B.bond(p, slab.get(key(i, j, s)), 13, 2);
  });
  if (opt.spire) {
    const [i, j, s] = high[0], y = (s + 1) * h, cx = (Math.min(...high.map((t) => X(t[0]))) + Math.max(...high.map((t) => X(t[0] + 1)))) / 2, cz = (Math.min(...high.map((t) => Z(t[1]))) + Math.max(...high.map((t) => Z(t[1] + 1)))) / 2; let prev = null;
    opt.spire.forEach(([r0, r1, len], k) => { const y1 = y + opt.spire.slice(0, k).reduce((a, b) => a + b[2], 0), p = B.part(KIND.ROOFPROP, { s: s + 1 + k, rho: 1.4, fill: 0.5 }); B.shard(); B.cyl(cx, y1, cz, r0, r1, len, 8, k === opt.spire.length - 1 ? [200, 204, 208] : style.spc || style.wall, k === opt.spire.length - 1 ? MAT.METAL : style.wmat, { a0: Math.PI / 8, a1: Math.PI * 2 + Math.PI / 8 }); if (prev) B.bond(p, prev, 30, 2); else for (const t of high) B.bond(p, slab.get(key(t[0], t[1], t[2])), 24, 2); prev = p; });
  }
  if (opt.sign) {
    const { side, text, c } = opt.sign, k = side, W = nx * bx, D = nz * bz, y = storeys * h + 0.9, L = Math.min(text * 1.1, (k % 2 ? D : W) - 1), p = B.part(KIND.ROOFPROP, { s: storeys, rho: 0.8, fill: 0.3 }), sgn = k === 0 || k === 1 ? 1 : -1; B.shard();
    if (k % 2 === 0) B.box(-L / 2, y, sgn * (D / 2 - 0.35), L / 2, y + 1.7, sgn * (D / 2 - 0.15) + 0.05, [44, 46, 52], MAT.METAL); else B.box(sgn * (W / 2 - 0.35), y, -L / 2, sgn * (W / 2 - 0.15) + 0.05, y + 1.7, L / 2, [44, 46, 52], MAT.METAL);
    B.solid = false; const num = text; for (let m = 0; m < num; m++) { const u = -L / 2 + (m + 0.5) * L / num, w = L / num * 0.32, zf = sgn * (k % 2 ? W / 2 : D / 2) + sgn * 0.0, dep = 0.12, hgt = [1.2, 0.95, 1.2, 1.1][m % 4]; if (k % 2 === 0) B.box(u - w, y + 0.25, zf - (sgn < 0 ? dep : 0), u + w, y + 0.25 + hgt, zf + (sgn > 0 ? dep : 0), c, MAT.LAMP); else B.box(zf - (sgn < 0 ? dep : 0), y + 0.25, u - w, zf + (sgn > 0 ? dep : 0), y + 0.25 + hgt, u + w, c, MAT.LAMP); } B.solid = true;
    const jj = k === 0 ? nz - 1 : k === 2 ? 0 : -1, ii = k === 1 ? nx - 1 : k === 3 ? 0 : -1; for (let m = 0; m < (k % 2 ? nz : nx); m++) { const sl = slab.get(key(ii < 0 ? m : ii, jj < 0 ? m : jj, storeys - 1)); if (sl) B.bond(p, sl, 12, 2); }
  }
}
export { tint, FR, T };
