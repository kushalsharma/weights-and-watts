// Paints the city's ground map (streets, markings, plazas, lawns, beach, quay) onto a canvas.
import { WX0, WZ0, WSIZE } from '../layout.js';
import { ROAD_X, ROAD_Z, ROAD_HALF, HARBOR, LIGHTHOUSE, coastZ, mulberry } from '../city.js';

export function paintGround(city, size = 2048) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const k = size / WSIZE;
  const rand = mulberry(99);
  const rect = (x0, z0, x1, z1, color) => {
    g.fillStyle = color;
    g.fillRect((x0 - WX0) * k, (z0 - WZ0) * k, (x1 - x0) * k, (z1 - z0) * k);
  };
  const speckle = (x0, z0, x1, z1, n, colors, s0, s1) => {
    for (let i = 0; i < n; i++) {
      const s = s0 + rand() * (s1 - s0);
      g.fillStyle = colors[(rand() * colors.length) | 0];
      g.fillRect((x0 + rand() * (x1 - x0) - WX0) * k, (z0 + rand() * (z1 - z0) - WZ0) * k, s * k, s * k);
    }
  };
  const grid = (x0, z0, x1, z1, step, color, w = 1) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    for (let x = x0; x <= x1; x += step) {
      g.moveTo((x - WX0) * k, (z0 - WZ0) * k);
      g.lineTo((x - WX0) * k, (z1 - WZ0) * k);
    }
    for (let z = z0; z <= z1; z += step) {
      g.moveTo((x0 - WX0) * k, (z - WZ0) * k);
      g.lineTo((x1 - WX0) * k, (z - WZ0) * k);
    }
    g.stroke();
  };
  const X1 = WX0 + WSIZE, Z1 = WZ0 + WSIZE;

  // countryside
  rect(WX0, WZ0, X1, Z1, '#66783d');
  speckle(WX0, WZ0, X1, Z1, 26000, ['#576a32', '#748645', '#7d8a4a', '#4f622e'], 0.6, 2.6);

  // beach and sea floor follow the coastline
  for (let x = WX0; x < X1; x += 0.8) {
    const zc = coastZ(x);
    rect(x, zc - 13, x + 0.9, zc + 15, '#d8c18f');
    rect(x, zc + 15, x + 0.9, zc + 34, '#a99f72');
    rect(x, zc + 34, x + 0.9, Z1, '#4d5a48');
  }
  speckle(WX0, 76, X1, 100, 14000, ['#cdb480', '#e3cf9e', '#c4ab77'], 0.25, 0.9);
  speckle(WX0, 108, X1, Z1, 9000, ['rgba(61,74,60,0.35)', 'rgba(102,104,76,0.3)', 'rgba(87,96,74,0.35)'], 0.4, 1.6);

  // town pavement
  const tx0 = ROAD_X[0] - 8, tx1 = ROAD_X.at(-1) + 8, tz0 = ROAD_Z[0] - 8;
  rect(tx0, tz0, tx1, 58, '#a29b8e');
  grid(tx0, tz0, tx1, 58, 1.6, 'rgba(70,64,56,0.20)');

  for (const p of city.parks) {
    rect(p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2, '#5d8136');
    speckle(p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2, 2600, ['#4f712d', '#6e9341', '#789a44'], 0.3, 1.1);
    rect(p.x - 1.6, p.z - p.d / 2, p.x + 1.6, p.z + p.d / 2, '#c9b68e');
    rect(p.x - p.w / 2, p.z - 1.4, p.x + p.w / 2, p.z + 1.4, '#c9b68e');
    g.fillStyle = '#c9b68e';
    g.beginPath();
    g.arc((p.x - WX0) * k, (p.z - WZ0) * k, 5 * k, 0, 7);
    g.fill();
    g.fillStyle = '#4f8fa6';
    g.beginPath();
    g.arc((p.x - WX0) * k, (p.z - WZ0) * k, 2.8 * k, 0, 7);
    g.fill();
  }
  for (const p of city.plazas) {
    const x0 = p.x - p.w / 2 + 1, z0 = p.z - p.d / 2 + 1, x1 = p.x + p.w / 2 - 1, z1 = p.z + p.d / 2 - 1;
    rect(x0, z0, x1, z1, rand() < 0.5 ? '#b7ac98' : '#a9a69c');
    grid(x0, z0, x1, z1, 2.4, 'rgba(60,52,40,0.22)');
  }
  for (const p of city.yards) {
    rect(p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2, '#85827a');
    speckle(p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2, 1200, ['#6f6c66', '#99968c', '#55524c'], 0.2, 1.4);
  }
  // house lawns
  for (const l of city.lots) {
    const outer = l.x < ROAD_X[1] || l.x > ROAD_X[6] || l.z < ROAD_Z[1];
    if (!outer || l.z > 56) continue;
    rect(l.x - l.w / 2 - 3, l.z - l.d / 2 - 2.6, l.x + l.w / 2 + 3, l.z + l.d / 2 + 2.6, '#6b8a3e');
    speckle(l.x - l.w / 2 - 3, l.z - l.d / 2 - 2.6, l.x + l.w / 2 + 3, l.z + l.d / 2 + 2.6, 260, ['#5b7a34', '#7b9a48'], 0.3, 0.9);
    rect(l.x - 0.8, l.z + l.d / 2, l.x + 0.8, l.z + l.d / 2 + 2.6, '#b4a995');
  }
  // building footings
  for (const l of city.lots) rect(l.x - l.w / 2 - 0.35, l.z - l.d / 2 - 0.35, l.x + l.w / 2 + 0.35, l.z + l.d / 2 + 0.35, '#6e6a63');

  // promenade
  rect(tx0, 58, HARBOR.x0, 72.5, '#c2a484');
  grid(tx0, 58, HARBOR.x0, 72.5, 1.2, 'rgba(90,60,40,0.3)');
  rect(tx0, 71.8, HARBOR.x0, 73, '#8d8478');
  // harbour quay
  rect(HARBOR.x0, 56, HARBOR.x1, HARBOR.quayZ + 0.8, '#8f8c85');
  grid(HARBOR.x0, 56, HARBOR.x1, HARBOR.quayZ, 6.4, 'rgba(40,40,40,0.3)', 2);
  speckle(HARBOR.x0, 56, HARBOR.x1, HARBOR.quayZ, 4000, ['rgba(105,102,94,0.45)', 'rgba(170,166,156,0.4)', 'rgba(80,76,68,0.35)'], 0.2, 0.7);
  rect(HARBOR.x0, HARBOR.quayZ - 1.5, HARBOR.x1, HARBOR.quayZ - 0.9, '#e2b42c');

  // streets
  const zStreets = [...ROAD_Z];
  for (const z of zStreets) rect(tx0, z - ROAD_HALF - 1.6, tx1, z + ROAD_HALF + 1.6, '#b9b2a4');
  for (const x of ROAD_X) rect(x - ROAD_HALF - 1.6, tz0, x + ROAD_HALF + 1.6, 57, '#b9b2a4');
  for (const z of zStreets) rect(tx0, z - ROAD_HALF, tx1, z + ROAD_HALF, '#3f4044');
  for (const x of ROAD_X) rect(x - ROAD_HALF, tz0, x + ROAD_HALF, 56, '#3f4044');
  for (const z of zStreets) speckle(tx0, z - ROAD_HALF, tx1, z + ROAD_HALF, 1500, ['#35363a', '#4a4b50', '#2f3033'], 0.2, 1.2);
  for (const x of ROAD_X) speckle(x - ROAD_HALF, tz0, x + ROAD_HALF, 56, 900, ['#35363a', '#4a4b50', '#2f3033'], 0.2, 1.2);
  for (const z of zStreets)
    for (let x = tx0; x < tx1; x += 4) if (!ROAD_X.some((r) => Math.abs(r - x - 1) < 8.5)) rect(x, z - 0.1, x + 2.2, z + 0.1, '#e0b93a');
  for (const x of ROAD_X)
    for (let z = tz0; z < 52; z += 4) if (!ROAD_Z.some((r) => Math.abs(r - z - 1) < 8.5)) rect(x - 0.1, z, x + 0.1, z + 2.2, '#e0b93a');
  // crosswalks
  for (const x of ROAD_X)
    for (const z of zStreets)
      for (let s = -3.4; s < 3.4; s += 1.15) {
        for (const off of [-6.6, 4.8]) {
          rect(x + s, z + off, x + s + 0.55, z + off + 1.8, '#d9d6cc');
          rect(x + off, z + s, x + off + 1.8, z + s + 0.55, '#d9d6cc');
        }
      }

  // lighthouse rock
  g.save();
  for (const [r, col] of [[24, '#8a8272'], [17, '#7b7a60'], [10, '#6c7d42']]) {
    g.fillStyle = col;
    g.beginPath();
    g.arc((LIGHTHOUSE.x - WX0) * k, (LIGHTHOUSE.z - WZ0) * k, r * k, 0, 7);
    g.fill();
  }
  g.restore();
  speckle(LIGHTHOUSE.x - 24, LIGHTHOUSE.z - 24, LIGHTHOUSE.x + 24, LIGHTHOUSE.z + 24, 900, ['#6d665a', '#9a9282', '#565045'], 0.4, 2);
  rect(LIGHTHOUSE.x - 1.6, 62, LIGHTHOUSE.x + 1.6, LIGHTHOUSE.z - 3, '#c9b68e');

  // grit
  speckle(tx0, tz0, tx1, 72, 30000, ['rgba(30,25,20,0.18)', 'rgba(255,250,235,0.14)'], 0.15, 0.5);
  return c;
}
