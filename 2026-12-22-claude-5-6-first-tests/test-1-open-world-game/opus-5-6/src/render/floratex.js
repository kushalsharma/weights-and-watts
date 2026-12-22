// Leaves, bark and petals painted with canvas strokes into one texture array.
import * as THREE from '../../vendor/three.module.js';
import { RNG, TAU } from '../core/rand.js';
export const FL = { bark: 0, birch: 1, broad: 2, small: 3, pine: 4, blossom: 5, maple: 6, fine: 7, palm: 8, willow: 9, cactus: 10, fern: 11, solid: 12, petal: 13 };
const S = 512;

function leaf(g, x, y, len, wid, a, l, shape = 0) {
  g.save(); g.translate(x, y); g.rotate(a); const c = Math.round(l * 255), d = Math.round(l * 200);
  const gr = g.createLinearGradient(0, -wid, 0, wid); gr.addColorStop(0, `rgb(${c},${c},${c})`); gr.addColorStop(1, `rgb(${d},${d},${d})`); g.fillStyle = gr; g.beginPath();
  if (shape === 1) { // maple: five points
    g.moveTo(0, 0); const p = [[0.18, -0.5], [0.3, -0.28], [0.55, -0.8], [0.62, -0.3], [1, 0], [0.62, 0.3], [0.55, 0.8], [0.3, 0.28], [0.18, 0.5]]; for (const [u, v] of p) g.lineTo(u * len, v * wid);
  } else if (shape === 2) { // notched petal
    g.moveTo(0, 0); g.bezierCurveTo(len * 0.3, -wid, len * 0.9, -wid, len, -wid * 0.25); g.lineTo(len * 0.88, 0); g.lineTo(len, wid * 0.25); g.bezierCurveTo(len * 0.9, wid, len * 0.3, wid, 0, 0);
  } else { g.moveTo(0, 0); g.bezierCurveTo(len * 0.25, -wid, len * 0.7, -wid * 0.9, len, 0); g.bezierCurveTo(len * 0.7, wid * 0.9, len * 0.25, wid, 0, 0); }
  g.closePath(); g.fill();
  if (shape < 2) { g.strokeStyle = `rgba(255,255,255,.28)`; g.lineWidth = Math.max(1, len * 0.025); g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.92, 0); g.stroke(); }
  g.restore();
}
function cluster(g, r, { n, len, wid, shape = 0, spread = 0.42, twigs = 7, lo = 0.42, hi = 0.98 }) {
  g.strokeStyle = 'rgb(70,60,52)'; g.lineCap = 'round';
  const tips = [];
  for (let i = 0; i < twigs; i++) { const a = i / twigs * TAU + r.range(-0.3, 0.3), l = S * spread * r.range(0.55, 0.9); const ex = S / 2 + Math.cos(a) * l, ey = S / 2 + Math.sin(a) * l; g.lineWidth = 4; g.beginPath(); g.moveTo(S / 2, S / 2); g.quadraticCurveTo(S / 2 + Math.cos(a + 0.3) * l * 0.5, S / 2 + Math.sin(a + 0.3) * l * 0.5, ex, ey); g.stroke(); tips.push([ex, ey, a]); }
  for (let i = 0; i < n; i++) {
    const t = r.pick(tips), k = Math.sqrt(r.next()), d = i / n, x = S / 2 + (t[0] - S / 2) * k + r.range(-1, 1) * S * 0.07, y = S / 2 + (t[1] - S / 2) * k + r.range(-1, 1) * S * 0.07;
    const L = len * r.range(0.75, 1.2); leaf(g, x, y, L, wid * L / len, t[2] + r.range(-1.2, 1.2), (lo + (hi - lo) * d) * r.range(0.88, 1.06) > 1 ? 1 : (lo + (hi - lo) * d) * r.range(0.88, 1.02), shape);
  }
}
const PAINT = {
  [FL.bark](g, r) { g.fillStyle = 'rgb(150,150,150)'; g.fillRect(0, 0, S, S); for (let i = 0; i < 1500; i++) { const x = r.range(0, S), y = r.range(0, S), h = r.range(20, 110), v = r.range(60, 235) | 0; g.strokeStyle = `rgba(${v},${v},${v},.34)`; g.lineWidth = r.range(1, 7); for (const ox of [0, S, -S]) for (const oy of [0, -S]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + r.range(-7, 7), y + oy + h / 2, x + ox, y + oy + h); g.stroke(); } } },
  [FL.birch](g, r) { g.fillStyle = 'rgb(226,224,214)'; g.fillRect(0, 0, S, S); for (let i = 0; i < 300; i++) { const v = r.range(180, 250) | 0; g.fillStyle = `rgba(${v},${v},${v - 8},.4)`; g.fillRect(r.range(0, S), r.range(0, S), r.range(20, 160), r.range(2, 9)); } for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(48,42,38,${r.range(0.5, 0.95)})`; const w = r.range(18, 100), x = r.range(0, S - w), y = r.range(8, S - 8), h = r.range(2, 8); g.beginPath(); g.ellipse(x + w / 2, y, w / 2, h, r.range(-0.06, 0.06), 0, TAU); g.fill(); } },
  [FL.broad](g, r) { cluster(g, r, { n: 120, len: 84, wid: 27 }); },
  [FL.small](g, r) { cluster(g, r, { n: 170, len: 48, wid: 20, twigs: 9 }); },
  [FL.maple](g, r) { cluster(g, r, { n: 88, len: 88, wid: 52, shape: 1 }); },
  [FL.fine](g, r) { cluster(g, r, { n: 330, len: 34, wid: 9, twigs: 11, spread: 0.44 }); },
  [FL.blossom](g, r) { const c = []; for (let i = 0; i < 62; i++) { const a = r.range(0, TAU), d = Math.sqrt(r.next()) * S * 0.4; c.push([S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d]); } g.strokeStyle = 'rgb(92,70,64)'; g.lineWidth = 4; for (let i = 0; i < 9; i++) { const p = c[i]; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(p[0], p[1]); g.stroke(); } c.forEach(([x, y], i) => { const R = r.range(26, 40), a0 = r.range(0, 6), l = 0.68 + 0.32 * i / c.length; for (let k = 0; k < 5; k++) leaf(g, x, y, R, R * 0.48, a0 + k * TAU / 5, l, 2); g.fillStyle = 'rgb(225,190,120)'; g.beginPath(); g.arc(x, y, R * 0.13, 0, TAU); g.fill(); }); },
  // branch pointing along +x from the left edge, needles on both sides
  [FL.pine](g, r) { g.lineCap = 'round'; const br = (x0, y0, a, len, w) => { const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len; for (let i = 0; i < len / 3.1; i++) { const t = i / (len / 3.1), x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; for (const s of [-1, 1]) { const na = a + s * r.range(0.5, 1.05), nl = w * r.range(0.65, 1.1) * (1 - t * 0.45), v = r.range(120, 250) | 0; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = r.range(1.6, 2.9); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(na) * nl, y + Math.sin(na) * nl); g.stroke(); } } g.strokeStyle = 'rgb(84,70,58)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }; for (let i = 0; i < 11; i++) { const t = 0.05 + i / 11 * 0.82, len = S * 0.46 * (1 - t * 0.78) * r.range(0.78, 1.08); br(S * t, S / 2, r.range(0.6, 0.85), len, 22); br(S * t + 18, S / 2, -r.range(0.6, 0.85), len * r.range(0.8, 1.05), 22); } br(4, S / 2, 0, S * 0.95, 24); },
  [FL.palm](g, r) { g.lineCap = 'round'; for (let i = 0; i < 74; i++) { const t = i / 74, x = 8 + t * S * 0.9, w = S * 0.46 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) * r.range(0.86, 1.02); for (const s of [-1, 1]) { const v = r.range(135, 250) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(x - 4, S / 2); g.quadraticCurveTo(x + w * 0.25, S / 2 + s * w * 0.55, x + w * 0.52, S / 2 + s * w); g.quadraticCurveTo(x + w * 0.36, S / 2 + s * w * 0.45, x + 6, S / 2); g.fill(); } } g.strokeStyle = 'rgb(180,170,130)'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S * 0.95, S / 2); g.stroke(); },
  [FL.willow](g, r) { for (let k = 0; k < 11; k++) { const x0 = S * (0.07 + k / 11 * 0.88), L = S * r.range(0.75, 0.98); g.strokeStyle = 'rgb(120,112,80)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0 + 10, L); g.stroke(); for (let i = 0; i < 40; i++) { const t = i / 40; leaf(g, x0 + 10 * t, L * t, r.range(28, 46) * (1 - t * 0.35), 6.5, Math.PI / 2 + r.sign() * r.range(0.25, 0.75), r.range(0.55, 1)); } } },
  [FL.cactus](g, r) { for (let x = 0; x < S; x++) { const v = 150 + Math.sin(x / S * TAU * 8) * 62; g.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; g.fillRect(x, 0, 1, S); } for (let k = 0; k < 8; k++) for (let i = 0; i < 26; i++) { const x = (k + 0.25) * S / 8, y = i * S / 26 + 8; g.strokeStyle = 'rgba(255,250,230,.85)'; g.lineWidth = 1.6; for (let j = 0; j < 5; j++) { const a = r.range(0, TAU); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 11, y + Math.sin(a) * 11); g.stroke(); } } },
  [FL.fern](g, r) { for (let i = 0; i < 26; i++) { const t = i / 26, x = 10 + t * S * 0.9, w = S * 0.4 * Math.pow(Math.sin(Math.PI * (0.12 + t * 0.85)), 0.8); for (const s of [-1, 1]) for (let j = 0; j < 9; j++) { const u = j / 9, px = x + u * w * 0.28, py = S / 2 + s * u * w; leaf(g, px, py, 24 * (1 - u * 0.6), 9 * (1 - u * 0.5), s * 0.5 + (j % 2 ? 0.9 : -0.3) * s, r.range(0.6, 1)); } g.strokeStyle = 'rgb(150,150,120)'; } g.lineWidth = 5; g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S * 0.95, S / 2); g.stroke(); },
  [FL.solid](g, r) { g.fillStyle = 'rgb(235,235,235)'; g.fillRect(0, 0, S, S); for (let i = 0; i < 900; i++) { const v = r.range(200, 255) | 0; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(r.range(0, S), r.range(0, S), r.range(4, 40), r.range(3, 14)); } },
  [FL.petal](g, r) { for (let k = 0; k < 13; k++) leaf(g, S / 2, S / 2, S * 0.47, S * 0.075, k * TAU / 13, r.range(0.85, 1)); g.fillStyle = 'rgb(255,205,60)'; g.beginPath(); g.arc(S / 2, S / 2, S * 0.105, 0, TAU); g.fill(); },
};
export function floraTexture(renderer) {
  const n = Object.keys(FL).length, data = new Uint8Array(S * S * 4 * n), c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true });
  for (let l = 0; l < n; l++) {
    g.clearRect(0, 0, S, S); PAINT[l](g, new RNG(100 + l * 7)); const d = g.getImageData(0, 0, S, S).data; let s = 0, w = 0; for (let i = 0; i < d.length; i += 16) { s += d[i] * d[i + 3]; w += d[i + 3]; } const av = w ? s / w : 128;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = d[i + 1] = d[i + 2] = av; } data.set(d, l * S * S * 4);
  }
  const t = new THREE.DataArrayTexture(data, S, S, n); t.format = THREE.RGBAFormat; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t;
}
