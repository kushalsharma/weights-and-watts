// Every texture in the game, painted here at start-up.
import * as THREE from 'three';
import { mulberry32 } from '../core/math.js';

// Tileable value noise on a period-`p` lattice.
function lattice(seed, p) {
  const rng = mulberry32(seed);
  const v = new Float32Array(p * p);
  for (let i = 0; i < v.length; i++) v[i] = rng();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p;
    const x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
    const a = v[y0 * p + x0], b = v[y0 * p + x1], c = v[y1 * p + x0], d = v[y1 * p + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

function periodicFbm(seed, size, base, octaves) {
  const layers = [];
  for (let o = 0; o < octaves; o++) layers.push(lattice(seed + o * 101, base << o));
  const out = new Float32Array(size * size);
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let s = 0, a = 1;
      for (let o = 0; o < octaves; o++) {
        const f = (base << o) / size;
        s += a * layers[o](x * f, y * f);
        a *= 0.55;
      }
      out[y * size + x] = s;
      if (s < lo) lo = s;
      if (s > hi) hi = s;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

function repeatTex(tex, srgb) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function noiseTexture() {
  const S = 256;
  const r = periodicFbm(1, S, 4, 5), g = periodicFbm(2, S, 8, 4), b = periodicFbm(3, S, 32, 3), a = periodicFbm(4, S, 4, 3);
  const data = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    data[i * 4] = r[i] * 255;
    data[i * 4 + 1] = g[i] * 255;
    data[i * 4 + 2] = b[i] * 255;
    data[i * 4 + 3] = a[i] * 255;
  }
  return repeatTex(new THREE.DataTexture(data, S, S, THREE.RGBAFormat));
}

export function waterNormalTexture() {
  const S = 256;
  const h = periodicFbm(7, S, 8, 4);
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const dx = (h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)]) * 9;
      const dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * 9;
      const l = Math.hypot(dx, dy, 1);
      data[i * 4] = (-dx / l * 0.5 + 0.5) * 255;
      data[i * 4 + 1] = (-dy / l * 0.5 + 0.5) * 255;
      data[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255;
      data[i * 4 + 3] = h[i] * 255;
    }
  }
  return repeatTex(new THREE.DataTexture(data, S, S, THREE.RGBAFormat));
}

export function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  // kept in system memory: GPU-backed canvases come back empty after a graphics reset
  draw(c.getContext('2d', { willReadFrequently: true }), w, h);
  return c;
}

const gray = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

function leafShape(g, x, y, len, wid, ang) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.beginPath();
  g.moveTo(-len / 2, 0);
  g.quadraticCurveTo(0, -wid, len / 2, 0);
  g.quadraticCurveTo(0, wid, -len / 2, 0);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.16)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(-len / 2, 0);
  g.lineTo(len / 2, 0);
  g.stroke();
  g.restore();
}

// Atlas, in UV space (v up): [0,0] broadleaf, [1,0] pine needles, [0,1] willow strands, [1,1] solid white.
export function foliageAtlas() {
  const rng = mulberry32(99);
  const c = canvas(1024, 1024, (g) => {
    // canvas y is flipped relative to v, so v<0.5 is the bottom half
    const cell = (cx, cy, fn) => {
      g.save();
      g.translate(cx * 512, (1 - cy) * 512);
      g.beginPath();
      g.rect(0, 0, 512, 512);
      g.clip();
      fn();
      g.restore();
    };
    cell(0, 0, () => {
      for (let i = 0; i < 230; i++) {
        const a = rng() * 6.283, d = Math.sqrt(rng()) * 205;
        const x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d;
        const light = 150 + (1 - y / 512) * 90 + rng() * 45;
        g.fillStyle = gray(Math.min(255, light));
        leafShape(g, x, y, 58 + rng() * 30, 20 + rng() * 9, a + (rng() - 0.5) * 1.4);
      }
    });
    cell(1, 0, () => {
      g.lineCap = 'round';
      for (let b = 0; b < 46; b++) {
        const bx = 256 + (rng() - 0.5) * 340, by = 110 + rng() * 310;
        const spread = 1 - Math.abs(bx - 256) / 300;
        for (let i = 0; i < 26; i++) {
          const t = i / 26;
          const x = bx + (bx < 256 ? -1 : 1) * t * 74 * spread, y = by + t * 46;
          g.strokeStyle = gray(140 + rng() * 115);
          g.lineWidth = 6 + rng() * 3;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (rng() - 0.5) * 46, y + 14 + rng() * 34);
          g.stroke();
        }
      }
    });
    cell(0, 1, () => {
      for (let s = 0; s < 30; s++) {
        const x = 40 + rng() * 432;
        const len = 280 + rng() * 210;
        const sway = (rng() - 0.5) * 60;
        for (let y = 8; y < len; y += 17) {
          g.fillStyle = gray(160 + rng() * 95);
          const px = x + Math.sin(y / 90) * sway * 0.4;
          leafShape(g, px + (rng() - 0.5) * 16, y, 34 + rng() * 14, 8, 1.2 + (rng() - 0.5));
        }
      }
    });
    cell(1, 1, () => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 512, 512);
    });
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.premultiplyAlpha = false;
  return tex;
}

function speckle(g, w, h, rng, n, lo, hi, a, size) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = gray(lo + rng() * (hi - lo), a);
    const s = 1 + rng() * size;
    g.fillRect(rng() * w, rng() * h, s, s);
  }
}

// Greyscale detail maps; vertex colours supply the hue.
export function buildingTextures() {
  const rng = mulberry32(1234);
  const make = (draw) => repeatTex(new THREE.CanvasTexture(canvas(256, 256, draw)), true);
  const stone = make((g) => {
    g.fillStyle = gray(120);
    g.fillRect(0, 0, 256, 256);
    let y = 0;
    for (let row = 0; row < 8; row++, y += 32) {
      let x = row % 2 ? -26 : 0;
      while (x < 256) {
        const w = 40 + rng() * 34;
        const v = 180 + rng() * 75;
        for (const off of [0, 256]) {
          g.fillStyle = gray(v);
          g.fillRect(x + 2 + off, y + 2, w - 3, 29);
          g.fillStyle = gray(255, 0.22);
          g.fillRect(x + 2 + off, y + 2, w - 3, 3);
          g.fillStyle = gray(0, 0.18);
          g.fillRect(x + 2 + off, y + 28, w - 3, 3);
        }
        x += w;
      }
    }
    speckle(g, 256, 256, rng, 2600, 60, 255, 0.22, 3);
  });
  const wood = make((g) => {
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = gray(190 + rng() * 55);
      g.fillRect(x, 0, 32, 256);
      for (let i = 0; i < 14; i++) {
        g.strokeStyle = gray(90 + rng() * 60, 0.35);
        g.lineWidth = 1 + rng() * 1.6;
        const px = x + rng() * 30;
        g.beginPath();
        g.moveTo(px, 0);
        g.bezierCurveTo(px + (rng() - 0.5) * 9, 80, px + (rng() - 0.5) * 9, 170, px, 256);
        g.stroke();
      }
      g.fillStyle = gray(60, 0.6);
      g.fillRect(x, 0, 2, 256);
    }
  });
  const roof = make((g) => {
    g.fillStyle = gray(130);
    g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      for (let x = row % 2 ? -16 : 0; x < 256; x += 32) {
        const v = 175 + rng() * 80;
        for (const off of [0, 256]) {
          g.fillStyle = gray(v);
          g.beginPath();
          g.moveTo(x + off + 1, y);
          g.lineTo(x + off + 31, y);
          g.lineTo(x + off + 31, y + 24);
          g.quadraticCurveTo(x + off + 16, y + 36, x + off + 1, y + 24);
          g.fill();
        }
      }
    }
    speckle(g, 256, 256, rng, 1500, 60, 255, 0.18, 2);
  });
  const thatch = make((g) => {
    g.fillStyle = gray(175);
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const x = rng() * 256, y = rng() * 256;
      g.strokeStyle = gray(110 + rng() * 145, 0.75);
      g.lineWidth = 1 + rng();
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rng() - 0.5) * 6, y + 12 + rng() * 20);
      g.stroke();
    }
    for (let y = 0; y < 256; y += 64) {
      g.fillStyle = gray(40, 0.3);
      g.fillRect(0, y, 256, 5);
    }
  });
  const plaster = make((g) => {
    g.fillStyle = gray(228);
    g.fillRect(0, 0, 256, 256);
    speckle(g, 256, 256, rng, 5000, 170, 255, 0.35, 4);
    speckle(g, 256, 256, rng, 60, 120, 190, 0.12, 24);
  });
  const cloth = make((g) => {
    g.fillStyle = gray(225);
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 4) {
      g.fillStyle = gray(150, 0.18);
      g.fillRect(i, 0, 2, 256);
      g.fillRect(0, i, 256, 2);
    }
    g.fillStyle = gray(120, 0.45);
    for (let i = 0; i < 256; i += 64) g.fillRect(i, 0, 26, 256);
  });
  return { stone, wood, roof, thatch, plaster, cloth };
}

export function glowTexture() {
  const c = canvas(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.22, 'rgba(255,255,255,0.55)');
    grd.addColorStop(0.55, 'rgba(255,255,255,0.12)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The traveller's sail: dyed canvas with a rising-star motif.
export function gliderTexture() {
  const rng = mulberry32(5);
  const c = canvas(512, 256, (g) => {
    g.fillStyle = '#d8c9a3';
    g.fillRect(0, 0, 512, 256);
    const band = (y, h, col) => { g.fillStyle = col; g.fillRect(0, y, 512, h); };
    band(150, 34, '#2f6f73');
    band(192, 12, '#c4553a');
    band(212, 44, '#2f6f73');
    g.save();
    g.translate(256, 84);
    g.fillStyle = '#c4553a';
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 17 : i % 4 ? 40 : 66;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    g.fillStyle = '#f4d98a';
    g.beginPath();
    g.arc(0, 0, 14, 0, 7);
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(90,60,30,0.35)';
    g.lineWidth = 2;
    for (let x = 0; x <= 512; x += 64) {
      g.beginPath();
      g.moveTo(256, 0);
      g.lineTo(x, 256);
      g.stroke();
    }
    for (let i = 0; i < 2400; i++) {
      g.fillStyle = `rgba(80,60,40,${rng() * 0.08})`;
      g.fillRect(rng() * 512, rng() * 256, 2, 2);
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
