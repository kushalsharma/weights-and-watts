// Lays out the town and packs it into flat arrays shared with the physics worker.
import { Builder, MAT, KIND } from './builder.js';
import { framed, hex } from './buildings.js';
import { car, tree, lamp, boat, container, lighthouse, chimneyStack, gasTank, crane, pier, ferris } from './props.js';
import { baseHeight, ROADS } from '../core/terrain.js';
import { rng, noise2 } from '../core/math.js';

const S = (o) => ({ wall: hex(0xcfc4b0), wmat: MAT.PLASTER, trim: hex(0xe6dfd0), win: 2, awn: [hex(0xb8443a), hex(0x3c6e62), hex(0xd8a83e)], sign: [hex(0xffd9a0), hex(0xa8e0ff), hex(0xffb0a0)], ...o });
const brick = (c, o) => S({ wall: hex(c), wmat: MAT.BRICK, ...o });
const APT = [
  brick(0x9c5a44, { shop: true }), S({ wall: hex(0xd8b98c), balcony: (p, s, k) => k === (p.ix & 1) }), brick(0x7e4a3c, { trim: hex(0xd9cdb8), wh: 1.75 }), S({ wall: hex(0xc9d2cc), shop: true, balcony: (p, s, k) => (p.ix + s) % 2 === 0 && k === 0, frame: 60 }),
  S({ wall: hex(0xd6a084), shutters: hex(0x4c6a62) }), brick(0xb98a62, { shop: true, trim: hex(0xf0e6d2) }), S({ wall: hex(0xe4dcc8), win: 3, ww: 0.95, band: true }), S({ wall: hex(0x9fb2ba), balcony: (p, s, k) => k === 1, frame: 240 }),
];
const HOUSE = [0xe9dcc0, 0xc8624c, 0x7fa3b3, 0xe3b968, 0xa9bf9a, 0xd99a86, 0xf0ebe0, 0x8f9fb8].map((c, i) => (i % 3 === 1 ? brick(c === 0xc8624c ? 0xa85a46 : c, {}) : S({ wall: hex(c) })));
HOUSE.forEach((h, i) => { h.win = 1; h.ww = 1.35; h.sill = 0.85; h.wh = 1.45; h.shutters = i % 2 ? null : [hex(0x3f5c66), hex(0x5a7050), hex(0x7a3f38)][i % 3]; h.tile = [hex(0xb05a3c), hex(0x9a4a36), hex(0x5c626a), hex(0xbd6f48)][i % 4]; });

export function buildCity(seed = 7) {
  const r = rng(seed), B = new Builder(r), H = baseHeight, lamps = [], traffic = [];
  const cx = (c) => (ROADS.xs[c] + ROADS.xs[c + 1]) / 2, cz = (q) => (ROADS.zs[q] + ROADS.zs[q + 1]) / 2, apt = (i) => APT[i % APT.length], occupied = [];
  const put = (o) => { const b = framed(B, H, o); const c = Math.abs(Math.cos(b.yaw)), s = Math.abs(Math.sin(b.yaw)); occupied.push([b.x, b.z, (b.w * c + b.d * s) / 2 + 1, (b.w * s + b.d * c) / 2 + 1]); return b; };
  const house = (x, z, yaw, i, o = {}) => put({ name: 'house', x, z, yaw, nx: 2, nz: 2, bx: 3.7, bz: 3.5, storeys: 2, h: 2.95, masonry: true, style: HOUSE[i % HOUSE.length], pitched: { rise: 2.4 + (i % 3) * 0.5 }, tough: 0.85, ...o });

  // --- Downtown towers ---
  put({ name: 'glass tower', x: cx(2), z: cz(0), nx: 4, nz: 4, bx: 5, bz: 5, storeys: 19, h: 3.5, style: S({ wall: hex(0x2c3a46), trim: hex(0x8a949c), curtain: true, mull: hex(0xb9c2c8), gt: 1, shop: true }), cells: (i, j, s) => s < 15 || i < 3, tank: false, tough: 1.15, sign: { side: 0, text: 6, c: hex(0x9fe4ff) } });
  put({ name: 'deco tower', x: cx(3), z: cz(1), nx: 4, nz: 4, bx: 4.9, bz: 4.9, storeys: 17, h: 3.4, style: S({ wall: hex(0xd3c3a4), wmat: MAT.STONE, trim: hex(0xefe5cf), win: 2, ww: 1.1, wh: 1.9, sill: 0.8, band: true, shop: true, spc: hex(0xc9b68f) }), cells: (i, j, s) => s < 7 || (s < 12 && !((i === 0 || i === 3) && (j === 0 || j === 3))) || (i > 0 && i < 3 && j > 0 && j < 3), props: 0, tough: 1.1, spire: [[3.4, 2.0, 3.4], [1.6, 0.5, 4.5], [0.18, 0.04, 6]] });
  put({ name: 'office', x: cx(1), z: cz(1), nx: 4, nz: 3, bx: 5.2, bz: 5.4, storeys: 12, h: 3.4, style: S({ wall: hex(0xb7bcbe), curtain: true, mull: hex(0xe2e4e4), spandrel: 1.15, gt: 2, fin: 0.35, shop: true, trim: hex(0xd8dada) }), tough: 1.05 });
  put({ name: 'bronze tower', x: cx(3) + 1, z: cz(0), nx: 3, nz: 4, bx: 5, bz: 5, storeys: 14, h: 3.4, style: S({ wall: hex(0x5a4030), curtain: true, mull: hex(0x9a7650), gt: 3, trim: hex(0x7c6048), shop: true }), tank: false, tough: 1.05 });
  put({ name: 'hotel', x: cx(1), z: cz(0), nx: 5, nz: 3, bx: 4.5, bz: 5, storeys: 9, h: 3.2, style: S({ wall: hex(0xe9e2d2), win: 2, ww: 1.3, balcony: (p, s) => p.side === 0, frame: 70, shop: true }), sign: { side: 0, text: 5, c: hex(0xffb36b) }, cells: (i, j, s) => s < 7 || j < 2 });

  // --- Mid-rise blocks ---
  put({ x: cx(0) - 5.4, z: cz(0) - 0.5, nx: 2, nz: 4, bx: 5, bz: 5, storeys: 6, style: apt(0) }); put({ x: cx(0) + 6.1, z: cz(0) + 4.5, nx: 2, nz: 3, bx: 5, bz: 4.8, storeys: 4, style: apt(1) });
  put({ x: cx(4), z: cz(0), nx: 4, nz: 4, bx: 5, bz: 5, storeys: 6, style: apt(2), cells: (i, j) => !(i > 0 && i < 3 && j > 0) });
  put({ x: cx(0) - 5.6, z: cz(1), nx: 2, nz: 4, bx: 5, bz: 5, storeys: 5, style: apt(3) }); put({ x: cx(0) + 5.9, z: cz(1), nx: 2, nz: 4, bx: 5, bz: 5, storeys: 7, style: apt(5) });
  put({ x: cx(4) - 5.6, z: cz(1), nx: 2, nz: 4, bx: 5, bz: 5, storeys: 7, style: apt(6) }); put({ x: cx(4) + 5.9, z: cz(1) - 2, nx: 2, nz: 3, bx: 5, bz: 5, storeys: 5, style: apt(4) });
  put({ x: cx(0) - 5.6, z: cz(2), nx: 2, nz: 4, bx: 5, bz: 5, storeys: 4, style: apt(7) }); put({ x: cx(0) + 5.8, z: cz(2), nx: 2, nz: 4, bx: 5, bz: 5, storeys: 5, style: apt(2) });
  put({ x: cx(3), z: cz(2) - 5.4, nx: 4, nz: 2, bx: 5, bz: 5, storeys: 6, style: apt(0) }); put({ x: cx(3), z: cz(2) + 6.2, nx: 4, nz: 2, bx: 5, bz: 4.8, storeys: 4, style: apt(1) });
  put({ x: cx(4) - 5.6, z: cz(2), nx: 2, nz: 4, bx: 5, bz: 5, storeys: 5, style: apt(5) }); put({ x: cx(4) + 5.8, z: cz(2) + 2, nx: 2, nz: 3, bx: 5, bz: 5, storeys: 3, style: apt(6) });

  // --- Church on the green ---
  put({ name: 'church', x: cx(1) + 2.6, z: cz(2) - 3, nx: 4, nz: 2, bx: 3.8, bz: 4.4, storeys: 1, h: 5.6, masonry: true, style: { ...S({ wall: hex(0xd8ccb2), wmat: MAT.STONE, win: 1, ww: 1.3, sill: 1.4, wh: 3 }), tile: hex(0x59636c) }, pitched: { rise: 4, chimney: false }, tough: 1 });
  put({ name: 'bell tower', x: cx(1) - 8, z: cz(2) - 3, nx: 1, nz: 1, bx: 4.6, bz: 4.6, storeys: 4, h: 4.2, masonry: true, style: S({ wall: hex(0xd8ccb2), wmat: MAT.STONE, win: 1, ww: 1.2, sill: 1.3, wh: 1.9, spc: hex(0x59636c) }), props: 0, spire: [[3.1, 0.15, 8.5]], tough: 0.95 });

  // --- Sea front: row houses, grand hotel, harbour ---
  const zf = 24; for (let c = 0; c < 2; c++) for (let k = 0; k < 3; k++) put({ name: 'row house', x: cx(c) - 8 + k * 8, z: zf + (k % 2) * 0.6, nx: 2, nz: 3, bx: 3.9, bz: 3.9, storeys: 2 + ((k + c) % 2), h: 3.05, masonry: true, style: { ...HOUSE[(c * 3 + k + 2) % 8], shop: true }, pitched: { rise: 2.2, chimney: k % 2 === 0 }, tough: 0.9 });
  put({ name: 'grand hotel', x: cx(2), z: zf, nx: 5, nz: 3, bx: 4.7, bz: 4.8, storeys: 6, h: 3.4, style: S({ wall: hex(0xf0e3d0), win: 2, ww: 1.2, wh: 1.8, sill: 0.75, balcony: (p, s) => p.side === 0 && s % 2 === 1, band: true, shop: true, trim: hex(0xffffff) }), cells: (i, j, s) => s < 5 || (i > 0 && i < 4), sign: { side: 0, text: 7, c: hex(0xffd37a) } });
  for (let k = 0; k < 2; k++) put({ x: cx(3) - 6 + k * 12, z: zf, nx: 2, nz: 3, bx: 5, bz: 4.6, storeys: 3 + k, style: apt(3 + k * 2) });
  const wh = (c) => ({ ...S({ wall: hex(c), wmat: MAT.METAL, win: 1, ww: 3, sill: 2.6, wh: 0.9, sills: false, garage: true }), tile: hex(0x7c8488), tilem: MAT.METAL });
  put({ name: 'warehouse', x: cx(4), z: zf + 1, nx: 4, nz: 2, bx: 5.4, bz: 6.8, storeys: 1, h: 5.4, masonry: true, style: wh(0x8c5e4a), pitched: { rise: 2, chimney: false }, tough: 0.8 }); put({ name: 'warehouse', x: 109, z: 24, nx: 4, nz: 3, bx: 5.4, bz: 6, storeys: 1, h: 6, masonry: true, style: wh(0x5f7d8a), pitched: { rise: 2.4, chimney: false }, tough: 0.8 });

  // --- Outskirts ---
  let hi = 0; for (const x of [-119, -104]) for (const z of [-90, -72, -54, -36, -18, 0, 20]) house(x + (r() - 0.5) * 2, z + (r() - 0.5) * 2, r.pick([0, Math.PI / 2]), hi++);
  for (const x of [104, 119]) for (const z of [-90, -73, -56, -39]) house(x + (r() - 0.5) * 2, z, r.pick([0, Math.PI / 2]), hi++);
  for (const x of [-80, -64, -44, -28, -8, 8, 28, 44, 64, 80]) house(x, -116 + (r() - 0.5) * 3, (r() - 0.5) * 0.3, hi++);
  chimneyStack(B, H, 118, -6, 27); put({ name: 'power hall', x: 104, z: -8, nx: 3, nz: 3, bx: 5, bz: 6, storeys: 2, h: 4.6, style: brick(0x94523f, { win: 1, ww: 2.4, wh: 2.6, sill: 1 }), tank: false });
  B.building({ name: 'tanks', x: 112, z: 6, yaw: 0, w: 1, d: 1, y0: 3, h: 3, storeys: 1, tough: 1, height: 8, kind: 'props' }); gasTank(B, H, 122, 9, 3, 6.4); gasTank(B, H, 115, 9.4, 3, 6.4);
  crane(B, H, 88, 45.4); crane(B, H, 66, 45.4); const light = lighthouse(B, H); const wheel = ferris(B, pier(B));

  // --- Loose things ---
  B.building({ name: 'props', x: 0, z: 0, yaw: 0, w: 1, d: 1, y0: 3, h: 3, storeys: 1, tough: 1, height: 5, kind: 'props' });
  const free = (x, z, m = 1.5) => occupied.every((o) => Math.abs(x - o[0]) > o[2] + m || Math.abs(z - o[1]) > o[3] + m), rw = ROADS.w;
  for (const x of [98, 106, 114, 122]) for (const q of [0, 1]) { if (x === 98 && q) continue; let b = null; const n = r.int(1, 3), z = 44.5 + q * 2.8 - 1.5; for (let l = 0; l < n; l++) b = container(B, H, x + (r() - 0.5) * 0.3, z, 0, l, b); }
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) for (let z = -92; z < 32; z += 18) { const x = ROADS.xs[i] + s * (rw + 1.2); if (ROADS.zs.some((q) => Math.abs(z - q) < 7)) continue; if (r() < 0.75) tree(B, H, x, z + (r() - 0.5) * 3, { k: 0.75 + r() * 0.35 }); }
  for (const q of ROADS.zs) for (let x = -108; x < 110; x += 18) if (ROADS.xs.every((p) => Math.abs(x - p) > 8)) { lamp(B, H, x, q - rw - 0.5, -Math.PI / 2, lamps); }
  for (let x = -120; x <= 40; x += 12) { tree(B, H, x, 45.6, { palm: true, k: 0.85 + r() * 0.3 }); lamp(B, H, x + 6, 45.8, Math.PI / 2, lamps); }
  // Church green and small gardens
  for (let i = 0; i < 9; i++) { const x = cx(1) + (r() - 0.5) * 22, z = cz(2) + 6.5 + r() * 5; tree(B, H, x, z, { k: 1 + r() * 0.35 }); }
  for (let i = 0, n = 0; i < 900 && n < 105; i++) { const x = r.range(-150, 150), z = r.range(-165, 36); const inTown = x > -96 && x < 96 && z > -106; if (inTown || !free(x, z, 2) || ROADS.xs.some((p) => Math.abs(x - p) < 6.5) || ROADS.zs.some((p) => Math.abs(z - p) < 6.5) || (x > 95 && z > -26)) continue; tree(B, H, x, z, { pine: z < -128 || r() < 0.2, k: 0.95 + r() * 0.6 }); n++; }
  // Parked cars
  for (const x of ROADS.xs) for (const s of [-1, 1]) for (let z = -90; z < 32; z += 6.2) { if (r() > 0.2 || ROADS.zs.some((p) => Math.abs(z - p) < 9.5)) continue; car(B, H, x + s * (rw - 1.05), z, Math.PI / 2 * s + (r() - 0.5) * 0.05); }
  for (let x = -112; x < 60; x += 7) if (r() < 0.3 && ROADS.xs.every((p) => Math.abs(x - p) > 9)) car(B, H, x, ROADS.boulevard - ROADS.bw + 1, 0);
  // Moving traffic: [part, axis (0 = x, 1 = z), fixed coordinate, direction, start, speed]
  for (const x of ROADS.xs.slice(1, 5)) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const z = r.range(-130, 30), p = car(B, H, x - s * 1.35, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, { van: r() < 0.2 }); traffic.push([p.id, 1, x - s * 1.35, s, z, r.range(6.5, 9)]); }
  for (const z of ROADS.zs) for (const s of [-1, 1]) { const x = r.range(-120, 120), p = car(B, H, x, z + s * 1.35, s > 0 ? 0 : Math.PI, {}); traffic.push([p.id, 0, z + s * 1.35, s, x, r.range(6.5, 9)]); }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const x = -110 + k * 75 + r() * 20, z = ROADS.boulevard + s * 1.5, p = car(B, H, x, z, s > 0 ? 0 : Math.PI, {}); traffic.push([p.id, 0, z, s, x, 9.5]); }
  for (const [x, z, a, o] of [[62, 62, 1.5, {}], [70, 62, 1.6, {}], [78, 62.5, 1.55, { sail: true }], [90, 63, 1.5, {}], [98, 62, 1.62, { sail: true }], [106, 63, 1.5, {}], [84, 82, 0.4, { k: 1.25, sail: false }], [108, 84, 2.2, { sail: true, k: 1.2 }], [40, 96, 0.7, { sail: true, k: 1.3 }], [-84, 98, -0.5, { sail: true, k: 1.35 }], [-10, 122, 2.8, { sail: false, k: 1.4 }], [-120, 112, 0.2, { sail: true, k: 1.3 }]]) boat(B, x, z, a, o);
  const geo = B.finish(); void noise2;
  return { geo, lamps, traffic, light, wheelBld: wheel.id, axis: wheel.axis, ...pack(B) };
}

// Flat typed arrays in shared memory: cheap to hand to the worker.
function pack(B) {
  const P = B.parts, Sd = B.shards, np = P.length, ns = Sd.length, nb = B.bonds.length, nx = P.reduce((a, p) => a + p.boxes.length, 0), F = (n) => new Float32Array(new SharedArrayBuffer(n * 4)), I = (n) => new Int32Array(new SharedArrayBuffer(n * 4));
  const d = { np, ns, nb, pc: F(np * 3), pq: F(np * 4), pm: F(np), prho: F(np), pgs: F(np), pi: I(np * 8), pbox0: I(np + 1), box: F(nx * 6), plc: F(np * 3), sc: F(ns * 3), sh: F(ns * 3), sp: I(ns), bi: I(nb * 2), bs: F(nb), bt: I(nb) };
  let k = 0; P.forEach((p, i) => {
    d.pc.set(p.c, i * 3); d.pq.set(p.q, i * 4); d.plc.set(p.lc, i * 3); d.pm[i] = p.mass; d.prho[i] = p.rho; d.pgs[i] = p.anchor ? (p.gs ?? 1e9) : 0;
    d.pi.set([p.kind, p.b, p.s, p.s0, p.n, p.anchor ? 1 : 0, p.spin || 0, p.side ?? -1], i * 8); d.pbox0[i] = k; for (const b of p.boxes) d.box.set(b, 6 * k++);
  }); d.pbox0[np] = k;
  Sd.forEach((s, i) => { d.sc.set(s.c, i * 3); d.sh.set(s.h, i * 3); d.sp[i] = s.part; }); B.bonds.forEach((b, i) => { d.bi[i * 2] = b[0]; d.bi[i * 2 + 1] = b[1]; d.bs[i] = b[2]; d.bt[i] = b[3]; });
  return { data: d, buildings: B.buildings.map((b) => ({ ...b })) };
}
export { KIND };
