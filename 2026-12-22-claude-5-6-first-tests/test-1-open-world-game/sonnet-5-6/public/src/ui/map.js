// The chart that fills in as you travel: full-screen view and heading-up minimap.
import { clamp } from '../core/math.js';

const TILE = 256;
const CPU = { willReadFrequently: true }; // tile canvases must survive a graphics reset
const RES = 64;
const CELL = 32;
const BEACON_REVEAL = 460;

const ICONS = {
  village: '#ffd08a', ruin: '#d9c9ff', sunken: '#8fd8ff', beacon: '#9db8ff', stones: '#a8f0c8',
  camp: '#ff9c5a', trial: '#7ff0ee', statue: '#e8e0c8',
};

export function drawIcon(g, type, x, y, size = 7, lit = false) {
  g.save();
  g.translate(x, y);
  g.fillStyle = lit ? '#ffd45e' : ICONS[type] || '#fff';
  g.strokeStyle = 'rgba(8,10,20,0.9)';
  g.lineWidth = 2;
  g.beginPath();
  const s = size;
  switch (type) {
    case 'village':
      g.moveTo(-s, s * 0.8); g.lineTo(-s, -s * 0.1); g.lineTo(0, -s); g.lineTo(s, -s * 0.1); g.lineTo(s, s * 0.8); g.closePath();
      break;
    case 'beacon':
      if (lit) {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? s * 0.45 : s * 1.3;
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath();
      } else {
        g.moveTo(-s * 0.55, s); g.lineTo(-s * 0.3, -s * 0.5); g.lineTo(0, -s * 1.2); g.lineTo(s * 0.3, -s * 0.5); g.lineTo(s * 0.55, s); g.closePath();
      }
      break;
    case 'ruin': case 'sunken':
      g.rect(-s * 0.9, -s * 0.9, s * 0.55, s * 1.8); g.rect(s * 0.35, -s * 0.4, s * 0.55, s * 1.3); g.rect(-s * 0.9, -s, s * 1.8, s * 0.4);
      break;
    case 'stones':
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.moveTo(Math.cos(a) * s * 0.8 + 2, Math.sin(a) * s * 0.8);
        g.arc(Math.cos(a) * s * 0.8, Math.sin(a) * s * 0.8, s * 0.28, 0, 7);
      }
      break;
    case 'camp':
      g.moveTo(-s, s * 0.7); g.lineTo(0, -s * 0.9); g.lineTo(s, s * 0.7); g.closePath();
      break;
    case 'trial':
      g.arc(0, 0, s * 0.85, 0, 7); g.moveTo(s * 0.35, 0); g.arc(0, 0, s * 0.35, 0, 7, true);
      break;
    default:
      g.moveTo(0, -s); g.lineTo(s * 0.7, 0); g.lineTo(0, s); g.lineTo(-s * 0.7, 0); g.closePath();
  }
  g.stroke();
  g.fill();
  g.restore();
}

export class WorldMap {
  constructor(pool, state) {
    this.pool = pool;
    this.state = state;
    this.tiles = new Map();
    this.view = { x: 0, z: 0, scale: 0.42 };
    this.canvas = document.getElementById('map-canvas');
    this.mini = document.getElementById('minimap');
    this.tip = document.getElementById('map-tip');
    this.open = false;
    this.dirty = true;
    this.miniClock = 0;
    this.revealClock = 0;
    this.brush = this.makeBrush();
    this.bind();
  }

  makeBrush() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d', CPU);
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(0,0,0,1)');
    grd.addColorStop(0.62, 'rgba(0,0,0,0.9)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return c;
  }

  tile(tx, tz) {
    const key = tx + ',' + tz;
    let t = this.tiles.get(key);
    if (t) return t;
    const canvas = () => {
      const c = document.createElement('canvas');
      c.width = c.height = RES;
      return c;
    };
    t = { tx, tz, image: null, mask: canvas(), out: canvas(), used: false, stale: true, job: null };
    this.tiles.set(key, t);
    // replay what was already explored under this tile
    const per = TILE / CELL;
    for (let j = -2; j < per + 2; j++) {
      for (let i = -2; i < per + 2; i++) {
        const cx = tx * per + i, cz = tz * per + j;
        if (this.state.explored.has(cx + ',' + cz)) this.stamp(t, (cx + 0.5) * CELL, (cz + 0.5) * CELL, 46);
      }
    }
    for (const b of this.state.litBeacons.values()) this.stamp(t, b.x, b.z, BEACON_REVEAL);
    return t;
  }

  stamp(t, x, z, radius) {
    const k = RES / TILE;
    const px = (x - t.tx * TILE) * k, pz = (z - t.tz * TILE) * k, r = radius * k;
    if (px + r < 0 || pz + r < 0 || px - r > RES || pz - r > RES) return;
    t.mask.getContext('2d', CPU).drawImage(this.brush, px - r, pz - r, r * 2, r * 2);
    t.used = true;
    t.stale = true;
  }

  stampAll(x, z, radius) {
    for (let tz = Math.floor((z - radius) / TILE); tz <= Math.floor((z + radius) / TILE); tz++) {
      for (let tx = Math.floor((x - radius) / TILE); tx <= Math.floor((x + radius) / TILE); tx++) {
        const existed = this.tiles.has(tx + ',' + tz);
        const t = this.tile(tx, tz);
        if (existed) this.stamp(t, x, z, radius);
      }
    }
    this.dirty = true;
  }

  // Called as the traveller moves; high places let you see further.
  explore(p, groundHeight) {
    const radius = clamp(95 + (p.y - groundHeight) * 2.5 + Math.max(0, p.y - 20) * 0.9, 95, 250);
    const n = Math.ceil(radius / CELL);
    const ci = Math.floor(p.x / CELL), cj = Math.floor(p.z / CELL);
    for (let j = cj - n; j <= cj + n; j++) {
      for (let i = ci - n; i <= ci + n; i++) {
        const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL;
        if ((x - p.x) ** 2 + (z - p.z) ** 2 > radius * radius) continue;
        const key = i + ',' + j;
        if (this.state.explored.has(key)) continue;
        // create tiles before recording, so the replay does not stamp this cell twice
        this.stampAll(x, z, 46);
        this.state.explored.add(key);
      }
    }
  }

  revealBeacon(x, z) {
    this.stampAll(x, z, BEACON_REVEAL);
  }

  // Returns the drawable for a tile, rendering its terrain in a worker on first use.
  drawable(tx, tz) {
    const t = this.tiles.get(tx + ',' + tz) || (this.anyExploredNear(tx, tz) ? this.tile(tx, tz) : null);
    if (!t || !t.used) return null;
    if (!t.image) {
      if (!t.job) {
        t.job = this.pool.run('map', { x0: tx * TILE, z0: tz * TILE, size: TILE, res: RES }, 900, (r) => {
          const c = document.createElement('canvas');
          c.width = c.height = RES;
          c.getContext('2d', CPU).putImageData(new ImageData(r.pixels, RES, RES), 0, 0);
          t.image = c;
          t.stale = true;
          this.dirty = true;
        });
      }
      return null;
    }
    if (t.stale) {
      const g = t.out.getContext('2d', CPU);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, RES, RES);
      g.drawImage(t.image, 0, 0);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(t.mask, 0, 0);
      t.stale = false;
    }
    return t.out;
  }

  anyExploredNear(tx, tz) {
    const per = TILE / CELL;
    for (let j = 0; j < per; j++) {
      for (let i = 0; i < per; i++) {
        if (this.state.explored.has((tx * per + i) + ',' + (tz * per + j))) return true;
      }
    }
    for (const b of this.state.litBeacons.values()) {
      if (Math.abs(b.x - (tx + 0.5) * TILE) < BEACON_REVEAL + TILE / 2 && Math.abs(b.z - (tz + 0.5) * TILE) < BEACON_REVEAL + TILE / 2) return true;
    }
    return false;
  }

  drawTiles(g, cx, cz, halfW, halfH, scale) {
    g.imageSmoothingEnabled = true;
    for (let tz = Math.floor((cz - halfH) / TILE); tz <= Math.floor((cz + halfH) / TILE); tz++) {
      for (let tx = Math.floor((cx - halfW) / TILE); tx <= Math.floor((cx + halfW) / TILE); tx++) {
        const img = this.drawable(tx, tz);
        if (!img) continue;
        g.drawImage(img, (tx * TILE - cx) * scale, (tz * TILE - cz) * scale, TILE * scale + 0.6, TILE * scale + 0.6);
      }
    }
  }

  markers() {
    const out = [];
    const s = this.state;
    for (const [id, p] of s.found) out.push({ ...p, id, lit: s.litBeacons.has(id) });
    for (const [id, p] of s.marks) if (!s.found.has(id)) out.push({ ...p, id, rumour: true });
    for (const [id, p] of s.litBeacons) if (!s.found.has(id)) out.push({ ...p, id, type: 'beacon', lit: true });
    return out;
  }

  // ---------------------------------------------------------------- full map
  show(player) {
    this.open = true;
    this.view.x = player.pos.x;
    this.view.z = player.pos.z;
    this.dirty = true;
    this.tip.classList.add('hidden');
  }

  hide() {
    this.open = false;
  }

  bind() {
    const c = this.canvas;
    let drag = null;
    c.addEventListener('mousedown', (e) => {
      if (e.button === 2) {
        this.state.waypoint = null;
        this.dirty = true;
        return;
      }
      drag = { x: e.clientX, y: e.clientY, moved: 0 };
    });
    addEventListener('mouseup', (e) => {
      if (!drag) return;
      if (drag.moved < 5 && this.open) {
        const w = this.toWorld(e.clientX, e.clientY);
        this.state.waypoint = { x: w.x, z: w.z };
        this.dirty = true;
      }
      drag = null;
    });
    c.addEventListener('mousemove', (e) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        this.view.x -= dx / this.view.scale;
        this.view.z -= dy / this.view.scale;
        drag.x = e.clientX;
        drag.y = e.clientY;
        this.dirty = true;
      }
      this.hover(e.clientX, e.clientY);
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const before = this.toWorld(e.clientX, e.clientY);
      this.view.scale = clamp(this.view.scale * (e.deltaY > 0 ? 0.84 : 1.19), 0.07, 2.4);
      const after = this.toWorld(e.clientX, e.clientY);
      this.view.x += before.x - after.x;
      this.view.z += before.z - after.z;
      this.dirty = true;
    }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  toWorld(px, py) {
    return { x: this.view.x + (px - innerWidth / 2) / this.view.scale, z: this.view.z + (py - innerHeight / 2) / this.view.scale };
  }

  hover(px, py) {
    let best = null, bd = 14;
    for (const m of this.markers()) {
      const x = (m.x - this.view.x) * this.view.scale + innerWidth / 2, y = (m.z - this.view.z) * this.view.scale + innerHeight / 2;
      const d = Math.hypot(px - x, py - y);
      if (d < bd) { bd = d; best = m; }
    }
    if (!best) {
      this.tip.classList.add('hidden');
      return;
    }
    this.tip.textContent = best.rumour ? `${best.name} (rumoured)` : best.lit ? `${best.name} · lit` : best.name;
    this.tip.style.left = `${px + 14}px`;
    this.tip.style.top = `${py + 10}px`;
    this.tip.classList.remove('hidden');
  }

  renderFull(player) {
    const c = this.canvas;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = innerWidth, h = innerHeight;
    if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) {
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    const g = c.getContext('2d');
    const { x, z, scale } = this.view;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#10162a';
    g.fillRect(0, 0, w, h);
    // faint grid over the unknown
    g.strokeStyle = 'rgba(150,170,220,0.09)';
    g.lineWidth = 1;
    g.beginPath();
    for (let gx = Math.floor((x - w / 2 / scale) / TILE) * TILE; gx < x + w / 2 / scale; gx += TILE) {
      const sx = (gx - x) * scale + w / 2;
      g.moveTo(sx, 0); g.lineTo(sx, h);
    }
    for (let gz = Math.floor((z - h / 2 / scale) / TILE) * TILE; gz < z + h / 2 / scale; gz += TILE) {
      const sy = (gz - z) * scale + h / 2;
      g.moveTo(0, sy); g.lineTo(w, sy);
    }
    g.stroke();
    g.save();
    g.translate(w / 2, h / 2);
    this.drawTiles(g, x, z, w / 2 / scale, h / 2 / scale, scale);
    g.font = '13px Georgia, serif';
    g.textAlign = 'center';
    for (const m of this.markers()) {
      const sx = (m.x - x) * scale, sy = (m.z - z) * scale;
      if (Math.abs(sx) > w / 2 + 30 || Math.abs(sy) > h / 2 + 30) continue;
      g.globalAlpha = m.rumour ? 0.62 : 1;
      drawIcon(g, m.type, sx, sy, 7.5, m.lit);
      if (scale > 0.3 || m.type === 'village') {
        g.fillStyle = 'rgba(0,0,0,0.75)';
        g.fillText(m.rumour ? `${m.name}?` : m.name, sx + 1, sy + 23);
        g.fillStyle = '#f4ecd8';
        g.fillText(m.rumour ? `${m.name}?` : m.name, sx, sy + 22);
      }
      g.globalAlpha = 1;
    }
    this.drawWaypoint(g, x, z, scale);
    this.arrow(g, (player.pos.x - x) * scale, (player.pos.z - z) * scale, Math.PI - player.yaw, 10);
    g.restore();
    // north mark
    g.fillStyle = '#f0c96a';
    g.font = '20px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('N', w - 38, 44);
    g.beginPath();
    g.moveTo(w - 38, 52); g.lineTo(w - 44, 70); g.lineTo(w - 38, 65); g.lineTo(w - 32, 70);
    g.fill();
  }

  drawWaypoint(g, cx, cz, scale) {
    const wp = this.state.waypoint;
    if (!wp) return;
    const sx = (wp.x - cx) * scale, sy = (wp.z - cz) * scale;
    g.save();
    g.translate(sx, sy);
    g.strokeStyle = '#081018';
    g.fillStyle = '#ff6b5a';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-12, -14, -7, -24, 0, -24);
    g.bezierCurveTo(7, -24, 12, -14, 0, 0);
    g.stroke();
    g.fill();
    g.restore();
  }

  arrow(g, x, y, angle, size) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.beginPath();
    g.moveTo(0, -size);
    g.lineTo(size * 0.7, size * 0.75);
    g.lineTo(0, size * 0.35);
    g.lineTo(-size * 0.7, size * 0.75);
    g.closePath();
    g.fillStyle = '#fff';
    g.strokeStyle = '#1a2440';
    g.lineWidth = 2;
    g.stroke();
    g.fill();
    g.restore();
  }

  // ---------------------------------------------------------------- minimap
  renderMini(dt, player, camYaw) {
    this.miniClock -= dt;
    if (this.miniClock > 0) return;
    this.miniClock = 1 / 20;
    const c = this.mini, g = c.getContext('2d');
    const S = c.width, R = S / 2 - 6, scale = 0.46;
    const px = player.pos.x, pz = player.pos.z;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, S, S);
    g.save();
    g.translate(S / 2, S / 2);
    g.beginPath();
    g.arc(0, 0, R, 0, 7);
    g.clip();
    g.fillStyle = 'rgba(14,20,40,0.82)';
    g.fillRect(-R, -R, R * 2, R * 2);
    g.rotate(camYaw + Math.PI);
    const reach = (R * 1.45) / scale;
    this.drawTiles(g, px, pz, reach, reach, scale);
    for (const m of this.markers()) {
      const sx = (m.x - px) * scale, sy = (m.z - pz) * scale;
      if (sx * sx + sy * sy > R * R * 1.1) continue;
      g.save();
      g.translate(sx, sy);
      g.rotate(-(camYaw + Math.PI));
      g.globalAlpha = m.rumour ? 0.65 : 1;
      drawIcon(g, m.type, 0, 0, 5.5, m.lit);
      g.restore();
    }
    g.restore();
    g.save();
    g.translate(S / 2, S / 2);
    // waypoint pinned to the rim when off the map
    const wp = this.state.waypoint;
    if (wp) {
      const a = camYaw + Math.PI;
      const dx = (wp.x - px) * scale, dz = (wp.z - pz) * scale;
      let x = dx * Math.cos(a) - dz * Math.sin(a), y = dx * Math.sin(a) + dz * Math.cos(a);
      const d = Math.hypot(x, y);
      if (d > R - 4) { x *= (R - 4) / d; y *= (R - 4) / d; }
      g.fillStyle = '#ff6b5a';
      g.beginPath();
      g.arc(x, y, 5, 0, 7);
      g.fill();
    }
    this.arrow(g, 0, 0, camYaw - player.yaw, 8);
    g.strokeStyle = 'rgba(240,201,106,0.75)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, R, 0, 7);
    g.stroke();
    // north on the rim
    const a = camYaw + Math.PI - Math.PI / 2;
    g.fillStyle = '#f0c96a';
    g.font = 'bold 14px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.beginPath();
    g.arc(Math.cos(a) * R, Math.sin(a) * R, 9, 0, 7);
    g.fillStyle = '#10162a';
    g.fill();
    g.fillStyle = '#f0c96a';
    g.fillText('N', Math.cos(a) * R, Math.sin(a) * R + 0.5);
    g.restore();
  }
}
