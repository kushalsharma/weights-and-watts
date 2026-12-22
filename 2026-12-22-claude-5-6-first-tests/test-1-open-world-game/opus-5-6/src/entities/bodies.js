// Body definitions for people and animals: lists of blended shapes hung on skeletons. Pure data, sculpted in the workers.
import { sculpt, cone, ell, box, ring } from './sdf.js';

export const BONES = {
  hips: { p: [0, 0.93, 0], tip: [0, 1.0, 0] }, spine: { p: [0, 1.04, 0], tip: [0, 1.18, 0], parent: 'hips' }, chest: { p: [0, 1.2, 0], tip: [0, 1.38, 0], parent: 'spine' }, neck: { p: [0, 1.41, 0], tip: [0, 1.47, 0.005], parent: 'chest' }, head: { p: [0, 1.485, 0.01], tip: [0, 1.66, 0.01], parent: 'neck' },
  armL: { p: [0.165, 1.365, 0], tip: [0.34, 1.155, 0], parent: 'chest' }, foreL: { p: [0.34, 1.155, 0], tip: [0.50, 0.965, 0], parent: 'armL' }, handL: { p: [0.50, 0.965, 0], tip: [0.555, 0.90, 0], parent: 'foreL' },
  armR: { p: [-0.165, 1.365, 0], tip: [-0.34, 1.155, 0], parent: 'chest' }, foreR: { p: [-0.34, 1.155, 0], tip: [-0.50, 0.965, 0], parent: 'armR' }, handR: { p: [-0.50, 0.965, 0], tip: [-0.555, 0.90, 0], parent: 'foreR' },
  thighL: { p: [0.09, 0.90, 0], tip: [0.095, 0.50, 0.01], parent: 'hips' }, shinL: { p: [0.095, 0.50, 0.01], tip: [0.095, 0.10, 0], parent: 'thighL' }, footL: { p: [0.095, 0.10, 0], tip: [0.10, 0.03, 0.15], parent: 'shinL' },
  thighR: { p: [-0.09, 0.90, 0], tip: [-0.095, 0.50, 0.01], parent: 'hips' }, shinR: { p: [-0.095, 0.50, 0.01], tip: [-0.095, 0.10, 0], parent: 'thighR' }, footR: { p: [-0.095, 0.10, 0], tip: [-0.10, 0.03, 0.15], parent: 'shinR' },
};
const mir = (a) => [-a[0], a[1], a[2]], B = BONES;
export const SLOT = { skin: 0, hair: 1, cloak: 2, trim: 3, tunic: 4, trousers: 5, leather: 6, metal: 7, dark: 8, white: 9 };
const T = SLOT;

function limbs(o = {}) {
  const out = [];
  for (const s of ['L', 'R']) {
    const m = s === 'L' ? (a) => a : mir, up = m(B.armL.p), el = m(B.foreL.p), wr = m(B.handL.p), hd = m([0.545, 0.915, 0.005]), th = m(B.thighL.p), kn = m(B.shinL.p), an = m(B.footL.p);
    const mixp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], sl = o.sleeve ?? 0.80;
    out.push({ slot: T.tunic, k: 0.03, bones: ['chest', 'arm' + s, 'fore' + s], s: [cone(up, el, 0.062, 0.05), cone(el, mixp(el, wr, sl), 0.05, 0.047), ell(up, [0.075, 0.07, 0.075])] });
    out.push({ slot: T.leather, k: 0.008, bones: ['fore' + s], s: [cone(mixp(el, wr, 0.5), mixp(el, wr, 0.97), 0.048, 0.039)], cell: 0.011 });
    out.push({ slot: T.skin, k: 0.014, cell: 0.0085, bones: ['hand' + s], s: [cone(mixp(el, wr, 0.95), wr, 0.025, 0.026), ell(m([0.53, 0.933, 0.004]), [0.026, 0.04, 0.036]), cone(m([0.545, 0.915, 0.026]), m([0.575, 0.868, 0.028]), 0.0125, 0.010), cone(m([0.549, 0.912, 0.009]), m([0.583, 0.86, 0.010]), 0.013, 0.010), cone(m([0.548, 0.912, -0.009]), m([0.58, 0.864, -0.009]), 0.0125, 0.010), cone(m([0.543, 0.916, -0.025]), m([0.57, 0.876, -0.026]), 0.0115, 0.009), cone(m([0.515, 0.94, 0.034]), m([0.528, 0.90, 0.055]), 0.014, 0.010)] });
    out.push({ slot: T.trousers, k: 0.03, bones: ['hips', 'thigh' + s, 'shin' + s], s: [cone(th, kn, 0.092, 0.062), cone(kn, mixp(kn, an, 0.5), 0.062, 0.057)] });
    out.push({ slot: T.leather, k: 0.028, bones: ['shin' + s, 'foot' + s], sharp: 6, s: [cone(mixp(kn, an, 0.32), an, 0.066, 0.05), ell(m([0.097, 0.055, 0.035]), [0.05, 0.05, 0.095]), ell(m([0.10, 0.044, 0.125]), [0.05, 0.04, 0.062])], cut: [box([0, -0.5, 0], [1, 0.5, 1], 0.002)] });
    out.push({ slot: T.dark, k: 0.01, bones: ['foot' + s], cell: 0.012, s: [ell(m([0.098, 0.012, 0.055]), [0.054, 0.016, 0.135])] });
    out.push({ slot: T.trim, k: 0.004, bones: ['shin' + s], cell: 0.011, s: [ring(mixp(kn, an, 0.33), 0.062, 0.011)] });
  }
  return out;
}
const headBase = (o = {}) => [
  { slot: T.skin, k: 0.035, bones: ['head', 'neck'], cell: 0.0095, s: [ell([0, 1.60, 0.008], [0.092, 0.108, 0.10]), ell([0, 1.545, 0.035], [0.062, 0.058, 0.062]), cone([0, 1.42, -0.005], [0, 1.52, 0.0], 0.05, 0.047), ell([0, 1.578, 0.112], [0.012, 0.017, 0.016]), ell([0.092, 1.585, 0.0], [0.013, 0.026, 0.018]), ell([-0.092, 1.585, 0.0], [0.013, 0.026, 0.018])] },
  ...[1, -1].map((s) => ({ slot: T.dark, k: 0, bones: ['head'], cell: 0.0055, s: [ell([s * 0.036, 1.598, 0.0985], [0.0115, 0.0175, 0.009])] })),
  ...[1, -1].map((s) => ({ slot: T.hair, k: 0, bones: ['head'], cell: 0.0055, s: [cone([s * 0.02, 1.632, 0.106], [s * 0.056, 1.634, 0.092], 0.0055, 0.004)] })),
];
const torso = (skirt = 0.62, w = 1) => [{ slot: T.tunic, k: 0.07, bones: ['hips', 'spine', 'chest'], s: [ell([0, 1.28, 0], [0.155 * w, 0.16, 0.108 * w]), ell([0, 1.09, 0.004], [0.128 * w, 0.14, 0.098 * w]), ell([0, 0.95, 0], [0.142 * w, 0.12, 0.115 * w]), cone([-0.13, 1.36, 0], [0.13, 1.36, 0], 0.052)] },
  { slot: T.tunic, k: 0.05, bones: ['hips', 'thighL', 'thighR'], sharp: 2.4, shell: 0.010, s: [ell([0, 0.96, 0], [0.155 * w, 0.17, 0.128 * w]), cone([0, 0.92, 0], [0, skirt + 0.12, 0], 0.145 * w, 0.20 * w)], cut: [box([0, skirt - 0.5, 0], [1, 0.5, 1], 0.002)], ck: 0.004 }];

const traveller = () => [[
    ...torso(0.66), ...limbs(), ...headBase(),
    { slot: T.trim, k: 0.01, bones: ['hips', 'thighL', 'thighR'], sharp: 2.4, cell: 0.011, s: [ring([0, 0.675, 0], 0.191, 0.012)] },
    { slot: T.hair, k: 0.03, bones: ['head'], cell: 0.0095, s: [ell([0, 1.635, -0.012], [0.099, 0.095, 0.104]), ell([0.03, 1.665, 0.078], [0.05, 0.026, 0.03], 0.5), ell([-0.04, 1.665, 0.074], [0.045, 0.028, 0.03], 0.5), cone([0.085, 1.65, 0.045], [0.088, 1.575, 0.042], 0.018, 0.008), cone([-0.085, 1.65, 0.045], [-0.088, 1.575, 0.042], 0.018, 0.008)], cut: [ell([0, 1.575, 0.085], [0.078, 0.076, 0.07])] },
    // hood pushed up, open at the face
    { slot: T.cloak, k: 0.05, bones: ['head', 'neck'], cell: 0.011, shell: 0.0095, s: [ell([0, 1.62, -0.022], [0.137, 0.148, 0.146]), ell([0, 1.665, -0.105], [0.082, 0.08, 0.10], -0.5), ell([0, 1.48, -0.03], [0.12, 0.10, 0.115])], cut: [ell([0, 1.60, 0.15], [0.104, 0.142, 0.13]), box([0, 1.18, 0], [0.5, 0.2, 0.5], 0.01)] },
    // shoulder mantle, scarf roll, belt, buckle, satchel strap and bag, lantern
    { slot: T.cloak, k: 0.06, bones: ['chest', 'armL', 'armR'], sharp: 2.5, shell: 0.011, s: [ell([0, 1.345, -0.012], [0.225, 0.13, 0.155]), cone([-0.15, 1.35, 0], [0.15, 1.35, 0], 0.10)], cut: [box([0, 0.95, 0], [0.6, 0.27, 0.6], 0.03), cone([0, 1.3, 0], [0, 1.6, 0], 0.07, 0.09)] },
    { slot: T.trim, k: 0.03, bones: ['neck', 'chest'], cell: 0.011, s: [ring([0, 1.435, 0.004], 0.078, 0.032, 1.05, -0.12), ell([0.02, 1.41, 0.095], [0.045, 0.04, 0.03])] },
    { slot: T.leather, k: 0.006, bones: ['hips', 'spine'], cell: 0.011, s: [ring([0, 1.0, 0.0], 0.142, 0.022, 0.83)] },
    { slot: T.metal, k: 0.004, bones: ['hips'], cell: 0.008, s: [box([0, 1.0, 0.132], [0.022, 0.018, 0.005], 0.004)] },
    { slot: T.leather, k: 0.008, bones: ['chest', 'spine', 'hips'], cell: 0.011, s: [cone([-0.12, 1.36, 0.085], [0.13, 1.03, 0.118], 0.013), cone([-0.12, 1.36, -0.09], [0.14, 1.03, -0.105], 0.013), cone([-0.13, 1.385, 0.08], [-0.13, 1.385, -0.08], 0.013)] },
    { slot: T.leather, k: 0.01, bones: ['hips'], cell: 0.011, s: [box([0.195, 0.89, -0.03], [0.03, 0.075, 0.085], 0.018), box([0.226, 0.93, -0.03], [0.006, 0.05, 0.088], 0.012)] },
    { slot: T.metal, k: 0.004, bones: ['hips'], cell: 0.0075, s: [ring([-0.205, 0.905, 0.05], 0.03, 0.005), box([-0.205, 0.845, 0.05], [0.028, 0.004, 0.028], 0.004), box([-0.205, 0.765, 0.05], [0.03, 0.006, 0.03], 0.004), cone([-0.23, 0.77, 0.075], [-0.23, 0.845, 0.075], 0.004), cone([-0.18, 0.77, 0.075], [-0.18, 0.845, 0.075], 0.004), cone([-0.23, 0.77, 0.025], [-0.23, 0.845, 0.025], 0.004), cone([-0.18, 0.77, 0.025], [-0.18, 0.845, 0.025], 0.004), ell([-0.205, 0.86, 0.05], [0.022, 0.018, 0.022])] },
    { slot: 10, k: 0.004, bones: ['hips'], cell: 0.008, s: [ell([-0.205, 0.803, 0.05], [0.017, 0.026, 0.017])] },
  ], BONES, 0.0135];
const villager = (kind) => {
  const hat = kind === 0 ? [{ slot: T.trim, k: 0.02, bones: ['head'], cell: 0.012, s: [ell([0, 1.70, -0.01], [0.095, 0.07, 0.10]), ell([0, 1.665, -0.005], [0.20, 0.016, 0.20])] }]
    : kind === 1 ? [{ slot: T.trim, k: 0.03, bones: ['head', 'neck'], cell: 0.012, shell: 0.009, s: [ell([0, 1.61, -0.018], [0.118, 0.128, 0.128]), ell([0, 1.49, -0.02], [0.10, 0.08, 0.10])], cut: [ell([0, 1.585, 0.14], [0.09, 0.115, 0.12])] }]
      : [{ slot: T.white, k: 0.03, bones: ['head'], cell: 0.011, s: [ell([0, 1.50, 0.075], [0.058, 0.08, 0.038]), cone([0, 1.49, 0.08], [0, 1.40, 0.095], 0.04, 0.012), ell([0, 1.553, 0.098], [0.045, 0.012, 0.02])] }];
  return [[
    ...torso(kind === 0 ? 0.66 : 0.28, kind === 2 ? 1.08 : 1), ...limbs({ sleeve: 0.92 }), ...headBase(),
    { slot: kind === 2 ? T.white : T.hair, k: 0.03, bones: ['head'], cell: 0.011, s: [ell([0, 1.632, -0.014], [0.099, 0.092, 0.104]), ell([0, 1.67, 0.07], [0.07, 0.028, 0.034], 0.5), ...(kind === 1 ? [ell([0, 1.62, -0.13], [0.05, 0.05, 0.045])] : [])], cut: [ell([0, 1.575, 0.085], [0.078, 0.08, 0.07])] }, ...hat,
    { slot: T.leather, k: 0.006, bones: ['hips', 'spine'], cell: 0.012, s: [ring([0, 1.0, 0], 0.146, 0.018, 0.84)] },
    ...(kind !== 2 ? [{ slot: T.white, k: 0.02, bones: ['hips', 'spine', 'thighL', 'thighR'], sharp: 2.4, cell: 0.013, s: [ell([0, 0.80, 0.155], [0.12, 0.21, 0.022], -0.12)] }] : [{ slot: T.cloak, k: 0.05, bones: ['chest', 'spine', 'armL', 'armR'], sharp: 2.5, shell: 0.011, s: [ell([0, 1.30, -0.01], [0.22, 0.17, 0.15])], cut: [box([0, 0.85, 0], [0.6, 0.27, 0.6], 0.03), cone([0, 1.3, 0], [0, 1.6, 0], 0.06, 0.08)] }]),
  ], BONES, 0.0155];
};


/** Four-legged animals from a handful of proportions. Slots: 0 coat, 1 pale, 2 horn, 3 dark, 4 wool, 5 legs. */
export const QUAD = {
  deer: { H: 0.84, L: 0.36, R: 0.17, w: 0.085, leg: 0.034, neck: [0.40, 0.17], nr: 0.075, head: 0.082, snout: 0.15, ear: 0.13, tail: 0.10 },
  stag: { H: 0.98, L: 0.42, R: 0.21, w: 0.10, leg: 0.040, neck: [0.44, 0.20], nr: 0.10, head: 0.092, snout: 0.18, ear: 0.13, tail: 0.10, antler: 1 },
  sheep: { H: 0.52, L: 0.25, R: 0.20, w: 0.10, leg: 0.032, neck: [0.16, 0.16], nr: 0.08, head: 0.072, snout: 0.12, ear: 0.085, tail: 0.06, wool: 1 },
  goat: { H: 0.66, L: 0.29, R: 0.17, w: 0.09, leg: 0.034, neck: [0.27, 0.15], nr: 0.072, head: 0.072, snout: 0.13, ear: 0.09, tail: 0.07, horn: 1 },
  fox: { H: 0.33, L: 0.20, R: 0.085, w: 0.05, leg: 0.020, neck: [0.10, 0.11], nr: 0.05, head: 0.062, snout: 0.10, ear: 0.085, tail: 0.36, brush: 1 },
  rabbit: { H: 0.15, L: 0.085, R: 0.075, w: 0.045, leg: 0.019, neck: [0.055, 0.06], nr: 0.04, head: 0.047, snout: 0.035, ear: 0.13, tail: 0.03 },
};
export function quadBones(o) {
  const { H, L, R, w, neck: [nu, nf] } = o, hy = H + R * 0.35 + nu, hz = L + nf, b = { body: { p: [0, H, 0], tip: [0, H, L] }, neck: { p: [0, H + R * 0.25, L], tip: [0, hy, hz], parent: 'body' }, head: { p: [0, hy, hz], tip: [0, hy - 0.02, hz + o.snout], parent: 'neck' }, tail: { p: [0, H + R * 0.4, -L - R * 0.7], tip: [0, H + (o.brush ? -0.02 : -o.tail * 0.5), -L - R * 0.7 - o.tail], parent: 'body' } };
  for (const [n, s] of [['L', 1], ['R', -1]]) { b['fu' + n] = { p: [s * w, H - R * 0.25, L * 0.86], tip: [s * w, H * 0.48, L * 0.86], parent: 'body' }; b['fl' + n] = { p: [s * w, H * 0.48, L * 0.86], tip: [s * w, 0.03, L * 0.86], parent: 'fu' + n }; b['bu' + n] = { p: [s * w, H - R * 0.2, -L * 0.86], tip: [s * w, H * 0.50, -L * 0.86 - H * 0.10], parent: 'body' }; b['bl' + n] = { p: [s * w, H * 0.50, -L * 0.86 - H * 0.10], tip: [s * w, 0.03, -L * 0.86 - H * 0.04], parent: 'bu' + n }; }
  return b;
}
const animal = (name) => {
  const o = QUAD[name], b = quadBones(o), { H, L, R, w, leg: r } = o, hd = b.head.p, all = Object.keys(b), c = Math.max(0.0055, H * 0.019), coat = [ell([0, H + R * 0.08, 0], [R * 0.96, R, L + R * 0.55]), ell([0, H - R * 0.05, L * 0.72], [R * 0.9, R * 1.12, R * 1.05]), ell([0, H + R * 0.12, -L * 0.72], [R * 0.98, R * 1.02, R * 1.08]), cone([0, H + R * 0.05, L * 0.9], [hd[0], hd[1] - o.head * 0.2, hd[2] - o.head * 0.25], o.nr * 1.5, o.nr * 0.82)];
  const headS = [ell(hd, [o.head * 0.86, o.head, o.head * 1.12]), cone([0, hd[1] - o.head * 0.22, hd[2] + o.head * 0.4], [0, hd[1] - o.head * 0.55, hd[2] + o.snout], o.head * 0.62, o.head * 0.36)], legs = [], hoof = [];
  for (const s of [1, -1]) { headS.push(name === 'rabbit' ? cone([s * o.head * 0.35, hd[1] + o.head * 0.7, hd[2] - o.head * 0.2], [s * o.head * 0.7, hd[1] + o.head * 0.7 + o.ear, hd[2] - o.head * 0.9], o.head * 0.24, o.head * 0.2) : cone([s * o.head * 0.55, hd[1] + o.head * 0.6, hd[2] - o.head * 0.35], [s * (o.head * 0.6 + o.ear * (o.brush ? 0.15 : 0.75)), hd[1] + o.head * 0.6 + o.ear * (o.brush ? 0.75 : 0.42), hd[2] - o.head * 0.6], o.head * 0.3, o.head * 0.1)); const n = s > 0 ? 'L' : 'R'; for (const [U, D, k] of [['fu', 'fl', 1.75], ['bu', 'bl', 2.5]]) { const u = b[U + n], d = b[D + n]; legs.push(cone(u.p, d.p, r * k, r * 1.08), cone(d.p, d.tip, r * 0.95, r * 0.78)); hoof.push(cone([d.tip[0], 0.05 * H, d.tip[2]], [d.tip[0], 0.012, d.tip[2] + r * 0.6], r * 0.92, r * 1.15)); } }
  const tl = b.tail, tail = o.brush ? [cone(tl.p, [0, (tl.p[1] + tl.tip[1]) / 2, (tl.p[2] + tl.tip[2]) / 2], 0.03, 0.062), cone([0, (tl.p[1] + tl.tip[1]) / 2, (tl.p[2] + tl.tip[2]) / 2], tl.tip, 0.062, 0.022)] : [cone(tl.p, tl.tip, R * 0.22, R * 0.14)];
  const parts = [{ slot: 0, k: R * 0.42, bones: all, sharp: 4, cell: c, s: o.wool ? [...headS, ...legs] : [...coat, ...headS, ...legs, ...(o.brush ? tail : [])] }, { slot: 3, k: 0, bones: ['flL', 'flR', 'blL', 'blR'], sharp: 8, cell: c * 0.7, s: hoof }, { slot: 3, k: 0, bones: ['head'], cell: o.head * 0.075, s: [ell([0, hd[1] - o.head * 0.46, hd[2] + o.snout + o.head * 0.26], [o.head * 0.2, o.head * 0.16, o.head * 0.14]), ell([o.head * 0.74, hd[1] + o.head * 0.16, hd[2] + o.head * 0.42], [o.head * 0.15, o.head * 0.2, o.head * 0.2]), ell([-o.head * 0.74, hd[1] + o.head * 0.16, hd[2] + o.head * 0.42], [o.head * 0.15, o.head * 0.2, o.head * 0.2])] }];
  if (o.wool) { const wl = [...coat]; for (let i = 0; i < 26; i++) { const a = i * 2.4, t = i / 25 * 2 - 1, q = Math.sqrt(1 - t * t * 0.8); wl.push(ell([Math.cos(a) * R * 0.95 * q, H + R * 0.12 + Math.sin(a) * R * 0.85 * q, t * (L + R * 0.35)], [R * 0.36, R * 0.36, R * 0.36])); } wl.push(ell([0, hd[1] + o.head * 0.7, hd[2] - o.head * 0.5], [o.head * 0.75, o.head * 0.5, o.head * 0.75])); parts.push({ slot: 4, k: 0.035, bones: ['body', 'neck', 'tail', 'fuL', 'fuR', 'buL', 'buR'], sharp: 4, cell: 0.0165, s: [...wl, ...tail] }); } else if (!o.brush) parts.push({ slot: 1, k: 0.01, bones: ['tail'], cell: c * 0.8, s: tail });
  if (o.antler) { const a = []; for (const s of [1, -1]) { const p = [[0.035, 0.07, -0.02], [0.13, 0.20, -0.09], [0.24, 0.33, -0.10], [0.27, 0.50, 0.0]].map((q) => [s * q[0], hd[1] + q[1], hd[2] + q[2]]); for (let i = 0; i < 3; i++) a.push(cone(p[i], p[i + 1], 0.019 - i * 0.004, 0.015 - i * 0.004)); for (const [i, d] of [[1, [0.02, 0.10, 0.13]], [2, [0.10, 0.12, 0.05]], [2, [-0.03, 0.15, -0.09]], [0, [0.03, 0.05, 0.13]]]) a.push(cone(p[i], [p[i][0] + s * d[0], p[i][1] + d[1], p[i][2] + d[2]], 0.013, 0.005)); } parts.push({ slot: 2, k: 0.012, bones: ['head'], cell: 0.0115, s: a }); }
  if (o.horn) { const a = []; for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const q = (t) => [s * (0.028 + t * 0.055), hd[1] + 0.05 + Math.sin(t * 2.1) * 0.15, hd[2] - 0.02 - (1 - Math.cos(t * 2.1)) * 0.13]; a.push(cone(q(i / 5), q((i + 1) / 5), 0.022 - i * 0.0032, 0.019 - i * 0.0032)); } parts.push({ slot: 2, k: 0.006, bones: ['head'], cell: 0.0085, s: a }, { slot: 1, k: 0.01, bones: ['head'], cell: 0.009, s: [cone([0, hd[1] - 0.075, hd[2] + 0.06], [0, hd[1] - 0.17, hd[2] + 0.05], 0.022, 0.006)] }); }
  return [parts, b, c];
};
export function buildBody(name) {
  const [parts, bones, cell] = name === 'traveller' ? traveller() : name.startsWith('villager') ? villager(+name[8]) : animal(name), k = name === 'traveller' ? 1 : name.startsWith('villager') ? 1.38 : 1.25;
  for (const p of parts) if (p.cell) p.cell *= k; return sculpt(parts, bones, cell * k);
}
