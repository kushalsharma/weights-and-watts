// The clock and the weather: slow drifting states that depend on the land you are crossing.
import { U } from '../render/glsl.js';
import { K } from '../render/fx.js';
import { damp, lerp, sat, smooth, TAU } from '../core/rand.js';
const S = {
  clear:    { cover: 0.34, fog: 0, haze: 0.0, rain: 0, snow: 0, storm: 0, wind: 0.30 },
  fair:     { cover: 0.52, fog: 0, haze: 0.05, rain: 0, snow: 0, storm: 0, wind: 0.42 },
  breezy:   { cover: 0.58, fog: 0, haze: 0.0, rain: 0, snow: 0, storm: 0, wind: 0.95 },
  overcast: { cover: 0.82, fog: 0.05, haze: 0.1, rain: 0, snow: 0, storm: 0.2, wind: 0.5 },
  mist:     { cover: 0.55, fog: 0.75, haze: 0.4, rain: 0, snow: 0, storm: 0, wind: 0.12 },
  drizzle:  { cover: 0.84, fog: 0.16, haze: 0.2, rain: 0.38, snow: 0, storm: 0.3, wind: 0.45 },
  rain:     { cover: 0.93, fog: 0.22, haze: 0.2, rain: 0.8, snow: 0, storm: 0.6, wind: 0.75 },
  storm:    { cover: 1.0, fog: 0.26, haze: 0.2, rain: 1, snow: 0, storm: 1, wind: 1.3 },
  snowfall: { cover: 0.86, fog: 0.30, haze: 0.2, rain: 0, snow: 0.6, storm: 0.1, wind: 0.35 },
  blizzard: { cover: 0.97, fog: 0.62, haze: 0.3, rain: 0, snow: 1, storm: 0.5, wind: 1.25 },
  dust:     { cover: 0.45, fog: 0.42, haze: 1.0, rain: 0, snow: 0, storm: 0, wind: 1.35 },
};
const W = {
  temperate: { clear: 4, fair: 5, breezy: 2, overcast: 2, mist: 1, drizzle: 1.4, rain: 1.6, storm: 0.9 }, wet: { fair: 3, overcast: 3, mist: 3, drizzle: 3, rain: 2, storm: 1 },
  cold: { clear: 3, fair: 3, overcast: 2, snowfall: 3.4, blizzard: 1, mist: 0.6 }, dry: { clear: 7, fair: 3, breezy: 2, dust: 1.4 }, sav: { clear: 5, fair: 4, breezy: 3, storm: 1, overcast: 1 },
};
const GRP = { marsh: 'wet', ocean: 'temperate', taiga: 'cold', snow: 'cold', desert: 'dry', savanna: 'sav' };
export const NAMES = { clear: 'Clear', fair: 'Fair', breezy: 'Breezy', overcast: 'Overcast', mist: 'Mist', drizzle: 'Drizzle', rain: 'Rain', storm: 'Thunderstorm', snowfall: 'Snowfall', blizzard: 'Blizzard', dust: 'Blowing dust' };

export class Weather {
  constructor(g) { this.g = g; this.wx = g.wx = { ...S.fair, aurora: 0, rainbow: 0 }; this.state = 'fair'; this.left = 150; this.dir = 0.8; this.tdir = 0.8; this.bolt = 6; this.bolts = []; this.wet = 0; this.snow = 0; this.k = 0.03; this.bow = 0; this.base = 0; }
  set(n, now) { const was = this.wx.rain; this.state = n; this.left = 130 + Math.random() * 210; this.tdir = this.dir + (Math.random() - 0.5) * 1.8; if (this.S().rain < 0.1 && was > 0.3) this.bow = 110; if (now) { Object.assign(this.wx, S[n]); this.wet = this.wx.rain; this.snow = this.wx.snow; } }
  S() { return S[this.state]; }
  pick() { const g = this.g, bi = g.gen.biomeAt(g.player.p.x, g.player.p.z), w = W[GRP[bi] || 'temperate'], cold = GRP[bi] === 'cold'; let e = Object.entries(w).filter(([k]) => k !== this.state); if (S[this.state].rain > 0.6 && !cold) e = [['fair', 3], ['clear', 2], ['overcast', 1], ['mist', 1]]; let s = e.reduce((a, b) => a + b[1], 0) * Math.random(); for (const [k, v] of e) if ((s -= v) <= 0) return k; return 'fair'; }
  update(dt) {
    const g = this.g, x = this.wx, p = g.player.p, night = U.uNight.value; g.hour = (g.hour + dt / 60 * (g.hour > 21 || g.hour < 4.5 ? 1.35 : 1) * (g.timeScale ?? 1)) % 24; this.left -= dt; if (this.left < 0 && !this.hold) this.set(this.pick());
    // weather follows the land: rain turns to snow in the cold and dies out over the desert
    this.chk = (this.chk || 0) - dt; if (this.chk < 0) { this.chk = 4; this.grp = GRP[g.gen.biomeAt(p.x, p.z)] || 'temperate'; const t = S[this.state]; if (!this.hold) { if (this.grp === 'cold' && t.rain > 0) this.set(t.rain > 0.7 ? 'blizzard' : 'snowfall'); else if (this.grp !== 'cold' && t.snow > 0) this.set('drizzle'); else if (this.grp === 'dry' && t.rain > 0) this.set('breezy'); else if (this.grp !== 'dry' && this.state === 'dust') this.set('breezy'); } }
    const t = g.cineClear ? S.clear : S[this.state], k = g.cineClear ? 0.9 : 0.045; for (const n in t) x[n] = damp(x[n], t[n], n === 'rain' || n === 'snow' ? k * (t[n] < x[n] ? 3 : 1.4) : k, dt);
    const h = g.hour, dawn = Math.exp(-((h - 6.6) ** 2) / 1.6) * 0.30 * (this.grp === 'dry' ? 0.2 : 1), fog = sat(x.fog + dawn * (1 - x.wind * 0.5)); this.bow -= dt; x.rainbow = this.bow > 0 && x.rain < 0.35 ? smooth(0, 20, this.bow) * 0.95 : 0; x.aurora = (this.grp === 'cold' || g.auroraAll) && x.cover < 0.65 ? 0.9 : 0;
    this.dir = damp(this.dir, this.tdir, 0.03, dt); const gust = 0.82 + 0.18 * Math.sin(g.t * 0.23) + 0.1 * Math.sin(g.t * 0.71 + 1); U.uWind.value.set(Math.cos(this.dir), Math.sin(this.dir), x.wind * gust, 0);
    this.wet = x.rain > 0.12 ? damp(this.wet, 1, 0.05 * x.rain, dt) : damp(this.wet, 0, 0.011, dt); this.snow = x.snow > 0.12 ? damp(this.snow, 0.75, 0.03 * x.snow, dt) : damp(this.snow, 0, 0.014, dt); U.uWet.value = this.wet; U.uSnowFall.value = this.snow;
    const gy = Math.max(g.terrain.height(p.x, p.z), g.gen.waterLevel(p.x, p.z), 0); this.base = damp(this.base, gy, 0.6, dt); const F = U.uFog.value; F.x = lerp(0.00011, 0.0072, fog * fog) + x.rain * 0.00055 + x.snow * 0.0013; F.y = lerp(0.004, 0.022, sat(fog * 1.6)); F.z = this.base; F.w = 0;
    this.fog = fog; g.sky.update(g.hour, { cover: x.cover, fog, haze: x.haze, storm: x.storm, aurora: x.aurora, rainbow: x.rainbow }, dt, g.camera, x.wind);
    // lightning, near enough to see and far enough to count the seconds
    if (x.storm > 0.85 && x.rain > 0.6) { this.bolt -= dt; if (this.bolt < 0) { this.bolt = 5 + Math.random() * 14; const a = Math.random() * TAU, d = 350 + Math.random() * 1500, bx = p.x + Math.sin(a) * d, bz = p.z + Math.cos(a) * d, y0 = Math.max(0, g.gen.height(bx, bz)); const pts = []; let X = bx + (Math.random() - 0.5) * 120, Z = bz + (Math.random() - 0.5) * 120; for (let i = 0; i < 26; i++) { const u = i / 25; pts.push([X + (bx - X) * u, 760 + (y0 - 760) * u, Z + (bz - Z) * u]); X += (Math.random() - 0.5) * 75; Z += (Math.random() - 0.5) * 75; } this.bolts.push({ pts, t: 0, d }); g.sky.flash(1.1 * Math.min(1, 700 / d + 0.35)); g.audio?.thunder(d, bx, bz); } }
    for (let i = this.bolts.length - 1; i >= 0; i--) { const b = this.bolts[i]; b.t += dt; if (b.t > 0.32) { this.bolts.splice(i, 1); continue; } const f = (1 - b.t / 0.32) * (0.6 + 0.4 * Math.sin(b.t * 90)), w = 1.2 + b.d * 0.0028; for (let j = 1; j < b.pts.length; j++) { const q = b.pts[j - 1], r = b.pts[j]; for (let m = 0; m < 5; m++) { const u = m / 5; g.fx.put(K.spark, lerp(q[0], r[0], u), lerp(q[1], r[1], u), lerp(q[2], r[2], u), w * 1.9, 9 * f, 10 * f, 14 * f, 1, 0, 1, 1); } } }
    this.sprinkle(dt, x, p);
  }
  /** Splashes where rain meets the ground and water around the traveller. */
  sprinkle(dt, x, p) { const g = this.g; if (x.rain < 0.1) return; for (let i = 0; i < 14; i++) if (Math.random() < x.rain * dt * 60 * 0.55) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 11, X = p.x + Math.sin(a) * d, Z = p.z + Math.cos(a) * d, h = g.terrain.height(X, Z), w = g.gen.waterLevel(X, Z); if (w > h) g.fx.add({ k: K.ripple, x: X, y: w + 0.03, z: Z, s: 0.03, grow: 0.42, c: [0.9, 0.95, 1], a: 0.35, life: 0.6, in: 20, pow: 1, soft: 0.0 }); else g.fx.add({ k: K.spark, x: X, y: h + 0.03, z: Z, vy: 0.9, g: 7, s: 0.013, c: [0.55, 0.6, 0.68], a: 0.55, life: 0.22, in: 20, soft: 0.0 }); } }
}
